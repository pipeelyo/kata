// X-3 (latencia bajo carga) con k6 contra DOS instancias ya arriba: ~50 lecturas/s + ~10 escrituras/s.
/* global __ENV -- variables de entorno que inyecta k6 */
//   k6 run -e PASS=<LOCAL_AUTH_PASSWORD> -e FLIGHT=<vuelo de carga> -e READ=<vuelo del seed> backend/scripts/x3-carga.js
// El vuelo de carga necesita 450 asientos libres: cada escritura confirmada consume uno.
import http from 'k6/http';
import { check, sleep, fail } from 'k6';
import exec from 'k6/execution';

const BASES = [__ENV.API_A || 'http://localhost:8081', __ENV.API_B || 'http://localhost:8082'];
const USERS = ['ana', 'beto', 'admin'];
const PER_USER = 150;
const DURATION = '2m';
const NAMES = ['busqueda', 'ocupacion', 'mapa', 'bloquear', 'liberar', 'confirmar'];

export const options = {
  scenarios: {
    lecturas: {
      executor: 'constant-arrival-rate',
      rate: 50,
      timeUnit: '1s',
      duration: DURATION,
      preAllocatedVUs: 50,
      exec: 'leer',
    },
    escrituras: {
      executor: 'constant-vus',
      vus: USERS.length,
      duration: DURATION,
      exec: 'escribir',
    },
  },
  summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max', 'count'],
  thresholds: {
    'http_req_duration{tipo:lectura}': ['p(95)<150'],
    'http_req_duration{tipo:escritura}': ['p(95)<400'],
    ...Object.fromEntries(NAMES.map((n) => [`http_req_duration{name:${n}}`, ['max>=0']])),
    checks: ['rate==1'],
  },
};

export function setup() {
  const sessions = USERS.map((user) => {
    const jar = http.cookieJar();
    jar.clear(BASES[0]);
    const csrf = http.get(`${BASES[0]}/api/auth/csrf`).json('csrfToken');
    const res = http.post(
      `${BASES[0]}/api/auth/login`,
      JSON.stringify({ email: `${user}@local.test`, password: __ENV.PASS }),
      { headers: { 'content-type': 'application/json', 'x-csrf-token': csrf } },
    );
    if (res.status !== 200) fail(`login ${user}: ${res.status}`);
    const cookies = jar.cookiesForURL(`${BASES[0]}/api/`);
    return {
      csrf,
      cookie: Object.entries(cookies)
        .map(([k, v]) => `${k}=${v[0]}`)
        .join('; '),
    };
  });
  const head = { headers: { cookie: sessions[0].cookie } };
  const seats = http.get(`${BASES[0]}/api/flights/${__ENV.FLIGHT}/seats`, head).json();
  if (seats.length < PER_USER * USERS.length) fail('faltan asientos en el vuelo de carga');
  const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  return { sessions, seats: seats.map((s) => s.id), date };
}

const params = (session, tipo, name, extra = {}) => ({
  headers: {
    cookie: session.cookie,
    'x-csrf-token': session.csrf,
    'content-type': 'application/json',
    ...extra,
  },
  tags: { tipo, name },
});

export function leer({ sessions, date }) {
  const base = BASES[exec.scenario.iterationInTest % 2];
  const turn = exec.scenario.iterationInTest % 4;
  const [name, path] =
    turn < 2
      ? ['busqueda', `/flights?origin=BOG&destination=MDE&date=${date}`]
      : turn === 2
        ? ['ocupacion', `/flights/${__ENV.READ}/occupancy`]
        : ['mapa', `/flights/${__ENV.READ}/seats`];
  const res = http.get(`${base}/api${path}`, params(sessions[0], 'lectura', name));
  check(res, { [`${name} 200`]: (r) => r.status === 200 });
}

export function escribir({ sessions, seats }) {
  const started = Date.now();
  const user = exec.vu.idInTest % USERS.length;
  const n = exec.vu.iterationInScenario;
  if (n >= PER_USER) return sleep(1);
  // Cada usuario tiene su bloque de asientos: así nunca compiten entre sí.
  const seat = seats[user * PER_USER + n];
  const s = sessions[user];
  const base = BASES[n % 2];
  const url = `${base}/api/seats/${seat}/hold`;
  const hold = () => http.post(url, null, params(s, 'escritura', 'bloquear'));
  check(hold(), { 'bloquear 200': (r) => r.status === 200 });
  check(http.del(url, null, params(s, 'escritura', 'liberar')), {
    'liberar 204': (r) => r.status === 204,
  });
  check(hold(), { 'bloquear 200': (r) => r.status === 200 });
  const booking = JSON.stringify({
    passengers: [{ seatId: seat, passengerName: 'Carga' }],
    paymentToken: 'tok_ok',
  });
  const key = `x3-${started}-${user}-${n}`;
  check(
    http.post(
      `${base}/api/bookings`,
      booking,
      params(s, 'escritura', 'confirmar', { 'idempotency-key': key }),
    ),
    { 'confirmar 201': (r) => r.status === 201 },
  );
  sleep(Math.max(0, 1.2 - (Date.now() - started) / 1000));
}
