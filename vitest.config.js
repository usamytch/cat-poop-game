import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    poolOptions: process.env.CPG_TRIALS === '1' ? { forks: { execArgv: ['--expose-gc'] } } : {},
    setupFiles: ['./tests/setup.js'],
    include: ['tests/**/*.test.js'],
  },
});
