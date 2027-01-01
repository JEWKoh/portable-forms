import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = new URL('.', import.meta.url).pathname;
const ALLOWED = new Set(['react', 'react-dom', '@portable-forms/core']);
const FORBIDDEN_FOLDERS = ['backend', 'editor', 'screens', 'hooks'];

/** Every module path written in an import, an export from, a dynamic import or a require. */
export function importsOf(source: string): string[] {
  const found: string[] = [];
  for (const m of source.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([^'"]+)['"]/g)) found.push(m[1] ?? '');
  return found;
}

/** What is wrong with one import path of a file in the form page folder, or nothing. */
export function problemWith(path: string): string | undefined {
  if (path.startsWith('./')) return path.includes('..') ? 'climbs out' : undefined;
  if (path.startsWith('.')) {
    const parts = path.split('/').filter((p) => p !== '..' && p !== '.');
    return `reaches outside the folder (${parts[0] ?? ''})`;
  }
  const name = path.startsWith('@') ? path.split('/').slice(0, 2).join('/') : (path.split('/')[0] ?? '');
  return ALLOWED.has(name) ? undefined : `uses the package ${name}`;
}

const sources = readdirSync(DIR)
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
  .map((f) => ({ file: f, source: readFileSync(join(DIR, f), 'utf8') }));

describe('the form page folder imports only the core and React (F-PRV-03)', () => {
  it('T-PRV-003: no file of formpage/ reaches the backend, the editor, the screens or the hooks, or any other package', () => {
    expect(sources.length).toBeGreaterThan(3);
    for (const { file, source } of sources) {
      for (const path of importsOf(source)) expect(problemWith(path), `${file} imports ${path}`).toBeUndefined();
    }
  });

  it('T-PRV-003: the check itself sees each way out of the folder', () => {
    for (const folder of FORBIDDEN_FOLDERS) {
      expect(problemWith(`../${folder}/thing`), folder).toBeDefined();
      expect(importsOf(`import { x } from '../${folder}/thing';`)).toEqual([`../${folder}/thing`]);
      expect(importsOf(`export * from '../${folder}/thing';`)).toEqual([`../${folder}/thing`]);
      expect(importsOf(`const m = await import('../${folder}/thing');`)).toEqual([`../${folder}/thing`]);
    }
    expect(problemWith('../screens/Fill')).toBeDefined();
    expect(problemWith('lodash')).toBeDefined();
    expect(problemWith('@portable-forms/core')).toBeUndefined();
    expect(problemWith('react')).toBeUndefined();
    expect(problemWith('react-dom/client')).toBeUndefined();
    expect(problemWith('./store')).toBeUndefined();
  });
});
