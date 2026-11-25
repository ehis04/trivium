#!/usr/bin/env bash
# Deploys the web app to Vercel (after `npx vercel login`). API_URL is the Cloud Run address.
#   API_URL=https://trivium-api-xxxx.a.run.app ./deploy/deploy-web.sh
set -euo pipefail
: "${API_URL:?set API_URL}"
cd "$(dirname "$0")/.."
npx vercel deploy --prod --yes --build-env "NEXT_PUBLIC_API_URL=${API_URL}" --env "NEXT_PUBLIC_API_URL=${API_URL}"
