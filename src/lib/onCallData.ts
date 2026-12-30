import { AssignedEngineer, IncidentSeverity } from '../types';
import { ENGINEERS_POOL, handleFirestoreError, OperationType } from './overviewData';
import { auth, db, doc, getDoc, setDoc, onSnapshot, cleanFirestoreData } from './firebase';
import { ensureTenantDomainSeeded } from './firestoreSeed';

export type RotationCadence = 'daily' | 'weekly';

export interface OnCallOverride {
  id: string;
  engineerId: string;
  startDate: string; // ISO string or YYYY-MM-DDTHH:mm
  endDate: string;
  reason: string;
  createdBy: string;
  createdAt: string;
}

export interface OnCallSchedule {
  id: string;
  name: string;
  team: string;
  cadence: RotationCadence;
  anchorDate: string; // ISO date from which rotation starts
  rotationEngineerIds: string[];
  overrides: OnCallOverride[];
  updatedAt: string;
}

export type EscalationTargetType = 'primary' | 'secondary' | 'manager' | 'channel';

export interface EscalationStep {
  id: string;
  order: number;
  targetType: EscalationTargetType;
  targetLabel: string;
  waitMinutesBeforeNext: number;
}

export interface EscalationPolicy {
  id: string;
  name: string;
  attachedSeverities: IncidentSeverity[];
  steps: EscalationStep[];
  repeatCount: number;
  updatedAt: string;
}

export interface OnCallState {
  id?: string;
  tenantId: string;
  schedule: OnCallSchedule;
  policies: EscalationPolicy[];
  isSeeded?: boolean;
}

export const ONCALL_UPDATED_EVENT = 'healix:oncall-updated';
const STORAGE_PREFIX = 'healix_oncall_state_v1_';
const onCallMemoryCache = new Map<string, OnCallState>();

export const ALL_ENGINEERS: AssignedEngineer[] = Object.values(ENGINEERS_POOL);

export function getEngineerById(id: string): AssignedEngineer {
  return ALL_ENGINEERS.find((e) => e.id === id) || ENGINEERS_POOL.sarah;
}

export function createDefaultOnCallState(tenantId: string): OnCallState {
  const anchor = new Date();
  anchor.setUTCHours(0, 0, 0, 0);
  anchor.setUTCDate(anchor.getUTCDate() - 10);

  return {
    id: tenantId,
    tenantId,
    isSeeded: true,
    schedule: {
      id: `sched-${tenantId}`,
      name: 'Hybrid SRE Primary Rotation',
      team: 'Core Platform & Cloud Reliability',
      cadence: 'weekly',
      anchorDate: anchor.toISOString(),
      rotationEngineerIds: ['eng-1', 'eng-2', 'eng-3', 'eng-4', 'eng-5'],
      overrides: [],
      updatedAt: new Date().toISOString(),
    },
    policies: [
      {
        id: 'pol-disaster-exec',
        name: 'Sev-0 / Critical Pager Escalation',
        attachedSeverities: ['disaster', 'critical'],
        repeatCount: 2,
        updatedAt: new Date().toISOString(),
        steps: [
          { id: 'st-1', order: 1, targetType: 'primary', targetLabel: 'Notify Primary On-Call', waitMinutesBeforeNext: 5 },
          { id: 'st-2', order: 2, targetType: 'secondary', targetLabel: 'Notify Secondary On-Call', waitMinutesBeforeNext: 10 },
          { id: 'st-3', order: 3, targetType: 'manager', targetLabel: 'Notify Engineering Manager & Exec Bridge', waitMinutesBeforeNext: 0 },
        ],
      },
      {
        id: 'pol-warning-std',
        name: 'Warning / Standard Triage',
        attachedSeverities: ['warning'],
        repeatCount: 1,
        updatedAt: new Date().toISOString(),
        steps: [
          { id: 'st-w1', order: 1, targetType: 'primary', targetLabel: 'Notify Primary On-Call (Slack + App)', waitMinutesBeforeNext: 15 },
          { id: 'st-w2', order: 2, targetType: 'secondary', targetLabel: 'Notify Secondary On-Call', waitMinutesBeforeNext: 0 },
        ],
      },
      {
        id: 'pol-info-review',
        name: 'Info / Digest Queue',
        attachedSeverities: ['info'],
        repeatCount: 0,
        updatedAt: new Date().toISOString(),
        steps: [
          { id: 'st-i1', order: 1, targetType: 'channel', targetLabel: 'Log to #sre-daily-digest Channel', waitMinutesBeforeNext: 0 },
        ],
      },
    ],
  };
}

function storageKey(tenantId: string): string {
  return `${STORAGE_PREFIX}${tenantId}`;
}

export function loadOnCallState(tenantId: string): OnCallState {
  const mem = onCallMemoryCache.get(tenantId);
  if (mem) return mem;
  if (!auth?.currentUser && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(storageKey(tenantId));
      if (raw) {
        const parsed = JSON.parse(raw) as OnCallState;
        if (parsed?.schedule?.rotationEngineerIds?.length > 0 && Array.isArray(parsed.policies)) {
          return parsed;
        }
      }
    } catch {
      // Fallback to default
    }
  }
  return createDefaultOnCallState(tenantId);
}

export async function ensureOnCallSeeded(tenantId: string): Promise<boolean> {
  if (!auth?.currentUser || !db || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'on_call', async () => {
    const ref = doc(db, 'on_call_schedules', tenantId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const initial = createDefaultOnCallState(tenantId);
      await setDoc(ref, cleanFirestoreData(initial), { merge: true });
      onCallMemoryCache.set(tenantId, initial);
    } else {
      onCallMemoryCache.set(tenantId, snap.data() as OnCallState);
    }
  });
}

export function subscribeOnCallState(
  tenantId: string,
  onUpdate: (state: OnCallState) => void
): () => void {
  if (!auth?.currentUser || !db || !tenantId) {
    onUpdate(loadOnCallState(tenantId));
    return () => {};
  }

  return onSnapshot(
    doc(db, 'on_call_schedules', tenantId),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as OnCallState;
        if (data?.schedule?.rotationEngineerIds?.length > 0) {
          onCallMemoryCache.set(tenantId, data);
          onUpdate(data);
        }
      }
    },
    (err) => handleFirestoreError(err, OperationType.GET, `on_call_schedules/${tenantId}`)
  );
}

export async function loadOnCallStateFromCloud(tenantId: string): Promise<OnCallState> {
  const local = loadOnCallState(tenantId);
  if (!auth?.currentUser || !db) return local;
  try {
    await ensureOnCallSeeded(tenantId);
    const snap = await getDoc(doc(db, 'on_call_schedules', tenantId));
    if (snap.exists()) {
      const data = snap.data() as OnCallState;
      if (data?.schedule?.rotationEngineerIds?.length > 0) {
        onCallMemoryCache.set(tenantId, data);
        return data;
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `on_call_schedules/${tenantId}`);
  }
  return local;
}

function saveOnCallStateLocalOnly(state: OnCallState): void {
  onCallMemoryCache.set(state.tenantId, state);
  if (typeof window === 'undefined') return;
  try {
    if (!auth?.currentUser) {
      window.localStorage.setItem(storageKey(state.tenantId), JSON.stringify(state));
    }
    window.dispatchEvent(new CustomEvent(ONCALL_UPDATED_EVENT, { detail: { tenantId: state.tenantId, state } }));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveOnCallState(state: OnCallState): void {
  const next: OnCallState = {
    ...state,
    id: state.tenantId,
    isSeeded: false,
    schedule: {
      ...state.schedule,
      updatedAt: new Date().toISOString(),
    },
  };
  saveOnCallStateLocalOnly(next);
  if (auth?.currentUser && db) {
    setDoc(doc(db, 'on_call_schedules', next.tenantId), cleanFirestoreData(next), { merge: true }).catch((err) =>
      handleFirestoreError(err, OperationType.WRITE, `on_call_schedules/${next.tenantId}`)
    );
  }
}

export interface OnCallResolution {
  primary: AssignedEngineer;
  secondary: AssignedEngineer;
  manager: AssignedEngineer;
  isOverrideActive: boolean;
  activeOverride?: OnCallOverride;
  rotationSlotIndex: number;
  periodLabel: string;
}

export function resolveOnCallAt(schedule: OnCallSchedule, atTimestamp: number = Date.now()): OnCallResolution {
  const ids = schedule.rotationEngineerIds.length > 0 ? schedule.rotationEngineerIds : ['eng-1'];
  const anchorMs = new Date(schedule.anchorDate).getTime() || Date.now();
  const periodMs = schedule.cadence === 'daily' ? 86_400_000 : 7 * 86_400_000;
  const elapsed = Math.max(0, atTimestamp - anchorMs);
  const slotIndex = Math.floor(elapsed / periodMs) % ids.length;
  const nextIndex = (slotIndex + 1) % ids.length;

  const basePrimary = getEngineerById(ids[slotIndex]);
  const secondary = getEngineerById(ids[nextIndex]);
  const manager = ENGINEERS_POOL.marcus;

  const activeOverride = (schedule.overrides || []).find((ov) => {
    const s = new Date(ov.startDate).getTime();
    const e = new Date(ov.endDate).getTime();
    return Number.isFinite(s) && Number.isFinite(e) && atTimestamp >= s && atTimestamp <= e;
  });

  const periodStart = new Date(anchorMs + Math.floor(elapsed / periodMs) * periodMs);
  const periodEnd = new Date(periodStart.getTime() + periodMs - 1000);
  const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  return {
    primary: activeOverride ? getEngineerById(activeOverride.engineerId) : basePrimary,
    secondary: activeOverride && activeOverride.engineerId === secondary.id ? basePrimary : secondary,
    manager,
    isOverrideActive: Boolean(activeOverride),
    activeOverride,
    rotationSlotIndex: slotIndex,
    periodLabel: `${fmt(periodStart)} – ${fmt(periodEnd)} (${schedule.cadence})`,
  };
}

export function getPolicyForSeverity(policies: EscalationPolicy[], severity: IncidentSeverity): EscalationPolicy | undefined {
  return policies.find((p) => p.attachedSeverities.includes(severity));
}

export function getAssignedEngineerForNewIncident(tenantId: string, severity: IncidentSeverity): AssignedEngineer {
  const state = loadOnCallState(tenantId);
  const resolved = resolveOnCallAt(state.schedule, Date.now());
  return severity === 'info' ? resolved.secondary : resolved.primary;
}

export function formatEscalationSummary(policy: EscalationPolicy | undefined, resolution: OnCallResolution): string {
  if (!policy || policy.steps.length === 0) return `Primary: ${resolution.primary.name}`;
  return policy.steps
    .sort((a, b) => a.order - b.order)
    .map((s) => {
      const who =
        s.targetType === 'primary'
          ? resolution.primary.name
          : s.targetType === 'secondary'
          ? resolution.secondary.name
          : s.targetType === 'manager'
          ? resolution.manager.name
          : s.targetLabel;
      const wait = s.waitMinutesBeforeNext > 0 ? ` → wait ${s.waitMinutesBeforeNext}m` : '';
      return `${who}${wait}`;
    })
    .join(' → ');
}
