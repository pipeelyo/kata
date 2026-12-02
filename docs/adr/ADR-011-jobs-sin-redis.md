# ADR-011: Tareas en segundo plano con pgmq + pg_cron; sin Redis ni caché

**Estado:** aceptada

## Contexto

No hay hoy trabajos en segundo plano ni problemas de rendimiento que justifiquen más infraestructura.

## Decisión

No se incluye Redis ni capa de caché. Cuando aparezcan tareas diferidas o programadas se usarán `pgmq` (colas) y `pg_cron` (programación) dentro de Supabase, incluida la retención del outbox. Hasta entonces, nada: no se añade infraestructura por adelantado.

## Consecuencias

- Una pieza menos que operar y pagar; las colas comparten transacción y respaldo con los datos.
- Postgres soporta menos rendimiento de cola que un broker dedicado.
- Sin caché, cada lectura va a la base; se resuelve con índices y consultas antes que con infraestructura.

## Se revisa cuando

Una medición real muestre latencia o carga en la base que un caché resolvería, o las colas superen lo razonable para Postgres.
