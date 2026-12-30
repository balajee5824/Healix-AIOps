import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  GitMerge,
  Search,
  Filter,
  Layers,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Zap,
  ArrowRight,
  Shield,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Eye,
  Edit3,
  Check,
  X,
  ChevronDown,
  ChevronRight,
  Sparkles,
  RefreshCw,
  Cpu,
  Server,
  Network,
  Laptop,
  Bot,
  Activity,
  BarChart2,
  FileCode,
  Sliders,
  ExternalLink,
  Flame,
  HelpCircle,
  Plus,
  Play,
  ArrowUpRight,
  Fingerprint,
  TrendingDown,
  Info,
  Calendar,
  AlertOctagon,
  Timer,
  Columns,
  Maximize2,
  Minimize2,
  ChevronLeft,
  LayoutGrid,
  Cloud
} from 'lucide-react';
import {
  UserRole,
  Tenant,
  CorrelatedIncident,
  CorrelatedIncidentStatus,
  KnownPattern,
  SlaPolicyEntry,
  ObservabilityLayer,
  IncidentSeverity,
  TimelineEvent,
  ModuleId,
  AWSLifecycleStageId
} from '../types';
import {
  INITIAL_CORRELATED_INCIDENTS,
  INITIAL_KNOWN_PATTERNS,
  INITIAL_SLA_POLICIES,
  canModifyIncidentStatus,
  canEditSlaPolicies,
  initializeCorrelationData,
  updateCorrelatedIncidentStatus,
  updateSlaPolicy,
  addKnownPattern
} from '../lib/correlationData';
import { ROLE_DEFINITIONS } from '../lib/rbac';
import { auth, db, collection, query, where, limit, onSnapshot } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/overviewData';
import { IncidentDetailView } from './IncidentDetailView';
import { ImmuneGatePanel } from './correlation/ImmuneGatePanel';
import { AIIncidentIntelligenceModule } from './AIIncidentIntelligenceModule';
import { ObservabilityModule } from './ObservabilityModule';
import {
  liveAlertToCorrelatedIncident,
  subscribeLiveWebhookAlerts,
} from '../lib/liveWebhookAlerts';
import {
  loadSharedCorrelationIncidents,
  saveSharedCorrelationIncidents,
  SHARED_INCIDENTS_EVENT,
} from '../lib/statusPageData';
import { buildCorrelationExplanation } from '../lib/correlationExplain';
import { estimateIncidentCost, formatUSD } from '../lib/costAttribution';
import {
  loadBoolPref,
  saveBoolPref,
  loadCardDensityPref,
  saveCardDensityPref,
  CardDensityMode,
} from '../lib/uiPreferences';
import { getPostmortemForIncident, POSTMORTEM_UPDATED_EVENT } from '../lib/postmortemData';
import { DataSourceBadge } from './ui/DataSourceBadge';
import { SeverityBadge, LayerBadge } from './ui/SemanticBadges';
import { ConsoleCard, ConsoleCardHeader, StatCard, PillToggle } from './ui/ConsoleSystem';

export type CorrelationTabType =
  | 'incidents'
  | 'ai_router'
  | 'patterns'
  | 'sla_matrix'
  | 'immune_gate'
  | 'telemetry';

interface CorrelationModuleProps {
  userRole: UserRole;
  activeTenant: Tenant;
  onNavigateModule?: (moduleId: ModuleId) => void;
  initialTab?: CorrelationTabType;
  initialSelectedIncidentId?: string;
}

export const CorrelationModule: React.FC<CorrelationModuleProps> = ({
  userRole,
  activeTenant,
  onNavigateModule,
  initialTab = 'incidents',
  initialSelectedIncidentId,
}) => {
  // RBAC permissions
  const canModifyStatus = canModifyIncidentStatus(userRole);
  const canEditSla = canEditSlaPolicies(userRole);
  const roleDef = ROLE_DEFINITIONS[userRole];

  // Tab & View Mode State
  const [activeTab, setActiveTab] = useState<CorrelationTabType>(initialTab);
  const [viewMode, setViewMode] = useState<'grid' | 'split' | 'expanded'>('grid');

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Data States — hydrated from Firestore when authenticated; preview localStorage only when unauthenticated
  const [baseIncidents, setBaseIncidents] = useState<CorrelatedIncident[]>(() =>
    auth.currentUser ? [] : (loadSharedCorrelationIncidents(activeTenant.id) || INITIAL_CORRELATED_INCIDENTS)
  );
  const [liveWebhookIncidents, setLiveWebhookIncidents] = useState<CorrelatedIncident[]>([]);
  const incidents = useMemo<CorrelatedIncident[]>(() => {
    const existingIds = new Set(baseIncidents.map((i) => i.id));
    return [...baseIncidents, ...liveWebhookIncidents.filter((i) => !existingIds.has(i.id))];
  }, [liveWebhookIncidents, baseIncidents]);
  const setIncidents = setBaseIncidents;
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>(
    initialSelectedIncidentId || INITIAL_CORRELATED_INCIDENTS[0]?.id || ''
  );

  useEffect(() => {
    if (initialSelectedIncidentId) {
      setSelectedIncidentId(initialSelectedIncidentId);
      setActiveTab('incidents');
      setViewMode((prev) => (prev === 'grid' ? 'split' : prev));
    }
  }, [initialSelectedIncidentId]);

  // Keep synchronized across tenant switches and live webhook/status updates (demo/preview mode)
  useEffect(() => {
    if (!auth.currentUser) {
      setBaseIncidents(loadSharedCorrelationIncidents(activeTenant.id) || INITIAL_CORRELATED_INCIDENTS);
    } else {
      setBaseIncidents([]);
    }
  }, [activeTenant.id]);

  useEffect(() => {
    const onSharedUpdate = (ev: Event) => {
      if (auth.currentUser) return;
      const detail = (ev as CustomEvent<{ tenantId?: string }>).detail;
      if (!detail?.tenantId || detail.tenantId === activeTenant.id) {
        const stored = loadSharedCorrelationIncidents(activeTenant.id);
        if (stored && stored.length > 0) setBaseIncidents(stored);
      }
    };
    window.addEventListener(SHARED_INCIDENTS_EVENT, onSharedUpdate);
    return () => window.removeEventListener(SHARED_INCIDENTS_EVENT, onSharedUpdate);
  }, [activeTenant.id]);

  useEffect(() => {
    return subscribeLiveWebhookAlerts(activeTenant.id, (alerts) => {
      setLiveWebhookIncidents(alerts.map(liveAlertToCorrelatedIncident));
    });
  }, [activeTenant.id]);

  const [knownPatterns, setKnownPatterns] = useState<KnownPattern[]>(() =>
    auth.currentUser ? [] : INITIAL_KNOWN_PATTERNS
  );
  const [slaPolicies, setSlaPolicies] = useState<SlaPolicyEntry[]>(() =>
    auth.currentUser ? [] : INITIAL_SLA_POLICIES
  );
  const [loading, setLoading] = useState(false);

  // Per-user UI preferences (Part C #11, #13, #14)
  const userPrefScope = auth.currentUser?.email || userRole;
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [layerFilter, setLayerFilter] = useState<string>('all');
  const [showFilters, setShowFilters] = useState<boolean>(() =>
    loadBoolPref('correlation_filters_open', userPrefScope, false)
  );
  const [cardDensity, setCardDensity] = useState<CardDensityMode>(() =>
    loadCardDensityPref('correlation_cards', userPrefScope, 'condensed')
  );
  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});
  const [explainOpenIds, setExplainOpenIds] = useState<Record<string, boolean>>({});
  const [moreViewsOpen, setMoreViewsOpen] = useState(false);
  const [postmortemVersionTick, setPostmortemVersionTick] = useState(0);

  useEffect(() => {
    const onPmUpdate = () => setPostmortemVersionTick((t) => t + 1);
    window.addEventListener(POSTMORTEM_UPDATED_EVENT, onPmUpdate);
    return () => window.removeEventListener(POSTMORTEM_UPDATED_EVENT, onPmUpdate);
  }, []);

  const toggleFilters = () => {
    setShowFilters((prev) => {
      const next = !prev;
      saveBoolPref('correlation_filters_open', userPrefScope, next);
      return next;
    });
  };

  const changeCardDensity = (next: CardDensityMode) => {
    setCardDensity(next);
    saveCardDensityPref('correlation_cards', userPrefScope, next);
  };

  const toggleCardExpanded = (id: string) => {
    setExpandedCardIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleExplainOpen = (id: string) => {
    setExplainOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Explicit AI Correlation backend call error & retry state
  const [isRunningAiCorrelation, setIsRunningAiCorrelation] = useState(false);
  const [correlationError, setCorrelationError] = useState<string | null>(null);

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (severityFilter !== 'all' ? 1 : 0) +
    (layerFilter !== 'all' ? 1 : 0);

  const handleRunAiCorrelation = async () => {
    setCorrelationError(null);
    setIsRunningAiCorrelation(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    try {
      const topIncidents = incidents.slice(0, 3).map((i) => ({
        id: i.id,
        title: i.title,
        layer: i.layer,
        severity: i.severity,
      }));
      const payload = JSON.stringify({
        module: 'correlation',
        role: userRole,
        tenant: activeTenant.name,
        query: `Synthesize root causes across ${topIncidents.map((i) => `${i.id}: ${i.title}`).join('; ')}`,
      });
      let resp = await fetch('/api/ai/diagnostics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        signal: controller.signal,
      });
      if (resp.status === 401 && auth.currentUser) {
        try {
          const freshToken = await auth.currentUser.getIdToken(true);
          resp = await fetch('/api/ai/diagnostics', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${freshToken}`,
            },
            body: payload,
            signal: controller.signal,
          });
        } catch {
          // Surface inline error below rather than force-logging out during active work
        }
      }
      if (resp.status === 401) {
        throw new Error('Authorization check could not be verified for this AI diagnostics request. Please retry.');
      }
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data?.error || `Correlation backend returned HTTP ${resp.status}.`);
      }
      const data = await resp.json();
      setToast({
        message: data?.analysis || 'AI correlation refresh completed successfully.',
        type: 'success',
      });
      setTimeout(() => setToast(null), 5000);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setCorrelationError('Correlation request timed out after 12 seconds. Check backend availability and retry.');
      } else {
        setCorrelationError(err?.message || 'Unable to reach the Gemini correlation backend. Please retry.');
      }
    } finally {
      window.clearTimeout(timer);
      setIsRunningAiCorrelation(false);
    }
  };

  // SLA Edit Modal / State (Tenant Admin)
  const [editingSla, setEditingSla] = useState<SlaPolicyEntry | null>(null);
  const [slaFormResponse, setSlaFormResponse] = useState('');
  const [slaFormResolution, setSlaFormResolution] = useState('');
  const [slaFormGracePeriod, setSlaFormGracePeriod] = useState('');
  const [slaFormEscalation, setSlaFormEscalation] = useState('');
  const [isSavingSla, setIsSavingSla] = useState(false);

  // New Pattern Modal State
  const [isAddPatternModalOpen, setIsAddPatternModalOpen] = useState(false);
  const [newPatternName, setNewPatternName] = useState('');
  const [newPatternLayer, setNewPatternLayer] = useState<ObservabilityLayer>('Application/Middleware');
  const [newPatternRootCause, setNewPatternRootCause] = useState('');
  const [newPatternSeverity, setNewPatternSeverity] = useState<IncidentSeverity>('warning');
  const [newPatternRunbook, setNewPatternRunbook] = useState('');
  const [newPatternTags, setNewPatternTags] = useState('');

  // Notification Toast
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'warning' | 'info' } | null>(null);

  // Sync with Firestore
  useEffect(() => {
    let cancelled = false;
    let unsubIncidents: (() => void) | undefined;
    let unsubPatterns: (() => void) | undefined;
    let unsubSla: (() => void) | undefined;

    async function syncFirestore() {
      if (!auth.currentUser) {
        setKnownPatterns(INITIAL_KNOWN_PATTERNS);
        setSlaPolicies(INITIAL_SLA_POLICIES);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        await initializeCorrelationData(activeTenant.id);
        if (cancelled) return;

        // 1. Incidents Listener (tenant-scoped)
        unsubIncidents = onSnapshot(
          query(
            collection(db, 'correlated_incidents'),
            where('tenantId', '==', activeTenant.id),
            limit(50)
          ),
          (snapshot) => {
            const list: CorrelatedIncident[] = [];
            snapshot.forEach((d) => list.push(d.data() as CorrelatedIncident));
            list.sort((a, b) => (b.detectedTimestamp || 0) - (a.detectedTimestamp || 0));
            setIncidents(list);
            if (list.length > 0) {
              saveSharedCorrelationIncidents(activeTenant.id, list);
            }
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'correlated_incidents')
        );

        // 2. Known Patterns Listener (tenant-scoped)
        unsubPatterns = onSnapshot(
          query(
            collection(db, 'known_patterns'),
            where('tenantId', '==', activeTenant.id),
            limit(50)
          ),
          (snapshot) => {
            const list: KnownPattern[] = [];
            snapshot.forEach((d) => list.push(d.data() as KnownPattern));
            setKnownPatterns(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'known_patterns')
        );

        // 3. SLA Matrix Listener (tenant-scoped)
        unsubSla = onSnapshot(
          query(
            collection(db, 'sla_matrix'),
            where('tenantId', '==', activeTenant.id),
            limit(50)
          ),
          (snapshot) => {
            const list: SlaPolicyEntry[] = [];
            snapshot.forEach((d) => list.push(d.data() as SlaPolicyEntry));
            setSlaPolicies(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'sla_matrix')
        );
      } catch (err) {
        console.warn('Firestore correlation listener error:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void syncFirestore();

    return () => {
      cancelled = true;
      if (unsubIncidents) unsubIncidents();
      if (unsubPatterns) unsubPatterns();
      if (unsubSla) unsubSla();
    };
  }, [activeTenant.id]);

  // Selected incident object
  const selectedIncident = useMemo(() => {
    return incidents.find(inc => inc.id === selectedIncidentId) || incidents[0];
  }, [incidents, selectedIncidentId]);

  // Total raw alerts deduplicated
  const totalRawAlerts = useMemo(() => {
    return incidents.reduce((acc, inc) => acc + (inc.correlatedAlertsCount || 0), 0);
  }, [incidents]);

  // Filtered incidents
  const filteredIncidents = useMemo(() => {
    return incidents.filter(inc => {
      if (statusFilter !== 'all' && inc.status !== statusFilter) return false;
      if (severityFilter !== 'all' && inc.severity !== severityFilter) return false;
      if (layerFilter !== 'all' && inc.layer !== layerFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = inc.title.toLowerCase().includes(q);
        const matchesCluster = inc.cluster?.toLowerCase().includes(q);
        const matchesServices = inc.affectedServices?.some(s => s.toLowerCase().includes(q));
        const matchesRoot = inc.rootCauseSummary?.toLowerCase().includes(q);
        if (!matchesTitle && !matchesCluster && !matchesServices && !matchesRoot) return false;
      }
      return true;
    });
  }, [incidents, statusFilter, severityFilter, layerFilter, searchQuery]);

  // Status Change Handler (with RBAC enforcement)
  const handleStatusChange = async (incidentId: string, newStatus: CorrelatedIncidentStatus) => {
    if (!canModifyStatus) {
      setToast({
        message: `Action Restricted: Role '${roleDef?.name || userRole}' has read-only permissions. Ops Engineer or higher required.`,
        type: 'warning'
      });
      setTimeout(() => setToast(null), 4000);
      return;
    }

    const currentInc = incidents.find(i => i.id === incidentId);
    if (!currentInc) return;

    // Create timeline update event
    const now = new Date();
    const timeStr = now.toTimeString().split(' ')[0].substring(0, 5);
    const newEvent: TimelineEvent = {
      id: `ev-${Date.now()}`,
      timestamp: timeStr,
      relativeTime: 'Just now',
      stage: 'status_updated',
      title: `Status Changed to ${newStatus.toUpperCase()}`,
      description: `Operator (${roleDef?.name || userRole}) manually transitioned incident status to ${newStatus}.`,
      source: 'Human Operator Intervention',
      status: newStatus === 'auto-resolved' ? 'success' : newStatus === 'escalated' ? 'alert' : 'info'
    };

    const updatedTimeline = [newEvent, ...(currentInc.rootCauseTimeline || [])];

    // Persist optimistic update to shared store so Status Page & FinOps update automatically
    const isResolved = newStatus === 'auto-resolved';
    const nextList = incidents.map((inc) => {
      if (inc.id === incidentId) {
        return {
          ...inc,
          status: newStatus,
          resolvedAt: isResolved ? now.toISOString() : undefined,
          resolvedTimestamp: isResolved ? now.getTime() : undefined,
          rootCauseTimeline: updatedTimeline,
        };
      }
      return inc;
    });
    setIncidents(nextList);
    saveSharedCorrelationIncidents(activeTenant.id, nextList);

    await updateCorrelatedIncidentStatus(
      incidentId,
      newStatus,
      newEvent,
      activeTenant.id,
      updatedTimeline
    );

    setToast({
      message: `Incident ${incidentId} updated to '${newStatus}'.`,
      type: 'success'
    });
    setTimeout(() => setToast(null), 3500);
  };

  // Open SLA Edit Modal (Tenant Admin)
  const handleOpenEditSla = (sla: SlaPolicyEntry) => {
    if (!canEditSla) {
      setToast({
        message: `Access Denied: Only Tenant Admins and Super Admins can modify SLA thresholds.`,
        type: 'warning'
      });
      setTimeout(() => setToast(null), 4000);
      return;
    }
    setEditingSla(sla);
    setSlaFormResponse(sla.responseSla);
    setSlaFormResolution(sla.resolutionSla);
    setSlaFormGracePeriod(sla.autoRemediationGracePeriod);
    setSlaFormEscalation(sla.escalationTarget);
  };

  // Save SLA Policy
  const handleSaveSlaPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSla) return;

    setIsSavingSla(true);
    const updates: Partial<SlaPolicyEntry> = {
      responseSla: slaFormResponse.trim() || editingSla.responseSla,
      resolutionSla: slaFormResolution.trim() || editingSla.resolutionSla,
      autoRemediationGracePeriod: slaFormGracePeriod.trim() || editingSla.autoRemediationGracePeriod,
      escalationTarget: slaFormEscalation.trim() || editingSla.escalationTarget
    };

    setSlaPolicies(prev => prev.map(s => s.id === editingSla.id ? { ...s, ...updates } : s));
    await updateSlaPolicy(editingSla.id, updates, activeTenant.id);

    setIsSavingSla(false);
    setEditingSla(null);
    setToast({
      message: `SLA policy for '${editingSla.severity.toUpperCase()}' updated successfully.`,
      type: 'success'
    });
    setTimeout(() => setToast(null), 4000);
  };

  // Save New Known Pattern
  const handleSaveNewPattern = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPatternName.trim() || !newPatternRootCause.trim()) {
      setToast({
        message: 'Please provide pattern name and root-cause description.',
        type: 'warning'
      });
      setTimeout(() => setToast(null), 3500);
      return;
    }

    const newId = `pat-${Date.now().toString(36)}`;
    const randomFp = `fp_${Math.random().toString(36).substring(2, 10)}${Math.random().toString(36).substring(2, 10)}`;
    const parsedTags = newPatternTags.split(',').map(t => t.trim()).filter(Boolean);

    const newPat: KnownPattern = {
      id: newId,
      tenantId: activeTenant.id,
      name: newPatternName.trim(),
      fingerprint: randomFp,
      layer: newPatternLayer,
      repeatCount: 1,
      firstSeen: new Date().toISOString(),
      lastSeen: 'Just now',
      typicalRootCause: newPatternRootCause.trim(),
      defaultSeverity: newPatternSeverity,
      linkedRunbookName: newPatternRunbook.trim() || undefined,
      mttrReductionMinutes: Math.floor(Math.random() * 40) + 20,
      accuracyRatePercent: 95.0,
      tags: parsedTags.length > 0 ? parsedTags : ['custom-pattern']
    };

    setKnownPatterns(prev => [newPat, ...prev]);
    await addKnownPattern(newPat);

    setIsAddPatternModalOpen(false);
    setNewPatternName('');
    setNewPatternRootCause('');
    setNewPatternRunbook('');
    setNewPatternTags('');
    setToast({
      message: `Fingerprint '${newPat.name}' added to Known Patterns library.`,
      type: 'success'
    });
    setTimeout(() => setToast(null), 4000);
  };

  // Severity Pill Helper (distinct sharp uppercase Severity family badge)
  const renderSeverityPill = (severity: IncidentSeverity) => (
    <SeverityBadge severity={severity} />
  );

  // Status Pill / Interactive Selector Helper
  const renderStatusPill = (incident: CorrelatedIncident) => {
    const status = incident.status;

    let badgeStyle = '';
    let icon = <Activity className="w-3 h-3" />;
    let label = status as string;

    switch (status) {
      case 'new':
        badgeStyle = 'bg-blue-500/20 text-blue-300 border-blue-500/40';
        icon = <Sparkles className="w-3 h-3 text-blue-400" />;
        label = 'New';
        break;
      case 'investigating':
        badgeStyle = 'bg-amber-500/20 text-amber-300 border-amber-500/40';
        icon = <Search className="w-3 h-3 text-amber-400" />;
        label = 'Investigating';
        break;
      case 'auto-resolved':
        badgeStyle = 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
        icon = <CheckCircle2 className="w-3 h-3 text-emerald-400" />;
        label = 'Auto-Resolved';
        break;
      case 'escalated':
        badgeStyle = 'bg-rose-500/25 text-rose-300 border-rose-500/50';
        icon = <ShieldAlert className="w-3 h-3 text-rose-400" />;
        label = 'Escalated';
        break;
    }

    if (!canModifyStatus) {
      return (
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${badgeStyle}`}>
          {icon}
          <span>{label}</span>
          <Lock className="w-2.5 h-2.5 opacity-60 ml-0.5" />
        </span>
      );
    }

    return (
      <div className="relative inline-block" onClick={(e) => e.stopPropagation()}>
        <select
          value={status}
          onChange={(e) => handleStatusChange(incident.id, e.target.value as CorrelatedIncidentStatus)}
          className={`appearance-none cursor-pointer inline-flex items-center gap-1.5 px-3 py-1 pr-6 rounded-full text-[11px] font-semibold border ${badgeStyle} bg-[#0D0E14] focus:outline-none focus:ring-1 focus:ring-sky-400 transition-all hover:scale-105`}
        >
          <option value="new">New</option>
          <option value="investigating">Investigating</option>
          <option value="auto-resolved">Auto-Resolved</option>
          <option value="escalated">Escalated</option>
        </select>
        <ChevronDown className="w-3 h-3 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-70" />
      </div>
    );
  };

  // Mini Stepped Lifecycle Progression (Detect → Correlate → Root Cause → SOP Selection)
  const renderMiniSteppedLifecycle = (incident: CorrelatedIncident) => {
    const currentStage = incident.awsLifecycle?.currentStage || 'root_cause';
    const stageOrder: AWSLifecycleStageId[] = [
      'cloudwatch_detection',
      'correlation',
      'root_cause',
      'sop_selection',
      'agent_remediation',
      'verification'
    ];
    const currentIndex = stageOrder.indexOf(currentStage);

    const steps = [
      { id: 'cloudwatch_detection', label: 'Detect', num: 1 },
      { id: 'correlation', label: 'Correlate', num: 2 },
      { id: 'root_cause', label: 'Root Cause', num: 3 },
      { id: 'sop_selection', label: 'SOP Select', num: 4 }
    ];

    return (
      <div className={`pt-3 border-t space-y-2 ${'border-white/10'}`}>
        <div className="flex items-center justify-between text-[10px] font-mono">
          <span className={`uppercase font-bold tracking-wider ${'text-zinc-400'}`}>
            Operational Lifecycle
          </span>
          <span className="font-semibold text-sky-500 flex items-center gap-1">
            {currentIndex >= 3 ? 'Stage 4: SOP Ready' : currentIndex >= 2 ? 'Stage 3: Root Cause Isolated' : 'Stage 2: Correlating'}
          </span>
        </div>

        {/* Stepped progress indicators (Detect → Correlate → Root Cause → SOP Selection) */}
        <div className="grid grid-cols-4 gap-1.5 pt-0.5">
          {steps.map((s, idx) => {
            const isDone = currentIndex > idx;
            const isCurrent = currentIndex === idx;

            return (
              <div
                key={s.id}
                className={`relative flex flex-col items-center justify-center py-2 px-1 rounded-xl text-center transition-all border ${
                  isCurrent
                    ? 'bg-sky-600 text-white border-sky-400 shadow-md ring-1 ring-sky-400'
                    : isDone
                    ? 'bg-emerald-950/40 text-emerald-300 border-emerald-500/30'
                    : 'bg-white/[0.02] text-zinc-500 border-white/5'
                }`}
              >
                <div className="flex items-center gap-1 text-[10px] font-mono font-bold leading-none">
                  {isDone ? (
                    <span className="w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[11px] shadow-sm">
                      ✓
                    </span>
                  ) : (
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center text-[11px] ${
                        isCurrent
                          ? 'bg-white text-sky-700 font-bold shadow-sm'
                          : 'bg-white/10 text-zinc-400'
                      }`}
                    >
                      {s.num}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-bold leading-tight truncate w-full mt-1.5">
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // Layer Icon Helper
  const getLayerIcon = (layer: string, className = "w-3.5 h-3.5") => {
    if (layer.includes('Network')) return <Network className={className} />;
    if (layer.includes('Hardware')) return <Server className={className} />;
    if (layer.includes('Operating System') || layer.includes('OS')) return <Cpu className={className} />;
    if (layer.includes('Application')) return <Layers className={className} />;
    if (layer.includes('User Interface')) return <Laptop className={className} />;
    if (layer.includes('AI')) return <Bot className={className} />;
    return <Activity className={className} />;
  };

  return (
    <div className="space-y-6">
      {/* 1. REFERENCE HEADER & OVERSIZED STAT CARDS */}
      <ConsoleCard padding="lg" className="space-y-6">
        <ConsoleCardHeader
          title={
            <span className="inline-flex flex-wrap items-center gap-2.5">
              <span>Incidents &amp; Correlation</span>
              <DataSourceBadge source={auth.currentUser || liveWebhookIncidents.length > 0 ? 'live' : 'demo'} compact />
            </span>
          }
          subtitle={`Multi-signal alert deduplication, causal root-cause synthesis & pre-deploy immune gating · ${activeTenant.name}`}
          action={
            <button
              type="button"
              id="btn-run-ai-correlation"
              onClick={() => void handleRunAiCorrelation()}
              disabled={isRunningAiCorrelation}
              className="h-10 px-5 rounded-full bg-[var(--hx-text-primary)] text-[var(--hx-bg)] disabled:opacity-60 text-[13px] font-semibold flex items-center gap-2 transition-opacity hover:opacity-90 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRunningAiCorrelation ? 'animate-spin' : ''}`} />
              <span>{isRunningAiCorrelation ? 'Correlating…' : 'Run AI Synthesis'}</span>
            </button>
          }
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <StatCard
            hero
            title="Signals Collapsed"
            subtitle="Raw telemetry deduplicated into clusters"
            value={totalRawAlerts}
            delta={`${incidents.length} clusters`}
            deltaLabel="Active groups"
            deltaDirection="neutral"
            metaLeft="Cross-layer topology engine"
            metaRight="Live stream"
          />
          <StatCard
            title="Noise Reduction"
            subtitle="Automated alert storm suppression"
            value="94.2%"
            delta="+3.1%"
            deltaLabel="vs. last 30d"
            deltaDirection="up"
            metaLeft="SLM pre-filtering active"
            metaRight="Target ≥ 90%"
          />
          <StatCard
            title="Known Patterns"
            subtitle="Verified root-cause fingerprints"
            value={knownPatterns.length}
            delta="Synced"
            deltaLabel="Pattern library"
            deltaDirection="neutral"
            metaLeft="Used for instant clustering"
            metaRight="Hybrid + Cloud"
          />
        </div>
      </ConsoleCard>

      {/* Explicit Retryable Correlation Error Card */}
      {correlationError && (
        <div
          id="correlation-error-card"
          role="alert"
          className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-xs text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-semibold text-rose-300">Correlation Backend Unavailable</div>
              <p className="text-rose-200/90 leading-relaxed">{correlationError}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCorrelationError(null)}
              className="h-8 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 text-xs font-medium cursor-pointer"
            >
              Dismiss
            </button>
            <button
              type="button"
              id="btn-retry-ai-correlation"
              onClick={() => void handleRunAiCorrelation()}
              className="h-8 px-3 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      )}

      {/* RBAC Notice Banner for Viewers / Auditors */}
      {!canModifyStatus && (
        <div className="px-3.5 py-2.5 rounded-lg bg-[#07080D] border border-white/[0.08] flex items-center justify-between text-xs text-zinc-300 gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Eye className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <span>
              <strong className="text-white font-medium">{roleDef?.name || 'Read-Only'}:</strong> State changes require Ops Engineer; SLA editing requires Tenant Admin.
            </span>
          </div>
          <span className="text-[11px] font-mono text-zinc-400 shrink-0">Read Only</span>
        </div>
      )}

      {/* Notification Toast */}
      {toast && (
        <div className={`p-3.5 rounded-xl border flex items-center justify-between text-xs animate-in fade-in slide-in-from-top-2 ${
          toast.type === 'success'
            ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
            : toast.type === 'warning'
            ? 'bg-amber-500/15 border-amber-500/30 text-amber-200'
            : 'bg-sky-500/15 border-sky-500/30 text-sky-200'
        }`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="font-medium truncate">{toast.message}</span>
          </div>
          <button
            onClick={() => setToast(null)}
            className="p-1 hover:bg-white/10 rounded text-zinc-400 hover:text-white shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. SINGLE-ROW SUB-NAVIGATION PILL BAR (Part C #14) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="tablist"
            aria-label="Correlation Views"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[14px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]"
          >
            <button
              id="tab-btn-incidents"
              role="tab"
              aria-selected={activeTab === 'incidents'}
              onClick={() => { setActiveTab('incidents'); setMoreViewsOpen(false); }}
              className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'incidents'
                  ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                  : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
              }`}
            >
              <GitMerge className="w-3.5 h-3.5 text-[var(--hx-accent-primary)] shrink-0" />
              <span>Correlated Incidents</span>
              <span className="text-[11px] font-mono text-[var(--hx-text-dim)] tabular-nums">{incidents.length}</span>
            </button>

            <button
              id="tab-btn-ai-router"
              role="tab"
              aria-selected={activeTab === 'ai_router'}
              onClick={() => { setActiveTab('ai_router'); setMoreViewsOpen(false); }}
              className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'ai_router'
                  ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                  : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--hx-accent-primary)] shrink-0" />
              <span>Alert Storm &amp; SLM Router</span>
            </button>

            <button
              id="tab-btn-immune-gate"
              role="tab"
              aria-selected={activeTab === 'immune_gate'}
              onClick={() => { setActiveTab('immune_gate'); setMoreViewsOpen(false); }}
              className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'immune_gate'
                  ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                  : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--hx-success)] shrink-0" />
              <span>Pre-Deploy Immune Gate</span>
            </button>
          </div>

          {/* Secondary Views Dropdown (Patterns, SLA Matrix, Live Telemetry) */}
          <div className="relative">
            <button
              id="correlation-more-views-btn"
              type="button"
              onClick={() => setMoreViewsOpen((v) => !v)}
              className={`h-11 px-4 rounded-[14px] text-[13px] font-medium flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap border ${
                activeTab === 'patterns' || activeTab === 'sla_matrix' || activeTab === 'telemetry'
                  ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border-[var(--hx-border-strong)]'
                  : 'bg-[var(--hx-surface-inset)] text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border-[var(--hx-border)]'
              }`}
            >
              <span>
                {activeTab === 'patterns'
                  ? `Patterns (${knownPatterns.length})`
                  : activeTab === 'sla_matrix'
                  ? 'SLA Matrix'
                  : activeTab === 'telemetry'
                  ? 'Live Telemetry'
                  : 'More views'}
              </span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${moreViewsOpen ? 'rotate-180' : ''}`} />
            </button>

            {moreViewsOpen && (
              <div
                id="correlation-more-views-menu"
                className="absolute left-0 top-12 z-30 w-52 rounded-[16px] bg-[var(--hx-surface-raised)] border border-[var(--hx-border-strong)] shadow-2xl p-1.5 space-y-1"
              >
                <button
                  id="tab-btn-patterns"
                  type="button"
                  onClick={() => { setActiveTab('patterns'); setMoreViewsOpen(false); }}
                  className={`w-full px-3 py-2 rounded-[10px] text-[13px] font-medium flex items-center gap-2 cursor-pointer text-left ${
                    activeTab === 'patterns' ? 'bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)]' : 'text-[var(--hx-text-secondary)] hover:bg-[var(--hx-surface-inset)]'
                  }`}
                >
                  <Fingerprint className="w-3.5 h-3.5 shrink-0" />
                  <span>Patterns ({knownPatterns.length})</span>
                </button>
                <button
                  id="tab-btn-sla-matrix"
                  type="button"
                  onClick={() => { setActiveTab('sla_matrix'); setMoreViewsOpen(false); }}
                  className={`w-full px-3 py-2 rounded-[10px] text-[13px] font-medium flex items-center gap-2 cursor-pointer text-left ${
                    activeTab === 'sla_matrix' ? 'bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)]' : 'text-[var(--hx-text-secondary)] hover:bg-[var(--hx-surface-inset)]'
                  }`}
                >
                  <Timer className="w-3.5 h-3.5 shrink-0" />
                  <span>SLA Matrix</span>
                </button>
                <button
                  id="tab-btn-telemetry"
                  type="button"
                  onClick={() => { setActiveTab('telemetry'); setMoreViewsOpen(false); }}
                  className={`w-full px-3 py-2 rounded-[10px] text-[13px] font-medium flex items-center gap-2 cursor-pointer text-left ${
                    activeTab === 'telemetry' ? 'bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)]' : 'text-[var(--hx-text-secondary)] hover:bg-[var(--hx-surface-inset)]'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5 text-[var(--hx-accent-secondary)] shrink-0" />
                  <span>Live Telemetry</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {activeTab === 'patterns' && (
          <button
            onClick={() => setIsAddPatternModalOpen(true)}
            className="h-10 px-4 rounded-full text-[13px] font-semibold bg-[var(--hx-text-primary)] text-[var(--hx-bg)] flex items-center gap-1.5 transition-opacity hover:opacity-90 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Register Fingerprint</span>
          </button>
        )}
      </div>

      {/* 3. TAB CONTENT: CORRELATED INCIDENTS LIST & DETAIL VIEW */}
      {activeTab === 'incidents' && (
        <div className="space-y-6">
          {/* Compact Search + Collapsible Secondary Filter Bar */}
          <ConsoleCard padding="sm" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
                {/* Search */}
                <div className="relative flex-1 min-w-[200px] max-w-md">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by title, cluster, microservice, root cause..."
                    className="w-full border rounded-xl pl-9 pr-3 py-1.5 text-xs focus:outline-none focus:border-sky-500 transition-colors bg-[#0D0E14] border-white/10 text-white placeholder-zinc-500"
                  />
                </div>

                {/* Single Filters Toggle (collapsed by default, persisted per user) */}
                <button
                  type="button"
                  id="correlation-filters-toggle"
                  aria-expanded={showFilters}
                  onClick={toggleFilters}
                  className={`h-8 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    showFilters || activeFilterCount > 0
                      ? 'bg-[#006CFF]/15 border-[#006CFF]/40 text-sky-300'
                      : 'bg-[#0D0E14] border-white/10 text-zinc-300 hover:text-white'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>Filters</span>
                  {activeFilterCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-[#006CFF] text-white text-[10px] font-semibold tabular-nums">
                      {activeFilterCount}
                    </span>
                  )}
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
                </button>

                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('all');
                      setSeverityFilter('all');
                      setLayerFilter('all');
                    }}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    Clear
                  </button>
                )}
              </div>

            {/* Card Density + Layout Mode Selector & Count */}
            <div className="flex flex-wrap items-center gap-2.5">
              <PillToggle
                size="sm"
                ariaLabel="Incident card density"
                value={cardDensity}
                onChange={changeCardDensity}
                options={[
                  { id: 'condensed', label: 'Condensed' },
                  { id: 'expanded', label: 'Expanded' },
                ]}
              />

              <span className={`text-xs ${'text-zinc-400'}`}>
                Showing <strong className={'text-white'}>{filteredIncidents.length}</strong> of {incidents.length}
              </span>

              <div className={`flex items-center gap-1 border rounded-xl p-1 ${
                'bg-white/5 border-white/10'
              }`}>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title="Responsive Cards Grid Layout"
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Cards Grid</span>
                </button>

                <button
                  type="button"
                  onClick={() => setViewMode('split')}
                  title="Side-by-Side Split View"
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    viewMode === 'split'
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Columns className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Split</span>
                </button>

                <button
                  type="button"
                  onClick={() => setViewMode('expanded')}
                  title="Expanded Full-Width Investigation View"
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    viewMode === 'expanded'
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Full Focus</span>
                </button>
              </div>
            </div>
            </div>

            {showFilters && (
              <div id="correlation-filters-drawer" className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center gap-2.5">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="border rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-sky-500 cursor-pointer bg-[#0D0E14] border-white/10 text-zinc-300"
                >
                  <option value="all">All Statuses</option>
                  <option value="new">New</option>
                  <option value="investigating">Investigating</option>
                  <option value="auto-resolved">Auto-Resolved</option>
                  <option value="escalated">Escalated</option>
                </select>

                <select
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value)}
                  className="border rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-sky-500 cursor-pointer bg-[#0D0E14] border-white/10 text-zinc-300"
                >
                  <option value="all">All Severities</option>
                  <option value="disaster">Disaster (P1)</option>
                  <option value="critical">Critical (P2)</option>
                  <option value="warning">Warning (P3)</option>
                  <option value="info">Info (P4)</option>
                </select>

                <select
                  value={layerFilter}
                  onChange={(e) => setLayerFilter(e.target.value)}
                  className="border rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-sky-500 cursor-pointer bg-[#0D0E14] border-white/10 text-zinc-300"
                >
                  <option value="all">All 6 Layers</option>
                  <option value="Network">Network</option>
                  <option value="Hardware & Resources">Hardware &amp; Resources</option>
                  <option value="Operating System">Operating System</option>
                  <option value="Application/Middleware">Application/Middleware</option>
                  <option value="User Interface">User Interface</option>
                  <option value="AI/LLM Workloads">AI/LLM Workloads</option>
                </select>
              </div>
            )}
          </ConsoleCard>

          {/* ========================================================================= */}
          {/* VIEW MODE A: RESPONSIVE CARD-BASED GRID (NON-OVERLAPPING & STEPPED LIFECYCLE) */}
          {/* ========================================================================= */}
          {viewMode === 'grid' && (
            <div className="space-y-6">
              {filteredIncidents.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.98, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="p-12 text-center rounded-[20px] border bg-[var(--hx-surface)] border-[var(--hx-border)] text-[var(--hx-text-muted)]"
                >
                  <GitMerge className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm font-semibold">No correlated incidents match your filter.</p>
                </motion.div>
              ) : (
                <div
                  key={`grid-${searchQuery}-${severityFilter}-${layerFilter}-${statusFilter}`}
                  className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-start"
                >
                  {filteredIncidents.map((incident) => {
                    const isSelected = incident.id === selectedIncidentId;
                    const isCardExpanded = cardDensity === 'expanded' || Boolean(expandedCardIds[incident.id]);
                    const isExplainOpen = Boolean(explainOpenIds[incident.id]);
                    const costEstimate = estimateIncidentCost(incident, activeTenant.id);
                    const explanation = isExplainOpen ? buildCorrelationExplanation(incident) : null;
                    const linkedPm = postmortemVersionTick >= 0 ? getPostmortemForIncident(activeTenant.id, incident.id) : undefined;

                    return (
                      <div
                        key={incident.id}
                        id={`grid-incident-${incident.id}`}
                        onClick={() => {
                          setSelectedIncidentId(incident.id);
                          if (cardDensity === 'condensed') {
                            toggleCardExpanded(incident.id);
                          }
                        }}
                        className={`p-4 sm:p-5 rounded-xl border cursor-pointer flex flex-col justify-between space-y-3 relative group transition-all duration-150 ${
                          isSelected
                            ? 'bg-[#090B12] border-sky-400/70 ring-1 ring-sky-400/40'
                            : 'bg-[#07080D] border-white/[0.11] hover:border-white/[0.22] hover:bg-[#0B0D16]'
                        }`}
                      >
                        {/* Top Row: Severity, Observability Layer & Status */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {renderSeverityPill(incident.severity)}
                              <LayerBadge layer={incident.layer} />
                            </div>
                            {renderStatusPill(incident)}
                          </div>

                          {/* Data Source (strictly from incident.isSeeded) + Timestamp */}
                          <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 gap-2 min-w-0">
                            <span className="flex items-center gap-1.5 text-zinc-400 min-w-0">
                              <Cloud className="w-3 h-3 text-[#FF9900] shrink-0" />
                              <span className="truncate">{incident.cluster}</span>
                              {incident.isSeeded && <DataSourceBadge source="demo" compact />}
                            </span>
                            <span className="text-[10px] opacity-85 whitespace-nowrap shrink-0">
                              {incident.detectedAt}
                            </span>
                          </div>
                        </div>

                        {/* Title + Compact Cost / On-Call Owner Row */}
                        <div className="space-y-1.5">
                          <h3 className="healix-card-title text-white group-hover:text-sky-400 transition-colors">
                            {incident.title}
                          </h3>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                            <span className="text-zinc-300 truncate max-w-[60%]">
                              Owner: <strong className="text-white">{incident.assignedEngineer?.name || 'Unassigned'}</strong>
                            </span>
                            <span
                              title={costEstimate.formulaLabel}
                              className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 tabular-nums font-semibold"
                            >
                              Est. {formatUSD(costEstimate.totalUSD)}
                            </span>
                          </div>

                          {isCardExpanded && (
                            <>
                              <div className="flex items-center gap-1.5 text-xs font-mono min-w-0 pt-1">
                                <span className="px-2 py-0.5 rounded text-[11px] bg-white/5 text-zinc-300 truncate max-w-full">
                                  Target: {incident.affectedServices?.[0] || incident.cluster || incident.layer}
                                </span>
                              </div>
                              <p className="text-xs line-clamp-3 leading-relaxed text-zinc-400">
                                {incident.rootCauseSummary}
                              </p>
                            </>
                          )}
                        </div>

                        {/* Signal Summary + Why was this grouped? toggle */}
                        <div className="p-2.5 rounded-xl border bg-[#0D0E14] border-white/5 space-y-2 text-xs font-mono">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-sky-400 font-semibold">
                              <GitMerge className="w-3.5 h-3.5 shrink-0" />
                              <span>{incident.correlatedAlertsCount} alerts collapsed</span>
                            </div>
                            <button
                              type="button"
                              id={`btn-explain-${incident.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExplainOpen(incident.id);
                              }}
                              className="text-[11px] font-sans font-semibold text-sky-300 hover:text-sky-200 underline underline-offset-2 cursor-pointer whitespace-nowrap"
                            >
                              {isExplainOpen ? 'Hide why' : 'Why was this grouped?'}
                            </button>
                          </div>

                          {isExplainOpen && explanation && (
                            <div
                              id={`explain-panel-${incident.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="pt-2 border-t border-white/10 space-y-1.5 font-sans text-[11px]"
                            >
                              <div className="flex items-center justify-between text-zinc-300">
                                <span>Compression <strong>{explanation.compressionRatioText}</strong> · Window <strong>{explanation.windowLabel}</strong></span>
                                <span className="text-emerald-400 font-mono">{explanation.confidencePercent}% conf.</span>
                              </div>
                              {explanation.signals.map((sig, i) => (
                                <div key={i} className="p-1.5 rounded bg-white/[0.03] border border-white/[0.06] space-y-0.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-sky-300">{sig.category}</span>
                                    <span className="text-zinc-400 font-mono">{sig.weightPercent}% weight</span>
                                  </div>
                                  <div className="text-zinc-200">{sig.label}</div>
                                  <div className="text-zinc-400 font-mono text-[10px] break-words">{sig.evidence}</div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {isCardExpanded && renderMiniSteppedLifecycle(incident)}

                        {/* Card Bottom CTA Actions */}
                        <div className="pt-2 border-t border-white/5 flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedIncidentId(incident.id);
                              const el = document.getElementById('lifecycle-workbench');
                              if (el) el.scrollIntoView({ behavior: 'smooth' });
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-sky-600 text-white shadow-sm'
                                : 'bg-white/5 hover:bg-white/10 text-zinc-300'
                            }`}
                          >
                            <span>{isSelected ? 'Investigating' : 'Inspect Lifecycle'}</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>

                          <div className="flex items-center gap-1.5">
                            {incident.status === 'auto-resolved' && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedIncidentId(incident.id);
                                  setViewMode('expanded');
                                }}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 cursor-pointer whitespace-nowrap"
                              >
                                {linkedPm ? 'View Postmortem' : 'Postmortem'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedIncidentId(incident.id);
                                setViewMode('expanded');
                              }}
                              className="p-1.5 rounded-lg border text-xs transition-colors cursor-pointer border-white/10 text-zinc-400 hover:bg-white/5"
                              title="Open in Full Focus View"
                            >
                              <Maximize2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* INTEGRATED STEPPED INVESTIGATION WORKBENCH (DISPLAYED BELOW GRID) */}
              <AnimatePresence mode="wait">
                {selectedIncident && (
                  <motion.div
                    key={`lifecycle-workbench-${selectedIncident.id}`}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 12 }}
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    id="lifecycle-workbench"
                    className="pt-4 space-y-4"
                  >
                    {/* Workbench Navigation Header */}
                    <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      'bg-[#07080D] border-white/10'
                    }`}>
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-sky-600/20 border border-sky-500/40 flex items-center justify-center text-sky-400 shadow-sm shrink-0">
                          <Activity className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-mono uppercase font-bold text-sky-500">
                              Active Incident Deep-Dive
                            </span>
                            <span className="text-xs text-zinc-500 dark:text-zinc-400">•</span>
                            <span className={`text-xs font-mono ${'text-zinc-400'}`}>
                              ID: {selectedIncident.id}
                            </span>
                          </div>
                          <h2 className={`text-sm sm:text-base font-bold ${'text-white'}`}>
                            {selectedIncident.title}
                          </h2>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            const topEl = document.getElementById('tab-btn-incidents');
                            if (topEl) topEl.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                            'bg-white/5 border-white/10 text-zinc-300'
                          }`}
                        >
                          ↑ Back to Top of Grid
                        </button>

                        <button
                          type="button"
                          onClick={() => setViewMode('expanded')}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>Full Focus Mode</span>
                        </button>
                      </div>
                    </div>

                    {/* Incident Detail View with Stepped Lifecycle */}
                    <IncidentDetailView
                      incident={selectedIncident}
                      userRole={userRole}
                      tenantId={activeTenant.id}
                      tenantName={activeTenant.name}
                      canModifyStatus={canModifyStatus}
                      onStatusChange={handleStatusChange}
                      onNavigateModule={onNavigateModule}
                      isExpanded={true}
                      onToggleExpand={() => setViewMode('expanded')}
                      onBackToList={() => {
                        const topEl = document.getElementById('tab-btn-incidents');
                        if (topEl) topEl.scrollIntoView({ behavior: 'smooth' });
                      }}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW MODE B: EXPANDED FULL-WIDTH INVESTIGATION WORKSPACE */}
          {/* ========================================================================= */}
          {viewMode === 'expanded' && selectedIncident && (
            <div className="space-y-4">
              {/* Top Quick-Switcher Bar */}
              <div className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
                'bg-[#07080D] border-white/10'
              }`}>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                      'bg-white/5 hover:bg-white/10 border-white/10 text-zinc-300'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Cards Grid</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setViewMode('split')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                      'bg-white/5 hover:bg-white/10 border-white/10 text-zinc-300'
                    }`}
                  >
                    <Columns className="w-3.5 h-3.5" />
                    <span>Split View</span>
                  </button>

                  <span className={`text-xs font-mono hidden sm:inline ml-2 ${'text-zinc-400'}`}>
                    Incident {filteredIncidents.findIndex(i => i.id === selectedIncidentId) + 1} of {filteredIncidents.length}
                  </span>
                </div>

                {/* Quick Dropdown Picker & Prev/Next */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={filteredIncidents.findIndex(i => i.id === selectedIncidentId) <= 0}
                    onClick={() => {
                      const idx = filteredIncidents.findIndex(i => i.id === selectedIncidentId);
                      if (idx > 0) setSelectedIncidentId(filteredIncidents[idx - 1].id);
                    }}
                    className={`p-1.5 rounded-lg border text-xs disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer ${
                      'bg-white/5 border-white/10 text-zinc-300'
                    }`}
                    title="Previous Incident"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <select
                    value={selectedIncidentId}
                    onChange={(e) => setSelectedIncidentId(e.target.value)}
                    className={`text-xs font-semibold rounded-xl px-3 py-1.5 border max-w-[260px] sm:max-w-md truncate cursor-pointer ${
                      'bg-[#0D0E14] border-white/10 text-zinc-200'
                    }`}
                  >
                    {filteredIncidents.map(inc => (
                      <option key={inc.id} value={inc.id}>
                        [{inc.severity.toUpperCase()}] {inc.id}: {inc.title}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={filteredIncidents.findIndex(i => i.id === selectedIncidentId) >= filteredIncidents.length - 1}
                    onClick={() => {
                      const idx = filteredIncidents.findIndex(i => i.id === selectedIncidentId);
                      if (idx < filteredIncidents.length - 1) setSelectedIncidentId(filteredIncidents[idx + 1].id);
                    }}
                    className={`p-1.5 rounded-lg border text-xs disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer ${
                      'bg-white/5 border-white/10 text-zinc-300'
                    }`}
                    title="Next Incident"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Full Width Incident Detail View */}
              <IncidentDetailView
                incident={selectedIncident}
                userRole={userRole}
                tenantId={activeTenant.id}
                tenantName={activeTenant.name}
                canModifyStatus={canModifyStatus}
                onStatusChange={handleStatusChange}
                onNavigateModule={onNavigateModule}
                isExpanded={true}
                onToggleExpand={() => setViewMode('grid')}
                onBackToList={() => setViewMode('grid')}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW MODE B: BALANCED SPLIT LAYOUT (4-col list / 8-col detail) */}
          {/* ========================================================================= */}
          {viewMode === 'split' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Column: Correlated Incidents List (Comfortable 4-column span) */}
              <div className="lg:col-span-4 space-y-2.5 max-h-[920px] overflow-y-auto pr-1">
                {filteredIncidents.length === 0 ? (
                  <div className={`p-10 text-center rounded-2xl border ${
                    'bg-[#07080D] border-white/10 text-zinc-500'
                  }`}>
                    <GitMerge className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p className="text-xs font-semibold">No correlated incidents match your filter.</p>
                  </div>
                ) : (
                  filteredIncidents.map((incident) => {
                    const isSelected = incident.id === selectedIncidentId;

                    return (
                      <div
                        key={incident.id}
                        id={`incident-card-${incident.id}`}
                        onClick={() => setSelectedIncidentId(incident.id)}
                        className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-2.5 relative group ${
                          isSelected
                            ? 'bg-sky-600/15 border-sky-500/80 ring-1 ring-sky-500/50'
                            : 'bg-[#07080D] border-white/10 hover:border-white/20 hover:bg-white/[0.02]'
                        }`}
                      >
                        {/* Card Header: Badges & Status */}
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {renderSeverityPill(incident.severity)}
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase border ${
                              'bg-white/5 text-zinc-300 border-white/5'
                            }`}>
                              {getLayerIcon(incident.layer, "w-3 h-3 text-sky-500")}
                              <span>{incident.layer}</span>
                            </span>
                          </div>

                          {renderStatusPill(incident)}
                        </div>

                        {/* Title & Root Cause Snippet */}
                        <div className="space-y-1">
                          <h3 className={`text-sm font-bold leading-snug group-hover:text-sky-500 transition-colors line-clamp-2 ${
                            isSelected
                              ? 'text-white'
                              : 'text-white'
                          }`}>
                            {incident.title}
                          </h3>
                          <p className={`text-xs line-clamp-2 leading-relaxed ${
                            'text-zinc-400'
                          }`}>
                            {incident.rootCauseSummary}
                          </p>
                        </div>

                        {/* Deduplication Metric & Pattern Match */}
                        <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px] font-mono">
                          <div className="flex items-center gap-1.5 text-sky-500 font-semibold">
                            <GitMerge className="w-3.5 h-3.5 text-sky-500" />
                            <span>{incident.correlatedAlertsCount} raw alerts</span>
                          </div>

                          {incident.patternMatch && (
                            <div className="flex items-center gap-1 text-emerald-500 text-[10px] font-semibold">
                              <Sparkles className="w-3 h-3" />
                              <span>{incident.patternMatch.confidencePercent}% match</span>
                            </div>
                          )}
                        </div>

                        {/* Mini Stepped Lifecycle in Split View */}
                        {renderMiniSteppedLifecycle(incident)}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Right Column: Generous 8-Column Incident Detail View */}
              <div className="lg:col-span-8 space-y-5">
                {selectedIncident ? (
                  <IncidentDetailView
                    incident={selectedIncident}
                    userRole={userRole}
                    tenantId={activeTenant.id}
                    tenantName={activeTenant.name}
                    canModifyStatus={canModifyStatus}
                    onStatusChange={handleStatusChange}
                    onNavigateModule={onNavigateModule}
                    isExpanded={false}
                    onToggleExpand={() => setViewMode('expanded')}
                  />
                ) : (
                  <div className={`p-16 text-center rounded-2xl border ${
                    'bg-[#07080D] border-white/10 text-zinc-500'
                  }`}>
                    <Activity className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p className="text-xs">Select an incident to view the continuous AWS operational lifecycle and root-cause analysis.</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. TAB CONTENT: KNOWN PATTERNS LIBRARY */}
      {activeTab === 'patterns' && (
        <div className="space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-xl bg-[#07080D] border border-white/10">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Fingerprint className="w-4 h-4 text-sky-400" />
                <span>Incident Fingerprints & Known Patterns</span>
              </h2>
              <p className="text-xs text-zinc-400">
                Pattern recognition models automatically match incoming telemetry signatures to historical root-cause runbooks
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-sky-300 font-mono px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/20">
                {knownPatterns.length} Patterns Cataloged
              </span>
            </div>
          </div>

          {/* Patterns Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {knownPatterns.map((pattern) => (
              <div
                key={pattern.id}
                id={`pattern-card-${pattern.id}`}
                className="rounded-2xl p-5 bg-[#07080D] border border-white/10 hover:border-sky-500/40 transition-all flex flex-col justify-between space-y-4 group shadow-[0_4px_20px_rgba(0,0,0,0.3)]"
              >
                <div className="space-y-3">
                  {/* Card Top: Layer & Repeat Count */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-white/5 text-zinc-300 border border-white/10">
                      {getLayerIcon(pattern.layer, "w-3 h-3 text-sky-400")}
                      <span>{pattern.layer}</span>
                    </span>

                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-500/20 text-sky-300 border border-sky-500/35 shadow-sm">
                      <Sparkles className="w-3 h-3 text-sky-400" />
                      Seen {pattern.repeatCount} times
                    </span>
                  </div>

                  {/* Title & Root Cause */}
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-bold text-white group-hover:text-sky-200 transition-colors leading-snug">
                      {pattern.name}
                    </h3>
                    <p className="text-xs text-zinc-400 leading-relaxed line-clamp-3">
                      {pattern.typicalRootCause}
                    </p>
                  </div>

                  {/* Fingerprint Hash */}
                  <div className="p-2 rounded-lg bg-[#0D0E14] border border-white/5 font-mono text-[10px] text-zinc-400 flex items-center justify-between">
                    <span className="text-zinc-500">Signature:</span>
                    <span className="text-zinc-300 font-semibold">{pattern.fingerprint}</span>
                  </div>
                </div>

                {/* Footer Metrics & Linked Runbook */}
                <div className="space-y-2 pt-3 border-t border-white/5">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="flex items-center gap-1">
                      <TrendingDown className="w-3.5 h-3.5 text-emerald-400" />
                      <span>MTTR Saved:</span>
                    </span>
                    <span className="font-bold font-mono text-emerald-400">
                      ~{pattern.mttrReductionMinutes} mins
                    </span>
                  </div>

                  {pattern.linkedRunbookName && (
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-zinc-500">Runbook:</span>
                      <span className="text-amber-300 font-medium truncate max-w-[170px]" title={pattern.linkedRunbookName}>
                        {pattern.linkedRunbookName}
                      </span>
                    </div>
                  )}

                  {/* Tags */}
                  <div className="flex items-center gap-1 flex-wrap pt-1">
                    {pattern.tags.map((t, i) => (
                      <span key={i} className="text-[11px] px-1.5 py-0.5 rounded bg-white/5 text-zinc-400 border border-white/5">
                        #{t}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. TAB CONTENT: EDITABLE SEVERITY → PRIORITY → SLA MATRIX */}
      {activeTab === 'sla_matrix' && (
        <div className="space-y-6">
          {/* Header & RBAC Notice */}
          <div className="p-5 rounded-2xl bg-[#07080D] border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Timer className="w-4 h-4 text-sky-400" />
                <h2 className="text-base font-bold text-white">
                  Severity, Priority & SLA Target Matrix
                </h2>
              </div>
              <p className="text-xs text-zinc-400">
                Define response SLAs, resolution targets, auto-remediation grace periods, and escalation routing tiers per incident severity
              </p>
            </div>

            <div className="flex items-center gap-2">
              {canEditSla ? (
                <div className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Tenant Admin Access Enabled (Editable)</span>
                </div>
              ) : (
                <div className="px-3 py-1.5 rounded-xl bg-[#0B0D14] border border-white/[0.12] text-zinc-400 text-xs flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-zinc-500" />
                  <span>Read-Only (Requires Tenant Admin to Edit)</span>
                </div>
              )}
            </div>
          </div>

          {/* SLA Table */}
          <div className="rounded-xl bg-[#07080D] border border-white/[0.08] overflow-hidden shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#0D0E14] border-b border-white/[0.08] text-zinc-400 font-semibold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3.5 px-4 whitespace-nowrap">Severity</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Priority</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Response / Resolution</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Auto-Heal Grace</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Escalation Target</th>
                    {canEditSla && <th className="py-3.5 px-4 text-right whitespace-nowrap">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {slaPolicies.map((policy) => (
                    <tr key={policy.id} className="hover:bg-white/[0.03] transition-colors">
                      {/* Severity */}
                      <td className="py-3.5 px-4 max-w-[230px] align-top">
                        <div className="space-y-1 min-w-0">
                          {renderSeverityPill(policy.severity)}
                          <p
                            className="text-[11px] text-zinc-400 truncate"
                            title={policy.description}
                          >
                            {policy.description}
                          </p>
                        </div>
                      </td>

                      {/* Priority */}
                      <td className="py-3.5 px-4 whitespace-nowrap align-top">
                        <span className={`font-mono font-semibold text-xs ${
                          policy.priority === 'P1'
                            ? 'text-rose-300'
                            : policy.priority === 'P2'
                            ? 'text-red-300'
                            : policy.priority === 'P3'
                            ? 'text-amber-300'
                            : 'text-blue-300'
                        }`}>
                          {policy.priorityLabel}
                        </span>
                      </td>

                      {/* Response & Resolution SLA */}
                      <td className="py-3.5 px-4 whitespace-nowrap align-top tabular-nums">
                        <div className="font-semibold text-white font-mono flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          <span>{policy.responseSla}</span>
                        </div>
                        <div className="text-[11px] text-zinc-500 font-mono mt-0.5">
                          Resolve: {policy.resolutionSla}
                        </div>
                      </td>

                      {/* Auto-Remediation Grace Period */}
                      <td className="py-3.5 px-4 whitespace-nowrap align-top tabular-nums">
                        <span className="text-zinc-300 font-mono text-xs">
                          {policy.autoRemediationGracePeriod}
                        </span>
                      </td>

                      {/* Escalation Target */}
                      <td className="py-3.5 px-4 max-w-[200px] text-zinc-300 align-top">
                        <span className="font-medium block truncate" title={policy.escalationTarget}>
                          {policy.escalationTarget}
                        </span>
                      </td>

                      {/* Admin Edit Action */}
                      {canEditSla && (
                        <td className="py-3.5 px-4 text-right whitespace-nowrap align-top">
                          <button
                            onClick={() => handleOpenEditSla(policy)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-white/[0.04] hover:bg-sky-500/20 text-zinc-300 hover:text-white border border-white/10 inline-flex items-center gap-1.5 transition-colors cursor-pointer ml-auto whitespace-nowrap shrink-0"
                          >
                            <Edit3 className="w-3 h-3 text-sky-400 shrink-0" />
                            <span>Configure</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 5.5 TAB CONTENT: PRE-DEPLOY IMMUNE SYSTEM */}
      {activeTab === 'immune_gate' && (
        <ImmuneGatePanel
          tenant={activeTenant}
          userRole={userRole}
          canApproveOverride={canEditSla || userRole === 'approver'}
          onInspectIncident={(incId) => {
            const match = incidents.find((i) => i.id.toLowerCase() === incId.toLowerCase());
            if (match) {
              setSelectedIncidentId(match.id);
              setViewMode('expanded');
            }
            setActiveTab('incidents');
          }}
          onNotify={(message, type = 'info') => {
            setToast({ message, type: type === 'error' ? 'warning' : type });
            setTimeout(() => setToast(null), 4000);
          }}
        />
      )}

      {/* 5.6 TAB CONTENT: EMBEDDED ALERT STORM & SLM MODEL ROUTER */}
      {activeTab === 'ai_router' && (
        <AIIncidentIntelligenceModule
          embedded={true}
          tenantId={activeTenant.id}
          onNavigateToModule={onNavigateModule}
        />
      )}

      {/* 5.7 TAB CONTENT: EMBEDDED LIVE TELEMETRY */}
      {activeTab === 'telemetry' && (
        <ObservabilityModule
          userRole={userRole}
          activeTenant={activeTenant}
          onNavigateModule={onNavigateModule}
        />
      )}

      {/* 6. EDIT SLA POLICY MODAL (Tenant Admin) */}
      {editingSla && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-lg rounded-2xl bg-[#07080D] border border-white/15 p-6 shadow-[0_16px_48px_rgba(0,0,0,0.8)] relative space-y-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#3B82F6] to-[#006CFF] flex items-center justify-center text-white">
                  <Timer className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    Configure SLA Policy: {editingSla.severity.toUpperCase()} ({editingSla.priority})
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Tenant Admin SLA parameter overrides for {activeTenant.name}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEditingSla(null)}
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSlaPolicy} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Response SLA Target
                  </label>
                  <input
                    type="text"
                    required
                    value={slaFormResponse}
                    onChange={(e) => setSlaFormResponse(e.target.value)}
                    placeholder="e.g., 15 mins or 1 hour"
                    className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500/50"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Resolution SLA Target
                  </label>
                  <input
                    type="text"
                    required
                    value={slaFormResolution}
                    onChange={(e) => setSlaFormResolution(e.target.value)}
                    placeholder="e.g., 4 hours or 12 hours"
                    className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500/50"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Auto-Remediation Grace Period
                </label>
                <input
                  type="text"
                  required
                  value={slaFormGracePeriod}
                  onChange={(e) => setSlaFormGracePeriod(e.target.value)}
                  placeholder="e.g., Immediate (0s), 5 mins, 30 mins"
                  className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500/50"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Escalation Target / On-Call Bridge
                </label>
                <input
                  type="text"
                  required
                  value={slaFormEscalation}
                  onChange={(e) => setSlaFormEscalation(e.target.value)}
                  placeholder="e.g., Incident Commander & Exec Bridge"
                  className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500/50"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingSla(null)}
                  className="px-4 py-2 rounded-full text-xs font-medium text-zinc-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingSla}
                  className="px-5 py-2 rounded-full text-xs font-bold bg-gradient-to-r from-[#3B82F6] to-[#006CFF] hover:from-[#2563EB] hover:to-[#6D28D9] text-white shadow-md cursor-pointer disabled:opacity-50"
                >
                  {isSavingSla ? 'Saving...' : 'Save SLA Thresholds'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. REGISTER NEW FINGERPRINT MODAL */}
      {isAddPatternModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-lg rounded-2xl bg-[#07080D] border border-white/15 p-6 shadow-[0_16px_48px_rgba(0,0,0,0.8)] relative space-y-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-sky-600/30 border border-sky-500/40 flex items-center justify-center text-sky-300">
                  <Fingerprint className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    Register Known Incident Pattern
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Add learned telemetry fingerprint to pattern recognition catalog
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddPatternModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNewPattern} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Pattern / Incident Name
                </label>
                <input
                  type="text"
                  required
                  value={newPatternName}
                  onChange={(e) => setNewPatternName(e.target.value)}
                  placeholder="e.g., Redis cluster split-brain on network flap"
                  className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500/50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Monitoring Layer
                  </label>
                  <select
                    value={newPatternLayer}
                    onChange={(e) => setNewPatternLayer(e.target.value as ObservabilityLayer)}
                    className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500/50 cursor-pointer"
                  >
                    <option value="Network">Network</option>
                    <option value="Hardware & Resources">Hardware & Resources</option>
                    <option value="Operating System">Operating System</option>
                    <option value="Application/Middleware">Application/Middleware</option>
                    <option value="User Interface">User Interface</option>
                    <option value="AI/LLM Workloads">AI/LLM Workloads</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Default Severity
                  </label>
                  <select
                    value={newPatternSeverity}
                    onChange={(e) => setNewPatternSeverity(e.target.value as IncidentSeverity)}
                    className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500/50 cursor-pointer"
                  >
                    <option value="warning">Warning (P3)</option>
                    <option value="critical">Critical (P2)</option>
                    <option value="disaster">Disaster (P1)</option>
                    <option value="info">Info (P4)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Typical Root Cause Description
                </label>
                <textarea
                  rows={3}
                  required
                  value={newPatternRootCause}
                  onChange={(e) => setNewPatternRootCause(e.target.value)}
                  placeholder="Describe the underlying causal mechanism (e.g., node disk pressure due to unrotated audit logs)..."
                  className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500/50"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Linked Runbook (Optional)
                </label>
                <input
                  type="text"
                  value={newPatternRunbook}
                  onChange={(e) => setNewPatternRunbook(e.target.value)}
                  placeholder="e.g., Redis Cluster Failover & Quorum Recovery"
                  className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500/50"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Tags (Comma separated)
                </label>
                <input
                  type="text"
                  value={newPatternTags}
                  onChange={(e) => setNewPatternTags(e.target.value)}
                  placeholder="e.g., redis, cluster, split-brain, network"
                  className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500/50"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsAddPatternModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-medium text-zinc-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full text-xs font-bold bg-gradient-to-r from-[#3B82F6] to-[#006CFF] hover:from-[#2563EB] hover:to-[#6D28D9] text-white shadow-md cursor-pointer"
                >
                  Save Fingerprint
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
