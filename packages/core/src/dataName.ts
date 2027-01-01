const MAX_BASE = 56; // leaves room for a suffix inside the 64 characters of the pattern

function slug(label: string): string {
  return label
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function unique(base: string, taken: ReadonlySet<string>): string {
  const cut = base.slice(0, MAX_BASE).replace(/_+$/, '');
  if (!taken.has(cut)) return cut;
  for (let n = 2; ; n++) {
    const candidate = `${cut}_${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/**
 * A data name made from a label: ascii letters, digits and underscores, starting with a letter.
 * `taken` holds the names already used in the form. A clash gets `_2`, `_3`, ...
 */
export function deriveDataName(label: string, taken: ReadonlySet<string>): string {
  let base = slug(label);
  if (base === '') base = 'question';
  if (!/^[a-z]/.test(base)) base = `q_${base}`;
  return unique(base, taken);
}

/**
 * The value of an option, made from its label like a data name, but it may start with a digit ("18 or over" is `18_or_over`).
 * `taken` holds the values of the question, also the frozen values of deleted options.
 */
export function deriveOptionValue(label: string, taken: ReadonlySet<string>): string {
  const base = slug(label);
  return unique(base === '' ? 'option' : base, taken);
}
