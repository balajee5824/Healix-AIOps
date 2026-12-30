import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  BarChart3,
  Bot,
  Check,
  ChevronRight,
  Clock,
  FileText,
  Globe,
  Home,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AgentRunState,
  DashboardView,
  DEMO_ACTIVITIES,
  DEMO_AGENTS,
  DEMO_DOCUMENTS,
  DEMO_DRIVERS,
  DEMO_LAYER_BARS,
  DEMO_METRICS_BY_VIEW,
  DEMO_SOURCES,
  DemoActivity,
  DemoAgent,
  DemoDataSource,
  DemoDocument,
  DemoMetricTile,
  STREAMING_ACTIVITY_POOL,
} from './demoDashboardData';
import { LiveAgentDemoPanel } from './LiveAgentDemoPanel';
import {
  AgentStreamActivityEvent,
  HeroTerminalPreview,
} from './HeroTerminalPreview';

interface GlassDashboard3DProps {
  onOpenWorkspace: () => void;
  autoPlayDemoSignal?: number;
}

function formatMetric(value: number, tile: DemoMetricTile): string {
  const rounded =
    tile.decimals > 0
      ? value.toFixed(tile.decimals)
      : Math.round(value).toLocaleString('en-US');
  return `${tile.prefix || ''}${rounded}${tile.suffix || ''}`;
}

function buildSparkPath(values: number[], width = 62, height = 22): string {
  if (values.length < 2) return `M0 ${height / 2} L${width} ${height / 2}`;
  const stepX = width / (values.length - 1);
  return values
    .map((v, i) => {
      const clamped = Math.max(8, Math.min(96, v));
      const x = i * stepX;
      const y = height - (clamped / 100) * (height - 4) - 2;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

function buildTrendPaths(
  values: number[],
  width = 360,
  height = 110
): {
  line: string;
  area: string;
  peakX: number;
  peakY: number;
  lastX: number;
  lastY: number;
} {
  const n = values.length;
  const stepX = width / Math.max(n - 1, 1);
  const pts = values.map((v, i) => {
    const clamped = Math.max(10, Math.min(96, v));
    return {
      x: i * stepX,
      y: height - (clamped / 100) * (height - 20) - 10,
      v: clamped,
    };
  });

  let line = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const midX = ((prev.x + curr.x) / 2).toFixed(1);
    line += ` C${midX} ${prev.y.toFixed(1)}, ${midX} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }

  let peakIdx = 0;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].v >= pts[peakIdx].v) peakIdx = i;
  }

  const area = `${line} L${width} ${height} L0 ${height} Z`;
  const last = pts[pts.length - 1];
  return {
    line,
    area,
    peakX: pts[peakIdx].x,
    peakY: pts[peakIdx].y,
    lastX: last.x,
    lastY: last.y,
  };
}

function formatUtcClock(date: Date): string {
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

const UtcClockLabel: React.FC = React.memo(() => {
  const [utcTime, setUtcTime] = useState(() => formatUtcClock(new Date()));

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      setUtcTime(formatUtcClock(new Date()));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return <>Interactive Demo · {utcTime} UTC</>;
});
UtcClockLabel.displayName = 'UtcClockLabel';

export const GlassDashboard3D: React.FC<GlassDashboard3DProps> = ({
  onOpenWorkspace,
  autoPlayDemoSignal = 0,
}) => {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [activeView, setActiveView] = useState<DashboardView>('overview');
  const [selectedAgentId, setSelectedAgentId] = useState<string>(DEMO_AGENTS[0].id);
  const [agentStatuses, setAgentStatuses] = useState<Record<string, AgentRunState>>({
    'doc-intelligence': 'running',
    'knowledge-discovery': 'idle',
    'workflow-automation': 'completed',
    'research-insights': 'idle',
  });
  const [documents, setDocuments] = useState<DemoDocument[]>(() =>
    DEMO_DOCUMENTS.map((d) => ({ ...d }))
  );
  const [sources, setSources] = useState<DemoDataSource[]>(() =>
    DEMO_SOURCES.map((s) => ({ ...s }))
  );
  const [activities, setActivities] = useState<DemoActivity[]>(() =>
    DEMO_ACTIVITIES.map((a) => ({ ...a }))
  );
  const [selectedActivity, setSelectedActivity] = useState<DemoActivity | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<DemoDocument | null>(DEMO_DOCUMENTS[0]);
  const [docSearch, setDocSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<string>('All');
  const [countProgress, setCountProgress] = useState(0);

  // Streaming demo chart series
  const [liveOffsets, setLiveOffsets] = useState<number[]>([0, 0, 0, 0]);
  const [completedBonus, setCompletedBonus] = useState(0);
  const [sparkHistories, setSparkHistories] = useState<number[][]>(() =>
    DEMO_METRICS_BY_VIEW.overview.map((m) => [...m.seedHistory])
  );
  const [trendSeries, setTrendSeries] = useState<number[]>([
    26, 32, 30, 42, 46, 40, 58, 62, 56, 72, 76, 84, 78, 88,
  ]);
  const [baselineSeries] = useState<number[]>([
    20, 22, 24, 28, 30, 32, 36, 38, 42, 45, 48, 52, 54, 58,
  ]);
  const [barJitter, setBarJitter] = useState<number[]>([0, 0, 0, 0, 0]);
  const [driverJitter, setDriverJitter] = useState<number[]>([0, 0, 0, 0]);

  const tickRef = useRef(0);
  const streamPoolIdxRef = useRef(0);
  const lastAutoSignalRef = useRef(0);

  // Detect reduced motion preference once on mount
  useEffect(() => {
    const mq =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    if (!mq) return;
    const apply = () => {
      setReducedMotion(mq.matches);
      if (mq.matches) {
        setCountProgress(1);
      }
    };
    apply();
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, []);

  // Respond to "Watch AI Agent in Action" CTA from LandingPage
  useEffect(() => {
    if (autoPlayDemoSignal > 0 && autoPlayDemoSignal !== lastAutoSignalRef.current) {
      lastAutoSignalRef.current = autoPlayDemoSignal;
      setSelectedAgentId('doc-intelligence');
      setActiveView('agents');
      setSelectedActivity(null);
    }
  }, [autoPlayDemoSignal]);

  // Reset sparkline seeds when switching views
  useEffect(() => {
    setSparkHistories(DEMO_METRICS_BY_VIEW[activeView].map((m) => [...m.seedHistory]));
    setLiveOffsets([0, 0, 0, 0]);
    setDriverJitter([0, 0, 0, 0]);
  }, [activeView]);

  // Initial load-in KPI number ramp
  useEffect(() => {
    if (reducedMotion) {
      setCountProgress(1);
      return;
    }
    setCountProgress(0);
    const start = performance.now();
    const duration = 900;
    let raf = 0;

    const step = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setCountProgress(eased);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [activeView, reducedMotion]);

  // Controlled background demo simulation (metrics, documents Processing->Completed, sources sync, agent cycling, activity stream)
  useEffect(() => {
    if (reducedMotion) return;

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      tickRef.current += 1;
      const t = tickRef.current;

      // Subtle KPI & chart motion
      setLiveOffsets([
        Math.sin(t * 0.7) * 0.02 + (Math.random() - 0.5) * 0.012,
        (Math.random() - 0.35) * 0.012,
        Math.cos(t * 0.6) * 0.024 + (Math.random() - 0.5) * 0.01,
        Math.sin(t * 0.45) * 0.012,
      ]);

      if (t % 2 === 0) {
        setCompletedBonus((prev) => (prev >= 120 ? 0 : prev + 1));
      }

      setSparkHistories((prev) =>
        prev.map((series, idx) => {
          const last = series[series.length - 1] ?? 60;
          const wave = idx === 2 ? -Math.sin(t * 0.5) * 4 : Math.sin(t * 0.6 + idx) * 5;
          const next = Math.max(16, Math.min(94, last + wave + (Math.random() - 0.48) * 7));
          return [...series.slice(1), Math.round(next)];
        })
      );

      setTrendSeries((prev) => {
        const last = prev[prev.length - 1] ?? 72;
        const drift = Math.sin(t * 0.65) * 6 + (Math.random() - 0.46) * 9;
        return [...prev.slice(1), Math.round(Math.max(30, Math.min(94, last + drift)))];
      });

      setBarJitter([
        Math.round((Math.random() - 0.5) * 10),
        Math.round((Math.random() - 0.5) * 10),
        Math.round((Math.random() - 0.5) * 10),
        Math.round((Math.random() - 0.5) * 10),
        Math.round((Math.random() - 0.5) * 10),
      ]);
      setDriverJitter([
        Math.round((Math.random() - 0.5) * 6),
        Math.round((Math.random() - 0.5) * 6),
        Math.round((Math.random() - 0.5) * 6),
        Math.round((Math.random() - 0.5) * 6),
      ]);

      // Advance document Processing -> Completed smoothly
      if (t % 2 === 0) {
        setDocuments((prev) =>
          prev.map((doc) => {
            if (doc.status !== 'processing') return doc;
            const nextProgress = Math.min(100, doc.progress + 18);
            return {
              ...doc,
              progress: nextProgress,
              status: nextProgress >= 100 ? 'completed' : 'processing',
              uploadedAt: nextProgress >= 100 ? 'Completed just now' : doc.uploadedAt,
            };
          })
        );
      }

      // Cycle data source syncing state every ~6s
      if (t % 3 === 0) {
        const idxToToggle = (t / 3) % DEMO_SOURCES.length;
        setSources((prev) =>
          prev.map((src, idx) => {
            if (idx === idxToToggle) {
              return { ...src, status: 'syncing', lastSync: 'Syncing...' };
            }
            if (src.status === 'syncing') {
              return { ...src, status: 'synced', lastSync: 'Just now' };
            }
            return src;
          })
        );
      }

      // Cycle background idle/running/completed agent status when not viewing agents tab
      if (t % 3 === 0) {
        const agentIdx = (t / 3) % DEMO_AGENTS.length;
        setAgentStatuses((prev) => {
          const next = { ...prev };
          DEMO_AGENTS.forEach((a, idx) => {
            if (activeView === 'agents' && a.id === selectedAgentId) return;
            if (idx === agentIdx) next[a.id] = 'running';
            else if (next[a.id] === 'running') next[a.id] = 'completed';
          });
          return next;
        });
      }

      // Append a realistic activity entry every ~10s
      if (t % 5 === 0) {
        const template =
          STREAMING_ACTIVITY_POOL[streamPoolIdxRef.current % STREAMING_ACTIVITY_POOL.length];
        streamPoolIdxRef.current += 1;
        const entry: DemoActivity = {
          ...template,
          id: `stream-${Date.now()}`,
          timestamp: 'Just now',
        };
        setActivities((prev) => [entry, ...prev.slice(0, 5)]);
      }
    }, 2000);

    return () => window.clearInterval(interval);
  }, [activeView, selectedAgentId, reducedMotion]);

  const trendPaths = useMemo(() => buildTrendPaths(trendSeries), [trendSeries]);
  const baselinePaths = useMemo(() => buildTrendPaths(baselineSeries), [baselineSeries]);

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.extractedSkills.some((s) => s.toLowerCase().includes(q))
    );
  }, [documents, docSearch]);

  const filteredSources = useMemo(() => {
    if (sourceFilter === 'All') return sources;
    return sources.filter((s) => s.category === sourceFilter);
  }, [sources, sourceFilter]);

  const handleUpdateAgentStatus = (agentId: string, status: AgentRunState) => {
    setAgentStatuses((prev) => (prev[agentId] === status ? prev : { ...prev, [agentId]: status }));
  };

  const handleLogAgentActivity = (agent: DemoAgent, promptText: string) => {
    const entry: DemoActivity = {
      id: `agent-run-${Date.now()}`,
      module: agent.moduleLabel,
      title: `${agent.shortName} completed task`,
      detail: promptText,
      timestamp: 'Just now',
      tone: 'emerald',
      agentId: agent.id,
      payload: agent.outputSummary,
    };
    setActivities((prev) => [entry, ...prev.slice(0, 5)]);
  };

  const handleStreamActivityEvent = React.useCallback(
    (evt: AgentStreamActivityEvent) => {
      const entry: DemoActivity = {
        id: `stream-evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        module: 'Agent Stream',
        title: evt.title,
        detail: evt.detail,
        timestamp: 'Just now',
        tone: evt.tone,
        agentId: 'workflow-automation',
        payload: evt.payload,
      };
      setActivities((prev) => [entry, ...prev.slice(0, 5)]);
    },
    []
  );

  const handleStreamScenarioChange = React.useCallback(
    (info: { incidentId: string; label: string; target: string }) => {
      const entry: DemoActivity = {
        id: `stream-switch-${Date.now()}`,
        module: 'Agent Stream',
        title: `Switched stream to ${info.incidentId}`,
        detail: `${info.label} · ${info.target}`,
        timestamp: 'Just now',
        tone: 'sky',
        agentId: 'workflow-automation',
        payload: `Focused Healix Agent Stream on ${info.incidentId} (${info.label}) targeting ${info.target}.`,
      };
      setActivities((prev) => [entry, ...prev.slice(0, 5)]);
    },
    []
  );

  const handleOpenAgent = (agentId: string) => {
    setSelectedAgentId(agentId);
    setActiveView('agents');
    setSelectedActivity(null);
  };

  const handleResetDemoDocs = () => {
    setDocuments(DEMO_DOCUMENTS.map((d) => ({ ...d })));
  };

  const navItems: Array<{
    id: DashboardView;
    label: string;
    Icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'overview', label: 'Overview', Icon: Home },
    { id: 'agents', label: 'Remediation Agents', Icon: Bot },
    { id: 'documents', label: 'Skills & SOPs', Icon: FileText },
    { id: 'sources', label: 'Connectors', Icon: Globe },
    { id: 'analytics', label: 'FinOps & Audit', Icon: BarChart3 },
  ];

  const metrics = DEMO_METRICS_BY_VIEW[activeView];
  const processingCount = documents.filter((d) => d.status === 'processing').length;
  const activeAgentCount = Object.values(agentStatuses).filter((s) => s === 'running').length;

  return (
    <motion.div
      id="live-preview-section"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.75, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="w-full max-w-[1080px] mx-auto px-4 sm:px-6 relative z-10 scroll-mt-24"
    >
      {/* Dual-spectrum atmospheric halo behind dashboard top corners */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 inset-x-8 h-36 rounded-full opacity-70 blur-3xl -z-10"
        style={{
          background:
            'linear-gradient(90deg, rgba(245, 158, 11, 0.48) 0%, rgba(255, 255, 255, 0.22) 50%, rgba(37, 99, 235, 0.54) 100%)',
        }}
      />

      {/* Locked-size frosted dark glass frame (never expands on scroll or tab switch) */}
      <div>
        <div
          className="rounded-2xl sm:rounded-[22px] border border-white/[0.2] overflow-hidden text-left"
          style={{
            background:
              'linear-gradient(120deg, rgba(34, 24, 18, 0.84) 0%, rgba(11, 13, 20, 0.94) 28%, rgba(7, 8, 13, 0.97) 68%, rgba(10, 22, 44, 0.92) 100%)',
            boxShadow:
              '-16px -10px 65px -18px rgba(245, 158, 11, 0.32), 16px -10px 70px -18px rgba(37, 99, 235, 0.34), 0 36px 90px -24px rgba(0, 0, 0, 0.92), 0 1px 0 rgba(255, 255, 255, 0.26) inset',
          }}
        >
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:h-[626px]">
          {/* Left Navigation Rail */}
          <aside
            className="lg:col-span-3 xl:col-span-2 border-b lg:border-b-0 lg:border-r border-white/[0.08] p-4 flex flex-col justify-between gap-5"
            style={{
              background:
                'linear-gradient(180deg, rgba(245, 158, 11, 0.04) 0%, rgba(7, 8, 13, 0.65) 55%, rgba(7, 8, 13, 0.82) 100%)',
            }}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold tracking-[0.14em] uppercase text-white">
                  HEALIX
                </span>
                <button
                  type="button"
                  onClick={onOpenWorkspace}
                  className="lg:hidden text-[11px] font-medium text-sky-400 hover:text-sky-300 cursor-pointer whitespace-nowrap"
                >
                  Open App →
                </button>
              </div>

              <nav aria-label="Interactive dashboard preview views" className="flex lg:flex-col gap-1 overflow-x-auto">
                {navItems.map(({ id, label, Icon }) => {
                  const isActive = activeView === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setActiveView(id);
                        setSelectedActivity(null);
                      }}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'bg-white/[0.1] text-white'
                          : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-sky-400' : 'text-zinc-500'}`} />
                        <span>{label}</span>
                      </span>
                      {id === 'agents' && activeAgentCount > 0 && (
                        <span className="hidden lg:inline-flex text-[9px] font-mono text-amber-300 tabular-nums">
                          {activeAgentCount}
                        </span>
                      )}
                      {id === 'documents' && processingCount > 0 && (
                        <span className="hidden lg:inline-flex text-[9px] font-mono text-sky-300 tabular-nums">
                          {processingCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="hidden lg:block space-y-2.5 pt-3 border-t border-white/[0.08]">
              <p className="text-[10px] font-mono uppercase tracking-[0.12em] text-zinc-500 px-1">
                Data Sources
              </p>
              <div className="space-y-1.5 text-[11px] text-zinc-400 px-1">
                {sources.slice(0, 3).map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => setActiveView('sources')}
                    className="w-full flex items-center justify-between gap-2 hover:text-white transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          src.status === 'syncing' ? 'bg-amber-400' : 'bg-emerald-400'
                        }`}
                      />
                      <span className="truncate">{src.name.replace('AWS ', '').replace('Managed ', '')}</span>
                    </span>
                    <span className="font-mono text-[9px] text-zinc-500 shrink-0 tabular-nums">
                      {src.latencyMs}ms
                    </span>
                  </button>
                ))}
              </div>
              <p className="text-[9px] font-mono text-zinc-500 px-1 pt-2 border-t border-white/[0.06] leading-relaxed">
                Simulated preview data · No sign-in required
              </p>
            </div>
          </aside>

          {/* Main Interactive Product Canvas */}
          <div className="lg:col-span-9 xl:col-span-10 p-4 sm:p-5 flex flex-col gap-3 min-h-0 lg:h-full lg:overflow-hidden">
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2 text-sm min-w-0">
                <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
                <span className="font-semibold text-white truncate">
                  {activeView === 'overview' && 'Platform Overview'}
                  {activeView === 'agents' && 'Remediation Agent Orchestration'}
                  {activeView === 'documents' && 'Skills & SOPs Library'}
                  {activeView === 'sources' && 'Telemetry & ITSM Connectors'}
                  {activeView === 'analytics' && 'FinOps & Audit Analytics'}
                </span>
                <span className="hidden md:inline-block text-[10px] font-mono text-zinc-400 pl-2 border-l border-white/[0.1] truncate">
                  {activities[0]?.title}
                </span>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/10 border border-sky-400/30 text-[10px] font-mono text-sky-200 tabular-nums whitespace-nowrap">
                  <Activity className="w-3 h-3 text-sky-400 shrink-0" />
                  <UtcClockLabel />
                </span>
                <button
                  type="button"
                  onClick={onOpenWorkspace}
                  className="hidden sm:inline-flex items-center justify-center h-7 px-3 rounded-lg bg-white text-black text-[11px] font-semibold hover:bg-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Open App
                </button>
              </div>
            </div>

            {/* ROW 1: Context-Aware KPI Cards (present on every view except agents to maximize demo space) */}
            {activeView !== 'agents' && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {metrics.map((tile, idx) => {
                  const bonus = activeView === 'overview' && idx === 1 ? completedBonus : 0;
                  const liveValue =
                    (tile.target + bonus) *
                    countProgress *
                    (1 + (countProgress >= 0.99 ? liveOffsets[idx] || 0 : 0));
                  const liveDelta =
                    tile.baseDelta === 0
                      ? `0${tile.deltaUnit}`
                      : `${tile.baseDelta > 0 ? '+' : ''}${(
                          tile.baseDelta + (liveOffsets[idx] || 0) * 14
                        ).toFixed(tile.decimals === 0 && tile.deltaUnit.startsWith(' ') ? 0 : 1)}${tile.deltaUnit}`;
                  const sparkD = buildSparkPath(sparkHistories[idx] || tile.seedHistory);

                  return (
                    <div
                      key={`${activeView}-${tile.label}`}
                      className="rounded-xl bg-[#11131C]/95 border border-white/[0.08] hover:border-white/[0.16] transition-colors p-3 flex items-end justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-[10px] text-zinc-400 truncate">{tile.label}</p>
                        <p className="text-lg sm:text-xl font-semibold text-white font-mono tabular-nums tracking-tight leading-none">
                          {formatMetric(liveValue, tile)}
                        </p>
                        <p
                          className={`text-[10px] truncate tabular-nums ${
                            tile.deltaSignPositive ? 'text-emerald-400/90' : 'text-sky-400/90'
                          }`}
                        >
                          {liveDelta}
                        </p>
                      </div>
                      <svg viewBox="0 0 64 22" className="w-12 sm:w-14 h-6 shrink-0 overflow-visible">
                        <path
                          d={sparkD}
                          fill="none"
                          stroke={tile.stroke}
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                  );
                })}
              </div>
            )}

            {/* VIEW CONTENT (contained scroll area so outer frame never expands) */}
            <div className="flex-1 min-h-0 lg:overflow-y-auto no-scrollbar">
            <AnimatePresence mode="wait">
              {activeView === 'overview' && (
                <motion.div
                  key="view-overview"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  className="space-y-3"
                >
                  {/* Row 2: Native Glassmorphic Healix Agent Stream + Recovery & Processing Trend */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-stretch xl:h-[260px]">
                    <div className="xl:col-span-7 min-w-0 min-h-0 h-full">
                      <HeroTerminalPreview
                        variant="embedded"
                        onActivityEvent={handleStreamActivityEvent}
                        onScenarioChange={handleStreamScenarioChange}
                      />
                    </div>

                    {/* Recovery & Automation Trend Area Chart */}
                    <div className="xl:col-span-5 rounded-xl bg-[#11131C]/95 border border-white/[0.08] p-3.5 flex flex-col justify-between gap-2 min-w-0">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-white truncate">
                          Recovery &amp; processing trend
                        </span>
                        <div className="flex items-center gap-2.5 text-[10px] text-zinc-400 shrink-0">
                          <span className="flex items-center gap-1">
                            <span className="w-2 h-0.5 bg-sky-400 inline-block" /> Stream
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="w-2 h-0.5 bg-zinc-500 inline-block" /> Base
                          </span>
                        </div>
                      </div>
                      <div className="relative flex-1 min-h-[148px] w-full pt-2">
                        <svg viewBox="0 0 360 110" preserveAspectRatio="none" className="w-full h-full overflow-visible">
                          <defs>
                            <linearGradient id="healixTrendFillDemo" x1="0%" y1="0%" x2="0%" y2="100%">
                              <stop offset="0%" stopColor="#2563EB" stopOpacity="0.45" />
                              <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
                            </linearGradient>
                          </defs>
                          <line x1="0" y1="24" x2="360" y2="24" stroke="rgba(255,255,255,0.05)" />
                          <line x1="0" y1="54" x2="360" y2="54" stroke="rgba(255,255,255,0.05)" />
                          <line x1="0" y1="84" x2="360" y2="84" stroke="rgba(255,255,255,0.05)" />
                          <path d={baselinePaths.area} fill="rgba(255,255,255,0.03)" />
                          <path d={trendPaths.area} fill="url(#healixTrendFillDemo)" />
                          <path d={trendPaths.line} fill="none" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" />
                          <line
                            x1={trendPaths.peakX}
                            y1={trendPaths.peakY}
                            x2={trendPaths.peakX}
                            y2="108"
                            stroke="rgba(245,158,11,0.35)"
                            strokeDasharray="3 3"
                          />
                          <circle cx={trendPaths.peakX} cy={trendPaths.peakY} r="5.5" fill="rgba(245, 158, 11, 0.25)" />
                          <circle cx={trendPaths.peakX} cy={trendPaths.peakY} r="3" fill="#F59E0B" stroke="#07080D" strokeWidth="1.2" />
                          <circle cx={trendPaths.lastX} cy={trendPaths.lastY} r="3.2" fill="#38BDF8" stroke="#07080D" strokeWidth="1.2" />
                        </svg>
                        <div className="absolute right-4 top-2 px-2 py-0.5 rounded-md bg-black/85 border border-amber-400/40 text-[10px] font-mono text-amber-300 tabular-nums">
                          4.1x faster
                        </div>
                      </div>
                      <p className="text-[10px] text-zinc-500 font-mono truncate">
                        Simulated trend · Correlated against baseline MTTR
                      </p>
                    </div>
                  </div>

                  {/* Row 3: Balanced 3-Column Overview Strip (Agents, SOPs, Activity) */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                    <div className="md:col-span-4 rounded-xl bg-[#11131C]/95 border border-white/[0.08] p-3.5 space-y-2.5 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-white flex items-center gap-1.5 truncate">
                          <Bot className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          <span className="truncate">Active AI Agents</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenAgent('doc-intelligence')}
                          className="inline-flex items-center gap-1 text-[10px] font-medium text-sky-300 hover:text-sky-200 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Play className="w-2.5 h-2.5" />
                          Demo
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {DEMO_AGENTS.slice(0, 3).map((agent) => {
                          const status = agentStatuses[agent.id] ?? 'idle';
                          return (
                            <button
                              key={agent.id}
                              type="button"
                              onClick={() => handleOpenAgent(agent.id)}
                              className="w-full text-left rounded-lg px-2.5 py-2 bg-white/[0.02] hover:bg-white/[0.06] border border-white/[0.07] hover:border-[#38BDF8]/35 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="text-[11px] font-medium text-white truncate">
                                  {agent.shortName}
                                </p>
                                <p className="text-[9px] font-mono text-zinc-500 truncate">
                                  {agent.moduleLabel}
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <span
                                  className={`text-[9px] font-mono ${
                                    status === 'running'
                                      ? 'text-amber-300'
                                      : status === 'completed'
                                      ? 'text-emerald-300'
                                      : 'text-zinc-500'
                                  }`}
                                >
                                  {status === 'running'
                                    ? 'Running'
                                    : status === 'completed'
                                    ? 'Done'
                                    : 'Idle'}
                                </span>
                                <ChevronRight className="w-3 h-3 text-zinc-500" />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="md:col-span-4 rounded-xl bg-[#11131C]/95 border border-white/[0.08] p-3.5 space-y-2.5 min-w-0">
                      <div className="flex items-center justify-between text-[11px] gap-2">
                        <span className="font-semibold text-white truncate">Recent SOPs &amp; docs</span>
                        <button
                          type="button"
                          onClick={() => setActiveView('documents')}
                          className="text-[10px] text-sky-400 hover:text-sky-300 cursor-pointer shrink-0"
                        >
                          View all →
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {documents.slice(0, 3).map((doc) => (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() => {
                              setSelectedDoc(doc);
                              setActiveView('documents');
                            }}
                            className="w-full text-left rounded-lg px-2.5 py-2 bg-white/[0.02] hover:bg-white/[0.06] border border-white/[0.07] transition-colors space-y-1 cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-medium text-white truncate">
                                {doc.title}
                              </span>
                              <span
                                className={`text-[9px] font-mono shrink-0 tabular-nums ${
                                  doc.status === 'processing'
                                    ? 'text-amber-300'
                                    : 'text-emerald-300'
                                }`}
                              >
                                {doc.status === 'processing' ? `${doc.progress}%` : 'Ready'}
                              </span>
                            </div>
                            <div className="h-1 rounded-full bg-white/[0.06] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  doc.status === 'processing' ? 'bg-amber-400' : 'bg-emerald-400'
                                }`}
                                style={{ width: `${doc.progress}%` }}
                              />
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="md:col-span-4 rounded-xl bg-[#11131C]/95 border border-white/[0.08] p-3.5 space-y-2.5 min-w-0">
                      <div className="flex items-center justify-between text-[11px] gap-2">
                        <span className="font-semibold text-white truncate">Recent activity</span>
                        <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                          Inspect
                        </span>
                      </div>

                      {selectedActivity ? (
                        <div className="rounded-lg bg-[#07080D] border border-sky-400/35 p-2.5 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[9px] font-mono uppercase tracking-[0.08em] text-sky-300 block truncate">
                                {selectedActivity.module} · {selectedActivity.timestamp}
                              </span>
                              <p className="text-[11px] font-semibold text-white mt-0.5 truncate">
                                {selectedActivity.title}
                              </p>
                            </div>
                            <button
                              type="button"
                              aria-label="Close detail"
                              onClick={() => setSelectedActivity(null)}
                              className="w-6 h-6 rounded-md bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer shrink-0"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                          <p className="text-[10px] text-zinc-300 leading-relaxed line-clamp-3">
                            {selectedActivity.payload}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {selectedActivity.agentId && (
                              <button
                                type="button"
                                onClick={() => handleOpenAgent(selectedActivity.agentId!)}
                                className="h-6 px-2.5 rounded-md bg-[#006CFF] hover:bg-[#2563EB] text-white text-[10px] font-semibold transition-colors cursor-pointer"
                              >
                                Open Agent
                              </button>
                            )}
                            {selectedActivity.documentId && (
                              <button
                                type="button"
                                onClick={() => {
                                  const found = documents.find(
                                    (d) => d.id === selectedActivity.documentId
                                  );
                                  if (found) setSelectedDoc(found);
                                  setActiveView('documents');
                                }}
                                className="h-6 px-2.5 rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-zinc-200 text-[10px] font-medium transition-colors cursor-pointer"
                              >
                                Inspect Doc
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {activities.slice(0, 3).map((act) => (
                            <button
                              key={act.id}
                              type="button"
                              onClick={() => setSelectedActivity(act)}
                              className="w-full text-left rounded-lg px-2.5 py-2 bg-white/[0.02] hover:bg-white/[0.06] border border-white/[0.07] transition-colors flex items-start justify-between gap-2 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="text-[11px] font-medium text-white truncate">
                                  {act.title}
                                </p>
                                <p className="text-[10px] text-zinc-400 truncate">
                                  {act.module} · {act.detail}
                                </p>
                              </div>
                              <span className="text-[9px] font-mono text-zinc-500 shrink-0 flex items-center gap-1 pt-0.5 tabular-nums">
                                <Clock className="w-2.5 h-2.5" />
                                {act.timestamp}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}

              {activeView === 'agents' && (
                <motion.div
                  key="view-agents"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                >
                  <LiveAgentDemoPanel
                    selectedAgentId={selectedAgentId}
                    onSelectAgent={setSelectedAgentId}
                    agentStatuses={agentStatuses}
                    onUpdateAgentStatus={handleUpdateAgentStatus}
                    onLogActivity={handleLogAgentActivity}
                    autoPlaySignal={autoPlayDemoSignal}
                    reducedMotion={reducedMotion}
                  />
                </motion.div>
              )}

              {activeView === 'documents' && (
                <motion.div
                  key="view-documents"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  className="grid grid-cols-1 xl:grid-cols-12 gap-3.5"
                >
                  <div className="xl:col-span-7 rounded-xl bg-[#11131C]/95 border border-white/[0.08] p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex-1 flex items-center gap-2 h-8 px-2.5 rounded-lg bg-[#07080D] border border-white/[0.1]">
                        <Search className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                        <input
                          type="text"
                          value={docSearch}
                          onChange={(e) => setDocSearch(e.target.value)}
                          placeholder="Search SOPs, runbooks, extracted skills..."
                          className="bg-transparent border-0 outline-none text-[11px] text-white placeholder:text-zinc-500 w-full"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={handleResetDemoDocs}
                        className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-[10px] text-zinc-200 cursor-pointer whitespace-nowrap"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Replay queue
                      </button>
                    </div>

                    <div className="space-y-1.5 max-h-[290px] overflow-y-auto pr-1">
                      {filteredDocs.map((doc) => {
                        const selected = selectedDoc?.id === doc.id;
                        return (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() => setSelectedDoc(doc)}
                            className={`w-full text-left rounded-lg border px-3 py-2.5 transition-colors cursor-pointer space-y-1.5 ${
                              selected
                                ? 'bg-[#0F1524] border-[#38BDF8]/45'
                                : 'bg-white/[0.02] border-white/[0.07] hover:border-white/[0.16]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-white truncate">
                                {doc.title}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded border text-[9px] font-mono shrink-0 ${
                                  doc.status === 'processing'
                                    ? 'bg-amber-500/12 border-amber-400/35 text-amber-300'
                                    : 'bg-emerald-500/12 border-emerald-400/30 text-emerald-300'
                                }`}
                              >
                                {doc.status === 'processing'
                                  ? `Processing ${doc.progress}%`
                                  : doc.status === 'indexed'
                                  ? 'Indexed'
                                  : 'Completed'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-zinc-400">
                              <span>
                                {doc.category} · {doc.version} · {doc.uploadedBy}
                              </span>
                              <span className="font-mono text-zinc-500 tabular-nums">
                                {doc.chunks} chunks
                              </span>
                            </div>
                            <div className="h-1 rounded-full bg-white/[0.06] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  doc.status === 'processing' ? 'bg-amber-400' : 'bg-emerald-400'
                                }`}
                                style={{ width: `${doc.progress}%` }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Document Inspector */}
                  <div className="xl:col-span-5 rounded-xl bg-[#11131C]/95 border border-white/[0.08] p-3.5 space-y-3">
                    {selectedDoc ? (
                      <>
                        <div>
                          <span className="text-[9px] font-mono uppercase tracking-[0.1em] text-sky-300">
                            {selectedDoc.category} · {selectedDoc.version}
                          </span>
                          <h3 className="text-xs font-semibold text-white mt-0.5">
                            {selectedDoc.title}
                          </h3>
                        </div>
                        <p className="text-[11px] text-zinc-300 leading-relaxed">
                          {selectedDoc.summary}
                        </p>
                        <div className="rounded-lg bg-[#07080D] border border-white/[0.08] p-2.5 text-[10px] text-zinc-300 leading-relaxed">
                          <span className="font-mono text-zinc-500 block mb-1">
                            Extracted Reference Excerpt
                          </span>
                          “{selectedDoc.excerpt}”
                        </div>
                        <div className="space-y-1.5">
                          <p className="text-[10px] font-mono uppercase tracking-[0.1em] text-zinc-500">
                            Extracted Executable Skills
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedDoc.extractedSkills.map((sk) => (
                              <span
                                key={sk}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.09] text-[10px] text-zinc-200"
                              >
                                <Check className="w-2.5 h-2.5 text-emerald-400" />
                                {sk}
                              </span>
                            ))}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenAgent('doc-intelligence')}
                          className="w-full h-8 rounded-lg bg-[#006CFF] hover:bg-[#2563EB] text-white text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          Run Document Intelligence Agent
                        </button>
                      </>
                    ) : (
                      <p className="text-xs text-zinc-400">Select a document to inspect details.</p>
                    )}
                  </div>
                </motion.div>
              )}

              {activeView === 'sources' && (
                <motion.div
                  key="view-sources"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  className="space-y-3"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    {['All', 'Observability', 'Incidents', 'Knowledge', 'Collaboration'].map(
                      (cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSourceFilter(cat)}
                          className={`px-3 h-7 rounded-lg text-[10px] font-medium border transition-colors cursor-pointer ${
                            sourceFilter === cat
                              ? 'bg-[#006CFF]/20 border-[#38BDF8]/45 text-white'
                              : 'bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-white'
                          }`}
                        >
                          {cat}
                        </button>
                      )
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                    {filteredSources.map((src) => (
                      <div
                        key={src.id}
                        className="rounded-xl bg-[#11131C]/95 border border-white/[0.08] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">{src.name}</p>
                            <p className="text-[10px] text-zinc-500">{src.category}</p>
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[9px] font-mono shrink-0 ${
                              src.status === 'syncing'
                                ? 'bg-amber-500/12 border-amber-400/35 text-amber-300'
                                : 'bg-emerald-500/12 border-emerald-400/30 text-emerald-300'
                            }`}
                          >
                            {src.status === 'syncing' ? 'Syncing' : 'Synced'}
                          </span>
                        </div>
                        <p className="text-[10px] font-mono text-zinc-400 truncate">
                          {src.endpointLabel}
                        </p>
                        <div className="flex items-center justify-between pt-2 border-t border-white/[0.07] text-[10px] font-mono tabular-nums">
                          <span className="text-zinc-300">{src.recordsLabel}</span>
                          <span className="text-sky-300">{src.latencyMs}ms</span>
                        </div>
                        <p className="text-[9px] font-mono text-zinc-500">
                          Last sync: {src.lastSync}
                        </p>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {activeView === 'analytics' && (
                <motion.div
                  key="view-analytics"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  className="grid grid-cols-1 md:grid-cols-12 gap-3.5"
                >
                  <div className="md:col-span-5 rounded-xl bg-[#11131C]/95 border border-white/[0.08] p-3.5 flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold text-white">Automation by layer</p>
                      <span className="text-[9px] font-mono text-zinc-500">Demo %</span>
                    </div>
                    <div className="h-32 flex items-end justify-between gap-2">
                      {DEMO_LAYER_BARS.map((b, i) => {
                        const hB = Math.max(
                          18,
                          Math.min(96, Math.round((b.b + (barJitter[i] || 0)) * countProgress))
                        );
                        const hA = Math.max(
                          14,
                          Math.min(92, Math.round((b.a - (barJitter[i] || 0) * 0.5) * countProgress))
                        );
                        return (
                          <div
                            key={b.label}
                            className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                          >
                            <div className="w-full flex items-end justify-center gap-1 h-full">
                              <div
                                className="w-2.5 rounded-t bg-gradient-to-t from-blue-600 to-sky-400 transition-all duration-700"
                                style={{ height: `${hB}%` }}
                              />
                              <div
                                className="w-2.5 rounded-t bg-gradient-to-t from-amber-600 to-amber-300 transition-all duration-700"
                                style={{ height: `${hA}%` }}
                              />
                            </div>
                            <span className="text-[9px] font-mono text-zinc-500">{b.label}</span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-4 text-[10px] text-zinc-400">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-sm bg-sky-400" /> Auto-resolved
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-sm bg-amber-400" /> SLM routed
                      </span>
                    </div>
                  </div>

                  <div className="md:col-span-7 rounded-xl bg-[#11131C]/95 border border-white/[0.08] p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold text-white">
                        Top service &amp; model efficiency drivers
                      </p>
                      <button
                        type="button"
                        onClick={() => handleOpenAgent('research-insights')}
                        className="text-[10px] text-sky-400 hover:text-sky-300 cursor-pointer"
                      >
                        Run Insights Agent →
                      </button>
                    </div>
                    <div className="space-y-3 pt-1">
                      {DEMO_DRIVERS.map((d, idx) => {
                        const livePct = Math.max(
                          14,
                          Math.min(
                            100,
                            Math.round((d.pct + (driverJitter[idx] || 0)) * countProgress)
                          )
                        );
                        return (
                          <div key={d.name} className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-mono text-zinc-200">{d.name}</span>
                              <span className="font-mono text-zinc-400 tabular-nums">{livePct}%</span>
                            </div>
                            <div className="h-2 rounded-full bg-white/[0.07] overflow-hidden">
                              <div
                                className={`h-full rounded-full bg-gradient-to-r ${d.color} transition-all duration-700`}
                                style={{ width: `${livePct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
      </div>
    </motion.div>
  );
};
