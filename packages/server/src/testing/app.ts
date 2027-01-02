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

/**
 * A Wizard of format 4: Page 1 holds two questions, Page 2 holds a Section with one. With `stages` each Page stands in a Stage.
 * `extraPages` adds empty Pages, `extraStages` adds empty Stages, for the limits.
 */
export function wizardBody(id: string, options: { stages?: boolean; extraPages?: number; extraStages?: number } = {}, over: Partial<Form> = {}): Form {
  const items: Form['items'] = {};
  for (const n of [1, 2, 3]) items[`q-wiz-000${n}`] = question(`q-wiz-000${n}`, { dataName: `wiz_${n}`, label: `Wizard question ${n}` });
  items['sect-wiz-0001'] = { id: 'sect-wiz-0001', kind: 'container', title: 'Extras', children: ['q-wiz-0003'] };
  items['page-wiz-0001'] = { id: 'page-wiz-0001', kind: 'container', level: 'page', title: 'Your details', children: ['q-wiz-0001', 'q-wiz-0002'] };
  items['page-wiz-0002'] = { id: 'page-wiz-0002', kind: 'container', level: 'page', title: 'More', children: ['sect-wiz-0001'] };
  const pages = ['page-wiz-0001', 'page-wiz-0002'];
  for (let i = 0; i < (options.extraPages ?? 0); i++) {
    const page = `page-extra-${String(i).padStart(4, '0')}`;
    items[page] = { id: page, kind: 'container', level: 'page', title: `Extra ${i + 1}`, children: [] };
    pages.push(page);
  }
  let top = pages;
  if (options.stages || options.extraStages) {
    top = [];
    const count = (options.extraStages ?? 0) + 2;
    for (let i = 0; i < count; i++) {
      const stage = `stage-wiz-${String(i).padStart(4, '0')}`;
      items[stage] = { id: stage, kind: 'container', level: 'stage', title: `Part ${i + 1}`, children: i === 0 ? pages : [] };
      top.push(stage);
    }
  }
  items[ROOT] = { id: ROOT, kind: 'container', children: top };
  return { formatVersion: 4, id, revision: 0, title: 'Long form', status: 'draft', root: ROOT, layout: 'wizard', items, ...over };
}

/**
 * A Wizard with a declaration Page: Page 1 holds one question, the declaration Page holds the words, the required "I agree" and a required
 * full name. The form has closing words and shows a Page to check answers (D-84, D-86).
 */
export function declarationBody(id: string, over: Partial<Form> = {}): Form {
  const items = {
    'q-wiz-0001': question('q-wiz-0001', { dataName: 'wiz_1', label: 'Wizard question 1' }),
    'info-decl-0001': { id: 'info-decl-0001', kind: 'info', text: 'I declare that this is true.' },
    'q-agree-0001': question('q-agree-0001', { type: 'agree', label: 'I agree', dataName: 'i_agree', required: true }),
    'q-fname-0001': question('q-fname-0001', { label: 'Full name', dataName: 'full_name', required: true }),
    'page-wiz-0001': { id: 'page-wiz-0001', kind: 'container', level: 'page', title: 'Your details', children: ['q-wiz-0001'] },
    'page-decl-0001': { id: 'page-decl-0001', kind: 'container', level: 'page', declaration: true, title: 'Declaration', children: ['info-decl-0001', 'q-agree-0001', 'q-fname-0001'] },
    [ROOT]: { id: ROOT, kind: 'container', children: ['page-wiz-0001', 'page-decl-0001'] },
  };
  return { formatVersion: 4, id, revision: 0, title: 'Long form', status: 'draft', root: ROOT, layout: 'wizard', closing: 'We will write to you within a week.', items, ...over } as unknown as Form;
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
