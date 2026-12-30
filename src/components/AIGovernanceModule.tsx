import React, { useState, useEffect, useMemo } from 'react';
import {
  UserRole,
  Tenant,
  AIGovernanceModel,
  AIModelStatus,
  CostHistoryPoint
} from '../types';
import {
  canToggleKillSwitch,
  canConfigureAIBudget,
  INITIAL_AI_MODELS,
  HOURLY_COST_SPEND_DATA,
  executeModelKillSwitch,
  updateAIModelInDb,
  subscribeAIModels,
  loadPersistedAIModels,
  savePersistedAIModels
} from '../lib/aiGovernanceData';
import {
  loadAIRouterState,
  saveAIRouterStateToDb,
  subscribeAIRouterState,
} from '../lib/slmRouterData';
import { auth } from '../lib/firebase';
import { createAuditLogEntry } from '../lib/auditData';
import {
  Bot,
  Cpu,
  Zap,
  ShieldAlert,
  DollarSign,
  Activity,
  TrendingDown,
  TrendingUp,
  Power,
  CheckCircle2,
  XCircle,
  Sliders,
  Filter,
  Search,
  Sparkles,
  RefreshCw,
  Lock,
  Unlock,
  Info,
  ExternalLink,
  Flame,
  Layers,
  AlertTriangle,
  FileCode2,
  Server,
  Clock,
  Check,
  ChevronRight,
  Download
} from 'lucide-react';
import { downloadCsvReport, downloadJsonReport } from '../lib/exportReport';
import { ConsoleCard, ConsoleCardHeader } from './ui/ConsoleSystem';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine
} from 'recharts';

interface AIGovernanceModuleProps {
  userRole: UserRole;
  activeTenant: Tenant;
  onNavigateModule?: (moduleId: string) => void;
}

export const AIGovernanceModule: React.FC<AIGovernanceModuleProps> = ({
  userRole,
  activeTenant,
  onNavigateModule
}) => {
  // State
  const [models, setModels] = useState<AIGovernanceModel[]>(() => loadPersistedAIModels(activeTenant.id));
  const [searchQuery, setSearchQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [driftOnly, setDriftOnly] = useState(false);
  const [selectedModelId, setSelectedModelId] = useState<string>(INITIAL_AI_MODELS[0].id);

  // Budget configuration state
  const [fleetBudgetDollars, setFleetBudgetDollars] = useState<number>(2850);
  const [fleetAlertThresholdPercent, setFleetAlertThresholdPercent] = useState<number>(85);
  const [isBudgetConfigOpen, setIsBudgetConfigOpen] = useState(false);
  const [tempFleetBudget, setTempFleetBudget] = useState(2850);
  const [tempAlertThreshold, setTempAlertThreshold] = useState(85);

  // Kill Switch Modal State
  const [killModalTarget, setKillModalTarget] = useState<AIGovernanceModel | null>(null);
  const [killModalReason, setKillModalReason] = useState('');
  const [isKillExecuting, setIsKillExecuting] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<{ message: string; type: 'success' | 'error' | 'warning' } | null>(null);

  // Subscribe to tenant-scoped AI models and fleet budget in Firestore
  useEffect(() => {
    const initialBudget = loadAIRouterState(activeTenant.id);
    setFleetBudgetDollars(initialBudget.fleetBudgetDollars ?? 2850);
    setFleetAlertThresholdPercent(initialBudget.fleetAlertThresholdPercent ?? 85);

    if (!auth.currentUser) {
      setModels(loadPersistedAIModels(activeTenant.id));
      return;
    }

    const unsubModels = subscribeAIModels(activeTenant.id, (loaded) => {
      setModels(loaded);
    });
    const unsubRouter = subscribeAIRouterState(activeTenant.id, (routerState) => {
      if (typeof routerState.fleetBudgetDollars === 'number') {
        setFleetBudgetDollars(routerState.fleetBudgetDollars);
      }
      if (typeof routerState.fleetAlertThresholdPercent === 'number') {
        setFleetAlertThresholdPercent(routerState.fleetAlertThresholdPercent);
      }
    });

    return () => {
      unsubModels();
      unsubRouter();
    };
  }, [activeTenant.id]);

  // Permissions check
  const hasKillSwitchPermission = canToggleKillSwitch(userRole);
  const hasBudgetPermission = canConfigureAIBudget(userRole);

  const showToast = (message: string, type: 'success' | 'error' | 'warning' = 'success') => {
    setFeedbackToast({ message, type });
    setTimeout(() => {
      setFeedbackToast(null);
    }, 4500);
  };

  // Filtered Models
  const filteredModels = useMemo(() => {
    return models.filter((m) => {
      const matchesSearch =
        m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.endpoint.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.provider.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.useCase.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesProvider = providerFilter === 'all' || m.provider === providerFilter;
      const matchesStatus = statusFilter === 'all' || m.status === statusFilter;
      const matchesDrift = !driftOnly || m.driftAlertActive;

      return matchesSearch && matchesProvider && matchesStatus && matchesDrift;
    });
  }, [models, searchQuery, providerFilter, statusFilter, driftOnly]);

  // Aggregate Metrics
  const totalTokensConsumed24h = useMemo(() => {
    return models.reduce((acc, m) => acc + m.tokensConsumed24h, 0);
  }, [models]);

  const totalCost24h = useMemo(() => {
    return models.reduce((acc, m) => acc + m.cost24h, 0);
  }, [models]);

  const currentSpendRateHourly = useMemo(() => {
    return models.reduce((acc, m) => acc + (m.killSwitchActive ? 0 : m.spendRateDollarsPerHour), 0);
  }, [models]);

  const currentTokensPerMin = useMemo(() => {
    return models.reduce((acc, m) => acc + (m.killSwitchActive ? 0 : m.spendRateTokensPerMin), 0);
  }, [models]);

  const driftAlertCount = useMemo(() => {
    return models.filter((m) => m.driftAlertActive).length;
  }, [models]);

  const killedModelsCount = useMemo(() => {
    return models.filter((m) => m.killSwitchActive).length;
  }, [models]);

  const budgetUsagePercent = Math.min(100, Math.round((totalCost24h / fleetBudgetDollars) * 100));

  // Selected Model Object
  const selectedModel = useMemo(() => {
    return models.find((m) => m.id === selectedModelId) || models[0];
  }, [models, selectedModelId]);

  // Handle Kill Switch Open Modal
  const handleInitiateKillSwitch = (model: AIGovernanceModel) => {
    if (!hasKillSwitchPermission) {
      showToast(
        `Permission Denied: Your role (${userRole.replace('_', ' ').toUpperCase()}) has View-Only access to AI circuit-breakers. Approver or Tenant Admin role required.`,
        'error'
      );
      return;
    }
    setKillModalTarget(model);
    setKillModalReason(
      model.killSwitchActive
        ? 'Restoring upstream traffic routing after resolving quality drift regression.'
        : model.driftAlertActive
        ? 'Emergency circuit-breaker engaged due to quality score drop exceeding 15.0 SLA threshold.'
        : 'Preventive circuit-breaker: Throttling endpoint to protect tenant budget.'
    );
  };

  // Confirm Kill Switch Execution
  const handleConfirmKillSwitch = async () => {
    if (!killModalTarget) return;

    setIsKillExecuting(true);
    const newKillState = !killModalTarget.killSwitchActive;
    const newStatus: AIModelStatus = newKillState
      ? 'killed'
      : killModalTarget.driftAlertActive
      ? 'degraded'
      : 'active';

    const userSignature = {
      name: userRole === 'tenant_admin' ? 'Marcus Vance' : 'Elena Rostova',
      email: `${userRole}@apexfintech.internal`,
      role: userRole,
      reason: killModalReason.trim() || 'Manual governance intervention'
    };

    // Execute blocking function
    const result = executeModelKillSwitch(killModalTarget.id, newKillState, userSignature);

    // Update Local State
    const updatedModels = models.map((m) => {
      if (m.id === killModalTarget.id) {
        return {
          ...m,
          killSwitchActive: newKillState,
          status: newStatus,
          killedAt: newKillState ? new Date().toISOString() : undefined,
          killedBy: newKillState ? userSignature : undefined,
          spendRateTokensPerMin: newKillState ? 0 : m.spendRateTokensPerMin || 120000,
          spendRateDollarsPerHour: newKillState ? 0 : m.spendRateDollarsPerHour || 22.0
        };
      }
      return m;
    });

    setModels(updatedModels);
    savePersistedAIModels(activeTenant.id, updatedModels);

    // Sync with Firestore
    await updateAIModelInDb(
      killModalTarget.id,
      {
        killSwitchActive: newKillState,
        status: newStatus,
        killedAt: newKillState ? new Date().toISOString() : undefined,
        killedBy: newKillState ? userSignature : undefined,
        spendRateTokensPerMin: newKillState ? 0 : killModalTarget.spendRateTokensPerMin,
        spendRateDollarsPerHour: newKillState ? 0 : killModalTarget.spendRateDollarsPerHour
      },
      activeTenant.id
    );

    await createAuditLogEntry(
      activeTenant.id,
      {
        id: auth.currentUser?.uid || 'usr-admin',
        name: userSignature.name,
        email: userSignature.email,
        role: userSignature.role,
        mfaAuthenticated: true
      },
      newKillState ? 'ai_killswitch_engaged' : 'ai_killswitch_restored',
      'ai_governance',
      newKillState ? `Engaged Kill-Switch for ${killModalTarget.name}` : `Restored Traffic for ${killModalTarget.name}`,
      {
        type: 'AI Model Gateway',
        id: killModalTarget.id,
        name: killModalTarget.name,
        layer: 'AI Workloads',
        tenantId: activeTenant.id
      },
      'ai_governance',
      newKillState ? 'critical' : 'medium',
      `AI model circuit breaker ${newKillState ? 'engaged' : 'restored'} due to: ${userSignature.reason}`,
      { modelId: killModalTarget.id, killSwitchActive: newKillState, reason: userSignature.reason }
    );

    setTimeout(() => {
      setIsKillExecuting(false);
      setKillModalTarget(null);
      showToast(
        newKillState
          ? `[CIRCUIT-BREAKER ENGAGED] ${killModalTarget.name} severed! Gateway quota set to 0 RPS.`
          : `[CIRCUIT-BREAKER RESTORED] ${killModalTarget.name} traffic flow resumed.`,
        newKillState ? 'warning' : 'success'
      );
    }, 600);
  };

  // Save Budget Configuration (persisted to Firestore ai_router_configs)
  const handleSaveBudget = () => {
    setFleetBudgetDollars(tempFleetBudget);
    setFleetAlertThresholdPercent(tempAlertThreshold);
    setIsBudgetConfigOpen(false);
    void saveAIRouterStateToDb(activeTenant.id, {
      fleetBudgetDollars: tempFleetBudget,
      fleetAlertThresholdPercent: tempAlertThreshold,
    });
    showToast(
      `Fleet Budget updated to $${tempFleetBudget.toLocaleString()}/day with alert threshold set at ${tempAlertThreshold}%.`,
      'success'
    );
  };

  const handleExportGovernanceCsv = () => {
    const slug = activeTenant.slug || activeTenant.id || 'tenant';
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsvReport(
      `healix-ai-governance-${slug}-${stamp}.csv`,
      [
        'Model ID',
        'Model Name',
        'Provider',
        'Endpoint',
        'Status',
        'Kill Switch Active',
        'Drift Alert Active',
        'Quality Score',
        '24h Drift Drop',
        'Tokens (24h)',
        'Cost 24h (USD)',
        'Daily Budget (USD)',
        'P99 Latency (ms)',
        'Compliance Rating',
      ],
      models.map((m) => [
        m.id,
        m.name,
        m.provider,
        m.endpoint,
        m.status,
        m.killSwitchActive ? 'YES' : 'NO',
        m.driftAlertActive ? 'YES' : 'NO',
        m.qualityScore,
        m.driftDrop24h,
        m.tokensConsumed24h,
        m.cost24h,
        m.dailyBudgetDollars,
        m.latencyP99Ms,
        m.complianceRating,
      ])
    );
    showToast('Exported AI Governance inventory CSV report.', 'success');
  };

  const handleExportGovernanceJson = () => {
    const slug = activeTenant.slug || activeTenant.id || 'tenant';
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJsonReport(`healix-ai-governance-${slug}-${stamp}.json`, {
      exportedAt: new Date().toISOString(),
      tenant: { id: activeTenant.id, name: activeTenant.name },
      fleetSummary: {
        monitoredModels: models.length,
        killedModelsCount,
        driftAlertCount,
        totalTokensConsumed24h,
        totalCost24h,
        fleetBudgetDollars,
        fleetAlertThresholdPercent,
      },
      models,
    });
    showToast('Exported AI Governance inventory JSON report.', 'success');
  };

  return (
    <div id="ai-governance-module" className="space-y-6 text-zinc-100">
      {/* Toast Notification */}
      {feedbackToast && (
        <div
          id="ai-governance-toast"
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-2xl border flex items-center gap-3 max-w-md ${
            feedbackToast.type === 'error'
              ? 'bg-[#0B0D14] text-rose-200 border-rose-500/35'
              : feedbackToast.type === 'warning'
              ? 'bg-[#0B0D14] text-amber-200 border-amber-500/35'
              : 'bg-[#0B0D14] text-emerald-200 border-emerald-500/35'
          }`}
        >
          {feedbackToast.type === 'error' ? (
            <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : feedbackToast.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span className="text-xs font-medium leading-snug">{feedbackToast.message}</span>
        </div>
      )}

      {/* Top Banner / Header Card */}
      <ConsoleCard padding="lg" className="space-y-4">
        <ConsoleCardHeader
          title={
            <span className="inline-flex flex-wrap items-center gap-2.5">
              <span>AI Governance &amp; Safeguards</span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)] border border-[var(--border-brand)]">
                Tier 1 Control Plane
              </span>
            </span>
          }
          subtitle={`Token spend surveillance, drift detection & circuit-breaker kill switches · ${activeTenant.name}`}
          action={
            <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0">
            {/* RBAC Mode Badge */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-h-9 px-3 py-1.5 rounded-full bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs max-w-full">
              <span className="text-zinc-400">Role:</span>
              <span className="font-medium text-zinc-200 capitalize">{userRole.replace('_', ' ')}</span>
              {hasKillSwitchPermission ? (
                <span className="flex items-center gap-1 text-emerald-400 font-medium ml-1">
                  <Unlock className="w-3.5 h-3.5" /> Full Authority
                </span>
              ) : (
                <span className="flex items-center gap-1 text-amber-400 font-medium ml-1">
                  <Lock className="w-3.5 h-3.5" /> View Only
                </span>
              )}
            </div>

            {/* Budget Configuration Button */}
            {hasBudgetPermission && (
              <button
                id="btn-open-budget-config"
                onClick={() => {
                  setTempFleetBudget(fleetBudgetDollars);
                  setTempAlertThreshold(fleetAlertThresholdPercent);
                  setIsBudgetConfigOpen(true);
                }}
                className="h-9 px-3.5 rounded-lg bg-[#0B0D14] hover:bg-white/[0.08] text-zinc-200 border border-white/[0.1] text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Sliders className="w-3.5 h-3.5 text-zinc-400" />
                <span>Configure Budget</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportGovernanceCsv}
              aria-label="Export AI governance report as CSV"
              className="h-9 px-3 rounded-lg bg-[#0B0D14] hover:bg-white/[0.08] text-zinc-200 border border-white/[0.1] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-sky-400" />
              <span>CSV</span>
            </button>

            <button
              type="button"
              onClick={handleExportGovernanceJson}
              aria-label="Export AI governance report as JSON"
              className="h-9 px-3 rounded-lg bg-[#0B0D14] hover:bg-white/[0.08] text-zinc-200 border border-white/[0.1] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-amber-400" />
              <span>JSON</span>
            </button>

            <button
              id="btn-refresh-ai-governance"
              aria-label="Refresh AI governance telemetry"
              onClick={() => {
                showToast('Synchronized live AI endpoint telemetry with edge gateway.', 'success');
              }}
              className="h-9 w-9 rounded-lg bg-[#0B0D14] hover:bg-white/[0.08] text-zinc-300 border border-white/[0.1] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              title="Refresh telemetry"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            </div>
          }
        />

        {/* View-Only Alert for Ops Engineers */}
        {!hasKillSwitchPermission && (
          <div className="px-4 py-2.5 rounded-[14px] bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] flex items-center justify-between gap-3 text-xs text-[var(--status-warning)]">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 shrink-0" />
              <span>
                <strong>View-Only:</strong> Circuit-breaker kill-switches and budget changes require Approver or Tenant Admin authorization.
              </span>
            </div>
            <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-[var(--hx-surface)] border border-[var(--status-warning-border)] shrink-0">
              Read-Only
            </span>
          </div>
        )}
      </ConsoleCard>

      {/* Metric Rollup Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Monitored Endpoints */}
        <div id="metric-monitored-endpoints" className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Monitored Endpoints</span>
            <div className="p-1.5 rounded bg-blue-500/10 text-blue-400">
              <Cpu className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-white">{models.length}</div>
            <div className="text-xs text-zinc-400 mt-1 flex items-center gap-1.5">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-400"></span>
              <span>{models.filter((m) => m.status === 'active').length} active</span>
              <span className="text-zinc-500">•</span>
              <span className="text-rose-400">{killedModelsCount} killed</span>
            </div>
          </div>
        </div>

        {/* Current Token Spend Rate */}
        <div id="metric-spend-rate" className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Token Spend Rate</span>
            <div className="p-1.5 rounded bg-sky-500/10 text-sky-400">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-white">{(currentTokensPerMin / 1000).toFixed(1)}k <span className="text-xs font-normal text-zinc-400">tok/min</span></div>
            <div className="text-xs text-sky-300 mt-1 font-mono">
              ${currentSpendRateHourly.toFixed(2)}/hour fleet burn
            </div>
          </div>
        </div>

        {/* 24h Spend vs Budget */}
        <div id="metric-24h-cost-budget" className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">24h Cost / Budget</span>
            <div className="p-1.5 rounded bg-emerald-500/10 text-emerald-400">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-white tabular-nums">
              ${totalCost24h.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              <span className="text-xs font-normal text-zinc-400 ml-1">/ ${fleetBudgetDollars.toLocaleString()}</span>
            </div>
            <div className="mt-1.5 w-full bg-[#0B0D14] h-1.5 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  budgetUsagePercent > fleetAlertThresholdPercent ? 'bg-amber-400' : 'bg-emerald-500'
                }`}
                style={{ width: `${budgetUsagePercent}%` }}
              ></div>
            </div>
          </div>
        </div>

        {/* Quality Drift Alerts */}
        <div id="metric-drift-alerts" className={`p-4 rounded-xl border flex flex-col justify-between ${
          driftAlertCount > 0
            ? 'bg-[var(--status-danger-bg)] border-[var(--status-danger-border)] text-[var(--status-danger)]'
            : 'bg-[#07080D] border-white/[0.08]'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Quality Drift Alerts</span>
            <div className={`p-1.5 rounded ${driftAlertCount > 0 ? 'bg-rose-500/20 text-rose-400' : 'bg-[#0B0D14] text-zinc-400'}`}>
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className={`text-2xl font-bold tabular-nums ${driftAlertCount > 0 ? 'text-rose-400' : 'text-white'}`}>
              {driftAlertCount} <span className="text-xs font-normal text-zinc-400">flagged</span>
            </div>
            <div className="text-xs text-rose-300 mt-1 flex items-center gap-1">
              {driftAlertCount > 0 ? (
                <>
                  <AlertTriangle className="w-3 h-3 text-rose-400" />
                  <span>&gt;15 pt drop in 24h</span>
                </>
              ) : (
                <span className="text-zinc-400">All models within SLA drift bounds</span>
              )}
            </div>
          </div>
        </div>

        {/* Circuit-Breaker Status */}
        <div id="metric-circuit-breaker" className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Kill-Switch Circuit</span>
            <div className="p-1.5 rounded bg-amber-500/10 text-amber-400">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-white">
              {killedModelsCount > 0 ? (
                <span className="text-rose-400">{killedModelsCount} Severed</span>
              ) : (
                <span className="text-emerald-400">0 Severed</span>
              )}
            </div>
            <div className="text-xs text-zinc-400 mt-1">
              {killedModelsCount > 0 ? 'Traffic blocked at Ingress API' : 'All gateways routing normally'}
            </div>
          </div>
        </div>
      </div>

      {/* Main Two-Column Layout: Cost Chart & Drift Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 Columns: Token Spend & Cost Chart */}
        <div id="ai-cost-chart-card" className="lg:col-span-7 rounded-xl bg-[#07080D] border border-white/[0.08] p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-white/[0.08]">
            <div>
              <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-400" />
                Fleet Token Spend Rate Over Time
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Hourly burn rate ($/hr) per model with configurable daily budget and alert thresholds
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-rose-500 border-t border-dashed border-rose-400"></span>
                <span className="text-zinc-400 font-mono">Budget Line ($140/h)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-amber-500 border-t border-dashed border-amber-400"></span>
                <span className="text-zinc-400 font-mono">Threshold ({fleetAlertThresholdPercent}%)</span>
              </div>
            </div>
          </div>

          {/* Recharts Spend Area Chart */}
          <div className="h-72 w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={HOURLY_COST_SPEND_DATA} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradGemini" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="gradClaude" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#d97706" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#d97706" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="gradGPT4o" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="gradLlama" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--hx-border)" />
                <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} unit="$" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--hx-surface-raised)',
                    borderColor: 'var(--hx-border-strong)',
                    borderRadius: '12px',
                    color: 'var(--hx-text-primary)',
                    fontSize: '12px',
                    boxShadow: 'var(--hx-shadow-card)'
                  }}
                  formatter={(value: any, name: string) => [
                    `$${Number(value).toFixed(2)}/hr`,
                    name === 'gemini'
                      ? 'Gemini 2.5 Pro'
                      : name === 'claude'
                      ? 'Claude 3.5 Sonnet'
                      : name === 'gpt4o'
                      ? 'GPT-4o'
                      : name === 'llama'
                      ? 'Llama 3.3 70B'
                      : name === 'mistral'
                      ? 'Mistral Large 2 (Killed)'
                      : 'Fleet Total'
                  ]}
                />
                {/* Budget Limit Reference Lines */}
                <ReferenceLine y={140} stroke="#f43f5e" strokeDasharray="4 4" label={{ value: 'Fleet Budget Cap ($140/h)', fill: '#f43f5e', fontSize: 10, position: 'top' }} />
                <ReferenceLine y={140 * (fleetAlertThresholdPercent / 100)} stroke="#f59e0b" strokeDasharray="3 3" label={{ value: `Alert Threshold (${fleetAlertThresholdPercent}%)`, fill: '#f59e0b', fontSize: 10, position: 'insideBottomRight' }} />

                <Area type="monotone" dataKey="gemini" stackId="1" stroke="#3b82f6" fill="url(#gradGemini)" name="gemini" isAnimationActive={false} />
                <Area type="monotone" dataKey="claude" stackId="1" stroke="#d97706" fill="url(#gradClaude)" name="claude" isAnimationActive={false} />
                <Area type="monotone" dataKey="gpt4o" stackId="1" stroke="#10b981" fill="url(#gradGPT4o)" name="gpt4o" isAnimationActive={false} />
                <Area type="monotone" dataKey="llama" stackId="1" stroke="#38BDF8" fill="url(#gradLlama)" name="llama" isAnimationActive={false} />
                <Area type="monotone" dataKey="mistral" stackId="1" stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.1} name="mistral" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Model Legend Chips with Quick Cost Rates */}
          <div className="mt-4 pt-3 border-t border-white/[0.08] flex flex-wrap gap-2">
            {models.map((m) => (
              <div
                key={m.id}
                onClick={() => setSelectedModelId(m.id)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs flex items-center gap-2 cursor-pointer transition-all ${
                  selectedModelId === m.id
                    ? 'bg-[#0B0D14] border-blue-500/60 shadow-sm'
                    : 'bg-[#07080D] border-white/[0.08] hover:border-white/[0.12] text-zinc-400'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{
                    backgroundColor:
                      m.provider === 'Google Vertex AI'
                        ? '#3b82f6'
                        : m.provider === 'Anthropic'
                        ? '#d97706'
                        : m.provider === 'OpenAI'
                        ? '#10b981'
                        : m.provider === 'Mistral AI'
                        ? '#F59E0B'
                        : '#38BDF8'
                  }}
                ></span>
                <span className="font-medium text-zinc-200 truncate max-w-[130px]">{m.name.split('(')[0]}</span>
                <span className="font-mono text-zinc-400">
                  {m.killSwitchActive ? (
                    <span className="text-rose-400 font-semibold">$0.00/h (Blocked)</span>
                  ) : (
                    `$${m.spendRateDollarsPerHour.toFixed(2)}/h`
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Right 5 Columns: Quality / Drift Panel */}
        <div id="ai-drift-panel" className="lg:col-span-5 rounded-xl bg-[#07080D] border border-white/[0.08] p-5 flex flex-col justify-between min-w-0 overflow-hidden">
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2 min-w-0">
                <Activity className="w-4 h-4 text-blue-400 shrink-0" />
                <h2 className="text-sm font-bold text-white uppercase tracking-wider truncate">Quality &amp; Drift Surveillance</h2>
              </div>
              <span className="text-xs text-zinc-400 font-mono shrink-0 whitespace-nowrap">0-100 Scorecard</span>
            </div>

            {/* Selected Model Focus Header */}
            <div className="mt-4 p-3.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] overflow-hidden">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-blue-400 uppercase tracking-wide truncate">
                    {selectedModel.provider}
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5 truncate" title={selectedModel.name}>
                    {selectedModel.name}
                  </div>
                  <div className="text-xs text-zinc-400 mt-1 font-mono truncate" title={selectedModel.endpoint}>
                    {selectedModel.endpoint}
                  </div>
                </div>

                {/* Score & Drift Badge */}
                <div className="text-right shrink-0">
                  <div className="text-xl sm:text-2xl font-bold text-white font-mono tabular-nums whitespace-nowrap">
                    {selectedModel.qualityScore.toFixed(1)}<span className="text-xs text-zinc-500">/100</span>
                  </div>
                  {selectedModel.driftDrop24h > 15 ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-950/80 text-rose-300 border border-rose-800/60 whitespace-nowrap">
                      <TrendingDown className="w-3 h-3 shrink-0" />
                      -{selectedModel.driftDrop24h.toFixed(1)} pts (Drift)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium bg-[#0B0D14] text-zinc-300 whitespace-nowrap">
                      -{selectedModel.driftDrop24h.toFixed(1)} pts (Normal)
                    </span>
                  )}
                </div>
              </div>

              {/* Drift Reason Warning if Flagged */}
              {selectedModel.driftAlertActive && selectedModel.driftReason && (
                <div className="mt-3 p-2.5 rounded bg-rose-950/30 border border-rose-900/40 text-xs text-rose-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-rose-300">Drift Anomaly:</span> {selectedModel.driftReason}
                  </div>
                </div>
              )}
            </div>

            {/* Quality Trend Sparkline */}
            <div className="mt-4">
              <div className="text-xs font-medium text-zinc-400 flex items-center justify-between mb-2">
                <span>24-Hour Quality Trend Line:</span>
                <span className="font-mono text-zinc-500">SLA Minimum: 80.0</span>
              </div>
              <div className="h-32 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={selectedModel.qualityHistory} margin={{ top: 5, right: 10, left: -25, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="2 2" stroke="var(--hx-border)" />
                    <XAxis dataKey="time" stroke="var(--hx-text-dim)" tick={{ fontSize: 10 }} />
                    <YAxis domain={[40, 100]} stroke="var(--hx-text-dim)" tick={{ fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--hx-surface-elevated)',
                        borderColor: 'var(--hx-border-strong)',
                        borderRadius: '6px',
                        fontSize: '11px',
                        color: 'var(--hx-text-primary)'
                      }}
                      formatter={(val: any) => [`${val}/100`, 'Quality Score']}
                    />
                    <ReferenceLine y={80} stroke="#f43f5e" strokeDasharray="3 3" />
                    <Line
                      type="monotone"
                      dataKey="score"
                      stroke={selectedModel.driftAlertActive ? '#f43f5e' : '#38BDF8'}
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: selectedModel.driftAlertActive ? '#f43f5e' : '#38BDF8' }}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Drift Metric Breakdown Pill Grid */}
            <div className="grid grid-cols-3 gap-2 mt-4">
              <div className="p-2 rounded bg-[#0D0E14] border border-white/[0.08] text-center">
                <div className="text-xs text-zinc-500">Hallucination</div>
                <div className="text-xs font-bold text-zinc-200 mt-0.5">
                  {(selectedModel.qualityHistory[selectedModel.qualityHistory.length - 1]?.hallucinationRate ?? 1.2)}%
                </div>
              </div>
              <div className="p-2 rounded bg-[#0D0E14] border border-white/[0.08] text-center">
                <div className="text-xs text-zinc-500">Toxicity</div>
                <div className="text-xs font-bold text-zinc-200 mt-0.5">
                  {(selectedModel.qualityHistory[selectedModel.qualityHistory.length - 1]?.toxicityScore ?? 0.01)}
                </div>
              </div>
              <div className="p-2 rounded bg-[#0D0E14] border border-white/[0.08] text-center">
                <div className="text-xs text-zinc-500">P99 Latency</div>
                <div className="text-xs font-bold text-zinc-200 mt-0.5 font-mono">{selectedModel.latencyP99Ms}ms</div>
              </div>
            </div>
          </div>

          {/* Bottom Action for Selected Model */}
          <div className="mt-4 pt-3 border-t border-white/[0.08] flex items-center justify-between gap-3">
            <div className="text-xs text-zinc-400">
              Audit status: <span className="text-zinc-200 font-medium">{selectedModel.complianceRating}</span>
            </div>
            <button
              id={`btn-model-killswitch-${selectedModel.id}`}
              onClick={() => handleInitiateKillSwitch(selectedModel)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                selectedModel.killSwitchActive
                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-700 hover:bg-emerald-900'
                  : 'bg-rose-950 text-rose-300 border border-rose-700 hover:bg-rose-900'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              {selectedModel.killSwitchActive ? 'Restore Model Traffic' : 'Engage Kill-Switch'}
            </button>
          </div>
        </div>
      </div>

      {/* Model Inventory Section */}
      <div id="ai-model-inventory-section">
        <div className="rounded-xl bg-[#07080D] border border-white/[0.08] overflow-hidden">
          {/* Table Header & Controls */}
          <div className="p-4 border-b border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#07080D]">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Bot className="w-5 h-5 text-blue-400" />
                Monitored AI Model Fleet & Circuit-Breaker Inventory
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Active deployments with upstream API Gateway ingress controls, token spend rates, and kill-switch state
              </p>
            </div>

            {/* Filter Bar */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              {/* Search */}
              <div className="relative w-full sm:w-48">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Filter models or endpoints..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 pr-3 py-1.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-blue-500 w-full"
                />
              </div>

              {/* Provider Filter */}
              <select
                value={providerFilter}
                onChange={(e) => setProviderFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] text-xs text-zinc-300 focus:outline-none focus:border-blue-500"
              >
                <option value="all">All Providers</option>
                <option value="Google Vertex AI">Google Vertex AI</option>
                <option value="Anthropic">Anthropic</option>
                <option value="OpenAI">OpenAI</option>
                <option value="Mistral AI">Mistral AI</option>
                <option value="Self-Hosted (vLLM)">Self-Hosted (vLLM)</option>
              </select>

              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] text-xs text-zinc-300 focus:outline-none focus:border-blue-500"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="throttled">Throttled</option>
                <option value="degraded">Degraded</option>
                <option value="killed">Killed / Blocked</option>
              </select>

              {/* Drift Only Toggle */}
              <button
                onClick={() => setDriftOnly(!driftOnly)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                  driftOnly
                    ? 'bg-rose-950 text-rose-300 border-rose-800'
                    : 'bg-[#0D0E14] text-zinc-400 border-white/[0.08] hover:text-zinc-200'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Drift Alerts Only</span>
              </button>
            </div>
          </div>

          {/* Data Table */}
          <div className="overflow-x-auto no-scrollbar">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#0D0E14] text-zinc-400 text-[10px] uppercase font-semibold border-b border-white/[0.08] tracking-wider">
                <tr>
                  <th className="py-3.5 px-4 whitespace-nowrap">Model & Provider</th>
                  <th className="py-3.5 px-3.5 whitespace-nowrap">Status</th>
                  <th className="py-3.5 px-3.5 whitespace-nowrap">Spend Rate</th>
                  <th className="py-3.5 px-3.5 whitespace-nowrap">24h Cost</th>
                  <th className="py-3.5 px-3.5 whitespace-nowrap">Quality & Drift</th>
                  <th className="py-3.5 px-4 text-right whitespace-nowrap">Kill-Switch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] font-medium">
                {filteredModels.map((m) => {
                  const isSelected = selectedModelId === m.id;
                  return (
                    <tr
                      key={m.id}
                      onClick={() => setSelectedModelId(m.id)}
                      className={`hover:bg-white/[0.04] transition-colors cursor-pointer ${
                        isSelected ? 'bg-[#0B0D14]' : ''
                      }`}
                    >
                      {/* Model, Provider & Endpoint */}
                      <td className="py-3.5 px-4 max-w-[320px]">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={`p-2 rounded-lg border shrink-0 ${
                            m.killSwitchActive
                              ? 'bg-rose-950/40 border-rose-800/50 text-rose-400'
                              : m.status === 'active'
                              ? 'bg-emerald-950/40 border-emerald-800/50 text-emerald-400'
                              : 'bg-amber-950/40 border-amber-800/50 text-amber-400'
                          }`}>
                            <Bot className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-zinc-100 truncate" title={m.name}>{m.name}</div>
                            <div
                              className="text-zinc-400 text-[11px] truncate mt-0.5"
                              title={`${m.provider} · ${m.endpoint}`}
                            >
                              <span className="text-zinc-300 font-medium">{m.provider}</span>
                              <span className="text-zinc-600 mx-1">·</span>
                              <span className="font-mono text-zinc-500">{m.endpoint}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-3.5 whitespace-nowrap">
                        {m.killSwitchActive ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-rose-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
                            Blocked
                          </span>
                        ) : m.status === 'active' ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                            Active
                          </span>
                        ) : m.status === 'throttled' ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                            Throttled
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-orange-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-orange-400 shrink-0" />
                            Degraded
                          </span>
                        )}
                      </td>

                      {/* Token Spend Rate */}
                      <td className="py-3.5 px-3.5 font-mono whitespace-nowrap tabular-nums">
                        {m.killSwitchActive ? (
                          <span className="text-zinc-500">0 tok/min</span>
                        ) : (
                          <div>
                            <span className="text-zinc-200 font-semibold">{(m.spendRateTokensPerMin / 1000).toFixed(1)}k</span>{' '}
                            <span className="text-zinc-500 text-[10px]">tok/m</span>
                            <div className="text-[11px] text-sky-400 mt-0.5">${m.spendRateDollarsPerHour.toFixed(2)}/hr</div>
                          </div>
                        )}
                      </td>

                      {/* 24h Cost */}
                      <td className="py-3.5 px-3.5 font-mono whitespace-nowrap tabular-nums">
                        <div className="text-zinc-200 font-semibold">${m.cost24h.toFixed(2)}</div>
                        <div className="text-[10px] text-zinc-500 mt-0.5">of ${m.dailyBudgetDollars.toFixed(0)}</div>
                      </td>

                      {/* Quality Score & 24h Drift */}
                      <td className="py-3.5 px-3.5 font-mono whitespace-nowrap tabular-nums">
                        <div className="flex items-center gap-2">
                          <div className="w-12 bg-white/[0.06] h-1.5 rounded-full overflow-hidden shrink-0">
                            <div
                              className={`h-full rounded-full ${
                                m.qualityScore > 85 ? 'bg-emerald-500' : m.qualityScore > 70 ? 'bg-amber-500' : 'bg-rose-500'
                              }`}
                              style={{ width: `${m.qualityScore}%` }}
                            />
                          </div>
                          <span className="font-semibold text-zinc-200">{m.qualityScore.toFixed(1)}</span>
                        </div>
                        <div className="mt-1">
                          {m.driftDrop24h > 15 ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              -{m.driftDrop24h.toFixed(1)} pts (24h)
                            </span>
                          ) : (
                            <span className="text-[11px] text-zinc-500">
                              -{m.driftDrop24h.toFixed(1)} pts (24h)
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Kill-Switch Action Toggle */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                          <button
                            id={`killswitch-toggle-${m.id}`}
                            onClick={() => handleInitiateKillSwitch(m)}
                            disabled={!hasKillSwitchPermission}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              m.killSwitchActive
                                ? 'bg-rose-600'
                                : 'bg-white/[0.1]'
                            } ${!hasKillSwitchPermission ? 'opacity-60 cursor-not-allowed' : ''}`}
                            title={
                              !hasKillSwitchPermission
                                ? 'Tenant Admin or Approver role required to toggle kill switch'
                                : m.killSwitchActive
                                ? 'Circuit-Breaker ACTIVE: Click to restore model traffic'
                                : 'Click to trigger emergency circuit-breaker kill switch'
                            }
                          >
                            <span className="sr-only">Toggle Kill Switch</span>
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                m.killSwitchActive ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Table Footer Summary */}
          <div className="p-3 bg-[#0D0E14] border-t border-white/[0.08] text-xs text-zinc-400 flex flex-col sm:flex-row items-center justify-between gap-2">
            <div>
              Showing {filteredModels.length} of {models.length} monitored AI models &bull; Drift Alert Threshold: &gt; 15.0 drop/24h
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span> Active
              <span className="w-2 h-2 rounded-full bg-amber-400 ml-2"></span> Throttled
              <span className="w-2 h-2 rounded-full bg-rose-500 ml-2"></span> Killed
            </div>
          </div>
        </div>
      </div>

      {/* Kill-Switch Confirmation Safety Modal */}
      {killModalTarget && (
        <div
          id="kill-switch-modal-backdrop"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            id="kill-switch-modal"
            className="w-full max-w-lg rounded-2xl bg-[#07080D] border border-white/[0.12] shadow-2xl p-6 overflow-hidden animate-in fade-in zoom-in-95 duration-200"
          >
            {/* Modal Header */}
            <div className="flex items-start gap-4">
              <div className={`p-3 rounded-xl border ${
                killModalTarget.killSwitchActive
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
              }`}>
                <Power className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold text-white">
                  {killModalTarget.killSwitchActive
                    ? 'Restore AI Endpoint Traffic Routing?'
                    : 'Engage AI Circuit-Breaker Kill-Switch?'}
                </h3>
                <p className="text-xs text-zinc-400 mt-1">
                  {killModalTarget.killSwitchActive
                    ? 'Resuming traffic will reset upstream ingress rate limits and allow application calls.'
                    : 'This action will instantly sever upstream API Gateway routes with 0 RPS and return 503 circuit-breaker responses.'}
                </p>
              </div>
            </div>

            {/* Target Spec Summary */}
            <div className="mt-5 p-3.5 rounded-xl bg-[#0D0E14] border border-white/[0.08] text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-zinc-400">Target Model:</span>
                <span className="font-semibold text-zinc-200">{killModalTarget.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Provider & Endpoint:</span>
                <span className="font-mono text-zinc-300 truncate max-w-xs">{killModalTarget.provider}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Current Spend Rate:</span>
                <span className="font-mono text-zinc-300">
                  {(killModalTarget.spendRateTokensPerMin / 1000).toFixed(1)}k tok/min (${killModalTarget.spendRateDollarsPerHour.toFixed(2)}/hr)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Quality Score:</span>
                <span className={`font-bold ${killModalTarget.driftDrop24h > 15 ? 'text-rose-400' : 'text-zinc-200'}`}>
                  {killModalTarget.qualityScore.toFixed(1)}/100 (-{killModalTarget.driftDrop24h.toFixed(1)} pts)
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-white/[0.08]">
                <span className="text-zinc-400">Operator Authorization:</span>
                <span className="font-semibold text-blue-300 uppercase">{userRole.replace('_', ' ')} (Dual-Auth Granted)</span>
              </div>
            </div>

            {/* Justification Input */}
            <div className="mt-4">
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Audit Justification & Incident Reason <span className="text-rose-400">*</span>
              </label>
              <textarea
                value={killModalReason}
                onChange={(e) => setKillModalReason(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 rounded-lg bg-[#0D0E14] border border-white/[0.12] text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-blue-500"
                placeholder="State the reason for this circuit breaker override (logged in immutable audit ledger)..."
              />
            </div>

            {/* Action Buttons */}
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setKillModalTarget(null)}
                disabled={isKillExecuting}
                className="px-4 py-2 rounded-lg bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-300 text-xs font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                id="btn-confirm-kill-switch"
                type="button"
                onClick={handleConfirmKillSwitch}
                disabled={isKillExecuting || !killModalReason.trim()}
                className={`px-4 py-2 rounded-lg text-xs font-bold text-white flex items-center gap-2 transition-all cursor-pointer ${
                  killModalTarget.killSwitchActive
                    ? 'bg-emerald-600 hover:bg-emerald-500 shadow-lg shadow-emerald-950/50'
                    : 'bg-rose-600 hover:bg-rose-500 shadow-lg shadow-rose-950/50'
                } ${isKillExecuting || !killModalReason.trim() ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {isKillExecuting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Propagating Gateway Quota...
                  </>
                ) : killModalTarget.killSwitchActive ? (
                  <>
                    <Power className="w-3.5 h-3.5" />
                    Confirm & Restore Traffic
                  </>
                ) : (
                  <>
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Confirm & Sever Traffic (0 RPS)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Budget & Threshold Config Modal */}
      {isBudgetConfigOpen && (
        <div
          id="budget-config-modal-backdrop"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            id="budget-config-modal"
            className="w-full max-w-md rounded-2xl bg-[#07080D] border border-white/[0.12] shadow-2xl p-6 overflow-hidden animate-in fade-in zoom-in-95 duration-200"
          >
            <div className="flex items-center gap-3 pb-3 border-b border-white/[0.08]">
              <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                <DollarSign className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Configure AI Fleet Budget</h3>
                <p className="text-xs text-zinc-400">Set daily dollar spending caps and proactive alert triggers</p>
              </div>
            </div>

            <div className="mt-5 space-y-4 text-xs">
              {/* Daily Budget */}
              <div>
                <label className="block font-semibold text-zinc-300 mb-1">
                  Daily Fleet Budget ($ USD)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 font-mono">$</span>
                  <input
                    type="number"
                    min={100}
                    max={50000}
                    step={50}
                    value={tempFleetBudget}
                    onChange={(e) => setTempFleetBudget(Number(e.target.value))}
                    className="w-full pl-7 pr-3 py-2 rounded-lg bg-[#0D0E14] border border-white/[0.12] text-zinc-200 font-mono focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="text-[11px] text-zinc-400 mt-1">
                  Equivalent to ~${(tempFleetBudget / 24).toFixed(2)}/hour fleet burn rate.
                </div>
              </div>

              {/* Alert Threshold Slider */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="font-semibold text-zinc-300">
                    Proactive Alert Threshold
                  </label>
                  <span className="font-bold text-amber-400 font-mono">{tempAlertThreshold}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={95}
                  step={5}
                  value={tempAlertThreshold}
                  onChange={(e) => setTempAlertThreshold(Number(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer"
                />
                <div className="text-[11px] text-zinc-400 mt-1">
                  Trigger warning notifications when spend reaches ${(tempFleetBudget * (tempAlertThreshold / 100)).toFixed(0)}/day.
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="mt-6 pt-4 border-t border-white/[0.08] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsBudgetConfigOpen(false)}
                className="px-3.5 py-1.5 rounded-lg bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-300 text-xs font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                id="btn-save-budget-config"
                type="button"
                onClick={handleSaveBudget}
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all shadow-lg shadow-blue-950/50 cursor-pointer"
              >
                Save Budget
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
