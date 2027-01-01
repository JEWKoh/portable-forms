export const MAX_ANSWERS_LIMIT = 10000;
export const MAX_SECTION_TITLE = 200;

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const EARLIEST = Date.UTC(2000, 0, 1);
const LATEST = Date.UTC(2100, 0, 1);

/** ISO 8601 text in UTC with a Z, a real date, from 2000-01-01 to 2100-01-01 (F-CLS-01 R5). */
export function isValidClosesAt(value: unknown): boolean {
  if (typeof value !== 'string' || !ISO_UTC.test(value)) return false;
  const ms = Date.parse(value);
  if (Number.isNaN(ms) || ms < EARLIEST || ms > LATEST) return false;
  // A day that does not exist (31 February) would roll over to the next month. Compare the date and time as written.
  return new Date(ms).toISOString().slice(0, 19) === value.slice(0, 19);
}

/** A whole number from 1 to 10,000 (F-CLS-02 R1). */
export function isValidMaxAnswers(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_ANSWERS_LIMIT;
}

function isCount(value: unknown, most: number): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= most;
}

/** The sentence for a broken choice limit, or undefined when the limits are fine. Only checkboxes have them (D-22). */
export function choiceLimitProblem(type: unknown, min: unknown, max: unknown, optionCount: number): string | undefined {
  if (min === undefined && max === undefined) return undefined;
  if (type !== 'checkboxes') return 'Only a checkbox question has limits on the number of choices.';
  if ((min !== undefined && !isCount(min, optionCount)) || (max !== undefined && !isCount(max, optionCount))) {
    return `Limits on choices are whole numbers from 1 to the number of options (${optionCount}).`;
  }
  if (typeof min === 'number' && typeof max === 'number' && min > max) return 'The fewest choices cannot be more than the most.';
  return undefined;
}
