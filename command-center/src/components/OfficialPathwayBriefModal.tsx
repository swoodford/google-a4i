import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Printer,
  X,
} from 'lucide-react';
import {
  CanonicalIntakeCase,
  CaregiverBilingualNote,
  PathwayRoute,
  RoutingRecommendationResponse,
} from '../types/domain';
import { STATE_PROGRAMS } from '../data/mockMultiStateData';
import { buildCaregiverNote } from '../utils/graphEngine';
import { fetchAgentCaregiverNote } from '../services/api';

interface OfficialPathwayBriefModalProps {
  isOpen: boolean;
  onClose: () => void;
  intakeCase: CanonicalIntakeCase;
  selectedPath: PathwayRoute;
  routingData: RoutingRecommendationResponse;
}

export const OfficialPathwayBriefModal: React.FC<
  OfficialPathwayBriefModalProps
> = ({ isOpen, onClose, intakeCase, selectedPath, routingData }) => {
  const [copied, setCopied] = useState(false);
  // Agent-written bilingual note for the approved route (the template note shows until it arrives).
  const [agentNote, setAgentNote] = useState<CaregiverBilingualNote | null>(null);
  const [noteStatus, setNoteStatus] = useState<'idle' | 'loading' | 'ready' | 'unavailable'>('idle');
  useEffect(() => {
    if (!isOpen) return;
    let mounted = true;
    setAgentNote(null);
    setNoteStatus('loading');
    fetchAgentCaregiverNote(intakeCase, selectedPath, routingData.statutory_due_date).then((n) => {
      if (!mounted) return;
      setAgentNote(n);
      setNoteStatus(n ? 'ready' : 'unavailable');
    });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, selectedPath.route_id, intakeCase.case_id]);

  if (!isOpen) return null;

  const meta = STATE_PROGRAMS[intakeCase.state_code];
  const note =
    agentNote ??
    buildCaregiverNote(intakeCase, selectedPath, routingData.statutory_due_date);

  const briefPlainText = `OFFICIAL 45-DAY PATHWAY & BOTTLENECK BRIEF (${meta.program_name})
Statutory Mandate: IDEA Part C (34 CFR § 303.310) — Due ${routingData.statutory_due_date}
Case: ${intakeCase.case_id} | Age: ${intakeCase.child_age_months}m | Language: ${intakeCase.primary_home_language} | Tract GEOID: "${intakeCase.child_home_tract_geoid}"

1. TRACED HOP TIMELINE VS. 45-DAY CAP:
   Approved Route: ${selectedPath.title}
   Expected Total Completion: ${selectedPath.total_expected_days} Calendar Days (${Math.abs(selectedPath.days_vs_45_limit)}d buffer under Day 45 limit; saves ${selectedPath.days_saved_vs_counterfactual ?? 0}d vs ${routingData.counterfactual_status_quo.total_expected_days}d status-quo bounce route)

2. VERIFIED [SYNTHETIC] PROVIDER SEQUENCE:
   ${selectedPath.nodes.map((n, i) => `Hop ${i}: ${n.provider_id} (${n.synthetic_organization_name}) — ${n.median_internal_wait_days}d internal wait, ${n.distance_km} km`).join('\n   ')}

3. REGIONAL BOUNCE-HUB NOTE:
   ${routingData.regional_bounce_hub_warning}

4. HOME TRACT & STATEWIDE SCREENING CONTEXT (Racial audit_* Excluded from Routing):
   Tract "${routingData.tract_context.census_tract_geoid}" Poverty: ${(routingData.tract_context.poverty_rate * 100).toFixed(1)}% | Zero-Vehicle: ${(routingData.tract_context.no_vehicle_rate * 100).toFixed(1)}%
   ${selectedPath.transport_recommendation || 'Local / home-visit accessible'}

5. BILINGUAL CAREGIVER ACTION NOTE (ENGLISH / ESPAÑOL):
   [EN] ${note.english_title}
   ${note.english_steps.join('\n   ')}
   ${note.english_reassurance}

   [ES] ${note.spanish_title}
   ${note.spanish_steps.join('\n   ')}
   ${note.spanish_reassurance}
`;

  const handleCopyBrief = async () => {
    await navigator.clipboard.writeText(briefPlainText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="brief-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white rounded-xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Pathway Approved &amp; Added to Tab 4 Active Watchlist</span>
            </div>
            <h2
              id="brief-modal-title"
              className="text-lg font-display font-bold text-slate-900 mt-0.5"
            >
              Official 45-Day Pathway &amp; Bottleneck Brief — {intakeCase.case_id}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyBrief}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copied ? 'Copied Brief' : 'Copy Full Brief'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Official Pathway Brief modal"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Modal Body containing all 5 Challenge Deliverables */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs text-slate-700">
          {/* Deliverable 1 & 2: Traced Hop Timeline + Verified Provider Sequence */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-200 p-4 space-y-1.5">
              <div className="text-[11px] font-semibold text-indigo-700">
                01. Traced Hop Timeline vs. 45-Day Statutory Cap
              </div>
              <div className="text-sm font-display font-bold text-slate-900">
                {selectedPath.title}
              </div>
              <div className="font-mono text-xs text-emerald-700 font-semibold tabular-nums">
                Projected: {selectedPath.total_expected_days} Days · Statutory Due: {routingData.statutory_due_date} ({Math.abs(selectedPath.days_vs_45_limit)}d safety buffer)
              </div>
              <p className="text-slate-600 leading-relaxed">
                Saves <strong>{selectedPath.days_saved_vs_counterfactual ?? 0} calendar days</strong> compared to the {routingData.counterfactual_status_quo.total_expected_days}-day historical paper-fax bounce trajectory, preventing 36-month Part C aging-out.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 p-4 space-y-1.5">
              <div className="text-[11px] font-semibold text-indigo-700">
                02. Verified [Synthetic] Provider Sequence
              </div>
              <ol className="space-y-1.5">
                {selectedPath.nodes.map((node, idx) => (
                  <li key={`${node.provider_id}-${idx}`} className="flex items-start justify-between gap-2">
                    <span>
                      <strong className="font-mono text-slate-900">Hop {idx}:</strong>{' '}
                      {node.synthetic_organization_name} ({node.provider_id})
                    </span>
                    <span className="font-mono text-slate-600 shrink-0 tabular-nums">
                      {node.median_internal_wait_days}d · {node.distance_km.toFixed(1)}km
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* Deliverable 3 & 4: Regional Bounce-Hub Note + Tract & Transport Context */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-200 p-4 space-y-1">
              <div className="text-[11px] font-semibold text-indigo-700">
                03. Regional Bounce-Hub Bottleneck Note
                {routingData.agent_insight?.status === 'ready' && (
                  <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">ADK agent</span>
                )}
              </div>
              <p className="text-slate-700 leading-relaxed">
                {routingData.regional_bounce_hub_warning}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 p-4 space-y-1">
              <div className="text-[11px] font-semibold text-indigo-700">
                04. Tract Socioeconomic &amp; Transport Guardrail Context
              </div>
              <p className="text-slate-700 leading-relaxed">
                GEOID <code className="font-mono">&quot;{routingData.tract_context.census_tract_geoid}&quot;</code> · Poverty {(routingData.tract_context.poverty_rate * 100).toFixed(1)}% · Zero-Vehicle {(routingData.tract_context.no_vehicle_rate * 100).toFixed(1)}% · Statewide NSCH Non-English Screening {routingData.nsch_language_stratum.developmental_screening_rate_pct}%.{' '}
                <strong>{selectedPath.transport_recommendation || 'Local proximity route selected.'}</strong>
              </p>
            </div>
          </div>

          {/* Deliverable 5: Side-by-Side Bilingual (English / Español) Plain-Language Caregiver Action Note */}
          <div className="rounded-lg border border-indigo-200 bg-indigo-50/30 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900">
                05. Plain-Language Bilingual Caregiver Action Note (Zero Bureaucratic Jargon)
              </div>
              <span className="text-[11px] text-slate-500">
                {noteStatus === 'ready'
                  ? 'Written by the ADK agent (Gemini) for this route · ready for SMS / printed handout'
                  : noteStatus === 'loading'
                    ? 'Template note shown · ADK agent is writing a route-specific note…'
                    : 'Template note · ready for SMS / printed handout'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* English Column */}
              <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-2">
                <div className="text-xs font-display font-bold text-slate-900">
                  English — {note.english_title}
                </div>
                <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                  {note.english_steps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
                <p className="pt-2 border-t border-slate-100 text-[11px] font-medium text-emerald-800">
                  {note.english_reassurance}
                </p>
              </div>

              {/* Español Column */}
              <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-2">
                <div className="text-xs font-display font-bold text-slate-900">
                  Español — {note.spanish_title}
                </div>
                <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                  {note.spanish_steps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
                <p className="pt-2 border-t border-slate-100 text-[11px] font-medium text-emerald-800">
                  {note.spanish_reassurance}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
