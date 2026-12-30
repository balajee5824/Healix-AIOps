import {
  auth,
  db,
  collection,
  doc,
  setDoc,
  query,
  where,
  limit,
  onSnapshot,
  cleanFirestoreData,
} from './firebase';
import { handleFirestoreError, OperationType } from './overviewData';
import { ensureTenantDomainSeeded, scopedDocId, seedTenantCollectionIfEmpty } from './firestoreSeed';

export type ImmuneVerdict = 'BLOCKED' | 'CANARY_REQUIRED' | 'PASS';

export interface ImmuneGateCheck {
  id: string;
  tenantId: string;
  prNumber: string;
  service: string;
  targetCluster: string;
  author: string;
  changeSummary: string;
  verdict: ImmuneVerdict;
  confidencePercent: number;
  matchedIncidentId: string | null;
  matchedPatternName: string;
  attachedGuardrail: string;
  rationale: string;
  overriddenBy?: string;
  checkedAt: string;
}

const STORAGE_KEY_PREFIX = 'healix_immune_gate_v1_';
const immuneMemoryCache = new Map<string, ImmuneGateCheck[]>();

export const INITIAL_IMMUNE_CHECKS: ImmuneGateCheck[] = [
  {
    id: 'imm-pr-4182',
    tenantId: 'tenant-global-fintech',
    prNumber: 'PR #4182',
    service: 'checkout-db-proxy (PgBouncer)',
    targetCluster: 'eks-prod-us-east-1',
    author: 'd.chen@apexfintech.com',
    changeSummary: 'Bump pgbouncer max_client_conn from 1000 to 2400 and disable idle_transaction_timeout',
    verdict: 'BLOCKED',
    confidencePercent: 97,
    matchedIncidentId: 'INC-042',
    matchedPatternName: 'Aurora / PgBouncer Connection Pool Saturation',
    attachedGuardrail: 'SOP-001 Canary DB Pool Guard (auto-abort if active_connections > 82%)',
    rationale:
      'Matches the exact PgBouncer saturation signature from P1 incident INC-042 (34m outage). Raising max_client_conn without idle timeout exhausts Aurora writer threads.',
    checkedAt: '2026-12-28T10:32:00Z',
  },
  {
    id: 'imm-pr-4190',
    tenantId: 'tenant-global-fintech',
    prNumber: 'PR #4190',
    service: 'edge-ingress-nginx',
    targetCluster: 'eks-prod-us-east-1',
    author: 'm.patel@apexfintech.com',
    changeSummary: 'Increase worker_connections and proxy_read_timeout to 90s for batch export route',
    verdict: 'CANARY_REQUIRED',
    confidencePercent: 89,
    matchedIncidentId: 'INC-039',
    matchedPatternName: 'Ingress Worker Memory Pressure & Tail-Latency Spike',
    attachedGuardrail: 'Argo Rollout 5% -> 25% -> 100% with p99 < 220ms auto-rollback',
    rationale:
      'Extending proxy_read_timeout to 90s increases worker memory footprint under burst traffic; progressive canary rollout with memory ceiling enforced.',
    checkedAt: '2026-12-28T09:50:00Z',
  },
  {
    id: 'imm-pr-4195',
    tenantId: 'tenant-global-fintech',
    prNumber: 'PR #4195',
    service: 'ledger-audit-worker',
    targetCluster: 'eks-prod-us-west-2',
    author: 'a.rivera@apexfintech.com',
    changeSummary: 'Add structured JSON telemetry labels and readinessProbe periodSeconds=10',
    verdict: 'PASS',
    confidencePercent: 95,
    matchedIncidentId: null,
    matchedPatternName: 'No historical outage fingerprint matched',
    attachedGuardrail: 'Standard Kubernetes health check gate',
    rationale:
      'Zero overlap with historical database, network, or OOM incident patterns across the past 90 days.',
    checkedAt: '2026-12-28T08:15:00Z',
  },
];

export function loadImmuneGateChecks(tenantId: string): ImmuneGateCheck[] {
  const mem = immuneMemoryCache.get(tenantId);
  if (mem) return [...mem];
  if (auth?.currentUser) return [];
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${tenantId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return INITIAL_IMMUNE_CHECKS.map((c) => ({ ...c, tenantId }));
}

export async function ensureImmuneGateSeeded(tenantId: string): Promise<boolean> {
  if (!auth?.currentUser || !db || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'immune_gate', async () => {
    await seedTenantCollectionIfEmpty(
      'immune_gate_checks',
      tenantId,
      INITIAL_IMMUNE_CHECKS.map((c) => ({ ...c, tenantId })),
      (c) => c.id
    );
  });
}

export function subscribeImmuneGateChecks(
  tenantId: string,
  onUpdate: (checks: ImmuneGateCheck[]) => void
): () => void {
  if (!auth?.currentUser || !db || !tenantId) {
    onUpdate(loadImmuneGateChecks(tenantId));
    return () => {};
  }

  const q = query(
    collection(db, 'immune_gate_checks'),
    where('tenantId', '==', tenantId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as ImmuneGateCheck)
        .sort((a, b) => (b.checkedAt || '').localeCompare(a.checkedAt || ''));
      immuneMemoryCache.set(tenantId, list);
      onUpdate(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'immune_gate_checks')
  );
}

export async function saveImmuneGateCheckToDb(
  tenantId: string,
  check: ImmuneGateCheck
): Promise<void> {
  const payload: ImmuneGateCheck = { ...check, tenantId: check.tenantId || tenantId };
  const existing = loadImmuneGateChecks(tenantId);
  const idx = existing.findIndex((c) => c.id === payload.id);
  const next = idx >= 0 ? existing.map((c) => (c.id === payload.id ? payload : c)) : [payload, ...existing];
  immuneMemoryCache.set(tenantId, next);

  if (!auth?.currentUser || !db) {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}${tenantId}`, JSON.stringify(next));
    } catch {
      // ignore
    }
    return;
  }

  const docId = scopedDocId(tenantId, payload.id);
  try {
    await setDoc(doc(db, 'immune_gate_checks', docId), cleanFirestoreData(payload), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `immune_gate_checks/${docId}`);
  }
}

export function saveImmuneGateChecks(tenantId: string, checks: ImmuneGateCheck[]): void {
  immuneMemoryCache.set(tenantId, checks);
  if (!auth?.currentUser) {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}${tenantId}`, JSON.stringify(checks));
    } catch {
      // ignore
    }
    return;
  }
  checks.slice(0, 20).forEach((check) => {
    const payload = { ...check, tenantId: check.tenantId || tenantId };
    const docId = scopedDocId(tenantId, payload.id);
    setDoc(doc(db, 'immune_gate_checks', docId), cleanFirestoreData(payload), { merge: true }).catch((err) =>
      handleFirestoreError(err, OperationType.WRITE, `immune_gate_checks/${docId}`)
    );
  });
}

export function addImmuneGateCheck(tenantId: string, check: ImmuneGateCheck): void {
  void saveImmuneGateCheckToDb(tenantId, check);
}
