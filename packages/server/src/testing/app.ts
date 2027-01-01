import type { FastifyInstance } from 'fastify';
import type { Form, Question, Store } from '@portable-forms/core';
import { createMemoryStore } from '@portable-forms/core';
import { createApp } from '../app.js';
import type { StaticFiles } from '../files.js';
import { defaultConfig, type ServerConfig } from '../config.js';

export const ROOT = 'root-00001';

/** Config for tests: loopback, port 3000, a generous rate limit unless the test sets its own. */
export function testConfig(over: Partial<ServerConfig> = {}): ServerConfig {
  return { ...defaultConfig(), ...over };
}

export interface TestApp {
  app: FastifyInstance;
  store: Store;
  logs: string[];
}

export async function makeApp(over: { store?: Store; config?: Partial<ServerConfig>; now?: () => Date; step?: number; files?: StaticFiles } = {}): Promise<TestApp> {
  const store = over.store ?? createMemoryStore();
  const logs: string[] = [];
  const app = createApp({
    store,
    config: testConfig(over.config),
    logStream: { write: (line: string) => void logs.push(line) },
    ...(over.now ? { now: over.now } : {}),
    ...(over.step !== undefined ? { step: over.step } : {}),
    ...(over.files ? { files: over.files } : {}),
  });
  await app.ready();
  return { app, store, logs };
}

export interface Reply {
  status: number;
  type: string;
  headers: Record<string, string | string[] | number | undefined>;
  text: string;
  body: unknown;
  as<T>(): T;
}

export interface CallOptions {
  body?: unknown;
  /** Sent as it is, with the JSON content type. For broken JSON. */
  raw?: string;
  headers?: Record<string, string>;
}

export async function call(app: FastifyInstance, method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'HEAD', url: string, options: CallOptions = {}): Promise<Reply> {
  const headers: Record<string, string> = { ...options.headers };
  let payload: string | undefined;
  if (options.raw !== undefined) payload = options.raw;
  else if (options.body !== undefined) payload = JSON.stringify(options.body);
  if (payload !== undefined && !Object.keys(headers).some((h) => h.toLowerCase() === 'content-type')) headers['content-type'] = 'application/json';
  const res = await app.inject({ method, url, headers, ...(payload !== undefined ? { payload } : {}) });
  let body: unknown;
  try {
    body = res.body === '' ? undefined : JSON.parse(res.body);
  } catch {
    body = undefined;
  }
  return {
    status: res.statusCode,
    type: String(res.headers['content-type'] ?? ''),
    headers: res.headers,
    text: res.body,
    body,
    as: <T>() => body as T,
  };
}

export const ifMatch = (revision: number): Record<string, string> => ({ 'if-match': `"${revision}"` });

export function question(id: string, over: Partial<Question> = {}): Question {
  return { id, kind: 'question', type: 'shortText', label: `Question ${id}`, required: false, dataName: `q_${id.replace(/\W/g, '_')}`, ...over };
}

/** A draft form body as a client would send it. */
export function formBody(id: string, questions: Question[] = [], over: Partial<Form> = {}): Form {
  const items: Form['items'] = { [ROOT]: { id: ROOT, kind: 'container', children: questions.map((q) => q.id) } };
  for (const q of questions) items[q.id] = q;
  return { formatVersion: 1, id, revision: 0, title: 'Lunch order', status: 'draft', root: ROOT, items, ...over };
}

export async function createForm(app: FastifyInstance, form: Form): Promise<Form> {
  const r = await call(app, 'POST', '/api/forms', { body: form });
  if (r.status !== 201 && r.status !== 200) throw new Error(`create failed: ${r.status} ${r.text}`);
  return r.as<Form>();
}

export async function publish(app: FastifyInstance, id: string, revision: number): Promise<Form> {
  const r = await call(app, 'POST', `/api/forms/${id}/publish`, { headers: ifMatch(revision) });
  if (r.status !== 200) throw new Error(`publish failed: ${r.status} ${r.text}`);
  return r.as<Form>();
}

/** A store that counts every call and can be told to fail, to show what reached the database. */
export function spyStore(inner: Store, fail?: () => Error): { store: Store; calls: string[]; collections: Set<string> } {
  const calls: string[] = [];
  const collections = new Set<string>();
  const wrap =
    <A extends unknown[], R>(name: string, fn: (...args: A) => Promise<R>) =>
    (...args: A): Promise<R> => {
      calls.push(name);
      collections.add(String(args[0]));
      return fail ? Promise.reject(fail()) : fn(...args);
    };
  const store: Store = {
    get: wrap('get', inner.get.bind(inner)),
    create: wrap('create', inner.create.bind(inner)),
    replace: wrap('replace', inner.replace.bind(inner)),
    delete: wrap('delete', inner.delete.bind(inner)),
    list: wrap('list', inner.list.bind(inner)),
  };
  return { store, calls, collections };
}
