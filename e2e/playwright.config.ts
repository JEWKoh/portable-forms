import { defineConfig } from '@playwright/test';

const sizes = {
  phone: { width: 375, height: 667 },
  desktop: { width: 1280, height: 800 },
} as const;

// Project names are "<browser>-<size>", for example "webkit-phone".
export default defineConfig({
  testDir: './tests',
  reporter: process.env['CI'] ? 'github' : 'list',
  projects: (['chromium', 'webkit'] as const).flatMap((browserName) =>
    (Object.keys(sizes) as (keyof typeof sizes)[]).map((size) => ({
      name: `${browserName}-${size}`,
      use: { browserName, viewport: sizes[size] },
    })),
  ),
});
