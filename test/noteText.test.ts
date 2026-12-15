// Reading a request: its text, its attachments, and a list of everything that could not be read.
import { deflateRawSync } from 'node:zlib';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ issue: null as any, files: {} as Record<string, any> }));
vi.mock('../src/jira/client', () => ({
  enc: encodeURIComponent,
  jira: async (_m: string, path: string) => {
    const id = path.match(/attachment\/content\/(\w+)/)?.[1];
    if (!id) return st.issue;
    if (!(id in st.files)) throw new Error('404');
    return st.files[id];
  },
}));
vi.mock('../src/jira/holds', () => ({ adfToText: (d: any) => d ?? '' }));
vi.mock('../src/pipeline/pdf', () => ({ PDF_MAX_BYTES: 5_000_000, PDF_MAX_PAGES: 30, pdfBytes: async (id: string) => st.files[id], pdfText: async (b: any) => b }));

const { noteFromIssue, NOTE_MAX_CHARS } = await import('../src/pipeline/noteText');
const { officeText } = await import('../src/pipeline/office');

/** A minimal ZIP: local entries, then the central directory. */
function zip(files: Record<string, string>): Uint8Array {
  const parts: Buffer[] = [];
  const dir: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text);
    const data = deflateRawSync(raw);
    const n = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(8, 10);
    c.writeUInt32LE(data.length, 20);
    c.writeUInt32LE(raw.length, 24);
    c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE(at, 42);
    parts.push(local, n, data);
    dir.push(c, n);
    at += 30 + n.length + data.length;
  }
  const central = Buffer.concat(dir);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, central, end]));
}

const docx = zip({ 'word/document.xml': '<w:document><w:body><w:p><w:r><w:t>Roasted peanuts replace</w:t></w:r><w:r><w:t xml:space="preserve"> soy nuts &amp; salt.</w:t></w:r></w:p></w:body></w:document>' });
const xlsx = zip({
  'xl/sharedStrings.xml': '<sst><si><t>Item</t></si><si><t>Milk powder</t></si></sst>',
  'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row><c t="s"><v>0</v></c><c t="s"><v>1</v></c></row></sheetData></worksheet>',
});
const file = (id: string, filename: string, mimeType: string, size = 50_000) => ({ id, filename, mimeType, size });

beforeEach(() => {
  st.files = {};
  st.issue = { fields: { summary: 'Change notice', description: 'See the attachment.', attachment: [] } };
});

describe('Word and Excel files', () => {
  it('gives the words of a document and the cells of a sheet', () => {
    expect(officeText(docx, 'spec.docx')).toMatch(/Roasted peanuts replace soy nuts & salt\./);
    expect(officeText(xlsx, 'spec.xlsx')).toMatch(/Item[\s\S]*Milk powder/);
  });
  it('a file that is not what its name says gives no words instead of failing the request', async () => {
    st.files.a1 = new Uint8Array([1, 2, 3]);
    st.issue.fields.attachment = [file('a1', 'spec.docx', 'application/octet-stream')];
    const r = await noteFromIssue('SUP-1');
    expect(r.unread).toHaveLength(1);
    expect(r.unread[0]).toContain('spec.docx');
  });
});

describe('a request with attachments', () => {
  it('reads documents and lists scans, photos and other files as not read', async () => {
    Object.assign(st.files, { a1: docx, a2: { text: ' ', pages: 1 }, a3: { text: 'Page one', pages: 60, truncated: true } });
    st.issue.fields.attachment = [file('a1', 'spec.docx', 'application/octet-stream'), file('a2', 'scan.pdf', 'application/pdf'), file('a3', 'long.pdf', 'application/pdf'), file('a4', 'label-photo.jpg', 'image/jpeg', 900_000), file('a5', 'art.ai', 'application/postscript'), file('a6', 'gone.txt', 'text/plain')];
    const r = await noteFromIssue('SUP-1');
    expect(r.text).toContain('Roasted peanuts replace');
    expect(r.text).toContain('Page one');
    expect(r.unread.map((u) => u.split(':')[0])).toEqual(['scan.pdf', 'long.pdf', 'label-photo.jpg', 'art.ai', 'gone.txt']);
  });
  it('leaves out signature logos and calendar files', async () => {
    st.issue.fields.attachment = [file('b1', 'image001.png', 'image/png', 8_000), file('b2', 'invite.ics', 'text/calendar')];
    expect((await noteFromIssue('SUP-1')).unread).toEqual([]);
  });
  it('says when a note was cut', async () => {
    st.issue.fields.description = 'x'.repeat(NOTE_MAX_CHARS + 10);
    const r = await noteFromIssue('SUP-1');
    expect(r.text).toHaveLength(NOTE_MAX_CHARS);
    expect(r.unread[0]).toMatch(/only the first 50,000/);
  });
});
