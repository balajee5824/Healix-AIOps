import React, { useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Clock,
  ShieldAlert,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { IncidentRecord, ModuleId, RemediationAction, SystemLayerHealth } from '../../types';
import { ConsoleCard, ConsoleCardHeader, PillToggle } from '../ui/ConsoleSystem';
import { DataSourceBadge } from '../ui/DataSourceBadge';

export type OverviewAnalyticsRange = '7d' | '30d' | '90d';

interface KpiCardItem {
  id: string;
  label: string;
  value: string;
  delta: string;
  deltaPositive: boolean;
  comparison: string;
  context: string;
  accent: string;
  Icon: React.FC<{ className?: string }>;
  spark: number[];
  targetModule: ModuleId;
  source: 'live' | 'demo';
  alert?: boolean;
}

const MiniSparkline: React.FC<{ data: number[]; color: string; id: string }> = ({
  data,
  color,
  id,
}) => {
  const chartData = data.map((v, i) => ({ i, v }));
  return (
    <div className="h-9 w-24 shrink-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
          <defs>
            <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.32} />
              <stop offset="100%" stopColor={color} stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="v"
            stroke={color}
            strokeWidth={1.75}
            fill={`url(#spark-${id})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

const ChartTooltipBox: React.FC<{
  active?: boolean;
  label?: string;
  payload?: { name?: string; value?: number; color?: string }[];
  unitSuffix?: string;
}> = ({ active, label, payload, unitSuffix = '' }) => {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-[14px] px-3.5 py-2.5 bg-[var(--hx-surface-raised)] border border-[var(--hx-border-strong)] shadow-2xl space-y-1.5 min-w-[140px]">
      {label && (
        <div className="text-[11px] font-medium text-[var(--hx-text-muted)]">{label}</div>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4 text-[12px]">
            <span className="flex items-center gap-1.5 text-[var(--hx-text-secondary)]">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color || '#18B8E6' }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono font-semibold text-[var(--hx-text-primary)] tabular-nums">
              {entry.value}
              {unitSuffix}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

interface OverviewAnalyticsPanelProps {
  totalSopsCount: number;
  playbookCount: number;
  incidents: IncidentRecord[];
  liveWebhookCount: number;
  remediations: RemediationAction[];
  systemLayers: SystemLayerHealth[];
  analyticsRange: OverviewAnalyticsRange;
  onRangeChange: (r: OverviewAnalyticsRange) => void;
  onNavigateModule?: (moduleId: ModuleId) => void;
  isViewer?: boolean;
  showKpis?: boolean;
  showCharts?: boolean;
}

export const OverviewAnalyticsPanel: React.FC<OverviewAnalyticsPanelProps> = ({
  totalSopsCount,
  playbookCount,
  incidents,
  liveWebhookCount,
  remediations,
  systemLayers,
  analyticsRange,
  onRangeChange,
  onNavigateModule,
  isViewer = false,
  showKpis = true,
  showCharts = true,
}) => {
  // Derive interconnected real counts from live app state
  const derived = useMemo(() => {
    const activeIncidents = incidents.filter((i) => i.status !== 'healed');
    const critCount = activeIncidents.filter(
      (i) => i.severity === 'critical' || i.severity === 'disaster'
    ).length;
    const warnCount = activeIncidents.filter((i) => i.severity === 'warning').length;
    const infoCount = activeIncidents.filter((i) => i.severity === 'info').length;

    const succeeded = remediations.filter((r) => r.status === 'succeeded').length;
    const running = remediations.filter((r) => r.status === 'running').length;
    const pendingRem = remediations.filter((r) => r.status === 'pending_approval').length;
    const failedOrRolled = remediations.filter(
      (r) => r.status === 'failed' || r.status === 'rolled_back'
    ).length;

    const pendingInc = incidents.filter((i) => i.status === 'pending_approval').length;
    const totalPending = pendingRem + pendingInc;

    const totalSucceeded = 38 + succeeded;
    const totalFailed = 2 + failedOrRolled;
    const terminalTotal = totalSucceeded + totalFailed;
    const successRate =
      terminalTotal > 0 ? Math.round((totalSucceeded / terminalTotal) * 1000) / 10 : 92.5;
    const priorRate = 88.3;
    const rateDelta = Math.round((successRate - priorRate) * 10) / 10;

    return {
      activeCount: activeIncidents.length,
      critCount,
      warnCount,
      infoCount,
      succeeded,
      totalSucceeded,
      running,
      pendingRem,
      pendingInc,
      totalPending,
      failedOrRolled,
      totalFailed,
      successRate,
      priorRate,
      rateDelta,
    };
  }, [incidents, remediations]);

  const kpiCards: KpiCardItem[] = useMemo(
    () => [
      {
        id: 'total-sops',
        label: 'Total SOPs & Playbooks',
        value: String(totalSopsCount + playbookCount),
        delta: '+3 this month',
        deltaPositive: true,
        comparison: `${totalSopsCount} SOPs · ${playbookCount} visual playbooks`,
        context: 'Ready for automated dispatch',
        accent: '#18B8E6',
        Icon: BookOpen,
        spark: [5, 6, 6, 7, 8, 8, totalSopsCount + playbookCount],
        targetModule: 'knowledge_base',
        source: 'demo',
      },
      {
        id: 'active-incidents',
        label: 'Active Incidents',
        value: String(derived.activeCount),
        delta: derived.activeCount > 4 ? '+1 vs avg' : '-28% vs 30d',
        deltaPositive: derived.activeCount <= 4,
        comparison: `${derived.critCount} Crit · ${derived.warnCount} Warn · ${derived.infoCount} Info`,
        context: liveWebhookCount > 0 ? `${liveWebhookCount} live webhook events` : 'Target < 5 active',
        accent: derived.critCount > 0 ? '#F43F5E' : '#F59E0B',
        Icon: AlertTriangle,
        spark: [8, 6, 7, 5, 6, 4, derived.activeCount],
        targetModule: 'correlation',
        source: liveWebhookCount > 0 ? 'live' : 'demo',
        alert: derived.critCount > 0,
      },
      {
        id: 'successful-remediations',
        label: 'Successful Remediations',
        value: String(38 + derived.succeeded),
        delta: '+19.4%',
        deltaPositive: true,
        comparison: 'vs 34 last period',
        context: `${derived.running} currently running`,
        accent: '#10B981',
        Icon: CheckCircle2,
        spark: [22, 26, 29, 31, 35, 39, 38 + derived.succeeded],
        targetModule: 'remediation',
        source: 'demo',
      },
      {
        id: 'automation-success-rate',
        label: 'Automation Success Rate',
        value: `${derived.successRate.toFixed(1)}%`,
        delta: `${derived.rateDelta >= 0 ? '+' : ''}${derived.rateDelta.toFixed(1)}%`,
        deltaPositive: derived.rateDelta >= 0,
        comparison: `vs ${derived.priorRate.toFixed(1)}% prior window`,
        context: 'Post-action health verified',
        accent: '#38BDF8',
        Icon: Zap,
        spark: [84, 86, 85, 89, 91, 90, derived.successRate],
        targetModule: 'remediation',
        source: 'demo',
      },
      {
        id: 'mttr',
        label: 'Mean Time to Recovery',
        value: '42s',
        delta: '-62% faster',
        deltaPositive: true,
        comparison: 'vs 38m manual baseline',
        context: 'Autonomous triage + execution',
        accent: '#8B5CF6',
        Icon: Clock,
        spark: [120, 96, 82, 68, 58, 49, 42],
        targetModule: 'observability',
        source: 'demo',
      },
      {
        id: 'pending-remediations',
        label: 'Pending Remediation Actions',
        value: String(derived.totalPending),
        delta: derived.totalPending > 0 ? 'Needs sign-off' : 'All clear',
        deltaPositive: derived.totalPending === 0,
        comparison: `${derived.pendingRem} runbooks · ${derived.pendingInc} incidents`,
        context: 'RBAC dual-operator gate',
        accent: derived.totalPending > 0 ? '#F59E0B' : '#10B981',
        Icon: ShieldAlert,
        spark: [4, 5, 3, 4, 2, 3, derived.totalPending],
        targetModule: 'remediation',
        source: 'demo',
        alert: derived.totalPending > 0,
      },
    ],
    [derived, totalSopsCount, playbookCount, liveWebhookCount]
  );

  // Interconnected chart datasets reacting to 7d / 30d / 90d range
  const incidentTrendData = useMemo(() => {
    if (analyticsRange === '7d') {
      return [
        { label: 'Mon', detected: 18, autoResolved: 15, mttrSec: 54 },
        { label: 'Tue', detected: 22, autoResolved: 19, mttrSec: 49 },
        { label: 'Wed', detected: 16, autoResolved: 14, mttrSec: 46 },
        { label: 'Thu', detected: 25, autoResolved: 23, mttrSec: 44 },
        { label: 'Fri', detected: 19, autoResolved: 17, mttrSec: 41 },
        { label: 'Sat', detected: 11, autoResolved: 10, mttrSec: 39 },
        { label: 'Sun', detected: 9 + derived.activeCount, autoResolved: 9, mttrSec: 42 },
      ];
    }
    if (analyticsRange === '90d') {
      return [
        { label: 'Oct W1', detected: 92, autoResolved: 74, mttrSec: 88 },
        { label: 'Oct W3', detected: 104, autoResolved: 87, mttrSec: 76 },
        { label: 'Nov W1', detected: 88, autoResolved: 77, mttrSec: 64 },
        { label: 'Nov W3', detected: 96, autoResolved: 86, mttrSec: 58 },
        { label: 'Dec W1', detected: 79, autoResolved: 73, mttrSec: 51 },
        { label: 'Dec W3', detected: 72, autoResolved: 67, mttrSec: 45 },
        { label: 'Now', detected: 68 + derived.activeCount, autoResolved: 64, mttrSec: 42 },
      ];
    }
    return [
      { label: 'Dec 1', detected: 34, autoResolved: 28, mttrSec: 62 },
      { label: 'Dec 5', detected: 29, autoResolved: 25, mttrSec: 58 },
      { label: 'Dec 9', detected: 41, autoResolved: 36, mttrSec: 55 },
      { label: 'Dec 13', detected: 31, autoResolved: 28, mttrSec: 49 },
      { label: 'Dec 17', detected: 38, autoResolved: 35, mttrSec: 47 },
      { label: 'Dec 21', detected: 26, autoResolved: 24, mttrSec: 44 },
      { label: 'Dec 25', detected: 19, autoResolved: 18, mttrSec: 41 },
      { label: 'Dec 29', detected: 22 + derived.activeCount, autoResolved: 21, mttrSec: 42 },
    ];
  }, [analyticsRange, derived.activeCount]);

  const outcomeDonutData = useMemo(() => {
    const rows = [
      { name: 'Succeeded', value: derived.totalSucceeded, color: '#10B981' },
      { name: 'Running', value: Math.max(1, derived.running), color: '#18B8E6' },
      { name: 'Pending Gate', value: Math.max(1, derived.totalPending), color: '#F59E0B' },
      { name: 'Rolled Back', value: derived.totalFailed, color: '#F43F5E' },
    ];
    return rows;
  }, [derived]);

  const successRateSeries = useMemo(() => {
    if (analyticsRange === '7d') {
      return [
        { label: 'Mon', autonomous: 86, manual: 78 },
        { label: 'Tue', autonomous: 89, manual: 80 },
        { label: 'Wed', autonomous: 91, manual: 82 },
        { label: 'Thu', autonomous: 93, manual: 81 },
        { label: 'Fri', autonomous: 92, manual: 84 },
        { label: 'Sat', autonomous: 95, manual: 85 },
        { label: 'Sun', autonomous: Math.round(derived.successRate), manual: 83 },
      ];
    }
    if (analyticsRange === '90d') {
      return [
        { label: 'Oct', autonomous: 82, manual: 76 },
        { label: 'Nov', autonomous: 88, manual: 79 },
        { label: 'Dec', autonomous: Math.round(derived.successRate), manual: 82 },
      ];
    }
    return [
      { label: 'W1', autonomous: 85, manual: 78 },
      { label: 'W2', autonomous: 89, manual: 80 },
      { label: 'W3', autonomous: 91, manual: 81 },
      { label: 'W4', autonomous: Math.round(derived.successRate), manual: 83 },
    ];
  }, [analyticsRange, derived.successRate]);

  const layerHealthData = useMemo(() => {
    const baseActions = [24, 18, 31, 14, 19, 12];
    return systemLayers.map((layer, idx) => ({
      name:
        layer.layer === 'Application & Middleware'
          ? 'Application'
          : layer.layer === 'AI / LLM Workloads'
          ? 'AI / LLM'
          : layer.layer === 'Operating System'
          ? 'OS'
          : layer.layer,
      uptime: Number(layer.uptimePercent.toFixed(2)),
      actions: baseActions[idx % baseActions.length],
    }));
  }, [systemLayers]);

  if (!showKpis && !showCharts) return null;

  return (
    <div className="space-y-6">
      {/* ================================================================== */}
      {/* 1. EXECUTIVE KPI METRIC CARDS (6 interconnected, zero progress bars) */}
      {/* ================================================================== */}
      {showKpis && <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {kpiCards.map((card) => {
          const Icon = card.Icon;
          return (
            <button
              key={card.id}
              type="button"
              id={`kpi-card-${card.id}`}
              onClick={() => {
                if (!isViewer && onNavigateModule) onNavigateModule(card.targetModule);
              }}
              className={`text-left rounded-[20px] p-5 bg-[var(--hx-surface)] border transition-all flex flex-col justify-between gap-4 cursor-pointer group ${
                card.alert
                  ? 'border-amber-500/35 hover:border-amber-400/60'
                  : 'border-[var(--hx-border)] hover:border-[var(--border-brand)]'
              }`}
              style={{ boxShadow: 'var(--hx-shadow-card)' }}
            >
              {/* Top row: Icon + Label + Badge */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0 border border-[var(--hx-border)]"
                    style={{ backgroundColor: `${card.accent}1A`, color: card.accent }}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-[var(--hx-text-primary)] leading-snug line-clamp-2">
                      {card.label}
                    </div>
                    <div className="text-[11px] text-[var(--hx-text-dim)] truncate">
                      {card.context}
                    </div>
                  </div>
                </div>
                <DataSourceBadge source={card.source} compact />
              </div>

              {/* Middle row: Oversized KPI figure + micro sparkline */}
              <div className="flex items-end justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-[32px] font-bold tracking-[-0.035em] text-[var(--hx-text-primary)] tabular-nums leading-none">
                    {card.value}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${
                        card.deltaPositive ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {card.deltaPositive ? (
                        <ArrowUpRight className="w-3 h-3" />
                      ) : (
                        <ArrowDownRight className="w-3 h-3" />
                      )}
                      {card.delta}
                    </span>
                    <span className="text-[var(--hx-text-dim)] truncate">{card.comparison}</span>
                  </div>
                </div>

                <MiniSparkline data={card.spark} color={card.accent} id={card.id} />
              </div>
            </button>
          );
        })}
      </div>}

      {/* ================================================================== */}
      {/* 2. OPERATIONAL INTELLIGENCE CHARTS HEADER + RANGE TOGGLE           */}
      {/* ================================================================== */}
      {showCharts && (
      <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1 pt-1">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[var(--hx-accent-primary)]" />
          <h2 className="text-[16px] font-semibold text-[var(--hx-text-primary)]">
            Operational Performance &amp; Automation Analytics
          </h2>
          <DataSourceBadge source="demo" compact />
        </div>

        <PillToggle
          size="sm"
          ariaLabel="Overview analytics time range"
          value={analyticsRange}
          onChange={onRangeChange}
          options={[
            { id: '7d', label: '7D' },
            { id: '30d', label: '30D' },
            { id: '90d', label: '90D' },
          ]}
        />
      </div>

      {/* ================================================================== */}
      {/* 3. ANALYTICS ROW A: Incident Resolution Trend + Outcomes Donut     */}
      {/* ================================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Composed Incident & Auto-Resolution Trend */}
        <ConsoleCard className="xl:col-span-8 space-y-4">
          <ConsoleCardHeader
            title="Incident Volume & Autonomous Resolution"
            subtitle="Correlated incidents detected vs resolved automatically by Healix playbooks."
            action={
              <div className="flex items-center gap-4 text-[11px] text-[var(--hx-text-muted)] shrink-0">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2 rounded-[2px] bg-[#18B8E6]/40 border border-[#18B8E6]" />
                  Detected
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-emerald-400 rounded-full" />
                  Auto-Resolved
                </span>
              </div>
            }
          />

          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={incidentTrendData}
                margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="ov-detected-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#18B8E6" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#18B8E6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 4"
                  vertical={false}
                  stroke="rgba(148, 179, 214, 0.12)"
                />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#6B7E9A', fontSize: 11 }}
                  dy={8}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#6B7E9A', fontSize: 11 }}
                  width={34}
                />
                <Tooltip content={<ChartTooltipBox />} />
                <Area
                  type="monotone"
                  dataKey="detected"
                  name="Detected"
                  stroke="#18B8E6"
                  strokeWidth={2}
                  fill="url(#ov-detected-grad)"
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="autoResolved"
                  name="Auto-Resolved"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#10B981', strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: '#F1F5FB', stroke: '#10B981', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ConsoleCard>

        {/* Right: Remediation Outcomes Donut */}
        <ConsoleCard className="xl:col-span-4 space-y-4 flex flex-col justify-between">
          <ConsoleCardHeader
            title="Remediation Outcomes"
            subtitle="Live execution distribution."
            action={<Activity className="w-4 h-4 text-[var(--hx-text-dim)]" />}
          />

          <div className="relative h-[180px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={outcomeDonutData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={78}
                  paddingAngle={3}
                  strokeWidth={0}
                  isAnimationActive={false}
                >
                  {outcomeDonutData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltipBox />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[24px] font-bold tracking-[-0.03em] text-[var(--hx-text-primary)] tabular-nums leading-none">
                {derived.successRate.toFixed(0)}%
              </span>
              <span className="text-[10px] uppercase tracking-[0.06em] text-[var(--hx-text-dim)] mt-1">
                Success
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--hx-border)]">
            {outcomeDonutData.map((item) => (
              <div key={item.name} className="flex items-center justify-between text-[12px]">
                <span className="flex items-center gap-1.5 text-[var(--hx-text-muted)] truncate">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate">{item.name}</span>
                </span>
                <span className="font-mono font-semibold text-[var(--hx-text-primary)] tabular-nums">
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </ConsoleCard>
      </div>

      {/* ================================================================== */}
      {/* 4. ANALYTICS ROW B: Success Rate Bar Chart + Layer Automation Bars */}
      {/* ================================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ConsoleCard className="space-y-4">
          <ConsoleCardHeader
            title="Remediation Success Rate"
            subtitle="Autonomous Healix playbooks vs manual assisted actions (%)."
            action={
              <div className="flex items-center gap-3 text-[11px] text-[var(--hx-text-muted)] shrink-0">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2 rounded-[2px] bg-[#18B8E6]" />
                  Autonomous
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2 rounded-[2px] bg-[#8B5CF6]/75" />
                  Manual
                </span>
              </div>
            }
          />

          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={successRateSeries}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                barGap={6}
              >
                <CartesianGrid
                  strokeDasharray="3 4"
                  vertical={false}
                  stroke="rgba(148, 179, 214, 0.12)"
                />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#6B7E9A', fontSize: 11 }}
                  dy={8}
                />
                <YAxis
                  domain={[60, 100]}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#6B7E9A', fontSize: 11 }}
                  tickFormatter={(v: number) => `${v}%`}
                  width={46}
                />
                <Tooltip content={<ChartTooltipBox unitSuffix="%" />} />
                <Bar
                  dataKey="autonomous"
                  name="Autonomous"
                  fill="#18B8E6"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={26}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="manual"
                  name="Manual Assisted"
                  fill="rgba(139, 92, 246, 0.72)"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={26}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ConsoleCard>

        <ConsoleCard className="space-y-4">
          <ConsoleCardHeader
            title="Automation Activity by Layer"
            subtitle="Autonomous remediation runs executed per infrastructure tier."
            action={<Zap className="w-4 h-4 text-[var(--hx-accent-secondary)]" />}
          />

          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={layerHealthData}
                layout="vertical"
                margin={{ top: 4, right: 18, left: 6, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 4"
                  horizontal={false}
                  stroke="rgba(148, 179, 214, 0.10)"
                />
                <XAxis
                  type="number"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#6B7E9A', fontSize: 11 }}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  width={84}
                />
                <Tooltip content={<ChartTooltipBox unitSuffix=" runs" />} />
                <Bar
                  dataKey="actions"
                  name="Auto Runs"
                  fill="#F59E0B"
                  radius={[0, 6, 6, 0]}
                  barSize={16}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ConsoleCard>
      </div>
      </>
      )}
    </div>
  );
};
