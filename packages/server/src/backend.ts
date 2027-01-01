import { createMemoryStore, type Store } from '@portable-forms/core';
import type { ServerConfig } from './config.js';
import { loadSteps } from './migrations.js';

/** The step the server needs (D-10). It is the number of the last step file. */
export const EXPECTED_STEP = loadSteps('postgres').length;

/** A store with what the server needs around it: the database step, the migrate command and closing. */
export interface Backend {
  store: Store;
  /** The last step the database has reached. 0 for an empty database. */
  step(): Promise<number>;
  /** Runs the steps that are missing. Gives the numbers it ran. Running it again runs nothing. */
  migrate(): Promise<number[]>;
  close(): Promise<void>;
}

/** The database is not on the step this program needs. The message is for a person at a terminal. */
export class StepError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StepError';
  }
}

export function createMemoryBackend(): Backend {
  return { store: createMemoryStore(), step: () => Promise.resolve(EXPECTED_STEP), migrate: () => Promise.resolve([]), close: () => Promise.resolve() };
}

export async function createBackend(config: ServerConfig): Promise<Backend> {
  if (config.database === 'postgres') return (await import('./stores/postgres.js')).createPostgresBackend(config.postgresUrl ?? '');
  if (config.database === 'mongo') return (await import('./stores/mongo.js')).createMongoBackend(config.mongoUrl ?? '');
  return createMemoryBackend();
}

/** Refuses to go on when the database is on another step (F-STO-05). Gives the step when it is right. */
export async function assertStep(backend: Backend, expected = EXPECTED_STEP): Promise<number> {
  const step = await backend.step();
  if (step < expected) {
    throw new StepError(`The database is on step ${step}, but this program needs step ${expected}. Run "npm run migrate -w packages/server" first.`);
  }
  if (step > expected) {
    throw new StepError(`The database is on step ${step}, which is newer than step ${expected} that this program knows. Use a newer version of this program.`);
  }
  return step;
}
