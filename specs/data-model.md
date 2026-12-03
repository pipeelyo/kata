# Modelo de datos

Fuente ejecutable: `backend/prisma/schema.prisma` y sus migraciones. Un esquema por módulo, sin llaves
foráneas ni JOINs entre esquemas (las referencias van por valor).

| Tabla                             | Columnas principales                                                                                                                    | Reglas                                                                                                                               |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `flights.flights`                 | `id`, `code`, `origin`, `destination`, `departs_at`, `arrives_at`, `status`                                                             | estado: `SCHEDULED`, `DELAYED`, `CANCELLED`, `SOLD_OUT`; índice (`origin`, `destination`, `departs_at`)                              |
| `flights.fares`                   | `id`, `flight_id`, `cabin`, `amount`, `currency`                                                                                        | llave foránea a `flights`                                                                                                            |
| `reservations.seats`              | `id`, `flight_id`, `label`, `row`, `status`, `held_by`, `held_until`                                                                    | estado: `AVAILABLE`, `HELD`, `BOOKED`; único (`flight_id`, `label`); máximo 6 `HELD` vigentes por `held_by` (lo hace cumplir la API) |
| `reservations.bookings`           | `id`, `code`, `flight_id`, `seat_id`, `user_id`, `idempotency_key`, `passenger_name`, `payment_ref`, `amount`, `currency`, `created_at` | únicos: `code`, `seat_id`, (`user_id`, `idempotency_key`, `seat_id`)                                                                 |
| `platform.idempotency_keys`       | `scope`, `key`, `request_hash`, `status`, `response`, `created_at`                                                                      | llave (`scope`, `key`); `scope` = ruta y usuario; se borra a las 24 h                                                                |
| `platform.outbox_events` (outbox) | `id`, `aggregate_type`, `aggregate_id`, `type`, `payload`, `actor_id`, `request_id`, `occurred_at`, `published_at`, `attempts`          | se escribe en la transacción del cambio                                                                                              |
| `audit.events`                    | `id`, `actor_id`, `action`, `entity_type`, `entity_id`, `occurred_at`, `before`, `after`, `request_id`                                  | solo inserción para el rol de la app                                                                                                 |
| `identity.profiles`               | `id` (el `sub` del JWT), `email`, `display_name`, `role`, `created_at`, `updated_at`                                                    | roles: `ADMIN`, `USER`                                                                                                               |

## Estados de un asiento

`AVAILABLE` → `HELD` → `BOOKED`, o `HELD` → `AVAILABLE` (liberado o vencido). Un `HELD` vencido se
trata como libre aunque aún no se haya limpiado. `BOOKED` con reserva es permanente.
Un `BOOKED` sin reserva es una venta manual del administrador, que puede devolverlo a `AVAILABLE`.
