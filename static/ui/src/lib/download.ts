// Files the coordinator takes away: CSV for spreadsheets and a standalone printable page.
// A download link works inside the Forge iframe where the browser allows it; "Copy" is the fallback.

export function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8'): boolean {
  try {
    const blob = new Blob([mime.startsWith('text/csv') ? '﻿' + text : text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch {
    return false;
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

const esc = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export interface PrintTable {
  caption?: string;
  header: string[];
  rows: unknown[][];
}

/** A self-contained HTML page (no scripts, no external assets) that prints cleanly. */
export function printableHtml(title: string, intro: string[], tables: PrintTable[], foot: string[] = []): string {
  const t = tables
    .map(
      (tb) =>
        `<table>${tb.caption ? `<caption>${esc(tb.caption)}</caption>` : ''}<thead><tr>${tb.header.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${tb.rows
          .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table>`,
    )
    .join('');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{font:12px/1.4 -apple-system,"Segoe UI",Helvetica,Arial,sans-serif;color:#111;margin:24px}
h1{font-size:18px;margin:0 0 6px}p{margin:0 0 6px}table{border-collapse:collapse;width:100%;margin:14px 0;page-break-inside:auto}
caption{text-align:left;font-weight:700;padding:4px 0}th,td{border:1px solid #999;padding:4px 6px;text-align:left;vertical-align:top}
th{background:#eee}tr{page-break-inside:avoid}.foot{color:#444;margin-top:12px}
</style></head><body><h1>${esc(title)}</h1>${intro.map((p) => `<p>${esc(p)}</p>`).join('')}${t}${foot.map((p) => `<p class="foot">${esc(p)}</p>`).join('')}</body></html>`;
}

export function stamp(): string {
  return new Date().toISOString().slice(0, 10);
}
