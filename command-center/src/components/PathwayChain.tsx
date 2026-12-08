import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  MapPin,
  Phone,
  RotateCcw,
  Zap,
} from 'lucide-react';
import {
  CareNode,
  NodeRole,
  PathwayRoute,
  ReferralHandoffEdge,
  TransmissionChannel,
} from '../types/domain';

interface PathwayChainProps {
  pathway: PathwayRoute;
  compact?: boolean;
}

const ROLE_LABELS: Record<NodeRole, string> = {
  Screening_Pediatric_Clinic: 'Hop 0 · Clinic',
  Part_C_Intake_Coordinator: 'Hop 1 · Coordinator',
  Multidisciplinary_Eval_Hub: 'Hop 2 · Eval Hub',
  EI_Therapy_Vendor: 'Final · Vendor',
};

function ChannelIcon({ channel }: { channel: TransmissionChannel }) {
  if (channel === 'ehr_electronic_portal') {
    return <Zap className="w-3.5 h-3.5 text-indigo-600 shrink-0" aria-hidden="true" />;
  }
  if (channel === 'paper_fax') {
    return <FileSpreadsheet className="w-3.5 h-3.5 text-rose-600 shrink-0" aria-hidden="true" />;
  }
  return <Phone className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />;
}

function formatChannelName(channel: TransmissionChannel): string {
  if (channel === 'ehr_electronic_portal') return 'ehr_electronic_portal';
  if (channel === 'paper_fax') return 'paper_fax';
  return 'phone_voicemail';
}

export const PathwayChain: React.FC<PathwayChainProps> = ({
  pathway,
  compact = false,
}) => {
  const maxTimelineScale = 80; // Calendar days scale so 45-day federal limit sits cleanly at 56.25%
  const federalLimitPct = (45 / maxTimelineScale) * 100;

  // Build segmented durations per hop (node internal wait + incoming edge wait)
  const segments = pathway.nodes.map((node, index) => {
    const incomingEdge: ReferralHandoffEdge | undefined =
      index > 0 ? pathway.edges[index - 1] : undefined;
    const rawDays =
      node.median_internal_wait_days + (incomingEdge?.handoff_wait_days ?? 0);
    return {
      id: `${node.provider_id}-${index}`,
      label:
        index === 0
          ? 'Clinic Referral'
          : incomingEdge?.is_re_referral_bounce
          ? 'Re-Referral Bounce'
          : node.node_role === 'Part_C_Intake_Coordinator'
          ? 'Intake Triage'
          : node.node_role === 'Multidisciplinary_Eval_Hub'
          ? 'Multidisciplinary Eval'
          : 'IFSP Therapy Start',
      rawDays,
      isBounce: Boolean(incomingEdge?.is_re_referral_bounce),
      isFax: incomingEdge?.transmission_channel === 'paper_fax',
    };
  });

  const rawSum = Math.max(
    1,
    segments.reduce((acc, s) => acc + s.rawDays, 0)
  );

  return (
    <div className="space-y-4">
      {/* Horizontal Node-and-Edge Graph Flow */}
      <div className="overflow-x-auto pb-2">
        <div className="flex items-stretch gap-2 min-w-max">
          {pathway.nodes.map((node: CareNode, idx: number) => {
            const edge: ReferralHandoffEdge | undefined = pathway.edges[idx];
            const incomingBounce =
              idx > 0 && pathway.edges[idx - 1]?.is_re_referral_bounce;
            const outgoingBounce = Boolean(edge?.is_re_referral_bounce);

            return (
              <React.Fragment key={`${node.provider_id}-${idx}`}>
                {/* CareNode Vertex Card */}
                <div
                  className={`w-60 rounded-lg border p-3 flex flex-col justify-between transition-colors ${
                    outgoingBounce
                      ? 'bg-rose-50/60 border-rose-300'
                      : incomingBounce
                      ? 'bg-amber-50/50 border-amber-300'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1.5 text-[11px] text-slate-500 font-medium">
                      <span className="truncate">{ROLE_LABELS[node.node_role]}</span>
                      <span className="font-mono text-slate-700 font-semibold tabular-nums whitespace-nowrap shrink-0">
                        {node.provider_id}
                      </span>
                    </div>

                    <div className="mt-1 text-xs font-semibold text-slate-900 leading-snug">
                      {node.synthetic_organization_name}
                    </div>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-slate-100 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                      <span>
                        Internal wait:{' '}
                        <strong className="font-mono text-slate-900">
                          {node.median_internal_wait_days}d
                        </strong>
                      </span>
                      <span>
                        Queue:{' '}
                        <strong
                          className={`font-mono ${
                            node.active_waitlist_count > node.monthly_slot_capacity
                              ? 'text-rose-700'
                              : 'text-slate-900'
                          }`}
                        >
                          {node.active_waitlist_count}/{node.monthly_slot_capacity}
                        </strong>
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <MapPin className="w-3 h-3 text-slate-400" aria-hidden="true" />
                        {node.distance_km.toFixed(1)} km
                      </span>
                      <span className="truncate">
                        {node.accepts_medicaid ? 'Medicaid' : 'Private-Only'}
                        {' · '}
                        {node.bilingual_services_listed ? 'Bilingual' : 'English-Only'}
                        {node.part_c_vendor_enrolled ? ' · Part C' : ''}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Directional ReferralHandoff Edge Connector */}
                {edge && (
                  <div className="w-44 flex flex-col justify-center items-center px-1.5 shrink-0">
                    {edge.is_re_referral_bounce && (
                      <div className="mb-1.5 w-full rounded border border-rose-300 bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-800 flex items-center gap-1">
                        <RotateCcw className="w-3 h-3 text-rose-700 shrink-0" aria-hidden="true" />
                        <span className="truncate" title={edge.bounce_reason}>
                          Re-Referral Bounce
                        </span>
                      </div>
                    )}

                    <div className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px]">
                      <div className="flex items-center justify-between gap-1 font-mono text-[10px] text-slate-700">
                        <span className="inline-flex items-center gap-1 truncate">
                          <ChannelIcon channel={edge.transmission_channel} />
                          <span className="truncate">
                            {formatChannelName(edge.transmission_channel)}
                          </span>
                        </span>
                        <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                      </div>

                      <div className="mt-1 flex items-center justify-between text-[10px] text-slate-600 tabular-nums">
                        <span>
                          +<strong className="font-mono text-slate-900">{edge.handoff_wait_days}d</strong> handoff
                        </span>
                        <span
                          className={
                            edge.dropoff_rate_pct >= 15
                              ? 'text-rose-700 font-medium'
                              : 'text-slate-500'
                          }
                        >
                          {edge.dropoff_rate_pct}% drop
                        </span>
                      </div>
                    </div>

                    {!compact && (
                      <p
                        className="mt-1 text-[10px] text-slate-500 text-center line-clamp-2 leading-tight"
                        title={edge.bounce_reason || edge.handoff_reason}
                      >
                        {edge.bounce_reason || edge.handoff_reason}
                      </p>
                    )}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Segmented Cumulative 45-Day Timeline Bar */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-7 text-xs">
          <div className="flex items-center gap-2">
            {pathway.compliant_45d ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" aria-hidden="true" />
            )}
            <span className="font-semibold text-slate-900">
              Cumulative Statutory Timeline:{' '}
              <span
                className={`font-mono tabular-nums ${
                  pathway.compliant_45d ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {pathway.total_expected_days} Calendar Days
              </span>
            </span>
            <span className="text-slate-400" aria-hidden="true">
              ·
            </span>
            <span
              className={`font-medium tabular-nums ${
                pathway.compliant_45d ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {pathway.compliant_45d
                ? `${Math.abs(pathway.days_vs_45_limit)}d under Day 45 federal limit`
                : `+${pathway.days_vs_45_limit}d Statutory Breach (>45d)`}
            </span>
          </div>

          <div className="text-xs text-slate-600 tabular-nums">
            Drop-off risk:{' '}
            <strong className="font-mono text-slate-900">
              {pathway.cumulative_dropoff_risk_pct}%
            </strong>
            {' · '}
            Max travel:{' '}
            <strong className="font-mono text-slate-900">
              {pathway.max_travel_km.toFixed(1)} km
            </strong>
          </div>
        </div>

        <div className="relative h-7 w-full rounded bg-slate-200/80 overflow-visible flex items-center">
          {/* Segmented bars */}
          <div className="h-full w-full rounded overflow-hidden flex">
            {segments.map((seg, i) => {
              const totalWidthPct = Math.min(
                100,
                (pathway.total_expected_days / maxTimelineScale) * 100
              );
              const segWidthPct = (seg.rawDays / rawSum) * totalWidthPct;
              const palette = seg.isBounce
                ? 'bg-rose-600 text-white'
                : !pathway.compliant_45d && i >= 2
                ? 'bg-rose-500 text-white'
                : i === 0
                ? 'bg-slate-600 text-white'
                : i === 1
                ? 'bg-indigo-600 text-white'
                : i === 2
                ? 'bg-emerald-600 text-white'
                : 'bg-teal-600 text-white';

              return (
                <div
                  key={seg.id}
                  style={{ width: `${segWidthPct}%` }}
                  className={`h-full flex items-center justify-center px-1.5 text-[10px] font-medium truncate border-r border-white/30 ${palette}`}
                  title={`${seg.label}: ~${Math.round(
                    (seg.rawDays / rawSum) * pathway.total_expected_days
                  )}d`}
                >
                  <span className="truncate">
                    {seg.label} ({Math.round((seg.rawDays / rawSum) * pathway.total_expected_days)}d)
                  </span>
                </div>
              );
            })}
          </div>

          {/* Crisp Vertical Dashed Marker at Day 45 Federal Limit */}
          <div
            style={{ left: `${federalLimitPct}%` }}
            className="absolute -top-1.5 -bottom-1.5 border-l-2 border-dashed border-slate-900 pointer-events-none z-10"
          >
            <span className="absolute -top-5 -translate-x-1/2 whitespace-nowrap text-[10px] font-mono font-semibold text-slate-900 bg-white px-1.5 py-0.5 rounded border border-slate-300">
              Day 45 Federal Limit
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
