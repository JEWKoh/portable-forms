import { useRef } from 'react';
import { getContainer, orderedItemIds, type Form } from '@portable-forms/core';
import { neighboursOf, type Neighbours } from './neighbours';

/** What decides the neighbours: which items stand in which list. Typing in a label changes none of it. */
function structureOf(form: Form): string {
  return orderedItemIds(form)
    .map((id) => `${id}>${getContainer(form, id)?.children.join(',') ?? ''}`)
    .join(';');
}

/** The neighbours of every item, made again only when the order or the sections change. */
export function useNeighbours(form: Form): ReadonlyMap<string, Neighbours> {
  const cache = useRef<{ key: string; value: ReadonlyMap<string, Neighbours> } | undefined>(undefined);
  const key = `${getContainer(form, form.root)?.children.join(',') ?? ''}|${structureOf(form)}`;
  if (cache.current?.key !== key) cache.current = { key, value: neighboursOf(form) };
  return cache.current.value;
}
