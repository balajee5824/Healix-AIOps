import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Compass, Play, X } from 'lucide-react';
import { Navbar } from './Navbar';
import { HeroCinematicBackdrop } from './landing/HeroCinematicBackdrop';
import { GlassDashboard3D } from './landing/GlassDashboard3D';
import {
  StorylineProblemSection,
  StorylineVisionSection,
} from './landing/StorylineProblemVision';
import {
  InteractiveModuleExplorer,
  ProductShowcaseTab,
} from './landing/InteractiveModuleExplorer';
import { AICoreShowcase } from './landing/AICoreShowcase';
import {
  EcosystemWorkflowSection,
  RealApplicationsSection,
  EnterpriseReadinessSection,
  WhyAndConversionSections,
} from './landing/EnterpriseStorySections';
import { INTEGRATION_LOGOS, IntegrationLogoMark } from './landing/IntegrationLogos';
import { PlatformTourOverlay } from './tour/PlatformTourOverlay';
import { ErrorBoundary } from './ErrorBoundary';
import { GeminiChatbotWidget } from './chat/GeminiChatbotWidget';

interface LandingPageProps {
  onOpenLogin: () => void;
  onOpenRegister: () => void;
}

const COSMOQ_GLOW_BUTTON_STYLE: React.CSSProperties = {
  border: '1px solid rgba(147, 197, 253, 0.52)',
  boxShadow:
    '-8px 0 22px -4px rgba(245, 158, 11, 0.55), 8px 0 26px -4px rgba(37, 99, 235, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.08) inset',
};

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenLogin, onOpenRegister }) => {
  const [showDemoModal, setShowDemoModal] = useState(false);
  const [showPlatformTour, setShowPlatformTour] = useState(false);
  const [demoTriggerCount, setDemoTriggerCount] = useState(0);
  const [activeProductTab, setActiveProductTab] = useState<ProductShowcaseTab>('operations');
  const scrollProgressRef = useRef(0);

  useEffect(() => {
    const updateScroll = () => {
      const heroEl = document.getElementById('hero-section');
      const heroHeight = heroEl ? Math.max(heroEl.offsetHeight, window.innerHeight) : window.innerHeight;
      scrollProgressRef.current = Math.min(Math.max(window.scrollY / (heroHeight * 0.85), 0), 1);
    };
    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('resize', updateScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateScroll);
      window.removeEventListener('resize', updateScroll);
    };
  }, []);

  useEffect(() => {
    if (!showDemoModal) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDemoModal(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [showDemoModal]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const navigateToModuleTab = (tab: ProductShowcaseTab) => {
    setActiveProductTab(tab);
    scrollToSection('products-section');
  };

  const handleWatchAgentDemo = () => {
    setDemoTriggerCount((count) => count + 1);
    scrollToSection('live-preview-section');
  };

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#000000] text-white selection:bg-[#006CFF]/35 selection:text-white relative overflow-x-clip flex flex-col">
      {/* Ultra-subtle anti-banding film grain over dark obsidian gradients */}
      <div
        aria-hidden="true"
        className="healix-film-grain pointer-events-none fixed inset-0 z-[2] opacity-[0.028]"
      />
      {/* COSMOQ 3-Zone Floating Header */}
      <Navbar
        onOpenLogin={onOpenLogin}
        onOpenRegister={onOpenRegister}
        onOpenDemo={() => setShowDemoModal(true)}
      />

      <main className="flex-1 relative z-10 w-full">
        {/* ====================================================================
            1. HERO — SOLAR-AMBER / ELECTRIC-COBALT AURORA + ECLIPSE HORIZON + LIVE 3D DASHBOARD
            ==================================================================== */}
        <section
          id="hero-section"
          className="relative w-full overflow-hidden bg-[#000000] pt-24 sm:pt-26 md:pt-28 pb-16 sm:pb-24"
        >
          {/* Full-bleed Cinematic Architectural Backdrop + Atmospheric Video & WebGL Horizon */}
          <HeroCinematicBackdrop scrollProgressRef={scrollProgressRef} />

          <div className="relative z-10 max-w-5xl mx-auto px-5 sm:px-8 flex flex-col items-center text-center">
            {/* Subtle dark bordered announcement pill matching COSMOQ GIF/PNG */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
              className="inline-flex items-center px-4 py-1.5 rounded-full border border-white/[0.14] bg-white/[0.04] text-xs font-medium text-zinc-200/90 mb-5"
            >
              Multi-Tenant AIOps · Built for Scale
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="font-semibold tracking-[-0.035em] text-white mb-4 max-w-4xl"
              style={{ fontSize: 'clamp(2.55rem, 5.9vw, 4.75rem)', lineHeight: 1.04 }}
            >
              Autonomous incident
              <br />
              response for hybrid &amp; cloud ops
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.34, ease: [0.16, 1, 0.3, 1] }}
              className="text-sm sm:text-base text-zinc-200/85 max-w-2xl mx-auto mb-7 leading-relaxed font-normal"
            >
              Correlate noisy alerts, diagnose root cause from your telemetry and SOPs, and execute guarded remediation playbooks across on-premises data centers, VMware, bare-metal Kubernetes, AWS, Azure, and GCP.
            </motion.p>

            {/* Signature COSMOQ Dual-Spectrum Glowing-Rim CTA + Watch AI Agent in Action */}
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.7, delay: 0.42, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-wrap items-center justify-center gap-3 mb-12 sm:mb-14"
            >
              <button
                type="button"
                id="hero-start-free-cta"
                onClick={onOpenRegister}
                className="h-11 px-8 rounded-xl bg-[#07080D] text-white font-medium text-sm hover:bg-[#0E111E] transition-all hover:scale-[1.02] cursor-pointer flex items-center justify-center whitespace-nowrap"
                style={COSMOQ_GLOW_BUTTON_STYLE}
              >
                Get Started
              </button>
              <button
                type="button"
                id="hero-watch-agent-cta"
                onClick={handleWatchAgentDemo}
                className="h-11 px-6 rounded-xl bg-white/[0.04] border border-white/[0.14] text-zinc-100 font-medium text-sm hover:bg-white/[0.09] hover:border-white/[0.24] transition-colors cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>Watch AI Agent in Action</span>
              </button>
            </motion.div>
          </div>

          {/* Unified Interactive AIOps Hero Dashboard (includes native Healix Agent Stream) */}
          <div className="relative z-10">
            <GlassDashboard3D
              onOpenWorkspace={onOpenLogin}
              autoPlayDemoSignal={demoTriggerCount}
            />
          </div>

          {/* Quiet interactive preview & Platform Tour links tucked cleanly underneath the dashboard */}
          <div className="relative z-10 mt-6 flex flex-wrap items-center justify-center gap-6">
            <button
              type="button"
              id="hero-platform-tour-cta"
              onClick={() => setShowPlatformTour(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-white transition-colors cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Take Platform Tour</span>
            </button>
            <button
              type="button"
              id="hero-live-demo-cta"
              onClick={() => setShowDemoModal(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <span>Preview role-based console</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* ====================================================================
            CONNECTED STACK TRUST STRIP
            ==================================================================== */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.35 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-6xl mx-auto px-5 sm:px-8 pt-6 pb-12 sm:pb-16"
        >
          <p className="text-center text-xs font-mono uppercase tracking-[0.16em] text-zinc-500 mb-6">
            Unified across on-premises data centers, public clouds, alerting, and ITSM
          </p>
          <div className="relative overflow-hidden border-y border-white/[0.07] py-6">
            <div className="pointer-events-none absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-black to-transparent z-10" />
            <div className="pointer-events-none absolute inset-y-0 right-0 w-20 bg-gradient-to-l from-black to-transparent z-10" />
            <div className="flex w-max items-center gap-12 sm:gap-16 animate-healix-marquee hover:[animation-play-state:paused]">
              {[...INTEGRATION_LOGOS, ...INTEGRATION_LOGOS].map((partner, idx) => (
                <div
                  key={`${partner.id}-${idx}`}
                  className="flex items-center gap-2.5 text-zinc-400/80 hover:text-white transition-colors select-none shrink-0"
                >
                  <IntegrationLogoMark id={partner.id} className="w-4 h-4 shrink-0 opacity-90" />
                  <span className="text-xs sm:text-[13px] font-medium tracking-[0.06em]">
                    {partner.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </motion.section>

        {/* SECTION 1: THE PROBLEM */}
        <StorylineProblemSection onNavigateModuleTab={navigateToModuleTab} />

        {/* SECTION 2: THE PLATFORM VISION + INTERACTIVE 3D ARCHITECTURE */}
        <StorylineVisionSection onNavigateModuleTab={navigateToModuleTab} />

        {/* SECTION 3: EXPLORE THE PLATFORM */}
        <InteractiveModuleExplorer
          controlledTab={activeProductTab}
          onTabChange={setActiveProductTab}
          onOpenLogin={onOpenLogin}
          onStartTour={() => setShowPlatformTour(true)}
        />

        {/* SECTION 4: AI AT THE CORE (SLM ROUTING, COPILOT, KILL-SWITCH) */}
        <AICoreShowcase
          onOpenLogin={onOpenLogin}
          onOpenRegister={onOpenRegister}
        />

        {/* SECTION 5: HOW EVERYTHING WORKS TOGETHER */}
        <EcosystemWorkflowSection onOpenDemo={() => setShowDemoModal(true)} />

        {/* SECTION 6: REAL BUSINESS APPLICATIONS */}
        <RealApplicationsSection onOpenLogin={onOpenLogin} />

        {/* SECTION 7: ENTERPRISE READINESS (6-ROLE RBAC & COMPLIANCE) */}
        <EnterpriseReadinessSection onOpenLogin={onOpenLogin} />

        {/* SECTION 8: WHY HEALIX, 3 STEPS, PRICING & FAQ */}
        <WhyAndConversionSections
          onOpenRegister={onOpenRegister}
          onOpenLogin={onOpenLogin}
          onOpenDemo={() => setShowDemoModal(true)}
        />

        {/* ====================================================================
            SECTION 9: FINAL CTA & PLANETARY HORIZON FOOTER
            ==================================================================== */}
        <footer
          id="footer-section"
          className="relative w-full overflow-hidden bg-[#000000] pt-24 sm:pt-32 pb-12 border-t border-white/[0.08]"
        >
          {/* Dual-spectrum solar-amber (left) & electric-cobalt (right) cosmic glow */}
          <div
            className="pointer-events-none absolute inset-x-0 top-16 h-[540px] z-0"
            style={{
              background:
                'radial-gradient(ellipse 36% 52% at 24% 62%, rgba(245, 158, 11, 0.22) 0%, rgba(234, 88, 12, 0.06) 45%, transparent 72%), radial-gradient(ellipse 38% 54% at 76% 60%, rgba(37, 99, 235, 0.26) 0%, rgba(56, 189, 248, 0.09) 45%, transparent 72%)',
            }}
          />

          {/* Top CTA Header */}
          <div className="relative z-10 max-w-3xl mx-auto px-5 sm:px-8 text-center">
            <h2 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-white leading-[1.08] mb-4">
              Run Healix across
              <br />
              your infrastructure
            </h2>
            <p className="text-sm sm:text-base text-zinc-400 max-w-md mx-auto mb-8 leading-relaxed">
              Sign in to explore multi-tenant dashboards, Shadow Mode dry-runs, SLM routing, and SHA-256 compliance packs across all six RBAC roles.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                id="footer-try-free-cta"
                onClick={onOpenRegister}
                className="h-11 px-8 rounded-xl bg-[#07080D] text-white font-medium text-sm hover:bg-[#0D101B] transition-colors cursor-pointer"
                style={COSMOQ_GLOW_BUTTON_STYLE}
              >
                Get Started
              </button>
              <button
                type="button"
                onClick={onOpenLogin}
                className="h-11 px-6 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.14] text-zinc-100 text-sm font-medium transition-colors cursor-pointer"
              >
                Launch Console Preview
              </button>
            </div>
          </div>

          {/* Luminous Planetary Eclipse Horizon + Giant Gradient Wordmark */}
          <div className="relative z-10 w-full mt-14 sm:mt-16 pt-8 pb-6 flex flex-col items-center justify-center overflow-hidden">
            {/* Curved planetary atmosphere rim */}
            <div
              className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-[48%] w-[145%] sm:w-[125%] max-w-[1680px] aspect-[2.6/1] rounded-[50%]"
              style={{
                background:
                  'radial-gradient(ellipse 68% 36% at 50% 0%, rgba(255, 255, 255, 0.22) 0%, rgba(11, 13, 24, 0.96) 24%, #000000 58%)',
                boxShadow:
                  '0 -14px 65px -6px rgba(245, 158, 11, 0.42), 0 -18px 80px -4px rgba(37, 99, 235, 0.52), 0 -2px 0 0 rgba(255, 255, 255, 0.72)',
              }}
            />

            {/* Giant luminous HEALIX display wordmark */}
            <div className="relative z-10 w-full max-w-6xl mx-auto px-4 text-center select-none">
              <span
                className="block font-bold uppercase tracking-[0.08em] leading-[0.9] bg-clip-text text-transparent"
                style={{
                  fontSize: 'clamp(4rem, 15vw, 11.25rem)',
                  backgroundImage:
                    'linear-gradient(90deg, #F59E0B 0%, #FDE68A 24%, #FFFFFF 50%, #93C5FD 76%, #38BDF8 100%)',
                  filter: 'drop-shadow(0 0 28px rgba(56, 189, 248, 0.28))',
                }}
              >
                HEALIX
              </span>
            </div>
          </div>

          {/* 4-Column Footer Navigation resting over the dark planetary surface */}
          <div className="relative z-20 max-w-6xl mx-auto px-5 sm:px-8 pt-10 sm:pt-14">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 sm:gap-10 pb-12 border-b border-white/[0.08]">
              <div>
                <h3 className="text-xs font-semibold text-white mb-4">Storyline</h3>
                <ul className="space-y-2.5 text-xs text-zinc-400">
                  <li>
                    <button
                      type="button"
                      onClick={() => scrollToSection('problem-section')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      The Problem
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => scrollToSection('about-section')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      3D Vision
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => scrollToSection('features-section')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      AI at the Core
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => scrollToSection('pricing-section')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Pricing
                    </button>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-white mb-4">Core Modules</h3>
                <ul className="space-y-2.5 text-xs text-zinc-400">
                  <li>
                    <button
                      type="button"
                      onClick={() => navigateToModuleTab('operations')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Decision Engine
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => navigateToModuleTab('operations')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Visual Playbooks &amp; Shadow Mode
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => navigateToModuleTab('operations')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Observability &amp; On-Call
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => navigateToModuleTab('ai_knowledge')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      AI Router &amp; Living SOPs
                    </button>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-white mb-4">Workspace</h3>
                <ul className="space-y-2.5 text-xs text-zinc-400">
                  <li>
                    <button
                      type="button"
                      onClick={onOpenLogin}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Sign In
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={onOpenRegister}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Start Free Trial
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setShowPlatformTour(true)}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Platform Tour
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setShowDemoModal(true)}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Interactive Preview
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => scrollToSection('faq-section')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      FAQ
                    </button>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-white mb-4">Governance</h3>
                <ul className="space-y-2.5 text-xs text-zinc-400">
                  <li>
                    <button
                      type="button"
                      onClick={() => navigateToModuleTab('governance')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      AI Governance &amp; Kill-Switch
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => scrollToSection('security-section')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Audit &amp; Evidence Packs
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => navigateToModuleTab('governance')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      AI FinOps Auto-Reclaim
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => navigateToModuleTab('governance')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Status Page &amp; SLA Analytics
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => scrollToSection('security-section')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Onboarding &amp; 6-Role RBAC
                    </button>
                  </li>
                </ul>
              </div>
            </div>

            <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
              <p>&copy; {new Date().getFullYear()} Healix. All rights reserved.</p>
              <p className="font-mono text-[11px] text-zinc-500">
                Autonomous Incident Response &amp; AIOps Governance
              </p>
            </div>
          </div>
        </footer>
      </main>

      {/* Interactive Demo Modal */}
      {showDemoModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm"
          onClick={() => setShowDemoModal(false)}
        >
          <div
            className="bg-[#07080D] border border-white/[0.12] rounded-2xl p-6 sm:p-7 max-w-lg w-full space-y-5 shadow-2xl relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#006CFF]/20 border border-[#65A5FF]/35 flex items-center justify-center text-[#65A5FF] shrink-0">
                  <Play className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="preview-modal-title" className="text-base font-semibold text-white">Interactive Healix Preview</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Explore the live authenticated AIOps workspace
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowDemoModal(false)}
                className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-zinc-300 leading-relaxed">
              Healix includes a multi-tenant Role-Based Access Control (RBAC) engine supporting 6 enterprise roles: Super Admin, Tenant Admin, Ops Engineer, Approver, Auditor, and Viewer.
            </p>

            <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-1.5">
              <span className="text-xs font-semibold text-[#93C5FD] block">Instant Access Mode</span>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Sign in with your Google account or use the 1-click RBAC role selector on the sign-in screen to preview any role immediately.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowDemoModal(false);
                  setShowPlatformTour(true);
                }}
                className="px-4 py-2 rounded-xl text-sm font-medium text-sky-300 hover:text-white bg-[#006CFF]/12 hover:bg-[#006CFF]/24 border border-sky-400/30 transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Take Tour</span>
              </button>
              <button
                type="button"
                onClick={() => setShowDemoModal(false)}
                className="px-4 py-2 rounded-xl text-sm font-medium text-zinc-300 hover:text-white bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDemoModal(false);
                  onOpenLogin();
                }}
                className="px-5 py-2 rounded-xl text-sm font-semibold text-black bg-white hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                Launch Workspace
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive 8-Step Platform Tour (Landing Mode) */}
      <PlatformTourOverlay
        isOpen={showPlatformTour}
        mode="landing"
        onClose={() => setShowPlatformTour(false)}
        onLaunchConsole={onOpenLogin}
      />

      {/* Global Multi-Turn Healix Product Q&A Widget */}
      <GeminiChatbotWidget
        mode="landing"
        tenantName="Healix"
        currentModule="Landing Page"
        onLaunchAgentDemo={handleWatchAgentDemo}
      />
    </div>
  );
};
