import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const shared = fileURLToPath(new URL('../shared/src', import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@ascendra\/shared$/, replacement: `${shared}/index.ts` },
      { find: /^@\/types$/, replacement: `${shared}/types.ts` },
      { find: /^@\/domain\/(.*)$/, replacement: `${shared}/domain/$1` },
    ],
  },
  test: {
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
    testTimeout: 30000,
    coverage: {
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/test/**'],
    },
  },
});
