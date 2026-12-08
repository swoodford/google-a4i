import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Car,
  CheckCircle2,
  Clock,
  FileCheck2,
  FilePlus2,
  FileText,
  Lock,
  Send,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  CanonicalIntakeCase,
  CareNode,
  ConcernDomain,
  HomeLanguage,
  MsdhForm1037SubmissionReceipt,
  RoutingRecommendationResponse,
  SampleFormPreset,
  TransmissionChannel,
} from '../types/domain';
import {
  ACS_TRACTS_BY_STATE,
  getProvidersForState,
  SAMPLE_FORM_PRESETS,
  STATE_PROGRAMS,
} from '../data/mockMultiStateData';
import {
  formatOfficialMsdhForm1037Packet,
  parseRawIntakeForm,
  submitMsdhForm1037,
} from '../services/api';
import { validateLeadingZeroStringIds } from '../utils/graphEngine';

interface Tab1IntakeReadinessProps {
  activeCase: CanonicalIntakeCase;
  routingData: RoutingRecommendationResponse;
  liveProviders?: CareNode[];
  submittedReceipts: MsdhForm1037SubmissionReceipt[];
  onApplyPreset: (preset: SampleFormPreset) => void;
  onUpdateCase: (updated: CanonicalIntakeCase) => void;
  onForm1037Submitted: (receipt: MsdhForm1037SubmissionReceipt) => void;
}

const CONCERN_DOMAINS: ConcernDomain[] = [
  'Expressive Speech/Language',
  'Social-Communication / Autism Screen',
  'Gross/Fine Motor & Speech Delay',
  'Global Developmental Delay / NICU Follow-Up',
  'Feeding & Adaptive Milestones',
];

const LANGUAGES: HomeLanguage[] = [
  'Spanish',
  'English',
  'Vietnamese',
  'Cantonese',
  'Arabic',
];

const MS_COUNTY_BY_TRACT: Record<string, string> = {
  '28011950100': 'Bolivar County (Cleveland / Rural Delta)',
  '28049001800': 'Hinds County (West Jackson Metro)',
  '28053950200': 'Humphreys County (Belzoni / Lower Delta)',
  '28083950300': 'Leflore County (Greenwood / Central Delta)',
  '28151000600': 'Washington County (Greenville / River Delta)',
  '28089030104': 'Madison County (North Jackson Suburban)',
};

const MS_COUNTIES = [
  'Bolivar County (Cleveland / Rural Delta)',
  'Hinds County (West Jackson Metro)',
  'Humphreys County (Belzoni / Lower Delta)',
  'Leflore County (Greenwood / Central Delta)',
  'Washington County (Greenville / River Delta)',
  'Madison County (North Jackson Suburban)',
];

const RANDOM_MS_CANDIDATES: {
  initials: string;
  age: number;
  geoid: string;
  clinicId: string;
  hubId: string;
  clinician: string;
  domain: ConcernDomain;
  notes: string;
  lang: HomeLanguage;
  medicaid: boolean;
  vehicle: boolean;
  consent: boolean;
  fastTrack: boolean;
  channel: TransmissionChannel;
}[] = [
  {
    initials: 'Camila V.',
    age: 31,
    geoid: '28049001800',
    clinicId: 'SYN-PROV-MS-002',
    hubId: 'SYN-PROV-MS-014',
    clinician: 'Dr. Marcus Holloway, MD — Jackson Metro Pediatrics',
    domain: 'Expressive Speech/Language',
    notes: 'ASQ-3 Communication score 15/60 at 31m checkup; bilingual Spanish household in West Jackson.',
    lang: 'Spanish',
    medicaid: true,
    vehicle: true,
    consent: true,
    fastTrack: false,
    channel: 'ehr_electronic_portal',
  },
  {
    initials: 'Elijah T.',
    age: 34,
    geoid: '28151000600',
    clinicId: 'SYN-PROV-MS-003',
    hubId: 'SYN-PROV-MS-012',
    clinician: 'Dr. Priya Nair, DO — River Delta Child Health',
    domain: 'Social-Communication / Autism Screen',
    notes: 'M-CHAT-R/F positive (9/20) at 34m; urgent 36-month Part C age-out window in Greenville Delta.',
    lang: 'English',
    medicaid: true,
    vehicle: false,
    consent: false,
    fastTrack: false,
    channel: 'paper_fax',
  },
  {
    initials: 'Linh N.',
    age: 23,
    geoid: '28089030104',
    clinicId: 'SYN-PROV-MS-002',
    hubId: 'SYN-PROV-MS-014',
    clinician: 'Dr. Sarah Jenkins, NP — Central MS Developmental Screening',
    domain: 'Gross/Fine Motor & Speech Delay',
    notes: 'Delayed independent walking and <5 words at 23m; commercial coverage in North Jackson.',
    lang: 'Vietnamese',
    medicaid: false,
    vehicle: true,
    consent: true,
    fastTrack: false,
    channel: 'ehr_electronic_portal',
  },
  {
    initials: 'Sofia M.',
    age: 15,
    geoid: '28083950300',
    clinicId: 'SYN-PROV-MS-001',
    hubId: 'SYN-PROV-MS-012',
    clinician: 'Dr. Angela Vance, MD — Delta NICU Follow-Up Clinic',
    domain: 'Global Developmental Delay / NICU Follow-Up',
    notes: '27-week premature NICU discharge (1,080g birthweight); automatic Part C medical eligibility attached.',
    lang: 'Spanish',
    medicaid: true,
    vehicle: false,
    consent: true,
    fastTrack: true,
    channel: 'ehr_electronic_portal',
  },
  {
    initials: 'Micah B.',
    age: 29,
    geoid: '28053950200',
    clinicId: 'SYN-PROV-MS-001',
    hubId: 'SYN-PROV-MS-012',
    clinician: 'Dr. Darnell Brooks, MD — Humphreys Rural Health',
    domain: 'Feeding & Adaptive Milestones',
    notes: 'Oral-motor feeding aversion and expressive language delay on ASQ-3; zero weekday household vehicle.',
    lang: 'English',
    medicaid: true,
    vehicle: false,
    consent: false,
    fastTrack: false,
    channel: 'phone_voicemail',
  },
];

function extractChildShortName(displayLabel: string): string {
  const match = displayLabel.match(/\(([^,)]+)/);
  if (match && match[1]) {
    return match[1].trim();
  }
  return displayLabel;
}

function defaultScreeningNotesForCase(c: CanonicalIntakeCase): string {
  if (c.case_id === 'MS1037-2026-002') {
    return 'Positive M-CHAT-R/F (score 8/20) at 34-month visit; limited joint attention and 2-word phrases.';
  }
  if (c.case_id === 'MS1037-2026-003') {
    return '28-week NICU graduate (VLBW); ASQ-3 below cutoff in gross motor and expressive communication at 18m.';
  }
  return 'ASQ-3 Communication score below 2 SD cutoff at well-child checkup (<10 expressive words).';
}

export const Tab1IntakeReadiness: React.FC<Tab1IntakeReadinessProps> = ({
  activeCase,
  routingData,
  liveProviders,
  submittedReceipts,
  onApplyPreset,
  onUpdateCase,
  onForm1037Submitted,
}) => {
  const stateMeta = STATE_PROGRAMS.MS;
  const msProviders =
    liveProviders && liveProviders.length > 0
      ? liveProviders
      : getProvidersForState('MS');
  const clinics = msProviders.filter(
    (p) => p.node_role === 'Screening_Pediatric_Clinic'
  );
  const coordinatorHubs = msProviders.filter(
    (p) => p.node_role === 'Part_C_Intake_Coordinator'
  );
  const msTracts = ACS_TRACTS_BY_STATE.MS;
  const [randomCursor, setRandomCursor] = useState<number>(0);

  const [formViewMode, setFormViewMode] = useState<'FORM_1037' | 'PACKET_PREVIEW'>(
    'FORM_1037'
  );
  const [isBlankDraft, setIsBlankDraft] = useState(false);

  // Structured MSDH Form 1037 draft fields
  const [trackingId, setTrackingId] = useState<string>(activeCase.case_id);
  const [childInitials, setChildInitials] = useState<string>(() =>
    extractChildShortName(activeCase.child_Display_Label)
  );
  const [childDob, setChildDob] = useState<string>('2024-04-08');
  const [ageInput, setAgeInput] = useState<string>(
    String(activeCase.child_age_months)
  );
  const [msCounty, setMsCounty] = useState<string>(
    MS_COUNTY_BY_TRACT[activeCase.child_home_tract_geoid] ?? MS_COUNTIES[0]
  );
  const [tractGeoid, setTractGeoid] = useState<string>(
    activeCase.child_home_tract_geoid
  );
  const [originClinicId, setOriginClinicId] = useState<string>(
    activeCase.origin_clinic_id
  );
  const [referringClinician, setReferringClinician] = useState<string>(
    'Dr. Angela Vance, MD — Pediatric Primary Care'
  );
  const [coordinatorHubId, setCoordinatorHubId] = useState<string>(
    activeCase.coordinator_hub_id
  );
  const [inboundChannel, setInboundChannel] = useState<TransmissionChannel>(
    activeCase.inbound_channel
  );
  const [referralDate, setReferralDate] = useState<string>(
    activeCase.referral_received_date
  );
  const [concernDomain, setConcernDomain] = useState<ConcernDomain>(
    activeCase.concern_domain
  );
  const [screeningNotes, setScreeningNotes] = useState<string>(() =>
    defaultScreeningNotesForCase(activeCase)
  );
  const [qualifyingFastTrack, setQualifyingFastTrack] = useState<boolean>(
    activeCase.qualifying_medical_fast_track
  );
  const [homeLanguage, setHomeLanguage] = useState<HomeLanguage>(
    activeCase.primary_home_language
  );
  const [interpreterRequired, setInterpreterRequired] = useState<boolean>(
    activeCase.primary_home_language !== 'English'
  );
  const [medicaidRequired, setMedicaidRequired] = useState<boolean>(
    activeCase.medicaid_required
  );
  const [medicaidVerified, setMedicaidVerified] = useState<boolean>(true);
  const [hasVehicle, setHasVehicle] = useState<boolean>(activeCase.has_vehicle);
  const [writtenConsent, setWrittenConsent] = useState<boolean>(
    activeCase.written_eval_consent_obtained
  );

  const [rawPacketText, setRawPacketText] = useState<string>(
    activeCase.raw_referral_form_text
  );
  const [isParsingFax, setIsParsingFax] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  // Sync draft form whenever activeCase is switched externally (e.g., preset button or coordinator hub change)
  useEffect(() => {
    if (isBlankDraft) return;
    setTrackingId(activeCase.case_id);
    setChildInitials(extractChildShortName(activeCase.child_Display_Label));
    setAgeInput(String(activeCase.child_age_months));
    setMsCounty(
      MS_COUNTY_BY_TRACT[activeCase.child_home_tract_geoid] ?? MS_COUNTIES[0]
    );
    setTractGeoid(activeCase.child_home_tract_geoid);
    setOriginClinicId(activeCase.origin_clinic_id);
    setCoordinatorHubId(activeCase.coordinator_hub_id);
    setInboundChannel(activeCase.inbound_channel);
    setReferralDate(activeCase.referral_received_date);
    setConcernDomain(activeCase.concern_domain);
    setScreeningNotes(defaultScreeningNotesForCase(activeCase));
    setQualifyingFastTrack(activeCase.qualifying_medical_fast_track);
    setHomeLanguage(activeCase.primary_home_language);
    setInterpreterRequired(activeCase.primary_home_language !== 'English');
    setMedicaidRequired(activeCase.medicaid_required);
    setHasVehicle(activeCase.has_vehicle);
    setWrittenConsent(activeCase.written_eval_consent_obtained);
    setRawPacketText(activeCase.raw_referral_form_text);
  }, [activeCase, isBlankDraft]);

  const parsedAgeNumber =
    ageInput.trim() === '' ? Number.NaN : Number(ageInput.trim());
  const isAgeValid =
    Number.isInteger(parsedAgeNumber) &&
    parsedAgeNumber >= 0 &&
    parsedAgeNumber <= 35;

  const geoidCheck = validateLeadingZeroStringIds('MS', tractGeoid);

  // Live preview update for right-side statutory clock & tract context when valid edits occur
  const pushLiveDraftToActiveCase = (overrides?: Partial<CanonicalIntakeCase>) => {
    const nextGeoid = overrides?.child_home_tract_geoid ?? tractGeoid;
    const nextAge =
      overrides?.child_age_months ??
      (isAgeValid ? parsedAgeNumber : activeCase.child_age_months);

    if (validateLeadingZeroStringIds('MS', nextGeoid).valid) {
      onUpdateCase({
        ...activeCase,
        case_id: trackingId || activeCase.case_id,
        coordinator_hub_id: coordinatorHubId,
        origin_clinic_id: originClinicId,
        child_age_months: nextAge,
        concern_domain: concernDomain,
        child_home_tract_geoid: nextGeoid,
        medicaid_required: medicaidRequired,
        primary_home_language: homeLanguage,
        has_vehicle: hasVehicle,
        inbound_channel: inboundChannel,
        written_eval_consent_obtained: writtenConsent,
        qualifying_medical_fast_track: qualifyingFastTrack,
        referral_received_date: referralDate || '2026-12-08',
        ...overrides,
      });
    }
  };

  const handleSelectScenarioPreset = (preset: SampleFormPreset) => {
    setIsBlankDraft(false);
    setValidationErrors([]);
    onApplyPreset(preset);
  };

  const handleStartBlankForm1037 = () => {
    setIsBlankDraft(true);
    setValidationErrors([]);
    setFormViewMode('FORM_1037');
    setTrackingId('');
    setChildInitials('');
    setChildDob('');
    setAgeInput('');
    setMsCounty(MS_COUNTIES[0]);
    setTractGeoid('');
    setReferringClinician('');
    setScreeningNotes('');
    setInboundChannel('ehr_electronic_portal');
    setHomeLanguage('Spanish');
    setInterpreterRequired(true);
    setMedicaidRequired(true);
    setMedicaidVerified(true);
    setHasVehicle(false);
    setWrittenConsent(false);
    setQualifyingFastTrack(false);
  };

  const handleGenerateDynamicMsCase = () => {
    const sample = RANDOM_MS_CANDIDATES[randomCursor % RANDOM_MS_CANDIDATES.length];
    const nextSeq = 210 + randomCursor;
    setRandomCursor((c) => c + 1);
    setIsBlankDraft(false);
    setValidationErrors([]);
    setFormViewMode('FORM_1037');

    const newCaseId = `MS1037-2026-${nextSeq}`;
    const countyName = MS_COUNTY_BY_TRACT[sample.geoid] ?? MS_COUNTIES[0];

    setTrackingId(newCaseId);
    setChildInitials(sample.initials);
    setAgeInput(String(sample.age));
    setMsCounty(countyName);
    setTractGeoid(sample.geoid);
    setOriginClinicId(sample.clinicId);
    setCoordinatorHubId(sample.hubId);
    setReferringClinician(sample.clinician);
    setConcernDomain(sample.domain);
    setScreeningNotes(sample.notes);
    setHomeLanguage(sample.lang);
    setInterpreterRequired(sample.lang !== 'English');
    setMedicaidRequired(sample.medicaid);
    setMedicaidVerified(sample.medicaid);
    setHasVehicle(sample.vehicle);
    setWrittenConsent(sample.consent);
    setQualifyingFastTrack(sample.fastTrack);
    setInboundChannel(sample.channel);

    onUpdateCase({
      ...activeCase,
      case_id: newCaseId,
      coordinator_hub_id: sample.hubId,
      origin_clinic_id: sample.clinicId,
      child_Display_Label: `${newCaseId} (${sample.initials}, ${sample.age}m — ${countyName})`,
      child_age_months: sample.age,
      concern_domain: sample.domain,
      child_home_tract_geoid: sample.geoid,
      medicaid_required: sample.medicaid,
      primary_home_language: sample.lang,
      has_vehicle: sample.vehicle,
      inbound_channel: sample.channel,
      written_eval_consent_obtained: sample.consent,
      qualifying_medical_fast_track: sample.fastTrack,
      referral_received_date: referralDate || '2026-12-08',
    });
  };

  const handleSubmitForm1037 = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const errors: string[] = [];

    if (!childInitials.trim()) {
      errors.push(
        'Section II: Child Initials or Case Identifier is required on MSDH Form 1037.'
      );
    }
    if (!isAgeValid) {
      errors.push(
        'Section II: Child Age in Months must be a whole number between 0 and 35 months (IDEA Part C statutory window).'
      );
    }
    if (!geoidCheck.valid) {
      errors.push(
        'Section II: Mississippi Census Tract GEOID must be an exact 11-digit string beginning with MS FIPS "28" (e.g., "28011950100").'
      );
    }
    if (!referringClinician.trim()) {
      errors.push(
        'Section I: Referring Pediatric Clinician Name & Role is required.'
      );
    }
    if (!screeningNotes.trim()) {
      errors.push(
        'Section III: Developmental Screening Tool / Clinical Observations are required.'
      );
    }

    if (errors.length > 0) {
      setValidationErrors(errors);
      return;
    }

    setValidationErrors([]);
    setIsSubmitting(true);
    try {
      const receipt = await submitMsdhForm1037({
        tracking_id: trackingId.trim() || undefined,
        child_initials_or_label: childInitials.trim(),
        child_dob: childDob.trim() || undefined,
        child_age_months: parsedAgeNumber,
        ms_county_name: msCounty,
        child_home_tract_geoid: tractGeoid,
        origin_clinic_id: originClinicId,
        referring_clinician_name: referringClinician.trim(),
        coordinator_hub_id: coordinatorHubId,
        inbound_channel: inboundChannel,
        referral_received_date: referralDate || '2026-12-08',
        concern_domain: concernDomain,
        screening_tool_and_notes: screeningNotes.trim(),
        qualifying_medical_fast_track: qualifyingFastTrack,
        primary_home_language: homeLanguage,
        interpreter_required: interpreterRequired,
        medicaid_required: medicaidRequired,
        ms_medicaid_id_verified: medicaidVerified,
        has_vehicle: hasVehicle,
        written_eval_consent_obtained: writtenConsent,
      });
      setIsBlankDraft(false);
      onForm1037Submitted(receipt);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleParseRawFax = async () => {
    setIsParsingFax(true);
    try {
      const parsed = await parseRawIntakeForm({
        raw_text: rawPacketText,
        state_code: 'MS',
        coordinator_hub_id: coordinatorHubId,
      });
      setIsBlankDraft(false);
      setValidationErrors([]);
      onUpdateCase(parsed);
      setFormViewMode('FORM_1037');
    } finally {
      setIsParsingFax(false);
    }
  };

  const liveFormattedPreview = formatOfficialMsdhForm1037Packet(
    {
      tracking_id: trackingId || 'MS1037-DRAFT',
      child_initials_or_label: childInitials || '[Pending Child Label]',
      child_dob: childDob || undefined,
      child_age_months: isAgeValid ? parsedAgeNumber : 0,
      ms_county_name: msCounty,
      child_home_tract_geoid: tractGeoid || '[Pending 11-Digit MS GEOID]',
      origin_clinic_id: originClinicId,
      referring_clinician_name: referringClinician || '[Pending Clinician]',
      coordinator_hub_id: coordinatorHubId,
      inbound_channel: inboundChannel,
      referral_received_date: referralDate || '2026-12-08',
      concern_domain: concernDomain,
      screening_tool_and_notes: screeningNotes || '[Pending Screening Notes]',
      qualifying_medical_fast_track: qualifyingFastTrack,
      primary_home_language: homeLanguage,
      interpreter_required: interpreterRequired,
      medicaid_required: medicaidRequired,
      ms_medicaid_id_verified: medicaidVerified,
      has_vehicle: hasVehicle,
      written_eval_consent_obtained: writtenConsent,
    },
    trackingId || 'MS1037-DRAFT'
  );

  const tract = routingData.tract_context;
  const zeroVehicleAlert = !hasVehicle || tract.no_vehicle_rate >= 0.15;

  return (
    <div className="space-y-6">
      {/* Official Mississippi First Steps Masthead & Scenario Quick-Fill Bar */}
      <div className="bg-white rounded-lg border border-slate-200 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-indigo-700">
              Mississippi State Department of Health (MSDH) · First Steps Early Intervention · FIPS &quot;28&quot;
            </div>
            <h1 className="mt-0.5 text-xl font-display font-bold text-slate-900">
              Official MSDH Form 1037 Pediatric Referral Submission &amp; Triage
            </h1>
            <p className="mt-1 text-sm text-slate-600 max-w-3xl">
              Mississippi&apos;s baseline timely 45-day IFSP rate is <strong>52.5%</strong> (critical priority). Submit an official <strong>MSDH Form 1037</strong> referral packet below to open the federal 45-calendar-day clock (34 CFR § 303.310), verify pre-handoff bounce safeguards, and compute compliant &lt;=45-day graph pathways.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleGenerateDynamicMsCase}
              className="h-10 px-3.5 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-xs font-semibold text-indigo-900 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Shuffle className="w-4 h-4 text-indigo-700" aria-hidden="true" />
              <span>Randomize Realistic MS Case</span>
            </button>

            <button
              type="button"
              onClick={handleStartBlankForm1037}
              className={`h-10 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                isBlankDraft
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                  : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
              }`}
            >
              <FilePlus2 className="w-4 h-4 text-indigo-700" aria-hidden="true" />
              <span>New Blank MSDH Form 1037</span>
            </button>
          </div>
        </div>

        {/* 1-Click Quick-Fill Mississippi Form 1037 Clinical Scenarios */}
        <div className="mt-4 pt-4 border-t border-slate-200">
          <div className="text-xs font-semibold text-slate-700 mb-2">
            Quick-Fill Mississippi MSDH Form 1037 Triage Scenarios (or click &quot;New Blank MSDH Form 1037&quot; above):
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {SAMPLE_FORM_PRESETS.map((preset) => {
              const isSelected =
                !isBlankDraft &&
                activeCase.case_id === preset.intake_case.case_id;
              return (
                <button
                  key={preset.preset_id}
                  type="button"
                  onClick={() => handleSelectScenarioPreset(preset)}
                  className={`text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50/50'
                      : 'border-slate-200 bg-slate-50/50 hover:bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {preset.short_tag}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-indigo-700 shrink-0">
                      {preset.intake_case.case_id}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 leading-snug">
                    {preset.highlight_callout}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Session Submitted MSDH Form 1037 Receipts Registry */}
        {submittedReceipts.length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
              <FileCheck2 className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>Submitted Form 1037 Packets ({submittedReceipts.length}):</span>
            </span>
            {submittedReceipts.map((rcpt) => (
              <button
                key={rcpt.receipt_id}
                type="button"
                onClick={() => {
                  setIsBlankDraft(false);
                  setValidationErrors([]);
                  onUpdateCase(rcpt.intake_case);
                }}
                className="px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100/70 text-emerald-950 font-mono text-[11px] cursor-pointer"
              >
                {rcpt.intake_case.case_id} · IFSP Due {rcpt.statutory_ifsp_due_date}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main 2-Column Split: Left Official MSDH Form 1037 Submission vs Right Statutory Clock & MS Context */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT PANEL (7 cols): Official MSDH Form 1037 State Referral Submission */}
        <section
          aria-label="Official MSDH Form 1037 State Referral Form"
          className="xl:col-span-7 bg-white rounded-lg border border-slate-200 p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-base font-display font-bold text-slate-900">
                MSDH Form 1037 — First Steps Early Intervention Referral
              </h2>
              <p className="text-xs text-slate-500">
                Tracking ID:{' '}
                <span className="font-mono text-slate-700">
                  {trackingId || 'Auto-Assigned on Submit'}
                </span>{' '}
                · Lead Agency: Mississippi State Department of Health
              </p>
            </div>

            {/* Segmented Mode Toggle: Structured State Form vs Transmittal / Fax OCR */}
            <div
              role="group"
              aria-label="Toggle Structured MSDH Form 1037 vs Official Packet Preview"
              className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              <button
                type="button"
                onClick={() => setFormViewMode('FORM_1037')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  formViewMode === 'FORM_1037'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Official Form 1037</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRawPacketText(liveFormattedPreview);
                  setFormViewMode('PACKET_PREVIEW');
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  formViewMode === 'PACKET_PREVIEW'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Packet / Fax OCR View</span>
              </button>
            </div>
          </div>

          {formViewMode === 'PACKET_PREVIEW' ? (
            <div className="space-y-3">
              <label
                htmlFor="raw-fax-textarea"
                className="block text-xs font-semibold text-slate-700"
              >
                Official MSDH Form 1037 Transmittal / Inbound Paper Fax Text
              </label>
              <textarea
                id="raw-fax-textarea"
                rows={16}
                value={rawPacketText}
                onChange={(e) => setRawPacketText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-950 text-slate-100 font-mono text-xs p-3.5 leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-500">
                  Calls <code className="font-mono text-slate-700">POST /api/intake/parse</code> to populate MSDH Form 1037 fields from raw fax text.
                </span>
                <button
                  type="button"
                  onClick={handleParseRawFax}
                  disabled={isParsingFax}
                  className="h-9 px-3.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isParsingFax ? 'Extracting...' : 'Populate Form 1037 from Fax Text'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmitForm1037}
              noValidate
              className="space-y-5"
            >
              {/* Validation Error Summary Banner */}
              {validationErrors.length > 0 && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-950 space-y-1.5"
                >
                  <div className="font-bold flex items-center gap-1.5 text-rose-900">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      Please complete required MSDH Form 1037 fields before submission:
                    </span>
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {validationErrors.map((err) => (
                      <li key={err}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* SECTION I — REFERRAL SOURCE & MSDH DISTRICT ROUTING */}
              <fieldset className="space-y-3">
                <legend className="text-xs font-bold text-slate-900 pb-1 border-b border-slate-200 w-full">
                  Section I — Referring Pediatric Clinic &amp; MSDH First Steps District Routing
                </legend>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="form1037-origin-clinic"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Origin MS Screening Pediatric Clinic (Hop 0) *
                    </label>
                    <select
                      id="form1037-origin-clinic"
                      value={originClinicId}
                      onChange={(e) => {
                        setOriginClinicId(e.target.value);
                        pushLiveDraftToActiveCase({
                          origin_clinic_id: e.target.value,
                        });
                      }}
                      className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    >
                      {clinics.map((c) => (
                        <option key={c.provider_id} value={c.provider_id}>
                          {c.provider_id} · {c.synthetic_organization_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="form1037-referring-clinician"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Referring Clinician Name &amp; Credentials *
                    </label>
                    <input
                      id="form1037-referring-clinician"
                      type="text"
                      required
                      placeholder="e.g., Dr. Angela Vance, MD"
                      value={referringClinician}
                      onChange={(e) => setReferringClinician(e.target.value)}
                      className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="form1037-receiving-hub"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Receiving MSDH Part C District Intake Hub (Hop 1) *
                    </label>
                    <select
                      id="form1037-receiving-hub"
                      value={coordinatorHubId}
                      onChange={(e) => {
                        setCoordinatorHubId(e.target.value);
                        pushLiveDraftToActiveCase({
                          coordinator_hub_id: e.target.value,
                        });
                      }}
                      className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    >
                      {coordinatorHubs.map((h) => (
                        <option key={h.provider_id} value={h.provider_id}>
                          {h.provider_id} · {h.synthetic_organization_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="form1037-channel"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Submission Mode *
                      </label>
                      <select
                        id="form1037-channel"
                        value={inboundChannel}
                        onChange={(e) => {
                          const next = e.target.value as TransmissionChannel;
                          setInboundChannel(next);
                          pushLiveDraftToActiveCase({ inbound_channel: next });
                        }}
                        className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      >
                        <option value="ehr_electronic_portal">Electronic Portal</option>
                        <option value="paper_fax">Paper Fax 1037</option>
                        <option value="phone_voicemail">Phone Intake</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="form1037-receipt-date"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Referral Date *
                      </label>
                      <input
                        id="form1037-receipt-date"
                        type="date"
                        required
                        value={referralDate}
                        onChange={(e) => {
                          setReferralDate(e.target.value);
                          pushLiveDraftToActiveCase({
                            referral_received_date: e.target.value,
                          });
                        }}
                        className="w-full h-9 rounded-lg border border-slate-300 px-2 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      />
                    </div>
                  </div>
                </div>
              </fieldset>

              {/* SECTION II — CHILD & MISSISSIPPI CENSUS TRACT IDENTIFICATION */}
              <fieldset className="space-y-3">
                <legend className="text-xs font-bold text-slate-900 pb-1 border-b border-slate-200 w-full">
                  Section II — Child Identification &amp; Mississippi Census Tract (FIPS &quot;28&quot;)
                </legend>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <div>
                    <label
                      htmlFor="form1037-child-label"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Child Initials / Case Name *
                    </label>
                    <input
                      id="form1037-child-label"
                      type="text"
                      required
                      placeholder="e.g., Mateo R."
                      value={childInitials}
                      onChange={(e) => setChildInitials(e.target.value)}
                      className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="form1037-child-age"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Child Age (0–35 Months) *
                    </label>
                    <input
                      id="form1037-child-age"
                      type="number"
                      min={0}
                      max={35}
                      required
                      placeholder="0–35"
                      value={ageInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setAgeInput(raw);
                        const num = Number(raw);
                        if (
                          raw.trim() !== '' &&
                          Number.isInteger(num) &&
                          num >= 0 &&
                          num <= 35
                        ) {
                          pushLiveDraftToActiveCase({ child_age_months: num });
                        }
                      }}
                      className={`w-full h-9 rounded-lg border px-3 text-xs font-mono font-semibold tabular-nums focus:outline-none focus:ring-2 ${
                        ageInput.trim() === '' || isAgeValid
                          ? 'border-slate-300 text-slate-900 focus:ring-indigo-600'
                          : 'border-rose-400 bg-rose-50 text-rose-900 focus:ring-rose-600'
                      }`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="form1037-ms-county"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Mississippi County *
                    </label>
                    <select
                      id="form1037-ms-county"
                      value={msCounty}
                      onChange={(e) => setMsCounty(e.target.value)}
                      className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    >
                      {MS_COUNTIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 11-Character Mississippi Census Tract GEOID */}
                  <div className="md:col-span-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="form1037-tract-geoid"
                        className="text-xs font-semibold text-slate-700"
                      >
                        MS 11-Digit Home Census Tract GEOID (Must Start with &quot;28&quot;) *
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-slate-500">
                          MS Tracts:
                        </span>
                        {msTracts.map((t) => (
                          <button
                            key={t.census_tract_geoid}
                            type="button"
                            onClick={() => {
                              setTractGeoid(t.census_tract_geoid);
                              if (MS_COUNTY_BY_TRACT[t.census_tract_geoid]) {
                                setMsCounty(
                                  MS_COUNTY_BY_TRACT[t.census_tract_geoid]
                                );
                              }
                              pushLiveDraftToActiveCase({
                                child_home_tract_geoid: t.census_tract_geoid,
                              });
                            }}
                            className={`px-2 py-0.5 rounded text-[11px] font-mono border cursor-pointer ${
                              tractGeoid === t.census_tract_geoid
                                ? 'border-indigo-600 bg-indigo-50 text-indigo-800 font-semibold'
                                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {t.census_tract_geoid}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      id="form1037-tract-geoid"
                      type="text"
                      maxLength={11}
                      required
                      placeholder="e.g., 28011950100"
                      value={tractGeoid}
                      onChange={(e) => {
                        const cleaned = e.target.value.replace(/[^\d]/g, '');
                        setTractGeoid(cleaned);
                        if (MS_COUNTY_BY_TRACT[cleaned]) {
                          setMsCounty(MS_COUNTY_BY_TRACT[cleaned]);
                        }
                        if (validateLeadingZeroStringIds('MS', cleaned).valid) {
                          pushLiveDraftToActiveCase({
                            child_home_tract_geoid: cleaned,
                          });
                        }
                      }}
                      className={`w-full h-9 rounded-lg border px-3 text-xs font-mono font-semibold tabular-nums focus:outline-none focus:ring-2 ${
                        geoidCheck.valid
                          ? 'border-slate-300 text-slate-900 focus:ring-indigo-600'
                          : 'border-rose-400 bg-rose-50 text-rose-900 focus:ring-rose-600'
                      }`}
                    />
                    {!geoidCheck.valid ? (
                      <p className="mt-1 text-xs text-rose-700 font-medium">
                        Enter a valid 11-digit Mississippi Census Tract GEOID starting with FIPS &quot;28&quot; (e.g., &quot;28011950100&quot;).
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] text-emerald-700 font-mono">
                        Verified MS GEOID &quot;{tractGeoid}&quot; · Matched {tract.tract_label}
                      </p>
                    )}
                  </div>
                </div>
              </fieldset>

              {/* SECTION III — DEVELOPMENTAL SCREENING & PART C ELIGIBILITY BASIS */}
              <fieldset className="space-y-3">
                <legend className="text-xs font-bold text-slate-900 pb-1 border-b border-slate-200 w-full">
                  Section III — Developmental Screening Findings &amp; Part C Eligibility Basis
                </legend>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="form1037-concern-domain"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Primary Developmental Concern Domain *
                    </label>
                    <select
                      id="form1037-concern-domain"
                      value={concernDomain}
                      onChange={(e) => {
                        const next = e.target.value as ConcernDomain;
                        setConcernDomain(next);
                        pushLiveDraftToActiveCase({ concern_domain: next });
                      }}
                      className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    >
                      {CONCERN_DOMAINS.map((dom) => (
                        <option key={dom} value={dom}>
                          {dom}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-end pb-1">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={qualifyingFastTrack}
                        onChange={(e) => {
                          setQualifyingFastTrack(e.target.checked);
                          pushLiveDraftToActiveCase({
                            qualifying_medical_fast_track: e.target.checked,
                          });
                        }}
                        className="rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                      />
                      <span>
                        Established Medical / NICU Diagnosis Attached (2-Hop Option C)
                      </span>
                    </label>
                  </div>

                  <div className="md:col-span-2">
                    <label
                      htmlFor="form1037-screening-notes"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Screening Instrument (ASQ-3 / M-CHAT-R/F) &amp; Clinical Observations *
                    </label>
                    <textarea
                      id="form1037-screening-notes"
                      rows={2}
                      required
                      placeholder="Summarize ASQ-3 / M-CHAT-R/F scores, milestone delays, or NICU discharge diagnosis..."
                      value={screeningNotes}
                      onChange={(e) => setScreeningNotes(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 p-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>
                </div>
              </fieldset>

              {/* SECTION IV — HOUSEHOLD LANGUAGE, MS MEDICAID, TRANSPORT & HOP-2 CONSENT */}
              <fieldset className="space-y-3">
                <legend className="text-xs font-bold text-slate-900 pb-1 border-b border-slate-200 w-full">
                  Section IV — Household Language, MS Medicaid, Transport &amp; Hop-2 Consent
                </legend>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="form1037-home-language"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Primary Home Language (Bypasses ACS 0.0 Trap) *
                    </label>
                    <select
                      id="form1037-home-language"
                      value={homeLanguage}
                      onChange={(e) => {
                        const next = e.target.value as HomeLanguage;
                        setHomeLanguage(next);
                        setInterpreterRequired(next !== 'English');
                        pushLiveDraftToActiveCase({
                          primary_home_language: next,
                        });
                      }}
                      className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    >
                      {LANGUAGES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={medicaidRequired}
                        onChange={(e) => {
                          setMedicaidRequired(e.target.checked);
                          pushLiveDraftToActiveCase({
                            medicaid_required: e.target.checked,
                          });
                        }}
                        className="rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                      />
                      <span>Mississippi Medicaid Enrolled (Requires Medicaid Slot)</span>
                    </label>

                    <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hasVehicle}
                        onChange={(e) => {
                          setHasVehicle(e.target.checked);
                          pushLiveDraftToActiveCase({
                            has_vehicle: e.target.checked,
                          });
                        }}
                        className="rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                      />
                      <span>Household Has Weekday Vehicle Access</span>
                    </label>
                  </div>

                  <div className="md:col-span-2 pt-1">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={writtenConsent}
                        onChange={(e) => {
                          setWrittenConsent(e.target.checked);
                          pushLiveDraftToActiveCase({
                            written_eval_consent_obtained: e.target.checked,
                          });
                        }}
                        className="rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                      />
                      <span>
                        Written Caregiver Consent Signed for Hop 2 Multidisciplinary Evaluation (Not required to start Day 0 referral clock)
                      </span>
                    </label>
                  </div>
                </div>
              </fieldset>

              {/* Official MSDH Form 1037 Submit Footer */}
              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="text-[11px] text-slate-500">
                  Submits <code className="font-mono text-slate-700">POST /api/intake/submit-msdh-1037</code> · Logs referral &amp; computes &lt;=45d pathways
                </div>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-10 px-5 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isSubmitting
                      ? 'Submitting MSDH Form 1037...'
                      : 'Submit MSDH Form 1037 & Route <=45-Day Pathways'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </form>
          )}
        </section>

        {/* RIGHT PANEL (5 cols): Statutory 45d Clock, Bounce Checklist, MS Tract/NSCH Context & Rigor Locks */}
        <section
          aria-label="Mississippi First Steps Statutory Triage and Tract Context"
          className="xl:col-span-5 space-y-4"
        >
          {/* 1. 45-Day KPI Clock & 36-Month Age-Out Cliff Alert */}
          <div
            className={`rounded-lg border p-4 space-y-3 ${
              routingData.age_out_cliff_level === 'CRITICAL'
                ? 'bg-rose-50/70 border-rose-300'
                : routingData.age_out_cliff_level === 'WARNING'
                ? 'bg-amber-50/70 border-amber-300'
                : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-900">
                <Clock className="w-4 h-4 text-indigo-700 shrink-0" aria-hidden="true" />
                <span>Statutory 45-Day IFSP Clock (34 CFR § 303.310)</span>
              </div>
              <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap shrink-0">
                Due: {routingData.statutory_due_date}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded border border-slate-200/80 bg-white p-2.5">
                <div className="text-[11px] text-slate-500">Federal IFSP Ceiling</div>
                <div className="text-lg font-display font-bold text-slate-900 tabular-nums">
                  45 Calendar Days
                </div>
                <div className="text-[11px] text-emerald-700 font-medium">
                  MS Baseline: {stateMeta.timely_ifsp_pct}% timely
                </div>
              </div>
              <div className="rounded border border-slate-200/80 bg-white p-2.5">
                <div className="text-[11px] text-slate-500">Time Until 36m Cutoff</div>
                <div
                  className={`text-lg font-display font-bold tabular-nums ${
                    routingData.age_out_cliff_level === 'CRITICAL'
                      ? 'text-rose-700'
                      : routingData.age_out_cliff_level === 'WARNING'
                      ? 'text-amber-700'
                      : 'text-slate-900'
                  }`}
                >
                  ~{routingData.days_until_36m_age_out} Days Left
                </div>
                <div className="text-[11px] text-slate-600 tabular-nums">
                  Child is {activeCase.child_age_months}m (Part C ends at 36m)
                </div>
              </div>
            </div>

            {activeCase.child_age_months >= 30 && (
              <div
                className={`rounded-md border p-2.5 text-xs flex items-start gap-2 ${
                  routingData.age_out_cliff_level === 'CRITICAL'
                    ? 'bg-rose-100/80 border-rose-300 text-rose-950'
                    : 'bg-amber-100/70 border-amber-300 text-amber-950'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong>
                    {routingData.age_out_cliff_level === 'CRITICAL'
                      ? 'CRITICAL 36-Month Aging-Out Cliff:'
                      : '36-Month Aging-Out Cliff Warning:'}
                  </strong>{' '}
                  At {activeCase.child_age_months} months old, Mississippi&apos;s status-quo ~71-day paper-fax bounce chain ages this toddler out of First Steps Part C eligibility at 36 months before therapy begins!
                </div>
              </div>
            )}
          </div>

          {/* 1B. Live Pre-Submission Dynamic ReferralGraph Preview */}
          <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-2.5 tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-display font-bold text-slate-900">
                Live ReferralGraph Triage Preview
              </h3>
              <span className="font-mono text-[11px] font-semibold text-emerald-700">
                {routingData.pipeline_execution?.candidate_combinations_evaluated ?? 15} Paths Evaluated
              </span>
            </div>
            {(() => {
              const primaryRoute =
                routingData.recommended_paths.find((p) => p.is_recommended) ??
                routingData.recommended_paths[0];
              const targetHub = primaryRoute.nodes[2] ?? primaryRoute.nodes[primaryRoute.nodes.length - 1];
              return (
                <div className="space-y-2 text-xs text-slate-600">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded border border-slate-200 p-2">
                      <div className="text-[11px] text-slate-500">Projected IFSP</div>
                      <div className="text-sm font-mono font-bold text-emerald-700">
                        {primaryRoute.total_expected_days} Days
                      </div>
                    </div>
                    <div className="rounded border border-slate-200 p-2">
                      <div className="text-[11px] text-slate-500">Status-Quo</div>
                      <div className="text-sm font-mono font-bold text-rose-700">
                        {routingData.counterfactual_status_quo.total_expected_days} Days
                      </div>
                    </div>
                    <div className="rounded border border-slate-200 p-2">
                      <div className="text-[11px] text-slate-500">Max Travel</div>
                      <div className="text-sm font-mono font-bold text-slate-900">
                        {primaryRoute.max_travel_km.toFixed(1)} km
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-700 leading-snug">
                    Top match: <strong className="font-mono text-indigo-700">{targetHub.provider_id}</strong> ({targetHub.distance_km.toFixed(1)} km from Tract &quot;{tract.census_tract_geoid}&quot;, queue {targetHub.active_waitlist_count}/{targetHub.monthly_slot_capacity}) · Consent hold: <strong>+{routingData.pipeline_execution?.consent_hold_days_applied ?? 0}d</strong> · Specialist factor: <strong>+{routingData.pipeline_execution?.domain_specialist_days_applied ?? 0}d</strong>.
                  </div>
                </div>
              );
            })()}
          </div>

          {/* 2. Pre-Handoff Bounce Prevention Checklist */}
          <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-2.5">
            <h3 className="text-sm font-display font-bold text-slate-900">
              MS First Steps Pre-Handoff Bounce Checklist
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Federal &amp; MSDH rule: <strong>MSDH Form 1037 requires no parental consent</strong> to open the 45-day clock, whereas <strong>written parental consent is mandatory before Hop 2 Multidisciplinary Evaluation</strong>.
            </p>

            <div className="space-y-2 pt-1 text-xs">
              <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
                <span className="text-slate-800">
                  1. Form 1037 Clock Opened ({referralDate || activeCase.referral_received_date})
                </span>
                <span className="font-mono text-emerald-700 font-semibold">Active</span>
              </div>

              <label className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 cursor-pointer">
                <span className="flex items-center gap-2 text-slate-800">
                  <input
                    type="checkbox"
                    checked={writtenConsent}
                    onChange={(e) => {
                      setWrittenConsent(e.target.checked);
                      pushLiveDraftToActiveCase({
                        written_eval_consent_obtained: e.target.checked,
                      });
                    }}
                    className="rounded border-slate-300 text-indigo-700"
                  />
                  <span>2. Written Parental Consent for Hop 2 Evaluation</span>
                </span>
                <span
                  className={`font-mono font-semibold ${
                    writtenConsent ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {writtenConsent ? 'Signed' : 'Action Needed'}
                </span>
              </label>

              <label className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 cursor-pointer">
                <span className="flex items-center gap-2 text-slate-800">
                  <input
                    type="checkbox"
                    checked={medicaidVerified}
                    onChange={(e) => setMedicaidVerified(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-700"
                  />
                  <span>3. MS Medicaid &amp; First Steps Vendor Slot Pre-Cleared</span>
                </span>
                <span className="font-mono text-emerald-700 font-semibold">
                  {medicaidVerified ? 'Verified' : 'Pending'}
                </span>
              </label>

              <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
                <span className="flex items-center gap-2 text-slate-800">
                  <input
                    type="checkbox"
                    checked={interpreterRequired}
                    onChange={(e) => setInterpreterRequired(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-700"
                  />
                  <span>
                    4. {homeLanguage} Bilingual Eval Hub Filter Locked
                  </span>
                </span>
                <span className="font-mono text-emerald-700 font-semibold">
                  {interpreterRequired ? 'Locked' : 'Standard'}
                </span>
              </label>
            </div>
          </div>

          {/* 3. Mississippi Census Tract ACS & Statewide NSCH Context */}
          <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-display font-bold text-slate-900">
                MS Census Tract ACS &amp; Statewide NSCH Context
              </h3>
              <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                GEOID &quot;{tract.census_tract_geoid}&quot;
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded border border-slate-200 p-2">
                <div className="text-[11px] text-slate-500">Tract Poverty</div>
                <div className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                  {(tract.poverty_rate * 100).toFixed(1)}%
                </div>
              </div>
              <div className="rounded border border-slate-200 p-2">
                <div className="text-[11px] text-slate-500">Zero-Vehicle</div>
                <div
                  className={`text-sm font-mono font-bold tabular-nums ${
                    tract.no_vehicle_rate >= 0.15
                      ? 'text-amber-700'
                      : 'text-slate-900'
                  }`}
                >
                  {(tract.no_vehicle_rate * 100).toFixed(1)}%
                </div>
              </div>
              <div className="rounded border border-slate-200 p-2">
                <div className="text-[11px] text-slate-500">Under-5 Pop</div>
                <div className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                  {tract.children_under_5_count}
                </div>
              </div>
            </div>

            {zeroVehicleAlert && (
              <div className="rounded border border-amber-300 bg-amber-50/70 p-2.5 text-xs text-amber-950 flex items-start gap-2">
                <Car className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong>MS Delta Zero-Vehicle Guardrail Active:</strong> Household lacks weekday vehicle ({(tract.no_vehicle_rate * 100).toFixed(1)}% tract car-free). Routes &gt;25 km will auto-attach MS Medicaid NEMT ride or Mobile/Tele-Eval accommodation.
                </div>
              </div>
            )}

            {/* NSCH Statewide Screening Context */}
            <div className="pt-2 border-t border-slate-100 space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-800">
                  HRSA NSCH Developmental Screening (Mississippi)
                </span>
                <span className="font-mono text-[10px] text-indigo-800 font-medium">
                  Statewide Stratum — No 6x Tract Fan-Out
                </span>
              </div>
              <div className="text-xs text-slate-600 tabular-nums">
                Non-English Home Stratum:{' '}
                <strong className="font-mono text-rose-700">
                  {routingData.nsch_language_stratum.developmental_screening_rate_pct}%
                </strong>{' '}
                vs. English Reference:{' '}
                <strong className="font-mono text-slate-900">
                  {routingData.nsch_english_reference.developmental_screening_rate_pct}%
                </strong>
              </div>
            </div>

            {/* Rigor & Fairness Locks */}
            <div className="pt-2 border-t border-slate-100 space-y-1.5 text-[11px]">
              <div className="flex items-center gap-1.5 text-emerald-800 font-medium">
                <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                <span>Racial audit_* Columns Strictly Excluded from Routing</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-700 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-indigo-700 shrink-0" aria-hidden="true" />
                <span>
                  ACS limited_english_rate (0.0 everywhere) Bypassed — Using Form 1037 Home Language + Bilingual Roster
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
