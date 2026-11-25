#!/usr/bin/env bash
# Builds and deploys the API to Cloud Run, keeps it warm and sets monitoring.
#   PROJECT_ID=my-project WEB_ORIGIN=https://my-app.vercel.app ./deploy/deploy-api.sh
set -euo pipefail
: "${PROJECT_ID:?set PROJECT_ID}"
REGION="${REGION:-europe-west1}"
WEB_ORIGIN="${WEB_ORIGIN:-}"
IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/trivium/api:latest"
SA="trivium-api@${PROJECT_ID}.iam.gserviceaccount.com"
cd "$(dirname "$0")/.."

# The bundle that ships with the image: the output of `trivium export`.
BUNDLE_SRC="${BUNDLE_SRC:-$HOME/trivium_data/public_bundle}"
if [ "${SKIP_BUILD:-}" != "1" ]; then
  rm -rf deploy/bundle && cp -r "$BUNDLE_SRC" deploy/bundle
  gcloud builds submit --project "$PROJECT_ID" --config deploy/cloudbuild.yaml --substitutions "_IMAGE=${IMAGE}" .
fi

ORIGINS="capacitor://localhost,https://localhost,http://localhost"
[ -n "$WEB_ORIGIN" ] && ORIGINS="${WEB_ORIGIN},${ORIGINS}"
SECRET_ARGS=()
if gcloud secrets describe anthropic-key --project "$PROJECT_ID" >/dev/null 2>&1; then
  SECRET_ARGS=(--set-secrets "ANTHROPIC_API_KEY=anthropic-key:latest")
fi

gcloud run deploy trivium-api --project "$PROJECT_ID" --region "$REGION" --image "$IMAGE" \
  --service-account "$SA" --allow-unauthenticated \
  --memory 1Gi --cpu 1 --cpu-boost --concurrency 40 --timeout 60 --min-instances 0 --max-instances 2 \
  --set-env-vars "^@^TRIVIUM_LEDGER=firestore@TRIVIUM_CORS_ORIGINS=${ORIGINS}@TRIVIUM_ASK_CAP_USD=1.00" \
  "${SECRET_ARGS[@]}"

URL="$(gcloud run services describe trivium-api --project "$PROJECT_ID" --region "$REGION" --format 'value(status.url)')"
echo "API: $URL"

# Keep the service warm: a free scheduled request every 4 minutes.
if gcloud scheduler jobs describe trivium-warm --project "$PROJECT_ID" --location "$REGION" >/dev/null 2>&1; then
  gcloud scheduler jobs update http trivium-warm --project "$PROJECT_ID" --location "$REGION" --schedule "*/4 * * * *" --uri "${URL}/health" --http-method GET
else
  gcloud scheduler jobs create http trivium-warm --project "$PROJECT_ID" --location "$REGION" --schedule "*/4 * * * *" --uri "${URL}/health" --http-method GET
fi
curl -fsS "${URL}/health" && echo
echo "Set the web app's NEXT_PUBLIC_API_URL to ${URL}"
