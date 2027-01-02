import type { InputType } from '../format/types.js';

/** Own rules from the words of a label to an input (SPEC.md, Part 4). The first that fits wins. */
const RULES: readonly [RegExp, InputType][] = [
  [/\be-?mail\b/i, 'email'],
  [/\b(phone|mobile|telephone|handphone|tel|fax|contact (no|number))\b/i, 'phone'],
  [/\b(website|web ?site|web address|url)\b/i, 'url'],
  [/\b(received|approved|signed|checked|issued|completed) by$/i, 'shortText'],
  [/\b(date|birthday|born)\b|\b(on|from|until)$|\b(return|needed|due|required) by$/i, 'date'],
  [/^time\b|\btime$/i, 'time'],
  [/\b(how many|number of|quantity|qty|hours|cost|amount|price|total|age)\b/i, 'number'],
];

export function guessType(label: string): InputType {
  const words = label.replace(/\([^)]*\)/g, ' ').replace(/[\s:.]+$/, '').trim();
  return RULES.find(([rule]) => rule.test(words))?.[1] ?? 'shortText';
}

/** In a table only a clear heading decides, because "From" and "To" can hold anything. */
export function guessColumn(heading: string): InputType {
  if (/^date$/i.test(heading)) return 'date';
  return /^(quantity|qty|hours|amount|price|cost|age|total|no\. of .+|number of .+)$/i.test(heading) ? 'number' : 'shortText';
}

/** The unit in brackets, as in "Cost of repair (SGD)". */
export const unitOf = (label: string): string | undefined => /\((SGD|USD|EUR|MYR|S?\$|%|kg|g|km|m|cm)\)/i.exec(label)?.[1];

export const isSignature = (text: string): boolean => /^signature\b|^sign here\b/i.test(text);
export const isOfficeUse = (text: string): boolean => /\b(for )?(office|official|internal|staff) use( only)?\b/i.test(text);
export const isAddress = (label: string): boolean => /^((home|postal|mailing|residential|current|delivery) )?address$/i.test(label);
export const isGivenName = (label: string): boolean => /^(given|first) names?$/i.test(label);
export const isFamilyName = (label: string): boolean => /^(family|last) names?$|^surname$/i.test(label);

/** A label without its star and its colon, and whether the paper asks for an answer (D-61). */
export function cleanLabel(raw: string): { label: string; required: boolean } {
  const required = /\*|\b(required|mandatory)\b/i.test(raw);
  const label = raw
    .replace(/\(\s*(required|mandatory)\s*\)/gi, '')
    .replace(/\s*\*+/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[\s:_.]+$/, (end) => (end.includes('.') ? '.' : ''))
    .trim();
  return { label, required };
}
