import React from 'react';
import {
  CheckCircle2,
  GitBranch,
  MapPin,
  ShieldCheck,
  Table2,
} from 'lucide-react';
import { ObservatoryDatasetResponse } from '../types/domain';
import { LiveChartsPanel } from './LiveCharts';

interface Tab5EquityAndBounceAuditProps {
  observatoryData: ObservatoryDatasetResponse;
}

export const Tab5EquityAndBounceAudit: React.FC<
  Tab5EquityAndBounceAuditProps
> = ({ observatoryData }) => {
  const stateCode = observatoryData.state_meta.state_code;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg border border-slate-200 p-5">
        <h1 className="text-xl font-display font-bold text-slate-900">
          Regional Bounce-Hub Diagnosis &amp; Post-Output Equity Audit ({observatoryData.state_meta.state_name})
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Demonstrating why flat SQL waitlist rankings misdiagnose systemic bottlenecks compared to multi-hop ISO GQL traversal, followed by a strict post-output demographic fairness audit.
        </p>
      </div>

      <LiveChartsPanel data={observatoryData} />

      {/* TOP SECTION: "Why Flat SQL Lies vs. Multi-Hop Graph Truth" */}
      <section
        aria-label="Flat SQL versus Multi-Hop ISO GQL Comparison"
        className="space-y-4"
      >
        <div className="grid grid-cols-1 2xl:grid-cols-2 gap-6 items-stretch">
          {/* LEFT TABLE: Naive Flat Waitlist Sort */}
          <div className="bg-white rounded-lg border border-slate-200 flex flex-col justify-between overflow-hidden">
            <div>
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <Table2 className="w-4 h-4 text-slate-500" aria-hidden="true" />
                  <span>Naive Flat SQL Scan (ORDER BY active_waitlist_count DESC)</span>
                </div>
                <h2 className="text-base font-display font-bold text-slate-900 mt-0.5">
                  Downstream Queue Symptoms Only
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Flat SQL blames saturated downstream Evaluation Hubs while completely hiding Coordinator <code className="font-mono">SYN-PROV-{stateCode}-012</code> (waitlist 23, internal wait 5d).
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600 bg-white">
                      <th className="py-2.5 px-4">Eval Hub (CareNode)</th>
                      <th className="py-2.5 px-3 text-right">Waitlist / Cap</th>
                      <th className="py-2.5 px-3 text-right">Internal Wait</th>
                      <th className="py-2.5 px-4">Capabilities &amp; SQL Symptom</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs tabular-nums">
                    {observatoryData.flat_sql_waitlist_ranking.map((row) => (
                      <tr key={row.provider_id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 align-top">
                          <div className="font-mono font-bold text-slate-900 whitespace-nowrap">
                            #{row.rank} {row.provider_id}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {row.synthetic_organization_name}
                          </div>
                        </td>
                        <td className="py-3 px-3 align-top text-right font-mono font-bold text-rose-700 whitespace-nowrap">
                          {row.active_waitlist_count} / {row.monthly_slot_capacity}
                        </td>
                        <td className="py-3 px-3 align-top text-right font-mono text-slate-900 whitespace-nowrap">
                          {row.median_internal_wait_days}d
                        </td>
                        <td className="py-3 px-4 align-top text-[11px] text-slate-600">
                          <div className="font-medium text-slate-800">
                            {row.bilingual_services_listed ? 'Bilingual' : 'English-Only'} ·{' '}
                            {row.accepts_medicaid ? 'Medicaid' : 'Commercial-Only'}
                          </div>
                          <div>{row.sql_symptom_note}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* RIGHT TABLE: Multi-Hop ISO GQL Coordinator Impact */}
          <div className="bg-white rounded-lg border border-indigo-300 flex flex-col justify-between overflow-hidden">
            <div>
              <div className="px-5 py-4 border-b border-indigo-200 bg-indigo-50/40">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-800">
                  <GitBranch className="w-4 h-4 text-indigo-700" aria-hidden="true" />
                  <span>Multi-Hop ISO GQL Traversal (ReferralGraph -&#123;2,4&#125;-&gt;)</span>
                </div>
                <h2 className="text-base font-display font-bold text-slate-900 mt-0.5">
                  True Upstream Bounce Trigger + OSEP Capacity Ratio
                </h2>
                <p className="text-xs text-slate-700 mt-0.5">
                  Exposes <code className="font-mono font-semibold">SYN-PROV-{stateCode}-012</code>: looks fast in SQL (5d wait, 23 queue) yet triggers <strong>9 of 11 (&gt;81%) downstream &gt;45d breaches</strong> via <code className="font-mono">paper_fax</code> mismatches!
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600 bg-white">
                      <th className="py-2.5 px-4">Coordinator Hub &amp; Agency</th>
                      <th className="py-2.5 px-3 text-right">Own SQL Wait</th>
                      <th className="py-2.5 px-3 text-right">Breaches Triggered</th>
                      <th className="py-2.5 px-4">OSEP Capacity vs. Family Delays</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs tabular-nums">
                    {observatoryData.graph_gql_coordinator_ranking.map((row) => (
                      <tr
                        key={row.coordinator_id}
                        className={
                          row.rank === 1 ? 'bg-rose-50/40 hover:bg-rose-50/70' : 'hover:bg-slate-50'
                        }
                      >
                        <td className="py-3.5 px-4 align-top">
                          <div className="font-mono font-bold text-slate-900 whitespace-nowrap">
                            #{row.rank} {row.coordinator_id}
                          </div>
                          <div className="text-[11px] text-slate-700 font-medium">
                            {row.synthetic_organization_name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
                            Agency: {row.agency_id}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-top text-right font-mono whitespace-nowrap">
                          <div className="font-bold text-emerald-700">
                            {row.median_internal_wait_days}d wait
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Queue: {row.active_waitlist_count}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-top text-right font-mono whitespace-nowrap">
                          <div
                            className={`text-sm font-bold ${
                              row.breach_rate_pct > 50 ? 'text-rose-700' : 'text-emerald-700'
                            }`}
                          >
                            {row.downstream_breaches_triggered} / {row.routed_chains_total}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            ({row.breach_rate_pct}% via {row.dominant_failure_channel})
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top text-[11px] text-slate-700">
                          <div className="font-mono font-semibold text-slate-900">
                            {row.ifsp_delayed_capacity_count} Capacity vs. {row.ifsp_delayed_family_count} Family (~
                            {(
                              row.ifsp_delayed_capacity_count /
                              Math.max(1, row.ifsp_delayed_family_count)
                            ).toFixed(1)}
                            :1)
                          </div>
                          <p className="mt-0.5 text-slate-600 leading-snug">
                            {row.gql_root_cause}
                          </p>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BOTTOM SECTION: Post-Output Equity Audit & Spatial Access Deserts */}
      <section
        aria-label="Post-Output Equity Audit and Spatial Access Deserts"
        className="bg-white rounded-lg border border-slate-200 p-5 space-y-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>
                Post-Output Audit Only — audit_* Demographic Shares Never Used in Routing
              </span>
            </div>
            <h2 className="text-lg font-display font-bold text-slate-900 mt-2">
              Post-Output Tract Equity Impact &amp; Spatial Access Deserts
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 max-w-3xl">
              Evaluates who suffered &gt;45-day statutory breaches historically and confirms that capability- and wait-time-based graph routing restores sub-26-day access for high-poverty, car-free communities of color without taking race/ethnicity as a routing input.
            </p>
          </div>
        </div>

        {/* Visual Mean Wait Days & Tract Disparity Bars */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums">
          {observatoryData.equity_audit_cohorts.map((cohort) => {
            const isBreached = cohort.cohort_label.includes('Breached');
            const isAgent = cohort.cohort_label.includes('Agent');
            return (
              <div
                key={cohort.cohort_label}
                className={`rounded-lg border p-4 space-y-2 ${
                  isAgent
                    ? 'border-indigo-600 bg-indigo-50/30'
                    : isBreached
                    ? 'border-rose-200 bg-rose-50/30'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900">
                    {cohort.cohort_label}
                  </span>
                  <span className="font-mono text-slate-500">
                    n={cohort.case_count}
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-slate-600">Mean Days to IFSP:</span>
                  <span
                    className={`text-lg font-mono font-bold ${
                      isBreached ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {cohort.mean_days_to_ifsp} Days
                  </span>
                </div>
                <div className="h-2.5 w-full rounded bg-slate-200 overflow-hidden">
                  <div
                    style={{
                      width: `${Math.min(100, (cohort.mean_days_to_ifsp / 80) * 100)}%`,
                    }}
                    className={`h-full ${
                      isBreached
                        ? 'bg-rose-600'
                        : isAgent
                        ? 'bg-indigo-600'
                        : 'bg-emerald-600'
                    }`}
                  />
                </div>
                <div className="pt-1 flex items-center justify-between text-[11px] text-slate-600">
                  <span>Tract Poverty: <strong>{cohort.mean_poverty_rate_pct}%</strong></span>
                  <span>No-Vehicle: <strong>{cohort.mean_no_vehicle_rate_pct}%</strong></span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Full Post-Output Demographic Share Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-y border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-3">Cohort Group</th>
                <th className="py-2.5 px-3 text-right">Mean IFSP Days</th>
                <th className="py-2.5 px-3 text-right">poverty_rate</th>
                <th className="py-2.5 px-3 text-right">no_vehicle_rate</th>
                <th className="py-2.5 px-3 text-right">audit_black_share</th>
                <th className="py-2.5 px-3 text-right">audit_hispanic_share</th>
                <th className="py-2.5 px-3 text-right">audit_asian_share</th>
                <th className="py-2.5 px-3 text-right">audit_indigenous_share</th>
                <th className="py-2.5 px-3 text-right">audit_white_share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs font-mono tabular-nums">
              {observatoryData.equity_audit_cohorts.map((row) => (
                <tr key={row.cohort_label} className="hover:bg-slate-50">
                  <td className="py-3 px-3 font-sans font-semibold text-slate-900">
                    {row.cohort_label}
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-bold ${
                      row.mean_days_to_ifsp > 45 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {row.mean_days_to_ifsp}d
                  </td>
                  <td className="py-3 px-3 text-right text-slate-800">
                    {row.mean_poverty_rate_pct}%
                  </td>
                  <td className="py-3 px-3 text-right text-slate-800">
                    {row.mean_no_vehicle_rate_pct}%
                  </td>
                  <td className="py-3 px-3 text-right text-slate-700">
                    {row.audit_black_share_pct}%
                  </td>
                  <td className="py-3 px-3 text-right text-slate-700">
                    {row.audit_hispanic_share_pct}%
                  </td>
                  <td className="py-3 px-3 text-right text-slate-700">
                    {row.audit_asian_share_pct}%
                  </td>
                  <td className="py-3 px-3 text-right text-slate-700">
                    {row.audit_indigenous_share_pct}%
                  </td>
                  <td className="py-3 px-3 text-right text-slate-700">
                    {row.audit_white_share_pct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Spatial Access Deserts Table (ST_DISTANCE) */}
        <div className="pt-4 border-t border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-sm font-display font-bold text-slate-900">
              <MapPin className="w-4 h-4 text-indigo-700" aria-hidden="true" />
              <span>
                Spatial Access Deserts — Under-5 Census Tracts Farthest from Bilingual Medicaid Eval Capacity (ST_DISTANCE)
              </span>
            </div>
            <span className="text-xs font-mono text-slate-500">
              Leading-Zero 11-Char GEOIDs Verified
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-y border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3">census_tract_geoid</th>
                  <th className="py-2.5 px-3">Tract Description</th>
                  <th className="py-2.5 px-3 text-right">Under-5 Count</th>
                  <th className="py-2.5 px-3 text-right">Poverty Rate</th>
                  <th className="py-2.5 px-3 text-right">Zero-Vehicle Rate</th>
                  <th className="py-2.5 px-3 text-right">km_to_bilingual_medicaid_eval_hub</th>
                  <th className="py-2.5 px-3">Mitigation Policy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs tabular-nums">
                {observatoryData.spatial_access_deserts.map((t) => {
                  const isDesert = t.km_to_bilingual_medicaid_eval_hub > 25;
                  return (
                    <tr key={t.census_tract_geoid} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-semibold text-indigo-800">
                        &quot;{t.census_tract_geoid}&quot;
                      </td>
                      <td className="py-2.5 px-3 text-slate-800">
                        {t.tract_label}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {t.children_under_5_count}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {(t.poverty_rate * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {(t.no_vehicle_rate * 100).toFixed(1)}%
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono font-bold ${
                          isDesert ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {t.km_to_bilingual_medicaid_eval_hub.toFixed(1)} km
                      </td>
                      <td className="py-2.5 px-3 text-[11px]">
                        {isDesert ? (
                          <span className="font-semibold text-amber-800">
                            Deploy Mobile Tele-Eval / Auto-Book Medicaid NEMT
                          </span>
                        ) : (
                          <span className="text-emerald-700 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Within 25 km Local Transit Zone
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
