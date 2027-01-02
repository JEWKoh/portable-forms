import type { FastifyInstance, FastifyReply } from 'fastify';
import { ID_PATTERN, closeForm, publishForm, parseForm, type Form, type Store, type StoredRecord, type Version } from '@portable-forms/core';
import { fromCore, HttpProblem } from '../problem.js';
import { keepHistory, registerHistoryRoutes } from './history.js';
import { clientContent, countAnswers, deleteAllOfForm, expectedRevision, idParam, isRecord, pageQuery, readForm, requireForm, sameContent, versionId, type Doc } from '../records.js';

export interface Context {
  store: Store;
  now: () => Date;
}

const FORM_KEYS = new Set(['formatVersion', 'id', 'revision', 'title', 'description', 'status', 'publishedVersion', 'createdAt', 'updatedAt', 'root', 'frozenNames', 'items', 'closesAt', 'maxAnswers', 'layout', 'review', 'closing']);

/** The form of a body: an object with a format number, only known keys, then the core rules. */
function bodyForm(body: unknown): Form {
  if (!isRecord(body)) throw new HttpProblem('E_BAD_REQUEST', 'Send the form as a JSON object.');
  if (typeof body['formatVersion'] !== 'number') throw new HttpProblem('E_VALIDATION', 'The form needs a formatVersion.', [{ path: 'formatVersion', rule: 'required', message: 'The form needs a formatVersion.' }]);
  const unknown = Object.keys(body)
    .filter((k) => !FORM_KEYS.has(k))
    .map((k) => ({ path: k, rule: 'additionalProperties', message: 'This property is not part of the format.' }));
  // The names belong to the store. What a client sends in frozenNames is ignored, also when it is malformed (D-21).
  const content: Record<string, unknown> = { ...body };
  delete content['frozenNames'];
  const parsed = parseForm(content);
  if (!parsed.ok) throw fromCore(parsed.code, parsed.code === 'E_VALIDATION' ? [...unknown, ...parsed.problems] : parsed.problems);
  if (unknown.length > 0) throw fromCore('E_VALIDATION', unknown);
  return parsed.value;
}

function send(reply: FastifyReply, status: number, form: Form): FastifyReply {
  return reply.code(status).header('etag', `"${form.revision}"`).send(form);
}

function docOf(form: Form, revision: number, now: string): Doc {
  return { ...form, revision, updatedAt: now };
}

function summary(record: StoredRecord, answerCount: number): Doc {
  const doc = isRecord(record.doc) ? record.doc : {};
  return {
    id: record.id,
    title: typeof doc['title'] === 'string' ? doc['title'] : '',
    status: typeof doc['status'] === 'string' ? doc['status'] : 'draft',
    revision: record.revision,
    updatedAt: typeof doc['updatedAt'] === 'string' ? doc['updatedAt'] : record.createdAt,
    answerCount,
  };
}

interface Origin {
  kind: 'create' | 'copy' | 'import';
  /** The words of the history entry, when they name the old form. */
  summary?: string[];
}

/** Where a new form comes from, from `?kind=copy&from=<form id>` or `?kind=import`. Anything else is refused before a store call. */
async function originOf(store: Store, query: unknown): Promise<Origin> {
  const q = isRecord(query) ? query : {};
  const bad = (message: string): HttpProblem => new HttpProblem('E_BAD_REQUEST', message);
  const { kind, from } = q;
  if (kind === undefined && from === undefined) return { kind: 'create' };
  if (kind === 'import' && from === undefined) return { kind: 'import', summary: ['Opened from a file'] };
  if (kind !== 'copy') throw bad('The kind of a new form is copy or import.');
  if (from === undefined) return { kind: 'copy' };
  if (typeof from !== 'string' || !ID_PATTERN.test(from)) throw bad('The form to copy from is not a form id.');
  const old = await store.get('forms', from);
  const title = isRecord(old?.doc) ? old.doc['title'] : undefined;
  return typeof title === 'string' && title !== '' ? { kind: 'copy', summary: [`Copied from ${title}`] } : { kind: 'copy' };
}

export function registerFormRoutes(app: FastifyInstance, context: Context): void {
  const { store, now } = context;
  app.get('/api/forms', async (request) => {
    const page = await store.list('forms', pageQuery(request.query));
    const items = [];
    for (const record of page.items) items.push(summary(record, await countAnswers(store, record.id)));
    return { items, nextCursor: page.nextCursor ?? null };
  });

  app.post('/api/forms', async (request, reply) => {
    const origin = await originOf(store, request.query);
    const sent = bodyForm(request.body);
    const time = now().toISOString();
    const doc = docOf({ ...sent, status: 'draft' }, 1, time);
    delete doc['publishedVersion'];
    doc['createdAt'] = time;
    const made = await store.create('forms', { id: sent.id, doc });
    if (made.created) {
      const stored = readForm(made.record);
      await keepHistory(context, request, stored, origin.kind, origin.summary ? { summary: origin.summary } : {});
      return send(reply, 201, stored);
    }
    const stored = readForm(made.record);
    if (!sameContent(clientContent(stored), clientContent(sent))) throw new HttpProblem('E_CONFLICT', 'A form with this id exists with other content.');
    return send(reply, 200, stored);
  });

  app.get('/api/forms/:formId', async (request, reply) => {
    const id = idParam((request.params as Doc)['formId'], 'form');
    return send(reply, 200, readForm(await requireForm(store, id)));
  });

  app.put('/api/forms/:formId', async (request, reply) => {
    const id = idParam((request.params as Doc)['formId'], 'form');
    const revision = expectedRevision(request.headers['if-match']);
    const sent = bodyForm(request.body);
    const record = await requireForm(store, id);
    const stored = readForm(record);
    if (record.revision !== revision) throw new HttpProblem('E_CONFLICT', 'The form was saved by someone else since you opened it.');
    if (sent.id !== id) throw new HttpProblem('E_VALIDATION', 'The id in the form is not the id in the address.', [{ path: 'id', rule: 'match', message: 'The id in the form is not the id in the address.' }]);
    const next: Form = { ...sent, status: stored.status };
    if (stored.publishedVersion !== undefined) next.publishedVersion = stored.publishedVersion;
    else delete next.publishedVersion;
    // The names belong to the store (D-21). The sent form is checked against the stored ones, no version is read.
    if (stored.frozenNames !== undefined) next.frozenNames = stored.frozenNames;
    else delete next.frozenNames;
    const checked = parseForm(next);
    if (!checked.ok) throw fromCore(checked.code, checked.problems);
    const done = await store.replace('forms', id, revision, docOf(next, revision + 1, now().toISOString()));
    if (!done.ok) throw new HttpProblem(done.reason === 'conflict' ? 'E_CONFLICT' : 'E_NOT_FOUND', 'The form was saved by someone else since you opened it.');
    const saved = readForm(done.record);
    await keepHistory(context, request, saved, 'edit', { before: stored });
    return send(reply, 200, saved);
  });

  app.delete('/api/forms/:formId', async (request, reply) => {
    const id = idParam((request.params as Doc)['formId'], 'form');
    const record = await store.get('forms', id);
    // The form goes first, so a late answer finds no form. The answer route checks again after it writes.
    if (record) await store.delete('forms', id);
    // A repeated delete, after a stop halfway, removes what is left. It is not found only when nothing was left.
    const removed = (await deleteAllOfForm(store, 'answers', id)) + (await deleteAllOfForm(store, 'versions', id)) + (await deleteAllOfForm(store, 'history', id));
    if (!record && removed === 0) throw new HttpProblem('E_NOT_FOUND', 'There is no such form.');
    return reply.code(204).send();
  });

  app.post('/api/forms/:formId/publish', async (request, reply) => {
    const id = idParam((request.params as Doc)['formId'], 'form');
    const revision = expectedRevision(request.headers['if-match']);
    const record = await requireForm(store, id);
    const form = readForm(record);
    if (record.revision !== revision) throw new HttpProblem('E_CONFLICT', 'The form was saved by someone else since you opened it.');
    const time = now().toISOString();
    const published = publishForm(form, time);
    if (!published.ok) throw fromCore(published.code, published.problems);
    const version: Version = published.value.version;
    const vid = versionId(id, version.version);
    const made = await store.create('versions', { id: vid, formId: id, doc: version });
    // A version left behind by a publish that did not finish (its form never got the number) is taken over.
    if (!made.created && (form.publishedVersion ?? 0) >= version.version) throw new HttpProblem('E_CONFLICT', 'This version exists already.');
    if (!made.created) await store.replace('versions', vid, made.record.revision, version);
    const done = await store.replace('forms', id, revision, docOf(published.value.form, revision + 1, time));
    if (!done.ok) {
      if (made.created) await store.delete('versions', vid);
      throw new HttpProblem('E_CONFLICT', 'The form was saved by someone else since you opened it.');
    }
    const live = readForm(done.record);
    await keepHistory(context, request, live, 'publish', { version: version.version, before: form });
    return send(reply, 200, live);
  });

  app.post('/api/forms/:formId/close', async (request, reply) => {
    const id = idParam((request.params as Doc)['formId'], 'form');
    const revision = expectedRevision(request.headers['if-match']);
    const record = await requireForm(store, id);
    const form = readForm(record);
    if (record.revision !== revision) throw new HttpProblem('E_CONFLICT', 'The form was saved by someone else since you opened it.');
    const closed = closeForm(form);
    if (!closed.ok) throw fromCore(closed.code, closed.problems);
    const done = await store.replace('forms', id, revision, docOf(closed.value, revision + 1, now().toISOString()));
    if (!done.ok) throw new HttpProblem('E_CONFLICT', 'The form was saved by someone else since you opened it.');
    return send(reply, 200, readForm(done.record));
  });

  app.get('/api/forms/:formId/versions', async (request) => {
    const id = idParam((request.params as Doc)['formId'], 'form');
    const query = pageQuery(request.query);
    await requireForm(store, id);
    const page = await store.list('versions', { ...query, formId: id });
    return { items: page.items.map((r) => r.doc), nextCursor: page.nextCursor ?? null };
  });

  app.get('/api/forms/:formId/versions/:version', async (request) => {
    const params = request.params as Doc;
    const id = idParam(params['formId'], 'form');
    const text = params['version'];
    if (typeof text !== 'string' || !/^[1-9]\d{0,8}$/.test(text)) throw new HttpProblem('E_NOT_FOUND', 'There is no such version.');
    const record = await store.get('versions', versionId(id, Number(text)));
    if (!record) throw new HttpProblem('E_NOT_FOUND', 'There is no such version.');
    return record.doc;
  });

  registerHistoryRoutes(app, context);
}
