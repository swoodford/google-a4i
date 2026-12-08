# Infrastructure & Deployment Lane Brief — BigQuery Enterprise Reservation, Cloud Run & CORS

## 1. BigQuery Enterprise Graph Reservation (`a4i-graph`)
BigQuery `GRAPH` / `GRAPH_TABLE` queries require an **Enterprise** edition reservation assigned to `QUERY` jobs in `region-us`. Run this pre-flight setup (~60 seconds propagation before running ISO GQL):

```bash
gcloud services enable bigquery.googleapis.com bigqueryreservation.googleapis.com run.googleapis.com

# Create zero-baseline autoscaling Enterprise reservation (0 idle cost, scales up to 50 slots on GQL execution)
bq mk --reservation \
  --project_id="${GOOGLE_CLOUD_PROJECT}" \
  --location=US \
  --edition=ENTERPRISE \
  --slots=0 \
  --autoscale_max_slots=50 \
  a4i-graph

# Assign project QUERY workload to a4i-graph reservation
bq mk --reservation_assignment \
  --project_id="${GOOGLE_CLOUD_PROJECT}" \
  --location=US \
  --reservation_id=a4i-graph \
  --job_type=QUERY \
  --assignee_type=PROJECT \
  --assignee_id="${GOOGLE_CLOUD_PROJECT}"
```

---

## 2. Cloud Run ADK Deployment & Zero Cold-Start Pitch Configuration
To guarantee zero cold-start latency during the **<= 3-minute live recorded Mississippi First Steps walkthrough**, deploy the Python ADK FastAPI service with `--min-instances=1`:

```bash
gcloud run deploy ei-triage-agent \
  --source ./agent \
  --region us-central1 \
  --platform managed \
  --min-instances 1 \
  --max-instances 4 \
  --memory 1Gi \
  --cpu 2 \
  --timeout 120 \
  --allow-unauthenticated \
  --set-env-vars="GOOGLE_CLOUD_PROJECT=${GOOGLE_CLOUD_PROJECT},A4I_DATASET=a4i_early_intervention,FOCUS_STATE=MS"
```

---

## 3. Exact FastAPI `CORSMiddleware` Configuration
Allow browser `fetch()` calls (`POST /api/intake/submit-msdh-1037`, `POST /api/routing/recommend`, `POST /api/simulate/what-if`, `GET /api/observatory/MS`, `POST /api/chat/clarify`) from AI Studio preview origins, `localhost:3000`, and the deployed Cloud Run frontend URL:

```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="First Milestones — Mississippi First Steps Part C ADK Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_origin_regex=r"https://.*\.run\.app",
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)
```

---

## 4. Complete Cross-Team Environment Variables & Cloud Run Injection Matrix
The full-stack Express gateway (`server.ts` on Port `3000`, `"build": "vite build"`, `"start": "node server.ts"`) serves both the compiled React SPA (`dist/`) and all `/api/*` endpoints, automatically proxying upstream when `ADK_AGENT_PIPELINE_URL` is set.

### A. Master Environment Variable Ownership Table

| Variable | Provided By Team | Injected Into | Example / Default | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `GOOGLE_CLOUD_PROJECT` | Data / Infra Team | ADK Service + Web App | `a4i-early-intervention-2026` | GCP Project hosting BigQuery dataset, reservation, and Cloud Run |
| `A4I_DATASET` | Data Team | ADK Service + Web App | `a4i_early_intervention` | Canonical BigQuery dataset hosting the 6 MS tables & `ReferralGraph` |
| `BIGQUERY_LOCATION` | Data Team | ADK Service + Web App | `US` | Multi-region location for BigQuery jobs & Enterprise slot reservation |
| `BIGQUERY_GRAPH_NAME` | Data Team | ADK Service + Web App | `ReferralGraph` | Property Graph identifier queried via ISO GQL |
| `BIGQUERY_RESERVATION_ID` | Infra Team | Infra Provisioning CLI | `a4i-graph` | Zero-baseline autoscaling BigQuery Enterprise reservation (`0..50` slots) |
| `FOCUS_STATE` | Data / Product Team | ADK Service + Web App | `MS` | Locks cohort & `MSDH Form 1037` validators to Mississippi (FIPS `"28"`) |
| `BIGQUERY_ENABLED` | Infra / Data Team | Web App (`server.ts`) | `true` (`false` local fallback) | Enables direct BigQuery execution once service-account roles are bound |
| `ADK_AGENT_PIPELINE_URL` | Agent Team | Web App (`server.ts`) | `https://ei-triage-agent-xyz-uc.a.run.app` | Upstream Python ADK Cloud Run base URL proxied by `server.ts` `/api/*` |
| `ADK_AGENT_API_KEY` | Agent / Infra Team | ADK Service + Web App | *(Secret Manager, optional)* | Optional service-to-service bearer key forwarded as `Authorization: Bearer` |
| `GEMINI_API_KEY` | Infra Team | ADK Service + Web App | *(Secret Manager)* | Server-side Gemini API key (never exposed to browser bundle) |
| `GEMINI_MODEL` | Agent Team | ADK Service | `gemini-2.5-flash` | Default Gemini model for fax OCR parsing & grounded Co-Pilot answers |
| `APP_URL` | Infra / Frontend Team | Web App (`server.ts`) | `https://ais-pre-...run.app` | Public Cloud Run URL of the deployed First Milestones Web App |
| `PORT` | Infra / Cloud Run | Web App (`server.ts`) | `3000` | HTTP port bound by `node server.ts` |

### B. Wire Team Environment Variables into the Deployed Web App Container
Once Data and Agent teams hand off their deployed values, bind them onto the Web App Cloud Run service (or AI Studio Secrets panel):

```bash
gcloud run services update first-milestones-web \
  --region us-east1 \
  --update-env-vars="GOOGLE_CLOUD_PROJECT=${GOOGLE_CLOUD_PROJECT},A4I_DATASET=a4i_early_intervention,BIGQUERY_LOCATION=US,BIGQUERY_GRAPH_NAME=ReferralGraph,FOCUS_STATE=MS,BIGQUERY_ENABLED=true,ADK_AGENT_PIPELINE_URL=${ADK_AGENT_PIPELINE_URL}"
```
Verify live wiring immediately via `GET <APP_URL>/api/health` (`adk_pipeline_configured: true`, `bigquery_enabled: true`).

