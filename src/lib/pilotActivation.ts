import {
  auth,
  db,
  doc,
  setDoc,
  onSnapshot,
  cleanFirestoreData,
} from './firebase';
import { handleFirestoreError, OperationType } from './overviewData';
import { ensureTenantDomainSeeded } from './firestoreSeed';

export type PilotMilestoneKey =
  | 'webhookIngested'
  | 'sopUploaded'
  | 'shadowVerified'
  | 'outboundConnected';

export interface PilotActivationState {
  id?: string;
  tenantId?: string;
  webhookIngested: boolean;
  sopUploaded: boolean;
  shadowVerified: boolean;
  outboundConnected: boolean;
  collapsed: boolean;
  updatedAt: string;
}

const STORAGE_PREFIX = 'healix_pilot_activation_v1_';
const PILOT_EVENT_NAME = 'healix:pilot-activation-updated';

const pilotMemoryCache = new Map<string, PilotActivationState>();

const DEFAULT_STATE: PilotActivationState = {
  webhookIngested: false,
  sopUploaded: false,
  shadowVerified: false,
  outboundConnected: false,
  collapsed: false,
  updatedAt: new Date(0).toISOString(),
};

function normalizeState(tenantId: string, parsed: Partial<PilotActivationState> | undefined): PilotActivationState {
  return {
    id: tenantId,
    tenantId,
    webhookIngested: Boolean(parsed?.webhookIngested),
    sopUploaded: Boolean(parsed?.sopUploaded),
    shadowVerified: Boolean(parsed?.shadowVerified),
    outboundConnected: Boolean(parsed?.outboundConnected),
    collapsed: Boolean(parsed?.collapsed),
    updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
  };
}

export function getPilotActivationState(tenantId: string): PilotActivationState {
  const mem = pilotMemoryCache.get(tenantId);
  if (mem) return { ...mem };
  if (auth?.currentUser || typeof window === 'undefined') return { ...DEFAULT_STATE, id: tenantId, tenantId };
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${tenantId}`);
    if (!raw) return { ...DEFAULT_STATE, id: tenantId, tenantId };
    return normalizeState(tenantId, JSON.parse(raw));
  } catch {
    return { ...DEFAULT_STATE, id: tenantId, tenantId };
  }
}

export async function ensurePilotActivationSeeded(tenantId: string): Promise<boolean> {
  if (!auth?.currentUser || !db || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'pilot_activation', async () => {
    const initial = normalizeState(tenantId, DEFAULT_STATE);
    await setDoc(doc(db, 'pilot_activation', tenantId), cleanFirestoreData(initial), { merge: true });
    pilotMemoryCache.set(tenantId, initial);
  });
}

export function savePilotActivationState(
  tenantId: string,
  updater: (prev: PilotActivationState) => PilotActivationState
): PilotActivationState {
  const prev = getPilotActivationState(tenantId);
  const next = normalizeState(tenantId, {
    ...updater(prev),
    updatedAt: new Date().toISOString(),
  });
  pilotMemoryCache.set(tenantId, next);

  if (typeof window !== 'undefined') {
    if (!auth?.currentUser) {
      try {
        window.localStorage.setItem(`${STORAGE_PREFIX}${tenantId}`, JSON.stringify(next));
      } catch {
        // ignore storage quota / private mode errors
      }
    }
    window.dispatchEvent(new CustomEvent(PILOT_EVENT_NAME, { detail: { tenantId, state: next } }));
  }

  if (auth?.currentUser && db && tenantId) {
    setDoc(doc(db, 'pilot_activation', tenantId), cleanFirestoreData(next), { merge: true }).catch((err) =>
      handleFirestoreError(err, OperationType.WRITE, `pilot_activation/${tenantId}`)
    );
  }

  return next;
}

export function markPilotMilestone(tenantId: string, milestone: PilotMilestoneKey): PilotActivationState {
  return savePilotActivationState(tenantId, (prev) => ({
    ...prev,
    [milestone]: true,
  }));
}

export function subscribePilotActivation(
  tenantId: string,
  callback: (state: PilotActivationState) => void
): () => void {
  callback(getPilotActivationState(tenantId));

  let unsubSnapshot = () => {};
  if (auth?.currentUser && db && tenantId) {
    unsubSnapshot = onSnapshot(
      doc(db, 'pilot_activation', tenantId),
      (snap) => {
        if (snap.exists()) {
          const normalized = normalizeState(tenantId, snap.data() as Partial<PilotActivationState>);
          pilotMemoryCache.set(tenantId, normalized);
          callback(normalized);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `pilot_activation/${tenantId}`)
    );
  }

  if (typeof window === 'undefined') return unsubSnapshot;
  const handler = (e: Event) => {
    const custom = e as CustomEvent<{ tenantId?: string; state?: PilotActivationState }>;
    if (!custom.detail?.tenantId || custom.detail.tenantId === tenantId) {
      callback(getPilotActivationState(tenantId));
    }
  };
  window.addEventListener(PILOT_EVENT_NAME, handler);
  return () => {
    unsubSnapshot();
    window.removeEventListener(PILOT_EVENT_NAME, handler);
  };
}
