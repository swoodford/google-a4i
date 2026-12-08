# Agent Lane Engineering Brief — Python ADK + BigQuery MCP + ISO GQL Tools (Mississippi Focus)

## 1. Mission, Jurisdiction & Statutory Persona Contract
- **Exclusive Priority Jurisdiction:** **Mississippi (`state_code = "MS"`, FIPS `"28"`)** — *Mississippi First Steps Early Intervention Program* (Lead Agency: **Mississippi State Department of Health — MSDH**). Mississippi's baseline timely IFSP rate is **52.5%** (critical priority).
- **Primary User Persona:** Regional MSDH First Steps IDEA Part C Intake Coordinator (`Part_C_Intake_Coordinator`, e.g., `SYN-PROV-MS-012` Delta Region Hub or `SYN-PROV-MS-014` Central Capitol Hub).
- **Federal Statutory Ceiling:** **45 calendar days** from initial **MSDH Form 1037** referral receipt to Multidisciplinary Evaluation + Initial IFSP (**34 CFR § 303.310**), prior to the **36-month Part C aging-out cutoff**.

---

## 2. Mandatory ADK Architecture & Ethical Guardrails
1. **Managed BigQuery MCP + Custom ISO GQL Graph Tool:**
   - Use Google-managed **BigQuery MCP Server** (or **MCP Toolbox for Databases**) for tabular queries filtered to `state_code = 'MS'` (`acs_under5_tract_demographics`, `nsch_developmental_screening_survey`, `idea_part_c_agency_performance`).
   - Expose a custom Python ADK function tool `query_ms_referral_property_graph(origin_clinic_id, coordinator_hub_id, medicaid_required, bilingual_required, child_home_tract_geoid)` executing **ISO GQL** against `GRAPH a4i_early_intervention.ReferralGraph` across `-{2,4}->` hops for Mississippi providers (`SYN-PROV-MS-*`).
2. **Hard Statutory & Clinical Rules:**
   - **MSDH Form 1037 Clock Rule:** Initial submission of **MSDH Form 1037** starts Day 0 of the 45-day statutory clock immediately (parental consent is **not** required to open a Part C referral; **written parental consent** is mandatory before Hop 2 Multidisciplinary Evaluation).
   - Flag or reject any candidate pathway whose cumulative internal + handoff wait exceeds `45` calendar days.
   - **36-Month Aging-Out Cliff Alert:** Return `age_out_cliff_level = "WARNING"` when `child_age_months >= 30` and `"CRITICAL"` when `child_age_months >= 33` (Mississippi's ~71-day 4-hop paper-fax bounce chain ages a 34-month-old out of First Steps Part C before therapy begins).
   - **Mississippi Delta Zero-Vehicle Transport Guardrail:** When `has_vehicle == false` or tract `no_vehicle_rate >= 0.15` and max provider `ST_DISTANCE > 25 km`, set `transport_action_required = true` (`"Schedule MS Medicaid NEMT Ride or Mobile/Tele-Eval"`).
3. **Two Planted Data Traps (CRITICAL):**
   - **Trap A — Bypass `limited_english_rate`:** `acs_under5_tract_demographics.limited_english_rate` is `0.0` across all rows. Never use it for language routing! Match **MSDH Form 1037** `primary_home_language != 'English'` to `bilingual_services_listed = TRUE` and pull Statewide Mississippi NSCH language strata (`19.4%` Non-English vs `33.8%` English).
   - **Trap B — Exclude `audit_*` Columns from Prompts & Routing:** Never pass `audit_black_share`, `audit_hispanic_share`, `audit_asian_share`, `audit_indigenous_share`, or `audit_white_share` into LLM routing prompts or candidate pathway scoring. Query those columns exclusively inside `GET /api/observatory/MS` for Tab 5's Post-Output Equity Audit.

---

## 3. Exact REST Endpoints & JSON Contracts Expected by `src/services/api.ts`

### `GET /api/health`
```json
{
  "status": "ok",
  "jurisdiction": "MS",
  "official_form": "MSDH Form 1037",
  "service": "first-milestones-adk",
  "dataset": "a4i_early_intervention"
}
```

### `POST /api/intake/submit-msdh-1037` (Primary Official State Form Submission Endpoint)
Validates and records an official **MSDH Form 1037** referral submission, opens the 45-day statutory clock, and returns `MsdhForm1037SubmissionReceipt`:
```json
{
  "request": {
    "tracking_id": "MS1037-2026-001",
    "child_initials_or_label": "Mateo R.",
    "child_dob": "2024-04-08",
    "child_age_months": 32,
    "ms_county_name": "Bolivar County (Rural Delta)",
    "child_home_tract_geoid": "28011950100",
    "origin_clinic_id": "SYN-PROV-MS-001",
    "referring_clinician_name": "Dr. Angela Vance, MD — Pediatric Primary Care",
    "coordinator_hub_id": "SYN-PROV-MS-012",
    "inbound_channel": "ehr_electronic_portal",
    "referral_received_date": "2026-12-08",
    "concern_domain": "Expressive Speech/Language",
    "screening_tool_and_notes": "ASQ-3 Communication score below 2 SD cutoff (<10 expressive words).",
    "qualifying_medical_fast_track": false,
    "primary_home_language": "Spanish",
    "interpreter_required": true,
    "medicaid_required": true,
    "ms_medicaid_id_verified": true,
    "has_vehicle": false,
    "written_eval_consent_obtained": false
  },
  "response": {
    "receipt_id": "RCPT-MS1037-2026-001",
    "submitted_at_iso": "2026-12-08T14:30:00Z",
    "statutory_clock_started_date": "2026-12-08",
    "statutory_ifsp_due_date": "2027-01-22",
    "official_form_code": "MSDH Form 1037",
    "intake_case": {
      "case_id": "MS1037-2026-001",
      "state_code": "MS",
      "coordinator_hub_id": "SYN-PROV-MS-012",
      "origin_clinic_id": "SYN-PROV-MS-001",
      "child_Display_Label": "MS1037-2026-001 (Mateo R., 32m — Bolivar County (Rural Delta))",
      "child_age_months": 32,
      "concern_domain": "Expressive Speech/Language",
      "child_home_tract_geoid": "28011950100",
      "medicaid_required": true,
      "primary_home_language": "Spanish",
      "has_vehicle": false,
      "inbound_channel": "ehr_electronic_portal",
      "written_eval_consent_obtained": false,
      "qualifying_medical_fast_track": false,
      "referral_received_date": "2026-12-08",
      "raw_referral_form_text": "MISSISSIPPI STATE DEPARTMENT OF HEALTH — FIRST STEPS EARLY INTERVENTION..."
    }
  }
}
```

### `POST /api/intake/parse` (Secondary Paper-Fax 1037 OCR Helper)
Accepts `{ "raw_text": string, "state_code": "MS", "coordinator_hub_id": string }` and returns `CanonicalIntakeCase` with validated 11-digit Mississippi `"28..."` Census Tract GEOID.

### `POST /api/routing/recommend`
Accepts `{ "intake_case": CanonicalIntakeCase }` (`state_code: "MS"`) and returns `RoutingRecommendationResponse`:
- `statutory_due_date` (`+45` calendar days), `days_until_36m_age_out`, `age_out_cliff_level` (`CRITICAL | WARNING | SAFE`)
- `tract_context` (Mississippi Census ACS tract) + `nsch_language_stratum` & `nsch_english_reference` (Statewide MS NSCH)
- `counterfactual_status_quo`: Historical MS 4-hop `paper_fax` bounce chain via `SYN-PROV-MS-101` (~71d, `compliant_45d: false`)
- `recommended_paths`: Array of 3 Mississippi `PathwayRoute` objects clearing `<= 45` days:
  - `OPTION_A`: Fastest Compliant Electronic Route via `SYN-PROV-MS-102` (~25d)
  - `OPTION_B`: Closest Proximity Car-Free Delta Route via `SYN-PROV-MS-103` (~38d, <10 km)
  - `OPTION_C`: 2-Hop Fast-Track Direct Placement (~16d, `is_conditional_fast_track: true` when `qualifying_medical_fast_track: true` on Form 1037)
- `caregiver_bilingual_note`: Plain-language English & Español action steps for Mississippi First Steps families.

### `POST /api/simulate/what-if`
Supports two modes via `mode` discriminator:
- `"CASE_OVERRIDE"`: Evaluates manual MS `eval_hub_id`, `therapy_vendor_id`, `hop1_channel`, `hop2_channel`, and `transport_accommodation`. Automatically adds a **+24 to +26 day Hop 3 Re-Referral Bounce penalty** if `bilingual_services_listed == false` (e.g., `SYN-PROV-MS-101`) for a non-English family or `accepts_medicaid == false` (`SYN-PROV-MS-104`) for an MS Medicaid child.
- `"REGIONAL_FIX"`: Simulates upgrading `SYN-PROV-MS-012` from `paper_fax` to `ehr_electronic_portal`, funding `+1` bilingual evaluator in the Delta, and deploying mobile/tele-eval vans.

### `POST /api/dispatch/approve-pathway`
Accepts `{ "intake_case": CanonicalIntakeCase, "pathway": PathwayRoute }`, reserves `+1` live waitlist slot on the selected `Multidisciplinary_Eval_Hub` and `EI_Therapy_Vendor`, advances the child's `active_watchlist` entry to Hop 2, and returns `ApprovePathwayDispatchResponse` (`{ dispatched_case_id, reserved_eval_provider_id, reserved_vendor_provider_id, watchlist_entry, live_providers, observatory, routing }`).

### `GET /api/providers/MS` & `POST /api/providers/mutate-capacity`
Returns and stress-tests live Mississippi provider queue utilization (`active_waitlist_count / monthly_slot_capacity`), supporting `UPDATE_NODE`, `SURGE_DELTA_15`, and `RESET_BASELINE` mutations.

### `GET /api/observatory/MS`
Returns `ObservatoryDatasetResponse` for Mississippi containing `active_watchlist`, `historical_chains` (`CHAIN-MS-*`), `flat_sql_waitlist_ranking`, `graph_gql_coordinator_ranking`, `equity_audit_cohorts` (post-output `audit_*` shares), and `spatial_access_deserts`.

### `POST /api/chat/clarify`
Accepts `{ message, active_state: "MS", active_coordinator_id, active_case, routing_summary }` and returns:
```json
{
  "reply_markdown": "Grounded clinical explanation referencing MS ReferralGraph hops...",
  "tool_calls_executed": [
    {
      "tool_name": "ISO GQL ReferralGraph -{2,4}->",
      "summary": "Correlated case_chain_id across 2-to-4 MS hops...",
      "gql_or_sql_preview": "GRAPH a4i_early_intervention.ReferralGraph MATCH ..."
    }
  ]
}
```

---

## 4. Environment Variables Handoff Contract — Agent Lane

### A. Variables Consumed by Agent Team (Provided by Data & Infrastructure Teams)
Set these in the Python ADK / FastAPI service environment:

| Variable | Provided By | Example / Default | Purpose in Python ADK Service |
| :--- | :--- | :--- | :--- |
| `GOOGLE_CLOUD_PROJECT` | Data / Infra Team | `a4i-early-intervention-2026` | Target GCP project for BigQuery MCP & ISO GQL execution |
| `A4I_DATASET` | Data Team | `a4i_early_intervention` | Canonical BigQuery dataset hosting the 6 Mississippi tables |
| `BIGQUERY_LOCATION` | Data Team | `US` | Multi-region location required for BigQuery & `ReferralGraph` jobs |
| `BIGQUERY_GRAPH_NAME` | Data Team | `ReferralGraph` | Property graph name queried via `GRAPH` / `GRAPH_TABLE` |
| `FOCUS_STATE` | Product / Data Team | `MS` | Locks ADK tool filters and Form 1037 validators to Mississippi (FIPS `"28"`) |
| `GEMINI_API_KEY` | Infrastructure Team | *(Secret Manager)* | Gemini API credential (if not using Vertex AI ADC) |
| `GEMINI_MODEL` | Agent Team | `gemini-2.5-flash` | Model alias used for Form 1037 fax OCR extraction & Co-Pilot reasoning |

### B. Variables Provided by Agent Team (Handed Off to Frontend/App Gateway & Infra Teams)
Once the FastAPI / ADK Cloud Run service is deployed, hand these values to the App Gateway (`server.ts`) & Infrastructure teams:

| Variable | Handed Off To | Example Value | How `server.ts` Uses It |
| :--- | :--- | :--- | :--- |
| `ADK_AGENT_PIPELINE_URL` | App Gateway / Infra | `https://ei-triage-agent-xyz-uc.a.run.app` | When set on the Web App container, `server.ts` proxies all `/api/*` requests directly to the live Python ADK pipeline (with zero browser CORS exposure) |
| `ADK_AGENT_API_KEY` *(Optional)* | App Gateway / Infra | *(Secret Manager)* | Optional shared bearer token; when set, `server.ts` attaches `Authorization: Bearer <ADK_AGENT_API_KEY>` and `X-API-Key` headers on upstream ADK calls |

