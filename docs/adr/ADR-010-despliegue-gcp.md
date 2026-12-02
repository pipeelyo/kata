# ADR-010: Despliegue en Cloud Run y Firebase Hosting con Workload Identity Federation

**Estado:** aceptada

## Contexto

Se busca operar poco, pagar por uso y no guardar credenciales de larga vida en CI.

## Decisión

La API se despliega como contenedor en Cloud Run (imagen multi-stage, usuario sin privilegios) y el front en Firebase Hosting. Dos entornos: staging (instancias mínimas 0, segundo proyecto Supabase gratuito) y producción (mínimo 1, para evitar arranques en frío). El pipeline (`deploy.yml`) corre tras CI verde: migra, despliega una revisión sin tráfico, hace health-check, promueve y revierte si falla. GitHub se autentica en GCP por Workload Identity Federation (sin claves JSON); los secretos viven en Secret Manager. Producción exige aprobación.

## Consecuencias

- Escala a cero en staging y despliegues con vuelta atrás rápida de la API.
- El rollback del front es manual y el de la base de datos no existe (ADR-004).
- Dependencia de GCP y de la configuración inicial descrita en `docs/deploy.md`.

## Se revisa cuando

El coste de producción con mínimo 1 no se justifique, o se necesiten recursos que Cloud Run no ofrece (jobs largos, estado local).
