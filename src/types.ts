export type UserRole = 
  | 'super_admin' 
  | 'tenant_admin' 
  | 'ops_engineer' 
  | 'approver' 
  | 'auditor' 
  | 'viewer';

export type TenantStatus = 'active' | 'suspended' | 'provisioning' | 'archived';
export type TenantTier = 'Enterprise' | 'Scale' | 'Starter';

export type InfrastructureEnvironment = 'all' | 'on_prem' | 'public_cloud';
export type DeploymentEnvironment = 'on_prem' | 'public_cloud';
export type DeploymentModel = 'Hybrid' | 'On-Premises' | 'Public Cloud';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  tier: TenantTier;
  status: TenantStatus;
  userCount: number;
  region: string;
  clusterCount: number;
  onPremSites?: number;
  deploymentModel?: DeploymentModel;
  activeIncidents: number;
  totalIncidentsAllTime: number;
  autoRemediationsCount: number;
  tokenSpendMonthlyUSD: number;
  tokenTokensMonthlyM: number;
  adminEmail: string;
  description?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface TenantUserItem {
  uid: string;
  email: string;
  displayName: string;
  tenantId: string;
  role: UserRole;
  department: string;
  status: 'active' | 'suspended' | 'pending';
  lastLoginAt: string;
  createdAt: string;
  avatarUrl?: string;
}

export interface TenantUsageMetric {
  tenantId: string;
  tenantName: string;
  tier: TenantTier;
  status: TenantStatus;
  region: string;
  clusterCount: number;
  userCount: number;
  totalIncidents: number;
  autoRemediations: number;
  healSuccessRate: number;
  tokenSpendUSD: number;
  tokensConsumedM: number;
  mttrMinutes: number;
}

export interface GlobalFleetUsageSummary {
  totalTenants: number;
  activeTenantsCount: number;
  suspendedTenantsCount: number;
  totalClusters: number;
  totalUsers: number;
  totalIncidents: number;
  totalAutoRemediations: number;
  globalAutoHealRate: number;
  totalTokenSpendUSD: number;
  totalTokensConsumedM: number;
  avgMttrMinutes: number;
  monthlyGrowthPercent: number;
  historicalTrends: {
    month: string;
    incidents: number;
    autoRemediations: number;
    spendUSD: number;
    tokensM: number;
    tenants: number;
  }[];
  tierDistribution: {
    tier: TenantTier;
    count: number;
    spendUSD: number;
    color: string;
  }[];
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  tenantId: string;
  role: UserRole;
  department?: string;
  status: 'active' | 'suspended' | 'pending';
  lastLoginAt?: string;
  createdAt?: string;
}

export type ModuleAction = 'read' | 'write' | 'approve' | 'delete' | 'admin';

export type ModuleId = 
  | 'overview'
  | 'decision_engine'
  | 'observability'
  | 'correlation'
  | 'remediation'
  | 'ai_governance'
  | 'ai_intelligence'
  | 'knowledge_base'
  | 'multi_tenant'
  | 'integrations'
  | 'audit'
  | 'finops'
  | 'settings'
  | 'gemini_chat'
  | 'on_call'
  | 'status_page'
  | 'onboarding'
  | 'api_explorer';

export interface RolePermission {
  role: UserRole;
  name: string;
  description: string;
  badgeColor: string;
  allowedModules: ModuleId[];
  moduleActions: Record<ModuleId, ModuleAction[]>;
  canApproveHighRisk: boolean;
  canManageTenants: boolean;
  canManageUsers: boolean;
  canViewAuditLogs: boolean;
}

export type IncidentSeverity = 'info' | 'warning' | 'critical' | 'disaster';
export type IncidentStatus = 'detecting' | 'analyzing' | 'auto_healing' | 'healed' | 'pending_approval' | 'investigating';
export type MonitoringLayer = 'Network' | 'Operating System' | 'OS' | 'Application' | 'Application & Middleware' | 'User Interface' | 'AI Workloads' | 'AI / LLM Workloads' | 'Compute' | 'Database' | 'Cloud Infrastructure';

export interface AssignedEngineer {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  role: string;
  initials: string;
  avatarUrl?: string;
}

export interface IncidentRecord {
  id: string;
  title: string;
  service: string;
  cluster: string;
  layer: MonitoringLayer;
  severity: IncidentSeverity;
  status: IncidentStatus;
  assignedEngineer: AssignedEngineer;
  detectedAt: string;
  detectedTimeRelative: string;
  detectedTimestamp: number;
  healProgress?: number;
  actionTaken?: string;
  rootCauseCandidate?: string;
  remediationPlan?: string;
  riskLevel: 'low' | 'medium' | 'high';
  timeSaved?: string;
  mttrSavedSeconds?: number;
  tenantId: string;
  environment?: DeploymentEnvironment;
  siteLabel?: string;
  awsService?: 'EC2' | 'RDS' | 'ALB' | 'Lambda' | 'ECS' | 'EKS' | 'API Gateway' | 'S3' | 'VPC' | 'NAT Gateway' | 'VMware ESXi' | 'Bare-Metal Linux' | 'Cisco Nexus' | 'NetApp SAN' | 'OpenShift';
  awsMetrics?: Record<string, string | number>;
  resolvedAt?: string;
  resolvedTimestamp?: number;
  isSeeded?: boolean;
}

export interface SystemLayerHealth {
  id: string;
  layer: MonitoringLayer;
  status: 'healthy' | 'degraded' | 'critical';
  uptimePercent: number;
  latencyMs?: number;
  errorRatePercent?: number;
  description: string;
  activeAlerts: number;
  lastChecked: string;
  cloudService?: string;
  environmentCoverage?: 'Hybrid' | 'On-Premises' | 'Public Cloud';
}

export interface KpiMetricItem {
  id: string;
  title: string;
  value: string;
  subLabel: string;
  targetLabel: string;
  progressPercent: number;
  icon: 'clock' | 'alert-triangle' | 'zap' | 'dollar-sign' | 'server' | 'database' | 'cpu' | 'shield' | 'activity';
  assignedStaff: AssignedEngineer[];
  overflowCount: number;
  targetModule?: ModuleId;
  trendLabel?: string;
  secondaryInfo?: string;
  breakdown?: Record<string, string | number>;
  isSeeded?: boolean;
}

export type ObservabilityLayer = 
  | 'Compute'
  | 'Database'
  | 'Networking'
  | 'Storage'
  | 'Application'
  | 'Network' 
  | 'Operating System' 
  | 'Application/Middleware' 
  | 'User Interface' 
  | 'AI/LLM Workloads'
  | 'Storage/Database'
  | 'Infrastructure/Virtualization'
  | 'Cloud';

export type ConnectorCategory = 'cloud_native' | 'on_prem' | 'third_party';

export type CloudNativeProvider = 'AWS CloudWatch' | 'Azure Monitor' | 'GCP Operations';
export type OnPremProvider =
  | 'VMware vCenter'
  | 'Red Hat OpenShift'
  | 'Bare-Metal eBPF Agent'
  | 'NetApp / SAN Telemetry'
  | 'SNMPv3 / Cisco Nexus';
export type ThirdPartyProvider = 'Prometheus' | 'Zabbix' | 'Datadog' | 'Wazuh' | 'OpenTelemetry';
export type ConnectorProvider = CloudNativeProvider | OnPremProvider | ThirdPartyProvider;

export type ConnectorStatus = 'connected' | 'error' | 'not_configured';

export interface ObservabilityConnector {
  id: string;
  name: string;
  provider: ConnectorProvider;
  category: ConnectorCategory;
  environment?: DeploymentEnvironment;
  siteLabel?: string;
  layer: ObservabilityLayer;
  status: ConnectorStatus;
  endpoint: string;
  authType: 'api_key' | 'iam_role' | 'bearer_token' | 'agent_daemon';
  metricsCount: number;
  latencyMs: number;
  lastSync: string;
  errorDetails?: string;
  tenantId: string;
  sampleMetrics: string[];
}

export interface MetricTimeSeriesPoint {
  timestamp: string;
  value: number;
  p95?: number;
  baseline?: number;
  threshold?: number;
}

export interface MetricTelemetry {
  id: string;
  name: string;
  displayName: string;
  layer: ObservabilityLayer;
  provider: ConnectorProvider;
  environment?: DeploymentEnvironment;
  siteLabel?: string;
  unit: string;
  currentValue: number;
  formattedValue: string;
  changePercent: number;
  status: 'normal' | 'warning' | 'critical';
  source: string;
  description: string;
  tags: string[];
  history: MetricTimeSeriesPoint[];
}

export type CorrelatedIncidentStatus = 'new' | 'investigating' | 'auto-resolved' | 'escalated';

export interface TimelineEvent {
  id: string;
  timestamp: string;
  relativeTime: string;
  stage: 
    | 'signal_surge' 
    | 'graph_synthesis' 
    | 'root_cause_isolated' 
    | 'blast_radius_calculated' 
    | 'remediation_proposed' 
    | 'status_updated'
    | 'cloudwatch_detection'
    | 'correlation'
    | 'root_cause'
    | 'sop_selection'
    | 'agent_remediation'
    | 'verification';
  title: string;
  description: string;
  source: string;
  confidence?: number;
  status: 'info' | 'warning' | 'alert' | 'success';
}

export interface RawAlertItem {
  id: string;
  source: string;
  message: string;
  timestamp: string;
  severity: IncidentSeverity;
  service: string;
}

export interface RunbookStep {
  stepNumber: number;
  action: string;
  validation: string;
  risk: 'low' | 'medium' | 'high';
}

export interface SuggestedRunbook {
  id: string;
  name: string;
  tier: 'autonomous_l1' | 'supervised_l2' | 'manual_l3';
  description: string;
  successRatePercent: number;
  estimatedExecutionTime: string;
  steps: RunbookStep[];
  safetyGuards: string[];
}

export type AWSLifecycleStageId = 
  | 'cloudwatch_detection' 
  | 'correlation' 
  | 'root_cause' 
  | 'sop_selection' 
  | 'agent_remediation' 
  | 'verification';

export interface AWSCloudWatchAlarmData {
  alarmName: string;
  alarmArn: string;
  metricName: string;
  namespace: string;
  statistic: string;
  periodSeconds: number;
  threshold: number;
  comparisonOperator: string;
  evaluationPeriods: number;
  datapointsToAlarm: number;
  stateValue: 'ALARM' | 'OK' | 'INSUFFICIENT_DATA';
  stateReason: string;
  stateUpdatedTimestamp: string;
  region: string;
  dimensions: { name: string; value: string }[];
  snsTopicArn: string;
  metricHistory: { time: string; value: number; threshold: number }[];
}

export interface AWSCorrelationData {
  deduplicatedCount: number;
  noiseReductionPercent: number;
  timeWindowSeconds: number;
  sourcesBreakdown: { source: string; count: number; category: string }[];
  topologyNodes: { id: string; label: string; type: string; status: 'healthy' | 'degraded' | 'critical' }[];
  confidenceScore: number;
  clusteringMethod: string;
}

export interface AWSRootCauseData {
  primaryCause: string;
  resourceType: string;
  resourceId: string;
  culpritQueryOrProcess?: string;
  waitEvents?: string[];
  metricsSnapshot: { label: string; current: string; normal: string; unit: string; status: 'critical' | 'warning' | 'normal' }[];
  blastRadiusSummary: string;
  evidenceLogs: { timestamp: string; level: 'ERROR' | 'FATAL' | 'WARN'; message: string; component: string }[];
}

export interface AWSSOPSelectionData {
  sopId: string;
  sopTitle: string;
  sopCategory: string;
  matchingConfidence: number;
  historicalSuccessRate: number;
  estimatedMTTR: string;
  executionMode: 'autonomous_l1' | 'supervised_l2';
  requiredPermissions: string[];
  preFlightChecks: { check: string; status: 'passed' | 'warning' | 'pending'; detail: string }[];
  rollbackTrigger: string;
}

export interface AWSAgentRemediationStep {
  stepNumber: number;
  title: string;
  commandOrAction: string;
  targetResource: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  outputSnippet?: string;
  latencyMs?: number;
}

export interface AWSAgentRemediationData {
  agentName: string;
  agentModel: string;
  executionStatus: 'not_started' | 'executing' | 'completed' | 'failed' | 'rolled_back';
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  steps: AWSAgentRemediationStep[];
  executionLogs: { time: string; level: 'INFO' | 'SUCCESS' | 'WARN' | 'EXEC'; text: string }[];
}

export interface AWSVerificationData {
  verificationStatus: 'pending' | 'verifying' | 'passed' | 'failed';
  verifiedAt?: string;
  alarmRestored: boolean;
  restoredAlarmState: 'OK' | 'ALARM';
  metricsComparison: {
    metric: string;
    preRemediation: string;
    postRemediation: string;
    expectedThreshold: string;
    status: 'healthy' | 'recovering' | 'unhealthy';
  }[];
  p99LatencyBeforeMs: number;
  p99LatencyAfterMs: number;
  errorRateBeforePercent: number;
  errorRateAfterPercent: number;
  mttrSeconds: number;
  auditSignOff: string;
}

export interface AWSOperationalLifecycle {
  currentStage: AWSLifecycleStageId;
  cloudwatchDetection: AWSCloudWatchAlarmData;
  correlation: AWSCorrelationData;
  rootCause: AWSRootCauseData;
  sopSelection: AWSSOPSelectionData;
  agentRemediation: AWSAgentRemediationData;
  verification: AWSVerificationData;
}

export interface CorrelatedIncident {
  id: string;
  tenantId: string;
  title: string;
  layer: ObservabilityLayer;
  severity: IncidentSeverity;
  status: CorrelatedIncidentStatus;
  correlatedAlertsCount: number;
  rawAlertsSample: RawAlertItem[];
  detectedAt: string;
  detectedTimestamp: number;
  affectedServices: string[];
  cluster: string;
  blastRadius: string;
  assignedEngineer?: AssignedEngineer;
  patternMatch?: {
    patternId: string;
    patternName: string;
    confidencePercent: number;
    matchedFingerprint: string;
    historicalOccurrences: number;
  };
  rootCauseTimeline: TimelineEvent[];
  suggestedRunbook?: SuggestedRunbook;
  rootCauseSummary: string;
  impactSummary: string;
  awsLifecycle?: AWSOperationalLifecycle;
  resolvedAt?: string;
  resolvedTimestamp?: number;
  isSeeded?: boolean;
  escalationPolicyId?: string;
}

export interface KnownPattern {
  id: string;
  tenantId: string;
  name: string;
  fingerprint: string;
  layer: ObservabilityLayer;
  repeatCount: number;
  firstSeen: string;
  lastSeen: string;
  typicalRootCause: string;
  defaultSeverity: IncidentSeverity;
  linkedRunbookId?: string;
  linkedRunbookName?: string;
  mttrReductionMinutes: number;
  accuracyRatePercent: number;
  tags: string[];
}

export interface SlaPolicyEntry {
  id: string;
  severity: IncidentSeverity;
  priority: 'P1' | 'P2' | 'P3' | 'P4';
  priorityLabel: string;
  responseSla: string;
  resolutionSla: string;
  autoRemediationGracePeriod: string;
  escalationTarget: string;
  description: string;
  enabled: boolean;
}

export type RemediationStatus = 'pending_approval' | 'running' | 'succeeded' | 'failed' | 'rolled_back';

export interface Runbook {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  layer: ObservabilityLayer;
  riskLevel: 'low' | 'medium' | 'high';
  version: string;
  autoApprove: boolean;
  steps: RunbookStep[];
  safetyGuards: string[];
  successRatePercent: number;
  averageDurationSeconds: number;
  lastUpdated: string;
  author: string;
  executionCount: number;
}

export interface RemediationAuditStep {
  stepNumber: number;
  action: string;
  validation?: string;
  risk: 'low' | 'medium' | 'high';
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped' | 'rolled_back';
  startedAt?: string;
  completedAt?: string;
  logOutput?: string;
}

export interface RemediationUserSignature {
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
}

export interface RemediationAction {
  id: string;
  tenantId: string;
  runbookId: string;
  runbookName: string;
  targetLayer: ObservabilityLayer;
  riskLevel: 'low' | 'medium' | 'high';
  status: RemediationStatus;
  linkedIncidentId?: string;
  linkedIncidentTitle?: string;
  targetResource: string;
  triggeredBy: RemediationUserSignature;
  triggeredAt: string;
  triggeredTimestamp: number;
  approvedBy?: RemediationUserSignature;
  approvedAt?: string;
  completedAt?: string;
  durationSeconds?: number;
  mttrSavedSeconds?: number;
  outcomeSummary?: string;
  autoApproved?: boolean;
  steps: RemediationAuditStep[];
  logs: string[];
  rollbackAvailable: boolean;
  rollbackTriggeredBy?: RemediationUserSignature;
  rollbackAt?: string;
  rollbackReason?: string;
  isSeeded?: boolean;
}

export type AIModelStatus = 'active' | 'throttled' | 'killed' | 'degraded';

export interface QualityHistoryPoint {
  time: string;
  score: number;
  hallucinationRate: number;
  toxicityScore: number;
  latencyMs: number;
}

export interface CostHistoryPoint {
  time: string;
  [modelId: string]: number | string; // e.g. gemini_spend, claude_spend, total_spend
}

export interface AIGovernanceModel {
  id: string;
  tenantId: string;
  name: string;
  endpoint: string;
  provider: 'Google Vertex AI' | 'Anthropic' | 'OpenAI' | 'Mistral AI' | 'Self-Hosted (vLLM)';
  modelFamily: string;
  status: AIModelStatus;
  killSwitchActive: boolean;
  killedAt?: string;
  killedBy?: {
    name: string;
    email: string;
    role: UserRole;
    reason?: string;
  };
  spendRateTokensPerMin: number;
  spendRateDollarsPerHour: number;
  tokensConsumed24h: number;
  cost24h: number;
  dailyBudgetDollars: number;
  alertThresholdPercent: number; // e.g. 80%
  qualityScore: number; // 0-100
  driftDrop24h: number; // e.g. 18.5 points dropped in 24h
  driftAlertActive: boolean; // Flagged if drop > 15 points
  driftReason?: string;
  qualityHistory: QualityHistoryPoint[];
  latencyP99Ms: number;
  errorRatePercent: number;
  useCase: string;
  complianceRating: 'SOC-2 / HIPAA' | 'ISO 27001' | 'GDPR Strict' | 'Internal Dev';
  lastAudited: string;
}

export type KnowledgeLayer = 'Network' | 'Hardware' | 'OS' | 'Application' | 'UI' | 'AI Workloads';
export type KnowledgeSeverity = 'critical' | 'high' | 'medium' | 'low';

export interface KnowledgeArticle {
  id: string;
  tenantId: string;
  type: 'postmortem' | 'runbook_guide' | 'architecture_note' | 'troubleshooting';
  title: string;
  summary: string;
  contentMarkdown: string;
  layer: KnowledgeLayer;
  severity: KnowledgeSeverity;
  tags: string[];
  sourceIncidentId?: string;
  sourceIncidentTitle?: string;
  author: string;
  authorEmail: string;
  authorRole: UserRole;
  createdAt: string;
  updatedAt: string;
  viewCount: number;
  isVerified: boolean;
  resolutionTimeMinutes?: number;
  rootCauseCategory?: string;
  preventiveActions?: string[];
  isSeeded?: boolean;
  generatedByModel?: string;
  timelineEntries?: { timestamp: string; event: string; actor?: string }[];
}

export interface NavigationItem {
  id: ModuleId;
  label: string;
  icon: string;
  description: string;
  requiredRoles?: UserRole[];
  badge?: string;
  highRiskAction?: boolean;
}

export type OutboundIntegrationType = 
  | 'pagerduty' 
  | 'opsgenie' 
  | 'slack' 
  | 'msteams' 
  | 'servicenow' 
  | 'jira';

export type IntegrationCategory = 'on_call' | 'chatops' | 'itsm_ticketing';

export type IntegrationConnectorStatus = 'connected' | 'error' | 'degraded' | 'not_configured';

export interface IntegrationConnectorConfig {
  apiKey?: string;
  routingKey?: string;
  webhookUrl?: string;
  instanceUrl?: string;
  serviceName?: string;
  channel?: string;
  teamId?: string;
  projectKey?: string;
  issueType?: string;
  defaultPriority?: string;
  urgency?: 'high' | 'low' | 'dynamic';
  autoResolveOnHeal?: boolean;
  notifyOnApprovalNeeded?: boolean;
  customHeaders?: string;
}

export interface IntegrationConnector {
  id: string;
  type: OutboundIntegrationType;
  name: string;
  category: IntegrationCategory;
  status: IntegrationConnectorStatus;
  enabled: boolean;
  description: string;
  config: IntegrationConnectorConfig;
  lastTestedAt?: string;
  testStatus?: 'success' | 'failed' | 'pending';
  testLatencyMs?: number;
  testMessage?: string;
  totalDispatched?: number;
  successRatePercent?: number;
  lastError?: string;
  tenantId: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface IntegrationTargetMapping {
  connectorId: string;
  connectorType: OutboundIntegrationType;
  externalPriority: string; // e.g. "P1 - Critical", "P2 - High", "P3 - Moderate", "P4 - Low"
  customChannelOrService?: string;
}

export interface IntegrationRoutingRule {
  id: string;
  tenantId: string;
  name: string;
  enabled: boolean;
  severity: IncidentSeverity | 'all';
  layer: MonitoringLayer | 'all';
  triggerConditions: ('on_detected' | 'on_auto_heal_start' | 'on_auto_heal_success' | 'on_remediation_failed' | 'on_approval_required')[];
  targetConnectors: IntegrationTargetMapping[];
  debounceMinutes: number;
  description?: string;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export type NotificationDeliveryStatus = 'delivered' | 'failed' | 'retrying' | 'queued';

export interface OutboundNotificationLog {
  id: string;
  tenantId: string;
  timestamp: string;
  timestampMs: number;
  incidentId: string;
  incidentTitle: string;
  incidentSeverity: IncidentSeverity;
  connectorType: OutboundIntegrationType;
  connectorName: string;
  targetDestination: string;
  mappedPriority: string;
  deliveryStatus: NotificationDeliveryStatus;
  httpStatusCode: number;
  latencyMs: number;
  retryCount: number;
  payloadPreview: string;
  responseBody?: string;
  errorMessage?: string;
  ruleId?: string;
  ruleName?: string;
}

export type AuditActionCategory = 
  | 'security' 
  | 'remediation' 
  | 'ai_governance' 
  | 'integration' 
  | 'user_management' 
  | 'tenant_admin' 
  | 'observability' 
  | 'system_policy';

export interface AuditActor {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string;
  ipAddress?: string;
  userAgent?: string;
  mfaAuthenticated?: boolean;
}

export interface AuditAffectedResource {
  type: string;
  id: string;
  name: string;
  layer?: string;
  tenantId?: string;
}

export interface AuditLogEntry {
  id: string;
  tenantId: string;
  timestamp: string;
  timestampMs: number;
  actor: AuditActor;
  action: string;
  actionCategory: AuditActionCategory;
  actionLabel: string;
  affectedResource: AuditAffectedResource;
  module: ModuleId;
  status: 'success' | 'failed' | 'denied' | 'flagged';
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  description: string;
  details?: Record<string, any>;
  previousState?: Record<string, any> | string;
  newState?: Record<string, any> | string;
  integrityHash: string;
  previousEntryHash?: string;
  tamperProofValid: boolean;
}

export type ComplianceFramework = 
  | 'SOC2_Type_II' 
  | 'ISO_27001' 
  | 'HIPAA' 
  | 'FedRAMP_High' 
  | 'DORA' 
  | 'PCI_DSS_v4';

export interface ComplianceSeverityBreakdownItem {
  severity: IncidentSeverity;
  severityLabel: string;
  count: number;
  avgResolutionMinutes: number;
  slaTargetMinutes: number;
  slaMetRatePercent: number;
  violationCount: number;
}

export interface ComplianceMttrTrendItem {
  period: string;
  avgMttrMinutes: number;
  incidentsCount: number;
  autoHealedCount: number;
  slaTargetMinutes: number;
}

export interface ComplianceRemediationApprovalItem {
  id: string;
  incidentId: string;
  incidentTitle: string;
  runbookName: string;
  riskLevel: 'low' | 'medium' | 'high';
  decision: 'auto_approved' | 'approved' | 'rejected' | 'rolled_back';
  approverName: string;
  approverEmail: string;
  approverRole: UserRole;
  requestedAt: string;
  decidedAt: string;
  timeToDecisionSeconds: number;
  complianceStatus: 'compliant' | 'non_compliant' | 'exception_granted';
  notes?: string;
}

export interface ComplianceControlItem {
  controlId: string;
  controlName: string;
  domain: string;
  status: 'pass' | 'warning' | 'fail';
  evidenceCount: number;
  description: string;
  sampleEvidence: string;
}

export interface ComplianceReportSummary {
  totalIncidents: number;
  disasterCount: number;
  criticalCount: number;
  warningCount: number;
  infoCount: number;
  meanTimeToRemediateMinutes: number;
  mttrTrendPercent: number;
  slaComplianceRatePercent: number;
  totalRemediations: number;
  autoApprovedCount: number;
  manuallyApprovedCount: number;
  rejectedRemediationsCount: number;
  avgApprovalDurationSeconds: number;
  aiGovernanceScorePercent: number;
  promptInjectionsBlocked: number;
  killSwitchIncidents: number;
  auditIntegrityVerified: boolean;
  totalAuditEntriesEvaluated: number;
}

export interface ComplianceReport {
  id: string;
  tenantId: string;
  tenantName: string;
  framework: ComplianceFramework;
  title: string;
  generatedAt: string;
  generatedBy: {
    name: string;
    email: string;
    role: UserRole;
  };
  dateRange: {
    startDate: string;
    endDate: string;
    label: string;
  };
  summary: ComplianceReportSummary;
  severityBreakdown: ComplianceSeverityBreakdownItem[];
  mttrTrends: ComplianceMttrTrendItem[];
  remediationApprovalHistory: ComplianceRemediationApprovalItem[];
  controlsAssessment: ComplianceControlItem[];
  digitalSignature: string;
}

export type FinOpsCostCategory = 'compute' | 'storage' | 'network' | 'ai_tokens' | 'database' | 'other';

export interface FinOpsSpendTrendPoint {
  period: string;
  timestamp: string;
  totalSpend: number;
  computeSpend: number;
  storageSpend: number;
  networkSpend: number;
  aiTokenSpend: number;
  databaseSpend: number;
  projectedSpend: number;
  budget: number;
  savingsRealized: number;
}

export interface FinOpsCategoryBreakdown {
  category: FinOpsCostCategory;
  label: string;
  currentSpend: number;
  previousSpend: number;
  changePercent: number;
  percentageOfTotal: number;
  color: string;
  topDriver: string;
  resourceCount: number;
  unitCostDetail: string;
  wasteIdentifiedMonthly: number;
}

export interface FinOpsWasteResource {
  id: string;
  tenantId: string;
  name: string;
  resourceType: 'ec2_instance' | 'k8s_node_pool' | 'unattached_ebs' | 'idle_load_balancer' | 'overprovisioned_rds' | 'stale_snapshot' | 'unoptimized_gemini_tokens' | 'idle_gpu_workload' | 'vmware_esxi_host' | 'onprem_san_lun';
  resourceTypeLabel: string;
  category: FinOpsCostCategory;
  cloudProvider: 'AWS' | 'GCP' | 'Azure' | 'Kubernetes' | 'On-Premises' | 'VMware';
  environment?: DeploymentEnvironment;
  region: string;
  service: string;
  utilizationMetric: string;
  currentMonthlyCost: number;
  estimatedMonthlySavings: number;
  recommendedAction: string;
  remediationRunbookId?: string;
  riskLevel: 'low' | 'medium' | 'high';
  status: 'detected' | 'remediating' | 'optimized' | 'ignored';
  detectedAt: string;
  quickActionSupported: boolean;
  notes?: string;
}

export interface FinOpsBudgetAlert {
  id: string;
  category: string;
  thresholdPercent: number;
  currentPercent: number;
  projectedOverage: number;
  severity: 'warning' | 'critical' | 'info';
  message: string;
}

export interface FinOpsSummaryMetrics {
  totalMonthlySpend: number;
  budgetMonthly: number;
  budgetConsumptionPercent: number;
  projectedEomSpend: number;
  savingsToDate: number; // Ties back to Overview's $148.5K
  monthlyCostSavedTarget: number; // $150.0K
  costSavedProgressPercent: number; // 99%
  annualRunRateSaved: number;
  activeWasteCount: number;
  totalPotentialMonthlySavings: number;
  aiTokenSpendTotal: number;
  aiTokenSpendSharePercent: number;
  aiCostPerRemediation: number;
  wasteCountByCategory: Record<FinOpsCostCategory, number>;
  unitEconomics: {
    costPerIncidentResolved: number;
    costPerMillionTokens: number;
    costPerK8sCluster: number;
  };
}

// ==========================================
// AI MODEL ROUTER & SLM INTELLIGENCE TYPES
// ==========================================

export type AIModelTier = 'SLM' | 'LLM';

export type SLMModelName =
  | 'Llama-3.2-3B-Instruct'
  | 'Phi-3.5-mini-Instruct'
  | 'Mistral-7B-AIOps-v2'
  | 'Gemma-2-2B-IT'
  | string;

export type LLMModelName =
  | 'Gemini-4-Neon'
  | 'Claude-3.5-Sonnet'
  | 'GPT-4o'
  | string;

export type TaskComplexity =
  | 'simple_repetitive'
  | 'medium_diagnostic'
  | 'complex_reasoning'
  | 'critical_novel'
  | string;

export type ServiceCriticality =
  | 'Tier-1 Mission-Critical'
  | 'Tier-2 Business-Core'
  | 'Tier-3 Internal-NonProd'
  | string;

export type IncidentLifecycleStep =
  | 'DETECTED'
  | 'CORRELATED'
  | 'ANALYZED'
  | 'ROOT_CAUSE'
  | 'RECOMMENDATION'
  | 'APPROVAL'
  | 'REMEDIATION'
  | 'VERIFIED';

export interface ModelRouterAdminConfig {
  slmConfidenceThreshold: number;
  criticalIncidentThreshold: number;
  maxSlmProcessingTimeSec: number;
  maxContextSizeTokens: number;
  llmEscalationEnabled: boolean;
  humanApprovalRequiredForMediumRisk: boolean;
  humanApprovalRequiredForHighRisk: boolean;
  costOptimizationMode: 'Aggressive Cost' | 'Balanced' | 'Maximum Accuracy' | string;
  slmPricePer1MInputUSD: number;
  slmPricePer1MOutputUSD: number;
  llmPricePer1MInputUSD: number;
  llmPricePer1MOutputUSD: number;
}

export interface ServiceCriticalityPolicy {
  id: string;
  serviceName: string;
  environment: string;
  criticality: ServiceCriticality;
  minConfidenceForSLMAutoHeal: number;
  requireApprovalForAnyAction: boolean;
  preferredSLM: SLMModelName;
  fallbackLLM: LLMModelName;
  teamOwner: string;
}

export interface ModelRoutingFactor {
  name: string;
  weight: number;
  score: number;
  favor: AIModelTier;
  explanation: string;
}

export interface ModelRoutingDecision {
  id: string;
  requestId: string;
  timestamp: string;
  incidentTitle: string;
  service: string;
  taskType: TaskComplexity;
  taskComplexity: TaskComplexity;
  modelSelected: string;
  modelTier: AIModelTier;
  routingReason: string;
  confidence: number;
  estimatedCostUSD: number;
  latencyMs: number;
  isEscalated: boolean;
  escalationReason?: string;
  requiresHumanApproval: boolean;
  factors: ModelRoutingFactor[];
  simulated?: boolean;
}

export interface ContextCompressionMetrics {
  rawEventsCount: number;
  relevantEventsCount: number;
  contextReductionPercent: number;
  estimatedTokenSavingsPercent: number;
  rawInputTokens: number;
  compressedTokens: number;
  structuredIncidentContext: Record<string, any>;
}

export interface AlertStormItem {
  id: string;
  service: string;
  alertType: 'root_cause' | 'symptom' | 'downstream_effect' | 'duplicate' | 'independent';
  message: string;
  timestamp: string;
  source: string;
  severity: 'critical' | 'warning' | 'info' | string;
  suppressed: boolean;
  duplicateCount?: number;
}

export interface AlertStormGroup {
  id: string;
  rootIncidentTitle: string;
  rootCause: string;
  totalAlertsIngested: number;
  suppressedDuplicateAlerts: number;
  affectedServicesCount: number;
  affectedServices: string[];
  noiseReductionPercent: number;
  rootCauseAlert: AlertStormItem;
  symptoms: AlertStormItem[];
  downstreamEffects: AlertStormItem[];
  duplicatesSample: AlertStormItem[];
  independentIncidents: AlertStormItem[];
}

export interface HistoricalIncidentMemoryItem {
  id: string;
  title: string;
  similarityPercent: number;
  symptoms: string[];
  rootCause: string;
  affectedServices: string[];
  recentDeployment?: string;
  resolutionSummary: string;
  remediationAction: string;
  timeToResolveMinutes: number;
  aiConfidence: number;
  modelUsed: string;
  humanFeedbackRating: number;
  humanReviewer: string;
  resolvedDate: string;
}

export interface SLMIncidentDiagnosis {
  id: string;
  incidentId: string;
  title: string;
  service: string;
  serviceCriticality: ServiceCriticality;
  cluster: string;
  currentStep: IncidentLifecycleStep;
  modelTier: AIModelTier;
  modelName: string;
  confidence: number;
  preliminaryHypothesis: string;
  rootCauseFound: string;
  evidencePoints: {
    label: string;
    telemetryValue: string;
    status: 'critical' | 'anomaly' | 'normal' | string;
    source: string;
  }[];
  contextCompression: ContextCompressionMetrics;
  historicalMatches: HistoricalIncidentMemoryItem[];
  recommendedAction: string;
  actionRisk: 'low' | 'medium' | 'high' | string;
  requiresHumanApproval: boolean;
  approvalStatus: 'pending' | 'approved' | 'rejected' | string;
  remediationStatus: 'idle' | 'executing' | 'completed' | 'failed' | string;
  remediationLog: string[];
  verificationMetrics: {
    metricName: string;
    preIncidentBaseline: string;
    duringIncidentPeak: string;
    postRemediationCurrent: string;
    expectedThreshold: string;
    status: 'healthy' | 'unhealthy' | 'warning' | string;
  }[];
  isEscalated: boolean;
  escalationReason?: string;
  whyRoutedToSLM?: string;
  whyEscalated?: string;
  whyEscalatedToLLM?: string;
  approvedBy?: string;
  approvedAt?: string;
  whyRecommendationMade: string;
}

// ==========================================
// CUSTOM AUTONOMOUS REMEDIATION AGENTS
// ==========================================

export type SOPTriggerMetricSource =
  | 'CloudWatch'
  | 'Prometheus'
  | 'Datadog'
  | 'ADOT EKS'
  | 'RDS Performance Insights'
  | 'ALB / VPC Flow';

export type SOPTriggerOperator = '>' | '>=' | '<' | '<=' | '==' | 'contains';

export interface SOPTriggerCondition {
  id: string;
  metricSource: SOPTriggerMetricSource;
  signalName: string;
  operator: SOPTriggerOperator;
  threshold: string;
  evaluationWindow: string;
}

export interface SOPRuleTriggerConfig {
  matchLogic: 'ALL' | 'ANY';
  severityFilter: IncidentSeverity[];
  targetLayer: ObservabilityLayer;
  clusterScope: string;
  cooldownMinutes: number;
  conditions: SOPTriggerCondition[];
}

export interface AgentExecutionGuardrails {
  executionMode: 'shadow' | 'canary_approval' | 'autonomous';
  maxCanaryPercent: number;
  modelTierPreference: 'slm_first' | 'slm_only' | 'llm_escalated';
  requireApproverForHighRisk: boolean;
  autoRollbackOnRegression: boolean;
  notifyChannels: ('Slack' | 'PagerDuty' | 'Jira' | 'ServiceNow')[];
}

export type CustomAgentSpecialty =
  | 'database_recovery'
  | 'k8s_workload'
  | 'network_edge'
  | 'gpu_inference'
  | 'storage_finops'
  | 'custom_sop';

export interface AutonomousRemediationAgent {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  agentSpecialty: CustomAgentSpecialty;
  status: 'active' | 'shadow' | 'paused';
  boundSopId: string;
  boundSopTitle: string;
  boundRunbookId?: string;
  boundRunbookName?: string;
  cloudPlatform: 'AWS' | 'Kubernetes' | 'GCP' | 'Azure' | 'On-Premises' | 'VMware' | 'Hybrid';
  riskLevel: 'low' | 'medium' | 'high';
  sopRuleTrigger: SOPRuleTriggerConfig;
  guardrails: AgentExecutionGuardrails;
  deployedBy: string;
  deployedRole: UserRole;
  deployedAt: string;
  updatedAt: string;
  triggersMatchedCount: number;
  successfulHealCount: number;
  lastTriggeredAt?: string;
}
