"""Custom tools: multi-hop ISO GQL analysis + routing constraints over a4i_early_intervention.

All provider/referral data is 100% synthetic. Column names come from the starter notebook;
`part_c_vendor` status is not modeled here yet (TODO once the column name is confirmed).
"""
import os
from google.cloud import bigquery

PROJECT = os.environ.get("GOOGLE_CLOUD_PROJECT")
DATASET = os.environ.get("A4I_DATASET", "a4i_early_intervention")
CEILING = 45
_bq = None


def _client() -> bigquery.Client:
    global _bq
    if _bq is None:
        _bq = bigquery.Client(project=PROJECT)
    return _bq


def _run(sql: str, params: list | None = None) -> list[dict]:
    cfg = bigquery.QueryJobConfig(query_parameters=params or [])
    return [dict(r) for r in _client().query(sql, job_config=cfg).result()]


def find_breached_chains(state_code: str, limit: int = 15) -> dict:
    """Trace real child referral episodes that bounced across 3-4 hops and exceeded 45 days.

    Uses a variable-length ISO GQL traversal (-{2,4}->) with case_chain_id correlated across
    every hop so one child's hops are never stitched to another's.

    Args:
        state_code: Two-letter state, e.g. "MS".
        limit: Max chains to return.
    Returns:
        dict with `chains`: chain_id, origin clinic, intake coordinator id, final vendor,
        total_hops, fax_hops, chain_wait_days.
    """
    sql = f"""
    GRAPH {DATASET}.ReferralGraph
    MATCH (clinic:CareNode {{node_role: 'Screening_Pediatric_Clinic'}})
          -[hops:ReferralHandoff]->{{2,4}}
          (vendor:CareNode {{node_role: 'EI_Therapy_Vendor'}})
    WHERE clinic.state_code = @state
      AND ARRAY_LENGTH(hops) >= 3
      AND (SELECT COUNT(DISTINCT h.case_chain_id) FROM UNNEST(hops) AS h) = 1
    LET total_hops = ARRAY_LENGTH(hops),
        chain_id = hops[OFFSET(0)].case_chain_id,
        chain_wait_days = (SELECT SUM(h.handoff_wait_days) FROM UNNEST(hops) AS h),
        fax_hops = (SELECT COUNTIF(h.transmission_channel = 'paper_fax') FROM UNNEST(hops) AS h)
    FILTER chain_wait_days > {CEILING}
    RETURN chain_id, clinic.provider_id AS origin_clinic_id,
           clinic.synthetic_organization_name AS origin_clinic,
           hops[OFFSET(0)].target_provider_id AS intake_coordinator_id,
           vendor.synthetic_organization_name AS final_vendor,
           total_hops, fax_hops, chain_wait_days
    ORDER BY chain_wait_days DESC
    LIMIT {int(limit)}
    """
    return {"chains": _run(sql, [bigquery.ScalarQueryParameter("state", "STRING", state_code)])}


def find_bounce_hubs(state_code: str) -> dict:
    """Rank intake coordinators by how many >45-day chains pass through them, next to their own
    (often healthy-looking) internal wait, to show why a flat waitlist sort misses them.

    Args:
        state_code: Two-letter state, e.g. "MS".
    """
    sql = f"""
    WITH ep AS (
      SELECT case_chain_id, SUM(handoff_wait_days) AS total_wait,
             COUNTIF(transmission_channel = 'paper_fax') AS fax_hops,
             ARRAY_AGG(target_provider_id ORDER BY hop_sequence LIMIT 1)[OFFSET(0)] AS coordinator_id
      FROM {DATASET}.deidentified_part_c_referral_logs
      GROUP BY case_chain_id
    )
    SELECT p.provider_id, p.synthetic_organization_name,
           p.median_internal_wait_days, p.active_waitlist_count,
           COUNT(*) AS routed_episodes,
           COUNTIF(ep.total_wait > {CEILING}) AS breached_episodes,
           SUM(ep.fax_hops) AS fax_hops
    FROM ep JOIN {DATASET}.pediatric_and_ei_provider_directory p ON p.provider_id = ep.coordinator_id
    WHERE p.state_code = @state AND p.node_role = 'Part_C_Intake_Coordinator'
    GROUP BY 1, 2, 3, 4
    ORDER BY breached_episodes DESC
    """
    return {"hubs": _run(sql, [bigquery.ScalarQueryParameter("state", "STRING", state_code)])}


def recommend_pathway(state_code: str, tract_geoid: str, needs_medicaid: bool = True,
                      needs_bilingual: bool = True) -> dict:
    """Find evaluation hubs that satisfy the child's constraints, nearest to their home tract,
    with the historical e-referral vs paper_fax handoff wait into each hub.

    Args:
        state_code: Two-letter state.
        tract_geoid: 11-character census tract GEOID (string, keep leading zeros).
        needs_medicaid: Require the hub to accept Medicaid.
        needs_bilingual: Require bilingual services.
    Returns:
        candidates with distance_km, internal wait, and avg inbound wait by channel. The caller
        must add each path's waits and confirm the total is <= 45 days.
    """
    sql = f"""
    SELECT p.provider_id, p.synthetic_organization_name, p.accepts_medicaid,
           p.bilingual_services_listed, p.active_waitlist_count, p.median_internal_wait_days,
           ROUND(ST_DISTANCE(ST_CENTROID(d.tract_geom), p.provider_geom) / 1000, 1) AS distance_km,
           (SELECT AVG(handoff_wait_days) FROM {DATASET}.deidentified_part_c_referral_logs l
             WHERE l.target_provider_id = p.provider_id AND l.transmission_channel != 'paper_fax') AS avg_inbound_wait_electronic,
           (SELECT AVG(handoff_wait_days) FROM {DATASET}.deidentified_part_c_referral_logs l
             WHERE l.target_provider_id = p.provider_id AND l.transmission_channel = 'paper_fax') AS avg_inbound_wait_fax
    FROM {DATASET}.pediatric_and_ei_provider_directory p
    JOIN {DATASET}.acs_under5_tract_demographics d ON d.census_tract_geoid = @tract
    WHERE p.state_code = @state AND p.node_role = 'Multidisciplinary_Eval_Hub'
      AND (NOT @medicaid OR p.accepts_medicaid) AND (NOT @bilingual OR p.bilingual_services_listed)
    ORDER BY distance_km
    LIMIT 5
    """
    params = [bigquery.ScalarQueryParameter("state", "STRING", state_code),
              bigquery.ScalarQueryParameter("tract", "STRING", tract_geoid),
              bigquery.ScalarQueryParameter("medicaid", "BOOL", needs_medicaid),
              bigquery.ScalarQueryParameter("bilingual", "BOOL", needs_bilingual)]
    return {"candidates": _run(sql, params)}


def equity_audit(state_code: str) -> dict:
    """Breach rate of referral episodes by the originating clinic's census tract, with under-5
    population and poverty, to show which neighborhoods are hit by >45-day chains.

    Args:
        state_code: Two-letter state.
    """
    sql = f"""
    WITH ep AS (
      SELECT case_chain_id, SUM(handoff_wait_days) AS total_wait,
             ARRAY_AGG(source_provider_id ORDER BY hop_sequence LIMIT 1)[OFFSET(0)] AS origin_id
      FROM {DATASET}.deidentified_part_c_referral_logs GROUP BY case_chain_id
    )
    SELECT p.census_tract_geoid AS tract, COUNT(*) AS episodes,
           COUNTIF(ep.total_wait > {CEILING}) AS breaches,
           SAFE_DIVIDE(COUNTIF(ep.total_wait > {CEILING}), COUNT(*)) AS breach_rate,
           ANY_VALUE(d.children_under_5_count) AS under5, ANY_VALUE(d.poverty_rate) AS poverty_rate
    FROM ep JOIN {DATASET}.pediatric_and_ei_provider_directory p ON p.provider_id = ep.origin_id
    LEFT JOIN {DATASET}.acs_under5_tract_demographics d ON d.census_tract_geoid = p.census_tract_geoid
    WHERE p.state_code = @state
    GROUP BY 1 ORDER BY breach_rate DESC
    """
    return {"tracts": _run(sql, [bigquery.ScalarQueryParameter("state", "STRING", state_code)])}
