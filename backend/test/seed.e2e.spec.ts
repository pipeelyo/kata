// La semilla es repetible y trae datos para ver cada caso (T-05). Corre en una transacción que se
// revierte: no deja nada en la base.
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
const seed = readFileSync(new URL('../prisma/seed.sql', import.meta.url), 'utf8');

describe.skipIf(!url)('semilla (e2e con Postgres)', () => {
  it('dos veces deja lo mismo; hay vuelos en los cuatro estados y cabina 3 + 3', async () => {
    const db = new pg.Client({ connectionString: url });
    await db.connect();
    const snapshot = async () =>
      (
        await db.query(`
          SELECT (SELECT count(*) FROM flights.flights) AS flights,
                 (SELECT count(*) FROM flights.fares) AS fares,
                 (SELECT count(*) FROM reservations.seats) AS seats,
                 (SELECT count(*) FROM identity.profiles) AS profiles`)
      ).rows[0];
    try {
      await db.query('BEGIN');
      await db.query('DELETE FROM reservations.bookings');
      await db.query('DELETE FROM reservations.seats');
      await db.query('DELETE FROM flights.fares');
      await db.query('DELETE FROM flights.flights');
      await db.query(seed);
      const first = await snapshot();
      await db.query(seed);
      expect(await snapshot()).toEqual(first);
      const statuses = await db.query('SELECT DISTINCT status::text AS s FROM flights.flights');
      expect(statuses.rows.map((r) => r.s).sort()).toEqual([
        'CANCELLED',
        'DELAYED',
        'SCHEDULED',
        'SOLD_OUT',
      ]);
      const cabin = await db.query(
        `SELECT flight_id FROM reservations.seats GROUP BY flight_id, row
         HAVING string_agg(right(label, 1), '' ORDER BY label) <> 'ABCDEF'`,
      );
      expect(cabin.rowCount).toBe(0);
    } finally {
      await db.query('ROLLBACK');
      await db.end();
    }
  });
});
