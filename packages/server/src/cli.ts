import { createBackend } from './backend.js';
import { ConfigError, loadConfig } from './config.js';
import { main } from './start.js';

/** Entry of `npm start` and `npm run migrate`. A known problem prints one line. Anything else prints only its name. */
async function run(): Promise<void> {
  const command = process.argv[2];
  if (command === 'migrate') {
    const config = loadConfig(process.env);
    if (config.database === 'memory') throw new ConfigError('Set PF_DATABASE to postgres or mongo to migrate.');
    const backend = await createBackend(config);
    try {
      const ran = await backend.migrate();
      console.log(ran.length === 0 ? `The database is on step ${await backend.step()}. Nothing to do.` : `Ran step ${ran.join(', ')}. The database is on step ${await backend.step()}.`);
    } finally {
      await backend.close();
    }
    return;
  }
  await main(process.env);
}

run().catch((error: unknown) => {
  const known = error instanceof Error && ['ConfigError', 'StepError'].includes(error.name);
  console.error(known && error instanceof Error ? error.message : `The server stopped: ${error instanceof Error ? error.name : 'unknown error'}.`);
  process.exit(1);
});
