import { orderedQuestionIds, getQuestion, visibleItems, type Answers, type Form } from '@portable-forms/core';

export type Value = string | string[];

type Listener = () => void;

/**
 * What a person has typed, held outside React, so each field reads only its own value and its own mistake (D-17).
 * A key press changes one value and wakes one field. The page wakes only when the list of shown questions changes.
 * Values of hidden questions stay here, so they come back when the question is shown again (F-CND-04).
 * Keys are question ids.
 */
export class AnswerStore {
  private values = new Map<string, Value>();
  private errors = new Map<string, string>();
  private shown: string[] = [];
  private keyListeners = new Map<string, Set<Listener>>();
  private shownListeners = new Set<Listener>();
  private errorCount = 0;
  private errorListeners = new Set<Listener>();
  /** Called after a value changed, with the question id. */
  onChange: (id: string) => void = () => undefined;

  constructor(
    readonly form: Form,
    initial: ReadonlyMap<string, Value> = new Map(),
  ) {
    for (const [id, value] of initial) this.values.set(id, value);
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
      if (typeof value === 'string' ? value.trim() !== '' : value.length > 0) out[q.dataName] = value;
    }
    return out;
  }

  /** The answers to send: shown questions only, no empty values. */
  answersToSend(): Answers {
    const shown = new Set(this.shown);
    const all = this.byName();
    const out: Answers = {};
    for (const id of orderedQuestionIds(this.form)) {
      const q = getQuestion(this.form, id);
      if (q && shown.has(id) && Object.hasOwn(all, q.dataName)) out[q.dataName] = all[q.dataName] as Value;
    }
    return out;
  }

  get = (id: string): Value | undefined => this.values.get(id);
  getError = (id: string): string | undefined => this.errors.get(id);
  getShown = (): string[] => this.shown;
  /** All values, hidden ones too, for the draft. */
  snapshot(): Map<string, Value> {
    return new Map(this.values);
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

  subscribeErrors = (listener: Listener): (() => void) => {
    this.errorListeners.add(listener);
    return () => void this.errorListeners.delete(listener);
  };

  private wake(id: string): void {
    for (const listener of this.keyListeners.get(id) ?? []) listener();
  }

  set(id: string, value: Value): void {
    this.values.set(id, value);
    const next = this.computeShown();
    const changed = next.length !== this.shown.length || next.some((q, i) => q !== this.shown[i]);
    if (changed) this.shown = next;
    this.wake(id);
    if (changed) for (const listener of this.shownListeners) listener();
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
    for (const id of changed) this.wake(id);
    for (const listener of this.errorListeners) listener();
  }

  errorList(): [string, string][] {
    return [...this.errors];
  }

  clear(): void {
    this.values = new Map();
    this.errors = new Map();
    this.errorCount++;
    this.shown = this.computeShown();
    for (const set of this.keyListeners.values()) for (const listener of set) listener();
    for (const listener of this.shownListeners) listener();
    for (const listener of this.errorListeners) listener();
  }
}
