import pg from 'pg';
import { assertCleanText, type Collection, type CreateInput, type ListOptions, type Page, type ReplaceResult, type Store, type StoredRecord } from '@portable-forms/core';
import { StepError, type Backend } from '../backend.js';
import { loadSteps } from '../migrations.js';
import { checkCollection, checkId, checkList } from './paging.js';

const TABLES: Record<Collection, string> = { forms: 'pf_forms', versions: 'pf_versions', answers: 'pf_answers', history: 'pf_history' };
const COLUMNS = 'id, form_id, revision, created_seq, created_at, doc';
const LOCK = "hashtext('portable-forms-migrate')";

interface Row {
  id: string;
  form_id: string | null;
  revision: number;
  created_seq: string;
  created_at: Date;
  doc: unknown;
}

function toRecord(row: Row): StoredRecord {
  const record: StoredRecord = { id: row.id, revision: row.revision, doc: row.doc, createdAt: row.created_at.toISOString() };
  if (row.form_id !== null) record.formId = row.form_id;
  return record;
}

/** Every value goes to the database as a parameter. Table names come from the fixed map above, never from a request. */
export function createPostgresStore(pool: pg.Pool): Store {
  const table = (collection: Collection): string => TABLES[checkCollection(collection)];
  const one = async (collection: Collection, id: string): Promise<StoredRecord | undefined> => {
    const r = await pool.query<Row>(`SELECT ${COLUMNS} FROM ${table(collection)} WHERE id = $1`, [id]);
    return r.rows[0] ? toRecord(r.rows[0]) : undefined;
  };

  return {
    get: (collection, id) => one(collection, checkId(id)),

    create: async (collection, input: CreateInput) => {
      const id = checkId(input.id);
      assertCleanText(input.doc);
      if (input.formId !== undefined) checkId(input.formId);
      const inserted = await pool.query<Row>(
        `INSERT INTO ${table(collection)} (id, form_id, revision, doc) VALUES ($1, $2, 1, $3::jsonb) ON CONFLICT (id) DO NOTHING RETURNING ${COLUMNS}`,
        [id, input.formId ?? null, JSON.stringify(input.doc)],
      );
      if (inserted.rows[0]) return { created: true, record: toRecord(inserted.rows[0]) };
      const existing = await one(collection, id);
      if (!existing) throw new Error('The record vanished between two statements.');
      return { created: false, record: existing };
    },

    replace: async (collection, id, expectedRevision, doc): Promise<ReplaceResult> => {
      checkId(id);
      assertCleanText(doc);
      const updated = await pool.query<Row>(
        `UPDATE ${table(collection)} SET doc = $3::jsonb, revision = revision + 1 WHERE id = $1 AND revision = $2 RETURNING ${COLUMNS}`,
        [id, expectedRevision, JSON.stringify(doc)],
      );
      if (updated.rows[0]) return { ok: true, record: toRecord(updated.rows[0]) };
      return { ok: false, reason: (await one(collection, id)) ? 'conflict' : 'not-found' };
    },

    delete: async (collection, id) => {
      const r = await pool.query(`DELETE FROM ${table(collection)} WHERE id = $1`, [checkId(id)]);
      return (r.rowCount ?? 0) > 0;
    },

    list: async (collection, options: ListOptions): Promise<Page> => {
      const { limit, seq } = checkList(options);
      const params: unknown[] = [];
      const where: string[] = [];
      if (options.formId !== undefined) where.push(`form_id = $${params.push(checkId(options.formId))}`);
      if (seq !== undefined) where.push(`created_seq < $${params.push(seq)}`);
      params.push(limit + 1);
      const r = await pool.query<Row>(
        `SELECT ${COLUMNS} FROM ${table(collection)} ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_seq DESC LIMIT $${params.length}`,
        params,
      );
      const rows = r.rows.slice(0, limit);
      const last = rows[rows.length - 1];
      const page: Page = { items: rows.map(toRecord) };
      if (r.rows.length > limit && last) page.nextCursor = `${last.created_seq}:${last.id}`;
      return page;
    },
  };
}

async function currentStep(pool: pg.Pool | pg.PoolClient): Promise<number> {
  try {
    const r = await pool.query<{ step: number }>('SELECT COALESCE(MAX(step), 0) AS step FROM pf_steps');
    return r.rows[0]?.step ?? 0;
  } catch (error) {
    if ((error as { code?: string }).code === '42P01') return 0;
    throw error;
  }
}

export function createPostgresBackend(url: string): Backend {
  const pool = new pg.Pool({ connectionString: url });
  // An idle connection that breaks must not stop the process. The next query opens a new one.
  pool.on('error', () => undefined);
  return {
    store: createPostgresStore(pool),
    step: () => currentStep(pool),
    migrate: async () => {
      const steps = loadSteps('postgres');
      const client = await pool.connect();
      const ran: number[] = [];
      try {
        // One migration at a time, so two instances cannot both run a step.
        await client.query(`SELECT pg_advisory_lock(${LOCK})`);
        await client.query('CREATE TABLE IF NOT EXISTS pf_steps (step integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
        const current = await currentStep(client);
        if (current > steps.length) throw new StepError(`The database is on step ${current}, which is newer than step ${steps.length} that this program knows.`);
        for (const step of steps.filter((s) => s.step > current)) {
          await client.query('BEGIN');
          try {
            await client.query(step.text);
            await client.query('INSERT INTO pf_steps (step) VALUES ($1)', [step.step]);
            await client.query('COMMIT');
          } catch (error) {
            await client.query('ROLLBACK');
            throw error;
          }
          ran.push(step.step);
        }
        return ran;
      } finally {
        await client.query(`SELECT pg_advisory_unlock(${LOCK})`).catch(() => undefined);
        client.release();
      }
    },
    close: () => pool.end(),
  };
}
