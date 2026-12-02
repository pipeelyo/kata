# ADR-007: Outbox transaccional y bus en memoria detrás de una interfaz

**Estado:** aceptada

## Contexto

Los módulos deben reaccionar a eventos de otros sin acoplarse, y sin perder eventos si el proceso cae justo después de confirmar la transacción.

## Decisión

Los eventos de dominio se insertan en `platform.outbox_events` en la misma transacción del cambio (Unit of Work con `AsyncLocalStorage`). Un `OutboxPoller` los publica en un `EventBus` (implementación en memoria tras una interfaz) con `FOR UPDATE SKIP LOCKED`, reintentos y entrega _at-least-once_; por eso los manejadores deben ser idempotentes. Los manejadores críticos (auditoría) corren dentro de la transacción.

## Consecuencias

- No se pierden eventos; varias instancias pueden consumir en paralelo sin duplicar trabajo.
- Latencia de hasta `OUTBOX_POLL_MS` en los manejadores asíncronos.
- La tabla crece: falta una política de retención (pg_cron, ver ADR-011).
- Los eventos llegan a las demás instancias por `LISTEN/NOTIFY` (ADR-013).
- Cambiar el bus por una cola externa solo toca el adaptador.

## Se revisa cuando

El volumen de eventos o la latencia exija un broker (Pub/Sub, etc.) o se necesite entrega a servicios externos.
