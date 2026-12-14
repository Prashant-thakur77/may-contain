// Stage 2 for PDF attachments: read the PDF's own text layer (no OCR). Scanned PDFs with no text
// layer return an empty string, and the change panel asks the coordinator to paste the text.
import api, { assumeTrustedRoute } from '@forge/api';
import { getDocument } from 'unpdf/pdfjs';

export const PDF_MAX_BYTES = 5 * 1024 * 1024;
export const PDF_MAX_PAGES = 20;

export async function pdfBytes(attachmentId: string): Promise<Uint8Array> {
  const res = await api.asApp().requestJira(assumeTrustedRoute(`/rest/api/3/attachment/content/${encodeURIComponent(attachmentId)}`), { headers: { Accept: '*/*' } } as any);
  if (!res.ok) throw new Error(`attachment ${attachmentId}: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

/** Text of the first PDF_MAX_PAGES pages, pages separated by blank lines. */
export async function pdfText(bytes: Uint8Array): Promise<{ text: string; pages: number; truncated: boolean }> {
  const doc = await getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true, disableFontFace: true } as any).promise;
  try {
    const n = Math.min(doc.numPages, PDF_MAX_PAGES);
    const pages: string[] = [];
    for (let i = 1; i <= n; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let line = '';
      for (const item of content.items as any[]) {
        line += item.str ?? '';
        if (item.hasEOL) line += '\n';
        else if (item.str) line += ' ';
      }
      pages.push(line.replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim());
    }
    return { text: pages.filter(Boolean).join('\n\n'), pages: doc.numPages, truncated: doc.numPages > PDF_MAX_PAGES };
  } finally {
    await (doc as any).destroy?.();
  }
}
