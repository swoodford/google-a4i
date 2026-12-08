#!/usr/bin/env bash
# Deploy the frontend to Cloud Run. Usage: PROJECT_ID=my-proj ./deploy.sh
set -euo pipefail
: "${PROJECT_ID:?set PROJECT_ID}"
REGION="${REGION:-us-central1}"
gcloud run deploy first-milestones-ui \
  --project "$PROJECT_ID" --region "$REGION" \
  --source . --allow-unauthenticated --port 8080
