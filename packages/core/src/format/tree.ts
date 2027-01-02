import type { Form, Item, Layout } from './types.js';

/** What an item is in the tree (D-79). A container without a level is a Section. */
export type Role = 'root' | 'stage' | 'page' | 'section' | 'question' | 'info';

export function roleOf(item: Item, isRoot: boolean): Role {
  if (item.kind === 'question') return 'question';
  if (item.kind === 'info') return 'info';
  if (isRoot) return 'root';
  return item.level ?? 'section';
}

/** The one table of which child fits in which parent. The validator, the import and the move command read it (D-79). */
export function mayHold(parent: Role, child: Role, layout: Layout | undefined): boolean {
  switch (parent) {
    case 'root':
      return layout === 'wizard' ? child === 'page' || child === 'stage' : child === 'section' || child === 'question' || child === 'info';
    case 'stage':
      return child === 'page';
    case 'page':
      return child === 'section' || child === 'question' || child === 'info';
    case 'section':
      return child === 'question' || child === 'info';
    case 'question':
    case 'info':
      return false;
  }
}

/** The layout of a form, with one long page with load all when it has none (D-80). */
export function layoutOf(form: Pick<Form, 'layout'>): Layout {
  return form.layout ?? 'all';
}
