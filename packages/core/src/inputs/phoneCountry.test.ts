import { describe, expect, it } from 'vitest';
import { validateAnswer } from '../answer.js';
import { publishForm } from '../publish.js';
import { emptyForm, question, withQuestions } from '../testing/fixtures.js';
import { countryList, countryName, DEFAULT_COUNTRY, findCountries, isCountryCode, phoneMessage, phoneFitsCallingCode, readPhone } from './index.js';

function server(country: string | undefined, value: unknown): { ok: boolean; value?: unknown; message?: string | undefined } {
  const q = question('q-000001', { type: 'phone', dataName: 'mobile', ...(country === undefined ? {} : { country }) });
  const published = publishForm(withQuestions(emptyForm(), q), '2027-01-01T00:00:00.000Z');
  if (!published.ok) throw new Error('cannot publish');
  const r = validateAnswer(published.value.version, { mobile: value });
  return r.ok ? { ok: true, value: r.value['mobile'] } : { ok: false, message: r.problems[0]?.message };
}

describe('T-PHC-003: the country list for the web side', () => {
  it('has Singapore first in the search for "singa", with name, code and calling code', () => {
    const [first] = findCountries('singa');
    expect(first).toMatchObject({ code: 'SG', name: 'Singapore', callingCode: '65', label: 'Singapore (+65)' });
  });

  it.each([
    ['singa', 'SG'],
    ['SG', 'SG'],
    ['sg', 'SG'],
    ['MY', 'MY'],
    ['malay', 'MY'],
    ['+44', 'GB'],
    ['44', 'GB'],
    ['65', 'SG'],
    ['united kingdom (+44)', 'GB'],
  ])('a search for %j finds %s', (typed, code) => {
    expect(findCountries(typed).map((c) => c.code)).toContain(code);
  });

  it('an empty search lists every country in the order of the names, and a search for nothing finds nothing', () => {
    const all = countryList();
    expect(all.length).toBeGreaterThan(200);
    expect(all.map((c) => c.name)).toEqual([...all.map((c) => c.name)].sort((a, b) => a.localeCompare(b, 'en')));
    expect(findCountries('')).toEqual(all);
    expect(findCountries('zzzzzz')).toEqual([]);
  });

  it('knows the start country and the codes of the list, and has no flags', () => {
    expect(DEFAULT_COUNTRY).toBe('SG');
    expect(isCountryCode('MY')).toBe(true);
    for (const bad of ['XX', 'sg', 'SGP', '', 'S', '__proto__', 5, null, undefined]) expect(isCountryCode(bad), String(bad)).toBe(false);
    expect(countryName('GB')).toBe('United Kingdom');
    for (const c of countryList()) expect(c.label).toMatch(/^[^\p{Regional_Indicator}]*$/u);
  });

  it('has one row for each of the countries with a shared calling code', () => {
    expect(findCountries('+1').map((c) => c.code)).toEqual(expect.arrayContaining(['US', 'CA']));
  });
});

describe('T-PHC-001: the phone check of one country, with the example of the package', () => {
  it.each([
    ['SG', 'Enter a phone number for Singapore, like 8123 4567.'],
    ['MY', 'Enter a phone number for Malaysia, like 012-345 6789.'],
    ['GB', 'Enter a phone number for United Kingdom, like 07400 123456.'],
    ['US', 'Enter a phone number for United States, like (201) 555-0123.'],
  ])('the message for %s', (code, message) => {
    expect(phoneMessage(code)).toBe(message);
  });

  it.each([
    ['SG', '8123 4567', '+6581234567'],
    ['SG', '+65 8123-4567', '+6581234567'],
    ['MY', '012-345 6789', '+60123456789'],
    ['GB', '07400 123456', '+447400123456'],
    ['US', '(201) 555-0123', '+12015550123'],
    ['US', '201.555.0123', '+12015550123'],
    ['US', '  201 555 0123 ', '+12015550123'],
  ])('%s: %j is stored as %s', (country, typed, stored) => {
    expect(readPhone(typed, country)).toEqual({ country, stored });
  });

  it.each([
    ['SG', '8123 456'],
    ['SG', '8123 45678'],
    ['SG', '555-CALL-NOW'],
    ['SG', '8123 4567 ext 2'],
    ['SG', 'abc'],
    ['SG', '<script>'],
    ['SG', '+'],
    ['SG', '1'],
    ['MY', '1234'],
    ['US', '8123 4567'],
    ['SG', '+999 123456789'],
    ['SG', `${'1'.repeat(200)}`],
  ])('%s: %j is refused with the sentence of the country', (country, typed) => {
    const r = readPhone(typed, country);
    expect(r.stored).toBeUndefined();
    expect(r.message).toBe(phoneMessage(country));
    expect(r.country).toBe(country);
  });

  it('an empty text is no answer and no message', () => {
    expect(readPhone('   ', 'SG')).toEqual({ country: 'SG' });
  });

  it('the server accepts the international form that the page produced for every example', () => {
    for (const [country, typed] of [['SG', '8123 4567'], ['MY', '012-345 6789'], ['GB', '07400 123456'], ['US', '(201) 555-0123']] as const) {
      const stored = readPhone(typed, country).stored;
      expect(server(country, stored), country).toEqual({ ok: true, value: stored });
    }
  });
});

describe('T-PHC-002: a number with a country code sets the country', () => {
  it.each([
    ['SG', '+60 12-345 6789', 'MY', '+60123456789'],
    ['SG', '+44 7400 123456', 'GB', '+447400123456'],
    ['SG', '+1 201 555 0123', 'US', '+12015550123'],
    ['MY', '+65 8123 4567', 'SG', '+6581234567'],
  ])('%s with %j gives the country %s', (start, typed, country, stored) => {
    expect(readPhone(typed, start)).toEqual({ country, stored });
  });

  it('a shared code keeps the chosen country when the number fits it', () => {
    expect(readPhone('+1 604 555 0199', 'CA')).toEqual({ country: 'CA', stored: '+16045550199' });
    expect(readPhone('+1 201 555 0123', 'CA')).toEqual({ country: 'CA', stored: '+12015550123' });
    expect(readPhone('+1 201 555 0123', 'US')).toEqual({ country: 'US', stored: '+12015550123' });
    expect(readPhone('+44 7400 123456', 'GB')).toEqual({ country: 'GB', stored: '+447400123456' });
  });

  it('a change of country with the same typed text gives the new country message', () => {
    expect(readPhone('8123 4567', 'SG').message).toBeUndefined();
    expect(readPhone('8123 4567', 'US').message).toBe('Enter a phone number for United States, like (201) 555-0123.');
  });

  it('a number with a plus and a wrong length keeps the chosen country and says its message', () => {
    expect(readPhone('+65 8123 456', 'MY')).toEqual({ country: 'MY', message: phoneMessage('MY') });
  });
});

describe('T-PHC-001: the server check is the same core code and looser only for a shared calling code (D-51)', () => {
  it.each(['+6581234567', '+60123456789', '+12015550123', '+447400123456'])('%s is accepted', (value) => {
    expect(server(undefined, value)).toEqual({ ok: true, value });
  });

  it.each(['81234567', '+65 8123 4567x', '+658123456', '+1234567890123456', '+999123456789', '+65812345678'])('%s is refused with E_VALIDATION', (value) => {
    expect(server(undefined, value).ok).toBe(false);
  });

  it('the separators are dropped, and a missing + is refused', () => {
    expect(server('SG', '+65 8123-4567')).toEqual({ ok: true, value: '+6581234567' });
    expect(server('SG', '8123 4567').ok).toBe(false);
  });

  it('a shared calling code is checked for every country of the code', () => {
    expect(phoneFitsCallingCode('+12015550123')).toBe(true);
    expect(phoneFitsCallingCode('+1201555012')).toBe(false);
    expect(phoneFitsCallingCode('+999123456789')).toBe(false);
  });

  it('the schema has the pattern with a required plus', () => {
    const published = publishForm(withQuestions(emptyForm(), question('q-000001', { type: 'phone' })), '2027-01-01T00:00:00.000Z');
    if (!published.ok) throw new Error('cannot publish');
    const props = (published.value.version.answerSchema as { properties: Record<string, { pattern: string }> }).properties;
    expect(Object.values(props)[0]?.pattern).toBe('^\\+[0-9]{7,15}$');
  });
});
