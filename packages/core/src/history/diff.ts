import { getContainer } from '../format/access.js';
import type { Form, Item } from '../format/types.js';

export interface ItemRef {
  id: string;
  kind: 'question' | 'section';
  label: string;
}

export interface ItemChange extends ItemRef {
  /** label, help, required, type, options, condition, limits (question), title (section). */
  fields: string[];
}

export interface FormDiff {
  added: ItemRef[];
  removed: ItemRef[];
  changed: ItemChange[];
  moved: ItemRef[];
  /** title, description, closing date, answer limit. */
  settings: string[];
}

const SECTION_WORD = 'Untitled section';

function refOf(item: Item): ItemRef {
  if (item.kind === 'question') return { id: item.id, kind: 'question', label: item.label };
  return { id: item.id, kind: 'section', label: item.title ?? SECTION_WORD };
}

/** Every item id except the root, in the order of reading: a section, then its questions. */
function readingOrder(form: Form): string[] {
  const out: string[] = [];
  const walk = (containerId: string): void => {
    for (const id of getContainer(form, containerId)?.children ?? []) {
      if (!Object.hasOwn(form.items, id)) continue;
      out.push(id);
      if (getContainer(form, id)) walk(id);
    }
  };
  walk(form.root);
  return out;
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function fieldsChanged(before: Item, after: Item): string[] {
  if (before.kind === 'container' || after.kind === 'container') {
    return before.kind === 'container' && after.kind === 'container' && before.title !== after.title ? ['title'] : [];
  }
  const out: string[] = [];
  if (before.label !== after.label) out.push('label');
  if (before.help !== after.help) out.push('help');
  if (before.required !== after.required) out.push('required');
  if (before.type !== after.type) out.push('type');
  const labels = (q: typeof before): unknown => q.options?.map((o) => [o.id, o.label]);
  if (!same(labels(before), labels(after))) out.push('options');
  if (!same(before.condition, after.condition)) out.push('condition');
  if (before.minChoices !== after.minChoices || before.maxChoices !== after.maxChoices) out.push('limits');
  return out;
}

function parentsOf(form: Form): Map<string, string> {
  const out = new Map<string, string>();
  for (const item of Object.values(form.items)) {
    if (item.kind === 'container') for (const child of item.children) out.set(child, item.id);
  }
  return out;
}

/** The ids of a sequence that are not in its longest increasing run: the smallest set of items that moved. */
function outsideLongestRun(positions: number[]): Set<number> {
  const best: number[] = positions.map(() => 1);
  const from: number[] = positions.map(() => -1);
  let end = 0;
  for (let i = 0; i < positions.length; i++) {
    for (let j = 0; j < i; j++) {
      if ((positions[j] as number) < (positions[i] as number) && (best[j] as number) + 1 > (best[i] as number)) {
        best[i] = (best[j] as number) + 1;
        from[i] = j;
      }
    }
    if ((best[i] as number) > (best[end] as number)) end = i;
  }
  const inRun = new Set<number>();
  for (let i = positions.length > 0 ? end : -1; i >= 0; i = from[i] as number) inRun.add(i);
  return new Set(positions.map((_p, i) => i).filter((i) => !inRun.has(i)));
}

function movedIds(before: Form, after: Form): string[] {
  const was = parentsOf(before);
  const now = parentsOf(after);
  const out = new Set<string>();
  for (const [id, parent] of now) if (was.has(id) && was.get(id) !== parent) out.add(id);
  for (const item of Object.values(after.items)) {
    if (item.kind !== 'container') continue;
    const stayed = item.children.filter((id) => was.get(id) === item.id);
    const earlier = getContainer(before, item.id)?.children.filter((id) => stayed.includes(id)) ?? [];
    const outside = outsideLongestRun(stayed.map((id) => earlier.indexOf(id)));
    stayed.forEach((id, i) => outside.has(i) && out.add(id));
  }
  return readingOrder(after).filter((id) => out.has(id));
}

function settingsChanged(before: Form | undefined, after: Form): string[] {
  if (!before) return [];
  const out: string[] = [];
  if (before.title !== after.title) out.push('title');
  if (before.description !== after.description) out.push('description');
  if (before.closesAt !== after.closesAt) out.push('closing date');
  if (before.maxAnswers !== after.maxAnswers) out.push('answer limit');
  return out;
}

/** What differs between two forms (F-HIS-06). With no form before, everything is added. */
export function diffForms(before: Form | undefined, after: Form): FormDiff {
  const prior: Form = before ?? { ...after, items: {} };
  const had = (id: string): boolean => Object.hasOwn(prior.items, id);
  const old = (id: string): Item => prior.items[id] as Item;
  const itemsNow = readingOrder(after);
  const changed: ItemChange[] = [];
  for (const id of itemsNow) {
    const fields = had(id) ? fieldsChanged(old(id), after.items[id] as Item) : [];
    if (fields.length > 0) changed.push({ ...refOf(after.items[id] as Item), fields });
  }
  return {
    added: itemsNow.filter((id) => !had(id)).map((id) => refOf(after.items[id] as Item)),
    removed: readingOrder(prior).filter((id) => !Object.hasOwn(after.items, id)).map((id) => refOf(old(id))),
    changed,
    moved: movedIds(prior, after).map((id) => refOf(after.items[id] as Item)),
    settings: settingsChanged(before, after),
  };
}
