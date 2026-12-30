import {
  PlaybookEdge,
  PlaybookNode,
  PlaybookNodeType,
  PlaybookValidationIssue,
  RemediationPlaybook,
} from '../types/playbookEditor';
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

export const PLAYBOOKS_STORAGE_KEY = 'healix_visual_playbooks_v1';
export const PLAYBOOKS_UPDATED_EVENT = 'healix:playbooks-updated';

const playbooksMemoryCache = new Map<string, RemediationPlaybook[]>();

export interface NodePaletteMeta {
  type: PlaybookNodeType;
  label: string;
  shortLabel: string;
  description: string;
  accentHex: string;
  badgeBg: string;
  badgeText: string;
  defaultCommand?: string;
  defaultCondition?: string;
}

export const PLAYBOOK_NODE_PALETTE: NodePaletteMeta[] = [
  {
    type: 'trigger',
    label: 'Incident Detection',
    shortLabel: 'Trigger',
    description: 'Ingest & validate alert signal metadata',
    accentHex: '#18B8E6',
    badgeBg: 'bg-sky-500/15',
    badgeText: 'text-sky-400',
    defaultCommand: 'alert.severity in ["critical", "warning"]',
  },
  {
    type: 'diagnostic',
    label: 'Diagnostic Check',
    shortLabel: 'Diagnostic',
    description: 'Run read-only telemetry, SQL, or pod probe',
    accentHex: '#8B5CF6',
    badgeBg: 'bg-violet-500/15',
    badgeText: 'text-violet-400',
    defaultCommand: 'kubectl describe pod $TARGET && pg_stat_activity',
  },
  {
    type: 'condition',
    label: 'Decision Branch',
    shortLabel: 'Condition',
    description: 'Route flow via True / False condition check',
    accentHex: '#F59E0B',
    badgeBg: 'bg-amber-500/15',
    badgeText: 'text-amber-400',
    defaultCondition: 'active_connections > 0.85 * max_connections',
  },
  {
    type: 'approval',
    label: 'Approval Checkpoint',
    shortLabel: 'Approval',
    description: 'Pause for human RBAC sign-off before execution',
    accentHex: '#F97316',
    badgeBg: 'bg-orange-500/15',
    badgeText: 'text-orange-400',
  },
  {
    type: 'remediation',
    label: 'Remediation Action',
    shortLabel: 'Remediate',
    description: 'Execute automated script or API fix',
    accentHex: '#006CFF',
    badgeBg: 'bg-blue-500/15',
    badgeText: 'text-blue-400',
    defaultCommand: 'healix exec --playbook drain-idle-pool --canary',
  },
  {
    type: 'restart',
    label: 'Service Restart',
    shortLabel: 'Restart',
    description: 'Graceful rolling restart or pool recycle',
    accentHex: '#06B6D4',
    badgeBg: 'bg-cyan-500/15',
    badgeText: 'text-cyan-400',
    defaultCommand: 'kubectl rollout restart deployment/$SERVICE',
  },
  {
    type: 'health_check',
    label: 'Health Validation',
    shortLabel: 'Health Check',
    description: 'Verify error rate, latency & probes recover',
    accentHex: '#10B981',
    badgeBg: 'bg-emerald-500/15',
    badgeText: 'text-emerald-400',
    defaultCommand: 'probe.http_5xx < 0.01 && probe.p95_ms < 250',
  },
  {
    type: 'notify',
    label: 'Notify & Escalate',
    shortLabel: 'Notify',
    description: 'Post Slack update or page on-call owner',
    accentHex: '#EC4899',
    badgeBg: 'bg-pink-500/15',
    badgeText: 'text-pink-400',
  },
];

export function getNodeMeta(type: PlaybookNodeType): NodePaletteMeta {
  return PLAYBOOK_NODE_PALETTE.find((m) => m.type === type) || PLAYBOOK_NODE_PALETTE[0];
}

export function createNodeByType(type: PlaybookNodeType, x: number, y: number): PlaybookNode {
  const meta = getNodeMeta(type);
  const id = `node-${type}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    type,
    label: meta.label,
    description: meta.description,
    x: Math.round(x / 16) * 16,
    y: Math.round(y / 16) * 16,
    config: {
      command: meta.defaultCommand,
      conditionExpression: meta.defaultCondition,
      targetService: type === 'trigger' ? 'payments-prod-rds' : undefined,
      channel: type === 'notify' ? '#sre-incidents' : undefined,
      approverRole: type === 'approval' ? 'approver' : undefined,
      expectedStatus: type === 'health_check' ? '200 OK · p95 < 250ms' : undefined,
      timeoutSeconds: type === 'approval' ? 600 : 60,
      retry: {
        maxRetries: type === 'remediation' || type === 'restart' || type === 'health_check' ? 2 : 0,
        backoffSeconds: 10,
      },
    },
  };
}

export const PLAYBOOK_TEMPLATES: RemediationPlaybook[] = [
  {
    id: 'pb-aurora-rds-pool',
    name: 'Aurora RDS Connection Pool Recovery',
    description:
      'Detects PostgreSQL pool exhaustion, inspects idle-in-transaction sessions, drains safe connections, and validates latency recovery with escalation fallback.',
    layer: 'Database',
    riskLevel: 'high',
    status: 'published',
    version: 'v1.2.0',
    updatedAt: '2026-12-28T16:40:00Z',
    isTemplate: true,
    isSeeded: true,
    tags: ['AWS RDS', 'PostgreSQL', 'High-Risk'],
    nodes: [
      {
        id: 'n-trig-1',
        type: 'trigger',
        label: 'RDS Pool > 90% Alert',
        description: 'Validate Prometheus & CloudWatch connection pool spike',
        x: 32,
        y: 160,
        config: {
          targetService: 'payments-prod-rds',
          command: 'rds.connections_pct > 90 && alb_5xx_rate > 0.02',
          timeoutSeconds: 30,
          retry: { maxRetries: 0, backoffSeconds: 0 },
        },
      },
      {
        id: 'n-diag-1',
        type: 'diagnostic',
        label: 'Inspect pg_stat_activity',
        description: 'Identify idle-in-transaction & long-running locks',
        x: 304,
        y: 160,
        config: {
          targetService: 'payments-prod-rds',
          command: "SELECT state, count(*) FROM pg_stat_activity GROUP BY state;",
          timeoutSeconds: 45,
          retry: { maxRetries: 1, backoffSeconds: 5 },
        },
      },
      {
        id: 'n-cond-1',
        type: 'condition',
        label: 'Idle Sessions > 25%?',
        description: 'Check whether safe pool draining resolves saturation',
        x: 576,
        y: 160,
        config: {
          conditionExpression: 'idle_in_tx_pct > 25',
          timeoutSeconds: 15,
          retry: { maxRetries: 0, backoffSeconds: 0 },
        },
      },
      {
        id: 'n-appr-1',
        type: 'approval',
        label: 'Approver RBAC Gate',
        description: 'Require SRE Approver sign-off before pool drain',
        x: 848,
        y: 48,
        config: {
          approverRole: 'approver',
          timeoutSeconds: 600,
          retry: { maxRetries: 0, backoffSeconds: 0 },
        },
      },
      {
        id: 'n-rem-1',
        type: 'remediation',
        label: 'Drain Stale Connections',
        description: 'Terminate idle-in-transaction backends older than 5m',
        x: 1120,
        y: 48,
        config: {
          targetService: 'pgbouncer-prod',
          command: 'healix db terminate-idle --min-age 300s --canary 10%',
          timeoutSeconds: 60,
          retry: { maxRetries: 2, backoffSeconds: 15 },
        },
      },
      {
        id: 'n-hlth-1',
        type: 'health_check',
        label: 'Verify Pool & ALB 5xx',
        description: 'Confirm connections < 65% and p95 latency recovered',
        x: 1392,
        y: 48,
        config: {
          expectedStatus: 'connections < 65% · HTTP 5xx < 0.1%',
          command: 'probe.rds_pool_pct < 65 && probe.alb_5xx < 0.001',
          timeoutSeconds: 90,
          retry: { maxRetries: 3, backoffSeconds: 10 },
        },
      },
      {
        id: 'n-not-1',
        type: 'notify',
        label: 'Page On-Call DBA',
        description: 'Escalate active lock storm to primary DBA & Slack',
        x: 848,
        y: 288,
        config: {
          channel: '#sre-critical · PagerDuty Primary DBA',
          timeoutSeconds: 20,
          retry: { maxRetries: 1, backoffSeconds: 5 },
        },
      },
    ],
    edges: [
      { id: 'e-1', sourceId: 'n-trig-1', targetId: 'n-diag-1', branch: 'default' },
      { id: 'e-2', sourceId: 'n-diag-1', targetId: 'n-cond-1', branch: 'default' },
      { id: 'e-3', sourceId: 'n-cond-1', targetId: 'n-appr-1', branch: 'true', label: 'True' },
      { id: 'e-4', sourceId: 'n-appr-1', targetId: 'n-rem-1', branch: 'default' },
      { id: 'e-5', sourceId: 'n-rem-1', targetId: 'n-hlth-1', branch: 'default' },
      { id: 'e-6', sourceId: 'n-cond-1', targetId: 'n-not-1', branch: 'false', label: 'False' },
    ],
    versions: [
      {
        version: 'v1.2.0',
        savedAt: '2026-12-28T16:40:00Z',
        author: 'Sarah Chen',
        note: 'Added RBAC approval gate before idle session termination',
        nodes: [],
        edges: [],
      },
      {
        version: 'v1.1.0',
        savedAt: '2026-12-14T09:15:00Z',
        author: 'Alex Rivera',
        note: 'Added ALB 5xx health validation retry backoff',
        nodes: [],
        edges: [],
      },
    ],
  },
  {
    id: 'pb-k8s-oom-heal',
    name: 'Kubernetes OOMKilled Auto-Heal',
    description:
      'Automatically captures heap diagnostics, bumps memory limit within blast-radius policy, performs rolling restart, and verifies readiness probes.',
    layer: 'Operating System',
    riskLevel: 'medium',
    status: 'published',
    version: 'v1.4.0',
    updatedAt: '2026-12-26T11:20:00Z',
    isTemplate: true,
    isSeeded: true,
    tags: ['Kubernetes', 'OOM', 'Auto-Heal'],
    nodes: [
      {
        id: 'k-trig',
        type: 'trigger',
        label: 'Pod OOMKilled Signal',
        description: 'Detect CrashLoopBackOff with exit code 137',
        x: 32,
        y: 144,
        config: {
          targetService: 'checkout-authorizer',
          command: 'kube_pod_container_status_terminated_reason{reason="OOMKilled"} > 0',
          timeoutSeconds: 30,
          retry: { maxRetries: 0, backoffSeconds: 0 },
        },
      },
      {
        id: 'k-diag',
        type: 'diagnostic',
        label: 'Capture Memory Snapshot',
        description: 'Collect RSS trend & last 200 container log lines',
        x: 304,
        y: 144,
        config: {
          command: 'kubectl top pod --containers && kubectl logs --previous --tail=200',
          timeoutSeconds: 45,
          retry: { maxRetries: 1, backoffSeconds: 5 },
        },
      },
      {
        id: 'k-rem',
        type: 'remediation',
        label: 'Bump Memory Limit +25%',
        description: 'Patch deployment resource limit within 4Gi ceiling',
        x: 576,
        y: 144,
        config: {
          command: 'kubectl patch deploy $SERVICE --type=strategic -p memory:+25%',
          timeoutSeconds: 60,
          retry: { maxRetries: 2, backoffSeconds: 10 },
        },
      },
      {
        id: 'k-rst',
        type: 'restart',
        label: 'Canary Rolling Restart',
        description: 'Cycle pods with maxSurge=1 maxUnavailable=0',
        x: 848,
        y: 144,
        config: {
          command: 'kubectl rollout restart deploy/$SERVICE',
          timeoutSeconds: 90,
          retry: { maxRetries: 2, backoffSeconds: 15 },
        },
      },
      {
        id: 'k-hlth',
        type: 'health_check',
        label: 'Readiness & Restart Check',
        description: 'Verify zero restarts for 3 minutes post-rollout',
        x: 1120,
        y: 144,
        config: {
          expectedStatus: 'All replicas Ready · 0 restarts',
          timeoutSeconds: 180,
          retry: { maxRetries: 2, backoffSeconds: 20 },
        },
      },
    ],
    edges: [
      { id: 'ke-1', sourceId: 'k-trig', targetId: 'k-diag', branch: 'default' },
      { id: 'ke-2', sourceId: 'k-diag', targetId: 'k-rem', branch: 'default' },
      { id: 'ke-3', sourceId: 'k-rem', targetId: 'k-rst', branch: 'default' },
      { id: 'ke-4', sourceId: 'k-rst', targetId: 'k-hlth', branch: 'default' },
    ],
    versions: [
      {
        version: 'v1.4.0',
        savedAt: '2026-12-26T11:20:00Z',
        author: 'Elena Rostova',
        note: 'Added canary rolling restart guardrails',
        nodes: [],
        edges: [],
      },
    ],
  },
  {
    id: 'pb-bgp-failover',
    name: 'BGP Flap & DirectConnect Failover',
    description:
      'Monitors on-premises Nexus BGP peer flaps, validates secondary circuit latency, fails over traffic cleanly, and notifies network engineering.',
    layer: 'Networking',
    riskLevel: 'high',
    status: 'draft',
    version: 'v0.9.0',
    updatedAt: '2026-12-22T08:05:00Z',
    isTemplate: true,
    isSeeded: true,
    tags: ['On-Prem', 'Cisco Nexus', 'BGP'],
    nodes: [
      {
        id: 'b-trig',
        type: 'trigger',
        label: 'BGP Peer Flap Detected',
        description: 'NX-9K core edge reports > 3 state transitions / 5m',
        x: 32,
        y: 144,
        config: {
          targetService: 'nx9k-core-edge-01',
          timeoutSeconds: 30,
          retry: { maxRetries: 0, backoffSeconds: 0 },
        },
      },
      {
        id: 'b-diag',
        type: 'diagnostic',
        label: 'Check Secondary DX Path',
        description: 'Probe packet loss & RTT on Equinix standby circuit',
        x: 304,
        y: 144,
        config: {
          command: 'show bgp summary && ping -c 10 dx-standby.internal',
          timeoutSeconds: 45,
          retry: { maxRetries: 1, backoffSeconds: 5 },
        },
      },
      {
        id: 'b-cond',
        type: 'condition',
        label: 'Standby Loss < 0.2%?',
        description: 'Confirm backup link is healthy before shifting prefix',
        x: 576,
        y: 144,
        config: {
          conditionExpression: 'standby_packet_loss < 0.002',
          timeoutSeconds: 15,
          retry: { maxRetries: 0, backoffSeconds: 0 },
        },
      },
      {
        id: 'b-rem',
        type: 'remediation',
        label: 'Shift Prefix to Standby DX',
        description: 'Prepend AS-path on flapping circuit',
        x: 848,
        y: 64,
        config: {
          command: 'route-map SHIFT-STANDBY prepend-as 64512',
          timeoutSeconds: 60,
          retry: { maxRetries: 1, backoffSeconds: 10 },
        },
      },
      {
        id: 'b-not',
        type: 'notify',
        label: 'Escalate NetOps Bridge',
        description: 'Open P0 incident bridge with carrier NOC',
        x: 848,
        y: 256,
        config: {
          channel: '#netops-p0 · Carrier NOC Bridge',
          timeoutSeconds: 15,
          retry: { maxRetries: 0, backoffSeconds: 0 },
        },
      },
    ],
    edges: [
      { id: 'be-1', sourceId: 'b-trig', targetId: 'b-diag', branch: 'default' },
      { id: 'be-2', sourceId: 'b-diag', targetId: 'b-cond', branch: 'default' },
      { id: 'be-3', sourceId: 'b-cond', targetId: 'b-rem', branch: 'true', label: 'True' },
      { id: 'be-4', sourceId: 'b-cond', targetId: 'b-not', branch: 'false', label: 'False' },
    ],
    versions: [],
  },
  {
    id: 'pb-kafka-lag',
    name: 'Kafka Consumer Lag Rebalance',
    description:
      'Detects partition consumer lag spikes, verifies broker health, scales consumer replicas, and notifies the owning squad upon recovery.',
    layer: 'Application/Middleware',
    riskLevel: 'low',
    status: 'published',
    version: 'v1.0.2',
    updatedAt: '2026-12-20T14:55:00Z',
    isTemplate: true,
    isSeeded: true,
    tags: ['Kafka', 'Streaming', 'Low-Risk'],
    nodes: [
      {
        id: 'kf-trig',
        type: 'trigger',
        label: 'Consumer Lag > 50k',
        description: 'Trigger when settlement topic lag sustains > 5m',
        x: 32,
        y: 144,
        config: { targetService: 'settlement-consumer', timeoutSeconds: 30, retry: { maxRetries: 0, backoffSeconds: 0 } },
      },
      {
        id: 'kf-rem',
        type: 'remediation',
        label: 'Scale Consumers to 12',
        description: 'Match consumer count to active topic partitions',
        x: 320,
        y: 144,
        config: { command: 'kubectl scale deploy/settlement-consumer --replicas=12', timeoutSeconds: 45, retry: { maxRetries: 2, backoffSeconds: 10 } },
      },
      {
        id: 'kf-hlth',
        type: 'health_check',
        label: 'Verify Lag Draining',
        description: 'Check lag delta < 0 over two consecutive scrapes',
        x: 608,
        y: 144,
        config: { expectedStatus: 'lag < 5,000 messages', timeoutSeconds: 120, retry: { maxRetries: 2, backoffSeconds: 15 } },
      },
      {
        id: 'kf-not',
        type: 'notify',
        label: 'Post Recovery Summary',
        description: 'Log auto-scale action in #payments-ops',
        x: 896,
        y: 144,
        config: { channel: '#payments-ops', timeoutSeconds: 15, retry: { maxRetries: 0, backoffSeconds: 0 } },
      },
    ],
    edges: [
      { id: 'kfe-1', sourceId: 'kf-trig', targetId: 'kf-rem', branch: 'default' },
      { id: 'kfe-2', sourceId: 'kf-rem', targetId: 'kf-hlth', branch: 'default' },
      { id: 'kfe-3', sourceId: 'kf-hlth', targetId: 'kf-not', branch: 'default' },
    ],
    versions: [],
  },
];

function buildDefaultPlaybookSeeds(): RemediationPlaybook[] {
  return PLAYBOOK_TEMPLATES.map((pb) => ({
    ...pb,
    nodes: pb.nodes.map((n) => ({ ...n, config: { ...n.config, retry: { ...n.config.retry } } })),
    edges: pb.edges.map((e) => ({ ...e })),
    versions:
      pb.versions.length > 0
        ? pb.versions
        : [
            {
              version: pb.version,
              savedAt: pb.updatedAt,
              author: 'Healix Platform',
              note: 'Initial template snapshot',
              nodes: pb.nodes,
              edges: pb.edges,
            },
          ],
  }));
}

export function loadSavedPlaybooks(tenantId: string = 'tenant-global-fintech'): RemediationPlaybook[] {
  const mem = playbooksMemoryCache.get(tenantId);
  if (mem) return [...mem];
  if (auth?.currentUser) return [];
  try {
    const raw = localStorage.getItem(`${PLAYBOOKS_STORAGE_KEY}_${tenantId}`) || localStorage.getItem(PLAYBOOKS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as RemediationPlaybook[];
      }
    }
  } catch {
    // ignore storage errors
  }
  return buildDefaultPlaybookSeeds();
}

export function savePlaybooks(playbooks: RemediationPlaybook[], tenantId: string = 'tenant-global-fintech'): void {
  playbooksMemoryCache.set(tenantId, playbooks);
  try {
    if (!auth?.currentUser) {
      localStorage.setItem(`${PLAYBOOKS_STORAGE_KEY}_${tenantId}`, JSON.stringify(playbooks));
    }
    window.dispatchEvent(new CustomEvent(PLAYBOOKS_UPDATED_EVENT, { detail: { tenantId, count: playbooks.length } }));
  } catch {
    // ignore quota errors
  }
}

export async function ensurePlaybooksSeeded(tenantId: string): Promise<boolean> {
  if (!auth?.currentUser || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'playbooks', async () => {
    const seeds = buildDefaultPlaybookSeeds().map((pb) => ({ ...pb, tenantId }));
    await seedTenantCollectionIfEmpty('remediation_playbooks', tenantId, seeds, (pb) => pb.id);
  });
}

export function subscribePlaybooks(
  tenantId: string,
  onUpdate: (playbooks: RemediationPlaybook[]) => void
): () => void {
  if (!auth?.currentUser || !db || !tenantId) {
    onUpdate(loadSavedPlaybooks(tenantId));
    return () => {};
  }
  const q = query(
    collection(db, 'remediation_playbooks'),
    where('tenantId', '==', tenantId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as RemediationPlaybook)
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      playbooksMemoryCache.set(tenantId, list);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(PLAYBOOKS_UPDATED_EVENT, { detail: { tenantId, count: list.length } }));
      }
      onUpdate(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'remediation_playbooks')
  );
}

export async function savePlaybookToDb(
  tenantId: string,
  playbook: RemediationPlaybook
): Promise<void> {
  if (!auth?.currentUser || !db || !tenantId) return;
  const docId = scopedDocId(tenantId, playbook.id);
  try {
    await setDoc(
      doc(db, 'remediation_playbooks', docId),
      cleanFirestoreData({ ...playbook, tenantId }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `remediation_playbooks/${docId}`);
  }
}

export async function deletePlaybookFromDb(tenantId: string, playbookId: string): Promise<void> {
  if (!auth?.currentUser || !db || !tenantId) return;
  const docId = scopedDocId(tenantId, playbookId);
  try {
    await deleteDoc(doc(db, 'remediation_playbooks', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `remediation_playbooks/${docId}`);
  }
}

export function validatePlaybook(playbook: RemediationPlaybook): PlaybookValidationIssue[] {
  const issues: PlaybookValidationIssue[] = [];
  const { nodes, edges, riskLevel } = playbook;

  if (nodes.length === 0) {
    issues.push({
      id: 'val-empty',
      severity: 'error',
      message: 'Playbook has no workflow steps. Drag at least one step onto the canvas.',
    });
    return issues;
  }

  const triggers = nodes.filter((n) => n.type === 'trigger');
  if (triggers.length === 0) {
    issues.push({
      id: 'val-no-trigger',
      severity: 'error',
      message: 'Add an Incident Detection (Trigger) step to start the workflow.',
    });
  } else if (triggers.length > 1) {
    issues.push({
      id: 'val-multi-trigger',
      severity: 'warning',
      message: `Found ${triggers.length} trigger steps; execution will begin from "${triggers[0].label}".`,
      nodeId: triggers[1].id,
    });
  }

  // Reachability check from first trigger
  if (triggers.length > 0) {
    const visited = new Set<string>();
    const queue: string[] = [triggers[0].id];
    visited.add(triggers[0].id);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const e of edges) {
        if (e.sourceId === curr && !visited.has(e.targetId)) {
          visited.add(e.targetId);
          queue.push(e.targetId);
        }
      }
    }
    nodes.forEach((n) => {
      if (!visited.has(n.id)) {
        issues.push({
          id: `val-orphan-${n.id}`,
          severity: 'warning',
          message: `Step "${n.label}" is disconnected from the trigger flow.`,
          nodeId: n.id,
        });
      }
    });
  }

  // Condition branch completeness
  nodes
    .filter((n) => n.type === 'condition')
    .forEach((cond) => {
      const outgoing = edges.filter((e) => e.sourceId === cond.id);
      const hasTrue = outgoing.some((e) => e.branch === 'true');
      const hasFalse = outgoing.some((e) => e.branch === 'false');
      if (!hasTrue || !hasFalse) {
        issues.push({
          id: `val-branch-${cond.id}`,
          severity: 'warning',
          message: `Decision "${cond.label}" is missing a ${!hasTrue ? 'True' : 'False'} branch connection.`,
          nodeId: cond.id,
        });
      }
    });

  // High-risk approval guardrail check
  if (riskLevel === 'high' && !nodes.some((n) => n.type === 'approval')) {
    issues.push({
      id: 'val-high-risk-approval',
      severity: 'warning',
      message: 'High-risk playbooks should include an Approval Checkpoint for RBAC safety.',
    });
  }

  // Health check recommendation
  if (
    nodes.some((n) => n.type === 'remediation' || n.type === 'restart') &&
    !nodes.some((n) => n.type === 'health_check')
  ) {
    issues.push({
      id: 'val-no-health',
      severity: 'warning',
      message: 'Consider adding a Health Validation step after remediation to verify recovery.',
    });
  }

  return issues;
}
