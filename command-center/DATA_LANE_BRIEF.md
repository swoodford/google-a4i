# Data Lane Engineering Brief — Mississippi BigQuery Schemas, ISO GQL Property Graph & Data Traps

## 1. Canonical Dataset & Tables (`a4i_early_intervention`, Filtered to `state_code = 'MS'`)
All queries run in BigQuery dataset `a4i_early_intervention` (`US` multi-region) focused exclusively on **Mississippi (`state_code = 'MS'`, State FIPS `"28"`)**:

1. **`acs_under5_tract_demographics`** (Real US Census ACS 5-Year Mississippi Tract Data)
   - Key columns:
     - `census_tract_geoid` (`STRING`, exact 11 digits starting with `"28"`, e.g. Bolivar County `"28011950100"`, Hinds County `"28049001800"`, Humphreys County `"28053950200"`)
     - `county_fips` (`STRING`, 5 digits starting with `"28"`, e.g. `"28011"`, `"28049"`, `"28053"`)
     - `state_code` (`'MS'`)
     - `children_under_5_count`, `poverty_rate`, `no_vehicle_rate`
     - `limited_english_rate` (**PLANTED TRAP: `0.0` everywhere — never use for routing!**)
     - `tract_geom` (`GEOGRAPHY`)
     - Post-output equity audit columns ONLY: `audit_black_share`, `audit_hispanic_share`, `audit_asian_share`, `audit_indigenous_share`, `audit_white_share`.
2. **`nsch_developmental_screening_survey`** (Real HRSA NSCH Survey for `MS` — `Statewide` Only)
   - Contains **6 strata rows for Mississippi** (`state_code = 'MS'`, `geography_level = 'Statewide'`, `stratum_category`, `stratum_label`, `developmental_screening_rate_pct` — e.g., `19.4%` Non-English Primary Home Language vs `33.8%` English Primary Home Language).
   - **6x Fan-Out Guardrail:** NEVER join `nsch_developmental_screening_survey` directly to Mississippi tract rows on `state_code = 'MS'` without filtering `WHERE stratum_label = '...'` — otherwise every tract multiplies 6x!
3. **`idea_part_c_agency_performance`** (`[Synthetic]` MS First Steps Districts + OSEP Indicator C7 Metrics)
   - Columns: `agency_id` (`SYN-PARTC-MS-*`), `state_code = 'MS'`, `synthetic_agency_name`, `coordinator_provider_id` (`SYN-PROV-MS-012`, `SYN-PROV-MS-014`), `timely_45d_ifsp_pct` (`52.5%` Mississippi baseline), `ifsp_delayed_capacity_count`, `ifsp_delayed_family_count` (~3.3:1 system capacity vs family delay ratio).
4. **`pediatric_and_ei_provider_directory`** (100% `[Synthetic]` Mississippi `CareNode` Vertices)
   - Columns: `provider_id` (`SYN-PROV-MS-*`), `state_code = 'MS'`, `synthetic_organization_name`, `node_role` (`Screening_Pediatric_Clinic`, `Part_C_Intake_Coordinator`, `Multidisciplinary_Eval_Hub`, `EI_Therapy_Vendor`), `median_internal_wait_days`, `active_waitlist_count`, `monthly_slot_capacity`, `accepts_medicaid`, `bilingual_services_listed`, `part_c_vendor_enrolled`, `provider_geom` (`GEOGRAPHY`).
5. **`deidentified_part_c_referral_logs`** (100% `[Synthetic]` Mississippi `ReferralHandoff` Edges)
   - Columns: `edge_id`, `case_chain_id` (`CHAIN-MS-*`), `state_code = 'MS'`, `from_provider_id`, `to_provider_id`, `hop_sequence`, `transmission_channel` (`ehr_electronic_portal`, `paper_fax`, `phone_voicemail`), `handoff_wait_days`, `dropoff_rate_pct`, `is_re_referral_bounce`, `handoff_reason`, `home_tract_geoid`.
6. **`msdh_form_1037_submissions`** (Intake Table for Submitted Official Mississippi Forms)
   - Stores submitted `MSDH Form 1037` packets from `POST /api/intake/submit-msdh-1037`:
     `receipt_id`, `case_id`, `child_initials_or_label`, `child_age_months`, `ms_county_name`, `child_home_tract_geoid`, `origin_clinic_id`, `referring_clinician_name`, `coordinator_hub_id`, `inbound_channel`, `referral_received_date`, `statutory_ifsp_due_date`, `concern_domain`, `screening_tool_and_notes`, `qualifying_medical_fast_track`, `primary_home_language`, `medicaid_required`, `has_vehicle`, `written_eval_consent_obtained`, `submitted_at`.

---

## 2. Mississippi String GEOID & FIPS Normalization
Enforce `STRING` types for all Mississippi FIPS and Census Tract identifiers (`state_fips = "28"`, 5-char `county_fips = "28..."`, 11-char `census_tract_geoid = "28........."`):
```sql
LPAD(CAST(census_tract_geoid AS STRING), 11, '0') AS census_tract_geoid,
LPAD(CAST(county_fips AS STRING), 5, '0') AS county_fips,
'28' AS state_fips
```

---

## 3. Exact BigQuery Property Graph DDL (`ReferralGraph`)
BigQuery `CREATE OR REPLACE PROPERTY GRAPH` does **not** support `GEOGRAPHY` columns inside graph element properties and requires unbackticked `dataset.table` references in DDL:
```sql
CREATE OR REPLACE PROPERTY GRAPH a4i_early_intervention.ReferralGraph
  NODE TABLES (
    a4i_early_intervention.pediatric_and_ei_provider_directory
      KEY (provider_id)
      LABEL CareNode
      PROPERTIES ALL COLUMNS EXCEPT (provider_geom)
  )
  EDGE TABLES (
    a4i_early_intervention.deidentified_part_c_referral_logs
      KEY (edge_id)
      SOURCE KEY (from_provider_id) REFERENCES pediatric_and_ei_provider_directory (provider_id)
      DESTINATION KEY (to_provider_id) REFERENCES pediatric_and_ei_provider_directory (provider_id)
      LABEL ReferralHandoff
      PROPERTIES ALL COLUMNS
  );
```

---

## 4. Two Required ISO GQL Query Patterns for Mississippi (`state_code = 'MS'`)

### Pattern A — Historical MS Bounce Audit & Coordinator Root-Cause Diagnosis (Correlated `case_chain_id`)
*Note: Inside `GRAPH`, SQL `HAVING` is invalid — always use ISO GQL `LET` + `NEXT` + `FILTER`!*
```sql
GRAPH a4i_early_intervention.ReferralGraph
MATCH (clinic:CareNode {node_role: 'Screening_Pediatric_Clinic', state_code: 'MS'})
      -[hops:ReferralHandoff]->{2,4}
      (vendor:CareNode {node_role: 'EI_Therapy_Vendor', state_code: 'MS'})
WHERE (SELECT COUNT(DISTINCT h.case_chain_id) FROM UNNEST(hops) AS h) = 1
LET chain_id = hops[OFFSET(0)].case_chain_id
LET coordinator_id = hops[OFFSET(0)].to_provider_id
LET hop_count = ARRAY_LENGTH(hops)
LET handoff_days = (SELECT SUM(h.handoff_wait_days) FROM UNNEST(hops) AS h)
NEXT FILTER hop_count >= 2
RETURN chain_id, coordinator_id, hop_count, handoff_days
ORDER BY handoff_days DESC;
```

### Pattern B — Prospective `<=45-Day` Candidate Pathway Discovery for Submitted `MSDH Form 1037`
Drops `case_chain_id` correlation across hops to discover valid Mississippi routes clearing 45 days, then joins `GEOGRAPHY` outside `GRAPH_TABLE`:
```sql
WITH candidate_paths AS (
  SELECT *
  FROM GRAPH_TABLE(
    a4i_early_intervention.ReferralGraph
    MATCH (c:CareNode {provider_id: @origin_clinic_id, state_code: 'MS'})
          -[e1:ReferralHandoff]->(coord:CareNode {provider_id: @coordinator_hub_id, state_code: 'MS'})
          -[e2:ReferralHandoff]->(eval:CareNode {node_role: 'Multidisciplinary_Eval_Hub', state_code: 'MS'})
          -[e3:ReferralHandoff]->(v:CareNode {node_role: 'EI_Therapy_Vendor', state_code: 'MS'})
    WHERE (@medicaid_req = FALSE OR (eval.accepts_medicaid = TRUE AND v.accepts_medicaid = TRUE))
      AND (@bilingual_req = FALSE OR (eval.bilingual_services_listed = TRUE AND v.bilingual_services_listed = TRUE))
      AND v.part_c_vendor_enrolled = TRUE
    LET est_total_days = c.median_internal_wait_days + coord.median_internal_wait_days
                         + eval.median_internal_wait_days + v.median_internal_wait_days + 6
    NEXT FILTER est_total_days <= 45
    COLUMNS (
      eval.provider_id AS eval_id,
      eval.synthetic_organization_name AS eval_name,
      v.provider_id AS vendor_id,
      v.synthetic_organization_name AS vendor_name,
      est_total_days
    )
  )
)
SELECT cp.*,
  ROUND(ST_DISTANCE(ST_CENTROID(t.tract_geom), p_eval.provider_geom) / 1000.0, 1) AS eval_distance_km
FROM candidate_paths cp
JOIN `a4i_early_intervention.acs_under5_tract_demographics` t
  ON t.census_tract_geoid = @child_home_tract_geoid AND t.state_code = 'MS'
JOIN `a4i_early_intervention.pediatric_and_ei_provider_directory` p_eval
  ON p_eval.provider_id = cp.eval_id
ORDER BY cp.est_total_days ASC, eval_distance_km ASC;
```

---

## 5. Post-Output Mississippi Equity Audit Query (Tab 5 Only)
Join `audit_*` demographic shares **after** historical and agent-recommended MS routes are produced:
```sql
SELECT
  CASE WHEN total_chain_days > 45 THEN 'Historical Breached (>45d)' ELSE 'Historical Timely (<=45d)' END AS cohort_label,
  COUNT(DISTINCT case_chain_id) AS case_count,
  ROUND(AVG(t.poverty_rate) * 100, 1) AS mean_poverty_rate_pct,
  ROUND(AVG(t.no_vehicle_rate) * 100, 1) AS mean_no_vehicle_rate_pct,
  ROUND(AVG(t.audit_black_share) * 100, 1) AS audit_black_share_pct,
  ROUND(AVG(t.audit_hispanic_share) * 100, 1) AS audit_hispanic_share_pct,
  ROUND(AVG(t.audit_white_share) * 100, 1) AS audit_white_share_pct
FROM historical_ms_chain_rollups r
JOIN `a4i_early_intervention.acs_under5_tract_demographics` t
  ON r.home_tract_geoid = t.census_tract_geoid
WHERE t.state_code = 'MS'
GROUP BY cohort_label;
```

---

## 6. Environment Variables Handoff Contract — Data Lane

### Variables Provided by Data Team (Handed Off to Agent, Infrastructure & App Gateway Teams)
After staging the 6 Mississippi tables and running `CREATE OR REPLACE PROPERTY GRAPH`, deliver these exact environment variable values to the other lanes:

| Variable | Handed Off To | Expected Value / Format | Purpose |
| :--- | :--- | :--- | :--- |
| `GOOGLE_CLOUD_PROJECT` | Agent, Infra, App Gateway | `a4i-early-intervention-2026` | GCP Project ID hosting the BigQuery dataset and `ReferralGraph` |
| `A4I_DATASET` | Agent, Infra, App Gateway | `a4i_early_intervention` | Canonical BigQuery dataset name containing the 6 MS tables |
| `BIGQUERY_LOCATION` | Agent, Infra, App Gateway | `US` | BigQuery dataset multi-region location (must match `a4i-graph` Enterprise reservation) |
| `BIGQUERY_GRAPH_NAME` | Agent, App Gateway | `ReferralGraph` | Exact BigQuery Property Graph name referenced in ISO GQL `GRAPH` / `GRAPH_TABLE` |
| `FOCUS_STATE` | Agent, App Gateway | `MS` | Enforces `state_code = 'MS'` and 11-char `"28..."` Census Tract GEOID validation |
| `BIGQUERY_ENABLED` | App Gateway / Infra | `true` | Flips live BigQuery read/write execution on once service-account IAM (`roles/bigquery.dataEditor`, `roles/bigquery.jobUser`) is bound |

