import { describe, expect, it } from 'vitest';
import { validateAnswer } from '../answer.js';
import { visibleItems } from '../conditions.js';
import { orderedQuestionIds } from '../format/access.js';
import { parseForm } from '../format/validate.js';
import type { Form, Question } from '../format/types.js';
import { publishForm } from '../publish.js';
import { randomAnswers, randomForm } from './generate.js';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

function versionOf(form: Form): NonNullable<ReturnType<typeof publishForm> extends infer R ? (R extends { ok: true; value: infer V } ? V : never) : never>['version'] {
  const published = publishForm(form, '2027-01-01T10:00:00.000Z');
  if (!published.ok) throw new Error(`seed form does not publish: ${JSON.stringify(published.problems)}`);
  return published.value.version;
}

const questionsOf = (form: Form): Question[] => orderedQuestionIds(form).map((id) => form.items[id] as Question);

describe('the seeded generator', () => {
  it('T-IMP-005: the same seed gives the same form and the same answers, other seeds give other forms', () => {
    expect(randomForm(7)).toEqual(randomForm(7));
    expect(randomAnswers(randomForm(7), 3)).toEqual(randomAnswers(randomForm(7), 3));
    const texts = new Set(SEEDS.map((s) => JSON.stringify(randomForm(s))));
    expect(texts.size).toBe(SEEDS.length);
  });

  it('T-IMP-005: 200 seeds give valid forms that parse and publish', () => {
    for (const seed of SEEDS) {
      const form = randomForm(seed);
      const parsed = parseForm(JSON.parse(JSON.stringify(form)));
      expect(parsed.ok, `seed ${seed}`).toBe(true);
      versionOf(form);
    }
  });

  it('T-IMP-005: across the seeds every input, sections, conditions, choice limits, a closing date and a limit occur', () => {
    const forms = SEEDS.map(randomForm);
    const all = forms.flatMap(questionsOf);
    for (const type of ['shortText', 'longText', 'email', 'radio', 'checkboxes']) expect(all.some((q) => q.type === type), type).toBe(true);
    expect(forms.some((f) => Object.values(f.items).some((i) => i.kind === 'container' && i.id !== f.root))).toBe(true);
    expect(all.some((q) => q.condition?.op === 'oneOf')).toBe(true);
    expect(all.some((q) => q.condition?.op === 'noneOf')).toBe(true);
    expect(all.some((q) => q.condition?.op === 'given')).toBe(true);
    expect(all.some((q) => q.minChoices !== undefined || q.maxChoices !== undefined)).toBe(true);
    expect(forms.some((f) => f.closesAt !== undefined)).toBe(true);
    expect(forms.some((f) => f.maxAnswers !== undefined)).toBe(true);
    expect(Math.max(...forms.map((f) => questionsOf(f).length))).toBeLessThanOrEqual(100);
  });

  it('T-IMP-005: generated answers pass the answer check of the published version', () => {
    for (const seed of SEEDS) {
      const form = randomForm(seed);
      const version = versionOf(form);
      const answers = randomAnswers(form, seed * 31);
      const checked = validateAnswer(version, answers);
      expect(checked.ok, `seed ${seed}: ${JSON.stringify(checked)}`).toBe(true);
    }
  });

  it('T-IMP-005: generated answers hold every shown required question and nothing for a hidden one', () => {
    for (const seed of SEEDS) {
      const form = randomForm(seed);
      const answers = randomAnswers(form, seed);
      const shown = new Set(visibleItems(form, answers));
      for (const q of questionsOf(form)) {
        if (!shown.has(q.id)) expect(answers[q.dataName], `seed ${seed} ${q.id}`).toBeUndefined();
        else if (q.required) expect(answers[q.dataName], `seed ${seed} ${q.id}`).toBeDefined();
      }
    }
  });

  it('T-IMP-005: an answer to a hidden question is refused, in the seeds that have one', () => {
    let tried = 0;
    for (const seed of SEEDS) {
      const form = randomForm(seed);
      const version = versionOf(form);
      const answers = randomAnswers(form, seed);
      const shown = new Set(visibleItems(form, answers));
      const hidden = questionsOf(form).find((q) => !shown.has(q.id) && q.type === 'shortText');
      if (!hidden) continue;
      tried++;
      const result = validateAnswer(version, { ...answers, [hidden.dataName]: 'sneaked in' });
      expect(!result.ok && result.code, `seed ${seed}`).toBe('E_HIDDEN_ANSWER');
    }
    expect(tried).toBeGreaterThanOrEqual(10);
  });

  it('T-IMP-005: checkbox answers respect the limits of the question', () => {
    let seen = 0;
    for (const seed of SEEDS) {
      const form = randomForm(seed);
      const answers = randomAnswers(form, seed);
      for (const q of questionsOf(form)) {
        const value = answers[q.dataName];
        if (q.type !== 'checkboxes' || !Array.isArray(value)) continue;
        seen++;
        expect(value.length).toBeGreaterThanOrEqual(q.minChoices ?? 1);
        expect(value.length).toBeLessThanOrEqual(q.maxChoices ?? (q.options?.length ?? 0));
      }
    }
    expect(seen).toBeGreaterThan(50);
  });
});
