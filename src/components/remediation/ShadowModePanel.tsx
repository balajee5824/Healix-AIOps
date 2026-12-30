import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  DollarSign,
  Eye,
  Flame,
  Play,
  Shield,
  ShieldCheck,
  Sparkles,
  Terminal,
  TrendingUp,
} from 'lucide-react';
import { Tenant, UserRole } from '../../types';
import {
  ShadowAutomationStage,
  ShadowModeEvaluation,
  ensureShadowEvaluationsSeeded,
  loadShadowEvaluations,
  saveShadowEvaluationToDb,
  saveShadowEvaluations,
  subscribeShadowEvaluations,
} from '../../lib/shadowModeData';
import { auth } from '../../lib/firebase';
import { markPilotMilestone } from '../../lib/pilotActivation';

interface ShadowModePanelProps {
  tenant: Tenant;
  userRole: UserRole;
  canToggleAuto: boolean;
  onNotify: (message: string, type?: 'success' | 'warning' | 'info' | 'error') => void;
}

const STAGE_LABEL: Record<ShadowAutomationStage, string> = {
  shadow: 'Shadow Only (Read-Only Dry-Run)',
  canary_approval: 'Canary Approval Gate',
  auto_heal: 'Autonomous Auto-Heal',
};

export const ShadowModePanel: React.FC<ShadowModePanelProps> = ({
  tenant,
  userRole,
  canToggleAuto,
  onNotify,
}) => {
  const [evaluations, setEvaluations] = useState<ShadowModeEvaluation[]>(() =>
    loadShadowEvaluations(tenant.id)
  );
  const [selectedId, setSelectedId] = useState<string>(evaluations[0]?.id || '');
  const [isRunningDryRun, setIsRunningDryRun] = useState(false);
  const [customIncidentTitle, setCustomIncidentTitle] = useState(
    'Redis Cluster Eviction Storm on Session Cache'
  );
  const [customResource, setCustomResource] = useState('elasticache-sessions-us-east-1');

  useEffect(() => {
    if (!auth?.currentUser) {
      const loaded = loadShadowEvaluations(tenant.id);
      setEvaluations(loaded);
      setSelectedId((prev) => (loaded.some((e) => e.id === prev) ? prev : loaded[0]?.id || ''));
      return;
    }

    let cancelled = false;
    let unsub: (() => void) | undefined;
    (async () => {
      await ensureShadowEvaluationsSeeded(tenant.id);
      if (cancelled) return;
      unsub = subscribeShadowEvaluations(tenant.id, (list) => {
        setEvaluations(list);
        setSelectedId((prev) => (list.some((e) => e.id === prev) ? prev : list[0]?.id || ''));
      });
    })();

    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, [tenant.id]);

  const persist = (next: ShadowModeEvaluation[], changedItem?: ShadowModeEvaluation) => {
    setEvaluations(next);
    saveShadowEvaluations(tenant.id, next);
    if (changedItem && auth?.currentUser) {
      void saveShadowEvaluationToDb(tenant.id, changedItem);
    }
  };

  const selected = useMemo(
    () => evaluations.find((e) => e.id === selectedId) || evaluations[0] || null,
    [evaluations, selectedId]
  );

  const metrics = useMemo(() => {
    const total = evaluations.length;
    const parityMatches = evaluations.filter(
      (e) => e.parityVerdict === 'exact_match' || e.parityVerdict === 'faster_safe_alt'
    ).length;
    const parityRate = total > 0 ? Math.round((parityMatches / total) * 100) : 100;
    const mttrSavedMins = evaluations.reduce(
      (acc, e) => acc + Math.max(0, e.humanMttrMinutes - e.shadowPredictedMttrMinutes),
      0
    );
    const totalExposureSaved = evaluations.reduce((acc, e) => acc + e.slaExposureSavedUSD, 0);
    const graduatedCount = evaluations.filter((e) => e.automationStage !== 'shadow').length;
    return { total, parityMatches, parityRate, mttrSavedMins, totalExposureSaved, graduatedCount };
  }, [evaluations]);

  const handleStageChange = (evalId: string, nextStage: ShadowAutomationStage) => {
    if (!canToggleAuto) {
      onNotify(
        `Role '${userRole.replace('_', ' ')}' cannot promote Shadow policies. Tenant Admin or Super Admin required.`,
        'warning'
      );
      return;
    }
    const target = evaluations.find((e) => e.id === evalId);
    let updatedItem: ShadowModeEvaluation | undefined;
    const updated = evaluations.map((e) => {
      if (e.id !== evalId) return e;
      updatedItem = { ...e, automationStage: nextStage };
      return updatedItem;
    });
    persist(updated, updatedItem);
    markPilotMilestone(tenant.id, 'shadowVerified');
    onNotify(
      `Promoted ${target?.incidentId || 'policy'} (${target?.matchedRunbookName || 'Runbook'}) to ${STAGE_LABEL[nextStage]}.`,
      'success'
    );
  };

  const handleRunShadowDryRun = (e: React.FormEvent) => {
    e.preventDefault();
    const title = customIncidentTitle.trim();
    const resource = customResource.trim() || 'eks-prod-us-east-1';
    if (!title) return;
    setIsRunningDryRun(true);

    setTimeout(() => {
      const nextNum = 43 + evaluations.length;
      const newEval: ShadowModeEvaluation = {
        id: `shd-${Date.now().toString(36)}`,
        tenantId: tenant.id,
        incidentId: `INC-0${nextNum}`,
        incidentTitle: title,
        targetResource: resource,
        layer: resource.includes('cache') || resource.includes('db') ? 'Application/Middleware' : 'Compute',
        matchedRunbookId: `rb-shadow-${nextNum}`,
        matchedRunbookName: `Shadow Verification Plan for ${resource.split('-')[0].toUpperCase()}`,
        automationStage: 'shadow',
        confidencePercent: 95,
        humanMttrMinutes: 29,
        shadowPredictedMttrMinutes: 3,
        slaExposureSavedUSD: 16800,
        parityVerdict: 'exact_match',
        simulatedCommands: [
          `healix-probe inspect --resource=${resource} --mode=read-only`,
          `kubectl get events --field-selector type=Warning --sort-by=.lastTimestamp`,
          `healix-sim apply --dry-run=server --canary-pct=10`,
        ],
        humanActionTaken: 'Awaiting live human confirmation — Shadow dry-run pre-staged safely.',
        blastRadiusSummary: `Zero production mutations executed. Simulated canary recovered p99 latency under 180ms.`,
        evaluatedAt: new Date().toISOString(),
      };

      const next = [newEval, ...evaluations];
      persist(next, newEval);
      markPilotMilestone(tenant.id, 'shadowVerified');
      setSelectedId(newEval.id);
      setIsRunningDryRun(false);
      onNotify(
        `Shadow Dry-Run completed for ${newEval.incidentId}: 95% confidence, 26m projected MTTR reduction.`,
        'success'
      );
    }, 550);
  };

  return (
    <div className="space-y-6">
      {/* ROI Scorecard Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08] space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Human Parity Accuracy</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-semibold text-white font-mono tabular-nums">
            {metrics.parityRate}%
          </div>
          <div className="text-xs text-zinc-400 tabular-nums">
            {metrics.parityMatches} of {metrics.total} incidents matched or beat human fix
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08] space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Verified MTTR Saved</span>
            <Clock className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-semibold text-sky-300 font-mono tabular-nums">
            {metrics.mttrSavedMins}m
          </div>
          <div className="text-xs text-zinc-400">
            Cumulative recovery speedup proven in Shadow Mode
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08] space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>SLA Exposure Avoided</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-semibold text-emerald-400 font-mono tabular-nums">
            ${metrics.totalExposureSaved.toLocaleString()}
          </div>
          <div className="text-xs text-zinc-400">
            Audited downtime cost savings across evaluated runs
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08] space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Graduated Playbooks</span>
            <TrendingUp className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-semibold text-white font-mono tabular-nums">
            {metrics.graduatedCount} / {metrics.total}
          </div>
          <div className="text-xs text-zinc-400">
            Promoted from Shadow to Canary or Auto-Heal
          </div>
        </div>
      </div>

      {/* Run New Shadow Dry-Run Bar */}
      <form
        onSubmit={handleRunShadowDryRun}
        className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08] flex flex-col lg:flex-row lg:items-end gap-3"
      >
        <div className="flex-1 space-y-1">
          <label className="block text-xs font-medium text-zinc-300" htmlFor="shadow-incident-title">
            Simulate Shadow Auto-Pilot on Incident / Scenario
          </label>
          <input
            id="shadow-incident-title"
            type="text"
            value={customIncidentTitle}
            onChange={(e) => setCustomIncidentTitle(e.target.value)}
            placeholder="Describe incident scenario to test in read-only Shadow Mode..."
            className="w-full h-9 rounded-lg bg-[#0D0E14] border border-white/[0.1] px-3 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
          />
        </div>
        <div className="w-full lg:w-64 space-y-1">
          <label className="block text-xs font-medium text-zinc-300" htmlFor="shadow-target-resource">
            Target Cluster / Resource
          </label>
          <input
            id="shadow-target-resource"
            type="text"
            value={customResource}
            onChange={(e) => setCustomResource(e.target.value)}
            placeholder="e.g. eks-prod-us-east-1"
            className="w-full h-9 rounded-lg bg-[#0D0E14] border border-white/[0.1] px-3 text-xs font-mono text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-sky-500"
          />
        </div>
        <button
          id="btn-run-shadow-dry-run"
          type="submit"
          disabled={isRunningDryRun}
          className="h-9 px-4 rounded-lg bg-[#006CFF] hover:bg-[#2563EB] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{isRunningDryRun ? 'Simulating Read-Only...' : 'Run Shadow Dry-Run'}</span>
        </button>
      </form>

      {/* Main Split: Shadow Run Ledger + Human-vs-Shadow Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[#07080D] border border-white/[0.08] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
            <h3 className="text-xs font-semibold text-white">
              Shadow Mode Evaluation Ledger ({evaluations.length})
            </h3>
            <span className="text-xs text-zinc-400">Zero production mutations during Shadow stage</span>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {evaluations.map((item) => {
              const isSelected = selected?.id === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  className={`p-4 cursor-pointer transition-colors space-y-2.5 ${
                    isSelected ? 'bg-[#006CFF]/[0.08]' : 'hover:bg-white/[0.02]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs text-zinc-400 font-mono">
                        <span className="text-sky-400 font-semibold">{item.incidentId}</span>
                        <span>·</span>
                        <span className="truncate">{item.targetResource}</span>
                        <span>·</span>
                        <span className="text-emerald-400">{item.confidencePercent}% confidence</span>
                      </div>
                      <div className="text-sm font-medium text-white">{item.incidentTitle}</div>
                    </div>

                    <span
                      className={`text-xs font-medium shrink-0 ${
                        item.parityVerdict === 'exact_match'
                          ? 'text-emerald-400'
                          : item.parityVerdict === 'faster_safe_alt'
                          ? 'text-sky-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {item.parityVerdict === 'exact_match'
                        ? 'Parity Match'
                        : item.parityVerdict === 'faster_safe_alt'
                        ? 'Faster Safe Plan'
                        : 'Divergent Review'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 text-zinc-400 font-mono tabular-nums">
                      <span>Human: {item.humanMttrMinutes}m</span>
                      <ArrowRight className="w-3 h-3 text-zinc-600" />
                      <span className="text-emerald-400 font-semibold">
                        Shadow: {item.shadowPredictedMttrMinutes}m
                      </span>
                      <span>·</span>
                      <span className="text-zinc-300">${item.slaExposureSavedUSD.toLocaleString()} saved</span>
                    </div>

                    {/* Policy Graduation Controls */}
                    <div
                      className="flex items-center gap-1 bg-[#0D0E14] border border-white/[0.08] p-0.5 rounded-lg"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {(['shadow', 'canary_approval', 'auto_heal'] as ShadowAutomationStage[]).map(
                        (stage) => (
                          <button
                            key={stage}
                            type="button"
                            onClick={() => handleStageChange(item.id, stage)}
                            className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              item.automationStage === stage
                                ? stage === 'auto_heal'
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                                  : stage === 'canary_approval'
                                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/35'
                                  : 'bg-white/[0.1] text-white border border-white/[0.15]'
                                : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                            }`}
                          >
                            {stage === 'shadow'
                              ? 'Shadow'
                              : stage === 'canary_approval'
                              ? 'Canary'
                              : 'Auto-Heal'}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Human vs Shadow AI Diff Inspector */}
        <div className="lg:col-span-5 bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
          {selected ? (
            <>
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/[0.08]">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-sky-400 font-mono">
                    <Eye className="w-3.5 h-3.5" />
                    <span>{selected.incidentId} Shadow Audit</span>
                  </div>
                  <h3 className="text-sm font-semibold text-white">{selected.matchedRunbookName}</h3>
                  <p className="text-xs text-zinc-400">
                    Current Policy: <strong className="text-zinc-200">{STAGE_LABEL[selected.automationStage]}</strong>
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-sky-400" />
                  <span>Simulated Read-Only &amp; Pre-Staged Plan</span>
                </div>
                <div className="p-3 rounded-lg bg-[#05060A] border border-white/[0.08] font-mono text-[11px] text-sky-200 space-y-1.5 overflow-x-auto">
                  {selected.simulatedCommands.map((cmd, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="text-zinc-500 select-none">$</span>
                      <span className="break-all">{cmd}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="font-medium text-zinc-300 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-amber-400" />
                  <span>Human Operator Resolution (Benchmark)</span>
                </div>
                <p className="text-zinc-400 leading-relaxed bg-[#0D0E14] border border-white/[0.06] rounded-lg p-3">
                  {selected.humanActionTaken}
                </p>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="font-medium text-zinc-300 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Blast-Radius Dry-Run Proof</span>
                </div>
                <p className="text-emerald-200/90 leading-relaxed bg-emerald-500/[0.07] border border-emerald-500/20 rounded-lg p-3">
                  {selected.blastRadiusSummary}
                </p>
              </div>

              <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between gap-2">
                <span className="text-xs text-zinc-400">
                  Confidence: <strong className="text-white font-mono">{selected.confidencePercent}%</strong>
                </span>
                {selected.automationStage !== 'auto_heal' ? (
                  <button
                    type="button"
                    onClick={() =>
                      handleStageChange(
                        selected.id,
                        selected.automationStage === 'shadow' ? 'canary_approval' : 'auto_heal'
                      )
                    }
                    className="h-8 px-3 rounded-lg bg-[#006CFF] hover:bg-[#2563EB] text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {selected.automationStage === 'shadow'
                        ? 'Graduate to Canary Gate'
                        : 'Promote to Auto-Heal'}
                    </span>
                  </button>
                ) : (
                  <span className="text-xs text-emerald-400 font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Active Auto-Heal Policy
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="text-xs text-zinc-400 py-8 text-center">
              Select a Shadow Mode run to inspect parity and blast radius.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
