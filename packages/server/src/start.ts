import type { FastifyInstance } from 'fastify';
import { createApp } from './app.js';
import { assertStep, createBackend, type Backend } from './backend.js';
import { loadConfig, networkWarning, type ServerConfig } from './config.js';
import { loadFiles } from './files.js';

export interface RunningServer {
  app: FastifyInstance;
  close(): Promise<void>;
}

/** Checks the database step, reads the built files, then listens. Refuses before listening when the step is wrong. */
export async function startServer(config: ServerConfig, backend?: Backend): Promise<RunningServer> {
  const db = backend ?? (await createBackend(config));
  let step: number;
  try {
    step = await assertStep(db);
  } catch (error) {
    await db.close();
    throw error;
  }
  const app = createApp({ store: db.store, config, step, files: await loadFiles(config.webDir) });
  try {
    await app.listen({ host: config.host, port: config.port });
  } catch (error) {
    await db.close();
    throw error;
  }
  return {
    app,
    close: async () => {
      await app.close();
      await db.close();
    },
  };
}

/** The `start` command. Problems are printed as one plain line and end with a non-zero exit code. */
export async function main(env: Record<string, string | undefined>): Promise<void> {
  const config = loadConfig(env);
  const warning = networkWarning(config);
  if (warning) console.warn(warning);
  if (config.database === 'memory') console.warn('Data is kept in memory only and is gone when the server stops. Set PF_DATABASE to keep it.');
  const server = await startServer(config);
  const stop = (): void => void server.close().then(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
