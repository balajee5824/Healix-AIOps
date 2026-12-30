import React, { useState, useEffect, useMemo } from 'react';
import { 
  Activity, 
  Clock, 
  AlertTriangle, 
  Zap, 
  DollarSign, 
  ShieldCheck, 
  Sparkles, 
  Search, 
  Filter, 
  ArrowUpDown, 
  ChevronUp, 
  ChevronDown, 
  ExternalLink, 
  RefreshCw, 
  CheckCircle2, 
  Layers, 
  Network, 
  Cpu, 
  Server, 
  Laptop, 
  Bot, 
  Check, 
  X, 
  Flame, 
  Info, 
  SlidersHorizontal,
  ChevronRight,
  User,
  Eye,
  Lock,
  ArrowRight,
  Database,
  Shield,
  FileBarChart2
} from 'lucide-react';
import { 
  UserRole, 
  Tenant, 
  IncidentRecord, 
  MonitoringLayer, 
  IncidentSeverity, 
  IncidentStatus, 
  SystemLayerHealth, 
  KpiMetricItem,
  ModuleId,
  InfrastructureEnvironment
} from '../types';
import { ROLE_DEFINITIONS, canPerformAction } from '../lib/rbac';
import { auth } from '../lib/firebase';
import { 
  INITIAL_INCIDENTS, 
  INITIAL_SYSTEM_LAYERS, 
  INITIAL_KPIS, 
  ensureOverviewSeeded,
  subscribeOverviewData,
  approveIncidentRemediation, 
} from '../lib/overviewData';
import { getStoredFinOpsSummary } from '../lib/finopsData';
import {
  liveAlertToIncidentRecord,
  subscribeLiveWebhookAlerts,
} from '../lib/liveWebhookAlerts';
import { PilotActivationBanner } from './overview/PilotActivationBanner';
import { PilotValueReportModal } from './overview/PilotValueReportModal';
import { DataSourceBadge } from './ui/DataSourceBadge';
import { loadSharedOverviewIncidents, saveSharedOverviewIncidents } from '../lib/statusPageData';
import { SeverityBadge, StatusBadge, LayerBadge } from './ui/SemanticBadges';
import {
  AvatarItem,
  ConsoleCard,
  ConsoleCardHeader,
  ConsoleDataTable,
  ConsoleStatusBadge,
  ConsoleStatusTone,
  MiniCard,
  PillToggle,
} from './ui/ConsoleSystem';
import { TrendChart, TrendDatum } from './ui/TrendChart';
import { ALL_ENGINEERS } from '../lib/onCallData';
import { INITIAL_STRUCTURED_SOPS } from '../lib/sopAndSkillsData';
import { INITIAL_REMEDIATION_ACTIONS } from '../lib/remediationData';
import {
  REMEDIATIONS_UPDATED_EVENT,
  SOPS_UPDATED_EVENT,
  loadPersistedRemediationRuns,
  loadPersistedSOPs,
} from '../lib/sopVersioning';
import {
  PLAYBOOKS_UPDATED_EVENT,
  loadSavedPlaybooks,
} from '../lib/playbookEditorData';
import {
  OverviewAnalyticsPanel,
  OverviewAnalyticsRange,
} from './overview/OverviewAnalyticsPanel';
import {
  ONBOARDING_UPDATED_EVENT,
  dismissContextualTip,
  getEffectivePersonaConfig,
  loadUserOnboardingProgress,
} from '../lib/onboardingData';
import { ContextualTipBanner, OnboardingProgressStrip } from './onboarding/ContextualTipBanner';
import { PersonaAvatar } from './ui/PersonaAvatar';
import { getEngineerAvatarUrl } from '../lib/personaAvatars';

interface OverviewModuleProps {
  userRole: UserRole;
  userUid?: string | null;
  activeTenant: Tenant;
  onNavigateModule?: (moduleId: ModuleId) => void;
  onReplayTour?: () => void;
}

type SortField = 'detectedTimestamp' | 'severity' | 'status' | 'layer' | 'engineer' | 'title';
type SortDirection = 'asc' | 'desc';

export const OverviewModule: React.FC<OverviewModuleProps> = ({ 
  userRole, 
  userUid,
  activeTenant,
  onNavigateModule,
  onReplayTour,
}) => {
  // State for data (synced with shared store so Status Page reflects live status changes)
  const [incidents, setIncidents] = useState<IncidentRecord[]>(
    () => loadSharedOverviewIncidents(activeTenant.id) || INITIAL_INCIDENTS
  );
  const [liveWebhookIncidents, setLiveWebhookIncidents] = useState<IncidentRecord[]>([]);
  const [systemLayers, setSystemLayers] = useState<SystemLayerHealth[]>(INITIAL_SYSTEM_LAYERS);
  const [kpis, setKpis] = useState<KpiMetricItem[]>(INITIAL_KPIS);
  const [loading, setLoading] = useState(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'warning' | 'info' } | null>(null);
  const [isValueReportOpen, setIsValueReportOpen] = useState(false);

  // Filter & Search states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEnvironment, setSelectedEnvironment] = useState<InfrastructureEnvironment>('all');
  const [selectedSeverity, setSelectedSeverity] = useState<string>('all');
  const [selectedLayer, setSelectedLayer] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');

  // Sorting & reference dashboard interactive state
  const [sortField, setSortField] = useState<SortField>('detectedTimestamp');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [chartRange, setChartRange] = useState<'24h' | 'week' | 'month'>('month');
  const [analyticsRange, setAnalyticsRange] = useState<OverviewAnalyticsRange>('30d');
  const [playbookCount, setPlaybookCount] = useState<number>(() => {
    const loaded = loadSavedPlaybooks(activeTenant.id);
    return loaded.length > 0 ? loaded.length : auth.currentUser ? 0 : 4;
  });
  const [sopsCount, setSopsCount] = useState<number>(() => {
    const loaded = loadPersistedSOPs(activeTenant.id);
    return loaded ? loaded.length : auth.currentUser ? 0 : INITIAL_STRUCTURED_SOPS.length;
  });
  const [remediationsTick, setRemediationsTick] = useState(0);
  const [responderPage, setResponderPage] = useState(0);
  const [showTableFilters, setShowTableFilters] = useState(false);

  const [personaCfg, setPersonaCfg] = useState(() => getEffectivePersonaConfig(userRole));
  const [onboardingProg, setOnboardingProg] = useState(() => loadUserOnboardingProgress(userUid));

  useEffect(() => {
    setPersonaCfg(getEffectivePersonaConfig(userRole));
    setOnboardingProg(loadUserOnboardingProgress(userUid));
  }, [userRole, userUid]);

  useEffect(() => {
    const syncCounts = () => {
      const pbs = loadSavedPlaybooks(activeTenant.id);
      setPlaybookCount(pbs.length);
      const sops = loadPersistedSOPs(activeTenant.id);
      if (sops) setSopsCount(sops.length);
    };
    syncCounts();
    const onRemUpdated = () => setRemediationsTick((t) => t + 1);
    const onOnboardingUpdated = () => {
      setPersonaCfg(getEffectivePersonaConfig(userRole));
      setOnboardingProg(loadUserOnboardingProgress(userUid));
    };
    window.addEventListener(PLAYBOOKS_UPDATED_EVENT, syncCounts);
    window.addEventListener(SOPS_UPDATED_EVENT, syncCounts);
    window.addEventListener(REMEDIATIONS_UPDATED_EVENT, onRemUpdated);
    window.addEventListener(ONBOARDING_UPDATED_EVENT, onOnboardingUpdated);
    window.addEventListener('storage', syncCounts);
    return () => {
      window.removeEventListener(PLAYBOOKS_UPDATED_EVENT, syncCounts);
      window.removeEventListener(SOPS_UPDATED_EVENT, syncCounts);
      window.removeEventListener(REMEDIATIONS_UPDATED_EVENT, onRemUpdated);
      window.removeEventListener(ONBOARDING_UPDATED_EVENT, onOnboardingUpdated);
      window.removeEventListener('storage', syncCounts);
    };
  }, [activeTenant.id, userRole, userUid]);

  const widgets = personaCfg.visibleDashboardWidgets;
  const completedChecklistCount = (onboardingProg.completedChecklistIds[userRole] || []).filter((id) =>
    personaCfg.checklist.some((c) => c.id === id)
  ).length;
  const showTipBanner =
    personaCfg.contextualTip && !onboardingProg.dismissedTipIds.includes(personaCfg.contextualTip.id);

  const liveRemediations = useMemo(
    () => loadPersistedRemediationRuns(activeTenant.id) || (auth.currentUser ? [] : INITIAL_REMEDIATION_ACTIONS),
    [activeTenant.id, incidents, remediationsTick]
  );

  // RBAC checks
  const roleDef = ROLE_DEFINITIONS[userRole];
  const isViewer = userRole === 'viewer';
  const canApprove = roleDef?.canApproveHighRisk || canPerformAction(userRole, 'remediation', 'approve');
  const canRemediate = canPerformAction(userRole, 'remediation', 'write');

  // Seed once per tenant and listen to tenant-scoped Firestore collections
  useEffect(() => {
    if (!auth.currentUser) {
      setIncidents(loadSharedOverviewIncidents(activeTenant.id) || INITIAL_INCIDENTS);
      setSystemLayers(INITIAL_SYSTEM_LAYERS);
      setKpis(INITIAL_KPIS);
      setLoading(false);
      return;
    }

    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    setLoading(true);
    (async () => {
      try {
        await ensureOverviewSeeded(activeTenant.id);
        if (cancelled) return;
        unsubscribe = subscribeOverviewData(activeTenant.id, {
          onIncidents: (list) => {
            setIncidents(list);
            saveSharedOverviewIncidents(activeTenant.id, list);
            setLoading(false);
          },
          onSystemLayers: (list) => {
            setSystemLayers(list);
          },
          onKpis: (list) => {
            setKpis(list);
          },
        });
      } catch (err) {
        console.warn('Overview Firestore subscription fallback:', err);
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [activeTenant.id]);

  // Subscribe to live webhook alerts so newly ingested Shadow Mode alerts surface immediately on Overview
  useEffect(() => {
    return subscribeLiveWebhookAlerts(activeTenant.id, (alerts) => {
      setLiveWebhookIncidents(alerts.map(liveAlertToIncidentRecord));
    });
  }, [activeTenant.id]);

  const combinedIncidents = useMemo(() => {
    const byId = new Map<string, IncidentRecord>();
    for (const item of [...liveWebhookIncidents, ...incidents]) {
      if (!byId.has(item.id)) {
        byId.set(item.id, item);
      }
    }
    return Array.from(byId.values());
  }, [liveWebhookIncidents, incidents]);

  // Handle Sort Toggle
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Severity rank helper for sorting
  const severityRank: Record<IncidentSeverity, number> = {
    disaster: 4,
    critical: 3,
    warning: 2,
    info: 1
  };

  // Status rank helper for sorting
  const statusRank: Record<IncidentStatus, number> = {
    pending_approval: 5,
    detecting: 4,
    analyzing: 3,
    auto_healing: 2,
    investigating: 1,
    healed: 0
  };

  const environmentCounts = useMemo(() => {
    const onPrem = combinedIncidents.filter((inc) => inc.environment === 'on_prem').length;
    const cloud = combinedIncidents.length - onPrem;
    return { all: combinedIncidents.length, on_prem: onPrem, public_cloud: cloud };
  }, [combinedIncidents]);

  // Filtered & Sorted Incidents
  const filteredAndSortedIncidents = useMemo(() => {
    return combinedIncidents
      .filter((inc) => {
        const incEnv = inc.environment === 'on_prem' ? 'on_prem' : 'public_cloud';
        if (selectedEnvironment !== 'all' && incEnv !== selectedEnvironment) {
          return false;
        }
        // Search filter
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchesTitle = inc.title.toLowerCase().includes(q);
          const matchesId = inc.id.toLowerCase().includes(q);
          const matchesService = inc.service.toLowerCase().includes(q);
          const matchesEngineer = inc.assignedEngineer?.name.toLowerCase().includes(q);
          const matchesCluster = inc.cluster.toLowerCase().includes(q);
          const matchesSite = (inc.siteLabel || '').toLowerCase().includes(q);
          if (!matchesTitle && !matchesId && !matchesService && !matchesEngineer && !matchesCluster && !matchesSite) {
            return false;
          }
        }
        // Severity filter
        if (selectedSeverity !== 'all' && inc.severity !== selectedSeverity) {
          return false;
        }
        // Layer filter
        if (selectedLayer !== 'all' && inc.layer !== selectedLayer) {
          return false;
        }
        // Status filter
        if (selectedStatus !== 'all' && inc.status !== selectedStatus) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        let comp = 0;
        switch (sortField) {
          case 'detectedTimestamp':
            comp = (a.detectedTimestamp || 0) - (b.detectedTimestamp || 0);
            break;
          case 'severity':
            comp = (severityRank[a.severity] || 0) - (severityRank[b.severity] || 0);
            break;
          case 'status':
            comp = (statusRank[a.status] || 0) - (statusRank[b.status] || 0);
            break;
          case 'layer':
            comp = a.layer.localeCompare(b.layer);
            break;
          case 'engineer':
            comp = (a.assignedEngineer?.name || '').localeCompare(b.assignedEngineer?.name || '');
            break;
          case 'title':
            comp = a.title.localeCompare(b.title);
            break;
          default:
            comp = 0;
        }
        return sortDirection === 'asc' ? comp : -comp;
      });
  }, [combinedIncidents, selectedEnvironment, searchQuery, selectedSeverity, selectedLayer, selectedStatus, sortField, sortDirection]);

  // Synchronize Cost Saved KPI with dynamic FinOps module state
  const displayedKpis = useMemo(() => {
    const finopsSummary = getStoredFinOpsSummary(activeTenant.id);
    return kpis.map(kpi => {
      if (kpi.id === 'kpi-cost-saved') {
        const savedK = (finopsSummary.savingsToDate / 1000).toFixed(1);
        const targetK = (finopsSummary.monthlyCostSavedTarget / 1000).toFixed(1);
        return {
          ...kpi,
          value: `$${savedK}K`,
          targetLabel: `Monthly Goal: $${targetK}K`,
          progressPercent: finopsSummary.costSavedProgressPercent,
          targetModule: 'finops' as ModuleId
        };
      }
      return kpi;
    });
  }, [kpis, activeTenant.id]);

  // Handle Approve High-Risk Remediation
  const handleApprove = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isViewer) {
      setNotification({
        message: 'Access Denied: Viewers have read-only privileges.',
        type: 'warning'
      });
      setTimeout(() => setNotification(null), 4000);
      return;
    }

    if (!canApprove) {
      setNotification({
        message: `Action Denied: Your role (${roleDef?.name || userRole}) cannot approve high-risk playbooks. Approver or Super Admin role required.`,
        type: 'warning'
      });
      setTimeout(() => setNotification(null), 5000);
      return;
    }

    const actorName = roleDef?.name || userRole;
    const result = await approveIncidentRemediation(id, actorName, activeTenant.id);
    if (!result.ok) {
      setNotification({
        message: result.conflict
          ? `Already actioned: ${result.message}`
          : result.message || 'Approval failed due to a network error. Please retry.',
        type: 'warning'
      });
      if (result.conflict) {
        setIncidents((prev) => {
          const next = prev.map((inc) =>
            inc.id === id ? { ...inc, status: 'healed' as const, healProgress: 100, resolvedTimestamp: inc.resolvedTimestamp || Date.now(), resolvedAt: inc.resolvedAt || new Date().toISOString() } : inc
          );
          saveSharedOverviewIncidents(activeTenant.id, next);
          return next;
        });
      }
      setTimeout(() => setNotification(null), 5500);
      return;
    }

    setIncidents((prev) => {
      const next = prev.map((inc) => {
        if (inc.id === id) {
          return {
            ...inc,
            status: 'healed' as const,
            healProgress: 100,
            resolvedTimestamp: Date.now(),
            resolvedAt: new Date().toISOString(),
            actionTaken: `High-risk dynamic partition rebalance approved by ${actorName} and executed with 0% dropped packets.`,
            timeSaved: '35m MTTR saved',
          };
        }
        return inc;
      });
      saveSharedOverviewIncidents(activeTenant.id, next);
      return next;
    });

    setNotification({
      message: `Approval Confirmed: High-risk playbook for ${id} executed autonomously.`,
      type: 'success'
    });
    setTimeout(() => setNotification(null), 5000);
  };

  // Handle drill down to module
  const handleDrillDown = (targetModule: ModuleId) => {
    if (isViewer) {
      setNotification({
        message: 'Viewer Mode: Drill-down navigation is restricted to operator roles.',
        type: 'info'
      });
      setTimeout(() => setNotification(null), 3000);
      return;
    }
    if (onNavigateModule) {
      onNavigateModule(targetModule);
    }
  };

  // Layer Icon Resolver
  const getLayerIcon = (layer: MonitoringLayer) => {
    switch (layer) {
      case 'Network': return <Network className="w-3.5 h-3.5" />;
      case 'Operating System':
      case 'OS': return <Cpu className="w-3.5 h-3.5" />;
      case 'Application':
      case 'Application & Middleware': return <Layers className="w-3.5 h-3.5" />;
      case 'Compute': return <Server className="w-3.5 h-3.5" />;
      case 'Database': return <Database className="w-3.5 h-3.5" />;
      case 'User Interface': return <Laptop className="w-3.5 h-3.5" />;
      case 'AI Workloads':
      case 'AI / LLM Workloads': return <Bot className="w-3.5 h-3.5" />;
      case 'Cloud Infrastructure': return <Server className="w-3.5 h-3.5" />;
      default: return <Activity className="w-3.5 h-3.5" />;
    }
  };

  // KPI Icon Resolver
  const getKpiIcon = (iconName: string) => {
    switch (iconName) {
      case 'server':
        return (
          <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Server className="w-4 h-4" />
          </div>
        );
      case 'database':
        return (
          <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <Database className="w-4 h-4" />
          </div>
        );
      case 'clock':
        return (
          <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <Clock className="w-4 h-4" />
          </div>
        );
      case 'alert-triangle':
        return (
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <AlertTriangle className="w-4 h-4" />
          </div>
        );
      case 'zap':
        return (
          <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
            <Zap className="w-4 h-4" />
          </div>
        );
      case 'dollar-sign':
        return (
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <DollarSign className="w-4 h-4" />
          </div>
        );
      case 'cpu':
        return (
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Cpu className="w-4 h-4" />
          </div>
        );
      case 'shield':
        return (
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Shield className="w-4 h-4" />
          </div>
        );
      case 'activity':
        return (
          <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
            <Activity className="w-4 h-4" />
          </div>
        );
      default:
        return (
          <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-white">
            <Activity className="w-4 h-4" />
          </div>
        );
    }
  };

  // Chart datasets derived from real range selection
  const trendData: TrendDatum[] = useMemo(() => {
    if (chartRange === '24h') {
      return [
        { label: '00:00', value: 184, delta: '-8.2% noise' },
        { label: '04:00', value: 142, delta: '-11.4% noise' },
        { label: '08:00', value: 268, delta: '+4.6% volume' },
        { label: '12:00', value: 312, delta: '94.2% cut' },
        { label: '16:00', value: 245, delta: '-14.8% MTTR' },
        { label: '20:00', value: 198, delta: '-19.2% MTTR' },
      ];
    }
    if (chartRange === 'week') {
      return [
        { label: 'Mon', value: 1420, delta: '+6.1% auto-healed' },
        { label: 'Tue', value: 1680, delta: '+9.4% auto-healed' },
        { label: 'Wed', value: 1590, delta: '+11.2% auto-healed' },
        { label: 'Thu', value: 1890, delta: '+14.8% auto-healed' },
        { label: 'Fri', value: 2140, delta: '+17.5% auto-healed' },
        { label: 'Sat', value: 1320, delta: '+19.2% auto-healed' },
        { label: 'Sun', value: 1490, delta: '+21.0% auto-healed' },
      ];
    }
    return [
      { label: 'Dec 1', value: 3820, delta: '+5.2% vs baseline' },
      { label: 'Dec 5', value: 4290, delta: '+7.8% vs baseline' },
      { label: 'Dec 8', value: 3960, delta: '+6.1% vs baseline' },
      { label: 'Dec 12', value: 4880, delta: '+11.4% vs baseline' },
      { label: 'Dec 15', value: 4620, delta: '+10.2% vs baseline' },
      { label: 'Dec 19', value: 5490, delta: '+15.1% vs baseline' },
      { label: 'Dec 22', value: 5180, delta: '+13.8% vs baseline' },
      { label: 'Dec 26', value: 6040, delta: '+18.4% vs baseline' },
      { label: 'Dec 29', value: 5890, delta: '+19.2% vs baseline' },
    ];
  }, [chartRange]);

  // Repeatable MiniCard responders built from real ALL_ENGINEERS pool
  const responderCards = useMemo(() => {
    const avatarPool: AvatarItem[] = ALL_ENGINEERS.map((eng) => ({
      id: eng.id,
      name: eng.name,
      initials: eng.initials,
      imageUrl: getEngineerAvatarUrl(eng.id, eng.role),
      colorClass: eng.avatarColor,
      role: eng.role,
    }));
    const dotCycle: ('primary' | 'amber' | 'success' | 'violet')[] = [
      'primary',
      'amber',
      'success',
      'violet',
    ];
    return [
      {
        title: 'RDS Recovery Agent',
        metric: '42 alerts collapsed',
        delta: '+18.4% faster MTTR',
        dotColor: dotCycle[0],
        avatars: avatarPool.slice(0, 3),
        overflowCount: 6,
        target: 'remediation' as ModuleId,
      },
      {
        title: 'On-Call Core SRE',
        metric: `${activeTenant.onPremSites ?? 3} sites · ${activeTenant.clusterCount} clusters`,
        delta: '99.98% SLA target',
        dotColor: dotCycle[1],
        avatars: avatarPool.slice(1, 4),
        overflowCount: 4,
        target: 'on_call' as ModuleId,
      },
      {
        title: 'SLM Alert Router',
        metric: '94.2% noise reduction',
        delta: '+12.8% token savings',
        dotColor: dotCycle[2],
        avatars: avatarPool.slice(2, 5),
        overflowCount: 3,
        target: 'correlation' as ModuleId,
      },
      {
        title: 'Living SOP Engine',
        metric: '3 active runbooks',
        delta: 'Live drift checks on',
        dotColor: dotCycle[3],
        avatars: avatarPool.slice(0, 3),
        overflowCount: 5,
        target: 'knowledge_base' as ModuleId,
      },
    ];
  }, [activeTenant.onPremSites, activeTenant.clusterCount]);

  const visibleResponders = responderCards.slice(responderPage * 2, responderPage * 2 + 2);
  const totalResponderPages = Math.ceil(responderCards.length / 2);

  const activeFilterCount =
    (selectedEnvironment !== 'all' ? 1 : 0) +
    (selectedSeverity !== 'all' ? 1 : 0) +
    (selectedLayer !== 'all' ? 1 : 0) +
    (selectedStatus !== 'all' ? 1 : 0);

  const mapIncidentStatusTone = (status: IncidentStatus): { tone: ConsoleStatusTone; label: string } => {
    switch (status) {
      case 'healed':
        return { tone: 'healthy', label: 'Resolved' };
      case 'pending_approval':
        return { tone: 'pending', label: 'Pending' };
      case 'auto_healing':
        return { tone: 'info', label: 'Healing' };
      case 'investigating':
        return { tone: 'ai', label: 'Correlating' };
      default:
        return { tone: 'warning', label: status.replace(/_/g, ' ') };
    }
  };

  return (
    <div className="space-y-6">
      {/* RBAC Viewer Notice */}
      {isViewer && (
        <ConsoleCard padding="sm" className="flex items-center justify-between gap-3 text-[13px] text-[var(--hx-text-secondary)]">
          <div className="flex items-center gap-2.5">
            <Eye className="w-4 h-4 text-[var(--hx-accent-primary)] shrink-0" />
            <span>
              <strong className="text-[var(--hx-text-primary)]">Viewer mode active:</strong> Read-only preview of fleet telemetry and incidents.
            </span>
          </div>
          <ConsoleStatusBadge tone="neutral" label="Read only" />
        </ConsoleCard>
      )}

      {/* Action Notification Toast */}
      {notification && (
        <ConsoleCard
          padding="sm"
          className={`flex items-center justify-between gap-3 text-[13px] ${
            notification.type === 'success'
              ? 'border-[var(--status-success-border)] text-[var(--status-success)]'
              : notification.type === 'warning'
              ? 'border-[var(--status-warning-border)] text-[var(--status-warning)]'
              : 'border-[var(--status-info-border)] text-[var(--status-info)]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="font-medium">{notification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="p-1 rounded-full hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </ConsoleCard>
      )}

      {/* Onboarding Progress Strip & Role-Specific Contextual Tip */}
      {widgets.onboarding_widget && completedChecklistCount < personaCfg.checklist.length && (
        <OnboardingProgressStrip
          personaLabel={personaCfg.personaLabel}
          accentHex={personaCfg.accentHex}
          completedCount={completedChecklistCount}
          totalCount={personaCfg.checklist.length}
          onOpenOnboarding={(modId) => onNavigateModule?.(modId)}
          onReplayTour={() => onReplayTour?.()}
        />
      )}

      {showTipBanner && (
        <ContextualTipBanner
          tipId={personaCfg.contextualTip.id}
          title={personaCfg.contextualTip.title}
          message={personaCfg.contextualTip.message}
          accentHex={personaCfg.accentHex}
          ctaLabel={personaCfg.contextualTip.ctaLabel}
          onCtaClick={() => onNavigateModule?.(personaCfg.contextualTip.targetModule)}
          onReplayTour={onReplayTour}
          onDismiss={(id) => {
            dismissContextualTip(id, userUid);
            setOnboardingProg(loadUserOnboardingProgress(userUid));
          }}
        />
      )}

      {/* ================================================================== */}
      {/* 1. EXECUTIVE KPI CARDS & INTERCONNECTED ANALYTICS DASHBOARD        */}
      {/* ================================================================== */}
      <OverviewAnalyticsPanel
        totalSopsCount={sopsCount}
        playbookCount={playbookCount}
        incidents={combinedIncidents}
        liveWebhookCount={liveWebhookIncidents.length}
        remediations={liveRemediations}
        systemLayers={systemLayers}
        analyticsRange={analyticsRange}
        onRangeChange={setAnalyticsRange}
        onNavigateModule={onNavigateModule}
        isViewer={isViewer}
        showKpis={widgets.kpis}
        showCharts={widgets.analytics_charts}
      />

      {/* ================================================================== */}
      {/* 2. FLEET TELEMETRY & TOP AGENTS SIDE-BY-SIDE                       */}
      {/* ================================================================== */}
      {(widgets.fleet_telemetry || widgets.top_agents) && (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {widgets.fleet_telemetry && (
        <ConsoleCard className={`${widgets.top_agents ? 'xl:col-span-7' : 'xl:col-span-12'} flex flex-col gap-5`}>
          <ConsoleCardHeader
            title="Fleet Telemetry"
            subtitle={`${activeTenant.onPremSites ?? 3} on-prem sites · ${activeTenant.clusterCount} cloud clusters`}
            action={
              <select
                aria-label="Filter telemetry environment"
                value={selectedEnvironment}
                onChange={(e) => setSelectedEnvironment(e.target.value as InfrastructureEnvironment)}
                className="h-9 px-3 rounded-[12px] bg-[var(--hx-surface-raised)] border border-[var(--hx-border)] text-[12px] font-medium text-[var(--hx-text-primary)] cursor-pointer focus:outline-none"
              >
                <option value="all">All Fleet</option>
                <option value="on_prem">On-Premises</option>
                <option value="public_cloud">Public Cloud</option>
              </select>
            }
          />

          <div className="flex-1 flex flex-col justify-between rounded-[18px] p-4 bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] space-y-4">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-[var(--hx-text-muted)]">Noise reduced</span>
              <span className="font-semibold text-[var(--hx-text-primary)] tabular-nums">94.2% avg</span>
            </div>

            <PillToggle
              fullWidth
              size="sm"
              ariaLabel="Telemetry time range"
              value={chartRange}
              onChange={setChartRange}
              options={[
                { id: '24h', label: '24h' },
                { id: 'week', label: 'Week' },
                { id: 'month', label: 'Month' },
              ]}
            />

            <TrendChart
              data={trendData}
              height={170}
              accent="primary"
              gradientId="overview-fleet-trend"
            />

            <div className="flex items-end justify-between gap-2 pt-1">
              <div className="flex items-baseline gap-1">
                <span className="text-[28px] font-bold tracking-[-0.03em] text-[var(--hx-accent-primary)] leading-none">+</span>
                <span className="text-[28px] font-bold tracking-[-0.03em] text-[var(--hx-text-primary)] tabular-nums leading-none">
                  19.23
                </span>
                <span className="text-[14px] font-semibold text-[var(--hx-text-muted)]">%</span>
              </div>
              <div className="text-right leading-tight">
                <div className="text-[11px] text-[var(--hx-text-dim)]">Autonomous MTTR</div>
                <div className="text-[12px] font-medium text-[var(--hx-text-secondary)]">
                  -38m avg saved
                </div>
              </div>
            </div>
          </div>
        </ConsoleCard>
        )}

        {widgets.top_agents && (
        <ConsoleCard className={`${widgets.fleet_telemetry ? 'xl:col-span-5' : 'xl:col-span-12'} flex flex-col justify-between gap-4`}>
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-0.5">
              <h2 className="text-[16px] font-semibold text-[var(--hx-text-primary)]">
                Top Agents &amp; Responders
              </h2>
              <p className="text-[12px] text-[var(--hx-text-muted)]">
                Active autonomous agents and on-call engineering squads.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[12px] text-[var(--hx-text-dim)] tabular-nums">
                {String(responderPage + 1).padStart(2, '0')} of {String(totalResponderPages).padStart(2, '0')}
              </span>
              <button
                type="button"
                aria-label="Previous responders"
                disabled={responderPage === 0}
                onClick={() => setResponderPage((p) => Math.max(0, p - 1))}
                className="w-8 h-8 rounded-full bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] flex items-center justify-center text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] disabled:opacity-35 cursor-pointer"
              >
                <ChevronUp className="w-3.5 h-3.5 -rotate-90" />
              </button>
              <button
                type="button"
                aria-label="Next responders"
                disabled={responderPage >= totalResponderPages - 1}
                onClick={() => setResponderPage((p) => Math.min(totalResponderPages - 1, p + 1))}
                className="w-8 h-8 rounded-full bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] flex items-center justify-center text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] disabled:opacity-35 cursor-pointer"
              >
                <ChevronDown className="w-3.5 h-3.5 -rotate-90" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 content-start">
            {visibleResponders.map((card) => (
              <MiniCard
                key={card.title}
                dotColor={card.dotColor}
                title={card.title}
                metric={card.metric}
                delta={card.delta}
                avatars={card.avatars}
                overflowCount={card.overflowCount}
                onAction={() => handleDrillDown(card.target)}
              />
            ))}
          </div>
        </ConsoleCard>
        )}
      </div>
      )}

      {/* PILOT CHECKLIST (compact, non-intrusive) */}
      <PilotActivationBanner
        activeTenant={activeTenant}
        userRole={userRole}
        liveWebhookCount={liveWebhookIncidents.length}
        onNavigateModule={onNavigateModule}
        onOpenValueReport={() => setIsValueReportOpen(true)}
      />

      {/* ================================================================== */}
      {/* ACTIVE INCIDENTS DATA TABLE (Reference "Popular Campaigns" Style)  */}
      {/* ================================================================== */}
      {widgets.active_incidents && (
      <ConsoleCard className="space-y-5">
        <ConsoleCardHeader
          title="Active Incidents"
          subtitle={`${filteredAndSortedIncidents.length} correlated signals across hybrid and cloud infrastructure`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                id="overview-filters-toggle"
                aria-expanded={showTableFilters}
                onClick={() => setShowTableFilters((v) => !v)}
                className={`h-9 px-3.5 rounded-full border text-[12px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                  showTableFilters || activeFilterCount > 0
                    ? 'bg-[var(--hx-accent-primary-soft)] border-[var(--border-brand)] text-[var(--hx-accent-primary)]'
                    : 'bg-[var(--hx-surface-inset)] border-[var(--hx-border)] text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
              </button>

              {!isViewer && (
                <button
                  type="button"
                  id="overview-value-report-cta"
                  onClick={() => setIsValueReportOpen(true)}
                  className="h-9 px-4 rounded-full bg-[var(--hx-surface-raised)] hover:bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-[12px] font-medium text-[var(--hx-text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FileBarChart2 className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
                  <span>Value Report</span>
                </button>
              )}
            </div>
          }
        />

        {/* Collapsed-by-default Filter Drawer */}
        {showTableFilters && (
          <div className="rounded-[16px] p-4 bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] flex flex-col lg:flex-row lg:items-center gap-3">
            <PillToggle
              size="sm"
              ariaLabel="Environment filter"
              value={selectedEnvironment}
              onChange={setSelectedEnvironment}
              options={[
                { id: 'all', label: 'All Fleet', count: environmentCounts.all },
                { id: 'on_prem', label: 'On-Prem', count: environmentCounts.on_prem },
                { id: 'public_cloud', label: 'Cloud', count: environmentCounts.public_cloud },
              ]}
            />

            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--hx-text-dim)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search incidents, sites, services…"
                className="w-full h-9 pl-9 pr-8 rounded-full bg-[var(--hx-surface)] border border-[var(--hx-border)] text-[12px] text-[var(--hx-text-primary)] placeholder-[var(--hx-text-dim)] focus:outline-none focus:border-[var(--border-brand)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--hx-text-dim)] hover:text-[var(--hx-text-primary)] text-xs cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedSeverity}
                onChange={(e) => setSelectedSeverity(e.target.value)}
                className="h-9 px-3 rounded-full bg-[var(--hx-surface)] border border-[var(--hx-border)] text-[12px] text-[var(--hx-text-primary)] cursor-pointer"
              >
                <option value="all">All Severities</option>
                <option value="critical">Critical</option>
                <option value="disaster">Disaster</option>
                <option value="warning">Warning</option>
                <option value="info">Info</option>
              </select>

              <select
                value={selectedLayer}
                onChange={(e) => setSelectedLayer(e.target.value)}
                className="h-9 px-3 rounded-full bg-[var(--hx-surface)] border border-[var(--hx-border)] text-[12px] text-[var(--hx-text-primary)] cursor-pointer"
              >
                <option value="all">All Layers</option>
                <option value="Network">Network</option>
                <option value="Operating System">Operating System</option>
                <option value="Application & Middleware">Application</option>
                <option value="Compute">Compute</option>
                <option value="Database">Database</option>
                <option value="AI / LLM Workloads">AI / LLM</option>
              </select>
            </div>
          </div>
        )}

        <ConsoleDataTable
          headers={[
            { label: 'Incident' },
            { label: 'Owner' },
            { label: 'Detected' },
            { label: 'Environment' },
            { label: 'Severity' },
            { label: 'Status' },
            { label: 'Action', align: 'right' },
          ]}
          isEmpty={filteredAndSortedIncidents.length === 0}
          emptyMessage="No incidents match the selected filters."
        >
          {filteredAndSortedIncidents.map((inc) => {
            const eng = inc.assignedEngineer;
            const st = mapIncidentStatusTone(inc.status);
            const sevTone: ConsoleStatusTone =
              inc.severity === 'critical' || inc.severity === 'disaster'
                ? 'critical'
                : inc.severity === 'warning'
                ? 'warning'
                : 'info';

            return (
              <tr
                key={inc.id}
                id={`incident-row-${inc.id}`}
                onClick={() => handleDrillDown('correlation')}
                className="hover:bg-[var(--hx-surface-raised)]/60 transition-colors cursor-pointer group"
              >
                <td className="py-4 px-3 max-w-[320px]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-[12px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] flex items-center justify-center text-[var(--hx-accent-primary)] shrink-0">
                      {getLayerIcon(inc.layer)}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-semibold text-[var(--hx-text-primary)] truncate group-hover:text-[var(--hx-accent-primary)] transition-colors">
                          {inc.title}
                        </span>
                        {inc.isSeeded && <DataSourceBadge source="demo" compact />}
                      </div>
                      <div className="text-[12px] text-[var(--hx-text-dim)] truncate font-mono">
                        {inc.id} · {inc.service}
                      </div>
                    </div>
                  </div>
                </td>

                <td className="py-4 px-3 whitespace-nowrap">
                  <div className="flex items-center gap-2.5">
                    <PersonaAvatar
                      engineerId={eng?.id}
                      name={eng?.name || 'On-Call'}
                      size="xs"
                      className="w-7 h-7"
                    />
                    <span className="text-[13px] text-[var(--hx-text-secondary)]">
                      {eng?.name || 'On-Call'}
                    </span>
                  </div>
                </td>

                <td className="py-4 px-3 whitespace-nowrap text-[12px] text-[var(--hx-text-muted)] tabular-nums font-mono">
                  {inc.detectedTimeRelative}
                </td>

                <td className="py-4 px-3 whitespace-nowrap text-[12px] font-medium">
                  <span
                    className={
                      inc.environment === 'on_prem'
                        ? 'text-[var(--hx-accent-secondary)]'
                        : 'text-[var(--hx-accent-primary)]'
                    }
                  >
                    {inc.environment === 'on_prem' ? 'On-Premises' : 'Public Cloud'}
                  </span>
                </td>

                <td className="py-4 px-3 whitespace-nowrap">
                  <ConsoleStatusBadge
                    tone={sevTone}
                    label={inc.severity.charAt(0).toUpperCase() + inc.severity.slice(1)}
                  />
                </td>

                <td className="py-4 px-3 whitespace-nowrap">
                  <ConsoleStatusBadge tone={st.tone} label={st.label} />
                </td>

                <td className="py-4 px-3 text-right whitespace-nowrap">
                  {inc.status === 'pending_approval' && !isViewer ? (
                    <button
                      type="button"
                      id={`approve-btn-${inc.id}`}
                      onClick={(e) => handleApprove(inc.id, e)}
                      className={`h-9 px-4 rounded-full text-[12px] font-semibold transition-all cursor-pointer ${
                        canApprove
                          ? 'bg-[var(--hx-accent-secondary)] text-[#0A1020] hover:opacity-90'
                          : 'bg-[var(--hx-surface-inset)] text-[var(--hx-text-muted)] border border-[var(--hx-border)]'
                      }`}
                    >
                      {canApprove ? 'Approve' : 'Locked'}
                    </button>
                  ) : isViewer ? (
                    <span className="text-[12px] text-[var(--hx-text-dim)]">Read only</span>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDrillDown('remediation');
                      }}
                      className="h-9 px-4 rounded-full text-[12px] font-semibold bg-[var(--hx-text-primary)] text-[var(--hx-bg)] hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      Investigate
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </ConsoleDataTable>

        <div className="pt-3 border-t border-[var(--hx-border)] flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-[var(--hx-text-muted)]">
          <span>
            Showing <strong className="text-[var(--hx-text-primary)] tabular-nums">{filteredAndSortedIncidents.length}</strong> of{' '}
            <strong className="text-[var(--hx-text-primary)] tabular-nums">{combinedIncidents.length}</strong> fleet events
          </span>
          {!isViewer && (
            <button
              type="button"
              onClick={() => handleDrillDown('remediation')}
              className="inline-flex items-center gap-1 font-semibold text-[var(--hx-accent-primary)] hover:opacity-85 cursor-pointer"
            >
              <span>Open Remediation Hub</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </ConsoleCard>
      )}

      {/* ================================================================== */}
      {/* MONITORING LAYERS HEALTH MATRIX                                    */}
      {/* ================================================================== */}
      {widgets.monitoring_layers && (
      <ConsoleCard className="space-y-5">
        <ConsoleCardHeader
          title="Monitoring Layers"
          subtitle="Click any infrastructure layer to inspect traces and telemetry"
          action={<DataSourceBadge source={auth.currentUser ? 'live' : 'demo'} compact />}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {systemLayers.map((layer) => {
            const isHealthy = layer.status === 'healthy';
            const isDegraded = layer.status === 'degraded';
            const tone: ConsoleStatusTone = isHealthy ? 'healthy' : isDegraded ? 'warning' : 'critical';
            return (
              <button
                type="button"
                key={layer.id}
                id={`layer-pill-${layer.id}`}
                onClick={() => handleDrillDown(layer.layer === 'AI Workloads' ? 'ai_governance' : 'observability')}
                className="text-left p-5 rounded-[16px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] hover:border-[var(--border-brand)] transition-colors space-y-3 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--hx-text-primary)] truncate">
                    <span className="text-[var(--hx-accent-primary)]">{getLayerIcon(layer.layer)}</span>
                    <span className="truncate">{layer.layer}</span>
                  </div>
                  <ConsoleStatusBadge
                    tone={tone}
                    label={layer.status.charAt(0).toUpperCase() + layer.status.slice(1)}
                  />
                </div>
                <div className="flex items-end justify-between gap-2">
                  <span className="text-[12px] text-[var(--hx-text-muted)] line-clamp-1">{layer.description}</span>
                  <span className="text-[14px] font-bold text-[var(--hx-text-primary)] tabular-nums shrink-0">
                    {layer.uptimePercent}%
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </ConsoleCard>
      )}

      <PilotValueReportModal
        isOpen={isValueReportOpen}
        activeTenant={activeTenant}
        liveWebhookCount={liveWebhookIncidents.length}
        resolvedIncidentsCount={incidents.filter((i) => i.status === 'healed').length}
        onClose={() => setIsValueReportOpen(false)}
      />
    </div>
  );
};
