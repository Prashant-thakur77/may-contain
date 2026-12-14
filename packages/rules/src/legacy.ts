// Exact port of eval/rules.py (frozen at sha1 2dd05ac3). Do not edit the tables: the golden test
// checks this engine against the Python output on every label in eval/labels.json.
import { B_END, B_START, escapeRegex } from './text.js';

export const LEGACY_RULES_SHA1 = '2dd05ac3';

export type LegacyAllergenId =
  | 'milk'
  | 'egg'
  | 'wheat'
  | 'soy'
  | 'peanut'
  | 'tree_nut'
  | 'fish'
  | 'shellfish'
  | 'sesame';

export const LEGACY_ALLERGENS: readonly LegacyAllergenId[] = [
  'milk',
  'egg',
  'wheat',
  'soy',
  'peanut',
  'tree_nut',
  'fish',
  'shellfish',
  'sesame',
];

const KEYWORD: Record<LegacyAllergenId, string[]> = {
  milk: ['milk'],
  egg: ['egg', 'eggs'],
  wheat: ['wheat'],
  soy: ['soy', 'soya', 'soybean', 'soybeans'],
  peanut: ['peanut', 'peanuts'],
  tree_nut: ['tree nut', 'tree nuts', 'almond', 'almonds', 'walnut', 'walnuts', 'pecan', 'pecans', 'cashew', 'cashews', 'hazelnut', 'hazelnuts', 'pistachio', 'pistachios', 'macadamia', 'brazil nut', 'pine nut', 'pine nuts'],
  fish: ['fish'],
  shellfish: ['shellfish', 'shrimp', 'crab', 'lobster'],
  sesame: ['sesame'],
};

const DERIVED: Record<LegacyAllergenId, string[]> = {
  milk: ['butter', 'buttermilk', 'cream', 'cheese', 'cheeses', 'whey', 'casein', 'caseinate', 'caseinates', 'lactose', 'ghee', 'yogurt', 'yoghurt', 'curd', 'curds', 'kefir', 'nonfat dry milk', 'lactalbumin', 'lactoglobulin', 'paneer', 'ricotta', 'mozzarella', 'cheddar', 'parmesan', 'romano', 'asiago', 'provolone', 'gouda', 'swiss', 'feta', 'brie', 'half and half', 'sour cream', 'custard', 'milkfat', 'butterfat', 'milk fat', 'milk solids', 'ice cream', 'nougat'],
  egg: ['albumin', 'albumen', 'egg white', 'egg yolk', 'yolk', 'yolks', 'lysozyme', 'ovalbumin', 'mayonnaise', 'meringue', 'ovomucoid', 'globulin'],
  wheat: ['flour', 'semolina', 'durum', 'spelt', 'farro', 'einkorn', 'emmer', 'kamut', 'bulgur', 'couscous', 'seitan', 'farina', 'graham', 'wheat gluten', 'vital wheat gluten', 'triticale', 'bread crumbs', 'breadcrumbs', 'panko', 'crackers', 'pasta', 'noodles', 'macaroni', 'spaghetti', 'orzo', 'malted wheat'],
  soy: ['edamame', 'miso', 'natto', 'tempeh', 'tofu', 'tamari', 'shoyu', 'soy sauce', 'lecithin'],
  peanut: ['groundnut', 'groundnuts', 'arachis', 'goober', 'goobers', 'satay', 'beer nuts', 'monkey nuts'],
  tree_nut: ['marzipan', 'praline', 'gianduja', 'frangipane', 'nougat', 'amaretto', 'nut paste', 'nut butter', 'filbert', 'filberts', 'chestnut', 'chestnuts', 'shea nut'],
  fish: ['anchovy', 'anchovies', 'salmon', 'tuna', 'cod', 'pollock', 'tilapia', 'catfish', 'haddock', 'trout', 'sardine', 'sardines', 'mackerel', 'hake', 'swai', 'swordfish', 'halibut', 'flounder', 'sole', 'basa', 'surimi', 'worcestershire', 'bonito', 'fish sauce', 'caesar dressing', 'roe', 'caviar', 'herring', 'pangasius', 'whitefish', 'snapper', 'grouper', 'mahi'],
  shellfish: ['crayfish', 'crawfish', 'langoustine', 'prawn', 'prawns', 'scampi', 'krill', 'clam', 'clams', 'oyster', 'oysters', 'scallop', 'scallops', 'mussel', 'mussels'],
  sesame: ['tahini', 'tahina', 'halva', 'halvah', 'gomasio', 'benne', 'gingelly', 'til'],
};

// Raw regex fragments, exactly as in rules.py.
const EXCEPT = [
  'cocoa butter', 'shea butter', 'apple butter', 'peanut butter', 'cream of tartar', 'buckwheat', 'butternut', 'nutmeg',
  'water chestnuts?', 'coconut cream', 'coconut milk', 'oat milk', 'almond milk', 'rice milk',
  '(?:coconut|rice|corn|oat|potato|tapioca|chickpea|almond|cassava|sorghum|soy|soya|rye|barley|malted barley|pea|bean|lentil|quinoa|millet|teff|amaranth|arrowroot|banana|flax|hemp|chestnut|cricket|garbanzo|fava|sweet potato|plantain|tigernut|masa|nut) flours?',
  'coconut', 'sunflower lecithin', 'canola lecithin', 'egg ?plant', 'cream soda', 'creamer', 'rice noodles',
  'bean thread noodles', 'rice pasta', 'corn pasta', 'cauliflower crackers', 'rice crackers',
];

// Python `\bX\b` around an alternation whose branches all start and end with a word character.
const bounded = (body: string): string => `${B_START}(?:${body})${B_END}`;

const EXC = new RegExp(bounded(EXCEPT.join('|')), 'giu');

function rx(words: string[]): RegExp {
  // sorted(words, key=len, reverse=True) is stable in Python; Array.prototype.sort is stable too.
  const sorted = [...words].sort((a, b) => b.length - a.length);
  return new RegExp(bounded(sorted.map(escapeRegex).join('|')), 'iu');
}

const KW = new Map<LegacyAllergenId, RegExp>(LEGACY_ALLERGENS.map((a) => [a, rx(KEYWORD[a])]));
const DV = new Map<LegacyAllergenId, RegExp>(LEGACY_ALLERGENS.map((a) => [a, rx([...KEYWORD[a], ...DERIVED[a]])]));

// Highly refined oils are exempt from US allergen labelling (FALCPA); the frozen table blanks them.
const REFINED = new RegExp(
  `${B_START}(?:(?:partially |fully )?hydrogenated |refined |expeller[- ]pressed )?(?:soybean|soy|peanut)(?: and/or [a-z]+)? oils?${B_END}` +
    `|${B_START}vegetable oils? \\([^)]*\\)` +
    `|${B_START}(?:soybean|peanut)(?:,| and| or|/)`,
  'giu',
);
const PEANUT_BUTTER = new RegExp(bounded('peanut butter'), 'iu');
const ALMOND_NUT = new RegExp(bounded('almond (?:milk|flour|butter)'), 'iu');

/** Baseline: search for each allergen's own name. */
export function keyword(text: string): Set<LegacyAllergenId> {
  const out = new Set<LegacyAllergenId>();
  for (const [a, r] of KW) if (r.test(text)) out.add(a);
  return out;
}

export interface LegacyOptions {
  declareRefinedOils?: boolean;
  evidence?: boolean;
}

/** The frozen rule table (rules.py `derived`). With `evidence: true` returns allergen -> first matched text. */
export function legacyDerived(text: string, opts: LegacyOptions & { evidence: true }): Partial<Record<LegacyAllergenId, string>>;
export function legacyDerived(text: string, opts?: LegacyOptions & { evidence?: false }): Set<LegacyAllergenId>;
export function legacyDerived(
  text: string,
  opts: LegacyOptions = {},
): Set<LegacyAllergenId> | Partial<Record<LegacyAllergenId, string>> {
  const base = opts.declareRefinedOils ? text : text.replace(REFINED, ' ');
  const t = base.replace(EXC, ' ');
  const hits: Partial<Record<LegacyAllergenId, string>> = {};
  for (const [a, r] of DV) {
    const m = r.exec(t);
    if (m) hits[a] = m[0];
  }
  // nut butters / nut milks that EXC blanked still carry their nut
  if (PEANUT_BUTTER.test(text) && hits.peanut === undefined) hits.peanut = 'peanut butter';
  if (ALMOND_NUT.test(text) && hits.tree_nut === undefined) hits.tree_nut = 'almond';
  return opts.evidence ? hits : new Set(Object.keys(hits) as LegacyAllergenId[]);
}
