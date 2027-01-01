import { findParent, getContainer, orderedItemIds, type Form, type Place } from '@portable-forms/core';

export interface Neighbours {
  up?: Place;
  down?: Place;
}

/** Every place an item could stand, in the order of reading, as the core lists them before it drops the one where the item stands. */
function slotsOf(form: Form, id: string, isQuestion: boolean): Place[] {
  const without = (containerId: string): string[] => (getContainer(form, containerId)?.children ?? []).filter((c) => c !== id);
  const top = without(form.root);
  const out: Place[] = [];
  for (let i = 0; i <= top.length; i++) {
    out.push({ containerId: form.root, index: i });
    const next = top[i];
    if (!isQuestion || next === undefined || !getContainer(form, next)) continue;
    const size = without(next).length;
    for (let j = 0; j <= size; j++) out.push({ containerId: next, index: j });
  }
  return out;
}

/**
 * The places next to where each item stands: the one before and the one after in the order of reading.
 * Up and Down move an item there with the one move command, so they cross the border of a section (F-MOV-05).
 * The places come from the same walk as `possiblePlaces`, so a place that is offered is a place that works.
 */
export function neighboursOf(form: Form): Map<string, Neighbours> {
  const out = new Map<string, Neighbours>();
  for (const id of orderedItemIds(form)) {
    const parent = findParent(form, id);
    const item = form.items[id];
    if (!parent || !item) continue;
    const here = parent.children.indexOf(id);
    const slots = slotsOf(form, id, item.kind === 'question');
    const at = slots.findIndex((p) => p.containerId === parent.id && p.index === here);
    const found: Neighbours = {};
    const up = slots[at - 1];
    const down = slots[at + 1];
    if (at > 0 && up) found.up = up;
    if (at >= 0 && down) found.down = down;
    out.set(id, found);
  }
  return out;
}
