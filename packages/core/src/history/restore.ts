import { deriveDataName, deriveOptionValue } from '../dataName.js';
import { FORMAT_VERSION } from '../format/migrate.js';
import type { Form, Option, Question } from '../format/types.js';

export interface RenamedQuestion {
  questionId: string;
  from: string;
  to: string;
}

function frozenOf(form: Form, id: string): { dataName: string; options?: Record<string, string> } | undefined {
  return Object.hasOwn(form.frozenNames ?? {}, id) ? form.frozenNames?.[id] : undefined;
}

/** Frozen values are kept. Another value that would repeat a frozen one of the question gets a free value. */
function restoreOptions(options: Option[], frozen: Record<string, string> | undefined): Option[] {
  const taken = new Set(Object.values(frozen ?? {}));
  return options.map((o) => {
    const kept = frozen !== undefined && Object.hasOwn(frozen, o.id) ? frozen[o.id] : undefined;
    if (kept !== undefined) return { ...o, value: kept };
    const value = taken.has(o.value) ? deriveOptionValue(o.label, taken) : o.value;
    taken.add(value);
    return { ...o, value };
  });
}

function restoreQuestion(q: Question, name: string, frozen: Record<string, string> | undefined): Question {
  const next: Question = { ...q, dataName: name };
  if (q.options) next.options = restoreOptions(q.options, frozen);
  return next;
}

/**
 * The form after restoring `snapshot` into `current` (F-RST-01, F-RST-02). The content is the snapshot's.
 * The id, status, published version, frozen names, stamps and revision stay those of `current`.
 * A question with a frozen name gets it back, and a name frozen for another question is not taken.
 */
export function restoreForm(current: Form, snapshot: Form): { form: Form; renamed: RenamedQuestion[] } {
  const form = JSON.parse(JSON.stringify(snapshot)) as Form;
  for (const key of ['publishedVersion', 'frozenNames', 'createdAt', 'updatedAt'] as const) delete form[key];
  Object.assign(form, { formatVersion: FORMAT_VERSION, id: current.id, status: current.status, revision: current.revision });
  for (const key of ['publishedVersion', 'frozenNames', 'createdAt', 'updatedAt'] as const) {
    if (current[key] !== undefined) Object.assign(form, { [key]: current[key] });
  }
  const taken = new Set(Object.values(current.frozenNames ?? {}).map((f) => f.dataName));
  const questions = Object.values(form.items).filter((i): i is Question => i.kind === 'question');
  const renamed: RenamedQuestion[] = [];
  const settle = (q: Question, name: string): void => {
    form.items[q.id] = restoreQuestion(q, name, frozenOf(current, q.id)?.options);
    if (name !== q.dataName) renamed.push({ questionId: q.id, from: q.dataName, to: name });
  };
  for (const q of questions) {
    const frozen = frozenOf(current, q.id);
    if (frozen) settle(q, frozen.dataName);
  }
  for (const q of questions) {
    if (frozenOf(current, q.id)) continue;
    const name = taken.has(q.dataName) ? deriveDataName(q.dataName, taken) : q.dataName;
    taken.add(name);
    settle(q, name);
  }
  return { form, renamed };
}
