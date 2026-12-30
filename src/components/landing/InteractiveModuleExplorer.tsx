import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Building2,
  CalendarClock,
  Compass,
  DollarSign,
  FileCheck,
  GitBranch,
  Globe,
  GraduationCap,
  Layers,
  Network,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';

export type ProductShowcaseTab = 'operations' | 'ai_knowledge' | 'governance';

interface ModuleSpec {
  id: string;
  tab: ProductShowcaseTab;
  name: string;
  headline: string;
  description: string;
  capabilities: string[];
  benefit: string;
  previewHeader: string;
  previewRows: { label: string; value: string; status: string }[];
  previewActionLabel: string;
  previewOutcome: string;
  Icon: React.FC<{ className?: string }>;
}

const MODULES_CATALOG: ModuleSpec[] = [
  {
    id: 'overview',
    tab: 'operations',
    name: 'Overview',
    headline: 'Executive KPI cards, analytics charts, and live hybrid fleet health',
    description:
      'Gives engineering leaders and operators executive KPI cards, interactive trend, donut, and layer charts across 7d/30d/90d windows, live incident banners, and MTTR telemetry.',
    capabilities: [
      'Six executive KPI cards (SOPs, Active Incidents, Auto-Heals, Success Rate, MTTR, Pending)',
      'Interactive line, stacked bar, donut, and layer-health analytics charts',
      'Instant filtering across All Fleet, On-Premises, and Public Cloud with sortable incidents',
    ],
    benefit: 'Transforms fleet telemetry into an analytics-driven executive and SRE command center.',
    previewHeader: 'Overview · Executive Analytics & Hybrid Fleet (48 Clusters)',
    previewRows: [
      { label: 'Automation Success & MTTR', value: '93.4% autonomous · 2.1m vs 4.0m SLA', status: 'Healthy' },
      { label: 'SOP & Playbook Coverage', value: '18 SOPs · Visual Playbooks active', status: 'Synced' },
      { label: 'Active Hybrid Incident', value: 'NYC-DC1 ESXi & RDS Pool · Step 4/6', status: 'Recovering' },
    ],
    previewActionLabel: 'Inspect Analytics & KPIs',
    previewOutcome: 'Drills directly from KPI cards and charts into correlated root-cause timelines.',
    Icon: Activity,
  },
  {
    id: 'decision_engine',
    tab: 'operations',
    name: 'Decision Engine',
    headline: 'From raw signal to governed action — live flow, policies, simulator & scorecard',
    description:
      'Proves autonomous decision governance end-to-end: animated telemetry streams into a Reasoning Core, confidence-threshold Policies, an isolated What-If Simulator, and a live Scorecard.',
    capabilities: [
      'Live Flow multi-particle streams from PagerDuty, Prometheus, Datadog, AWS, Zabbix & vCenter',
      'Configurable policy autonomy tiers (Auto-Execute vs Approval vs Shadow) synced to Audit',
      'Isolated What-If Simulator and Scorecard with accuracy & decision drift detection',
    ],
    benefit: 'Proves every automated or escalated action through transparent rules, thresholds, and simulation.',
    previewHeader: 'Decision Engine · Reasoning Core & Policy Scorecard',
    previewRows: [
      { label: 'Live Signal Pipeline', value: '6 ingestion sources → 5 target infra domains', status: 'Active' },
      { label: 'Policy Confidence Gate', value: 'PgBouncer Drain (>=88%) · Canary <=15%', status: 'Enforced' },
      { label: 'Simulator & Drift Guard', value: '94.2% agreement · 0 production writes', status: 'Verified' },
    ],
    previewActionLabel: 'Run Policy What-If',
    previewOutcome: 'Evaluates simulated thresholds cleanly without touching live production state.',
    Icon: GitBranch,
  },
  {
    id: 'observability',
    tab: 'operations',
    name: 'Observability & Telemetry',
    headline: 'Unified VMware vCenter, Bare-Metal eBPF, AWS, Azure, and GCP streams',
    description:
      'Normalizes compute, hypervisor, SAN, container, and cloud signals across VMware vSphere, Zabbix/SNMP, OpenShift, AWS CloudWatch, Azure Monitor, and Prometheus.',
    capabilities: [
      'On-prem outbound-only edge relay alongside CloudWatch, Azure & GCP',
      'Filter metrics by environment (On-Prem vs Cloud), layer, and anomaly state',
      'Direct telemetry handoff into Incident Correlation and Decision Engine',
    ],
    benefit: 'Eliminates switching between data-center tools and cloud consoles during active outages.',
    previewHeader: 'Observability · Hybrid Connector Streams',
    previewRows: [
      { label: 'VMware vCenter (NYC-DC1)', value: 'ESXi cluster memory ballooning 86%', status: 'Threshold' },
      { label: 'AWS CloudWatch + ADOT EKS', value: '142/142 pods healthy · us-east-1', status: 'Normal' },
      { label: 'NetApp ONTAP SAN (LD4)', value: 'NVMe datastore latency 1.9ms p95', status: 'Normal' },
    ],
    previewActionLabel: 'Sync Telemetry Connectors',
    previewOutcome: 'Streams live baseline and threshold metrics into correlation rules.',
    Icon: Network,
  },
  {
    id: 'correlation',
    tab: 'operations',
    name: 'Incidents & Correlation',
    headline: 'Collapse alert storms and gate risky deploys before rollout',
    description:
      'Clusters redundant alerts into single root causes, matches historical fingerprints, runs the Pre-Deploy Immune Gate on CI/CD PRs, and generates Fix PRs.',
    capabilities: [
      'Graph-based alert deduplication with root-cause confidence score',
      'Pre-Deploy Immune Gate validates Terraform/K8s PR diffs against past outages',
      'Closed-Loop Fix PR Generator drafts remediating patches after incidents',
    ],
    benefit: 'Prevents known regressions from reaching production and cuts paging fatigue.',
    previewHeader: 'Incidents & Correlation · Pre-Deploy Immune Gate',
    previewRows: [
      { label: 'Clustered Signal Storm', value: '48 alarms → 1 primary RDS root cause', status: '97.9% noise cut' },
      { label: 'Immune Gate · PR #4812', value: 'pgbouncer max_client_conn check', status: 'PASS · 94%' },
      { label: 'Fix PR Generator', value: 'Config diff ready for payment-gateway', status: 'Staged' },
    ],
    previewActionLabel: 'Run Immune Gate Check',
    previewOutcome: 'Blocks high-risk PR patterns automatically or clears safe rollouts.',
    Icon: Layers,
  },
  {
    id: 'remediation',
    tab: 'operations',
    name: 'Shadow & Playbook Editor',
    headline: 'Visual drag-and-drop SOP playbook builder, Shadow Mode & custom agents',
    description:
      'Build multi-step recovery workflows visually with conditional branches, approval checkpoints, and live step simulation alongside Shadow Mode ROI parity and custom SOP agents.',
    capabilities: [
      'Visual drag-and-drop canvas with conditional branches, retries, and version history',
      'Shadow Mode Auto-Pilot validates playbook decision parity before live execution',
      'Canary blast-radius caps (15% max impact), rollbacks, and Approver gates',
    ],
    benefit: 'Gives SREs visual workflow authoring and dry-run verification without risking production.',
    previewHeader: 'Shadow & Remediation · Visual Playbook Canvas',
    previewRows: [
      { label: 'Visual SOP Playbook', value: '8-step branch workflow · v1.4 simulated', status: 'Validated' },
      { label: 'Shadow Mode Evaluation', value: '96.4% decision parity vs SRE lead', status: 'Ready' },
      { label: 'Canary & Approval Gate', value: '15% max blast cap · Approver enforced', status: 'Armed' },
    ],
    previewActionLabel: 'Simulate Playbook Flow',
    previewOutcome: 'Steps through diagnostics, branching logic, and rollback verification safely.',
    Icon: Zap,
  },
  {
    id: 'on_call',
    tab: 'operations',
    name: 'On-Call & Escalation',
    headline: 'Live responder rotations, shift overrides, and severity escalation policies',
    description:
      'Coordinates daily or weekly primary/secondary rotations, temporary schedule overrides, and multi-step escalation chains synchronized directly with active incidents.',
    capabilities: [
      'Primary and secondary rotation roster with shift cadence preview',
      'One-click temporary overrides with start/end windows and audit reasons',
      'Severity-linked escalation policies routing P1/Critical faults to leads automatically',
    ],
    benefit: 'Eliminates paging gaps and keeps incident ownership aligned in real time.',
    previewHeader: 'On-Call & Escalation · Hybrid SRE Rotation',
    previewRows: [
      { label: 'Primary On-Call Active', value: 'Elena M. · Hybrid Infrastructure Squad', status: 'On Shift' },
      { label: 'P1 Critical Escalation', value: '0m Primary → 5m Secondary → 12m Lead', status: 'Active' },
      { label: 'Scheduled Override', value: 'Weekend maintenance handoff active', status: 'Synced' },
    ],
    previewActionLabel: 'Inspect Escalation Chain',
    previewOutcome: 'Verifies live responder coverage and severity notification timing.',
    Icon: CalendarClock,
  },
  {
    id: 'ai_intelligence',
    tab: 'ai_knowledge',
    name: 'AI Router & Alert Storm',
    headline: 'SLM-first routing, context compression, and incident memory',
    description:
      'Routes routine incident triage to fast small language models, compresses verbose alert payloads, and escalates complex causal analysis only when needed.',
    capabilities: [
      'Model Router Test Bench across Llama-3.2-3B, Phi-3.5-mini, and flagship LLMs',
      'Context Compression trims raw alert streams before model inference',
      'Historical Incident Memory retrieves verified resolutions with similarity scores',
    ],
    benefit: 'Cuts AI inference spend and latency while improving diagnostic accuracy.',
    previewHeader: 'AI Router · SLM-First Routing & Compression',
    previewRows: [
      { label: 'SLM Triage Share', value: '78% handled by Llama-3.2-3B / Phi-3.5', status: 'Low Latency' },
      { label: 'Context Compression', value: '48 raw payloads → structured JSON', status: '76% tokens saved' },
      { label: 'Escalation Policy', value: 'Novel multi-region faults route to LLM', status: 'Active' },
    ],
    previewActionLabel: 'Test Router Decision',
    previewOutcome: 'Scores task complexity, confidence threshold, and service criticality live.',
    Icon: Compass,
  },
  {
    id: 'gemini_chat',
    tab: 'ai_knowledge',
    name: 'Healix Chatbot',
    headline: 'Multi-turn SRE copilot grounded in active incidents and SOPs',
    description:
      'Provides both a full-screen diagnostic workspace and a floating assistant across modules, bound directly to your selected incident and tenant runbooks.',
    capabilities: [
      'Incident picker binds live root-cause telemetry directly into prompts',
      'General Platform Q&A mode explains modules, RBAC, and workflows',
      'Export complete diagnostic conversations as Markdown reports',
    ],
    benefit: 'Eliminates copying sensitive production logs into external chat tools.',
    previewHeader: 'Healix Chatbot · Incident Context Mode',
    previewRows: [
      { label: 'Bound Incident', value: 'INC-8842 · Aurora Connection Exhaustion', status: 'Grounded' },
      { label: 'Referenced SOP', value: 'SOP-RDS-04 · PgBouncer Pool Recycle', status: 'Matched' },
      { label: 'Model Failover', value: 'Fast automatic fallback with 10s guard', status: 'Protected' },
    ],
    previewActionLabel: 'Query Incident Context',
    previewOutcome: 'Synthesizes root cause, blast radius, and safe CLI steps in seconds.',
    Icon: Sparkles,
  },
  {
    id: 'knowledge_base',
    tab: 'ai_knowledge',
    name: 'Skills & SOPs',
    headline: 'Convert runbooks into executable skills and catch topology drift',
    description:
      'Ingests uploaded PDF or Markdown runbooks into structured AI Skills, tracks version history, and runs Living SOP Drift Detection against live clusters.',
    capabilities: [
      'Document-to-SOP parsing with live Markdown & raw source preview',
      'Living SOP Drift Detector flags stale thresholds and suggests 1-click updates',
      'Version history, archiving, and RBAC-restricted deletion',
    ],
    benefit: 'Keeps operational knowledge synchronized with evolving infrastructure.',
    previewHeader: 'Skills & SOPs · Living SOP Drift Engine',
    previewRows: [
      { label: 'SOP-RDS-04 (v2.3 → v2.4)', value: 'Updated pool_size from 200 to 320', status: 'Drift Detected' },
      { label: 'Ingested Skills Library', value: '18 structured Kubernetes & AWS skills', status: 'Verified' },
      { label: 'Document Preview', value: 'Rendered Markdown + audit changelog', status: 'Synced' },
    ],
    previewActionLabel: 'Apply 1-Click SOP Sync',
    previewOutcome: 'Updates runbook thresholds and logs the change to version history.',
    Icon: BookOpen,
  },
  {
    id: 'ai_governance',
    tab: 'governance',
    name: 'AI Governance',
    headline: 'Track model inventory, drift alerts, spend caps, and kill-switches',
    description:
      'Centralizes visibility across Vertex AI, Anthropic, OpenAI, Mistral, and self-hosted vLLM deployments with quality drift detection and instant kill-switches.',
    capabilities: [
      'Per-model token spend rate, latency P99, and daily budget alerts',
      'Automatic quality drift detection when accuracy drops over 15 points',
      'Approver-gated Kill-Switch circuit breaker halts any model immediately',
    ],
    benefit: 'Gives security and leadership full operational control over enterprise AI.',
    previewHeader: 'AI Governance · Model Inventory & Kill-Switch',
    previewRows: [
      { label: 'Quality Drift Monitor', value: '2 active drift alerts under review', status: 'Flagged' },
      { label: 'Daily Budget Guard', value: '$160 / $250 tenant threshold', status: '64% used' },
      { label: 'Kill-Switch Circuit', value: 'Immediate traffic cutoff for Approvers', status: 'Armed' },
    ],
    previewActionLabel: 'Inspect Kill-Switch Policy',
    previewOutcome: 'Pauses degraded model endpoints and records the operator signature.',
    Icon: ShieldCheck,
  },
  {
    id: 'finops',
    tab: 'governance',
    name: 'AI FinOps Agent',
    headline: 'Reclaim emergency burst capacity and optimize AI token economics',
    description:
      'Detects idle compute, unattached EBS volumes, and over-provisioned RDS nodes, and automates Auto-Reclaim policies after auto-healing scale-ups cool down.',
    capabilities: [
      'FinOps Auto-Reclaim leases scale down burst nodes post-recovery',
      'Unit economics tracking: cost per incident resolved and per 1M tokens',
      'Debounced tenant guardrail persistence with CSV and JSON exports',
    ],
    benefit: 'Turns autonomous remediation from a cost risk into measurable cloud savings.',
    previewHeader: 'AI FinOps Agent · Auto-Reclaim & Spend',
    previewRows: [
      { label: 'Emergency Scale Leases', value: '3 burst pools flagged for reclaim', status: '$4,280/mo save' },
      { label: 'Cost per Incident Resolved', value: '$0.18 avg across SLM + LLM mix', status: 'Optimized' },
      { label: 'Cloud Waste Identified', value: 'Idle NAT, EBS & RDS headroom tracked', status: 'Synced' },
    ],
    previewActionLabel: 'Reclaim Cooldown Lease',
    previewOutcome: 'Safely restores baseline sizing and logs monthly cost prevention.',
    Icon: DollarSign,
  },
  {
    id: 'audit',
    tab: 'governance',
    name: 'Audit & Compliance',
    headline: 'Cryptographic SHA-256 trails and one-click regulator evidence packs',
    description:
      'Records every playbook trigger, human approval, kill-switch action, and rollback in an append-only ledger mapped to four major compliance frameworks.',
    capabilities: [
      'Tamper-evident SHA-256 hash chain across all operator and AI actions',
      'One-Click Regulator & Board Incident Evidence Packs (HTML + JSON)',
      'Mapped to SOC 2 Type II, ISO 27001, HIPAA, and PCI-DSS v4.0',
    ],
    benefit: 'Compresses compliance audit preparation from days to a single export.',
    previewHeader: 'Audit & Compliance · Regulator Evidence Packs',
    previewRows: [
      { label: 'Integrity Hash Chain', value: '100% SHA-256 continuity verified', status: 'Valid' },
      { label: 'Mapped Frameworks', value: 'SOC 2 Type II · ISO 27001 · HIPAA · PCI', status: '4 Active' },
      { label: 'Evidence Bundle', value: 'Timeline, approvals & SLA proof ready', status: 'Exportable' },
    ],
    previewActionLabel: 'Download Evidence Pack',
    previewOutcome: 'Generates board-ready HTML and machine-verifiable JSON audit bundles.',
    Icon: FileCheck,
  },
  {
    id: 'integrations',
    tab: 'governance',
    name: 'Integrations & Webhooks',
    headline: 'Live webhook ingestion, Slack Block Kit, and bi-directional ITSM routing',
    description:
      'Ingests live alert payloads from PagerDuty, Prometheus, Datadog, AWS CloudWatch/SNS, Zabbix, and VMware vCenter directly into the Decision Engine while syncing ServiceNow, Jira, Slack, and Teams.',
    capabilities: [
      'Live JSON webhook tester with Slack Block Kit cards & Decision Engine routing',
      'Configurable routing rules by severity, layer, and trigger lifecycle event',
      'HTTP delivery inspection with latency tracking and auto-resolve ticket sync',
    ],
    benefit: 'Fits straight into your existing monitoring, on-call, and ITSM stack without rip-and-replace.',
    previewHeader: 'Integrations · Live Webhooks, ChatOps & ITSM',
    previewRows: [
      { label: 'Live Webhook Ingestion', value: 'PD · Prom · DD · AWS · Zabbix · vCenter', status: 'Streaming' },
      { label: 'Slack & Microsoft Teams', value: 'Block Kit cards in #healix-shadow', status: 'Connected' },
      { label: 'ServiceNow & Jira', value: 'Bi-directional ticket correlation', status: 'Connected' },
    ],
    previewActionLabel: 'Send Test Webhook',
    previewOutcome: 'Routes signed alert payload through Decision Engine and records audit delivery latency.',
    Icon: Network,
  },
  {
    id: 'status_page',
    tab: 'governance',
    name: 'Status Page',
    headline: 'Customer-facing reliability portal with SLA uptime & incident analytics',
    description:
      'Publishes real-time component health derived from active incidents across Cloud and On-Premises footprints, paired with historical SLA uptime graphs and incident trend analytics.',
    capabilities: [
      'Live 7d / 30d / 90d SLA uptime charts and incident severity volume analytics',
      'Per-component 48-segment health bars synced with Overview & Correlation incidents',
      'RBAC-gated operator status updates for maintenance and incident communication',
    ],
    benefit: 'Replaces manual status page updates with live, incident-backed service transparency.',
    previewHeader: 'Status Page · Live SLA & Component Availability',
    previewRows: [
      { label: '30-Day Platform SLA', value: '99.94% avg vs 99.90% target', status: 'Passing' },
      { label: 'Cloud & On-Prem Components', value: 'AWS Control Plane + NYC-DC1 / LD4', status: 'Synced' },
      { label: 'Incident Trend Analytics', value: 'Critical / Warning / Info volume charts', status: 'Live' },
    ],
    previewActionLabel: 'Preview SLA Analytics',
    previewOutcome: 'Updates component status and SLA uptime curves cleanly when incidents heal.',
    Icon: Globe,
  },
  {
    id: 'onboarding',
    tab: 'governance',
    name: 'Onboarding & RBAC Studio',
    headline: 'Persona-based guided tours, checklists, and live RBAC customization',
    description:
      'Automatically welcomes new team members with role-specific walkthroughs, checklists, and contextual tips while letting admins customize module visibility and permissions per persona.',
    capabilities: [
      'Persona-aware product tours and replayable checklists tailored to each RBAC role',
      'Live RBAC Studio controls sidebar visibility, Overview widgets, and CRUD actions',
      'Curated walkthrough library, guides, and operational cheat sheets',
    ],
    benefit: 'Speeds up team onboarding while enforcing least-privilege access across every persona.',
    previewHeader: 'Onboarding & RBAC Studio · Role Policy Customization',
    previewRows: [
      { label: 'Persona Tour Engine', value: 'Auto-launches per role on first sign-in', status: 'Active' },
      { label: 'RBAC Studio Matrix', value: '17 capability modules · 5 action scopes', status: 'Configurable' },
      { label: 'Dashboard Widget Toggles', value: 'Per-persona KPI & chart visibility', status: 'Synced' },
    ],
    previewActionLabel: 'Configure Persona Scope',
    previewOutcome: 'Applies module, widget, and tour overrides immediately across the workspace.',
    Icon: GraduationCap,
  },
  {
    id: 'multi_tenant',
    tab: 'governance',
    name: 'Multi-Tenant Admin & Settings',
    headline: 'Tenant isolation, 6-role RBAC enforcement, and fleet quotas',
    description:
      'Enables Super Admins to switch organizations, enforce regional cluster quotas, and govern credentials, Light/Dark themes, SSO federation, and emergency kill-switches.',
    capabilities: [
      'Isolated tenant workspaces across North America, EMEA, APAC & Gov regions',
      '6-role RBAC matrix from Super Admin and Approver to Auditor and Viewer',
      'Light/Dark theme support, profile preferences & platform emergency kill-switch',
    ],
    benefit: 'Supports MSPs and multi-business-unit enterprises from one control plane.',
    previewHeader: 'Multi-Tenant Admin · Fleet & RBAC Matrix',
    previewRows: [
      { label: 'Managed Organizations', value: '6 isolated enterprise tenants', status: 'Active' },
      { label: 'RBAC Enforcement', value: 'Strict module & write/approve gating', status: '6 Roles' },
      { label: 'Platform Kill-Switch', value: 'Super Admin emergency pause switch', status: 'Standby' },
    ],
    previewActionLabel: 'Switch Tenant Scope',
    previewOutcome: 'Isolates telemetry, runbooks, budgets, and audit logs per organization.',
    Icon: Building2,
  },
];

interface InteractiveModuleExplorerProps {
  controlledTab?: ProductShowcaseTab;
  onTabChange?: (tab: ProductShowcaseTab) => void;
  onOpenLogin: () => void;
  onStartTour: () => void;
}

export const InteractiveModuleExplorer: React.FC<InteractiveModuleExplorerProps> = ({
  controlledTab,
  onTabChange,
  onOpenLogin,
  onStartTour,
}) => {
  const [internalTab, setInternalTab] = useState<ProductShowcaseTab>('operations');
  const activeTab = controlledTab ?? internalTab;

  const filteredModules = MODULES_CATALOG.filter((m) => m.tab === activeTab);
  const [selectedModuleId, setSelectedModuleId] = useState<string>('overview');
  const [simulatedRun, setSimulatedRun] = useState<string | null>(null);

  useEffect(() => {
    const inTab = MODULES_CATALOG.filter((m) => m.tab === activeTab);
    if (!inTab.some((m) => m.id === selectedModuleId) && inTab[0]) {
      setSelectedModuleId(inTab[0].id);
      setSimulatedRun(null);
    }
  }, [activeTab, selectedModuleId]);

  const activeModule =
    MODULES_CATALOG.find((m) => m.id === selectedModuleId) || filteredModules[0];
  const ActiveIcon = activeModule.Icon;

  const setTab = (next: ProductShowcaseTab) => {
    setInternalTab(next);
    onTabChange?.(next);
    const first = MODULES_CATALOG.find((m) => m.tab === next);
    if (first) setSelectedModuleId(first.id);
    setSimulatedRun(null);
  };

  return (
    <section
      id="products-section"
      className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24 scroll-mt-24"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-10">
        <div className="space-y-2.5 max-w-2xl">
          <p className="text-xs font-mono tracking-[0.04em] text-sky-400">
            03 · Explore the Platform
          </p>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            Inside the Healix Console
          </h2>
        </div>
        <p className="text-sm text-zinc-400 max-w-md leading-relaxed">
          Select any operational layer to inspect live module workflows, capabilities, and built-in safeguards.
        </p>
      </div>

      {/* Domain Segmented Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div
          role="tablist"
          aria-label="Console module groups"
          className="inline-flex max-w-full overflow-x-auto no-scrollbar items-center gap-1 p-1 rounded-xl bg-[#0B0D14] border border-white/[0.1]"
        >
          {[
            { id: 'operations' as const, label: 'Operations & Remediation' },
            { id: 'ai_knowledge' as const, label: 'AI & Knowledge' },
            { id: 'governance' as const, label: 'Governance, FinOps & Fleet' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setTab(tab.id)}
              className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white text-black'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onStartTour}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Compass className="w-3.5 h-3.5" />
          <span>Guided 8-step tour</span>
        </button>
      </div>

      {/* Master Explorer Stage: Module Selector Column + Interactive Module Demonstration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Module Selector List */}
        <div className="lg:col-span-4 flex flex-col gap-2.5">
          {filteredModules.map((mod) => {
            const Icon = mod.Icon;
            const isSelected = mod.id === activeModule.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => {
                  setSelectedModuleId(mod.id);
                  setSimulatedRun(null);
                }}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3.5 ${
                  isSelected
                    ? 'bg-[#0B0E18] border-sky-400/50'
                    : 'bg-[#07080D] border-white/[0.08] hover:border-white/[0.18]'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${
                    isSelected
                      ? 'bg-[#006CFF]/20 border-sky-400/40 text-sky-300'
                      : 'bg-white/[0.04] border-white/[0.09] text-zinc-400'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-semibold text-white">{mod.name}</p>
                  <p className="text-xs text-zinc-400 leading-snug line-clamp-2">{mod.headline}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Active Module Detail + Interactive Product Frame */}
        <div className="lg:col-span-8 rounded-2xl bg-[#07080D] border border-white/[0.11] p-6 sm:p-8 flex flex-col justify-between">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeModule.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              {/* Module Headline & Description */}
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2 max-w-2xl">
                  <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
                    <ActiveIcon className="w-3.5 h-3.5 text-sky-400" />
                    <span>{activeModule.name} Module</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-300">{activeModule.benefit}</span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
                    {activeModule.headline}
                  </h3>
                  <p className="text-sm text-zinc-400 leading-relaxed">{activeModule.description}</p>
                </div>
              </div>

              {/* Key Capabilities List */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {activeModule.capabilities.map((cap, idx) => (
                  <div
                    key={cap}
                    className="p-3.5 rounded-xl bg-[#0B0D14] border border-white/[0.08] space-y-1.5"
                  >
                    <span className="text-xs font-mono text-zinc-500 tabular-nums">0{idx + 1}.</span>
                    <p className="text-xs text-zinc-200 leading-relaxed">{cap}</p>
                  </div>
                ))}
              </div>

              {/* Interactive Module Demonstration Frame */}
              <div className="rounded-xl bg-[#04060B] border border-white/[0.1] overflow-hidden">
                <div className="px-4 py-3 border-b border-white/[0.08] bg-[#0B0D14] flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-mono text-zinc-300">{activeModule.previewHeader}</span>
                  <button
                    type="button"
                    onClick={() => setSimulatedRun(activeModule.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#006CFF]/15 hover:bg-[#006CFF]/25 border border-sky-400/35 text-xs font-medium text-sky-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {activeModule.previewActionLabel}
                  </button>
                </div>

                <div className="divide-y divide-white/[0.06] px-4">
                  {activeModule.previewRows.map((row) => (
                    <div
                      key={row.label}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                    >
                      <span className="font-medium text-zinc-200">{row.label}</span>
                      <div className="flex items-center gap-3 sm:justify-end">
                        <span className="text-zinc-400 font-mono tabular-nums">{row.value}</span>
                        <span className="text-sky-300 font-medium shrink-0">{row.status}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {simulatedRun === activeModule.id && (
                  <div className="px-4 py-2.5 bg-emerald-500/10 border-t border-emerald-400/25 text-xs text-emerald-200 flex items-center justify-between gap-2">
                    <span>Simulated check completed: {activeModule.previewOutcome}</span>
                    <span className="font-mono text-emerald-300 shrink-0">Verified</span>
                  </div>
                )}
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Bottom Module CTA */}
          <div className="pt-6 mt-6 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
            <span className="text-xs text-zinc-500">
              Preview uses representative workspace telemetry. Sign in to run live workflows.
            </span>
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Explore {activeModule.name}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
