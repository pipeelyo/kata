// X-1 (concurrencia) y X-2 (propagación entre instancias) contra DOS instancias de la API ya arriba.
//   node --env-file=.env.local scripts/experimentos.mjs   (RATE_LIMIT_PER_MIN alto en las instancias)
// Usa los asientos libres de un vuelo del seed y suelta lo que bloquea.
import assert from 'node:assert/strict';
import pg from 'pg';

const A = process.env.API_A ?? 'http://localhost:8081';
const B = process.env.API_B ?? 'http://localhost:8082';
const SEATS = 20;

async function login(base, email) {
  const jar = new Map();
  const call = async (method, path, body, to = base) => {
    const res = await fetch(`${to}/api${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
        'x-csrf-token': call.csrf ?? '',
      },
      body: body && JSON.stringify(body),
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    return res;
  };
  call.csrf = (await (await call('GET', '/auth/csrf')).json()).csrfToken;
  const res = await call('POST', '/auth/login', {
    email,
    password: process.env.LOCAL_AUTH_PASSWORD,
  });
  assert.equal(res.status, 200, `login ${email}`);
  call.cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  return call;
}

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const { rows } = await db.query(
  `SELECT id, flight_id FROM reservations.seats WHERE status = 'AVAILABLE' AND flight_id = (
     SELECT flight_id FROM reservations.seats
     WHERE status = 'AVAILABLE' GROUP BY flight_id ORDER BY count(*) DESC LIMIT 1
   ) LIMIT $1`,
  [SEATS],
);
assert.equal(rows.length, SEATS, 'faltan asientos libres: vuelve a ejecutar db:setup');
const flightId = rows[0].flight_id;
const users = [await login(A, 'ana@local.test'), await login(A, 'beto@local.test')];

// X-1: 20 solicitudes simultáneas por asiento, repartidas entre las dos instancias.
const codes = {};
let multiHolder = 0;
let badRounds = 0;
for (const { id } of rows) {
  const { since } = (await db.query('SELECT now() AS since')).rows[0];
  const res = await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      users[i % 2]('POST', `/seats/${id}/hold`, undefined, i % 4 < 2 ? A : B),
    ),
  );
  for (const r of res) codes[r.status] = (codes[r.status] ?? 0) + 1;
  if (res.filter((r) => r.status === 200).length !== 1) badRounds++;
  // Cada bloqueo aceptado deja un SeatHeld en el outbox: más de uno serían dos titulares.
  const events = await db.query(
    `SELECT count(*)::int AS n FROM platform.outbox_events
     WHERE type = 'SeatHeld' AND aggregate_id::text = $1 AND occurred_at >= $2::timestamptz - interval '50 milliseconds'`,
    [id, since],
  );
  if (events.rows[0].n > 1) multiHolder++;
}
console.log('X-1', {
  asientos: SEATS,
  solicitudes: SEATS * 20,
  codes,
  rondasSinUnUnico200: badRounds,
  asientosConMasDeUnTitular: multiHolder,
});
const [ana, beto] = users;
for (const u of users) for (const { id } of rows) await u('DELETE', `/seats/${id}/hold`);

// X-2: se bloquea en A y se mide hasta que el cliente SSE conectado a B recibe el evento.
const stream = await fetch(`${B}/api/events/stream?flightId=${flightId}`, {
  headers: { cookie: beto.cookie() },
});
assert.equal(stream.status, 200);
const waiting = new Map();
void (async () => {
  let buffer = '';
  for await (const chunk of stream.body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk;
    const parts = buffer.split('\n\n');
    buffer = parts.pop();
    for (const part of parts) {
      const data = part.split('\n').find((l) => l.startsWith('data: {'));
      if (!data) continue;
      const e = JSON.parse(data.slice(6));
      if (e.type === 'SeatHeld') waiting.get(e.seatId)?.(performance.now());
    }
  }
})().catch(() => undefined);

const times = [];
for (let i = 0; i < 100; i++) {
  const { id } = rows[i % SEATS];
  const arrived = new Promise((resolve, reject) => {
    waiting.set(id, resolve);
    setTimeout(() => reject(new Error('sin evento en 10 s')), 10_000).unref();
  });
  const t0 = performance.now();
  assert.equal((await ana('POST', `/seats/${id}/hold`)).status, 200);
  times.push((await arrived) - t0);
  await ana('DELETE', `/seats/${id}/hold`);
  await new Promise((r) => setTimeout(r, 50 + Math.random() * 300)); // no sincronizar con el outbox
}
times.sort((a, b) => a - b);
const pct = (p) => Math.round(times[Math.ceil(p * times.length) - 1]);
console.log('X-2 propagación A→B (petición enviada → evento recibido, ms)', {
  n: times.length,
  p50: pct(0.5),
  p95: pct(0.95),
  max: pct(1),
});
await stream.body.cancel().catch(() => undefined);
await db.end();
process.exit(badRounds || multiHolder ? 1 : 0);
