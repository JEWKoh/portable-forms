import { describe, expect, it } from 'vitest';
import { name } from './index';

describe('core package', () => {
  it('the package is present', () => {
    expect(name).toBe('@portable-forms/core');
  });
});
