import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [vue()],
  build: {
    // The API serves this folder in production.
    outDir: 'dist/sp-web/browser',
  },
  server: {
    port: 4200,
    strictPort: true,
    proxy: { '/api': 'http://localhost:3000' },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['src/**/*.spec.ts'],
    setupFiles: ['./src/testing/setup.ts'],
    // The first test of a file also loads the app, which takes seconds on a slow CI runner.
    testTimeout: 15_000,
    unstubGlobals: true,
    restoreMocks: true,
  },
});
