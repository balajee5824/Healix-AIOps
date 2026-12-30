import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  FileBarChart2,
  GitPullRequest,
  Radio,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ModuleId, Tenant, UserRole } from '../../types';
import {
  PilotActivationState,
  PilotMilestoneKey,
  ensurePilotActivationSeeded,
  markPilotMilestone,
  savePilotActivationState,
  subscribePilotActivation,
} from '../../lib/pilotActivation';

interface PilotActivationBannerProps {
  activeTenant: Tenant;
  userRole: UserRole;
  liveWebhookCount: number;
  onNavigateModule?: (moduleId: ModuleId) => void;
  onOpenValueReport: () => void;
}

interface StepDefinition {
  key: PilotMilestoneKey;
  number: string;
  title: string;
  description: string;
  ctaLabel: string;
  targetModule: ModuleId;
  icon: React.ReactNode;
}

export const PilotActivationBanner: React.FC<PilotActivationBannerProps> = ({
  activeTenant,
  userRole,
  liveWebhookCount,
  onNavigateModule,
  onOpenValueReport,
}) => {
  const [state, setState] = useState<PilotActivationState>(() => ({
    webhookIngested: liveWebhookCount > 0,
    sopUploaded: false,
    shadowVerified: false,
    outboundConnected: false,
    collapsed: false,
    updatedAt: '',
  }));

  useEffect(() => {
    void ensurePilotActivationSeeded(activeTenant.id);
    return subscribePilotActivation(activeTenant.id, (next) => {
      setState(next);
    });
  }, [activeTenant.id]);

  useEffect(() => {
    if (liveWebhookCount > 0 && !state.webhookIngested) {
      markPilotMilestone(activeTenant.id, 'webhookIngested');
    }
  }, [liveWebhookCount, state.webhookIngested, activeTenant.id]);

  const isViewer = userRole === 'viewer' || userRole === 'auditor';

  const steps: StepDefinition[] = [
    {
      key: 'webhookIngested',
      number: '01',
      title: 'Ingest 1 Live Alert',
      description: 'Send a PagerDuty, Datadog, or Prometheus webhook in read-only Shadow Mode.',
      ctaLabel: 'Open Live Webhook',
      targetModule: 'integrations',
      icon: <Radio className="w-3.5 h-3.5 text-sky-400" />,
    },
    {
      key: 'sopUploaded',
      number: '02',
      title: 'Upload 1 Real SOP',
      description: 'Import an existing runbook (MD/PDF/TXT) into structured Healix execution steps.',
      ctaLabel: 'Open Skills & SOPs',
      targetModule: 'knowledge_base',
      icon: <BookOpen className="w-3.5 h-3.5 text-amber-400" />,
    },
    {
      key: 'shadowVerified',
      number: '03',
      title: 'Verify 1 Shadow Run',
      description: 'Review dry-run accuracy and blast-radius guardrails before approving remediation.',
      ctaLabel: 'Open Shadow Mode',
      targetModule: 'remediation',
      icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />,
    },
    {
      key: 'outboundConnected',
      number: '04',
      title: 'Test Slack or GitHub PR',
      description: 'Deliver a Slack Block Kit triage card or open a preventive Fix PR on GitHub.',
      ctaLabel: 'Test Delivery',
      targetModule: 'integrations',
      icon: <GitPullRequest className="w-3.5 h-3.5 text-sky-400" />,
    },
  ];

  const completedCount = steps.filter(
    (s) => state[s.key] || (s.key === 'webhookIngested' && liveWebhookCount > 0)
  ).length;
  const progressPct = Math.round((completedCount / steps.length) * 100);

  const handleToggleCollapse = () => {
    savePilotActivationState(activeTenant.id, (prev) => ({
      ...prev,
      collapsed: !prev.collapsed,
    }));
  };

  return (
    <section
      id="pilot-activation-banner"
      aria-label="5-Minute Pilot Activation Checklist"
      className="rounded-2xl bg-[#07080D] border border-white/[0.10] overflow-hidden"
    >
      {/* Header Row */}
      <div className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#006CFF]/15 border border-sky-400/30 flex items-center justify-center text-sky-400 shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-white">
                Activate {activeTenant.name} in 5 Minutes
              </h2>
              <span className="text-[11px] font-mono text-emerald-400 tabular-nums">
                {completedCount}/{steps.length} complete ({progressPct}%)
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              Start in read-only Shadow Mode — prove correlation accuracy, SOP matching, and MTTR savings with zero production writes.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            id="btn-open-pilot-value-report"
            onClick={onOpenValueReport}
            className="h-9 px-3.5 rounded-lg bg-[#0D0E14] hover:bg-white/[0.08] border border-emerald-500/30 text-xs font-medium text-emerald-300 hover:text-emerald-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileBarChart2 className="w-3.5 h-3.5" />
            <span>30-Day Pilot Value Report</span>
          </button>

          <button
            type="button"
            onClick={handleToggleCollapse}
            aria-expanded={!state.collapsed}
            aria-label={state.collapsed ? 'Expand activation checklist' : 'Collapse activation checklist'}
            className="h-9 px-2.5 rounded-lg bg-[#0D0E14] hover:bg-white/[0.06] border border-white/[0.09] text-xs text-zinc-400 hover:text-white flex items-center gap-1 transition-colors cursor-pointer"
          >
            <span>{state.collapsed ? 'Show steps' : 'Hide'}</span>
            {state.collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Slim Progress Track */}
      <div className="h-1 w-full bg-white/[0.05]">
        <div
          className="h-full bg-gradient-to-r from-[#006CFF] via-sky-400 to-emerald-400 transition-all duration-300"
          style={{ width: `${Math.max(progressPct, 4)}%` }}
        />
      </div>

      {/* 4-Step Activation Grid */}
      {!state.collapsed && (
        <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 bg-[#05060A]/60">
          {steps.map((step) => {
            const isDone =
              state[step.key] || (step.key === 'webhookIngested' && liveWebhookCount > 0);
            return (
              <div
                key={step.key}
                className={`rounded-xl p-3.5 border flex flex-col justify-between gap-3 transition-colors ${
                  isDone
                    ? 'bg-emerald-500/[0.06] border-emerald-500/25'
                    : 'bg-[#0D0E14] border-white/[0.08] hover:border-white/[0.16]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-400">
                      {step.icon}
                      <span>STEP {step.number}</span>
                    </span>
                    {isDone ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Done</span>
                      </span>
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-zinc-600" />
                    )}
                  </div>
                  <h3 className="text-xs font-semibold text-white">{step.title}</h3>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">{step.description}</p>
                </div>

                {!isViewer && onNavigateModule && (
                  <button
                    type="button"
                    onClick={() => onNavigateModule(step.targetModule)}
                    className={`w-full h-8 px-2.5 rounded-lg text-[11px] font-medium flex items-center justify-between transition-colors cursor-pointer ${
                      isDone
                        ? 'bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 border border-white/[0.08]'
                        : 'bg-white/[0.06] hover:bg-[#006CFF]/20 text-sky-300 hover:text-white border border-sky-400/25'
                    }`}
                  >
                    <span>{isDone ? 'Review' : step.ctaLabel}</span>
                    <ArrowRight className="w-3 h-3 shrink-0" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
