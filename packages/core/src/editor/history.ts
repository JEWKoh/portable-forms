import type { Form, Item } from '../format/types.js';

/** A change of one item (undefined = absent), or of the title or description. */
type Patch =
  | { kind: 'item'; id: string; before: Item | undefined; after: Item | undefined }
  | { kind: 'field'; key: 'title' | 'description' | 'closing' | 'review'; before: string | boolean | undefined; after: string | boolean | undefined };

const MAX_STEPS = 100;

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function diff(before: Form, after: Form): Patch[] {
  const patches: Patch[] = [];
  for (const key of ['title', 'description', 'closing', 'review'] as const) {
    if (before[key] !== after[key]) patches.push({ kind: 'field', key, before: before[key], after: after[key] });
  }
  const ids = new Set([...Object.keys(before.items), ...Object.keys(after.items)]);
  for (const id of ids) {
    const a = Object.hasOwn(before.items, id) ? before.items[id] : undefined;
    const b = Object.hasOwn(after.items, id) ? after.items[id] : undefined;
    if (a !== b && !same(a, b)) patches.push({ kind: 'item', id, before: a, after: b });
  }
  return patches;
}

function apply(form: Form, patches: Patch[], forward: boolean): Form {
  const next: Form = { ...form, items: { ...form.items } };
  for (const p of patches) {
    const value = forward ? p.after : p.before;
    if (p.kind === 'item') {
      if (value === undefined) delete next.items[p.id];
      else next.items[p.id] = value as Item;
    } else if (value === undefined) delete next[p.key];
    else (next as unknown as Record<string, unknown>)[p.key] = value;
  }
  return next;
}

/**
 * Undo and redo by patches. Each recorded change keeps what it replaced, so undoing it is its inverse.
 * Undo is applied to the current form, so a revision saved in between is kept.
 */
export class History {
  private undoStack: Patch[][] = [];
  private redoStack: Patch[][] = [];

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  record(before: Form, after: Form): void {
    const patches = diff(before, after);
    if (patches.length === 0) return;
    this.undoStack.push(patches);
    if (this.undoStack.length > MAX_STEPS) this.undoStack.shift();
    this.redoStack = [];
  }

  undo(current: Form): Form | undefined {
    const patches = this.undoStack.pop();
    if (!patches) return undefined;
    this.redoStack.push(patches);
    return apply(current, patches, false);
  }

  redo(current: Form): Form | undefined {
    const patches = this.redoStack.pop();
    if (!patches) return undefined;
    this.undoStack.push(patches);
    return apply(current, patches, true);
  }
}
