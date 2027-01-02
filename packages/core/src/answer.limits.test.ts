import { describe, expect, it } from 'vitest';
import type { Question, Version } from './format/types.js';
import { validateAnswer } from './answer.js';
import { publishForm } from './publish.js';
import { emptyForm, question, withQuestions } from './testing/fixtures.js';

function versionWith(q: Partial<Question>, ...more: Question[]): Version {
  const r = publishForm(withQuestions(emptyForm(), question('q-000001', { dataName: 'name', ...q }), ...more), '2027-01-01T10:00:00.000Z');
  if (!r.ok) throw new Error('setup');
  return r.value.version;
}

/** The sentence of the first problem, 'OK' when the answer is taken, or the code when the code is not E_VALIDATION. */
function verdict(version: Version, value: unknown, key = 'name'): string {
  const r = validateAnswer(version, { [key]: value });
  if (r.ok) return 'OK';
  return r.code === 'E_VALIDATION' ? (r.problems[0]?.message ?? '') : r.code;
}

const chars = (n: number): string => 'a'.repeat(n);

describe('the answer checker and the limits of text (F-LIM-02, F-LIM-03)', () => {
  it('T-LIM-002: the mistake says by how much, with the fewest 3 and the most 10', () => {
    const v = versionWith({ minLength: 3, maxLength: 10 });
    expect(verdict(v, chars(1))).toBe('Your answer is 2 characters too short');
    expect(verdict(v, chars(2))).toBe('Your answer is 1 character too short');
    expect(verdict(v, chars(3))).toBe('OK');
    expect(verdict(v, chars(10))).toBe('OK');
    expect(verdict(v, chars(11))).toBe('Your answer is 1 character too long');
    expect(verdict(v, chars(12))).toBe('Your answer is 2 characters too long');
  });

  it('T-LIM-002: the problem belongs to the question id', () => {
    const r = validateAnswer(versionWith({ minLength: 3, maxLength: 10 }), { name: chars(12) });
    expect(!r.ok && r.problems.map((p) => p.path)).toEqual(['q-000001']);
  });

  it('T-LIM-002: the fewest counts only when something was answered', () => {
    const v = versionWith({ minLength: 3, required: false });
    expect(validateAnswer(v, {}).ok).toBe(true);
    expect(verdict(v, '')).toBe('OK');
    expect(verdict(v, '   ')).toBe('OK');
    expect(verdict(v, 'a')).toBe('Your answer is 2 characters too short');
  });

  it('T-LIM-002: a required question left empty still says it needs an answer', () => {
    const v = versionWith({ minLength: 3, required: true });
    expect(validateAnswer(v, {}).ok).toBe(false);
    expect(verdict(v, '')).not.toBe('OK');
  });

  it('T-LIM-002: the count is of the trimmed text', () => {
    const v = versionWith({ minLength: 3, maxLength: 5 });
    expect(verdict(v, '  abc  ')).toBe('OK');
    expect(verdict(v, '  ab  ')).toBe('Your answer is 1 character too short');
    expect(verdict(v, `  ${chars(6)}  `)).toBe('Your answer is 1 character too long');
  });

  it('T-LIM-003: characters are counted by code points, so an emoji is one', () => {
    const v = versionWith({ maxLength: 3 });
    expect(verdict(v, '😀😀😀')).toBe('OK');
    expect(verdict(v, '😀😀😀😀')).toBe('Your answer is 1 character too long');
    const w = versionWith({ minLength: 3 });
    expect(verdict(w, '😀😀')).toBe('Your answer is 1 character too short');
    expect(verdict(w, '😀😀😀')).toBe('OK');
  });

  it('T-LIM-003: the message box counts the same way with its own cap of 5000', () => {
    const v = versionWith({ type: 'longText', minLength: 2, maxLength: 4 });
    expect(verdict(v, '😀😀😀😀')).toBe('OK');
    expect(verdict(v, '😀😀😀😀😀')).toBe('Your answer is 1 character too long');
    expect(verdict(v, '😀')).toBe('Your answer is 1 character too short');
  });

  it('T-LIM-004: without limits short text takes 500 characters and the message box 5000, counted by code points', () => {
    expect(verdict(versionWith({}), chars(500))).toBe('OK');
    expect(verdict(versionWith({}), chars(501))).toBe('Your answer is 1 character too long');
    expect(verdict(versionWith({}), '😀'.repeat(500))).toBe('OK');
    expect(verdict(versionWith({ type: 'longText' }), chars(5000))).toBe('OK');
    expect(verdict(versionWith({ type: 'longText' }), chars(5001))).toBe('Your answer is 1 character too long');
  });

  it('T-LIM-004: with only the fewest set the most stays the cap', () => {
    const v = versionWith({ minLength: 3 });
    expect(verdict(v, chars(500))).toBe('OK');
    expect(verdict(v, chars(501))).toBe('Your answer is 1 character too long');
  });

  it('T-LIM-004: the checker takes a version that the server stored as JSON text and gets the same verdicts', () => {
    const v = versionWith({ minLength: 2, maxLength: 5 });
    const stored = JSON.parse(JSON.stringify(v)) as Version;
    for (const text of ['a', 'ab', 'abcde', 'abcdef', '😀😀', '😀😀😀😀😀😀']) expect(verdict(stored, text), text).toBe(verdict(v, text));
  });

  it('T-LIM-004: the limits of the version hold, not the limits of a later draft', () => {
    const v = versionWith({ maxLength: 5 });
    const draft = { ...v.form, items: { ...v.form.items, 'q-000001': { ...(v.form.items['q-000001'] as Question), maxLength: 50 } } };
    expect(verdict(v, chars(6))).toBe('Your answer is 1 character too long');
    expect(draft.items['q-000001']).toMatchObject({ maxLength: 50 });
  });

  it('T-LIM-002: the limits of one question do not touch another', () => {
    const v = versionWith({ maxLength: 3 }, question('q-000002', { dataName: 'other' }));
    expect(verdict(v, chars(20), 'other')).toBe('OK');
  });
});
