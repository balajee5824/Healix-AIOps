import {
  UserRole,
  CorrelatedIncident,
  CorrelatedIncidentStatus,
  KnownPattern,
  SlaPolicyEntry,
  ObservabilityLayer,
  IncidentSeverity,
  TimelineEvent
} from '../types';
import { auth, db, doc, setDoc, updateDoc, cleanFirestoreData } from './firebase';
import { handleFirestoreError, OperationType } from './overviewData';
import { ensureTenantDomainSeeded, seedTenantCollectionIfEmpty, scopedDocId } from './firestoreSeed';

// RBAC Permissions check functions
export function canModifyIncidentStatus(role: UserRole): boolean {
  return role === 'ops_engineer' || role === 'approver' || role === 'tenant_admin' || role === 'super_admin';
}

export function canEditSlaPolicies(role: UserRole): boolean {
  return role === 'tenant_admin' || role === 'super_admin';
}

// Initial SLA Policies Table
export const INITIAL_SLA_POLICIES: SlaPolicyEntry[] = [
  {
    id: 'sla-info',
    severity: 'info',
    priority: 'P4',
    priorityLabel: 'P4 (Low)',
    responseSla: 'Next business day',
    resolutionSla: '48 hours',
    autoRemediationGracePeriod: 'No limit',
    escalationTarget: 'Weekly SRE Review',
    description: 'Informational logs, routine certificate renewals, scheduled maintenance notifications.',
    enabled: true
  },
  {
    id: 'sla-warning',
    severity: 'warning',
    priority: 'P3',
    priorityLabel: 'P3 (Medium)',
    responseSla: '4 hours',
    resolutionSla: '12 hours',
    autoRemediationGracePeriod: '30 mins',
    escalationTarget: 'Tier 1 On-Call',
    description: 'Subsystem performance degradation, non-blocking telemetry spikes, cache miss rates.',
    enabled: true
  },
  {
    id: 'sla-critical',
    severity: 'critical',
    priority: 'P2',
    priorityLabel: 'P2 (High)',
    responseSla: '1 hour',
    resolutionSla: '4 hours',
    autoRemediationGracePeriod: '5 mins',
    escalationTarget: 'SRE Primary & Service Owner',
    description: 'Partial service outage, database connection saturation, degraded payment pipelines.',
    enabled: true
  },
  {
    id: 'sla-disaster',
    severity: 'disaster',
    priority: 'P1',
    priorityLabel: 'P1 (Critical Blocker)',
    responseSla: '15 mins',
    resolutionSla: '1 hour',
    autoRemediationGracePeriod: 'Immediate (0s)',
    escalationTarget: 'Incident Commander & Executive Bridge',
    description: 'Complete regional cluster failure, severe data corruption risk, customer-facing total downtime.',
    enabled: true
  }
];

// Initial Known Patterns Library
export const INITIAL_KNOWN_PATTERNS: KnownPattern[] = [
  {
    id: 'pat-disk-full',
    tenantId: 'tenant-global-fintech',
    name: 'Disk full on log volume (/var/log/audit)',
    fingerprint: 'fp_a7f920bc881d3e41',
    layer: 'Operating System',
    repeatCount: 14,
    firstSeen: '2025-02-10T14:22:00Z',
    lastSeen: '12 mins ago',
    typicalRootCause: 'Rapid unrotated auditd & systemd journal ingestion filling root NVMe volume >95%.',
    defaultSeverity: 'warning',
    linkedRunbookId: 'rbk-logrotate-flush',
    linkedRunbookName: 'Log Volume Trim & S3 Archival',
    mttrReductionMinutes: 42,
    accuracyRatePercent: 98.4,
    tags: ['storage', 'auditd', 'nvme', 'disk-pressure']
  },
  {
    id: 'pat-postgres-starvation',
    tenantId: 'tenant-global-fintech',
    name: 'PostgreSQL connection pool exhaustion under API surge',
    fingerprint: 'fp_b391e482ffaa0914',
    layer: 'Application/Middleware',
    repeatCount: 22,
    firstSeen: '2025-01-18T09:15:00Z',
    lastSeen: '18 mins ago',
    typicalRootCause: 'PgBouncer max_client_conn ceiling reached due to unindexed long-running transaction queries.',
    defaultSeverity: 'critical',
    linkedRunbookId: 'rbk-pgbouncer-pool-scale',
    linkedRunbookName: 'PgBouncer Pool Scale & Query Throttle',
    mttrReductionMinutes: 65,
    accuracyRatePercent: 96.8,
    tags: ['database', 'pgbouncer', 'connection-pool', 'deadlock']
  },
  {
    id: 'pat-kafka-leader-skew',
    tenantId: 'tenant-global-fintech',
    name: 'Kafka broker partition leader imbalance',
    fingerprint: 'fp_c48209aa47bb12fe',
    layer: 'Application/Middleware',
    repeatCount: 8,
    firstSeen: '2025-03-04T18:00:00Z',
    lastSeen: '3 days ago',
    typicalRootCause: 'Zookeeper/KRaft metadata sync delay during rolling restart caused 70% of topics to pin to Broker-03.',
    defaultSeverity: 'warning',
    linkedRunbookId: 'rbk-kafka-rebalance',
    linkedRunbookName: 'Kafka Partition Leader Dynamic Rebalance',
    mttrReductionMinutes: 38,
    accuracyRatePercent: 94.2,
    tags: ['kafka', 'streaming', 'partition-skew', 'throughput']
  },
  {
    id: 'pat-ebpf-syn-flood',
    tenantId: 'tenant-global-fintech',
    name: 'eBPF socket buffer overflow under syn-flood spike',
    fingerprint: 'fp_d88190fe32aa410b',
    layer: 'Network',
    repeatCount: 5,
    firstSeen: '2025-04-11T21:40:00Z',
    lastSeen: '1 day ago',
    typicalRootCause: 'Inbound edge ingress NIC ring buffer saturation triggering tail drops in Cilium XDP filter.',
    defaultSeverity: 'critical',
    linkedRunbookId: 'rbk-ebpf-synproxy',
    linkedRunbookName: 'eBPF SYN-Proxy & Dynamic Rate Limiter',
    mttrReductionMinutes: 54,
    accuracyRatePercent: 92.5,
    tags: ['network', 'ebpf', 'cilium', 'syn-flood', 'xdp']
  },
  {
    id: 'pat-jvm-oom-freeze',
    tenantId: 'tenant-global-fintech',
    name: 'JVM GC pause freeze & heap fragmentation (OOM)',
    fingerprint: 'fp_e1194bc028fa9932',
    layer: 'Application/Middleware',
    repeatCount: 19,
    firstSeen: '2025-01-25T11:05:00Z',
    lastSeen: '2 hours ago',
    typicalRootCause: 'High allocation rate of temporary serialization buffers in Settlement Engine causing G1GC stop-the-world.',
    defaultSeverity: 'critical',
    linkedRunbookId: 'rbk-jvm-dump-recycle',
    linkedRunbookName: 'JVM Memory Dump & Graceful Rolling Restart',
    mttrReductionMinutes: 72,
    accuracyRatePercent: 97.6,
    tags: ['jvm', 'heap-dump', 'gc-pause', 'memory-leak']
  },
  {
    id: 'pat-gemini-rate-limit',
    tenantId: 'tenant-global-fintech',
    name: 'LLM Token Rate Limit (HTTP 429) on Gemini Endpoint',
    fingerprint: 'fp_f74218cd63aa1109',
    layer: 'AI/LLM Workloads',
    repeatCount: 16,
    firstSeen: '2025-02-28T16:50:00Z',
    lastSeen: '45 mins ago',
    typicalRootCause: 'Sudden burst of parallel summary agents exceeding quota threshold (RPM/TPM limit).',
    defaultSeverity: 'warning',
    linkedRunbookId: 'rbk-ai-gateway-fallback',
    linkedRunbookName: 'AI Gateway Adaptive Backoff & Circuit Breaker',
    mttrReductionMinutes: 30,
    accuracyRatePercent: 99.1,
    tags: ['ai-workload', 'gemini', 'rate-limit', '429', 'circuit-breaker']
  }
];

// Initial Correlated Incidents List
export const INITIAL_CORRELATED_INCIDENTS: CorrelatedIncident[] = [
  {
    id: 'inc-corr-8842',
    tenantId: 'tenant-global-fintech',
    title: 'Amazon RDS Aurora PostgreSQL Connection Pool Exhaustion & ALB 504 Surge',
    layer: 'Database',
    severity: 'critical',
    status: 'investigating',
    correlatedAlertsCount: 42,
    cluster: 'aws-us-east-1-aurora-cluster',
    blastRadius: 'AWS ALB Payment TargetGroup, Settlement API, Order Processor',
    affectedServices: ['aurora-pg-cluster-writer-01', 'api-gateway-us-east', 'pg-bouncer-pool-01', 'settlement-engine-v2'],
    detectedAt: '2026-08-25T21:55:00Z',
    detectedTimestamp: Date.now() - 18 * 60 * 1000,
    assignedEngineer: {
      id: 'usr-sarah-chen',
      name: 'Sarah Chen',
      email: 's.chen@apexfintech.com',
      avatarColor: 'bg-emerald-500',
      role: 'Staff SRE',
      initials: 'SC'
    },
    rootCauseSummary: 'CloudWatch alarm awsdms-rds-aurora-db-connections-high triggered: DatabaseConnections reached 98% (980/1000 max connections). Unindexed transaction query held exclusive table locks, starving PgBouncer client pool and cascading ALB 504 timeouts.',
    impactSummary: '3,420 checkout transactions delayed; p99 latency spiked to 4,820ms across US-East-1 cluster.',
    patternMatch: {
      patternId: 'pat-rds-pool-exhaustion',
      patternName: 'AWS RDS Aurora connection pool exhaustion under API surge',
      confidencePercent: 96.8,
      matchedFingerprint: 'fp_b391e482ffaa0914',
      historicalOccurrences: 22
    },
    rootCauseTimeline: [
      {
        id: 'ev-1',
        timestamp: '21:54:10',
        relativeTime: '20 mins ago',
        stage: 'cloudwatch_detection',
        title: 'CloudWatch Alert Detection: DatabaseConnections Breached',
        description: 'Alarm awsdms-rds-aurora-db-connections-high transitioned to ALARM (980 conns >= 920 threshold).',
        source: 'AWS CloudWatch Alarms',
        status: 'alert'
      },
      {
        id: 'ev-2',
        timestamp: '21:54:38',
        relativeTime: '19 mins ago',
        stage: 'correlation',
        title: 'Cross-Telemetry Correlation: 42 Alerts Synthesized',
        description: 'Correlated 1 CloudWatch alarm, 3 RDS Performance Insights wait events, 12 ALB 504s, and 18 APM spans into 1 unified incident.',
        source: 'Healix Graph Correlator',
        confidence: 96.8,
        status: 'info'
      },
      {
        id: 'ev-3',
        timestamp: '21:55:05',
        relativeTime: '18 mins ago',
        stage: 'root_cause',
        title: 'Root Cause Isolated: RDS Aurora Connection Pool Exhaustion',
        description: 'Isolated root bottleneck to pid 41908 running unindexed select query locking transaction tables and starving 142 backends.',
        source: 'RDS Performance Insights',
        confidence: 98.4,
        status: 'alert'
      },
      {
        id: 'ev-4',
        timestamp: '21:55:20',
        relativeTime: '17 mins ago',
        stage: 'sop_selection',
        title: 'SOP Selected: SOP-AWS-RDS-042 Dynamic Pool Scaling',
        description: 'Matched SOP-AWS-RDS-042 with 97.4% historical success rate; all 4 pre-flight safety guardrails passed.',
        source: 'SOP Recommender',
        confidence: 97.4,
        status: 'info'
      },
      {
        id: 'ev-5',
        timestamp: '21:55:40',
        relativeTime: '16 mins ago',
        stage: 'agent_remediation',
        title: 'Healix Autonomous SRE Agent Remediation Executed',
        description: 'Agent terminated blocking backend 41908 via RDS Data API, shifted reads to Aurora replica pool, and rolled PgBouncer pods in 84s.',
        source: 'Healix SRE Agent',
        status: 'success'
      },
      {
        id: 'ev-6',
        timestamp: '21:57:00',
        relativeTime: '14 mins ago',
        stage: 'verification',
        title: 'Automated Telemetry Verification & Alarm Restoration',
        description: 'CloudWatch alarm returned to OK state; active connections dropped from 980 to 342; p99 latency normalized to 14ms.',
        source: 'AWS CloudWatch & Verification Auditor',
        status: 'success'
      }
    ],
    suggestedRunbook: {
      id: 'rbk-rds-pool-scale',
      name: 'RDS Aurora Dynamic Pool Scaling & Locked Backend Termination',
      tier: 'autonomous_l1',
      description: 'Terminates blocked lock pid 41908, redirects read traffic to Aurora Reader Endpoint, and rolls PgBouncer connection fleet.',
      successRatePercent: 97.4,
      estimatedExecutionTime: '1m 45s',
      steps: [
        {
          stepNumber: 1,
          action: 'Issue SELECT pg_terminate_backend(41908) via AWS RDS Data API to release table locks',
          validation: 'Query pg_stat_activity where wait_event IS NOT NULL == 0',
          risk: 'low'
        },
        {
          stepNumber: 2,
          action: 'Route read queries to Aurora cluster reader endpoint (aurora-ro-pool)',
          validation: 'Aurora reader connection count increases by > 400 connections',
          risk: 'low'
        },
        {
          stepNumber: 3,
          action: 'Perform rolling restart of PgBouncer pool pods on Amazon EKS',
          validation: 'Kubernetes deployment ready replicas == 8/8 and 504 error rate drops to 0.00%',
          risk: 'low'
        }
      ],
      safetyGuards: [
        'Read replica lag must be under 200ms before shifting query traffic',
        'Database CPU load must not exceed 85% during lock release',
        'Automatic rollback triggered if connection errors persist past 60s'
      ]
    },
    rawAlertsSample: [
      {
        id: 'raw-1',
        source: 'AWS CloudWatch (RDS)',
        message: 'Alarm "awsdms-rds-aurora-db-connections-high" triggered: DatabaseConnections exceeded 92% (980/1000)',
        timestamp: '21:54:10',
        severity: 'critical',
        service: 'aurora-pg-cluster-writer-01'
      },
      {
        id: 'raw-2',
        source: 'AWS CloudWatch (ALB)',
        message: 'TargetGroup/payment-gw HTTP 504 Gateway Timeout rate > 8.4%',
        timestamp: '21:54:18',
        severity: 'critical',
        service: 'api-gateway-us-east'
      },
      {
        id: 'raw-3',
        source: 'Datadog APM',
        message: 'Service "settlement-engine-v2" p99 transaction duration > 4,820ms',
        timestamp: '21:54:25',
        severity: 'warning',
        service: 'settlement-engine-v2'
      },
      {
        id: 'raw-4',
        source: 'Kubernetes Event Stream',
        message: 'Pod pg-bouncer-pool-01-7x failed liveness probe /healthz (connection backlog)',
        timestamp: '21:54:32',
        severity: 'warning',
        service: 'pg-bouncer-pool-01'
      }
    ],
    awsLifecycle: {
      currentStage: 'root_cause',
      cloudwatchDetection: {
        alarmName: 'awsdms-rds-aurora-db-connections-high',
        alarmArn: 'arn:aws:cloudwatch:us-east-1:481920418832:alarm:awsdms-rds-aurora-db-connections-high',
        metricName: 'DatabaseConnections',
        namespace: 'AWS/RDS',
        statistic: 'Average',
        periodSeconds: 60,
        threshold: 920,
        comparisonOperator: 'GreaterThanOrEqualToThreshold',
        evaluationPeriods: 3,
        datapointsToAlarm: 3,
        stateValue: 'ALARM',
        stateReason: 'Threshold Breached: 3 datapoints [924.0, 968.0, 980.0] were greater than the threshold (920.0). Current connection count: 980 (98% capacity).',
        stateUpdatedTimestamp: '2026-08-25T21:54:10Z',
        region: 'us-east-1',
        dimensions: [
          { name: 'DBInstanceIdentifier', value: 'aurora-pg-cluster-writer-01' },
          { name: 'EngineName', value: 'aurora-postgresql' },
          { name: 'ClusterEndpoint', value: 'aurora-pg-cluster.us-east-1.rds.amazonaws.com' }
        ],
        snsTopicArn: 'arn:aws:sns:us-east-1:481920418832:healix-ops-critical-alerts',
        metricHistory: [
          { time: '21:51', value: 740, threshold: 920 },
          { time: '21:52', value: 830, threshold: 920 },
          { time: '21:53', value: 924, threshold: 920 },
          { time: '21:54', value: 968, threshold: 920 },
          { time: '21:55', value: 980, threshold: 920 }
        ]
      },
      correlation: {
        deduplicatedCount: 42,
        noiseReductionPercent: 89.2,
        timeWindowSeconds: 45,
        sourcesBreakdown: [
          { source: 'AWS CloudWatch Alarms', count: 1, category: 'Metrics' },
          { source: 'AWS RDS Performance Insights', count: 3, category: 'Database Tracing' },
          { source: 'AWS ALB TargetGroup (HTTP 504)', count: 12, category: 'Load Balancing' },
          { source: 'Datadog APM Latency Spans', count: 18, category: 'APM Tracing' },
          { source: 'Amazon EKS Liveness Probes', count: 8, category: 'Kubernetes' }
        ],
        topologyNodes: [
          { id: 'node-r53', label: 'AWS Route 53', type: 'DNS', status: 'healthy' },
          { id: 'node-alb', label: 'AWS ALB (payment-gw)', type: 'Load Balancer', status: 'degraded' },
          { id: 'node-eks', label: 'EKS Service Pods (api-gw)', type: 'Container', status: 'degraded' },
          { id: 'node-pgb', label: 'PgBouncer Pool (client-conn)', type: 'Connection Pool', status: 'critical' },
          { id: 'node-rds', label: 'AWS RDS Aurora Writer (db.r6g.2xlarge)', type: 'Database Primary', status: 'critical' }
        ],
        confidenceScore: 96.8,
        clusteringMethod: 'Temporal Graph Neural Network & Dependency Topological Correlator'
      },
      rootCause: {
        primaryCause: 'AWS RDS Aurora PostgreSQL Connection Pool Exhaustion (980/1000 max connections saturated)',
        resourceType: 'AWS RDS Aurora PostgreSQL Instance',
        resourceId: 'aurora-pg-cluster-writer-01 (db.r6g.2xlarge)',
        culpritQueryOrProcess: "SELECT * FROM payment_transactions WHERE settlement_status = 'PENDING' FOR UPDATE;",
        waitEvents: ['wait/syncread (42%)', 'wait/clientwrite (36%)', 'Lock:transactionid (22%)'],
        metricsSnapshot: [
          { label: 'Active DB Connections', current: '980 / 1000', normal: '< 350', unit: 'conns', status: 'critical' },
          { label: 'Lock Waiting Backends', current: '142 PIDs', normal: '0 PIDs', unit: 'pids', status: 'critical' },
          { label: 'Aurora Buffer Cache Hit', current: '94.2%', normal: '> 99.0%', unit: '%', status: 'warning' },
          { label: 'RDS CPU Utilization', current: '88.4%', normal: '< 45.0%', unit: '%', status: 'warning' }
        ],
        blastRadiusSummary: '3,420 checkout transactions delayed; p99 latency spiked to 4,820ms; 0 data persistence corruption.',
        evidenceLogs: [
          { timestamp: '21:54:08', level: 'FATAL', message: 'FATAL: remaining connection slots are reserved for non-replication superuser connections', component: 'postgres-kernel' },
          { timestamp: '21:54:12', level: 'ERROR', message: 'Process 41908 acquires exclusive RowShareLock on payment_transactions and blocks 141 waiting transactions', component: 'pg-locks' },
          { timestamp: '21:54:19', level: 'WARN', message: 'HTTP 504 Gateway Timeout returned to upstream payment clients (threshold 8.4% breached)', component: 'aws-alb-payment' }
        ]
      },
      sopSelection: {
        sopId: 'SOP-AWS-RDS-042',
        sopTitle: 'RDS Aurora Dynamic Pool Scaling & Locked Backend Termination',
        sopCategory: 'AWS Database Concurrency & Lock Recovery',
        matchingConfidence: 97.4,
        historicalSuccessRate: 97.4,
        estimatedMTTR: '1m 45s',
        executionMode: 'autonomous_l1',
        requiredPermissions: ['rds:ModifyDBClusterEndpoint', 'rds-data:ExecuteStatement', 'cloudwatch:GetMetricData'],
        preFlightChecks: [
          { check: 'Aurora Read Replica Lag Check', status: 'passed', detail: 'Replica lag is 18ms (threshold < 200ms)' },
          { check: 'RDS CPU Utilization Safety Cap', status: 'passed', detail: 'CPU load is 74% (threshold < 85%)' },
          { check: 'IAM STS Execution Role Verification', status: 'passed', detail: 'Role arn:aws:iam::481920418832:role/HealixCloudOpsRole verified' },
          { check: 'Zero Data Loss Post-Action Rollback Guarantee', status: 'passed', detail: 'Rollback trigger registered if 504s persist > 60s' }
        ],
        rollbackTrigger: 'Automated rollback initiates if ALB 504 error rate does not decline by 50% within 60 seconds.'
      },
      agentRemediation: {
        agentName: 'Healix Autonomous SRE Agent',
        agentModel: 'Claude 3.5 Sonnet (AWS Bedrock OIDC Assumed)',
        executionStatus: 'completed',
        startedAt: '21:55:10',
        completedAt: '21:56:34',
        durationMs: 84000,
        steps: [
          {
            stepNumber: 1,
            title: 'Terminate Lock-Holding Backend Query',
            commandOrAction: 'aws rds-data execute-statement --resource-arn arn:aws:rds:us-east-1:481920418832:cluster:aurora-pg-cluster --sql "SELECT pg_terminate_backend(41908);"',
            targetResource: 'aurora-pg-cluster-writer-01',
            status: 'completed',
            outputSnippet: '{"records": [[{"stringValue": "t"}]], "rowsAffected": 1, "backend_pid_terminated": 41908}',
            latencyMs: 32
          },
          {
            stepNumber: 2,
            title: 'Reroute Read-Only Traffic to Aurora Reader Endpoint',
            commandOrAction: 'aws rds modify-db-cluster-endpoint --db-cluster-endpoint-identifier aurora-ro-pool --endpoint-type reader',
            targetResource: 'aurora-pg-cluster-ro.us-east-1.rds.amazonaws.com',
            status: 'completed',
            outputSnippet: 'Cluster endpoint status: available. 520 idle connections shifted to read replicas.',
            latencyMs: 1140
          },
          {
            stepNumber: 3,
            title: 'Graceful Rolling Restart of PgBouncer Fleet on EKS',
            commandOrAction: 'kubectl rollout restart deployment/pg-bouncer-pool-01 -n production',
            targetResource: 'k8s-prod-us-east-1',
            status: 'completed',
            outputSnippet: 'deployment.apps/pg-bouncer-pool-01 restarted. 8/8 new pods healthy and warmed.',
            latencyMs: 12400
          }
        ],
        executionLogs: [
          { time: '21:55:10', level: 'INFO', text: 'Acquired AWS STS temporary credentials for role HealixCloudOpsRole in us-east-1.' },
          { time: '21:55:11', level: 'EXEC', text: 'Dispatched pg_terminate_backend(41908) via RDS Data API to release RowShareLock.' },
          { time: '21:55:12', level: 'SUCCESS', text: 'Lock released. 142 blocked worker backends resumed query execution.' },
          { time: '21:55:14', level: 'EXEC', text: 'Invoked AWS RDS API to reroute read-heavy queries to Aurora reader pool.' },
          { time: '21:55:28', level: 'EXEC', text: 'Triggered Kubernetes rolling restart of PgBouncer pods to purge stale connection buffers.' },
          { time: '21:56:34', level: 'SUCCESS', text: 'All 3 remediation steps completed successfully in 84s. Initiating verification telemetry phase.' }
        ]
      },
      verification: {
        verificationStatus: 'passed',
        verifiedAt: '21:57:00',
        alarmRestored: true,
        restoredAlarmState: 'OK',
        metricsComparison: [
          { metric: 'Active DB Connections', preRemediation: '980 / 1000 (98%)', postRemediation: '342 / 1000 (34.2%)', expectedThreshold: '< 450 conns', status: 'healthy' },
          { metric: 'API Gateway p99 Latency', preRemediation: '4,820 ms', postRemediation: '14.2 ms', expectedThreshold: '< 50.0 ms', status: 'healthy' },
          { metric: 'ALB HTTP 504 Error Rate', preRemediation: '8.42 %', postRemediation: '0.00 %', expectedThreshold: '0.00 %', status: 'healthy' },
          { metric: 'Active Lock Queue Depth', preRemediation: '142 waiting PIDs', postRemediation: '0 PIDs', expectedThreshold: '0 PIDs', status: 'healthy' }
        ],
        p99LatencyBeforeMs: 4820,
        p99LatencyAfterMs: 14,
        errorRateBeforePercent: 8.42,
        errorRateAfterPercent: 0.0,
        mttrSeconds: 84,
        auditSignOff: 'Cryptographically signed by Healix SRE Engine. SHA256: d8f39a04b82e91cf8e'
      }
    }
  },
  {
    id: 'inc-corr-9102',
    tenantId: 'tenant-global-fintech',
    title: 'NVMe Volume Disk Saturation on Audit Logging Nodes',
    layer: 'Operating System',
    severity: 'warning',
    status: 'new',
    correlatedAlertsCount: 14,
    cluster: 'k8s-prod-us-east-1-cluster-alpha',
    blastRadius: 'Node host syslog, auditd daemons, local telemetry collector',
    affectedServices: ['auditd-daemonset', 'journald-collector', 'node-exporter-04'],
    detectedAt: '2026-08-25T22:04:00Z',
    detectedTimestamp: Date.now() - 12 * 60 * 1000,
    rootCauseSummary: 'Uncompressed Wazuh security audit logs exceeded partition boundary (/var/log/audit at 94.8% capacity).',
    impactSummary: 'No end-user latency impact; logging node will become unschedulable in ~40 minutes if untrimmed.',
    patternMatch: {
      patternId: 'pat-disk-full',
      patternName: 'Disk full on log volume (/var/log/audit)',
      confidencePercent: 98.4,
      matchedFingerprint: 'fp_a7f920bc881d3e41',
      historicalOccurrences: 14
    },
    rootCauseTimeline: [
      {
        id: 'ev-10',
        timestamp: '22:02:15',
        relativeTime: '14 mins ago',
        stage: 'signal_surge',
        title: 'Disk Usage Telemetry Spike',
        description: '14 node disk pressure alerts aggregated across node-04, node-05, and node-07.',
        source: 'Node Exporter',
        status: 'warning'
      },
      {
        id: 'ev-11',
        timestamp: '22:03:00',
        relativeTime: '13 mins ago',
        stage: 'graph_synthesis',
        title: 'Log Directory Partition Isolation',
        description: 'Identified /var/log/audit directory consuming 420GB out of 450GB mounted NVMe volume.',
        source: 'Healix Systemd Inspector',
        confidence: 98.4,
        status: 'info'
      },
      {
        id: 'ev-12',
        timestamp: '22:04:00',
        relativeTime: '12 mins ago',
        stage: 'remediation_proposed',
        title: 'Runbook Candidate Identified: Log Volume Trim & S3 Archival',
        description: 'Automated runbook ready for one-click execution to compress old logs and ship to secure S3 bucket.',
        source: 'Runbook Recommender',
        confidence: 98.4,
        status: 'success'
      }
    ],
    suggestedRunbook: {
      id: 'rbk-logrotate-flush',
      name: 'Log Volume Trim & S3 Archival',
      tier: 'autonomous_l1',
      description: 'Executes zstd compression on /var/log/audit/*.log.*, streams archives to S3 cold storage, and purges local inodes.',
      successRatePercent: 99.2,
      estimatedExecutionTime: '45s',
      steps: [
        {
          stepNumber: 1,
          action: 'Trigger logrotate -f /etc/logrotate.d/auditd with zstd compression',
          validation: 'Confirm .zst compressed archives created in /var/log/audit/',
          risk: 'low'
        },
        {
          stepNumber: 2,
          action: 'Sync files older than 3 days to s3://apex-compliance-logs-archive/',
          validation: 'AWS S3 multipart upload verified with MD5 checksums',
          risk: 'low'
        },
        {
          stepNumber: 3,
          action: 'Purge local uncompressed audit logs older than 48 hours',
          validation: 'Disk usage on /var/log/audit drops below 35%',
          risk: 'low'
        }
      ],
      safetyGuards: [
        'Never delete active open file descriptors held by auditd',
        'Verify S3 upload checksum before local unlinking'
      ]
    },
    rawAlertsSample: [
      {
        id: 'raw-10',
        source: 'Prometheus Node Exporter',
        message: 'DiskSpaceFillingUp: partition /var/log/audit will fill in < 45m',
        timestamp: '22:02:10',
        severity: 'warning',
        service: 'node-exporter-04'
      },
      {
        id: 'raw-11',
        source: 'Wazuh Agent Daemon',
        message: 'Local buffer queue flushed to disk due to high audit ingestion',
        timestamp: '22:02:45',
        severity: 'info',
        service: 'auditd-daemonset'
      }
    ]
  },
  {
    id: 'inc-corr-7719',
    tenantId: 'tenant-global-fintech',
    title: 'Gemini AI Token Quota Rate-Limit Spikes in Risk Scoring Service',
    layer: 'AI/LLM Workloads',
    severity: 'warning',
    status: 'auto-resolved',
    correlatedAlertsCount: 28,
    cluster: 'k8s-prod-us-east-1-cluster-alpha',
    blastRadius: 'AI Risk Engine, Fraud Detection Agent, Token Ingestion Proxy',
    affectedServices: ['ai-risk-scorer', 'gemini-inference-proxy', 'fraud-evaluator'],
    detectedAt: '2026-08-25T21:20:00Z',
    detectedTimestamp: Date.now() - 45 * 60 * 1000,
    rootCauseSummary: 'Batch fraud evaluation job spawned 120 concurrent LLM streams, briefly exceeding 2,000,000 TPM quota.',
    impactSummary: 'Zero customer disruption; AI Gateway automatically engaged exponential backoff and cached embeddings.',
    patternMatch: {
      patternId: 'pat-gemini-rate-limit',
      patternName: 'LLM Token Rate Limit (HTTP 429) on Gemini Endpoint',
      confidencePercent: 99.1,
      matchedFingerprint: 'fp_f74218cd63aa1109',
      historicalOccurrences: 16
    },
    rootCauseTimeline: [
      {
        id: 'ev-20',
        timestamp: '21:18:40',
        relativeTime: '48 mins ago',
        stage: 'signal_surge',
        title: 'HTTP 429 Surge on Gemini Proxy',
        description: '28 HTTP 429 rate limit responses returned from model endpoint within 12 seconds.',
        source: 'AI Gateway Metrics',
        status: 'warning'
      },
      {
        id: 'ev-21',
        timestamp: '21:19:10',
        relativeTime: '47 mins ago',
        stage: 'graph_synthesis',
        title: 'Adaptive Token Rate Limiter Activated',
        description: 'Healix AIOps throttled batch workers from 120 concurrency to 40 concurrency.',
        source: 'Healix Remediation Engine',
        confidence: 99.1,
        status: 'info'
      },
      {
        id: 'ev-22',
        timestamp: '21:22:00',
        relativeTime: '44 mins ago',
        stage: 'status_updated',
        title: 'Auto-Resolved: Token Velocity Restored to Normal',
        description: 'All 1,420 queued risk scoring tasks completed with zero dropped inferences.',
        source: 'Healix Auto-Healer',
        status: 'success'
      }
    ],
    rawAlertsSample: [
      {
        id: 'raw-20',
        source: 'AI Gateway Telemetry',
        message: 'HTTP 429 RateLimitExceeded: model gemini-helium TPM ceiling reached',
        timestamp: '21:18:42',
        severity: 'warning',
        service: 'gemini-inference-proxy'
      }
    ]
  },
  {
    id: 'inc-corr-6104',
    tenantId: 'tenant-global-fintech',
    title: 'Cross-AZ VPC Egress Packet Drops on Cilium eBPF Socket Mesh',
    layer: 'Network',
    severity: 'disaster',
    status: 'escalated',
    correlatedAlertsCount: 64,
    cluster: 'k8s-prod-us-east-1-cluster-alpha',
    blastRadius: 'All Inter-AZ services, Kafka Data Pipeline, Cross-Cluster Redis',
    affectedServices: ['cilium-cni-daemon', 'aws-vpc-cni', 'kafka-broker-01', 'redis-cluster-mesh'],
    detectedAt: '2026-08-25T20:45:00Z',
    detectedTimestamp: Date.now() - 95 * 60 * 1000,
    assignedEngineer: {
      id: 'usr-alex-vance',
      name: 'Alex Vance',
      email: 'a.vance@apexfintech.com',
      avatarColor: 'bg-sky-500',
      role: 'Principal Network Architect',
      initials: 'AV'
    },
    rootCauseSummary: 'Underlying AWS DirectConnect link flap triggered routing loop in Cilium BGP mesh across AZ-1a and AZ-1b.',
    impactSummary: 'Inter-AZ latency rose to 120ms with 4.2% packet drops. Escalated to Incident Commander for emergency BGP failover.',
    patternMatch: {
      patternId: 'pat-ebpf-syn-flood',
      patternName: 'eBPF socket buffer overflow under syn-flood spike',
      confidencePercent: 88.5,
      matchedFingerprint: 'fp_d88190fe32aa410b',
      historicalOccurrences: 5
    },
    rootCauseTimeline: [
      {
        id: 'ev-30',
        timestamp: '20:42:10',
        relativeTime: '98 mins ago',
        stage: 'signal_surge',
        title: '64 Correlated BGP & Interface Drops',
        description: 'Correlated alerts across AWS Transit Gateway, eBPF socket dropped counters, and Redis cluster failover.',
        source: 'eBPF Kernel Probes',
        status: 'alert'
      },
      {
        id: 'ev-31',
        timestamp: '20:45:00',
        relativeTime: '95 mins ago',
        stage: 'status_updated',
        title: 'Disaster Escalated to Network SRE Bridge',
        description: 'Automated safety check halted autonomous L1 reroute due to potential split-brain hazard; escalated to human approver.',
        source: 'Safety Gate Enforcer',
        status: 'alert'
      }
    ],
    rawAlertsSample: [
      {
        id: 'raw-30',
        source: 'Cilium eBPF Probe',
        message: 'TCP socket drops > 4000 pkts/sec on eth0 interface',
        timestamp: '20:42:05',
        severity: 'disaster',
        service: 'cilium-cni-daemon'
      }
    ]
  }
].map((item) => ({ ...item, isSeeded: true })) as CorrelatedIncident[];

// Initialize Firestore collections (once per tenant)
export async function initializeCorrelationData(tenantId: string): Promise<void> {
  if (!auth?.currentUser || !db || !tenantId) return;
  await ensureTenantDomainSeeded(tenantId, 'correlation', async () => {
    await seedTenantCollectionIfEmpty(
      'correlated_incidents',
      tenantId,
      INITIAL_CORRELATED_INCIDENTS.map((inc) => ({ ...inc, tenantId })),
      (inc) => inc.id
    );
    await seedTenantCollectionIfEmpty(
      'known_patterns',
      tenantId,
      INITIAL_KNOWN_PATTERNS.map((pat) => ({ ...pat, tenantId })),
      (pat) => pat.id
    );
    await seedTenantCollectionIfEmpty(
      'sla_matrix',
      tenantId,
      INITIAL_SLA_POLICIES.map((sla) => ({ ...sla, tenantId })),
      (sla) => sla.id
    );
  });
}

// Update incident status and timeline in Firestore
export async function updateCorrelatedIncidentStatus(
  incidentId: string, 
  status: CorrelatedIncidentStatus,
  newTimelineEvent?: TimelineEvent,
  tenantId: string = 'tenant-global-fintech',
  updatedTimeline?: TimelineEvent[]
): Promise<void> {
  if (!auth?.currentUser || !db) return;
  const docId = scopedDocId(tenantId, incidentId);
  try {
    const incRef = doc(db, 'correlated_incidents', docId);
    const isResolved = status === 'auto-resolved';
    const updates: Record<string, any> = {
      status,
      tenantId,
      lastUpdated: new Date().toISOString(),
    };
    if (isResolved) {
      updates.resolvedAt = new Date().toISOString();
      updates.resolvedTimestamp = Date.now();
    }
    if (updatedTimeline) {
      updates.rootCauseTimeline = updatedTimeline;
    } else if (newTimelineEvent) {
      updates.lastTimelineEvent = newTimelineEvent;
    }
    const cleaned = cleanFirestoreData(updates);
    await setDoc(incRef, cleaned, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `correlated_incidents/${docId}`);
  }
}

// Update SLA Policy (Tenant Admin Only)
export async function updateSlaPolicy(
  policyId: string,
  updates: Partial<SlaPolicyEntry>,
  tenantId: string = 'tenant-global-fintech'
): Promise<void> {
  if (!auth?.currentUser || !db) return;
  const docId = scopedDocId(tenantId, policyId);
  try {
    const slaRef = doc(db, 'sla_matrix', docId);
    const cleaned = cleanFirestoreData({ ...updates, tenantId });
    if (Object.keys(cleaned).length > 0) {
      await setDoc(slaRef, cleaned, { merge: true });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sla_matrix/${docId}`);
  }
}

// Add Known Pattern
export async function addKnownPattern(pattern: KnownPattern): Promise<void> {
  if (!auth?.currentUser || !db) return;
  const docId = scopedDocId(pattern.tenantId || 'tenant-global-fintech', pattern.id);
  try {
    const patRef = doc(db, 'known_patterns', docId);
    await setDoc(patRef, cleanFirestoreData(pattern));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `known_patterns/${docId}`);
  }
}
