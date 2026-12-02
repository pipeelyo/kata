# ADR-008: Fronteras de arquitectura verificadas en CI

**Estado:** aceptada

## Contexto

Las reglas que solo viven en un documento se rompen. Con varios módulos y capas, hace falta que fallar una regla rompa el build.

## Decisión

`dependency-cruiser` (`backend/.dependency-cruiser.cjs`) impone: un módulo no importa a otro (ni su `index.ts`): se unen en `src/composition` por un puerto, o por eventos; `platform` y `shared-kernel` no conocen módulos; dentro de cada módulo `domain ← application ← infrastructure/interface`, sin frameworks en dominio ni aplicación; el cliente Prisma solo en infraestructura; sin ciclos. `check-schemas` cubre las fronteras de datos (ADR-005). Ambos corren en `pnpm boundaries` y en CI, con tests que prueban que cada violación se detecta.

## Consecuencias

- La arquitectura se defiende sola en cada PR.
- Las reglas son un contrato más que mantener cuando cambie la estructura de carpetas.
- El chequeo de SQL es textual (regex): no detecta SQL armado por concatenación.

## Se revisa cuando

Cambie la estructura de módulos/capas.
