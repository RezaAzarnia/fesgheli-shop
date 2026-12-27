import { defineConfig } from 'vitest/config'

const project = (name: string, needsServices: boolean, more = {}) => ({
  extends: true as const,
  test: { name, include: [`test/${name}/**/*.test.ts`], ...(needsServices ? { setupFiles: ['test/helpers/env.ts'] } : {}), ...more },
})

export default defineConfig({
  test: {
    environment: 'node', testTimeout: 20_000, hookTimeout: 20_000, reporters: ['default'],
    // Each worker holds a whole application. One per processor core used up the memory, and tests failed on time, not on behaviour.
    maxWorkers: 4, globalSetup: ['test/helpers/one-run.ts'],
    // A worker that starts removes schedules it does not know, so two files with workers would delete each other's.
    projects: [project('unit', false), project('integration', true), project('security', true), project('redis', true), project('auth', true), project('jobs', true, { fileParallelism: false })],
  },
})
