import React, { useEffect, useState } from 'react';
import { ArrowRight, Pause, Play, Radio, Sparkles } from 'lucide-react';
import type { ProductShowcaseTab } from './InteractiveModuleExplorer';

export type WorkflowStageId =
  | 'sources'
  | 'stream'
  | 'lake'
  | 'correlation'
  | 'topology'
  | 'ai_router'
  | 'remediation'
  | 'serve'
  | 'consume'
  | 'monitor'
  | 'operator';

interface StageMeta {
  id: WorkflowStageId;
  order: number;
  name: string;
  badge: string;
  accentHex: string;
  accentText: string;
  summary: string;
  metricA: { label: string; value: string };
  metricB: { label: string; value: string };
  targetTab: ProductShowcaseTab;
}

const STAGE_META: Record<WorkflowStageId, StageMeta> = {
  sources: {
    id: 'sources',
    order: 1,
    name: 'Cloud & Telemetry Sources',
    badge: 'INGESTION',
    accentHex: '#F97316',
    accentText: 'text-orange-400',
    summary: 'Streams AWS RDS metrics, CloudWatch JSON events, OpenTelemetry traces, and SOP runbooks in real time.',
    metricA: { label: 'Sources', value: 'AWS · EKS · RDS' },
    metricB: { label: 'Event Rate', value: '2.4M evt/s' },
    targetTab: 'operations',
  },
  stream: {
    id: 'stream',
    order: 2,
    name: 'Alert Stream Ingestion',
    badge: 'STREAMING',
    accentHex: '#34D399',
    accentText: 'text-emerald-400',
    summary: 'Zero-loss event intake buffers burst alert storms and normalizes telemetry schemas under 20ms.',
    metricA: { label: 'Ingest Lag', value: '18 ms' },
    metricB: { label: 'Storm Buffer', value: '148 alerts/s' },
    targetTab: 'operations',
  },
  lake: {
    id: 'lake',
    order: 3,
    name: 'Telemetry Lake',
    badge: 'STORAGE',
    accentHex: '#38BDF8',
    accentText: 'text-sky-400',
    summary: 'Stores time-series metrics, historical incident fingerprints, and immutable compliance snapshots.',
    metricA: { label: 'Retention', value: '365 Days' },
    metricB: { label: 'Fingerprints', value: '14.2K' },
    targetTab: 'operations',
  },
  correlation: {
    id: 'correlation',
    order: 4,
    name: 'Correlation Pipeline',
    badge: 'DEDUP & CLUSTER',
    accentHex: '#38BDF8',
    accentText: 'text-sky-400',
    summary: 'Validates signals, sweeps duplicate noise, standardizes labels, and clusters root-cause incidents.',
    metricA: { label: 'Noise Cut', value: '97.9%' },
    metricB: { label: 'Cluster Time', value: '1.4 sec' },
    targetTab: 'operations',
  },
  topology: {
    id: 'topology',
    order: 5,
    name: 'Topology & Context',
    badge: 'BLAST RADIUS',
    accentHex: '#818CF8',
    accentText: 'text-indigo-400',
    summary: 'Extracts live service dependencies, calculates blast radius, and binds matching enterprise SOP context.',
    metricA: { label: 'Graph Nodes', value: '48 Services' },
    metricB: { label: 'Context Cut', value: '76% tokens' },
    targetTab: 'ai_knowledge',
  },
  ai_router: {
    id: 'ai_router',
    order: 6,
    name: 'AI Router & Reasoning',
    badge: 'SLM + LLM CORE',
    accentHex: '#F59E0B',
    accentText: 'text-amber-400',
    summary: 'Triages complexity, routes routine faults to fast SLMs, matches approved SOPs, and verifies hypotheses.',
    metricA: { label: 'RCA Accuracy', value: '98.4%' },
    metricB: { label: 'SLM Latency', value: '420 ms' },
    targetTab: 'ai_knowledge',
  },
  remediation: {
    id: 'remediation',
    order: 7,
    name: 'Guarded Remediation',
    badge: 'SAFE EXECUTION',
    accentHex: '#F97316',
    accentText: 'text-orange-400',
    summary: 'Runs Shadow Mode dry-runs, enforces 15% canary container caps, and executes pinned rollback playbooks.',
    metricA: { label: 'Canary Cap', value: '15% Max' },
    metricB: { label: 'Rollback', value: '< 8 sec' },
    targetTab: 'operations',
  },
  serve: {
    id: 'serve',
    order: 8,
    name: 'Control Plane API',
    badge: 'PLAYBOOK GATEWAY',
    accentHex: '#22D3EE',
    accentText: 'text-cyan-400',
    summary: 'Serves role-gated remediation APIs, RBAC approval checkpoints, and automated Fix PR webhooks.',
    metricA: { label: 'API p95', value: '12 ms' },
    metricB: { label: 'RBAC Roles', value: '6 Enforced' },
    targetTab: 'governance',
  },
  consume: {
    id: 'consume',
    order: 9,
    name: 'Operator Console & ChatOps',
    badge: 'LIVE OPS',
    accentHex: '#38BDF8',
    accentText: 'text-sky-400',
    summary: 'Delivers live remediation streams to the Healix console, Slack/Teams threads, and PagerDuty.',
    metricA: { label: 'MTTR Drop', value: '82%' },
    metricB: { label: 'Channels', value: 'Web · Slack · PD' },
    targetTab: 'operations',
  },
  monitor: {
    id: 'monitor',
    order: 10,
    name: 'Immune Monitor & Audit',
    badge: 'GUARDRAILS',
    accentHex: '#22D3EE',
    accentText: 'text-cyan-400',
    summary: 'Verifies post-heal SLO health, tracks AI spend drift, and seals SHA-256 audit packs continuously.',
    metricA: { label: 'SLO Health', value: '99.98%' },
    metricB: { label: 'Evidence', value: 'SHA-256 Sealed' },
    targetTab: 'governance',
  },
  operator: {
    id: 'operator',
    order: 11,
    name: 'SRE Operator & Approver',
    badge: 'HUMAN-IN-LOOP',
    accentHex: '#60A5FA',
    accentText: 'text-blue-400',
    summary: 'Approves high-risk production actions, reviews Living SOP updates, and governs multi-tenant fleets.',
    metricA: { label: 'Sign-Off', value: 'Dual-Control' },
    metricB: { label: 'Compliance', value: 'SOC2 · ISO · DORA' },
    targetTab: 'governance',
  },
};

const TRACE_SEQUENCE: WorkflowStageId[] = [
  'sources',
  'stream',
  'lake',
  'correlation',
  'topology',
  'ai_router',
  'remediation',
  'serve',
  'consume',
  'monitor',
  'operator',
];

interface PlatformEcosystem3DProps {
  onExploreModules?: (tab: ProductShowcaseTab) => void;
}

interface AnimatedFlowPathProps {
  d: string;
  color: string;
  markerEnd?: string;
  markerStart?: string;
  isPlaying: boolean;
  isHighlighted?: boolean;
  packetDur?: number;
  packetDelay?: number;
  showPacket?: boolean;
  strokeWidth?: number;
  slow?: boolean;
}

const AnimatedFlowPath: React.FC<AnimatedFlowPathProps> = ({
  d,
  color,
  markerEnd,
  markerStart,
  isPlaying,
  isHighlighted = false,
  packetDur = 3.2,
  packetDelay = 0,
  showPacket = true,
  strokeWidth = 2.2,
  slow = false,
}) => {
  return (
    <g>
      {isHighlighted && (
        <path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth + 4}
          strokeOpacity={0.22}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={isHighlighted ? strokeWidth + 0.7 : strokeWidth}
        strokeDasharray="6 6"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity={isHighlighted ? 1 : 0.85}
        markerEnd={markerEnd}
        markerStart={markerStart}
        className={`${slow ? 'healix-flow-line-slow' : 'healix-flow-line'} ${
          !isPlaying ? 'healix-flow-line-paused' : ''
        }`}
      />
      {showPacket && isPlaying && (
        <circle r={isHighlighted ? 4.2 : 3.2} fill={color} filter="url(#wf-glow)">
          <animateMotion
            dur={`${packetDur}s`}
            begin={`${packetDelay}s`}
            repeatCount="indefinite"
            path={d}
          />
        </circle>
      )}
    </g>
  );
};

export const PlatformEcosystem3D: React.FC<PlatformEcosystem3DProps> = ({ onExploreModules }) => {
  const [activeStage, setActiveStage] = useState<WorkflowStageId>('ai_router');
  const [hoveredStage, setHoveredStage] = useState<WorkflowStageId | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [autoTrace, setAutoTrace] = useState(true);

  useEffect(() => {
    if (!isPlaying || !autoTrace) return;
    const timer = window.setInterval(() => {
      setActiveStage((prev) => {
        const idx = TRACE_SEQUENCE.indexOf(prev);
        return TRACE_SEQUENCE[(idx + 1) % TRACE_SEQUENCE.length];
      });
    }, 2600);
    return () => window.clearInterval(timer);
  }, [isPlaying, autoTrace]);

  const focusedStage = hoveredStage || activeStage;
  const meta = STAGE_META[focusedStage];

  const handleSelect = (id: WorkflowStageId) => {
    setActiveStage(id);
    setAutoTrace(false);
  };

  const boxClass = (id: WorkflowStageId) => {
    const isFocused = focusedStage === id;
    return {
      fill: isFocused ? 'rgba(15, 23, 42, 0.92)' : 'rgba(13, 16, 24, 0.78)',
      stroke: isFocused ? STAGE_META[id].accentHex : 'rgba(203, 213, 225, 0.34)',
      strokeWidth: isFocused ? 2 : 1.35,
      filter: isFocused ? 'url(#wf-box-glow)' : undefined,
    };
  };

  const isEdgeHot = (...stages: WorkflowStageId[]) => stages.includes(focusedStage);

  return (
    <div
      id="healix-live-workflow"
      className="w-full rounded-3xl bg-[#0B0D13] border border-white/[0.11] overflow-hidden shadow-[0_28px_90px_rgba(0,0,0,0.72)]"
    >
      {/* Compact Top Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-3 border-b border-white/[0.08] bg-[#0F121A]/90">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            {isPlaying && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                isPlaying ? 'bg-emerald-400' : 'bg-zinc-500'
              }`}
            />
          </span>
          <span className="text-xs sm:text-sm font-semibold text-white tracking-tight">
            Live Cloud Architecture Workflow
          </span>
          <div className="hidden lg:flex items-center gap-3 pl-3 ml-1 border-l border-white/[0.1] text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 border-t-2 border-dashed border-orange-500" />
              Pipeline
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 border-t-2 border-dashed border-sky-400" />
              Handoff
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 border-t-2 border-dashed border-cyan-400" />
              Monitor
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 border-t-2 border-dashed border-emerald-400" />
              SOP Loop
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setAutoTrace((prev) => !prev);
              if (!isPlaying) setIsPlaying(true);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              autoTrace && isPlaying
                ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
                : 'bg-white/[0.04] border-white/[0.1] text-zinc-300 hover:bg-white/[0.08]'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>{autoTrace && isPlaying ? 'Auto-Tracing' : 'Trace Flow'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            aria-label={isPlaying ? 'Pause workflow animation' : 'Play workflow animation'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.1] text-zinc-200 transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
        </div>
      </div>

      {/* Main Live Animated SVG Cloud Architecture Canvas */}
      <div className="relative w-full overflow-x-auto no-scrollbar bg-[#0A0C12]">
        <div
          className="absolute inset-0 pointer-events-none opacity-60"
          style={{
            backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />

        <div className="min-w-[820px] w-full px-3 sm:px-5 py-4 sm:py-6 relative z-10">
          <svg
            viewBox="0 0 1160 770"
            className="w-full h-auto block select-none"
            role="img"
            aria-label="Healix interactive animated cloud architecture and AIOps remediation workflow diagram"
          >
            <defs>
              {/* Arrowheads matching the exact color channels */}
              <marker id="arrow-orange" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#F97316" />
              </marker>
              <marker id="arrow-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#38BDF8" />
              </marker>
              <marker id="arrow-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#34D399" />
              </marker>
              <marker id="arrow-cyan" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#22D3EE" />
              </marker>
              <marker id="arrow-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#94A3B8" />
              </marker>

              {/* Soft glows for travelling packets and active stages */}
              <filter id="wf-glow" x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur stdDeviation="2.8" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <filter id="wf-box-glow" x="-15%" y="-15%" width="130%" height="130%">
                <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#38BDF8" floodOpacity="0.22" />
              </filter>

              <linearGradient id="lake-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#E0F2FE" />
                <stop offset="48%" stopColor="#93C5FD" />
                <stop offset="52%" stopColor="#60A5FA" />
                <stop offset="100%" stopColor="#2563EB" />
              </linearGradient>
              <linearGradient id="brain-left" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#F472B6" />
                <stop offset="100%" stopColor="#EC4899" />
              </linearGradient>
              <linearGradient id="box-gold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#B45309" />
              </linearGradient>
              <linearGradient id="rocket-body" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#E0F2FE" />
                <stop offset="100%" stopColor="#60A5FA" />
              </linearGradient>
              <clipPath id="lake-clip">
                <circle cx="348" cy="696" r="34" />
              </clipPath>
            </defs>

            {/* =================================================================
                ANIMATED CONNECTING FLOWS (EXACT COLOR-CODED ARCHITECTURE ROUTES)
                ================================================================= */}

            {/* 1. Orange: Cloud Sources -> Left Gutter -> Alert Stream */}
            <AnimatedFlowPath
              d="M 68 88 L 30 88 Q 22 88 22 96 L 22 698 Q 22 706 30 706 L 70 706"
              color="#F97316"
              markerEnd="url(#arrow-orange)"
              isPlaying={isPlaying}
              isHighlighted={isEdgeHot('sources', 'stream')}
              packetDur={4.6}
              packetDelay={0}
            />

            {/* 2. Orange: Alert Stream -> Telemetry Lake */}
            <AnimatedFlowPath
              d="M 176 706 L 304 706"
              color="#F97316"
              markerEnd="url(#arrow-orange)"
              isPlaying={isPlaying}
              isHighlighted={isEdgeHot('stream', 'lake')}
              packetDur={1.8}
              packetDelay={0.5}
            />

            {/* 3. Orange: Telemetry Lake -> Correlation Pipeline */}
            <AnimatedFlowPath
              d="M 348 656 Q 352 618 426 618 L 552 618"
              color="#F97316"
              markerEnd="url(#arrow-orange)"
              isPlaying={isPlaying}
              isHighlighted={isEdgeHot('lake', 'correlation')}
              packetDur={2.4}
              packetDelay={0.9}
            />

            {/* 4. Orange: Correlation Pipeline -> Topology & Context */}
            <AnimatedFlowPath
              d="M 818 598 L 818 584 Q 818 578 810 578 L 314 578"
              color="#F97316"
              markerEnd="url(#arrow-orange)"
              isPlaying={isPlaying}
              isHighlighted={isEdgeHot('correlation', 'topology')}
              packetDur={3.0}
              packetDelay={1.2}
            />

            {/* 5. Orange: Topology & Context -> AI Router & Reasoning */}
            <AnimatedFlowPath
              d="M 187 484 L 187 474 Q 187 468 195 468 L 360 468"
              color="#F97316"
              markerEnd="url(#arrow-orange)"
              isPlaying={isPlaying}
              isHighlighted={isEdgeHot('topology', 'ai_router')}
              packetDur={2.2}
              packetDelay={1.6}
            />

            {/* 6. Orange: AI Router & Reasoning -> Guarded Remediation */}
            <AnimatedFlowPath
              d="M 476 392 L 476 380 Q 476 374 468 374 L 314 374"
              color="#F97316"
              markerEnd="url(#arrow-orange)"
              isPlaying={isPlaying}
              isHighlighted={isEdgeHot('ai_router', 'remediation')}
              packetDur={2.2}
              packetDelay={2.0}
            />

            {/* 7. Orange: Guarded Remediation -> Control Plane (Serve) */}
            <AnimatedFlowPath
              d="M 306 278 L 402 278"
              color="#F97316"
              markerEnd="url(#arrow-orange)"
              isPlaying={isPlaying}
              isHighlighted={isEdgeHot('remediation', 'serve')}
              packetDur={1.6}
              packetDelay={2.4}
            />

            {/* 8. Orange: Control Plane (Serve) -> Operator Console (Consume) */}
            <AnimatedFlowPath
              d="M 636 278 L 732 278"
              color="#F97316"
              markerEnd="url(#arrow-orange)"
              isPlaying={isPlaying}
              isHighlighted={isEdgeHot('serve', 'consume')}
              packetDur={1.6}
              packetDelay={2.7}
            />

            {/* 9. Blue Bi-directional: Operator Console <-> SRE Operator */}
            <AnimatedFlowPath
              d="M 960 204 L 960 144"
              color="#38BDF8"
              markerStart="url(#arrow-blue)"
              markerEnd="url(#arrow-blue)"
              isPlaying={isPlaying}
              isHighlighted={isEdgeHot('consume', 'operator')}
              packetDur={2.0}
              packetDelay={0.3}
            />

            {/* 10. Emerald Green: Closed-Loop Living SOP Feedback (Console -> Cloud Sources) */}
            <AnimatedFlowPath
              d="M 822 210 L 822 192 Q 822 186 814 186 L 432 186 Q 424 186 424 180 L 424 166"
              color="#34D399"
              markerEnd="url(#arrow-green)"
              isPlaying={isPlaying}
              isHighlighted={isEdgeHot('consume', 'sources')}
              packetDur={3.6}
              packetDelay={0.7}
              slow
            />

            {/* 11. Cyan: Immune Monitor -> Control Plane (Live Telemetry Gate) */}
            <AnimatedFlowPath
              d="M 1016 426 L 1016 374 Q 1016 368 1008 368 L 531 368 Q 523 368 523 362 L 523 350"
              color="#22D3EE"
              markerEnd="url(#arrow-cyan)"
              isPlaying={isPlaying}
              isHighlighted={isEdgeHot('monitor', 'serve')}
              packetDur={3.4}
              packetDelay={1.1}
              slow
            />

            {/* 12. Slate Gray: Immune Monitor -> AI Router (Drift & Quality Guardrail) */}
            <AnimatedFlowPath
              d="M 966 468 L 892 468"
              color="#94A3B8"
              markerEnd="url(#arrow-slate)"
              isPlaying={isPlaying}
              isHighlighted={isEdgeHot('monitor', 'ai_router')}
              packetDur={2.1}
              packetDelay={0.4}
              slow
            />

            {/* 13. Slate Gray: Immune Monitor -> Topology & Context (Continuous Graph Sync) */}
            <AnimatedFlowPath
              d="M 1016 530 L 1016 554 Q 1016 562 1008 562 L 314 562"
              color="#94A3B8"
              markerEnd="url(#arrow-slate)"
              isPlaying={isPlaying}
              isHighlighted={isEdgeHot('monitor', 'topology')}
              packetDur={4.0}
              packetDelay={1.8}
              slow
            />

            {/* =================================================================
                GROUP 1: CLOUD & TELEMETRY SOURCES (TOP-LEFT)
                ================================================================= */}
            <g
              className="cursor-pointer"
              onClick={() => handleSelect('sources')}
              onMouseEnter={() => setHoveredStage('sources')}
              onMouseLeave={() => setHoveredStage(null)}
            >
              <rect
                x="68"
                y="20"
                width="690"
                height="142"
                rx="18"
                strokeDasharray="5 5"
                {...boxClass('sources')}
              />
              <text x="413" y="48" textAnchor="middle" fill="#F8FAFC" fontSize="18" fontWeight="600" letterSpacing="-0.01em">
                Cloud &amp; Telemetry Sources
              </text>

              {/* Icon 1a: Structured DB Cylinder (RDS / Aurora) */}
              <g transform="translate(120, 62)">
                <ellipse cx="32" cy="11" rx="24" ry="8.5" fill="#DDD6FE" stroke="#7C3AED" strokeWidth="1.5" />
                <path d="M 8 11 L 8 47 A 24 8.5 0 0 0 56 47 L 56 11" fill="#C4B5FD" stroke="#7C3AED" strokeWidth="1.5" />
                <path d="M 8 23 A 24 8.5 0 0 0 56 23" fill="none" stroke="#7C3AED" strokeWidth="1.4" />
                <path d="M 8 35 A 24 8.5 0 0 0 56 35" fill="none" stroke="#7C3AED" strokeWidth="1.4" />
                <text x="32" y="78" textAnchor="middle" fill="#CBD5E1" fontSize="12.5" fontWeight="500">
                  RDS / Cloud
                </text>
              </g>

              {/* Icon 1b: JSON Metrics Document */}
              <g transform="translate(262, 62)">
                <rect x="4" y="4" width="46" height="54" rx="6" fill="#F8FAFC" stroke="#475569" strokeWidth="1.5" />
                <rect x="9" y="10" width="36" height="42" rx="4" fill="#F59E0B" fillOpacity="0.2" stroke="#D97706" strokeWidth="1.6" />
                <text x="27" y="36" textAnchor="middle" fill="#D97706" fontSize="17" fontWeight="700" fontFamily="monospace">
                  &#123;;&#125;
                </text>
                {/* Paired XML/OTel Badge */}
                <g transform="translate(60, 0)">
                  <path d="M 4 4 L 36 4 L 50 18 L 50 58 L 4 58 Z" fill="#F8FAFC" stroke="#475569" strokeWidth="1.5" />
                  <path d="M 36 4 L 36 18 L 50 18" fill="#CBD5E1" stroke="#475569" strokeWidth="1.3" />
                  <rect x="8" y="25" width="38" height="17" rx="3" fill="#0284C7" />
                  <text x="27" y="37" textAnchor="middle" fill="#FFFFFF" fontSize="10.5" fontWeight="700" fontFamily="monospace">
                    OTEL
                  </text>
                </g>
                {/* Paired Metrics/CSV Badge */}
                <g transform="translate(120, 0)">
                  <path d="M 4 4 L 36 4 L 50 18 L 50 58 L 4 58 Z" fill="#EDE9FE" stroke="#6D28D9" strokeWidth="1.5" />
                  <path d="M 36 4 L 36 18 L 50 18" fill="#C4B5FD" stroke="#6D28D9" strokeWidth="1.3" />
                  <rect x="10" y="22" width="40" height="17" rx="3" fill="#38BDF8" />
                  <text x="30" y="34" textAnchor="middle" fill="#0F172A" fontSize="10.5" fontWeight="800" fontFamily="monospace">
                    PROM
                  </text>
                  <line x1="10" y1="48" x2="42" y2="48" stroke="#7C3AED" strokeWidth="2.5" strokeDasharray="3 3" />
                </g>
                <text x="86" y="78" textAnchor="middle" fill="#CBD5E1" fontSize="12.5" fontWeight="500">
                  Metrics &amp; Traces
                </text>
              </g>

              {/* Icon 1c: Logs & SOP Docs + Alert Envelope */}
              <g transform="translate(556, 62)">
                <path d="M 4 4 L 34 4 L 48 18 L 48 56 L 4 56 Z" fill="#F1F5F9" stroke="#64748B" strokeWidth="1.5" />
                <path d="M 34 4 L 34 18 L 48 18" fill="#FDBA74" stroke="#64748B" strokeWidth="1.3" />
                <rect x="9" y="24" width="36" height="17" rx="3" fill="#3B82F6" />
                <text x="27" y="36" textAnchor="middle" fill="#FFFFFF" fontSize="10.5" fontWeight="700" fontFamily="monospace">
                  SOP
                </text>
                <g transform="translate(58, 12)">
                  <rect x="0" y="0" width="66" height="44" rx="5" fill="#DDD6FE" stroke="#7C3AED" strokeWidth="1.5" />
                  <path d="M 2 3 L 33 25 L 64 3" fill="none" stroke="#6D28D9" strokeWidth="1.8" strokeLinejoin="round" />
                </g>
                <text x="64" y="78" textAnchor="middle" fill="#CBD5E1" fontSize="12.5" fontWeight="500">
                  Logs &amp; SOPs
                </text>
              </g>
            </g>

            {/* =================================================================
                STANDALONE NODE: SRE OPERATOR (TOP-RIGHT)
                ================================================================= */}
            <g
              className="cursor-pointer"
              onClick={() => handleSelect('operator')}
              onMouseEnter={() => setHoveredStage('operator')}
              onMouseLeave={() => setHoveredStage(null)}
            >
              {focusedStage === 'operator' && (
                <circle cx="960" cy="84" r="52" fill="rgba(56,189,248,0.12)" stroke="#38BDF8" strokeDasharray="4 4" strokeWidth="1.5" />
              )}
              <g transform="translate(928, 42)">
                {/* Hair */}
                <path d="M 16 24 C 16 8, 48 8, 48 24 C 48 17, 42 13, 32 13 C 22 13, 16 17, 16 24 Z" fill="#475569" />
                {/* Face */}
                <circle cx="32" cy="27" r="14" fill="#FDBA74" />
                {/* Neck */}
                <rect x="27" y="39" width="10" height="8" rx="3" fill="#FB923C" />
                {/* Shoulders / Shirt */}
                <path d="M 6 66 C 6 50, 20 45, 32 45 C 44 45, 58 50, 58 66 Z" fill="#38BDF8" />
                {/* Subtle ops collar */}
                <path d="M 24 45 L 32 54 L 40 45" fill="none" stroke="#0369A1" strokeWidth="2" />
              </g>
              <text x="1032" y="88" textAnchor="middle" fill="#F8FAFC" fontSize="17" fontWeight="600">
                SRE User
              </text>
              <text x="1032" y="108" textAnchor="middle" fill="#94A3B8" fontSize="11.5" fontFamily="monospace">
                Approver
              </text>
            </g>

            {/* =================================================================
                GROUP 2: GUARDED REMEDIATION (UPPER-LEFT VERTICAL STACK)
                ================================================================= */}
            <g
              className="cursor-pointer"
              onClick={() => handleSelect('remediation')}
              onMouseEnter={() => setHoveredStage('remediation')}
              onMouseLeave={() => setHoveredStage(null)}
            >
              <rect
                x="68"
                y="196"
                width="238"
                height="256"
                rx="18"
                strokeDasharray="5 5"
                {...boxClass('remediation')}
              />
              <text x="187" y="222" textAnchor="middle" fill="#F8FAFC" fontSize="17" fontWeight="600">
                Guarded Remediation
              </text>

              {/* Internal Blue Upward Handoffs (Dry-Run -> Canary -> Execute) */}
              <AnimatedFlowPath
                d="M 216 402 L 244 402 Q 250 402 250 396 L 250 338 Q 250 332 244 332 L 222 332"
                color="#38BDF8"
                markerEnd="url(#arrow-blue)"
                isPlaying={isPlaying}
                isHighlighted={focusedStage === 'remediation'}
                showPacket={false}
                strokeWidth={1.8}
              />
              <AnimatedFlowPath
                d="M 222 320 L 244 320 Q 250 320 250 314 L 250 264 Q 250 258 244 258 L 216 258"
                color="#38BDF8"
                markerEnd="url(#arrow-blue)"
                isPlaying={isPlaying}
                isHighlighted={focusedStage === 'remediation'}
                showPacket={false}
                strokeWidth={1.8}
              />

              {/* Top Sub-Icon: Rocket (Execute) */}
              <g transform="translate(132, 232)">
                <path d="M 38 6 C 48 6, 52 14, 46 24 L 28 42 L 16 30 L 34 12 C 36 10, 38 6, 38 6 Z" fill="url(#rocket-body)" stroke="#2563EB" strokeWidth="1.5" />
                <circle cx="34" cy="22" r="4.5" fill="#1E3A8A" stroke="#BAE6FD" strokeWidth="1.4" />
                <path d="M 18 28 L 8 30 L 14 38 Z" fill="#EF4444" />
                <path d="M 28 40 L 30 50 L 20 44 Z" fill="#EF4444" />
                <path d="M 15 39 C 10 43, 9 48, 12 49 C 15 50, 19 46, 21 43 Z" fill="#F97316" />
                <text x="32" y="61" textAnchor="middle" fill="#CBD5E1" fontSize="12" fontWeight="500">
                  Execute
                </text>
              </g>

              {/* Middle Sub-Icon: Container Ship (Canary / K8s) */}
              <g transform="translate(124, 304)">
                <rect x="24" y="6" width="24" height="12" rx="2" fill="#E2E8F0" stroke="#475569" strokeWidth="1.2" />
                <rect x="28" y="10" width="5" height="4" fill="#38BDF8" />
                <rect x="35" y="10" width="5" height="4" fill="#38BDF8" />
                <rect x="16" y="18" width="40" height="11" rx="2" fill="#94A3B8" stroke="#334155" strokeWidth="1.2" />
                <path d="M 8 29 L 64 29 L 56 41 L 16 41 Z" fill="#475569" stroke="#1E293B" strokeWidth="1.3" />
                <path d="M 6 43 Q 20 39 36 43 T 66 43" fill="none" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" />
                <text x="36" y="57" textAnchor="middle" fill="#CBD5E1" fontSize="12" fontWeight="500">
                  Canary / K8s
                </text>
              </g>

              {/* Bottom Sub-Icon: Package Box (Shadow Dry-Run) */}
              <g transform="translate(132, 376)">
                <rect x="10" y="6" width="44" height="42" rx="4" fill="url(#box-gold)" stroke="#92400E" strokeWidth="1.4" />
                <rect x="10" y="6" width="44" height="11" rx="2" fill="#FBBF24" />
                <rect x="28" y="6" width="8" height="16" fill="#78350F" opacity="0.55" />
                <path d="M 18 37 L 23 32 L 28 37" fill="none" stroke="#FEF3C7" strokeWidth="1.6" strokeLinecap="round" />
                <text x="32" y="63" textAnchor="middle" fill="#CBD5E1" fontSize="12" fontWeight="500">
                  Shadow Dry-Run
                </text>
              </g>
            </g>

            {/* =================================================================
                GROUP 3: CONTROL PLANE / SERVE (UPPER-CENTER)
                ================================================================= */}
            <g
              className="cursor-pointer"
              onClick={() => handleSelect('serve')}
              onMouseEnter={() => setHoveredStage('serve')}
              onMouseLeave={() => setHoveredStage(null)}
            >
              <rect
                x="410"
                y="210"
                width="226"
                height="136"
                rx="18"
                strokeDasharray="5 5"
                {...boxClass('serve')}
              />
              <text x="523" y="238" textAnchor="middle" fill="#F8FAFC" fontSize="18" fontWeight="600">
                Control Plane
              </text>

              {/* Iconic API Plug + Socket */}
              <g transform="translate(490, 252)">
                {/* Cyan Socket (bottom-left) */}
                <path d="M 12 46 L 20 38" stroke="#22D3EE" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M 18 26 L 34 42 L 27 49 C 22 54, 14 54, 10 49 C 5 45, 5 37, 10 32 Z" fill="none" stroke="#22D3EE" strokeWidth="3.2" strokeLinejoin="round" />
                {/* Prongs */}
                <line x1="28" y1="28" x2="35" y2="21" stroke="#F97316" strokeWidth="3" strokeLinecap="round" />
                <line x1="35" y1="35" x2="42" y2="28" stroke="#F97316" strokeWidth="3" strokeLinecap="round" />
                {/* Orange Plug (top-right) */}
                <path d="M 33 14 L 49 30 L 56 23 C 61 18, 61 10, 56 6 C 52 1, 44 1, 39 6 Z" fill="none" stroke="#F97316" strokeWidth="3.2" strokeLinejoin="round" />
                <path d="M 55 7 L 62 0" stroke="#F97316" strokeWidth="3.5" strokeLinecap="round" />
              </g>
              <text x="523" y="330" textAnchor="middle" fill="#CBD5E1" fontSize="13" fontWeight="500">
                Playbook API
              </text>
            </g>

            {/* =================================================================
                GROUP 4: OPERATOR CONSOLE / CONSUME (UPPER-RIGHT)
                ================================================================= */}
            <g
              className="cursor-pointer"
              onClick={() => handleSelect('consume')}
              onMouseEnter={() => setHoveredStage('consume')}
              onMouseLeave={() => setHoveredStage(null)}
            >
              <rect
                x="740"
                y="210"
                width="300"
                height="136"
                rx="18"
                strokeDasharray="5 5"
                {...boxClass('consume')}
              />
              <text x="890" y="238" textAnchor="middle" fill="#F8FAFC" fontSize="18" fontWeight="600">
                Consume &amp; Ops
              </text>

              {/* Left Icon: API / Webhooks Plug */}
              <g transform="translate(784, 252)">
                <path d="M 10 46 L 18 38" stroke="#22D3EE" strokeWidth="3.2" strokeLinecap="round" />
                <path d="M 16 26 L 32 42 L 25 49 C 20 53, 13 53, 9 49 C 5 45, 5 37, 9 33 Z" fill="none" stroke="#22D3EE" strokeWidth="3" strokeLinejoin="round" />
                <line x1="26" y1="28" x2="33" y2="21" stroke="#F97316" strokeWidth="2.8" strokeLinecap="round" />
                <line x1="33" y1="35" x2="40" y2="28" stroke="#F97316" strokeWidth="2.8" strokeLinecap="round" />
                <path d="M 31 14 L 47 30 L 54 23 C 58 18, 58 10, 54 6 C 50 2, 42 2, 37 6 Z" fill="none" stroke="#F97316" strokeWidth="3" strokeLinejoin="round" />
                <path d="M 53 7 L 59 1" stroke="#F97316" strokeWidth="3.2" strokeLinecap="round" />
                <text x="32" y="78" textAnchor="middle" fill="#CBD5E1" fontSize="12.5" fontWeight="500">
                  Slack / PD
                </text>
              </g>

              {/* Right Icon: Healix Console App Window */}
              <g transform="translate(918, 256)">
                <rect x="0" y="0" width="76" height="50" rx="6" fill="#E2E8F0" stroke="#64748B" strokeWidth="1.6" />
                <rect x="0" y="0" width="76" height="12" rx="5" fill="#94A3B8" />
                <circle cx="9" cy="6" r="2" fill="#EF4444" />
                <circle cx="16" cy="6" r="2" fill="#F59E0B" />
                <circle cx="23" cy="6" r="2" fill="#10B981" />
                <rect x="8" y="18" width="24" height="24" rx="3" fill="#0284C7" />
                <rect x="38" y="18" width="30" height="10" rx="2" fill="#CBD5E1" />
                <rect x="38" y="32" width="30" height="10" rx="2" fill="#94A3B8" />
                <text x="38" y="74" textAnchor="middle" fill="#CBD5E1" fontSize="12.5" fontWeight="500">
                  Healix Console
                </text>
              </g>
            </g>

            {/* =================================================================
                GROUP 5: AI ROUTER & REASONING (CENTER)
                ================================================================= */}
            <g
              className="cursor-pointer"
              onClick={() => handleSelect('ai_router')}
              onMouseEnter={() => setHoveredStage('ai_router')}
              onMouseLeave={() => setHoveredStage(null)}
            >
              <rect
                x="368"
                y="392"
                width="516"
                height="154"
                rx="18"
                strokeDasharray="5 5"
                {...boxClass('ai_router')}
              />
              <text x="626" y="420" textAnchor="middle" fill="#F8FAFC" fontSize="18" fontWeight="600">
                AI Router &amp; Reasoning
              </text>

              {/* Internal Blue Overhead Handoffs (Triage -> SLM/LLM -> SOP Match -> Verify) */}
              <AnimatedFlowPath
                d="M 434 452 L 434 438 Q 434 432 440 432 L 552 432 Q 558 432 558 438 L 558 448"
                color="#38BDF8"
                markerEnd="url(#arrow-blue)"
                isPlaying={isPlaying}
                isHighlighted={focusedStage === 'ai_router'}
                showPacket={false}
                strokeWidth={1.8}
              />
              <AnimatedFlowPath
                d="M 576 448 L 576 438 Q 576 432 582 432 L 680 432 Q 686 432 686 438 L 686 448"
                color="#38BDF8"
                markerEnd="url(#arrow-blue)"
                isPlaying={isPlaying}
                isHighlighted={focusedStage === 'ai_router'}
                showPacket={false}
                strokeWidth={1.8}
              />
              <AnimatedFlowPath
                d="M 704 448 L 704 438 Q 704 432 710 432 L 806 432 Q 812 432 812 438 L 812 448"
                color="#38BDF8"
                markerEnd="url(#arrow-blue)"
                isPlaying={isPlaying}
                isHighlighted={focusedStage === 'ai_router'}
                showPacket={false}
                strokeWidth={1.8}
              />
              {/* Internal Gray Feedback Loop Underneath (Verify -> Triage) */}
              <AnimatedFlowPath
                d="M 812 528 L 812 534 Q 812 538 806 538 L 440 538 Q 434 538 434 534 L 434 528"
                color="#94A3B8"
                markerEnd="url(#arrow-slate)"
                isPlaying={isPlaying}
                isHighlighted={focusedStage === 'ai_router'}
                showPacket={false}
                strokeWidth={1.6}
                slow
              />

              {/* Sub-Icon 5a: Triage (Git/Event Branch Diamond) */}
              <g transform="translate(402, 452)">
                <rect x="11" y="7" width="40" height="40" rx="6" transform="rotate(45 31 27)" fill="#EA580C" stroke="#FDBA74" strokeWidth="1.4" />
                <line x1="31" y1="12" x2="31" y2="38" stroke="#FFF7ED" strokeWidth="2.8" strokeLinecap="round" />
                <line x1="31" y1="22" x2="41" y2="32" stroke="#FFF7ED" strokeWidth="2.6" strokeLinecap="round" />
                <circle cx="31" cy="20" r="3.4" fill="#FFF7ED" />
                <circle cx="31" cy="37" r="3.4" fill="#FFF7ED" />
                <circle cx="41" cy="32" r="3.4" fill="#FFF7ED" />
                <text x="31" y="71" textAnchor="middle" fill="#CBD5E1" fontSize="12.5" fontWeight="500">
                  Triage
                </text>
              </g>

              {/* Sub-Icon 5b: SLM / LLM Neural Brain */}
              <g transform="translate(526, 452)">
                {/* Left Organic Brain Hemisphere */}
                <path
                  d="M 32 7 C 21 7, 13 13, 13 22 C 9 25, 9 35, 14 39 C 14 47, 22 52, 32 50 Z"
                  fill="url(#brain-left)"
                  stroke="#FBCFE8"
                  strokeWidth="1.3"
                />
                <path d="M 19 20 Q 24 22 22 28 M 18 35 Q 24 34 25 40" fill="none" stroke="#9D174D" strokeWidth="1.6" strokeLinecap="round" />
                {/* Right Neural Circuit Hemisphere */}
                <line x1="34" y1="14" x2="50" y2="14" stroke="#38BDF8" strokeWidth="2.2" />
                <line x1="34" y1="25" x2="56" y2="25" stroke="#38BDF8" strokeWidth="2.2" />
                <line x1="34" y1="36" x2="52" y2="36" stroke="#38BDF8" strokeWidth="2.2" />
                <line x1="34" y1="45" x2="46" y2="45" stroke="#38BDF8" strokeWidth="2.2" />
                <circle cx="51" cy="14" r="3.2" fill="#38BDF8" />
                <circle cx="57" cy="25" r="3.4" fill="#22D3EE" />
                <circle cx="53" cy="36" r="3.2" fill="#38BDF8" />
                <circle cx="47" cy="45" r="3" fill="#60A5FA" />
                <text x="34" y="71" textAnchor="middle" fill="#CBD5E1" fontSize="12.5" fontWeight="500">
                  SLM / LLM
                </text>
              </g>

              {/* Sub-Icon 5c: SOP Match (Document + Green Verified Badge) */}
              <g transform="translate(658, 452)">
                <rect x="6" y="4" width="44" height="50" rx="5" fill="#C7D2FE" stroke="#6366F1" strokeWidth="1.4" />
                <line x1="14" y1="16" x2="42" y2="16" stroke="#4F46E5" strokeWidth="2.5" strokeLinecap="round" />
                <line x1="14" y1="26" x2="38" y2="26" stroke="#6366F1" strokeWidth="2.5" strokeLinecap="round" />
                <line x1="14" y1="36" x2="32" y2="36" stroke="#6366F1" strokeWidth="2.5" strokeLinecap="round" />
                <circle cx="47" cy="46" r="12" fill="#22C55E" stroke="#0B0D13" strokeWidth="2" />
                <path d="M 42 46 L 45.5 49.5 L 52.5 42.5" fill="none" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                <text x="31" y="71" textAnchor="middle" fill="#CBD5E1" fontSize="12.5" fontWeight="500">
                  SOP Match
                </text>
              </g>

              {/* Sub-Icon 5d: Verify (Dual Glowing Chemistry Flasks) */}
              <g transform="translate(776, 452)">
                {/* Left Emerald Flask */}
                <path d="M 18 8 L 28 8 L 28 21 L 40 44 C 42 48, 39 52, 34 52 L 12 52 C 7 52, 4 48, 6 44 L 18 21 Z" fill="#99F6E4" fillOpacity="0.25" stroke="#34D399" strokeWidth="1.6" />
                <path d="M 10 37 L 36 37 L 40 44 C 42 48, 39 52, 34 52 L 12 52 C 7 52, 4 48, 6 44 Z" fill="#22C55E" />
                <circle cx="19" cy="44" r="2.2" fill="#DCFCE7" />
                {/* Right Amber Flask */}
                <path d="M 44 14 L 54 14 L 54 25 L 66 46 C 68 50, 65 53, 60 53 L 38 53 C 33 53, 30 50, 32 46 L 44 25 Z" fill="#FDE68A" fillOpacity="0.22" stroke="#F59E0B" strokeWidth="1.6" />
                <path d="M 36 40 L 62 40 L 66 46 C 68 50, 65 53, 60 53 L 38 53 C 33 53, 30 50, 32 46 Z" fill="#F97316" />
                <circle cx="50" cy="46" r="2" fill="#FEF3C7" />
                <text x="36" y="71" textAnchor="middle" fill="#CBD5E1" fontSize="12.5" fontWeight="500">
                  Verify
                </text>
              </g>
            </g>

            {/* =================================================================
                STANDALONE NODE: IMMUNE MONITOR (MID-RIGHT)
                ================================================================= */}
            <g
              className="cursor-pointer"
              onClick={() => handleSelect('monitor')}
              onMouseEnter={() => setHoveredStage('monitor')}
              onMouseLeave={() => setHoveredStage(null)}
            >
              {focusedStage === 'monitor' && (
                <rect x="964" y="422" width="104" height="106" rx="14" fill="rgba(34,211,238,0.08)" stroke="#22D3EE" strokeDasharray="4 4" strokeWidth="1.5" />
              )}
              <g transform="translate(974, 434)">
                <rect x="0" y="0" width="84" height="54" rx="6" fill="#CBD5E1" stroke="#475569" strokeWidth="1.6" />
                <rect x="5" y="5" width="74" height="39" rx="3" fill="#0F172A" />
                {/* Live Animated Heartbeat / SLO Waveform */}
                <path
                  d="M 8 25 L 24 25 L 30 13 L 38 36 L 45 20 L 52 25 L 76 25"
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`healix-ecg-line ${!isPlaying ? 'healix-flow-line-paused' : ''}`}
                />
                {/* Stand */}
                <rect x="33" y="54" width="18" height="9" fill="#64748B" />
                <rect x="22" y="62" width="40" height="4.5" rx="2" fill="#94A3B8" />
              </g>
              <text x="1016" y="520" textAnchor="middle" fill="#F8FAFC" fontSize="15.5" fontWeight="600">
                Monitor
              </text>
            </g>

            {/* =================================================================
                GROUP 6: TOPOLOGY & CONTEXT (LOWER-LEFT)
                ================================================================= */}
            <g
              className="cursor-pointer"
              onClick={() => handleSelect('topology')}
              onMouseEnter={() => setHoveredStage('topology')}
              onMouseLeave={() => setHoveredStage(null)}
            >
              <rect
                x="68"
                y="484"
                width="238"
                height="170"
                rx="18"
                strokeDasharray="5 5"
                {...boxClass('topology')}
              />
              <text x="187" y="510" textAnchor="middle" fill="#F8FAFC" fontSize="16.5" fontWeight="600">
                Topology &amp; Context
              </text>

              {/* Internal Blue Upward Handoff (SOP Context -> Blast Radius) */}
              <AnimatedFlowPath
                d="M 218 612 L 246 612 Q 252 612 252 606 L 252 552 Q 252 546 246 546 L 218 546"
                color="#38BDF8"
                markerEnd="url(#arrow-blue)"
                isPlaying={isPlaying}
                isHighlighted={focusedStage === 'topology'}
                showPacket={false}
                strokeWidth={1.8}
              />

              {/* Top Icon: Blast Radius Columns */}
              <g transform="translate(132, 522)">
                <rect x="6" y="4" width="15" height="32" rx="2" fill="none" stroke="#60A5FA" strokeWidth="2.8" />
                <rect x="25" y="4" width="15" height="32" rx="2" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="2" />
                <rect x="44" y="4" width="15" height="32" rx="2" fill="none" stroke="#22C55E" strokeWidth="2.8" />
                <text x="32" y="52" textAnchor="middle" fill="#CBD5E1" fontSize="12" fontWeight="500">
                  Blast Radius
                </text>
              </g>

              {/* Bottom Icon: SOP Context Grid */}
              <g transform="translate(132, 588)">
                <rect x="4" y="4" width="56" height="34" rx="4" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.5" />
                <line x1="4" y1="16" x2="60" y2="16" stroke="#0C4A6E" strokeWidth="2" />
                <line x1="30" y1="16" x2="30" y2="38" stroke="#0C4A6E" strokeWidth="2" />
                <rect x="8" y="20" width="18" height="14" rx="2" fill="#BAE6FD" />
                <rect x="34" y="20" width="22" height="14" rx="2" fill="#0EA5E9" />
                <text x="32" y="54" textAnchor="middle" fill="#CBD5E1" fontSize="12" fontWeight="500">
                  SOP Context
                </text>
              </g>
            </g>

            {/* =================================================================
                STANDALONE NODE: ALERT STREAM INGESTION (BOTTOM-LEFT)
                ================================================================= */}
            <g
              className="cursor-pointer"
              onClick={() => handleSelect('stream')}
              onMouseEnter={() => setHoveredStage('stream')}
              onMouseLeave={() => setHoveredStage(null)}
            >
              {focusedStage === 'stream' && (
                <rect x="66" y="672" width="114" height="82" rx="12" fill="rgba(52,211,153,0.08)" stroke="#34D399" strokeDasharray="4 4" strokeWidth="1.5" />
              )}
              <g transform="translate(76, 682)">
                {/* Top Directional Blue Arrow */}
                <line x1="8" y1="8" x2="78" y2="8" stroke="#3B82F6" strokeWidth="3.2" strokeLinecap="round" />
                <path d="M 70 1 L 81 8 L 70 15" fill="none" stroke="#3B82F6" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
                {/* Bottom Packet Track */}
                <line x1="6" y1="28" x2="86" y2="28" stroke="#475569" strokeWidth="3.2" strokeLinecap="round" />
                <circle cx="16" cy="28" r="5" fill="#4ADE80" stroke="#14532D" strokeWidth="1.4" />
                <circle cx="36" cy="28" r="5" fill="#4ADE80" stroke="#14532D" strokeWidth="1.4" />
                <circle cx="56" cy="28" r="5" fill="#4ADE80" stroke="#14532D" strokeWidth="1.4" />
                <circle cx="76" cy="28" r="5" fill="#4ADE80" stroke="#14532D" strokeWidth="1.4" />
              </g>
              <text x="122" y="742" textAnchor="middle" fill="#F8FAFC" fontSize="15" fontWeight="600">
                Alert Stream
              </text>
            </g>

            {/* =================================================================
                STANDALONE NODE: TELEMETRY LAKE (BOTTOM-CENTER-LEFT)
                ================================================================= */}
            <g
              className="cursor-pointer"
              onClick={() => handleSelect('lake')}
              onMouseEnter={() => setHoveredStage('lake')}
              onMouseLeave={() => setHoveredStage(null)}
            >
              {focusedStage === 'lake' && (
                <circle cx="348" cy="696" r="42" fill="rgba(56,189,248,0.12)" stroke="#38BDF8" strokeDasharray="4 4" strokeWidth="1.5" />
              )}
              <circle cx="348" cy="696" r="34" fill="url(#lake-grad)" stroke="#38BDF8" strokeWidth="2" />
              <g clipPath="url(#lake-clip)">
                <text x="348" y="681" textAnchor="middle" fill="#1E3A8A" fontSize="10.5" fontWeight="700" fontFamily="monospace">
                  0101
                </text>
                <text x="348" y="693" textAnchor="middle" fill="#1E3A8A" fontSize="10.5" fontWeight="700" fontFamily="monospace">
                  010010
                </text>
                <path d="M 310 704 Q 328 698 348 704 T 386 704" fill="none" stroke="#E0F2FE" strokeWidth="2" opacity="0.85" />
                <path d="M 310 714 Q 328 708 348 714 T 386 714" fill="none" stroke="#BAE6FD" strokeWidth="2" opacity="0.7" />
              </g>
              <text x="348" y="748" textAnchor="middle" fill="#F8FAFC" fontSize="15" fontWeight="600">
                Telemetry Lake
              </text>
            </g>

            {/* =================================================================
                GROUP 7: CORRELATION PIPELINE (BOTTOM-RIGHT)
                ================================================================= */}
            <g
              className="cursor-pointer"
              onClick={() => handleSelect('correlation')}
              onMouseEnter={() => setHoveredStage('correlation')}
              onMouseLeave={() => setHoveredStage(null)}
            >
              <rect
                x="560"
                y="598"
                width="516"
                height="148"
                rx="18"
                strokeDasharray="5 5"
                {...boxClass('correlation')}
              />
              <text x="818" y="625" textAnchor="middle" fill="#F8FAFC" fontSize="18" fontWeight="600">
                Correlation Pipeline
              </text>

              {/* Internal Blue Overhead Handoffs */}
              <AnimatedFlowPath
                d="M 624 654 L 624 642 Q 624 636 630 636 L 742 636 Q 748 636 748 642 L 748 652"
                color="#38BDF8"
                markerEnd="url(#arrow-blue)"
                isPlaying={isPlaying}
                isHighlighted={focusedStage === 'correlation'}
                showPacket={false}
                strokeWidth={1.8}
              />
              <AnimatedFlowPath
                d="M 766 652 L 766 642 Q 766 636 772 636 L 870 636 Q 876 636 876 642 L 876 652"
                color="#38BDF8"
                markerEnd="url(#arrow-blue)"
                isPlaying={isPlaying}
                isHighlighted={focusedStage === 'correlation'}
                showPacket={false}
                strokeWidth={1.8}
              />
              <AnimatedFlowPath
                d="M 894 652 L 894 642 Q 894 636 900 636 L 996 636 Q 1002 636 1002 642 L 1002 652"
                color="#38BDF8"
                markerEnd="url(#arrow-blue)"
                isPlaying={isPlaying}
                isHighlighted={focusedStage === 'correlation'}
                showPacket={false}
                strokeWidth={1.8}
              />

              {/* Sub-Icon 7a: Validate */}
              <g transform="translate(596, 656)">
                <rect x="6" y="4" width="42" height="48" rx="5" fill="#C7D2FE" stroke="#6366F1" strokeWidth="1.4" />
                <line x1="14" y1="16" x2="40" y2="16" stroke="#4F46E5" strokeWidth="2.4" strokeLinecap="round" />
                <line x1="14" y1="25" x2="36" y2="25" stroke="#6366F1" strokeWidth="2.4" strokeLinecap="round" />
                <line x1="14" y1="34" x2="30" y2="34" stroke="#6366F1" strokeWidth="2.4" strokeLinecap="round" />
                <circle cx="44" cy="44" r="11.5" fill="#22C55E" stroke="#0B0D13" strokeWidth="2" />
                <path d="M 39.5 44 L 42.8 47.3 L 49 41" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                <text x="28" y="72" textAnchor="middle" fill="#CBD5E1" fontSize="12.5" fontWeight="500">
                  Validate
                </text>
              </g>

              {/* Sub-Icon 7b: Deduplicate (Noise Sweep Broom) */}
              <g transform="translate(718, 656)">
                <line x1="48" y1="6" x2="31" y2="26" stroke="#F59E0B" strokeWidth="4.2" strokeLinecap="round" />
                <path d="M 22 22 L 38 35 L 25 50 L 7 37 Z" fill="#FBBF24" stroke="#B45309" strokeWidth="1.5" strokeLinejoin="round" />
                <line x1="25" y1="25" x2="36" y2="34" stroke="#EF4444" strokeWidth="3.5" strokeLinecap="round" />
                <line x1="14" y1="42" x2="21" y2="34" stroke="#92400E" strokeWidth="1.5" />
                <line x1="20" y1="46" x2="27" y2="38" stroke="#92400E" strokeWidth="1.5" />
                <text x="30" y="72" textAnchor="middle" fill="#CBD5E1" fontSize="12.5" fontWeight="500">
                  Deduplicate
                </text>
              </g>

              {/* Sub-Icon 7c: Correlate (Standardise Hierarchy Tree) */}
              <g transform="translate(844, 656)">
                <line x1="32" y1="14" x2="32" y2="48" stroke="#94A3B8" strokeWidth="2.2" />
                <line x1="12" y1="24" x2="52" y2="24" stroke="#94A3B8" strokeWidth="2.2" />
                <line x1="12" y1="40" x2="52" y2="40" stroke="#94A3B8" strokeWidth="2.2" />
                <rect x="24" y="6" width="16" height="10" rx="2.5" fill="#A855F7" />
                <rect x="4" y="19" width="14" height="10" rx="2.5" fill="#C084FC" />
                <rect x="46" y="19" width="14" height="10" rx="2.5" fill="#C084FC" />
                <rect x="4" y="35" width="14" height="10" rx="2.5" fill="#818CF8" />
                <rect x="46" y="35" width="14" height="10" rx="2.5" fill="#818CF8" />
                <rect x="24" y="44" width="16" height="10" rx="2.5" fill="#38BDF8" />
                <text x="32" y="72" textAnchor="middle" fill="#CBD5E1" fontSize="12.5" fontWeight="500">
                  Correlate
                </text>
              </g>

              {/* Sub-Icon 7d: Cluster / Curate Incident Card */}
              <g transform="translate(972, 656)">
                <rect x="8" y="4" width="44" height="50" rx="6" fill="#22D3EE" stroke="#0891B2" strokeWidth="1.5" />
                <rect x="14" y="11" width="32" height="12" rx="2.5" fill="#0E7490" />
                <line x1="15" y1="30" x2="45" y2="30" stroke="#083344" strokeWidth="2.4" strokeLinecap="round" />
                <line x1="15" y1="38" x2="40" y2="38" stroke="#083344" strokeWidth="2.4" strokeLinecap="round" />
                <line x1="15" y1="46" x2="32" y2="46" stroke="#083344" strokeWidth="2.4" strokeLinecap="round" />
                <text x="30" y="72" textAnchor="middle" fill="#CBD5E1" fontSize="12.5" fontWeight="500">
                  Cluster
                </text>
              </g>
            </g>
          </svg>
        </div>
      </div>

      {/* Compact Interactive Bottom Live Telemetry Strip */}
      <div className="px-5 sm:px-6 py-4 border-t border-white/[0.08] bg-[#0F121A]/95 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div
            className="w-9 h-9 rounded-xl border border-white/[0.12] flex items-center justify-center shrink-0 font-mono text-xs font-bold"
            style={{
              backgroundColor: `${meta.accentHex}1A`,
              color: meta.accentHex,
              borderColor: `${meta.accentHex}44`,
            }}
          >
            {String(meta.order).padStart(2, '0')}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-white">{meta.name}</span>
              <span
                className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-white/[0.05] border border-white/[0.08]"
                style={{ color: meta.accentHex }}
              >
                {meta.badge}
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">{meta.summary}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 shrink-0">
          <div className="flex items-center gap-4 px-3.5 py-2 rounded-xl bg-black/40 border border-white/[0.07]">
            <div>
              <span className="block text-[10px] uppercase tracking-wider text-zinc-500">
                {meta.metricA.label}
              </span>
              <span className="text-xs font-mono font-semibold text-white">
                {meta.metricA.value}
              </span>
            </div>
            <div className="w-px h-6 bg-white/[0.08]" />
            <div>
              <span className="block text-[10px] uppercase tracking-wider text-zinc-500">
                {meta.metricB.label}
              </span>
              <span className={`text-xs font-mono font-semibold ${meta.accentText}`}>
                {meta.metricB.value}
              </span>
            </div>
          </div>

          {onExploreModules && (
            <button
              type="button"
              onClick={() => onExploreModules(meta.targetTab)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#006CFF] hover:bg-[#1D7BFF] text-white text-xs font-semibold transition-colors shadow-lg shadow-[#006CFF]/20 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Explore Module</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
