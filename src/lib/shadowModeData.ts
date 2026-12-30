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

export type ShadowAutomationStage = 'shadow' | 'canary_approval' | 'auto_heal';

export interface ShadowModeEvaluation {
  id: string;
  tenantId: string;
  incidentId: string;
  incidentTitle: string;
  targetResource: string;
  layer: string;
  matchedRunbookId: string;
  matchedRunbookName: string;
  automationStage: ShadowAutomationStage;
  confidencePercent: number;
  humanMttrMinutes: number;
  shadowPredictedMttrMinutes: number;
  slaExposureSavedUSD: number;
  parityVerdict: 'exact_match' | 'faster_safe_alt' | 'divergent_flagged';
  simulatedCommands: string[];
  humanActionTaken: string;
  blastRadiusSummary: string;
  evaluatedAt: string;
}

const STORAGE_KEY_PREFIX = 'healix_shadow_mode_v1_';

export const INITIAL_SHADOW_EVALUATIONS: ShadowModeEvaluation[] = [
  {
    id: 'shd-inc-042',
    tenantId: 'tenant-global-fintech',
    incidentId: 'INC-042',
    incidentTitle: 'RDS Aurora Connection Pool Saturation on Checkout Primary',
    targetResource: 'rds-aurora-postgres-primary.us-east-1',
    layer: 'Application/Middleware',
    matchedRunbookId: 'rb-aurora-pool-drain',
    matchedRunbookName: 'Aurora Idle-In-Transaction Drain & PgBouncer Reset',
    automationStage: 'canary_approval',
    confidencePercent: 98,
    humanMttrMinutes: 34,
    shadowPredictedMttrMinutes: 3,
    slaExposureSavedUSD: 28400,
    parityVerdict: 'exact_match',
    simulatedCommands: [
      'psql -c "SELECT pid, state, query_start FROM pg_stat_activity WHERE state = \'idle in transaction\';"',
      'psql -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE state = \'idle in transaction\' AND state_change < now() - interval \'5 minutes\';"',
      'kubectl rollout restart deployment/pgbouncer-pool -n checkout-prod',
    ],
    humanActionTaken: 'Manual pg_terminate_backend of 142 leaked sessions + PgBouncer reload after 34m triage.',
    blastRadiusSummary: 'Zero active transactions dropped; read-replica lag remained < 45ms during simulated drain.',
    evaluatedAt: '2026-12-28T09:15:00Z',
  },
  {
    id: 'shd-inc-039',
    tenantId: 'tenant-global-fintech',
    incidentId: 'INC-039',
    incidentTitle: 'EKS Worker Pod OOMKilled Cascade on Inference Gateway',
    targetResource: 'eks-prod-us-east-1 / inference-gw',
    layer: 'Operating System',
    matchedRunbookId: 'rb-eks-oom-rebalance',
    matchedRunbookName: 'EKS Pod Heap Guard & HPA Emergency Scale-Out',
    automationStage: 'auto_heal',
    confidencePercent: 96,
    humanMttrMinutes: 21,
    shadowPredictedMttrMinutes: 2,
    slaExposureSavedUSD: 14200,
    parityVerdict: 'faster_safe_alt',
    simulatedCommands: [
      'kubectl top pods -n inference --sort-by=memory',
      'kubectl patch hpa inference-gw-hpa -n inference -p \'{"spec":{"minReplicas":8}}\'',
      'kubectl rollout status deployment/inference-gw -n inference --timeout=60s',
    ],
    humanActionTaken: 'On-call SRE manually scaled ReplicaSet to 8 pods after 21m page escalation.',
    blastRadiusSummary: 'Pod disruption budget preserved; canary verified HTTP 5xx dropped from 4.8% to 0.02%.',
    evaluatedAt: '2026-12-28T07:40:00Z',
  },
  {
    id: 'shd-inc-034',
    tenantId: 'tenant-global-fintech',
    incidentId: 'INC-034',
    incidentTitle: 'BGP Route Flap & Edge Ingress Latency Spike (Equinix SV5)',
    targetResource: 'edge-border-router-eqx-sv5',
    layer: 'Network',
    matchedRunbookId: 'rb-bgp-peer-drain',
    matchedRunbookName: 'BGP Peer Graceful Drain & Anycast Failover',
    automationStage: 'shadow',
    confidencePercent: 91,
    humanMttrMinutes: 27,
    shadowPredictedMttrMinutes: 4,
    slaExposureSavedUSD: 19600,
    parityVerdict: 'exact_match',
    simulatedCommands: [
      'show bgp ipv4 unicast summary | include 198.51.100.14',
      'set protocols bgp group transit-sv5 neighbor 198.51.100.14 shutdown',
      'curl -sSf https://edge-us-west-2.apexfin.internal/healthz',
    ],
    humanActionTaken: 'NetOps drained peering session sv5-transit-02 and shifted Anycast weight.',
    blastRadiusSummary: '68% ingress traffic shifted cleanly to us-west-2 edge POP with < 12ms added RTT.',
    evaluatedAt: '2026-12-27T22:10:00Z',
  },
  {
    id: 'shd-inc-031',
    tenantId: 'tenant-global-fintech',
    incidentId: 'INC-031',
    incidentTitle: 'LLM Token Quota Surge & Embedding Latency Degradation',
    targetResource: 'bedrock-gateway-prod',
    layer: 'AI/LLM Workloads',
    matchedRunbookId: 'rb-slm-circuit-shift',
    matchedRunbookName: 'SLM-First Fallback Routing & Semantic Cache Boost',
    automationStage: 'shadow',
    confidencePercent: 87,
    humanMttrMinutes: 18,
    shadowPredictedMttrMinutes: 2,
    slaExposureSavedUSD: 6400,
    parityVerdict: 'divergent_flagged',
    simulatedCommands: [
      'healix-router policy set --tier=slm-fallback --max-latency-ms=950',
      'redis-cli -h cache-semantic.internal CONFIG SET maxmemory-policy allkeys-lru',
    ],
    humanActionTaken: 'Engineer increased token rate limit quota instead of activating SLM fallback.',
    blastRadiusSummary: 'Shadow fallback preserved 99.1% accuracy while trimming inference spend by $410/hr.',
    evaluatedAt: '2026-12-27T16:05:00Z',
  },
];

const shadowMemoryCache = new Map<string, ShadowModeEvaluation[]>();

export function loadShadowEvaluations(tenantId: string): ShadowModeEvaluation[] {
  const mem = shadowMemoryCache.get(tenantId);
  if (mem) return [...mem];
  if (auth?.currentUser) return [];
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${tenantId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore storage read error
  }
  return INITIAL_SHADOW_EVALUATIONS.map((item) => ({ ...item, tenantId }));
}

export function saveShadowEvaluations(tenantId: string, items: ShadowModeEvaluation[]): void {
  shadowMemoryCache.set(tenantId, items);
  if (auth?.currentUser) return;
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${tenantId}`, JSON.stringify(items));
  } catch {
    // ignore storage write error
  }
}

export async function ensureShadowEvaluationsSeeded(tenantId: string): Promise<boolean> {
  if (!auth?.currentUser || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'shadow_mode', async () => {
    const seeds = INITIAL_SHADOW_EVALUATIONS.map((item) => ({ ...item, tenantId }));
    await seedTenantCollectionIfEmpty('shadow_evaluations', tenantId, seeds, (item) => item.id);
  });
}

export function subscribeShadowEvaluations(
  tenantId: string,
  onUpdate: (items: ShadowModeEvaluation[]) => void
): () => void {
  if (!auth?.currentUser || !db || !tenantId) {
    onUpdate(loadShadowEvaluations(tenantId));
    return () => {};
  }
  const q = query(
    collection(db, 'shadow_evaluations'),
    where('tenantId', '==', tenantId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as ShadowModeEvaluation)
        .sort((a, b) => (b.evaluatedAt || '').localeCompare(a.evaluatedAt || ''));
      shadowMemoryCache.set(tenantId, list);
      onUpdate(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'shadow_evaluations')
  );
}

export async function saveShadowEvaluationToDb(
  tenantId: string,
  item: ShadowModeEvaluation
): Promise<void> {
  if (!auth?.currentUser || !db || !tenantId) return;
  const docId = scopedDocId(tenantId, item.id);
  try {
    await setDoc(
      doc(db, 'shadow_evaluations', docId),
      cleanFirestoreData({ ...item, tenantId }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `shadow_evaluations/${docId}`);
  }
}
