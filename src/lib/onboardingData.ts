import { ModuleAction, ModuleId, UserRole } from '../types';
import {
  DashboardWidgetId,
  OnboardingChecklistItem,
  PersonaConfig,
  PersonaTourStep,
  UserOnboardingProgress,
} from '../types/onboarding';
import {
  auth,
  db,
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  limit,
  onSnapshot,
  writeBatch,
  cleanFirestoreData,
} from './firebase';

export const PERSONA_CONFIGS_STORAGE_KEY = 'healix_persona_rbac_configs_v1';
export const ONBOARDING_PROGRESS_KEY_PREFIX = 'healix_onboarding_progress_v1_';
export const ONBOARDING_UPDATED_EVENT = 'healix:onboarding-rbac-updated';
import { createAuditLogEntry } from './auditData';

let personaConfigsMemoryCache: Record<UserRole, PersonaConfig> | null = null;
const onboardingProgressMemoryCache = new Map<string, UserOnboardingProgress>();

export const ALL_CONSOLE_MODULES: {
  id: ModuleId;
  label: string;
  group: 'Core Operations' | 'Governance & Fleet';
  description: string;
}[] = [
  { id: 'overview', label: 'Overview', group: 'Core Operations', description: 'KPI cards, analytics charts, fleet telemetry & active incidents' },
  { id: 'decision_engine', label: 'Decision Engine', group: 'Core Operations', description: 'Live signal routing, governance policies, simulator & scorecard' },
  { id: 'correlation', label: 'Incidents & Correlation', group: 'Core Operations', description: 'Alert storm clustering, SLM routing & live telemetry' },
  { id: 'knowledge_base', label: 'Skills & SOPs', group: 'Core Operations', description: 'Document-to-SOP ingestion & skill packages' },
  { id: 'remediation', label: 'Shadow & Remediation', group: 'Core Operations', description: 'Runbooks, Playbook Editor, Shadow ROI & custom agents' },
  { id: 'on_call', label: 'On-Call & Escalation', group: 'Core Operations', description: 'Rotation schedules, overrides & escalation policies' },
  { id: 'status_page', label: 'Status Page', group: 'Core Operations', description: 'Customer-facing service status & SLA uptime graphs' },
  { id: 'integrations', label: 'Integrations & Webhooks', group: 'Governance & Fleet', description: 'Live alert webhooks, Slack, PagerDuty & cloud connectors' },
  { id: 'ai_governance', label: 'Governance & Audit', group: 'Governance & Fleet', description: 'AI kill-switches, compliance ledger & FinOps controls' },
  { id: 'audit', label: 'Audit Ledger', group: 'Governance & Fleet', description: 'Immutable forensic ledger for SOC 2 / ISO 27001' },
  { id: 'finops', label: 'FinOps & Token Economics', group: 'Governance & Fleet', description: 'Cloud rightsizing & AI spend governance' },
  { id: 'onboarding', label: 'Onboarding & RBAC', group: 'Governance & Fleet', description: 'Persona tours, checklists & configurable access policies' },
  { id: 'settings', label: 'Settings', group: 'Governance & Fleet', description: 'Theme, profile preferences & API keys' },
  { id: 'multi_tenant', label: 'Multi-Tenant Admin', group: 'Governance & Fleet', description: 'Global tenant isolation, quotas & cross-cluster routing' },
  { id: 'gemini_chat', label: 'Healix AI Copilot', group: 'Core Operations', description: 'Floating context-aware operational copilot' },
];

export const DASHBOARD_WIDGET_META: { id: DashboardWidgetId; label: string; description: string }[] = [
  { id: 'onboarding_widget', label: 'Onboarding Banner', description: 'Compact persona progress & quick tour replay strip' },
  { id: 'kpis', label: 'Executive KPI Cards', description: '6 top-line metric cards with micro sparklines' },
  { id: 'analytics_charts', label: 'Analytics Charts', description: 'Incident trend, donut outcomes, success rate & layer bars' },
  { id: 'fleet_telemetry', label: 'Fleet Telemetry', description: 'On-prem & public cloud noise-reduction curve' },
  { id: 'top_agents', label: 'Top Agents & Responders', description: 'Leading autonomous agents and on-call squads' },
  { id: 'active_incidents', label: 'Active Incidents Table', description: 'Sortable live incident queue with owner & severity' },
  { id: 'monitoring_layers', label: 'Monitoring Layers', description: 'Hybrid infrastructure layer health grid' },
];

const ALL_WIDGETS_ON: Record<DashboardWidgetId, boolean> = {
  onboarding_widget: true,
  kpis: true,
  analytics_charts: true,
  fleet_telemetry: true,
  top_agents: true,
  active_incidents: true,
  monitoring_layers: true,
};

export const ALL_MODULE_ACTIONS: ModuleAction[] = ['read', 'write', 'approve', 'delete', 'admin'];

const NOW_ISO = new Date().toISOString();

export const DEFAULT_PERSONA_CONFIGS: Record<UserRole, PersonaConfig> = {
  super_admin: {
    role: 'super_admin',
    personaLabel: 'Platform Admin',
    personaTagline: 'Full global control across tenants, RBAC policies, onboarding journeys, and autonomous guardrails.',
    accentHex: '#18B8E6',
    defaultLandingModule: 'overview',
    autoLaunchTour: true,
    allowedModules: [
      'overview', 'decision_engine', 'gemini_chat', 'observability', 'correlation', 'remediation',
      'ai_governance', 'ai_intelligence', 'knowledge_base', 'multi_tenant',
      'integrations', 'audit', 'finops', 'settings', 'on_call', 'status_page', 'onboarding',
    ],
    moduleActions: {
      overview: ['read', 'write', 'admin'],
      decision_engine: ['read', 'write', 'admin'],
      gemini_chat: ['read', 'write', 'admin'],
      observability: ['read', 'write', 'admin'],
      correlation: ['read', 'write', 'admin'],
      remediation: ['read', 'write', 'approve', 'delete', 'admin'],
      ai_governance: ['read', 'write', 'admin'],
      ai_intelligence: ['read', 'write', 'admin'],
      knowledge_base: ['read', 'write', 'admin'],
      multi_tenant: ['read', 'write', 'delete', 'admin'],
      integrations: ['read', 'write', 'admin'],
      audit: ['read', 'write', 'admin'],
      finops: ['read', 'write', 'admin'],
      settings: ['read', 'write', 'admin'],
      on_call: ['read', 'write', 'admin'],
      status_page: ['read', 'write', 'admin'],
      onboarding: ['read', 'write', 'admin'],
    },
    visibleDashboardWidgets: { ...ALL_WIDGETS_ON },
    canApproveHighRisk: true,
    canManageTenants: true,
    canManageUsers: true,
    canViewAuditLogs: true,
    contextualTip: {
      id: 'tip-admin-rbac',
      title: 'Admin Tip · Customize Persona Access',
      message: 'Configure sidebar visibility, Overview widgets, permissions, and first-login tours for every role inside Onboarding & RBAC.',
      ctaLabel: 'Open RBAC Studio',
      targetModule: 'onboarding',
    },
    checklist: [
      {
        id: 'adm-1',
        title: 'Review multi-tenant fleet isolation',
        description: 'Verify cluster counts, on-prem sites, and quotas across active enterprise tenants.',
        estimatedMinutes: 3,
        targetModule: 'multi_tenant',
        tip: 'Use the tenant switcher in the top header to isolate views per customer.',
      },
      {
        id: 'adm-2',
        title: 'Customize persona RBAC & onboarding journeys',
        description: 'Tailor navigation visibility, permissions, and dashboard widgets per role.',
        estimatedMinutes: 5,
        targetModule: 'onboarding',
        tip: 'Changes propagate live across the floating rail, command palette, and Overview.',
      },
      {
        id: 'adm-3',
        title: 'Verify AI Governance kill-switches & budgets',
        description: 'Confirm autonomous remediation spend caps and SOC 2 audit ledger integrity.',
        estimatedMinutes: 4,
        targetModule: 'ai_governance',
        tip: 'Check immutable evidence exports under Governance & Audit.',
      },
      {
        id: 'adm-4',
        title: 'Inspect live webhook ingestion endpoint',
        description: 'Validate Prometheus, Datadog, or CloudWatch payloads in zero-write Shadow Mode.',
        estimatedMinutes: 4,
        targetModule: 'integrations',
        tip: 'Test malformed payloads to confirm graceful error surfacing.',
      },
    ],
    tourSteps: [
      {
        id: 'admin-welcome',
        number: 1,
        eyebrow: 'Platform Admin · Step 1',
        title: 'Welcome, Platform Admin',
        summary: 'You hold global oversight across every tenant, RBAC role, onboarding journey, and autonomous remediation guardrail in Healix.',
        highlights: [
          'Manage multi-tenant isolation across on-premises and public cloud sites',
          'Customize navigation, dashboard widgets, permissions, and tours per persona',
          'Enforce enterprise compliance, FinOps budgets, and AI kill-switches',
        ],
        valueLine: 'Centralize least-privilege governance while keeping autonomous operations fast and safe.',
        targetModule: 'overview',
      },
      {
        id: 'admin-overview',
        number: 2,
        eyebrow: 'Platform Admin · Step 2',
        title: 'Executive KPIs & Analytics Intelligence',
        summary: 'Track total SOPs & playbooks, active incidents, autonomous success rate, MTTR, and pending RBAC approvals with interactive 7D/30D/90D charts.',
        highlights: [
          'Click any KPI card to drill straight into its operational module',
          'Toggle dashboard widget visibility per persona from Onboarding & RBAC',
        ],
        valueLine: 'Spot fleet-wide bottlenecks and automation ROI at a single glance.',
        targetModule: 'overview',
        targetSelector: '#sidebar-nav-overview',
      },
      {
        id: 'admin-rbac',
        number: 3,
        eyebrow: 'Platform Admin · Step 3',
        title: 'Onboarding & RBAC Studio',
        summary: 'Open Onboarding & RBAC to configure persona tours, checklist milestones, module visibility, granular permissions, and default landing pages.',
        highlights: [
          'Changes update the floating sidebar rail, Overview widgets, and Command Palette live',
          'Preview any persona’s first-login product tour with one click',
        ],
        valueLine: 'Onboard SREs, managers, auditors, and executives with zero manual hand-holding.',
        targetModule: 'onboarding',
        targetSelector: '#sidebar-nav-onboarding',
        interactiveAction: 'open_onboarding',
        interactiveLabel: 'Open Onboarding & RBAC Studio',
      },
      {
        id: 'admin-governance',
        number: 4,
        eyebrow: 'Platform Admin · Step 4',
        title: 'Governance, Audit & Multi-Tenant Control',
        summary: 'Inspect immutable forensic logs, AI spend ceilings, and tenant isolation settings across your global enterprise footprint.',
        highlights: [
          'SOC 2 & ISO 27001 ready append-only audit trails',
          'Role-scoped FinOps rightsizing and emergency model kill-switches',
        ],
        valueLine: 'Prove compliance and protect production blast radius before approving changes.',
        targetModule: 'ai_governance',
        targetSelector: '#sidebar-nav-ai_governance',
      },
      {
        id: 'admin-search',
        number: 5,
        eyebrow: 'Platform Admin · Step 5',
        title: 'Instant Navigation with Cmd / Ctrl + K',
        summary: 'Jump straight to any workspace, persona setting, audit log, or incident using the global command palette or top search bar.',
        highlights: [
          'Automatically respects every role’s configured module access',
          'Switch RBAC preview roles anytime from the top-right user menu',
        ],
        valueLine: 'Verify least-privilege UX across all six personas in seconds.',
        targetSelector: '#command-palette-trigger',
        interactiveAction: 'open_command_palette',
        interactiveLabel: 'Try Command Palette',
      },
    ],
    resources: [
      { id: 'res-adm-1', title: 'Enterprise RBAC & Least-Privilege Architecture', category: 'guide', duration: '6 min read', summary: 'Best practices for segmenting Super Admin, Tenant Admin, Approver, SRE, and Auditor access.', targetModule: 'onboarding', tags: ['RBAC', 'Security'] },
      { id: 'res-adm-2', title: 'Multi-Tenant Onboarding Checklist', category: 'walkthrough', duration: '4 min', summary: 'End-to-end guide for provisioning a new hybrid on-prem + AWS tenant workspace.', targetModule: 'multi_tenant', tags: ['Tenants', 'Setup'] },
      { id: 'res-adm-3', title: 'AI Governance & Kill-Switch Runbook', category: 'playbook', duration: '5 min', summary: 'How to enforce spend guardrails and respond to autonomous drift alerts.', targetModule: 'ai_governance', tags: ['Governance', 'SOC 2'] },
      { id: 'res-adm-4', title: 'Keyboard & Command Palette Cheatsheet', category: 'cheatsheet', duration: '2 min', summary: 'Fast shortcuts for switching tenants, previewing roles, and reviewing incidents.', targetModule: 'overview', tags: ['Productivity'] },
    ],
    updatedAt: NOW_ISO,
  },

  tenant_admin: {
    role: 'tenant_admin',
    personaLabel: 'Operations Manager',
    personaTagline: 'Oversee service SLAs, on-call coverage, Shadow Mode ROI, team permissions, and customer status updates.',
    accentHex: '#8B5CF6',
    defaultLandingModule: 'overview',
    autoLaunchTour: true,
    allowedModules: [
      'overview', 'decision_engine', 'gemini_chat', 'observability', 'correlation', 'remediation',
      'ai_governance', 'ai_intelligence', 'knowledge_base', 'integrations',
      'audit', 'finops', 'settings', 'on_call', 'status_page', 'onboarding',
    ],
    moduleActions: {
      overview: ['read', 'write', 'admin'],
      decision_engine: ['read', 'write', 'admin'],
      gemini_chat: ['read', 'write', 'admin'],
      observability: ['read', 'write', 'admin'],
      correlation: ['read', 'write', 'admin'],
      remediation: ['read', 'write', 'approve', 'admin'],
      ai_governance: ['read', 'write'],
      ai_intelligence: ['read', 'write'],
      knowledge_base: ['read', 'write', 'admin'],
      multi_tenant: [],
      integrations: ['read', 'write', 'admin'],
      audit: ['read', 'write', 'admin'],
      finops: ['read', 'write'],
      settings: ['read', 'write', 'admin'],
      on_call: ['read', 'write', 'admin'],
      status_page: ['read', 'write', 'admin'],
      onboarding: ['read', 'write', 'admin'],
    },
    visibleDashboardWidgets: { ...ALL_WIDGETS_ON },
    canApproveHighRisk: true,
    canManageTenants: false,
    canManageUsers: true,
    canViewAuditLogs: true,
    contextualTip: {
      id: 'tip-ops-mgr',
      title: 'Manager Tip · Track SLA & On-Call Coverage',
      message: 'Review live SLA uptime graphs in Status Page and ensure every Critical severity maps to an active escalation policy.',
      ctaLabel: 'Check On-Call',
      targetModule: 'on_call',
    },
    checklist: [
      {
        id: 'mgr-1',
        title: 'Inspect SLA uptime & incident trend analytics',
        description: 'Review 7D/30D/90D uptime health and active customer-impacting incidents.',
        estimatedMinutes: 3,
        targetModule: 'status_page',
        tip: 'Post transparent status updates directly to the customer timeline.',
      },
      {
        id: 'mgr-2',
        title: 'Audit on-call rotation & escalation steps',
        description: 'Ensure primary/secondary responders and overrides are configured cleanly.',
        estimatedMinutes: 4,
        targetModule: 'on_call',
        tip: 'New Critical webhook alerts auto-assign the current on-call engineer.',
      },
      {
        id: 'mgr-3',
        title: 'Review Shadow Mode ROI & team approvals',
        description: 'Evaluate autonomous recovery savings and action any pending high-risk gates.',
        estimatedMinutes: 4,
        targetModule: 'remediation',
        tip: 'Check the Playbook Editor tab to review visual recovery workflows.',
      },
      {
        id: 'mgr-4',
        title: 'Configure team onboarding checklist',
        description: 'Adjust module visibility and onboarding tasks for your organization’s roles.',
        estimatedMinutes: 5,
        targetModule: 'onboarding',
        tip: 'Use Persona Preview to verify what new SREs see on day one.',
      },
    ],
    tourSteps: [
      {
        id: 'mgr-welcome',
        number: 1,
        eyebrow: 'Operations Manager · Step 1',
        title: 'Welcome to Your Operations Command Center',
        summary: 'Monitor team responsiveness, SLA uptime, MTTR trends, and autonomous remediation ROI across your tenant.',
        highlights: [
          'Executive KPI cards & interactive analytics on Overview',
          'Live customer-facing Status Page derived from active incidents',
          'Approve high-risk actions and manage team onboarding policies',
        ],
        valueLine: 'Keep reliability targets green while reducing manual escalation toil.',
        targetModule: 'overview',
      },
      {
        id: 'mgr-oncall',
        number: 2,
        eyebrow: 'Operations Manager · Step 2',
        title: 'On-Call Schedules & Escalation Policies',
        summary: 'Configure daily or weekly engineer rotations, temporary overrides, and multi-step escalation rules tied to incident severity.',
        highlights: [
          'Automatic owner assignment for incoming Critical alerts',
          'Clear handoff tracking across hybrid on-prem and cloud teams',
        ],
        valueLine: 'Guarantee no critical alert ever stalls waiting for an owner.',
        targetModule: 'on_call',
        targetSelector: '#sidebar-nav-on_call',
      },
      {
        id: 'mgr-status',
        number: 3,
        eyebrow: 'Operations Manager · Step 3',
        title: 'Customer Status Page & SLA Analytics',
        summary: 'Track live SLA uptime bands, severity trends, and publish real-time incident updates to stakeholders.',
        highlights: [
          'Auto-derived Operational / Degraded / Outage component states',
          'Manual incident timeline updates with real timestamps',
        ],
        valueLine: 'Communicate proactively during outages with zero spreadsheet sync.',
        targetModule: 'status_page',
        targetSelector: '#sidebar-nav-status_page',
      },
      {
        id: 'mgr-remediation',
        number: 4,
        eyebrow: 'Operations Manager · Step 4',
        title: 'Shadow Mode ROI & Approval Gates',
        summary: 'Review time saved, autonomous success rate, and sign off on guarded high-blast-radius remediations.',
        highlights: [
          'Atomic approval lock prevents duplicate concurrent sign-offs',
          'Visual Playbook Editor makes recovery workflows easy to audit',
        ],
        valueLine: 'Scale automation safely with human-in-the-loop accountability.',
        targetModule: 'remediation',
        targetSelector: '#sidebar-nav-remediation',
      },
    ],
    resources: [
      { id: 'res-mgr-1', title: 'Operational SLA & MTTR Reporting Guide', category: 'guide', duration: '4 min read', summary: 'How to interpret Overview analytics and export status evidence for leadership reviews.', targetModule: 'overview', tags: ['KPIs', 'SLA'] },
      { id: 'res-mgr-2', title: 'Designing Fair On-Call Rotations', category: 'walkthrough', duration: '5 min', summary: 'Configuring rotation cadence, overrides, and severity escalation chains.', targetModule: 'on_call', tags: ['On-Call'] },
      { id: 'res-mgr-3', title: 'Stakeholder Status Communication Playbook', category: 'playbook', duration: '3 min', summary: 'Templates for publishing clear updates during degraded or outage events.', targetModule: 'status_page', tags: ['Comms'] },
    ],
    updatedAt: NOW_ISO,
  },

  ops_engineer: {
    role: 'ops_engineer',
    personaLabel: 'SRE Engineer',
    personaTagline: 'Triage correlated incidents, author visual SOP playbooks, wire webhooks, and test recovery workflows safely.',
    accentHex: '#10B981',
    defaultLandingModule: 'overview',
    autoLaunchTour: true,
    allowedModules: [
      'overview', 'decision_engine', 'gemini_chat', 'observability', 'correlation', 'remediation',
      'ai_governance', 'ai_intelligence', 'knowledge_base', 'integrations',
      'settings', 'on_call', 'status_page', 'onboarding',
    ],
    moduleActions: {
      overview: ['read'],
      decision_engine: ['read'],
      gemini_chat: ['read', 'write'],
      observability: ['read', 'write'],
      correlation: ['read', 'write'],
      remediation: ['read', 'write'],
      ai_governance: ['read'],
      ai_intelligence: ['read', 'write'],
      knowledge_base: ['read', 'write'],
      multi_tenant: [],
      integrations: ['read'],
      audit: [],
      finops: [],
      settings: ['read'],
      on_call: ['read', 'write'],
      status_page: ['read', 'write'],
      onboarding: ['read'],
    },
    visibleDashboardWidgets: {
      onboarding_widget: true,
      kpis: true,
      analytics_charts: true,
      fleet_telemetry: true,
      top_agents: true,
      active_incidents: true,
      monitoring_layers: true,
    },
    canApproveHighRisk: false,
    canManageTenants: false,
    canManageUsers: false,
    canViewAuditLogs: false,
    contextualTip: {
      id: 'tip-sre-playbook',
      title: 'SRE Tip · Try the Visual Playbook Editor',
      message: 'Drag diagnostics, decision branches, and health checks onto the canvas in Shadow & Remediation, then run a dry-run simulation.',
      ctaLabel: 'Open Playbooks',
      targetModule: 'remediation',
    },
    checklist: [
      {
        id: 'sre-1',
        title: 'Triage an active correlated incident',
        description: 'Open Incidents & Correlation to inspect clustered signals and root-cause context.',
        estimatedMinutes: 3,
        targetModule: 'correlation',
        tip: 'Switch tabs inside Correlation to inspect Live Telemetry and Alert Storm routing.',
      },
      {
        id: 'sre-2',
        title: 'Design & simulate a visual SOP playbook',
        description: 'Launch Shadow & Remediation → Playbook Editor and run a dry-run simulation.',
        estimatedMinutes: 5,
        targetModule: 'remediation',
        tip: 'Try injecting a step failure in the Simulation panel to verify retry logic.',
      },
      {
        id: 'sre-3',
        title: 'Browse or upload an operational SOP',
        description: 'Review structured runbooks inside Skills & SOPs to bind to agents.',
        estimatedMinutes: 3,
        targetModule: 'knowledge_base',
        tip: 'Uploaded docs convert into structured Markdown recovery procedures.',
      },
      {
        id: 'sre-4',
        title: 'Check your on-call shift & overrides',
        description: 'Verify when you are scheduled on primary or secondary rotation.',
        estimatedMinutes: 2,
        targetModule: 'on_call',
        tip: 'Add a date-range override anytime you need coverage swap.',
      },
    ],
    tourSteps: [
      {
        id: 'sre-welcome',
        number: 1,
        eyebrow: 'SRE Engineer · Step 1',
        title: 'Welcome, SRE Engineer',
        summary: 'Your workspace is focused on fast triage, alert correlation, visual recovery playbooks, and zero-risk Shadow Mode verification.',
        highlights: [
          'Correlated incident clusters cut alert storm noise automatically',
          'Visual drag-and-drop Playbook Editor with branching & simulation',
          'Context-aware Healix Copilot pinned bottom-right',
        ],
        valueLine: 'Resolve complex hybrid on-prem & cloud incidents in seconds instead of hours.',
        targetModule: 'overview',
      },
      {
        id: 'sre-correlation',
        number: 2,
        eyebrow: 'SRE Engineer · Step 2',
        title: 'Incidents & Correlation Hub',
        summary: 'Investigate related alerts collapsed into single root-cause clusters, browse Live Telemetry, and review SLM Alert Storm routing.',
        highlights: [
          'Filter by Public Cloud, On-Premises, severity, and service layer',
          'Check pre-deploy immune gate risk signals before rolling out',
        ],
        valueLine: 'Start every investigation with root cause already correlated.',
        targetModule: 'correlation',
        targetSelector: '#sidebar-nav-correlation',
      },
      {
        id: 'sre-playbooks',
        number: 3,
        eyebrow: 'SRE Engineer · Step 3',
        title: 'Visual Playbook Editor & Simulation',
        summary: 'Inside Shadow & Remediation, open the Playbook Editor tab to wire diagnostics, condition branches, retries, health checks, and approval gates.',
        highlights: [
          'Click output ports → input ports to wire True / False branches',
          'Use Dry-Run Simulation with optional failure injection to verify safety',
        ],
        valueLine: 'Build resilient recovery workflows you can trust in production.',
        targetModule: 'remediation',
        targetSelector: '#sidebar-nav-remediation',
      },
      {
        id: 'sre-sops',
        number: 4,
        eyebrow: 'SRE Engineer · Step 4',
        title: 'Skills & SOP Knowledge Base',
        summary: 'Upload Markdown/PDF runbooks to generate structured agent SOPs ready for dispatch inside playbooks and Copilot.',
        highlights: [
          'Versioned SOP library linked to autonomous agents',
          'Preview & edit step instructions right inside the browser',
        ],
        valueLine: 'Turn tribal runbook docs into executable recovery knowledge.',
        targetModule: 'knowledge_base',
        targetSelector: '#sidebar-nav-knowledge_base',
      },
    ],
    resources: [
      { id: 'res-sre-1', title: 'Building Resilient Visual Playbooks', category: 'walkthrough', duration: '6 min', summary: 'Using conditional branching, retry backoff, and health validation steps effectively.', targetModule: 'remediation', tags: ['Playbooks', 'Automation'] },
      { id: 'res-sre-2', title: 'Webhook Shadow Mode Payload Reference', category: 'cheatsheet', duration: '3 min', summary: 'JSON schemas for Prometheus Alertmanager, PagerDuty, Datadog, and CloudWatch.', targetModule: 'integrations', tags: ['Webhooks', 'JSON'] },
      { id: 'res-sre-3', title: 'Correlating On-Prem & Cloud Signals', category: 'guide', duration: '5 min read', summary: 'How Healix links VMware ESXi, BGP flaps, and AWS RDS spikes into one incident.', targetModule: 'correlation', tags: ['Hybrid', 'Triage'] },
    ],
    updatedAt: NOW_ISO,
  },

  approver: {
    role: 'approver',
    personaLabel: 'Risk Approver',
    personaTagline: 'Safeguard production with dual-operator approvals, blast-radius verification, and AI model kill-switches.',
    accentHex: '#F59E0B',
    defaultLandingModule: 'remediation',
    autoLaunchTour: true,
    allowedModules: [
      'overview', 'decision_engine', 'gemini_chat', 'observability', 'correlation', 'remediation',
      'ai_governance', 'ai_intelligence', 'knowledge_base', 'integrations',
      'finops', 'settings', 'on_call', 'status_page', 'onboarding',
    ],
    moduleActions: {
      overview: ['read'],
      decision_engine: ['read', 'write'],
      gemini_chat: ['read', 'write'],
      observability: ['read', 'write'],
      correlation: ['read', 'write'],
      remediation: ['read', 'write', 'approve'],
      ai_governance: ['read', 'write'],
      ai_intelligence: ['read', 'write'],
      knowledge_base: ['read', 'write'],
      multi_tenant: [],
      integrations: ['read'],
      audit: [],
      finops: ['read', 'write'],
      settings: ['read'],
      on_call: ['read', 'write'],
      status_page: ['read', 'write'],
      onboarding: ['read'],
    },
    visibleDashboardWidgets: { ...ALL_WIDGETS_ON },
    canApproveHighRisk: true,
    canManageTenants: false,
    canManageUsers: false,
    canViewAuditLogs: false,
    contextualTip: {
      id: 'tip-approver-gate',
      title: 'Approver Tip · Dual-Operator Safety Gate',
      message: 'High-risk remediations remain paused until you approve. Concurrent clicks are atomically guarded to prevent duplicate executions.',
      ctaLabel: 'Review Queue',
      targetModule: 'remediation',
    },
    checklist: [
      {
        id: 'app-1',
        title: 'Inspect pending high-risk remediation queue',
        description: 'Review blast-radius scope, rollback checkpoints, and approve or reject safely.',
        estimatedMinutes: 3,
        targetModule: 'remediation',
        tip: 'Use Playbook Editor simulations to test approval checkpoints visually.',
      },
      {
        id: 'app-2',
        title: 'Verify AI Governance kill-switch controls',
        description: 'Confirm emergency stop controls and spend thresholds for active agents.',
        estimatedMinutes: 3,
        targetModule: 'ai_governance',
        tip: 'You can pause autonomous dispatch for individual models in one click.',
      },
      {
        id: 'app-3',
        title: 'Check customer status impact before approving',
        description: 'Cross-check active outages on the Status Page prior to maintenance sign-off.',
        estimatedMinutes: 2,
        targetModule: 'status_page',
        tip: 'Status updates automatically reflect resolved incidents.',
      },
    ],
    tourSteps: [
      {
        id: 'app-welcome',
        number: 1,
        eyebrow: 'Risk Approver · Step 1',
        title: 'Welcome, Risk Approver',
        summary: 'You hold critical sign-off authority for high-blast-radius playbooks, autonomous model kill-switches, and FinOps guardrails.',
        highlights: [
          'Review pending high-risk remediation requests before execution',
          'Atomic concurrency lock prevents conflicting dual approvals',
          'Emergency AI model pause controls inside Governance & Audit',
        ],
        valueLine: 'Keep high-velocity automation bounded by deliberate human judgment.',
        targetModule: 'remediation',
      },
      {
        id: 'app-queue',
        number: 2,
        eyebrow: 'Risk Approver · Step 2',
        title: 'Guarded Remediation Queue',
        summary: 'Verify exact commands, target clusters, rollback checkpoints, and risk level before clicking Approve or Reject.',
        highlights: [
          'Test interactive approval gates inside the Playbook Editor simulation',
          'Track Shadow Mode ROI before promoting actions to auto-approve',
        ],
        valueLine: 'Approve with full blast-radius context every single time.',
        targetModule: 'remediation',
        targetSelector: '#sidebar-nav-remediation',
      },
      {
        id: 'app-gov',
        number: 3,
        eyebrow: 'Risk Approver · Step 3',
        title: 'AI Model Guardrails & FinOps',
        summary: 'Monitor autonomous agent spend, drift warnings, and activate kill-switches if an anomaly occurs.',
        highlights: [
          'Instant pause/resume controls for AI remediation engines',
          'FinOps spend limits keep inference costs predictable',
        ],
        valueLine: 'Control operational risk and cloud budget from one hub.',
        targetModule: 'ai_governance',
        targetSelector: '#sidebar-nav-ai_governance',
      },
    ],
    resources: [
      { id: 'res-app-1', title: 'High-Risk Remediation Review Checklist', category: 'cheatsheet', duration: '3 min', summary: 'Key checks for database drains, BGP failovers, and rolling restarts.', targetModule: 'remediation', tags: ['Approvals', 'Safety'] },
      { id: 'res-app-2', title: 'Emergency Kill-Switch Procedure', category: 'playbook', duration: '2 min', summary: 'Step-by-step guide to halting autonomous agents during unexpected incidents.', targetModule: 'ai_governance', tags: ['Guardrails'] },
    ],
    updatedAt: NOW_ISO,
  },

  auditor: {
    role: 'auditor',
    personaLabel: 'Compliance Auditor',
    personaTagline: 'Read-only access to forensic audit trails, autonomous AI action logs, and SOC 2 / ISO 27001 evidence.',
    accentHex: '#06B6D4',
    defaultLandingModule: 'ai_governance',
    autoLaunchTour: true,
    allowedModules: [
      'overview', 'decision_engine', 'gemini_chat', 'observability', 'correlation', 'remediation',
      'ai_governance', 'ai_intelligence', 'knowledge_base', 'integrations',
      'audit', 'finops', 'settings', 'on_call', 'status_page', 'onboarding',
    ],
    moduleActions: {
      overview: ['read'],
      decision_engine: ['read'],
      gemini_chat: ['read'],
      observability: ['read'],
      correlation: ['read'],
      remediation: ['read'],
      ai_governance: ['read'],
      ai_intelligence: ['read'],
      knowledge_base: ['read'],
      multi_tenant: [],
      integrations: ['read'],
      audit: ['read', 'admin'],
      finops: ['read'],
      settings: ['read'],
      on_call: ['read'],
      status_page: ['read'],
      onboarding: ['read'],
    },
    visibleDashboardWidgets: {
      onboarding_widget: true,
      kpis: true,
      analytics_charts: true,
      fleet_telemetry: false,
      top_agents: false,
      active_incidents: true,
      monitoring_layers: false,
    },
    canApproveHighRisk: false,
    canManageTenants: false,
    canManageUsers: false,
    canViewAuditLogs: true,
    contextualTip: {
      id: 'tip-auditor-ledger',
      title: 'Auditor Tip · Read-Only Forensic Access',
      message: 'Every change, remediation approval, and rollback is immutably logged under Governance & Audit → Audit Ledger.',
      ctaLabel: 'Open Audit Ledger',
      targetModule: 'audit',
    },
    checklist: [
      {
        id: 'aud-1',
        title: 'Inspect immutable Audit Ledger entries',
        description: 'Verify timestamped actor identity, action payload, and compliance status.',
        estimatedMinutes: 4,
        targetModule: 'audit',
        tip: 'Audit ledger documents are strictly append-only in Firestore rules.',
      },
      {
        id: 'aud-2',
        title: 'Review AI governance policies & risk tiers',
        description: 'Confirm high-risk automation requires documented dual approval.',
        estimatedMinutes: 3,
        targetModule: 'ai_governance',
        tip: 'Check FinOps tab for AI spend tracking and token governance.',
      },
      {
        id: 'aud-3',
        title: 'Verify incident response timeline & SLA adherence',
        description: 'Cross-reference public status updates against internal incident timestamps.',
        estimatedMinutes: 3,
        targetModule: 'status_page',
        tip: 'Use 30D / 90D views to validate SLA uptime compliance.',
      },
    ],
    tourSteps: [
      {
        id: 'aud-welcome',
        number: 1,
        eyebrow: 'Compliance Auditor · Step 1',
        title: 'Welcome, Compliance Auditor',
        summary: 'Your account has clean read-only visibility across operational telemetry and unrestricted access to forensic audit evidence.',
        highlights: [
          'Cannot alter runbooks, trigger actions, or modify configurations',
          'Full access to append-only compliance audit logs & evidence exports',
        ],
        valueLine: 'Audit every autonomous decision with complete cryptographic traceability.',
        targetModule: 'ai_governance',
      },
      {
        id: 'aud-ledger',
        number: 2,
        eyebrow: 'Compliance Auditor · Step 2',
        title: 'Governance & Forensic Audit Ledger',
        summary: 'Switch to the Audit Ledger tab inside Governance & Audit to filter actor actions, approvals, rollbacks, and export evidence.',
        highlights: [
          'Append-only ledger enforced at the database security rules layer',
          'Covers SOC 2, ISO 27001, and change-management controls',
        ],
        valueLine: 'Prepare audit evidence packets in minutes instead of weeks.',
        targetModule: 'ai_governance',
        targetSelector: '#sidebar-nav-ai_governance',
      },
      {
        id: 'aud-overview',
        number: 3,
        eyebrow: 'Compliance Auditor · Step 3',
        title: 'Tailored Compliance Overview',
        summary: 'Your dashboard keeps focus on high-level KPIs, remediation outcomes, and active incidents—reducing operational noise.',
        highlights: [
          'Administrators can customize visible Overview widgets per persona',
          'Replay this tour anytime from Onboarding & RBAC or the user menu',
        ],
        valueLine: 'Stay focused on governance outcomes without operational clutter.',
        targetModule: 'overview',
        targetSelector: '#sidebar-nav-overview',
      },
    ],
    resources: [
      { id: 'res-aud-1', title: 'SOC 2 & ISO 27001 Evidence Mapping', category: 'guide', duration: '5 min read', summary: 'Mapping Healix audit logs and RBAC approval gates to control frameworks.', targetModule: 'audit', tags: ['SOC 2', 'Compliance'] },
      { id: 'res-aud-2', title: 'Understanding Autonomous Risk Tiers', category: 'cheatsheet', duration: '2 min', summary: 'Quick reference for Low / Medium / High blast-radius playbook controls.', targetModule: 'remediation', tags: ['Risk'] },
    ],
    updatedAt: NOW_ISO,
  },

  viewer: {
    role: 'viewer',
    personaLabel: 'Executive Viewer',
    personaTagline: 'Focused read-only visibility into executive reliability KPIs, SLA trends, and customer service health.',
    accentHex: '#94A3B8',
    defaultLandingModule: 'overview',
    autoLaunchTour: true,
    allowedModules: ['overview', 'gemini_chat', 'knowledge_base', 'integrations', 'settings', 'status_page', 'onboarding'],
    moduleActions: {
      overview: ['read'],
      decision_engine: [],
      gemini_chat: ['read'],
      observability: [],
      correlation: [],
      remediation: [],
      ai_governance: [],
      ai_intelligence: [],
      knowledge_base: ['read'],
      multi_tenant: [],
      integrations: ['read'],
      audit: [],
      finops: [],
      settings: ['read'],
      on_call: [],
      status_page: ['read'],
      onboarding: ['read'],
    },
    visibleDashboardWidgets: {
      onboarding_widget: true,
      kpis: true,
      analytics_charts: true,
      fleet_telemetry: false,
      top_agents: false,
      active_incidents: true,
      monitoring_layers: false,
    },
    canApproveHighRisk: false,
    canManageTenants: false,
    canManageUsers: false,
    canViewAuditLogs: false,
    contextualTip: {
      id: 'tip-viewer-exec',
      title: 'Viewer Tip · Live Executive Snapshot',
      message: 'Your console is safely read-only. Switch between 7D, 30D, and 90D analytics ranges or visit the public Status Page anytime.',
      ctaLabel: 'View Status Page',
      targetModule: 'status_page',
    },
    checklist: [
      {
        id: 'vw-1',
        title: 'Explore executive KPIs & trend charts',
        description: 'Review MTTR, autonomous success rate, and incident volume over 7D/30D/90D.',
        estimatedMinutes: 2,
        targetModule: 'overview',
        tip: 'Hover any chart point to view exact operational figures.',
      },
      {
        id: 'vw-2',
        title: 'Check customer-facing Status Page',
        description: 'View live uptime health for public cloud and on-prem service components.',
        estimatedMinutes: 2,
        targetModule: 'status_page',
        tip: 'Component health derives automatically from active incidents.',
      },
    ],
    tourSteps: [
      {
        id: 'vw-welcome',
        number: 1,
        eyebrow: 'Executive Viewer · Step 1',
        title: 'Welcome to Healix',
        summary: 'You have a streamlined, read-only executive view of operational reliability, SLA uptime, and autonomous recovery impact.',
        highlights: [
          'KPI cards & interactive analytics tailored for leadership',
          'Live customer Status Page without noisy engineering tooling',
          'Safe read-only permissions enforced across every view',
        ],
        valueLine: 'Track platform reliability and automation value effortlessly.',
        targetModule: 'overview',
      },
      {
        id: 'vw-status',
        number: 2,
        eyebrow: 'Executive Viewer · Step 2',
        title: 'Live Customer Status Page',
        summary: 'Monitor real-time component health, SLA uptime bands, and executive incident updates.',
        highlights: [
          'Clear Operational / Degraded / Outage indicators',
          'Historical 7D / 30D / 90D incident trend analytics',
        ],
        valueLine: 'Always know customer impact in real time.',
        targetModule: 'status_page',
        targetSelector: '#sidebar-nav-status_page',
      },
      {
        id: 'vw-done',
        number: 3,
        eyebrow: 'Executive Viewer · Step 3',
        title: 'Revisit Onboarding Anytime',
        summary: 'Use the Onboarding & RBAC icon on the left rail—or the user menu top right—to replay this tour or browse quick guides.',
        highlights: [
          'Toggle Enterprise Dark or Clean Light mode inside Settings',
          'Ask Healix AI Copilot questions about current reliability metrics',
        ],
        valueLine: 'Everything stays accessible in one click.',
        targetModule: 'onboarding',
        targetSelector: '#sidebar-nav-onboarding',
      },
    ],
    resources: [
      { id: 'res-vw-1', title: 'Reading Healix Reliability Metrics', category: 'guide', duration: '3 min read', summary: 'Plain-language glossary covering MTTR, Shadow Mode ROI, and Automation Success Rate.', targetModule: 'overview', tags: ['Executive', 'Glossary'] },
      { id: 'res-vw-2', title: 'Light & Dark Theme Preferences', category: 'cheatsheet', duration: '1 min', summary: 'Customize your reading comfort in Settings.', targetModule: 'settings', tags: ['Preferences'] },
    ],
    updatedAt: NOW_ISO,
  },
};

function cloneConfig(cfg: PersonaConfig): PersonaConfig {
  return {
    ...cfg,
    allowedModules: [...cfg.allowedModules],
    moduleActions: Object.fromEntries(
      Object.entries(cfg.moduleActions).map(([k, v]) => [k, [...(v ?? [])]])
    ),
    visibleDashboardWidgets: { ...cfg.visibleDashboardWidgets },
    checklist: cfg.checklist.map((c) => ({ ...c })),
    tourSteps: cfg.tourSteps.map((t) => ({ ...t, highlights: [...t.highlights] })),
    resources: cfg.resources.map((r) => ({ ...r, tags: [...r.tags] })),
    contextualTip: { ...cfg.contextualTip },
  };
}

function buildFactoryPersonaConfigs(): Record<UserRole, PersonaConfig> {
  const fresh = {} as Record<UserRole, PersonaConfig>;
  (Object.keys(DEFAULT_PERSONA_CONFIGS) as UserRole[]).forEach((role) => {
    fresh[role] = cloneConfig(DEFAULT_PERSONA_CONFIGS[role]);
  });
  return fresh;
}

function mergePartialPersonaConfigs(
  parsed: Partial<Record<UserRole, Partial<PersonaConfig>>>
): Record<UserRole, PersonaConfig> {
  const merged = {} as Record<UserRole, PersonaConfig>;
  (Object.keys(DEFAULT_PERSONA_CONFIGS) as UserRole[]).forEach((role) => {
    const base = cloneConfig(DEFAULT_PERSONA_CONFIGS[role]);
    const override = parsed?.[role];
    if (override && typeof override === 'object') {
      const allowed = Array.isArray(override.allowedModules)
        ? [...override.allowedModules]
        : base.allowedModules;
      merged[role] = {
        ...base,
        ...override,
        allowedModules: allowed,
        moduleActions:
          override.moduleActions && typeof override.moduleActions === 'object'
            ? { ...base.moduleActions, ...override.moduleActions }
            : base.moduleActions,
        visibleDashboardWidgets:
          override.visibleDashboardWidgets && typeof override.visibleDashboardWidgets === 'object'
            ? { ...base.visibleDashboardWidgets, ...override.visibleDashboardWidgets }
            : base.visibleDashboardWidgets,
        checklist: Array.isArray(override.checklist) ? override.checklist : base.checklist,
        tourSteps: Array.isArray(override.tourSteps) ? override.tourSteps : base.tourSteps,
        resources: Array.isArray(override.resources) ? override.resources : base.resources,
      };
    } else {
      merged[role] = base;
    }
  });
  return merged;
}

export async function ensurePersonaConfigsSeeded(actorRole?: string | null): Promise<boolean> {
  if (!auth?.currentUser || !db || auth.currentUser.uid.startsWith('demo-')) return false;
  const isBootstrapAdmin =
    auth.currentUser.email?.toLowerCase() === 'renulixx@gmail.com' && auth.currentUser.emailVerified;
  const canWrite =
    isBootstrapAdmin || actorRole === 'super_admin' || actorRole === 'tenant_admin';
  if (!canWrite) return false;

  try {
    const existingSnap = await getDocs(query(collection(db, 'persona_configs'), limit(1)));
    if (!existingSnap.empty) return true;

    const batch = writeBatch(db);
    (Object.keys(DEFAULT_PERSONA_CONFIGS) as UserRole[]).forEach((role) => {
      const cfg = cloneConfig(DEFAULT_PERSONA_CONFIGS[role]);
      batch.set(
        doc(db, 'persona_configs', role),
        cleanFirestoreData({
          ...cfg,
          id: role,
          role,
          name: cfg.personaLabel.slice(0, 256),
          description: cfg.personaTagline.slice(0, 512),
        }),
        { merge: true }
      );
    });
    await batch.commit();
    return true;
  } catch {
    return false;
  }
}

export function subscribePersonaConfigs(
  onUpdate?: (configs: Record<UserRole, PersonaConfig>) => void
): () => void {
  if (!auth?.currentUser || !db || auth.currentUser.uid.startsWith('demo-')) {
    return () => {};
  }

  return onSnapshot(
    query(collection(db, 'persona_configs'), limit(20)),
    (snapshot) => {
      if (snapshot.empty) return;
      const partial: Partial<Record<UserRole, Partial<PersonaConfig>>> = {};
      snapshot.docs.forEach((d) => {
        const data = d.data() as Partial<PersonaConfig>;
        const roleKey = (data.role || d.id) as UserRole;
        if (DEFAULT_PERSONA_CONFIGS[roleKey]) {
          partial[roleKey] = data;
        }
      });
      const merged = mergePartialPersonaConfigs(partial);
      personaConfigsMemoryCache = merged;
      notifyOnboardingUpdated();
      onUpdate?.(merged);
    },
    () => {
      // ignore subscription error
    }
  );
}

export function loadPersonaConfigs(): Record<UserRole, PersonaConfig> {
  if (personaConfigsMemoryCache) {
    return personaConfigsMemoryCache;
  }
  if (auth?.currentUser && !auth.currentUser.uid.startsWith('demo-')) {
    return buildFactoryPersonaConfigs();
  }
  try {
    const raw = localStorage.getItem(PERSONA_CONFIGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<UserRole, Partial<PersonaConfig>>>;
      const migratedDe = localStorage.getItem('healix_persona_rbac_migrated_de_v1') === '1';
      const merged = {} as Record<UserRole, PersonaConfig>;
      (Object.keys(DEFAULT_PERSONA_CONFIGS) as UserRole[]).forEach((role) => {
        const base = cloneConfig(DEFAULT_PERSONA_CONFIGS[role]);
        const override = parsed?.[role];
        if (override && typeof override === 'object') {
          let allowed = Array.isArray(override.allowedModules)
            ? [...override.allowedModules]
            : base.allowedModules;
          if (!migratedDe && role !== 'viewer' && !allowed.includes('decision_engine')) {
            const ovIdx = allowed.indexOf('overview');
            if (ovIdx >= 0) allowed.splice(ovIdx + 1, 0, 'decision_engine');
            else allowed.unshift('decision_engine');
          }
          merged[role] = {
            ...base,
            ...override,
            allowedModules: allowed,
            moduleActions:
              override.moduleActions && typeof override.moduleActions === 'object'
                ? { ...base.moduleActions, ...override.moduleActions }
                : base.moduleActions,
            visibleDashboardWidgets:
              override.visibleDashboardWidgets && typeof override.visibleDashboardWidgets === 'object'
                ? { ...base.visibleDashboardWidgets, ...override.visibleDashboardWidgets }
                : base.visibleDashboardWidgets,
            checklist: Array.isArray(override.checklist) ? override.checklist : base.checklist,
            tourSteps: Array.isArray(override.tourSteps) ? override.tourSteps : base.tourSteps,
            resources: Array.isArray(override.resources) ? override.resources : base.resources,
          };
        } else {
          merged[role] = base;
        }
      });
      if (!migratedDe) {
        try {
          localStorage.setItem(PERSONA_CONFIGS_STORAGE_KEY, JSON.stringify(merged));
          localStorage.setItem('healix_persona_rbac_migrated_de_v1', '1');
        } catch {
          // ignore
        }
      }
      return merged;
    }
  } catch {
    // ignore storage errors
  }
  return buildFactoryPersonaConfigs();
}

export function getEffectivePersonaConfig(role: UserRole): PersonaConfig {
  const all = loadPersonaConfigs();
  return all[role] || cloneConfig(DEFAULT_PERSONA_CONFIGS.viewer);
}

export function notifyOnboardingUpdated(): void {
  try {
    window.dispatchEvent(new CustomEvent(ONBOARDING_UPDATED_EVENT));
  } catch {
    // ignore SSR
  }
}

export function savePersonaConfigs(configs: Record<UserRole, PersonaConfig>): void {
  personaConfigsMemoryCache = configs;
  if (!auth?.currentUser || auth.currentUser.uid.startsWith('demo-')) {
    try {
      localStorage.setItem(PERSONA_CONFIGS_STORAGE_KEY, JSON.stringify(configs));
    } catch {
      // ignore quota errors
    }
  }
  notifyOnboardingUpdated();
}

export async function saveSinglePersonaConfig(
  role: UserRole,
  config: PersonaConfig,
  actorRole?: UserRole,
  tenantId: string = 'tenant-global-fintech'
): Promise<{ syncedToFirestore: boolean }> {
  const all = { ...loadPersonaConfigs() };
  const stamped: PersonaConfig = {
    ...cloneConfig(config),
    role,
    updatedAt: new Date().toISOString(),
  };
  all[role] = stamped;
  savePersonaConfigs(all);

  if (auth?.currentUser && db && !auth.currentUser.uid.startsWith('demo-')) {
    try {
      await setDoc(
        doc(db, 'persona_configs', role),
        cleanFirestoreData({
          ...stamped,
          id: role,
          role,
          name: stamped.personaLabel.slice(0, 256),
          description: stamped.personaTagline.slice(0, 512),
        }),
        { merge: true }
      );

      await createAuditLogEntry(
        tenantId,
        {
          id: auth.currentUser?.uid || 'usr-admin',
          name: auth.currentUser?.displayName || 'Administrator',
          email: auth.currentUser?.email || 'admin@healix.internal',
          role: actorRole || 'tenant_admin',
          mfaAuthenticated: true
        },
        'rbac_role_config_updated',
        'user_management',
        `RBAC & Persona Config Updated: Role "${role}"`,
        {
          type: 'RBAC Role Configuration',
          id: role,
          name: stamped.personaLabel,
          tenantId
        },
        'onboarding',
        'high',
        `Persona configuration and RBAC permissions for role "${role}" were updated. Default landing: ${stamped.defaultLandingModule}, allowed modules: ${stamped.allowedModules.length}.`,
        { role, allowedModules: stamped.allowedModules, canApproveHighRisk: stamped.canApproveHighRisk }
      );

      const isBootstrapAdmin =
        auth.currentUser.email?.toLowerCase() === 'renulixx@gmail.com' && auth.currentUser.emailVerified;
      if (actorRole === 'super_admin' || isBootstrapAdmin) {
        await setDoc(
          doc(db, 'role_permissions', role),
          cleanFirestoreData({
            role,
            name: stamped.personaLabel.slice(0, 128),
            description: stamped.personaTagline.slice(0, 512),
            defaultLandingModule: stamped.defaultLandingModule,
            autoLaunchTour: stamped.autoLaunchTour,
            allowedModules: stamped.allowedModules,
            visibleDashboardWidgets: stamped.visibleDashboardWidgets,
            canApproveHighRisk: stamped.canApproveHighRisk,
            canManageTenants: stamped.canManageTenants,
            canManageUsers: stamped.canManageUsers,
            canViewAuditLogs: stamped.canViewAuditLogs,
            updatedAt: stamped.updatedAt,
          }),
          { merge: true }
        ).catch(() => {});
      }
      return { syncedToFirestore: true };
    } catch {
      return { syncedToFirestore: false };
    }
  }
  return { syncedToFirestore: false };
}

export function resetPersonaConfigToDefault(role: UserRole): PersonaConfig {
  const all = { ...loadPersonaConfigs() };
  const fresh = cloneConfig(DEFAULT_PERSONA_CONFIGS[role]);
  fresh.updatedAt = new Date().toISOString();
  all[role] = fresh;
  savePersonaConfigs(all);
  if (auth?.currentUser && db && !auth.currentUser.uid.startsWith('demo-')) {
    setDoc(
      doc(db, 'persona_configs', role),
      cleanFirestoreData({
        ...fresh,
        id: role,
        role,
        name: fresh.personaLabel.slice(0, 256),
        description: fresh.personaTagline.slice(0, 512),
      }),
      { merge: true }
    ).catch(() => {});
  }
  return fresh;
}

// Per-user onboarding & tour progress persistence
function getProgressKey(uid?: string | null): string {
  return `${ONBOARDING_PROGRESS_KEY_PREFIX}${uid || 'local_preview'}`;
}

export function subscribeUserOnboardingProgress(
  uid?: string | null,
  onUpdate?: (progress: UserOnboardingProgress) => void
): () => void {
  if (!auth?.currentUser || !db || !uid || uid.startsWith('demo-')) {
    return () => {};
  }
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as { onboardingProgress?: Partial<UserOnboardingProgress> };
      const raw = data?.onboardingProgress;
      if (!raw || typeof raw !== 'object') return;
      const normalized: UserOnboardingProgress = {
        completedTourByRole: raw.completedTourByRole || {},
        completedChecklistIds: raw.completedChecklistIds || {},
        dismissedTipIds: Array.isArray(raw.dismissedTipIds) ? raw.dismissedTipIds : [],
        tourReplayCount: Number(raw.tourReplayCount) || 0,
      };
      onboardingProgressMemoryCache.set(getProgressKey(uid), normalized);
      notifyOnboardingUpdated();
      onUpdate?.(normalized);
    },
    () => {
      // ignore read permission error
    }
  );
}

export function loadUserOnboardingProgress(uid?: string | null): UserOnboardingProgress {
  const key = getProgressKey(uid);
  const mem = onboardingProgressMemoryCache.get(key);
  if (mem) return mem;

  const fallback: UserOnboardingProgress = {
    completedTourByRole: {},
    completedChecklistIds: {},
    dismissedTipIds: [],
    tourReplayCount: 0,
  };
  if (auth?.currentUser && uid && !uid.startsWith('demo-')) {
    return fallback;
  }
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        completedTourByRole: parsed.completedTourByRole || {},
        completedChecklistIds: parsed.completedChecklistIds || {},
        dismissedTipIds: Array.isArray(parsed.dismissedTipIds) ? parsed.dismissedTipIds : [],
        tourReplayCount: Number(parsed.tourReplayCount) || 0,
      };
    }
  } catch {
    // ignore
  }
  return fallback;
}

export function saveUserOnboardingProgress(
  progress: UserOnboardingProgress,
  uid?: string | null
): void {
  const key = getProgressKey(uid);
  onboardingProgressMemoryCache.set(key, progress);

  if (auth?.currentUser && db && uid && !uid.startsWith('demo-')) {
    updateDoc(
      doc(db, 'users', uid),
      cleanFirestoreData({ onboardingProgress: progress })
    ).catch(() => {});
  } else {
    try {
      localStorage.setItem(key, JSON.stringify(progress));
    } catch {
      // ignore
    }
  }
  notifyOnboardingUpdated();
}

export function markPersonaTourCompleted(role: UserRole, uid?: string | null): void {
  const progress = loadUserOnboardingProgress(uid);
  progress.completedTourByRole[role] = new Date().toISOString();
  saveUserOnboardingProgress(progress, uid);
}

export function incrementTourReplayCount(uid?: string | null): void {
  const progress = loadUserOnboardingProgress(uid);
  progress.tourReplayCount = (progress.tourReplayCount || 0) + 1;
  saveUserOnboardingProgress(progress, uid);
}

export function resetPersonaTourCompletion(role: UserRole, uid?: string | null): void {
  const progress = loadUserOnboardingProgress(uid);
  delete progress.completedTourByRole[role];
  saveUserOnboardingProgress(progress, uid);
}

export function toggleOnboardingChecklistItem(
  role: UserRole,
  itemId: string,
  uid?: string | null
): string[] {
  const progress = loadUserOnboardingProgress(uid);
  const current = new Set(progress.completedChecklistIds[role] || []);
  if (current.has(itemId)) {
    current.delete(itemId);
  } else {
    current.add(itemId);
  }
  const updated = Array.from(current);
  progress.completedChecklistIds[role] = updated;
  saveUserOnboardingProgress(progress, uid);
  return updated;
}

export function dismissContextualTip(tipId: string, uid?: string | null): void {
  const progress = loadUserOnboardingProgress(uid);
  if (!progress.dismissedTipIds.includes(tipId)) {
    progress.dismissedTipIds = [...progress.dismissedTipIds, tipId];
    saveUserOnboardingProgress(progress, uid);
  }
}

export function resetUserOnboardingProgress(role: UserRole, uid?: string | null): void {
  const progress = loadUserOnboardingProgress(uid);
  delete progress.completedTourByRole[role];
  delete progress.completedChecklistIds[role];
  progress.dismissedTipIds = [];
  saveUserOnboardingProgress(progress, uid);
}

export function isDashboardWidgetVisible(role: UserRole, widgetId: DashboardWidgetId): boolean {
  const cfg = getEffectivePersonaConfig(role);
  return cfg.visibleDashboardWidgets[widgetId] ?? true;
}

export function createEmptyChecklistItem(): OnboardingChecklistItem {
  return {
    id: `chk-${Math.random().toString(36).slice(2, 7)}`,
    title: 'New onboarding step',
    description: 'Describe what the user should verify or complete.',
    estimatedMinutes: 3,
    targetModule: 'overview',
    tip: 'Add a concise contextual tip here.',
  };
}

export function createEmptyTourStep(nextNumber: number): PersonaTourStep {
  return {
    id: `step-${Math.random().toString(36).slice(2, 7)}`,
    number: nextNumber,
    eyebrow: `Step ${nextNumber}`,
    title: 'New Guided Step',
    summary: 'Explain this module or capability in clear, role-specific language.',
    highlights: ['Highlight the key action users should take'],
    valueLine: 'State why this matters for this persona.',
    targetModule: 'overview',
  };
}
