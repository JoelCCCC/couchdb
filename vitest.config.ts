import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/sim/__tests__/**/*.test.ts'],
  },
});
