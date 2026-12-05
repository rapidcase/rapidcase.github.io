/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `base: './'` makes the build work from any folder or sub-path on a static host.
export default defineConfig({
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  // three.js alone is ~600 kB; the app is one page, so one main chunk is fine.
  build: { chunkSizeWarningLimit: 1200 },
  optimizeDeps: { exclude: ['manifold-3d'] },
  test: { environment: 'node', testTimeout: 120000 },
});
