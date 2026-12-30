import {
  auth,
  db,
  collection,
  doc,
  getDocs,
  setDoc,
  query,
  where,
  limit,
  onSnapshot,
  cleanFirestoreData,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { writeBatch } from 'firebase/firestore';
import {
  ensureTenantDomainSeeded,
  seedTenantCollectionIfEmpty,
  scopedDocId,
} from './firestoreSeed';
import {
  AIGovernanceModel,
  AuditLogEntry,
  CorrelatedIncident,
  IncidentRecord,
  IncidentSeverity,
  RemediationAction,
  UserRole,
} from '../types';
import { StructuredSOP } from '../types/sopAndSkills';
import { INITIAL_CORRELATED_INCIDENTS } from './correlationData';
import { INITIAL_INCIDENTS } from './overviewData';
import { INITIAL_REMEDIATION_ACTIONS } from './remediationData';
import { INITIAL_STRUCTURED_SOPS } from './sopAndSkillsData';
import {
  loadPersistedRemediationRuns,
  loadPersistedSOPs,
  savePersistedRemediationRuns,
} from './sopVersioning';
import {
  LiveWebhookAlertRecord,
  WebhookProvider,
  getLocalLiveWebhookAlerts,
  liveAlertToCorrelatedIncident,
  liveAlertToIncidentRecord,
} from './liveWebhookAlerts';
import { createAuditLogEntry, getStoredAuditLogs } from './auditData';
import { loadPersistedAIModels } from './aiGovernanceData';
import { estimateIncidentCost } from './costAttribution';
import { getAssignedEngineerForNewIncident, loadOnCallState, resolveOnCallAt } from './onCallData';
import {
  loadSharedCorrelationIncidents,
  loadSharedOverviewIncidents,
  saveSharedCorrelationIncidents,
} from './statusPageData';

export type DecisionTimeRange = '24h' | '7d' | '30d' | 'custom';
export type DecisionOutputBucket = 'auto_approved' | 'pending_approval' | 'escalated' | 'dismissed';
export type DecisionRiskCeiling = 'low' | 'medium' | 'high';
export type DecisionEscalationOverride =
  | 'on_call_primary'
  | 'on_call_secondary'
  | 'approver_queue'
  | 'tenant_admin'
  | 'super_admin'
  | 'incident_commander';

export type LiveFlowInputSource = Exclude<WebhookProvider, 'generic'>;

export interface IntegrationSourceNodeMeta {
  id: LiveFlowInputSource;
  label: string;
  shortLabel: string;
  subtitle: string;
  environment: 'public_cloud' | 'on_prem' | 'hybrid';
}

export const LIVE_FLOW_INPUT_SOURCES: IntegrationSourceNodeMeta[] = [
  { id: 'pagerduty', label: 'PagerDuty', shortLabel: 'PagerDuty', subtitle: 'Events API v3 & On-Call', environment: 'hybrid' },
  { id: 'prometheus', label: 'Prometheus Alertmanager', shortLabel: 'Prometheus', subtitle: 'K8s & Metrics Rules', environment: 'public_cloud' },
  { id: 'datadog', label: 'Datadog', shortLabel: 'Datadog', subtitle: 'APM & Stream Monitors', environment: 'public_cloud' },
  { id: 'cloudwatch', label: 'AWS CloudWatch/SNS', shortLabel: 'CloudWatch/SNS', subtitle: 'AWS Alarms & SNS', environment: 'public_cloud' },
  { id: 'zabbix', label: 'Zabbix', shortLabel: 'Zabbix', subtitle: 'On-Prem SNMP & Edge', environment: 'on_prem' },
  { id: 'vcenter', label: 'VMware vCenter', shortLabel: 'VMware vCenter', subtitle: 'ESXi & DRS Hypervisor', environment: 'on_prem' },
];

export interface OutputNodeMeta {
  id: DecisionOutputBucket;
  label: string;
  shortLabel: string;
  subtitle: string;
  tone: 'success' | 'warning' | 'critical' | 'neutral';
}

export const LIVE_FLOW_OUTPUT_BUCKETS: OutputNodeMeta[] = [
  { id: 'auto_approved', label: 'Auto-Approved Remediation', shortLabel: 'Auto-Approved', subtitle: 'Policy gates passed · autonomous', tone: 'success' },
  { id: 'pending_approval', label: 'Pending Approval', shortLabel: 'Pending Approval', subtitle: 'Awaiting human Approver sign-off', tone: 'warning' },
  { id: 'escalated', label: 'Escalated to On-Call', shortLabel: 'Escalated', subtitle: 'Paged active on-call / IC', tone: 'critical' },
  { id: 'dismissed', label: 'Dismissed/False Positive', shortLabel: 'Dismissed', subtitle: 'Suppressed or marked benign', tone: 'neutral' },
];

export const ESCALATION_OVERRIDE_LABELS: Record<DecisionEscalationOverride, string> = {
  on_call_primary: 'On-Call Primary Rotation',
  on_call_secondary: 'On-Call Secondary Fallback',
  approver_queue: 'Risk Approver Gate Queue',
  tenant_admin: 'Tenant Operations Manager',
  super_admin: 'Platform Super Admin',
  incident_commander: 'Sev-0 Incident Commander Bridge',
};

export interface DecisionPolicy {
  id: string;
  sopId: string;
  aliases: string[];
  sopTitle: string;
  category: string;
  monitoringLayer: string;
  autoApproveConfidenceThreshold: number;
  riskCeiling: DecisionRiskCeiling;
  escalationPathOverride: DecisionEscalationOverride;
  linkedAiModelId?: string;
  updatedAt: string;
  updatedBy: string;
  updatedRole: UserRole;
}

export interface PolicyChangeLogEntry {
  id: string;
  tenantId: string;
  policyId: string;
  sopId: string;
  sopTitle: string;
  actorName: string;
  actorEmail: string;
  actorRole: UserRole;
  timestamp: string;
  summary: string;
  changes: Array<{ field: string; oldValue: string; newValue: string }>;
  linkedSimulationId?: string;
  auditLogId?: string;
}

export interface DecisionGateStep {
  gate: string;
  passed: boolean;
  detail: string;
}

export interface DecisionEvaluationResult {
  outcome: DecisionOutputBucket;
  matchedPolicy: DecisionPolicy;
  matchedSopId: string;
  matchedSopTitle: string;
  confidencePercent: number;
  riskLevel: 'low' | 'medium' | 'high';
  reason: string;
  escalationTarget: string;
  blockedByKillSwitch: boolean;
  killSwitchModelName?: string;
  ruleApplied: string;
  stepsEvaluated: DecisionGateStep[];
}

export interface DecisionSignalItem {
  id: string;
  sourceProvider: LiveFlowInputSource;
  sourceLabel: string;
  title: string;
  service: string;
  severity: IncidentSeverity;
  layer: string;
  detectedAt: string;
  detectedTimestamp: number;
  matchedSopId: string;
  matchedSopTitle: string;
  confidencePercent: number;
  riskLevel: 'low' | 'medium' | 'high';
  outputBucket: DecisionOutputBucket;
  outputReason: string;
  escalationTarget: string;
  mttrSavedMin: number;
  estimatedCostSavedUSD: number;
  remediationId?: string;
  remediationStatus?: RemediationAction['status'];
  correlatedIncidentId?: string;
  assignedEngineerName?: string;
  isLiveWebhook: boolean;
  isSeeded: boolean;
  wasOverridden: boolean;
  wasRolledBack: boolean;
  isFalsePositive: boolean;
}

export interface SimulationOutcomeSnapshot {
  bucket: DecisionOutputBucket;
  sopId: string;
  sopTitle: string;
  confidence: number;
  risk: 'low' | 'medium' | 'high';
  reason: string;
  escalationTarget: string;
  gateSteps: DecisionGateStep[];
}

export interface SimulationRunRecord {
  id: string;
  tenantId: string;
  mode: 'replay' | 'synthetic';
  createdAt: string;
  scenarioTitle: string;
  service: string;
  severity: IncidentSeverity;
  sourceProvider: LiveFlowInputSource;
  sopVersionLabel?: string;
  sourceIncidentId?: string;
  parametersUsed: {
    confidenceThreshold: number;
    riskCeiling: DecisionRiskCeiling;
    escalationOverride: DecisionEscalationOverride;
  };
  baselineOutcome?: SimulationOutcomeSnapshot;
  simulatedOutcome: SimulationOutcomeSnapshot;
  diffSummary: string;
  changed: boolean;
}

export interface ScorecardBreakdownItem {
  key: string;
  label: string;
  totalSignals: number;
  overriddenCount: number;
  overrideRatePercent: number;
  autoApprovedCount: number;
  avgConfidence: number;
}

export interface ScorecardTrendPoint {
  period: string;
  decisionsCount: number;
  autoApprovedCount: number;
  accuracyPercent: number;
  overrideRatePercent: number;
  mttrSavedMin: number;
  costSavedUSD: number;
  avgConfidence: number;
}

export interface ScorecardDriftStatus {
  active: boolean;
  severity: 'warning' | 'critical' | 'none';
  headline: string;
  detail: string;
  recentAccuracyPercent: number;
  baselineAccuracyPercent: number;
  recentConfidencePercent: number;
  baselineConfidencePercent: number;
  confidenceDelta: number;
  accuracyDelta: number;
}

export interface DecisionScorecardMetrics {
  totalDecisions: number;
  autoApprovedCount: number;
  pendingApprovalCount: number;
  escalatedCount: number;
  dismissedCount: number;
  decisionAccuracyPercent: number;
  overrideRatePercent: number;
  falsePositiveRatePercent: number;
  totalMttrSavedMin: number;
  totalCostSavedUSD: number;
  avgConfidencePercent: number;
  bySop: ScorecardBreakdownItem[];
  bySource: ScorecardBreakdownItem[];
  trendSeries: ScorecardTrendPoint[];
  driftAlert: ScorecardDriftStatus;
}

export interface QueuedFlowAnimationEvent {
  alertId: string;
  tenantId: string;
  sourceProvider: LiveFlowInputSource;
  sourceLabel: string;
  title: string;
  service: string;
  matchedSopTitle: string;
  confidencePercent: number;
  riskLevel: 'low' | 'medium' | 'high';
  outputBucket: DecisionOutputBucket;
  reason: string;
  timestampMs: number;
}

export const DECISION_POLICIES_UPDATED_EVENT = 'healix:decision-policies-updated';
export const DECISION_SIGNAL_ROUTED_EVENT = 'healix:decision-signal-routed';
export const DECISION_SIMULATIONS_UPDATED_EVENT = 'healix:decision-simulations-updated';

const POLICIES_STORAGE_PREFIX = 'healix_decision_policies_v1_';
const POLICY_CHANGELOG_PREFIX = 'healix_decision_policy_changelog_v1_';
const SIMULATIONS_STORAGE_PREFIX = 'healix_decision_simulations_v1_';
const ANIMATION_QUEUE_KEY = 'healix_decision_flow_anim_queue_v1';

export function canEditDecisionPolicies(role: UserRole): boolean {
  return role === 'approver' || role === 'tenant_admin' || role === 'super_admin';
}

export const DEFAULT_DECISION_POLICIES: DecisionPolicy[] = [
  {
    id: 'pol-rds-conn',
    sopId: 'sop-rds-conn-recovery',
    aliases: ['sop-aws-rds-001', 'rb-db-pool-exhaustion'],
    sopTitle: 'AWS RDS Connection Recovery SOP',
    category: 'Database Recovery',
    monitoringLayer: 'Storage/Database',
    autoApproveConfidenceThreshold: 96,
    riskCeiling: 'medium',
    escalationPathOverride: 'approver_queue',
    linkedAiModelId: 'ai-gemini-4-neon',
    updatedAt: '2026-09-08T14:30:00Z',
    updatedBy: 'Sarah Lin',
    updatedRole: 'super_admin',
  },
  {
    id: 'pol-k8s-oom',
    sopId: 'sop-k8s-oom-recovery',
    aliases: ['sop-k8s-oom-002', 'rb-k8s-pod-restart-scale'],
    sopTitle: 'Kubernetes Pod OOMKilled Recovery SOP',
    category: 'Kubernetes Workload',
    monitoringLayer: 'Application/Middleware',
    autoApproveConfidenceThreshold: 85,
    riskCeiling: 'medium',
    escalationPathOverride: 'on_call_primary',
    linkedAiModelId: 'ai-gemini-4-neon',
    updatedAt: '2026-09-05T10:15:00Z',
    updatedBy: 'Marcus Vance',
    updatedRole: 'tenant_admin',
  },
  {
    id: 'pol-kafka-lag',
    sopId: 'sop-kafka-lag-recovery',
    aliases: ['sop-kafka-rebalance-003', 'rb-kafka-consumer-rebalance'],
    sopTitle: 'Kafka Consumer Group Rebalance Lag SOP',
    category: 'Streaming & Queue',
    monitoringLayer: 'Application/Middleware',
    autoApproveConfidenceThreshold: 95,
    riskCeiling: 'medium',
    escalationPathOverride: 'approver_queue',
    linkedAiModelId: 'ai-claude-3-5-sonnet',
    updatedAt: '2026-09-09T06:00:00Z',
    updatedBy: 'David Chen',
    updatedRole: 'approver',
  },
  {
    id: 'pol-onprem-esxi',
    sopId: 'sop-onprem-esxi-vmotion',
    aliases: ['rb-onprem-esxi-vmotion'],
    sopTitle: 'On-Prem VMware ESXi vMotion & DRS Rebalance SOP',
    category: 'Hybrid Compute',
    monitoringLayer: 'Compute',
    autoApproveConfidenceThreshold: 92,
    riskCeiling: 'medium',
    escalationPathOverride: 'on_call_primary',
    linkedAiModelId: 'ai-llama-3-3-vllm',
    updatedAt: '2026-08-24T10:15:00Z',
    updatedBy: 'Marcus Vance',
    updatedRole: 'tenant_admin',
  },
  {
    id: 'pol-onprem-dx-bgp',
    sopId: 'sop-onprem-dx-bgp-failover',
    aliases: ['rb-onprem-cisco-dx-failover', 'rb-bgp-reroute-failover'],
    sopTitle: 'Hybrid BGP DirectConnect Graceful Traffic Drain SOP',
    category: 'Edge & Network',
    monitoringLayer: 'Network',
    autoApproveConfidenceThreshold: 95,
    riskCeiling: 'medium',
    escalationPathOverride: 'incident_commander',
    updatedAt: '2026-08-23T16:40:00Z',
    updatedBy: 'Sarah Lin',
    updatedRole: 'super_admin',
  },
  {
    id: 'pol-disk-vol',
    sopId: 'sop-disk-volume-recovery',
    aliases: ['rb-disk-volume-expansion'],
    sopTitle: 'NVMe & Log Volume Recovery SOP',
    category: 'Storage & Volume',
    monitoringLayer: 'Operating System',
    autoApproveConfidenceThreshold: 84,
    riskCeiling: 'medium',
    escalationPathOverride: 'on_call_primary',
    updatedAt: '2026-08-25T21:40:00Z',
    updatedBy: 'Marcus Vance',
    updatedRole: 'tenant_admin',
  },
  {
    id: 'pol-upstream-circuit',
    sopId: 'sop-upstream-circuit-recovery',
    aliases: ['rb-circuit-breaker-reset', 'sop-api-circuit-004'],
    sopTitle: 'Upstream Latency & Circuit Breaker Recovery SOP',
    category: 'API & Circuit Breaker',
    monitoringLayer: 'Application/Middleware',
    autoApproveConfidenceThreshold: 92,
    riskCeiling: 'medium',
    escalationPathOverride: 'on_call_secondary',
    linkedAiModelId: 'ai-gpt-4o-insights',
    updatedAt: '2026-08-25T19:20:00Z',
    updatedBy: 'David Chen',
    updatedRole: 'approver',
  },
  {
    id: 'pol-ai-compliance',
    sopId: 'sop-ai-drift-guardrail',
    aliases: ['rb-nvlink-gpu-quarantine', 'sop-ai-llm-005'],
    sopTitle: 'AI Workload Drift & Token Guardrail SOP',
    category: 'AI Workload Guardrail',
    monitoringLayer: 'AI/LLM Workloads',
    autoApproveConfidenceThreshold: 94,
    riskCeiling: 'low',
    escalationPathOverride: 'tenant_admin',
    linkedAiModelId: 'ai-mistral-large-2',
    updatedAt: '2026-08-25T19:40:00Z',
    updatedBy: 'Marcus Vance',
    updatedRole: 'tenant_admin',
  },
];

const memoryPoliciesByTenant = new Map<string, DecisionPolicy[]>();
const memoryChangeLogByTenant = new Map<string, PolicyChangeLogEntry[]>();
const memorySimulationsByTenant = new Map<string, SimulationRunRecord[]>();

function toFirestorePolicyDoc(tenantId: string, policy: DecisionPolicy) {
  return cleanFirestoreData({
    ...policy,
    tenantId,
    name: policy.sopTitle,
    layer: policy.monitoringLayer,
    enabled: true,
    riskLevel: policy.riskCeiling,
    escalationTarget: policy.escalationPathOverride,
  });
}

function getDefaultPoliciesCopy(): DecisionPolicy[] {
  return DEFAULT_DECISION_POLICIES.map((p) => ({ ...p, aliases: [...p.aliases] }));
}

export async function ensureDecisionEngineSeeded(tenantId: string): Promise<boolean> {
  if (!auth?.currentUser || !db || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'decision_engine', async () => {
    const items = DEFAULT_DECISION_POLICIES.map((p) => toFirestorePolicyDoc(tenantId, p));
    await seedTenantCollectionIfEmpty('decision_policies', tenantId, items, (p) => p.id);
  });
}

export function subscribeDecisionEngineData(
  tenantId: string,
  onUpdate: () => void
): () => void {
  if (!auth?.currentUser || !db) {
    return () => {};
  }

  void ensureDecisionEngineSeeded(tenantId);

  const unsubs: Array<() => void> = [];

  try {
    const polQ = query(
      collection(db, 'decision_policies'),
      where('tenantId', '==', tenantId),
      limit(100)
    );
    unsubs.push(
      onSnapshot(
        polQ,
        (snap) => {
          if (!snap.empty) {
            const loaded = snap.docs.map((d) => {
              const data = d.data() as DecisionPolicy;
              return {
                ...data,
                id: data.id || d.id,
                aliases: Array.isArray(data.aliases) ? data.aliases : [],
              };
            });
            memoryPoliciesByTenant.set(tenantId, loaded);
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent(DECISION_POLICIES_UPDATED_EVENT, { detail: { tenantId, policies: loaded } })
              );
            }
            onUpdate();
          }
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'decision_policies');
        }
      )
    );
  } catch (err) {
    console.warn('Decision policies subscription warning:', err);
  }

  try {
    const logQ = query(
      collection(db, 'decision_policy_changelog'),
      where('tenantId', '==', tenantId),
      limit(100)
    );
    unsubs.push(
      onSnapshot(
        logQ,
        (snap) => {
          const loaded = snap.docs
            .map((d) => ({ ...(d.data() as PolicyChangeLogEntry), id: (d.data() as any).id || d.id }))
            .sort((a, b) => Date.parse(b.timestamp || '') - Date.parse(a.timestamp || ''));
          memoryChangeLogByTenant.set(tenantId, loaded);
          onUpdate();
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'decision_policy_changelog');
        }
      )
    );
  } catch (err) {
    console.warn('Decision changelog subscription warning:', err);
  }

  try {
    const simQ = query(
      collection(db, 'decision_simulations'),
      where('tenantId', '==', tenantId),
      limit(50)
    );
    unsubs.push(
      onSnapshot(
        simQ,
        (snap) => {
          const loaded = snap.docs
            .map((d) => ({ ...(d.data() as SimulationRunRecord), id: (d.data() as any).id || d.id }))
            .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
          memorySimulationsByTenant.set(tenantId, loaded);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent(DECISION_SIMULATIONS_UPDATED_EVENT, { detail: { tenantId, runs: loaded } })
            );
          }
          onUpdate();
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'decision_simulations');
        }
      )
    );
  } catch (err) {
    console.warn('Decision simulations subscription warning:', err);
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

export function loadDecisionPolicies(tenantId: string): DecisionPolicy[] {
  const cached = memoryPoliciesByTenant.get(tenantId);
  if (cached && cached.length > 0) {
    return cached;
  }
  if (!auth?.currentUser && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${POLICIES_STORAGE_PREFIX}${tenantId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const byId = new Map<string, DecisionPolicy>();
          for (const def of DEFAULT_DECISION_POLICIES) byId.set(def.id, { ...def });
          for (const item of parsed) {
            if (item?.id) byId.set(item.id, item);
          }
          return Array.from(byId.values());
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  return getDefaultPoliciesCopy();
}

export function saveDecisionPolicies(tenantId: string, policies: DecisionPolicy[]): void {
  memoryPoliciesByTenant.set(tenantId, policies);
  if (typeof window !== 'undefined') {
    if (!auth?.currentUser) {
      try {
        window.localStorage.setItem(`${POLICIES_STORAGE_PREFIX}${tenantId}`, JSON.stringify(policies));
      } catch {
        // ignore storage errors
      }
    }
    window.dispatchEvent(new CustomEvent(DECISION_POLICIES_UPDATED_EVENT, { detail: { tenantId, policies } }));
  }
  if (auth?.currentUser && db) {
    void (async () => {
      try {
        const batch = writeBatch(db);
        for (const p of policies) {
          const docId = scopedDocId(tenantId, p.id);
          batch.set(doc(db, 'decision_policies', docId), toFirestorePolicyDoc(tenantId, p), { merge: true });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `decision_policies/${tenantId}`);
      }
    })();
  }
}

export function loadPolicyChangeLog(tenantId: string): PolicyChangeLogEntry[] {
  const cached = memoryChangeLogByTenant.get(tenantId);
  if (cached) return cached;
  if (!auth?.currentUser && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${POLICY_CHANGELOG_PREFIX}${tenantId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
  }
  return [];
}

function savePolicyChangeLog(
  tenantId: string,
  entries: PolicyChangeLogEntry[],
  newEntry?: PolicyChangeLogEntry
): void {
  memoryChangeLogByTenant.set(tenantId, entries.slice(0, 100));
  if (!auth?.currentUser && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(`${POLICY_CHANGELOG_PREFIX}${tenantId}`, JSON.stringify(entries.slice(0, 100)));
    } catch {
      // ignore
    }
  }
  if (auth?.currentUser && db && newEntry) {
    const docId = scopedDocId(tenantId, newEntry.id);
    const payload = cleanFirestoreData({
      ...newEntry,
      tenantId,
      policyName: newEntry.sopTitle,
      field: newEntry.changes?.[0]?.field || 'policy',
      rationale: newEntry.summary,
    });
    void setDoc(doc(db, 'decision_policy_changelog', docId), payload).catch((err) => {
      handleFirestoreError(err, OperationType.CREATE, `decision_policy_changelog/${docId}`);
    });
  }
}

export function findMatchingDecisionPolicy(
  policies: DecisionPolicy[],
  params: {
    sopId?: string;
    sopTitle?: string;
    title?: string;
    service?: string;
    layer?: string;
  }
): DecisionPolicy {
  const idLower = (params.sopId || '').toLowerCase();
  const titleLower = (params.sopTitle || '').toLowerCase();
  const haystack = `${params.sopId || ''} ${params.sopTitle || ''} ${params.title || ''} ${params.service || ''} ${params.layer || ''}`.toLowerCase();

  if (idLower) {
    const direct = policies.find(
      (p) => p.sopId.toLowerCase() === idLower || p.aliases.some((a) => a.toLowerCase() === idLower)
    );
    if (direct) return direct;
  }

  if (titleLower) {
    const byTitle = policies.find((p) => p.sopTitle.toLowerCase() === titleLower);
    if (byTitle) return byTitle;
  }

  if (haystack.includes('rds') || haystack.includes('postgres') || haystack.includes('aurora') || haystack.includes('pgbouncer')) {
    return policies.find((p) => p.id === 'pol-rds-conn') || policies[0];
  }
  if (haystack.includes('oom') || haystack.includes('crashloop') || haystack.includes('pod') || haystack.includes('kubernetes') || haystack.includes('eks')) {
    return policies.find((p) => p.id === 'pol-k8s-oom') || policies[0];
  }
  if (haystack.includes('kafka') || haystack.includes('consumer') || haystack.includes('lag') || haystack.includes('msk')) {
    return policies.find((p) => p.id === 'pol-kafka-lag') || policies[0];
  }
  if (haystack.includes('esxi') || haystack.includes('vcenter') || haystack.includes('vmware') || haystack.includes('balloon') || haystack.includes('vmotion')) {
    return policies.find((p) => p.id === 'pol-onprem-esxi') || policies[0];
  }
  if (haystack.includes('bgp') || haystack.includes('nexus') || haystack.includes('directconnect') || haystack.includes('optical')) {
    return policies.find((p) => p.id === 'pol-onprem-dx-bgp') || policies[0];
  }
  if (haystack.includes('disk') || haystack.includes('ebs') || haystack.includes('nvme') || haystack.includes('inode') || haystack.includes('san')) {
    return policies.find((p) => p.id === 'pol-disk-vol') || policies[0];
  }
  if (haystack.includes('llm') || haystack.includes('gpu') || haystack.includes('mistral') || haystack.includes('claude') || haystack.includes('ai workload') || haystack.includes('nvlink')) {
    return policies.find((p) => p.id === 'pol-ai-compliance') || policies[0];
  }

  return policies.find((p) => p.id === 'pol-upstream-circuit') || policies[0];
}

export function validatePolicyUpdate(
  tenantId: string,
  candidate: DecisionPolicy,
  sops?: StructuredSOP[],
  aiModels?: AIGovernanceModel[]
): { valid: boolean; error?: string } {
  if (
    !Number.isFinite(candidate.autoApproveConfidenceThreshold) ||
    candidate.autoApproveConfidenceThreshold < 0 ||
    candidate.autoApproveConfidenceThreshold > 100
  ) {
    return {
      valid: false,
      error: 'Auto-approve confidence threshold must be a whole number between 0% and 100%.',
    };
  }

  const models = aiModels || loadPersistedAIModels(tenantId);
  const linkedModel = candidate.linkedAiModelId
    ? models.find((m) => m.id === candidate.linkedAiModelId)
    : undefined;

  if (linkedModel?.killSwitchActive) {
    if (candidate.riskCeiling === 'high' || candidate.autoApproveConfidenceThreshold < 85) {
      return {
        valid: false,
        error: `Governance Conflict: "${linkedModel.name}" currently has an active AI Kill-Switch in Governance & Audit. You cannot raise Risk Ceiling to High or lower auto-approve threshold below 85% until the kill-switch is restored.`,
      };
    }
  }

  const allSops = sops || loadPersistedSOPs(tenantId) || INITIAL_STRUCTURED_SOPS;
  const matchedSop = allSops.find(
    (s) =>
      s.id === candidate.sopId ||
      candidate.aliases.includes(s.id) ||
      s.title.toLowerCase() === candidate.sopTitle.toLowerCase()
  );

  if (
    matchedSop &&
    (matchedSop.status === 'pending_approval' || matchedSop.status === 'draft' || matchedSop.status === 'deprecated') &&
    (candidate.riskCeiling === 'high' || candidate.autoApproveConfidenceThreshold < 75)
  ) {
    return {
      valid: false,
      error: `SOP Governance Conflict: "${matchedSop.title}" is currently "${matchedSop.status.replace('_', ' ')}" in Skills & SOPs. Approve the SOP before permitting High risk ceiling or < 75% auto-approval thresholds.`,
    };
  }

  return { valid: true };
}

export async function updateDecisionPolicy(params: {
  tenantId: string;
  policyId: string;
  updates: Partial<Pick<DecisionPolicy, 'autoApproveConfidenceThreshold' | 'riskCeiling' | 'escalationPathOverride'>>;
  actor: { name: string; email: string; role: UserRole };
  linkedSimulationId?: string;
}): Promise<{ ok: boolean; error?: string; updatedPolicy?: DecisionPolicy; changeEntry?: PolicyChangeLogEntry }> {
  const { tenantId, policyId, updates, actor, linkedSimulationId } = params;

  if (!canEditDecisionPolicies(actor.role)) {
    return {
      ok: false,
      error: `Permission denied: "${actor.role}" has read-only access to Decision Engine policies.`,
    };
  }

  const policies = loadDecisionPolicies(tenantId);
  const existing = policies.find((p) => p.id === policyId);
  if (!existing) {
    return { ok: false, error: 'Decision policy not found.' };
  }

  const candidate: DecisionPolicy = {
    ...existing,
    autoApproveConfidenceThreshold:
      updates.autoApproveConfidenceThreshold !== undefined
        ? Math.round(Number(updates.autoApproveConfidenceThreshold))
        : existing.autoApproveConfidenceThreshold,
    riskCeiling: updates.riskCeiling ?? existing.riskCeiling,
    escalationPathOverride: updates.escalationPathOverride ?? existing.escalationPathOverride,
    updatedAt: new Date().toISOString(),
    updatedBy: actor.name,
    updatedRole: actor.role,
  };

  const validation = validatePolicyUpdate(tenantId, candidate);
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  const changes: Array<{ field: string; oldValue: string; newValue: string }> = [];
  if (candidate.autoApproveConfidenceThreshold !== existing.autoApproveConfidenceThreshold) {
    changes.push({
      field: 'Auto-Approve Threshold',
      oldValue: `${existing.autoApproveConfidenceThreshold}%`,
      newValue: `${candidate.autoApproveConfidenceThreshold}%`,
    });
  }
  if (candidate.riskCeiling !== existing.riskCeiling) {
    changes.push({
      field: 'Risk Ceiling',
      oldValue: existing.riskCeiling,
      newValue: candidate.riskCeiling,
    });
  }
  if (candidate.escalationPathOverride !== existing.escalationPathOverride) {
    changes.push({
      field: 'Escalation Path',
      oldValue: ESCALATION_OVERRIDE_LABELS[existing.escalationPathOverride],
      newValue: ESCALATION_OVERRIDE_LABELS[candidate.escalationPathOverride],
    });
  }

  if (changes.length === 0) {
    return { ok: true, updatedPolicy: existing };
  }

  const nextPolicies = policies.map((p) => (p.id === policyId ? candidate : p));
  memoryPoliciesByTenant.set(tenantId, nextPolicies);
  if (typeof window !== 'undefined') {
    if (!auth?.currentUser) {
      try {
        window.localStorage.setItem(`${POLICIES_STORAGE_PREFIX}${tenantId}`, JSON.stringify(nextPolicies));
      } catch {
        // ignore
      }
    }
    window.dispatchEvent(
      new CustomEvent(DECISION_POLICIES_UPDATED_EVENT, { detail: { tenantId, policies: nextPolicies } })
    );
  }
  if (auth?.currentUser && db) {
    const policyDocId = scopedDocId(tenantId, candidate.id);
    void setDoc(
      doc(db, 'decision_policies', policyDocId),
      toFirestorePolicyDoc(tenantId, candidate),
      { merge: true }
    ).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `decision_policies/${policyDocId}`);
    });
  }

  const summary = changes.map((c) => `${c.field}: ${c.oldValue} → ${c.newValue}`).join(' · ');

  const auditEntry = await createAuditLogEntry(
    tenantId,
    {
      id: `usr-${actor.role}`,
      name: actor.name,
      email: actor.email,
      role: actor.role,
      mfaAuthenticated: true,
    },
    'decision_policy_updated',
    'system_policy',
    `Updated Decision Policy: ${candidate.sopTitle}`,
    {
      type: 'Decision Engine Policy',
      id: candidate.id,
      name: candidate.sopTitle,
      layer: candidate.monitoringLayer,
      tenantId,
    },
    'decision_engine',
    candidate.riskCeiling === 'high' ? 'high' : 'medium',
    `${summary}${linkedSimulationId ? ` (Validated by Simulation ${linkedSimulationId})` : ''}`,
    {
      sopId: candidate.sopId,
      changes,
      linkedSimulationId: linkedSimulationId || null,
    },
    {
      autoApproveConfidenceThreshold: existing.autoApproveConfidenceThreshold,
      riskCeiling: existing.riskCeiling,
      escalationPathOverride: existing.escalationPathOverride,
    },
    {
      autoApproveConfidenceThreshold: candidate.autoApproveConfidenceThreshold,
      riskCeiling: candidate.riskCeiling,
      escalationPathOverride: candidate.escalationPathOverride,
    }
  );

  const changeEntry: PolicyChangeLogEntry = {
    id: `pchg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    tenantId,
    policyId: candidate.id,
    sopId: candidate.sopId,
    sopTitle: candidate.sopTitle,
    actorName: actor.name,
    actorEmail: actor.email,
    actorRole: actor.role,
    timestamp: candidate.updatedAt,
    summary,
    changes,
    linkedSimulationId,
    auditLogId: auditEntry.id,
  };

  const prevLog = loadPolicyChangeLog(tenantId);
  savePolicyChangeLog(tenantId, [changeEntry, ...prevLog], changeEntry);

  return { ok: true, updatedPolicy: candidate, changeEntry };
}

const RISK_ORDER: Record<'low' | 'medium' | 'high', number> = {
  low: 1,
  medium: 2,
  high: 3,
};

function resolveEscalationTargetName(tenantId: string, override: DecisionEscalationOverride): string {
  const onCallState = loadOnCallState(tenantId);
  const res = resolveOnCallAt(onCallState.schedule, Date.now());
  if (override === 'on_call_primary') return `${res.primary.name} (Primary On-Call)`;
  if (override === 'on_call_secondary') return `${res.secondary.name} (Secondary On-Call)`;
  if (override === 'incident_commander') return `${res.manager.name} (Incident Commander)`;
  return ESCALATION_OVERRIDE_LABELS[override];
}

export function evaluateSignalDecision(params: {
  tenantId: string;
  title: string;
  service: string;
  summary?: string;
  severity: IncidentSeverity;
  provider?: WebhookProvider | string;
  layer?: string;
  matchedSopId?: string;
  matchedSopTitle?: string;
  confidencePercent: number;
  blastRadiusRisk: 'low' | 'medium' | 'high';
  explicitOutcomeHint?: 'dismissed' | 'promoted';
  policies?: DecisionPolicy[];
  overridePolicy?: Partial<Pick<DecisionPolicy, 'autoApproveConfidenceThreshold' | 'riskCeiling' | 'escalationPathOverride'>>;
  aiModels?: AIGovernanceModel[];
}): DecisionEvaluationResult {
  const {
    tenantId,
    title,
    service,
    severity,
    layer,
    matchedSopId,
    matchedSopTitle,
    confidencePercent,
    blastRadiusRisk,
    explicitOutcomeHint,
    overridePolicy,
  } = params;

  const activePolicies = params.policies || loadDecisionPolicies(tenantId);
  const basePolicy = findMatchingDecisionPolicy(activePolicies, {
    sopId: matchedSopId,
    sopTitle: matchedSopTitle,
    title,
    service,
    layer,
  });

  const policy: DecisionPolicy = overridePolicy
    ? {
        ...basePolicy,
        autoApproveConfidenceThreshold:
          overridePolicy.autoApproveConfidenceThreshold ?? basePolicy.autoApproveConfidenceThreshold,
        riskCeiling: overridePolicy.riskCeiling ?? basePolicy.riskCeiling,
        escalationPathOverride:
          overridePolicy.escalationPathOverride ?? basePolicy.escalationPathOverride,
      }
    : basePolicy;

  const models = params.aiModels || loadPersistedAIModels(tenantId);
  const linkedModel = policy.linkedAiModelId
    ? models.find((m) => m.id === policy.linkedAiModelId)
    : undefined;
  const blockedByKillSwitch = Boolean(linkedModel?.killSwitchActive);

  const escalationTarget = resolveEscalationTargetName(tenantId, policy.escalationPathOverride);
  const riskAllowed = RISK_ORDER[blastRadiusRisk] <= RISK_ORDER[policy.riskCeiling];
  const confidenceMet = confidencePercent >= policy.autoApproveConfidenceThreshold;

  const stepsEvaluated: DecisionGateStep[] = [
    {
      gate: 'AI Governance Kill-Switch',
      passed: !blockedByKillSwitch,
      detail: blockedByKillSwitch
        ? `Kill-switch active on ${linkedModel?.name} — autonomous execution suspended`
        : linkedModel
        ? `${linkedModel.name} healthy (${linkedModel.qualityScore}/100 quality)`
        : 'Deterministic playbook policy active',
    },
    {
      gate: 'Confidence Threshold',
      passed: confidenceMet,
      detail: `${confidencePercent}% observed vs ${policy.autoApproveConfidenceThreshold}% required for "${policy.sopTitle}"`,
    },
    {
      gate: 'Blast-Radius Risk Ceiling',
      passed: riskAllowed,
      detail: `${blastRadiusRisk.toUpperCase()} blast radius vs policy ceiling "${policy.riskCeiling.toUpperCase()}"`,
    },
    {
      gate: 'False-Positive / Suppression Check',
      passed: explicitOutcomeHint !== 'dismissed' && !(severity === 'info' && confidencePercent < 55),
      detail:
        explicitOutcomeHint === 'dismissed'
          ? 'Alert marked benign / dismissed by triage filter'
          : severity === 'info' && confidencePercent < 55
          ? 'Low-confidence informational signal suppressed as noise'
          : 'Signal verified actionable',
    },
  ];

  let outcome: DecisionOutputBucket;
  let reason: string;
  let ruleApplied: string;

  if (explicitOutcomeHint === 'dismissed' || (severity === 'info' && confidencePercent < 55)) {
    outcome = 'dismissed';
    reason =
      explicitOutcomeHint === 'dismissed'
        ? `Dismissed as false positive/non-actionable by operator rule.`
        : `Low-confidence (${confidencePercent}%) informational noise suppressed automatically.`;
    ruleApplied = 'Noise Suppression & Dismissal';
  } else if (blockedByKillSwitch) {
    outcome = 'escalated';
    reason = `Auto-remediation blocked by active kill-switch on ${linkedModel?.name}; escalated to ${escalationTarget}.`;
    ruleApplied = 'AI Governance Kill-Switch Override';
  } else if (confidenceMet && riskAllowed) {
    outcome = 'auto_approved';
    reason = `Matched "${policy.sopTitle}" at ${confidencePercent}% confidence (≥ ${policy.autoApproveConfidenceThreshold}%) within "${policy.riskCeiling}" risk ceiling.`;
    ruleApplied = `${policy.sopTitle} (Threshold ≥ ${policy.autoApproveConfidenceThreshold}%)`;
  } else if (
    severity === 'disaster' ||
    (!riskAllowed && policy.escalationPathOverride !== 'approver_queue') ||
    confidencePercent < 68
  ) {
    outcome = 'escalated';
    const cause = !riskAllowed
      ? `risk "${blastRadiusRisk}" exceeds "${policy.riskCeiling}" ceiling`
      : `confidence ${confidencePercent}% below ${policy.autoApproveConfidenceThreshold}%`;
    reason = `${severity.toUpperCase()} alert where ${cause}; routed directly to ${escalationTarget}.`;
    ruleApplied = `Escalation Override (${ESCALATION_OVERRIDE_LABELS[policy.escalationPathOverride]})`;
  } else {
    outcome = 'pending_approval';
    const failedCriteria: string[] = [];
    if (!confidenceMet) {
      failedCriteria.push(`confidence ${confidencePercent}% < policy threshold ${policy.autoApproveConfidenceThreshold}%`);
    }
    if (!riskAllowed) {
      failedCriteria.push(`risk "${blastRadiusRisk}" > ceiling "${policy.riskCeiling}"`);
    }
    reason = `Held in Approval Gate because ${failedCriteria.join(' and ')}; queued for ${escalationTarget}.`;
    ruleApplied = `Approval Gate (${policy.sopTitle})`;
  }

  return {
    outcome,
    matchedPolicy: policy,
    matchedSopId: matchedSopId || policy.sopId,
    matchedSopTitle: matchedSopTitle || policy.sopTitle,
    confidencePercent,
    riskLevel: blastRadiusRisk,
    reason,
    escalationTarget,
    blockedByKillSwitch,
    killSwitchModelName: linkedModel?.name,
    ruleApplied,
    stepsEvaluated,
  };
}

export function inferSourceProvider(input: {
  provider?: string;
  source?: string;
  cluster?: string;
  title?: string;
  layer?: string;
  service?: string;
}): LiveFlowInputSource {
  const raw = `${input.provider || ''} ${input.source || ''} ${input.cluster || ''} ${input.title || ''} ${input.service || ''}`.toLowerCase();
  if (raw.includes('pagerduty')) return 'pagerduty';
  if (raw.includes('prometheus') || raw.includes('alertmanager') || raw.includes('kubepod') || raw.includes('k8s') || raw.includes('eks')) {
    return 'prometheus';
  }
  if (raw.includes('datadog') || raw.includes('kafka') || raw.includes('apm')) return 'datadog';
  if (raw.includes('cloudwatch') || raw.includes('sns') || raw.includes('aws') || raw.includes('alb') || raw.includes('rds')) {
    return 'cloudwatch';
  }
  if (raw.includes('zabbix') || raw.includes('snmp') || raw.includes('nexus') || raw.includes('bgp') || raw.includes('cisco')) {
    return 'zabbix';
  }
  if (raw.includes('vcenter') || raw.includes('vmware') || raw.includes('esxi') || raw.includes('vsphere') || raw.includes('nyc-dc1')) {
    return 'vcenter';
  }
  if ((input.layer || '').toLowerCase().includes('network')) return 'zabbix';
  if ((input.layer || '').toLowerCase().includes('compute')) return 'vcenter';
  return 'pagerduty';
}

function getSourceLabel(src: LiveFlowInputSource): string {
  return LIVE_FLOW_INPUT_SOURCES.find((s) => s.id === src)?.label || src;
}

function queueFlowAnimationEvent(ev: QueuedFlowAnimationEvent): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.sessionStorage.getItem(ANIMATION_QUEUE_KEY);
    const existing: QueuedFlowAnimationEvent[] = raw ? JSON.parse(raw) : [];
    const cutoff = Date.now() - 120_000;
    const next = [ev, ...existing.filter((x) => x.timestampMs > cutoff && x.alertId !== ev.alertId)].slice(0, 6);
    window.sessionStorage.setItem(ANIMATION_QUEUE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(DECISION_SIGNAL_ROUTED_EVENT, { detail: ev }));
}

export function consumeRecentFlowAnimations(tenantId: string): QueuedFlowAnimationEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(ANIMATION_QUEUE_KEY);
    if (!raw) return [];
    const parsed: QueuedFlowAnimationEvent[] = JSON.parse(raw);
    const cutoff = Date.now() - 45_000;
    const matching = parsed.filter((x) => x.tenantId === tenantId && x.timestampMs > cutoff);
    const remaining = parsed.filter((x) => x.tenantId !== tenantId && x.timestampMs > cutoff);
    window.sessionStorage.setItem(ANIMATION_QUEUE_KEY, JSON.stringify(remaining));
    return matching;
  } catch {
    return [];
  }
}

/**
 * Evaluates a newly ingested Live Webhook Alert through the active Decision Engine
 * policies, creates the corresponding RemediationAction / CorrelatedIncident state,
 * and broadcasts the live signal packet so Live Flow animates end-to-end.
 */
export function routeLiveWebhookAlertWithEngine(
  tenantId: string,
  alert: LiveWebhookAlertRecord
): {
  enrichedAlert: LiveWebhookAlertRecord;
  evaluation: DecisionEvaluationResult;
  remediationAction?: RemediationAction;
} {
  const evaluation = evaluateSignalDecision({
    tenantId,
    title: alert.title,
    service: alert.service,
    summary: alert.rawSummary,
    severity: alert.severity,
    provider: alert.provider,
    layer: alert.layer,
    matchedSopId: alert.analysis.matchedSopId,
    matchedSopTitle: alert.analysis.matchedSopTitle,
    confidencePercent: alert.analysis.confidencePercent,
    blastRadiusRisk: alert.analysis.blastRadiusRisk,
  });

  const nextAlertStatus =
    evaluation.outcome === 'auto_approved'
      ? 'promoted'
      : evaluation.outcome === 'dismissed'
      ? 'dismissed'
      : 'shadow_analyzed';

  const enrichedAlert: LiveWebhookAlertRecord = {
    ...alert,
    status: nextAlertStatus,
    shadowMode: evaluation.outcome !== 'auto_approved',
    decisionRouting: {
      outcome: evaluation.outcome,
      policyId: evaluation.matchedPolicy.id,
      thresholdUsed: evaluation.matchedPolicy.autoApproveConfidenceThreshold,
      riskCeilingUsed: evaluation.matchedPolicy.riskCeiling,
      reason: evaluation.reason,
      escalationTarget: evaluation.escalationTarget,
      routedAt: new Date().toISOString(),
    },
  };

  // Update server webhook status if auto-approved or dismissed so API agrees
  if (nextAlertStatus !== 'shadow_analyzed') {
    void fetch(`/api/webhooks/alerts/${encodeURIComponent(alert.id)}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextAlertStatus }),
    }).catch(() => {});
  }

  // Create corresponding real RemediationAction in persisted remediation runs
  const onCallOwner = getAssignedEngineerForNewIncident(tenantId, alert.severity);
  const liveIncId = `WH-${alert.id.slice(-5).toUpperCase()}`;
  let remediationAction: RemediationAction | undefined;

  if (evaluation.outcome === 'auto_approved' || evaluation.outcome === 'pending_approval') {
    const isAuto = evaluation.outcome === 'auto_approved';
    const remId = `REM-DE-${alert.id.slice(-5).toUpperCase()}`;
    remediationAction = {
      id: remId,
      tenantId,
      runbookId: evaluation.matchedSopId,
      runbookName: evaluation.matchedSopTitle,
      targetLayer: liveAlertToCorrelatedIncident(enrichedAlert).layer,
      riskLevel: evaluation.riskLevel,
      status: isAuto ? 'succeeded' : 'pending_approval',
      linkedIncidentId: liveIncId,
      linkedIncidentTitle: alert.title,
      targetResource: alert.service,
      triggeredBy: {
        name: 'Healix Decision Engine',
        email: 'decision-engine@healix.internal',
        role: 'super_admin',
      },
      triggeredAt: alert.receivedAt,
      triggeredTimestamp: Date.parse(alert.receivedAt) || Date.now(),
      ...(isAuto
        ? {
            approvedBy: {
              name: `Decision Engine Policy (${evaluation.matchedPolicy.autoApproveConfidenceThreshold}% threshold)`,
              email: 'policy-engine@healix.internal',
              role: 'tenant_admin',
            },
            approvedAt: new Date().toISOString(),
            completedAt: new Date().toISOString(),
            durationSeconds: Math.max(12, Math.round((alert.analysis.estimatedMttrSavedMin * 60) / 15)),
            mttrSavedSeconds: alert.analysis.estimatedMttrSavedMin * 60,
          }
        : {}),
      outcomeSummary: evaluation.reason,
      autoApproved: isAuto,
      rollbackAvailable: true,
      steps: alert.analysis.proposedActions.map((stepText, idx) => ({
        stepNumber: idx + 1,
        action: stepText,
        validation: 'Verify service health & latency stabilize within SLA',
        risk: evaluation.riskLevel,
        status: isAuto ? 'completed' : 'pending',
      })),
      logs: [
        `[${new Date().toISOString().slice(11, 19)}] Decision Engine evaluated ${alert.provider.toUpperCase()} signal for ${alert.service}.`,
        `[${new Date().toISOString().slice(11, 19)}] Outcome: ${evaluation.outcome.toUpperCase()} — ${evaluation.reason}`,
      ],
    };

    const existingRuns = loadPersistedRemediationRuns() || INITIAL_REMEDIATION_ACTIONS;
    const deduped = [remediationAction, ...existingRuns.filter((r) => r.id !== remId)];
    savePersistedRemediationRuns(deduped);
  }

  // Sync correlated incident status so Incidents & Correlation and Status Page reflect Decision Engine routing
  const existingCorr = loadSharedCorrelationIncidents(tenantId) || INITIAL_CORRELATED_INCIDENTS;
  const baseCorr = liveAlertToCorrelatedIncident(enrichedAlert);
  const corrStatus: CorrelatedIncident['status'] =
    evaluation.outcome === 'auto_approved' || evaluation.outcome === 'dismissed'
      ? 'auto-resolved'
      : evaluation.outcome === 'escalated'
      ? 'escalated'
      : 'investigating';

  const syncedCorr: CorrelatedIncident = {
    ...baseCorr,
    id: liveIncId,
    status: corrStatus,
    assignedEngineer: evaluation.outcome === 'escalated' ? onCallOwner : baseCorr.assignedEngineer,
    impactSummary: evaluation.reason,
    isSeeded: false,
  };

  saveSharedCorrelationIncidents(tenantId, [
    syncedCorr,
    ...existingCorr.filter((c) => c.id !== liveIncId && c.id !== alert.id),
  ]);

  // Queue animated packet for Decision Engine -> Live Flow
  const srcProvider = inferSourceProvider({ provider: alert.provider, service: alert.service, layer: alert.layer });
  queueFlowAnimationEvent({
    alertId: alert.id,
    tenantId,
    sourceProvider: srcProvider,
    sourceLabel: getSourceLabel(srcProvider),
    title: alert.title,
    service: alert.service,
    matchedSopTitle: evaluation.matchedSopTitle,
    confidencePercent: evaluation.confidencePercent,
    riskLevel: evaluation.riskLevel,
    outputBucket: evaluation.outcome,
    reason: evaluation.reason,
    timestampMs: Date.now(),
  });

  return { enrichedAlert, evaluation, remediationAction };
}

export function getTimeRangeBounds(
  range: DecisionTimeRange,
  customStartIso?: string,
  customEndIso?: string,
  nowMs: number = Date.now()
): { startMs: number; endMs: number } {
  if (range === '24h') return { startMs: nowMs - 24 * 3600_000, endMs: nowMs };
  if (range === '7d') return { startMs: nowMs - 7 * 86_400_000, endMs: nowMs };
  if (range === '30d') return { startMs: nowMs - 30 * 86_400_000, endMs: nowMs };
  const s = customStartIso ? Date.parse(customStartIso) : NaN;
  const e = customEndIso ? Date.parse(`${customEndIso}T23:59:59.999Z`) : NaN;
  const startMs = Number.isFinite(s) ? s : nowMs - 7 * 86_400_000;
  const endMs = Number.isFinite(e) ? e : nowMs;
  return { startMs: Math.min(startMs, endMs), endMs: Math.max(startMs, endMs) };
}

/**
 * Collects unified, real-state-backed Decision Signals from Live Webhook Alerts,
 * Correlated Incidents, Overview Incidents, Remediation Actions, and Audit Logs.
 */
export function collectDecisionPipelineState(params: {
  tenantId: string;
  range: DecisionTimeRange;
  customStart?: string;
  customEnd?: string;
  filters?: {
    sopId?: string;
    sourceProvider?: LiveFlowInputSource | 'all';
    teamOrOwner?: string;
  };
  nowMs?: number;
}): {
  signals: DecisionSignalItem[];
  inputCounts: Record<LiveFlowInputSource, number>;
  outputCounts: Record<DecisionOutputBucket, number>;
  decisionsLastHour: number;
  scorecard: DecisionScorecardMetrics;
  activeKillSwitchCount: number;
  policies: DecisionPolicy[];
} {
  const nowMs = params.nowMs ?? Date.now();
  const { tenantId, range, customStart, customEnd, filters } = params;
  const { startMs, endMs } = getTimeRangeBounds(range, customStart, customEnd, nowMs);

  const policies = loadDecisionPolicies(tenantId);
  const aiModels = loadPersistedAIModels(tenantId);
  const activeKillSwitchCount = aiModels.filter((m) => m.killSwitchActive).length;
  const liveAlerts = getLocalLiveWebhookAlerts(tenantId);
  const corrIncidents = loadSharedCorrelationIncidents(tenantId) || INITIAL_CORRELATED_INCIDENTS;
  const overviewIncidents = loadSharedOverviewIncidents(tenantId) || INITIAL_INCIDENTS;
  const remediations = loadPersistedRemediationRuns() || INITIAL_REMEDIATION_ACTIONS;
  const auditLogs = getStoredAuditLogs(tenantId);

  const remByIncidentId = new Map<string, RemediationAction>();
  for (const rem of remediations) {
    if (rem.linkedIncidentId && !remByIncidentId.has(rem.linkedIncidentId)) {
      remByIncidentId.set(rem.linkedIncidentId, rem);
    }
  }

  const rejectedResourceIds = new Set(
    auditLogs
      .filter((a) => a.action === 'remediation_rejected' || a.status === 'denied')
      .map((a) => a.affectedResource?.id)
      .filter(Boolean)
  );

  const itemsMap = new Map<string, DecisionSignalItem>();

  // 1. Live Webhook Alerts (highest precedence; includes real Decision Engine routing decisions)
  for (const alert of liveAlerts) {
    const ts = Date.parse(alert.receivedAt) || nowMs;
    const srcProvider = inferSourceProvider({
      provider: alert.provider,
      service: alert.service,
      layer: alert.layer,
      title: alert.title,
    });
    const policy = findMatchingDecisionPolicy(policies, {
      sopId: alert.analysis.matchedSopId,
      sopTitle: alert.analysis.matchedSopTitle,
      title: alert.title,
      service: alert.service,
      layer: alert.layer,
    });
    const liveIncId = `WH-${alert.id.slice(-5).toUpperCase()}`;
    const linkedRem = remByIncidentId.get(liveIncId) || remByIncidentId.get(alert.id);

    const routedOutcome: DecisionOutputBucket =
      alert.status === 'dismissed'
        ? 'dismissed'
        : alert.decisionRouting?.outcome ||
          (alert.status === 'promoted'
            ? 'auto_approved'
            : evaluateSignalDecision({
                tenantId,
                title: alert.title,
                service: alert.service,
                severity: alert.severity,
                provider: alert.provider,
                layer: alert.layer,
                matchedSopId: alert.analysis.matchedSopId,
                matchedSopTitle: alert.analysis.matchedSopTitle,
                confidencePercent: alert.analysis.confidencePercent,
                blastRadiusRisk: alert.analysis.blastRadiusRisk,
                policies,
                aiModels,
              }).outcome);

    const est = estimateIncidentCost(
      {
        id: alert.id,
        severity: alert.severity,
        detectedTimestamp: ts,
        status: routedOutcome === 'auto_approved' ? 'auto-resolved' : 'investigating',
        mttrSavedSeconds: alert.analysis.estimatedMttrSavedMin * 60,
      },
      tenantId,
      nowMs
    );

    const isDismissed = routedOutcome === 'dismissed';
    const wasRolledBack = linkedRem?.status === 'rolled_back' || linkedRem?.status === 'failed';
    const wasOverridden = Boolean(wasRolledBack || isDismissed || (linkedRem && rejectedResourceIds.has(linkedRem.id)));

    itemsMap.set(liveIncId, {
      id: alert.id,
      sourceProvider: srcProvider,
      sourceLabel: getSourceLabel(srcProvider),
      title: alert.title,
      service: alert.service,
      severity: alert.severity,
      layer: alert.layer,
      detectedAt: alert.receivedAt,
      detectedTimestamp: ts,
      matchedSopId: policy.sopId,
      matchedSopTitle: alert.analysis.matchedSopTitle || policy.sopTitle,
      confidencePercent: alert.analysis.confidencePercent,
      riskLevel: alert.analysis.blastRadiusRisk,
      outputBucket: routedOutcome,
      outputReason:
        alert.decisionRouting?.reason ||
        `Matched "${policy.sopTitle}" (${alert.analysis.confidencePercent}% confidence).`,
      escalationTarget:
        alert.decisionRouting?.escalationTarget ||
        resolveEscalationTargetName(tenantId, policy.escalationPathOverride),
      mttrSavedMin: routedOutcome === 'auto_approved' ? alert.analysis.estimatedMttrSavedMin : 0,
      estimatedCostSavedUSD: routedOutcome === 'auto_approved' ? est.totalUSD : 0,
      remediationId: linkedRem?.id,
      remediationStatus: linkedRem?.status,
      correlatedIncidentId: liveIncId,
      assignedEngineerName: linkedRem?.triggeredBy?.name || 'Healix Decision Engine',
      isLiveWebhook: true,
      isSeeded: false,
      wasOverridden,
      wasRolledBack,
      isFalsePositive: isDismissed,
    });
  }

  // 2. Correlated Incidents
  for (const inc of corrIncidents) {
    if (itemsMap.has(inc.id)) continue;
    const linkedRem = remByIncidentId.get(inc.id);
    const srcProvider = inferSourceProvider({
      source: inc.rawAlertsSample?.[0]?.source,
      cluster: inc.cluster,
      title: inc.title,
      layer: inc.layer,
      service: inc.affectedServices?.[0],
    });
    const policy = findMatchingDecisionPolicy(policies, {
      sopId: inc.suggestedRunbook?.id || inc.awsLifecycle?.sopSelection?.sopId,
      sopTitle: inc.suggestedRunbook?.name || inc.awsLifecycle?.sopSelection?.sopTitle,
      title: inc.title,
      service: inc.affectedServices?.[0],
      layer: inc.layer,
    });

    const confidence =
      inc.patternMatch?.confidencePercent ||
      inc.awsLifecycle?.sopSelection?.matchingConfidence ||
      inc.suggestedRunbook?.successRatePercent ||
      88;

    const riskLevel: 'low' | 'medium' | 'high' =
      inc.suggestedRunbook?.tier === 'supervised_l2' || inc.severity === 'disaster'
        ? 'high'
        : inc.severity === 'critical'
        ? 'medium'
        : 'low';

    let outputBucket: DecisionOutputBucket;
    if (inc.status === 'auto-resolved') {
      outputBucket = inc.impactSummary?.toLowerCase().includes('dismiss') ? 'dismissed' : 'auto_approved';
    } else if (inc.status === 'escalated') {
      outputBucket = 'escalated';
    } else if (linkedRem?.status === 'pending_approval') {
      outputBucket = 'pending_approval';
    } else if (linkedRem?.status === 'succeeded' || linkedRem?.status === 'running') {
      outputBucket = linkedRem.autoApproved ? 'auto_approved' : 'pending_approval';
    } else {
      outputBucket = inc.status === 'investigating' ? 'pending_approval' : 'escalated';
    }

    const est = estimateIncidentCost(inc, tenantId, nowMs);
    const mttrSavedMin =
      outputBucket === 'auto_approved'
        ? Math.max(8, Math.round((inc.awsLifecycle?.verification?.mttrSeconds || 1680) / 60))
        : 0;
    const wasRolledBack = linkedRem?.status === 'rolled_back' || linkedRem?.status === 'failed';
    const isFalsePositive = outputBucket === 'dismissed';
    const wasOverridden = Boolean(wasRolledBack || isFalsePositive || (linkedRem && rejectedResourceIds.has(linkedRem.id)));

    itemsMap.set(inc.id, {
      id: inc.id,
      sourceProvider: srcProvider,
      sourceLabel: getSourceLabel(srcProvider),
      title: inc.title,
      service: inc.affectedServices?.[0] || inc.cluster,
      severity: inc.severity,
      layer: inc.layer,
      detectedAt: inc.detectedAt,
      detectedTimestamp: inc.detectedTimestamp || nowMs - 3600_000,
      matchedSopId: policy.sopId,
      matchedSopTitle: inc.suggestedRunbook?.name || policy.sopTitle,
      confidencePercent: Math.round(confidence),
      riskLevel,
      outputBucket,
      outputReason: inc.impactSummary || inc.rootCauseSummary || `Matched ${policy.sopTitle}.`,
      escalationTarget: inc.assignedEngineer?.name || resolveEscalationTargetName(tenantId, policy.escalationPathOverride),
      mttrSavedMin,
      estimatedCostSavedUSD: outputBucket === 'auto_approved' ? est.totalUSD : 0,
      remediationId: linkedRem?.id,
      remediationStatus: linkedRem?.status,
      correlatedIncidentId: inc.id,
      assignedEngineerName: inc.assignedEngineer?.name,
      isLiveWebhook: inc.id.startsWith('WH-') || inc.id.startsWith('wh-'),
      isSeeded: Boolean(inc.isSeeded),
      wasOverridden,
      wasRolledBack,
      isFalsePositive,
    });
  }

  // 3. Overview Incidents & Unlinked Remediations so real operations counts reflect fully
  for (const ov of overviewIncidents) {
    if (itemsMap.has(ov.id)) continue;
    const linkedRem = remByIncidentId.get(ov.id);
    const srcProvider = inferSourceProvider({
      cluster: ov.cluster,
      title: ov.title,
      layer: ov.layer,
      service: ov.service,
    });
    const policy = findMatchingDecisionPolicy(policies, {
      sopId: linkedRem?.runbookId,
      sopTitle: linkedRem?.runbookName,
      title: ov.title,
      service: ov.service,
      layer: ov.layer,
    });

    const outputBucket: DecisionOutputBucket =
      ov.status === 'healed' || ov.status === 'auto_healing'
        ? 'auto_approved'
        : ov.status === 'pending_approval'
        ? 'pending_approval'
        : 'escalated';

    const est = estimateIncidentCost(ov, tenantId, nowMs);
    const mttrSavedMin = outputBucket === 'auto_approved' ? 24 : 0;
    const wasRolledBack = linkedRem?.status === 'rolled_back' || linkedRem?.status === 'failed';

    itemsMap.set(ov.id, {
      id: ov.id,
      sourceProvider: srcProvider,
      sourceLabel: getSourceLabel(srcProvider),
      title: ov.title,
      service: ov.service,
      severity: ov.severity,
      layer: ov.layer,
      detectedAt: ov.detectedAt,
      detectedTimestamp: ov.detectedTimestamp || nowMs - 7200_000,
      matchedSopId: policy.sopId,
      matchedSopTitle: linkedRem?.runbookName || policy.sopTitle,
      confidencePercent: outputBucket === 'auto_approved' ? 93 : 86,
      riskLevel: ov.riskLevel || 'medium',
      outputBucket,
      outputReason: ov.actionTaken || ov.remediationPlan || `Evaluated via ${policy.sopTitle}`,
      escalationTarget: ov.assignedEngineer?.name || resolveEscalationTargetName(tenantId, policy.escalationPathOverride),
      mttrSavedMin,
      estimatedCostSavedUSD: outputBucket === 'auto_approved' ? est.totalUSD : 0,
      remediationId: linkedRem?.id,
      remediationStatus: linkedRem?.status,
      correlatedIncidentId: undefined,
      assignedEngineerName: ov.assignedEngineer?.name,
      isLiveWebhook: false,
      isSeeded: Boolean(ov.isSeeded),
      wasOverridden: Boolean(wasRolledBack),
      wasRolledBack,
      isFalsePositive: false,
    });
  }

  // Also include unlinked Remediations (e.g., rolled_back / rejected actions) for accurate accuracy/override metrics
  for (const rem of remediations) {
    if (rem.linkedIncidentId && itemsMap.has(rem.linkedIncidentId)) continue;
    if (itemsMap.has(rem.id)) continue;
    const srcProvider = inferSourceProvider({
      title: rem.runbookName,
      layer: rem.targetLayer,
      service: rem.targetResource,
    });
    const policy = findMatchingDecisionPolicy(policies, {
      sopId: rem.runbookId,
      sopTitle: rem.runbookName,
      title: rem.linkedIncidentTitle || rem.runbookName,
      layer: rem.targetLayer,
    });

    const outputBucket: DecisionOutputBucket =
      rem.status === 'succeeded' || rem.status === 'running'
        ? rem.autoApproved
          ? 'auto_approved'
          : 'pending_approval'
        : rem.status === 'pending_approval'
        ? 'pending_approval'
        : rem.status === 'rolled_back' || rem.status === 'failed'
        ? 'escalated'
        : 'dismissed';

    const wasRolledBack = rem.status === 'rolled_back' || rem.status === 'failed';
    const wasOverridden = Boolean(wasRolledBack || rejectedResourceIds.has(rem.id));

    itemsMap.set(rem.id, {
      id: rem.id,
      sourceProvider: srcProvider,
      sourceLabel: getSourceLabel(srcProvider),
      title: rem.linkedIncidentTitle || rem.runbookName,
      service: rem.targetResource,
      severity: rem.riskLevel === 'high' ? 'critical' : 'warning',
      layer: rem.targetLayer,
      detectedAt: rem.triggeredAt,
      detectedTimestamp: rem.triggeredTimestamp || nowMs - 10_800_000,
      matchedSopId: policy.sopId,
      matchedSopTitle: rem.runbookName,
      confidencePercent: wasRolledBack ? 78 : 91,
      riskLevel: rem.riskLevel,
      outputBucket,
      outputReason: rem.outcomeSummary || `Remediation ${rem.status.replace('_', ' ')}`,
      escalationTarget: rem.approvedBy?.name || rem.triggeredBy?.name || 'On-Call SRE',
      mttrSavedMin: rem.status === 'succeeded' ? Math.max(10, Math.round((rem.mttrSavedSeconds || 1200) / 60)) : 0,
      estimatedCostSavedUSD: rem.status === 'succeeded' ? 420 : 0,
      remediationId: rem.id,
      remediationStatus: rem.status,
      assignedEngineerName: rem.triggeredBy?.name,
      isLiveWebhook: rem.id.startsWith('REM-DE-'),
      isSeeded: true,
      wasOverridden,
      wasRolledBack,
      isFalsePositive: false,
    });
  }

  // Filter by time window and optional Scorecard filters
  const allSignals = Array.from(itemsMap.values()).sort((a, b) => b.detectedTimestamp - a.detectedTimestamp);

  const inRangeSignals = allSignals.filter(
    (s) => s.detectedTimestamp >= startMs && s.detectedTimestamp <= endMs
  );

  const filteredSignals = inRangeSignals.filter((s) => {
    if (filters?.sopId && filters.sopId !== 'all' && s.matchedSopId !== filters.sopId) return false;
    if (filters?.sourceProvider && filters.sourceProvider !== 'all' && s.sourceProvider !== filters.sourceProvider) {
      return false;
    }
    if (
      filters?.teamOrOwner &&
      filters.teamOrOwner !== 'all' &&
      (s.assignedEngineerName || '').toLowerCase() !== filters.teamOrOwner.toLowerCase()
    ) {
      return false;
    }
    return true;
  });

  const inputCounts: Record<LiveFlowInputSource, number> = {
    pagerduty: 0,
    prometheus: 0,
    datadog: 0,
    cloudwatch: 0,
    zabbix: 0,
    vcenter: 0,
  };
  const outputCounts: Record<DecisionOutputBucket, number> = {
    auto_approved: 0,
    pending_approval: 0,
    escalated: 0,
    dismissed: 0,
  };

  let decisionsLastHour = 0;
  for (const sig of inRangeSignals) {
    inputCounts[sig.sourceProvider] = (inputCounts[sig.sourceProvider] || 0) + 1;
    outputCounts[sig.outputBucket] = (outputCounts[sig.outputBucket] || 0) + 1;
    if (nowMs - sig.detectedTimestamp <= 3600_000) {
      decisionsLastHour++;
    }
  }

  const scorecard = computeScorecardMetrics(filteredSignals, auditLogs, aiModels, range, startMs, endMs);

  return {
    signals: filteredSignals,
    inputCounts,
    outputCounts,
    decisionsLastHour,
    scorecard,
    activeKillSwitchCount,
    policies,
  };
}

function computeScorecardMetrics(
  signals: DecisionSignalItem[],
  auditLogs: AuditLogEntry[],
  aiModels: AIGovernanceModel[],
  range: DecisionTimeRange,
  startMs: number,
  endMs: number
): DecisionScorecardMetrics {
  const totalDecisions = signals.length;
  const autoApproved = signals.filter((s) => s.outputBucket === 'auto_approved');
  const pendingApproval = signals.filter((s) => s.outputBucket === 'pending_approval');
  const escalated = signals.filter((s) => s.outputBucket === 'escalated');
  const dismissed = signals.filter((s) => s.outputBucket === 'dismissed');

  const rolledBackOrFailedAuto = autoApproved.filter((s) => s.wasRolledBack || s.wasOverridden).length;
  const decisionAccuracyPercent =
    autoApproved.length > 0
      ? Math.round(((autoApproved.length - rolledBackOrFailedAuto) / autoApproved.length) * 1000) / 10
      : totalDecisions > 0
      ? 100
      : 0;

  const rejectedAuditCount = auditLogs.filter(
    (a) =>
      a.action === 'remediation_rejected' &&
      (a.timestampMs || Date.parse(a.timestamp) || 0) >= startMs &&
      (a.timestampMs || Date.parse(a.timestamp) || 0) <= endMs
  ).length;

  const overriddenSignals = signals.filter((s) => s.wasOverridden).length;
  const effectiveOverrides = Math.min(totalDecisions, Math.max(overriddenSignals, rejectedAuditCount > 0 ? overriddenSignals : 0));
  const overrideRatePercent =
    totalDecisions > 0 ? Math.round((effectiveOverrides / totalDecisions) * 1000) / 10 : 0;

  const falsePositives = signals.filter((s) => s.isFalsePositive || s.outputBucket === 'dismissed').length;
  const falsePositiveRatePercent =
    totalDecisions > 0 ? Math.round((falsePositives / totalDecisions) * 1000) / 10 : 0;

  const totalMttrSavedMin = signals.reduce((sum, s) => sum + s.mttrSavedMin, 0);
  const totalCostSavedUSD = Math.round(signals.reduce((sum, s) => sum + s.estimatedCostSavedUSD, 0) * 100) / 100;
  const avgConfidencePercent =
    totalDecisions > 0
      ? Math.round((signals.reduce((sum, s) => sum + s.confidencePercent, 0) / totalDecisions) * 10) / 10
      : 0;

  // Breakdown by SOP
  const sopGroups = new Map<string, DecisionSignalItem[]>();
  for (const s of signals) {
    const arr = sopGroups.get(s.matchedSopId) || [];
    arr.push(s);
    sopGroups.set(s.matchedSopId, arr);
  }
  const bySop: ScorecardBreakdownItem[] = Array.from(sopGroups.entries())
    .map(([key, list]) => {
      const overridden = list.filter((i) => i.wasOverridden).length;
      return {
        key,
        label: list[0].matchedSopTitle,
        totalSignals: list.length,
        overriddenCount: overridden,
        overrideRatePercent: Math.round((overridden / list.length) * 1000) / 10,
        autoApprovedCount: list.filter((i) => i.outputBucket === 'auto_approved').length,
        avgConfidence: Math.round((list.reduce((sum, i) => sum + i.confidencePercent, 0) / list.length) * 10) / 10,
      };
    })
    .sort((a, b) => b.totalSignals - a.totalSignals);

  // Breakdown by Source
  const bySource: ScorecardBreakdownItem[] = LIVE_FLOW_INPUT_SOURCES.map((src) => {
    const list = signals.filter((s) => s.sourceProvider === src.id);
    const overridden = list.filter((i) => i.wasOverridden).length;
    return {
      key: src.id,
      label: src.label,
      totalSignals: list.length,
      overriddenCount: overridden,
      overrideRatePercent: list.length > 0 ? Math.round((overridden / list.length) * 1000) / 10 : 0,
      autoApprovedCount: list.filter((i) => i.outputBucket === 'auto_approved').length,
      avgConfidence:
        list.length > 0
          ? Math.round((list.reduce((sum, i) => sum + i.confidencePercent, 0) / list.length) * 10) / 10
          : 0,
    };
  });

  // Bucketed Time-Series computed directly from signals in range
  const bucketCount = range === '24h' ? 6 : range === '7d' ? 7 : 6;
  const span = Math.max(1, endMs - startMs);
  const bucketSize = span / bucketCount;
  const trendSeries: ScorecardTrendPoint[] = [];

  for (let i = 0; i < bucketCount; i++) {
    const bStart = startMs + i * bucketSize;
    const bEnd = i === bucketCount - 1 ? endMs + 1 : startMs + (i + 1) * bucketSize;
    const slice = signals.filter((s) => s.detectedTimestamp >= bStart && s.detectedTimestamp < bEnd);
    const labelDate = new Date(bStart);
    const period =
      range === '24h'
        ? labelDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : labelDate.toLocaleDateString([], { month: 'short', day: 'numeric' });
    const sliceAuto = slice.filter((s) => s.outputBucket === 'auto_approved');
    const sliceFailed = sliceAuto.filter((s) => s.wasRolledBack || s.wasOverridden).length;
    const sliceOverridden = slice.filter((s) => s.wasOverridden).length;
    trendSeries.push({
      period,
      decisionsCount: slice.length,
      autoApprovedCount: sliceAuto.length,
      accuracyPercent:
        sliceAuto.length > 0
          ? Math.round(((sliceAuto.length - sliceFailed) / sliceAuto.length) * 100)
          : slice.length > 0
          ? 100
          : 0,
      overrideRatePercent: slice.length > 0 ? Math.round((sliceOverridden / slice.length) * 100) : 0,
      mttrSavedMin: slice.reduce((sum, s) => sum + s.mttrSavedMin, 0),
      costSavedUSD: Math.round(slice.reduce((sum, s) => sum + s.estimatedCostSavedUSD, 0)),
      avgConfidence:
        slice.length > 0
          ? Math.round(slice.reduce((sum, s) => sum + s.confidencePercent, 0) / slice.length)
          : 0,
    });
  }

  // Rolling-window Drift Alert computation (real data + AI Governance drift check)
  const chronological = [...signals].sort((a, b) => a.detectedTimestamp - b.detectedTimestamp);
  const mid = Math.max(1, Math.floor(chronological.length / 2));
  const earlier = chronological.slice(0, mid);
  const recent = chronological.slice(mid);

  const avgConf = (arr: DecisionSignalItem[]) =>
    arr.length > 0 ? arr.reduce((s, i) => s + i.confidencePercent, 0) / arr.length : 0;
  const calcAcc = (arr: DecisionSignalItem[]) => {
    const auto = arr.filter((i) => i.outputBucket === 'auto_approved');
    if (auto.length === 0) return 100;
    const bad = auto.filter((i) => i.wasRolledBack || i.wasOverridden).length;
    return ((auto.length - bad) / auto.length) * 100;
  };

  const baselineConfidencePercent = Math.round(avgConf(earlier) * 10) / 10;
  const recentConfidencePercent = Math.round((recent.length > 0 ? avgConf(recent) : baselineConfidencePercent) * 10) / 10;
  const baselineAccuracyPercent = Math.round(calcAcc(earlier) * 10) / 10;
  const recentAccuracyPercent = Math.round((recent.length > 0 ? calcAcc(recent) : baselineAccuracyPercent) * 10) / 10;

  const confidenceDelta = Math.round((recentConfidencePercent - baselineConfidencePercent) * 10) / 10;
  const accuracyDelta = Math.round((recentAccuracyPercent - baselineAccuracyPercent) * 10) / 10;
  const activeDriftedModel = aiModels.find((m) => m.driftAlertActive && !m.killSwitchActive);

  let driftAlert: ScorecardDriftStatus = {
    active: false,
    severity: 'none',
    headline: 'Decision calibration nominal',
    detail: 'Rolling confidence and remediation accuracy remain within safety thresholds.',
    recentAccuracyPercent,
    baselineAccuracyPercent,
    recentConfidencePercent,
    baselineConfidencePercent,
    confidenceDelta,
    accuracyDelta,
  };

  if (totalDecisions > 0 && (accuracyDelta <= -8 || recentAccuracyPercent < 85)) {
    driftAlert = {
      active: true,
      severity: 'critical',
      headline: `Decision Accuracy Drift Detected (${recentAccuracyPercent}% recent vs ${baselineAccuracyPercent}% baseline)`,
      detail: `Auto-approved outcomes declined by ${Math.abs(accuracyDelta).toFixed(1)} pts in the recent rolling window. Review override breakdowns or raise confidence thresholds.`,
      recentAccuracyPercent,
      baselineAccuracyPercent,
      recentConfidencePercent,
      baselineConfidencePercent,
      confidenceDelta,
      accuracyDelta,
    };
  } else if (totalDecisions > 0 && (confidenceDelta <= -4 || (recentConfidencePercent > 0 && recentConfidencePercent < 85) || activeDriftedModel)) {
    driftAlert = {
      active: true,
      severity: 'warning',
      headline: activeDriftedModel
        ? `Confidence & Model Quality Drift Alert (${activeDriftedModel.name})`
        : `Confidence Slope Warning (${confidenceDelta > 0 ? '+' : ''}${confidenceDelta.toFixed(1)} pts)`,
      detail: activeDriftedModel
        ? `${activeDriftedModel.driftReason || `Model quality dropped ${activeDriftedModel.driftDrop24h} pts in 24h.`} Recommend auditing matched SOP thresholds before relaxing risk ceilings.`
        : `Rolling SOP match confidence dipped from ${baselineConfidencePercent}% to ${recentConfidencePercent}%. Monitor recent low-confidence alerts before promoting.`,
      recentAccuracyPercent,
      baselineAccuracyPercent,
      recentConfidencePercent,
      baselineConfidencePercent,
      confidenceDelta,
      accuracyDelta,
    };
  }

  return {
    totalDecisions,
    autoApprovedCount: autoApproved.length,
    pendingApprovalCount: pendingApproval.length,
    escalatedCount: escalated.length,
    dismissedCount: dismissed.length,
    decisionAccuracyPercent,
    overrideRatePercent,
    falsePositiveRatePercent,
    totalMttrSavedMin,
    totalCostSavedUSD,
    avgConfidencePercent,
    bySop,
    bySource,
    trendSeries,
    driftAlert,
  };
}

// ============================================================================
// STRICTLY ISOLATED SIMULATOR PERSISTENCE & EVALUATION (ZERO PRODUCTION MUTATION)
// ============================================================================

export function loadSimulationHistory(tenantId: string): SimulationRunRecord[] {
  const cached = memorySimulationsByTenant.get(tenantId);
  if (cached) return cached;
  if (!auth?.currentUser && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${SIMULATIONS_STORAGE_PREFIX}${tenantId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
  }
  return [];
}

function saveSimulationRunIsolated(tenantId: string, record: SimulationRunRecord): SimulationRunRecord[] {
  const existing = loadSimulationHistory(tenantId);
  const next = [record, ...existing.filter((r) => r.id !== record.id)].slice(0, 50);
  memorySimulationsByTenant.set(tenantId, next);
  if (typeof window !== 'undefined') {
    if (!auth?.currentUser) {
      try {
        window.localStorage.setItem(`${SIMULATIONS_STORAGE_PREFIX}${tenantId}`, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
    window.dispatchEvent(new CustomEvent(DECISION_SIMULATIONS_UPDATED_EVENT, { detail: { tenantId, runs: next } }));
  }
  if (auth?.currentUser && db) {
    const docId = scopedDocId(tenantId, record.id);
    const payload = cleanFirestoreData({
      ...record,
      tenantId,
      signalTitle: (record.scenarioTitle || 'Simulation Scenario').slice(0, 250),
      predictedOutcome: record.simulatedOutcome.bucket,
    });
    void setDoc(doc(db, 'decision_simulations', docId), payload, { merge: true }).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `decision_simulations/${docId}`);
    });
  }
  return next;
}

export function clearSimulationHistory(tenantId: string): void {
  memorySimulationsByTenant.set(tenantId, []);
  if (typeof window !== 'undefined') {
    if (!auth?.currentUser) {
      try {
        window.localStorage.removeItem(`${SIMULATIONS_STORAGE_PREFIX}${tenantId}`);
      } catch {
        // ignore
      }
    }
    window.dispatchEvent(new CustomEvent(DECISION_SIMULATIONS_UPDATED_EVENT, { detail: { tenantId, runs: [] } }));
  }
  if (auth?.currentUser && db) {
    void (async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'decision_simulations'), where('tenantId', '==', tenantId), limit(100))
        );
        if (!snap.empty) {
          const batch = writeBatch(db);
          snap.docs.forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `decision_simulations/${tenantId}`);
      }
    })();
  }
}

export function runIsolatedReplaySimulation(params: {
  tenantId: string;
  signal: DecisionSignalItem;
  overrideThreshold: number;
  overrideRiskCeiling: DecisionRiskCeiling;
  overrideEscalation: DecisionEscalationOverride;
  sopVersionLabel?: string;
}): SimulationRunRecord {
  const { tenantId, signal, overrideThreshold, overrideRiskCeiling, overrideEscalation, sopVersionLabel } = params;
  const currentPolicies = loadDecisionPolicies(tenantId);
  const aiModels = loadPersistedAIModels(tenantId);

  const baselineEval = evaluateSignalDecision({
    tenantId,
    title: signal.title,
    service: signal.service,
    severity: signal.severity,
    provider: signal.sourceProvider,
    layer: signal.layer,
    matchedSopId: signal.matchedSopId,
    matchedSopTitle: signal.matchedSopTitle,
    confidencePercent: signal.confidencePercent,
    blastRadiusRisk: signal.riskLevel,
    policies: currentPolicies,
    aiModels,
  });

  const simEval = evaluateSignalDecision({
    tenantId,
    title: signal.title,
    service: signal.service,
    severity: signal.severity,
    provider: signal.sourceProvider,
    layer: signal.layer,
    matchedSopId: signal.matchedSopId,
    matchedSopTitle: signal.matchedSopTitle,
    confidencePercent: signal.confidencePercent,
    blastRadiusRisk: signal.riskLevel,
    policies: currentPolicies,
    overridePolicy: {
      autoApproveConfidenceThreshold: overrideThreshold,
      riskCeiling: overrideRiskCeiling,
      escalationPathOverride: overrideEscalation,
    },
    aiModels,
  });

  const changed =
    signal.outputBucket !== simEval.outcome ||
    baselineEval.outcome !== simEval.outcome ||
    baselineEval.escalationTarget !== simEval.escalationTarget;

  const bucketLabel = (b: DecisionOutputBucket) =>
    LIVE_FLOW_OUTPUT_BUCKETS.find((x) => x.id === b)?.label || b;

  const diffSummary = changed
    ? `Outcome shifted: ${bucketLabel(signal.outputBucket)} → ${bucketLabel(simEval.outcome)} (Threshold ${overrideThreshold}%, Risk Ceiling ${overrideRiskCeiling})`
    : `Outcome unchanged (${bucketLabel(simEval.outcome)}) under Threshold ${overrideThreshold}% & Risk Ceiling ${overrideRiskCeiling}`;

  const run: SimulationRunRecord = {
    id: `SIM-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    tenantId,
    mode: 'replay',
    createdAt: new Date().toISOString(),
    scenarioTitle: signal.title,
    service: signal.service,
    severity: signal.severity,
    sourceProvider: signal.sourceProvider,
    sopVersionLabel: sopVersionLabel || 'Current Active Policy',
    sourceIncidentId: signal.correlatedIncidentId || signal.id,
    parametersUsed: {
      confidenceThreshold: overrideThreshold,
      riskCeiling: overrideRiskCeiling,
      escalationOverride: overrideEscalation,
    },
    baselineOutcome: {
      bucket: signal.outputBucket,
      sopId: signal.matchedSopId,
      sopTitle: signal.matchedSopTitle,
      confidence: signal.confidencePercent,
      risk: signal.riskLevel,
      reason: signal.outputReason,
      escalationTarget: signal.escalationTarget,
      gateSteps: baselineEval.stepsEvaluated,
    },
    simulatedOutcome: {
      bucket: simEval.outcome,
      sopId: simEval.matchedSopId,
      sopTitle: simEval.matchedSopTitle,
      confidence: simEval.confidencePercent,
      risk: simEval.riskLevel,
      reason: simEval.reason,
      escalationTarget: simEval.escalationTarget,
      gateSteps: simEval.stepsEvaluated,
    },
    diffSummary,
    changed,
  };

  saveSimulationRunIsolated(tenantId, run);
  return run;
}

export function inferSyntheticAlertAnalysis(params: {
  title: string;
  service: string;
  summary: string;
  severity: IncidentSeverity;
}): {
  matchedSopId: string;
  matchedSopTitle: string;
  confidencePercent: number;
  blastRadiusRisk: 'low' | 'medium' | 'high';
} {
  const combined = `${params.title} ${params.service} ${params.summary}`.toLowerCase();
  if (combined.includes('rds') || combined.includes('postgres') || combined.includes('aurora') || combined.includes('pool') || combined.includes('database')) {
    return {
      matchedSopId: 'sop-rds-conn-recovery',
      matchedSopTitle: 'AWS RDS Connection Recovery SOP',
      confidencePercent: 94,
      blastRadiusRisk: params.severity === 'disaster' ? 'high' : 'medium',
    };
  }
  if (combined.includes('oom') || combined.includes('pod') || combined.includes('k8s') || combined.includes('kubernetes') || combined.includes('memory')) {
    return {
      matchedSopId: 'sop-k8s-oom-recovery',
      matchedSopTitle: 'Kubernetes Pod OOMKilled Recovery SOP',
      confidencePercent: 92,
      blastRadiusRisk: 'low',
    };
  }
  if (combined.includes('kafka') || combined.includes('lag') || combined.includes('consumer') || combined.includes('queue')) {
    return {
      matchedSopId: 'sop-kafka-lag-recovery',
      matchedSopTitle: 'Kafka Consumer Group Rebalance Lag SOP',
      confidencePercent: 91,
      blastRadiusRisk: 'medium',
    };
  }
  if (combined.includes('esxi') || combined.includes('vcenter') || combined.includes('vmware') || combined.includes('balloon')) {
    return {
      matchedSopId: 'sop-onprem-esxi-vmotion',
      matchedSopTitle: 'On-Prem VMware ESXi vMotion & DRS Rebalance SOP',
      confidencePercent: 95,
      blastRadiusRisk: 'medium',
    };
  }
  if (combined.includes('bgp') || combined.includes('nexus') || combined.includes('directconnect') || combined.includes('optical')) {
    return {
      matchedSopId: 'sop-onprem-dx-bgp-failover',
      matchedSopTitle: 'Hybrid BGP DirectConnect Graceful Traffic Drain SOP',
      confidencePercent: 93,
      blastRadiusRisk: 'high',
    };
  }
  if (combined.includes('disk') || combined.includes('ebs') || combined.includes('nvme') || combined.includes('storage')) {
    return {
      matchedSopId: 'sop-disk-volume-recovery',
      matchedSopTitle: 'NVMe & Log Volume Recovery SOP',
      confidencePercent: 89,
      blastRadiusRisk: 'low',
    };
  }
  if (combined.includes('llm') || combined.includes('token') || combined.includes('gpu') || combined.includes('drift')) {
    return {
      matchedSopId: 'sop-ai-drift-guardrail',
      matchedSopTitle: 'AI Workload Drift & Token Guardrail SOP',
      confidencePercent: 86,
      blastRadiusRisk: 'medium',
    };
  }
  return {
    matchedSopId: 'sop-upstream-circuit-recovery',
    matchedSopTitle: 'Upstream Latency & Circuit Breaker Recovery SOP',
    confidencePercent: params.severity === 'info' ? 52 : 87,
    blastRadiusRisk: params.severity === 'disaster' || params.severity === 'critical' ? 'high' : 'low',
  };
}

export function runIsolatedSyntheticSimulation(params: {
  tenantId: string;
  service: string;
  summary: string;
  severity: IncidentSeverity;
  sourceProvider: LiveFlowInputSource;
  overrideThreshold?: number;
  overrideRiskCeiling?: DecisionRiskCeiling;
  overrideEscalation?: DecisionEscalationOverride;
}): SimulationRunRecord {
  const { tenantId, service, summary, severity, sourceProvider } = params;
  const policies = loadDecisionPolicies(tenantId);
  const aiModels = loadPersistedAIModels(tenantId);

  const syntheticTitle = `[Synthetic ${sourceProvider.toUpperCase()}] ${summary.slice(0, 120)}`;
  const inferred = inferSyntheticAlertAnalysis({
    title: syntheticTitle,
    service,
    summary,
    severity,
  });

  const matchedPolicy = findMatchingDecisionPolicy(policies, {
    sopId: inferred.matchedSopId,
    sopTitle: inferred.matchedSopTitle,
    title: syntheticTitle,
    service,
  });

  const thresholdUsed = params.overrideThreshold ?? matchedPolicy.autoApproveConfidenceThreshold;
  const riskCeilingUsed = params.overrideRiskCeiling ?? matchedPolicy.riskCeiling;
  const escalationUsed = params.overrideEscalation ?? matchedPolicy.escalationPathOverride;

  const simEval = evaluateSignalDecision({
    tenantId,
    title: syntheticTitle,
    service,
    summary,
    severity,
    provider: sourceProvider,
    matchedSopId: inferred.matchedSopId,
    matchedSopTitle: inferred.matchedSopTitle,
    confidencePercent: inferred.confidencePercent,
    blastRadiusRisk: inferred.blastRadiusRisk,
    policies,
    overridePolicy: {
      autoApproveConfidenceThreshold: thresholdUsed,
      riskCeiling: riskCeilingUsed,
      escalationPathOverride: escalationUsed,
    },
    aiModels,
  });

  const bucketLabel = (b: DecisionOutputBucket) =>
    LIVE_FLOW_OUTPUT_BUCKETS.find((x) => x.id === b)?.label || b;

  const run: SimulationRunRecord = {
    id: `SIM-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    tenantId,
    mode: 'synthetic',
    createdAt: new Date().toISOString(),
    scenarioTitle: summary,
    service,
    severity,
    sourceProvider,
    sopVersionLabel: 'Synthetic Dry-Run',
    parametersUsed: {
      confidenceThreshold: thresholdUsed,
      riskCeiling: riskCeilingUsed,
      escalationOverride: escalationUsed,
    },
    simulatedOutcome: {
      bucket: simEval.outcome,
      sopId: simEval.matchedSopId,
      sopTitle: simEval.matchedSopTitle,
      confidence: simEval.confidencePercent,
      risk: simEval.riskLevel,
      reason: simEval.reason,
      escalationTarget: simEval.escalationTarget,
      gateSteps: simEval.stepsEvaluated,
    },
    diffSummary: `Synthetic alert on ${service} routed to ${bucketLabel(simEval.outcome)} via ${simEval.matchedSopTitle} (${simEval.confidencePercent}% confidence).`,
    changed: true,
  };

  saveSimulationRunIsolated(tenantId, run);
  return run;
}
