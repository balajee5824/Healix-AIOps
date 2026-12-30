import React from 'react';
import {
  Flame,
  AlertOctagon,
  AlertTriangle,
  Info,
  Clock,
  RefreshCw,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Lock,
} from 'lucide-react';

/**
 * Distinct badge families so users can distinguish Severity, Status, Risk Level,
 * and Layer visually by shape + icon — never color alone:
 *
 * - SeverityBadge: Sharp rectangular tag (rounded-sm), uppercase bold, leading icon
 * - StatusBadge:   Full capsule pill (rounded-full), sentence case, leading state icon
 * - RiskBadge:     Dashed-border shield chip (rounded-md), leading shield/warning icon
 * - LayerBadge:    Quiet square hairline chip (rounded), monospace label, leading layer icon
 */

export const SeverityBadge: React.FC<{
  severity: string;
  compact?: boolean;
}> = ({ severity, compact = false }) => {
  const norm = severity.toLowerCase();
  const base = `inline-flex items-center gap-1 rounded-sm border font-bold uppercase tracking-wider whitespace-nowrap shrink-0 ${
    compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[10px]'
  }`;

  if (norm === 'disaster' || norm === 'p0') {
    return (
      <span className={`${base} bg-rose-950/80 text-rose-200 border-rose-500/60`} data-badge-family="severity">
        <Flame className="w-3 h-3 text-rose-400 shrink-0" aria-hidden="true" />
        <span>Disaster</span>
      </span>
    );
  }
  if (norm === 'critical' || norm === 'p1') {
    return (
      <span className={`${base} bg-red-500/15 text-red-200 border-red-500/50`} data-badge-family="severity">
        <AlertOctagon className="w-3 h-3 text-red-400 shrink-0" aria-hidden="true" />
        <span>Critical</span>
      </span>
    );
  }
  if (norm === 'high' || norm === 'warning' || norm === 'p2') {
    return (
      <span className={`${base} bg-amber-500/15 text-amber-200 border-amber-500/50`} data-badge-family="severity">
        <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" aria-hidden="true" />
        <span>{norm === 'high' ? 'High' : 'Warning'}</span>
      </span>
    );
  }
  if (norm === 'medium') {
    return (
      <span className={`${base} bg-sky-500/15 text-sky-200 border-sky-500/45`} data-badge-family="severity">
        <Info className="w-3 h-3 text-sky-400 shrink-0" aria-hidden="true" />
        <span>Medium</span>
      </span>
    );
  }
  return (
    <span className={`${base} bg-blue-500/15 text-blue-200 border-blue-500/45`} data-badge-family="severity">
      <Info className="w-3 h-3 text-blue-400 shrink-0" aria-hidden="true" />
      <span>{norm === 'low' ? 'Low' : 'Info'}</span>
    </span>
  );
};

export const StatusBadge: React.FC<{
  status: string;
  label?: string;
  locked?: boolean;
}> = ({ status, label, locked = false }) => {
  const norm = status.toLowerCase();
  const base =
    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0';

  let style = 'bg-white/[0.06] text-zinc-200 border-white/[0.16]';
  let icon = <Clock className="w-3 h-3 text-zinc-300 shrink-0" aria-hidden="true" />;
  let text = label || status;

  if (norm === 'pending_approval' || norm === 'pending') {
    style = 'bg-amber-500/15 text-amber-200 border-amber-400/50';
    icon = <Clock className="w-3 h-3 text-amber-400 shrink-0" aria-hidden="true" />;
    text = label || 'Pending Approval';
  } else if (norm === 'running' || norm === 'in_progress') {
    style = 'bg-blue-500/15 text-blue-200 border-blue-400/50';
    icon = <RefreshCw className="w-3 h-3 text-blue-400 animate-spin shrink-0" aria-hidden="true" />;
    text = label || 'Running';
  } else if (norm === 'succeeded' || norm === 'healed' || norm === 'auto-resolved' || norm === 'healthy' || norm === 'resolved') {
    style = 'bg-emerald-500/15 text-emerald-200 border-emerald-400/50';
    icon = <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" aria-hidden="true" />;
    text = label || (norm === 'auto-resolved' ? 'Auto-Resolved' : norm === 'healed' ? 'Healed' : norm === 'healthy' ? 'Healthy' : 'Succeeded');
  } else if (norm === 'failed' || norm === 'critical') {
    style = 'bg-rose-500/15 text-rose-200 border-rose-400/50';
    icon = <XCircle className="w-3 h-3 text-rose-400 shrink-0" aria-hidden="true" />;
    text = label || (norm === 'critical' ? 'Critical' : 'Failed');
  } else if (norm === 'rolled_back') {
    style = 'bg-sky-500/15 text-sky-200 border-sky-400/50';
    icon = <RotateCcw className="w-3 h-3 text-sky-400 shrink-0" aria-hidden="true" />;
    text = label || 'Rolled Back';
  } else if (norm === 'investigating' || norm === 'degraded') {
    style = 'bg-amber-500/15 text-amber-200 border-amber-400/50';
    icon = norm === 'degraded'
      ? <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" aria-hidden="true" />
      : <Search className="w-3 h-3 text-amber-400 shrink-0" aria-hidden="true" />;
    text = label || (norm === 'degraded' ? 'Degraded' : 'Investigating');
  } else if (norm === 'escalated') {
    style = 'bg-rose-500/20 text-rose-200 border-rose-400/55';
    icon = <ShieldAlert className="w-3 h-3 text-rose-400 shrink-0" aria-hidden="true" />;
    text = label || 'Escalated';
  } else if (norm === 'new') {
    style = 'bg-blue-500/15 text-blue-200 border-blue-400/50';
    icon = <Sparkles className="w-3 h-3 text-blue-400 shrink-0" aria-hidden="true" />;
    text = label || 'New';
  }

  return (
    <span className={`${base} ${style}`} data-badge-family="status">
      {icon}
      <span>{text}</span>
      {locked && <Lock className="w-2.5 h-2.5 opacity-70 shrink-0" aria-hidden="true" />}
    </span>
  );
};

export const RiskBadge: React.FC<{
  risk: 'low' | 'medium' | 'high' | string;
}> = ({ risk }) => {
  const norm = risk.toLowerCase();
  const base =
    'inline-flex items-center gap-1 rounded-md border border-dashed px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap shrink-0';

  if (norm === 'high') {
    return (
      <span className={`${base} bg-rose-500/10 text-rose-200 border-rose-400/55`} data-badge-family="risk">
        <ShieldAlert className="w-3 h-3 text-rose-400 shrink-0" aria-hidden="true" />
        <span>High Risk</span>
      </span>
    );
  }
  if (norm === 'medium' || norm === 'med') {
    return (
      <span className={`${base} bg-amber-500/10 text-amber-200 border-amber-400/55`} data-badge-family="risk">
        <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" aria-hidden="true" />
        <span>Medium Risk</span>
      </span>
    );
  }
  return (
    <span className={`${base} bg-emerald-500/10 text-emerald-200 border-emerald-400/55`} data-badge-family="risk">
      <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0" aria-hidden="true" />
      <span>Low Risk</span>
    </span>
  );
};

export const LayerBadge: React.FC<{
  layer: string;
  icon?: React.ReactNode;
}> = ({ layer, icon }) => {
  return (
    <span
      data-badge-family="layer"
      className="inline-flex items-center gap-1.5 rounded border border-white/[0.14] bg-white/[0.04] px-2 py-0.5 text-[10px] font-mono text-zinc-200 whitespace-nowrap shrink-0"
    >
      {icon}
      <span>{layer}</span>
    </span>
  );
};
