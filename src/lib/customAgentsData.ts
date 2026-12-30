import {
  AutonomousRemediationAgent,
  SOPTriggerCondition,
  SOPTriggerMetricSource,
  SOPTriggerOperator,
} from '../types';
import { StructuredSOP } from '../types/sopAndSkills';
import {
  auth,
  db,
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  cleanFirestoreData,
} from './firebase';
import { handleFirestoreError, OperationType } from './overviewData';
import { ensureTenantDomainSeeded, scopedDocId, seedTenantCollectionIfEmpty } from './firestoreSeed';

const customAgentsMemoryCache = new Map<string, AutonomousRemediationAgent[]>();

const LOCAL_STORAGE_KEY_PREFIX = 'healix_custom_agents_v1_';

export const CUSTOM_AGENT_CONSTRAINTS = {
  NAME_MAX: 160,
  DESCRIPTION_MAX: 512,
  SOP_TITLE_MAX: 256,
  CLUSTER_SCOPE_MAX: 128,
  SIGNAL_NAME_MAX: 128,
  THRESHOLD_MAX: 64,
  MAX_CONDITIONS: 6,
  ID_PATTERN: /^[a-zA-Z0-9_.\-]+$/,
} as const;

export const INITIAL_CUSTOM_AGENTS: AutonomousRemediationAgent[] = [
  {
    id: 'agent-rds-pool-sentinel',
    tenantId: 'tenant-global-fintech',
    name: 'Aurora Connection Pool Sentinel',
    description:
      'Monitors PostgreSQL Aurora active connection saturation and wait queue latency; triggers controlled PgBouncer pool drain and ECS worker recycle.',
    agentSpecialty: 'database_recovery',
    status: 'active',
    boundSopId: 'sop-aws-rds-001',
    boundSopTitle: 'AWS RDS Connection Recovery SOP',
    boundRunbookId: 'rb-db-pool-exhaustion',
    boundRunbookName: 'PostgreSQL RDS Connection Pool Drain & Scale',
    cloudPlatform: 'AWS',
    riskLevel: 'medium',
    sopRuleTrigger: {
      matchLogic: 'ALL',
      severityFilter: ['critical', 'disaster'],
      targetLayer: 'Storage/Database',
      clusterScope: 'prod-aurora-cluster-01 · us-east-1',
      cooldownMinutes: 10,
      conditions: [
        {
          id: 'cond-rds-1',
          metricSource: 'CloudWatch',
          signalName: 'DatabaseConnectionsUtilization',
          operator: '>',
          threshold: '88%',
          evaluationWindow: '3m',
        },
        {
          id: 'cond-rds-2',
          metricSource: 'RDS Performance Insights',
          signalName: 'DBLoadWaitQueueLatency',
          operator: '>',
          threshold: '450ms',
          evaluationWindow: '3m',
        },
      ],
    },
    guardrails: {
      executionMode: 'canary_approval',
      maxCanaryPercent: 15,
      modelTierPreference: 'slm_first',
      requireApproverForHighRisk: true,
      autoRollbackOnRegression: true,
      notifyChannels: ['Slack', 'PagerDuty'],
    },
    deployedBy: 'Elena Vance (Lead SRE)',
    deployedRole: 'tenant_admin',
    deployedAt: '2026-12-19T14:20:00Z',
    updatedAt: '2026-12-27T09:10:00Z',
    triggersMatchedCount: 14,
    successfulHealCount: 14,
    lastTriggeredAt: '2026-12-28T06:42:00Z',
  },
  {
    id: 'agent-k8s-oom-healer',
    tenantId: 'tenant-global-fintech',
    name: 'EKS OOMKilled Auto-Rebalancer',
    description:
      'Detects container OOMKilled restart loops across payment settlement pods, snapshots heap diagnostics, and scales HPA minReplicas safely.',
    agentSpecialty: 'k8s_workload',
    status: 'active',
    boundSopId: 'sop-k8s-oom-002',
    boundSopTitle: 'Kubernetes Pod OOMKilled Recovery SOP',
    boundRunbookId: 'rb-k8s-pod-restart-scale',
    boundRunbookName: 'Kubernetes CrashLoopPod Rolling Restart & Memory Re-cap',
    cloudPlatform: 'Kubernetes',
    riskLevel: 'low',
    sopRuleTrigger: {
      matchLogic: 'ANY',
      severityFilter: ['warning', 'critical', 'disaster'],
      targetLayer: 'Operating System',
      clusterScope: 'eks-prod-us-east-1 · payment-settlement',
      cooldownMinutes: 5,
      conditions: [
        {
          id: 'cond-k8s-1',
          metricSource: 'Prometheus',
          signalName: 'kube_pod_container_status_terminated_reason_oomkilled',
          operator: '>=',
          threshold: '2',
          evaluationWindow: '5m',
        },
        {
          id: 'cond-k8s-2',
          metricSource: 'ADOT EKS',
          signalName: 'pod_memory_working_set_percent',
          operator: '>',
          threshold: '92%',
          evaluationWindow: '3m',
        },
      ],
    },
    guardrails: {
      executionMode: 'autonomous',
      maxCanaryPercent: 20,
      modelTierPreference: 'slm_first',
      requireApproverForHighRisk: true,
      autoRollbackOnRegression: true,
      notifyChannels: ['Slack', 'Jira'],
    },
    deployedBy: 'Alex Rivera (Ops Engineer)',
    deployedRole: 'ops_engineer',
    deployedAt: '2026-12-21T11:05:00Z',
    updatedAt: '2026-12-28T08:15:00Z',
    triggersMatchedCount: 29,
    successfulHealCount: 28,
    lastTriggeredAt: '2026-12-28T10:18:00Z',
  },
  {
    id: 'agent-edge-bgp-shadow',
    tenantId: 'tenant-global-fintech',
    name: 'Equinix BGP Packet-Loss Shadow Agent',
    description:
      'Evaluates edge ingress packet loss and tail-latency spikes in read-only Shadow Mode prior to Approver-gated Anycast failover.',
    agentSpecialty: 'network_edge',
    status: 'shadow',
    boundSopId: 'sop-aws-alb-003',
    boundSopTitle: 'AWS ALB 5xx Spike & Target Group Recovery SOP',
    boundRunbookId: 'rb-bgp-reroute-failover',
    boundRunbookName: 'Edge Anycast & BGP Border Gateway Route Failover',
    cloudPlatform: 'Hybrid',
    riskLevel: 'high',
    sopRuleTrigger: {
      matchLogic: 'ALL',
      severityFilter: ['critical', 'disaster'],
      targetLayer: 'Network',
      clusterScope: 'edge-border-router-eqx-sv5 · anycast',
      cooldownMinutes: 15,
      conditions: [
        {
          id: 'cond-net-1',
          metricSource: 'ALB / VPC Flow',
          signalName: 'NetworkPacketLossPercent',
          operator: '>',
          threshold: '4.5%',
          evaluationWindow: '3m',
        },
        {
          id: 'cond-net-2',
          metricSource: 'Datadog',
          signalName: 'synthetic.edge.latency_p99',
          operator: '>',
          threshold: '320ms',
          evaluationWindow: '5m',
        },
      ],
    },
    guardrails: {
      executionMode: 'shadow',
      maxCanaryPercent: 10,
      modelTierPreference: 'llm_escalated',
      requireApproverForHighRisk: true,
      autoRollbackOnRegression: true,
      notifyChannels: ['Slack', 'PagerDuty', 'ServiceNow'],
    },
    deployedBy: 'Sarah Chen (Approver)',
    deployedRole: 'approver',
    deployedAt: '2026-12-24T17:45:00Z',
    updatedAt: '2026-12-28T09:50:00Z',
    triggersMatchedCount: 4,
    successfulHealCount: 4,
    lastTriggeredAt: '2026-12-28T03:12:00Z',
  },
];

/**
 * Derive smart default SOP Rule Trigger conditions from an existing StructuredSOP
 */
export function buildDefaultConditionsFromSop(sop: StructuredSOP): SOPTriggerCondition[] {
  const conditions: SOPTriggerCondition[] = [];

  const parseMetric = (raw: string, index: number): SOPTriggerCondition => {
    const lower = raw.toLowerCase();
    let metricSource: SOPTriggerMetricSource =
      sop.cloudPlatform === 'Kubernetes'
        ? 'Prometheus'
        : lower.includes('alb') || lower.includes('5xx') || lower.includes('packet')
        ? 'ALB / VPC Flow'
        : lower.includes('rds') || lower.includes('connection') || lower.includes('database')
        ? 'RDS Performance Insights'
        : 'CloudWatch';

    let signalName = 'MetricAnomalyScore';
    let operator: SOPTriggerOperator = '>';
    let threshold = '85%';

    if (lower.includes('connection')) {
      signalName = 'DatabaseConnectionsUtilization';
      const pct = raw.match(/(\d+%)/);
      threshold = pct ? pct[1] : '88%';
    } else if (lower.includes('oom') || lower.includes('memory')) {
      metricSource = 'Prometheus';
      signalName = 'container_oom_events_total';
      operator = '>=';
      threshold = '2';
    } else if (lower.includes('latency') || lower.includes('ms')) {
      signalName = 'TargetResponseTime_p99';
      const ms = raw.match(/(\d+\s*ms)/i);
      threshold = ms ? ms[1].replace(/\s+/g, '') : '450ms';
    } else if (lower.includes('500') || lower.includes('5xx') || lower.includes('error')) {
      signalName = 'HTTPCode_Target_5XX_Count';
      const pct = raw.match(/(\d+(?:\.\d+)?%)/);
      threshold = pct ? pct[1] : '3.5%';
    } else if (lower.includes('cpu')) {
      signalName = 'CPUUtilization';
      const pct = raw.match(/(\d+%)/);
      threshold = pct ? pct[1] : '85%';
    } else if (lower.includes('disk') || lower.includes('ebs') || lower.includes('storage')) {
      signalName = 'VolumeUtilizationPercent';
      const pct = raw.match(/(\d+%)/);
      threshold = pct ? pct[1] : '90%';
    } else {
      signalName = raw.replace(/[^a-zA-Z0-9_.\s]/g, '').trim().slice(0, 48).replace(/\s+/g, '_') || `SOP_Condition_${index + 1}`;
    }

    return {
      id: `cond-${Date.now().toString(36)}-${index}`,
      metricSource,
      signalName,
      operator,
      threshold,
      evaluationWindow: '3m',
    };
  };

  const sourceList = (sop.triggerConditions || []).slice(0, 3);
  if (sourceList.length > 0) {
    sourceList.forEach((raw, idx) => conditions.push(parseMetric(raw, idx)));
  } else {
    conditions.push({
      id: `cond-${Date.now().toString(36)}-0`,
      metricSource: sop.cloudPlatform === 'Kubernetes' ? 'Prometheus' : 'CloudWatch',
      signalName: 'SLO_Error_Budget_Burn_Rate',
      operator: '>',
      threshold: '5x',
      evaluationWindow: '5m',
    });
  }

  return conditions;
}

export function formatRuleTriggerSummary(agent: AutonomousRemediationAgent): string {
  const { matchLogic, conditions } = agent.sopRuleTrigger;
  if (!conditions.length) return 'No trigger conditions configured';
  const joined = conditions
    .slice(0, 2)
    .map((c) => `${c.metricSource}:${c.signalName} ${c.operator} ${c.threshold} (${c.evaluationWindow})`)
    .join(matchLogic === 'ALL' ? ' AND ' : ' OR ');
  const extra = conditions.length > 2 ? ` +${conditions.length - 2} more` : '';
  return `${matchLogic} · ${joined}${extra}`;
}

export function sanitizeAutonomousAgent(
  agent: AutonomousRemediationAgent
): AutonomousRemediationAgent {
  const safeId = CUSTOM_AGENT_CONSTRAINTS.ID_PATTERN.test(agent.id)
    ? agent.id.slice(0, 128)
    : `agent-${Date.now().toString(36)}`;

  return {
    ...agent,
    id: safeId,
    tenantId: agent.tenantId.slice(0, 128),
    name: agent.name.trim().slice(0, CUSTOM_AGENT_CONSTRAINTS.NAME_MAX),
    description: agent.description.trim().slice(0, CUSTOM_AGENT_CONSTRAINTS.DESCRIPTION_MAX),
    boundSopTitle: agent.boundSopTitle.trim().slice(0, CUSTOM_AGENT_CONSTRAINTS.SOP_TITLE_MAX),
    sopRuleTrigger: {
      ...agent.sopRuleTrigger,
      clusterScope: agent.sopRuleTrigger.clusterScope
        .trim()
        .slice(0, CUSTOM_AGENT_CONSTRAINTS.CLUSTER_SCOPE_MAX),
      conditions: agent.sopRuleTrigger.conditions
        .slice(0, CUSTOM_AGENT_CONSTRAINTS.MAX_CONDITIONS)
        .map((c) => ({
          ...c,
          signalName: c.signalName.trim().slice(0, CUSTOM_AGENT_CONSTRAINTS.SIGNAL_NAME_MAX),
          threshold: c.threshold.trim().slice(0, CUSTOM_AGENT_CONSTRAINTS.THRESHOLD_MAX),
        })),
    },
  };
}

export function loadLocalCustomAgents(tenantId: string): AutonomousRemediationAgent[] {
  const mem = customAgentsMemoryCache.get(tenantId);
  if (mem) return [...mem];
  if (auth?.currentUser) return [];
  try {
    const raw = localStorage.getItem(`${LOCAL_STORAGE_KEY_PREFIX}${tenantId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore storage read error
  }
  return INITIAL_CUSTOM_AGENTS.map((a) => ({ ...a, tenantId }));
}

export function saveLocalCustomAgents(tenantId: string, agents: AutonomousRemediationAgent[]): void {
  customAgentsMemoryCache.set(tenantId, agents);
  if (auth?.currentUser) return;
  try {
    localStorage.setItem(`${LOCAL_STORAGE_KEY_PREFIX}${tenantId}`, JSON.stringify(agents));
  } catch {
    // ignore storage write error
  }
}

export async function ensureCustomAgentsSeeded(tenantId: string): Promise<boolean> {
  if (!auth?.currentUser || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'custom_agents', async () => {
    await seedTenantCollectionIfEmpty(
      'autonomous_agents',
      tenantId,
      INITIAL_CUSTOM_AGENTS.map((agent) => sanitizeAutonomousAgent({ ...agent, tenantId })),
      (agent) => agent.id
    );
  });
}

export async function initializeCustomAgentsData(tenantId: string): Promise<void> {
  await ensureCustomAgentsSeeded(tenantId);
}

export function subscribeCustomAgents(
  tenantId: string,
  onUpdate: (agents: AutonomousRemediationAgent[]) => void
): () => void {
  if (!auth?.currentUser || !db || !tenantId) {
    onUpdate(loadLocalCustomAgents(tenantId));
    return () => {};
  }

  const q = query(
    collection(db, 'autonomous_agents'),
    where('tenantId', '==', tenantId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as AutonomousRemediationAgent)
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      customAgentsMemoryCache.set(tenantId, list);
      onUpdate(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'autonomous_agents')
  );
}

export async function saveCustomAgentToDb(agent: AutonomousRemediationAgent): Promise<void> {
  const sanitized = sanitizeAutonomousAgent(agent);
  const existing = loadLocalCustomAgents(sanitized.tenantId);
  const idx = existing.findIndex((a) => a.id === sanitized.id);
  const nextLocal =
    idx >= 0
      ? existing.map((a) => (a.id === sanitized.id ? sanitized : a))
      : [sanitized, ...existing];
  saveLocalCustomAgents(sanitized.tenantId, nextLocal);

  if (!auth.currentUser) return;
  const docId = scopedDocId(sanitized.tenantId, sanitized.id);
  try {
    await setDoc(
      doc(db, 'autonomous_agents', docId),
      cleanFirestoreData(sanitized),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `autonomous_agents/${docId}`);
  }
}

export async function updateCustomAgentInDb(
  agentId: string,
  tenantId: string,
  updates: Partial<AutonomousRemediationAgent>
): Promise<void> {
  const existing = loadLocalCustomAgents(tenantId);
  const nextLocal = existing.map((a) =>
    a.id === agentId ? { ...a, ...updates, updatedAt: new Date().toISOString() } : a
  );
  saveLocalCustomAgents(tenantId, nextLocal);

  if (!auth.currentUser) return;
  const docId = scopedDocId(tenantId, agentId);
  try {
    const cleaned = cleanFirestoreData({
      ...updates,
      id: agentId,
      tenantId,
      updatedAt: new Date().toISOString(),
    });
    if (Object.keys(cleaned).length > 0) {
      await setDoc(doc(db, 'autonomous_agents', docId), cleaned, { merge: true });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `autonomous_agents/${docId}`);
  }
}

export async function deleteCustomAgentFromDb(
  agentId: string,
  tenantId: string
): Promise<void> {
  const existing = loadLocalCustomAgents(tenantId);
  saveLocalCustomAgents(
    tenantId,
    existing.filter((a) => a.id !== agentId)
  );

  if (!auth.currentUser) return;
  const docId = scopedDocId(tenantId, agentId);
  try {
    await deleteDoc(doc(db, 'autonomous_agents', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `autonomous_agents/${docId}`);
  }
}
