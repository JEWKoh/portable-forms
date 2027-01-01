import { describe, expect, it } from 'vitest';
import { setQuestionLimits } from '../editor/commands.js';
import type { Form } from '../format/types.js';
import { emptyForm, question, withQuestions } from '../testing/fixtures.js';
import { describeChanges, diffForms } from './index.js';

function must<T>(r: { ok: true; value: T } | { ok: false; code: string }): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}`);
  return r.value;
}

const base = (): Form => withQuestions(emptyForm(), question('q-000001', { label: 'Name', minLength: 3, maxLength: 100 }), question('q-000002', { label: 'Story', type: 'longText' }), question('q-000003', { label: 'Nick' }), question('q-000004', { label: 'Other' }));

describe('history and limits (F-LIM-05)', () => {
  it('T-LIM-007: a changed most or fewest is named as limits in the diff', () => {
    const before = base();
    for (const patch of [{ maxLength: 50 }, { minLength: 4 }, { maxLength: null }]) {
      const after = must(setQuestionLimits(before, 'q-000001', patch));
      expect(diffForms(before, after).changed.flatMap((c) => c.fields), JSON.stringify(patch)).toEqual(['limits']);
    }
  });

  it('T-LIM-007: the entry says which question had its limits changed', () => {
    const before = base();
    const after = must(setQuestionLimits(before, 'q-000001', { maxLength: 50 }));
    const words = describeChanges(before, after);
    expect(words).toContain('Limits of "Name" changed');
    expect(words.indexOf('Limits of "Name" changed')).toBeGreaterThan(words.indexOf('1 changed'));
  });

  it('T-LIM-007: limits of several questions are counted', () => {
    const before = base();
    let after = must(setQuestionLimits(before, 'q-000001', { maxLength: 50 }));
    after = must(setQuestionLimits(after, 'q-000002', { minLength: 5 }));
    after = must(setQuestionLimits(after, 'q-000003', { maxLength: 20 }));
    const words = describeChanges(before, after);
    expect(words).toContain('Limits of 3 questions changed');
    expect(words.some((w) => w.startsWith('Limits of "'))).toBe(false);
  });

  it('T-LIM-007: a change of the label alone does not say limits', () => {
    const before = base();
    const after = { ...before, items: { ...before.items, 'q-000004': { ...question('q-000004'), label: 'Renamed' } } };
    expect(describeChanges(before, after).some((w) => w.startsWith('Limits'))).toBe(false);
  });
});
