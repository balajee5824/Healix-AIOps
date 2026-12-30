import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  Clock,
  Plus,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AssignedEngineer, IncidentSeverity, Tenant, UserRole } from '../types';
import {
  ALL_ENGINEERS,
  EscalationPolicy,
  EscalationStep,
  EscalationTargetType,
  ONCALL_UPDATED_EVENT,
  OnCallOverride,
  OnCallState,
  RotationCadence,
  ensureOnCallSeeded,
  getEngineerById,
  loadOnCallState,
  resolveOnCallAt,
  saveOnCallState,
  subscribeOnCallState,
} from '../lib/onCallData';
import { SeverityBadge } from './ui/SemanticBadges';
import { DataSourceBadge } from './ui/DataSourceBadge';
import { ConsoleCard, ConsoleCardHeader, PillToggle } from './ui/ConsoleSystem';
import { PersonaAvatar } from './ui/PersonaAvatar';


interface OnCallModuleProps {
  userRole?: UserRole;
  activeTenant?: Tenant;
}

export const OnCallModule: React.FC<OnCallModuleProps> = ({ userRole: propRole, activeTenant: propTenant }) => {
  const { activeTenant: ctxTenant, userProfile } = useAuth();
  const activeTenant = propTenant || ctxTenant;
  const tenantId = activeTenant?.id || 'tenant-global-fintech';
  const currentRole: UserRole = propRole || userProfile?.role || 'viewer';
  const canEdit =
    currentRole === 'ops_engineer' ||
    currentRole === 'approver' ||
    currentRole === 'tenant_admin' ||
    currentRole === 'super_admin';

  const [state, setState] = useState<OnCallState>(() => loadOnCallState(tenantId));
  const [activeTab, setActiveTab] = useState<'schedule' | 'policies'>('schedule');
  const [toast, setToast] = useState<string | null>(null);

  // Override form state
  const [showOverrideForm, setShowOverrideForm] = useState(false);
  const [ovEngineerId, setOvEngineerId] = useState('eng-2');
  const [ovStart, setOvStart] = useState(() => {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [ovEnd, setOvEnd] = useState(() => {
    const d = new Date(Date.now() + 2 * 86_400_000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [ovReason, setOvReason] = useState('');

  // New step state per policy
  const [addingStepFor, setAddingStepFor] = useState<string | null>(null);
  const [newStepTarget, setNewStepTarget] = useState<EscalationTargetType>('secondary');
  const [newStepLabel, setNewStepLabel] = useState('Notify Secondary On-Call');
  const [newStepWait, setNewStepWait] = useState(5);

  // Add engineer selector
  const [addEngId, setAddEngId] = useState('');

  useEffect(() => {
    void ensureOnCallSeeded(tenantId);
    const unsub = subscribeOnCallState(tenantId, setState);
    return () => unsub();
  }, [tenantId]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.tenantId === tenantId && detail?.state) {
        setState(detail.state);
      }
    };
    window.addEventListener(ONCALL_UPDATED_EVENT, handler);
    return () => window.removeEventListener(ONCALL_UPDATED_EVENT, handler);
  }, [tenantId]);

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const commit = (next: OnCallState, msg: string) => {
    setState({ ...next, isSeeded: false });
    saveOnCallState(next);
    showNotice(msg);
  };

  const currentOnCall = useMemo(() => resolveOnCallAt(state.schedule, Date.now()), [state.schedule]);

  const upcomingShifts = useMemo(() => {
    const stepMs = state.schedule.cadence === 'daily' ? 86_400_000 : 7 * 86_400_000;
    return [0, 1, 2, 3].map((offset) => {
      const ts = Date.now() + offset * stepMs;
      return { offset, res: resolveOnCallAt(state.schedule, ts) };
    });
  }, [state.schedule]);

  const availableEngineers = useMemo(
    () => ALL_ENGINEERS.filter((e) => !state.schedule.rotationEngineerIds.includes(e.id)),
    [state.schedule.rotationEngineerIds]
  );

  const handleCadenceChange = (cadence: RotationCadence) => {
    if (!canEdit) return;
    commit({ ...state, schedule: { ...state.schedule, cadence } }, `Rotation cadence updated to ${cadence}.`);
  };

  const handleMoveRotation = (idx: number, dir: -1 | 1) => {
    if (!canEdit) return;
    const target = idx + dir;
    const ids = [...state.schedule.rotationEngineerIds];
    if (target < 0 || target >= ids.length) return;
    [ids[idx], ids[target]] = [ids[target], ids[idx]];
    commit({ ...state, schedule: { ...state.schedule, rotationEngineerIds: ids } }, 'Rotation order updated.');
  };

  const handleRemoveFromRotation = (id: string) => {
    if (!canEdit || state.schedule.rotationEngineerIds.length <= 1) return;
    const ids = state.schedule.rotationEngineerIds.filter((e) => e !== id);
    commit({ ...state, schedule: { ...state.schedule, rotationEngineerIds: ids } }, 'Removed engineer from rotation.');
  };

  const handleAddToRotation = () => {
    if (!canEdit || !addEngId) return;
    if (state.schedule.rotationEngineerIds.includes(addEngId)) return;
    const ids = [...state.schedule.rotationEngineerIds, addEngId];
    setAddEngId('');
    commit({ ...state, schedule: { ...state.schedule, rotationEngineerIds: ids } }, 'Added engineer to rotation.');
  };

  const handleCreateOverride = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const sMs = new Date(ovStart).getTime();
    const eMs = new Date(ovEnd).getTime();
    if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || eMs <= sMs) {
      showNotice('Override end time must be after start time.');
      return;
    }
    const override: OnCallOverride = {
      id: `ov-${Date.now()}`,
      engineerId: ovEngineerId,
      startDate: new Date(ovStart).toISOString(),
      endDate: new Date(ovEnd).toISOString(),
      reason: ovReason.trim() || 'Coverage handoff',
      createdBy: userProfile?.displayName || currentRole,
      createdAt: new Date().toISOString(),
    };
    const next: OnCallState = {
      ...state,
      schedule: {
        ...state.schedule,
        overrides: [override, ...(state.schedule.overrides || [])],
      },
    };
    setOvReason('');
    setShowOverrideForm(false);
    commit(next, `Override saved for ${getEngineerById(ovEngineerId).name}.`);
  };

  const handleDeleteOverride = (id: string) => {
    if (!canEdit) return;
    commit(
      {
        ...state,
        schedule: {
          ...state.schedule,
          overrides: (state.schedule.overrides || []).filter((o) => o.id !== id),
        },
      },
      'Override removed.'
    );
  };

  const handleToggleSeverity = (policyId: string, sev: IncidentSeverity) => {
    if (!canEdit) return;
    const nextPolicies = state.policies.map((p) => {
      if (p.id === policyId) {
        const has = p.attachedSeverities.includes(sev);
        return {
          ...p,
          attachedSeverities: has ? p.attachedSeverities.filter((s) => s !== sev) : [...p.attachedSeverities, sev],
          updatedAt: new Date().toISOString(),
        };
      }
      // Keep each severity mapped to a single active policy
      return {
        ...p,
        attachedSeverities: p.attachedSeverities.filter((s) => s !== sev),
      };
    });
    commit({ ...state, policies: nextPolicies }, `Severity mapping updated for ${sev.toUpperCase()}.`);
  };

  const handleAddStep = (policyId: string) => {
    if (!canEdit) return;
    const nextPolicies = state.policies.map((p) => {
      if (p.id !== policyId) return p;
      const newStep: EscalationStep = {
        id: `st-${Date.now()}`,
        order: p.steps.length + 1,
        targetType: newStepTarget,
        targetLabel: newStepLabel.trim() || `Notify ${newStepTarget}`,
        waitMinutesBeforeNext: Math.max(0, Number(newStepWait) || 0),
      };
      return { ...p, steps: [...p.steps, newStep], updatedAt: new Date().toISOString() };
    });
    setAddingStepFor(null);
    commit({ ...state, policies: nextPolicies }, 'Escalation step added.');
  };

  const handleMoveStep = (policyId: string, idx: number, dir: -1 | 1) => {
    if (!canEdit) return;
    const nextPolicies = state.policies.map((p) => {
      if (p.id !== policyId) return p;
      const steps = [...p.steps].sort((a, b) => a.order - b.order);
      const t = idx + dir;
      if (t < 0 || t >= steps.length) return p;
      [steps[idx], steps[t]] = [steps[t], steps[idx]];
      return {
        ...p,
        steps: steps.map((s, i) => ({ ...s, order: i + 1 })),
        updatedAt: new Date().toISOString(),
      };
    });
    commit({ ...state, policies: nextPolicies }, 'Escalation step reordered.');
  };

  const handleDeleteStep = (policyId: string, stepId: string) => {
    if (!canEdit) return;
    const nextPolicies = state.policies.map((p) => {
      if (p.id !== policyId) return p;
      const filtered = p.steps.filter((s) => s.id !== stepId);
      return {
        ...p,
        steps: filtered.map((s, i) => ({ ...s, order: i + 1 })),
        updatedAt: new Date().toISOString(),
      };
    });
    commit({ ...state, policies: nextPolicies }, 'Escalation step removed.');
  };

  const handleUpdateStepWait = (policyId: string, stepId: string, wait: number) => {
    if (!canEdit) return;
    const nextPolicies = state.policies.map((p) => {
      if (p.id !== policyId) return p;
      return {
        ...p,
        steps: p.steps.map((s) => (s.id === stepId ? { ...s, waitMinutesBeforeNext: Math.max(0, wait) } : s)),
        updatedAt: new Date().toISOString(),
      };
    });
    commit({ ...state, policies: nextPolicies }, 'Escalation wait interval saved.');
  };

  return (
    <div className="space-y-7">
      {toast && (
        <div
          id="oncall-toast"
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-[#0B0D14] border border-emerald-500/40 text-xs font-medium text-emerald-300 shadow-xl flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <ConsoleCard variant="hero" padding="lg">
        <ConsoleCardHeader
          title={
            <span className="inline-flex flex-wrap items-center gap-2.5">
              <span>On-Call &amp; Escalation Policies</span>
              <DataSourceBadge source={state.isSeeded ? 'demo' : 'live'} />
            </span>
          }
          subtitle={`Rotation schedules and overrides determine the assigned owner on every new Critical incident · ${activeTenant?.name}`}
          action={
            <div className="flex items-center gap-3 bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] rounded-[16px] px-4 py-3 shrink-0">
              <PersonaAvatar
                engineerId={currentOnCall.primary.id}
                name={currentOnCall.primary.name}
                size="md"
                className="w-10 h-10"
              />
              <div className="min-w-0">
                <div className="text-[11px] text-[var(--hx-text-muted)] flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[var(--hx-success)]" />
                  <span>On-Call Now {currentOnCall.isOverrideActive ? '(Override)' : '(Rotation)'}</span>
                </div>
                <div id="oncall-active-primary" className="text-sm font-semibold text-[var(--hx-text-primary)] truncate">
                  {currentOnCall.primary.name}
                </div>
                <div className="text-[11px] text-[var(--hx-text-dim)]">
                  Secondary: {currentOnCall.secondary.name}
                </div>
              </div>
            </div>
          }
        />
      </ConsoleCard>

      {/* Single-Row Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex max-w-full overflow-x-auto no-scrollbar items-center gap-1 p-1 rounded-[14px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]">
          <button
            id="oncall-tab-schedule"
            type="button"
            onClick={() => setActiveTab('schedule')}
            className={`h-9 px-4 rounded-[10px] text-[13px] font-medium flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'schedule'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
            <span>Rotation &amp; Overrides</span>
          </button>
          <button
            id="oncall-tab-policies"
            type="button"
            onClick={() => setActiveTab('policies')}
            className={`h-9 px-4 rounded-[10px] text-[13px] font-medium flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'policies'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 text-[var(--hx-accent-secondary)]" />
            <span>Escalation Policies</span>
            <span className="text-[11px] font-mono text-[var(--hx-text-dim)] tabular-nums">{state.policies.length}</span>
          </button>
        </div>

        {activeTab === 'schedule' && canEdit && (
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs text-[var(--hx-text-muted)]">Cadence:</span>
            <PillToggle
              size="sm"
              ariaLabel="Rotation cadence"
              value={state.schedule.cadence}
              onChange={handleCadenceChange}
              options={[
                { id: 'daily', label: 'Daily' },
                { id: 'weekly', label: 'Weekly' },
              ]}
            />
            <button
              id="btn-add-oncall-override"
              type="button"
              onClick={() => setShowOverrideForm((v) => !v)}
              className="h-10 px-4 rounded-full bg-[var(--hx-text-primary)] text-[var(--hx-bg)] hover:opacity-90 text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Override</span>
            </button>
          </div>
        )}
      </div>

      {activeTab === 'schedule' ? (
        <div className="space-y-6">
          {/* Override Form */}
          {showOverrideForm && canEdit && (
            <form
              id="oncall-override-form"
              onSubmit={handleCreateOverride}
              className="rounded-xl bg-[#0B0D14] border border-sky-500/35 p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="healix-section-title">Create Coverage Override</h2>
                <button
                  type="button"
                  onClick={() => setShowOverrideForm(false)}
                  className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="healix-meta text-zinc-400 block">Engineer</label>
                  <select
                    id="override-engineer-select"
                    value={ovEngineerId}
                    onChange={(e) => setOvEngineerId(e.target.value)}
                    className="healix-input"
                  >
                    {ALL_ENGINEERS.map((eng) => (
                      <option key={eng.id} value={eng.id}>
                        {eng.name} ({eng.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="healix-meta text-zinc-400 block">Start Date &amp; Time</label>
                  <input
                    id="override-start-input"
                    type="datetime-local"
                    value={ovStart}
                    onChange={(e) => setOvStart(e.target.value)}
                    className="healix-input"
                  />
                </div>
                <div className="space-y-1">
                  <label className="healix-meta text-zinc-400 block">End Date &amp; Time</label>
                  <input
                    id="override-end-input"
                    type="datetime-local"
                    value={ovEnd}
                    onChange={(e) => setOvEnd(e.target.value)}
                    className="healix-input"
                  />
                </div>
                <div className="space-y-1">
                  <label className="healix-meta text-zinc-400 block">Reason</label>
                  <input
                    id="override-reason-input"
                    type="text"
                    placeholder="e.g., PTO swap, release weekend"
                    value={ovReason}
                    onChange={(e) => setOvReason(e.target.value)}
                    className="healix-input"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowOverrideForm(false)} className="healix-btn-secondary">
                  Cancel
                </button>
                <button id="btn-save-oncall-override" type="submit" className="healix-btn-primary">
                  Save Override
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Rotation Order */}
            <div className="lg:col-span-2 rounded-xl bg-[#07080D] border border-white/[0.08] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="healix-section-title flex items-center gap-2">
                    <Users className="w-4 h-4 text-sky-400" />
                    <span>{state.schedule.name}</span>
                  </h2>
                  <p className="healix-meta text-zinc-400 mt-0.5">
                    {state.schedule.team} · Rotates {state.schedule.cadence} · {state.schedule.rotationEngineerIds.length} engineers
                  </p>
                </div>
              </div>

              <div className="divide-y divide-white/[0.06] border border-white/[0.08] rounded-xl overflow-hidden bg-[#0D0E14]">
                {state.schedule.rotationEngineerIds.map((engId, idx) => {
                  const eng = getEngineerById(engId);
                  const isCurrentPrimary = currentOnCall.primary.id === eng.id;
                  return (
                    <div key={engId} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono text-xs text-zinc-500 w-5 tabular-nums">{idx + 1}.</span>
                        <PersonaAvatar engineerId={eng.id} name={eng.name} size="sm" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-white flex items-center gap-2">
                            <span className="truncate">{eng.name}</span>
                            {isCurrentPrimary && (
                              <span className="healix-meta text-emerald-400 font-semibold">· Active Primary</span>
                            )}
                          </div>
                          <div className="healix-meta text-zinc-400 truncate">
                            {eng.role} · {eng.email}
                          </div>
                        </div>
                      </div>
                      {canEdit && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleMoveRotation(idx, -1)}
                            disabled={idx === 0}
                            className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Move up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveRotation(idx, 1)}
                            disabled={idx === state.schedule.rotationEngineerIds.length - 1}
                            className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Move down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromRotation(engId)}
                            disabled={state.schedule.rotationEngineerIds.length <= 1}
                            className="p-1.5 rounded-lg hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 disabled:opacity-30 cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {canEdit && availableEngineers.length > 0 && (
                <div className="flex items-center gap-2 pt-1">
                  <select
                    value={addEngId}
                    onChange={(e) => setAddEngId(e.target.value)}
                    className="healix-input max-w-xs"
                  >
                    <option value="">Add engineer to rotation...</option>
                    {availableEngineers.map((eng) => (
                      <option key={eng.id} value={eng.id}>
                        {eng.name} ({eng.role})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddToRotation}
                    disabled={!addEngId}
                    className="healix-btn-secondary disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              )}
            </div>

            {/* Upcoming Shifts & Active Overrides */}
            <div className="space-y-5">
              <div className="rounded-xl bg-[#07080D] border border-white/[0.08] p-5 space-y-3">
                <h2 className="healix-section-title flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-400" />
                  <span>Upcoming Shifts</span>
                </h2>
                <div className="space-y-2.5">
                  {upcomingShifts.map(({ offset, res }) => (
                    <div key={offset} className="p-3 rounded-lg bg-[#0D0E14] border border-white/[0.06] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{res.primary.name}</span>
                        {res.isOverrideActive && (
                          <span className="healix-meta text-amber-400 font-medium">Override</span>
                        )}
                      </div>
                      <div className="healix-meta text-zinc-400 font-mono tabular-nums">{res.periodLabel}</div>
                      <div className="healix-meta text-zinc-500">Secondary: {res.secondary.name}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-[#07080D] border border-white/[0.08] p-5 space-y-3">
                <h2 className="healix-section-title">Active &amp; Scheduled Overrides</h2>
                {(state.schedule.overrides || []).length === 0 ? (
                  <p className="text-xs text-zinc-400">No overrides scheduled. Rotation order is active.</p>
                ) : (
                  <div className="space-y-2.5">
                    {state.schedule.overrides.map((ov) => {
                      const eng = getEngineerById(ov.engineerId);
                      return (
                        <div key={ov.id} className="p-3 rounded-lg bg-amber-500/[0.06] border border-amber-500/25 flex items-start justify-between gap-2">
                          <div className="space-y-0.5 min-w-0">
                            <div className="text-xs font-semibold text-white">{eng.name}</div>
                            <div className="healix-meta text-zinc-400 font-mono tabular-nums">
                              {new Date(ov.startDate).toLocaleDateString()} → {new Date(ov.endDate).toLocaleDateString()}
                            </div>
                            <div className="healix-meta text-amber-300">{ov.reason}</div>
                          </div>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => handleDeleteOverride(ov.id)}
                              className="p-1 text-zinc-400 hover:text-rose-300 cursor-pointer shrink-0"
                              title="Remove override"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {state.policies.map((pol: EscalationPolicy) => {
            const sortedSteps = [...pol.steps].sort((a, b) => a.order - b.order);
            return (
              <div key={pol.id} className="rounded-xl bg-[#07080D] border border-white/[0.08] p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h2 className="healix-section-title">{pol.name}</h2>
                    <p className="healix-meta text-zinc-400 mt-0.5">
                      {sortedSteps.length} step{sortedSteps.length === 1 ? '' : 's'} · Repeats {pol.repeatCount}× if unacknowledged
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="healix-meta text-zinc-400">Attached Severities:</span>
                    {(['disaster', 'critical', 'warning', 'info'] as IncidentSeverity[]).map((sev) => {
                      const active = pol.attachedSeverities.includes(sev);
                      return (
                        <button
                          key={sev}
                          type="button"
                          onClick={() => handleToggleSeverity(pol.id, sev)}
                          className={`rounded-md transition-opacity cursor-pointer ${active ? 'opacity-100 ring-1 ring-sky-400/60' : 'opacity-40 hover:opacity-80'}`}
                          title={active ? `Remove ${sev} from policy` : `Attach ${sev} to policy`}
                        >
                          <SeverityBadge severity={sev} compact />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ordered steps */}
                <div className="space-y-2">
                  {sortedSteps.map((step, idx) => (
                    <div
                      key={step.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg bg-[#0D0E14] border border-white/[0.06]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-[#006CFF]/15 border border-sky-400/30 text-sky-300 text-xs font-mono flex items-center justify-center shrink-0 tabular-nums">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white">{step.targetLabel}</div>
                          <div className="healix-meta text-zinc-400 capitalize">
                            Target: {step.targetType}
                            {step.targetType === 'primary' && ` (${currentOnCall.primary.name})`}
                            {step.targetType === 'secondary' && ` (${currentOnCall.secondary.name})`}
                            {step.targetType === 'manager' && ` (${currentOnCall.manager.name})`}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {idx < sortedSteps.length - 1 && (
                          <label className="flex items-center gap-1.5 healix-meta text-zinc-400">
                            <span>Wait</span>
                            <input
                              type="number"
                              min={0}
                              max={120}
                              value={step.waitMinutesBeforeNext}
                              onChange={(e) => handleUpdateStepWait(pol.id, step.id, Number(e.target.value))}
                              disabled={!canEdit}
                              className="w-14 px-2 py-1 rounded bg-[#07080D] border border-white/[0.12] text-xs font-mono text-white tabular-nums"
                            />
                            <span>min</span>
                          </label>
                        )}
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleMoveStep(pol.id, idx, -1)}
                              disabled={idx === 0}
                              className="p-1 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveStep(pol.id, idx, 1)}
                              disabled={idx === sortedSteps.length - 1}
                              className="p-1 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteStep(pol.id, step.id)}
                              disabled={sortedSteps.length <= 1}
                              className="p-1 text-zinc-400 hover:text-rose-300 disabled:opacity-30 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {canEdit && (
                  addingStepFor === pol.id ? (
                    <div className="p-3 rounded-lg bg-[#0B0D14] border border-sky-500/30 flex flex-col sm:flex-row gap-2">
                      <select
                        value={newStepTarget}
                        onChange={(e) => {
                          const t = e.target.value as EscalationTargetType;
                          setNewStepTarget(t);
                          setNewStepLabel(`Notify ${t.charAt(0).toUpperCase() + t.slice(1)}`);
                        }}
                        className="healix-input sm:w-40"
                      >
                        <option value="primary">Primary On-Call</option>
                        <option value="secondary">Secondary On-Call</option>
                        <option value="manager">Manager / Exec</option>
                        <option value="channel">Slack / Channel</option>
                      </select>
                      <input
                        type="text"
                        value={newStepLabel}
                        onChange={(e) => setNewStepLabel(e.target.value)}
                        placeholder="Step label"
                        className="healix-input flex-1"
                      />
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={newStepWait}
                        onChange={(e) => setNewStepWait(Number(e.target.value))}
                        className="healix-input sm:w-24"
                        title="Wait minutes before next step"
                      />
                      <button type="button" onClick={() => handleAddStep(pol.id)} className="healix-btn-primary">
                        Save Step
                      </button>
                      <button type="button" onClick={() => setAddingStepFor(null)} className="healix-btn-secondary">
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAddingStepFor(pol.id)}
                      className="text-xs font-medium text-sky-400 hover:text-sky-300 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add escalation step</span>
                    </button>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
