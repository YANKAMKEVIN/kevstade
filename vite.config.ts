import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    // scenes.html : banc d'essai visuel (scènes figées) pour les captures de référence.
    rollupOptions: { input: { main: 'index.html', scenes: 'scenes.html' } },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 120000,
  },
});
