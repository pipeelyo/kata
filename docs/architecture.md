# Arquitectura

Resumen del diseño y de las decisiones tal como quedaron implementadas. El análisis completo (escenarios, tácticas, vistas y trazabilidad) está en el [documento de arquitectura](https://pipeelyo.github.io/kata/). Las decisiones, una por una, en [adr/](adr/README.md); las especificaciones, en [../specs/](../specs/README.md).

Los cambios hechos al implementar se resumen en «Diferencias con el documento» y en su sección 10.

## Diseño

Monolito modular hexagonal en un monorepo (pnpm y Turborepo): una API NestJS, un front Angular y Postgres.

```mermaid
flowchart LR
  subgraph Cliente
    A[Angular<br/>signals y RxJS]
  end
  subgraph Cloud Run
    R[Controladores REST] --> U[Casos de uso y dominio]
    H[RealtimeHub · SSE]
    O[Publicador del outbox]
  end
  subgraph Supabase
    S[Auth]
    P[(Postgres)]
    C[pg_cron]
  end
  A -- "REST (escrituras y consultas)" --> R
  H -- "SSE: SeatHeld, SeatReleased,<br/>SeatBooked, FlightStatusChanged" --> A
  R -- sesión --> S
  U -- "cambio + evento en una transacción" --> P
  P -- eventos pendientes --> O
  O -- pg_notify --> P
  P -- LISTEN --> H
  C -- "expira bloqueos" --> P
```

## Por qué esta arquitectura

- **Monolito modular y no microservicios:** bloquear y confirmar exige cambiar asiento, reserva y evento a la vez. En una sola base es una transacción local; repartido en servicios serían compensaciones y consistencia eventual. Además, es un equipo de una persona y un solo despliegue ([ADR-001](adr/ADR-001-modular-monolith.md)).
- **Hexagonal dentro de cada módulo:** las reglas no dependen de NestJS ni de Prisma. El pago y la autenticación se cambian por otro adaptador (así existe el modo local sin Supabase).
- **Fronteras verificadas en CI:** un módulo no importa a otro ni hace JOINs entre schemas, para poder separar `reservations` si un día necesita escalar solo.
- **Lo que cuesta:** no se puede escalar un módulo por separado.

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
- **Hasta 6 bloqueos por pasajero, de un solo vuelo:** al tomar un asiento de otro vuelo se liberan los anteriores en la misma transacción. El tope lo hace cumplir la API: un candado por pasajero (`pg_advisory_xact_lock`) y luego el conteo, para que dos solicitudes a la vez no lo pasen. Desde el 2026-12-03; antes era un solo asiento, forzado por un índice único.
- **Compra de varios:** `POST /bookings` recibe de 1 a 6 asientos con su pasajero, cobra el total una vez y deja una reserva con código por asiento. Todo o nada.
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

## Decisiones técnicas clave

| Decisión           | Elegido                                                                | Descartado y motivo                                                                                                                                     |
| ------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Canal en vivo      | SSE con refresco de respaldo cada 4 s                                  | WebSocket: el cliente no necesita enviar por el canal (las escrituras son REST) y SSE reconecta solo sobre HTTP ([ADR-013](adr/ADR-013-tiempo-real.md)) |
| Entre instancias   | `LISTEN/NOTIFY` de Postgres                                            | Broker o Redis: otra pieza que operar                                                                                                                   |
| Bloqueo de asiento | `UPDATE` condicional en Postgres                                       | Candado en Redis: sería una segunda fuente de verdad que puede discrepar de la base                                                                     |
| Eventos            | Outbox transaccional                                                   | Publicar tras el `COMMIT`: si el proceso cae, el aviso se pierde                                                                                        |
| Caché              | Ninguna                                                                | Sin una medición que la justifique y con datos que cambian a cada bloqueo ([ADR-011](adr/ADR-011-jobs-sin-redis.md))                                    |
| Persistencia       | Postgres (Supabase) con Prisma; SQL directo donde la condición importa | Solo ORM: el bloqueo necesita una sentencia atómica                                                                                                     |
| Expiración         | `pg_cron` cada 5 s                                                     | Temporizadores en la API: se pierden al reiniciar y se duplican con varias instancias                                                                   |
| Sesión             | Supabase Auth; tokens en cookies httpOnly con CSRF                     | Tokens en `localStorage`: quedan al alcance del JavaScript ([ADR-003](adr/ADR-003-auth-cookies-csrf.md))                                                |
| Backend            | NestJS                                                                 | Express solo: módulos, inyección de dependencias y guards ya resueltos                                                                                  |
| Frontend           | Angular (signals para el estado, RxJS para el canal)                   |                                                                                                                                                         |
| Tipos              | `shared/` usado por API y front                                        | Duplicar DTOs: se desalinean sin aviso                                                                                                                  |
| Monorepo y pruebas | pnpm + Turborepo; vitest                                               |                                                                                                                                                         |

## Patrones

Repository, Unit of Work, State (`domain/seat.ts`), Strategy (pago), Factory (código de reserva), Result, Observer (bus de eventos), Adapter (`RealtimeService`) y Facade con signals (`SeatMapStore`). Dónde vive cada uno: [../specs/plan.md](../specs/plan.md).

## En producción

Desplegado en Cloud Run con Supabase (2026-12-02). Se comprobó que la búsqueda y la ocupación responden sin sesión, que las sillas exigen sesión y que el job `expire-holds` de `pg_cron` corre cada 5 s sin fallos.

## Resultados medidos

En local, con dos instancias (2026-12-02): 0 asientos con más de un titular; p95 de 300 ms hasta la pantalla; desfase máximo de 3,98 s con el SSE cortado. Método y cifras en [../specs/results.md](../specs/results.md). Carga (X-3), en local: p95 de 8,7 ms en lecturas y 22,8 ms en escrituras a 60 solicitudes por segundo. Aplicación desplegada: https://kata-api-741064653110.us-east1.run.app.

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
- La búsqueda, la ocupación y el canal son públicos, con límite de peticiones por minuto pero sin tope de conexiones SSE abiertas.
- Tras un despliegue, las conexiones SSE abiertas mantienen viva la revisión anterior de Cloud Run: conviene recargar las pestañas.
- La lista pide el conteo de sillas de cada vuelo por separado; con mucho tráfico debería venir en la búsqueda.
- La carga (X-3) se midió en local, no en un entorno desplegado.
