import { describe, expect, it } from 'vitest';
import { addQuestion, setQuestionLimits } from '../editor/commands.js';
import { changeType } from '../editor/typeChange.js';
import { getQuestion } from '../format/access.js';
import { checkForm } from '../format/validate.js';
import type { Form } from '../format/types.js';
import { diffForms } from '../history/diff.js';
import { exportForm, parseImport } from '../importExport.js';
import { purposeOf, PURPOSES } from './purpose.js';

const counter = (): (() => string) => {
  let n = 0;
  return () => `id-${String(++n).padStart(8, '0')}`;
};
const empty: Form = { formatVersion: 3, id: 'form-00000001', revision: 0, title: 'Lunch order', status: 'draft', root: 'root-00000001', items: { 'root-00000001': { id: 'root-00000001', kind: 'container', children: [] } } };

function withQuestion(type = 'shortText'): { form: Form; id: string } {
  const added = addQuestion(empty, { type, label: 'Full name' }, counter());
  if (!added.ok) throw new Error('add');
  return added.value;
}

describe('T-SUG-003: what the browser may fill in (F-SUG-02, D-62)', () => {
  it.each([['Name', 'name'], ['Your full name *', 'name'], ['Given name', 'given-name'], ['Surname', 'family-name'], ['Email address', 'email'], ['Mobile number', 'tel'], ['Address', 'address-line1'], ['Postal code', 'postal-code'], ['Birthday', 'bday'], ['Date of birth (DD MM YYYY)', 'bday']])('%s suggests %s', (label, purpose) => {
    expect(purposeOf(label)).toBe(purpose);
  });

  it.each([['Name of approver'], ['Emergency contact phone'], ['Name of the event'], ['Dish'], ['']])('%j suggests nothing, because it is not plainly about the person', (label) => {
    expect(purposeOf(label)).toBeUndefined();
  });

  it('is set and removed on short text only, and only with a known word', () => {
    const { form, id } = withQuestion();
    const set = setQuestionLimits(form, id, { purpose: 'name' });
    expect(set.ok && getQuestion(set.value, id)?.purpose).toBe('name');
    if (!set.ok) return;
    const gone = setQuestionLimits(set.value, id, { purpose: null });
    expect(gone.ok && getQuestion(gone.value, id)).not.toHaveProperty('purpose');
    expect(setQuestionLimits(form, id, { purpose: 'cc-number' as never }).ok).toBe(false);
    const email = withQuestion('email');
    expect(setQuestionLimits(email.form, email.id, { purpose: 'name' }).ok).toBe(false);
  });

  it('a form from outside with another word is refused, such as one for a payment card', () => {
    const { form, id } = withQuestion();
    for (const purpose of ['cc-number', 'current-password', 'on', 5]) expect(checkForm({ ...form, items: { ...form.items, [id]: { ...form.items[id], purpose } } }).ok).toBe(false);
    for (const purpose of PURPOSES) expect(checkForm({ ...form, items: { ...form.items, [id]: { ...form.items[id], purpose } } }).ok).toBe(true);
  });

  it('goes into the file and back, shows in the history, and goes away with another kind', () => {
    const { form, id } = withQuestion();
    const set = setQuestionLimits(form, id, { purpose: 'name' });
    if (!set.ok) throw new Error('set');
    const back = parseImport(exportForm(set.value), { ids: counter() });
    expect(back.ok && getQuestion(back.form, id)?.purpose).toBe('name');
    expect(diffForms(form, set.value).changed[0]?.fields).toEqual(['filled in by the browser']);
    const other = changeType(set.value, id, 'longText', { confirmed: true });
    expect(other.ok && getQuestion(other.value.form, id)).not.toHaveProperty('purpose');
  });
});
