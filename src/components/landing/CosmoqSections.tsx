import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import {
  Activity,
  ArrowRight,
  Check,
  ChevronDown,
  Cloud,
  Cpu,
  Database,
  FileCode2,
  GitBranch,
  Globe,
  Layers,
  Lock,
  Network,
  Rocket,
  Server,
  Settings2,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Terminal,
  Workflow,
  Zap,
} from 'lucide-react';

interface SectionActionProps {
  onOpenRegister: () => void;
  onOpenLogin: () => void;
  onOpenDemo: () => void;
}

const GLOW_BUTTON_STYLE: React.CSSProperties = {
  border: '1px solid rgba(147, 197, 253, 0.48)',
  boxShadow:
    '-6px 0 18px -4px rgba(245, 158, 11, 0.45), 6px 0 22px -4px rgba(37, 99, 235, 0.62), 0 0 0 1px rgba(255,255,255,0.08) inset',
};

/* ============================================================================
   1. EXCEPTIONALITIES — "What sets HEALIX apart" (2 Top + 3 Bottom Bento Grid)
   ============================================================================ */
export const ExceptionalitiesBento: React.FC<SectionActionProps> = ({
  onOpenRegister,
  onOpenDemo,
}) => {
  const flexIcons = [Cpu, Cloud, Database, GitBranch, Shield, Server, Terminal, Network, Workflow];
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();
  const [spotlightIdx, setSpotlightIdx] = useState(4);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const vortexY = useTransform(scrollYProgress, [0, 1], [18, -18]);
  const neuralY = useTransform(scrollYProgress, [0, 1], [12, -12]);
  const particleShiftX = useTransform(scrollYProgress, [0, 1], [-12, 12]);

  useEffect(() => {
    if (prefersReduced) return;
    const order = [0, 1, 2, 5, 8, 7, 6, 3, 4];
    let step = 0;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      step = (step + 1) % order.length;
      setSpotlightIdx(order[step]);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [prefersReduced]);

  const cardReveal = (delay = 0) => ({
    initial: prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 22 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.2 as const },
    transition: { duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] as const },
  });

  const neuralNodes: Array<{ cx: number; cy: number; r: number; fill: string; delay: string }> = [
    // Left amber hemisphere
    { cx: 56, cy: 52, r: 3.4, fill: '#FBBF24', delay: '0s' },
    { cx: 42, cy: 76, r: 3.0, fill: '#F59E0B', delay: '0.4s' },
    { cx: 74, cy: 36, r: 3.6, fill: '#F59E0B', delay: '0.8s' },
    { cx: 88, cy: 62, r: 4.2, fill: '#FDE68A', delay: '1.1s' },
    { cx: 66, cy: 90, r: 3.4, fill: '#EA580C', delay: '1.5s' },
    { cx: 92, cy: 98, r: 3.1, fill: '#F59E0B', delay: '0.6s' },
    // Bridge
    { cx: 120, cy: 62, r: 5.5, fill: '#FFFFFF', delay: '0.2s' },
    { cx: 120, cy: 38, r: 3.2, fill: '#E2E8F0', delay: '1.3s' },
    { cx: 120, cy: 88, r: 3.2, fill: '#E2E8F0', delay: '0.9s' },
    // Right electric-blue hemisphere
    { cx: 152, cy: 62, r: 4.2, fill: '#7DD3FC', delay: '0.5s' },
    { cx: 166, cy: 36, r: 3.6, fill: '#38BDF8', delay: '1.2s' },
    { cx: 184, cy: 52, r: 3.4, fill: '#60A5FA', delay: '0.7s' },
    { cx: 198, cy: 76, r: 3.0, fill: '#3B82F6', delay: '1.6s' },
    { cx: 174, cy: 90, r: 3.4, fill: '#2563EB', delay: '0.3s' },
    { cx: 148, cy: 98, r: 3.1, fill: '#38BDF8', delay: '1.4s' },
  ];

  const sliderConfigs = [
    { targetPct: 68, altPct: 56, track: 'from-sky-400 via-blue-500 to-indigo-500', glow: 'rgba(56,189,248,0.55)', dur: 4.2 },
    { targetPct: 44, altPct: 62, track: 'from-amber-400 via-orange-500 to-sky-400', glow: 'rgba(245,158,11,0.55)', dur: 4.8 },
    { targetPct: 82, altPct: 70, track: 'from-blue-600 via-sky-400 to-amber-300', glow: 'rgba(59,130,246,0.55)', dur: 3.9 },
  ];

  return (
    <section
      ref={sectionRef}
      id="exceptionalities-section"
      className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-24 scroll-mt-24"
    >
      {/* Header Row */}
      <motion.div
        {...cardReveal(0)}
        className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10"
      >
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-400">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Platform Differentiators</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            What sets HEALIX apart
          </h2>
        </div>
        <p className="text-sm text-zinc-400 max-w-sm leading-relaxed">
          Built around verifiable runbooks, blast-radius controls, and multi-tenant governance rather than black-box automation.
        </p>
      </motion.div>

      {/* Top 2 Bento Cards: Speed + Deep Capabilities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
        {/* Card 1: Speed — Black-hole Orbital Vortex with Tangential Streaks & Scroll Parallax */}
        <motion.div
          {...cardReveal(0.05)}
          className="group rounded-2xl border border-white/[0.09] hover:border-amber-400/25 transition-colors p-6 sm:p-8 flex flex-col justify-between min-h-[320px] relative overflow-hidden"
          style={{
            background:
              'radial-gradient(circle at 52% 40%, rgba(245, 158, 11, 0.20) 0%, rgba(37, 99, 235, 0.16) 44%, #07080D 78%)',
          }}
        >
          {/* Floating ambient particle streaks */}
          <motion.div
            style={{ x: prefersReduced ? 0 : particleShiftX }}
            className="pointer-events-none absolute inset-0"
            aria-hidden="true"
          >
            <svg viewBox="0 0 400 220" className="w-full h-full opacity-80">
              <defs>
                <linearGradient id="healixStreakAmber" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="rgba(245,158,11,0)" />
                  <stop offset="55%" stopColor="rgba(251,191,36,0.9)" />
                  <stop offset="100%" stopColor="rgba(255,255,255,0)" />
                </linearGradient>
                <linearGradient id="healixStreakBlue" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="rgba(56,189,248,0)" />
                  <stop offset="55%" stopColor="rgba(56,189,248,0.9)" />
                  <stop offset="100%" stopColor="rgba(255,255,255,0)" />
                </linearGradient>
              </defs>
              <line x1="22" y1="54" x2="140" y2="92" stroke="url(#healixStreakAmber)" strokeWidth="1.2" className="animate-healix-streak" />
              <line x1="258" y1="88" x2="378" y2="42" stroke="url(#healixStreakBlue)" strokeWidth="1.2" className="animate-healix-streak" style={{ animationDelay: '0.8s' }} />
              <line x1="48" y1="168" x2="164" y2="128" stroke="url(#healixStreakBlue)" strokeWidth="1" className="animate-healix-streak" style={{ animationDelay: '1.5s' }} />
              <line x1="236" y1="126" x2="356" y2="176" stroke="url(#healixStreakAmber)" strokeWidth="1" className="animate-healix-streak" style={{ animationDelay: '2.1s' }} />
              {[
                [72, 34, '#FBBF24', '0.2s'],
                [328, 30, '#38BDF8', '1.1s'],
                [54, 126, '#38BDF8', '1.7s'],
                [344, 134, '#FBBF24', '0.6s'],
                [118, 178, '#FDE68A', '2.0s'],
                [290, 172, '#7DD3FC', '1.3s'],
              ].map(([cx, cy, fill, delay], i) => (
                <circle
                  key={i}
                  cx={cx as number}
                  cy={cy as number}
                  r={i % 2 === 0 ? 1.8 : 1.3}
                  fill={fill as string}
                  className="animate-healix-streak"
                  style={{ animationDelay: delay as string }}
                />
              ))}
            </svg>
          </motion.div>

          {/* Luminous Orbital Vortex Visual */}
          <motion.div
            style={{ y: prefersReduced ? 0 : vortexY }}
            className="flex-1 flex items-center justify-center py-6 relative z-10"
          >
            <div className="relative w-48 h-48 flex items-center justify-center">
              {/* Outer tilted perspective ring */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{ transform: 'scaleY(0.68)' }}
              >
                <div
                  className="w-full h-full rounded-full border border-white/[0.16] animate-healix-vortex-reverse"
                  style={{
                    boxShadow: '0 0 42px rgba(245, 158, 11, 0.18), inset 0 0 24px rgba(37, 99, 235, 0.24)',
                  }}
                />
              </div>
              {/* Counter-rotating glowing arc ring */}
              <div
                className="absolute inset-2 rounded-full animate-healix-vortex"
                style={{
                  border: '1.5px solid transparent',
                  background:
                    'conic-gradient(from 12deg, rgba(245,158,11,0.9) 0deg 65deg, transparent 85deg 180deg, rgba(56,189,248,0.9) 195deg 275deg, transparent 295deg 360deg)',
                  WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))',
                  mask: 'radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))',
                  boxShadow: '0 0 38px rgba(245, 158, 11, 0.28), 0 0 38px rgba(37, 99, 235, 0.28)',
                }}
              />
              {/* Inner dashed wireframe ring */}
              <div className="absolute inset-7 rounded-full border border-dashed border-sky-400/45 animate-healix-vortex-reverse" />
              {/* Black-hole horizon core */}
              <div
                className="absolute inset-11 rounded-full bg-[#040508] border border-white/20 flex flex-col items-center justify-center transition-transform duration-300 group-hover:scale-105"
                style={{
                  boxShadow:
                    'inset 0 0 24px rgba(245, 158, 11, 0.22), inset 0 0 18px rgba(56, 189, 248, 0.24), 0 0 26px rgba(0, 0, 0, 0.9)',
                }}
              >
                <span className="text-lg font-mono font-semibold text-white tabular-nums">15%</span>
                <span className="text-[10px] tracking-[0.14em] uppercase text-zinc-400">CAP</span>
              </div>
            </div>
          </motion.div>

          <div className="space-y-1.5 relative z-10">
            <h3 className="text-lg font-semibold text-white">Blast-radius simulation</h3>
            <p className="text-sm text-zinc-400 leading-relaxed max-w-md">
              Dry-run remediation playbooks against service dependencies and canary limits before executing changes on production clusters.
            </p>
          </div>
        </motion.div>

        {/* Card 2: Deep Capabilities — Dual-Spectrum Neural Brain / Circuit Graph */}
        <motion.div
          {...cardReveal(0.12)}
          className="group rounded-2xl border border-white/[0.09] hover:border-sky-400/25 transition-colors p-6 sm:p-8 flex flex-col justify-between min-h-[320px] relative overflow-hidden"
          style={{
            background:
              'radial-gradient(circle at 36% 45%, rgba(234, 88, 12, 0.24) 0%, rgba(0, 108, 255, 0.24) 52%, #07080D 82%)',
          }}
        >
          {/* Neural Hemisphere Visual */}
          <motion.div
            style={{ y: prefersReduced ? 0 : neuralY }}
            className="flex-1 flex items-center justify-center py-4 relative z-10"
          >
            <svg viewBox="0 0 240 132" className="w-64 h-36 transition-transform duration-500 group-hover:scale-[1.03]">
              <defs>
                <linearGradient id="cosmoqNeural" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#F59E0B" />
                  <stop offset="50%" stopColor="#FFFFFF" />
                  <stop offset="100%" stopColor="#38BDF8" />
                </linearGradient>
                <radialGradient id="amberLobe" cx="34%" cy="50%" r="42%">
                  <stop offset="0%" stopColor="rgba(245, 158, 11, 0.42)" />
                  <stop offset="100%" stopColor="rgba(245, 158, 11, 0)" />
                </radialGradient>
                <radialGradient id="blueLobe" cx="66%" cy="50%" r="42%">
                  <stop offset="0%" stopColor="rgba(56, 189, 248, 0.42)" />
                  <stop offset="100%" stopColor="rgba(56, 189, 248, 0)" />
                </radialGradient>
              </defs>
              {/* Dual glowing hemisphere blooms */}
              <ellipse cx="82" cy="66" rx="56" ry="44" fill="url(#amberLobe)" />
              <ellipse cx="158" cy="66" rx="56" ry="44" fill="url(#blueLobe)" />
              {/* Stylized hemisphere silhouettes */}
              <path
                d="M118 24 C90 18, 56 26, 42 52 C28 74, 38 104, 68 108 C88 112, 108 104, 118 96 Z"
                fill="rgba(245,158,11,0.06)"
                stroke="rgba(251,191,36,0.38)"
                strokeWidth="1.2"
              />
              <path
                d="M122 24 C150 18, 184 26, 198 52 C212 74, 202 104, 172 108 C152 112, 132 104, 122 96 Z"
                fill="rgba(56,189,248,0.06)"
                stroke="rgba(56,189,248,0.38)"
                strokeWidth="1.2"
              />
              {/* Neural pathways */}
              <g stroke="url(#cosmoqNeural)" strokeWidth="1.25" opacity="0.72" fill="none">
                <path d="M56 52 L88 62 L120 62 L152 62 L184 52" />
                <path d="M42 76 L88 62 L74 36 L120 38 L166 36 L152 62 L198 76" />
                <path d="M66 90 L88 62 L92 98 L120 88 L148 98 L152 62 L174 90" />
                <path d="M56 52 L74 36" />
                <path d="M184 52 L166 36" />
                <path d="M42 76 L66 90 L92 98" />
                <path d="M198 76 L174 90 L148 98" />
                <path d="M120 38 L120 62 L120 88" />
              </g>
              {/* Pulsing neural nodes */}
              {neuralNodes.map((n, idx) => (
                <circle
                  key={idx}
                  cx={n.cx}
                  cy={n.cy}
                  r={n.r}
                  fill={n.fill}
                  className="animate-healix-streak"
                  style={{ animationDelay: n.delay }}
                />
              ))}
            </svg>
          </motion.div>

          <div className="space-y-1.5 relative z-10">
            <h3 className="text-lg font-semibold text-white">Tiered SLM routing</h3>
            <p className="text-sm text-zinc-400 leading-relaxed max-w-md">
              Route routine alert classification to fast small language models and escalate complex root-cause analysis to deeper reasoning when needed.
            </p>
          </div>
        </motion.div>
      </div>

      {/* Bottom 3 Bento Cards: Control + Flexibility + Ready to get started */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Card 3: Control — Glowing Animated Vertical Fader Sliders */}
        <motion.div
          {...cardReveal(0.08)}
          className="rounded-2xl border border-white/[0.09] hover:border-sky-400/25 transition-colors p-6 flex flex-col justify-between min-h-[270px]"
          style={{
            background:
              'radial-gradient(circle at 50% 25%, rgba(37, 99, 235, 0.22) 0%, #07080D 72%)',
          }}
        >
          <div className="flex items-center justify-center gap-8 py-6">
            {sliderConfigs.map((bar, i) => (
              <div key={i} className="w-2.5 h-32 rounded-full bg-white/[0.08] relative flex items-end p-0.5">
                <motion.div
                  className={`w-full rounded-full bg-gradient-to-t ${bar.track}`}
                  style={{ boxShadow: `0 0 18px ${bar.glow}` }}
                  initial={{ height: `${bar.targetPct}%` }}
                  animate={
                    prefersReduced
                      ? { height: `${bar.targetPct}%` }
                      : { height: [`${bar.targetPct}%`, `${bar.altPct}%`, `${bar.targetPct}%`] }
                  }
                  transition={{
                    duration: bar.dur,
                    repeat: Infinity,
                    ease: 'easeInOut',
                    delay: i * 0.35,
                  }}
                />
                <motion.span
                  className="w-4 h-4 rounded-full bg-white border-2 border-[#07080D] absolute left-1/2 -translate-x-1/2"
                  style={{ boxShadow: `0 0 14px ${bar.glow}` }}
                  initial={{ bottom: `calc(${bar.targetPct}% - 8px)` }}
                  animate={
                    prefersReduced
                      ? { bottom: `calc(${bar.targetPct}% - 8px)` }
                      : {
                          bottom: [
                            `calc(${bar.targetPct}% - 8px)`,
                            `calc(${bar.altPct}% - 8px)`,
                            `calc(${bar.targetPct}% - 8px)`,
                          ],
                        }
                  }
                  transition={{
                    duration: bar.dur,
                    repeat: Infinity,
                    ease: 'easeInOut',
                    delay: i * 0.35,
                  }}
                />
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <h3 className="text-lg font-semibold text-white">Role-gated control</h3>
            <p className="text-sm text-zinc-400 leading-relaxed">
              6-role RBAC permissions, dual-approval gates for high-risk playbooks, and model kill-switches across every tenant.
            </p>
          </div>
        </motion.div>

        {/* Card 4: Flexibility — 3x3 Glowing Integration Matrix with Rotating Spotlight */}
        <motion.div
          {...cardReveal(0.14)}
          className="rounded-2xl border border-white/[0.09] hover:border-sky-400/25 transition-colors p-6 flex flex-col justify-between min-h-[270px]"
          style={{
            background:
              'radial-gradient(circle at 50% 25%, rgba(37, 99, 235, 0.16) 0%, #07080D 72%)',
          }}
        >
          <div className="grid grid-cols-3 gap-2.5 max-w-[180px] mx-auto py-4">
            {flexIcons.map((Icon, idx) => {
              const isLit = idx === spotlightIdx;
              return (
                <div
                  key={idx}
                  onMouseEnter={() => setSpotlightIdx(idx)}
                  className={`w-12 h-12 rounded-xl border flex items-center justify-center transition-all duration-500 ${
                    isLit
                      ? 'bg-[#006CFF]/28 border-sky-400/65 text-white scale-105'
                      : 'bg-white/[0.04] border-white/[0.09] text-zinc-400 hover:text-white'
                  }`}
                  style={
                    isLit
                      ? { boxShadow: '0 0 22px rgba(56, 189, 248, 0.32), inset 0 0 10px rgba(245, 158, 11, 0.18)' }
                      : undefined
                  }
                >
                  <Icon className="w-5 h-5" />
                </div>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <h3 className="text-lg font-semibold text-white">Connected stack</h3>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Integrates with AWS CloudWatch, Managed Prometheus, Datadog, PagerDuty, OpsGenie, ServiceNow, Jira, Slack, and Microsoft Teams.
            </p>
          </div>
        </motion.div>

        {/* Card 5: Ready to get started? — Dual Amber/Cobalt Top Edge Sheen */}
        <motion.div
          {...cardReveal(0.2)}
          className="rounded-2xl bg-[#07080D] border border-white/[0.11] p-6 flex flex-col justify-between min-h-[270px] relative overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 inset-x-0 h-[1.5px]"
            style={{
              background:
                'linear-gradient(90deg, rgba(245,158,11,0) 0%, rgba(245,158,11,0.85) 32%, rgba(56,189,248,0.85) 68%, rgba(56,189,248,0) 100%)',
            }}
          />
          <div className="space-y-2 pt-2 relative z-10">
            <h3 className="text-2xl font-semibold text-white tracking-tight">
              Explore the console
            </h3>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Open the Healix workspace to test alert correlation, SOP ingestion, and role-based workflows with built-in preview data.
            </p>
          </div>

          <div className="space-y-3 pt-6 relative z-10">
            <button
              type="button"
              onClick={onOpenRegister}
              className="w-full h-11 rounded-xl bg-[#07080D] hover:bg-[#0E111C] text-white text-sm font-medium transition-all hover:scale-[1.01] cursor-pointer"
              style={GLOW_BUTTON_STYLE}
            >
              Get Started
            </button>
            <button
              type="button"
              onClick={onOpenDemo}
              className="w-full text-center text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              Preview role-based access →
            </button>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

/* ============================================================================
   2. FEATURES — "All-in-one AI for enterprise" (Sticky Left Nav + 3 Glow Cards)
   ============================================================================ */
export const AllInOneFeatures: React.FC<SectionActionProps> = ({ onOpenLogin, onOpenRegister }) => {
  const [activeFeature, setActiveFeature] = useState<'usage' | 'technology' | 'data'>('usage');
  const featuresRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: featuresRef,
    offset: ['start end', 'end start'],
  });

  const colShiftUp = useTransform(scrollYProgress, [0, 1], [14, -14]);
  const colShiftDown = useTransform(scrollYProgress, [0, 1], [-14, 14]);

  const navTabs: Array<{ id: 'usage' | 'technology' | 'data'; label: string }> = [
    { id: 'usage', label: 'Operations' },
    { id: 'technology', label: 'AI Governance' },
    { id: 'data', label: 'Telemetry & SOPs' },
  ];

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const ids: Array<'usage' | 'technology' | 'data'> = ['usage', 'technology', 'data'];
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const match = ids.find((id) => `feature-block-${id}` === entry.target.id);
            if (match) setActiveFeature(match);
          }
        }
      },
      { rootMargin: '-35% 0px -45% 0px', threshold: 0.1 }
    );
    ids.forEach((id) => {
      const el = document.getElementById(`feature-block-${id}`);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  const scrollCard = (id: 'usage' | 'technology' | 'data') => {
    setActiveFeature(id);
    const el = document.getElementById(`feature-block-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const revealProps = (delay = 0) => ({
    initial: prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.2 as const },
    transition: { duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] as const },
  });

  const leftAgents = ['Incident Correlator', 'RDS Pool Recovery', 'SOP Extractor'];
  const rightAgents = ['Canary Rollback', 'Kafka Rebalancer', 'AI FinOps Agent'];

  return (
    <section
      ref={featuresRef}
      id="features-section"
      className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-24 scroll-mt-24"
    >
      <motion.div
        {...revealProps(0)}
        className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12"
      >
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-400">
            <Layers className="w-3.5 h-3.5 text-sky-400" />
            <span>Core Capabilities</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            One console from alert to audit
          </h2>
        </div>
        <p className="text-sm text-zinc-400 max-w-sm leading-relaxed">
          Every operational module shares one tenant context, incident correlation graph, and compliance audit trail.
        </p>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Sticky Anchor Tabs */}
        <div className="lg:col-span-3 lg:sticky lg:top-28 flex lg:flex-col gap-2">
          {navTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => scrollCard(tab.id)}
              className={`px-4 py-2.5 rounded-xl text-left text-sm font-medium transition-all cursor-pointer flex items-center gap-2.5 ${
                activeFeature === tab.id
                  ? 'bg-white/[0.07] text-white border border-white/[0.14]'
                  : 'text-zinc-500 hover:text-zinc-200 border border-transparent'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full transition-colors ${
                  activeFeature === tab.id ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]' : 'bg-zinc-600'
                }`}
              />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Right 3 Stacked Feature Showcase Cards */}
        <div className="lg:col-span-9 space-y-6">
          {/* Block 1: Usage — AI Agent for Operations */}
          <motion.div
            id="feature-block-usage"
            {...revealProps(0.05)}
            className="rounded-2xl border border-white/[0.09] hover:border-amber-400/25 transition-colors p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center overflow-hidden"
            style={{
              background:
                'radial-gradient(circle at 82% 50%, rgba(245, 130, 18, 0.22) 0%, rgba(16, 20, 36, 0.85) 55%, #07080D 100%)',
            }}
          >
            <div className="md:col-span-6 space-y-4">
              <h3 className="text-xl sm:text-2xl font-semibold text-white">Incident Operations &amp; Chat</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Group correlated alerts into single root causes, ask diagnostic questions in the Healix Chatbot, and trigger playbook runs with pre-flight checks.
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs text-zinc-300 pt-1">
                <span>• Observability</span>
                <span>• Correlation &amp; Detection</span>
                <span>• Remediation</span>
                <span>• Healix Chatbot</span>
              </div>
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 cursor-pointer pt-1"
              >
                <span>Open operations console</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="md:col-span-6 grid grid-cols-2 gap-2.5">
              <motion.div style={{ y: prefersReduced ? 0 : colShiftUp }} className="space-y-2.5">
                {leftAgents.map((agent, idx) => (
                  <div
                    key={agent}
                    className={`rounded-xl px-3.5 py-3 border text-xs font-medium flex items-center gap-2 transition-transform duration-200 hover:-translate-y-0.5 ${
                      idx === 0
                        ? 'bg-black/75 border-amber-400/40 text-white shadow-[0_0_20px_rgba(245,158,11,0.14)]'
                        : 'bg-black/55 border-white/[0.1] text-zinc-300 hover:border-white/20'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                    <span className="truncate">{agent}</span>
                  </div>
                ))}
              </motion.div>
              <motion.div style={{ y: prefersReduced ? 0 : colShiftDown }} className="space-y-2.5">
                {rightAgents.map((agent, idx) => (
                  <div
                    key={agent}
                    className={`rounded-xl px-3.5 py-3 border text-xs font-medium flex items-center gap-2 transition-transform duration-200 hover:-translate-y-0.5 ${
                      idx === 1
                        ? 'bg-black/75 border-sky-400/40 text-white shadow-[0_0_20px_rgba(56,189,248,0.14)]'
                        : 'bg-black/55 border-white/[0.1] text-zinc-300 hover:border-white/20'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                    <span className="truncate">{agent}</span>
                  </div>
                ))}
              </motion.div>
            </div>
          </motion.div>

          {/* Block 2: Technology — Autonomous Core Engine */}
          <motion.div
            id="feature-block-technology"
            {...revealProps(0.08)}
            className="rounded-2xl border border-white/[0.09] hover:border-sky-400/25 transition-colors p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center overflow-hidden"
            style={{
              background:
                'radial-gradient(circle at 80% 50%, rgba(0, 108, 255, 0.25) 0%, rgba(245, 158, 11, 0.1) 42%, #07080D 78%)',
            }}
          >
            <div className="md:col-span-7 space-y-4">
              <h3 className="text-xl sm:text-2xl font-semibold text-white">AI Governance &amp; Model Routing</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Track deployed models, route routine tasks to lower-cost small language models, monitor quality drift, and pause any model instantly with kill-switches.
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs text-zinc-300 pt-1">
                <span>• SLM Model Routing</span>
                <span>• Quality Drift Alerts</span>
                <span>• Model Kill-Switches</span>
                <span>• Fleet Budget Caps</span>
              </div>
              <button
                type="button"
                onClick={onOpenRegister}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 cursor-pointer pt-1"
              >
                <span>Review governance controls</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="md:col-span-5 flex items-center justify-center py-4">
              <div className="relative w-44 h-44 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border border-dashed border-sky-400/35 animate-healix-vortex" />
                <div className="absolute inset-2.5 rounded-full border border-amber-400/25 animate-healix-vortex-reverse" />
                <div
                  className="w-32 h-32 rounded-full flex items-center justify-center border border-white/25 relative z-10"
                  style={{
                    background:
                      'radial-gradient(circle at 28% 28%, rgba(251, 146, 60, 0.85) 0%, rgba(12, 18, 36, 0.92) 48%, rgba(0, 108, 255, 0.88) 100%)',
                    boxShadow: '0 0 54px rgba(0, 108, 255, 0.36)',
                  }}
                >
                  <span className="text-sm font-semibold tracking-[0.18em] text-white">HEALIX</span>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Block 3: Data — Enterprise Telemetry Sources */}
          <motion.div
            id="feature-block-data"
            {...revealProps(0.11)}
            className="rounded-2xl border border-white/[0.09] hover:border-sky-400/25 transition-colors p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center overflow-hidden"
            style={{
              background:
                'radial-gradient(circle at 80% 55%, rgba(245, 158, 11, 0.16) 0%, rgba(37, 99, 235, 0.18) 45%, #07080D 80%)',
            }}
          >
            <div className="md:col-span-7 space-y-4">
              <h3 className="text-xl sm:text-2xl font-semibold text-white">Telemetry &amp; SOP Sources</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Ingest metrics, traces, and logs from AWS and monitoring tools alongside uploaded PDF or Markdown runbooks in Skills &amp; SOPs.
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs text-zinc-300 pt-1">
                <span>• AWS CloudWatch &amp; EKS</span>
                <span>• Prometheus &amp; Datadog</span>
                <span>• PagerDuty &amp; ServiceNow</span>
                <span>• Uploaded SOP Runbooks</span>
              </div>
              <button
                type="button"
                onClick={onOpenRegister}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 cursor-pointer pt-1"
              >
                <span>View Integrations</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="md:col-span-5 grid grid-cols-2 gap-2.5">
              {['CloudWatch', 'Datadog', 'Prometheus', 'PagerDuty'].map((src, idx) => (
                <div
                  key={src}
                  className="rounded-xl bg-black/65 border border-white/[0.1] hover:border-sky-400/35 p-3.5 text-xs font-medium text-zinc-200 flex items-center justify-center gap-2 transition-all duration-200 hover:-translate-y-0.5"
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      idx % 2 === 0 ? 'bg-amber-400' : 'bg-sky-400'
                    }`}
                  />
                  <span>{src}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

/* ============================================================================
   3. PRODUCTS — "Multiple Products" (Exact Replica of Image 2 Bottom-Left)
   ============================================================================ */
export type ProductShowcaseTab = 'automation' | 'observability' | 'governance';

interface MultipleProductsShowcaseProps {
  controlledTab?: ProductShowcaseTab;
  onTabChange?: (tab: ProductShowcaseTab) => void;
}

export const MultipleProductsShowcase: React.FC<MultipleProductsShowcaseProps> = ({
  controlledTab,
  onTabChange,
}) => {
  const [internalTab, setInternalTab] = useState<ProductShowcaseTab>('automation');
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (next: ProductShowcaseTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [selectedAgent, setSelectedAgent] = useState('Remediation');

  useEffect(() => {
    if (!controlledTab) return;
    const defaultAgentByTab: Record<ProductShowcaseTab, string> = {
      automation: 'Remediation',
      observability: 'AWS CloudWatch',
      governance: 'AI Governance',
    };
    setSelectedAgent(defaultAgentByTab[controlledTab]);
  }, [controlledTab]);

  const tabData = {
    automation: {
      title: 'Operations & Remediation',
      desc: 'Move from alert intake to verified playbook execution while keeping human approval gates on high-impact changes.',
      bullets: [
        'Correlation & Detection — Cluster related alerts into one root cause',
        'Pre-flight Simulation — Inspect blast radius before running changes',
        'Skills & SOPs — Turn uploaded runbooks into reusable skill steps',
      ],
      agents: [
        { name: 'Remediation', desc: 'Execute guarded playbooks with rollback checkpoints' },
        { name: 'Correlation & Detection', desc: 'Deduplicate alert storms and surface root cause' },
        { name: 'Skills & SOPs', desc: 'Ingest PDF/Markdown SOPs into structured skills' },
        { name: 'Healix Chatbot', desc: 'Multi-turn incident investigation assistant' },
        { name: 'AI FinOps Agent', desc: 'Flag idle compute and track token economics' },
        { name: 'Overview', desc: 'Unified fleet health, MTTR, and event feed' },
      ],
    },
    observability: {
      title: 'Observability & Signals',
      desc: 'Inspect AWS telemetry connectors, Kubernetes pod health, database pools, and synthetic probes in one view.',
      bullets: [
        'Compute & EKS — Monitor EC2, ECS, and ADOT OpenTelemetry streams',
        'Database Pools — Track Aurora/RDS connection saturation & latency',
        'Synthetics & Logs — Connect Datadog probes and CloudWatch Logs',
      ],
      agents: [
        { name: 'AWS CloudWatch', desc: 'EC2, ECS, S3, EBS, and API Gateway metrics' },
        { name: 'ADOT EKS Telemetry', desc: 'OpenTelemetry traces and pod health status' },
        { name: 'RDS Performance Insights', desc: 'Connection counts and read latency checks' },
        { name: 'Managed Prometheus', desc: 'PgBouncer pool and cluster scrape counters' },
        { name: 'Datadog Synthetics', desc: 'Route 53 and checkout endpoint monitoring' },
        { name: 'Amazon Bedrock Metrics', desc: 'Model inference latency and guardrails' },
      ],
    },
    governance: {
      title: 'Governance & Administration',
      desc: 'Enforce least-privilege access, monitor AI model behavior, manage integrations, and export audit-ready compliance evidence.',
      bullets: [
        '6-Role RBAC — Super Admin, Tenant Admin, Ops, Approver, Auditor, Viewer',
        'AI Governance — Model inventory, drift alerts, and kill-switches',
        'Audit & Compliance — Append-only logs for SOC 2, ISO 27001, HIPAA, PCI-DSS',
      ],
      agents: [
        { name: 'AI Governance', desc: 'Spend limits, drift surveillance, kill-switches' },
        { name: 'Audit & Compliance', desc: 'Cryptographic log export & framework mapping' },
        { name: 'Multi-Tenant Admin', desc: 'Tenant quotas, regions, and isolation controls' },
        { name: 'Integrations', desc: 'PagerDuty, OpsGenie, ServiceNow, Jira, Slack, Teams' },
        { name: 'Settings', desc: 'Security credentials, API tokens, and RBAC matrix' },
        { name: 'Approval Workflows', desc: 'Dual sign-off gates for Tier-1 playbooks' },
      ],
    },
  };

  const current = tabData[activeTab];

  return (
    <section id="products-section" className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-24 scroll-mt-24">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-400">
            <Cpu className="w-3.5 h-3.5 text-sky-400" />
            <span>Platform Modules</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            Inside the Healix Console
          </h2>
        </div>
        <p className="text-sm text-zinc-400 max-w-sm leading-relaxed">
          Twelve role-gated modules organized across daily operations, telemetry, and enterprise governance.
        </p>
      </div>

      {/* Centered White/Dark Segmented Tab Bar */}
      <div className="flex justify-center mb-8">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0D0E14] border border-white/[0.1]">
          {[
            { id: 'automation' as const, label: 'Operations' },
            { id: 'observability' as const, label: 'Observability' },
            { id: 'governance' as const, label: 'Governance' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setSelectedAgent(tabData[tab.id].agents[0].name);
              }}
              className={`px-4 sm:px-5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white text-black'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Large Dark Bordered Product Showcase Box */}
      <div className="rounded-3xl bg-[#07080D] border border-white/[0.11] p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left: Product Copy & 3 Bordered Checklist Rows */}
        <div className="lg:col-span-5 space-y-5">
          <h3 className="text-2xl font-semibold text-white tracking-tight">{current.title}</h3>
          <p className="text-sm text-zinc-400 leading-relaxed">{current.desc}</p>

          <div className="space-y-2.5 pt-2">
            {current.bullets.map((b) => (
              <div
                key={b}
                className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/[0.025] border border-white/[0.08] text-xs sm:text-sm text-zinc-200"
              >
                <span className="w-5 h-5 rounded-full bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-amber-400 shrink-0">
                  <Check className="w-3 h-3" />
                </span>
                <span>{b}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Embedded "Select Agent" Interactive Sub-Interface */}
        <div className="lg:col-span-7 rounded-2xl bg-[#0B0D14] border border-white/[0.1] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-white/[0.07] pb-3">
            <div>
              <p className="text-xs font-semibold text-white">Included Capabilities</p>
              <p className="text-[11px] text-zinc-500">Select an item to preview its scope inside Healix</p>
            </div>
            <span className="text-[11px] font-mono text-sky-400">{selectedAgent}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {current.agents.map((ag) => {
              const isSelected = selectedAgent === ag.name;
              return (
                <button
                  key={ag.name}
                  type="button"
                  onClick={() => setSelectedAgent(ag.name)}
                  className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                    isSelected
                      ? 'bg-[#0D1A38] border-sky-400/50'
                      : 'bg-white/[0.025] border-white/[0.07] hover:border-white/[0.18]'
                  }`}
                >
                  <p className="text-xs font-semibold text-white">{ag.name}</p>
                  <p className="text-[11px] text-zinc-400 leading-snug">{ag.desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4 Compact Vertical Capability Highlights Underneath (Exact COSMOQ 0:21) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
        {[
          { title: 'Skills & SOPs', desc: 'Upload runbooks and extract structured remediation steps.', Icon: Cpu },
          { title: 'AI FinOps Agent', desc: 'Identify over-provisioned AWS resources and token spend.', Icon: Cloud },
          { title: 'AI Governance', desc: 'Monitor model drift, spend limits, and kill-switches.', Icon: Sparkles },
          { title: 'Audit & Compliance', desc: 'Cryptographic logs mapped to SOC 2, ISO 27001, HIPAA, PCI.', Icon: ShieldCheck },
        ].map(({ title, desc, Icon }) => (
          <div key={title} className="rounded-2xl bg-[#07080D] border border-white/[0.1] p-5 space-y-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/[0.05] border border-white/[0.09] flex items-center justify-center text-zinc-200">
              <Icon className="w-4 h-4" />
            </div>
            <h4 className="text-sm font-semibold text-white">{title}</h4>
            <p className="text-xs text-zinc-400 leading-relaxed">{desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
};

/* ============================================================================
   4. STEPS TO USE — "3 Steps to Kickstart" (Exact Replica of Image 2 Top-Left)
   ============================================================================ */
export const ThreeStepsKickstart: React.FC = () => {
  const [step, setStep] = useState<1 | 2 | 3>(3);

  const steps = [
    {
      num: 1 as const,
      code: '01.',
      title: 'Sign in with your assigned role',
      desc: 'Authenticate with Google SSO or email credentials, or use the 1-click role preview to inspect permissions across all six RBAC roles.',
      points: [
        'Google SSO and work email authentication',
        '1-click preview for Super Admin, Tenant Admin, Ops, Approver, Auditor, Viewer',
        'Strict module gating and tenant context isolation',
      ],
    },
    {
      num: 2 as const,
      code: '02.',
      title: 'Connect telemetry and upload SOPs',
      desc: 'Configure outbound alerting and telemetry connectors in Integrations, then upload PDF or Markdown runbooks in Skills & SOPs.',
      points: [
        'Connect PagerDuty, OpsGenie, ServiceNow, Jira, Slack, or Teams',
        'Monitor AWS CloudWatch, ADOT EKS, Prometheus, and Datadog',
        'Extract executable skill steps from existing operational runbooks',
      ],
    },
    {
      num: 3 as const,
      code: '03.',
      title: 'Simulate, approve, and audit',
      desc: 'Investigate alerts with Correlation & Detection and Healix Chatbot, dry-run playbooks in Remediation, and log every outcome.',
      points: [
        'Review root-cause hypotheses and blast-radius simulations',
        'Require Approver sign-off on high-risk production actions',
        'Export execution trails inside Audit & Compliance',
      ],
    },
  ];

  const activeStep = steps.find((s) => s.num === step) || steps[2];

  return (
    <section id="steps-section" className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-24 scroll-mt-24">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-400">
            <Sliders className="w-3.5 h-3.5 text-amber-400" />
            <span>How It Works</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            3 Steps to Get Started
          </h2>
        </div>
        <p className="text-sm text-zinc-400 max-w-sm leading-relaxed">
          From initial sign-in and connector setup to guarded playbook execution and audit review.
        </p>
      </div>

      {/* 01. | 02. | 03. Horizontal Underline Tabs */}
      <div className="grid grid-cols-3 border-b border-white/[0.1] mb-8">
        {steps.map((s) => (
          <button
            key={s.num}
            type="button"
            onClick={() => setStep(s.num)}
            className={`pb-3 text-left font-mono text-xs sm:text-sm transition-colors cursor-pointer relative ${
              step === s.num ? 'text-white font-semibold' : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {s.code}
            {step === s.num && (
              <span className="absolute left-0 right-0 bottom-0 h-0.5 bg-gradient-to-r from-amber-400 to-sky-500" />
            )}
          </button>
        ))}
      </div>

      {/* Step Content + Iconic COSMOQ "Prompt Agent" Visual Card (Exact Image 2 Top-Left) */}
      <div
        className="rounded-3xl border border-white/[0.1] p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center overflow-hidden"
        style={{
          background:
            'radial-gradient(circle at 72% 24%, rgba(245, 130, 18, 0.22) 0%, rgba(37, 99, 235, 0.16) 44%, #07080D 78%)',
        }}
      >
        <div className="lg:col-span-6 space-y-5">
          <h3 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight leading-snug">
            {activeStep.title}
          </h3>
          <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">{activeStep.desc}</p>
          <div className="space-y-2.5 pt-2">
            {activeStep.points.map((pt) => (
              <div
                key={pt}
                className="px-4 py-3 rounded-xl bg-black/55 border border-white/[0.08] text-xs sm:text-sm text-zinc-200"
              >
                {pt}
              </div>
            ))}
          </div>
        </div>

        {/* Right: Exact COSMOQ "Prompt Agent" Stacked 3-Step Visual */}
        <div className="lg:col-span-6 flex justify-center">
          <div className="w-full max-w-md rounded-2xl bg-black/65 border border-white/[0.14] p-5 sm:p-6 space-y-4">
            <div>
              <p className="text-sm font-semibold text-white">Operational Flow</p>
              <p className="text-[11px] text-zinc-400">Tenant setup &amp; playbook verification</p>
            </div>

            <div className="space-y-3">
              <div
                className={`rounded-xl px-4 py-3 border flex items-center gap-3 transition-all ${
                  step === 1
                    ? 'bg-[#122146]/80 border-sky-400/70 shadow-[0_0_24px_rgba(56,189,248,0.28)]'
                    : 'bg-white/[0.03] border-white/[0.09]'
                }`}
              >
                <FileCode2 className="w-4 h-4 text-zinc-300 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-white">Authenticate</p>
                  <p className="text-[11px] text-zinc-400">Select tenant context &amp; RBAC role</p>
                </div>
              </div>

              <div
                className={`rounded-xl px-4 py-3 border flex items-center gap-3 transition-all ${
                  step === 2 || step === 3
                    ? 'bg-[#122146]/85 border-sky-300/80 shadow-[0_0_28px_rgba(56,189,248,0.35)]'
                    : 'bg-white/[0.03] border-white/[0.09]'
                }`}
              >
                <Settings2 className="w-4 h-4 text-sky-300 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-white">Configure</p>
                  <p className="text-[11px] text-zinc-300">Add connectors &amp; upload SOP runbooks</p>
                </div>
              </div>

              <div
                className={`rounded-xl px-4 py-3 border flex items-center gap-3 transition-all ${
                  step === 3
                    ? 'bg-amber-500/15 border-amber-400/50'
                    : 'bg-white/[0.03] border-white/[0.09]'
                }`}
              >
                <Rocket className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-white">Simulate &amp; Verify</p>
                  <p className="text-[11px] text-zinc-400">Run checks, approve, and seal audit log</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

/* ============================================================================
   5. SECURITY + TESTIMONIALS + PRICING + FAQ (Exact Image 2 Bottom-Right)
   ============================================================================ */
export const SecurityPricingFaqSections: React.FC<SectionActionProps> = ({
  onOpenRegister,
  onOpenLogin,
}) => {
  const [billing, setBilling] = useState<'monthly' | 'yearly'>('monthly');
  const [openFaq, setOpenFaq] = useState<number>(0);

  const faqs = [
    {
      q: 'What is Healix?',
      a: 'Healix is a multi-tenant AIOps console combining observability connectors, alert correlation, SOP-to-skill runbook management, guarded remediation playbooks, AI model governance, FinOps cost insights, and compliance-ready audit logging.',
    },
    {
      q: 'Which integrations are supported in the platform?',
      a: 'Observability connectors cover AWS CloudWatch (EC2, ECS, Logs, S3, EBS), ADOT EKS, RDS Performance Insights, Amazon Managed Prometheus, ALB/VPC Flow Logs, Datadog synthetics, and Amazon Bedrock metrics. Outbound incident and ITSM connectors cover PagerDuty, OpsGenie, Slack, Microsoft Teams, ServiceNow, and Jira Software.',
    },
    {
      q: 'How does Healix keep production changes controlled?',
      a: 'Playbooks support dry-run blast-radius inspection, rollback checkpoints, and dual-approval gates enforced through 6-role RBAC (Super Admin, Tenant Admin, Ops Engineer, Approver, Auditor, Viewer). Every recorded action appears in Audit & Compliance.',
    },
    {
      q: 'Which compliance frameworks are mapped in Audit & Compliance?',
      a: 'The Audit & Compliance module maps operational logs and approval records to SOC 2 Type II, ISO/IEC 27001:2022, HIPAA Security Rule, and PCI-DSS v4.0.',
    },
    {
      q: 'Is the dashboard on the landing page showing live customer data?',
      a: 'No. The interactive dashboard on the landing page runs simulated preview data locally so you can inspect workflows and agent steps without signing in. Sign in to explore the full role-gated console.',
    },
  ];

  const roleWorkflows = [
    {
      quote:
        'Configure observability connectors, maintain alert routing rules, upload team SOPs into executable skills, and review AWS compute and AI token spend across the tenant.',
      name: 'Tenant Admin & SRE Lead',
      role: 'Integrations · Skills & SOPs · AI FinOps Agent',
      initials: 'TA',
    },
    {
      quote:
        'Investigate correlated root causes in Correlation & Detection, query incident context with Healix Chatbot, preview blast-radius impacts, and gate high-risk playbooks behind sign-off.',
      name: 'Ops Engineer & Approver',
      role: 'Observability · Remediation · Approval Gates',
      initials: 'OE',
    },
    {
      quote:
        'Review read-only cryptographic logs of automated actions, human approvals, and rollbacks, and export compliance reports for SOC 2 Type II, ISO 27001, HIPAA, and PCI-DSS.',
      name: 'Auditor & Security Team',
      role: 'Audit & Compliance · AI Governance',
      initials: 'AU',
    },
  ];

  return (
    <>
      {/* SECURITY & GOVERNANCE */}
      <section id="security-section" className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-24 scroll-mt-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-400">
              <Lock className="w-3.5 h-3.5 text-sky-400" />
              <span>Security &amp; Governance</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              Built-in Guardrails &amp; Auditability
            </h2>
          </div>
          <p className="text-sm text-zinc-400 max-w-sm leading-relaxed">
            Control who can run remediation, monitor model quality drift, and maintain verifiable records for compliance reviews.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              title: '6-Role Access Control',
              desc: 'Module-level permissions and approval authority separated across Super Admin, Tenant Admin, Ops Engineer, Approver, Auditor, and Viewer.',
              Icon: ShieldCheck,
            },
            {
              title: 'AI Governance & Kill-Switches',
              desc: 'Track model inventory, token spend rates, and quality drift alerts inside AI Governance, with immediate kill-switches to halt any model.',
              Icon: Activity,
            },
            {
              title: 'Compliance-Ready Audit Logs',
              desc: 'Cryptographic records of playbook runs, human approvals, and rollbacks mapped to SOC 2 Type II, ISO 27001, HIPAA, and PCI-DSS v4.0.',
              Icon: Lock,
            },
          ].map(({ title, desc, Icon }) => (
            <div
              key={title}
              className="rounded-2xl border border-white/[0.09] p-7 space-y-4"
              style={{
                background:
                  'linear-gradient(180deg, rgba(14, 18, 30, 0.85) 0%, rgba(7, 8, 13, 0.96) 100%)',
              }}
            >
              <div className="w-10 h-10 rounded-xl bg-[#006CFF]/15 border border-sky-400/25 flex items-center justify-center text-sky-400">
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-semibold text-white">{title}</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ROLE WORKFLOWS (replaces fictional testimonials with actual platform workflows) */}
      <section className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-400">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Operational Workflows</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              Designed for every role
            </h2>
          </div>
          <p className="text-sm text-zinc-400 max-w-sm leading-relaxed">
            Each RBAC role opens the exact modules and approvals required for its responsibility.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {roleWorkflows.map((t) => (
            <article
              key={t.name}
              className="rounded-2xl bg-[#07080D] border border-white/[0.11] p-7 flex flex-col justify-between gap-7"
            >
              <p className="text-sm text-zinc-200 leading-relaxed">{t.quote}</p>
              <div className="flex items-center gap-3 pt-4 border-t border-white/[0.07]">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-amber-500/30 to-blue-600/40 border border-white/15 flex items-center justify-center text-xs font-semibold text-white shrink-0">
                  {t.initials}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{t.name}</p>
                  <p className="text-xs text-zinc-400 truncate">{t.role}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* PRICING — Exact Replica of Image 2 Bottom-Right */}
      <section id="pricing-section" className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-24 scroll-mt-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-400">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>Pricing</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              Flexible Plans for Every Team
            </h2>
          </div>
          <p className="text-sm text-zinc-400 max-w-sm leading-relaxed">
            Choose the plan that fits your infrastructure team and scales with your clusters.
          </p>
        </div>

        {/* Exact COSMOQ Monthly | Yearly 30% off Toggle */}
        <div className="mb-8">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0D0E14] border border-white/[0.1]">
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

        {/* 3 Deep Navy-Cobalt Bottom-Glow Pricing Cards (Exact Image 2 Bottom-Right) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          {/* Tier 1: Core ($49/month) */}
          <div
            className="rounded-2xl border border-white/[0.1] p-7 flex flex-col justify-between"
            style={{
              background:
                'linear-gradient(180deg, #090B12 0%, #090D1A 55%, rgba(16, 48, 128, 0.42) 100%)',
            }}
          >
            <div>
              <p className="text-sm font-medium text-zinc-300 mb-2">Core</p>
              <div className="flex items-baseline gap-1.5 font-mono tabular-nums mb-1">
                <span className="text-4xl font-semibold text-white">
                  {billing === 'monthly' ? '$49' : '$34'}
                </span>
                <span className="text-xs text-zinc-400">/cluster · mo</span>
              </div>
              <p className="text-[11px] text-zinc-500 mb-6">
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
                  'Overview & Observability views',
                  'Correlation & Detection grouping',
                  'Healix Chatbot assistant',
                  'Skills & SOPs document library',
                  'Standard integration connectors',
                ].map((f) => (
                  <li key={f} className="flex items-center gap-2.5">
                    <span className="w-4 h-4 rounded-full bg-white text-black flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5" />
                    </span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Tier 2: Autopilot ($99/month) */}
          <div
            className="rounded-2xl border border-sky-400/35 p-7 flex flex-col justify-between"
            style={{
              background:
                'linear-gradient(180deg, #090C16 0%, #0A132B 55%, rgba(28, 86, 204, 0.52) 100%)',
            }}
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-sm font-medium text-sky-300">Autopilot</p>
                <span className="text-[11px] font-medium text-amber-300">Most popular</span>
              </div>
              <div className="flex items-baseline gap-1.5 font-mono tabular-nums mb-1">
                <span className="text-4xl font-semibold text-white">
                  {billing === 'monthly' ? '$99' : '$69'}
                </span>
                <span className="text-xs text-zinc-400">/cluster · mo</span>
              </div>
              <p className="text-[11px] text-sky-200/70 mb-6">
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
                  'Remediation playbook engine',
                  'Blast-radius dry-run simulation',
                  'SOP-to-Skill extraction workflows',
                  'AI Governance & drift alerts',
                ].map((f) => (
                  <li key={f} className="flex items-center gap-2.5">
                    <span className="w-4 h-4 rounded-full bg-white text-black flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5" />
                    </span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Tier 3: HyperScale Enterprise */}
          <div
            className="rounded-2xl border border-white/[0.1] p-7 flex flex-col justify-between"
            style={{
              background:
                'linear-gradient(180deg, #090B12 0%, #091020 55%, rgba(16, 48, 128, 0.38) 100%)',
            }}
          >
            <div>
              <p className="text-xs font-medium text-zinc-400 mb-1">Enterprise governance</p>
              <h3 className="text-3xl font-semibold text-white tracking-tight mb-3">HyperScale</h3>
              <p className="text-xs text-zinc-400 leading-relaxed mb-6">
                Multi-tenant administration, FinOps cost tracking, and compliance exports for large operations teams.
              </p>

              <ul className="space-y-3 text-xs sm:text-sm text-zinc-200 mb-8">
                {[
                  'Multi-Tenant Admin & 6-role RBAC',
                  'AI FinOps Agent & SLM routing',
                  'Audit & Compliance reporting',
                  'SOC 2, ISO 27001, HIPAA, PCI-DSS',
                ].map((f) => (
                  <li key={f} className="flex items-center gap-2.5">
                    <span className="w-4 h-4 rounded-full bg-white text-black flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5" />
                    </span>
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
      <section id="faq-section" className="w-full max-w-4xl mx-auto px-5 sm:px-8 py-20 sm:py-24 scroll-mt-24">
        <div className="text-center space-y-3 mb-12">
          <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-400">
            <Terminal className="w-3.5 h-3.5 text-sky-400" />
            <span>FAQ</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            Frequently Asked Questions
          </h2>
          <p className="text-sm text-zinc-400">
            Practical answers about modules, integrations, governance, and the interactive preview.
          </p>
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
