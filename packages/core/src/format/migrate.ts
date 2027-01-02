import { CoreError, fail, failWith, ok, type Result } from '../errors.js';
import { deriveDataName, deriveOptionValue } from '../dataName.js';
import type { Form } from './types.js';

export const FORMAT_VERSION = 4;

type Doc = Record<string, unknown>;

/** `steps[n]` turns a document of format n into format n + 1. It may throw a CoreError. */
export type MigrationSteps = Record<number, (doc: Doc) => Doc>;

const V0_TYPES: Record<string, string> = { text: 'shortText', textarea: 'longText', email: 'email', choice: 'radio', multi: 'checkboxes' };

function isRecord(value: unknown): value is Doc {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Format 0 was a flat list of questions with plain text options. Unknown fields travel along. */
function v0ToV1(doc: Doc): Doc {
  const { questions, ...rest } = doc;
  if (typeof rest['id'] !== 'string') throw new CoreError('E_VALIDATION', [{ path: 'id', rule: 'type', message: 'The form has no id.' }]);
  const list = questions === undefined ? [] : questions;
  if (!Array.isArray(list)) throw new CoreError('E_VALIDATION', [{ path: 'questions', rule: 'type', message: 'The questions must be a list.' }]);
  const root = `root-${rest['id']}`.slice(0, 64);
  const items: Doc = {};
  const children: string[] = [];
  const names = new Set<string>();
  for (const entry of list as unknown[]) {
    if (!isRecord(entry) || typeof entry['id'] !== 'string') {
      throw new CoreError('E_VALIDATION', [{ path: 'questions', rule: 'type', message: 'Each question must be an object with an id.' }]);
    }
    const { options, type, ...more } = entry;
    const id = entry['id'];
    const label = typeof entry['label'] === 'string' ? entry['label'] : '';
    const dataName = deriveDataName(label, names);
    names.add(dataName);
    const question: Doc = { ...more, id, kind: 'question', type: V0_TYPES[String(type)] ?? 'shortText', label, required: entry['required'] === true, dataName };
    if (Array.isArray(options)) {
      const values = new Set<string>();
      question['options'] = (options as unknown[]).map((o, i) => {
        const value = deriveOptionValue(String(o), values);
        values.add(value);
        return { id: `option-${i + 1}-${id}`.slice(0, 64), label: String(o), value };
      });
    }
    items[id] = question;
    children.push(id);
  }
  items[root] = { id: root, kind: 'container', children };
  return {
    status: 'draft',
    revision: 1,
    title: 'Untitled form',
    ...rest,
    formatVersion: 1,
    root,
    items,
  };
}

/** Every addition of format 2 is optional (sections, closing date, limits), so a form of format 1 is valid as it is. */
function v1ToV2(doc: Doc): Doc {
  return { ...doc, formatVersion: 2 };
}

/** Every addition of format 3 is optional (the simple inputs and their settings), so a form of format 2 is valid as it is (D-45). */
function v2ToV3(doc: Doc): Doc {
  return { ...doc, formatVersion: 3 };
}

/**
 * Format 4 changes the number only (D-80). A missing layout means one long page with load all, a missing level means a Section,
 * and a missing half star setting means whole stars, so a form of format 3 is valid as it is.
 */
function v3ToV4(doc: Doc): Doc {
  return { ...doc, formatVersion: 4 };
}

export const MIGRATION_STEPS: MigrationSteps = { 0: v0ToV1, 1: v1ToV2, 2: v2ToV3, 3: v3ToV4 };

/**
 * Brings a stored or received form to the current format, one step at a time.
 * A newer format is refused with E_FORMAT_TOO_NEW and is never cut (D-03, F-STO-04).
 * The input is not changed. The result still has to pass checkForm before it is stored.
 */
export function migrateForm(json: unknown, steps: MigrationSteps = MIGRATION_STEPS, current: number = FORMAT_VERSION): Result<Form> {
  if (!isRecord(json)) return fail('E_VALIDATION', '', 'type', 'The form must be an object.');
  const declared = json['formatVersion'];
  const from = declared === undefined ? 0 : declared;
  if (typeof from !== 'number' || !Number.isInteger(from) || from < 0) {
    return fail('E_VALIDATION', 'formatVersion', 'type', 'The format version must be a whole number, 0 or more.');
  }
  if (from > current) {
    return fail('E_FORMAT_TOO_NEW', 'formatVersion', 'max', `This form has format ${from}. This program knows formats up to ${current}.`);
  }
  let doc: Doc = json;
  try {
    for (let v = from; v < current; v++) {
      const step = Object.hasOwn(steps, v) ? steps[v] : undefined;
      if (!step) return fail('E_VALIDATION', 'formatVersion', 'step', `There is no step from format ${v} to ${v + 1}.`);
      doc = step(doc);
    }
  } catch (error) {
    if (error instanceof CoreError) return failWith(error.code, error.problems);
    throw error;
  }
  return ok(doc as unknown as Form);
}
