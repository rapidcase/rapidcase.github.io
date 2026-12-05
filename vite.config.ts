/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import pkg from './package.json';

// `base: './'` makes the build work from any folder or sub-path on a static host.
export default defineConfig({
  base: './',
  plugins: [react()],
  // The app version shown in the settings panel comes from package.json.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  worker: { format: 'es' },
  // three.js alone is ~600 kB; the app is one page, so one main chunk is fine.
  build: { chunkSizeWarningLimit: 1200 },
  optimizeDeps: { exclude: ['manifold-3d'] },
  test: { environment: 'node', testTimeout: 120000 },
});
