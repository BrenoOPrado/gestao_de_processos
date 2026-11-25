import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const src = fileURLToPath(new URL('./src', import.meta.url));
const shared = fileURLToPath(new URL('../shared/src', import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@ascendra\/shared$/, replacement: `${shared}/index.ts` },
      { find: /^@\/domain\/(.*)$/, replacement: `${shared}/domain/$1` },
      { find: /^@\/(.*)$/, replacement: `${src}/$1` },
    ],
  },
  test: {
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
    coverage: {
      include: [
        'src/services/**/*.ts',
        'src/stores/**/*.ts',
        'src/i18n/**/*.ts',
        'src/config/**/*.ts',
        'src/utils/**/*.ts',
        'src/navigation/**/*.ts',
        'src/brand/**/*.ts',
        'src/theme/**/*.ts',
        'src/hooks/**/*.ts',
      ],
      exclude: ['src/**/*.test.ts', 'src/test/**'],
    },
  },
});
