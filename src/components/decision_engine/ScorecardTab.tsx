import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  DollarSign,
  Filter,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import {
  DecisionPolicy,
  DecisionScorecardMetrics,
  DecisionSignalItem,
  LIVE_FLOW_INPUT_SOURCES,
  LiveFlowInputSource,
} from '../../lib/decisionEngine';
import { formatUSD } from '../../lib/costAttribution';
import { PlatformBrandGlyph } from '../icons/PlatformBrandIcon';

interface ScorecardTabProps {
  scorecard: DecisionScorecardMetrics;
  policies: DecisionPolicy[];
  allSignals: DecisionSignalItem[];
  sopFilter: string;
  sourceFilter: LiveFlowInputSource | 'all';
  teamFilter: string;
  onSopFilterChange: (sopId: string) => void;
  onSourceFilterChange: (source: LiveFlowInputSource | 'all') => void;
  onTeamFilterChange: (team: string) => void;
  onResetFilters: () => void;
}

export const ScorecardTab: React.FC<ScorecardTabProps> = ({
  scorecard,
  policies,
  allSignals,
  sopFilter,
  sourceFilter,
  teamFilter,
  onSopFilterChange,
  onSourceFilterChange,
  onTeamFilterChange,
  onResetFilters,
}) => {
  const teamOptions = useMemo(() => {
    const names = new Set<string>();
    for (const s of allSignals) {
      if (s.assignedEngineerName) names.add(s.assignedEngineerName);
    }
    return Array.from(names).sort();
  }, [allSignals]);

  const hasActiveFilters = sopFilter !== 'all' || sourceFilter !== 'all' || teamFilter !== 'all';

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="rounded-[18px] bg-[var(--hx-surface)] border border-[var(--hx-border)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--hx-text-secondary)] shrink-0">
          <Filter className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
          <span>Scorecard Dimensions</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1 max-w-3xl">
          <select
            id="scorecard-filter-sop"
            value={sopFilter}
            onChange={(e) => onSopFilterChange(e.target.value)}
            aria-label="Filter scorecard by SOP"
            className="h-9 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs text-[var(--hx-text-primary)] outline-none"
          >
            <option value="all">All SOP Policies</option>
            {policies.map((p) => (
              <option key={p.sopId} value={p.sopId}>
                {p.sopTitle}
              </option>
            ))}
          </select>

          <select
            id="scorecard-filter-source"
            value={sourceFilter}
            onChange={(e) => onSourceFilterChange(e.target.value as LiveFlowInputSource | 'all')}
            aria-label="Filter scorecard by alert source"
            className="h-9 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs text-[var(--hx-text-primary)] outline-none"
          >
            <option value="all">All Alert Sources</option>
            {LIVE_FLOW_INPUT_SOURCES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            id="scorecard-filter-team"
            value={teamFilter}
            onChange={(e) => onTeamFilterChange(e.target.value)}
            aria-label="Filter scorecard by owner or engine"
            className="h-9 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs text-[var(--hx-text-primary)] outline-none"
          >
            <option value="all">All Responders / Engines</option>
            {teamOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            id="btn-scorecard-reset-filters"
            onClick={onResetFilters}
            className="h-9 px-3 rounded-xl bg-[var(--hx-surface-raised)] hover:bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs font-medium text-[var(--hx-text-primary)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Real Rolling-Window Drift Alert */}
      {scorecard.driftAlert.active ? (
        <div
          id="scorecard-drift-alert"
          role="alert"
          className={`rounded-[16px] p-4 border flex flex-col md:flex-row md:items-center justify-between gap-3 ${
            scorecard.driftAlert.severity === 'critical'
              ? 'bg-[var(--status-danger-bg)] border-[var(--status-danger-border)]'
              : 'bg-[var(--status-warning-bg)] border-[var(--status-warning-border)]'
          }`}
        >
          <div className="flex items-start gap-3">
            {scorecard.driftAlert.severity === 'critical' ? (
              <ShieldAlert className="w-5 h-5 text-[var(--hx-critical)] shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-[var(--hx-warning)] shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <div
                className={`text-sm font-semibold ${
                  scorecard.driftAlert.severity === 'critical'
                    ? 'text-[var(--hx-critical)]'
                    : 'text-[var(--hx-warning)]'
                }`}
              >
                {scorecard.driftAlert.headline}
              </div>
              <p className="text-xs text-[var(--hx-text-secondary)]">
                {scorecard.driftAlert.detail}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono tabular-nums shrink-0">
            <div>
              <div className="text-[10px] text-[var(--hx-text-dim)]">Recent Acc.</div>
              <div className="font-bold text-[var(--hx-text-primary)]">
                {scorecard.driftAlert.recentAccuracyPercent}%
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[var(--hx-text-dim)]">Recent Conf.</div>
              <div className="font-bold text-[var(--hx-text-primary)]">
                {scorecard.driftAlert.recentConfidencePercent}%
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          id="scorecard-drift-nominal"
          className="rounded-[14px] bg-[var(--hx-surface)] border border-[var(--hx-border)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <span className="flex items-center gap-2 text-[var(--hx-success)] font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{scorecard.driftAlert.headline}</span>
          </span>
          <span className="font-mono tabular-nums text-[var(--hx-text-muted)]">
            Rolling confidence {scorecard.driftAlert.recentConfidencePercent}% vs {scorecard.driftAlert.baselineConfidencePercent}% baseline
          </span>
        </div>
      )}

      {/* 4 Core KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div
          id="scorecard-kpi-accuracy"
          className="rounded-[18px] bg-[var(--hx-surface)] border border-[var(--hx-border)] p-5 space-y-2"
        >
          <div className="text-xs font-medium text-[var(--hx-text-muted)]">Decision Accuracy</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-[var(--hx-success)]">
            {scorecard.decisionAccuracyPercent}%
          </div>
          <div className="text-xs text-[var(--hx-text-dim)] font-mono tabular-nums">
            {scorecard.autoApprovedCount} auto-approved of {scorecard.totalDecisions} routed
          </div>
        </div>

        <div
          id="scorecard-kpi-override"
          className="rounded-[18px] bg-[var(--hx-surface)] border border-[var(--hx-border)] p-5 space-y-2"
        >
          <div className="text-xs font-medium text-[var(--hx-text-muted)]">Human Override Rate</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-[var(--hx-warning)]">
            {scorecard.overrideRatePercent}%
          </div>
          <div className="text-xs text-[var(--hx-text-dim)] font-mono tabular-nums">
            {scorecard.pendingApprovalCount} pending · {scorecard.escalatedCount} escalated
          </div>
        </div>

        <div
          id="scorecard-kpi-false-positive"
          className="rounded-[18px] bg-[var(--hx-surface)] border border-[var(--hx-border)] p-5 space-y-2"
        >
          <div className="text-xs font-medium text-[var(--hx-text-muted)]">False-Positive Rate</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-[var(--hx-accent-primary)]">
            {scorecard.falsePositiveRatePercent}%
          </div>
          <div className="text-xs text-[var(--hx-text-dim)] font-mono tabular-nums">
            {scorecard.dismissedCount} dismissed / noise suppressed
          </div>
        </div>

        <div
          id="scorecard-kpi-savings"
          className="rounded-[18px] bg-[var(--hx-surface)] border border-[var(--hx-border)] p-5 space-y-2"
        >
          <div className="text-xs font-medium text-[var(--hx-text-muted)]">Time &amp; Cost Saved</div>
          <div className="text-2xl xl:text-[26px] font-bold font-mono tabular-nums text-[var(--hx-text-primary)]">
            {formatUSD(scorecard.totalCostSavedUSD)}
          </div>
          <div className="text-xs text-[var(--hx-success)] font-mono tabular-nums flex items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {scorecard.totalMttrSavedMin}m MTTR saved
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <DollarSign className="w-3 h-3" />
              live total
            </span>
          </div>
        </div>
      </div>

      {/* Accuracy & Confidence Trend Chart */}
      <div className="rounded-[20px] bg-[var(--hx-surface)] border border-[var(--hx-border)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--hx-text-primary)] flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[var(--hx-accent-primary)]" />
              <span>Decision Quality &amp; Confidence Trend</span>
            </h3>
            <p className="text-xs text-[var(--hx-text-muted)] mt-0.5">
              Bucketed across real routed signals in the selected window
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
            <span className="text-[var(--hx-success)]">● Accuracy %</span>
            <span className="text-[var(--hx-accent-primary)]">● Confidence %</span>
          </div>
        </div>

        {scorecard.totalDecisions === 0 ? (
          <div className="h-[220px] flex items-center justify-center text-xs text-[var(--hx-text-muted)]">
            No matching signals in this filter combination.
          </div>
        ) : (
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={scorecard.trendSeries} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="deAccGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2DD4BF" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2DD4BF" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="deConfGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#18B8E6" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#18B8E6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--hx-border)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="period"
                  tick={{ fill: 'var(--hx-text-dim)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--hx-border)' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: 'var(--hx-text-dim)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--hx-surface-raised)',
                    borderColor: 'var(--hx-border-strong)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: 'var(--hx-text-primary)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="accuracyPercent"
                  name="Decision Accuracy %"
                  stroke="#2DD4BF"
                  strokeWidth={2}
                  fill="url(#deAccGrad)"
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="avgConfidence"
                  name="Avg Match Confidence %"
                  stroke="#18B8E6"
                  strokeWidth={2}
                  fill="url(#deConfGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Override Rate Breakdowns: By SOP and By Alert Source */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div
          id="scorecard-breakdown-sop"
          className="rounded-[20px] bg-[var(--hx-surface)] border border-[var(--hx-border)] p-5 space-y-3"
        >
          <h3 className="text-sm font-semibold text-[var(--hx-text-primary)]">
            Override Rate by SOP
          </h3>
          {scorecard.bySop.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--hx-text-muted)]">No SOP evaluations in window.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--hx-border)] text-[var(--hx-text-muted)]">
                    <th className="py-2 pr-3 font-medium">SOP Playbook</th>
                    <th className="py-2 px-2 font-medium text-right">Signals</th>
                    <th className="py-2 px-2 font-medium text-right">Auto</th>
                    <th className="py-2 pl-2 font-medium text-right">Override Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hx-border)]">
                  {scorecard.bySop.map((row) => (
                    <tr key={row.key} className="hover:bg-[var(--hx-surface-inset)]/60">
                      <td className="py-2.5 pr-3 font-medium text-[var(--hx-text-primary)]">{row.label}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[var(--hx-text-secondary)]">
                        {row.totalSignals}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[var(--hx-success)]">
                        {row.autoApprovedCount}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono tabular-nums font-semibold text-[var(--hx-warning)]">
                        {row.overrideRatePercent}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div
          id="scorecard-breakdown-source"
          className="rounded-[20px] bg-[var(--hx-surface)] border border-[var(--hx-border)] p-5 space-y-3"
        >
          <h3 className="text-sm font-semibold text-[var(--hx-text-primary)]">
            Override Rate by Alert Source
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--hx-border)] text-[var(--hx-text-muted)]">
                  <th className="py-2 pr-3 font-medium">Integration Source</th>
                  <th className="py-2 px-2 font-medium text-right">Signals</th>
                  <th className="py-2 px-2 font-medium text-right">Avg Conf</th>
                  <th className="py-2 pl-2 font-medium text-right">Override Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hx-border)]">
                {scorecard.bySource.map((row) => (
                  <tr key={row.key} className="hover:bg-[var(--hx-surface-inset)]/60">
                    <td className="py-2.5 pr-3 font-medium text-[var(--hx-text-primary)]">
                      <span className="inline-flex items-center gap-2">
                        <PlatformBrandGlyph id={row.key as LiveFlowInputSource} className="w-4 h-4 shrink-0" />
                        <span>{row.label}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[var(--hx-text-secondary)]">
                      {row.totalSignals}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[var(--hx-accent-primary)]">
                      {row.totalSignals > 0 ? `${row.avgConfidence}%` : '—'}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono tabular-nums font-semibold text-[var(--hx-warning)]">
                      {row.overrideRatePercent}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
