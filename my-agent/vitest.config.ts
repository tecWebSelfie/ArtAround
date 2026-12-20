import { defineConfig } from 'vitest/config';

// Own config, so `pnpm test` here doesn't pick up the parent app's
// `vitest.config.mts` (its projects point at files outside this folder).
// `agent.test.ts` is a commented-out example with no suite yet: drop it from
// `exclude` once it is uncommented.
export default defineConfig({
  test: { include: ['src/**/*.test.ts'], exclude: ['src/agent.test.ts'] },
});
