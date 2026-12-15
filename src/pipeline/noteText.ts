// Stage 2: the words of a supplier request, from its description and attachments. What could not be read is
// listed, never skipped: a change with unread parts cannot pass until a person has dealt with them.
import { cleanText } from '@may-contain/rules';
import { jira, enc } from '../jira/client';
import { adfToText } from '../jira/holds';
import { pdfText, pdfBytes, PDF_MAX_BYTES, PDF_MAX_PAGES } from './pdf';
import { isOffice, officeText, OFFICE_MAX_BYTES } from './office';

export const NOTE_MAX_CHARS = 50_000;
/** Text a person pasted in the change panel is kept after this line when the request is read again. */
export const PASTED = '\n\n--- Added by hand ---\n';

export interface NoteText {
  text: string;
  unread: string[]; // "spec.png: an image, which May Contain does not read"
}

// What mail programs attach by themselves: signature logos, calendar files, signatures.
const isDecoration = (a: { filename?: string; mimeType?: string; size?: number }) =>
  /\.(?:ics|vcf|p7s|asc|sig)$/i.test(a.filename ?? '') || (/^image\//.test(a.mimeType ?? '') && ((a.size ?? 0) < 20_000 || /^(?:image|outlook-)[\w-]*\.(?:png|jpe?g|gif)$/i.test(a.filename ?? '')));

async function attachmentText(a: any): Promise<{ text: string; unread?: string }> {
  const name = String(a.filename ?? 'attachment');
  if (/^text\//.test(a.mimeType ?? '') || /\.(?:txt|csv)$/i.test(name)) {
    if (a.size >= 200_000) return { text: '', unread: `${name}: over 200 KB` };
    return { text: String(await jira('GET', `/rest/api/3/attachment/content/${enc(a.id)}`)).replace(/<(?:style|script)\b[\s\S]*?<\/(?:style|script)>|<[a-z/][^>]*>/gi, /html/.test(a.mimeType ?? '') ? ' ' : '$&') };
  }
  if (a.mimeType === 'application/pdf' || /\.pdf$/i.test(name)) {
    if (a.size > PDF_MAX_BYTES) return { text: '', unread: `${name}: a PDF over 5 MB` };
    const pdf = await pdfText(await pdfBytes(a.id));
    if (!pdf.text.trim()) return { text: '', unread: `${name}: a PDF with no text in it (a scan?)` };
    return { text: pdf.text, unread: pdf.truncated ? `${name}: only the first ${PDF_MAX_PAGES} of ${pdf.pages} pages were read` : undefined };
  }
  if (isOffice(name)) {
    if (a.size > OFFICE_MAX_BYTES) return { text: '', unread: `${name}: over 5 MB` };
    const text = officeText(await pdfBytes(a.id), name);
    return text ? { text } : { text: '', unread: `${name}: no text found in it` };
  }
  return { text: '', unread: `${name}: ${/^image\//.test(a.mimeType ?? '') ? 'an image' : 'a file type'} May Contain does not read` };
}

export async function noteFromIssue(issueKey: string): Promise<NoteText> {
  const issue = await jira('GET', `/rest/api/3/issue/${enc(issueKey)}?fields=summary,description,attachment`);
  const parts = [issue.fields?.summary ?? '', adfToText(issue.fields?.description)];
  const unread: string[] = [];
  for (const a of issue.fields?.attachment ?? []) {
    if (isDecoration(a)) continue;
    try {
      const r = await attachmentText(a);
      if (r.text.trim()) parts.push(`--- ${a.filename} ---\n${r.text.trim()}`);
      if (r.unread) unread.push(r.unread);
    } catch (e) {
      console.warn('attachment not read', issueKey, a.id, String(e).slice(0, 200));
      unread.push(`${a.filename}: could not be opened`);
    }
  }
  const text = cleanText(parts.filter(Boolean).join('\n').trim());
  return limitNote({ text, unread });
}

export function limitNote(n: NoteText): NoteText {
  if (n.text.length <= NOTE_MAX_CHARS) return n;
  return { text: n.text.slice(0, NOTE_MAX_CHARS), unread: [...n.unread, `the note is ${n.text.length.toLocaleString('en')} characters long; only the first ${NOTE_MAX_CHARS.toLocaleString('en')} were read`] };
}
