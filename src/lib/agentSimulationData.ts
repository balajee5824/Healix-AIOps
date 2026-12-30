import { SimulationScenario, AgentStepEvent } from '../types/agentSimulation';

export const SCENARIO_INC_042: SimulationScenario = {
  id: 'scenario-inc-042',
  incidentId: 'INC-042',
  title: 'Payment API Latency & Connection Pool Exhaustion',
  severity: 'critical',
  service: 'payments-api',
  cluster: 'aws-us-east-1-prod-ecs',
  layer: 'Application/Middleware',
  objective: 'Restore Payment API availability while minimizing production risk.',
  initialTelemetry: {
    cpuPercent: 91,
    memoryPercent: 88,
    latencyMs: 2800,
    errorRatePercent: 8.4,
    healthyInstances: 3,
    totalInstances: 6,
    requestVolumeRps: 1420,
    dbConnectionUtilizationPercent: 100
  },
  midTelemetry: {
    cpuPercent: 74,
    memoryPercent: 76,
    latencyMs: 1400,
    errorRatePercent: 2.1,
    healthyInstances: 5,
    totalInstances: 6,
    requestVolumeRps: 1390,
    dbConnectionUtilizationPercent: 68
  },
  finalTelemetry: {
    cpuPercent: 48,
    memoryPercent: 52,
    latencyMs: 420,
    errorRatePercent: 0.3,
    healthyInstances: 6,
    totalInstances: 6,
    requestVolumeRps: 1450,
    dbConnectionUtilizationPercent: 42
  },
  sop: {
    id: 'sop-pay-db-24',
    name: 'Payment API Database Recovery',
    version: 'v2.4',
    matchPercent: 96.4,
    historicalExecutions: 13,
    successRatePercent: 98.7,
    riskLevel: 'medium',
    status: 'Approved',
    requiresApproval: false,
    skillsCount: 4,
    description: 'Autonomous recovery sequence for Aurora RDS connection exhaustion with ECS capacity scaling and pool recycling.'
  },
  agentTimes: {
    detectionSec: 2.1,
    investigationSec: 3.4,
    correlationSec: 1.8,
    sopSec: 1.2,
    remediationSec: 14.8,
    verificationSec: 4.1,
    totalSec: 27.4,
    mttrAvoidedMin: 42
  },
  rootCauseCandidates: [
    {
      cause: 'Database connection exhaustion',
      confidencePercent: 94,
      selected: true,
      rationale: 'Active connections on primary RDS node exceeded max_connections limit (500/500); worker thread wait state spiked to 98%.'
    },
    {
      cause: 'Application CPU saturation',
      confidencePercent: 31,
      selected: false,
      rationale: 'CPU elevated secondary to thread spinning on hung database connections, not intrinsic compute deadlock.'
    },
    {
      cause: 'Network transit degradation',
      confidencePercent: 12,
      selected: false,
      rationale: 'VPC peering packet drop rate remains below 0.001%; intra-datacenter latency is nominal.'
    }
  ],
  verificationCriteria: [
    {
      id: 'crit-1',
      name: 'HTTP Error Rate (5xx)',
      metric: 'http.status.5xx.rate',
      target: '< 0.5%',
      achieved: '0.3%',
      status: 'pass'
    },
    {
      id: 'crit-2',
      name: 'p95 Request Latency',
      metric: 'http.latency.p95',
      target: '< 500ms',
      achieved: '420ms',
      status: 'pass'
    },
    {
      id: 'crit-3',
      name: 'Healthy ECS Tasks',
      metric: 'ecs.service.healthy_tasks',
      target: '6 / 6',
      achieved: '6 / 6',
      status: 'pass'
    },
    {
      id: 'crit-4',
      name: 'Synthetic Checkout Transaction',
      metric: 'synthetic.checkout.probe',
      target: 'Status 200 OK',
      achieved: 'PASS (210ms)',
      status: 'pass'
    },
    {
      id: 'crit-5',
      name: 'Related Alert Suppression',
      metric: 'prometheus.alerts.active',
      target: '0 active alerts',
      achieved: 'CLEARED (0 active)',
      status: 'pass'
    }
  ],
  customerSummary: {
    whatHappened: 'Payment API latency spiked to 2.8 seconds with 8.4% error rate affecting checkout conversions.',
    whatHealixFound: 'Root cause identified as database connection pool saturation on primary RDS node (100% utilization).',
    whatHealixDid: 'Executed approved Payment API Database Recovery SOP: scaled ECS instances 3 -> 6, flushed idle pooled connections, and refreshed health checks.',
    skillsUsed: '4 operational Skills (Check DB Connections, Inspect App Health, Scale Application Capacity, Verify Recovery).',
    didRequireApproval: 'No — Medium Risk procedure pre-authorized by tenant autonomous operations policy.',
    didItRecover: 'Yes — Latency normalized to 420ms and error rate dropped to 0.3%.',
    howVerified: 'Independent telemetry verification + continuous synthetic checkout transactions + alert clearance verification.'
  },
  normalSteps: [
    {
      id: 'step-01',
      stepIndex: 1,
      timeOffsetSec: 0,
      displayTime: '21:42:08',
      agentRole: 'detection',
      title: 'Incident Received & Anomaly Flagged',
      category: 'observation',
      summary: 'Payment API latency breached SLO threshold of 1.2s across 3 consecutive evaluation windows.',
      observation: 'Payments API p95 latency exceeded 2.8s. HTTP 5xx error rate spiked to 8.4% on payments-api.',
      evidence: 'Prometheus alert: PaymentsApiLatencyHigh fired. 148 raw telemetry signals ingested in 45 seconds.',
      logLines: [
        '[21:42:08] detection-agent: INGEST_ALERT_SIGNAL payments-api latency=2800ms threshold=1200ms',
        '[21:42:08] detection-agent: Incident entity created: INC-042 (Severity: CRITICAL)'
      ]
    },
    {
      id: 'step-02',
      stepIndex: 2,
      timeOffsetSec: 1,
      displayTime: '21:42:09',
      agentRole: 'detection',
      title: 'Agent Orchestration Initialized',
      category: 'action',
      summary: 'Autonomous agent coordinator initialized and bound to incident INC-042.',
      action: 'Dispatched Investigation Agent to query target service telemetry and dependency graph.',
      logLines: [
        '[21:42:09] orchestrator: Dispatching Investigation Agent for payments-api in cluster aws-us-east-1-prod-ecs',
        '[21:42:09] orchestrator: Session correlation context initialized (ID: corr-88f21)'
      ]
    },
    {
      id: 'step-03',
      stepIndex: 3,
      timeOffsetSec: 2,
      displayTime: '21:42:10',
      agentRole: 'investigation',
      title: 'Gathering Telemetry & Dependencies',
      category: 'tool',
      summary: 'Querying Payments API service health, error logs, and underlying resource metrics.',
      observation: 'Service degraded across 3 of 6 ECS tasks. Database connection utilization is at 100%.',
      evidence: 'Application latency: 2.8s | HTTP 5xx rate: 8.4% | Request volume: 1,420 RPS | DB connections: 500/500 (100%)',
      toolCall: {
        agentRole: 'investigation',
        toolName: 'get_service_health',
        target: 'payments-api',
        input: { service: 'payments-api', cluster: 'aws-us-east-1-prod-ecs' },
        output: { status: 'DEGRADED', healthyTasks: '3/6', failingEndpoint: '/v2/checkout/charge' },
        threshold: 'healthyTasks == 6/6',
        actual: 'healthyTasks == 3/6',
        expected: 'HEALTHY',
        conclusion: 'Application cluster running at 50% degraded capacity',
        status: 'degraded',
        durationMs: 420
      },
      logLines: [
        '[21:42:10] investigation-agent: CALL get_service_health service=payments-api -> DEGRADED',
        '[21:42:10] investigation-agent: CALL search_metrics metric=database.connection.utilization -> 100%'
      ]
    },
    {
      id: 'step-04',
      stepIndex: 4,
      timeOffsetSec: 4,
      displayTime: '21:42:12',
      agentRole: 'correlation',
      title: 'Correlating Signals & Alert Topology',
      category: 'decision',
      summary: 'Correlating 148 raw telemetry signals across 6 monitoring layers into single root-cause topology.',
      decision: '148 signals clustered into 12 related events originating from RDS connection saturation.',
      evidence: '148 raw signals → 12 related events → 1 incident entity INC-042. Noise reduction ratio: 91.9%.',
      toolCall: {
        agentRole: 'correlation',
        toolName: 'get_incident_timeline',
        target: 'INC-042',
        input: { incidentId: 'INC-042', timeRange: '15m' },
        output: { relatedEventsCount: 12, topCorrelationCluster: 'rds.aurora.conn_pool', noiseReductionPercent: 91.9 },
        status: 'success',
        durationMs: 310
      },
      logLines: [
        '[21:42:12] correlation-agent: Multi-variate graph traversal: 148 alerts mapped to Aurora DB pool node',
        '[21:42:12] correlation-agent: Blast radius constrained to payment processing checkout pipeline'
      ]
    },
    {
      id: 'step-05',
      stepIndex: 5,
      timeOffsetSec: 6,
      displayTime: '21:42:14',
      agentRole: 'root_cause',
      title: 'Root Cause Identified',
      category: 'result',
      summary: 'Evaluated candidate causes with Bayesian confidence ranking; isolated DB connection pool exhaustion (94%).',
      observation: 'Database connection utilization is 100% and application errors increased simultaneously.',
      decision: 'Database connection exhaustion confirmed as primary root cause with 94% statistical confidence.',
      evidence: 'RDS active connections = 500 / 500. PgBouncer thread backlog = 184 client queries queued.',
      result: 'Connection saturation confirmed. Cascading latency on payments-api ECS tasks.',
      logLines: [
        '[21:42:14] root-cause-agent: Candidate 1: Database connection exhaustion -> 94% (SELECTED)',
        '[21:42:14] root-cause-agent: Candidate 2: Application CPU saturation -> 31%',
        '[21:42:14] root-cause-agent: Candidate 3: Network degradation -> 12%'
      ]
    },
    {
      id: 'step-06',
      stepIndex: 6,
      timeOffsetSec: 7,
      displayTime: '21:42:15',
      agentRole: 'sop',
      title: 'Selecting Approved SOP',
      category: 'decision',
      summary: 'Queried operational procedure repository; selected approved SOP with 96.4% confidence match.',
      decision: 'The approved database recovery SOP is compatible with the current incident characteristics.',
      result: 'Matched: Payment API Database Recovery v2.4 (Match: 96.4%, 13 historical executions, 98.7% success rate).',
      logLines: [
        '[21:42:15] sop-agent: Querying vector runbook index for [payments-api, db-exhaustion, rds-recovery]',
        '[21:42:15] sop-agent: Selected SOP: Payment API Database Recovery v2.4 (Risk: Medium, Status: Approved)'
      ]
    },
    {
      id: 'step-07',
      stepIndex: 7,
      timeOffsetSec: 9,
      displayTime: '21:42:17',
      agentRole: 'policy',
      title: 'Evaluating Policy & Blast Radius',
      category: 'policy',
      summary: 'Evaluating tenant governance, user role, SOP approval tier, target environment, and blast radius.',
      observation: 'Target environment: Production ECS cluster. SOP Risk: Medium. Tenant Policy: Autonomous Medium Allowed.',
      decision: 'Auto-approved by Tenant Autonomous Operations Policy (Rule #POL-AUTO-MED-24).',
      result: 'AUTO-APPROVED. Preconditions satisfied. Zero human roadblock required.',
      logLines: [
        '[21:42:17] policy-agent: Evaluating RBAC & Autonomous Execution Matrix',
        '[21:42:17] policy-agent: Policy rule POL-AUTO-MED-24 matched. Autonomous execution APPROVED.'
      ]
    },
    {
      id: 'step-08',
      stepIndex: 8,
      timeOffsetSec: 10,
      displayTime: '21:42:18',
      agentRole: 'policy',
      title: 'Preconditions Validated',
      category: 'action',
      summary: 'Safety checks validated: no active deployment in progress, database replica lag < 100ms, capacity available.',
      evidence: 'VPC capacity check: 12 available private IPs. Aurora replica lag: 18ms. Readiness probe: Ready.',
      logLines: [
        '[21:42:18] policy-agent: Precondition checks verified: zero deployment lockouts, VPC headroom nominal'
      ]
    },
    {
      id: 'step-09',
      stepIndex: 9,
      timeOffsetSec: 12,
      displayTime: '21:42:20',
      agentRole: 'remediation',
      title: 'Skill 1/4: Check Database Connections',
      category: 'skill',
      summary: 'Executing diagnostic probe on RDS connection pool and idle connection lifetimes.',
      action: 'Run the database connection validation Skill.',
      result: 'Connection saturation confirmed. 142 idle pooled connections identified for safe eviction.',
      skillExecution: {
        skillNumber: 1,
        skillName: 'Check Database Connections',
        status: 'complete',
        durationSec: 2.4,
        actionText: 'Query RDS Aurora connection pool state and idle client leases',
        resultText: 'Connection pool saturation confirmed. 500/500 sockets occupied.',
        targetService: 'rds-aurora-postgres-primary'
      },
      logLines: [
        '[21:42:20] remediation-agent: Starting Skill 1: check_database_connections',
        '[21:42:22] skill-runner: Skill 1 completed in 2.4s. Result: Saturation verified'
      ]
    },
    {
      id: 'step-10',
      stepIndex: 10,
      timeOffsetSec: 15,
      displayTime: '21:42:23',
      agentRole: 'remediation',
      title: 'Skill 2/4: Inspect Application Health',
      category: 'skill',
      summary: 'Inspecting container tasks health and isolating degraded tasks.',
      action: 'Run application health inspection on payments-api ECS service.',
      result: '3 of 6 application instances affected by timeout cascades.',
      skillExecution: {
        skillNumber: 2,
        skillName: 'Inspect Application Health',
        status: 'complete',
        durationSec: 3.1,
        actionText: 'Inspect ECS task health status and worker thread metrics',
        resultText: '3 of 6 application instances affected by connection starvation.',
        targetService: 'payments-api'
      },
      logLines: [
        '[21:42:23] remediation-agent: Starting Skill 2: inspect_application_health',
        '[21:42:24] skill-runner: Skill 2 completed in 3.1s. 3 unhealthy tasks isolated'
      ]
    },
    {
      id: 'step-11',
      stepIndex: 11,
      timeOffsetSec: 18,
      displayTime: '21:42:26',
      agentRole: 'remediation',
      title: 'Skill 3/4: Scale Application Capacity & Recycle Pool',
      category: 'skill',
      summary: 'Scaling ECS desired task count from 3 to 6 instances and recycling stale DB pool sockets.',
      action: 'Scale ECS Service capacity: desiredCount 3 → 6. Refresh PgBouncer pool connections.',
      result: 'Capacity expanded: 6/6 instances healthy. DB pool recycled (utilization dropped to 68%).',
      skillExecution: {
        skillNumber: 3,
        skillName: 'Scale Application Capacity',
        status: 'complete',
        durationSec: 4.8,
        actionText: 'Update ECS service desired task count: 3 -> 6, drain hung socket buffer',
        resultText: 'All 6 tasks registered with target group. DB pool utilization dropped to 68%.',
        targetService: 'payments-api',
        instancesBefore: '3 / 6 healthy',
        instancesAfter: '6 / 6 healthy'
      },
      telemetrySnapshot: {
        cpuPercent: 74,
        memoryPercent: 76,
        latencyMs: 1400,
        errorRatePercent: 2.1,
        healthyInstances: 5,
        totalInstances: 6,
        requestVolumeRps: 1390,
        dbConnectionUtilizationPercent: 68
      },
      logLines: [
        '[21:42:26] remediation-agent: Starting Skill 3: scale_ecs_service desiredCount: 3 -> 6',
        '[21:42:27] synthetic-cloud: ECS task task-pay-04 registered healthy',
        '[21:42:28] synthetic-cloud: ECS task task-pay-05 registered healthy',
        '[21:42:29] synthetic-cloud: ECS task task-pay-06 registered healthy (6/6 healthy)'
      ]
    },
    {
      id: 'step-12',
      stepIndex: 12,
      timeOffsetSec: 23,
      displayTime: '21:42:31',
      agentRole: 'verification',
      title: 'Validating Recovery (Independent Agent)',
      category: 'verification',
      summary: 'Verification Agent independently probes telemetry, error rates, and executes synthetic checkout test.',
      observation: 'Error rate dropped to 0.3%. Latency reduced to 420ms. Synthetic transaction succeeded.',
      evidence: '5 of 5 verification gates passed. Synthetic checkout probe: PASS (210ms). Alert suppression confirmed.',
      result: 'Recovery verified by independent evaluation criteria. Telemetry returned to nominal envelope.',
      telemetrySnapshot: {
        cpuPercent: 48,
        memoryPercent: 52,
        latencyMs: 420,
        errorRatePercent: 0.3,
        healthyInstances: 6,
        totalInstances: 6,
        requestVolumeRps: 1450,
        dbConnectionUtilizationPercent: 42
      },
      logLines: [
        '[21:42:31] verification-agent: Independent health assessment initiated',
        '[21:42:31] verification-agent: Error rate: 0.3% (< 0.5% target) [PASS]',
        '[21:42:31] verification-agent: p95 latency: 420ms (< 500ms target) [PASS]',
        '[21:42:31] verification-agent: Synthetic checkout transaction executed -> HTTP 200 OK [PASS]',
        '[21:42:31] verification-agent: RECOVERY VERIFIED'
      ]
    },
    {
      id: 'step-13',
      stepIndex: 13,
      timeOffsetSec: 24,
      displayTime: '21:42:32',
      agentRole: 'learning',
      title: 'Recording Outcome & Knowledge Base Update',
      category: 'learning',
      summary: 'Updating operational incident pattern memory, SOP success statistics, and immutable audit ledger.',
      result: 'Incident pattern updated. SOP success rate updated to 98.8% (14 resolved). Audit record #AUD-9912 generated.',
      evidence: 'Payment API Database Recovery has successfully resolved 14 similar incidents.',
      logLines: [
        '[21:42:32] learning-agent: Updating pattern fingerprint #pat-aurora-conn-exhaust',
        '[21:42:32] learning-agent: Updating SOP execution statistics: 14 executions, 98.8% success',
        '[21:42:32] learning-agent: Appending cryptographic hash to immutable audit log #AUD-9912',
        '[21:42:32] orchestrator: Incident INC-042 officially CLOSED and resolved'
      ]
    }
  ],
  failureSteps: [
    {
      id: 'fail-step-1',
      stepIndex: 11,
      timeOffsetSec: 18,
      displayTime: '21:42:26',
      agentRole: 'remediation',
      title: 'Skill 3/4: Primary Scale Capacity Failed',
      category: 'result',
      summary: 'ECS capacity provider returned CapacityUnavailableException. Primary remediation failed.',
      action: 'Primary remediation Skill failed. Evaluating approved fallback Skills.',
      result: 'FAILED: Capacity unavailable in us-east-1a availability zone.',
      skillExecution: {
        skillNumber: 3,
        skillName: 'Scale Application Capacity',
        status: 'failed',
        durationSec: 3.2,
        actionText: 'Attempted to provision 3 additional ECS container instances',
        resultText: 'FAILED: AWS ECS CapacityUnavailable in AZ us-east-1a',
        targetService: 'payments-api'
      },
      logLines: [
        '[21:42:26] skill-runner: AWS ECS CapacityUnavailable in AZ us-east-1a',
        '[21:42:27] remediation-agent: Primary Skill failed. Invoking approved fallback procedure...'
      ]
    },
    {
      id: 'fail-step-2',
      stepIndex: 12,
      timeOffsetSec: 20,
      displayTime: '21:42:28',
      agentRole: 'remediation',
      title: 'Fallback Skill: Route Traffic to Healthy AZ',
      category: 'action',
      summary: 'Executing approved fallback Skill: Rerouting 60% of ingress payment traffic to healthy us-east-1b cluster.',
      action: 'Update Route53 weighted target group and re-route traffic.',
      result: 'Traffic rebalanced across AZs. Latency dropped to 480ms.',
      logLines: [
        '[21:42:28] remediation-agent: Executing fallback Skill: reroute_ingress_traffic',
        '[21:42:30] skill-runner: Traffic rebalanced. 100% requests served by healthy instances'
      ]
    },
    {
      id: 'fail-step-3',
      stepIndex: 13,
      timeOffsetSec: 24,
      displayTime: '21:42:32',
      agentRole: 'verification',
      title: 'Fallback Verification: Recovery Verified',
      category: 'verification',
      summary: 'Verification confirms fallback route mitigated the incident. 0.4% error rate.',
      result: 'Recovery verified via fallback mitigation pathway.',
      telemetrySnapshot: {
        cpuPercent: 52,
        memoryPercent: 58,
        latencyMs: 480,
        errorRatePercent: 0.4,
        healthyInstances: 6,
        totalInstances: 6,
        requestVolumeRps: 1410,
        dbConnectionUtilizationPercent: 46
      },
      logLines: [
        '[21:42:32] verification-agent: Fallback mitigation successful. Recovery confirmed.'
      ]
    }
  ],
  rollbackSteps: [
    {
      id: 'roll-step-1',
      stepIndex: 11,
      timeOffsetSec: 18,
      displayTime: '21:42:26',
      agentRole: 'verification',
      title: 'Verification Failed: Latency Remains Above Threshold',
      category: 'observation',
      summary: 'Verification Agent detected latency worsened to 3.4s after initial pool flush.',
      observation: 'Latency remains above threshold (3.4s). Verification failed.',
      result: 'Triggering approved rollback Skill.',
      logLines: [
        '[21:42:26] verification-agent: Probe failed: latency=3400ms > threshold=1200ms',
        '[21:42:27] remediation-agent: Initiating approved rollback Skill: restore_prior_connection_pool_config'
      ]
    },
    {
      id: 'roll-step-2',
      stepIndex: 12,
      timeOffsetSec: 21,
      displayTime: '21:42:29',
      agentRole: 'remediation',
      title: 'Rollback Skill Completed',
      category: 'action',
      summary: 'Restored previous connection pool configuration and restarted pool proxies.',
      action: 'Rollback completed successfully in 2.8 seconds.',
      result: 'Previous known-good configuration active.',
      logLines: [
        '[21:42:29] remediation-agent: Rollback Skill completed. Known-good config restored.'
      ]
    },
    {
      id: 'roll-step-3',
      stepIndex: 13,
      timeOffsetSec: 24,
      displayTime: '21:42:32',
      agentRole: 'verification',
      title: 'Recovery Verified Post-Rollback',
      category: 'verification',
      summary: 'Independent verification confirms stable baseline restored. Error rate 0.4%.',
      result: 'Recovery verified post-rollback.',
      telemetrySnapshot: {
        cpuPercent: 51,
        memoryPercent: 54,
        latencyMs: 450,
        errorRatePercent: 0.4,
        healthyInstances: 6,
        totalInstances: 6,
        requestVolumeRps: 1430,
        dbConnectionUtilizationPercent: 44
      },
      logLines: [
        '[21:42:32] verification-agent: Post-rollback verification passed. Environment recovered.'
      ]
    }
  ]
};

export const SCENARIO_INC_088: SimulationScenario = {
  id: 'scenario-inc-088',
  incidentId: 'INC-088',
  title: 'Failed Canary Deployment with 32% 5xx Spike (High Risk)',
  severity: 'critical',
  service: 'checkout-frontend',
  cluster: 'gke-prod-us-central1',
  layer: 'Application/Middleware',
  objective: 'Halt failing canary release and restore previous production build v3.0.4.',
  initialTelemetry: {
    cpuPercent: 94,
    memoryPercent: 91,
    latencyMs: 3800,
    errorRatePercent: 32.4,
    healthyInstances: 2,
    totalInstances: 8,
    requestVolumeRps: 2100,
    dbConnectionUtilizationPercent: 78
  },
  midTelemetry: {
    cpuPercent: 68,
    memoryPercent: 72,
    latencyMs: 950,
    errorRatePercent: 4.8,
    healthyInstances: 6,
    totalInstances: 8,
    requestVolumeRps: 2050,
    dbConnectionUtilizationPercent: 55
  },
  finalTelemetry: {
    cpuPercent: 42,
    memoryPercent: 49,
    latencyMs: 310,
    errorRatePercent: 0.1,
    healthyInstances: 8,
    totalInstances: 8,
    requestVolumeRps: 2180,
    dbConnectionUtilizationPercent: 38
  },
  sop: {
    id: 'sop-deploy-rb-31',
    name: 'Production Deployment Rollback',
    version: 'v3.1',
    matchPercent: 98.2,
    historicalExecutions: 8,
    successRatePercent: 100.0,
    riskLevel: 'high',
    status: 'Approved',
    requiresApproval: true,
    skillsCount: 3,
    description: 'High-risk automated canary drain and blue/green traffic redirect to previous stable replica deployment.'
  },
  agentTimes: {
    detectionSec: 1.8,
    investigationSec: 2.9,
    correlationSec: 1.4,
    sopSec: 1.0,
    remediationSec: 18.2,
    verificationSec: 4.5,
    totalSec: 29.8,
    mttrAvoidedMin: 55
  },
  rootCauseCandidates: [
    {
      cause: 'Malformed build artifact in Canary v3.1.0',
      confidencePercent: 97,
      selected: true,
      rationale: 'Uncaught TypeError in chunk-vendor-react bundle causing instant client-side crash loops.'
    },
    {
      cause: 'Kubernetes ingress controller timeout',
      confidencePercent: 24,
      selected: false,
      rationale: 'Timeouts are client-side disconnects secondary to front-end pod crash-loops.'
    }
  ],
  verificationCriteria: [
    {
      id: 'crit-088-1',
      name: 'HTTP 5xx Error Rate',
      metric: 'ingress.http.5xx',
      target: '< 0.5%',
      achieved: '0.1%',
      status: 'pass'
    },
    {
      id: 'crit-088-2',
      name: 'Canary Traffic Shift',
      metric: 'istio.traffic.canary',
      target: '0%',
      achieved: '0%',
      status: 'pass'
    },
    {
      id: 'crit-088-3',
      name: 'Healthy Stable Pods',
      metric: 'k8s.pods.ready',
      target: '8 / 8',
      achieved: '8 / 8',
      status: 'pass'
    }
  ],
  customerSummary: {
    whatHappened: 'Canary deployment v3.1.0 caused an immediate 32% HTTP 5xx error rate.',
    whatHealixFound: 'Root cause was a malformed vendor JavaScript chunk crashing client hydration.',
    whatHealixDid: 'Requested and secured human approval for High-Risk Rollback SOP, drained canary traffic, and reverted ingress to v3.0.4.',
    skillsUsed: '3 operational Skills (Validate Canary Errors, Drain Canary Traffic, Rollback Replica Deployment).',
    didRequireApproval: 'Yes — High-Risk Skill required and received operator authorization before execution.',
    didItRecover: 'Yes — Error rate returned to 0.1% within 28 seconds.',
    howVerified: 'Independent traffic telemetry verification and synthetic page load tests.'
  },
  normalSteps: [
    {
      id: 's88-1',
      stepIndex: 1,
      timeOffsetSec: 0,
      displayTime: '14:10:02',
      agentRole: 'detection',
      title: 'Critical Canary Anomaly Detected',
      category: 'observation',
      summary: 'HTTP 5xx rate surged to 32.4% within 90 seconds of canary release dispatch.',
      observation: 'Frontend canary deployment v3.1.0 throwing uncaught TypeError in 1/3 of sessions.',
      logLines: ['[14:10:02] detection-agent: ALERT 5xx spike on checkout-frontend: 32.4% (Threshold: 1.0%)']
    },
    {
      id: 's88-2',
      stepIndex: 2,
      timeOffsetSec: 2,
      displayTime: '14:10:04',
      agentRole: 'investigation',
      title: 'Investigating Telemetry & Logs',
      category: 'tool',
      summary: 'Queried error traces and pod logs across GKE cluster.',
      toolCall: {
        agentRole: 'investigation',
        toolName: 'get_deployment_health',
        target: 'checkout-frontend-canary',
        input: { deployment: 'checkout-frontend', release: 'v3.1.0' },
        output: { errorRate: '32.4%', crashLoopCount: 14, impactedUsersEst: 1840 },
        status: 'degraded',
        durationMs: 380
      },
      logLines: ['[14:10:04] investigation-agent: 14 pods in CrashLoopBackOff on v3.1.0']
    },
    {
      id: 's88-3',
      stepIndex: 3,
      timeOffsetSec: 4,
      displayTime: '14:10:06',
      agentRole: 'correlation',
      title: 'Correlating Deploy Event with Error Spike',
      category: 'decision',
      summary: 'Direct correlation confirmed between ArgoCD sync event #9921 and error spike.',
      logLines: ['[14:10:06] correlation-agent: Correlation coefficient = 0.99 with git commit #7a4f91e']
    },
    {
      id: 's88-4',
      stepIndex: 4,
      timeOffsetSec: 6,
      displayTime: '14:10:08',
      agentRole: 'root_cause',
      title: 'Root Cause Confirmed: Broken Build Artifact',
      category: 'result',
      summary: 'Malformed build artifact in Canary v3.1.0 identified with 97% confidence.',
      logLines: ['[14:10:08] root-cause-agent: Build artifact regression identified']
    },
    {
      id: 's88-5',
      stepIndex: 5,
      timeOffsetSec: 7,
      displayTime: '14:10:09',
      agentRole: 'sop',
      title: 'Selected SOP: Production Deployment Rollback v3.1',
      category: 'decision',
      summary: 'SOP matched with 98.2% accuracy. Classification: High Risk.',
      logLines: ['[14:10:09] sop-agent: Selected SOP: Production Deployment Rollback v3.1 (High Risk)']
    },
    {
      id: 's88-6',
      stepIndex: 6,
      timeOffsetSec: 9,
      displayTime: '14:10:11',
      agentRole: 'policy',
      title: 'HUMAN APPROVAL REQUIRED (High Risk Skill)',
      category: 'policy',
      summary: 'Policy Agent paused execution. SOP contains High Risk Skill requiring human sign-off.',
      requiresApproval: true,
      decision: 'Action paused. Awaiting human operator approval per Tenant Governance Policy #POL-GOV-HIGH.',
      logLines: [
        '[14:10:11] policy-agent: SOP contains High Risk Skill: rollback_production_deployment',
        '[14:10:11] policy-agent: PAUSED: Human Approval Required before execution'
      ]
    },
    {
      id: 's88-7',
      stepIndex: 7,
      timeOffsetSec: 13,
      displayTime: '14:10:15',
      agentRole: 'remediation',
      title: 'Approval Granted — Executing Rollback Skill',
      category: 'skill',
      summary: 'Operator granted approval. Executing canary drain and restoring v3.0.4.',
      skillExecution: {
        skillNumber: 1,
        skillName: 'Rollback Production Deployment',
        status: 'complete',
        durationSec: 5.4,
        actionText: 'Shift Istio virtual service traffic 100% to stable v3.0.4',
        resultText: 'Traffic drained from canary. Stable v3.0.4 taking 100% traffic.',
        targetService: 'checkout-frontend'
      },
      telemetrySnapshot: {
        cpuPercent: 68,
        memoryPercent: 72,
        latencyMs: 950,
        errorRatePercent: 4.8,
        healthyInstances: 6,
        totalInstances: 8,
        requestVolumeRps: 2050,
        dbConnectionUtilizationPercent: 55
      },
      logLines: [
        '[14:10:15] remediation-agent: Approval validated by Sarah Chen (Approver)',
        '[14:10:18] skill-runner: Istio virtual service weights updated: stable=100%, canary=0%'
      ]
    },
    {
      id: 's88-8',
      stepIndex: 8,
      timeOffsetSec: 19,
      displayTime: '14:10:21',
      agentRole: 'verification',
      title: 'Independent Verification: Recovery Confirmed',
      category: 'verification',
      summary: 'Error rate dropped to 0.1%. All 8 stable pods reporting healthy.',
      result: 'Recovery verified. Zero 5xx errors recorded in 60s probe.',
      telemetrySnapshot: {
        cpuPercent: 42,
        memoryPercent: 49,
        latencyMs: 310,
        errorRatePercent: 0.1,
        healthyInstances: 8,
        totalInstances: 8,
        requestVolumeRps: 2180,
        dbConnectionUtilizationPercent: 38
      },
      logLines: ['[14:10:21] verification-agent: Ingress error rate nominal: 0.1% [PASS]']
    },
    {
      id: 's88-9',
      stepIndex: 9,
      timeOffsetSec: 21,
      displayTime: '14:10:23',
      agentRole: 'learning',
      title: 'Audit Log Recorded & Knowledge Updated',
      category: 'learning',
      summary: 'Deployment failure flagged in CI/CD pipeline. Rollback logged to immutable audit ledger.',
      logLines: ['[14:10:23] learning-agent: Logged audit entry #AUD-9944 with human approval signature']
    }
  ]
};

export const SCENARIO_INC_055: SimulationScenario = {
  id: 'scenario-inc-055',
  incidentId: 'INC-055',
  title: 'Kubernetes Pod CPU Throttling & Node Eviction',
  severity: 'high',
  service: 'order-processing-service',
  cluster: 'eks-prod-us-west-2',
  layer: 'Operating System',
  objective: 'Mitigate CPU throttling on worker nodes and right-size HPA replica limits.',
  initialTelemetry: {
    cpuPercent: 96,
    memoryPercent: 89,
    latencyMs: 1850,
    errorRatePercent: 4.2,
    healthyInstances: 4,
    totalInstances: 10,
    requestVolumeRps: 3200,
    dbConnectionUtilizationPercent: 62
  },
  midTelemetry: {
    cpuPercent: 71,
    memoryPercent: 74,
    latencyMs: 780,
    errorRatePercent: 1.1,
    healthyInstances: 8,
    totalInstances: 10,
    requestVolumeRps: 3150,
    dbConnectionUtilizationPercent: 54
  },
  finalTelemetry: {
    cpuPercent: 44,
    memoryPercent: 51,
    latencyMs: 290,
    errorRatePercent: 0.1,
    healthyInstances: 10,
    totalInstances: 10,
    requestVolumeRps: 3250,
    dbConnectionUtilizationPercent: 40
  },
  sop: {
    id: 'sop-k8s-scale-12',
    name: 'Kubernetes Pod Autoscale & Node Buffer Expansion',
    version: 'v1.8',
    matchPercent: 94.8,
    historicalExecutions: 22,
    successRatePercent: 99.1,
    riskLevel: 'medium',
    status: 'Approved',
    requiresApproval: false,
    skillsCount: 3,
    description: 'Horizontal Pod Autoscaler (HPA) scale adjustment, CPU limit reallocation, and Karpenter node headroom provision.'
  },
  agentTimes: {
    detectionSec: 1.5,
    investigationSec: 2.7,
    correlationSec: 1.6,
    sopSec: 1.1,
    remediationSec: 12.4,
    verificationSec: 3.8,
    totalSec: 23.1,
    mttrAvoidedMin: 38
  },
  rootCauseCandidates: [
    {
      cause: 'CFS quota throttling on batch worker pods',
      confidencePercent: 92,
      selected: true,
      rationale: 'Linux Completely Fair Scheduler (CFS) periods throttled 42% of CPU time cycles due to restrictive cgroup cpu.cfs_quota_us settings.'
    },
    {
      cause: 'Node-level kernel memory exhaustion',
      confidencePercent: 28,
      selected: false,
      rationale: 'Kernel slab allocation and dentry caches remain within normal limits; swap activity is 0%.'
    }
  ],
  verificationCriteria: [
    {
      id: 'crit-055-1',
      name: 'CPU Throttling Rate',
      metric: 'container.cpu.throttled_time',
      target: '< 2%',
      achieved: '0.4%',
      status: 'pass'
    },
    {
      id: 'crit-055-2',
      name: 'p95 Service Latency',
      metric: 'grpc.latency.p95',
      target: '< 400ms',
      achieved: '290ms',
      status: 'pass'
    },
    {
      id: 'crit-055-3',
      name: 'Ready Pod Replicas',
      metric: 'k8s.deployment.ready_replicas',
      target: '10 / 10',
      achieved: '10 / 10',
      status: 'pass'
    }
  ],
  customerSummary: {
    whatHappened: 'Order Processing Service latency jumped to 1.85s due to heavy CPU throttling on Kubernetes worker pods.',
    whatHealixFound: 'Root cause was restrictive CFS CPU quota limits causing 42% packet processing delays during flash sales.',
    whatHealixDid: 'Applied approved Kubernetes Autoscale SOP: adjusted HPA min-replicas to 10 and scaled cgroup CPU headroom via Karpenter.',
    skillsUsed: '3 operational Skills (Inspect CFS Quota, Update HPA Scale, Verify Pod Health).',
    didRequireApproval: 'No — Medium-risk autonomous autoscale policy executed automatically.',
    didItRecover: 'Yes — Latency plunged to 290ms with 0% dropped transactions.',
    howVerified: 'Independent eBPF socket monitoring and synthetic load generation probe.'
  },
  normalSteps: [
    {
      id: 's55-1',
      stepIndex: 1,
      timeOffsetSec: 0,
      displayTime: '09:14:20',
      agentRole: 'detection',
      title: 'Pod CPU Throttling Alert Ingested',
      category: 'observation',
      summary: 'Alert fired: OrderProcessingCpuThrottled > 40%.',
      observation: 'Order processing queue latency spiked to 1,850ms. 6 of 10 pods failing liveness probes.',
      logLines: ['[09:14:20] detection-agent: ALERT OrderProcessingCpuThrottled in cluster eks-prod-us-west-2']
    },
    {
      id: 's55-2',
      stepIndex: 2,
      timeOffsetSec: 2,
      displayTime: '09:14:22',
      agentRole: 'investigation',
      title: 'eBPF CPU Metrics & cgroup Inspection',
      category: 'tool',
      summary: 'Investigating cgroup quota metrics and node utilization.',
      toolCall: {
        agentRole: 'investigation',
        toolName: 'inspect_cgroup_throttling',
        target: 'order-processing-service',
        input: { namespace: 'checkout-prod', container: 'order-processor' },
        output: { throttledPercent: '42.8%', currentReplicas: 4, desiredReplicas: 10 },
        status: 'degraded',
        durationMs: 340
      },
      logLines: ['[09:14:22] investigation-agent: CFS period throttled 42.8% of clock cycles']
    },
    {
      id: 's55-3',
      stepIndex: 3,
      timeOffsetSec: 4,
      displayTime: '09:14:24',
      agentRole: 'correlation',
      title: 'Correlating Queue Depth with CPU Limits',
      category: 'decision',
      summary: 'Queue depth surge correlated directly with throttled CPU limits on existing 4 pods.',
      logLines: ['[09:14:24] correlation-agent: Correlated 94 events into 1 actionable topology incident']
    },
    {
      id: 's55-4',
      stepIndex: 4,
      timeOffsetSec: 6,
      displayTime: '09:14:26',
      agentRole: 'root_cause',
      title: 'Root Cause: Strict CFS CPU Quota Limit',
      category: 'result',
      summary: 'Identified CFS quota throttling as root cause with 92% confidence.',
      logLines: ['[09:14:26] root-cause-agent: Root cause: CFS quota starvation on 4 pods']
    },
    {
      id: 's55-5',
      stepIndex: 5,
      timeOffsetSec: 7,
      displayTime: '09:14:27',
      agentRole: 'sop',
      title: 'Matched SOP: Kubernetes Pod Autoscale v1.8',
      category: 'decision',
      summary: 'Matched approved autoscale procedure with 94.8% confidence. Medium risk.',
      logLines: ['[09:14:27] sop-agent: Selected SOP: Kubernetes Pod Autoscale & Node Buffer Expansion v1.8']
    },
    {
      id: 's55-6',
      stepIndex: 6,
      timeOffsetSec: 9,
      displayTime: '09:14:29',
      agentRole: 'policy',
      title: 'Auto-Approved Under Cluster Fleet Policy',
      category: 'policy',
      summary: 'Tenant policy allows autonomous scaling up to 12 replicas. Execution pre-authorized.',
      logLines: ['[09:14:29] policy-agent: Auto-approved under rule #POL-K8S-AUTOSCALE']
    },
    {
      id: 's55-7',
      stepIndex: 7,
      timeOffsetSec: 12,
      displayTime: '09:14:32',
      agentRole: 'remediation',
      title: 'Executing Skill: Adjust HPA & Spin Node Buffer',
      category: 'skill',
      summary: 'Scaled deployment to 10 replicas and provisioned node headroom via Karpenter.',
      skillExecution: {
        skillNumber: 1,
        skillName: 'Scale Kubernetes Deployment',
        status: 'complete',
        durationSec: 4.1,
        actionText: 'Adjust HPA minReplicas: 4 -> 10, relax cpu limitburst',
        resultText: 'All 10 pods launched and passed readiness probes.',
        targetService: 'order-processing-service'
      },
      telemetrySnapshot: {
        cpuPercent: 71,
        memoryPercent: 74,
        latencyMs: 780,
        errorRatePercent: 1.1,
        healthyInstances: 8,
        totalInstances: 10,
        requestVolumeRps: 3150,
        dbConnectionUtilizationPercent: 54
      },
      logLines: [
        '[09:14:32] remediation-agent: Executing scale_k8s_deployment',
        '[09:14:35] skill-runner: 6 new pods scheduled across 3 worker nodes'
      ]
    },
    {
      id: 's55-8',
      stepIndex: 8,
      timeOffsetSec: 17,
      displayTime: '09:14:37',
      agentRole: 'verification',
      title: 'Independent Verification: CPU Throttling 0.4%',
      category: 'verification',
      summary: 'Verification Agent confirms CPU throttling reduced to 0.4% and latency dropped to 290ms.',
      telemetrySnapshot: {
        cpuPercent: 44,
        memoryPercent: 51,
        latencyMs: 290,
        errorRatePercent: 0.1,
        healthyInstances: 10,
        totalInstances: 10,
        requestVolumeRps: 3250,
        dbConnectionUtilizationPercent: 40
      },
      logLines: ['[09:14:37] verification-agent: Latency: 290ms | Throttling: 0.4% [PASS]']
    },
    {
      id: 's55-9',
      stepIndex: 9,
      timeOffsetSec: 19,
      displayTime: '09:14:39',
      agentRole: 'learning',
      title: 'Knowledge Base Updated & SOP Calibrated',
      category: 'learning',
      summary: 'Updated HPA baseline recommendations. Audit entry #AUD-9967 recorded.',
      logLines: ['[09:14:39] learning-agent: Knowledge base updated with new HPA threshold metrics']
    }
  ]
};

export const SCENARIO_INC_093: SimulationScenario = {
  id: 'scenario-inc-093',
  incidentId: 'INC-093',
  title: 'AI Model Inference Latency Spike & Token Burst',
  severity: 'high',
  service: 'ai-gateway-proxy',
  cluster: 'vertex-ai-multiregion',
  layer: 'AI/LLM Workloads',
  objective: 'Throttle recursive token prompt burst and failover to quantized fallback model.',
  initialTelemetry: {
    cpuPercent: 95,
    memoryPercent: 93,
    latencyMs: 4200,
    errorRatePercent: 12.8,
    healthyInstances: 2,
    totalInstances: 6,
    requestVolumeRps: 840,
    dbConnectionUtilizationPercent: 88
  },
  midTelemetry: {
    cpuPercent: 64,
    memoryPercent: 68,
    latencyMs: 1100,
    errorRatePercent: 1.8,
    healthyInstances: 5,
    totalInstances: 6,
    requestVolumeRps: 820,
    dbConnectionUtilizationPercent: 58
  },
  finalTelemetry: {
    cpuPercent: 39,
    memoryPercent: 46,
    latencyMs: 380,
    errorRatePercent: 0.2,
    healthyInstances: 6,
    totalInstances: 6,
    requestVolumeRps: 850,
    dbConnectionUtilizationPercent: 34
  },
  sop: {
    id: 'sop-ai-circuit-breaker-09',
    name: 'AI Gateway Circuit Breaker & Fallback Failover',
    version: 'v2.1',
    matchPercent: 97.6,
    historicalExecutions: 11,
    successRatePercent: 100.0,
    riskLevel: 'medium',
    status: 'Approved',
    requiresApproval: false,
    skillsCount: 3,
    description: 'Enforce prompt length ceiling, trip recursive circuit breaker, and route inference to Vertex AI Gemini Flash replica.'
  },
  agentTimes: {
    detectionSec: 1.4,
    investigationSec: 2.5,
    correlationSec: 1.2,
    sopSec: 0.9,
    remediationSec: 11.8,
    verificationSec: 3.6,
    totalSec: 21.4,
    mttrAvoidedMin: 45
  },
  rootCauseCandidates: [
    {
      cause: 'Recursive XML prompt loop exceeding 16k context window',
      confidencePercent: 96,
      selected: true,
      rationale: 'Client prompt proxy passed circular nested XML payload causing GPU attention kv-cache thrashing.'
    },
    {
      cause: 'Cloud provider model endpoint quota throttle',
      confidencePercent: 22,
      selected: false,
      rationale: 'Account quota has 4.2x headroom; timeouts are generated internally at inference worker layer.'
    }
  ],
  verificationCriteria: [
    {
      id: 'crit-093-1',
      name: 'Inference Latency (p95)',
      metric: 'ai.inference.latency.p95',
      target: '< 600ms',
      achieved: '380ms',
      status: 'pass'
    },
    {
      id: 'crit-093-2',
      name: 'Context Window Overflow Rate',
      metric: 'ai.prompt.overflow_errors',
      target: '0/min',
      achieved: '0/min',
      status: 'pass'
    },
    {
      id: 'crit-093-3',
      name: 'Fallback Route Health',
      metric: 'gateway.fallback.health',
      target: '100% OK',
      achieved: '100% OK',
      status: 'pass'
    }
  ],
  customerSummary: {
    whatHappened: 'AI Gateway inference latency spiked to 4.2 seconds due to recursive prompt loop thrashing GPU memory.',
    whatHealixFound: 'Root cause was circular nested XML prompt payloads causing attention KV-cache memory exhaustion.',
    whatHealixDid: 'Tripped AI prompt circuit breaker, enforced 4,096 token ceiling, and rerouted overflow traffic to fallback model.',
    skillsUsed: '3 operational Skills (Engage Circuit Breaker, Enforce Token Ceiling, Failover Model Endpoint).',
    didRequireApproval: 'No — Pre-approved under AI Governance auto-remediation policy.',
    didItRecover: 'Yes — Inference latency dropped to 380ms with 100% semantic quality maintained.',
    howVerified: 'Independent token generation probe + semantic accuracy evaluator.'
  },
  normalSteps: [
    {
      id: 's93-1',
      stepIndex: 1,
      timeOffsetSec: 0,
      displayTime: '17:35:10',
      agentRole: 'detection',
      title: 'AI Inference Latency Degradation Detected',
      category: 'observation',
      summary: 'Inference latency spiked to 4,200ms on ai-gateway-proxy.',
      observation: 'Tokens per second dropped by 78%. 12.8% of client requests timing out.',
      logLines: ['[17:35:10] detection-agent: ALERT ModelLatencySpike on ai-gateway-proxy: 4200ms']
    },
    {
      id: 's93-2',
      stepIndex: 2,
      timeOffsetSec: 2,
      displayTime: '17:35:12',
      agentRole: 'investigation',
      title: 'Inspecting Model KV-Cache & Token Metrics',
      category: 'tool',
      summary: 'Querying GPU memory utilization and token throughput metrics.',
      toolCall: {
        agentRole: 'investigation',
        toolName: 'get_model_telemetry',
        target: 'ai-gateway-proxy',
        input: { model: 'mistral-large-2', endpoint: 'us-central1' },
        output: { kvCacheMemoryUsed: '98.4%', averagePromptTokens: 14200, status: 'DEGRADED' },
        status: 'degraded',
        durationMs: 310
      },
      logLines: ['[17:35:12] investigation-agent: GPU KV-Cache utilization at 98.4%']
    },
    {
      id: 's93-3',
      stepIndex: 3,
      timeOffsetSec: 4,
      displayTime: '17:35:14',
      agentRole: 'correlation',
      title: 'Correlating Recursive Prompts to GPU Thrashing',
      category: 'decision',
      summary: 'Prompt token explosion correlated with single batch worker client API key.',
      logLines: ['[17:35:14] correlation-agent: Isolated 85 duplicate recursive prompt payloads']
    },
    {
      id: 's93-4',
      stepIndex: 4,
      timeOffsetSec: 6,
      displayTime: '17:35:16',
      agentRole: 'root_cause',
      title: 'Root Cause: Recursive Prompt Context Overflow',
      category: 'result',
      summary: 'Recursive prompt loop isolated with 96% confidence.',
      logLines: ['[17:35:16] root-cause-agent: Root cause: Context window saturation secondary to cyclic XML recursion']
    },
    {
      id: 's93-5',
      stepIndex: 5,
      timeOffsetSec: 7,
      displayTime: '17:35:17',
      agentRole: 'sop',
      title: 'Matched SOP: AI Gateway Circuit Breaker v2.1',
      category: 'decision',
      summary: 'Selected approved AI circuit breaker procedure with 97.6% confidence.',
      logLines: ['[17:35:17] sop-agent: Selected SOP: AI Gateway Circuit Breaker & Fallback Failover v2.1']
    },
    {
      id: 's93-6',
      stepIndex: 6,
      timeOffsetSec: 9,
      displayTime: '17:35:19',
      agentRole: 'policy',
      title: 'Auto-Approved Under AI Governance Policy',
      category: 'policy',
      summary: 'Pre-authorized under AI Safety Guardrails Policy #POL-AI-GUARD-04.',
      logLines: ['[17:35:19] policy-agent: Auto-approved under AI Governance safety policy']
    },
    {
      id: 's93-7',
      stepIndex: 7,
      timeOffsetSec: 12,
      displayTime: '17:35:22',
      agentRole: 'remediation',
      title: 'Executing Skill: Enforce Ceiling & Route Failover',
      category: 'skill',
      summary: 'Enforced 4,096 token ceiling at proxy and switched traffic to Gemini Flash fallback endpoint.',
      skillExecution: {
        skillNumber: 1,
        skillName: 'Engage AI Circuit Breaker',
        status: 'complete',
        durationSec: 3.8,
        actionText: 'Apply token ceiling, purge hung kv-cache, switch proxy upstream',
        resultText: 'Recursive requests truncated. Fallback endpoint active.',
        targetService: 'ai-gateway-proxy'
      },
      telemetrySnapshot: {
        cpuPercent: 64,
        memoryPercent: 68,
        latencyMs: 1100,
        errorRatePercent: 1.8,
        healthyInstances: 5,
        totalInstances: 6,
        requestVolumeRps: 820,
        dbConnectionUtilizationPercent: 58
      },
      logLines: [
        '[17:35:22] remediation-agent: Enforcing token ceiling = 4096 tokens',
        '[17:35:24] skill-runner: Upstream traffic redirected to gemini-flash fallback model'
      ]
    },
    {
      id: 's93-8',
      stepIndex: 8,
      timeOffsetSec: 16,
      displayTime: '17:35:26',
      agentRole: 'verification',
      title: 'Independent Verification: Latency 380ms',
      category: 'verification',
      summary: 'Inference latency normalized to 380ms. Context overflow errors dropped to 0/min.',
      telemetrySnapshot: {
        cpuPercent: 39,
        memoryPercent: 46,
        latencyMs: 380,
        errorRatePercent: 0.2,
        healthyInstances: 6,
        totalInstances: 6,
        requestVolumeRps: 850,
        dbConnectionUtilizationPercent: 34
      },
      logLines: ['[17:35:26] verification-agent: Latency: 380ms | Error rate: 0.2% [PASS]']
    },
    {
      id: 's93-9',
      stepIndex: 9,
      timeOffsetSec: 18,
      displayTime: '17:35:28',
      agentRole: 'learning',
      title: 'Incident Logged & Prompt Filter Guard Deployed',
      category: 'learning',
      summary: 'Prompt depth validator automatically registered in Kong gateway. Audit record #AUD-9982 stored.',
      logLines: ['[17:35:28] learning-agent: XML cyclomatic validator activated in API gateway']
    }
  ]
};

export const SIMULATION_SCENARIOS: Record<string, SimulationScenario> = {
  'scenario-inc-042': SCENARIO_INC_042,
  'scenario-inc-088': SCENARIO_INC_088,
  'scenario-inc-055': SCENARIO_INC_055,
  'scenario-inc-093': SCENARIO_INC_093
};

