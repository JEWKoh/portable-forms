/** The widths a column of options can have, in letters. The style sheet has one rule for each. */
const WIDTHS = [8, 12, 18, 30] as const;

/** The width of a text in letters. Chinese, Japanese and Korean signs and emoji are about two letters wide. */
function lettersOf(text: string): number {
  let sum = 0;
  for (const sign of text) sum += (sign.codePointAt(0) ?? 0) >= 0x1100 ? 2 : 1;
  return sum;
}

/**
 * The classes for a list of options: columns that are wide enough for the longest option, so that the screen decides how
 * many fit (F-FIL-07). An option longer than 30 letters is a sentence, and then all stand one below the other.
 */
export function columnClass(labels: readonly string[]): string {
  const longest = Math.max(0, ...labels.map(lettersOf));
  const width = WIDTHS.find((w) => longest <= w);
  return width === undefined ? 'choices' : `choices in-columns letters-${width}`;
}
