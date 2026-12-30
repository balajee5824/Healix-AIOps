import React, { useState, useRef, useEffect } from 'react';
import { 
  ChevronRight, 
  Home, 
  ArrowLeft, 
  History, 
  ChevronDown, 
  Sparkles, 
  Check, 
  Clock, 
  Building2, 
  Activity, 
  Network, 
  Layers, 
  Zap, 
  ShieldCheck, 
  BookOpen, 
  FileCheck, 
  DollarSign, 
  Settings as SettingsIcon,
  X,
  Compass,
  PhoneCall,
  Radio,
  GraduationCap,
  GitBranch,
  Terminal
} from 'lucide-react';
import { ModuleId, Tenant, UserRole } from '../types';
import { checkModuleAccess } from '../lib/rbac';

export interface BreadcrumbNavProps {
  activeModule: ModuleId;
  onNavigate: (moduleId: ModuleId) => void;
  activeTenant?: Tenant | null;
  historyTrail: ModuleId[];
  userRole?: UserRole;
  onGoBack?: () => void;
  onClearHistory?: () => void;
}

interface ModuleMeta {
  id: ModuleId;
  label: string;
  category: 'Core Operations' | 'Governance & Fleet';
  icon: React.ComponentType<{ className?: string }>;
  description: string;
  badge?: string;
}

export const MODULE_REGISTRY: Record<ModuleId, ModuleMeta> = {
  overview: {
    id: 'overview',
    label: 'Overview',
    category: 'Core Operations',
    icon: Activity,
    description: 'Fleet health score, active incident stream, and MTTR metrics'
  },
  decision_engine: {
    id: 'decision_engine',
    label: 'Decision Engine',
    category: 'Core Operations',
    icon: GitBranch,
    description: 'From raw signal to governed action — live flow, policies, simulator & scorecard'
  },
  gemini_chat: {
    id: 'gemini_chat',
    label: 'Healix Copilot',
    category: 'Core Operations',
    icon: Sparkles,
    description: 'Multi-turn autonomous SRE conversational copilot',
    badge: 'Copilot'
  },
  observability: {
    id: 'observability',
    label: 'Live Telemetry',
    category: 'Core Operations',
    icon: Network,
    description: 'Distributed trace spans, eBPF network telemetry, and log streaming'
  },
  correlation: {
    id: 'correlation',
    label: 'Incidents & Correlation',
    category: 'Core Operations',
    icon: Layers,
    description: 'Correlated incidents, SLM alert storm router & live telemetry'
  },
  remediation: {
    id: 'remediation',
    label: 'Remediation & Shadow Mode',
    category: 'Core Operations',
    icon: Zap,
    description: 'Autonomous playbook execution, shadow ROI & blast-radius guards'
  },
  ai_governance: {
    id: 'ai_governance',
    label: 'Governance & Audit',
    category: 'Governance & Fleet',
    icon: ShieldCheck,
    description: 'AI guardrails, immutable audit ledger & FinOps token economics'
  },
  ai_intelligence: {
    id: 'ai_intelligence',
    label: 'Alert Storm & SLM Router',
    category: 'Core Operations',
    icon: Compass,
    description: 'SLM-first model routing, alert storm clustering, incident memory & context compression',
    badge: 'SLM Router'
  },
  knowledge_base: {
    id: 'knowledge_base',
    label: 'Skills & SOPs',
    category: 'Core Operations',
    icon: BookOpen,
    description: 'SOP document ingestion, Claude-style skills & runbook library'
  },
  multi_tenant: {
    id: 'multi_tenant',
    label: 'Multi-Tenant Admin',
    category: 'Governance & Fleet',
    icon: Building2,
    description: 'Global enterprise tenant fleets, quota limits, and cross-cluster routing'
  },
  integrations: {
    id: 'integrations',
    label: 'Integrations & Webhooks',
    category: 'Governance & Fleet',
    icon: Network,
    description: 'Live alert webhooks, PagerDuty, Prometheus, Datadog, AWS & Slack'
  },
  audit: {
    id: 'audit',
    label: 'Audit & Compliance Ledger',
    category: 'Governance & Fleet',
    icon: FileCheck,
    description: 'Immutable cryptographic ledger of all autonomous AI actions'
  },
  finops: {
    id: 'finops',
    label: 'Cost & Token Economics',
    category: 'Governance & Fleet',
    icon: DollarSign,
    description: 'Cloud cost anomaly detection, rightsizing recommendations, and savings'
  },
  settings: {
    id: 'settings',
    label: 'Settings',
    category: 'Governance & Fleet',
    icon: SettingsIcon,
    description: 'Security credentials, API access tokens, and RBAC matrix policies'
  },
  on_call: {
    id: 'on_call',
    label: 'On-Call & Escalations',
    category: 'Core Operations',
    icon: PhoneCall,
    description: 'Rotation schedules, date-range overrides, and severity escalation policies'
  },
  status_page: {
    id: 'status_page',
    label: 'Status Page',
    category: 'Core Operations',
    icon: Radio,
    description: 'Live customer-facing service status derived from active incidents'
  },
  onboarding: {
    id: 'onboarding',
    label: 'Onboarding & RBAC',
    category: 'Governance & Fleet',
    icon: GraduationCap,
    description: 'Persona-based guided tours, onboarding checklists, and configurable RBAC'
  },
  api_explorer: {
    id: 'api_explorer',
    label: 'API Explorer & Webhooks',
    category: 'Governance & Fleet',
    icon: Terminal,
    description: 'Interactive API sandbox to test server endpoints and dispatch test webhooks'
  }
};

const PRIMARY_WORKSPACES: ModuleId[] = [
  'overview',
  'decision_engine',
  'correlation',
  'knowledge_base',
  'remediation',
  'integrations',
  'ai_governance',
  'onboarding',
  'settings',
  'multi_tenant',
];

export const BreadcrumbNav: React.FC<BreadcrumbNavProps> = ({
  activeModule,
  onNavigate,
  activeTenant,
  historyTrail,
  userRole = 'viewer',
  onGoBack,
  onClearHistory
}) => {
  const [showCategoryMenu, setShowCategoryMenu] = useState(false);
  const [showModuleMenu, setShowModuleMenu] = useState(false);
  const [showTrailHistory, setShowTrailHistory] = useState(false);

  const categoryMenuRef = useRef<HTMLDivElement>(null);
  const moduleMenuRef = useRef<HTMLDivElement>(null);
  const trailMenuRef = useRef<HTMLDivElement>(null);

  const currentMeta = MODULE_REGISTRY[activeModule] || MODULE_REGISTRY.overview;
  const CurrentIcon = currentMeta.icon;

  // Previous module in history
  const previousModuleId = historyTrail.length > 1 ? historyTrail[historyTrail.length - 2] : null;
  const previousMeta = previousModuleId ? MODULE_REGISTRY[previousModuleId] : null;

  // Allowed primary workspaces filtered by RBAC role
  const effectiveRole: UserRole = (userRole || 'viewer') as UserRole;
  const accessibleModules = PRIMARY_WORKSPACES
    .map((id) => MODULE_REGISTRY[id])
    .filter(
      (m) => (m.id !== 'multi_tenant' || effectiveRole === 'super_admin') && checkModuleAccess(effectiveRole, m.id)
    );

  // Sibling modules in the current category
  const siblingModules = accessibleModules.filter(
    (m) => m.category === currentMeta.category
  );

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (categoryMenuRef.current && !categoryMenuRef.current.contains(target)) {
        setShowCategoryMenu(false);
      }
      if (moduleMenuRef.current && !moduleMenuRef.current.contains(target)) {
        setShowModuleMenu(false);
      }
      if (trailMenuRef.current && !trailMenuRef.current.contains(target)) {
        setShowTrailHistory(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <nav
      id="healix-breadcrumb-nav"
      aria-label="Breadcrumb Path Navigation"
      className="w-full border-b border-white/[0.07] pb-3 flex items-center justify-between gap-3 text-xs text-zinc-400"
    >
      {/* Left Segment: Back Button & Clean Contextual Breadcrumbs */}
      <div className="flex items-center gap-2 min-w-0">
        {previousMeta && onGoBack && (
          <>
            <button
              id="breadcrumb-back-button"
              onClick={onGoBack}
              title={`Step back to ${previousMeta.label}`}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200 border border-white/[0.08] shrink-0 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span className="hidden sm:inline">Back</span>
            </button>
            <span className="text-white/15 hidden sm:inline">|</span>
          </>
        )}

        <ol className="flex items-center gap-1 sm:gap-1.5 list-none p-0 m-0 min-w-0 flex-wrap">
          {/* Root / Overview */}
          <li className="flex items-center shrink-0">
            <button
              id="breadcrumb-home-link"
              onClick={() => onNavigate('overview')}
              className={`flex items-center gap-1.5 px-1.5 py-1 rounded-md transition-colors cursor-pointer shrink-0 ${
                activeModule === 'overview'
                  ? 'text-white font-medium'
                  : 'hover:text-white text-zinc-400'
              }`}
              title="Return to Healix Overview"
            >
              <Home className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span className="hidden md:inline">Healix</span>
            </button>
          </li>

          <li aria-hidden="true" className="text-zinc-600 flex items-center shrink-0">
            <ChevronRight className="w-3.5 h-3.5" />
          </li>

          {/* Category Crumb with Sibling Switcher Dropdown */}
          <li className="relative flex items-center shrink-0" ref={categoryMenuRef}>
            <button
              id="breadcrumb-category-button"
              onClick={() => setShowCategoryMenu(!showCategoryMenu)}
              className="flex items-center gap-1 px-2 py-1 rounded-md transition-colors font-medium cursor-pointer hover:bg-white/[0.05] text-zinc-400 hover:text-white shrink-0 whitespace-nowrap"
              title={`Category: ${currentMeta.category}. Click to browse category modules.`}
            >
              <span>{currentMeta.category}</span>
              <ChevronDown className="w-3 h-3 opacity-60 shrink-0" />
            </button>

            {showCategoryMenu && (
              <div
                className="absolute left-0 top-full mt-1.5 w-64 rounded-xl border p-2 z-50 shadow-2xl bg-[#0B0D14] border-white/10 text-white"
              >
                <div className="px-2.5 py-1.5 text-xs font-medium text-zinc-400 border-b border-white/[0.07] mb-1">
                  {currentMeta.category}
                </div>
                <div className="space-y-0.5">
                  {siblingModules.map((m) => {
                    const Icon = m.icon;
                    const isCurrent = m.id === activeModule;
                    return (
                      <button
                        key={m.id}
                        id={`breadcrumb-cat-jump-${m.id}`}
                        onClick={() => {
                          onNavigate(m.id);
                          setShowCategoryMenu(false);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-sky-500/15 text-white font-medium'
                            : 'hover:bg-white/[0.05] text-zinc-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          <span className="truncate">{m.label}</span>
                        </div>
                        {isCurrent && <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </li>

          <li aria-hidden="true" className="text-zinc-600 flex items-center shrink-0">
            <ChevronRight className="w-3.5 h-3.5" />
          </li>

          {/* Current Module with Quick Switcher */}
          <li className="relative flex items-center shrink-0" ref={moduleMenuRef}>
            <button
              id="breadcrumb-active-module-button"
              onClick={() => setShowModuleMenu(!showModuleMenu)}
              aria-current="page"
              className="flex items-center gap-1.5 px-2 py-1 rounded-md font-medium transition-colors cursor-pointer text-white hover:bg-white/[0.05] shrink-0 whitespace-nowrap"
              title="Current Module. Click to switch to another module."
            >
              <CurrentIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="whitespace-nowrap">{currentMeta.label}</span>
              <ChevronDown className="w-3 h-3 text-zinc-400 shrink-0" />
            </button>

            {showModuleMenu && (
              <div
                className="absolute left-0 top-full mt-1.5 w-72 rounded-xl border p-2 z-50 shadow-2xl bg-[#0B0D14] border-white/10 text-white"
              >
                <div className="px-2.5 py-1.5 text-xs font-medium text-zinc-400 border-b border-white/[0.07] mb-1 flex items-center justify-between">
                  <span>Switch Module</span>
                  <span className="tabular-nums">{accessibleModules.length}</span>
                </div>
                <div className="max-h-72 overflow-y-auto space-y-0.5">
                  {accessibleModules.map((m) => {
                    const Icon = m.icon;
                    const isCurrent = m.id === activeModule;
                    return (
                      <button
                        key={m.id}
                        id={`breadcrumb-mod-switch-${m.id}`}
                        onClick={() => {
                          onNavigate(m.id);
                          setShowModuleMenu(false);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-sky-500/15 text-white font-medium'
                            : 'hover:bg-white/[0.05] text-zinc-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <Icon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          <div className="truncate">
                            <div className="font-medium truncate">{m.label}</div>
                            <div className="text-xs text-zinc-500 truncate">{m.category}</div>
                          </div>
                        </div>
                        {isCurrent && <Check className="w-3.5 h-3.5 text-sky-400 shrink-0 ml-1.5" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </li>
        </ol>
      </div>

      {/* Right Segment: Traversal History */}
      <div className="flex items-center gap-2 shrink-0" ref={trailMenuRef}>
        <div className="relative">
          <button
            id="breadcrumb-history-trail-button"
            onClick={() => setShowTrailHistory(!showTrailHistory)}
            title="View session module history"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer bg-white/[0.03] hover:bg-white/[0.07] text-zinc-300 border border-white/[0.07] whitespace-nowrap"
          >
            <History className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden md:inline">History</span>
            <span className="tabular-nums text-zinc-400">({historyTrail.length})</span>
            <ChevronDown className="w-3 h-3 opacity-60" />
          </button>

          {showTrailHistory && (
            <div
              className="absolute right-0 top-full mt-1.5 w-80 rounded-xl border p-3 z-50 shadow-2xl space-y-2.5 bg-[#0B0D14] border-white/10 text-white"
            >
              <div className="flex items-center justify-between pb-2 border-b border-white/[0.07]">
                <span className="text-xs font-semibold text-white">Session History</span>
                {historyTrail.length > 1 && onClearHistory && (
                  <button
                    id="breadcrumb-clear-history-button"
                    onClick={() => {
                      onClearHistory();
                      setShowTrailHistory(false);
                    }}
                    className="text-xs text-zinc-400 hover:text-rose-400 transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
                {historyTrail.map((moduleId, index) => {
                  const m = MODULE_REGISTRY[moduleId] || MODULE_REGISTRY.overview;
                  const Icon = m.icon;
                  const isCurrent = index === historyTrail.length - 1;
                  const stepNum = index + 1;

                  return (
                    <button
                      key={`${moduleId}-${index}`}
                      id={`breadcrumb-trail-step-${index}`}
                      onClick={() => {
                        onNavigate(moduleId);
                        setShowTrailHistory(false);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-sky-500/15 text-white font-medium'
                          : 'hover:bg-white/[0.05] text-zinc-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-5 h-5 rounded-md bg-white/[0.06] text-xs font-mono tabular-nums flex items-center justify-center text-zinc-400 shrink-0">
                          {stepNum}
                        </span>
                        <Icon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        <span className="truncate">{m.label}</span>
                      </div>
                      <span className="text-xs text-zinc-500 shrink-0 ml-2">
                        {isCurrent ? 'Current' : 'Open'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
};
