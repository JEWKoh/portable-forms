import { fail, ok, type Result } from '../errors.js';
import { findParent, getContainer } from '../format/access.js';
import type { Container, Form, Item } from '../format/types.js';

/** A position in a list. `index` counts after the moved item has been taken out of that list (D-23). */
export interface Place {
  containerId: string;
  index: number;
}

function itemOf(form: Form, id: string): Item | undefined {
  return Object.hasOwn(form.items, id) ? form.items[id] : undefined;
}

/** The moved item, its old parent and the container it goes to, or the reason why not. */
function resolve(form: Form, id: string, containerId: string): Result<{ from: Container; to: Container; item: Item }> {
  const item = itemOf(form, id);
  const from = findParent(form, id);
  if (id === form.root) return fail('E_VALIDATION', id, 'root', 'The top container cannot move.');
  if (!item || !from) return fail('E_NOT_FOUND', id, 'exists', 'The item does not exist.');
  const target = itemOf(form, containerId);
  if (!target) return fail('E_NOT_FOUND', containerId, 'exists', 'The place does not exist.');
  const to = getContainer(form, containerId);
  if (!to) return fail('E_VALIDATION', containerId, 'container', 'Only a section or the top of the form can hold items.');
  if (to.id === id) return fail('E_VALIDATION', id, 'inside', 'An item cannot move into itself.');
  if (item.kind === 'container' && to.id !== form.root) return fail('E_VALIDATION', id, 'nested', 'A section can only stand in the top of the form.');
  return ok({ from, to, item });
}

function sameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/**
 * One command for drag, pick up and place, and the up and down buttons (D-23).
 * Changes the old and the new parent only. A move that leaves the item where it is returns the same form.
 */
export function moveItem(form: Form, id: string, place: Place): Result<Form> {
  const found = resolve(form, id, place.containerId);
  if (!found.ok) return found;
  const { from, to } = found.value;
  const rest = to.children.filter((c) => c !== id);
  if (!Number.isInteger(place.index) || place.index < 0 || place.index > rest.length) {
    return fail('E_VALIDATION', id, 'index', 'The item cannot move there.');
  }
  const children = [...rest.slice(0, place.index), id, ...rest.slice(place.index)];
  if (from.id === to.id) {
    if (sameOrder(children, from.children)) return ok(form);
    return ok({ ...form, items: { ...form.items, [to.id]: { ...to, children } } });
  }
  const left = { ...from, children: from.children.filter((c) => c !== id) };
  return ok({ ...form, items: { ...form.items, [from.id]: left, [to.id]: { ...to, children } } });
}

function listWithout(form: Form, containerId: string, id: string): string[] {
  return (getContainer(form, containerId)?.children ?? []).filter((c) => c !== id);
}

/** Every place of the top container, and of each section when a question is moved, in the order of reading. */
function candidates(form: Form, id: string): Place[] {
  const out: Place[] = [];
  const top = listWithout(form, form.root, id);
  const isQuestion = getContainer(form, id) === undefined;
  for (let i = 0; i <= top.length; i++) {
    out.push({ containerId: form.root, index: i });
    const next = top[i];
    if (!isQuestion || next === undefined || !getContainer(form, next)) continue;
    const size = listWithout(form, next, id).length;
    for (let j = 0; j <= size; j++) out.push({ containerId: next, index: j });
  }
  return out;
}

/** The places that moveItem accepts for this item and that change the form. The screen lights exactly these. */
export function possiblePlaces(form: Form, id: string): Place[] {
  if (id === form.root || !itemOf(form, id)) return [];
  return candidates(form, id).filter((place) => {
    const moved = moveItem(form, id, place);
    return moved.ok && moved.value !== form;
  });
}
