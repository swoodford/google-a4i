import {
  buildDefaultIntakeForState,
  getInitialWatchlistForState,
  getProvidersForState,
} from '../src/data/mockMultiStateData.ts';
import {
  buildObservatoryDataset,
  computeDynamicNodeWaitDays,
  computeRoutingRecommendations,
  computeStatutoryClock,
  evaluateManualWhatIf,
  evaluateRegionalFixes,
  generateClarificationReply,
  validateLeadingZeroStringIds,
} from '../src/utils/graphEngine.ts';
import {
  buildLiveObservatory,
  getLiveDataset,
  getLiveStatus,
  liveRegionalFixes,
  remapWatchlist,
} from './liveData.ts';
import type {
  ActiveInFlightCase,
  ApprovePathwayDispatchResponse,
  CanonicalIntakeCase,
  CareNode,
  ChatClarifyRequest,
  ChatClarifyResponse,
  ManualWhatIfRequest,
  ManualWhatIfResponse,
  MsdhForm1037SubmissionPayload,
  MsdhForm1037SubmissionReceipt,
  ObservatoryDatasetResponse,
  PathwayRoute,
  ProviderCapacityMutationRequest,
  RegionalFixConfig,
  RegionalFixSimulationResult,
  RoutingRecommendationResponse,
  StateCode,
} from '../src/types/domain.ts';

export interface PipelineRuntimeConfig {
  googleCloudProject: string;
  bigqueryDataset: string;
  bigqueryLocation: string;
  bigqueryGraphName: string;
  focusState: 'MS';
  bigqueryEnabled: boolean;
  adkAgentPipelineUrl: string;
  adkAgentApiKey: string;
}

export function getPipelineRuntimeConfig(): PipelineRuntimeConfig {
  return {
    googleCloudProject: (process.env.GOOGLE_CLOUD_PROJECT || '').trim(),
    bigqueryDataset: (process.env.A4I_DATASET || 'a4i_early_intervention').trim(),
    bigqueryLocation: (process.env.BIGQUERY_LOCATION || 'US').trim(),
    bigqueryGraphName: (process.env.BIGQUERY_GRAPH_NAME || 'ReferralGraph').trim(),
    focusState: 'MS',
    bigqueryEnabled: process.env.BIGQUERY_ENABLED === 'true',
    adkAgentPipelineUrl: (process.env.ADK_AGENT_PIPELINE_URL || '')
      .trim()
      .replace(/\/+$/, ''),
    adkAgentApiKey: (process.env.ADK_AGENT_API_KEY || '').trim(),
  };
}

// Stateful in-memory operational store for Mississippi First Steps (mirrors BigQuery & operational tables)
let liveMsProviders: CareNode[] = getProvidersForState('MS').map((p) => ({
  ...p,
  supported_languages: [...p.supported_languages],
}));

let liveMsWatchlist: ActiveInFlightCase[] = getInitialWatchlistForState('MS').map(
  (item) => ({ ...item })
);

let baselineProviders: CareNode[] | null = null;

function observatoryFor(
  stateCode: StateCode,
  providers: CareNode[],
  watchlist: ActiveInFlightCase[]
): ObservatoryDatasetResponse {
  return (
    buildLiveObservatory(stateCode, providers, watchlist) ??
    buildObservatoryDataset(stateCode, providers, watchlist)
  );
}

/** Swap the in-memory MS store over to the real BigQuery providers once they are loaded. */
export function installLiveBaseline(): boolean {
  const ds = getLiveDataset();
  if (!ds || ds.state !== 'MS' || ds.providers.length === 0) return false;
  baselineProviders = ds.providers.map((p) => ({ ...p, supported_languages: [...p.supported_languages] }));
  liveMsProviders = baselineProviders.map((p) => ({ ...p, supported_languages: [...p.supported_languages] }));
  liveMsWatchlist = remapWatchlist(getInitialWatchlistForState('MS'), liveMsProviders);
  return true;
}

let submittedReceiptsRegistry: MsdhForm1037SubmissionReceipt[] = [];
let submissionSequence = 104;

export function formatServerMsdhForm1037Packet(
  payload: MsdhForm1037SubmissionPayload,
  caseId: string
): string {
  const clinic = liveMsProviders.find(
    (p) => p.provider_id === payload.origin_clinic_id
  );
  const hub = liveMsProviders.find(
    (p) => p.provider_id === payload.coordinator_hub_id
  );

  return `MISSISSIPPI STATE DEPARTMENT OF HEALTH — FIRST STEPS EARLY INTERVENTION
OFFICIAL PEDIATRIC REFERRAL FORM (MSDH FORM 1037 — SUBMITTED PACKET)
--------------------------------------------------------------------------------
SECTION I — REFERRAL SOURCE & MSDH DISTRICT ROUTING
Form Tracking ID : ${caseId} | Received: ${payload.referral_received_date}
Referring Clinic : ${payload.origin_clinic_id} (${clinic?.synthetic_organization_name ?? 'MS Screening Clinic'})
Clinician / Role : ${payload.referring_clinician_name}
Receiving EI Hub : ${payload.coordinator_hub_id} (${hub?.synthetic_organization_name ?? 'MSDH District Hub'})
Submission Mode  : ${payload.inbound_channel}

SECTION II — CHILD & MISSISSIPPI CENSUS TRACT IDENTIFICATION
Child Case Label : ${payload.child_initials_or_label}${payload.child_dob ? ` | DOB: ${payload.child_dob}` : ''}
Child Age        : ${payload.child_age_months} Months (36-Month IDEA Part C Eligibility Ceiling)
MS County        : ${payload.ms_county_name}
MS Census Tract  : ${payload.child_home_tract_geoid} (FIPS "28" 11-Char String GEOID)

SECTION III — DEVELOPMENTAL SCREENING & PART C ELIGIBILITY BASIS
Primary Domain   : ${payload.concern_domain}
Screening Notes  : ${payload.screening_tool_and_notes}
Auto-Eligibility : ${
    payload.qualifying_medical_fast_track
      ? 'QUALIFYING ESTABLISHED MEDICAL / NICU DIAGNOSIS ATTACHED (2-Hop Option C Eligible)'
      : 'Standard Multidisciplinary Evaluation Required at Hop 2'
  }

SECTION IV — HOUSEHOLD LANGUAGE, MS MEDICAID, TRANSPORT & HOP-2 CONSENT
Home Language    : ${payload.primary_home_language} (${
    payload.interpreter_required || payload.primary_home_language !== 'English'
      ? 'Bilingual Eval Team & Interpreter Required'
      : 'English Team'
  })
Coverage / Payer : ${
    payload.medicaid_required
      ? `Mississippi Medicaid (${payload.ms_medicaid_id_verified ? 'Eligibility Pre-Cleared' : 'Pending Verification'})`
      : 'Commercial / Private Coverage'
  }
Household Vehicle: ${
    payload.has_vehicle
      ? 'Weekday Vehicle Available'
      : 'NO Weekday Vehicle (Attach MS Medicaid NEMT or Mobile/Tele-Eval if >25 km)'
  }
45-Day Clock     : STARTED ${payload.referral_received_date} (34 CFR § 303.310 — No consent required to open referral)
Eval Consent     : ${
    payload.written_eval_consent_obtained
      ? 'WRITTEN PARENTAL CONSENT SIGNED & ATTACHED FOR HOP 2 EVALUATION'
      : 'PENDING written caregiver signature prior to Hop 2 Multidisciplinary Evaluation'
  }`;
}

export async function tryForwardToUpstreamAdk<T>(
  path: string,
  method: 'GET' | 'POST',
  body?: unknown
): Promise<T | null> {
  const { adkAgentPipelineUrl, adkAgentApiKey } = getPipelineRuntimeConfig();
  if (!adkAgentPipelineUrl) {
    return null;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (adkAgentApiKey) {
    headers.Authorization = `Bearer ${adkAgentApiKey}`;
    headers['X-API-Key'] = adkAgentApiKey;
  }

  try {
    const res = await fetch(`${adkAgentPipelineUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function getHealthSnapshot() {
  const cfg = getPipelineRuntimeConfig();
  return {
    status: 'ok',
    service: 'first-milestones-ms-partc-pipeline',
    focus_state: cfg.focusState,
    state_fips: '28',
    bigquery_dataset: cfg.bigqueryDataset,
    bigquery_location: cfg.bigqueryLocation,
    bigquery_graph_name: cfg.bigqueryGraphName,
    bigquery_enabled: cfg.bigqueryEnabled,
    adk_pipeline_configured: Boolean(cfg.adkAgentPipelineUrl),
    provider_count: liveMsProviders.length,
    active_watchlist_count: liveMsWatchlist.length,
    submitted_forms_count: submittedReceiptsRegistry.length,
    live_data: getLiveStatus(),
  };
}

export function getLiveProvidersForState(stateCode: StateCode): CareNode[] {
  if (stateCode !== 'MS') {
    return getProvidersForState(stateCode);
  }
  return liveMsProviders.map((p) => ({
    ...p,
    median_internal_wait_days: computeDynamicNodeWaitDays(p),
    supported_languages: [...p.supported_languages],
  }));
}

export function mutateMsProviderCapacity(
  req: ProviderCapacityMutationRequest
): {
  providers: CareNode[];
  observatory: ObservatoryDatasetResponse;
} {
  if (req.action === 'RESET_BASELINE') {
    liveMsProviders = (baselineProviders ?? getProvidersForState('MS')).map((p) => ({
      ...p,
      supported_languages: [...p.supported_languages],
    }));
  } else if (req.action === 'SURGE_DELTA_15') {
    // Simulate a +15 referral surge across three evaluation hubs (live: the three busiest real hubs)
    const deltaHubIds = new Set(
      baselineProviders
        ? liveMsProviders
            .filter((p) => p.node_role === 'Multidisciplinary_Eval_Hub')
            .sort((a, b) => b.active_waitlist_count - a.active_waitlist_count)
            .slice(0, 3)
            .map((p) => p.provider_id)
        : ['SYN-PROV-MS-101', 'SYN-PROV-MS-102', 'SYN-PROV-MS-103']
    );
    liveMsProviders = liveMsProviders.map((p) =>
      deltaHubIds.has(p.provider_id)
        ? { ...p, active_waitlist_count: p.active_waitlist_count + 15 }
        : p
    );
  } else if (req.action === 'UPDATE_NODE' && req.provider_id) {
    liveMsProviders = liveMsProviders.map((p) => {
      if (p.provider_id !== req.provider_id) return p;
      const nextBilingual =
        req.bilingual_services_listed !== undefined
          ? req.bilingual_services_listed
          : p.bilingual_services_listed;
      const nextLanguages = nextBilingual
        ? p.supported_languages.includes('Spanish')
          ? p.supported_languages
          : ([...p.supported_languages, 'Spanish'] as CareNode['supported_languages'])
        : (['English'] as CareNode['supported_languages']);

      return {
        ...p,
        active_waitlist_count:
          req.active_waitlist_count !== undefined
            ? Math.max(0, Math.round(req.active_waitlist_count))
            : p.active_waitlist_count,
        monthly_slot_capacity:
          req.monthly_slot_capacity !== undefined
            ? Math.max(4, Math.round(req.monthly_slot_capacity))
            : p.monthly_slot_capacity,
        bilingual_services_listed: nextBilingual,
        supported_languages: nextLanguages,
        accepts_medicaid:
          req.accepts_medicaid !== undefined
            ? req.accepts_medicaid
            : p.accepts_medicaid,
      };
    });
  }

  const providers = getLiveProvidersForState('MS');
  const observatory = observatoryFor('MS', providers, liveMsWatchlist);
  return { providers, observatory };
}

export function processForm1037Submission(
  payload: MsdhForm1037SubmissionPayload
): MsdhForm1037SubmissionReceipt {
  if (!payload.child_initials_or_label || !payload.child_initials_or_label.trim()) {
    throw new Error('Child Initials / Case Identifier is required on MSDH Form 1037.');
  }
  if (
    !Number.isInteger(payload.child_age_months) ||
    payload.child_age_months < 0 ||
    payload.child_age_months > 35
  ) {
    throw new Error('Child Age must be an integer between 0 and 35 months.');
  }
  const geoCheck = validateLeadingZeroStringIds('MS', payload.child_home_tract_geoid || '');
  if (!geoCheck.valid) {
    throw new Error(
      'Mississippi Census Tract GEOID must be an exact 11-digit string starting with FIPS "28".'
    );
  }
  if (!payload.referring_clinician_name || !payload.referring_clinician_name.trim()) {
    throw new Error('Referring Clinician Name & Role is required.');
  }
  if (!payload.screening_tool_and_notes || !payload.screening_tool_and_notes.trim()) {
    throw new Error('Developmental Screening Tool & Clinical Observations are required.');
  }

  submissionSequence += 1;
  const trimmedTracking = payload.tracking_id?.trim();
  const existingPresetIds = new Set([
    'MS1037-2026-001',
    'MS1037-2026-002',
    'MS1037-2026-003',
  ]);
  const caseId =
    trimmedTracking && !existingPresetIds.has(trimmedTracking)
      ? trimmedTracking
      : trimmedTracking && submittedReceiptsRegistry.every((r) => r.intake_case.case_id !== trimmedTracking)
      ? trimmedTracking
      : `MS1037-2026-${String(submissionSequence).padStart(3, '0')}`;

  const formattedPacket = formatServerMsdhForm1037Packet(payload, caseId);
  const clock = computeStatutoryClock(
    payload.referral_received_date,
    payload.child_age_months
  );

  const intakeCase: CanonicalIntakeCase = {
    case_id: caseId,
    state_code: 'MS',
    coordinator_hub_id: payload.coordinator_hub_id,
    origin_clinic_id: payload.origin_clinic_id,
    child_Display_Label: `${caseId} (${payload.child_initials_or_label.trim()}, ${payload.child_age_months}m — ${payload.ms_county_name})`,
    child_age_months: payload.child_age_months,
    concern_domain: payload.concern_domain,
    child_home_tract_geoid: geoCheck.normalizedGeoid,
    medicaid_required: payload.medicaid_required,
    primary_home_language: payload.primary_home_language,
    has_vehicle: payload.has_vehicle,
    inbound_channel: payload.inbound_channel,
    written_eval_consent_obtained: payload.written_eval_consent_obtained,
    qualifying_medical_fast_track: payload.qualifying_medical_fast_track,
    referral_received_date: payload.referral_received_date,
    raw_referral_form_text: formattedPacket,
  };

  // Compute dynamic routing right away so projected completion day on watchlist is real
  const dynamicRouting = computeRoutingRecommendations(
    intakeCase,
    getLiveProvidersForState('MS')
  );
  const primaryRoute =
    dynamicRouting.recommended_paths.find((p) => p.is_recommended) ??
    dynamicRouting.recommended_paths[0];

  const coordNode =
    liveMsProviders.find((p) => p.provider_id === intakeCase.coordinator_hub_id) ??
    liveMsProviders.find((p) => p.node_role === 'Part_C_Intake_Coordinator')!;

  const receipt: MsdhForm1037SubmissionReceipt = {
    receipt_id: `RCPT-${caseId}`,
    submitted_at_iso: new Date().toISOString(),
    statutory_clock_started_date: payload.referral_received_date,
    statutory_ifsp_due_date: clock.statutoryDueDate,
    official_form_code: 'MSDH Form 1037',
    intake_case: intakeCase,
  };

  submittedReceiptsRegistry = [
    receipt,
    ...submittedReceiptsRegistry.filter(
      (r) => r.intake_case.case_id !== intakeCase.case_id
    ),
  ];

  const watchlistEntry: ActiveInFlightCase = {
    case_id: intakeCase.case_id,
    state_code: 'MS',
    child_age_months: intakeCase.child_age_months,
    primary_home_language: intakeCase.primary_home_language,
    medicaid_required: intakeCase.medicaid_required,
    concern_domain: intakeCase.concern_domain,
    current_custodian_id: coordNode.provider_id,
    current_custodian_name: coordNode.synthetic_organization_name,
    current_custodian_role: 'Part_C_Intake_Coordinator',
    current_hop: 1,
    total_hops_planned: intakeCase.qualifying_medical_fast_track ? 2 : 3,
    days_elapsed: 0,
    days_remaining_to_45: 45,
    projected_completion_day: primaryRoute.total_expected_days,
    latest_case_update: `MSDH Form 1037 submitted (${receipt.receipt_id}); 45d clock started (${primaryRoute.total_expected_days}d est. via ${primaryRoute.option_code}).`,
    responsible_contact: coordNode.contact_title,
    recommended_next_step: intakeCase.written_eval_consent_obtained
      ? primaryRoute.transport_action_required
        ? 'Schedule NEMT Transport'
        : 'Confirm Therapy Slot'
      : 'Request Eval Consent',
    is_newly_approved: true,
  };

  liveMsWatchlist = [
    watchlistEntry,
    ...liveMsWatchlist.filter((w) => w.case_id !== watchlistEntry.case_id),
  ];

  return receipt;
}

export function parseRawMsIntakeText(payload: {
  raw_text: string;
  state_code: StateCode;
  coordinator_hub_id: string;
}): CanonicalIntakeCase {
  const fallback = buildDefaultIntakeForState('MS').intake_case;
  const text = payload.raw_text || '';
  const ageMatch = text.match(/(\d{1,2})\s*MONTHS?/i);
  const geoidMatch = text.match(/\b(28\d{9})\b/);
  const isSpanish = /español|spanish/i.test(text);
  const isVietnamese = /vietnamese/i.test(text);
  const isEhr = /EHR|ELECTRONIC[_\s]PORTAL/i.test(text);
  const hasConsent = /WRITTEN.*CONSENT\s*(SIGNED|VERIFIED|ATTACHED)/i.test(text);
  const isNicu = /NICU|PREMATURITY|FAST-TRACK|ESTABLISHED MEDICAL/i.test(text);
  const isCommercial = /Commercial\s*\/\s*Private/i.test(text);

  return {
    ...fallback,
    state_code: 'MS',
    coordinator_hub_id: payload.coordinator_hub_id || fallback.coordinator_hub_id,
    child_age_months: ageMatch
      ? Math.min(35, Math.max(0, Number(ageMatch[1])))
      : fallback.child_age_months,
    child_home_tract_geoid: geoidMatch
      ? geoidMatch[1]
      : fallback.child_home_tract_geoid,
    primary_home_language: isVietnamese
      ? 'Vietnamese'
      : isSpanish
      ? 'Spanish'
      : 'English',
    medicaid_required: !isCommercial,
    inbound_channel: isEhr ? 'ehr_electronic_portal' : 'paper_fax',
    written_eval_consent_obtained: hasConsent,
    qualifying_medical_fast_track: isNicu,
    raw_referral_form_text: text,
  };
}

export function computeLiveRouting(
  intakeCase: CanonicalIntakeCase
): RoutingRecommendationResponse {
  return computeRoutingRecommendations(
    intakeCase,
    getLiveProvidersForState(intakeCase.state_code)
  );
}

export function approveAndDispatchPathwayOnStore(
  intakeCase: CanonicalIntakeCase,
  pathway: PathwayRoute
): ApprovePathwayDispatchResponse {
  const evalNode = pathway.nodes.find(
    (n) => n.node_role === 'Multidisciplinary_Eval_Hub'
  );
  const vendorNode =
    pathway.nodes.find((n) => n.node_role === 'EI_Therapy_Vendor') ??
    pathway.nodes[pathway.nodes.length - 1];

  // Reserve +1 live slot on the selected Multidisciplinary Eval Hub & EI Therapy Vendor
  liveMsProviders = liveMsProviders.map((p) => {
    if (
      (evalNode && p.provider_id === evalNode.provider_id) ||
      p.provider_id === vendorNode.provider_id
    ) {
      return {
        ...p,
        active_waitlist_count: p.active_waitlist_count + 1,
      };
    }
    return p;
  });

  const custodianNode = evalNode ?? vendorNode;
  const watchlistEntry: ActiveInFlightCase = {
    case_id: intakeCase.case_id,
    state_code: 'MS',
    child_age_months: intakeCase.child_age_months,
    primary_home_language: intakeCase.primary_home_language,
    medicaid_required: intakeCase.medicaid_required,
    concern_domain: intakeCase.concern_domain,
    current_custodian_id: custodianNode.provider_id,
    current_custodian_name: custodianNode.synthetic_organization_name,
    current_custodian_role: custodianNode.node_role,
    current_hop: 2,
    total_hops_planned: evalNode ? 3 : 2,
    days_elapsed: 1,
    days_remaining_to_45: 44,
    projected_completion_day: pathway.total_expected_days,
    latest_case_update: `Dispatched ${pathway.title} (${pathway.total_expected_days}d est.); slot reserved at ${custodianNode.provider_id}.`,
    responsible_contact: custodianNode.contact_title,
    recommended_next_step: intakeCase.written_eval_consent_obtained
      ? pathway.transport_action_required
        ? 'Schedule NEMT Transport'
        : 'Confirm Therapy Slot'
      : 'Request Eval Consent',
    is_newly_approved: true,
  };

  liveMsWatchlist = [
    watchlistEntry,
    ...liveMsWatchlist.filter((w) => w.case_id !== watchlistEntry.case_id),
  ];

  const updatedProviders = getLiveProvidersForState('MS');
  const observatory = observatoryFor('MS', updatedProviders, liveMsWatchlist);
  const routing = computeRoutingRecommendations(intakeCase, updatedProviders);

  return {
    dispatched_case_id: intakeCase.case_id,
    reserved_eval_provider_id: evalNode?.provider_id,
    reserved_vendor_provider_id: vendorNode.provider_id,
    watchlist_entry: watchlistEntry,
    live_providers: updatedProviders,
    observatory,
    routing,
  };
}

export function computeLiveManualWhatIf(
  req: ManualWhatIfRequest
): ManualWhatIfResponse {
  return evaluateManualWhatIf(
    req,
    getLiveProvidersForState(req.intake_case.state_code)
  );
}

export function computeLiveRegionalFixes(payload: {
  state_code: StateCode;
  coordinator_hub_id: string;
  fixes: RegionalFixConfig;
}): RegionalFixSimulationResult {
  return (
    liveRegionalFixes(payload) ??
    evaluateRegionalFixes(payload.state_code, payload.coordinator_hub_id, payload.fixes)
  );
}

export function getObservatorySnapshot(
  stateCode: StateCode
): ObservatoryDatasetResponse {
  if (stateCode === 'MS') {
    return observatoryFor('MS', getLiveProvidersForState('MS'), liveMsWatchlist);
  }
  return buildObservatoryDataset(stateCode);
}

export function computeLiveClarificationChat(
  req: ChatClarifyRequest
): ChatClarifyResponse {
  return generateClarificationReply(
    req,
    getLiveProvidersForState(req.active_state)
  );
}
