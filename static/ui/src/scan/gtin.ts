// GTIN helpers and an EAN-13 bar encoder. No imports, so the Node card script can load this file too.

/** GS1 mod-10 check digit for the digits that come before it (any GTIN length). */
export function gtinCheckDigit(body: string): number {
  if (!/^\d+$/.test(body)) throw new Error('digits only');
  let sum = 0;
  // weights alternate 3,1,3,... starting from the rightmost body digit
  for (let i = 0; i < body.length; i += 1) {
    const d = body.charCodeAt(body.length - 1 - i) - 48;
    sum += d * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10;
}

/** EAN-13 check digit for the first 12 digits. */
export function ean13CheckDigit(first12: string): number {
  if (!/^\d{12}$/.test(first12)) throw new Error('need 12 digits');
  return gtinCheckDigit(first12);
}

export function isValidGtin(code: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  return gtinCheckDigit(code.slice(0, -1)) === Number(code[code.length - 1]);
}

/**
 * Normalise a scanned code to a 13-digit GTIN: UPC-A (12) gains a leading 0, GTIN-14 with a
 * leading 0 drops it. Returns null when the code is not a valid EAN-13/UPC-A/GTIN-14.
 */
export function normalizeGtin(raw: string): string | null {
  const code = raw.replace(/[\s-]/g, '');
  if (!/^\d+$/.test(code) || !isValidGtin(code)) return null;
  if (code.length === 12) return '0' + code;
  if (code.length === 13) return code;
  if (code.length === 14) return code.startsWith('0') ? code.slice(1) : null;
  return null; // EAN-8 is not used for Hartwell products
}

// EAN-13 patterns: L (odd), G (even) and R codes per digit, and the parity of the left half per first digit.
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

/** The 95 modules of an EAN-13 symbol ('1' = bar), guards included. */
export function ean13Modules(code: string): string {
  if (!/^\d{13}$/.test(code) || !isValidGtin(code)) throw new Error(`not a valid EAN-13: ${code}`);
  const d = code.split('').map(Number);
  const parity = PARITY[d[0]!]!;
  let s = '101';
  for (let i = 1; i <= 6; i += 1) s += (parity[i - 1] === 'L' ? L : G)[d[i]!]!;
  s += '01010';
  for (let i = 7; i <= 12; i += 1) s += R[d[i]!]!;
  s += '101';
  return s;
}

/**
 * An EAN-13 symbol as SVG (quiet zones and human-readable digits included).
 * `module` is the narrow bar width in user units.
 */
export function ean13Svg(code: string, opts: { module?: number; height?: number; font?: string } = {}): string {
  const m = opts.module ?? 3;
  const h = opts.height ?? 70 * m;
  const font = opts.font ?? 'Arial, Helvetica, sans-serif';
  const bits = ean13Modules(code);
  const quietL = 11;
  const quietR = 7;
  const width = (quietL + 95 + quietR) * m;
  const textH = 9 * m;
  const guard = new Set([0, 1, 2, 45, 46, 47, 48, 49, 92, 93, 94]);
  let rects = '';
  let i = 0;
  while (i < bits.length) {
    if (bits[i] !== '1') {
      i += 1;
      continue;
    }
    let j = i;
    while (j < bits.length && bits[j] === '1') j += 1;
    const long = guard.has(i);
    const bh = long ? h + textH / 2 : h;
    rects += `<rect x="${(quietL + i) * m}" y="0" width="${(j - i) * m}" height="${bh}"/>`;
    i = j;
  }
  const ty = h + textH * 0.95;
  const fs = textH * 1.05;
  const left = code.slice(1, 7);
  const right = code.slice(7);
  const text =
    `<text x="${(quietL - 2) * m}" y="${ty}" font-size="${fs}" text-anchor="end">${code[0]}</text>` +
    `<text x="${(quietL + 3 + 21) * m}" y="${ty}" font-size="${fs}" text-anchor="middle" letter-spacing="${m * 1.6}">${left}</text>` +
    `<text x="${(quietL + 50 + 21) * m}" y="${ty}" font-size="${fs}" text-anchor="middle" letter-spacing="${m * 1.6}">${right}</text>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${h + textH * 1.2}" width="${width}" height="${h + textH * 1.2}" role="img" aria-label="EAN-13 barcode ${code}">` +
    `<rect width="100%" height="100%" fill="#fff"/><g fill="#000">${rects}</g>` +
    `<g fill="#000" font-family="${font}">${text}</g></svg>`
  );
}
