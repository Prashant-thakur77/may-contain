import { describe, expect, it } from 'vitest';
import { PRODUCTS } from '@shared/catalog';
import { ean13CheckDigit, ean13Modules, ean13Svg, gtinCheckDigit, isValidGtin, normalizeGtin } from '../gtin';

describe('EAN-13 check digit', () => {
  it('matches known codes', () => {
    expect(ean13CheckDigit('400638133393')).toBe(1); // 4006381333931
    expect(ean13CheckDigit('978030640615')).toBe(7); // ISBN 978-0-306-40615-7
    expect(ean13CheckDigit('200401100011')).toBe(8); // Harvest Crunch Cookies
  });

  it('every Hartwell demo GTIN is valid', () => {
    for (const p of PRODUCTS) expect(isValidGtin(p.gtin), p.gtin).toBe(true);
  });

  it('rejects a wrong check digit and bad lengths', () => {
    expect(isValidGtin('2004011000119')).toBe(false);
    expect(isValidGtin('12345')).toBe(false);
    expect(() => ean13CheckDigit('123')).toThrow();
  });

  it('works for UPC-A and GTIN-14 bodies', () => {
    expect(gtinCheckDigit('03600029145')).toBe(2); // UPC-A 036000291452
  });
});

describe('normalizeGtin', () => {
  it('UPC-A gains a leading zero', () => {
    expect(normalizeGtin('036000291452')).toBe('0036000291452');
  });
  it('EAN-13 stays as is (spaces and dashes ignored)', () => {
    expect(normalizeGtin('2004011000118')).toBe('2004011000118');
    expect(normalizeGtin('2 004011 000118')).toBe('2004011000118');
  });
  it('GTIN-14 with a leading zero drops it', () => {
    expect(normalizeGtin('02004011000118')).toBe('2004011000118');
  });
  it('rejects invalid codes', () => {
    expect(normalizeGtin('2004011000117')).toBeNull();
    expect(normalizeGtin('abc')).toBeNull();
    expect(normalizeGtin('12345670')).toBeNull(); // EAN-8 is not a Hartwell format
  });
});

describe('EAN-13 encoder', () => {
  it('produces 95 modules with guards', () => {
    const m = ean13Modules('2004011000118');
    expect(m).toHaveLength(95);
    expect(m.slice(0, 3)).toBe('101');
    expect(m.slice(45, 50)).toBe('01010');
    expect(m.slice(92)).toBe('101');
  });
  it('encodes a known symbol', () => {
    // 4006381333931: first digit 4 → parity LGLLGG
    const m = ean13Modules('4006381333931');
    expect(m.slice(3, 10)).toBe('0001101'); // 0 in L
    expect(m.slice(10, 17)).toBe('0100111'); // 0 in G
    expect(m.slice(50, 57)).toBe('1000010'); // 3 in R
  });
  it('renders SVG and refuses invalid codes', () => {
    expect(ean13Svg('2004011000118')).toContain('<svg');
    expect(() => ean13Modules('2004011000117')).toThrow();
  });
});
