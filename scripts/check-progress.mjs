#!/usr/bin/env node
// Checks PROGRESS.md against the format in the framework (documents.md). Project-independent: copy it unchanged.
// Format 3.0.0. Usage: node scripts/check-progress.mjs [file]
import { existsSync, readFileSync } from 'node:fs';

const MAX_LINES = 25;
const MAX_LENGTH = 300;
const MAX_FINDINGS = 10;
const FIELDS = ['Updated', 'Done', 'Now', 'Branch', 'Next', 'Verified', 'Not run', 'Blocked by'];
const HEAD = ['# PROGRESS.md', '', '| Field | Value |', '|---|---|'];
const FINDING = /^- (?:Critical|Required|Optional|Nit): \S/;

const file = process.argv[2] ?? 'PROGRESS.md';
if (!existsSync(file)) {
  console.error(`Progress check failed: ${file} is missing.`);
  process.exit(1);
}
const lines = readFileSync(file, 'utf8').replace(/\n+$/, '').split('\n');
const problems = [];

if (lines.length > MAX_LINES) problems.push(`${lines.length} lines, at most ${MAX_LINES} are allowed`);
lines.forEach((line, index) => {
  if (line.length > MAX_LENGTH) problems.push(`line ${index + 1} has ${line.length} characters, at most ${MAX_LENGTH} are allowed`);
});
HEAD.forEach((text, index) => {
  if (lines[index] !== text) problems.push(`line ${index + 1} must be "${text}"`);
});

const values = {};
FIELDS.forEach((field, index) => {
  const line = lines[HEAD.length + index] ?? '';
  const row = /^\| ([^|]+) \| ([^|]*) \|$/.exec(line);
  if (!row || row[1] !== field) problems.push(`line ${HEAD.length + index + 1} must be the row "${field}"`);
  else if (row[2].trim() === '') problems.push(`"${field}" is empty. Write "none" when there is nothing`);
  else values[field] = row[2].trim();
});
if (values.Updated && !/^\d{4}-\d{2}-\d{2}$/.test(values.Updated)) problems.push('"Updated" must be a date such as 2027-01-31');
if (values.Verified && !/\b[0-9a-f]{7,40}\b/.test(values.Verified)) problems.push('"Verified" must name the commit that was checked');

const rest = lines.slice(HEAD.length + FIELDS.length);
if (rest.length > 0) {
  if (rest[0] !== '' || rest[1] !== '## Open findings' || rest[2] !== '') problems.push('after the table only the section "## Open findings" may follow');
  const findings = rest.slice(3);
  if (findings.length === 0) problems.push('"## Open findings" is empty. Leave the section out');
  if (findings.length > MAX_FINDINGS) problems.push(`${findings.length} open findings, at most ${MAX_FINDINGS} are allowed. The others stay in the review.md of their Part`);
  for (const line of findings) if (!FINDING.test(line)) problems.push(`"${line.slice(0, 40)}" must start with "- Critical: ", "- Required: ", "- Optional: " or "- Nit: "`);
}

if (problems.length > 0) {
  console.error(`Progress check failed (${problems.length} problems):`);
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}
console.log(`Progress OK: ${lines.length} lines.`);
