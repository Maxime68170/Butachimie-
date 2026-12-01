import { defineConfig } from 'vite';

export default defineConfig({
  base: '/',
  server: { host: '0.0.0.0', port: 4731, strictPort: true },
  preview: { host: '0.0.0.0', port: 4731, strictPort: true },
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
  },
});
