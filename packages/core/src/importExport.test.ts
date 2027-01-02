import { describe, expect, it } from 'vitest';
import { editQuestion } from './editor/commands.js';
import type { Form, Question } from './format/types.js';
import { exportForm, parseImport, type ImportResult } from './importExport.js';
import { publishForm } from './publish.js';
import { counter, emptyForm, formWithCount, question, surveyForm, withSection, withQuestions } from './testing/fixtures.js';
import { randomAnswers, randomForm } from './testing/generate.js';
import { validateAnswer } from './answer.js';

const ids = (): (() => string) => counter('import');

function good(text: string): Form {
  const r = parseImport(text, { ids: ids() });
  if (!r.ok) throw new Error(`expected ok: ${JSON.stringify(r.problems)}`);
  return r.form;
}

function bad(result: ImportResult): { code: string; problems: { path: string; reason: string }[] } {
  if (result.ok) throw new Error('expected a refusal');
  return result;
}

function sectioned(): Form {
  return { ...withSection(surveyForm(), 'sect-000001', 'More', question('q-000009')), description: 'About lunch', closesAt: '2028-03-01T17:00:00.000Z', maxAnswers: 40 };
}

describe('export', () => {
  it('T-IMP-001: the text is stable, with two spaces and a newline at the end', () => {
    const text = exportForm(sectioned());
    expect(exportForm(sectioned())).toBe(text);
    expect(text.endsWith('}\n')).toBe(true);
    expect(text.split('\n')[1]).toMatch(/^ {2}"formatVersion": 3,$/);
  });

  it('T-IMP-001: the keys come in a fixed order and the fields of the server are left out', () => {
    const published = { ...sectioned(), ...(publishForm(sectioned(), '2027-01-01T10:00:00.000Z') as { ok: true; value: { form: Form } }).value.form, createdAt: '2027-01-01T10:00:00.000Z', updatedAt: '2027-01-02T10:00:00.000Z', revision: 9 };
    const doc = JSON.parse(exportForm(published)) as Record<string, unknown>;
    expect(Object.keys(doc)).toEqual(['formatVersion', 'title', 'description', 'closesAt', 'maxAnswers', 'root', 'items']);
    const text = exportForm(published);
    for (const word of ['"id": "form', '"revision"', '"status"', '"publishedVersion"', '"frozenNames"', '"createdAt"', '"updatedAt"']) expect(text, word).not.toContain(word);
  });

  it('T-IMP-001: the root comes first in items, then the order of reading, and each item has its keys in order', () => {
    const doc = JSON.parse(exportForm(sectioned())) as { root: string; items: Record<string, Record<string, unknown>> };
    expect(Object.keys(doc.items)).toEqual([doc.root, 'q-000001', 'q-000002', 'q-000003', 'q-000004', 'q-000005', 'sect-000001', 'q-000009']);
    expect(Object.keys(doc.items['q-000001'] ?? {})).toEqual(['id', 'kind', 'type', 'label', 'required', 'dataName', 'options']);
    expect(Object.keys(doc.items['sect-000001'] ?? {})).toEqual(['id', 'kind', 'title', 'children']);
    expect(Object.keys(doc.items['q-000002']?.['condition'] as object)).toEqual(['questionId', 'op', 'values']);
  });

  it('T-IMP-001: the order of the keys of items in the form does not change the text', () => {
    const form = sectioned();
    const reversed: Form = { ...form, items: Object.fromEntries(Object.entries(form.items).reverse()) };
    expect(exportForm(reversed)).toBe(exportForm(form));
  });

  it('T-IMP-001: optional fields that are not set are not written', () => {
    const doc = JSON.parse(exportForm(emptyForm())) as Record<string, unknown>;
    expect(Object.keys(doc)).toEqual(['formatVersion', 'title', 'root', 'items']);
  });

  it('T-IMP-001: choice limits are written after the condition', () => {
    const form = withQuestions(emptyForm(), question('q-000001', { type: 'checkboxes', options: [{ id: 'opt-1-0001', label: 'A', value: 'a' }, { id: 'opt-2-0001', label: 'B', value: 'b' }], minChoices: 1, maxChoices: 2, help: 'Pick' }));
    const doc = JSON.parse(exportForm(form)) as { items: Record<string, Record<string, unknown>> };
    expect(Object.keys(doc.items['q-000001'] ?? {})).toEqual(['id', 'kind', 'type', 'label', 'help', 'required', 'dataName', 'options', 'minChoices', 'maxChoices']);
  });
});

describe('import', () => {
  it('T-IMP-005: a round trip gives the same form apart from the new id, and draft, revision 1', () => {
    const original = sectioned();
    const imported = good(exportForm(original));
    expect(imported).toMatchObject({ id: 'import-000001', status: 'draft', revision: 1, formatVersion: 4 });
    expect(exportForm(imported)).toBe(exportForm(original));
    expect(imported.items).toEqual(original.items);
  });

  it('T-IMP-005: 200 seeded forms go through export and import and stay equal, and their answers pass both', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const form = randomForm(seed);
      const imported = good(exportForm(form));
      expect(exportForm(imported), `seed ${seed}`).toBe(exportForm(form));
      const answers = randomAnswers(form, seed);
      for (const f of [form, imported]) {
        const published = publishForm(f, '2027-01-01T10:00:00.000Z');
        expect(published.ok && validateAnswer(published.value.version, answers).ok, `seed ${seed}`).toBe(true);
      }
    }
  });

  it('T-IMP-002: fields of the server in the file are ignored, and unknown fields are dropped', () => {
    const doc = { ...(JSON.parse(exportForm(surveyForm())) as object), id: 'evil-000001', status: 'published', publishedVersion: 4, frozenNames: { x: { dataName: 'x' } }, createdAt: 'x', revision: 77, extra: { big: true } };
    const form = good(JSON.stringify(doc));
    expect(form).toMatchObject({ id: 'import-000001', status: 'draft', revision: 1 });
    for (const key of ['publishedVersion', 'frozenNames', 'createdAt', 'extra']) expect(key in form, key).toBe(false);
  });

  it('T-IMP-002: text that is not JSON is refused with one sentence and no text of the file', () => {
    const result = bad(parseImport('SECRET-MARKER {', { ids: ids() }));
    expect(result.problems).toEqual([{ path: '', reason: 'The file is not valid JSON.' }]);
  });

  it.each(['[]', '"text"', 'null', '7'])('T-IMP-002: %s is JSON but not a form', (text) => {
    expect(bad(parseImport(text, { ids: ids() })).problems).toEqual([{ path: '', reason: 'The file must hold one form.' }]);
  });

  it('T-IMP-002: problems carry the place and the reason of the editor, all at once', () => {
    const doc = JSON.parse(exportForm(surveyForm())) as { title: string; items: Record<string, Record<string, unknown>> };
    doc.title = '';
    (doc.items['q-000001'] as Record<string, unknown>)['label'] = '';
    const result = bad(parseImport(JSON.stringify(doc), { ids: ids() }));
    expect(result.code).toBe('E_VALIDATION');
    expect(result.problems.map((p) => p.path).sort()).toEqual(['q-000001', 'title']);
    expect(result.problems.find((p) => p.path === 'title')?.reason).toBe('The title needs 1 to 200 characters.');
  });

  it('T-IMP-002: a reason never holds text of the file', () => {
    const doc = JSON.parse(exportForm(surveyForm())) as { items: Record<string, Record<string, unknown>> };
    (doc.items['q-000001'] as Record<string, unknown>)['type'] = 'MARKER-TYPE';
    (doc.items['q-000002'] as Record<string, unknown>)['dataName'] = 'MARKER-NAME';
    const result = bad(parseImport(JSON.stringify(doc), { ids: ids() }));
    expect(result.problems.length).toBeGreaterThan(0);
    expect(JSON.stringify(result.problems.map((p) => p.reason))).not.toContain('MARKER');
  });

  it('T-IMP-002: a dangling child, a duplicate data name and a broken condition shape are reported', () => {
    const doc = JSON.parse(exportForm(surveyForm())) as { items: Record<string, Record<string, unknown>> };
    (doc.items['q-000005'] as Record<string, unknown>)['dataName'] = 'enjoy';
    (doc.items['q-000004'] as Record<string, unknown>)['condition'] = { questionId: 7 };
    const rules = bad(parseImport(JSON.stringify(doc), { ids: ids() })).problems.map((p) => p.path);
    expect(rules).toEqual(expect.arrayContaining(['q-000005', 'q-000004']));
  });

  it('T-IMP-002: characters that cannot be stored are refused with their place', () => {
    const doc = JSON.parse(exportForm(surveyForm())) as { title: string };
    doc.title = 'a\u0000b';
    const result = bad(parseImport(JSON.stringify(doc), { ids: ids() }));
    expect(result.code).toBe('E_BAD_REQUEST');
    expect(result.problems[0]).toMatchObject({ path: 'title' });
  });

  it('T-IMP-003: format 1 and format 0 are converted', () => {
    const v1 = { ...(JSON.parse(exportForm(surveyForm())) as object), formatVersion: 1 };
    expect(good(JSON.stringify(v1)).formatVersion).toBe(4);
    const v0 = { id: 'form-000001', title: 'Old', questions: [{ id: 'q-000001', type: 'text', label: 'Name', required: true }] };
    const form = good(JSON.stringify(v0));
    expect(form.formatVersion).toBe(4);
    expect((form.items['q-000001'] as Question).type).toBe('shortText');
  });

  it('T-IMP-003: a newer format is refused with E_FORMAT_TOO_NEW and a fixed sentence', () => {
    const doc = { ...(JSON.parse(exportForm(surveyForm())) as object), formatVersion: 9 };
    const result = bad(parseImport(JSON.stringify(doc), { ids: ids() }));
    expect(result.code).toBe('E_FORMAT_TOO_NEW');
    expect(result.problems).toEqual([{ path: 'formatVersion', reason: 'This file was made by a newer version of Portable Forms.' }]);
  });

  it('T-IMP-004: a key named __proto__ is refused with its place, at any depth', () => {
    const top = bad(parseImport('{"__proto__":{"polluted":true},"formatVersion":2}', { ids: ids() }));
    expect(top.problems).toEqual([{ path: '__proto__', reason: 'This name is not allowed.' }]);
    const deep = bad(parseImport(exportForm(surveyForm()).replace('"label": "Email"', '"label": "Email", "__proto__": {"x": 1}'), { ids: ids() }));
    expect(deep.problems).toEqual([{ path: 'items.q-000005.__proto__', reason: 'This name is not allowed.' }]);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('T-IMP-004: an item id that starts with two underscores is refused with its place', () => {
    const text = exportForm(surveyForm()).replaceAll('q-000003', '__hidden_03');
    const paths = bad(parseImport(text, { ids: ids() })).problems.map((p) => `${p.path}`);
    expect(paths).toContain('__hidden_03');
  });

  it('T-IMP-004: markup in a label stays text, character for character', () => {
    const label = '<img src=x onerror=alert(1)> &amp; <script>alert(2)</script>';
    const form = good(exportForm(withQuestions(emptyForm(), question('q-000001', { label }))));
    expect((form.items['q-000001'] as Question).label).toBe(label);
    expect(form.title).toBe(emptyForm().title);
  });

  it('T-IMP-004: an item keyed __proto__ never reaches Object.prototype', () => {
    const doc = JSON.parse(exportForm(withQuestions(emptyForm(), question('q-000001'))).replace('"q-000001": {', '"__proto__": {')) as object;
    expect(parseImport(JSON.stringify(doc), { ids: ids() }).ok).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(Object.prototype, 'kind')).toBe(false);
  });

  it('T-IMP-004: a label edit after import does not touch the file text or the original form', () => {
    const original = surveyForm();
    const text = exportForm(original);
    const imported = good(text);
    const edited = editQuestion(imported, 'q-000001', { label: 'Changed' });
    expect(edited.ok).toBe(true);
    expect(exportForm(original)).toBe(text);
  });
});

describe('sizes', () => {
  /** Spaces added to an ASCII text until it has this many bytes. */
  const pad = (text: string, bytes: number): string => text + ' '.repeat(bytes - text.length);

  it('T-TEC-13: 256 KiB is read, one byte more is refused before the text is parsed', () => {
    const text = exportForm(surveyForm());
    expect(parseImport(pad(text, 262144), { ids: ids() }).ok).toBe(true);
    const result = bad(parseImport(pad(text, 262145), { ids: ids() }));
    expect(result).toEqual({ ok: false, code: 'E_LIMIT', problems: [{ path: '', reason: 'The file is larger than 256 KiB.' }] });
  });

  it('T-TEC-13: the size is counted in bytes, not in characters', () => {
    expect(bad(parseImport('é'.repeat(131073), { ids: ids() })).code).toBe('E_LIMIT');
    const text = exportForm(surveyForm());
    expect(parseImport(text, { ids: ids(), maxBytes: text.length - 1 }).ok).toBe(false);
    expect(parseImport(text, { ids: ids(), maxBytes: text.length }).ok).toBe(true);
  });

  it('T-TEC-13: 100 questions and 50 sections pass, 101 and 51 are refused', () => {
    expect(parseImport(exportForm(formWithCount(100)), { ids: ids() }).ok).toBe(true);
    expect(bad(parseImport(exportForm(formWithCount(101)), { ids: ids() })).code).toBe('E_LIMIT');
    let form = emptyForm();
    for (let i = 1; i <= 50; i++) form = withSection(form, `sect-${String(i).padStart(6, '0')}`, `S${i}`);
    expect(parseImport(exportForm(form), { ids: ids() }).ok).toBe(true);
    expect(bad(parseImport(exportForm(withSection(form, 'sect-000051', 'S51')), { ids: ids() })).code).toBe('E_LIMIT');
  });

  it('T-TEC-13: a file nested too deep is refused', () => {
    const deep = `{"a":${'['.repeat(40)}${']'.repeat(40)}}`;
    expect(bad(parseImport(deep, { ids: ids() })).problems[0]?.reason).toBe('The file is nested too deeply.');
  });
});
