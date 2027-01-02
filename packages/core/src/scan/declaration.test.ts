import { describe, expect, it } from 'vitest';
import { checkForm } from '../format/validate.js';
import { counter } from '../testing/fixtures.js';
import { declarationIn } from './declaration.js';
import { reviewToForm, startReview } from './review.js';
import type { Scan, ScanField } from './types.js';

const field = (label: string, more: Partial<ScanField> = {}): ScanField => ({ page: 1, box: { x: 10, y: 10, w: 100, h: 20 }, type: 'shortText', label, required: false, checks: [], ...more });
const scan = (more: Partial<Scan> = {}): Scan => ({ title: 'Visit form', tables: [], fields: [field('Name')], unused: [], ...more });
const unused = (text: string): Scan['unused'] => [{ page: 1, text, reason: 'Text that asks nothing' }];

describe('T-DCL-001: a scan that holds a declaration suggests the declaration Page (F-DCL-01, D-98)', () => {
  it.each(['I declare that the information above is true', 'I confirm that the information given is correct.', 'I hereby certify that all of this is right', 'We declare that we have read the rules', 'I agree that my photo may be used'])('finds the words in a text the scan did not use: %s', (text) => {
    expect(declarationIn(scan({ unused: unused(text) }))).toBe(text);
  });

  it('finds the words in the label of a tick box that the scan made an I agree question', () => {
    const text = 'I confirm that the information I gave is true';
    expect(declarationIn(scan({ fields: [field('Name'), field(text, { type: 'agree' })] }))).toBe(text);
  });

  it('finds nothing in ordinary words, or in a question that only starts like them', () => {
    expect(declarationIn(scan())).toBeUndefined();
    expect(declarationIn(scan({ unused: unused('Please return this form to the front desk') }))).toBeUndefined();
    expect(declarationIn(scan({ unused: unused('Did you declare your goods at the border?') }))).toBeUndefined();
    expect(declarationIn(scan({ fields: [field('I confirm that the information is right', { type: 'shortText' })] }))).toBeUndefined();
  });

  it('gives the first of several, and works on a review too', () => {
    const many = scan({ unused: [...unused('I declare that A is true'), ...unused('I declare that B is true')] });
    expect(declarationIn(many)).toBe('I declare that A is true');
    expect(declarationIn(startReview(many, counter('id')))).toBe('I declare that A is true');
  });

  it('the form made from such a scan is still a valid form of format 4', () => {
    const made = reviewToForm(startReview(scan({ unused: unused('I declare that the information above is true') }), counter('id')), 'Visit form', counter('new'));
    expect(made.ok && checkForm(made.value).ok).toBe(true);
  });
});
