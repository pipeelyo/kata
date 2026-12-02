# Arquitectura

Resumen del diseño y de las decisiones tal como quedaron implementadas. El análisis completo (escenarios, tácticas, vistas y trazabilidad) está en el [documento de arquitectura](https://pipeelyo.github.io/kata/). Las decisiones, una por una, en [adr/](adr/README.md); las especificaciones, en [../specs/](../specs/README.md).

Los cambios hechos al implementar se resumen en «Diferencias con el documento» y en su sección 10.

## Diseño

Monolito modular hexagonal en un monorepo (pnpm y Turborepo): una API NestJS, un front Angular y Postgres.

```
Angular ──HTTPS (cookies httpOnly)──▶ NestJS ──▶ Postgres (un schema por módulo)
   ▲                                    │  outbox → bus → pg_notify → LISTEN
   └──────────── SSE por vuelo ─────────┘
                                        pg_cron: expira bloqueos y limpia claves
```

| Pieza               | Responsabilidad                                           |
| ------------------- | --------------------------------------------------------- |
| `flights`           | Búsqueda, estado del vuelo y sus candados                 |
| `reservations`      | Asientos, bloqueo, confirmación y ocupación               |
| `identity`, `audit` | Perfiles y roles; registro inmutable de cambios           |
| `platform`          | Sesión, transacciones, outbox, idempotencia y tiempo real |
| `shared/`           | DTOs y tipos de eventos que usan API y front              |

Cada módulo: `domain ← application ← infrastructure / interface`. Los módulos no se importan entre sí: `reservations` define el puerto `FlightGate` y `src/composition` lo conecta con `flights`. `pnpm boundaries` lo verifica en CI.

## Reglas de negocio y cómo se cumplen

- **Bloqueo (5 min):** un solo `UPDATE` condicional (libre o vencido). Cero filas = 409.
- **Un bloqueo por pasajero:** al tomar otro asiento se libera el anterior en la misma transacción; un índice único parcial lo fuerza en la base.
- **Confirmación:** una transacción: clave de idempotencia → vuelo `FOR SHARE` → asiento `HELD` propio y vigente → pago → reserva → eventos.
- **Liberación por administración:** `DELETE /seats/:id/admin-hold`, solo `ADMIN`; libera un bloqueo temporal de cualquiera, nunca una reserva confirmada. Con `POST` retiene una silla libre 5 minutos, sin pasajero.
- **Venta manual:** `POST /seats/:id/admin-sale` deja la silla vendida sin reserva; `DELETE` la desbloquea solo si no tiene reserva. Reutiliza `SeatBooked` y `SeatReleased`.
- **Cambio de estado del vuelo:** `PATCH` solo de `ADMIN` (desde la pantalla «Administrar vuelos»), con `FOR UPDATE`: espera a las confirmaciones en curso.
- **Idempotencia (`Idempotency-Key`):** sin clave, 400; mismo pedido terminado, la respuesta guardada; en curso, 409; pedido distinto, 422. Un job horario borra las de más de 24 h. Los errores no se guardan: un reintento tras un 409 se vuelve a evaluar.
- **Doble venta:** segunda barrera con `UNIQUE(seat_id)` en reservas.
- **Expiración:** `pg_cron` cada 5 s libera los vencidos y escribe el evento y la auditoría en la misma sentencia. Además, un bloqueo vencido ya cuenta como libre.

## Tiempo real

El evento se escribe en el outbox en la misma transacción del cambio; el publicador lo entrega al bus; el hub lo reparte por `pg_notify` a todas las instancias y cada una lo envía por SSE. La entrega es «al menos una vez», por eso los reducers del front son idempotentes. Si el canal cae, el cliente reintenta con espera creciente (hasta 15 s) y refresca cada 4 s; al volver pide el estado completo. Detalle y límites en [ADR-013](adr/ADR-013-tiempo-real.md).

## API

| Ruta                                                    | Qué hace                                                             |
| ------------------------------------------------------- | -------------------------------------------------------------------- |
| `GET /flights?origin&destination&date`                  | Vuelos del día (UTC)                                                 |
| `GET /flights/:id/seats` · `GET /flights/:id/occupancy` | Mapa y conteos                                                       |
| `POST /seats/:id/hold` · `DELETE /seats/:id/hold`       | Bloquear (200/409) y liberar (204)                                   |
| `POST /bookings` + `Idempotency-Key`                    | Confirmar (201/400/409/422)                                          |
| `PATCH /flights/:id/status`                             | Cambiar estado (ADMIN)                                               |
| `GET /events/stream?flightId`                           | SSE: `SeatHeld`, `SeatReleased`, `SeatBooked`, `FlightStatusChanged` |
| `/auth/*`                                               | Sesión con cookies httpOnly y CSRF                                   |

La búsqueda, la ocupación y el stream son públicos; el resto exige sesión. Sin `flightId`, el stream entrega los eventos de todos los vuelos: la lista de búsqueda actualiza estados y sillas disponibles (pide el conteo del vuelo afectado). Contratos completos en [../specs/contracts/](../specs/contracts/rest.md).

## Patrones

Repository, Unit of Work, State (`domain/seat.ts`), Strategy (pago), Factory (código de reserva), Result, Observer (bus de eventos), Adapter (`RealtimeService`) y Facade con signals (`SeatMapStore`). Dónde vive cada uno: [../specs/plan.md](../specs/plan.md).

## Resultados medidos

En local, con dos instancias (2026-12-02): 0 asientos con más de un titular; p95 de 300 ms hasta la pantalla; desfase máximo de 3,98 s con el SSE cortado. Método y cifras en [../specs/results.md](../specs/results.md). La latencia bajo carga (X-3) no se midió.

## Diferencias con el documento

| Tema      | Documento                 | Implementación                            | Motivo                                   |
| --------- | ------------------------- | ----------------------------------------- | ---------------------------------------- |
| Respaldo  | refresco cada 5 s         | cada 4 s                                  | con 5 s exactos el desfase pasaba de 5 s |
| Dashboard | ajusta conteos por evento | vuelve a pedir el conteo ante cada evento | no se desvía con eventos repetidos       |
| Datos     | diagrama de datos         | se conservan las tablas del prototipo     | se corrigió el diagrama                  |

## Límites conocidos

- Un aviso perdido entre instancias con el canal activo no se corrige hasta reconectar o recargar.
- El mapa de asientos no reacciona a un cambio de estado del vuelo; la API responde 409 al intentar bloquear.
- Si el canal SSE muere sin que el navegador reciba error, la pantalla sigue en «En vivo» y no activa el respaldo.
- El dashboard es por vuelo; el diseño visual mostraba un agregado que ni el documento ni los contratos incluyen.
- La búsqueda usa el día en UTC: un vuelo nocturno de Colombia aparece al día siguiente.
- El pago es ficticio y se llama dentro de la transacción; con una pasarela real habría que sacarlo.
- El outbox no tiene política de retención.
- `AUTH_MODE=local` permite correr sin Supabase; la validación de entorno lo rechaza en producción.
- Sin comprobar: `LISTEN/NOTIFY` y `pg_cron` en segundos sobre Supabase, y el despliegue en Cloud Run.
