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
