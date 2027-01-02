import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { deviceCspPlugin } from './src/csp';
import { scanFilesPlugin } from './src/scantest/plugin';

/** The scan check is a page of its own in the on-device build. It needs OpenCV.js: node scripts/fetch-opencv.mjs. */
const scan = process.env['VITE_PF_MODE'] === 'device' && process.env['PF_SCAN'] === '1';

export default defineConfig({
  // PF_BASE is the path of the GitHub Pages site, for example /portable-forms/
  base: process.env['PF_BASE'] ?? '/',
  plugins: [react(), deviceCspPlugin(process.env['VITE_PF_MODE']), scanFilesPlugin(scan)],
  resolve: {
    // The core is read from its source, so the web build needs no build of the core first.
    alias: [{ find: /^@portable-forms\/core$/, replacement: fileURLToPath(new URL('../core/src/index.ts', import.meta.url)) }],
  },
  build: { outDir: 'dist', emptyOutDir: true, rollupOptions: { input: scan ? ['index.html', 'scan-test.html'] : ['index.html'] } },
});
