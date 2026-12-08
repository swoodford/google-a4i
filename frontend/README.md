# Frontend placeholder

Dependency-free static UI for the 45-Day Pathway & Bottleneck Brief.

- `mock-brief.json` – mock of the response schema the agent backend should return.
- `config.js` – set `API_URL` to the Gemini/ADK backend to go live (POST `{query}` → brief JSON; backend needs CORS).
- Run locally: `python3 -m http.server 8080` in this folder.
- Deploy to Cloud Run: `PROJECT_ID=<your-project> ./deploy.sh` (builds the `Dockerfile` with Cloud Build; nginx serves on `$PORT`). Region defaults to `us-central1`.
- Go live: set `API_URL` in `config.js` to the backend's Cloud Run URL and redeploy.

## CI/CD (GitHub Actions)

`.github/workflows/deploy-frontend.yml` deploys on push to `main` (changes under `frontend/`) or manually.
Auth uses Workload Identity Federation, with no stored keys. Set these **repository variables** (Settings → Secrets and variables → Actions → Variables):

| Variable | Example |
|---|---|
| `GCP_PROJECT_ID` | `qwiklabs-gcp-00-099731dd22bf` |
| `GCP_REGION` (optional) | `us-central1` |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | `projects/<num>/locations/global/workloadIdentityPools/<pool>/providers/<provider>` |
| `GCP_DEPLOY_SERVICE_ACCOUNT` | `gh-deployer@<project>.iam.gserviceaccount.com` |
| `API_URL` (optional) | backend Cloud Run URL |

One-time GCP setup (run in Cloud Shell; replace `OWNER/REPO`):

```bash
PROJECT_ID=qwiklabs-gcp-00-099731dd22bf; REPO=OWNER/REPO
PROJECT_NUM=$(gcloud projects describe $PROJECT_ID --format='value(projectNumber)')
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com iamcredentials.googleapis.com --project $PROJECT_ID
gcloud iam service-accounts create gh-deployer --project $PROJECT_ID
SA=gh-deployer@$PROJECT_ID.iam.gserviceaccount.com
for R in roles/run.admin roles/cloudbuild.builds.editor roles/artifactregistry.writer roles/storage.admin roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding $PROJECT_ID --member serviceAccount:$SA --role $R --condition=None
done
gcloud iam service-accounts add-iam-policy-binding $(gcloud projects describe $PROJECT_ID --format='value(projectNumber)')-compute@developer.gserviceaccount.com \
  --member serviceAccount:$SA --role roles/iam.serviceAccountUser --project $PROJECT_ID
gcloud iam workload-identity-pools create github --location global --project $PROJECT_ID
gcloud iam workload-identity-pools providers create-oidc github-oidc --location global --workload-identity-pool github --project $PROJECT_ID \
  --issuer-uri https://token.actions.githubusercontent.com \
  --attribute-mapping 'google.subject=assertion.sub,attribute.repository=assertion.repository' \
  --attribute-condition "assertion.repository=='$REPO'"
gcloud iam service-accounts add-iam-policy-binding $SA --project $PROJECT_ID --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/projects/$PROJECT_NUM/locations/global/workloadIdentityPools/github/attribute.repository/$REPO"
echo "GCP_WORKLOAD_IDENTITY_PROVIDER=projects/$PROJECT_NUM/locations/global/workloadIdentityPools/github/providers/github-oidc"
```
