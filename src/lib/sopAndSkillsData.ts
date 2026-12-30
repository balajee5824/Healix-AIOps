import {
  StructuredSOP,
  ClaudeSkillPackage,
  UploadedSOPDocument,
  SOPTemplate,
  IncidentToSOPRelationship
} from '../types/sopAndSkills';
import {
  auth,
  db,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
  cleanFirestoreData,
  handleFirestoreError,
  OperationType
} from './firebase';
import {
  ensureTenantDomainSeeded,
  scopedDocId,
  seedTenantCollectionIfEmpty
} from './firestoreSeed';
import { setPersistedSOPsCache } from './sopVersioning';
import { createAuditLogEntry } from './auditData';

export const INITIAL_STRUCTURED_SOPS: StructuredSOP[] = [
  {
    id: 'sop-aws-rds-001',
    title: 'AWS RDS Connection Recovery SOP',
    purpose: 'Rapid mitigation and safe drain of exhausted database client connection pools in Amazon Aurora / PostgreSQL clusters.',
    version: 'v1.2.0',
    status: 'approved',
    source: 'uploaded_document',
    sourceDocumentName: 'AWS_RDS_Incident_Recovery.pdf',
    sourceDocumentId: 'doc-rds-001',
    applicableMonitoringLayer: 'Storage/Database',
    cloudPlatform: 'AWS',
    servicesInvolved: ['AWS RDS Aurora PostgreSQL', 'AWS ECS Fargate', 'Amazon CloudWatch', 'AWS Secrets Manager'],
    triggerConditions: [
      'Database connection usage > 88% for 3 consecutive 1-minute intervals',
      'Client connection wait queue latency spikes above 450ms',
      'Backend HTTP 500 error rate surges above 3.5%'
    ],
    preconditions: [
      'Active read-replica cluster healthy and replication lag < 120ms',
      'Dual-AZ database failover target nominal in us-east-1b'
    ],
    requiredPermissions: [
      'rds:DescribeDBClusters',
      'rds:DescribeDBInstances',
      'rds:ModifyDBCluster',
      'ecs:UpdateService',
      'cloudwatch:GetMetricData'
    ],
    procedures: [
      {
        stepNumber: 1,
        title: 'Query and Inspect RDS Connection Pool Metrics',
        action: 'Query active database client connections and identify saturated transaction threads',
        commandSnippet: 'aws rds describe-db-clusters --db-cluster-identifier prod-aurora-cluster-01',
        expectedOutput: 'JSON payload with current connections: 482 / 500 max limit',
        skillRequired: 'Check RDS Connections',
        decisionPoint: 'If connections > 450, proceed with immediate worker pool shed; else diagnose idle client leaks',
        risk: 'low'
      },
      {
        stepNumber: 2,
        title: 'Isolate Connection Saturation Hotspots',
        action: 'Pinpoint application services generating excessive orphaned connection handles',
        commandSnippet: 'SELECT client_addr, count(*) FROM pg_stat_activity GROUP BY client_addr ORDER BY count DESC LIMIT 5;',
        expectedOutput: 'Top client ip: payment-api-worker pods holding 340 idle connections',
        skillRequired: 'Identify Connection Saturation',
        decisionPoint: 'Confirm tenant payment-worker can survive connection recycling without dropping state',
        risk: 'medium'
      },
      {
        stepNumber: 3,
        title: 'Recover Application Connection Pool',
        action: 'Trigger controlled HikariCP / pgBouncer pool reset with grace period',
        commandSnippet: 'aws ecs update-service --cluster prod-core --service payment-api --force-new-deployment',
        expectedOutput: 'Graceful rolling recycle started; new pods establish clean connection pool',
        skillRequired: 'Recover Application Connection Pool',
        risk: 'medium'
      },
      {
        stepNumber: 4,
        title: 'Validate RDS & Application Health',
        action: 'Verify connection drop to nominal thresholds (< 150) and HTTP latency recovery (< 85ms)',
        commandSnippet: 'curl -I https://api.apexfinancial.internal/health/rds-pool',
        expectedOutput: 'HTTP 200 OK, latency: 42ms, active connections: 118',
        skillRequired: 'Validate RDS Health',
        risk: 'low'
      }
    ],
    decisionPoints: [
      'If RDS replica lag exceeds 500ms during pool recycling, abort rolling restart and alert human SRE',
      'If pool recycling fails to reduce connections within 180s, escalate to database instance vertical scaling'
    ],
    skillsRequired: [
      'Check RDS Connections',
      'Identify Connection Saturation',
      'Recover Application Connection Pool',
      'Validate RDS Health'
    ],
    validationSteps: [
      'RDS CPU utilization drops below 40%',
      'Active connection count remains stable between 100-160 for 5 minutes',
      'Payment API synthetic transaction test suite completes with 0 errors'
    ],
    rollbackProcedure: 'Revert ECS deployment to previous task definition revision and notify Database Administrator via PagerDuty priority channel.',
    riskLevel: 'medium',
    approvalRequirements: 'Dual-Operator Approval for Production Clusters (Approver or Super Admin)',
    author: 'Enterprise Database SRE Group',
    uploadedBy: 'Elena Vance (Lead SRE)',
    createdAt: '2026-08-14T09:12:00Z',
    updatedAt: '2026-09-08T14:30:00Z',
    lastTestedAt: '2026-09-08T16:00:00Z',
    testStatus: 'passed',
    versionHistory: [
      { version: 'v1.2.0', date: '2026-09-08', author: 'Elena Vance', changes: 'Added HikariCP connection recycle grace period' },
      { version: 'v1.1.0', date: '2026-08-20', author: 'Marcus Brody', changes: 'Updated CloudWatch metric threshold to 88%' },
      { version: 'v1.0.0', date: '2026-08-14', author: 'Elena Vance', changes: 'Initial extraction from AWS_RDS_Incident_Recovery.pdf' }
    ],
    auditHistory: [
      { timestamp: '2026-09-08T16:05:00Z', action: 'Validation Test Passed', actor: 'Healix Agent Test Harness', details: 'Synthetic staging cluster verified with 0 dropped queries' },
      { timestamp: '2026-09-08T14:30:00Z', action: 'Approved by Approver', actor: 'Sarah Chen (Approver)', details: 'Signoff granted for tenant Apex Global Financial' }
    ]
  },
  {
    id: 'sop-k8s-oom-002',
    title: 'Kubernetes Pod OOMKilled Recovery SOP',
    purpose: 'Automated remediation for memory leak saturation and crash looping worker pods across Kubernetes clusters.',
    version: 'v1.0.4',
    status: 'active',
    source: 'uploaded_document',
    sourceDocumentName: 'Kubernetes_Pod_OOM_Recovery.docx',
    sourceDocumentId: 'doc-k8s-002',
    applicableMonitoringLayer: 'Application/Middleware',
    cloudPlatform: 'Kubernetes',
    servicesInvolved: ['EKS Cluster', 'Kubernetes HPA', 'Istio Envoy Proxy', 'Prometheus'],
    triggerConditions: [
      'Pod ExitCode 137 (OOMKilled) detected in namespace prod-banking',
      'Container memory usage hits 99.2% of cgroup limit',
      'Pod restart count >= 3 within 10 minutes'
    ],
    preconditions: [
      'Cluster autoscaler has available node capacity in worker node pool',
      'HPA minReplicas is at least 3'
    ],
    requiredPermissions: [
      'apps/v1:deployments/scale',
      'apps/v1:deployments/patch',
      'core/v1:pods/get'
    ],
    procedures: [
      {
        stepNumber: 1,
        title: 'Detect Pod CrashLoopBackOff & Exit Code',
        action: 'Inspect cgroup termination logs and container status',
        commandSnippet: 'kubectl get pod -l app=order-processor -o jsonpath="{.items[*].status.containerStatuses[*].lastState.terminated.reason}"',
        expectedOutput: 'OOMKilled',
        skillRequired: 'Analyze Pod Termination Reason',
        risk: 'low'
      },
      {
        stepNumber: 2,
        title: 'Dynamic Vertical Memory Limit Bump',
        action: 'Apply safety memory limit increase (+25%) within max quota boundary',
        commandSnippet: 'kubectl set resources deployment order-processor --limits=memory=3.5Gi',
        expectedOutput: 'deployment.apps/order-processor resource limits updated',
        skillRequired: 'Scale Workload Memory Limits',
        decisionPoint: 'Verify node pool total capacity allows +25% headroom without starving sibling pods',
        risk: 'medium'
      },
      {
        stepNumber: 3,
        title: 'Perform Canary Rolling Pod Restart',
        action: 'Rolling restart pods one at a time with 30s readiness probe checks',
        commandSnippet: 'kubectl rollout restart deployment order-processor',
        expectedOutput: 'rollout successfully executed',
        skillRequired: 'Execute Canary Workload Rollout',
        risk: 'low'
      }
    ],
    decisionPoints: [
      'If node allocation reaches 90% cluster-wide, trigger node group expansion before pod restart'
    ],
    skillsRequired: [
      'Analyze Pod Termination Reason',
      'Scale Workload Memory Limits',
      'Execute Canary Workload Rollout'
    ],
    validationSteps: [
      'All pods enter Running (1/1) state with 0 recent restarts',
      'Heap memory stabilizes at < 65% of new quota'
    ],
    rollbackProcedure: 'Revert deployment resource specifications to previous git revision in ArgoCD.',
    riskLevel: 'medium',
    approvalRequirements: 'Ops Engineer can trigger; Auto-approve enabled for low-blast pods',
    author: 'Platform Infrastructure Guild',
    uploadedBy: 'David Kim',
    createdAt: '2026-08-01T11:00:00Z',
    updatedAt: '2026-09-05T10:15:00Z',
    lastTestedAt: '2026-09-05T11:00:00Z',
    testStatus: 'passed',
    versionHistory: [
      { version: 'v1.0.4', date: '2026-09-05', author: 'David Kim', changes: 'Added Istio sidecar memory limit bump' }
    ],
    auditHistory: [
      { timestamp: '2026-09-05T11:30:00Z', action: 'Activated', actor: 'Marcus Brody', details: 'Promoted to active cluster fleet policy' }
    ]
  },
  {
    id: 'sop-kafka-rebalance-003',
    title: 'Kafka Consumer Group Rebalance Lag SOP',
    purpose: 'Remediation of stuck consumer group partitions causing payment transaction queuing.',
    version: 'v1.0.1',
    status: 'pending_approval',
    source: 'uploaded_document',
    sourceDocumentName: 'Kafka_Lag_Rebalance_Runbook.md',
    sourceDocumentId: 'doc-kafka-003',
    applicableMonitoringLayer: 'Application/Middleware',
    cloudPlatform: 'AWS',
    servicesInvolved: ['Amazon MSK', 'AWS ECS', 'CloudWatch'],
    triggerConditions: [
      'Consumer group lag > 25,000 messages for > 5 minutes',
      'Rebalance count > 8 in 15 minutes'
    ],
    preconditions: [
      'MSK cluster broker CPU < 75%'
    ],
    requiredPermissions: [
      'kafka-cluster:DescribeGroup',
      'kafka-cluster:AlterGroup',
      'ecs:UpdateService'
    ],
    procedures: [
      {
        stepNumber: 1,
        title: 'Identify Stuck Consumer Partition Offsets',
        action: 'Query consumer group lag across all topic partitions',
        commandSnippet: 'kafka-consumer-groups --bootstrap-server msk.internal:9092 --describe --group payment-consumers',
        expectedOutput: 'Partition 4, 7 showing lag > 12,000 with stagnant offset',
        skillRequired: 'Analyze Kafka Consumer Offsets',
        risk: 'low'
      },
      {
        stepNumber: 2,
        title: 'Drain & Reassign Stranded Partitions',
        action: 'Trigger coordinated consumer leave group and reset offsets to latest safe committed transaction',
        commandSnippet: 'kafka-consumer-groups --reset-offsets --to-current --group payment-consumers --topic payments-inbound --execute',
        expectedOutput: 'Offsets committed',
        skillRequired: 'Reassign Consumer Partitions',
        decisionPoint: 'Dual-approval required because offset modification may discard duplicate retry packets',
        risk: 'high'
      }
    ],
    decisionPoints: [
      'Offset reset requires dual signoff due to financial data idempotency guidelines'
    ],
    skillsRequired: [
      'Analyze Kafka Consumer Offsets',
      'Reassign Consumer Partitions'
    ],
    validationSteps: [
      'Consumer group state returns to Stable',
      'Lag steadily drains at rate > 1,500 msgs/sec'
    ],
    rollbackProcedure: 'Revert consumer group configuration and restart consumers with earliest offset replay.',
    riskLevel: 'high',
    approvalRequirements: 'Strict Dual-Operator Approval Required (Tenant Admin + Approver)',
    author: 'Streaming Architecture Team',
    uploadedBy: 'Rachel Vance',
    createdAt: '2026-09-02T15:00:00Z',
    updatedAt: '2026-09-09T06:00:00Z',
    testStatus: 'untested',
    versionHistory: [
      { version: 'v1.0.1', date: '2026-09-09', author: 'Rachel Vance', changes: 'Added high-risk dual signoff requirement' }
    ],
    auditHistory: [
      { timestamp: '2026-09-09T06:10:00Z', action: 'Pending Approval Submitted', actor: 'Rachel Vance', details: 'Awaiting Approver signoff' }
    ]
  }
].map((item) => ({ ...item, isSeeded: true })) as StructuredSOP[];

export const INITIAL_CLAUDE_SKILLS: ClaudeSkillPackage[] = [
  {
    id: 'skill-rds-check-conn',
    name: 'Check RDS Connections',
    description: 'Queries AWS RDS Aurora telemetry and database catalog to inspect active client connection saturation, idle threads, and pool exhaustion.',
    version: 'v2.1.0',
    author: 'AWS Database Reliability Team',
    monitoringLayer: 'Storage/Database',
    platform: 'AWS',
    awsServices: ['Amazon RDS', 'Aurora PostgreSQL', 'Amazon CloudWatch'],
    triggerConditions: ['Database connection metrics > 80%', 'HikariCP connection timeout alarms'],
    requiredConnectors: ['aws-rds-connector', 'cloudwatch-telemetry-connector'],
    requiredPermissions: ['rds:DescribeDBClusters', 'rds:DescribeDBInstances', 'cloudwatch:GetMetricData'],
    preconditions: ['RDS endpoint reachable from Healix agent subnet', 'Read replica status nominal'],
    procedure: [
      { step: 1, action: 'Invoke CloudWatch GetMetricData for DatabaseConnections', validation: 'Metric array returned', rollback: 'None required (read-only)' },
      { step: 2, action: 'Query pg_stat_activity for client breakdown', validation: 'Process table retrieved', rollback: 'None required (read-only)' }
    ],
    validation: 'Verifies connection pool metrics match CloudWatch alarm state within 2% margin.',
    rollback: 'Read-only diagnostic skill; no rollback required.',
    risk: 'low',
    examples: [
      { input: '{ "clusterId": "prod-aurora-01" }', output: '{ "currentConnections": 482, "maxConnections": 500, "status": "critical_saturation" }' }
    ],
    tags: ['aws', 'rds', 'aurora', 'connections', 'diagnostic'],
    approvalStatus: 'active',
    versionHistory: [
      { version: 'v2.1.0', date: '2026-09-01', notes: 'Added Aurora Serverless v2 capacity unit correlation' },
      { version: 'v2.0.0', date: '2026-07-15', notes: 'Initial Claude-style skill packaging' }
    ],
    sourcePackageName: 'aws-rds-recovery-skill.zip',
    uploadedAt: '2026-09-01T10:00:00Z'
  },
  {
    id: 'skill-rds-id-saturation',
    name: 'Identify Connection Saturation',
    description: 'Correlates application client IP addresses with Kubernetes pod namespaces and ECS task definitions to isolate leak origins.',
    version: 'v1.4.0',
    author: 'AIOps Topology Group',
    monitoringLayer: 'Application/Middleware',
    platform: 'AWS',
    awsServices: ['Amazon RDS', 'Amazon ECS', 'Amazon EKS'],
    triggerConditions: ['RDS connections saturated'],
    requiredConnectors: ['aws-ecs-connector', 'k8s-api-connector'],
    requiredPermissions: ['ecs:ListTasks', 'ecs:DescribeTasks', 'ec2:DescribeNetworkInterfaces'],
    preconditions: ['VPC flow logs enabled or ENI mapping active'],
    procedure: [
      { step: 1, action: 'Map saturated DB connection source IPs to VPC ENIs', validation: 'ENI mapping resolved', rollback: 'None' },
      { step: 2, action: 'Correlate ENI to ECS task or K8s pod name', validation: 'Target service identified', rollback: 'None' }
    ],
    validation: 'Pinpoints specific service (e.g. payment-api-worker) holding > 50% of active connections.',
    rollback: 'Read-only inspection.',
    risk: 'low',
    examples: [
      { input: '{ "clientIps": ["10.0.14.22", "10.0.14.23"] }', output: '{ "service": "payment-api-worker", "taskCount": 4, "leakedPools": true }' }
    ],
    tags: ['correlation', 'rds', 'ecs', 'networking'],
    approvalStatus: 'active',
    versionHistory: [{ version: 'v1.4.0', date: '2026-08-28', notes: 'Enhanced Fargate ENI lookup speed' }],
    sourcePackageName: 'aws-rds-recovery-skill.zip',
    uploadedAt: '2026-08-28T12:00:00Z'
  },
  {
    id: 'skill-rds-recover-pool',
    name: 'Recover Application Connection Pool',
    description: 'Executes graceful HikariCP client pool recycling and staggered rolling restart of backend application workers to release locked DB sockets.',
    version: 'v1.5.2',
    author: 'Platform SRE Engineering',
    monitoringLayer: 'Application/Middleware',
    platform: 'AWS',
    awsServices: ['Amazon ECS', 'AWS Application Load Balancer', 'Amazon RDS'],
    triggerConditions: ['SOP decision point: pool shed approved'],
    requiredConnectors: ['aws-ecs-connector'],
    requiredPermissions: ['ecs:UpdateService', 'ecs:DescribeServices'],
    preconditions: ['ALB target health check returns 200 on surviving tasks', 'Task count >= 2'],
    procedure: [
      { step: 1, action: 'Issue graceful drain signal to worker tasks', validation: 'Drain status acknowledged', rollback: 'Cancel deployment' },
      { step: 2, action: 'Trigger force-new-deployment with maxPercent: 200, minHealthyPercent: 100', validation: 'New tasks healthy', rollback: 'Rollback to prior task definition' }
    ],
    validation: 'Verifies active RDS connection pool drops by at least 65% within 120s of deployment.',
    rollback: 'Execute immediate ECS rollback to previous task definition revision.',
    risk: 'medium',
    examples: [
      { input: '{ "service": "payment-api", "cluster": "prod-core" }', output: '{ "status": "pool_recycled", "connectionsDrained": 324, "healthyTasks": 4 }' }
    ],
    tags: ['remediation', 'ecs', 'database', 'connection-pool'],
    approvalStatus: 'active',
    versionHistory: [{ version: 'v1.5.2', date: '2026-09-04', notes: 'Zero-downtime rolling restart tuning' }],
    sourcePackageName: 'aws-rds-recovery-skill.zip',
    uploadedAt: '2026-09-04T15:00:00Z'
  },
  {
    id: 'skill-rds-validate-health',
    name: 'Validate RDS Health',
    description: 'Performs independent telemetry verification of database CPU, connection latency, transaction throughput, and application HTTP SLOs.',
    version: 'v2.0.0',
    author: 'Quality & SLO Guild',
    monitoringLayer: 'Storage/Database',
    platform: 'AWS',
    awsServices: ['Amazon RDS', 'Amazon CloudWatch', 'AWS Synthetics'],
    triggerConditions: ['Post-remediation verification step'],
    requiredConnectors: ['cloudwatch-telemetry-connector', 'synthetics-probe-connector'],
    requiredPermissions: ['cloudwatch:GetMetricData', 'synthetics:GetCanaryRuns'],
    preconditions: ['Minimum 60 seconds elapsed since remediation completion'],
    procedure: [
      { step: 1, action: 'Query 5-minute rolling average of DB connections and CPU', validation: 'Metrics < warning threshold', rollback: 'Alert SRE on duty' },
      { step: 2, action: 'Run synthetic test canary against Payment API', validation: 'Synthetic passed with HTTP 200', rollback: 'Trigger alert' }
    ],
    validation: 'Telemetry confirmed nominal: connections < 160, latency p95 < 90ms, 0 5xx errors.',
    rollback: 'None (verification probe).',
    risk: 'low',
    examples: [
      { input: '{ "targetCluster": "prod-aurora-cluster-01" }', output: '{ "healthScore": 99.4, "connections": 128, "verification": "PASSED" }' }
    ],
    tags: ['verification', 'telemetry', 'slo', 'rds'],
    approvalStatus: 'active',
    versionHistory: [{ version: 'v2.0.0', date: '2026-08-30', notes: 'Added synthetic test canary assertion' }],
    sourcePackageName: 'aws-rds-recovery-skill.zip',
    uploadedAt: '2026-08-30T17:00:00Z'
  }
];

export const INITIAL_UPLOADED_DOCUMENTS: UploadedSOPDocument[] = [
  {
    id: 'doc-rds-001',
    fileName: 'AWS_RDS_Incident_Recovery.pdf',
    fileSizeFormatted: '2.4 MB',
    fileSizeBytes: 2480000,
    format: 'pdf',
    version: 'v1.2.0',
    uploadedBy: 'Elena Vance (Lead SRE)',
    uploadDate: '2026-08-14 09:12 UTC',
    lastModified: '2026-09-08 14:30 UTC',
    processingStage: 'approved',
    progressPercent: 100,
    extractedSopId: 'sop-aws-rds-001',
    extractedSopTitle: 'AWS RDS Connection Recovery SOP',
    associatedSkills: [
      'Check RDS Connections',
      'Identify Connection Saturation',
      'Recover Application Connection Pool',
      'Validate RDS Health'
    ],
    associatedMonitoringLayers: ['Storage/Database', 'Application/Middleware'],
    associatedCloud: 'AWS',
    riskLevel: 'medium',
    approvalStatus: 'approved',
    rawTextPreview: `STANDARD OPERATING PROCEDURE: AWS RDS AURORA CONNECTION EXHAUSTION RECOVERY
Document Classification: Confidential / Internal Enterprise Ops
Document ID: SOP-OPS-AWS-RDS-042 | Revision: 1.2

1. PURPOSE & SCOPE
This standard operating procedure outlines the mandatory operational response protocol for Tier-1 incident mitigation when Amazon Aurora PostgreSQL clusters experience severe database connection starvation...

2. TRIGGER CONDITIONS & ALARMS
- CloudWatch Alarm: RDS-Aurora-Connections-Critical (> 85% allocated capacity)
- Istio / Envoy mesh telemetry: Client wait queue connection acquisition latency > 400ms
- Application 5xx error rate surge > 3% on Payments and Ledger endpoints

3. APPLICABLE CLOUD & MONITORING LAYERS
- Cloud Provider: Amazon Web Services (AWS)
- Services Involved: Amazon RDS (Aurora PostgreSQL), Amazon ECS Fargate, Amazon CloudWatch
- Observability Layer: Storage / Database + Application Middleware

4. PRECONDITIONS & PERMISSIONS
- Operator or executing agent must possess IAM permissions: rds:DescribeDBClusters, ecs:UpdateService.
- High-risk rolling restarts on production database pools require Dual-Operator Approval.

5. PROCEDURES
Step 1: Check RDS Connections via CloudWatch & pg_stat_activity.
Step 2: Identify client IP and container cluster generating saturation.
Step 3: Recover application connection pool with zero-downtime rolling restart.
Step 4: Validate RDS health and latency drop below 85ms.

6. ROLLBACK & BLAST RADIUS
In the event of unexpected task failure, execute immediate rollback to previous ECS task definition revision...`,
    versionHistory: [
      { version: 'v1.2.0', date: '2026-09-08', author: 'Elena Vance', changes: 'Updated connection drain timeout to 120s' },
      { version: 'v1.0.0', date: '2026-08-14', author: 'Elena Vance', changes: 'Initial PDF upload & automated extraction' }
    ],
    auditHistory: [
      { timestamp: '2026-09-08T14:30:00Z', action: 'Approved by Approver', actor: 'Sarah Chen', details: 'Dual-approval signoff verified' },
      { timestamp: '2026-08-14T09:15:00Z', action: 'Extraction Completed', actor: 'Healix Ingestion Pipeline', details: 'Extracted 4 procedural steps and 4 associated skills' }
    ]
  },
  {
    id: 'doc-k8s-002',
    fileName: 'Kubernetes_Pod_OOM_Recovery.docx',
    fileSizeFormatted: '1.1 MB',
    fileSizeBytes: 1150000,
    format: 'docx',
    version: 'v1.0.4',
    uploadedBy: 'David Kim (DevOps)',
    uploadDate: '2026-08-01 11:00 UTC',
    lastModified: '2026-09-05 10:15 UTC',
    processingStage: 'approved',
    progressPercent: 100,
    extractedSopId: 'sop-k8s-oom-002',
    extractedSopTitle: 'Kubernetes Pod OOMKilled Recovery SOP',
    associatedSkills: [
      'Analyze Pod Termination Reason',
      'Scale Workload Memory Limits',
      'Execute Canary Workload Rollout'
    ],
    associatedMonitoringLayers: ['Application/Middleware', 'Infrastructure/Virtualization'],
    associatedCloud: 'Kubernetes',
    riskLevel: 'medium',
    approvalStatus: 'approved',
    rawTextPreview: `KUBERNETES RUNBOOK: MITIGATING CONTAINER OOMKILLED CRASH LOOPS
Author: Kubernetes Cluster Operations Team

1. SUMMARY
When a container exceeds its memory limit (cgroup limit), the Linux kernel out-of-memory (OOM) killer terminates the process with Exit Code 137. This runbook details automated detection and memory headroom expansion...

2. TRIGGERS
- KubePodCrashLooping alarm
- Exit code 137 in container lastState.terminated

3. RECOVERY ACTIONS
- Analyze pod termination reason
- Adjust cgroup memory limits within approved namespace quota (+25%)
- Trigger canary rolling pod restart with readiness probe verification`,
    versionHistory: [
      { version: 'v1.0.4', date: '2026-09-05', author: 'David Kim', changes: 'Added Istio sidecar memory limit' }
    ],
    auditHistory: [
      { timestamp: '2026-09-05T11:00:00Z', action: 'Approved & Activated', actor: 'Marcus Brody', details: 'Active fleet policy' }
    ]
  },
  {
    id: 'doc-kafka-003',
    fileName: 'Kafka_Lag_Rebalance_Runbook.md',
    fileSizeFormatted: '420 KB',
    fileSizeBytes: 420000,
    format: 'md',
    version: 'v1.0.1',
    uploadedBy: 'Rachel Vance (Streaming Lead)',
    uploadDate: '2026-09-02 15:00 UTC',
    lastModified: '2026-09-09 06:00 UTC',
    processingStage: 'pending_human_review',
    progressPercent: 100,
    extractedSopId: 'sop-kafka-rebalance-003',
    extractedSopTitle: 'Kafka Consumer Group Rebalance Lag SOP',
    associatedSkills: [
      'Analyze Kafka Consumer Offsets',
      'Reassign Consumer Partitions'
    ],
    associatedMonitoringLayers: ['Application/Middleware'],
    associatedCloud: 'AWS',
    riskLevel: 'high',
    approvalStatus: 'pending_review',
    rawTextPreview: `# Kafka Consumer Group Rebalance & Offset Recovery Runbook
Classification: Level 3 High-Blast Radius
Platform: Amazon MSK (Managed Streaming for Apache Kafka)

## Overview
Consumer rebalance storms happen when client heartbeats time out during heavy batch processing. This runbook details partition reassignment and offset reconciliation.

## Safety Notice
High Risk: Requires dual-operator approval before partition reset command execution to prevent transaction loss.`,
    versionHistory: [
      { version: 'v1.0.1', date: '2026-09-09', author: 'Rachel Vance', changes: 'Submitted for Approver review' }
    ],
    auditHistory: [
      { timestamp: '2026-09-09T06:00:00Z', action: 'Submitted for Review', actor: 'Rachel Vance', details: 'Awaiting Approver signoff' }
    ]
  }
];

export const INITIAL_SOP_TEMPLATES: SOPTemplate[] = [
  {
    id: 'tmpl-aws-rds',
    title: 'AWS RDS & Aurora Recovery Template',
    category: 'Database & Cache',
    cloud: 'AWS',
    layer: 'Storage/Database',
    risk: 'medium',
    description: 'Pre-configured workflow with connection pool inspection, failover evaluation, and replica lag checks.',
    skillsCount: 4,
    sampleFile: 'AWS_RDS_Template.yaml'
  },
  {
    id: 'tmpl-k8s-pod',
    title: 'Kubernetes Workload & Pod Healing Template',
    category: 'Container Orchestration',
    cloud: 'Kubernetes',
    layer: 'Application/Middleware',
    risk: 'low',
    description: 'Handles OOMKilled, CrashLoopBackOff, pod eviction, and HPA thrashing with canary safety.',
    skillsCount: 5,
    sampleFile: 'K8s_Workload_Template.json'
  },
  {
    id: 'tmpl-istio-mesh',
    title: 'Service Mesh Latency & Circuit Breaking',
    category: 'Networking & Ingress',
    cloud: 'Hybrid',
    layer: 'Network',
    risk: 'medium',
    description: 'Dynamic outlier detection, mutual TLS secret rotation, and traffic shedding across mesh proxies.',
    skillsCount: 3,
    sampleFile: 'Istio_ServiceMesh_Template.md'
  },
  {
    id: 'tmpl-cloud-cost',
    title: 'Cloud Cost Surge & Zombie Resource Quarantine',
    category: 'FinOps & Governance',
    cloud: 'AWS',
    layer: 'Cloud',
    risk: 'high',
    description: 'Detects runaway GPU instances or orphan NAT gateways and safely terminates with snapshot backups.',
    skillsCount: 4,
    sampleFile: 'FinOps_Quarantine_Template.yaml'
  }
];

export const INCIDENT_RELATIONSHIPS: IncidentToSOPRelationship[] = [
  {
    alertName: 'AWS RDS Connection Saturation Alert',
    incidentId: 'INC-042',
    incidentTitle: 'Payments API Latency & RDS Aurora Pool Exhaustion',
    sopId: 'sop-aws-rds-001',
    sopTitle: 'AWS RDS Connection Recovery SOP',
    skills: [
      'Check RDS Connections',
      'Identify Connection Saturation',
      'Recover Application Connection Pool',
      'Validate RDS Health'
    ],
    agentRole: 'Remediation Agent (Healix L2)',
    actionTaken: 'Executed HikariCP rolling pool reset on payment-api-worker pods in us-east-1',
    verificationMethod: 'CloudWatch connections dropped 482 → 118; API latency p95 restored to 42ms',
    recoveryStatus: 'verified'
  },
  {
    alertName: 'KubePodCrashLooping OOMKilled',
    incidentId: 'INC-038',
    incidentTitle: 'Order Processing Service CrashLoop in prod-banking',
    sopId: 'sop-k8s-oom-002',
    sopTitle: 'Kubernetes Pod OOMKilled Recovery SOP',
    skills: [
      'Analyze Pod Termination Reason',
      'Scale Workload Memory Limits',
      'Execute Canary Workload Rollout'
    ],
    agentRole: 'Remediation Agent (Healix L1)',
    actionTaken: 'Incremented pod cgroup limit 2.5Gi → 3.5Gi and triggered zero-downtime rolling restart',
    verificationMethod: 'Kubelet status verified Running (1/1); heap stabilized at 54% capacity',
    recoveryStatus: 'verified'
  }
];

const skillsMemoryCache = new Map<string, ClaudeSkillPackage[]>();
const uploadedDocsMemoryCache = new Map<string, UploadedSOPDocument[]>();

export async function ensureSopsAndSkillsSeeded(tenantId: string): Promise<boolean> {
  if (!auth.currentUser || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'sops', async () => {
    await seedTenantCollectionIfEmpty(
      'structured_sops',
      tenantId,
      INITIAL_STRUCTURED_SOPS.map((s) => ({ ...s, tenantId })),
      (s) => s.id
    );
    await seedTenantCollectionIfEmpty(
      'uploaded_sop_documents',
      tenantId,
      INITIAL_UPLOADED_DOCUMENTS.map((d) => ({
        ...d,
        tenantId,
        rawTextPreview: (d.rawTextPreview || '').slice(0, 60000),
      })),
      (d) => d.id
    );
    await seedTenantCollectionIfEmpty(
      'skill_packages',
      tenantId,
      INITIAL_CLAUDE_SKILLS.map((sk) => ({ ...sk, tenantId })),
      (sk) => sk.id
    );
  });
}

export function subscribeStructuredSops(
  tenantId: string,
  onUpdate: (sops: StructuredSOP[]) => void
): () => void {
  if (!auth.currentUser) {
    return () => {};
  }
  void ensureSopsAndSkillsSeeded(tenantId);
  const q = query(
    collection(db, 'structured_sops'),
    where('tenantId', '==', tenantId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const remote = snap.docs.map((d) => d.data() as StructuredSOP);
      setPersistedSOPsCache(tenantId, remote);
      onUpdate(remote);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'structured_sops');
    }
  );
}

export function subscribeUploadedSopDocs(
  tenantId: string,
  onUpdate: (docs: UploadedSOPDocument[]) => void
): () => void {
  if (!auth.currentUser) {
    return () => {};
  }
  void ensureSopsAndSkillsSeeded(tenantId);
  const q = query(
    collection(db, 'uploaded_sop_documents'),
    where('tenantId', '==', tenantId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const remote = snap.docs.map((d) => d.data() as UploadedSOPDocument);
      uploadedDocsMemoryCache.set(tenantId, remote);
      onUpdate(remote);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'uploaded_sop_documents');
    }
  );
}

export function subscribeSkillPackages(
  tenantId: string,
  onUpdate: (skills: ClaudeSkillPackage[]) => void
): () => void {
  if (!auth.currentUser) {
    return () => {};
  }
  void ensureSopsAndSkillsSeeded(tenantId);
  const q = query(
    collection(db, 'skill_packages'),
    where('tenantId', '==', tenantId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const remote = snap.docs.map((d) => d.data() as ClaudeSkillPackage);
      skillsMemoryCache.set(tenantId, remote);
      onUpdate(remote);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'skill_packages');
    }
  );
}

export async function saveSopToDb(tenantId: string, sop: StructuredSOP): Promise<void> {
  if (!auth.currentUser) return;
  const docId = scopedDocId(tenantId, sop.id);
  try {
    await setDoc(
      doc(db, 'structured_sops', docId),
      cleanFirestoreData({ ...sop, id: sop.id, tenantId }),
      { merge: true }
    );
    await createAuditLogEntry(
      tenantId,
      {
        id: auth.currentUser.uid,
        name: auth.currentUser.displayName || 'Engineer',
        email: auth.currentUser.email || 'engineer@healix.internal',
        role: 'ops_engineer',
        mfaAuthenticated: true
      },
      'sop_updated',
      'system_policy',
      `SOP Updated / Created: ${sop.title}`,
      {
        type: 'Structured SOP',
        id: sop.id,
        name: sop.title,
        layer: sop.applicableMonitoringLayer,
        tenantId
      },
      'knowledge_base',
      'medium',
      `SOP "${sop.title}" (v${sop.version}) was updated and published with risk level ${sop.riskLevel}.`,
      { sopId: sop.id, version: sop.version, riskLevel: sop.riskLevel }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `structured_sops/${docId}`);
    throw err;
  }
}

export async function deleteSopFromDb(tenantId: string, sopId: string): Promise<void> {
  if (!auth.currentUser) return;
  const docId = scopedDocId(tenantId, sopId);
  try {
    await deleteDoc(doc(db, 'structured_sops', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `structured_sops/${docId}`);
    throw err;
  }
}

export async function saveUploadedSopDocToDb(
  tenantId: string,
  uploadedDoc: UploadedSOPDocument
): Promise<void> {
  if (!auth.currentUser) return;
  const docId = scopedDocId(tenantId, uploadedDoc.id);
  const safeDoc = {
    ...uploadedDoc,
    id: uploadedDoc.id,
    tenantId,
    rawTextPreview: (uploadedDoc.rawTextPreview || '').slice(0, 60000),
    structuredSopDraft: undefined,
  };
  try {
    await setDoc(
      doc(db, 'uploaded_sop_documents', docId),
      cleanFirestoreData(safeDoc),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `uploaded_sop_documents/${docId}`);
    throw err;
  }
}

export async function saveSkillToDb(tenantId: string, skill: ClaudeSkillPackage): Promise<void> {
  if (!auth.currentUser) return;
  const docId = scopedDocId(tenantId, skill.id);
  try {
    await setDoc(
      doc(db, 'skill_packages', docId),
      cleanFirestoreData({ ...skill, id: skill.id, tenantId }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `skill_packages/${docId}`);
    throw err;
  }
}

export async function deleteSkillFromDb(tenantId: string, skillId: string): Promise<void> {
  if (!auth.currentUser) return;
  const docId = scopedDocId(tenantId, skillId);
  try {
    await deleteDoc(doc(db, 'skill_packages', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `skill_packages/${docId}`);
    throw err;
  }
}

