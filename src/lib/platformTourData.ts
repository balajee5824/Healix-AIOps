import { ModuleId } from '../types';

export interface PlatformTourStep {
  id: string;
  number: number;
  title: string;
  eyebrow: string;
  summary: string;
  highlights: string[];
  valueLine: string;
  targetModule?: ModuleId;
  targetSelector?: string;
  interactiveAction?: 'open_command_palette' | 'explore_modules';
  interactiveLabel?: string;
}

export interface TourModuleCatalogItem {
  id: ModuleId;
  name: string;
  group: 'Core Operations' | 'Governance & Fleet';
  description: string;
}

export const TOUR_MODULE_CATALOG: TourModuleCatalogItem[] = [
  {
    id: 'overview',
    name: 'Overview',
    group: 'Core Operations',
    description: 'Executive KPI cards, interactive trend & donut charts, fleet telemetry, and sortable incident table.',
  },
  {
    id: 'decision_engine',
    name: 'Decision Engine',
    group: 'Core Operations',
    description: 'Real-time pipeline from signal to governed action: Live Flow, Policies, What-If Simulator & Scorecard.',
  },
  {
    id: 'correlation',
    name: 'Incidents & Correlation',
    group: 'Core Operations',
    description: 'Correlated incident clusters, SLM alert storm router, pre-deploy immune gate, and live telemetry.',
  },
  {
    id: 'knowledge_base',
    name: 'Skills & SOPs',
    group: 'Core Operations',
    description: 'Document-to-SOP ingestion, Markdown preview, editing, archiving, and agent skill packages.',
  },
  {
    id: 'remediation',
    name: 'Shadow & Remediation',
    group: 'Core Operations',
    description: 'Visual drag-and-drop SOP Playbook Editor, Shadow Mode ROI, blast-radius guards, and rollback.',
  },
  {
    id: 'on_call',
    name: 'On-Call & Escalation',
    group: 'Core Operations',
    description: 'Primary/secondary responder rotations, temporary overrides, and severity-linked escalation chains.',
  },
  {
    id: 'status_page',
    name: 'Status Page',
    group: 'Core Operations',
    description: 'Customer-facing reliability portal with SLA uptime graphs and incident trend analytics.',
  },
  {
    id: 'integrations',
    name: 'Integrations & Webhooks',
    group: 'Governance & Fleet',
    description: 'Live alert webhook ingestion (PagerDuty, Prometheus, Datadog, AWS, Zabbix, vCenter) plus Slack & ITSM.',
  },
  {
    id: 'ai_governance',
    name: 'Governance & Audit',
    group: 'Governance & Fleet',
    description: 'Unified hub for AI kill-switches, immutable compliance audit ledger, and FinOps token economics.',
  },
  {
    id: 'onboarding',
    name: 'Onboarding & RBAC',
    group: 'Governance & Fleet',
    description: 'Persona-based guided tours, onboarding checklists, resource library, and live RBAC Studio.',
  },
  {
    id: 'settings',
    name: 'Settings',
    group: 'Governance & Fleet',
    description: 'Personal preferences synced to your profile, Light/Dark themes, and workspace controls.',
  },
  {
    id: 'multi_tenant',
    name: 'Multi-Tenant Admin',
    group: 'Governance & Fleet',
    description: 'Super Admin tenant isolation, cluster counts, regions, and workspace quotas.',
  },
];

export const PLATFORM_TOUR_STEPS: PlatformTourStep[] = [
  {
    id: 'welcome',
    number: 1,
    eyebrow: 'Step 1 · Welcome',
    title: 'Welcome to Healix',
    summary:
      'Healix is a multi-tenant Autonomous Incident Response console uniting live webhook ingestion, a real-time Decision Engine, visual SOP playbooks, On-Call & SLA Status Pages, AI governance, and compliance auditing.',
    highlights: [
      'Twelve primary workspaces spanning Core Operations and Governance & Fleet (17 capability modules)',
      'Six enterprise RBAC roles: Super Admin, Tenant Admin, Ops Engineer, Approver, Auditor, and Viewer',
      'Tenant-isolated cloud storage with real-time updates and safe local preview fallback',
    ],
    valueLine: 'From raw signal to governed action — investigate, simulate, remediate, and audit in one console.',
    targetModule: 'overview',
  },
  {
    id: 'overview',
    number: 2,
    eyebrow: 'Step 2 · Overview & Decision Engine',
    title: 'Executive KPIs & real-time Decision Engine',
    summary:
      'Start on Overview for executive KPI cards, interactive trend/donut analytics, and live incidents—then step into Decision Engine to trace Live Flow streams, policy thresholds, What-If simulations, and accuracy scorecards.',
    highlights: [
      'Connect Live Webhook CTA takes you straight to 5-minute read-only Shadow Mode setup',
      'Six interactive KPI cards and 7d/30d/90d charts drill directly into root-cause modules',
      'Decision Engine routes PagerDuty, Prometheus, Datadog, AWS, Zabbix, and vCenter alerts cleanly',
    ],
    valueLine: 'Spot high-severity risk and trace every autonomous decision with full policy transparency.',
    targetModule: 'overview',
    targetSelector: '#sidebar-nav-overview',
  },
  {
    id: 'modules',
    number: 3,
    eyebrow: 'Step 3 · Consolidated Workspaces',
    title: 'Explore Core Operations & Governance',
    summary:
      'Daily incident response (Overview, Decision Engine, Correlation, Skills & SOPs, Shadow & Playbook Editor, On-Call, Status Page) stays cleanly separated from Governance, Onboarding & RBAC, Integrations, and Multi-Tenant Admin.',
    highlights: [
      'Core Operations: Overview, Decision Engine, Correlation, SOPs, Visual Playbooks, On-Call & Status Page',
      'Governance & Fleet: Integrations, Governance & Audit, Onboarding & RBAC Studio, Settings & Multi-Tenant Admin',
      'Click any workspace below to preview what it does and jump directly to it inside the console',
    ],
    valueLine: 'Focused workspace boundaries eliminate noise for responders while preserving oversight for auditors.',
    targetSelector: '#healix-floating-rail',
    interactiveAction: 'explore_modules',
  },
  {
    id: 'ai',
    number: 4,
    eyebrow: 'Step 4 · AI Copilot & Guardrails',
    title: 'Non-overlapping Copilot slide-over drawer',
    summary:
      'Open the Healix Copilot drawer anytime from the top header without leaving your active workspace. Switch between live incident context or General platform Q&A while Governance & Audit enforces spend caps and kill-switches.',
    highlights: [
      'Slide-over Copilot drawer stays pinned cleanly on the right without covering incident cards',
      'Skills & SOPs extracts structured procedures from uploaded runbooks with Markdown & raw preview',
      'Governance & Audit enforces model spend limits, drift alerts, and immediate kill-switches',
    ],
    valueLine: 'Use AI grounded in your actual incidents and runbooks without losing your place in the console.',
    targetSelector: '#header-copilot-drawer-trigger',
  },
  {
    id: 'search',
    number: 5,
    eyebrow: 'Step 5 · Search & Discovery',
    title: 'Navigate instantly with Cmd / Ctrl + K',
    summary:
      'Press Cmd+K (Mac) or Ctrl+K (Windows/Linux)—or click Search in the top bar—to open the global command palette. Jump to any workspace, tabbed sub-view, or active incident in seconds.',
    highlights: [
      'Keyboard-first navigation with Arrow keys, Enter, and Escape',
      'Direct deep-links to Alert Storm & SLM Router, Live Telemetry, Audit Ledger, and FinOps',
      'Automatically filters workspaces based on your active RBAC permissions',
    ],
    valueLine: 'Move between incidents, runbooks, and reports in seconds without losing context.',
    targetSelector: '#command-palette-trigger',
    interactiveAction: 'open_command_palette',
    interactiveLabel: 'Try Command Palette',
  },
  {
    id: 'workflows',
    number: 6,
    eyebrow: 'Step 6 · Live Webhooks & Shadow Mode',
    title: 'Connect live alerts in 5 minutes',
    summary:
      'Integrations & Webhooks exposes a live ingestion endpoint for PagerDuty, Prometheus Alertmanager, Datadog, and AWS CloudWatch. Incoming alerts are diagnosed in zero-write Shadow Mode before syncing to Incidents & Correlation.',
    highlights: [
      'Live JSON webhook tester with optional Slack #healix-shadow notifications',
      'Shadow & Remediation pairs matched SOPs with blast-radius checks and rollback checkpoints',
      'Every approved execution and rollback lands in Governance & Audit for SOC 2 and ISO 27001',
    ],
    valueLine: 'Prove MTTR savings on real production alerts with zero cluster write risk.',
    targetModule: 'integrations',
    targetSelector: '#sidebar-nav-integrations',
  },
  {
    id: 'settings',
    number: 7,
    eyebrow: 'Step 7 · Personalisation & Controls',
    title: 'Preferences, RBAC preview, and FinOps guardrails',
    summary:
      'Customize display and notification preferences inside Settings—saved to your user profile without storing personal API keys in Firestore. Use the top-bar role switcher to preview permissions across all six RBAC roles.',
    highlights: [
      'User preferences sync cleanly to your profile with safe local fallback',
      'Cost & Token Economics savings guardrails persist per tenant inside Governance & Audit',
      'Super Admins switch tenants in the top-left selector and manage quotas in Multi-Tenant Admin',
    ],
    valueLine: 'Verify least-privilege permissions and tune guardrails without leaving the console.',
    targetModule: 'settings',
    targetSelector: '#user-profile-menu-button',
  },
  {
    id: 'finish',
    number: 8,
    eyebrow: 'Step 8 · Get Started',
    title: 'You are ready to operate in Healix',
    summary:
      'You have toured the core workflows—from live Overview and Webhook Shadow Mode to SOP management, guarded remediation, and Governance & Audit. Replay this tour anytime from the header or user menu.',
    highlights: [
      'Send a real test alert inside Integrations & Webhooks to watch Shadow Mode in action',
      'Inspect correlated incidents, Alert Storm routing, and Live Telemetry in one workspace',
      'Export CSV or JSON evidence inside Governance & Audit',
    ],
    valueLine: 'Replay the Platform Tour anytime via the Tour button in the top navigation bar.',
    targetModule: 'overview',
  },
];

export const TOUR_STORAGE_KEY = 'healix_platform_tour_completed';
