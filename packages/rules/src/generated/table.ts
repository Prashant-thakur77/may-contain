// Built from data/*.yaml by scripts/gen-table.mjs. Edit the YAML, then run `npm run gen`.
import type { RuleTable } from '../types.js';

export const RULES_VERSION = '867f7bb1';

export const TABLE: RuleTable = {
 "sources": {
  "fda_allergies": {
   "label": "FDA: Food Allergies (FALCPA 2004, FASTER Act 2021)",
   "url": "https://www.fda.gov/food/nutrition-food-labeling-and-critical-foods/food-allergies"
  },
  "fda_qa": {
   "label": "FDA Guidance: Questions and Answers Regarding Food Allergens, Edition 5",
   "url": "https://www.fda.gov/media/117410/download"
  },
  "fda_faq": {
   "label": "FDA: Food Allergen Labeling Guidance FAQ (tree nut list, Jan 2025)",
   "url": "https://www.fda.gov/food/food-allergensgluten-free-guidance-documents-regulatory-information/frequently-asked-questions-food-allergen-labeling-guidance-industry"
  },
  "eu_annex2": {
   "label": "EUR-Lex: Regulation (EU) No 1169/2011, Annex II",
   "url": "https://eur-lex.europa.eu/eli/reg/2011/1169/oj"
  },
  "eu_art21": {
   "label": "Regulation (EU) No 1169/2011, Article 21 (emphasis in the ingredient list)",
   "url": "https://www.legislation.gov.uk/eur/2011/1169/article/21/data.htm?view=plain"
  },
  "uk_annex2": {
   "label": "FSA / UK retained Regulation 1169/2011, Annex II",
   "url": "https://www.legislation.gov.uk/eur/2011/1169/annex/II"
  },
  "fsa_guidance": {
   "label": "FSA: Allergen guidance for food businesses",
   "url": "https://www.gov.uk/government/publications/allergen-guidance-for-food-businesses"
  },
  "fsa_ppds": {
   "label": "FSA: Allergen labelling for prepacked for direct sale (PPDS) food",
   "url": "https://www.gov.uk/government/publications/introduction-to-allergen-labelling-for-ppds-food/introduction-to-allergen-labelling-for-ppds-food"
  },
  "fsa_pal": {
   "label": "FSA: Precautionary allergen labelling",
   "url": "https://www.gov.uk/government/publications/precautionary-allergen-labelling/precautionary-allergen-labelling"
  },
  "cfia": {
   "label": "Health Canada / CFIA: How to label allergens",
   "url": "https://inspection.canada.ca/en/food-labels/labelling/industry/how-label-allergens"
  },
  "hc_sesame": {
   "label": "Health Canada: Sesame, a priority food allergen",
   "url": "https://www.canada.ca/en/health-canada/services/food-nutrition/reports-publications/food-safety/sesame-priority-food-allergen.html"
  },
  "fsanz": {
   "label": "FSANZ: Allergen labelling (PEAL)",
   "url": "https://www.foodstandards.gov.au/business/labelling/allergen-labelling"
  },
  "fare_label": {
   "label": "FARE: How to Read a Label",
   "url": "https://www.foodallergy.org/media/1706/download"
  },
  "fare_tips": {
   "label": "FARE: Tips for avoiding your allergens",
   "url": "https://www.foodallergy.org/resources/tips-avoiding-your-allergens"
  },
  "quebec": {
   "label": "Gouvernement du Québec: Allergens and other names for them",
   "url": "https://www.quebec.ca/en/health/nutrition/food-allergies/allergens-and-other-names-for-them"
  },
  "auk_lupin": {
   "label": "Anaphylaxis UK: Lupin allergy factsheet",
   "url": "https://anaphylaxis.org.uk/fact-sheet/lupin-allergy"
  },
  "fda_gluten_free": {
   "label": "FDA: Gluten-free labeling of foods (21 CFR 101.91, below 20 ppm gluten)",
   "url": "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-F/section-101.91"
  },
  "eu_gluten_free": {
   "label": "Commission Implementing Regulation (EU) No 828/2014 (gluten-free: 20 mg/kg)",
   "url": "https://eur-lex.europa.eu/eli/reg_impl/2014/828/oj"
  }
 },
 "markets": {
  "US": {
   "label": "United States",
   "law": "fda_allergies",
   "declaration": "contains-line",
   "precautionary": "fda_qa"
  },
  "EU": {
   "label": "European Union",
   "law": "eu_annex2",
   "declaration": "emphasis",
   "precautionary": "eu_art21"
  },
  "UK": {
   "label": "United Kingdom",
   "law": "uk_annex2",
   "declaration": "emphasis",
   "precautionary": "fsa_pal"
  },
  "CA": {
   "label": "Canada",
   "law": "cfia",
   "declaration": "contains-line",
   "precautionary": "cfia"
  },
  "ANZ": {
   "label": "Australia and New Zealand",
   "law": "fsanz",
   "declaration": "emphasis-and-contains",
   "precautionary": "fsanz"
  }
 },
 "allergens": {
  "milk": {
   "id": "milk",
   "icon": "milk",
   "names": {
    "US": "Milk",
    "EU": "Milk",
    "UK": "Milk",
    "CA": "Milk",
    "ANZ": "Milk"
   },
   "markets": [
    "US",
    "EU",
    "UK",
    "CA",
    "ANZ"
   ],
   "law": {
    "US": "fda_allergies",
    "EU": "eu_annex2",
    "UK": "uk_annex2",
    "CA": "cfia",
    "ANZ": "fsanz"
   },
   "sources": [
    "fda_allergies",
    "fda_faq",
    "eu_annex2",
    "uk_annex2",
    "cfia",
    "fsanz",
    "fare_label"
   ],
   "includes": [],
   "reason": {},
   "not_in": {},
   "rules": [
    {
     "id": "milk",
     "rule_id": "milk.name.milk",
     "kind": "name",
     "terms": [
      "milks",
      "milk"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "butter",
     "rule_id": "milk.derived.butter",
     "kind": "derived",
     "terms": [
      "butter"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "dairy",
     "rule_id": "milk.derived.dairy",
     "kind": "derived",
     "terms": [
      "dairy",
      "dairy solids",
      "dairy powder"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "buttermilk",
     "rule_id": "milk.derived.buttermilk",
     "kind": "derived",
     "terms": [
      "buttermilk"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "cream",
     "rule_id": "milk.derived.cream",
     "kind": "derived",
     "terms": [
      "cream"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "cheese",
     "rule_id": "milk.derived.cheese",
     "kind": "derived",
     "terms": [
      "cheeses",
      "cheese"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "whey",
     "rule_id": "milk.derived.whey",
     "kind": "derived",
     "terms": [
      "whey"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "casein",
     "rule_id": "milk.derived.casein",
     "kind": "derived",
     "terms": [
      "caseins",
      "casein"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "caseinate",
     "rule_id": "milk.derived.caseinate",
     "kind": "derived",
     "terms": [
      "caseinates",
      "caseinate"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "lactose",
     "rule_id": "milk.derived.lactose",
     "kind": "derived",
     "terms": [
      "lactose"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "ghee",
     "rule_id": "milk.derived.ghee",
     "kind": "derived",
     "terms": [
      "ghee"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "yogurt",
     "rule_id": "milk.derived.yogurt",
     "kind": "derived",
     "terms": [
      "yogurts",
      "yogurt",
      "yoghurts",
      "yoghurt",
      "yoghourt"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "curd",
     "rule_id": "milk.derived.curd",
     "kind": "derived",
     "terms": [
      "curds",
      "curd"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "kefir",
     "rule_id": "milk.derived.kefir",
     "kind": "derived",
     "terms": [
      "kefir"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "nonfat_dry_milk",
     "rule_id": "milk.derived.nonfat_dry_milk",
     "kind": "derived",
     "terms": [
      "nonfat dry milk",
      "non fat dry milk"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "lactalbumin",
     "rule_id": "milk.derived.lactalbumin",
     "kind": "derived",
     "terms": [
      "lactalbumin"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "lactoglobulin",
     "rule_id": "milk.derived.lactoglobulin",
     "kind": "derived",
     "terms": [
      "lactoglobulin"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "lactoferrin",
     "rule_id": "milk.derived.lactoferrin",
     "kind": "derived",
     "terms": [
      "lactoferrin"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "recaldent",
     "rule_id": "milk.derived.recaldent",
     "kind": "derived",
     "terms": [
      "recaldent"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "paneer",
     "rule_id": "milk.derived.paneer",
     "kind": "derived",
     "terms": [
      "paneer"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "ricotta",
     "rule_id": "milk.derived.ricotta",
     "kind": "derived",
     "terms": [
      "ricotta"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "mozzarella",
     "rule_id": "milk.derived.mozzarella",
     "kind": "derived",
     "terms": [
      "mozzarella"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "cheddar",
     "rule_id": "milk.derived.cheddar",
     "kind": "derived",
     "terms": [
      "cheddar"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "parmesan",
     "rule_id": "milk.derived.parmesan",
     "kind": "derived",
     "terms": [
      "parmesan",
      "parmigiano reggiano",
      "parmigiano"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "romano",
     "rule_id": "milk.derived.romano",
     "kind": "derived",
     "terms": [
      "romano"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "pecorino",
     "rule_id": "milk.derived.pecorino",
     "kind": "derived",
     "terms": [
      "pecorino"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "asiago",
     "rule_id": "milk.derived.asiago",
     "kind": "derived",
     "terms": [
      "asiago"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "provolone",
     "rule_id": "milk.derived.provolone",
     "kind": "derived",
     "terms": [
      "provolone"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "gouda",
     "rule_id": "milk.derived.gouda",
     "kind": "derived",
     "terms": [
      "gouda"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "edam",
     "rule_id": "milk.derived.edam",
     "kind": "derived",
     "terms": [
      "edam"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "swiss",
     "rule_id": "milk.derived.swiss",
     "kind": "derived",
     "terms": [
      "swiss"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "gruyere",
     "rule_id": "milk.derived.gruyere",
     "kind": "derived",
     "terms": [
      "gruyere",
      "gruyère"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "emmental",
     "rule_id": "milk.derived.emmental",
     "kind": "derived",
     "terms": [
      "emmental",
      "emmentaler"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "feta",
     "rule_id": "milk.derived.feta",
     "kind": "derived",
     "terms": [
      "feta"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "brie",
     "rule_id": "milk.derived.brie",
     "kind": "derived",
     "terms": [
      "brie"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "camembert",
     "rule_id": "milk.derived.camembert",
     "kind": "derived",
     "terms": [
      "camembert"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "mascarpone",
     "rule_id": "milk.derived.mascarpone",
     "kind": "derived",
     "terms": [
      "mascarpone"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "havarti",
     "rule_id": "milk.derived.havarti",
     "kind": "derived",
     "terms": [
      "havarti"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "muenster",
     "rule_id": "milk.derived.muenster",
     "kind": "derived",
     "terms": [
      "muenster",
      "munster"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "colby",
     "rule_id": "milk.derived.colby",
     "kind": "derived",
     "terms": [
      "colby"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "monterey_jack",
     "rule_id": "milk.derived.monterey_jack",
     "kind": "derived",
     "terms": [
      "monterey jack"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "queso",
     "rule_id": "milk.derived.queso",
     "kind": "derived",
     "terms": [
      "queso"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "other_cheeses",
     "rule_id": "milk.derived.other_cheeses",
     "kind": "derived",
     "terms": [
      "gorgonzola",
      "stilton",
      "roquefort",
      "manchego",
      "halloumi",
      "haloumi",
      "cotija",
      "burrata",
      "fontina",
      "taleggio",
      "jarlsberg",
      "limburger",
      "neufchatel",
      "queso fresco"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "quark",
     "rule_id": "milk.derived.quark",
     "kind": "derived",
     "terms": [
      "quark"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "skyr",
     "rule_id": "milk.derived.skyr",
     "kind": "derived",
     "terms": [
      "skyr"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "labneh",
     "rule_id": "milk.derived.labneh",
     "kind": "derived",
     "terms": [
      "labneh"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "creme_fraiche",
     "rule_id": "milk.derived.creme_fraiche",
     "kind": "derived",
     "terms": [
      "creme fraiche",
      "crème fraîche"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "fromage_frais",
     "rule_id": "milk.derived.fromage_frais",
     "kind": "derived",
     "terms": [
      "fromage frais"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "half_and_half",
     "rule_id": "milk.derived.half_and_half",
     "kind": "derived",
     "terms": [
      "half and half"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "sour_cream",
     "rule_id": "milk.derived.sour_cream",
     "kind": "derived",
     "terms": [
      "sour cream"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "ice_cream",
     "rule_id": "milk.derived.ice_cream",
     "kind": "derived",
     "terms": [
      "ice cream"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "custard",
     "rule_id": "milk.derived.custard",
     "kind": "derived",
     "terms": [
      "custard"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": true,
     "parent": null
    },
    {
     "id": "milkfat",
     "rule_id": "milk.derived.milkfat",
     "kind": "derived",
     "terms": [
      "milkfat",
      "milk fat",
      "butterfat",
      "butter fat",
      "butteroil",
      "butter oil"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "milk_solids",
     "rule_id": "milk.derived.milk_solids",
     "kind": "derived",
     "terms": [
      "milk solids",
      "milk powder",
      "milkpowder",
      "skimmilk",
      "wholemilk",
      "wheypowder",
      "dried milk",
      "dry milk",
      "milk proteins",
      "milk protein"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "whey_protein",
     "rule_id": "milk.derived.whey_protein",
     "kind": "derived",
     "terms": [
      "whey proteins",
      "whey protein",
      "whey protein concentrate",
      "whey protein isolate"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "nougat",
     "rule_id": "milk.derived.nougat",
     "kind": "derived",
     "terms": [
      "nougat"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": true,
     "parent": null
    }
   ],
   "exceptions": [
    {
     "id": "cocoa_butter",
     "rule_id": "milk.exception.cocoa_butter",
     "terms": [
      "cocoa butter",
      "cacao butter",
      "cocoa butter equivalents",
      "cocoa butter equivalent"
     ],
     "markets": null,
     "cite": null,
     "why": "Fat pressed from cocoa beans; no milk."
    },
    {
     "id": "plant_butters",
     "rule_id": "milk.exception.plant_butters",
     "terms": [
      "shea butter",
      "mango butter",
      "kokum butter",
      "illipe butter"
     ],
     "markets": null,
     "cite": null,
     "why": "Plant fats called butter; no milk."
    },
    {
     "id": "fruit_butters",
     "rule_id": "milk.exception.fruit_butters",
     "terms": [
      "apple butter",
      "fruit butter",
      "pumpkin butter"
     ],
     "markets": null,
     "cite": null,
     "why": "Fruit spreads called butter; no milk."
    },
    {
     "id": "nut_seed_butters",
     "rule_id": "milk.exception.nut_seed_butters",
     "terms": [
      "peanut butter",
      "nut butter",
      "almond butter",
      "cashew butter",
      "sunflower butter",
      "sunflower seed butter",
      "seed butter",
      "soy butter",
      "soy nut butter",
      "soynut butter",
      "sesame butter"
     ],
     "markets": null,
     "cite": null,
     "why": "Nut and seed butters; they carry their nut or seed, not milk."
    },
    {
     "id": "butter_beans",
     "rule_id": "milk.exception.butter_beans",
     "terms": [
      "butter beans",
      "butter bean"
     ],
     "markets": null,
     "cite": null,
     "why": "Lima beans; no milk."
    },
    {
     "id": "cream_of_tartar",
     "rule_id": "milk.exception.cream_of_tartar",
     "terms": [
      "cream of tartar"
     ],
     "markets": null,
     "cite": null,
     "why": "Potassium bitartrate; no milk."
    },
    {
     "id": "plant_milks",
     "rule_id": "milk.exception.plant_milks",
     "terms": [
      "coconut milk",
      "coconut cream",
      "cream of coconut",
      "coconut milk powder",
      "oat milk",
      "almond milk",
      "rice milk",
      "soy milk",
      "soya milk",
      "cashew milk",
      "hemp milk",
      "pea milk"
     ],
     "markets": null,
     "cite": null,
     "why": "Plant drinks named milk; they carry their plant source, not dairy."
    },
    {
     "id": "non_dairy",
     "rule_id": "milk.exception.non_dairy",
     "terms": [
      "non dairy",
      "nondairy",
      "dairy free"
     ],
     "markets": null,
     "cite": null,
     "why": "A free-from claim; caseinate and other milk parts are still caught."
    },
    {
     "id": "milk_thistle",
     "rule_id": "milk.exception.milk_thistle",
     "terms": [
      "milk thistle"
     ],
     "markets": null,
     "cite": null,
     "why": "A plant; no milk."
    },
    {
     "id": "cream_soda",
     "rule_id": "milk.exception.cream_soda",
     "terms": [
      "cream soda"
     ],
     "markets": null,
     "cite": null,
     "why": "A soft drink flavour; no milk."
    },
    {
     "id": "creamer",
     "rule_id": "milk.exception.creamer",
     "terms": [
      "creamer"
     ],
     "markets": null,
     "cite": null,
     "why": "A product name; its own sub-ingredients decide (caseinate is still caught)."
    },
    {
     "id": "swiss_chard",
     "rule_id": "milk.exception.swiss_chard",
     "terms": [
      "swiss chard"
     ],
     "markets": null,
     "cite": null,
     "why": "A leaf vegetable; no milk."
    },
    {
     "id": "bean_curd",
     "rule_id": "milk.exception.bean_curd",
     "terms": [
      "bean curd"
     ],
     "markets": null,
     "cite": null,
     "why": "Tofu (soy), not dairy curd."
    },
    {
     "id": "lactitol",
     "rule_id": "milk.exception.lactitol",
     "terms": [
      "lactitol"
     ],
     "markets": [
      "EU",
      "UK"
     ],
     "cite": "eu_annex2",
     "why": "Lactitol is excluded from milk in Annex II, item 7(b)."
    }
   ]
  },
  "egg": {
   "id": "egg",
   "icon": "egg",
   "names": {
    "US": "Egg",
    "EU": "Eggs",
    "UK": "Eggs",
    "CA": "Egg",
    "ANZ": "Egg"
   },
   "markets": [
    "US",
    "EU",
    "UK",
    "CA",
    "ANZ"
   ],
   "law": {
    "US": "fda_allergies",
    "EU": "eu_annex2",
    "UK": "uk_annex2",
    "CA": "cfia",
    "ANZ": "fsanz"
   },
   "sources": [
    "fda_allergies",
    "fda_faq",
    "eu_annex2",
    "uk_annex2",
    "cfia",
    "fsanz",
    "fare_label"
   ],
   "includes": [],
   "reason": {},
   "not_in": {},
   "rules": [
    {
     "id": "egg",
     "rule_id": "egg.name.egg",
     "kind": "name",
     "terms": [
      "eggs",
      "egg"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "albumin",
     "rule_id": "egg.derived.albumin",
     "kind": "derived",
     "terms": [
      "albumin",
      "albumen"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "egg_white",
     "rule_id": "egg.derived.egg_white",
     "kind": "derived",
     "terms": [
      "egg whites",
      "egg white",
      "egg yolks",
      "egg yolk"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "yolk",
     "rule_id": "egg.derived.yolk",
     "kind": "derived",
     "terms": [
      "yolks",
      "yolk"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "globulin",
     "rule_id": "egg.derived.globulin",
     "kind": "derived",
     "terms": [
      "globulin"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "lysozyme",
     "rule_id": "egg.derived.lysozyme",
     "kind": "derived",
     "terms": [
      "lysozyme"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "mayonnaise",
     "rule_id": "egg.derived.mayonnaise",
     "kind": "derived",
     "terms": [
      "mayonnaise",
      "mayo"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": true,
     "parent": null
    },
    {
     "id": "meringue",
     "rule_id": "egg.derived.meringue",
     "kind": "derived",
     "terms": [
      "meringues",
      "meringue"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "ovalbumin",
     "rule_id": "egg.derived.ovalbumin",
     "kind": "derived",
     "terms": [
      "ovalbumin"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "ovomucoid",
     "rule_id": "egg.derived.ovomucoid",
     "kind": "derived",
     "terms": [
      "ovomucoid",
      "ovomucin",
      "ovotransferrin",
      "ovovitellin"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "livetin",
     "rule_id": "egg.derived.livetin",
     "kind": "derived",
     "terms": [
      "livetin",
      "vitellin"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "eggnog",
     "rule_id": "egg.derived.eggnog",
     "kind": "derived",
     "terms": [
      "eggnog"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    }
   ],
   "exceptions": [
    {
     "id": "eggplant",
     "rule_id": "egg.exception.eggplant",
     "terms": [
      "eggplants",
      "eggplant",
      "egg plants",
      "egg plant"
     ],
     "markets": null,
     "cite": null,
     "why": "Aubergine; no egg."
    }
   ]
  },
  "fish": {
   "id": "fish",
   "icon": "fish",
   "names": {
    "US": "Fish",
    "EU": "Fish",
    "UK": "Fish",
    "CA": "Fish",
    "ANZ": "Fish"
   },
   "markets": [
    "US",
    "EU",
    "UK",
    "CA",
    "ANZ"
   ],
   "law": {
    "US": "fda_allergies",
    "EU": "eu_annex2",
    "UK": "uk_annex2",
    "CA": "cfia",
    "ANZ": "fsanz"
   },
   "sources": [
    "fda_allergies",
    "fda_qa",
    "eu_annex2",
    "uk_annex2",
    "cfia",
    "fsanz",
    "fare_label"
   ],
   "includes": [],
   "reason": {},
   "not_in": {},
   "rules": [
    {
     "id": "fish",
     "rule_id": "fish.name.fish",
     "kind": "name",
     "terms": [
      "fish",
      "fishes"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "anchovy",
     "rule_id": "fish.derived.anchovy",
     "kind": "derived",
     "terms": [
      "anchovy",
      "anchovies",
      "anchovy paste"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "fish_sauce",
     "rule_id": "fish.derived.fish_sauce",
     "kind": "derived",
     "terms": [
      "fish sauce",
      "fish oils",
      "fish oil",
      "fish gelatin",
      "fish gelatine",
      "fishmeal",
      "fish meal",
      "fish stock",
      "fish extract"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "isinglass",
     "rule_id": "fish.derived.isinglass",
     "kind": "derived",
     "terms": [
      "isinglass"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "roe",
     "rule_id": "fish.derived.roe",
     "kind": "derived",
     "terms": [
      "roe",
      "caviar"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "surimi",
     "rule_id": "fish.derived.surimi",
     "kind": "derived",
     "terms": [
      "surimi"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "worcestershire",
     "rule_id": "fish.derived.worcestershire",
     "kind": "derived",
     "terms": [
      "worcestershire"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": true,
     "parent": null
    },
    {
     "id": "caesar_dressing",
     "rule_id": "fish.derived.caesar_dressing",
     "kind": "derived",
     "terms": [
      "caesar dressing"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": true,
     "parent": null
    },
    {
     "id": "salmon",
     "rule_id": "fish.derived.salmon",
     "kind": "derived",
     "terms": [
      "salmon"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "tuna",
     "rule_id": "fish.derived.tuna",
     "kind": "derived",
     "terms": [
      "tuna"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "cod",
     "rule_id": "fish.derived.cod",
     "kind": "derived",
     "terms": [
      "cod"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "pollock",
     "rule_id": "fish.derived.pollock",
     "kind": "derived",
     "terms": [
      "pollock",
      "pollack"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "tilapia",
     "rule_id": "fish.derived.tilapia",
     "kind": "derived",
     "terms": [
      "tilapia"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "catfish",
     "rule_id": "fish.derived.catfish",
     "kind": "derived",
     "terms": [
      "catfish"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "haddock",
     "rule_id": "fish.derived.haddock",
     "kind": "derived",
     "terms": [
      "haddock"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "trout",
     "rule_id": "fish.derived.trout",
     "kind": "derived",
     "terms": [
      "trout"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "sardine",
     "rule_id": "fish.derived.sardine",
     "kind": "derived",
     "terms": [
      "sardines",
      "sardine",
      "pilchards",
      "pilchard",
      "sprats",
      "sprat"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "mackerel",
     "rule_id": "fish.derived.mackerel",
     "kind": "derived",
     "terms": [
      "mackerel"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "herring",
     "rule_id": "fish.derived.herring",
     "kind": "derived",
     "terms": [
      "herrings",
      "herring",
      "kippers",
      "kipper"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "hake",
     "rule_id": "fish.derived.hake",
     "kind": "derived",
     "terms": [
      "hake"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "swai",
     "rule_id": "fish.derived.swai",
     "kind": "derived",
     "terms": [
      "swai",
      "basa",
      "pangasius"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "swordfish",
     "rule_id": "fish.derived.swordfish",
     "kind": "derived",
     "terms": [
      "swordfish"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "halibut",
     "rule_id": "fish.derived.halibut",
     "kind": "derived",
     "terms": [
      "halibut"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "flounder",
     "rule_id": "fish.derived.flounder",
     "kind": "derived",
     "terms": [
      "flounder",
      "sole",
      "plaice",
      "turbot"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "bonito",
     "rule_id": "fish.derived.bonito",
     "kind": "derived",
     "terms": [
      "bonito",
      "bonito flakes"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "whitefish",
     "rule_id": "fish.derived.whitefish",
     "kind": "derived",
     "terms": [
      "whitefish",
      "whiting"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "snapper",
     "rule_id": "fish.derived.snapper",
     "kind": "derived",
     "terms": [
      "snapper",
      "grouper"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "mahi",
     "rule_id": "fish.derived.mahi",
     "kind": "derived",
     "terms": [
      "mahi",
      "mahi mahi"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "sea_bass",
     "rule_id": "fish.derived.sea_bass",
     "kind": "derived",
     "terms": [
      "sea bass",
      "barramundi",
      "branzino",
      "monkfish",
      "orange roughy",
      "sablefish"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "perch",
     "rule_id": "fish.derived.perch",
     "kind": "derived",
     "terms": [
      "perch"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "pike",
     "rule_id": "fish.derived.pike",
     "kind": "derived",
     "terms": [
      "pike",
      "walleye"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "carp",
     "rule_id": "fish.derived.carp",
     "kind": "derived",
     "terms": [
      "carp"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "bream",
     "rule_id": "fish.derived.bream",
     "kind": "derived",
     "terms": [
      "bream",
      "sea bream"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "smelt",
     "rule_id": "fish.derived.smelt",
     "kind": "derived",
     "terms": [
      "smelt",
      "capelin"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "eel",
     "rule_id": "fish.derived.eel",
     "kind": "derived",
     "terms": [
      "eels",
      "eel"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "shark",
     "rule_id": "fish.derived.shark",
     "kind": "derived",
     "terms": [
      "shark"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    }
   ],
   "exceptions": []
  },
  "crustacean": {
   "id": "crustacean",
   "icon": "shrimp",
   "names": {
    "US": "Crustacean shellfish",
    "EU": "Crustaceans",
    "UK": "Crustaceans",
    "CA": "Crustaceans",
    "ANZ": "Crustacean"
   },
   "markets": [
    "US",
    "EU",
    "UK",
    "CA",
    "ANZ"
   ],
   "law": {
    "US": "fda_allergies",
    "EU": "eu_annex2",
    "UK": "uk_annex2",
    "CA": "cfia",
    "ANZ": "fsanz"
   },
   "sources": [
    "fda_allergies",
    "fda_qa",
    "eu_annex2",
    "uk_annex2",
    "cfia",
    "fsanz",
    "fare_label",
    "quebec"
   ],
   "includes": [],
   "reason": {},
   "not_in": {},
   "rules": [
    {
     "id": "crustacean",
     "rule_id": "crustacean.name.crustacean",
     "kind": "name",
     "terms": [
      "crustaceans",
      "crustacean",
      "crustacean shellfish"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "shellfish",
     "rule_id": "crustacean.name.shellfish",
     "kind": "name",
     "terms": [
      "shellfish"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fda_qa",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "shrimp",
     "rule_id": "crustacean.derived.shrimp",
     "kind": "derived",
     "terms": [
      "shrimps",
      "shrimp"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "crab",
     "rule_id": "crustacean.derived.crab",
     "kind": "derived",
     "terms": [
      "crabs",
      "crab",
      "crabmeat"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "lobster",
     "rule_id": "crustacean.derived.lobster",
     "kind": "derived",
     "terms": [
      "lobsters",
      "lobster"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "prawn",
     "rule_id": "crustacean.derived.prawn",
     "kind": "derived",
     "terms": [
      "prawns",
      "prawn"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "crawfish",
     "rule_id": "crustacean.derived.crawfish",
     "kind": "derived",
     "terms": [
      "crawfish",
      "crawdads",
      "crawdad"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "crayfish",
     "rule_id": "crustacean.derived.crayfish",
     "kind": "derived",
     "terms": [
      "crayfish"
     ],
     "patterns": [],
     "markets": null,
     "cite": "quebec",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "krill",
     "rule_id": "crustacean.derived.krill",
     "kind": "derived",
     "terms": [
      "krill"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "langoustine",
     "rule_id": "crustacean.derived.langoustine",
     "kind": "derived",
     "terms": [
      "langoustines",
      "langoustine",
      "langostinos",
      "langostino"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "scampi",
     "rule_id": "crustacean.derived.scampi",
     "kind": "derived",
     "terms": [
      "scampi"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    }
   ],
   "exceptions": [
    {
     "id": "crab_apple",
     "rule_id": "crustacean.exception.crab_apple",
     "terms": [
      "crab apples",
      "crab apple",
      "crabapples",
      "crabapple"
     ],
     "markets": null,
     "cite": null,
     "why": "A fruit; no crustacean."
    }
   ]
  },
  "mollusc": {
   "id": "mollusc",
   "icon": "shell",
   "names": {
    "EU": "Molluscs",
    "UK": "Molluscs",
    "CA": "Molluscs",
    "ANZ": "Mollusc"
   },
   "markets": [
    "EU",
    "UK",
    "CA",
    "ANZ"
   ],
   "law": {
    "EU": "eu_annex2",
    "UK": "uk_annex2",
    "CA": "cfia",
    "ANZ": "fsanz"
   },
   "sources": [
    "eu_annex2",
    "uk_annex2",
    "cfia",
    "fsanz",
    "fda_qa",
    "quebec"
   ],
   "includes": [],
   "reason": {},
   "not_in": {
    "US": {
     "cite": "fda_qa",
     "why": "FDA Q&A B.9: molluscan shellfish (oysters, clams, mussels, scallops) are not major food allergens."
    }
   },
   "rules": [
    {
     "id": "mollusc",
     "rule_id": "mollusc.name.mollusc",
     "kind": "name",
     "terms": [
      "molluscs",
      "mollusc",
      "mollusks",
      "mollusk",
      "molluscan",
      "molluscan shellfish"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "shellfish",
     "rule_id": "mollusc.name.shellfish",
     "kind": "name",
     "terms": [
      "shellfish"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "clam",
     "rule_id": "mollusc.derived.clam",
     "kind": "derived",
     "terms": [
      "clams",
      "clam",
      "clam juice"
     ],
     "patterns": [],
     "markets": null,
     "cite": "quebec",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "oyster",
     "rule_id": "mollusc.derived.oyster",
     "kind": "derived",
     "terms": [
      "oysters",
      "oyster",
      "oyster sauce",
      "oyster extract"
     ],
     "patterns": [],
     "markets": null,
     "cite": "quebec",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "mussel",
     "rule_id": "mollusc.derived.mussel",
     "kind": "derived",
     "terms": [
      "mussels",
      "mussel"
     ],
     "patterns": [],
     "markets": null,
     "cite": "quebec",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "scallop",
     "rule_id": "mollusc.derived.scallop",
     "kind": "derived",
     "terms": [
      "scallops",
      "scallop"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fda_qa",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "squid",
     "rule_id": "mollusc.derived.squid",
     "kind": "derived",
     "terms": [
      "squid",
      "squid ink",
      "calamari"
     ],
     "patterns": [],
     "markets": null,
     "cite": "quebec",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "octopus",
     "rule_id": "mollusc.derived.octopus",
     "kind": "derived",
     "terms": [
      "octopus"
     ],
     "patterns": [],
     "markets": null,
     "cite": "quebec",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "cuttlefish",
     "rule_id": "mollusc.derived.cuttlefish",
     "kind": "derived",
     "terms": [
      "cuttlefish"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "snail",
     "rule_id": "mollusc.derived.snail",
     "kind": "derived",
     "terms": [
      "snails",
      "snail",
      "escargots",
      "escargot",
      "sea snails",
      "sea snail"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "abalone",
     "rule_id": "mollusc.derived.abalone",
     "kind": "derived",
     "terms": [
      "abalone"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "whelk",
     "rule_id": "mollusc.derived.whelk",
     "kind": "derived",
     "terms": [
      "whelks",
      "whelk",
      "cockles",
      "cockle",
      "periwinkles",
      "periwinkle",
      "winkles",
      "winkle",
      "conch",
      "limpets",
      "limpet",
      "geoduck"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    }
   ],
   "exceptions": [
    {
     "id": "oyster_mushroom",
     "rule_id": "mollusc.exception.oyster_mushroom",
     "terms": [
      "oyster mushrooms",
      "oyster mushroom"
     ],
     "markets": null,
     "cite": null,
     "why": "A mushroom; no mollusc."
    },
    {
     "id": "oyster_cracker",
     "rule_id": "mollusc.exception.oyster_cracker",
     "terms": [
      "oyster crackers",
      "oyster cracker"
     ],
     "markets": null,
     "cite": null,
     "why": "A wheat cracker; no mollusc."
    },
    {
     "id": "oyster_plant",
     "rule_id": "mollusc.exception.oyster_plant",
     "terms": [
      "oyster plants",
      "oyster plant"
     ],
     "markets": null,
     "cite": null,
     "why": "Salsify; no mollusc."
    }
   ]
  },
  "tree_nut": {
   "id": "tree_nut",
   "icon": "nut",
   "names": {
    "US": "Tree nuts",
    "EU": "Nuts",
    "UK": "Nuts",
    "CA": "Tree nuts",
    "ANZ": "Tree nuts"
   },
   "markets": [
    "US",
    "EU",
    "UK",
    "CA",
    "ANZ"
   ],
   "law": {
    "US": "fda_allergies",
    "EU": "eu_annex2",
    "UK": "uk_annex2",
    "CA": "cfia",
    "ANZ": "fsanz"
   },
   "sources": [
    "fda_allergies",
    "fda_qa",
    "fda_faq",
    "eu_annex2",
    "uk_annex2",
    "cfia",
    "fsanz",
    "fare_label",
    "quebec"
   ],
   "includes": [],
   "reason": {},
   "not_in": {},
   "rules": [
    {
     "id": "tree_nut",
     "rule_id": "tree_nut.name.tree_nut",
     "kind": "name",
     "terms": [
      "tree nuts",
      "tree nut"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "almond",
     "rule_id": "tree_nut.name.almond",
     "kind": "name",
     "terms": [
      "almonds",
      "almond",
      "almond paste",
      "almond meal"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "brazil_nut",
     "rule_id": "tree_nut.name.brazil_nut",
     "kind": "name",
     "terms": [
      "brazil nuts",
      "brazil nut"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "cashew",
     "rule_id": "tree_nut.name.cashew",
     "kind": "name",
     "terms": [
      "cashews",
      "cashew",
      "cashew nuts",
      "cashew nut"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "hazelnut",
     "rule_id": "tree_nut.name.hazelnut",
     "kind": "name",
     "terms": [
      "hazelnuts",
      "hazelnut",
      "hazel nuts",
      "hazel nut",
      "filberts",
      "filbert"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "macadamia",
     "rule_id": "tree_nut.name.macadamia",
     "kind": "name",
     "terms": [
      "macadamias",
      "macadamia",
      "macadamia nuts",
      "macadamia nut"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "queensland_nut",
     "rule_id": "tree_nut.name.queensland_nut",
     "kind": "name",
     "terms": [
      "queensland nuts",
      "queensland nut"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "bush_nut",
     "rule_id": "tree_nut.name.bush_nut",
     "kind": "name",
     "terms": [
      "bush nuts",
      "bush nut"
     ],
     "patterns": [],
     "markets": [
      "US"
     ],
     "cite": "fda_qa",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "pecan",
     "rule_id": "tree_nut.name.pecan",
     "kind": "name",
     "terms": [
      "pecans",
      "pecan"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "pistachio",
     "rule_id": "tree_nut.name.pistachio",
     "kind": "name",
     "terms": [
      "pistachios",
      "pistachio"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "walnut",
     "rule_id": "tree_nut.name.walnut",
     "kind": "name",
     "terms": [
      "walnuts",
      "walnut",
      "black walnuts",
      "black walnut",
      "english walnuts",
      "english walnut",
      "persian walnuts",
      "persian walnut",
      "california walnuts",
      "california walnut",
      "japanese walnuts",
      "japanese walnut"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "heartnut",
     "rule_id": "tree_nut.name.heartnut",
     "kind": "name",
     "terms": [
      "heartnuts",
      "heartnut"
     ],
     "patterns": [],
     "markets": [
      "US"
     ],
     "cite": "fda_qa",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "pine_nut",
     "rule_id": "tree_nut.name.pine_nut",
     "kind": "name",
     "terms": [
      "pine nuts",
      "pine nut",
      "pinenuts",
      "pinenut",
      "pine kernels",
      "pine kernel",
      "pignoli",
      "pignolia",
      "pinon nuts",
      "pinon nut",
      "piñon nuts",
      "piñon nut",
      "pinons",
      "pinon",
      "piñons",
      "piñon"
     ],
     "patterns": [],
     "markets": [
      "US",
      "CA",
      "ANZ"
     ],
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "mixed_nuts",
     "rule_id": "tree_nut.derived.mixed_nuts",
     "kind": "derived",
     "terms": [
      "mixed nuts",
      "mixed nut",
      "chopped nuts",
      "chopped nut",
      "assorted nuts",
      "assorted nut",
      "ground nuts and seeds"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "marzipan",
     "rule_id": "tree_nut.derived.marzipan",
     "kind": "derived",
     "terms": [
      "marzipan"
     ],
     "patterns": [],
     "markets": null,
     "cite": "quebec",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "praline",
     "rule_id": "tree_nut.derived.praline",
     "kind": "derived",
     "terms": [
      "pralines",
      "praline"
     ],
     "patterns": [],
     "markets": null,
     "cite": "quebec",
     "node_only": false,
     "compound": true,
     "parent": null
    },
    {
     "id": "gianduja",
     "rule_id": "tree_nut.derived.gianduja",
     "kind": "derived",
     "terms": [
      "gianduja"
     ],
     "patterns": [],
     "markets": null,
     "cite": "quebec",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "frangipane",
     "rule_id": "tree_nut.derived.frangipane",
     "kind": "derived",
     "terms": [
      "frangipane"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": true,
     "parent": null
    },
    {
     "id": "nougat",
     "rule_id": "tree_nut.derived.nougat",
     "kind": "derived",
     "terms": [
      "nougat"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": true,
     "parent": null
    },
    {
     "id": "amaretto",
     "rule_id": "tree_nut.derived.amaretto",
     "kind": "derived",
     "terms": [
      "amaretto"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": true,
     "parent": null
    },
    {
     "id": "nut_paste",
     "rule_id": "tree_nut.derived.nut_paste",
     "kind": "derived",
     "terms": [
      "nut pastes",
      "nut paste",
      "nut butters",
      "nut butter",
      "nut meal",
      "nut milk"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    }
   ],
   "exceptions": [
    {
     "id": "coconut",
     "rule_id": "tree_nut.exception.coconut",
     "terms": [
      "coconuts",
      "coconut"
     ],
     "markets": null,
     "cite": "fda_faq",
     "why": "Coconut is not a US tree nut since FDA Edition 5 (Jan 2025), and is not in the EU list."
    },
    {
     "id": "removed_nuts",
     "rule_id": "tree_nut.exception.removed_nuts",
     "terms": [
      "shea",
      "shea nuts",
      "shea nut",
      "butternuts",
      "butternut",
      "chestnuts",
      "chestnut",
      "beech nuts",
      "beech nut",
      "beechnuts",
      "beechnut",
      "chinquapins",
      "chinquapin",
      "kola nuts",
      "kola nut",
      "cola nuts",
      "cola nut",
      "ginkgo nuts",
      "ginkgo nut",
      "hickory nuts",
      "hickory nut",
      "palm nuts",
      "palm nut",
      "pili nuts",
      "pili nut",
      "lichee nuts",
      "lichee nut",
      "lychee nuts",
      "lychee nut"
     ],
     "markets": null,
     "cite": "fda_faq",
     "why": "Removed from the US tree nut list in Jan 2025, and not in the EU list."
    },
    {
     "id": "water_chestnut",
     "rule_id": "tree_nut.exception.water_chestnut",
     "terms": [
      "water chestnuts",
      "water chestnut"
     ],
     "markets": null,
     "cite": null,
     "why": "A water plant corm; not a nut."
    },
    {
     "id": "nutmeg",
     "rule_id": "tree_nut.exception.nutmeg",
     "terms": [
      "nutmeg"
     ],
     "markets": null,
     "cite": null,
     "why": "A seed spice; not a tree nut."
    }
   ]
  },
  "peanut": {
   "id": "peanut",
   "icon": "peanut",
   "names": {
    "US": "Peanut",
    "EU": "Peanuts",
    "UK": "Peanuts",
    "CA": "Peanut",
    "ANZ": "Peanut"
   },
   "markets": [
    "US",
    "EU",
    "UK",
    "CA",
    "ANZ"
   ],
   "law": {
    "US": "fda_allergies",
    "EU": "eu_annex2",
    "UK": "uk_annex2",
    "CA": "cfia",
    "ANZ": "fsanz"
   },
   "sources": [
    "fda_allergies",
    "eu_annex2",
    "uk_annex2",
    "cfia",
    "fsanz",
    "fare_label"
   ],
   "includes": [],
   "reason": {},
   "not_in": {},
   "rules": [
    {
     "id": "peanut",
     "rule_id": "peanut.name.peanut",
     "kind": "name",
     "terms": [
      "peanuts",
      "peanut"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "peanut_butter",
     "rule_id": "peanut.derived.peanut_butter",
     "kind": "derived",
     "terms": [
      "peanut butter",
      "peanutbutter",
      "peanut flour",
      "peanutflour",
      "peanut protein"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "groundnut",
     "rule_id": "peanut.derived.groundnut",
     "kind": "derived",
     "terms": [
      "groundnuts",
      "groundnut",
      "ground nuts",
      "ground nut"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "goober",
     "rule_id": "peanut.derived.goober",
     "kind": "derived",
     "terms": [
      "goobers",
      "goober",
      "goober peas",
      "goober pea"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "monkey_nuts",
     "rule_id": "peanut.derived.monkey_nuts",
     "kind": "derived",
     "terms": [
      "monkey nuts",
      "monkey nut"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "arachis",
     "rule_id": "peanut.derived.arachis",
     "kind": "derived",
     "terms": [
      "arachis",
      "arachis hypogaea"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "beer_nuts",
     "rule_id": "peanut.derived.beer_nuts",
     "kind": "derived",
     "terms": [
      "beer nuts",
      "beer nut"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "mandelonas",
     "rule_id": "peanut.derived.mandelonas",
     "kind": "derived",
     "terms": [
      "mandelonas",
      "mandelona"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "satay",
     "rule_id": "peanut.derived.satay",
     "kind": "derived",
     "terms": [
      "satay"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": true,
     "parent": null
    }
   ],
   "exceptions": []
  },
  "wheat": {
   "id": "wheat",
   "icon": "wheat",
   "names": {
    "US": "Wheat",
    "CA": "Wheat",
    "ANZ": "Wheat"
   },
   "markets": [
    "US",
    "CA",
    "ANZ"
   ],
   "law": {
    "US": "fda_allergies",
    "CA": "cfia",
    "ANZ": "fsanz"
   },
   "sources": [
    "fda_allergies",
    "cfia",
    "fsanz",
    "fare_label",
    "quebec"
   ],
   "includes": [],
   "reason": {},
   "not_in": {},
   "rules": [
    {
     "id": "wheat",
     "rule_id": "wheat.name.wheat",
     "kind": "name",
     "terms": [
      "wheat",
      "wheats",
      "wheat flours",
      "wheat flour",
      "whole wheat flours",
      "whole wheat flour",
      "wheat starch",
      "wheat proteins",
      "wheat protein",
      "hydrolyzed wheat protein",
      "hydrolysed wheat protein"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "flour",
     "rule_id": "wheat.derived.flour",
     "kind": "derived",
     "terms": [
      "flours",
      "flour"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "semolina",
     "rule_id": "wheat.derived.semolina",
     "kind": "derived",
     "terms": [
      "semolina"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "durum",
     "rule_id": "wheat.derived.durum",
     "kind": "derived",
     "terms": [
      "durum"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "farro",
     "rule_id": "wheat.derived.farro",
     "kind": "derived",
     "terms": [
      "farro"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "spelt",
     "rule_id": "wheat.derived.spelt",
     "kind": "derived",
     "terms": [
      "spelt"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "kamut",
     "rule_id": "wheat.derived.kamut",
     "kind": "derived",
     "terms": [
      "kamut"
     ],
     "patterns": [],
     "markets": null,
     "cite": "quebec",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "einkorn",
     "rule_id": "wheat.derived.einkorn",
     "kind": "derived",
     "terms": [
      "einkorn",
      "emmer"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "freekeh",
     "rule_id": "wheat.derived.freekeh",
     "kind": "derived",
     "terms": [
      "freekeh"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "triticale",
     "rule_id": "wheat.derived.triticale",
     "kind": "derived",
     "terms": [
      "triticale"
     ],
     "patterns": [],
     "markets": null,
     "cite": "cfia",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "bulgur",
     "rule_id": "wheat.derived.bulgur",
     "kind": "derived",
     "terms": [
      "bulgur",
      "bulghur",
      "bulgar"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "couscous",
     "rule_id": "wheat.derived.couscous",
     "kind": "derived",
     "terms": [
      "couscous"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "seitan",
     "rule_id": "wheat.derived.seitan",
     "kind": "derived",
     "terms": [
      "seitan"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "farina",
     "rule_id": "wheat.derived.farina",
     "kind": "derived",
     "terms": [
      "farina"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "graham",
     "rule_id": "wheat.derived.graham",
     "kind": "derived",
     "terms": [
      "graham"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "wheat_gluten",
     "rule_id": "wheat.derived.wheat_gluten",
     "kind": "derived",
     "terms": [
      "wheat gluten",
      "vital wheat gluten"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "wholewheat",
     "rule_id": "wheat.derived.wholewheat",
     "kind": "derived",
     "terms": [
      "wholewheat",
      "wholemeal",
      "wheatflour",
      "wheatstarch",
      "wheatgluten"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "malted_wheat",
     "rule_id": "wheat.derived.malted_wheat",
     "kind": "derived",
     "terms": [
      "malted wheat"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "matzo",
     "rule_id": "wheat.derived.matzo",
     "kind": "derived",
     "terms": [
      "matzo",
      "matzoh",
      "matzah",
      "matza"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "bread_crumbs",
     "rule_id": "wheat.derived.bread_crumbs",
     "kind": "derived",
     "terms": [
      "bread crumbs",
      "bread crumb",
      "breadcrumbs",
      "breadcrumb",
      "cracker meal"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": true,
     "parent": null
    },
    {
     "id": "panko",
     "rule_id": "wheat.derived.panko",
     "kind": "derived",
     "terms": [
      "panko"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": true,
     "parent": null
    },
    {
     "id": "crackers",
     "rule_id": "wheat.derived.crackers",
     "kind": "derived",
     "terms": [
      "crackers",
      "cracker"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": true,
     "parent": null
    },
    {
     "id": "pasta",
     "rule_id": "wheat.derived.pasta",
     "kind": "derived",
     "terms": [
      "pastas",
      "pasta"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": true,
     "parent": null
    },
    {
     "id": "noodles",
     "rule_id": "wheat.derived.noodles",
     "kind": "derived",
     "terms": [
      "noodles",
      "noodle",
      "vermicelli",
      "ramen"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": true,
     "parent": null
    },
    {
     "id": "bread",
     "rule_id": "wheat.derived.bread",
     "kind": "derived",
     "terms": [
      "breads",
      "bread",
      "tortillas",
      "tortilla",
      "rusks",
      "rusk",
      "brioche",
      "croissants",
      "croissant",
      "pitas",
      "pita",
      "pittas",
      "pitta"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": true,
     "parent": null
    },
    {
     "id": "macaroni",
     "rule_id": "wheat.derived.macaroni",
     "kind": "derived",
     "terms": [
      "macaroni",
      "spaghetti",
      "orzo",
      "udon"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": true,
     "parent": null
    }
   ],
   "exceptions": [
    {
     "id": "buckwheat",
     "rule_id": "wheat.exception.buckwheat",
     "terms": [
      "buckwheat",
      "buckwheat flours",
      "buckwheat flour"
     ],
     "markets": null,
     "cite": null,
     "why": "Buckwheat is not wheat."
    },
    {
     "id": "non_wheat_flours",
     "rule_id": "wheat.exception.non_wheat_flours",
     "terms": [
      "coconut flours",
      "coconut flour",
      "rice flours",
      "rice flour",
      "brown rice flours",
      "brown rice flour",
      "white rice flours",
      "white rice flour",
      "sweet rice flours",
      "sweet rice flour",
      "glutinous rice flours",
      "glutinous rice flour",
      "corn flours",
      "corn flour",
      "cornflour",
      "oat flours",
      "oat flour",
      "potato flours",
      "potato flour",
      "tapioca flours",
      "tapioca flour",
      "chickpea flours",
      "chickpea flour",
      "almond flours",
      "almond flour",
      "cassava flours",
      "cassava flour",
      "sorghum flours",
      "sorghum flour",
      "soy flours",
      "soy flour",
      "soya flours",
      "soya flour",
      "soybean flours",
      "soybean flour",
      "rye flours",
      "rye flour",
      "barley flours",
      "barley flour",
      "malted barley flours",
      "malted barley flour",
      "pea flours",
      "pea flour",
      "bean flours",
      "bean flour",
      "lentil flours",
      "lentil flour",
      "quinoa flours",
      "quinoa flour",
      "millet flours",
      "millet flour",
      "teff flours",
      "teff flour",
      "amaranth flours",
      "amaranth flour",
      "arrowroot flours",
      "arrowroot flour",
      "banana flours",
      "banana flour",
      "flax flours",
      "flax flour",
      "flaxseed flours",
      "flaxseed flour",
      "hemp flours",
      "hemp flour",
      "chestnut flours",
      "chestnut flour",
      "cricket flours",
      "cricket flour",
      "garbanzo flours",
      "garbanzo flour",
      "fava flours",
      "fava flour",
      "sweet potato flours",
      "sweet potato flour",
      "plantain flours",
      "plantain flour",
      "tigernut flours",
      "tigernut flour",
      "masa flours",
      "masa flour",
      "nut flours",
      "nut flour",
      "peanut flours",
      "peanut flour",
      "cashew flours",
      "cashew flour",
      "hazelnut flours",
      "hazelnut flour",
      "pecan flours",
      "pecan flour",
      "walnut flours",
      "walnut flour",
      "pistachio flours",
      "pistachio flour",
      "macadamia flours",
      "macadamia flour",
      "carob flours",
      "carob flour",
      "lupin flours",
      "lupin flour",
      "lupin seed flours",
      "lupin seed flour",
      "lupinseed flours",
      "lupinseed flour",
      "mustard flours",
      "mustard flour",
      "sunflower seed flours",
      "sunflower seed flour",
      "pumpkin seed flours",
      "pumpkin seed flour"
     ],
     "markets": null,
     "cite": null,
     "why": "Flour named from a non-wheat source."
    },
    {
     "id": "non_wheat_noodles",
     "rule_id": "wheat.exception.non_wheat_noodles",
     "terms": [
      "rice noodles",
      "rice noodle",
      "bean thread noodles",
      "bean thread noodle",
      "glass noodles",
      "glass noodle",
      "shirataki noodles",
      "shirataki noodle",
      "kelp noodles",
      "kelp noodle",
      "konjac noodles",
      "konjac noodle",
      "rice pasta",
      "corn pasta",
      "chickpea pasta",
      "lentil pasta",
      "bean pasta",
      "quinoa pasta",
      "rice crackers",
      "rice cracker",
      "rice vermicelli",
      "corn tortillas",
      "corn tortilla",
      "rice breads",
      "rice bread",
      "corn crackers",
      "corn cracker",
      "cauliflower crackers",
      "cauliflower cracker"
     ],
     "markets": null,
     "cite": null,
     "why": "Noodles, pasta or crackers named from a non-wheat source."
    },
    {
     "id": "wheat_free",
     "rule_id": "wheat.exception.wheat_free",
     "terms": [
      "wheat free"
     ],
     "markets": null,
     "cite": null,
     "why": "A free-from claim, not an ingredient."
    }
   ]
  },
  "gluten": {
   "id": "gluten",
   "icon": "grain",
   "names": {
    "EU": "Cereals containing gluten",
    "UK": "Cereals containing gluten",
    "CA": "Gluten sources",
    "ANZ": "Gluten"
   },
   "markets": [
    "EU",
    "UK",
    "CA",
    "ANZ"
   ],
   "law": {
    "EU": "eu_annex2",
    "UK": "uk_annex2",
    "CA": "cfia",
    "ANZ": "fsanz"
   },
   "sources": [
    "eu_annex2",
    "uk_annex2",
    "cfia",
    "fsanz",
    "fare_label"
   ],
   "includes": [
    "wheat"
   ],
   "reason": {},
   "not_in": {},
   "rules": [
    {
     "id": "gluten",
     "rule_id": "gluten.name.gluten",
     "kind": "name",
     "terms": [
      "gluten"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "rye",
     "rule_id": "gluten.name.rye",
     "kind": "name",
     "terms": [
      "rye",
      "rye flours",
      "rye flour"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "barley",
     "rule_id": "gluten.name.barley",
     "kind": "name",
     "terms": [
      "barley",
      "pearl barley",
      "barley flours",
      "barley flour",
      "malted barley flours",
      "malted barley flour"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "oats",
     "rule_id": "gluten.name.oats",
     "kind": "name",
     "terms": [
      "oats",
      "oat",
      "oatmeal",
      "rolled oats",
      "oat bran",
      "oat flours",
      "oat flour"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "spelt",
     "rule_id": "gluten.name.spelt",
     "kind": "name",
     "terms": [
      "spelt"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "kamut",
     "rule_id": "gluten.name.kamut",
     "kind": "name",
     "terms": [
      "kamut"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "triticale",
     "rule_id": "gluten.name.triticale",
     "kind": "name",
     "terms": [
      "triticale"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "malt",
     "rule_id": "gluten.derived.malt",
     "kind": "derived",
     "terms": [
      "malt",
      "malted",
      "malt extract",
      "malt vinegar",
      "barley malt",
      "malted barley",
      "malt flour",
      "barley malt extract"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    }
   ],
   "exceptions": [
    {
     "id": "gluten_free",
     "rule_id": "gluten.exception.gluten_free",
     "terms": [
      "gluten free"
     ],
     "markets": null,
     "cite": null,
     "why": "A free-from claim, not an ingredient."
    },
    {
     "id": "glucose_syrups",
     "rule_id": "gluten.exception.glucose_syrups",
     "terms": [
      "wheat glucose syrups",
      "wheat glucose syrup",
      "wheat based glucose syrups",
      "wheat based glucose syrup",
      "barley glucose syrups",
      "barley glucose syrup",
      "barley based glucose syrups",
      "barley based glucose syrup",
      "wheat dextrose",
      "wheat maltodextrins",
      "wheat maltodextrin",
      "wheat based maltodextrins",
      "wheat based maltodextrin"
     ],
     "markets": [
      "EU",
      "UK"
     ],
     "cite": "eu_annex2",
     "why": "Wheat- and barley-based glucose syrups, dextrose and wheat maltodextrins are excluded (Annex II, item 1(a)-(c))."
    }
   ]
  },
  "soy": {
   "id": "soy",
   "icon": "soy",
   "names": {
    "US": "Soy",
    "EU": "Soybeans",
    "UK": "Soya",
    "CA": "Soy",
    "ANZ": "Soy"
   },
   "markets": [
    "US",
    "EU",
    "UK",
    "CA",
    "ANZ"
   ],
   "law": {
    "US": "fda_allergies",
    "EU": "eu_annex2",
    "UK": "uk_annex2",
    "CA": "cfia",
    "ANZ": "fsanz"
   },
   "sources": [
    "fda_allergies",
    "eu_annex2",
    "uk_annex2",
    "cfia",
    "fsanz",
    "fare_label"
   ],
   "includes": [],
   "reason": {},
   "not_in": {},
   "rules": [
    {
     "id": "soy",
     "rule_id": "soy.name.soy",
     "kind": "name",
     "terms": [
      "soy",
      "soya",
      "soybeans",
      "soybean",
      "soy beans",
      "soy bean",
      "soya beans",
      "soya bean",
      "soyabeans",
      "soyabean",
      "soynuts",
      "soynut",
      "soymilk",
      "soyamilk",
      "soyflour",
      "soyprotein",
      "soylecithin"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "edamame",
     "rule_id": "soy.derived.edamame",
     "kind": "derived",
     "terms": [
      "edamame"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "miso",
     "rule_id": "soy.derived.miso",
     "kind": "derived",
     "terms": [
      "miso"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "natto",
     "rule_id": "soy.derived.natto",
     "kind": "derived",
     "terms": [
      "natto"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "tempeh",
     "rule_id": "soy.derived.tempeh",
     "kind": "derived",
     "terms": [
      "tempeh"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "tofu",
     "rule_id": "soy.derived.tofu",
     "kind": "derived",
     "terms": [
      "tofu",
      "bean curd"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "tamari",
     "rule_id": "soy.derived.tamari",
     "kind": "derived",
     "terms": [
      "tamari"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "soy_sauce",
     "rule_id": "soy.derived.soy_sauce",
     "kind": "derived",
     "terms": [
      "soy sauce",
      "soya sauce"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "soy_flour",
     "rule_id": "soy.derived.soy_flour",
     "kind": "derived",
     "terms": [
      "soy flour",
      "soy milk",
      "soya milk"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "textured_vegetable_protein",
     "rule_id": "soy.derived.textured_vegetable_protein",
     "kind": "derived",
     "terms": [
      "textured vegetable protein",
      "tvp"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "shoyu",
     "rule_id": "soy.derived.shoyu",
     "kind": "derived",
     "terms": [
      "shoyu"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "yuba",
     "rule_id": "soy.derived.yuba",
     "kind": "derived",
     "terms": [
      "yuba",
      "okara",
      "kinako"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    }
   ],
   "exceptions": [
    {
     "id": "eu_soy_derivatives",
     "rule_id": "soy.exception.eu_soy_derivatives",
     "terms": [
      "soy tocopherols",
      "soy tocopherol",
      "soya tocopherols",
      "soya tocopherol",
      "soybean tocopherols",
      "soybean tocopherol",
      "soy phytosterols",
      "soy phytosterol",
      "soya phytosterols",
      "soya phytosterol",
      "soy sterols",
      "soy sterol",
      "soy stanol esters",
      "soy stanol ester"
     ],
     "markets": [
      "EU",
      "UK"
     ],
     "cite": "eu_annex2",
     "why": "Soy-derived tocopherols, phytosterols and stanol esters are excluded (Annex II, item 6(b)-(d))."
    }
   ]
  },
  "sesame": {
   "id": "sesame",
   "icon": "sesame",
   "names": {
    "US": "Sesame",
    "EU": "Sesame seeds",
    "UK": "Sesame",
    "CA": "Sesame",
    "ANZ": "Sesame"
   },
   "markets": [
    "US",
    "EU",
    "UK",
    "CA",
    "ANZ"
   ],
   "law": {
    "US": "fda_allergies",
    "EU": "eu_annex2",
    "UK": "uk_annex2",
    "CA": "cfia",
    "ANZ": "fsanz"
   },
   "sources": [
    "fda_allergies",
    "eu_annex2",
    "uk_annex2",
    "cfia",
    "fsanz",
    "hc_sesame",
    "fare_label",
    "quebec"
   ],
   "includes": [],
   "reason": {},
   "not_in": {},
   "rules": [
    {
     "id": "sesame",
     "rule_id": "sesame.name.sesame",
     "kind": "name",
     "terms": [
      "sesame",
      "sesame seeds",
      "sesame seed",
      "sesame oil",
      "sesame flour"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "benne",
     "rule_id": "sesame.derived.benne",
     "kind": "derived",
     "terms": [
      "benne",
      "benne seeds",
      "benne seed",
      "benniseeds",
      "benniseed"
     ],
     "patterns": [],
     "markets": null,
     "cite": "hc_sesame",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "gingelly",
     "rule_id": "sesame.derived.gingelly",
     "kind": "derived",
     "terms": [
      "gingelly",
      "gingelly oil"
     ],
     "patterns": [],
     "markets": null,
     "cite": "hc_sesame",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "sesamol",
     "rule_id": "sesame.derived.sesamol",
     "kind": "derived",
     "terms": [
      "sesamol",
      "sesamolina"
     ],
     "patterns": [],
     "markets": null,
     "cite": "hc_sesame",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "sesamum_indicum",
     "rule_id": "sesame.derived.sesamum_indicum",
     "kind": "derived",
     "terms": [
      "sesamum indicum"
     ],
     "patterns": [],
     "markets": null,
     "cite": "hc_sesame",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "sim_sim",
     "rule_id": "sesame.derived.sim_sim",
     "kind": "derived",
     "terms": [
      "sim sim"
     ],
     "patterns": [],
     "markets": null,
     "cite": "hc_sesame",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "til",
     "rule_id": "sesame.derived.til",
     "kind": "derived",
     "terms": [
      "til"
     ],
     "patterns": [],
     "markets": null,
     "cite": "hc_sesame",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "tahini",
     "rule_id": "sesame.derived.tahini",
     "kind": "derived",
     "terms": [
      "tahini"
     ],
     "patterns": [],
     "markets": null,
     "cite": "hc_sesame",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "tahina",
     "rule_id": "sesame.derived.tahina",
     "kind": "derived",
     "terms": [
      "tahina"
     ],
     "patterns": [],
     "markets": null,
     "cite": "quebec",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "halvah",
     "rule_id": "sesame.derived.halvah",
     "kind": "derived",
     "terms": [
      "halvah",
      "halva"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "gomasio",
     "rule_id": "sesame.derived.gomasio",
     "kind": "derived",
     "terms": [
      "gomasio"
     ],
     "patterns": [],
     "markets": null,
     "cite": "fare_label",
     "node_only": false,
     "compound": false,
     "parent": null
    }
   ],
   "exceptions": []
  },
  "celery": {
   "id": "celery",
   "icon": "celery",
   "names": {
    "EU": "Celery",
    "UK": "Celery"
   },
   "markets": [
    "EU",
    "UK"
   ],
   "law": {
    "EU": "eu_annex2",
    "UK": "uk_annex2"
   },
   "sources": [
    "eu_annex2",
    "uk_annex2"
   ],
   "includes": [],
   "reason": {},
   "not_in": {},
   "rules": [
    {
     "id": "celery",
     "rule_id": "celery.name.celery",
     "kind": "name",
     "terms": [
      "celery",
      "celeriac",
      "celery root"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "celery_seed",
     "rule_id": "celery.derived.celery_seed",
     "kind": "derived",
     "terms": [
      "celery seeds",
      "celery seed",
      "celery salt",
      "celery powder",
      "celery leaf",
      "celery leaves",
      "celery juice",
      "celery extract",
      "apium graveolens"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    }
   ],
   "exceptions": []
  },
  "mustard": {
   "id": "mustard",
   "icon": "mustard",
   "names": {
    "EU": "Mustard",
    "UK": "Mustard",
    "CA": "Mustard"
   },
   "markets": [
    "EU",
    "UK",
    "CA"
   ],
   "law": {
    "EU": "eu_annex2",
    "UK": "uk_annex2",
    "CA": "cfia"
   },
   "sources": [
    "eu_annex2",
    "uk_annex2",
    "cfia",
    "quebec"
   ],
   "includes": [],
   "reason": {},
   "not_in": {},
   "rules": [
    {
     "id": "mustard",
     "rule_id": "mustard.name.mustard",
     "kind": "name",
     "terms": [
      "mustard"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "mustard_seed",
     "rule_id": "mustard.derived.mustard_seed",
     "kind": "derived",
     "terms": [
      "mustard seeds",
      "mustard seed",
      "mustard powder",
      "mustard oil",
      "mustard greens",
      "mustard leaves",
      "mustard flour"
     ],
     "patterns": [],
     "markets": null,
     "cite": "quebec",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "sinapis",
     "rule_id": "mustard.derived.sinapis",
     "kind": "derived",
     "terms": [
      "sinapis",
      "brassica juncea"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    }
   ],
   "exceptions": []
  },
  "lupin": {
   "id": "lupin",
   "icon": "lupin",
   "names": {
    "EU": "Lupin",
    "UK": "Lupin",
    "ANZ": "Lupin"
   },
   "markets": [
    "EU",
    "UK",
    "ANZ"
   ],
   "law": {
    "EU": "eu_annex2",
    "UK": "uk_annex2",
    "ANZ": "fsanz"
   },
   "sources": [
    "eu_annex2",
    "uk_annex2",
    "fsanz",
    "auk_lupin"
   ],
   "includes": [],
   "reason": {},
   "not_in": {},
   "rules": [
    {
     "id": "lupin",
     "rule_id": "lupin.name.lupin",
     "kind": "name",
     "terms": [
      "lupins",
      "lupin",
      "lupines",
      "lupine"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "lupin_flour",
     "rule_id": "lupin.derived.lupin_flour",
     "kind": "derived",
     "terms": [
      "lupin flour",
      "lupin seeds",
      "lupin seed",
      "lupinseeds",
      "lupinseed",
      "lupin beans",
      "lupin bean",
      "lupin protein",
      "lupini"
     ],
     "patterns": [],
     "markets": null,
     "cite": "auk_lupin",
     "node_only": false,
     "compound": false,
     "parent": null
    }
   ],
   "exceptions": []
  },
  "sulphite": {
   "id": "sulphite",
   "icon": "sulphite",
   "names": {
    "EU": "Sulphur dioxide and sulphites",
    "UK": "Sulphur dioxide and sulphites",
    "CA": "Sulphites",
    "ANZ": "Sulphites"
   },
   "markets": [
    "EU",
    "UK",
    "CA",
    "ANZ"
   ],
   "law": {
    "EU": "eu_annex2",
    "UK": "uk_annex2",
    "CA": "cfia",
    "ANZ": "fsanz"
   },
   "sources": [
    "eu_annex2",
    "uk_annex2",
    "cfia",
    "fsanz",
    "quebec"
   ],
   "includes": [],
   "reason": {
    "EU": "Declare when above 10 mg/kg or 10 mg/L as total SO2 (Annex II, item 12).",
    "UK": "Declare when above 10 mg/kg or 10 mg/L as total SO2 (Annex II, item 12).",
    "CA": "Added sulphites must be declared (CFIA). A 10 ppm threshold is commonly cited but not verified here.",
    "ANZ": "Declare when added at 10 mg/kg or more (FSANZ)."
   },
   "not_in": {},
   "rules": [
    {
     "id": "sulphite",
     "rule_id": "sulphite.name.sulphite",
     "kind": "name",
     "terms": [
      "sulphites",
      "sulphite",
      "sulfites",
      "sulfite",
      "sulphur dioxide",
      "sulfur dioxide"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "metabisulphite",
     "rule_id": "sulphite.derived.metabisulphite",
     "kind": "derived",
     "terms": [
      "metabisulphites",
      "metabisulphite",
      "metabisulfites",
      "metabisulfite",
      "bisulphites",
      "bisulphite",
      "bisulfites",
      "bisulfite",
      "sulphiting agents",
      "sulphiting agent",
      "sulfiting agents",
      "sulfiting agent"
     ],
     "patterns": [],
     "markets": null,
     "cite": "quebec",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "e_number",
     "rule_id": "sulphite.derived.e_number",
     "kind": "derived",
     "terms": [],
     "patterns": [
      "e\\s?-?22[0-8]",
      "ins\\s?22[0-8]"
     ],
     "markets": null,
     "cite": "quebec",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "sulphured",
     "rule_id": "sulphite.derived.sulphured",
     "kind": "derived",
     "terms": [
      "sulphured",
      "sulfured"
     ],
     "patterns": [],
     "markets": null,
     "cite": null,
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "preservative_code",
     "rule_id": "sulphite.derived.preservative_code",
     "kind": "derived",
     "terms": [],
     "patterns": [
      "(?:preservatives?|antioxidants?)\\s*:?\\s*22[0-8]"
     ],
     "markets": null,
     "cite": "fsanz",
     "node_only": false,
     "compound": false,
     "parent": null
    },
    {
     "id": "code_number",
     "rule_id": "sulphite.derived.code_number",
     "kind": "derived",
     "terms": [],
     "patterns": [
      "22[0-8]"
     ],
     "markets": null,
     "cite": "fsanz",
     "node_only": true,
     "compound": false,
     "parent": "preservatives?|antioxidants?|improvers?"
    }
   ],
   "exceptions": []
  }
 },
 "unknowns": [
  {
   "id": "compound_code",
   "rule_id": "unknown.compound_code",
   "terms": [],
   "patterns": [
    "(?:seasoning|spice blend|spice mix|blend|mix|premix|base|compound|flavou?rings?|flavou?rs?)\\s*(?:no\\.?\\s*|#\\s*)?[a-z]{0,3}-?\\d{1,6}[a-z]?(?![\\d.,]*\\s*%)"
   ],
   "qualifiers": [],
   "cite": "fda_qa",
   "why": "A compound ingredient named by a code, with no breakdown."
  },
  {
   "id": "natural_flavor",
   "rule_id": "unknown.natural_flavor",
   "terms": [
    "natural flavours",
    "natural flavour",
    "natural flavors",
    "natural flavor",
    "natural flavourings",
    "natural flavouring",
    "natural flavorings",
    "natural flavoring",
    "natural and artificial flavours",
    "natural and artificial flavour",
    "natural and artificial flavors",
    "natural and artificial flavor",
    "natural & artificial flavours",
    "natural & artificial flavour",
    "natural & artificial flavors",
    "natural & artificial flavor"
   ],
   "patterns": [
    "natural\\s+(?:[\\p{L}]+\\s+){0,2}flavou?r(?:ing)?s?"
   ],
   "qualifiers": [],
   "cite": "fda_qa",
   "why": "Natural flavour can carry milk, egg, soy, sesame and others; FDA Q&A B.4/B.5 allows 'natural flavor (milk)'."
  },
  {
   "id": "flavoring",
   "rule_id": "unknown.flavoring",
   "terms": [
    "flavourings",
    "flavouring",
    "flavorings",
    "flavoring"
   ],
   "patterns": [],
   "qualifiers": [],
   "cite": "fda_qa",
   "why": "Flavouring can carry an allergen; FDA Q&A B.4/B.5."
  },
  {
   "id": "spices",
   "rule_id": "unknown.spices",
   "terms": [
    "spices",
    "spice",
    "spice blends",
    "spice blend",
    "spice mixes",
    "spice mix",
    "spice extractives",
    "spice extractive"
   ],
   "patterns": [],
   "qualifiers": [],
   "cite": "hc_sesame",
   "why": "Spices can carry sesame or mustard (Health Canada; FDA Q&A B.4 allows 'spices (sesame)')."
  },
  {
   "id": "seasoning",
   "rule_id": "unknown.seasoning",
   "terms": [
    "seasonings",
    "seasoning",
    "seasoning blends",
    "seasoning blend",
    "seasoning mixes",
    "seasoning mix"
   ],
   "patterns": [],
   "qualifiers": [],
   "cite": "hc_sesame",
   "why": "Seasonings can carry sesame, milk, wheat and others."
  },
  {
   "id": "vegetable_oil",
   "rule_id": "unknown.vegetable_oil",
   "terms": [
    "vegetable oils",
    "vegetable oil",
    "vegetable fats",
    "vegetable fat",
    "vegetable shortening",
    "vegetable oil blend"
   ],
   "patterns": [],
   "qualifiers": [
    "soybean",
    "soy",
    "soya",
    "peanut",
    "groundnut",
    "canola",
    "rapeseed",
    "cottonseed",
    "corn",
    "maize",
    "sunflower",
    "safflower",
    "palm",
    "olive",
    "coconut",
    "sesame",
    "rice bran",
    "flaxseed",
    "linseed",
    "grapeseed",
    "avocado"
   ],
   "cite": "hc_sesame",
   "why": "Vegetable oil with no source named may contain sesame or peanut oil (Health Canada)."
  },
  {
   "id": "lecithin",
   "rule_id": "unknown.lecithin",
   "terms": [
    "lecithins",
    "lecithin"
   ],
   "patterns": [],
   "qualifiers": [
    "soy",
    "soya",
    "soybean",
    "soybeans",
    "sunflower",
    "canola",
    "rapeseed",
    "egg",
    "corn",
    "rice"
   ],
   "cite": "fare_label",
   "why": "Lecithin is often soy and can be egg (FARE); the source must be named."
  },
  {
   "id": "starch",
   "rule_id": "unknown.starch",
   "terms": [
    "starches",
    "starch",
    "modified starches",
    "modified starch",
    "modified food starches",
    "modified food starch",
    "food starches",
    "food starch",
    "food starch modified",
    "vegetable starches",
    "vegetable starch"
   ],
   "patterns": [],
   "qualifiers": [
    "corn",
    "maize",
    "waxy maize",
    "potato",
    "tapioca",
    "wheat",
    "rice",
    "pea",
    "cassava",
    "manioc",
    "arrowroot",
    "sago",
    "kuzu"
   ],
   "cite": "fare_label",
   "why": "Modified or vegetable starch can come from wheat or soy (FARE)."
  },
  {
   "id": "hydrolysed_protein",
   "rule_id": "unknown.hydrolysed_protein",
   "terms": [
    "hydrolyzed protein",
    "hydrolysed protein"
   ],
   "patterns": [
    "hydroly[sz]ed\\s+(?:[\\p{L}]+\\s+){0,2}proteins?"
   ],
   "qualifiers": [
    "soy",
    "soya",
    "wheat",
    "corn",
    "maize",
    "milk",
    "whey",
    "casein",
    "pea",
    "rice",
    "potato",
    "yeast"
   ],
   "cite": "fare_label",
   "why": "Hydrolysed protein must name its source (soy, wheat, milk and others)."
  },
  {
   "id": "compound_food",
   "rule_id": "unknown.compound_food",
   "terms": [
    "margarines",
    "margarine",
    "shortenings",
    "shortening",
    "fat spreads",
    "fat spread",
    "vegetable spreads",
    "vegetable spread",
    "egg replacers",
    "egg replacer",
    "egg substitutes",
    "egg substitute",
    "milk replacers",
    "milk replacer",
    "creamers",
    "creamer",
    "compound coatings",
    "compound coating",
    "compound chocolate",
    "chocolate coatings",
    "chocolate coating",
    "coatings",
    "coating",
    "fillings",
    "filling",
    "glazes",
    "glaze",
    "toppings",
    "topping",
    "clusters",
    "cluster",
    "crumbles",
    "crumble",
    "inclusions",
    "inclusion",
    "pesto",
    "hummus",
    "houmous",
    "aioli",
    "dashi",
    "mixed nuts",
    "mixed nut",
    "chopped nuts",
    "chopped nut",
    "assorted nuts",
    "assorted nut",
    "marinades",
    "marinade",
    "gravy"
   ],
   "patterns": [],
   "qualifiers": [],
   "cite": "fda_qa",
   "why": "A made-up food (margarine, shortening, a filling, a coating) is several ingredients; without its breakdown any allergen can hide in it."
  },
  {
   "id": "other_language",
   "rule_id": "unknown.other_language",
   "terms": [
    "lait",
    "leche",
    "milch",
    "milchpulver",
    "magermilchpulver",
    "vollmilchpulver",
    "latte",
    "fromage",
    "queso en polvo",
    "beurre",
    "mantequilla",
    "oeufs",
    "oeuf",
    "œufs",
    "œuf",
    "huevos",
    "huevo",
    "eier",
    "blé",
    "trigo",
    "weizen",
    "weizenmehl",
    "farine de blé",
    "soja",
    "sojabohnen",
    "arachides",
    "arachide",
    "cacahuètes",
    "cacahuète",
    "cacahuetes",
    "cacahuete",
    "cacahuates",
    "cacahuate",
    "erdnuss",
    "erdnüsse",
    "noix",
    "noisettes",
    "noisette",
    "haselnuss",
    "haselnüsse",
    "walnüsse",
    "mandeln",
    "amandes",
    "amande",
    "almendras",
    "almendra",
    "nuez",
    "nueces",
    "ajonjolí",
    "ajonjoli",
    "sésamo",
    "sesam",
    "poissons",
    "poisson",
    "pescado",
    "crevettes",
    "crevette",
    "camarón",
    "camarones",
    "moutarde",
    "mostaza",
    "senf",
    "céleri",
    "sellerie"
   ],
   "patterns": [],
   "qualifiers": [],
   "cite": "fda_qa",
   "why": "The name of an allergen in another language. The rules read English: confirm what it is and how the label names it."
  }
 ],
 "refinedOils": {
  "exempt": {
   "US": {
    "allergens": [
     "soy",
     "peanut"
    ],
    "cite": "fda_qa",
    "why": "Highly refined oil is exempt from US allergen labelling (FDA Q&A D.9, B.8). Recorded, not flagged."
   },
   "EU": {
    "allergens": [
     "soy"
    ],
    "cite": "eu_annex2",
    "why": "Fully refined soybean oil and fat are exempt (Annex II, item 6(a)). Recorded, not flagged."
   },
   "UK": {
    "allergens": [
     "soy"
    ],
    "cite": "uk_annex2",
    "why": "Fully refined soybean oil and fat are exempt (Annex II, item 6(a)). Recorded, not flagged."
   }
  },
  "neverExempt": {
   "terms": [
    "cold pressed",
    "expeller pressed",
    "extruded",
    "unrefined",
    "virgin",
    "crude",
    "gourmet"
   ],
   "cite": "fare_label",
   "why": "Cold-pressed, expeller-pressed and extruded oils keep allergenic protein and are never exempt (FARE)."
  },
  "oilWords": [
   "oil",
   "oils"
  ],
  "vocabulary": [
   "soybean",
   "soy",
   "soya",
   "peanut",
   "groundnut",
   "arachis",
   "canola",
   "rapeseed",
   "cottonseed",
   "corn",
   "maize",
   "sunflower",
   "safflower",
   "palm",
   "kernel",
   "olive",
   "coconut",
   "rice",
   "bran",
   "sesame",
   "flaxseed",
   "linseed",
   "grapeseed",
   "avocado",
   "algal",
   "vegetable",
   "high",
   "oleic",
   "mid",
   "low",
   "linolenic",
   "partially",
   "fully",
   "highly",
   "hydrogenated",
   "refined",
   "interesterified",
   "fractionated",
   "rbd",
   "bleached",
   "deodorized",
   "deodorised",
   "liquid",
   "and",
   "or",
   "organic",
   "non",
   "gmo",
   "expeller",
   "pressed",
   "cold",
   "extruded",
   "unrefined",
   "virgin",
   "crude",
   "gourmet",
   "blend",
   "contains",
   "one",
   "more",
   "of",
   "the",
   "following",
   "may",
   "contain",
   "a"
  ]
 }
};
