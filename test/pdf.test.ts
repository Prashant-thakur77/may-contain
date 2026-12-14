import { describe, it, expect, vi } from 'vitest';
vi.mock('@forge/api', () => ({ default: {}, assumeTrustedRoute: (s: string) => s }));
const { pdfText } = await import('../src/pipeline/pdf');
import { tinyPdf } from '../src/dev/tinyPdf';

describe('PDF text layer', () => {
  it('reads the text of a supplier spec PDF', async () => {
    const r = await pdfText(tinyPdf('Item CAL-441: replacing roasted soy nuts with roasted peanuts'));
    expect(r.pages).toBe(1);
    expect(r.truncated).toBe(false);
    expect(r.text).toContain('replacing roasted soy nuts with roasted peanuts');
  });
});
