import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  GitCommitHorizontal,
  Search,
} from 'lucide-react';
import {
  ActiveInFlightCase,
  HistoricalCaseChain,
  ObservatoryDatasetResponse,
} from '../types/domain';
import { PathwayChain } from './PathwayChain';

interface Tab4CaseObservatoryProps {
  observatoryData: ObservatoryDatasetResponse;
  newlyApprovedCases: ActiveInFlightCase[];
  onInspectHistoricalChain: (chainId: string) => void;
}

type ChainFilter =
  | 'ALL'
  | 'BREACHED'
  | '4_HOP_BOUNCE'
  | '3_HOP_STANDARD'
  | '2_HOP_FAST_TRACK';

export const Tab4CaseObservatory: React.FC<Tab4CaseObservatoryProps> = ({
  observatoryData,
  newlyApprovedCases,
  onInspectHistoricalChain,
}) => {
  const [chainFilter, setChainFilter] = useState<ChainFilter>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [completedActions, setCompletedActions] = useState<Record<string, string>>(
    {}
  );

  const combinedWatchlist = useMemo(() => {
    const stateApproved = newlyApprovedCases.filter(
      (c) => c.state_code === observatoryData.state_meta.state_code
    );
    return [...stateApproved, ...observatoryData.active_watchlist];
  }, [newlyApprovedCases, observatoryData]);

  const filteredHistoricalChains = useMemo(() => {
    return observatoryData.historical_chains.filter((chain) => {
      if (chainFilter === 'BREACHED' && !chain.breached_45d) return false;
      if (
        chainFilter === '4_HOP_BOUNCE' &&
        chain.category !== '4-Hop Re-Referral Bounce'
      )
        return false;
      if (
        chainFilter === '3_HOP_STANDARD' &&
        chain.category !== '3-Hop Standard'
      )
        return false;
      if (
        chainFilter === '2_HOP_FAST_TRACK' &&
        chain.category !== '2-Hop Fast-Track'
      )
        return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          chain.case_chain_id.toLowerCase().includes(q) ||
          chain.home_tract_geoid.includes(q) ||
          chain.outcome_summary.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [observatoryData.historical_chains, chainFilter, searchTerm]);

  const [selectedChainId, setSelectedChainId] = useState<string>(
    observatoryData.historical_chains[0]?.case_chain_id || ''
  );

  const activeHistoricalChain: HistoricalCaseChain | undefined =
    filteredHistoricalChains.find((c) => c.case_chain_id === selectedChainId) ||
    filteredHistoricalChains[0];

  const handleTriggerNextStep = (item: ActiveInFlightCase) => {
    setCompletedActions((prev) => ({
      ...prev,
      [item.case_id]: `Dispatched: ${item.recommended_next_step}`,
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg border border-slate-200 p-5">
        <h1 className="text-xl font-display font-bold text-slate-900">
          Case Observatory &amp; Past-Case Graph Explorer ({observatoryData.state_meta.program_name})
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Track active in-flight toddlers against the 45-day federal deadline and inspect historical multi-hop referral trajectories from{' '}
          <code className="font-mono text-xs">deidentified_part_c_referral_logs</code>.
        </p>
      </div>

      {/* TOP SECTION: Active In-Flight Cases Approaching 45-Day Deadline */}
      <section
        aria-label="Active In-Flight Cases Watchlist"
        className="bg-white rounded-lg border border-slate-200 overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900">
              Active In-Flight Cases Approaching 45-Day Statutory Deadline
            </h2>
            <p className="text-xs text-slate-500">
              Newly approved pathways from Tab 2 appear automatically at the top of this coordinator watchlist.
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
            {combinedWatchlist.length} Active Cases Monitored
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-3 whitespace-nowrap">Case ID &amp; Age</th>
                <th className="py-2.5 px-3">Current Custodian</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Hop &amp; 45d Clock</th>
                <th className="py-2.5 px-3">Latest Update &amp; Contact</th>
                <th className="py-2.5 px-3 text-right">Next Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {combinedWatchlist.map((c) => {
                const progressPct = Math.min(100, (c.days_elapsed / 45) * 100);
                const isAtRisk = c.projected_completion_day > 45 || c.days_remaining_to_45 <= 10;
                const actionDone = completedActions[c.case_id];

                return (
                  <tr
                    key={c.case_id}
                    className={`hover:bg-slate-50/80 transition-colors ${
                      c.is_newly_approved ? 'bg-indigo-50/40' : ''
                    }`}
                  >
                    <td className="py-3 px-3 align-top whitespace-nowrap">
                      <div className="font-mono font-bold text-slate-900 tabular-nums">
                        {c.case_id}
                      </div>
                      {c.is_newly_approved && (
                        <div className="text-[10px] font-semibold text-indigo-700">
                          Newly Routed
                        </div>
                      )}
                      <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                        <span
                          className={
                            c.child_age_months >= 32
                              ? 'text-rose-700 font-semibold'
                              : c.child_age_months >= 30
                              ? 'text-amber-700 font-semibold'
                              : ''
                          }
                        >
                          {c.child_age_months}m
                        </span>
                        {' · '}
                        {c.primary_home_language}
                      </div>
                    </td>

                    <td className="py-3 px-3 align-top max-w-[175px]">
                      <div className="font-semibold text-slate-900 leading-snug">
                        {c.current_custodian_name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 font-mono">
                        {c.current_custodian_id}
                      </div>
                    </td>

                    <td className="py-3 px-3 align-top w-32 tabular-nums whitespace-nowrap">
                      <div className="font-mono font-semibold text-slate-900 text-[11px]">
                        Hop {c.current_hop}/{c.total_hops_planned} · Day {c.days_elapsed}/45
                      </div>
                      <div
                        className={`text-[11px] font-semibold mb-1 ${
                          isAtRisk ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {c.days_remaining_to_45}d left · Est. {c.projected_completion_day}d
                      </div>
                      <div className="h-1.5 w-full rounded bg-slate-200 overflow-hidden">
                        <div
                          style={{ width: `${progressPct}%` }}
                          className={`h-full ${
                            isAtRisk ? 'bg-rose-600' : 'bg-emerald-600'
                          }`}
                        />
                      </div>
                    </td>

                    <td className="py-3 px-3 align-top">
                      <p className="text-slate-800 leading-snug">
                        {c.latest_case_update}
                      </p>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        Contact: {c.responsible_contact}
                      </div>
                    </td>

                    <td className="py-3 px-3 align-top text-right w-36">
                      {actionDone ? (
                        <span className="inline-flex items-center justify-end gap-1 text-[11px] font-semibold text-emerald-700 leading-tight">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{actionDone}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleTriggerNextStep(c)}
                          className={`min-h-8 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold leading-tight text-center transition-colors cursor-pointer ${
                            isAtRisk
                              ? 'bg-rose-700 hover:bg-rose-800 text-white'
                              : 'bg-indigo-700 hover:bg-indigo-800 text-white'
                          }`}
                        >
                          {c.recommended_next_step}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* BOTTOM SECTION: Past-Case Node-Based Path Explorer */}
      <section
        aria-label="Past-Case Node-Based Path Explorer"
        className="bg-white rounded-lg border border-slate-200 p-5 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900">
              Past-Case Node-Based Path Explorer (deidentified_part_c_referral_logs)
            </h2>
            <p className="text-xs text-slate-500">
              Select any historical <code className="font-mono">case_chain_id</code> episode to inspect exact agency hops, wait days, transmission channels, and bounce reasons.
            </p>
          </div>

          {/* Search Input */}
          <div className="relative w-64">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Filter historical case chains by ID or GEOID"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search CHAIN ID or GEOID..."
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>
        </div>

        {/* Segmented Category Filter Controls */}
        <div
          role="group"
          aria-label="Filter historical referral episodes by hop pattern"
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit"
        >
          {(
            [
              ['ALL', 'All Episodes'],
              ['BREACHED', 'Breached >45d'],
              ['4_HOP_BOUNCE', '4-Hop Re-Referral Bounces'],
              ['3_HOP_STANDARD', '3-Hop Standard'],
              ['2_HOP_FAST_TRACK', '2-Hop Fast-Track'],
            ] as [ChainFilter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setChainFilter(id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                chainFilter === id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Episode Selector Cards */}
        {filteredHistoricalChains.length === 0 ? (
          <div className="rounded-lg border border-slate-200 p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800">
              No historical chains match your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setChainFilter('ALL');
                setSearchTerm('');
              }}
              className="h-8 px-3 rounded-lg bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
            >
              Reset Episode Filters
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
              {filteredHistoricalChains.map((chain) => {
                const isSelected =
                  activeHistoricalChain?.case_chain_id === chain.case_chain_id;
                return (
                  <button
                    key={chain.case_chain_id}
                    type="button"
                    onClick={() => {
                      setSelectedChainId(chain.case_chain_id);
                      onInspectHistoricalChain(chain.case_chain_id);
                    }}
                    className={`text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-50/50'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-xs">
                      <span className="font-mono font-bold text-slate-900">
                        {chain.case_chain_id}
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          chain.breached_45d ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {chain.total_days}d
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] font-medium text-slate-700">
                      {chain.category}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                      {chain.child_age_months}m · {chain.primary_home_language} · GEOID &quot;{chain.home_tract_geoid}&quot;
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Selected Historical Chain Full Pathway Graph */}
            {activeHistoricalChain && (
              <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-4 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <GitCommitHorizontal
                        className="w-4 h-4 text-indigo-700"
                        aria-hidden="true"
                      />
                      <span className="font-mono font-bold text-slate-900">
                        {activeHistoricalChain.case_chain_id}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-700">
                        {activeHistoricalChain.category}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="font-mono text-slate-600">
                        Tract &quot;{activeHistoricalChain.home_tract_geoid}&quot;
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-700">
                      {activeHistoricalChain.outcome_summary}
                    </p>
                  </div>

                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums">
                    {activeHistoricalChain.breached_45d ? (
                      <span className="text-rose-700 inline-flex items-center gap-1">
                        <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                        Statutory Breach: {activeHistoricalChain.total_days} Calendar Days
                      </span>
                    ) : (
                      <span className="text-emerald-700 inline-flex items-center gap-1">
                        <Clock className="w-4 h-4" aria-hidden="true" />
                        Timely Completion: {activeHistoricalChain.total_days} Calendar Days
                      </span>
                    )}
                  </div>
                </div>

                <PathwayChain pathway={activeHistoricalChain.pathway} />
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
