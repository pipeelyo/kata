# Despliegue

Flujo (`.github/workflows/deploy.yml`): CI verde en `main` → **staging** automático (hoy no activado) → **production** con aprobación manual.

Un push a `main` que solo toca `presentacion/`, `docs/`, `specs/` o archivos `.md` no corre CI ni despliega; la presentación se publica con su propio flujo (`pages.yml`).

Por entorno, en este orden: imagen → `prisma migrate deploy` → revisión nueva en Cloud Run **sin tráfico** → health-check (`/health`, `/ready`) → 100 % del tráfico → health-check final (rollback a la revisión anterior si falla) → redirección en Firebase Hosting.

La imagen lleva el front: la web y la API (`/api`) comparten origen. La dirección de la app es la de Cloud Run (`API_URL`); `WEB_URL` es la dirección anterior de Firebase, que redirige a ella.

Si la candidata falla, el tráfico nunca salió de la revisión vigente. **Las migraciones deben ser compatibles hacia atrás** (expand/contract): el rollback cambia de revisión, no deshace la base de datos.

## Configuración única (por proyecto GCP)

**Atajo:** `PROJECT=<id> ./scripts/gcp-setup.sh` hace todo lo de esta sección (idempotente, sin secretos) y `./scripts/gcp-secrets.sh staging|production` crea los secretos de cada entorno sin que pasen por el historial. Lo de abajo es el detalle manual equivalente.

```bash
PROJECT=<id-del-proyecto>; REPO=pipeelyo/kata; POOL=github
gcloud iam workload-identity-pools create $POOL --project $PROJECT --location global
gcloud iam workload-identity-pools providers create-oidc $POOL --project $PROJECT --location global \
  --workload-identity-pool $POOL --issuer-uri https://token.actions.githubusercontent.com \
  --attribute-mapping 'google.subject=assertion.sub,attribute.repository=assertion.repository' \
  --attribute-condition "assertion.repository == '$REPO'"
gcloud iam service-accounts create deployer --project $PROJECT
gcloud iam service-accounts add-iam-policy-binding deployer@$PROJECT.iam.gserviceaccount.com \
  --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/projects/$(gcloud projects describe $PROJECT --format='value(projectNumber)')/locations/global/workloadIdentityPools/$POOL/attribute.repository/$REPO"
```

Roles del service account `deployer`: `run.admin`, `artifactregistry.writer`, `iam.serviceAccountUser` (sobre la cuenta de ejecución de Cloud Run) y `firebasehosting.admin`. La cuenta de ejecución de Cloud Run necesita `secretmanager.secretAccessor`.

Crea también: repositorio de Artifact Registry (Docker), los tres secretos en Secret Manager (`DATABASE_URL` de `app_rw` por el pooler 6543, `SUPABASE_PUBLISHABLE_KEY`, `CSRF_SECRET` ≥ 32 caracteres) y el sitio de Firebase Hosting.

## Primer deploy: solo producción, sin dominio propio

Valores para el proyecto `round-seeker-309101` (región `us-east1`, API `kata-api`, sitio de Hosting con el ID del proyecto):

| Environment `production`          | Valor                                                                                  |
| --------------------------------- | -------------------------------------------------------------------------------------- |
| `GCP_PROJECT_ID`                  | `round-seeker-309101`                                                                  |
| `GCP_REGION`                      | `us-east1`                                                                             |
| `AR_REPOSITORY`                   | `kata`                                                                                 |
| `WIF_PROVIDER`                    | `projects/741064653110/locations/global/workloadIdentityPools/github/providers/github` |
| `WIF_SERVICE_ACCOUNT`             | `deployer@round-seeker-309101.iam.gserviceaccount.com`                                 |
| `RUNTIME_SERVICE_ACCOUNT`         | `kata-api-runtime@round-seeker-309101.iam.gserviceaccount.com`                         |
| `CLOUD_RUN_SERVICE`               | `kata-api`                                                                             |
| `MIN_INSTANCES` / `MAX_INSTANCES` | `1` / `5`                                                                              |
| `SUPABASE_URL`                    | `https://rdxotutspyciinwnrtqk.supabase.co`                                             |
| `SECRET_DATABASE_URL`             | `kata-production-database-url`                                                         |
| `SECRET_SUPABASE_PUBLISHABLE_KEY` | `kata-production-supabase-publishable-key`                                             |
| `SECRET_CSRF_SECRET`              | `kata-production-csrf-secret`                                                          |
| `FIREBASE_PROJECT`                | `round-seeker-309101`                                                                  |
| `WEB_URL`                         | `https://round-seeker-309101.web.app`                                                  |
| `CORS_ORIGINS`                    | `https://kata-api-741064653110.us-east1.run.app`                                       |
| `API_URL`                         | `https://kata-api-741064653110.us-east1.run.app`                                       |
| **secreto** `DIRECT_URL`          | conexión de sesión (5432) del usuario `postgres.<ref>`                                 |

Variables de **repositorio**: `DEPLOY_ENABLED=true` (staging queda apagado mientras no exista `STAGING_ENABLED=true`).

## Activar el deploy

El workflow está apagado por defecto. Cuando GCP y los Environments estén configurados, crea la variable de **repositorio** `DEPLOY_ENABLED=true` (Settings → Secrets and variables → Actions → Variables).

## GitHub Environments (`staging` y `production`)

`production`: activa **Required reviewers**. Sin claves JSON: la autenticación es por Workload Identity Federation.

| Tipo     | Nombre                                                                         | Ejemplo / nota                                                                |
| -------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| variable | `GCP_PROJECT_ID`, `GCP_REGION`                                                 | `us-east1`                                                                    |
| variable | `WIF_PROVIDER`                                                                 | `projects/<n>/locations/global/workloadIdentityPools/github/providers/github` |
| variable | `RUNTIME_SERVICE_ACCOUNT`                                                      | `kata-api-runtime@<proyecto>.iam.gserviceaccount.com`                         |
| variable | `WIF_SERVICE_ACCOUNT`                                                          | `deployer@<proyecto>.iam.gserviceaccount.com`                                 |
| variable | `AR_REPOSITORY`, `CLOUD_RUN_SERVICE`                                           | `kata`, `kata-api-staging`                                                    |
| variable | `MIN_INSTANCES`, `MAX_INSTANCES`                                               | staging `0`, production `1` (max por defecto 5)                               |
| variable | `SUPABASE_URL`                                                                 | cada entorno apunta a su proyecto Supabase                                    |
| variable | `CORS_ORIGINS`                                                                 | Origen de la app (el mismo `API_URL`)                                         |
| variable | `SECRET_DATABASE_URL`, `SECRET_SUPABASE_PUBLISHABLE_KEY`, `SECRET_CSRF_SECRET` | nombres de los secretos en Secret Manager                                     |
| variable | `FIREBASE_PROJECT`, `API_URL`, `WEB_URL`                                       | `API_URL`: dirección de la app; `WEB_URL`: la que redirige                    |
| secreto  | `DIRECT_URL`                                                                   | conexión directa/session (5432) solo para migrar                              |

## Reservas en tiempo real: ajustes antes de desplegar

- **Registro:** en Supabase, Authentication → proveedor Email, deja permitidos los registros nuevos. Con «Confirm email» apagado, la cuenta entra de inmediato; encendido, la pantalla pide revisar el correo (el envío integrado de Supabase tiene un límite muy bajo).
- **Más de una instancia:** crea un secreto con la conexión **de sesión** de Supabase (puerto 5432, rol `app_rw`) y pon su nombre en la variable `SECRET_LISTEN_DATABASE_URL` del Environment. Sin él, un evento solo llega a los clientes de la instancia que lo procesó: usa entonces `MAX_INSTANCES=1`.
- **Avisos en vivo:** el despliegue fija `OUTBOX_POLL_MS=300` (el valor medido en X-2). Con el valor por defecto, 2 s, un cambio podía tardar más de la meta de 1 s en verse.
- **Jobs en segundo plano** (outbox y expiración de bloqueos): usa `MIN_INSTANCES=1`. Con facturación por petición, Cloud Run limita la CPU cuando no hay peticiones abiertas.
- **Datos:** `prisma/seed.sql` es solo para local (crea usuarios de demostración); no lo ejecutes en producción. Carga vuelos y asientos propios.
