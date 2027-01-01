import { FORMAT_VERSION, newId, type Form } from '@portable-forms/core';

/** A new empty draft with its top container. The client makes every id (D-07). */
export function createBlankForm(title: string, ids: () => string = newId): Form {
  const root = ids();
  return {
    formatVersion: FORMAT_VERSION,
    id: ids(),
    revision: 0,
    title,
    status: 'draft',
    root,
    items: { [root]: { id: root, kind: 'container', children: [] } },
  };
}
