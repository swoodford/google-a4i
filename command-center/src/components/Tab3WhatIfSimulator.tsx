import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Flame,
  Network,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import type {
  CanonicalIntakeCase,
  CareNode,
  ManualWhatIfResponse,
  ProviderCapacityMutationRequest,
  RegionalFixConfig,
  RegionalFixSimulationResult,
  StateCode,
  TransmissionChannel,
} from '../types/domain';
import { getProvidersForState } from '../data/mockMultiStateData';
import {
  simulateManualWhatIf,
  simulateRegionalNetworkFixes,
} from '../services/api';
import {
  attachDynamicSpatialDistances,
  resolveTractForCase,
} from '../utils/graphEngine';
import { PathwayChain } from './PathwayChain';

interface Tab3WhatIfSimulatorProps {
  activeState: StateCode;
  activeCoordinatorId: string;
  activeCase: CanonicalIntakeCase;
  liveProviders?: CareNode[];
  onMutateProviderCapacity?: (
    mutation: ProviderCapacityMutationRequest
  ) => Promise<void>;
  initialEvalHubId?: string;
  initialVendorId?: string;
  onWhatIfResultChange: (res: ManualWhatIfResponse) => void;
}

export const Tab3WhatIfSimulator: React.FC<Tab3WhatIfSimulatorProps> = ({
  activeState,
  activeCoordinatorId,
  activeCase,
  liveProviders,
  onMutateProviderCapacity,
  initialEvalHubId,
  initialVendorId,
  onWhatIfResultChange,
}) => {
  const [studioMode, setStudioMode] = useState<
    'CASE_OVERRIDE' | 'REGIONAL_FIX' | 'CAPACITY_SANDBOX'
  >('CASE_OVERRIDE');

  const rawProviders =
    liveProviders && liveProviders.length > 0
      ? liveProviders
      : getProvidersForState(activeState);
  const providers = attachDynamicSpatialDistances(
    resolveTractForCase(activeCase),
    rawProviders,
    activeCase.concern_domain
  );

  const evalHubs = providers.filter(
    (p) => p.node_role === 'Multidisciplinary_Eval_Hub'
  );
  const vendors = providers.filter((p) => p.node_role === 'EI_Therapy_Vendor');

  const [evalHubId, setEvalHubId] = useState<string>(
    initialEvalHubId && initialEvalHubId.includes(`-${activeState}-`)
      ? initialEvalHubId
      : evalHubs[1]?.provider_id || evalHubs[0].provider_id
  );
  const [vendorId, setVendorId] = useState<string>(
    initialVendorId && initialVendorId.includes(`-${activeState}-`)
      ? initialVendorId
      : vendors[0].provider_id
  );
  const [hop1Channel, setHop1Channel] = useState<TransmissionChannel>(
    'ehr_electronic_portal'
  );
  const [hop2Channel, setHop2Channel] = useState<TransmissionChannel>(
    'ehr_electronic_portal'
  );
  const [transportAccommodation, setTransportAccommodation] = useState<
    'NONE' | 'MEDICAID_NEMT_OR_MOBILE'
  >('MEDICAID_NEMT_OR_MOBILE');

  const [manualResult, setManualResult] = useState<ManualWhatIfResponse | null>(
    null
  );

  const [regionalFixes, setRegionalFixes] = useState<RegionalFixConfig>({
    upgrade_coordinator_fax_to_ehr: true,
    fund_bilingual_eval_specialist: true,
    deploy_mobile_tele_eval_van: false,
  });
  const [regionalResult, setRegionalResult] =
    useState<RegionalFixSimulationResult | null>(null);

  const [isMutatingCapacity, setIsMutatingCapacity] = useState(false);

  useEffect(() => {
    if (initialEvalHubId && initialEvalHubId.includes(`-${activeState}-`)) {
      setEvalHubId(initialEvalHubId);
    }
    if (initialVendorId && initialVendorId.includes(`-${activeState}-`)) {
      setVendorId(initialVendorId);
    }
  }, [activeState, initialEvalHubId, initialVendorId]);

  useEffect(() => {
    let active = true;
    simulateManualWhatIf(
      {
        intake_case: activeCase,
        eval_hub_id: evalHubId,
        therapy_vendor_id: vendorId,
        hop1_channel: hop1Channel,
        hop2_channel: hop2Channel,
        transport_accommodation: transportAccommodation,
      },
      liveProviders
    ).then((res) => {
      if (active) {
        setManualResult(res);
        onWhatIfResultChange(res);
      }
    });
    return () => {
      active = false;
    };
  }, [
    activeCase,
    evalHubId,
    vendorId,
    hop1Channel,
    hop2Channel,
    transportAccommodation,
    liveProviders,
    onWhatIfResultChange,
  ]);

  useEffect(() => {
    let active = true;
    simulateRegionalNetworkFixes({
      state_code: activeState,
      coordinator_hub_id: activeCoordinatorId,
      fixes: regionalFixes,
    }).then((res) => {
      if (active) setRegionalResult(res);
    });
    return () => {
      active = false;
    };
  }, [activeState, activeCoordinatorId, regionalFixes]);

  const applyStatusQuoFailureDemo = () => {
    const badEval = evalHubs.find((e) => e.provider_id.endsWith('-101'));
    if (badEval) setEvalHubId(badEval.provider_id);
    setHop1Channel('paper_fax');
    setHop2Channel('paper_fax');
    setTransportAccommodation('NONE');
  };

  const triggerCapacityMutation = async (
    mutation: ProviderCapacityMutationRequest
  ) => {
    if (!onMutateProviderCapacity) return;
    setIsMutatingCapacity(true);
    try {
      await onMutateProviderCapacity(mutation);
    } finally {
      setIsMutatingCapacity(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Segmented Mode Switch */}
      <div className="bg-white rounded-lg border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900">
            Interactive What-If &amp; Live Capacity Simulation Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Test case-level manual overrides, model regional MSDH policy investments, or mutate live provider waitlist queues on the backend store.
          </p>
        </div>

        <div
          role="group"
          aria-label="Select What-If Simulation Mode"
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
        >
          <button
            type="button"
            onClick={() => setStudioMode('CASE_OVERRIDE')}
            className={`px-3 py-2 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              studioMode === 'CASE_OVERRIDE'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mode A — Case Path Override</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioMode('REGIONAL_FIX')}
            className={`px-3 py-2 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              studioMode === 'REGIONAL_FIX'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Network className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mode B — Regional Fixes</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioMode('CAPACITY_SANDBOX')}
            className={`px-3 py-2 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              studioMode === 'CAPACITY_SANDBOX'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mode C — Live Provider Queue Sandbox</span>
          </button>
        </div>
      </div>

      {studioMode === 'CASE_OVERRIDE' && manualResult && (
        <div className="space-y-6">
          <section
            aria-label="Manual Path Override Controls"
            className="bg-white rounded-lg border border-slate-200 p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-base font-display font-bold text-slate-900">
                  What If I Change {activeCase.case_id}&apos;s Route? ({activeCase.child_age_months}m · {activeCase.primary_home_language} · {activeCase.medicaid_required ? 'MS Medicaid' : 'Commercial'})
                </h2>
                <p className="text-xs text-slate-500">
                  Swap Hop 2 Evaluation Hub, Hop 3 Therapy Vendor, transmission channels, or transport accommodation.
                </p>
              </div>
              <button
                type="button"
                onClick={applyStatusQuoFailureDemo}
                className="h-8 px-3 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Test Paper-Fax + Non-Bilingual Bounce</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="xl:col-span-2">
                <label
                  htmlFor="whatif-eval-select"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Hop 2 — Multidisciplinary_Eval_Hub
                </label>
                <select
                  id="whatif-eval-select"
                  value={evalHubId}
                  onChange={(e) => setEvalHubId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                >
                  {evalHubs.map((hub) => (
                    <option key={hub.provider_id} value={hub.provider_id}>
                      {hub.provider_id} · {hub.synthetic_organization_name} ({hub.median_internal_wait_days}d wait, Q {hub.active_waitlist_count}/{hub.monthly_slot_capacity}, {hub.bilingual_services_listed ? 'Bilingual' : 'English-Only'}, {hub.accepts_medicaid ? 'Medicaid' : 'Private-Only'}, {hub.distance_km.toFixed(1)}km)
                    </option>
                  ))}
                </select>
              </div>

              <div className="xl:col-span-2">
                <label
                  htmlFor="whatif-vendor-select"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Hop 3 — EI_Therapy_Vendor
                </label>
                <select
                  id="whatif-vendor-select"
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                >
                  {vendors.map((v) => (
                    <option key={v.provider_id} value={v.provider_id}>
                      {v.provider_id} · {v.synthetic_organization_name} ({v.median_internal_wait_days}d wait, Q {v.active_waitlist_count}/{v.monthly_slot_capacity}, {v.distance_km.toFixed(1)}km)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="whatif-hop1-channel"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Hop 1-&gt;2 Transmission Channel
                </label>
                <select
                  id="whatif-hop1-channel"
                  value={hop1Channel}
                  onChange={(e) =>
                    setHop1Channel(e.target.value as TransmissionChannel)
                  }
                  className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                >
                  <option value="ehr_electronic_portal">ehr_electronic_portal (+2d, 3.4% drop)</option>
                  <option value="phone_voicemail">phone_voicemail (+6d, 14.2% drop)</option>
                  <option value="paper_fax">paper_fax (+10d, 24.3% drop)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="whatif-hop2-channel"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Hop 2-&gt;3 Transmission Channel
                </label>
                <select
                  id="whatif-hop2-channel"
                  value={hop2Channel}
                  onChange={(e) =>
                    setHop2Channel(e.target.value as TransmissionChannel)
                  }
                  className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                >
                  <option value="ehr_electronic_portal">ehr_electronic_portal (+2d, 3.4% drop)</option>
                  <option value="phone_voicemail">phone_voicemail (+6d, 14.2% drop)</option>
                  <option value="paper_fax">paper_fax (+10d, 24.3% drop)</option>
                </select>
              </div>

              <div className="xl:col-span-2">
                <label
                  htmlFor="whatif-transport-select"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Zero-Vehicle Transport Accommodation
                </label>
                <select
                  id="whatif-transport-select"
                  value={transportAccommodation}
                  onChange={(e) =>
                    setTransportAccommodation(
                      e.target.value as 'NONE' | 'MEDICAID_NEMT_OR_MOBILE'
                    )
                  }
                  className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                >
                  <option value="MEDICAID_NEMT_OR_MOBILE">
                    Medicaid NEMT Ride / Mobile Tele-Eval Scheduled
                  </option>
                  <option value="NONE">
                    None (Unmitigated Family Travel — +4d missed-slot friction if &gt;25 km)
                  </option>
                </select>
              </div>
            </div>
          </section>

          <section
            aria-label="Manual What-If Impact Metrics"
            className={`rounded-lg border p-5 space-y-4 ${
              manualResult.manual_pathway.compliant_45d
                ? 'bg-white border-slate-200'
                : 'bg-rose-50/60 border-rose-300'
            }`}
          >
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
              <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="text-xs text-slate-500">Manual Total Expected Days</div>
                <div
                  className={`mt-1 text-xl font-mono font-bold ${
                    manualResult.manual_pathway.compliant_45d
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }`}
                >
                  {manualResult.manual_pathway.total_expected_days} Days
                </div>
                <div className="mt-0.5 text-[11px] font-semibold">
                  {manualResult.manual_pathway.compliant_45d ? (
                    <span className="text-emerald-700 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      COMPLIANT (&lt;=45d)
                    </span>
                  ) : (
                    <span className="text-rose-700 inline-flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                      STATUTORY BREACH (&gt;45d)
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="text-xs text-slate-500">
                  Delta vs. Primary Recommended ({manualResult.baseline_recommended.total_expected_days}d)
                </div>
                <div
                  className={`mt-1 text-xl font-mono font-bold ${
                    manualResult.days_delta_vs_recommended <= 0
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }`}
                >
                  {manualResult.days_delta_vs_recommended >= 0
                    ? `+${manualResult.days_delta_vs_recommended}d`
                    : `${manualResult.days_delta_vs_recommended}d`}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Calendar days difference
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="text-xs text-slate-500">Cumulative Drop-Off Risk</div>
                <div
                  className={`mt-1 text-xl font-mono font-bold ${
                    manualResult.manual_pathway.cumulative_dropoff_risk_pct >= 20
                      ? 'text-rose-700'
                      : 'text-slate-900'
                  }`}
                >
                  {manualResult.manual_pathway.cumulative_dropoff_risk_pct}%
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {manualResult.dropoff_delta_pct >= 0
                    ? `+${manualResult.dropoff_delta_pct}%`
                    : `${manualResult.dropoff_delta_pct}%`}{' '}
                  vs. Recommended
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="text-xs text-slate-500">Max Travel Distance</div>
                <div className="mt-1 text-xl font-mono font-bold text-slate-900">
                  {manualResult.manual_pathway.max_travel_km.toFixed(1)} km
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {transportAccommodation === 'MEDICAID_NEMT_OR_MOBILE'
                    ? 'Mitigated via NEMT / Tele-Eval'
                    : 'Unmitigated household trip'}
                </div>
              </div>
            </div>

            {manualResult.predicted_bounce_triggered && (
              <div className="rounded-lg border border-rose-300 bg-rose-100/80 p-3.5 text-xs text-rose-950 flex items-start gap-2.5">
                <RotateCcw className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong>Automatic Bounce Prediction Triggered:</strong>{' '}
                  {manualResult.predicted_bounce_explanation}. The ReferralGraph added a forced Hop 3 re-referral edge to a compliant bilingual Medicaid Evaluation Hub.
                </div>
              </div>
            )}

            <div className="space-y-5 pt-2">
              <div>
                <h3 className="text-sm font-display font-bold text-slate-900 mb-2">
                  Simulated Manual Override Pathway ({manualResult.manual_pathway.total_expected_days} Days)
                </h3>
                <PathwayChain pathway={manualResult.manual_pathway} />
              </div>

              <div className="pt-4 border-t border-slate-200">
                <h3 className="text-sm font-display font-bold text-slate-700 mb-2">
                  Reference Baseline — Primary Recommended ({manualResult.baseline_recommended.total_expected_days} Days)
                </h3>
                <PathwayChain pathway={manualResult.baseline_recommended} compact />
              </div>
            </div>
          </section>
        </div>
      )}

      {studioMode === 'REGIONAL_FIX' && regionalResult && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <section
            aria-label="Regional Network Interventions"
            className="xl:col-span-5 bg-white rounded-lg border border-slate-200 p-5 space-y-4"
          >
            <div>
              <h2 className="text-base font-display font-bold text-slate-900">
                What If We Upgrade Regional Bottlenecks in {activeState}?
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Toggle systemic investments across the 44-case regional cohort routed through <code className="font-mono">{activeCoordinatorId}</code>.
              </p>
            </div>

            <div className="space-y-3">
              <label className="block rounded-lg border border-slate-200 p-3.5 hover:bg-slate-50 transition-colors cursor-pointer">
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={regionalFixes.upgrade_coordinator_fax_to_ehr}
                    onChange={(e) =>
                      setRegionalFixes((prev) => ({
                        ...prev,
                        upgrade_coordinator_fax_to_ehr: e.target.checked,
                      }))
                    }
                    className="mt-0.5 rounded border-slate-300 text-indigo-700"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Fix 1 — Upgrade Coordinator Hub ({activeCoordinatorId}) from paper_fax to ehr_electronic_portal
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600">
                      Eliminates ~10d manual fax queue lag and 24.3% drop-off across Hop 1-&gt;2 handoffs.
                    </p>
                  </div>
                </div>
              </label>

              <label className="block rounded-lg border border-slate-200 p-3.5 hover:bg-slate-50 transition-colors cursor-pointer">
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={regionalFixes.fund_bilingual_eval_specialist}
                    onChange={(e) =>
                      setRegionalFixes((prev) => ({
                        ...prev,
                        fund_bilingual_eval_specialist: e.target.checked,
                      }))
                    }
                    className="mt-0.5 rounded border-slate-300 text-indigo-700"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Fix 2 — Fund +1 Bilingual Evaluator (+15 monthly slots &amp; bilingual_services_listed = true) at SYN-PROV-{activeState}-101
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600">
                      Stops Spanish-speaking toddlers from bouncing at saturated English-only Eval Hub 101.
                    </p>
                  </div>
                </div>
              </label>

              <label className="block rounded-lg border border-slate-200 p-3.5 hover:bg-slate-50 transition-colors cursor-pointer">
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={regionalFixes.deploy_mobile_tele_eval_van}
                    onChange={(e) =>
                      setRegionalFixes((prev) => ({
                        ...prev,
                        deploy_mobile_tele_eval_van: e.target.checked,
                      }))
                    }
                    className="mt-0.5 rounded border-slate-300 text-indigo-700"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Fix 3 — Add Mobile / Tele-Eval Coverage for High no_vehicle_rate Rural Tracts
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600">
                      Removes 30–50 km inter-county travel barrier for car-free Medicaid households.
                    </p>
                  </div>
                </div>
              </label>
            </div>
          </section>

          <section
            aria-label="Regional Network Before and After KPIs"
            className="xl:col-span-7 bg-white rounded-lg border border-slate-200 p-5 space-y-5 tabular-nums"
          >
            <h2 className="text-base font-display font-bold text-slate-900">
              Projected Regional IDEA Part C Impact ({regionalResult.total_cohort_chains}-Chain District Cohort)
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-lg border border-slate-200 p-4">
                <div className="text-xs text-slate-500">Breached Chains (&gt;45d)</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-sm font-mono line-through text-rose-600">
                    {regionalResult.before_breached_chains}/{regionalResult.total_cohort_chains}
                  </span>
                  <span className="text-xl font-mono font-bold text-emerald-700">
                    -&gt; {regionalResult.after_breached_chains}/{regionalResult.total_cohort_chains}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-emerald-700 font-medium">
                  {regionalResult.before_breached_chains - regionalResult.after_breached_chains} toddler breaches prevented
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-4">
                <div className="text-xs text-slate-500">Total Regional Child-Days Saved</div>
                <div className="mt-1 text-xl font-mono font-bold text-indigo-700">
                  {regionalResult.total_child_days_saved} Days
                </div>
                <div className="mt-1 text-[11px] text-slate-600">
                  Mean wait: {regionalResult.mean_days_before}d -&gt; {regionalResult.mean_days_after}d
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-4">
                <div className="text-xs text-slate-500">Regional Timely 45-Day IFSP %</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-sm font-mono text-slate-500">
                    {regionalResult.before_timely_ifsp_pct}%
                  </span>
                  <span className="text-xl font-mono font-bold text-emerald-700">
                    -&gt; {regionalResult.after_timely_ifsp_pct}%
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-emerald-700 font-medium">
                  +{(regionalResult.after_timely_ifsp_pct - regionalResult.before_timely_ifsp_pct).toFixed(1)} pts OSEP Indicator C7 lift
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-700">
                Intervention Contribution Breakdown
              </div>
              {regionalResult.intervention_breakdown.map((item, idx) => (
                <div
                  key={idx}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 p-3 text-xs"
                >
                  <span className={item.active ? 'font-medium text-slate-900' : 'text-slate-400'}>
                    {item.label}
                  </span>
                  <span className="font-mono font-semibold text-slate-800 shrink-0">
                    {item.active
                      ? `-${item.chains_rescued} breaches · +${item.child_days_saved} child-days saved`
                      : 'Inactive (0d)'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {studioMode === 'CAPACITY_SANDBOX' && (
        <section
          aria-label="Live Mississippi Provider Queue and Surge Sandbox"
          className="bg-white rounded-lg border border-slate-200 p-5 space-y-4 tabular-nums"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-base font-display font-bold text-slate-900">
                Live Mississippi Provider Capacity &amp; Waitlist Stress-Tester
              </h2>
              <p className="text-xs text-slate-600">
                Mutates stateful provider queues via <code className="font-mono">POST /api/providers/mutate-capacity</code> — updates propagate live across Intake, Pathway Routing, and Equity Audit tables.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isMutatingCapacity}
                onClick={() =>
                  triggerCapacityMutation({ action: 'SURGE_DELTA_15' })
                }
                className="h-9 px-3.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-950 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Flame className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                <span>Simulate +15 Delta Referral Surge</span>
              </button>

              <button
                type="button"
                disabled={isMutatingCapacity}
                onClick={() =>
                  triggerCapacityMutation({ action: 'RESET_BASELINE' })
                }
                className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Baseline Capacity</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2 font-semibold whitespace-nowrap">Provider ID</th>
                  <th className="py-2 px-2 font-semibold">Organization &amp; Role</th>
                  <th className="py-2 px-2 font-semibold text-right whitespace-nowrap">Dist.</th>
                  <th className="py-2 px-2 font-semibold text-right whitespace-nowrap">Queue / Slots</th>
                  <th className="py-2 px-2 font-semibold text-right whitespace-nowrap">Wait</th>
                  <th className="py-2 px-2 font-semibold whitespace-nowrap">Language</th>
                  <th className="py-2 pl-2 font-semibold text-right whitespace-nowrap">Adjust Queue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...evalHubs, ...vendors].map((node) => (
                  <tr key={node.provider_id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 pr-2 font-mono font-semibold text-indigo-700 whitespace-nowrap">
                      {node.provider_id}
                    </td>
                    <td className="py-2.5 px-2 min-w-0">
                      <div className="font-medium text-slate-900 leading-snug">
                        {node.synthetic_organization_name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {node.node_role === 'Multidisciplinary_Eval_Hub' ? 'Eval Hub' : 'EI Vendor'} · {node.accepts_medicaid ? 'MS Medicaid' : 'Commercial'}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-slate-700 whitespace-nowrap">
                      {node.distance_km.toFixed(1)} km
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono whitespace-nowrap">
                      <strong className="text-slate-900">{node.active_waitlist_count}</strong>
                      <span className="text-slate-400"> / </span>
                      <span className="text-slate-600">{node.monthly_slot_capacity}</span>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono font-semibold text-emerald-700 whitespace-nowrap">
                      {node.median_internal_wait_days}d
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={isMutatingCapacity}
                        onClick={() =>
                          triggerCapacityMutation({
                            action: 'UPDATE_NODE',
                            provider_id: node.provider_id,
                            bilingual_services_listed: !node.bilingual_services_listed,
                          })
                        }
                        className={`px-2 py-1 rounded border text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                          node.bilingual_services_listed
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                        }`}
                      >
                        {node.bilingual_services_listed ? 'Bilingual' : 'English'}
                      </button>
                    </td>
                    <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isMutatingCapacity || node.active_waitlist_count <= 0}
                          aria-label={`Decrease waitlist for ${node.provider_id} by 5`}
                          onClick={() =>
                            triggerCapacityMutation({
                              action: 'UPDATE_NODE',
                              provider_id: node.provider_id,
                              active_waitlist_count: Math.max(
                                0,
                                node.active_waitlist_count - 5
                              ),
                            })
                          }
                          className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 font-mono text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          -5
                        </button>
                        <button
                          type="button"
                          disabled={isMutatingCapacity}
                          aria-label={`Increase waitlist for ${node.provider_id} by 10`}
                          onClick={() =>
                            triggerCapacityMutation({
                              action: 'UPDATE_NODE',
                              provider_id: node.provider_id,
                              active_waitlist_count: node.active_waitlist_count + 10,
                            })
                          }
                          className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 font-mono text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          +10
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
