// The pages of the proof, in order. Each page owns one plate colour; red never owns a page.
export interface PageInfo { href: string; title: string; short: string; plate: string; line: string }

export const PAGES: PageInfo[] = [
  { href: '/', title: 'Front', short: 'Front', plate: 'var(--plate-k)', line: 'A supplier changes one ingredient. The label waits for one answer.' },
  { href: '/how-it-works', title: 'How it works', short: 'How it works', plate: 'var(--plate-c)', line: 'From a supplier email to a held print job, in eight steps.' },
  { href: '/in-jira', title: 'In Jira', short: 'In Jira', plate: 'var(--plate-m)', line: 'Every screen a label coordinator uses, inside Jira.' },
  { href: '/packet-check', title: 'Packet check', short: 'Packet check', plate: 'var(--plate-y)', line: 'Hold a phone over the packet. It draws what the label is missing.' },
  { href: '/tools', title: 'Free tools', short: 'Tools', plate: 'var(--plate-g)', line: 'Check a label, compare two supplier statements, build a matrix.' },
  { href: '/developers', title: 'Developers', short: 'Developers', plate: 'var(--plate-g)', line: 'The rules on the command line, as a local MCP server, and the Rovo agent.' },
  { href: '/proof', title: 'Proof', short: 'Proof', plate: 'var(--plate-k)', line: 'Every evaluation, with the method and the results against us.' },
  { href: '/research', title: 'Research', short: 'Research', plate: 'var(--plate-y)', line: 'Why allergen labels go wrong, from every FDA recall record.' },
  { href: '/why', title: 'Why', short: 'Why', plate: 'var(--plate-c)', line: 'Eleven people were told. Nobody was asked.' },
  { href: '/get-started', title: 'Get started', short: 'Get started', plate: 'var(--plate-m)', line: 'What you need, what it costs, and your first hold with your own data.' },
];

export const pageNo = (href: string) => {
  const i = PAGES.findIndex((p) => (p.href === '/' ? href === '/' : href.startsWith(p.href)));
  return i < 0 ? null : i + 1;
};

// The repo, its issue tracker and the early-access request. Support goes through GitHub Issues only.
export const REPO = 'https://github.com/Prashant-thakur77/may-contain';
export const ISSUES = `${REPO}/issues`;
export const EARLY_ACCESS = `${ISSUES}/new?title=${encodeURIComponent('Install request')}&body=${encodeURIComponent('What you make (bakery, snacks, sauces...):\nDo you use Jira Service Management? (yes / no / not yet)\n\nThis issue is public: do not post your site address or anything private.')}`;
export const IMPORT_DOC = `${REPO}/blob/main/docs/import-formats.md`;

// The install link comes from the developer console once the app is distributed, and is set at build time.
// Without it, every install button goes to Get started, which says the link is coming and offers an
// early-access request. No button ever points at an install that does not exist.
const INSTALL_URL = (import.meta.env.PUBLIC_INSTALL_URL as string | undefined)?.trim() || undefined;
export const INSTALL = INSTALL_URL
  ? { href: INSTALL_URL, label: 'Install on Jira', short: 'Install', released: true }
  : { href: '/get-started#install', label: 'Get started', short: 'Get started', released: false };
/** The install button for a page: on Get started itself, before release, it asks for early access. */
export const installFor = (path: string) =>
  !INSTALL.released && path.startsWith('/get-started')
    ? { href: EARLY_ACCESS, label: 'Ask for early access', short: 'Early access', released: false }
    : INSTALL;
export const INSTALL_HREF = INSTALL.href;

// The free tools, in order. Every list of tools on the site reads from here.
export interface ToolInfo { href: string; h: string; p: string; who: string; motif: string; tint: string }
export const TOOLS: ToolInfo[] = [
  { href: '/tools/label-check', h: 'Label checker', p: 'Today’s recipe against the printed Contains line, “may contain” line and free-from claims. Each finding names its rule.', who: 'Before a reprint', motif: 'tag', tint: 'var(--plate-m)' },
  { href: '/tools/ingredients', h: 'Ingredient checker', p: 'Paste any list. Every allergen word is marked, hidden names included, with vague ingredients flagged.', who: 'Reading a new spec', motif: 'loupe', tint: 'var(--plate-y)' },
  { href: '/tools/compare', h: 'Compare two statements', p: 'A supplier’s old and new statement side by side. Only the allergen difference is shown.', who: 'When a supplier writes in', motif: 'sheets', tint: 'var(--plate-c)' },
  { href: '/tools/ask-supplier', h: 'Ask the supplier', p: 'Paste a spec. Every vague ingredient becomes one clear question, ready to send to the supplier.', who: 'When a spec is vague', motif: 'envelope', tint: 'var(--plate-g)' },
  { href: '/tools/matrix', h: 'Allergen matrix', p: 'Many recipes in, one product-by-allergen grid out, to print or download as CSV.', who: 'For customers and audits', motif: 'matrix', tint: 'var(--plate-m)' },
  { href: '/tools/declaration', h: 'Declaration builder', p: 'One recipe, the declaration for the US, EU, UK, Canada and Australia and New Zealand, each with its source.', who: 'Selling abroad', motif: 'globe', tint: 'var(--plate-c)' },
  { href: '/tools/pal', h: '“May contain” action levels', p: 'Is a cross-contact level high enough to call for a precautionary line? From the reference dose and the serving.', who: 'Shared lines', motif: 'scale', tint: 'var(--plate-y)' },
  { href: '/tools/rules', h: 'The rule table', p: 'Which allergens each market regulates, where markets differ, and the source behind every rule.', who: 'Checking our working', motif: 'book', tint: 'var(--plate-g)' },
];
export const toolNo = (href: string) => String(TOOLS.findIndex((t) => t.href === href) + 1).padStart(2, '0');
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const TOOL_COUNT_WORD = WORDS[TOOLS.length] ?? String(TOOLS.length);
