# Allergen detectors. keyword(): the baseline a coordinator would use (search for the allergen's own name).
# derived(): May Contain's rule table (allergen names + derived ingredient names), word-boundary matched.
import re
KEYWORD = {
    "milk": ["milk"], "egg": ["egg", "eggs"], "wheat": ["wheat"], "soy": ["soy", "soya", "soybean", "soybeans"],
    "peanut": ["peanut", "peanuts"], "tree_nut": ["tree nut", "tree nuts", "almond", "almonds", "walnut", "walnuts", "pecan", "pecans", "cashew", "cashews", "hazelnut", "hazelnuts", "pistachio", "pistachios", "macadamia", "brazil nut", "pine nut", "pine nuts"],
    "fish": ["fish"], "shellfish": ["shellfish", "shrimp", "crab", "lobster"], "sesame": ["sesame"],
}
DERIVED = {
    "milk": ["butter", "buttermilk", "cream", "cheese", "cheeses", "whey", "casein", "caseinate", "caseinates", "lactose", "ghee", "yogurt", "yoghurt", "curd", "curds", "kefir", "nonfat dry milk", "lactalbumin", "lactoglobulin", "paneer", "ricotta", "mozzarella", "cheddar", "parmesan", "romano", "asiago", "provolone", "gouda", "swiss", "feta", "brie", "half and half", "sour cream", "custard", "milkfat", "butterfat", "milk fat", "milk solids", "ice cream", "nougat"],
    "egg": ["albumin", "albumen", "egg white", "egg yolk", "yolk", "yolks", "lysozyme", "ovalbumin", "mayonnaise", "meringue", "ovomucoid", "globulin"],
    "wheat": ["flour", "semolina", "durum", "spelt", "farro", "einkorn", "emmer", "kamut", "bulgur", "couscous", "seitan", "farina", "graham", "wheat gluten", "vital wheat gluten", "triticale", "bread crumbs", "breadcrumbs", "panko", "crackers", "pasta", "noodles", "macaroni", "spaghetti", "orzo", "malted wheat"],
    "soy": ["edamame", "miso", "natto", "tempeh", "tofu", "tamari", "shoyu", "soy sauce", "lecithin"],
    "peanut": ["groundnut", "groundnuts", "arachis", "goober", "goobers", "satay", "beer nuts", "monkey nuts"],
    "tree_nut": ["marzipan", "praline", "gianduja", "frangipane", "nougat", "amaretto", "nut paste", "nut butter", "filbert", "filberts", "chestnut", "chestnuts", "shea nut"],
    "fish": ["anchovy", "anchovies", "salmon", "tuna", "cod", "pollock", "tilapia", "catfish", "haddock", "trout", "sardine", "sardines", "mackerel", "hake", "swai", "swordfish", "halibut", "flounder", "sole", "basa", "surimi", "worcestershire", "bonito", "fish sauce", "caesar dressing", "roe", "caviar", "herring", "pangasius", "whitefish", "snapper", "grouper", "mahi"],
    "shellfish": ["crayfish", "crawfish", "langoustine", "prawn", "prawns", "scampi", "krill", "clam", "clams", "oyster", "oysters", "scallop", "scallops", "mussel", "mussels"],
    "sesame": ["tahini", "tahina", "halva", "halvah", "gomasio", "benne", "gingelly", "til"],
}
# Exceptions the rule table applies before matching (things that look like an allergen word but are not one).
EXCEPT = [r"cocoa butter", r"shea butter", r"apple butter", r"peanut butter", r"cream of tartar", r"buckwheat", r"butternut", r"nutmeg", r"water chestnuts?", r"coconut cream", r"coconut milk", r"oat milk", r"almond milk", r"rice milk", r"(?:coconut|rice|corn|oat|potato|tapioca|chickpea|almond|cassava|sorghum|soy|soya|rye|barley|malted barley|pea|bean|lentil|quinoa|millet|teff|amaranth|arrowroot|banana|flax|hemp|chestnut|cricket|garbanzo|fava|sweet potato|plantain|tigernut|masa|nut) flours?", r"coconut", r"sunflower lecithin", r"canola lecithin", r"egg ?plant", r"cream soda", r"creamer", r"rice noodles", r"bean thread noodles", r"rice pasta", r"corn pasta", r"cauliflower crackers", r"rice crackers"]
EXC = re.compile(r"\b(?:" + "|".join(EXCEPT) + r")\b", re.I)
def _rx(words): return re.compile(r"\b(?:" + "|".join(re.escape(w) for w in sorted(words, key=len, reverse=True)) + r")\b", re.I)
KW = {a: _rx(w) for a, w in KEYWORD.items()}
DV = {a: _rx(KEYWORD[a] + DERIVED[a]) for a in KEYWORD}
def keyword(text): return {a for a, r in KW.items() if r.search(text)}
# Highly refined oils are exempt from US allergen labelling (FALCPA). The rule table notes them but does not flag them.
REFINED = re.compile(r"\b(?:(?:partially |fully )?hydrogenated |refined |expeller[- ]pressed )?(?:soybean|soy|peanut)(?: and/or [a-z]+)? oils?\b|\bvegetable oils? \([^)]*\)|\b(?:soybean|peanut)(?:,| and| or|/)", re.I)
def derived(text, evidence=False, declare_refined_oils=False):
    t = EXC.sub(" ", text if declare_refined_oils else REFINED.sub(" ", text))
    hits = {}
    for a, r in DV.items():
        m = r.search(t)
        if m: hits[a] = m.group(0)
    # nut butters / nut milks that EXC blanked still carry their nut
    if re.search(r"\bpeanut butter\b", text, re.I): hits.setdefault("peanut", "peanut butter")
    if re.search(r"\balmond (?:milk|flour|butter)\b", text, re.I): hits.setdefault("tree_nut", "almond")
    return hits if evidence else set(hits)
