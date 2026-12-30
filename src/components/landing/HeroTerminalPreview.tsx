import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Pause, Play, RotateCcw, Terminal as TerminalIcon } from 'lucide-react';

type ScenarioId = 'rds' | 'eks' | 'api';
type LogLevel = 'METRIC' | 'ALERT' | 'CORRELATE' | 'AI-RCA' | 'DRY-RUN' | 'APPROVE' | 'EXEC' | 'VERIFY' | 'CMD';

interface TerminalLogLine {
  time: string;
  level: LogLevel;
  text: string;
}

interface ScenarioConfig {
  id: ScenarioId;
  label: string;
  incidentId: string;
  target: string;
  lines: TerminalLogLine[];
}

const SCENARIOS: ScenarioConfig[] = [
  {
    id: 'rds',
    label: 'RDS Pool Saturation',
    incidentId: 'INC-1042',
    target: 'payments-prod-rds (us-east-1)',
    lines: [
      { time: '10:24:01', level: 'METRIC', text: 'rds.connections=98/100 (98%) · p99_query=1,420ms · queue_depth=64' },
      { time: '10:24:03', level: 'ALERT', text: '48 duplicate alarms ingested from CloudWatch, Prometheus & Datadog' },
      { time: '10:24:05', level: 'CORRELATE', text: 'Collapsed 48 signals → 1 root incident [INC-1042] (97.9% noise drop)' },
      { time: '10:24:08', level: 'AI-RCA', text: 'Matched SOP v2.4: idle-in-transaction leak on pgbouncer-pool-02' },
      { time: '10:24:11', level: 'DRY-RUN', text: 'Simulating recycle playbook · blast_radius=12% (within 15% cap)' },
      { time: '10:24:14', level: 'APPROVE', text: 'Low-risk guardrail passed · rollback snapshot #snap-9f41 pinned' },
      { time: '10:24:17', level: 'EXEC', text: 'pgbouncer RELOAD && drain idle sessions (>180s) on pool-02' },
      { time: '10:24:20', level: 'VERIFY', text: 'Restored · connections=34/100 · p99_query=42ms · audit row sealed' },
    ],
  },
  {
    id: 'eks',
    label: 'EKS OOM CrashLoop',
    incidentId: 'INC-1049',
    target: 'eks-orders-prod (us-west-2)',
    lines: [
      { time: '10:26:12', level: 'METRIC', text: 'pod/checkout-api-7f8d memory=1,984Mi/2,048Mi · restarts=6/10m' },
      { time: '10:26:14', level: 'ALERT', text: 'OOMKilled detected on 3 replicas · ADOT span error_rate=11.4%' },
      { time: '10:26:16', level: 'CORRELATE', text: 'Grouped HPA lag + pod evictions → [INC-1049] (deploy v4.18.2)' },
      { time: '10:26:19', level: 'AI-RCA', text: 'Heap spike linked to unbounded cache batching in checkout-worker' },
      { time: '10:26:22', level: 'DRY-RUN', text: 'Testing rollback to v4.18.1 · zero DB schema drift confirmed' },
      { time: '10:26:25', level: 'APPROVE', text: 'Approver gate cleared · canary rollout 1/6 pods authorized' },
      { time: '10:26:28', level: 'EXEC', text: 'kubectl rollout undo deployment/checkout-api --to-revision=41' },
      { time: '10:26:32', level: 'VERIFY', text: 'All 6/6 pods Ready · memory=612Mi · error_rate=0.04% · logged' },
    ],
  },
  {
    id: 'api',
    label: 'API 5xx Latency Spike',
    incidentId: 'INC-1053',
    target: 'edge-gateway-alb (eu-central-1)',
    lines: [
      { time: '10:29:04', level: 'METRIC', text: 'alb.http_5xx=8.7% · target_resp_time=2,840ms · upstream=auth-svc' },
      { time: '10:29:06', level: 'ALERT', text: 'Datadog synthetic probe failed across Frankfurt & Dublin regions' },
      { time: '10:29:08', level: 'CORRELATE', text: 'Isolated upstream retry storm on auth-svc token verifier [INC-1053]' },
      { time: '10:29:11', level: 'AI-RCA', text: 'TLS session cache invalidated after cert rotation job 09:58 UTC' },
      { time: '10:29:14', level: 'DRY-RUN', text: 'Pre-flight check: warm pool + shift 10% weight to standby ASG' },
      { time: '10:29:17', level: 'APPROVE', text: 'Dual-signoff verified · policy SOC2-CC7.2 satisfied' },
      { time: '10:29:20', level: 'EXEC', text: 'Rebalancing ALB target weights & flushing stale verifier cache' },
      { time: '10:29:24', level: 'VERIFY', text: 'Synthetics green · http_5xx=0.02% · target_resp_time=68ms' },
    ],
  },
];

const LEVEL_STYLES: Record<LogLevel, string> = {
  METRIC: 'text-zinc-400',
  ALERT: 'text-rose-400',
  CORRELATE: 'text-amber-300',
  'AI-RCA': 'text-sky-300',
  'DRY-RUN': 'text-blue-300',
  APPROVE: 'text-amber-200',
  EXEC: 'text-sky-400',
  VERIFY: 'text-emerald-400',
  CMD: 'text-white',
};

function currentTimeStamp(): string {
  const d = new Date();
  return [d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

export interface AgentStreamActivityEvent {
  incidentId: string;
  target: string;
  title: string;
  detail: string;
  tone: 'sky' | 'emerald' | 'amber';
  payload: string;
}

export interface HeroTerminalPreviewProps {
  variant?: 'standalone' | 'embedded';
  onActivityEvent?: (event: AgentStreamActivityEvent) => void;
  onScenarioChange?: (info: { incidentId: string; label: string; target: string }) => void;
  className?: string;
}

export const HeroTerminalPreview: React.FC<HeroTerminalPreviewProps> = ({
  variant = 'standalone',
  onActivityEvent,
  onScenarioChange,
  className = '',
}) => {
  const isEmbedded = variant === 'embedded';
  const [scenarioId, setScenarioId] = useState<ScenarioId>('rds');
  const [isPaused, setIsPaused] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [visibleLines, setVisibleLines] = useState<number>(0);
  const [typedChars, setTypedChars] = useState<number>(0);
  const [customLines, setCustomLines] = useState<TerminalLogLine[]>([]);
  const [commandInput, setCommandInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [telemetry, setTelemetry] = useState({ rate: 1420, latencyMs: 38 });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const completedKeyRef = useRef<string | null>(null);
  const runCounterRef = useRef(0);

  const scenario = useMemo(
    () => SCENARIOS.find((s) => s.id === scenarioId) || SCENARIOS[0],
    [scenarioId]
  );

  // Respect prefers-reduced-motion
  useEffect(() => {
    const mq =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    if (!mq) return;
    const apply = () => {
      setReducedMotion(mq.matches);
      if (mq.matches) {
        setVisibleLines(scenario.lines.length);
        setTypedChars(0);
      }
    };
    apply();
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, [scenario.lines.length]);

  // Pause typing animation when scrolled out of view
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setIsInView(entries[0].isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Gentle live AIOps telemetry readout ticking (preview stream)
  useEffect(() => {
    if (reducedMotion || isPaused || !isInView) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      setTelemetry((prev) => {
        const nextRate = Math.max(
          1180,
          Math.min(1890, Math.round(prev.rate + (Math.random() - 0.48) * 90))
        );
        const nextLatency = Math.max(
          24,
          Math.min(64, Math.round(prev.latencyMs + (Math.random() - 0.5) * 6))
        );
        return { rate: nextRate, latencyMs: nextLatency };
      });
    }, 1800);
    return () => window.clearInterval(id);
  }, [reducedMotion, isPaused, isInView]);

  // Reset stream when switching scenarios
  const handleSelectScenario = (next: ScenarioId) => {
    const cfg = SCENARIOS.find((s) => s.id === next) || SCENARIOS[0];
    setScenarioId(next);
    setCustomLines([]);
    setIsPaused(false);
    runCounterRef.current += 1;
    completedKeyRef.current = null;
    onScenarioChange?.({
      incidentId: cfg.incidentId,
      label: cfg.label,
      target: cfg.target,
    });
    if (reducedMotion) {
      setVisibleLines(cfg.lines.length);
      setTypedChars(0);
    } else {
      setVisibleLines(0);
      setTypedChars(0);
    }
  };

  const handleReplay = () => {
    setCustomLines([]);
    setIsPaused(false);
    runCounterRef.current += 1;
    completedKeyRef.current = null;
    setVisibleLines(0);
    setTypedChars(0);
  };

  // Smooth natural-cadence typing loop
  useEffect(() => {
    if (reducedMotion || isPaused || !isInView) return;
    if (visibleLines >= scenario.lines.length) {
      const key = `${scenario.id}-${runCounterRef.current}`;
      if (completedKeyRef.current !== key) {
        completedKeyRef.current = key;
        const verifyLine = scenario.lines[scenario.lines.length - 1];
        onActivityEvent?.({
          incidentId: scenario.incidentId,
          target: scenario.target,
          title: `${scenario.incidentId} stream verified`,
          detail: scenario.label,
          tone: 'emerald',
          payload: verifyLine.text,
        });
      }
      return;
    }

    const currentLine = scenario.lines[visibleLines];
    if (typedChars < currentLine.text.length) {
      const nextChar = currentLine.text[typedChars] ?? '';
      const delay = nextChar === ' ' ? 14 : nextChar === '·' ? 70 : 18;
      const timer = window.setTimeout(() => {
        if (document.visibilityState === 'hidden') return;
        setTypedChars((c) => Math.min(c + 1, currentLine.text.length));
      }, delay);
      return () => window.clearTimeout(timer);
    }

    const nextTimer = window.setTimeout(() => {
      if (document.visibilityState === 'hidden') return;
      setVisibleLines((n) => n + 1);
      setTypedChars(0);
    }, 340);
    return () => window.clearTimeout(nextTimer);
  }, [visibleLines, typedChars, scenario, isPaused, isInView, reducedMotion, onActivityEvent]);

  // Keep latest line scrolled into view strictly inside the terminal body
  useEffect(() => {
    const el = scrollBodyRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [visibleLines, typedChars, customLines.length]);

  const completedLines = scenario.lines.slice(0, visibleLines);
  const activeLine =
    !reducedMotion && visibleLines < scenario.lines.length
      ? scenario.lines[visibleLines]
      : null;

  const handleCopyLog = async () => {
    const lines = [
      `# Healix AIOps Live Stream — ${scenario.incidentId} (${scenario.target})`,
      ...completedLines.map((l) => `[${l.time}] ${l.level.padEnd(9)} ${l.text}`),
      ...customLines.map((l) => `[${l.time}] ${l.level.padEnd(9)} ${l.text}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable in restricted iframe
    }
  };

  const executeCommand = (rawInput: string) => {
    const raw = rawInput.trim();
    if (!raw) return;
    setCommandInput('');
    const ts = currentTimeStamp();
    const cmd = raw.toLowerCase();

    if (cmd === 'clear') {
      setCustomLines([]);
      return;
    }

    let reply: TerminalLogLine;
    let eventTone: 'sky' | 'emerald' | 'amber' | null = null;

    if (cmd === 'help') {
      reply = {
        time: ts,
        level: 'CMD',
        text: 'Commands: status · correlate · dry-run · approve · rollback · clear',
      };
    } else if (cmd === 'status') {
      reply = {
        time: ts,
        level: 'VERIFY',
        text: `${scenario.incidentId} · ${scenario.target} · stream=${visibleLines}/${scenario.lines.length} steps · ${telemetry.latencyMs}ms`,
      };
    } else if (cmd === 'correlate') {
      reply = {
        time: ts,
        level: 'CORRELATE',
        text: `Grouped alerts across telemetry connectors → active root cause locked on ${scenario.target}`,
      };
      eventTone = 'amber';
    } else if (cmd === 'dry-run') {
      reply = {
        time: ts,
        level: 'DRY-RUN',
        text: 'Pre-flight simulation complete: blast radius <= 15%, rollback snapshot verified',
      };
      eventTone = 'sky';
    } else if (cmd === 'approve') {
      reply = {
        time: ts,
        level: 'APPROVE',
        text: 'Approval gate signed in preview mode (dual sign-off enforced inside console RBAC)',
      };
      eventTone = 'emerald';
    } else if (cmd === 'rollback') {
      reply = {
        time: ts,
        level: 'EXEC',
        text: 'Rollback checkpoint ready — zero destructive changes run in public preview',
      };
      eventTone = 'sky';
    } else {
      reply = {
        time: ts,
        level: 'METRIC',
        text: `Unknown command "${raw}". Type "help" for available preview commands.`,
      };
    }

    setCustomLines((prev) => [
      ...prev.slice(-8),
      { time: ts, level: 'CMD', text: `$ ${raw}` },
      reply,
    ]);

    if (eventTone) {
      onActivityEvent?.({
        incidentId: scenario.incidentId,
        target: scenario.target,
        title: `Agent stream: ${cmd}`,
        detail: `${scenario.incidentId} · ${scenario.target}`,
        tone: eventTone,
        payload: reply.text,
      });
    }
  };

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeCommand(commandInput);
  };

  const panelBody = (
    <div
      className={
        isEmbedded
          ? 'rounded-xl border border-white/[0.13] overflow-hidden flex flex-col h-full min-h-0 backdrop-blur-md'
          : 'rounded-2xl border border-white/[0.16] overflow-hidden relative backdrop-blur-md'
      }
      style={{
        background: isEmbedded
          ? 'linear-gradient(155deg, rgba(18, 22, 36, 0.72) 0%, rgba(7, 9, 16, 0.86) 55%, rgba(10, 22, 42, 0.76) 100%)'
          : 'linear-gradient(155deg, rgba(16, 18, 28, 0.84) 0%, rgba(7, 8, 13, 0.90) 60%, rgba(8, 18, 36, 0.86) 100%)',
        boxShadow: isEmbedded
          ? '0 1px 0 rgba(255, 255, 255, 0.16) inset, 0 12px 32px -20px rgba(0, 0, 0, 0.85)'
          : '0 24px 64px -20px rgba(0, 0, 0, 0.9), -12px 0 36px -18px rgba(245, 158, 11, 0.25), 12px 0 36px -18px rgba(37, 99, 235, 0.28), 0 1px 0 rgba(255, 255, 255, 0.22) inset',
      }}
    >
      {/* Delicate dual-spectrum glass edge highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none h-[1px] w-full shrink-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(245,158,11,0) 0%, rgba(245,158,11,0.7) 26%, rgba(255,255,255,0.52) 50%, rgba(56,189,248,0.78) 74%, rgba(56,189,248,0) 100%)',
        }}
      />

      {/* Header Bar */}
      <div
        className={`flex items-center justify-between gap-2 border-b border-white/[0.08] shrink-0 ${
          isEmbedded ? 'px-3.5 py-2 bg-white/[0.03]' : 'px-4 py-2.5 bg-black/35 flex-wrap'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {!isEmbedded && (
            <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/70" />
            </div>
          )}
          <div className="flex items-center gap-2 text-[11px] min-w-0">
            <TerminalIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span
              className={
                isEmbedded
                  ? 'text-white font-semibold whitespace-nowrap'
                  : 'text-white font-medium font-mono whitespace-nowrap'
              }
            >
              {isEmbedded ? 'Healix Agent Stream' : 'healix-agent-stream'}
            </span>
            {!isEmbedded && (
              <>
                <span className="text-zinc-600 hidden sm:inline">·</span>
                <span className="text-zinc-400 hidden sm:inline font-mono text-[10px] truncate">
                  {scenario.target}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Scenario switcher */}
          <div className="hidden md:flex items-center gap-1 mr-1">
            {SCENARIOS.map((s) => (
              <button
                key={s.id}
                type="button"
                title={`${s.incidentId} — ${s.label} (${s.target})`}
                onClick={() => handleSelectScenario(s.id)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                  s.id === scenarioId
                    ? 'bg-sky-500/18 text-sky-200 border border-sky-400/35'
                    : 'text-zinc-400 hover:text-white border border-transparent hover:bg-white/[0.06]'
                }`}
              >
                {s.incidentId}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            aria-label={isPaused ? 'Resume agent stream' : 'Pause agent stream'}
            title={isPaused ? 'Resume stream' : 'Pause stream'}
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleReplay}
            aria-label="Replay telemetry stream"
            title="Replay stream"
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleCopyLog()}
            aria-label="Copy stream log"
            title="Copy log"
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Real-time AIOps Telemetry Sub-Strip */}
      <div className="px-3.5 py-1.5 border-b border-white/[0.06] bg-black/30 flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-400 shrink-0">
        <span className="flex items-center gap-2 min-w-0 truncate">
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              isPaused
                ? 'bg-zinc-500'
                : reducedMotion
                ? 'bg-emerald-400'
                : 'bg-emerald-400 animate-pulse'
            }`}
          />
          <span className="truncate">
            {isEmbedded ? `${scenario.label} · ${scenario.target}` : scenario.label}
          </span>
        </span>
        <span className="shrink-0 tabular-nums text-zinc-400 whitespace-nowrap">
          <span className="hidden sm:inline text-zinc-300">{telemetry.rate.toLocaleString('en-US')}/s</span>
          <span className="hidden sm:inline text-zinc-600 mx-1.5">·</span>
          <span className="text-sky-300">{telemetry.latencyMs}ms</span>
          <span className="text-zinc-600 mx-1.5">·</span>
          <span className="text-zinc-500">
            {Math.min(visibleLines, scenario.lines.length)}/{scenario.lines.length}
          </span>
        </span>
      </div>

      {/* Mobile scenario tabs */}
      <div className="flex md:hidden items-center gap-1 px-3 py-1.5 border-b border-white/[0.06] overflow-x-auto no-scrollbar bg-black/25 shrink-0">
        {SCENARIOS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => handleSelectScenario(s.id)}
            className={`px-2 py-1 rounded-md text-[10px] font-mono whitespace-nowrap cursor-pointer shrink-0 ${
              s.id === scenarioId
                ? 'bg-sky-500/18 text-sky-200 border border-sky-400/35'
                : 'text-zinc-400 hover:text-white border border-transparent'
            }`}
          >
            {s.incidentId} · {s.label}
          </button>
        ))}
      </div>

      {/* Scrollable Monospace Output Body (strictly internal scroll so container never expands) */}
      <div
        ref={scrollBodyRef}
        className={`flex-1 min-h-0 overflow-y-auto font-mono leading-relaxed space-y-1.5 ${
          isEmbedded
            ? 'h-[168px] xl:h-auto px-3.5 py-2.5 text-[10.5px] sm:text-[11px] bg-black/35'
            : 'h-[208px] px-4 py-3 text-[11px] sm:text-xs bg-black/30'
        }`}
      >
        {completedLines.map((line, i) => (
          <div key={`${scenarioId}-${i}`} className="flex items-start gap-2 sm:gap-2.5">
            <span className="text-zinc-600 tabular-nums shrink-0">{line.time}</span>
            <span
              className={`w-[64px] sm:w-[70px] shrink-0 font-semibold tracking-tight ${LEVEL_STYLES[line.level]}`}
            >
              {line.level}
            </span>
            <span className="text-zinc-200 break-words min-w-0">{line.text}</span>
          </div>
        ))}

        {activeLine && (
          <div className="flex items-start gap-2 sm:gap-2.5">
            <span className="text-zinc-600 tabular-nums shrink-0">{activeLine.time}</span>
            <span
              className={`w-[64px] sm:w-[70px] shrink-0 font-semibold tracking-tight ${LEVEL_STYLES[activeLine.level]}`}
            >
              {activeLine.level}
            </span>
            <span className="text-zinc-100 break-words min-w-0">
              {activeLine.text.slice(0, typedChars)}
              <span
                aria-hidden="true"
                className={`inline-block w-[6px] h-[13px] bg-sky-400 ml-0.5 align-middle ${
                  reducedMotion ? '' : 'animate-[pulse_0.85s_steps(2,start)_infinite]'
                }`}
              />
            </span>
          </div>
        )}

        {customLines.map((line, i) => (
          <div key={`cmd-${i}`} className="flex items-start gap-2 sm:gap-2.5">
            <span className="text-zinc-600 tabular-nums shrink-0">{line.time}</span>
            <span
              className={`w-[64px] sm:w-[70px] shrink-0 font-semibold tracking-tight ${LEVEL_STYLES[line.level]}`}
            >
              {line.level}
            </span>
            <span className="text-zinc-100 break-words min-w-0">{line.text}</span>
          </div>
        ))}

        {!activeLine && (
          <div className="flex items-center gap-2 text-emerald-400/90 pt-0.5">
            <span className="text-zinc-600 tabular-nums shrink-0">ready</span>
            <span className="min-w-0 break-words">
              Preview complete — try a command below
            </span>
            <span
              aria-hidden="true"
              className={`inline-block w-[6px] h-[13px] bg-emerald-400 align-middle shrink-0 ${
                reducedMotion ? '' : 'animate-[pulse_0.95s_steps(2,start)_infinite]'
              }`}
            />
          </div>
        )}
      </div>

      {/* Interactive Command Prompt + Quick Actions */}
      <form
        onSubmit={handleCommandSubmit}
        className={`border-t border-white/[0.08] flex items-center gap-2 font-mono shrink-0 ${
          isEmbedded
            ? 'px-3.5 py-2 bg-white/[0.025] text-[11px]'
            : 'px-4 py-2.5 bg-black/45 text-xs'
        }`}
      >
        <span className="text-amber-300 shrink-0 select-none">
          {isEmbedded ? 'healix>' : 'healix@preview:~$'}
        </span>
        <input
          type="text"
          value={commandInput}
          onChange={(e) => setCommandInput(e.target.value)}
          placeholder='Try "status", "dry-run", or "approve"'
          aria-label="Simulated Healix agent stream command"
          className={`flex-1 min-w-0 bg-transparent text-zinc-100 placeholder-zinc-600 focus:outline-none font-mono ${
            isEmbedded ? 'text-[11px]' : 'text-xs'
          }`}
        />
        <div className="hidden sm:flex items-center gap-1 shrink-0 text-[10px]">
          {(['status', 'dry-run', 'approve'] as const).map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => executeCommand(cmd)}
              className="px-1.5 py-0.5 rounded text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              {cmd}
            </button>
          ))}
        </div>
        <button
          type="submit"
          className="px-2.5 py-1 rounded-md text-[10px] font-medium bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-zinc-100 transition-colors cursor-pointer shrink-0"
        >
          Run
        </button>
      </form>
    </div>
  );

  if (isEmbedded) {
    return (
      <div
        ref={containerRef}
        id="hero-terminal-preview"
        className={`w-full h-full min-h-0 min-w-0 ${className}`}
      >
        {panelBody}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      id="hero-terminal-preview"
      className={`w-full max-w-4xl mx-auto px-4 sm:px-6 mb-8 sm:mb-10 relative z-10 text-left ${className}`}
    >
      {panelBody}
    </div>
  );
};
