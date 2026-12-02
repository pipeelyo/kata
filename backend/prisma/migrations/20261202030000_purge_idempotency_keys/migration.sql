-- Las claves de idempotencia viven 24 horas (supuesto del documento).
CREATE FUNCTION platform.purge_idempotency_keys() RETURNS void LANGUAGE sql AS $$
  DELETE FROM platform.idempotency_keys WHERE created_at < now() - interval '24 hours';
$$;

REVOKE ALL ON FUNCTION platform.purge_idempotency_keys() FROM PUBLIC;

SELECT cron.schedule('purge-idempotency-keys', '15 * * * *',
  'SELECT platform.purge_idempotency_keys()');
