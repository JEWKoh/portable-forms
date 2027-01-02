import { useId, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { addressStartCountry } from '@portable-forms/core';
import { CountryField } from './CountryField';
import type { Parts } from './parts';
import { partKey, type AnswerStore } from './store';

/**
 * A phone: one group named by the question, with the country field before the number box (F-INP-15). What is typed in the number box
 * stays as typed. The store reads it for the country and the check, and the message of the country stands under the number box.
 */
export function PhoneField(p: Parts): ReactNode {
  const { question, store } = p;
  const subscribe = useMemo(() => store.subscribe(question.id), [store, question.id]);
  const country = useSyncExternalStore(subscribe, () => store.countryOf(question.id));
  const typed = typeof p.value === 'string' ? p.value : '';
  const countryId = `${p.id}-country`;
  return (
    <div className="field" data-question={question.id}>
      <fieldset className="compound" aria-describedby={question.help ? `${p.id}-help` : undefined}>
        <legend>
          {question.label}
          {p.mark}
        </legend>
        {p.help}
        <div className="phone-row">
          <label className="sr-only" htmlFor={countryId}>
            Country
          </label>
          <CountryField brief id={countryId} value={country} describedBy={undefined} invalid={false} autoComplete="tel-country-code" onChoose={(code) => store.setCountry(question.id, code)} />
          <label className="sr-only" htmlFor={p.id}>
            Phone number
          </label>
          <input id={p.id} type="tel" inputMode="tel" autoComplete="tel-national" value={typed} aria-invalid={p.error ? true : undefined} aria-describedby={p.describedBy} onChange={(e) => store.set(question.id, e.target.value)} />
        </div>
        {p.mistake}
      </fieldset>
    </div>
  );
}

interface PartWords {
  part: string;
  label: string;
  /** The autocomplete token. The standard has none for a building name, so that box has none. */
  token: string | undefined;
  inputMode?: 'numeric';
  help?: string;
  kind?: 'country' | 'box';
}

const COUNTRY: PartWords = { part: 'country', label: 'Country', token: 'country', kind: 'country' };

/** The parts of an address of Singapore and of another country, in the words of UIUX.md and with the tokens of the HTML standard (D-52). */
const PARTS: Record<'sg' | 'other', readonly PartWords[]> = {
  sg: [
    COUNTRY,
    { part: 'lines', label: 'Block or house number and street', token: 'address-line1' },
    { part: 'unit', label: 'Unit number, optional', token: 'address-line2' },
    { part: 'building', label: 'Building name, optional', token: undefined },
    { part: 'postalCode', label: 'Postal code', token: 'postal-code', inputMode: 'numeric' },
  ],
  other: [
    COUNTRY,
    { part: 'lines', label: 'Address', token: 'street-address', help: 'as you would write it on an envelope', kind: 'box' },
    { part: 'postalCode', label: 'Postal code, optional', token: 'postal-code' },
  ],
};

/** The parts of an address as typed. Anything that is not a text is left out, so an odd draft cannot break the page. */
function partsOf(value: Parts['value']): Record<string, string> {
  if (typeof value !== 'object' || Array.isArray(value) || value === null) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
}

function AddressPart(props: { words: PartWords; question: Parts['question']; store: AnswerStore; groupId: string; text: string; onText: (text: string) => void }): ReactNode {
  const { words, question, store } = props;
  const subscribe = useMemo(() => store.subscribe(question.id), [store, question.id]);
  const error = useSyncExternalStore(subscribe, () => store.getError(partKey(question.id, words.part)));
  const id = `${props.groupId}-${words.part}`;
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy = [words.help ? helpId : '', error ? errorId : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="part" data-part={words.part}>
      <label htmlFor={id}>{words.label}</label>
      {words.help ? (
        <p className="help" id={helpId}>
          {words.help}
        </p>
      ) : null}
      {words.kind === 'country' ? (
        <CountryField id={id} value={props.text === '' ? undefined : props.text} describedBy={describedBy} invalid={error !== undefined} autoComplete={words.token ?? 'off'} onChoose={props.onText} />
      ) : words.kind === 'box' ? (
        <textarea id={id} rows={4} autoComplete={words.token} value={props.text} aria-invalid={error ? true : undefined} aria-describedby={describedBy} onChange={(e) => props.onText(e.target.value)} />
      ) : (
        <input id={id} type="text" autoComplete={words.token ?? 'off'} inputMode={words.inputMode ?? 'text'} value={props.text} aria-invalid={error ? true : undefined} aria-describedby={describedBy} onChange={(e) => props.onText(e.target.value)} />
      )}
      {error ? (
        <p className="error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * An address: one group named by the question, and each part has its own visible label and its own mistake under it (F-INP-16).
 * The Country comes first and starts with the start country of the question. The country says which parts there are, and the fields
 * follow it at once. Every typed part is kept when the country changes, so the unit and the building come back with Singapore; they
 * are not sent for another country. Nothing here says that an address exists, and no address is searched.
 */
export function AddressField(p: Parts): ReactNode {
  const { question, store } = p;
  const groupId = useId();
  const typed = partsOf(p.value);
  const country = typed['country'] ?? addressStartCountry(question);
  return (
    <div className="field" data-question={question.id}>
      <fieldset className="compound" aria-describedby={question.help ? `${p.id}-help` : undefined}>
        <legend>
          {question.label}
          {p.mark}
        </legend>
        {p.help}
        {PARTS[country === 'SG' ? 'sg' : 'other'].map((words) => (
          <AddressPart key={words.part} words={words} question={question} store={store} groupId={groupId} text={words.part === 'country' ? country : (typed[words.part] ?? '')} onText={(text) => store.set(question.id, { ...typed, [words.part]: text })} />
        ))}
        {p.mistake}
      </fieldset>
    </div>
  );
}
