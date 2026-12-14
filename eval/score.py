# Score detectors on the held-out real-label set. Usage: score.py labels.json dev|test
import sys, json, collections
sys.path.insert(0, sys.argv[0].rsplit("/", 1)[0])
from rules import keyword, derived
L = [r for r in json.load(open(sys.argv[1])) if r["split"] == sys.argv[2]]
def run(fn):
    tp = fn_ = fp = 0; per = collections.Counter(); perm = collections.Counter(); hard_tp = hard_n = 0; misses = []; fps = []
    for r in L:
        truth = set(r["truth"]); pred = fn(r["ingredients"])
        kw_truth_missing = truth - keyword(r["ingredients"])
        for a in truth:
            per[a] += 1
            if a in pred: tp += 1
            else: fn_ += 1; perm[a] += 1; misses.append((a, r["ingredients"][:160]))
        for a in kw_truth_missing:
            hard_n += 1; hard_tp += a in pred
        for a in pred - truth: fp += 1; fps.append((a, r["ingredients"][:160]))
    return dict(products=len(L), declared=tp + fn_, found=tp, missed=fn_, recall=round(tp / (tp + fn_), 4), extra_flags=fp, extra_per_100=round(100 * fp / len(L), 1), hard_declared=hard_n, hard_found=hard_tp, missed_by_allergen=dict(perm)), misses, fps
out = {}
for name, fn in (("keyword_baseline", keyword), ("may_contain_rules", derived), ("may_contain_rules_declare_refined_oils", lambda t: derived(t, declare_refined_oils=True))):
    s, m, f = run(fn); out[name] = s
    if len(sys.argv) > 3: print(name, "MISSES", m[:25], "\nEXTRA", f[:40], sep="\n")
print(json.dumps(out, indent=1))
