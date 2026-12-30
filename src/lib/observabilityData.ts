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
  updateDoc,
  deleteDoc,
  cleanFirestoreData
} from './firebase';
import { 
  ObservabilityLayer,
  ObservabilityConnector,
  MetricTelemetry,
  ConnectorProvider,
  ConnectorCategory,
  ConnectorStatus,
  UserRole
} from '../types';
import { handleFirestoreError, OperationType } from './overviewData';
import { ensureTenantDomainSeeded, scopedDocId, seedTenantCollectionIfEmpty } from './firestoreSeed';

const obsConnectorsMemoryCache = new Map<string, ObservabilityConnector[]>();
const obsMetricsMemoryCache = new Map<string, MetricTelemetry[]>();

export const OBSERVABILITY_LAYERS: {
  id: ObservabilityLayer;
  title: string;
  shortDesc: string;
  icon: string;
}[] = [
  {
    id: 'Compute',
    title: 'Compute & Virtualization',
    shortDesc: 'VMware ESXi hosts, Bare-Metal RHEL/Ubuntu racks, OpenShift, EC2, AKS & GKE',
    icon: 'server'
  },
  {
    id: 'Database',
    title: 'Database & Data Tier',
    shortDesc: 'On-prem PostgreSQL/Oracle racks, AWS RDS Aurora, PgBouncer & ElastiCache',
    icon: 'database'
  },
  {
    id: 'Networking',
    title: 'Networking & Edge',
    shortDesc: 'Cisco Nexus BGP switches, DirectConnect/ExpressRoute, AWS VPC, ALB & F5 BIG-IP',
    icon: 'network'
  },
  {
    id: 'Storage',
    title: 'Storage & SAN',
    shortDesc: 'NetApp ONTAP Fibre Channel LUNs, Ceph, EBS gp3 volumes, EFS & S3 tiers',
    icon: 'hard-drive'
  },
  {
    id: 'Application',
    title: 'Application & Middleware',
    shortDesc: 'On-prem Java/.NET microservices, OpenShift ingress, API Gateway & CloudFront',
    icon: 'layers'
  },
  {
    id: 'AI/LLM Workloads',
    title: 'AI / LLM Workloads',
    shortDesc: 'On-prem NVIDIA H100 vLLM clusters, Amazon Bedrock, token latency & guardrails',
    icon: 'bot'
  }
];

export const CONNECTOR_CATALOG: {
  provider: ConnectorProvider;
  category: ConnectorCategory;
  description: string;
  defaultPort: number;
  recommendedLayers: ObservabilityLayer[];
  icon: string;
}[] = [
  // Cloud-Native
  {
    provider: 'AWS CloudWatch',
    category: 'cloud_native',
    description: 'Amazon Web Services CloudWatch metrics, alarms, VPC flow logs, and Container Insights',
    defaultPort: 443,
    recommendedLayers: ['Compute', 'Database', 'Networking', 'Storage', 'Application'],
    icon: 'aws'
  },
  {
    provider: 'Azure Monitor',
    category: 'cloud_native',
    description: 'Microsoft Azure Monitor, Log Analytics workspace, AKS & ExpressRoute telemetry',
    defaultPort: 443,
    recommendedLayers: ['Compute', 'Database', 'Networking', 'Application'],
    icon: 'azure'
  },
  {
    provider: 'GCP Operations',
    category: 'cloud_native',
    description: 'Google Cloud Operations suite, GKE metrics, and Cloud Trace for multi-cloud',
    defaultPort: 443,
    recommendedLayers: ['Compute', 'Application', 'AI/LLM Workloads'],
    icon: 'gcp'
  },

  // On-Premises & Private Data Center
  {
    provider: 'VMware vCenter',
    category: 'on_prem',
    description: 'VMware vSphere / ESXi host memory ballooning, DRS vMotion, and datastore telemetry via outbound relay',
    defaultPort: 443,
    recommendedLayers: ['Compute', 'Storage', 'Networking'],
    icon: 'vmware'
  },
  {
    provider: 'Bare-Metal eBPF Agent',
    category: 'on_prem',
    description: 'Lightweight outbound-only eBPF daemon for RHEL/Ubuntu bare-metal servers, IPMI/iDRAC & GPU racks',
    defaultPort: 4317,
    recommendedLayers: ['Compute', 'Database', 'Storage', 'AI/LLM Workloads'],
    icon: 'server'
  },
  {
    provider: 'Red Hat OpenShift',
    category: 'on_prem',
    description: 'On-premises OpenShift & bare-metal Kubernetes control plane, etcd, and pod metrics',
    defaultPort: 6443,
    recommendedLayers: ['Compute', 'Application', 'AI/LLM Workloads'],
    icon: 'openshift'
  },
  {
    provider: 'SNMPv3 / Cisco Nexus',
    category: 'on_prem',
    description: 'SNMPv3 & streaming gNMI telemetry for Cisco Nexus core switches, F5 BIG-IP & BGP DirectConnect links',
    defaultPort: 161,
    recommendedLayers: ['Networking'],
    icon: 'network'
  },
  {
    provider: 'NetApp / SAN Telemetry',
    category: 'on_prem',
    description: 'NetApp ONTAP, Pure Storage & Fibre Channel SAN LUN latency, IOPS, and SnapMirror queue metrics',
    defaultPort: 443,
    recommendedLayers: ['Storage', 'Database'],
    icon: 'hard-drive'
  },

  // Third-party / Hybrid
  {
    provider: 'OpenTelemetry',
    category: 'third_party',
    description: 'Hybrid OpenTelemetry / ADOT daemon collector for traces, metrics, and eBPF logs',
    defaultPort: 4317,
    recommendedLayers: ['Compute', 'Networking', 'Application', 'AI/LLM Workloads'],
    icon: 'opentelemetry'
  },
  {
    provider: 'Prometheus',
    category: 'third_party',
    description: 'Self-hosted on-prem Prometheus, Thanos, and Amazon Managed Prometheus ingestion',
    defaultPort: 9090,
    recommendedLayers: ['Compute', 'Database', 'Application'],
    icon: 'prometheus'
  },
  {
    provider: 'Zabbix',
    category: 'third_party',
    description: 'Enterprise on-premises Zabbix server & proxy polling for hardware, SNMP, and legacy hosts',
    defaultPort: 10051,
    recommendedLayers: ['Compute', 'Networking', 'Storage', 'Database'],
    icon: 'zabbix'
  },
  {
    provider: 'Datadog',
    category: 'third_party',
    description: 'Unified hybrid observability, APM, synthetic checks, and cloud/on-prem host agents',
    defaultPort: 443,
    recommendedLayers: ['Compute', 'Networking', 'Database', 'Application'],
    icon: 'datadog'
  },
  {
    provider: 'Wazuh',
    category: 'third_party',
    description: 'Host-level security monitoring, bare-metal FIM, CloudTrail event auditing & compliance',
    defaultPort: 55000,
    recommendedLayers: ['Compute', 'AI/LLM Workloads'],
    icon: 'wazuh'
  }
];

export const INITIAL_CONNECTORS: ObservabilityConnector[] = [
  // 1. Compute & Virtualization (On-Prem + Cloud)
  {
    id: 'conn-comp-vcenter-ny4',
    name: 'VMware vCenter Cluster (NYC-DC1 ESXi 8.0)',
    provider: 'VMware vCenter',
    category: 'on_prem',
    environment: 'on_prem',
    siteLabel: 'NYC-DC1 On-Prem',
    layer: 'Compute',
    status: 'connected',
    endpoint: 'wss://relay.healix.internal -> vcenter-ny4.corp.local:443',
    authType: 'agent_daemon',
    metricsCount: 74,
    latencyMs: 14,
    lastSync: 'Just now',
    tenantId: 'tenant-global-fintech',
    sampleMetrics: ['esxi_mem_balloon_pct', 'vm_cpu_ready_ms', 'drs_vmotion_events']
  },
  {
    id: 'conn-comp-aws-cw',
    name: 'AWS CloudWatch Compute (EC2 & ECS)',
    provider: 'AWS CloudWatch',
    category: 'cloud_native',
    environment: 'public_cloud',
    siteLabel: 'AWS us-east-1',
    layer: 'Compute',
    status: 'connected',
    endpoint: 'https://monitoring.us-east-1.amazonaws.com',
    authType: 'iam_role',
    metricsCount: 64,
    latencyMs: 38,
    lastSync: '15s ago',
    tenantId: 'tenant-global-fintech',
    sampleMetrics: ['CPUUtilization', 'StatusCheckFailed', 'EBSByteBalance%']
  },
  {
    id: 'conn-comp-adot-eks',
    name: 'OpenTelemetry Hybrid Collector (EKS + Bare-Metal)',
    provider: 'OpenTelemetry',
    category: 'third_party',
    environment: 'public_cloud',
    siteLabel: 'AWS / Azure Multi-Cloud',
    layer: 'Compute',
    status: 'connected',
    endpoint: 'otel-gateway.hybrid.internal:4317',
    authType: 'agent_daemon',
    metricsCount: 52,
    latencyMs: 9,
    lastSync: 'Just now',
    tenantId: 'tenant-global-fintech',
    sampleMetrics: ['container_cpu_utilization', 'pod_health_ratio', 'k8s_restart_events']
  },

  // 2. Database & Data Tier (On-Prem + Cloud)
  {
    id: 'conn-db-rds-insights',
    name: 'AWS RDS Performance Insights (Aurora & Postgres)',
    provider: 'AWS CloudWatch',
    category: 'cloud_native',
    environment: 'public_cloud',
    siteLabel: 'AWS us-east-1',
    layer: 'Database',
    status: 'connected',
    endpoint: 'https://rds.us-east-1.amazonaws.com',
    authType: 'iam_role',
    metricsCount: 38,
    latencyMs: 42,
    lastSync: '30s ago',
    tenantId: 'tenant-global-fintech',
    sampleMetrics: ['DatabaseConnections', 'FreeStorageSpace', 'ReadLatency', 'DBLoad']
  },
  {
    id: 'conn-db-baremetal-pg',
    name: 'Bare-Metal RHEL 9 PostgreSQL Primary (eBPF Relay)',
    provider: 'Bare-Metal eBPF Agent',
    category: 'on_prem',
    environment: 'on_prem',
    siteLabel: 'NYC-DC1 Bare-Metal',
    layer: 'Database',
    status: 'connected',
    endpoint: 'edge-relay-ny4.corp.local:4317 (Outbound TLS)',
    authType: 'agent_daemon',
    metricsCount: 41,
    latencyMs: 11,
    lastSync: '10s ago',
    tenantId: 'tenant-global-fintech',
    sampleMetrics: ['pg_stat_activity_idle_tx', 'lvm_vg_free_pct', 'wal_archive_lag_sec']
  },

  // 3. Networking & Edge (On-Prem + Cloud)
  {
    id: 'conn-net-cisco-nexus',
    name: 'Cisco Nexus 9K & DirectConnect BGP (SNMPv3/gNMI)',
    provider: 'SNMPv3 / Cisco Nexus',
    category: 'on_prem',
    environment: 'on_prem',
    siteLabel: 'NYC-DC1 ↔ AWS DX',
    layer: 'Networking',
    status: 'connected',
    endpoint: 'gnmi-relay-ny4.corp.local:57400',
    authType: 'agent_daemon',
    metricsCount: 58,
    latencyMs: 7,
    lastSync: '5s ago',
    tenantId: 'tenant-global-fintech',
    sampleMetrics: ['bgp_peer_flaps_15m', 'sfp_optical_rx_dbm', 'dx_vif_packet_loss']
  },
  {
    id: 'conn-net-alb-vpc',
    name: 'AWS ALB & VPC Flow Logs Collector',
    provider: 'AWS CloudWatch',
    category: 'cloud_native',
    environment: 'public_cloud',
    siteLabel: 'AWS us-east-1',
    layer: 'Networking',
    status: 'connected',
    endpoint: 'https://monitoring.us-east-1.amazonaws.com',
    authType: 'iam_role',
    metricsCount: 44,
    latencyMs: 40,
    lastSync: '10s ago',
    tenantId: 'tenant-global-fintech',
    sampleMetrics: ['TargetResponseTime', 'HTTPCode_Target_5XX_Count', 'NATGatewayBytes']
  },

  // 4. Storage & SAN (On-Prem + Cloud)
  {
    id: 'conn-storage-netapp-ld4',
    name: 'NetApp ONTAP 9.14 SAN Fabric (London LD4 Colo)',
    provider: 'NetApp / SAN Telemetry',
    category: 'on_prem',
    environment: 'on_prem',
    siteLabel: 'London LD4 Colo',
    layer: 'Storage',
    status: 'connected',
    endpoint: 'https://ontap-ld4.corp.local/api/storage (Edge Relay)',
    authType: 'agent_daemon',
    metricsCount: 36,
    latencyMs: 16,
    lastSync: '20s ago',
    tenantId: 'tenant-global-fintech',
    sampleMetrics: ['lun_read_latency_ms', 'fc_hba_queue_depth', 'snapmirror_lag_mb']
  },
  {
    id: 'conn-storage-s3-ebs',
    name: 'AWS CloudWatch Storage (S3 & EBS gp3)',
    provider: 'AWS CloudWatch',
    category: 'cloud_native',
    environment: 'public_cloud',
    siteLabel: 'AWS us-east-1',
    layer: 'Storage',
    status: 'connected',
    endpoint: 'https://monitoring.us-east-1.amazonaws.com',
    authType: 'iam_role',
    metricsCount: 24,
    latencyMs: 48,
    lastSync: '2m ago',
    tenantId: 'tenant-global-fintech',
    sampleMetrics: ['AllRequests', '4xxErrors', '5xxErrors', 'BytesDownloaded']
  },

  // 5. Application & Middleware (On-Prem + Cloud)
  {
    id: 'conn-app-openshift-dc1',
    name: 'Red Hat OpenShift 4.16 On-Prem Mesh',
    provider: 'Red Hat OpenShift',
    category: 'on_prem',
    environment: 'on_prem',
    siteLabel: 'Chicago-DC2 On-Prem',
    layer: 'Application',
    status: 'connected',
    endpoint: 'https://api.ocp-chi2.corp.local:6443 (Edge Relay)',
    authType: 'agent_daemon',
    metricsCount: 49,
    latencyMs: 13,
    lastSync: '15s ago',
    tenantId: 'tenant-global-fintech',
    sampleMetrics: ['ingress_http_5xx_rate', 'etcd_disk_wal_fsync_ms', 'pod_oomkill_total']
  },
  {
    id: 'conn-app-cw-logs',
    name: 'AWS CloudWatch Application Logs & API Gateway',
    provider: 'AWS CloudWatch',
    category: 'cloud_native',
    environment: 'public_cloud',
    siteLabel: 'AWS us-east-1',
    layer: 'Application',
    status: 'connected',
    endpoint: 'https://logs.us-east-1.amazonaws.com',
    authType: 'iam_role',
    metricsCount: 68,
    latencyMs: 35,
    lastSync: 'Just now',
    tenantId: 'tenant-global-fintech',
    sampleMetrics: ['Count', 'IntegrationLatency', '4XXError', '5XXError']
  },

  // 6. AI / LLM Workloads (On-Prem GPU + Public Cloud)
  {
    id: 'conn-ai-h100-onprem',
    name: 'On-Prem NVIDIA H100 vLLM Inference Rack (DCGM)',
    provider: 'Bare-Metal eBPF Agent',
    category: 'on_prem',
    environment: 'on_prem',
    siteLabel: 'NYC-DC1 GPU Cage',
    layer: 'AI/LLM Workloads',
    status: 'connected',
    endpoint: 'dcgm-exporter-gpu04.corp.local:9400',
    authType: 'agent_daemon',
    metricsCount: 34,
    latencyMs: 6,
    lastSync: 'Just now',
    tenantId: 'tenant-global-fintech',
    sampleMetrics: ['DCGM_FI_DEV_GPU_TEMP', 'vllm_kv_cache_usage_pct', 'nvlink_bandwidth_gbps']
  },
  {
    id: 'conn-ai-bedrock-mon',
    name: 'Amazon Bedrock & Azure OpenAI Guardrails',
    provider: 'AWS CloudWatch',
    category: 'cloud_native',
    environment: 'public_cloud',
    siteLabel: 'AWS / Azure Multi-Cloud',
    layer: 'AI/LLM Workloads',
    status: 'connected',
    endpoint: 'https://bedrock-runtime.us-east-1.amazonaws.com',
    authType: 'iam_role',
    metricsCount: 28,
    latencyMs: 46,
    lastSync: '20s ago',
    tenantId: 'tenant-global-fintech',
    sampleMetrics: ['Invocations', 'InferenceLatency', 'TokenCount', 'GuardrailInterventions']
  }
];

// Seeded realistic Time-Series Telemetry for AWS Metrics Explorer
export const INITIAL_METRICS_CATALOG: MetricTelemetry[] = [
  // RDS Database Connections (Ties directly into Incident INC-1042)
  {
    id: 'metric-rds-db-connections',
    name: 'aws.rds.database_connections',
    displayName: 'RDS Aurora PostgreSQL Database Connections',
    layer: 'Database',
    provider: 'AWS CloudWatch',
    unit: 'connections',
    currentValue: 492,
    formattedValue: '492 / 500 pool',
    changePercent: +38.5,
    status: 'critical',
    source: 'rds.us-east-1.amazonaws.com / prod-aurora-pg-cluster',
    description: 'Active client socket connections to Aurora PostgreSQL primary instance (max pool capacity 500)',
    tags: ['aws', 'rds', 'aurora', 'database', 'pgbouncer', 'pool_exhaustion'],
    history: [
      { timestamp: '21:30', value: 160, p95: 185, baseline: 140, threshold: 450 },
      { timestamp: '21:35', value: 195, p95: 220, baseline: 140, threshold: 450 },
      { timestamp: '21:40', value: 340, p95: 380, baseline: 140, threshold: 450 },
      { timestamp: '21:45', value: 465, p95: 485, baseline: 140, threshold: 450 },
      { timestamp: '21:50', value: 492, p95: 498, baseline: 140, threshold: 450 },
      { timestamp: '21:55', value: 488, p95: 495, baseline: 140, threshold: 450 },
      { timestamp: '22:00', value: 490, p95: 496, baseline: 140, threshold: 450 },
      { timestamp: '22:05', value: 492, p95: 497, baseline: 140, threshold: 450 }
    ]
  },

  // RDS Read Latency
  {
    id: 'metric-rds-read-latency',
    name: 'aws.rds.read_latency_ms',
    displayName: 'RDS Aurora Disk Read Latency (p99)',
    layer: 'Database',
    provider: 'AWS CloudWatch',
    unit: 'ms',
    currentValue: 142.5,
    formattedValue: '142.5 ms',
    changePercent: +114.2,
    status: 'warning',
    source: 'rds.us-east-1.amazonaws.com / prod-aurora-pg-cluster',
    description: 'Average response time for read I/O operations from cluster storage volumes',
    tags: ['aws', 'rds', 'latency', 'storage_io'],
    history: [
      { timestamp: '21:30', value: 12.0, p95: 18.0, baseline: 10.0, threshold: 30.0 },
      { timestamp: '21:35', value: 14.5, p95: 22.0, baseline: 10.0, threshold: 30.0 },
      { timestamp: '21:40', value: 68.0, p95: 95.0, baseline: 10.0, threshold: 30.0 },
      { timestamp: '21:45', value: 125.0, p95: 160.0, baseline: 10.0, threshold: 30.0 },
      { timestamp: '21:50', value: 148.0, p95: 185.0, baseline: 10.0, threshold: 30.0 },
      { timestamp: '21:55', value: 144.0, p95: 178.0, baseline: 10.0, threshold: 30.0 },
      { timestamp: '22:00', value: 140.0, p95: 172.0, baseline: 10.0, threshold: 30.0 },
      { timestamp: '22:05', value: 142.5, p95: 175.0, baseline: 10.0, threshold: 30.0 }
    ]
  },

  // ALB Target Response Time
  {
    id: 'metric-alb-target-response-time',
    name: 'aws.alb.target_response_time_ms',
    displayName: 'Application Load Balancer TargetResponseTime (p95)',
    layer: 'Networking',
    provider: 'AWS CloudWatch',
    unit: 'ms',
    currentValue: 820,
    formattedValue: '820 ms',
    changePercent: +320.0,
    status: 'critical',
    source: 'monitoring.us-east-1.amazonaws.com / alb/prod-ingress-alb',
    description: 'Elapsed time from when the load balancer sends a request to a target until it receives the first byte of response',
    tags: ['aws', 'alb', 'networking', 'latency', 'incident_correlated'],
    history: [
      { timestamp: '21:30', value: 45, p95: 75, baseline: 50, threshold: 250 },
      { timestamp: '21:35', value: 58, p95: 92, baseline: 50, threshold: 250 },
      { timestamp: '21:40', value: 290, p95: 410, baseline: 50, threshold: 250 },
      { timestamp: '21:45', value: 680, p95: 920, baseline: 50, threshold: 250 },
      { timestamp: '21:50', value: 850, p95: 1100, baseline: 50, threshold: 250 },
      { timestamp: '21:55', value: 835, p95: 1050, baseline: 50, threshold: 250 },
      { timestamp: '22:00', value: 810, p95: 990, baseline: 50, threshold: 250 },
      { timestamp: '22:05', value: 820, p95: 1020, baseline: 50, threshold: 250 }
    ]
  },

  // ALB 5XX Count
  {
    id: 'metric-alb-http-5xx',
    name: 'aws.alb.httpcode_target_5xx_count',
    displayName: 'ALB HTTPCode_Target_5XX_Count (Errors/min)',
    layer: 'Networking',
    provider: 'AWS CloudWatch',
    unit: 'err/min',
    currentValue: 142,
    formattedValue: '142 err/min',
    changePercent: +128.0,
    status: 'critical',
    source: 'monitoring.us-east-1.amazonaws.com / alb/prod-ingress-alb',
    description: 'Total number of HTTP 5XX server error codes generated by downstream backend targets',
    tags: ['aws', 'alb', '5xx', 'errors', 'http'],
    history: [
      { timestamp: '21:30', value: 0, p95: 1, baseline: 0, threshold: 10 },
      { timestamp: '21:35', value: 2, p95: 4, baseline: 0, threshold: 10 },
      { timestamp: '21:40', value: 45, p95: 68, baseline: 0, threshold: 10 },
      { timestamp: '21:45', value: 118, p95: 140, baseline: 0, threshold: 10 },
      { timestamp: '21:50', value: 154, p95: 172, baseline: 0, threshold: 10 },
      { timestamp: '21:55', value: 148, p95: 165, baseline: 0, threshold: 10 },
      { timestamp: '22:00', value: 138, p95: 150, baseline: 0, threshold: 10 },
      { timestamp: '22:05', value: 142, p95: 158, baseline: 0, threshold: 10 }
    ]
  },

  // EC2 CPU Utilization
  {
    id: 'metric-ec2-cpu-utilization',
    name: 'aws.ec2.cpu_utilization_pct',
    displayName: 'EC2 Cluster CPUUtilization (Auto Scaling Group)',
    layer: 'Compute',
    provider: 'AWS CloudWatch',
    unit: '%',
    currentValue: 64.2,
    formattedValue: '64.2%',
    changePercent: +6.4,
    status: 'normal',
    source: 'monitoring.us-east-1.amazonaws.com / asg/prod-payment-fleet',
    description: 'Percentage of allocated EC2 compute units currently in use across the Auto Scaling group',
    tags: ['aws', 'ec2', 'asg', 'cpu', 'compute'],
    history: [
      { timestamp: '21:30', value: 52.0, p95: 58.0, baseline: 50.0, threshold: 85.0 },
      { timestamp: '21:35', value: 55.4, p95: 61.2, baseline: 50.0, threshold: 85.0 },
      { timestamp: '21:40', value: 68.2, p95: 74.0, baseline: 50.0, threshold: 85.0 },
      { timestamp: '21:45', value: 72.1, p95: 79.5, baseline: 50.0, threshold: 85.0 },
      { timestamp: '21:50', value: 69.4, p95: 75.0, baseline: 50.0, threshold: 85.0 },
      { timestamp: '21:55', value: 66.0, p95: 71.0, baseline: 50.0, threshold: 85.0 },
      { timestamp: '22:00', value: 63.8, p95: 68.4, baseline: 50.0, threshold: 85.0 },
      { timestamp: '22:05', value: 64.2, p95: 70.1, baseline: 50.0, threshold: 85.0 }
    ]
  },

  // EC2 EBS Burst Balance
  {
    id: 'metric-ec2-ebs-burst-balance',
    name: 'aws.ec2.ebs_burst_balance_pct',
    displayName: 'EC2 EBS gp3 Burst Balance IOPS',
    layer: 'Storage',
    provider: 'AWS CloudWatch',
    unit: '%',
    currentValue: 91.5,
    formattedValue: '91.5%',
    changePercent: -2.1,
    status: 'normal',
    source: 'monitoring.us-east-1.amazonaws.com / vol-0f8a9bc41239',
    description: 'Percentage of I/O credits remaining in the burst bucket for attached gp3 storage volumes',
    tags: ['aws', 'ebs', 'storage', 'iops'],
    history: [
      { timestamp: '21:30', value: 98.0, p95: 99.0, baseline: 95.0, threshold: 20.0 },
      { timestamp: '21:35', value: 97.2, p95: 98.5, baseline: 95.0, threshold: 20.0 },
      { timestamp: '21:40', value: 94.0, p95: 96.0, baseline: 95.0, threshold: 20.0 },
      { timestamp: '21:45', value: 92.5, p95: 94.0, baseline: 95.0, threshold: 20.0 },
      { timestamp: '21:50', value: 91.8, p95: 93.2, baseline: 95.0, threshold: 20.0 },
      { timestamp: '21:55', value: 91.4, p95: 92.8, baseline: 95.0, threshold: 20.0 },
      { timestamp: '22:00', value: 91.6, p95: 93.0, baseline: 95.0, threshold: 20.0 },
      { timestamp: '22:05', value: 91.5, p95: 92.9, baseline: 95.0, threshold: 20.0 }
    ]
  },

  // EKS Worker Pod Health
  {
    id: 'metric-eks-pod-health',
    name: 'aws.eks.running_tasks_pod_health_pct',
    displayName: 'EKS Container Insights Pod Health Ratio',
    layer: 'Compute',
    provider: 'OpenTelemetry',
    unit: '%',
    currentValue: 99.4,
    formattedValue: '99.4%',
    changePercent: +0.2,
    status: 'normal',
    source: 'adot-collector.k8s.internal:4317 / cluster/prod-core-eks',
    description: 'Ratio of healthy running pods to desired replicas across Kubernetes deployment manifests',
    tags: ['aws', 'eks', 'k8s', 'containers', 'adot'],
    history: [
      { timestamp: '21:30', value: 99.1, p95: 100.0, baseline: 99.0, threshold: 95.0 },
      { timestamp: '21:35', value: 99.2, p95: 100.0, baseline: 99.0, threshold: 95.0 },
      { timestamp: '21:40', value: 98.5, p95: 99.5, baseline: 99.0, threshold: 95.0 },
      { timestamp: '21:45', value: 98.2, p95: 99.2, baseline: 99.0, threshold: 95.0 },
      { timestamp: '21:50', value: 98.9, p95: 99.8, baseline: 99.0, threshold: 95.0 },
      { timestamp: '21:55', value: 99.2, p95: 100.0, baseline: 99.0, threshold: 95.0 },
      { timestamp: '22:00', value: 99.4, p95: 100.0, baseline: 99.0, threshold: 95.0 },
      { timestamp: '22:05', value: 99.4, p95: 100.0, baseline: 99.0, threshold: 95.0 }
    ]
  },

  // Lambda Invocations & Duration
  {
    id: 'metric-lambda-duration',
    name: 'aws.lambda.duration_p99_ms',
    displayName: 'AWS Lambda Execution Duration (p99)',
    layer: 'Compute',
    provider: 'AWS CloudWatch',
    unit: 'ms',
    currentValue: 285,
    formattedValue: '285 ms',
    changePercent: -8.4,
    status: 'normal',
    source: 'monitoring.us-east-1.amazonaws.com / fn/settlement-handler',
    description: 'Serverless invocation runtime latency measured in milliseconds for async payment settlements',
    tags: ['aws', 'lambda', 'serverless', 'duration'],
    history: [
      { timestamp: '21:30', value: 320, p95: 410, baseline: 300, threshold: 1000 },
      { timestamp: '21:35', value: 312, p95: 395, baseline: 300, threshold: 1000 },
      { timestamp: '21:40', value: 345, p95: 440, baseline: 300, threshold: 1000 },
      { timestamp: '21:45', value: 360, p95: 465, baseline: 300, threshold: 1000 },
      { timestamp: '21:50', value: 310, p95: 390, baseline: 300, threshold: 1000 },
      { timestamp: '21:55', value: 295, p95: 370, baseline: 300, threshold: 1000 },
      { timestamp: '22:00', value: 288, p95: 365, baseline: 300, threshold: 1000 },
      { timestamp: '22:05', value: 285, p95: 360, baseline: 300, threshold: 1000 }
    ]
  },

  // API Gateway Latency
  {
    id: 'metric-apigw-integration-latency',
    name: 'aws.apigateway.integration_latency_ms',
    displayName: 'API Gateway IntegrationLatency (REST)',
    layer: 'Application',
    provider: 'AWS CloudWatch',
    unit: 'ms',
    currentValue: 310,
    formattedValue: '310 ms',
    changePercent: +12.0,
    status: 'normal',
    source: 'monitoring.us-east-1.amazonaws.com / api/v1-checkout-service',
    description: 'Time elapsed between API Gateway relaying request to backend and receiving full response',
    tags: ['aws', 'apigateway', 'api', 'rest', 'application'],
    history: [
      { timestamp: '21:30', value: 240, p95: 310, baseline: 220, threshold: 800 },
      { timestamp: '21:35', value: 255, p95: 325, baseline: 220, threshold: 800 },
      { timestamp: '21:40', value: 380, p95: 490, baseline: 220, threshold: 800 },
      { timestamp: '21:45', value: 420, p95: 540, baseline: 220, threshold: 800 },
      { timestamp: '21:50', value: 360, p95: 450, baseline: 220, threshold: 800 },
      { timestamp: '21:55', value: 325, p95: 410, baseline: 220, threshold: 800 },
      { timestamp: '22:00', value: 315, p95: 395, baseline: 220, threshold: 800 },
      { timestamp: '22:05', value: 310, p95: 390, baseline: 220, threshold: 800 }
    ]
  },

  // S3 Egress Bandwidth
  {
    id: 'metric-s3-egress-bandwidth',
    name: 'aws.s3.bytes_downloaded_gb',
    displayName: 'S3 Static Assets & Ledger Egress Bandwidth',
    layer: 'Storage',
    provider: 'AWS CloudWatch',
    unit: 'GB',
    currentValue: 148.2,
    formattedValue: '148.2 GB',
    changePercent: +15.2,
    status: 'normal',
    source: 'monitoring.us-east-1.amazonaws.com / bucket/prod-fintech-assets',
    description: 'Cumulative volume of bytes downloaded from S3 buckets across global client requests',
    tags: ['aws', 's3', 'storage', 'bandwidth', 'egress'],
    history: [
      { timestamp: '21:30', value: 120.0, p95: 135.0, baseline: 110.0, threshold: 500.0 },
      { timestamp: '21:35', value: 126.5, p95: 140.0, baseline: 110.0, threshold: 500.0 },
      { timestamp: '21:40', value: 142.0, p95: 158.0, baseline: 110.0, threshold: 500.0 },
      { timestamp: '21:45', value: 155.0, p95: 172.0, baseline: 110.0, threshold: 500.0 },
      { timestamp: '21:50', value: 151.0, p95: 168.0, baseline: 110.0, threshold: 500.0 },
      { timestamp: '21:55', value: 147.0, p95: 162.0, baseline: 110.0, threshold: 500.0 },
      { timestamp: '22:00', value: 148.0, p95: 163.0, baseline: 110.0, threshold: 500.0 },
      { timestamp: '22:05', value: 148.2, p95: 164.0, baseline: 110.0, threshold: 500.0 }
    ]
  },

  // Amazon Bedrock AI Latency
  {
    id: 'metric-bedrock-inference-latency',
    name: 'aws.bedrock.inference_latency_ms',
    displayName: 'Amazon Bedrock Model Latency (Claude 3.5 Sonnet)',
    layer: 'AI/LLM Workloads',
    provider: 'AWS CloudWatch',
    unit: 'ms',
    currentValue: 480,
    formattedValue: '480 ms',
    changePercent: -4.8,
    status: 'normal',
    source: 'bedrock-runtime.us-east-1.amazonaws.com / anthropic.claude-3-5-sonnet',
    description: 'Inference runtime latency for autonomous remediation reasoning through Amazon Bedrock',
    tags: ['aws', 'bedrock', 'ai', 'inference', 'llm'],
    history: [
      { timestamp: '21:30', value: 510, p95: 640, baseline: 490, threshold: 1500 },
      { timestamp: '21:35', value: 495, p95: 620, baseline: 490, threshold: 1500 },
      { timestamp: '21:40', value: 580, p95: 720, baseline: 490, threshold: 1500 },
      { timestamp: '21:45', value: 610, p95: 750, baseline: 490, threshold: 1500 },
      { timestamp: '21:50', value: 530, p95: 670, baseline: 490, threshold: 1500 },
      { timestamp: '21:55', value: 490, p95: 610, baseline: 490, threshold: 1500 },
      { timestamp: '22:00', value: 485, p95: 605, baseline: 490, threshold: 1500 },
      { timestamp: '22:05', value: 480, p95: 600, baseline: 490, threshold: 1500 }
    ]
  },

  // On-Premises VMware ESXi Host Memory Ballooning (NYC-DC1)
  {
    id: 'metric-esxi-memory-balloon',
    name: 'vmware.esxi.memory_balloon_pct',
    displayName: 'VMware ESXi Host Memory Ballooning (NYC-DC1 Rack 04)',
    layer: 'Compute',
    provider: 'VMware vCenter',
    environment: 'on_prem',
    siteLabel: 'NYC-DC1 On-Prem',
    unit: '%',
    currentValue: 89.0,
    formattedValue: '89.0%',
    changePercent: +18.4,
    status: 'critical',
    source: 'vcenter-ny4.corp.local / esxi-ny4-rack04-host02',
    description: 'Percentage of active guest RAM reclaimed by vmmemctl balloon driver during peak risk-engine batch runs',
    tags: ['on-prem', 'vmware', 'esxi', 'virtualization', 'nyc-dc1'],
    history: [
      { timestamp: '21:30', value: 54, p95: 58, baseline: 48, threshold: 80 },
      { timestamp: '21:35', value: 61, p95: 65, baseline: 48, threshold: 80 },
      { timestamp: '21:40', value: 69, p95: 73, baseline: 48, threshold: 80 },
      { timestamp: '21:45', value: 78, p95: 82, baseline: 48, threshold: 80 },
      { timestamp: '21:50', value: 84, p95: 87, baseline: 48, threshold: 80 },
      { timestamp: '21:55', value: 88, p95: 90, baseline: 48, threshold: 80 },
      { timestamp: '22:00', value: 91, p95: 93, baseline: 48, threshold: 80 },
      { timestamp: '22:05', value: 89, p95: 91, baseline: 48, threshold: 80 }
    ]
  },

  // On-Premises NetApp ONTAP SAN LUN Latency (London LD4)
  {
    id: 'metric-netapp-san-latency',
    name: 'netapp.ontap.lun_read_latency_ms',
    displayName: 'NetApp ONTAP SAN LUN-04 Read Latency (LD4 Colo)',
    layer: 'Storage',
    provider: 'NetApp / SAN Telemetry',
    environment: 'on_prem',
    siteLabel: 'London LD4 Colo',
    unit: 'ms',
    currentValue: 2.1,
    formattedValue: '2.1 ms',
    changePercent: -82.4,
    status: 'normal',
    source: 'ontap-ld4.corp.local / aggr01/lun-ledger-04',
    description: 'Fibre Channel SAN p95 read latency for on-premises core ledger datastore after automated QoS policy adjustment',
    tags: ['on-prem', 'netapp', 'san', 'storage', 'ld4'],
    history: [
      { timestamp: '21:30', value: 2.4, p95: 3.1, baseline: 2.2, threshold: 10.0 },
      { timestamp: '21:35', value: 8.6, p95: 11.2, baseline: 2.2, threshold: 10.0 },
      { timestamp: '21:40', value: 18.6, p95: 22.0, baseline: 2.2, threshold: 10.0 },
      { timestamp: '21:45', value: 14.2, p95: 17.5, baseline: 2.2, threshold: 10.0 },
      { timestamp: '21:50', value: 6.1, p95: 7.4, baseline: 2.2, threshold: 10.0 },
      { timestamp: '21:55', value: 2.8, p95: 3.3, baseline: 2.2, threshold: 10.0 },
      { timestamp: '22:00', value: 2.2, p95: 2.6, baseline: 2.2, threshold: 10.0 },
      { timestamp: '22:05', value: 2.1, p95: 2.5, baseline: 2.2, threshold: 10.0 }
    ]
  },

  // On-Premises Cisco Nexus BGP DirectConnect Optical Rx Power
  {
    id: 'metric-cisco-dx-packet-loss',
    name: 'cisco.nexus.directconnect_loss_pct',
    displayName: 'Cisco Nexus 9K ↔ AWS DirectConnect Packet Loss',
    layer: 'Networking',
    provider: 'SNMPv3 / Cisco Nexus',
    environment: 'on_prem',
    siteLabel: 'NYC-DC1 ↔ AWS DX',
    unit: '%',
    currentValue: 1.9,
    formattedValue: '1.9%',
    changePercent: +190.0,
    status: 'warning',
    source: 'nx9k-core-edge-01 / Ethernet1/48 (DX-VIF-1)',
    description: 'Interconnect packet loss across primary 100G DirectConnect uplink bridging NYC-DC1 racks to AWS us-east-1',
    tags: ['on-prem', 'cisco', 'bgp', 'directconnect', 'hybrid-network'],
    history: [
      { timestamp: '21:30', value: 0.0, p95: 0.0, baseline: 0.05, threshold: 1.0 },
      { timestamp: '21:35', value: 0.1, p95: 0.2, baseline: 0.05, threshold: 1.0 },
      { timestamp: '21:40', value: 0.4, p95: 0.6, baseline: 0.05, threshold: 1.0 },
      { timestamp: '21:45', value: 1.2, p95: 1.6, baseline: 0.05, threshold: 1.0 },
      { timestamp: '21:50', value: 1.8, p95: 2.1, baseline: 0.05, threshold: 1.0 },
      { timestamp: '21:55', value: 2.1, p95: 2.5, baseline: 0.05, threshold: 1.0 },
      { timestamp: '22:00', value: 1.9, p95: 2.2, baseline: 0.05, threshold: 1.0 },
      { timestamp: '22:05', value: 1.9, p95: 2.2, baseline: 0.05, threshold: 1.0 }
    ]
  }
];

/**
 * Checks if user role has configuration privileges for Observability
 * Restricted to Tenant Admin, Ops Engineer, Super Admin
 */
export function canConfigureObservability(role: UserRole): boolean {
  return role === 'super_admin' || role === 'tenant_admin' || role === 'ops_engineer';
}

/**
 * Seeds observability_connectors and observability_metrics once per tenant.
 */
export async function ensureObservabilitySeeded(tenantId: string = 'tenant-global-fintech'): Promise<boolean> {
  if (!auth?.currentUser || !db || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'observability', async () => {
    await seedTenantCollectionIfEmpty(
      'observability_connectors',
      tenantId,
      INITIAL_CONNECTORS.map((c) => ({ ...c, tenantId })),
      (c) => c.id
    );
    await seedTenantCollectionIfEmpty(
      'observability_metrics',
      tenantId,
      INITIAL_METRICS_CATALOG.map((m) => ({ ...m, tenantId })),
      (m) => m.id
    );
  });
}

export async function initializeObservabilityData(tenantId: string = 'tenant-global-fintech'): Promise<ObservabilityConnector[]> {
  await ensureObservabilitySeeded(tenantId);
  return obsConnectorsMemoryCache.get(tenantId) || INITIAL_CONNECTORS.map((c) => ({ ...c, tenantId }));
}

export function subscribeObservabilityConnectors(
  tenantId: string,
  onUpdate: (connectors: ObservabilityConnector[]) => void
): () => void {
  if (!auth?.currentUser || !db || !tenantId) {
    const cached = obsConnectorsMemoryCache.get(tenantId);
    onUpdate(cached ? [...cached] : INITIAL_CONNECTORS.map((c) => ({ ...c, tenantId })));
    return () => {};
  }

  const q = query(
    collection(db, 'observability_connectors'),
    where('tenantId', '==', tenantId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as ObservabilityConnector);
      obsConnectorsMemoryCache.set(tenantId, list);
      onUpdate(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'observability_connectors')
  );
}

export function subscribeObservabilityMetrics(
  tenantId: string,
  onUpdate: (metrics: MetricTelemetry[]) => void
): () => void {
  if (!auth?.currentUser || !db || !tenantId) {
    const cached = obsMetricsMemoryCache.get(tenantId);
    onUpdate(cached ? [...cached] : INITIAL_METRICS_CATALOG);
    return () => {};
  }

  const q = query(
    collection(db, 'observability_metrics'),
    where('tenantId', '==', tenantId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as MetricTelemetry);
      obsMetricsMemoryCache.set(tenantId, list);
      onUpdate(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'observability_metrics')
  );
}

/**
 * Add a new Observability Connector to Firestore
 */
export async function addObservabilityConnector(connector: ObservabilityConnector): Promise<boolean> {
  if (!auth?.currentUser || !db) return true;
  const resolvedTenant = connector.tenantId || 'tenant-global-fintech';
  const docId = scopedDocId(resolvedTenant, connector.id);
  try {
    const docRef = doc(db, 'observability_connectors', docId);
    await setDoc(docRef, cleanFirestoreData({ ...connector, tenantId: resolvedTenant }), { merge: true });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `observability_connectors/${docId}`);
    return false;
  }
}

/**
 * Update an existing Observability Connector in Firestore
 */
export async function updateObservabilityConnector(
  id: string,
  updates: Partial<ObservabilityConnector>,
  tenantId?: string
): Promise<boolean> {
  if (!auth?.currentUser || !db) return true;
  const resolvedTenant = updates.tenantId || tenantId || 'tenant-global-fintech';
  const docId = scopedDocId(resolvedTenant, id);
  try {
    const docRef = doc(db, 'observability_connectors', docId);
    const cleaned = cleanFirestoreData({ ...updates, id, tenantId: resolvedTenant });
    if (Object.keys(cleaned).length > 0) {
      await setDoc(docRef, cleaned, { merge: true });
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `observability_connectors/${docId}`);
    return false;
  }
}

/**
 * Delete an Observability Connector from Firestore
 */
export async function deleteObservabilityConnector(id: string, tenantId?: string): Promise<boolean> {
  if (!auth?.currentUser || !db) return true;
  const resolvedTenant = tenantId || 'tenant-global-fintech';
  const docId = scopedDocId(resolvedTenant, id);
  try {
    const docRef = doc(db, 'observability_connectors', docId);
    await deleteDoc(docRef);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `observability_connectors/${docId}`);
    return false;
  }
}
