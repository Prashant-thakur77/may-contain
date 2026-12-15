# Ablation study: switch off one named part of the frozen rules at a time and rerun the real-label test
# (score.py) and the swap test (swap.py, seeds 7, 11, 23). rules.py and the rule data are not edited: each
# variant swaps a module-level table of rules.py for the length of one call and puts it back.
# The full variant must reproduce eval/results_test.json and eval/results_swap_seed*.json exactly, or the run stops.
# Usage: python3 eval/ablation.py [eval/labels.json]   -> eval/results/ablation.json, eval/results/ablation.md
import sys, os, json, re, random, hashlib, datetime, contextlib
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import rules
from rules import keyword, derived

SEEDS = [7, 11, 23]
RULES_PATH = os.path.join(HERE, "rules.py")
sha1 = hashlib.sha1(open(RULES_PATH, "rb").read()).hexdigest()
frozen = open(os.path.join(HERE, "rules.frozen.sha1")).read().split()[0]
if sha1 != frozen:
    sys.exit(f"rules.py sha1 {sha1} does not match rules.frozen.sha1 {frozen}")

@contextlib.contextmanager
def patched(**tables):
    old = {k: getattr(rules, k) for k in tables}
    for k, v in tables.items(): setattr(rules, k, v)
    try: yield
    finally:
        for k, v in old.items(): setattr(rules, k, v)

def with_tables(fn, **tables):
    def run(text):
        with patched(**tables): return fn(text)
    return run

NEVER = re.compile(r"(?!)")
# Allergen names and hidden names as plain substrings (rules._rx without the \b on each side).
def _substring(words): return re.compile("|".join(re.escape(w) for w in sorted(words, key=len, reverse=True)), re.I)
DV_SUBSTRING = {a: _substring(rules.KEYWORD[a] + rules.DERIVED[a]) for a in rules.KEYWORD}

VARIANTS = [
    ("full", "Full rules", "The frozen rule table as published.", derived),
    ("no_hidden_names", "Without hidden names", "Only each allergen's own names (rules.KEYWORD); the hidden-name list (rules.DERIVED: whey, tahini, anchovy, ...) is off.",
     with_tables(derived, DV=rules.KW)),
    ("no_exceptions", "Without exceptions", "The exception list (rules.EXCEPT: cocoa butter, nutmeg, coconut, buckwheat, rice flour, ...) is off.",
     with_tables(derived, EXC=NEVER)),
    ("no_refined_oil_exemption", "Without the refined-oil exemption", "Highly refined soybean and peanut oils (rules.REFINED) are flagged like any other soy or peanut ingredient; same as the Declare refined oils setting.",
     lambda t: derived(t, declare_refined_oils=True)),
    ("no_word_boundaries", "Without word boundaries", "Allergen names and hidden names match anywhere inside a word (the \\b anchors in rules._rx are off), so til matches until and cod matches code.",
     with_tables(derived, DV=DV_SUBSTRING)),
    ("keyword_baseline", "Keyword list", "The baseline: search for the allergen's own name only, with no exceptions and no refined-oil exemption (rules.keyword).", keyword),
]

labels_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "labels.json")
ALL = json.load(open(labels_path))
L = [r for r in ALL if r["split"] == "test"]

# --- Real labels: same counting as score.py ---
def score(fn):
    tp = fn_ = fp = hard_n = hard_tp = 0; missed = {}
    for r in L:
        truth = set(r["truth"]); pred = fn(r["ingredients"])
        for a in truth:
            if a in pred: tp += 1
            else: fn_ += 1; missed[a] = missed.get(a, 0) + 1
        for a in truth - keyword(r["ingredients"]):
            hard_n += 1; hard_tp += a in pred
        fp += len(pred - truth)
    return dict(products=len(L), declared=tp + fn_, found=tp, missed=fn_, recall=round(tp / (tp + fn_), 4), extra_flags=fp,
                extra_per_100=round(100 * fp / len(L), 1), hard_declared=hard_n, hard_found=hard_tp, missed_by_allergen=missed)

# --- Swap test: same trial generator as swap.py, so a seed gives the same 1,000 changes ---
def top_split(s):
    out, depth, cur = [], 0, ""
    for ch in s:
        if ch in "([{": depth += 1
        if ch in ")]}": depth -= 1
        if ch == "," and depth == 0: out.append(cur.strip()); cur = ""
        else: cur += ch
    if cur.strip(): out.append(cur.strip())
    return out

def swap_trials(seed):
    rng = random.Random(seed)
    donors = [r for r in L if len(r["truth"]) == 1 and len(r["ingredients"]) < 400]
    trials = []
    while len(trials) < 1000:
        rec, don = rng.choice(L), rng.choice(donors)
        a = don["truth"][0]
        if a in rec["truth"] or rec is don: continue
        parts = top_split(rec["ingredients"])
        if len(parts) < 3: continue
        i = rng.randrange(1, len(parts))
        body = re.sub(r"(?i)^ingredients:\s*", "", don["ingredients"]).rstrip(". ")
        after = ", ".join(parts[:i] + [f"SEASONING BLEND ({body})"] + parts[i + 1:])
        trials.append((rec["ingredients"], after, a, a not in keyword(body)))
    return trials

def swap(fn, trials):
    caught = other = hard_n = hard_c = 0
    for before, after, a, is_hard in trials:
        got = fn(after) - fn(before)
        caught += a in got; other += len(got - {a})
        if is_hard: hard_n += 1; hard_c += a in got
    return dict(trials=len(trials), caught=caught, catch_rate=round(caught / len(trials), 4), other_allergens_reported=other, hard_trials=hard_n, hard_caught=hard_c)

TRIALS = {s: swap_trials(s) for s in SEEDS}
variants = []
for key, name, what, fn in VARIANTS:
    labels = score(fn)
    seeds = {str(s): swap(fn, TRIALS[s]) for s in SEEDS}
    rates = [v["catch_rate"] for v in seeds.values()]; others = [v["other_allergens_reported"] for v in seeds.values()]
    variants.append(dict(key=key, name=name, what=what, labels=labels, swap=dict(
        caught_range=[min(rates), max(rates)], other_allergens_range=[min(others), max(others)], by_seed=seeds)))
V = {v["key"]: v for v in variants}

# --- Reproduction check against the published results ---
def same(a, b, keys): return all(a[k] == b[k] for k in keys)
pub = json.load(open(os.path.join(HERE, "results_test.json")))
LABEL_KEYS = ["products", "declared", "found", "missed", "recall", "extra_flags", "extra_per_100", "hard_declared", "hard_found", "missed_by_allergen"]
SWAP_KEYS = ["trials", "caught", "catch_rate", "other_allergens_reported", "hard_trials", "hard_caught"]
problems = []
for ours, theirs in (("full", "may_contain_rules"), ("keyword_baseline", "keyword_baseline"), ("no_refined_oil_exemption", "may_contain_rules_declare_refined_oils")):
    if not same(V[ours]["labels"], pub[theirs], LABEL_KEYS): problems.append(f"labels: {ours} != results_test.json {theirs}")
for s in SEEDS:
    p = json.load(open(os.path.join(HERE, f"results_swap_seed{s}.json")))
    for ours, theirs in (("full", "may_contain_rules"), ("keyword_baseline", "keyword_baseline")):
        if not same(V[ours]["swap"]["by_seed"][str(s)], p[theirs], SWAP_KEYS): problems.append(f"swap seed {s}: {ours} != results_swap_seed{s}.json {theirs}")
if problems:
    sys.exit("Full rules do not reproduce the published results; nothing written.\n" + "\n".join(problems))

out = dict(
    what="Ablation of the frozen rules: one named part switched off at a time, on the real-label test half and the supplier-change swap test.",
    rules_sha1=sha1, labels_file=os.path.relpath(labels_path, os.path.dirname(HERE)), test_labels=len(L), swap_seeds=SEEDS, swap_trials_per_seed=1000,
    date=datetime.date.today().isoformat(), reproduces_published_results=True,
    hidden_names_definition="declared allergens the keyword list misses on that label",
    not_ablated="The frozen Python rules list plural forms as separate words and have no compound-ingredient or stemming step, so neither can be switched off here.",
    variants=variants,
)
RES = os.path.join(HERE, "results")
json.dump(out, open(os.path.join(RES, "ablation.json"), "w"), indent=1); open(os.path.join(RES, "ablation.json"), "a").write("\n")

# --- Markdown: table and sentences, every number taken from `variants` ---
pct = lambda x: f"{100 * x:.1f}%"
def rng_pct(r): return pct(r[0]) if r[0] == r[1] else f"{pct(r[0])} to {pct(r[1])}"
def rng_int(r): return str(r[0]) if r[0] == r[1] else f"{r[0]} to {r[1]}"
f, nh, ne, nr, nb, kw = (V[k] for k in ("full", "no_hidden_names", "no_exceptions", "no_refined_oil_exemption", "no_word_boundaries", "keyword_baseline"))
lab = lambda v: v["labels"]
rows = ["| Variant | Declared allergens found | Hidden names found | Extra flags per 100 labels | Swap: new allergen caught | Swap: other allergens reported |",
        "| --- | --- | --- | --- | --- | --- |"]
for v in variants:
    l = lab(v)
    rows.append(f"| {v['name']} | {l['found']:,} of {l['declared']:,} ({pct(l['recall'])}) | {l['hard_found']} of {l['hard_declared']} | {l['extra_per_100']} | {rng_pct(v['swap']['caught_range'])} | {rng_int(v['swap']['other_allergens_range'])} |")
pts = lambda a, b: f"{100 * (a - b):.1f}"
below_kw = f", below the keyword list's {pct(lab(kw)['recall'])} because the exceptions and the refined-oil exemption still apply" if lab(nh)["recall"] < lab(kw)["recall"] else ""
moves = lambda new, old: "rises" if new > old else "falls" if new < old else "stays"
md = f"""# Ablation of the rules

Generated by `eval/ablation.py` on {out['date']}. Rules sha1 `{sha1[:8]}`. {len(L):,} real labels from the test half; swap test with seeds {', '.join(map(str, SEEDS))}, 1,000 changes each. Each row switches off one named part of `eval/rules.py` at run time; the file itself is unchanged. The full rules reproduce `eval/results_test.json` and `eval/results_swap_seed*.json` exactly.

{chr(10).join(rows)}

Hidden names are declared allergens the keyword list misses on that label.

- **Hidden names** find {lab(f)['hard_found']} of the {lab(f)['hard_declared']} declared allergens the keyword list misses. Without them recall {moves(lab(nh)['recall'], lab(f)['recall'])} to {pct(lab(nh)['recall'])}{below_kw}, and the swap test catches {rng_pct(nh['swap']['caught_range'])} of new allergens instead of {rng_pct(f['swap']['caught_range'])}.
- **Exceptions** hold extra flags at {lab(f)['extra_per_100']} per 100 labels; without them the rate is {lab(ne)['extra_per_100']} and recall {moves(lab(ne)['recall'], lab(f)['recall'])} by {pts(abs(lab(ne)['recall'] - lab(f)['recall']), 0)} points.
- **The refined-oil exemption** gives up {pts(lab(nr)['recall'], lab(f)['recall'])} points of recall for {round(lab(nr)['extra_per_100'] - lab(f)['extra_per_100'], 1)} fewer extra flags per 100 labels; the Declare refined oils setting turns it off.
- **Word boundaries** keep short names from matching inside other words: without them extra flags reach {lab(nb)['extra_per_100']} per 100 labels and other allergens reported in the swap test reach {rng_int(nb['swap']['other_allergens_range'])}.

{out['not_ablated']}
"""
open(os.path.join(RES, "ablation.md"), "w").write(md)
print(md)
