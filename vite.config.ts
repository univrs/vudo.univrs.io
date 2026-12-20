import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-expect-error plain JS build script
import { nexusDemos } from './scripts/nexus-demos.mjs';

export default defineConfig({
  plugins: [react(), nexusDemos()],
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
  server: {
    port: 3000,
  },
  worker: {
    format: 'es',
  },
});
