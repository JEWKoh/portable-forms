import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FORMAT_VERSION } from '@portable-forms/core';
import { storeContract } from '@portable-forms/core/testing';
import { assertStep, EXPECTED_STEP, StepError } from '../backend.js';
import { call, createForm, declarationBody, formBody, ifMatch, makeApp, question, wizardBody } from '../testing/app.js';
import { loadSteps } from '../migrations.js';
import { createPostgresBackend } from './postgres.js';

// These tests need a PostgreSQL database and run where PF_TEST_POSTGRES_URL is set (the db-tests job of CI).
// On a developer machine without it they skip. The guard in dbEnv.test.ts fails in CI when it is missing.
const url = process.env['PF_TEST_POSTGRES_URL'];
const TABLES = ['pf_answers', 'pf_versions', 'pf_forms', 'pf_history', 'pf_steps'];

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
    expect(await backend.migrate()).toEqual([1, 2]);
    expect(await backend.step()).toBe(EXPECTED_STEP);
    expect(await backend.migrate()).toEqual([]);
    expect(await backend.step()).toBe(EXPECTED_STEP);
    expect(await tables()).toEqual(['pf_answers', 'pf_forms', 'pf_history', 'pf_steps', 'pf_versions']);
    const steps = await pool.query<{ step: number }>('SELECT step FROM pf_steps ORDER BY step');
    expect(steps.rows.map((r) => r.step)).toEqual([1, 2]);
  });

  it('T-STO-007: two migrations at the same time end on the step once', async () => {
    await dropAll();
    const other = createPostgresBackend(url ?? '');
    try {
      await Promise.all([backend.migrate(), other.migrate()]);
      expect(await backend.step()).toBe(EXPECTED_STEP);
      const steps = await pool.query<{ step: number }>('SELECT step FROM pf_steps');
      expect(steps.rows).toHaveLength(2);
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

  /** A database as Part 1 left it: only step 1 is applied. */
  const onStepOne = async (): Promise<void> => {
    await dropAll();
    await pool.query('CREATE TABLE pf_steps (step integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    await pool.query(loadSteps('postgres')[0]?.text ?? '');
    await pool.query('INSERT INTO pf_steps (step) VALUES (1)');
  };

  it('T-TEC-11: a database on step 1 is refused at start, migrate brings it to step 2 and then it is accepted', async () => {
    await onStepOne();
    expect(await backend.step()).toBe(1);
    await expect(assertStep(backend)).rejects.toThrow(StepError);
    await expect(assertStep(backend)).rejects.toThrow(/step 1.*step 2.*npm run migrate/s);
    expect(await backend.migrate()).toEqual([2]);
    await expect(assertStep(backend)).resolves.toBe(2);
  });

  it('T-STO-007: step 2 makes pf_history like pf_answers: ids with collate "C", a creation sequence and the form index', async () => {
    await dropAll();
    await backend.migrate();
    const columns = await pool.query<{ table_name: string; column_name: string; collation_name: string | null }>(
      "SELECT table_name, column_name, collation_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name IN ('pf_history', 'pf_answers') AND column_name IN ('id', 'form_id') ORDER BY table_name, column_name",
    );
    expect(columns.rows.map((r) => `${r.table_name}.${r.column_name}:${r.collation_name}`)).toEqual(['pf_answers.form_id:C', 'pf_answers.id:C', 'pf_history.form_id:C', 'pf_history.id:C']);
    const names = await pool.query<{ column_name: string }>("SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'pf_history' ORDER BY column_name");
    expect(names.rows.map((r) => r.column_name)).toEqual(['created_at', 'created_seq', 'doc', 'form_id', 'id', 'revision']);
    const indexes = await pool.query<{ indexname: string }>("SELECT indexname FROM pg_indexes WHERE tablename = 'pf_history'");
    expect(indexes.rows.map((r) => r.indexname)).toContain('pf_history_form_seq');
  });

  it('T-TEC-12: a form and an answer made at step 1 with format 1 open after migration 0002, with an empty history', async () => {
    await onStepOne();
    const before = createPostgresBackend(url ?? '');
    try {
      const old = { ...formBody('form-pgold-0001', [question('q-pgold-0001', { dataName: 'name', required: true })]), revision: 1 };
      await before.store.create('forms', { id: old.id, doc: old });
      await before.migrate();
      const t = await makeApp({ store: before.store });
      const read = await call(t.app, 'GET', `/api/forms/${old.id}`);
      expect(read.status).toBe(200);
      expect(read.as<{ formatVersion: number }>().formatVersion).toBe(FORMAT_VERSION);
      const list = await call(t.app, 'GET', `/api/forms/${old.id}/history`);
      expect(list.as<{ items: unknown[] }>().items).toEqual([]);
      const form = read.as<{ revision: number; title: string }>();
      expect((await call(t.app, 'PUT', `/api/forms/${old.id}`, { body: { ...read.as<object>(), title: 'After the upgrade' }, headers: ifMatch(form.revision) })).status).toBe(200);
      // The state before the save stays as the first entry (D-36).
      const entries = (await call(t.app, 'GET', `/api/forms/${old.id}/history`)).as<{ items: { summary: string[] }[] }>().items;
      expect(entries).toHaveLength(2);
      expect(entries[1]?.summary).toEqual(['State before the history began']);
      expect((await call(t.app, 'DELETE', `/api/forms/${old.id}`)).status).toBe(204);
      expect((await pool.query('SELECT 1 FROM pf_history')).rowCount).toBe(0);
    } finally {
      await before.close();
    }
  });

  it('T-FMT-004: a form of format 3 made before format 4 and a Wizard of format 4 both work, and no migration step is needed', async () => {
    await backend.migrate();
    expect(await backend.step()).toBe(EXPECTED_STEP);
    await pool.query('DELETE FROM pf_answers; DELETE FROM pf_versions; DELETE FROM pf_history; DELETE FROM pf_forms');
    const t = await makeApp({ store: backend.store });
    const old = { ...formBody('form-fmt3-0001', [question('q-fmt3-00001', { dataName: 'name', required: true })]), formatVersion: 3, revision: 1 };
    await backend.store.create('forms', { id: old.id, doc: old });
    const read = await call(t.app, 'GET', `/api/forms/${old.id}`);
    expect(read.as<{ formatVersion: number; layout?: string }>()).toMatchObject({ formatVersion: FORMAT_VERSION });
    expect(read.as<object>()).not.toHaveProperty('layout');
    expect((await call(t.app, 'POST', `/api/forms/${old.id}/publish`, { headers: ifMatch(1) })).status).toBe(200);
    expect((await call(t.app, 'POST', `/api/public/forms/${old.id}/answers`, { body: { id: 'answer-fmt3-0001', version: 1, values: { name: 'Ann' } } })).status).toBe(201);
    const wizard = await createForm(t.app, wizardBody('form-fmt4-0001', { stages: true }));
    const back = await call(t.app, 'GET', `/api/forms/${wizard.id}`);
    expect(back.as<{ layout: string; items: Record<string, { level?: string }> }>()).toMatchObject({ layout: 'wizard', items: { 'page-wiz-0001': { level: 'page' }, 'stage-wiz-0000': { level: 'stage' } } });
    expect((await call(t.app, 'POST', `/api/forms/${wizard.id}/publish`, { headers: ifMatch(wizard.revision) })).status).toBe(200);
    const sent = await call(t.app, 'POST', `/api/public/forms/${wizard.id}/answers`, { body: { id: 'answer-fmt4-0001', version: 1, values: { wiz_1: 'a', wiz_2: 'b', wiz_3: 'c' } } });
    expect(sent.status).toBe(201);
    const version = (await call(t.app, 'GET', `/api/forms/${wizard.id}/versions/1`)).as<{ form: { layout: string } }>();
    expect(version.form.layout).toBe('wizard');
    const refused = await call(t.app, 'POST', '/api/forms', { body: wizardBody('form-fmt4-0002', { extraPages: 19 }) });
    expect(refused.as<{ code: string }>().code).toBe('E_LIMIT');
  });

  it('T-DCL-001: a form with an information text, a declaration Page, a closing text and the review switch goes through the store and back, and its wording is frozen', async () => {
    await backend.migrate();
    await pool.query('DELETE FROM pf_answers; DELETE FROM pf_versions; DELETE FROM pf_history; DELETE FROM pf_forms');
    const t = await makeApp({ store: backend.store });
    const made = await createForm(t.app, declarationBody('form-decl-0001', { review: false }));
    const back = (await call(t.app, 'GET', `/api/forms/${made.id}`)).as<{ review: boolean; closing: string; items: Record<string, Record<string, unknown>> }>();
    expect(back).toMatchObject({ review: false, closing: 'We will write to you within a week.' });
    expect(back.items['info-decl-0001']).toEqual({ id: 'info-decl-0001', kind: 'info', text: 'I declare that this is true.' });
    expect(back.items['page-decl-0001']?.['declaration']).toBe(true);
    expect((await call(t.app, 'POST', `/api/forms/${made.id}/publish`, { headers: ifMatch(made.revision) })).status).toBe(200);
    const version = (await call(t.app, 'GET', `/api/forms/${made.id}/versions/1`)).as<{ form: { closing: string; review: boolean } }>();
    expect(version.form).toMatchObject({ closing: 'We will write to you within a week.', review: false });
    const missing = await call(t.app, 'POST', `/api/public/forms/${made.id}/answers`, { body: { id: 'answer-decl-0001', version: 1, values: { wiz_1: 'a', full_name: 'Ann Lee' } } });
    expect(missing.status).toBe(422);
    const sent = await call(t.app, 'POST', `/api/public/forms/${made.id}/answers`, { body: { id: 'answer-decl-0002', version: 1, values: { wiz_1: 'a', i_agree: 'true', full_name: 'Ann Lee' } } });
    expect(sent.status).toBe(201);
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
    await pool.query('TRUNCATE pf_forms, pf_versions, pf_answers, pf_history');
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
      await pool.query('TRUNCATE pf_forms, pf_versions, pf_answers, pf_history');
      return backend.store;
    }, 'PostgreSQL store');
  });
});
