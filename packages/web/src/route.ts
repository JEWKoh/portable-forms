import { useSyncExternalStore } from 'react';
import { ID_PATTERN } from '@portable-forms/core';

/** Hash routes, so a static site (GitHub Pages) needs no rules on the server (F-STO-02, UIUX.md). */
export type Route =
  | { name: 'list' }
  | { name: 'editor'; id: string }
  | { name: 'answers'; id: string }
  | { name: 'history'; id: string }
  | { name: 'historyEntry'; id: string; entryId: string }
  | { name: 'import' }
  | { name: 'fill'; id: string }
  | { name: 'unknown' };

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '');
  if (path === '' || path === '/') return { name: 'list' };
  const parts = path.replace(/^\//, '').split('/');
  const [first, id, third, fourth] = parts;
  const good = id !== undefined && ID_PATTERN.test(id);
  if (first === 'import' && parts.length === 1) return { name: 'import' };
  if (first === 'forms' && good && third === 'history' && parts.length === 3) return { name: 'history', id };
  if (first === 'forms' && good && third === 'history' && parts.length === 4 && fourth !== undefined && ID_PATTERN.test(fourth)) return { name: 'historyEntry', id, entryId: fourth };
  if (first === 'forms' && good && parts.length === 2) return { name: 'editor', id };
  if (first === 'forms' && good && parts.length === 3 && third === 'answers') return { name: 'answers', id };
  if (first === 'f' && good && parts.length === 2) return { name: 'fill', id };
  return { name: 'unknown' };
}

export function hrefFor(route: Route): string {
  switch (route.name) {
    case 'list':
      return '#/';
    case 'editor':
      return `#/forms/${route.id}`;
    case 'answers':
      return `#/forms/${route.id}/answers`;
    case 'history':
      return `#/forms/${route.id}/history`;
    case 'historyEntry':
      return `#/forms/${route.id}/history/${route.entryId}`;
    case 'import':
      return '#/import';
    case 'fill':
      return `#/f/${route.id}`;
    case 'unknown':
      return '#/';
  }
}

function subscribe(listener: () => void): () => void {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parseRoute(hash);
}

export function go(route: Route): void {
  window.location.hash = hrefFor(route);
}

/** The address a respondent opens. It keeps the path of the site (GitHub Pages has one) and ends with the hash route. */
export function fillLink(formId: string): string {
  return `${window.location.href.split('#')[0] ?? ''}${hrefFor({ name: 'fill', id: formId })}`;
}
