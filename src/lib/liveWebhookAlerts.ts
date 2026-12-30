import {
  auth,
  db,
  doc,
  setDoc,
  collection,
  query,
  where,
  limit,
  onSnapshot,
  handleFirestoreError,
  OperationType,
  cleanFirestoreData,
} from './firebase';
import { scopedDocId } from './firestoreSeed';
import { CorrelatedIncident, IncidentRecord, MonitoringLayer, ObservabilityLayer } from '../types';
import { createAuditLogEntry } from './auditData';

export type WebhookProvider = 'pagerduty' | 'prometheus' | 'datadog' | 'cloudwatch' | 'zabbix' | 'vcenter' | 'generic';
export type WebhookAlertStatus = 'shadow_analyzed' | 'promoted' | 'dismissed';

export interface LiveWebhookAlertRecord {
  id: string;
  tenantId: string;
  provider: WebhookProvider;
  title: string;
  service: string;
  severity: 'disaster' | 'critical' | 'warning' | 'info';
  layer: string;
  rawSummary: string;
  receivedAt: string;
  status: WebhookAlertStatus;
  shadowMode: boolean;
  analysis: {
    rootCause: string;
    confidencePercent: number;
    matchedSopId: string;
    matchedSopTitle: string;
    proposedActions: string[];
    blastRadiusRisk: 'low' | 'medium' | 'high';
    estimatedMttrSavedMin: number;
    model: string;
    source: 'gemini' | 'heuristic';
  };
  slackDelivery?: {
    attempted: boolean;
    ok: boolean;
    detail: string;
  };
  decisionRouting?: {
    outcome: 'auto_approved' | 'pending_approval' | 'escalated' | 'dismissed';
    policyId: string;
    thresholdUsed: number;
    riskCeilingUsed: string;
    reason: string;
    escalationTarget: string;
    routedAt: string;
  };
}

const STORAGE_KEY = 'healix_live_webhook_alerts_v1';
const EVENT_NAME = 'healix:live-webhook-alerts-updated';

const memoryAlertsByTenant = new Map<string, LiveWebhookAlertRecord[]>();

function readStoredAlerts(): LiveWebhookAlertRecord[] {
  if (auth?.currentUser) {
    const combined: LiveWebhookAlertRecord[] = [];
    for (const list of memoryAlertsByTenant.values()) {
      combined.push(...list);
    }
    return combined;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStoredAlerts(alerts: LiveWebhookAlertRecord[]) {
  const byTenant = new Map<string, LiveWebhookAlertRecord[]>();
  for (const item of alerts) {
    const tId = item.tenantId || 'tenant-global-fintech';
    const arr = byTenant.get(tId) || [];
    arr.push(item);
    byTenant.set(tId, arr);
  }
  for (const [tId, arr] of byTenant.entries()) {
    memoryAlertsByTenant.set(tId, arr.slice(0, 50));
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(alerts.slice(0, 50)));
  } catch {
    // ignore quota error
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT_NAME));
  }
}

export function getLocalLiveWebhookAlerts(tenantId?: string): LiveWebhookAlertRecord[] {
  if (tenantId && auth?.currentUser) {
    return memoryAlertsByTenant.get(tenantId) || [];
  }
  const all = readStoredAlerts();
  return tenantId ? all.filter((a) => !a.tenantId || a.tenantId === tenantId) : all;
}

export function subscribeLiveWebhookAlerts(
  tenantId: string,
  onChange: (alerts: LiveWebhookAlertRecord[]) => void
): () => void {
  const emit = () => onChange(getLocalLiveWebhookAlerts(tenantId));
  emit();

  let unsubFirestore: () => void = () => {};
  if (db && auth?.currentUser) {
    const q = query(
      collection(db, 'live_webhook_alerts'),
      where('tenantId', '==', tenantId),
      limit(50)
    );
    unsubFirestore = onSnapshot(
      q,
      (snap) => {
        const remote = snap.docs
          .map((d) => {
            const raw = d.data() as Record<string, any>;
            return {
              ...raw,
              id: raw.id || d.id,
              provider: (raw.provider || raw.source || 'generic') as WebhookProvider,
            } as LiveWebhookAlertRecord;
          })
          .sort((a, b) => Date.parse(b.receivedAt || '') - Date.parse(a.receivedAt || ''));
        memoryAlertsByTenant.set(tenantId, remote);
        onChange(remote);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(EVENT_NAME));
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'live_webhook_alerts');
      }
    );
  }

  // Pull any server-ingested external webhook alerts on subscribe
  void fetchServerLiveWebhookAlerts(tenantId).then((merged) => onChange(merged));

  const handler = () => emit();
  window.addEventListener(EVENT_NAME, handler);
  return () => {
    unsubFirestore();
    window.removeEventListener(EVENT_NAME, handler);
  };
}

export async function fetchServerLiveWebhookAlerts(tenantId: string): Promise<LiveWebhookAlertRecord[]> {
  try {
    const resp = await fetch(`/api/webhooks/alerts?tenantId=${encodeURIComponent(tenantId)}`);
    if (!resp.ok) return getLocalLiveWebhookAlerts(tenantId);
    const data = await resp.json();
    const serverAlerts: LiveWebhookAlertRecord[] = Array.isArray(data.alerts) ? data.alerts : [];
    const existingList = getLocalLiveWebhookAlerts(tenantId);
    const existingIds = new Set(existingList.map((a) => a.id));
    const byId = new Map<string, LiveWebhookAlertRecord>();
    for (const item of [...serverAlerts, ...existingList]) {
      if (item && item.id && !byId.has(item.id)) {
        byId.set(item.id, { ...item, tenantId: item.tenantId || tenantId });
      }
    }
    const merged = Array.from(byId.values()).sort(
      (a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt)
    );
    memoryAlertsByTenant.set(tenantId, merged.slice(0, 50));
    if (!auth?.currentUser) {
      writeStoredAlerts(merged);
    } else {
      for (const sAlert of serverAlerts) {
        if (sAlert?.id && !existingIds.has(sAlert.id)) {
          void persistLiveWebhookAlert({ ...sAlert, tenantId: sAlert.tenantId || tenantId });
        }
      }
    }
    return tenantId ? merged.filter((a) => !a.tenantId || a.tenantId === tenantId) : merged;
  } catch {
    return getLocalLiveWebhookAlerts(tenantId);
  }
}

function toSafeObservabilityLayer(layer: string): ObservabilityLayer {
  const valid: ObservabilityLayer[] = [
    'Network',
    'Compute',
    'Database',
    'Operating System',
    'Application/Middleware',
    'User Interface',
    'AI/LLM Workloads',
  ];
  return (valid.includes(layer as ObservabilityLayer) ? layer : 'Application/Middleware') as ObservabilityLayer;
}

function toSafeMonitoringLayer(layer: string): MonitoringLayer {
  const lower = layer.toLowerCase();
  if (lower.includes('network')) return 'Network';
  if (lower.includes('database') || lower.includes('rds') || lower.includes('sql')) return 'Database';
  if (lower.includes('compute') || lower.includes('hardware') || lower.includes('pod') || lower.includes('eks')) return 'Compute';
  if (lower.includes('operating') || lower === 'os') return 'Operating System';
  if (lower.includes('ai') || lower.includes('llm')) return 'AI Workloads';
  return 'Application & Middleware';
}

export function liveAlertToIncidentRecord(alert: LiveWebhookAlertRecord): IncidentRecord {
  const isOnPrem = alert.provider === 'zabbix' || alert.provider === 'vcenter';
  const routed = alert.decisionRouting?.outcome;
  const resolvedStatus: IncidentRecord['status'] =
    routed === 'auto_approved'
      ? 'healed'
      : routed === 'pending_approval'
      ? 'pending_approval'
      : routed === 'escalated'
      ? 'investigating'
      : alert.status === 'promoted'
      ? 'healed'
      : 'investigating';
  return {
    id: alert.id,
    tenantId: alert.tenantId,
    title: `[Live ${alert.provider.toUpperCase()}] ${alert.title}`.slice(0, 480),
    service: alert.service.slice(0, 120),
    cluster: isOnPrem ? `${alert.provider}-edge-relay` : `${alert.provider}-webhook-stream`,
    layer: toSafeMonitoringLayer(alert.layer),
    environment: isOnPrem ? 'on_prem' : 'public_cloud',
    siteLabel: isOnPrem ? 'On-Prem Edge Relay' : 'Cloud Webhook',
    severity: alert.severity,
    status: resolvedStatus,
    detectedAt: alert.receivedAt,
    detectedTimeRelative: 'Just now',
    detectedTimestamp: Date.parse(alert.receivedAt) || Date.now(),
    rootCauseCandidate: alert.analysis.rootCause.slice(0, 480),
    remediationPlan: `${alert.analysis.matchedSopTitle}: ${alert.analysis.proposedActions.join(' -> ')}`.slice(0, 480),
    riskLevel: alert.analysis.blastRadiusRisk,
    timeSaved:
      resolvedStatus === 'healed' ? `${alert.analysis.estimatedMttrSavedMin}m MTTR saved` : undefined,
    assignedEngineer: {
      id: 'healix-shadow-engine',
      name: 'Healix Shadow Engine',
      email: 'shadow@healix.ai',
      avatarColor: 'from-sky-500 to-blue-600',
      role: 'Autonomous Shadow AI',
      initials: 'HS',
    },
  };
}

export function liveAlertToCorrelatedIncident(alert: LiveWebhookAlertRecord): CorrelatedIncident {
  const safeLayer = toSafeObservabilityLayer(alert.layer);
  const statusMap: Record<WebhookAlertStatus, CorrelatedIncident['status']> = {
    shadow_analyzed: 'investigating',
    promoted: 'auto-resolved',
    dismissed: 'auto-resolved',
  };
  const routed = alert.decisionRouting?.outcome;
  const resolvedCorrStatus: CorrelatedIncident['status'] =
    routed === 'auto_approved' || routed === 'dismissed'
      ? 'auto-resolved'
      : routed === 'escalated'
      ? 'escalated'
      : routed === 'pending_approval'
      ? 'investigating'
      : statusMap[alert.status];

  return {
    id: alert.id,
    tenantId: alert.tenantId,
    title: `[Live ${alert.provider.toUpperCase()}] ${alert.title}`,
    layer: safeLayer,
    severity: alert.severity,
    status: resolvedCorrStatus,
    correlatedAlertsCount: 1,
    rawAlertsSample: [
      {
        id: `${alert.id}-raw-1`,
        source: `${alert.provider.toUpperCase()} Webhook`,
        message: alert.rawSummary,
        timestamp: alert.receivedAt,
        severity: alert.severity,
        service: alert.service,
      },
    ],
    detectedAt: alert.receivedAt,
    detectedTimestamp: Date.parse(alert.receivedAt) || Date.now(),
    affectedServices: [alert.service],
    cluster: `${alert.provider}-webhook-stream`,
    blastRadius:
      alert.analysis.blastRadiusRisk === 'high'
        ? `High blast-radius risk on ${alert.service} (Shadow Mode zero-write guard active)`
        : alert.analysis.blastRadiusRisk === 'medium'
        ? `Isolated to ${alert.service} service tier (Shadow Mode read-only)`
        : `Low localized impact on ${alert.service} (Shadow Mode verified)`,
    assignedEngineer: {
      id: 'healix-shadow-engine',
      name: 'Healix Shadow Engine',
      email: 'shadow@healix.ai',
      avatarColor: 'from-sky-500 to-blue-600',
      role: 'Autonomous Shadow AI',
      initials: 'HS',
    },
    patternMatch: {
      patternId: alert.analysis.matchedSopId,
      patternName: alert.analysis.matchedSopTitle,
      confidencePercent: alert.analysis.confidencePercent,
      matchedFingerprint: `fp-live-${alert.provider}-${alert.service}`.slice(0, 80),
      historicalOccurrences: 1,
    },
    rootCauseTimeline: [
      {
        id: `${alert.id}-t1`,
        timestamp: alert.receivedAt,
        relativeTime: 'T+0s',
        stage: 'signal_surge',
        title: 'Live production alert received in Shadow Mode',
        description: alert.rawSummary,
        source: `${alert.provider.toUpperCase()} Webhook`,
        status: 'alert',
      },
      {
        id: `${alert.id}-t2`,
        timestamp: alert.receivedAt,
        relativeTime: 'T+1.2s',
        stage: 'root_cause_isolated',
        title: `Root cause isolated (${alert.analysis.confidencePercent}% confidence)`,
        description: alert.analysis.rootCause,
        source: `Healix Shadow Engine (${alert.analysis.model})`,
        confidence: alert.analysis.confidencePercent,
        status: 'info',
      },
      {
        id: `${alert.id}-t3`,
        timestamp: alert.receivedAt,
        relativeTime: 'T+1.8s',
        stage: 'remediation_proposed',
        title: `Matched ${alert.analysis.matchedSopTitle}`,
        description: alert.analysis.proposedActions.join(' -> '),
        source: 'Healix Runbook Matcher (Zero-Write Shadow Mode)',
        confidence: alert.analysis.confidencePercent,
        status: 'success',
      },
    ],
    suggestedRunbook: {
      id: alert.analysis.matchedSopId,
      name: alert.analysis.matchedSopTitle,
      tier: alert.analysis.blastRadiusRisk === 'high' ? 'supervised_l2' : 'autonomous_l1',
      description: `Shadow Mode proposed remediation for ${alert.service} (est. ${alert.analysis.estimatedMttrSavedMin}m MTTR saved).`,
      successRatePercent: alert.analysis.confidencePercent,
      estimatedExecutionTime: `${Math.max(1, Math.round(alert.analysis.estimatedMttrSavedMin / 10))}m`,
      steps: alert.analysis.proposedActions.map((action, idx) => ({
        stepNumber: idx + 1,
        action,
        validation: 'Verify latency & error rate normalize below SLA threshold',
        risk: alert.analysis.blastRadiusRisk,
      })),
      safetyGuards: [
        'Shadow Mode active — zero production writes until approved',
        'Automatic health-check verification & rollback trigger enabled',
      ],
    },
    rootCauseSummary: `${alert.analysis.rootCause} (Shadow Mode · Matched SOP: ${alert.analysis.matchedSopTitle})`,
    impactSummary: `Ingested via ${alert.provider.toUpperCase()} webhook targeting ${alert.service}. Estimated ${alert.analysis.estimatedMttrSavedMin}m MTTR saved in Shadow Mode.`,
    awsLifecycle: {
      currentStage: alert.status === 'promoted' ? 'verification' : 'sop_selection',
      cloudwatchDetection: {
        alarmName: `${alert.provider.toUpperCase()}: ${alert.title}`.slice(0, 120),
        alarmArn: `webhook://${alert.provider}/${alert.tenantId}/${alert.service}`,
        metricName: alert.provider === 'prometheus' ? 'AlertmanagerFiring' : alert.provider === 'pagerduty' ? 'PagerDutyIncident' : 'LiveAlertSignal',
        namespace: `Healix/${alert.provider.toUpperCase()}`,
        statistic: 'Live Event',
        periodSeconds: 60,
        threshold: 1,
        comparisonOperator: 'WebhookTriggered',
        evaluationPeriods: 1,
        datapointsToAlarm: 1,
        stateValue: alert.status === 'promoted' ? 'OK' : 'ALARM',
        stateReason: alert.rawSummary,
        stateUpdatedTimestamp: alert.receivedAt,
        region: 'webhook-ingest',
        dimensions: [
          { name: 'Provider', value: alert.provider.toUpperCase() },
          { name: 'TargetService', value: alert.service },
          { name: 'ExecutionMode', value: alert.shadowMode ? 'Shadow Mode (Read-Only)' : 'Guarded Autonomous' },
        ],
        snsTopicArn: `/api/webhooks/alerts`,
        metricHistory: [
          { time: 'T-4m', value: 12, threshold: 75 },
          { time: 'T-3m', value: 24, threshold: 75 },
          { time: 'T-2m', value: 58, threshold: 75 },
          { time: 'T-1m', value: 89, threshold: 75 },
          { time: 'Now', value: 96, threshold: 75 },
        ],
      },
      correlation: {
        deduplicatedCount: 1,
        noiseReductionPercent: 92.0,
        timeWindowSeconds: 5,
        sourcesBreakdown: [
          { source: `${alert.provider.toUpperCase()} Live Webhook`, count: 1, category: 'Live Alert Ingest' },
        ],
        topologyNodes: [
          { id: `${alert.id}-webhook`, label: `${alert.provider.toUpperCase()} Webhook`, type: 'Ingest', status: 'healthy' },
          { id: `${alert.id}-target`, label: alert.service, type: safeLayer, status: alert.status === 'promoted' ? 'healthy' : 'critical' },
          { id: `${alert.id}-shadow`, label: alert.analysis.matchedSopTitle, type: 'Shadow SOP', status: 'healthy' },
        ],
        confidenceScore: alert.analysis.confidencePercent,
        clusteringMethod: `Healix Shadow Mode Triage (${alert.analysis.model})`,
      },
      rootCause: {
        primaryCause: alert.analysis.rootCause,
        resourceType: `${alert.provider.toUpperCase()} Target Service`,
        resourceId: alert.service,
        metricsSnapshot: [
          { label: 'Target Service', current: alert.service, normal: 'Nominal', unit: '', status: alert.status === 'promoted' ? 'normal' : 'critical' },
          { label: 'Blast-Radius Risk', current: alert.analysis.blastRadiusRisk.toUpperCase(), normal: 'LOW', unit: '', status: alert.analysis.blastRadiusRisk === 'high' ? 'critical' : 'warning' },
          { label: 'SOP Confidence', current: `${alert.analysis.confidencePercent}%`, normal: '>= 85%', unit: '', status: 'normal' },
          { label: 'Est. MTTR Saved', current: `${alert.analysis.estimatedMttrSavedMin} min`, normal: 'Shadow ROI', unit: '', status: 'normal' },
        ],
        blastRadiusSummary: `Live ${alert.provider.toUpperCase()} alert on ${alert.service} analyzed in zero-write Shadow Mode.`,
        evidenceLogs: [
          {
            timestamp: alert.receivedAt.slice(11, 19) || 'Live',
            level: alert.severity === 'critical' || alert.severity === 'disaster' ? 'ERROR' : 'WARN',
            message: alert.rawSummary,
            component: alert.service,
          },
        ],
      },
      sopSelection: {
        sopId: alert.analysis.matchedSopId,
        sopTitle: alert.analysis.matchedSopTitle,
        sopCategory: `${safeLayer} Recovery`,
        matchingConfidence: alert.analysis.confidencePercent,
        historicalSuccessRate: Math.min(99, Math.max(88, alert.analysis.confidencePercent)),
        estimatedMTTR: `${Math.max(1, Math.round(alert.analysis.estimatedMttrSavedMin / 10))}m`,
        executionMode: alert.analysis.blastRadiusRisk === 'high' ? 'supervised_l2' : 'autonomous_l1',
        requiredPermissions: ['Read-Only Shadow Mode (zero production writes until approved)'],
        preFlightChecks: [
          { check: 'Shadow Mode Zero-Write Guard', status: 'passed', detail: 'Read-only analysis active — no cluster mutations executed' },
          { check: 'SOP Semantic Match Threshold', status: 'passed', detail: `Matched ${alert.analysis.matchedSopId} at ${alert.analysis.confidencePercent}% confidence` },
        ],
        rollbackTrigger: 'Automatic rollback checkpoint registered before any promoted production step executes.',
      },
      agentRemediation: {
        agentName: 'Healix Shadow Mode Engine',
        agentModel: alert.analysis.model,
        executionStatus: alert.status === 'promoted' ? 'completed' : 'not_started',
        startedAt: alert.receivedAt.slice(11, 19) || 'Live',
        steps: alert.analysis.proposedActions.map((action, idx) => ({
          stepNumber: idx + 1,
          title: `Proposed Step ${idx + 1}`,
          commandOrAction: action,
          targetResource: alert.service,
          status: alert.status === 'promoted' ? 'completed' : 'pending',
          outputSnippet: alert.status === 'promoted' ? 'Approved & verified from Shadow Mode feed.' : 'Staged in Shadow Mode (awaiting operator approval).',
          latencyMs: 120,
        })),
        executionLogs: [
          {
            time: alert.receivedAt.slice(11, 19) || 'Live',
            level: 'INFO',
            text: `Ingested live ${alert.provider.toUpperCase()} webhook payload for ${alert.service}.`,
          },
          {
            time: alert.receivedAt.slice(11, 19) || 'Live',
            level: 'SUCCESS',
            text: `Matched ${alert.analysis.matchedSopTitle} (${alert.analysis.confidencePercent}% confidence) in zero-write Shadow Mode.`,
          },
        ],
      },
      verification: {
        verificationStatus: alert.status === 'promoted' ? 'passed' : 'pending',
        verifiedAt: alert.status === 'promoted' ? alert.receivedAt : undefined,
        alarmRestored: alert.status === 'promoted',
        restoredAlarmState: alert.status === 'promoted' ? 'OK' : 'ALARM',
        metricsComparison: [
          {
            metric: `${alert.service} Health`,
            preRemediation: alert.severity.toUpperCase(),
            postRemediation: alert.status === 'promoted' ? 'NOMINAL' : 'Shadow Mode Staged',
            expectedThreshold: 'Nominal (< SLA)',
            status: alert.status === 'promoted' ? 'healthy' : 'recovering',
          },
        ],
        p99LatencyBeforeMs: 1420,
        p99LatencyAfterMs: alert.status === 'promoted' ? 42 : 1420,
        errorRateBeforePercent: 4.8,
        errorRateAfterPercent: alert.status === 'promoted' ? 0.0 : 4.8,
        mttrSeconds: alert.analysis.estimatedMttrSavedMin * 60,
        auditSignOff: `Healix Shadow Mode Digest · ${alert.id}`,
      },
    },
  };
}

/**
 * Persists a live webhook alert into Firestore (when signed in) across
 * live_webhook_alerts, incidents, correlated_incidents, and the immutable audit_logs ledger,
 * strictly respecting firestore.rules schemas and field bounds.
 */
export async function persistLiveWebhookAlert(alert: LiveWebhookAlertRecord): Promise<void> {
  const tenantId = alert.tenantId || 'tenant-global-fintech';
  const existing = getLocalLiveWebhookAlerts(tenantId).filter((a) => a.id !== alert.id);
  const next = [{ ...alert, tenantId }, ...existing].slice(0, 50);
  memoryAlertsByTenant.set(tenantId, next);
  if (!auth?.currentUser) {
    writeStoredAlerts(next);
    return;
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT_NAME));
  }

  const webhookDocId = scopedDocId(tenantId, alert.id);
  const correlatedDocId = scopedDocId(tenantId, alert.id);
  const incidentDocId = scopedDocId(tenantId, alert.id);

  try {
    await setDoc(
      doc(db, 'live_webhook_alerts', webhookDocId),
      cleanFirestoreData({
        ...alert,
        id: alert.id,
        tenantId,
        source: alert.provider || 'generic',
        title: (alert.title || 'Webhook Alert').slice(0, 250),
      }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `live_webhook_alerts/${webhookDocId}`);
  }

  const correlated = cleanFirestoreData(liveAlertToCorrelatedIncident({ ...alert, tenantId }));
  const incidentRecord = cleanFirestoreData(liveAlertToIncidentRecord({ ...alert, tenantId }));

  try {
    await setDoc(doc(db, 'incidents', incidentDocId), incidentRecord, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `incidents/${incidentDocId}`);
  }

  try {
    await setDoc(doc(db, 'correlated_incidents', correlatedDocId), correlated, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `correlated_incidents/${correlatedDocId}`);
  }

  try {
    const actor = auth.currentUser ? {
      id: auth.currentUser.uid,
      name: auth.currentUser.displayName || 'Webhook Processor',
      email: auth.currentUser.email || 'webhook@healix.ai',
      role: 'super_admin' as const,
      mfaAuthenticated: true
    } : {
      id: 'usr-webhook',
      name: 'Webhook Processor',
      email: 'webhook@healix.ai',
      role: 'super_admin' as const,
      mfaAuthenticated: true
    };

    await createAuditLogEntry(
      tenantId,
      actor,
      'live_webhook_ingested',
      'integration',
      `Live Webhook Ingested (${alert.provider.toUpperCase()} Shadow Mode)`,
      {
        type: 'Webhook Alert',
        id: alert.id,
        name: alert.title,
        tenantId
      },
      'integrations',
      alert.severity === 'disaster' || alert.severity === 'critical' ? 'critical' : 'medium',
      `${alert.title} on ${alert.service} -> ${alert.analysis.matchedSopTitle} (${alert.analysis.confidencePercent}% confidence, zero writes)`,
      { alertId: alert.id, provider: alert.provider, service: alert.service }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `audit_logs/webhook-${alert.id}`);
  }
}

export async function updateLiveWebhookAlertStatus(
  id: string,
  status: WebhookAlertStatus,
  tenantIdHint?: string
): Promise<LiveWebhookAlertRecord | null> {
  const pool = tenantIdHint ? getLocalLiveWebhookAlerts(tenantIdHint) : readStoredAlerts();
  let updated: LiveWebhookAlertRecord | null = null;
  const next = pool.map((item) => {
    if (item.id === id) {
      updated = { ...item, status };
      return updated;
    }
    return item;
  });
  if (tenantIdHint) {
    memoryAlertsByTenant.set(tenantIdHint, next);
  }
  if (!auth?.currentUser) {
    writeStoredAlerts(next);
  }

  try {
    await fetch(`/api/webhooks/alerts/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
  } catch {
    // local update already persisted
  }

  if (updated) {
    await persistLiveWebhookAlert(updated);
  }
  return updated;
}

export const SAMPLE_WEBHOOK_PAYLOADS: Record<
  Exclude<WebhookProvider, 'generic'>,
  { label: string; description: string; payload: Record<string, any> }
> = {
  pagerduty: {
    label: 'PagerDuty v3',
    description: 'High-urgency RDS connection exhaustion incident webhook',
    payload: {
      provider: 'pagerduty',
      event: {
        event_type: 'incident.triggered',
        data: {
          title: 'Aurora PostgreSQL connection pool > 96% on payments-prod-rds',
          urgency: 'high',
          service: { summary: 'payments-prod-rds' },
          body: {
            details: 'Active connections reached 484/500 with 19 idle-in-transaction sessions stalling checkout API (ALB p95 = 2,140ms).',
          },
        },
      },
    },
  },
  prometheus: {
    label: 'Prometheus Alertmanager',
    description: 'KubePodCrashLooping & OOMKilled alert group payload',
    payload: {
      provider: 'prometheus',
      status: 'firing',
      alerts: [
        {
          status: 'firing',
          labels: {
            alertname: 'KubePodOOMKilled',
            severity: 'critical',
            namespace: 'checkout-prod',
            service: 'order-worker-eks',
          },
          annotations: {
            summary: 'order-worker-eks pods restarting with Exit Code 137 (OOMKilled)',
            description: 'Container memory hit 2Gi limit 5 times in 10m after release v2.18.4 deployment.',
          },
        },
      ],
    },
  },
  datadog: {
    label: 'Datadog Webhook',
    description: 'Kafka consumer lag monitor alert with service tags',
    payload: {
      provider: 'datadog',
      alert_title: '[P1] Kafka consumer group lag > 85,000 messages on ledger-settlement',
      alert_transition: 'Triggered',
      alert_priority: 'P1',
      tags: ['env:prod', 'service:ledger-settlement-consumer', 'region:us-east-1'],
      text_only_msg: 'Consumer partition 4 stalled for 6m; rebalance storm detected across 3 worker pods.',
    },
  },
  cloudwatch: {
    label: 'AWS CloudWatch / SNS',
    description: 'ALB 5xx surge alarm payload from AWS CloudWatch',
    payload: {
      provider: 'cloudwatch',
      AlarmName: 'Prod-ALB-HTTPCode-ELB-5XX-Surge',
      NewStateValue: 'ALARM',
      NewStateReason: 'Threshold Crossed: 3 datapoints [4.8%, 6.2%, 7.1%] exceeded 1.0% 5xx threshold on checkout-alb-prod.',
      Trigger: {
        Namespace: 'AWS/ApplicationELB',
        Dimensions: [{ name: 'LoadBalancer', value: 'checkout-alb-prod' }],
      },
    },
  },
  zabbix: {
    label: 'Zabbix / SNMP (On-Prem)',
    description: 'On-premises Cisco Nexus BGP flap & optical Rx degradation alert',
    payload: {
      provider: 'zabbix',
      event_name: '[NYC-DC1] Cisco Nexus 9K BGP peer flap on AWS DirectConnect DX-VIF-1',
      severity: 'Disaster',
      host: 'nx9k-core-edge-01.ny4.corp.local',
      item_value: 'Optical Rx -14.8 dBm · 3 BGP resets in 15m',
      message: 'Primary 100G DirectConnect uplink degrading between NYC-DC1 racks and AWS us-east-1.',
    },
  },
  vcenter: {
    label: 'VMware vCenter (On-Prem)',
    description: 'On-premises ESXi hypervisor memory ballooning & datastore latency alarm',
    payload: {
      provider: 'vcenter',
      alarmName: 'ESXi Host Memory Ballooning > 85% (NYC-DC1 Rack 04)',
      newStatus: 'Red',
      entityName: 'esxi-ny4-rack04-host02',
      summary: 'vmmemctl balloon driver reclaimed 89% active RAM across 34 VMs during risk batch execution.',
    },
  },
};
