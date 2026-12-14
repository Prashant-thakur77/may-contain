// The film seed: a busier Hartwell Bakehouse for screenshots and the video. 28 more products (40 in all),
// five more supplier items used only by them, and five supplier notes that hold nine of their print jobs.
// It never touches the base demo's products, so the judge's path (peanut, harmless) still works after it.
import { analyze, formatContainsLine } from '@may-contain/rules';
import { INGREDIENTS, type DemoIngredient, type DemoProduct } from './catalog';

export const FILM_INGREDIENTS: DemoIngredient[] = [
  { id: 'ing-f-shortening', supplierId: 'sup-kestrel', name: 'Vegetable shortening', itemCode: 'KES-540', label: 'VEGETABLE SHORTENING (PALM OIL, CANOLA OIL)', statement: 'PALM OIL, CANOLA OIL' },
  { id: 'ing-f-caramel', supplierId: 'sup-pellow', name: 'Caramel pieces', itemCode: 'PEL-730', label: 'CARAMEL PIECES (SUGAR, GLUCOSE SYRUP, COCONUT OIL, SALT)', statement: 'SUGAR, GLUCOSE SYRUP, COCONUT OIL, SALT' },
  { id: 'ing-f-herb', supplierId: 'sup-ostrander', name: 'Garden herb seasoning', itemCode: 'OST-660', label: 'GARDEN HERB SEASONING (SALT, DRIED PARSLEY, ONION POWDER, BLACK PEPPER)', statement: 'SALT, DRIED PARSLEY, ONION POWDER, BLACK PEPPER' },
  { id: 'ing-f-riceflour', supplierId: 'sup-brannock', name: 'Rice flour blend', itemCode: 'BRN-160', label: 'RICE FLOUR BLEND (RICE FLOUR, TAPIOCA STARCH)', statement: 'RICE FLOUR, TAPIOCA STARCH' },
  { id: 'ing-f-glaze', supplierId: 'sup-halse', name: 'Sugar glaze', itemCode: 'HAL-250', label: 'SUGAR GLAZE (POWDERED SUGAR, WATER, CORN STARCH)', statement: 'POWDERED SUGAR, WATER, CORN STARCH' },
];

type FilmSpec = [id: string, name: string, line: DemoProduct['line'], recipe: string[], printJob: boolean];

// [id, name, line, recipe, print job this week]. The first nine with a print job are the ones the film notes hold.
const SPECS: FilmSpec[] = [
  ['shortbread-classic', 'Classic Shortbread Rounds', 'Cookies', ['ing-flour', 'ing-f-shortening', 'ing-sugar', 'ing-salt'], true],
  ['ginger-thins', 'Ginger Thins', 'Cookies', ['ing-flour', 'ing-f-shortening', 'ing-brownsugar', 'ing-ginger', 'ing-soda', 'ing-salt'], true],
  ['savory-crackers', 'Savory Wheat Crackers', 'Crackers', ['ing-flour', 'ing-f-shortening', 'ing-salt', 'ing-soda'], true],
  ['caramel-bars', 'Salted Caramel Bars', 'Bars', ['ing-oats', 'ing-f-caramel', 'ing-flour', 'ing-butter', 'ing-salt'], true],
  ['caramel-cookies', 'Caramel Crunch Cookies', 'Cookies', ['ing-flour', 'ing-f-caramel', 'ing-butter', 'ing-sugar', 'ing-eggs', 'ing-soda'], true],
  ['herb-crisps', 'Garden Herb Crisps', 'Crackers', ['ing-flour', 'ing-sunflower', 'ing-f-herb', 'ing-salt'], true],
  ['rice-crackers', 'Simple Rice Crackers', 'Crackers', ['ing-f-riceflour', 'ing-sunflower', 'ing-salt'], true],
  ['rice-bites', 'Maple Rice Bites', 'Bars', ['ing-f-riceflour', 'ing-maple', 'ing-canola', 'ing-salt'], true],
  ['lemon-glazed', 'Glazed Lemon Cookies', 'Cookies', ['ing-flour', 'ing-butter', 'ing-sugar', 'ing-f-glaze', 'ing-lemon', 'ing-salt'], true],
  ['oat-squares', 'Oat Squares', 'Bars', ['ing-oats', 'ing-honey', 'ing-canola', 'ing-salt'], true],
  ['cocoa-wafers', 'Cocoa Wafers', 'Cookies', ['ing-flour', 'ing-sugar', 'ing-cocoa', 'ing-palm', 'ing-salt', 'ing-soda'], true],
  ['cheddar-sticks', 'Cheddar Sticks', 'Crackers', ['ing-flour', 'ing-cheddar', 'ing-canola', 'ing-salt'], true],
  ['butter-cookies', 'Butter Cookies', 'Cookies', ['ing-flour', 'ing-butter', 'ing-sugar', 'ing-eggs', 'ing-vanilla', 'ing-salt'], false],
  ['honey-grahams', 'Honey Grahams', 'Crackers', ['ing-wwflour', 'ing-flour', 'ing-honey', 'ing-canola', 'ing-soda', 'ing-salt'], false],
  ['raisin-bars', 'Raisin Oat Bars', 'Bars', ['ing-oats', 'ing-raisins', 'ing-honey', 'ing-canola', 'ing-salt'], false],
  ['choco-oat', 'Chocolate Oat Bars', 'Bars', ['ing-oats', 'ing-chocolate', 'ing-honey', 'ing-canola'], false],
  ['crisp-rice-bars', 'Crisp Rice Bars', 'Bars', ['ing-crisprice', 'ing-honey', 'ing-palm', 'ing-salt'], false],
  ['pecan-sandies', 'Pecan Sandies', 'Cookies', ['ing-flour', 'ing-butter', 'ing-pecans', 'ing-sugar', 'ing-salt'], false],
  ['sesame-sticks', 'Sesame Sticks', 'Crackers', ['ing-flour', 'ing-sesame', 'ing-canola', 'ing-salt'], false],
  ['milk-biscuits', 'Milk Biscuits', 'Cookies', ['ing-flour', 'ing-milkpowder', 'ing-sugar', 'ing-palm', 'ing-soda'], false],
  ['whole-wheat-thins', 'Whole Wheat Thins', 'Crackers', ['ing-wwflour', 'ing-canola', 'ing-salt'], false],
  ['maple-cookies', 'Maple Cookies', 'Cookies', ['ing-flour', 'ing-butter', 'ing-maple', 'ing-sugar', 'ing-soda'], false],
  ['onion-crackers', 'Onion Crackers', 'Crackers', ['ing-flour', 'ing-canola', 'ing-seasoning44', 'ing-salt'], false],
  ['cocoa-bars', 'Cocoa Crisp Bars', 'Bars', ['ing-crisprice', 'ing-cocoa', 'ing-honey', 'ing-palm'], false],
  ['vanilla-wafers', 'Vanilla Wafers', 'Cookies', ['ing-flour', 'ing-sugar', 'ing-eggs', 'ing-butter', 'ing-vanilla'], false],
  ['ginger-bars', 'Ginger Oat Bars', 'Bars', ['ing-oats', 'ing-ginger', 'ing-brownsugar', 'ing-canola'], false],
  ['parmesan-crisps', 'Parmesan Crisps', 'Crackers', ['ing-flour', 'ing-caesar', 'ing-sunflower', 'ing-salt'], false],
  ['lemon-bars', 'Lemon Oat Bars', 'Bars', ['ing-oats', 'ing-lemon', 'ing-sugar', 'ing-butter', 'ing-flour'], false],
];

const byId = new Map([...INGREDIENTS, ...FILM_INGREDIENTS].map((i) => [i.id, i]));

export function filmPrinted(recipe: string[]): string {
  return 'INGREDIENTS: ' + recipe.map((id) => byId.get(id)!.label).join(', ') + '.';
}

/** The Contains line the rules would print today, naming the tree nut species as US labels must. */
function containsFor(recipe: string[]): string {
  const a = analyze(filmPrinted(recipe));
  const line = formatContainsLine(a.allergens as any, 'US').line;
  if (!line) return '';
  const species = [...new Set(a.hits.map((h: any) => /^tree_nut\.name\.(.+)$/.exec(h.rule_id)?.[1]).filter(Boolean))].map((x) => String(x).replace(/_/g, ' '));
  const named = species.length ? line.replace(/Tree nuts?/i, (m) => `${m} (${species.join(', ')})`) : line;
  return `${named.toUpperCase()}.`;
}

/** GTIN-13 with a valid check digit, in the same 2004011 prefix as the base demo. */
function gtin(n: number): string {
  const body = `20040112${String(n).padStart(4, '0')}`;
  const sum = [...body].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
  return body + ((10 - (sum % 10)) % 10);
}

export const FILM_PRODUCTS: DemoProduct[] = SPECS.map(([id, name, line, recipe, printJob], i) => {
  // The printed Contains line is what the rules find on the printed list, so the film labels are correct today.
  return { id: `prd-f-${id}`, name, gtin: gtin(i + 1), line, recipe, contains: containsFor(recipe), labelVersion: 1 + (i % 4), printJob };
});

/** Ages for the nine film holds, newest first (minutes). */
export const FILM_HOLD_AGES_MIN = [2, 25, 70, 190, 380, 1210, 1800, 2900, 4320];

export const FILM_NOTES: { id: string; text: string }[] = [
  {
    id: 'film-shortening',
    text: `Subject: Specification change, item KES-540 vegetable shortening

From: qa@kestrel-oils.example

Dear customer, from 2 February 2027 item KES-540 vegetable shortening will be made with a new blend that includes butter oil. New statement: palm oil, canola oil, butter oil. Please update your records.

Kestrel Oils quality team`,
  },
  {
    id: 'film-caramel',
    text: `Subject: Recipe update, PEL-730 caramel pieces

From: qa@pellow-chocolate.example

Hello, starting with lots made after 20 January 2027, item PEL-730 caramel pieces will include almond paste for a richer flavour. New statement: sugar, glucose syrup, coconut oil, almond paste, salt.

Pellow Chocolate Works`,
  },
  {
    id: 'film-herb',
    text: `Subject: Change notice OST-660

From: regulatory@ostrander.example

From 1 February 2027 item OST-660 garden herb seasoning will include anchovy powder for depth of flavour. New statement: salt, dried parsley, onion powder, black pepper, anchovy powder.

Ostrander Seasonings regulatory`,
  },
  {
    id: 'film-rice',
    text: `Subject: Supply change, BRN-160 rice flour blend

From: quality@brannock-mills.example

Due to a tapioca shortage, from 25 January 2027 item BRN-160 rice flour blend will replace tapioca starch with wheat starch. New statement: rice flour, wheat starch.

Brannock Mills quality`,
  },
  {
    id: 'film-glaze',
    text: `Subject: HAL-250 sugar glaze update

From: qa@halse-sugar.example

From 5 February 2027 item HAL-250 sugar glaze will contain dried egg white to improve set. New statement: powdered sugar, water, corn starch, dried egg white.

Halse Sugar Co.`,
  },
];
