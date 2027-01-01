import { getExampleNumber, isPossiblePhoneNumber, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/min';
import examples from 'libphonenumber-js/examples.mobile.json';
import { PHONE_DIGITS } from '../format/inputLimits.js';
import { callingCodeOf, countriesOfCallingCode, countryName, DEFAULT_COUNTRY, isCountryCode } from './countries.js';

/** Spaces, hyphens, dots and brackets may be typed. They are not stored. */
const TYPED = /^\+?[0-9\s\-.()]+$/;
export const MOST_PHONE_TYPED = 64;
const MIN_DIGITS = 7;

/** The national example of a country from `examples.mobile.json` of the package (the `min` metadata has none), such as `8123 4567`. */
export function exampleNumber(country: string): string | undefined {
  const code = isCountryCode(country) ? country : DEFAULT_COUNTRY;
  return getExampleNumber(code, examples)?.formatNational();
}

/** The sentence under the number field, in the words of the country: `Enter a phone number for Singapore, like 8123 4567.` */
export function phoneMessage(country: string): string {
  const example = exampleNumber(country);
  return `Enter a phone number for ${countryName(country)}${example === undefined ? '' : `, like ${example}`}.`;
}

export interface PhoneReading {
  /** The country after reading: the chosen one, or the one a number with a country code names. */
  country: string;
  /** The international form, such as `+6581234567`, when the text is a possible number of the country. */
  stored?: string;
  /** The sentence for the number field when the text is not a possible number. */
  message?: string;
}

const inRange = (stored: string): boolean => stored.length - 1 >= MIN_DIGITS && stored.length - 1 <= PHONE_DIGITS;

function international(text: string, chosen: string): PhoneReading | undefined {
  const parsed = parsePhoneNumberFromString(text);
  if (!parsed || !inRange(parsed.number)) return undefined;
  const fits = countriesOfCallingCode(parsed.countryCallingCode).filter((c) => isPossiblePhoneNumber(parsed.number, c.code as CountryCode));
  if (fits.length === 0) return undefined;
  const own = fits.find((c) => c.code === chosen) ?? fits.find((c) => c.code === parsed.country) ?? fits[0];
  return { country: (own as { code: string }).code, stored: parsed.number };
}

/**
 * What a person typed or pasted into the number field, read for the chosen country. Nothing is stored or reformatted here, the page
 * keeps the typed text. A text with a + and a country code sets the country (the chosen one stays when the number fits it, as for +1).
 * The check is the possible length of the country (D-51). Whether the number is in use is never checked.
 */
export function readPhone(typed: string, chosen: string): PhoneReading {
  const text = typed.trim();
  const country = isCountryCode(chosen) ? chosen : DEFAULT_COUNTRY;
  if (text === '') return { country };
  const fail: PhoneReading = { country, message: phoneMessage(country) };
  if (text.length > MOST_PHONE_TYPED || !TYPED.test(text)) return fail;
  if (text.startsWith('+')) return international(text, country) ?? fail;
  const parsed = parsePhoneNumberFromString(text, country);
  if (!parsed?.isPossible() || !inRange(parsed.number)) return fail;
  if (parsed.countryCallingCode !== callingCodeOf(country)) return international(parsed.number, country) ?? fail;
  return { country, stored: parsed.number };
}

/**
 * The check of the server and of the answer check on the page: the international form is possible for at least one country of its
 * calling code. The country the person chose is not in the answer, so this is looser than `readPhone` for a shared code (D-51).
 */
export function phoneFitsCallingCode(stored: string): boolean {
  const parsed = parsePhoneNumberFromString(stored);
  if (!parsed || parsed.number !== stored) return false;
  return countriesOfCallingCode(parsed.countryCallingCode).some((c) => isPossiblePhoneNumber(stored, c.code as CountryCode));
}
