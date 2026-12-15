// The pages of the proof, in order. Each page owns one plate colour; red never owns a page.
export interface PageInfo { href: string; title: string; short: string; plate: string; line: string }

export const PAGES: PageInfo[] = [
  { href: '/', title: 'Front', short: 'Front', plate: 'var(--plate-k)', line: 'A supplier changes one ingredient. The label waits for one answer.' },
  { href: '/how-it-works', title: 'How it works', short: 'How it works', plate: 'var(--plate-c)', line: 'From a supplier email to a held print job, in eight steps.' },
  { href: '/in-jira', title: 'In Jira', short: 'In Jira', plate: 'var(--plate-m)', line: 'Every screen a label coordinator uses, inside Jira.' },
  { href: '/packet-check', title: 'Packet check', short: 'Packet check', plate: 'var(--plate-y)', line: 'Hold a phone over the packet. It draws what the label is missing.' },
  { href: '/tools', title: 'Free tools', short: 'Tools', plate: 'var(--plate-g)', line: 'Check a label, compare two supplier statements, build a matrix.' },
  { href: '/proof', title: 'Proof', short: 'Proof', plate: 'var(--plate-k)', line: 'Every evaluation, with the method and the results against us.' },
  { href: '/why', title: 'Why', short: 'Why', plate: 'var(--plate-c)', line: 'Eleven people were told. Nobody was asked.' },
  { href: '/try-it', title: 'Try it', short: 'Try it', plate: 'var(--plate-m)', line: 'Install it, build the demo, follow the two-minute path.' },
];

export const pageNo = (href: string) => {
  const i = PAGES.findIndex((p) => (p.href === '/' ? href === '/' : href.startsWith(p.href)));
  return i < 0 ? null : i + 1;
};

export const INSTALL_HREF = '/try-it#install';
