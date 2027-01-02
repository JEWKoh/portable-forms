import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the first rule whose selector list holds exactly this selector, outside any media query. */
function rule(selector: string): string {
  const blocks = [...css.matchAll(/(^|\n)([^{}@]+)\{([^{}]*)\}/g)];
  const found = blocks.find((m) => (m[2] ?? '').split(',').some((s) => s.trim() === selector));
  if (!found) throw new Error(`No rule for ${selector}`);
  return found[3] ?? '';
}

describe('phone layout rules', () => {
  it('F-FRM-01: the tag of a row never wraps', () => {
    expect(rule('.row-tag')).toMatch(/white-space:\s*nowrap/);
  });

  it('F-FRM-01: the number and the label sit on one line of their own, and the number does not shrink', () => {
    expect(rule('.row-head')).toMatch(/display:\s*flex/);
    expect(rule('.row-num')).toMatch(/flex:\s*none/);
    expect(rule('.row-label')).toMatch(/overflow-wrap:\s*anywhere/);
  });

  it('F-FRM-01: the up and down buttons are 44 px high and do not stretch to the height of the row', () => {
    expect(rule('.row-move')).toMatch(/align-self:\s*flex-start/);
    expect(rule('.row-move button')).toMatch(/height:\s*44px/);
    expect(rule('.row-move button')).not.toMatch(/height:\s*100%/);
  });

  it('F-FRM-01: Copy link stays on one line and the link field takes the rest of the row', () => {
    expect(rule('.share-row button')).toMatch(/white-space:\s*nowrap/);
    expect(rule('.share-row input')).toMatch(/flex:\s*1/);
  });

  it('F-FRM-01: the Delete button under an answer or a form has space above it', () => {
    expect(rule('ol.answers > li > button')).toMatch(/margin-top:\s*0\.75rem/);
  });
});

describe('moving and focus rules (F-MOV-03, F-MOV-04, F-A11Y-01)', () => {
  it('T-MOV-003: a lit place is a button of 44 px at least', () => {
    expect(rule('.place-button')).toMatch(/min-height:\s*44px/);
    expect(rule('.place-button')).toMatch(/width:\s*100%/);
  });

  it('T-MOV-004: the drag handle is 44 px wide and high and keeps the finger from scrolling', () => {
    expect(rule('.row-drag')).toMatch(/width:\s*44px/);
    expect(css).toMatch(/\.row-line,\s*\.section-head\s*\{[^}]*-webkit-user-select:\s*none/);
    expect(rule('.row-drag')).toMatch(/min-height:\s*44px/);
    expect(rule('.row-drag')).toMatch(/touch-action:\s*none/);
  });

  it('T-MOV-004: while a question is held the list drops the tags, the buttons and the notes, so a long form fits', () => {
    const hidden = css.match(/\.list-side\.shrunk \.row-tag[^{]*\{([^}]*)\}/)?.[1] ?? '';
    expect(hidden).toMatch(/display:\s*none/);
    expect(css).toMatch(/\.list-side\.shrunk \.row-move/);
    expect(css).toMatch(/\.list-side\.shrunk \.tie/);
  });

  it('T-MOV-004: the short transition of the rows is switched off when the person asks for less motion', () => {
    expect(css).toMatch(/\.list-side \.row,\s*\.list-side \.place\s*\{[^}]*transition:/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[^@]*transition:\s*none\s*!important/);
  });

  it('T-MOV-003: text for a screen reader is hidden by clipping, not by display, so it is still read', () => {
    expect(rule('.sr-only')).not.toMatch(/display:\s*none/);
    expect(rule('.sr-only')).toMatch(/clip-path/);
  });

  it('F-A11Y-01: the hidden attribute wins over the display of a class', () => {
    expect(rule('[hidden]')).toMatch(/display:\s*none\s*!important/);
  });
});

describe('the Add question list and the Limits section (F-ADD-01, F-LIM-01)', () => {
  it('T-ADD-001: a row of the Add question list is a whole-row button of 44 px at least', () => {
    expect(rule('.kind-row')).toMatch(/min-height:\s*44px/);
    expect(rule('.kind-row')).toMatch(/width:\s*100%/);
  });

  it('T-ADD-001: the picture of a row has a fixed size, so the text does not move', () => {
    expect(rule('.kind-icon')).toMatch(/width:\s*\d+px/);
    expect(rule('.kind-icon')).toMatch(/flex:\s*none/);
  });

  it('T-LIM-005: the button that opens Limits is 44 px high', () => {
    expect(rule('.limits-toggle')).toMatch(/min-height:\s*44px/);
  });
});

describe('F-TST-04: a mistake that appears moves no button (D-53, D-91)', () => {
  it('the line of the count has a place of its own once Send or Next was pressed, as high as the sentence and the button stacked (D-95)', () => {
    expect(rule('.fill.attempted .mistake-line')).toMatch(/min-height:\s*4\.25rem/);
  });

  it('the sentence stands above the button at every width, so the line never wraps into a second row (D-95)', () => {
    const line = rule('.mistake-line');
    expect(line).toMatch(/flex-direction:\s*column/);
    expect(line).toMatch(/align-items:\s*flex-start/);
    expect(line).not.toMatch(/flex-wrap:\s*wrap/);
  });

  it('a field without a mistake keeps the height of a mistake after that, so the mistake comes and goes in its place', () => {
    expect(rule('.fill.attempted .field:not(.wrong)::after')).toMatch(/height:\s*1\.5625rem/);
    const error = rule('.fill.attempted .field .error');
    expect(error).toMatch(/min-height:\s*1\.5625rem/);
    expect(error).toMatch(/padding-top:\s*0\.25rem/);
    expect(error).toMatch(/line-height:\s*1\.5/);
    expect(error).toMatch(/box-sizing:\s*border-box/);
  });

  it('a mistake has no margin above it, so no margin can collapse with the counter or hint before it (D-95)', () => {
    expect(rule('.fill.attempted .field .error')).toMatch(/margin-top:\s*0(;|\s|$)/);
  });

  it('no rule of the fill page puts the buttons out of the flow, so nothing lies over the mistakes', () => {
    expect(rule('.actions')).not.toMatch(/position:\s*(fixed|absolute)/);
  });
});
