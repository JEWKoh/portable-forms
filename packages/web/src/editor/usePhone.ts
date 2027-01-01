import { useSyncExternalStore } from 'react';

/** The same width rule as the style sheet: up to 719 px an open question covers the list. */
export const PHONE_QUERY = '(max-width: 719px)';

const query = (): MediaQueryList | undefined => (typeof window.matchMedia === 'function' ? window.matchMedia(PHONE_QUERY) : undefined);

function subscribe(listener: () => void): () => void {
  const media = query();
  media?.addEventListener('change', listener);
  return () => media?.removeEventListener('change', listener);
}

/** True on a phone layout. Without matchMedia (an old browser, a test) the screen counts as wide. */
export function usePhone(): boolean {
  return useSyncExternalStore(subscribe, () => query()?.matches ?? false);
}
