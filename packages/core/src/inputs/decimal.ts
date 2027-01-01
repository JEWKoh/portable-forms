/** Exact work on decimal texts such as -12.50, so no binary number rounds anything (D-45). */

const DECIMAL = /^-?[0-9]+(\.[0-9]+)?$/;

/** Digits, an optional minus and an optional fraction. No plus, no exponent, no spaces. */
export function isDecimalText(value: string): boolean {
  return DECIMAL.test(value);
}

/** The number of digits after the point. */
export function decimalPlaces(value: string): number {
  const at = value.indexOf('.');
  return at < 0 ? 0 : value.length - at - 1;
}

function isZero(value: string): boolean {
  return !/[1-9]/.test(value);
}

/** Below zero, 0 when equal, above zero. Both texts must pass isDecimalText. */
export function compareDecimal(a: string, b: string): number {
  const negA = a.startsWith('-') && !isZero(a);
  const negB = b.startsWith('-') && !isZero(b);
  if (negA !== negB) return negA ? -1 : 1;
  const [ai = '', af = ''] = a.replace('-', '').split('.');
  const [bi = '', bf = ''] = b.replace('-', '').split('.');
  const x = ai.replace(/^0+(?=[0-9])/, '');
  const y = bi.replace(/^0+(?=[0-9])/, '');
  const width = Math.max(af.length, bf.length);
  const fa = af.padEnd(width, '0');
  const fb = bf.padEnd(width, '0');
  let order = x.length - y.length;
  if (order === 0) order = x < y ? -1 : x > y ? 1 : 0;
  if (order === 0) order = fa < fb ? -1 : fa > fb ? 1 : 0;
  return negA ? -order : order;
}

function scaled(value: string, places: number): bigint {
  const negative = value.startsWith('-');
  const [whole = '0', fraction = ''] = value.replace('-', '').split('.');
  const n = BigInt(whole + fraction.padEnd(places, '0'));
  return negative ? -n : n;
}

function mostPlaces(values: readonly string[]): number {
  return Math.max(0, ...values.map(decimalPlaces));
}

function unscale(n: bigint, places: number): string {
  const digits = (n < 0n ? -n : n).toString().padStart(places + 1, '0');
  const text = places === 0 ? digits : `${digits.slice(0, -places)}.${digits.slice(-places)}`;
  const trimmed = places === 0 ? text : text.replace(/0+$/, '').replace(/\.$/, '');
  return n < 0n && /[1-9]/.test(trimmed) ? `-${trimmed}` : trimmed;
}

/** Is `value` the smallest plus a whole number of steps? Exact, with no binary rounding. The step must be above 0. */
export function isOnStep(value: string, min: string, step: string): boolean {
  const places = mostPlaces([value, min, step]);
  const by = scaled(step, places);
  return by > 0n && (scaled(value, places) - scaled(min, places)) % by === 0n;
}

/** The mean of decimal texts, exact, rounded half away from zero to two places more than the most places of the values. */
export function meanOfDecimals(values: readonly string[]): string {
  if (values.length === 0) return '';
  const places = mostPlaces(values);
  const sum = values.reduce((total, v) => total + scaled(v, places), 0n);
  const count = BigInt(values.length);
  const up = sum * 100n;
  const half = count / 2n;
  const rounded = (up < 0n ? up - half : up + half) / count;
  return unscale(rounded, places + 2);
}
