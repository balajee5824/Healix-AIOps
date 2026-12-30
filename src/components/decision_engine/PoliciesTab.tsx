import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileCheck,
  Lock,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  Sliders,
} from 'lucide-react';
import { ModuleId, UserRole } from '../../types';
import {
  DecisionEscalationOverride,
  DecisionPolicy,
  DecisionRiskCeiling,
  ESCALATION_OVERRIDE_LABELS,
  PolicyChangeLogEntry,
  SimulationRunRecord,
  canEditDecisionPolicies,
  updateDecisionPolicy,
} from '../../lib/decisionEngine';
import { loadPersistedAIModels } from '../../lib/aiGovernanceData';
import { PlatformBrandGlyph, PlatformBrandIcon, inferServicePlatformIcon } from '../icons/PlatformBrandIcon';

interface PoliciesTabProps {
  tenantId: string;
  userRole: UserRole;
  userName: string;
  userEmail: string;
  policies: DecisionPolicy[];
  changeLog: PolicyChangeLogEntry[];
  simulationHistory: SimulationRunRecord[];
  onPoliciesChanged: () => void;
  onNavigateModule: (moduleId: ModuleId) => void;
}

interface PolicyDraft {
  autoApproveConfidenceThreshold: number;
  riskCeiling: DecisionRiskCeiling;
  escalationPathOverride: DecisionEscalationOverride;
  linkedSimulationId: string;
}

export const PoliciesTab: React.FC<PoliciesTabProps> = ({
  tenantId,
  userRole,
  userName,
  userEmail,
  policies,
  changeLog,
  simulationHistory,
  onPoliciesChanged,
  onNavigateModule,
}) => {
  const canEdit = canEditDecisionPolicies(userRole);
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState<Record<string, PolicyDraft>>({});
  const [errorsByPolicy, setErrorsByPolicy] = useState<Record<string, string>>({});
  const [saveBanner, setSaveBanner] = useState<string | null>(null);

  const aiModels = useMemo(() => loadPersistedAIModels(tenantId), [tenantId, policies]);
  const killSwitchedModelIds = useMemo(
    () => new Set(aiModels.filter((m) => m.killSwitchActive).map((m) => m.id)),
    [aiModels]
  );

  // Sync draft cache when policies update externally
  useEffect(() => {
    setDrafts((prev) => {
      const next: Record<string, PolicyDraft> = {};
      for (const p of policies) {
        next[p.id] = prev[p.id] || {
          autoApproveConfidenceThreshold: p.autoApproveConfidenceThreshold,
          riskCeiling: p.riskCeiling,
          escalationPathOverride: p.escalationPathOverride,
          linkedSimulationId: '',
        };
      }
      return next;
    });
  }, [policies]);

  const filteredPolicies = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return policies;
    return policies.filter(
      (p) =>
        p.sopTitle.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.monitoringLayer.toLowerCase().includes(q) ||
        p.sopId.toLowerCase().includes(q)
    );
  }, [policies, search]);

  const getDraft = (p: DecisionPolicy): PolicyDraft =>
    drafts[p.id] || {
      autoApproveConfidenceThreshold: p.autoApproveConfidenceThreshold,
      riskCeiling: p.riskCeiling,
      escalationPathOverride: p.escalationPathOverride,
      linkedSimulationId: '',
    };

  const setPolicyDraft = (policyId: string, patch: Partial<PolicyDraft>) => {
    setErrorsByPolicy((prev) => {
      const copy = { ...prev };
      delete copy[policyId];
      return copy;
    });
    setSaveBanner(null);
    setDrafts((prev) => {
      const base = policies.find((p) => p.id === policyId);
      const current = prev[policyId] || {
        autoApproveConfidenceThreshold: base?.autoApproveConfidenceThreshold ?? 90,
        riskCeiling: base?.riskCeiling ?? 'medium',
        escalationPathOverride: base?.escalationPathOverride ?? 'approver_queue',
        linkedSimulationId: '',
      };
      return { ...prev, [policyId]: { ...current, ...patch } };
    });
  };

  const handleSave = async (policy: DecisionPolicy) => {
    const d = getDraft(policy);
    const res = await updateDecisionPolicy({
      tenantId,
      policyId: policy.id,
      updates: {
        autoApproveConfidenceThreshold: d.autoApproveConfidenceThreshold,
        riskCeiling: d.riskCeiling,
        escalationPathOverride: d.escalationPathOverride,
      },
      actor: {
        name: userName,
        email: userEmail,
        role: userRole,
      },
      linkedSimulationId: d.linkedSimulationId || undefined,
    });

    if (!res.ok) {
      setErrorsByPolicy((prev) => ({
        ...prev,
        [policy.id]: res.error || 'Failed to save policy update.',
      }));
      return;
    }

    setErrorsByPolicy((prev) => {
      const copy = { ...prev };
      delete copy[policy.id];
      return copy;
    });

    if (res.changeEntry) {
      setSaveBanner(
        `Saved policy for "${policy.sopTitle}" (${res.changeEntry.summary}) and recorded immutable entry in Governance & Audit Ledger.`
      );
    } else {
      setSaveBanner(`No threshold or ceiling changes detected for "${policy.sopTitle}".`);
    }

    setDrafts((prev) => ({
      ...prev,
      [policy.id]: {
        autoApproveConfidenceThreshold: res.updatedPolicy?.autoApproveConfidenceThreshold ?? d.autoApproveConfidenceThreshold,
        riskCeiling: res.updatedPolicy?.riskCeiling ?? d.riskCeiling,
        escalationPathOverride: res.updatedPolicy?.escalationPathOverride ?? d.escalationPathOverride,
        linkedSimulationId: '',
      },
    }));

    onPoliciesChanged();
  };

  const handleResetDraft = (policy: DecisionPolicy) => {
    setErrorsByPolicy((prev) => {
      const copy = { ...prev };
      delete copy[policy.id];
      return copy;
    });
    setDrafts((prev) => ({
      ...prev,
      [policy.id]: {
        autoApproveConfidenceThreshold: policy.autoApproveConfidenceThreshold,
        riskCeiling: policy.riskCeiling,
        escalationPathOverride: policy.escalationPathOverride,
        linkedSimulationId: '',
      },
    }));
  };

  return (
    <div className="space-y-5">
      {/* RBAC Enforcement Notice */}
      {!canEdit && (
        <div
          id="policies-readonly-banner"
          className="rounded-[16px] bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <Lock className="w-4 h-4 text-[var(--hx-warning)] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-[var(--hx-warning)]">
                Read-Only Policy View ({userRole.replace('_', ' ').toUpperCase()})
              </div>
              <p className="text-xs text-[var(--hx-text-secondary)]">
                Your current role can inspect routing policies and audit history, but editing auto-approve thresholds or risk ceilings requires Approver, Tenant Admin, or Super Admin permissions.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Governance Kill-Switch Awareness Bar */}
      {killSwitchedModelIds.size > 0 && (
        <div
          id="policies-killswitch-warning"
          className="rounded-[16px] bg-[var(--hx-surface-raised)] border border-[var(--hx-border-strong)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-4 h-4 text-[var(--hx-critical)] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-[var(--hx-text-primary)]">
                AI Governance Kill-Switch Active ({killSwitchedModelIds.size} model suspended)
              </div>
              <p className="text-xs text-[var(--hx-text-muted)]">
                SOP policies bound to paused AI models cannot be relaxed to High risk ceiling or &lt; 85% confidence until restored in Governance &amp; Audit.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateModule('ai_governance')}
            className="h-8 px-3 rounded-lg bg-[var(--hx-surface)] hover:bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs font-medium text-[var(--hx-text-primary)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Open Governance</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      )}

      {saveBanner && (
        <div
          id="policy-save-success"
          className="rounded-[14px] bg-[var(--status-success-bg)] border border-[var(--status-success-border)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[var(--hx-success)]"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{saveBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateModule('audit')}
            className="font-semibold underline hover:opacity-80 cursor-pointer whitespace-nowrap shrink-0 text-left"
          >
            View Audit Ledger →
          </button>
        </div>
      )}

      {/* Search & Policy Count */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[var(--hx-text-dim)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="policies-search-input"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter policies by SOP, category, or layer…"
            className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-[var(--hx-surface)] border border-[var(--hx-border)] focus:border-[var(--border-brand)] text-xs text-[var(--hx-text-primary)] placeholder:text-[var(--hx-text-dim)] outline-none"
          />
        </div>
        <div className="text-xs text-[var(--hx-text-muted)] font-mono tabular-nums">
          {filteredPolicies.length} of {policies.length} governed SOP policies
        </div>
      </div>

      {/* Policy Rows / Cards */}
      <div className="space-y-3">
        {filteredPolicies.map((policy) => {
          const d = getDraft(policy);
          const isDirty =
            d.autoApproveConfidenceThreshold !== policy.autoApproveConfidenceThreshold ||
            d.riskCeiling !== policy.riskCeiling ||
            d.escalationPathOverride !== policy.escalationPathOverride;
          const err = errorsByPolicy[policy.id];
          const hasKillSwitch = policy.linkedAiModelId && killSwitchedModelIds.has(policy.linkedAiModelId);

          return (
            <div
              key={policy.id}
              id={`policy-card-${policy.id}`}
              className="rounded-[18px] bg-[var(--hx-surface)] border border-[var(--hx-border)] p-5 space-y-4"
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3 border-b border-[var(--hx-border)] pb-3.5">
                <div className="flex items-start gap-3 min-w-0">
                  <PlatformBrandIcon
                    id={inferServicePlatformIcon(`${policy.sopTitle} ${policy.category}`, policy.monitoringLayer)}
                    size="md"
                    className="mt-0.5"
                  />
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--hx-text-muted)]">
                      <span className="font-mono text-[var(--hx-accent-primary)]">{policy.sopId}</span>
                      <span aria-hidden="true">·</span>
                      <span>{policy.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{policy.monitoringLayer}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1.5" title="Signal sources evaluated by this policy">
                        {(
                          policy.monitoringLayer.toLowerCase().includes('database')
                            ? ['pagerduty', 'cloudwatch', 'datadog']
                            : policy.monitoringLayer.toLowerCase().includes('kubernetes')
                            ? ['prometheus', 'datadog', 'cloudwatch']
                            : policy.monitoringLayer.toLowerCase().includes('virtualization')
                            ? ['vcenter', 'zabbix']
                            : policy.monitoringLayer.toLowerCase().includes('ai')
                            ? ['datadog', 'cloudwatch']
                            : ['prometheus', 'zabbix', 'pagerduty']
                        ).map((srcId) => (
                          <PlatformBrandGlyph
                            key={srcId}
                            id={srcId as 'pagerduty' | 'prometheus' | 'datadog' | 'cloudwatch' | 'zabbix' | 'vcenter'}
                            className="w-3.5 h-3.5"
                          />
                        ))}
                      </span>
                      {hasKillSwitch && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[var(--hx-critical)]">
                            Kill-Switch Enforced
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-[var(--hx-text-primary)]">
                      {policy.sopTitle}
                    </h3>
                  </div>
                </div>

                <div className="text-xs text-[var(--hx-text-dim)] font-mono tabular-nums shrink-0 lg:text-right">
                  <div>Updated by {policy.updatedBy}</div>
                  <div>{new Date(policy.updatedAt).toLocaleDateString()}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4 items-end">
                {/* Auto-Approve Confidence Threshold */}
                <div className="xl:col-span-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <label
                      htmlFor={`policy-threshold-input-${policy.id}`}
                      className="font-medium text-[var(--hx-text-secondary)] flex items-center gap-1.5"
                    >
                      <Sliders className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
                      <span>Auto-Approve Confidence</span>
                    </label>
                    <span className="font-mono font-bold tabular-nums text-[var(--hx-accent-primary)]">
                      {d.autoApproveConfidenceThreshold}%
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      id={`policy-threshold-slider-${policy.id}`}
                      type="range"
                      min={0}
                      max={100}
                      disabled={!canEdit}
                      value={
                        Number.isFinite(d.autoApproveConfidenceThreshold)
                          ? Math.min(100, Math.max(0, d.autoApproveConfidenceThreshold))
                          : 0
                      }
                      onChange={(e) =>
                        setPolicyDraft(policy.id, {
                          autoApproveConfidenceThreshold: Number(e.target.value),
                        })
                      }
                      className="flex-1 accent-[#18B8E6] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                    <input
                      id={`policy-threshold-input-${policy.id}`}
                      type="number"
                      min={0}
                      max={100}
                      disabled={!canEdit}
                      value={d.autoApproveConfidenceThreshold}
                      onChange={(e) =>
                        setPolicyDraft(policy.id, {
                          autoApproveConfidenceThreshold: Number(e.target.value),
                        })
                      }
                      className="w-16 h-9 px-2 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs font-mono text-right tabular-nums text-[var(--hx-text-primary)] outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>

                {/* Risk Ceiling */}
                <div className="xl:col-span-3 space-y-2">
                  <label
                    htmlFor={`policy-risk-select-${policy.id}`}
                    className="block text-xs font-medium text-[var(--hx-text-secondary)]"
                  >
                    Blast-Radius Risk Ceiling
                  </label>
                  <select
                    id={`policy-risk-select-${policy.id}`}
                    disabled={!canEdit}
                    value={d.riskCeiling}
                    onChange={(e) =>
                      setPolicyDraft(policy.id, {
                        riskCeiling: e.target.value as DecisionRiskCeiling,
                      })
                    }
                    className="w-full h-9 px-3 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs text-[var(--hx-text-primary)] outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <option value="low">Low risk only</option>
                    <option value="medium">Low + Medium risk</option>
                    <option value="high">Low + Medium + High risk</option>
                  </select>
                </div>

                {/* Escalation Path Override */}
                <div className="xl:col-span-3 space-y-2">
                  <label
                    htmlFor={`policy-escalation-select-${policy.id}`}
                    className="block text-xs font-medium text-[var(--hx-text-secondary)]"
                  >
                    Escalation Path Override
                  </label>
                  <select
                    id={`policy-escalation-select-${policy.id}`}
                    disabled={!canEdit}
                    value={d.escalationPathOverride}
                    onChange={(e) =>
                      setPolicyDraft(policy.id, {
                        escalationPathOverride: e.target.value as DecisionEscalationOverride,
                      })
                    }
                    className="w-full h-9 px-3 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs text-[var(--hx-text-primary)] outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {(Object.keys(ESCALATION_OVERRIDE_LABELS) as DecisionEscalationOverride[]).map((key) => (
                      <option key={key} value={key}>
                        {ESCALATION_OVERRIDE_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Actions */}
                <div className="xl:col-span-2 flex items-center justify-end gap-2">
                  {canEdit && isDirty && (
                    <button
                      type="button"
                      onClick={() => handleResetDraft(policy)}
                      aria-label="Reset unsaved draft"
                      className="h-9 px-2.5 rounded-lg bg-[var(--hx-surface-inset)] hover:bg-[var(--hx-surface-raised)] border border-[var(--hx-border-strong)] text-xs text-[var(--hx-text-muted)] inline-flex items-center justify-center cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    id={`policy-save-btn-${policy.id}`}
                    type="button"
                    disabled={!canEdit || !isDirty}
                    onClick={() => handleSave(policy)}
                    className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                      !canEdit || !isDirty
                        ? 'bg-[var(--hx-surface-inset)] text-[var(--hx-text-dim)] border border-[var(--hx-border)] cursor-not-allowed'
                        : 'bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white cursor-pointer'
                    }`}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Policy</span>
                  </button>
                </div>
              </div>

              {/* Optional Pre-Deployment Simulation Link */}
              {canEdit && isDirty && simulationHistory.length > 0 && (
                <div className="pt-2 border-t border-[var(--hx-border)] flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
                  <span className="text-[var(--hx-text-muted)]">Link Simulator Validation (optional):</span>
                  <select
                    value={d.linkedSimulationId}
                    onChange={(e) => setPolicyDraft(policy.id, { linkedSimulationId: e.target.value })}
                    className="h-8 px-2.5 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-primary)] outline-none max-w-md"
                  >
                    <option value="">None linked</option>
                    {simulationHistory.slice(0, 10).map((sim) => (
                      <option key={sim.id} value={sim.id}>
                        {sim.id} · {sim.scenarioTitle.slice(0, 48)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Inline Validation / Conflict Error */}
              {err && (
                <div
                  id={`policy-error-${policy.id}`}
                  role="alert"
                  className="p-3 rounded-xl bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] text-xs text-[var(--hx-critical)] flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{err}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Policy Change Log + Governance Audit Sync */}
      <div
        id="policy-changelog-table"
        className="rounded-[20px] bg-[var(--hx-surface)] border border-[var(--hx-border)] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hx-border)] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--hx-text-primary)]">
              Policy Change Log
            </h3>
            <p className="text-xs text-[var(--hx-text-muted)] mt-0.5">
              Every policy save writes both here and to the immutable Governance &amp; Audit Ledger.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateModule('audit')}
            className="h-8 px-3 rounded-lg bg-[var(--hx-surface-raised)] hover:bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs font-medium text-[var(--hx-accent-primary)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FileCheck className="w-3.5 h-3.5" />
            <span>Open Audit Ledger</span>
          </button>
        </div>

        {changeLog.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--hx-text-muted)]">
            No policy modifications recorded yet in this workspace. Edit any threshold or ceiling above to create the first audited policy revision.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--hx-border)] text-[var(--hx-text-muted)]">
                  <th className="py-2.5 pr-4 font-medium">Timestamp</th>
                  <th className="py-2.5 pr-4 font-medium">Operator</th>
                  <th className="py-2.5 pr-4 font-medium">SOP Policy</th>
                  <th className="py-2.5 pr-4 font-medium">Changes (Old → New)</th>
                  <th className="py-2.5 font-medium text-right">Audit Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hx-border)]">
                {changeLog.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[var(--hx-surface-inset)]/60">
                    <td className="py-3 pr-4 font-mono tabular-nums text-[var(--hx-text-muted)] whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <div className="font-medium text-[var(--hx-text-primary)]">{entry.actorName}</div>
                      <div className="text-[11px] font-mono text-[var(--hx-text-dim)]">{entry.actorRole}</div>
                    </td>
                    <td className="py-3 pr-4 font-medium text-[var(--hx-text-primary)]">
                      {entry.sopTitle}
                    </td>
                    <td className="py-3 pr-4 text-[var(--hx-text-secondary)]">
                      {entry.summary}
                      {entry.linkedSimulationId && (
                        <span className="ml-2 font-mono text-[11px] text-[var(--hx-accent-primary)]">
                          [{entry.linkedSimulationId}]
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-[var(--hx-accent-primary)] whitespace-nowrap">
                      {entry.auditLogId || entry.id}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
