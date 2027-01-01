/** Days, times and moments as texts (D-49). The same rules are written as a pattern for the JSON Schema and as code for the handler. */

const YEAR = '[0-9]{4}';
const LEAP_YEAR = '(?:[0-9]{2}(?:0[48]|[2468][048]|[13579][26])|(?:[02468][048]|[13579][26])00)';
const THIRTY_ONE = '(?:0[13578]|1[02])-(?:0[1-9]|[12][0-9]|3[01])';
const THIRTY = '(?:0[469]|11)-(?:0[1-9]|[12][0-9]|30)';
const FEBRUARY = '02-(?:0[1-9]|1[0-9]|2[0-8])';
const CLOCK = '(?:[01][0-9]|2[0-3]):[0-5][0-9]';
const ZONE = '(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])';

/** A real calendar day as YYYY-MM-DD, 29 February only in a leap year, no year 0000. */
export const DAY_SOURCE = `(?!0000)(?:${YEAR}-(?:${THIRTY_ONE}|${THIRTY}|${FEBRUARY})|${LEAP_YEAR}-02-29)`;
export const DAY_PATTERN = `^${DAY_SOURCE}$`;
export const TIME_PATTERN = `^${CLOCK}$`;
export const MOMENT_PATTERN = `^${DAY_SOURCE}T${CLOCK}${ZONE}$`;

const DAY = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/;
const MOMENT = /^([0-9]{4}-[0-9]{2}-[0-9]{2})T([0-9]{2}):([0-9]{2})(Z|[+-][0-9]{2}:[0-9]{2})$/;

function daysIn(year: number, month: number): number {
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function isRealDay(text: string): boolean {
  const m = DAY.exec(text);
  if (!m) return false;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= daysIn(year, month);
}

/** HH:MM from 00:00 to 23:59. */
export function isClockTime(text: string): boolean {
  return new RegExp(TIME_PATTERN).test(text);
}

function offsetMinutes(zone: string): number | undefined {
  if (zone === 'Z') return 0;
  const hours = Number(zone.slice(1, 3));
  const minutes = Number(zone.slice(4, 6));
  if (hours > 23 || minutes > 59) return undefined;
  return (zone.startsWith('-') ? -1 : 1) * (hours * 60 + minutes);
}

/** A day, a time and a zone: `2024-02-29T10:30+08:00` or `...Z`. */
export function isMoment(text: string): boolean {
  const m = MOMENT.exec(text);
  if (!m) return false;
  const time = `${m[2]}:${m[3]}`;
  return isRealDay(m[1] as string) && isClockTime(time) && offsetMinutes(m[4] as string) !== undefined;
}

/** The instant of a moment in milliseconds since 1970 (UTC). NaN when it is no moment. */
export function momentMs(text: string): number {
  const m = MOMENT.exec(text);
  const offset = m ? offsetMinutes(m[4] as string) : undefined;
  if (!m || offset === undefined || !isMoment(text)) return Number.NaN;
  const [year = 0, month = 1, day = 1] = (m[1] as string).split('-').map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(Number(m[2]), Number(m[3]), 0, 0);
  return date.getTime() - offset * 60000;
}
