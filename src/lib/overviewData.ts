import { 
  db, 
  auth,
  doc, 
  setDoc, 
  collection, 
  query,
  where,
  limit,
  onSnapshot,
  runTransaction,
  cleanFirestoreData
} from './firebase';
import { ensureTenantDomainSeeded, scopedDocId, seedTenantCollectionIfEmpty } from './firestoreSeed';
import { 
  IncidentRecord, 
  SystemLayerHealth, 
  KpiMetricItem, 
  AssignedEngineer,
  MonitoringLayer,
  IncidentSeverity,
  IncidentStatus
} from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const currentUser = auth?.currentUser;
  const errMsg = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: errMsg,
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
    },
    operationType,
    path
  };
  if (currentUser || !errMsg.toLowerCase().includes('missing or insufficient permissions')) {
    console.error('Firestore Error: ', JSON.stringify(errInfo));
  }
  return errInfo;
}

// Sample Engineers pool
export const ENGINEERS_POOL: Record<string, AssignedEngineer> = {
  sarah: {
    id: 'eng-1',
    name: 'Sarah Chen',
    email: 'sarah.chen@healix.ai',
    avatarColor: 'from-sky-600 to-blue-600',
    role: 'Staff SRE Lead',
    initials: 'SC'
  },
  alex: {
    id: 'eng-2',
    name: 'Alex Rivera',
    email: 'alex.rivera@healix.ai',
    avatarColor: 'from-blue-600 to-cyan-600',
    role: 'Sr. Cloud Architect',
    initials: 'AR'
  },
  dev: {
    id: 'eng-3',
    name: 'Dev Sharma',
    email: 'dev.sharma@healix.ai',
    avatarColor: 'from-emerald-600 to-teal-600',
    role: 'AIOps Platform Lead',
    initials: 'DS'
  },
  elena: {
    id: 'eng-4',
    name: 'Elena Rostova',
    email: 'elena.rostova@healix.ai',
    avatarColor: 'from-rose-600 to-amber-600',
    role: 'Kubernetes Specialist',
    initials: 'ER'
  },
  marcus: {
    id: 'eng-5',
    name: 'Marcus Vance',
    email: 'marcus.vance@healix.ai',
    avatarColor: 'from-amber-600 to-orange-600',
    role: 'Security Architect',
    initials: 'MV'
  },
  maya: {
    id: 'eng-6',
    name: 'Maya Lin',
    email: 'maya.lin@healix.ai',
    avatarColor: 'from-amber-600 to-sky-600',
    role: 'FinOps Lead',
    initials: 'ML'
  }
};

export const INITIAL_SYSTEM_LAYERS: SystemLayerHealth[] = [
  {
    id: 'layer-network',
    layer: 'Network',
    status: 'healthy',
    uptimePercent: 99.99,
    latencyMs: 12,
    errorRatePercent: 0.001,
    description: 'Cisco Nexus BGP, DirectConnect, AWS VPC flows & Route 53 optimal',
    activeAlerts: 0,
    lastChecked: 'Just now',
    cloudService: 'Cisco BGP / AWS VPC',
    environmentCoverage: 'Hybrid'
  },
  {
    id: 'layer-os',
    layer: 'Operating System',
    status: 'healthy',
    uptimePercent: 99.99,
    latencyMs: 3,
    errorRatePercent: 0.01,
    description: 'RHEL 9 bare-metal racks, ESXi 8.0 hypervisors & Amazon Linux 2023 nominal',
    activeAlerts: 0,
    lastChecked: 'Just now',
    cloudService: 'RHEL 9 / ESXi / EC2',
    environmentCoverage: 'Hybrid'
  },
  {
    id: 'layer-application',
    layer: 'Application & Middleware',
    status: 'degraded',
    uptimePercent: 99.85,
    latencyMs: 184,
    errorRatePercent: 0.82,
    description: 'AWS RDS pool saturation + NYC-DC1 ESXi memory ballooning active',
    activeAlerts: 2,
    lastChecked: 'Just now',
    cloudService: 'vSphere / ECS / RDS',
    environmentCoverage: 'Hybrid'
  },
  {
    id: 'layer-ui',
    layer: 'User Interface',
    status: 'healthy',
    uptimePercent: 99.98,
    latencyMs: 28,
    errorRatePercent: 0.02,
    description: 'CloudFront edge + on-prem F5 BIG-IP ingress cache hit ratio 97.2%',
    activeAlerts: 0,
    lastChecked: '2m ago',
    cloudService: 'F5 BIG-IP / CloudFront',
    environmentCoverage: 'Hybrid'
  },
  {
    id: 'layer-ai',
    layer: 'AI / LLM Workloads',
    status: 'healthy',
    uptimePercent: 99.92,
    latencyMs: 184,
    errorRatePercent: 0.08,
    description: 'Hybrid AIOps correlation engine across on-prem relays & cloud p95 184ms',
    activeAlerts: 1,
    lastChecked: 'Just now',
    cloudService: 'Hybrid AIOps Engine',
    environmentCoverage: 'Hybrid'
  }
];

export const INITIAL_KPIS: KpiMetricItem[] = [
  {
    id: 'kpi-ec2-health',
    title: 'Hybrid Compute Fleet',
    value: '112 / 118 Healthy',
    subLabel: 'On-Prem: 65 ESXi & Bare-Metal • Cloud: 53 EC2/AKS/GKE',
    targetLabel: '6 degraded nodes across 2 sites',
    progressPercent: 95,
    icon: 'server',
    assignedStaff: [ENGINEERS_POOL.alex, ENGINEERS_POOL.dev],
    overflowCount: 2,
    targetModule: 'observability',
    trendLabel: 'NYC-DC1: 1 ESXi • AWS: 5 EC2',
    secondaryInfo: '65 On-Prem, 53 Public Cloud',
    breakdown: { onPrem: 65, publicCloud: 53, cpuP95: '66%', statusAlerts: 6 }
  },
  {
    id: 'kpi-app-errors',
    title: 'Application Error Rate',
    value: '0.82%',
    subLabel: 'HTTP 5xx: 0.14% • HTTP 4xx: 0.68%',
    targetLabel: '↓ 24% vs previous hour',
    progressPercent: 88,
    icon: 'activity',
    assignedStaff: [ENGINEERS_POOL.sarah, ENGINEERS_POOL.dev],
    overflowCount: 3,
    targetModule: 'observability',
    trendLabel: '4,820 req/min (Hybrid Ingress)',
    secondaryInfo: 'Target < 1.0%',
    breakdown: { http5xx: '0.14%', http4xx: '0.68%', reqPerMin: 4820 }
  },
  {
    id: 'kpi-api-latency',
    title: 'Hybrid API p95 Latency',
    value: '184 ms',
    subLabel: 'On-Prem DC: 34 ms • Cloud Edge: 184 ms • p99: 310 ms',
    targetLabel: 'Target < 250 ms (Passing)',
    progressPercent: 74,
    icon: 'clock',
    assignedStaff: [ENGINEERS_POOL.dev, ENGINEERS_POOL.sarah],
    overflowCount: 1,
    targetModule: 'observability',
    trendLabel: 'Request rate: 5.2k req/s',
    secondaryInfo: 'Target: < 250 ms',
    breakdown: { onPremP95: '34ms', cloudP95: '184ms', p99: '310ms' }
  },
  {
    id: 'kpi-rds-health',
    title: 'Database & SAN Health',
    value: '98.7% Healthy',
    subLabel: 'AWS RDS: 94% conn • NetApp SAN LD4: 1.9ms latency',
    targetLabel: '2 saturation alerts (1 On-Prem, 1 Cloud)',
    progressPercent: 94,
    icon: 'database',
    assignedStaff: [ENGINEERS_POOL.sarah, ENGINEERS_POOL.alex],
    overflowCount: 2,
    targetModule: 'correlation',
    trendLabel: 'payments-rds & san-lun-04',
    secondaryInfo: 'Write Latency: 2.8ms',
    breakdown: { cpu: '72%', connections: '470/500', alerts: 2 }
  },
  {
    id: 'kpi-open-incidents',
    title: 'Active Incidents',
    value: '3 Active',
    subLabel: '1 Critical • 1 Warning • 1 Info',
    targetLabel: 'Fleet Target: < 5',
    progressPercent: 60,
    icon: 'alert-triangle',
    assignedStaff: [ENGINEERS_POOL.elena, ENGINEERS_POOL.marcus],
    overflowCount: 3,
    targetModule: 'correlation',
    trendLabel: '1 Critical: INC-1042',
    secondaryInfo: '1 Critical, 1 Warning, 1 Info',
    breakdown: { critical: 1, warning: 1, info: 1 }
  },
  {
    id: 'kpi-auto-remediations',
    title: 'Auto-Healed Today',
    value: '38',
    subLabel: '92.5% autonomous resolution • MTTR: 42 sec',
    targetLabel: 'MTTR: 42 sec (-38 min vs human)',
    progressPercent: 93,
    icon: 'zap',
    assignedStaff: [ENGINEERS_POOL.maya, ENGINEERS_POOL.dev, ENGINEERS_POOL.sarah],
    overflowCount: 4,
    targetModule: 'remediation',
    trendLabel: '14.8 hrs engineering time saved',
    secondaryInfo: 'Target: > 90% autonomous',
    breakdown: { healed: 38, successRate: '92.5%', mttr: '42s' }
  }
].map((item) => ({ ...item, isSeeded: true })) as KpiMetricItem[];

export const INITIAL_INCIDENTS: IncidentRecord[] = [
  {
    id: 'INC-1042',
    title: 'RDS DatabaseConnections Exceeded 90% Limit & Latency Cascade',
    service: 'payments-prod-rds',
    cluster: 'aws-us-east-1-vpc-prod',
    layer: 'Application & Middleware',
    severity: 'critical',
    status: 'auto_healing',
    assignedEngineer: ENGINEERS_POOL.sarah,
    detectedAt: '2026-09-09T15:18:00Z',
    detectedTimeRelative: '3m ago',
    detectedTimestamp: Date.now() - 180000,
    healProgress: 92,
    actionTaken: 'Healix Agent loaded SOP: AWS RDS Connection Recovery & scaling connection pool',
    rootCauseCandidate: 'RDS DatabaseConnections exceeded 90% (470/500). Application connection pool exhausted.',
    remediationPlan: 'Execute Skill: Check RDS Connections -> Drain Leaked Connections -> Expand PgBouncer pool',
    riskLevel: 'medium',
    timeSaved: '42m MTTR saved',
    mttrSavedSeconds: 2520,
    tenantId: 'tenant-global-fintech',
    environment: 'public_cloud',
    siteLabel: 'AWS us-east-1',
    awsService: 'RDS',
    awsMetrics: {
      DatabaseConnections: 470,
      ConnectionLimit: 500,
      ALBTargetResponseTime: '1.84s',
      HTTP5xxRate: '4.2%'
    }
  },
  {
    id: 'INC-1047',
    title: 'VMware ESXi Host Memory Ballooning (89%) on Core Trading Rack',
    service: 'esxi-ny4-rack04-host02',
    cluster: 'nyc-dc1-vsphere-prod',
    layer: 'Compute',
    severity: 'critical',
    status: 'auto_healing',
    assignedEngineer: ENGINEERS_POOL.alex,
    detectedAt: '2026-09-09T15:16:00Z',
    detectedTimeRelative: '5m ago',
    detectedTimestamp: Date.now() - 300000,
    healProgress: 78,
    actionTaken: 'Outbound Edge Relay executing DRS vMotion rebalance of 4 non-critical VMs to host05',
    rootCauseCandidate: 'ESXi memory balloon driver active (89% host RAM) following risk-engine batch surge.',
    remediationPlan: 'Execute On-Prem SOP: vCenter DRS Live vMotion Rebalance & NUMA Pin Verification',
    riskLevel: 'medium',
    timeSaved: '46m MTTR saved',
    mttrSavedSeconds: 2760,
    tenantId: 'tenant-global-fintech',
    environment: 'on_prem',
    siteLabel: 'NYC-DC1 On-Prem',
    awsService: 'VMware ESXi',
    awsMetrics: {
      MemoryBalloonPct: '89%',
      ActiveVMs: 34,
      DatastoreLatencyMs: '6.4ms'
    }
  },
  {
    id: 'INC-1048',
    title: 'Cisco Nexus BGP Flap on On-Prem ↔ AWS DirectConnect Interconnect',
    service: 'nx9k-core-edge-01',
    cluster: 'nyc-dc1-directconnect-dx1',
    layer: 'Network',
    severity: 'critical',
    status: 'pending_approval',
    assignedEngineer: ENGINEERS_POOL.marcus,
    detectedAt: '2026-09-09T15:13:00Z',
    detectedTimeRelative: '8m ago',
    detectedTimestamp: Date.now() - 480000,
    healProgress: 25,
    actionTaken: 'Detected 3 BGP session resets on DX-VIF-1; secondary Equinix DirectConnect link verified healthy',
    rootCauseCandidate: 'Optical transceiver Rx power degradation (-14.8 dBm) on Port Ethernet1/48 causing BGP hold-timer expiry.',
    remediationPlan: 'Shift BGP local-preference to secondary DirectConnect circuit (DX-VIF-2) & drain primary port',
    riskLevel: 'high',
    timeSaved: '52m MTTR saved',
    mttrSavedSeconds: 3120,
    tenantId: 'tenant-global-fintech',
    environment: 'on_prem',
    siteLabel: 'NYC-DC1 ↔ AWS DX',
    awsService: 'Cisco Nexus',
    awsMetrics: {
      BGPFlaps15m: 3,
      OpticalRxDbm: '-14.8 dBm',
      PacketLossPct: '1.9%'
    }
  },
  {
    id: 'INC-1043',
    title: 'EC2 CPUUtilization Sustained Above 90% for 10 Minutes',
    service: 'payments-api-prod',
    cluster: 'aws-us-east-1-asg-payment',
    layer: 'Compute',
    severity: 'warning',
    status: 'investigating',
    assignedEngineer: ENGINEERS_POOL.alex,
    detectedAt: '2026-09-09T15:10:00Z',
    detectedTimeRelative: '11m ago',
    detectedTimestamp: Date.now() - 660000,
    healProgress: 45,
    actionTaken: 'Auto-scaling group warm-pool activation initiated via Healix Agent',
    rootCauseCandidate: 'EC2 CPUUtilization sustained > 90%. API response latency increased by 42%.',
    remediationPlan: 'Scale ASG desired capacity from 6 to 10 instances; re-balance ALB target group',
    riskLevel: 'low',
    timeSaved: '28m MTTR saved',
    mttrSavedSeconds: 1680,
    tenantId: 'tenant-global-fintech',
    environment: 'public_cloud',
    siteLabel: 'AWS us-east-1',
    awsService: 'EC2',
    awsMetrics: {
      CPUUtilization: '92.4%',
      LatencyIncrease: '+42%',
      StatusCheckFailed: 0
    }
  },
  {
    id: 'INC-1049',
    title: 'NetApp ONTAP SAN LUN-04 Read Latency Spike on On-Prem Ledger DB',
    service: 'netapp-ontap-ld4-agg01',
    cluster: 'ld4-colo-san-fabric',
    layer: 'Operating System',
    severity: 'warning',
    status: 'healed',
    assignedEngineer: ENGINEERS_POOL.elena,
    detectedAt: '2026-09-09T14:52:00Z',
    detectedTimeRelative: '29m ago',
    detectedTimestamp: Date.now() - 1740000,
    healProgress: 100,
    actionTaken: 'Applied ONTAP QoS adaptive floor on ledger LUN & paused competing snapshot mirror',
    rootCauseCandidate: 'Unscheduled NetApp SnapMirror backup saturated FC HBA queue depth on Aggregate 01.',
    remediationPlan: 'Throttle SnapMirror throughput policy to 180 MB/s and verify LUN p95 latency < 2.5ms',
    riskLevel: 'low',
    timeSaved: '44m MTTR saved',
    mttrSavedSeconds: 2640,
    tenantId: 'tenant-global-fintech',
    environment: 'on_prem',
    siteLabel: 'London LD4 Colo',
    awsService: 'NetApp SAN',
    awsMetrics: {
      ReadLatencyMs: '18.6ms',
      QueueDepth: 96,
      IOPS: 24800
    }
  },
  {
    id: 'INC-1044',
    title: 'ALB UnHealthyHostCount Increased from 0 → 4 with 5xx Spike',
    service: 'payments-public-alb',
    cluster: 'aws-us-east-1-alb-tg',
    layer: 'Network',
    severity: 'critical',
    status: 'pending_approval',
    assignedEngineer: ENGINEERS_POOL.dev,
    detectedAt: '2026-09-09T15:14:00Z',
    detectedTimeRelative: '7m ago',
    detectedTimestamp: Date.now() - 420000,
    healProgress: 20,
    actionTaken: 'Target group unhealthy targets isolated; health check grace period verified',
    rootCauseCandidate: 'UnHealthyHostCount increased to 4. HTTP 5xx increased by 31%, TargetResponseTime 1.8s.',
    remediationPlan: 'Deregister unhealthy instances, trigger rolling EC2 instance refresh',
    riskLevel: 'high',
    timeSaved: '35m MTTR saved',
    mttrSavedSeconds: 2100,
    tenantId: 'tenant-global-fintech',
    environment: 'public_cloud',
    siteLabel: 'AWS us-east-1',
    awsService: 'ALB',
    awsMetrics: {
      UnHealthyHostCount: 4,
      HTTP5xxIncrease: '+31%',
      TargetResponseTime: '1.80s'
    }
  },
  {
    id: 'INC-1045',
    title: 'Lambda Throttles Exceeded Baseline on payment-authorizer',
    service: 'payment-authorizer',
    cluster: 'aws-us-east-1-lambda',
    layer: 'Application & Middleware',
    severity: 'warning',
    status: 'healed',
    assignedEngineer: ENGINEERS_POOL.elena,
    detectedAt: '2026-09-09T14:45:00Z',
    detectedTimeRelative: '36m ago',
    detectedTimestamp: Date.now() - 2160000,
    healProgress: 100,
    actionTaken: 'Dynamically adjusted reserved concurrency to 450; throttles dropped to 0',
    rootCauseCandidate: 'Lambda ConcurrentExecutions approached account limit, triggering invocation throttling.',
    remediationPlan: 'Allocate reserved concurrency from batch processing pool',
    riskLevel: 'medium',
    timeSaved: '50m MTTR saved',
    mttrSavedSeconds: 3000,
    tenantId: 'tenant-global-fintech',
    environment: 'public_cloud',
    siteLabel: 'AWS us-east-1',
    awsService: 'Lambda',
    awsMetrics: {
      Throttles: 142,
      ConcurrentExecutions: 940,
      AccountLimit: 1000
    }
  },
  {
    id: 'INC-1046',
    title: 'Bare-Metal RHEL 9 /var/lib/pgsql Volume Below 12% Free Capacity',
    service: 'bm-db-primary-01.ny4',
    cluster: 'nyc-dc1-baremetal-db',
    layer: 'Operating System',
    severity: 'warning',
    status: 'healed',
    assignedEngineer: ENGINEERS_POOL.marcus,
    detectedAt: '2026-09-09T14:20:00Z',
    detectedTimeRelative: '1h ago',
    detectedTimestamp: Date.now() - 3600000,
    healProgress: 100,
    actionTaken: 'Executed On-Prem LVM lvextend +250GiB & xfs_growfs online via signed edge relay',
    rootCauseCandidate: 'WAL archive surge filled bare-metal LVM logical volume to 89% capacity.',
    remediationPlan: 'Extend LVM logical volume online & archive WAL segments to S3 Glacier',
    riskLevel: 'low',
    timeSaved: '60m MTTR saved',
    mttrSavedSeconds: 3600,
    tenantId: 'tenant-global-fintech',
    environment: 'on_prem',
    siteLabel: 'NYC-DC1 Bare-Metal',
    awsService: 'Bare-Metal Linux',
    awsMetrics: {
      VolumeUtilization: '89.2%',
      FreeStorageSpace: '54 GB',
      IOPS: 14200
    }
  }
].map((item) => ({ ...item, isSeeded: true })) as IncidentRecord[];

/**
 * Seeds overview collections (kpis, system_health, incidents) once per tenant via persistent sentinel.
 */
export async function ensureOverviewSeeded(tenantId: string = 'tenant-global-fintech'): Promise<boolean> {
  if (!auth?.currentUser || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'overview', async () => {
    await seedTenantCollectionIfEmpty(
      'kpis',
      tenantId,
      INITIAL_KPIS.map((k) => ({ ...k, tenantId })),
      (k) => k.id
    );
    await seedTenantCollectionIfEmpty(
      'system_health',
      tenantId,
      INITIAL_SYSTEM_LAYERS.map((l) => ({ ...l, tenantId })),
      (l) => l.id
    );
    await seedTenantCollectionIfEmpty(
      'incidents',
      tenantId,
      INITIAL_INCIDENTS.map((inc) => ({ ...inc, tenantId })),
      (inc) => inc.id
    );
  });
}

export async function initializeOverviewData(tenantId: string = 'tenant-global-fintech') {
  return ensureOverviewSeeded(tenantId);
}

export function subscribeOverviewData(
  tenantId: string,
  callbacks: {
    onIncidents?: (incidents: IncidentRecord[]) => void;
    onSystemLayers?: (layers: SystemLayerHealth[]) => void;
    onKpis?: (kpis: KpiMetricItem[]) => void;
  }
): () => void {
  if (!auth?.currentUser || !db || !tenantId) {
    return () => {};
  }

  let unsubInc: (() => void) | undefined;
  let unsubLayers: (() => void) | undefined;
  let unsubKpis: (() => void) | undefined;

  if (callbacks.onIncidents) {
    const q = query(
      collection(db, 'incidents'),
      where('tenantId', '==', tenantId),
      limit(50)
    );
    unsubInc = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => d.data() as IncidentRecord)
          .sort((a, b) => (b.detectedTimestamp || 0) - (a.detectedTimestamp || 0));
        callbacks.onIncidents?.(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'incidents')
    );
  }

  if (callbacks.onSystemLayers) {
    const q = query(
      collection(db, 'system_health'),
      where('tenantId', '==', tenantId),
      limit(20)
    );
    unsubLayers = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as SystemLayerHealth);
        if (list.length > 0) callbacks.onSystemLayers?.(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'system_health')
    );
  }

  if (callbacks.onKpis) {
    const q = query(
      collection(db, 'kpis'),
      where('tenantId', '==', tenantId),
      limit(20)
    );
    unsubKpis = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as KpiMetricItem);
        if (list.length > 0) callbacks.onKpis?.(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'kpis')
    );
  }

  return () => {
    if (unsubInc) unsubInc();
    if (unsubLayers) unsubLayers();
    if (unsubKpis) unsubKpis();
  };
}

export interface AtomicIncidentApprovalResult {
  ok: boolean;
  conflict?: boolean;
  actedBy?: string;
  currentStatus?: string;
  message?: string;
}

const INCIDENT_APPROVAL_LEDGER_KEY = 'healix_actioned_incidents_v1';

/**
 * Approve High-Risk Incident atomically in Firestore (and localStorage ONLY when signed out).
 */
export async function approveIncidentRemediation(
  incidentId: string,
  actorName: string = 'Approver',
  tenantId: string = 'tenant-global-fintech'
): Promise<AtomicIncidentApprovalResult> {
  if (!auth?.currentUser) {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(INCIDENT_APPROVAL_LEDGER_KEY);
        const ledger: Record<string, { status: string; actedBy: string }> = raw ? JSON.parse(raw) : {};
        const existing = ledger[incidentId];
        if (existing && existing.status !== 'pending_approval') {
          return {
            ok: false,
            conflict: true,
            actedBy: existing.actedBy,
            currentStatus: existing.status,
            message: `This item was already ${existing.status.replace(/_/g, ' ')} by ${existing.actedBy}.`,
          };
        }
        ledger[incidentId] = { status: 'healed', actedBy: actorName };
        window.localStorage.setItem(INCIDENT_APPROVAL_LEDGER_KEY, JSON.stringify(ledger));
      } catch {
        // Ignore quota errors
      }
    }
    return { ok: true };
  }

  const docId = scopedDocId(tenantId, incidentId);
  try {
    const incRef = doc(db, 'incidents', docId);
    const cleaned = cleanFirestoreData({
      id: incidentId,
      tenantId,
      status: 'healed',
      healProgress: 100,
      actionTaken: `High-risk remediation approved by ${actorName} and executed with zero packet drop.`,
      timeSaved: '35m MTTR saved',
      approvedByName: actorName,
      approvedAt: new Date().toISOString(),
      resolvedTimestamp: Date.now(),
      resolvedAt: new Date().toISOString(),
    });

    const res = await runTransaction(db, async (tx) => {
      const snap = await tx.get(incRef);
      if (snap.exists()) {
        const data = snap.data() as Record<string, any>;
        if (data.status && data.status !== 'pending_approval') {
          const actedBy = data.approvedByName || data.assignedEngineer?.name || 'another operator';
          return {
            ok: false,
            conflict: true,
            actedBy,
            currentStatus: data.status,
            message: `This item was already ${String(data.status).replace(/_/g, ' ')} by ${actedBy}.`,
          } as AtomicIncidentApprovalResult;
        }
        tx.update(incRef, cleaned);
      } else {
        tx.set(incRef, cleaned, { merge: true });
      }
      return { ok: true } as AtomicIncidentApprovalResult;
    });

    return res;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `incidents/${docId}`);
    return {
      ok: false,
      conflict: false,
      message: 'Failed to approve incident due to a network or transaction error. Please retry.',
    };
  }
}
