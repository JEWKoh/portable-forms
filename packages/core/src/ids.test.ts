import { describe, expect, it } from 'vitest';
import { ID_PATTERN, newId } from './ids.js';

const g = globalThis as unknown as { crypto: { getRandomValues: (a: Uint8Array) => Uint8Array } | undefined };

describe('client-made ids', () => {
  it('newId gives ids that match the id pattern of openapi.yaml and differ each time', () => {
    const ids = new Set(Array.from({ length: 200 }, () => newId()));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(ID_PATTERN);
  });

  it('newId works without crypto.randomUUID, using getRandomValues', () => {
    const real = g.crypto as NonNullable<typeof g.crypto>;
    Object.defineProperty(globalThis, 'crypto', { value: { getRandomValues: real.getRandomValues.bind(real) }, configurable: true });
    try {
      expect(newId()).toMatch(ID_PATTERN);
    } finally {
      Object.defineProperty(globalThis, 'crypto', { value: real, configurable: true });
    }
  });

  it('newId refuses to run without any secure random source', () => {
    const real = g.crypto as NonNullable<typeof g.crypto>;
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
    try {
      expect(() => newId()).toThrow();
    } finally {
      Object.defineProperty(globalThis, 'crypto', { value: real, configurable: true });
    }
  });
});
