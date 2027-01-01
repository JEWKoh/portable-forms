import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export type Kind = 'postgres' | 'mongo';

export interface Step {
  step: number;
  name: string;
  /** The text of the step file: SQL for PostgreSQL, JSON for MongoDB. */
  text: string;
}

// From src/ and from dist/ the folder is the same: packages/server/migrations.
const DIR = resolve(import.meta.dirname, '../migrations');

/** The numbered step files of one database, in order. A gap or a repeat in the numbers is an error. */
export function loadSteps(kind: Kind): Step[] {
  const folder = join(DIR, kind);
  const steps: Step[] = [];
  for (const file of readdirSync(folder).sort()) {
    const match = /^(\d{4})-([a-z0-9-]+)\.(sql|json)$/.exec(file);
    if (!match) throw new Error(`Migration file ${file} does not look like 0001-name.sql or 0001-name.json.`);
    steps.push({ step: Number(match[1]), name: match[2] ?? file, text: readFileSync(join(folder, file), 'utf8') });
  }
  steps.forEach((s, i) => {
    if (s.step !== i + 1) throw new Error(`Migration steps of ${kind} must be numbered 1, 2, 3 without a gap (found ${s.step} at place ${i + 1}).`);
  });
  return steps;
}
