import { describe, expect, it } from 'vitest';
import { parseForm } from '../format/validate.js';
import { publishForm } from '../publish.js';
import { counter, emptyForm, question, surveyForm, withQuestions, withSection } from '../testing/fixtures.js';
import { copyForm } from './copyForm.js';

function must<T>(r: { ok: true; value: T } | { ok: false; code: string }): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}`);
  return r.value;
}

function publishedForm(): ReturnType<typeof surveyForm> {
  const done = must(publishForm(surveyForm(), '2027-01-01T10:00:00.000Z'));
  return { ...done.form, revision: 9, createdAt: '2027-01-01T10:00:00.000Z', updatedAt: '2027-01-02T10:00:00.000Z', closesAt: '2028-03-01T17:00:00.000Z', maxAnswers: 50 };
}

describe('copy a form as a start', () => {
  it('T-CPY-001: the copy has a new id, revision 1 and the status draft', () => {
    const copy = must(copyForm(publishedForm(), counter('copy')));
    expect(copy.id).toBe('copy-000001');
    expect(copy.id).not.toBe(publishedForm().id);
    expect([copy.revision, copy.status]).toEqual([1, 'draft']);
  });

  it('T-CPY-001: no published version, frozen names, closing date, limit or stamps come along', () => {
    const copy = must(copyForm(publishedForm(), counter('copy')));
    for (const key of ['publishedVersion', 'frozenNames', 'closesAt', 'maxAnswers', 'createdAt', 'updatedAt']) expect(key in copy, key).toBe(false);
  });

  it('T-CPY-001: the title gets "Copy of" and is cut to 200 characters', () => {
    expect(must(copyForm(surveyForm(), counter('copy'))).title).toBe('Copy of Lunch order');
    const long = must(copyForm({ ...surveyForm(), title: 'x'.repeat(200) }, counter('copy')));
    expect(long.title).toHaveLength(200);
    expect(long.title.startsWith('Copy of x')).toBe(true);
  });

  it('T-CPY-001: description, sections, questions, options and conditions are the same, and the copy is a valid form', () => {
    const base = { ...withSection(surveyForm(), 'sect-000001', 'More', question('q-000009')), description: 'Hello' };
    const copy = must(copyForm(base, counter('copy')));
    expect(copy.description).toBe('Hello');
    expect(copy.items).toEqual(base.items);
    expect(copy.root).toBe(base.root);
    expect(parseForm(copy).ok).toBe(true);
  });

  it('T-CPY-001: the old form is not changed and the copy shares no object with it', () => {
    const base = publishedForm();
    const snapshot = JSON.stringify(base);
    const copy = must(copyForm(base, counter('copy')));
    expect(JSON.stringify(base)).toBe(snapshot);
    expect(copy.items).not.toBe(base.items);
    expect(copy.items['q-000001']).not.toBe(base.items['q-000001']);
  });

  it('T-CPY-001: a form in an old format is read through the format check, a newer one is refused', () => {
    expect(copyForm({ ...emptyForm(), formatVersion: 3 } as never, counter('copy'))).toMatchObject({ ok: false, code: 'E_FORMAT_TOO_NEW' });
    expect(must(copyForm(withQuestions(emptyForm(), question('q-000001')), counter('copy'))).formatVersion).toBe(2);
  });
});
