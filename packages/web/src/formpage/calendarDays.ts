/** Day arithmetic for the calendar, on YYYY-MM-DD texts, with the UTC functions so the time zone of the browser never shifts a day. */

export function parseDay(day: string): { y: number; m: number; d: number } {
  const [y = 1970, m = 1, d = 1] = day.split('-').map(Number);
  return { y, m, d };
}

export function makeDay(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function daysInMonth(y: number, m: number): number {
  const date = new Date(0);
  date.setUTCFullYear(y, m, 0);
  return date.getUTCDate();
}

export function addDays(day: string, n: number): string {
  const { y, m, d } = parseDay(day);
  const date = new Date(0);
  date.setUTCFullYear(y, m - 1, d + n);
  return makeDay(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/** The same day of the month n months on, or the last day of that month. */
export function addMonths(day: string, n: number): string {
  const { y, m, d } = parseDay(day);
  const index = y * 12 + (m - 1) + n;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return makeDay(year, month, Math.min(d, daysInMonth(year, month)));
}

/** 0 for Monday to 6 for Sunday. */
export function weekdayOf(day: string): number {
  const { y, m, d } = parseDay(day);
  const date = new Date(0);
  date.setUTCFullYear(y, m - 1, d);
  return (date.getUTCDay() + 6) % 7;
}

export function clampDay(day: string, min: string | undefined, max: string | undefined): string {
  if (min !== undefined && day < min) return min;
  if (max !== undefined && day > max) return max;
  return day;
}

/** Today in the time of the person, as YYYY-MM-DD. */
export function today(): string {
  const now = new Date();
  return makeDay(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** The offset of the browser at this moment as the text the answer holds: Z or +08:00. */
export function offsetAt(day: string, time: string): string {
  const { y, m, d } = parseDay(/^\d{4}-\d{2}-\d{2}$/.test(day) ? day : today());
  const [hh = 0, mm = 0] = /^\d{2}:\d{2}$/.test(time) ? time.split(':').map(Number) : [12, 0];
  const at = new Date(2000, 0, 1, hh, mm);
  at.setFullYear(y, m - 1, d);
  const minutes = -at.getTimezoneOffset();
  if (minutes === 0) return 'Z';
  const abs = Math.abs(minutes);
  return `${minutes < 0 ? '-' : '+'}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}
