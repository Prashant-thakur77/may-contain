// Text of a Word (.docx) or Excel (.xlsx) attachment. Both are ZIP files of XML, so this reads the ZIP's own
// index and inflates only the parts that hold text. No layout, no formulas, no macros.
import { inflateRawSync } from 'node:zlib';

export const OFFICE_MAX_BYTES = 5 * 1024 * 1024;
const PART_MAX_BYTES = 20 * 1024 * 1024; // a part that inflates to more than this is refused, not read

/** name → a function that inflates it. */
function zipEntries(buf: Buffer): Map<string, () => string> {
  // The end-of-index record is in the last 64 KB (a ZIP may end with a comment)
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('not a ZIP file');
  const out = new Map<string, () => string>();
  let at = buf.readUInt32LE(eocd + 16);
  for (let i = buf.readUInt16LE(eocd + 10); i > 0 && at + 46 <= buf.length && buf.readUInt32LE(at) === 0x02014b50; i--) {
    const method = buf.readUInt16LE(at + 10);
    const size = buf.readUInt32LE(at + 20);
    const nameLength = buf.readUInt16LE(at + 28);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLength);
    out.set(name, () => {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + size);
      if (method === 0) return data.toString('utf8');
      if (method !== 8) throw new Error(`compression ${method} is not supported`);
      return inflateRawSync(data, { maxOutputLength: PART_MAX_BYTES }).toString('utf8');
    });
    at += 46 + nameLength + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return out;
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s: string) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, hex, dec, name) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : (NAMED[name] ?? m)));
const tidy = (s: string) => s.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

function docxText(parts: Map<string, () => string>): string {
  const names = [...parts.keys()].filter((n) => /^word\/(?:document|header\d*|footer\d*|footnotes)\.xml$/.test(n)).sort((a, b) => Number(b.includes('document')) - Number(a.includes('document')));
  return names
    .map((n) =>
      decode(
        parts
          .get(n)!()
          .replace(/<w:del\b[\s\S]*?<\/w:del>/g, '') // tracked deletions are not in the document any more
          .replace(/<w:instrText[\s\S]*?<\/w:instrText>/g, '')
          .replace(/<\/w:tc>\s*(?=<w:tc\b)/g, ' | ')
          .replace(/<w:tab\b[^>]*>/g, ' ')
          .replace(/<\/w:p>|<w:br\b[^>]*>/g, '\n')
          .replace(/<[^>]+>/g, ''),
      ),
    )
    .join('\n');
}

function xlsxText(parts: Map<string, () => string>): string {
  const textOf = (xml: string) => decode([...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''));
  const shared = [...(parts.get('xl/sharedStrings.xml')?.() ?? '').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]!));
  const sheets = [...parts.keys()].filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  return sheets
    .map((n) =>
      [...parts.get(n)!().matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)]
        .map((row) =>
          [...row[1]!.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)]
            .map(([, attrs, body]) => (/t="inlineStr"/.test(attrs!) ? textOf(body!) : /t="s"/.test(attrs!) ? (shared[Number(body!.match(/<v>(\d+)<\/v>/)?.[1])] ?? '') : decode(body!.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? '')))
            .filter(Boolean)
            .join(' | '),
        )
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n\n');
}

export const isOffice = (filename: string): boolean => /\.(?:docx|xlsx)$/i.test(filename);

export function officeText(bytes: Uint8Array, filename: string): string {
  const parts = zipEntries(Buffer.from(bytes));
  return tidy(/\.xlsx$/i.test(filename) ? xlsxText(parts) : docxText(parts));
}
