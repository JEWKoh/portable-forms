import type { Scan } from './types.js';

/** A sentence that starts like a declaration: "I declare", "We confirm that", "I hereby certify", "I agree that" (D-98). */
const DECLARES = /^\s*(?:i|we)\s+(?:hereby\s+)?(?:declare|confirm|certify|acknowledge|understand\s+that|agree\s+that)\b/i;

/**
 * The words on the paper that look like a declaration, so that the person can be told a declaration Page fits them (F-DCL-01).
 * It looks at the texts the scan did not use and at the label of a tick box. The first one is given. Nothing is changed: it only suggests.
 */
export function declarationIn(scan: Pick<Scan, 'unused' | 'fields'>): string | undefined {
  for (const text of scan.unused.map((u) => u.text)) if (DECLARES.test(text)) return text;
  return scan.fields.find((f) => f.type === 'agree' && DECLARES.test(f.label))?.label;
}
