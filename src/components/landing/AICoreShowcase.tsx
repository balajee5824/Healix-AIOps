import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, GitPullRequest, ShieldAlert, Sparkles } from 'lucide-react';

interface AIRoutingScenario {
  id: string;
  label: string;
  complexity: string;
  serviceTier: string;
  rawEvents: number;
  compressedTokens: string;
  tokenSavings: string;
  selectedTier: 'SLM' | 'LLM';
  modelName: string;
  latency: string;
  confidence: string;
  sopMatch: string;
  copilotSummary: string;
  fixPrArtifact: string;
  routingReason: string;
}

const AI_SCENARIOS: AIRoutingScenario[] = [
  {
    id: 'pod_oom',
    label: 'Pod OOM Restart Loop',
    complexity: 'Simple Repetitive',
    serviceTier: 'Tier-2 Business-Core',
    rawEvents: 19,
    compressedTokens: '640 tokens',
    tokenSavings: '74% reduced',
    selectedTier: 'SLM',
    modelName: 'Llama-3.2-3B-Instruct',
    latency: '140ms',
    confidence: '94% confidence',
    sopMatch: 'SOP-EKS-11 · Heap Limit & Horizontal Pad',
    copilotSummary:
      'Matched 4 identical historical OOM restarts on cart-worker-v3. Recommended container memory bump from 512Mi to 768Mi under 15% canary cap.',
    fixPrArtifact: 'PR #4809 · k8s/cart-worker/deployment.yaml (+2 / -2)',
    routingReason: 'Confidence 94% exceeded Tier-2 SLM threshold (85%). Avoided heavyweight LLM escalation.',
  },
  {
    id: 'pgbouncer',
    label: 'PgBouncer Pool Exhaustion',
    complexity: 'Medium Diagnostic',
    serviceTier: 'Tier-1 Mission-Critical',
    rawEvents: 48,
    compressedTokens: '1,120 tokens',
    tokenSavings: '76% reduced',
    selectedTier: 'SLM',
    modelName: 'Mistral-7B-AIOps-v2',
    latency: '215ms',
    confidence: '91% confidence',
    sopMatch: 'SOP-RDS-04 · Aurora Pool Drain & Recycle',
    copilotSummary:
      'Compressed 48 CloudWatch & Prometheus connection alarms into one upstream lock wait chain on payment-db-primary. Staged PgBouncer pool recycle for Approver review.',
    fixPrArtifact: 'PR #4812 · terraform/pgbouncer/pool.tf (max_client_conn = 450)',
    routingReason: 'Routed to fine-tuned SLM after Context Compression trimmed 4,680 duplicate log lines.',
  },
  {
    id: 'cross_region',
    label: 'Novel Multi-Region Latency',
    complexity: 'Critical Novel',
    serviceTier: 'Tier-1 Mission-Critical',
    rawEvents: 112,
    compressedTokens: '2,840 tokens',
    tokenSavings: '69% reduced',
    selectedTier: 'LLM',
    modelName: 'Gemini Flagship Escalation',
    latency: '1,420ms',
    confidence: '97% causal clarity',
    sopMatch: 'SOP-NET-09 · BGP Transit Failover + Edge Drain',
    copilotSummary:
      'SLM flagged novel asymmetric packet loss across us-east-1 and eu-west-1 transit gateways. Escalated automatically to deep causal reasoning and drafted traffic shift PR.',
    fixPrArtifact: 'PR #4819 · network/transit-weights/shift-eu.yaml',
    routingReason: 'Automatic escalation triggered: novel multi-region correlation below SLM certainty floor.',
  },
];

interface AICoreShowcaseProps {
  onOpenLogin: () => void;
  onOpenRegister: () => void;
}

export const AICoreShowcase: React.FC<AICoreShowcaseProps> = ({
  onOpenLogin,
  onOpenRegister,
}) => {
  const [scenarioId, setScenarioId] = useState<string>('pgbouncer');
  const [killSwitchEngaged, setKillSwitchEngaged] = useState<boolean>(false);

  const active = AI_SCENARIOS.find((s) => s.id === scenarioId) || AI_SCENARIOS[1];

  return (
    <section
      id="features-section"
      className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24 scroll-mt-24"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-10">
        <div className="space-y-2.5 max-w-2xl">
          <p className="text-xs font-mono tracking-[0.04em] text-amber-300">
            04 · AI at the Core
          </p>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            Grounded AI that routes by complexity, not hype
          </h2>
        </div>
        <p className="text-sm text-zinc-400 max-w-md leading-relaxed">
          Every inference pass is compressed, matched against your SOP library and incident history, routed to the lowest-cost tier that clears confidence thresholds, and guarded by kill-switches.
        </p>
      </div>

      {/* Scenario Selector + Interactive Kill-Switch Control */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div
          role="tablist"
          aria-label="Select AI routing scenario"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#0B0D14] border border-white/[0.1]"
        >
          {AI_SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              role="tab"
              aria-selected={sc.id === active.id}
              onClick={() => setScenarioId(sc.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                sc.id === active.id ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {sc.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setKillSwitchEngaged((v) => !v)}
          className={`px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
            killSwitchEngaged
              ? 'bg-rose-500/15 border-rose-400/50 text-rose-200'
              : 'bg-[#07080D] border-white/[0.12] text-zinc-300 hover:border-white/[0.25]'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
          <span>{killSwitchEngaged ? 'Kill-Switch Engaged · Restore Traffic' : 'Test AI Kill-Switch Circuit'}</span>
        </button>
      </div>

      {/* Interactive 4-Stage AI Execution Pipeline */}
      <div className="rounded-2xl bg-[#07080D] border border-white/[0.11] p-6 sm:p-8 space-y-6">
        {killSwitchEngaged && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-rose-200">
                AI Governance Circuit Breaker Active
              </p>
              <p className="text-xs text-rose-200/80">
                Autonomous inference halted across {active.modelName}. Playbooks fall back safely to human-reviewed SOP checklists and recorded to Audit &amp; Compliance.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setKillSwitchEngaged(false)}
              className="px-3 py-1.5 rounded-lg bg-white text-black text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              Restore Model
            </button>
          </div>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={active.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            {/* 4 Connected Stages */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-[#0B0D14] border border-white/[0.08] space-y-2">
                <p className="text-xs font-mono text-zinc-500">01 · Context Compression</p>
                <p className="text-lg font-semibold font-mono text-white tabular-nums">
                  {active.rawEvents} events → {active.compressedTokens}
                </p>
                <p className="text-xs text-emerald-300 font-medium">{active.tokenSavings}</p>
              </div>

              <div className="p-4 rounded-xl bg-[#0B0D14] border border-white/[0.08] space-y-2">
                <p className="text-xs font-mono text-zinc-500">02 · Model Router</p>
                <p className="text-base font-semibold text-white">{active.modelName}</p>
                <p className="text-xs font-mono text-sky-300 tabular-nums">
                  {active.selectedTier} · {active.latency}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#0B0D14] border border-white/[0.08] space-y-2">
                <p className="text-xs font-mono text-zinc-500">03 · SOP &amp; Memory Grounding</p>
                <p className="text-sm font-semibold text-white">{active.sopMatch}</p>
                <p className="text-xs text-amber-300 font-mono tabular-nums">{active.confidence}</p>
              </div>

              <div className="p-4 rounded-xl bg-[#0B0D14] border border-white/[0.08] space-y-2">
                <p className="text-xs font-mono text-zinc-500">04 · Closed-Loop Fix PR</p>
                <p className="text-sm font-semibold text-white">{active.fixPrArtifact}</p>
                <p className="text-xs text-zinc-400">Staged for Pre-Deploy Immune Gate</p>
              </div>
            </div>

            {/* Bottom Split: Routing Rationale + Copilot Synthesis */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-white/[0.08]">
              <div className="lg:col-span-5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>Routing Policy · {active.serviceTier}</span>
                </div>
                <p className="text-sm text-zinc-200 leading-relaxed">{active.routingReason}</p>
              </div>

              <div className="lg:col-span-7 space-y-2 lg:border-l lg:border-white/[0.08] lg:pl-6">
                <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
                  <GitPullRequest className="w-3.5 h-3.5 text-sky-400" />
                  <span>Healix Copilot Diagnostic Output</span>
                </div>
                <p className="text-sm text-zinc-300 leading-relaxed">{active.copilotSummary}</p>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Actions */}
        <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
          <span className="text-xs text-zinc-500">
            Configure SLM thresholds, Decision Engine autonomy policies, isolated What-If simulations, and kill-switches inside the console.
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Open AI Router Test Bench</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenRegister}
              className="px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Get Started
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
