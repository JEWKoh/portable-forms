import { createDeviceBackend } from './device';
import { createHttpBackend } from './http';
import { openIdbStore } from './idb';
import type { FormsBackend } from './types';

export type Mode = 'server' | 'device';

/** Chosen when the bundle is built: VITE_PF_MODE=device for the static site, anything else for the server. */
export function buildMode(): Mode {
  const raw: unknown = import.meta.env['VITE_PF_MODE'];
  return raw === 'device' ? 'device' : 'server';
}

export async function createBackend(mode: Mode = buildMode()): Promise<FormsBackend> {
  if (mode === 'server') return createHttpBackend();
  return createDeviceBackend(await openIdbStore());
}

export * from './types';
export { sentenceFor } from './messages';
