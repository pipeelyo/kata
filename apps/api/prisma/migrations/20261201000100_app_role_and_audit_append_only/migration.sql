-- Rol de BD de la app (usa DATABASE_URL). NO es el que migra (DIRECT_URL).
-- La contraseña NO va aquí: se fija fuera del repo con
--   ALTER ROLE app_rw PASSWORD '<secreto>';
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_rw') THEN
    CREATE ROLE app_rw LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA identity, audit, platform TO app_rw;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA identity TO app_rw;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA platform TO app_rw;
ALTER DEFAULT PRIVILEGES IN SCHEMA identity GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_rw;
ALTER DEFAULT PRIVILEGES IN SCHEMA platform GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_rw;

-- Auditoría: solo leer y agregar. (Las tablas nuevas de audit requieren GRANT explícito.)
GRANT SELECT, INSERT ON audit.events TO app_rw;
REVOKE UPDATE, DELETE, TRUNCATE ON audit.events FROM app_rw;

-- Defensa en profundidad: Supabase expone la API de datos a anon/authenticated.
-- Estos schemas nunca se usan desde ahí (todo pasa por Nest), así que se cierran.
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON SCHEMA identity, audit, platform FROM anon;
    REVOKE ALL ON ALL TABLES IN SCHEMA identity, audit, platform FROM anon;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON SCHEMA identity, audit, platform FROM authenticated;
    REVOKE ALL ON ALL TABLES IN SCHEMA identity, audit, platform FROM authenticated;
  END IF;
END
$$;

-- RLS activo sin políticas para nadie más: solo app_rw (y el dueño, que migra) acceden.
ALTER TABLE identity.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.outbox_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.idempotency_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY app_rw_all ON identity.profiles FOR ALL TO app_rw USING (true) WITH CHECK (true);
CREATE POLICY app_rw_all ON platform.outbox_events FOR ALL TO app_rw USING (true) WITH CHECK (true);
CREATE POLICY app_rw_all ON platform.idempotency_keys FOR ALL TO app_rw USING (true) WITH CHECK (true);
CREATE POLICY app_rw_select ON audit.events FOR SELECT TO app_rw USING (true);
CREATE POLICY app_rw_insert ON audit.events FOR INSERT TO app_rw WITH CHECK (true);

-- Segundo cerrojo: aunque alguien vuelva a dar permisos, ningún rol (salvo quien
-- elimine el trigger siendo dueño) puede modificar o borrar eventos.
CREATE FUNCTION audit.forbid_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit.events es append-only: % bloqueado', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END
$$;

CREATE TRIGGER events_no_update_delete
  BEFORE UPDATE OR DELETE ON audit.events
  FOR EACH ROW EXECUTE FUNCTION audit.forbid_mutation();

CREATE TRIGGER events_no_truncate
  BEFORE TRUNCATE ON audit.events
  FOR EACH STATEMENT EXECUTE FUNCTION audit.forbid_mutation();
