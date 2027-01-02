import type { Question } from '../format/types.js';
import { codePoints } from './length.js';
import { countryList, countryName, isCountryCode } from './countries.js';
import type { CheckProblem, InputHandler, JsonSchema } from './types.js';

/** The fixed parts of an address, in the order of the form (D-52). */
export const ADDRESS_PARTS = ['country', 'lines', 'unit', 'building', 'postalCode'] as const;
export type AddressPart = (typeof ADDRESS_PARTS)[number];

/** The fixed most of each part, counted by code points. The designer cannot change them. */
export const ADDRESS_MOST = { sgLines: 200, unit: 20, building: 100, anyLines: 500, postalCode: 20 } as const;
export const ADDRESS_MOST_LINES = 5;
const MOST_NAMES = 10;
const SG_POSTAL = /^[0-9]{6}$/;
const SG_POSTAL_SENTENCE = 'Enter a postal code of 6 digits';

/** The parts of an address of Singapore and of another country. The shape follows the country of the answer (D-52). */
const SG_PARTS: readonly AddressPart[] = ['country', 'lines', 'unit', 'building', 'postalCode'];
const OTHER_PARTS: readonly AddressPart[] = ['country', 'lines', 'postalCode'];

/** The start country of the question: a valid code, Singapore when missing. Any old addressKind is ignored. */
export const addressStartCountry = (q: Pick<Question, 'country'>): string => (q.country !== undefined && isCountryCode(q.country) ? q.country : 'SG');

/** The sentence for a part that a kind does not have, or that no kind has. */
const NO_SUCH_PART = 'This address part does not exist';

type Raw = Record<string, string>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

/**
 * Trims each part, drops the empty ones, joins line breaks to one form. The country of the answer is the one given or the start
 * country. For a country other than Singapore the unit and the building are dropped, and for Singapore the spaces of the postal
 * code are taken out. The start country typed alone is not an answer.
 */
function tidyParts(value: Raw, start: string): Raw | undefined {
  const given = value['country']?.trim();
  const country = given === undefined || given === '' ? start : given;
  const sg = country === 'SG';
  const entries: [string, string][] = [];
  for (const [name, text] of Object.entries(value)) {
    let part = name === 'lines' ? text.replace(/\r\n?/g, '\n').trim() : text.trim();
    if (name === 'postalCode' && sg) part = part.replace(/\s+/g, '');
    if (!sg && (name === 'unit' || name === 'building')) continue;
    // A name that is no part is kept even when empty, so it is refused and not silently dropped.
    if (part !== '' || !(ADDRESS_PARTS as readonly string[]).includes(name)) entries.push([name, part]);
  }
  const only = entries.length === 1 ? entries[0] : undefined;
  if (entries.length === 0 || (only?.[0] === 'country' && only[1] === start)) return undefined;
  if (!entries.some(([name]) => name === 'country')) entries.unshift(['country', start]);
  return Object.fromEntries(entries);
}

const tooLong = (most: number): string => `Use at most ${most} characters here`;

function sgProblems(value: Raw, add: (part: string, message: string) => void): void {
  const lines = value['lines'];
  if (lines === undefined) add('lines', 'Please fill in this field');
  else if (codePoints(lines) > ADDRESS_MOST.sgLines) add('lines', tooLong(ADDRESS_MOST.sgLines));
  const unit = value['unit'];
  if (unit !== undefined && codePoints(unit) > ADDRESS_MOST.unit) add('unit', tooLong(ADDRESS_MOST.unit));
  const building = value['building'];
  if (building !== undefined && codePoints(building) > ADDRESS_MOST.building) add('building', tooLong(ADDRESS_MOST.building));
  const postal = value['postalCode'];
  if (postal === undefined) add('postalCode', 'Please fill in this field');
  else if (!SG_POSTAL.test(postal)) add('postalCode', SG_POSTAL_SENTENCE);
}

function anyProblems(value: Raw, add: (part: string, message: string) => void): void {
  const country = value['country'];
  if (country !== undefined && !isCountryCode(country)) add('country', 'Pick a country from the list');
  const lines = value['lines'];
  if (lines === undefined) add('lines', 'Please fill in this field');
  else if (codePoints(lines) > ADDRESS_MOST.anyLines) add('lines', tooLong(ADDRESS_MOST.anyLines));
  else if (lines.split('\n').length > ADDRESS_MOST_LINES) add('lines', `Use at most ${ADDRESS_MOST_LINES} lines in total`);
  const postal = value['postalCode'];
  if (postal !== undefined && codePoints(postal) > ADDRESS_MOST.postalCode) add('postalCode', tooLong(ADDRESS_MOST.postalCode));
}

function partProblems(value: Raw, start: string): { part: string; message: string }[] {
  const out: { part: string; message: string }[] = [];
  const add = (part: string, message: string): void => void out.push({ part, message });
  const sg = (value['country'] ?? start) === 'SG';
  if (sg) sgProblems(value, add);
  else anyProblems(value, add);
  const known = (sg ? SG_PARTS : OTHER_PARTS) as readonly string[];
  for (const name of Object.keys(value)) if (!known.includes(name)) add(name, NO_SUCH_PART);
  const order = (part: string): number => {
    const i = (ADDRESS_PARTS as readonly string[]).indexOf(part);
    return i === -1 ? ADDRESS_PARTS.length : i;
  };
  return out.sort((a, b) => order(a.part) - order(b.part));
}

/**
 * Every broken part of what a person typed, each with its own sentence, for the page to show under the field of the part.
 * Empty parts count as missing. The answer check on the server gives the same problems (the rule is the part). A page that is
 * not required calls this only when some part is filled. The start country alone is no answer and has no problem.
 */
export function addressProblems(value: Raw, question: Pick<Question, 'country'>): { part: string; message: string }[] {
  const start = addressStartCountry(question);
  const tidy = tidyParts(value, start);
  if (tidy === undefined && value['country']?.trim() === start) return [];
  return partProblems(tidy ?? {}, start);
}

const text = (maxLength: number, extra: JsonSchema = {}): JsonSchema => ({ type: 'string', minLength: 1, maxLength, ...extra });

const SCHEMA: JsonSchema = {
  oneOf: [
    {
      type: 'object',
      additionalProperties: false,
      required: ['country', 'lines', 'postalCode'],
      properties: {
        country: { type: 'string', enum: ['SG'] },
        lines: text(ADDRESS_MOST.sgLines),
        unit: text(ADDRESS_MOST.unit),
        building: text(ADDRESS_MOST.building),
        postalCode: { type: 'string', pattern: SG_POSTAL.source },
      },
    },
    {
      type: 'object',
      additionalProperties: false,
      required: ['country', 'lines'],
      properties: {
        country: { type: 'string', enum: countryList().map((c) => c.code).filter((code) => code !== 'SG') },
        lines: text(ADDRESS_MOST.anyLines, { pattern: `^(?:[^\\n]*\\n){0,${ADDRESS_MOST_LINES - 1}}[^\\n]*$` }),
        postalCode: text(ADDRESS_MOST.postalCode),
      },
    },
  ],
};

/**
 * An address: one object of fixed parts (D-52). The country of the answer says which parts it has. Empty parts are left out.
 * A name outside the parts is kept by `normalise` and refused by the rules, so a client hears which name is wrong.
 */
export const address: InputHandler = {
  type: 'address',
  hasOptions: false,
  isList: false,
  isShape: (value) => isPlainObject(value) && Object.keys(value).length <= MOST_NAMES && Object.values(value).every((v) => typeof v === 'string'),
  normalise: (value, q) => tidyParts(value as Raw, addressStartCountry(q)),
  schema: () => SCHEMA,
  oneOfSchema: () => undefined,
  check: (value, q) => {
    const problems = partProblems(value as Raw, addressStartCountry(q));
    const out: CheckProblem[] = problems.map((p) => ({ rule: p.part, message: p.message }));
    return out.length === 0 ? undefined : out;
  },
  render: (value) => {
    const v = value as Raw;
    const lines = [v['lines'], v['unit'], v['building'], v['postalCode'], v['country'] === undefined ? undefined : countryName(v['country'])];
    return lines.filter((l): l is string => l !== undefined).join('\n');
  },
};
