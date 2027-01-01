import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { INPUT_TYPES } from '@portable-forms/core';
import { KINDS, kindName } from './kinds';

describe('the table of inputs carries the words and the picture (F-ADD-02, D-39)', () => {
  it('T-ADD-002: every input type that core knows has a row with a name, a picture and a help line', () => {
    for (const type of INPUT_TYPES) {
      const row = KINDS.find((k) => k.type === type);
      expect(row, `no row for ${type}`).toBeDefined();
      expect(row?.name.trim(), `no name for ${type}`).not.toBe('');
      expect(row?.help.trim(), `no help line for ${type}`).not.toBe('');
      expect(typeof row?.Icon, `no icon for ${type}`).toBe('function');
    }
  });

  it('T-ADD-002: no row is for a type that core does not know, and no type has two rows', () => {
    const types = KINDS.map((k) => k.type);
    expect(new Set(types).size).toBe(types.length);
    for (const type of types) expect(INPUT_TYPES as readonly string[]).toContain(type);
  });

  it('T-ADD-002: the names and help lines are the words of UIUX.md', () => {
    expect(KINDS.map((k) => [k.type, k.name, k.help])).toEqual([
      ['shortText', 'Short text', 'One line, such as a name'],
      ['longText', 'Message box', 'Several lines of text'],
      ['email', 'Email', 'Checks that it looks like an email address'],
      ['radio', 'Single choice', 'People pick one answer'],
      ['checkboxes', 'Multiple choice', 'People pick one or more answers'],
      ['phone', 'Phone number', 'Checks that it looks like a phone number'],
      ['url', 'Web address', 'Only links that start with http or https'],
      ['number', 'Number', 'A number, with an optional unit and limits'],
      ['yesNo', 'Yes or no', 'Two buttons, Yes and No'],
      ['dropdown', 'Dropdown', 'A list with a search box, for many options'],
      ['rating', 'Star rating', 'People give a number of stars'],
      ['agree', 'I agree', 'A box to tick, such as for the terms'],
      ['slider', 'Slider', 'Drag along a scale, with a number box'],
      ['rangeSlider', 'Range slider', 'Two values on one scale, a low and a high'],
      ['date', 'Date', 'A day from a calendar, or typed'],
      ['dateRange', 'Date range', 'A first day and a last day'],
      ['time', 'Time', 'A time of day, such as 09:30'],
      ['datetime', 'Date and time', 'A day and a time with its time zone'],
      ['ranking', 'Ranking', 'People put the options in order'],
      ['address', 'Address', 'Singapore or any country'],
    ]);
    expect(kindName('radio')).toBe('Single choice');
    expect(kindName('checkboxes')).toBe('Multiple choice');
  });

  it('T-ADD-002: each picture is inline SVG, hidden from a screen reader, drawn with the text colour, and loads nothing', () => {
    for (const row of KINDS) {
      const html = renderToStaticMarkup(<row.Icon />);
      expect(html, row.type).toMatch(/^<svg\b/);
      expect(html, row.type).toContain('aria-hidden="true"');
      expect(html, row.type).toContain('currentColor');
      expect(html, row.type).not.toMatch(/<image|<script|href=|xlink|style=|url\(/);
    }
  });

  it('T-ADD-002: the pictures differ from one another', () => {
    const drawn = KINDS.map((row) => renderToStaticMarkup(<row.Icon />));
    expect(new Set(drawn).size).toBe(KINDS.length);
  });
});

describe('the new rows of Part 3 (T-ADD-004)', () => {
  it('T-ADD-004: each simple input has a picture, a name and one line, and the name is not used twice', () => {
    const simple = ['phone', 'url', 'number', 'yesNo', 'dropdown', 'rating', 'agree'];
    const rows = KINDS.filter((k) => simple.includes(k.type));
    expect(rows.map((r) => r.type)).toEqual(simple);
    expect(new Set(KINDS.map((k) => k.name)).size).toBe(KINDS.length);
    for (const row of rows) expect(row.help.length, row.type).toBeLessThanOrEqual(60);
  });
});

describe('the other rows of Part 3 (T-ADD-004)', () => {
  it('T-ADD-004: each of the other inputs has a picture, a name and one line of at most 60 characters', () => {
    const more = ['slider', 'rangeSlider', 'date', 'dateRange', 'time', 'datetime', 'ranking'];
    const rows = KINDS.filter((k) => more.includes(k.type));
    expect(rows.map((r) => r.type)).toEqual(more);
    expect(KINDS).toHaveLength(20);
    for (const row of rows) {
      expect(row.help.length, row.type).toBeLessThanOrEqual(60);
      expect(renderToStaticMarkup(<row.Icon />), row.type).toContain('<svg');
    }
  });
});
