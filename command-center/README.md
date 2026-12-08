# First Milestones: Mississippi Part C Command Center

React + Express app (imported from an AI Studio export) wired to the live BigQuery sample data.

- `server/liveData.ts` loads the real `a4i_early_intervention` tables (providers, ACS tracts, referral logs) and
  builds the Observatory and regional what-if natively from the referral logs. The coordinator ranking comes from a
  variable-length ISO GQL traversal on `ReferralGraph`, with a log-aggregate fallback.
- Routing (Tab 2) runs the app's engine over the real 30-node provider directory.
- With `BIGQUERY_ENABLED` unset or credentials missing, the app serves its built-in demo data and the header shows "Demo data".
- All provider and referral rows are 100% synthetic.

Run locally: `npm install && npm run dev` (add `BIGQUERY_ENABLED=true GOOGLE_CLOUD_PROJECT=<id>` and `gcloud auth application-default login` for live data).
Deploy: `.github/workflows/deploy-command-center.yml` (Cloud Run service `first-milestones-cc`).

Known gaps: Tab 2 edge waits still come from the engine's channel metrics (not per-edge log averages); the intake presets and the
in-flight watchlist are demo scenarios re-seated onto real provider nodes; chat co-pilot replies are templated, not the ADK agent.
