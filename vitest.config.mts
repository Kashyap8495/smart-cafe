import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['tests/{unit,integration}/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 180_000,
    // Integration files share one server and database.
    fileParallelism: false,
  },
});
