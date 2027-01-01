/** Reads what a person typed into a number box, by the language of the browser (D-46). The stored text always has a dot. */

export type NumberReading = { kind: 'ok'; text: string } | { kind: 'ask'; choices: [string, string] } | { kind: 'bad' };

/** The separator this language uses before the decimals. An unknown language uses the dot. */
export function decimalSeparatorOf(locale: string): ',' | '.' {
  try {
    const part = new Intl.NumberFormat(locale).formatToParts(1.1).find((p) => p.type === 'decimal');
    return part?.value === ',' ? ',' : '.';
  } catch {
    return '.';
  }
}

const SPACE_GROUPS = /^[0-9]{1,3}(?:[ \u00a0\u202f][0-9]{3})+(?:[.,][0-9]+)?$/;
const GROUPED = (sep: string): RegExp => new RegExp(`^[0-9]{1,3}(?:\\${sep}[0-9]{3})+$`);

function both(t: string, sign: string): NumberReading {
  const at = Math.max(t.lastIndexOf(','), t.lastIndexOf('.'));
  const decimal = t[at] as string;
  const group = decimal === ',' ? '.' : ',';
  const whole = t.slice(0, at);
  if (whole.includes(decimal) || !GROUPED(group).test(whole) || at === t.length - 1) return { kind: 'bad' };
  return { kind: 'ok', text: `${sign}${whole.replaceAll(group, '')}.${t.slice(at + 1)}` };
}

function one(t: string, sign: string, sep: string, locale: string): NumberReading {
  const parts = t.split(sep);
  if (parts.length > 2) return GROUPED(sep).test(t) ? { kind: 'ok', text: sign + t.replaceAll(sep, '') } : { kind: 'bad' };
  const [a = '', b = ''] = parts;
  if (a === '' || b === '') return { kind: 'bad' };
  // The separator of this language for groups may also be a group here: 1,234 is then 1234 or 1.234, and the person says which.
  if (sep !== decimalSeparatorOf(locale) && /^[1-9][0-9]{0,2}$/.test(a) && /^[0-9]{3}$/.test(b)) return { kind: 'ask', choices: [`${sign}${a}${b}`, `${sign}${a}.${b}`] };
  return { kind: 'ok', text: `${sign}${a}.${b}` };
}

/** `ok` with the stored text, `ask` with the two readings of a doubtful text such as 1,234, or `bad`. */
export function readNumber(typed: string, locale: string): NumberReading {
  let t = typed.trim();
  let sign = '';
  if (t.startsWith('-') || t.startsWith('+')) {
    sign = t.startsWith('-') ? '-' : '';
    t = t.slice(1);
  }
  if (SPACE_GROUPS.test(t)) t = t.replace(/[ \u00a0\u202f]/g, '');
  if (!/^[0-9.,]+$/.test(t)) return { kind: 'bad' };
  const commas = t.split(',').length - 1;
  const dots = t.split('.').length - 1;
  if (commas === 0 && dots === 0) return { kind: 'ok', text: sign + t };
  if (commas > 0 && dots > 0) return both(t, sign);
  return one(t, sign, commas > 0 ? ',' : '.', locale);
}
