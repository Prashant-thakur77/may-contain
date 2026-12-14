# Build the "real label" set: products whose ingredient text ends with an explicit allergen statement.
import sys, re, hashlib, json, pandas as pd
src, out = sys.argv[1], sys.argv[2]
d = pd.read_parquet(src)
W = r"(?:MILK|EGGS?|WHEAT|SOY(?:BEANS?)?|PEANUTS?|TREE ?NUTS?|FISH|SHELLFISH|CRUSTACEAN SHELLFISH|SESAME|ALMONDS?|PECANS?|WALNUTS?|CASHEWS?|COCONUT|HAZELNUTS?|PISTACHIOS?|ANCHOVY|ANCHOVIES|SHRIMP|CRAB|LOBSTER|SALMON|TUNA|COD|POLLOCK|MACADAMIA|BRAZIL NUTS?|PINE NUTS?|CRAYFISH|CLAMS?|OYSTERS?|SCALLOPS?|MUSSELS?|TILAPIA|CATFISH|HADDOCK|TROUT|SARDINES?|MACKEREL|HAKE|SWAI|SWORDFISH|HALIBUT|FLOUNDER|SOLE|BASA)"
pat = re.compile(r"(?i)[.\s]\s*(?:ALLERGENS?:?\s*)?CONTAINS\s*:?\s+((?:" + W + r"(?:\s*\([A-Z ,&]+\))?\s*(?:,|&|AND)?\s*)+)\.?\s*$")
FISH = "FISH ANCHOVY ANCHOVIES SALMON TUNA COD POLLOCK TILAPIA CATFISH HADDOCK TROUT SARDINE SARDINES MACKEREL HAKE SWAI SWORDFISH HALIBUT FLOUNDER SOLE BASA".split()
SHELL = "SHELLFISH SHRIMP CRAB LOBSTER CRAYFISH CLAM CLAMS OYSTER OYSTERS SCALLOP SCALLOPS MUSSEL MUSSELS".split()
TREE = "ALMOND ALMONDS PECAN PECANS WALNUT WALNUTS CASHEW CASHEWS HAZELNUT HAZELNUTS PISTACHIO PISTACHIOS MACADAMIA".split()
def norm(stmt):
    s = set(); t = stmt.upper()
    for w in re.findall(r"[A-Z]+(?: NUTS?)?", t):
        w2 = w.strip()
        if w2.startswith("MILK"): s.add("milk")
        elif w2.startswith("EGG"): s.add("egg")
        elif w2 == "WHEAT": s.add("wheat")
        elif w2.startswith("SOY"): s.add("soy")
        elif w2.startswith("PEANUT"): s.add("peanut")
        elif w2 == "SESAME": s.add("sesame")
        elif w2 in TREE or w2.startswith("BRAZIL") or w2.startswith("PINE"): s.add("tree_nut")
        elif w2 in SHELL or w2 == "CRUSTACEAN": s.add("shellfish")
        elif w2 in FISH: s.add("fish")
    if "TREE NUT" in t:
        paren = re.search(r"TREE ?NUTS?\s*\(([^)]*)\)", t)
        if not (paren and set(re.findall(r"[A-Z]+", paren.group(1))) <= {"COCONUT", "AND"}): s.add("tree_nut")
    return s
rows = []
for fid, name, ing in zip(d.FOOD_ID, d.FOOD_NAME, d.FOOD_INGREDIENTS.fillna("")):
    m = pat.search(ing)
    if not m: continue
    truth = norm(m.group(1))
    if not truth: continue  # coconut-only statements are dropped (FDA no longer lists coconut as a tree nut)
    body = ing[:m.start()].strip()
    if len(body) < 15: continue
    split = "test" if int(hashlib.sha1(str(fid).encode()).hexdigest(), 16) % 2 else "dev"
    rows.append({"id": str(fid), "name": name, "ingredients": body, "statement": m.group(1).strip(), "truth": sorted(truth), "split": split})
# de-duplicate identical ingredient texts so one recipe sold under many sizes counts once
seen, uniq = set(), []
for r in rows:
    k = r["ingredients"].upper()
    if k in seen: continue
    seen.add(k); uniq.append(r)
json.dump(uniq, open(out, "w"))
print("records", len(rows), "unique recipes", len(uniq), "dev", sum(r["split"] == "dev" for r in uniq), "test", sum(r["split"] == "test" for r in uniq))
