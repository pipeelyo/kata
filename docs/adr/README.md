# Decisiones de arquitectura (ADR)

Cada ADR sigue el formato _Contexto / Decisión / Consecuencias / Se revisa cuando_.

| #   | Decisión                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------- |
| 001 | [Monolito modular en un monorepo](./ADR-001-modular-monolith.md)                                           |
| 002 | [Todo el acceso a datos pasa por NestJS](./ADR-002-todo-por-nest.md)                                       |
| 003 | [Autenticación: Supabase Auth detrás de Nest con cookies httpOnly y CSRF](./ADR-003-auth-cookies-csrf.md)  |
| 004 | [Prisma sobre Supavisor (modo transaction); migraciones solo desde CI](./ADR-004-prisma-supavisor.md)      |
| 005 | [Un schema de Postgres por módulo, sin JOINs entre ellos](./ADR-005-schema-por-modulo.md)                  |
| 006 | [Auditoría inmutable escrita en la misma transacción](./ADR-006-auditoria-append-only.md)                  |
| 007 | [Outbox transaccional y bus en memoria detrás de una interfaz](./ADR-007-outbox-bus.md)                    |
| 008 | [Fronteras de arquitectura verificadas en CI](./ADR-008-fronteras-ci.md)                                   |
| 009 | [Patrones de código: puertos y adaptadores, CQRS ligero, Result, idempotencia](./ADR-009-patrones.md)      |
| 010 | [Despliegue en Cloud Run y Firebase Hosting con Workload Identity Federation](./ADR-010-despliegue-gcp.md) |
| 011 | [Tareas en segundo plano con pg_cron; sin Redis ni caché](./ADR-011-jobs-sin-redis.md)                     |
| 012 | [Observabilidad y seguridad como base obligatoria](./ADR-012-observabilidad-seguridad.md)                  |
| 013 | [Tiempo real: SSE, LISTEN/NOTIFY y refresco de respaldo](./ADR-013-tiempo-real.md)                         |
