import type { ErrorCode } from './errors.js';
import { orderedItemIds } from './format/access.js';
import { migrateForm } from './format/migrate.js';
import { checkForm } from './format/validate.js';
import type { Condition, Form, Item, Option } from './format/types.js';
import type { IdFn } from './editor/commands.js';
import { findUncleanText } from './text.js';

export const MAX_IMPORT_BYTES = 262144;
const MAX_DEPTH = 32;
const MAX_PROBLEMS = 50;

type Doc = Record<string, unknown>;

function pick<T extends object>(source: T, keys: readonly string[]): Doc {
  const out: Doc = {};
  for (const key of keys) {
    const value = (source as Doc)[key];
    if (value !== undefined) out[key] = value;
  }
  return out;
}

function optionOut(o: Option): Doc {
  return pick(o, ['id', 'label', 'value']);
}

function conditionOut(c: Condition): Doc {
  return pick(c, ['questionId', 'op', 'values']);
}

function itemOut(item: Item): Doc {
  if (item.kind === 'info') return pick(item, ['id', 'kind', 'text']);
  if (item.kind === 'container') {
    const out = pick(item, ['id', 'kind', 'level', 'title', 'declaration']);
    if (item.condition) out['condition'] = conditionOut(item.condition);
    return { ...out, children: item.children };
  }
  const out = pick(item, ['id', 'kind', 'type', 'label', 'help', 'required', 'dataName']);
  if (item.options) out['options'] = item.options.map(optionOut);
  if (item.condition) out['condition'] = conditionOut(item.condition);
  return { ...out, ...pick(item, ['minChoices', 'maxChoices', 'minLength', 'maxLength', 'unit', 'min', 'max', 'decimals', 'stars', 'step', 'earliest', 'latest', 'country', 'purpose', 'halfStars']) };
}

/**
 * The form as a file (D-29): stable JSON text, 2 spaces, a newline at the end, keys in a fixed order.
 * What belongs to the server (id, revision, status, published version, frozen names, stamps) is left out.
 */
export function exportForm(form: Form): string {
  const items: Record<string, Doc> = {};
  for (const id of [form.root, ...orderedItemIds(form)]) {
    const item = Object.hasOwn(form.items, id) ? form.items[id] : undefined;
    if (item) items[id] = itemOut(item);
  }
  const doc = { formatVersion: form.formatVersion, ...pick(form, ['title', 'description', 'closesAt', 'maxAnswers', 'layout', 'review', 'closing', 'root']), items };
  return `${JSON.stringify(doc, null, 2)}\n`;
}

export interface ImportProblem {
  path: string;
  reason: string;
}

export type ImportResult = { ok: true; form: Form } | { ok: false; code: ErrorCode; problems: ImportProblem[] };

export interface ImportOptions {
  /** Makes the id of the new form. */
  ids: IdFn;
  /** Largest file in bytes, measured before the text is parsed. Default 262144. */
  maxBytes?: number;
}

function refuse(code: ErrorCode, path: string, reason: string): ImportResult {
  return { ok: false, code, problems: [{ path, reason }] };
}

/** Bytes of the text in UTF-8, counted without making a copy. */
function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

function sizeWords(bytes: number): string {
  return bytes >= 1024 ? `${Math.floor(bytes / 1024)} KiB` : `${bytes} bytes`;
}

/** Every place of a key named __proto__, and a value nested too deeply. The path is made of names in the file. */
function findForbidden(value: unknown, path: string, depth: number, out: ImportProblem[]): void {
  if (typeof value !== 'object' || value === null || out.length >= MAX_PROBLEMS) return;
  if (depth > MAX_DEPTH) {
    out.push({ path, reason: 'The file is nested too deeply.' });
    return;
  }
  const entries: [string, unknown][] = Array.isArray(value) ? value.map((v, i) => [`[${i}]`, v]) : Object.entries(value);
  for (const [key, inner] of entries) {
    const here = path === '' ? key : key.startsWith('[') ? `${path}${key}` : `${path}.${key}`;
    if (key === '__proto__') out.push({ path: here, reason: 'This name is not allowed.' });
    findForbidden(inner, here, depth + 1, out);
  }
}

const FORM_KEYS = ['formatVersion', 'title', 'description', 'closesAt', 'maxAnswers', 'layout', 'review', 'closing', 'root', 'items'] as const;

/** Reads the text of a file into a new draft form, or says where and why it cannot (F-IMP-02). Nothing is stored here. */
export function parseImport(text: string, options: ImportOptions): ImportResult {
  const maxBytes = options.maxBytes ?? MAX_IMPORT_BYTES;
  if (utf8Length(text) > maxBytes) return refuse('E_LIMIT', '', `The file is larger than ${sizeWords(maxBytes)}.`);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return refuse('E_VALIDATION', '', 'The file is not valid JSON.');
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return refuse('E_VALIDATION', '', 'The file must hold one form.');
  const forbidden: ImportProblem[] = [];
  findForbidden(json, '', 0, forbidden);
  if (forbidden.length > 0) return { ok: false, code: 'E_VALIDATION', problems: forbidden };
  const unclean = findUncleanText(json);
  if (unclean !== undefined) return refuse('E_BAD_REQUEST', unclean, 'The text holds characters that cannot be stored.');
  return toDraft(json as Doc, options.ids);
}

function toDraft(json: Doc, ids: IdFn): ImportResult {
  const migrated = migrateForm(json);
  if (!migrated.ok) {
    if (migrated.code === 'E_FORMAT_TOO_NEW') return refuse(migrated.code, 'formatVersion', 'This file was made by a newer version of Portable Forms.');
    return { ok: false, code: migrated.code, problems: migrated.problems.map((p) => ({ path: p.path, reason: p.message })) };
  }
  const form = { ...pick(migrated.value, FORM_KEYS), id: ids(), status: 'draft', revision: 1 };
  const checked = checkForm(form);
  if (checked.ok) return { ok: true, form: checked.value };
  return { ok: false, code: checked.code, problems: checked.problems.map((p) => ({ path: p.path, reason: p.message })) };
}
