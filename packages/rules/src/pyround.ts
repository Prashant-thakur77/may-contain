/**
 * Python's round(x, ndigits) for finite doubles: rounds the exact binary value half-to-even,
 * then returns the double nearest to the decimal result. Number.prototype.toFixed rounds
 * exact ties up, so it is not used.
 */
export function pyRound(x: number, ndigits: number): number {
  if (!Number.isFinite(x) || x === 0) return x;
  const negative = x < 0;
  const [mantissa, exponent] = decompose(Math.abs(x));
  // |x| = mantissa * 2^exponent, exactly.
  let num: bigint;
  let den: bigint;
  if (exponent >= 0) {
    num = mantissa << BigInt(exponent);
    den = 1n;
  } else {
    num = mantissa;
    den = 1n << BigInt(-exponent);
  }
  // scaled = |x| * 10^ndigits as num/den
  if (ndigits >= 0) num *= 10n ** BigInt(ndigits);
  else den *= 10n ** BigInt(-ndigits);
  let q = num / den;
  const r = num - q * den;
  const twice = 2n * r;
  if (twice > den || (twice === den && q % 2n === 1n)) q += 1n;
  const out = ndigits >= 0 ? Number(`${q}e-${ndigits}`) : Number(`${q}e${-ndigits}`);
  return negative ? -out : out;
}

function decompose(x: number): [bigint, number] {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  const hi = view.getUint32(0);
  const lo = view.getUint32(4);
  const biased = (hi >>> 20) & 0x7ff;
  const frac = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  if (biased === 0) return [frac, -1074];
  return [frac | (1n << 52n), biased - 1075];
}
