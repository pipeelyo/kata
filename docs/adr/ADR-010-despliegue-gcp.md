# ADR-010: Despliegue en Cloud Run con Workload Identity Federation

**Estado:** aceptada

## Contexto

Se busca operar poco, pagar por uso y no guardar credenciales de larga vida en CI.

## Decisión

La API y el front se despliegan en un solo contenedor de Cloud Run (imagen multi-stage, usuario sin privilegios): la API bajo `/api` y el build de Angular en el mismo origen. Firebase Hosting solo redirige la dirección anterior.

Cambio de 2026-12-02: antes el front salía de Firebase Hosting. En dominios distintos las cookies eran de terceros y Safari (todo iPhone) las bloqueaba, así que el login fallaba con «Token CSRF inválido». Dos entornos: staging (instancias mínimas 0, segundo proyecto Supabase gratuito) y producción (mínimo 1, para evitar arranques en frío). Staging está preparado en el pipeline, pero no activado: hoy solo existe producción. El pipeline (`deploy.yml`) corre tras CI verde: migra, despliega una revisión sin tráfico, hace health-check, promueve y revierte si falla. GitHub se autentica en GCP por Workload Identity Federation (sin claves JSON); los secretos viven en Secret Manager. Producción exige aprobación.

## Consecuencias

- Escala a cero en staging y despliegues con vuelta atrás rápida de la API.
- Front y API se publican y revierten juntos; el front ya no sale de una CDN.
- El rollback de la redirección es manual y el de la base de datos no existe (ADR-004).
- Dependencia de GCP y de la configuración inicial descrita en `docs/deploy.md`.

## Se revisa cuando

El coste de producción con mínimo 1 no se justifique, o se necesiten recursos que Cloud Run no ofrece (jobs largos, estado local).
