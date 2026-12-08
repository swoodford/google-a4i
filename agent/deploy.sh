#!/usr/bin/env bash
# Usage: PROJECT_ID=... FRONTEND_URL=https://first-milestones-ui-....run.app ./deploy.sh
set -euo pipefail
: "${PROJECT_ID:?set PROJECT_ID}"; : "${FRONTEND_URL:?set FRONTEND_URL}"
gcloud run deploy first-milestones-agent --project "$PROJECT_ID" --region "${REGION:-us-central1}" \
  --source . --port 8080 --allow-unauthenticated --min-instances=1 \
  --set-env-vars "GOOGLE_CLOUD_PROJECT=$PROJECT_ID,ALLOW_ORIGINS=$FRONTEND_URL"
