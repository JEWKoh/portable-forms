import { MongoClient } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FORMAT_VERSION } from '@portable-forms/core';
import { storeContract } from '@portable-forms/core/testing';
import { assertStep, EXPECTED_STEP, StepError } from '../backend.js';
import { call, createForm, declarationBody, formBody, ifMatch, makeApp, question, wizardBody } from '../testing/app.js';
import { createMongoBackend } from './mongo.js';

// These tests need a MongoDB database and run where PF_TEST_MONGO_URL is set (the db-tests job of CI).
// On a developer machine without it they skip. The guard in dbEnv.test.ts fails in CI when it is missing.
const url = process.env['PF_TEST_MONGO_URL'];
const COLLECTIONS = ['pf_answers', 'pf_versions', 'pf_forms', 'pf_history', 'pf_steps'];

describe.skipIf(!url)('MongoDB', () => {
  const client = new MongoClient(url ?? 'mongodb://localhost:27017/pf_test');
  const backend = createMongoBackend(url ?? 'mongodb://localhost:27017/pf_test');

  const dropAll = async (): Promise<void> => {
    const db = client.db();
    for (const name of COLLECTIONS) await db.collection(name).drop().catch(() => undefined);
  };
  const names = async (): Promise<string[]> =>
    (await client.db().listCollections({ name: /^pf_/ }).toArray()).map((c) => c.name).sort();

  beforeAll(async () => {
    await client.connect();
    await dropAll();
  });
  afterAll(async () => {
    await backend.close();
    await client.close();
  });

  it('T-STO-007: an empty database is on step 0, migrate reaches the step, and a second run changes nothing', async () => {
    expect(await backend.step()).toBe(0);
    expect(await backend.migrate()).toEqual([1, 2]);
    expect(await backend.step()).toBe(EXPECTED_STEP);
    expect(await backend.migrate()).toEqual([]);
    expect(await backend.step()).toBe(EXPECTED_STEP);
    expect(await names()).toEqual(['pf_answers', 'pf_forms', 'pf_history', 'pf_steps', 'pf_versions']);
    const steps = await client.db().collection<{ _id: number }>('pf_steps').find().toArray();
    expect(steps.map((s) => s._id)).toEqual([1, 2]);
    const indexes = await client.db().collection('pf_answers').indexes();
    expect(indexes.some((i) => i.name === 'pf_answers_form_seq')).toBe(true);
    const kept = await client.db().collection('pf_history').indexes();
    expect(kept.map((i) => i.name)).toEqual(expect.arrayContaining(['pf_history_seq', 'pf_history_form_seq']));
  });

  it('T-STO-006: a database on step 0 or on a newer step is refused, the right step passes', async () => {
    await dropAll();
    await expect(assertStep(backend)).rejects.toThrow(StepError);
    await backend.migrate();
    await expect(assertStep(backend)).resolves.toBe(EXPECTED_STEP);
    await client.db().collection<{ _id: number }>('pf_steps').insertOne({ _id: EXPECTED_STEP + 1 });
    await expect(assertStep(backend)).rejects.toThrow(/newer/);
    await expect(backend.migrate()).rejects.toThrow(StepError);
    await client.db().collection<{ _id: number }>('pf_steps').deleteOne({ _id: EXPECTED_STEP + 1 });
  });

  /** A database as Part 1 left it: the three collections and step 1. */
  const onStepOne = async (): Promise<void> => {
    await dropAll();
    const db = client.db();
    for (const name of ['pf_forms', 'pf_versions', 'pf_answers']) await db.createCollection(name);
    await db.collection<{ _id: number }>('pf_steps').insertOne({ _id: 1 });
  };

  it('T-TEC-11: a database on step 1 is refused at start, migrate brings it to step 2 and then it is accepted', async () => {
    await onStepOne();
    expect(await backend.step()).toBe(1);
    await expect(assertStep(backend)).rejects.toThrow(StepError);
    await expect(assertStep(backend)).rejects.toThrow(/step 1.*step 2.*npm run migrate/s);
    expect(await backend.migrate()).toEqual([2]);
    await expect(assertStep(backend)).resolves.toBe(2);
    expect(await names()).toContain('pf_history');
  });

  it('T-TEC-12: a form made at step 1 with format 1 opens after migration 0002, with an empty history', async () => {
    await onStepOne();
    const old = { ...formBody('form-mgold-0001', [question('q-mgold-0001', { dataName: 'name', required: true })]), revision: 1 };
    await backend.store.create('forms', { id: old.id, doc: old });
    await backend.migrate();
    const t = await makeApp({ store: backend.store });
    const read = await call(t.app, 'GET', `/api/forms/${old.id}`);
    expect(read.status).toBe(200);
    expect(read.as<{ formatVersion: number }>().formatVersion).toBe(FORMAT_VERSION);
    expect((await call(t.app, 'GET', `/api/forms/${old.id}/history`)).as<{ items: unknown[] }>().items).toEqual([]);
    const form = read.as<{ revision: number }>();
    expect((await call(t.app, 'PUT', `/api/forms/${old.id}`, { body: { ...read.as<object>(), title: 'After the upgrade' }, headers: ifMatch(form.revision) })).status).toBe(200);
    // The state before the save stays as the first entry (D-36).
    const entries = (await call(t.app, 'GET', `/api/forms/${old.id}/history`)).as<{ items: { summary: string[] }[] }>().items;
    expect(entries).toHaveLength(2);
    expect(entries[1]?.summary).toEqual(['State before the history began']);
    expect((await call(t.app, 'DELETE', `/api/forms/${old.id}`)).status).toBe(204);
    expect(await client.db().collection('pf_history').countDocuments()).toBe(0);
  });

  it('T-FMT-004: a form of format 3 made before format 4 and a Wizard of format 4 both work, and no migration step is needed', async () => {
    await backend.migrate();
    expect(await backend.step()).toBe(EXPECTED_STEP);
    for (const name of COLLECTIONS.filter((n) => n !== 'pf_steps')) await client.db().collection(name).deleteMany({});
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
    for (const name of COLLECTIONS.filter((n) => n !== 'pf_steps')) await client.db().collection(name).deleteMany({});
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

  it('T-STO-001: the store leaves other collections alone and keeps odd text as text', async () => {
    await backend.migrate();
    const probe = client.db().collection('unrelated_probe');
    await probe.deleteMany({});
    await probe.insertOne({ note: 'keep me' });
    try {
      const store = backend.store;
      const hostile = '{"$ne":null}';
      await store.create('forms', { id: hostile, doc: { title: hostile } });
      expect((await store.get('forms', hostile))?.doc).toEqual({ title: hostile });
      expect(await store.get('forms', 'no-such-form')).toBeUndefined();
      await expect(store.create('forms', { id: 'form-nul-0001', doc: { title: 'a\u0000b' } })).rejects.toThrow();
      await expect(store.create('forms', { id: 'form-lone-001', doc: { title: 'a\ud800b' } })).rejects.toThrow();
      // A value that is not a string can never become a filter.
      await expect(store.get('forms', { $ne: null } as unknown as string)).rejects.toThrow();
      expect(await probe.countDocuments()).toBe(1);
    } finally {
      await probe.drop();
    }
  });

  it('T-STO-001: the API works on this store, from create to delete', async () => {
    await backend.migrate();
    for (const name of COLLECTIONS.filter((n) => n !== 'pf_steps')) await client.db().collection(name).deleteMany({});
    const t = await makeApp({ store: backend.store });
    const form = await createForm(t.app, formBody('form-mgmg-0001', [question('q-mgmg-00001', { dataName: 'name', required: true })]));
    expect((await call(t.app, 'POST', '/api/forms/form-mgmg-0001/publish', { headers: ifMatch(form.revision) })).status).toBe(200);
    const body = { id: 'answer-mgmg-0001', version: 1, values: { name: 'Ann' } };
    expect((await call(t.app, 'POST', '/api/public/forms/form-mgmg-0001/answers', { body })).status).toBe(201);
    expect((await call(t.app, 'POST', '/api/public/forms/form-mgmg-0001/answers', { body })).status).toBe(200);
    const list = await call(t.app, 'GET', '/api/forms/form-mgmg-0001/answers');
    expect(list.as<{ items: unknown[] }>().items).toHaveLength(1);
    expect((await call(t.app, 'DELETE', '/api/forms/form-mgmg-0001')).status).toBe(204);
    expect(await client.db().collection('pf_answers').countDocuments()).toBe(0);
  });

  describe('the store contract', () => {
    storeContract(async () => {
      await backend.migrate();
      for (const name of COLLECTIONS.filter((n) => n !== 'pf_steps')) await client.db().collection(name).deleteMany({});
      return backend.store;
    }, 'MongoDB store');
  });
});
