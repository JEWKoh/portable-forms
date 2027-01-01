import { createMemoryStore, type Form, type Store } from '@portable-forms/core';
import { createDeviceBackend } from '../backend/device';
import type { FormsBackend } from '../backend/types';

export interface Seeded {
  backend: FormsBackend;
  store: Store;
}

/** A device backend on a memory store, with the forms already created, so the form ids stay the ones given. */
export async function seeded(...forms: Form[]): Promise<Seeded> {
  const store = createMemoryStore();
  const backend = createDeviceBackend(store);
  for (const form of forms) await backend.createForm(form);
  return { backend, store };
}

/** The same backend with some calls replaced, for a failing or slow server. */
export function wrap(backend: FormsBackend, overrides: Partial<FormsBackend>): FormsBackend {
  return { ...backend, ...overrides };
}

/** A device backend whose clock the test moves by hand, with the forms already created. */
export async function seededAt(clock: { now: number }, ...forms: Form[]): Promise<Seeded> {
  const store = createMemoryStore();
  const backend = createDeviceBackend(store, () => new Date(clock.now));
  for (const form of forms) await backend.createForm(form);
  return { backend, store };
}
