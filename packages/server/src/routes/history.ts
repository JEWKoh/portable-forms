import type { FastifyInstance, FastifyRequest } from 'fastify';
import { newId, parseForm, recordHistory, restoreForm, type Form, type HistoryEntry, type HistoryKind } from '@portable-forms/core';
import { fromCore, HttpProblem } from '../problem.js';
import { expectedRevision, idParam, isRecord, pageQuery, readForm, requireForm, type Doc } from '../records.js';
import type { Context } from './forms.js';

interface Extra {
  version?: number;
  restoredFrom?: string;
  summary?: string[];
  before?: Form;
}

/**
 * Keeps the state of a form after its write has stood (F-HIS-01). A failure is counted in the log with the route
 * and nothing else, and the save of the designer stands (R5). The snapshot and its text never reach the log.
 */
export async function keepHistory({ store, now }: Context, request: FastifyRequest, form: Form, kind: HistoryKind, extra: Extra = {}): Promise<void> {
  try {
    await recordHistory(store, form.id, form, kind, { now: now().toISOString(), ids: newId, ...extra });
  } catch {
    request.log.warn({ route: request.routeOptions.url ?? 'unmatched' }, 'history entry not kept');
  }
}

/** An entry without its snapshot, as the list gives it. Fields are taken one by one, so a stored extra is not passed on. */
function summaryOf(entry: HistoryEntry): Doc {
  const out: Doc = { id: entry.id, formId: entry.formId, kind: entry.kind, startedAt: entry.startedAt, at: entry.at, summary: entry.summary, closed: entry.closed };
  if (entry.version !== undefined) out['version'] = entry.version;
  if (entry.restoredFrom !== undefined) out['restoredFrom'] = entry.restoredFrom;
  return out;
}

async function requireEntry(context: Context, formId: string, entryId: string): Promise<HistoryEntry> {
  const record = await context.store.get('history', entryId);
  if (record?.formId !== formId || !isRecord(record.doc)) throw new HttpProblem('E_NOT_FOUND', 'There is no such entry.');
  return record.doc as unknown as HistoryEntry;
}

/** The snapshot of an entry, read through the format steps. An old one is converted and a newer one is refused. */
function snapshotOf(entry: HistoryEntry): Form {
  const parsed = parseForm(entry.form);
  if (!parsed.ok) throw fromCore(parsed.code, parsed.problems);
  return parsed.value;
}

export function registerHistoryRoutes(app: FastifyInstance, context: Context): void {
  const { store, now } = context;

  app.get('/api/forms/:formId/history', async (request) => {
    const id = idParam((request.params as Doc)['formId'], 'form');
    const query = pageQuery(request.query);
    await requireForm(store, id);
    const page = await store.list('history', { ...query, formId: id });
    return { items: page.items.map((r) => summaryOf(r.doc as HistoryEntry)), nextCursor: page.nextCursor ?? null };
  });

  app.get('/api/forms/:formId/history/:entryId', async (request) => {
    const params = request.params as Doc;
    const id = idParam(params['formId'], 'form');
    const entryId = idParam(params['entryId'], 'entry');
    await requireForm(store, id);
    const entry = await requireEntry(context, id, entryId);
    return { ...summaryOf(entry), form: snapshotOf(entry) };
  });

  app.post('/api/forms/:formId/history/:entryId/restore', async (request, reply) => {
    const params = request.params as Doc;
    const id = idParam(params['formId'], 'form');
    const entryId = idParam(params['entryId'], 'entry');
    const revision = expectedRevision(request.headers['if-match']);
    const record = await requireForm(store, id);
    const current = readForm(record);
    const entry = await requireEntry(context, id, entryId);
    if (record.revision !== revision) throw new HttpProblem('E_CONFLICT', 'The form was saved by someone else since you opened it.');
    // The content is the snapshot's. What belongs to the store stays the form's own (F-RST-02).
    const next = restoreForm(current, snapshotOf(entry)).form;
    const checked = parseForm(next);
    if (!checked.ok) throw fromCore(checked.code, checked.problems);
    const done = await store.replace('forms', id, revision, { ...next, revision: revision + 1, updatedAt: now().toISOString() });
    if (!done.ok) throw new HttpProblem(done.reason === 'conflict' ? 'E_CONFLICT' : 'E_NOT_FOUND', 'The form was saved by someone else since you opened it.');
    const stored = readForm(done.record);
    await keepHistory(context, request, stored, 'restore', { restoredFrom: entryId, before: current });
    return reply.code(200).header('etag', `"${stored.revision}"`).send(stored);
  });
}
