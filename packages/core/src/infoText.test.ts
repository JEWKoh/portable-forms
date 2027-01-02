import { describe, expect, it } from 'vitest';
import type { Form } from './format/types.js';
import { answerText, fillMarks } from './infoText.js';
import { emptyForm, info, question, ROOT_ID, withQuestions } from './testing/fixtures.js';

const RED = { id: 'opt-red-01', label: 'Red wine', value: 'red' };
const BLUE = { id: 'opt-blue-1', label: 'Blue sky', value: 'blue' };

/** info-000001 stands first, so a mark to any question is to a later one. info-000002 stands behind the questions. */
function formOf(text: string): Form {
  const base = withQuestions(
    emptyForm(),
    question('q-000001', { label: 'Your name', dataName: 'name' }),
    question('q-000002', { type: 'radio', label: 'Colour', dataName: 'colour', options: [RED, BLUE] }),
    question('q-000003', { type: 'checkboxes', label: 'Mix', dataName: 'mix', options: [RED, BLUE] }),
    question('q-000004', { label: 'Because', dataName: 'because', condition: { questionId: 'q-000002', op: 'oneOf', values: [BLUE.id] } }),
  );
  return {
    ...base,
    items: {
      ...base.items,
      'info-000001': info('info-000001', text),
      'info-000002': info('info-000002', text),
      [ROOT_ID]: { id: ROOT_ID, kind: 'container', children: ['info-000001', 'q-000001', 'q-000002', 'q-000003', 'q-000004', 'info-000002'] },
    },
  };
}
const fill = (text: string, answers: Record<string, string | string[]>): string => fillMarks(formOf(text), 'info-000002', answers);

describe('T-INF-001: an earlier answer inside an information text (F-INF-01, D-84, D-96)', () => {
  it('a text with no mark stays as it is', () => {
    expect(fill('Bring your card.', { name: 'Ann' })).toBe('Bring your card.');
  });

  it('the mark of an earlier question shows the answer as text', () => {
    expect(fill('Hello {{q-000001}}, welcome.', { name: 'Ann' })).toBe('Hello Ann, welcome.');
    expect(fill('{{q-000001}} and {{q-000001}}', { name: 'Ann' })).toBe('Ann and Ann');
  });

  it('a choice shows the label of the option, and checkboxes show the labels in a list', () => {
    expect(fill('You chose {{q-000002}}.', { colour: 'blue' })).toBe('You chose Blue sky.');
    expect(fill('You mixed {{q-000003}}.', { mix: ['red', 'blue'] })).toBe('You mixed Red wine; Blue sky.');
  });

  it('no answer, a hidden question, a later question and an unknown id give nothing', () => {
    expect(fill('Hello {{q-000001}}!', {})).toBe('Hello !');
    expect(fill('Why: {{q-000004}}.', { colour: 'red', because: 'kept' })).toBe('Why: .');
    expect(fill('Why: {{q-000004}}.', { colour: 'blue', because: 'kept' })).toBe('Why: kept.');
    expect(fill('Lost {{q-999999}}.', {})).toBe('Lost .');
    expect(fillMarks(formOf('{{q-000001}}'), 'info-000001', { name: 'Ann' })).toBe('');
    expect(fill('{{info-000001}}', {})).toBe('');
    expect(fill('{{__proto__}}x', {})).toBe('x');
  });

  it('a mark that is not well formed gives nothing', () => {
    expect(fill('a{{ q-000001 }}b', { name: 'Ann' })).toBe('ab');
    expect(fill('a{{}}b', { name: 'Ann' })).toBe('ab');
    expect(fill('a{{q-000001 q-000001}}b', { name: 'Ann' })).toBe('ab');
    expect(fill('a{{<b>}}b', { name: 'Ann' })).toBe('ab');
    expect(fill('open {{q-000001 only', { name: 'Ann' })).toBe('open {{q-000001 only');
  });

  it('an answer that holds markup stays text, and a mark inside an answer is not read again', () => {
    expect(fill('Hi {{q-000001}}', { name: '<img src=x onerror=alert(1)>' })).toBe('Hi <img src=x onerror=alert(1)>');
    expect(fill('Hi {{q-000001}}', { name: '</p><script>alert(1)</script>' })).toBe('Hi </p><script>alert(1)</script>');
    expect(fill('Hi {{q-000001}}', { name: '{{q-000002}}' })).toBe('Hi {{q-000002}}');
  });

  it('a very long answer is shown whole, as the form took it', () => {
    const long = 'x'.repeat(5000);
    expect(fill('{{q-000001}}', { name: long })).toBe(long);
  });

  it('an id that is not an information text gives an empty text', () => {
    expect(fillMarks(formOf('x'), 'q-000001', { name: 'Ann' })).toBe('');
  });
});

describe('T-INF-001: the answer as words (F-INF-01)', () => {
  it('uses the labels of a choice and nothing for no answer', () => {
    const q = formOf('x').items['q-000002'];
    if (q?.kind !== 'question') throw new Error('fixture');
    expect(answerText(q, 'red')).toBe('Red wine');
    expect(answerText(q, undefined)).toBe('');
  });
});
