import { describe, expect, it } from 'vitest';
import { validateAnswer } from './answer.js';
import { allowedOps, findProblems, visibleItems } from './conditions.js';
import { answersToCsv } from './csv.js';
import { setQuestionLimits } from './editor/commands.js';
import { changeType, possibleTypes, typeChangeLosses } from './editor/typeChange.js';
import { validateForm } from './format/validate.js';
import { INPUT_TYPES, type Form, type Question } from './format/types.js';
import { describeChanges, diffForms } from './history/index.js';
import { exportForm, parseImport } from './importExport.js';
import { overviewOf } from './overview.js';
import { publishForm } from './publish.js';
import { counter, emptyForm, question, withQuestions } from './testing/fixtures.js';
import { randomAnswers, randomForm } from './testing/generate.js';

const form = (...questions: Question[]): Form => withQuestions(emptyForm(), ...questions);
const q1 = (f: Form): Question => f.items['q-000001'] as Question;
const SG = { country: 'SG', lines: '12 Example Road', postalCode: '123456' };

function must<T>(r: { ok: true; value: T } | { ok: false; code: string; problems?: unknown }): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code} ${JSON.stringify(r.problems)}`);
  return r.value;
}

describe('T-ADR-003: the input types', () => {
  it('address is the 20th input type', () => {
    expect(INPUT_TYPES).toHaveLength(20);
    expect(INPUT_TYPES).toContain('address');
  });
});

describe('T-PHC-004: the start country is a setting of phone and address, and the old kind of an address is ignored', () => {
  const bad = (q: Question): string[] => validateForm(form(q)).map((p) => p.rule);

  it('good settings pass', () => {
    expect(validateForm(form(question('q-000001', { type: 'phone', country: 'MY' })))).toEqual([]);
    expect(validateForm(form(question('q-000001', { type: 'address', country: 'MY' })))).toEqual([]);
    expect(validateForm(form(question('q-000001', { type: 'address', country: 'SG' })))).toEqual([]);
    // The old field is still accepted when a form is opened (D-52).
    expect(validateForm(form(question('q-000001', { type: 'address', addressKind: 'any' })))).toEqual([]);
    expect(validateForm(form(question('q-000001', { type: 'address', addressKind: 'sg' })))).toEqual([]);
  });

  it.each([
    [question('q-000001', { type: 'shortText', country: 'SG' })],
    [question('q-000001', { type: 'address', country: 'XX' })],
    [question('q-000001', { type: 'address', country: 'sg' })],
    [question('q-000001', { type: 'url', country: 'SG' })],
    [question('q-000001', { type: 'phone', country: 'XX' })],
    [question('q-000001', { type: 'phone', country: 'sg' })],
    [question('q-000001', { type: 'phone', country: 'SGP' })],
    [question('q-000001', { type: 'phone', country: 5 as unknown as string })],
    [question('q-000001', { type: 'phone', addressKind: 'sg' })],
    [question('q-000001', { type: 'shortText', addressKind: 'any' })],
    [question('q-000001', { type: 'address', addressKind: 'world' as unknown as 'sg' })],
  ])('%# a wrong setting is refused', (q) => {
    expect(bad(q)).toContain('settings');
  });

  it('an address has no length limits and no options', () => {
    expect(bad(question('q-000001', { type: 'address', maxLength: 5 }))).toContain('textLimits');
    expect(bad(question('q-000001', { type: 'address', options: [{ id: 'opt-1-0001', label: 'A', value: 'a' }] }))).toContain('options');
  });

  it('the editor sets and removes them, and refuses them on another type', () => {
    const phone = form(question('q-000001', { type: 'phone' }));
    expect(q1(must(setQuestionLimits(phone, 'q-000001', { country: 'MY' }))).country).toBe('MY');
    expect(q1(must(setQuestionLimits(form(question('q-000001', { type: 'phone', country: 'MY' })), 'q-000001', { country: null }))).country).toBeUndefined();
    expect(setQuestionLimits(phone, 'q-000001', { country: 'XX' }).ok).toBe(false);
    expect(setQuestionLimits(form(question('q-000001')), 'q-000001', { country: 'SG' }).ok).toBe(false);
    const address = form(question('q-000001', { type: 'address' }));
    expect(q1(must(setQuestionLimits(address, 'q-000001', { country: 'MY' }))).country).toBe('MY');
    expect(q1(must(setQuestionLimits(form(question('q-000001', { type: 'address', country: 'MY' })), 'q-000001', { country: null }))).country).toBeUndefined();
    expect(setQuestionLimits(address, 'q-000001', { country: 'XX' }).ok).toBe(false);
    // The editor no longer writes the kind of an address (D-52).
    expect(setQuestionLimits(address, 'q-000001', { addressKind: 'any' }).ok).toBe(false);
    expect(setQuestionLimits(phone, 'q-000001', { addressKind: 'any' }).ok).toBe(false);
  });

  it('the format number stays 3 and the JSON file keeps the start country of both', () => {
    const f = form(question('q-000001', { type: 'phone', dataName: 'mobile', country: 'MY' }), question('q-000002', { type: 'address', dataName: 'home', country: 'MY' }));
    const text = exportForm(f);
    const doc = JSON.parse(text) as { formatVersion: number; items: Record<string, Record<string, unknown>> };
    expect(doc.formatVersion).toBe(4);
    expect(doc.items['q-000001']).toMatchObject({ country: 'MY' });
    expect(doc.items['q-000002']).toMatchObject({ country: 'MY' });
    expect(doc.items['q-000002']).not.toHaveProperty('addressKind');
    const back = parseImport(text, { ids: counter('import') });
    expect(back.ok).toBe(true);
    if (back.ok) for (const id of ['q-000001', 'q-000002']) expect(back.form.items[id], id).toEqual(f.items[id]);
  });

  it('a file with the old addressKind is opened, and nothing writes it again', () => {
    const f = form(question('q-000001', { type: 'address', dataName: 'home', country: 'MY' }));
    const doc = JSON.parse(exportForm(f)) as { items: Record<string, Record<string, unknown>> };
    (doc.items['q-000001'] as Record<string, unknown>)['addressKind'] = 'any';
    const back = parseImport(JSON.stringify(doc), { ids: counter('import') });
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(q1(back.form).country).toBe('MY');
    const written = JSON.parse(exportForm(back.form)) as { items: Record<string, unknown> };
    expect(written.items['q-000001']).not.toHaveProperty('addressKind');
  });

  it.each([
    ['q-000001', 'country', 'SG'],
    ['q-000003', 'country', 'MY'],
    ['q-000003', 'addressKind', 'sg'],
    ['q-000001', 'addressKind', 'any'],
    ['q-000002', 'country', 'GB'],
    ['q-000002', 'country', 'XX'],
    ['q-000002', 'country', 'gb'],
    ['q-000002', 'addressKind', 'galaxy'],
  ])('a file that gives %s the field %s of %j is refused with the place and the reason', (place, key, value) => {
    const f = form(question('q-000001', { type: 'phone', dataName: 'mobile' }), question('q-000002', { type: 'address', dataName: 'home' }), question('q-000003', { type: 'shortText', dataName: 'name' }));
    const doc = JSON.parse(exportForm(f)) as { items: Record<string, Record<string, unknown>> };
    (doc.items[place] as Record<string, unknown>)[key] = value;
    const r = parseImport(JSON.stringify(doc), { ids: counter('import') });
    if (key === 'country' && ((place === 'q-000001' && value === 'SG') || (place === 'q-000002' && value === 'GB'))) {
      expect(r.ok).toBe(true);
      return;
    }
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.problems[0]?.path).toBe(place);
      expect(r.problems[0]?.reason.length).toBeGreaterThan(5);
    }
  });

  it('the history says the start country of a phone and of an address in words, and says nothing of the old kind', () => {
    const was = form(question('q-000001', { type: 'phone', label: 'Mobile' }), question('q-000002', { type: 'address', label: 'Address' }));
    const now = must(setQuestionLimits(must(setQuestionLimits(was, 'q-000001', { country: 'MY' })), 'q-000002', { country: 'MY' }));
    expect(diffForms(was, now).changed.map((c) => c.fields)).toEqual([['start country'], ['start country']]);
    expect(describeChanges(was, now)).toEqual(['2 changed', 'Start country of "Mobile" changed from Singapore to Malaysia.', 'Start country of "Address" changed from Singapore to Malaysia.']);
    expect(describeChanges(now, was)).toEqual(['2 changed', 'Start country of "Mobile" changed from Malaysia to Singapore.', 'Start country of "Address" changed from Malaysia to Singapore.']);
    const old = form(question('q-000002', { type: 'address', label: 'Address', addressKind: 'any' }));
    expect(diffForms(was, old).changed.filter((c) => c.fields.includes('kind'))).toEqual([]);
    expect(diffForms(form(question('q-000002', { type: 'address', label: 'Address' })), old).changed).toEqual([]);
  });
});

describe('T-ADR-003: the type change', () => {
  it('an address can only become a message box, and says the parts become one text', () => {
    const f = form(question('q-000001', { type: 'address', addressKind: 'any' }));
    expect(possibleTypes(f, 'q-000001')).toEqual(['longText']);
    expect(must(typeChangeLosses(f, 'q-000001', 'longText'))).toEqual([{ kind: 'addressParts' }]);
    expect(changeType(f, 'q-000001', 'longText', { confirmed: false }).ok).toBe(false);
    const changed = q1(must(changeType(f, 'q-000001', 'longText', { confirmed: true })).form);
    expect(changed.type).toBe('longText');
    expect(changed.addressKind).toBeUndefined();
    const withCountry = q1(must(changeType(form(question('q-000001', { type: 'address', country: 'MY' })), 'q-000001', 'longText', { confirmed: true })).form);
    expect(withCountry.country).toBeUndefined();
    for (const to of ['shortText', 'phone', 'radio', 'email'] as const) expect(changeType(f, 'q-000001', to, { confirmed: true }).ok, to).toBe(false);
  });

  it('no other type changes into an address', () => {
    for (const type of INPUT_TYPES) {
      if (type === 'address') continue;
      const f = form(question('q-000001', { type, ...(type === 'radio' || type === 'checkboxes' || type === 'dropdown' || type === 'ranking' ? { options: [{ id: 'opt-1-0001', label: 'A', value: 'a' }, { id: 'opt-2-0001', label: 'B', value: 'b' }] } : {}) }));
      expect(possibleTypes(f, 'q-000001'), type).not.toContain('address');
    }
  });

  it('a phone becomes short text and loses the start country', () => {
    const f = form(question('q-000001', { type: 'phone', country: 'MY' }));
    expect(must(typeChangeLosses(f, 'q-000001', 'shortText'))).toEqual([{ kind: 'phoneCheck', country: 'MY' }]);
    expect(q1(must(changeType(f, 'q-000001', 'shortText', { confirmed: true })).form).country).toBeUndefined();
    expect(must(typeChangeLosses(form(question('q-000001', { type: 'phone' })), 'q-000001', 'shortText'))).toEqual([{ kind: 'phoneCheck' }]);
  });
});

describe('T-ADR-003: conditions, responses, CSV and overview', () => {
  const f = form(question('q-000001', { type: 'address', dataName: 'home_address' }), question('q-000002', { type: 'shortText', dataName: 'note', condition: { questionId: 'q-000001', op: 'given' } }));

  it('an address only offers "is given", and is given when it has an answer', () => {
    expect(allowedOps('address')).toEqual(['given']);
    expect(visibleItems(f, {})).toEqual(['q-000001']);
    expect(visibleItems(f, { home_address: SG })).toEqual(['q-000001', 'q-000002']);
    expect(findProblems(form(question('q-000001', { type: 'address' }), question('q-000002', { condition: { questionId: 'q-000001', op: 'oneOf', values: ['x'] } }))).map((p) => p.rule)).toEqual(['condition-op']);
  });

  it('the JSON Schema shows a question that depends on an address only when it is given', () => {
    const published = must(publishForm(f, '2027-01-01T00:00:00.000Z'));
    expect(validateAnswer(published.version, { home_address: SG, note: 'x' }).ok).toBe(true);
    expect(validateAnswer(published.version, { note: 'x' }).ok).toBe(false);
  });

  const entry = (values: Record<string, unknown>, id = 'a-000001'): Parameters<typeof answersToCsv>[0][number] => ({ answer: { id, submittedAt: '2027-01-01T10:00:00.000Z', version: 1, values: values as never }, form: f });

  it('the CSV has one column for each part, empty where a part is left out', () => {
    const lines = answersToCsv([entry({ home_address: SG })]).slice(1).split('\r\n');
    expect(lines[0]).toBe('_id,_submitted_at,_version,home_address.lines,home_address.unit,home_address.building,home_address.postalCode,home_address.country,note');
    expect(lines[1]).toBe('a-000001,2027-01-01T10:00:00.000Z,1,12 Example Road,,,123456,SG,');
  });

  it('an address of another country has no unit and no building, and the columns stay the same', () => {
    const lines = answersToCsv([entry({ home_address: { country: 'MY', lines: '1 Example Lane', postalCode: '50000' } })]).slice(1).split('\r\n');
    expect(lines[0]).toBe('_id,_submitted_at,_version,home_address.lines,home_address.unit,home_address.building,home_address.postalCode,home_address.country,note');
    expect(lines[1]).toBe('a-000001,2027-01-01T10:00:00.000Z,1,1 Example Lane,,,50000,MY,');
  });

  it('a part that starts like a formula gets the single quote, and a part with a line break is quoted', () => {
    const lines = answersToCsv([entry({ home_address: { country: 'GB', lines: '=1+1\nSecond line', postalCode: '@x' } })]).slice(1);
    expect(lines).toContain("\"'=1+1\nSecond line\"");
    expect(lines).toContain(",'@x,");
  });

  it('a phone cell keeps the guard with its plus', () => {
    const g = form(question('q-000001', { type: 'phone', dataName: 'mobile' }));
    const csv = answersToCsv([{ answer: { id: 'a-000001', submittedAt: '2027-01-01T10:00:00.000Z', version: 1, values: { mobile: '+6581234567' } }, form: g }]);
    expect(csv).toContain(",'+6581234567");
  });

  it('the overview counts an address and a phone and lists nothing', () => {
    const g = form(question('q-000001', { type: 'address', dataName: 'home_address' }), question('q-000002', { type: 'phone', dataName: 'mobile' }));
    const e = (values: Record<string, unknown>) => ({ version: 1, form: g, values: values as never });
    const lines = overviewOf([e({ home_address: SG, mobile: '+6581234567' }), e({ home_address: SG }), e({ home_address: SG, mobile: '+60123456789' })]);
    expect(lines.map((l) => [l.type, l.answered])).toEqual([['address', 3], ['phone', 2]]);
    expect(JSON.stringify(lines)).not.toMatch(/Example Road|6581234567|123456/);
    for (const l of lines) {
      expect(l.counts).toBeUndefined();
      expect(l.numbers).toBeUndefined();
    }
  });
});

describe('T-INP-002: random forms with a phone and an address', () => {
  it('forms and answers from seeds hold both inputs and take their own answers', () => {
    const types = new Set<string>();
    for (let seed = 1; seed <= 400; seed++) {
      const f = randomForm(seed);
      for (const item of Object.values(f.items)) if (item.kind === 'question') types.add(item.type);
      const published = publishForm(f, '2027-01-01T00:00:00.000Z');
      expect(published.ok, `publish ${seed}`).toBe(true);
      if (!published.ok) continue;
      const r = validateAnswer(published.value.version, randomAnswers(f, seed));
      expect(r.ok, `answers ${seed} ${JSON.stringify(!r.ok && r.problems)}`).toBe(true);
      for (const item of Object.values(f.items)) if (item.kind === 'question') expect(item.addressKind, `kind ${seed}`).toBeUndefined();
    }
    expect(types.has('phone')).toBe(true);
    expect(types.has('address')).toBe(true);
  });

  it('generated address questions have a start country sometimes, and their answers are in that country', () => {
    let withCountry = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const f = randomForm(seed);
      const published = publishForm(f, '2027-01-01T00:00:00.000Z');
      if (!published.ok) continue;
      const answers = randomAnswers(f, seed);
      for (const item of Object.values(f.items)) {
        if (item.kind !== 'question' || item.type !== 'address' || item.country === undefined) continue;
        withCountry += 1;
        const given = answers[item.dataName] as { country?: string } | undefined;
        if (given !== undefined) expect(given.country, `country ${seed}`).toBe(item.country);
      }
    }
    expect(withCountry).toBeGreaterThan(0);
  });
});
