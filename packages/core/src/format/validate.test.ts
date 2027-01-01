import { describe, expect, it } from 'vitest';
import { formWithCount, emptyForm, question, surveyForm, withQuestions, withSection } from '../testing/fixtures.js';
import { orderedQuestionIds } from './access.js';
import { parseForm, validateForm } from './validate.js';

function problems(form: unknown): string[] {
  return validateForm(form).map((p) => `${p.path}:${p.rule}`);
}

describe('item ids', () => {
  /** The survey form with one question id replaced. Going through JSON text makes "__proto__" an own key, as a body from outside would. */
  const withId = (key: string): unknown => JSON.parse(JSON.stringify(surveyForm()).replaceAll('"q-000003"', `"${key}"`)) as unknown;

  it('T-FMT-001: a question whose id is __proto__ is refused with its place', () => {
    const form = withId('__proto__') as { items: object };
    expect(Object.keys(form.items)).toContain('__proto__');
    expect(problems(form)).toContain('__proto__:pattern');
    expect(parseForm(form).ok).toBe(false);
  });

  it('T-FMT-001: an id that starts with two underscores or is too short is refused', () => {
    for (const key of ['__hidden__1', 'q-3']) expect(problems(withId(key)), key).toContain(`${key}:pattern`);
    expect(problems(withId('q-0000_3'))).toEqual([]);
  });

  it('T-FMT-001: a container id follows the same rule', () => {
    const form = surveyForm();
    const bad = { ...form, items: { ...form.items, __section_1: { id: '__section_1', kind: 'container', children: [] }, sect__0001: { id: 'sect__0001', kind: 'container', children: [] } } };
    expect(problems(bad)).toContain('__section_1:pattern');
    expect(problems(bad)).not.toContain('sect__0001:pattern');
  });
});

describe('form check', () => {
  it('a good form has no problems and parses', () => {
    expect(validateForm(surveyForm())).toEqual([]);
    expect(parseForm(surveyForm())).toEqual({ ok: true, value: surveyForm() });
  });

  it('101 questions is E_LIMIT', () => {
    const result = parseForm(formWithCount(101));
    expect(!result.ok && result.code).toBe('E_LIMIT');
    expect(parseForm(formWithCount(100)).ok).toBe(true);
  });

  it('a newer format is E_FORMAT_TOO_NEW and is not parsed further', () => {
    const result = parseForm({ ...emptyForm(), formatVersion: 3 });
    expect(!result.ok && result.code).toBe('E_FORMAT_TOO_NEW');
  });

  it('text with NUL is E_BAD_REQUEST, before any other rule', () => {
    const form = surveyForm();
    const bad = { ...form, title: 'a\u0000b' };
    const result = parseForm(bad);
    expect(!result.ok && result.code).toBe('E_BAD_REQUEST');
  });

  it('an old format is converted and then checked', () => {
    const result = parseForm({ id: 'form-000001', title: 'T', questions: [{ id: 'q-000001', type: 'text', label: 'Name' }] });
    expect(result.ok).toBe(true);
    expect(parseForm({ id: 'x', title: 'T' }).ok).toBe(false);
  });

  it('lists every broken rule at once', () => {
    const form = surveyForm();
    const broken = {
      ...form,
      id: 'short',
      title: '',
      status: 'weird',
      revision: -1,
      items: {
        ...form.items,
        'q-000001': { ...question('q-000001'), type: 'mystery', label: '', required: 'yes', dataName: 'Bad Name' },
        'q-000004': { ...question('q-000004', { dataName: 'toppings' }), type: 'checkboxes', options: [{ id: 'x', label: '' }, { id: 'x', label: 'b' }] },
        'q-000005': { ...question('q-000005', { dataName: 'toppings' }), options: [{ id: 'opt-a-0001', label: 'A' }], help: 5 },
        'q-000002': { ...question('q-000002'), condition: { questionId: 5, op: 'weird', values: 'x' } },
      },
    };
    const found = problems(broken);
    for (const expected of [
      'id:pattern', 'title:length', 'status:enum', 'revision:integer',
      'q-000001:type', 'q-000001:label', 'q-000001:required', 'q-000001:dataName',
      'q-000004:options', 'q-000005:dataName-unique', 'q-000005:options', 'q-000005:help', 'q-000002:condition',
    ]) expect(found).toContain(expected);
  });

  it('checks the container: missing root, unknown child, child twice, orphan question, key mismatch', () => {
    const base = withQuestions(emptyForm(), question('q-000001'), question('q-000002'));
    const root = base.items[base.root];
    if (root?.kind !== 'container') throw new Error('setup');
    expect(problems({ ...base, root: 'nope-000001' })).toContain('root:exists');
    expect(problems({ ...base, items: { ...base.items, [base.root]: { ...root, children: ['q-000001', 'gone-000001'] } } })).toEqual(
      expect.arrayContaining(['gone-000001:exists', 'q-000002:orphan']),
    );
    expect(problems({ ...base, items: { ...base.items, [base.root]: { ...root, children: ['q-000001', 'q-000001', 'q-000002'] } } })).toContain('q-000001:duplicate');
    expect(problems({ ...base, items: { ...base.items, 'q-000003': question('q-000009') } })).toContain('q-000003:id');
    expect(problems({ ...base, items: { ...base.items, 'q-000003': 7 } })).toContain('q-000003:type');
    expect(problems({ ...base, items: { ...base.items, 'q-000003': { id: 'q-000003', kind: 'page' } } })).toContain('q-000003:kind');
    expect(problems({ ...base, items: { ...base.items, [base.root]: { ...root, children: 'no' } } })).toContain(`${base.root}:children`);
    expect(problems({ ...base, items: 'no' })).toContain('items:type');
    expect(problems(7)).toEqual(['form:type']);
  });

  it('choice questions need options, text questions must not have them, the description is limited', () => {
    const form = withQuestions(emptyForm(), question('q-000001', { type: 'radio' }), question('q-000002', { type: 'shortText', options: [{ id: 'opt-a-0001', label: 'A', value: 'a' }] }));
    const found = problems({ ...form, description: 'x'.repeat(2001) });
    expect(found).toEqual(expect.arrayContaining(['q-000001:options', 'q-000002:options', 'description:length']));
  });

  function frozenForm(): ReturnType<typeof surveyForm> {
    return {
      ...surveyForm(),
      frozenNames: {
        'q-000001': { dataName: 'enjoy', options: { 'opt-yes-01': 'yes', 'opt-no-001': 'no', 'opt-gone-01': 'maybe' } },
        'q-000005': { dataName: 'mail' },
        'q-000009': { dataName: 'deleted' },
      },
    };
  }

  it('T-FRM-011: a form that keeps its frozen names is fine, deleted questions and options do not matter', () => {
    expect(validateForm(frozenForm())).toEqual([]);
  });

  it('T-FRM-011: a question with another name than the one frozen for its id is refused', () => {
    const form = frozenForm();
    const items = { ...form.items, 'q-000005': question('q-000005', { dataName: 'contact' }) };
    expect(problems({ ...form, items })).toEqual(['items.q-000005.dataName:frozen']);
  });

  it('T-FRM-011: a deleted question that returns with another name is refused', () => {
    const form = withQuestions(frozenForm(), question('q-000009', { dataName: 'other_name' }));
    expect(problems(form)).toEqual(['items.q-000009.dataName:frozen']);
    expect(problems(withQuestions(frozenForm(), question('q-000009', { dataName: 'deleted' })))).toEqual([]);
  });

  it('T-FRM-011: a name frozen for another question cannot be used by a new one', () => {
    const form = withQuestions(frozenForm(), question('q-000010', { dataName: 'deleted' }));
    expect(problems(form)).toEqual(['items.q-000010.dataName:frozen']);
  });

  it('T-FRM-011: an option value frozen for another option of the question, or changed, is refused', () => {
    const form = frozenForm();
    const survey = form.items['q-000001'] as ReturnType<typeof question>;
    const reused = { ...survey, options: [{ id: 'opt-yes-01', label: 'Yes', value: 'yes' }, { id: 'opt-new-001', label: 'Maybe', value: 'maybe' }] };
    expect(problems({ ...form, items: { ...form.items, 'q-000001': reused } })).toEqual(['items.q-000001.options.opt-new-001.value:frozen']);
    const changed = { ...survey, options: [{ id: 'opt-yes-01', label: 'Yes', value: 'oui' }, { id: 'opt-no-001', label: 'No', value: 'no' }] };
    expect(problems({ ...form, items: { ...form.items, 'q-000001': changed } })).toEqual(['items.q-000001.options.opt-yes-01.value:frozen']);
  });

  it('T-FRM-012: option values are required, well formed and unique in their question', () => {
    const opt = (id: string, value?: string): Record<string, string> => ({ id, label: 'x', ...(value === undefined ? {} : { value }) });
    const bad = (options: unknown[]): string[] => problems(withQuestions(emptyForm(), question('q-000001', { type: 'radio', options: options as never })));
    expect(bad([opt('opt-a-0001', 'a')])).toEqual([]);
    expect(bad([opt('opt-a-0001', '18_or_over')])).toEqual([]);
    expect(bad([opt('opt-a-0001')])).toEqual(['q-000001:options']);
    expect(bad([opt('opt-a-0001', 'Not OK')])).toEqual(['q-000001:options']);
    expect(bad([opt('opt-a-0001', '_a')])).toEqual(['q-000001:options']);
    expect(bad([opt('opt-a-0001', 'a'), opt('opt-b-0001', 'a')])).toEqual(['q-000001:options']);
  });

  it('T-FRM-011: frozenNames must have the right shape', () => {
    expect(problems({ ...surveyForm(), frozenNames: 'x' })).toEqual(['frozenNames:frozenNames']);
    expect(problems({ ...surveyForm(), frozenNames: { 'q-000001': { dataName: 'Bad Name' } } })).toEqual(['frozenNames:frozenNames']);
    expect(problems({ ...surveyForm(), frozenNames: { 'q-000001': { dataName: 'ok', options: { 'opt-a-0001': 5 } } } })).toEqual(['frozenNames:frozenNames']);
  });
});

describe('format 2: sections', () => {
  const sectioned = (): ReturnType<typeof emptyForm> => withSection(withQuestions(emptyForm(), question('q-000001')), 'sect-000001', 'About you', question('q-000002'));

  it('T-SCT-001: a section that holds questions is valid, with or without a title', () => {
    expect(problems(sectioned())).toEqual([]);
    expect(problems(withSection(emptyForm(), 'sect-000001', undefined, question('q-000001')))).toEqual([]);
  });

  it('T-SCT-001: a section title has 1 to 200 characters', () => {
    expect(problems(withSection(emptyForm(), 'sect-000001', '', question('q-000001')))).toContain('sect-000001:title');
    expect(problems(withSection(emptyForm(), 'sect-000001', 'x'.repeat(201), question('q-000001')))).toContain('sect-000001:title');
    expect(problems(withSection(emptyForm(), 'sect-000001', 'x'.repeat(200), question('q-000001')))).toEqual([]);
  });

  it('T-SCT-002: a section inside a section is refused with the place of the inner one', () => {
    const form = sectioned();
    const inner = { id: 'sect-000002', kind: 'container' as const, children: [] };
    const outer = form.items['sect-000001'];
    if (outer?.kind !== 'container') throw new Error('setup');
    const nested = { ...form, items: { ...form.items, 'sect-000002': inner, 'sect-000001': { ...outer, children: [...outer.children, 'sect-000002'] } } };
    expect(problems(nested)).toContain('sect-000001:nested');
  });

  it('T-SCT-002: the order of reading expands each section in place', () => {
    const form = withSection(withQuestions(emptyForm(), question('q-000001')), 'sect-000001', 'A', question('q-000002'), question('q-000003'));
    const withTail = withQuestions(form, question('q-000004'));
    expect(orderedQuestionIds(withTail)).toEqual(['q-000001', 'q-000002', 'q-000003', 'q-000004']);
  });

  it('T-SCT-001: 50 sections pass and 51 are E_LIMIT', () => {
    let form = emptyForm();
    for (let i = 1; i <= 50; i++) form = withSection(form, `sect-${String(i).padStart(6, '0')}`, undefined);
    expect(parseForm(form).ok).toBe(true);
    const result = parseForm(withSection(form, 'sect-000051', undefined));
    expect(!result.ok && result.code).toBe('E_LIMIT');
  });

  it('T-SCT-001: the 100 questions count questions in sections too', () => {
    const many = Array.from({ length: 101 }, (_, i) => question(`q-${String(i + 1).padStart(6, '0')}`, { dataName: `n_${i}` }));
    const result = parseForm(withSection(emptyForm(), 'sect-000001', 'All', ...many));
    expect(!result.ok && result.code).toBe('E_LIMIT');
  });

  it('T-SCT-001: a container in no list is refused', () => {
    const form = emptyForm();
    const stray = { ...form, items: { ...form.items, 'sect-000009': { id: 'sect-000009', kind: 'container' as const, children: [] } } };
    expect(problems(stray)).toContain('sect-000009:orphan');
  });
});

describe('format 2: closing date, response limit, choice limits', () => {
  const base = (): ReturnType<typeof emptyForm> => emptyForm();

  it.each(['2028-03-01T17:00:00.000Z', '2000-01-01T00:00:00.000Z', '2099-12-31T23:59:59.000Z'])('T-CLS-006: %s is a good closing date', (closesAt) => {
    expect(problems({ ...base(), closesAt })).toEqual([]);
  });

  it.each(['yesterday', '2028-03-01', '2028-03-01T17:00:00+02:00', '1999-12-31T23:59:59.000Z', '2100-01-01T00:00:01.000Z', '2028-02-31T10:00:00.000Z', 5, null])('T-CLS-006: %j is refused as a closing date', (closesAt) => {
    expect(problems({ ...base(), closesAt })).toContain('closesAt:closesAt');
  });

  it.each([1, 200, 10000])('T-CLS-006: a limit of %i is good', (maxAnswers) => {
    expect(problems({ ...base(), maxAnswers })).toEqual([]);
  });

  it.each([0, -1, 10001, 1.5, '5', null])('T-CLS-006: %j is refused as a limit', (maxAnswers) => {
    expect(problems({ ...base(), maxAnswers })).toContain('maxAnswers:maxAnswers');
  });

  const boxes = (extra: Record<string, unknown>, type = 'checkboxes'): unknown =>
    withQuestions(base(), question('q-000001', { type: type as 'checkboxes', options: [1, 2, 3].map((n) => ({ id: `opt-${n}-0001`, label: `O${n}`, value: `o${n}` })), ...extra }));

  it('T-TYP-003: min and max choices inside the number of options are good', () => {
    expect(problems(boxes({ minChoices: 1, maxChoices: 3 }))).toEqual([]);
    expect(problems(boxes({ minChoices: 2 }))).toEqual([]);
    expect(problems(boxes({ maxChoices: 2 }))).toEqual([]);
  });

  it.each([{ minChoices: 0 }, { minChoices: 4 }, { maxChoices: 4 }, { maxChoices: 1.5 }, { minChoices: 3, maxChoices: 2 }, { minChoices: '1' }])('T-TYP-003: %j is refused', (extra) => {
    expect(problems(boxes(extra))).toContain('q-000001:choiceLimits');
  });

  it('T-TYP-003: a radio question has no choice limits', () => {
    expect(problems(boxes({ maxChoices: 1 }, 'radio'))).toContain('q-000001:choiceLimits');
  });
});

describe('limits on text questions (F-LIM-01, F-LIM-03)', () => {
  const formWith = (type: 'shortText' | 'longText' | 'email' | 'radio' | 'checkboxes', extra: Record<string, unknown>): unknown => {
    const options = type === 'radio' || type === 'checkboxes' ? { options: [{ id: 'opt-1-0001', label: 'A', value: 'a' }, { id: 'opt-2-0001', label: 'B', value: 'b' }] } : {};
    return withQuestions(emptyForm(), question('q-000001', { type, ...options, ...extra }));
  };
  const onQuestion = (form: unknown): string[] => problems(form).filter((p) => p.startsWith('q-000001'));

  it.each([
    ['shortText', { minLength: 3, maxLength: 100 }],
    ['shortText', { maxLength: 500 }],
    ['shortText', { minLength: 1 }],
    ['longText', { minLength: 10, maxLength: 5000 }],
  ] as const)('T-LIM-001: %s with %j is valid', (type, extra) => {
    expect(problems(formWith(type, extra))).toEqual([]);
    expect(parseForm(formWith(type, extra)).ok).toBe(true);
  });

  it.each([
    ['shortText', { maxLength: 501 }],
    ['shortText', { minLength: 501 }],
    ['shortText', { minLength: 10, maxLength: 5 }],
    ['shortText', { maxLength: 0 }],
    ['shortText', { minLength: 2.5 }],
    ['shortText', { maxLength: '10' }],
    ['longText', { maxLength: 5001 }],
  ] as const)('T-LIM-001: %s with %j is refused at the question', (type, extra) => {
    expect(onQuestion(formWith(type, extra)).length).toBeGreaterThan(0);
    expect(parseForm(formWith(type, extra)).ok).toBe(false);
  });

  it.each(['email', 'radio', 'checkboxes'] as const)('T-LIM-001: a %s question with minLength or maxLength is refused', (type) => {
    expect(onQuestion(formWith(type, { minLength: 1 })).length).toBeGreaterThan(0);
    expect(onQuestion(formWith(type, { maxLength: 10 })).length).toBeGreaterThan(0);
  });

  it('T-LIM-004: a form made with Part 1, with no limits at all, is valid', () => {
    expect(problems(surveyForm())).toEqual([]);
    expect(problems(formWith('shortText', {}))).toEqual([]);
  });
});
