# ADR-011: Tareas en segundo plano con pg_cron; sin Redis ni caché

**Estado:** aceptada

## Contexto

Hay tres tareas programadas (expirar bloqueos, borrar claves de idempotencia y el historial de cron) y ningún problema de rendimiento medido que justifique más infraestructura.

## Decisión

No se incluye Redis ni capa de caché. Las tareas programadas usan `pg_cron` en la base; `pgmq` (colas) solo se añadirá si aparecen tareas diferidas. La función que expira bloqueos escribe en `reservations`, `platform.outbox_events` y `audit.events`: es la única excepción a «un módulo, un schema» (ADR-005) y vive en la migración.

## Consecuencias

- Una pieza menos que operar y pagar; las colas comparten transacción y respaldo con los datos.
- Postgres soporta menos rendimiento de cola que un broker dedicado.
- Sin caché, cada lectura va a la base; se resuelve con índices y consultas antes que con infraestructura.

## Se revisa cuando

Una medición real muestre latencia o carga en la base que un caché resolvería, o las colas superen lo razonable para Postgres.
