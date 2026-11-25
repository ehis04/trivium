#!/usr/bin/env bash
# One-time Google Cloud setup for the Trivium API. Run after `gcloud auth login`.
#   PROJECT_ID=my-project BILLING_ACCOUNT=XXXXXX-XXXXXX-XXXXXX ALERT_EMAIL=you@example.com ./deploy/gcp-setup.sh
set -euo pipefail
: "${PROJECT_ID:?set PROJECT_ID}"
REGION="${REGION:-europe-west1}"
FIRESTORE_LOCATION="${FIRESTORE_LOCATION:-eur3}"   # multi-region Europe; choose nam5 for the United States. Cannot be changed later.

gcloud config set project "$PROJECT_ID"
gcloud services enable run.googleapis.com artifactregistry.googleapis.com cloudbuild.googleapis.com \
  firestore.googleapis.com secretmanager.googleapis.com cloudscheduler.googleapis.com monitoring.googleapis.com \
  logging.googleapis.com billingbudgets.googleapis.com

gcloud artifacts repositories describe trivium --location "$REGION" >/dev/null 2>&1 || \
  gcloud artifacts repositories create trivium --repository-format docker --location "$REGION" --description "Trivium API images"

gcloud firestore databases describe >/dev/null 2>&1 || \
  gcloud firestore databases create --location "$FIRESTORE_LOCATION" --type firestore-native

# The service runs as its own account that may use Firestore and read the model key, and nothing else.
SA="trivium-api@${PROJECT_ID}.iam.gserviceaccount.com"
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 || gcloud iam service-accounts create trivium-api --display-name "Trivium API"
gcloud projects add-iam-policy-binding "$PROJECT_ID" --member "serviceAccount:$SA" --role roles/datastore.user --condition=None >/dev/null

# A budget alert at 1 dollar (the free allowance should keep the bill at zero).
if [ -n "${BILLING_ACCOUNT:-}" ]; then
  gcloud billing budgets create --billing-account "$BILLING_ACCOUNT" --display-name "trivium 1 USD" \
    --budget-amount 1USD --filter-projects "projects/$PROJECT_ID" \
    --threshold-rule percent=0.5 --threshold-rule percent=1.0 || echo "budget not created (it may already exist)"
fi
echo "Setup done. Next: ./deploy/set-anthropic-key.sh (optional), then ./deploy/deploy-api.sh"
