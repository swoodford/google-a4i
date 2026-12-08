import React from 'react';
import {
  Building2,
  MapPin,
  MessageSquareText,
  ShieldCheck,
} from 'lucide-react';
import type { CanonicalIntakeCase, CareNode } from '../types/domain';
import { getDataSource } from '../services/api';
import {
  getProvidersForState,
  STATE_PROGRAMS,
} from '../data/mockMultiStateData';

interface TopGlobalHeaderProps {
  activeCoordinatorId: string;
  onSelectCoordinator: (providerId: string) => void;
  activeCase: CanonicalIntakeCase;
  liveProviders?: CareNode[];
  isChatOpen: boolean;
  onToggleChat: () => void;
}

export const TopGlobalHeader: React.FC<TopGlobalHeaderProps> = ({
  activeCoordinatorId,
  onSelectCoordinator,
  activeCase,
  liveProviders,
  isChatOpen,
  onToggleChat,
}) => {
  const meta = STATE_PROGRAMS.MS;
  const sourceProviders =
    liveProviders && liveProviders.length > 0
      ? liveProviders
      : getProvidersForState('MS');
  const coordinatorNodes: CareNode[] = sourceProviders.filter(
    (n) => n.node_role === 'Part_C_Intake_Coordinator'
  );

  return (
    <header className="bg-white border-b border-slate-200 lg:sticky lg:top-0 z-30">
      {/* Top Row: Clean Workspace Identity, Mississippi First Steps Jurisdiction Focus, Coordinator Hub, and Co-Pilot */}
      <div className="px-4 lg:px-6 py-2.5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        {/* Brand Identity */}
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-indigo-700 text-white flex items-center justify-center font-display font-bold text-sm shrink-0">
            FM
          </div>
          <div className="min-w-0">
            <div className="text-sm font-display font-bold text-slate-900 leading-snug">
              First Milestones — Mississippi First Steps Part C Command Center
            </div>
            <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
              <span>34 CFR § 303.310 (45-Day IFSP Clock)</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-700 font-medium">
                100% [Synthetic] MS Provider &amp; Referral Network · Real US Census ACS Tracts · Statewide NSCH
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  getDataSource() === 'bigquery'
                    ? 'px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold'
                    : 'px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold'
                }
              >
                {getDataSource() === 'bigquery' ? 'Live: BigQuery ReferralGraph' : 'Demo data'}
              </span>
            </div>
          </div>
        </div>

        {/* Right Controls: Dedicated MS Jurisdiction Context, Regional Intake Hub Selector, Co-Pilot Toggle */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center gap-2 text-xs text-slate-800">
            <MapPin className="w-3.5 h-3.5 text-indigo-700 shrink-0" aria-hidden="true" />
            <span className="font-semibold text-slate-900 whitespace-nowrap">
              Mississippi (FIPS &quot;{meta.state_fips}&quot;)
            </span>
            <span className="text-slate-400" aria-hidden="true">·</span>
            <span className="text-rose-700 font-mono font-semibold tabular-nums whitespace-nowrap">
              {meta.timely_ifsp_pct}% Timely IFSP
            </span>
          </div>

          <div className="flex items-center gap-1.5 min-w-0 w-full sm:w-auto">
            <label
              htmlFor="global-coordinator-select"
              className="text-xs font-medium text-slate-600 whitespace-nowrap shrink-0 inline-flex items-center gap-1"
            >
              <Building2 className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <span>MSDH District Hub:</span>
            </label>
            <select
              id="global-coordinator-select"
              aria-label="Select Mississippi Regional Part C Intake Coordinator Hub"
              value={activeCoordinatorId}
              onChange={(e) => onSelectCoordinator(e.target.value)}
              className="h-9 min-w-0 flex-1 sm:w-64 rounded-lg border border-slate-300 bg-white px-2 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            >
              {coordinatorNodes.map((hub) => (
                <option key={hub.provider_id} value={hub.provider_id}>
                  {hub.provider_id} · {hub.synthetic_organization_name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onToggleChat}
            aria-expanded={isChatOpen}
            className={`h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isChatOpen
                ? 'bg-indigo-700 text-white hover:bg-indigo-800'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            <MessageSquareText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isChatOpen ? 'Hide Co-Pilot' : 'Clarification Co-Pilot'}</span>
          </button>
        </div>
      </div>

      {/* Sub-bar: Active MSDH Form 1037 Case Context */}
      <div className="px-4 lg:px-6 py-2 bg-slate-50 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-slate-700">
          <span className="font-semibold text-slate-900">Active Form 1037 Case:</span>
          <span className="font-mono font-semibold text-indigo-700 tabular-nums">
            {activeCase.case_id}
          </span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span
            className={`font-medium tabular-nums ${
              activeCase.child_age_months >= 33
                ? 'text-rose-700 font-semibold'
                : activeCase.child_age_months >= 30
                ? 'text-amber-700 font-semibold'
                : 'text-slate-700'
            }`}
          >
            {activeCase.child_age_months}m old (36m cutoff)
          </span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span>{activeCase.primary_home_language}</span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span>{activeCase.medicaid_required ? 'MS Medicaid' : 'Commercial'}</span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span>
            {activeCase.has_vehicle ? 'Vehicle Available' : 'Zero Household Vehicles'}
          </span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="font-mono text-slate-600 tabular-nums">
            Tract GEOID &quot;{activeCase.child_home_tract_geoid}&quot;
          </span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="font-mono text-emerald-700 font-medium tabular-nums">
            {activeCase.written_eval_consent_obtained
              ? 'Eval Consent Signed'
              : 'Eval Consent Pending (+3d)'}
          </span>
        </div>

        <div className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
          <span>Official {meta.official_form_code} Workflow</span>
        </div>
      </div>
    </header>
  );
};
