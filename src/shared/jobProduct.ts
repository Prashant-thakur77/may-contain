// Which product a print job made by hand in Jira is for: read from its own words, or not at all. A guess is
// never made; when the text does not name exactly one product, a person chooses it in the panel.
export interface ProductName {
  id: string;
  name: string;
  gtin: string;
}

const gtinKey = (s: string) => s.replace(/\D/g, '').replace(/^0+/, '');
const words = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

export function productInText(text: string, products: ProductName[]): ProductName | null {
  // A barcode number first: 8 to 14 digits, spaces allowed inside it
  const codes = new Set((text.match(/\d(?:[ -]?\d){7,13}(?![ -]?\d)/g) ?? []).map(gtinKey));
  const byCode = products.filter((p) => gtinKey(p.gtin) && codes.has(gtinKey(p.gtin)));
  if (byCode.length) return byCode.length === 1 ? byCode[0]! : null;
  const t = words(text);
  const named = products.filter((p) => words(p.name).trim() && t.includes(words(p.name)));
  // "Oat Bars" inside "Honey Oat Bars" is the same mention, so the longer name wins
  const longest = named.filter((p) => !named.some((q) => q !== p && words(q.name).includes(words(p.name)) && words(q.name) !== words(p.name)));
  return longest.length === 1 ? longest[0]! : null;
}
