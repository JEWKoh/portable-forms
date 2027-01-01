import type { ErrorCode } from './errors.js';
import type { Form } from './format/types.js';
import type { Store } from './store/types.js';

export type GateResult = { open: true } | { open: false; code: Extract<ErrorCode, 'E_FORM_CLOSED' | 'E_LIMIT' | 'E_FORM_NOT_PUBLISHED'>; reason: 'closed' | 'date' | 'draft' | 'limit' };

export interface GateContext {
  /** ISO time text. The core reads no clock. */
  now: string;
  /** Answers stored for the form. Counting up to `maxAnswers` is enough. */
  storedCount: number;
  /** An answer with this id and the same content is stored already. It is returned as it is, so the gate stays open (F-CLS-01 R3). */
  replay?: boolean;
}

/**
 * Whether an answer may be stored (D-32), in one place for the server and the device.
 * The order: a replay, closed by the designer, the closing date, not published, the response limit.
 */
export function answerGate(form: Pick<Form, 'status' | 'closesAt' | 'maxAnswers'>, context: GateContext): GateResult {
  if (context.replay === true) return { open: true };
  if (form.status === 'closed') return { open: false, code: 'E_FORM_CLOSED', reason: 'closed' };
  if (form.closesAt !== undefined && Date.parse(form.closesAt) <= Date.parse(context.now)) return { open: false, code: 'E_FORM_CLOSED', reason: 'date' };
  if (form.status !== 'published') return { open: false, code: 'E_FORM_NOT_PUBLISHED', reason: 'draft' };
  if (form.maxAnswers !== undefined && context.storedCount >= form.maxAnswers) return { open: false, code: 'E_LIMIT', reason: 'limit' };
  return { open: true };
}

const PAGE = 1000;

/** The number of stored answers of a form, counted in pages of 1000. Stops once `stopAt` is reached. */
export async function countAnswers(store: Store, formId: string, stopAt: number): Promise<number> {
  let count = 0;
  let cursor: string | undefined;
  do {
    const page = await store.list('answers', cursor === undefined ? { limit: PAGE, formId } : { limit: PAGE, formId, cursor });
    count += page.items.length;
    cursor = page.nextCursor;
  } while (cursor !== undefined && count < stopAt);
  return count;
}

/**
 * How many answers of the form were stored before this one, counted as far as `stopAt`. An answer that is not there has none.
 * Two answers for the last place get different numbers, so the later one can give its place up whatever the order of the checks.
 */
export async function answerPlace(store: Store, formId: string, answerId: string, stopAt: number): Promise<number> {
  let older = 0;
  let found = false;
  let cursor: string | undefined;
  do {
    const page = await store.list('answers', cursor === undefined ? { limit: PAGE, formId } : { limit: PAGE, formId, cursor });
    for (const item of page.items) {
      if (found) older += 1;
      else if (item.id === answerId) found = true;
    }
    cursor = page.nextCursor;
  } while (cursor !== undefined && older < stopAt);
  return older;
}
