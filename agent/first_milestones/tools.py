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
    """Rank intake coordinators by how many >45-day chains pass THROUGH them, next to their own
    (often healthy-looking) internal wait, to show why a flat waitlist sort misses them.

    Uses a graph traversal: clinic -> coordinator (the middle node) -> 1-3 more hops, with
    case_chain_id correlated across every hop. Falls back to a SQL aggregate if the GQL fails.

    Args:
        state_code: Two-letter state, e.g. "MS".
    Returns:
        hubs with provider_id, name, median_internal_wait_days, active_waitlist_count,
        breached_episodes, and `method` ("graph" or "sql_fallback").
    """
    gql = f"""
    GRAPH {DATASET}.ReferralGraph
    MATCH (clinic:CareNode {{node_role: 'Screening_Pediatric_Clinic'}})
          -[e1:ReferralHandoff]->
          (coord:CareNode {{node_role: 'Part_C_Intake_Coordinator'}})
          -[rest:ReferralHandoff]->{{1,3}}
          (dest:CareNode)
    WHERE clinic.state_code = @state
      AND (SELECT COUNTIF(h.case_chain_id != e1.case_chain_id) FROM UNNEST(rest) AS h) = 0
    LET chain_wait = e1.handoff_wait_days + (SELECT SUM(h.handoff_wait_days) FROM UNNEST(rest) AS h)
    FILTER chain_wait > {CEILING}
    RETURN coord.provider_id AS provider_id,
           coord.synthetic_organization_name AS synthetic_organization_name,
           coord.median_internal_wait_days AS median_internal_wait_days,
           coord.active_waitlist_count AS active_waitlist_count,
           COUNT(DISTINCT e1.case_chain_id) AS breached_episodes
    ORDER BY breached_episodes DESC
    """
    params = [bigquery.ScalarQueryParameter("state", "STRING", state_code)]
    try:
        hubs = _run(gql, params)
        if hubs:
            return {"method": "graph", "hubs": hubs}
    except Exception as exc:  # GQL syntax/reservation problems: keep the demo working
        print(f"find_bounce_hubs GQL failed, using SQL fallback: {exc}")
    sql = f"""
    WITH ep AS (
      SELECT case_chain_id, SUM(handoff_wait_days) AS total_wait,
             ARRAY_AGG(target_provider_id ORDER BY hop_sequence LIMIT 1)[OFFSET(0)] AS coordinator_id
      FROM {DATASET}.deidentified_part_c_referral_logs
      GROUP BY case_chain_id
    )
    SELECT p.provider_id, p.synthetic_organization_name,
           p.median_internal_wait_days, p.active_waitlist_count,
           COUNTIF(ep.total_wait > {CEILING}) AS breached_episodes
    FROM ep JOIN {DATASET}.pediatric_and_ei_provider_directory p ON p.provider_id = ep.coordinator_id
    WHERE p.state_code = @state AND p.node_role = 'Part_C_Intake_Coordinator'
    GROUP BY 1, 2, 3, 4
    ORDER BY breached_episodes DESC
    """
    return {"method": "sql_fallback", "hubs": _run(sql, params)}


def recommend_pathway(state_code: str, tract_geoid: str = "", needs_medicaid: bool = True,
                      needs_bilingual: bool = True) -> dict:
    """Find evaluation hubs that satisfy the child's constraints, nearest to their home tract,
    with the historical e-referral vs paper_fax handoff wait into each hub.

    Args:
        state_code: Two-letter state.
        tract_geoid: 11-character census tract GEOID (string, keep leading zeros). Leave empty
            to use the state's highest-need tract (most children under 5, then highest poverty).
        needs_medicaid: Require the hub to accept Medicaid.
        needs_bilingual: Require bilingual services.
    Returns:
        candidates with distance_km, internal wait, and avg inbound wait by channel. The caller
        must add each path's waits and confirm the total is <= 45 days.
    """
    if not tract_geoid:
        top = _run(f"""SELECT census_tract_geoid FROM {DATASET}.acs_under5_tract_demographics
            WHERE state_code = @state ORDER BY children_under_5_count DESC, poverty_rate DESC LIMIT 1""",
            [bigquery.ScalarQueryParameter("state", "STRING", state_code)])
        tract_geoid = top[0]["census_tract_geoid"]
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
    candidates = _run(sql, params)
    ids = [c["provider_id"] for c in candidates]
    # Electronic (non-fax) routes: coordinator -> hub, and clinic -> coordinator, avg waits.
    feeders = _run(f"""
        SELECT l.target_provider_id AS hub_id, l.source_provider_id AS coordinator_id,
               s.synthetic_organization_name AS coordinator, ROUND(AVG(l.handoff_wait_days), 1) AS avg_wait_days
        FROM {DATASET}.deidentified_part_c_referral_logs l
        JOIN {DATASET}.pediatric_and_ei_provider_directory s ON s.provider_id = l.source_provider_id
        WHERE l.target_provider_id IN UNNEST(@ids) AND l.transmission_channel != 'paper_fax'
        GROUP BY 1, 2, 3 ORDER BY avg_wait_days""", [bigquery.ArrayQueryParameter("ids", "STRING", ids)])
    intake = _run(f"""
        SELECT l.target_provider_id AS coordinator_id, ROUND(AVG(l.handoff_wait_days), 1) AS avg_clinic_to_intake_days
        FROM {DATASET}.deidentified_part_c_referral_logs l
        WHERE l.transmission_channel != 'paper_fax' AND l.hop_sequence = 1
        GROUP BY 1""")
    return {"tract_used": tract_geoid, "candidates": candidates,
            "electronic_coordinator_to_hub": feeders, "electronic_clinic_to_intake": intake}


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


def get_chain_hops(chain_id: str) -> dict:
    """Hop-by-hop detail of one real referral episode (for the observed path).

    Args:
        chain_id: A case_chain_id from find_breached_chains, e.g. "CHAIN-MS-008".
    Returns:
        hops ordered by hop_sequence: from/to organization names, channel, wait_days,
        plus total_wait_days.
    """
    sql = f"""
    SELECT l.hop_sequence AS hop, s.synthetic_organization_name AS from_org,
           t.synthetic_organization_name AS to_org, l.transmission_channel AS channel,
           l.handoff_wait_days AS wait_days
    FROM {DATASET}.deidentified_part_c_referral_logs l
    JOIN {DATASET}.pediatric_and_ei_provider_directory s ON s.provider_id = l.source_provider_id
    JOIN {DATASET}.pediatric_and_ei_provider_directory t ON t.provider_id = l.target_provider_id
    WHERE l.case_chain_id = @chain ORDER BY l.hop_sequence
    """
    hops = _run(sql, [bigquery.ScalarQueryParameter("chain", "STRING", chain_id)])
    return {"hops": hops, "total_wait_days": sum(h["wait_days"] for h in hops)}


def _clean(o):
    import decimal
    if isinstance(o, dict):
        return {k: _clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_clean(v) for v in o]
    if isinstance(o, decimal.Decimal):
        return float(o)
    return o if isinstance(o, (str, int, float, bool)) or o is None else str(o)


def analyze_state(state_code: str = "MS", tract_geoid: str = "", needs_medicaid: bool = True,
                  needs_bilingual: bool = True) -> dict:
    """One-call 45-day analysis: observed breached path, bounce hub, recommended <=45-day path,
    and equity audit. Runs the other tools and does the path arithmetic in Python.

    Args:
        state_code: Two-letter state, default "MS".
        tract_geoid: Child's 11-char tract GEOID; empty = state's highest-need tract.
        needs_medicaid: Require Medicaid-accepting evaluation hub.
        needs_bilingual: Require bilingual services.
    Returns:
        observed_path, recommended_path (with totals and within_45_days), bounce_hub,
        equity_audit, tract_used, and hub eligibility checks.
    """
    rec = recommend_pathway(state_code, tract_geoid, needs_medicaid, needs_bilingual)
    tract_used = rec["tract_used"]
    # Observed path: the breached chain whose origin clinic is nearest the child's tract.
    chains = find_breached_chains(state_code, limit=60)["chains"]
    worst = None
    if chains:
        ids = list({c["origin_clinic_id"] for c in chains})
        dist = {r["provider_id"]: r["km"] for r in _run(f"""
            SELECT p.provider_id, ST_DISTANCE(ST_CENTROID(d.tract_geom), p.provider_geom) / 1000 AS km
            FROM {DATASET}.pediatric_and_ei_provider_directory p
            JOIN {DATASET}.acs_under5_tract_demographics d ON d.census_tract_geoid = @tract
            WHERE p.provider_id IN UNNEST(@ids)""",
            [bigquery.ScalarQueryParameter("tract", "STRING", tract_used),
             bigquery.ArrayQueryParameter("ids", "STRING", ids)])}
        worst = min(chains, key=lambda c: (dist.get(c["origin_clinic_id"], 1e9), -c["chain_wait_days"]))
    observed = []
    if worst:
        observed = [{"hop": h["hop"], "from": h["from_org"], "to": h["to_org"],
                     "channel": h["channel"], "wait_days": h["wait_days"]}
                    for h in get_chain_hops(worst["chain_id"])["hops"]]
    hub_res = find_bounce_hubs(state_code)
    hubs = hub_res["hubs"]
    top_hub = hubs[0] if hubs else None
    intake = {r["coordinator_id"]: r["avg_clinic_to_intake_days"] for r in rec["electronic_clinic_to_intake"]}

    # Never route the child through a top bounce hub (ties included); fall back only if no other route exists.
    top_n = hubs[0]["breached_episodes"] if hubs else 0
    avoid = {h["provider_id"] for h in hubs if h["breached_episodes"] == top_n and top_n > 0}
    recommended, hub_checks, avoided = [], None, sorted(avoid)
    for blocked in (avoid, set()):
        for hub in rec["candidates"]:  # nearest first; take the first with a feasible electronic route
            routes = [f for f in rec["electronic_coordinator_to_hub"]
                      if f["hub_id"] == hub["provider_id"] and f["coordinator_id"] in intake
                      and f["coordinator_id"] not in blocked]
            if not routes:
                continue
            best = min(routes, key=lambda f: f["avg_wait_days"] + intake[f["coordinator_id"]])
            origin = worst["origin_clinic"] if worst else "Screening clinic"
            recommended = [
                {"hop": 1, "from": origin, "to": best["coordinator"], "channel": "e_referral",
                 "wait_days": round(intake[best["coordinator_id"]])},
                {"hop": 2, "from": best["coordinator"], "to": hub["synthetic_organization_name"],
                 "channel": "e_referral", "wait_days": round(best["avg_wait_days"])}]
            hub_checks = {"medicaid": hub["accepts_medicaid"], "bilingual": hub["bilingual_services_listed"],
                          "distance_km": hub["distance_km"]}
            break
        if recommended:
            if not blocked:
                avoided = []  # had to use a flagged coordinator
            break
    total = sum(h["wait_days"] for h in recommended)
    audit = equity_audit(state_code)["tracts"][:6]
    return _clean({
        "ceiling_days": CEILING, "state": state_code, "tract_used": tract_used,
        "assumptions": (f"State {state_code}; tract {tract_used}"
                        f"{'' if tract_geoid else ' (default: highest-need tract, none given)'}; "
                        f"Medicaid {'required' if needs_medicaid else 'not required'}; "
                        f"bilingual {'required' if needs_bilingual else 'not required'}; "
                        f"recommended route avoids top bounce hub(s) {', '.join(avoided) if avoided else 'none (no alternative route found)'}; "
                        f"observed route = breached chain starting nearest this tract"
                        f"{' (' + worst['chain_id'] + ')' if worst else ''}."),
        "observed_path": observed, "observed_total_days": sum(h["wait_days"] for h in observed),
        "bounce_hub": top_hub, "bounce_hub_method": hub_res["method"], "recommended_path": recommended, "recommended_total_days": total,
        "recommended_within_45_days": bool(recommended) and total <= CEILING, "hub_checks": hub_checks,
        "equity_audit": [{"tract": t["tract"], "breach_rate": t["breach_rate"], "under5": t["under5"]}
                         for t in audit]})
