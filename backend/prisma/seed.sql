-- Datos de ejemplo para correr en local. Idempotente. Ids de usuarios = src/platform/auth/local-auth.ts
-- Ids estables con forma de UUID v4 (la API valida la forma).
CREATE OR REPLACE FUNCTION pg_temp.uid(s text) RETURNS uuid LANGUAGE sql AS
$$ SELECT regexp_replace(md5(s), '^(.{12}).(.{3}).', '\14\28')::uuid $$;

INSERT INTO identity.profiles (id, email, role, updated_at) VALUES
  ('018f0000-0000-7000-8000-000000000001', 'ana@local.test', 'USER', now()),
  ('018f0000-0000-7000-8000-000000000002', 'beto@local.test', 'USER', now()),
  ('018f0000-0000-7000-8000-000000000003', 'admin@local.test', 'ADMIN', now())
ON CONFLICT DO NOTHING;

-- Vuelos BOG-MDE y BOG-CTG para hoy y los dos días siguientes. Hay uno de cada estado.
INSERT INTO flights.flights (id, code, origin, destination, departs_at, arrives_at, status)
SELECT pg_temp.uid('flight' || r.code || d), r.code || d, r.origin, r.destination,
       date_trunc('day', now(), 'UTC') + make_interval(days => d, hours => r.hour),
       date_trunc('day', now(), 'UTC') + make_interval(days => d, hours => r.hour + 1),
       r.status::flights.flight_status
FROM (VALUES ('KT10', 'BOG', 'MDE', 14, 'SCHEDULED'), ('KT20', 'BOG', 'MDE', 22, 'SCHEDULED'),
             ('KT30', 'BOG', 'CTG', 18, 'SCHEDULED'), ('KT40', 'BOG', 'MDE', 12, 'DELAYED'),
             ('KT50', 'BOG', 'MDE', 16, 'CANCELLED'), ('KT60', 'BOG', 'MDE', 20, 'SOLD_OUT'))
       AS r(code, origin, destination, hour, status),
     generate_series(0, 2) AS d
ON CONFLICT DO NOTHING;

-- El resto de rutas entre las seis ciudades, dos vuelos al día. BOG-MDE y BOG-CTG quedan como arriba:
-- las pruebas cuentan con esos.
WITH city(c) AS (VALUES ('BOG'), ('MDE'), ('CTG'), ('CLO'), ('BAQ'), ('PSO'))
INSERT INTO flights.flights (id, code, origin, destination, departs_at, arrives_at, status)
SELECT pg_temp.uid('flight' || a.c || b.c || s.slot || d), 'KR' || a.c || b.c || s.slot, a.c, b.c,
       date_trunc('day', now(), 'UTC') + make_interval(days => d, hours => s.hour),
       date_trunc('day', now(), 'UTC') + make_interval(days => d, hours => s.hour + 1),
       'SCHEDULED'
FROM city a JOIN city b ON a.c <> b.c AND NOT (a.c = 'BOG' AND b.c IN ('MDE', 'CTG')),
     (VALUES (1, 13), (2, 21)) AS s(slot, hour),
     generate_series(0, 2) AS d
ON CONFLICT DO NOTHING;

INSERT INTO flights.fares (id, flight_id, cabin, amount, currency)
SELECT pg_temp.uid('fare' || id), id, 'economy', 189000, 'COP' FROM flights.flights
ON CONFLICT DO NOTHING;

-- 10 filas de 3 + 3.
INSERT INTO reservations.seats (id, flight_id, label, row)
SELECT pg_temp.uid('seat' || f.id || n || l), f.id, n || l, n
FROM flights.flights f, generate_series(1, 10) AS n, unnest(ARRAY['A','B','C','D','E','F']) AS l
ON CONFLICT DO NOTHING;
