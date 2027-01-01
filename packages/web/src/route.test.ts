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

  it('T-HIS-004: the history list, one entry of it and the import screen have a hash route each', () => {
    expect(parseRoute('#/forms/form-000001/history')).toEqual({ name: 'history', id: 'form-000001' });
    expect(parseRoute('#/forms/form-000001/history/entry-00000001')).toEqual({ name: 'historyEntry', id: 'form-000001', entryId: 'entry-00000001' });
    expect(parseRoute('#/import')).toEqual({ name: 'import' });
    for (const route of [{ name: 'history', id: 'form-000001' }, { name: 'historyEntry', id: 'form-000001', entryId: 'entry-00000001' }, { name: 'import' }] as const) {
      expect(parseRoute(hrefFor(route))).toEqual(route);
    }
  });

  it('T-HIS-004: an odd entry id, a fourth part and an import with a tail are not routes', () => {
    expect(parseRoute('#/forms/form-000001/history/<b>')).toEqual({ name: 'unknown' });
    expect(parseRoute('#/forms/form-000001/history/entry-00000001/x')).toEqual({ name: 'unknown' });
    expect(parseRoute('#/forms/form-000001/nothing')).toEqual({ name: 'unknown' });
    expect(parseRoute('#/import/x')).toEqual({ name: 'unknown' });
  });
});
