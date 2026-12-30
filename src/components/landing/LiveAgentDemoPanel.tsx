import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  Copy,
  FileText,
  Pause,
  Play,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  AgentCitation,
  AgentRunState,
  DEMO_AGENTS,
  DemoAgent,
} from './demoDashboardData';
import { copyToClipboard } from '../../lib/clipboard';

interface LiveAgentDemoPanelProps {
  selectedAgentId: string;
  onSelectAgent: (agentId: string) => void;
  agentStatuses: Record<string, AgentRunState>;
  onUpdateAgentStatus: (agentId: string, status: AgentRunState) => void;
  onLogActivity: (agent: DemoAgent, promptText: string) => void;
  autoPlaySignal: number;
  reducedMotion: boolean;
}

export const LiveAgentDemoPanel: React.FC<LiveAgentDemoPanelProps> = ({
  selectedAgentId,
  onSelectAgent,
  agentStatuses,
  onUpdateAgentStatus,
  onLogActivity,
  autoPlaySignal,
  reducedMotion,
}) => {
  const activeAgent =
    DEMO_AGENTS.find((a) => a.id === selectedAgentId) ?? DEMO_AGENTS[0];

  const [promptText, setPromptText] = useState(activeAgent.samplePrompts[0]);
  const [runNonce, setRunNonce] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState<number>(
    reducedMotion ? activeAgent.steps.length : 0
  );
  const [selectedCitation, setSelectedCitation] = useState<AgentCitation | null>(
    activeAgent.citations[0] ?? null
  );
  const [copied, setCopied] = useState(false);
  const lastSignalRef = useRef(0);
  const loggedRunRef = useRef<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  // Sync prompt & citation when switching agents
  useEffect(() => {
    setPromptText(activeAgent.samplePrompts[0]);
    setSelectedCitation(activeAgent.citations[0] ?? null);
    setCopied(false);
    setIsPaused(false);
    if (reducedMotion) {
      setActiveStepIdx(activeAgent.steps.length);
      onUpdateAgentStatus(activeAgent.id, 'completed');
    } else {
      setActiveStepIdx(0);
      setRunNonce((n) => n + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAgent.id, reducedMotion]);

  // Respond to external "Watch AI Agent in Action" trigger
  useEffect(() => {
    if (autoPlaySignal > 0 && autoPlaySignal !== lastSignalRef.current) {
      lastSignalRef.current = autoPlaySignal;
      setIsPaused(false);
      setActiveStepIdx(reducedMotion ? activeAgent.steps.length : 0);
      setRunNonce((n) => n + 1);
    }
  }, [autoPlaySignal, activeAgent.steps.length, reducedMotion]);

  // Controlled step-by-step lifecycle timer
  useEffect(() => {
    if (reducedMotion) {
      setActiveStepIdx(activeAgent.steps.length);
      onUpdateAgentStatus(activeAgent.id, 'completed');
      return;
    }

    if (isPaused) return;
    if (activeStepIdx >= activeAgent.steps.length) {
      onUpdateAgentStatus(activeAgent.id, 'completed');
      const runKey = `${activeAgent.id}-${runNonce}`;
      if (loggedRunRef.current !== runKey) {
        loggedRunRef.current = runKey;
        onLogActivity(activeAgent, promptText);
      }
      return;
    }

    onUpdateAgentStatus(activeAgent.id, 'running');
    const stepDuration = activeAgent.steps[activeStepIdx]?.durationMs ?? 520;
    const timer = window.setTimeout(() => {
      if (document.visibilityState === 'hidden') return;
      setActiveStepIdx((prev) => Math.min(prev + 1, activeAgent.steps.length));
    }, Math.max(480, stepDuration + 180));

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStepIdx, isPaused, runNonce, activeAgent.id, reducedMotion]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const isCompleted = activeStepIdx >= activeAgent.steps.length;
  const currentStep = isCompleted
    ? activeAgent.steps[activeAgent.steps.length - 1]
    : activeAgent.steps[activeStepIdx];
  const progressPct = Math.round(
    (Math.min(activeStepIdx, activeAgent.steps.length) / activeAgent.steps.length) * 100
  );

  const handleRunDemo = (overridePrompt?: string) => {
    const nextPrompt = (overridePrompt ?? promptText).trim() || activeAgent.samplePrompts[0];
    setPromptText(nextPrompt);
    setIsPaused(false);
    setActiveStepIdx(reducedMotion ? activeAgent.steps.length : 0);
    setRunNonce((n) => n + 1);
  };

  const handleCopyOutput = () => {
    void copyToClipboard(
      `${activeAgent.name} — ${activeAgent.outputTitle}\n${activeAgent.outputSummary}`
    );
    setCopied(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-3">
      {/* 4 Selectable Platform AI Agents */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {DEMO_AGENTS.map((agent) => {
          const isSelected = agent.id === activeAgent.id;
          const status = agentStatuses[agent.id] ?? 'idle';
          const badgeClass =
            status === 'running'
              ? 'bg-amber-500/12 border-amber-400/35 text-amber-300'
              : status === 'completed'
              ? 'bg-emerald-500/12 border-emerald-400/30 text-emerald-300'
              : 'bg-white/[0.04] border-white/[0.1] text-zinc-400';
          const statusText =
            status === 'running' ? 'Running' : status === 'completed' ? 'Completed' : 'Idle';

          return (
            <button
              key={agent.id}
              type="button"
              onClick={() => onSelectAgent(agent.id)}
              className={`text-left rounded-xl p-2.5 border transition-colors cursor-pointer min-w-0 ${
                isSelected
                  ? 'bg-[#0F1524] border-[#38BDF8]/50'
                  : 'bg-[#11131C]/90 border-white/[0.08] hover:border-white/[0.18]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[10px] font-mono text-zinc-500 truncate">
                  {agent.moduleLabel}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded border text-[9px] font-mono shrink-0 ${badgeClass}`}
                >
                  {statusText}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-white truncate">{agent.shortName}</p>
              <p className="text-[10px] text-zinc-400 truncate mt-0.5">
                {agent.connectedSources.length} sources · {agent.durationLabel}
              </p>
            </button>
          );
        })}
      </div>

      {/* Interactive Prompt Bar & Playback Controls */}
      <div className="rounded-xl bg-[#11131C]/95 border border-white/[0.08] p-3 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <form
            className="flex-1 flex items-center gap-2 h-9 px-3 rounded-lg bg-[#07080D] border border-white/[0.1] focus-within:border-[#38BDF8]/55 transition-colors"
            onSubmit={(e) => {
              e.preventDefault();
              handleRunDemo();
            }}
          >
            <Search className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            <input
              type="text"
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              aria-label="Submit a task to the demo AI agent"
              className="bg-transparent border-0 outline-none text-xs text-white placeholder:text-zinc-500 w-full"
              placeholder="Ask the agent to analyze SOPs or verify a workflow..."
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-2.5 h-6 rounded-md bg-[#006CFF] hover:bg-[#2563EB] text-white text-[10px] font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Send className="w-2.5 h-2.5" />
              <span>Run</span>
            </button>
          </form>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (isCompleted) {
                  handleRunDemo();
                } else {
                  setIsPaused((p) => !p);
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-[11px] font-medium text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isCompleted ? (
                <>
                  <RotateCcw className="w-3 h-3 text-sky-400" />
                  <span>Replay</span>
                </>
              ) : isPaused ? (
                <>
                  <Play className="w-3 h-3 text-sky-400" />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <Pause className="w-3 h-3 text-amber-300" />
                  <span>Pause</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-mono text-zinc-500 mr-1">Try:</span>
          {activeAgent.samplePrompts.map((sample) => {
            const active = sample === promptText;
            return (
              <button
                key={sample}
                type="button"
                onClick={() => handleRunDemo(sample)}
                className={`px-2 py-1 rounded-md text-[10px] border transition-colors cursor-pointer text-left ${
                  active
                    ? 'bg-[#006CFF]/15 border-[#38BDF8]/40 text-sky-200'
                    : 'bg-white/[0.02] border-white/[0.08] text-zinc-400 hover:text-zinc-200 hover:border-white/[0.16]'
                }`}
              >
                {sample}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: 8-Stage Execution Timeline + Generated Output & Citations */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Left: 8-Stage Agent Lifecycle Timeline */}
        <div className="xl:col-span-6 rounded-xl bg-[#11131C]/95 border border-white/[0.08] p-3.5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <h3 className="text-xs font-semibold text-white truncate">{activeAgent.name}</h3>
              </div>
              <p className="text-[10px] text-zinc-400 mt-0.5 leading-snug">
                {activeAgent.purpose}
              </p>
            </div>
            <span className="text-[10px] font-mono text-sky-300 tabular-nums shrink-0">
              {progressPct}%
            </span>
          </div>

          {/* Slim linear progress bar */}
          <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] via-[#38BDF8] to-[#006CFF] transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Connected Data Sources Indicator */}
          <div className="flex flex-wrap items-center gap-1.5">
            {activeAgent.connectedSources.map((src) => {
              const isQueried =
                currentStep?.sourceRef === src && !isCompleted && !isPaused;
              const wasQueried = activeAgent.steps
                .slice(0, activeStepIdx)
                .some((s) => s.sourceRef === src);

              return (
                <span
                  key={src}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[9px] font-mono transition-colors ${
                    isQueried
                      ? 'bg-amber-500/15 border-amber-400/45 text-amber-200'
                      : wasQueried
                      ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-300'
                      : 'bg-white/[0.03] border-white/[0.08] text-zinc-500'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isQueried
                        ? 'bg-amber-400'
                        : wasQueried
                        ? 'bg-emerald-400'
                        : 'bg-zinc-600'
                    }`}
                  />
                  {src}
                </span>
              );
            })}
          </div>

          {/* 8 Lifecycle Stages */}
          <div className="space-y-1.5 max-h-[252px] overflow-y-auto pr-1">
            {activeAgent.steps.map((step, idx) => {
              const done = idx < activeStepIdx;
              const current = idx === activeStepIdx && !isCompleted;

              return (
                <div
                  key={step.id}
                  className={`flex items-start gap-2.5 rounded-lg px-2.5 py-1.5 border transition-colors ${
                    current
                      ? 'bg-[#0F172A] border-[#38BDF8]/40'
                      : done
                      ? 'bg-white/[0.02] border-white/[0.06]'
                      : 'bg-transparent border-transparent opacity-55'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded-full flex items-center justify-center shrink-0 border text-[9px] font-mono ${
                      done
                        ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                        : current
                        ? 'bg-amber-500/20 border-amber-400/65 text-amber-300'
                        : 'bg-white/[0.03] border-white/[0.15] text-zinc-500'
                    }`}
                  >
                    {done ? <Check className="w-2.5 h-2.5" /> : idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-white truncate">
                        {step.title}
                      </span>
                      <span className="text-[9px] font-mono text-zinc-500 tabular-nums shrink-0">
                        {done ? `${(step.durationMs / 1000).toFixed(2)}s` : current ? 'active' : step.phase.slice(0, 2)}
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-400 leading-snug mt-0.5">
                      {step.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Generated Answer & Supporting Document Citations */}
        <div className="xl:col-span-6 rounded-xl bg-[#11131C]/95 border border-white/[0.08] p-3.5 flex flex-col justify-between gap-3 min-h-[348px]">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{isCompleted ? 'Generated Output' : 'Live Activity Output'}</span>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.1] text-[9px] font-mono text-zinc-300">
                {isCompleted ? activeAgent.impactBadge : `Step ${Math.min(activeStepIdx + 1, 8)}/8`}
              </span>
            </div>

            <AnimatePresence mode="wait">
              {isCompleted ? (
                <motion.div
                  key={`done-${activeAgent.id}-${runNonce}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-2.5"
                >
                  <div className="rounded-lg bg-[#07080D] border border-white/[0.08] p-3 space-y-2">
                    <p className="text-xs font-semibold text-white">{activeAgent.outputTitle}</p>
                    <p className="text-[11px] text-zinc-300 leading-relaxed">
                      {activeAgent.outputSummary}
                    </p>
                    <ul className="space-y-1 pt-1 border-t border-white/[0.06]">
                      {activeAgent.outputHighlights.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-2 text-[10px] text-zinc-300 leading-snug"
                        >
                          <Check className="w-3 h-3 text-sky-400 shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Supporting Document References */}
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-mono uppercase tracking-[0.1em] text-zinc-500">
                      Supporting References ({activeAgent.citations.length})
                    </p>
                    <div className="grid grid-cols-1 gap-1.5">
                      {activeAgent.citations.map((cit) => {
                        const open = selectedCitation?.id === cit.id;
                        return (
                          <button
                            key={cit.id}
                            type="button"
                            onClick={() => setSelectedCitation(open ? null : cit)}
                            className={`text-left rounded-lg border px-2.5 py-2 transition-colors cursor-pointer ${
                              open
                                ? 'bg-[#0D1322] border-[#38BDF8]/40'
                                : 'bg-white/[0.02] border-white/[0.07] hover:border-white/[0.15]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-[11px] font-medium text-white truncate">
                                <FileText className="w-3 h-3 text-sky-400 shrink-0" />
                                <span className="truncate">{cit.title}</span>
                              </span>
                              <span className="text-[9px] font-mono text-emerald-300 shrink-0">
                                {cit.relevance}
                              </span>
                            </div>
                            <p className="text-[9px] font-mono text-zinc-500 mt-0.5">
                              {cit.docType} · {cit.section}
                            </p>
                            {open && (
                              <p className="text-[10px] text-zinc-300 leading-relaxed mt-1.5 pt-1.5 border-t border-white/[0.07]">
                                “{cit.excerpt}”
                              </p>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key={`running-${activeAgent.id}-${activeStepIdx}`}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-lg bg-[#07080D] border border-white/[0.08] p-4 space-y-2.5 min-h-[168px] flex flex-col justify-center"
                >
                  <p className="text-[10px] font-mono uppercase tracking-[0.1em] text-amber-300">
                    {currentStep?.phase}
                  </p>
                  <p className="text-sm font-semibold text-white">{currentStep?.title}</p>
                  <p className="text-xs text-zinc-300 leading-relaxed">{currentStep?.detail}</p>
                  <p className="text-[10px] font-mono text-zinc-500 pt-1">
                    {isPaused
                      ? 'Simulation paused — click Resume to continue walkthrough.'
                      : 'Advancing automatically through connected knowledge sources...'}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.07]">
            <span className="text-[10px] font-mono text-zinc-500">
              Preview simulation · {activeAgent.completedTasksSeed} sample runs
            </span>
            <button
              type="button"
              onClick={handleCopyOutput}
              className="inline-flex items-center gap-1.5 h-7 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-[10px] font-medium text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3 h-3" />
              <span>{copied ? 'Copied' : 'Copy output'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
