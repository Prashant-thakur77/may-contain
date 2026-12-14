"""Soak test: N synthetic supplier notes through the full pipeline on a development site.

Each note becomes a real JSM request (in-app send path), then the queue consumer runs every stage.
The script then reads the app's own tables to report time from send to the final stage, the error
count, lost events (a request whose change never reached a final state) and duplicate holds.

Usage (from the repo root, with the dev web trigger set up in .forge/):
    python3 eval/soak.py --n 500 --seed 1 --workers 4
Writes eval/results/soak.json. Notifications are switched off for the run (dev op "quiet") so the
synthetic holds don't email the owner; they are switched back on at the end.
"""
import argparse, json, os, random, statistics, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

SUPPLIERS = {"CAL": "Calder Ingredients", "TAR": "Tarrow Dairy", "OST": "Ostrander Seasonings", "PEL": "Pellow Chocolate Works",
             "HAL": "Halse Sugar Co.", "BRN": "Brannock Mills", "KES": "Kestrel Oils"}
# (item code, old ingredient as written on the pack, replacement that adds an allergen, allergen)
HOLDING = [
    ("CAL-441", "roasted soy nuts", "roasted peanuts", "peanut"),
    ("CAL-441", "roasted soy nuts", "roasted almonds", "tree_nut"),
    ("OST-644", "seasoning", "seasoning with sesame flour", "sesame"),
    ("OST-644", "seasoning", "seasoning with Worcestershire powder (anchovy)", "fish"),
    ("BRN-140", "rolled oats", "rolled oats processed with egg wash", "egg"),
    ("PEL-700", "chocolate chunks", "chocolate chunks with praline (hazelnuts)", "tree_nut"),
]
# Adds an allergen to a product with no print job this week: nothing to hold, the change passes with a warning.
NO_JOB = [
    ("PEL-720", "crisp rice", "crisp rice with wheat flour", "wheat"),
]
HARMLESS = [
    ("HAL-200", "cane sugar", "cane sugar"),
    ("KES-500", "canola oil", "canola oil"),
    ("OST-600", "sea salt", "sea salt"),
    ("BRN-190", "baking soda", "baking soda"),
]


def dev(payload, timeout=60):
    out = subprocess.run([os.path.join(ROOT, "scripts", "dev.sh"), json.dumps(payload)], capture_output=True, text=True, timeout=timeout)
    try:
        return json.loads(out.stdout)
    except Exception:
        return {"error": (out.stdout or out.stderr)[:300]}


def make_notes(n, seed, run):
    rng = random.Random(seed)
    notes = []
    for i in range(n):
        ref = f"SOAK-{run}-{i:04d}"
        roll = rng.random()
        if roll < 0.05:
            code, old, new, allergen = rng.choice(NO_JOB)
            text = (f"From: {SUPPLIERS[code[:3]]} QA <qa@{code[:3].lower()}.example>\nSubject: Specification change {ref}\n\n"
                    f"Reference {ref}. Effective from 1 March 2027 we are replacing {old} with {new} in item {code}. Pack size is unchanged.")
            notes.append({"ref": ref, "text": text, "expect": "passed", "allergen": allergen})
        elif roll < 0.6:
            code, old, new, allergen = rng.choice(HOLDING)
            text = (f"From: {SUPPLIERS[code[:3]]} QA <qa@{code[:3].lower()}.example>\nSubject: Specification change {ref}\n\n"
                    f"Reference {ref}. Effective from 1 March 2027 we are replacing {old} with {new} in item {code}. Pack size is unchanged.")
            notes.append({"ref": ref, "text": text, "expect": "held", "allergen": allergen})
        else:
            code, old, new = rng.choice(HARMLESS)
            text = (f"From: {SUPPLIERS[code[:3]]} QA <qa@{code[:3].lower()}.example>\nSubject: Supply update {ref}\n\n"
                    f"Reference {ref}. From 1 March 2027 item {code} ({old}) moves to a new warehouse. The product stays {new}; recipe, pack and price are unchanged.")
            notes.append({"ref": ref, "text": text, "expect": "passed", "allergen": None})
    # 5% exact repeats of earlier notes: these must not open a second hold
    for j in range(max(1, n // 20)):
        src = notes[rng.randrange(0, len(notes))]
        notes.append({**src, "ref": src["ref"] + "-repeat", "repeat_of": src["ref"]})
    rng.shuffle(notes)
    return notes


def pct(xs, p):
    if not xs:
        return None
    xs = sorted(xs)
    k = (len(xs) - 1) * p
    lo, hi = int(k), min(int(k) + 1, len(xs) - 1)
    return round(xs[lo] + (xs[hi] - xs[lo]) * (k - lo), 1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=500)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--account", required=True, help="accountId that sends the notes (the demo owner)")
    ap.add_argument("--wait", type=int, default=1800, help="seconds to wait for the queue to drain")
    ap.add_argument("--force", action="store_true", help="run even if answered holds have already changed recipes")
    a = ap.parse_args()
    # The expected outcomes assume the recipes of a freshly built demo. An answered hold (for example
    # from the judge path) changes a recipe, so the same note can rightly pass instead of being held.
    answered = dev({"op": "sql", "q": "SELECT COUNT(*) AS n FROM answer a JOIN hold h ON h.id = a.hold_id"})
    n_answered = answered[0]["n"] if isinstance(answered, list) and answered else None
    if n_answered and not a.force:
        sys.exit(f"{n_answered} hold(s) already answered on this site, so some recipes differ from the demo's. "
                 "Remove and rebuild the demo first (or pass --force).")
    run = datetime.now(timezone.utc).strftime("%Y%m%d%H%M")
    notes = make_notes(a.n, a.seed, run)
    print(f"soak run {run}: {len(notes)} notes", file=sys.stderr)
    dev({"op": "quiet", "args": {"on": True}})
    sent = []

    def send(note):
        t0 = time.time()
        for attempt in range(4):
            r = dev({"op": "send", "args": {"accountId": a.account, "text": note["text"]}})
            if r.get("requestKey"):
                return {**note, "requestKey": r["requestKey"], "changeId": r.get("changeId"), "duplicate": r.get("duplicate"), "sent_at": t0, "send_attempts": attempt + 1}
            time.sleep(2 * (attempt + 1))
        return {**note, "send_error": r.get("error", "no request key")[:200], "sent_at": t0}

    try:
        t_start = time.time()
        with ThreadPoolExecutor(a.workers) as ex:
            for k, r in enumerate(ex.map(send, notes)):
                sent.append(r)
                if k % 50 == 0:
                    print(f"  sent {k + 1}/{len(notes)}", file=sys.stderr)
        t_sent = time.time()
        keys = [s["requestKey"] for s in sent if s.get("requestKey")]
        dup_keys = {s["requestKey"] for s in sent if s.get("duplicate")}
        final = {}
        deadline = time.time() + a.wait
        while time.time() < deadline:
            rows = dev({"op": "sql", "q": "SELECT request_key, id, status FROM supplier_change WHERE note_text LIKE ?", "params": [f"%SOAK-{run}-%"]})
            rows = rows if isinstance(rows, list) else rows.get("rows", [])
            final = {r["request_key"]: r for r in rows}
            pending = [k for k in keys if k not in dup_keys and final.get(k, {}).get("status") not in ("held", "passed", "needs_input", "error")]
            print(f"  {len(keys) - len(pending)}/{len(keys)} finished", file=sys.stderr)
            if not pending:
                break
            time.sleep(15)
    finally:
        dev({"op": "quiet", "args": {"on": False}})

    ev = dev({"op": "sql", "q": "SELECT e.request_key, e.stage, e.created_at FROM change_event e JOIN supplier_change c ON c.id = e.change_id WHERE c.note_text LIKE ? AND e.stage IN ('intake','act','error','needs_input')", "params": [f"%SOAK-{run}-%"]}, timeout=120)
    ev = ev if isinstance(ev, list) else ev.get("rows", [])
    t_act = {}
    for e in ev:
        ts = datetime.fromisoformat(str(e["created_at"]).replace(" ", "T").replace("Z", "")).replace(tzinfo=timezone.utc).timestamp()
        if e["stage"] in ("act", "error", "needs_input"):
            t_act[e["request_key"]] = max(t_act.get(e["request_key"], 0), ts)
    dup = dev({"op": "sql", "q": "SELECT h.issue_key, h.allergen, COUNT(*) AS n, COUNT(DISTINCT c.idem_key) AS notes FROM hold h JOIN supplier_change c ON c.id = h.change_id WHERE c.note_text LIKE ? GROUP BY c.idem_key, h.issue_key, h.allergen HAVING COUNT(*) > 1", "params": [f"%SOAK-{run}-%"]}, timeout=120)
    dup = dup if isinstance(dup, list) else dup.get("rows", [])
    twice = dev({"op": "sql", "q": "SELECT idem_key, COUNT(*) AS n FROM supplier_change WHERE note_text LIKE ? GROUP BY idem_key HAVING COUNT(*) > 1", "params": [f"%SOAK-{run}-%"]}, timeout=120)
    twice = twice if isinstance(twice, list) else twice.get("rows", [])
    retried = dev({"op": "sql", "q": "SELECT COUNT(DISTINCT e.change_id) AS n FROM change_event e JOIN supplier_change c ON c.id = e.change_id WHERE c.note_text LIKE ? AND e.stage = 'extract' AND e.payload_json LIKE ?", "params": [f"%SOAK-{run}-%", "%trying again%"]}, timeout=120)
    retried = retried if isinstance(retried, list) else retried.get("rows", [])
    fallback = dev({"op": "sql", "q": "SELECT COUNT(DISTINCT e.change_id) AS n FROM change_event e JOIN supplier_change c ON c.id = e.change_id WHERE c.note_text LIKE ? AND e.stage = 'extract' AND e.payload_json LIKE ?", "params": [f"%SOAK-{run}-%", "%pattern reader%"]}, timeout=120)
    fallback = fallback if isinstance(fallback, list) else fallback.get("rows", [])

    lat, outcomes, wrong = [], {}, []
    for s in sent:
        k = s.get("requestKey")
        if not k:
            continue
        # Either copy of a repeated note may arrive first; the later one must come back as a duplicate.
        st = "duplicate" if s.get("duplicate") else final.get(k, {}).get("status", "lost")
        outcomes[st] = outcomes.get(st, 0) + 1
        if k in t_act and not s.get("duplicate"):
            lat.append(t_act[k] - s["sent_at"])
        if st in ("held", "passed") and st != s["expect"]:
            wrong.append({"request": k, "expected": s["expect"], "got": st, "ref": s["ref"]})
    repeats = [s for s in sent if s.get("repeat_of")]
    by_ref = {s["ref"]: s for s in sent}
    pairs_ok = sum(1 for r in repeats if (r.get("duplicate") or False) != (by_ref.get(r["repeat_of"], {}).get("duplicate") or False))
    result = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "what": "Synthetic supplier notes sent through the full pipeline on a development site (JSM request, queue, extraction, quote check, rules, holds).",
        "run": run, "seed": a.seed, "workers": a.workers,
        "notes_sent": len(notes), "send_errors": sum(1 for s in sent if s.get("send_error")),
        "outcomes": outcomes,
        "lost": sum(1 for s in sent if s.get("requestKey") and not s.get("duplicate") and final.get(s["requestKey"], {}).get("status") not in ("held", "passed", "needs_input", "error")),
        "errors": outcomes.get("error", 0),
        "repeats_sent": len(repeats), "repeat_pairs_with_exactly_one_duplicate": pairs_ok,
        "notes_processed_twice": len(twice),
        "send_retries": sum(s.get("send_attempts", 1) - 1 for s in sent),
        "model_busy_retried": int(retried[0]["n"]) if retried else None,
        "read_by_pattern_reader": int(fallback[0]["n"]) if fallback else None,
        "duplicate_holds": len(dup),
        "wrong_outcome": len(wrong), "wrong_outcome_examples": wrong[:10],
        "seconds_send_to_final_stage": {"n": len(lat), "p50": pct(lat, 0.5), "p95": pct(lat, 0.95), "max": round(max(lat), 1) if lat else None,
                                        "mean": round(statistics.mean(lat), 1) if lat else None, "resolution": "1 s (SQL DATETIME)"},
        "send_phase_seconds": round(t_sent - t_start, 1),
        "notes": [
            "Notifications were switched off for the run; every other side effect (status, property, fields, comments) ran as normal.",
            "notes_processed_twice counts identical notes that created more than one change (from the database). A repeat pair can show both copies as duplicates when a send timed out after creating its request and was retried (send_retries).",
            "The send phase is far faster than real supplier mail, so it hits the site-wide model token limit: those notes wait and retry the model (model_busy_retried) before falling back to the pattern reader (read_by_pattern_reader).",
        ],
    }
    os.makedirs(os.path.join(ROOT, "eval", "results"), exist_ok=True)
    with open(os.path.join(ROOT, "eval", "results", "soak.json"), "w") as f:
        json.dump(result, f, indent=2)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
