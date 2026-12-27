import { defineConfig } from 'vitest/config'

export default defineConfig({ test: { include: ['test/gate/fails.test.ts'] } })
