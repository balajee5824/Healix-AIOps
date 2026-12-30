import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  DollarSign,
  FileCode2,
  GitMerge,
  GitPullRequest,
  Lock,
  Rocket,
  Settings2,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { ROLE_DEFINITIONS } from '../../lib/rbac';
import type { UserRole } from '../../types';

interface SectionActionProps {
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onOpenDemo: () => void;
}

/* ============================================================================
   SECTION 5: HOW EVERYTHING WORKS TOGETHER — Connected Closed-Loop Ecosystem
   ============================================================================ */
interface LifecycleStage {
  id: string;
  step: string;
  time: string;
  metric: string;
  title: string;
  modules: string;
  integrations: string;
  detail: string;
  evidence: string;
  Icon: React.FC<{ className?: string }>;
}

const LIFECYCLE_STAGES: LifecycleStage[] = [
  {
    id: 'intake',
    step: '01',
    time: 'T+00:00',
    metric: '48 signals',
    title: 'Hybrid telemetry & alert intake',
    modules: 'Observability · Integrations',
    integrations: 'VMware vCenter · Zabbix · CloudWatch · Prometheus',
    detail:
      'Upstream database and DirectConnect saturation triggers overlapping latency, hypervisor, and pod-restart alarms across on-prem racks and cloud services.',
    evidence: '48 raw alerts normalized across NYC-DC1 & AWS clusters',
    Icon: Activity,
  },
  {
    id: 'correlate',
    step: '02',
    time: 'T+00:18',
    metric: '1 root cause',
    title: 'Decision Engine & correlation',
    modules: 'Decision Engine · AI Router · Correlation',
    integrations: 'PagerDuty · Jira · ServiceNow deduplication',
    detail:
      'Signals stream through the Decision Engine Reasoning Core while Context Compression strips 76% log noise, routes triage to an SLM, and merges outbound tickets.',
    evidence: '97.9% alert noise reduced · Confidence threshold 92%',
    Icon: GitMerge,
  },
  {
    id: 'guard',
    step: '03',
    time: 'T+00:46',
    metric: '15% canary cap',
    title: 'Visual playbook & Shadow approval',
    modules: 'Playbook Editor · Remediation · On-Call',
    integrations: 'Slack Block Kit #ops-approvals · Microsoft Teams',
    detail:
      'Healix evaluates conditional playbook branches in Shadow Mode, verifies pinned rollbacks, and pages active on-call Approvers for Tier-1 production sign-off.',
    evidence: 'Approver sign-off logged · Rollback armed',
    Icon: ShieldCheck,
  },
  {
    id: 'recover',
    step: '04',
    time: 'T+01:32',
    metric: 'Fixed + PR',
    title: 'Recovery & closed-loop Fix PR',
    modules: 'Remediation · Pre-Deploy Immune Gate',
    integrations: 'GitHub PR · CI/CD Immune Gate',
    detail:
      'PgBouncer pools drain safely, P99 latency returns to 148ms, and Healix drafts a Fix PR updating pool limits—validated by the Pre-Deploy Immune Gate.',
    evidence: 'PR #4812 staged · Immune check PASS (94%)',
    Icon: GitPullRequest,
  },
  {
    id: 'sustain',
    step: '05',
    time: 'T+02:14',
    metric: 'Sealed & live',
    title: 'Status sync, FinOps reclaim & audit',
    modules: 'Status Page · AI FinOps · Audit & Compliance',
    integrations: 'SOC 2 · ISO 27001 · HIPAA · PCI-DSS v4.0',
    detail:
      'Public Status Page SLA charts update automatically, FinOps Auto-Reclaim scales down burst capacity after cooldown, and Audit seals a SHA-256 evidence pack.',
    evidence: 'SLA updated · Regulator Evidence Pack signed',
    Icon: CheckCircle2,
  },
];

export const EcosystemWorkflowSection: React.FC<{ onOpenDemo: () => void }> = ({
  onOpenDemo,
}) => {
  const [activeId, setActiveId] = useState<string>('correlate');
  const active = LIFECYCLE_STAGES.find((s) => s.id === activeId) || LIFECYCLE_STAGES[1];

  return (
    <section
      id="ecosystem-flow-section"
      className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24 scroll-mt-24"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-10">
        <div className="space-y-2.5 max-w-2xl">
          <p className="text-xs font-mono tracking-[0.04em] text-sky-400">
            05 · How Everything Works Together
          </p>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            One closed loop from signal storm to signed audit pack
          </h2>
        </div>
        <button
          type="button"
          onClick={onOpenDemo}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-white transition-colors cursor-pointer self-start lg:self-auto whitespace-nowrap"
        >
          <span>Preview console workflow</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 5 Interactive Connected Lifecycle Nodes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
        {LIFECYCLE_STAGES.map((stage) => {
          const isSelected = stage.id === active.id;
          const Icon = stage.Icon;
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => setActiveId(stage.id)}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-4 ${
                isSelected
                  ? 'bg-[#0B0E18] border-sky-400/50'
                  : 'bg-[#07080D] border-white/[0.08] hover:border-white/[0.18]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-zinc-500 tabular-nums">
                  {stage.step} · {stage.time}
                </span>
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isSelected ? 'text-amber-300' : 'text-zinc-400'
                  }`}
                />
              </div>
              <div>
                <p
                  className={`text-base font-semibold font-mono tabular-nums ${
                    isSelected ? 'text-sky-300' : 'text-white'
                  }`}
                >
                  {stage.metric}
                </p>
                <p className="text-sm font-medium text-white mt-0.5">{stage.title}</p>
                <p className="text-xs text-zinc-500 mt-1 truncate">{stage.modules}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Expanded Stage Trace Panel */}
      <div className="rounded-2xl bg-[#07080D] border border-white/[0.1] p-5 sm:p-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={active.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center"
          >
            <div className="lg:col-span-7 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
                <span className="text-amber-300">{active.modules}</span>
                <span aria-hidden="true">·</span>
                <span>{active.integrations}</span>
              </div>
              <p className="text-sm text-zinc-200 leading-relaxed">{active.detail}</p>
            </div>
            <div className="lg:col-span-5 lg:border-l lg:border-white/[0.08] lg:pl-6 flex items-center gap-2.5 text-xs font-mono text-zinc-300">
              <Terminal className="w-4 h-4 text-sky-400 shrink-0" />
              <span>{active.evidence}</span>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
};

/* ============================================================================
   SECTION 6: REAL BUSINESS APPLICATIONS — Practical Implemented Workflows
   ============================================================================ */
const BUSINESS_APPLICATIONS = [
  {
    id: 'decision_playbooks',
    tabLabel: 'Decision Engine & Playbooks',
    headline: 'Route live signals through policy rules and visual SOP playbooks',
    scenario:
      'A Prometheus and PagerDuty alert fires during peak checkout load; SREs need transparent reasoning before touching production databases.',
    workflow: [
      'Decision Engine ingests the alert across Live Flow, matches SOP-RDS-04, and evaluates policy confidence and blast-radius gates.',
      'Operators test policy threshold changes inside the isolated What-If Simulator without writing to production state.',
      'Visual Drag-and-Drop SOP Playbook Editor runs diagnostics, conditional branches, health checks, and rollback checkpoints safely.',
    ],
    outcome: 'Combines policy-governed routing with visual multi-step workflow execution and audit trails.',
    modules: 'Decision Engine · Visual Playbook Editor · Audit',
  },
  {
    id: 'immune_gate',
    tabLabel: 'Pre-Deploy Immune Gate',
    headline: 'Stop recurring outages before infrastructure PRs merge',
    scenario:
      'A platform engineer updates PgBouncer connection limits in Terraform before a high-traffic release.',
    workflow: [
      'Pre-Deploy Immune Gate scans the PR diff against historical incident fingerprints in Correlation & Detection.',
      'Flags unsafe connection-pool ratios and surfaces the exact past incident and rollback risk.',
      'Approvers or Tenant Admins either block the merge or record an explicit RBAC-logged override.',
    ],
    outcome: 'Turns past postmortems into automated CI/CD deployment guardrails.',
    modules: 'Correlation & Detection · Fix PR Generator',
  },
  {
    id: 'shadow_mode',
    tabLabel: 'Shadow Mode Verification',
    headline: 'Prove autonomous playbook safety in read-only Shadow Mode',
    scenario:
      'An enterprise SRE lead wants to validate AI-suggested remediations on Tier-1 payment services before enabling execution.',
    workflow: [
      'Remediation runs playbooks in read-only Shadow Mode alongside human on-call responders.',
      'Scores decision parity, projected MTTR speedup, and canary blast-radius limits (15% cap).',
      'Promotes playbooks to live execution only after parity and rollback safety are verified.',
    ],
    outcome: 'Builds operator confidence with quantitative pre-production parity evidence.',
    modules: 'Remediation · Overview Analytics',
  },
  {
    id: 'finops_reclaim',
    tabLabel: 'FinOps Auto-Reclaim',
    headline: 'Reclaim emergency burst capacity automatically after cooldown',
    scenario:
      'Auto-healing scales compute and database capacity to absorb a sudden spike, risking permanent monthly cloud bloat.',
    workflow: [
      'AI FinOps Agent opens a tracked emergency burst lease with a tenant-configured cooldown window.',
      'Once telemetry stabilizes, Auto-Reclaim scales down idle nodes and unattached EBS volumes.',
      'Calculates monthly cost prevented alongside per-incident AI token unit economics.',
    ],
    outcome: 'Prevents emergency incident fixes from becoming lingering cloud waste.',
    modules: 'AI FinOps Agent · Observability',
  },
  {
    id: 'living_sop',
    tabLabel: 'Living SOP Drift Sync',
    headline: 'Keep operational runbooks synchronized with live cluster changes',
    scenario:
      'Cluster scaling parameters evolve over months while static Markdown runbooks fall out of date.',
    workflow: [
      'Skills & SOPs scans live telemetry and resolved incidents against uploaded SOP runbooks.',
      'Surfaces exact threshold diffs (for example, updating pool sizes from 200 to 320).',
      'Applies 1-click versioned updates and refreshes executable skill steps immediately.',
    ],
    outcome: 'Eliminates manual wiki maintenance and stale incident playbooks.',
    modules: 'Skills & SOPs · Healix Chatbot',
  },
];

export const RealApplicationsSection: React.FC<{ onOpenLogin: () => void }> = ({
  onOpenLogin,
}) => {
  const [activeAppId, setActiveAppId] = useState<string>('decision_playbooks');
  const current =
    BUSINESS_APPLICATIONS.find((a) => a.id === activeAppId) || BUSINESS_APPLICATIONS[0];

  return (
    <section
      id="applications-section"
      className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24 scroll-mt-24"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-10">
        <div className="space-y-2.5 max-w-2xl">
          <p className="text-xs font-mono tracking-[0.04em] text-amber-300">
            06 · Real Business Applications
          </p>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            Practical workflows built for daily operations
          </h2>
        </div>
        <p className="text-sm text-zinc-400 max-w-sm leading-relaxed">
          Concrete scenarios implemented directly inside Healix modules today.
        </p>
      </div>

      {/* Scenario Switcher */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#0B0D14] border border-white/[0.1] w-fit max-w-full mb-6">
        {BUSINESS_APPLICATIONS.map((app) => (
          <button
            key={app.id}
            type="button"
            onClick={() => setActiveAppId(app.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              app.id === current.id ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {app.tabLabel}
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-[#07080D] border border-white/[0.11] p-6 sm:p-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-mono text-sky-300">{current.modules}</p>
              <h3 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
                {current.headline}
              </h3>
              <p className="text-sm text-zinc-400 leading-relaxed">{current.scenario}</p>
              <div className="pt-2 border-t border-white/[0.08]">
                <p className="text-xs text-zinc-500">Operational Outcome</p>
                <p className="text-sm font-medium text-zinc-200 mt-1">{current.outcome}</p>
              </div>
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-white transition-colors cursor-pointer pt-1"
              >
                <span>Try this workflow in console</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="lg:col-span-7 divide-y divide-white/[0.07] border-y border-white/[0.07]">
              {current.workflow.map((step, i) => (
                <div key={step} className="py-4 flex items-start gap-4">
                  <span className="text-xs font-mono text-amber-300 tabular-nums shrink-0 mt-0.5">
                    0{i + 1}.
                  </span>
                  <p className="text-sm text-zinc-200 leading-relaxed">{step}</p>
                </div>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
};

/* ============================================================================
   SECTION 7: ENTERPRISE READINESS — Interactive 6-Role RBAC + Auditability
   ============================================================================ */
const ROLE_ORDER: UserRole[] = [
  'super_admin',
  'tenant_admin',
  'ops_engineer',
  'approver',
  'auditor',
  'viewer',
];

const MODULE_LABELS: Record<string, string> = {
  overview: 'Overview',
  decision_engine: 'Decision Engine',
  observability: 'Observability',
  correlation: 'Correlation & Detection',
  remediation: 'Shadow & Playbooks',
  on_call: 'On-Call & Escalation',
  status_page: 'Status Page',
  ai_intelligence: 'AI Router & Alert Storm',
  gemini_chat: 'Healix AI Copilot',
  knowledge_base: 'Skills & SOPs',
  ai_governance: 'AI Governance',
  finops: 'AI FinOps Agent',
  audit: 'Audit & Compliance',
  integrations: 'Integrations & Webhooks',
  onboarding: 'Onboarding & RBAC',
  multi_tenant: 'Multi-Tenant Admin',
  settings: 'Settings',
};

const MODULE_KEYS = Object.keys(MODULE_LABELS);

export const EnterpriseReadinessSection: React.FC<{ onOpenLogin: () => void }> = ({
  onOpenLogin,
}) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>('approver');
  const rolePerm = ROLE_DEFINITIONS[selectedRole];
  const permittedCount = MODULE_KEYS.filter(
    (k) => k === 'onboarding' || rolePerm.allowedModules.includes(k as any)
  ).length;

  return (
    <section
      id="security-section"
      className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24 scroll-mt-24 space-y-10"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2.5 max-w-2xl">
          <p className="text-xs font-mono tracking-[0.04em] text-sky-400">
            07 · Enterprise Readiness
          </p>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            Least-privilege governance, multi-tenancy, and verifiable audit packs
          </h2>
        </div>
        <p className="text-sm text-zinc-400 max-w-sm leading-relaxed">
          Inspect how Healix enforces strict role boundaries across all {MODULE_KEYS.length} capability modules and 4 compliance frameworks.
        </p>
      </div>

      {/* Interactive 6-Role RBAC Matrix Inspector */}
      <div className="rounded-2xl bg-[#07080D] border border-white/[0.11] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div>
            <p className="text-sm font-semibold text-white">Interactive 6-Role RBAC Explorer</p>
            <p className="text-xs text-zinc-400 mt-0.5">
              Select a role to inspect permitted modules and high-risk approval authority. Customize policies live inside Onboarding &amp; RBAC Studio.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ROLE_ORDER.map((r) => {
              const def = ROLE_DEFINITIONS[r];
              const isSelected = r === selectedRole;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSelectedRole(r)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                    isSelected
                      ? 'bg-white text-black border-white'
                      : 'bg-[#0B0D14] text-zinc-300 border-white/[0.09] hover:border-white/[0.22]'
                  }`}
                >
                  {def.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div className="space-y-1.5">
              <p className="text-lg font-semibold text-white">{rolePerm.name}</p>
              <p className="text-sm text-zinc-400 leading-relaxed">{rolePerm.description}</p>
            </div>
            <div className="divide-y divide-white/[0.07] border-y border-white/[0.07] text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-zinc-400">Permitted modules</span>
                <span className="font-mono text-white tabular-nums">
                  {permittedCount} / {MODULE_KEYS.length}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-zinc-400">High-risk playbook approval</span>
                <span className={rolePerm.canApproveHighRisk ? 'text-emerald-300 font-medium' : 'text-zinc-500'}>
                  {rolePerm.canApproveHighRisk ? 'Authorized' : 'Restricted'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-zinc-400">Audit &amp; evidence exports</span>
                <span className={rolePerm.canViewAuditLogs ? 'text-sky-300 font-medium' : 'text-zinc-500'}>
                  {rolePerm.canViewAuditLogs ? 'Full Access' : 'Restricted'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-zinc-400">Cross-tenant fleet management</span>
                <span className={rolePerm.canManageTenants ? 'text-amber-300 font-medium' : 'text-zinc-500'}>
                  {rolePerm.canManageTenants ? 'Super Admin Only' : 'Single Tenant'}
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {MODULE_KEYS.map((modKey) => {
              const allowed =
                modKey === 'onboarding' || rolePerm.allowedModules.includes(modKey as any);
              const actions = rolePerm.moduleActions[modKey as keyof typeof rolePerm.moduleActions] || [];
              return (
                <div
                  key={modKey}
                  className={`p-3 rounded-xl border text-xs space-y-1 ${
                    allowed
                      ? 'bg-[#0B0D14] border-sky-400/30 text-white'
                      : 'bg-[#05060A] border-white/[0.05] text-zinc-600'
                  }`}
                >
                  <p className="font-medium truncate">{MODULE_LABELS[modKey]}</p>
                  <p className="font-mono text-[11px] truncate">
                    {allowed ? actions.join(' · ') : 'No access'}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3 Enterprise Controls Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-2xl bg-[#07080D] border border-white/[0.09] p-6 space-y-3">
          <Lock className="w-5 h-5 text-sky-400" />
          <h3 className="text-base font-semibold text-white">One-Click Regulator Evidence Packs</h3>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Export cryptographically signed HTML and JSON bundles linking incident timelines, SLA recovery proof, and RBAC approvals to SOC 2, ISO 27001, HIPAA, and PCI-DSS v4.0.
          </p>
        </div>
        <div className="rounded-2xl bg-[#07080D] border border-white/[0.09] p-6 space-y-3">
          <ShieldCheck className="w-5 h-5 text-amber-400" />
          <h3 className="text-base font-semibold text-white">AI Governance &amp; Kill-Switches</h3>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Monitor quality drift alerts, daily model spend thresholds, and trigger immediate Approver-gated kill-switches or a Super Admin platform pause switch.
          </p>
        </div>
        <div className="rounded-2xl bg-[#07080D] border border-white/[0.09] p-6 space-y-3">
          <DollarSign className="w-5 h-5 text-emerald-400" />
          <h3 className="text-base font-semibold text-white">Multi-Tenant Region Isolation</h3>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Isolate tenants across North America, EMEA, APAC, and FedRAMP regions with per-organization cluster quotas, routing rules, and audit chains.
          </p>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onOpenLogin}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-white transition-colors cursor-pointer"
        >
          <span>Test all 6 RBAC roles with 1-click sign-in</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
};

/* ============================================================================
   SECTION 8: WHY HEALIX + 3 STEPS + PRICING + FAQ
   ============================================================================ */
const COMPARISON_ROWS = [
  {
    dimension: 'Alert Correlation',
    traditional: 'Separate monitoring dashboards generate duplicate tickets per symptom.',
    healix: 'Alert Storm clustering groups related signals into 1 root cause with 76% compressed context.',
  },
  {
    dimension: 'Runbook Reliability',
    traditional: 'Static wiki runbooks drift behind cluster changes and break during incidents.',
    healix: 'Living SOP Drift Detector flags topology differences and applies 1-click version updates.',
  },
  {
    dimension: 'Decision & Playbooks',
    traditional: 'Ad-hoc SSH/CLI scripts lack dry-run validation, branching logic, or confidence gating.',
    healix: 'Decision Engine policies, isolated What-If Simulator, Visual Playbook Editor, and 15% canary caps.',
  },
  {
    dimension: 'AI & Cloud Cost',
    traditional: 'All prompts hit expensive frontier LLMs; burst nodes stay running post-incident.',
    healix: 'SLM-first complexity routing paired with FinOps Auto-Reclaim cooldown leases.',
  },
  {
    dimension: 'On-Call & Status Transparency',
    traditional: 'Manual rotation spreadsheets and delayed status page updates during active incidents.',
    healix: 'Built-in On-Call rotations + severity escalation paired with live SLA Status Page graphs.',
  },
  {
    dimension: 'Compliance Evidence',
    traditional: 'Engineers reconstruct Slack threads and terminal logs manually for auditors.',
    healix: 'SHA-256 hash-chained audit trail exports board-ready Regulator Evidence Packs in one click.',
  },
];

export const WhyAndConversionSections: React.FC<SectionActionProps> = ({
  onOpenLogin,
  onOpenRegister,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [billing, setBilling] = useState<'monthly' | 'yearly'>('monthly');
  const [openFaq, setOpenFaq] = useState<number>(0);

  const onboardingSteps = [
    {
      num: 1 as const,
      code: '01.',
      title: 'Sign in with persona-guided onboarding',
      desc: 'Authenticate with Google SSO, email credentials, or 1-click RBAC roles and launch a role-tailored walkthrough automatically.',
      points: [
        '6 roles: Super Admin, Tenant Admin, Ops Engineer, Approver, Auditor, Viewer',
        'Customize persona visibility, checklists, and dashboard widgets in RBAC Studio',
      ],
    },
    {
      num: 2 as const,
      code: '02.',
      title: 'Connect webhooks and build visual playbooks',
      desc: 'Stream PagerDuty, Prometheus, Datadog, AWS CloudWatch/SNS, Zabbix, and VMware vCenter into Decision Engine and author recovery flows visually.',
      points: [
        'Design branching recovery workflows in the Drag-and-Drop SOP Playbook Editor',
        'Send Slack Block Kit notifications and bind ServiceNow, Jira, and On-Call escalation',
      ],
    },
    {
      num: 3 as const,
      code: '03.',
      title: 'Simulate, verify SLA health, and seal audit packs',
      desc: 'Test policies inside Decision Engine Simulator, validate blast radius in Shadow Mode, track live SLA uptime graphs, and export compliance evidence.',
      points: [
        'Score decision parity and track model drift in the Decision Engine Scorecard',
        'Export SHA-256 Regulator Evidence Packs across 4 compliance standards',
      ],
    },
  ];
  const activeStep = onboardingSteps.find((s) => s.num === step) || onboardingSteps[0];

  const faqs = [
    {
      q: 'What is Healix?',
      a: 'Healix is a multi-tenant AIOps console uniting executive KPI analytics, a real-time Decision Engine (Live Flow, Policies, What-If Simulator, Scorecard), visual drag-and-drop SOP Playbooks, On-Call rotations, live SLA Status Pages, AI model governance, FinOps Auto-Reclaim, and SHA-256 compliance auditing.',
    },
    {
      q: 'Which integrations are supported in the platform?',
      a: 'Live webhooks and telemetry cover PagerDuty, Prometheus Alertmanager, Datadog, AWS CloudWatch/SNS, Zabbix, VMware vCenter, ADOT EKS, RDS Performance Insights, and Amazon Bedrock. Outbound ITSM and ChatOps connectors cover Slack Block Kit, Microsoft Teams, OpsGenie, ServiceNow, and Jira Software.',
    },
    {
      q: 'How does Healix keep production changes safe?',
      a: 'Every rule routes through Decision Engine confidence gates and an isolated What-If Simulator, paired with Shadow Mode validation, 15% canary blast-radius caps, pinned rollback checkpoints, Pre-Deploy Immune Gate CI/CD checks, and dual-approval 6-role RBAC.',
    },
    {
      q: 'Which compliance frameworks are mapped in Audit & Compliance?',
      a: 'Audit & Compliance maps immutable SHA-256 event logs and Regulator Evidence Packs to SOC 2 Type II, ISO/IEC 27001:2022, HIPAA Security Rule, and PCI-DSS v4.0.',
    },
    {
      q: 'Does the landing page show live customer data?',
      a: 'No. Every interactive preview on the landing page uses safe local simulation data so you can explore workflows immediately without signing in. Sign in to inspect the full authenticated workspace.',
    },
  ];

  return (
    <>
      {/* SECTION 8A: WHY HEALIX — Grounded Architectural Contrast */}
      <section
        id="differentiators-section"
        className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24 scroll-mt-24"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-10">
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-xs font-mono tracking-[0.04em] text-amber-300">
              08 · Why Healix
            </p>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              Engineered as one control plane, not stitched point tools
            </h2>
          </div>
          <p className="text-sm text-zinc-400 max-w-sm leading-relaxed">
            How unified signal correlation, SLM routing, and compliance evidence compare to fragmented operations stacks.
          </p>
        </div>

        <div className="rounded-2xl bg-[#07080D] border border-white/[0.11] overflow-hidden">
          <div className="hidden md:grid md:grid-cols-12 px-6 py-3.5 bg-[#0B0D14] border-b border-white/[0.08] text-xs font-mono text-zinc-400">
            <div className="col-span-3">Operational Dimension</div>
            <div className="col-span-4">Disconnected Tooling</div>
            <div className="col-span-5 text-sky-300">Healix Unified Control Plane</div>
          </div>
          <div className="divide-y divide-white/[0.07]">
            {COMPARISON_ROWS.map((row) => (
              <div
                key={row.dimension}
                className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-6 items-start text-sm"
              >
                <div className="md:col-span-3 font-semibold text-white">{row.dimension}</div>
                <div className="md:col-span-4 text-zinc-400 text-xs sm:text-sm leading-relaxed">
                  {row.traditional}
                </div>
                <div className="md:col-span-5 text-zinc-200 text-xs sm:text-sm leading-relaxed">
                  {row.healix}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 8B: 3 STEPS TO GET STARTED */}
      <section id="steps-section" className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-20 scroll-mt-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div className="space-y-2">
            <p className="text-xs font-mono tracking-[0.04em] text-sky-400">
              Onboarding Sequence
            </p>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              Three steps from sign-in to verified autonomy
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-3 border-b border-white/[0.1] mb-8">
          {onboardingSteps.map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num)}
              className={`pb-3 text-left font-mono text-xs sm:text-sm transition-colors cursor-pointer relative ${
                step === s.num ? 'text-white font-semibold' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {s.code} {s.num === 1 ? 'Authenticate' : s.num === 2 ? 'Connect & Ingest' : 'Simulate & Audit'}
              {step === s.num && (
                <span className="absolute left-0 right-0 bottom-0 h-0.5 bg-gradient-to-r from-amber-400 to-sky-500" />
              )}
            </button>
          ))}
        </div>

        <div className="rounded-2xl bg-[#07080D] border border-white/[0.1] p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <h3 className="text-2xl font-semibold text-white tracking-tight">{activeStep.title}</h3>
            <p className="text-sm text-zinc-400 leading-relaxed">{activeStep.desc}</p>
            <div className="space-y-2.5 pt-2">
              {activeStep.points.map((pt) => (
                <div
                  key={pt}
                  className="px-4 py-3 rounded-xl bg-[#0B0D14] border border-white/[0.08] text-xs sm:text-sm text-zinc-200"
                >
                  {pt}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-2.5">
            {[
              { n: 1, icon: FileCode2, title: 'Authenticate', sub: 'Select tenant & 6-role RBAC scope' },
              { n: 2, icon: Settings2, title: 'Configure', sub: 'Connect AWS/ITSM & upload SOPs' },
              { n: 3, icon: Rocket, title: 'Simulate & Seal', sub: 'Shadow dry-run, PR check & SHA-256 log' },
            ].map((item) => {
              const Icon = item.icon;
              const isCurrent = step === item.n;
              return (
                <button
                  key={item.n}
                  type="button"
                  onClick={() => setStep(item.n as 1 | 2 | 3)}
                  className={`w-full text-left rounded-xl px-4 py-3.5 border flex items-center gap-3.5 transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-[#0D1A38] border-sky-400/55 text-white'
                      : 'bg-[#0B0D14] border-white/[0.08] text-zinc-300 hover:border-white/[0.18]'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isCurrent ? 'text-amber-300' : 'text-zinc-400'}`} />
                  <div>
                    <p className="text-xs font-semibold text-white">{item.title}</p>
                    <p className="text-xs text-zinc-400">{item.sub}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* PRICING */}
      <section id="pricing-section" className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24 scroll-mt-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div className="space-y-2.5">
            <p className="text-xs font-mono tracking-[0.04em] text-amber-300">
              Flexible Plans
            </p>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              Transparent cluster pricing as your fleet grows
            </h2>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0D0E14] border border-white/[0.1] self-start md:self-auto">
            <button
              type="button"
              onClick={() => setBilling('monthly')}
              className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                billing === 'monthly' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBilling('yearly')}
              className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                billing === 'yearly' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <span>Yearly</span>
              <span className={billing === 'yearly' ? 'text-amber-600 font-semibold' : 'text-amber-400 font-semibold'}>
                30% off
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          <div className="rounded-2xl bg-[#07080D] border border-white/[0.1] p-7 flex flex-col justify-between">
            <div>
              <p className="text-sm font-medium text-zinc-300 mb-2">Core</p>
              <div className="flex items-baseline gap-1.5 font-mono tabular-nums mb-1">
                <span className="text-4xl font-semibold text-white">
                  {billing === 'monthly' ? '$49' : '$34'}
                </span>
                <span className="text-xs text-zinc-400">/cluster · mo</span>
              </div>
              <p className="text-xs text-zinc-500 mb-6">
                {billing === 'yearly' ? '$408 billed annually · Save $180/yr' : 'Billed monthly · Cancel anytime'}
              </p>
              <button
                type="button"
                onClick={onOpenRegister}
                className="w-full h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.14] text-white text-xs font-medium transition-colors cursor-pointer mb-7"
              >
                Get Started
              </button>
              <ul className="space-y-3 text-xs sm:text-sm text-zinc-200">
                {[
                  'Overview & Observability streams',
                  'Correlation & Detection grouping',
                  'Healix Chatbot copilot',
                  'Skills & SOPs document library',
                  'Standard ITSM & ChatOps connectors',
                ].map((f) => (
                  <li key={f} className="flex items-center gap-2.5">
                    <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div
            className="rounded-2xl border border-sky-400/40 p-7 flex flex-col justify-between"
            style={{
              background:
                'linear-gradient(180deg, #090C16 0%, #0A132B 60%, rgba(28, 86, 204, 0.38) 100%)',
            }}
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-sm font-medium text-sky-300">Autopilot</p>
                <span className="text-xs font-medium text-amber-300">Most popular</span>
              </div>
              <div className="flex items-baseline gap-1.5 font-mono tabular-nums mb-1">
                <span className="text-4xl font-semibold text-white">
                  {billing === 'monthly' ? '$99' : '$69'}
                </span>
                <span className="text-xs text-zinc-400">/cluster · mo</span>
              </div>
              <p className="text-xs text-sky-200/75 mb-6">
                {billing === 'yearly' ? '$828 billed annually · Save $360/yr' : 'Billed monthly · Cancel anytime'}
              </p>
              <button
                type="button"
                onClick={onOpenRegister}
                className="w-full h-10 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-semibold transition-colors cursor-pointer mb-7"
              >
                Get Started
              </button>
              <ul className="space-y-3 text-xs sm:text-sm text-zinc-200">
                {[
                  'Everything in Core',
                  'Decision Engine Live Flow, Simulator & Scorecard',
                  'Visual Drag-and-Drop SOP Playbook Editor',
                  'Shadow Mode & Pre-Deploy Immune Gate',
                  'On-Call Rotations & Live SLA Status Page',
                ].map((f) => (
                  <li key={f} className="flex items-center gap-2.5">
                    <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-2xl bg-[#07080D] border border-white/[0.1] p-7 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-400 mb-1">Enterprise Governance</p>
              <h3 className="text-3xl font-semibold text-white tracking-tight mb-3">HyperScale</h3>
              <p className="text-xs text-zinc-400 leading-relaxed mb-6">
                Full multi-tenant fleet controls, AI Governance kill-switches, FinOps Auto-Reclaim, and Regulator Evidence Packs.
              </p>
              <ul className="space-y-3 text-xs sm:text-sm text-zinc-200 mb-8">
                {[
                  'Multi-Tenant Admin & 6-role RBAC',
                  'AI Governance & Kill-Switch circuits',
                  'AI FinOps Agent & Auto-Reclaim leases',
                  'SOC 2, ISO 27001, HIPAA, PCI-DSS packs',
                ].map((f) => (
                  <li key={f} className="flex items-center gap-2.5">
                    <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={onOpenLogin}
              className="w-full h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.14] text-white text-xs font-medium transition-colors cursor-pointer"
            >
              Open Console Preview
            </button>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq-section" className="w-full max-w-4xl mx-auto px-5 sm:px-8 py-16 sm:py-24 scroll-mt-24">
        <div className="text-center space-y-2.5 mb-10">
          <p className="text-xs font-mono tracking-[0.04em] text-zinc-400">FAQ</p>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="space-y-3">
          {faqs.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="rounded-2xl bg-[#07080D] border border-white/[0.1] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-white/[0.02] transition-colors"
                >
                  <span className="text-sm sm:text-base font-medium text-white">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-white' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      key="content"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="px-6 pb-5 text-sm text-zinc-400 leading-relaxed border-t border-white/[0.06] pt-3">
                        {item.a}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
};
