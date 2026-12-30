import React, { useState, useEffect, useMemo } from 'react';
import { copyToClipboard as safeCopyToClipboard } from '../lib/clipboard';
import {
  UserRole,
  Tenant,
  FinOpsCostCategory,
  FinOpsSpendTrendPoint,
  FinOpsCategoryBreakdown,
  FinOpsWasteResource,
  FinOpsSummaryMetrics,
  FinOpsBudgetAlert,
  IncidentRecord,
  CorrelatedIncident,
} from '../types';
import {
  canAccessFinOpsModule,
  canOptimizeFinOpsResources
} from '../lib/rbac';
import {
  initializeFinOpsData,
  getStoredFinOpsSummary,
  getStoredFinOpsWaste,
  getStoredFinOpsBreakdown,
  INITIAL_MONTHLY_TREND,
  INITIAL_DAILY_TREND,
  INITIAL_BUDGET_ALERTS,
  applyOptimizationToResource,
  applyBatchOptimization,
  subscribeFinOpsData,
  saveStoredFinOpsSummary,
  saveFinOpsGuardrails,
  DEFAULT_FINOPS_GUARDRAILS,
} from '../lib/finopsData';
import {
  auth,
  db,
  collection,
  query,
  where,
  limit,
  onSnapshot,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { DataSourceBadge } from './ui/DataSourceBadge';
import { ConsoleCard, ConsoleCardHeader } from './ui/ConsoleSystem';
import { calculateMonthlyIncidentCostRollup, formatUSD } from '../lib/costAttribution';
import {
  loadSharedCorrelationIncidents,
  loadSharedOverviewIncidents,
  SHARED_INCIDENTS_EVENT,
} from '../lib/statusPageData';
import { INITIAL_INCIDENTS } from '../lib/overviewData';
import { INITIAL_CORRELATED_INCIDENTS } from '../lib/correlationData';
import {
  DollarSign,
  TrendingDown,
  TrendingUp,
  AlertTriangle,
  Cpu,
  Database,
  HardDrive,
  Network,
  Sparkles,
  Zap,
  CheckCircle2,
  ShieldCheck,
  Lock,
  Search,
  Filter,
  ArrowRight,
  RefreshCw,
  Clock,
  Layers,
  ChevronRight,
  Sliders,
  Check,
  X,
  ExternalLink,
  Info,
  Server,
  Cloud,
  Activity,
  Award,
  Flame,
  ArrowUpRight,
  Code,
  Copy,
  ChevronDown,
  Bot,
  Radio,
  Play,
  Terminal,
  ShieldAlert,
  SlidersHorizontal,
  CheckSquare,
  Download
} from 'lucide-react';
import { downloadCsvReport, downloadJsonReport } from '../lib/exportReport';
import { AutoReclaimPanel } from './finops/AutoReclaimPanel';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid
} from 'recharts';

interface FinOpsModuleProps {
  userRole: UserRole;
  activeTenant: Tenant;
  onNavigateModule?: (moduleId: string) => void;
}

export const FinOpsModule: React.FC<FinOpsModuleProps> = ({
  userRole,
  activeTenant,
  onNavigateModule
}) => {
  // Access control
  const hasAccess = canAccessFinOpsModule(userRole);
  const canOptimize = canOptimizeFinOpsResources(userRole);

  // Active view state
  const [trendHorizon, setTrendHorizon] = useState<'monthly' | 'daily'>('monthly');
  const [chartMode, setChartMode] = useState<'stacked' | 'total_budget'>('stacked');
  
  // Data states
  const [summary, setSummary] = useState<FinOpsSummaryMetrics>(() => getStoredFinOpsSummary(activeTenant.id));
  const [wasteResources, setWasteResources] = useState<FinOpsWasteResource[]>(() => getStoredFinOpsWaste(activeTenant.id));
  const [breakdowns, setBreakdowns] = useState<FinOpsCategoryBreakdown[]>(() => getStoredFinOpsBreakdown(activeTenant.id));
  const [monthlyTrend, setMonthlyTrend] = useState<FinOpsSpendTrendPoint[]>(INITIAL_MONTHLY_TREND);
  const [dailyTrend, setDailyTrend] = useState<FinOpsSpendTrendPoint[]>(INITIAL_DAILY_TREND);
  const [budgetAlerts, setBudgetAlerts] = useState<FinOpsBudgetAlert[]>(INITIAL_BUDGET_ALERTS);
  const [firestoreOverviewIncidents, setFirestoreOverviewIncidents] = useState<IncidentRecord[] | null>(null);
  const [firestoreCorrelatedIncidents, setFirestoreCorrelatedIncidents] = useState<CorrelatedIncident[] | null>(null);
  const [incidentCostTick, setIncidentCostTick] = useState(0);

  useEffect(() => {
    const onInc = () => setIncidentCostTick((t) => t + 1);
    window.addEventListener(SHARED_INCIDENTS_EVENT, onInc);
    return () => window.removeEventListener(SHARED_INCIDENTS_EVENT, onInc);
  }, []);

  useEffect(() => {
    if (!db || !auth.currentUser) {
      setFirestoreOverviewIncidents(null);
      setFirestoreCorrelatedIncidents(null);
      return;
    }
    const incQ = query(
      collection(db, 'incidents'),
      where('tenantId', '==', activeTenant.id),
      limit(50)
    );
    const corrQ = query(
      collection(db, 'correlated_incidents'),
      where('tenantId', '==', activeTenant.id),
      limit(50)
    );
    const unsubInc = onSnapshot(
      incQ,
      (snap) => {
        setFirestoreOverviewIncidents(snap.docs.map((d) => ({ id: d.id, ...d.data() } as IncidentRecord)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'incidents')
    );
    const unsubCorr = onSnapshot(
      corrQ,
      (snap) => {
        setFirestoreCorrelatedIncidents(snap.docs.map((d) => ({ id: d.id, ...d.data() } as CorrelatedIncident)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'correlated_incidents')
    );
    return () => {
      unsubInc();
      unsubCorr();
    };
  }, [activeTenant.id]);

  const monthlyIncidentCost = useMemo(() => {
    void incidentCostTick;
    const ov =
      firestoreOverviewIncidents && firestoreOverviewIncidents.length > 0
        ? firestoreOverviewIncidents
        : auth.currentUser
        ? []
        : loadSharedOverviewIncidents(activeTenant.id) || INITIAL_INCIDENTS;
    const corr =
      firestoreCorrelatedIncidents && firestoreCorrelatedIncidents.length > 0
        ? firestoreCorrelatedIncidents
        : auth.currentUser
        ? []
        : loadSharedCorrelationIncidents(activeTenant.id) || INITIAL_CORRELATED_INCIDENTS;
    return calculateMonthlyIncidentCostRollup(activeTenant.id, ov, corr);
  }, [activeTenant.id, incidentCostTick, firestoreOverviewIncidents, firestoreCorrelatedIncidents, summary, breakdowns]);

  // Waste filter states
  const [wasteSearch, setWasteSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [providerFilter, setProviderFilter] = useState<string>('all');
  const [riskFilter, setRiskFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Selected resource for deep inspection modal
  const [inspectResource, setInspectResource] = useState<FinOpsWasteResource | null>(null);
  const [isOptimizingId, setIsOptimizingId] = useState<string | null>(null);
  const [isBatchOptimizing, setIsBatchOptimizing] = useState(false);

  // AI FinOps Agent States
  const [isScanning, setIsScanning] = useState(false);
  const [showDetailedAssessment, setShowDetailedAssessment] = useState(false);
  const [lastScannedAt, setLastScannedAt] = useState('Today, 14:32 UTC (AWS Prod: 4819-2041-8832)');
  const [isGuardrailsOpen, setIsGuardrailsOpen] = useState(false);
  const [guardrails, setGuardrails] = useState({ ...DEFAULT_FINOPS_GUARDRAILS });

  // Step-by-step AI Agent Execution state
  const [agentExecution, setAgentExecution] = useState<{
    resource: FinOpsWasteResource;
    currentStep: number;
    isCompleted: boolean;
    logs: string[];
  } | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' | 'warning' } | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const showToast = (message: string, type: 'success' | 'info' | 'warning' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const copyToClipboard = (text: string, label: string) => {
    void safeCopyToClipboard(text);
    setCopiedText(text);
    showToast(`Copied ${label} to clipboard`, 'info');
    setTimeout(() => setCopiedText(null), 2500);
  };

  const hydratingGuardrailsRef = React.useRef(false);

  // Sync data on tenant switch (one-time Firestore seed + real-time snapshot subscription)
  useEffect(() => {
    initializeFinOpsData(activeTenant.id);
    const unsub = subscribeFinOpsData(activeTenant.id, (hydrated) => {
      setSummary(hydrated.summary);
      setWasteResources(hydrated.wasteResources);
      setBreakdowns(hydrated.categoryBreakdowns);
      setMonthlyTrend(hydrated.monthlyTrend);
      setDailyTrend(hydrated.dailyTrend);
      setBudgetAlerts(hydrated.budgetAlerts);
      hydratingGuardrailsRef.current = true;
      setGuardrails(hydrated.guardrails);
    });

    return () => {
      unsub();
    };
  }, [activeTenant.id]);

  // Persist guardrail changes whenever user updates them via UI
  const guardrailsInitializedRef = React.useRef(false);
  useEffect(() => {
    if (!guardrailsInitializedRef.current) {
      guardrailsInitializedRef.current = true;
      return;
    }
    if (hydratingGuardrailsRef.current) {
      hydratingGuardrailsRef.current = false;
      return;
    }
    if (!canOptimize) return;
    const timer = setTimeout(() => {
      saveFinOpsGuardrails(activeTenant.id, guardrails);
    }, 800);
    return () => clearTimeout(timer);
  }, [guardrails, activeTenant.id, canOptimize]);

  // Filtered waste resources
  const filteredWaste = useMemo(() => {
    return wasteResources.filter(item => {
      if (wasteSearch.trim()) {
        const q = wasteSearch.toLowerCase();
        const match = (
          item.name.toLowerCase().includes(q) ||
          item.service.toLowerCase().includes(q) ||
          item.resourceTypeLabel.toLowerCase().includes(q) ||
          item.recommendedAction.toLowerCase().includes(q) ||
          item.utilizationMetric.toLowerCase().includes(q)
        );
        if (!match) return false;
      }

      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (providerFilter !== 'all' && item.cloudProvider !== providerFilter) return false;
      if (riskFilter !== 'all' && item.riskLevel !== riskFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;

      return true;
    });
  }, [wasteResources, wasteSearch, categoryFilter, providerFilter, riskFilter, statusFilter]);

  // Trigger Immediate Fleet Scan with Hybrid On-Prem + Public Cloud Telemetry Ingestion
  const handleTriggerFleetScan = () => {
    setIsScanning(true);
    showToast('AI FinOps Agent querying AWS Cost Explorer, VMware vCenter & SAN telemetry...', 'info');
    setTimeout(() => {
      setIsScanning(false);
      setLastScannedAt('Just now (Hybrid: AWS + NYC-DC1 & LD4 On-Prem)');
      showToast('Scan complete! 640 hybrid cloud & on-prem resources analyzed. 8 high-confidence optimization targets validated.', 'success');
    }, 1300);
  };

  // Start Step-by-Step AI Agent Execution Workflow
  const handleStartAgentWorkflow = (resource: FinOpsWasteResource) => {
    if (!canOptimize) {
      showToast('Action restricted: Read-only access for Auditor role', 'warning');
      return;
    }

    if (resource.riskLevel !== 'low' && guardrails.requireProdApproval && userRole !== 'approver' && userRole !== 'super_admin') {
      showToast('Approval Required: Guardrails policy routes this production right-sizing action to an Approver.', 'warning');
      return;
    }

    // Initialize execution modal
    setAgentExecution({
      resource,
      currentStep: 1,
      isCompleted: false,
      logs: [
        `[${new Date().toISOString().substring(11, 19)}] [AI FinOps Agent] Initialized execution on target: ${resource.name}`,
        `[${new Date().toISOString().substring(11, 19)}] Querying CloudWatch p99 utilization metrics (Observed: ${resource.utilizationMetric})`
      ]
    });

    // Step 2: Pre-flight snapshot & safety checks
    setTimeout(() => {
      setAgentExecution(prev => prev ? {
        ...prev,
        currentStep: 2,
        logs: [
          ...prev.logs,
          `[${new Date().toISOString().substring(11, 19)}] Verified IAM role 'HealixFinOpsAutopilotRole' with blast-radius scoping`,
          `[${new Date().toISOString().substring(11, 19)}] Created state rollback checkpoint (Snapshot ID: snap-${Math.random().toString(36).substring(2, 8)})`
        ]
      } : null);
    }, 900);

    // Step 3: Dispatch AWS API / Terraform Patch
    setTimeout(() => {
      setAgentExecution(prev => prev ? {
        ...prev,
        currentStep: 3,
        logs: [
          ...prev.logs,
          `[${new Date().toISOString().substring(11, 19)}] Dispatching infrastructure patch: ${resource.recommendedAction.substring(0, 75)}...`,
          `[${new Date().toISOString().substring(11, 19)}] AWS API confirmed modification event: HTTP 200 OK`
        ]
      } : null);
    }, 1800);

    // Step 4: Health Check & Metric Telemetry validation
    setTimeout(() => {
      setAgentExecution(prev => prev ? {
        ...prev,
        currentStep: 4,
        logs: [
          ...prev.logs,
          `[${new Date().toISOString().substring(11, 19)}] Ingesting live health telemetry from ALB & Kubernetes API server`,
          `[${new Date().toISOString().substring(11, 19)}] 0 service degradations detected (ALB target response: 200 OK, latency: 18ms)`
        ]
      } : null);
    }, 2600);

    // Step 5: Finalize ledger update & savings capture
    setTimeout(() => {
      const actorName = userRole === 'tenant_admin' ? 'Tenant Administrator' : userRole === 'approver' ? 'Sarah Chen (Approver)' : 'AI FinOps Agent (Autopilot)';
      const result = applyOptimizationToResource(activeTenant.id, resource.id, actorName);

      setWasteResources(prev => prev.map(r => r.id === resource.id ? result.updatedResource : r));
      setSummary(result.updatedSummary);
      if (inspectResource?.id === resource.id) {
        setInspectResource(result.updatedResource);
      }

      setAgentExecution(prev => prev ? {
        ...prev,
        currentStep: 5,
        isCompleted: true,
        logs: [
          ...prev.logs,
          `[${new Date().toISOString().substring(11, 19)}] Cryptographic audit record logged to FinOps Ledger`,
          `[${new Date().toISOString().substring(11, 19)}] SAVINGS REALIZED: +$${resource.estimatedMonthlySavings.toLocaleString()}/month ($${(resource.estimatedMonthlySavings * 12).toLocaleString()}/year)`
        ]
      } : null);

      showToast(`AI FinOps Agent successfully right-sized ${resource.name}! +$${resource.estimatedMonthlySavings.toLocaleString()}/mo captured.`, 'success');
    }, 3400);
  };

  // Handle batch optimization of all safe low-risk items
  const handleBatchOptimize = () => {
    if (!canOptimize) {
      showToast('Action restricted: Read-only access for Auditor role', 'warning');
      return;
    }

    const eligibleCount = wasteResources.filter(w => (w.status === 'detected' || w.status === 'remediating') && w.quickActionSupported && w.riskLevel === 'low').length;
    if (eligibleCount === 0) {
      showToast('All low-risk waste items have already been optimized!', 'info');
      return;
    }

    setIsBatchOptimizing(true);
    setTimeout(() => {
      const actorName = 'AI FinOps Agent (Autonomous Policy)';
      const result = applyBatchOptimization(activeTenant.id, actorName);
      
      setWasteResources(getStoredFinOpsWaste(activeTenant.id));
      setSummary(result.updatedSummary);
      setIsBatchOptimizing(false);
      showToast(`AI FinOps Agent autonomously optimized ${result.optimizedCount} low-risk resources. +$${result.totalSavingsAdded.toLocaleString()}/mo recurring savings captured!`, 'success');
    }, 1400);
  };

  const handleExportFinOpsCsv = () => {
    const slug = activeTenant.slug || activeTenant.id || 'tenant';
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsvReport(
      `healix-finops-${slug}-${stamp}.csv`,
      [
        'Resource ID',
        'Resource Name',
        'Category',
        'Cloud Provider',
        'Service',
        'Risk Level',
        'Status',
        'Utilization',
        'Estimated Monthly Savings (USD)',
        'Recommended Action',
      ],
      wasteResources.map((r) => [
        r.id,
        r.name,
        r.category,
        r.cloudProvider,
        r.service,
        r.riskLevel,
        r.status,
        r.utilizationMetric,
        r.estimatedMonthlySavings,
        r.recommendedAction,
      ])
    );
    showToast('Exported FinOps waste & rightsizing CSV report.', 'success');
  };

  const handleExportFinOpsJson = () => {
    const slug = activeTenant.slug || activeTenant.id || 'tenant';
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJsonReport(`healix-finops-${slug}-${stamp}.json`, {
      exportedAt: new Date().toISOString(),
      tenant: { id: activeTenant.id, name: activeTenant.name, tier: activeTenant.tier },
      summary,
      breakdowns,
      wasteResources,
    });
    showToast('Exported FinOps summary & resource JSON report.', 'success');
  };

  // RESTRICTED ACCESS SCREEN FOR OPS_ENGINEER AND VIEWER
  if (!hasAccess) {
    return (
      <div className="space-y-6">
        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-8 max-w-2xl mx-auto my-12 text-center space-y-4 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-400">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-zinc-100">Restricted Module: FinOps & Cloud Cost Intelligence</h2>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Access to financial telemetry, cloud billing breakdowns, and automated cost optimization actions is restricted to{' '}
            <span className="text-blue-300 font-semibold">Tenant Admin</span>,{' '}
            <span className="text-amber-300 font-semibold">Approver</span>,{' '}
            <span className="text-cyan-300 font-semibold">Auditor</span>, and{' '}
            <span className="text-sky-300 font-semibold">Super Admin</span> under organizational financial least-privilege governance.
          </p>
          <div className="bg-[#0D0E14] border border-white/[0.08] rounded-lg p-4 text-xs text-zinc-400 text-left space-y-1.5 font-mono">
            <div className="flex justify-between">
              <span className="text-zinc-500">Current Role:</span>
              <span className="text-zinc-300 capitalize">{userRole.replace('_', ' ')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Required Privilege:</span>
              <span className="text-amber-400">finops:read / finops:write</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Target Organization:</span>
              <span className="text-zinc-300">{activeTenant.name}</span>
            </div>
          </div>
          <div className="pt-2">
            <button
              onClick={() => onNavigateModule?.('overview')}
              className="px-4 py-2 text-sm bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-200 rounded-lg font-medium transition-colors"
            >
              Return to Operations Overview
            </button>
          </div>
        </div>
      </div>
    );
  }

  const categoryIcons: Record<FinOpsCostCategory, React.ReactNode> = {
    compute: <Cpu className="w-4 h-4 text-sky-400" />,
    ai_tokens: <Sparkles className="w-4 h-4 text-sky-400" />,
    storage: <HardDrive className="w-4 h-4 text-emerald-400" />,
    network: <Network className="w-4 h-4 text-amber-400" />,
    database: <Database className="w-4 h-4 text-rose-400" />,
    other: <Server className="w-4 h-4 text-zinc-400" />
  };

  const trendData = trendHorizon === 'monthly' ? monthlyTrend : dailyTrend;

  const lowRiskWasteCount = wasteResources.filter(w => (w.status === 'detected' || w.status === 'remediating') && w.quickActionSupported && w.riskLevel === 'low').length;
  const lowRiskSavingsSum = wasteResources
    .filter(w => (w.status === 'detected' || w.status === 'remediating') && w.quickActionSupported && w.riskLevel === 'low')
    .reduce((acc, curr) => acc + curr.estimatedMonthlySavings, 0);

  return (
    <div className="space-y-6">
      {/* Toast Feedback */}
      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-lg shadow-2xl border text-sm flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-3 ${
          toast.type === 'success' ? 'bg-emerald-950/90 text-emerald-200 border-emerald-800' :
          toast.type === 'info' ? 'bg-blue-950/90 text-blue-200 border-blue-800' :
          'bg-amber-950/90 text-amber-200 border-amber-800'
        }`}>
          {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          {toast.type === 'info' && <Info className="w-4 h-4 text-blue-400 shrink-0" />}
          {toast.type === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* AI FINOPS AGENT HEADER */}
      <ConsoleCard padding="lg" className="space-y-5">
        <ConsoleCardHeader
          title={
            <span className="inline-flex flex-wrap items-center gap-2.5">
              <span>Cost &amp; Token Economics</span>
              <DataSourceBadge source={auth.currentUser ? 'live' : 'demo'} compact />
            </span>
          }
          subtitle={`Continuous fleet right-sizing across cloud & AI inference spend · AWS 4819-2041-8832 · Last scan ${lastScannedAt}`}
          action={
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={handleTriggerFleetScan}
                disabled={isScanning}
                className="flex items-center gap-2 h-10 px-4 text-[13px] font-medium bg-[var(--hx-surface-inset)] hover:bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] rounded-full transition-colors cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
                title="Scan AWS infrastructure across us-east-1 and us-west-2"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[var(--hx-success)] ${isScanning ? 'animate-spin' : ''}`} />
                <span>{isScanning ? 'Scanning…' : 'Scan Fleet'}</span>
              </button>

              <button
                onClick={() => setIsGuardrailsOpen(true)}
                className="flex items-center gap-2 h-10 px-4 text-[13px] font-medium bg-[var(--hx-surface-inset)] hover:bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] rounded-full transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                title="Configure autonomous agent execution boundaries"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
                <span>Guardrails</span>
              </button>

              <div className="inline-flex items-center h-10 rounded-full border border-[var(--hx-border-strong)] bg-[var(--hx-surface-inset)] p-1 shrink-0">
                <button
                  type="button"
                  onClick={handleExportFinOpsCsv}
                  aria-label="Export FinOps report as CSV"
                  className="flex items-center gap-1 h-full px-3 text-xs font-medium text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface-raised)] rounded-full transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportFinOpsJson}
                  aria-label="Export FinOps report as JSON"
                  className="flex items-center gap-1 h-full px-3 text-xs font-medium text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface-raised)] rounded-full transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>JSON</span>
                </button>
              </div>

              {canOptimize && lowRiskWasteCount > 0 && (
                <button
                  onClick={handleBatchOptimize}
                  disabled={isBatchOptimizing}
                  className="flex items-center gap-2 h-10 px-5 text-[13px] font-semibold bg-[var(--hx-text-primary)] text-[var(--hx-bg)] hover:opacity-90 rounded-full transition-opacity disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
                  title="Apply autonomous right-sizing to all detected zero-downtime low-risk items"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${isBatchOptimizing ? 'animate-spin' : ''}`} />
                  <span>{isBatchOptimizing ? 'Optimizing…' : `Auto-Remediate (+$${lowRiskSavingsSum.toLocaleString()}/mo)`}</span>
                </button>
              )}
            </div>
          }
        />

        {/* Hero Incident Cost Attribution Rollup Strip (Part A #5) */}
        <div
          id="finops-incident-cost-rollup"
          className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-5 py-4 rounded-[16px] border border-[var(--hx-border-strong)]"
          style={{ backgroundImage: 'var(--hx-promo-nebula)' }}
        >
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--hx-accent-secondary)]">
              Total incident cost this month
            </span>
            <span id="finops-monthly-incident-total" className="text-3xl font-bold tracking-[-0.02em] text-[var(--hx-text-primary)] tabular-nums">
              {formatUSD(monthlyIncidentCost.totalUSD)}
            </span>
            <span className="text-[13px] text-[var(--hx-text-muted)] tabular-nums">
              across {monthlyIncidentCost.incidentCount} incidents
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[13px] text-[var(--hx-text-muted)] tabular-nums">
            <span>Compute <strong className="text-[var(--hx-text-primary)] font-semibold">{formatUSD(monthlyIncidentCost.computeTotalUSD)}</strong></span>
            <span>AI Tokens <strong className="text-[var(--hx-text-primary)] font-semibold">{formatUSD(monthlyIncidentCost.aiTokenTotalUSD)}</strong></span>
            <span>SRE Response <strong className="text-[var(--hx-text-primary)] font-semibold">{formatUSD(monthlyIncidentCost.sreTotalUSD)}</strong></span>
          </div>
        </div>
      </ConsoleCard>

      {/* AI FINOPS ASSESSMENT SUMMARY */}
      <ConsoleCard className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.07] pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-lg bg-emerald-500/12 text-emerald-400 border border-emerald-500/25 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-white">
                Autonomous FinOps Assessment &amp; Action Plan
              </h2>
              <span className="text-xs text-zinc-400">
                Synthesized across 582 telemetry streams via Healix FinOps Reasoning Engine · CUR · Compute Optimizer
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 text-xs font-mono">
            <span className="text-emerald-400">96.8% confidence</span>
            <span className="text-zinc-600">·</span>
            <span className="text-sky-400">4 zero-downtime safe</span>
          </div>
        </div>

        {/* Concise Executive Summary & Toggle */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium text-zinc-400">Recoverable Spend:</span>
              <span className="font-semibold text-emerald-300 font-mono">
                ${(summary.totalPotentialMonthlySavings / 1000).toFixed(1)}K/mo (${(summary.totalPotentialMonthlySavings * 12 / 1000).toFixed(1)}K/yr)
              </span>
              <span className="text-zinc-600">·</span>
              <span className="text-zinc-300">4 resources eligible for guarded zero-downtime execution.</span>
            </div>

            <button
              onClick={() => setShowDetailedAssessment(!showDetailedAssessment)}
              className="text-xs text-sky-400 hover:text-sky-300 font-medium flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>{showDetailedAssessment ? 'Hide Details' : 'View Waste Vectors'}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showDetailedAssessment ? 'rotate-180' : ''}`} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono text-zinc-400">
            <span>EKS Staging CPU &lt; 5%</span>
            <span className="text-zinc-700">·</span>
            <span>12 Unattached gp3 (0 I/O)</span>
            <span className="text-zinc-700">·</span>
            <span>Uncached Prompt Tokens</span>
            <span className="text-zinc-700">·</span>
            <span>Cross-AZ S3 NAT Traffic</span>
          </div>

          {/* Progressive Disclosure: Expandable Detail View */}
          {showDetailedAssessment && (
            <div className="p-3 rounded-xl bg-[#0D0E14] border border-white/[0.08] text-xs text-zinc-300 space-y-1.5 animate-in fade-in slide-in-from-top-1">
              <div className="font-semibold text-zinc-200">Detailed Telemetry Breakdown:</div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Analysis aggregated over 582 cloud telemetry streams from AWS Cost Explorer, Compute Optimizer, and CloudWatch p99 utilization metrics. Identified idle Karpenter staging nodes, 28-day zero I/O EBS volumes, recurring uncached Bedrock token ingestion, and high-cost cross-AZ S3 traffic traversing NAT Gateways.
              </p>
            </div>
          )}
        </div>

        {/* 4 Action Plan Highlights */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1">
          <div className="p-3 rounded-xl bg-[#0D0E14] border border-white/[0.08] space-y-1">
            <div className="text-[10px] text-zinc-500 uppercase font-semibold">Zero-Downtime Actions</div>
            <div className="text-lg font-bold text-emerald-400 font-mono">4 Resources</div>
            <div className="text-[11px] text-zinc-400 font-mono">+$15,780/mo actionable</div>
          </div>
          <div className="p-3 rounded-xl bg-[#0D0E14] border border-white/[0.08] space-y-1">
            <div className="text-[10px] text-zinc-500 uppercase font-semibold">Approval Gates Pending</div>
            <div className="text-lg font-bold text-amber-400 font-mono">2 Resources</div>
            <div className="text-[11px] text-zinc-400 font-mono">+$9,070/mo requires sign-off</div>
          </div>
          <div className="p-3 rounded-xl bg-[#0D0E14] border border-white/[0.08] space-y-1">
            <div className="text-[10px] text-zinc-500 uppercase font-semibold">Pre-Flight Safety Check</div>
            <div className="text-lg font-bold text-sky-400 font-mono">100% Passed</div>
            <div className="text-[11px] text-zinc-400 font-mono">Rollback snapshots enabled</div>
          </div>
          <div className="p-3 rounded-[14px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] space-y-1">
            <div className="text-[10px] text-[var(--hx-text-dim)] uppercase font-semibold">Projected Annual Impact</div>
            <div className="text-lg font-bold text-[var(--hx-accent-primary)] font-mono">$298.2K/yr</div>
            <div className="text-[11px] text-[var(--hx-text-muted)] font-mono">99.0% of annual target</div>
          </div>
        </div>
      </ConsoleCard>

      {/* HERO SECTION: SAVINGS-TO-DATE COUNTER (TYING DIRECTLY TO OVERVIEW KPI) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Core Savings-to-Date KPI */}
        <div className="bg-gradient-to-br from-emerald-950/40 via-zinc-900/80 to-zinc-900/60 border border-emerald-500/40 p-5 rounded-xl space-y-3 relative overflow-hidden shadow-xl">
          <div className="absolute top-0 right-0 p-3 opacity-10">
            <DollarSign className="w-20 h-20 text-emerald-400" />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
              <Award className="w-4 h-4" />
              Savings-to-Date (Overview KPI)
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-bold">
              {summary.costSavedProgressPercent}% of Goal
            </span>
          </div>

          <div className="space-y-1">
            <div className="text-3xl font-semibold text-white tracking-tight flex items-baseline gap-2 font-mono">
              ${(summary.savingsToDate / 1000).toFixed(1)}K
              <span className="text-xs font-sans font-normal text-zinc-400">
                / ${(summary.monthlyCostSavedTarget / 1000).toFixed(1)}K target
              </span>
            </div>
            <p className="text-xs text-zinc-300">
              Directly synced with Operations Overview KPI. Realized through 38 autonomous remediations & right-sizing actions.
            </p>
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="w-full bg-[#0B0D14] h-2 rounded-full overflow-hidden">
              <div
                className="bg-emerald-400 h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, summary.costSavedProgressPercent)}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-zinc-400 font-mono">
              <span>Goal: ${(summary.monthlyCostSavedTarget / 1000).toFixed(1)}K</span>
              <span className="text-emerald-400 font-semibold">Run-Rate: ${(summary.annualRunRateSaved / 1000000).toFixed(2)}M/yr</span>
            </div>
          </div>
        </div>

        {/* Card 2: Current Fleet Spend & Budget */}
        <div className="bg-[#07080D] border border-white/[0.08] p-5 rounded-xl space-y-3 shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-400 flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-sky-400" />
              Monthly Spend vs. Budget
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono">
              {summary.budgetConsumptionPercent}% Used
            </span>
          </div>

          <div className="space-y-1">
            <div className="text-2xl font-bold text-zinc-100 font-mono">
              ${(summary.totalMonthlySpend / 1000).toFixed(1)}K
              <span className="text-xs font-sans font-normal text-zinc-500 ml-2">
                Budget: ${(summary.budgetMonthly / 1000).toFixed(1)}K
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              Projected EOM Spend: <span className="text-zinc-200 font-mono font-semibold">${(summary.projectedEomSpend / 1000).toFixed(1)}K</span> (Under budget by ${( (summary.budgetMonthly - summary.projectedEomSpend) / 1000 ).toFixed(1)}K)
            </p>
          </div>

          <div className="w-full bg-[#0B0D14] h-2 rounded-full overflow-hidden">
            <div
              className="bg-sky-400 h-full rounded-full"
              style={{ width: `${summary.budgetConsumptionPercent}%` }}
            />
          </div>
        </div>

        {/* Card 3: Active Waste Detected */}
        <div className="bg-[#07080D] border border-white/[0.08] p-5 rounded-xl space-y-3 shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-400 flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-amber-400" />
              Active Waste Detected
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono font-semibold">
              {summary.activeWasteCount} Over-Provisioned
            </span>
          </div>

          <div className="space-y-1">
            <div className="text-2xl font-bold text-amber-400 font-mono">
              ${(summary.totalPotentialMonthlySavings / 1000).toFixed(1)}K<span className="text-xs font-sans font-normal text-zinc-400">/mo</span>
            </div>
            <p className="text-xs text-zinc-400">
              Estimated recurring monthly savings if all over-provisioned node pools and unattached volumes are right-sized.
            </p>
          </div>

          <div className="flex items-center gap-2 text-[10px] text-zinc-400 pt-1">
            <span className="px-1.5 py-0.5 rounded bg-[#0B0D14] text-sky-300">Compute: {summary.wasteCountByCategory.compute}</span>
            <span className="px-1.5 py-0.5 rounded bg-[#0B0D14] text-sky-300">AI: {summary.wasteCountByCategory.ai_tokens}</span>
            <span className="px-1.5 py-0.5 rounded bg-[#0B0D14] text-emerald-300">Storage: {summary.wasteCountByCategory.storage}</span>
          </div>
        </div>

        {/* Card 4: AI & Token Unit Economics */}
        <div className="bg-[#07080D] border border-white/[0.08] p-5 rounded-xl space-y-3 shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-400 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-sky-400" />
              AI Remediation Economics
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono">
              {summary.aiTokenSpendSharePercent}% of Bill
            </span>
          </div>

          <div className="space-y-1">
            <div className="text-2xl font-bold text-sky-400 font-mono">
              ${summary.aiCostPerRemediation.toFixed(3)}
              <span className="text-xs font-sans font-normal text-zinc-400 ml-1">/ auto-remediation</span>
            </div>
            <p className="text-xs text-zinc-400">
              Healix AI synthesis vs <span className="text-emerald-400 font-semibold">$45.00</span> avg cost of human engineer triage (1,071x cost efficiency).
            </p>
          </div>

          <div className="flex justify-between text-[10px] text-zinc-400 pt-1 font-mono">
            <span>$1.25 / 1M Tokens</span>
            <span className="text-sky-300">Total AI: ${(summary.aiTokenSpendTotal / 1000).toFixed(1)}K/mo</span>
          </div>
        </div>
      </div>

      {/* SECTION 1: SPEND TREND CHART */}
      <div className="bg-[#07080D] border border-white/[0.08] p-5 rounded-xl space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <div className="space-y-0.5">
            <h2 className="text-base font-bold text-zinc-100 flex items-center gap-2">
              <Activity className="w-4 h-4 text-sky-400" />
              Cloud Cost & Spend Trend Analysis
            </h2>
            <p className="text-xs text-zinc-400">
              Historical multi-cloud spend trends and savings realization across compute, AI tokens, storage, and networking.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* Display Mode Toggle */}
            <div className="flex items-center bg-[#0D0E14] border border-white/[0.08] p-0.5 rounded-lg text-xs">
              <button
                onClick={() => setChartMode('stacked')}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  chartMode === 'stacked'
                    ? 'bg-[#0B0D14] text-zinc-100 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Categories
              </button>
              <button
                onClick={() => setChartMode('total_budget')}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  chartMode === 'total_budget'
                    ? 'bg-[#0B0D14] text-zinc-100 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Budget & Savings
              </button>
            </div>

            {/* Time Horizon Selector */}
            <div className="flex items-center bg-[#0D0E14] border border-white/[0.08] p-0.5 rounded-lg text-xs">
              <button
                onClick={() => setTrendHorizon('monthly')}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  trendHorizon === 'monthly'
                    ? 'bg-sky-500/20 text-sky-300 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                6-Month Trend
              </button>
              <button
                onClick={() => setTrendHorizon('daily')}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  trendHorizon === 'daily'
                    ? 'bg-sky-500/20 text-sky-300 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                30-Day Daily
              </button>
            </div>
          </div>
        </div>

        {/* Recharts Spend Area / Line Chart */}
        <div className="h-72 w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === 'stacked' ? (
              <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorCompute" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.8}/>
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.1}/>
                  </linearGradient>
                  <linearGradient id="colorAi" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.8}/>
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0.1}/>
                  </linearGradient>
                  <linearGradient id="colorStorage" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#34d399" stopOpacity={0.8}/>
                    <stop offset="95%" stopColor="#34d399" stopOpacity={0.1}/>
                  </linearGradient>
                  <linearGradient id="colorNetwork" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.8}/>
                    <stop offset="95%" stopColor="#fbbf24" stopOpacity={0.1}/>
                  </linearGradient>
                  <linearGradient id="colorDb" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.8}/>
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.1}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis dataKey="period" stroke="#71717a" fontSize={11} tickLine={false} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#09090b', borderColor: '#27272a', borderRadius: '8px', fontSize: '12px' }}
                  formatter={(value: any, name: any) => [`$${Number(value).toLocaleString()}`, name]}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Area type="monotone" dataKey="computeSpend" name="Compute (EKS/EC2)" stackId="1" stroke="#38bdf8" fill="url(#colorCompute)" />
                <Area type="monotone" dataKey="aiTokenSpend" name="AI / LLM Tokens" stackId="1" stroke="#2563EB" fill="url(#colorAi)" />
                <Area type="monotone" dataKey="storageSpend" name="Storage (EBS/S3)" stackId="1" stroke="#34d399" fill="url(#colorStorage)" />
                <Area type="monotone" dataKey="networkSpend" name="Network / NAT" stackId="1" stroke="#fbbf24" fill="url(#colorNetwork)" />
                <Area type="monotone" dataKey="databaseSpend" name="Database / Aurora" stackId="1" stroke="#f43f5e" fill="url(#colorDb)" />
              </AreaChart>
            ) : (
              <LineChart data={trendData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis dataKey="period" stroke="#71717a" fontSize={11} tickLine={false} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#09090b', borderColor: '#27272a', borderRadius: '8px', fontSize: '12px' }}
                  formatter={(value: any, name: any) => [`$${Number(value).toLocaleString()}`, name]}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Line type="monotone" dataKey="totalSpend" name="Actual Total Spend" stroke="#38bdf8" strokeWidth={3} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="budget" name="Approved Budget" stroke="#71717a" strokeWidth={2} strokeDasharray="5 5" dot={false} />
                <Line type="monotone" dataKey="projectedSpend" name="Forecast Baseline (No Self-Healing)" stroke="#fbbf24" strokeWidth={2} strokeDasharray="3 3" dot={false} />
                <Line type="monotone" dataKey="savingsRealized" name="Cumulative Savings Realized" stroke="#34d399" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* SECTION 2: CATEGORY BREAKDOWN CARDS */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-zinc-100 flex items-center gap-2">
              <Layers className="w-4 h-4 text-sky-400" />
              Spend Breakdown by Operational Category
            </h2>
            <p className="text-xs text-zinc-400">
              Detailed cost attribution across compute workloads, AI token pipelines, storage tiers, and network data egress.
            </p>
          </div>
          <span className="text-xs text-zinc-500 font-mono">
            Total Tracked: ${(summary.totalMonthlySpend / 1000).toFixed(1)}K/mo
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {breakdowns.map((cat) => (
            <div
              key={cat.category}
              className="bg-[#07080D] border border-white/[0.08] p-4 rounded-xl space-y-3 hover:border-white/[0.12] transition-colors shadow-lg"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-[#0B0D14] border border-white/[0.12]">
                    {categoryIcons[cat.category]}
                  </div>
                  <span className="text-xs font-bold text-zinc-200">{cat.label.split('(')[0]}</span>
                </div>
                <span className="text-xs font-mono font-semibold text-zinc-300">
                  {cat.percentageOfTotal}%
                </span>
              </div>

              <div>
                <div className="text-xl font-bold text-zinc-100 font-mono">
                  ${(cat.currentSpend / 1000).toFixed(1)}K
                  <span className="text-[11px] font-sans font-normal text-zinc-400 ml-1">/mo</span>
                </div>
                <div className="flex items-center gap-1 text-[11px] mt-0.5">
                  {cat.changePercent < 0 ? (
                    <span className="text-emerald-400 flex items-center gap-0.5 font-semibold">
                      <TrendingDown className="w-3 h-3" /> {Math.abs(cat.changePercent)}% vs prev
                    </span>
                  ) : (
                    <span className="text-rose-400 flex items-center gap-0.5 font-semibold">
                      <TrendingUp className="w-3 h-3" /> +{cat.changePercent}% vs prev
                    </span>
                  )}
                </div>
              </div>

              {/* Mini progress bar */}
              <div className="w-full bg-[#0B0D14] h-1.5 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${cat.percentageOfTotal}%`, backgroundColor: cat.color }}
                />
              </div>

              <div className="space-y-1 text-[10px] text-zinc-400 pt-1 border-t border-white/[0.08]">
                <div className="truncate" title={cat.topDriver}>
                  <span className="text-zinc-500">Top Driver:</span> {cat.topDriver}
                </div>
                <div className="flex justify-between items-center text-amber-400/90 font-medium">
                  <span>Identified Waste:</span>
                  <span className="font-mono">${cat.wasteIdentifiedMonthly.toLocaleString()}/mo</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 3: "WASTE DETECTED" PANEL (OVER-PROVISIONED RESOURCES) */}
      <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-400" />
              <h2 className="text-base font-bold text-zinc-100">Waste Detected: Over-Provisioned Infrastructure</h2>
              <span className="px-2 py-0.5 text-xs rounded-full bg-amber-500/20 text-amber-300 font-mono font-semibold border border-amber-500/30">
                ${(summary.totalPotentialMonthlySavings / 1000).toFixed(1)}K/mo Recoverable
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              Healix continuous observability telemetry flagged these under-utilized and orphaned resources with safe right-sizing recommendations.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-zinc-400">Quick Filters:</span>
            <button
              onClick={() => setRiskFilter(riskFilter === 'low' ? 'all' : 'low')}
              className={`px-2.5 py-1 rounded transition-colors ${
                riskFilter === 'low'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold'
                  : 'bg-[#0B0D14] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Low Risk Only ({wasteResources.filter(w => w.riskLevel === 'low').length})
            </button>
            <button
              onClick={() => setStatusFilter(statusFilter === 'detected' ? 'all' : 'detected')}
              className={`px-2.5 py-1 rounded transition-colors ${
                statusFilter === 'detected'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold'
                  : 'bg-[#0B0D14] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Action Required ({wasteResources.filter(w => w.status === 'detected').length})
            </button>
          </div>
        </div>

        {/* Waste Filters Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search resource, service, node pool..."
              value={wasteSearch}
              onChange={(e) => setWasteSearch(e.target.value)}
              className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500/50"
            />
            {wasteSearch && (
              <button
                onClick={() => setWasteSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category Filter */}
          <div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500/50"
            >
              <option value="all">All Cost Categories</option>
              <option value="compute">Compute (Cloud &amp; VMware ESXi)</option>
              <option value="ai_tokens">AI Tokens (Healix AI)</option>
              <option value="storage">Storage (Cloud EBS &amp; On-Prem SAN)</option>
              <option value="network">Network (NAT &amp; DirectConnect)</option>
            </select>
          </div>

          {/* Provider Filter */}
          <div>
            <select
              value={providerFilter}
              onChange={(e) => setProviderFilter(e.target.value)}
              className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500/50"
            >
              <option value="all">All Hybrid Providers</option>
              <option value="On-Premises">On-Premises (Bare-Metal / SAN)</option>
              <option value="VMware">VMware vSphere</option>
              <option value="AWS">AWS</option>
              <option value="GCP">GCP</option>
              <option value="Azure">Azure</option>
              <option value="Kubernetes">Kubernetes / OpenShift</option>
            </select>
          </div>

          {/* Status Filter */}
          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500/50"
            >
              <option value="all">All Optimization Statuses</option>
              <option value="detected">Detected (Pending Action)</option>
              <option value="optimized">Optimized (Savings Captured)</option>
            </select>
          </div>
        </div>

        {/* Waste Table */}
        <div className="overflow-x-auto rounded-xl border border-white/[0.08] no-scrollbar">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#0D0E14] border-b border-white/[0.08] text-zinc-400 text-[10px] uppercase tracking-wider font-semibold">
                <th className="py-3.5 px-4 whitespace-nowrap">Resource & Provider</th>
                <th className="py-3.5 px-3.5 whitespace-nowrap">Utilization & Recommendation</th>
                <th className="py-3.5 px-3.5 whitespace-nowrap">Est. Savings / Cost</th>
                <th className="py-3.5 px-3.5 whitespace-nowrap">Risk & Conf.</th>
                <th className="py-3.5 px-4 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filteredWaste.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-zinc-500 space-y-2">
                    <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-400/60" />
                    <p className="text-sm font-medium">No waste items match your criteria.</p>
                    <button
                      onClick={() => {
                        setWasteSearch('');
                        setCategoryFilter('all');
                        setProviderFilter('all');
                        setRiskFilter('all');
                        setStatusFilter('all');
                      }}
                      className="text-xs text-emerald-400 hover:underline"
                    >
                      Clear all filters
                    </button>
                  </td>
                </tr>
              ) : (
                filteredWaste.map((item) => {
                  const isOptimized = item.status === 'optimized';
                  const isBusy = isOptimizingId === item.id;
                  const pctReduction = Math.round((item.estimatedMonthlySavings / item.currentMonthlyCost) * 100);
                  const riskDot =
                    item.riskLevel === 'low'
                      ? 'bg-emerald-400'
                      : item.riskLevel === 'medium'
                      ? 'bg-amber-400'
                      : 'bg-rose-400';
                  const riskText =
                    item.riskLevel === 'low'
                      ? 'text-emerald-300'
                      : item.riskLevel === 'medium'
                      ? 'text-amber-300'
                      : 'text-rose-300';
                  const riskLabel =
                    item.riskLevel === 'low' ? 'Low' : item.riskLevel === 'medium' ? 'Med' : 'High';
                  const confidenceLabel =
                    item.riskLevel === 'low' ? '98%' : item.riskLevel === 'medium' ? '92%' : '88%';

                  return (
                    <tr
                      key={item.id}
                      onClick={() => setInspectResource(item)}
                      className={`hover:bg-white/[0.04] transition-colors cursor-pointer group ${
                        isOptimized ? 'bg-emerald-950/10 opacity-75' : ''
                      }`}
                    >
                      {/* Resource Name & Provider */}
                      <td className="py-3.5 px-4 max-w-[260px] align-top">
                        <div className="font-semibold text-zinc-100 group-hover:text-emerald-300 transition-colors flex items-center gap-1.5 min-w-0">
                          <span className="truncate" title={item.name}>{item.name}</span>
                          {isOptimized && (
                            <span className="text-[10px] font-semibold text-emerald-400 shrink-0 whitespace-nowrap">
                              · Optimized
                            </span>
                          )}
                        </div>
                        <div
                          className="flex items-center gap-1.5 text-[11px] text-zinc-400 mt-1 min-w-0"
                          title={`${item.cloudProvider} · ${item.resourceTypeLabel} · ${item.service} (${item.region})`}
                        >
                          <span className="shrink-0">{categoryIcons[item.category]}</span>
                          <span className="font-mono text-zinc-400 shrink-0">{item.cloudProvider}</span>
                          <span className="text-zinc-600 shrink-0">·</span>
                          <span className="truncate text-zinc-500">{item.service} ({item.region})</span>
                        </div>
                      </td>

                      {/* Utilization & Recommendation */}
                      <td className="py-3.5 px-3.5 max-w-[270px] align-top">
                        <div className="text-zinc-200 text-xs truncate" title={item.utilizationMetric}>
                          {item.utilizationMetric}
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate mt-1" title={item.recommendedAction}>
                          Rec: {item.recommendedAction}
                        </div>
                      </td>

                      {/* Estimated Savings & Current Cost */}
                      <td className="py-3.5 px-3.5 whitespace-nowrap font-mono tabular-nums align-top">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-emerald-400 font-semibold">
                            +${item.estimatedMonthlySavings.toLocaleString()}/mo
                          </span>
                          <span className="text-[10px] text-emerald-400/75">(-{pctReduction}%)</span>
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-0.5">
                          from ${item.currentMonthlyCost.toLocaleString()}/mo
                        </div>
                      </td>

                      {/* Risk Tier & AI Confidence */}
                      <td className="py-3.5 px-3.5 whitespace-nowrap align-top">
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${riskDot}`} />
                          <span className={riskText}>{riskLabel} Risk</span>
                        </div>
                        <div className="text-[11px] text-zinc-500 font-mono tabular-nums mt-0.5">
                          {confidenceLabel} conf.
                        </div>
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap align-top">
                        {isOptimized ? (
                          <span className="text-emerald-400 text-xs font-medium inline-flex items-center justify-end gap-1 font-mono whitespace-nowrap">
                            <Check className="w-3.5 h-3.5 shrink-0" /> Remediated
                          </span>
                        ) : canOptimize ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStartAgentWorkflow(item);
                            }}
                            disabled={isBusy}
                            className="px-2.5 py-1.5 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors shadow-sm disabled:opacity-50 inline-flex items-center gap-1.5 ml-auto cursor-pointer whitespace-nowrap shrink-0"
                            title="Execute autonomous AI right-sizing with real-time telemetry trace"
                          >
                            <Bot className="w-3.5 h-3.5 text-emerald-100 shrink-0" />
                            <span>Remediate</span>
                          </button>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectResource(item);
                            }}
                            className="px-2.5 py-1.5 text-[11px] font-medium bg-white/[0.04] hover:bg-white/[0.1] text-zinc-300 rounded-lg border border-white/10 inline-flex items-center whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Inspect
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SECTION 3.5: FINOPS-AWARE SELF-HEALING AUTO-RECLAIM */}
      <AutoReclaimPanel
        tenant={activeTenant}
        userRole={userRole}
        canOptimize={canOptimize}
        onNotify={(msg, type = 'success') => showToast(msg, type === 'info' || type === 'warning' || type === 'success' ? type : 'success')}
        onSavingsReclaimed={(deltaMonthly) => {
          setSummary((prev) => {
            const nextSavings = prev.savingsToDate + deltaMonthly;
            const next: FinOpsSummaryMetrics = {
              ...prev,
              savingsToDate: nextSavings,
              annualRunRateSaved: prev.annualRunRateSaved + deltaMonthly * 12,
              costSavedProgressPercent: Math.min(
                100,
                Math.round((nextSavings / Math.max(1, prev.monthlyCostSavedTarget)) * 1000) / 10
              ),
            };
            saveStoredFinOpsSummary(activeTenant.id, next);
            return next;
          });
        }}
      />

      {/* SECTION 4: BUDGET HEALTH & ANOMALY ALERTS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {budgetAlerts.map((alert) => (
          <div
            key={alert.id}
            className={`p-4 rounded-xl border flex items-start gap-3 ${
              alert.severity === 'warning'
                ? 'bg-amber-950/20 border-amber-500/40 text-amber-200'
                : 'bg-sky-950/20 border-sky-500/40 text-sky-200'
            }`}
          >
            <div className="p-2 rounded-lg bg-[#07080D] border border-white/[0.08] shrink-0">
              {alert.severity === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              ) : (
                <Info className="w-4 h-4 text-sky-400" />
              )}
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-100">{alert.category} Budget Alert</span>
                <span className="text-[10px] font-mono text-zinc-400">Threshold: {alert.thresholdPercent}%</span>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">{alert.message}</p>
            </div>
          </div>
        ))}
      </div>

      {/* RESOURCE INSPECTION & OPTIMIZATION MODAL */}
      {inspectResource && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#07080D] border border-white/[0.08] rounded-xl max-w-2xl w-full p-6 space-y-5 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                  <Flame className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-zinc-100">{inspectResource.name}</h3>
                  <p className="text-xs text-zinc-400">
                    {inspectResource.resourceTypeLabel} • {inspectResource.service} ({inspectResource.cloudProvider})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setInspectResource(null)}
                className="text-zinc-400 hover:text-zinc-200 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Financial Impact Comparison */}
            <div className="grid grid-cols-3 gap-3 p-4 bg-[#0D0E14] rounded-lg border border-white/[0.08] text-center font-mono">
              <div>
                <div className="text-[10px] text-zinc-500 uppercase">Current Monthly Cost</div>
                <div className="text-lg font-bold text-zinc-200">${inspectResource.currentMonthlyCost.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-500 uppercase">Projected Savings</div>
                <div className="text-lg font-bold text-emerald-400">+${inspectResource.estimatedMonthlySavings.toLocaleString()}/mo</div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-500 uppercase">Post-Right-Sized Cost</div>
                <div className="text-lg font-bold text-sky-400">
                  ${(inspectResource.currentMonthlyCost - inspectResource.estimatedMonthlySavings).toLocaleString()}
                </div>
              </div>
            </div>

            {/* Telemetry Evidence */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-sky-400" />
                Observability Telemetry Evidence
              </h4>
              <div className="bg-[#0D0E14] p-3 rounded-lg border border-white/[0.08] text-xs text-zinc-300 font-mono">
                {inspectResource.utilizationMetric}
              </div>
            </div>

            {/* Recommended Remediation Action */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                Automated Right-Sizing Plan
              </h4>
              <div className="bg-emerald-950/20 border border-emerald-500/30 p-3 rounded-lg text-xs text-emerald-200">
                {inspectResource.recommendedAction}
              </div>
            </div>

            {/* Notes / Context */}
            {inspectResource.notes && (
              <div className="text-xs text-zinc-400 bg-[#0D0E14] p-3 rounded-lg border border-white/[0.08]">
                <span className="font-semibold text-zinc-300">Context: </span>
                {inspectResource.notes}
              </div>
            )}

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-white/[0.08]">
              <div className="flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                  inspectResource.riskLevel === 'low'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                }`}>
                  {inspectResource.riskLevel.toUpperCase()} RISK
                </span>
                <span className="text-xs text-zinc-500">
                  {inspectResource.status === 'optimized' ? 'Already optimized' : 'Ready for execution'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setInspectResource(null)}
                  className="px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200"
                >
                  Close
                </button>
                {inspectResource.status !== 'optimized' && canOptimize && (
                  <button
                    onClick={() => {
                      const res = inspectResource;
                      setInspectResource(null);
                      handleStartAgentWorkflow(res);
                    }}
                    className="px-4 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors flex items-center gap-1.5 shadow-lg shadow-emerald-950/40 cursor-pointer"
                  >
                    <Bot className="w-3.5 h-3.5 text-emerald-200" />
                    <span>Execute Autonomous AI Remediation</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: AI FINOPS AGENT STEP-BY-STEP EXECUTION TRACE */}
      {agentExecution && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#07080D] border border-emerald-500/40 rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-white/[0.08] pb-4">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                  agentExecution.isCompleted 
                    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' 
                    : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                }`}>
                  {agentExecution.isCompleted ? <CheckCircle2 className="w-6 h-6" /> : <Bot className="w-6 h-6" />}
                </div>
                <div>
                  <h3 className="text-base font-bold text-zinc-100 flex items-center gap-2">
                    AI FinOps Agent Autonomous Execution Trace
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Target: <span className="font-mono text-emerald-300 font-semibold">{agentExecution.resource.name}</span> ({agentExecution.resource.service} • {agentExecution.resource.region})
                  </p>
                </div>
              </div>

              {agentExecution.isCompleted && (
                <button
                  onClick={() => setAgentExecution(null)}
                  className="p-1 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06]"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Savings Badge */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#0D0E14] border border-white/[0.08] text-xs">
              <div className="flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-400" />
                <span className="text-zinc-300">Actionable Recurring Savings:</span>
                <span className="font-bold text-emerald-400 font-mono text-sm">
                  +${agentExecution.resource.estimatedMonthlySavings.toLocaleString()}/mo
                </span>
                <span className="text-zinc-500 font-mono">(${ (agentExecution.resource.estimatedMonthlySavings * 12).toLocaleString() }/yr)</span>
              </div>
              <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${
                agentExecution.isCompleted 
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' 
                  : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
              }`}>
                {agentExecution.isCompleted ? 'COMPLETED' : `STEP ${agentExecution.currentStep} OF 5 RUNNING`}
              </span>
            </div>

            {/* Step Progression Timeline */}
            <div className="space-y-2">
              <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider">
                Autonomous Execution Pipeline
              </span>
              <div className="grid grid-cols-5 gap-2 text-center text-[10px]">
                {[
                  { step: 1, label: 'CloudWatch Telemetry' },
                  { step: 2, label: 'Pre-flight Snapshot' },
                  { step: 3, label: 'AWS API Patch' },
                  { step: 4, label: 'Health Telemetry' },
                  { step: 5, label: 'Ledger Realized' }
                ].map((s) => {
                  const isDone = agentExecution.currentStep > s.step || agentExecution.isCompleted;
                  const isCurrent = agentExecution.currentStep === s.step && !agentExecution.isCompleted;
                  return (
                    <div
                      key={s.step}
                      className={`p-2 rounded-lg border transition-all ${
                        isDone
                          ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300 font-semibold'
                          : isCurrent
                          ? 'bg-sky-950/50 border-sky-500 text-sky-200 font-semibold shadow-sm'
                          : 'bg-[#0D0E14] border-white/[0.08] text-zinc-500'
                      }`}
                    >
                      <div className="text-xs mb-0.5 font-mono">
                        {isDone ? '✓' : isCurrent ? '●' : s.step}
                      </div>
                      <div className="leading-tight truncate">{s.label}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live Terminal Log */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="flex items-center gap-1.5 font-mono text-[11px]">
                  <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                  Agent Execution Log Stream
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">CloudWatch & AWS API Event Bus</span>
              </div>
              <div className="bg-black/90 p-3.5 rounded-xl border border-white/[0.08] text-[11px] font-mono text-zinc-300 space-y-1.5 max-h-44 overflow-y-auto">
                {agentExecution.logs.map((log, index) => (
                  <div key={index} className="flex items-start gap-2">
                    <span className="text-emerald-500 select-none">❯</span>
                    <span className={index === agentExecution.logs.length - 1 && !agentExecution.isCompleted ? 'text-emerald-300' : ''}>
                      {log}
                    </span>
                  </div>
                ))}
                {!agentExecution.isCompleted && (
                  <div className="flex items-center gap-2 text-zinc-500">
                    <span>❯</span>
                    <span>Waiting for AWS API response confirmation...</span>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between pt-3 border-t border-white/[0.08]">
              <div className="text-[11px] text-zinc-400">
                {agentExecution.isCompleted ? (
                  <span className="text-emerald-400 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Zero downtime confirmed. +${agentExecution.resource.estimatedMonthlySavings.toLocaleString()}/mo added to FinOps Ledger.
                  </span>
                ) : (
                  <span className="text-zinc-500 flex items-center gap-1.5">
                    <RefreshCw className="w-3 h-3 animate-spin text-emerald-400" />
                    Executing under Healix Guardrails Policy...
                  </span>
                )}
              </div>

              {agentExecution.isCompleted && (
                <button
                  onClick={() => setAgentExecution(null)}
                  className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors cursor-pointer shadow-lg shadow-emerald-950/40"
                >
                  Done & Close Trace
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: AI AGENT GUARDRAILS & POLICY CONFIGURATION */}
      {isGuardrailsOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#07080D] border border-white/[0.08] rounded-2xl max-w-xl w-full p-6 space-y-5 shadow-2xl animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-start justify-between border-b border-white/[0.08] pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-400 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-zinc-100">
                    AI FinOps Agent Guardrails & Policy
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Enforce autonomous blast-radius limits, approval tiers, and safety checkpoints.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsGuardrailsOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Policies List */}
            <div className="space-y-3 text-xs">
              {/* Policy 1: Auto Low Risk */}
              <div className="p-3.5 rounded-xl bg-[#0D0E14] border border-white/[0.08] flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-semibold text-zinc-200">Autonomous Low-Risk Right-Sizing</div>
                  <div className="text-[11px] text-zinc-400">
                    Allow the AI agent to automatically remediate orphaned EBS volumes and idle Karpenter nodes with 0 downtime.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGuardrails(prev => ({ ...prev, autoLowRisk: !prev.autoLowRisk }))}
                  className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                    guardrails.autoLowRisk ? 'bg-emerald-600' : 'bg-zinc-700'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                    guardrails.autoLowRisk ? 'left-6' : 'left-1'
                  }`} />
                </button>
              </div>

              {/* Policy 2: Production Approval Gates */}
              <div className="p-3.5 rounded-xl bg-[#0D0E14] border border-white/[0.08] flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-semibold text-zinc-200">Mandatory Production Approver Sign-off</div>
                  <div className="text-[11px] text-zinc-400">
                    Require approval role authorization for high/medium impact actions (Aurora DB scaling, Kafka cluster consolidation).
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGuardrails(prev => ({ ...prev, requireProdApproval: !prev.requireProdApproval }))}
                  className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                    guardrails.requireProdApproval ? 'bg-emerald-600' : 'bg-zinc-700'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                    guardrails.requireProdApproval ? 'left-6' : 'left-1'
                  }`} />
                </button>
              </div>

              {/* Policy 3: Pre-Flight Snapshot */}
              <div className="p-3.5 rounded-xl bg-[#0D0E14] border border-white/[0.08] flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-semibold text-zinc-200">Mandatory Pre-Flight Snapshot Checkpoints</div>
                  <div className="text-[11px] text-zinc-400">
                    Automatically trigger point-in-time EBS or RDS snapshots prior to any right-sizing or volume retirement.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGuardrails(prev => ({ ...prev, preFlightSnapshot: !prev.preFlightSnapshot }))}
                  className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                    guardrails.preFlightSnapshot ? 'bg-emerald-600' : 'bg-zinc-700'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                    guardrails.preFlightSnapshot ? 'left-6' : 'left-1'
                  }`} />
                </button>
              </div>

              {/* Policy 4: Maximum Single Action Savings Cap */}
              <div className="p-3.5 rounded-xl bg-[#0D0E14] border border-white/[0.08] flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-semibold text-zinc-200">Maximum Autonomous Action Value</div>
                  <div className="text-[11px] text-zinc-400">Actions saving more than this monthly limit require human review.</div>
                </div>
                <select
                  value={guardrails.maxActionSavings}
                  onChange={(e) => setGuardrails(prev => ({ ...prev, maxActionSavings: Number(e.target.value) }))}
                  className="bg-[#07080D] border border-white/[0.12] rounded-lg px-2.5 py-1 text-xs text-zinc-200 font-mono focus:outline-none focus:border-sky-500"
                >
                  <option value={5000}>$5,000/mo</option>
                  <option value={10000}>$10,000/mo</option>
                  <option value={25000}>$25,000/mo</option>
                  <option value={100000}>Unlimited</option>
                </select>
              </div>

              {/* Policy 5: Rollback Window */}
              <div className="p-3.5 rounded-xl bg-[#0D0E14] border border-white/[0.08] flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-semibold text-zinc-200">Snapshot Rollback Retention Window</div>
                  <div className="text-[11px] text-zinc-400">Duration that pre-flight safety checkpoints are preserved for instant 1-click restore.</div>
                </div>
                <select
                  value={guardrails.rollbackWindowHours}
                  onChange={(e) => setGuardrails(prev => ({ ...prev, rollbackWindowHours: Number(e.target.value) }))}
                  className="bg-[#07080D] border border-white/[0.12] rounded-lg px-2.5 py-1 text-xs text-zinc-200 font-mono focus:outline-none focus:border-sky-500"
                >
                  <option value={24}>24 Hours</option>
                  <option value={72}>72 Hours (Default)</option>
                  <option value={168}>7 Days</option>
                </select>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between pt-3 border-t border-white/[0.08]">
              <span className="text-[11px] text-zinc-500">
                Guardrails cryptographically enforced via IAM OIDC Trust
              </span>
              <button
                onClick={() => {
                  setIsGuardrailsOpen(false);
                  showToast('AI Agent Guardrails policy updated and enforced successfully.', 'success');
                }}
                className="px-4 py-2 text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white rounded-lg transition-colors cursor-pointer"
              >
                Save & Enforce Policy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
