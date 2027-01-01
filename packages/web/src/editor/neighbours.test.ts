import { describe, expect, it } from 'vitest';
import { moveItem, orderedItemIds, possiblePlaces } from '@portable-forms/core';
import { buildForm, middle, sectioned } from '../testing/fixtures';
import { neighboursOf } from './neighbours';

describe('up and down follow the possible places (F-MOV-05)', () => {
  it('T-MOV-005: the neighbours are places that the core lists, and the move gives the form the core gives', () => {
    const { form } = middle();
    const all = neighboursOf(form);
    for (const id of orderedItemIds(form)) {
      const listed = possiblePlaces(form, id).map((p) => `${p.containerId}:${p.index}`);
      for (const place of [all.get(id)?.up, all.get(id)?.down]) {
        if (!place) continue;
        expect(listed).toContain(`${place.containerId}:${place.index}`);
        expect(moveItem(form, id, place).ok).toBe(true);
      }
    }
  });

  it('T-MOV-005: Down from the end of a section goes to the top container, Up from the start of the next question goes back into the section', () => {
    const { form, ids } = middle();
    const c = ids['C'] ?? '';
    const d = ids['D'] ?? '';
    expect(neighboursOf(form).get(c)?.down).toEqual({ containerId: form.root, index: 2 });
    expect(neighboursOf(form).get(d)?.up).toEqual({ containerId: Object.keys(form.items).find((k) => form.items[k]?.kind === 'container' && k !== form.root), index: 2 });
  });

  it('T-MOV-005: the first place has no Up and the last place has no Down, and a single question has neither', () => {
    const { form, ids } = buildForm('Lunch order', [{ label: 'A' }, { label: 'B' }]);
    const all = neighboursOf(form);
    expect(all.get(ids['A'] ?? '')?.up).toBeUndefined();
    expect(all.get(ids['A'] ?? '')?.down).toEqual({ containerId: form.root, index: 1 });
    expect(all.get(ids['B'] ?? '')?.down).toBeUndefined();
    const one = buildForm('One', [{ label: 'A' }]);
    expect(neighboursOf(one.form).get(one.ids['A'] ?? '')).toEqual({});
  });

  it('T-MOV-005: a section moves among the items of the top container only', () => {
    const built = buildForm('Event feedback', ['A', 'B', 'C'].map((label) => ({ label })));
    const form = sectioned(built, [{ title: 'Extras', labels: ['B'], after: 'A' }]);
    const section = Object.keys(form.items).find((k) => form.items[k]?.kind === 'container' && k !== form.root) ?? '';
    const n = neighboursOf(form).get(section);
    expect(n?.up).toEqual({ containerId: form.root, index: 0 });
    expect(n?.down).toEqual({ containerId: form.root, index: 2 });
  });

  it('T-MOV-005: an empty section can be entered from above, and left from inside', () => {
    const built = buildForm('Event feedback', ['A', 'B'].map((label) => ({ label })));
    const form = sectioned(built, [{ title: 'Empty', labels: [], after: 'A' }]);
    const section = Object.keys(form.items).find((k) => form.items[k]?.kind === 'container' && k !== form.root) ?? '';
    expect(neighboursOf(form).get(built.ids['B'] ?? '')?.up).toEqual({ containerId: section, index: 0 });
    expect(neighboursOf(form).get(built.ids['A'] ?? '')?.down).toEqual({ containerId: section, index: 0 });
  });
});
