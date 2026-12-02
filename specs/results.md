# Resultados de los experimentos

Medido el **2026-12-02** en **local** (no en staging ni Cloud Run): Apple M2, Node 24.22, Postgres 17
con pg_cron en Docker, **dos instancias** de la API sobre la misma base, `OUTBOX_POLL_MS=300`,
límite de peticiones subido para no medir el rate limit.

Cómo repetirlo, con las dos instancias en `:8081` y `:8082` (`ENV_FILE=.env.local PORT=808x
RATE_LIMIT_PER_MIN=100000 node dist/main.js`, desde `backend/`):

```bash
node --env-file=.env.local scripts/experimentos.mjs
```

## X-1 · Concurrencia de bloqueo

| Métrica                                                              | Resultado                |
| -------------------------------------------------------------------- | ------------------------ |
| Solicitudes (20 asientos × 20 a la vez, repartidas entre instancias) | 400                      |
| Respuestas                                                           | 20 × `200` y 380 × `409` |
| Asientos sin exactamente un `200`                                    | 0                        |
| Asientos con más de un titular                                       | **0**                    |

Por HTTP participan 2 usuarios de demostración. Con 20 pasajeros distintos por asiento lo cubre
`backend/test/x1-concurrencia.e2e.spec.ts` (10 asientos, llamando al caso de uso).

## X-2 · Propagación y respaldo

| Métrica                                                             | n   | p50      | p95        | máx.         |
| ------------------------------------------------------------------- | --- | -------- | ---------- | ------------ |
| Instancia A → cliente SSE en B (petición enviada → evento recibido) | 100 | 186 ms   | **315 ms** | 328 ms       |
| Instancia B → mapa en navegador conectado a A (→ pantalla)          | 30  | 174 ms   | **300 ms** | 310 ms       |
| SSE cortado: cambio → pantalla                                      | 30  | 1 972 ms | 3 711 ms   | **3 983 ms** |

- El primer dato es de la última de cuatro ejecuciones; las otras tres dieron p95 de 303 a 311 ms.
- Se mide desde que sale la petición, no desde el commit: el valor real desde el commit es menor.
- Navegador: panel integrado de la app de escritorio, front servido por `ng serve`. El canal se cortó
  con un proxy temporal que cierra el SSE y responde 503 a los reintentos.
- Al restaurar el canal volvió a «En vivo» en 6,6 s (una medición; la espera entre reintentos llega a
  15 s).
- Reinicio de la instancia del navegador (una medición): pasó a refresco al instante y volvió a «En
  vivo» unos 3 s después de que la instancia respondiera.
- La lista de vuelos y el dashboard reaccionaron sin recargar a un cambio de estado y a un bloqueo
  hechos en la otra instancia (observado, sin cronometrar).

### Hallazgos

- **Corregido:** con un canal SSE abierto, la instancia no terminaba de apagarse
  (`backend/test/apagado.e2e.spec.ts`).
- **Abierto:** si la conexión muere sin que el navegador reciba error (visto con el proxy de
  desarrollo), la pantalla sigue en «En vivo» y no se activa el respaldo.

## X-3 · Latencia bajo carga

k6, 2 minutos, dos instancias locales, `DB_POOL_MAX` y `OUTBOX_POLL_MS` de `.env.local.example`.

| Tipo       | Solicitudes  | p50     | p95         | p99     | Errores | Meta p95 |
| ---------- | ------------ | ------- | ----------- | ------- | ------- | -------- |
| Lecturas   | 6.001 (50/s) | 5,6 ms  | **8,7 ms**  | 11,4 ms | 0       | ≤ 150 ms |
| Escrituras | 1.200 (10/s) | 11,7 ms | **22,8 ms** | 26,4 ms | 0       | ≤ 400 ms |

Para repetirlo, con las dos instancias arriba y un vuelo temporal con 450 asientos libres:

```bash
k6 run -e PASS=<LOCAL_AUTH_PASSWORD> -e FLIGHT=<id> -e READ=<id de un vuelo del seed> backend/scripts/x3-carga.js
```

Sin latencia de red: API y base en el mismo equipo. **Muestra en producción** (solo lecturas, 3/s,
60 s): 180 respuestas sin errores, p50 118 ms, p95 185 ms desde el equipo del autor, con la red
incluida; por encima de 150 ms vista desde el cliente. No equivale a X-3.

## Repetición de X-1 y X-2

El 2026-12-02, con el código actual: X-1 igual (20 × `200`, 380 × `409`, 0 asientos con dos
titulares) y X-2 A → B con p50 179 ms, p95 310 ms y máximo 329 ms (n = 100).
