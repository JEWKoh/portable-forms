import {
  answerGate,
  answerLabels,
  answerPlace,
  closeForm,
  CoreError,
  countAnswers as countUpTo,
  ID_PATTERN,
  newId,
  parseForm,
  publishForm,
  recordHistory,
  restoreForm,
  validateAnswer,
  type ErrorCode,
  type Form,
  type HistoryEntry,
  type HistoryKind,
  type Problem,
  type Store,
  type StoredRecord,
  type Version,
} from '@portable-forms/core';
import { BackendError, type AnswerInput, type AnswerRecord, type FormOrigin, type FormsBackend, type FormSummary, type HistorySummary, type Page, type PublicForm } from './types';

type Doc = Record<string, unknown>;

const GATE_TEXT = {
  closed: 'This form takes no more answers.',
  date: 'This form takes no more answers.',
  draft: 'This form is not published yet.',
  limit: 'This form has all the answers it takes.',
} as const;

const versionId = (formId: string, version: number): string => `${formId}:${version}`;

function isRecord(value: unknown): value is Doc {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fromCore(code: ErrorCode, problems: Problem[]): BackendError {
  return new BackendError(code, problems[0]?.message ?? code, problems);
}

function conflict(message: string): BackendError {
  return new BackendError('E_CONFLICT', message);
}

/** A store error of the core (a bad cursor) becomes a backend error. Anything else is left as it is. */
async function guard<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof CoreError) throw fromCore(error.code, error.problems);
    throw error;
  }
}

/** Keys in the same order everywhere, so two documents with the same content give the same text. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(value[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** The part of a form the designer owns. The store owns revision, status, published version and times. */
function clientContent(form: Form): Doc {
  const rest: Doc = { ...form };
  for (const key of ['revision', 'status', 'publishedVersion', 'frozenNames', 'createdAt', 'updatedAt']) delete rest[key];
  return rest;
}

function readForm(record: StoredRecord): Form {
  const parsed = parseForm(record.doc);
  if (!parsed.ok) throw fromCore(parsed.code, parsed.problems);
  return { ...parsed.value, revision: record.revision, createdAt: parsed.value.createdAt ?? record.createdAt };
}

function requireId(value: string, what: string): string {
  if (!ID_PATTERN.test(value)) throw new BackendError('E_NOT_FOUND', `There is no such ${what}.`);
  return value;
}

function checkedForm(form: unknown): Form {
  // The names belong to the store. What the editor sends in frozenNames is ignored, also when it is malformed (D-21).
  const content: unknown = isRecord(form) ? { ...form, frozenNames: undefined } : form;
  const parsed = parseForm(content);
  if (!parsed.ok) throw fromCore(parsed.code, parsed.problems);
  return parsed.value;
}

function withRevision(form: Form, revision: number, now: string): Doc {
  return { ...form, revision, updatedAt: now };
}

async function require_(store: Store, id: string): Promise<StoredRecord> {
  const record = await store.get('forms', requireId(id, 'form'));
  if (!record) throw new BackendError('E_NOT_FOUND', 'There is no such form.');
  return record;
}

async function removeAllOf(store: Store, collection: 'answers' | 'versions' | 'history', formId: string): Promise<number> {
  let removed = 0;
  for (;;) {
    const page = await store.list(collection, { limit: 500, formId });
    if (page.items.length === 0) return removed;
    for (const item of page.items) {
      await store.delete(collection, item.id);
      removed += 1;
    }
  }
}

async function countAnswers(store: Store, formId: string): Promise<number> {
  let count = 0;
  let cursor: string | undefined;
  do {
    const page = await store.list('answers', cursor === undefined ? { limit: 1000, formId } : { limit: 1000, formId, cursor });
    count += page.items.length;
    cursor = page.nextCursor;
  } while (cursor !== undefined);
  return count;
}

/** An entry without its snapshot, as the list gives it. */
function historySummary(entry: HistoryEntry): HistorySummary {
  const out: HistorySummary = { id: entry.id, formId: entry.formId, kind: entry.kind, startedAt: entry.startedAt, at: entry.at, summary: entry.summary, closed: entry.closed };
  if (entry.version !== undefined) out.version = entry.version;
  if (entry.restoredFrom !== undefined) out.restoredFrom = entry.restoredFrom;
  return out;
}

function snapshotOf(entry: HistoryEntry): Form {
  const parsed = parseForm(entry.form);
  if (!parsed.ok) throw fromCore(parsed.code, parsed.problems);
  return parsed.value;
}

function summary(record: StoredRecord, answerCount: number): FormSummary {
  const doc = isRecord(record.doc) ? record.doc : {};
  const status = doc['status'] === 'published' || doc['status'] === 'closed' ? doc['status'] : 'draft';
  return {
    id: record.id,
    title: typeof doc['title'] === 'string' ? doc['title'] : '',
    status,
    revision: record.revision,
    updatedAt: typeof doc['updatedAt'] === 'string' ? doc['updatedAt'] : record.createdAt,
    answerCount,
  };
}

/**
 * Forms and answers kept in the browser (F-STO-02). The rules are the ones of the server, taken from the core:
 * the same parse, publish, close and answer check, so a form behaves the same in both modes.
 */
export function createDeviceBackend(store: Store, now: () => Date = () => new Date()): FormsBackend {
  const stamp = (): string => now().toISOString();

  /** The kind and the words of the first entry of a new form (copy, or opened from a file). */
  async function originOf(origin: FormOrigin | undefined): Promise<{ kind: HistoryKind; summary?: string[] }> {
    if (origin?.kind === 'import') return { kind: 'import', summary: ['Opened from a file'] };
    if (origin?.kind !== 'copy') return { kind: 'create' };
    const old = await store.get('forms', origin.from);
    const title = isRecord(old?.doc) ? old.doc['title'] : undefined;
    return typeof title === 'string' && title !== '' ? { kind: 'copy', summary: [`Copied from ${title}`] } : { kind: 'copy' };
  }

  /** Keeps the state of a form after its write has stood (F-HIS-01). A failure is not the designer's, so the save stands (R5). */
  async function keepHistory(form: Form, kind: HistoryKind, extra: { version?: number; restoredFrom?: string; summary?: string[]; before?: Form } = {}): Promise<void> {
    try {
      await recordHistory(store, form.id, form, kind, { now: stamp(), ids: newId, ...extra });
    } catch {
      // Nothing to show and nothing to log: the browser has no log of its own, and no content is named.
    }
  }

  async function requireEntry(formId: string, entryId: string): Promise<HistoryEntry> {
    const record = await store.get('history', requireId(entryId, 'entry'));
    if (record?.formId !== formId || !isRecord(record.doc)) throw new BackendError('E_NOT_FOUND', 'There is no such entry.');
    return record.doc as unknown as HistoryEntry;
  }

  async function storedCount(formId: string, form: Form): Promise<number> {
    return form.maxAnswers === undefined ? 0 : countUpTo(store, formId, form.maxAnswers);
  }

  async function publishedVersion(formId: string): Promise<{ form: Form; version: Version }> {
    const form = readForm(await require_(store, formId));
    if (form.publishedVersion === undefined) throw new BackendError('E_FORM_NOT_PUBLISHED', 'This form is not published yet.');
    const record = await store.get('versions', versionId(formId, form.publishedVersion));
    if (!record) throw new BackendError('E_NOT_FOUND', 'There is no such version.');
    return { form, version: record.doc as Version };
  }

  async function changeStatus(id: string, revision: number, change: (form: Form, time: string) => { form: Form; version?: Version }): Promise<Form> {
    const record = await require_(store, id);
    const form = readForm(record);
    if (record.revision !== revision) throw conflict('The form was saved from another place since you opened it.');
    const time = stamp();
    const changed = change(form, time);
    let vid: string | undefined;
    if (changed.version) {
      vid = versionId(id, changed.version.version);
      const made = await store.create('versions', { id: vid, formId: id, doc: changed.version });
      // A version left behind by a publish that did not finish is taken over.
      if (!made.created && (form.publishedVersion ?? 0) >= changed.version.version) throw conflict('This version exists already.');
      if (!made.created) await store.replace('versions', vid, made.record.revision, changed.version);
      if (made.created) vid = `new:${vid}`;
    }
    const done = await store.replace('forms', id, revision, withRevision(changed.form, revision + 1, time));
    if (!done.ok) {
      if (vid?.startsWith('new:')) await store.delete('versions', vid.slice(4));
      throw conflict('The form was saved from another place since you opened it.');
    }
    const stored = readForm(done.record);
    if (changed.version) await keepHistory(stored, 'publish', { version: changed.version.version, before: form });
    return stored;
  }

  return {
    mode: 'device',

    listForms: (cursor, limit = 25) =>
      guard(async (): Promise<Page<FormSummary>> => {
        const page = await store.list('forms', cursor === undefined ? { limit } : { limit, cursor });
        const items: FormSummary[] = [];
        for (const record of page.items) items.push(summary(record, await countAnswers(store, record.id)));
        return { items, nextCursor: page.nextCursor ?? null };
      }),

    createForm: (form, origin) =>
      guard(async () => {
        const sent = checkedForm(form);
        const where = await originOf(origin);
        const time = stamp();
        const doc = withRevision({ ...sent, status: 'draft' }, 1, time);
        delete doc['publishedVersion'];
        doc['createdAt'] = time;
        const made = await store.create('forms', { id: sent.id, doc });
        const stored = readForm(made.record);
        if (!made.created && stable(clientContent(stored)) !== stable(clientContent(sent))) throw conflict('A form with this id exists with other content.');
        if (made.created) await keepHistory(stored, where.kind, where.summary ? { summary: where.summary } : {});
        return stored;
      }),

    getForm: (id) => guard(async () => readForm(await require_(store, id))),

    getVersion: (formId, version) =>
      guard(async () => {
        await require_(store, formId);
        const record = await store.get('versions', versionId(formId, version));
        if (!record) throw new BackendError('E_NOT_FOUND', 'There is no such version.');
        return record.doc as Version;
      }),

    saveForm: (form, revision) =>
      guard(async () => {
        const sent = checkedForm(form);
        const record = await require_(store, sent.id);
        const stored = readForm(record);
        const next: Form = { ...sent, status: stored.status };
        if (stored.publishedVersion !== undefined) next.publishedVersion = stored.publishedVersion;
        else delete next.publishedVersion;
        // The names belong to the store (D-21). The sent form is checked against the stored ones, no version is read.
        if (stored.frozenNames !== undefined) next.frozenNames = stored.frozenNames;
        else delete next.frozenNames;
        const checked = parseForm(next);
        if (!checked.ok) throw fromCore(checked.code, checked.problems);
        const done = await store.replace('forms', sent.id, revision, withRevision(next, revision + 1, stamp()));
        if (!done.ok) throw done.reason === 'conflict' ? conflict('The form was saved from another place since you opened it.') : new BackendError('E_NOT_FOUND', 'There is no such form.');
        const saved = readForm(done.record);
        await keepHistory(saved, 'edit', { before: stored });
        return saved;
      }),

    deleteForm: (id) =>
      guard(async () => {
        requireId(id, 'form');
        const record = await store.get('forms', id);
        if (record) await store.delete('forms', id);
        // A repeated delete, after a stop halfway, removes what is left. It is not found only when nothing was left.
        const removed = (await removeAllOf(store, 'answers', id)) + (await removeAllOf(store, 'versions', id)) + (await removeAllOf(store, 'history', id));
        if (!record && removed === 0) throw new BackendError('E_NOT_FOUND', 'There is no such form.');
      }),

    publishForm: (id, revision) =>
      guard(() =>
        changeStatus(id, revision, (form, time) => {
          const published = publishForm(form, time);
          if (!published.ok) throw fromCore(published.code, published.problems);
          return { form: published.value.form, version: published.value.version };
        }),
      ),

    closeForm: (id, revision) =>
      guard(() =>
        changeStatus(id, revision, (form) => {
          const closed = closeForm(form);
          if (!closed.ok) throw fromCore(closed.code, closed.problems);
          return { form: closed.value };
        }),
      ),

    listHistory: (formId, cursor, limit = 25) =>
      guard(async (): Promise<Page<HistorySummary>> => {
        await require_(store, formId);
        const page = await store.list('history', cursor === undefined ? { limit, formId } : { limit, formId, cursor });
        return { items: page.items.map((r) => historySummary(r.doc as HistoryEntry)), nextCursor: page.nextCursor ?? null };
      }),

    getHistoryEntry: (formId, entryId) =>
      guard(async (): Promise<HistoryEntry> => {
        await require_(store, formId);
        const entry = await requireEntry(formId, entryId);
        return { ...historySummary(entry), form: snapshotOf(entry) };
      }),

    restoreHistoryEntry: (formId, entryId, revision) =>
      guard(async (): Promise<Form> => {
        const record = await require_(store, formId);
        const current = readForm(record);
        const entry = await requireEntry(formId, entryId);
        if (record.revision !== revision) throw conflict('The form was saved from another place since you opened it.');
        // The content is the snapshot's. What belongs to the store stays the form's own (F-RST-02).
        const next = restoreForm(current, snapshotOf(entry)).form;
        const checked = parseForm(next);
        if (!checked.ok) throw fromCore(checked.code, checked.problems);
        const done = await store.replace('forms', formId, revision, withRevision(next, revision + 1, stamp()));
        if (!done.ok) throw done.reason === 'conflict' ? conflict('The form was saved from another place since you opened it.') : new BackendError('E_NOT_FOUND', 'There is no such form.');
        const stored = readForm(done.record);
        await keepHistory(stored, 'restore', { restoredFrom: entryId, before: current });
        return stored;
      }),

    getPublicForm: (id) =>
      guard(async (): Promise<PublicForm> => {
        const { form, version } = await publishedVersion(id);
        // Why a form is closed is told, how many answers it holds is not (F-CLS-03).
        const gate = answerGate(form, { now: stamp(), storedCount: await storedCount(id, form) });
        const reason = gate.open || gate.reason === 'draft' ? undefined : gate.reason;
        const reply: PublicForm = { formId: id, version: version.version, status: reason ? 'closed' : 'published', form: version.form, answerSchema: version.answerSchema };
        if (reason) reply.closedReason = reason;
        // The date is told while the form is open, and after it has passed, so the page can say when the form closed.
        if ((reason === undefined || reason === 'date') && form.closesAt !== undefined) reply.closesAt = form.closesAt;
        return reply;
      }),

    sendAnswer: (formId, input: AnswerInput) =>
      guard(async (): Promise<AnswerRecord> => {
        requireId(formId, 'form');
        if (!ID_PATTERN.test(input.id)) throw new BackendError('E_VALIDATION', 'The answer id is not valid.');
        const form = readForm(await require_(store, formId));
        // A stored answer with this id and the same content is returned even when the form has closed since.
        const existing = await store.get('answers', input.id);
        if (existing?.formId === formId && (existing.doc as AnswerRecord).version === input.version) {
          const version = await store.get('versions', versionId(formId, input.version));
          const replay = version ? validateAnswer(version.doc as Version, input.values, { hidden: 'refuse' }) : undefined;
          if (replay?.ok && stable((existing.doc as AnswerRecord).values) === stable(replay.value)) return existing.doc as AnswerRecord;
        }
        const gate = answerGate(form, { now: stamp(), storedCount: await storedCount(formId, form) });
        if (!gate.open) throw new BackendError(gate.code, GATE_TEXT[gate.reason]);
        if (form.publishedVersion === undefined) throw new BackendError('E_FORM_NOT_PUBLISHED', 'This form is not published yet.');
        const stored = input.version > form.publishedVersion ? undefined : await store.get('versions', versionId(formId, input.version));
        if (!stored) throw new BackendError('E_NOT_FOUND', 'There is no such version.');
        const checked = validateAnswer(stored.doc as Version, input.values, { hidden: 'refuse' });
        if (!checked.ok) throw fromCore(checked.code, checked.problems);
        const doc: AnswerRecord = { id: input.id, formId, version: input.version, submittedAt: stamp(), values: checked.value };
        const made = await store.create('answers', { id: input.id, formId, doc });
        if (made.created) {
          // The form may have been deleted since the first check. Then the answer must not stay.
          if (!(await store.get('forms', formId))) {
            await store.delete('answers', input.id);
            throw new BackendError('E_NOT_FOUND', 'There is no such form.');
          }
          // Two answers can meet at the last place. The one that was stored later gives its place up.
          if (form.maxAnswers !== undefined && (await answerPlace(store, formId, input.id, form.maxAnswers)) >= form.maxAnswers) {
            await store.delete('answers', input.id);
            throw new BackendError('E_LIMIT', GATE_TEXT.limit);
          }
          return doc;
        }
        const old = made.record.doc as AnswerRecord;
        if (made.record.formId !== formId || old.version !== input.version || stable(old.values) !== stable(checked.value)) {
          throw conflict('An answer with this id exists with other content.');
        }
        return old;
      }),

    listAnswers: (formId, cursor, limit = 25) =>
      guard(async (): Promise<Page<AnswerRecord>> => {
        requireId(formId, 'form');
        await require_(store, formId);
        const page = await store.list('answers', cursor === undefined ? { limit, formId } : { limit, formId, cursor });
        const forms = new Map<number, Form | undefined>();
        const items: AnswerRecord[] = [];
        for (const record of page.items) {
          const answer = record.doc as AnswerRecord;
          if (!forms.has(answer.version)) {
            const version = await store.get('versions', versionId(formId, answer.version));
            forms.set(answer.version, version ? (version.doc as Version).form : undefined);
          }
          const form = forms.get(answer.version);
          items.push(form ? { ...answer, labels: answerLabels(form, answer.values) } : answer);
        }
        return { items, nextCursor: page.nextCursor ?? null };
      }),

    deleteAnswer: (formId, answerId) =>
      guard(async () => {
        requireId(formId, 'form');
        requireId(answerId, 'answer');
        const record = await store.get('answers', answerId);
        if (record?.formId !== formId) throw new BackendError('E_NOT_FOUND', 'There is no such answer.');
        await store.delete('answers', answerId);
      }),
  };
}
