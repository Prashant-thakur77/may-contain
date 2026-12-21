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
// The film: the app working in Jira and on a phone, about four and a half minutes.
export const FILM = 'https://youtu.be/GYucFewAaUY';
export const EARLY_ACCESS = `${ISSUES}/new?title=${encodeURIComponent('Install request')}&body=${encodeURIComponent('What you make (bakery, snacks, sauces...):\nDo you use Jira Service Management? (yes / no / not yet)\n\nThis issue is public: do not post your site address or anything private.')}`;
export const IMPORT_DOC = `${REPO}/blob/main/docs/import-formats.md`;

// The install link comes from the developer console once the app is distributed, and is set at build time.
// Without it, every install button goes to Get started, which says the link is coming and offers an
// early-access request. No button ever points at an install that does not exist.
// The link to install the production app on Jira, from the developer console's distribution page.
export const INSTALL_LINK = 'https://developer.atlassian.com/console/install/499bee4f-5bd8-4660-b637-a9b307814232?signature=AYABeBYxA77OCIQ3mVmsmR4C5dcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBCiuu2cuIG2HMpoReO6JPhAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDMcpW8WvHJcvLxwtCAIBEIA7%2FUsFZ272hgwAkk%2BUQNyyFsupBtyorPB9MYmd0hyg7cEJfwCyZ36khYhq3n5jTGavb8XDtuG44H4JjZ0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHaUcQs%2FaBN790WxkSSnqsGAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMW3mh5ggA51dA0dyCAgEQgDv2u%2F7R4te0C%2FmtoH4THp7vwLk372Hk5csYO%2BG%2BysKZBJiK4H7ZJBJM3KhD%2BFsqnbgHu0OlsdgPaeotyQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASzT9OE4sETC5EYzz%2FEcw38AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyxBYUSoQLy6BvLHewCARCAO%2BSXtpRx%2BkcCgzwNYHcVC2UFsmlrBmtp%2Brd8uDCcmG%2Bupcf31vMtpJwpj3NunuxNmiJ83l%2BH3q5Qq4G2AgAAAAAMAAAQAAAAAAAAAAAAAAAAAAN8aZm%2BB5Zn6XSheh%2Fhou3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIe8DKTUnv23o9V2xKp26ENqJSjNM%2Fv0y89ffxvqISJmTA%2Bi1uzBtmiR9KHaXvARB%2B9x%2FHeDGAv%2B4TrsqTyks%2FBuuA%3D&product=jira';
const INSTALL_URL = (import.meta.env.PUBLIC_INSTALL_URL as string | undefined)?.trim() || INSTALL_LINK;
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
