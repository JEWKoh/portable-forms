import Ajv2020 from 'ajv/dist/2020.js';
import { Validator } from '@cfworker/json-schema';
import { describe, expect, it } from 'vitest';
import type { Version } from './format/types.js';
import { answerLabels, jsonSchemaFor, validateAnswer } from './answer.js';
import { publishForm } from './publish.js';
import { emptyForm, question, withQuestions, NO_VALUE as NO, surveyForm, TOP_A_VALUE as TOP_A, TOP_B_VALUE as TOP_B, YES_VALUE as YES } from './testing/fixtures.js';

function versionOf(): Version {
  const r = publishForm(surveyForm(), '2027-01-01T10:00:00.000Z');
  if (!r.ok) throw new Error('setup');
  return r.value.version;
}
const version = versionOf();

function codeOf(input: unknown, options?: Parameters<typeof validateAnswer>[2]): string {
  const r = validateAnswer(version, input, options);
  return r.ok ? 'OK' : r.code;
}

describe('answer schema and check', () => {
  it('T-CND-009: the schema is draft 2020-12 and compiles in Ajv', () => {
    const schema = jsonSchemaFor(version);
    expect(schema['$schema']).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(schema['type']).toBe('object');
    expect(schema['additionalProperties']).toBe(false);
    expect(() => new Ajv2020({ strict: true }).compile(schema)).not.toThrow();
    expect(jsonSchemaFor(version.form)).toEqual(schema);
    expect(version.answerSchema).toEqual(schema);
  });

  it('T-CND-009: valid and invalid answers are told apart', () => {
    expect(validateAnswer(version, { enjoy: YES }).ok).toBe(true);
    expect(validateAnswer(version, { enjoy: NO, wrong: 'Too slow', more: 'Yes, much too slow.' }).ok).toBe(true);
    expect(validateAnswer(version, { enjoy: NO }).ok).toBe(false);
    expect(validateAnswer(version, { wrong: 'x' }).ok).toBe(false);
    expect(validateAnswer(version, { enjoy: 'not-an-option' }).ok).toBe(false);
    expect(validateAnswer(version, { enjoy: YES, mail: 'not an email' }).ok).toBe(false);
    expect(validateAnswer(version, { enjoy: YES, mail: 'a@b.example' }).ok).toBe(true);
    expect(validateAnswer(version, { enjoy: YES, toppings: [TOP_A, TOP_B] }).ok).toBe(true);
    expect(validateAnswer(version, { enjoy: YES, toppings: [TOP_A, TOP_A] }).ok).toBe(false);
    expect(validateAnswer(version, { enjoy: YES, toppings: ['x'] }).ok).toBe(false);
  });

  it('T-CND-009: the answer is normalised and empty answers are left out', () => {
    const r = validateAnswer(version, { enjoy: YES, mail: '  a@b.example ', toppings: [] });
    expect(r).toEqual({ ok: true, value: { enjoy: YES, mail: 'a@b.example' } });
  });

  it('T-CND-009: browser and server agree, Ajv gives the same verdict on a table of cases', () => {
    const schema = jsonSchemaFor(version);
    const cfworker = new Validator(schema, '2020-12', false);
    const ajv = new Ajv2020({ strict: true }).compile(schema);
    const cases: [string, unknown, boolean][] = [
      ['empty answer misses the required radio', {}, false],
      ['radio only', { enjoy: YES }, true],
      ['No needs the reason', { enjoy: NO }, false],
      ['No with the reason', { enjoy: NO, wrong: 'slow' }, true],
      ['reason is hidden when Yes', { enjoy: YES, wrong: 'slow' }, false],
      ['third link hidden without the second', { enjoy: NO, wrong: 'slow', more: 'x' }, true],
      ['third link without its source given', { enjoy: YES, more: 'x' }, false],
      ['unknown name', { enjoy: YES, stray: 'x' }, false],
      ['object instead of text', { enjoy: YES, mail: { a: 1 } }, false],
      ['number instead of text', { enjoy: 5 }, false],
      ['text instead of list', { enjoy: YES, toppings: TOP_A }, false],
      ['list of objects', { enjoy: YES, toppings: [{}] }, false],
      ['too long', { enjoy: YES, mail: `${'a'.repeat(250)}@b.example` }, false],
      ['empty text', { enjoy: YES, mail: '' }, false],
      ['duplicate choice', { enjoy: YES, toppings: [TOP_A, TOP_A] }, false],
      ['both choices', { enjoy: YES, toppings: [TOP_A, TOP_B] }, true],
      ['three choices of two', { enjoy: YES, toppings: [TOP_A, TOP_B, 'x'] }, false],
      ['not an object', 'text', false],
      ['an array', [], false],
    ];
    for (const [name, answer, expected] of cases) {
      expect({ name, cfworker: cfworker.validate(answer).valid }).toEqual({ name, cfworker: expected });
      expect({ name, ajv: ajv(answer) }).toEqual({ name, ajv: expected });
    }
  });

  it('T-CND-010: an object where text is expected is E_VALIDATION and does not throw', () => {
    expect(() => validateAnswer(version, { enjoy: YES, mail: { $gt: '' } })).not.toThrow();
    const r = validateAnswer(version, { enjoy: YES, mail: { $gt: '' } });
    expect(!r.ok && r.code).toBe('E_VALIDATION');
    expect(!r.ok && r.problems[0]).toMatchObject({ path: 'q-000005', rule: 'type' });
    for (const bad of [{ enjoy: { a: 1 } }, { enjoy: 5 }, { enjoy: [YES] }, { enjoy: YES, toppings: [{}] }, { enjoy: YES, toppings: 'x' }, { enjoy: null }, { enjoy: YES, mail: ['a'] }]) {
      expect(codeOf(bad)).toBe('E_VALIDATION');
    }
    for (const bad of [null, 'text', 7, [], [{}]]) expect(codeOf(bad)).toBe('E_VALIDATION');
  });

  it('T-CND-010: an unknown name is E_VALIDATION, also the names of the prototype', () => {
    expect(codeOf({ enjoy: YES, stray: 'x' })).toBe('E_VALIDATION');
    expect(codeOf(JSON.parse('{"enjoy":"yes","__proto__":"x"}'))).toBe('E_VALIDATION');
    expect(codeOf({ enjoy: YES, constructor: 'x' })).toBe('E_VALIDATION');
  });

  it('NUL and lone surrogates are E_BAD_REQUEST, before the shape is looked at', () => {
    expect(codeOf({ enjoy: YES, mail: 'a\u0000b' })).toBe('E_BAD_REQUEST');
    expect(codeOf({ enjoy: YES, mail: { a: '\uD800' } })).toBe('E_BAD_REQUEST');
  });

  it('all mistakes come at once, each with the id of its question', () => {
    const r = validateAnswer(version, { enjoy: NO, mail: 'nope', toppings: ['x'] });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const paths = r.problems.map((p) => p.path).sort();
    expect(paths).toEqual(['q-000002', 'q-000004', 'q-000005']);
    for (const p of r.problems) expect(p.message).not.toBe('');
    expect(r.problems.find((p) => p.path === 'q-000002')?.message).toBe('Please fill in this field');
  });

  it('T-CND-003: an answer to a hidden question is refused with E_HIDDEN_ANSWER', () => {
    const r = validateAnswer(version, { enjoy: YES, wrong: 'Too slow' });
    expect(!r.ok && r.code).toBe('E_HIDDEN_ANSWER');
    expect(!r.ok && r.problems).toEqual([{ path: 'q-000002', rule: 'hidden', message: expect.stringContaining('What went wrong?') as string }]);
  });

  it('T-CND-003: the hidden value can be stripped instead, and a hidden required question is not required', () => {
    expect(validateAnswer(version, { enjoy: YES, wrong: 'Too slow' }, { hidden: 'strip' })).toEqual({ ok: true, value: { enjoy: YES } });
    expect(validateAnswer(version, { enjoy: YES })).toEqual({ ok: true, value: { enjoy: YES } });
  });

  it('an empty value for a hidden question is no answer', () => {
    expect(codeOf({ enjoy: YES, wrong: '' })).toBe('OK');
  });

  it('the labels of an answer are shown by data name', () => {
    const labels = answerLabels(version.form, { enjoy: NO, toppings: [TOP_B, TOP_A], mail: 'a@b.example' });
    expect(labels).toEqual({
      enjoy: { question: 'Did you enjoy it?', answer: 'No' },
      toppings: { question: 'Toppings', answer: 'Olives, Cheese' },
      mail: { question: 'Email', answer: 'a@b.example' },
    });
    expect(answerLabels(version.form, { stray: 'x' })).toEqual({});
  });

  it('T-CND-009: answers hold option values, an option id is not an answer', () => {
    expect(validateAnswer(version, { enjoy: 'opt-yes-01' }).ok).toBe(false);
    expect(validateAnswer(version, { enjoy: YES, toppings: ['opt-a-0001'] }).ok).toBe(false);
    const schema = jsonSchemaFor(version) as { properties: Record<string, { enum?: string[]; items?: { enum: string[] } }> };
    expect(schema.properties['enjoy']?.enum).toEqual(['yes', 'no']);
    expect(schema.properties['toppings']?.items?.enum).toEqual(['cheese', 'olives']);
  });

  it.each(['radio', 'checkboxes'] as const)('T-CND-011: "none of" on %s stays hidden without an answer, in the schema too', (type) => {
    const a = { id: 'opt-a-0001', label: 'A', value: '1_a' };
    const b = { id: 'opt-b-0001', label: 'B', value: 'b' };
    const form = withQuestions(
      emptyForm(),
      question('q-000001', { type, dataName: 'pick', options: [a, b] }),
      question('q-000002', { dataName: 'why', required: true, condition: { questionId: 'q-000001', op: 'noneOf', values: [a.id] } }),
    );
    const r = publishForm(form, '2027-01-01T10:00:00.000Z');
    if (!r.ok) throw new Error('setup');
    const v = r.value.version;
    const pick = (value: string): string | string[] => (type === 'radio' ? value : [value]);
    expect(validateAnswer(v, {})).toEqual({ ok: true, value: {} });
    const hidden = validateAnswer(v, { why: 'x' });
    expect(!hidden.ok && hidden.code).toBe('E_HIDDEN_ANSWER');
    expect(validateAnswer(v, { pick: pick('1_a') })).toEqual({ ok: true, value: { pick: pick('1_a') } });
    expect(validateAnswer(v, { pick: pick('1_a'), why: 'x' }).ok).toBe(false);
    expect(validateAnswer(v, { pick: pick('b') }).ok).toBe(false);
    expect(validateAnswer(v, { pick: pick('b'), why: 'x' }).ok).toBe(true);
    const cf = new Validator(v.answerSchema, '2020-12', false);
    const ajv = new Ajv2020({ strict: true }).compile(v.answerSchema);
    for (const [answer, expected] of [[{ why: 'x' }, false], [{}, true], [{ pick: pick('b') }, false], [{ pick: pick('b'), why: 'x' }, true], [{ pick: pick('1_a') }, true]] as [unknown, boolean][]) {
      expect(cf.validate(answer).valid).toBe(expected);
      expect(ajv(answer)).toBe(expected);
    }
  });
});

describe('choice limits in the answer schema', () => {
  const boxesVersion = (extra: Record<string, unknown>): Version => {
    const form = withQuestions(emptyForm(), question('q-000001', { type: 'checkboxes', dataName: 'days', options: [1, 2, 3].map((n) => ({ id: `opt-${n}-0001`, label: `O${n}`, value: `o${n}` })), ...extra }));
    const r = publishForm(form, '2027-01-01T10:00:00.000Z');
    if (!r.ok) throw new Error('setup');
    return r.value.version;
  };

  it('T-TYP-003: minChoices and maxChoices become minItems and maxItems', () => {
    const schema = jsonSchemaFor(boxesVersion({ minChoices: 2, maxChoices: 2 }));
    expect((schema['properties'] as Record<string, Record<string, unknown>>)['days']).toMatchObject({ minItems: 2, maxItems: 2 });
  });

  it('T-TYP-003: without limits the schema is the one of Part 1', () => {
    const schema = jsonSchemaFor(boxesVersion({}));
    expect((schema['properties'] as Record<string, Record<string, unknown>>)['days']).toMatchObject({ minItems: 1, maxItems: 3 });
  });

  it('T-TYP-003: the answer check refuses too few and too many choices', () => {
    const v = boxesVersion({ minChoices: 2, maxChoices: 2 });
    expect(validateAnswer(v, { days: ['o1'] }).ok).toBe(false);
    expect(validateAnswer(v, { days: ['o1', 'o2', 'o3'] }).ok).toBe(false);
    expect(validateAnswer(v, { days: ['o1', 'o3'] }).ok).toBe(true);
    expect(validateAnswer(v, {}).ok).toBe(true);
  });
});
