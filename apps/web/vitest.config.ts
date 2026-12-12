import { defineConfig } from 'vitest/config';

export default defineConfig({
  esbuild: {
    jsx: 'automatic',
  },
  resolve: {
    // Use the same Three.js module for the renderer and its meshes.
    alias: [{ find: /^@react-three\/fiber$/, replacement: '@react-three/fiber/dist/react-three-fiber.esm.js' }],
  },
  test: {
    pool: 'threads',
    globals: true,
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
