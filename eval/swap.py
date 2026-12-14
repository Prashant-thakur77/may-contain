# Supplier-change swap test. A recipient label (test half) has one top-level ingredient replaced by a donor
# compound ingredient built from another real test-half label that declares exactly one allergen the recipient lacks.
# Truth for the change = the donor's declared allergen (from its own printed Contains line, not from our rules).
import sys, json, random, re
sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.abspath(__file__)))
from rules import keyword, derived
L = [r for r in json.load(open(sys.argv[1])) if r["split"] == "test"]
rng = random.Random(int(sys.argv[2]) if len(sys.argv) > 2 else 7)
donors = [r for r in L if len(r["truth"]) == 1 and len(r["ingredients"]) < 400]
def top_split(s):
    out, depth, cur = [], 0, ""
    for ch in s:
        if ch in "([{": depth += 1
        if ch in ")]}": depth -= 1
        if ch == "," and depth == 0: out.append(cur.strip()); cur = ""
        else: cur += ch
    if cur.strip(): out.append(cur.strip())
    return out
def change(fn, before, after): return fn(after) - fn(before)
res = {"keyword_baseline": [0, 0, 0], "may_contain_rules": [0, 0, 0]}  # caught, trials, extra allergens reported
hard = {"keyword_baseline": [0, 0], "may_contain_rules": [0, 0]}
trials = 0
while trials < 1000:
    rec, don = rng.choice(L), rng.choice(donors)
    a = don["truth"][0]
    if a in rec["truth"] or rec is don: continue
    parts = top_split(rec["ingredients"])
    if len(parts) < 3: continue
    i = rng.randrange(1, len(parts))
    body = re.sub(r"(?i)^ingredients:\s*", "", don["ingredients"]).rstrip(". ")
    after = ", ".join(parts[:i] + [f"SEASONING BLEND ({body})"] + parts[i + 1:])
    trials += 1
    is_hard = a not in keyword(body)
    for name, fn in (("keyword_baseline", keyword), ("may_contain_rules", derived)):
        got = change(fn, rec["ingredients"], after)
        res[name][1] += 1; res[name][0] += a in got; res[name][2] += len(got - {a})
        if is_hard: hard[name][1] += 1; hard[name][0] += a in got
out = {k: {"trials": v[1], "caught": v[0], "catch_rate": round(v[0] / v[1], 4), "other_allergens_reported": v[2], "hard_trials": hard[k][1], "hard_caught": hard[k][0]} for k, v in res.items()}
print(json.dumps(out, indent=1))
