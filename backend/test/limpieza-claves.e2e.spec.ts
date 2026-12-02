// pg_cron borra las claves de idempotencia de más de 24 h (T-12).
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('limpieza de claves de idempotencia', () => {
  it('borra la vieja, conserva la reciente y está programada', async () => {
    const db = new pg.Client({ connectionString: url });
    await db.connect();
    const scope = `prueba:${randomUUID()}`;
    try {
      await db.query(
        `INSERT INTO platform.idempotency_keys (scope, key, request_hash, created_at)
         VALUES ($1, 'vieja', 'h', now() - interval '25 hours'),
                ($1, 'reciente', 'h', now() - interval '23 hours')`,
        [scope],
      );
      await db.query('SELECT platform.purge_idempotency_keys()');
      const left = await db.query('SELECT key FROM platform.idempotency_keys WHERE scope = $1', [
        scope,
      ]);
      expect(left.rows).toEqual([{ key: 'reciente' }]);
      const job = await db.query(
        `SELECT 1 FROM cron.job WHERE jobname = 'purge-idempotency-keys' AND active`,
      );
      expect(job.rowCount).toBe(1);
    } finally {
      await db.query('DELETE FROM platform.idempotency_keys WHERE scope = $1', [scope]);
      await db.end();
    }
  });
});
