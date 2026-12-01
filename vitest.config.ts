import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts', 'apps/web/src/workspace/**/*.test.ts'],
    environment: 'node',
  },
});
