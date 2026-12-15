export type Market = 'US' | 'EU' | 'UK' | 'CA' | 'ANZ';

export const MARKET_IDS: readonly Market[] = ['US', 'EU', 'UK', 'CA', 'ANZ'];

export type AllergenId =
  | 'milk'
  | 'egg'
  | 'fish'
  | 'crustacean'
  | 'mollusc'
  | 'tree_nut'
  | 'peanut'
  | 'wheat'
  | 'gluten'
  | 'soy'
  | 'sesame'
  | 'celery'
  | 'mustard'
  | 'lupin'
  | 'sulphite';

export const ALLERGEN_IDS: readonly AllergenId[] = [
  'milk',
  'egg',
  'fish',
  'crustacean',
  'mollusc',
  'tree_nut',
  'peanut',
  'wheat',
  'gluten',
  'soy',
  'sesame',
  'celery',
  'mustard',
  'lupin',
  'sulphite',
];

export type AllergenIcon =
  | 'milk'
  | 'egg'
  | 'wheat'
  | 'fish'
  | 'shrimp'
  | 'shell'
  | 'nut'
  | 'peanut'
  | 'soy'
  | 'sesame'
  | 'celery'
  | 'mustard'
  | 'lupin'
  | 'sulphite'
  | 'grain';

export interface Citation {
  label: string;
  url: string;
}

export type Span = [start: number, end: number];

/** One ingredient in the parsed list. `span` indexes the original text; `text` is that slice. */
export interface Node {
  text: string;
  span: Span;
  children: Node[];
  path: number[];
}

export interface Hit {
  allergen: AllergenId;
  market: Market;
  rule_id: string;
  matched_text: string;
  span: Span;
  path_in_tree: number[];
  citation: Citation;
  /** Extra context, e.g. the sulphite threshold or why an oil is not exempt. */
  reason?: string;
  custom?: true;
}

export interface Unknown {
  allergen: '?';
  term: string;
  span: Span;
  path_in_tree: number[];
  reason: 'needs sub-ingredients';
  rule_id: string;
  citation: Citation;
}

export interface Note {
  kind: 'refined_oil';
  allergen: AllergenId;
  market: Market;
  rule_id: string;
  matched_text: string;
  span: Span;
  path_in_tree: number[];
  reason: string;
  citation: Citation;
}

export interface CustomSynonym {
  allergen: AllergenId;
  term: string;
}

export interface AnalyzeOptions {
  market?: Market;
  declareRefinedOils?: boolean;
  customSynonyms?: readonly CustomSynonym[];
  /**
   * The text is a recipe joined from ingredients bought separately, not a printed list: "peanuts, canola oil"
   * is then two things, not the start of "peanut and canola oil".
   */
  separateItems?: boolean;
}

export interface Analysis {
  market: Market;
  allergens: AllergenId[];
  hits: Hit[];
  unknowns: Unknown[];
  notes: Note[];
  tree: Node[];
}

// ---- Shape of the generated rule table (src/generated/table.ts) ----

export interface TableRow {
  id: string;
  rule_id: string;
  kind: 'name' | 'derived';
  terms: string[];
  patterns: string[];
  markets: Market[] | null;
  cite: string | null;
  /** Pattern must be the whole ingredient, and the parent ingredient must match `parent`. */
  node_only: boolean;
  /** A dish or product name: when the ingredient has a bracketed breakdown, the breakdown decides. */
  compound: boolean;
  parent: string | null;
}

export interface TableException {
  id: string;
  rule_id: string;
  terms: string[];
  markets: Market[] | null;
  cite: string | null;
  why: string;
}

export interface TableAllergen {
  id: AllergenId;
  icon: AllergenIcon;
  names: Partial<Record<Market, string>>;
  markets: Market[];
  law: Partial<Record<Market, string>>;
  sources: string[];
  includes: AllergenId[];
  reason: Partial<Record<Market, string>>;
  not_in: Partial<Record<Market, { cite: string; why: string }>>;
  rules: TableRow[];
  exceptions: TableException[];
}

export interface TableUnknown {
  id: string;
  rule_id: string;
  terms: string[];
  patterns: string[];
  qualifiers: string[];
  cite: string;
  why: string;
}

export interface TableMarket {
  label: string;
  law: string;
  declaration: 'contains-line' | 'emphasis' | 'emphasis-and-contains';
  precautionary: string;
}

export interface RuleTable {
  sources: Record<string, Citation>;
  markets: Record<Market, TableMarket>;
  allergens: Record<AllergenId, TableAllergen>;
  unknowns: TableUnknown[];
  refinedOils: {
    exempt: Partial<Record<Market, { allergens: AllergenId[]; cite: string; why: string }>>;
    neverExempt: { terms: string[]; cite: string; why: string };
    oilWords: string[];
    vocabulary: string[];
  };
}
