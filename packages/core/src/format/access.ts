import type { Container, Form, Question } from './types.js';

export function getQuestion(form: Form, id: string): Question | undefined {
  const item = Object.hasOwn(form.items, id) ? form.items[id] : undefined;
  return item?.kind === 'question' ? item : undefined;
}

export function getContainer(form: Form, id: string): Container | undefined {
  const item = Object.hasOwn(form.items, id) ? form.items[id] : undefined;
  return item?.kind === 'container' ? item : undefined;
}

/** The container whose list holds this id. */
export function findParent(form: Form, id: string): Container | undefined {
  for (const item of Object.values(form.items)) {
    if (item.kind === 'container' && item.children.includes(id)) return item;
  }
  return undefined;
}

/** Question ids in the order of the form, walking containers from the root. "Earlier" means earlier here. */
export function orderedQuestionIds(form: Form): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const walk = (containerId: string): void => {
    if (seen.has(containerId)) return;
    seen.add(containerId);
    const container = getContainer(form, containerId);
    if (!container) return;
    for (const id of container.children) {
      if (getQuestion(form, id)) out.push(id);
      else walk(id);
    }
  };
  walk(form.root);
  return out;
}

/** The values of the options with these ids. An id that is no option of the question is left out. */
export function optionValues(question: Question, ids: readonly string[] | undefined): string[] {
  return (question.options ?? []).filter((o) => ids?.includes(o.id) === true).map((o) => o.value);
}

/** Every item id except the root, in the order of reading: a section, then its questions. */
export function orderedItemIds(form: Form): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const walk = (containerId: string): void => {
    if (seen.has(containerId)) return;
    seen.add(containerId);
    for (const id of getContainer(form, containerId)?.children ?? []) {
      if (!Object.hasOwn(form.items, id)) continue;
      out.push(id);
      walk(id);
    }
  };
  walk(form.root);
  return out;
}
