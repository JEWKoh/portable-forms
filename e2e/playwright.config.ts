import { defineConfig } from '@playwright/test';
import { DEVICE_PORT, DEVICE_URL, SERVER_PORT, SERVER_URL } from './urls';

const sizes = {
  phone: { width: 390, height: 844 },
  desktop: { width: 1280, height: 800 },
} as const;

// The device build goes here. The path is relative to packages/web, where that web server runs.
const deviceBuild = '../../e2e/.build/device';

// Project names are "<browser>-<size>", for example "webkit-phone".
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: { baseURL: SERVER_URL, trace: 'retain-on-failure' },
  projects: (['chromium', 'webkit'] as const).flatMap((browserName) =>
    (Object.keys(sizes) as (keyof typeof sizes)[]).map((size) => ({
      name: `${browserName}-${size}`,
      use: { browserName, viewport: sizes[size] },
    })),
  ),
  webServer: [
    {
      // Server mode: the built server serves the built web files. It needs `npm run build` first.
      command: 'node ../packages/server/dist/cli.js',
      url: `${SERVER_URL}/api/health`,
      env: { PF_DATABASE: 'memory', PF_HOST: '127.0.0.1', PF_PORT: String(SERVER_PORT) },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      // Device mode: a static build without a server, served by vite preview.
      command: `npx vite build --outDir ${deviceBuild} --emptyOutDir && npx vite preview --outDir ${deviceBuild} --host 127.0.0.1 --port ${DEVICE_PORT} --strictPort`,
      cwd: '../packages/web',
      url: DEVICE_URL,
      env: { VITE_PF_MODE: 'device' },
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
