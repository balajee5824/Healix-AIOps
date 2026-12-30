import React from 'react';
import { ArrowRight, Compass, Lightbulb, X } from 'lucide-react';
import { ModuleId } from '../../types';

interface ContextualTipBannerProps {
  tipId: string;
  title: string;
  message: string;
  accentHex?: string;
  ctaLabel?: string;
  onCtaClick?: () => void;
  onReplayTour?: () => void;
  onDismiss: (tipId: string) => void;
}

export const ContextualTipBanner: React.FC<ContextualTipBannerProps> = ({
  tipId,
  title,
  message,
  accentHex = '#18B8E6',
  ctaLabel,
  onCtaClick,
  onReplayTour,
  onDismiss,
}) => {
  return (
    <div
      id={`contextual-tip-${tipId}`}
      className="px-4 py-3 rounded-[16px] bg-[var(--hx-surface)] border border-[var(--hx-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-start gap-3 min-w-0">
        <span
          className="w-8 h-8 rounded-xl shrink-0 flex items-center justify-center border border-[var(--hx-border)] mt-0.5"
          style={{ backgroundColor: `${accentHex}1A`, color: accentHex }}
        >
          <Lightbulb className="w-4 h-4" />
        </span>
        <div className="min-w-0">
          <div className="text-[12.5px] font-semibold text-[var(--hx-text-primary)]">{title}</div>
          <p className="text-[12px] text-[var(--hx-text-muted)] leading-snug mt-0.5">{message}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 sm:pl-2">
        {onReplayTour && (
          <button
            type="button"
            onClick={onReplayTour}
            className="h-8 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] hover:border-[var(--hx-border-strong)] text-[11.5px] font-medium text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Tour</span>
          </button>
        )}
        {ctaLabel && onCtaClick && (
          <button
            type="button"
            onClick={onCtaClick}
            className="h-8 px-3 rounded-xl bg-[var(--hx-accent-primary-soft)] border border-[var(--border-brand)] text-[11.5px] font-semibold text-[var(--hx-accent-primary)] inline-flex items-center gap-1 cursor-pointer hover:opacity-90 whitespace-nowrap"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        )}
        <button
          type="button"
          aria-label="Dismiss tip"
          onClick={() => onDismiss(tipId)}
          className="p-1.5 rounded-lg text-[var(--hx-text-dim)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface-inset)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export interface OnboardingProgressCardProps {
  personaLabel: string;
  accentHex: string;
  completedCount: number;
  totalCount: number;
  onOpenOnboarding: (moduleId: ModuleId) => void;
  onReplayTour: () => void;
}

export const OnboardingProgressStrip: React.FC<OnboardingProgressCardProps> = ({
  personaLabel,
  accentHex,
  completedCount,
  totalCount,
  onOpenOnboarding,
  onReplayTour,
}) => {
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 100;
  return (
    <div
      id="overview-onboarding-strip"
      className="px-4 py-3.5 rounded-[18px] bg-[var(--hx-surface)] border border-[var(--hx-border)] flex flex-col md:flex-row md:items-center justify-between gap-3"
      style={{ boxShadow: 'var(--hx-shadow-card)' }}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="w-10 h-10 rounded-xl shrink-0 flex items-center justify-center border border-[var(--hx-border)] text-[12px] font-bold font-mono"
          style={{ backgroundColor: `${accentHex}1A`, color: accentHex }}
        >
          {pct}%
        </div>
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-[var(--hx-text-primary)] flex flex-wrap items-center gap-2">
            <span>{personaLabel} Onboarding</span>
            <span className="text-[11px] font-normal text-[var(--hx-text-muted)]">
              {completedCount} of {totalCount} steps complete
            </span>
          </div>
          <p className="text-[11.5px] text-[var(--hx-text-muted)] truncate mt-0.5">
            Finish your guided checklist or replay the persona walkthrough anytime.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onReplayTour}
          className="h-8 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] hover:border-[var(--hx-border-strong)] text-xs font-medium text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Compass className="w-3.5 h-3.5" />
          <span>Replay Tour</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenOnboarding('onboarding')}
          className="h-8 px-3.5 rounded-xl bg-[var(--hx-accent-primary)] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer hover:opacity-90"
        >
          <span>Continue</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
