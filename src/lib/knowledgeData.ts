import { UserRole, KnowledgeArticle } from '../types';
import {
  auth,
  db,
  collection,
  doc,
  setDoc,
  deleteDoc,
  query,
  where,
  limit,
  onSnapshot,
  cleanFirestoreData,
} from './firebase';
import { handleFirestoreError, OperationType } from './overviewData';
import { ensureTenantDomainSeeded, scopedDocId, seedTenantCollectionIfEmpty } from './firestoreSeed';

const knowledgeMemoryCache = new Map<string, KnowledgeArticle[]>();

// RBAC Permissions for Knowledge Base
export function canCreateEditKnowledge(role: UserRole): boolean {
  return role === 'ops_engineer' || role === 'approver' || role === 'tenant_admin' || role === 'super_admin';
}

export function canDeleteKnowledge(role: UserRole): boolean {
  return role === 'tenant_admin' || role === 'super_admin';
}

// Initial Auto-stubbed Postmortems from Resolved Incidents + Manual Runbook Articles
export const INITIAL_KNOWLEDGE_ARTICLES: KnowledgeArticle[] = [
  {
    id: 'kb-postmortem-inc-042',
    tenantId: 'tenant-global-fintech',
    type: 'postmortem',
    title: 'Postmortem: AI Workload Token Surge & Model Hallucination in Settlement Gateway',
    summary: 'Autonomous resolution of recursive token surge in EU Settlement Ingress by engaging circuit-breaker kill switch on Mistral Large 2 endpoint and failing over to Gemini 4 Neon.',
    contentMarkdown: `## Executive Summary
On August 25, 2026, at 19:35 UTC, the EU Settlement Gateway experienced a severe spike in API latency (P99 > 1400ms) and token spend rate (exceeding 300% SLA quota). Automated drift surveillance detected a 38.5-point drop in verification accuracy due to an unhandled recursion prompt pattern.

## Root Cause Analysis (RCA)
- **Primary Failure**: Upstream regulatory document format changed to ISO 20022 XML with cyclical schema references. The Mistral Large 2 system prompt was trapped in an extraction loop, generating 28k tokens per request.
- **Trigger**: Batch submission of 450 corporate EU cross-border invoices.

## Immediate Remediation Steps Taken
1. **Circuit Breaker Engaged**: Emergency Kill-Switch triggered on \`ai-mistral-large-2\` setting Ingress quota to 0 RPS.
2. **Dynamic Route Failover**: Traffic rerouted via Kong Gateway to \`ai-gemini-4-neon\` multi-modal fallback endpoint.
3. **Cache Purge**: Redis cluster cache cleared of malformed recursive context tokens.

## Corrective & Preventive Actions
- [x] Implemented max token generation hard ceiling (4096 tokens) in prompt proxy layer.
- [x] Added cyclomatic XML depth validator prior to model dispatch.
- [ ] Implement synthetic token budget burst alarms in PagerDuty.`,
    layer: 'AI Workloads',
    severity: 'critical',
    tags: ['AI Workloads', 'Token Surge', 'Circuit-Breaker', 'Postmortem', 'Vertex AI', 'Mistral'],
    sourceIncidentId: 'INC-042',
    sourceIncidentTitle: 'AI Inference Endpoint Token Burst & Recursion Failure',
    author: 'Elena Rostova',
    authorEmail: 'elena.rostova@apexfintech.internal',
    authorRole: 'approver',
    createdAt: '2026-08-25T20:15:00Z',
    updatedAt: '2026-08-25T21:00:00Z',
    viewCount: 142,
    isVerified: true,
    resolutionTimeMinutes: 14,
    rootCauseCategory: 'Prompt Cache Invalidation & Cyclical XML Depth',
    preventiveActions: [
      'Hard token ceiling enforced at proxy gateway',
      'Synthetic burst alarm threshold deployed',
      'Failover runbook RB-AI-09 automated'
    ]
  },
  {
    id: 'kb-postmortem-inc-038',
    tenantId: 'tenant-global-fintech',
    type: 'postmortem',
    title: 'Postmortem: Kubernetes CNI Flannel Packet Drop in US-East-1 Cluster',
    summary: 'Correlated multi-host packet loss (4.8%) across 18 microservice pods resolved via automated overlay route table reconfiguration and core switch port reboot.',
    contentMarkdown: `## Incident Overview
On August 25, 2026, at 14:12 UTC, telemetry alerts triggered across 14 microservice pods in the \`us-east-1-prod\` Kubernetes cluster. Inter-node gRPC latency degraded from 1.2ms to 340ms, causing cascading circuit-breaker trips.

## Root Cause
A faulty top-of-rack (ToR) switch ASIC firmware bug caused intermittent drop of VXLAN encapsulated UDP frames on port 4789.

## Resolution Chronology
- **14:14 UTC**: Automated correlation engine grouped 28 pod connection timeout alerts into single Root Cause Incident #INC-038.
- **14:18 UTC**: Runbook \`RB-NET-04\` executed: Flannel CNI overlay failover to redundant BGP leaf spine.
- **14:24 UTC**: Packet loss normalized to 0.001%, all gRPC latencies restored.`,
    layer: 'Network',
    severity: 'high',
    tags: ['Network', 'Kubernetes', 'CNI', 'Flannel', 'BGP', 'Postmortem'],
    sourceIncidentId: 'INC-038',
    sourceIncidentTitle: 'Inter-Node VXLAN Packet Degradation in US-East Pod Cluster',
    author: 'Marcus Vance',
    authorEmail: 'marcus.vance@apexfintech.internal',
    authorRole: 'tenant_admin',
    createdAt: '2026-08-25T15:30:00Z',
    updatedAt: '2026-08-25T16:00:00Z',
    viewCount: 98,
    isVerified: true,
    resolutionTimeMinutes: 12,
    rootCauseCategory: 'Hardware Switch ASIC Encapsulation Drop',
    preventiveActions: [
      'Firmware hotfix applied across ToR switch cluster',
      'Added automated MTU mismatch canary probes'
    ]
  },
  {
    id: 'kb-runbook-pg-failover',
    tenantId: 'tenant-global-fintech',
    type: 'runbook_guide',
    title: 'Operational Guide: Zero-Data-Loss PostgreSQL Patroni Cluster Failover',
    summary: 'Step-by-step procedure for executing planned and unplanned Patroni leader failovers with etcd consensus verification and replica lag validation.',
    contentMarkdown: `## Scope & Pre-requisites
This procedure covers leader switchover for the production 3-node PostgreSQL 16 cluster with synchronous replication.

### Pre-Flight Safety Checks
1. Ensure replication lag is \`< 100kb\` on standby nodes:
   \`\`\`bash
   patronictl -c /etc/patroni/pg.yml topology
   \`\`\`
2. Verify etcd quorum health:
   \`\`\`bash
   etcdctl endpoint health --cluster
   \`\`\`

### Execution Steps
1. Put the cluster into maintenance mode if planned:
   \`\`\`bash
   patronictl -c /etc/patroni/pg.yml pause
   \`\`\`
2. Initiate failover to chosen standby:
   \`\`\`bash
   patronictl -c /etc/patroni/pg.yml switchover --master pg-node-01 --candidate pg-node-02
   \`\`\`
3. Verify connection pooler PgBouncer rerouted traffic to new master node.`,
    layer: 'Application',
    severity: 'medium',
    tags: ['PostgreSQL', 'Patroni', 'Database', 'Runbook', 'Failover', 'High Availability'],
    author: 'Alex Mercer',
    authorEmail: 'alex.mercer@apexfintech.internal',
    authorRole: 'ops_engineer',
    createdAt: '2026-08-24T11:00:00Z',
    updatedAt: '2026-08-25T09:30:00Z',
    viewCount: 312,
    isVerified: true,
    rootCauseCategory: 'Standard Operating Procedure (SOP)'
  },
  {
    id: 'kb-postmortem-inc-029',
    tenantId: 'tenant-global-fintech',
    type: 'postmortem',
    title: 'Postmortem: NVMe SSD Read-I/O Thermal Throttling on Transaction Journal Pods',
    summary: 'Hardware thermal spike (84°C) caused PCIe bus downclocking and disk queue stalls on high-frequency ledger nodes.',
    contentMarkdown: `## Incident Summary
At 08:20 UTC, disk read I/O queue depth surged to 128 on host \`baremetal-stor-09\`. Transaction write confirmation latencies rose above the 250ms SLA.

## Root Cause
Chassis secondary fan tray sensor failure prevented fan speed escalation during morning peak transaction volume.

## Remediation & Learnings
- Runbook \`RB-HW-02\` migrated active journal volumes to warm reserve host \`baremetal-stor-12\` in 4 minutes.
- IPMI thermal monitoring threshold lowered from 80°C to 72°C.`,
    layer: 'Hardware',
    severity: 'high',
    tags: ['Hardware', 'NVMe', 'Thermal', 'Storage', 'Postmortem', 'IPMI'],
    sourceIncidentId: 'INC-029',
    sourceIncidentTitle: 'NVMe Storage Controller Thermal Throttling on Journal Host',
    author: 'Elena Rostova',
    authorEmail: 'elena.rostova@apexfintech.internal',
    authorRole: 'approver',
    createdAt: '2026-08-25T10:00:00Z',
    updatedAt: '2026-08-25T11:15:00Z',
    viewCount: 76,
    isVerified: true,
    resolutionTimeMinutes: 18,
    rootCauseCategory: 'Hardware Thermal Sensor Defect'
  },
  {
    id: 'kb-arch-ebpf-tracing',
    tenantId: 'tenant-global-fintech',
    type: 'architecture_note',
    title: 'Architecture Note: Kernel-Level eBPF Telemetry Ingestion Architecture',
    summary: 'Technical architecture specification for low-overhead zero-instrumentation network socket and syscall tracking using Cilium and BCC probes.',
    contentMarkdown: `## eBPF Architecture Topology
Healix utilizes kernel-space BPF programs hooked into \`kprobe/tcp_v4_connect\` and \`tracepoint/syscalls/sys_enter_write\` to measure microservice latency without bytecode injection.

### Ring Buffer Performance
- **Ring Buffer Size**: 16MB per CPU core
- **Overhead**: < 0.8% CPU footprint at 150,000 requests/sec
- **Drop Rate**: 0.00% under normal burst conditions`,
    layer: 'OS',
    severity: 'low',
    tags: ['eBPF', 'Kernel', 'OS', 'Observability', 'Architecture', 'Cilium'],
    author: 'Marcus Vance',
    authorEmail: 'marcus.vance@apexfintech.internal',
    authorRole: 'tenant_admin',
    createdAt: '2026-08-23T14:20:00Z',
    updatedAt: '2026-08-24T18:00:00Z',
    viewCount: 204,
    isVerified: true,
    rootCauseCategory: 'Reference Architecture'
  },
  {
    id: 'kb-troubleshoot-ui-hydrate',
    tenantId: 'tenant-global-fintech',
    type: 'troubleshooting',
    title: 'Troubleshooting: React SSR Hydration Mismatches in Real-time Trading Desk',
    summary: 'Guide for diagnosing timestamp localization and localStorage mismatch warnings during WebSocket trading desk client boot.',
    contentMarkdown: `## Common Symptoms
- Console error: \`Hydration failed because the initial UI does not match what was rendered on the server.\`
- Trading ticket buttons unresponsive for first 1.2s of page load.

## Resolution
1. Wrap browser-dependent timestamps in \`useEffect\` or dynamic import with \`ssr: false\`.
2. Use ISO 8601 standardized UTC timestamps in server render passes.`,
    layer: 'UI',
    severity: 'low',
    tags: ['UI', 'React', 'Hydration', 'NextJS', 'Frontend', 'Troubleshooting'],
    author: 'Alex Mercer',
    authorEmail: 'alex.mercer@apexfintech.internal',
    authorRole: 'ops_engineer',
    createdAt: '2026-08-22T09:00:00Z',
    updatedAt: '2026-08-23T10:00:00Z',
    viewCount: 165,
    isVerified: true,
    rootCauseCategory: 'Client-Side Rendering Glitch'
  }
].map((item) => ({ ...item, isSeeded: true })) as KnowledgeArticle[];

export async function ensureKnowledgeSeeded(tenantId: string): Promise<boolean> {
  if (!auth?.currentUser || !db || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'knowledge', async () => {
    await seedTenantCollectionIfEmpty(
      'knowledge_articles',
      tenantId,
      INITIAL_KNOWLEDGE_ARTICLES.map((article) => ({ ...article, tenantId })),
      (article) => article.id
    );
  });
}

// Legacy alias kept for existing callers
export async function initializeKnowledgeBaseData(tenantId: string): Promise<void> {
  await ensureKnowledgeSeeded(tenantId);
}

export function subscribeKnowledgeArticles(
  tenantId: string,
  onUpdate: (articles: KnowledgeArticle[]) => void
): () => void {
  if (!auth?.currentUser || !db || !tenantId) {
    const cached = knowledgeMemoryCache.get(tenantId);
    onUpdate(cached ? [...cached] : INITIAL_KNOWLEDGE_ARTICLES.map((a) => ({ ...a, tenantId })));
    return () => {};
  }

  const q = query(
    collection(db, 'knowledge_articles'),
    where('tenantId', '==', tenantId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as KnowledgeArticle)
        .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
      knowledgeMemoryCache.set(tenantId, list);
      onUpdate(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'knowledge_articles')
  );
}

// Add or Update Article in DB
export async function saveKnowledgeArticleToDb(article: KnowledgeArticle, tenantId?: string) {
  const resolvedTenant = article.tenantId || tenantId || 'tenant-global-fintech';
  const payload: KnowledgeArticle = { ...article, tenantId: resolvedTenant };
  if (!auth?.currentUser || !db) return;
  const docId = scopedDocId(resolvedTenant, payload.id);
  try {
    const ref = doc(db, 'knowledge_articles', docId);
    await setDoc(ref, cleanFirestoreData(payload), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `knowledge_articles/${docId}`);
  }
}

// Delete Article in DB
export async function deleteKnowledgeArticleFromDb(articleId: string, tenantId?: string) {
  if (!auth?.currentUser || !db) return;
  const resolvedTenant = tenantId || 'tenant-global-fintech';
  const docId = scopedDocId(resolvedTenant, articleId);
  try {
    const ref = doc(db, 'knowledge_articles', docId);
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `knowledge_articles/${docId}`);
  }
}
