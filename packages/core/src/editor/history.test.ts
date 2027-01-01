import { describe, expect, it } from 'vitest';
import { emptyForm, counter } from '../testing/fixtures.js';
import { addQuestion, deleteQuestion, editForm, moveQuestion } from './commands.js';
import { History } from './history.js';
import type { Form } from '../format/types.js';

function must<T>(r: { ok: true; value: T } | { ok: false; code: string }): T {
  if (!r.ok) throw new Error(r.code);
  return r.value;
}

describe('undo', () => {
  const ids = counter('new');
  const s0 = emptyForm();
  const a = must(addQuestion(s0, { type: 'shortText', id: 'q-000001', label: 'A' }, ids));
  const s1 = a.form;
  const b = must(addQuestion(s1, { type: 'shortText', id: 'q-000002', label: 'B' }, ids));
  const s2 = b.form;
  const s3 = must(deleteQuestion(s2, 'q-000001'));

  function recorded(): History {
    const h = new History();
    h.record(s0, s1);
    h.record(s1, s2);
    h.record(s2, s3);
    return h;
  }

  it('T-QST-007: undo is disabled at the start', () => {
    const h = new History();
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
    expect(h.undo(s0)).toBeUndefined();
    expect(h.redo(s0)).toBeUndefined();
  });

  it('T-QST-007: three changes, undo twice, redo once', () => {
    const h = recorded();
    const u1 = h.undo(s3);
    expect(u1).toEqual(s2);
    const u2 = h.undo(u1 as Form);
    expect(u2).toEqual(s1);
    expect(h.canUndo).toBe(true);
    expect(h.canRedo).toBe(true);
    const r1 = h.redo(u2 as Form);
    expect(r1).toEqual(s2);
  });

  it('T-QST-007: undo all the way returns the first state and disables undo', () => {
    const h = recorded();
    let f: Form = s3;
    for (let i = 0; i < 3; i++) f = h.undo(f) as Form;
    expect(f).toEqual(s0);
    expect(h.canUndo).toBe(false);
  });

  it('T-QST-007: a new change after undo drops the redo list', () => {
    const h = recorded();
    const u = h.undo(s3) as Form;
    const changed = must(editForm(u, { title: 'Other' }));
    h.record(u, changed);
    expect(h.canRedo).toBe(false);
  });

  it('T-QST-007: a move is undone by moving back, and a change that changed nothing is not recorded', () => {
    const h = new History();
    const moved = must(moveQuestion(s2, 'q-000001', 1));
    h.record(s2, moved);
    h.record(moved, moved);
    expect(h.undo(moved)).toEqual(s2);
    expect(h.canUndo).toBe(false);
  });

  it('T-QST-007: undo keeps what changed elsewhere in the meantime (revision)', () => {
    const h = new History();
    h.record(s1, s2);
    const saved = { ...s2, revision: 7 };
    const back = h.undo(saved) as Form;
    expect(back.revision).toBe(7);
    expect(back.items).toEqual(s1.items);
  });

  it('T-QST-007: title changes are undone and the list is limited to 100 steps', () => {
    const h = new History();
    let f = s0;
    for (let i = 0; i < 105; i++) {
      const next = must(editForm(f, { title: `T${i}` }));
      h.record(f, next);
      f = next;
    }
    let steps = 0;
    while (h.canUndo) {
      f = h.undo(f) as Form;
      steps++;
    }
    expect(steps).toBe(100);
    expect(f.title).toBe('T4');
    const d = must(editForm(f, { description: 'x' }));
    h.record(f, d);
    expect(h.undo(d)).toEqual(f);
  });
});
