import { defineConfig } from 'vitest/config'

/** A run of its own, after the others: it fills the test database with 5,000 products, and nothing else may use the processor meanwhile. */
export default defineConfig({ test: { include: ['test/speed/*.test.ts'], environment: 'node', fileParallelism: false, setupFiles: ['test/helpers/env.ts'], globalSetup: ['test/helpers/one-run.ts'], testTimeout: 120_000, hookTimeout: 120_000 } })
