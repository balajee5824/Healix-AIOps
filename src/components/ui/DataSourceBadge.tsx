import React from 'react';
import { Database, Radio } from 'lucide-react';

interface DataSourceBadgeProps {
  source: 'demo' | 'live';
  label?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Persistent, non-intrusive badge distinguishing seeded/fixture demo data
 * from real live telemetry/webhook sources so stakeholders never confuse them.
 */
export const DataSourceBadge: React.FC<DataSourceBadgeProps> = ({
  source,
  label,
  compact = false,
  className = '',
}) => {
  if (source === 'live') {
    return (
      <span
        data-source-badge="live"
        title="Backed by a live backend webhook or real-time telemetry event"
        className={`inline-flex items-center gap-1 rounded-sm border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 font-medium whitespace-nowrap shrink-0 ${
          compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
        } ${className}`}
      >
        <Radio className={compact ? 'w-2.5 h-2.5 shrink-0' : 'w-3 h-3 shrink-0'} aria-hidden="true" />
        <span>{label || 'Live Source'}</span>
      </span>
    );
  }

  return (
    <span
      data-source-badge="demo"
      title="Populated from seeded fixture/demo data — not live production telemetry"
      className={`inline-flex items-center gap-1 rounded-sm border border-dashed border-amber-400/45 bg-amber-500/10 text-amber-300 font-medium whitespace-nowrap shrink-0 ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${className}`}
    >
      <Database className={compact ? 'w-2.5 h-2.5 shrink-0' : 'w-3 h-3 shrink-0'} aria-hidden="true" />
      <span>{label || (compact ? 'Demo Data' : 'Seeded Demo Data')}</span>
    </span>
  );
};
