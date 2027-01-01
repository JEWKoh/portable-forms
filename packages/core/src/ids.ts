/**
 * The id pattern of openapi.yaml (schema Id). An id never starts with two underscores, so it cannot be `__proto__`
 * or another name that an object treats in a special way when it is used as a key.
 */
export const ID_PATTERN = /^(?!__)[A-Za-z0-9_-]{8,64}$/;

interface CryptoLike {
  randomUUID?: () => string;
  getRandomValues?: (array: Uint8Array) => Uint8Array;
}

/**
 * A new random id for a form, question, option or answer. The client makes ids (D-07).
 * Uses crypto.randomUUID, or getRandomValues where a browser lacks it. Never Math.random.
 */
export function newId(): string {
  const c = (globalThis as { crypto?: CryptoLike }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  if (c?.getRandomValues) {
    const b = c.getRandomValues(new Uint8Array(16));
    b[6] = ((b[6] ?? 0) & 0x0f) | 0x40;
    b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  throw new Error('No secure random source is available.');
}
