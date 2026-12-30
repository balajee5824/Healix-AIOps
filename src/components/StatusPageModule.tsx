import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Cloud,
  Copy,
  Globe,
  MessageSquarePlus,
  RefreshCw,
  Server,
  ShieldCheck,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { CorrelatedIncident, IncidentRecord, Tenant, UserRole } from '../types';
import { auth, db, collection, query, where, limit, onSnapshot } from '../lib/firebase';
import {
  INITIAL_INCIDENTS,
  ensureOverviewSeeded,
  handleFirestoreError,
  OperationType,
  subscribeOverviewData,
} from '../lib/overviewData';
import {
  INITIAL_CORRELATED_INCIDENTS,
  initializeCorrelationData,
} from '../lib/correlationData';
import {
  ComponentHealthState,
  SHARED_INCIDENTS_EVENT,
  STATUS_UPDATES_EVENT,
  StatusPageUpdateEntry,
  canPostStatusUpdate,
  deriveComponentStatuses,
  loadSharedCorrelationIncidents,
  loadSharedOverviewIncidents,
  loadStatusUpdates,
  postStatusUpdate,
  saveSharedCorrelationIncidents,
  saveSharedOverviewIncidents,
  subscribeStatusUpdates,
} from '../lib/statusPageData';
import { DataSourceBadge } from './ui/DataSourceBadge';
import { SeverityBadge } from './ui/SemanticBadges';
import {
  ConsoleCard,
  ConsoleCardHeader,
  ConsoleStatusBadge,
  PillToggle,
} from './ui/ConsoleSystem';

type StatusTone = 'healthy' | 'warning' | 'critical';

const STATE_META: Record<
  ComponentHealthState,
  {
    label: string;
    tone: StatusTone;
    dotClass: string;
    pingClass: string;
    textClass: string;
    bgClass: string;
    borderClass: string;
    barColor: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  operational: {
    label: 'Operational',
    tone: 'healthy',
    dotClass: 'bg-emerald-400',
    pingClass: 'bg-emerald-400',
    textClass: 'text-emerald-400',
    bgClass: 'bg-emerald-500/10',
    borderClass: 'border-emerald-500/30',
    barColor: 'bg-emerald-500/80',
    Icon: CheckCircle2,
  },
  degraded: {
    label: 'Degraded',
    tone: 'warning',
    dotClass: 'bg-amber-400',
    pingClass: 'bg-amber-400',
    textClass: 'text-amber-400',
    bgClass: 'bg-amber-500/10',
    borderClass: 'border-amber-500/35',
    barColor: 'bg-amber-400/90',
    Icon: AlertTriangle,
  },
  outage: {
    label: 'Outage',
    tone: 'critical',
    dotClass: 'bg-rose-400',
    pingClass: 'bg-rose-400',
    textClass: 'text-rose-400',
    bgClass: 'bg-rose-500/10',
    borderClass: 'border-rose-500/35',
    barColor: 'bg-rose-500/90',
    Icon: XCircle,
  },
};

const UPTIME_BARS_COUNT = 48;

function isHybridOrOnPremRegion(region: string): boolean {
  const lower = region.toLowerCase();
  return (
    lower.includes('on-prem') ||
    lower.includes('colo') ||
    lower.includes('nyc-dc') ||
    lower.includes('ld4') ||
    lower.includes('dx')
  );
}

/**
 * Deterministic 48-segment illustrative history strip where the rightmost
 * segments reflect the component's live derived status.
 */
function buildIllustrativeUptimeBars(
  componentId: string,
  currentStatus: ComponentHealthState
): ComponentHealthState[] {
  let seed = 0;
  for (let i = 0; i < componentId.length; i++) {
    seed = (seed * 31 + componentId.charCodeAt(i)) % 997;
  }
  const bars: ComponentHealthState[] = [];
  for (let i = 0; i < UPTIME_BARS_COUNT; i++) {
    if (i === UPTIME_BARS_COUNT - 1) {
      bars.push(currentStatus);
    } else if (i === UPTIME_BARS_COUNT - 2 && currentStatus !== 'operational') {
      bars.push(currentStatus === 'outage' ? 'degraded' : 'operational');
    } else {
      const n = (seed + i * 17) % 100;
      if (n === 13) bars.push('degraded');
      else bars.push('operational');
    }
  }
  return bars;
}

function computeUptimeLabel(bars: ComponentHealthState[]): string {
  const weighted = bars.reduce((acc, s) => {
    if (s === 'operational') return acc + 1;
    if (s === 'degraded') return acc + 0.72;
    return acc + 0.25;
  }, 0);
  return `${((weighted / bars.length) * 100).toFixed(2)}%`;
}

type AnalyticsRange = '7d' | '30d' | '90d';

interface SlaPoint {
  label: string;
  uptime: number;
  isLive?: boolean;
}

interface IncidentTrendPoint {
  label: string;
  critical: number;
  warning: number;
  info: number;
  isLive?: boolean;
}

const SLA_TARGET_PCT = 99.9;

const SlaTooltip: React.FC<{ active?: boolean; payload?: { payload: SlaPoint }[] }> = ({
  active,
  payload,
}) => {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  const belowTarget = d.uptime < SLA_TARGET_PCT;
  return (
    <div className="rounded-[14px] px-3.5 py-2.5 bg-[var(--hx-surface-raised)] border border-[var(--hx-border-strong)] shadow-2xl space-y-1">
      <div className="flex items-center justify-between gap-3 text-[11px]">
        <span className="font-medium text-[var(--hx-text-muted)]">{d.label}</span>
        <span className="font-mono text-[10px] text-[var(--hx-text-dim)]">
          {d.isLive ? 'Live' : 'Sample'}
        </span>
      </div>
      <div className="text-[15px] font-bold text-[var(--hx-text-primary)] tabular-nums">
        {d.uptime.toFixed(2)}%
      </div>
      <div
        className={`text-[11px] font-medium ${
          belowTarget ? 'text-rose-400' : 'text-emerald-400'
        }`}
      >
        {belowTarget
          ? `${(SLA_TARGET_PCT - d.uptime).toFixed(2)}% below 99.9% SLA`
          : 'Meeting 99.9% SLA target'}
      </div>
    </div>
  );
};

const IncidentTrendTooltip: React.FC<{
  active?: boolean;
  payload?: { payload: IncidentTrendPoint }[];
}> = ({ active, payload }) => {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  const total = d.critical + d.warning + d.info;
  return (
    <div className="rounded-[14px] px-3.5 py-2.5 bg-[var(--hx-surface-raised)] border border-[var(--hx-border-strong)] shadow-2xl space-y-1.5 min-w-[155px]">
      <div className="flex items-center justify-between gap-3 text-[11px]">
        <span className="font-medium text-[var(--hx-text-muted)]">{d.label}</span>
        <span className="font-mono text-[10px] text-[var(--hx-text-dim)]">
          {d.isLive ? 'Live' : 'Sample'}
        </span>
      </div>
      <div className="text-[13px] font-bold text-[var(--hx-text-primary)] tabular-nums">
        {total} {total === 1 ? 'incident' : 'incidents'}
      </div>
      <div className="space-y-0.5 text-[11px]">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[var(--hx-text-secondary)]">
            <span className="w-2 h-2 rounded-full bg-rose-500" />
            Critical / P0
          </span>
          <span className="font-mono tabular-nums text-[var(--hx-text-primary)]">{d.critical}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[var(--hx-text-secondary)]">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            Warning
          </span>
          <span className="font-mono tabular-nums text-[var(--hx-text-primary)]">{d.warning}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[var(--hx-text-secondary)]">
            <span className="w-2 h-2 rounded-full bg-sky-400" />
            Info
          </span>
          <span className="font-mono tabular-nums text-[var(--hx-text-primary)]">{d.info}</span>
        </div>
      </div>
    </div>
  );
};

interface StatusPageModuleProps {
  userRole?: UserRole;
  activeTenant?: Tenant;
}

export const StatusPageModule: React.FC<StatusPageModuleProps> = ({
  userRole: propRole,
  activeTenant: propTenant,
}) => {
  const { activeTenant: ctxTenant, userProfile } = useAuth();
  const activeTenant = propTenant || ctxTenant;
  const tenantId = activeTenant?.id || 'tenant-global-fintech';
  const currentRole: UserRole = propRole || userProfile?.role || 'viewer';
  const canPost = canPostStatusUpdate(currentRole);

  const [refreshTick, setRefreshTick] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date>(() => new Date());
  const [copiedLink, setCopiedLink] = useState(false);
  const [updates, setUpdates] = useState<StatusPageUpdateEntry[]>(() =>
    loadStatusUpdates(tenantId)
  );
  const [statusFilter, setStatusFilter] = useState<'all' | ComponentHealthState>('all');
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>('30d');
  const [expandedCompIds, setExpandedCompIds] = useState<Record<string, boolean>>({});
  const [showAllActiveIncidents, setShowAllActiveIncidents] = useState(false);

  // Manual update form
  const [selectedCompId, setSelectedCompId] = useState('comp-payments-rds');
  const [postStatus, setPostStatus] = useState<ComponentHealthState>('degraded');
  const [postMessage, setPostMessage] = useState('');
  const [postedNotice, setPostedNotice] = useState<string | null>(null);

  const [liveOverviewIncidents, setLiveOverviewIncidents] = useState<IncidentRecord[] | null>(() =>
    loadSharedOverviewIncidents(tenantId)
  );
  const [liveCorrelatedIncidents, setLiveCorrelatedIncidents] = useState<CorrelatedIncident[] | null>(() =>
    loadSharedCorrelationIncidents(tenantId)
  );

  useEffect(() => {
    setUpdates(loadStatusUpdates(tenantId));
    setLiveOverviewIncidents(loadSharedOverviewIncidents(tenantId));
    setLiveCorrelatedIncidents(loadSharedCorrelationIncidents(tenantId));

    const onUpdates = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.tenantId === tenantId) setUpdates(loadStatusUpdates(tenantId));
    };
    const onIncidents = () => {
      setLiveOverviewIncidents(loadSharedOverviewIncidents(tenantId));
      setLiveCorrelatedIncidents(loadSharedCorrelationIncidents(tenantId));
      setRefreshTick((t) => t + 1);
      setLastSyncedAt(new Date());
    };
    window.addEventListener(STATUS_UPDATES_EVENT, onUpdates);
    window.addEventListener(SHARED_INCIDENTS_EVENT, onIncidents);
    window.addEventListener('storage', onIncidents);

    let unsubStatus = () => {};
    let unsubOverview = () => {};
    let unsubCorr = () => {};

    if (auth?.currentUser && db && tenantId) {
      void ensureOverviewSeeded(tenantId);
      void initializeCorrelationData(tenantId);
      unsubStatus = subscribeStatusUpdates(tenantId, (entries) => {
        setUpdates(entries);
      });
      unsubOverview = subscribeOverviewData(tenantId, {
        onIncidents: (list) => {
          saveSharedOverviewIncidents(tenantId, list);
          setLiveOverviewIncidents(list);
          setLastSyncedAt(new Date());
        },
      });
      const corrQ = query(
        collection(db, 'correlated_incidents'),
        where('tenantId', '==', tenantId),
        limit(50)
      );
      unsubCorr = onSnapshot(
        corrQ,
        (snapshot) => {
          const list = snapshot.docs.map((d) => d.data() as CorrelatedIncident);
          saveSharedCorrelationIncidents(tenantId, list);
          setLiveCorrelatedIncidents(list);
          setLastSyncedAt(new Date());
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'correlated_incidents')
      );
    }

    return () => {
      window.removeEventListener(STATUS_UPDATES_EVENT, onUpdates);
      window.removeEventListener(SHARED_INCIDENTS_EVENT, onIncidents);
      window.removeEventListener('storage', onIncidents);
      unsubStatus();
      unsubOverview();
      unsubCorr();
    };
  }, [tenantId]);

  const statusSnapshot = useMemo(() => {
    const ov =
      liveOverviewIncidents ||
      loadSharedOverviewIncidents(tenantId) ||
      (auth?.currentUser ? [] : INITIAL_INCIDENTS);
    const corr =
      liveCorrelatedIncidents ||
      loadSharedCorrelationIncidents(tenantId) ||
      (auth?.currentUser ? [] : INITIAL_CORRELATED_INCIDENTS);
    return deriveComponentStatuses(ov, corr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, refreshTick, liveOverviewIncidents, liveCorrelatedIncidents]);

  const overallMeta = STATE_META[statusSnapshot.overall];
  const OverallIcon = overallMeta.Icon;

  const counts = useMemo(() => {
    let operational = 0;
    let degraded = 0;
    let outage = 0;
    statusSnapshot.components.forEach((c) => {
      if (c.status === 'operational') operational++;
      else if (c.status === 'degraded') degraded++;
      else outage++;
    });
    const availabilityPct =
      statusSnapshot.components.length > 0
        ? ((operational * 1 + degraded * 0.72 + outage * 0.25) /
            statusSnapshot.components.length) *
          100
        : 100;
    return { operational, degraded, outage, availabilityPct };
  }, [statusSnapshot.components]);

  // Deduplicate active incidents across all components for one calm summary card
  const uniqueActiveIncidents = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        title: string;
        severity: 'disaster' | 'critical' | 'warning' | 'info';
        isSeeded?: boolean;
        affectedComponents: string[];
      }
    >();
    statusSnapshot.components.forEach((comp) => {
      comp.activeIncidents.forEach((inc) => {
        const existing = map.get(inc.id);
        if (existing) {
          if (!existing.affectedComponents.includes(comp.name)) {
            existing.affectedComponents.push(comp.name);
          }
        } else {
          map.set(inc.id, {
            id: inc.id,
            title: inc.title,
            severity: inc.severity,
            isSeeded: inc.isSeeded,
            affectedComponents: [comp.name],
          });
        }
      });
    });
    const sevOrder = { disaster: 0, critical: 1, warning: 2, info: 3 };
    return Array.from(map.values()).sort(
      (a, b) => (sevOrder[a.severity] ?? 4) - (sevOrder[b.severity] ?? 4)
    );
  }, [statusSnapshot.components]);

  // Live severity breakdown from active deduplicated incidents
  const liveSeverityCounts = useMemo(() => {
    let critical = 0;
    let warning = 0;
    let info = 0;
    uniqueActiveIncidents.forEach((inc) => {
      if (inc.severity === 'disaster' || inc.severity === 'critical') critical++;
      else if (inc.severity === 'warning') warning++;
      else info++;
    });
    return { critical, warning, info, total: critical + warning + info };
  }, [uniqueActiveIncidents]);

  // SLA Uptime series — historical illustrative points anchored by live current availability
  const slaAnalytics = useMemo(() => {
    const livePct = Number(counts.availabilityPct.toFixed(2));
    const templates: Record<AnalyticsRange, { label: string; uptime: number }[]> = {
      '7d': [
        { label: '6d ago', uptime: 99.98 },
        { label: '5d ago', uptime: 99.95 },
        { label: '4d ago', uptime: 99.84 },
        { label: '3d ago', uptime: 99.92 },
        { label: '2d ago', uptime: 99.78 },
        { label: 'Yesterday', uptime: 99.86 },
      ],
      '30d': [
        { label: 'Dec 1', uptime: 99.99 },
        { label: 'Dec 5', uptime: 99.96 },
        { label: 'Dec 9', uptime: 99.82 },
        { label: 'Dec 13', uptime: 99.94 },
        { label: 'Dec 17', uptime: 99.76 },
        { label: 'Dec 21', uptime: 99.91 },
        { label: 'Dec 25', uptime: 99.97 },
        { label: 'Dec 28', uptime: 99.64 },
      ],
      '90d': [
        { label: 'Oct W1', uptime: 99.98 },
        { label: 'Oct W3', uptime: 99.91 },
        { label: 'Nov W1', uptime: 99.85 },
        { label: 'Nov W2', uptime: 99.96 },
        { label: 'Nov W4', uptime: 99.79 },
        { label: 'Dec W1', uptime: 99.93 },
        { label: 'Dec W3', uptime: 99.88 },
        { label: 'Dec W4', uptime: 99.72 },
      ],
    };
    const historical = templates[analyticsRange];
    const historicalAvg =
      historical.reduce((sum, pt) => sum + pt.uptime, 0) / historical.length;
    const points: SlaPoint[] = historical;
    return {
      points,
      historicalAvg,
      livePct,
      yDomainMin: 99.5,
    };
  }, [analyticsRange, counts.availabilityPct]);

  // Incident Volume & Severity trend — historical illustrative bars + live active bar
  const incidentTrend = useMemo(() => {
    const templates: Record<AnalyticsRange, Omit<IncidentTrendPoint, 'isLive'>[]> = {
      '7d': [
        { label: '6d ago', critical: 0, warning: 2, info: 1 },
        { label: '5d ago', critical: 1, warning: 1, info: 2 },
        { label: '4d ago', critical: 0, warning: 3, info: 1 },
        { label: '3d ago', critical: 1, warning: 2, info: 0 },
        { label: '2d ago', critical: 2, warning: 1, info: 2 },
        { label: 'Yesterday', critical: 1, warning: 2, info: 1 },
      ],
      '30d': [
        { label: 'Dec 1', critical: 1, warning: 3, info: 2 },
        { label: 'Dec 5', critical: 0, warning: 2, info: 3 },
        { label: 'Dec 9', critical: 2, warning: 4, info: 1 },
        { label: 'Dec 13', critical: 1, warning: 2, info: 2 },
        { label: 'Dec 17', critical: 3, warning: 3, info: 2 },
        { label: 'Dec 21', critical: 1, warning: 2, info: 1 },
        { label: 'Dec 25', critical: 0, warning: 1, info: 2 },
        { label: 'Dec 28', critical: 2, warning: 3, info: 1 },
      ],
      '90d': [
        { label: 'Oct W1', critical: 2, warning: 4, info: 3 },
        { label: 'Oct W3', critical: 1, warning: 5, info: 2 },
        { label: 'Nov W1', critical: 3, warning: 4, info: 4 },
        { label: 'Nov W2', critical: 1, warning: 3, info: 2 },
        { label: 'Nov W4', critical: 2, warning: 6, info: 3 },
        { label: 'Dec W1', critical: 1, warning: 3, info: 2 },
        { label: 'Dec W3', critical: 2, warning: 4, info: 1 },
        { label: 'Dec W4', critical: 3, warning: 3, info: 2 },
      ],
    };
    const points: IncidentTrendPoint[] = [
      ...templates[analyticsRange],
      {
        label: 'Now',
        critical: liveSeverityCounts.critical,
        warning: liveSeverityCounts.warning,
        info: liveSeverityCounts.info,
        isLive: true,
      },
    ];
    const peak = Math.max(...points.map((p) => p.critical + p.warning + p.info));
    const avg =
      points.reduce((acc, p) => acc + p.critical + p.warning + p.info, 0) / points.length;
    return { points, peak, avg };
  }, [analyticsRange, liveSeverityCounts]);

  const filteredComponents = useMemo(() => {
    if (statusFilter === 'all') return statusSnapshot.components;
    return statusSnapshot.components.filter((c) => c.status === statusFilter);
  }, [statusSnapshot.components, statusFilter]);

  const cloudComponents = useMemo(
    () => filteredComponents.filter((c) => !isHybridOrOnPremRegion(c.region)),
    [filteredComponents]
  );
  const onPremComponents = useMemo(
    () => filteredComponents.filter((c) => isHybridOrOnPremRegion(c.region)),
    [filteredComponents]
  );

  const toggleExpand = (compId: string) => {
    setExpandedCompIds((prev) => ({ ...prev, [compId]: !prev[compId] }));
  };

  const handleSync = () => {
    setRefreshTick((t) => t + 1);
    setLastSyncedAt(new Date());
  };

  const handleCopyStatusUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleSubmitUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPost || !postMessage.trim()) return;
    const comp = statusSnapshot.components.find((c) => c.id === selectedCompId);
    const created = postStatusUpdate(tenantId, {
      componentId: selectedCompId,
      componentName: comp?.name || 'Platform Status',
      status: postStatus,
      message: postMessage.trim(),
      authorName: userProfile?.displayName || currentRole,
      authorRole: currentRole,
    });
    setUpdates((prev) => [created, ...prev]);
    setPostMessage('');
    setPostedNotice('Status update published to incident log.');
    setTimeout(() => setPostedNotice(null), 3200);
  };

  const renderComponentGroup = (
    groupTitle: string,
    GroupIcon: React.FC<{ className?: string }>,
    items: typeof statusSnapshot.components
  ) => {
    if (items.length === 0) return null;
    const opCount = items.filter((c) => c.status === 'operational').length;

    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--hx-text-muted)]">
            <GroupIcon className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
            <span>{groupTitle}</span>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-[var(--hx-text-dim)]">
            {opCount}/{items.length} Operational
          </span>
        </div>

        <div className="rounded-[18px] border border-[var(--hx-border)] bg-[var(--hx-surface-inset)]/60 divide-y divide-[var(--hx-border)] overflow-hidden">
          {items.map((comp) => {
            const meta = STATE_META[comp.status];
            const bars = buildIllustrativeUptimeBars(comp.id, comp.status);
            const uptimeLabel = computeUptimeLabel(bars);
            const isExpanded = Boolean(expandedCompIds[comp.id]);
            const incidentCount = comp.activeIncidents.length;

            return (
              <div
                key={comp.id}
                id={`status-component-${comp.id}`}
                data-component-status={comp.status}
                className="transition-colors"
              >
                <button
                  type="button"
                  onClick={() => toggleExpand(comp.id)}
                  aria-expanded={isExpanded}
                  className="w-full text-left px-5 py-4 hover:bg-[var(--hx-surface-raised)]/55 transition-colors cursor-pointer space-y-3"
                >
                  {/* Top Row: Name + Region + Status Pill */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="relative flex h-2.5 w-2.5 shrink-0">
                        {comp.status !== 'operational' && (
                          <span
                            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-60 ${meta.pingClass}`}
                          />
                        )}
                        <span
                          className={`relative inline-flex rounded-full h-2.5 w-2.5 ${meta.dotClass}`}
                        />
                      </span>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                        <span className="text-[14px] font-semibold text-[var(--hx-text-primary)] truncate">
                          {comp.name}
                        </span>
                        <span className="text-[11px] font-mono text-[var(--hx-text-dim)] px-2 py-0.5 rounded-md bg-[var(--hx-surface)] border border-[var(--hx-border)]">
                          {comp.region}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-center">
                      {incidentCount > 0 && (
                        <span className="text-[11px] font-medium tabular-nums text-[var(--hx-text-muted)]">
                          {incidentCount} active {incidentCount === 1 ? 'signal' : 'signals'}
                        </span>
                      )}
                      <ConsoleStatusBadge tone={meta.tone} label={meta.label} />
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-[var(--hx-text-dim)]" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[var(--hx-text-dim)]" />
                      )}
                    </div>
                  </div>

                  {/* Signature SaaS 48-segment Uptime History Strip */}
                  <div className="space-y-1.5 pl-5.5">
                    <div
                      className="flex items-center gap-[3px] h-5"
                      aria-label={`${comp.name} illustrative uptime history`}
                    >
                      {bars.map((state, idx) => (
                        <span
                          key={idx}
                          title={
                            idx === bars.length - 1
                              ? `Live now: ${STATE_META[state].label}`
                              : `${bars.length - 1 - idx}d ago · Illustrative: ${STATE_META[state].label}`
                          }
                          className={`flex-1 h-full rounded-[2px] transition-opacity hover:opacity-75 ${STATE_META[state].barColor}`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--hx-text-dim)]">
                      <span>48 days ago</span>
                      <span className="font-mono tabular-nums text-[var(--hx-text-muted)]">
                        {uptimeLabel} uptime (sample history)
                      </span>
                      <span>Live now</span>
                    </div>
                  </div>
                </button>

                {/* Expandable Details Drawer (keeps rows calm by default) */}
                {isExpanded && (
                  <div className="px-5 pb-4 pt-1 pl-10.5 space-y-3 border-t border-[var(--hx-border)]/70 bg-[var(--hx-surface)]/45">
                    <p className="text-[12px] text-[var(--hx-text-muted)] pt-2">
                      {comp.description}
                    </p>

                    {comp.activeIncidents.length === 0 ? (
                      <div className="flex items-center gap-2 text-[12px] text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>No active incidents impacting this component.</span>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {comp.activeIncidents.map((inc) => (
                          <div
                            key={inc.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-[12px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]"
                          >
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <SeverityBadge severity={inc.severity} compact />
                              <span className="text-[12px] font-mono text-[var(--hx-accent-primary)]">
                                {inc.id}
                              </span>
                              <span className="text-[12px] text-[var(--hx-text-primary)] truncate max-w-lg">
                                {inc.title}
                              </span>
                            </div>
                            <DataSourceBadge source={inc.isSeeded ? 'demo' : 'live'} compact />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const visibleActiveIncidents = showAllActiveIncidents
    ? uniqueActiveIncidents
    : uniqueActiveIncidents.slice(0, 4);

  return (
    <div className="space-y-6">
      {/* ================================================================== */}
      {/* 1. HERO STATUS BANNER + INTEGRATED HEALTH SUMMARY STRIP            */}
      {/* ================================================================== */}
      <ConsoleCard variant="hero" padding="lg" className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div
              className={`w-13 h-13 rounded-[16px] flex items-center justify-center shrink-0 border ${overallMeta.bgClass} ${overallMeta.borderClass}`}
            >
              <OverallIcon className={`w-6 h-6 ${overallMeta.colorClass}`} />
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--hx-text-muted)]">
                <Globe className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
                <span className="font-medium text-[var(--hx-text-secondary)]">
                  Customer Status Page
                </span>
                <span>·</span>
                <span>{activeTenant?.name}</span>
              </div>
              <h1
                id="status-page-overall-headline"
                className="text-2xl sm:text-[30px] font-bold tracking-[-0.03em] text-[var(--hx-text-primary)] leading-tight"
              >
                {statusSnapshot.overall === 'operational'
                  ? 'All Systems Operational'
                  : statusSnapshot.overall === 'degraded'
                  ? 'Partial Service Degradation'
                  : 'Active Service Outage Detected'}
              </h1>
              <p className="text-[13px] text-[var(--hx-text-muted)]">
                Live health derived from{' '}
                <strong className="font-semibold text-[var(--hx-text-primary)] tabular-nums">
                  {statusSnapshot.activeCount}
                </strong>{' '}
                active incident{statusSnapshot.activeCount === 1 ? '' : 's'}. Resolving an
                incident in Correlation or Overview restores its component automatically.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="text-[11px] font-mono text-[var(--hx-text-dim)] mr-1 tabular-nums">
              Synced{' '}
              {lastSyncedAt.toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </div>
            <button
              type="button"
              onClick={handleCopyStatusUrl}
              className="h-9 px-3.5 rounded-full bg-[var(--hx-surface-inset)] hover:bg-[var(--hx-surface-raised)] border border-[var(--hx-border)] text-[12px] font-medium text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Share Link</span>
                </>
              )}
            </button>
            <button
              type="button"
              id="btn-refresh-status-page"
              onClick={handleSync}
              className="h-9 px-4 rounded-full bg-[var(--hx-text-primary)] text-[var(--hx-bg)] hover:opacity-90 text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-opacity"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sync Now</span>
            </button>
          </div>
        </div>

        {/* 4-column Health Summary Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-[var(--hx-border)]">
          <div className="rounded-[14px] p-4 bg-[var(--hx-surface-inset)]/75 border border-[var(--hx-border)] space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--hx-text-dim)]">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
              <span>Availability Index</span>
            </div>
            <div className="text-[24px] font-bold tracking-[-0.03em] text-[var(--hx-text-primary)] tabular-nums leading-none pt-1">
              {counts.availabilityPct.toFixed(1)}%
            </div>
            <div className="text-[11px] text-[var(--hx-text-muted)]">
              Across {statusSnapshot.components.length} monitored tiers
            </div>
          </div>

          <div className="rounded-[14px] p-4 bg-[var(--hx-surface-inset)]/75 border border-[var(--hx-border)] space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--hx-text-dim)]">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>Operational</span>
            </div>
            <div className="text-[24px] font-bold tracking-[-0.03em] text-emerald-400 tabular-nums leading-none pt-1">
              {counts.operational}
            </div>
            <div className="text-[11px] text-[var(--hx-text-muted)]">
              Healthy components
            </div>
          </div>

          <div className="rounded-[14px] p-4 bg-[var(--hx-surface-inset)]/75 border border-[var(--hx-border)] space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--hx-text-dim)]">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              <span>Degraded</span>
            </div>
            <div className="text-[24px] font-bold tracking-[-0.03em] text-amber-400 tabular-nums leading-none pt-1">
              {counts.degraded}
            </div>
            <div className="text-[11px] text-[var(--hx-text-muted)]">
              Elevated latency / warnings
            </div>
          </div>

          <div className="rounded-[14px] p-4 bg-[var(--hx-surface-inset)]/75 border border-[var(--hx-border)] space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--hx-text-dim)]">
              <span className="w-2 h-2 rounded-full bg-rose-400" />
              <span>Major Outage</span>
            </div>
            <div className="text-[24px] font-bold tracking-[-0.03em] text-rose-400 tabular-nums leading-none pt-1">
              {counts.outage}
            </div>
            <div className="text-[11px] text-[var(--hx-text-muted)]">
              Critical active disruption
            </div>
          </div>
        </div>
      </ConsoleCard>

      {/* ================================================================== */}
      {/* 2. SLA UPTIME & INCIDENT TREND ANALYTICS                           */}
      {/* ================================================================== */}
      <section aria-label="SLA Uptime and Incident Trend Analytics" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[var(--hx-accent-primary)]" />
            <h2 className="text-[16px] font-semibold text-[var(--hx-text-primary)]">
              SLA Uptime &amp; Incident Trends
            </h2>
            <DataSourceBadge source="demo" compact />
          </div>

          <PillToggle
            size="sm"
            ariaLabel="Analytics time window"
            value={analyticsRange}
            onChange={setAnalyticsRange}
            options={[
              { id: '7d', label: '7D' },
              { id: '30d', label: '30D' },
              { id: '90d', label: '90D' },
            ]}
          />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Chart A: SLA Uptime % vs 99.90% Target */}
          <ConsoleCard className="space-y-4 flex flex-col justify-between">
            <ConsoleCardHeader
              title="Fleet SLA Uptime Trend"
              subtitle="Rolling SLA history vs 99.90% target."
              action={
                <div className="text-right shrink-0">
                  <div className="text-[11px] uppercase tracking-[0.06em] text-[var(--hx-text-dim)]">
                    Avg SLA ({analyticsRange.toUpperCase()})
                  </div>
                  <div className="text-[20px] font-bold tracking-[-0.03em] text-[var(--hx-text-primary)] tabular-nums leading-tight">
                    {slaAnalytics.historicalAvg.toFixed(2)}%
                  </div>
                </div>
              }
            />

            <div className="h-[210px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={slaAnalytics.points}
                  margin={{ top: 12, right: 12, left: -4, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="status-sla-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#18B8E6" stopOpacity={0.32} />
                      <stop offset="100%" stopColor="#18B8E6" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 4"
                    vertical={false}
                    stroke="var(--hx-border)"
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#6B7E9A', fontSize: 11 }}
                    dy={8}
                    minTickGap={16}
                  />
                  <YAxis
                    domain={[slaAnalytics.yDomainMin, 100]}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#6B7E9A', fontSize: 11 }}
                    tickFormatter={(v: number) => `${v.toFixed(1)}%`}
                    width={52}
                  />
                  <ReferenceLine
                    y={SLA_TARGET_PCT}
                    stroke="#10B981"
                    strokeDasharray="4 4"
                    strokeOpacity={0.85}
                  />
                  <Tooltip
                    cursor={{ stroke: '#18B8E6', strokeWidth: 1, strokeDasharray: '4 4' }}
                    content={<SlaTooltip />}
                  />
                  <Area
                    type="monotone"
                    dataKey="uptime"
                    stroke="#18B8E6"
                    strokeWidth={2.25}
                    fill="url(#status-sla-fill)"
                    isAnimationActive={false}
                    activeDot={{
                      r: 5,
                      fill: '#F1F5FB',
                      stroke: '#18B8E6',
                      strokeWidth: 2.5,
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="pt-3 border-t border-[var(--hx-border)] flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <div className="flex items-center gap-4 text-[var(--hx-text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-[#18B8E6] rounded-full" />
                  Uptime %
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 border-t border-dashed border-emerald-400" />
                  Target (99.90%)
                </span>
              </div>
              <span
                className={`font-mono tabular-nums font-semibold ${
                  slaAnalytics.livePct >= SLA_TARGET_PCT
                    ? 'text-emerald-400'
                    : slaAnalytics.livePct >= 75
                    ? 'text-amber-400'
                    : 'text-rose-400'
                }`}
              >
                Live snapshot: {slaAnalytics.livePct.toFixed(1)}%
              </span>
            </div>
          </ConsoleCard>

          {/* Chart B: Stacked Incident Volume & Severity Trend */}
          <ConsoleCard className="space-y-4 flex flex-col justify-between">
            <ConsoleCardHeader
              title="Incident Volume & Severity"
              subtitle="Historical counts + live active severity split."
              action={
                <div className="text-right shrink-0">
                  <div className="text-[11px] uppercase tracking-[0.06em] text-[var(--hx-text-dim)]">
                    Active Now
                  </div>
                  <div className="text-[20px] font-bold tracking-[-0.03em] text-[var(--hx-text-primary)] tabular-nums leading-tight">
                    {liveSeverityCounts.total}
                  </div>
                </div>
              }
            />

            <div className="h-[210px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={incidentTrend.points}
                  margin={{ top: 12, right: 12, left: -18, bottom: 0 }}
                  barSize={analyticsRange === '7d' ? 26 : 20}
                >
                  <CartesianGrid
                    strokeDasharray="3 4"
                    vertical={false}
                    stroke="var(--hx-border)"
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#6B7E9A', fontSize: 11 }}
                    dy={8}
                    minTickGap={16}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#6B7E9A', fontSize: 11 }}
                    width={36}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 179, 214, 0.06)' }}
                    content={<IncidentTrendTooltip />}
                  />
                  <Bar dataKey="critical" stackId="inc" fill="#F43F5E" radius={[0, 0, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="warning" stackId="inc" fill="#F59E0B" radius={[0, 0, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="info" stackId="inc" fill="#38BDF8" radius={[5, 5, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="pt-3 border-t border-[var(--hx-border)] flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <div className="flex flex-wrap items-center gap-3.5 text-[var(--hx-text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  Critical
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  Warning
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-sky-400" />
                  Info
                </span>
              </div>
              <span className="font-mono tabular-nums text-[var(--hx-text-muted)]">
                Avg {incidentTrend.avg.toFixed(1)} · Peak {incidentTrend.peak}
              </span>
            </div>
          </ConsoleCard>
        </div>
      </section>

      {/* ================================================================== */}
      {/* 3. DEDUPLICATED ACTIVE INCIDENTS SUMMARY CARD                      */}
      {/* ================================================================== */}
      {uniqueActiveIncidents.length > 0 && (
        <ConsoleCard className="space-y-4">
          <ConsoleCardHeader
            title="Active Impacting Incidents"
            subtitle="Deduplicated across all affected service components. Click any component below for per-service breakdown."
            action={
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-mono tabular-nums text-[var(--hx-text-muted)]">
                  <Activity className="w-3.5 h-3.5 text-rose-400" />
                  <span>{uniqueActiveIncidents.length} active</span>
                </span>
              </div>
            }
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visibleActiveIncidents.map((inc) => (
              <div
                key={inc.id}
                className="p-4 rounded-[16px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <SeverityBadge severity={inc.severity} compact />
                    <span className="text-[12px] font-mono text-[var(--hx-accent-primary)]">
                      {inc.id}
                    </span>
                  </div>
                  <DataSourceBadge source={inc.isSeeded ? 'demo' : 'live'} compact />
                </div>
                <div className="text-[13px] font-semibold text-[var(--hx-text-primary)] leading-snug line-clamp-2">
                  {inc.title}
                </div>
                <div className="text-[11px] text-[var(--hx-text-dim)] truncate">
                  Impacts: {inc.affectedComponents.join(', ')}
                </div>
              </div>
            ))}
          </div>

          {uniqueActiveIncidents.length > 4 && (
            <button
              type="button"
              onClick={() => setShowAllActiveIncidents((v) => !v)}
              className="text-[12px] font-semibold text-[var(--hx-accent-primary)] hover:opacity-80 cursor-pointer"
            >
              {showAllActiveIncidents
                ? 'Show fewer incidents'
                : `Show all ${uniqueActiveIncidents.length} impacting incidents`}
            </button>
          )}
        </ConsoleCard>
      )}

      {/* ================================================================== */}
      {/* 3. GROUPED SERVICE COMPONENTS WITH 48-DAY UPTIME HISTORY STRIPS    */}
      {/* ================================================================== */}
      <ConsoleCard className="space-y-6">
        <ConsoleCardHeader
          title="Service Components"
          subtitle="Click any service row to inspect its correlated incidents and diagnostic details."
          action={
            <PillToggle
              size="sm"
              ariaLabel="Filter components by status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { id: 'all', label: 'All', count: statusSnapshot.components.length },
                { id: 'outage', label: 'Outage', count: counts.outage },
                { id: 'degraded', label: 'Degraded', count: counts.degraded },
                { id: 'operational', label: 'Operational', count: counts.operational },
              ]}
            />
          }
        />

        {filteredComponents.length === 0 ? (
          <div className="py-10 text-center rounded-[16px] border border-dashed border-[var(--hx-border-strong)] text-[13px] text-[var(--hx-text-muted)]">
            No service components currently match the <strong className="text-[var(--hx-text-primary)]">{statusFilter}</strong> filter.
          </div>
        ) : (
          <div className="space-y-6">
            {renderComponentGroup('Public Cloud Services', Cloud, cloudComponents)}
            {renderComponentGroup('On-Premises & Hybrid Infrastructure', Server, onPremComponents)}
          </div>
        )}
      </ConsoleCard>

      {/* ================================================================== */}
      {/* 4. STAKEHOLDER UPDATE COMPOSER + VERTICAL INCIDENT TIMELINE        */}
      {/* ================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Composer */}
        <ConsoleCard className="lg:col-span-5 space-y-5">
          <div className="space-y-1">
            <h2 className="text-[17px] font-semibold text-[var(--hx-text-primary)] flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4 text-[var(--hx-accent-primary)]" />
              <span>Post Status Update</span>
            </h2>
            <p className="text-[12px] text-[var(--hx-text-muted)] leading-relaxed">
              {canPost
                ? 'Publish a timestamped stakeholder communication to the incident timeline below.'
                : 'Ops Engineer, Approver, or Admin role required to publish public status updates.'}
            </p>
          </div>

          {canPost && (
            <form id="status-update-form" onSubmit={handleSubmitUpdate} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="status-update-component"
                  className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--hx-text-dim)] block"
                >
                  Component
                </label>
                <select
                  id="status-update-component"
                  value={selectedCompId}
                  onChange={(e) => setSelectedCompId(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-[12px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-[13px] text-[var(--hx-text-primary)] focus:outline-none focus:border-[var(--border-brand)] cursor-pointer"
                >
                  {statusSnapshot.components.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="status-update-state"
                  className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--hx-text-dim)] block"
                >
                  Status Label
                </label>
                <select
                  id="status-update-state"
                  value={postStatus}
                  onChange={(e) => setPostStatus(e.target.value as ComponentHealthState)}
                  className="w-full h-10 px-3.5 rounded-[12px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-[13px] text-[var(--hx-text-primary)] focus:outline-none focus:border-[var(--border-brand)] cursor-pointer"
                >
                  <option value="operational">Operational</option>
                  <option value="degraded">Degraded</option>
                  <option value="outage">Outage</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="status-update-message"
                  className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--hx-text-dim)] block"
                >
                  Update Message
                </label>
                <textarea
                  id="status-update-message"
                  rows={4}
                  value={postMessage}
                  onChange={(e) => setPostMessage(e.target.value)}
                  placeholder="Investigating elevated connection saturation on payment pool nodes. Failover traffic has been routed cleanly..."
                  className="w-full p-3.5 rounded-[12px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-[13px] text-[var(--hx-text-primary)] placeholder-[var(--hx-text-dim)] focus:outline-none focus:border-[var(--border-brand)] resize-none leading-relaxed"
                  required
                />
              </div>

              <button
                id="btn-post-status-update"
                type="submit"
                className="w-full h-10 rounded-full bg-[var(--hx-text-primary)] text-[var(--hx-bg)] hover:opacity-90 text-[13px] font-semibold transition-opacity cursor-pointer"
              >
                Publish Update
              </button>

              {postedNotice && (
                <div className="text-[12px] text-emerald-400 flex items-center gap-1.5 pt-0.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{postedNotice}</span>
                </div>
              )}
            </form>
          )}
        </ConsoleCard>

        {/* Vertical Editorial Timeline */}
        <ConsoleCard className="lg:col-span-7 space-y-5">
          <ConsoleCardHeader
            title={`Incident Update Timeline (${updates.length})`}
            subtitle="Chronological log of customer-facing updates published by your operations team."
            action={<Clock className="w-4 h-4 text-[var(--hx-text-dim)]" />}
          />

          {updates.length === 0 ? (
            <div className="p-10 rounded-[16px] border border-dashed border-[var(--hx-border-strong)] text-center space-y-1.5">
              <p className="text-[13px] font-medium text-[var(--hx-text-secondary)]">
                No manual status updates published yet.
              </p>
              <p className="text-[12px] text-[var(--hx-text-dim)]">
                Use the composer on the left to post a live timestamped update for stakeholders.
              </p>
            </div>
          ) : (
            <div
              id="status-update-log"
              className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-[var(--hx-border-strong)]"
            >
              {updates.map((upd) => {
                const meta = STATE_META[upd.status];
                return (
                  <div key={upd.id} className="relative">
                    <span
                      className={`absolute -left-6 top-4 w-3.5 h-3.5 rounded-full border-2 border-[var(--hx-surface)] ${meta.dotClass}`}
                    />
                    <div className="p-4 rounded-[16px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <ConsoleStatusBadge tone={meta.tone} label={meta.label} />
                          <span className="text-[13px] font-semibold text-[var(--hx-text-primary)] truncate">
                            {upd.componentName}
                          </span>
                          <DataSourceBadge source={upd.isSeeded ? 'demo' : 'live'} compact />
                        </div>
                        <span className="text-[11px] font-mono tabular-nums text-[var(--hx-text-dim)] shrink-0">
                          {new Date(upd.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-[13px] text-[var(--hx-text-secondary)] leading-relaxed">
                        {upd.message}
                      </p>
                      <div className="text-[11px] text-[var(--hx-text-dim)]">
                        Posted by{' '}
                        <span className="text-[var(--hx-text-muted)] font-medium">
                          {upd.authorName}
                        </span>{' '}
                        ({upd.authorRole.replace(/_/g, ' ')})
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ConsoleCard>
      </div>
    </div>
  );
};
