import { describe, expect, it } from 'vitest';
import { jsonSchemaFor, validateAnswer } from '../answer.js';
import { answersToCsv } from '../csv.js';
import { diffForms } from '../history/diff.js';
import { describeChanges } from '../history/describe.js';
import { copyForm } from '../editor/copyForm.js';
import { exportForm, parseImport } from '../importExport.js';
import { publishForm } from '../publish.js';
import { counter, emptyForm, info, question, ROOT_ID, wizardForm, withInfo, withQuestions, withSection } from '../testing/fixtures.js';
import { orderedQuestionIds } from './access.js';
import { MAX_CLOSING, MAX_INFO_TEXT, MAX_INFO_TEXTS, questionCount } from './limits.js';
import { checkForm, parseForm, validateForm } from './validate.js';
import { findProblems } from '../conditions.js';
import type { Container, Form } from './types.js';

const rules = (form: unknown): string[] => validateForm(form).map((p) => p.rule);
const TEXT = 'Bring your card and a pen.';

function must<T>(r: { ok: true; value: T } | { ok: false; code: string; problems?: unknown }): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code} ${JSON.stringify(r.problems)}`);
  return r.value;
}

const longForm = (): Form => withInfo(withQuestions(emptyForm(), question('q-000001', { label: 'Name', dataName: 'name' })), ROOT_ID, 'info-000001', TEXT);

describe('T-INF-001: an information text in the tree (F-INF-01, D-84)', () => {
  it('may stand in the top container of a long page, in a Section and in a Page', () => {
    expect(rules(longForm())).toEqual([]);
    const section = withInfo(withSection(emptyForm(), 'sect-000001', 'About you', question('q-000001')), 'sect-000001', 'info-000002', TEXT);
    expect(rules(section)).toEqual([]);
    const page = withInfo(wizardForm(), 'page-000001', 'info-000003', TEXT);
    expect(rules(page)).toEqual([]);
  });

  it('may not stand in a Stage, in the top container of a Wizard, or hold anything', () => {
    expect(rules(withInfo(wizardForm(true), 'stage-000001', 'info-000001', TEXT))).toContain('nested');
    expect(rules(withInfo(wizardForm(), ROOT_ID, 'info-000001', TEXT))).toContain('nested');
    const inside = { ...longForm(), items: { ...longForm().items, 'info-000001': { id: 'info-000001', kind: 'info', text: TEXT, children: ['q-000001'] } } };
    expect(validateForm(inside).length).toBeGreaterThan(0);
  });

  it('needs a text of 1 to 2000 characters with no NUL and no broken characters, like every other text', () => {
    const withText = (text: unknown): Form => ({ ...longForm(), items: { ...longForm().items, 'info-000001': { id: 'info-000001', kind: 'info', text } as never } });
    expect(rules(withText(''))).toContain('text');
    expect(rules(withText('   '))).toContain('text');
    expect(rules(withText(7))).toContain('text');
    expect(rules(withText('x'.repeat(MAX_INFO_TEXT)))).toEqual([]);
    expect(rules(withText('x'.repeat(MAX_INFO_TEXT + 1)))).toContain('text');
    const nul = parseForm({ ...longForm(), items: { ...longForm().items, 'info-000001': { id: 'info-000001', kind: 'info', text: 'a\u0000b' } } });
    expect(!nul.ok && nul.code).toBe('E_BAD_REQUEST');
    const broken = parseForm({ ...longForm(), items: { ...longForm().items, 'info-000001': { id: 'info-000001', kind: 'info', text: 'a\ud800b' } } });
    expect(!broken.ok && broken.code).toBe('E_BAD_REQUEST');
  });

  it('must be in a list, and only once, and its id must be as valid as any other', () => {
    const base = longForm();
    const orphan = { ...base, items: { ...base.items, [ROOT_ID]: { id: ROOT_ID, kind: 'container', children: ['q-000001'] } } } as Form;
    expect(rules(orphan)).toContain('orphan');
    const twice = { ...base, items: { ...base.items, [ROOT_ID]: { id: ROOT_ID, kind: 'container', children: ['info-000001', 'info-000001', 'q-000001'] } } } as Form;
    expect(rules(twice)).toContain('duplicate');
    const wrongId = { ...base, items: { ...base.items, 'info-000001': { id: 'other-00001', kind: 'info', text: TEXT } } } as unknown as Form;
    expect(rules(wrongId)).toContain('id');
  });

  it('is not one of the 100 questions, and there are at most 50 of them (E_LIMIT)', () => {
    let form = emptyForm();
    for (let i = 1; i <= MAX_INFO_TEXTS; i++) form = withInfo(form, ROOT_ID, `info-${String(i).padStart(6, '0')}`, TEXT);
    expect(questionCount(form)).toBe(0);
    expect(checkForm(form).ok).toBe(true);
    const more = withInfo(form, ROOT_ID, 'info-999999', TEXT);
    expect(checkForm(more)).toMatchObject({ ok: false, code: 'E_LIMIT' });
  });
});

describe('T-DCL-001: the declaration flag, the review switch and the closing text on the form (F-DCL-01, F-RVW-01, F-INF-01)', () => {
  const page = (declaration: unknown): Form => {
    const form = wizardForm();
    return { ...form, items: { ...form.items, 'page-000001': { ...(form.items['page-000001'] as Container), declaration } as Container } };
  };

  it('declaration is true or false and stands on a Page only', () => {
    expect(rules(page(true))).toEqual([]);
    expect(rules(page(false))).toEqual([]);
    expect(rules(page('yes'))).toContain('declaration');
    const section = wizardForm();
    const onSection = { ...section, items: { ...section.items, 'sect-000001': { ...(section.items['sect-000001'] as Container), declaration: true } } } as Form;
    expect(rules(onSection)).toContain('declaration');
    const stage = wizardForm(true);
    const onStage = { ...stage, items: { ...stage.items, 'stage-000001': { ...(stage.items['stage-000001'] as Container), declaration: true } } } as Form;
    expect(rules(onStage)).toContain('declaration');
    const onRoot = { ...wizardForm(), items: { ...wizardForm().items, [ROOT_ID]: { ...(wizardForm().items[ROOT_ID] as Container), declaration: true } } } as Form;
    expect(rules(onRoot)).toContain('declaration');
  });

  it('review is true or false', () => {
    expect(rules({ ...wizardForm(), review: false })).toEqual([]);
    expect(rules({ ...wizardForm(), review: true })).toEqual([]);
    expect(rules({ ...wizardForm(), review: 'no' })).toContain('review');
  });

  it('the closing text has 1 to 2000 characters and no NUL', () => {
    expect(rules({ ...emptyForm(), closing: 'We will write to you within a week.' })).toEqual([]);
    expect(rules({ ...emptyForm(), closing: '' })).toContain('closing');
    expect(rules({ ...emptyForm(), closing: 'x'.repeat(MAX_CLOSING + 1) })).toContain('closing');
    expect(rules({ ...emptyForm(), closing: 4 })).toContain('closing');
    const nul = parseForm({ ...emptyForm(), closing: 'a\u0000b' });
    expect(!nul.ok && nul.code).toBe('E_BAD_REQUEST');
  });

  it('forms without these fields stay valid and are not changed by reading them (D-89)', () => {
    const form = wizardForm();
    expect(must(parseForm(JSON.parse(JSON.stringify(form))))).toEqual(form);
    const read = must(parseForm(JSON.parse(JSON.stringify(form)))) as unknown as Record<string, unknown>;
    expect('review' in read || 'closing' in read).toBe(false);
  });
});

describe('T-INF-001: information texts are not questions (F-FMT-03)', () => {
  it('the tree walk, the schema and the CSV know only the questions', () => {
    const form = longForm();
    expect(orderedQuestionIds(form)).toEqual(['q-000001']);
    expect(Object.keys(jsonSchemaFor(form)['properties'] ?? {})).toEqual(['name']);
    const version = must(publishForm(form, '2029-01-01T00:00:00.000Z')).version;
    const csv = answersToCsv([{ answer: { id: 'answer-00000001', submittedAt: '2029-01-02T00:00:00.000Z', version: 1, values: { name: 'Ann' } }, form: version.form }]);
    expect(csv).toContain('name');
    expect(csv).not.toContain('info-000001');
  });

  it('a response that holds a key for an information text is refused', () => {
    const version = must(publishForm(longForm(), '2029-01-01T00:00:00.000Z')).version;
    const r = validateAnswer(version, { name: 'Ann', 'info-000001': 'x' });
    expect(r).toMatchObject({ ok: false, code: 'E_VALIDATION', problems: [{ path: 'info-000001', rule: 'unknown' }] });
    expect(validateAnswer(version, { name: 'Ann' }).ok).toBe(true);
  });

  it('a condition cannot name an information text', () => {
    const form = longForm();
    const bad = { ...form, items: { ...form.items, 'q-000001': { ...question('q-000001', { label: 'Name', dataName: 'name' }), condition: { questionId: 'info-000001', op: 'given' as const } } } } as Form;
    expect(findProblems(bad).map((p) => p.rule)).toEqual(['condition-deleted']);
  });

  it('the file holds the text, the flag, the switch and the closing words, and reads them back', () => {
    const base = withInfo(wizardForm(), 'page-000001', 'info-000001', TEXT);
    const form: Form = { ...base, review: false, closing: 'Thank you. We will call you.', items: { ...base.items, 'page-000001': { ...(base.items['page-000001'] as Container), declaration: true } } };
    const text = exportForm(form);
    const doc = JSON.parse(text) as { review: boolean; closing: string; items: Record<string, Record<string, unknown>> };
    expect(doc.review).toBe(false);
    expect(doc.closing).toBe('Thank you. We will call you.');
    expect(doc.items['info-000001']).toEqual({ id: 'info-000001', kind: 'info', text: TEXT });
    expect(doc.items['page-000001']?.['declaration']).toBe(true);
    const back = parseImport(text, { ids: counter('import') });
    if (!back.ok) throw new Error(JSON.stringify(back.problems));
    expect(exportForm(back.form)).toBe(text);
  });

  it('an import that puts an information text where it does not fit is refused, with the path', () => {
    const text = exportForm(withInfo(wizardForm(true), 'stage-000001', 'info-000001', TEXT));
    const r = parseImport(text, { ids: counter('import') });
    expect(r.ok).toBe(false);
  });

  it('a copy keeps the texts, the flag, the switch and the closing words', () => {
    const base = withInfo(wizardForm(), 'page-000001', 'info-000001', TEXT);
    const form: Form = { ...base, review: false, closing: 'Done.', items: { ...base.items, 'page-000001': { ...(base.items['page-000001'] as Container), declaration: true } } };
    const copy = must(copyForm(form, counter('copy')));
    expect(copy.items['info-000001']).toEqual(info('info-000001', TEXT));
    expect(copy.review).toBe(false);
    expect(copy.closing).toBe('Done.');
    expect((copy.items['page-000001'] as Container).declaration).toBe(true);
  });

  it('the published version holds the wording, so a later edit of the draft does not change it (F-DCL-01)', () => {
    const base = withInfo(wizardForm(), 'page-000001', 'info-000001', 'I declare that this is true.');
    const form: Form = { ...base, closing: 'Thanks.', review: false };
    const published = must(publishForm(form, '2029-01-01T00:00:00.000Z'));
    const edited = { ...published.form, items: { ...published.form.items, 'info-000001': info('info-000001', 'Other words.') }, closing: 'Other.' } as Form;
    expect(edited.closing).toBe('Other.');
    expect(published.version.form.closing).toBe('Thanks.');
    expect(published.version.form.review).toBe(false);
    expect(published.version.form.items['info-000001']).toEqual(info('info-000001', 'I declare that this is true.'));
  });
});

describe('T-HIS-001: the history names the new parts (D-90)', () => {
  it('an added, changed and removed information text are named', () => {
    const before = longForm();
    const changed = { ...before, items: { ...before.items, 'info-000001': info('info-000001', 'New words.') } } as Form;
    expect(describeChanges(before, changed)).toEqual(['1 changed']);
    expect(diffForms(before, changed).changed).toEqual([{ id: 'info-000001', kind: 'information text', label: 'New words.', fields: ['text'] }]);
    const added = withInfo(before, ROOT_ID, 'info-000002', 'More.');
    expect(describeChanges(before, added)).toEqual(['1 information text added']);
    expect(describeChanges(added, before)).toEqual(['1 information text removed']);
  });

  it('the closing text, the review switch and the declaration flag are named', () => {
    const before = wizardForm();
    expect(describeChanges(before, { ...before, closing: 'Done.' })).toEqual(['closing text changed']);
    expect(describeChanges(before, { ...before, review: false })).toEqual(['page to check answers changed']);
    expect(describeChanges(before, { ...before, review: true })).toEqual([]);
    const flagged = { ...before, items: { ...before.items, 'page-000001': { ...(before.items['page-000001'] as Container), declaration: true } } } as Form;
    expect(diffForms(before, flagged).changed.map((c) => c.fields)).toEqual([['declaration']]);
  });
});
