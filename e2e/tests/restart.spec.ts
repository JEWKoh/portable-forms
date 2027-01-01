import { randomUUID } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import pg from 'pg';

// These two tests start their own server processes on PostgreSQL. They need no browser, so they run once.
// The database must be a throwaway one: its five tables are dropped before and after.
test.describe.configure({ mode: 'serial' });

const CLI = fileURLToPath(new URL('../../packages/server/dist/cli.js', import.meta.url));
const TABLES = 'pf_history, pf_answers, pf_versions, pf_forms, pf_steps';

function databaseUrl(): string {
  const url = process.env['PF_TEST_POSTGRES_URL'];
  if (url) return url;
  // In CI a missing database is a failure. On a developer machine the tests are skipped.
  if (process.env['CI']) throw new Error('PF_TEST_POSTGRES_URL must be set in CI.');
  test.skip(true, 'PF_TEST_POSTGRES_URL is not set');
  return '';
}

async function dropTables(url: string): Promise<void> {
  const pool = new pg.Pool({ connectionString: url });
  try {
    await pool.query(`DROP TABLE IF EXISTS ${TABLES}`);
  } finally {
    await pool.end();
  }
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

interface Running {
  child: ChildProcess;
  output: () => string;
  exited: Promise<number | null>;
}

function run(args: string[], url: string, port: number): Running {
  const child = spawn(process.execPath, [CLI, ...args], {
    env: { ...process.env, PF_DATABASE: 'postgres', PF_POSTGRES_URL: url, PF_HOST: '127.0.0.1', PF_PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let text = '';
  child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString('utf8')));
  child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString('utf8')));
  const exited = new Promise<number | null>((resolve) => child.on('exit', (code) => resolve(code)));
  return { child, output: () => text, exited };
}

async function waitUntilHealthy(base: string, server: Running): Promise<void> {
  await expect
    .poll(
      async () => {
        if (server.child.exitCode !== null) throw new Error(`The server stopped early: ${server.output()}`);
        try {
          return (await fetch(`${base}/api/health`)).status;
        } catch {
          return 0;
        }
      },
      { timeout: 30_000 },
    )
    .toBe(200);
}

async function stop(server: Running): Promise<void> {
  server.child.kill('SIGTERM');
  await server.exited;
}

test.beforeEach(({ browserName }, testInfo) => {
  test.skip(browserName !== 'chromium' || testInfo.project.name !== 'chromium-desktop', 'needs no browser, runs once');
});

test('T-TEC-02: the server does not start on a database that has not been migrated', async () => {
  const url = databaseUrl();
  await dropTables(url);
  const port = await freePort();
  const server = run([], url, port);
  const code = await server.exited;
  expect(code).not.toBe(0);
  expect(server.output()).toContain('The database is on step 0');
  await expect(fetch(`http://127.0.0.1:${port}/api/health`)).rejects.toThrow();
});

test('T-TEC-01: a form saved before a restart of the server is still there after it', async () => {
  const url = databaseUrl();
  await dropTables(url);
  try {
    const migrate = run(['migrate'], url, await freePort());
    expect(await migrate.exited).toBe(0);

    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    const root = randomUUID();
    const id = randomUUID();
    const title = `Kept over a restart ${id.slice(0, 8)}`;
    const form = { formatVersion: 1, id, revision: 0, title, status: 'draft', root, items: { [root]: { id: root, kind: 'container', children: [] } } };

    const first = run([], url, port);
    await waitUntilHealthy(base, first);
    const created = await fetch(`${base}/api/forms`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form) });
    expect(created.status).toBe(201);
    await stop(first);

    const second = run([], url, port);
    try {
      await waitUntilHealthy(base, second);
      const read = await fetch(`${base}/api/forms/${id}`);
      expect(read.status).toBe(200);
      const stored = (await read.json()) as { title: string; revision: number };
      expect(stored.title).toBe(title);
      expect(stored.revision).toBe(1);
    } finally {
      await stop(second);
    }
  } finally {
    await dropTables(url);
  }
});

test('T-TEC-10: the history of a form saved before a restart of the server is still there after it', async () => {
  const url = databaseUrl();
  await dropTables(url);
  try {
    const migrate = run(['migrate'], url, await freePort());
    expect(await migrate.exited).toBe(0);

    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    const root = randomUUID();
    const id = randomUUID();
    const form = { formatVersion: 2, id, revision: 0, title: `History over a restart ${id.slice(0, 8)}`, status: 'draft', root, items: { [root]: { id: root, kind: 'container', children: [] } } };
    const entries = async (): Promise<{ summary: string[] }[]> => {
      const read = await fetch(`${base}/api/forms/${id}/history`);
      expect(read.status).toBe(200);
      return ((await read.json()) as { items: { summary: string[] }[] }).items;
    };

    const first = run([], url, port);
    await waitUntilHealthy(base, first);
    const created = await fetch(`${base}/api/forms`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form) });
    expect(created.status).toBe(201);
    const before = await entries();
    expect(before).toHaveLength(1);
    expect(before[0]?.summary).toEqual(['Form created']);
    await stop(first);

    const second = run([], url, port);
    try {
      await waitUntilHealthy(base, second);
      expect(await entries()).toEqual(before);
    } finally {
      await stop(second);
    }
  } finally {
    await dropTables(url);
  }
});
