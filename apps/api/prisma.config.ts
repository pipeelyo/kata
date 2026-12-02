import { defineConfig } from 'prisma/config';

// DIRECT_URL (conexión directa, sin pooler) solo la usa el CLI para migrar (`migrate deploy`).
// La app usa DATABASE_URL (Supavisor, modo transaction) vía el adapter de pg.
// `generate` no necesita la URL, por eso no se exige aquí.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DIRECT_URL ?? '' },
});
