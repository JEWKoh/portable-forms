import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // PF_BASE is the path of the GitHub Pages site, for example /portable-forms/
  base: process.env['PF_BASE'] ?? '/',
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true },
});
