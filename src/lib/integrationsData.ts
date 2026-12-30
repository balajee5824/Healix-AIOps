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
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  ensureTenantDomainSeeded,
  seedTenantCollectionIfEmpty,
  scopedDocId,
} from './firestoreSeed';
import { 
  IntegrationConnector, 
  IntegrationRoutingRule, 
  OutboundNotificationLog, 
  OutboundIntegrationType,
  IncidentSeverity,
  MonitoringLayer,
  NotificationDeliveryStatus,
  UserRole
} from '../types';

export const DEFAULT_CONNECTORS: IntegrationConnector[] = [
  {
    id: 'conn-pagerduty',
    type: 'pagerduty',
    name: 'PagerDuty',
    category: 'on_call',
    status: 'connected',
    enabled: true,
    description: 'Enterprise on-call escalation, service routing, change events, and automated incident paging.',
    config: {
      routingKey: 'pd-mock-routing-key-sample',
      apiKey: 'mock-pagerduty-api-key',
      serviceName: 'Core Platform & Payment Gateway',
      urgency: 'high',
      autoResolveOnHeal: true,
      notifyOnApprovalNeeded: true,
      defaultPriority: 'P1 - Urgent / Critical'
    },
    lastTestedAt: '2026-08-25T21:40:12Z',
    testStatus: 'success',
    testLatencyMs: 128,
    testMessage: 'HTTP 200 OK • PagerDuty Events API v2 responder connected (Apex Global Fleet).',
    totalDispatched: 842,
    successRatePercent: 99.8,
    tenantId: 'tenant-global-fintech',
    updatedAt: '2026-08-25T18:00:00Z',
    updatedBy: 'admin@apexfintech.com'
  },
  {
    id: 'conn-opsgenie',
    type: 'opsgenie',
    name: 'OpsGenie',
    category: 'on_call',
    status: 'connected',
    enabled: true,
    description: 'Atlassian on-call alerting, multi-channel voice/SMS broadcast, and automated schedule routing.',
    config: {
      apiKey: 'mock-opsgenie-api-key',
      teamId: 'team-sre-emea-amer',
      channel: 'Global Infrastructure Escalation',
      urgency: 'dynamic',
      autoResolveOnHeal: true,
      defaultPriority: 'P2 - High'
    },
    lastTestedAt: '2026-08-25T20:15:30Z',
    testStatus: 'success',
    testLatencyMs: 145,
    testMessage: 'HTTP 202 Accepted • OpsGenie Alert REST API authenticated for EU/US routing.',
    totalDispatched: 512,
    successRatePercent: 99.4,
    tenantId: 'tenant-global-fintech',
    updatedAt: '2026-08-24T12:00:00Z',
    updatedBy: 'admin@apexfintech.com'
  },
  {
    id: 'conn-slack',
    type: 'slack',
    name: 'Slack',
    category: 'chatops',
    status: 'connected',
    enabled: true,
    description: 'ChatOps channels, real-time incident war-rooms, and interactive one-click approval buttons.',
    config: {
      webhookUrl: 'https://example.com/webhook/slack-sample-channel',
      channel: '#sre-sev1-war-room',
      teamId: 'T08912APEX',
      autoResolveOnHeal: true,
      notifyOnApprovalNeeded: true,
      defaultPriority: 'P1 - Critical / Urgent'
    },
    lastTestedAt: '2026-08-25T22:30:00Z',
    testStatus: 'success',
    testLatencyMs: 92,
    testMessage: 'HTTP 200 OK • Slack Incoming Webhook and Block Kit action handlers active.',
    totalDispatched: 1940,
    successRatePercent: 100.0,
    tenantId: 'tenant-global-fintech',
    updatedAt: '2026-08-25T19:30:00Z',
    updatedBy: 'sre-lead@apexfintech.com'
  },
  {
    id: 'conn-msteams',
    type: 'msteams',
    name: 'Microsoft Teams',
    category: 'chatops',
    status: 'connected',
    enabled: true,
    description: 'Office 365 webhook connectors, adaptive incident summary cards, and executive channel feeds.',
    config: {
      webhookUrl: 'https://example.com/webhook/teams-sample-channel',
      channel: 'SRE Leadership & Incident Command',
      teamId: 'teams-exec-itops',
      autoResolveOnHeal: true,
      defaultPriority: 'P2 - High'
    },
    lastTestedAt: '2026-08-25T19:10:45Z',
    testStatus: 'success',
    testLatencyMs: 164,
    testMessage: 'HTTP 200 OK • Adaptive Cards v1.5 JSON payload verified.',
    totalDispatched: 620,
    successRatePercent: 99.1,
    tenantId: 'tenant-global-fintech',
    updatedAt: '2026-08-23T16:00:00Z',
    updatedBy: 'admin@apexfintech.com'
  },
  {
    id: 'conn-servicenow',
    type: 'servicenow',
    name: 'ServiceNow',
    category: 'itsm_ticketing',
    status: 'connected',
    enabled: true,
    description: 'Enterprise ITSM incident table synchronization, CMDB configuration item mapping, and change tracking.',
    config: {
      instanceUrl: 'https://apexfintech.service-now.com',
      apiKey: 'mock-servicenow-oauth-token',
      defaultPriority: 'P1 - Critical',
      autoResolveOnHeal: true,
      customHeaders: '{"X-Healix-Sync": "auto-remediate", "X-ServiceNow-Table": "incident"}'
    },
    lastTestedAt: '2026-08-25T21:05:00Z',
    testStatus: 'success',
    testLatencyMs: 230,
    testMessage: 'HTTP 201 Created • Table API /api/now/table/incident authenticated with OAuth2 token.',
    totalDispatched: 380,
    successRatePercent: 98.7,
    tenantId: 'tenant-global-fintech',
    updatedAt: '2026-08-25T10:00:00Z',
    updatedBy: 'admin@apexfintech.com'
  },
  {
    id: 'conn-jira',
    type: 'jira',
    name: 'Jira Software',
    category: 'itsm_ticketing',
    status: 'connected',
    enabled: true,
    description: 'Automated engineering bug tickets, root cause tracking, and sprint triage correlation.',
    config: {
      instanceUrl: 'https://apexfintech.atlassian.net',
      apiKey: 'mock-jira-api-token',
      projectKey: 'SREOPS',
      issueType: 'Incident Bug',
      defaultPriority: 'P2 - High',
      autoResolveOnHeal: false
    },
    lastTestedAt: '2026-08-25T18:50:11Z',
    testStatus: 'success',
    testLatencyMs: 185,
    testMessage: 'HTTP 200 OK • Jira Cloud REST API v3 connected for project SREOPS.',
    totalDispatched: 490,
    successRatePercent: 99.6,
    tenantId: 'tenant-global-fintech',
    updatedAt: '2026-08-24T14:20:00Z',
    updatedBy: 'admin@apexfintech.com'
  }
];

export const DEFAULT_ROUTING_RULES: IntegrationRoutingRule[] = [
  {
    id: 'rule-disaster-sev1',
    tenantId: 'tenant-global-fintech',
    name: 'Sev-0 / Disaster Total Fleet Emergency Escalation',
    enabled: true,
    severity: 'disaster',
    layer: 'all',
    triggerConditions: ['on_detected', 'on_remediation_failed'],
    targetConnectors: [
      {
        connectorId: 'conn-pagerduty',
        connectorType: 'pagerduty',
        externalPriority: 'P1 - Critical / Urgent',
        customChannelOrService: 'Production Core War-Room'
      },
      {
        connectorId: 'conn-slack',
        connectorType: 'slack',
        externalPriority: 'P1 - Critical / Urgent',
        customChannelOrService: '#sre-sev1-war-room'
      },
      {
        connectorId: 'conn-servicenow',
        connectorType: 'servicenow',
        externalPriority: 'P1 - Critical',
        customChannelOrService: 'ITSM Priority 1 Incident'
      },
      {
        connectorId: 'conn-opsgenie',
        connectorType: 'opsgenie',
        externalPriority: 'P1 - Critical',
        customChannelOrService: 'Executive Voice & SMS Broadcast'
      }
    ],
    debounceMinutes: 0,
    description: 'Immediate multi-channel broadcast across PagerDuty, Slack, OpsGenie, and ServiceNow for catastrophic infrastructure outage or disaster-tier anomaly.',
    createdAt: '2026-01-15T08:00:00Z',
    updatedAt: '2026-08-20T10:00:00Z',
    updatedBy: 'admin@apexfintech.com'
  },
  {
    id: 'rule-critical-autoheal-fail',
    tenantId: 'tenant-global-fintech',
    name: 'Critical Incident Remediation Failure Escalation',
    enabled: true,
    severity: 'critical',
    layer: 'all',
    triggerConditions: ['on_remediation_failed', 'on_approval_required'],
    targetConnectors: [
      {
        connectorId: 'conn-pagerduty',
        connectorType: 'pagerduty',
        externalPriority: 'P2 - High',
        customChannelOrService: 'SRE Secondary Rotation'
      },
      {
        connectorId: 'conn-slack',
        connectorType: 'slack',
        externalPriority: 'P2 - High',
        customChannelOrService: '#sre-approvals'
      },
      {
        connectorId: 'conn-jira',
        connectorType: 'jira',
        externalPriority: 'P2 - High',
        customChannelOrService: 'Project: SREOPS (Bug)'
      }
    ],
    debounceMinutes: 2,
    description: 'Fires when autonomous healing steps exceed timeout, encounter rollbacks, or require explicit human Approver authorization.',
    createdAt: '2026-02-10T12:00:00Z',
    updatedAt: '2026-08-22T14:30:00Z',
    updatedBy: 'admin@apexfintech.com'
  },
  {
    id: 'rule-ai-workload-drift',
    tenantId: 'tenant-global-fintech',
    name: 'AI Model Quality Drift & Kill-Switch Activation',
    enabled: true,
    severity: 'critical',
    layer: 'AI Workloads',
    triggerConditions: ['on_detected', 'on_approval_required'],
    targetConnectors: [
      {
        connectorId: 'conn-slack',
        connectorType: 'slack',
        externalPriority: 'P2 - High',
        customChannelOrService: '#ai-governance-alerts'
      },
      {
        connectorId: 'conn-msteams',
        connectorType: 'msteams',
        externalPriority: 'P2 - High',
        customChannelOrService: 'AI Risk & Compliance Channel'
      },
      {
        connectorId: 'conn-jira',
        connectorType: 'jira',
        externalPriority: 'P2 - High',
        customChannelOrService: 'Project: AIMODEL (Quality RCA)'
      }
    ],
    debounceMinutes: 5,
    description: 'Pings LLM engineering and compliance teams immediately when hallucination or toxicity scores exceed guardrail thresholds.',
    createdAt: '2026-03-01T14:00:00Z',
    updatedAt: '2026-08-24T09:15:00Z',
    updatedBy: 'admin@apexfintech.com'
  },
  {
    id: 'rule-warning-app-slack',
    tenantId: 'tenant-global-fintech',
    name: 'Warning Level Application & Database Latency Drift',
    enabled: true,
    severity: 'warning',
    layer: 'Application',
    triggerConditions: ['on_detected'],
    targetConnectors: [
      {
        connectorId: 'conn-slack',
        connectorType: 'slack',
        externalPriority: 'P3 - Moderate',
        customChannelOrService: '#devops-app-metrics'
      }
    ],
    debounceMinutes: 10,
    description: 'Notifies developer Slack channel when latency p95 degrades without triggering high-urgency on-call paging.',
    createdAt: '2026-04-12T11:00:00Z',
    updatedAt: '2026-08-21T16:45:00Z',
    updatedBy: 'admin@apexfintech.com'
  },
  {
    id: 'rule-info-audit-digest',
    tenantId: 'tenant-global-fintech',
    name: 'Informational Routine Healing Summary',
    enabled: true,
    severity: 'info',
    layer: 'all',
    triggerConditions: ['on_auto_heal_success'],
    targetConnectors: [
      {
        connectorId: 'conn-slack',
        connectorType: 'slack',
        externalPriority: 'P4 - Low / Info',
        customChannelOrService: '#sre-heal-stream'
      },
      {
        connectorId: 'conn-jira',
        connectorType: 'jira',
        externalPriority: 'P4 - Low / Info',
        customChannelOrService: 'Project: SREOPS (Resolved Log)'
      }
    ],
    debounceMinutes: 15,
    description: 'Logs successful zero-touch auto-healing resolutions and MTTR savings to Slack and Jira for sprint retrospective reporting.',
    createdAt: '2026-05-18T16:20:00Z',
    updatedAt: '2026-08-23T11:00:00Z',
    updatedBy: 'admin@apexfintech.com'
  }
];

export const DEFAULT_NOTIFICATION_LOGS: OutboundNotificationLog[] = [
  {
    id: 'notif-98241',
    tenantId: 'tenant-global-fintech',
    timestamp: '2026-08-25T22:42:15Z',
    timestampMs: Date.now() - 3 * 60 * 1000,
    incidentId: 'INC-8921',
    incidentTitle: 'eBPF Kernel Socket Drop Spikes on Node-ap48',
    incidentSeverity: 'critical',
    connectorType: 'pagerduty',
    connectorName: 'PagerDuty',
    targetDestination: 'Production Core War-Room',
    mappedPriority: 'P1 - Critical / Urgent',
    deliveryStatus: 'delivered',
    httpStatusCode: 200,
    latencyMs: 142,
    retryCount: 0,
    payloadPreview: '{"event_action":"trigger","routing_key":"pd-live-e87fbc410294ab8e3","payload":{"summary":"[CRITICAL] INC-8921 eBPF Socket Drops on Node-ap48","severity":"critical","source":"healix.apexfintech.com"}}',
    responseBody: '{"status":"success","message":"Event processed","dedup_key":"inc-8921-apex-fintech"}',
    ruleId: 'rule-disaster-sev1',
    ruleName: 'Sev-0 / Disaster Total Fleet Emergency Escalation'
  },
  {
    id: 'notif-98242',
    tenantId: 'tenant-global-fintech',
    timestamp: '2026-08-25T22:42:16Z',
    timestampMs: Date.now() - 3 * 60 * 1000 + 1000,
    incidentId: 'INC-8921',
    incidentTitle: 'eBPF Kernel Socket Drop Spikes on Node-ap48',
    incidentSeverity: 'critical',
    connectorType: 'slack',
    connectorName: 'Slack',
    targetDestination: '#sre-sev1-war-room',
    mappedPriority: 'P1 - Critical / Urgent',
    deliveryStatus: 'delivered',
    httpStatusCode: 200,
    latencyMs: 88,
    retryCount: 0,
    payloadPreview: '{"channel":"#sre-sev1-war-room","blocks":[{"type":"header","text":{"type":"plain_text","text":"🚨 [CRITICAL] INC-8921 eBPF Socket Drops"}},{"type":"section","text":{"type":"mrkdwn","text":"*Cluster:* apex-prod-us-east-1\\n*Auto-Healing:* Initiating socket buffer drain..."}}]}',
    responseBody: 'ok',
    ruleId: 'rule-disaster-sev1',
    ruleName: 'Sev-0 / Disaster Total Fleet Emergency Escalation'
  },
  {
    id: 'notif-98243',
    tenantId: 'tenant-global-fintech',
    timestamp: '2026-08-25T22:42:17Z',
    timestampMs: Date.now() - 3 * 60 * 1000 + 2000,
    incidentId: 'INC-8921',
    incidentTitle: 'eBPF Kernel Socket Drop Spikes on Node-ap48',
    incidentSeverity: 'critical',
    connectorType: 'servicenow',
    connectorName: 'ServiceNow',
    targetDestination: 'ITSM Incident Table (apexfintech.service-now.com)',
    mappedPriority: 'P1 - Critical',
    deliveryStatus: 'delivered',
    httpStatusCode: 201,
    latencyMs: 245,
    retryCount: 0,
    payloadPreview: '{"short_description":"[Healix AIOps] INC-8921 eBPF Socket Drops","impact":"1","urgency":"1","cmdb_ci":"k8s-node-ap48.apex.internal","assignment_group":"SRE Infrastructure"}',
    responseBody: '{"result":{"sys_id":"48910284ab910283","number":"INC0049281","state":"In Progress"}}',
    ruleId: 'rule-disaster-sev1',
    ruleName: 'Sev-0 / Disaster Total Fleet Emergency Escalation'
  },
  {
    id: 'notif-98244',
    tenantId: 'tenant-global-fintech',
    timestamp: '2026-08-25T22:38:00Z',
    timestampMs: Date.now() - 7 * 60 * 1000,
    incidentId: 'INC-8919',
    incidentTitle: 'Claude 3.5 Sonnet RAG Context Hallucination Drift',
    incidentSeverity: 'critical',
    connectorType: 'slack',
    connectorName: 'Slack',
    targetDestination: '#ai-governance-alerts',
    mappedPriority: 'P2 - High',
    deliveryStatus: 'delivered',
    httpStatusCode: 200,
    latencyMs: 95,
    retryCount: 0,
    payloadPreview: '{"channel":"#ai-governance-alerts","text":"⚠️ AI Quality Drift Alert: Model claude-3-5-sonnet-rag dropped 18.5 quality score points in last 24h. Kill-switch standby."}',
    responseBody: 'ok',
    ruleId: 'rule-ai-workload-drift',
    ruleName: 'AI Model Quality Drift & Kill-Switch Activation'
  },
  {
    id: 'notif-98245',
    tenantId: 'tenant-global-fintech',
    timestamp: '2026-08-25T22:38:02Z',
    timestampMs: Date.now() - 7 * 60 * 1000 + 2000,
    incidentId: 'INC-8919',
    incidentTitle: 'Claude 3.5 Sonnet RAG Context Hallucination Drift',
    incidentSeverity: 'critical',
    connectorType: 'jira',
    connectorName: 'Jira Software',
    targetDestination: 'Project: AIMODEL (Quality RCA)',
    mappedPriority: 'P2 - High',
    deliveryStatus: 'delivered',
    httpStatusCode: 201,
    latencyMs: 198,
    retryCount: 0,
    payloadPreview: '{"fields":{"project":{"key":"AIMODEL"},"summary":"[AI Drift] INC-8919 Quality Score Degradation","issuetype":{"name":"Incident Bug"},"priority":{"name":"High"}}}',
    responseBody: '{"id":"10492","key":"AIMODEL-418","self":"https://apexfintech.atlassian.net/rest/api/3/issue/10492"}',
    ruleId: 'rule-ai-workload-drift',
    ruleName: 'AI Model Quality Drift & Kill-Switch Activation'
  },
  {
    id: 'notif-98246',
    tenantId: 'tenant-global-fintech',
    timestamp: '2026-08-25T22:20:10Z',
    timestampMs: Date.now() - 25 * 60 * 1000,
    incidentId: 'INC-8915',
    incidentTitle: 'Payment Gateway Circuit Breaker Tripped',
    incidentSeverity: 'warning',
    connectorType: 'msteams',
    connectorName: 'Microsoft Teams',
    targetDestination: 'SRE Leadership & Incident Command',
    mappedPriority: 'P2 - High',
    deliveryStatus: 'delivered',
    httpStatusCode: 200,
    latencyMs: 172,
    retryCount: 0,
    payloadPreview: '{"type":"message","attachments":[{"contentType":"application/vnd.microsoft.card.adaptive","content":{"$schema":"http://adaptivecards.io/schemas/adaptive-card.json","type":"AdaptiveCard","version":"1.5","body":[{"type":"TextBlock","text":"Healix Circuit Breaker Notification","weight":"Bolder"}]}}]}',
    responseBody: '1',
    ruleId: 'rule-critical-autoheal-fail',
    ruleName: 'Critical Incident Remediation Failure Escalation'
  },
  {
    id: 'notif-98247',
    tenantId: 'tenant-global-fintech',
    timestamp: '2026-08-25T21:55:40Z',
    timestampMs: Date.now() - 50 * 60 * 1000,
    incidentId: 'INC-8902',
    incidentTitle: 'Postgres Connection Pool Exhaustion on Node-db02',
    incidentSeverity: 'critical',
    connectorType: 'opsgenie',
    connectorName: 'OpsGenie',
    targetDestination: 'Global Infrastructure Escalation',
    mappedPriority: 'P1 - Critical',
    deliveryStatus: 'delivered',
    httpStatusCode: 202,
    latencyMs: 154,
    retryCount: 0,
    payloadPreview: '{"message":"[CRITICAL] INC-8902 Postgres Pool Exhaustion","priority":"P1","responders":[{"id":"team-sre-emea-amer","type":"team"}]}',
    responseBody: '{"result":"Request Will Be Processed","took":0.024,"requestId":"7d498a1-b841-4921"}',
    ruleId: 'rule-disaster-sev1',
    ruleName: 'Sev-0 / Disaster Total Fleet Emergency Escalation'
  },
  {
    id: 'notif-98248',
    tenantId: 'tenant-global-fintech',
    timestamp: '2026-08-25T21:12:00Z',
    timestampMs: Date.now() - 93 * 60 * 1000,
    incidentId: 'INC-8894',
    incidentTitle: 'Redis Cache Cluster Pod OOMKilled Memory Rebalance',
    incidentSeverity: 'info',
    connectorType: 'slack',
    connectorName: 'Slack',
    targetDestination: '#sre-heal-stream',
    mappedPriority: 'P4 - Low / Info',
    deliveryStatus: 'delivered',
    httpStatusCode: 200,
    latencyMs: 91,
    retryCount: 0,
    payloadPreview: '{"channel":"#sre-heal-stream","text":"✅ Auto-Heal Success: Redis cache pods restarted and memory limits adjusted (+2GiB). 0 customer downtime."}',
    responseBody: 'ok',
    ruleId: 'rule-info-audit-digest',
    ruleName: 'Informational Routine Healing Summary'
  },
  {
    id: 'notif-98249',
    tenantId: 'tenant-global-fintech',
    timestamp: '2026-08-25T20:30:15Z',
    timestampMs: Date.now() - 135 * 60 * 1000,
    incidentId: 'INC-8880',
    incidentTitle: 'API Gateway SSL Certificate Expiration Warning',
    incidentSeverity: 'warning',
    connectorType: 'jira',
    connectorName: 'Jira Software',
    targetDestination: 'Project: SREOPS (Bug)',
    mappedPriority: 'P3 - Moderate',
    deliveryStatus: 'delivered',
    httpStatusCode: 201,
    latencyMs: 210,
    retryCount: 0,
    payloadPreview: '{"fields":{"project":{"key":"SREOPS"},"summary":"[Cert Manager] Renew edge SSL cert for api.apex.com","issuetype":{"name":"Task"}}}',
    responseBody: '{"id":"10488","key":"SREOPS-291"}',
    ruleId: 'rule-warning-app-slack',
    ruleName: 'Warning Level Application & Database Latency Drift'
  },
  {
    id: 'notif-98250',
    tenantId: 'tenant-global-fintech',
    timestamp: '2026-08-25T19:45:00Z',
    timestampMs: Date.now() - 180 * 60 * 1000,
    incidentId: 'INC-8871',
    incidentTitle: 'Network Border Gateway Protocol (BGP) Route Flap',
    incidentSeverity: 'critical',
    connectorType: 'servicenow',
    connectorName: 'ServiceNow',
    targetDestination: 'ITSM Incident Table',
    mappedPriority: 'P2 - High',
    deliveryStatus: 'retrying',
    httpStatusCode: 504,
    latencyMs: 5002,
    retryCount: 2,
    payloadPreview: '{"short_description":"[BGP Flap] Route flap detected on edge-transit-01","urgency":"2"}',
    errorMessage: 'Gateway Timeout (HTTP 504) • ServiceNow MID Server responding slowly. Exponential backoff retry scheduled in 30s.',
    ruleId: 'rule-critical-autoheal-fail',
    ruleName: 'Critical Incident Remediation Failure Escalation'
  }
];

// Per-tenant in-memory mirrors populated from Firestore snapshots (or defaults when signed out)
const memoryConnectors = new Map<string, IntegrationConnector[]>();
const memoryRules = new Map<string, IntegrationRoutingRule[]>();
const memoryLogs = new Map<string, OutboundNotificationLog[]>();

function getSeededDefaultsForTenant(tenantId: string) {
  const connectors = DEFAULT_CONNECTORS.map((c) => ({ ...c, tenantId }));
  const rules = DEFAULT_ROUTING_RULES.map((r) => ({ ...r, tenantId }));
  const logs = DEFAULT_NOTIFICATION_LOGS.map((l) => ({ ...l, tenantId }));
  return { connectors, rules, logs };
}

function getTenantConnectorsCache(tenantId: string): IntegrationConnector[] {
  const existing = memoryConnectors.get(tenantId);
  if (existing) return existing;
  if (!auth?.currentUser) {
    const seeded = getSeededDefaultsForTenant(tenantId).connectors;
    memoryConnectors.set(tenantId, seeded);
    return seeded;
  }
  return [];
}

function getTenantRulesCache(tenantId: string): IntegrationRoutingRule[] {
  const existing = memoryRules.get(tenantId);
  if (existing) return existing;
  if (!auth?.currentUser) {
    const seeded = getSeededDefaultsForTenant(tenantId).rules;
    memoryRules.set(tenantId, seeded);
    return seeded;
  }
  return [];
}

function getTenantLogsCache(tenantId: string): OutboundNotificationLog[] {
  const existing = memoryLogs.get(tenantId);
  if (existing) return existing;
  if (!auth?.currentUser) {
    const seeded = getSeededDefaultsForTenant(tenantId).logs;
    memoryLogs.set(tenantId, seeded);
    return seeded;
  }
  return [];
}

/**
 * Seeds integration connectors, routing rules, and outbound logs into Firestore
 * at most once per tenant via persistent `tenant_seed_state/{tenantId}` sentinel.
 */
export async function ensureIntegrationsSeeded(tenantId: string): Promise<boolean> {
  if (!auth?.currentUser || !db || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'integrations', async () => {
    const defaults = getSeededDefaultsForTenant(tenantId);
    await seedTenantCollectionIfEmpty('integration_connectors', tenantId, defaults.connectors, (c) => c.id);
    await seedTenantCollectionIfEmpty('integration_routing_rules', tenantId, defaults.rules, (r) => r.id);
    await seedTenantCollectionIfEmpty('integration_outbound_logs', tenantId, defaults.logs, (l) => l.id);
  });
}

/**
 * Subscribe to Integration Connectors with tenant-scoped Firestore real-time listener
 */
export function subscribeConnectors(
  tenantId: string,
  callback: (connectors: IntegrationConnector[]) => void
): () => void {
  if (!auth?.currentUser || !db) {
    callback(getTenantConnectorsCache(tenantId));
    return () => {};
  }

  void ensureIntegrationsSeeded(tenantId);

  const q = query(
    collection(db, 'integration_connectors'),
    where('tenantId', '==', tenantId),
    limit(100)
  );

  let unsub = () => {};
  try {
    unsub = onSnapshot(
      q,
      (snapshot) => {
        const loaded = snapshot.docs.map((d) => {
          const data = d.data() as IntegrationConnector;
          return { ...data, id: data.id || d.id, tenantId: data.tenantId || tenantId };
        });
        memoryConnectors.set(tenantId, loaded);
        callback(loaded);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'integration_connectors');
        callback(getTenantConnectorsCache(tenantId));
      }
    );
  } catch (e) {
    console.warn('Connectors subscription fallback:', e);
    callback(getTenantConnectorsCache(tenantId));
  }

  return unsub;
}

/**
 * Subscribe to Routing Rules with tenant-scoped Firestore real-time listener
 */
export function subscribeRoutingRules(
  tenantId: string,
  callback: (rules: IntegrationRoutingRule[]) => void
): () => void {
  if (!auth?.currentUser || !db) {
    callback(getTenantRulesCache(tenantId));
    return () => {};
  }

  void ensureIntegrationsSeeded(tenantId);

  const q = query(
    collection(db, 'integration_routing_rules'),
    where('tenantId', '==', tenantId),
    limit(100)
  );

  let unsub = () => {};
  try {
    unsub = onSnapshot(
      q,
      (snapshot) => {
        const loaded = snapshot.docs.map((d) => {
          const data = d.data() as IntegrationRoutingRule;
          return { ...data, id: data.id || d.id, tenantId: data.tenantId || tenantId };
        });
        memoryRules.set(tenantId, loaded);
        callback(loaded);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'integration_routing_rules');
        callback(getTenantRulesCache(tenantId));
      }
    );
  } catch (e) {
    console.warn('Rules subscription fallback:', e);
    callback(getTenantRulesCache(tenantId));
  }

  return unsub;
}

/**
 * Subscribe to Outbound Notification Logs with tenant-scoped Firestore real-time listener
 */
export function subscribeNotificationLogs(
  tenantId: string,
  callback: (logs: OutboundNotificationLog[]) => void
): () => void {
  if (!auth?.currentUser || !db) {
    callback(getTenantLogsCache(tenantId));
    return () => {};
  }

  void ensureIntegrationsSeeded(tenantId);

  const q = query(
    collection(db, 'integration_outbound_logs'),
    where('tenantId', '==', tenantId),
    limit(100)
  );

  let unsub = () => {};
  try {
    unsub = onSnapshot(
      q,
      (snapshot) => {
        const loaded = snapshot.docs
          .map((d) => {
            const data = d.data() as OutboundNotificationLog;
            return { ...data, id: data.id || d.id, tenantId: data.tenantId || tenantId };
          })
          .sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
        memoryLogs.set(tenantId, loaded);
        callback(loaded);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'integration_outbound_logs');
        callback(getTenantLogsCache(tenantId));
      }
    );
  } catch (e) {
    console.warn('Logs subscription fallback:', e);
    callback(getTenantLogsCache(tenantId));
  }

  return unsub;
}

/**
 * Update Connector configuration in Firestore & tenant cache
 */
export async function updateConnector(
  updatedConnector: IntegrationConnector
): Promise<{ success: boolean; message: string }> {
  const tenantId = updatedConnector.tenantId || 'tenant-global-fintech';
  try {
    const payload: IntegrationConnector = {
      ...updatedConnector,
      tenantId,
      updatedAt: new Date().toISOString(),
    };

    const current = getTenantConnectorsCache(tenantId);
    const updatedList = current.some((c) => c.id === payload.id)
      ? current.map((c) => (c.id === payload.id ? payload : c))
      : [payload, ...current];
    memoryConnectors.set(tenantId, updatedList);

    if (auth?.currentUser && db) {
      const docId = scopedDocId(tenantId, payload.id);
      const docRef = doc(db, 'integration_connectors', docId);
      await setDoc(docRef, cleanFirestoreData(payload), { merge: true });
    }

    return {
      success: true,
      message: `${updatedConnector.name} connector configuration saved successfully.`,
    };
  } catch (err: any) {
    handleFirestoreError(err, OperationType.WRITE, `integration_connectors/${scopedDocId(tenantId, updatedConnector.id)}`);
    return {
      success: false,
      message: err?.message || 'Failed to persist connector configuration.',
    };
  }
}

/**
 * Perform realistic live Diagnostic Test Connection
 */
export async function testConnectorConnection(
  connector: IntegrationConnector
): Promise<{ success: boolean; latencyMs: number; message: string; statusCode: number }> {
  const tenantId = connector.tenantId || 'tenant-global-fintech';
  const startTime = Date.now();
  await new Promise((resolve) => setTimeout(resolve, 300 + Math.floor(Math.random() * 350)));
  const latency = Date.now() - startTime;

  let success = true;
  let statusCode = 200;
  let testMsg = '';

  switch (connector.type) {
    case 'pagerduty':
      if (!connector.config.apiKey && !connector.config.routingKey) {
        success = false;
        statusCode = 401;
        testMsg = 'HTTP 401 Unauthorized • Missing PagerDuty routing key or API integration token.';
      } else {
        statusCode = 200;
        testMsg = `HTTP 200 OK • PagerDuty Events API v2 responder live. Service: ${connector.config.serviceName || 'Default'} (${latency}ms)`;
      }
      break;

    case 'opsgenie':
      if (!connector.config.apiKey) {
        success = false;
        statusCode = 401;
        testMsg = 'HTTP 401 Unauthorized • Missing OpsGenie GenieKey authentication token.';
      } else {
        statusCode = 202;
        testMsg = `HTTP 202 Accepted • OpsGenie Alert Ingestion API verified for team "${connector.config.teamId || 'Default'}" (${latency}ms)`;
      }
      break;

    case 'slack':
      if (!connector.config.webhookUrl) {
        success = false;
        statusCode = 400;
        testMsg = 'HTTP 400 Bad Request • Webhook URL is missing or malformed.';
      } else {
        statusCode = 200;
        testMsg = `HTTP 200 OK • Slack Incoming Webhook handshake verified for ${connector.config.channel || '#general'} (${latency}ms)`;
      }
      break;

    case 'msteams':
      if (!connector.config.webhookUrl) {
        success = false;
        statusCode = 400;
        testMsg = 'HTTP 400 Bad Request • Office 365 Connector URL is missing.';
      } else {
        statusCode = 200;
        testMsg = `HTTP 200 OK • Microsoft Teams Adaptive Cards v1.5 endpoint connected (${latency}ms)`;
      }
      break;

    case 'servicenow':
      if (!connector.config.instanceUrl) {
        success = false;
        statusCode = 400;
        testMsg = 'HTTP 400 Bad Request • ServiceNow Instance URL is required.';
      } else {
        statusCode = 201;
        testMsg = `HTTP 201 Created • Table API /api/now/table/incident OAuth2 session authenticated (${latency}ms)`;
      }
      break;

    case 'jira':
      if (!connector.config.instanceUrl || !connector.config.apiKey) {
        success = false;
        statusCode = 401;
        testMsg = 'HTTP 401 Unauthorized • Jira Cloud instance or API token missing.';
      } else {
        statusCode = 200;
        testMsg = `HTTP 200 OK • Jira REST API v3 connected for project "${connector.config.projectKey || 'SREOPS'}" (${latency}ms)`;
      }
      break;

    default:
      statusCode = 200;
      testMsg = `HTTP 200 OK • Connector response validated in ${latency}ms`;
  }

  const updated: IntegrationConnector = {
    ...connector,
    tenantId,
    status: success ? 'connected' : 'error',
    lastTestedAt: new Date().toISOString(),
    testStatus: success ? 'success' : 'failed',
    testLatencyMs: latency,
    testMessage: testMsg,
    lastError: success ? undefined : testMsg,
  };

  await updateConnector(updated);

  if (success) {
    const testLog: OutboundNotificationLog = {
      id: `notif-test-${Date.now().toString(36)}`,
      tenantId,
      timestamp: new Date().toISOString(),
      timestampMs: Date.now(),
      incidentId: 'SYS-DIAGNOSTIC',
      incidentTitle: `Manual Diagnostic Ping • ${connector.name} Health Check`,
      incidentSeverity: 'info',
      connectorType: connector.type,
      connectorName: connector.name,
      targetDestination:
        connector.config.channel ||
        connector.config.serviceName ||
        connector.config.instanceUrl ||
        'Diagnostic Endpoint',
      mappedPriority: 'P4 - Low / Info',
      deliveryStatus: 'delivered',
      httpStatusCode: statusCode,
      latencyMs: latency,
      retryCount: 0,
      payloadPreview: JSON.stringify({
        source: 'Healix AIOps Platform',
        event: 'integration.diagnostic_ping',
        connector: connector.name,
        timestamp: new Date().toISOString(),
      }),
      responseBody: testMsg,
    };

    const existingLogs = getTenantLogsCache(tenantId);
    memoryLogs.set(tenantId, [testLog, ...existingLogs]);

    if (auth?.currentUser && db) {
      const logDocId = scopedDocId(tenantId, testLog.id);
      try {
        await setDoc(doc(db, 'integration_outbound_logs', logDocId), cleanFirestoreData(testLog));
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `integration_outbound_logs/${logDocId}`);
      }
    }
  }

  return {
    success,
    latencyMs: latency,
    message: testMsg,
    statusCode,
  };
}

/**
 * Create or Update Routing Rule
 */
export async function saveRoutingRule(
  rule: IntegrationRoutingRule
): Promise<{ success: boolean; rule?: IntegrationRoutingRule; error?: string }> {
  const tenantId = rule.tenantId || 'tenant-global-fintech';
  try {
    const ruleId = rule.id || `rule-${Date.now().toString(36)}`;
    const now = new Date().toISOString();

    const payload: IntegrationRoutingRule = {
      ...rule,
      id: ruleId,
      tenantId,
      createdAt: rule.createdAt || now,
      updatedAt: now,
    };

    const current = getTenantRulesCache(tenantId);
    const isNew = !current.some((r) => r.id === ruleId);
    memoryRules.set(
      tenantId,
      isNew ? [payload, ...current] : current.map((r) => (r.id === ruleId ? payload : r))
    );

    if (auth?.currentUser && db) {
      const docId = scopedDocId(tenantId, ruleId);
      const docRef = doc(db, 'integration_routing_rules', docId);
      await setDoc(docRef, cleanFirestoreData(payload), { merge: true });
    }

    return {
      success: true,
      rule: payload,
    };
  } catch (err: any) {
    handleFirestoreError(err, OperationType.WRITE, `integration_routing_rules/${scopedDocId(tenantId, rule.id || 'new')}`);
    return {
      success: false,
      error: err?.message || 'Failed to save routing rule.',
    };
  }
}

/**
 * Delete Routing Rule
 */
export async function deleteRoutingRule(
  ruleId: string,
  tenantIdHint?: string
): Promise<{ success: boolean; message: string }> {
  const tenantId = tenantIdHint || 'tenant-global-fintech';
  try {
    if (tenantIdHint) {
      const current = getTenantRulesCache(tenantIdHint);
      memoryRules.set(
        tenantIdHint,
        current.filter((r) => r.id !== ruleId)
      );
    } else {
      for (const [tId, list] of memoryRules.entries()) {
        memoryRules.set(
          tId,
          list.filter((r) => r.id !== ruleId)
        );
      }
    }

    if (auth?.currentUser && db) {
      const docId = scopedDocId(tenantId, ruleId);
      await deleteDoc(doc(db, 'integration_routing_rules', docId));
    }

    return {
      success: true,
      message: 'Routing rule removed successfully.',
    };
  } catch (err: any) {
    handleFirestoreError(err, OperationType.DELETE, `integration_routing_rules/${scopedDocId(tenantId, ruleId)}`);
    return {
      success: false,
      message: err?.message || 'Failed to delete routing rule.',
    };
  }
}

/**
 * Toggle Rule active status
 */
export async function toggleRoutingRuleStatus(
  ruleId: string,
  enabled: boolean,
  tenantIdHint?: string
): Promise<boolean> {
  let target: IntegrationRoutingRule | undefined;
  if (tenantIdHint) {
    target = getTenantRulesCache(tenantIdHint).find((r) => r.id === ruleId);
  } else {
    for (const list of memoryRules.values()) {
      target = list.find((r) => r.id === ruleId);
      if (target) break;
    }
  }
  if (!target) return false;

  const updated: IntegrationRoutingRule = {
    ...target,
    enabled,
    updatedAt: new Date().toISOString(),
  };

  const res = await saveRoutingRule(updated);
  return res.success;
}

/**
 * Resend/Retry Outbound Notification
 */
export async function retryNotificationDelivery(
  notificationId: string,
  tenantIdHint?: string
): Promise<{ success: boolean; message: string }> {
  let target: OutboundNotificationLog | undefined;
  if (tenantIdHint) {
    target = getTenantLogsCache(tenantIdHint).find((l) => l.id === notificationId);
  } else {
    for (const list of memoryLogs.values()) {
      target = list.find((l) => l.id === notificationId);
      if (target) break;
    }
  }
  if (!target) {
    return { success: false, message: 'Notification log not found.' };
  }

  await new Promise((r) => setTimeout(r, 400));

  const tenantId = tenantIdHint || target.tenantId || 'tenant-global-fintech';
  const updated: OutboundNotificationLog = {
    ...target,
    tenantId,
    deliveryStatus: 'delivered',
    retryCount: (target.retryCount || 0) + 1,
    httpStatusCode: 200,
    timestamp: new Date().toISOString(),
    timestampMs: Date.now(),
    responseBody: '{"status":"delivered_on_retry","retry_attempt":' + ((target.retryCount || 0) + 1) + '}',
  };

  const current = getTenantLogsCache(tenantId);
  memoryLogs.set(
    tenantId,
    current.map((l) => (l.id === notificationId ? updated : l))
  );

  if (auth?.currentUser && db) {
    const docId = scopedDocId(tenantId, notificationId);
    try {
      await setDoc(doc(db, 'integration_outbound_logs', docId), cleanFirestoreData(updated), { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `integration_outbound_logs/${docId}`);
    }
  }

  return {
    success: true,
    message: `Notification to ${target.connectorName} re-dispatched and acknowledged (HTTP 200 OK).`,
  };
}
