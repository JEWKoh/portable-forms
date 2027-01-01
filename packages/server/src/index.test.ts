import { describe, expect, it } from 'vitest';
import { name } from './index';

describe('server package', () => {
  it('the package is present', () => {
    expect(name).toBe('@portable-forms/server');
  });
});
