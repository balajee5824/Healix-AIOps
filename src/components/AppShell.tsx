import React, { Suspense, useState } from 'react';
import { 
  Sparkles, 
  Activity, 
  Layers, 
  Zap, 
  ShieldCheck, 
  BookOpen, 
  Building2, 
  Network, 
  FileCheck, 
  DollarSign, 
  Settings as SettingsIcon,
  ChevronDown,
  ChevronLeft,
  Bell,
  LogOut,
  User,
  Shield,
  Search,
  Check,
  ChevronRight,
  Menu,
  X,
  Lock,
  RefreshCw,
  ExternalLink,
  Compass,
  CalendarClock,
  Globe,
  GraduationCap,
  GitBranch,
  Terminal
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ModuleId, UserRole } from '../types';
import { ROLE_DEFINITIONS, checkModuleAccess, canAccessFinOpsModule } from '../lib/rbac';
import { ModulePlaceholder } from './ModulePlaceholder';
import { BreadcrumbNav } from './BreadcrumbNav';
import type { CorrelationTabType } from './CorrelationModule';
import { Z_INDEX } from '../lib/layers';
import { GeminiChatbotWidget, ChatbotIncidentOption } from './chat/GeminiChatbotWidget';
import { CommandPalette } from './CommandPalette';
import { PlatformTourOverlay } from './tour/PlatformTourOverlay';
import { TOUR_STORAGE_KEY } from '../lib/platformTourData';
import {
  ONBOARDING_UPDATED_EVENT,
  getEffectivePersonaConfig,
  incrementTourReplayCount,
  loadUserOnboardingProgress,
  subscribePersonaConfigs,
  subscribeUserOnboardingProgress,
} from '../lib/onboardingData';
import { ensureAllTenantDomainsSeeded } from '../lib/tenantBootstrapSeed';
import { lazyNamed, clearChunkReloadGuard } from '../lib/lazyWithRetry';
import { OverviewModule } from './OverviewModule';
import { PersonaAvatar } from './ui/PersonaAvatar';
import {
  auth,
  db,
  collection,
  limit,
  onSnapshot,
  query,
  where,
  handleFirestoreError,
  OperationType
} from '../lib/firebase';

const NAV_STATE_KEY = 'healix_nav_state_v1';
const VALID_MODULES: ModuleId[] = [
  'overview',
  'decision_engine',
  'correlation',
  'remediation',
  'on_call',
  'status_page',
  'ai_governance',
  'knowledge_base',
  'integrations',
  'onboarding',
  'settings',
  'multi_tenant',
  'api_explorer',
];

function readSavedNavState(): {
  activeModule: ModuleId;
  correlationTab: CorrelationTabType;
  governanceTab: 'guardrails' | 'audit' | 'finops';
} {
  const defaults: {
    activeModule: ModuleId;
    correlationTab: CorrelationTabType;
    governanceTab: 'guardrails' | 'audit' | 'finops';
  } = {
    activeModule: 'overview',
    correlationTab: 'incidents',
    governanceTab: 'guardrails',
  };
  try {
    const raw = window.sessionStorage.getItem(NAV_STATE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const mod =
      typeof parsed.activeModule === 'string' && VALID_MODULES.includes(parsed.activeModule as ModuleId)
        ? (parsed.activeModule as ModuleId)
        : 'overview';
    const cTab =
      parsed.correlationTab === 'incidents' ||
      parsed.correlationTab === 'ai_router' ||
      parsed.correlationTab === 'patterns' ||
      parsed.correlationTab === 'sla_matrix' ||
      parsed.correlationTab === 'immune_gate' ||
      parsed.correlationTab === 'telemetry'
        ? parsed.correlationTab
        : 'incidents';
    const gTab =
      parsed.governanceTab === 'guardrails' ||
      parsed.governanceTab === 'audit' ||
      parsed.governanceTab === 'finops'
        ? parsed.governanceTab
        : 'guardrails';
    return { activeModule: mod, correlationTab: cTab, governanceTab: gTab };
  } catch {
    return defaults;
  }
}

interface SystemAlertItem {
  id: string;
  title: string;
  desc: string;
  time: string;
  sortKey: number;
  type: 'warning' | 'success' | 'info';
  targetModule: ModuleId;
}

function formatRelativeAlertTime(raw: unknown): { label: string; sortKey: number } {
  let ms = 0;
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) ms = parsed;
  } else if (typeof raw === 'number' && Number.isFinite(raw)) {
    ms = raw;
  } else if (raw && typeof (raw as { toMillis?: () => number }).toMillis === 'function') {
    ms = (raw as { toMillis: () => number }).toMillis();
  }
  if (!ms) return { label: 'Recent', sortKey: 0 };
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return { label: 'Just now', sortKey: ms };
  if (diffSec < 3600) return { label: `${Math.floor(diffSec / 60)}m ago`, sortKey: ms };
  if (diffSec < 86400) return { label: `${Math.floor(diffSec / 3600)}h ago`, sortKey: ms };
  return { label: `${Math.floor(diffSec / 86400)}d ago`, sortKey: ms };
}

const DecisionEngineModule = lazyNamed(() => import('./DecisionEngineModule'), 'DecisionEngineModule');
const CorrelationModule = lazyNamed(() => import('./CorrelationModule'), 'CorrelationModule');
const RemediationModule = lazyNamed(() => import('./RemediationModule'), 'RemediationModule');
const AIGovernanceModule = lazyNamed(() => import('./AIGovernanceModule'), 'AIGovernanceModule');
const KnowledgeBaseModule = lazyNamed(() => import('./KnowledgeBaseModule'), 'KnowledgeBaseModule');
const MultiTenantModule = lazyNamed(() => import('./MultiTenantModule'), 'MultiTenantModule');
const IntegrationsModule = lazyNamed(() => import('./IntegrationsModule'), 'IntegrationsModule');
const AuditComplianceModule = lazyNamed(() => import('./AuditComplianceModule'), 'AuditComplianceModule');
const FinOpsModule = lazyNamed(() => import('./FinOpsModule'), 'FinOpsModule');
const SettingsModule = lazyNamed(() => import('./SettingsModule'), 'SettingsModule');
const OnCallModule = lazyNamed(() => import('./OnCallModule'), 'OnCallModule');
const StatusPageModule = lazyNamed(() => import('./StatusPageModule'), 'StatusPageModule');
const OnboardingModule = lazyNamed(() => import('./OnboardingModule'), 'OnboardingModule');
const ApiExplorerModule = lazyNamed(() => import('./ApiExplorerModule'), 'ApiExplorerModule');

export const AppShell: React.FC = () => {
  const { 
    userProfile, 
    activeTenant, 
    tenants, 
    switchTenant, 
    simulateRole, 
    isSimulatedRole, 
    logout 
  } = useAuth();

  const initialNavState = React.useMemo(() => readSavedNavState(), []);
  const [activeModule, setActiveModule] = useState<ModuleId>(initialNavState.activeModule);
  const [correlationTab, setCorrelationTab] = useState<CorrelationTabType>(initialNavState.correlationTab);
  const [focusIncidentId, setFocusIncidentId] = useState<string | undefined>(undefined);
  const [governanceTab, setGovernanceTab] = useState<'guardrails' | 'audit' | 'finops'>(initialNavState.governanceTab);
  const [isCopilotDrawerOpen, setIsCopilotDrawerOpen] = useState(false);
  const [historyTrail, setHistoryTrail] = useState<ModuleId[]>(() =>
    initialNavState.activeModule === 'overview'
      ? ['overview']
      : ['overview', initialNavState.activeModule]
  );
  const [openMenu, setOpenMenu] = useState<'page' | 'tenant' | 'role' | 'notifications' | 'user' | null>(null);
  const [dateOffsetDays, setDateOffsetDays] = useState<number>(0);
  const [hoveredNavId, setHoveredNavId] = useState<ModuleId | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [incidentAlerts, setIncidentAlerts] = useState<SystemAlertItem[]>([]);
  const [remediationAlerts, setRemediationAlerts] = useState<SystemAlertItem[]>([]);
  const [auditAlerts, setAuditAlerts] = useState<SystemAlertItem[]>([]);
  const [availableIncidents, setAvailableIncidents] = useState<ChatbotIncidentOption[]>([]);
  const [selectedChatIncidentId, setSelectedChatIncidentId] = useState<string>('');
  const [readAlertIds, setReadAlertIds] = useState<string[]>([]);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [tourPersonaRole, setTourPersonaRole] = useState<UserRole | null>(null);
  const [tourIsPreview, setTourIsPreview] = useState(false);
  const [rbacRevision, setRbacRevision] = useState(0);
  const [hasCompletedTour, setHasCompletedTour] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(TOUR_STORAGE_KEY));
    } catch {
      return false;
    }
  });

  React.useEffect(() => {
    clearChunkReloadGuard();
  }, []);

  React.useEffect(() => {
    try {
      window.sessionStorage.setItem(
        NAV_STATE_KEY,
        JSON.stringify({ activeModule, correlationTab, governanceTab })
      );
    } catch {
      // Ignore storage write errors
    }
  }, [activeModule, correlationTab, governanceTab]);

  // Live refresh sidebar/permissions/tour whenever Onboarding & RBAC saves a policy
  React.useEffect(() => {
    const onUpdated = () => setRbacRevision((n) => n + 1);
    window.addEventListener(ONBOARDING_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(ONBOARDING_UPDATED_EVENT, onUpdated);
  }, []);

  const headerActionsRef = React.useRef<HTMLDivElement>(null);
  const tenantMenuRef = React.useRef<HTMLDivElement>(null);

  const formattedDateNav = React.useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + dateOffsetDays);
    const short = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    if (dateOffsetDays === 0) return `Today, ${short}`;
    if (dateOffsetDays === -1) return `Yesterday, ${short}`;
    return short;
  }, [dateOffsetDays]);

  // Global Cmd/Ctrl+K shortcut for Command Palette
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const readStorageKey = `healix_read_alerts_${userProfile?.uid || auth.currentUser?.uid || 'preview'}`;

  // Load read alert IDs for the active user
  React.useEffect(() => {
    try {
      const stored = localStorage.getItem(readStorageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setReadAlertIds(parsed.filter((v): v is string => typeof v === 'string'));
          return;
        }
      }
    } catch {
      // ignore
    }
    setReadAlertIds([]);
  }, [readStorageKey]);

  // Subscribe to bounded, tenant-scoped Firestore streams & trigger one-time per-tenant bootstrap seeding
  React.useEffect(() => {
    const activeTenantId = activeTenant?.id || userProfile?.tenantId;
    if (!auth.currentUser || !activeTenantId || !userProfile?.uid || userProfile.uid.startsWith('demo-')) {
      setIncidentAlerts([]);
      setRemediationAlerts([]);
      setAuditAlerts([]);
      setAvailableIncidents([]);
      return;
    }

    void ensureAllTenantDomainsSeeded(activeTenantId, userProfile.role);
    const unsubPersona = subscribePersonaConfigs();
    const unsubProgress = subscribeUserOnboardingProgress(userProfile.uid);

    const unsubIncidents = onSnapshot(
      query(collection(db, 'incidents'), where('tenantId', '==', activeTenantId), limit(15)),
      (snap) => {
        const options: ChatbotIncidentOption[] = [];
        const alerts: SystemAlertItem[] = [];
        snap.docs.forEach((docSnap) => {
          const data = docSnap.data() as Record<string, any>;
          const id = String(data.id || docSnap.id);
          const title = String(data.title || data.summary || `Incident ${id}`);
          options.push({ id, title });
          const ts = formatRelativeAlertTime(data.updatedAt || data.createdAt || data.timestamp);
          const status = String(data.status || '').toLowerCase();
          alerts.push({
            id: `inc-${id}`,
            title,
            desc: String(data.rootCause || data.service || data.description || `Incident ${id} (${status || 'active'})`),
            time: ts.label,
            sortKey: ts.sortKey,
            type: status === 'healed' || status === 'resolved' ? 'success' : 'warning',
            targetModule: 'correlation',
          });
        });
        setAvailableIncidents(options);
        alerts.sort((a, b) => b.sortKey - a.sortKey);
        setIncidentAlerts(alerts.slice(0, 5));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'incidents');
      }
    );

    const unsubRemediations = onSnapshot(
      query(collection(db, 'remediations'), where('tenantId', '==', activeTenantId), limit(5)),
      (snap) => {
        const alerts: SystemAlertItem[] = snap.docs.map((docSnap) => {
          const data = docSnap.data() as Record<string, any>;
          const id = String(data.id || docSnap.id);
          const status = String(data.status || 'pending').toLowerCase();
          const ts = formatRelativeAlertTime(data.updatedAt || data.executedAt || data.createdAt || data.timestamp);
          return {
            id: `rem-${id}`,
            title: String(data.title || data.runbookTitle || `Remediation ${id}`),
            desc: String(data.summary || data.description || `Status: ${status.replace(/_/g, ' ')}`),
            time: ts.label,
            sortKey: ts.sortKey,
            type: status === 'completed' || status === 'succeeded' || status === 'verified' ? 'success' : 'warning',
            targetModule: 'remediation',
          };
        });
        alerts.sort((a, b) => b.sortKey - a.sortKey);
        setRemediationAlerts(alerts);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'remediations');
      }
    );

    const unsubAudits = onSnapshot(
      query(collection(db, 'audit_logs'), where('tenantId', '==', activeTenantId), limit(5)),
      (snap) => {
        const alerts: SystemAlertItem[] = snap.docs.map((docSnap) => {
          const data = docSnap.data() as Record<string, any>;
          const id = String(data.id || docSnap.id);
          const ts = formatRelativeAlertTime(data.timestamp || data.createdAt);
          return {
            id: `aud-${id}`,
            title: String(data.action || 'Audit event recorded'),
            desc: String(data.details || data.module || 'Recorded to immutable audit ledger'),
            time: ts.label,
            sortKey: ts.sortKey,
            type: 'info',
            targetModule: 'audit',
          };
        });
        alerts.sort((a, b) => b.sortKey - a.sortKey);
        setAuditAlerts(alerts);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'audit_logs');
      }
    );

    return () => {
      unsubPersona();
      unsubProgress();
      unsubIncidents();
      unsubRemediations();
      unsubAudits();
    };
  }, [userProfile?.uid, userProfile?.role, userProfile?.tenantId, activeTenant?.id]);

  const notifications = React.useMemo<SystemAlertItem[]>(() => {
    return [...incidentAlerts, ...remediationAlerts, ...auditAlerts]
      .sort((a, b) => b.sortKey - a.sortKey)
      .slice(0, 8);
  }, [incidentAlerts, remediationAlerts, auditAlerts]);

  const unreadCount = React.useMemo(() => {
    const readSet = new Set(readAlertIds);
    return notifications.filter((n) => !readSet.has(n.id)).length;
  }, [notifications, readAlertIds]);

  const persistReadIds = (ids: string[]) => {
    const capped = ids.slice(-200);
    setReadAlertIds(capped);
    try {
      localStorage.setItem(readStorageKey, JSON.stringify(capped));
    } catch {
      // ignore
    }
  };

  const markAlertRead = (alertId: string) => {
    if (!readAlertIds.includes(alertId)) {
      persistReadIds([...readAlertIds, alertId]);
    }
  };

  const markAllAlertsRead = () => {
    const merged = Array.from(new Set([...readAlertIds, ...notifications.map((n) => n.id)]));
    persistReadIds(merged);
  };

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inActions = headerActionsRef.current?.contains(target);
      const inTenant = tenantMenuRef.current?.contains(target);
      if (!inActions && !inTenant) {
        setOpenMenu(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setMobileSidebarOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const toggleMenu = (menu: 'page' | 'tenant' | 'role' | 'notifications' | 'user') => {
    setOpenMenu((prev) => (prev === menu ? null : menu));
  };

  const navigateToModule = (targetModule: ModuleId) => {
    setHoveredNavId(null);
    if (targetModule === 'gemini_chat') {
      setIsCopilotDrawerOpen(true);
      return;
    }

    let resolvedModule: ModuleId = targetModule;
    if (targetModule === 'ai_intelligence') {
      setCorrelationTab('ai_router');
      resolvedModule = 'correlation';
    } else if (targetModule === 'observability') {
      setCorrelationTab('telemetry');
      resolvedModule = 'correlation';
    } else if (targetModule === 'correlation') {
      setCorrelationTab('incidents');
      resolvedModule = 'correlation';
    } else if (targetModule === 'audit') {
      setGovernanceTab('audit');
      resolvedModule = 'ai_governance';
    } else if (targetModule === 'finops') {
      setGovernanceTab('finops');
      resolvedModule = 'ai_governance';
    } else if (targetModule === 'ai_governance') {
      setGovernanceTab('guardrails');
      resolvedModule = 'ai_governance';
    }

    if (resolvedModule !== activeModule) {
      setHistoryTrail((prev) => {
        const next = [...prev, resolvedModule];
        return next.slice(-15);
      });
      setActiveModule(resolvedModule);
    }
  };

  const handleGoBack = () => {
    if (historyTrail.length > 1) {
      const updated = [...historyTrail];
      updated.pop();
      const previous = updated[updated.length - 1];
      setHistoryTrail(updated);
      setActiveModule(previous);
    }
  };

  const handleClearHistory = () => {
    setHistoryTrail([activeModule]);
  };

  const currentRole: UserRole = userProfile?.role || 'viewer';
  const roleDef = ROLE_DEFINITIONS[currentRole];
  const isSuperAdmin = currentRole === 'super_admin';
  const canViewAudit = React.useMemo(() => checkModuleAccess(currentRole, 'audit'), [currentRole, rbacRevision]);
  const canViewFinOps = React.useMemo(() => canAccessFinOpsModule(currentRole), [currentRole, rbacRevision]);
  const activePersonaConfig = React.useMemo(
    () => getEffectivePersonaConfig(currentRole),
    [currentRole, rbacRevision]
  );

  // Auto-launch persona tour automatically on first login for the active role (if enabled by Admin)
  const autoLaunchedForRoleRef = React.useRef<string>('');
  React.useEffect(() => {
    const key = `${userProfile?.uid || 'local'}::${currentRole}`;
    if (autoLaunchedForRoleRef.current === key) return;
    const progress = loadUserOnboardingProgress(userProfile?.uid);
    const alreadyCompleted = Boolean(progress.completedTourByRole[currentRole]);
    setHasCompletedTour(alreadyCompleted);
    if (!alreadyCompleted && activePersonaConfig.autoLaunchTour) {
      autoLaunchedForRoleRef.current = key;
      const timer = window.setTimeout(() => {
        setTourPersonaRole(currentRole);
        setTourIsPreview(false);
        setIsTourOpen(true);
      }, 950);
      return () => window.clearTimeout(timer);
    }
    autoLaunchedForRoleRef.current = key;
  }, [currentRole, userProfile?.uid, activePersonaConfig.autoLaunchTour]);

  const handleOpenTour = React.useCallback(
    (targetRole?: UserRole, previewOnly = false) => {
      setTourPersonaRole(targetRole || currentRole);
      setTourIsPreview(previewOnly);
      if (!previewOnly) {
        incrementTourReplayCount(userProfile?.uid);
      }
      setIsTourOpen(true);
    },
    [currentRole, userProfile?.uid]
  );

  // Redirect away from any module or sub-tab no longer accessible after a role change or RBAC update
  React.useEffect(() => {
    const hasAccess =
      checkModuleAccess(currentRole, activeModule) &&
      (activeModule !== 'multi_tenant' || isSuperAdmin);
    if (!hasAccess) {
      setActiveModule('overview');
    }
    if (governanceTab === 'audit' && !canViewAudit) {
      setGovernanceTab('guardrails');
    }
    if (governanceTab === 'finops' && !canViewFinOps) {
      setGovernanceTab('guardrails');
    }
  }, [currentRole, isSuperAdmin, activeModule, governanceTab, canViewAudit, canViewFinOps, rbacRevision]);

  // Focused 7-workspace Autonomous Incident Response Navigation (+ Multi-Tenant Admin for Super Admin)
  const navigationItems: {
    id: ModuleId;
    label: string;
    icon: any;
    description: string;
    group: 'core' | 'governance';
    superAdminOnly?: boolean;
    alertCount?: number;
  }[] = [
    {
      id: 'overview',
      label: 'Overview',
      icon: Activity,
      group: 'core',
      description: 'Fleet health score, active incident stream, and MTTR metrics'
    },
    {
      id: 'decision_engine',
      label: 'Decision Engine',
      icon: GitBranch,
      group: 'core',
      description: 'From raw signal to governed action — live flow, policies, simulator & scorecard'
    },
    {
      id: 'correlation',
      label: 'Incidents & Correlation',
      icon: Layers,
      group: 'core',
      description: 'Correlated incidents, SLM alert storm router & live telemetry'
    },
    {
      id: 'knowledge_base',
      label: 'Skills & SOPs',
      icon: BookOpen,
      group: 'core',
      description: 'SOP document ingestion, Claude-style skills & runbook library'
    },
    {
      id: 'remediation',
      label: 'Shadow & Remediation',
      icon: Zap,
      group: 'core',
      description: 'Autonomous playbook execution, shadow ROI & blast-radius guards'
    },
    {
      id: 'integrations',
      label: 'Integrations & Webhooks',
      icon: Network,
      group: 'governance',
      description: 'Live alert webhooks, PagerDuty, Prometheus, Datadog, AWS & Slack'
    },
    {
      id: 'on_call',
      label: 'On-Call & Escalation',
      icon: CalendarClock,
      group: 'core',
      description: 'Rotation schedules, overrides, and severity-linked escalation policies'
    },
    {
      id: 'status_page',
      label: 'Status Page',
      icon: Globe,
      group: 'core',
      description: 'Live customer-facing service health derived from active incidents'
    },
    {
      id: 'ai_governance',
      label: 'Governance & Audit',
      icon: ShieldCheck,
      group: 'governance',
      description: 'AI guardrails, immutable audit ledger & FinOps token economics',
      alertCount: 2
    },
    {
      id: 'onboarding',
      label: 'Onboarding & RBAC',
      icon: GraduationCap,
      group: 'governance',
      description: 'Persona-based guided tours, onboarding checklists, resources & RBAC studio'
    },
    {
      id: 'api_explorer',
      label: 'API Explorer & Webhooks',
      icon: Terminal,
      group: 'governance',
      description: 'Interactive API sandbox to test server endpoints and dispatch test webhooks'
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: SettingsIcon,
      group: 'governance',
      description: 'Security credentials, API access tokens, and RBAC matrix policies'
    },
    {
      id: 'multi_tenant',
      label: 'Multi-Tenant Admin',
      icon: Building2,
      group: 'governance',
      description: 'Global enterprise tenant fleets, quota limits, and cross-cluster routing',
      superAdminOnly: true
    }
  ];

  // Filter modules based on dynamic RBAC rules
  const visibleNavItems = React.useMemo(
    () =>
      navigationItems.filter((item) => {
        if (item.superAdminOnly && !isSuperAdmin) return false;
        return checkModuleAccess(currentRole, item.id);
      }),
    [currentRole, isSuperAdmin, rbacRevision]
  );
  const coreNavItems = visibleNavItems.filter(item => item.group === 'core');
  const governanceNavItems = visibleNavItems.filter(item => item.group === 'governance');

  // Deep-link entries available in Cmd+K Command Palette
  const commandPaletteModules = React.useMemo(() => {
    const base = visibleNavItems.map((item) => ({
      id: item.id,
      label: item.label,
      description: item.description,
    }));
    const shortcuts: { id: ModuleId; label: string; description: string }[] = [];
    if (checkModuleAccess(currentRole, 'gemini_chat')) {
      shortcuts.push({
        id: 'gemini_chat',
        label: 'Healix AI Copilot Drawer',
        description: 'Open slide-over autonomous SRE copilot alongside current workspace',
      });
    }
    if (checkModuleAccess(currentRole, 'correlation')) {
      shortcuts.push(
        {
          id: 'ai_intelligence',
          label: 'Alert Storm & SLM Router',
          description: 'SLM-first model routing, alert storm clustering & token compression',
        },
        {
          id: 'observability',
          label: 'Live Telemetry & Traces',
          description: 'Distributed trace spans, eBPF network telemetry & log streaming',
        }
      );
    }
    if (canViewAudit) {
      shortcuts.push({
        id: 'audit',
        label: 'Audit & Compliance Ledger',
        description: 'Immutable cryptographic ledger of all autonomous AI actions',
      });
    }
    if (canViewFinOps) {
      shortcuts.push({
        id: 'finops',
        label: 'Cost & Token Economics (FinOps)',
        description: 'Cloud cost optimization, workload rightsizing & AI spend governance',
      });
    }
    return [...base, ...shortcuts];
  }, [visibleNavItems, currentRole, canViewAudit, canViewFinOps]);

  const activeNav = navigationItems.find(item => item.id === activeModule) || navigationItems[0];

  const liveModuleContext = React.useMemo(() => {
    if (activeModule === 'correlation') {
      const subMap: Record<CorrelationTabType, string> = {
        incidents: 'Incidents',
        ai_router: 'AI Router',
        patterns: 'Known Patterns',
        sla_matrix: 'SLA Matrix',
        immune_gate: 'Immune Gate',
        telemetry: 'Live Telemetry',
      };
      return `${activeNav.label} · ${subMap[correlationTab]}`;
    }
    if (activeModule === 'ai_governance') {
      const subMap = {
        guardrails: 'Guardrails',
        audit: 'Audit Ledger',
        finops: 'FinOps',
      };
      return `${activeNav.label} · ${subMap[governanceTab]}`;
    }
    return activeNav.label;
  }, [activeModule, activeNav.label, correlationTab, governanceTab]);

  const allRoles: UserRole[] = [
    'super_admin',
    'tenant_admin',
    'ops_engineer',
    'approver',
    'auditor',
    'viewer'
  ];

  return (
    <div className="healix-console-root min-h-screen min-h-[100dvh] flex selection:bg-[#18B8E6]/30 selection:text-white relative bg-[var(--hx-bg)] text-[var(--hx-text-primary)]">
      {/* Subtle Cosmic Background Atmosphere */}
      <div className="fixed inset-0 pointer-events-none z-0 hx-cosmic-atmosphere" />

      {/* Mobile & Tablet Backdrop Overlay */}
      {mobileSidebarOpen && (
        <div
          id="mobile-sidebar-backdrop"
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 bg-black/65 backdrop-blur-xs z-40 lg:hidden"
        />
      )}

      {/* FLOATING SLIM ICON-ONLY SIDEBAR RAIL (Desktop) */}
      <aside
        id="healix-floating-rail"
        aria-label="Primary Navigation"
        className="hidden lg:flex flex-col items-center justify-between w-[68px] [@media(max-height:740px)]:w-[60px] shrink-0 m-3 mr-0 py-4 [@media(max-height:740px)]:py-2.5 px-2 rounded-[24px] bg-[var(--hx-bg-rail)] border border-[var(--hx-border)] sticky top-3 h-[calc(100vh-24px)] h-[calc(100dvh-24px)] z-40"
        style={{ boxShadow: 'var(--hx-shadow-card)' }}
      >
        <div className="flex flex-col items-center gap-4 [@media(max-height:740px)]:gap-2 w-full">
          {/* Brand Mark */}
          <button
            type="button"
            onClick={() => navigateToModule('overview')}
            aria-label="Healix Overview"
            title="Healix"
            className="w-11 h-11 rounded-[15px] bg-gradient-to-br from-[#F59E0B]/70 via-[#18B8E6]/50 to-[#8B5CF6]/70 p-[1.5px] cursor-pointer shrink-0 transition-transform hover:scale-[1.03]"
          >
            <div className="w-full h-full rounded-[13.5px] bg-[var(--hx-bg-rail)] flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-[var(--hx-accent-primary)]" />
            </div>
          </button>

          {/* Core Navigation Icons */}
          <div className="flex flex-col items-center gap-1.5 w-full">
            {coreNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeModule === item.id;
              return (
                <div
                  key={item.id}
                  className="relative w-full flex justify-center"
                  onMouseEnter={() => setHoveredNavId(item.id)}
                  onMouseLeave={() => setHoveredNavId((prev) => (prev === item.id ? null : prev))}
                >
                  <button
                    id={`sidebar-nav-${item.id}`}
                    type="button"
                    aria-label={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => navigateToModule(item.id)}
                    onFocus={(e) => {
                      if (e.currentTarget.matches(':focus-visible')) {
                        setHoveredNavId(item.id);
                      }
                    }}
                    onBlur={() => setHoveredNavId((prev) => (prev === item.id ? null : prev))}
                    className={`w-11 h-11 [@media(max-height:740px)]:w-9 [@media(max-height:740px)]:h-9 rounded-[14px] flex items-center justify-center transition-all cursor-pointer relative ${
                      isActive
                        ? 'bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)] border border-[var(--border-brand)]'
                        : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface-raised)] border border-transparent'
                    }`}
                  >
                    <Icon className="w-[19px] h-[19px] [@media(max-height:740px)]:w-[17px] [@media(max-height:740px)]:h-[17px]" />
                    <span className="sr-only">{item.label}</span>
                    {item.alertCount ? (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--hx-accent-secondary)] text-[#0A1020] text-[9px] font-bold flex items-center justify-center tabular-nums">
                        {item.alertCount}
                      </span>
                    ) : null}
                  </button>

                  {hoveredNavId === item.id && (
                    <div
                      role="tooltip"
                      className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 px-3 py-2 rounded-[12px] bg-[var(--hx-surface-raised)] border border-[var(--hx-border-strong)] shadow-2xl whitespace-nowrap z-50"
                    >
                      <div className="text-[12px] font-semibold text-[var(--hx-text-primary)]">
                        {item.label}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Subtle Divider */}
          <div className="w-7 h-px bg-[var(--hx-border)]" />

          {/* Governance / Fleet Icons (excluding Settings which is pinned bottom) */}
          <div className="flex flex-col items-center gap-1.5 w-full">
            {governanceNavItems
              .filter((item) => item.id !== 'settings')
              .map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;
                return (
                  <div
                    key={item.id}
                    className="relative w-full flex justify-center"
                    onMouseEnter={() => setHoveredNavId(item.id)}
                    onMouseLeave={() => setHoveredNavId((prev) => (prev === item.id ? null : prev))}
                  >
                    <button
                      id={`sidebar-nav-${item.id}`}
                      type="button"
                      aria-label={item.label}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => navigateToModule(item.id)}
                      onFocus={(e) => {
                        if (e.currentTarget.matches(':focus-visible')) {
                          setHoveredNavId(item.id);
                        }
                      }}
                      onBlur={() => setHoveredNavId((prev) => (prev === item.id ? null : prev))}
                      className={`w-11 h-11 [@media(max-height:740px)]:w-9 [@media(max-height:740px)]:h-9 rounded-[14px] flex items-center justify-center transition-all cursor-pointer relative ${
                        isActive
                          ? 'bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)] border border-[var(--border-brand)]'
                          : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface-raised)] border border-transparent'
                      }`}
                    >
                      <Icon className="w-[19px] h-[19px] [@media(max-height:740px)]:w-[17px] [@media(max-height:740px)]:h-[17px]" />
                      <span className="sr-only">{item.label}</span>
                      {item.alertCount ? (
                        <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--hx-accent-secondary)] text-[#0A1020] text-[9px] font-bold flex items-center justify-center tabular-nums">
                          {item.alertCount}
                        </span>
                      ) : null}
                    </button>

                    {hoveredNavId === item.id && (
                      <div
                        role="tooltip"
                        className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 px-3 py-2 rounded-[12px] bg-[var(--hx-surface-raised)] border border-[var(--hx-border-strong)] shadow-2xl whitespace-nowrap z-50"
                      >
                        <div className="text-[12px] font-semibold text-[var(--hx-text-primary)]">
                          {item.label}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>

        {/* Bottom-Pinned Settings & Sign Out Icons */}
        <div className="flex flex-col items-center gap-1.5 [@media(max-height:740px)]:gap-1 w-full pt-3 [@media(max-height:740px)]:pt-2 border-t border-[var(--hx-border)]">
          {checkModuleAccess(currentRole, 'settings') && (
            <div
              className="relative w-full flex justify-center"
              onMouseEnter={() => setHoveredNavId('settings')}
              onMouseLeave={() => setHoveredNavId((prev) => (prev === 'settings' ? null : prev))}
            >
              <button
                id="sidebar-nav-settings"
                type="button"
                aria-label="Settings"
                onClick={() => navigateToModule('settings')}
                onFocus={(e) => {
                  if (e.currentTarget.matches(':focus-visible')) {
                    setHoveredNavId('settings');
                  }
                }}
                onBlur={() => setHoveredNavId((prev) => (prev === 'settings' ? null : prev))}
                className={`w-11 h-11 [@media(max-height:740px)]:w-9 [@media(max-height:740px)]:h-9 rounded-[14px] flex items-center justify-center transition-all cursor-pointer ${
                  activeModule === 'settings'
                    ? 'bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)] border border-[var(--border-brand)]'
                    : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface-raised)] border border-transparent'
                }`}
              >
                <SettingsIcon className="w-[19px] h-[19px] [@media(max-height:740px)]:w-[17px] [@media(max-height:740px)]:h-[17px]" />
                <span className="sr-only">Settings</span>
              </button>
              {hoveredNavId === 'settings' && (
                <div
                  role="tooltip"
                  className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 px-3 py-2 rounded-[12px] bg-[var(--hx-surface-raised)] border border-[var(--hx-border-strong)] shadow-2xl whitespace-nowrap z-50"
                >
                  <div className="text-[12px] font-semibold text-[var(--hx-text-primary)]">Settings</div>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            aria-label="Sign Out"
            title="Sign Out"
            onClick={() => logout()}
            className="w-11 h-11 [@media(max-height:740px)]:w-9 [@media(max-height:740px)]:h-9 rounded-[14px] flex items-center justify-center text-[var(--hx-text-muted)] hover:text-[var(--hx-critical)] hover:bg-[var(--status-danger-bg)] transition-colors cursor-pointer"
          >
            <LogOut className="w-[18px] h-[18px] [@media(max-height:740px)]:w-[16px] [@media(max-height:740px)]:h-[16px]" />
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Out Full Drawer */}
      <aside
        id="healix-mobile-drawer"
        className={`lg:hidden fixed inset-y-0 left-0 w-72 bg-[var(--hx-bg-rail)] border-r border-[var(--hx-border)] flex flex-col justify-between p-4 z-50 transition-transform duration-200 ${
          mobileSidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        <div className="space-y-6 overflow-y-auto flex-1">
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-[12px] bg-gradient-to-br from-[#F59E0B]/80 via-[#18B8E6]/60 to-[#8B5CF6]/80 p-[1px]">
                <div className="w-full h-full rounded-[11px] bg-[var(--hx-bg-rail)] flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-[var(--hx-accent-primary)]" />
                </div>
              </div>
              <span className="font-bold text-sm tracking-[0.14em] uppercase text-[var(--hx-text-primary)]">
                HEALIX
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              aria-label="Close drawer"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    navigateToModule(item.id);
                    setMobileSidebarOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[14px] text-[13px] transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)] font-semibold border border-[var(--border-brand)]'
                      : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface-raised)] border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
        <button
          type="button"
          onClick={() => logout()}
          className="mt-4 w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-[14px] text-[13px] font-medium text-[var(--hx-critical)] hover:bg-[var(--status-danger-bg)] transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </aside>

      {/* RIGHT COLUMN: CONSOLIDATED SINGLE TOP BAR + MAIN VIEWPORT */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        {userProfile?.uid?.startsWith('demo-') && (
          <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-xs text-amber-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <span><strong>Sandbox Preview Mode:</strong> You are currently using an unauthenticated Quick RBAC Role Preview session. Changes are stored in memory/localStorage only and do not persist to production Firestore.</span>
            </div>
          </div>
        )}
        {/* CONSOLIDATED SINGLE TOP BAR (matching reference layout) */}
        <header className="min-h-[64px] sm:h-[72px] px-3 sm:px-6 lg:px-7 pt-[env(safe-area-inset-top,0px)] flex items-center justify-between gap-2 sm:gap-4 lg:gap-5 sticky top-0 z-30 bg-[var(--hx-bg)]/90 backdrop-blur-xl max-w-full">
          {/* Left: Mobile Drawer Button + Dropdown Page Title Switcher */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 md:flex-initial max-w-full" ref={tenantMenuRef}>
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open Navigation Drawer"
              className="lg:hidden h-10 w-10 flex items-center justify-center rounded-[14px] bg-[var(--hx-surface)] border border-[var(--hx-border)] text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="relative min-w-0 flex-1 md:flex-initial">
              <button
                type="button"
                id="header-page-switcher"
                onClick={() => toggleMenu('page')}
                className="flex items-center gap-1.5 sm:gap-2 py-1.5 px-1.5 sm:px-2 -ml-1 sm:-ml-2 rounded-[12px] hover:bg-[var(--hx-surface)] transition-colors cursor-pointer max-w-full md:max-w-[260px] lg:max-w-[340px]"
              >
                <span className="text-[16px] sm:text-[19px] lg:text-[21px] font-semibold tracking-[-0.02em] text-[var(--hx-text-primary)] whitespace-nowrap truncate">
                  {activeNav.label}
                </span>
                <ChevronDown className="w-4 h-4 text-[var(--hx-text-muted)] shrink-0" />
              </button>

              {openMenu === 'page' && (
                <div
                  className={`absolute left-0 mt-2 w-72 rounded-[18px] bg-[var(--hx-surface-raised)] border border-[var(--hx-border-strong)] shadow-2xl p-2 ${Z_INDEX.DROPDOWN} space-y-1`}
                >
                  <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--hx-text-dim)]">
                    Jump to Workspace
                  </div>
                  {visibleNavItems.map((item) => {
                    const Icon = item.icon;
                    const active = item.id === activeModule;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          navigateToModule(item.id);
                          setOpenMenu(null);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] text-[13px] transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)] font-semibold'
                            : 'text-[var(--hx-text-secondary)] hover:bg-[var(--hx-surface)] hover:text-[var(--hx-text-primary)]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                  {isSuperAdmin && (
                    <>
                      <div className="h-px bg-[var(--hx-border)] my-1.5" />
                      <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--hx-text-dim)]">
                        Active Tenant
                      </div>
                      {tenants.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            switchTenant(t.id);
                            setOpenMenu(null);
                          }}
                          className={`w-full text-left px-3 py-1.5 rounded-[10px] text-[12px] flex items-center justify-between cursor-pointer ${
                            t.id === activeTenant?.id
                              ? 'text-[var(--hx-accent-primary)] font-semibold'
                              : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)]'
                          }`}
                        >
                          <span className="truncate">{t.name}</span>
                          {t.id === activeTenant?.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Center: Global Search Pill Bar */}
          <button
            type="button"
            id="command-palette-trigger"
            onClick={() => setIsCommandPaletteOpen(true)}
            aria-label="Search incidents, SOPs, agents (Command K)"
            className="hidden md:flex flex-1 min-w-0 max-w-[260px] lg:max-w-[440px] h-10 lg:h-11 items-center justify-between gap-2.5 lg:gap-3 px-3.5 lg:px-4 rounded-full bg-[var(--hx-surface)] border border-[var(--hx-border)] hover:border-[var(--hx-border-strong)] text-[13px] text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Search className="w-4 h-4 text-[var(--hx-text-dim)] shrink-0" />
              <span className="truncate">Search incidents, SOPs, agents…</span>
            </span>
            <kbd className="hidden lg:flex w-7 h-7 rounded-full bg-[var(--hx-surface-raised)] border border-[var(--hx-border)] items-center justify-center text-[10px] font-mono text-[var(--hx-text-muted)] shrink-0">
              ⌘K
            </kbd>
          </button>

          {/* Right: Mobile Search, Bell + unread badge, Date Navigator, Copilot icon, Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2 lg:gap-2.5 shrink-0" ref={headerActionsRef}>
            {/* Mobile Compact Search Trigger */}
            <button
              type="button"
              onClick={() => setIsCommandPaletteOpen(true)}
              aria-label="Open global search"
              className="md:hidden h-10 w-10 rounded-full bg-[var(--hx-surface)] border border-[var(--hx-border)] hover:border-[var(--hx-border-strong)] text-[var(--hx-text-secondary)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Search className="w-4 h-4" />
            </button>

            {/* Notification Bell with unread-count pill badge */}
            <div className="relative">
              <button
                type="button"
                id="notification-bell-button"
                onClick={() => toggleMenu('notifications')}
                aria-label={unreadCount > 0 ? `System Alerts (${unreadCount} new)` : 'System Alerts'}
                aria-expanded={openMenu === 'notifications'}
                className="h-10 w-10 lg:w-auto lg:px-3 rounded-full bg-[var(--hx-surface)] border border-[var(--hx-border)] hover:border-[var(--hx-border-strong)] text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] flex items-center justify-center gap-2 transition-colors cursor-pointer relative shrink-0"
              >
                <Bell className="w-4 h-4 shrink-0" />
                {unreadCount > 0 && (
                  <>
                    <span className="lg:hidden absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--hx-accent-secondary)] text-[#0A1020] text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {unreadCount}
                    </span>
                    <span className="hidden lg:inline px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--hx-surface-raised)] text-[var(--hx-accent-secondary)] tabular-nums">
                      {unreadCount} new
                    </span>
                  </>
                )}
              </button>

              {openMenu === 'notifications' && (
                <div className={`absolute right-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-24px)] rounded-[20px] bg-[var(--hx-surface-raised)] border border-[var(--hx-border-strong)] shadow-2xl p-4 ${Z_INDEX.POPOVER} space-y-3`}>
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--hx-border)]">
                    <span className="text-[14px] font-semibold text-[var(--hx-text-primary)]">System Alerts</span>
                    <div className="flex items-center gap-2.5">
                      <span className="text-[12px] text-[var(--hx-text-muted)] tabular-nums">
                        {unreadCount > 0 ? `${unreadCount} unread` : `${notifications.length} recent`}
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllAlertsRead}
                          className="text-[12px] text-[var(--hx-accent-primary)] font-medium cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                  </div>
                  {notifications.length === 0 ? (
                    <div className="py-6 px-3 text-center space-y-1">
                      <p className="text-[13px] font-medium text-[var(--hx-text-secondary)]">No recent alerts</p>
                      <p className="text-[12px] text-[var(--hx-text-dim)]">
                        Live incidents, remediations, and audit events surface here.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-80 overflow-y-auto">
                      {notifications.map((n) => {
                        const isUnread = !readAlertIds.includes(n.id);
                        const canOpenModule = checkModuleAccess(currentRole, n.targetModule);
                        return (
                          <button
                            type="button"
                            key={n.id}
                            onClick={() => {
                              markAlertRead(n.id);
                              if (canOpenModule) {
                                navigateToModule(n.targetModule);
                                setOpenMenu(null);
                              }
                            }}
                            className={`w-full text-left p-3 rounded-[14px] border transition-colors space-y-1 cursor-pointer ${
                              isUnread
                                ? 'bg-[var(--hx-accent-primary-soft)] border-[var(--border-brand)]'
                                : 'bg-[var(--hx-surface)] border-[var(--hx-border)] hover:border-[var(--hx-border-strong)]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 text-[12px]">
                              <span className="font-semibold text-[var(--hx-text-primary)] truncate">{n.title}</span>
                              <span className="text-[11px] text-[var(--hx-text-dim)] shrink-0 tabular-nums">{n.time}</span>
                            </div>
                            <p className="text-[12px] text-[var(--hx-text-muted)] line-clamp-2">{n.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Date / Time-Range Navigator with Prev/Next Arrows */}
            <div className="hidden xl:flex items-center h-10 px-1.5 rounded-full bg-[var(--hx-surface)] border border-[var(--hx-border)] text-[12px] font-medium text-[var(--hx-text-secondary)]">
              <button
                type="button"
                aria-label="Previous day"
                onClick={() => setDateOffsetDays((d) => d - 1)}
                className="w-7 h-7 rounded-full hover:bg-[var(--hx-surface-raised)] flex items-center justify-center text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2.5 whitespace-nowrap tabular-nums">{formattedDateNav}</span>
              <button
                type="button"
                aria-label="Next day"
                disabled={dateOffsetDays >= 0}
                onClick={() => setDateOffsetDays((d) => Math.min(0, d + 1))}
                className="w-7 h-7 rounded-full hover:bg-[var(--hx-surface-raised)] flex items-center justify-center text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Compact Copilot Trigger (hidden on tiny phones where floating widget sits bottom-right) */}
            {checkModuleAccess(currentRole, 'gemini_chat') && (
              <button
                type="button"
                id="header-copilot-drawer-trigger"
                onClick={() => setIsCopilotDrawerOpen((prev) => !prev)}
                aria-label="Toggle Healix AI Copilot Drawer"
                aria-expanded={isCopilotDrawerOpen}
                title="Healix Copilot"
                className={`hidden sm:flex h-10 w-10 rounded-full border items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  isCopilotDrawerOpen
                    ? 'bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)] border-[var(--border-brand)]'
                    : 'bg-[var(--hx-surface)] text-[var(--hx-accent-primary)] border-[var(--hx-border)] hover:border-[var(--hx-border-strong)]'
                }`}
              >
                <Sparkles className="w-4 h-4" />
              </button>
            )}

            {/* User Profile Lockup (Role / Tenant mirroring reference) */}
            <div className="relative">
              <button
                type="button"
                id="user-profile-menu-button"
                onClick={() => toggleMenu('user')}
                aria-label="Open account and role menu"
                className="flex items-center gap-2 py-1 pl-1 pr-1 lg:pr-2.5 rounded-full hover:bg-[var(--hx-surface)] transition-colors cursor-pointer shrink-0"
              >
                <PersonaAvatar
                  role={currentRole}
                  photoUrl={userProfile?.photoURL}
                  name={userProfile?.displayName || roleDef.name}
                  size="md"
                />
                <div className="hidden lg:block text-left leading-tight min-w-0 max-w-[140px] xl:max-w-[165px]">
                  <div className="flex items-center gap-1 text-[13px] font-semibold text-[var(--hx-text-primary)] truncate">
                    <span className="truncate">{roleDef.name.replace('Administrator', 'Admin')}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--hx-text-muted)] shrink-0" />
                  </div>
                  <div className="text-[11px] text-[var(--hx-text-dim)] truncate">
                    {activeTenant?.name || 'Apex Global Financial'}
                  </div>
                </div>
              </button>

              {openMenu === 'user' && (
                <div className={`absolute right-0 mt-2 w-80 rounded-[20px] bg-[var(--hx-surface-raised)] border border-[var(--hx-border-strong)] shadow-2xl p-3.5 ${Z_INDEX.DROPDOWN} space-y-3`}>
                  <div className="px-1.5 pb-2.5 border-b border-[var(--hx-border)] flex items-center gap-3">
                    <PersonaAvatar
                      role={currentRole}
                      photoUrl={userProfile?.photoURL}
                      name={userProfile?.displayName || roleDef.name}
                      size="lg"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[14px] font-semibold text-[var(--hx-text-primary)] truncate">
                        {userProfile?.displayName || roleDef.name}
                      </div>
                      <div className="text-[12px] text-[var(--hx-text-muted)] font-mono truncate">
                        {userProfile?.email}
                      </div>
                      <div className="text-[11px] font-semibold text-[var(--hx-accent-primary)] truncate">
                        {roleDef.name} · {activeTenant?.name || 'Apex Global Financial'}
                      </div>
                    </div>
                  </div>

                  {/* Quick RBAC Role Preview Switcher */}
                  <div className="space-y-1.5">
                    <div className="px-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--hx-text-dim)]">
                      Switch RBAC Role
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {allRoles.map((r) => {
                        const rData = ROLE_DEFINITIONS[r];
                        const isCurrent = r === currentRole;
                        return (
                          <button
                            key={r}
                            type="button"
                            onClick={() => {
                              simulateRole(r);
                              setOpenMenu(null);
                            }}
                            className={`px-2 py-1.5 rounded-[10px] text-[12px] text-left transition-colors cursor-pointer flex items-center gap-2 min-w-0 ${
                              isCurrent
                                ? 'bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)] font-semibold border border-[var(--border-brand)]'
                                : 'text-[var(--hx-text-muted)] hover:bg-[var(--hx-surface)] hover:text-[var(--hx-text-primary)] border border-transparent'
                            }`}
                          >
                            <PersonaAvatar role={r} size="xs" showRing={false} />
                            <span className="truncate">{rData.name.replace('Administrator', 'Admin')}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="h-px bg-[var(--hx-border)]" />

                  <div className="space-y-0.5 text-[13px]">
                    {checkModuleAccess(currentRole, 'settings') && (
                      <button
                        type="button"
                        onClick={() => {
                          navigateToModule('settings');
                          setOpenMenu(null);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-[12px] text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface)] flex items-center gap-2.5 cursor-pointer"
                      >
                        <User className="w-4 h-4 text-[var(--hx-text-muted)]" />
                        <span>Settings &amp; Theme</span>
                      </button>
                    )}
                    <button
                      type="button"
                      id="platform-tour-trigger"
                      onClick={() => {
                        handleOpenTour(currentRole, false);
                        setOpenMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-[12px] text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface)] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Compass className="w-4 h-4 text-[var(--hx-accent-secondary)]" />
                      <span>{hasCompletedTour ? 'Replay Platform Tour' : 'Start Platform Tour'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigateToModule('onboarding');
                        setOpenMenu(null);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-[12px] text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface)] flex items-center gap-2.5 cursor-pointer"
                    >
                      <GraduationCap className="w-4 h-4 text-[var(--hx-accent-primary)]" />
                      <span>Onboarding &amp; Guides</span>
                    </button>
                    <button
                      type="button"
                      id="logout-button"
                      onClick={() => logout()}
                      className="w-full text-left px-2.5 py-2 rounded-[12px] text-[var(--hx-critical)] hover:bg-[var(--status-danger-bg)] flex items-center gap-2.5 font-medium cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* MAIN CONTENT WORKSPACE */}
        <main className="flex-1 overflow-y-auto px-3 sm:px-6 lg:px-7 pt-2 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:pb-20 relative min-w-0">
          <div className="max-w-[1600px] 2xl:max-w-[1720px] mx-auto space-y-6 min-w-0">
            {/* Inline single-row pill switcher only for Governance & Audit */}
            {activeModule === 'ai_governance' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  id="governance-inline-switcher"
                  className="inline-flex max-w-full overflow-x-auto no-scrollbar items-center gap-1 p-1 rounded-[14px] bg-[var(--hx-surface)] border border-[var(--hx-border)]"
                >
                  <button
                    type="button"
                    id="governance-hub-tab-guardrails"
                    onClick={() => setGovernanceTab('guardrails')}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-[13px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                      governanceTab === 'guardrails'
                        ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)]'
                        : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
                    <span>Guardrails</span>
                  </button>
                  {canViewAudit && (
                    <button
                      type="button"
                      id="governance-hub-tab-audit"
                      onClick={() => setGovernanceTab('audit')}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-[13px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                        governanceTab === 'audit'
                          ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)]'
                          : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
                      }`}
                    >
                      <FileCheck className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
                      <span>Audit Ledger</span>
                    </button>
                  )}
                  {canViewFinOps && (
                    <button
                      type="button"
                      id="governance-hub-tab-finops"
                      onClick={() => setGovernanceTab('finops')}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-[13px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                        governanceTab === 'finops'
                          ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)]'
                          : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
                      }`}
                    >
                      <DollarSign className="w-3.5 h-3.5 text-[var(--hx-success)]" />
                      <span>FinOps</span>
                    </button>
                  )}
                </div>
                <span className="text-[12px] text-[var(--hx-text-dim)] hidden sm:inline">
                  {activeTenant?.name || 'Apex Global Financial'} · {activeTenant?.region || 'us-east-1'}
                </span>
              </div>
            )}

            <Suspense
              fallback={
                <div className="min-h-[320px] flex items-center justify-center gap-2.5 text-sm text-[var(--hx-text-muted)]">
                  <RefreshCw className="w-4 h-4 animate-spin text-[var(--hx-accent-primary)]" />
                  <span>Loading module…</span>
                </div>
              }
            >
            {activeModule === 'overview' ? (
              <OverviewModule 
                userRole={currentRole} 
                userUid={userProfile?.uid}
                activeTenant={activeTenant || tenants[0]} 
                onNavigateModule={(moduleId) => navigateToModule(moduleId as ModuleId)}
                onReplayTour={() => handleOpenTour(currentRole, false)}
              />
            ) : activeModule === 'decision_engine' ? (
              <DecisionEngineModule
                userRole={currentRole}
                userName={userProfile?.displayName || roleDef.name}
                userEmail={userProfile?.email || `${currentRole}@healix.ai`}
                activeTenant={activeTenant || tenants[0]}
                onNavigateModule={(moduleId) => navigateToModule(moduleId as ModuleId)}
                onOpenIncident={(incidentId) => {
                  setFocusIncidentId(incidentId);
                  setCorrelationTab('incidents');
                  navigateToModule('correlation');
                }}
              />
            ) : activeModule === 'correlation' ? (
              <CorrelationModule
                userRole={currentRole}
                activeTenant={activeTenant || tenants[0]}
                onNavigateModule={(moduleId) => navigateToModule(moduleId as ModuleId)}
                initialTab={correlationTab}
                initialSelectedIncidentId={focusIncidentId}
              />
            ) : activeModule === 'remediation' ? (
              <RemediationModule
                userRole={currentRole}
                activeTenant={activeTenant || tenants[0]}
                onNavigateModule={(moduleId) => navigateToModule(moduleId as ModuleId)}
              />
            ) : activeModule === 'on_call' ? (
              <OnCallModule userRole={currentRole} activeTenant={activeTenant || tenants[0]} />
            ) : activeModule === 'status_page' ? (
              <StatusPageModule userRole={currentRole} activeTenant={activeTenant || tenants[0]} />
            ) : activeModule === 'ai_governance' ? (
              <div className="space-y-5">
                {governanceTab === 'audit' && canViewAudit ? (
                  <AuditComplianceModule
                    userRole={currentRole}
                    activeTenant={activeTenant || tenants[0]}
                    onNavigateModule={(moduleId) => navigateToModule(moduleId as ModuleId)}
                  />
                ) : governanceTab === 'finops' && canViewFinOps ? (
                  <FinOpsModule
                    userRole={currentRole}
                    activeTenant={activeTenant || tenants[0]}
                    onNavigateModule={(moduleId) => navigateToModule(moduleId as ModuleId)}
                  />
                ) : (
                  <AIGovernanceModule
                    userRole={currentRole}
                    activeTenant={activeTenant || tenants[0]}
                    onNavigateModule={(moduleId) => navigateToModule(moduleId as ModuleId)}
                  />
                )}
              </div>
            ) : activeModule === 'knowledge_base' ? (
              <KnowledgeBaseModule
                userRole={currentRole}
                activeTenant={activeTenant || tenants[0]}
                onNavigateModule={(moduleId) => navigateToModule(moduleId as ModuleId)}
              />
            ) : activeModule === 'multi_tenant' ? (
              <MultiTenantModule
                userRole={currentRole}
                activeTenant={activeTenant || tenants[0]}
                onNavigateModule={(moduleId) => navigateToModule(moduleId as ModuleId)}
              />
            ) : activeModule === 'integrations' ? (
              <IntegrationsModule
                userRole={currentRole}
                activeTenant={activeTenant || tenants[0]}
                onNavigateModule={(moduleId) => navigateToModule(moduleId as ModuleId)}
              />
            ) : activeModule === 'onboarding' ? (
              <OnboardingModule
                userRole={currentRole}
                userUid={userProfile?.uid}
                activeTenant={activeTenant || tenants[0]}
                onNavigateModule={(moduleId) => navigateToModule(moduleId)}
                onStartTour={(targetRole, previewOnly) => handleOpenTour(targetRole, previewOnly)}
              />
            ) : activeModule === 'api_explorer' ? (
              <ApiExplorerModule
                userRole={currentRole}
                activeTenant={activeTenant || tenants[0]}
              />
            ) : activeModule === 'settings' ? (
              <SettingsModule
                userRole={currentRole}
                activeTenant={activeTenant || tenants[0]}
                onNavigateModule={(moduleId) => navigateToModule(moduleId as ModuleId)}
              />
            ) : (
              <ModulePlaceholder
                moduleId={activeModule}
                title={activeNav.label}
                description={activeNav.description}
                userRole={currentRole}
                tenantName={activeTenant?.name || 'Apex Global Financial'}
              />
            )}
            </Suspense>
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        id="mobile-bottom-navigation"
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 min-h-16 pt-1 pb-[max(0.375rem,env(safe-area-inset-bottom,0px))] bg-[var(--hx-bg-rail)]/95 backdrop-blur-xl border-t border-[var(--hx-border)] z-30 px-1.5 flex items-center justify-around"
      >
        <button
          id="mobile-tab-overview"
          onClick={() => navigateToModule('overview')}
          className={`flex flex-col items-center justify-center gap-1 py-1.5 px-2.5 rounded-xl transition-colors cursor-pointer ${
            activeModule === 'overview' ? 'text-[var(--hx-accent-primary)] font-medium' : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)]'
          }`}
        >
          <Activity className="w-5 h-5" />
          <span className="text-[11px]">Overview</span>
        </button>

        {checkModuleAccess(currentRole, 'correlation') && (
          <button
            id="mobile-tab-correlation"
            onClick={() => navigateToModule('correlation')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-2.5 rounded-xl transition-colors cursor-pointer ${
              activeModule === 'correlation' ? 'text-[var(--hx-accent-primary)] font-medium' : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)]'
            }`}
          >
            <Layers className="w-5 h-5" />
            <span className="text-[11px]">Incidents</span>
          </button>
        )}

        {checkModuleAccess(currentRole, 'remediation') && (
          <button
            id="mobile-tab-remediation"
            onClick={() => navigateToModule('remediation')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-2.5 rounded-xl transition-colors cursor-pointer ${
              activeModule === 'remediation' ? 'text-[var(--hx-accent-primary)] font-medium' : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)]'
            }`}
          >
            <Zap className="w-5 h-5" />
            <span className="text-[11px]">Runbooks</span>
          </button>
        )}

        {checkModuleAccess(currentRole, 'integrations') && (
          <button
            id="mobile-tab-integrations"
            onClick={() => navigateToModule('integrations')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-2.5 rounded-xl transition-colors cursor-pointer ${
              activeModule === 'integrations'
                ? 'text-[var(--hx-accent-primary)] font-medium'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)]'
            }`}
          >
            <Network className="w-5 h-5" />
            <span className="text-[11px]">Webhooks</span>
          </button>
        )}

        <button
          id="mobile-tab-more"
          onClick={() => setMobileSidebarOpen(true)}
          className="flex flex-col items-center justify-center gap-1 py-1.5 px-2.5 rounded-xl text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] transition-colors cursor-pointer"
        >
          <Menu className="w-5 h-5" />
          <span className="text-[11px]">More</span>
        </button>
      </nav>

      {/* Bottom-Right Floating Healix AI Copilot Widget */}
      {checkModuleAccess(currentRole, 'gemini_chat') && (
        <GeminiChatbotWidget
          mode="console"
          variant="floating"
          controlledOpen={isCopilotDrawerOpen}
          onOpenChange={setIsCopilotDrawerOpen}
          currentModule={liveModuleContext}
          tenantName={activeTenant?.name || 'Healix Workspace'}
          userRole={currentRole}
          incidentId={selectedChatIncidentId}
          incidentTitle={availableIncidents.find((i) => i.id === selectedChatIncidentId)?.title}
          availableIncidents={availableIncidents}
          onSelectIncident={setSelectedChatIncidentId}
        />
      )}

      {/* Global Cmd/Ctrl+K Command Palette */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        modules={commandPaletteModules}
        incidents={availableIncidents}
        onNavigateModule={navigateToModule}
        onOpenIncidentInCopilot={(incId) => {
          setSelectedChatIncidentId(incId);
          setIsCopilotDrawerOpen(true);
        }}
      />

      {/* Interactive Persona-Based Product Tour (Console Spotlight Mode) */}
      <PlatformTourOverlay
        isOpen={isTourOpen}
        mode="console"
        userRole={tourPersonaRole || currentRole}
        userUid={userProfile?.uid}
        personaConfig={getEffectivePersonaConfig(tourPersonaRole || currentRole)}
        isPreviewRun={tourIsPreview}
        onClose={() => {
          setIsTourOpen(false);
          setTourIsPreview(false);
        }}
        onComplete={() => setHasCompletedTour(true)}
        onNavigateModule={navigateToModule}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        onOpenOnboarding={() => navigateToModule('onboarding')}
        canAccessModule={(modId) =>
          checkModuleAccess(currentRole, modId) && (modId !== 'multi_tenant' || isSuperAdmin)
        }
      />
    </div>
  );
};
