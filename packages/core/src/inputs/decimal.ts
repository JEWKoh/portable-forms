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
