import { MongoClient, type Collection as MongoCollection, type Db, type Filter } from 'mongodb';
import { assertCleanText, type Collection, type CreateInput, type ListOptions, type Page, type ReplaceResult, type Store, type StoredRecord } from '@portable-forms/core';
import { StepError, type Backend } from '../backend.js';
import { loadSteps } from '../migrations.js';
import { checkCollection, checkId, checkList } from './paging.js';

const NAMES: Record<Collection, string> = { forms: 'pf_forms', versions: 'pf_versions', answers: 'pf_answers', history: 'pf_history' };

interface Stored {
  _id: string;
  formId?: string;
  revision: number;
  /** Creation order. Grows in every process, and the id breaks a tie between two processes. */
  seq: number;
  createdAt: Date;
  doc: unknown;
}

interface StepDoc {
  _id: number;
  appliedAt: Date;
}

function toRecord(stored: Stored): StoredRecord {
  const record: StoredRecord = { id: stored._id, revision: stored.revision, doc: stored.doc, createdAt: stored.createdAt.toISOString() };
  if (stored.formId !== undefined) record.formId = stored.formId;
  return record;
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Filters are built from ids that were checked to be strings, never from a request object. */
export function createMongoStore(db: Db): Store {
  const collection = (name: Collection): MongoCollection<Stored> => db.collection<Stored>(NAMES[checkCollection(name)]);
  let last = 0;
  const nextSeq = (): number => (last = Math.max(last + 1, Date.now() * 1000));

  return {
    get: async (name, id) => {
      const found = await collection(name).findOne({ _id: checkId(id) });
      return found ? toRecord(found) : undefined;
    },

    create: async (name, input: CreateInput) => {
      const id = checkId(input.id);
      assertCleanText(input.doc);
      if (input.formId !== undefined) checkId(input.formId);
      const col = collection(name);
      const fields: Omit<Stored, '_id'> = { revision: 1, seq: nextSeq(), createdAt: new Date(), doc: clone(input.doc) };
      if (input.formId !== undefined) fields.formId = input.formId;
      let created = false;
      try {
        created = (await col.updateOne({ _id: id }, { $setOnInsert: fields }, { upsert: true })).upsertedCount === 1;
      } catch (error) {
        // Two upserts of one id can meet. The loser gets a duplicate key error, and the record is there.
        if ((error as { code?: number }).code !== 11000) throw error;
      }
      const record = await col.findOne({ _id: id });
      if (!record) throw new Error('The record vanished between two statements.');
      return { created, record: toRecord(record) };
    },

    replace: async (name, id, expectedRevision, doc): Promise<ReplaceResult> => {
      checkId(id);
      assertCleanText(doc);
      const col = collection(name);
      const updated = await col.findOneAndUpdate({ _id: id, revision: expectedRevision }, { $set: { doc: clone(doc) }, $inc: { revision: 1 } }, { returnDocument: 'after' });
      if (updated) return { ok: true, record: toRecord(updated) };
      return { ok: false, reason: (await col.findOne({ _id: id }, { projection: { _id: 1 } })) ? 'conflict' : 'not-found' };
    },

    delete: async (name, id) => (await collection(name).deleteOne({ _id: checkId(id) })).deletedCount > 0,

    list: async (name, options: ListOptions): Promise<Page> => {
      const { limit, seq, id } = checkList(options);
      const parts: Filter<Stored>[] = [];
      if (options.formId !== undefined) parts.push({ formId: checkId(options.formId) });
      if (seq !== undefined && id !== undefined) parts.push({ $or: [{ seq: { $lt: seq } }, { seq, _id: { $lt: id } }] });
      const found = await collection(name)
        .find(parts.length > 0 ? { $and: parts } : {})
        .sort({ seq: -1, _id: -1 })
        .limit(limit + 1)
        .toArray();
      const items = found.slice(0, limit);
      const tail = items[items.length - 1];
      const page: Page = { items: items.map(toRecord) };
      if (found.length > limit && tail) page.nextCursor = `${tail.seq}:${tail._id}`;
      return page;
    },
  };
}

interface IndexSpec {
  collection: string;
  name: string;
  key: Record<string, 1 | -1>;
}

export function createMongoBackend(url: string): Backend {
  const client = new MongoClient(url);
  const db = (): Db => client.db();
  const steps = (): MongoCollection<StepDoc> => db().collection<StepDoc>('pf_steps');
  const currentStep = async (): Promise<number> => (await steps().find().sort({ _id: -1 }).limit(1).next())?._id ?? 0;
  return {
    store: createMongoStore(client.db()),
    step: currentStep,
    migrate: async () => {
      const known = loadSteps('mongo');
      const current = await currentStep();
      if (current > known.length) throw new StepError(`The database is on step ${current}, which is newer than step ${known.length} that this program knows.`);
      const ran: number[] = [];
      for (const step of known.filter((s) => s.step > current)) {
        const { indexes } = JSON.parse(step.text) as { indexes: IndexSpec[] };
        for (const index of indexes) await db().collection(index.collection).createIndex(index.key, { name: index.name });
        try {
          await steps().insertOne({ _id: step.step, appliedAt: new Date() });
          ran.push(step.step);
        } catch (error) {
          // Another instance recorded this step first. The indexes are the same, so nothing is lost.
          if ((error as { code?: number }).code !== 11000) throw error;
        }
      }
      return ran;
    },
    close: () => client.close(),
  };
}
