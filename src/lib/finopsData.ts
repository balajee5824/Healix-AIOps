import { 
  FinOpsCostCategory,
  FinOpsSpendTrendPoint,
  FinOpsCategoryBreakdown,
  FinOpsWasteResource,
  FinOpsSummaryMetrics,
  FinOpsBudgetAlert
} from '../types';
import {
  auth,
  db,
  doc,
  setDoc,
  getDoc,
  onSnapshot,
  cleanFirestoreData,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { ensureTenantDomainSeeded } from './firestoreSeed';
import {
  AutoReclaimPolicy,
  DEFAULT_RECLAIM_POLICY,
  EmergencyCapacityLease,
  INITIAL_EMERGENCY_LEASES,
} from './finopsReclaimData';

// Initial FinOps Summary Metrics tying directly to the Overview Dashboard's $148.5K saved KPI
export const INITIAL_FINOPS_SUMMARY: Record<string, FinOpsSummaryMetrics> = {
  'tenant-global-fintech': {
    totalMonthlySpend: 128200,
    budgetMonthly: 145000,
    budgetConsumptionPercent: 88.4,
    projectedEomSpend: 133400,
    savingsToDate: 148500, // Matches Overview KPI $148.5K
    monthlyCostSavedTarget: 150000, // Matches Overview Target: $150.0K
    costSavedProgressPercent: 99.0, // Matches Overview 99% progress
    annualRunRateSaved: 1782000,
    activeWasteCount: 6,
    totalPotentialMonthlySavings: 24850,
    aiTokenSpendTotal: 29600,
    aiTokenSpendSharePercent: 23.1,
    aiCostPerRemediation: 0.042,
    wasteCountByCategory: {
      compute: 2,
      storage: 2,
      network: 1,
      ai_tokens: 1,
      database: 0,
      other: 0
    },
    unitEconomics: {
      costPerIncidentResolved: 1.18,
      costPerMillionTokens: 1.25,
      costPerK8sCluster: 412.00
    }
  },
  'tenant-health-cloud': {
    totalMonthlySpend: 94600,
    budgetMonthly: 110000,
    budgetConsumptionPercent: 86.0,
    projectedEomSpend: 98200,
    savingsToDate: 92400,
    monthlyCostSavedTarget: 100000,
    costSavedProgressPercent: 92.4,
    annualRunRateSaved: 1108800,
    activeWasteCount: 4,
    totalPotentialMonthlySavings: 16400,
    aiTokenSpendTotal: 18200,
    aiTokenSpendSharePercent: 19.2,
    aiCostPerRemediation: 0.038,
    wasteCountByCategory: {
      compute: 1,
      storage: 1,
      network: 1,
      ai_tokens: 1,
      database: 0,
      other: 0
    },
    unitEconomics: {
      costPerIncidentResolved: 0.94,
      costPerMillionTokens: 1.15,
      costPerK8sCluster: 365.00
    }
  },
  'tenant-ecommerce-scale': {
    totalMonthlySpend: 164000,
    budgetMonthly: 180000,
    budgetConsumptionPercent: 91.1,
    projectedEomSpend: 172000,
    savingsToDate: 184200,
    monthlyCostSavedTarget: 200000,
    costSavedProgressPercent: 92.1,
    annualRunRateSaved: 2210400,
    activeWasteCount: 8,
    totalPotentialMonthlySavings: 31200,
    aiTokenSpendTotal: 41000,
    aiTokenSpendSharePercent: 25.0,
    aiCostPerRemediation: 0.048,
    wasteCountByCategory: {
      compute: 3,
      storage: 2,
      network: 2,
      ai_tokens: 1,
      database: 0,
      other: 0
    },
    unitEconomics: {
      costPerIncidentResolved: 1.45,
      costPerMillionTokens: 1.30,
      costPerK8sCluster: 520.00
    }
  }
};

// Initial Category Breakdown
export const INITIAL_CATEGORY_BREAKDOWN: FinOpsCategoryBreakdown[] = [
  {
    category: 'compute',
    label: 'Compute (EKS & EC2)',
    currentSpend: 48200,
    previousSpend: 54100,
    changePercent: -10.9,
    percentageOfTotal: 37.6,
    color: '#38bdf8', // sky-400
    topDriver: 'k8s-us-east-prod-node-group-large (32 c6i.4xlarge nodes)',
    resourceCount: 142,
    unitCostDetail: '$0.038 / vCPU-hour average across Spot & On-Demand',
    wasteIdentifiedMonthly: 11400
  },
  {
    category: 'ai_tokens',
    label: 'AI & Token Spend (Amazon Bedrock & AIOps)',
    currentSpend: 29600,
    previousSpend: 36200,
    changePercent: -18.2,
    percentageOfTotal: 23.1,
    color: '#2563EB', // sky-500
    topDriver: 'Amazon Bedrock Claude 3.5 Sonnet Synthesis & Incident Correlation',
    resourceCount: 8,
    unitCostDetail: '$1.25 / 1M Input Tokens • $5.00 / 1M Output Tokens',
    wasteIdentifiedMonthly: 4900
  },
  {
    category: 'storage',
    label: 'Storage & Snapshots (EBS/S3)',
    currentSpend: 22400,
    previousSpend: 23800,
    changePercent: -5.9,
    percentageOfTotal: 17.5,
    color: '#34d399', // emerald-400
    topDriver: 'gp3 Provisioned IOPS volumes & Stale DB snapshots',
    resourceCount: 418,
    unitCostDetail: '$0.08 / GB-mo (gp3) • $0.023 / GB-mo (S3 Standard)',
    wasteIdentifiedMonthly: 4250
  },
  {
    category: 'network',
    label: 'Data Transfer & NAT Gateways',
    currentSpend: 16800,
    previousSpend: 18900,
    changePercent: -11.1,
    percentageOfTotal: 13.1,
    color: '#fbbf24', // amber-400
    topDriver: 'Cross-AZ VPC Peering & Public Egress to Multi-Region CDN',
    resourceCount: 24,
    unitCostDetail: '$0.045 / GB NAT processing + $0.01 / GB Inter-AZ',
    wasteIdentifiedMonthly: 3100
  },
  {
    category: 'database',
    label: 'Managed Databases & Cache',
    currentSpend: 11200,
    previousSpend: 11500,
    changePercent: -2.6,
    percentageOfTotal: 8.7,
    color: '#f43f5e', // rose-500
    topDriver: 'Aurora Postgres Multi-AZ cluster (db.r6g.2xlarge)',
    resourceCount: 16,
    unitCostDetail: '$0.52 / ACU-hour provisioned capacity',
    wasteIdentifiedMonthly: 1200
  }
];

// Initial 6-Month Spend Trend Points
export const INITIAL_MONTHLY_TREND: FinOpsSpendTrendPoint[] = [
  {
    period: 'Mar 2026',
    timestamp: '2026-03-01',
    totalSpend: 158400,
    computeSpend: 62000,
    storageSpend: 26500,
    networkSpend: 21000,
    aiTokenSpend: 34500,
    databaseSpend: 14400,
    projectedSpend: 160000,
    budget: 150000,
    savingsRealized: 18200
  },
  {
    period: 'Apr 2026',
    timestamp: '2026-04-01',
    totalSpend: 151200,
    computeSpend: 58400,
    storageSpend: 25100,
    networkSpend: 19800,
    aiTokenSpend: 34800,
    databaseSpend: 13100,
    projectedSpend: 153000,
    budget: 150000,
    savingsRealized: 46800
  },
  {
    period: 'May 2026',
    timestamp: '2026-05-01',
    totalSpend: 143800,
    computeSpend: 54900,
    storageSpend: 24200,
    networkSpend: 18900,
    aiTokenSpend: 33400,
    databaseSpend: 12400,
    projectedSpend: 145000,
    budget: 150000,
    savingsRealized: 79400
  },
  {
    period: 'Jun 2026',
    timestamp: '2026-06-01',
    totalSpend: 137500,
    computeSpend: 52100,
    storageSpend: 23600,
    networkSpend: 17800,
    aiTokenSpend: 32200,
    databaseSpend: 11800,
    projectedSpend: 139000,
    budget: 145000,
    savingsRealized: 104200
  },
  {
    period: 'Jul 2026',
    timestamp: '2026-07-01',
    totalSpend: 132400,
    computeSpend: 50200,
    storageSpend: 22900,
    networkSpend: 17200,
    aiTokenSpend: 30600,
    databaseSpend: 11500,
    projectedSpend: 134000,
    budget: 145000,
    savingsRealized: 126900
  },
  {
    period: 'Aug 2026 (MTD)',
    timestamp: '2026-08-01',
    totalSpend: 128200,
    computeSpend: 48200,
    storageSpend: 22400,
    networkSpend: 16800,
    aiTokenSpend: 29600,
    databaseSpend: 11200,
    projectedSpend: 133400,
    budget: 145000,
    savingsRealized: 148500 // Aligned with $148.5K saved KPI
  }
];

// Initial 30-Day Daily Spend Trend
export const INITIAL_DAILY_TREND: FinOpsSpendTrendPoint[] = [
  { period: 'Aug 01', timestamp: '2026-08-01', totalSpend: 4420, computeSpend: 1680, storageSpend: 780, networkSpend: 590, aiTokenSpend: 1020, databaseSpend: 350, projectedSpend: 4500, budget: 4800, savingsRealized: 4600 },
  { period: 'Aug 05', timestamp: '2026-08-05', totalSpend: 4380, computeSpend: 1660, storageSpend: 770, networkSpend: 580, aiTokenSpend: 1010, databaseSpend: 360, projectedSpend: 4450, budget: 4800, savingsRealized: 24800 },
  { period: 'Aug 10', timestamp: '2026-08-10', totalSpend: 4290, computeSpend: 1620, storageSpend: 750, networkSpend: 560, aiTokenSpend: 990, databaseSpend: 370, projectedSpend: 4350, budget: 4800, savingsRealized: 54100 },
  { period: 'Aug 15', timestamp: '2026-08-15', totalSpend: 4180, computeSpend: 1580, storageSpend: 740, networkSpend: 550, aiTokenSpend: 950, databaseSpend: 360, projectedSpend: 4250, budget: 4800, savingsRealized: 82500 },
  { period: 'Aug 20', timestamp: '2026-08-20', totalSpend: 4050, computeSpend: 1520, storageSpend: 710, networkSpend: 530, aiTokenSpend: 920, databaseSpend: 370, projectedSpend: 4150, budget: 4800, savingsRealized: 118400 },
  { period: 'Aug 25 (Today)', timestamp: '2026-08-25', totalSpend: 3940, computeSpend: 1470, storageSpend: 690, networkSpend: 510, aiTokenSpend: 900, databaseSpend: 370, projectedSpend: 4000, budget: 4800, savingsRealized: 148500 }
];

// Initial Waste Detected Resources (Hybrid On-Premises + Public Cloud)
export const INITIAL_WASTE_RESOURCES: FinOpsWasteResource[] = [
  {
    id: 'waste-onprem-101',
    tenantId: 'tenant-global-fintech',
    name: 'esxi-ny4-rack07-idle-hosts (6 x Dell PowerEdge)',
    resourceType: 'vmware_esxi_host',
    resourceTypeLabel: 'VMware ESXi Idle Blades (On-Prem)',
    category: 'compute',
    cloudProvider: 'VMware',
    environment: 'on_prem',
    region: 'NYC-DC1 (Equinix NY4)',
    service: 'vsphere/staging-cluster-02',
    utilizationMetric: 'CPU Avg 6.2% • 18% RAM allocated across 6 physical hosts (4.8 kW rack draw)',
    currentMonthlyCost: 5400,
    estimatedMonthlySavings: 3650,
    recommendedAction: 'Consolidate VMs onto 2 hosts via DRS vMotion and enter 4 hosts into DPM standby to reclaim colocation power & VMware core licensing',
    remediationRunbookId: 'rb-onprem-esxi-vmotion',
    riskLevel: 'low',
    status: 'detected',
    detectedAt: '2026-08-25T08:15:00Z',
    quickActionSupported: true,
    notes: 'Reclaims colocation rack power draw, cooling allocation, and per-core vSphere entitlement.'
  },
  {
    id: 'waste-onprem-102',
    tenantId: 'tenant-global-fintech',
    name: 'ontap-ld4-unmapped-san-luns (18 TB NVMe)',
    resourceType: 'onprem_san_lun',
    resourceTypeLabel: 'Unmapped NetApp SAN LUNs (On-Prem)',
    category: 'storage',
    cloudProvider: 'On-Premises',
    environment: 'on_prem',
    region: 'London LD4 Colo',
    service: 'netapp-ontap/aggr02',
    utilizationMetric: '0 host initiator mounts for 34 days • 18 TB Tier-0 NVMe flash capacity locked',
    currentMonthlyCost: 3200,
    estimatedMonthlySavings: 3200,
    recommendedAction: 'Archive cold LUN snapshot to object tier and reclaim 18 TB NVMe capacity back to Aggregate 02 pool',
    remediationRunbookId: 'RB-FIN-002',
    riskLevel: 'low',
    status: 'detected',
    detectedAt: '2026-08-24T19:40:00Z',
    quickActionSupported: true,
    notes: 'Defers next Q4 on-premises SAN shelf capex expansion by 7 months.'
  },
  {
    id: 'waste-101',
    tenantId: 'tenant-global-fintech',
    name: 'payment-gateway-staging-nodepool',
    resourceType: 'k8s_node_pool',
    resourceTypeLabel: 'Kubernetes Node Pool (EKS)',
    category: 'compute',
    cloudProvider: 'AWS',
    region: 'us-east-1',
    service: 'eks/staging-cluster',
    utilizationMetric: 'CPU Avg 4.1% • Memory 11.2% over past 14 days (18 x m6i.2xlarge)',
    currentMonthlyCost: 6840,
    estimatedMonthlySavings: 4920,
    recommendedAction: 'Scale node pool down (18 → 4 nodes) with Karpenter auto-consolidation and switch off-peak hours to Spot',
    remediationRunbookId: 'RB-FIN-001',
    riskLevel: 'low',
    status: 'detected',
    detectedAt: '2026-08-24T14:20:00Z',
    quickActionSupported: true,
    notes: 'Staging environment retains peak pre-release load scaling without auto-scaling decay policy.'
  },
  {
    id: 'waste-102',
    tenantId: 'tenant-global-fintech',
    name: 'vol-0941a87b92f091c (analytics-raw-temp)',
    resourceType: 'unattached_ebs',
    resourceTypeLabel: 'Unattached EBS gp3 Volumes',
    category: 'storage',
    cloudProvider: 'AWS',
    region: 'us-east-1',
    service: 'ec2/ebs',
    utilizationMetric: '0 I/O operations in 28 days • 12 unattached 1TB gp3 volumes (12,000 IOPS)',
    currentMonthlyCost: 2880,
    estimatedMonthlySavings: 2880,
    recommendedAction: 'Create final snapshot and purge orphaned EBS volumes with zero active mounts',
    remediationRunbookId: 'RB-FIN-002',
    riskLevel: 'low',
    status: 'detected',
    detectedAt: '2026-08-23T09:10:00Z',
    quickActionSupported: true,
    notes: 'Leftover persistent volumes from decomposed batch pipeline.'
  },
  {
    id: 'waste-103',
    tenantId: 'tenant-global-fintech',
    name: 'Bedrock AIOps Telemetry Prompt Pipeline',
    resourceType: 'unoptimized_gemini_tokens',
    resourceTypeLabel: 'AI LLM Inference & Prompt Cache',
    category: 'ai_tokens',
    cloudProvider: 'AWS',
    region: 'us-east-1',
    service: 'bedrock/claude-3.5-sonnet',
    utilizationMetric: '84% repeated raw CloudWatch stack-trace prompts without prompt caching (14.2M tokens/day)',
    currentMonthlyCost: 8600,
    estimatedMonthlySavings: 4900,
    recommendedAction: 'Enable Amazon Bedrock Prompt Caching & route routine log classification to Claude 3.5 Haiku',
    remediationRunbookId: 'RB-FIN-003',
    riskLevel: 'low',
    status: 'detected',
    detectedAt: '2026-08-25T03:15:00Z',
    quickActionSupported: true,
    notes: 'Identical microservice health queries bypass cache, triggering redundant full-context LLM token spend.'
  },
  {
    id: 'waste-104',
    tenantId: 'tenant-global-fintech',
    name: 'prod-kafka-broker-group-02',
    resourceType: 'ec2_instance',
    resourceTypeLabel: 'Over-Provisioned EC2 Instances',
    category: 'compute',
    cloudProvider: 'AWS',
    region: 'us-east-2',
    service: 'ec2/kafka-cluster',
    utilizationMetric: 'CPU p99 < 12% • Disk I/O 45MB/s of 1000MB/s provisioned (i3en.6xlarge)',
    currentMonthlyCost: 9120,
    estimatedMonthlySavings: 6480,
    recommendedAction: 'Downsize cluster instances from i3en.6xlarge → i3en.2xlarge with warm standby buffer',
    remediationRunbookId: 'RB-FIN-004',
    riskLevel: 'medium',
    status: 'detected',
    detectedAt: '2026-08-21T18:40:00Z',
    quickActionSupported: false,
    notes: 'Requires graceful Kafka partition rebalance prior to node retirement.'
  },
  {
    id: 'waste-105',
    tenantId: 'tenant-global-fintech',
    name: 'nat-gw-us-east-az3-cross-traffic',
    resourceType: 'idle_load_balancer',
    resourceTypeLabel: 'Inter-AZ NAT Gateway Egress',
    category: 'network',
    cloudProvider: 'AWS',
    region: 'us-east-1',
    service: 'vpc/nat-gateway',
    utilizationMetric: '34TB/mo cross-AZ egress destined for S3 bucket in same region',
    currentMonthlyCost: 3400,
    estimatedMonthlySavings: 3100,
    recommendedAction: 'Deploy S3 VPC Gateway Endpoint (Free) to route traffic internally and eliminate NAT data fees',
    remediationRunbookId: 'RB-FIN-005',
    riskLevel: 'low',
    status: 'detected',
    detectedAt: '2026-08-22T11:00:00Z',
    quickActionSupported: true,
    notes: 'Direct S3 endpoint eliminates $0.045/GB NAT data processing fee entirely.'
  },
  {
    id: 'waste-106',
    tenantId: 'tenant-global-fintech',
    name: 'rds-aurora-postgres-dr-replica',
    resourceType: 'overprovisioned_rds',
    resourceTypeLabel: 'RDS Aurora Read/DR Replica',
    category: 'storage',
    cloudProvider: 'AWS',
    region: 'us-west-2',
    service: 'rds/aurora',
    utilizationMetric: '0 client read queries routed • 24/7 dedicated provisioned db.r6g.4xlarge',
    currentMonthlyCost: 3950,
    estimatedMonthlySavings: 2570,
    recommendedAction: 'Convert static DR instance to Aurora Serverless v2 auto-scaling (0.5 to 16 ACUs on failover)',
    remediationRunbookId: 'RB-FIN-006',
    riskLevel: 'medium',
    status: 'detected',
    detectedAt: '2026-08-20T08:30:00Z',
    quickActionSupported: false,
    notes: 'Serverless v2 maintains replication sync at 0.5 ACU baseline ($0.06/hr) until disaster failover.'
  }
];

export const INITIAL_BUDGET_ALERTS: FinOpsBudgetAlert[] = [
  {
    id: 'alert-budget-1',
    category: 'AI & Token Spend',
    thresholdPercent: 85,
    currentPercent: 88.4,
    projectedOverage: 2400,
    severity: 'warning',
    message: 'AI Token Spend has reached 88.4% of its monthly allocation ($29.6K / $33.5K budget). Dynamic prompt caching suggested.'
  },
  {
    id: 'alert-budget-2',
    category: 'Compute & Node Pools',
    thresholdPercent: 90,
    currentPercent: 78.2,
    projectedOverage: 0,
    severity: 'info',
    message: 'Compute spend is pacing 11.8% below target due to automated Karpenter right-sizing.'
  }
];

export interface FinOpsGuardrailsConfig {
  autoLowRisk: boolean;
  requireProdApproval: boolean;
  preFlightSnapshot: boolean;
  maxActionSavings: number;
  rollbackWindowHours: number;
}

export const DEFAULT_FINOPS_GUARDRAILS: FinOpsGuardrailsConfig = {
  autoLowRisk: true,
  requireProdApproval: true,
  preFlightSnapshot: true,
  maxActionSavings: 10000,
  rollbackWindowHours: 72,
};

export interface FinOpsFullHydration {
  summary: FinOpsSummaryMetrics;
  wasteResources: FinOpsWasteResource[];
  categoryBreakdowns: FinOpsCategoryBreakdown[];
  monthlyTrend: FinOpsSpendTrendPoint[];
  dailyTrend: FinOpsSpendTrendPoint[];
  budgetAlerts: FinOpsBudgetAlert[];
  guardrails: FinOpsGuardrailsConfig;
  reclaimPolicy: AutoReclaimPolicy;
  emergencyLeases: EmergencyCapacityLease[];
}

// LocalStorage & Memory helpers
const FINOPS_STORAGE_PREFIX = 'healix_finops_';
const FINOPS_UPDATED_EVENT = 'healix:finops-updated';

const memoryFinOpsSummary = new Map<string, FinOpsSummaryMetrics>();
const memoryFinOpsWaste = new Map<string, FinOpsWasteResource[]>();
const memoryFinOpsBreakdown = new Map<string, FinOpsCategoryBreakdown[]>();
const memoryFinOpsMonthlyTrend = new Map<string, FinOpsSpendTrendPoint[]>();
const memoryFinOpsDailyTrend = new Map<string, FinOpsSpendTrendPoint[]>();
const memoryFinOpsBudgetAlerts = new Map<string, FinOpsBudgetAlert[]>();
const memoryFinOpsGuardrails = new Map<string, FinOpsGuardrailsConfig>();

function buildInitialFinOpsSeed(tenantId: string): FinOpsFullHydration {
  const summary =
    INITIAL_FINOPS_SUMMARY[tenantId] ||
    INITIAL_FINOPS_SUMMARY['tenant-global-fintech'];
  return {
    summary: { ...summary },
    wasteResources: INITIAL_WASTE_RESOURCES.map((w) => ({ ...w, tenantId })),
    categoryBreakdowns: INITIAL_CATEGORY_BREAKDOWN.map((b) => ({ ...b })),
    monthlyTrend: INITIAL_MONTHLY_TREND.map((p) => ({ ...p })),
    dailyTrend: INITIAL_DAILY_TREND.map((p) => ({ ...p })),
    budgetAlerts: INITIAL_BUDGET_ALERTS.map((a) => ({ ...a })),
    guardrails: { ...DEFAULT_FINOPS_GUARDRAILS },
    reclaimPolicy: { ...DEFAULT_RECLAIM_POLICY },
    emergencyLeases: INITIAL_EMERGENCY_LEASES.map((l) => ({ ...l, tenantId })),
  };
}

function cacheHydratedDoc(tenantId: string, data: Record<string, any>): FinOpsFullHydration {
  const fallback = buildInitialFinOpsSeed(tenantId);
  const summary: FinOpsSummaryMetrics =
    typeof data.totalMonthlySpend === 'number'
      ? ({
          totalMonthlySpend: data.totalMonthlySpend,
          budgetMonthly: data.budgetMonthly ?? fallback.summary.budgetMonthly,
          budgetConsumptionPercent: data.budgetConsumptionPercent ?? fallback.summary.budgetConsumptionPercent,
          projectedEomSpend: data.projectedEomSpend ?? fallback.summary.projectedEomSpend,
          savingsToDate: data.savingsToDate ?? fallback.summary.savingsToDate,
          monthlyCostSavedTarget: data.monthlyCostSavedTarget ?? fallback.summary.monthlyCostSavedTarget,
          costSavedProgressPercent: data.costSavedProgressPercent ?? fallback.summary.costSavedProgressPercent,
          annualRunRateSaved: data.annualRunRateSaved ?? fallback.summary.annualRunRateSaved,
          activeWasteCount: data.activeWasteCount ?? fallback.summary.activeWasteCount,
          totalPotentialMonthlySavings: data.totalPotentialMonthlySavings ?? fallback.summary.totalPotentialMonthlySavings,
          aiTokenSpendTotal: data.aiTokenSpendTotal ?? fallback.summary.aiTokenSpendTotal,
          aiTokenSpendSharePercent: data.aiTokenSpendSharePercent ?? fallback.summary.aiTokenSpendSharePercent,
          aiCostPerRemediation: data.aiCostPerRemediation ?? fallback.summary.aiCostPerRemediation,
          wasteCountByCategory: data.wasteCountByCategory ?? fallback.summary.wasteCountByCategory,
          unitEconomics: data.unitEconomics ?? fallback.summary.unitEconomics,
        } as FinOpsSummaryMetrics)
      : fallback.summary;

  const wasteResources =
    Array.isArray(data.wasteResources) && data.wasteResources.length > 0
      ? (data.wasteResources as FinOpsWasteResource[])
      : fallback.wasteResources;
  const categoryBreakdowns =
    Array.isArray(data.categoryBreakdowns) && data.categoryBreakdowns.length > 0
      ? (data.categoryBreakdowns as FinOpsCategoryBreakdown[])
      : fallback.categoryBreakdowns;
  const monthlyTrend =
    Array.isArray(data.monthlyTrend) && data.monthlyTrend.length > 0
      ? (data.monthlyTrend as FinOpsSpendTrendPoint[])
      : fallback.monthlyTrend;
  const dailyTrend =
    Array.isArray(data.dailyTrend) && data.dailyTrend.length > 0
      ? (data.dailyTrend as FinOpsSpendTrendPoint[])
      : fallback.dailyTrend;
  const budgetAlerts =
    Array.isArray(data.budgetAlerts) && data.budgetAlerts.length > 0
      ? (data.budgetAlerts as FinOpsBudgetAlert[])
      : fallback.budgetAlerts;
  const guardrails =
    data.guardrails && typeof data.guardrails === 'object'
      ? { ...DEFAULT_FINOPS_GUARDRAILS, ...(data.guardrails as FinOpsGuardrailsConfig) }
      : fallback.guardrails;
  const reclaimPolicy =
    data.reclaimPolicy && typeof data.reclaimPolicy === 'object'
      ? { ...DEFAULT_RECLAIM_POLICY, ...(data.reclaimPolicy as AutoReclaimPolicy) }
      : fallback.reclaimPolicy;
  const emergencyLeases =
    Array.isArray(data.emergencyLeases) && data.emergencyLeases.length > 0
      ? (data.emergencyLeases as EmergencyCapacityLease[])
      : fallback.emergencyLeases;

  memoryFinOpsSummary.set(tenantId, summary);
  memoryFinOpsWaste.set(tenantId, wasteResources);
  memoryFinOpsBreakdown.set(tenantId, categoryBreakdowns);
  memoryFinOpsMonthlyTrend.set(tenantId, monthlyTrend);
  memoryFinOpsDailyTrend.set(tenantId, dailyTrend);
  memoryFinOpsBudgetAlerts.set(tenantId, budgetAlerts);
  memoryFinOpsGuardrails.set(tenantId, guardrails);

  return {
    summary,
    wasteResources,
    categoryBreakdowns,
    monthlyTrend,
    dailyTrend,
    budgetAlerts,
    guardrails,
    reclaimPolicy,
    emergencyLeases,
  };
}

/**
 * Seeds `finops_summaries/{tenantId}` once per tenant if it does not already exist in Firestore.
 */
export async function ensureFinOpsSeeded(tenantId: string): Promise<boolean> {
  if (!db || !auth?.currentUser || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'finops', async () => {
    const docRef = doc(db, 'finops_summaries', tenantId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      const seed = buildInitialFinOpsSeed(tenantId);
      const payload = cleanFirestoreData({
        id: tenantId,
        tenantId,
        ...seed.summary,
        wasteResources: seed.wasteResources,
        categoryBreakdowns: seed.categoryBreakdowns,
        monthlyTrend: seed.monthlyTrend,
        dailyTrend: seed.dailyTrend,
        budgetAlerts: seed.budgetAlerts,
        guardrails: seed.guardrails,
        reclaimPolicy: seed.reclaimPolicy,
        emergencyLeases: seed.emergencyLeases,
        updatedAt: new Date().toISOString(),
      });
      await setDoc(docRef, payload, { merge: true });
    }
  });
}

export function initializeFinOpsData(tenantId: string) {
  if (db && auth?.currentUser) {
    void ensureFinOpsSeeded(tenantId);
    return;
  }

  const summaryKey = `${FINOPS_STORAGE_PREFIX}summary_${tenantId}`;
  if (!localStorage.getItem(summaryKey)) {
    const initial = INITIAL_FINOPS_SUMMARY[tenantId] || INITIAL_FINOPS_SUMMARY['tenant-global-fintech'];
    localStorage.setItem(summaryKey, JSON.stringify(initial));
  }

  const wasteKey = `${FINOPS_STORAGE_PREFIX}waste_${tenantId}`;
  if (!localStorage.getItem(wasteKey)) {
    localStorage.setItem(wasteKey, JSON.stringify(INITIAL_WASTE_RESOURCES.map((w) => ({ ...w, tenantId }))));
  }

  const breakdownKey = `${FINOPS_STORAGE_PREFIX}breakdown_${tenantId}`;
  if (!localStorage.getItem(breakdownKey)) {
    localStorage.setItem(breakdownKey, JSON.stringify(INITIAL_CATEGORY_BREAKDOWN));
  }
}

export function getStoredFinOpsSummary(tenantId: string): FinOpsSummaryMetrics {
  const mem = memoryFinOpsSummary.get(tenantId);
  if (mem) return mem;
  if (!auth?.currentUser) {
    try {
      const raw = localStorage.getItem(`${FINOPS_STORAGE_PREFIX}summary_${tenantId}`);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.error('Failed to parse finops summary from storage:', e);
    }
  }
  return INITIAL_FINOPS_SUMMARY[tenantId] || INITIAL_FINOPS_SUMMARY['tenant-global-fintech'];
}

export function saveStoredFinOpsSummary(tenantId: string, summary: FinOpsSummaryMetrics) {
  memoryFinOpsSummary.set(tenantId, summary);
  try {
    localStorage.setItem(`${FINOPS_STORAGE_PREFIX}summary_${tenantId}`, JSON.stringify(summary));
  } catch (e) {
    console.error('Failed to cache finops summary:', e);
  }
  if (db && auth?.currentUser) {
    const docRef = doc(db, 'finops_summaries', tenantId);
    const cleaned = cleanFirestoreData({
      id: tenantId,
      tenantId,
      ...summary,
      updatedAt: new Date().toISOString(),
    });
    setDoc(docRef, cleaned, { merge: true }).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `finops_summaries/${tenantId}`);
    });
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(FINOPS_UPDATED_EVENT, { detail: { tenantId } }));
  }
}

export function getStoredFinOpsWaste(tenantId: string): FinOpsWasteResource[] {
  const mem = memoryFinOpsWaste.get(tenantId);
  if (mem) return mem;
  if (!auth?.currentUser) {
    try {
      const raw = localStorage.getItem(`${FINOPS_STORAGE_PREFIX}waste_${tenantId}`);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.error('Failed to parse finops waste from storage:', e);
    }
  }
  return INITIAL_WASTE_RESOURCES.map((w) => ({ ...w, tenantId }));
}

export function saveStoredFinOpsWaste(tenantId: string, wasteList: FinOpsWasteResource[]) {
  const scoped = wasteList.map((w) => ({ ...w, tenantId }));
  memoryFinOpsWaste.set(tenantId, scoped);
  try {
    localStorage.setItem(`${FINOPS_STORAGE_PREFIX}waste_${tenantId}`, JSON.stringify(scoped));
  } catch (e) {
    console.error('Failed to cache finops waste:', e);
  }
  if (db && auth?.currentUser) {
    const docRef = doc(db, 'finops_summaries', tenantId);
    setDoc(
      docRef,
      cleanFirestoreData({ id: tenantId, tenantId, wasteResources: scoped, updatedAt: new Date().toISOString() }),
      { merge: true }
    ).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `finops_summaries/${tenantId}`);
    });
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(FINOPS_UPDATED_EVENT, { detail: { tenantId } }));
  }
}

export function getStoredFinOpsGuardrails(tenantId: string): FinOpsGuardrailsConfig {
  const mem = memoryFinOpsGuardrails.get(tenantId);
  if (mem) return mem;
  if (!auth?.currentUser) {
    try {
      const raw = localStorage.getItem(`${FINOPS_STORAGE_PREFIX}guardrails_${tenantId}`);
      if (raw) return { ...DEFAULT_FINOPS_GUARDRAILS, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
  }
  return { ...DEFAULT_FINOPS_GUARDRAILS };
}

export function saveFinOpsGuardrails(tenantId: string, guardrails: FinOpsGuardrailsConfig) {
  memoryFinOpsGuardrails.set(tenantId, guardrails);
  try {
    localStorage.setItem(`${FINOPS_STORAGE_PREFIX}guardrails_${tenantId}`, JSON.stringify(guardrails));
  } catch (e) {
    console.error('Failed to cache finops guardrails:', e);
  }
  if (db && auth?.currentUser) {
    const docRef = doc(db, 'finops_summaries', tenantId);
    setDoc(
      docRef,
      cleanFirestoreData({ id: tenantId, tenantId, guardrails, updatedAt: new Date().toISOString() }),
      { merge: true }
    ).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `finops_summaries/${tenantId}`);
    });
  }
}

export async function loadFinOpsFromFirestore(tenantId: string): Promise<FinOpsFullHydration | null> {
  if (!db || !auth?.currentUser) return null;
  try {
    await ensureFinOpsSeeded(tenantId);
    const snap = await getDoc(doc(db, 'finops_summaries', tenantId));
    if (!snap.exists()) return null;
    return cacheHydratedDoc(tenantId, snap.data() as Record<string, any>);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `finops_summaries/${tenantId}`);
    return null;
  }
}

export function subscribeFinOpsData(
  tenantId: string,
  callback: (data: FinOpsFullHydration) => void
): () => void {
  if (!db || !auth?.currentUser) {
    const fallback = buildInitialFinOpsSeed(tenantId);
    callback({
      ...fallback,
      summary: getStoredFinOpsSummary(tenantId),
      wasteResources: getStoredFinOpsWaste(tenantId),
      categoryBreakdowns: getStoredFinOpsBreakdown(tenantId),
      guardrails: getStoredFinOpsGuardrails(tenantId),
    });
    return () => {};
  }

  void ensureFinOpsSeeded(tenantId);
  const docRef = doc(db, 'finops_summaries', tenantId);
  const unsub = onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) return;
      const hydrated = cacheHydratedDoc(tenantId, snap.data() as Record<string, any>);
      callback(hydrated);
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, `finops_summaries/${tenantId}`);
    }
  );
  return unsub;
}

export function getStoredFinOpsBreakdown(tenantId: string): FinOpsCategoryBreakdown[] {
  const mem = memoryFinOpsBreakdown.get(tenantId);
  if (mem) return mem;
  if (!auth?.currentUser) {
    try {
      const raw = localStorage.getItem(`${FINOPS_STORAGE_PREFIX}breakdown_${tenantId}`);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.error('Failed to parse finops breakdown from storage:', e);
    }
  }
  return INITIAL_CATEGORY_BREAKDOWN;
}

// Function to apply an optimization action to an over-provisioned resource
export function applyOptimizationToResource(
  tenantId: string,
  resourceId: string,
  actorName: string
): { updatedResource: FinOpsWasteResource; updatedSummary: FinOpsSummaryMetrics } {
  const wasteList = getStoredFinOpsWaste(tenantId);
  const summary = getStoredFinOpsSummary(tenantId);

  let updatedResource: FinOpsWasteResource | null = null;
  const updatedWasteList = wasteList.map(item => {
    if (item.id === resourceId) {
      const optimized: FinOpsWasteResource = {
        ...item,
        status: 'optimized',
        notes: `${item.notes || ''} Optimized by ${actorName} at ${new Date().toLocaleTimeString()} on ${new Date().toISOString().split('T')[0]}.`
      };
      updatedResource = optimized;
      return optimized;
    }
    return item;
  });

  if (!updatedResource) {
    throw new Error(`Resource ${resourceId} not found`);
  }

  // Calculate new summary values
  const savedAmount = (updatedResource as FinOpsWasteResource).estimatedMonthlySavings;
  const activeCount = updatedWasteList.filter(w => w.status === 'detected' || w.status === 'remediating').length;
  const potentialRemaining = updatedWasteList
    .filter(w => w.status === 'detected' || w.status === 'remediating')
    .reduce((acc, curr) => acc + curr.estimatedMonthlySavings, 0);

  const updatedSummary: FinOpsSummaryMetrics = {
    ...summary,
    savingsToDate: summary.savingsToDate + savedAmount,
    activeWasteCount: activeCount,
    totalPotentialMonthlySavings: potentialRemaining,
    annualRunRateSaved: summary.annualRunRateSaved + (savedAmount * 12),
    totalMonthlySpend: Math.max(0, summary.totalMonthlySpend - (savedAmount / 2)),
    costSavedProgressPercent: Math.min(100, Math.round(((summary.savingsToDate + savedAmount) / summary.monthlyCostSavedTarget) * 1000) / 10)
  };

  saveStoredFinOpsWaste(tenantId, updatedWasteList);
  saveStoredFinOpsSummary(tenantId, updatedSummary);

  return {
    updatedResource,
    updatedSummary
  };
}

// Function to optimize all low-risk quick action waste items in one batch
export function applyBatchOptimization(
  tenantId: string,
  actorName: string
): { optimizedCount: number; totalSavingsAdded: number; updatedSummary: FinOpsSummaryMetrics } {
  const wasteList = getStoredFinOpsWaste(tenantId);
  const summary = getStoredFinOpsSummary(tenantId);

  let totalSavingsAdded = 0;
  let optimizedCount = 0;

  const updatedWasteList = wasteList.map(item => {
    if ((item.status === 'detected' || item.status === 'remediating') && item.quickActionSupported && item.riskLevel === 'low') {
      optimizedCount += 1;
      totalSavingsAdded += item.estimatedMonthlySavings;
      return {
        ...item,
        status: 'optimized' as const,
        notes: `${item.notes || ''} Batch optimized by ${actorName} at ${new Date().toLocaleTimeString()}.`
      };
    }
    return item;
  });

  const activeCount = updatedWasteList.filter(w => w.status === 'detected' || w.status === 'remediating').length;
  const potentialRemaining = updatedWasteList
    .filter(w => w.status === 'detected' || w.status === 'remediating')
    .reduce((acc, curr) => acc + curr.estimatedMonthlySavings, 0);

  const updatedSummary: FinOpsSummaryMetrics = {
    ...summary,
    savingsToDate: summary.savingsToDate + totalSavingsAdded,
    activeWasteCount: activeCount,
    totalPotentialMonthlySavings: potentialRemaining,
    annualRunRateSaved: summary.annualRunRateSaved + (totalSavingsAdded * 12),
    totalMonthlySpend: Math.max(0, summary.totalMonthlySpend - (totalSavingsAdded / 2)),
    costSavedProgressPercent: Math.min(100, Math.round(((summary.savingsToDate + totalSavingsAdded) / summary.monthlyCostSavedTarget) * 1000) / 10)
  };

  saveStoredFinOpsWaste(tenantId, updatedWasteList);
  saveStoredFinOpsSummary(tenantId, updatedSummary);

  return {
    optimizedCount,
    totalSavingsAdded,
    updatedSummary
  };
}
