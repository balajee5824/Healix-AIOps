import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Info,
  MoreVertical,
  Plus,
  Sparkles,
  XCircle,
} from 'lucide-react';

/* -------------------------------------------------------------------------- */
/*  1. ConsoleCard — independent rounded-20px card with generous padding      */
/* -------------------------------------------------------------------------- */
export interface ConsoleCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'hero' | 'inset' | 'promo';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export const ConsoleCard: React.FC<ConsoleCardProps> = ({
  variant = 'default',
  padding = 'md',
  className = '',
  style,
  children,
  ...rest
}) => {
  const padClass =
    padding === 'none'
      ? ''
      : padding === 'sm'
      ? 'p-5'
      : padding === 'lg'
      ? 'p-6 sm:p-8'
      : 'p-6';

  const bgClass =
    variant === 'inset'
      ? 'bg-[var(--hx-surface-inset)] border-[var(--hx-border)]'
      : variant === 'hero' || variant === 'promo'
      ? 'bg-[var(--hx-surface)] border-[var(--hx-border-strong)]'
      : 'bg-[var(--hx-surface)] border-[var(--hx-border)]';

  const mergedStyle: React.CSSProperties =
    variant === 'hero'
      ? { backgroundImage: 'var(--hx-hero-nebula)', boxShadow: 'var(--hx-shadow-card)', ...style }
      : variant === 'promo'
      ? { backgroundImage: 'var(--hx-promo-nebula)', boxShadow: 'var(--hx-shadow-card)', ...style }
      : variant === 'inset'
      ? { ...style }
      : { boxShadow: 'var(--hx-shadow-card)', ...style };

  return (
    <div
      className={`min-w-0 rounded-[20px] border transition-colors ${bgClass} ${padClass} ${className}`}
      style={mergedStyle}
      {...rest}
    >
      {children}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  2. ConsoleCardHeader — bold title + muted 1-line subtitle + right slot    */
/* -------------------------------------------------------------------------- */
export interface ConsoleCardHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export const ConsoleCardHeader: React.FC<ConsoleCardHeaderProps> = ({
  title,
  subtitle,
  action,
  className = '',
}) => (
  <div className={`flex flex-wrap items-start justify-between gap-3 min-w-0 ${className}`}>
    <div className="min-w-0 flex-1 space-y-1 basis-[220px]">
      <h2 className="text-[18px] sm:text-[19px] font-semibold tracking-[-0.02em] text-[var(--hx-text-primary)] leading-snug break-words">
        {title}
      </h2>
      {subtitle && (
        <p className="text-[13px] text-[var(--hx-text-muted)] leading-snug">
          {subtitle}
        </p>
      )}
    </div>
    {action && <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0">{action}</div>}
  </div>
);

/* -------------------------------------------------------------------------- */
/*  3. StatCard — oversized bold figure + comparison delta + subtle nebula    */
/* -------------------------------------------------------------------------- */
export interface StatCardProps {
  title: string;
  subtitle?: string;
  value: React.ReactNode;
  prefix?: string;
  delta?: string;
  deltaLabel?: string;
  deltaDirection?: 'up' | 'down' | 'neutral';
  metaLeft?: React.ReactNode;
  metaRight?: React.ReactNode;
  progressPercent?: number;
  hero?: boolean;
  onClick?: () => void;
  action?: React.ReactNode;
  className?: string;
  id?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  subtitle,
  value,
  prefix,
  delta,
  deltaLabel = 'Compared to last period',
  deltaDirection = 'neutral',
  metaLeft,
  metaRight,
  progressPercent,
  hero = false,
  onClick,
  action,
  className = '',
  id,
}) => {
  const deltaColor =
    deltaDirection === 'up'
      ? 'text-[var(--hx-success)]'
      : deltaDirection === 'down'
      ? 'text-[var(--hx-critical)]'
      : 'text-[var(--hx-accent-primary)]';

  return (
    <ConsoleCard
      id={id}
      variant={hero ? 'hero' : 'default'}
      onClick={onClick}
      className={`flex flex-col justify-between gap-4 ${
        onClick ? 'cursor-pointer hover:border-[var(--border-brand)]' : ''
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="text-[14px] font-semibold text-[var(--hx-text-primary)] truncate">
            {title}
          </div>
          {subtitle && (
            <div className="text-[12px] text-[var(--hx-text-muted)] truncate">
              {subtitle}
            </div>
          )}
        </div>
        {action}
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="flex items-baseline gap-1.5 min-w-0">
          {prefix && (
            <span className="text-xl sm:text-[24px] font-bold text-[var(--hx-accent-primary)] leading-none">
              {prefix}
            </span>
          )}
          <span className="text-[24px] sm:text-[28px] font-bold tracking-[-0.03em] text-[var(--hx-text-primary)] tabular-nums leading-none whitespace-nowrap">
            {value}
          </span>
        </div>

        {delta && (
          <div className="text-right space-y-0.5 shrink-0 max-w-[165px]">
            <div className="text-[11px] text-[var(--hx-text-dim)] truncate">{deltaLabel}</div>
            <div className={`inline-flex items-center gap-0.5 text-[13px] font-semibold tabular-nums ${deltaColor}`}>
              {deltaDirection === 'up' && <ArrowUpRight className="w-3.5 h-3.5" />}
              {deltaDirection === 'down' && <ArrowDownRight className="w-3.5 h-3.5" />}
              <span>{delta}</span>
            </div>
          </div>
        )}
      </div>

      {typeof progressPercent === 'number' && (
        <div className="space-y-1.5">
          <div className="h-1.5 w-full rounded-full bg-[var(--hx-surface-inset)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${Math.min(100, Math.max(0, progressPercent))}%`,
                background: 'linear-gradient(90deg, var(--hx-accent-primary-deep) 0%, var(--hx-accent-primary) 100%)',
              }}
            />
          </div>
        </div>
      )}

      {(metaLeft || metaRight) && (
        <div className="pt-3.5 border-t border-[var(--hx-border)] flex items-center justify-between gap-3 text-[12px] text-[var(--hx-text-muted)]">
          <div className="min-w-0 truncate">{metaLeft}</div>
          <div className="shrink-0 tabular-nums">{metaRight}</div>
        </div>
      )}
    </ConsoleCard>
  );
};

/* -------------------------------------------------------------------------- */
/*  4. PillToggle — segmented pill switch (e.g., 24h / Week / Month)          */
/* -------------------------------------------------------------------------- */
export interface PillToggleOption<T extends string> {
  id: T;
  label: string;
  count?: number | string;
  icon?: React.ReactNode;
}

export interface PillToggleProps<T extends string> {
  options: PillToggleOption<T>[];
  value: T;
  onChange: (next: T) => void;
  fullWidth?: boolean;
  size?: 'sm' | 'md';
  ariaLabel?: string;
  className?: string;
}

export function PillToggle<T extends string>({
  options,
  value,
  onChange,
  fullWidth = false,
  size = 'md',
  ariaLabel,
  className = '',
}: PillToggleProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex max-w-full overflow-x-auto no-scrollbar items-center p-1 rounded-[14px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-[10px] font-medium transition-all cursor-pointer whitespace-nowrap ${
              fullWidth ? 'flex-1' : 'shrink-0'
            } ${size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-[13px]'} ${
              active
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] shadow-sm border border-[var(--hx-border-strong)]'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            {opt.icon}
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  active ? 'text-[var(--hx-accent-primary)]' : 'text-[var(--hx-text-dim)]'
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  5. AvatarStack — overlapping circular initials/avatars + "+N" overflow    */
/* -------------------------------------------------------------------------- */
export interface AvatarItem {
  id: string;
  name: string;
  initials: string;
  imageUrl?: string;
  colorClass?: string;
  role?: string;
}

export interface AvatarStackProps {
  items: AvatarItem[];
  maxVisible?: number;
  overflowCount?: number;
  size?: 'sm' | 'md';
  onAdd?: () => void;
}

export const AvatarStack: React.FC<AvatarStackProps> = ({
  items,
  maxVisible = 3,
  overflowCount,
  size = 'md',
  onAdd,
}) => {
  const visible = items.slice(0, maxVisible);
  const extra = overflowCount ?? Math.max(0, items.length - maxVisible);
  const dim = size === 'sm' ? 'w-6 h-6 text-[10px]' : 'w-7 h-7 text-[11px]';

  return (
    <div className="flex items-center -space-x-2">
      {visible.map((item) => (
        <div
          key={item.id}
          title={item.role ? `${item.name} · ${item.role}` : item.name}
          className={`${dim} rounded-full overflow-hidden bg-gradient-to-tr ${
            item.colorClass || 'from-[#006CFF] to-[#18B8E6]'
          } border-2 border-[var(--hx-surface)] flex items-center justify-center font-semibold text-white shrink-0`}
        >
          {item.imageUrl ? (
            <img
              src={item.imageUrl}
              alt={item.role ? `${item.name} (${item.role})` : item.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
          ) : (
            item.initials
          )}
        </div>
      ))}
      {extra > 0 && (
        <div
          className={`${dim} rounded-full bg-[var(--hx-surface-raised)] border-2 border-[var(--hx-surface)] flex items-center justify-center font-semibold text-[var(--hx-text-secondary)] tabular-nums shrink-0`}
        >
          +{extra}
        </div>
      )}
      {onAdd && (
        <button
          type="button"
          onClick={onAdd}
          aria-label="Add member"
          className={`${dim} ml-2 rounded-full bg-[var(--hx-text-primary)] text-[var(--hx-bg)] flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer shrink-0`}
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  6. MiniCard — reference "My Top Campaigns" repeatable compact item card   */
/* -------------------------------------------------------------------------- */
export interface MiniCardProps {
  dotColor?: 'primary' | 'amber' | 'success' | 'critical' | 'violet';
  title: string;
  metric: string;
  delta?: string;
  deltaPositive?: boolean;
  avatars?: AvatarItem[];
  overflowCount?: number;
  onAction?: () => void;
  onAdd?: () => void;
  className?: string;
}

export const MiniCard: React.FC<MiniCardProps> = ({
  dotColor = 'primary',
  title,
  metric,
  delta,
  deltaPositive = true,
  avatars = [],
  overflowCount,
  onAction,
  onAdd,
  className = '',
}) => {
  const dotBg =
    dotColor === 'amber'
      ? 'bg-[var(--hx-accent-secondary)]'
      : dotColor === 'success'
      ? 'bg-[var(--hx-success)]'
      : dotColor === 'critical'
      ? 'bg-[var(--hx-critical)]'
      : dotColor === 'violet'
      ? 'bg-[var(--hx-accent-violet)]'
      : 'bg-[var(--hx-accent-primary)]';

  return (
    <div
      className={`rounded-[16px] p-4 bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] hover:border-[var(--hx-border-strong)] transition-colors flex flex-col justify-between gap-3.5 min-w-0 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`w-2 h-2 rounded-full shrink-0 ${dotBg}`} />
          <span className="text-[13px] font-semibold text-[var(--hx-text-primary)] truncate">
            {title}
          </span>
        </div>
        {onAction && (
          <button
            type="button"
            onClick={onAction}
            aria-label={`Open ${title}`}
            className="w-7 h-7 rounded-full hover:bg-[var(--hx-surface-raised)] flex items-center justify-center text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] transition-colors cursor-pointer shrink-0"
          >
            <MoreVertical className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="space-y-0.5">
        <div className="text-[13px] font-medium text-[var(--hx-text-primary)] tabular-nums truncate">
          {metric}
        </div>
        {delta && (
          <div
            className={`text-[12px] font-medium tabular-nums ${
              deltaPositive ? 'text-[var(--hx-accent-primary)]' : 'text-[var(--hx-warning)]'
            }`}
          >
            {delta}
          </div>
        )}
      </div>

      {(avatars.length > 0 || onAdd) && (
        <div className="flex items-center justify-between gap-2">
          <AvatarStack items={avatars} maxVisible={3} overflowCount={overflowCount} onAdd={onAdd} />
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  7. ConsoleStatusBadge — unified cosmic-tuned pill status indicator        */
/* -------------------------------------------------------------------------- */
export type ConsoleStatusTone =
  | 'critical'
  | 'warning'
  | 'healthy'
  | 'approved'
  | 'pending'
  | 'info'
  | 'ai'
  | 'neutral';

export const ConsoleStatusBadge: React.FC<{
  tone: ConsoleStatusTone;
  label: string;
  className?: string;
}> = ({ tone, label, className = '' }) => {
  const styles: Record<ConsoleStatusTone, { cls: string; Icon: React.FC<{ className?: string }> }> = {
    critical: {
      cls: 'bg-[var(--status-danger-bg)] text-[var(--status-danger)] border-[var(--status-danger-border)]',
      Icon: XCircle,
    },
    warning: {
      cls: 'bg-[var(--status-warning-bg)] text-[var(--status-warning)] border-[var(--status-warning-border)]',
      Icon: AlertTriangle,
    },
    pending: {
      cls: 'bg-[var(--status-warning-bg)] text-[var(--status-warning)] border-[var(--status-warning-border)]',
      Icon: Clock,
    },
    healthy: {
      cls: 'bg-[var(--status-success-bg)] text-[var(--status-success)] border-[var(--status-success-border)]',
      Icon: CheckCircle2,
    },
    approved: {
      cls: 'bg-[var(--status-success-bg)] text-[var(--status-success)] border-[var(--status-success-border)]',
      Icon: CheckCircle2,
    },
    info: {
      cls: 'bg-[var(--status-info-bg)] text-[var(--status-info)] border-[var(--status-info-border)]',
      Icon: Info,
    },
    ai: {
      cls: 'bg-[var(--status-ai-bg)] text-[var(--status-ai)] border-[var(--status-ai-border)]',
      Icon: Sparkles,
    },
    neutral: {
      cls: 'bg-[var(--hx-surface-inset)] text-[var(--hx-text-muted)] border-[var(--hx-border)]',
      Icon: Info,
    },
  };
  const { cls, Icon } = styles[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[12px] font-medium whitespace-nowrap ${cls} ${className}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
};

/* -------------------------------------------------------------------------- */
/*  8. ConsoleDataTable — clean reference table container & row helpers       */
/* -------------------------------------------------------------------------- */
export interface ConsoleDataTableProps {
  headers: { label: string; align?: 'left' | 'right' | 'center'; className?: string }[];
  children: React.ReactNode;
  emptyMessage?: string;
  isEmpty?: boolean;
}

export const ConsoleDataTable: React.FC<ConsoleDataTableProps> = ({
  headers,
  children,
  emptyMessage = 'No matching records.',
  isEmpty = false,
}) => (
  <div className="overflow-x-auto -mx-2 px-2">
    <table className="w-full text-left border-collapse min-w-[680px]">
      <thead>
        <tr className="border-b border-[var(--hx-border)]">
          {headers.map((h) => (
            <th
              key={h.label}
              className={`py-3 px-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--hx-text-dim)] whitespace-nowrap ${
                h.align === 'right' ? 'text-right' : h.align === 'center' ? 'text-center' : 'text-left'
              } ${h.className || ''}`}
            >
              {h.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-[var(--hx-border)]">
        {isEmpty ? (
          <tr>
            <td
              colSpan={headers.length}
              className="py-10 text-center text-[13px] text-[var(--hx-text-muted)]"
            >
              {emptyMessage}
            </td>
          </tr>
        ) : (
          children
        )}
      </tbody>
    </table>
  </div>
);

/* -------------------------------------------------------------------------- */
/*  9. ConsolePromoCard — dismissible AI helper / contextual spotlight card   */
/* -------------------------------------------------------------------------- */
export interface ConsolePromoCardProps {
  storageKey: string;
  eyebrow: string;
  highlightBadge?: string;
  title: string;
  description: string;
  imageSrc: string;
  imageAlt: string;
  ctaLabel: string;
  onCta: () => void;
  secondaryLinkLabel?: string;
  onSecondary?: () => void;
  onNext?: () => void;
  className?: string;
}

export const ConsolePromoCard: React.FC<ConsolePromoCardProps> = ({
  storageKey,
  eyebrow,
  highlightBadge,
  title,
  description,
  imageSrc,
  imageAlt,
  ctaLabel,
  onCta,
  secondaryLinkLabel,
  onSecondary,
  onNext,
  className = '',
}) => {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });

  if (dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(storageKey, '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <ConsoleCard variant="promo" className={`flex flex-col justify-between gap-5 ${className}`}>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[12px] font-medium text-[var(--hx-text-muted)]">
            {eyebrow}
          </div>
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--hx-text-primary)] hover:text-[var(--hx-accent-primary)] transition-colors cursor-pointer"
            >
              <span>Next</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="relative rounded-[16px] overflow-hidden border border-[var(--hx-border)] aspect-[4/3] bg-[var(--hx-surface-inset)]">
          <img
            src={imageSrc}
            alt={imageAlt}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#040711]/75 via-transparent to-transparent" />
          {highlightBadge && (
            <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-[10px] text-[12px] font-bold bg-[var(--hx-accent-secondary)] text-[#0A1020]">
              {highlightBadge}
            </span>
          )}
        </div>

        <div className="space-y-2">
          <h3 className="text-[18px] font-semibold tracking-[-0.015em] text-[var(--hx-text-primary)] leading-snug">
            {title}
          </h3>
          <p className="text-[13px] text-[var(--hx-text-muted)] leading-relaxed">
            {description}
          </p>
          {secondaryLinkLabel && onSecondary && (
            <button
              type="button"
              onClick={onSecondary}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--hx-accent-primary)] hover:opacity-85 transition-opacity cursor-pointer pt-1"
            >
              <span>{secondaryLinkLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="pt-2 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleDismiss}
          className="text-[12px] font-medium text-[var(--hx-text-dim)] hover:text-[var(--hx-text-primary)] transition-colors cursor-pointer whitespace-nowrap"
        >
          Don&apos;t show again
        </button>
        <button
          type="button"
          onClick={onCta}
          className="h-10 px-5 rounded-full text-[13px] font-semibold bg-[var(--hx-text-primary)] text-[var(--hx-bg)] hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
        >
          {ctaLabel}
        </button>
      </div>
    </ConsoleCard>
  );
};

/* -------------------------------------------------------------------------- */
/*  10. CollapsibleCard — header + chevron card for explainers/filter drawers */
/* -------------------------------------------------------------------------- */
export const CollapsibleCard: React.FC<{
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onToggle?: () => void;
  buttonId?: string;
  children: React.ReactNode;
  className?: string;
}> = ({
  title,
  subtitle,
  defaultOpen = false,
  open: controlledOpen,
  onToggle,
  buttonId,
  children,
  className = '',
}) => {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const handleToggle = () => {
    if (onToggle) onToggle();
    else setInternalOpen((p) => !p);
  };

  return (
    <ConsoleCard padding="none" className={className}>
      <button
        id={buttonId}
        type="button"
        aria-expanded={isOpen}
        onClick={handleToggle}
        className="w-full p-5 sm:p-6 flex items-center justify-between gap-4 text-left cursor-pointer"
      >
        <div className="min-w-0 space-y-0.5">
          <div className="text-[15px] font-semibold text-[var(--hx-text-primary)]">{title}</div>
          {subtitle && (
            <div className="text-[12px] text-[var(--hx-text-muted)]">{subtitle}</div>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[var(--hx-text-muted)] shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>
      {isOpen && (
        <div className="px-5 sm:px-6 pb-6 pt-1 border-t border-[var(--hx-border)]">
          {children}
        </div>
      )}
    </ConsoleCard>
  );
};
