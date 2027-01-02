import { addQuestion, addSection, editQuestion, moveItem, type Container, type Form, type InputType, type Item, type Result } from '@portable-forms/core';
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

export interface WizardQuestion {
  label: string;
  type?: InputType;
  required?: boolean;
  /** Labels of the options of a choice question. */
  options?: string[];
}

export interface WizardPageSpec {
  title: string;
  /** Pages that follow one another with the same Stage title are in one Stage. */
  stage?: string;
  /** The Page shows only when the earlier choice question has this option chosen. */
  when?: { label: string; option: string };
  /** Information texts, put at the start of the Page. Their ids are in `ids` as "info:" and the words. */
  info?: string[];
  /** The Page is a declaration Page (D-84). */
  declaration?: boolean;
  questions: WizardQuestion[];
}

const snake = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

/**
 * A Wizard of format 4 written by hand, because the editor commands for Pages come later. `ids` maps each question label to its id and
 * each Page title to the id of the Page, written "page:Title". A Stage is written "stage:Title".
 */
export function wizardOf(title: string, pages: WizardPageSpec[]): Built {
  const base = createBlankForm(title, counter('wiz'));
  const items: Form['items'] = {};
  const ids: Record<string, string> = {};
  const top: string[] = [];
  let stage: { title: string; id: string; children: string[] } | undefined;
  let q = 0;
  for (const [pageIndex, spec] of pages.entries()) {
    const children: string[] = [];
    for (const words of spec.info ?? []) {
      const id = `info-wiz-${String(Object.keys(items).length + 1).padStart(6, '0')}`;
      items[id] = { id, kind: 'info', text: words } as unknown as Item;
      ids[`info:${words}`] = id;
      children.push(id);
    }
    for (const question of spec.questions) {
      const id = `q-wiz-${String(++q).padStart(6, '0')}`;
      const type = question.type ?? 'shortText';
      items[id] = {
        id,
        kind: 'question',
        type,
        label: question.label,
        required: question.required === true,
        dataName: snake(question.label),
        ...(question.options ? { options: question.options.map((label, i) => ({ id: `opt-${q}-${String(i + 1).padStart(4, '0')}`, label, value: snake(label) })) } : {}),
      };
      ids[question.label] = id;
      children.push(id);
    }
    const pageId = `page-wiz-${String(pageIndex + 1).padStart(6, '0')}`;
    let condition: Container['condition'];
    if (spec.when) {
      const source = items[ids[spec.when.label] ?? ''];
      const option = source?.kind === 'question' ? source.options?.find((o) => o.label === spec.when?.option) : undefined;
      if (!source || !option) throw new Error('unknown condition in the spec');
      condition = { questionId: source.id, op: 'oneOf', values: [option.id] };
    }
    items[pageId] = { id: pageId, kind: 'container', level: 'page', title: spec.title, children, ...(condition ? { condition } : {}), ...(spec.declaration ? { declaration: true } : {}) };
    ids[`page:${spec.title}`] = pageId;
    if (spec.stage === undefined) {
      stage = undefined;
      top.push(pageId);
    } else if (stage?.title === spec.stage) {
      stage.children.push(pageId);
    } else {
      stage = { title: spec.stage, id: `stage-wiz-${String(top.length + 1).padStart(6, '0')}`, children: [pageId] };
      items[stage.id] = { id: stage.id, kind: 'container', level: 'stage', title: stage.title, children: stage.children };
      ids[`stage:${spec.stage}`] = stage.id;
      top.push(stage.id);
    }
  }
  items[base.root] = { id: base.root, kind: 'container', children: top };
  return { form: { ...base, layout: 'wizard', items }, ids };
}

/** A form of one long page with information texts added. Each goes right before the question named in `before`, or at the end. */
export function withInfoTexts(built: Built, texts: { text: string; before?: string }[]): Form {
  const form = built.form;
  const root = form.items[form.root] as Container;
  const children = [...root.children];
  const items: Form['items'] = { ...form.items };
  for (const [index, spec] of texts.entries()) {
    const id = `info-lng-${String(index + 1).padStart(6, '0')}`;
    items[id] = { id, kind: 'info', text: spec.text } as unknown as Item;
    built.ids[`info:${spec.text}`] = id;
    const at = spec.before === undefined ? -1 : children.indexOf(built.ids[spec.before] ?? '');
    if (at === -1) children.push(id);
    else children.splice(at, 0, id);
  }
  items[form.root] = { ...root, children };
  return { ...form, items };
}
