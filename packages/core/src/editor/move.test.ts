import { describe, expect, it } from 'vitest';
import { findParent } from '../format/access.js';
import type { Container, Form } from '../format/types.js';
import { emptyForm, question, ROOT_ID, withQuestions, withSection } from '../testing/fixtures.js';
import { randomForm } from '../testing/generate.js';
import { moveQuestion } from './commands.js';
import { moveItem, possiblePlaces, type Place } from './move.js';

const list = (form: Form, id: string): string[] => (form.items[id] as Container).children;

function must<T>(r: { ok: true; value: T } | { ok: false; code: string }): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}`);
  return r.value;
}

/** Root: q1, S1 [q2, q3], q4, S2 [q5], q6. */
function sectioned(): Form {
  let form = withQuestions(emptyForm(), question('q-000001'));
  form = withSection(form, 'sect-000001', 'One', question('q-000002'), question('q-000003'));
  form = withQuestions(form, question('q-000004'));
  form = withSection(form, 'sect-000002', 'Two', question('q-000005'));
  return withQuestions(form, question('q-000006'));
}

describe('moveItem', () => {
  it('T-MOV-001: the index counts after the item is taken out, inside one list too', () => {
    const form = withQuestions(emptyForm(), question('q-000001'), question('q-000002'), question('q-000003'));
    expect(list(must(moveItem(form, 'q-000001', { containerId: ROOT_ID, index: 2 })), ROOT_ID)).toEqual(['q-000002', 'q-000003', 'q-000001']);
    expect(list(must(moveItem(form, 'q-000001', { containerId: ROOT_ID, index: 1 })), ROOT_ID)).toEqual(['q-000002', 'q-000001', 'q-000003']);
    expect(list(must(moveItem(form, 'q-000003', { containerId: ROOT_ID, index: 0 })), ROOT_ID)).toEqual(['q-000003', 'q-000001', 'q-000002']);
  });

  it('T-MOV-001: a question goes from the top container into a section and back', () => {
    const into = must(moveItem(sectioned(), 'q-000001', { containerId: 'sect-000001', index: 1 }));
    expect(list(into, 'sect-000001')).toEqual(['q-000002', 'q-000001', 'q-000003']);
    expect(list(into, ROOT_ID)).toEqual(['sect-000001', 'q-000004', 'sect-000002', 'q-000006']);
    const back = must(moveItem(into, 'q-000001', { containerId: ROOT_ID, index: 0 }));
    expect(list(back, ROOT_ID)).toEqual(['q-000001', 'sect-000001', 'q-000004', 'sect-000002', 'q-000006']);
  });

  it('T-MOV-001: a question goes from one section to another', () => {
    const moved = must(moveItem(sectioned(), 'q-000002', { containerId: 'sect-000002', index: 0 }));
    expect(list(moved, 'sect-000001')).toEqual(['q-000003']);
    expect(list(moved, 'sect-000002')).toEqual(['q-000002', 'q-000005']);
  });

  it('T-MOV-001: only the old and the new parent change, every other item is the same object', () => {
    const before = sectioned();
    const after = must(moveItem(before, 'q-000002', { containerId: 'sect-000002', index: 1 }));
    for (const [id, item] of Object.entries(before.items)) {
      const changed = id === 'sect-000001' || id === 'sect-000002';
      expect(after.items[id] === item, id).toBe(!changed);
    }
  });

  it('T-MOV-001: a move inside one list changes one container only', () => {
    const before = sectioned();
    const after = must(moveItem(before, 'q-000002', { containerId: 'sect-000001', index: 1 }));
    expect(Object.keys(after.items).filter((id) => after.items[id] !== before.items[id])).toEqual(['sect-000001']);
  });

  it('T-MOV-001: a move that leaves the item where it is returns the same form', () => {
    const form = sectioned();
    expect(must(moveItem(form, 'q-000002', { containerId: 'sect-000001', index: 0 }))).toBe(form);
    expect(must(moveItem(form, 'sect-000001', { containerId: ROOT_ID, index: 1 }))).toBe(form);
  });

  it('T-MOV-001: a section goes to another place of the top container, with its questions', () => {
    const moved = must(moveItem(sectioned(), 'sect-000002', { containerId: ROOT_ID, index: 0 }));
    expect(list(moved, ROOT_ID)).toEqual(['sect-000002', 'q-000001', 'sect-000001', 'q-000004', 'q-000006']);
    expect(list(moved, 'sect-000002')).toEqual(['q-000005']);
  });

  it('T-MOV-001: a section cannot go into a section or into itself', () => {
    expect(moveItem(sectioned(), 'sect-000001', { containerId: 'sect-000002', index: 0 })).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    expect(moveItem(sectioned(), 'sect-000001', { containerId: 'sect-000001', index: 0 })).toMatchObject({ ok: false, code: 'E_VALIDATION' });
  });

  it('T-MOV-001: the top container does not move, a question is no place, unknown ids are not found', () => {
    expect(moveItem(sectioned(), ROOT_ID, { containerId: 'sect-000001', index: 0 })).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    expect(moveItem(sectioned(), 'q-000001', { containerId: 'q-000004', index: 0 })).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    expect(moveItem(sectioned(), 'nope-000001', { containerId: ROOT_ID, index: 0 })).toMatchObject({ ok: false, code: 'E_NOT_FOUND' });
    expect(moveItem(sectioned(), 'q-000001', { containerId: 'nope-000001', index: 0 })).toMatchObject({ ok: false, code: 'E_NOT_FOUND' });
  });

  it('T-MOV-001: an index outside the list is refused', () => {
    const form = sectioned();
    for (const index of [-1, 1.5, Number.NaN, 5]) {
      expect(moveItem(form, 'q-000001', { containerId: ROOT_ID, index }), String(index)).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    }
    expect(moveItem(form, 'q-000001', { containerId: ROOT_ID, index: 4 }).ok).toBe(true);
    expect(moveItem(form, 'q-000002', { containerId: 'sect-000001', index: 2 })).toMatchObject({ ok: false });
  });

  it('T-MOV-006: a question may move below the question its condition reads, and the form is still returned', () => {
    let form = withQuestions(emptyForm(), question('q-000001'), question('q-000002', { condition: { questionId: 'q-000001', op: 'given' } }));
    form = must(moveItem(form, 'q-000001', { containerId: ROOT_ID, index: 1 }));
    expect(list(form, ROOT_ID)).toEqual(['q-000002', 'q-000001']);
  });

  it('T-MOV-001: the revision and the frozen names stay', () => {
    const form = { ...sectioned(), revision: 7, frozenNames: { 'q-000001': { dataName: 'kept' } } };
    const moved = must(moveItem(form, 'q-000001', { containerId: 'sect-000001', index: 0 }));
    expect(moved.revision).toBe(7);
    expect(moved.frozenNames).toBe(form.frozenNames);
  });
});

describe('moveQuestion keeps working as a move inside one list', () => {
  it('T-MOV-001: it moves to an index of its own list, also inside a section', () => {
    const moved = must(moveQuestion(sectioned(), 'q-000002', 1));
    expect(list(moved, 'sect-000001')).toEqual(['q-000003', 'q-000002']);
  });

  it('T-MOV-001: it refuses a section and an index outside the list', () => {
    expect(moveQuestion(sectioned(), 'sect-000001', 0)).toMatchObject({ ok: false, code: 'E_NOT_FOUND' });
    expect(moveQuestion(sectioned(), 'q-000002', 2)).toMatchObject({ ok: false, code: 'E_VALIDATION' });
  });
});

function key(place: Place): string {
  return `${place.containerId}@${place.index}`;
}

/** Every place that could be asked for, also those outside the lists. */
function candidates(form: Form): Place[] {
  const out: Place[] = [];
  for (const item of Object.values(form.items)) {
    if (item.kind !== 'container') continue;
    for (let index = -1; index <= item.children.length + 1; index++) out.push({ containerId: item.id, index });
  }
  return out;
}

function accepted(form: Form, id: string): string[] {
  return candidates(form)
    .filter((place) => {
      const result = moveItem(form, id, place);
      return result.ok && result.value !== form;
    })
    .map(key);
}

describe('possiblePlaces', () => {
  const forms: [string, Form][] = [
    ['sections', sectioned()],
    ['one list', withQuestions(emptyForm(), question('q-000001'), question('q-000002'), question('q-000003'))],
    ['an empty section', withSection(withQuestions(emptyForm(), question('q-000001')), 'sect-000001', 'Empty')],
    ['one question only', withQuestions(emptyForm(), question('q-000001'))],
  ];

  it.each(forms)('T-MOV-002: on %s the places are exactly those that moveItem accepts and that change the form', (_name, form) => {
    for (const item of Object.values(form.items)) {
      if (item.id === form.root) continue;
      expect(possiblePlaces(form, item.id).map(key).sort(), item.id).toEqual(accepted(form, item.id).sort());
    }
  });

  it('T-MOV-002: a question in a list of three has two places there, plus the ends of the other lists', () => {
    const form = withQuestions(emptyForm(), question('q-000001'), question('q-000002'), question('q-000003'));
    expect(possiblePlaces(form, 'q-000002').map(key)).toEqual([`${ROOT_ID}@0`, `${ROOT_ID}@2`]);
  });

  it('T-MOV-002: the places come in the order of reading', () => {
    const places = possiblePlaces(sectioned(), 'q-000006').map(key);
    expect(places).toEqual([`${ROOT_ID}@0`, `${ROOT_ID}@1`, 'sect-000001@0', 'sect-000001@1', 'sect-000001@2', `${ROOT_ID}@2`, `${ROOT_ID}@3`, 'sect-000002@0', 'sect-000002@1']);
    expect(places).not.toContain(`${ROOT_ID}@4`);
  });

  it('T-MOV-002: a section has the places of the top container only', () => {
    const places = possiblePlaces(sectioned(), 'sect-000001');
    expect(places.every((p) => p.containerId === ROOT_ID)).toBe(true);
    expect(places.map((p) => p.index)).toEqual([0, 2, 3, 4]);
  });

  it('T-MOV-002: the root, a missing id and a form with nothing to move have no places', () => {
    expect(possiblePlaces(sectioned(), ROOT_ID)).toEqual([]);
    expect(possiblePlaces(sectioned(), 'nope-000001')).toEqual([]);
    expect(possiblePlaces(withQuestions(emptyForm(), question('q-000001')), 'q-000001')).toEqual([]);
  });

  it('T-MOV-005: up and down cross the border of a section with the neighbouring place', () => {
    const form = sectioned();
    // q-000004 stands between S1 and S2. Up goes to the end of S1, the place just before its own.
    const places = possiblePlaces(form, 'q-000004').map(key);
    const own = findParent(form, 'q-000004');
    expect(own?.id).toBe(ROOT_ID);
    expect(places.indexOf('sect-000001@2')).toBeGreaterThanOrEqual(0);
    const up = must(moveItem(form, 'q-000004', { containerId: 'sect-000001', index: 2 }));
    expect(list(up, 'sect-000001')).toEqual(['q-000002', 'q-000003', 'q-000004']);
    const down = must(moveItem(form, 'q-000004', { containerId: 'sect-000002', index: 0 }));
    expect(list(down, 'sect-000002')).toEqual(['q-000004', 'q-000005']);
  });
});

describe('possiblePlaces on generated forms', () => {
  it('T-MOV-002: for 40 seeded forms and every item the places are exactly those that moveItem accepts', () => {
    let checked = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const form = randomForm(seed);
      for (const item of Object.values(form.items)) {
        if (item.id === form.root) continue;
        expect(possiblePlaces(form, item.id).map(key).sort(), `seed ${seed} ${item.id}`).toEqual(accepted(form, item.id).sort());
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(200);
  });

  it('T-MOV-001: every listed place gives a valid form with the same items', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const form = randomForm(seed);
      const id = Object.keys(form.items).find((k) => k !== form.root) as string;
      for (const place of possiblePlaces(form, id)) {
        const moved = must(moveItem(form, id, place));
        expect(Object.keys(moved.items).sort()).toEqual(Object.keys(form.items).sort());
        expect(list(moved, place.containerId)[place.index]).toBe(id);
      }
    }
  });
});
