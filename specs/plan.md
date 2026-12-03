# Plan técnico

Deriva del [documento de arquitectura](https://pipeelyo.github.io/kata/) sin cambiar sus decisiones.
Datos en [data-model.md](data-model.md); contratos en [contracts/](contracts/).

## Punto de partida

El prototipo base ya cubre las cuatro historias en `backend/`, `frontend/` y `shared/`. Este plan
dice dónde vive cada cosa y qué falta para cumplir las especificaciones.

## Módulos del backend (`backend/src/`)

| Módulo                 | Responsabilidad                                                     | Esquema        |
| ---------------------- | ------------------------------------------------------------------- | -------------- |
| `modules/flights`      | búsqueda, tarifas, estado del vuelo                                 | `flights`      |
| `modules/reservations` | mapa, bloqueo, confirmación, ocupación, expiración                  | `reservations` |
| `modules/identity`     | perfil y rol                                                        | `identity`     |
| `modules/audit`        | registro inmutable de cambios                                       | `audit`        |
| `platform`             | sesión, outbox, eventos en vivo, idempotencia, salud, configuración | `platform`     |

## Patrones (sección 6 del documento)

| Patrón                     | Dónde vive                                                                                                                   |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Hexagonal                  | `application/ports.ts` e `infrastructure/` de cada módulo                                                                    |
| Repository                 | `reservations/infrastructure/prisma-seat.repository.ts`, `adapters.ts`; `flights/infrastructure/prisma-flight.repository.ts` |
| State                      | `reservations/domain/seat.ts`                                                                                                |
| Command y Query            | `reservations/application/` (`hold-seat`, `release-seats`, `confirm-booking`, `queries`); `flights/application/use-cases.ts` |
| Unit of Work               | puerto en `shared-kernel/ports.ts`; `platform/database/transaction-host.ts`                                                  |
| Domain Event y Outbox      | `reservations/application/seat-events.ts`; `platform/events/outbox-event-publisher.ts`, `outbox-poller.ts`                   |
| Observer                   | `platform/events/event-bus.ts`; `platform/realtime/realtime.hub.ts`                                                          |
| Strategy (pago)            | `FakePaymentGateway` en `reservations/infrastructure/adapters.ts`                                                            |
| Factory                    | `reservations/domain/booking-code.ts` (función, no clase)                                                                    |
| Result                     | `shared-kernel/result.ts`; `platform/http/unwrap.ts`                                                                         |
| Guard e Interceptor        | `platform/auth/*.guard.ts`; la idempotencia se resuelve en el caso de uso, no en un interceptor                              |
| DTO compartido             | `shared/src/`                                                                                                                |
| Inyección de dependencias  | `*.module.ts` y tokens de puerto                                                                                             |
| Adapter y Observer (front) | `frontend/src/app/core/realtime.service.ts`                                                                                  |
| Facade y Reducer (front)   | `frontend/src/app/state/`                                                                                                    |
| Interceptor HTTP (front)   | `frontend/src/app/core/api.ts`                                                                                               |

## Decisiones tomadas al planear (2 de diciembre de 2026)

- **Estado del vuelo:** lo cambia `PATCH /flights/:id/status`, solo `ADMIN`. «Agotado» también es manual.
- **Expiración:** `pg_cron`, como dice el documento. Reemplaza el job de la API.
- **Tablas:** se conservan las actuales; en la fase 7 se corrige el diagrama de datos.
- **Respaldo:** refresco cada 4 s (no 5, como dice el documento) para que el desfase quede bajo 5 s.
- **Un bloqueo por pasajero**, boleto solo en pantalla, dashboard con sesión (cambiado: ver abajo).
- Sin sesión se ven la búsqueda, la ocupación y el canal en vivo (cambio del 2026-12-02). Elegir asiento, comprar y administrar exigen sesión.
- Registro público con nombre, correo y contraseña (cambio del 2026-12-02; antes no había registro). La cuenta nueva siempre es `USER`. Sin recuperación de contraseña.
- Pantalla «Administrar vuelos» (solo `ADMIN`) para cambiar el estado (añadida el 2026-12-02; antes solo por la API).
- Dentro de cada vuelo, el `ADMIN` ve las sillas y libera bloqueos ajenos (`DELETE /seats/:id/admin-hold`, auditado). También puede dejar una silla libre esperando pago (`POST`, sin pasajero, 5 minutos). El 2026-12-02 se añadió la venta manual (`POST /seats/:id/admin-sale`): sin pasajero ni reserva, y el `ADMIN` puede deshacerla (`DELETE`). Las compras de pasajeros no se anulan.

- **Varios asientos por compra (2026-12-03):** hasta 6 de un mismo vuelo, un nombre por asiento y un
  solo pago; reemplaza «un bloqueo por pasajero». Se retira el índice único de `held_by` (el tope pasa
  a la API con un candado por pasajero) y la reserva pasa a ser única por (`user_id`,
  `idempotency_key`, `seat_id`).

## Cambios pendientes sobre el prototipo

1. **Un bloqueo por pasajero.** Índice único parcial en `seats(held_by)` con `status = 'HELD'`.
   `HoldSeat` libera el anterior (y emite `SeatReleased`) y toma el nuevo en la misma transacción; si
   el nuevo falla, se revierte todo.
2. **409 con la clave en curso.** `pg_try_advisory_xact_lock` sobre ámbito y clave al reclamarla: si
   no se obtiene, 409. Límite: mientras está en curso, un pedido distinto también recibe 409 (y 422 al
   reintentar).
3. **Expiración con `pg_cron`.** Una función SQL, cada 5 s, libera los vencidos y escribe en la misma
   sentencia el evento en `platform.outbox_events` y el registro en `audit.events` (sin esto, la
   liberación quedaría sin auditar, S-2). Es una excepción declarada a «un módulo, un esquema»: vive
   solo en la migración. Se retiran `hold-expiry.job.ts`, `ExpireHolds` y `EXPIRE_POLL_MS`.
4. **Limpieza de claves** de más de 24 h, también con `pg_cron`.
5. **Fronteras (M-1).** El adaptador de `flights` sale de `reservations` a una carpeta de composición
   fuera de los módulos, y la regla de lint prohíbe también importar el `index.ts` de otro módulo.
6. **Front** con los diseños de `stitch_flight_booking_ux_prototype/`.
7. **Un solo comando** para levantar todo en local.

## Entornos

|                          | Local                                                           | Producción (documento)                 |
| ------------------------ | --------------------------------------------------------------- | -------------------------------------- |
| Base                     | `docker-compose` con Postgres 17 + `pg_cron` y datos de ejemplo | Supabase (`pg_cron` activado)          |
| API                      | Node                                                            | Cloud Run `us-east1`, 1 a 3 instancias |
| Front                    | `ng serve`                                                      | El mismo Cloud Run (mismo origen)      |
| Sesión                   | `AUTH_MODE=local` (rechazado en producción)                     | Supabase Auth                          |
| Eventos entre instancias | `LISTEN/NOTIFY`                                                 | `LISTEN/NOTIFY` por conexión de sesión |

Staging (preparado en el pipeline, no activado): Cloud Run de 0 a 2 instancias y un proyecto gratuito de Supabase.

## Por verificar

- Que la conexión de sesión de Supabase permita `LISTEN/NOTIFY` y cuántas admite el plan.
- Que la versión de `pg_cron` de Supabase y la local admitan intervalos en segundos.
