# Arquitectura

Monolito modular hexagonal: una API NestJS, un front Angular y Postgres. Las reglas base están en [adr/](adr/README.md).

```
Angular ──HTTPS (cookies httpOnly)──▶ NestJS ──▶ Postgres (un schema por módulo)
   ▲                                    │  outbox → bus → pg_notify → LISTEN
   └──────────── SSE por vuelo ─────────┘
```

## Módulos

| Pieza               | Responsabilidad                                           |
| ------------------- | --------------------------------------------------------- |
| `flights`           | Búsqueda, estado del vuelo y sus candados                 |
| `reservations`      | Asientos, bloqueo, confirmación, ocupación, expiración    |
| `identity`, `audit` | Perfiles y roles; registro inmutable de cambios           |
| `platform`          | Sesión, transacciones, outbox, idempotencia y tiempo real |

Cada módulo: `domain ← application ← infrastructure / interface`. `reservations` define el puerto `FlightGate` y `src/composition` lo conecta con `flights`.

## Reglas de negocio y cómo se cumplen

- **Bloqueo (5 min):** un solo `UPDATE` condicional (libre o vencido). Cero filas = 409.
- **Confirmación:** una transacción: clave de idempotencia → vuelo `FOR SHARE` → asiento `HELD` propio y vigente → pago → reserva → eventos.
- **Cambio de estado del vuelo:** `FOR UPDATE`, así espera a las confirmaciones en curso.
- **Idempotencia:** clave por usuario en `platform.idempotency_keys`, insertada dentro de la transacción: un duplicado simultáneo espera y recibe la misma respuesta. Misma clave con otro pedido = 422. Los errores no se guardan: un reintento tras un 409 vuelve a evaluarse.
- **Doble venta:** segunda barrera con `UNIQUE(seat_id)` en reservas.
- **Expiración:** job de la API cada 5 s; además, un bloqueo vencido ya cuenta como libre en lecturas y bloqueos.

## Tiempo real

El evento se escribe en el outbox en la misma transacción del cambio; el publicador lo entrega al bus; el hub lo reparte por `pg_notify` a todas las instancias y cada una lo envía por SSE. Entrega "al menos una vez": los reducers del front son idempotentes. Si el canal cae, el cliente reintenta con espera creciente y refresca cada 5 s; al reconectar vuelve a pedir el estado completo.

## API

| Ruta                                                    | Qué hace                                                             |
| ------------------------------------------------------- | -------------------------------------------------------------------- |
| `GET /flights?origin&destination&date`                  | Vuelos del día (UTC)                                                 |
| `GET /flights/:id/seats` · `GET /flights/:id/occupancy` | Mapa y conteos                                                       |
| `POST /seats/:id/hold` · `DELETE /seats/:id/hold`       | Bloquear (200/409) y liberar (204)                                   |
| `POST /bookings` + `Idempotency-Key`                    | Confirmar (201/409/422)                                              |
| `PATCH /flights/:id/status`                             | Cambiar estado (ADMIN)                                               |
| `GET /events/stream?flightId`                           | SSE: `SeatHeld`, `SeatReleased`, `SeatBooked`, `FlightStatusChanged` |
| `/auth/*`                                               | Sesión con cookies httpOnly y CSRF                                   |

Sin `flightId`, el stream entrega solo `FlightStatusChanged`: lo usa la lista de búsqueda, que muestra varios vuelos.

## Patrones

Repository, Unit of Work, State (`domain/seat.ts`), Strategy (`PaymentGateway`), Factory (`booking-code.ts`), Result, Observer (bus de eventos) y Facade con signals (`SeatMapStore`).

## Decisiones y límites

- Job en la API y no `pg_cron`: la liberación debe emitir eventos por el mismo outbox y funciona igual en local.
- El dashboard vuelve a pedir el conteo ante cada evento en lugar de sumar y restar: no se desvía con eventos repetidos.
- `AUTH_MODE=local` permite correr sin Supabase; la validación de entorno lo rechaza en producción.
- El pago ficticio se llama dentro de la transacción; con una pasarela real habría que sacarlo.
- Sin medir: latencia bajo carga y propagación entre dos instancias.
- La clave de idempotencia aún no tiene limpieza a las 24 h, ni el outbox retención.
