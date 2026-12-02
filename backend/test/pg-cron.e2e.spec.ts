// pg_cron disponible en la base local y de CI (T-01).
import pg from 'pg';
import { describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('pg_cron (e2e con Postgres)', () => {
  it('programa un job y lo ejecuta', { timeout: 20_000 }, async () => {
    const db = new pg.Client({ connectionString: url });
    await db.connect();
    try {
      await db.query('CREATE EXTENSION IF NOT EXISTS pg_cron');
      await db.query(`SELECT cron.schedule('t01-humo', '1 second', 'SELECT 1')`);
      const ok = () =>
        db.query(
          `SELECT 1 FROM cron.job_run_details d JOIN cron.job j USING (jobid)
           WHERE j.jobname = 't01-humo' AND d.status = 'succeeded' LIMIT 1`,
        );
      await expect.poll(async () => (await ok()).rowCount, { timeout: 15_000 }).toBe(1);
    } finally {
      await db.query(`SELECT cron.unschedule('t01-humo')`).catch(() => undefined);
      await db.end();
    }
  });
});
