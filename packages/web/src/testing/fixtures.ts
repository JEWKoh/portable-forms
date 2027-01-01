import { addQuestion, addSection, editQuestion, moveItem, type Form, type InputType, type Result } from '@portable-forms/core';
import { createBlankForm } from '../forms';

/** Unwraps a core result in a test. A refusal fails the test with its message. */
export function must<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`${result.code}: ${result.problems.map((p) => p.message).join(' ')}`);
  return result.value;
}

/** Ids that are the same on every run, at least 8 characters as the id pattern needs. */
export function counter(prefix = 'tid'): () => string {
  let n = 0;
  return () => `${prefix}-${String(++n).padStart(6, '0')}`;
}

export interface Built {
  form: Form;
  ids: Record<string, string>;
}

/**
 * A draft built with the core commands. `spec` lists questions in order: the label, the type and what to change.
 * `ids` maps each label to its question id.
 */
export function buildForm(title: string, spec: { label: string; type?: InputType; required?: boolean; options?: string[]; when?: { label: string; op: 'oneOf' | 'noneOf' | 'given'; options?: string[] } }[], idPrefix = 'tid'): Built {
  const next = counter(idPrefix);
  let form = createBlankForm(title, next);
  const ids: Record<string, string> = {};
  for (const q of spec) {
    const added = must(addQuestion(form, { type: q.type ?? 'shortText', label: q.label }, next));
    form = added.form;
    ids[q.label] = added.id;
    const patch: Parameters<typeof editQuestion>[2] = {};
    if (q.required) patch.required = true;
    if (q.options) patch.options = q.options.map((label) => ({ label }));
    form = must(editQuestion(form, added.id, patch, next));
  }
  for (const q of spec) {
    if (!q.when) continue;
    const sourceId = ids[q.when.label];
    const id = ids[q.label];
    if (!sourceId || !id) throw new Error('unknown label in the spec');
    const source = form.items[sourceId];
    const values = (q.when.options ?? []).map((label) => (source?.kind === 'question' ? source.options?.find((o) => o.label === label)?.id : undefined) ?? '');
    form = must(editQuestion(form, id, { condition: { questionId: sourceId, op: q.when.op, ...(q.when.op === 'given' ? {} : { values }) } }, next));
  }
  return { form, ids };
}

export function survey(): Built {
  return buildForm('Event feedback', [
    { label: 'Did you enjoy it?', type: 'radio', required: true, options: ['Yes', 'No'] },
    { label: 'What went wrong?', required: true, when: { label: 'Did you enjoy it?', op: 'oneOf', options: ['No'] } },
    { label: 'Tell us more', type: 'longText', when: { label: 'What went wrong?', op: 'given' } },
    { label: 'Email', type: 'email' },
  ]);
}

/** The questions with these labels go into new sections, in order, each with its title. The other questions stay in the top container. A section goes after the question named in `after`, else at the end. */
export function sectioned(built: Built, sections: { title?: string; labels: string[]; after?: string }[], idPrefix = 'sec'): Form {
  const next = counter(idPrefix);
  let form = built.form;
  for (const section of sections) {
    const afterId = section.after === undefined ? undefined : built.ids[section.after];
    const base = section.title === undefined ? { id: next() } : { id: next(), title: section.title };
    const added = must(addSection(form, afterId === undefined ? base : { ...base, afterId }));
    form = added.form;
    for (const [index, label] of section.labels.entries()) {
      const id = built.ids[label];
      if (!id) throw new Error(`No question "${label}"`);
      form = must(moveItem(form, id, { containerId: added.id, index }));
    }
  }
  return form;
}

/** A, Extras [B, C], D, E: five questions with a section in the middle. */
export function middle(): { form: Form; ids: Record<string, string> } {
  const built = buildForm('Event feedback', ['A', 'B', 'C', 'D', 'E'].map((label) => ({ label })));
  return { form: sectioned(built, [{ title: 'Extras', labels: ['B', 'C'], after: 'A' }]), ids: built.ids };
}
