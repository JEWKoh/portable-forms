import type { Question } from '../format/types.js';
import { codePoints } from './length.js';
import { countryList, countryName, isCountryCode } from './countries.js';
import type { CheckProblem, InputHandler, JsonSchema } from './types.js';

/** The fixed parts of an address, in the order of the form (D-52). */
export const ADDRESS_PARTS = ['country', 'lines', 'unit', 'building', 'postalCode'] as const;
export type AddressPart = (typeof ADDRESS_PARTS)[number];
export type AddressKind = 'sg' | 'any';

/** The fixed most of each part, counted by code points. The designer cannot change them. */
export const ADDRESS_MOST = { sgLines: 200, unit: 20, building: 100, anyLines: 500, postalCode: 20 } as const;
export const ADDRESS_MOST_LINES = 5;
const MOST_NAMES = 10;
const SG_POSTAL = /^[0-9]{6}$/;
const SG_POSTAL_SENTENCE = 'Enter a postal code of 6 digits, like 238801.';

/** The parts each kind has, and the ones that are not optional. */
const KINDS: Record<AddressKind, { parts: readonly AddressPart[]; required: readonly AddressPart[] }> = {
  sg: { parts: ['country', 'lines', 'unit', 'building', 'postalCode'], required: ['lines', 'postalCode'] },
  any: { parts: ['country', 'lines', 'postalCode'], required: ['country', 'lines'] },
};

export const addressKindOf = (q: Pick<Question, 'addressKind'>): AddressKind => (q.addressKind === 'any' ? 'any' : 'sg');

/** The sentence for a part that a kind does not have, or that no kind has. */
const NO_SUCH_PART = 'This part does not exist.';

type Raw = Record<string, string>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

/** Trims each part, drops the empty ones, joins line breaks to one form, and takes the spaces out of a Singapore postal code. */
function tidyParts(value: Raw, kind: AddressKind): Raw | undefined {
  const entries: [string, string][] = [];
  for (const [name, text] of Object.entries(value)) {
    let part = name === 'lines' ? text.replace(/\r\n?/g, '\n').trim() : text.trim();
    if (name === 'postalCode' && kind === 'sg') part = part.replace(/\s+/g, '');
    // A name that is no part is kept even when empty, so it is refused and not silently dropped.
    if (part !== '' || !(ADDRESS_PARTS as readonly string[]).includes(name)) entries.push([name, part]);
  }
  const only = entries.length === 1 ? entries[0] : undefined;
  if (entries.length === 0 || (kind === 'sg' && only?.[0] === 'country' && only[1] === 'SG')) return undefined;
  if (kind === 'sg' && !entries.some(([name]) => name === 'country')) entries.unshift(['country', 'SG']);
  return Object.fromEntries(entries);
}

const tooLong = (most: number): string => `Use at most ${most} characters.`;

function sgProblems(value: Raw, add: (part: string, message: string) => void): void {
  if (value['country'] !== undefined && value['country'] !== 'SG') add('country', 'A Singapore address has the country Singapore.');
  const lines = value['lines'];
  if (lines === undefined) add('lines', 'Enter the block or house number and street.');
  else if (codePoints(lines) > ADDRESS_MOST.sgLines) add('lines', tooLong(ADDRESS_MOST.sgLines));
  const unit = value['unit'];
  if (unit !== undefined && codePoints(unit) > ADDRESS_MOST.unit) add('unit', tooLong(ADDRESS_MOST.unit));
  const building = value['building'];
  if (building !== undefined && codePoints(building) > ADDRESS_MOST.building) add('building', tooLong(ADDRESS_MOST.building));
  const postal = value['postalCode'];
  if (postal === undefined || !SG_POSTAL.test(postal)) add('postalCode', SG_POSTAL_SENTENCE);
}

function anyProblems(value: Raw, add: (part: string, message: string) => void): void {
  const country = value['country'];
  if (country === undefined) add('country', 'Choose a country.');
  else if (!isCountryCode(country)) add('country', 'Choose a country from the list.');
  const lines = value['lines'];
  if (lines === undefined) add('lines', 'Enter the address.');
  else if (codePoints(lines) > ADDRESS_MOST.anyLines) add('lines', tooLong(ADDRESS_MOST.anyLines));
  else if (lines.split('\n').length > ADDRESS_MOST_LINES) add('lines', `Use at most ${ADDRESS_MOST_LINES} lines.`);
  const postal = value['postalCode'];
  if (postal !== undefined && codePoints(postal) > ADDRESS_MOST.postalCode) add('postalCode', tooLong(ADDRESS_MOST.postalCode));
}

function partProblems(value: Raw, kind: AddressKind): { part: string; message: string }[] {
  const out: { part: string; message: string }[] = [];
  const add = (part: string, message: string): void => void out.push({ part, message });
  if (kind === 'sg') sgProblems(value, add);
  else anyProblems(value, add);
  const known = KINDS[kind].parts as readonly string[];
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
 * not required calls this only when some part is filled.
 */
export function addressProblems(value: Raw, question: Pick<Question, 'addressKind'>): { part: string; message: string }[] {
  const kind = addressKindOf(question);
  return partProblems(tidyParts(value, kind) ?? {}, kind);
}

const text = (maxLength: number, extra: JsonSchema = {}): JsonSchema => ({ type: 'string', minLength: 1, maxLength, ...extra });

function schemaOf(kind: AddressKind): JsonSchema {
  const required = [...KINDS[kind].required];
  if (kind === 'sg') {
    return {
      type: 'object',
      additionalProperties: false,
      required,
      properties: {
        country: { type: 'string', enum: ['SG'] },
        lines: text(ADDRESS_MOST.sgLines),
        unit: text(ADDRESS_MOST.unit),
        building: text(ADDRESS_MOST.building),
        postalCode: { type: 'string', pattern: SG_POSTAL.source },
      },
    };
  }
  return {
    type: 'object',
    additionalProperties: false,
    required,
    properties: {
      country: { type: 'string', enum: countryList().map((c) => c.code) },
      lines: text(ADDRESS_MOST.anyLines, { pattern: `^(?:[^\\n]*\\n){0,${ADDRESS_MOST_LINES - 1}}[^\\n]*$` }),
      postalCode: text(ADDRESS_MOST.postalCode),
    },
  };
}

/**
 * An address: one object of fixed parts (D-52). The kind of the question says which parts it has. Empty parts are left out.
 * A name outside the parts is kept by `normalise` and refused by the rules, so a client hears which name is wrong.
 */
export const address: InputHandler = {
  type: 'address',
  hasOptions: false,
  isList: false,
  isShape: (value) => isPlainObject(value) && Object.keys(value).length <= MOST_NAMES && Object.values(value).every((v) => typeof v === 'string'),
  normalise: (value, q) => tidyParts(value as Raw, addressKindOf(q)),
  schema: (q) => schemaOf(addressKindOf(q)),
  oneOfSchema: () => undefined,
  check: (value, q) => {
    const problems = partProblems(value as Raw, addressKindOf(q));
    const out: CheckProblem[] = problems.map((p) => ({ rule: p.part, message: p.message }));
    return out.length === 0 ? undefined : out;
  },
  render: (value) => {
    const v = value as Raw;
    const lines = [v['lines'], v['unit'], v['building'], v['postalCode'], v['country'] === undefined ? undefined : countryName(v['country'])];
    return lines.filter((l): l is string => l !== undefined).join('\n');
  },
};
