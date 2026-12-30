import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  GraduationCap,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  PLATFORM_TOUR_STEPS,
  TOUR_MODULE_CATALOG,
  TOUR_STORAGE_KEY,
} from '../../lib/platformTourData';
import {
  markPersonaTourCompleted,
} from '../../lib/onboardingData';
import { UserRole, ModuleId } from '../../types';
import { PersonaConfig, PersonaTourStep } from '../../types/onboarding';
import { PersonaAvatar } from '../ui/PersonaAvatar';

interface PlatformTourOverlayProps {
  isOpen: boolean;
  mode: 'console' | 'landing';
  userRole?: UserRole;
  userUid?: string | null;
  personaConfig?: PersonaConfig | null;
  isPreviewRun?: boolean;
  onClose: () => void;
  onComplete?: () => void;
  onNavigateModule?: (moduleId: ModuleId) => void;
  onOpenCommandPalette?: () => void;
  onOpenOnboarding?: () => void;
  onLaunchConsole?: () => void;
  canAccessModule?: (moduleId: ModuleId) => boolean;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const PlatformTourOverlay: React.FC<PlatformTourOverlayProps> = ({
  isOpen,
  mode,
  userRole,
  userUid,
  personaConfig,
  isPreviewRun = false,
  onClose,
  onComplete,
  onNavigateModule,
  onOpenCommandPalette,
  onOpenOnboarding,
  onLaunchConsole,
  canAccessModule,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [moduleFilter, setModuleFilter] = useState<'all' | 'Core Operations' | 'Governance & Fleet'>('all');
  const [previewSearch, setPreviewSearch] = useState('');
  const [isMobile, setIsMobile] = useState(false);
  const prefersReduced = useReducedMotion();

  const activeSteps: PersonaTourStep[] = useMemo(() => {
    if (mode === 'console' && personaConfig?.tourSteps?.length) {
      return personaConfig.tourSteps;
    }
    return PLATFORM_TOUR_STEPS;
  }, [mode, personaConfig]);

  const totalSteps = activeSteps.length;
  const step = activeSteps[stepIndex] || activeSteps[0];
  const progressPct = totalSteps > 0 ? ((stepIndex + 1) / totalSteps) * 100 : 100;

  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
      setModuleFilter('all');
      setPreviewSearch('');
    }
  }, [isOpen, personaConfig?.role]);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check, { passive: true });
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    if (!isOpen || mode !== 'landing') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen, mode]);

  useEffect(() => {
    if (!isOpen || mode !== 'console' || !onNavigateModule || !step?.targetModule) return;
    if (isPreviewRun) return;
    if (canAccessModule && !canAccessModule(step.targetModule)) return;
    onNavigateModule(step.targetModule);
  }, [isOpen, mode, step?.targetModule, onNavigateModule, canAccessModule, isPreviewRun]);

  const measureTarget = useCallback(() => {
    if (!isOpen || mode !== 'console' || !step?.targetSelector) {
      setTargetRect(null);
      return;
    }
    const el = document.querySelector(step.targetSelector) as HTMLElement | null;
    if (!el) {
      setTargetRect(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) {
      setTargetRect(null);
      return;
    }
    setTargetRect({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    });
  }, [isOpen, mode, step?.targetSelector]);

  useEffect(() => {
    if (!isOpen || mode !== 'console') {
      setTargetRect(null);
      return;
    }
    measureTarget();
    const raf1 = window.setTimeout(measureTarget, 140);
    const raf2 = window.setTimeout(measureTarget, 340);
    window.addEventListener('resize', measureTarget, { passive: true });
    window.addEventListener('scroll', measureTarget, { passive: true });
    return () => {
      window.clearTimeout(raf1);
      window.clearTimeout(raf2);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget);
    };
  }, [isOpen, mode, measureTarget]);

  const markCompleted = useCallback(() => {
    if (isPreviewRun) return;
    try {
      localStorage.setItem(
        TOUR_STORAGE_KEY,
        JSON.stringify({ completed: true, completedAt: new Date().toISOString() })
      );
    } catch {
      // ignore
    }
    if (userRole) {
      markPersonaTourCompleted(userRole, userUid);
    }
    onComplete?.();
  }, [isPreviewRun, userRole, userUid, onComplete]);

  const handleFinish = useCallback(() => {
    markCompleted();
    onClose();
  }, [markCompleted, onClose]);

  const handleSkip = useCallback(() => {
    markCompleted();
    onClose();
  }, [markCompleted, onClose]);

  const handleNext = useCallback(() => {
    if (stepIndex >= totalSteps - 1) {
      handleFinish();
    } else {
      setStepIndex((i) => i + 1);
    }
  }, [stepIndex, totalSteps, handleFinish]);

  const handlePrev = useCallback(() => {
    setStepIndex((i) => Math.max(0, i - 1));
  }, []);

  const handleRestart = useCallback(() => {
    setStepIndex(0);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (!inInput && e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (!inInput && e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, handleNext, handlePrev]);

  const filteredModules = useMemo(() => {
    return TOUR_MODULE_CATALOG.filter((m) =>
      moduleFilter === 'all' ? true : m.group === moduleFilter
    );
  }, [moduleFilter]);

  const searchPreviewItems = useMemo(() => {
    const q = previewSearch.trim().toLowerCase();
    if (!q) return TOUR_MODULE_CATALOG.slice(0, 4);
    return TOUR_MODULE_CATALOG.filter(
      (m) => m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)
    ).slice(0, 4);
  }, [previewSearch]);

  const consoleCardStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (mode !== 'console' || isMobile || !targetRect) return undefined;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardW = Math.min(460, vw - 32);
    const preferredH = Math.min(620, vh - 40);
    const gap = 18;

    if (targetRect.left < vw * 0.35 && targetRect.left + targetRect.width + gap + cardW < vw - 16) {
      const top = Math.max(24, Math.min(targetRect.top, vh - preferredH - 16));
      return {
        position: 'fixed',
        top,
        left: targetRect.left + targetRect.width + gap,
        width: cardW,
        maxHeight: Math.max(280, vh - top - 16),
      };
    }

    if (targetRect.top < 120) {
      const left = Math.max(
        16,
        Math.min(targetRect.left + targetRect.width - cardW, vw - cardW - 16)
      );
      const top = Math.max(24, Math.min(targetRect.top + targetRect.height + gap, vh - 360));
      return {
        position: 'fixed',
        top,
        left,
        width: cardW,
        maxHeight: Math.max(280, vh - top - 16),
      };
    }

    return undefined;
  }, [mode, isMobile, targetRect]);

  if (!isOpen || !step || typeof document === 'undefined') return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;
  const useCenteredLayout = mode === 'landing' || !targetRect || (!isMobile && !consoleCardStyle);
  const accentHex = personaConfig?.accentHex || '#18B8E6';

  const surfaceClass =
    mode === 'landing'
      ? 'bg-[#0B0D14] border-white/[0.14] text-white'
      : 'bg-[var(--hx-surface-raised)] border-[var(--hx-border-strong)] text-[var(--hx-text-primary)]';

  const cardBody = (
    <motion.div
      key="tour-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="platform-tour-title"
      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.985 }}
      transition={{ duration: prefersReduced ? 0.01 : 0.22, ease: [0.16, 1, 0.3, 1] }}
      style={consoleCardStyle}
      className={
        consoleCardStyle
          ? `z-[90] rounded-[22px] border shadow-2xl overflow-hidden flex flex-col max-h-[calc(100vh-100px)] max-h-[calc(100dvh-100px)] ${surfaceClass}`
          : isMobile && mode === 'console'
          ? `fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))] z-[90] rounded-[22px] border shadow-2xl overflow-hidden flex flex-col max-h-[82dvh] ${surfaceClass}`
          : `relative z-[90] w-full max-w-2xl rounded-[24px] border shadow-2xl overflow-hidden flex flex-col max-h-[88dvh] ${surfaceClass}`
      }
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Progress Bar */}
      <div className="h-1.5 w-full bg-[var(--hx-surface-inset)] shrink-0">
        <div
          className="h-full transition-all duration-300"
          style={{
            width: `${progressPct}%`,
            background: `linear-gradient(90deg, ${accentHex} 0%, #38BDF8 100%)`,
          }}
        />
      </div>

      {/* Header */}
      <div className={`px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0 ${mode === 'landing' ? 'border-white/[0.08]' : 'border-[var(--hx-border)]'}`}>
        <div className="flex items-center gap-3 min-w-0">
          {mode === 'console' && (personaConfig?.role || userRole) ? (
            <PersonaAvatar
              role={personaConfig?.role || userRole}
              size="md"
              className="shrink-0"
            />
          ) : (
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border border-[var(--hx-border)]"
              style={{ backgroundColor: `${accentHex}22`, color: accentHex }}
            >
              <Compass className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`text-[11px] font-mono tabular-nums ${mode === 'landing' ? 'text-zinc-400' : 'text-[var(--hx-text-muted)]'}`}>
                {step.eyebrow} · {stepIndex + 1} / {totalSteps}
              </span>
              {personaConfig && mode === 'console' && (
                <span
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full border"
                  style={{
                    color: accentHex,
                    backgroundColor: `${accentHex}18`,
                    borderColor: `${accentHex}44`,
                  }}
                >
                  {isPreviewRun ? `Preview · ${personaConfig.personaLabel}` : personaConfig.personaLabel}
                </span>
              )}
            </div>
            <h2
              id="platform-tour-title"
              className={`text-sm sm:text-base font-semibold truncate mt-0.5 ${mode === 'landing' ? 'text-white' : 'text-[var(--hx-text-primary)]'}`}
            >
              {step.title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {stepIndex > 0 && (
            <button
              type="button"
              onClick={handleRestart}
              title="Restart tour"
              aria-label="Restart tour"
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${mode === 'landing' ? 'text-zinc-400 hover:text-white hover:bg-white/[0.08]' : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface-inset)]'}`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit platform tour"
            title="Exit tour (Esc)"
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${mode === 'landing' ? 'text-zinc-400 hover:text-white hover:bg-white/[0.08]' : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface-inset)]'}`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="px-5 py-4 overflow-y-auto space-y-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={step.id}
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
            transition={{ duration: prefersReduced ? 0.01 : 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-4"
          >
            <p className={`text-sm leading-relaxed ${mode === 'landing' ? 'text-zinc-300' : 'text-[var(--hx-text-secondary)]'}`}>
              {step.summary}
            </p>

            {/* Key Highlights */}
            <ul className="space-y-2">
              {step.highlights.map((item) => (
                <li
                  key={item}
                  className={`flex items-start gap-2.5 text-xs sm:text-[13px] leading-snug ${mode === 'landing' ? 'text-zinc-200' : 'text-[var(--hx-text-primary)]'}`}
                >
                  <span
                    className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                    style={{ backgroundColor: `${accentHex}22`, color: accentHex }}
                  >
                    <Check className="w-2.5 h-2.5" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            {/* Interactive Module Explorer */}
            {step.interactiveAction === 'explore_modules' && (
              <div className={`pt-2 space-y-2.5 border-t ${mode === 'landing' ? 'border-white/[0.07]' : 'border-[var(--hx-border)]'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--hx-text-muted)]">
                    Interactive module directory
                  </span>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]">
                    {(['all', 'Core Operations', 'Governance & Fleet'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setModuleFilter(g)}
                        className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          moduleFilter === g
                            ? 'bg-[var(--hx-accent-primary)] text-white'
                            : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)]'
                        }`}
                      >
                        {g === 'all' ? 'All' : g === 'Core Operations' ? 'Core' : 'Governance'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                  {filteredModules.map((mod) => {
                    const allowed =
                      mode === 'landing' || !canAccessModule || canAccessModule(mod.id);
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        disabled={!allowed && mode === 'console'}
                        onClick={() => {
                          if (mode === 'console' && onNavigateModule && allowed) {
                            onNavigateModule(mod.id);
                          }
                        }}
                        className={`text-left p-2.5 rounded-xl border transition-colors bg-[var(--hx-surface-inset)] border-[var(--hx-border)] ${
                          mode === 'console' && allowed
                            ? 'hover:border-[var(--hx-accent-primary)]/50 cursor-pointer'
                            : 'opacity-70 cursor-default'
                        }`}
                      >
                        <p className="text-xs font-semibold text-[var(--hx-text-primary)] flex items-center justify-between gap-1">
                          <span className="truncate">{mod.name}</span>
                          {!allowed && mode === 'console' && (
                            <span className="text-[10px] font-normal text-[var(--hx-text-dim)]">RBAC</span>
                          )}
                        </p>
                        <p className="text-[11px] text-[var(--hx-text-muted)] leading-snug mt-0.5 line-clamp-2">
                          {mod.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Open Onboarding Hub CTA */}
            {step.interactiveAction === 'open_onboarding' && mode === 'console' && onOpenOnboarding && (
              <div className="pt-2 border-t border-[var(--hx-border)]">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenOnboarding();
                  }}
                  className="w-full h-10 px-4 rounded-xl bg-[var(--hx-surface-inset)] hover:bg-[var(--hx-surface)] border border-[var(--hx-border-strong)] text-xs font-semibold text-[var(--hx-accent-primary)] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>{step.interactiveLabel || 'Open Onboarding & RBAC Studio'}</span>
                </button>
              </div>
            )}

            {/* Interactive Search Demo */}
            {step.interactiveAction === 'open_command_palette' && (
              <div className={`pt-2 space-y-2.5 border-t ${mode === 'landing' ? 'border-white/[0.07]' : 'border-[var(--hx-border)]'}`}>
                {mode === 'console' && onOpenCommandPalette ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCommandPalette();
                    }}
                    className="w-full h-10 px-4 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-accent-primary)]/40 text-xs font-semibold text-[var(--hx-accent-primary)] flex items-center justify-center gap-2 transition-colors cursor-pointer hover:opacity-90"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>{step.interactiveLabel || 'Open Command Palette (⌘K)'}</span>
                  </button>
                ) : (
                  <div className="rounded-xl bg-[#07080D] border border-white/[0.09] overflow-hidden">
                    <div className="px-3 py-2 border-b border-white/[0.07] flex items-center gap-2">
                      <Search className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <input
                        type="text"
                        value={previewSearch}
                        onChange={(e) => setPreviewSearch(e.target.value)}
                        placeholder="Preview global search (e.g. FinOps, Audit, SOP)..."
                        aria-label="Preview global search"
                        className="w-full bg-transparent text-xs text-white placeholder-zinc-500 focus:outline-none"
                      />
                    </div>
                    <div className="divide-y divide-white/[0.05]">
                      {searchPreviewItems.map((m) => (
                        <div key={m.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-zinc-100">{m.name}</span>
                          <span className="text-[11px] text-zinc-500 truncate">{m.group}</span>
                        </div>
                      ))}
                      {searchPreviewItems.length === 0 && (
                        <p className="px-3 py-2.5 text-xs text-zinc-500">No matching modules.</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Business Value Callout */}
            <div className={`p-3 rounded-xl border text-xs leading-relaxed ${mode === 'landing' ? 'bg-[#07080D] border-white/[0.08] text-zinc-300' : 'bg-[var(--hx-surface-inset)] border-[var(--hx-border)] text-[var(--hx-text-secondary)]'}`}>
              <span className="font-semibold text-amber-500 inline-flex items-center gap-1 mr-1">
                <Sparkles className="w-3 h-3" /> Why it matters:
              </span>
              {step.valueLine}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Footer Navigation */}
      <div className={`px-5 py-3.5 border-t flex flex-wrap items-center justify-between gap-3 shrink-0 ${mode === 'landing' ? 'border-white/[0.08] bg-[#07080D]' : 'border-[var(--hx-border)] bg-[var(--hx-surface-inset)]/70'}`}>
        {/* Step Jump Dots */}
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Tour steps">
          {activeSteps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={idx === stepIndex}
              aria-label={`Go to step ${s.number}: ${s.title}`}
              onClick={() => setStepIndex(idx)}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === stepIndex ? 'w-5' : 'w-2 opacity-40 hover:opacity-75'
              }`}
              style={{
                backgroundColor: idx <= stepIndex ? accentHex : mode === 'landing' ? '#64748b' : 'var(--hx-text-dim)',
              }}
            />
          ))}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 ml-auto">
          {!isLast && (
            <button
              type="button"
              id="tour-skip-btn"
              onClick={handleSkip}
              className={`px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${mode === 'landing' ? 'text-zinc-400 hover:text-white' : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)]'}`}
            >
              Skip Tour
            </button>
          )}
          {!isFirst && (
            <button
              type="button"
              id="tour-prev-btn"
              onClick={handlePrev}
              className={`h-9 px-3 rounded-xl text-xs font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${mode === 'landing' ? 'text-zinc-200 hover:text-white bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.1]' : 'text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] bg-[var(--hx-surface)] border-[var(--hx-border-strong)]'}`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>
          )}
          {isLast && mode === 'landing' && onLaunchConsole && (
            <button
              type="button"
              onClick={() => {
                markCompleted();
                onClose();
                onLaunchConsole();
              }}
              className="h-9 px-3.5 rounded-xl text-xs font-medium text-sky-200 hover:text-white bg-[#006CFF]/20 hover:bg-[#006CFF]/35 border border-sky-400/40 transition-colors cursor-pointer"
            >
              Open Live Console
            </button>
          )}
          <button
            type="button"
            id="tour-next-btn"
            onClick={handleNext}
            className={`h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-opacity cursor-pointer hover:opacity-90 ${mode === 'landing' ? 'text-black bg-white' : 'text-white bg-[var(--hx-accent-primary)]'}`}
          >
            <span>{isFirst ? 'Start Tour' : isLast ? 'Finish Tour' : 'Next'}</span>
            {!isLast && <ArrowRight className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </motion.div>
  );

  return createPortal(
    <AnimatePresence>
      <div
        id="platform-tour-overlay"
        className={`fixed inset-0 z-[85] ${
          useCenteredLayout ? 'flex items-center justify-center p-4' : ''
        }`}
        onClick={onClose}
      >
        <div
          aria-hidden="true"
          className={`fixed inset-0 transition-opacity ${
            mode === 'console' && targetRect ? 'bg-black/55' : 'bg-black/70 backdrop-blur-sm'
          }`}
        />

        {mode === 'console' && targetRect && (
          <div
            aria-hidden="true"
            className="fixed pointer-events-none z-[88] rounded-xl transition-all duration-200"
            style={{
              top: targetRect.top - 5,
              left: targetRect.left - 5,
              width: targetRect.width + 10,
              height: targetRect.height + 10,
              border: `1.5px solid ${accentHex}`,
              boxShadow: `0 0 0 9999px rgba(0, 0, 0, 0.32), 0 0 28px ${accentHex}66`,
            }}
          />
        )}

        {cardBody}
      </div>
    </AnimatePresence>,
    document.body
  );
};
