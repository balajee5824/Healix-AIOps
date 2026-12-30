import {
  UserRole,
  Runbook,
  RemediationAction,
  RemediationStatus,
  RemediationAuditStep,
  RemediationUserSignature,
  ObservabilityLayer,
  RunbookStep
} from '../types';
import { auth, db, collection, doc, query, where, limit, onSnapshot, setDoc, updateDoc, runTransaction, cleanFirestoreData } from './firebase';
import { handleFirestoreError, OperationType } from './overviewData';
import { ensureTenantDomainSeeded, scopedDocId, seedTenantCollectionIfEmpty } from './firestoreSeed';
import { setPersistedRemediationRunsCache } from './sopVersioning';

// Permission Helpers
export function canTriggerRemediation(role: UserRole): boolean {
  return role === 'ops_engineer' || role === 'approver' || role === 'tenant_admin' || role === 'super_admin';
}

export function canApproveHighRisk(role: UserRole): boolean {
  return role === 'approver' || role === 'tenant_admin' || role === 'super_admin';
}

export function canToggleAutoApprove(role: UserRole): boolean {
  return role === 'tenant_admin' || role === 'super_admin';
}

export function canManageRunbooks(role: UserRole): boolean {
  return role === 'ops_engineer' || role === 'approver' || role === 'tenant_admin' || role === 'super_admin';
}

export function canDeleteRunbook(role: UserRole): boolean {
  return role === 'tenant_admin' || role === 'super_admin';
}

// Initial Comprehensive Runbook Library (Hybrid On-Premises + Public Cloud)
export const INITIAL_RUNBOOKS: Runbook[] = [
  {
    id: 'rb-onprem-esxi-vmotion',
    tenantId: 'tenant-global-fintech',
    name: 'On-Prem VMware ESXi DRS vMotion & Memory Balloon Relief',
    description: 'Executes via outbound-only NYC-DC1 edge relay to live-migrate non-critical VMs off ballooning ESXi hosts while preserving NUMA affinity.',
    layer: 'Compute',
    riskLevel: 'medium',
    version: 'v3.1.0',
    autoApprove: true,
    author: 'Data Center Infrastructure SRE (dc-ops@apexfintech.internal)',
    lastUpdated: '2026-08-24T10:15:00Z',
    executionCount: 41,
    successRatePercent: 97.6,
    averageDurationSeconds: 112,
    safetyGuards: [
      'Verifies target ESXi hosts maintain > 35% free physical RAM headroom before initiating vMotion',
      'Excludes latency-pinned low-latency trading VMs from automated live migration',
      'Executes over signed mutual-TLS outbound edge relay with zero inbound DC ports'
    ],
    steps: [
      {
        stepNumber: 1,
        action: 'Query vCenter cluster NYC-DC1-PROD DRS affinity rules and target host RAM headroom',
        validation: 'At least 2 peer ESXi hosts report < 55% RAM utilization and 0% ballooning',
        risk: 'low'
      },
      {
        stepNumber: 2,
        action: 'Trigger live vMotion migration of 4 batch-tier VMs from esxi-ny4-rack04-host02 to host05',
        validation: 'All 4 vMotion tasks complete with 0 dropped guest pings',
        risk: 'medium'
      },
      {
        stepNumber: 3,
        action: 'Verify ESXi vmmemctl memory balloon percentage falls below 20% and datastore latency < 3.5ms',
        validation: 'vmware.esxi.memory_balloon_pct < 20% sustained for 90 seconds',
        risk: 'low'
      }
    ]
  },
  {
    id: 'rb-onprem-cisco-dx-failover',
    tenantId: 'tenant-global-fintech',
    name: 'Cisco Nexus 9K BGP DirectConnect Interconnect Failover',
    description: 'Drains degraded optical transceiver on NYC-DC1 core switch and shifts hybrid traffic cleanly to redundant Equinix DirectConnect VIF.',
    layer: 'Networking',
    riskLevel: 'high',
    version: 'v2.0.4',
    autoApprove: false,
    author: 'Hybrid Network Engineering (netops@apexfintech.internal)',
    lastUpdated: '2026-08-23T16:40:00Z',
    executionCount: 12,
    successRatePercent: 100.0,
    averageDurationSeconds: 95,
    safetyGuards: [
      'Confirms secondary DirectConnect VIF-2 BGP prefix table matches primary 100% before draining',
      'Requires Approver or Super Admin sign-off prior to BGP local-preference cutover'
    ],
    steps: [
      {
        stepNumber: 1,
        action: 'Validate optical DOM Rx/Tx levels on Ethernet1/48 and verify DX-VIF-2 headroom < 45%',
        validation: 'DX-VIF-2 active BGP session established with 0 packet drops',
        risk: 'low'
      },
      {
        stepNumber: 2,
        action: 'Raise BGP local-preference on DX-VIF-2 to 250 and gracefully drain Ethernet1/48',
        validation: 'Hybrid east-west traffic shifts to DX-VIF-2 within 800ms with zero TCP resets',
        risk: 'high'
      }
    ]
  },
  {
    id: 'rb-db-pool-exhaustion',
    tenantId: 'tenant-global-fintech',
    name: 'PostgreSQL RDS Connection Pool Drain & Scale',
    description: 'Gracefully sheds idle client connections, restarts PgBouncer pooler process, and scales replica connection poolers dynamically.',
    layer: 'Application/Middleware',
    riskLevel: 'high',
    version: 'v2.4.1',
    autoApprove: false,
    author: 'DevOps Platform Team (devops@apexfintech.internal)',
    lastUpdated: '2026-08-20T14:30:00Z',
    executionCount: 28,
    successRatePercent: 96.4,
    averageDurationSeconds: 145,
    safetyGuards: [
      'Checks replica replication lag is under 200ms before recycling master connections',
      'Limits active transaction termination to transactions idle for > 45 seconds',
      'Requires dual-operator signoff on production clusters (P1/P2)'
    ],
    steps: [
      {
        stepNumber: 1,
        action: 'Quarantine idle-in-transaction client sessions older than 45 seconds',
        validation: 'SELECT count(*) FROM pg_stat_activity WHERE state = \'idle in transaction\' AND state_change < NOW() - INTERVAL \'45s\' == 0',
        risk: 'medium'
      },
      {
        stepNumber: 2,
        action: 'Trigger graceful reload of PgBouncer cluster configs with max_client_conn=3000',
        validation: 'pgbouncer RELOAD signal acknowledged across pooler nodes 1..4',
        risk: 'low'
      },
      {
        stepNumber: 3,
        action: 'Scale read-replica read connection allocation by 40% on RDS instance r6g.4xlarge',
        validation: 'CloudWatch DBConnectionCount < 85% allocated capacity',
        risk: 'high'
      },
      {
        stepNumber: 4,
        action: 'Perform canary ping query on payment settlement pipeline endpoints',
        validation: 'HTTP 200 OK latency < 80ms over 20 consecutive health checks',
        risk: 'low'
      }
    ]
  },
  {
    id: 'rb-k8s-pod-restart-scale',
    tenantId: 'tenant-global-fintech',
    name: 'Kubernetes CrashLoopPod Rolling Restart & Memory Re-cap',
    description: 'Performs phased rolling restart of degraded microservices pods, purges corrupted cache volumes, and auto-scales HPA thresholds.',
    layer: 'Operating System',
    riskLevel: 'medium',
    version: 'v1.8.0',
    autoApprove: true,
    author: 'SRE Core Team (sre-core@apexfintech.internal)',
    lastUpdated: '2026-08-22T09:15:00Z',
    executionCount: 64,
    successRatePercent: 98.2,
    averageDurationSeconds: 65,
    safetyGuards: [
      'Ensures at least 60% replica count remains in ready state during rollout',
      'Prevents cascading restarts if nodes are under high CPU pressure (> 88%)'
    ],
    steps: [
      {
        stepNumber: 1,
        action: 'Capture core memory heapdump and crash log snapshot to audit bucket',
        validation: 'Snapshot file uploaded to gs://apex-diagnostics-vault/crashes/',
        risk: 'low'
      },
      {
        stepNumber: 2,
        action: 'Execute kubectl rollout restart deployment/payment-settlement-worker --max-unavailable=20%',
        validation: 'kubectl rollout status deployment/payment-settlement-worker returns 0',
        risk: 'medium'
      },
      {
        stepNumber: 3,
        action: 'Verify OOMKilled counter is 0 over 3 minute monitoring window',
        validation: 'Prometheus container_oom_events_total rate == 0',
        risk: 'low'
      }
    ]
  },
  {
    id: 'rb-bgp-reroute-failover',
    tenantId: 'tenant-global-fintech',
    name: 'Edge Anycast & BGP Border Gateway Route Failover',
    description: 'Switches primary Cloud Interconnect edge traffic to secondary direct-peering transit line when packet loss exceeds 4.5%.',
    layer: 'Network',
    riskLevel: 'high',
    version: 'v3.1.0',
    autoApprove: false,
    author: 'Network Infrastructure Architecture',
    lastUpdated: '2026-08-18T16:45:00Z',
    executionCount: 12,
    successRatePercent: 91.7,
    averageDurationSeconds: 210,
    safetyGuards: [
      'Confirms standby transit carrier circuit has > 40 Gbps spare capacity',
      'Verifies BGP peer ASN 16509 route announcements before withdraw'
    ],
    steps: [
      {
        stepNumber: 1,
        action: 'Pre-warm secondary edge transit link and verify MTU 9000 jumbo frame handshake',
        validation: 'ICMP echo with 8972 byte payload succeeds with 0% loss',
        risk: 'low'
      },
      {
        stepNumber: 2,
        action: 'Inject BGP AS-Path prepend (3x) on degraded Equinix SV5 primary link',
        validation: 'BGP peering summary confirms route propagation to Tier 1 carriers',
        risk: 'high'
      },
      {
        stepNumber: 3,
        action: 'Shift 100% of ingress customer traffic to CoreSite NY2 secondary direct line',
        validation: 'Edge latency dropped below 35ms across all global probe synthetics',
        risk: 'high'
      }
    ]
  },
  {
    id: 'rb-nvlink-gpu-quarantine',
    tenantId: 'tenant-global-fintech',
    name: 'NVIDIA H100 NVLink Thermal Throttle & Node Cordon',
    description: 'Isolates degraded GPU accelerator node from active vLLM inference worker pool, drains active batch requests, and restarts DCGM fabric.',
    layer: 'AI/LLM Workloads',
    riskLevel: 'high',
    version: 'v1.2.4',
    autoApprove: false,
    author: 'AI Platform Engineering',
    lastUpdated: '2026-08-24T11:00:00Z',
    executionCount: 19,
    successRatePercent: 94.7,
    averageDurationSeconds: 180,
    safetyGuards: [
      'Ensures at least 14 healthy GPU nodes remain in high-priority prompt pool',
      'Flushes KV-cache to fast NVMe storage before hard PCIe bus reset'
    ],
    steps: [
      {
        stepNumber: 1,
        action: 'Cordon Kubernetes worker node gpu-node-h100-rack-04b',
        validation: 'kubectl get node gpu-node-h100-rack-04b status contains SchedulingDisabled',
        risk: 'low'
      },
      {
        stepNumber: 2,
        action: 'Drain active streaming inference batches with 15s graceful drain timeout',
        validation: 'Active in-flight tokens == 0 on vLLM worker endpoint',
        risk: 'medium'
      },
      {
        stepNumber: 3,
        action: 'Reset NVLink bus interface and restart nvidia-dcgm daemon on target host',
        validation: 'nvidia-smi -q -d THERMAL shows all 8 GPUs < 72°C and NVLink health OK',
        risk: 'high'
      },
      {
        stepNumber: 4,
        action: 'Uncordon node and run GPU matrix test tensor calibration suite',
        validation: 'All tensor multiplication sanity tests return exit code 0',
        risk: 'medium'
      }
    ]
  },
  {
    id: 'rb-varnish-cache-purge',
    tenantId: 'tenant-global-fintech',
    name: 'Varnish & CDN Microservice Surrogate-Key Cache Invalidation',
    description: 'Selectively purges stale or corrupted frontend UI assets and GraphQL schema payloads without clearing global hot memory.',
    layer: 'User Interface',
    riskLevel: 'low',
    version: 'v1.5.2',
    autoApprove: true,
    author: 'Frontend Performance SRE',
    lastUpdated: '2026-08-25T08:20:00Z',
    executionCount: 142,
    successRatePercent: 99.3,
    averageDurationSeconds: 25,
    safetyGuards: [
      'Rate-limited to 5 purges per 10 minute window to prevent origin cache stampedes'
    ],
    steps: [
      {
        stepNumber: 1,
        action: 'Send PURGE request with Surrogate-Key: frontend-app-bundle-v2 to CDN edge endpoints',
        validation: 'HTTP 200 Fastly Purge OK response received from 12 global POPs',
        risk: 'low'
      },
      {
        stepNumber: 2,
        action: 'Execute synthetic Lighthouse Core Web Vitals health check',
        validation: 'First Contentful Paint (FCP) < 0.9s and CLS < 0.02 across probes',
        risk: 'low'
      }
    ]
  },
  {
    id: 'rb-disk-volume-expansion',
    tenantId: 'tenant-global-fintech',
    name: 'EBS GP3 Volume Auto-Expansion & Inode Garbage Collection',
    description: 'Deletes expired rotated logs, prunes dangling container layers, and increases EBS volume size by 50GB online.',
    layer: 'Storage',
    riskLevel: 'low',
    version: 'v2.0.0',
    autoApprove: true,
    author: 'Infra SRE Team',
    lastUpdated: '2026-08-21T18:00:00Z',
    executionCount: 88,
    successRatePercent: 100.0,
    averageDurationSeconds: 45,
    safetyGuards: [
      'Never deletes `.audit` or `.wal` files',
      'Limits volume expansion to max 2TB per instance'
    ],
    steps: [
      {
        stepNumber: 1,
        action: 'Run journalctl --vacuum-time=2d and prune docker build cache',
        validation: 'Freed at least 8.5 GB of space on /var/log',
        risk: 'low'
      },
      {
        stepNumber: 2,
        action: 'Modify AWS EBS volume vol-08e42f99 size from 250GB to 300GB via AWS API',
        validation: 'Volume state returns modifying -> optimizing',
        risk: 'low'
      },
      {
        stepNumber: 3,
        action: 'Execute growpart /dev/nvme0n1 1 && xfs_growfs /',
        validation: 'df -h / shows 300GB total and utilization < 65%',
        risk: 'low'
      }
    ]
  }
];

// Initial Active Remediations Table Data (styled like reference table)
export const INITIAL_REMEDIATION_ACTIONS: RemediationAction[] = [
  {
    id: 'REM-89241',
    tenantId: 'tenant-global-fintech',
    runbookId: 'rb-db-pool-exhaustion',
    runbookName: 'PostgreSQL RDS Connection Pool Drain & Scale',
    targetLayer: 'Application/Middleware',
    riskLevel: 'high',
    status: 'pending_approval',
    linkedIncidentId: 'INC-7821',
    linkedIncidentTitle: 'Connection pool saturation on main transaction database cluster',
    targetResource: 'rds-aurora-postgres-primary.us-east-1',
    triggeredBy: {
      name: 'Alex Rivera',
      email: 'alex.rivera@apexfintech.internal',
      role: 'ops_engineer'
    },
    triggeredAt: '2026-08-25T22:15:30Z',
    triggeredTimestamp: Date.now() - 1000 * 60 * 12,
    outcomeSummary: 'Awaiting Approver or Tenant Admin authorization before executing high-risk connection pool reset.',
    autoApproved: false,
    rollbackAvailable: true,
    steps: [
      {
        stepNumber: 1,
        action: 'Quarantine idle-in-transaction client sessions older than 45 seconds',
        validation: 'SELECT count(*) FROM pg_stat_activity...',
        risk: 'medium',
        status: 'pending'
      },
      {
        stepNumber: 2,
        action: 'Trigger graceful reload of PgBouncer cluster configs with max_client_conn=3000',
        validation: 'pgbouncer RELOAD signal acknowledged',
        risk: 'low',
        status: 'pending'
      },
      {
        stepNumber: 3,
        action: 'Scale read-replica read connection allocation by 40% on RDS instance',
        validation: 'CloudWatch DBConnectionCount < 85%',
        risk: 'high',
        status: 'pending'
      },
      {
        stepNumber: 4,
        action: 'Perform canary ping query on payment settlement pipeline endpoints',
        validation: 'HTTP 200 OK latency < 80ms',
        risk: 'low',
        status: 'pending'
      }
    ],
    logs: [
      '[22:15:30] Remediation REM-89241 triggered by Alex Rivera (ops_engineer).',
      '[22:15:31] High-risk approval gate triggered: Target layer Application/Middleware requires approver/tenant_admin authorization.',
      '[22:15:32] Notification dispatched to on-call Approver group (Slack #sre-approvals / PagerDuty).'
    ]
  },
  {
    id: 'REM-89240',
    tenantId: 'tenant-global-fintech',
    runbookId: 'rb-k8s-pod-restart-scale',
    runbookName: 'Kubernetes CrashLoopPod Rolling Restart & Memory Re-cap',
    targetLayer: 'Operating System',
    riskLevel: 'medium',
    status: 'running',
    linkedIncidentId: 'INC-7824',
    linkedIncidentTitle: 'OOMKilled container crashloop in payment-settlement-worker deployment',
    targetResource: 'gke-prod-cluster-us-east-1 / deployment/payment-settlement-worker',
    triggeredBy: {
      name: 'Healix L1 Autonomous Agent',
      email: 'autonomous-agent@healix.internal',
      role: 'super_admin'
    },
    triggeredAt: '2026-08-25T22:20:10Z',
    triggeredTimestamp: Date.now() - 1000 * 60 * 4,
    autoApproved: true,
    approvedBy: {
      name: 'System Auto-Approval Policy (Medium Risk Auto-Approved)',
      email: 'policy-engine@healix.internal',
      role: 'tenant_admin'
    },
    approvedAt: '2026-08-25T22:20:11Z',
    outcomeSummary: 'Executing rolling rollout across 12 worker replicas (step 2 of 3 in progress).',
    rollbackAvailable: true,
    steps: [
      {
        stepNumber: 1,
        action: 'Capture core memory heapdump and crash log snapshot to audit bucket',
        validation: 'Snapshot file uploaded to gs://apex-diagnostics-vault/crashes/',
        risk: 'low',
        status: 'completed',
        startedAt: '22:20:12',
        completedAt: '22:20:25',
        logOutput: 'Dump created: dump-worker-09-pid4412.hprof (248 MB) uploaded.'
      },
      {
        stepNumber: 2,
        action: 'Execute kubectl rollout restart deployment/payment-settlement-worker --max-unavailable=20%',
        validation: 'kubectl rollout status deployment/payment-settlement-worker returns 0',
        risk: 'medium',
        status: 'running',
        startedAt: '22:20:26',
        logOutput: 'Rolling 8 of 12 pods updated. Waiting for readiness probes...'
      },
      {
        stepNumber: 3,
        action: 'Verify OOMKilled counter is 0 over 3 minute monitoring window',
        validation: 'Prometheus container_oom_events_total rate == 0',
        risk: 'low',
        status: 'pending'
      }
    ],
    logs: [
      '[22:20:10] Remediation REM-89240 triggered by Healix L1 Autonomous Agent.',
      '[22:20:11] Auto-approval matched: Medium risk runbook with autoApprove=true enabled by Tenant Admin.',
      '[22:20:12] Step 1 started: Memory heapdump captured (248 MB).',
      '[22:20:25] Step 1 completed with exit code 0.',
      '[22:20:26] Step 2 started: Phased rolling restart of deployment/payment-settlement-worker.'
    ]
  },
  {
    id: 'REM-89238',
    tenantId: 'tenant-global-fintech',
    runbookId: 'rb-disk-volume-expansion',
    runbookName: 'EBS GP3 Volume Auto-Expansion & Inode Garbage Collection',
    targetLayer: 'Storage',
    riskLevel: 'low',
    status: 'succeeded',
    linkedIncidentId: 'INC-7819',
    linkedIncidentTitle: 'Disk utilization exceeding 92% on primary Kafka ingestion brokers',
    targetResource: 'aws-ebs-vol-08e42f99 / kafka-broker-02',
    triggeredBy: {
      name: 'Alex Rivera',
      email: 'alex.rivera@apexfintech.internal',
      role: 'ops_engineer'
    },
    triggeredAt: '2026-08-25T21:40:00Z',
    triggeredTimestamp: Date.now() - 1000 * 60 * 45,
    approvedBy: {
      name: 'System Auto-Approval Engine',
      email: 'policy-engine@healix.internal',
      role: 'tenant_admin'
    },
    approvedAt: '2026-08-25T21:40:01Z',
    completedAt: '2026-08-25T21:40:48Z',
    durationSeconds: 47,
    autoApproved: true,
    outcomeSummary: 'Volume successfully expanded from 250GB to 300GB; disk utilization reduced from 92.4% to 58.1%.',
    rollbackAvailable: false,
    steps: [
      {
        stepNumber: 1,
        action: 'Run journalctl --vacuum-time=2d and prune docker build cache',
        validation: 'Freed at least 8.5 GB of space on /var/log',
        risk: 'low',
        status: 'completed',
        startedAt: '21:40:02',
        completedAt: '21:40:15',
        logOutput: 'Freed 11.2 GB of archived logs.'
      },
      {
        stepNumber: 2,
        action: 'Modify AWS EBS volume vol-08e42f99 size from 250GB to 300GB via AWS API',
        validation: 'Volume state returns modifying -> optimizing',
        risk: 'low',
        status: 'completed',
        startedAt: '21:40:16',
        completedAt: '21:40:35',
        logOutput: 'AWS EC2 ModifyVolume: Volume vol-08e42f99 size updated to 300 GiB.'
      },
      {
        stepNumber: 3,
        action: 'Execute growpart /dev/nvme0n1 1 && xfs_growfs /',
        validation: 'df -h / shows 300GB total and utilization < 65%',
        risk: 'low',
        status: 'completed',
        startedAt: '21:40:36',
        completedAt: '21:40:48',
        logOutput: 'xfs_growfs: data blocks changed from 65536000 to 78643200.'
      }
    ],
    logs: [
      '[21:40:00] Remediation REM-89238 initiated.',
      '[21:40:01] Auto-approved per Low-Risk policy.',
      '[21:40:15] Step 1 complete: 11.2 GB reclaimed.',
      '[21:40:35] Step 2 complete: EBS resized to 300 GiB.',
      '[21:40:48] Step 3 complete: Filesystem expanded. Final utilization: 58.1%.'
    ]
  },
  {
    id: 'REM-89235',
    tenantId: 'tenant-global-fintech',
    runbookId: 'rb-bgp-reroute-failover',
    runbookName: 'Edge Anycast & BGP Border Gateway Route Failover',
    targetLayer: 'Network',
    riskLevel: 'high',
    status: 'succeeded',
    linkedIncidentId: 'INC-7815',
    linkedIncidentTitle: 'High packet loss on Equinix SV5 transit line (> 6.2%)',
    targetResource: 'edge-border-router-eqx-sv5',
    triggeredBy: {
      name: 'DevOps Platform Team',
      email: 'devops@apexfintech.internal',
      role: 'ops_engineer'
    },
    triggeredAt: '2026-08-25T20:10:00Z',
    triggeredTimestamp: Date.now() - 1000 * 60 * 135,
    approvedBy: {
      name: 'Sarah Chen (Approver)',
      email: 'sarah.chen@apexfintech.internal',
      role: 'approver'
    },
    approvedAt: '2026-08-25T20:12:15Z',
    completedAt: '2026-08-25T20:15:45Z',
    durationSeconds: 210,
    autoApproved: false,
    outcomeSummary: 'Shifted 100% of ingress customer traffic to CoreSite NY2 line. Edge latency restored to 24ms.',
    rollbackAvailable: true,
    steps: [
      {
        stepNumber: 1,
        action: 'Pre-warm secondary edge transit link and verify MTU 9000 jumbo frame handshake',
        risk: 'low',
        status: 'completed',
        startedAt: '20:12:18',
        completedAt: '20:13:02',
        logOutput: 'Ping 8972 byte payload: 0% packet loss, RTT 1.2ms.'
      },
      {
        stepNumber: 2,
        action: 'Inject BGP AS-Path prepend (3x) on degraded Equinix SV5 primary link',
        risk: 'high',
        status: 'completed',
        startedAt: '20:13:05',
        completedAt: '20:14:20',
        logOutput: 'BGP prepend injected. Traffic shifting to CoreSite NY2.'
      },
      {
        stepNumber: 3,
        action: 'Shift 100% of ingress customer traffic to CoreSite NY2 secondary direct line',
        risk: 'high',
        status: 'completed',
        startedAt: '20:14:22',
        completedAt: '20:15:45',
        logOutput: 'Traffic migration complete. Global edge telemetry normalized.'
      }
    ],
    logs: [
      '[20:10:00] Remediation REM-89235 submitted for approval.',
      '[20:12:15] Sarah Chen (Approver) authorized execution.',
      '[20:13:02] Step 1 passed.',
      '[20:14:20] Step 2 passed: BGP prepends accepted.',
      '[20:15:45] Step 3 passed: Traffic shifted with zero dropped customer packets.'
    ]
  },
  {
    id: 'REM-89230',
    tenantId: 'tenant-global-fintech',
    runbookId: 'rb-nvlink-gpu-quarantine',
    runbookName: 'NVIDIA H100 NVLink Thermal Throttle & Node Cordon',
    targetLayer: 'AI/LLM Workloads',
    riskLevel: 'high',
    status: 'rolled_back',
    linkedIncidentId: 'INC-7809',
    linkedIncidentTitle: 'Thermal throttling and frame stalls on GPU cluster node-04b',
    targetResource: 'gpu-node-h100-rack-04b',
    triggeredBy: {
      name: 'Alex Rivera',
      email: 'alex.rivera@apexfintech.internal',
      role: 'ops_engineer'
    },
    triggeredAt: '2026-08-25T18:00:00Z',
    triggeredTimestamp: Date.now() - 1000 * 60 * 265,
    approvedBy: {
      name: 'Marcus Vance (Tenant Admin)',
      email: 'marcus.vance@apexfintech.internal',
      role: 'tenant_admin'
    },
    approvedAt: '2026-08-25T18:04:10Z',
    completedAt: '2026-08-25T18:09:30Z',
    durationSeconds: 320,
    outcomeSummary: 'Node PCIe bus reset failed to clear GPU 3 memory parity error. Automatic rollback triggered.',
    rollbackAvailable: false,
    rollbackTriggeredBy: {
      name: 'Marcus Vance',
      email: 'marcus.vance@apexfintech.internal',
      role: 'tenant_admin'
    },
    rollbackAt: '2026-08-25T18:11:00Z',
    rollbackReason: 'Hardware parity error requires physical PCIe riser reseat in datacenter. Node permanently cordoned.',
    steps: [
      {
        stepNumber: 1,
        action: 'Cordon Kubernetes worker node gpu-node-h100-rack-04b',
        risk: 'low',
        status: 'completed',
        startedAt: '18:04:15',
        completedAt: '18:04:30',
        logOutput: 'Node gpu-node-h100-rack-04b cordoned.'
      },
      {
        stepNumber: 2,
        action: 'Drain active streaming inference batches with 15s graceful drain timeout',
        risk: 'medium',
        status: 'completed',
        startedAt: '18:04:32',
        completedAt: '18:04:50',
        logOutput: 'Drained 42 in-flight token streams.'
      },
      {
        stepNumber: 3,
        action: 'Reset NVLink bus interface and restart nvidia-dcgm daemon on target host',
        risk: 'high',
        status: 'failed',
        startedAt: '18:04:52',
        completedAt: '18:07:10',
        logOutput: 'ERROR: GPU 3 PCIe parity check failed: ECC uncorrectable error DB0.'
      },
      {
        stepNumber: 4,
        action: 'Rollback: Keep node cordoned and alert Hardware SRE for board swap',
        risk: 'medium',
        status: 'rolled_back',
        startedAt: '18:07:15',
        completedAt: '18:09:30',
        logOutput: 'Rollback action complete. Hardware replacement ticket HW-9912 generated.'
      }
    ],
    logs: [
      '[18:00:00] Remediation REM-89230 triggered.',
      '[18:04:10] Marcus Vance approved execution.',
      '[18:07:10] Step 3 failed with uncorrectable hardware ECC error.',
      '[18:11:00] Automatic rollback executed to prevent traffic rerouting to bad silicon.'
    ]
  },
  {
    id: 'REM-89222',
    tenantId: 'tenant-global-fintech',
    runbookId: 'rb-varnish-cache-purge',
    runbookName: 'Varnish & CDN Microservice Surrogate-Key Cache Invalidation',
    targetLayer: 'User Interface',
    riskLevel: 'low',
    status: 'failed',
    linkedIncidentId: 'INC-7801',
    linkedIncidentTitle: 'Stale chunk loading error on customer dashboard release v4.9.0',
    targetResource: 'fastly-cdn-apex-frontend',
    triggeredBy: {
      name: 'Alex Rivera',
      email: 'alex.rivera@apexfintech.internal',
      role: 'ops_engineer'
    },
    triggeredAt: '2026-08-25T16:30:00Z',
    triggeredTimestamp: Date.now() - 1000 * 60 * 355,
    autoApproved: true,
    completedAt: '2026-08-25T16:31:10Z',
    durationSeconds: 70,
    outcomeSummary: 'CDN API rate limit exceeded (HTTP 429 Too Many Requests). Manual retry needed.',
    rollbackAvailable: true,
    steps: [
      {
        stepNumber: 1,
        action: 'Send PURGE request with Surrogate-Key: frontend-app-bundle-v2 to CDN edge endpoints',
        risk: 'low',
        status: 'failed',
        startedAt: '16:30:05',
        completedAt: '16:31:10',
        logOutput: 'HTTP 429: Fastly API rate-limit exceeded (10 purges/sec cap).'
      },
      {
        stepNumber: 2,
        action: 'Execute synthetic Lighthouse Core Web Vitals health check',
        risk: 'low',
        status: 'skipped'
      }
    ],
    logs: [
      '[16:30:00] Remediation REM-89222 triggered.',
      '[16:30:01] Auto-approved per Low-Risk policy.',
      '[16:31:10] Step 1 failed: HTTP 429 rate-limited.'
    ]
  }
].map((item) => ({ ...item, isSeeded: true })) as RemediationAction[];

// Firebase Firestore Initializer & Sync (once per tenant via persistent sentinel)
export async function ensureRemediationSeeded(tenantId: string): Promise<boolean> {
  if (!auth?.currentUser || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'remediation', async () => {
    await seedTenantCollectionIfEmpty(
      'runbooks',
      tenantId,
      INITIAL_RUNBOOKS.map((rb) => ({ ...rb, tenantId })),
      (rb) => rb.id
    );
    await seedTenantCollectionIfEmpty(
      'remediations',
      tenantId,
      INITIAL_REMEDIATION_ACTIONS.map((rem) => ({ ...rem, tenantId })),
      (rem) => rem.id
    );
  });
}

export async function initializeRemediationData(tenantId: string) {
  return ensureRemediationSeeded(tenantId);
}

export function subscribeRunbooks(
  tenantId: string,
  onUpdate: (runbooks: Runbook[]) => void
): () => void {
  if (!auth?.currentUser || !db || !tenantId) return () => {};
  const q = query(
    collection(db, 'runbooks'),
    where('tenantId', '==', tenantId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as Runbook);
      onUpdate(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'runbooks')
  );
}

export function subscribeRemediations(
  tenantId: string,
  onUpdate: (remediations: RemediationAction[]) => void
): () => void {
  if (!auth?.currentUser || !db || !tenantId) return () => {};
  const q = query(
    collection(db, 'remediations'),
    where('tenantId', '==', tenantId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as RemediationAction)
        .sort((a, b) => (b.triggeredTimestamp || 0) - (a.triggeredTimestamp || 0));
      setPersistedRemediationRunsCache(tenantId, list);
      onUpdate(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'remediations')
  );
}

// Update Runbook in Firestore
export async function updateRunbookInDb(
  runbookId: string,
  updates: Partial<Runbook>,
  tenantId: string = updates.tenantId || 'tenant-global-fintech'
) {
  if (!auth?.currentUser) return;
  const docId = scopedDocId(tenantId, runbookId);
  try {
    const ref = doc(db, 'runbooks', docId);
    const cleaned = cleanFirestoreData({
      ...updates,
      id: runbookId,
      tenantId,
      lastUpdated: new Date().toISOString()
    });
    if (Object.keys(cleaned).length > 0) {
      await setDoc(ref, cleaned, { merge: true });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `runbooks/${docId}`);
  }
}

// Add New Runbook to Firestore
export async function addRunbookToDb(runbook: Runbook) {
  if (!auth?.currentUser) return;
  const tenantId = runbook.tenantId || 'tenant-global-fintech';
  const docId = scopedDocId(tenantId, runbook.id);
  try {
    await setDoc(doc(db, 'runbooks', docId), cleanFirestoreData({ ...runbook, tenantId }));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `runbooks/${docId}`);
  }
}

// Update Remediation Status in Firestore
export async function updateRemediationInDb(
  remediationId: string,
  updates: Partial<RemediationAction>,
  tenantId: string = updates.tenantId || 'tenant-global-fintech'
) {
  if (!auth?.currentUser) return;
  const docId = scopedDocId(tenantId, remediationId);
  try {
    const ref = doc(db, 'remediations', docId);
    const cleaned = cleanFirestoreData({
      ...updates,
      id: remediationId,
      tenantId,
    });
    if (Object.keys(cleaned).length > 0) {
      await setDoc(ref, cleaned, { merge: true });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `remediations/${docId}`);
  }
}

// Add New Remediation in Firestore
export async function addRemediationToDb(remediation: RemediationAction) {
  if (!auth?.currentUser) return;
  const tenantId = remediation.tenantId || 'tenant-global-fintech';
  const docId = scopedDocId(tenantId, remediation.id);
  try {
    await setDoc(doc(db, 'remediations', docId), cleanFirestoreData({ ...remediation, tenantId }));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `remediations/${docId}`);
  }
}

export interface AtomicRemediationResult {
  ok: boolean;
  conflict?: boolean;
  actedBy?: string;
  currentStatus?: string;
  message?: string;
}

const ACTIONED_LEDGER_KEY = 'healix_actioned_remediations_v1';

interface LocalActionedEntry {
  status: RemediationStatus;
  actedBy: string;
  actedAt: string;
}

function readLocalActionedLedger(): Record<string, LocalActionedEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(ACTIONED_LEDGER_KEY);
    return raw ? (JSON.parse(raw) as Record<string, LocalActionedEntry>) : {};
  } catch {
    return {};
  }
}

function writeLocalActionedEntry(actionId: string, entry: LocalActionedEntry) {
  if (typeof window === 'undefined') return;
  try {
    const ledger = readLocalActionedLedger();
    ledger[actionId] = entry;
    window.localStorage.setItem(ACTIONED_LEDGER_KEY, JSON.stringify(ledger));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Atomic approval/rejection guard preventing concurrent double-action race conditions
 * via Firestore transactions when signed in (localStorage strictly offline-only).
 */
export async function transitionRemediationStatusAtomic(
  remediationId: string,
  expectedStatus: RemediationStatus,
  updates: Partial<RemediationAction>,
  actorName: string,
  tenantId: string = updates.tenantId || 'tenant-global-fintech'
): Promise<AtomicRemediationResult> {
  const nextStatus = (updates.status || expectedStatus) as RemediationStatus;

  if (auth?.currentUser) {
    const docId = scopedDocId(tenantId, remediationId);
    try {
      const ref = doc(db, 'remediations', docId);
      const cleaned = cleanFirestoreData({ ...updates, id: remediationId, tenantId });
      const txResult = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists()) {
          const data = snap.data() as RemediationAction;
          if (data.status && data.status !== expectedStatus) {
            const actedBy =
              data.approvedBy?.name ||
              data.rollbackTriggeredBy?.name ||
              'another operator';
            return {
              ok: false,
              conflict: true,
              actedBy,
              currentStatus: data.status,
              message: `This item was already ${data.status.replace(/_/g, ' ')} by ${actedBy}.`,
            } as AtomicRemediationResult;
          }
          tx.update(ref, cleaned);
        } else {
          tx.set(ref, cleaned, { merge: true });
        }
        return { ok: true } as AtomicRemediationResult;
      });
      return txResult;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `remediations/${docId}`);
      return {
        ok: false,
        conflict: false,
        message: 'Could not commit remediation status change due to a network or transaction error. Please retry.',
      };
    }
  }

  // Offline/preview fallback when unauthenticated
  const localLedger = readLocalActionedLedger();
  const existingLocal = localLedger[remediationId];
  if (existingLocal && existingLocal.status !== expectedStatus) {
    return {
      ok: false,
      conflict: true,
      actedBy: existingLocal.actedBy,
      currentStatus: existingLocal.status,
      message: `This item was already ${existingLocal.status.replace(/_/g, ' ')} by ${existingLocal.actedBy}.`,
    };
  }
  writeLocalActionedEntry(remediationId, {
    status: nextStatus,
    actedBy: actorName,
    actedAt: new Date().toISOString(),
  });
  return { ok: true };
}
