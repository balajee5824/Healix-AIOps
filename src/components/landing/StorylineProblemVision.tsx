import React, { useRef, useState } from 'react';
import { motion, AnimatePresence, useScroll, useTransform, MotionValue } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { PlatformEcosystem3D } from './PlatformEcosystem3D';
import type { ProductShowcaseTab } from './InteractiveModuleExplorer';
import { ErrorBoundary } from '../ErrorBoundary';

interface ProblemScenario {
  id: string;
  index: string;
  label: string;
  headline: string;
  summary: string;
  withoutHealix: {
    stage: string;
    detail: string;
    impact: string;
  }[];
  withHealixModule: string;
  withHealixResolution: string;
  targetTab: ProductShowcaseTab;
}

const PROBLEM_SCENARIOS: ProblemScenario[] = [
  {
    id: 'storms',
    index: '01.',
    label: 'Hybrid Alert Storms',
    headline: 'A single SAN or database bottleneck fires 48 alerts across on-prem and cloud tools',
    summary:
      'On-call engineers spend critical minutes jumping between VMware vCenter, Zabbix, CloudWatch, Prometheus, and Slack threads before finding the upstream fault.',
    withoutHealix: [
      { stage: 'Signal Surge', detail: 'vCenter, Zabbix SNMP, CloudWatch & Datadog page simultaneously', impact: '48 noisy events' },
      { stage: 'Manual Triage', detail: 'Engineers inspect on-prem racks and cloud pods in separate silos', impact: '+24 min delay' },
      { stage: 'Duplicate Tickets', detail: 'Jira and ServiceNow receive downstream symptoms instead of root cause', impact: 'Split ownership' },
    ],
    withHealixModule: 'Correlation & Detection + AI Router',
    withHealixResolution: 'Collapses 48 hybrid alerts into 1 root-cause incident in 18s with 76% compressed context.',
    targetTab: 'operations',
  },
  {
    id: 'runbooks',
    index: '02.',
    label: 'Stale Runbooks & Risky Changes',
    headline: 'Wiki SOPs drift behind data-center and cloud topology without pre-flight guards',
    summary:
      'Executing outdated recovery steps across bare-metal hosts, OpenShift, or AWS without dependency dry-runs or approval boundaries turns a localized issue into an outage.',
    withoutHealix: [
      { stage: 'Topology Drift', detail: 'Markdown SOP references retired ESXi or PgBouncer pool settings', impact: 'Mismatched commands' },
      { stage: 'Blind Rollout', detail: 'No blast-radius cap or outbound-only edge relay verification', impact: 'Uncapped risk' },
      { stage: 'Audit Scramble', detail: 'Post-incident evidence gathered manually from SSH and cloud logs', impact: 'Days of rework' },
    ],
    withHealixModule: 'Skills & SOPs + Remediation + Audit',
    withHealixResolution: 'Detects SOP drift automatically, simulates a 15% canary cap in Shadow Mode, and seals a SHA-256 audit pack.',
    targetTab: 'ai_knowledge',
  },
  {
    id: 'economics',
    index: '03.',
    label: 'AI Spend & Hybrid Capacity Waste',
    headline: 'Flagship LLM triage, idle on-prem clusters, and emergency cloud scaling inflate costs',
    summary:
      'Sending routine alerts to expensive frontier models while leaving burst EC2 nodes and overprovisioned VMware LUNs un-reclaimed drains IT budgets.',
    withoutHealix: [
      { stage: 'Flat LLM Routing', detail: 'Routine alerts billed at heavyweight reasoning token rates', impact: '3.2x token cost' },
      { stage: 'Unbounded Models', detail: 'No spend caps, drift checks, or instant circuit-breaker kill-switch', impact: 'Silent drift' },
      { stage: 'Orphaned Capacity', detail: 'Oversized cloud instances & idle on-prem ESXi hosts linger after recovery', impact: 'Hybrid infra waste' },
    ],
    withHealixModule: 'AI Governance + AI FinOps Agent',
    withHealixResolution: 'Routes routine triage to fast SLMs, enforces kill-switches, and right-sizes both cloud burst and on-prem capacity.',
    targetTab: 'governance',
  },
];

const MISSION_WORDS =
  'One unified console for hybrid observability, correlation, guarded remediation, and audit across on-premises and cloud.'.split(' ');

const ScrollWord: React.FC<{
  word: string;
  progress: MotionValue<number>;
  range: [number, number];
}> = ({ word, progress, range }) => {
  const opacity = useTransform(progress, range, [0.3, 1]);
  return (
    <motion.span style={{ opacity }} className="inline-block mr-[0.24em] text-white">
      {word}
    </motion.span>
  );
};

function ScrollRevealStatement() {
  const ref = useRef<HTMLHeadingElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start 0.9', 'end 0.55'],
  });

  return (
    <h2
      ref={ref}
      className="text-3xl sm:text-4xl lg:text-[2.6rem] font-semibold tracking-[-0.03em] leading-[1.15] text-zinc-500 text-balance max-w-2xl"
    >
      {MISSION_WORDS.map((word, idx) => {
        const start = idx / MISSION_WORDS.length;
        const end = Math.min(start + 1.8 / MISSION_WORDS.length, 1);
        return <ScrollWord key={`${word}-${idx}`} word={word} progress={scrollYProgress} range={[start, end]} />;
      })}
    </h2>
  );
}

interface StorylineProblemVisionProps {
  onNavigateModuleTab: (tab: ProductShowcaseTab) => void;
}

export const StorylineProblemSection: React.FC<{
  onNavigateModuleTab: (tab: ProductShowcaseTab) => void;
}> = ({ onNavigateModuleTab }) => {
  const [selectedId, setSelectedId] = useState<string>('storms');
  const active = PROBLEM_SCENARIOS.find((s) => s.id === selectedId) || PROBLEM_SCENARIOS[0];

  return (
    <section
      id="problem-section"
      className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24 scroll-mt-24"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-10">
        <div className="space-y-2.5 max-w-2xl">
          <p className="text-xs font-mono tracking-[0.04em] text-amber-300">
            01 · The Problem
          </p>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            Alert storms outpace manual triage
          </h2>
        </div>
        <p className="text-sm text-zinc-400 max-w-sm leading-relaxed">
          Monitoring tools collect signals, but incident recovery still breaks down across disconnected wikis, unguarded scripts, and unmonitored AI spend.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: 3 Interactive Problem Selectors */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          {PROBLEM_SCENARIOS.map((item) => {
            const isSelected = item.id === active.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`text-left p-5 rounded-2xl border transition-colors cursor-pointer space-y-1.5 ${
                  isSelected
                    ? 'bg-[#0B0D14] border-amber-400/45'
                    : 'bg-[#07080D] border-white/[0.08] hover:border-white/[0.18]'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-mono text-zinc-500 tabular-nums">{item.index}</span>
                  <span className={`text-xs font-medium ${isSelected ? 'text-amber-300' : 'text-zinc-500'}`}>
                    {isSelected ? 'Inspecting bottleneck' : 'Select'}
                  </span>
                </div>
                <p className="text-base font-semibold text-white">{item.label}</p>
                <p className="text-xs text-zinc-400 leading-relaxed">{item.headline}</p>
              </button>
            );
          })}
        </div>

        {/* Right: Structured Failure Chain vs. Healix Resolution */}
        <div className="lg:col-span-7 rounded-2xl bg-[#07080D] border border-white/[0.1] p-6 sm:p-8 flex flex-col justify-between">
          <AnimatePresence mode="wait">
            <motion.div
              key={active.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <div className="space-y-2">
                <p className="text-xs font-mono text-zinc-400">Traditional fragmented response</p>
                <h3 className="text-xl font-semibold text-white tracking-tight">{active.headline}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{active.summary}</p>
              </div>

              <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
                {active.withoutHealix.map((row) => (
                  <div
                    key={row.stage}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-zinc-200">{row.stage}</p>
                      <p className="text-xs text-zinc-400">{row.detail}</p>
                    </div>
                    <span className="text-xs font-mono text-rose-300 sm:text-right shrink-0 tabular-nums">
                      {row.impact}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-mono text-sky-300">
                    Healix architecture · {active.withHealixModule}
                  </p>
                  <p className="text-sm text-zinc-200 leading-relaxed">{active.withHealixResolution}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateModuleTab(active.targetTab)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-white transition-colors cursor-pointer shrink-0 whitespace-nowrap self-start sm:self-end"
                >
                  <span>See modules</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
};

export const StorylineVisionSection: React.FC<StorylineProblemVisionProps> = ({
  onNavigateModuleTab,
}) => {
  return (
    <section
      id="about-section"
      className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24 scroll-mt-24 space-y-12"
    >
      {/* Top Vision Header + Concrete Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
        <div className="lg:col-span-8 space-y-4">
          <p className="text-xs font-mono tracking-[0.04em] text-sky-400">
            02 · Platform Vision
          </p>
          <ScrollRevealStatement />
        </div>

        <div className="lg:col-span-4 grid grid-cols-3 gap-5 pt-4 lg:pt-0 border-t lg:border-t-0 lg:border-l border-white/[0.09] lg:pl-7">
          <div>
            <p className="text-2xl sm:text-3xl font-semibold text-white font-mono tabular-nums">17</p>
            <p className="text-xs text-zinc-400 mt-1">Capability modules</p>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-semibold text-white font-mono tabular-nums">6</p>
            <p className="text-xs text-zinc-400 mt-1">RBAC roles</p>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-semibold text-white font-mono tabular-nums">4</p>
            <p className="text-xs text-zinc-400 mt-1">Audit frameworks</p>
          </div>
        </div>
      </div>

      {/* Live Animated Cloud Architecture & AIOps Workflow */}
      <ErrorBoundary
        fallback={
          <div className="w-full rounded-2xl bg-[#07080D] border border-white/[0.11] p-6 text-sm text-zinc-400">
            Interactive cloud architecture workflow preview unavailable on this device.
          </div>
        }
      >
        <PlatformEcosystem3D onExploreModules={onNavigateModuleTab} />
      </ErrorBoundary>
    </section>
  );
};
