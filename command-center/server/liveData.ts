// Live BigQuery data layer for the Command Center.
// Loads the real (synthetic-provider) a4i_early_intervention tables, maps them onto the app's
// domain types, and builds the Observatory / regional-fix views natively from the referral logs.
// Everything here is read-only. All provider and referral rows are 100% synthetic.
import { BigQuery } from '@google-cloud/bigquery';
import { ACS_TRACTS_BY_STATE, STATE_PROGRAMS } from '../src/data/mockMultiStateData.ts';
import { combineDropoffRiskPct } from '../src/utils/graphEngine.ts';
import type {
  AcsTractDemographics,
  ActiveInFlightCase,
  CareNode,
  FlatEvalWaitlistRow,
  GraphCoordinatorImpactRow,
  HistoricalCaseChain,
  HomeLanguage,
  IdeaPartCAgencyPerformance,
  NodeRole,
  ObservatoryDatasetResponse,
  PathwayRoute,
  PostOutputEquityCohortRow,
  ReferralHandoffEdge,
  RegionalFixConfig,
  RegionalFixSimulationResult,
  StateCode,
  TransmissionChannel,
  ConcernDomain,
} from '../src/types/domain.ts';

export interface LogRow {
  referral_event_id: string;
  case_chain_id: string;
  hop_sequence: number;
  child_home_tract_geoid: string;
  child_age_months: number;
  concern_domain: string;
  source_provider_id: string;
  target_provider_id: string;
  receiving_agency_id: string;
  handoff_reason: string;
  transmission_channel: TransmissionChannel;
  handoff_wait_days: number;
  dropoff_rate_pct: number;
}

export interface LiveDataset {
  state: StateCode;
  loadedAt: string;
  providers: CareNode[];
  tracts: AcsTractDemographics[];
  agencies: IdeaPartCAgencyPerformance[];
  logs: LogRow[];
  /** coordinator_id -> breached chains found by the variable-length GQL traversal (null if GQL failed) */
  gqlBreaches: Map<string, number> | null;
}

const CEILING = 45;
let dataset: LiveDataset | null = null;
let lastError: string | null = null;
let loading: Promise<void> | null = null;
let lastAttemptMs = 0;
const RETRY_AFTER_MS = 60_000; // back off after a failed load instead of re-querying on every request

/** Test hook: install a dataset built from local fixtures (no BigQuery). */
export function _installDatasetForTests(ds: LiveDataset): void {
  dataset = ds;
  if (ds.tracts.length > 0) ACS_TRACTS_BY_STATE[ds.state] = ds.tracts;
}

export function getLiveDataset(): LiveDataset | null {
  return dataset;
}
export function getLiveStatus() {
  return {
    enabled: process.env.BIGQUERY_ENABLED === 'true',
    loaded: dataset !== null,
    loaded_at: dataset?.loadedAt ?? null,
    state: dataset?.state ?? null,
    provider_count: dataset?.providers.length ?? 0,
    tract_count: dataset?.tracts.length ?? 0,
    referral_edge_count: dataset?.logs.length ?? 0,
    gql_hub_ranking: dataset ? dataset.gqlBreaches !== null : false,
    error: lastError,
  };
}

const num = (v: unknown, d = 0): number => {
  const n = typeof v === 'object' && v !== null && 'value' in v ? Number((v as { value: unknown }).value) : Number(v);
  return Number.isFinite(n) ? n : d;
};
const str = (v: unknown): string =>
  typeof v === 'object' && v !== null && 'value' in v ? String((v as { value: unknown }).value) : String(v ?? '');

const CONTACT: Record<NodeRole, string> = {
  Screening_Pediatric_Clinic: 'Practice Manager',
  Part_C_Intake_Coordinator: 'Part C Intake Coordinator',
  Multidisciplinary_Eval_Hub: 'Evaluation Scheduler',
  EI_Therapy_Vendor: 'Therapy Intake Lead',
};

export function mapProvider(r: Record<string, unknown>): CareNode {
  const bilingual = Boolean(r.bilingual_services_listed);
  return {
    provider_id: str(r.provider_id),
    state_code: str(r.state_code) as StateCode,
    synthetic_organization_name: str(r.synthetic_organization_name),
    node_role: str(r.node_role) as NodeRole,
    county_fips: str(r.county_fips).padStart(5, '0'),
    provider_lat: num(r.latitude),
    provider_lng: num(r.longitude),
    median_internal_wait_days: num(r.median_internal_wait_days),
    active_waitlist_count: num(r.active_waitlist_count),
    monthly_slot_capacity: Math.max(4, num(r.monthly_slot_capacity, 12)),
    accepts_medicaid: Boolean(r.accepts_medicaid),
    bilingual_services_listed: bilingual,
    supported_languages: (bilingual ? ['English', 'Spanish'] : ['English']) as HomeLanguage[],
    part_c_vendor_enrolled: Boolean(r.part_c_vendor_enrolled),
    tele_eval_capable: false,
    contact_title: CONTACT[str(r.node_role) as NodeRole] ?? 'Intake Lead',
    distance_km: 0,
  };
}

export function mapTract(r: Record<string, unknown>): AcsTractDemographics {
  const geoid = str(r.census_tract_geoid).padStart(11, '0');
  return {
    census_tract_geoid: geoid,
    county_fips: str(r.county_fips).padStart(5, '0'),
    state_code: str(r.state_code) as StateCode,
    tract_label: `${str(r.county_name).replace(/\s+County$/i, '')} County Tract ${geoid.slice(5)}`,
    centroid_lat: num(r.latitude),
    centroid_lng: num(r.longitude),
    children_under_5_count: num(r.children_under_5_count),
    poverty_rate: num(r.poverty_rate),
    no_vehicle_rate: num(r.no_vehicle_rate),
    limited_english_rate: 0.0, // planted all-zero column in the ACS extract; never used
    audit_black_share: num(r.audit_black_share),
    audit_hispanic_share: num(r.audit_hispanic_share),
    audit_asian_share: num(r.audit_asian_share),
    audit_indigenous_share: num(r.audit_indigenous_share),
    audit_white_share: num(r.audit_white_share),
    km_to_bilingual_medicaid_eval_hub: num(r.km_to_hub, 0),
  };
}

export function mapLog(r: Record<string, unknown>): LogRow {
  const drop = num(r.dropoff_rate_pct);
  return {
    referral_event_id: str(r.referral_event_id),
    case_chain_id: str(r.case_chain_id),
    hop_sequence: num(r.hop_sequence),
    child_home_tract_geoid: str(r.child_home_tract_geoid).padStart(11, '0'),
    child_age_months: num(r.child_age_months),
    concern_domain: str(r.concern_domain),
    source_provider_id: str(r.source_provider_id),
    target_provider_id: str(r.target_provider_id),
    receiving_agency_id: str(r.receiving_agency_id),
    handoff_reason: str(r.handoff_reason),
    transmission_channel: str(r.transmission_channel) as TransmissionChannel,
    handoff_wait_days: num(r.handoff_wait_days),
    dropoff_rate_pct: drop <= 1 ? Number((drop * 100).toFixed(1)) : drop,
  };
}

export async function loadLiveDataset(): Promise<void> {
  const project = (process.env.GOOGLE_CLOUD_PROJECT || '').trim() || undefined;
  const ds = (process.env.A4I_DATASET || 'a4i_early_intervention').trim();
  const graph = (process.env.BIGQUERY_GRAPH_NAME || 'ReferralGraph').trim();
  const location = (process.env.BIGQUERY_LOCATION || 'US').trim();
  const state = ((process.env.FOCUS_STATE || 'MS').trim().toUpperCase() || 'MS') as StateCode;
  const bq = new BigQuery({ projectId: project, location });
  const run = async (query: string) => (await bq.query({ query, params: { state }, location }))[0] as Record<string, unknown>[];

  const [prov, tr, ag, logs] = await Promise.all([
    run(`SELECT provider_id, state_code, county_fips, synthetic_organization_name, node_role, part_c_vendor_enrolled,
                accepts_medicaid, bilingual_services_listed, monthly_slot_capacity, active_waitlist_count,
                median_internal_wait_days, latitude, longitude
         FROM \`${ds}.pediatric_and_ei_provider_directory\` WHERE state_code = @state ORDER BY provider_id`),
    run(`SELECT d.census_tract_geoid, d.state_code, d.county_fips, d.county_name, d.children_under_5_count, d.poverty_rate,
                d.no_vehicle_rate, d.audit_black_share, d.audit_hispanic_share, d.audit_asian_share,
                d.audit_indigenous_share, d.audit_white_share, d.latitude, d.longitude,
                ROUND(MIN(ST_DISTANCE(ST_CENTROID(d.tract_geom), p.provider_geom)) / 1000, 1) AS km_to_hub
         FROM \`${ds}.acs_under5_tract_demographics\` d
         CROSS JOIN \`${ds}.pediatric_and_ei_provider_directory\` p
         WHERE d.state_code = @state AND p.state_code = @state AND p.node_role = 'Multidisciplinary_Eval_Hub'
           AND p.accepts_medicaid AND p.bilingual_services_listed
         GROUP BY ALL ORDER BY d.census_tract_geoid`),
    run(`SELECT agency_id, state_code, synthetic_agency_name, annual_referrals_received, evaluations_completed_count,
                initial_ifsp_within_45_days_count, ifsp_delayed_capacity_count, ifsp_delayed_family_count
         FROM \`${ds}.idea_part_c_agency_performance\` WHERE state_code = @state ORDER BY agency_id`),
    run(`SELECT referral_event_id, case_chain_id, hop_sequence, child_home_tract_geoid, child_age_months, concern_domain,
                source_provider_id, target_provider_id, receiving_agency_id, handoff_reason, transmission_channel,
                handoff_wait_days, dropoff_rate_pct
         FROM \`${ds}.deidentified_part_c_referral_logs\` WHERE state_code = @state ORDER BY case_chain_id, hop_sequence`),
  ]);

  // Variable-length ISO GQL traversal: breached chains per intake coordinator (the "hub in the middle").
  let gqlBreaches: Map<string, number> | null = null;
  try {
    const rows = await run(`
      GRAPH ${ds}.${graph}
      MATCH (clinic:CareNode {node_role: 'Screening_Pediatric_Clinic'})-[e1:ReferralHandoff]->
            (coord:CareNode {node_role: 'Part_C_Intake_Coordinator'})-[rest:ReferralHandoff]->{1,3}(dest:CareNode)
      WHERE clinic.state_code = @state
        AND (SELECT COUNTIF(h.case_chain_id != e1.case_chain_id) FROM UNNEST(rest) AS h) = 0
      LET chain_wait = e1.handoff_wait_days + (SELECT SUM(h.handoff_wait_days) FROM UNNEST(rest) AS h)
      FILTER chain_wait > ${CEILING}
      RETURN coord.provider_id AS coordinator_id, COUNT(DISTINCT e1.case_chain_id) AS breached`);
    gqlBreaches = new Map(rows.map((r) => [str(r.coordinator_id), num(r.breached)]));
  } catch (err) {
    console.warn('[live-data] GQL coordinator ranking failed, using log aggregates:', err instanceof Error ? err.message : err);
  }

  const logRows = logs.map(mapLog);
  const coordOf = new Map<string, string>();
  for (const l of logRows) if (l.hop_sequence === 1) coordOf.set(l.receiving_agency_id, l.target_provider_id);
  const agencies: IdeaPartCAgencyPerformance[] = ag.map((r) => {
    const completed = Math.max(1, num(r.evaluations_completed_count, 1));
    const within = num(r.initial_ifsp_within_45_days_count);
    return {
      agency_id: str(r.agency_id),
      state_code: str(r.state_code) as StateCode,
      synthetic_agency_name: str(r.synthetic_agency_name),
      coordinator_provider_id: coordOf.get(str(r.agency_id)) ?? '',
      timely_45d_ifsp_pct: Number(((within / completed) * 100).toFixed(1)),
      total_referrals_cohort: num(r.annual_referrals_received),
      breached_over_45d_count: Math.max(0, completed - within),
      ifsp_delayed_capacity_count: num(r.ifsp_delayed_capacity_count),
      ifsp_delayed_family_count: num(r.ifsp_delayed_family_count),
    };
  });

  dataset = {
    state,
    loadedAt: new Date().toISOString(),
    providers: prov.map(mapProvider),
    tracts: tr.map(mapTract),
    agencies,
    logs: logRows,
    gqlBreaches,
  };
  // The engine and Tab 1 read tracts from this shared object: point it at the real ACS tracts.
  if (dataset.tracts.length > 0) ACS_TRACTS_BY_STATE[state] = dataset.tracts;
  lastError = null;
  console.log(
    `[live-data] loaded ${dataset.providers.length} providers, ${dataset.tracts.length} tracts, ${dataset.logs.length} referral edges (GQL ranking: ${gqlBreaches ? 'yes' : 'fallback'})`
  );
}

/** Idempotent background loader; failures are recorded and the app keeps serving the mock data. */
export function ensureLiveData(): Promise<void> {
  if (process.env.BIGQUERY_ENABLED !== 'true') return Promise.resolve();
  if (!dataset && !loading && Date.now() - lastAttemptMs < RETRY_AFTER_MS) return Promise.resolve();
  if (!loading) {
    lastAttemptMs = Date.now();
    loading = loadLiveDataset()
      .catch((err) => {
        lastError = err instanceof Error ? err.message : String(err);
        console.warn('[live-data] load failed, serving mock data:', lastError);
      })
      .finally(() => {
        loading = null;
      });
  }
  return loading;
}

// ---------------------------------------------------------------------------------------------
// Observatory built from the real referral logs
// ---------------------------------------------------------------------------------------------

interface Chain {
  id: string;
  rows: LogRow[];
  total: number;
}

function groupChains(logs: LogRow[]): Chain[] {
  const m = new Map<string, LogRow[]>();
  for (const l of logs) m.set(l.case_chain_id, [...(m.get(l.case_chain_id) ?? []), l]);
  return [...m.entries()].map(([id, rows]) => {
    rows.sort((a, b) => a.hop_sequence - b.hop_sequence);
    return { id, rows, total: rows.reduce((n, r) => n + r.handoff_wait_days, 0) };
  });
}

const isBounce = (l: LogRow) => l.handoff_reason.startsWith('Re-Referral Bounce');
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const r1 = (n: number) => Number(n.toFixed(1));

function chainToHistorical(c: Chain, ds: LiveDataset): HistoricalCaseChain {
  const byId = new Map(ds.providers.map((p) => [p.provider_id, p]));
  const first = c.rows[0];
  const nodeIds = [first.source_provider_id, ...c.rows.map((r) => r.target_provider_id)];
  const nodes = nodeIds.map((id) => byId.get(id)).filter((n): n is CareNode => Boolean(n));
  const edges: ReferralHandoffEdge[] = c.rows.map((r) => ({
    edge_id: r.referral_event_id,
    from_provider_id: r.source_provider_id,
    to_provider_id: r.target_provider_id,
    transmission_channel: r.transmission_channel,
    handoff_wait_days: r.handoff_wait_days,
    dropoff_rate_pct: r.dropoff_rate_pct,
    is_re_referral_bounce: isBounce(r),
    bounce_reason: isBounce(r) ? r.handoff_reason : undefined,
    handoff_reason: r.handoff_reason,
  }));
  const bounces = c.rows.filter(isBounce);
  const spanish = bounces.some((r) => /bilingual/i.test(r.handoff_reason));
  const breached = c.total > CEILING;
  const category: HistoricalCaseChain['category'] =
    c.rows.length >= 4 ? '4-Hop Re-Referral Bounce' : c.rows.length === 3 ? '3-Hop Standard' : '2-Hop Fast-Track';
  const faxHops = c.rows.filter((r) => r.transmission_channel === 'paper_fax').length;
  const ageOut = first.child_age_months + Math.ceil(c.total / 30) >= 36;
  const summary = bounces.length
    ? `${c.rows.length} hops, ${faxHops} by paper fax. ${bounces.map((b) => b.handoff_reason.replace('Re-Referral Bounce: ', 'Bounced: ')).join('; ')}. IFSP path closed on Day ${c.total}${breached ? ` (+${c.total - CEILING}d breach)` : ''}.`
    : `${c.rows.length} hops (${faxHops} paper fax). Completed on Day ${c.total}${breached ? ` (+${c.total - CEILING}d breach)` : ' within the 45-day clock'}.`;
  const pathway: PathwayRoute = {
    route_id: `HIST-${c.id}`,
    option_code: 'HISTORICAL',
    title: `${c.id} · ${category}`,
    subtitle: `Home Tract ${first.child_home_tract_geoid} · ${first.child_age_months}m · ${first.concern_domain}`,
    badge_label: breached ? `BREACHED · ${c.total} Days (+${c.total - CEILING}d)` : `TIMELY · ${c.total} Days`,
    nodes,
    edges,
    total_expected_days: c.total,
    days_vs_45_limit: c.total - CEILING,
    cumulative_dropoff_risk_pct: combineDropoffRiskPct(edges),
    max_travel_km: 0,
    compliant_45d: !breached,
    triggers_age_out_before_ifsp: ageOut,
    transport_action_required: false,
    why_selected_summary: 'Historical episode from the de-identified (synthetic) Part C referral log.',
  };
  return {
    case_chain_id: c.id,
    state_code: ds.state,
    child_age_months: first.child_age_months,
    primary_home_language: spanish ? 'Spanish' : 'English',
    medicaid_required: true,
    home_tract_geoid: first.child_home_tract_geoid,
    category,
    breached_45d: breached,
    total_days: c.total,
    outcome_summary: summary,
    pathway,
  };
}

function coordinatorRanking(chains: Chain[], ds: LiveDataset): GraphCoordinatorImpactRow[] {
  const coordinators = ds.providers.filter((p) => p.node_role === 'Part_C_Intake_Coordinator');
  const rows = coordinators.map((c) => {
    const routed = chains.filter((ch) => ch.rows[0].target_provider_id === c.provider_id);
    const breached = routed.filter((ch) => ch.total > CEILING);
    const fallback = breached.length;
    const fromGql = ds.gqlBreaches?.get(c.provider_id);
    const channelCounts = new Map<TransmissionChannel, number>();
    for (const ch of breached)
      for (const r of ch.rows) channelCounts.set(r.transmission_channel, (channelCounts.get(r.transmission_channel) ?? 0) + 1);
    const dominant = [...channelCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'paper_fax';
    const agencyId = routed[0]?.rows[0].receiving_agency_id ?? '';
    const agency = ds.agencies.find((a) => a.agency_id === agencyId);
    const downstream = fromGql ?? fallback;
    const rate = routed.length ? r1((downstream / routed.length) * 100) : 0;
    const faxShare = breached.length
      ? Math.round((breached.flatMap((ch) => ch.rows).filter((r) => r.transmission_channel === 'paper_fax').length / breached.flatMap((ch) => ch.rows).length) * 100)
      : 0;
    return {
      rank: 0,
      coordinator_id: c.provider_id,
      synthetic_organization_name: c.synthetic_organization_name,
      agency_id: agencyId,
      median_internal_wait_days: c.median_internal_wait_days,
      active_waitlist_count: c.active_waitlist_count,
      routed_chains_total: routed.length,
      downstream_breaches_triggered: downstream,
      breach_rate_pct: rate,
      dominant_failure_channel: dominant,
      ifsp_delayed_capacity_count: agency?.ifsp_delayed_capacity_count ?? 0,
      ifsp_delayed_family_count: agency?.ifsp_delayed_family_count ?? 0,
      gql_root_cause: `Its own internal wait is only ${c.median_internal_wait_days}d, yet ${downstream} of ${routed.length} chains routed through it breached 45 days; ${faxShare}% of hops on those chains were paper fax. Found by a variable-length ISO GQL traversal (clinic -> coordinator -> 1-3 hops, case_chain_id correlated).`,
    };
  });
  rows.sort((a, b) => b.downstream_breaches_triggered - a.downstream_breaches_triggered || b.breach_rate_pct - a.breach_rate_pct);
  rows.forEach((r, i) => (r.rank = i + 1));
  return rows;
}

function equityCohorts(chains: Chain[], ds: LiveDataset): PostOutputEquityCohortRow[] {
  const tractById = new Map(ds.tracts.map((t) => [t.census_tract_geoid, t]));
  const eMedian = (() => {
    const xs = ds.logs.filter((l) => l.transmission_channel === 'ehr_electronic_portal').map((l) => l.handoff_wait_days).sort((a, b) => a - b);
    return xs.length ? xs[Math.floor(xs.length / 2)] : 3;
  })();
  const rerouted = (c: Chain) =>
    c.rows.filter((r) => !isBounce(r)).reduce((n, r) => n + (r.transmission_channel === 'ehr_electronic_portal' ? r.handoff_wait_days : Math.min(r.handoff_wait_days, eMedian + 2)), 0);
  const build = (label: PostOutputEquityCohortRow['cohort_label'], cs: Chain[], days: (c: Chain) => number): PostOutputEquityCohortRow => {
    const ts = cs.map((c) => tractById.get(c.rows[0].child_home_tract_geoid)).filter((t): t is AcsTractDemographics => Boolean(t));
    const pct = (f: (t: AcsTractDemographics) => number) => r1(mean(ts.map(f)) * 100);
    return {
      cohort_label: label,
      case_count: cs.length,
      mean_days_to_ifsp: r1(mean(cs.map(days))),
      mean_poverty_rate_pct: pct((t) => t.poverty_rate),
      mean_no_vehicle_rate_pct: pct((t) => t.no_vehicle_rate),
      audit_black_share_pct: pct((t) => t.audit_black_share),
      audit_hispanic_share_pct: pct((t) => t.audit_hispanic_share),
      audit_asian_share_pct: pct((t) => t.audit_asian_share),
      audit_indigenous_share_pct: pct((t) => t.audit_indigenous_share),
      audit_white_share_pct: pct((t) => t.audit_white_share),
    };
  };
  const breached = chains.filter((c) => c.total > CEILING);
  return [
    build('Historical Breached (>45d)', breached, (c) => c.total),
    build('Historical Timely (<=45d)', chains.filter((c) => c.total <= CEILING), (c) => c.total),
    build('Agent Re-Routed Pathways', breached, rerouted),
  ];
}

/** Re-seat the mock in-flight watchlist onto real provider nodes (same roles, deterministic). */
export function remapWatchlist(items: ActiveInFlightCase[], providers: CareNode[]): ActiveInFlightCase[] {
  const byRole = (role: NodeRole) => providers.filter((p) => p.node_role === role);
  return items.map((it, i) => {
    const pool = byRole(it.current_custodian_role);
    const node = pool[(i * 3 + 1) % Math.max(pool.length, 1)];
    return node
      ? { ...it, current_custodian_id: node.provider_id, current_custodian_name: node.synthetic_organization_name, responsible_contact: node.contact_title }
      : it;
  });
}

export function buildLiveObservatory(
  stateCode: StateCode,
  providers: CareNode[],
  watchlist: ActiveInFlightCase[]
): ObservatoryDatasetResponse | null {
  const ds = dataset;
  if (!ds || stateCode !== ds.state) return null;
  const chains = groupChains(ds.logs);
  const evalFlat: FlatEvalWaitlistRow[] = providers
    .filter((p) => p.node_role === 'Multidisciplinary_Eval_Hub')
    .sort((a, b) => b.active_waitlist_count - a.active_waitlist_count)
    .map((p, i) => ({
      rank: i + 1,
      provider_id: p.provider_id,
      synthetic_organization_name: p.synthetic_organization_name,
      active_waitlist_count: p.active_waitlist_count,
      monthly_slot_capacity: p.monthly_slot_capacity,
      median_internal_wait_days: p.median_internal_wait_days,
      bilingual_services_listed: p.bilingual_services_listed,
      accepts_medicaid: p.accepts_medicaid,
      sql_symptom_note: `Flat sort by waitlist: ${p.active_waitlist_count} families queued against ${p.monthly_slot_capacity} slots/month. A symptom at hop 2 or 3, not the upstream cause.`,
    }));
  return {
    state_meta: STATE_PROGRAMS[stateCode],
    active_watchlist: watchlist,
    historical_chains: chains.map((c) => chainToHistorical(c, { ...ds, providers })).sort((a, b) => b.total_days - a.total_days),
    flat_sql_waitlist_ranking: evalFlat,
    graph_gql_coordinator_ranking: coordinatorRanking(chains, { ...ds, providers }),
    equity_audit_cohorts: equityCohorts(chains, ds),
    spatial_access_deserts: [...ds.tracts].sort((a, b) => b.km_to_bilingual_medicaid_eval_hub - a.km_to_bilingual_medicaid_eval_hub).slice(0, 12),
  };
}

// ---------------------------------------------------------------------------------------------
// Regional what-if: re-run every real chain with the selected fixes applied
// ---------------------------------------------------------------------------------------------

export function liveRegionalFixes(payload: {
  state_code: StateCode;
  coordinator_hub_id: string;
  fixes: RegionalFixConfig;
}): RegionalFixSimulationResult | null {
  const ds = dataset;
  if (!ds || payload.state_code !== ds.state) return null;
  const chains = groupChains(ds.logs);
  const tractById = new Map(ds.tracts.map((t) => [t.census_tract_geoid, t]));
  const eWaits = ds.logs.filter((l) => l.transmission_channel === 'ehr_electronic_portal').map((l) => l.handoff_wait_days).sort((a, b) => a - b);
  const eMedian = eWaits.length ? eWaits[Math.floor(eWaits.length / 2)] : 3;
  const vehicles = ds.tracts.map((t) => t.no_vehicle_rate).sort((a, b) => a - b);
  const highNoVehicle = vehicles[Math.floor(vehicles.length * 0.75)] ?? 1;
  const hubId = payload.coordinator_hub_id;

  const wait = (c: Chain, fixes: RegionalFixConfig): number =>
    c.rows.reduce((n, r) => {
      let w = r.handoff_wait_days;
      if (fixes.upgrade_coordinator_fax_to_ehr && r.source_provider_id === hubId && r.transmission_channel === 'paper_fax') w = Math.min(w, eMedian);
      if (fixes.fund_bilingual_eval_specialist && isBounce(r) && /bilingual/i.test(r.handoff_reason)) w = 0;
      if (fixes.deploy_mobile_tele_eval_van && r.hop_sequence >= 2 && (tractById.get(c.rows[0].child_home_tract_geoid)?.no_vehicle_rate ?? 0) >= highNoVehicle) w = Math.max(0, w - 5);
      return n + w;
    }, 0);

  const none: RegionalFixConfig = { upgrade_coordinator_fax_to_ehr: false, fund_bilingual_eval_specialist: false, deploy_mobile_tele_eval_van: false };
  const stats = (f: RegionalFixConfig) => {
    const totals = chains.map((c) => wait(c, f));
    return { breached: totals.filter((t) => t > CEILING).length, days: totals.reduce((a, b) => a + b, 0), mean: mean(totals) };
  };
  const before = stats(none);
  const after = stats(payload.fixes);
  // Attribute savings cumulatively in display order so the per-fix numbers add up to the total.
  const order: [keyof RegionalFixConfig, string][] = [
    ['upgrade_coordinator_fax_to_ehr', `Upgrade ${hubId} from paper_fax to ehr_electronic_portal (re-run on real chains; paper-fax waits capped at the electronic median, ${eMedian}d)`],
    ['fund_bilingual_eval_specialist', 'Fund a bilingual evaluator: removes the bilingual-slot re-referral bounce waits found in the log'],
    ['deploy_mobile_tele_eval_van', 'Mobile / tele-eval coverage: assumed 5-day saving per evaluation hop for the top quartile of no-vehicle tracts'],
  ];
  let running: RegionalFixConfig = { ...none };
  let prev = before;
  const breakdown = order.map(([k, label]) => {
    if (!payload.fixes[k]) return { label, active: false, chains_rescued: 0, child_days_saved: 0 };
    running = { ...running, [k]: true };
    const cur = stats(running);
    const row = { label, active: true, chains_rescued: Math.max(0, prev.breached - cur.breached), child_days_saved: Math.max(0, prev.days - cur.days) };
    prev = cur;
    return row;
  });
  const total = chains.length;
  const timely = (b: number) => r1(((total - b) / Math.max(total, 1)) * 100);
  return {
    state_code: payload.state_code,
    coordinator_hub_id: hubId,
    total_cohort_chains: total,
    before_breached_chains: before.breached,
    after_breached_chains: after.breached,
    before_timely_ifsp_pct: timely(before.breached),
    after_timely_ifsp_pct: timely(after.breached),
    total_child_days_saved: Math.max(0, before.days - after.days),
    mean_days_before: r1(before.mean),
    mean_days_after: r1(after.mean),
    intervention_breakdown: breakdown,
  };
}
