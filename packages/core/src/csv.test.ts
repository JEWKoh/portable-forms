import { describe, expect, it } from 'vitest';
import { answersToCsv, type CsvEntry } from './csv.js';
import type { Form } from './format/types.js';
import { emptyForm, question, surveyForm, withQuestions, YES_VALUE, NO_VALUE, TOP_A_VALUE, TOP_B_VALUE } from './testing/fixtures.js';

const BOM = '\uFEFF';

function entry(id: string, values: Record<string, string | string[]>, over: { version?: number; at?: string; form?: Form } = {}): CsvEntry {
  return { answer: { id, submittedAt: over.at ?? '2027-01-01T10:00:00.000Z', version: over.version ?? 1, values }, form: over.form ?? surveyForm() };
}

const lines = (csv: string): string[] => csv.slice(1).split('\r\n');

describe('answers as CSV', () => {
  it('T-CSV-001: the header has the three fixed columns and then the data names, and the file starts with a BOM', () => {
    const csv = answersToCsv([entry('a-000001', { enjoy: YES_VALUE })]);
    expect(csv.startsWith(BOM)).toBe(true);
    expect(lines(csv)[0]).toBe('_id,_submitted_at,_version,enjoy,wrong,more,toppings,mail');
  });

  it('T-CSV-001: a row holds the id, the time, the version and the text the answers screen shows', () => {
    const csv = answersToCsv([entry('a-000001', { enjoy: NO_VALUE, wrong: 'Too slow', toppings: [TOP_A_VALUE, TOP_B_VALUE], mail: 'a@b.example' })]);
    expect(lines(csv)[1]).toBe('a-000001,2027-01-01T10:00:00.000Z,1,No,Too slow,,Cheese; Olives,a@b.example');
  });

  it('T-CSV-001: rows stay in the order given (newest first) and the lines end with CRLF', () => {
    const csv = answersToCsv([entry('a-000002', {}), entry('a-000001', {})]);
    expect(csv.endsWith('\r\n')).toBe(true);
    expect(lines(csv).map((l) => l.split(',')[0])).toEqual(['_id', 'a-000002', 'a-000001', '']);
    expect(csv.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
  });

  it('T-CSV-001: with no answers the file is the header row only', () => {
    expect(answersToCsv([])).toBe(`${BOM}_id,_submitted_at,_version\r\n`);
  });

  it('T-CSV-001: a question that was not answered gives an empty cell', () => {
    expect(lines(answersToCsv([entry('a-000001', { mail: 'x@y.example' })]))[1]).toBe('a-000001,2027-01-01T10:00:00.000Z,1,,,,,x@y.example');
  });

  it('T-CSV-002: a comma, a quote and a line break put the cell in quotes, and quotes are doubled', () => {
    const csv = answersToCsv([entry('a-000001', { wrong: 'one, two', more: 'say "hi"', mail: 'line\r\nbreak' }), entry('a-000002', { wrong: 'lf\nonly' })]);
    expect(csv).toContain(',"one, two","say ""hi""",,"line\r\nbreak"\r\n');
    expect(csv).toContain(',"lf\nonly",');
  });

  it('T-CSV-002: a cell without special characters is not quoted, text with other characters stays as it is', () => {
    const csv = answersToCsv([entry('a-000001', { wrong: 'é 日本語 👍; plain' })]);
    expect(csv).toContain(',é 日本語 👍; plain,');
  });

  it.each([['=SUM(1+1)'], ['+1'], ['-1'], ['@SUM(A1)'], ['\tcell'], ['\rcell']])('T-CSV-003: %j gets a quote in front', (text) => {
    const csv = answersToCsv([entry('a-000001', { wrong: text })]);
    const cell = csv.split(',')[4] ?? '';
    expect(cell.replace(/^"/, '').startsWith("'")).toBe(true);
    expect(csv).toContain(`'${text.replaceAll('"', '""')}`);
  });

  it('T-CSV-003: a guarded cell that also needs quotes gets both, the quote goes inside', () => {
    expect(answersToCsv([entry('a-000001', { wrong: '=1,2' })])).toContain(`,"'=1,2",`);
    expect(answersToCsv([entry('a-000001', { wrong: '\rx' })])).toContain(`,"'\rx",`);
  });

  it('T-CSV-003: a cell that starts with a quote or a letter, or has the trigger later, is left alone', () => {
    const csv = answersToCsv([entry('a-000001', { wrong: "'=1", more: 'a=1', mail: ' =1' })]);
    expect(csv).toContain(",'=1,a=1, =1");
  });

  it('T-CSV-003: the guard also covers a label of an option, the header is not touched', () => {
    const form = withQuestions(emptyForm(), question('q-000001', { type: 'radio', dataName: 'pick', options: [{ id: 'opt-1-0001', label: '=HYPERLINK("x")', value: 'a' }] }));
    const csv = answersToCsv([entry('a-000001', { pick: 'a' }, { form })]);
    expect(lines(csv)[0]).toBe('_id,_submitted_at,_version,pick');
    expect(lines(csv)[1]).toBe('a-000001,2027-01-01T10:00:00.000Z,1,"\'=HYPERLINK(""x"")"');
  });

  it('T-CSV-004: the columns are those of the newest version, then the names only older versions have', () => {
    const v1 = withQuestions(emptyForm(), question('q-000001', { dataName: 'name' }), question('q-000002', { dataName: 'old_only' }));
    const v2 = withQuestions(emptyForm(), question('q-000003', { dataName: 'fresh' }), question('q-000001', { dataName: 'name' }));
    const csv = answersToCsv([entry('a-000002', { fresh: 'F', name: 'N2' }, { version: 2, form: v2 }), entry('a-000001', { name: 'N1', old_only: 'O' }, { version: 1, form: v1 })]);
    expect(lines(csv)).toEqual([
      '_id,_submitted_at,_version,fresh,name,old_only',
      'a-000002,2027-01-01T10:00:00.000Z,2,F,N2,',
      'a-000001,2027-01-01T10:00:00.000Z,1,,N1,O',
      '',
    ]);
  });

  it('T-CSV-004: the newest version is the highest number, whatever the order of the rows', () => {
    const v1 = withQuestions(emptyForm(), question('q-000001', { dataName: 'first' }));
    const v2 = withQuestions(emptyForm(), question('q-000002', { dataName: 'second' }));
    const csv = answersToCsv([entry('a-000002', { first: 'x' }, { version: 1, form: v1 }), entry('a-000001', { second: 'y' }, { version: 2, form: v2 })]);
    expect(lines(csv)[0]).toBe('_id,_submitted_at,_version,second,first');
  });

  it('T-CSV-005: a data name that was text in one version and a list in the next is shown right in both', () => {
    const v1 = withQuestions(emptyForm(), question('q-000001', { type: 'radio', dataName: 'pick', options: [{ id: 'opt-1-0001', label: 'Apple', value: 'a' }, { id: 'opt-2-0001', label: 'Pear', value: 'b' }] }));
    const v2 = withQuestions(emptyForm(), question('q-000001', { type: 'checkboxes', dataName: 'pick', options: [{ id: 'opt-1-0001', label: 'Apple', value: 'a' }, { id: 'opt-2-0001', label: 'Pear', value: 'b' }] }));
    const csv = answersToCsv([entry('a-000002', { pick: ['a', 'b'] }, { version: 2, form: v2 }), entry('a-000001', { pick: 'b' }, { version: 1, form: v1 })]);
    expect(lines(csv).slice(1, 3)).toEqual(['a-000002,2027-01-01T10:00:00.000Z,2,Apple; Pear', 'a-000001,2027-01-01T10:00:00.000Z,1,Pear']);
  });

  it('T-CSV-005: a value that is no option any more is shown as it was stored', () => {
    const form = withQuestions(emptyForm(), question('q-000001', { type: 'radio', dataName: 'pick', options: [{ id: 'opt-1-0001', label: 'Apple', value: 'a' }] }));
    expect(lines(answersToCsv([entry('a-000001', { pick: 'gone' }, { form })]))[1]).toBe('a-000001,2027-01-01T10:00:00.000Z,1,gone');
  });

  it('T-TEC-14: 10,000 answers give a CSV in under 2 seconds', () => {
    const entries: CsvEntry[] = [];
    const form = surveyForm();
    for (let i = 0; i < 10000; i++) entries.push({ answer: { id: `answer-${i}`, submittedAt: '2027-01-01T10:00:00.000Z', version: 1, values: { enjoy: YES_VALUE, toppings: [TOP_A_VALUE], mail: `u${i}@example.org` } }, form });
    const started = performance.now();
    const csv = answersToCsv(entries);
    expect(performance.now() - started).toBeLessThan(2000);
    expect(csv.split('\r\n')).toHaveLength(10002);
  });
});
