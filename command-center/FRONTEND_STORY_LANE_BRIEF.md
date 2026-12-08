# Frontend & Story / Pitch Lane Brief — MSDH Form 1037 Flow, App Gateway `.env` Handoff & 3-Minute Demo Script

## 1. Frontend & Full-Stack Gateway Architecture (`src/services/api.ts` -> `server.ts`)
- **Clean 5-Tab Clinical Command Center (Zero Engineering / Telemetry Clutter in UI):**
  1. `01. MSDH Form 1037 Intake` — Official Mississippi state referral form submission, `"Randomize Realistic MS Case"`, `"New Blank MSDH Form 1037"`, strict required-field validation, & live `ReferralGraph` triage preview
  2. `02. Pathway Routing` — Live Graph Traversal Funnel (`15` paths evaluated -> capability & `<=45d` pruning), historical 4-hop bounce counterfactual vs. `<=45-day` compliant MS pathways, expandable parameterized BigQuery SQL / ISO GQL queries, & stateful **`Approve & Dispatch Referral`** slot reservation
  3. `03. What-If Simulator` — `Mode A` Manual case override bounce detector + `Mode B` MSDH district capacity/EHR simulator + `Mode C` **Live Provider Queue Sandbox** (`+15` Delta referral surge & per-provider queue/bilingual toggles)
  4. `04. Case Observatory` — Active in-flight watchlist (auto-populated on Form 1037 submission & pathway dispatch) + de-identified Mississippi historical chains (`CHAIN-MS-*`)
  5. `05. Bounce & Equity Audit` — Flat SQL vs. Multi-Hop ISO GQL diagnosis + Post-Output Equity Audit (`audit_*` columns strictly excluded from routing)
  - Plus the persistent right-hand **Coordinator Clarification Co-Pilot Drawer**.
- **Zero Browser API Keys or CORS Leaks:** All frontend calls in `src/services/api.ts` target same-origin `/api/*` routes served by `server.ts` (Port `3000`). When `ADK_AGENT_PIPELINE_URL` is injected by the Agent/Infra teams, `server.ts` automatically proxies `/api/*` requests to the live Python ADK Cloud Run backend and falls back gracefully if unreachable.

---

## 2. Environment Variables Consumed by This Web App (`/.env.example`)
Collect these values from the **Data**, **Agent**, and **Infrastructure** teams and configure them in the deployed app environment / AI Studio Secrets panel (no `VITE_*` browser secrets required):

| Variable | Provided By Team | Required for Live Cutover? | Example Value | Effect on Web App (`server.ts`) |
| :--- | :--- | :--- | :--- | :--- |
| `ADK_AGENT_PIPELINE_URL` | **Agent Lane** | Yes (for live ADK proxy) | `https://ei-triage-agent-xyz-uc.a.run.app` | Routes `/api/intake/*`, `/api/routing/recommend`, `/api/dispatch/approve-pathway`, `/api/simulate/what-if`, `/api/observatory/MS`, and `/api/chat/clarify` to live ADK |
| `ADK_AGENT_API_KEY` | **Agent / Infra Lane** | Optional | *(Secret)* | Sent by `server.ts` as `Authorization: Bearer` & `X-API-Key` to upstream ADK |
| `GOOGLE_CLOUD_PROJECT` | **Data / Infra Lane** | Yes | `a4i-early-intervention-2026` | Identifies target GCP project in `/api/health` and server queries |
| `A4I_DATASET` | **Data Lane** | Yes | `a4i_early_intervention` | Canonical BigQuery dataset name (`a4i_early_intervention`) |
| `BIGQUERY_LOCATION` | **Data Lane** | Yes | `US` | BigQuery dataset & `ReferralGraph` multi-region (`US`) |
| `BIGQUERY_GRAPH_NAME` | **Data Lane** | Yes | `ReferralGraph` | Property graph name used in parameterized ISO GQL queries |
| `BIGQUERY_ENABLED` | **Data / Infra Lane** | Yes | `true` | Marks live BigQuery dataset active |
| `FOCUS_STATE` | **All Lanes** | Yes | `MS` | Locks jurisdiction to Mississippi First Steps (FIPS `"28"`, `MSDH Form 1037`) |
| `GEMINI_API_KEY` | **Infra Lane** | Managed Secret | *(Injected by AI Studio / Cloud Run)* | Server-side Gemini API credential |
| `APP_URL` | **Infra Lane** | Auto-injected | `https://ais-pre-...run.app` | Public hosted URL of this application |

---

## 3. Recommended `<= 3:00` Hackathon Pitch & Live Demo Choreography
1. **0:00 – 0:35 · The Mississippi 45-Day Statutory Crisis (Header + Tab 01):**
   - Highlight Mississippi's **52.5% timely IFSP rate** under federal **IDEA Part C (34 CFR § 303.310)** and the **36-month aging-out cliff**.
   - Review **`MS1037-2026-001`** (Mateo R., 32m old, Bolivar County Rural Delta Tract `"28011950100"`, Spanish-speaking, MS Medicaid, zero household vehicles) or click **`Randomize Realistic MS Case`** to show live `ST_DISTANCE` & queue recalculation. Click **`Submit MSDH Form 1037 & Route <=45-Day Pathways`**.
2. **0:35 – 1:25 · Multi-Hop Bounce Diagnosis vs. `<=45-Day` Graph Rescue (Tab 02):**
   - Show the **Live Graph Traversal Funnel** (`15` multi-hop paths traversed -> English-only/commercial hubs pruned) and contrast the crimson **Status-Quo 4-Hop Paper-Fax Bounce** against **Option A (`SYN-PROV-MS-102` + MS Medicaid NEMT Ride)** and **Option B (`SYN-PROV-MS-103` Car-Free Mobile/Clinic Route)**.
   - Click **`Approve & Dispatch Referral`** to reserve a live provider slot, advance the toddler to Hop 2 on the Watchlist, and display the **English & Español Caregiver Action Note**.
3. **1:25 – 2:15 · Live Capacity Stress-Test + Why Graph Beats Flat SQL (Tab 03 & Tab 05):**
   - In **Tab 03 (`Mode C — Live Provider Queue Sandbox`)**, click **`Simulate +15 Delta Referral Surge`** to demonstrate real-time waitlist congestion shifting downstream wait days, and toggle regional fixes in `Mode B` (`52.5% -> 89%+`).
   - Open **Tab 05**: Flat SQL blames downstream Eval Hub `SYN-PROV-MS-101`, whereas ISO GQL `-{2,4}->` exposes upstream Coordinator `SYN-PROV-MS-012` triggering **9 of 11** breaches via `paper_fax` + non-bilingual routing, alongside the **Post-Output Equity Audit** (`audit_*` columns excluded from routing).
4. **2:15 – 2:50 · Live Grounded Co-Pilot (Right Drawer):**
   - Click a Co-Pilot prompt chip and expand the `ISO GQL ReferralGraph -{2,4}->`, `BigQuery MCP Server`, and `Spatial ST_DISTANCE` tool execution badges.

---

## 4. Pre-Pitch Git Branch Merge & Cutover Sequence
1. **`data` -> `main`**: Merge verified Mississippi BigQuery tables (`state_code = 'MS'`, `"28..."` 11-char GEOIDs) + `ReferralGraph` DDL; hand off `GOOGLE_CLOUD_PROJECT`, `A4I_DATASET`, `BIGQUERY_LOCATION`, `BIGQUERY_GRAPH_NAME`.
2. **`agent` -> `main`**: Deploy Python ADK FastAPI service with `--min-instances=1`; hand off `ADK_AGENT_PIPELINE_URL` (and optional `ADK_AGENT_API_KEY`).
3. **`frontend` -> `main`**: Inject team environment variables into the Web App container, verify `GET /api/health`, and publish the app live.
4. **`story` -> `main`**: Lock hero walkthrough on `MS1037-2026-001` and record final `<= 3:00` walkthrough video.
