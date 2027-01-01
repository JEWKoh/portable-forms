import { describe, expect, it } from 'vitest';
import type { Form } from '@portable-forms/core';
import { call, formBody, makeApp, publish, ifMatch, question, type TestApp } from './testing/app.js';

interface Summary {
  kind: string;
  summary: string[];
}
interface Problem {
  code: string;
}

const FORM = 'form-aaaa-0001';
const COPY = 'form-bbbb-0002';
const name = question('q-name-00001', { label: 'Name', dataName: 'name' });

const post = (t: TestApp, body: Form, query: string) => call(t.app, 'POST', `/api/forms${query}`, { body });
const entries = async (t: TestApp, id: string): Promise<Summary[]> => (await call(t.app, 'GET', `/api/forms/${id}/history`)).as<{ items: Summary[] }>().items;

describe('where a new form comes from (T-CPY-001, T-IMP-002)', () => {
  it('T-CPY-001: a copy with the id of the old form gets a copy entry that names the old title', async () => {
    const t = await makeApp();
    expect((await post(t, formBody(FORM, [name], { title: 'Event feedback' }), '')).status).toBe(201);
    expect((await post(t, formBody(COPY, [name], { title: 'Copy of Event feedback' }), `?kind=copy&from=${FORM}`)).status).toBe(201);
    expect(await entries(t, COPY)).toEqual([expect.objectContaining({ kind: 'copy', summary: ['Copied from Event feedback'] })]);
  });

  it('T-CPY-001: a copy of a form that is gone still works, with words that name no title', async () => {
    const t = await makeApp();
    expect((await post(t, formBody(COPY), `?kind=copy&from=${FORM}`)).status).toBe(201);
    expect(await entries(t, COPY)).toEqual([expect.objectContaining({ kind: 'copy', summary: ['Copied from another form'] })]);
  });

  it('T-IMP-002: a form opened from a file gets an import entry with the words of the screen', async () => {
    const t = await makeApp();
    expect((await post(t, formBody(FORM, [name]), '?kind=import')).status).toBe(201);
    expect(await entries(t, FORM)).toEqual([expect.objectContaining({ kind: 'import', summary: ['Opened from a file'] })]);
  });

  it('T-CPY-001: an unknown kind, a bad source id, or a source without a copy is refused before anything is stored', async () => {
    const t = await makeApp();
    for (const query of ['?kind=edit', '?kind=copy&from=x', '?kind=import&from=form-aaaa-0001', '?from=form-aaaa-0001', '?kind=copy&kind=import']) {
      const r = await post(t, formBody(FORM), query);
      expect(r.status, query).toBe(400);
      expect(r.as<Problem>().code).toBe('E_BAD_REQUEST');
    }
    expect((await call(t.app, 'GET', `/api/forms/${FORM}`)).status).toBe(404);
  });

  it('T-CPY-001: sending the same form again changes no history', async () => {
    const t = await makeApp();
    await post(t, formBody(FORM, [name]), '?kind=import');
    expect((await post(t, formBody(FORM, [name]), '?kind=import')).status).toBe(200);
    expect(await entries(t, FORM)).toHaveLength(1);
  });
});

describe('the closing date on the fill page reply (T-CLS-004)', () => {
  it('T-CLS-004: a form closed by its date says the date, a form closed by hand or by the limit does not', async () => {
    let time = Date.parse('2030-01-01T10:00:00Z');
    const t = await makeApp({ now: () => new Date(time) });
    const made = (await post(t, formBody(FORM, [name], { closesAt: '2030-01-01T11:00:00.000Z' }), '')).as<Form>();
    await publish(t.app, FORM, made.revision);
    const read = async (): Promise<Record<string, unknown>> => (await call(t.app, 'GET', `/api/public/forms/${FORM}`)).as<Record<string, unknown>>();
    expect(await read()).toMatchObject({ status: 'published', closesAt: '2030-01-01T11:00:00.000Z' });
    time = Date.parse('2030-01-01T11:00:00.000Z');
    expect(await read()).toMatchObject({ status: 'closed', closedReason: 'date', closesAt: '2030-01-01T11:00:00.000Z' });
    const live = (await call(t.app, 'GET', `/api/forms/${FORM}`)).as<Form>();
    const undated = { ...live };
    delete undated.closesAt;
    const saved = await call(t.app, 'PUT', `/api/forms/${FORM}`, { body: undated, headers: ifMatch(live.revision) });
    expect(saved.status).toBe(200);
    const closed = await call(t.app, 'POST', `/api/forms/${FORM}/close`, { headers: ifMatch(saved.as<Form>().revision) });
    expect(closed.status).toBe(200);
    const byHand = await read();
    expect(byHand).toMatchObject({ status: 'closed', closedReason: 'closed' });
    expect(byHand['closesAt']).toBeUndefined();
  });
});
