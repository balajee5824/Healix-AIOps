import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  GitPullRequest,
  Lock,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Tenant, UserRole } from '../../types';
import {
  ImmuneGateCheck,
  ensureImmuneGateSeeded,
  loadImmuneGateChecks,
  saveImmuneGateCheckToDb,
  subscribeImmuneGateChecks,
} from '../../lib/immuneGateData';

interface ImmuneGatePanelProps {
  tenant: Tenant;
  userRole: UserRole;
  canApproveOverride: boolean;
  onInspectIncident?: (incidentId: string) => void;
  onNotify: (message: string, type?: 'success' | 'warning' | 'info' | 'error') => void;
}

export const ImmuneGatePanel: React.FC<ImmuneGatePanelProps> = ({
  tenant,
  userRole,
  canApproveOverride,
  onInspectIncident,
  onNotify,
}) => {
  const [checks, setChecks] = useState<ImmuneGateCheck[]>(() => loadImmuneGateChecks(tenant.id));
  const [serviceInput, setServiceInput] = useState('checkout-api');
  const [clusterInput, setClusterInput] = useState('eks-prod-us-east-1');
  const [changeInput, setChangeInput] = useState(
    'Alter Aurora connection pool maxConnections=220 and migration lock timeout'
  );
  const [isScanning, setIsScanning] = useState(false);

  useEffect(() => {
    void ensureImmuneGateSeeded(tenant.id);
    const unsub = subscribeImmuneGateChecks(tenant.id, setChecks);
    return () => unsub();
  }, [tenant.id]);

  const stats = useMemo(() => {
    const blocked = checks.filter((c) => c.verdict === 'BLOCKED').length;
    const canary = checks.filter((c) => c.verdict === 'CANARY_REQUIRED').length;
    const passed = checks.filter((c) => c.verdict === 'PASS').length;
    return { total: checks.length, blocked, canary, passed };
  }, [checks]);

  const handleEvaluateDeploy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changeInput.trim()) return;
    setIsScanning(true);
    try {
      const response = await fetch('/api/ai/immune-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service: serviceInput.trim() || 'checkout-api',
          targetCluster: clusterInput.trim() || 'eks-prod-us-east-1',
          changeSummary: changeInput.trim(),
        }),
      });
      const data = await response.json();
      const newCheck: ImmuneGateCheck = {
        id: `imm-${Date.now().toString(36)}`,
        tenantId: tenant.id,
        prNumber: `PR #${4200 + checks.length}`,
        service: serviceInput.trim() || 'checkout-api',
        targetCluster: clusterInput.trim() || 'eks-prod-us-east-1',
        author: 'ci-webhook@healix.ai',
        changeSummary: changeInput.trim(),
        verdict: data.verdict || 'CANARY_REQUIRED',
        confidencePercent: Number(data.confidencePercent) || 91,
        matchedIncidentId: data.matchedIncidentId || null,
        matchedPatternName: data.matchedPatternName || 'Historical Incident Memory Scan',
        attachedGuardrail: data.attachedGuardrail || 'Canary Guardrail Policy',
        rationale: data.rationale || 'Evaluated against fleet incident telemetry.',
        checkedAt: new Date().toISOString(),
      };
      setChecks((prev) => [newCheck, ...prev]);
      await saveImmuneGateCheckToDb(tenant.id, newCheck);
      onNotify(
        `Immune Gate evaluated ${newCheck.prNumber}: Verdict ${newCheck.verdict} (${newCheck.confidencePercent}% confidence).`,
        newCheck.verdict === 'BLOCKED' ? 'warning' : 'success'
      );
    } catch {
      onNotify('Unable to complete pre-deploy check right now.', 'warning');
    } finally {
      setIsScanning(false);
    }
  };

  const handleAttachCanary = async (id: string) => {
    const target = checks.find((c) => c.id === id);
    if (!target) return;
    const updated: ImmuneGateCheck = {
      ...target,
      verdict: 'CANARY_REQUIRED',
      overriddenBy: `${userRole} (Canary Attached)`,
    };
    setChecks((prev) => prev.map((c) => (c.id === id ? updated : c)));
    await saveImmuneGateCheckToDb(tenant.id, updated);
    onNotify('Attached progressive canary guardrail & converted hard block to gated rollout.', 'info');
  };

  const handleOverridePass = async (id: string) => {
    if (!canApproveOverride) {
      onNotify(
        `Action Restricted: Role '${userRole.replace('_', ' ')}' cannot override Immune Gate blocks. Approver or Tenant Admin required.`,
        'warning'
      );
      return;
    }
    const target = checks.find((c) => c.id === id);
    if (!target) return;
    const updated: ImmuneGateCheck = {
      ...target,
      verdict: 'PASS',
      overriddenBy: userRole,
    };
    setChecks((prev) => prev.map((c) => (c.id === id ? updated : c)));
    await saveImmuneGateCheckToDb(tenant.id, updated);
    onNotify('Immune Gate override recorded to audit trail. Deployment cleared.', 'success');
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08] space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>PR / Deploy Scans</span>
            <GitPullRequest className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-semibold text-white font-mono tabular-nums">
            {stats.total}
          </div>
          <div className="text-xs text-zinc-400">Evaluated pre-merge via GitHub &amp; ArgoCD</div>
        </div>

        <div className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08] space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Outages Blocked</span>
            <AlertOctagon className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-semibold text-rose-400 font-mono tabular-nums">
            {stats.blocked}
          </div>
          <div className="text-xs text-zinc-400">Matched P1/P2 incident memory signatures</div>
        </div>

        <div className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08] space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Canary-Gated Rollouts</span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-semibold text-amber-300 font-mono tabular-nums">
            {stats.canary}
          </div>
          <div className="text-xs text-zinc-400">Auto-wrapped with progressive rollback guards</div>
        </div>

        <div className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08] space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Cleared Safe Deploys</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-semibold text-emerald-400 font-mono tabular-nums">
            {stats.passed}
          </div>
          <div className="text-xs text-zinc-400">Zero historical failure fingerprint overlap</div>
        </div>
      </div>

      {/* Interactive Pre-Deploy Check Runner */}
      <form
        onSubmit={handleEvaluateDeploy}
        className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08] space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Sparkles className="w-4 h-4 text-sky-400" />
            <span>Simulate Pre-Deploy CI/CD Immune Check</span>
          </div>
          <span className="text-xs text-zinc-400">
            Checks proposed diffs against incident memory before production rollout
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={serviceInput}
            onChange={(e) => setServiceInput(e.target.value)}
            placeholder="Service (e.g. checkout-api)"
            aria-label="Target service"
            className="md:col-span-3 h-9 rounded-lg bg-[#0D0E14] border border-white/[0.1] px-3 text-xs font-mono text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
          />
          <input
            type="text"
            value={clusterInput}
            onChange={(e) => setClusterInput(e.target.value)}
            placeholder="Cluster (e.g. eks-prod-us-east-1)"
            aria-label="Target cluster"
            className="md:col-span-3 h-9 rounded-lg bg-[#0D0E14] border border-white/[0.1] px-3 text-xs font-mono text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-sky-500"
          />
          <input
            type="text"
            value={changeInput}
            onChange={(e) => setChangeInput(e.target.value)}
            placeholder="Describe PR, Terraform diff, or Helm change..."
            aria-label="Change description"
            className="md:col-span-4 h-9 rounded-lg bg-[#0D0E14] border border-white/[0.1] px-3 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
          />
          <button
            id="btn-run-immune-check"
            type="submit"
            disabled={isScanning}
            className="md:col-span-2 h-9 px-3 rounded-lg bg-[#006CFF] hover:bg-[#2563EB] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            <span>{isScanning ? 'Scanning...' : 'Run Check'}</span>
          </button>
        </div>
      </form>

      {/* Pre-Deploy Queue */}
      <div className="space-y-3">
        {checks.map((item) => (
          <div
            key={item.id}
            className="p-5 rounded-xl bg-[#07080D] border border-white/[0.08] space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 font-mono">
                  <span className="text-sky-400 font-semibold">{item.prNumber}</span>
                  <span>·</span>
                  <span className="text-zinc-200">{item.service}</span>
                  <span>·</span>
                  <span>{item.targetCluster}</span>
                  <span>·</span>
                  <span>{item.author}</span>
                </div>
                <div className="text-sm font-medium text-white">{item.changeSummary}</div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border flex items-center gap-1.5 ${
                    item.verdict === 'BLOCKED'
                      ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                      : item.verdict === 'CANARY_REQUIRED'
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  }`}
                >
                  {item.verdict === 'BLOCKED' ? (
                    <ShieldAlert className="w-3.5 h-3.5" />
                  ) : item.verdict === 'CANARY_REQUIRED' ? (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>{item.verdict.replace('_', ' ')}</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[#0D0E14] border border-white/[0.06] space-y-1">
                <div className="text-zinc-400">
                  Matched Pattern ({item.confidencePercent}% confidence):{' '}
                  <strong className="text-zinc-200">{item.matchedPatternName}</strong>
                </div>
                <p className="text-zinc-400 leading-relaxed">{item.rationale}</p>
              </div>

              <div className="p-3 rounded-lg bg-[#0D0E14] border border-white/[0.06] space-y-1 flex flex-col justify-between">
                <div>
                  <div className="text-zinc-400">
                    Guardrail Policy:{' '}
                    <strong className="text-sky-300">{item.attachedGuardrail}</strong>
                  </div>
                  {item.overriddenBy && (
                    <div className="text-emerald-400 mt-1">
                      Policy status updated by: {item.overriddenBy}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  {item.matchedIncidentId && onInspectIncident && (
                    <button
                      type="button"
                      onClick={() => onInspectIncident(item.matchedIncidentId!)}
                      className="h-7 px-2.5 rounded-md bg-[#0B0D14] hover:bg-white/[0.08] border border-white/[0.1] text-zinc-200 text-xs font-medium cursor-pointer transition-colors"
                    >
                      Inspect {item.matchedIncidentId}
                    </button>
                  )}

                  {item.verdict === 'BLOCKED' && (
                    <button
                      type="button"
                      onClick={() => handleAttachCanary(item.id)}
                      className="h-7 px-2.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 text-xs font-medium cursor-pointer transition-colors"
                    >
                      Attach Canary Guard
                    </button>
                  )}

                  {item.verdict !== 'PASS' && (
                    <button
                      type="button"
                      onClick={() => handleOverridePass(item.id)}
                      className="h-7 px-2.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-200 text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      {!canApproveOverride && <Lock className="w-3 h-3" />}
                      <span>Override &amp; Clear</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
