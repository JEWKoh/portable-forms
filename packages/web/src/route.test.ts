import { describe, expect, it } from 'vitest';
import { hrefFor, parseRoute } from './route';

describe('hash routes', () => {
  it('T-STO-002: the four screens have a hash route each, so a static site needs no server rules', () => {
    expect(parseRoute('')).toEqual({ name: 'list' });
    expect(parseRoute('#/')).toEqual({ name: 'list' });
    expect(parseRoute('#/forms/form-000001')).toEqual({ name: 'editor', id: 'form-000001' });
    expect(parseRoute('#/forms/form-000001/answers')).toEqual({ name: 'answers', id: 'form-000001' });
    expect(parseRoute('#/f/form-000001')).toEqual({ name: 'fill', id: 'form-000001' });
  });

  it('T-STO-002: a route that is not one of them is "unknown", and an id with odd characters is not taken', () => {
    expect(parseRoute('#/nothing')).toEqual({ name: 'unknown' });
    expect(parseRoute('#/forms/a/b/c')).toEqual({ name: 'unknown' });
    expect(parseRoute('#/forms/<script>')).toEqual({ name: 'unknown' });
    expect(parseRoute('#/f/')).toEqual({ name: 'unknown' });
  });

  it('T-STO-002: a route and its address agree', () => {
    for (const route of [{ name: 'list' }, { name: 'editor', id: 'form-000001' }, { name: 'answers', id: 'form-000001' }, { name: 'fill', id: 'form-000001' }] as const) {
      expect(parseRoute(hrefFor(route))).toEqual(route);
    }
  });
});
