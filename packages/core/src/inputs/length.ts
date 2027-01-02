/** Counting characters of text by code points, so an emoji is one (D-38). One count for the browser and the server. */

/** The number of code points. A lone surrogate counts one. Loops over the text without making a copy. */
export function codePoints(text: string): number {
  let n = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) i++;
    n++;
  }
  return n;
}

export interface LengthLimits {
  min?: number | undefined;
  max?: number | undefined;
}

export interface LengthProblem {
  kind: 'over' | 'under';
  by: number;
}

/** How far the text is outside the limits, or undefined when it fits. The caller trims the text first. */
export function lengthProblem(text: string, limits: LengthLimits): LengthProblem | undefined {
  const n = codePoints(text);
  if (limits.max !== undefined && n > limits.max) return { kind: 'over', by: n - limits.max };
  if (limits.min !== undefined && n < limits.min) return { kind: 'under', by: limits.min - n };
  return undefined;
}

function characters(n: number): string {
  return n === 1 ? 'character' : 'characters';
}

export function lengthMessage(problem: LengthProblem): string {
  return problem.kind === 'over' ? `Your answer is ${problem.by} ${characters(problem.by)} too long` : `Your answer is ${problem.by} ${characters(problem.by)} too short`;
}

/** The sentence before typing, from the limits the designer set. The cap alone is not said. */
export function lengthHint(limits: LengthLimits, cap: number): string | undefined {
  const { min } = limits;
  const max = limits.max === undefined ? undefined : Math.min(limits.max, cap);
  if (min !== undefined && max !== undefined) return `Between ${min} and ${max} characters`;
  if (max !== undefined) return `At most ${max} ${characters(max)}`;
  if (min !== undefined) return `At least ${min} ${characters(min)}`;
  return undefined;
}
