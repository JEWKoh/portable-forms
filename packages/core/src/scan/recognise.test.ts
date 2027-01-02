import { describe, expect, it } from 'vitest';
import { CHECK, recognise, UNUSED } from './recognise.js';
import type { ScanPage, Shape, Word } from './types.js';

/** A page drawn by hand: capitals are 18 high, as on a real page of 1556 by 2200. */
function page(words: [string, number, number, number?][], shapes: [Shape['kind'], number, number, number, number][] = []): ScanPage {
  const list: Word[] = words.flatMap(([text, x, y, sure = 95]) => {
    let at = x;
    return text.split(' ').map((w) => {
      const word = { text: w, x: at, y, w: w.length * 12, h: /[gjpqy]/.test(w) ? 23 : 18, sure };
      at += word.w + 8;
      return word;
    });
  });
  return { width: 1556, height: 2200, words: list, shapes: shapes.map(([kind, x, y, w, h]) => ({ kind, x, y, w, h })) };
}
const mark = (kind: 'circle' | 'square', x: number, y: number): [Shape['kind'], number, number, number, number] => [kind, x, y - 4, 26, 26];
const one = (p: ScanPage) => recognise([p]).fields[0];

describe('T-SCN-010: from words and shapes to questions', () => {
  it('a line takes the text on its left, also when it stands in another column, or the small text under it', () => {
    const got = recognise([page([['Given name', 100, 300], ['Mobile', 100, 400], ['Team leader', 100, 520]], [['line', 240, 320, 500, 3], ['line', 420, 420, 500, 3], ['line', 100, 510, 400, 3]])]);
    expect(got.fields.map((f) => [f.type, f.label])).toEqual([['shortText', 'Given name'], ['phone', 'Mobile'], ['shortText', 'Team leader']]);
  });

  it('circles are a single choice and squares a multiple choice, in rows and in columns, before or after their text', () => {
    const rows = page([['Level', 100, 300], ['First', 150, 340], ['Second', 450, 340], ['Third', 150, 376]], [mark('circle', 110, 340), mark('circle', 410, 340), mark('circle', 110, 376)]);
    expect(one(rows)).toMatchObject({ type: 'radio', label: 'Level', options: ['First', 'Second', 'Third'], checks: [] });
    const squares = page([['Extras', 100, 300], ['Egg', 150, 340], ['Salt', 450, 340]], [mark('square', 110, 340), mark('square', 410, 340)]);
    expect(one(squares)).toMatchObject({ type: 'checkboxes', label: 'Extras', options: ['Egg', 'Salt'] });
    const behind = recognise([page([['Is food served?', 100, 300], ['Yes', 600, 300], ['No', 740, 300], ['Is it warm?', 100, 350], ['Yes', 600, 350], ['No', 740, 350]], [mark('circle', 645, 300), mark('circle', 775, 300), mark('circle', 645, 350), mark('circle', 775, 350)])]);
    expect(behind.fields.map((f) => [f.label, f.options])).toEqual([['Is food served?', ['Yes', 'No']], ['Is it warm?', ['Yes', 'No']]]);
  });

  it('circles without words between them are a rating, and its ends become the help line', () => {
    const p = page([['Service', 100, 300], ['Poor', 560, 300], ['Excellent', 860, 300]], [0, 1, 2, 3, 4].map((i) => mark('circle', 620 + i * 45, 300)));
    expect(one(p)).toMatchObject({ type: 'rating', label: 'Service', stars: 5, help: 'From Poor to Excellent' });
  });

  it('a square with a sentence is I agree, and the sentence may go on in the next line', () => {
    const p = page([['I know the rules of the house', 150, 300], ['and I will follow them.', 150, 332]], [mark('square', 110, 300)]);
    expect(one(p)).toMatchObject({ type: 'agree', label: 'I know the rules of the house and I will follow them.' });
  });

  it('cells: a label inside, a label above, a label in the cell before, letter boxes, a tall box', () => {
    const inside = page([['Email', 110, 300]], [['cell', 100, 290, 500, 90]]);
    expect(one(inside)).toMatchObject({ type: 'email', label: 'Email' });
    const above = page([['Start time', 100, 300]], [['cell', 100, 330, 500, 50]]);
    expect(one(above)).toMatchObject({ type: 'time', label: 'Start time' });
    const before = recognise([page([['Company', 110, 310], ['Nationality', 710, 310]], [['cell', 100, 290, 300, 60], ['cell', 403, 290, 297, 60], ['cell', 703, 290, 297, 60], ['cell', 1003, 290, 297, 60]])]);
    expect(before.fields.map((f) => f.label)).toEqual(['Company', 'Nationality']);
    const letters = recognise([page([['Date of birth', 100, 300]], [0, 1, 2, 3, 4, 5].map((i) => ['cell', 100 + i * 42 + (i > 1 ? 24 : 0), 330, 40, 46] as [Shape['kind'], number, number, number, number]))]);
    expect(letters.fields.map((f) => [f.type, f.label])).toEqual([['date', 'Date of birth']]);
    const tall = page([['Notes', 100, 300]], [['cell', 100, 330, 1300, 200]]);
    expect(one(tall)).toMatchObject({ type: 'longText', label: 'Notes' });
  });

  it('a table gives one question for each cell and its heading becomes a section (F-SCN-03)', () => {
    const p = page([['Items', 100, 300], ['Item', 110, 345], ['Quantity', 510, 345], ['Your name', 100, 560]], [...[0, 1, 2].flatMap((r) => [['cell', 100, 335 + r * 53, 397, 50], ['cell', 500, 335 + r * 53, 200, 50]] as [Shape['kind'], number, number, number, number][]), ['line', 240, 580, 500, 3]]);
    const got = recognise([p]);
    expect(got.tables).toEqual([{ title: 'Items', count: 4 }]);
    expect(got.fields.map((f) => [f.label, f.type, f.section, f.table])).toEqual([['Item, row 1', 'shortText', 'Items', 0], ['Quantity, row 1', 'number', 'Items', 0], ['Item, row 2', 'shortText', 'Items', 0], ['Quantity, row 2', 'number', 'Items', 0], ['Your name', 'shortText', undefined, undefined]]);
  });

  it('a place that is typed as signs is a line: ______ and ......', () => {
    const p: ScanPage = { width: 1556, height: 2200, shapes: [], words: [{ text: 'Name: ____________________', x: 100, y: 300, w: 400, h: 18, sure: 100 }, { text: 'Extension: ..............', x: 700, y: 300, w: 400, h: 18, sure: 100 }] };
    expect(recognise([p]).fields.map((f) => f.label)).toEqual(['Name', 'Extension']);
  });

  it('the title is the largest text, and headings become sections', () => {
    const p = page([['Your name', 100, 500], ['Your street', 100, 700]], [['line', 240, 520, 500, 3], ['line', 250, 720, 500, 3]]);
    p.words.push({ text: 'Lunch order', x: 100, y: 100, w: 400, h: 40, sure: 95 }, { text: 'PART 1: YOU', x: 100, y: 400, w: 200, h: 18, sure: 95 }, { text: 'Address', x: 100, y: 620, w: 160, h: 25, sure: 95 });
    const got = recognise([p]);
    expect(got.title).toBe('Lunch order');
    expect(got.fields.map((f) => f.section)).toEqual(['PART 1: YOU', 'Address']);
  });
});

describe('T-SCN-011: what a person has to check, and what is not used', () => {
  it('a star or the word required makes it required and asks for a check, and the star goes (F-SCN-01, D-61)', () => {
    const got = recognise([page([['Email *', 100, 300], ['Team (required)', 100, 400], ['Notes', 100, 500]], [['line', 260, 320, 400, 3], ['line', 300, 420, 400, 3], ['line', 240, 520, 400, 3]])]);
    expect(got.fields.map((f) => [f.label, f.required, f.checks])).toEqual([['Email', true, [CHECK.star]], ['Team', true, [CHECK.star]], ['Notes', false, []]]);
  });

  it('a text that was hard to read, an option without text and a question without text ask for a check', () => {
    const got = recognise([page([['Nqme', 100, 300, 40], ['Dish', 100, 500], ['Rice', 150, 540]], [['line', 240, 320, 400, 3], mark('circle', 110, 540), mark('circle', 410, 540), ['cell', 100, 800, 900, 50]])]);
    expect(got.fields.map((f) => f.checks)).toEqual([[CHECK.text], [CHECK.noOption], [CHECK.noLabel]]);
  });

  it('what is for the office and a signature are not questions, and both say why (F-SCN-02, D-60)', () => {
    const got = recognise([page([['Your name', 100, 300], ['For office use only', 120, 400], ['Checked by', 100, 500], ['Signature', 100, 640]], [['line', 240, 320, 400, 3], ['band', 100, 390, 1300, 36], ['line', 240, 520, 400, 3], ['line', 100, 630, 400, 3]])]);
    expect(got.fields.map((f) => f.label)).toEqual(['Your name']);
    expect(got.unused.map((u) => [u.text, u.reason])).toEqual([['Checked by', UNUSED.office], ['Signature', UNUSED.office]]);
    expect(recognise([page([['Signature', 100, 640]], [['line', 100, 630, 400, 3]])]).unused).toEqual([{ page: 1, text: 'Signature', reason: UNUSED.signature }]);
  });

  it('two halves of a name are marked as one (F-SCN-04)', () => {
    const got = recognise([page([['Family name', 100, 300], ['Given name', 800, 300]], [['line', 250, 320, 400, 3], ['line', 940, 320, 400, 3]])]);
    expect(got.fields[0]).toMatchObject({ label: 'Family name', nameWithNext: true, checks: [CHECK.name] });
    expect(got.fields[1]?.checks).toEqual([]);
  });

  it('Address is the address input, but not when the paper asks for its parts', () => {
    const alone = page([['Address', 100, 300]], [['line', 240, 320, 400, 3]]);
    expect(one(alone)?.type).toBe('address');
    const parts = page([['Address', 100, 300], ['Postal code', 100, 400]], [['line', 240, 320, 400, 3], ['line', 250, 420, 400, 3]]);
    expect(one(parts)?.type).toBe('shortText');
  });

  it('an empty page gives nothing, and dirt is not a question', () => {
    expect(recognise([page([])])).toEqual({ title: '', tables: [], fields: [], unused: [] });
    expect(recognise([page([['|', 100, 300, 10], ['~', 300, 400, 5]], [['line', 200, 900, 500, 3]])]).fields).toEqual([]);
  });
});
