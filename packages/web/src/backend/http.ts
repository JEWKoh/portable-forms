import type { Form, HistoryEntry, Problem, Version } from '@portable-forms/core';
import { BackendError, type AnswerInput, type AnswerRecord, type BackendCode, type FormOrigin, type FormsBackend, type FormSummary, type HistorySummary, type Page, type PublicForm } from './types';

export interface HttpOptions {
  fetch?: typeof fetch;
  /** Put before every path. Empty for the same origin. */
  baseUrl?: string;
  /** Retries after a lost connection, for calls that are safe to repeat. */
  retries?: number;
  /** Waits `ms`. A test gives a function that returns at once. */
  wait?: (ms: number) => Promise<void>;
}

const CODES: ReadonlySet<string> = new Set<BackendCode>([
  'E_VALIDATION', 'E_BAD_REQUEST', 'E_NOT_FOUND', 'E_CONFLICT', 'E_HIDDEN_ANSWER', 'E_FORM_NOT_PUBLISHED', 'E_LIMIT', 'E_FORMAT_TOO_NEW',
  'E_PRECONDITION_REQUIRED', 'E_FORM_CLOSED', 'E_HOST_FORBIDDEN', 'E_BODY_TOO_LARGE', 'E_UNSUPPORTED_MEDIA', 'E_RATE_LIMITED', 'E_INTERNAL',
]);

const RETRY_STATUS = new Set([502, 503, 504]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toProblems(value: unknown): Problem[] {
  if (!Array.isArray(value)) return [];
  const out: Problem[] = [];
  for (const entry of value as unknown[]) {
    if (isRecord(entry) && typeof entry['path'] === 'string' && typeof entry['rule'] === 'string') {
      out.push({ path: entry['path'], rule: entry['rule'], message: typeof entry['message'] === 'string' ? entry['message'] : '' });
    }
  }
  return out;
}

/** The body of an error reply is data. Only a known code, a sentence and the list of problems are taken from it. */
function problemOf(status: number, body: unknown): BackendError {
  if (isRecord(body) && typeof body['code'] === 'string' && CODES.has(body['code'])) {
    const detail = typeof body['detail'] === 'string' ? body['detail'] : typeof body['title'] === 'string' ? body['title'] : body['code'];
    return new BackendError(body['code'] as BackendCode, detail, toProblems(body['problems']));
  }
  return new BackendError('E_INTERNAL', `The server answered with status ${status}.`);
}

interface Call {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  body?: unknown;
  revision?: number;
  /** The call can be repeated without harm: a read, or an answer with its own id. */
  repeatable?: boolean;
}

function paged(path: string, cursor: string | undefined, limit: number | undefined): string {
  const query: string[] = [];
  if (limit !== undefined) query.push(`limit=${limit}`);
  if (cursor !== undefined) query.push(`cursor=${encodeURIComponent(cursor)}`);
  return query.length > 0 ? `${path}?${query.join('&')}` : path;
}

function originQuery(origin: FormOrigin | undefined): string {
  if (origin === undefined) return '';
  return origin.kind === 'copy' ? `?kind=copy&from=${encodeURIComponent(origin.from)}` : '?kind=import';
}

/** Forms and answers on the server (F-STO-01). The server is the only place that decides; this only carries. */
export function createHttpBackend(options: HttpOptions = {}): FormsBackend {
  const base = options.baseUrl ?? '';
  const retries = options.retries ?? 3;
  const wait = options.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  /** One try. A lost connection throws E_NETWORK. A reply, good or not, is returned. */
  async function once(call: Call): Promise<{ ok: boolean; status: number; body: unknown }> {
    const headers: Record<string, string> = { accept: 'application/json, application/problem+json' };
    const init: RequestInit = { method: call.method, headers };
    if (call.body !== undefined) {
      headers['content-type'] = 'application/json';
      init.body = JSON.stringify(call.body);
    }
    if (call.revision !== undefined) headers['if-match'] = `"${call.revision}"`;
    let response: Response;
    try {
      response = await (options.fetch ?? fetch)(`${base}${call.path}`, init);
    } catch {
      throw new BackendError('E_NETWORK', 'The server did not answer.');
    }
    let body: unknown;
    if (response.status !== 204 && /json/i.test(response.headers.get('content-type') ?? '')) {
      try {
        body = (await response.json()) as unknown;
      } catch {
        body = undefined;
      }
    }
    return { ok: response.ok, status: response.status, body };
  }

  async function send(call: Call): Promise<unknown> {
    const attempts = call.repeatable ? retries : 0;
    for (let n = 0; ; n++) {
      let reply: { ok: boolean; status: number; body: unknown };
      try {
        reply = await once(call);
      } catch (error) {
        if (n >= attempts) throw error;
        await wait(300 * 2 ** n);
        continue;
      }
      if (reply.ok) return reply.body;
      if (RETRY_STATUS.has(reply.status) && n < attempts) {
        await wait(300 * 2 ** n);
        continue;
      }
      throw problemOf(reply.status, reply.body);
    }
  }

  const id = encodeURIComponent;

  return {
    mode: 'server',
    listForms: async (cursor, limit) => (await send({ method: 'GET', path: paged('/api/forms', cursor, limit), repeatable: true })) as Page<FormSummary>,
    createForm: async (form, origin) => (await send({ method: 'POST', path: `/api/forms${originQuery(origin)}`, body: form, repeatable: true })) as Form,
    getForm: async (formId) => (await send({ method: 'GET', path: `/api/forms/${id(formId)}`, repeatable: true })) as Form,
    saveForm: async (form, revision) => (await send({ method: 'PUT', path: `/api/forms/${id(form.id)}`, body: form, revision })) as Form,
    deleteForm: async (formId) => void (await send({ method: 'DELETE', path: `/api/forms/${id(formId)}` })),
    publishForm: async (formId, revision) => (await send({ method: 'POST', path: `/api/forms/${id(formId)}/publish`, revision })) as Form,
    getVersion: async (formId, version) => (await send({ method: 'GET', path: `/api/forms/${id(formId)}/versions/${version}`, repeatable: true })) as Version,
    closeForm: async (formId, revision) => (await send({ method: 'POST', path: `/api/forms/${id(formId)}/close`, revision })) as Form,
    listHistory: async (formId, cursor, limit) => (await send({ method: 'GET', path: paged(`/api/forms/${id(formId)}/history`, cursor, limit), repeatable: true })) as Page<HistorySummary>,
    getHistoryEntry: async (formId, entryId) => (await send({ method: 'GET', path: `/api/forms/${id(formId)}/history/${id(entryId)}`, repeatable: true })) as HistoryEntry,
    restoreHistoryEntry: async (formId, entryId, revision) => (await send({ method: 'POST', path: `/api/forms/${id(formId)}/history/${id(entryId)}/restore`, revision })) as Form,
    getPublicForm: async (formId) => (await send({ method: 'GET', path: `/api/public/forms/${id(formId)}`, repeatable: true })) as PublicForm,
    sendAnswer: async (formId, input: AnswerInput) =>
      (await send({ method: 'POST', path: `/api/public/forms/${id(formId)}/answers`, body: input, repeatable: true })) as AnswerRecord,
    listAnswers: async (formId, cursor, limit) =>
      (await send({ method: 'GET', path: paged(`/api/forms/${id(formId)}/answers`, cursor, limit), repeatable: true })) as Page<AnswerRecord>,
    deleteAnswer: async (formId, answerId) => void (await send({ method: 'DELETE', path: `/api/forms/${id(formId)}/answers/${id(answerId)}` })),
  };
}
