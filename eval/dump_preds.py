# Per-label output of the frozen rules (rules.py) for every label, for the TypeScript parity test.
# Usage: python3 eval/dump_preds.py eval/labels.json > eval/preds_py.json
import sys, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rules import keyword, derived
out = {}
for r in json.load(open(sys.argv[1])):
    t = r["ingredients"]
    out[r["id"]] = {
        "keyword": sorted(keyword(t)),
        "derived": dict(sorted(derived(t, evidence=True).items())),
        "derived_refined": dict(sorted(derived(t, evidence=True, declare_refined_oils=True).items())),
    }
print(json.dumps(out, indent=0, sort_keys=True))
