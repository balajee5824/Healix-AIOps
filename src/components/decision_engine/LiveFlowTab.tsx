import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Ban,
  CheckCircle2,
  Clock,
  Cpu,
  ExternalLink,
  Pause,
  Play,
  Radio,
  ShieldAlert,
  Sparkles,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { ModuleId } from '../../types';
import {
  DECISION_SIGNAL_ROUTED_EVENT,
  DecisionOutputBucket,
  DecisionSignalItem,
  LIVE_FLOW_INPUT_SOURCES,
  LIVE_FLOW_OUTPUT_BUCKETS,
  LiveFlowInputSource,
  QueuedFlowAnimationEvent,
  consumeRecentFlowAnimations,
} from '../../lib/decisionEngine';
import { formatUSD } from '../../lib/costAttribution';
import { SeverityBadge, RiskBadge } from '../ui/SemanticBadges';
import {
  PLATFORM_ICON_STYLE,
  PlatformBrandGlyph,
  PlatformBrandIcon,
  inferServicePlatformIcon,
} from '../icons/PlatformBrandIcon';

interface LiveFlowTabProps {
  tenantId: string;
  signals: DecisionSignalItem[];
  inputCounts: Record<LiveFlowInputSource, number>;
  outputCounts: Record<DecisionOutputBucket, number>;
  activeKillSwitchCount: number;
  policiesCount: number;
  avgConfidencePercent: number;
  onNavigateModule: (moduleId: ModuleId) => void;
  onOpenIncident: (incidentId: string) => void;
  onResetTimeRange?: () => void;
}

type SelectedNode =
  | { type: 'input'; source: LiveFlowInputSource }
  | { type: 'core' }
  | { type: 'output'; bucket: DecisionOutputBucket }
  | null;

type PacketPhase = 'idle' | 'inbound' | 'reasoning' | 'outbound';

const INPUT_NODE_Y: Record<LiveFlowInputSource, number> = {
  pagerduty: 45,
  prometheus: 121,
  datadog: 197,
  cloudwatch: 273,
  zabbix: 349,
  vcenter: 425,
};

const OUTPUT_NODE_Y: Record<DecisionOutputBucket, number> = {
  auto_approved: 80,
  pending_approval: 184,
  escalated: 288,
  dismissed: 392,
};

const CORE_X = 500;
const CORE_Y = 235;
const LEFT_X = 48;
const RIGHT_X = 952;
const MAX_PARTICLES_PER_PATH = 5;

function buildInboundPath(src: LiveFlowInputSource): string {
  const sy = INPUT_NODE_Y[src];
  return `M ${LEFT_X} ${sy} C 235 ${sy}, 315 ${CORE_Y}, ${CORE_X} ${CORE_Y}`;
}

function buildOutboundPath(bucket: DecisionOutputBucket): string {
  const ey = OUTPUT_NODE_Y[bucket];
  return `M ${CORE_X} ${CORE_Y} C 685 ${CORE_Y}, 765 ${ey}, ${RIGHT_X} ${ey}`;
}

const OUTPUT_BUCKET_STYLE: Record<
  DecisionOutputBucket,
  {
    icon: React.ComponentType<{ className?: string }>;
    accentColor: string;
    bgClass: string;
    borderClass: string;
    textClass: string;
    downstreamTag: string;
    downstreamIcon?: 'slack' | 'servicenow';
  }
> = {
  auto_approved: {
    icon: CheckCircle2,
    accentColor: '#2DD4BF',
    bgClass: 'bg-[var(--status-success-bg)]',
    borderClass: 'border-[var(--status-success-border)]',
    textClass: 'text-[var(--hx-success)]',
    downstreamTag: 'Autonomous Execution',
  },
  pending_approval: {
    icon: UserCheck,
    accentColor: '#F5B041',
    bgClass: 'bg-[var(--status-warning-bg)]',
    borderClass: 'border-[var(--status-warning-border)]',
    textClass: 'text-[var(--hx-warning)]',
    downstreamTag: 'Slack Approver Gate',
    downstreamIcon: 'slack',
  },
  escalated: {
    icon: ShieldAlert,
    accentColor: '#F46B7A',
    bgClass: 'bg-[var(--status-danger-bg)]',
    borderClass: 'border-[var(--status-danger-border)]',
    textClass: 'text-[var(--hx-critical)]',
    downstreamTag: 'ServiceNow + On-Call',
    downstreamIcon: 'servicenow',
  },
  dismissed: {
    icon: Ban,
    accentColor: '#8EA2BE',
    bgClass: 'bg-[var(--hx-surface-inset)]',
    borderClass: 'border-[var(--hx-border-strong)]',
    textClass: 'text-[var(--hx-text-muted)]',
    downstreamTag: 'Noise Suppressed',
  },
};

export const LiveFlowTab: React.FC<LiveFlowTabProps> = ({
  tenantId,
  signals,
  inputCounts,
  outputCounts,
  activeKillSwitchCount,
  policiesCount,
  avgConfidencePercent,
  onNavigateModule,
  onOpenIncident,
  onResetTimeRange,
}) => {
  const [selectedNode, setSelectedNode] = useState<SelectedNode>(null);
  const [activePacket, setActivePacket] = useState<QueuedFlowAnimationEvent | null>(null);
  const [packetPhase, setPacketPhase] = useState<PacketPhase>('idle');
  const [packetPoints, setPacketPoints] = useState<{
    head: { x: number; y: number };
    tail1: { x: number; y: number };
    tail2: { x: number; y: number };
  } | null>(null);
  const [latestLivePacket, setLatestLivePacket] = useState<QueuedFlowAnimationEvent | null>(null);
  const [streamsPaused, setStreamsPaused] = useState(false);

  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);
  const streamRafRef = useRef<number | null>(null);
  const inboundPathRefs = useRef<Record<string, SVGPathElement | null>>({});
  const outboundPathRefs = useRef<Record<string, SVGPathElement | null>>({});
  const particleRefs = useRef<Record<string, SVGGElement | null>>({});

  const totalSignals = signals.length;

  // Determine velocity tiers and particle counts from live traffic volume
  const streamMetrics = useMemo(() => {
    const safeTotal = Math.max(1, totalSignals);
    const activeSources = LIVE_FLOW_INPUT_SOURCES.filter((s) => (inputCounts[s.id] || 0) > 0).length;
    const autoCount = outputCounts.auto_approved || 0;
    const autoSharePct = totalSignals > 0 ? Math.round((autoCount / totalSignals) * 100) : 0;
    const gatedCount = (outputCounts.pending_approval || 0) + (outputCounts.escalated || 0);

    const inboundConfig = LIVE_FLOW_INPUT_SOURCES.reduce((acc, src, idx) => {
      const count = inputCounts[src.id] || 0;
      const share = count / safeTotal;
      const particleCount = count > 0 ? Math.min(MAX_PARTICLES_PER_PATH, Math.max(2, Math.ceil(share * 8))) : 0;
      const cyclesPerSec = count > 0 ? 0.22 + share * 0.42 : 0;
      acc[src.id] = {
        count,
        share,
        particleCount,
        cyclesPerSec,
        phaseOffset: idx * 0.17,
        color: PLATFORM_ICON_STYLE[src.id].accent,
      };
      return acc;
    }, {} as Record<LiveFlowInputSource, { count: number; share: number; particleCount: number; cyclesPerSec: number; phaseOffset: number; color: string }>);

    const outboundConfig = LIVE_FLOW_OUTPUT_BUCKETS.reduce((acc, bucket, idx) => {
      const count = outputCounts[bucket.id] || 0;
      const share = count / safeTotal;
      const particleCount = count > 0 ? Math.min(MAX_PARTICLES_PER_PATH, Math.max(2, Math.ceil(share * 8))) : 0;
      const cyclesPerSec = count > 0 ? 0.24 + share * 0.46 : 0;
      acc[bucket.id] = {
        count,
        share,
        particleCount,
        cyclesPerSec,
        phaseOffset: idx * 0.23,
        color: OUTPUT_BUCKET_STYLE[bucket.id].accentColor,
      };
      return acc;
    }, {} as Record<DecisionOutputBucket, { count: number; share: number; particleCount: number; cyclesPerSec: number; phaseOffset: number; color: string }>);

    return {
      activeSources,
      autoSharePct,
      gatedCount,
      policyEvaluations: totalSignals * Math.max(1, policiesCount),
      inboundConfig,
      outboundConfig,
    };
  }, [totalSignals, inputCounts, outputCounts, policiesCount]);

  // Continuous 60fps SVG DOM particle stream engine (zero React re-renders per frame)
  useEffect(() => {
    if (totalSignals === 0 || streamsPaused) {
      if (streamRafRef.current !== null) {
        window.cancelAnimationFrame(streamRafRef.current);
        streamRafRef.current = null;
      }
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const placeParticle = (
      key: string,
      pathEl: SVGPathElement | null,
      totalLen: number,
      t: number
    ) => {
      const group = particleRefs.current[key];
      if (!group || !pathEl || totalLen <= 0) return;

      const wrappedT = ((t % 1) + 1) % 1;
      const tail1T = Math.max(0, wrappedT - 0.028);
      const tail2T = Math.max(0, wrappedT - 0.056);

      const pt = pathEl.getPointAtLength(wrappedT * totalLen);
      const pt1 = pathEl.getPointAtLength(tail1T * totalLen);
      const pt2 = pathEl.getPointAtLength(tail2T * totalLen);

      const fade =
        wrappedT < 0.08
          ? wrappedT / 0.08
          : wrappedT > 0.9
          ? Math.max(0, (1 - wrappedT) / 0.1)
          : 1;

      group.setAttribute('opacity', fade.toFixed(3));
      const children = group.children;
      // children[0] = outer glow circle, children[1] = bright core, children[2] = tail1, children[3] = tail2
      if (children[0]) {
        children[0].setAttribute('cx', pt.x.toFixed(1));
        children[0].setAttribute('cy', pt.y.toFixed(1));
      }
      if (children[1]) {
        children[1].setAttribute('cx', pt.x.toFixed(1));
        children[1].setAttribute('cy', pt.y.toFixed(1));
      }
      if (children[2]) {
        children[2].setAttribute('cx', pt1.x.toFixed(1));
        children[2].setAttribute('cy', pt1.y.toFixed(1));
      }
      if (children[3]) {
        children[3].setAttribute('cx', pt2.x.toFixed(1));
        children[3].setAttribute('cy', pt2.y.toFixed(1));
      }
    };

    const renderFrame = (nowMs: number) => {
      const nowSec = nowMs / 1000;

      for (const src of LIVE_FLOW_INPUT_SOURCES) {
        const cfg = streamMetrics.inboundConfig[src.id];
        const pathEl = inboundPathRefs.current[src.id];
        if (!cfg || cfg.particleCount === 0 || !pathEl || typeof pathEl.getTotalLength !== 'function') continue;
        const len = pathEl.getTotalLength();
        for (let i = 0; i < cfg.particleCount; i++) {
          const progress =
            (nowSec * cfg.cyclesPerSec + cfg.phaseOffset + i / cfg.particleCount) % 1;
          placeParticle(`in-${src.id}-${i}`, pathEl, len, progress);
        }
      }

      for (const bucket of LIVE_FLOW_OUTPUT_BUCKETS) {
        const cfg = streamMetrics.outboundConfig[bucket.id];
        const pathEl = outboundPathRefs.current[bucket.id];
        if (!cfg || cfg.particleCount === 0 || !pathEl || typeof pathEl.getTotalLength !== 'function') continue;
        const len = pathEl.getTotalLength();
        for (let i = 0; i < cfg.particleCount; i++) {
          const progress =
            (nowSec * cfg.cyclesPerSec + cfg.phaseOffset + i / cfg.particleCount) % 1;
          placeParticle(`out-${bucket.id}-${i}`, pathEl, len, progress);
        }
      }

      if (!prefersReducedMotion) {
        streamRafRef.current = window.requestAnimationFrame(renderFrame);
      }
    };

    // Initial placement (renders static snapshot immediately even if reduced-motion is enabled)
    streamRafRef.current = window.requestAnimationFrame(renderFrame);

    return () => {
      if (streamRafRef.current !== null) {
        window.cancelAnimationFrame(streamRafRef.current);
        streamRafRef.current = null;
      }
    };
  }, [totalSignals, streamsPaused, streamMetrics]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const animateAlongPath = (
    pathEl: SVGPathElement | null,
    durationMs: number,
    fallbackPt: { x: number; y: number }
  ) => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (!pathEl || typeof pathEl.getTotalLength !== 'function') {
      setPacketPoints({ head: fallbackPt, tail1: fallbackPt, tail2: fallbackPt });
      return;
    }
    const totalLen = pathEl.getTotalLength();
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const head = pathEl.getPointAtLength(eased * totalLen);
      const tail1 = pathEl.getPointAtLength(Math.max(0, eased - 0.045) * totalLen);
      const tail2 = pathEl.getPointAtLength(Math.max(0, eased - 0.09) * totalLen);
      setPacketPoints({
        head: { x: head.x, y: head.y },
        tail1: { x: tail1.x, y: tail1.y },
        tail2: { x: tail2.x, y: tail2.y },
      });
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = window.requestAnimationFrame(step);
  };

  const triggerPacketAnimation = (ev: QueuedFlowAnimationEvent) => {
    clearTimers();
    setActivePacket(ev);
    setLatestLivePacket(ev);
    setPacketPhase('inbound');

    window.requestAnimationFrame(() => {
      animateAlongPath(inboundPathRefs.current[ev.sourceProvider] || null, 900, {
        x: LEFT_X,
        y: INPUT_NODE_Y[ev.sourceProvider],
      });
    });

    const t1 = window.setTimeout(() => {
      setPacketPhase('reasoning');
      const corePt = { x: CORE_X, y: CORE_Y };
      setPacketPoints({ head: corePt, tail1: corePt, tail2: corePt });
    }, 950);
    const t2 = window.setTimeout(() => {
      setPacketPhase('outbound');
      animateAlongPath(outboundPathRefs.current[ev.outputBucket] || null, 1050, {
        x: RIGHT_X,
        y: OUTPUT_NODE_Y[ev.outputBucket],
      });
    }, 2400);
    const t3 = window.setTimeout(() => {
      setPacketPhase('idle');
      setPacketPoints(null);
    }, 3700);

    timersRef.current = [t1, t2, t3];
  };

  useEffect(() => {
    const queued = consumeRecentFlowAnimations(tenantId);
    if (queued.length > 0) {
      triggerPacketAnimation(queued[0]);
    }
    return () => clearTimers();
  }, [tenantId]);

  useEffect(() => {
    const onRouted = (e: Event) => {
      const detail = (e as CustomEvent<QueuedFlowAnimationEvent>).detail;
      if (detail && detail.tenantId === tenantId) {
        triggerPacketAnimation(detail);
      }
    };
    window.addEventListener(DECISION_SIGNAL_ROUTED_EVENT, onRouted);
    return () => window.removeEventListener(DECISION_SIGNAL_ROUTED_EVENT, onRouted);
  }, [tenantId]);

  const drillDownSignals = useMemo(() => {
    if (!selectedNode) return [];
    if (selectedNode.type === 'input') {
      return signals.filter((s) => s.sourceProvider === selectedNode.source);
    }
    if (selectedNode.type === 'output') {
      return signals.filter((s) => s.outputBucket === selectedNode.bucket);
    }
    return signals;
  }, [selectedNode, signals]);

  const drillDownTitle = useMemo(() => {
    if (!selectedNode) return '';
    if (selectedNode.type === 'input') {
      const meta = LIVE_FLOW_INPUT_SOURCES.find((s) => s.id === selectedNode.source);
      return `${meta?.label || selectedNode.source} Signal Stream`;
    }
    if (selectedNode.type === 'output') {
      const meta = LIVE_FLOW_OUTPUT_BUCKETS.find((b) => b.id === selectedNode.bucket);
      return `${meta?.label || selectedNode.bucket} Queue`;
    }
    return 'Reasoning Core Evaluation Log';
  }, [selectedNode]);

  const latestSignalForReplay = useMemo<QueuedFlowAnimationEvent | null>(() => {
    if (latestLivePacket) return latestLivePacket;
    const first = signals.find((s) => s.isLiveWebhook) || signals[0];
    if (!first) return null;
    return {
      alertId: first.id,
      tenantId,
      sourceProvider: first.sourceProvider,
      sourceLabel: first.sourceLabel,
      title: first.title,
      service: first.service,
      matchedSopTitle: first.matchedSopTitle,
      confidencePercent: first.confidencePercent,
      riskLevel: first.riskLevel,
      outputBucket: first.outputBucket,
      reason: first.outputReason,
      timestampMs: Date.now(),
    };
  }, [latestLivePacket, signals, tenantId]);

  if (totalSignals === 0) {
    return (
      <div
        id="decision-live-flow-empty"
        className="rounded-[20px] bg-[var(--hx-surface)] border border-dashed border-[var(--hx-border-strong)] p-10 text-center space-y-4"
      >
        <div className="w-12 h-12 rounded-2xl bg-[var(--hx-accent-primary-soft)] border border-[var(--border-brand)] flex items-center justify-center mx-auto">
          <Radio className="w-6 h-6 text-[var(--hx-accent-primary)]" />
        </div>
        <div className="space-y-1.5 max-w-lg mx-auto">
          <h3 className="text-base font-semibold text-[var(--hx-text-primary)]">
            No signals in this window — try Send Real Test Alert from Integrations &amp; Webhooks
          </h3>
          <p className="text-sm text-[var(--hx-text-muted)]">
            Adjust the global time-range filter above or dispatch a real PagerDuty, Prometheus, Datadog, AWS CloudWatch, Zabbix, or VMware vCenter webhook to watch it traverse the Decision Engine live.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            id="btn-empty-open-integrations"
            onClick={() => onNavigateModule('integrations')}
            className="h-10 px-4 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Open Integrations &amp; Webhooks</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          {onResetTimeRange && (
            <button
              type="button"
              id="btn-empty-reset-range"
              onClick={onResetTimeRange}
              className="h-10 px-4 rounded-xl bg-[var(--hx-surface-raised)] hover:bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs font-medium text-[var(--hx-text-primary)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Reset to 30d Window
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Pipeline Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-[16px] bg-[var(--hx-surface)] border border-[var(--hx-border)]">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-[var(--hx-text-secondary)]">
          <span className="font-semibold text-[var(--hx-text-primary)]">
            End-to-End Routing Pipeline
          </span>
          <span className="text-[var(--hx-text-dim)]" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-[var(--hx-text-muted)]">
            {totalSignals} signal{totalSignals === 1 ? '' : 's'} in range
          </span>
          <span className="text-[var(--hx-text-dim)]" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-[var(--hx-accent-primary)]">
            {avgConfidencePercent}% avg match confidence
          </span>
          <span className="text-[var(--hx-text-dim)] hidden sm:inline" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-[var(--hx-success)] hidden sm:inline">
            {streamMetrics.policyEvaluations} reasoning gate checks
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            id="btn-toggle-flow-streams"
            onClick={() => setStreamsPaused((prev) => !prev)}
            className="h-8 px-3 rounded-lg bg-[var(--hx-surface-inset)] hover:bg-[var(--hx-surface-raised)] border border-[var(--hx-border)] text-xs font-medium text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title={streamsPaused ? 'Resume particle streams' : 'Pause particle streams'}
          >
            {streamsPaused ? (
              <Play className="w-3 h-3 text-[var(--hx-success)]" />
            ) : (
              <Pause className="w-3 h-3 text-[var(--hx-accent-primary)]" />
            )}
            <span>{streamsPaused ? 'Resume Streams' : 'Pause Streams'}</span>
          </button>

          {latestSignalForReplay && (
            <button
              type="button"
              id="btn-replay-flow-packet"
              onClick={() => triggerPacketAnimation(latestSignalForReplay)}
              className="h-8 px-3 rounded-lg bg-[var(--hx-surface-raised)] hover:bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs font-medium text-[var(--hx-text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Zap className="w-3 h-3 text-[var(--hx-accent-primary)]" />
              <span>Trace Latest Signal</span>
            </button>
          )}
          <button
            type="button"
            id="btn-live-flow-send-webhook"
            onClick={() => onNavigateModule('integrations')}
            className="h-8 px-3 rounded-lg bg-[var(--hx-accent-primary-soft)] hover:opacity-90 border border-[var(--border-brand)] text-xs font-semibold text-[var(--hx-accent-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Send Test Alert</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Live Packet Inspection Banner (visible during packet traversal) */}
      {activePacket && packetPhase !== 'idle' && (
        <div
          id="flow-packet-banner"
          className="rounded-[16px] bg-[var(--hx-surface-raised)] border border-[var(--border-brand)] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0">
            <PlatformBrandIcon id={activePacket.sourceProvider} size="md" />
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-[var(--hx-accent-primary)]">
                  {packetPhase === 'inbound'
                    ? `1/3 Ingesting from ${activePacket.sourceLabel}`
                    : packetPhase === 'reasoning'
                    ? '2/3 Reasoning Core Evaluating Policies'
                    : `3/3 Routed → ${
                        LIVE_FLOW_OUTPUT_BUCKETS.find((b) => b.id === activePacket.outputBucket)?.label
                      }`}
                </span>
                <span className="text-[var(--hx-text-dim)]" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[var(--hx-text-muted)]">
                  <PlatformBrandGlyph
                    id={inferServicePlatformIcon(activePacket.service)}
                    className="w-3.5 h-3.5"
                  />
                  <span>{activePacket.service}</span>
                </span>
              </div>
              <div className="text-sm font-semibold text-[var(--hx-text-primary)] truncate">
                {activePacket.title}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs shrink-0">
            <div className="px-2.5 py-1.5 rounded-lg bg-[var(--hx-surface)] border border-[var(--hx-border)] font-mono tabular-nums">
              <span className="text-[var(--hx-text-dim)]">SOP: </span>
              <span className="text-[var(--hx-text-primary)] font-medium">{activePacket.matchedSopTitle}</span>
            </div>
            <div className="px-2.5 py-1.5 rounded-lg bg-[var(--hx-surface)] border border-[var(--hx-border)] font-mono tabular-nums">
              <span className="text-[var(--hx-text-dim)]">Conf: </span>
              <span className="text-[var(--hx-accent-primary)] font-semibold">{activePacket.confidencePercent}%</span>
            </div>
            <RiskBadge risk={activePacket.riskLevel} />
          </div>
        </div>
      )}

      {/* Desktop / Tablet Animated Node-and-Connector Diagram */}
      <div
        id="decision-live-flow-canvas"
        className="hidden lg:block relative rounded-[20px] bg-[var(--hx-surface)] border border-[var(--hx-border)] p-5 overflow-hidden"
        style={{ boxShadow: 'var(--hx-shadow-card)' }}
      >
        {/* Subtle Telemetry Velocity Summary Bar */}
        <div className="grid grid-cols-12 gap-4 pb-3.5 mb-2 border-b border-[var(--hx-border)] items-center text-xs">
          <div className="col-span-3 flex items-center justify-between gap-2 font-semibold text-[var(--hx-text-muted)]">
            <span>Signal Sources (6 Platforms)</span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--hx-accent-primary)]">
              {streamMetrics.activeSources}/6 active
            </span>
          </div>
          <div className="col-span-6 flex items-center justify-center gap-3 text-[11px] font-mono tabular-nums text-[var(--hx-text-muted)]">
            <span className="font-sans text-xs font-semibold text-[var(--hx-text-primary)]">
              Reasoning &amp; Policy Core
            </span>
            <span className="text-[var(--hx-text-dim)]" aria-hidden="true">·</span>
            <span>Particle velocity &amp; density reflect real share</span>
          </div>
          <div className="col-span-3 flex items-center justify-between gap-2 font-semibold text-[var(--hx-text-muted)]">
            <span className="font-mono text-[11px] tabular-nums text-[var(--hx-success)]">
              {streamMetrics.autoSharePct}% auto
            </span>
            <span>Governed Outcomes</span>
          </div>
        </div>

        <div className="relative h-[470px] w-full">
          {/* Center SVG Connector Mesh + Multi-Particle Velocity Streams + Hero Signal Packet */}
          <svg
            viewBox="0 0 1000 470"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              <filter id="hx-packet-glow" x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>

              <filter id="hx-particle-soft" x="-80%" y="-80%" width="260%" height="260%">
                <feGaussianBlur stdDeviation="2.4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>

              {/* Inbound platform gradients fading smoothly into Reasoning Core cyan */}
              {LIVE_FLOW_INPUT_SOURCES.map((src) => (
                <linearGradient
                  key={`grad-in-${src.id}`}
                  id={`hx-grad-in-${src.id}`}
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="0%"
                >
                  <stop offset="0%" stopColor={PLATFORM_ICON_STYLE[src.id].accent} stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#18B8E6" stopOpacity="0.9" />
                </linearGradient>
              ))}

              {/* Outbound Core -> bucket semantic gradients */}
              {LIVE_FLOW_OUTPUT_BUCKETS.map((bucket) => (
                <linearGradient
                  key={`grad-out-${bucket.id}`}
                  id={`hx-grad-out-${bucket.id}`}
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="0%"
                >
                  <stop offset="0%" stopColor="#18B8E6" stopOpacity="0.85" />
                  <stop offset="100%" stopColor={OUTPUT_BUCKET_STYLE[bucket.id].accentColor} stopOpacity="0.92" />
                </linearGradient>
              ))}
            </defs>

            {/* Left -> Core Curves (Ambient Halo + Proportional Conduit) */}
            {LIVE_FLOW_INPUT_SOURCES.map((src) => {
              const pathD = buildInboundPath(src.id);
              const cfg = streamMetrics.inboundConfig[src.id];
              const hasTraffic = cfg && cfg.count > 0;
              const isPacketPath = activePacket?.sourceProvider === src.id && packetPhase !== 'idle';
              const shareWidth = hasTraffic ? 1.5 + cfg.share * 3.0 : 1.1;

              return (
                <g key={`in-group-${src.id}`}>
                  {hasTraffic && (
                    <path
                      d={pathD}
                      fill="none"
                      stroke={cfg.color}
                      strokeOpacity={isPacketPath ? 0.28 : 0.12}
                      strokeWidth={shareWidth + 5}
                      strokeLinecap="round"
                    />
                  )}
                  <path
                    ref={(el) => {
                      inboundPathRefs.current[src.id] = el;
                    }}
                    d={pathD}
                    fill="none"
                    stroke={hasTraffic ? `url(#hx-grad-in-${src.id})` : 'var(--hx-border)'}
                    strokeOpacity={isPacketPath ? 0.95 : hasTraffic ? 0.45 + cfg.share * 0.35 : 0.7}
                    strokeWidth={isPacketPath ? Math.max(3, shareWidth) : shareWidth}
                    strokeDasharray={hasTraffic ? undefined : '4 5'}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}

            {/* Core -> Right Curves (Ambient Halo + Proportional Conduit) */}
            {LIVE_FLOW_OUTPUT_BUCKETS.map((bucket) => {
              const pathD = buildOutboundPath(bucket.id);
              const cfg = streamMetrics.outboundConfig[bucket.id];
              const hasTraffic = cfg && cfg.count > 0;
              const isPacketPath = activePacket?.outputBucket === bucket.id && packetPhase === 'outbound';
              const shareWidth = hasTraffic ? 1.5 + cfg.share * 3.2 : 1.1;

              return (
                <g key={`out-group-${bucket.id}`}>
                  {hasTraffic && (
                    <path
                      d={pathD}
                      fill="none"
                      stroke={cfg.color}
                      strokeOpacity={isPacketPath ? 0.32 : 0.13}
                      strokeWidth={shareWidth + 5}
                      strokeLinecap="round"
                    />
                  )}
                  <path
                    ref={(el) => {
                      outboundPathRefs.current[bucket.id] = el;
                    }}
                    d={pathD}
                    fill="none"
                    stroke={hasTraffic ? `url(#hx-grad-out-${bucket.id})` : 'var(--hx-border)'}
                    strokeOpacity={isPacketPath ? 0.98 : hasTraffic ? 0.48 + cfg.share * 0.38 : 0.7}
                    strokeWidth={isPacketPath ? Math.max(3.2, shareWidth) : shareWidth}
                    strokeDasharray={hasTraffic ? undefined : '4 5'}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}

            {/* Reasoning Core Ambient Telemetry Field & Orbitals */}
            <g transform={`translate(${CORE_X}, ${CORE_Y})`} opacity={packetPhase === 'reasoning' ? 0.95 : 0.55}>
              <circle
                r="142"
                fill="none"
                stroke="#18B8E6"
                strokeOpacity="0.16"
                strokeWidth="1"
                strokeDasharray="6 10"
              >
                {!streamsPaused && (
                  <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from="0"
                    to="360"
                    dur="28s"
                    repeatCount="indefinite"
                  />
                )}
              </circle>
              <circle
                r="158"
                fill="none"
                stroke="#2DD4BF"
                strokeOpacity="0.12"
                strokeWidth="1"
                strokeDasharray="3 14"
              >
                {!streamsPaused && (
                  <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from="360"
                    to="0"
                    dur="36s"
                    repeatCount="indefinite"
                  />
                )}
              </circle>
            </g>

            {/* Multi-Particle Velocity Streams on Inbound Curves */}
            <g id="flow-inbound-particles" filter="url(#hx-particle-soft)">
              {LIVE_FLOW_INPUT_SOURCES.map((src) => {
                const cfg = streamMetrics.inboundConfig[src.id];
                if (!cfg || cfg.particleCount === 0) return null;
                return Array.from({ length: cfg.particleCount }).map((_, idx) => {
                  const key = `in-${src.id}-${idx}`;
                  return (
                    <g
                      key={key}
                      ref={(el) => {
                        particleRefs.current[key] = el;
                      }}
                      opacity="0"
                    >
                      <circle cx={LEFT_X} cy={INPUT_NODE_Y[src.id]} r="5.2" fill={cfg.color} opacity="0.28" />
                      <circle cx={LEFT_X} cy={INPUT_NODE_Y[src.id]} r="2.7" fill="#FFFFFF" stroke={cfg.color} strokeWidth="1.2" />
                      <circle cx={LEFT_X} cy={INPUT_NODE_Y[src.id]} r="2.0" fill={cfg.color} opacity="0.72" />
                      <circle cx={LEFT_X} cy={INPUT_NODE_Y[src.id]} r="1.4" fill={cfg.color} opacity="0.38" />
                    </g>
                  );
                });
              })}
            </g>

            {/* Multi-Particle Velocity Streams on Outbound Curves */}
            <g id="flow-outbound-particles" filter="url(#hx-particle-soft)">
              {LIVE_FLOW_OUTPUT_BUCKETS.map((bucket) => {
                const cfg = streamMetrics.outboundConfig[bucket.id];
                if (!cfg || cfg.particleCount === 0) return null;
                return Array.from({ length: cfg.particleCount }).map((_, idx) => {
                  const key = `out-${bucket.id}-${idx}`;
                  return (
                    <g
                      key={key}
                      ref={(el) => {
                        particleRefs.current[key] = el;
                      }}
                      opacity="0"
                    >
                      <circle cx={CORE_X} cy={CORE_Y} r="5.5" fill={cfg.color} opacity="0.3" />
                      <circle cx={CORE_X} cy={CORE_Y} r="2.9" fill="#FFFFFF" stroke={cfg.color} strokeWidth="1.3" />
                      <circle cx={CORE_X} cy={CORE_Y} r="2.1" fill={cfg.color} opacity="0.75" />
                      <circle cx={CORE_X} cy={CORE_Y} r="1.4" fill={cfg.color} opacity="0.4" />
                    </g>
                  );
                });
              })}
            </g>

            {/* Triggered Hero Signal Packet Comet (live webhook arrival / Trace Latest Signal) */}
            {activePacket && packetPhase !== 'idle' && packetPoints && (
              <g id="flow-active-packet-orb" filter="url(#hx-packet-glow)">
                {(() => {
                  const color =
                    packetPhase === 'outbound'
                      ? OUTPUT_BUCKET_STYLE[activePacket.outputBucket].accentColor
                      : PLATFORM_ICON_STYLE[activePacket.sourceProvider].accent;
                  return (
                    <>
                      <circle cx={packetPoints.tail2.x} cy={packetPoints.tail2.y} r="3" fill={color} opacity="0.35" />
                      <circle cx={packetPoints.tail1.x} cy={packetPoints.tail1.y} r="4.5" fill={color} opacity="0.6" />
                      <circle cx={packetPoints.head.x} cy={packetPoints.head.y} r="13" fill={color} opacity="0.26" />
                      <circle
                        cx={packetPoints.head.x}
                        cy={packetPoints.head.y}
                        r="6.5"
                        fill={color}
                        stroke="#FFFFFF"
                        strokeWidth="1.8"
                      />
                    </>
                  );
                })()}
              </g>
            )}
          </svg>

          {/* Left Column: 6 Live Integration Input Nodes with Real Platform Icons */}
          <div className="absolute left-0 top-0 bottom-0 w-[26.5%] flex flex-col justify-between py-1 z-10">
            {LIVE_FLOW_INPUT_SOURCES.map((src) => {
              const count = inputCounts[src.id] || 0;
              const isSelected = selectedNode?.type === 'input' && selectedNode.source === src.id;
              const isActivePacketSource =
                activePacket?.sourceProvider === src.id && packetPhase !== 'idle';
              const sharePct = totalSignals > 0 ? Math.round((count / totalSignals) * 100) : 0;

              return (
                <button
                  key={src.id}
                  id={`flow-input-${src.id}`}
                  type="button"
                  onClick={() =>
                    setSelectedNode((prev) =>
                      prev?.type === 'input' && prev.source === src.id
                        ? null
                        : { type: 'input', source: src.id }
                    )
                  }
                  className={`w-full h-[64px] px-3 rounded-[14px] border text-left flex items-center justify-between gap-2.5 transition-all cursor-pointer ${
                    isSelected || isActivePacketSource
                      ? 'bg-[var(--hx-surface-raised)] border-[var(--border-brand)] ring-1 ring-[var(--hx-accent-primary)]/40'
                      : 'bg-[var(--hx-surface-inset)] border-[var(--hx-border)] hover:border-[var(--hx-border-strong)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlatformBrandIcon id={src.id} size="md" />
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[var(--hx-text-primary)] truncate">
                        {src.label}
                      </div>
                      <div className="text-[11px] text-[var(--hx-text-muted)] truncate">
                        {src.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-base font-mono font-bold tabular-nums leading-tight ${
                        count > 0 ? 'text-[var(--hx-accent-primary)]' : 'text-[var(--hx-text-dim)]'
                      }`}
                    >
                      {count}
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-[var(--hx-text-dim)]">
                      {count > 0 ? `${sharePct}% flow` : 'idle'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Center Node: Glowing Reasoning Core + Covered Service Fabric */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[268px] z-20 flex flex-col items-center gap-3">
            <button
              id="flow-reasoning-core"
              type="button"
              onClick={() =>
                setSelectedNode((prev) => (prev?.type === 'core' ? null : { type: 'core' }))
              }
              className={`w-full p-5 rounded-[22px] border text-center transition-all cursor-pointer relative ${
                selectedNode?.type === 'core' || packetPhase === 'reasoning'
                  ? 'bg-[var(--hx-surface-raised)] border-[var(--hx-accent-primary)] shadow-[0_0_42px_-6px_rgba(24,184,230,0.62)]'
                  : 'bg-[var(--hx-surface-raised)] border-[var(--border-brand)] hover:border-[var(--hx-accent-primary)] shadow-[0_0_28px_-10px_rgba(24,184,230,0.38)]'
              }`}
            >
              <div className="w-11 h-11 rounded-2xl bg-[var(--hx-accent-primary-soft)] border border-[var(--border-brand)] flex items-center justify-center mx-auto mb-2.5">
                <Cpu className="w-5 h-5 text-[var(--hx-accent-primary)]" />
              </div>
              <div className="text-sm font-bold text-[var(--hx-text-primary)] tracking-tight">
                Reasoning Core
              </div>
              <p className="text-[11px] text-[var(--hx-text-muted)] mt-1">
                SOP Matching · Confidence Gate · Blast-Radius Guard
              </p>

              {/* Supported Infrastructure Services Strip */}
              <div className="mt-3 pt-2.5 border-t border-[var(--hx-border)] flex flex-wrap items-center justify-center gap-1.5">
                {(['rds_postgres', 'kubernetes', 'ingress', 'storage_san', 'ai_model'] as const).map(
                  (svcId) => (
                    <span
                      key={svcId}
                      title={PLATFORM_ICON_STYLE[svcId].label}
                      className="h-6 px-1.5 rounded-md bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] inline-flex items-center justify-center gap-1"
                    >
                      <PlatformBrandGlyph id={svcId} className="w-3.5 h-3.5" />
                    </span>
                  )
                )}
              </div>

              <div className="mt-2.5 pt-2.5 border-t border-[var(--hx-border)] grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                <div>
                  <div className="text-[10px] text-[var(--hx-text-dim)]">Policies</div>
                  <div className="font-semibold text-[var(--hx-text-primary)]">{policiesCount} active</div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--hx-text-dim)]">Kill-Switches</div>
                  <div
                    className={`font-semibold ${
                      activeKillSwitchCount > 0 ? 'text-[var(--hx-warning)]' : 'text-[var(--hx-success)]'
                    }`}
                  >
                    {activeKillSwitchCount > 0 ? `${activeKillSwitchCount} active` : 'All clear'}
                  </div>
                </div>
              </div>
            </button>

            {/* Reasoning Core Live Readout Popover while inspecting packet */}
            {activePacket && packetPhase === 'reasoning' && (
              <div
                id="flow-packet-readout"
                className="w-[294px] p-3.5 rounded-[14px] bg-[var(--hx-surface)] border border-[var(--border-brand)] shadow-2xl space-y-2 text-left"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--hx-accent-primary)]">
                  <span>Evaluating Matched SOP</span>
                  <span className="font-mono tabular-nums">{activePacket.confidencePercent}%</span>
                </div>
                <div className="text-xs font-semibold text-[var(--hx-text-primary)] leading-snug">
                  {activePacket.matchedSopTitle}
                </div>
                <div className="flex items-center justify-between text-[11px] text-[var(--hx-text-muted)]">
                  <span>Risk: {activePacket.riskLevel.toUpperCase()}</span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <PlatformBrandGlyph
                      id={inferServicePlatformIcon(activePacket.service)}
                      className="w-3 h-3"
                    />
                    <span>{activePacket.service}</span>
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: 4 Output Bucket Nodes */}
          <div className="absolute right-0 top-[26px] bottom-[26px] w-[26.5%] flex flex-col justify-between z-10">
            {LIVE_FLOW_OUTPUT_BUCKETS.map((bucket) => {
              const count = outputCounts[bucket.id] || 0;
              const style = OUTPUT_BUCKET_STYLE[bucket.id];
              const BucketIcon = style.icon;
              const isSelected = selectedNode?.type === 'output' && selectedNode.bucket === bucket.id;
              const isActiveTarget =
                activePacket?.outputBucket === bucket.id && packetPhase === 'outbound';
              const sharePct = totalSignals > 0 ? Math.round((count / totalSignals) * 100) : 0;

              return (
                <button
                  key={bucket.id}
                  id={`flow-output-${bucket.id}`}
                  type="button"
                  onClick={() =>
                    setSelectedNode((prev) =>
                      prev?.type === 'output' && prev.bucket === bucket.id
                        ? null
                        : { type: 'output', bucket: bucket.id }
                    )
                  }
                  className={`w-full h-[90px] px-3.5 rounded-[16px] border text-left flex items-center justify-between gap-2.5 transition-all cursor-pointer ${
                    isSelected || isActiveTarget
                      ? 'bg-[var(--hx-surface-raised)] border-[var(--border-brand)] ring-1 ring-[var(--hx-accent-primary)]/40'
                      : 'bg-[var(--hx-surface-inset)] border-[var(--hx-border)] hover:border-[var(--hx-border-strong)]'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className={`w-8 h-8 rounded-lg ${style.bgClass} border ${style.borderClass} flex items-center justify-center shrink-0 mt-0.5`}>
                      <BucketIcon className={`w-4 h-4 ${style.textClass}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[var(--hx-text-primary)] truncate">
                        {bucket.label}
                      </div>
                      <div className="text-[11px] text-[var(--hx-text-muted)] truncate flex items-center gap-1.5 mt-0.5">
                        {style.downstreamIcon && (
                          <PlatformBrandGlyph id={style.downstreamIcon} className="w-3 h-3 shrink-0" />
                        )}
                        <span className="truncate">{style.downstreamTag}</span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-lg font-mono font-bold tabular-nums leading-tight ${style.textClass}`}>
                      {count}
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-[var(--hx-text-dim)]">
                      {sharePct}%
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Responsive Tablet / Mobile Pipeline View */}
      <div className="lg:hidden space-y-4">
        <div className="rounded-[18px] bg-[var(--hx-surface)] border border-[var(--hx-border)] p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--hx-text-muted)]">
            <span>1. Signal Sources (6 Platforms)</span>
            <span className="font-mono text-[var(--hx-accent-primary)]">{streamMetrics.activeSources}/6 active</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {LIVE_FLOW_INPUT_SOURCES.map((src) => {
              const count = inputCounts[src.id] || 0;
              return (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => setSelectedNode({ type: 'input', source: src.id })}
                  className="p-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] flex items-center justify-between gap-2.5 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlatformBrandIcon id={src.id} size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--hx-text-primary)] truncate">{src.label}</div>
                      <div className="text-[11px] text-[var(--hx-text-muted)] truncate">{src.subtitle}</div>
                    </div>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-sm text-[var(--hx-accent-primary)] shrink-0">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSelectedNode({ type: 'core' })}
          className="w-full rounded-[18px] bg-[var(--hx-surface-raised)] border border-[var(--border-brand)] p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Cpu className="w-5 h-5 text-[var(--hx-accent-primary)] shrink-0" />
            <div>
              <div className="text-sm font-semibold text-[var(--hx-text-primary)]">2. Reasoning Core</div>
              <div className="text-xs text-[var(--hx-text-muted)]">
                {policiesCount} policies · {avgConfidencePercent}% avg confidence
              </div>
            </div>
          </div>
          <span className="text-xs text-[var(--hx-accent-primary)] font-medium shrink-0">Inspect</span>
        </button>

        <div className="rounded-[18px] bg-[var(--hx-surface)] border border-[var(--hx-border)] p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--hx-text-muted)]">
            <span>3. Governed Routing Outcomes</span>
            <span className="font-mono text-[var(--hx-success)]">{streamMetrics.autoSharePct}% auto</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {LIVE_FLOW_OUTPUT_BUCKETS.map((bucket) => {
              const count = outputCounts[bucket.id] || 0;
              const style = OUTPUT_BUCKET_STYLE[bucket.id];
              const BucketIcon = style.icon;
              return (
                <button
                  key={bucket.id}
                  type="button"
                  onClick={() => setSelectedNode({ type: 'output', bucket: bucket.id })}
                  className="p-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <BucketIcon className={`w-4 h-4 shrink-0 ${style.textClass}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--hx-text-primary)] truncate">
                        {bucket.label}
                      </div>
                      {style.downstreamIcon && (
                        <div className="text-[10px] text-[var(--hx-text-muted)] flex items-center gap-1 mt-0.5">
                          <PlatformBrandGlyph id={style.downstreamIcon} className="w-3 h-3 shrink-0" />
                          <span className="truncate">{style.downstreamTag}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <span className={`font-mono font-bold tabular-nums text-sm ${style.textClass}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive Node Drill-Down Panel */}
      {selectedNode ? (
        <div
          id="flow-drilldown-panel"
          className="rounded-[20px] bg-[var(--hx-surface)] border border-[var(--hx-border-strong)] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hx-border)] pb-3">
            <div className="flex items-center gap-2.5">
              {selectedNode.type === 'input' && (
                <PlatformBrandIcon id={selectedNode.source} size="md" />
              )}
              <div>
                <h3 className="text-sm font-semibold text-[var(--hx-text-primary)]">{drillDownTitle}</h3>
                <p className="text-xs text-[var(--hx-text-muted)] font-mono tabular-nums mt-0.5">
                  {drillDownSignals.length} matching item{drillDownSignals.length === 1 ? '' : 's'} — click any record to open its full incident context
                </p>
              </div>
            </div>
            <button
              type="button"
              id="btn-close-flow-drilldown"
              onClick={() => setSelectedNode(null)}
              className="h-8 px-3 rounded-lg bg-[var(--hx-surface-raised)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>

          {drillDownSignals.length === 0 ? (
            <div className="py-8 text-center text-sm text-[var(--hx-text-muted)]">
              No routed signals for this node in the selected time range.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {drillDownSignals.map((sig) => {
                const bucketMeta = LIVE_FLOW_OUTPUT_BUCKETS.find((b) => b.id === sig.outputBucket);
                const style = OUTPUT_BUCKET_STYLE[sig.outputBucket];
                const serviceIconId = inferServicePlatformIcon(sig.service, sig.layer);
                return (
                  <div
                    key={sig.id}
                    className="p-3.5 rounded-[14px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] hover:border-[var(--hx-border-strong)] transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <SeverityBadge severity={sig.severity} />
                        <span className="inline-flex items-center gap-1.5 font-mono text-[var(--hx-accent-primary)]">
                          <PlatformBrandGlyph id={sig.sourceProvider} className="w-3.5 h-3.5" />
                          <span>{sig.sourceLabel}</span>
                        </span>
                        <span className="text-[var(--hx-text-dim)]" aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1.5 font-mono text-[var(--hx-text-secondary)]">
                          <PlatformBrandGlyph id={serviceIconId} className="w-3.5 h-3.5" />
                          <span>{sig.service}</span>
                        </span>
                        <span className="text-[var(--hx-text-dim)]" aria-hidden="true">·</span>
                        <span className={`font-medium ${style.textClass}`}>{bucketMeta?.label}</span>
                      </div>
                      <div className="text-sm font-semibold text-[var(--hx-text-primary)] truncate">
                        {sig.title}
                      </div>
                      <p className="text-xs text-[var(--hx-text-muted)] leading-relaxed">
                        {sig.outputReason}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-[var(--hx-text-dim)]">
                        <span>SOP: {sig.matchedSopTitle}</span>
                        <span aria-hidden="true">·</span>
                        <span>{sig.confidencePercent}% confidence</span>
                        <span aria-hidden="true">·</span>
                        <span>Risk: {sig.riskLevel}</span>
                        {sig.estimatedCostSavedUSD > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[var(--hx-success)]">
                              Saved {sig.mttrSavedMin}m ({formatUSD(sig.estimatedCostSavedUSD)})
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(sig.detectedTimestamp).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenIncident(sig.correlatedIncidentId || sig.id)}
                        className="h-9 px-3 rounded-lg bg-[var(--hx-surface-raised)] hover:bg-[var(--hx-surface)] border border-[var(--hx-border-strong)] text-xs font-medium text-[var(--hx-text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <span>Open Incident</span>
                        <ExternalLink className="w-3 h-3 text-[var(--hx-accent-primary)]" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="px-4 py-3 rounded-[14px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--hx-text-muted)]">
          <span className="flex items-center gap-2">
            <Activity className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
            <span>
              Click any platform source, Reasoning Core, or outcome bucket to inspect live correlated signals and jump directly to full incident context.
            </span>
          </span>
        </div>
      )}
    </div>
  );
};
