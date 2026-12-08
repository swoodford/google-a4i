export type StateCode = 'MS' | 'AL' | 'GA' | 'TX' | 'CA' | 'NY';

export type NodeRole =
  | 'Screening_Pediatric_Clinic'
  | 'Part_C_Intake_Coordinator'
  | 'Multidisciplinary_Eval_Hub'
  | 'EI_Therapy_Vendor';

export type TransmissionChannel =
  | 'ehr_electronic_portal'
  | 'paper_fax'
  | 'phone_voicemail';

export type ConcernDomain =
  | 'Expressive Speech/Language'
  | 'Social-Communication / Autism Screen'
  | 'Gross/Fine Motor & Speech Delay'
  | 'Global Developmental Delay / NICU Follow-Up'
  | 'Feeding & Adaptive Milestones';

export type HomeLanguage = 'English' | 'Spanish' | 'Vietnamese' | 'Cantonese' | 'Arabic';

export type SidebarTabId =
  | 'intake'
  | 'routing'
  | 'whatif'
  | 'observatory'
  | 'equity';

export interface StateProgramMeta {
  state_code: StateCode;
  state_name: string;
  state_fips: string; // Strictly 2-char string preserving leading zeros ('01', '06', '13', '28', '36', '48')
  program_name: string;
  lead_agency: string;
  official_form_code: string;
  timely_ifsp_pct: number; // OSEP Indicator C7 baseline %
  statutory_limit_days: 45;
  age_out_months: 36;
}

export interface AcsTractDemographics {
  census_tract_geoid: string; // Strictly 11-char string preserving leading zeros
  county_fips: string; // Strictly 5-char string preserving leading zeros
  state_code: StateCode;
  tract_label: string;
  centroid_lat?: number;
  centroid_lng?: number;
  children_under_5_count: number;
  poverty_rate: number; // 0..1
  no_vehicle_rate: number; // 0..1
  limited_english_rate: 0.0; // Planted data trap: always 0.0 in ACS table
  // Strictly excluded from routing — Post-Output Equity Audit (Tab 5) ONLY
  audit_black_share: number;
  audit_hispanic_share: number;
  audit_asian_share: number;
  audit_indigenous_share: number;
  audit_white_share: number;
  km_to_bilingual_medicaid_eval_hub: number;
}

export interface NschScreeningStratum {
  state_code: StateCode;
  geography_level: 'Statewide';
  stratum_category: 'Home Language' | 'Household Income' | 'Insurance Type';
  stratum_label: string;
  developmental_screening_rate_pct: number;
  sample_note: string;
}

export interface IdeaPartCAgencyPerformance {
  agency_id: string; // SYN-PARTC-<STATE>-*
  state_code: StateCode;
  synthetic_agency_name: string;
  coordinator_provider_id: string;
  timely_45d_ifsp_pct: number;
  total_referrals_cohort: number;
  breached_over_45d_count: number;
  ifsp_delayed_capacity_count: number; // System/provider capacity delay (~3x family delay)
  ifsp_delayed_family_count: number;
}

export interface CareNode {
  provider_id: string; // SYN-PROV-<STATE>-*
  state_code: StateCode;
  synthetic_organization_name: string;
  node_role: NodeRole;
  county_fips: string;
  provider_lat?: number;
  provider_lng?: number;
  median_internal_wait_days: number;
  active_waitlist_count: number;
  monthly_slot_capacity: number;
  accepts_medicaid: boolean;
  bilingual_services_listed: boolean;
  supported_languages: HomeLanguage[];
  part_c_vendor_enrolled: boolean;
  tele_eval_capable: boolean;
  contact_title: string;
  // Dynamically computed spatial ST_DISTANCE (km) from active child's home census tract
  distance_km: number;
}

export interface ReferralHandoffEdge {
  edge_id: string;
  from_provider_id: string;
  to_provider_id: string;
  transmission_channel: TransmissionChannel;
  handoff_wait_days: number;
  dropoff_rate_pct: number;
  is_re_referral_bounce: boolean;
  bounce_reason?: string;
  handoff_reason: string;
}

export interface PathwayRoute {
  route_id: string;
  option_code: 'COUNTERFACTUAL' | 'OPTION_A' | 'OPTION_B' | 'OPTION_C' | 'WHAT_IF' | 'HISTORICAL';
  title: string;
  subtitle: string;
  badge_label: string;
  is_recommended?: boolean;
  is_conditional_fast_track?: boolean;
  conditional_eligibility_note?: string;
  nodes: CareNode[];
  edges: ReferralHandoffEdge[];
  total_expected_days: number;
  days_vs_45_limit: number; // negative = compliant buffer, positive = statutory breach
  days_saved_vs_counterfactual?: number;
  cumulative_dropoff_risk_pct: number;
  max_travel_km: number;
  compliant_45d: boolean;
  triggers_age_out_before_ifsp: boolean;
  transport_action_required: boolean;
  transport_recommendation?: string;
  why_selected_summary: string;
}

export interface CaregiverBilingualNote {
  english_title: string;
  english_steps: string[];
  english_reassurance: string;
  spanish_title: string;
  spanish_steps: string[];
  spanish_reassurance: string;
}

export interface CanonicalIntakeCase {
  case_id: string;
  state_code: StateCode;
  coordinator_hub_id: string;
  origin_clinic_id: string;
  child_Display_Label: string;
  child_age_months: number; // 0 - 35
  concern_domain: ConcernDomain;
  child_home_tract_geoid: string; // 11-char string preserving leading zeros
  medicaid_required: boolean;
  primary_home_language: HomeLanguage;
  has_vehicle: boolean;
  inbound_channel: TransmissionChannel;
  written_eval_consent_obtained: boolean;
  qualifying_medical_fast_track: boolean;
  referral_received_date: string; // YYYY-MM-DD
  raw_referral_form_text: string;
}

export interface SampleFormPreset {
  preset_id: string;
  label: string;
  short_tag: string;
  state_code: StateCode;
  coordinator_hub_id: string;
  highlight_callout: string;
  intake_case: CanonicalIntakeCase;
}

export interface MsdhForm1037SubmissionPayload {
  tracking_id?: string;
  child_initials_or_label: string;
  child_dob?: string;
  child_age_months: number;
  ms_county_name: string;
  child_home_tract_geoid: string; // Strictly 11 digits starting with "28"
  origin_clinic_id: string;
  referring_clinician_name: string;
  coordinator_hub_id: string;
  inbound_channel: TransmissionChannel;
  referral_received_date: string;
  concern_domain: ConcernDomain;
  screening_tool_and_notes: string;
  qualifying_medical_fast_track: boolean;
  primary_home_language: HomeLanguage;
  interpreter_required: boolean;
  medicaid_required: boolean;
  ms_medicaid_id_verified: boolean;
  has_vehicle: boolean;
  written_eval_consent_obtained: boolean;
}

export interface MsdhForm1037SubmissionReceipt {
  receipt_id: string;
  submitted_at_iso: string;
  statutory_clock_started_date: string;
  statutory_ifsp_due_date: string;
  official_form_code: 'MSDH Form 1037';
  intake_case: CanonicalIntakeCase;
}

export interface PipelineStageTrace {
  stage_number: 1 | 2 | 3 | 4;
  stage_title: string;
  engine_target: 'BigQuery SQL' | 'Spatial ST_DISTANCE' | 'ISO GQL ReferralGraph' | 'ADK Statutory Guardrail';
  summary_detail: string;
  parameterized_query: string;
}

export interface PipelineExecutionMetadata {
  execution_id: string;
  candidate_combinations_evaluated: number;
  pruned_capability_mismatch_count: number;
  pruned_over_45d_count: number;
  compliant_paths_returned: number;
  consent_hold_days_applied: number;
  domain_specialist_days_applied: number;
  stages: PipelineStageTrace[];
}

/** Cross-check written by the deployed ADK agent (Gemini + live ReferralGraph tools). */
export interface AgentInsight {
  status: 'loading' | 'ready' | 'unavailable';
  source: 'adk';
  hub_warning?: string;
  route_summary?: string;
  tool_calls?: AgentToolCallBadge[];
}

export interface RoutingRecommendationResponse {
  agent_insight?: AgentInsight;
  case_id: string;
  state_code: StateCode;
  statutory_due_date: string;
  days_until_36m_age_out: number;
  age_out_cliff_level: 'CRITICAL' | 'WARNING' | 'SAFE';
  tract_context: AcsTractDemographics;
  nsch_language_stratum: NschScreeningStratum;
  nsch_english_reference: NschScreeningStratum;
  counterfactual_status_quo: PathwayRoute;
  recommended_paths: PathwayRoute[];
  regional_bounce_hub_warning: string;
  caregiver_bilingual_note: CaregiverBilingualNote;
  pipeline_execution?: PipelineExecutionMetadata;
  rigor_locks: {
    audit_columns_excluded: true;
    acs_lep_zero_trap_bypassed: true;
    nsch_statewide_filtered_no_fanout: true;
    leading_zero_geoid_verified: boolean;
  };
}

export interface ManualWhatIfRequest {
  intake_case: CanonicalIntakeCase;
  eval_hub_id: string;
  therapy_vendor_id: string;
  hop1_channel: TransmissionChannel;
  hop2_channel: TransmissionChannel;
  transport_accommodation: 'NONE' | 'MEDICAID_NEMT_OR_MOBILE';
}

export interface ManualWhatIfResponse {
  baseline_recommended: PathwayRoute;
  manual_pathway: PathwayRoute;
  days_delta_vs_recommended: number;
  dropoff_delta_pct: number;
  predicted_bounce_triggered: boolean;
  predicted_bounce_explanation?: string;
}

export interface RegionalFixConfig {
  upgrade_coordinator_fax_to_ehr: boolean;
  fund_bilingual_eval_specialist: boolean;
  deploy_mobile_tele_eval_van: boolean;
}

export interface RegionalFixSimulationResult {
  state_code: StateCode;
  coordinator_hub_id: string;
  total_cohort_chains: number;
  before_breached_chains: number;
  after_breached_chains: number;
  before_timely_ifsp_pct: number;
  after_timely_ifsp_pct: number;
  total_child_days_saved: number;
  mean_days_before: number;
  mean_days_after: number;
  intervention_breakdown: {
    label: string;
    active: boolean;
    chains_rescued: number;
    child_days_saved: number;
  }[];
}

export interface ActiveInFlightCase {
  case_id: string;
  state_code: StateCode;
  child_age_months: number;
  primary_home_language: HomeLanguage;
  medicaid_required: boolean;
  concern_domain: ConcernDomain;
  current_custodian_id: string;
  current_custodian_name: string;
  current_custodian_role: NodeRole;
  current_hop: 1 | 2 | 3;
  total_hops_planned: 2 | 3;
  days_elapsed: number;
  days_remaining_to_45: number;
  projected_completion_day: number;
  latest_case_update: string;
  responsible_contact: string;
  recommended_next_step: 'Request Eval Consent' | 'Escalate Stalled Fax' | 'Confirm Therapy Slot' | 'Schedule NEMT Transport';
  is_newly_approved?: boolean;
}

export interface HistoricalCaseChain {
  case_chain_id: string; // CHAIN-<STATE>-*
  state_code: StateCode;
  child_age_months: number;
  primary_home_language: HomeLanguage;
  medicaid_required: boolean;
  home_tract_geoid: string;
  category: '4-Hop Re-Referral Bounce' | '3-Hop Standard' | '2-Hop Fast-Track';
  breached_45d: boolean;
  total_days: number;
  outcome_summary: string;
  pathway: PathwayRoute;
}

export interface FlatEvalWaitlistRow {
  rank: number;
  provider_id: string;
  synthetic_organization_name: string;
  active_waitlist_count: number;
  monthly_slot_capacity: number;
  median_internal_wait_days: number;
  bilingual_services_listed: boolean;
  accepts_medicaid: boolean;
  sql_symptom_note: string;
}

export interface GraphCoordinatorImpactRow {
  rank: number;
  coordinator_id: string;
  synthetic_organization_name: string;
  agency_id: string;
  median_internal_wait_days: number;
  active_waitlist_count: number;
  routed_chains_total: number;
  downstream_breaches_triggered: number;
  breach_rate_pct: number;
  dominant_failure_channel: TransmissionChannel;
  ifsp_delayed_capacity_count: number;
  ifsp_delayed_family_count: number;
  gql_root_cause: string;
}

export interface PostOutputEquityCohortRow {
  cohort_label: 'Historical Breached (>45d)' | 'Historical Timely (<=45d)' | 'Agent Re-Routed Pathways';
  case_count: number;
  mean_days_to_ifsp: number;
  mean_poverty_rate_pct: number;
  mean_no_vehicle_rate_pct: number;
  audit_black_share_pct: number;
  audit_hispanic_share_pct: number;
  audit_asian_share_pct: number;
  audit_indigenous_share_pct: number;
  audit_white_share_pct: number;
}

export interface ObservatoryDatasetResponse {
  state_meta: StateProgramMeta;
  active_watchlist: ActiveInFlightCase[];
  historical_chains: HistoricalCaseChain[];
  flat_sql_waitlist_ranking: FlatEvalWaitlistRow[];
  graph_gql_coordinator_ranking: GraphCoordinatorImpactRow[];
  equity_audit_cohorts: PostOutputEquityCohortRow[];
  spatial_access_deserts: AcsTractDemographics[];
}

export interface AgentToolCallBadge {
  tool_name: 'ISO GQL ReferralGraph -{2,4}->' | 'BigQuery MCP Server' | 'Spatial ST_DISTANCE';
  summary: string;
  gql_or_sql_preview: string;
}

export interface ChatClarifyRequest {
  message: string;
  active_state: StateCode;
  active_coordinator_id: string;
  active_case: CanonicalIntakeCase;
  routing_summary?: RoutingRecommendationResponse;
  what_if_summary?: ManualWhatIfResponse;
  inspected_historical_chain_id?: string;
}

export interface ChatClarifyResponse {
  reply_markdown: string;
  tool_calls_executed: AgentToolCallBadge[];
  /** 'adk' = answered by the deployed ADK agent (Gemini + ReferralGraph tools); 'engine' = built-in fallback */
  source?: 'adk' | 'engine';
}

export interface ChatMessage {
  id: string;
  source?: 'adk' | 'engine';
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  tool_calls?: AgentToolCallBadge[];
}

export interface BackendConnectionConfig {
  useMockBackend: boolean;
  adkApiBaseUrl: string;
}

export interface ProviderCapacityMutationRequest {
  action: 'UPDATE_NODE' | 'SURGE_DELTA_15' | 'RESET_BASELINE';
  provider_id?: string;
  active_waitlist_count?: number;
  monthly_slot_capacity?: number;
  bilingual_services_listed?: boolean;
  accepts_medicaid?: boolean;
}

export interface ApprovePathwayDispatchResponse {
  dispatched_case_id: string;
  reserved_eval_provider_id?: string;
  reserved_vendor_provider_id: string;
  watchlist_entry: ActiveInFlightCase;
  live_providers: CareNode[];
  observatory: ObservatoryDatasetResponse;
  routing: RoutingRecommendationResponse;
}

