import { getCountries, getCountryCallingCode, type CountryCode } from 'libphonenumber-js/min';

/** The start country of a phone question and of the country field (D-51). */
export const DEFAULT_COUNTRY = 'SG';

export interface Country {
  /** ISO 3166-1 alpha-2, two capital letters. */
  code: string;
  /** English name from the platform (`Intl.DisplayNames`). */
  name: string;
  /** The calling code without the plus, such as `65`. */
  callingCode: string;
  /** What the list shows and the search finds, such as `Singapore (+65)`. No flag. */
  label: string;
}

let all: Country[] | undefined;
let byCode: Map<string, Country> | undefined;

function build(): Country[] {
  if (all) return all;
  const names = new Intl.DisplayNames('en', { type: 'region' });
  all = getCountries()
    .map((code) => {
      const name = names.of(code) ?? code;
      const callingCode = getCountryCallingCode(code);
      return { code, name, callingCode, label: `${name} (+${callingCode})` };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  byCode = new Map(all.map((c) => [c.code, c]));
  return all;
}

/** Every country the phone check knows, in the order of the English names. One list for the browser and the server. */
export function countryList(): readonly Country[] {
  return build();
}

export function isCountryCode(value: unknown): value is CountryCode {
  build();
  return typeof value === 'string' && (byCode as Map<string, Country>).has(value);
}

/** The English name of a country, or the code itself when it is not in the list. */
export function countryName(code: string): string {
  build();
  return byCode?.get(code)?.name ?? code;
}

/** `Singapore (+65)`, or the code when it is not in the list. */
export function countryLabel(code: string): string {
  build();
  return byCode?.get(code)?.label ?? code;
}

export function callingCodeOf(code: string): string | undefined {
  build();
  return byCode?.get(code)?.callingCode;
}

/** The countries of one calling code, in the order of the names. */
export function countriesOfCallingCode(callingCode: string): Country[] {
  return build().filter((c) => c.callingCode === callingCode);
}

function rank(c: Country, query: string, digits: string | undefined): number {
  const name = c.name.toLowerCase();
  if (c.code.toLowerCase() === query) return 0;
  if (name.startsWith(query)) return 1;
  if (digits !== undefined && c.callingCode === digits) return 2;
  if (name.split(/[\s-]+/).some((word) => word.startsWith(query))) return 3;
  if (name.includes(query) || c.label.toLowerCase().includes(query)) return 4;
  if (digits !== undefined && c.callingCode.startsWith(digits)) return 5;
  return -1;
}

/**
 * The countries that match what was typed, best first: by ISO code (`MY`), by name (`singa`), or by calling code (`65` or `+65`).
 * An empty search gives the whole list. The same function for the phone field and the country of an address.
 */
export function findCountries(typed: string): readonly Country[] {
  const query = typed.trim().toLowerCase();
  if (query === '') return build();
  const digits = /^\+?[0-9]+$/.test(query) ? query.replace('+', '') : undefined;
  return build()
    .map((c, i) => ({ c, r: rank(c, query, digits), i }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.c);
}
