// Where a print job stands. Only "not finished" is asked, never a list of open status names: a site that
// renames "Ready" to "Ready for print" must not lose its holds.
export const AT_PRINTER = 'Sent to print';
export const FINISHED = ['Printed', 'Done', 'Cancelled', 'Canceled', 'Closed'];

export const unprinted = (status: string): boolean => status !== AT_PRINTER && !FINISHED.includes(status);

/** The status to store: Jira's name, or "Printed" for a renamed status in the Done category. */
export function storedStatus(s: { name?: string; statusCategory?: { key?: string } } | null | undefined): string {
  const name = String(s?.name ?? 'Draft');
  return s?.statusCategory?.key === 'done' && !FINISHED.includes(name) ? 'Printed' : name;
}

/** The same test in SQL. */
export const UNPRINTED_SQL = `status NOT IN (${[AT_PRINTER, ...FINISHED].map((s) => `'${s}'`).join(', ')})`;
