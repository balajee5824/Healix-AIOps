import {
  auth,
  db,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
  cleanFirestoreData,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  ensureTenantDomainSeeded,
  scopedDocId,
  seedTenantCollectionIfEmpty,
} from './firestoreSeed';

export type SOPDriftStatus = 'drift_detected' | 'synced' | 'dismissed';

export interface SOPDriftFinding {
  id: string;
  tenantId?: string;
  sopId: string;
  sopTitle: string;
  currentVersion: string;
  proposedVersion: string;
  sourceIncidentId: string;
  driftCategory: 'topology_change' | 'winning_fix_divergence' | 'deprecated_parameter';
  summary: string;
  oldStepText: string;
  proposedStepText: string;
  proposedCommandSnippet: string;
  status: SOPDriftStatus;
  detectedAt: string;
}

const STORAGE_KEY_PREFIX = 'healix_sop_drift_v1_';
const driftMemoryCache = new Map<string, SOPDriftFinding[]>();

export const INITIAL_SOP_DRIFT_FINDINGS: SOPDriftFinding[] = [
  {
    id: 'drift-sop-aurora',
    sopId: 'sop-aurora-pool-001',
    sopTitle: 'RDS Aurora Connection Pool Exhaustion Recovery',
    currentVersion: 'v1.4.0',
    proposedVersion: 'v1.5.0',
    sourceIncidentId: 'INC-042',
    driftCategory: 'winning_fix_divergence',
    summary:
      'During INC-042, engineers bypassed direct RDS reboot and terminated idle-in-transaction PIDs before reloading PgBouncer, cutting recovery time by 19 minutes.',
    oldStepText:
      'Step 2: Trigger RDS Aurora writer failover to secondary replica immediately on >90% connection usage.',
    proposedStepText:
      'Step 2: Drain idle-in-transaction sessions >5m via pg_terminate_backend and soft-reload PgBouncer Deployment before failing over writer.',
    proposedCommandSnippet:
      'psql -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE state = \'idle in transaction\' AND state_change < now() - interval \'5 minutes\';" && kubectl rollout restart deploy/pgbouncer -n checkout-prod',
    status: 'drift_detected',
    detectedAt: '2026-12-28T09:30:00Z',
  },
  {
    id: 'drift-sop-ingress',
    sopId: 'sop-eks-ingress-002',
    sopTitle: 'EKS Edge Ingress 5xx Spike & Pod OOM Recovery',
    currentVersion: 'v2.1.0',
    proposedVersion: 'v2.2.0',
    sourceIncidentId: 'INC-039',
    driftCategory: 'topology_change',
    summary:
      'Cluster telemetry shows namespace migrated from `ingress-legacy` to `edge-gateway-prod` and HPA target updated to Karpenter NodePool `inference-c6i`.',
    oldStepText:
      'Step 1: Inspect pods in namespace `ingress-legacy` and scale `nginx-ingress-controller` manually.',
    proposedStepText:
      'Step 1: Inspect pods in namespace `edge-gateway-prod` and bump Karpenter NodePool `inference-c6i` floor capacity.',
    proposedCommandSnippet:
      'kubectl get pods -n edge-gateway-prod -l app=inference-gw --sort-by=.status.containerStatuses[0].restartCount',
    status: 'drift_detected',
    detectedAt: '2026-12-28T08:05:00Z',
  },
  {
    id: 'drift-sop-redis',
    sopId: 'sop-redis-cache-003',
    sopTitle: 'ElastiCache Session Eviction & Hot-Key Mitigation',
    currentVersion: 'v1.1.0',
    proposedVersion: 'v1.2.0',
    sourceIncidentId: 'INC-034',
    driftCategory: 'deprecated_parameter',
    summary:
      'Replaced legacy `redis-v1-primary` endpoint hostname with Parameter Store dynamic cluster discovery URI.',
    oldStepText: 'Step 1: Connect directly to static host `redis-v1-primary.internal:6379`.',
    proposedStepText:
      'Step 1: Resolve active primary endpoint from SSM Parameter `/prod/cache/sessions/primary_uri`.',
    proposedCommandSnippet:
      'aws ssm get-parameter --name /prod/cache/sessions/primary_uri --with-decryption --query Parameter.Value --output text',
    status: 'synced',
    detectedAt: '2026-12-27T19:45:00Z',
  },
];

export async function ensureSopDriftSeeded(tenantId: string): Promise<boolean> {
  if (!auth.currentUser || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'sop_drift', async () => {
    await seedTenantCollectionIfEmpty(
      'sop_drift_findings',
      tenantId,
      INITIAL_SOP_DRIFT_FINDINGS.map((item) => ({
        ...item,
        tenantId,
        title: item.sopTitle.slice(0, 512),
      })),
      (item) => item.id
    );
  });
}

export function subscribeSopDriftFindings(
  tenantId: string,
  onUpdate: (findings: SOPDriftFinding[]) => void
): () => void {
  if (!auth.currentUser) {
    return () => {};
  }
  void ensureSopDriftSeeded(tenantId);
  const q = query(
    collection(db, 'sop_drift_findings'),
    where('tenantId', '==', tenantId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as SOPDriftFinding)
        .sort((a, b) => (b.detectedAt || '').localeCompare(a.detectedAt || ''));
      driftMemoryCache.set(tenantId, list);
      onUpdate(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'sop_drift_findings');
    }
  );
}

export async function saveSopDriftFindingToDb(
  tenantId: string,
  finding: SOPDriftFinding
): Promise<void> {
  const cached = driftMemoryCache.get(tenantId) || INITIAL_SOP_DRIFT_FINDINGS;
  const idx = cached.findIndex((f) => f.id === finding.id);
  const next =
    idx >= 0 ? cached.map((f) => (f.id === finding.id ? finding : f)) : [finding, ...cached];
  driftMemoryCache.set(tenantId, next);

  if (!auth.currentUser) return;
  const docId = scopedDocId(tenantId, finding.id);
  try {
    await setDoc(
      doc(db, 'sop_drift_findings', docId),
      cleanFirestoreData({
        ...finding,
        id: finding.id,
        tenantId,
        title: finding.sopTitle.slice(0, 512),
      }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `sop_drift_findings/${docId}`);
  }
}

export function loadSOPDriftFindings(tenantKey: string): SOPDriftFinding[] {
  const cached = driftMemoryCache.get(tenantKey);
  if (auth.currentUser) {
    return cached || [];
  }
  if (cached) return cached;
  const key = `${STORAGE_KEY_PREFIX}${tenantKey.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return INITIAL_SOP_DRIFT_FINDINGS;
}

export function saveSOPDriftFindings(tenantKey: string, findings: SOPDriftFinding[]): void {
  driftMemoryCache.set(tenantKey, findings);
  if (auth.currentUser) return;
  const key = `${STORAGE_KEY_PREFIX}${tenantKey.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
  try {
    localStorage.setItem(key, JSON.stringify(findings));
  } catch {
    // ignore
  }
}

