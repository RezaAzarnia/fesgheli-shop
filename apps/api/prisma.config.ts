import { defineConfig } from 'prisma/config'

// The CLI uses the migration role. The running API never sees this URL (see src/config/env.ts).
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.MIGRATE_DATABASE_URL ?? '' },
})
