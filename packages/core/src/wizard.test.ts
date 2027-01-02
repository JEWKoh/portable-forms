import { describe, expect, it } from 'vitest';
import { visibleItems } from './conditions.js';
import type { Container, Form } from './format/types.js';
import { emptyForm, formWithCount, info, level, question, ROOT_ID, wizardForm } from './testing/fixtures.js';
import { pageAfter, pageBefore, REVIEW_STEP_ID, stageCompletedBy, stepOf, stepText, wizardPages, wizardSteps, wizardStages } from './wizard.js';

const shownOf = (form: Form, answers: Record<string, string> = {}): string[] => visibleItems(form, answers);

describe('T-WIZ-002: the steps of a Wizard (F-WIZ-01, F-WIZ-02)', () => {
  it('the Pages are the steps, each with the shown questions inside it and inside its Sections', () => {
    const form = wizardForm();
    expect(wizardPages(form, shownOf(form))).toEqual([
      { id: 'page-000001', title: 'Your details', questionIds: ['q-000001', 'q-000002'] },
      { id: 'page-000002', title: 'More', questionIds: ['q-000003'] },
    ]);
  });

  it('a Page knows its Stage, and the Stages come in order with their Pages', () => {
    const form = wizardForm(true);
    const pages = wizardPages(form, shownOf(form));
    expect(pages.map((p) => [p.id, p.stageId, p.stageTitle])).toEqual([
      ['page-000001', 'stage-000001', 'Part one'],
      ['page-000002', 'stage-000002', 'Part two'],
    ]);
    expect(wizardStages(pages)).toEqual([
      { id: 'stage-000001', title: 'Part one', pageIds: ['page-000001'] },
      { id: 'stage-000002', title: 'Part two', pageIds: ['page-000002'] },
    ]);
  });

  it('a Page with no shown question is not a step, so a hidden Page is not counted', () => {
    const base = wizardForm();
    const radio = question('q-000001', { type: 'radio', label: 'Go on?', dataName: 'go', options: [{ id: 'opt-yes-01', label: 'Yes', value: 'yes' }, { id: 'opt-no-001', label: 'No', value: 'no' }] });
    const form: Form = {
      ...base,
      items: { ...base.items, 'q-000001': radio, 'q-000002': { ...question('q-000002'), condition: { questionId: 'q-000001', op: 'oneOf', values: ['opt-yes-01'] } }, 'q-000003': { ...question('q-000003'), condition: { questionId: 'q-000001', op: 'oneOf', values: ['opt-yes-01'] } } },
    };
    expect(wizardPages(form, shownOf(form, { go: 'no' })).map((p) => p.id)).toEqual(['page-000001']);
    expect(wizardPages(form, shownOf(form, { go: 'yes' })).map((p) => p.id)).toEqual(['page-000001', 'page-000002']);
  });

  it('a Page with no title is called Page and its place among all the Pages', () => {
    const base = wizardForm();
    const page = { ...level('page', 'page-000002', 'x', 'sect-000001') } as Record<string, unknown>;
    delete page['title'];
    const form = { ...base, items: { ...base.items, 'page-000002': page } } as unknown as Form;
    expect(wizardPages(form, shownOf(form)).map((p) => p.title)).toEqual(['Your details', 'Page 2']);
  });

  it('a form that is not a Wizard has no steps', () => {
    expect(wizardPages(formWithCount(3), ['q-000001'])).toEqual([]);
    expect(wizardPages({ ...emptyForm(), items: { [ROOT_ID]: { id: ROOT_ID, kind: 'container', children: [] } } }, [])).toEqual([]);
  });

  it('the step is in words, counted from 1', () => {
    expect(stepText(0, 4)).toBe('Step 1 of 4');
    expect(stepText(1, 4)).toBe('Step 2 of 4');
  });

  it('the place of the open Page, and the first Page for an id that is not a step', () => {
    const form = wizardForm();
    const pages = wizardPages(form, shownOf(form));
    expect(stepOf(pages, 'page-000002')).toEqual({ index: 1, count: 2 });
    expect(stepOf(pages, 'page-gone-01')).toEqual({ index: 0, count: 2 });
    expect(stepOf(pages, undefined)).toEqual({ index: 0, count: 2 });
  });

  it('the Page after and the Page before, none at the ends', () => {
    const form = wizardForm();
    const pages = wizardPages(form, shownOf(form));
    expect(pageAfter(pages, 'page-000001')?.id).toBe('page-000002');
    expect(pageAfter(pages, 'page-000002')).toBeUndefined();
    expect(pageBefore(pages, 'page-000002')?.id).toBe('page-000001');
    expect(pageBefore(pages, 'page-000001')).toBeUndefined();
  });

  it('a Stage is completed when the person leaves its last shown Page forward', () => {
    const form = wizardForm(true);
    const pages = wizardPages(form, shownOf(form));
    expect(stageCompletedBy(pages, 'page-000001', 'page-000002')).toBe('stage-000001');
    expect(stageCompletedBy(pages, 'page-000002', undefined)).toBe('stage-000002');
  });

  it('a Stage with two Pages is not completed by the move inside it', () => {
    const base = wizardForm(true);
    const items = { ...base.items, 'q-000004': question('q-000004'), 'page-000003': level('page', 'page-000003', 'Third', 'q-000004'), 'stage-000001': level('stage', 'stage-000001', 'Part one', 'page-000001', 'page-000003') };
    const form = { ...base, items } as Form;
    const pages = wizardPages(form, ['q-000001', 'q-000002', 'q-000003', 'q-000004']);
    expect(pages.map((p) => p.id)).toEqual(['page-000001', 'page-000003', 'page-000002']);
    expect(stageCompletedBy(pages, 'page-000001', 'page-000003')).toBeUndefined();
    expect(stageCompletedBy(pages, 'page-000003', 'page-000002')).toBe('stage-000001');
  });
});

describe('T-RVW-001: the Page to check answers is the last step, and it counts (F-RVW-01, D-86)', () => {
  it('a Wizard of two Pages has three steps, the last one is the review', () => {
    const form = wizardForm();
    const steps = wizardSteps(form, shownOf(form));
    expect(steps.map((p) => p.id)).toEqual(['page-000001', 'page-000002', REVIEW_STEP_ID]);
    expect(steps[2]).toMatchObject({ review: true, questionIds: [], title: 'Check your answers' });
    expect(stepOf(steps, REVIEW_STEP_ID)).toEqual({ index: 2, count: 3 });
    expect(stepText(2, 3)).toBe('Step 3 of 3');
  });

  it('three Pages with the review read Step 1 of 4 to Step 4 of 4', () => {
    const base = wizardForm();
    const items = { ...base.items, 'q-000004': question('q-000004'), 'page-000003': level('page', 'page-000003', 'Third', 'q-000004'), [ROOT_ID]: { id: ROOT_ID, kind: 'container' as const, children: ['page-000001', 'page-000002', 'page-000003'] } };
    const form = { ...base, items } as Form;
    const steps = wizardSteps(form, shownOf(form));
    expect(steps).toHaveLength(4);
    expect(stepText(stepOf(steps, 'page-000001').index, steps.length)).toBe('Step 1 of 4');
    expect(stepText(stepOf(steps, REVIEW_STEP_ID).index, steps.length)).toBe('Step 4 of 4');
  });

  it('review false leaves it out, and review true or missing keeps it', () => {
    const form = wizardForm();
    expect(wizardSteps({ ...form, review: false }, shownOf(form)).map((p) => p.id)).toEqual(['page-000001', 'page-000002']);
    expect(wizardSteps({ ...form, review: true }, shownOf(form))).toHaveLength(3);
  });

  it('a form that is not a Wizard, or a Wizard with nothing shown, has no steps at all', () => {
    expect(wizardSteps(formWithCount(3), ['q-000001'])).toEqual([]);
    expect(wizardSteps(wizardForm(), [])).toEqual([]);
  });

  it('a hidden Page is still not counted, and the review follows the answer', () => {
    const base = wizardForm();
    const radio = question('q-000001', { type: 'radio', label: 'Go on?', dataName: 'go', options: [{ id: 'opt-yes-01', label: 'Yes', value: 'yes' }, { id: 'opt-no-001', label: 'No', value: 'no' }] });
    const form: Form = { ...base, items: { ...base.items, 'q-000001': radio, 'q-000002': { ...question('q-000002'), condition: { questionId: 'q-000001', op: 'oneOf', values: ['opt-yes-01'] } }, 'q-000003': { ...question('q-000003'), condition: { questionId: 'q-000001', op: 'oneOf', values: ['opt-yes-01'] } } } };
    expect(wizardSteps(form, shownOf(form, { go: 'no' })).map((p) => p.id)).toEqual(['page-000001', REVIEW_STEP_ID]);
    expect(wizardSteps(form, shownOf(form, { go: 'yes' })).map((p) => p.id)).toEqual(['page-000001', 'page-000002', REVIEW_STEP_ID]);
  });

  it('the last Stage is completed when the person goes on to the review', () => {
    const form = wizardForm(true);
    const steps = wizardSteps(form, shownOf(form));
    expect(wizardStages(steps).map((s) => s.pageIds)).toEqual([['page-000001'], ['page-000002']]);
    expect(stageCompletedBy(steps, 'page-000002', REVIEW_STEP_ID)).toBe('stage-000002');
    expect(pageAfter(steps, 'page-000002')?.id).toBe(REVIEW_STEP_ID);
    expect(pageAfter(steps, REVIEW_STEP_ID)).toBeUndefined();
  });
});

describe('T-INF-001: a Page that holds only an information text is a step (F-INF-01, D-92)', () => {
  it('counts when the text is shown, and not when the Page is hidden', () => {
    const base = wizardForm();
    const items = { ...base.items, 'info-000001': info('info-000001', 'Bring your card.'), 'page-000003': level('page', 'page-000003', 'Before you start', 'info-000001'), [ROOT_ID]: { id: ROOT_ID, kind: 'container' as const, children: ['page-000003', 'page-000001', 'page-000002'] } };
    const form = { ...base, items } as Form;
    const steps = wizardPages(form, shownOf(form));
    expect(steps.map((p) => p.id)).toEqual(['page-000003', 'page-000001', 'page-000002']);
    expect(steps[0]).toMatchObject({ title: 'Before you start', questionIds: [] });
    const hidden = { ...form, items: { ...form.items, 'page-000003': { ...(form.items['page-000003'] as Container), condition: { questionId: 'q-000001', op: 'given' as const } } } } as Form;
    expect(wizardPages(hidden, shownOf(hidden)).map((p) => p.id)).toEqual(['page-000001', 'page-000002']);
  });

  it('an information text inside a Section of a Page counts too', () => {
    const base = wizardForm();
    const items = { ...base.items, 'info-000001': info('info-000001', 'Note.'), 'sect-000002': { id: 'sect-000002', kind: 'container' as const, title: 'Notes', children: ['info-000001'] }, 'page-000003': level('page', 'page-000003', 'Notes', 'sect-000002'), [ROOT_ID]: { id: ROOT_ID, kind: 'container' as const, children: ['page-000001', 'page-000002', 'page-000003'] } };
    const form = { ...base, items } as Form;
    expect(wizardPages(form, shownOf(form)).map((p) => p.id)).toEqual(['page-000001', 'page-000002', 'page-000003']);
  });
});
