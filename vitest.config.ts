import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const core = (path: string): string => fileURLToPath(new URL(`./packages/core/src/${path}`, import.meta.url));

export default defineConfig({
  resolve: {
    // Tests of other packages read the core from its source, so `npm test` needs no build first (the db-tests job has none).
    alias: [
      { find: '@portable-forms/core/testing', replacement: core('testing/index.ts') },
      { find: /^@portable-forms\/core$/, replacement: core('index.ts') },
    ],
  },
  test: {
    include: ['packages/*/src/**/*.test.{ts,tsx}'],
  },
});
