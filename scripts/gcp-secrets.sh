#!/usr/bin/env bash
# Crea en Secret Manager los secretos de un entorno. Los valores NO pasan por argumentos ni por el
# historial: CSRF_SECRET se genera aquí y los otros dos se piden sin eco.
# Uso: PROJECT=<id-proyecto> ./scripts/gcp-secrets.sh staging|production [db]
#      "db" = solo pide y guarda DATABASE_URL (para corregirla sin repetir lo demás).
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
if [ "${2:-all}" != "db" ]; then
  openssl rand -base64 48 | tr -d '\n' | put "kata-$ENV_NAME-csrf-secret"
fi

# ask <etiqueta> <prefijo esperado> : lee sin eco y rechaza lo que no tenga la forma correcta.
ask() {
  local v
  while true; do
    read -rsp "$1: " v; echo >&2
    v="$(printf '%s' "$v" | tr -d '[:space:]')"
    case "$v" in "$2"*) printf '%s' "$v"; return ;; esac
    echo "  ✘ No empieza por \"$2\". Pega el valor correcto (no se muestra al escribir)." >&2
  done
}

if [ "${2:-all}" != "db" ]; then
echo "1/2 Clave publicable de Supabase (Project Settings → API Keys), empieza por sb_publishable_"
ask "SUPABASE_PUBLISHABLE_KEY" "sb_publishable_" | put "kata-$ENV_NAME-supabase-publishable-key"
fi

echo "2/2 URL COMPLETA del pooler con el rol app_rw, puerto 6543, empieza por postgresql://"
echo "    (no solo la contraseña): postgresql://app_rw.<ref>:<contraseña>@<host>:6543/postgres"
ask "DATABASE_URL" "postgres" | put "kata-$ENV_NAME-database-url"

cat <<OUT

Variables para el Environment "$ENV_NAME" de GitHub:
  SECRET_DATABASE_URL=kata-$ENV_NAME-database-url
  SECRET_SUPABASE_PUBLISHABLE_KEY=kata-$ENV_NAME-supabase-publishable-key
  SECRET_CSRF_SECRET=kata-$ENV_NAME-csrf-secret
Y como SECRETO del Environment (no en Secret Manager): DIRECT_URL (conexión directa o de sesión, 5432).
OUT
