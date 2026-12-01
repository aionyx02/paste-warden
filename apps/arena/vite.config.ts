import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

// Served by apps/arena-api as static assets on the same origin as the API, so every URL is
// absolute from `/`. The CSP and other headers come from public/_headers. In dev, /api goes to
// `wrangler dev` (apps/arena-api).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    fs: { allow: [repoRoot] },
    proxy: { '/api': 'http://127.0.0.1:8787', '/admin/api': 'http://127.0.0.1:8787' },
  },
  build: { target: 'es2022' },
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
    include: ['test/**/*.test.{ts,tsx}'],
  },
});
