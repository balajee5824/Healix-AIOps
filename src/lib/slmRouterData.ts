import {
  AIModelTier,
  SLMModelName,
  LLMModelName,
  TaskComplexity,
  ServiceCriticality,
  ModelRoutingDecision,
  ContextCompressionMetrics,
  AlertStormGroup,
  HistoricalIncidentMemoryItem,
  SLMIncidentDiagnosis,
  ModelRouterAdminConfig,
  ServiceCriticalityPolicy
} from '../types';
import {
  auth,
  db,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  cleanFirestoreData,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { ensureTenantDomainSeeded } from './firestoreSeed';

// ==========================================
// DEFAULT ADMIN CONFIGURATION
// ==========================================

export const DEFAULT_ROUTER_CONFIG: ModelRouterAdminConfig = {
  slmConfidenceThreshold: 80,
  criticalIncidentThreshold: 90,
  maxSlmProcessingTimeSec: 5,
  maxContextSizeTokens: 8192,
  llmEscalationEnabled: true,
  humanApprovalRequiredForMediumRisk: false,
  humanApprovalRequiredForHighRisk: true,
  costOptimizationMode: 'Balanced',
  slmPricePer1MInputUSD: 0.15,
  slmPricePer1MOutputUSD: 0.60,
  llmPricePer1MInputUSD: 2.50,
  llmPricePer1MOutputUSD: 10.00,
};

// ==========================================
// SERVICE CRITICALITY POLICIES
// ==========================================

export const DEFAULT_SERVICE_POLICIES: ServiceCriticalityPolicy[] = [
  {
    id: 'policy-checkout',
    serviceName: 'checkout-service',
    environment: 'production',
    criticality: 'Tier-1 Mission-Critical',
    minConfidenceForSLMAutoHeal: 92,
    requireApprovalForAnyAction: true,
    preferredSLM: 'Llama-3.2-3B-Instruct',
    fallbackLLM: 'Gemini-4-Neon',
    teamOwner: 'Core Commerce SRE'
  },
  {
    id: 'policy-auth',
    serviceName: 'user-auth-gateway',
    environment: 'production',
    criticality: 'Tier-1 Mission-Critical',
    minConfidenceForSLMAutoHeal: 90,
    requireApprovalForAnyAction: true,
    preferredSLM: 'Phi-3.5-mini-Instruct',
    fallbackLLM: 'Gemini-4-Neon',
    teamOwner: 'Identity & Security'
  },
  {
    id: 'policy-payments',
    serviceName: 'payments-processor',
    environment: 'production',
    criticality: 'Tier-1 Mission-Critical',
    minConfidenceForSLMAutoHeal: 95,
    requireApprovalForAnyAction: true,
    preferredSLM: 'Mistral-7B-AIOps-v2',
    fallbackLLM: 'Gemini-4-Neon',
    teamOwner: 'Payment Platform'
  },
  {
    id: 'policy-search',
    serviceName: 'catalog-search-api',
    environment: 'production',
    criticality: 'Tier-2 Business-Core',
    minConfidenceForSLMAutoHeal: 80,
    requireApprovalForAnyAction: false,
    preferredSLM: 'Gemma-2-2B-IT',
    fallbackLLM: 'Gemini-4-Neon',
    teamOwner: 'Discovery & Search'
  },
  {
    id: 'policy-notifications',
    serviceName: 'notification-dispatch',
    environment: 'production',
    criticality: 'Tier-2 Business-Core',
    minConfidenceForSLMAutoHeal: 80,
    requireApprovalForAnyAction: false,
    preferredSLM: 'Gemma-2-2B-IT',
    fallbackLLM: 'Gemini-4-Neon',
    teamOwner: 'Messaging Team'
  },
  {
    id: 'policy-logging',
    serviceName: 'fluentd-log-collector',
    environment: 'production',
    criticality: 'Tier-3 Internal-NonProd',
    minConfidenceForSLMAutoHeal: 70,
    requireApprovalForAnyAction: false,
    preferredSLM: 'Gemma-2-2B-IT',
    fallbackLLM: 'Gemini-4-Neon',
    teamOwner: 'Infra Core'
  },
  {
    id: 'policy-staging',
    serviceName: 'all-staging-services',
    environment: 'staging',
    criticality: 'Tier-3 Internal-NonProd',
    minConfidenceForSLMAutoHeal: 65,
    requireApprovalForAnyAction: false,
    preferredSLM: 'Phi-3.5-mini-Instruct',
    fallbackLLM: 'Gemini-4-Neon',
    teamOwner: 'QA & Staging'
  }
];

// ==========================================
// HISTORICAL INCIDENT MEMORY BANK
// ==========================================

export const HISTORICAL_INCIDENT_MEMORY: HistoricalIncidentMemoryItem[] = [
  {
    id: 'INC-2841',
    title: 'Database Connection Pool Starvation under Black Friday Peak',
    similarityPercent: 92,
    symptoms: [
      'Checkout API latency increased 310%',
      'PostgreSQL connection utilization reached 98%',
      'Active connection queue timeout errors in application logs',
      'Recent deployment of checkout-service'
    ],
    rootCause: 'Connection pool maximum size (100) exhausted due to unclosed connection leak in newly deployed checkout v8.1 database client initialization',
    affectedServices: ['checkout-service', 'inventory-api', 'cart-worker'],
    recentDeployment: 'checkout-service v8.1 (6m prior)',
    resolutionSummary: 'Auto-scaled PgBouncer connection pool max capacity from 100 to 250, drained stalled idle connections, and scheduled patch deploy.',
    remediationAction: 'PgBouncer Pool Rescale & Idle Connection Flush',
    timeToResolveMinutes: 14,
    aiConfidence: 93,
    modelUsed: 'Llama-3.2-3B-Instruct (SLM)',
    humanFeedbackRating: 5,
    humanReviewer: 'Sarah Jenkins (Principal SRE)',
    resolvedDate: '2026-06-18T14:32:00Z'
  },
  {
    id: 'INC-3105',
    title: 'Global Payment Gateway 504 Gateway Timeout Cascade',
    similarityPercent: 94,
    symptoms: [
      'Stripe & Adyen webhook timeout errors',
      '37 downstream microservices experiencing circuit breaker half-open transitions',
      'Ingress gateway thread pool saturation'
    ],
    rootCause: 'Upstream merchant acquirer TLS handshake latency spike caused ingress buffer exhaustion across 37 services simultaneously',
    affectedServices: ['payments-processor', 'checkout-service', 'subscription-billing', 'mobile-api-gateway'],
    resolutionSummary: 'Switched primary payment routing to secondary European acquirer via Envoy dynamic route weight toggle, isolating stalled socket threads.',
    remediationAction: 'Payment Route Failover to Secondary Acquirer',
    timeToResolveMinutes: 11,
    aiConfidence: 89,
    modelUsed: 'Gemini-4-Neon (Escalated LLM)',
    humanFeedbackRating: 5,
    humanReviewer: 'Marcus Vance (VP Infrastructure)',
    resolvedDate: '2026-07-04T09:15:00Z'
  },
  {
    id: 'INC-1920',
    title: 'Canary Deployment Memory Leak in User Auth Service',
    similarityPercent: 89,
    symptoms: [
      'auth-service pod memory utilization steadily rising to 99%',
      'Kubernetes OOMKilled events on canary pods',
      'JWT token verification latency degraded by 450%'
    ],
    rootCause: 'Unbounded in-memory LRU cache in auth-service v2.1.4 holding cryptographic public keys without TTL eviction',
    affectedServices: ['user-auth-gateway', 'sso-broker'],
    recentDeployment: 'user-auth-service v2.1.4 (15m prior)',
    resolutionSummary: 'Automated rollback of canary deployment to v2.1.3 and memory ceiling reset via Helm release rollback.',
    remediationAction: 'Canary Deployment Rollback to v2.1.3',
    timeToResolveMinutes: 8,
    aiConfidence: 95,
    modelUsed: 'Phi-3.5-mini-Instruct (SLM)',
    humanFeedbackRating: 5,
    humanReviewer: 'Elena Rostova (Staff Security SRE)',
    resolvedDate: '2026-05-12T18:44:00Z'
  },
  {
    id: 'INC-2210',
    title: 'Redis Cluster Split-Brain & Key Eviction Spike',
    similarityPercent: 87,
    symptoms: [
      'Session cache misses jumped from 0.02% to 18.4%',
      'Redis master node latency spike in AZ us-east-1a',
      'Replication lag exceeding 45 seconds'
    ],
    rootCause: 'Inter-AZ packet loss caused Sentinel split-brain election loop with aggressive eviction policy',
    affectedServices: ['session-cache-redis', 'cart-worker'],
    resolutionSummary: 'Enforced quorum reset via Sentinel master override and bumped volatile-lru memory threshold.',
    remediationAction: 'Redis Quorum Reset & Cluster Failover',
    timeToResolveMinutes: 6,
    aiConfidence: 96,
    modelUsed: 'Llama-3.2-3B-Instruct (SLM)',
    humanFeedbackRating: 4,
    humanReviewer: 'David Chen (Senior SRE)',
    resolvedDate: '2026-04-29T21:05:00Z'
  },
  {
    id: 'INC-1442',
    title: 'Elasticsearch Cluster Read-Only Due to Low Watermark Disk Threshold',
    similarityPercent: 85,
    symptoms: [
      'Logging ingestion buffer stalled with HTTP 429 Too Many Requests',
      'Disk utilization on hot data nodes reached 86%',
      'Index write block enabled automatically by ES cluster'
    ],
    rootCause: 'Unmonitored debug logging flood filled 500GB EBS volumes on data-01 through data-04',
    affectedServices: ['fluentd-log-collector', 'elasticsearch-hot-cluster'],
    resolutionSummary: 'Purged indices older than 30 days and expanded EBS volumes from 500GB to 1TB using AWS ModifyVolume API.',
    remediationAction: 'Index Prune & EBS Hot Volume Expansion',
    timeToResolveMinutes: 9,
    aiConfidence: 94,
    modelUsed: 'Gemma-2-2B-IT (SLM)',
    humanFeedbackRating: 5,
    humanReviewer: 'Jordan Lee (DevOps Engineer)',
    resolvedDate: '2026-03-10T11:20:00Z'
  }
];

// ==========================================
// ALERT STORM DATASET
// ==========================================

export const SIMULATED_ALERT_STORM: AlertStormGroup = {
  id: 'storm-db-cascade-01',
  rootIncidentTitle: 'database-primary Connection Starvation & Thread Saturation',
  rootCause: 'database-primary unavailable / connection pool exhausted (98% utilization)',
  totalAlertsIngested: 4000,
  suppressedDuplicateAlerts: 3842,
  affectedServicesCount: 37,
  affectedServices: [
    'checkout-service', 'payments-processor', 'cart-worker', 'inventory-api',
    'orders-dispatch', 'subscription-billing', 'customer-profile', 'notification-dispatch',
    'invoice-generator', 'recommendations-v2', 'shipping-calculator', 'tax-engine'
  ],
  noiseReductionPercent: 96.05,
  rootCauseAlert: {
    id: 'alert-root-001',
    service: 'database-primary (Aurora PostgreSQL)',
    alertType: 'root_cause',
    message: 'CRITICAL: aurora-pg-master connection pool saturation at 98.4% (984/1000 conns). Active waiting threads: 412.',
    timestamp: '10:43:02 UTC',
    source: 'AWS CloudWatch / RDS Performance Insights',
    severity: 'critical',
    suppressed: false
  },
  symptoms: [
    {
      id: 'alert-sym-001',
      service: 'checkout-service',
      alertType: 'symptom',
      message: 'HTTP 500 Internal Server Error rate spiked to 12.4% (Threshold: 0.5%)',
      timestamp: '10:43:18 UTC',
      source: 'Envoy Ingress Metrics',
      severity: 'critical',
      suppressed: false
    },
    {
      id: 'alert-sym-002',
      service: 'checkout-service',
      alertType: 'symptom',
      message: 'P99 Latency increased from 45ms to 1,420ms (+300%)',
      timestamp: '10:43:22 UTC',
      source: 'OpenTelemetry Trace Collector',
      severity: 'critical',
      suppressed: false
    },
    {
      id: 'alert-sym-003',
      service: 'payments-processor',
      alertType: 'symptom',
      message: 'Database query timeout after 5000ms: SELECT * FROM payment_intents WHERE user_id = $1',
      timestamp: '10:43:35 UTC',
      source: 'Application Log Stream',
      severity: 'warning',
      suppressed: false
    },
    {
      id: 'alert-sym-004',
      service: 'cart-worker',
      alertType: 'symptom',
      message: 'Redis session save deferred due to pending DB transaction lock',
      timestamp: '10:43:40 UTC',
      source: 'Celery / Redis Worker',
      severity: 'warning',
      suppressed: false
    }
  ],
  downstreamEffects: [
    {
      id: 'alert-down-001',
      service: 'inventory-api',
      alertType: 'downstream_effect',
      message: 'Circuit breaker tripped to OPEN state for dependency: database-primary',
      timestamp: '10:43:55 UTC',
      source: 'Resilience4j / Envoy',
      severity: 'warning',
      suppressed: false
    },
    {
      id: 'alert-down-002',
      service: 'orders-dispatch',
      alertType: 'downstream_effect',
      message: 'Kafka consumer lag increased by 14,200 messages due to blocked commit pipeline',
      timestamp: '10:44:05 UTC',
      source: 'Burrow / Kafka Exporter',
      severity: 'warning',
      suppressed: false
    },
    {
      id: 'alert-down-003',
      service: 'notification-dispatch',
      alertType: 'downstream_effect',
      message: 'Order confirmation emails queued in Redis backlog',
      timestamp: '10:44:12 UTC',
      source: 'BullMQ Queue Monitor',
      severity: 'info',
      suppressed: false
    }
  ],
  duplicatesSample: [
    {
      id: 'alert-dup-001',
      service: 'checkout-service',
      alertType: 'duplicate',
      message: 'Connection pool exhausted: unable to acquire connection in 3000ms (Repeated 1,280x)',
      timestamp: '10:43:10 - 10:47:00 UTC',
      source: 'HikariCP Connection Pool',
      severity: 'critical',
      suppressed: true
    },
    {
      id: 'alert-dup-002',
      service: 'payments-processor',
      alertType: 'duplicate',
      message: 'HTTP 504 Gateway Timeout downstream span (Repeated 1,410x)',
      timestamp: '10:43:15 - 10:47:00 UTC',
      source: 'AWS ALB Target Group',
      severity: 'warning',
      suppressed: true
    },
    {
      id: 'alert-dup-003',
      service: 'cart-worker',
      alertType: 'duplicate',
      message: 'Transaction rollback event (Repeated 1,152x)',
      timestamp: '10:43:20 - 10:47:00 UTC',
      source: 'PostgreSQL Application Driver',
      severity: 'warning',
      suppressed: true
    }
  ],
  independentIncidents: [
    {
      id: 'alert-ind-001',
      service: 'cdn-static-assets',
      alertType: 'independent',
      message: 'CloudFront SSL certificate expiring in 14 days (Unrelated to DB cascade)',
      timestamp: '10:42:00 UTC',
      source: 'AWS Certificate Manager',
      severity: 'info',
      suppressed: false
    },
    {
      id: 'alert-ind-002',
      service: 'internal-wiki',
      alertType: 'independent',
      message: 'Staging Confluence pod restart during scheduled rolling update',
      timestamp: '10:41:30 UTC',
      source: 'Kubernetes Kubelet',
      severity: 'info',
      suppressed: false
    }
  ]
};

// ==========================================
// SIMULATED INCIDENTS WITH FULL INTELLIGENCE
// ==========================================

export const SIMULATED_INCIDENTS: SLMIncidentDiagnosis[] = [
  {
    id: 'inc-diag-checkout-01',
    incidentId: 'INC-4921',
    title: 'Checkout API Latency Increased by 300% & DB Connection Pool Starvation',
    service: 'checkout-service',
    serviceCriticality: 'Tier-1 Mission-Critical',
    cluster: 'us-east-prod-eks-01',
    currentStep: 'RECOMMENDATION',
    modelTier: 'SLM',
    modelName: 'Llama-3.2-3B-Instruct (AIOps Fine-Tuned)',
    confidence: 93,
    preliminaryHypothesis: 'Latency increase began 6 minutes after checkout-service v8.2 deployment. 87% of errors originate from database connection pool exhaustion. Similar incident found: INC-2841.',
    rootCauseFound: 'PgBouncer connection pool max capacity (100) saturated following checkout-service v8.2 rollout due to missing connection close in transaction interceptor.',
    evidencePoints: [
      {
        label: 'Recent Deployment',
        telemetryValue: 'checkout-service v8.2 deployed 6 minutes before incident onset (10:37 UTC)',
        status: 'anomaly',
        source: 'ArgoCD Deployment Audit'
      },
      {
        label: 'Database Pool Utilization',
        telemetryValue: '98.4% (984 / 1000 max server connections occupied)',
        status: 'critical',
        source: 'AWS RDS Performance Insights'
      },
      {
        label: 'Latency Spike',
        telemetryValue: 'P99 Latency jumped from 45ms to 1,420ms (+305%)',
        status: 'critical',
        source: 'Datadog APM & OpenTelemetry'
      },
      {
        label: 'Application Error Code',
        telemetryValue: 'CONNECTION_POOL_EXHAUSTED (87.2% of all 5xx errors)',
        status: 'critical',
        source: 'Logstash / Elasticsearch'
      },
      {
        label: 'Service Dependency Impact',
        telemetryValue: 'payments-processor and cart-worker queueing DB queries',
        status: 'anomaly',
        source: 'eBPF Service Dependency Graph'
      }
    ],
    contextCompression: {
      rawEventsCount: 482391,
      relevantEventsCount: 4821,
      contextReductionPercent: 99.0,
      estimatedTokenSavingsPercent: 87.4,
      rawInputTokens: 648000,
      compressedTokens: 81200,
      structuredIncidentContext: {
        affected_service: 'checkout',
        severity: 'critical',
        error_rate: '12.4%',
        latency_change: '+300%',
        incident_started: '10:43 UTC',
        recent_deployment: 'checkout-v8.2',
        suspected_dependency: 'database-primary',
        top_error: 'connection_pool_exhausted',
        similar_incidents: 3,
        confidence: 0.93,
        evidence_signals: [
          'DB connection utilization 98%',
          'Checkout latency +300%',
          'Error code: CONNECTION_POOL_EXHAUSTED',
          'Deployment occurred 6 minutes before incident'
        ]
      }
    },
    historicalMatches: [
      HISTORICAL_INCIDENT_MEMORY[0], // INC-2841 (92% match)
      HISTORICAL_INCIDENT_MEMORY[3]  // INC-2210 (54% match)
    ],
    recommendedAction: 'Increase PgBouncer database connection pool capacity from 100 → 250 and recycle idle connection pools.',
    actionRisk: 'medium',
    requiresHumanApproval: true,
    approvalStatus: 'pending',
    remediationStatus: 'idle',
    remediationLog: [],
    verificationMetrics: [
      {
        metricName: 'Checkout API P99 Latency',
        preIncidentBaseline: '45 ms',
        duringIncidentPeak: '1,420 ms',
        postRemediationCurrent: 'Pending Remediation',
        expectedThreshold: '< 80 ms',
        status: 'unhealthy'
      },
      {
        metricName: 'Checkout HTTP 5xx Error Rate',
        preIncidentBaseline: '0.04%',
        duringIncidentPeak: '12.4%',
        postRemediationCurrent: 'Pending Remediation',
        expectedThreshold: '< 0.10%',
        status: 'unhealthy'
      },
      {
        metricName: 'PostgreSQL Active Connections',
        preIncidentBaseline: '280 / 1000 (28%)',
        duringIncidentPeak: '984 / 1000 (98.4%)',
        postRemediationCurrent: 'Pending Remediation',
        expectedThreshold: '< 600 / 1000 (60%)',
        status: 'unhealthy'
      }
    ],
    isEscalated: false,
    whyRoutedToSLM: 'Task matched known incident pattern (INC-2841: 92% similarity). Required structured context was compact (4.8K events). Historical SLM accuracy for database connection pool exhaustion is 97.4%.',
    whyRecommendationMade: 'Based on INC-2841 resolution, increasing pool capacity restored nominal traffic in 14 minutes without service downtime.'
  },
  {
    id: 'inc-diag-auth-02',
    incidentId: 'INC-4922',
    title: 'Auth Gateway Pod CrashLoopBackOff & High Memory Pressure',
    service: 'user-auth-gateway',
    serviceCriticality: 'Tier-1 Mission-Critical',
    cluster: 'us-east-prod-eks-01',
    currentStep: 'ANALYZED',
    modelTier: 'LLM',
    modelName: 'Gemini-4-Neon (Escalated from SLM)',
    confidence: 88,
    preliminaryHypothesis: 'SLM initially calculated 74% confidence due to conflicting signals between CPU throttling and memory leak. Automatically escalated to Gemini-4-Neon for multi-step reasoning.',
    rootCauseFound: 'Rapid unevicted cryptographic key caching in canary v2.1.4 under TLS certificate rotation triggered continuous OOMKills.',
    evidencePoints: [
      {
        label: 'Pod Status',
        telemetryValue: '6 of 12 pods in CrashLoopBackOff (exit code 137 OOMKilled)',
        status: 'critical',
        source: 'Kubernetes Kubelet / Events'
      },
      {
        label: 'Memory Growth Rate',
        telemetryValue: '+180MB/min linear growth on user-auth pods',
        status: 'critical',
        source: 'Prometheus container_memory_working_set_bytes'
      },
      {
        label: 'SLM Initial Confidence',
        telemetryValue: '74% (Below 80% threshold -> Triggered LLM Escalation)',
        status: 'anomaly',
        source: 'Healix Model Router'
      }
    ],
    contextCompression: {
      rawEventsCount: 215400,
      relevantEventsCount: 3120,
      contextReductionPercent: 98.5,
      estimatedTokenSavingsPercent: 86.2,
      rawInputTokens: 380000,
      compressedTokens: 52400,
      structuredIncidentContext: {
        affected_service: 'user-auth-gateway',
        severity: 'critical',
        error_rate: '8.7%',
        latency_change: '+450%',
        incident_started: '11:15 UTC',
        recent_deployment: 'auth-service v2.1.4',
        suspected_dependency: 'crypto-key-store',
        top_error: 'OOMKilled_exit_137',
        similar_incidents: 2,
        confidence: 0.88,
        evidence_signals: [
          'Pod Exit 137 OOMKilled',
          'Linear memory growth +180MB/min',
          'Canary v2.1.4 rollout in progress'
        ]
      }
    },
    historicalMatches: [
      HISTORICAL_INCIDENT_MEMORY[2] // INC-1920 (89% match)
    ],
    recommendedAction: 'Roll back user-auth-gateway canary deployment from v2.1.4 to v2.1.3 and trigger zero-downtime rolling restart.',
    actionRisk: 'high',
    requiresHumanApproval: true,
    approvalStatus: 'pending',
    remediationStatus: 'idle',
    remediationLog: [],
    verificationMetrics: [
      {
        metricName: 'Auth Pod Ready Count',
        preIncidentBaseline: '12 / 12 (100%)',
        duringIncidentPeak: '6 / 12 (50%)',
        postRemediationCurrent: 'Pending Remediation',
        expectedThreshold: '12 / 12',
        status: 'unhealthy'
      },
      {
        metricName: 'Pod Memory Usage',
        preIncidentBaseline: '420 MB',
        duringIncidentPeak: '1,024 MB (Limit Reached)',
        postRemediationCurrent: 'Pending Remediation',
        expectedThreshold: '< 600 MB',
        status: 'unhealthy'
      }
    ],
    isEscalated: true,
    whyRoutedToSLM: 'Initially routed to Phi-3.5-mini for fast classification.',
    whyEscalated: 'SLM confidence dropped below configured threshold (74% < 80%) because memory growth was masked by simultaneous CPU throttling events. Escalated to Gemini-4-Neon for multi-variable causal reasoning.',
    whyRecommendationMade: 'Rollback to v2.1.3 immediately ceases the unevicted memory growth as proven by historical INC-1920.'
  },
  {
    id: 'inc-diag-redis-03',
    incidentId: 'INC-4923',
    title: 'Redis Cache Cluster Split-Brain & Key Eviction Spike',
    service: 'session-cache-redis',
    serviceCriticality: 'Tier-2 Business-Core',
    cluster: 'us-west-prod-cache',
    currentStep: 'VERIFIED',
    modelTier: 'SLM',
    modelName: 'Mistral-7B-AIOps-v2 (SLM)',
    confidence: 96,
    preliminaryHypothesis: 'Transient inter-AZ network blip caused split-brain Sentinel election. Key eviction count surged 400x.',
    rootCauseFound: 'Sentinel node in AZ-b declared false timeout during network micro-partition.',
    evidencePoints: [
      {
        label: 'Eviction Spike',
        telemetryValue: '4,210 keys evicted/sec (Baseline: 8 keys/sec)',
        status: 'critical',
        source: 'Redis INFO stats'
      },
      {
        label: 'Network Telemetry',
        telemetryValue: 'Inter-AZ packet loss 1.2% in us-west-2a to 2b',
        status: 'anomaly',
        source: 'AWS Network Monitor'
      }
    ],
    contextCompression: {
      rawEventsCount: 94200,
      relevantEventsCount: 1420,
      contextReductionPercent: 98.4,
      estimatedTokenSavingsPercent: 88.0,
      rawInputTokens: 142000,
      compressedTokens: 17040,
      structuredIncidentContext: {
        affected_service: 'session-cache-redis',
        severity: 'warning',
        error_rate: '2.1%',
        latency_change: '+85%',
        incident_started: '08:20 UTC',
        recent_deployment: 'None',
        suspected_dependency: 'network-az-mesh',
        top_error: 'READONLY_You_cant_write',
        similar_incidents: 4,
        confidence: 0.96,
        evidence_signals: ['Eviction rate 4,210/s', 'Inter-AZ packet loss 1.2%']
      }
    },
    historicalMatches: [
      HISTORICAL_INCIDENT_MEMORY[3] // INC-2210 (87% match)
    ],
    recommendedAction: 'Enforce Sentinel master quorum reassignment and reset volatile-lru eviction ceiling.',
    actionRisk: 'low',
    requiresHumanApproval: false,
    approvalStatus: 'approved',
    approvedBy: 'Autonomous Policy (Tier-2 Service & High Confidence)',
    approvedAt: '2026-09-10T08:22:15Z',
    remediationStatus: 'completed',
    remediationLog: [
      '[08:22:16] Triggered Redis Sentinel failover reset on sentinel-02',
      '[08:22:18] Primary master confirmed at redis-node-01.us-west-2a',
      '[08:22:20] Eviction threshold restored; cache hit ratio recovered to 99.8%',
      '[08:22:25] Verification checks passed completely'
    ],
    verificationMetrics: [
      {
        metricName: 'Cache Hit Ratio',
        preIncidentBaseline: '99.8%',
        duringIncidentPeak: '81.6%',
        postRemediationCurrent: '99.8%',
        expectedThreshold: '> 99.0%',
        status: 'restored'
      },
      {
        metricName: 'Key Eviction Rate',
        preIncidentBaseline: '8 / sec',
        duringIncidentPeak: '4,210 / sec',
        postRemediationCurrent: '6 / sec',
        expectedThreshold: '< 20 / sec',
        status: 'restored'
      },
      {
        metricName: 'Redis Response Latency',
        preIncidentBaseline: '1.2 ms',
        duringIncidentPeak: '48.5 ms',
        postRemediationCurrent: '1.4 ms',
        expectedThreshold: '< 5.0 ms',
        status: 'restored'
      }
    ],
    isEscalated: false,
    whyRoutedToSLM: 'Simple well-documented operational pattern. Low risk level, Tier-2 service policy permits autonomous SLM resolution when confidence > 80%.',
    whyRecommendationMade: 'Direct match with proven playbook SOP-REDIS-04 and INC-2210.'
  }
];

// ==========================================
// DYNAMIC MODEL ROUTER EVALUATION ENGINE
// ==========================================

export interface RouterEvaluationInput {
  taskDescription: string;
  serviceName: string;
  complexity: TaskComplexity;
  severity: 'info' | 'warning' | 'critical' | 'disaster';
  rawEventCount: number;
  requiresMultiStepReasoning: boolean;
  isSensitiveData: boolean;
  latencyConstraintMs: number; // e.g. 250ms
  historicalAccuracyPercent: number; // e.g. 96%
}

export function evaluateModelRoute(
  input: RouterEvaluationInput,
  config: ModelRouterAdminConfig,
  policies: ServiceCriticalityPolicy[]
): ModelRoutingDecision {
  const servicePolicy = policies.find(p => p.serviceName === input.serviceName) || policies[0];
  const isTier1 = servicePolicy.criticality === 'Tier-1 Mission-Critical';
  
  // Calculate factor scores (0 - 100, where higher score indicates LLM necessity)
  const factors = [
    {
      name: 'Task Complexity',
      weight: 0.25,
      score: input.complexity === 'simple_repetitive' ? 10 :
             input.complexity === 'medium_diagnostic' ? 45 :
             input.complexity === 'complex_reasoning' ? 85 : 95,
      favor: (input.complexity === 'simple_repetitive' || input.complexity === 'medium_diagnostic') ? ('SLM' as const) : ('LLM' as const),
      explanation: input.complexity === 'simple_repetitive' 
        ? 'Repetitive pattern matching fits SLM parameter capacity perfectly'
        : 'Multi-variable causal diagnosis benefits from deep reasoning'
    },
    {
      name: 'Required Context Size',
      weight: 0.15,
      score: input.rawEventCount > 100000 ? 80 : input.rawEventCount > 10000 ? 40 : 15,
      favor: input.rawEventCount < 50000 ? ('SLM' as const) : ('LLM' as const),
      explanation: `${input.rawEventCount.toLocaleString()} raw events filtered into compact structured representation`
    },
    {
      name: 'Historical Model Accuracy',
      weight: 0.15,
      score: input.historicalAccuracyPercent >= 90 ? 15 : 75,
      favor: input.historicalAccuracyPercent >= 90 ? ('SLM' as const) : ('LLM' as const),
      explanation: `Historical SLM accuracy for this incident signature is ${input.historicalAccuracyPercent}%`
    },
    {
      name: 'Latency Requirements',
      weight: 0.15,
      score: input.latencyConstraintMs < 300 ? 10 : 60,
      favor: input.latencyConstraintMs < 500 ? ('SLM' as const) : ('LLM' as const),
      explanation: `Target latency ${input.latencyConstraintMs}ms favors fast localized SLM inference (~160ms)`
    },
    {
      name: 'Cost & Token Economics',
      weight: 0.10,
      score: config.costOptimizationMode === 'Aggressive Cost' ? 10 : config.costOptimizationMode === 'Balanced' ? 35 : 70,
      favor: 'SLM' as const,
      explanation: 'SLM inference cost is ~94% lower per token than flagship LLM'
    },
    {
      name: 'Security & Data Sensitivity',
      weight: 0.10,
      score: input.isSensitiveData ? 15 : 50,
      favor: input.isSensitiveData ? ('SLM' as const) : ('LLM' as const),
      explanation: input.isSensitiveData ? 'Sensitive data routed to private VPC-hosted SLM instance' : 'Public telemetry compliant with cloud LLM'
    },
    {
      name: 'Severity & Blast Radius',
      weight: 0.10,
      score: (input.severity === 'critical' || input.severity === 'disaster') ? (isTier1 ? 85 : 60) : 25,
      favor: (input.severity === 'critical' && isTier1) ? ('LLM' as const) : ('SLM' as const),
      explanation: `${servicePolicy.criticality} service under ${input.severity} severity status`
    }
  ];

  // Calculate weighted score
  const weightedScore = factors.reduce((acc, f) => acc + (f.score * f.weight), 0);
  
  let modelTier: AIModelTier = 'SLM';
  let modelSelected: string = servicePolicy.preferredSLM;
  let routingReason = '';
  let confidence = 94;
  let estimatedCostUSD = 0.0004;
  let latencyMs = 175;
  let isEscalated = false;
  let escalationReason: string | undefined = undefined;
  let requiresHumanApproval = false;

  if (input.requiresMultiStepReasoning || weightedScore > 65) {
    modelTier = 'LLM';
    modelSelected = servicePolicy.fallbackLLM;
    routingReason = 'Complex multi-step causal reasoning across service boundaries requires flagship LLM.';
    confidence = 91;
    estimatedCostUSD = 0.0380;
    latencyMs = 1420;
    requiresHumanApproval = input.severity === 'critical' || config.humanApprovalRequiredForHighRisk;
  } else if (weightedScore > 40 && isTier1) {
    // Medium complexity on Tier 1: SLM First with automatic escalation check
    modelTier = 'SLM';
    modelSelected = servicePolicy.preferredSLM;
    routingReason = 'Medium complexity on Tier-1 service: Routed to SLM first with dynamic escalation guard.';
    confidence = 86;
    estimatedCostUSD = 0.0005;
    latencyMs = 190;
    requiresHumanApproval = servicePolicy.requireApprovalForAnyAction;
  } else {
    // Simple / repetitive task -> SLM
    modelTier = 'SLM';
    modelSelected = servicePolicy.preferredSLM;
    routingReason = 'Known incident pattern + high historical confidence. Low complexity task handled optimally by SLM.';
    confidence = 96;
    estimatedCostUSD = 0.0003;
    latencyMs = 155;
    requiresHumanApproval = input.severity === 'critical' && config.humanApprovalRequiredForHighRisk;
  }

  // Simulated low confidence escalation scenario if score warrants
  if (modelTier === 'SLM' && confidence < config.slmConfidenceThreshold) {
    isEscalated = true;
    escalationReason = `SLM confidence (${confidence}%) fell below threshold (${config.slmConfidenceThreshold}%). Escalated to ${servicePolicy.fallbackLLM}.`;
    modelTier = 'LLM';
    modelSelected = servicePolicy.fallbackLLM;
    estimatedCostUSD = 0.0240;
    latencyMs = 1350;
  }

  return {
    id: `route-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    requestId: `REQ-${Math.floor(100000 + Math.random() * 900000)}`,
    timestamp: new Date().toLocaleTimeString(),
    incidentTitle: input.taskDescription,
    service: input.serviceName,
    taskType: input.complexity,
    taskComplexity: input.complexity,
    modelSelected,
    modelTier,
    routingReason,
    confidence,
    estimatedCostUSD,
    latencyMs,
    isEscalated,
    escalationReason,
    requiresHumanApproval,
    factors,
    simulated: true
  };
}

// ==========================================
// REAL-TIME ROUTER TELEMETRY & METRICS
// ==========================================

export interface AIRouterFleetStats {
  totalRequests: number;
  slmRequests: number;
  llmRequests: number;
  slmPercent: number;
  llmPercent: number;
  escalationCount: number;
  escalationRatePercent: number;
  avgConfidence: number;
  avgLatencyMs: number;
  avgSlmLatencyMs: number;
  avgLlmLatencyMs: number;
  estimatedMonthlySpendWithRoutingUSD: number;
  estimatedMonthlySpendWithoutRoutingUSD: number;
  monthlyCostSavingsUSD: number;
  costSavingsPercent: number;
  tokenSavingsPercent: number;
  incidentResolutionRatePercent: number;
  falsePositiveRatePercent: number;
  humanApprovalRatePercent: number;
  usageOverTime: {
    time: string;
    slmRequests: number;
    llmRequests: number;
    escalations: number;
  }[];
  costOverTime: {
    time: string;
    withRouting: number;
    withoutRouting: number;
    savings: number;
  }[];
  latencyOverTime: {
    time: string;
    slmLatency: number;
    llmLatency: number;
    fleetAvg: number;
  }[];
  confidenceDistribution: {
    range: string;
    count: number;
    model: 'SLM' | 'LLM';
  }[];
}

export const INITIAL_ROUTER_STATS: AIRouterFleetStats = {
  totalRequests: 1482000,
  slmRequests: 1304160,
  llmRequests: 177840,
  slmPercent: 88.0,
  llmPercent: 12.0,
  escalationCount: 41500,
  escalationRatePercent: 2.8,
  avgConfidence: 94.2,
  avgLatencyMs: 182,
  avgSlmLatencyMs: 165,
  avgLlmLatencyMs: 1420,
  estimatedMonthlySpendWithRoutingUSD: 3100,
  estimatedMonthlySpendWithoutRoutingUSD: 12400,
  monthlyCostSavingsUSD: 9300,
  costSavingsPercent: 75.0,
  tokenSavingsPercent: 87.4,
  incidentResolutionRatePercent: 98.6,
  falsePositiveRatePercent: 1.4,
  humanApprovalRatePercent: 8.5,
  usageOverTime: [
    { time: '00:00', slmRequests: 54000, llmRequests: 6200, escalations: 1200 },
    { time: '04:00', slmRequests: 42000, llmRequests: 4800, escalations: 950 },
    { time: '08:00', slmRequests: 98000, llmRequests: 14200, escalations: 3100 },
    { time: '12:00', slmRequests: 142000, llmRequests: 21000, escalations: 4800 },
    { time: '16:00', slmRequests: 135000, llmRequests: 19500, escalations: 4200 },
    { time: '20:00', slmRequests: 88000, llmRequests: 11400, escalations: 2400 }
  ],
  costOverTime: [
    { time: 'Mon', withRouting: 98, withoutRouting: 395, savings: 297 },
    { time: 'Tue', withRouting: 104, withoutRouting: 418, savings: 314 },
    { time: 'Wed', withRouting: 112, withoutRouting: 446, savings: 334 },
    { time: 'Thu', withRouting: 101, withoutRouting: 405, savings: 304 },
    { time: 'Fri', withRouting: 118, withoutRouting: 472, savings: 354 },
    { time: 'Sat', withRouting: 74, withoutRouting: 298, savings: 224 },
    { time: 'Sun', withRouting: 68, withoutRouting: 272, savings: 204 }
  ],
  latencyOverTime: [
    { time: '00:00', slmLatency: 162, llmLatency: 1410, fleetAvg: 178 },
    { time: '04:00', slmLatency: 158, llmLatency: 1380, fleetAvg: 172 },
    { time: '08:00', slmLatency: 172, llmLatency: 1460, fleetAvg: 191 },
    { time: '12:00', slmLatency: 178, llmLatency: 1520, fleetAvg: 199 },
    { time: '16:00', slmLatency: 170, llmLatency: 1480, fleetAvg: 188 },
    { time: '20:00', slmLatency: 164, llmLatency: 1420, fleetAvg: 180 }
  ],
  confidenceDistribution: [
    { range: '95 - 100%', count: 68, model: 'SLM' },
    { range: '90 - 95%', count: 22, model: 'SLM' },
    { range: '85 - 90%', count: 18, model: 'LLM' },
    { range: '80 - 85%', count: 8, model: 'LLM' },
    { range: '< 80% (Escalated)', count: 4, model: 'LLM' }
  ]
};

// ==========================================
// RECENT LIVE ROUTING STREAM (DEMO DATA)
// ==========================================

export const RECENT_ROUTING_DECISIONS: ModelRoutingDecision[] = [
  {
    id: 'decision-01',
    requestId: 'REQ-948102',
    timestamp: 'Just now',
    incidentTitle: 'Checkout API latency increased by 300%',
    service: 'checkout-service',
    taskType: 'medium_diagnostic',
    taskComplexity: 'medium_diagnostic',
    modelSelected: 'Llama-3.2-3B-Instruct (SLM)',
    modelTier: 'SLM',
    routingReason: 'Known incident pattern + high confidence (93%). Structured context compressed 99%.',
    confidence: 93,
    estimatedCostUSD: 0.0004,
    latencyMs: 168,
    isEscalated: false,
    requiresHumanApproval: true,
    factors: [
      { name: 'Complexity', weight: 0.25, score: 35, favor: 'SLM', explanation: 'Pattern matches INC-2841' },
      { name: 'Context Size', weight: 0.15, score: 18, favor: 'SLM', explanation: 'Compressed to 4.8K events' },
      { name: 'Historical Accuracy', weight: 0.15, score: 12, favor: 'SLM', explanation: '97.4% accuracy on DB pool incidents' },
      { name: 'Latency Needs', weight: 0.15, score: 10, favor: 'SLM', explanation: '< 200ms budget satisfied' }
    ],
    simulated: true
  },
  {
    id: 'decision-02',
    requestId: 'REQ-948101',
    timestamp: '1m ago',
    incidentTitle: 'Filter 4,000 duplicate alerts from database outage storm',
    service: 'database-primary',
    taskType: 'simple_repetitive',
    taskComplexity: 'simple_repetitive',
    modelSelected: 'Gemma-2-2B-IT (SLM)',
    modelTier: 'SLM',
    routingReason: 'High-volume repetitive alert deduplication & clustering. Handled natively in 92ms.',
    confidence: 99,
    estimatedCostUSD: 0.0001,
    latencyMs: 92,
    isEscalated: false,
    requiresHumanApproval: false,
    factors: [
      { name: 'Complexity', weight: 0.25, score: 5, favor: 'SLM', explanation: 'Deterministic signature clustering' },
      { name: 'Cost', weight: 0.10, score: 5, favor: 'SLM', explanation: 'Maximized savings on 4K events' }
    ],
    simulated: true
  },
  {
    id: 'decision-03',
    requestId: 'REQ-948099',
    timestamp: '3m ago',
    incidentTitle: 'Multi-service cascading timeout across 37 microservices',
    service: 'payments-processor',
    taskType: 'complex_reasoning',
    taskComplexity: 'complex_reasoning',
    modelSelected: 'Gemini-4-Neon (LLM)',
    modelTier: 'LLM',
    routingReason: 'Large-scale distributed dependency graph synthesis with ambiguous upstream root cause.',
    confidence: 89,
    estimatedCostUSD: 0.0410,
    latencyMs: 1480,
    isEscalated: true,
    escalationReason: 'SLM preliminary confidence (76%) triggered automatic escalation to Gemini 4 Neon.',
    requiresHumanApproval: true,
    factors: [
      { name: 'Complexity', weight: 0.25, score: 90, favor: 'LLM', explanation: '37-service cascading topology' },
      { name: 'Severity', weight: 0.10, score: 95, favor: 'LLM', explanation: 'Tier-1 critical payment impact' }
    ],
    simulated: true
  },
  {
    id: 'decision-04',
    requestId: 'REQ-948095',
    timestamp: '5m ago',
    incidentTitle: 'Redis key eviction surge & replication quorum check',
    service: 'session-cache-redis',
    taskType: 'simple_repetitive',
    taskComplexity: 'simple_repetitive',
    modelSelected: 'Mistral-7B-AIOps-v2 (SLM)',
    modelTier: 'SLM',
    routingReason: 'Exact match with runbook SOP-REDIS-04. Autonomous remediation executed.',
    confidence: 96,
    estimatedCostUSD: 0.0003,
    latencyMs: 145,
    isEscalated: false,
    requiresHumanApproval: false,
    factors: [
      { name: 'Complexity', weight: 0.25, score: 15, favor: 'SLM', explanation: 'Standard Sentinel failover' },
      { name: 'Accuracy', weight: 0.15, score: 10, favor: 'SLM', explanation: 'Historical match 96%' }
    ],
    simulated: true
  },
  {
    id: 'decision-05',
    requestId: 'REQ-948090',
    timestamp: '8m ago',
    incidentTitle: 'Canary v2.1.4 memory profile anomaly detection',
    service: 'user-auth-gateway',
    taskType: 'medium_diagnostic',
    taskComplexity: 'medium_diagnostic',
    modelSelected: 'Phi-3.5-mini-Instruct (SLM)',
    modelTier: 'SLM',
    routingReason: 'Fast time-series telemetry gradient analysis. Flagged linear growth slope in 120ms.',
    confidence: 94,
    estimatedCostUSD: 0.0002,
    latencyMs: 120,
    isEscalated: false,
    requiresHumanApproval: true,
    factors: [
      { name: 'Latency', weight: 0.15, score: 5, favor: 'SLM', explanation: 'Immediate canary safety gate' }
    ],
    simulated: true
  }
];

export interface PersistedAIRouterState {
  id: string;
  tenantId: string;
  name: string;
  config: ModelRouterAdminConfig;
  servicePolicies: ServiceCriticalityPolicy[];
  stats: AIRouterFleetStats;
  fleetBudgetDollars?: number;
  fleetAlertThresholdPercent?: number;
  updatedAt: string;
}

const AI_ROUTER_STORAGE_PREFIX = 'healix_ai_router_v1_';
const aiRouterMemoryCache = new Map<string, PersistedAIRouterState>();

export function buildDefaultAIRouterState(tenantId: string): PersistedAIRouterState {
  return {
    id: tenantId,
    tenantId,
    name: 'AI Model Router Configuration',
    config: { ...DEFAULT_ROUTER_CONFIG },
    servicePolicies: DEFAULT_SERVICE_POLICIES.map((p) => ({ ...p })),
    stats: { ...INITIAL_ROUTER_STATS },
    fleetBudgetDollars: 2850,
    fleetAlertThresholdPercent: 85,
    updatedAt: new Date().toISOString(),
  };
}

export function loadAIRouterState(tenantId: string): PersistedAIRouterState {
  const cached = aiRouterMemoryCache.get(tenantId);
  if (auth.currentUser) {
    return cached || buildDefaultAIRouterState(tenantId);
  }
  if (cached) return cached;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${AI_ROUTER_STORAGE_PREFIX}${tenantId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedAIRouterState>;
        if (parsed && parsed.config) {
          return {
            ...buildDefaultAIRouterState(tenantId),
            ...parsed,
            id: tenantId,
            tenantId,
          };
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  return buildDefaultAIRouterState(tenantId);
}

export async function ensureAIRouterSeeded(tenantId: string): Promise<boolean> {
  if (!auth.currentUser || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'ai_router', async () => {
    const ref = doc(db, 'ai_router_configs', tenantId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const initial = buildDefaultAIRouterState(tenantId);
      aiRouterMemoryCache.set(tenantId, initial);
      await setDoc(ref, cleanFirestoreData(initial), { merge: true });
    }
  });
}

export function subscribeAIRouterState(
  tenantId: string,
  onUpdate: (state: PersistedAIRouterState) => void
): () => void {
  if (!auth.currentUser) {
    return () => {};
  }
  void ensureAIRouterSeeded(tenantId);
  const ref = doc(db, 'ai_router_configs', tenantId);
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<PersistedAIRouterState>;
        const merged: PersistedAIRouterState = {
          ...buildDefaultAIRouterState(tenantId),
          ...data,
          id: tenantId,
          tenantId,
        };
        aiRouterMemoryCache.set(tenantId, merged);
        onUpdate(merged);
      }
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, `ai_router_configs/${tenantId}`);
    }
  );
}

export async function saveAIRouterStateToDb(
  tenantId: string,
  updates: Partial<Pick<PersistedAIRouterState, 'config' | 'servicePolicies' | 'stats' | 'fleetBudgetDollars' | 'fleetAlertThresholdPercent'>>
): Promise<void> {
  const base = loadAIRouterState(tenantId);
  const next: PersistedAIRouterState = {
    ...base,
    ...updates,
    id: tenantId,
    tenantId,
    name: base.name || 'AI Model Router Configuration',
    updatedAt: new Date().toISOString(),
  };
  aiRouterMemoryCache.set(tenantId, next);

  if (!auth.currentUser) {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(`${AI_ROUTER_STORAGE_PREFIX}${tenantId}`, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
    return;
  }

  try {
    await setDoc(
      doc(db, 'ai_router_configs', tenantId),
      cleanFirestoreData(next),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `ai_router_configs/${tenantId}`);
  }
}

