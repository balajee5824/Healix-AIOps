import {
  auth,
  db,
  doc,
  setDoc,
  onSnapshot,
  cleanFirestoreData,
  handleFirestoreError,
  OperationType,
} from './firebase';

export type EmergencyLeaseStatus = 'active_burst' | 'cooldown_ready' | 'reclaimed' | 'extended';

export interface EmergencyCapacityLease {
  id: string;
  tenantId: string;
  incidentId: string;
  resourceName: string;
  cloudService: string;
  scaleActionSummary: string;
  baselineSpec: string;
  burstSpec: string;
  hourlyBurstCostUSD: number;
  revenueAtRiskPerMinUSD: number;
  cooldownMinutesRemaining: number;
  status: EmergencyLeaseStatus;
  reclaimedMonthlySavingsUSD: number;
  createdAt: string;
}

export interface AutoReclaimPolicy {
  revenueAtRiskMinThresholdUSD: number;
  maxEmergencyHourlyBurnUSD: number;
  postRecoveryCooldownMinutes: number;
  autoReclaimEnabled: boolean;
}

const LEASES_KEY = 'healix_finops_leases_v1_';
const POLICY_KEY = 'healix_finops_reclaim_policy_v1_';
const RECLAIM_UPDATED_EVENT = 'healix:finops-reclaim-updated';

const memoryLeases = new Map<string, EmergencyCapacityLease[]>();
const memoryPolicies = new Map<string, AutoReclaimPolicy>();

export const DEFAULT_RECLAIM_POLICY: AutoReclaimPolicy = {
  revenueAtRiskMinThresholdUSD: 1500,
  maxEmergencyHourlyBurnUSD: 65,
  postRecoveryCooldownMinutes: 120,
  autoReclaimEnabled: true,
};

export const INITIAL_EMERGENCY_LEASES: EmergencyCapacityLease[] = [
  {
    id: 'lease-aurora-042',
    tenantId: 'tenant-global-fintech',
    incidentId: 'INC-042',
    resourceName: 'rds-aurora-checkout-read-03',
    cloudService: 'AWS RDS Aurora',
    scaleActionSummary: 'Added temporary db.r6g.2xlarge read replica during pool saturation',
    baselineSpec: '2x db.r6g.xlarge',
    burstSpec: '2x db.r6g.xlarge + 1x db.r6g.2xlarge',
    hourlyBurstCostUSD: 14.4,
    revenueAtRiskPerMinUSD: 4200,
    cooldownMinutesRemaining: 0,
    status: 'cooldown_ready',
    reclaimedMonthlySavingsUSD: 10368,
    createdAt: '2026-12-28T07:10:00Z',
  },
  {
    id: 'lease-eks-039',
    tenantId: 'tenant-global-fintech',
    incidentId: 'INC-039',
    resourceName: 'eks-inference-gw-burst-pool',
    cloudService: 'AWS EKS / Karpenter',
    scaleActionSummary: 'Burst-scaled inference-gw ReplicaSet from 4 to 12 pods on c6i.4xlarge',
    baselineSpec: '4 pods (2 nodes)',
    burstSpec: '12 pods (6 nodes)',
    hourlyBurstCostUSD: 18.9,
    revenueAtRiskPerMinUSD: 2850,
    cooldownMinutesRemaining: 35,
    status: 'active_burst',
    reclaimedMonthlySavingsUSD: 13608,
    createdAt: '2026-12-28T09:55:00Z',
  },
  {
    id: 'lease-gpu-031',
    tenantId: 'tenant-global-fintech',
    incidentId: 'INC-031',
    resourceName: 'gpu-rag-worker-asg-overflow',
    cloudService: 'AWS EC2 (g5.2xlarge)',
    scaleActionSummary: 'Overflowed embedding queue onto 2x on-demand g5.2xlarge nodes',
    baselineSpec: '2x g5.xlarge spot',
    burstSpec: '2x g5.xlarge + 2x g5.2xlarge',
    hourlyBurstCostUSD: 24.2,
    revenueAtRiskPerMinUSD: 1900,
    cooldownMinutesRemaining: 0,
    status: 'reclaimed',
    reclaimedMonthlySavingsUSD: 17424,
    createdAt: '2026-12-27T18:20:00Z',
  },
];

export function loadEmergencyLeases(tenantId: string): EmergencyCapacityLease[] {
  const mem = memoryLeases.get(tenantId);
  if (mem && mem.length > 0) return mem;
  if (!auth.currentUser) {
    try {
      const raw = localStorage.getItem(`${LEASES_KEY}${tenantId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
  }
  return INITIAL_EMERGENCY_LEASES.map((l) => ({ ...l, tenantId }));
}

export function saveEmergencyLeases(tenantId: string, leases: EmergencyCapacityLease[]): void {
  const scoped = leases.map((l) => ({ ...l, tenantId }));
  memoryLeases.set(tenantId, scoped);
  try {
    localStorage.setItem(`${LEASES_KEY}${tenantId}`, JSON.stringify(scoped));
  } catch {
    // ignore
  }
  if (db && auth.currentUser) {
    setDoc(
      doc(db, 'finops_summaries', tenantId),
      cleanFirestoreData({ id: tenantId, tenantId, emergencyLeases: scoped, updatedAt: new Date().toISOString() }),
      { merge: true }
    ).catch((err) => handleFirestoreError(err, OperationType.WRITE, `finops_summaries/${tenantId}`));
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(RECLAIM_UPDATED_EVENT, { detail: { tenantId } }));
  }
}

export function loadReclaimPolicy(tenantId: string): AutoReclaimPolicy {
  const mem = memoryPolicies.get(tenantId);
  if (mem) return mem;
  if (!auth.currentUser) {
    try {
      const raw = localStorage.getItem(`${POLICY_KEY}${tenantId}`);
      if (raw) {
        return { ...DEFAULT_RECLAIM_POLICY, ...JSON.parse(raw) };
      }
    } catch {
      // ignore
    }
  }
  return { ...DEFAULT_RECLAIM_POLICY };
}

export function saveReclaimPolicy(tenantId: string, policy: AutoReclaimPolicy): void {
  memoryPolicies.set(tenantId, policy);
  try {
    localStorage.setItem(`${POLICY_KEY}${tenantId}`, JSON.stringify(policy));
  } catch {
    // ignore
  }
  if (db && auth.currentUser) {
    setDoc(
      doc(db, 'finops_summaries', tenantId),
      cleanFirestoreData({ id: tenantId, tenantId, reclaimPolicy: policy, updatedAt: new Date().toISOString() }),
      { merge: true }
    ).catch((err) => handleFirestoreError(err, OperationType.WRITE, `finops_summaries/${tenantId}`));
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(RECLAIM_UPDATED_EVENT, { detail: { tenantId } }));
  }
}

export function subscribeFinOpsReclaim(
  tenantId: string,
  callback: (data: { leases: EmergencyCapacityLease[]; policy: AutoReclaimPolicy }) => void
): () => void {
  if (!db || !auth.currentUser) {
    callback({ leases: loadEmergencyLeases(tenantId), policy: loadReclaimPolicy(tenantId) });
    return () => {};
  }

  const ref = doc(db, 'finops_summaries', tenantId);
  const unsub = onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() as Record<string, any>;
      const leases = Array.isArray(d.emergencyLeases)
        ? (d.emergencyLeases as EmergencyCapacityLease[])
        : loadEmergencyLeases(tenantId);
      const policy =
        d.reclaimPolicy && typeof d.reclaimPolicy === 'object'
          ? { ...DEFAULT_RECLAIM_POLICY, ...(d.reclaimPolicy as AutoReclaimPolicy) }
          : loadReclaimPolicy(tenantId);
      memoryLeases.set(tenantId, leases);
      memoryPolicies.set(tenantId, policy);
      callback({ leases, policy });
    },
    (err) => handleFirestoreError(err, OperationType.GET, `finops_summaries/${tenantId}`)
  );

  return unsub;
}
