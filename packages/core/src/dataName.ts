const MAX_BASE = 56; // leaves room for a suffix inside the 64 characters of the pattern

/**
 * A data name made from a label: ascii letters, digits and underscores, starting with a letter.
 * `taken` holds the names already used in the form. A clash gets `_2`, `_3`, ...
 */
export function deriveDataName(label: string, taken: ReadonlySet<string>): string {
  let base = label
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (base === '') base = 'question';
  if (!/^[a-z]/.test(base)) base = `q_${base}`;
  base = base.slice(0, MAX_BASE).replace(/_+$/, '');
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}_${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}
