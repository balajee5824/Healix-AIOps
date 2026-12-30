export type DashboardView = 'overview' | 'agents' | 'documents' | 'sources' | 'analytics';

export type AgentRunState = 'idle' | 'running' | 'completed';

export type DocStatus = 'processing' | 'indexed' | 'completed';

export interface AgentLifecycleStep {
  id: string;
  phase: string;
  title: string;
  detail: string;
  durationMs: number;
  sourceRef?: string;
}

export interface AgentCitation {
  id: string;
  title: string;
  docType: 'SOP' | 'Runbook' | 'Telemetry' | 'Policy' | 'Postmortem';
  section: string;
  relevance: string;
  excerpt: string;
}

export interface DemoAgent {
  id: string;
  name: string;
  shortName: string;
  moduleLabel: string;
  purpose: string;
  connectedSources: string[];
  samplePrompts: string[];
  durationLabel: string;
  impactBadge: string;
  steps: AgentLifecycleStep[];
  outputTitle: string;
  outputSummary: string;
  outputHighlights: string[];
  citations: AgentCitation[];
  completedTasksSeed: number;
}

export interface DemoDocument {
  id: string;
  title: string;
  category: 'SOP' | 'Runbook' | 'Policy' | 'Postmortem';
  version: string;
  uploadedBy: string;
  uploadedAt: string;
  chunks: number;
  progress: number;
  status: DocStatus;
  summary: string;
  extractedSkills: string[];
  linkedAgents: string[];
  excerpt: string;
}

export interface DemoDataSource {
  id: string;
  name: string;
  category: 'Observability' | 'Incidents' | 'Knowledge' | 'Collaboration';
  status: 'synced' | 'syncing';
  lastSync: string;
  recordsLabel: string;
  latencyMs: number;
  endpointLabel: string;
}

export interface DemoActivity {
  id: string;
  module: string;
  title: string;
  detail: string;
  timestamp: string;
  tone: 'sky' | 'emerald' | 'amber';
  agentId?: string;
  documentId?: string;
  payload: string;
}

export interface DemoMetricTile {
  label: string;
  target: number;
  decimals: number;
  prefix?: string;
  suffix?: string;
  baseDelta: number;
  deltaUnit: string;
  deltaSignPositive: boolean;
  stroke: string;
  seedHistory: number[];
}

export const DEMO_AGENTS: DemoAgent[] = [
  {
    id: 'doc-intelligence',
    name: 'Document Intelligence Agent',
    shortName: 'Doc Intelligence',
    moduleLabel: 'Skills & SOPs',
    purpose: 'Ingests operational SOPs, extracts executable skills, and answers questions with cited runbook steps.',
    connectedSources: ['Skills & SOPs', 'ServiceNow', 'AWS RDS Insights', 'Slack'],
    samplePrompts: [
      'Summarize recovery steps for AWS RDS connection pool exhaustion',
      'Which guardrails apply before recycling the payments connection pool?',
      'Extract pre-check verification skills from the Aurora SOP',
    ],
    durationLabel: '4.2s',
    impactBadge: '3 citations verified',
    completedTasksSeed: 148,
    steps: [
      {
        id: 'received',
        phase: '01 · Received',
        title: 'User request queued',
        detail: 'Parsed natural-language query targeting RDS connection recovery procedures.',
        durationMs: 240,
      },
      {
        id: 'analyze',
        phase: '02 · Analyze',
        title: 'Intent & scope classified',
        detail: 'Routed to Skills & SOPs domain with production safety policy checks enabled.',
        durationMs: 380,
      },
      {
        id: 'search',
        phase: '03 · Search',
        title: 'Searching enterprise knowledge',
        detail: 'Scanning indexed SOP documents, runbook templates, and ServiceNow change records.',
        durationMs: 620,
        sourceRef: 'Skills & SOPs',
      },
      {
        id: 'identify',
        phase: '04 · Identify',
        title: 'Relevant documents matched',
        detail: 'Matched AWS RDS Connection Recovery SOP v2.4 (98% semantic confidence).',
        durationMs: 490,
        sourceRef: 'ServiceNow',
      },
      {
        id: 'retrieve',
        phase: '05 · Retrieve',
        title: 'Extracting validated sections',
        detail: 'Pulled connection inspection thresholds, PgBouncer recycle steps, and rollback caps.',
        durationMs: 560,
        sourceRef: 'AWS RDS Insights',
      },
      {
        id: 'generate',
        phase: '06 · Synthesize',
        title: 'Generating structured response',
        detail: 'Compiled ordered recovery checklist with blast-radius guardrails and verification checks.',
        durationMs: 680,
      },
      {
        id: 'cite',
        phase: '07 · Reference',
        title: 'Attaching document citations',
        detail: 'Linked 3 supporting passages with version tags and audit checksums.',
        durationMs: 340,
        sourceRef: 'Slack Ops',
      },
      {
        id: 'complete',
        phase: '08 · Complete',
        title: 'Task completed & logged',
        detail: 'Response ready for operator review and recorded in demo audit history.',
        durationMs: 210,
      },
    ],
    outputTitle: 'AWS RDS Connection Pool Recovery Plan',
    outputSummary:
      'Execute a 4-stage guarded recovery: inspect active pool saturation via Performance Insights, isolate long-idle client pods, recycle the application pool in 15% canary waves, and verify p95 latency stays under 180ms.',
    outputHighlights: [
      'Pre-check: Verify max_connections saturation exceeds 85% across primary writer.',
      'Guardrail: Enforce 15% canary cap and automatic abort if HTTP 5xx rises above 0.5%.',
      'Validation: Confirm healthy ECS/EKS task count and synthetic checkout probe pass.',
    ],
    citations: [
      {
        id: 'cit-rds-1',
        title: 'AWS RDS Connection Recovery SOP',
        docType: 'SOP',
        section: 'Section 3.2 · Pool Recycling',
        relevance: '98% match',
        excerpt:
          'When idle-in-transaction connections exceed 40% of max_connections for 3 consecutive minutes, drain stale PgBouncer handles using a staged 15% pod recycle rather than rebooting the writer instance.',
      },
      {
        id: 'cit-rds-2',
        title: 'Aurora Postgres Guardrail Policy',
        docType: 'Policy',
        section: 'Clause 2.1 · Canary Limits',
        relevance: '93% match',
        excerpt:
          'Automated connection pool resets on tier-1 payment databases must validate replica lag (<200ms) and cap concurrent instance restarts at 15% of healthy capacity.',
      },
      {
        id: 'cit-rds-3',
        title: 'INC-042 Postmortem Summary',
        docType: 'Postmortem',
        section: 'Resolution Timeline',
        relevance: '89% match',
        excerpt:
          'Staged pool recovery cleared 42 stagnant connections in 4.1 seconds without triggering writer failover or checkout drop-off.',
      },
    ],
  },
  {
    id: 'knowledge-discovery',
    name: 'Knowledge Discovery Agent',
    shortName: 'Discovery',
    moduleLabel: 'AI Search & Knowledge',
    purpose: 'Correlates past incidents, runbooks, and live observability metrics to answer operational questions.',
    connectedSources: ['AWS CloudWatch', 'Prometheus', 'Datadog APM', 'Skills & SOPs'],
    samplePrompts: [
      'Why did payment-api p95 latency spike after the latest deploy?',
      'Find prior incidents linked to Kafka partition rebalance lag',
      'Which EKS clusters hit CFS CPU throttling this week?',
    ],
    durationLabel: '3.6s',
    impactBadge: 'Cross-source match',
    completedTasksSeed: 214,
    steps: [
      {
        id: 'received',
        phase: '01 · Received',
        title: 'Search prompt received',
        detail: 'Accepted natural-language diagnostic query across metrics and incident archives.',
        durationMs: 220,
      },
      {
        id: 'analyze',
        phase: '02 · Analyze',
        title: 'Expanding entity graph',
        detail: 'Resolved service aliases (payments-api → prod-aurora-01, alb-checkout-us).',
        durationMs: 360,
      },
      {
        id: 'search',
        phase: '03 · Search',
        title: 'Querying telemetry & history',
        detail: 'Searching CloudWatch metrics, Prometheus counters, and Datadog trace spans.',
        durationMs: 580,
        sourceRef: 'AWS CloudWatch',
      },
      {
        id: 'identify',
        phase: '04 · Identify',
        title: 'Anomalies & matches surfaced',
        detail: 'Found 2 matching trace regressions and 1 prior Kafka consumer skew event.',
        durationMs: 470,
        sourceRef: 'Datadog APM',
      },
      {
        id: 'retrieve',
        phase: '05 · Retrieve',
        title: 'Loading correlated context',
        detail: 'Aligned deployment timestamp with read latency jump and connection wait queues.',
        durationMs: 520,
        sourceRef: 'Prometheus',
      },
      {
        id: 'generate',
        phase: '06 · Synthesize',
        title: 'Drafting root-cause brief',
        detail: 'Ranked primary contributor vs secondary downstream symptom alerts.',
        durationMs: 600,
      },
      {
        id: 'cite',
        phase: '07 · Reference',
        title: 'Linking evidence sources',
        detail: 'Attached 3 references from APM traces, runbooks, and prior postmortems.',
        durationMs: 310,
        sourceRef: 'Skills & SOPs',
      },
      {
        id: 'complete',
        phase: '08 · Complete',
        title: 'Insight published',
        detail: 'Contextual answer delivered with clickable supporting evidence.',
        durationMs: 190,
      },
    ],
    outputTitle: 'Correlated Latency Diagnosis · payments-api',
    outputSummary:
      'Elevated p95 latency (+310ms) stems from unclosed read connections introduced in canary rev-448a, cascading into downstream ALB target queue saturation. Prior incident history confirms pool drain + rollback resolves 98% of cases.',
    outputHighlights: [
      'Signal match: aws.rds.database_connections spiked 2m prior to ALB 5xx alerts.',
      'Noise suppression: 14 downstream warning alerts grouped under single root cause.',
      'Recommended next step: Review Kubernetes OOMKilled & Canary Rollback SOPs.',
    ],
    citations: [
      {
        id: 'cit-disc-1',
        title: 'aws.alb.target_response_time_ms',
        docType: 'Telemetry',
        section: 'us-east-1 · 15m window',
        relevance: '97% match',
        excerpt:
          'p95 target response time rose from 142ms baseline to 452ms immediately following connection pool wait-queue growth on prod-aurora-01.',
      },
      {
        id: 'cit-disc-2',
        title: 'Kubernetes Pod OOMKilled Recovery SOP',
        docType: 'Runbook',
        section: 'Section 1.4 · CrashLoop Checks',
        relevance: '88% match',
        excerpt:
          'Inspect exit code 137 alongside CFS CPU throttling metrics before initiating a vertical memory limit bump or rolling restart.',
      },
      {
        id: 'cit-disc-3',
        title: 'Kafka Consumer Group Rebalance Lag SOP',
        docType: 'SOP',
        section: 'Section 2.0 · Offset Skew',
        relevance: '82% match',
        excerpt:
          'Drain stranded consumer partitions onto standby brokers when lag exceeds 50k messages without reducing quorum availability.',
      },
    ],
  },
  {
    id: 'workflow-automation',
    name: 'Workflow Automation Agent',
    shortName: 'Workflow Auto',
    moduleLabel: 'Remediation Engine',
    purpose: 'Turns matched SOPs into guarded, auditable remediation workflows with canary verification and rollback.',
    connectedSources: ['PagerDuty', 'ADOT EKS', 'AWS CloudWatch', 'Slack Ops'],
    samplePrompts: [
      'Run dry-run check for Kafka partition rebalance in us-east-1',
      'Trigger guarded rollback simulation for failed canary rev-448a',
      'Validate Kubernetes HPA scaling policy before pod restart',
    ],
    durationLabel: '5.1s',
    impactBadge: 'Dry-run verified',
    completedTasksSeed: 96,
    steps: [
      {
        id: 'received',
        phase: '01 · Received',
        title: 'Workflow trigger ingested',
        detail: 'Alert correlation payload received from PagerDuty incident webhook.',
        durationMs: 260,
        sourceRef: 'PagerDuty',
      },
      {
        id: 'analyze',
        phase: '02 · Analyze',
        title: 'Policy & risk evaluation',
        detail: 'Classified as medium-risk repeatable recovery eligible for guarded execution.',
        durationMs: 420,
      },
      {
        id: 'search',
        phase: '03 · Search',
        title: 'Selecting approved playbook',
        detail: 'Checked version-locked skill registry for matching Kubernetes & RDS skills.',
        durationMs: 510,
      },
      {
        id: 'identify',
        phase: '04 · Identify',
        title: 'Blast radius calculated',
        detail: 'Confirmed scope affects 2 of 14 pods (14.2%, below 15% tenant cap).',
        durationMs: 540,
        sourceRef: 'ADOT EKS',
      },
      {
        id: 'retrieve',
        phase: '05 · Retrieve',
        title: 'Preconditions & checkpoint',
        detail: 'Captured rollback snapshot hash and verified synthetic probe availability.',
        durationMs: 560,
        sourceRef: 'AWS CloudWatch',
      },
      {
        id: 'generate',
        phase: '06 · Execute',
        title: 'Running staged remediation',
        detail: 'Executed Check Connections → Recycle Pool → Canary Traffic Shift steps.',
        durationMs: 740,
      },
      {
        id: 'cite',
        phase: '07 · Verify',
        title: 'Independent health validation',
        detail: 'Verifier confirmed 0.01% error rate and steady pod readiness across AZs.',
        durationMs: 440,
        sourceRef: 'Slack Ops',
      },
      {
        id: 'complete',
        phase: '08 · Complete',
        title: 'Workflow sealed & notified',
        detail: 'Outcome posted to ops channel with full rollback checkpoint attached.',
        durationMs: 240,
      },
    ],
    outputTitle: 'Guarded Remediation Execution Summary',
    outputSummary:
      'All 4 workflow skills executed inside the 15% canary cap with rollback checkpoint verified. Independent health probes confirmed error rate normalized from 3.4% to 0.01% in under 5 seconds.',
    outputHighlights: [
      'Rollback snapshot: rev-447c checkpoint sealed prior to canary mutation.',
      'Independent check: 3/3 synthetic checkout transactions passed post-run.',
      'Audit trail: Immutable execution record synced to Audit & Compliance view.',
    ],
    citations: [
      {
        id: 'cit-wf-1',
        title: 'Production Deployment Rollback Policy',
        docType: 'Policy',
        section: 'Section 4.1 · Dual Approval',
        relevance: '96% match',
        excerpt:
          'High-risk canary rollbacks exceeding 15% traffic weight pause for Approver sign-off; low-blast-radius drains execute automatically under policy.',
      },
      {
        id: 'cit-wf-2',
        title: 'Check RDS Connections Skill',
        docType: 'Runbook',
        section: 'Skill ID · SK-104',
        relevance: '94% match',
        excerpt:
          'Read-only telemetry collector inspecting active sessions, wait events, and PgBouncer queue depth prior to any remediation action.',
      },
    ],
  },
  {
    id: 'research-insights',
    name: 'Research & Insights Agent',
    shortName: 'Insights',
    moduleLabel: 'Observability & FinOps',
    purpose: 'Synthesizes fleet-wide incident patterns, SLM router efficiency, and infrastructure cost savings.',
    connectedSources: ['Prometheus', 'Datadog APM', 'AWS CloudWatch', 'ServiceNow'],
    samplePrompts: [
      'Summarize weekly MTTR improvements and AI token cost savings',
      'Which services generated the highest alert suppression ratio?',
      'Identify idle compute headroom across staging EKS node pools',
    ],
    durationLabel: '3.9s',
    impactBadge: '61% token savings',
    completedTasksSeed: 129,
    steps: [
      {
        id: 'received',
        phase: '01 · Received',
        title: 'Analysis brief queued',
        detail: 'Aggregating 7-day fleet telemetry, incident outcomes, and AI router logs.',
        durationMs: 250,
      },
      {
        id: 'analyze',
        phase: '02 · Analyze',
        title: 'Defining KPI cohorts',
        detail: 'Grouped records by tenant layer (Compute, Database, Messaging, AI Gateway).',
        durationMs: 390,
      },
      {
        id: 'search',
        phase: '03 · Search',
        title: 'Scanning fleet aggregates',
        detail: 'Reading Prometheus recovery histograms and Datadog SLA trend series.',
        durationMs: 560,
        sourceRef: 'Prometheus',
      },
      {
        id: 'identify',
        phase: '04 · Identify',
        title: 'Top efficiency drivers ranked',
        detail: 'Isolated 78% SLM triage routing share and 84% duplicate alert reduction.',
        durationMs: 480,
        sourceRef: 'Datadog APM',
      },
      {
        id: 'retrieve',
        phase: '05 · Retrieve',
        title: 'Pulling FinOps benchmarks',
        detail: 'Compared current-period token & compute spend against prior-month baseline.',
        durationMs: 530,
        sourceRef: 'AWS CloudWatch',
      },
      {
        id: 'generate',
        phase: '06 · Synthesize',
        title: 'Building executive brief',
        detail: 'Generated concise cost, reliability, and recurring-issue recommendations.',
        durationMs: 620,
      },
      {
        id: 'cite',
        phase: '07 · Reference',
        title: 'Attaching report baselines',
        detail: 'Linked observability datasets and weekly compliance summaries.',
        durationMs: 320,
        sourceRef: 'ServiceNow',
      },
      {
        id: 'complete',
        phase: '08 · Complete',
        title: 'Brief ready to share',
        detail: 'Available for copy or export to executive reliability reviews.',
        durationMs: 180,
      },
    ],
    outputTitle: 'Weekly Reliability & AI FinOps Brief',
    outputSummary:
      'Small language model (SLM) triage handled 78% of routine incident classification, cutting token spend by 61% versus all-LLM routing. Mean recovery time improved 82% relative to manual paging baselines.',
    outputHighlights: [
      'Noise reduction: 84% of alert-storm spikes suppressed before reaching on-call.',
      'Compute headroom: 6 underutilized spot nodes flagged for safe consolidation.',
      'Model safety: 100% of automated recommendations passed guardrail checks.',
    ],
    citations: [
      {
        id: 'cit-ins-1',
        title: 'SLM Router Efficiency Report',
        docType: 'Telemetry',
        section: 'Routing Split · 7d Window',
        relevance: '97% match',
        excerpt:
          'Fast 8B triage routing resolved 78% of incoming alert classifications at 280ms median latency, reserving reasoning models for complex RCA.',
      },
      {
        id: 'cit-ins-2',
        title: 'Cloud Cost Surge & Quarantine Template',
        docType: 'SOP',
        section: 'EKS Headroom Rules',
        relevance: '91% match',
        excerpt:
          'Flagged spot node pools averaging below 22% utilization over 72 hours while preserving a 38% burst capacity buffer across AZs.',
      },
    ],
  },
];

export const DEMO_DOCUMENTS: DemoDocument[] = [
  {
    id: 'doc-rds-sop',
    title: 'AWS RDS Connection Recovery SOP',
    category: 'SOP',
    version: 'v2.4',
    uploadedBy: 'Elena M. · SRE',
    uploadedAt: '2m ago',
    chunks: 48,
    progress: 100,
    status: 'completed',
    summary:
      'Standard procedure for detecting Aurora/RDS connection saturation, isolating idle client pods, and recycling pools inside a 15% canary cap.',
    extractedSkills: ['Check RDS Connections', 'Identify Connection Saturation', 'Recycle Pool (15% Cap)'],
    linkedAgents: ['Document Intelligence', 'Workflow Automation'],
    excerpt:
      'Always capture writer replica lag and active wait events before draining stale PgBouncer handles. Abort immediately if checkout 5xx exceeds 0.5%.',
  },
  {
    id: 'doc-k8s-oom',
    title: 'Kubernetes Pod OOMKilled Recovery SOP',
    category: 'Runbook',
    version: 'v1.9',
    uploadedBy: 'Marcus T. · Platform',
    uploadedAt: 'Just now',
    chunks: 36,
    progress: 64,
    status: 'processing',
    summary:
      'Automated CrashLoopBackOff exit code 137 inspection, CFS CPU quota check, and guarded rolling pod restart playbook.',
    extractedSkills: ['Detect CrashLoopBackOff', 'Dynamic Memory Bump', 'Canary Rolling Restart'],
    linkedAgents: ['Document Intelligence', 'Knowledge Discovery'],
    excerpt:
      'Confirm cgroup memory working set vs configured limit prior to scaling vertical memory requests across production namespaces.',
  },
  {
    id: 'doc-kafka-lag',
    title: 'Kafka Consumer Group Rebalance Lag SOP',
    category: 'SOP',
    version: 'v2.1',
    uploadedBy: 'Priya S. · Infra',
    uploadedAt: '6m ago',
    chunks: 29,
    progress: 42,
    status: 'processing',
    summary:
      'Detects stalled consumer offsets, evaluates partition skew, and safely drains stranded partitions onto healthy standby brokers.',
    extractedSkills: ['Inspect Partition Offsets', 'Drain Stranded Partitions'],
    linkedAgents: ['Workflow Automation', 'Knowledge Discovery'],
    excerpt:
      'Maintain minimum in-sync replicas throughout rebalance to avoid consumer commit stalls during high-throughput settlement windows.',
  },
  {
    id: 'doc-canary-policy',
    title: 'SOC 2 Change Approval & Blast Radius Policy',
    category: 'Policy',
    version: 'v3.0',
    uploadedBy: 'Hannah R. · Security',
    uploadedAt: '24m ago',
    chunks: 62,
    progress: 100,
    status: 'completed',
    summary:
      'Defines dual-approval thresholds, least-privilege 6-role RBAC rules, and mandatory rollback checkpoints for production automation.',
    extractedSkills: ['Verify Dual Approval', 'Validate Rollback Hash'],
    linkedAgents: ['Workflow Automation', 'Document Intelligence'],
    excerpt:
      'Actions affecting greater than 15% of healthy service capacity require explicit Approver sign-off before execution proceeds.',
  },
  {
    id: 'doc-inc-042',
    title: 'INC-042 Payment API Latency Postmortem',
    category: 'Postmortem',
    version: 'final',
    uploadedBy: 'Alex K. · Admin',
    uploadedAt: '1h ago',
    chunks: 21,
    progress: 100,
    status: 'indexed',
    summary:
      'Root-cause analysis of checkout latency spike triggered by stale connection handles during canary rollout rev-448a.',
    extractedSkills: ['Correlate Deploy Events', 'Alert Storm Suppression'],
    linkedAgents: ['Knowledge Discovery', 'Research & Insights'],
    excerpt:
      'Independent synthetic verification confirmed checkout flow recovery 4.1s after staged pool recycle completed.',
  },
  {
    id: 'doc-finops-template',
    title: 'Cloud Cost Surge & Zombie Resource Template',
    category: 'SOP',
    version: 'v1.4',
    uploadedBy: 'David L. · FinOps',
    uploadedAt: '3h ago',
    chunks: 33,
    progress: 100,
    status: 'completed',
    summary:
      'Identifies low-utilization EKS node pools and idle staging volumes while maintaining safe burst headroom.',
    extractedSkills: ['Scan Cluster Headroom', 'Flag Spot Consolidation'],
    linkedAgents: ['Research & Insights'],
    excerpt:
      'Evaluate 72-hour rolling CPU and memory peaks across all AZs before quarantining underutilized spot instances.',
  },
];

export const DEMO_SOURCES: DemoDataSource[] = [
  {
    id: 'src-cloudwatch',
    name: 'AWS CloudWatch',
    category: 'Observability',
    status: 'synced',
    lastSync: '14s ago',
    recordsLabel: '1.2M metrics/m',
    latencyMs: 12,
    endpointLabel: 'us-east-1 · IAM role',
  },
  {
    id: 'src-prometheus',
    name: 'Managed Prometheus',
    category: 'Observability',
    status: 'synced',
    lastSync: '22s ago',
    recordsLabel: '840k samples/m',
    latencyMs: 18,
    endpointLabel: 'PgBouncer & EKS',
  },
  {
    id: 'src-datadog',
    name: 'Datadog APM',
    category: 'Observability',
    status: 'syncing',
    lastSync: 'Syncing...',
    recordsLabel: '410k spans/m',
    latencyMs: 27,
    endpointLabel: 'Synthetics & traces',
  },
  {
    id: 'src-adot',
    name: 'ADOT OpenTelemetry',
    category: 'Observability',
    status: 'synced',
    lastSync: '19s ago',
    recordsLabel: '620k events/m',
    latencyMs: 15,
    endpointLabel: 'Kubernetes DaemonSet',
  },
  {
    id: 'src-pagerduty',
    name: 'PagerDuty',
    category: 'Incidents',
    status: 'synced',
    lastSync: '31s ago',
    recordsLabel: '148 alerts/day',
    latencyMs: 24,
    endpointLabel: 'Bi-directional webhook',
  },
  {
    id: 'src-servicenow',
    name: 'ServiceNow',
    category: 'Incidents',
    status: 'synced',
    lastSync: '1m ago',
    recordsLabel: '94 change logs',
    latencyMs: 39,
    endpointLabel: 'ITSM change sync',
  },
  {
    id: 'src-sops',
    name: 'Skills & SOPs Library',
    category: 'Knowledge',
    status: 'syncing',
    lastSync: 'Indexing...',
    recordsLabel: '42 SOP docs',
    latencyMs: 21,
    endpointLabel: 'Uploaded PDF & MD runbooks',
  },
  {
    id: 'src-slack',
    name: 'Slack Ops',
    category: 'Collaboration',
    status: 'synced',
    lastSync: '11s ago',
    recordsLabel: '6 channels',
    latencyMs: 16,
    endpointLabel: '#prod-healix-alerts',
  },
];

export const DEMO_ACTIVITIES: DemoActivity[] = [
  {
    id: 'act-1',
    module: 'Skills & SOPs',
    title: 'AWS RDS Connection Recovery SOP indexed',
    detail: '48 semantic chunks ready with 3 executable skills extracted.',
    timestamp: '2m ago',
    tone: 'emerald',
    documentId: 'doc-rds-sop',
    agentId: 'doc-intelligence',
    payload: 'Matched 3 guardrailed skills: Check RDS Connections, Identify Saturation, Recycle Pool (15% Cap).',
  },
  {
    id: 'act-2',
    module: 'Remediation',
    title: 'Workflow Automation verified canary rollback',
    detail: 'Dry-run passed within 14.2% blast radius cap (limit 15%).',
    timestamp: '4m ago',
    tone: 'sky',
    agentId: 'workflow-automation',
    payload: 'Independent synthetic probe confirmed HTTP 5xx dropped to 0.01% across healthy AZ tasks.',
  },
  {
    id: 'act-3',
    module: 'Correlation',
    title: '14 duplicate alerts suppressed into 1 root cause',
    detail: 'Grouped downstream ALB 5xx warnings under prod-aurora-01.',
    timestamp: '7m ago',
    tone: 'amber',
    agentId: 'knowledge-discovery',
    payload: 'Alert correlation linked connection wait-queue growth 2 minutes prior to checkout latency spikes.',
  },
  {
    id: 'act-4',
    module: 'AI FinOps',
    title: 'SLM router hit 78% triage share',
    detail: 'Reduced estimated inference token usage by 61% vs all-LLM.',
    timestamp: '12m ago',
    tone: 'emerald',
    agentId: 'research-insights',
    payload: 'Median triage decision latency held steady at 280ms across routine classification queues.',
  },
];

export const STREAMING_ACTIVITY_POOL: Array<Omit<DemoActivity, 'id' | 'timestamp'>> = [
  {
    module: 'Skills & SOPs',
    title: 'New SOP chunk batch completed',
    detail: 'Kubernetes Pod OOMKilled runbook validation progressed.',
    tone: 'emerald',
    documentId: 'doc-k8s-oom',
    agentId: 'doc-intelligence',
    payload: 'Extracted CrashLoopBackOff exit code 137 check and linked to Knowledge Discovery Agent.',
  },
  {
    module: 'Observability',
    title: 'Prometheus scrape cycle completed',
    detail: 'Ingested 840k metrics/m across EKS & PgBouncer collectors.',
    tone: 'sky',
    agentId: 'research-insights',
    payload: 'Zero dropped streams detected across us-east-1 and eu-central-1 collector shards.',
  },
  {
    module: 'Remediation',
    title: 'Kafka rebalance playbook check passed',
    detail: 'Quorum and ISR safety checks confirmed nominal.',
    tone: 'amber',
    agentId: 'workflow-automation',
    payload: 'Standby broker headroom verified at 41% before rebalancing partition offset skew.',
  },
  {
    module: 'Audit & Compliance',
    title: 'Demo execution record sealed',
    detail: 'SHA-256 verification hash attached to activity log.',
    tone: 'sky',
    documentId: 'doc-canary-policy',
    agentId: 'doc-intelligence',
    payload: 'Simulated policy trace recorded under SOC 2 dual-approval preview schema.',
  },
];

export const DEMO_METRICS_BY_VIEW: Record<DashboardView, DemoMetricTile[]> = {
  overview: [
    { label: 'Events / min', target: 143.7, decimals: 1, suffix: 'k', baseDelta: 6.4, deltaUnit: '% vs baseline', deltaSignPositive: true, stroke: '#38BDF8', seedHistory: [34, 42, 38, 52, 48, 60, 56, 68, 64, 72, 70, 78] },
    { label: 'Tasks Completed', target: 4669, decimals: 0, baseDelta: 18.2, deltaUnit: '% automated', deltaSignPositive: true, stroke: '#60A5FA', seedHistory: [28, 36, 42, 39, 54, 62, 58, 70, 68, 76, 82, 86] },
    { label: 'Mean MTTR', target: 4.19, decimals: 2, suffix: 's', baseDelta: -82.0, deltaUnit: '% vs manual', deltaSignPositive: false, stroke: '#34D399', seedHistory: [84, 76, 68, 72, 58, 52, 56, 44, 40, 34, 30, 26] },
    { label: 'SOPs Indexed', target: 42, decimals: 0, baseDelta: 9.3, deltaUnit: '% ready', deltaSignPositive: true, stroke: '#F59E0B', seedHistory: [40, 44, 48, 52, 58, 56, 64, 70, 72, 76, 80, 84] },
  ],
  agents: [
    { label: 'Active Agents', target: 4, decimals: 0, baseDelta: 0, deltaUnit: ' orchestrated', deltaSignPositive: true, stroke: '#38BDF8', seedHistory: [52, 58, 54, 62, 66, 64, 72, 76, 74, 80, 84, 86] },
    { label: 'Steps Executed', target: 587, decimals: 0, baseDelta: 14.2, deltaUnit: '% demo run', deltaSignPositive: true, stroke: '#60A5FA', seedHistory: [36, 44, 48, 52, 58, 62, 68, 70, 76, 80, 82, 88] },
    { label: 'Avg Turnaround', target: 4.2, decimals: 1, suffix: 's', baseDelta: -64.0, deltaUnit: '% latency', deltaSignPositive: false, stroke: '#34D399', seedHistory: [78, 72, 66, 62, 56, 52, 48, 44, 40, 36, 32, 28] },
    { label: 'Verified Cites', target: 100, decimals: 0, suffix: '%', baseDelta: 0, deltaUnit: ' grounded', deltaSignPositive: true, stroke: '#F59E0B', seedHistory: [70, 74, 78, 80, 82, 86, 88, 90, 92, 94, 96, 98] },
  ],
  documents: [
    { label: 'Uploaded SOPs', target: 42, decimals: 0, baseDelta: 12.0, deltaUnit: '% this month', deltaSignPositive: true, stroke: '#38BDF8', seedHistory: [42, 48, 52, 58, 60, 64, 68, 70, 74, 76, 78, 82] },
    { label: 'Indexed Chunks', target: 229, decimals: 0, baseDelta: 8.4, deltaUnit: '% extracted', deltaSignPositive: true, stroke: '#34D399', seedHistory: [38, 46, 52, 56, 64, 68, 72, 74, 80, 84, 86, 90] },
    { label: 'Extracted Skills', target: 18, decimals: 0, baseDelta: 0, deltaUnit: ' policy-ready', deltaSignPositive: true, stroke: '#60A5FA', seedHistory: [46, 48, 52, 56, 60, 62, 64, 68, 72, 76, 78, 80] },
    { label: 'Queue Pending', target: 2, decimals: 0, baseDelta: -1, deltaUnit: ' processing', deltaSignPositive: false, stroke: '#F59E0B', seedHistory: [70, 64, 58, 60, 48, 42, 40, 34, 32, 26, 22, 18] },
  ],
  sources: [
    { label: 'Connected', target: 8, decimals: 0, baseDelta: 100, deltaUnit: '% configured', deltaSignPositive: true, stroke: '#38BDF8', seedHistory: [52, 54, 56, 60, 62, 64, 66, 68, 70, 72, 74, 76] },
    { label: 'Metrics / s', target: 2.4, decimals: 1, suffix: 'M', baseDelta: 12.1, deltaUnit: '% stream rate', deltaSignPositive: true, stroke: '#34D399', seedHistory: [36, 42, 46, 44, 58, 62, 60, 74, 78, 76, 84, 88] },
    { label: 'Ingest Lag', target: 21, decimals: 0, suffix: 'ms', baseDelta: -14.2, deltaUnit: '% p95 nominal', deltaSignPositive: false, stroke: '#F59E0B', seedHistory: [68, 62, 66, 56, 52, 48, 50, 42, 38, 36, 32, 28] },
    { label: 'Dropped Feeds', target: 0, decimals: 0, baseDelta: 0, deltaUnit: ' healthy', deltaSignPositive: true, stroke: '#60A5FA', seedHistory: [20, 18, 16, 14, 14, 12, 12, 10, 10, 10, 10, 10] },
  ],
  analytics: [
    { label: 'SLM Routed', target: 78, decimals: 0, suffix: '%', baseDelta: 5.2, deltaUnit: '% low-latency', deltaSignPositive: true, stroke: '#34D399', seedHistory: [44, 48, 54, 58, 62, 66, 70, 72, 76, 78, 80, 84] },
    { label: 'Token Save', target: 61, decimals: 0, suffix: '%', baseDelta: 8.6, deltaUnit: '% vs all-LLM', deltaSignPositive: true, stroke: '#F59E0B', seedHistory: [38, 44, 48, 52, 56, 58, 62, 66, 68, 72, 76, 80] },
    { label: 'Router p50', target: 280, decimals: 0, suffix: 'ms', baseDelta: -11.4, deltaUnit: '% decision time', deltaSignPositive: false, stroke: '#38BDF8', seedHistory: [76, 72, 68, 62, 58, 54, 50, 46, 42, 38, 34, 30] },
    { label: 'Noise Cut', target: 84, decimals: 0, suffix: '%', baseDelta: 4.1, deltaUnit: '% alert storm', deltaSignPositive: true, stroke: '#60A5FA', seedHistory: [52, 56, 60, 62, 68, 70, 74, 76, 80, 82, 84, 86] },
  ],
};

export const DEMO_LAYER_BARS = [
  { label: 'K8s', a: 54, b: 78 },
  { label: 'RDS', a: 66, b: 84 },
  { label: 'Kafka', a: 46, b: 68 },
  { label: 'Edge', a: 72, b: 90 },
  { label: 'AI GW', a: 58, b: 76 },
];

export const DEMO_DRIVERS = [
  { name: 'payments-api', pct: 84, color: 'from-amber-400 to-sky-400' },
  { name: 'prod-aurora-01', pct: 72, color: 'from-amber-400 to-blue-500' },
  { name: 'triage-slm-8b', pct: 78, color: 'from-emerald-400 to-sky-400' },
  { name: 'kafka-mesh-02', pct: 56, color: 'from-blue-500 to-sky-400' },
];
