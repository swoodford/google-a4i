import React, { useState } from 'react';
import {
  AlertOctagon,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  FileCheck2,
  Sliders,
  Sparkles,
} from 'lucide-react';
import type {
  CanonicalIntakeCase,
  PathwayRoute,
  RoutingRecommendationResponse,
} from '../types/domain';
import { PathwayChain } from './PathwayChain';

interface Tab2PathwayRoutingProps {
  activeCase: CanonicalIntakeCase;
  routingData: RoutingRecommendationResponse;
  isDispatching?: boolean;
  onApprovePathway: (pathway: PathwayRoute) => void;
  onOpenInWhatIf: (pathway: PathwayRoute) => void;
}

export const Tab2PathwayRouting: React.FC<Tab2PathwayRoutingProps> = ({
  activeCase,
  routingData,
  isDispatching,
  onApprovePathway,
  onOpenInWhatIf,
}) => {
  const cf = routingData.counterfactual_status_quo;
  const exec = routingData.pipeline_execution;
  const [showPipelineQueries, setShowPipelineQueries] = useState<boolean>(false);

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="bg-white rounded-lg border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-display font-bold text-slate-900">
              Pathway Recommendations &amp; Counterfactual Bounce Analysis
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Comparing the historical status-quo <code className="font-mono text-xs">paper_fax</code> trajectory for{' '}
              <strong className="text-slate-900">{activeCase.case_id}</strong> ({activeCase.child_age_months}m,{' '}
              {activeCase.primary_home_language}, Medicaid={activeCase.medicaid_required ? 'Yes' : 'No'},{' '}
              {activeCase.concern_domain}, GEOID{' '}
              <code className="font-mono text-xs">&quot;{activeCase.child_home_tract_geoid}&quot;</code>) against live ISO GQL{' '}
              <strong className="text-emerald-700">&lt;=45-calendar-day</strong> compliant graph routes.
            </p>
          </div>
          <div className="text-right text-xs tabular-nums">
            <div className="text-slate-500">Federal 45-Day IFSP Deadline</div>
            <div className="font-mono text-sm font-bold text-slate-900">
              {routingData.statutory_due_date}
            </div>
          </div>
        </div>

        {/* ADK agent cross-check (Gemini + live ReferralGraph tools), loaded in the background */}
        {routingData.agent_insight && (
          <div className="pt-3 border-t border-slate-200 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-indigo-800">ADK agent cross-check · Gemini + live ReferralGraph</span>
              <span
                className={`px-1.5 py-0.5 rounded font-semibold ${
                  routingData.agent_insight.status === 'ready'
                    ? 'bg-emerald-100 text-emerald-800'
                    : routingData.agent_insight.status === 'loading'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {routingData.agent_insight.status === 'ready'
                  ? 'Live'
                  : routingData.agent_insight.status === 'loading'
                    ? 'Agent analyzing the graph… (usually 15–30 s)'
                    : 'Agent unavailable · built-in engine results shown'}
              </span>
            </div>
            {routingData.agent_insight.status === 'ready' && (
              <>
                <p className="text-slate-700 leading-relaxed">{routingData.agent_insight.route_summary}</p>
                <p className="text-slate-700 leading-relaxed">{routingData.agent_insight.hub_warning}</p>
                {routingData.agent_insight.tool_calls && routingData.agent_insight.tool_calls.length > 0 && (
                  <p className="text-[11px] text-slate-500 font-mono">
                    Tools run: {routingData.agent_insight.tool_calls.map((t) => t.summary.split(':')[0].split('(')[0]).join(', ')}
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {/* Dynamic Graph Traversal Funnel & Query Disclosure */}
        {exec && (
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
              <div className="flex flex-wrap items-center gap-2 text-slate-700">
                <Database className="w-3.5 h-3.5 text-indigo-700 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="font-mono text-slate-900">
                    {exec.candidate_combinations_evaluated}
                  </strong>{' '}
                  Multi-Hop Combinations Traversed
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span>
                  <strong className="font-mono text-rose-700">
                    {exec.pruned_capability_mismatch_count}
                  </strong>{' '}
                  Pruned (Language / Medicaid Mismatch)
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span>
                  <strong className="font-mono text-amber-700">
                    {exec.pruned_over_45d_count}
                  </strong>{' '}
                  Pruned (&gt;45d Queue)
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span>
                  Consent Hold:{' '}
                  <strong className="font-mono text-slate-900">
                    +{exec.consent_hold_days_applied}d
                  </strong>
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span>
                  Specialist Factor:{' '}
                  <strong className="font-mono text-slate-900">
                    +{exec.domain_specialist_days_applied}d
                  </strong>
                </span>
              </div>

              <button
                type="button"
                aria-expanded={showPipelineQueries}
                onClick={() => setShowPipelineQueries((v) => !v)}
                className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <span>
                  {showPipelineQueries
                    ? 'Hide BigQuery SQL & ISO GQL Pipeline Queries'
                    : 'Inspect BigQuery SQL & ISO GQL Pipeline Queries'}
                </span>
                {showPipelineQueries ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>

            {showPipelineQueries && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
                {exec.stages.map((stage) => (
                  <div
                    key={stage.stage_number}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        0{stage.stage_number}. {stage.stage_title}
                      </span>
                      <span className="font-mono text-[11px] text-indigo-700 shrink-0">
                        {stage.engine_target}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      {stage.summary_detail}
                    </p>
                    <pre className="rounded bg-slate-950 text-slate-100 p-2.5 text-[11px] font-mono overflow-x-auto leading-relaxed">
                      {stage.parameterized_query}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* TOP SECTION: Counterfactual Baseline ("What Happens on the Older Status-Quo Route?") */}
      <section
        aria-label="Counterfactual Historical Status-Quo Route"
        className="rounded-lg border border-rose-300 bg-rose-50/40 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-800">
              <AlertOctagon className="w-4 h-4 text-rose-700 shrink-0" aria-hidden="true" />
              <span>Counterfactual Baseline — What Happens on the Older Status-Quo Route?</span>
            </div>
            <h2 className="text-base font-display font-bold text-slate-900">
              {cf.title}
            </h2>
            <p className="text-xs text-slate-700 max-w-3xl">
              {cf.why_selected_summary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 bg-white rounded-lg border border-rose-200 px-4 py-2.5 tabular-nums">
            <div>
              <div className="text-[11px] text-slate-500">Projected Total Time</div>
              <div className="text-base font-mono font-bold text-rose-700">
                ~{cf.total_expected_days} Days ({cf.days_vs_45_limit > 0 ? `+${cf.days_vs_45_limit}d Breach` : `${cf.days_vs_45_limit}d`})
              </div>
            </div>
            <div className="h-8 w-px bg-slate-200" aria-hidden="true" />
            <div>
              <div className="text-[11px] text-slate-500">Cumulative Drop-Off</div>
              <div className="text-base font-mono font-bold text-rose-700">
                ~{cf.cumulative_dropoff_risk_pct}%
              </div>
            </div>
            {cf.triggers_age_out_before_ifsp && (
              <>
                <div className="h-8 w-px bg-slate-200" aria-hidden="true" />
                <div>
                  <div className="text-[11px] text-rose-700 font-semibold">36m Age-Out Consequence</div>
                  <div className="text-xs font-bold text-rose-900">
                    Ages Out Before IFSP Therapy!
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        <PathwayChain pathway={cf} />
      </section>

      {/* MIDDLE SECTION: 3 Compliant <=45-Day Recommended Pathways */}
      <section aria-label="Recommended Compliant Pathways" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-display font-bold text-slate-900">
            3 Verified &lt;=45-Day ReferralGraph Pathways
          </h2>
          <span className="text-xs text-slate-600">
            Ranked dynamically from Tract &quot;{activeCase.child_home_tract_geoid}&quot; ST_DISTANCE &amp; live provider queue utilization
          </span>
        </div>

        {/* Side-by-Side 3-Option Summary Comparison Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {routingData.recommended_paths.map((route) => (
            <div
              key={`${route.route_id}-summary`}
              className={`rounded-lg border p-4 flex flex-col justify-between bg-white ${
                route.is_recommended ? 'border-indigo-600' : 'border-slate-200'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`font-semibold ${
                      route.is_recommended
                        ? 'text-indigo-700'
                        : route.is_conditional_fast_track
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {route.badge_label}
                  </span>
                  <span className="font-mono text-emerald-700 font-semibold tabular-nums">
                    Saves {route.days_saved_vs_counterfactual}d
                  </span>
                </div>
                <h3 className="text-sm font-display font-bold text-slate-900">
                  {route.title}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {route.why_selected_summary}
                </p>
                {route.conditional_eligibility_note && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                    {route.conditional_eligibility_note}
                  </p>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs tabular-nums text-slate-600">
                <span>
                  Hops: <strong className="font-mono text-slate-900">{route.nodes.length - 1}</strong>
                </span>
                <span>
                  Drop-off: <strong className="font-mono text-slate-900">{route.cumulative_dropoff_risk_pct}%</strong>
                </span>
                <span>
                  Max travel: <strong className="font-mono text-slate-900">{route.max_travel_km.toFixed(1)} km</strong>
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Detailed Multi-Hop Graph Cards for Each Option */}
        <div className="space-y-5">
          {routingData.recommended_paths.map((route) => (
            <article
              key={route.route_id}
              className={`rounded-lg border bg-white p-5 space-y-4 ${
                route.is_recommended ? 'border-indigo-600' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {route.is_recommended ? (
                      <span className="inline-flex items-center gap-1 font-bold text-indigo-700">
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Primary Recommended Route</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>&lt;=45-Day Statutory Compliant Alternative</span>
                      </span>
                    )}
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                      {route.total_expected_days} Calendar Days (Saves {route.days_saved_vs_counterfactual}d vs. Status Quo)
                    </span>
                  </div>

                  <h3 className="text-base font-display font-bold text-slate-900">
                    {route.title}
                  </h3>
                  <p className="text-xs text-slate-600">{route.subtitle}</p>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenInWhatIf(route)}
                    className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open in What-If Simulator</span>
                  </button>

                  <button
                    type="button"
                    disabled={isDispatching}
                    onClick={() => onApprovePathway(route)}
                    className="h-9 px-4 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {isDispatching
                        ? 'Dispatching...'
                        : 'Approve & Dispatch Referral'}
                    </span>
                  </button>
                </div>
              </div>

              {route.transport_action_required && route.transport_recommendation && (
                <div className="rounded-md border border-amber-300 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950 flex items-center gap-2">
                  <Car className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
                  <span>
                    <strong>Zero-Vehicle Transport Action Attached:</strong> {route.transport_recommendation}
                  </span>
                </div>
              )}

              {route.is_conditional_fast_track && route.conditional_eligibility_note && (
                <div className="rounded-md border border-amber-300 bg-amber-50/60 px-3.5 py-2 text-xs text-amber-950">
                  <strong>Fast-Track Eligibility Rule:</strong> {route.conditional_eligibility_note}
                </div>
              )}

              <PathwayChain pathway={route} />
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
