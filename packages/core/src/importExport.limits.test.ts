import { describe, expect, it } from 'vitest';
import type { Question } from './format/types.js';
import { exportForm, parseImport } from './importExport.js';
import { counter, emptyForm, question, withQuestions } from './testing/fixtures.js';

const OPTIONS = [1, 2, 3].map((n) => ({ id: `opt-${n}-0001`, label: `Option ${n}`, value: `option_${n}` }));

function limited() {
  return withQuestions(
    emptyForm(),
    question('q-000001', { label: 'Name', minLength: 3, maxLength: 100 }),
    question('q-000002', { label: 'Story', type: 'longText', maxLength: 1200 }),
    question('q-000003', { label: 'Toppings', type: 'checkboxes', options: OPTIONS, minChoices: 1, maxChoices: 2 }),
  );
}

describe('a file keeps the limits (F-LIM-05)', () => {
  it('T-LIM-007: the exported text names the limits of each question', () => {
    const doc = JSON.parse(exportForm(limited())) as { items: Record<string, Question> };
    expect(doc.items['q-000001']).toMatchObject({ minLength: 3, maxLength: 100 });
    expect(doc.items['q-000002']).toMatchObject({ maxLength: 1200 });
    expect(doc.items['q-000003']).toMatchObject({ minChoices: 1, maxChoices: 2 });
  });

  it('T-LIM-007: opening the file gives the same limits back', () => {
    const r = parseImport(exportForm(limited()), { ids: counter('import') });
    if (!r.ok) throw new Error(JSON.stringify(r.problems));
    expect(r.form.items['q-000001']).toMatchObject({ minLength: 3, maxLength: 100 });
    expect(r.form.items['q-000002']).toMatchObject({ maxLength: 1200 });
    expect(r.form.items['q-000003']).toMatchObject({ minChoices: 1, maxChoices: 2 });
    expect(exportForm(r.form)).toBe(exportForm(limited()));
  });

  it('T-LIM-007: a file with a fewest above the most is refused with the place and the sentence of the editor, and nothing opens', () => {
    const doc = JSON.parse(exportForm(limited())) as { items: Record<string, Record<string, unknown>> };
    const name = doc.items['q-000001'];
    if (name) Object.assign(name, { minLength: 10, maxLength: 5 });
    const r = parseImport(JSON.stringify(doc), { ids: counter('import') });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.problems).toContainEqual({ path: 'q-000001', reason: 'The fewest cannot be above the most.' });
  });

  it('T-LIM-007: a file with a most above the cap is refused', () => {
    const doc = JSON.parse(exportForm(limited())) as { items: Record<string, Record<string, unknown>> };
    const name = doc.items['q-000001'];
    if (name) Object.assign(name, { maxLength: 600 });
    const r = parseImport(JSON.stringify(doc), { ids: counter('import') });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems).toContainEqual({ path: 'q-000001', reason: 'The most cannot be above 500.' });
  });

  it('T-LIM-004: a file of Part 1 without limits opens as before', () => {
    const plain = withQuestions(emptyForm(), question('q-000001'));
    expect(parseImport(exportForm(plain), { ids: counter('import') }).ok).toBe(true);
  });
});
