import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { deviceCspPlugin } from './src/csp';
import { scanFilesPlugin } from './src/scan/plugin';

/** Scanning is a page of its own. It needs OpenCV.js: node scripts/fetch-opencv.mjs. Without PF_SCAN=1 the app has no scan and no link to it. */
const scan = process.env['PF_SCAN'] === '1';

export default defineConfig({
  // PF_BASE is the path of the GitHub Pages site, for example /portable-forms/
  base: process.env['PF_BASE'] ?? '/',
  plugins: [react(), deviceCspPlugin(process.env['VITE_PF_MODE']), scanFilesPlugin(scan)],
  resolve: {
    // The core is read from its source, so the web build needs no build of the core first.
    alias: [{ find: /^@portable-forms\/core$/, replacement: fileURLToPath(new URL('../core/src/index.ts', import.meta.url)) }],
  },
  define: { 'import.meta.env.VITE_PF_SCAN': JSON.stringify(scan ? '1' : '') },
  build: { outDir: 'dist', emptyOutDir: true, rollupOptions: { input: scan ? ['index.html', 'scan.html'] : ['index.html'] } },
});
