# Eval 3 swap trials: the same 1,000 supplier-change swaps per seed as swap.py (generation logic copied line for line).
# Run directly to check the keyword and rules numbers for each seed equal the frozen results_swap_seed<N>.json.
import sys, os, json, random, re
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from rules import keyword, derived

def top_split(s):
    out, depth, cur = [], 0, ""
    for ch in s:
        if ch in "([{": depth += 1
        if ch in ")]}": depth -= 1
        if ch == "," and depth == 0: out.append(cur.strip()); cur = ""
        else: cur += ch
    if cur.strip(): out.append(cur.strip())
    return out

def gen_swaps(labels_path, seed, n=1000):
    """Return the swap trials swap.py builds for this seed: recipient, donor, allergen, before/after text, hard flag."""
    L = [r for r in json.load(open(labels_path)) if r["split"] == "test"]
    rng = random.Random(seed)
    donors = [r for r in L if len(r["truth"]) == 1 and len(r["ingredients"]) < 400]
    out = []
    while len(out) < n:
        rec, don = rng.choice(L), rng.choice(donors)
        a = don["truth"][0]
        if a in rec["truth"] or rec is don: continue
        parts = top_split(rec["ingredients"])
        if len(parts) < 3: continue
        i = rng.randrange(1, len(parts))
        body = re.sub(r"(?i)^ingredients:\s*", "", don["ingredients"]).rstrip(". ")
        after = ", ".join(parts[:i] + [f"SEASONING BLEND ({body})"] + parts[i + 1:])
        out.append({"id": f"s{seed}-{len(out):04d}", "recipient": rec["id"], "donor": don["id"], "allergen": a,
                    "before": rec["ingredients"], "after": after, "hard": a not in keyword(body)})
    return out

def score_swaps(trials, change):
    """change(trial) -> set of allergens in after - before. Same scoring as swap.py."""
    c = extra = hn = hc = 0
    for t in trials:
        got = change(t)
        c += t["allergen"] in got; extra += len(got - {t["allergen"]})
        if t["hard"]: hn += 1; hc += t["allergen"] in got
    return {"trials": len(trials), "caught": c, "catch_rate": round(c / len(trials), 4), "other_allergens_reported": extra, "hard_trials": hn, "hard_caught": hc}

def verify(labels_path, seed):
    trials = gen_swaps(labels_path, seed)
    got = {name: score_swaps(trials, lambda t, fn=fn: fn(t["after"]) - fn(t["before"])) for name, fn in (("keyword_baseline", keyword), ("may_contain_rules", derived))}
    frozen = json.load(open(os.path.join(HERE, f"results_swap_seed{seed}.json")))
    return got == frozen, got

if __name__ == "__main__":
    labels = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "labels.json")
    ok_all = True
    for seed in (7, 11, 23):
        ok, got = verify(labels, seed)
        ok_all &= ok
        print(seed, "matches frozen" if ok else "MISMATCH", json.dumps(got))
    sys.exit(0 if ok_all else 1)
