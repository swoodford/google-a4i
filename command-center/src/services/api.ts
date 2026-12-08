import type {
  ApprovePathwayDispatchResponse,
  AgentInsight,
  CanonicalIntakeCase,
  CaregiverBilingualNote,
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
} from '../types/domain';
import {
  buildObservatoryDataset,
  computeRoutingRecommendations,
  computeStatutoryClock,
  evaluateManualWhatIf,
  evaluateRegionalFixes,
  generateClarificationReply,
} from '../utils/graphEngine';
import {
  ACS_TRACTS_BY_STATE,
  buildDefaultIntakeForState,
  getProvidersForState,
} from '../data/mockMultiStateData';

export type DataSource = 'bigquery' | 'mock';
let dataSource: DataSource = 'mock';
export function getDataSource(): DataSource {
  return dataSource;
}

/** Fetch the live BigQuery tracts before first render; falls back to the built-in demo data. */
export async function bootstrapLiveDataset(): Promise<DataSource> {
  try {
    const res = await Promise.race([
      apiRequest<{ source: DataSource; tracts: typeof ACS_TRACTS_BY_STATE.MS }>('/api/dataset/MS'),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 12000)),
    ]);
    if (res.source === 'bigquery' && res.tracts.length > 0) {
      ACS_TRACTS_BY_STATE.MS = res.tracts;
      dataSource = 'bigquery';
    }
  } catch {
    /* keep demo data */
  }
  return dataSource;
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!response.ok) {
    const errBody = await response.json().catch(() => null);
    const message =
      errBody && typeof errBody.error === 'string'
        ? errBody.error
        : `HTTP ${response.status} (${response.statusText})`;
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export function formatOfficialMsdhForm1037Packet(
  payload: MsdhForm1037SubmissionPayload,
  caseId: string,
  providersOverride?: CareNode[]
): string {
  const providers = providersOverride ?? getProvidersForState('MS');
  const clinic = providers.find((p) => p.provider_id === payload.origin_clinic_id);
  const hub = providers.find((p) => p.provider_id === payload.coordinator_hub_id);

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

export async function fetchLiveProviders(
  stateCode: StateCode = 'MS'
): Promise<CareNode[]> {
  try {
    const res = await apiRequest<{ state_code: StateCode; providers: CareNode[] }>(
      `/api/providers/${encodeURIComponent(stateCode)}`
    );
    return res.providers;
  } catch {
    return getProvidersForState(stateCode);
  }
}

export async function mutateProviderCapacity(
  mutation: ProviderCapacityMutationRequest
): Promise<{
  providers: CareNode[];
  observatory: ObservatoryDatasetResponse;
}> {
  return apiRequest<{
    providers: CareNode[];
    observatory: ObservatoryDatasetResponse;
  }>('/api/providers/mutate-capacity', {
    method: 'POST',
    body: JSON.stringify(mutation),
  });
}

export async function submitMsdhForm1037(
  payload: MsdhForm1037SubmissionPayload
): Promise<MsdhForm1037SubmissionReceipt> {
  try {
    return await apiRequest<MsdhForm1037SubmissionReceipt>(
      '/api/intake/submit-msdh-1037',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  } catch (err) {
    // Re-throw validation errors (HTTP 400), only fall back if offline in isolated test context
    if (err instanceof Error && !err.message.includes('Failed to fetch')) {
      throw err;
    }
    const caseId =
      payload.tracking_id && payload.tracking_id.trim().length > 0
        ? payload.tracking_id.trim()
        : `MS1037-2026-${String(
            100 +
              ((payload.child_age_months * 17 +
                payload.child_initials_or_label.length * 13) %
                899)
          ).padStart(3, '0')}`;
    const formattedPacket = formatOfficialMsdhForm1037Packet(payload, caseId);
    const clock = computeStatutoryClock(
      payload.referral_received_date,
      payload.child_age_months
    );
    const intakeCase: CanonicalIntakeCase = {
      case_id: caseId,
      state_code: 'MS',
      coordinator_hub_id: payload.coordinator_hub_id,
      origin_clinic_id: payload.origin_clinic_id,
      child_Display_Label: `${caseId} (${payload.child_initials_or_label}, ${payload.child_age_months}m — ${payload.ms_county_name})`,
      child_age_months: payload.child_age_months,
      concern_domain: payload.concern_domain,
      child_home_tract_geoid: payload.child_home_tract_geoid,
      medicaid_required: payload.medicaid_required,
      primary_home_language: payload.primary_home_language,
      has_vehicle: payload.has_vehicle,
      inbound_channel: payload.inbound_channel,
      written_eval_consent_obtained: payload.written_eval_consent_obtained,
      qualifying_medical_fast_track: payload.qualifying_medical_fast_track,
      referral_received_date: payload.referral_received_date,
      raw_referral_form_text: formattedPacket,
    };
    return {
      receipt_id: `RCPT-${caseId}`,
      submitted_at_iso: new Date().toISOString(),
      statutory_clock_started_date: payload.referral_received_date,
      statutory_ifsp_due_date: clock.statutoryDueDate,
      official_form_code: 'MSDH Form 1037',
      intake_case: intakeCase,
    };
  }
}

export async function parseRawIntakeForm(payload: {
  raw_text: string;
  state_code: StateCode;
  coordinator_hub_id: string;
}): Promise<CanonicalIntakeCase> {
  try {
    return await apiRequest<CanonicalIntakeCase>('/api/intake/parse', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    const fallback = buildDefaultIntakeForState('MS').intake_case;
    const text = payload.raw_text;
    const ageMatch = text.match(/(\d{1,2})\s*MONTHS?/i);
    const geoidMatch = text.match(/\b(28\d{9})\b/);
    const isSpanish = /español|spanish/i.test(text);
    const isEhr = /EHR|ELECTRONIC PORTAL/i.test(text);
    const hasConsent = /WRITTEN.*CONSENT\s*(SIGNED|VERIFIED|ATTACHED)/i.test(text);
    const isNicu = /NICU|PREMATURITY|FAST-TRACK|ESTABLISHED MEDICAL/i.test(text);

    return {
      ...fallback,
      state_code: 'MS',
      coordinator_hub_id: payload.coordinator_hub_id,
      child_age_months: ageMatch
        ? Math.min(35, Math.max(0, Number(ageMatch[1])))
        : fallback.child_age_months,
      child_home_tract_geoid: geoidMatch
        ? geoidMatch[1]
        : fallback.child_home_tract_geoid,
      primary_home_language: isSpanish ? 'Spanish' : 'English',
      inbound_channel: isEhr ? 'ehr_electronic_portal' : 'paper_fax',
      written_eval_consent_obtained: hasConsent,
      qualifying_medical_fast_track: isNicu,
      raw_referral_form_text: payload.raw_text,
    };
  }
}

export async function fetchRoutingRecommendations(
  intakeCase: CanonicalIntakeCase,
  liveProviders?: CareNode[]
): Promise<RoutingRecommendationResponse> {
  try {
    return await apiRequest<RoutingRecommendationResponse>(
      '/api/routing/recommend',
      {
        method: 'POST',
        body: JSON.stringify({ intake_case: intakeCase }),
      }
    );
  } catch {
    return computeRoutingRecommendations(intakeCase, liveProviders);
  }
}

export async function approveAndDispatchPathway(
  intakeCase: CanonicalIntakeCase,
  pathway: PathwayRoute
): Promise<ApprovePathwayDispatchResponse> {
  return apiRequest<ApprovePathwayDispatchResponse>(
    '/api/dispatch/approve-pathway',
    {
      method: 'POST',
      body: JSON.stringify({ intake_case: intakeCase, pathway }),
    }
  );
}

export async function simulateManualWhatIf(
  request: ManualWhatIfRequest,
  liveProviders?: CareNode[]
): Promise<ManualWhatIfResponse> {
  try {
    return await apiRequest<ManualWhatIfResponse>('/api/simulate/what-if', {
      method: 'POST',
      body: JSON.stringify({ mode: 'CASE_OVERRIDE', ...request }),
    });
  } catch {
    return evaluateManualWhatIf(request, liveProviders);
  }
}

export async function simulateRegionalNetworkFixes(payload: {
  state_code: StateCode;
  coordinator_hub_id: string;
  fixes: RegionalFixConfig;
}): Promise<RegionalFixSimulationResult> {
  try {
    return await apiRequest<RegionalFixSimulationResult>('/api/simulate/what-if', {
      method: 'POST',
      body: JSON.stringify({ mode: 'REGIONAL_FIX', ...payload }),
    });
  } catch {
    return evaluateRegionalFixes(
      payload.state_code,
      payload.coordinator_hub_id,
      payload.fixes
    );
  }
}

export async function fetchObservatoryData(
  stateCode: StateCode,
  liveProviders?: CareNode[]
): Promise<ObservatoryDatasetResponse> {
  try {
    return await apiRequest<ObservatoryDatasetResponse>(
      `/api/observatory/${encodeURIComponent(stateCode)}`
    );
  } catch {
    try {
      return buildObservatoryDataset(stateCode, liveProviders);
    } catch {
      // Live providers do not match the demo narrative's node IDs; use the built-in demo dataset.
      return buildObservatoryDataset(stateCode);
    }
  }
}

export async function sendClarificationChat(
  request: ChatClarifyRequest,
  liveProviders?: CareNode[]
): Promise<ChatClarifyResponse> {
  try {
    return await apiRequest<ChatClarifyResponse>('/api/chat/clarify', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  } catch {
    return generateClarificationReply(request, liveProviders);
  }
}

/** Slow (Gemini + graph tools). Returns an 'unavailable' insight instead of throwing. */
export async function fetchAgentInsight(intakeCase: CanonicalIntakeCase): Promise<AgentInsight> {
  try {
    return await apiRequest<AgentInsight>('/api/routing/agent-insight', {
      method: 'POST',
      body: JSON.stringify({ intake_case: intakeCase }),
    });
  } catch {
    return { status: 'unavailable', source: 'adk' };
  }
}

export async function fetchAgentCaregiverNote(
  intakeCase: CanonicalIntakeCase,
  pathway: PathwayRoute,
  dueDate: string
): Promise<CaregiverBilingualNote | null> {
  try {
    const res = await apiRequest<{ status: string; note?: CaregiverBilingualNote }>(
      '/api/routing/agent-caregiver-note',
      { method: 'POST', body: JSON.stringify({ intake_case: intakeCase, pathway, due_date: dueDate }) }
    );
    return res.status === 'ready' && res.note ? res.note : null;
  } catch {
    return null;
  }
}
