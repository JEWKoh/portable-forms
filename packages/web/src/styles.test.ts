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
