import { describe, expect, it } from 'vitest';
import { checkForm, parseForm } from '../format/validate.js';
import { exportForm } from '../importExport.js';
import { orderedQuestionIds, getQuestion } from '../format/access.js';
import type { Form } from '../format/types.js';
import { MAX_QUESTIONS } from '../format/limits.js';
import { CHECK } from './recognise.js';
import { acceptField, acceptTable, addField, changeField, mergeWithNext, openChecks, problemOf, removeField, removeTable, reviewToForm, splitField, startReview, type Review } from './review.js';
import type { Scan, ScanField } from './types.js';

const questionsInOrder = (form: Form) => orderedQuestionIds(form).map((q) => getQuestion(form, q));
const counter = (): (() => string) => {
  let n = 0;
  return () => `id-${String(++n).padStart(8, '0')}`;
};
const field = (label: string, more: Partial<ScanField> = {}): ScanField => ({ page: 1, box: { x: 10, y: 10, w: 100, h: 20 }, type: 'shortText', label, required: false, checks: [], ...more });
const scan = (fields: ScanField[], more: Partial<Scan> = {}): Scan => ({ title: 'Lunch order', tables: [], fields, unused: [], ...more });
const review = (fields: ScanField[], more: Partial<Scan> = {}): Review => startReview(scan(fields, more), counter());
const id = (r: Review, i: number): string => r.fields[i]?.id ?? '';
const labels = (r: Review): string[] => r.fields.map((f) => f.label);

describe('T-SCN-012: the review', () => {
  it('only what is doubtful waits for a person, and accepting it closes it', () => {
    let r = review([field('Name'), field('Email', { checks: [CHECK.star] })]);
    expect(openChecks(r)).toBe(1);
    r = acceptField(r, id(r, 1));
    expect(openChecks(r)).toBe(0);
  });

  it('a question without a text, or a choice without options, cannot be accepted', () => {
    const r = review([field(''), field('Dish', { type: 'radio', options: ['Rice'] }), field('Extras', { type: 'checkboxes', options: ['Egg', ''] })]);
    expect(r.fields.map((f) => f.checked)).toEqual([false, false, false]);
    for (const f of r.fields) expect(acceptField(r, f.id).fields.find((x) => x.id === f.id)?.checked).toBe(false);
  });

  it('every sentence has 5 to 12 words and no full stop', () => {
    const many = Array.from({ length: 51 }, (_, i) => `Option ${i}`);
    const sentences = [problemOf(field('')), problemOf(field('x'.repeat(201))), ...[['a', ''], ['a'], many, ['a', 'x'.repeat(201)]].map((options) => problemOf(field('Dish', { type: 'radio', options })))];
    for (const s of sentences) {
      expect(s).toBeDefined();
      expect(s?.split(' ').length).toBeGreaterThanOrEqual(5);
      expect(s?.split(' ').length).toBeLessThanOrEqual(12);
      expect(s).not.toMatch(/\.$/);
    }
  });

  it('a change that breaks a question opens it again, and a kind without options drops them', () => {
    let r = review([field('Dish', { type: 'radio', options: ['Rice', 'Soup'] })]);
    r = changeField(r, id(r, 0), { label: ' ' });
    expect(openChecks(r)).toBe(1);
    r = changeField(r, id(r, 0), { label: 'Dish', type: 'shortText' });
    expect(r.fields[0]).not.toHaveProperty('options');
  });

  it('two halves of a name become Name, and other questions keep both texts (F-SCN-04)', () => {
    const names = review([field('Given name', { nameWithNext: true, checks: [CHECK.name] }), field('Family name', { required: true })]);
    const merged = mergeWithNext(names, id(names, 0));
    expect(merged.fields).toHaveLength(1);
    expect(merged.fields[0]).toMatchObject({ label: 'Name', required: true, checks: [], checked: false });
    const dishes = review([field('Dish', { type: 'radio', options: ['Rice', 'Soup'] }), field('or', { type: 'radio', options: ['Soup', 'Salad'] })]);
    expect(mergeWithNext(dishes, id(dishes, 0)).fields[0]).toMatchObject({ label: 'Dish or', options: ['Rice', 'Soup', 'Salad'] });
    expect(mergeWithNext(names, id(names, 1))).toBe(names);
  });

  it('split makes two, with half of the options each, and the new one needs a text', () => {
    const r = review([field('Dish', { type: 'radio', options: ['Rice', 'Soup', 'Tea', 'Milk'] })]);
    const two = splitField(r, id(r, 0), 'new-00000001');
    expect(two.fields.map((f) => [f.label, f.options])).toEqual([['Dish', ['Rice', 'Soup']], ['', ['Tea', 'Milk']]]);
    expect(openChecks(two)).toBe(2);
  });

  it('a missed question goes where it stands on the paper', () => {
    const r = review([field('First'), field('Second', { box: { x: 10, y: 500, w: 100, h: 20 }, section: 'You' }), field('Third', { page: 2 })]);
    expect(labels(addField(r, 'new-00000001', 1, { x: 0, y: 200, w: 10, h: 10 }))).toEqual(['First', '', 'Second', 'Third']);
    const later = addField(r, 'new-00000001', 1, { x: 0, y: 900, w: 10, h: 10 });
    expect(labels(later)).toEqual(['First', 'Second', '', 'Third']);
    expect(later.fields[2]?.section).toBe('You');
  });

  it('a table is one check, and can go as a whole (F-SCN-03)', () => {
    const r = review([field('Item, row 1', { table: 0 }), field('Item, row 2', { table: 0 }), field('Name')], { tables: [{ title: 'Items', count: 2 }] });
    expect(openChecks(r)).toBe(1);
    expect(openChecks(acceptTable(r, 0))).toBe(0);
    expect(labels(removeTable(r, 0))).toEqual(['Name']);
    expect(openChecks(removeTable(r, 0))).toBe(0);
  });
});

describe('T-SCN-013: from the review to a form', () => {
  const made = (r: Review) => {
    const result = reviewToForm(r, r.title, counter());
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    return result.value;
  };

  it('gives a form that the checks of every form take, with sections and all settings', () => {
    const form = made(
      review([
        field('Name'),
        field('Dish', { type: 'radio', options: ['Rice', 'Soup'], required: true, section: 'Food' }),
        field('Service', { type: 'rating', stars: 7, help: 'From Poor to Excellent', section: 'Food' }),
        field('Cost', { type: 'number', unit: 'SGD', section: 'Money' }),
        field('End'),
      ]),
    );
    expect(checkForm(form).ok).toBe(true);
    expect(form.status).toBe('draft');
    const root = form.items[form.root];
    const top = root?.kind === 'container' ? root.children.map((c) => form.items[c]) : [];
    expect(top.map((i) => (i?.kind === 'container' ? [i.title, i.children.length] : i?.kind === 'question' ? i.label : undefined))).toEqual(['Name', ['Food', 2], ['Money', 1], 'End']);
    const q = questionsInOrder(form);
    expect(q[1]).toMatchObject({ required: true, options: [{ label: 'Rice', value: 'rice' }, { label: 'Soup', value: 'soup' }] });
    expect(q[2]).toMatchObject({ stars: 7, help: 'From Poor to Excellent' });
    expect(q[3]).toMatchObject({ unit: 'SGD' });
  });

  it('T-FMT-008: the form from a scan is format 4, one long page, with Sections and no Page or Stage', () => {
    const form = made(review([field('Name'), field('Dish', { type: 'radio', options: ['Rice', 'Soup'], section: 'Food' }), field('Service', { type: 'rating', stars: 5, section: 'Food' })]));
    expect(form.formatVersion).toBe(4);
    expect(checkForm(form).ok).toBe(true);
    expect(form.layout).toBeUndefined();
    expect(Object.values(form.items).some((i) => i.kind === 'container' && i.level !== undefined)).toBe(false);
    expect(parseForm(JSON.parse(JSON.stringify(form))).ok).toBe(true);
    expect(exportForm(form)).toContain('"formatVersion": 4');
  });

  it('settings of an earlier kind do not stay', () => {
    const r = review([field('Service', { type: 'rating', stars: 7 })]);
    expect(questionsInOrder(made(changeField(r, id(r, 0), { type: 'number' })))[0]).not.toHaveProperty('stars');
  });

  it('two questions with the same text get their own data names', () => {
    const names = questionsInOrder(made(review([field('Phone'), field('Phone')]))).map((q) => q?.dataName);
    expect(new Set(names).size).toBe(2);
  });

  it('refuses more questions than a form may have, in words', () => {
    const r = review(Array.from({ length: MAX_QUESTIONS + 3 }, (_, i) => field(`Question ${i + 1}`)));
    const result = reviewToForm(r, 'Long', counter());
    expect(result).toMatchObject({ ok: false, code: 'E_LIMIT', problems: [{ message: 'A form has at most 100 questions. Remove 3.' }] });
    expect(reviewToForm(removeField(removeField(removeField(r, id(r, 0)), id(r, 1)), id(r, 2)), 'Long', counter()).ok).toBe(true);
  });

  it('text from paper stays text', () => {
    const form = made(review([field('<img src=x onerror=alert(1)>')]));
    expect(questionsInOrder(form)[0]?.label).toBe('<img src=x onerror=alert(1)>');
  });
});
