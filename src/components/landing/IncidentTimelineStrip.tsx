import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  GitMerge,
  ShieldCheck,
  Terminal,
} from 'lucide-react';

interface TimelineStage {
  id: string;
  step: string;
  metric: string;
  title: string;
  subtitle: string;
  detail: string;
  evidence: string;
  duration: string;
  tone: 'rose' | 'amber' | 'sky' | 'emerald';
  Icon: React.FC<{ className?: string }>;
}

const STAGES: TimelineStage[] = [
  {
    id: 'storm',
    step: '01',
    metric: '48 alerts',
    title: 'Alert storm detected',
    subtitle: 'CloudWatch, Prometheus & Datadog',
    detail:
      'Connection-pool saturation triggers cascading 5xx alarms, queue-depth warnings, and pod restarts across payments and checkout services.',
    evidence: '48 duplicate events ingested across 3 clusters',
    duration: '00:00',
    tone: 'rose',
    Icon: Activity,
  },
  {
    id: 'correlate',
    step: '02',
    metric: '1 incident',
    title: 'Root cause isolated',
    subtitle: 'Topology & SOP correlation',
    detail:
      'Healix collapses 48 noisy signals into one correlated incident, traces the upstream bottleneck to the primary RDS connection pool, and links the matching runbook.',
    evidence: '97.9% alert noise reduced · Matched SOP v2.4',
    duration: '00:18',
    tone: 'amber',
    Icon: GitMerge,
  },
  {
    id: 'dryrun',
    step: '03',
    metric: '15% cap',
    title: 'Blast-radius dry-run',
    subtitle: 'Guarded pre-flight check',
    detail:
      'Before touching production, Healix simulates the playbook against dependent services, verifies rollback checkpoints, and routes high-risk changes to Approver sign-off.',
    evidence: 'Canary limit verified · Rollback plan ready',
    duration: '00:46',
    tone: 'sky',
    Icon: ShieldCheck,
  },
  {
    id: 'verify',
    step: '04',
    metric: 'Verified',
    title: 'Recovered & audited',
    subtitle: 'Health probes & compliance trail',
    detail:
      'PgBouncer pools drain and recycle cleanly, error rates return to baseline, and the full sequence—actor, approval, diff, and outcome—is sealed in Audit & Compliance.',
    evidence: 'SOC 2 & ISO 27001 evidence row recorded',
    duration: '02:14',
    tone: 'emerald',
    Icon: CheckCircle2,
  },
];

const TONE_MAP = {
  rose: {
    border: 'border-rose-500/35',
    metric: 'text-rose-300',
    iconBg: 'bg-rose-500/12 border-rose-500/25 text-rose-400',
  },
  amber: {
    border: 'border-amber-400/40',
    metric: 'text-amber-300',
    iconBg: 'bg-amber-500/12 border-amber-400/30 text-amber-400',
  },
  sky: {
    border: 'border-sky-400/40',
    metric: 'text-sky-300',
    iconBg: 'bg-sky-500/12 border-sky-400/30 text-sky-400',
  },
  emerald: {
    border: 'border-emerald-400/40',
    metric: 'text-emerald-300',
    iconBg: 'bg-emerald-500/12 border-emerald-400/30 text-emerald-400',
  },
};

export const IncidentTimelineStrip: React.FC<{ onOpenDemo: () => void }> = ({
  onOpenDemo,
}) => {
  const [activeId, setActiveId] = useState<string>('correlate');
  const active = STAGES.find((s) => s.id === activeId) || STAGES[1];
  const activeTone = TONE_MAP[active.tone];

  return (
    <section
      id="incident-flow-section"
      className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-20 scroll-mt-24"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-sky-400">
            End-to-end recovery example
          </p>
          <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-white">
            From 48 noisy alerts to one verified fix
          </h2>
        </div>
        <button
          type="button"
          onClick={onOpenDemo}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer self-start md:self-auto"
        >
          <span>Inspect in console preview</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 4 Interactive Timeline Steps */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {STAGES.map((stage) => {
          const isSelected = stage.id === active.id;
          const tone = TONE_MAP[stage.tone];
          const Icon = stage.Icon;
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => setActiveId(stage.id)}
              className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-4 ${
                isSelected
                  ? `bg-[#0B0E17] ${tone.border} shadow-[0_12px_36px_-18px_rgba(37,99,235,0.45)]`
                  : 'bg-[#07080D] border-white/[0.08] hover:border-white/[0.18]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-zinc-500 tabular-nums">
                  {stage.step} · T+{stage.duration}
                </span>
                <span
                  className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${tone.iconBg}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </span>
              </div>
              <div>
                <p
                  className={`text-xl font-semibold font-mono tabular-nums tracking-tight ${
                    isSelected ? tone.metric : 'text-white'
                  }`}
                >
                  {stage.metric}
                </p>
                <p className="text-sm font-medium text-white mt-0.5">{stage.title}</p>
                <p className="text-xs text-zinc-500 mt-0.5">{stage.subtitle}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Expanded Detail Panel */}
      <div className="rounded-xl bg-[#07080D] border border-white/[0.09] px-5 py-4 sm:px-6 sm:py-5">
        <AnimatePresence mode="wait">
          <motion.div
            key={active.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="space-y-1 max-w-2xl">
              <p className="text-sm font-medium text-white">
                {active.title}
                <span className="text-zinc-500 font-normal"> · {active.subtitle}</span>
              </p>
              <p className="text-sm text-zinc-400 leading-relaxed">{active.detail}</p>
            </div>
            <div className="flex items-center gap-2 text-xs font-mono text-zinc-300 lg:shrink-0 lg:pl-6 lg:border-l lg:border-white/[0.08]">
              <Terminal className={`w-3.5 h-3.5 shrink-0 ${activeTone.metric}`} />
              <span>{active.evidence}</span>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
};
