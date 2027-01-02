import { describe, expect, it, vi } from 'vitest';
import { createHttpBackend } from './http';
import { BackendError } from './types';
import { buildForm } from '../testing/fixtures';

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

type Reply = { status: number; body?: unknown; problem?: boolean } | Error;

/** A fetch that answers from a list and remembers what was asked. */
function fakeFetch(replies: Reply[]): { fetch: typeof fetch; calls: Call[] } {
  const calls: Call[] = [];
  const queue = [...replies];
  const fetchFn = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => (headers[k] = v));
    calls.push({ url: typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, method: init?.method ?? 'GET', headers, body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined });
    const reply = queue.shift() ?? new Error('no reply left');
    if (reply instanceof Error) return Promise.reject(reply);
    const type = reply.problem ? 'application/problem+json' : 'application/json';
    return Promise.resolve(new Response(reply.status === 204 ? null : JSON.stringify(reply.body ?? {}), { status: reply.status, headers: { 'content-type': type } }));
  });
  return { fetch: fetchFn, calls };
}

const noWait = (): Promise<void> => Promise.resolve();

describe('http backend', () => {
  it('T-STO-001: a save sends the form with the revision in If-Match, quoted, as JSON', async () => {
    const { form } = buildForm('Lunch order', []);
    const http = fakeFetch([{ status: 200, body: { ...form, revision: 4 } }]);
    const backend = createHttpBackend({ fetch: http.fetch, wait: noWait });
    const saved = await backend.saveForm(form, 3);
    expect(saved.revision).toBe(4);
    expect(http.calls[0]).toMatchObject({ url: `/api/forms/${form.id}`, method: 'PUT', headers: { 'if-match': '"3"', 'content-type': 'application/json' } });
    expect(http.calls[0]?.body).toEqual(form);
  });

  it('T-STO-001: a problem body becomes a BackendError with its code and problems, and only those', async () => {
    const http = fakeFetch([{ status: 409, problem: true, body: { type: 'about:blank', title: 'Conflict', status: 409, code: 'E_CONFLICT', detail: 'The form was saved by someone else.' } }]);
    const backend = createHttpBackend({ fetch: http.fetch, wait: noWait });
    const error = await backend.getForm('form-000001').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BackendError);
    expect(error).toMatchObject({ code: 'E_CONFLICT', message: 'The form was saved by someone else.' });
  });

  it('T-STO-001: a validation problem keeps the list of problems', async () => {
    const problems = [{ path: 'q1', rule: 'required', message: 'Please fill in this field' }];
    const http = fakeFetch([{ status: 422, problem: true, body: { type: 'about:blank', title: 'Invalid', status: 422, code: 'E_VALIDATION', problems } }]);
    const backend = createHttpBackend({ fetch: http.fetch, wait: noWait });
    const error = (await backend.sendAnswer('form-000001', { id: 'answer-00001', version: 1, values: {} }).catch((e: unknown) => e)) as BackendError;
    expect(error.code).toBe('E_VALIDATION');
    expect(error.problems).toEqual(problems);
  });

  it('T-STO-001: a reply that is not a problem body (a proxy page) is an E_INTERNAL error with a plain sentence', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(new Response('<html>Bad gateway</html>', { status: 502, headers: { 'content-type': 'text/html' } })));
    const backend = createHttpBackend({ fetch: fetchFn as unknown as typeof fetch, wait: noWait, retries: 0 });
    const error = (await backend.getForm('form-000001').catch((e: unknown) => e)) as BackendError;
    expect(error.code).toBe('E_INTERNAL');
    expect(error.message).not.toContain('Bad gateway');
  });

  it('T-FIL-004: a lost connection is retried with the same answer id, and then works', async () => {
    const answer = { id: 'answer-00001', formId: 'form-000001', version: 1, submittedAt: '2030-01-01T10:00:00Z', values: {} };
    const http = fakeFetch([new TypeError('Failed to fetch'), new TypeError('Failed to fetch'), { status: 201, body: answer }]);
    const backend = createHttpBackend({ fetch: http.fetch, wait: noWait });
    const sent = await backend.sendAnswer('form-000001', { id: 'answer-00001', version: 1, values: {} });
    expect(sent.id).toBe('answer-00001');
    expect(http.calls).toHaveLength(3);
    expect(http.calls.map((c) => (c.body as { id: string }).id)).toEqual(['answer-00001', 'answer-00001', 'answer-00001']);
  });

  it('T-FIL-004: when the connection stays lost the error says so, with code E_NETWORK, after the retries', async () => {
    const http = fakeFetch([new TypeError('x'), new TypeError('x'), new TypeError('x'), new TypeError('x')]);
    const backend = createHttpBackend({ fetch: http.fetch, wait: noWait, retries: 3 });
    const error = (await backend.sendAnswer('form-000001', { id: 'answer-00001', version: 1, values: {} }).catch((e: unknown) => e)) as BackendError;
    expect(error.code).toBe('E_NETWORK');
    expect(http.calls).toHaveLength(4);
  });

  it('T-STO-001: a save is not retried by the backend, the autosave does that with its own timer', async () => {
    const { form } = buildForm('Lunch order', []);
    const http = fakeFetch([new TypeError('x'), { status: 200, body: form }]);
    const backend = createHttpBackend({ fetch: http.fetch, wait: noWait });
    const error = (await backend.saveForm(form, 1).catch((e: unknown) => e)) as BackendError;
    expect(error.code).toBe('E_NETWORK');
    expect(http.calls).toHaveLength(1);
  });

  it('T-STO-001: a problem from the server is not retried', async () => {
    const http = fakeFetch([{ status: 404, problem: true, body: { type: 'about:blank', title: 'Not found', status: 404, code: 'E_NOT_FOUND' } }, { status: 200, body: {} }]);
    const backend = createHttpBackend({ fetch: http.fetch, wait: noWait });
    await expect(backend.getPublicForm('form-000001')).rejects.toMatchObject({ code: 'E_NOT_FOUND' });
    expect(http.calls).toHaveLength(1);
  });

  it('T-ANS-002: the list of answers asks for the next page with the cursor, encoded', async () => {
    const http = fakeFetch([{ status: 200, body: { items: [], nextCursor: null } }]);
    const backend = createHttpBackend({ fetch: http.fetch, wait: noWait });
    await backend.listAnswers('form-000001', '12:a b', 10);
    expect(http.calls[0]?.url).toBe('/api/forms/form-000001/answers?limit=10&cursor=12%3Aa%20b');
  });

  it('T-STO-001: publish and close send If-Match and no body, delete sends neither', async () => {
    const { form } = buildForm('Lunch order', []);
    const http = fakeFetch([{ status: 200, body: form }, { status: 200, body: form }, { status: 204 }]);
    const backend = createHttpBackend({ fetch: http.fetch, wait: noWait });
    await backend.publishForm('form-000001', 2);
    await backend.closeForm('form-000001', 3);
    await backend.deleteForm('form-000001');
    expect(http.calls.map((c) => `${c.method} ${c.url} ${c.headers['if-match'] ?? '-'}`)).toEqual([
      'POST /api/forms/form-000001/publish "2"',
      'POST /api/forms/form-000001/close "3"',
      'DELETE /api/forms/form-000001 -',
    ]);
  });
  it('T-HIS-004: the history calls use the three history paths, the revision in If-Match for a restore, and paging', async () => {
    const entry = { id: 'entry-00000001', formId: 'form-000001', kind: 'edit', startedAt: 'a', at: 'a', summary: [], closed: false };
    const http = fakeFetch([
      { status: 200, body: { items: [entry], nextCursor: null } },
      { status: 200, body: { ...entry, form: {} } },
      { status: 200, body: { id: 'form-000001', revision: 6 } },
    ]);
    const backend = createHttpBackend({ fetch: http.fetch, wait: noWait });
    expect((await backend.listHistory('form-000001', 'a:b', 10)).items).toHaveLength(1);
    await backend.getHistoryEntry('form-000001', 'entry-00000001');
    expect((await backend.restoreHistoryEntry('form-000001', 'entry-00000001', 5)).revision).toBe(6);
    expect(http.calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'GET /api/forms/form-000001/history?limit=10&cursor=a%3Ab',
      'GET /api/forms/form-000001/history/entry-00000001',
      'POST /api/forms/form-000001/history/entry-00000001/restore',
    ]);
    expect(http.calls[2]?.headers['if-match']).toBe('"5"');
  });

  it('T-HIS-004: a restore is not repeated after a lost connection, a read is', async () => {
    const http = fakeFetch([new Error('offline'), { status: 200, body: { items: [], nextCursor: null } }, new Error('offline')]);
    const backend = createHttpBackend({ fetch: http.fetch, wait: noWait });
    expect((await backend.listHistory('form-000001')).items).toEqual([]);
    await expect(backend.restoreHistoryEntry('form-000001', 'entry-00000001', 1)).rejects.toMatchObject({ code: 'E_NETWORK' });
    expect(http.calls).toHaveLength(3);
  });
  it('T-CPY-001: the source of a new form goes in the query, and a plain create has none', async () => {
    const { form } = buildForm('Lunch order', []);
    const http = fakeFetch([{ status: 201, body: form }, { status: 201, body: form }, { status: 201, body: form }]);
    const backend = createHttpBackend({ fetch: http.fetch, wait: noWait });
    await backend.createForm(form);
    await backend.createForm(form, { kind: 'copy', from: 'form-000001' });
    await backend.createForm(form, { kind: 'import' });
    expect(http.calls.map((c) => `${c.method} ${c.url}`)).toEqual(['POST /api/forms', 'POST /api/forms?kind=copy&from=form-000001', 'POST /api/forms?kind=import']);
  });

  it('T-CSV-001: a version is read from its path', async () => {
    const http = fakeFetch([{ status: 200, body: { formId: 'form-000001', version: 2 } }]);
    const backend = createHttpBackend({ fetch: http.fetch, wait: noWait });
    expect((await backend.getVersion('form-000001', 2)).version).toBe(2);
    expect(http.calls[0]).toMatchObject({ method: 'GET', url: '/api/forms/form-000001/versions/2' });
  });
});
