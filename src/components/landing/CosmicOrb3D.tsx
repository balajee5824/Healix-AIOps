import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Cloud, Cpu, Database, ShieldCheck } from 'lucide-react';
import type { ProductShowcaseTab } from './CosmoqSections';

interface DomainRow {
  label: string;
  detail: string;
}

interface DomainItem {
  id: string;
  label: string;
  title: string;
  description: string;
  rows: DomainRow[];
  modules: string;
  ctaLabel: string;
  targetTab: ProductShowcaseTab;
  accentColor: string;
  Icon: React.FC<{ className?: string }>;
}

const DOMAINS: DomainItem[] = [
  {
    id: 'k8s',
    label: 'Kubernetes',
    title: 'Cluster & workload operations',
    description:
      'Detect pod evictions, OOM loops, and autoscaling lag across EKS clusters with pre-checked recovery steps.',
    rows: [
      { label: 'Telemetry ingestion', detail: 'ADOT, Prometheus & Container Insights' },
      { label: 'Pre-flight safety', detail: 'Dry-run simulation with canary caps' },
      { label: 'Rollback control', detail: 'Pinned revision checkpoints before rollout' },
    ],
    modules: 'Observability · Remediation · Integrations',
    ctaLabel: 'Explore remediation',
    targetTab: 'automation',
    accentColor: 'text-sky-400',
    Icon: Cpu,
  },
  {
    id: 'obs',
    label: 'Observability',
    title: 'Correlated signal intelligence',
    description:
      'Group noisy alerts from cloud, APM, and log pipelines into a single actionable incident timeline.',
    rows: [
      { label: 'Multi-source intake', detail: 'CloudWatch, Datadog, Grafana & Splunk' },
      { label: 'Alert correlation', detail: 'Collapse duplicate alarms to root cause' },
      { label: 'Incident routing', detail: 'PagerDuty, Slack, Teams, Jira & ServiceNow' },
    ],
    modules: 'Observability · Incident Correlation · Integrations',
    ctaLabel: 'Explore observability',
    targetTab: 'observability',
    accentColor: 'text-sky-400',
    Icon: Cloud,
  },
  {
    id: 'data',
    label: 'Databases',
    title: 'Database & pool resilience',
    description:
      'Match Aurora and RDS saturation events directly to versioned SOPs and guided recovery checklists.',
    rows: [
      { label: 'Health diagnostics', detail: 'Aurora & RDS connection and latency signals' },
      { label: 'SOP extraction', detail: 'Turn uploaded runbooks into reusable skills' },
      { label: 'Cost awareness', detail: 'Track cluster spend alongside FinOps reviews' },
    ],
    modules: 'Skills & SOPs · Remediation · FinOps',
    ctaLabel: 'Explore automation',
    targetTab: 'automation',
    accentColor: 'text-amber-300',
    Icon: Database,
  },
  {
    id: 'sec',
    label: 'Compliance',
    title: 'Governance & audit readiness',
    description:
      'Scope every action through six RBAC roles and preserve reviewable evidence across enterprise frameworks.',
    rows: [
      { label: 'Framework mapping', detail: 'SOC 2, ISO 27001, HIPAA & DORA' },
      { label: 'Role-based control', detail: 'Super Admin down to Auditor & Viewer' },
      { label: 'Evidence exports', detail: 'Downloadable audit & AI governance records' },
    ],
    modules: 'Audit & Compliance · AI Governance · Multi-Tenant Admin',
    ctaLabel: 'Explore governance',
    targetTab: 'governance',
    accentColor: 'text-amber-300',
    Icon: ShieldCheck,
  },
];

interface CosmicOrb3DProps {
  onExploreDomain?: (tab: ProductShowcaseTab) => void;
}

export const CosmicOrb3D: React.FC<CosmicOrb3DProps> = ({ onExploreDomain }) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion || isPaused) return;

    const id = window.setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % DOMAINS.length);
    }, 5200);
    return () => clearTimeout(id);
  }, [activeIndex, isPaused]);

  const current = DOMAINS[activeIndex];
  const ActiveIcon = current.Icon;

  return (
    <div
      className="relative w-full max-w-[540px]"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
    >
      {/* Subtle dual-spectrum horizon glow behind panel, matching hero language */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 rounded-3xl opacity-30 blur-3xl -z-10"
        style={{
          background:
            'radial-gradient(ellipse 46% 52% at 22% 28%, rgba(245, 158, 11, 0.35) 0%, transparent 65%), radial-gradient(ellipse 50% 56% at 82% 76%, rgba(37, 99, 235, 0.42) 0%, transparent 68%)',
        }}
      />

      {/* Obsidian glass panel aligned with Hero Dashboard & Agent Stream */}
      <div className="relative rounded-2xl bg-[#07080D] border border-white/[0.11] overflow-hidden shadow-[0_24px_64px_-24px_rgba(0,0,0,0.85)]">
        {/* Signature Healix top hairline */}
        <div
          aria-hidden="true"
          className="pointer-events-none h-[1px] w-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(245,158,11,0) 0%, rgba(245,158,11,0.72) 28%, rgba(255,255,255,0.45) 50%, rgba(56,189,248,0.78) 72%, rgba(56,189,248,0) 100%)',
          }}
        />

        {/* Hairline segmented domain tabs (underline indicator, zero pill clutter) */}
        <div
          role="tablist"
          aria-label="Platform coverage domains"
          className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-4 border-b border-white/[0.08] bg-[#0B0D14]/90"
        >
          {DOMAINS.map((domain, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={domain.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setActiveIndex(idx)}
                className={`relative py-3 px-3.5 sm:px-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400/70 ${
                  isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {domain.label}
                {isActive && (
                  <motion.span
                    layoutId="about-domain-underline"
                    transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-gradient-to-r from-amber-400/90 via-white/80 to-sky-400/90"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Animated domain content */}
        <div className="p-6 sm:p-7 min-h-[292px] flex flex-col justify-between">
          <AnimatePresence mode="wait">
            <motion.div
              key={current.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.09] flex items-center justify-center shrink-0">
                  <ActiveIcon className={`w-5 h-5 ${current.accentColor}`} />
                </div>
                <div className="min-w-0 space-y-1">
                  <h3 className="text-base sm:text-lg font-semibold text-white tracking-[-0.015em]">
                    {current.title}
                  </h3>
                  <p className="text-xs sm:text-[13px] text-zinc-400 leading-relaxed">
                    {current.description}
                  </p>
                </div>
              </div>

              {/* Clean hairline rows (no nested bordered boxes) */}
              <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                {current.rows.map((row) => (
                  <div
                    key={row.label}
                    className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-4"
                  >
                    <span className="text-xs font-medium text-zinc-200 shrink-0">
                      {row.label}
                    </span>
                    <span className="text-xs text-zinc-400 sm:text-right">
                      {row.detail}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Footer metadata + real jump action */}
          <div className="pt-5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] font-mono text-zinc-500 truncate">
              {current.modules}
            </span>
            {onExploreDomain && (
              <button
                type="button"
                onClick={() => onExploreDomain(current.targetTab)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-white transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <span>{current.ctaLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
