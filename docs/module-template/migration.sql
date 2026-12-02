-- Plantilla de migración para un módulo nuevo (`notes` como ejemplo; cambia el nombre).
-- Va en apps/api/prisma/migrations/<fecha>_<modulo>/migration.sql, después de añadir el
-- modelo con @@schema("notes") y el schema a `datasource.schemas` en schema.prisma
-- (genera el SQL base con `pnpm --filter @repo/api exec prisma migrate dev --create-only`).

-- Permisos del rol de la app (app_rw). Las tablas son solo del módulo: nada de FKs a otros schemas.
GRANT USAGE ON SCHEMA notes TO app_rw;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA notes TO app_rw;
ALTER DEFAULT PRIVILEGES IN SCHEMA notes GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_rw;

-- Supabase expone la API de datos a anon/authenticated; todo debe pasar por Nest.
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON SCHEMA notes FROM anon;
    REVOKE ALL ON ALL TABLES IN SCHEMA notes FROM anon;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON SCHEMA notes FROM authenticated;
    REVOKE ALL ON ALL TABLES IN SCHEMA notes FROM authenticated;
  END IF;
END
$$;

-- RLS activo: solo app_rw (y el dueño, que migra) acceden.
ALTER TABLE notes.notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_rw_all ON notes.notes FOR ALL TO app_rw USING (true) WITH CHECK (true);
