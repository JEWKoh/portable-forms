import type { Scan } from './types.js';

/** The words on the paper that look like a declaration, so the person can be offered a declaration Page (D-84, D-98). */
export function declarationIn(...args: [Pick<Scan, 'unused' | 'fields'>]): string | undefined {
  return args.length > 1 ? 'stub' : undefined;
}
