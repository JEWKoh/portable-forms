import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { storeContract } from '@portable-forms/core/testing';
import { assertStep, EXPECTED_STEP, StepError } from '../backend.js';
import { call, createForm, formBody, ifMatch, makeApp, question } from '../testing/app.js';
import { createPostgresBackend } from './postgres.js';

// These tests need a PostgreSQL database and run where PF_TEST_POSTGRES_URL is set (the db-tests job of CI).
// On a developer machine without it they skip. The guard in dbEnv.test.ts fails in CI when it is missing.
const url = process.env['PF_TEST_POSTGRES_URL'];
const TABLES = ['pf_answers', 'pf_versions', 'pf_forms', 'pf_steps'];

describe.skipIf(!url)('PostgreSQL', () => {
  const pool = new pg.Pool({ connectionString: url ?? '' });
  const backend = createPostgresBackend(url ?? '');

  const dropAll = async (): Promise<void> => {
    await pool.query(`DROP TABLE IF EXISTS ${TABLES.join(', ')}`);
  };
  const tables = async (): Promise<string[]> => {
    const r = await pool.query<{ table_name: string }>("SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_name LIKE 'pf\\_%' ORDER BY table_name");
    return r.rows.map((row) => row.table_name);
  };

  beforeAll(dropAll);
  afterAll(async () => {
    await backend.close();
    await pool.end();
  });

  it('T-STO-007: an empty database is on step 0, migrate reaches the step, and a second run changes nothing', async () => {
    expect(await backend.step()).toBe(0);
    expect(await backend.migrate()).toEqual([1]);
    expect(await backend.step()).toBe(EXPECTED_STEP);
    expect(await backend.migrate()).toEqual([]);
    expect(await backend.step()).toBe(EXPECTED_STEP);
    expect(await tables()).toEqual(['pf_answers', 'pf_forms', 'pf_steps', 'pf_versions']);
    const steps = await pool.query<{ step: number }>('SELECT step FROM pf_steps ORDER BY step');
    expect(steps.rows.map((r) => r.step)).toEqual([1]);
  });

  it('T-STO-007: two migrations at the same time end on the step once', async () => {
    await dropAll();
    const other = createPostgresBackend(url ?? '');
    try {
      await Promise.all([backend.migrate(), other.migrate()]);
      expect(await backend.step()).toBe(EXPECTED_STEP);
      const steps = await pool.query<{ step: number }>('SELECT step FROM pf_steps');
      expect(steps.rows).toHaveLength(1);
    } finally {
      await other.close();
    }
  });

  it('T-STO-006: a database on step 0 or on a newer step is refused, the right step passes', async () => {
    await dropAll();
    await expect(assertStep(backend)).rejects.toThrow(StepError);
    await backend.migrate();
    await expect(assertStep(backend)).resolves.toBe(EXPECTED_STEP);
    await pool.query('INSERT INTO pf_steps (step) VALUES ($1)', [EXPECTED_STEP + 1]);
    await expect(assertStep(backend)).rejects.toThrow(/newer/);
    await expect(backend.migrate()).rejects.toThrow(StepError);
    await pool.query('DELETE FROM pf_steps WHERE step > $1', [EXPECTED_STEP]);
  });

  it('T-STO-001: the store leaves other tables alone and keeps odd text as text', async () => {
    await backend.migrate();
    await pool.query('CREATE TABLE IF NOT EXISTS unrelated_probe (note text)');
    await pool.query("DELETE FROM unrelated_probe; INSERT INTO unrelated_probe VALUES ('keep me')");
    try {
      const store = backend.store;
      const hostile = "x'; DROP TABLE unrelated_probe; --";
      await store.create('forms', { id: hostile, doc: { title: hostile } });
      expect((await store.get('forms', hostile))?.doc).toEqual({ title: hostile });
      expect(await store.get('forms', "x' OR '1'='1")).toBeUndefined();
      await expect(store.create('forms', { id: 'form-nul-0001', doc: { title: 'a\u0000b' } })).rejects.toThrow();
      await expect(store.create('forms', { id: 'form-lone-001', doc: { title: 'a\ud800b' } })).rejects.toThrow();
      await expect(store.create('forms', { id: 'form\u0000id-001', doc: {} })).rejects.toThrow();
      const probe = await pool.query<{ note: string }>('SELECT note FROM unrelated_probe');
      expect(probe.rows).toEqual([{ note: 'keep me' }]);
    } finally {
      await pool.query('DROP TABLE IF EXISTS unrelated_probe');
    }
  });

  it('T-STO-001: the API works on this store, from create to delete', async () => {
    await backend.migrate();
    await pool.query('TRUNCATE pf_forms, pf_versions, pf_answers');
    const t = await makeApp({ store: backend.store });
    const form = await createForm(t.app, formBody('form-pgpg-0001', [question('q-pgpg-00001', { dataName: 'name', required: true })]));
    expect((await call(t.app, 'POST', '/api/forms/form-pgpg-0001/publish', { headers: ifMatch(form.revision) })).status).toBe(200);
    const sent = await call(t.app, 'POST', '/api/public/forms/form-pgpg-0001/answers', { body: { id: 'answer-pgpg-0001', version: 1, values: { name: 'Ann' } } });
    expect(sent.status).toBe(201);
    expect((await call(t.app, 'POST', '/api/public/forms/form-pgpg-0001/answers', { body: { id: 'answer-pgpg-0001', version: 1, values: { name: 'Ann' } } })).status).toBe(200);
    const list = await call(t.app, 'GET', '/api/forms/form-pgpg-0001/answers');
    expect(list.as<{ items: unknown[] }>().items).toHaveLength(1);
    expect((await call(t.app, 'DELETE', '/api/forms/form-pgpg-0001')).status).toBe(204);
    expect((await pool.query('SELECT 1 FROM pf_answers')).rowCount).toBe(0);
  });

  describe('the store contract', () => {
    storeContract(async () => {
      await backend.migrate();
      await pool.query('TRUNCATE pf_forms, pf_versions, pf_answers');
      return backend.store;
    }, 'PostgreSQL store');
  });
});
