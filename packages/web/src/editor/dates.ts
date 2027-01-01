const pad = (n: number): string => String(n).padStart(2, '0');

/** A stored time (UTC text) as the text of a `datetime-local` field, in the time of the browser. Empty when there is none. */
export function isoToLocalInput(iso: string | undefined): string {
  if (iso === undefined) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** The text of a `datetime-local` field, read in the time of the browser, as UTC text. Nothing for text that is no time. */
export function localInputToIso(text: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) return undefined;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** "2 March 2099, 01:00" in the time of the browser. */
export function dateWords(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
