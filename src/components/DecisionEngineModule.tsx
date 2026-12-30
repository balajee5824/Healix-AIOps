import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Calendar,
  ChevronRight,
  FlaskConical,
  GitBranch,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { ModuleId, Tenant, UserRole } from '../types';
import {
  DECISION_POLICIES_UPDATED_EVENT,
  DECISION_SIGNAL_ROUTED_EVENT,
  DECISION_SIMULATIONS_UPDATED_EVENT,
  DecisionTimeRange,
  LiveFlowInputSource,
  collectDecisionPipelineState,
  loadDecisionPolicies,
  loadPolicyChangeLog,
  loadSimulationHistory,
  subscribeDecisionEngineData,
} from '../lib/decisionEngine';
import { fetchServerLiveWebhookAlerts, subscribeLiveWebhookAlerts } from '../lib/liveWebhookAlerts';
import { SHARED_INCIDENTS_EVENT } from '../lib/statusPageData';
import { REMEDIATIONS_UPDATED_EVENT } from '../lib/sopVersioning';
import { AI_GOVERNANCE_UPDATED_EVENT } from '../lib/aiGovernanceData';
import { AUDIT_LOGS_UPDATED_EVENT, initializeAuditData } from '../lib/auditData';
import { LiveFlowTab } from './decision_engine/LiveFlowTab';
import { PoliciesTab } from './decision_engine/PoliciesTab';
import { SimulatorTab } from './decision_engine/SimulatorTab';
import { ScorecardTab } from './decision_engine/ScorecardTab';

export type DecisionEngineTab = 'live_flow' | 'policies' | 'simulator' | 'scorecard';

interface DecisionEngineModuleProps {
  userRole: UserRole;
  userName: string;
  userEmail: string;
  activeTenant: Tenant;
  onNavigateModule: (moduleId: ModuleId) => void;
  onOpenIncident: (incidentId: string) => void;
  initialTab?: DecisionEngineTab;
}

function getDefaultCustomDates(): { start: string; end: string } {
  const end = new Date();
  const start = new Date(end.getTime() - 7 * 86_400_000);
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

export const DecisionEngineModule: React.FC<DecisionEngineModuleProps> = ({
  userRole,
  userName,
  userEmail,
  activeTenant,
  onNavigateModule,
  onOpenIncident,
  initialTab = 'live_flow',
}) => {
  const [activeTab, setActiveTab] = useState<DecisionEngineTab>(initialTab);
  const [timeRange, setTimeRange] = useState<DecisionTimeRange>('30d');
  const defaultDates = useMemo(() => getDefaultCustomDates(), []);
  const [customStart, setCustomStart] = useState<string>(defaultDates.start);
  const [customEnd, setCustomEnd] = useState<string>(defaultDates.end);

  // Scorecard dimensional filters
  const [sopFilter, setSopFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<LiveFlowInputSource | 'all'>('all');
  const [teamFilter, setTeamFilter] = useState<string>('all');

  // Hydration, Live Sync & Error State
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [revision, setRevision] = useState<number>(0);

  const syncLiveAlerts = useCallback(async () => {
    setSyncError(null);
    setIsLoading(true);
    try {
      const resp = await fetch(`/api/webhooks/alerts?tenantId=${encodeURIComponent(activeTenant.id)}`);
      if (!resp.ok) {
        throw new Error(`Webhook feed sync returned HTTP ${resp.status}`);
      }
      await fetchServerLiveWebhookAlerts(activeTenant.id);
      setRevision((n) => n + 1);
    } catch (err: any) {
      setSyncError(
        err?.message || 'Unable to sync live webhook ingestion feed. Showing local workspace records.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [activeTenant.id]);

  useEffect(() => {
    void syncLiveAlerts();
  }, [syncLiveAlerts]);

  // Subscribe to Firestore-backed Decision Engine, Webhook Alerts, Audit Logs, and live store events
  useEffect(() => {
    const bump = () => setRevision((n) => n + 1);
    const unsubDecision = subscribeDecisionEngineData(activeTenant.id, bump);
    const unsubWebhooks = subscribeLiveWebhookAlerts(activeTenant.id, bump);
    void initializeAuditData(activeTenant.id).then(bump);

    const events = [
      DECISION_POLICIES_UPDATED_EVENT,
      DECISION_SIGNAL_ROUTED_EVENT,
      DECISION_SIMULATIONS_UPDATED_EVENT,
      SHARED_INCIDENTS_EVENT,
      REMEDIATIONS_UPDATED_EVENT,
      AI_GOVERNANCE_UPDATED_EVENT,
      AUDIT_LOGS_UPDATED_EVENT,
      'healix:live-webhook-alerts-updated',
    ];
    events.forEach((ev) => window.addEventListener(ev, bump));
    return () => {
      unsubDecision();
      unsubWebhooks();
      events.forEach((ev) => window.removeEventListener(ev, bump));
    };
  }, [activeTenant.id]);

  const unfilteredPipeline = useMemo(() => {
    return collectDecisionPipelineState({
      tenantId: activeTenant.id,
      range: timeRange,
      customStart,
      customEnd,
    });
  }, [activeTenant.id, timeRange, customStart, customEnd, revision]);

  const filteredPipeline = useMemo(() => {
    return collectDecisionPipelineState({
      tenantId: activeTenant.id,
      range: timeRange,
      customStart,
      customEnd,
      filters: {
        sopId: sopFilter,
        sourceProvider: sourceFilter,
        teamOrOwner: teamFilter,
      },
    });
  }, [activeTenant.id, timeRange, customStart, customEnd, sopFilter, sourceFilter, teamFilter, revision]);

  const policies = useMemo(() => loadDecisionPolicies(activeTenant.id), [activeTenant.id, revision]);
  const changeLog = useMemo(() => loadPolicyChangeLog(activeTenant.id), [activeTenant.id, revision]);
  const simulationHistory = useMemo(
    () => loadSimulationHistory(activeTenant.id),
    [activeTenant.id, revision]
  );

  const decisionsLastHour = unfilteredPipeline.decisionsLastHour;
  const activeKillSwitchCount = unfilteredPipeline.activeKillSwitchCount;

  const tabs: {
    id: DecisionEngineTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'live_flow', label: 'Live Flow', icon: Activity },
    { id: 'policies', label: 'Policies', icon: ShieldCheck },
    { id: 'simulator', label: 'Simulator', icon: FlaskConical },
    { id: 'scorecard', label: 'Scorecard', icon: BarChart3 },
  ];

  return (
    <div id="decision-engine-module" className="space-y-5 min-w-0">
      {/* Page Breadcrumb */}
      <nav
        id="decision-engine-breadcrumb"
        aria-label="Decision Engine Breadcrumb"
        className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--hx-text-muted)]"
      >
        <button
          type="button"
          onClick={() => onNavigateModule('overview')}
          className="hover:text-[var(--hx-text-primary)] transition-colors cursor-pointer font-medium"
        >
          Healix
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-[var(--hx-text-dim)]" aria-hidden="true" />
        <button
          type="button"
          onClick={() => onNavigateModule('overview')}
          className="hover:text-[var(--hx-text-primary)] transition-colors cursor-pointer"
        >
          Core Operations
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-[var(--hx-text-dim)]" aria-hidden="true" />
        <span className="font-semibold text-[var(--hx-text-primary)]">Decision Engine</span>
      </nav>

      {/* Shared Page Header (across all 4 tabs) */}
      <section
        className="rounded-[22px] bg-[var(--hx-surface)] border border-[var(--hx-border)] p-5 sm:p-6 space-y-5"
        style={{ boxShadow: 'var(--hx-shadow-card)' }}
      >
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
          {/* Title & 1-line Subtitle */}
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--hx-accent-primary-soft)] border border-[var(--border-brand)] flex items-center justify-center shrink-0">
                <GitBranch className="w-4 h-4 text-[var(--hx-accent-primary)]" />
              </div>
              <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[var(--hx-text-primary)]">
                Decision Engine
              </h1>
            </div>
            <p className="text-sm text-[var(--hx-text-muted)]">
              From raw signal to governed action — in real time.
            </p>
          </div>

          {/* Right: Computed Live Status Pill + Global Time-Range Selector */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
            {/* Live Computed Status Indicator */}
            <div
              id="decision-engine-live-status"
              className={`h-10 px-3.5 rounded-full border text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap ${
                decisionsLastHour > 0
                  ? 'bg-[var(--status-success-bg)] border-[var(--status-success-border)] text-[var(--hx-success)]'
                  : 'bg-[var(--hx-surface-raised)] border-[var(--hx-border-strong)] text-[var(--hx-text-secondary)]'
              }`}
            >
              <span aria-hidden="true">●</span>
              <span className="font-mono tabular-nums">
                Active — {decisionsLastHour} decision{decisionsLastHour === 1 ? '' : 's'} routed in last hour
              </span>
              {activeKillSwitchCount > 0 && (
                <span className="text-[11px] font-mono text-[var(--hx-warning)]">
                  · {activeKillSwitchCount} kill-switch
                </span>
              )}
            </div>

            {/* Global Time-Range Selector */}
            <div
              role="group"
              aria-label="Decision Engine time range"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]"
            >
              {(['24h', '7d', '30d', 'custom'] as DecisionTimeRange[]).map((rangeKey) => {
                const active = timeRange === rangeKey;
                return (
                  <button
                    key={rangeKey}
                    id={`decision-range-${rangeKey}`}
                    type="button"
                    onClick={() => setTimeRange(rangeKey)}
                    className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)]'
                        : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
                    }`}
                  >
                    {rangeKey === 'custom' ? 'Custom' : rangeKey}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Custom Date Range Pickers */}
        {timeRange === 'custom' && (
          <div
            id="decision-custom-range-bar"
            className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs"
          >
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--hx-text-secondary)]">
              <Calendar className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
              <span>Custom Window:</span>
            </span>
            <label className="inline-flex items-center gap-2 text-[var(--hx-text-muted)]">
              <span>From</span>
              <input
                id="decision-custom-start"
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-8 px-2.5 rounded-lg bg-[var(--hx-surface)] border border-[var(--hx-border-strong)] text-xs font-mono text-[var(--hx-text-primary)] outline-none"
              />
            </label>
            <label className="inline-flex items-center gap-2 text-[var(--hx-text-muted)]">
              <span>To</span>
              <input
                id="decision-custom-end"
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-8 px-2.5 rounded-lg bg-[var(--hx-surface)] border border-[var(--hx-border-strong)] text-xs font-mono text-[var(--hx-text-primary)] outline-none"
              />
            </label>
          </div>
        )}

        {/* Primary Equal-Weight 4-Tab Bar */}
        <div
          id="decision-engine-tabs"
          role="tablist"
          aria-label="Decision Engine views"
          className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[var(--hx-border)]"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`decision-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`h-11 px-4 rounded-[12px] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                  isActive
                    ? 'bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)] border-[var(--border-brand)]'
                    : 'bg-[var(--hx-surface-inset)] text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border-[var(--hx-border)] hover:border-[var(--hx-border-strong)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Non-Blocking Backend Sync Error Banner with Retry */}
      {syncError && (
        <div
          id="decision-engine-sync-error"
          role="alert"
          className="rounded-[14px] bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--hx-critical)]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{syncError}</span>
          </div>
          <button
            type="button"
            id="btn-retry-decision-sync"
            onClick={() => void syncLiveAlerts()}
            className="h-8 px-3 rounded-lg bg-[var(--hx-surface)] border border-[var(--status-danger-border)] font-semibold text-[var(--hx-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Sync</span>
          </button>
        </div>
      )}

      {/* Loading Skeleton State */}
      {isLoading ? (
        <div id="decision-engine-loading" className="space-y-4">
          <div className="h-12 rounded-[16px] bg-[var(--hx-surface)] border border-[var(--hx-border)] animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="h-72 rounded-[18px] bg-[var(--hx-surface)] border border-[var(--hx-border)] animate-pulse" />
            <div className="h-72 rounded-[18px] bg-[var(--hx-surface)] border border-[var(--hx-border)] animate-pulse" />
            <div className="h-72 rounded-[18px] bg-[var(--hx-surface)] border border-[var(--hx-border)] animate-pulse" />
          </div>
        </div>
      ) : activeTab === 'live_flow' ? (
        <LiveFlowTab
          tenantId={activeTenant.id}
          signals={unfilteredPipeline.signals}
          inputCounts={unfilteredPipeline.inputCounts}
          outputCounts={unfilteredPipeline.outputCounts}
          activeKillSwitchCount={activeKillSwitchCount}
          policiesCount={policies.length}
          avgConfidencePercent={unfilteredPipeline.scorecard.avgConfidencePercent}
          onNavigateModule={onNavigateModule}
          onOpenIncident={onOpenIncident}
          onResetTimeRange={() => setTimeRange('30d')}
        />
      ) : activeTab === 'policies' ? (
        <PoliciesTab
          tenantId={activeTenant.id}
          userRole={userRole}
          userName={userName}
          userEmail={userEmail}
          policies={policies}
          changeLog={changeLog}
          simulationHistory={simulationHistory}
          onPoliciesChanged={() => setRevision((n) => n + 1)}
          onNavigateModule={onNavigateModule}
        />
      ) : activeTab === 'simulator' ? (
        <SimulatorTab
          tenantId={activeTenant.id}
          signals={unfilteredPipeline.signals}
          policies={policies}
          history={simulationHistory}
          onHistoryChanged={() => setRevision((n) => n + 1)}
        />
      ) : (
        <ScorecardTab
          scorecard={filteredPipeline.scorecard}
          policies={policies}
          allSignals={unfilteredPipeline.signals}
          sopFilter={sopFilter}
          sourceFilter={sourceFilter}
          teamFilter={teamFilter}
          onSopFilterChange={setSopFilter}
          onSourceFilterChange={setSourceFilter}
          onTeamFilterChange={setTeamFilter}
          onResetFilters={() => {
            setSopFilter('all');
            setSourceFilter('all');
            setTeamFilter('all');
          }}
        />
      )}
    </div>
  );
};
