import type { AnswerValue } from './types.js';

/** The shapes of the answers of the slider, range slider, date, date range, time, date and time and ranking inputs. */
export const isText = (value: unknown): boolean => typeof value === 'string';
export const isTexts = (value: unknown): boolean => Array.isArray(value) && value.every((v) => typeof v === 'string');

/** One text, trimmed. Empty is no answer. */
export function tidyText(value: unknown): AnswerValue | undefined {
  const text = (value as string).trim();
  return text === '' ? undefined : text;
}

/** A list of texts, each trimmed. An empty list, or one with only empty texts, is no answer. */
export function tidyTexts(value: unknown): AnswerValue | undefined {
  const list = (value as string[]).map((v) => v.trim());
  return list.every((v) => v === '') ? undefined : list;
}
