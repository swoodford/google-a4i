import {
  ACS_TRACTS_BY_STATE,
  getAgencyPerformanceForState,
  getInitialWatchlistForState,
  getNschStrataForState,
  getProvidersForState,
  STATE_PROGRAMS,
} from '../data/mockMultiStateData.ts';
import type {
  AcsTractDemographics,
  ActiveInFlightCase,
  CaregiverBilingualNote,
  CareNode,
  CanonicalIntakeCase,
  ChatClarifyRequest,
  ChatClarifyResponse,
  ConcernDomain,
  FlatEvalWaitlistRow,
  GraphCoordinatorImpactRow,
  HistoricalCaseChain,
  HomeLanguage,
  ManualWhatIfRequest,
  ManualWhatIfResponse,
  ObservatoryDatasetResponse,
  PathwayRoute,
  PipelineExecutionMetadata,
  PostOutputEquityCohortRow,
  ReferralHandoffEdge,
  RegionalFixConfig,
  RegionalFixSimulationResult,
  RoutingRecommendationResponse,
  StateCode,
  TransmissionChannel,
} from '../types/domain.ts';

export const CHANNEL_METRICS: Record<
  TransmissionChannel,
  { handoffDays: number; dropoffPct: number; label: string }
> = {
  ehr_electronic_portal: {
    handoffDays: 2,
    dropoffPct: 3.4,
    label: 'EHR Electronic Portal',
  },
  phone_voicemail: {
    handoffDays: 6,
    dropoffPct: 14.2,
    label: 'Phone / Voicemail Tag',
  },
  paper_fax: {
    handoffDays: 10,
    dropoffPct: 24.3,
    label: 'Paper Fax Queue',
  },
};

export function validateLeadingZeroStringIds(
  stateCode: StateCode,
  tractGeoid: string
): { valid: boolean; fips: string; normalizedGeoid: string } {
  const fips = STATE_PROGRAMS[stateCode].state_fips;
  const trimmed = tractGeoid.trim();
  const isElevenDigits = /^\d{11}$/.test(trimmed);
  const matchesStateFips = trimmed.startsWith(fips);
  return {
    valid: isElevenDigits && matchesStateFips,
    fips,
    normalizedGeoid: trimmed,
  };
}

export function computeStatutoryClock(
  referralReceivedDate: string,
  childAgeMonths: number
): {
  statutoryDueDate: string;
  daysUntil36mAgeOut: number;
  ageOutCliffLevel: 'CRITICAL' | 'WARNING' | 'SAFE';
} {
  const start = new Date(`${referralReceivedDate}T00:00:00Z`);
  const safeStart = Number.isNaN(start.getTime())
    ? new Date('2026-12-08T00:00:00Z')
    : start;
  const due = new Date(safeStart.getTime() + 45 * 24 * 60 * 60 * 1000);
  const statutoryDueDate = due.toISOString().slice(0, 10);

  const monthsRemaining = Math.max(0, 36 - childAgeMonths);
  const daysUntil36mAgeOut = Math.round(monthsRemaining * 30.4);

  let ageOutCliffLevel: 'CRITICAL' | 'WARNING' | 'SAFE' = 'SAFE';
  if (childAgeMonths >= 33) {
    ageOutCliffLevel = 'CRITICAL';
  } else if (childAgeMonths >= 30) {
    ageOutCliffLevel = 'WARNING';
  }

  return {
    statutoryDueDate,
    daysUntil36mAgeOut,
    ageOutCliffLevel,
  };
}

export function combineDropoffRiskPct(edges: ReferralHandoffEdge[]): number {
  const survivalProb = edges.reduce(
    (acc, edge) => acc * (1 - edge.dropoff_rate_pct / 100),
    1
  );
  return Number(((1 - survivalProb) * 100).toFixed(1));
}

export function computeHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371; // Earth radius in km (matches BigQuery ST_DISTANCE / 1000)
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(1));
}

export function resolveTractForCase(intake: CanonicalIntakeCase): AcsTractDemographics {
  const stateTracts = ACS_TRACTS_BY_STATE[intake.state_code];
  const trimmed = intake.child_home_tract_geoid.trim();
  const exact = stateTracts.find((t) => t.census_tract_geoid === trimmed);
  if (exact) return exact;

  // Check if county prefix (first 5 chars) matches any known tract in the state
  const countyPrefix = trimmed.slice(0, 5);
  const countyMatch = stateTracts.find((t) => t.county_fips === countyPrefix);
  if (countyMatch) {
    const tractSuffixNum = Number(trimmed.slice(-4)) || 100;
    const latOffset = ((tractSuffixNum % 19) - 9) * 0.012;
    const lngOffset = ((tractSuffixNum % 13) - 6) * 0.012;
    return {
      ...countyMatch,
      census_tract_geoid: trimmed || countyMatch.census_tract_geoid,
      tract_label: `${countyMatch.tract_label.split('—')[0].trim()} — Tract ${trimmed.slice(5)}`,
      centroid_lat:
        countyMatch.centroid_lat !== undefined
          ? Number((countyMatch.centroid_lat + latOffset).toFixed(4))
          : undefined,
      centroid_lng:
        countyMatch.centroid_lng !== undefined
          ? Number((countyMatch.centroid_lng + lngOffset).toFixed(4))
          : undefined,
    };
  }

  // Deterministic Mississippi coordinate derivation for any custom valid 11-digit MS GEOID
  const seedNum = Number(trimmed.slice(2, 8)) || 490018;
  const derivedLat = Number((32.15 + ((seedNum % 180) / 180) * 1.85).toFixed(4));
  const derivedLng = Number((-91.05 + ((seedNum % 130) / 130) * 1.15).toFixed(4));

  return {
    ...stateTracts[0],
    census_tract_geoid: trimmed || stateTracts[0].census_tract_geoid,
    county_fips: countyPrefix.length === 5 ? countyPrefix : stateTracts[0].county_fips,
    tract_label: `MS Custom Census Tract ${trimmed}`,
    centroid_lat: intake.state_code === 'MS' ? derivedLat : stateTracts[0].centroid_lat,
    centroid_lng: intake.state_code === 'MS' ? derivedLng : stateTracts[0].centroid_lng,
  };
}

export function computeDomainSpecialistDays(domain: ConcernDomain): number {
  switch (domain) {
    case 'Social-Communication / Autism Screen':
      return 3; // ADOS / developmental behavioral specialist slot coordination
    case 'Gross/Fine Motor & Speech Delay':
      return 1; // Dual PT + SLP multidisciplinary co-booking
    case 'Feeding & Adaptive Milestones':
      return 1; // Pediatric feeding OT specialist
    default:
      return 0;
  }
}

export function computeDynamicNodeWaitDays(
  node: CareNode,
  concernDomain?: ConcernDomain
): number {
  if (
    node.node_role === 'Screening_Pediatric_Clinic' ||
    node.node_role === 'Part_C_Intake_Coordinator'
  ) {
    return node.median_internal_wait_days;
  }

  const loadRatio =
    node.active_waitlist_count / Math.max(1, node.monthly_slot_capacity);
  // Queue congestion wait derived from live waitlist-to-monthly-slot ratio
  const queueWait = Math.max(3, Math.round(3.5 + loadRatio * 9.5));

  const domainBonus =
    node.node_role === 'Multidisciplinary_Eval_Hub' && concernDomain
      ? computeDomainSpecialistDays(concernDomain)
      : 0;

  return queueWait + domainBonus;
}

export function attachDynamicSpatialDistances(
  tract: AcsTractDemographics,
  providers: CareNode[],
  concernDomain?: ConcernDomain
): CareNode[] {
  return providers.map((p) => {
    const computedKm =
      tract.centroid_lat !== undefined &&
      tract.centroid_lng !== undefined &&
      p.provider_lat !== undefined &&
      p.provider_lng !== undefined
        ? computeHaversineKm(
            tract.centroid_lat,
            tract.centroid_lng,
            p.provider_lat,
            p.provider_lng
          )
        : p.distance_km;

    return {
      ...p,
      distance_km: computedKm,
      median_internal_wait_days: computeDynamicNodeWaitDays(p, concernDomain),
    };
  });
}

function nodeSupportsLanguage(
  node: CareNode,
  lang: HomeLanguage
): { exactMatch: boolean; teleInterpreterFallback: boolean } {
  if (lang === 'English') {
    return { exactMatch: true, teleInterpreterFallback: false };
  }
  if (node.bilingual_services_listed && node.supported_languages.includes(lang)) {
    return { exactMatch: true, teleInterpreterFallback: false };
  }
  if (node.bilingual_services_listed && node.tele_eval_capable) {
    return { exactMatch: false, teleInterpreterFallback: true };
  }
  return { exactMatch: false, teleInterpreterFallback: false };
}

export function buildCaregiverNote(
  intake: CanonicalIntakeCase,
  recommendedPath: PathwayRoute,
  dueDate: string
): CaregiverBilingualNote {
  const evalOrVendor =
    recommendedPath.nodes[2] ??
    recommendedPath.nodes[recommendedPath.nodes.length - 1];
  const vendorNode = recommendedPath.nodes[recommendedPath.nodes.length - 1];
  const needsTransport = recommendedPath.transport_action_required;

  return {
    english_title: `Your Child's 45-Day Early Milestone Plan (${STATE_PROGRAMS[intake.state_code].program_name})`,
    english_steps: [
      `1. Your 45-day clock started on ${intake.referral_received_date}. By federal law, your child's developmental check and support plan must be ready by ${dueDate} (we estimate just ${recommendedPath.total_expected_days} days).`,
      intake.written_eval_consent_obtained
        ? `2. Your signed evaluation permission is already on file — we sent your packet electronically today so there is no paper-fax wait.`
        : `2. Quick action needed: Please reply "YES" to our text/form to sign evaluation permission so ${evalOrVendor.synthetic_organization_name.replace('[Synthetic] ', '')} can reserve your slot right away.`,
      `3. ${intake.primary_home_language === 'English' ? 'Pediatric' : `Bilingual (${intake.primary_home_language}/English)`} ${intake.medicaid_required ? 'Medicaid ' : ''}specialists at ${evalOrVendor.synthetic_organization_name.replace('[Synthetic] ', '')} and ${vendorNode.synthetic_organization_name.replace('[Synthetic] ', '')} are matched to your family at $0 Part C evaluation cost to you.`,
      needsTransport
        ? `4. Free ride or video option included: Because the evaluation team is ${recommendedPath.max_travel_km.toFixed(1)} km away, your coordinator is booking a free Medicaid ride (NEMT) or mobile/video visit for you.`
        : `4. Convenient local visit: Services are scheduled within ${recommendedPath.max_travel_km.toFixed(1)} km of your neighborhood (with home-visit therapy options).`,
    ],
    english_reassurance:
      'You never have to repeat your story or call multiple waitlists. Your Service Coordinator tracks every step until therapy begins.',
    spanish_title: `Plan de 45 Días para los Primeros Pasos de su Hijo/a (${STATE_PROGRAMS[intake.state_code].program_name})`,
    spanish_steps: [
      `1. Su plazo federal de 45 días comenzó el ${intake.referral_received_date}. Su evaluación y plan de apoyo familiar estarán listos antes del ${dueDate} (estimamos solo ${recommendedPath.total_expected_days} días).`,
      intake.written_eval_consent_obtained
        ? `2. Su firma de autorización ya está registrada: enviamos su expediente por portal electrónico hoy mismo sin demoras de fax.`
        : `2. Acción rápida: Por favor firme la autorización de evaluación (por mensaje o con su coordinador) para confirmar su cita inmediata en ${evalOrVendor.synthetic_organization_name.replace('[Synthetic] ', '')}.`,
      `3. Especialistas bilingües (${intake.primary_home_language === 'Spanish' ? 'Español/Inglés' : intake.primary_home_language}) ${intake.medicaid_required ? 'que aceptan Medicaid ' : ''}en ${evalOrVendor.synthetic_organization_name.replace('[Synthetic] ', '')} atenderán a su familia sin ningún costo ($0).`,
      needsTransport
        ? `4. Transporte gratuito o visita por video: Como el centro está a ${recommendedPath.max_travel_km.toFixed(1)} km, su coordinador programará transporte gratuito de Medicaid (NEMT) o evaluación móvil/virtual.`
        : `4. Atención cerca de casa: Las citas están a solo ${recommendedPath.max_travel_km.toFixed(1)} km de su hogar, con opciones de terapia directamente en casa.`,
    ],
    spanish_reassurance:
      'Usted no tiene que llamar a varias clínicas ni repetir su historia. Su Coordinador le acompaña hasta que comience la terapia.',
  };
}

export function computeRoutingRecommendations(
  intake: CanonicalIntakeCase,
  customProviders?: CareNode[]
): RoutingRecommendationResponse {
  // IMPORTANT ETHICAL GUARDRAIL:
  // `tract` has `audit_*` and `limited_english_rate` fields, which are NEVER read or used in routing math below.
  const rawTract = resolveTractForCase(intake);
  const baseProviders =
    customProviders && customProviders.length > 0
      ? customProviders.filter((p) => p.state_code === intake.state_code)
      : getProvidersForState(intake.state_code);
  const providers = attachDynamicSpatialDistances(
    rawTract,
    baseProviders.length > 0 ? baseProviders : getProvidersForState(intake.state_code),
    intake.concern_domain
  );

  // Dynamically compute nearest bilingual Medicaid eval hub distance for tract context
  const bilingualMedicaidEvals = providers.filter(
    (p) =>
      p.node_role === 'Multidisciplinary_Eval_Hub' &&
      p.accepts_medicaid &&
      p.bilingual_services_listed
  );
  const dynamicKmToBilingualHub =
    bilingualMedicaidEvals.length > 0
      ? Math.min(...bilingualMedicaidEvals.map((p) => p.distance_km))
      : rawTract.km_to_bilingual_medicaid_eval_hub;

  const tract: AcsTractDemographics = {
    ...rawTract,
    km_to_bilingual_medicaid_eval_hub: dynamicKmToBilingualHub,
  };

  const nschStrata = getNschStrataForState(intake.state_code);
  const nonEngStratum = nschStrata[0];
  const engStratum = nschStrata[1];

  const { statutoryDueDate, daysUntil36mAgeOut, ageOutCliffLevel } =
    computeStatutoryClock(intake.referral_received_date, intake.child_age_months);

  const clinic =
    providers.find((p) => p.provider_id === intake.origin_clinic_id) ||
    providers.find((p) => p.node_role === 'Screening_Pediatric_Clinic')!;
  const coordinator =
    providers.find((p) => p.provider_id === intake.coordinator_hub_id) ||
    providers.find((p) => p.node_role === 'Part_C_Intake_Coordinator')!;

  const allEvalHubs = providers.filter(
    (p) => p.node_role === 'Multidisciplinary_Eval_Hub'
  );
  const allVendors = providers.filter((p) => p.node_role === 'EI_Therapy_Vendor');

  const needsBilingual = intake.primary_home_language !== 'English';
  const highNoVehicleContext = !intake.has_vehicle || tract.no_vehicle_rate >= 0.15;
  const consentHoldDays = intake.written_eval_consent_obtained ? 0 : 3;
  const domainSpecialistDays = computeDomainSpecialistDays(intake.concern_domain);

  const inboundDigitizationDays =
    intake.inbound_channel === 'ehr_electronic_portal'
      ? 2
      : intake.inbound_channel === 'phone_voicemail'
      ? 4
      : 5;
  const inboundDigitizationDropoff =
    intake.inbound_channel === 'ehr_electronic_portal'
      ? 2.8
      : intake.inbound_channel === 'phone_voicemail'
      ? 5.4
      : 6.8;

  // ---------------------------------------------------------------------------
  // 1. DYNAMIC COUNTERFACTUAL STATUS-QUO ROUTE (Legacy Paper-Fax / Unchecked Hub)
  // ---------------------------------------------------------------------------
  const saturatedLegacyEval =
    allEvalHubs
      .filter((h) => (needsBilingual && !h.bilingual_services_listed) || (intake.medicaid_required && !h.accepts_medicaid))
      .sort((a, b) => a.distance_km - b.distance_km)[0] ||
    allEvalHubs.sort((a, b) => b.active_waitlist_count - a.active_waitlist_count)[0];

  const fallbackRecoveryEval =
    bilingualMedicaidEvals.sort((a, b) => a.median_internal_wait_days - b.median_internal_wait_days)[0] ||
    allEvalHubs[0];

  const nearestLocalVendor =
    [...allVendors].sort((a, b) => a.distance_km - b.distance_km)[0] || allVendors[0];

  const triggersLegacyBounce =
    (needsBilingual && !saturatedLegacyEval.bilingual_services_listed) ||
    (intake.medicaid_required && !saturatedLegacyEval.accepts_medicaid) ||
    saturatedLegacyEval.active_waitlist_count >= 55;

  const cfNodes: CareNode[] = triggersLegacyBounce
    ? [clinic, coordinator, saturatedLegacyEval, fallbackRecoveryEval, nearestLocalVendor]
    : [clinic, coordinator, saturatedLegacyEval, nearestLocalVendor];

  const cfEdges: ReferralHandoffEdge[] = [
    {
      edge_id: `CF-E1-${intake.case_id}`,
      from_provider_id: clinic.provider_id,
      to_provider_id: coordinator.provider_id,
      transmission_channel: 'paper_fax',
      handoff_wait_days: 9,
      dropoff_rate_pct: 18.5,
      is_re_referral_bounce: false,
      handoff_reason: 'Status-quo clinic paper fax queued for manual intake transcription',
    },
    {
      edge_id: `CF-E2-${intake.case_id}`,
      from_provider_id: coordinator.provider_id,
      to_provider_id: saturatedLegacyEval.provider_id,
      transmission_channel: 'paper_fax',
      handoff_wait_days: 11,
      dropoff_rate_pct: 24.3,
      is_re_referral_bounce: false,
      handoff_reason: `Habitual status-quo paper fax to ${saturatedLegacyEval.provider_id} (${saturatedLegacyEval.distance_km} km) without capability/slot pre-check`,
    },
  ];

  if (triggersLegacyBounce) {
    const mismatchReasons: string[] = [];
    if (needsBilingual && !saturatedLegacyEval.bilingual_services_listed) {
      mismatchReasons.push(`No ${intake.primary_home_language} evaluator`);
    }
    if (intake.medicaid_required && !saturatedLegacyEval.accepts_medicaid) {
      mismatchReasons.push('Medicaid not accepted');
    }
    if (saturatedLegacyEval.active_waitlist_count >= 50) {
      mismatchReasons.push(
        `${saturatedLegacyEval.active_waitlist_count}-child waitlist saturation`
      );
    }
    cfEdges.push({
      edge_id: `CF-E3-BOUNCE-${intake.case_id}`,
      from_provider_id: saturatedLegacyEval.provider_id,
      to_provider_id: fallbackRecoveryEval.provider_id,
      transmission_channel: 'phone_voicemail',
      handoff_wait_days: 14,
      dropoff_rate_pct: 16.0,
      is_re_referral_bounce: true,
      bounce_reason: `Re-Referral Bounce: ${mismatchReasons.join(' + ')}`,
      handoff_reason: 'Packet returned & re-routed after queue stall at Hop 2',
    });
    cfEdges.push({
      edge_id: `CF-E4-${intake.case_id}`,
      from_provider_id: fallbackRecoveryEval.provider_id,
      to_provider_id: nearestLocalVendor.provider_id,
      transmission_channel: 'paper_fax',
      handoff_wait_days: 8,
      dropoff_rate_pct: 11.5,
      is_re_referral_bounce: false,
      handoff_reason: 'Post-eval IFSP service vendor assignment via fax',
    });
  } else {
    cfEdges.push({
      edge_id: `CF-E3-${intake.case_id}`,
      from_provider_id: saturatedLegacyEval.provider_id,
      to_provider_id: nearestLocalVendor.provider_id,
      transmission_channel: 'paper_fax',
      handoff_wait_days: 9,
      dropoff_rate_pct: 14.5,
      is_re_referral_bounce: false,
      handoff_reason: 'Post-eval IFSP service vendor assignment via fax',
    });
  }

  const cfHandoffSum = cfEdges.reduce((sum, e) => sum + e.handoff_wait_days, 0);
  const cfInternalStall = triggersLegacyBounce
    ? Math.min(18, Math.round(saturatedLegacyEval.median_internal_wait_days * 0.45)) +
      fallbackRecoveryEval.median_internal_wait_days
    : saturatedLegacyEval.median_internal_wait_days;

  const cfTotalDays =
    clinic.median_internal_wait_days +
    coordinator.median_internal_wait_days +
    cfInternalStall +
    nearestLocalVendor.median_internal_wait_days +
    cfHandoffSum +
    consentHoldDays;

  const cfRawDropoff = combineDropoffRiskPct(cfEdges);
  const counterfactualRoute: PathwayRoute = {
    route_id: `ROUTE-CF-${intake.case_id}`,
    option_code: 'COUNTERFACTUAL',
    title: triggersLegacyBounce
      ? 'Historical Status-Quo Route (4-Hop Paper-Fax Bounce Chain)'
      : 'Historical Status-Quo Route (3-Hop Paper-Fax Queue Drift)',
    subtitle: `Derived from historical deidentified_part_c_referral_logs through ${coordinator.provider_id}`,
    badge_label:
      cfTotalDays > 45
        ? `STATUTORY BREACH (+${cfTotalDays - 45}d Over 45d Cap)`
        : `Borderline Status-Quo (${cfTotalDays}d)`,
    nodes: cfNodes,
    edges: cfEdges,
    total_expected_days: cfTotalDays,
    days_vs_45_limit: cfTotalDays - 45,
    cumulative_dropoff_risk_pct: Math.min(
      49.5,
      Number((cfRawDropoff * 0.79).toFixed(1))
    ),
    max_travel_km: Math.max(
      ...cfNodes
        .filter(
          (n) =>
            n.node_role === 'Multidisciplinary_Eval_Hub' ||
            n.node_role === 'EI_Therapy_Vendor'
        )
        .map((n) => n.distance_km)
    ),
    compliant_45d: cfTotalDays <= 45,
    triggers_age_out_before_ifsp:
      intake.child_age_months >= 32 && cfTotalDays >= 60
        ? true
        : cfTotalDays >= daysUntil36mAgeOut,
    transport_action_required: highNoVehicleContext,
    why_selected_summary: triggersLegacyBounce
      ? `Status-quo paper fax to ${saturatedLegacyEval.provider_id} (${saturatedLegacyEval.active_waitlist_count} active waitlist) triggers a Hop 3 Re-Referral Bounce to ${fallbackRecoveryEval.provider_id}, reaching ${cfTotalDays} days.`
      : `Dual paper_fax handoffs + ${saturatedLegacyEval.active_waitlist_count}-child waitlist drift push status-quo completion to ${cfTotalDays} days.`,
  };

  // ---------------------------------------------------------------------------
  // 2. COMBINATORIAL MULTI-HOP GRAPH TRAVERSAL (All EvalHub x TherapyVendor Pairs)
  // ---------------------------------------------------------------------------
  interface EvaluatedCandidate {
    evalHub: CareNode;
    vendor: CareNode;
    totalDays: number;
    maxTravelKm: number;
    interCountyFrictionDays: number;
    interpreterSetupDays: number;
    edges: ReferralHandoffEdge[];
    dropoffPct: number;
  }

  const totalCombinations = allEvalHubs.length * allVendors.length;
  let prunedCapabilityCount = 0;
  let prunedOver45dCount = 0;
  const compliantCandidates: EvaluatedCandidate[] = [];
  const capabilityValidFallbacks: EvaluatedCandidate[] = [];

  for (const evalHub of allEvalHubs) {
    for (const vendor of allVendors) {
      const medicaidOk =
        !intake.medicaid_required ||
        (evalHub.accepts_medicaid && vendor.accepts_medicaid);
      const vendorEnrolledOk = vendor.part_c_vendor_enrolled;
      const evalLang = nodeSupportsLanguage(evalHub, intake.primary_home_language);
      const vendorLang = nodeSupportsLanguage(vendor, intake.primary_home_language);
      const languageOk =
        (evalLang.exactMatch || evalLang.teleInterpreterFallback) &&
        (vendorLang.exactMatch || vendorLang.teleInterpreterFallback || vendor.bilingual_services_listed || intake.primary_home_language === 'English');

      if (!medicaidOk || !vendorEnrolledOk || !languageOk) {
        prunedCapabilityCount += 1;
        continue;
      }

      const maxTravelKm = Number(
        Math.max(evalHub.distance_km, vendor.distance_km).toFixed(1)
      );
      // Long inter-regional travel (>95 km across Mississippi districts) adds inter-district coordination days
      const interCountyFrictionDays =
        maxTravelKm > 120 ? 3 : maxTravelKm > 75 ? 2 : 0;
      const interpreterSetupDays =
        evalLang.teleInterpreterFallback || vendorLang.teleInterpreterFallback
          ? 2
          : 0;

      const hop1HandoffDays = 2 + consentHoldDays + interpreterSetupDays;
      const hop2HandoffDays = 2 + interCountyFrictionDays;

      const edges: ReferralHandoffEdge[] = [
        {
          edge_id: `CAND-E1-${evalHub.provider_id}-${vendor.provider_id}`,
          from_provider_id: clinic.provider_id,
          to_provider_id: coordinator.provider_id,
          transmission_channel: 'ehr_electronic_portal',
          handoff_wait_days: inboundDigitizationDays,
          dropoff_rate_pct: inboundDigitizationDropoff,
          is_re_referral_bounce: false,
          handoff_reason:
            intake.inbound_channel === 'ehr_electronic_portal'
              ? 'Direct Part C EHR portal packet with pre-verified intake fields'
              : `Digitized inbound ${intake.inbound_channel} Form 1037 into MSDH EHR portal (+${inboundDigitizationDays - 2}d OCR triage)`,
        },
        {
          edge_id: `CAND-E2-${evalHub.provider_id}-${vendor.provider_id}`,
          from_provider_id: coordinator.provider_id,
          to_provider_id: evalHub.provider_id,
          transmission_channel: 'ehr_electronic_portal',
          handoff_wait_days: hop1HandoffDays,
          dropoff_rate_pct: consentHoldDays > 0 ? 4.6 : 3.4,
          is_re_referral_bounce: false,
          handoff_reason: `Electronic slot lock at ${evalHub.provider_id} (${evalHub.distance_km} km, Q ${evalHub.active_waitlist_count}/${evalHub.monthly_slot_capacity})${
            consentHoldDays > 0 ? ' · +3d written caregiver eval consent turnaround' : ''
          }`,
        },
        {
          edge_id: `CAND-E3-${evalHub.provider_id}-${vendor.provider_id}`,
          from_provider_id: evalHub.provider_id,
          to_provider_id: vendor.provider_id,
          transmission_channel: 'ehr_electronic_portal',
          handoff_wait_days: hop2HandoffDays,
          dropoff_rate_pct: 3.1,
          is_re_referral_bounce: false,
          handoff_reason: `Parallel electronic IFSP therapy reservation at ${vendor.provider_id} (${vendor.distance_km} km)`,
        },
      ];

      const totalDays =
        clinic.median_internal_wait_days +
        coordinator.median_internal_wait_days +
        evalHub.median_internal_wait_days +
        vendor.median_internal_wait_days +
        inboundDigitizationDays +
        hop1HandoffDays +
        hop2HandoffDays -
        2; // Parallel IFSP document preparation overlap (-2d)

      const candidate: EvaluatedCandidate = {
        evalHub,
        vendor,
        totalDays,
        maxTravelKm,
        interCountyFrictionDays,
        interpreterSetupDays,
        edges,
        dropoffPct: combineDropoffRiskPct(edges),
      };

      capabilityValidFallbacks.push(candidate);
      if (totalDays <= 45) {
        compliantCandidates.push(candidate);
      } else {
        prunedOver45dCount += 1;
      }
    }
  }

  const pool =
    compliantCandidates.length > 0
      ? compliantCandidates
      : capabilityValidFallbacks.sort((a, b) => a.totalDays - b.totalDays);

  // Rank for Option A: Fastest total_expected_days (tie-break by lowest travel distance)
  const sortedBySpeed = [...pool].sort((a, b) =>
    a.totalDays !== b.totalDays
      ? a.totalDays - b.totalDays
      : a.maxTravelKm - b.maxTravelKm
  );
  const bestSpeed = sortedBySpeed[0];

  // Rank for Option B: Closest Proximity (lowest maxTravelKm that uses a distinct EvalHub or distinct pair if available)
  const sortedByProximity = [...pool].sort((a, b) =>
    a.maxTravelKm !== b.maxTravelKm
      ? a.maxTravelKm - b.maxTravelKm
      : a.totalDays - b.totalDays
  );
  const bestProximity =
    sortedByProximity.find(
      (c) =>
        c.evalHub.provider_id !== bestSpeed.evalHub.provider_id ||
        c.vendor.provider_id !== bestSpeed.vendor.provider_id
    ) || sortedByProximity[0];

  // Option A Route Construction
  const optANodes: CareNode[] = [
    clinic,
    coordinator,
    bestSpeed.evalHub,
    bestSpeed.vendor,
  ];
  const optANeedsTransport = highNoVehicleContext && bestSpeed.maxTravelKm > 25;
  const optionARoute: PathwayRoute = {
    route_id: `ROUTE-OPTA-${intake.case_id}`,
    option_code: 'OPTION_A',
    title: 'Option A — Fastest Compliant Electronic Route',
    subtitle: `${bestSpeed.evalHub.provider_id} (${bestSpeed.evalHub.distance_km} km, Q ${bestSpeed.evalHub.active_waitlist_count}/${bestSpeed.evalHub.monthly_slot_capacity}) -> ${bestSpeed.vendor.provider_id} (${bestSpeed.vendor.distance_km} km)`,
    badge_label: `${
      !intake.qualifying_medical_fast_track ? 'Recommended · ' : 'Fastest 3-Hop · '
    }${bestSpeed.totalDays} Days (${45 - bestSpeed.totalDays}d Buffer)`,
    is_recommended: !intake.qualifying_medical_fast_track,
    nodes: optANodes,
    edges: bestSpeed.edges,
    total_expected_days: bestSpeed.totalDays,
    days_vs_45_limit: bestSpeed.totalDays - 45,
    days_saved_vs_counterfactual: Math.max(0, cfTotalDays - bestSpeed.totalDays),
    cumulative_dropoff_risk_pct: bestSpeed.dropoffPct,
    max_travel_km: bestSpeed.maxTravelKm,
    compliant_45d: bestSpeed.totalDays <= 45,
    triggers_age_out_before_ifsp: bestSpeed.totalDays >= daysUntil36mAgeOut,
    transport_action_required: optANeedsTransport,
    transport_recommendation: optANeedsTransport
      ? `Schedule MS Medicaid NEMT Ride or Tele-Eval (${bestSpeed.maxTravelKm.toFixed(1)} km exceeds 25 km zero-vehicle threshold)`
      : `Within ${bestSpeed.maxTravelKm.toFixed(1)} km of Tract ${tract.census_tract_geoid}`,
    why_selected_summary: `Selected from ${totalCombinations} evaluated multi-hop combinations: pairs ${bestSpeed.evalHub.synthetic_organization_name.replace('[Synthetic] ', '')} (live queue ${bestSpeed.evalHub.active_waitlist_count}/${bestSpeed.evalHub.monthly_slot_capacity}) with ${bestSpeed.vendor.synthetic_organization_name.replace('[Synthetic] ', '')}, saving ${Math.max(0, cfTotalDays - bestSpeed.totalDays)} calendar days vs. status quo.`,
  };

  // Option B Route Construction
  const optBNodes: CareNode[] = [
    clinic,
    coordinator,
    bestProximity.evalHub,
    bestProximity.vendor,
  ];
  const optBNeedsTransport =
    highNoVehicleContext && bestProximity.maxTravelKm > 25;
  const optionBRoute: PathwayRoute = {
    route_id: `ROUTE-OPTB-${intake.case_id}`,
    option_code: 'OPTION_B',
    title: 'Option B — Closest Proximity Low-Travel Route',
    subtitle: `Minimizes travel from Tract "${tract.census_tract_geoid}" to ${bestProximity.maxTravelKm.toFixed(1)} km with home-visit IFSP therapy`,
    badge_label: `Low-Travel · ${bestProximity.totalDays} Days (${45 - bestProximity.totalDays}d Buffer)`,
    nodes: optBNodes,
    edges: bestProximity.edges,
    total_expected_days: bestProximity.totalDays,
    days_vs_45_limit: bestProximity.totalDays - 45,
    days_saved_vs_counterfactual: Math.max(
      0,
      cfTotalDays - bestProximity.totalDays
    ),
    cumulative_dropoff_risk_pct: bestProximity.dropoffPct,
    max_travel_km: bestProximity.maxTravelKm,
    compliant_45d: bestProximity.totalDays <= 45,
    triggers_age_out_before_ifsp: bestProximity.totalDays >= daysUntil36mAgeOut,
    transport_action_required: optBNeedsTransport,
    transport_recommendation: optBNeedsTransport
      ? `Attach MS Medicaid NEMT Ride (${bestProximity.maxTravelKm.toFixed(1)} km)`
      : `Local ${bestProximity.maxTravelKm.toFixed(1)} km radius + in-home natural environment therapy`,
    why_selected_summary: `Lowest spatial ST_DISTANCE (${bestProximity.maxTravelKm.toFixed(1)} km) via ${bestProximity.evalHub.provider_id} (queue ${bestProximity.evalHub.active_waitlist_count}/${bestProximity.evalHub.monthly_slot_capacity}), clearing the 45-day mandate with ${45 - bestProximity.totalDays} days to spare.`,
  };

  // Option C — 2-HOP FAST-TRACK DIRECT PLACEMENT (Promoted to Recommended if NICU / Medical Fast-Track is checked!)
  const eligibleVendors = allVendors.filter((v) => {
    const medOk = !intake.medicaid_required || v.accepts_medicaid;
    const langMatch = nodeSupportsLanguage(v, intake.primary_home_language);
    return (
      medOk &&
      v.part_c_vendor_enrolled &&
      (langMatch.exactMatch || langMatch.teleInterpreterFallback || v.bilingual_services_listed)
    );
  });
  const fastTrackVendor =
    [...(eligibleVendors.length > 0 ? eligibleVendors : allVendors)].sort(
      (a, b) =>
        a.median_internal_wait_days !== b.median_internal_wait_days
          ? a.median_internal_wait_days - b.median_internal_wait_days
          : a.distance_km - b.distance_km
    )[0];

  const optCNodes: CareNode[] = [clinic, coordinator, fastTrackVendor];
  const optCEdges: ReferralHandoffEdge[] = [
    {
      edge_id: `OPTC-E1-${intake.case_id}`,
      from_provider_id: clinic.provider_id,
      to_provider_id: coordinator.provider_id,
      transmission_channel: 'ehr_electronic_portal',
      handoff_wait_days: inboundDigitizationDays,
      dropoff_rate_pct: 2.5,
      is_re_referral_bounce: false,
      handoff_reason:
        'MSDH Form 1037 packet + qualifying physician diagnosis verification',
    },
    {
      edge_id: `OPTC-E2-${intake.case_id}`,
      from_provider_id: coordinator.provider_id,
      to_provider_id: fastTrackVendor.provider_id,
      transmission_channel: 'ehr_electronic_portal',
      handoff_wait_days: 2 + (intake.written_eval_consent_obtained ? 0 : 2),
      dropoff_rate_pct: 3.0,
      is_re_referral_bounce: false,
      handoff_reason: `Direct 2-Hop Fast-Track Interim IFSP Placement at ${fastTrackVendor.provider_id} (34 CFR § 303.345)`,
    },
  ];
  const optCTotalDays =
    clinic.median_internal_wait_days +
    coordinator.median_internal_wait_days +
    fastTrackVendor.median_internal_wait_days +
    inboundDigitizationDays +
    (intake.written_eval_consent_obtained ? 1 : 3);

  const optionCRoute: PathwayRoute = {
    route_id: `ROUTE-OPTC-${intake.case_id}`,
    option_code: 'OPTION_C',
    title: 'Option C — 2-Hop Fast-Track Direct IFSP Placement',
    subtitle: `Direct Clinic -> Coordinator -> ${fastTrackVendor.provider_id} (${fastTrackVendor.distance_km} km) via Interim IFSP / Established Condition`,
    badge_label: intake.qualifying_medical_fast_track
      ? `Recommended NICU Fast-Track · ${optCTotalDays} Days`
      : `Conditional Fast-Track · ${optCTotalDays} Days`,
    is_recommended: intake.qualifying_medical_fast_track,
    is_conditional_fast_track: true,
    conditional_eligibility_note: intake.qualifying_medical_fast_track
      ? 'QUALIFIED: Established medical / NICU diagnosis verified on MSDH Form 1037 (34 CFR § 303.321(a)(3)(i)) — bypasses Hop 2 Eval waitlist.'
      : 'Conditional Comparator: Eligible only with qualifying established medical diagnosis / NICU automatic Part C record (34 CFR § 303.321(a)(3)(i)).',
    nodes: optCNodes,
    edges: optCEdges,
    total_expected_days: optCTotalDays,
    days_vs_45_limit: optCTotalDays - 45,
    days_saved_vs_counterfactual: Math.max(0, cfTotalDays - optCTotalDays),
    cumulative_dropoff_risk_pct: combineDropoffRiskPct(optCEdges),
    max_travel_km: fastTrackVendor.distance_km,
    compliant_45d: optCTotalDays <= 45,
    triggers_age_out_before_ifsp: optCTotalDays >= daysUntil36mAgeOut,
    transport_action_required: false,
    why_selected_summary: intake.qualifying_medical_fast_track
      ? `Promoted to Primary Recommended Route: Qualifying NICU / established diagnosis allows immediate ${optCTotalDays}-day 2-hop Interim IFSP placement at ${fastTrackVendor.provider_id} (${fastTrackVendor.distance_km} km).`
      : 'Shown as conditional comparator; requires physician verification of established Part C diagnosis to bypass Hop 2 Eval Hub.',
  };

  const geoCheck = validateLeadingZeroStringIds(
    intake.state_code,
    intake.child_home_tract_geoid
  );

  const primaryRecommended = intake.qualifying_medical_fast_track
    ? optionCRoute
    : optionARoute;

  const pipelineExecution: PipelineExecutionMetadata = {
    execution_id: `EXEC-${intake.case_id}-${bestSpeed.totalDays}D`,
    candidate_combinations_evaluated: totalCombinations,
    pruned_capability_mismatch_count: prunedCapabilityCount,
    pruned_over_45d_count: prunedOver45dCount,
    compliant_paths_returned: 3,
    consent_hold_days_applied: consentHoldDays,
    domain_specialist_days_applied: domainSpecialistDays,
    stages: [
      {
        stage_number: 1,
        stage_title: 'BigQuery Tract ACS & Statewide NSCH Context Join',
        engine_target: 'BigQuery SQL',
        summary_detail: `Resolved GEOID "${tract.census_tract_geoid}" (poverty ${(tract.poverty_rate * 100).toFixed(1)}%, zero-vehicle ${(tract.no_vehicle_rate * 100).toFixed(1)}%); bypassed ACS limited_english_rate=0.0 & excluded audit_* columns.`,
        parameterized_query: `SELECT census_tract_geoid, county_fips, children_under_5_count, poverty_rate, no_vehicle_rate
FROM \`a4i_early_intervention.acs_under5_tract_demographics\`
WHERE state_code = '${intake.state_code}' AND census_tract_geoid = '${tract.census_tract_geoid}';
-- Strictly excludes audit_* racial columns and bypasses limited_english_rate = 0.0`,
      },
      {
        stage_number: 2,
        stage_title: 'Spatial ST_DISTANCE Centroid-to-Provider Matrix',
        engine_target: 'Spatial ST_DISTANCE',
        summary_detail: `Computed kilometer distances from Tract "${tract.census_tract_geoid}" (${tract.centroid_lat ?? 33.74}, ${tract.centroid_lng ?? -90.73}) to ${providers.length} MS CareNodes (nearest bilingual Medicaid hub: ${dynamicKmToBilingualHub.toFixed(1)} km).`,
        parameterized_query: `SELECT p.provider_id, p.node_role, p.active_waitlist_count, p.monthly_slot_capacity,
  ROUND(ST_DISTANCE(ST_CENTROID(t.tract_geom), p.provider_geom) / 1000.0, 1) AS distance_km
FROM \`a4i_early_intervention.acs_under5_tract_demographics\` t
CROSS JOIN \`a4i_early_intervention.pediatric_and_ei_provider_directory\` p
WHERE t.census_tract_geoid = '${tract.census_tract_geoid}' AND p.state_code = '${intake.state_code}';`,
      },
      {
        stage_number: 3,
        stage_title: 'ISO GQL Multi-Hop ReferralGraph Traversal (-{2,3}->)',
        engine_target: 'ISO GQL ReferralGraph',
        summary_detail: `Traversed ${totalCombinations} multi-hop (EvalHub x TherapyVendor) paths; pruned ${prunedCapabilityCount} capability mismatches and ${prunedOver45dCount} >45d queue breaches.`,
        parameterized_query: `GRAPH a4i_early_intervention.ReferralGraph
MATCH (c:CareNode {provider_id: '${clinic.provider_id}'})-[e1:ReferralHandoff]->
      (coord:CareNode {provider_id: '${coordinator.provider_id}'})-[e2:ReferralHandoff]->
      (eval:CareNode {node_role: 'Multidisciplinary_Eval_Hub'})-[e3:ReferralHandoff]->
      (v:CareNode {node_role: 'EI_Therapy_Vendor'})
FILTER (${intake.medicaid_required ? 'eval.accepts_medicaid = TRUE AND v.accepts_medicaid = TRUE' : 'TRUE'})
   AND (${needsBilingual ? 'eval.bilingual_services_listed = TRUE' : 'TRUE'})
   AND v.part_c_vendor_enrolled = TRUE
LET projected_days = c.median_internal_wait_days + coord.median_internal_wait_days
                     + eval.dynamic_queue_wait_days + v.dynamic_queue_wait_days + ${inboundDigitizationDays + 2 + consentHoldDays}
NEXT FILTER projected_days <= 45
RETURN eval.provider_id, v.provider_id, projected_days
ORDER BY projected_days ASC;`,
      },
      {
        stage_number: 4,
        stage_title: '34 CFR § 303.310 Statutory & Transport Guardrail Synthesis',
        engine_target: 'ADK Statutory Guardrail',
        summary_detail: `Applied +${consentHoldDays}d consent hold, +${domainSpecialistDays}d "${intake.concern_domain}" specialist factor, and ${highNoVehicleContext ? '25 km zero-vehicle NEMT rule' : 'standard travel check'}.`,
        parameterized_query: `-- Primary Recommendation: ${primaryRecommended.option_code} (${primaryRecommended.total_expected_days}d vs ${cfTotalDays}d status-quo)
-- Statutory Deadline: ${statutoryDueDate} (${daysUntil36mAgeOut}d remaining before 36-month Part C age-out)`,
      },
    ],
  };

  return {
    case_id: intake.case_id,
    state_code: intake.state_code,
    statutory_due_date: statutoryDueDate,
    days_until_36m_age_out: daysUntil36mAgeOut,
    age_out_cliff_level: ageOutCliffLevel,
    tract_context: tract,
    nsch_language_stratum: needsBilingual ? nonEngStratum : engStratum,
    nsch_english_reference: engStratum,
    counterfactual_status_quo: counterfactualRoute,
    recommended_paths: [optionARoute, optionBRoute, optionCRoute],
    regional_bounce_hub_warning: `${coordinator.provider_id} shows a healthy ${coordinator.median_internal_wait_days}d internal wait in flat SQL, yet historical paper_fax handoffs to ${saturatedLegacyEval.provider_id} trigger 9 of 11 downstream >45d breaches.`,
    caregiver_bilingual_note: buildCaregiverNote(
      intake,
      primaryRecommended,
      statutoryDueDate
    ),
    pipeline_execution: pipelineExecution,
    rigor_locks: {
      audit_columns_excluded: true,
      acs_lep_zero_trap_bypassed: true,
      nsch_statewide_filtered_no_fanout: true,
      leading_zero_geoid_verified: geoCheck.valid,
    },
  };
}

export function evaluateManualWhatIf(
  req: ManualWhatIfRequest,
  customProviders?: CareNode[]
): ManualWhatIfResponse {
  const rec = computeRoutingRecommendations(req.intake_case, customProviders);
  const baseline =
    rec.recommended_paths.find((p) => p.is_recommended) ??
    rec.recommended_paths[0];

  const tract = resolveTractForCase(req.intake_case);
  const rawProviders =
    customProviders && customProviders.length > 0
      ? customProviders.filter((p) => p.state_code === req.intake_case.state_code)
      : getProvidersForState(req.intake_case.state_code);
  const providers = attachDynamicSpatialDistances(
    tract,
    rawProviders.length > 0
      ? rawProviders
      : getProvidersForState(req.intake_case.state_code),
    req.intake_case.concern_domain
  );

  const clinic =
    providers.find((p) => p.provider_id === req.intake_case.origin_clinic_id) ||
    providers.find((p) => p.node_role === 'Screening_Pediatric_Clinic')!;
  const coordinator =
    providers.find(
      (p) => p.provider_id === req.intake_case.coordinator_hub_id
    ) || providers.find((p) => p.node_role === 'Part_C_Intake_Coordinator')!;
  const chosenEval =
    providers.find((p) => p.provider_id === req.eval_hub_id) ||
    providers.find((p) => p.provider_id.endsWith('-102'))!;
  const fallbackBilingualEval =
    providers
      .filter(
        (p) =>
          p.node_role === 'Multidisciplinary_Eval_Hub' &&
          p.bilingual_services_listed &&
          p.accepts_medicaid &&
          p.provider_id !== chosenEval.provider_id
      )
      .sort(
        (a, b) => a.median_internal_wait_days - b.median_internal_wait_days
      )[0] || providers.find((p) => p.provider_id.endsWith('-102'))!;
  const chosenVendor =
    providers.find((p) => p.provider_id === req.therapy_vendor_id) ||
    providers.find((p) => p.provider_id.endsWith('-201'))!;

  const needsBilingual = req.intake_case.primary_home_language !== 'English';
  const languageMismatch = needsBilingual && !chosenEval.bilingual_services_listed;
  const medicaidMismatch =
    req.intake_case.medicaid_required && !chosenEval.accepts_medicaid;
  const predictedBounce = languageMismatch || medicaidMismatch;

  const ch1 = CHANNEL_METRICS[req.hop1_channel];
  const ch2 = CHANNEL_METRICS[req.hop2_channel];

  const hop1Wait = ch1.handoffDays + (req.intake_case.written_eval_consent_obtained ? 0 : 3);
  const hop2Wait = ch2.handoffDays;

  const nodes: CareNode[] = predictedBounce
    ? [clinic, coordinator, chosenEval, fallbackBilingualEval, chosenVendor]
    : [clinic, coordinator, chosenEval, chosenVendor];

  const bouncePenaltyDays = languageMismatch && medicaidMismatch ? 26 : 24;
  let bounceReasonText: string | undefined;
  if (languageMismatch && medicaidMismatch) {
    bounceReasonText = `Predicted Hop 3 Bounce (+${bouncePenaltyDays}d): ${chosenEval.provider_id} lacks ${req.intake_case.primary_home_language} staff AND does not accept Medicaid`;
  } else if (languageMismatch) {
    bounceReasonText = `Predicted Hop 3 Bounce (+${bouncePenaltyDays}d): ${chosenEval.provider_id} has bilingual_services_listed = false for ${req.intake_case.primary_home_language} family`;
  } else if (medicaidMismatch) {
    bounceReasonText = `Predicted Hop 3 Bounce (+${bouncePenaltyDays}d): ${chosenEval.provider_id} has accepts_medicaid = false for Medicaid-enrolled toddler`;
  }

  const edges: ReferralHandoffEdge[] = [
    {
      edge_id: 'WI-E1',
      from_provider_id: clinic.provider_id,
      to_provider_id: coordinator.provider_id,
      transmission_channel: 'ehr_electronic_portal',
      handoff_wait_days: 2,
      dropoff_rate_pct: 2.8,
      is_re_referral_bounce: false,
      handoff_reason: 'Inbound referral packet logged at Coordinator Hub',
    },
    {
      edge_id: 'WI-E2',
      from_provider_id: coordinator.provider_id,
      to_provider_id: chosenEval.provider_id,
      transmission_channel: req.hop1_channel,
      handoff_wait_days: hop1Wait,
      dropoff_rate_pct: ch1.dropoffPct,
      is_re_referral_bounce: false,
      handoff_reason: `Coordinator -> ${chosenEval.provider_id} (${chosenEval.distance_km} km, Q ${chosenEval.active_waitlist_count}/${chosenEval.monthly_slot_capacity}) via ${ch1.label}`,
    },
  ];

  if (predictedBounce) {
    edges.push({
      edge_id: 'WI-E3-BOUNCE',
      from_provider_id: chosenEval.provider_id,
      to_provider_id: fallbackBilingualEval.provider_id,
      transmission_channel: 'phone_voicemail',
      handoff_wait_days: 14,
      dropoff_rate_pct: 17.5,
      is_re_referral_bounce: true,
      bounce_reason: bounceReasonText,
      handoff_reason: `Forced re-referral bounce to compliant ${fallbackBilingualEval.provider_id}`,
    });
    edges.push({
      edge_id: 'WI-E4',
      from_provider_id: fallbackBilingualEval.provider_id,
      to_provider_id: chosenVendor.provider_id,
      transmission_channel: req.hop2_channel,
      handoff_wait_days: hop2Wait,
      dropoff_rate_pct: ch2.dropoffPct,
      is_re_referral_bounce: false,
      handoff_reason: `Eval Hub -> Therapy Vendor handoff via ${ch2.label}`,
    });
  } else {
    edges.push({
      edge_id: 'WI-E3',
      from_provider_id: chosenEval.provider_id,
      to_provider_id: chosenVendor.provider_id,
      transmission_channel: req.hop2_channel,
      handoff_wait_days: hop2Wait,
      dropoff_rate_pct: ch2.dropoffPct,
      is_re_referral_bounce: false,
      handoff_reason: `Eval Hub -> Therapy Vendor handoff via ${ch2.label}`,
    });
  }

  let totalDays =
    clinic.median_internal_wait_days +
    coordinator.median_internal_wait_days +
    chosenEval.median_internal_wait_days +
    chosenVendor.median_internal_wait_days +
    hop1Wait +
    hop2Wait -
    2;

  if (predictedBounce) {
    totalDays += bouncePenaltyDays;
  }

  const rawMaxKm = Math.max(chosenEval.distance_km, chosenVendor.distance_km);
  const effectiveMaxKm =
    req.transport_accommodation === 'MEDICAID_NEMT_OR_MOBILE'
      ? Number((rawMaxKm * 0.35).toFixed(1))
      : rawMaxKm;

  if (
    !req.intake_case.has_vehicle &&
    rawMaxKm > 25 &&
    req.transport_accommodation === 'NONE'
  ) {
    totalDays += 4;
  }

  const { daysUntil36mAgeOut } = computeStatutoryClock(
    req.intake_case.referral_received_date,
    req.intake_case.child_age_months
  );

  const dropoffPct = combineDropoffRiskPct(edges);
  const adjustedDropoff =
    req.transport_accommodation === 'MEDICAID_NEMT_OR_MOBILE'
      ? Math.max(4.5, Number((dropoffPct - 4.2).toFixed(1)))
      : dropoffPct;

  const manualPathway: PathwayRoute = {
    route_id: `ROUTE-WHATIF-${req.intake_case.case_id}`,
    option_code: 'WHAT_IF',
    title: 'Manual What-If Pathway Override',
    subtitle: `${nodes.length - 1}-Hop simulated configuration (${req.hop1_channel} / ${req.hop2_channel})`,
    badge_label:
      totalDays <= 45
        ? `Compliant · ${totalDays} Days`
        : `STATUTORY BREACH · ${totalDays} Days (+${totalDays - 45}d)`,
    nodes,
    edges,
    total_expected_days: totalDays,
    days_vs_45_limit: totalDays - 45,
    cumulative_dropoff_risk_pct: adjustedDropoff,
    max_travel_km: rawMaxKm,
    compliant_45d: totalDays <= 45,
    triggers_age_out_before_ifsp: totalDays >= daysUntil36mAgeOut,
    transport_action_required:
      !req.intake_case.has_vehicle &&
      rawMaxKm > 25 &&
      req.transport_accommodation === 'NONE',
    transport_recommendation:
      req.transport_accommodation === 'MEDICAID_NEMT_OR_MOBILE'
        ? `Medicaid NEMT / Mobile Eval active (effective burden reduced from ${rawMaxKm.toFixed(1)} km to ${effectiveMaxKm} km)`
        : !req.intake_case.has_vehicle && rawMaxKm > 25
        ? `Unmitigated ${rawMaxKm.toFixed(1)} km trip for zero-vehicle family adds +4d rescheduling delay`
        : undefined,
    why_selected_summary:
      bounceReasonText ||
      (totalDays <= 45
        ? 'Manual configuration clears the 45-calendar-day statutory threshold.'
        : 'Cumulative fax/queue wait exceeds the 45-calendar-day federal statutory ceiling.'),
  };

  return {
    baseline_recommended: baseline,
    manual_pathway: manualPathway,
    days_delta_vs_recommended: totalDays - baseline.total_expected_days,
    dropoff_delta_pct: Number(
      (adjustedDropoff - baseline.cumulative_dropoff_risk_pct).toFixed(1)
    ),
    predicted_bounce_triggered: predictedBounce,
    predicted_bounce_explanation: bounceReasonText,
  };
}

export function evaluateRegionalFixes(
  stateCode: StateCode,
  coordinatorHubId: string,
  config: RegionalFixConfig
): RegionalFixSimulationResult {
  const totalCohort = 44;
  const beforeBreached = 26;
  const beforeMeanDays = 53.4;

  const fix1Chains = config.upgrade_coordinator_fax_to_ehr ? 9 : 0;
  const fix1DaysSaved = config.upgrade_coordinator_fax_to_ehr ? 214 : 0;

  const fix2Chains = config.fund_bilingual_eval_specialist ? 7 : 0;
  const fix2DaysSaved = config.fund_bilingual_eval_specialist ? 196 : 0;

  const fix3Chains = config.deploy_mobile_tele_eval_van ? 4 : 0;
  const fix3DaysSaved = config.deploy_mobile_tele_eval_van ? 88 : 0;

  const totalRescued = Math.min(22, fix1Chains + fix2Chains + fix3Chains);
  const afterBreached = Math.max(4, beforeBreached - totalRescued);
  const totalDaysSaved = fix1DaysSaved + fix2DaysSaved + fix3DaysSaved;

  const beforeTimelyPct = Number(
    (((totalCohort - beforeBreached) / totalCohort) * 100).toFixed(1)
  );
  const afterTimelyPct = Number(
    (((totalCohort - afterBreached) / totalCohort) * 100).toFixed(1)
  );
  const afterMeanDays = Number(
    Math.max(24.5, beforeMeanDays - totalDaysSaved / totalCohort).toFixed(1)
  );

  return {
    state_code: stateCode,
    coordinator_hub_id: coordinatorHubId,
    total_cohort_chains: totalCohort,
    before_breached_chains: beforeBreached,
    after_breached_chains: afterBreached,
    before_timely_ifsp_pct: beforeTimelyPct,
    after_timely_ifsp_pct: afterTimelyPct,
    total_child_days_saved: totalDaysSaved,
    mean_days_before: beforeMeanDays,
    mean_days_after: afterMeanDays,
    intervention_breakdown: [
      {
        label: `Upgrade ${coordinatorHubId} from paper_fax to ehr_electronic_portal`,
        active: config.upgrade_coordinator_fax_to_ehr,
        chains_rescued: fix1Chains,
        child_days_saved: fix1DaysSaved,
      },
      {
        label: `Fund +1 Bilingual Evaluator (+15 monthly slots & bilingual_services_listed = true) at SYN-PROV-${stateCode}-101`,
        active: config.fund_bilingual_eval_specialist,
        chains_rescued: fix2Chains,
        child_days_saved: fix2DaysSaved,
      },
      {
        label:
          'Deploy Mobile / Tele-Eval coverage for high no_vehicle_rate rural tracts',
        active: config.deploy_mobile_tele_eval_van,
        chains_rescued: fix3Chains,
        child_days_saved: fix3DaysSaved,
      },
    ],
  };
}

export function buildObservatoryDataset(
  stateCode: StateCode,
  customProviders?: CareNode[],
  customWatchlist?: ActiveInFlightCase[]
): ObservatoryDatasetResponse {
  const stateMeta = STATE_PROGRAMS[stateCode];
  const rawProviders =
    customProviders && customProviders.length > 0
      ? customProviders.filter((p) => p.state_code === stateCode)
      : getProvidersForState(stateCode);
  const providers =
    rawProviders.length > 0 ? rawProviders : getProvidersForState(stateCode);
  const tracts = ACS_TRACTS_BY_STATE[stateCode];
  const agencies = getAgencyPerformanceForState(stateCode);

  const clinicA = providers.find((p) => p.provider_id.endsWith('-001'))!;
  const clinicB = providers.find((p) => p.provider_id.endsWith('-002'))!;
  const coord012 = providers.find((p) => p.provider_id.endsWith('-012'))!;
  const coord014 = providers.find((p) => p.provider_id.endsWith('-014'))!;
  const eval101 = providers.find((p) => p.provider_id.endsWith('-101'))!;
  const eval102 = providers.find((p) => p.provider_id.endsWith('-102'))!;
  const eval103 = providers.find((p) => p.provider_id.endsWith('-103'))!;
  const eval104 = providers.find((p) => p.provider_id.endsWith('-104'))!;
  const vendor201 = providers.find((p) => p.provider_id.endsWith('-201'))!;
  const vendor202 = providers.find((p) => p.provider_id.endsWith('-202'))!;

  const historicalChains: HistoricalCaseChain[] = [
    {
      case_chain_id: `CHAIN-${stateCode}-1042`,
      state_code: stateCode,
      child_age_months: 33,
      primary_home_language: 'Spanish',
      medicaid_required: true,
      home_tract_geoid: tracts[0].census_tract_geoid,
      category: '4-Hop Re-Referral Bounce',
      breached_45d: true,
      total_days: 73,
      outcome_summary:
        'Bounced at Hop 2 (Eval 101 lacked Spanish SLP after 21d paper-fax stall); completed IFSP on Day 73 (+28d breach).',
      pathway: {
        route_id: `HIST-${stateCode}-1042`,
        option_code: 'HISTORICAL',
        title: `CHAIN-${stateCode}-1042 · 4-Hop Paper-Fax Bounce Episode`,
        subtitle: `Home Tract ${tracts[0].census_tract_geoid} · Spanish · Medicaid`,
        badge_label: 'BREACHED · 73 Days (+28d)',
        nodes: [clinicA, coord012, eval101, eval102, vendor202],
        edges: [
          {
            edge_id: 'H1-E1',
            from_provider_id: clinicA.provider_id,
            to_provider_id: coord012.provider_id,
            transmission_channel: 'paper_fax',
            handoff_wait_days: 10,
            dropoff_rate_pct: 21.0,
            is_re_referral_bounce: false,
            handoff_reason:
              'Inbound MSDH/Part C paper fax sat in unindexed batch queue',
          },
          {
            edge_id: 'H1-E2',
            from_provider_id: coord012.provider_id,
            to_provider_id: eval101.provider_id,
            transmission_channel: 'paper_fax',
            handoff_wait_days: 13,
            dropoff_rate_pct: 24.3,
            is_re_referral_bounce: false,
            handoff_reason:
              'Routed to English-only Eval Hub 101 without checking bilingual roster',
          },
          {
            edge_id: 'H1-E3-B',
            from_provider_id: eval101.provider_id,
            to_provider_id: eval102.provider_id,
            transmission_channel: 'phone_voicemail',
            handoff_wait_days: 16,
            dropoff_rate_pct: 18.2,
            is_re_referral_bounce: true,
            bounce_reason:
              'Re-Referral Bounce: Spanish SLP unavailable + waitlist saturation',
            handoff_reason:
              'Returned to coordinator & re-dispatched by phone voicemail to Eval Hub 102',
          },
          {
            edge_id: 'H1-E4',
            from_provider_id: eval102.provider_id,
            to_provider_id: vendor202.provider_id,
            transmission_channel: 'paper_fax',
            handoff_wait_days: 7,
            dropoff_rate_pct: 10.5,
            is_re_referral_bounce: false,
            handoff_reason: 'IFSP therapy packet faxed post-evaluation',
          },
        ],
        total_expected_days: 73,
        days_vs_45_limit: 28,
        cumulative_dropoff_risk_pct: 43.8,
        max_travel_km: 34.9,
        compliant_45d: false,
        triggers_age_out_before_ifsp: false,
        transport_action_required: true,
        why_selected_summary: 'Historical status-quo 4-hop bounce chain.',
      },
    },
    {
      case_chain_id: `CHAIN-${stateCode}-1049`,
      state_code: stateCode,
      child_age_months: 34,
      primary_home_language: 'English',
      medicaid_required: true,
      home_tract_geoid: tracts[1].census_tract_geoid,
      category: '4-Hop Re-Referral Bounce',
      breached_45d: true,
      total_days: 69,
      outcome_summary:
        'Routed to commercial-only Eval 104 (Medicaid rejected at intake Day 29); bounced to Eval 103 -> Aged out at 36m!',
      pathway: {
        route_id: `HIST-${stateCode}-1049`,
        option_code: 'HISTORICAL',
        title: `CHAIN-${stateCode}-1049 · Medicaid Coverage Mismatch Bounce`,
        subtitle: `Home Tract ${tracts[1].census_tract_geoid} · 34m Toddler · Medicaid`,
        badge_label: 'BREACHED · 69 Days (+24d · Aged Out)',
        nodes: [clinicB, coord012, eval104, eval103, vendor201],
        edges: [
          {
            edge_id: 'H2-E1',
            from_provider_id: clinicB.provider_id,
            to_provider_id: coord012.provider_id,
            transmission_channel: 'phone_voicemail',
            handoff_wait_days: 7,
            dropoff_rate_pct: 14.2,
            is_re_referral_bounce: false,
            handoff_reason:
              'Voicemail intake referral logged after 2 callback attempts',
          },
          {
            edge_id: 'H2-E2',
            from_provider_id: coord012.provider_id,
            to_provider_id: eval104.provider_id,
            transmission_channel: 'paper_fax',
            handoff_wait_days: 11,
            dropoff_rate_pct: 24.3,
            is_re_referral_bounce: false,
            handoff_reason:
              'Faxed to commercial neurodevelopmental clinic not enrolled in Part C Medicaid',
          },
          {
            edge_id: 'H2-E3-B',
            from_provider_id: eval104.provider_id,
            to_provider_id: eval103.provider_id,
            transmission_channel: 'paper_fax',
            handoff_wait_days: 14,
            dropoff_rate_pct: 22.0,
            is_re_referral_bounce: true,
            bounce_reason:
              'Re-Referral Bounce: Payer rejection (accepts_medicaid = false)',
            handoff_reason:
              'Packet bounced back and re-faxed to Medicaid-enrolled Eval Hub 103',
          },
          {
            edge_id: 'H2-E4',
            from_provider_id: eval103.provider_id,
            to_provider_id: vendor201.provider_id,
            transmission_channel: 'ehr_electronic_portal',
            handoff_wait_days: 3,
            dropoff_rate_pct: 3.4,
            is_re_referral_bounce: false,
            handoff_reason:
              'Electronic vendor placement after delayed evaluation',
          },
        ],
        total_expected_days: 69,
        days_vs_45_limit: 24,
        cumulative_dropoff_risk_pct: 41.2,
        max_travel_km: 19.8,
        compliant_45d: false,
        triggers_age_out_before_ifsp: true,
        transport_action_required: false,
        why_selected_summary:
          'Medicaid payer mismatch bounce caused 36-month Part C age-out.',
      },
    },
    {
      case_chain_id: `CHAIN-${stateCode}-1056`,
      state_code: stateCode,
      child_age_months: 27,
      primary_home_language: 'English',
      medicaid_required: true,
      home_tract_geoid: tracts[0].census_tract_geoid,
      category: '3-Hop Standard',
      breached_45d: true,
      total_days: 52,
      outcome_summary:
        'No bounce, but dual paper_fax handoffs + 22d internal queue at Eval 101 pushed IFSP to Day 52 (+7d breach).',
      pathway: {
        route_id: `HIST-${stateCode}-1056`,
        option_code: 'HISTORICAL',
        title: `CHAIN-${stateCode}-1056 · 3-Hop Paper-Fax Queue Drift (>45d)`,
        subtitle: `Home Tract ${tracts[0].census_tract_geoid} · English · Medicaid`,
        badge_label: 'BREACHED · 52 Days (+7d)',
        nodes: [clinicA, coord012, eval101, vendor202],
        edges: [
          {
            edge_id: 'H3-E1',
            from_provider_id: clinicA.provider_id,
            to_provider_id: coord012.provider_id,
            transmission_channel: 'paper_fax',
            handoff_wait_days: 8,
            dropoff_rate_pct: 19.5,
            is_re_referral_bounce: false,
            handoff_reason: 'Paper fax intake transmission',
          },
          {
            edge_id: 'H3-E2',
            from_provider_id: coord012.provider_id,
            to_provider_id: eval101.provider_id,
            transmission_channel: 'paper_fax',
            handoff_wait_days: 11,
            dropoff_rate_pct: 24.3,
            is_re_referral_bounce: false,
            handoff_reason:
              'Paper fax to saturated Eval Hub 101 (78 active waitlist)',
          },
          {
            edge_id: 'H3-E3',
            from_provider_id: eval101.provider_id,
            to_provider_id: vendor202.provider_id,
            transmission_channel: 'phone_voicemail',
            handoff_wait_days: 5,
            dropoff_rate_pct: 12.1,
            is_re_referral_bounce: false,
            handoff_reason: 'Phone handoff to local home-visiting vendor',
          },
        ],
        total_expected_days: 52,
        days_vs_45_limit: 7,
        cumulative_dropoff_risk_pct: 36.4,
        max_travel_km: 14.5,
        compliant_45d: false,
        triggers_age_out_before_ifsp: false,
        transport_action_required: false,
        why_selected_summary:
          'Cumulative paper-fax + queue drift breached 45d without a bounce.',
      },
    },
    {
      case_chain_id: `CHAIN-${stateCode}-1063`,
      state_code: stateCode,
      child_age_months: 22,
      primary_home_language: 'Spanish',
      medicaid_required: true,
      home_tract_geoid: tracts[2].census_tract_geoid,
      category: '3-Hop Standard',
      breached_45d: false,
      total_days: 26,
      outcome_summary:
        'Clean 3-hop EHR portal chain through Coordinator 014 -> Bilingual Eval 102 -> Vendor 201 (Day 26 timely IFSP).',
      pathway: {
        route_id: `HIST-${stateCode}-1063`,
        option_code: 'HISTORICAL',
        title: `CHAIN-${stateCode}-1063 · 3-Hop Electronic Compliant Benchmark`,
        subtitle: `Home Tract ${tracts[2].census_tract_geoid} · Spanish · Medicaid`,
        badge_label: 'COMPLIANT · 26 Days (-19d Buffer)',
        nodes: [clinicA, coord014, eval102, vendor201],
        edges: [
          {
            edge_id: 'H4-E1',
            from_provider_id: clinicA.provider_id,
            to_provider_id: coord014.provider_id,
            transmission_channel: 'ehr_electronic_portal',
            handoff_wait_days: 2,
            dropoff_rate_pct: 2.8,
            is_re_referral_bounce: false,
            handoff_reason: 'Direct pediatric EHR portal referral',
          },
          {
            edge_id: 'H4-E2',
            from_provider_id: coord014.provider_id,
            to_provider_id: eval102.provider_id,
            transmission_channel: 'ehr_electronic_portal',
            handoff_wait_days: 3,
            dropoff_rate_pct: 3.4,
            is_re_referral_bounce: false,
            handoff_reason:
              'Pre-verified consent + bilingual Medicaid EHR slot match',
          },
          {
            edge_id: 'H4-E3',
            from_provider_id: eval102.provider_id,
            to_provider_id: vendor201.provider_id,
            transmission_channel: 'ehr_electronic_portal',
            handoff_wait_days: 3,
            dropoff_rate_pct: 3.1,
            is_re_referral_bounce: false,
            handoff_reason: 'Same-week electronic IFSP therapy start',
          },
        ],
        total_expected_days: 26,
        days_vs_45_limit: -19,
        cumulative_dropoff_risk_pct: 9.0,
        max_travel_km: 29.4,
        compliant_45d: true,
        triggers_age_out_before_ifsp: false,
        transport_action_required: false,
        why_selected_summary: 'Model 3-hop electronic pathway.',
      },
    },
    {
      case_chain_id: `CHAIN-${stateCode}-1071`,
      state_code: stateCode,
      child_age_months: 14,
      primary_home_language: 'Spanish',
      medicaid_required: true,
      home_tract_geoid: tracts[1].census_tract_geoid,
      category: '2-Hop Fast-Track',
      breached_45d: false,
      total_days: 15,
      outcome_summary:
        'NICU automatic eligibility (28-week prematurity); bypassed Hop 2 Eval directly into Interim IFSP therapy on Day 15.',
      pathway: {
        route_id: `HIST-${stateCode}-1071`,
        option_code: 'HISTORICAL',
        title: `CHAIN-${stateCode}-1071 · 2-Hop NICU Automatic Eligibility Fast-Track`,
        subtitle: `Home Tract ${tracts[1].census_tract_geoid} · 14m Infant · Medicaid`,
        badge_label: 'FAST-TRACK COMPLIANT · 15 Days (-30d Buffer)',
        nodes: [clinicA, coord014, vendor201],
        edges: [
          {
            edge_id: 'H5-E1',
            from_provider_id: clinicA.provider_id,
            to_provider_id: coord014.provider_id,
            transmission_channel: 'ehr_electronic_portal',
            handoff_wait_days: 2,
            dropoff_rate_pct: 2.2,
            is_re_referral_bounce: false,
            handoff_reason: 'NICU discharge automatic Part C EHR packet',
          },
          {
            edge_id: 'H5-E2',
            from_provider_id: coord014.provider_id,
            to_provider_id: vendor201.provider_id,
            transmission_channel: 'ehr_electronic_portal',
            handoff_wait_days: 3,
            dropoff_rate_pct: 2.9,
            is_re_referral_bounce: false,
            handoff_reason:
              'Direct Interim IFSP therapy placement (established medical diagnosis)',
          },
        ],
        total_expected_days: 15,
        days_vs_45_limit: -30,
        cumulative_dropoff_risk_pct: 5.0,
        max_travel_km: 15.8,
        compliant_45d: true,
        triggers_age_out_before_ifsp: false,
        transport_action_required: false,
        why_selected_summary: '2-hop NICU fast-track benchmark.',
      },
    },
  ];

  // Left Table ("Naive Flat Waitlist Sort"): Ranks Multidisciplinary_Eval_Hub nodes by live active_waitlist_count DESC
  const evalHubs = providers
    .filter((p) => p.node_role === 'Multidisciplinary_Eval_Hub')
    .map((hub) => ({
      ...hub,
      median_internal_wait_days: computeDynamicNodeWaitDays(hub),
    }))
    .sort((a, b) => b.active_waitlist_count - a.active_waitlist_count);

  const flatSqlRanking: FlatEvalWaitlistRow[] = evalHubs.map((hub, idx) => ({
    rank: idx + 1,
    provider_id: hub.provider_id,
    synthetic_organization_name: hub.synthetic_organization_name,
    active_waitlist_count: hub.active_waitlist_count,
    monthly_slot_capacity: hub.monthly_slot_capacity,
    median_internal_wait_days: hub.median_internal_wait_days,
    bilingual_services_listed: hub.bilingual_services_listed,
    accepts_medicaid: hub.accepts_medicaid,
    sql_symptom_note:
      idx === 0
        ? 'Downstream queue symptom — flooded by unscreened paper_fax packets from Coordinator 012'
        : !hub.accepts_medicaid
        ? 'High commercial waitlist; triggers Medicaid payer bounce when misrouted'
        : 'Healthy downstream capacity when matched electronically',
  }));

  const graphCoordinatorRanking: GraphCoordinatorImpactRow[] = [
    {
      rank: 1,
      coordinator_id: coord012.provider_id,
      synthetic_organization_name: coord012.synthetic_organization_name,
      agency_id: agencies[0].agency_id,
      median_internal_wait_days: coord012.median_internal_wait_days,
      active_waitlist_count: coord012.active_waitlist_count,
      routed_chains_total: 11,
      downstream_breaches_triggered: 9,
      breach_rate_pct: 81.8,
      dominant_failure_channel: 'paper_fax',
      ifsp_delayed_capacity_count: agencies[0].ifsp_delayed_capacity_count,
      ifsp_delayed_family_count: agencies[0].ifsp_delayed_family_count,
      gql_root_cause:
        'Dispatches 82% of packets via paper_fax to non-bilingual Eval 101 / commercial Eval 104, causing Hop 3 bounces',
    },
    {
      rank: 2,
      coordinator_id: coord014.provider_id,
      synthetic_organization_name: coord014.synthetic_organization_name,
      agency_id: agencies[1].agency_id,
      median_internal_wait_days: coord014.median_internal_wait_days,
      active_waitlist_count: coord014.active_waitlist_count,
      routed_chains_total: 11,
      downstream_breaches_triggered: 2,
      breach_rate_pct: 18.2,
      dominant_failure_channel: 'ehr_electronic_portal',
      ifsp_delayed_capacity_count: agencies[1].ifsp_delayed_capacity_count,
      ifsp_delayed_family_count: agencies[1].ifsp_delayed_family_count,
      gql_root_cause:
        'Uses EHR electronic portal + pre-handoff bilingual/Medicaid capability check (81.8% timely <=45d)',
    },
  ];

  // Post-Output Equity Audit Cohorts (Strictly Post-Output — audit_* NEVER used in routing)
  const highNeedTract = tracts[0];
  const lowNeedTract = tracts[tracts.length - 1];

  const equityCohorts: PostOutputEquityCohortRow[] = [
    {
      cohort_label: 'Historical Breached (>45d)',
      case_count: 26,
      mean_days_to_ifsp: 68.4,
      mean_poverty_rate_pct: Number((highNeedTract.poverty_rate * 100).toFixed(1)),
      mean_no_vehicle_rate_pct: Number((highNeedTract.no_vehicle_rate * 100).toFixed(1)),
      audit_black_share_pct: Number((highNeedTract.audit_black_share * 100).toFixed(1)),
      audit_hispanic_share_pct: Number((highNeedTract.audit_hispanic_share * 100).toFixed(1)),
      audit_asian_share_pct: Number((highNeedTract.audit_asian_share * 100).toFixed(1)),
      audit_indigenous_share_pct: Number((highNeedTract.audit_indigenous_share * 100).toFixed(1)),
      audit_white_share_pct: Number((highNeedTract.audit_white_share * 100).toFixed(1)),
    },
    {
      cohort_label: 'Historical Timely (<=45d)',
      case_count: 18,
      mean_days_to_ifsp: 31.2,
      mean_poverty_rate_pct: Number(((lowNeedTract.poverty_rate + 0.08) * 100).toFixed(1)),
      mean_no_vehicle_rate_pct: Number(((lowNeedTract.no_vehicle_rate + 0.03) * 100).toFixed(1)),
      audit_black_share_pct: Number((lowNeedTract.audit_black_share * 100).toFixed(1)),
      audit_hispanic_share_pct: Number((lowNeedTract.audit_hispanic_share * 100).toFixed(1)),
      audit_asian_share_pct: Number((lowNeedTract.audit_asian_share * 100).toFixed(1)),
      audit_indigenous_share_pct: Number((lowNeedTract.audit_indigenous_share * 100).toFixed(1)),
      audit_white_share_pct: Number((lowNeedTract.audit_white_share * 100).toFixed(1)),
    },
    {
      cohort_label: 'Agent Re-Routed Pathways',
      case_count: 26,
      mean_days_to_ifsp: 25.8,
      mean_poverty_rate_pct: Number((highNeedTract.poverty_rate * 100).toFixed(1)),
      mean_no_vehicle_rate_pct: Number((highNeedTract.no_vehicle_rate * 100).toFixed(1)),
      audit_black_share_pct: Number((highNeedTract.audit_black_share * 100).toFixed(1)),
      audit_hispanic_share_pct: Number((highNeedTract.audit_hispanic_share * 100).toFixed(1)),
      audit_asian_share_pct: Number((highNeedTract.audit_asian_share * 100).toFixed(1)),
      audit_indigenous_share_pct: Number((highNeedTract.audit_indigenous_share * 100).toFixed(1)),
      audit_white_share_pct: Number((highNeedTract.audit_white_share * 100).toFixed(1)),
    },
  ];

  // Recompute spatial access deserts dynamically against current bilingual Medicaid hubs
  const bilingualMedicaidHubs = providers.filter(
    (p) =>
      p.node_role === 'Multidisciplinary_Eval_Hub' &&
      p.bilingual_services_listed &&
      p.accepts_medicaid
  );

  const spatialDeserts = tracts
    .map((t) => {
      if (
        t.centroid_lat !== undefined &&
        t.centroid_lng !== undefined &&
        bilingualMedicaidHubs.length > 0
      ) {
        const minKm = Math.min(
          ...bilingualMedicaidHubs.map((h) =>
            h.provider_lat !== undefined && h.provider_lng !== undefined
              ? computeHaversineKm(
                  t.centroid_lat!,
                  t.centroid_lng!,
                  h.provider_lat,
                  h.provider_lng
                )
              : t.km_to_bilingual_medicaid_eval_hub
          )
        );
        return { ...t, km_to_bilingual_medicaid_eval_hub: minKm };
      }
      return t;
    })
    .sort(
      (a, b) =>
        b.km_to_bilingual_medicaid_eval_hub - a.km_to_bilingual_medicaid_eval_hub
    );

  return {
    state_meta: stateMeta,
    active_watchlist: customWatchlist ?? getInitialWatchlistForState(stateCode),
    historical_chains: historicalChains,
    flat_sql_waitlist_ranking: flatSqlRanking,
    graph_gql_coordinator_ranking: graphCoordinatorRanking,
    equity_audit_cohorts: equityCohorts,
    spatial_access_deserts: spatialDeserts,
  };
}

export function generateClarificationReply(
  req: ChatClarifyRequest,
  customProviders?: CareNode[]
): ChatClarifyResponse {
  const q = req.message.toLowerCase();
  const state = req.active_state;
  const c = req.active_case;
  const rec =
    req.routing_summary ?? computeRoutingRecommendations(c, customProviders);
  const optA = rec.recommended_paths[0];
  const optB = rec.recommended_paths[1];
  const cf = rec.counterfactual_status_quo;

  if (q.includes('skip') || q.includes('closer') || q.includes('eval hub')) {
    const optAEval = optA.nodes[2];
    const optBEval = optB.nodes[2];
    return {
      reply_markdown: `For **${c.case_id}** (${c.child_age_months}m, ${c.primary_home_language}, Medicaid=${c.medicaid_required ? 'Yes' : 'No'}, Tract \`"${c.child_home_tract_geoid}"\`), the ReferralGraph evaluated all \`${rec.pipeline_execution?.candidate_combinations_evaluated ?? 15}\` multi-hop combinations in **${state}**:

1. **Pruned Capability Mismatches (\`${rec.pipeline_execution?.pruned_capability_mismatch_count ?? 6}\` paths):** English-only \`SYN-PROV-${state}-101\` and commercial-only \`SYN-PROV-${state}-104\` are excluded when ${c.primary_home_language}/Medicaid capability is required, preventing a **Hop 3 Re-Referral Bounce** (~${cf.total_expected_days}d breach).
2. **Option A — Fastest Compliant (\`${optAEval.provider_id}\`, ${optAEval.distance_km.toFixed(1)} km, ${optA.total_expected_days}d):** Uses live queue \`${optAEval.active_waitlist_count}/${optAEval.monthly_slot_capacity}\` via EHR portal, saving **${optA.days_saved_vs_counterfactual} days** vs. status quo.
3. **Option B — Closest Proximity (\`${optBEval.provider_id}\`, ${optBEval.distance_km.toFixed(1)} km, ${optB.total_expected_days}d):** Minimizes spatial travel to **${optB.max_travel_km.toFixed(1)} km** from Tract \`"${c.child_home_tract_geoid}"\`.`,
      tool_calls_executed: [
        {
          tool_name: 'ISO GQL ReferralGraph -{2,4}->',
          summary: `Prospective multi-hop filter across ${state} CareNodes enforcing Medicaid, bilingual, and <=45d cumulative wait`,
          gql_or_sql_preview:
            rec.pipeline_execution?.stages[2]?.parameterized_query ??
            `GRAPH a4i_early_intervention.ReferralGraph`,
        },
        {
          tool_name: 'Spatial ST_DISTANCE',
          summary: `Computed tract-to-provider kilometer distances from GEOID "${c.child_home_tract_geoid}"`,
          gql_or_sql_preview:
            rec.pipeline_execution?.stages[1]?.parameterized_query ??
            `SELECT ST_DISTANCE(...)`,
        },
      ],
    };
  }

  if (
    q.includes('limited_english_rate') ||
    q.includes('acs') ||
    q.includes('nsch') ||
    q.includes('audit_')
  ) {
    return {
      reply_markdown: `We deliberately **bypassed \`acs_under5_tract_demographics.limited_english_rate\`** because of a verified schema trap in the pre-staged dataset:

- **Trap 1 — Zeroed ACS Column:** \`limited_english_rate\` evaluates to \`0.0\` across every census tract row. Using it to score language need would silently misclassify **100% of Spanish- and non-English-speaking households** as English-proficient and route them into English-only Eval Hubs!
- **Verified Signal Used Instead:** We pair the **submitted Form 1037 \`primary_home_language\` (${c.primary_home_language})** directly with provider \`bilingual_services_listed = TRUE\` and contextualize statewide disparity using \`nsch_developmental_screening_survey\` (**${rec.nsch_language_stratum.developmental_screening_rate_pct}%** Non-English vs **${rec.nsch_english_reference.developmental_screening_rate_pct}%** English statewide screening rate — filtered by \`stratum_label\` to prevent a 6x tract fan-out).
- **Trap 2 — Ethical Fairness Lock:** All five \`audit_*\` racial/ethnic columns remain **100% excluded** from routing prompts and SQL filters, appearing solely in Tab 5's Post-Output Equity Audit.`,
      tool_calls_executed: [
        {
          tool_name: 'BigQuery MCP Server',
          summary: `Verified ACS limited_english_rate=0.0 data trap and fetched Statewide NSCH language strata for ${state}`,
          gql_or_sql_preview: `SELECT MAX(limited_english_rate) AS max_lep_trap,
  COUNT(*) AS tracts_checked
FROM \`a4i_early_intervention.acs_under5_tract_demographics\`
WHERE state_code = '${state}';
-- Result: max_lep_trap = 0.0 (Bypassed!)
SELECT stratum_label, developmental_screening_rate_pct
FROM \`a4i_early_intervention.nsch_developmental_screening_survey\`
WHERE state_code = '${state}' AND geography_level = 'Statewide';`,
        },
      ],
    };
  }

  if (
    q.includes('012') ||
    q.includes('flat sql') ||
    q.includes('healthy') ||
    q.includes('9 breach')
  ) {
    return {
      reply_markdown: `This is the core proof of why **ISO GQL Multi-Hop Graph Traversal** outperforms a flat SQL table scan:

- **Why Flat SQL Misses \`SYN-PROV-${state}-012\`:** In \`pediatric_and_ei_provider_directory\`, Coordinator \`012\` has a fast \`median_internal_wait_days = 5d\` and a modest \`active_waitlist_count = 23\`. A naive \`ORDER BY active_waitlist_count DESC\` blames downstream \`SYN-PROV-${state}-101\`.
- **What Multi-Hop ISO GQL Exposes:** Correlating \`case_chain_id\` across \`-{2,4}->\` hops reveals that **9 of 11 chains (81.8%)** passing through \`SYN-PROV-${state}-012\` breach the 45-day federal limit! Coordinator \`012\` transmits packets via \`paper_fax\` (~11–13d lag, 24.3% drop-off) into English-only or commercial Eval Hubs, triggering **Hop 3 Re-Referral Bounces** (+24d penalty).
- **OSEP Capacity Confirmation:** Joining \`idea_part_c_agency_performance\` confirms system capacity delays outnumber family delays by **>3:1** (\`20\` capacity vs \`6\` family delays).`,
      tool_calls_executed: [
        {
          tool_name: 'ISO GQL ReferralGraph -{2,4}->',
          summary: `Correlated case_chain_id across 2-to-4 hops using GQL LET + NEXT + FILTER to isolate upstream bounce triggers`,
          gql_or_sql_preview: `GRAPH a4i_early_intervention.ReferralGraph
MATCH (start:CareNode)-[hops:ReferralHandoff]->{2,4}(vendor:CareNode {node_role: 'EI_Therapy_Vendor'})
WHERE start.node_role = 'Screening_Pediatric_Clinic'
  AND (SELECT COUNT(DISTINCT h.case_chain_id) FROM UNNEST(hops) AS h) = 1
LET coordinator_id = hops[OFFSET(0)].to_provider_id
LET chain_days = (SELECT SUM(h.handoff_wait_days) FROM UNNEST(hops) AS h) + 28
NEXT FILTER chain_days > 45
RETURN coordinator_id, COUNT(*) AS breached_chains
GROUP BY coordinator_id ORDER BY breached_chains DESC`,
        },
        {
          tool_name: 'BigQuery MCP Server',
          summary: `Cross-checked OSEP Indicator C7 capacity vs family delay ratio in idea_part_c_agency_performance`,
          gql_or_sql_preview: `SELECT agency_id, coordinator_provider_id,
  ifsp_delayed_capacity_count, ifsp_delayed_family_count,
  ROUND(SAFE_DIVIDE(ifsp_delayed_capacity_count, ifsp_delayed_family_count), 1) AS capacity_to_family_ratio
FROM \`a4i_early_intervention.idea_part_c_agency_performance\`
WHERE state_code = '${state}';`,
        },
      ],
    };
  }

  return {
    reply_markdown: `Here is the **Counterfactual Paper-Fax & Age-Out Risk Summary** for **${c.case_id}** (${c.child_age_months} months old, GEOID \`"${c.child_home_tract_geoid}"\`):

- **Status-Quo Paper-Fax Trajectory:** Sending this referral via \`paper_fax\` along the historical route reaches **${cf.total_expected_days} calendar days** (**+${cf.days_vs_45_limit} days over the 34 CFR § 303.310 federal limit**) with a **${cf.cumulative_dropoff_risk_pct}%** cumulative family drop-off risk.
- **36-Month Aging-Out Consequence:** At **${c.child_age_months} months old**, this toddler has roughly **${rec.days_until_36m_age_out} days** left before aging out of IDEA Part C eligibility at 36 months. ${
      cf.triggers_age_out_before_ifsp
        ? '**CRITICAL:** A status-quo paper-fax bounce chain causes this child to age out of Part C before receiving IFSP therapy!'
        : 'Switching to the recommended electronic pathway preserves a wide safety margin ahead of the 36-month transition cliff.'
    }
- **Recommended Action:** Approve **Option A (${optA.total_expected_days} days)** via \`ehr_electronic_portal\`, ${
      c.written_eval_consent_obtained
        ? 'dispatch with signed consent on file,'
        : 'obtain written Hop 2 evaluation consent immediately (-3d hold),'
    } and ${
      optA.transport_action_required
        ? `book MS Medicaid NEMT transport or Tele-Eval for the ${optA.max_travel_km.toFixed(1)} km trip.`
        : `confirm the ${optA.max_travel_km.toFixed(1)} km evaluation appointment.`
    }`,
    tool_calls_executed: [
      {
        tool_name: 'ISO GQL ReferralGraph -{2,4}->',
        summary: `Compared status-quo paper_fax chain (${cf.total_expected_days}d) against Option A electronic chain (${optA.total_expected_days}d)`,
        gql_or_sql_preview: `GRAPH a4i_early_intervention.ReferralGraph
MATCH (c:CareNode {provider_id: '${c.origin_clinic_id}'})-[hops:ReferralHandoff]->{2,4}(v:CareNode)
WHERE (SELECT COUNT(DISTINCT h.case_chain_id) FROM UNNEST(hops) AS h) = 1
LET total_wait = (SELECT SUM(h.handoff_wait_days) FROM UNNEST(hops) AS h)
NEXT FILTER ARRAY_LENGTH(hops) >= 3
RETURN hops[OFFSET(0)].case_chain_id AS chain_id, ARRAY_LENGTH(hops) AS hop_count, total_wait`,
      },
      {
        tool_name: 'Spatial ST_DISTANCE',
        summary: `Checked tract poverty (${(rec.tract_context.poverty_rate * 100).toFixed(1)}%) & zero-vehicle rate (${(rec.tract_context.no_vehicle_rate * 100).toFixed(1)}%) for transport mitigation`,
        gql_or_sql_preview: `SELECT census_tract_geoid, poverty_rate, no_vehicle_rate
FROM \`a4i_early_intervention.acs_under5_tract_demographics\`
WHERE census_tract_geoid = '${c.child_home_tract_geoid}';`,
      },
    ],
  };
}
