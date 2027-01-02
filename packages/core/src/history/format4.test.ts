import { describe, expect, it } from 'vitest';
import type { Form, Question } from '../format/types.js';
import { emptyForm, question, wizardForm, withQuestions } from '../testing/fixtures.js';
import { describeChanges, diffForms, restoreForm, snapshotOf } from './index.js';

function wizard(): Form {
  return { ...wizardForm(), id: 'form-000001' };
}

describe('T-HIS-008: history and format 4', () => {
  it('a snapshot of a Wizard keeps the layout and the levels, and it is a copy', () => {
    const form = wizard();
    const snap = snapshotOf(form);
    expect(snap.layout).toBe('wizard');
    expect(snap.items['page-000001']).toEqual(form.items['page-000001']);
    expect(snap.items).not.toBe(form.items);
  });

  it('restoring a snapshot of format 3 gives format 4 and one long page', () => {
    const old = { ...snapshotOf(withQuestions(emptyForm(), question('q-000001'))), formatVersion: 3 };
    const { form } = restoreForm(wizard(), old);
    expect(form.formatVersion).toBe(4);
    expect(form.layout).toBeUndefined();
    expect(Object.keys(form.items).sort()).toEqual(['q-000001', 'root-000001']);
  });

  it('restoring a Wizard gives back its layout and its Pages', () => {
    const current = withQuestions(emptyForm(), question('q-000009'));
    const { form } = restoreForm(current, snapshotOf(wizard()));
    expect(form.layout).toBe('wizard');
    expect(Object.keys(form.items)).toEqual(expect.arrayContaining(['page-000001', 'page-000002', 'sect-000001']));
    expect(form.id).toBe(current.id);
  });

  it('a change of layout is named as a setting', () => {
    const before = wizard();
    const after: Form = { ...before, layout: 'all' };
    expect(diffForms(before, after).settings).toEqual(['layout']);
    expect(describeChanges(before, after)).toContain('layout changed');
    expect(diffForms(before, before).settings).toEqual([]);
  });

  it('Pages and Stages are counted as Pages and Stages, and not as Sections', () => {
    const base = emptyForm();
    const words = describeChanges(base, wizardForm(true));
    expect(words).toEqual(expect.arrayContaining(['2 pages added', '2 stages added', '1 section added', '3 questions added']));
    expect(describeChanges(wizardForm(true), base)).toEqual(expect.arrayContaining(['2 pages removed', '2 stages removed']));
  });

  it('a half star setting that changes is named with the limits of the question', () => {
    const base = withQuestions(emptyForm(), question('q-000001', { type: 'rating', dataName: 'stars' }));
    const after = withQuestions(emptyForm(), question('q-000001', { type: 'rating', dataName: 'stars', halfStars: true } as Partial<Question>));
    expect(diffForms(base, after).changed.map((c) => c.fields)).toEqual([['half stars']]);
    expect(describeChanges(base, after)).toContain('1 changed');
  });
});
