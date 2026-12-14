# Eval 3 runner: ask the model alone (dev web trigger op "llmAllergens") which US major allergens each ingredient list contains.
# Resumable: every successful batch response is cached under eval/cache/eval3/<model>/<run>/<batch-hash>.json.
# Usage:
#   eval3_llm.py test  --model claude-haiku-5-5 --run 1 [--batch 15] [--sample 400 --sample-seed 3]
#   eval3_llm.py swaps --model claude-haiku-5-5 --run 1 --seed 7 [--batch 15]
# Writes eval/cache/eval3/<model>/<run>/preds_<set>.json (raw model ids per item, per-call stats, failures).
import sys, os, re, json, time, random, hashlib, argparse, threading, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from eval3_swaps import gen_swaps

def _secret(name):
    with open(os.path.join(ROOT, ".forge", name)) as f:
        return f.read().strip()

URL, KEY = _secret("dev-url"), _secret("dev-key")
TRIES, RATE_TRIES, TIMEOUT = 3, 20, 40
# Forge allows 500K tokens/min per model per installation, shared with anything else using the site.
# Stay under a client-side budget, and pause every worker for a minute when the platform says the limit was hit.
TOKENS_PER_MIN = 200_000
lock = threading.Lock()
window, pause = [], [0.0]  # (time, tokens) of recent calls; shared pause-until time

def throttle(est):
    while True:
        with lock:
            now = time.time()
            window[:] = [(t, n) for t, n in window if now - t < 60]
            wait = max(pause[0] - now, 0)
            if not wait and sum(n for _, n in window) + est > TOKENS_PER_MIN and window:
                wait = 60 - (now - window[0][0]) + 0.5
            if not wait:
                window.append((now, est)); return
        time.sleep(min(wait, 10))

def is_rate_limit(status, err):
    e = err.lower()
    return status in (429, 502, 503, 504) or "rate" in e or "429" in e or "too many" in e or "limit exceeded" in e or "usage limit" in e

def post(labels, model):
    body = json.dumps({"op": "llmAllergens", "args": {"labels": labels, "model": model}}).encode()
    req = urllib.request.Request(URL, data=body, method="POST", headers={"x-mc-dev": KEY, "Content-Type": "application/json"})
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            status, text = r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        status, text = e.code, e.read().decode(errors="replace")
    except Exception as e:  # timeouts, connection resets
        return None, f"transport: {type(e).__name__}", int((time.time() - t0) * 1000), None
    wall = int((time.time() - t0) * 1000)
    if status == 403:
        raise SystemExit("trigger refused the dev key (403)")
    try:
        resp = json.loads(text)
    except Exception:
        return None, f"http {status}: non-json body", wall, status
    if status != 200 or not isinstance(resp, dict) or not isinstance(resp.get("results"), list):
        err = resp.get("error") if isinstance(resp, dict) else None
        err = re.sub(r"\(?ari:\S+\)?", "<site>", str(err))  # keep site identifiers out of logs and cache files
        return resp if isinstance(resp, dict) else None, f"http {status}: {err[:200]}", wall, status
    return resp, None, wall, status

def valid(a):
    return isinstance(a, list) and all(isinstance(x, str) for x in a)

class Runner:
    def __init__(self, model, run):
        self.model, self.dir = model, os.path.join(HERE, "cache", "eval3", model, str(run))
        os.makedirs(self.dir, exist_ok=True)
        self.preds, self.calls, self.failures, self.errors = {}, [], [], []

    def key(self, batch):
        return hashlib.sha1(json.dumps({"model": self.model, "labels": batch}, sort_keys=True).encode()).hexdigest()[:16]

    def fetch(self, batch, depth):
        """Return a cached or fresh successful response for this exact batch, or None after retries."""
        k = self.key(batch); path = os.path.join(self.dir, k + ".json")
        if os.path.exists(path):
            c = json.load(open(path))
            with lock: self.calls.append({**c["stats"], "cached": True})
            return c["response"]
        attempt = tries = 0
        while True:
            attempt += 1
            throttle(int(sum(len(b["text"]) for b in batch) / 1.3) + 100 * len(batch) + 300)  # upper-case ingredient text runs ~1.35 chars/token
            resp, err, wall, status = post(batch, self.model)
            if err is None:
                stats = {"key": k, "n": len(batch), "chars": sum(len(b["text"]) for b in batch), "ms": resp.get("ms"), "wall_ms": wall,
                         "input_tokens": (resp.get("usage") or {}).get("input_tokens"), "output_tokens": (resp.get("usage") or {}).get("output_tokens"),
                         "attempts": attempt, "depth": depth, "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
                tmp = path + ".tmp"
                json.dump({"model": self.model, "request": batch, "response": resp, "stats": stats}, open(tmp, "w"))
                os.replace(tmp, path)
                with lock: self.calls.append({**stats, "cached": False})
                return resp
            usage = (resp or {}).get("usage") or {}
            rate = is_rate_limit(status, err)
            if rate:
                with lock: pause[0] = max(pause[0], time.time() + 65)
            with lock: self.errors.append({"key": k, "n": len(batch), "error": err, "wall_ms": wall, "depth": depth,
                                           "input_tokens": usage.get("input_tokens"), "output_tokens": usage.get("output_tokens")})
            print(f"  [{k}] n={len(batch)} attempt {attempt}: {err}", flush=True)
            tries += 0 if rate and attempt < RATE_TRIES else 1
            if tries >= TRIES or attempt >= RATE_TRIES:
                return None
            time.sleep(1 if rate else min(60, 3 * 2 ** (attempt - 1)) + random.random() * 2)

    def process(self, batch, depth=0):
        resp = self.fetch(batch, depth)
        if resp is None:
            if len(batch) > 1:
                h = len(batch) // 2
                self.process(batch[:h], depth + 1); self.process(batch[h:], depth + 1)
            else:
                with lock: self.failures.append({"id": batch[0]["id"], "reason": "no answer after retries"})
            return
        got = {r.get("id"): r.get("allergens") for r in resp["results"] if isinstance(r, dict)}
        missing = [b for b in batch if not valid(got.get(b["id"]))]
        with lock:
            for b in batch:
                if valid(got.get(b["id"])): self.preds[b["id"]] = got[b["id"]]
        if not missing:
            return
        if len(batch) == 1:
            with lock: self.failures.append({"id": batch[0]["id"], "reason": "model gave no allergen list for this item"})
        elif len(missing) < len(batch):
            self.process(missing, depth + 1)
        else:
            h = len(batch) // 2
            self.process(batch[:h], depth + 1); self.process(batch[h:], depth + 1)

def batches(items, size, max_chars):
    out, cur, chars = [], [], 0
    for it in items:
        if cur and (len(cur) >= size or chars + len(it["text"]) > max_chars):
            out.append(cur); cur, chars = [], 0
        cur.append(it); chars += len(it["text"])
    if cur: out.append(cur)
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("set", choices=["test", "swaps"])
    ap.add_argument("--model", default="claude-haiku-5-5")
    ap.add_argument("--run", default="1")
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--batch", type=int, default=15)
    ap.add_argument("--max-chars", type=int, default=12000)
    ap.add_argument("--sample", type=int, default=0)
    ap.add_argument("--sample-seed", type=int, default=3)
    ap.add_argument("--workers", type=int, default=3)
    a = ap.parse_args()
    labels_path = os.path.join(HERE, "labels.json")
    if a.set == "test":
        L = [r for r in json.load(open(labels_path)) if r["split"] == "test"]
        if a.sample: L = sorted(random.Random(a.sample_seed).sample(L, a.sample), key=lambda r: r["id"])
        items, name = [{"id": r["id"], "text": r["ingredients"]} for r in L], "test" + (f"_sample{a.sample}" if a.sample else "")
    else:
        items, name = [{"id": t["id"], "text": t["after"]} for t in gen_swaps(labels_path, a.seed)], f"swaps_seed{a.seed}"
    R = Runner(a.model, a.run)
    B = batches(items, a.batch, a.max_chars)
    print(f"{a.model} run {a.run} {name}: {len(items)} items in {len(B)} batches", flush=True)
    t0 = time.time(); done = [0]
    def work(b):
        R.process(b)
        with lock:
            done[0] += 1
            if done[0] % 10 == 0 or done[0] == len(B): print(f"  {done[0]}/{len(B)} batches, {time.time() - t0:.0f}s", flush=True)
    with ThreadPoolExecutor(max(1, min(3, a.workers))) as ex:
        list(ex.map(work, B))
    wall = time.time() - t0
    order = {it["id"]: i for i, it in enumerate(items)}
    out = {"model": a.model, "run": a.run, "set": name, "n_items": len(items), "batch_size": a.batch, "max_chars": a.max_chars,
           "sample": a.sample or None, "sample_seed": a.sample_seed if a.sample else None, "wall_s": round(wall, 1),
           "fresh_calls": sum(not c["cached"] for c in R.calls),
           "preds": {it["id"]: R.preds.get(it["id"]) for it in items},
           "failures": sorted(R.failures, key=lambda f: order[f["id"]]), "calls": R.calls, "errors": R.errors}
    json.dump(out, open(os.path.join(R.dir, f"preds_{name}.json"), "w"), indent=0)
    print(f"done in {wall:.0f}s: {sum(v is not None for v in out['preds'].values())}/{len(items)} answered, {len(R.failures)} failures, {len(R.errors)} call errors", flush=True)

if __name__ == "__main__":
    main()
