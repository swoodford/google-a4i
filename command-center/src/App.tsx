/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ClipboardCheck,
  GitFork,
  Scale,
  Sliders,
} from 'lucide-react';
import type {
  AgentInsight,
  ActiveInFlightCase,
  CanonicalIntakeCase,
  CareNode,
  ManualWhatIfResponse,
  MsdhForm1037SubmissionReceipt,
  ObservatoryDatasetResponse,
  PathwayRoute,
  ProviderCapacityMutationRequest,
  RoutingRecommendationResponse,
  SampleFormPreset,
  SidebarTabId,
  StateCode,
} from './types/domain';
import {
  getProvidersForState,
  SAMPLE_FORM_PRESETS,
} from './data/mockMultiStateData';
import {
  approveAndDispatchPathway,
  fetchAgentInsight,
  fetchLiveProviders,
  fetchObservatoryData,
  fetchRoutingRecommendations,
  mutateProviderCapacity,
} from './services/api';
import {
  buildObservatoryDataset,
  computeRoutingRecommendations,
} from './utils/graphEngine';
import { TopGlobalHeader } from './components/TopGlobalHeader';
import { ClarificationCoPilotDrawer } from './components/ClarificationCoPilotDrawer';
import { Tab1IntakeReadiness } from './components/Tab1IntakeReadiness';
import { Tab2PathwayRouting } from './components/Tab2PathwayRouting';
import { Tab3WhatIfSimulator } from './components/Tab3WhatIfSimulator';
import { Tab4CaseObservatory } from './components/Tab4CaseObservatory';
import { Tab5EquityAndBounceAudit } from './components/Tab5EquityAndBounceAudit';
import { OfficialPathwayBriefModal } from './components/OfficialPathwayBriefModal';

const SIDEBAR_TABS: {
  id: SidebarTabId;
  shortNum: string;
  label: string;
  sublabel: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'intake',
    shortNum: '01',
    label: 'MSDH Form 1037 Intake',
    sublabel: 'Official MS Form & 45d Clock',
    Icon: ClipboardCheck,
  },
  {
    id: 'routing',
    shortNum: '02',
    label: 'Pathway Routing',
    sublabel: 'Counterfactual & <=45d Routes',
    Icon: GitFork,
  },
  {
    id: 'whatif',
    shortNum: '03',
    label: 'What-If Simulator',
    sublabel: 'Overrides & Live Queue Sandbox',
    Icon: Sliders,
  },
  {
    id: 'observatory',
    shortNum: '04',
    label: 'Case Observatory',
    sublabel: 'Watchlist & Past Chains',
    Icon: Activity,
  },
  {
    id: 'equity',
    shortNum: '05',
    label: 'Bounce & Equity Audit',
    sublabel: 'Flat SQL vs GQL & Fairness',
    Icon: Scale,
  },
];

export default function App() {
  const activeState: StateCode = 'MS'; // Focused exclusively on critical priority state: Mississippi First Steps (FIPS "28")
  const initialPreset = SAMPLE_FORM_PRESETS[0]; // MS Hero Case: MS1037-2026-001

  const [activeTab, setActiveTab] = useState<SidebarTabId>('intake');
  const [activeCoordinatorId, setActiveCoordinatorId] = useState<string>(
    initialPreset.coordinator_hub_id
  );
  const [activeCase, setActiveCase] = useState<CanonicalIntakeCase>(
    initialPreset.intake_case
  );

  const [liveProviders, setLiveProviders] = useState<CareNode[]>(() =>
    getProvidersForState('MS')
  );

  const [submittedReceipts, setSubmittedReceipts] = useState<
    MsdhForm1037SubmissionReceipt[]
  >([]);

  const [engineRouting, setRoutingData] = useState<RoutingRecommendationResponse>(
    () => computeRoutingRecommendations(initialPreset.intake_case)
  );

  // ADK agent cross-check (Gemini + ReferralGraph tools): slow, so it loads in the background and is merged
  // into the engine's routing result when it arrives. Keyed by the fields the agent actually uses.
  const insightKey = [
    activeCase.state_code,
    activeCase.child_home_tract_geoid,
    activeCase.primary_home_language,
    activeCase.medicaid_required,
    activeCase.coordinator_hub_id,
  ].join('|');
  const [agentInsight, setAgentInsight] = useState<{
    key: string;
    data: AgentInsight;
  } | null>(null);
  useEffect(() => {
    let mounted = true;
    setAgentInsight({ key: insightKey, data: { status: 'loading', source: 'adk' } });
    fetchAgentInsight(activeCase).then((data) => {
      if (mounted) setAgentInsight({ key: insightKey, data });
    });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insightKey]);
  const routingData = useMemo<RoutingRecommendationResponse>(() => {
    const ins = agentInsight && agentInsight.key === insightKey ? agentInsight.data : undefined;
    if (!ins) return engineRouting;
    return {
      ...engineRouting,
      agent_insight: ins,
      regional_bounce_hub_warning:
        ins.status === 'ready' && ins.hub_warning ? ins.hub_warning : engineRouting.regional_bounce_hub_warning,
    };
  }, [engineRouting, agentInsight, insightKey]);

  const [observatoryData, setObservatoryData] =
    useState<ObservatoryDatasetResponse>(() =>
      buildObservatoryDataset(activeState)
    );

  const [newlyApprovedCases, setNewlyApprovedCases] = useState<
    ActiveInFlightCase[]
  >([]);

  const [approvedBriefPathway, setApprovedBriefPathway] =
    useState<PathwayRoute | null>(null);
  const [isDispatchingPathway, setIsDispatchingPathway] =
    useState<boolean>(false);

  const [whatIfSeed, setWhatIfSeed] = useState<{
    evalId?: string;
    vendorId?: string;
  }>({});

  const [latestWhatIfSummary, setLatestWhatIfSummary] = useState<
    ManualWhatIfResponse | undefined
  >(undefined);

  const [inspectedHistoricalChainId, setInspectedHistoricalChainId] = useState<
    string | undefined
  >(undefined);

  const [isChatOpen, setIsChatOpen] = useState<boolean>(true);

  // Hydrate initial live provider roster and observatory dataset from /api/*
  useEffect(() => {
    let mounted = true;
    fetchLiveProviders('MS').then((providers) => {
      if (mounted && providers.length > 0) {
        setLiveProviders(providers);
      }
    });
    fetchObservatoryData('MS').then((obs) => {
      if (mounted) {
        setObservatoryData(obs);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Recompute dynamic ReferralGraph pathways whenever activeCase or liveProviders changes
  useEffect(() => {
    let mounted = true;
    fetchRoutingRecommendations(activeCase, liveProviders)
      .then((res) => {
        if (mounted) setRoutingData(res);
      })
      .catch(() => {
        if (mounted) {
          setRoutingData(
            computeRoutingRecommendations(activeCase, liveProviders)
          );
        }
      });
    return () => {
      mounted = false;
    };
  }, [activeCase, liveProviders]);

  const handleSelectCoordinator = (hubId: string) => {
    setActiveCoordinatorId(hubId);
    setActiveCase((prev) => ({
      ...prev,
      coordinator_hub_id: hubId,
    }));
  };

  const handleApplyPreset = (preset: SampleFormPreset) => {
    setActiveCoordinatorId(preset.coordinator_hub_id);
    setActiveCase(preset.intake_case);
    setWhatIfSeed({});
  };

  const handleForm1037Submitted = async (
    receipt: MsdhForm1037SubmissionReceipt
  ) => {
    const submittedCase = receipt.intake_case;
    setSubmittedReceipts((prev) => [
      receipt,
      ...prev.filter((r) => r.intake_case.case_id !== submittedCase.case_id),
    ]);
    setActiveCoordinatorId(submittedCase.coordinator_hub_id);
    setActiveCase(submittedCase);
    setWhatIfSeed({});
    setActiveTab('routing');

    // Sync updated server watchlist and dynamic routing
    const [freshObs, freshRouting] = await Promise.all([
      fetchObservatoryData('MS', liveProviders),
      fetchRoutingRecommendations(submittedCase, liveProviders),
    ]);
    setObservatoryData(freshObs);
    setRoutingData(freshRouting);
  };

  const handleApprovePathway = async (pathway: PathwayRoute) => {
    setIsDispatchingPathway(true);
    try {
      const dispatchRes = await approveAndDispatchPathway(activeCase, pathway);
      setLiveProviders(dispatchRes.live_providers);
      setObservatoryData(dispatchRes.observatory);
      setRoutingData(dispatchRes.routing);
      setApprovedBriefPathway(pathway);
    } catch {
      // Offline fallback if server unreachable
      setApprovedBriefPathway(pathway);
      const targetNode =
        pathway.nodes[2] ?? pathway.nodes[pathway.nodes.length - 1];
      const fallbackItem: ActiveInFlightCase = {
        case_id: activeCase.case_id,
        state_code: activeCase.state_code,
        child_age_months: activeCase.child_age_months,
        primary_home_language: activeCase.primary_home_language,
        medicaid_required: activeCase.medicaid_required,
        concern_domain: activeCase.concern_domain,
        current_custodian_id: targetNode.provider_id,
        current_custodian_name: targetNode.synthetic_organization_name,
        current_custodian_role: targetNode.node_role,
        current_hop: 2,
        total_hops_planned: pathway.nodes.length === 3 ? 2 : 3,
        days_elapsed: 1,
        days_remaining_to_45: 44,
        projected_completion_day: pathway.total_expected_days,
        latest_case_update: `Dispatched ${pathway.title} (${pathway.total_expected_days}d est.).`,
        responsible_contact: targetNode.contact_title,
        recommended_next_step: activeCase.written_eval_consent_obtained
          ? pathway.transport_action_required
            ? 'Schedule NEMT Transport'
            : 'Confirm Therapy Slot'
          : 'Request Eval Consent',
        is_newly_approved: true,
      };
      setNewlyApprovedCases((prev) => [
        fallbackItem,
        ...prev.filter((item) => item.case_id !== fallbackItem.case_id),
      ]);
    } finally {
      setIsDispatchingPathway(false);
    }
  };

  const handleMutateProviderCapacity = async (
    mutation: ProviderCapacityMutationRequest
  ) => {
    const res = await mutateProviderCapacity(mutation);
    setLiveProviders(res.providers);
    setObservatoryData(res.observatory);
  };

  const handleOpenInWhatIf = (pathway: PathwayRoute) => {
    const evalNode = pathway.nodes.find(
      (n) => n.node_role === 'Multidisciplinary_Eval_Hub'
    );
    const vendorNode = pathway.nodes.find(
      (n) => n.node_role === 'EI_Therapy_Vendor'
    );
    setWhatIfSeed({
      evalId: evalNode?.provider_id,
      vendorId: vendorNode?.provider_id,
    });
    setActiveTab('whatif');
  };

  const handleWhatIfResultChange = useCallback((res: ManualWhatIfResponse) => {
    setLatestWhatIfSummary(res);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Global Top Header (Always Visible — Focused on Mississippi First Steps) */}
      <TopGlobalHeader
        activeCoordinatorId={activeCoordinatorId}
        onSelectCoordinator={handleSelectCoordinator}
        activeCase={activeCase}
        liveProviders={liveProviders}
        isChatOpen={isChatOpen}
        onToggleChat={() => setIsChatOpen((v) => !v)}
      />

      {/* Main 3-Pane Workspace: 5 Clinical Left-Sidebar Tabs + Central Content + Right Collapsible Co-Pilot */}
      <div className="flex-1 flex flex-col lg:flex-row">
        {/* Left Sidebar Navigation */}
        <nav
          aria-label="Primary Command Center Sections"
          className="w-full lg:w-64 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 p-3 lg:sticky lg:top-[6.25rem] lg:h-[calc(100vh-6.25rem)] flex lg:flex-col justify-between overflow-x-auto"
        >
          <div className="flex lg:flex-col gap-1.5 min-w-max lg:min-w-0">
            {SIDEBAR_TABS.map(({ id, shortNum, label, sublabel, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`text-left rounded-lg px-3 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-950 border border-indigo-200'
                      : 'text-slate-700 hover:bg-slate-100 border border-transparent'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      isActive ? 'text-indigo-700' : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold whitespace-nowrap">
                      {shortNum}. {label}
                    </div>
                    <div className="hidden lg:block text-[11px] text-slate-500 truncate">
                      {sublabel}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="hidden lg:block pt-3 border-t border-slate-200 text-[11px] text-slate-500 space-y-1">
            <div className="font-semibold text-slate-700">
              Mississippi Statutory Mandate
            </div>
            <p className="leading-snug">
              IDEA Part C (34 CFR § 303.310) &amp; MSDH First Steps require Evaluation + Initial IFSP within <strong>45 calendar days</strong> of Form 1037 receipt.
            </p>
          </div>
        </nav>

        {/* Central Active Tab Viewport */}
        <main className="flex-1 min-w-0 p-4 lg:p-6">
          {activeTab === 'intake' && (
            <Tab1IntakeReadiness
              activeCase={activeCase}
              routingData={routingData}
              liveProviders={liveProviders}
              submittedReceipts={submittedReceipts}
              onApplyPreset={handleApplyPreset}
              onUpdateCase={setActiveCase}
              onForm1037Submitted={handleForm1037Submitted}
            />
          )}

          {activeTab === 'routing' && (
            <Tab2PathwayRouting
              activeCase={activeCase}
              routingData={routingData}
              isDispatching={isDispatchingPathway}
              onApprovePathway={handleApprovePathway}
              onOpenInWhatIf={handleOpenInWhatIf}
            />
          )}

          {activeTab === 'whatif' && (
            <Tab3WhatIfSimulator
              activeState={activeState}
              activeCoordinatorId={activeCoordinatorId}
              activeCase={activeCase}
              liveProviders={liveProviders}
              onMutateProviderCapacity={handleMutateProviderCapacity}
              initialEvalHubId={whatIfSeed.evalId}
              initialVendorId={whatIfSeed.vendorId}
              onWhatIfResultChange={handleWhatIfResultChange}
            />
          )}

          {activeTab === 'observatory' && (
            <Tab4CaseObservatory
              observatoryData={observatoryData}
              newlyApprovedCases={newlyApprovedCases}
              onInspectHistoricalChain={setInspectedHistoricalChainId}
            />
          )}

          {activeTab === 'equity' && (
            <Tab5EquityAndBounceAudit observatoryData={observatoryData} />
          )}
        </main>

        {/* Persistent Right-Hand Collapsible Drawer: Coordinator Clarification Co-Pilot */}
        <ClarificationCoPilotDrawer
          isOpen={isChatOpen}
          onClose={() => setIsChatOpen(false)}
          activeState={activeState}
          activeCoordinatorId={activeCoordinatorId}
          activeCase={activeCase}
          routingSummary={routingData}
          whatIfSummary={latestWhatIfSummary}
          inspectedHistoricalChainId={inspectedHistoricalChainId}
        />
      </div>

      {/* Modal: Official 45-Day Pathway & Bottleneck Brief + Bilingual Caregiver Action Note */}
      {approvedBriefPathway && (
        <OfficialPathwayBriefModal
          isOpen={Boolean(approvedBriefPathway)}
          onClose={() => setApprovedBriefPathway(null)}
          intakeCase={activeCase}
          selectedPath={approvedBriefPathway}
          routingData={routingData}
        />
      )}
    </div>
  );
}
