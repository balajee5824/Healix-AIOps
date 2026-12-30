import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  DollarSign,
  Flame,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { Tenant, UserRole } from '../../types';
import {
  AutoReclaimPolicy,
  EmergencyCapacityLease,
  loadEmergencyLeases,
  loadReclaimPolicy,
  saveEmergencyLeases,
  saveReclaimPolicy,
  subscribeFinOpsReclaim,
} from '../../lib/finopsReclaimData';

interface AutoReclaimPanelProps {
  tenant: Tenant;
  userRole: UserRole;
  canOptimize: boolean;
  onNotify: (message: string, type?: 'success' | 'warning' | 'info') => void;
  onSavingsReclaimed?: (monthlySavedDeltaUSD: number) => void;
}

export const AutoReclaimPanel: React.FC<AutoReclaimPanelProps> = ({
  tenant,
  userRole,
  canOptimize,
  onNotify,
  onSavingsReclaimed,
}) => {
  const [leases, setLeases] = useState<EmergencyCapacityLease[]>(() =>
    loadEmergencyLeases(tenant.id)
  );
  const [policy, setPolicy] = useState<AutoReclaimPolicy>(() => loadReclaimPolicy(tenant.id));

  useEffect(() => {
    setLeases(loadEmergencyLeases(tenant.id));
    setPolicy(loadReclaimPolicy(tenant.id));
    const unsub = subscribeFinOpsReclaim(tenant.id, ({ leases: remoteLeases, policy: remotePolicy }) => {
      setLeases(remoteLeases);
      setPolicy(remotePolicy);
    });
    return () => unsub();
  }, [tenant.id]);

  const persistLeases = (next: EmergencyCapacityLease[]) => {
    setLeases(next);
    saveEmergencyLeases(tenant.id, next);
  };

  const totals = useMemo(() => {
    const reclaimedTotal = leases
      .filter((l) => l.status === 'reclaimed')
      .reduce((sum, l) => sum + l.reclaimedMonthlySavingsUSD, 0);
    const pendingReclaim = leases
      .filter((l) => l.status !== 'reclaimed')
      .reduce((sum, l) => sum + l.reclaimedMonthlySavingsUSD, 0);
    const activeHourlyBurst = leases
      .filter((l) => l.status !== 'reclaimed')
      .reduce((sum, l) => sum + l.hourlyBurstCostUSD, 0);
    return { reclaimedTotal, pendingReclaim, activeHourlyBurst };
  }, [leases]);

  const handleSavePolicy = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canOptimize) {
      onNotify(
        `Role '${userRole.replace('_', ' ')}' has read-only FinOps access. Tenant Admin or Approver required.`,
        'warning'
      );
      return;
    }
    saveReclaimPolicy(tenant.id, policy);
    onNotify(
      `Saved Cost-vs-Outage Guardrails: auto-reclaim after ${policy.postRecoveryCooldownMinutes}m healthy cooldown.`,
      'success'
    );
  };

  const handleReclaimLease = (leaseId: string) => {
    if (!canOptimize) {
      onNotify('Permission restricted: Tenant Admin or Approver required to reclaim burst capacity.', 'warning');
      return;
    }
    const target = leases.find((l) => l.id === leaseId);
    if (!target || target.status === 'reclaimed') return;
    const next = leases.map((l) =>
      l.id === leaseId
        ? { ...l, status: 'reclaimed' as const, cooldownMinutesRemaining: 0 }
        : l
    );
    persistLeases(next);
    onSavingsReclaimed?.(target.reclaimedMonthlySavingsUSD);
    onNotify(
      `Reclaimed emergency capacity on ${target.resourceName}. Prevented $${target.reclaimedMonthlySavingsUSD.toLocaleString()}/mo cloud bloat.`,
      'success'
    );
  };

  const handleExtendLease = (leaseId: string) => {
    if (!canOptimize) {
      onNotify('Permission restricted: Tenant Admin or Approver required.', 'warning');
      return;
    }
    const next = leases.map((l) =>
      l.id === leaseId
        ? {
            ...l,
            status: 'extended' as const,
            cooldownMinutesRemaining: l.cooldownMinutesRemaining + 60,
          }
        : l
    );
    persistLeases(next);
    onNotify('Extended emergency lease cooldown by +60 minutes while monitoring p99 stability.', 'info');
  };

  const handleSimulateIncidentBurst = () => {
    if (!canOptimize) {
      onNotify('Permission restricted: Tenant Admin or Approver required.', 'warning');
      return;
    }
    const idx = leases.length + 43;
    const newLease: EmergencyCapacityLease = {
      id: `lease-sim-${Date.now().toString(36)}`,
      tenantId: tenant.id,
      incidentId: `INC-0${idx}`,
      resourceName: `eks-payments-burst-pool-${idx}`,
      cloudService: 'AWS EKS / Karpenter',
      scaleActionSummary: 'Cost-approved burst: $22/hr justified vs $3,900/min revenue at risk',
      baselineSpec: '6 pods (c6i.2xlarge)',
      burstSpec: '14 pods (c6i.2xlarge)',
      hourlyBurstCostUSD: 22.0,
      revenueAtRiskPerMinUSD: 3900,
      cooldownMinutesRemaining: policy.postRecoveryCooldownMinutes,
      status: 'active_burst',
      reclaimedMonthlySavingsUSD: 15840,
      createdAt: new Date().toISOString(),
    };
    persistLeases([newLease, ...leases]);
    onNotify(
      `Authorized temporary burst on ${newLease.resourceName} ($22/hr vs $3,900/min risk). Auto-reclaim scheduled in ${policy.postRecoveryCooldownMinutes}m.`,
      'info'
    );
  };

  return (
    <div id="finops-auto-reclaim-section" className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-5">
      {/* Header & Totals */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
            <RotateCcw className="w-4 h-4" />
            <span>FinOps-Aware Self-Healing · Auto-Scale &amp; Auto-Reclaim</span>
          </div>
          <h2 className="text-base font-semibold text-white">
            Post-Incident Capacity Leases &amp; Cost-vs-Outage Guardrails
          </h2>
          <p className="text-xs text-zinc-400">
            Approves emergency scale-outs when revenue-at-risk justifies burn, then automatically tears down burst capacity after stability cooldowns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="px-3.5 py-2 rounded-lg bg-[#0D0E14] border border-white/[0.08]">
            <div className="text-[11px] text-zinc-400">Bloat Prevented (Reclaimed)</div>
            <div className="text-sm font-semibold text-emerald-400 font-mono tabular-nums">
              ${totals.reclaimedTotal.toLocaleString()}/mo
            </div>
          </div>
          <div className="px-3.5 py-2 rounded-lg bg-[#0D0E14] border border-white/[0.08]">
            <div className="text-[11px] text-zinc-400">Active Burst Burn</div>
            <div className="text-sm font-semibold text-amber-300 font-mono tabular-nums">
              ${totals.activeHourlyBurst.toFixed(2)}/hr
            </div>
          </div>
          <button
            id="btn-simulate-emergency-burst"
            type="button"
            onClick={handleSimulateIncidentBurst}
            className="h-9 px-3.5 rounded-lg bg-[#006CFF] hover:bg-[#2563EB] text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Simulate Cost-Approved Burst</span>
          </button>
        </div>
      </div>

      {/* Policy Controls */}
      <form
        onSubmit={handleSavePolicy}
        className="grid grid-cols-1 md:grid-cols-4 gap-3 p-4 rounded-xl bg-[#0D0E14] border border-white/[0.06] items-end"
      >
        <div className="space-y-1">
          <label className="block text-xs text-zinc-300" htmlFor="reclaim-rev-threshold">
            Min Revenue-at-Risk ($/min)
          </label>
          <input
            id="reclaim-rev-threshold"
            type="number"
            min={100}
            value={policy.revenueAtRiskMinThresholdUSD}
            onChange={(e) =>
              setPolicy((p) => ({ ...p, revenueAtRiskMinThresholdUSD: Number(e.target.value) || 0 }))
            }
            className="w-full h-9 rounded-lg bg-[#07080D] border border-white/[0.1] px-3 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs text-zinc-300" htmlFor="reclaim-max-burn">
            Max Burst Ceiling ($/hr)
          </label>
          <input
            id="reclaim-max-burn"
            type="number"
            min={5}
            value={policy.maxEmergencyHourlyBurnUSD}
            onChange={(e) =>
              setPolicy((p) => ({ ...p, maxEmergencyHourlyBurnUSD: Number(e.target.value) || 0 }))
            }
            className="w-full h-9 rounded-lg bg-[#07080D] border border-white/[0.1] px-3 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs text-zinc-300" htmlFor="reclaim-cooldown-mins">
            Healthy Cooldown Timer (mins)
          </label>
          <input
            id="reclaim-cooldown-mins"
            type="number"
            min={15}
            value={policy.postRecoveryCooldownMinutes}
            onChange={(e) =>
              setPolicy((p) => ({ ...p, postRecoveryCooldownMinutes: Number(e.target.value) || 30 }))
            }
            className="w-full h-9 rounded-lg bg-[#07080D] border border-white/[0.1] px-3 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
          />
        </div>

        <button
          id="btn-save-reclaim-policy"
          type="submit"
          className="h-9 px-4 rounded-lg bg-[#0B0D14] hover:bg-white/[0.08] border border-white/[0.12] text-zinc-100 text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Sliders className="w-3.5 h-3.5 text-sky-400" />
          <span>Save Auto-Reclaim Policy</span>
        </button>
      </form>

      {/* Active & Reclaimed Leases Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="border-b border-white/[0.08] bg-[#0D0E14] text-[10px] uppercase tracking-wider font-semibold text-zinc-400">
            <tr>
              <th className="py-3 px-3 whitespace-nowrap">Incident / Resource</th>
              <th className="py-3 px-3 whitespace-nowrap">Burst Spec</th>
              <th className="py-3 px-3 whitespace-nowrap">Cost vs Risk</th>
              <th className="py-3 px-3 whitespace-nowrap">Lease Status</th>
              <th className="py-3 px-3 text-right whitespace-nowrap">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {leases.map((lease) => (
              <tr key={lease.id} className="hover:bg-white/[0.02]">
                <td className="py-3 px-3">
                  <div className="font-mono text-sky-400 text-[11px]">
                    {lease.incidentId} · {lease.cloudService}
                  </div>
                  <div className="font-medium text-white">{lease.resourceName}</div>
                  <div className="text-zinc-400 text-[11px]">{lease.scaleActionSummary}</div>
                </td>
                <td className="py-3 px-3 font-mono text-zinc-300">
                  <div>Base: {lease.baselineSpec}</div>
                  <div className="text-amber-300">Burst: {lease.burstSpec}</div>
                </td>
                <td className="py-3 px-3 font-mono tabular-nums">
                  <div className="text-zinc-200">${lease.hourlyBurstCostUSD.toFixed(2)}/hr</div>
                  <div className="text-emerald-400">
                    vs ${lease.revenueAtRiskPerMinUSD.toLocaleString()}/min risk
                  </div>
                </td>
                <td className="py-3 px-3">
                  {lease.status === 'reclaimed' ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Reclaimed (${lease.reclaimedMonthlySavingsUSD.toLocaleString()}/mo saved)
                    </span>
                  ) : lease.status === 'cooldown_ready' ? (
                    <span className="inline-flex items-center gap-1 text-sky-300 font-medium">
                      <Flame className="w-3.5 h-3.5 text-sky-400" />
                      Cooldown Passed · Ready to Reclaim
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-300 font-medium font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5" />
                      Healthy Check ({lease.cooldownMinutesRemaining}m left)
                    </span>
                  )}
                </td>
                <td className="py-3 px-3 text-right">
                  {lease.status === 'reclaimed' ? (
                    <span className="text-zinc-500 text-xs flex items-center justify-end gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                      Baseline Restored
                    </span>
                  ) : (
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleExtendLease(lease.id)}
                        className="h-7 px-2.5 rounded-md bg-[#0D0E14] hover:bg-white/[0.08] border border-white/[0.1] text-zinc-300 text-xs cursor-pointer transition-colors"
                      >
                        +1h Lease
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReclaimLease(lease.id)}
                        className="h-7 px-2.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        {!canOptimize && <Lock className="w-3 h-3" />}
                        <DollarSign className="w-3 h-3" />
                        <span>Reclaim Now</span>
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
