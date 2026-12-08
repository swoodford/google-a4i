import React, { useMemo, useState } from 'react';
import { NodeRole, ObservatoryDatasetResponse } from '../types/domain';

const C = {
  ink: '#0f172a',
  muted: '#64748b',
  grid: '#e2e8f0',
  ok: '#0d9488',
  warn: '#d97706',
  bad: '#dc2626',
  blue: '#2563eb',
  slate: '#94a3b8',
};

const ROLE_COL: Record<NodeRole, number> = {
  Screening_Pediatric_Clinic: 0,
  Part_C_Intake_Coordinator: 1,
  Multidisciplinary_Eval_Hub: 2,
  EI_Therapy_Vendor: 3,
};
const ROLE_LABEL = ['Clinics', 'Intake coordinators', 'Evaluation hubs', 'Therapy vendors'];

const Card: React.FC<{ title: string; note: string; children: React.ReactNode }> = ({ title, note, children }) => (
  <section className="bg-white rounded-lg border border-slate-200 overflow-hidden">
    <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
      <h2 className="text-base font-display font-bold text-slate-900">{title}</h2>
      <p className="text-xs text-slate-600 mt-0.5">{note}</p>
    </div>
    <div className="p-4">{children}</div>
  </section>
);

const short = (name: string) =>
  name.replace(/\s*\[Synthetic\]/, '').replace(/Regional Part C Intake & Service Coordination/, 'Intake').slice(0, 26);

/** Referral network built from every historical chain's real handoffs. Edge width = volume, red = re-referral bounce. */
export const LiveReferralNetwork: React.FC<{ data: ObservatoryDatasetResponse }> = ({ data }) => {
  const [hover, setHover] = useState<string | null>(null);
  const g = useMemo(() => {
    const nodes = new Map<string, { id: string; name: string; role: NodeRole; wait: number }>();
    const edges = new Map<string, { from: string; to: string; n: number; bounce: number; wait: number }>();
    for (const ch of data.historical_chains) {
      for (const n of ch.pathway?.nodes ?? [])
        if (!nodes.has(n.provider_id))
          nodes.set(n.provider_id, { id: n.provider_id, name: n.synthetic_organization_name, role: n.node_role, wait: n.median_internal_wait_days });
      for (const e of ch.pathway?.edges ?? []) {
        const k = `${e.from_provider_id}>${e.to_provider_id}`;
        const cur = edges.get(k) ?? { from: e.from_provider_id, to: e.to_provider_id, n: 0, bounce: 0, wait: 0 };
        cur.n += 1;
        cur.bounce += e.is_re_referral_bounce ? 1 : 0;
        cur.wait += e.handoff_wait_days;
        edges.set(k, cur);
      }
    }
    const cols: Record<number, typeof nodes extends Map<string, infer V> ? V[] : never> = { 0: [], 1: [], 2: [], 3: [] };
    nodes.forEach((n) => cols[ROLE_COL[n.role]].push(n));
    const W = 920, H = 440, pos = new Map<string, { x: number; y: number }>();
    for (const c of [0, 1, 2, 3]) {
      const list = cols[c].sort((a, b) => a.id.localeCompare(b.id));
      list.forEach((n, i) => pos.set(n.id, { x: 90 + c * ((W - 180) / 3), y: 50 + ((i + 0.5) * (H - 70)) / Math.max(list.length, 1) }));
    }
    return { nodes: [...nodes.values()], edges: [...edges.values()], pos, W, H, max: Math.max(1, ...[...edges.values()].map((e) => e.n)) };
  }, [data]);

  if (!g.nodes.length) return <p className="text-sm text-slate-500">No referral chains loaded.</p>;
  const active = (id: string) => !hover || hover === id;
  return (
    <svg viewBox={`0 0 ${g.W} ${g.H}`} className="w-full h-auto" role="img" aria-label="Referral network from historical chains">
      {ROLE_LABEL.map((l, i) => (
        <text key={l} x={90 + i * ((g.W - 180) / 3)} y={18} textAnchor="middle" fontSize="11" fontWeight="600" fill={C.muted}>{l}</text>
      ))}
      {g.edges.map((e) => {
        const a = g.pos.get(e.from), b = g.pos.get(e.to);
        if (!a || !b) return null;
        const lit = !hover || hover === e.from || hover === e.to;
        const bounceShare = e.bounce / e.n;
        return (
          <line key={`${e.from}>${e.to}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
            stroke={bounceShare > 0.34 ? C.bad : bounceShare > 0 ? C.warn : C.slate}
            strokeWidth={1 + (5 * e.n) / g.max} strokeLinecap="round" opacity={lit ? 0.7 : 0.08}>
            <title>{`${e.n} handoffs, ${e.bounce} bounces, avg ${(e.wait / e.n).toFixed(1)}d`}</title>
          </line>
        );
      })}
      {g.nodes.map((n) => {
        const p = g.pos.get(n.id)!;
        const r = 6 + Math.min(10, n.wait / 2);
        return (
          <g key={n.id} opacity={active(n.id) ? 1 : 0.35} onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} style={{ cursor: 'pointer' }}>
            <circle cx={p.x} cy={p.y} r={r} fill={n.role === 'Part_C_Intake_Coordinator' ? C.blue : n.role === 'Multidisciplinary_Eval_Hub' ? C.ok : C.slate} stroke="#fff" strokeWidth="2" />
            <text x={p.x} y={p.y + r + 11} textAnchor="middle" fontSize="9" fill={C.ink}>{short(n.name)}</text>
            <title>{`${n.name}\nmedian internal wait ${n.wait}d`}</title>
          </g>
        );
      })}
      <g fontSize="10" fill={C.muted}>
        <rect x="10" y={g.H - 16} width="14" height="4" fill={C.slate} /><text x="28" y={g.H - 11}>handoff</text>
        <rect x="90" y={g.H - 16} width="14" height="4" fill={C.warn} /><text x="108" y={g.H - 11}>some bounces</text>
        <rect x="190" y={g.H - 16} width="14" height="4" fill={C.bad} /><text x="208" y={g.H - 11}>mostly bounces</text>
        <text x="300" y={g.H - 11}>width = volume · node size = internal wait · hover to isolate</text>
      </g>
    </svg>
  );
};

/** Flat internal wait vs. graph-traced downstream breaches, per coordinator. */
export const HubBreachChart: React.FC<{ data: ObservatoryDatasetResponse }> = ({ data }) => {
  const rows = [...data.graph_gql_coordinator_ranking].sort((a, b) => b.downstream_breaches_triggered - a.downstream_breaches_triggered).slice(0, 8);
  if (!rows.length) return <p className="text-sm text-slate-500">No coordinator ranking available.</p>;
  const maxB = Math.max(1, ...rows.map((r) => r.downstream_breaches_triggered));
  const maxW = Math.max(1, ...rows.map((r) => r.median_internal_wait_days));
  const rowH = 34, left = 190, mid = 330, W = 900;
  return (
    <svg viewBox={`0 0 ${W} ${rows.length * rowH + 34}`} className="w-full h-auto" role="img" aria-label="Internal wait versus downstream breaches">
      <text x={left} y="14" fontSize="11" fontWeight="600" fill={C.muted}>Own internal wait (days) — what a flat sort sees</text>
      <text x={left + mid + 40} y="14" fontSize="11" fontWeight="600" fill={C.muted}>Downstream breached chains — what the graph sees</text>
      {rows.map((r, i) => {
        const y = 28 + i * rowH;
        return (
          <g key={r.coordinator_id}>
            <text x={left - 8} y={y + 14} textAnchor="end" fontSize="11" fill={C.ink}>{short(r.synthetic_organization_name)}</text>
            <rect x={left} y={y + 3} width={(r.median_internal_wait_days / maxW) * (mid - 60)} height="16" rx="3" fill={C.slate} />
            <text x={left + (r.median_internal_wait_days / maxW) * (mid - 60) + 5} y={y + 15} fontSize="10" fill={C.muted}>{r.median_internal_wait_days}d</text>
            <rect x={left + mid + 40} y={y + 3} width={(r.downstream_breaches_triggered / maxB) * 260} height="16" rx="3" fill={i === 0 ? C.bad : C.warn} />
            <text x={left + mid + 40 + (r.downstream_breaches_triggered / maxB) * 260 + 5} y={y + 15} fontSize="10" fill={C.ink}>{r.downstream_breaches_triggered} of {r.routed_chains_total} ({Math.round(r.breach_rate_pct)}%)</text>
          </g>
        );
      })}
    </svg>
  );
};

/** Distribution of total days-to-IFSP across all historical chains, with the 45-day line. */
export const ChainDaysChart: React.FC<{ data: ObservatoryDatasetResponse }> = ({ data }) => {
  const chains = data.historical_chains;
  if (!chains.length) return <p className="text-sm text-slate-500">No chains loaded.</p>;
  const hi = Math.max(60, ...chains.map((c) => c.total_days));
  const step = 5, bins = Math.ceil((hi + 1) / step);
  const counts = Array.from({ length: bins }, () => ({ ok: 0, bad: 0 }));
  chains.forEach((c) => (counts[Math.min(bins - 1, Math.floor(c.total_days / step))][c.breached_45d ? 'bad' : 'ok'] += 1));
  const maxN = Math.max(1, ...counts.map((b) => b.ok + b.bad));
  const W = 900, H = 250, L = 40, B = 30, bw = (W - L - 10) / bins;
  const y = (n: number) => H - B - (n / maxN) * (H - B - 20);
  const breached = chains.filter((c) => c.breached_45d).length;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Days to IFSP distribution">
        {[0, 0.5, 1].map((t) => (
          <g key={t}><line x1={L} x2={W - 10} y1={y(maxN * t)} y2={y(maxN * t)} stroke={C.grid} /><text x={L - 6} y={y(maxN * t) + 3} textAnchor="end" fontSize="10" fill={C.muted}>{Math.round(maxN * t)}</text></g>
        ))}
        {counts.map((b, i) => (
          <g key={i}>
            <rect x={L + i * bw + 2} y={y(b.ok + b.bad)} width={bw - 4} height={y(b.bad) - y(b.ok + b.bad)} fill={C.ok} rx="2" />
            <rect x={L + i * bw + 2} y={y(b.bad)} width={bw - 4} height={H - B - y(b.bad)} fill={C.bad} rx="2" />
            {i % 2 === 0 && <text x={L + i * bw + bw / 2} y={H - 12} textAnchor="middle" fontSize="10" fill={C.muted}>{i * step}</text>}
          </g>
        ))}
        <line x1={L + (45 / step) * bw} x2={L + (45 / step) * bw} y1="10" y2={H - B} stroke={C.ink} strokeDasharray="5 4" />
        <text x={L + (45 / step) * bw + 6} y="20" fontSize="11" fontWeight="600" fill={C.ink}>45-day limit</text>
        <text x={W - 10} y={H - 2} textAnchor="end" fontSize="10" fill={C.muted}>days to IFSP</text>
      </svg>
      <p className="text-xs text-slate-600 mt-1">{breached} of {chains.length} chains ({Math.round((100 * breached) / chains.length)}%) breached 45 days. Teal = timely, red = breached.</p>
    </div>
  );
};

/** Race/ethnicity mix and days-to-IFSP per audit cohort. */
export const EquityCohortChart: React.FC<{ data: ObservatoryDatasetResponse }> = ({ data }) => {
  const rows = data.equity_audit_cohorts;
  if (!rows.length) return <p className="text-sm text-slate-500">No cohort audit available.</p>;
  const segs: [keyof (typeof rows)[number], string, string][] = [
    ['audit_black_share_pct', 'Black', '#2563eb'],
    ['audit_hispanic_share_pct', 'Hispanic', '#d97706'],
    ['audit_asian_share_pct', 'Asian', '#7c3aed'],
    ['audit_indigenous_share_pct', 'Indigenous', '#0d9488'],
    ['audit_white_share_pct', 'White', '#94a3b8'],
  ];
  const W = 900, rowH = 48, L = 200, bw = 520;
  return (
    <svg viewBox={`0 0 ${W} ${rows.length * rowH + 44}`} className="w-full h-auto" role="img" aria-label="Equity cohort composition">
      {rows.map((r, i) => {
        const y = 12 + i * rowH;
        const total = segs.reduce((s, [k]) => s + (r[k] as number), 0) || 1;
        let x = L;
        return (
          <g key={r.cohort_label}>
            <text x={L - 8} y={y + 16} textAnchor="end" fontSize="11" fill={C.ink}>{r.cohort_label}</text>
            <text x={L - 8} y={y + 30} textAnchor="end" fontSize="10" fill={C.muted}>{r.case_count} cases · {r.mean_days_to_ifsp.toFixed(0)}d mean</text>
            {segs.map(([k, label, color]) => {
              const w = ((r[k] as number) / total) * bw;
              const rect = <rect key={label} x={x} y={y + 4} width={Math.max(w, 0)} height="26" fill={color}><title>{`${label}: ${(r[k] as number).toFixed(1)}%`}</title></rect>;
              x += w;
              return rect;
            })}
          </g>
        );
      })}
      <g fontSize="10" fill={C.muted}>
        {segs.map(([, label, color], i) => (
          <g key={label}><rect x={L + i * 95} y={rows.length * rowH + 22} width="10" height="10" fill={color} /><text x={L + i * 95 + 14} y={rows.length * rowH + 31}>{label}</text></g>
        ))}
      </g>
    </svg>
  );
};

export const LiveChartsPanel: React.FC<{ data: ObservatoryDatasetResponse }> = ({ data }) => (
  <div className="space-y-6">
    <Card title="Live referral network" note="Every handoff in the loaded referral logs. Red edges are re-referral bounces; the coordinators with the most red are the hidden bounce hubs.">
      <LiveReferralNetwork data={data} />
    </Card>
    <div className="grid grid-cols-1 2xl:grid-cols-2 gap-6">
      <Card title="Flat wait vs. graph truth" note="Grey: how long each coordinator itself takes. Colored: how many breached chains pass through it.">
        <HubBreachChart data={data} />
      </Card>
      <Card title="Days to IFSP across all chains" note="Each bar counts chains by total days; the dashed line is the 45-day federal deadline.">
        <ChainDaysChart data={data} />
      </Card>
    </div>
    <Card title="Equity audit by cohort" note="Demographic mix of timely, breached and agent re-routed cohorts. Synthetic data, shares of tract-weighted populations.">
      <EquityCohortChart data={data} />
    </Card>
  </div>
);
