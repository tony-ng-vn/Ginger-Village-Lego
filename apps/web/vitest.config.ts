import { defineConfig } from 'vitest/config';

export default defineConfig({
  esbuild: {
    jsx: 'automatic',
  },
  test: {
    pool: 'threads',
    globals: true,
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
