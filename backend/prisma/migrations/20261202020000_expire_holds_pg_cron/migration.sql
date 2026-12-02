-- Expiración con pg_cron (decisión del documento). Excepción declarada a «un módulo, un esquema»:
-- la sentencia libera el asiento y escribe a la vez el evento (outbox) y su auditoría (S-2).
CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE FUNCTION reservations.expire_holds() RETURNS void LANGUAGE sql AS $$
  WITH released AS (
    UPDATE reservations.seats
    SET status = 'AVAILABLE', held_by = NULL, held_until = NULL
    WHERE status = 'HELD' AND held_until <= now()
    RETURNING id, flight_id
  ), events AS (
    INSERT INTO platform.outbox_events (id, aggregate_type, aggregate_id, type, payload, occurred_at)
    SELECT gen_random_uuid(), 'seat', id::text, 'SeatReleased',
           jsonb_build_object('before', NULL, 'after',
             jsonb_build_object('flightId', flight_id, 'seatId', id)),
           now()
    FROM released
    RETURNING id, aggregate_id, payload, occurred_at
  )
  INSERT INTO audit.events (id, action, entity_type, entity_id, occurred_at, after)
  SELECT id, 'SeatReleased', 'seat', aggregate_id, occurred_at, payload -> 'after' FROM events;
$$;

REVOKE ALL ON FUNCTION reservations.expire_holds() FROM PUBLIC;

SELECT cron.schedule('expire-holds', '5 seconds', 'SELECT reservations.expire_holds()');
-- pg_cron guarda cada ejecución: sin esto, la tabla crece sin fin.
SELECT cron.schedule('purge-cron-history', '0 * * * *',
  $$DELETE FROM cron.job_run_details WHERE end_time < now() - interval '1 day'$$);
