import { addressStartCountry, answerText, DEFAULT_COUNTRY, decimalSeparatorOf, fillMarks, getQuestion, isCountryCode, orderedQuestionIds, readNumber, readPhone, visibleItems, type AddressValue, type Answers, type Form, type NumberReading } from '@portable-forms/core';

/** A typed text, a list of texts, or the typed parts of an address. */
export type Value = string | string[] | AddressValue;

/** Nothing typed: no text, or only spaces, in the text, the list or every part. */
export function isBlank(value: Value): boolean {
  if (typeof value === 'string') return value.trim() === '';
  return (Array.isArray(value) ? value : Object.values(value)).every((v) => v.trim() === '');
}

/** The mistake of one part of an address is kept under the id of the question, a hash and the name of the part. */
export const partKey = (id: string, part: string): string => `${id}#${part}`;
/** The id of the question a mistake belongs to. */
export const questionOf = (key: string): string => key.split('#')[0] as string;

type Listener = () => void;

/**
 * What a person has typed, held outside React, so each field reads only its own value and its own mistake (D-17).
 * A key press changes one value and wakes one field. The page wakes only when the list of shown questions changes.
 * Values of hidden questions stay here, so they come back when the question is shown again (F-CND-04).
 * Keys are question ids.
 */
export class AnswerStore {
  private values = new Map<string, Value>();
  /** The country the person chose for a phone question, by question id. The start country of the question when there is none. */
  private countries = new Map<string, string>();
  private errors = new Map<string, string>();
  private shown: string[] = [];
  private keyListeners = new Map<string, Set<Listener>>();
  private shownListeners = new Set<Listener>();
  private anyListeners = new Set<Listener>();
  private errorCount = 0;
  private errorListeners = new Set<Listener>();
  /** Called after a value changed, with the question id. */
  onChange: (id: string) => void = () => undefined;

  constructor(
    readonly form: Form,
    initial: ReadonlyMap<string, Value> = new Map(),
    /** The language of the browser. It decides whether a comma or a dot is the decimal separator of a typed number (D-46). */
    readonly locale: string = 'en',
  ) {
    for (const [id, value] of initial) {
      this.values.set(id, value);
      this.readCountry(id, value);
    }
    this.shown = this.computeShown();
  }

  private computeShown(): string[] {
    return visibleItems(this.form, this.byName());
  }

  /** The values by data name, without empty ones, for the conditions and for sending. */
  private byName(): Answers {
    const out: Answers = {};
    for (const id of orderedQuestionIds(this.form)) {
      const q = getQuestion(this.form, id);
      const value = this.values.get(id);
      if (!q || value === undefined) continue;
      if (!isBlank(value)) out[q.dataName] = value;
    }
    return out;
  }

  /** The words of an information text with the answers of earlier questions in it, as plain text (D-84, D-96). */
  infoText(id: string): string {
    return fillMarks(this.form, id, this.byName());
  }

  /** Whether an information text has a mark in it, so it must follow the answers. A text without a mark never changes. */
  infoHasMarks(id: string): boolean {
    const item = Object.hasOwn(this.form.items, id) ? this.form.items[id] : undefined;
    return item?.kind === 'info' && item.text.includes('{{');
  }

  /** What one answer is in words, for the Page to check answers. Nothing when it has none or is not shown. */
  answerWords(id: string): string {
    const q = getQuestion(this.form, id);
    const answers = this.answersToSend();
    return q && Object.hasOwn(answers, q.dataName) ? answerText(q, answers[q.dataName]) : '';
  }

  /** The answers to send: shown questions only, no empty values. */
  answersToSend(): Answers {
    const shown = new Set(this.shown);
    const all = this.byName();
    const out: Answers = {};
    for (const id of orderedQuestionIds(this.form)) {
      const q = getQuestion(this.form, id);
      if (!q || !shown.has(id) || !Object.hasOwn(all, q.dataName)) continue;
      const reading = this.reading(id);
      const value = all[q.dataName] as Value;
      if (q.type === 'phone' && typeof value === 'string') {
        // A possible number goes in its international form. Any other text goes as typed and the check says why it is wrong.
        out[q.dataName] = readPhone(value, this.countryOf(id)).stored ?? value;
        continue;
      }
      if (q.type === 'address' && typeof value === 'object' && !Array.isArray(value)) {
        // The unit and the building stay in the store when the country changes, and are sent for Singapore only (D-52).
        const sg = (value['country'] ?? addressStartCountry(q)) === 'SG';
        out[q.dataName] = Object.fromEntries(Object.entries(value).filter(([name, part]) => part.trim() !== '' && (sg || (name !== 'unit' && name !== 'building'))));
        continue;
      }
      // A number is sent with a dot, whatever the person typed. A doubtful or wrong text goes as typed, and the check says why.
      if (q.type === 'rangeSlider' && Array.isArray(value)) out[q.dataName] = value.map((v) => this.dotted(v));
      else out[q.dataName] = reading?.kind === 'ok' ? reading.text : value;
    }
    return out;
  }

  /** A typed number with a dot, when this language's reading of it is clear. Anything else stays as typed. */
  private dotted(typed: string): string {
    const reading = typed.trim() === '' ? undefined : readNumber(typed, this.locale);
    return reading?.kind === 'ok' ? reading.text : typed;
  }

  /** How the text of a number or slider question reads in this language. Nothing for another kind of question or an empty box. */
  reading(id: string): NumberReading | undefined {
    const typed = this.values.get(id);
    const type = getQuestion(this.form, id)?.type;
    if ((type !== 'number' && type !== 'slider') || typeof typed !== 'string' || typed.trim() === '') return undefined;
    return readNumber(typed, this.locale);
  }

  /** How a typed text reads in this language. Nothing for an empty text. */
  readTyped(typed: string): NumberReading | undefined {
    return typed.trim() === '' ? undefined : readNumber(typed, this.locale);
  }

  /** The shown number questions whose text is doubtful and waits for the person to say which number is meant. */
  pendingNumbers(): string[] {
    return this.shown.filter((id) => this.reading(id)?.kind === 'ask');
  }

  /** The person chose one of the two readings. The box then holds that number in the way this language writes it, so it is no longer doubtful. */
  confirmNumber(id: string, text: string): void {
    this.set(id, text.replace('.', decimalSeparatorOf(this.locale)));
  }

  get = (id: string): Value | undefined => this.values.get(id);
  getError = (id: string): string | undefined => this.errors.get(id);

  /** The country of a phone question: the chosen one, or the start country of the question. */
  countryOf(id: string): string {
    const start = getQuestion(this.form, id)?.country;
    return this.countries.get(id) ?? (isCountryCode(start) ? start : DEFAULT_COUNTRY);
  }

  /** A number typed with a + and a country code sets the country. A shared code such as +1 keeps the chosen country. */
  private readCountry(id: string, value: Value): void {
    if (getQuestion(this.form, id)?.type !== 'phone' || typeof value !== 'string' || !value.trim().startsWith('+')) return;
    const reading = readPhone(value, this.countryOf(id));
    if (reading.stored !== undefined) this.countries.set(id, reading.country);
  }

  /** The person chose a country. The typed number stays as it is and is checked again for the new country. */
  setCountry(id: string, code: string): void {
    this.countries.set(id, code);
    this.wake(id);
    this.onChange(id);
  }
  getShown = (): string[] => this.shown;
  /** All values, hidden ones too, for the draft. */
  snapshot(): Map<string, Value> {
    const out = new Map(this.values);
    // A phone is kept in its international form, so the country chosen is not lost when the draft is read again.
    for (const [id, value] of out) if (getQuestion(this.form, id)?.type === 'phone' && typeof value === 'string') out.set(id, readPhone(value, this.countryOf(id)).stored ?? value);
    return out;
  }

  /** Increases when a mistake appears or goes, so the number of mistakes can follow. */
  getErrorCount = (): number => this.errorCount;

  subscribe = (id: string) => (listener: Listener): (() => void) => {
    let set = this.keyListeners.get(id);
    if (!set) this.keyListeners.set(id, (set = new Set()));
    set.add(listener);
    return () => void set.delete(listener);
  };

  subscribeShown = (listener: Listener): (() => void) => {
    this.shownListeners.add(listener);
    return () => void this.shownListeners.delete(listener);
  };

  /** Wakes after any value changed. Only an information text with a mark in it listens. */
  subscribeAny = (listener: Listener): (() => void) => {
    this.anyListeners.add(listener);
    return () => void this.anyListeners.delete(listener);
  };

  subscribeErrors = (listener: Listener): (() => void) => {
    this.errorListeners.add(listener);
    return () => void this.errorListeners.delete(listener);
  };

  private wake(id: string): void {
    for (const listener of this.keyListeners.get(id) ?? []) listener();
  }

  set(id: string, value: Value): void {
    this.values.set(id, value);
    this.readCountry(id, value);
    const next = this.computeShown();
    const changed = next.length !== this.shown.length || next.some((q, i) => q !== this.shown[i]);
    if (changed) this.shown = next;
    this.wake(id);
    if (changed) for (const listener of this.shownListeners) listener();
    for (const listener of this.anyListeners) listener();
    this.onChange(id);
  }

  /** Replaces the mistakes. Only fields whose mistake changed wake up. */
  setErrors(next: ReadonlyMap<string, string>): void {
    const ids = new Set([...this.errors.keys(), ...next.keys()]);
    const changed: string[] = [];
    for (const id of ids) if (this.errors.get(id) !== next.get(id)) changed.push(id);
    if (changed.length === 0) return;
    this.errors = new Map(next);
    this.errorCount++;
    for (const key of changed) this.wake(questionOf(key));
    for (const listener of this.errorListeners) listener();
  }

  errorList(): [string, string][] {
    return [...this.errors];
  }

  clear(): void {
    this.values = new Map();
    this.countries = new Map();
    this.errors = new Map();
    this.errorCount++;
    this.shown = this.computeShown();
    for (const set of this.keyListeners.values()) for (const listener of set) listener();
    for (const listener of this.shownListeners) listener();
    for (const listener of this.anyListeners) listener();
    for (const listener of this.errorListeners) listener();
  }
}
