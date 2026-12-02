# ADR-005: Un schema de Postgres por módulo, sin JOINs entre ellos

**Estado:** aceptada

## Contexto

Compartir tablas entre módulos crea acoplamiento invisible que impide extraerlos después.

## Decisión

Cada módulo es dueño de su propio schema (`identity`, `audit`; `platform` para infraestructura transversal) con `multiSchema` de Prisma. Prohibido: FKs, relaciones Prisma, JOINs o SQL que crucen schemas de módulos distintos. Los datos de otro módulo se obtienen por su API pública o por eventos, y se guarda el identificador, no una FK. `scripts/check-schemas.mjs` lo verifica en CI.

## Consecuencias

- Cada módulo se puede mover a otra base sin reescribir consultas.
- Se pierde la integridad referencial entre módulos: hay que tolerar datos huérfanos y consistencia eventual.
- Las consultas que combinan módulos requieren composición en código o proyecciones propias.

## Se revisa cuando

Las lecturas combinadas entre módulos sean tan frecuentes que justifiquen proyecciones/vistas de lectura dedicadas.
