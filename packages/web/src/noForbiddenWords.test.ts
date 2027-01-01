import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = new URL('.', import.meta.url).pathname;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name);
    if (e.isDirectory()) return e.name === 'testing' ? [] : files(full);
    return /\.(tsx?|css|html)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [full] : [];
  });
}

describe('words on screen', () => {
  it('T-A11Y-001: no text of the app holds the word "demo" or the words "Form Builder"', () => {
    const all = [...files(SRC), join(SRC, '..', 'index.html')];
    expect(all.length).toBeGreaterThan(5);
    for (const file of all) {
      const content = readFileSync(file, 'utf8');
      expect(content, file).not.toMatch(/demo/i);
      expect(content, file).not.toMatch(/form[\s_-]*builder/i);
    }
  });

  it('T-A11Y-001: the built files hold neither word when a build exists (CI builds before it tests)', () => {
    const assets = join(SRC, '..', 'dist', 'assets');
    if (!existsSync(assets)) return;
    const built = readdirSync(assets).filter((f) => /\.(js|css)$/.test(f));
    expect(built.length).toBeGreaterThan(0);
    for (const file of built) {
      const content = readFileSync(join(assets, file), 'utf8');
      expect(content, file).not.toMatch(/demo/i);
      expect(content, file).not.toMatch(/form[\s_-]*builder/i);
    }
  });

  it('T-A11Y-001: no style attribute and no inline script, because the server allows styles and scripts from its own files only', () => {
    for (const file of files(SRC)) {
      const content = readFileSync(file, 'utf8');
      expect(content, file).not.toMatch(/\bstyle=\{/);
      expect(content, file).not.toMatch(/dangerouslySetInnerHTML/);
    }
  });
});
