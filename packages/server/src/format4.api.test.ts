import { describe, expect, it } from 'vitest';
import { createMemoryStore, type Container, type Form } from '@portable-forms/core';
import { call, createForm, formBody, ifMatch, makeApp, publish, question, spyStore, wizardBody, type TestApp } from './testing/app.js';
import { checkAgainstSpec } from './testing/openapi.js';

interface Problem {
  code: string;
  status: number;
  problems?: { path: string; rule: string; message?: string }[];
}

const FORM = 'form-aaaa-0001';
const id = (n: number): string => `answer-${String(n).padStart(8, '0')}`;
const GOOD = { wiz_1: 'a', wiz_2: 'b', wiz_3: 'c' };

const OPTIONS = [1, 2].map((n) => ({ id: `opt-${n}-0001`, label: `Choice ${n}`, value: `choice_${n}` }));
/** Forms as stored by the servers of Parts 1, 2 and 3 (formats 1, 2 and 3). */
function stored(format: 1 | 2 | 3): Record<string, unknown> {
  const name = question('q-old-00001', { label: 'Name', dataName: 'name', required: true });
  const colour = question('q-old-00002', { type: 'radio', label: 'Colour', dataName: 'colour', options: OPTIONS });
  const body = formBody(FORM, [name, colour], { formatVersion: format, revision: 1 });
  if (format === 1) return { ...body };
  const section = { id: 'sect-old-0001', kind: 'container', title: 'About you', children: [name.id, colour.id] };
  const items = { ...body.items, [body.root]: { id: body.root, kind: 'container', children: [section.id] }, [section.id]: section };
  const more = format === 3 ? { 'q-old-00003': question('q-old-00003', { type: 'rating', label: 'Rating', dataName: 'rating', stars: 5 }) } : {};
  if (format === 3) section.children.push('q-old-00003');
  return { ...body, items: { ...items, ...more }, closesAt: '2040-03-01T17:00:00.000Z', maxAnswers: 20 };
}

async function ready(body: Form): Promise<TestApp> {
  const t = await makeApp();
  const created = await createForm(t.app, body);
  await publish(t.app, body.id, created.revision);
  return t;
}

const send = (t: TestApp, values: unknown, n = 1) => call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { raw: JSON.stringify({ id: id(n), version: 1, values }) });

describe('T-FMT-004: format 4 on the server', () => {
  it('a Wizard is stored, read back as it was, and answers the contract', async () => {
    const t = await makeApp();
    const r = await call(t.app, 'POST', '/api/forms', { body: wizardBody(FORM, { stages: true }) });
    expect(r.status).toBe(201);
    expect(checkAgainstSpec('POST', '/api/forms', r)).toEqual([]);
    const read = await call(t.app, 'GET', `/api/forms/${FORM}`);
    expect(checkAgainstSpec('GET', `/api/forms/${FORM}`, read)).toEqual([]);
    const form = read.as<Form>();
    expect(form).toMatchObject({ formatVersion: 4, layout: 'wizard' });
    expect((form.items['page-wiz-0001'] as Container).level).toBe('page');
    expect((form.items['stage-wiz-0000'] as Container).level).toBe('stage');
  });

  it('a format 1 body without layout is saved as format 4 with no layout added', async () => {
    const t = await makeApp();
    const r = await call(t.app, 'POST', '/api/forms', { body: formBody(FORM, [question('q-aaaa-0001')]) });
    expect(r.status).toBe(201);
    expect(r.as<Form>().formatVersion).toBe(4);
    expect(r.as<Form>()).not.toHaveProperty('layout');
  });

  it.each([1, 2, 3] as const)('a form of format %i stored before the change loads, publishes, takes answers and lists them', async (format) => {
    const t = await makeApp();
    const doc = stored(format);
    await t.store.create('forms', { id: FORM, doc });
    const read = await call(t.app, 'GET', `/api/forms/${FORM}`);
    expect(read.status).toBe(200);
    expect(read.as<Form>()).toMatchObject({ formatVersion: 4, id: FORM });
    expect(read.as<Form>()).not.toHaveProperty('layout');
    const published = await call(t.app, 'POST', `/api/forms/${FORM}/publish`, { headers: ifMatch(1) });
    expect(published.status).toBe(200);
    const sent = await send(t, { name: 'Ann', colour: 'choice_2' });
    expect(sent.status).toBe(201);
    const list = await call(t.app, 'GET', `/api/forms/${FORM}/answers`);
    expect(list.as<{ items: { values: unknown }[] }>().items[0]?.values).toEqual({ name: 'Ann', colour: 'choice_2' });
  });

  it('a stored answer and a stored version of format 3 stay readable', async () => {
    const t = await makeApp();
    await t.store.create('forms', { id: FORM, doc: { ...stored(3), status: 'published', publishedVersion: 1 } });
    const version = { ...(stored(3) as unknown as Form), status: 'published', publishedVersion: 1 };
    delete (version as { closesAt?: string }).closesAt;
    delete (version as { maxAnswers?: number }).maxAnswers;
    await t.store.create('versions', { id: `${FORM}:1`, formId: FORM, doc: { formId: FORM, version: 1, publishedAt: '2029-01-01T00:00:00.000Z', form: version, answerSchema: {} } });
    const r = await call(t.app, 'GET', `/api/forms/${FORM}/versions/1`);
    expect(r.status).toBe(200);
    // A published version is the copy that was published (D-80). It is not converted, and it has no layout.
    expect(r.as<{ form: Form }>().form).toMatchObject({ formatVersion: 3 });
    expect(r.as<{ form: Form }>().form).not.toHaveProperty('layout');
  });

  it('a Wizard publishes, and the version keeps the layout and the levels (F-FMT-02)', async () => {
    const t = await ready(wizardBody(FORM));
    const version = (await call(t.app, 'GET', `/api/forms/${FORM}/versions/1`)).as<{ form: Form }>().form;
    expect(version.layout).toBe('wizard');
    expect((version.items['page-wiz-0002'] as Container).level).toBe('page');
    const publicCopy = (await call(t.app, 'GET', `/api/public/forms/${FORM}`)).as<{ form: Form }>().form;
    expect(publicCopy.layout).toBe('wizard');
  });

  it('changing the layout of the live form later leaves the published version as it was', async () => {
    const t = await ready(wizardBody(FORM));
    const live = (await call(t.app, 'GET', `/api/forms/${FORM}`)).as<Form>();
    const flat = formBody(FORM, [question('q-wiz-0001', { dataName: 'wiz_1' })], { formatVersion: 4 });
    const put = await call(t.app, 'PUT', `/api/forms/${FORM}`, { body: { ...flat, revision: live.revision, status: live.status, publishedVersion: live.publishedVersion }, headers: ifMatch(live.revision) });
    expect(put.status).toBe(200);
    expect(put.as<Form>()).not.toHaveProperty('layout');
    const version = (await call(t.app, 'GET', `/api/forms/${FORM}/versions/1`)).as<{ form: Form }>().form;
    expect(version.layout).toBe('wizard');
    expect(Object.keys(version.items)).toContain('page-wiz-0001');
  });

  it('the answers of a Wizard are one flat set, checked with the published version and not with the steps', async () => {
    const t = await ready(wizardBody(FORM, { stages: true }));
    expect((await send(t, GOOD)).status).toBe(201);
    const list = await call(t.app, 'GET', `/api/forms/${FORM}/answers`);
    expect(list.as<{ items: { values: unknown }[] }>().items[0]?.values).toEqual(GOOD);
    for (const [n, values] of [[2, { ...GOOD, 'page-wiz-0001': 'x' }], [3, { ...GOOD, stage: 'x' }], [4, { ...GOOD, page_1: { a: 1 } }]] as const) {
      const r = await send(t, values, n);
      expect(r.status).toBe(422);
      expect(r.as<Problem>().code).toBe('E_VALIDATION');
    }
    expect((await t.store.list('answers', { limit: 10 })).items).toHaveLength(1);
  });
});

describe('T-FMT-006: what the server refuses in format 4', () => {
  it('a layout outside the three values, and one of the wrong type, is E_VALIDATION before any store call', async () => {
    for (const layout of ['book', 'WIZARD', '', 3, null, { a: 1 }]) {
      const spy = spyStore(createMemoryStore());
      const t = await makeApp({ store: spy.store });
      const r = await call(t.app, 'POST', '/api/forms', { body: { ...wizardBody(FORM), layout } });
      expect(r.status, JSON.stringify(layout)).toBe(422);
      expect(r.as<Problem>().code).toBe('E_VALIDATION');
      expect(spy.calls).toEqual([]);
    }
  });

  it('a tree that breaks the table of parents is E_VALIDATION, and nothing is stored', async () => {
    const good = wizardBody(FORM);
    const page = good.items['page-wiz-0001'] as Container;
    const trees: Record<string, Form> = {
      'a Page in a Page': { ...good, items: { ...good.items, 'page-wiz-0001': { ...page, children: ['page-wiz-0002'] } } },
      'a question in the top of a Wizard': { ...good, items: { ...good.items, [good.root]: { id: good.root, kind: 'container', children: ['page-wiz-0001', 'page-wiz-0002', 'q-wiz-0003'] }, 'sect-wiz-0001': { id: 'sect-wiz-0001', kind: 'container', children: [] } } },
      'a Page in the top of one long page': { ...good, layout: 'all' },
      'an unknown level': { ...good, items: { ...good.items, 'page-wiz-0001': { ...page, level: 'chapter' } as unknown as Container } },
    };
    for (const [name, body] of Object.entries(trees)) {
      const t = await makeApp();
      const r = await call(t.app, 'POST', '/api/forms', { body });
      expect(r.status, name).toBe(422);
      expect(r.as<Problem>().code, name).toBe('E_VALIDATION');
      expect(await t.store.get('forms', FORM), name).toBeUndefined();
    }
  });

  it('21 Pages and 11 Stages are E_LIMIT, 20 Pages and 10 Stages are stored', async () => {
    for (const [over, ok, rule] of [
      [{ extraPages: 18 }, true, ''],
      [{ extraPages: 19 }, false, 'max-pages'],
      [{ extraStages: 8 }, true, ''],
      [{ extraStages: 9 }, false, 'max-stages'],
    ] as const) {
      const t = await makeApp();
      const r = await call(t.app, 'POST', '/api/forms', { body: wizardBody(FORM, over) });
      expect(r.status, JSON.stringify(over)).toBe(ok ? 201 : 422);
      if (!ok) {
        expect(r.as<Problem>().code).toBe('E_LIMIT');
        expect(r.as<Problem>().problems?.[0]?.rule).toBe(rule);
        expect(checkAgainstSpec('POST', '/api/forms', r)).toEqual([]);
        expect(await t.store.get('forms', FORM)).toBeUndefined();
      }
    }
  });

  it('a save of more Pages than the limit is refused and the stored form stays', async () => {
    const t = await makeApp();
    const made = await createForm(t.app, wizardBody(FORM));
    const r = await call(t.app, 'PUT', `/api/forms/${FORM}`, { body: { ...wizardBody(FORM, { extraPages: 19 }), revision: made.revision }, headers: ifMatch(made.revision) });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().code).toBe('E_LIMIT');
    expect((await t.store.get('forms', FORM))?.revision).toBe(made.revision);
  });

  it('format 5 is E_FORMAT_TOO_NEW when sent and when stored', async () => {
    const t = await makeApp();
    const sent = await call(t.app, 'POST', '/api/forms', { body: { ...wizardBody(FORM), formatVersion: 5 } });
    expect(sent.status).toBe(422);
    expect(sent.as<Problem>().code).toBe('E_FORMAT_TOO_NEW');
    await t.store.create('forms', { id: 'form-bbbb-0002', doc: { ...wizardBody('form-bbbb-0002'), formatVersion: 5, revision: 1 } });
    const read = await call(t.app, 'GET', '/api/forms/form-bbbb-0002');
    expect(read.as<Problem>().code).toBe('E_FORMAT_TOO_NEW');
  });
});
