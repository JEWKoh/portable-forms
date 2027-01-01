import { CoreError } from './errors.js';

const MAX_DEPTH = 32;

function badString(text: string): boolean {
  if (text.includes('\u0000')) return true;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) i++;
      else return true;
    } else if (c >= 0xdc00 && c <= 0xdfff) {
      return true;
    }
  }
  return false;
}

/**
 * The path of the first string or key that holds NUL or a lone surrogate, anywhere in the payload.
 * PostgreSQL refuses NUL in JSON, and broken characters cannot be stored as valid JSON text.
 * Checked before any store is called (D-16). A payload nested deeper than 32 levels counts as bad.
 */
export function findUncleanText(value: unknown, path = '', depth = 0): string | undefined {
  if (typeof value === 'string') return badString(value) ? path : undefined;
  if (typeof value !== 'object' || value === null) return undefined;
  if (depth > MAX_DEPTH) return path;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const found = findUncleanText(value[i], `${path}[${i}]`, depth + 1);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  for (const [key, inner] of Object.entries(value)) {
    const here = path === '' ? key : `${path}.${key}`;
    if (badString(key)) return here;
    const found = findUncleanText(inner, here, depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** Throws a CoreError with code E_BAD_REQUEST when the payload holds NUL or broken characters. */
export function assertCleanText(value: unknown): void {
  const path = findUncleanText(value);
  if (path !== undefined) {
    throw new CoreError('E_BAD_REQUEST', [{ path, rule: 'characters', message: 'The text holds characters that cannot be stored.' }]);
  }
}
