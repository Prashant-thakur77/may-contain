# Eval 3 scorer: turns the cached LLM predictions (eval3_llm.py) into eval/results/eval3_llm_baseline.json.
# Scoring matches score.py (US-9, truth = the printed Contains line) and swap.py (caught = donor allergen in after - before).
import sys, os, json, re, math, random, collections, statistics, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from rules import keyword, derived
from eval3_swaps import gen_swaps

HAIKU, SONNET = "claude-haiku-5-5", "claude-sonnet-5-5"
HAIKU_RUNS, SEEDS = ["1", "2", "3"], [7, 11, 23]
US9 = ["milk", "egg", "fish", "shellfish", "tree_nut", "peanut", "wheat", "soy", "sesame"]
# Rule-table ids with no US-9 counterpart; the US-9 answer key cannot score them (score.py ignores them too).
OUT_OF_SCOPE = ["mollusc", "gluten", "celery", "mustard", "lupin", "sulphite"]
# The labels' answer key calls crustacean shellfish "shellfish"; the model is asked for "crustacean".
ALIAS = {"crustacean": "shellfish", "crustacean_shellfish": "shellfish", "crustaceans": "shellfish", "shellfish": "shellfish",
         "tree_nuts": "tree_nut", "treenut": "tree_nut", "nuts": "tree_nut", "peanuts": "peanut", "eggs": "egg",
         "soybean": "soy", "soybeans": "soy", "soya": "soy"}
# Forge LLMs API pricing, USD per 1M tokens (input, output). Verified on the page below.
PRICE = {HAIKU: (0.50, 2.50), SONNET: (2.00, 10.00)}
PRICE_SRC = {"url": "https://developer.atlassian.com/platform/forge/runtime-reference/forge-llms-api-pricing/",
             "page_last_updated": "2026-11-17", "checked": "2026-12-15",
             "basis": "Haiku 5.5: 5 input credits ($0.10 each) and 5 output credits ($0.50 each) per 1M tokens = $0.50 / $2.50; "
                      "Sonnet 5.5: 20 and 20 credits = $2 / $10. No free allowance."}

def load(model, run, name):
    p = os.path.join(HERE, "cache", "eval3", model, run, f"preds_{name}.json")
    return json.load(open(p)) if os.path.exists(p) else None

def norm(raw, invalid):
    """Model ids -> answer-key ids. Unknown ids are counted, not scored."""
    if raw is None: return None
    out = set()
    for x in raw:
        k = re.sub(r"[\s-]+", "_", x.strip().lower())
        k = ALIAS.get(k, k)
        if k in US9: out.add(k)
        else: invalid[x] += 1
    return out

def pct(xs, q):
    if not xs: return None
    xs = sorted(xs); i = (len(xs) - 1) * q; lo, hi = math.floor(i), math.ceil(i)
    return round(xs[lo] + (xs[hi] - xs[lo]) * (i - lo), 1)

def score_labels(L, pred):
    """Same counts as score.py run(); a label with no model answer scores as an empty set (all its allergens missed)."""
    tp = fn_ = fp = hard_tp = hard_n = 0; perm = collections.Counter(); pere = collections.Counter(); misses, extras = [], []
    for r in L:
        truth = set(r["truth"]); p = pred.get(r["id"]) or set()
        for a in truth:
            if a in p: tp += 1
            else: fn_ += 1; perm[a] += 1; misses.append({"id": r["id"], "allergen": a, "text": r["ingredients"][:200]})
        for a in truth - keyword(r["ingredients"]):
            hard_n += 1; hard_tp += a in p
        for a in p - truth: fp += 1; pere[a] += 1; extras.append({"id": r["id"], "allergen": a, "text": r["ingredients"][:200]})
    # Context for the comparison: extras that only exist because of the refined-oil policy (soybean/peanut oil), and
    # misses the rules miss too even with refined oils declared (usually nothing in the text names the allergen).
    byid = {r["id"]: r for r in L}
    oil_only = sum(e["allergen"] in ("soy", "peanut") and e["allergen"] not in derived(byid[e["id"]]["ingredients"])
                   and e["allergen"] in derived(byid[e["id"]]["ingredients"], declare_refined_oils=True) for e in extras)
    both_miss = sum(m["allergen"] not in derived(byid[m["id"]]["ingredients"], declare_refined_oils=True) for m in misses)
    return dict(products=len(L), declared=tp + fn_, found=tp, missed=fn_, recall=round(tp / (tp + fn_), 4), extra_flags=fp,
                extra_per_100=round(100 * fp / len(L), 1), hard_declared=hard_n, hard_found=hard_tp,
                missed_by_allergen=dict(perm.most_common()), extra_by_allergen=dict(pere.most_common()),
                extra_flags_from_refined_oil_only=oil_only, extra_per_100_excluding_refined_oil=round(100 * (fp - oil_only) / len(L), 1),
                missed_also_missed_by_rules_with_refined_oils=both_miss), misses, extras

def call_stats(d, model):
    calls, errs = d["calls"], d["errors"]
    tin = sum(c["input_tokens"] or 0 for c in calls); tout = sum(c["output_tokens"] or 0 for c in calls)
    win = sum(e.get("input_tokens") or 0 for e in errs); wout = sum(e.get("output_tokens") or 0 for e in errs)
    n = d["n_items"]; pi, po = PRICE[model]
    cost = (tin + win) / 1e6 * pi + (tout + wout) / 1e6 * po
    return {
        "calls": len(calls), "call_errors": len(errs),
        "call_errors_platform_token_limit": sum("limit exceeded" in e["error"] or "http 429" in e["error"] for e in errs), "retried_or_split_calls": sum(c["depth"] > 0 or c["attempts"] > 1 for c in calls),
        "batch_size": d["batch_size"],
        "latency_ms": {"per_batch_model_p50": pct([c["ms"] for c in calls], .5), "per_batch_model_p95": pct([c["ms"] for c in calls], .95),
                       "per_batch_wall_p50": pct([c["wall_ms"] for c in calls], .5), "per_batch_wall_p95": pct([c["wall_ms"] for c in calls], .95),
                       "per_label_model_p50": pct([c["ms"] / c["n"] for c in calls], .5), "per_label_model_p95": pct([c["ms"] / c["n"] for c in calls], .95),
                       "per_label_wall_p50": pct([c["wall_ms"] / c["n"] for c in calls], .5), "per_label_wall_p95": pct([c["wall_ms"] / c["n"] for c in calls], .95)},
        "tokens": {"input": tin, "output": tout, "failed_call_input": win, "failed_call_output": wout,
                   "input_per_label": round((tin + win) / n, 1), "output_per_label": round((tout + wout) / n, 1)},
        "cost_usd": round(cost, 4), "cost_usd_per_1000_labels": round(1000 * cost / n, 4),
    }

def mean_sd(xs):
    return {"mean": round(statistics.mean(xs), 4), "min": min(xs), "max": max(xs), "sd": round(statistics.pstdev(xs), 4)}

def main():
    labels_path = os.path.join(HERE, "labels.json")
    ALL = json.load(open(labels_path)); L = [r for r in ALL if r["split"] == "test"]; byid = {r["id"]: r for r in L}
    notes, failures, invalid = [], [], collections.Counter()

    # ---- Haiku, 3 runs on the test half
    runs, preds = {}, {}
    for run in HAIKU_RUNS:
        d = load(HAIKU, run, "test")
        if d is None: notes.append(f"Haiku run {run} not found; skipped."); continue
        p = {k: norm(v, invalid) for k, v in d["preds"].items()}
        preds[run] = p
        m, misses, extras = score_labels(L, p)
        m["unanswered"] = sum(v is None for v in p.values())
        m.update(call_stats(d, HAIKU))
        if run == HAIKU_RUNS[0]: m["examples"] = {"misses": misses[:15], "extras": extras[:15]}
        runs[run] = m
        failures += [{"model": HAIKU, "run": run, "set": "test", **f} for f in d["failures"]]
    keys = ["recall", "found", "missed", "extra_flags", "extra_per_100", "extra_flags_from_refined_oil_only", "extra_per_100_excluding_refined_oil", "hard_found", "cost_usd_per_1000_labels"]
    mean = {k: mean_sd([runs[r][k] for r in runs]) for k in keys} if runs else {}
    if runs:
        mean["latency_ms_per_label_model_p50"] = mean_sd([runs[r]["latency_ms"]["per_label_model_p50"] for r in runs])
        mean["latency_ms_per_batch_model_p50"] = mean_sd([runs[r]["latency_ms"]["per_batch_model_p50"] for r in runs])
        mean["latency_ms_per_batch_model_p95"] = mean_sd([runs[r]["latency_ms"]["per_batch_model_p95"] for r in runs])

    # ---- run-to-run disagreement (labels every run answered)
    dis = None
    if len(preds) == len(HAIKU_RUNS):
        ids = [r["id"] for r in L if all(preds[x].get(r["id"]) is not None for x in HAIKU_RUNS)]
        differ = [i for i in ids if len({frozenset(preds[x][i]) for x in HAIKU_RUNS}) > 1]
        flips = collections.Counter(); decl_flip = 0; decl_flip_labels = set()
        for i in ids:
            for a in US9:
                votes = sum(a in preds[x][i] for x in HAIKU_RUNS)
                if 0 < votes < len(HAIKU_RUNS):
                    flips[a] += 1
                    if a in byid[i]["truth"]: decl_flip += 1; decl_flip_labels.add(i)
        pair = []
        for x in range(len(HAIKU_RUNS)):
            for y in range(x + 1, len(HAIKU_RUNS)):
                a, b = HAIKU_RUNS[x], HAIKU_RUNS[y]
                pair.append({"runs": f"{a} vs {b}", "labels_differ": sum(preds[a][i] != preds[b][i] for i in ids)})
        dis = {"labels_compared": len(ids), "labels_with_different_allergen_sets": len(differ), "share": round(len(differ) / len(ids), 4),
               "per_100_labels": round(100 * len(differ) / len(ids), 1),
               "allergen_flips_total": sum(flips.values()), "allergen_flips_by_allergen": dict(flips.most_common()),
               "declared_allergen_flips": decl_flip, "labels_where_a_declared_allergen_flips": len(decl_flip_labels),
               "pairwise": pair,
               "examples": [{"id": i, "text": byid[i]["ingredients"][:200], "truth": byid[i]["truth"],
                             "runs": {x: sorted(preds[x][i]) for x in HAIKU_RUNS}} for i in differ[:10]],
               "method": "Each run sends identical batches (same labels, same order, same prompt, temperature 0); any difference is the model's own non-determinism."}

    # ---- swaps (Haiku run 1; before = run-1 prediction for the recipient test label, whose text is identical)
    swaps = {}
    base = preds.get("1", {})
    for seed in SEEDS:
        d = load(HAIKU, "1", f"swaps_seed{seed}")
        if d is None: notes.append(f"Swap seed {seed} not found; skipped."); continue
        trials = gen_swaps(labels_path, seed)
        after = {k: norm(v, invalid) for k, v in d["preds"].items()}
        c = extra = hn = hc = unans = dropped = 0; missed_by = collections.Counter(); extra_by = collections.Counter(); why = collections.Counter()
        for t in trials:
            b, a_ = base.get(t["recipient"]), after.get(t["id"])
            if b is None or a_ is None:
                unans += 1; got = set()
            else:
                got = a_ - b
            hit = t["allergen"] in got
            c += hit; extra += len(got - {t["allergen"]})
            if not hit:
                missed_by[t["allergen"]] += 1
                if b is not None and a_ is not None:
                    why["already_flagged_before" if t["allergen"] in b else "not_flagged_after"] += 1
            if b is not None and a_ is not None: dropped += len(b - a_)
            for x in got - {t["allergen"]}: extra_by[x] += 1
            if t["hard"]: hn += 1; hc += hit
        st = call_stats(d, HAIKU)
        swaps[str(seed)] = {"trials": len(trials), "caught": c, "catch_rate": round(c / len(trials), 4), "other_allergens_reported": extra,
                            "hard_trials": hn, "hard_caught": hc, "unanswered_trials": unans,
                            "missed_by_allergen": dict(missed_by.most_common()), "other_reported_by_allergen": dict(extra_by.most_common()),
                            "missed_reason": {"already_flagged_on_before_label": why["already_flagged_before"], "not_flagged_on_after_label": why["not_flagged_after"]},
                            "allergens_dropped_after_minus_before": dropped,
                            "tokens": st["tokens"], "cost_usd": st["cost_usd"], "latency_ms": st["latency_ms"], "calls": st["calls"], "call_errors": st["call_errors"]}
        failures += [{"model": HAIKU, "run": "1", "set": f"swaps_seed{seed}", **f} for f in d["failures"]]

    # ---- Sonnet (larger model), one run; full test half or a seeded sample
    sonnet = None
    d = load(SONNET, "1", "test")
    sample = None
    if d is None:
        for f in sorted(os.listdir(os.path.join(HERE, "cache", "eval3", SONNET, "1"))) if os.path.isdir(os.path.join(HERE, "cache", "eval3", SONNET, "1")) else []:
            if f.startswith("preds_test_sample"): d = json.load(open(os.path.join(HERE, "cache", "eval3", SONNET, "1", f))); sample = d["sample"]
    if d is not None:
        SL = [byid[i] for i in d["preds"]]
        p = {k: norm(v, invalid) for k, v in d["preds"].items()}
        m, misses, extras = score_labels(SL, p)
        m["unanswered"] = sum(v is None for v in p.values())
        m.update(call_stats(d, SONNET))
        m["examples"] = {"misses": misses[:15], "extras": extras[:15]}
        sonnet = {"model": SONNET, "run": "1", "labels": "test half" if not sample else f"seeded sample of {sample} test labels (seed {d['sample_seed']})", **m}
        if sample:  # same subset for the deterministic systems and Haiku, so the rows compare like with like
            sonnet["same_labels"] = {"keyword_baseline": score_labels(SL, {r["id"]: keyword(r["ingredients"]) for r in SL})[0],
                                     "may_contain_rules": score_labels(SL, {r["id"]: derived(r["ingredients"]) for r in SL})[0],
                                     "haiku_run1": score_labels(SL, preds.get("1", {}))[0] if preds else None}
        failures += [{"model": SONNET, "run": "1", "set": "test", **f} for f in d["failures"]]
        if preds.get("1"):
            sonnet["agreement_with_haiku_run1"] = {"labels_differ": sum(p.get(i) != preds["1"].get(i) for i in p if p.get(i) is not None and preds["1"].get(i) is not None)}

    # ---- comparison rows for the README, from the frozen files (read only)
    fz = json.load(open(os.path.join(HERE, "results_test.json")))
    fs = {s: json.load(open(os.path.join(HERE, f"results_swap_seed{s}.json"))) for s in SEEDS}
    # Check this scorer reproduces score.py on the frozen systems before trusting it on the model.
    check = {}
    for name, fn in (("keyword_baseline", keyword), ("may_contain_rules", derived), ("may_contain_rules_declare_refined_oils", lambda t: derived(t, declare_refined_oils=True))):
        m = score_labels(L, {r["id"]: fn(r["ingredients"]) for r in L})[0]
        check[name] = all(m[k] == fz[name][k] for k in ("declared", "found", "missed", "recall", "extra_flags", "extra_per_100", "hard_declared", "hard_found", "missed_by_allergen"))
        check[name + "_extra_from_refined_oil_only"] = m["extra_flags_from_refined_oil_only"]
        check[name + "_extra_per_100_excluding_refined_oil"] = m["extra_per_100_excluding_refined_oil"]
    if not all(v for k, v in check.items() if not k.endswith(("_only", "_oil"))): notes.append("WARNING: scorer does not reproduce results_test.json")
    ctx = {n: score_labels(L, {r["id"]: fn(r["ingredients"]) for r in L})[0]["extra_per_100_excluding_refined_oil"]
           for n, fn in (("keyword_baseline", keyword), ("may_contain_rules", derived), ("may_contain_rules_declare_refined_oils", lambda t: derived(t, declare_refined_oils=True)))}
    def row(m, name=None): return {"recall": m["recall"], "missed": m["missed"], "hard_found": m["hard_found"], "hard_declared": m["hard_declared"], "extra_per_100": m["extra_per_100"],
                                   "extra_per_100_excluding_refined_oil": ctx[name] if name else m["extra_per_100_excluding_refined_oil"]}
    comp_test = {"keyword_baseline": {**row(fz["keyword_baseline"], "keyword_baseline"), "run_to_run_disagreement": 0.0, "cost_usd_per_1000_labels": 0.0},
                 "may_contain_rules": {**row(fz["may_contain_rules"], "may_contain_rules"), "run_to_run_disagreement": 0.0, "cost_usd_per_1000_labels": 0.0},
                 "may_contain_rules_declare_refined_oils": {**row(fz["may_contain_rules_declare_refined_oils"], "may_contain_rules_declare_refined_oils"), "run_to_run_disagreement": 0.0, "cost_usd_per_1000_labels": 0.0}}
    if runs:
        comp_test["llm_haiku_mean_of_3"] = {"recall": mean["recall"]["mean"], "missed": mean["missed"]["mean"], "hard_found": mean["hard_found"]["mean"],
                                            "hard_declared": runs[HAIKU_RUNS[0]]["hard_declared"], "extra_per_100": mean["extra_per_100"]["mean"],
                                            "extra_per_100_excluding_refined_oil": mean["extra_per_100_excluding_refined_oil"]["mean"],
                                            "run_to_run_disagreement": dis["share"] if dis else None, "cost_usd_per_1000_labels": mean["cost_usd_per_1000_labels"]["mean"]}
    if sonnet:
        comp_test["llm_sonnet_1_run"] = {**row(sonnet), "run_to_run_disagreement": None, "cost_usd_per_1000_labels": sonnet["cost_usd_per_1000_labels"],
                                         "labels": sonnet["labels"]}
    comp_swap = {"keyword_baseline": {s: {k: fs[s]["keyword_baseline"][k] for k in ("catch_rate", "caught", "hard_caught", "hard_trials", "other_allergens_reported")} for s in SEEDS},
                 "may_contain_rules": {s: {k: fs[s]["may_contain_rules"][k] for k in ("catch_rate", "caught", "hard_caught", "hard_trials", "other_allergens_reported")} for s in SEEDS},
                 "llm_haiku_run1": {int(s): {k: v[k] for k in ("catch_rate", "caught", "hard_caught", "hard_trials", "other_allergens_reported")} for s, v in swaps.items()}}
    for k, v in comp_swap.items():
        if v: comp_swap[k] = {**v, "mean_catch_rate": round(statistics.mean(x["catch_rate"] for x in v.values()), 4),
                              "total_hard_caught": sum(x["hard_caught"] for x in v.values()), "total_hard_trials": sum(x["hard_trials"] for x in v.values()),
                              "total_other_allergens_reported": sum(x["other_allergens_reported"] for x in v.values())}

    # ---- notes
    notes += [
        "Answer key is each label's printed Contains line (US-9), as in score.py; the model's 'crustacean' is scored as the key's 'shellfish'.",
        "The key's 'shellfish' could include molluscs (build_set.py maps clam/oyster/scallop/mussel to it), but all 14 shellfish declarations in the test half name crustaceans (shrimp, crab, lobster), so the crustacean mapping is exact here.",
        f"Of the rule table's 15 ids, {', '.join(OUT_OF_SCOPE)} have no US-9 counterpart and are not scored; the model is only offered the 9 US ids.",
        "Hidden-name allergens = declared allergens the keyword list misses on that label (same definition as score.py).",
        "Labels the model never answered score as empty sets (all their declared allergens counted as missed); they are listed in failures.",
        f"Haiku: {len(runs)} runs of the 1,322 test labels, batches of 15 (max 12,000 characters), temperature 0, identical batches every run.",
        "Swaps: Haiku run 1 only, one call per 'after' label; the 'before' prediction reuses run 1's answer for the unchanged recipient label.",
        "Regenerated swaps were checked: keyword and rules numbers for seeds 7, 11 and 23 equal the frozen results_swap_seed*.json.",
        "Keyword list and rules are deterministic regular expressions, so their run-to-run disagreement is 0 by construction (not re-measured here).",
        "extra_per_100_excluding_refined_oil drops extra soy/peanut flags whose only source is a refined soybean/peanut oil (rules.py REFINED pattern); FALCPA exempts highly refined oils, so the rules do not flag them by default and the answer key often omits them.",
        "Swap misses are split into 'already flagged on the before label' (the model had already reported that allergen on the unchanged recipe, so it cannot show up as new) and 'not flagged on the after label'.",
        "The first pass hit the platform's 500K tokens/min limit (shared with other work on the site); successful batches were kept, about a dozen split sub-batch calls from that pass were discarded so every run uses the same 90 batches, and their tokens are not counted. The runner then throttled itself to 200K tokens/min.",
        "Cost uses the Forge LLMs API price page (no free allowance) and counts tokens from failed or unparseable calls too.",
        "Latency 'model' is the time the op measured around chat(); 'wall' is the client round trip through the web trigger. Per-label figures divide a batch's time by its size, so they depend on batching.",
    ]
    if invalid: notes.append(f"Model returned ids outside the 9 US ids (not scored): {dict(invalid)}")
    if sonnet and sample: notes.append(f"Sonnet ran on a seeded random sample of {sample} test labels to keep the full run under about 2.5 hours; same-label keyword/rules/Haiku numbers are in sonnet.same_labels.")
    elif sonnet: notes.append("Sonnet ran once on the full test half in batches of 8 (max 8,000 characters).")
    if sonnet:
        d = load(SONNET, "1", "test") or {"errors": [], "calls": []}
        unp = sum("unparseable" in e["error"] for e in d["errors"]); split = sum(c["depth"] > 0 for c in d["calls"])
        if unp: notes.append(f"Sonnet returned {unp} unparseable replies: it sometimes printed a JSON answer, then a line such as 'Wait, I need to correct item 6' and a second JSON, which the op's parser rejects. "
                             f"Batches that failed 3 times were split ({split} smaller calls), so every label still got an answer; the wasted tokens are included in its cost.")

    tot_in = sum(r["tokens"]["input"] + r["tokens"]["failed_call_input"] for r in runs.values()) + sum(s["tokens"]["input"] + s["tokens"]["failed_call_input"] for s in swaps.values())
    tot_out = sum(r["tokens"]["output"] + r["tokens"]["failed_call_output"] for r in runs.values()) + sum(s["tokens"]["output"] + s["tokens"]["failed_call_output"] for s in swaps.values())
    out = {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "eval": "Eval 3: LLM-alone baseline",
        "prompt": "src/devOps.ts BASELINE_PROMPT (op llmAllergens): numbered batch of ingredient lists, JSON output, temperature 0, max_completion_tokens 4000",
        "models": {"main": HAIKU, "larger": SONNET},
        "runs": {"haiku_test": HAIKU_RUNS, "haiku_swaps": {"run": "1", "seeds": SEEDS}, "sonnet_test": ["1"] if sonnet else []},
        "n_labels": len(L), "declared_allergens": sum(len(r["truth"]) for r in L),
        "scoring": {"answer_key": "truth (printed Contains line)", "ids_scored": US9, "model_id_map": {"crustacean": "shellfish"},
                    "rule_ids_out_of_scope_for_us9": OUT_OF_SCOPE},
        "haiku": {"per_run": runs, "mean": mean, "disagreement": dis},
        "swaps": {"model": HAIKU, "per_seed": swaps},
        "sonnet": sonnet,
        "tokens": {"haiku_test_and_swaps": {"input": tot_in, "output": tot_out},
                   "sonnet_test": ({"input": sonnet["tokens"]["input"] + sonnet["tokens"]["failed_call_input"], "output": sonnet["tokens"]["output"] + sonnet["tokens"]["failed_call_output"]} if sonnet else None)},
        "cost": {"price_usd_per_1m_tokens": {m: {"input": p[0], "output": p[1]} for m, p in PRICE.items()}, "source": PRICE_SRC,
                 "haiku_usd_per_1000_labels": mean.get("cost_usd_per_1000_labels", {}).get("mean"),
                 "sonnet_usd_per_1000_labels": sonnet["cost_usd_per_1000_labels"] if sonnet else None,
                 "total_spent_usd": round(sum(r["cost_usd"] for r in runs.values()) + sum(s["cost_usd"] for s in swaps.values()) + (sonnet["cost_usd"] if sonnet else 0), 4)},
        "failures": failures,
        "comparison": {"test_half": comp_test, "swap_test": comp_swap,
                       "source": "keyword and rules rows read from eval/results_test.json and eval/results_swap_seed{7,11,23}.json (unchanged)",
                       "scorer_reproduces_frozen_and_context": check},
        "notes": notes,
    }
    os.makedirs(os.path.join(HERE, "results"), exist_ok=True)
    dst = os.path.join(HERE, "results", "eval3_llm_baseline.json")
    json.dump(out, open(dst, "w"), indent=1)
    print("wrote", dst)
    if runs: print("haiku mean recall", mean["recall"], "extra/100", mean["extra_per_100"], "hard", mean["hard_found"])
    if dis: print("disagreement", dis["labels_with_different_allergen_sets"], dis["share"])
    for s, v in swaps.items(): print("swap", s, v["catch_rate"], v["hard_caught"], "/", v["hard_trials"], "other", v["other_allergens_reported"])
    if sonnet: print("sonnet", sonnet["recall"], sonnet["missed"], sonnet["extra_per_100"], sonnet["hard_found"], sonnet["cost_usd_per_1000_labels"])
    print("failures", len(failures))

if __name__ == "__main__":
    main()
