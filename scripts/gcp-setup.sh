#!/usr/bin/env bash
# Configuración única de GCP para el deploy (ver docs/deploy.md). Idempotente: se puede repetir.
# Uso:   PROJECT=<id-proyecto> ./scripts/gcp-setup.sh
# Antes: gcloud auth login && gcloud config set project <id-proyecto>   (y facturación activa)
# No crea ni imprime secretos. Al final muestra las variables (no secretas) para GitHub.
set -euo pipefail

PROJECT="${PROJECT:-round-seeker-309101}"
REGION="${REGION:-us-east1}"
REPO="${REPO:-pipeelyo/kata}" # repositorio de GitHub autorizado a desplegar
AR_REPOSITORY="${AR_REPOSITORY:-kata}"
POOL="github"

DEPLOYER="deployer@${PROJECT}.iam.gserviceaccount.com"
RUNTIME="kata-api-runtime@${PROJECT}.iam.gserviceaccount.com"
NUMBER="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"

echo "==> Proyecto $PROJECT ($NUMBER), región $REGION, repo $REPO"

echo "==> APIs"
gcloud services enable --project "$PROJECT" \
  run.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com \
  iamcredentials.googleapis.com iam.googleapis.com sts.googleapis.com \
  firebase.googleapis.com firebasehosting.googleapis.com serviceusage.googleapis.com

echo "==> Artifact Registry ($AR_REPOSITORY)"
gcloud artifacts repositories describe "$AR_REPOSITORY" --project "$PROJECT" --location "$REGION" >/dev/null 2>&1 ||
  gcloud artifacts repositories create "$AR_REPOSITORY" --project "$PROJECT" --location "$REGION" \
    --repository-format docker --description "Imágenes de kata"

echo "==> Cuenta con la que corre la API (solo lee sus secretos)"
gcloud iam service-accounts describe "$RUNTIME" --project "$PROJECT" >/dev/null 2>&1 ||
  gcloud iam service-accounts create kata-api-runtime --project "$PROJECT" --display-name "kata API (runtime)"
gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$RUNTIME" \
  --role roles/secretmanager.secretAccessor --condition=None >/dev/null

echo "==> Cuenta que despliega (la usa GitHub Actions por Workload Identity Federation)"
gcloud iam service-accounts describe "$DEPLOYER" --project "$PROJECT" >/dev/null 2>&1 ||
  gcloud iam service-accounts create deployer --project "$PROJECT" --display-name "GitHub Actions deployer"
for role in roles/run.admin roles/artifactregistry.writer roles/firebasehosting.admin \
  roles/serviceusage.serviceUsageConsumer roles/secretmanager.viewer; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$DEPLOYER" \
    --role "$role" --condition=None >/dev/null
done
# Puede desplegar servicios que corran como la cuenta runtime, y solo esa.
gcloud iam service-accounts add-iam-policy-binding "$RUNTIME" --project "$PROJECT" \
  --member "serviceAccount:$DEPLOYER" --role roles/iam.serviceAccountUser >/dev/null

echo "==> Workload Identity Federation (solo el repo $REPO puede asumir la cuenta)"
gcloud iam workload-identity-pools describe "$POOL" --project "$PROJECT" --location global >/dev/null 2>&1 ||
  gcloud iam workload-identity-pools create "$POOL" --project "$PROJECT" --location global
gcloud iam workload-identity-pools providers describe "$POOL" --project "$PROJECT" --location global \
  --workload-identity-pool "$POOL" >/dev/null 2>&1 ||
  gcloud iam workload-identity-pools providers create-oidc "$POOL" --project "$PROJECT" --location global \
    --workload-identity-pool "$POOL" --issuer-uri https://token.actions.githubusercontent.com \
    --attribute-mapping 'google.subject=assertion.sub,attribute.repository=assertion.repository' \
    --attribute-condition "assertion.repository == '$REPO'"
gcloud iam service-accounts add-iam-policy-binding "$DEPLOYER" --project "$PROJECT" \
  --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/projects/$NUMBER/locations/global/workloadIdentityPools/$POOL/attribute.repository/$REPO" >/dev/null

cat <<OUT

Listo. Variables NO secretas para GitHub (Settings → Environments → staging / production):

  GCP_PROJECT_ID=$PROJECT
  GCP_REGION=$REGION
  AR_REPOSITORY=$AR_REPOSITORY
  WIF_PROVIDER=projects/$NUMBER/locations/global/workloadIdentityPools/$POOL/providers/$POOL
  WIF_SERVICE_ACCOUNT=$DEPLOYER
  RUNTIME_SERVICE_ACCOUNT=$RUNTIME

Siguientes pasos:
  1. ./scripts/gcp-secrets.sh staging|production   (crea los 3 secretos de cada entorno)
  2. Firebase: https://console.firebase.google.com → añade el proyecto $PROJECT y crea el sitio de Hosting.
  3. Resto de variables de docs/deploy.md (CLOUD_RUN_SERVICE, CORS_ORIGINS, API_URL, WEB_URL, ...).
OUT
