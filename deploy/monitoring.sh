#!/usr/bin/env bash
# Email alerts: the service is down, or the web app reports errors. Needs ALERT_EMAIL.
set -euo pipefail
: "${PROJECT_ID:?set PROJECT_ID}"; : "${ALERT_EMAIL:?set ALERT_EMAIL}"
REGION="${REGION:-europe-west1}"
URL="$(gcloud run services describe trivium-api --project "$PROJECT_ID" --region "$REGION" --format 'value(status.url)')"
HOST="${URL#https://}"
CHANNEL="$(gcloud beta monitoring channels create --project "$PROJECT_ID" --display-name "Trivium alerts" --type email \
  --channel-labels "email_address=${ALERT_EMAIL}" --format 'value(name)')"
gcloud monitoring uptime create trivium-health --project "$PROJECT_ID" --resource-type uptime-url \
  --resource-labels "host=${HOST},project_id=${PROJECT_ID}" --path /health --period 5 || true
cat > /tmp/trivium-down.json <<JSON
{"displayName":"Trivium API is down","combiner":"OR","notificationChannels":["${CHANNEL}"],
 "conditions":[{"displayName":"health check failing","conditionThreshold":{
  "filter":"metric.type=\\"monitoring.googleapis.com/uptime_check/check_passed\\" AND resource.type=\\"uptime_url\\"",
  "comparison":"COMPARISON_GT","thresholdValue":1,"duration":"300s",
  "aggregations":[{"alignmentPeriod":"300s","perSeriesAligner":"ALIGN_NEXT_OLDER","crossSeriesReducer":"REDUCE_COUNT_FALSE","groupByFields":["resource.label.*"]}]}}]}
JSON
gcloud alpha monitoring policies create --project "$PROJECT_ID" --policy-from-file /tmp/trivium-down.json || true
cat > /tmp/trivium-errors.json <<JSON
{"displayName":"Trivium web app errors","combiner":"OR","notificationChannels":["${CHANNEL}"],
 "conditions":[{"displayName":"client errors logged","conditionMatchedLog":{
  "filter":"resource.type=\\"cloud_run_revision\\" AND textPayload:\\"client_error\\""}}],
 "alertStrategy":{"notificationRateLimit":{"period":"3600s"}}}
JSON
gcloud alpha monitoring policies create --project "$PROJECT_ID" --policy-from-file /tmp/trivium-errors.json || true
echo "Alerts will go to ${ALERT_EMAIL}"
