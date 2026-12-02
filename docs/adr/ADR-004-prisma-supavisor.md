# ADR-004: Prisma sobre Supavisor (modo transaction); migraciones solo desde CI

**Estado:** aceptada

## Contexto

Cloud Run abre y cierra instancias rápido: sin pooler agotaría las conexiones de Postgres. Además, migrar al arrancar la app es peligroso con varias instancias.

## Decisión

La app usa Prisma con `@prisma/adapter-pg` y un pool pequeño (`DB_POOL_MAX`) contra Supavisor en modo transaction (puerto 6543), con un rol propio de mínimo privilegio (`app_rw`). Las migraciones usan la conexión de sesión/directa (`DIRECT_URL`) y se aplican **solo desde el pipeline** con `prisma migrate deploy`, antes de desplegar; nunca al arrancar la aplicación. Las migraciones deben ser compatibles hacia atrás (expand/contract) porque el rollback de Cloud Run no deshace la base.

## Consecuencias

- Pocas conexiones reales aunque escalen las instancias; el rol de la app no puede alterar el esquema.
- Modo transaction no admite `LISTEN/NOTIFY` ni prepared statements de sesión; el outbox usa polling (ADR-007).
- Cambios destructivos requieren varias migraciones separadas en el tiempo.

## Se revisa cuando

Supabase cambie las capacidades de Supavisor, o se pase a una base con conexiones persistentes baratas.
