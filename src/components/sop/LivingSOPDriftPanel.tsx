import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitCompare,
  Lock,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { StructuredSOP } from '../../types/sopAndSkills';
import { UserRole } from '../../types';
import { auth } from '../../lib/firebase';
import { INITIAL_TENANTS } from '../../lib/rbac';
import {
  SOPDriftFinding,
  loadSOPDriftFindings,
  saveSOPDriftFindings,
  saveSopDriftFindingToDb,
  subscribeSopDriftFindings,
} from '../../lib/sopDriftData';
import {
  REMEDIATIONS_UPDATED_EVENT,
  computeRealSOPDriftFindings,
  loadPersistedRemediationRuns,
} from '../../lib/sopVersioning';
import { INITIAL_REMEDIATION_ACTIONS } from '../../lib/remediationData';

interface LivingSOPDriftPanelProps {
  tenantId?: string;
  tenantName: string;
  userRole: UserRole;
  canManageOps: boolean;
  sopsList: StructuredSOP[];
  onApplySopUpdate: (finding: SOPDriftFinding) => void;
  onNotify: (message: string) => void;
}

const DRIFT_STATUS_KEY_PREFIX = 'healix_real_drift_statuses_v1_';

function loadDriftStatuses(tenantKey: string): Record<string, 'drift_detected' | 'synced' | 'dismissed'> {
  if (typeof window === 'undefined' || auth.currentUser) return {};
  try {
    const raw = window.localStorage.getItem(`${DRIFT_STATUS_KEY_PREFIX}${tenantKey}`);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {};
}

function saveDriftStatuses(tenantKey: string, map: Record<string, 'drift_detected' | 'synced' | 'dismissed'>): void {
  if (typeof window === 'undefined' || auth.currentUser) return;
  try {
    window.localStorage.setItem(`${DRIFT_STATUS_KEY_PREFIX}${tenantKey}`, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export const LivingSOPDriftPanel: React.FC<LivingSOPDriftPanelProps> = ({
  tenantId,
  tenantName,
  userRole,
  canManageOps,
  sopsList,
  onApplySopUpdate,
  onNotify,
}) => {
  const resolvedTenantId = useMemo(
    () =>
      tenantId ||
      INITIAL_TENANTS.find((t) => t.name === tenantName)?.id ||
      INITIAL_TENANTS[0].id,
    [tenantId, tenantName]
  );

  const [remoteFindings, setRemoteFindings] = useState<SOPDriftFinding[]>(() =>
    loadSOPDriftFindings(resolvedTenantId)
  );
  const [statusMap, setStatusMap] = useState<Record<string, 'drift_detected' | 'synced' | 'dismissed'>>(() =>
    loadDriftStatuses(resolvedTenantId)
  );
  const [scanTick, setScanTick] = useState(0);
  const [isScanning, setIsScanning] = useState(false);

  useEffect(() => {
    if (!auth.currentUser) {
      setRemoteFindings(loadSOPDriftFindings(resolvedTenantId));
      setStatusMap(loadDriftStatuses(resolvedTenantId));
      return;
    }
    const unsub = subscribeSopDriftFindings(resolvedTenantId, (items: SOPDriftFinding[]) => {
      setRemoteFindings(items);
      const nextMap: Record<string, 'drift_detected' | 'synced' | 'dismissed'> = {};
      for (const f of items) {
        nextMap[f.id] = f.status;
      }
      setStatusMap((prev) => ({ ...nextMap, ...prev }));
    });
    const onRunsUpdated = () => setScanTick((t) => t + 1);
    window.addEventListener(REMEDIATIONS_UPDATED_EVENT, onRunsUpdated);
    return () => {
      unsub();
      window.removeEventListener(REMEDIATIONS_UPDATED_EVENT, onRunsUpdated);
    };
  }, [resolvedTenantId]);

  const findings = useMemo<SOPDriftFinding[]>(() => {
    void scanTick;
    const runs =
      loadPersistedRemediationRuns(resolvedTenantId) ||
      (auth.currentUser ? [] : INITIAL_REMEDIATION_ACTIONS);
    const real = computeRealSOPDriftFindings(sopsList, runs, statusMap);
    const remoteById = new Map(remoteFindings.map((f) => [f.id, f]));
    if (real.length > 0) {
      const mergedReal = real.map((f) => ({
        ...f,
        status: statusMap[f.id] || (remoteById.get(f.id) as SOPDriftFinding)?.status || f.status,
      }));
      const realIds = new Set(mergedReal.map((f) => f.id));
      const extras = remoteFindings.filter((f) => !realIds.has(f.id));
      return [...mergedReal, ...extras].map((f) => ({
        ...f,
        status: statusMap[f.id] || f.status,
      }));
    }
    const source = auth.currentUser ? remoteFindings : loadSOPDriftFindings(resolvedTenantId);
    return source.map((f) => ({
      ...f,
      status: statusMap[f.id] || f.status,
    }));
  }, [sopsList, statusMap, resolvedTenantId, remoteFindings, scanTick]);

  const persistStatus = (finding: SOPDriftFinding, status: 'drift_detected' | 'synced' | 'dismissed') => {
    const updated: SOPDriftFinding = { ...finding, status };
    setStatusMap((prev) => {
      const next = { ...prev, [finding.id]: status };
      saveDriftStatuses(resolvedTenantId, next);
      return next;
    });
    saveSOPDriftFindings(
      resolvedTenantId,
      findings.map((f) => (f.id === finding.id ? updated : f))
    );
    if (auth.currentUser) {
      void saveSopDriftFindingToDb(resolvedTenantId, updated);
    }
  };

  const counts = useMemo(() => {
    const active = findings.filter((f) => f.status === 'drift_detected').length;
    const synced = findings.filter((f) => f.status === 'synced').length;
    return { total: findings.length, active, synced };
  }, [findings]);

  const handleScanFleet = () => {
    setIsScanning(true);
    setTimeout(() => {
      setIsScanning(false);
      setScanTick((t) => t + 1);
      const runs =
        loadPersistedRemediationRuns(resolvedTenantId) ||
        (auth.currentUser ? [] : INITIAL_REMEDIATION_ACTIONS);
      const detected = computeRealSOPDriftFindings(sopsList, runs, statusMap);
      onNotify(
        `Compared ${sopsList.length} SOPs against ${runs.length} remediation execution logs — ${detected.filter((d) => d.status === 'drift_detected').length} active step mismatch${detected.filter((d) => d.status === 'drift_detected').length === 1 ? '' : 'es'} detected.`
      );
    }, 450);
  };

  const handleApply = (finding: SOPDriftFinding) => {
    if (!canManageOps) {
      onNotify(
        `Role '${userRole.replace('_', ' ')}' cannot modify structured SOPs. Ops Engineer or higher required.`
      );
      return;
    }
    persistStatus(finding, 'synced');
    onApplySopUpdate(finding);
  };

  const handleDismiss = (findingId: string) => {
    if (!canManageOps) {
      onNotify(`Role '${userRole.replace('_', ' ')}' has read-only SOP permissions.`);
      return;
    }
    const target = findings.find((f) => f.id === findingId);
    if (target) {
      persistStatus(target, 'dismissed');
    }
    onNotify('Dismissed SOP drift notice.');
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="p-5 rounded-xl bg-[#07080D] border border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-sky-400 font-medium">
            <GitCompare className="w-4 h-4" />
            <span>Self-Updating Living SOP Engine</span>
          </div>
          <h3 className="text-base font-semibold text-white">
            Runbook Drift Detection &amp; Execution-Log Diff
          </h3>
          <p className="text-xs text-zinc-400">
            Compares each SOP&apos;s documented procedure steps against actual Remediation &amp; Shadow execution logs using token-similarity scoring to flag real step divergence.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right text-xs font-mono tabular-nums">
            <div className="text-amber-300 font-semibold">{counts.active} Drift Alerts</div>
            <div className="text-emerald-400">{counts.synced} Synced</div>
          </div>
          <button
            id="btn-scan-sop-drift"
            type="button"
            onClick={handleScanFleet}
            disabled={isScanning}
            className="h-9 px-3.5 rounded-lg bg-[#006CFF] hover:bg-[#2563EB] text-white text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            <span>{isScanning ? 'Scanning Logs...' : 'Compare Against Run Logs'}</span>
          </button>
        </div>
      </div>

      {/* Drift Cards */}
      <div className="space-y-4">
        {findings.map((item) => (
          <div
            key={item.id}
            className="p-5 rounded-xl bg-[#07080D] border border-white/[0.08] space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
                  <span className="text-sky-400 font-semibold">{item.sourceIncidentId}</span>
                  <span>·</span>
                  <span>
                    {item.currentVersion} → {item.proposedVersion}
                  </span>
                  <span>·</span>
                  <span className="capitalize">{item.driftCategory.replace(/_/g, ' ')}</span>
                </div>
                <h4 className="text-sm font-semibold text-white">{item.sopTitle}</h4>
              </div>

              {item.status === 'drift_detected' ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 shrink-0">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  <span>Drift Detected</span>
                </span>
              ) : item.status === 'synced' ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Synced to {item.proposedVersion}</span>
                </span>
              ) : (
                <span className="text-xs text-zinc-500 shrink-0">Dismissed</span>
              )}
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed">{item.summary}</p>

            {/* Side-by-Side Diff */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-rose-950/20 border border-rose-500/25 space-y-1">
                <div className="text-[11px] font-medium text-rose-300">
                  Stale SOP Step ({item.currentVersion})
                </div>
                <p className="text-zinc-300 font-mono text-[11px] leading-relaxed">
                  - {item.oldStepText}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-emerald-950/20 border border-emerald-500/25 space-y-1.5">
                <div className="text-[11px] font-medium text-emerald-300 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  <span>Proposed Living Update ({item.proposedVersion})</span>
                </div>
                <p className="text-emerald-100 font-mono text-[11px] leading-relaxed">
                  + {item.proposedStepText}
                </p>
                <div className="p-2 rounded bg-[#05060A] border border-white/[0.06] font-mono text-[10px] text-sky-300 break-all">
                  $ {item.proposedCommandSnippet}
                </div>
              </div>
            </div>

            {item.status === 'drift_detected' && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => handleDismiss(item.id)}
                  className="h-8 px-3 rounded-lg bg-[#0D0E14] hover:bg-white/[0.08] border border-white/[0.1] text-zinc-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Dismiss</span>
                </button>
                <button
                  id={`btn-sync-sop-${item.id}`}
                  type="button"
                  onClick={() => handleApply(item)}
                  className="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {!canManageOps ? <Lock className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                  <span>Apply 1-Click Sync ({item.proposedVersion})</span>
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
