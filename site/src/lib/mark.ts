// Client helpers shared by the free tools.
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Wrap allergen spans in <mark> and vague-ingredient spans in <mark class="unk">. Overlaps keep the first. */
export function markSpans(text: string, hits: readonly [number, number][], unknowns: readonly [number, number][] = []): string {
  const all = [...hits.map((s) => ({ s, c: '' })), ...unknowns.map((s) => ({ s, c: 'unk' }))].sort((a, b) => a.s[0] - b.s[0] || b.s[1] - a.s[1]);
  let html = '', at = 0;
  for (const { s, c } of all) {
    if (s[0] < at) continue;
    html += esc(text.slice(at, s[0])) + `<mark${c ? ` class="${c}"` : ''}>${esc(text.slice(s[0], s[1]))}</mark>`;
    at = s[1];
  }
  return html + esc(text.slice(at));
}

export function download(name: string, body: string, type = 'text/csv') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
