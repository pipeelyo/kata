# ADR-001: Monolito modular en un monorepo

**Estado:** aceptada

## Contexto

Un equipo pequeño necesita entregar rápido sin pagar el coste operativo de los microservicios (red, despliegues múltiples, consistencia distribuida), pero sin que el código se convierta en una bola de barro.

## Decisión

Un único despliegue NestJS (`apps/api`) organizado en módulos de negocio aislados, más un front (`apps/web`) y paquetes compartidos (`packages/*`) en un monorepo pnpm + Turborepo. Cada módulo es una unidad que podría extraerse a futuro: solo habla con los demás por su API pública o por eventos (ver ADR-008). La base no incluye módulos de negocio; `identity` y `audit` son los únicos y existen por necesidad de la plataforma.

## Consecuencias

- Un solo artefacto que desplegar, depurar y versionar; transacciones locales entre módulos vía eventos en la misma base.
- La disciplina de fronteras no la impone el lenguaje: la hace cumplir CI (ADR-008).
- Un módulo no se puede escalar por separado.

## Se revisa cuando

Un módulo necesite escalar o desplegarse con un ritmo muy distinto al resto, o el equipo crezca hasta que los despliegues conjuntos sean un cuello de botella.
