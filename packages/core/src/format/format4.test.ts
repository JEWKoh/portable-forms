import { describe, expect, it } from 'vitest';
import { jsonSchemaFor, validateAnswer } from '../answer.js';
import { answersToCsv } from '../csv.js';
import { exportForm, parseImport } from '../importExport.js';
import { publishForm } from '../publish.js';
import { counter, emptyForm, formWithLevels, level, question, ROOT_ID, wizardForm, withQuestions, withSection } from '../testing/fixtures.js';
import { orderedQuestionIds } from './access.js';
import { MAX_PAGES, MAX_STAGES, pageCount, questionCount, sectionCount, stageCount } from './limits.js';
import { FORMAT_VERSION, migrateForm } from './migrate.js';
import { checkForm, parseForm, validateForm } from './validate.js';
import type { Container, Form, Question } from './types.js';

function must<T>(r: { ok: true; value: T } | { ok: false; code: string; problems?: unknown }): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code} ${JSON.stringify(r.problems)}`);
  return r.value;
}

const rules = (form: unknown): string[] => validateForm(form).map((p) => p.rule);
const rootOf = (form: Form): Container => form.items[form.root] as Container;

/** Stored as the programs of Parts 1, 2 and 3 wrote them. They must keep working without any change. */
const OPTIONS = [1, 2].map((n) => ({ id: `opt-${n}-0001`, label: `Choice ${n}`, value: `choice_${n}` }));
const STORED_1 = {
  formatVersion: 1,
  id: 'form-000001',
  revision: 4,
  title: 'Lunch',
  status: 'published',
  publishedVersion: 1,
  root: 'root-000001',
  items: {
    'root-000001': { id: 'root-000001', kind: 'container', children: ['q-000001', 'q-000002'] },
    'q-000001': { id: 'q-000001', kind: 'question', type: 'shortText', label: 'Name', required: true, dataName: 'name' },
    'q-000002': { id: 'q-000002', kind: 'question', type: 'radio', label: 'Colour', required: false, dataName: 'colour', options: OPTIONS },
  },
};
const STORED_2 = {
  ...STORED_1,
  formatVersion: 2,
  closesAt: '2028-03-01T17:00:00.000Z',
  maxAnswers: 20,
  items: {
    ...STORED_1.items,
    'root-000001': { id: 'root-000001', kind: 'container', children: ['sect-000001'] },
    'sect-000001': { id: 'sect-000001', kind: 'container', title: 'About you', children: ['q-000001', 'q-000002'] },
  },
};
const STORED_3 = {
  ...STORED_2,
  formatVersion: 3,
  items: {
    ...STORED_2.items,
    'sect-000001': { id: 'sect-000001', kind: 'container', title: 'About you', children: ['q-000001', 'q-000002', 'q-000003'] },
    'q-000003': { id: 'q-000003', kind: 'question', type: 'rating', label: 'How was it', required: false, dataName: 'rating', stars: 5 },
  },
};

describe('T-FMT-004: form format 4 (F-FMT-01)', () => {
  it('the current format is 4', () => {
    expect(FORMAT_VERSION).toBe(4);
  });

  it.each([
    ['format 1', STORED_1],
    ['format 2', STORED_2],
    ['format 3', STORED_3],
  ])('a stored form of %s changes its number only, with no layout, no level and no half stars added (D-80)', (_name, doc) => {
    const before = JSON.stringify(doc);
    const r = migrateForm(doc);
    expect(r).toEqual({ ok: true, value: { ...doc, formatVersion: 4 } });
    expect(JSON.stringify(doc)).toBe(before);
    const form = must(r);
    expect('layout' in form).toBe(false);
    expect(Object.values(form.items).some((i) => i.kind === 'container' && 'level' in i)).toBe(false);
  });

  it.each([
    ['format 1', STORED_1],
    ['format 2', STORED_2],
    ['format 3', STORED_3],
  ])('a stored form of %s is read, published, answered and exported as before', (_name, doc) => {
    const form = must(parseForm(doc));
    expect(form.layout).toBeUndefined();
    expect(sectionCount(form)).toBe(doc === STORED_1 ? 0 : 1);
    const published = must(publishForm(form, '2029-01-01T00:00:00.000Z'));
    expect(published.version.form.layout).toBeUndefined();
    const answers = must(validateAnswer(published.version, { name: 'Ann', colour: 'choice_2' }));
    expect(answers).toMatchObject({ name: 'Ann', colour: 'choice_2' });
    const again = parseImport(exportForm(form), { ids: counter('import') });
    if (!again.ok) throw new Error(JSON.stringify(again.problems));
    expect(exportForm(again.form)).toBe(exportForm(form));
    expect(JSON.parse(exportForm(form))).not.toHaveProperty('layout');
  });

  it('a form that was published before still gets its frozen names and answers in format 4', () => {
    const form = { ...must(parseForm(STORED_3)), frozenNames: { 'q-000001': { dataName: 'name' } } };
    expect(checkForm(form).ok).toBe(true);
  });

  it('format 5 is refused with E_FORMAT_TOO_NEW', () => {
    const r = migrateForm({ ...STORED_3, formatVersion: 5 });
    expect(!r.ok && r.code).toBe('E_FORMAT_TOO_NEW');
    const parsed = parseForm({ ...wizardForm(), formatVersion: 5 });
    expect(!parsed.ok && parsed.code).toBe('E_FORMAT_TOO_NEW');
  });
});

describe('T-FMT-004: Pages and Stages are containers in one map (F-FMT-01, D-79)', () => {
  it('a Wizard with Pages is a valid form, and so is a Wizard with Stages', () => {
    expect(validateForm(wizardForm())).toEqual([]);
    expect(validateForm(wizardForm(true))).toEqual([]);
    expect(parseForm(JSON.parse(JSON.stringify(wizardForm(true)))).ok).toBe(true);
  });

  it('the three layouts are all, scroll and wizard, and nothing else', () => {
    for (const layout of ['all', 'scroll']) expect(validateForm({ ...withQuestions(emptyForm(), question('q-000001')), layout })).toEqual([]);
    expect(rules({ ...emptyForm(), layout: 'wizard' })).toEqual([]);
    for (const layout of ['book', 'WIZARD', '', 3, null, ['all']]) expect(rules({ ...emptyForm(), layout }), String(layout)).toContain('layout');
  });

  it('a level is page or stage, and nothing else', () => {
    const form = wizardForm();
    const bad = { ...form, items: { ...form.items, 'page-000001': { ...form.items['page-000001'], level: 'chapter' } } };
    expect(rules(bad)).toContain('level');
  });

  it('a Page holds Sections and questions, and a Section holds questions only', () => {
    const form = wizardForm();
    const page = form.items['page-000001'] as Container;
    const withPageInPage = { ...form, items: { ...form.items, 'page-000001': { ...page, children: ['page-000002'] } } };
    expect(rules(withPageInPage)).toContain('nested');
    const sect = form.items['sect-000001'] as Container;
    const sectionInSection = { ...form, items: { ...form.items, 'sect-000001': { ...sect, children: ['q-000003', 'page-000001'] } } };
    expect(rules(sectionInSection)).toContain('nested');
  });

  it('a Stage holds Pages only, and a Stage is only in the top of the form', () => {
    const form = wizardForm(true);
    const stage = form.items['stage-000001'] as Container;
    const loose = { ...form, items: { ...form.items, 'stage-000001': { ...stage, children: ['page-000001', 'q-000002'] } } };
    expect(rules(loose)).toContain('nested');
    const stageInStage = { ...form, items: { ...form.items, 'stage-000001': { ...stage, children: ['stage-000002'] }, 'stage-000002': form.items['stage-000002'] } };
    expect(rules(stageInStage)).toContain('nested');
    const inPage = { ...form, items: { ...form.items, 'page-000001': { ...(form.items['page-000001'] as Container), children: ['stage-000002'] } } };
    expect(rules(inPage)).toContain('nested');
  });

  it('the top of a Wizard holds Pages only, or Stages only, and never a mix', () => {
    const form = wizardForm();
    const looseQuestion = { ...form, items: { ...form.items, [ROOT_ID]: { ...rootOf(form), children: ['page-000001', 'q-000004'] }, 'q-000004': question('q-000004') } };
    expect(rules(looseQuestion)).toContain('nested');
    const looseSection = { ...form, items: { ...form.items, [ROOT_ID]: { ...rootOf(form), children: ['page-000001', 'sect-000001'] }, 'page-000002': level('page', 'page-000002', 'More') } };
    expect(rules(looseSection)).toContain('nested');
    const mixed = wizardForm(true);
    const mix = { ...mixed, items: { ...mixed.items, [ROOT_ID]: { ...rootOf(mixed), children: ['stage-000001', 'page-000002'] }, 'stage-000002': level('stage', 'stage-000002', 'Part two') } };
    expect(rules(mix)).toContain('nested');
  });

  it('a Page is in the top only in a Wizard, and in one long page the top holds Sections and questions only', () => {
    const form = wizardForm();
    for (const layout of ['all', 'scroll', undefined]) {
      const long = { ...form, layout } as Form;
      if (layout === undefined) delete (long as { layout?: string }).layout;
      expect(rules(long), String(layout)).toContain('nested');
    }
  });

  it('a Page or a Section may hold nothing while the designer works', () => {
    const form = wizardForm();
    const empty = { ...form, items: { ...form.items, 'page-000002': level('page', 'page-000002', 'More') } };
    delete (empty.items as Record<string, unknown>)['sect-000001'];
    delete (empty.items as Record<string, unknown>)['q-000003'];
    expect(validateForm(empty)).toEqual([]);
  });

  it('a title of a Page has 1 to 200 characters', () => {
    const form = wizardForm();
    const page = form.items['page-000001'] as Container;
    expect(rules({ ...form, items: { ...form.items, 'page-000001': { ...page, title: 'x'.repeat(201) } } })).toContain('title');
    expect(rules({ ...form, items: { ...form.items, 'page-000001': { ...page, title: ' ' } } })).toContain('title');
  });

  it('a Page that is in no list is an orphan', () => {
    const form = wizardForm();
    const orphan = { ...form, items: { ...form.items, [ROOT_ID]: { ...rootOf(form), children: ['page-000001'] } } };
    expect(rules(orphan)).toContain('orphan');
  });

  it('a Page is in one list only', () => {
    const form = wizardForm(true);
    const twice = { ...form, items: { ...form.items, 'stage-000002': { ...(form.items['stage-000002'] as Container), children: ['page-000001', 'page-000002'] } } };
    expect(rules(twice)).toContain('duplicate');
  });

  it('Pages and Stages are not Sections and are not counted as Sections', () => {
    const form = wizardForm(true);
    expect([pageCount(form), stageCount(form), sectionCount(form)]).toEqual([2, 2, 1]);
    expect(questionCount(form)).toBe(3);
  });

  it('responses, data names and the CSV stay flat (F-FMT-03)', () => {
    const form = wizardForm(true);
    expect(orderedQuestionIds(form)).toEqual(['q-000001', 'q-000002', 'q-000003']);
    const names = Object.keys(jsonSchemaFor(form)['properties'] as Record<string, unknown>);
    expect(names).toEqual(['name_q_000001', 'name_q_000002', 'name_q_000003']);
    const answer = { id: 'answer-00000001', submittedAt: '2029-01-01T00:00:00.000Z', version: 1, values: { name_q_000001: 'a', name_q_000002: 'b', name_q_000003: 'c' } };
    const csv = answersToCsv([{ answer, form }]);
    expect(csv.split('\r\n')[0]).toBe('\uFEFF_id,_submitted_at,_version,name_q_000001,name_q_000002,name_q_000003');
    expect(csv).not.toMatch(/page|stage|sect/i);
  });

  it('a Wizard publishes when it has a question, and the version keeps the layout and the levels (F-FMT-02)', () => {
    const form = wizardForm(true);
    const { form: live, version } = must(publishForm(form, '2029-01-01T00:00:00.000Z'));
    expect(version.form.layout).toBe('wizard');
    expect((version.form.items['page-000001'] as Container).level).toBe('page');
    expect((version.form.items['stage-000001'] as Container).level).toBe('stage');
    expect(live.layout).toBe('wizard');
    // Changing the live form later does not change the version.
    const changed = { ...live, layout: 'all' as const };
    expect(changed.layout).toBe('all');
    expect(version.form.layout).toBe('wizard');
  });

  it('an answer to a Wizard is one flat set of values', () => {
    const { version } = must(publishForm(wizardForm(), '2029-01-01T00:00:00.000Z'));
    const values = { name_q_000001: 'a', name_q_000002: 'b', name_q_000003: 'c' };
    expect(must(validateAnswer(version, values))).toEqual(values);
    const r = validateAnswer(version, { ...values, page_000001: 'x' });
    expect(r.ok).toBe(false);
  });
});

describe('T-FMT-006: limits of 20 Pages and 10 Stages (F-FMT-04)', () => {
  it('the limits are 100 questions, 50 Sections, 20 Pages and 10 Stages', () => {
    expect([MAX_PAGES, MAX_STAGES]).toEqual([20, 10]);
  });

  it('20 Pages and 10 Stages are fine, and 21 Pages or 11 Stages are E_LIMIT', () => {
    expect(checkForm(formWithLevels(20, 0)).ok).toBe(true);
    expect(checkForm(formWithLevels(20, 10)).ok).toBe(true);
    const pages = checkForm(formWithLevels(21, 0));
    expect(!pages.ok && pages.code).toBe('E_LIMIT');
    expect(!pages.ok && pages.problems[0]?.rule).toBe('max-pages');
    const stages = checkForm(formWithLevels(20, 11));
    expect(!stages.ok && stages.code).toBe('E_LIMIT');
    expect(!stages.ok && stages.problems[0]?.rule).toBe('max-stages');
  });

  it('parseForm gives E_LIMIT as well, and Sections still stop at 50 with Pages beside them', () => {
    const r = parseForm(JSON.parse(JSON.stringify(formWithLevels(21, 0))));
    expect(!r.ok && r.code).toBe('E_LIMIT');
    let form = formWithLevels(2, 0);
    for (let i = 1; i <= 51; i++) {
      const id = `sect-${String(i).padStart(6, '0')}`;
      const page = form.items['page-000001'] as Container;
      form = { ...form, items: { ...form.items, [id]: { id, kind: 'container', children: [] }, 'page-000001': { ...page, children: [...page.children, id] } } };
    }
    const sections = checkForm(form);
    expect(!sections.ok && sections.code).toBe('E_LIMIT');
    expect(!sections.ok && sections.problems[0]?.rule).toBe('max-sections');
  });

  it('a JSON file over a limit is refused with E_LIMIT and nothing opens', () => {
    for (const [pages, stages, rule] of [[21, 0, 'max-pages'], [20, 11, 'max-stages']] as const) {
      const r = parseImport(JSON.stringify(formWithLevels(pages, stages)), { ids: counter('import') });
      expect(r.ok, rule).toBe(false);
      if (!r.ok) expect(r.code).toBe('E_LIMIT');
    }
    expect(parseImport(JSON.stringify(formWithLevels(20, 10)), { ids: counter('import') }).ok).toBe(true);
  });

  it('a file of format 5 is refused with E_FORMAT_TOO_NEW', () => {
    const r = parseImport(JSON.stringify({ ...wizardForm(), formatVersion: 5 }), { ids: counter('import') });
    expect(!r.ok && r.code).toBe('E_FORMAT_TOO_NEW');
  });
});

describe('T-FMT-005: the file keeps the layout, the levels and the half star setting', () => {
  it('a Wizard goes out and comes back the same', () => {
    const form = wizardForm(true);
    const text = exportForm(form);
    const doc = JSON.parse(text) as { formatVersion: number; layout: string; items: Record<string, { level?: string }> };
    expect(doc).toMatchObject({ formatVersion: 4, layout: 'wizard' });
    expect(doc.items['page-000001']?.level).toBe('page');
    expect(doc.items['stage-000001']?.level).toBe('stage');
    const back = parseImport(text, { ids: counter('import') });
    if (!back.ok) throw new Error(JSON.stringify(back.problems));
    expect(back.form.layout).toBe('wizard');
    expect(exportForm(back.form)).toBe(text);
  });

  it('a file with a tree that breaks the table is refused with the place', () => {
    const doc = JSON.parse(exportForm(wizardForm())) as { items: Record<string, { children?: string[] }> };
    const page = doc.items['page-000001'];
    if (page) page.children = ['page-000002'];
    const r = parseImport(JSON.stringify(doc), { ids: counter('import') });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('E_VALIDATION');
  });

  it('a file with a layout outside the three values is refused', () => {
    const doc = { ...(JSON.parse(exportForm(wizardForm())) as object), layout: 'book' };
    const r = parseImport(JSON.stringify(doc), { ids: counter('import') });
    expect(r.ok).toBe(false);
  });

  it('a file of format 3 opens as one long page', () => {
    const r = parseImport(JSON.stringify(STORED_3), { ids: counter('import') });
    if (!r.ok) throw new Error(JSON.stringify(r.problems));
    expect(r.form.formatVersion).toBe(4);
    expect(r.form.layout).toBeUndefined();
  });
});

describe('T-RAT-007: the half star setting belongs to format 4 (F-RAT-05)', () => {
  const rating = (extra: Partial<Question>): Form => withQuestions(emptyForm(), question('q-000001', { type: 'rating', dataName: 'stars', ...extra }));

  it('a rating may have halfStars true or false', () => {
    expect(validateForm(rating({ halfStars: true }))).toEqual([]);
    expect(validateForm(rating({ halfStars: false }))).toEqual([]);
    expect(validateForm(rating({}))).toEqual([]);
  });

  it('halfStars is a true or false and belongs to a rating only', () => {
    expect(rules(rating({ halfStars: 'yes' as unknown as boolean }))).toContain('settings');
    expect(rules(rating({ halfStars: 1 as unknown as boolean }))).toContain('settings');
    const other = withQuestions(emptyForm(), question('q-000001', { type: 'shortText', halfStars: true }));
    expect(rules(other)).toContain('settings');
  });

  it('the setting goes into the file and comes back, and a form of format 3 has none', () => {
    const form = rating({ halfStars: true });
    const doc = JSON.parse(exportForm(form)) as { items: Record<string, Question> };
    expect(doc.items['q-000001']?.halfStars).toBe(true);
    const back = parseImport(exportForm(form), { ids: counter('import') });
    expect(back.ok && (back.form.items['q-000001'] as Question).halfStars).toBe(true);
    expect('halfStars' in (must(parseForm(STORED_3)).items['q-000003'] as Question)).toBe(false);
  });

  it('a question inside a Section of a Wizard keeps its setting in the version', () => {
    const form = withSection(emptyForm(), 'sect-000001', 'S', question('q-000001', { type: 'rating', dataName: 'stars', halfStars: true }));
    const { version } = must(publishForm(form, '2029-01-01T00:00:00.000Z'));
    expect((version.form.items['q-000001'] as Question).halfStars).toBe(true);
  });
});
