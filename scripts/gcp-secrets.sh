#!/usr/bin/env bash
# Crea en Secret Manager los secretos de un entorno. Los valores NO pasan por argumentos ni por el
# historial: CSRF_SECRET se genera aquí y los otros dos se piden sin eco.
# Uso: PROJECT=<id-proyecto> ./scripts/gcp-secrets.sh staging|production
set -euo pipefail

ENV_NAME="${1:?Uso: gcp-secrets.sh staging|production}"
case "$ENV_NAME" in staging | production) ;; *) echo "Entorno inválido: $ENV_NAME" >&2; exit 1 ;; esac
PROJECT="${PROJECT:-round-seeker-309101}"

# put <nombre> : lee el valor de stdin y añade una versión nueva (crea el secreto si no existe).
put() {
  gcloud secrets describe "$1" --project "$PROJECT" >/dev/null 2>&1 ||
    gcloud secrets create "$1" --project "$PROJECT" --replication-policy automatic >/dev/null
  gcloud secrets versions add "$1" --project "$PROJECT" --data-file=- >/dev/null
  echo "  ✔ $1"
}

echo "==> Secretos de $ENV_NAME en $PROJECT"
openssl rand -base64 48 | tr -d '\n' | put "kata-$ENV_NAME-csrf-secret"

read -rsp "SUPABASE_PUBLISHABLE_KEY de $ENV_NAME (sb_publishable_...): " v; echo
printf %s "$v" | put "kata-$ENV_NAME-supabase-publishable-key"

echo "DATABASE_URL del rol app_rw por el pooler, puerto 6543 (postgresql://app_rw.<ref>:<pass>@<host>:6543/postgres)"
read -rsp "DATABASE_URL de $ENV_NAME: " v; echo
printf %s "$v" | put "kata-$ENV_NAME-database-url"
unset v

cat <<OUT

Variables para el Environment "$ENV_NAME" de GitHub:
  SECRET_DATABASE_URL=kata-$ENV_NAME-database-url
  SECRET_SUPABASE_PUBLISHABLE_KEY=kata-$ENV_NAME-supabase-publishable-key
  SECRET_CSRF_SECRET=kata-$ENV_NAME-csrf-secret
Y como SECRETO del Environment (no en Secret Manager): DIRECT_URL (conexión directa o de sesión, 5432).
OUT
