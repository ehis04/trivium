#!/usr/bin/env bash
# Stores the Anthropic key in Secret Manager. You type or paste it; it is not shown, logged or kept in a file.
set -euo pipefail
: "${PROJECT_ID:?set PROJECT_ID}"
SA="trivium-api@${PROJECT_ID}.iam.gserviceaccount.com"
read -rsp "Anthropic API key (hidden): " KEY; echo
[ -n "$KEY" ] || { echo "no key entered"; exit 1; }
if gcloud secrets describe anthropic-key --project "$PROJECT_ID" >/dev/null 2>&1; then
  printf %s "$KEY" | gcloud secrets versions add anthropic-key --data-file=- --project "$PROJECT_ID"
else
  printf %s "$KEY" | gcloud secrets create anthropic-key --data-file=- --replication-policy automatic --project "$PROJECT_ID"
fi
unset KEY
gcloud secrets add-iam-policy-binding anthropic-key --member "serviceAccount:$SA" --role roles/secretmanager.secretAccessor --project "$PROJECT_ID" >/dev/null
echo "Key stored. Run ./deploy/deploy-api.sh again to use it."
