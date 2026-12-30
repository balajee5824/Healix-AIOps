import {
  UserRole,
  AIGovernanceModel,
  QualityHistoryPoint,
  CostHistoryPoint
} from '../types';
import {
  auth,
  db,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
  cleanFirestoreData,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  ensureTenantDomainSeeded,
  scopedDocId,
  seedTenantCollectionIfEmpty,
} from './firestoreSeed';

// RBAC Permissions for AI Governance
export function canToggleKillSwitch(role: UserRole): boolean {
  return role === 'tenant_admin' || role === 'approver' || role === 'super_admin';
}

export function canConfigureAIBudget(role: UserRole): boolean {
  return role === 'tenant_admin' || role === 'approver' || role === 'super_admin';
}

export function canManageAIModels(role: UserRole): boolean {
  return role === 'tenant_admin' || role === 'super_admin';
}

// 24-Hour Quality Drift Data Generator
function generateQualityHistory(baseScore: number, trend: 'stable' | 'dropping' | 'improving'): QualityHistoryPoint[] {
  const points: QualityHistoryPoint[] = [];
  const hours = ['00:00', '03:00', '06:00', '09:00', '12:00', '15:00', '18:00', '21:00', 'Now'];
  
  hours.forEach((h, i) => {
    let score = baseScore;
    if (trend === 'dropping') {
      // Simulate sharp drift drop (> 15 points in 24h)
      score = Math.max(40, Math.round(baseScore - (i * 2.4) + (Math.sin(i) * 1.5)));
    } else if (trend === 'improving') {
      score = Math.min(99, Math.round(baseScore + (i * 0.8) + (Math.sin(i) * 0.5)));
    } else {
      score = Math.min(99, Math.max(70, Math.round(baseScore + (Math.sin(i * 1.2) * 2))));
    }

    points.push({
      time: h,
      score,
      hallucinationRate: Number((Math.max(0.4, (100 - score) * 0.08)).toFixed(2)),
      toxicityScore: Number((Math.max(0.01, (100 - score) * 0.005)).toFixed(3)),
      latencyMs: Math.round(280 + (100 - score) * 8 + Math.random() * 40)
    });
  });

  return points;
}

// Initial Monitored AI Models Inventory
export const INITIAL_AI_MODELS: AIGovernanceModel[] = [
  {
    id: 'ai-gemini-4-neon',
    tenantId: 'tenant-global-fintech',
    name: 'Gemini 2.5 Pro (Core Transaction Ingestion)',
    endpoint: 'https://us-central1-aiplatform.googleapis.com/v1/projects/apex-fintech-prod/models/gemini-2.5-pro',
    provider: 'Google Vertex AI',
    modelFamily: 'Gemini 2.5 Series',
    status: 'active',
    killSwitchActive: false,
    spendRateTokensPerMin: 184500,
    spendRateDollarsPerHour: 22.14,
    tokensConsumed24h: 265680000,
    cost24h: 531.36,
    dailyBudgetDollars: 650.00,
    alertThresholdPercent: 85,
    qualityScore: 94.2,
    driftDrop24h: 2.1,
    driftAlertActive: false,
    qualityHistory: generateQualityHistory(95, 'stable'),
    latencyP99Ms: 412,
    errorRatePercent: 0.04,
    useCase: 'High-throughput payment settlement verification & multi-modal invoice OCR matching',
    complianceRating: 'SOC-2 / HIPAA',
    lastAudited: '2026-08-25T21:30:00Z'
  },
  {
    id: 'ai-claude-3-5-sonnet',
    tenantId: 'tenant-global-fintech',
    name: 'Claude 3.5 Sonnet (Agent Code & Remediation Plan)',
    endpoint: 'https://api.anthropic.com/v1/messages/apex-enterprise-v2',
    provider: 'Anthropic',
    modelFamily: 'Claude 3.5',
    status: 'degraded',
    killSwitchActive: false,
    spendRateTokensPerMin: 94200,
    spendRateDollarsPerHour: 28.26,
    tokensConsumed24h: 135648000,
    cost24h: 678.24,
    dailyBudgetDollars: 700.00,
    alertThresholdPercent: 90,
    qualityScore: 68.4,
    driftDrop24h: 19.8, // > 15 points! Flags drift alert
    driftAlertActive: true,
    driftReason: 'Prompt template regression: System prompt cache invalidation caused 19.8 pt drop in syntax validation and reasoning benchmarks.',
    qualityHistory: generateQualityHistory(88, 'dropping'),
    latencyP99Ms: 845,
    errorRatePercent: 1.82,
    useCase: 'Autonomous incident synthesis, runbook code generation & dual-operator diff analysis',
    complianceRating: 'ISO 27001',
    lastAudited: '2026-08-25T22:10:00Z'
  },
  {
    id: 'ai-gpt-4o-insights',
    tenantId: 'tenant-global-fintech',
    name: 'GPT-4o (FinOps & Customer Executive Insights)',
    endpoint: 'https://apex-openai-eastus.openai.azure.com/openai/deployments/gpt-4o/chat/completions',
    provider: 'OpenAI',
    modelFamily: 'GPT-4o Omnichannel',
    status: 'throttled',
    killSwitchActive: false,
    spendRateTokensPerMin: 142000,
    spendRateDollarsPerHour: 34.08,
    tokensConsumed24h: 204480000,
    cost24h: 817.92,
    dailyBudgetDollars: 850.00,
    alertThresholdPercent: 80,
    qualityScore: 91.0,
    driftDrop24h: 4.3,
    driftAlertActive: false,
    qualityHistory: generateQualityHistory(92, 'stable'),
    latencyP99Ms: 560,
    errorRatePercent: 0.12,
    useCase: 'Executive financial variance summarization & automated fraud alert narratives',
    complianceRating: 'SOC-2 / HIPAA',
    lastAudited: '2026-08-25T20:45:00Z'
  },
  {
    id: 'ai-llama-3-3-vllm',
    tenantId: 'tenant-global-fintech',
    name: 'Llama 3.3 70B Instruct (Self-Hosted vLLM Cluster)',
    endpoint: 'https://vllm-inference.internal.apexfintech.internal:8000/v1/chat/completions',
    provider: 'Self-Hosted (vLLM)',
    modelFamily: 'Llama 3.3 Open Weight',
    status: 'active',
    killSwitchActive: false,
    spendRateTokensPerMin: 310000,
    spendRateDollarsPerHour: 11.20,
    tokensConsumed24h: 446400000,
    cost24h: 268.80,
    dailyBudgetDollars: 350.00,
    alertThresholdPercent: 85,
    qualityScore: 89.5,
    driftDrop24h: 1.4,
    driftAlertActive: false,
    qualityHistory: generateQualityHistory(89, 'improving'),
    latencyP99Ms: 320,
    errorRatePercent: 0.02,
    useCase: 'Air-gapped PII log tokenization, internal telemetry masking & microservice tracing',
    complianceRating: 'GDPR Strict',
    lastAudited: '2026-08-25T22:00:00Z'
  },
  {
    id: 'ai-mistral-large-2',
    tenantId: 'tenant-global-fintech',
    name: 'Mistral Large 2 (Multilingual Compliance Audit)',
    endpoint: 'https://api.mistral.ai/v1/chat/completions/apex-compliance-eu',
    provider: 'Mistral AI',
    modelFamily: 'Mistral Large',
    status: 'killed',
    killSwitchActive: true,
    killedAt: '2026-08-25T19:40:00Z',
    killedBy: {
      name: 'Marcus Vance',
      email: 'marcus.vance@apexfintech.internal',
      role: 'tenant_admin',
      reason: 'Emergency Kill-Switch triggered: Token burst surge exceeded 300% normal threshold and generated repetitive loop tokens.'
    },
    spendRateTokensPerMin: 0,
    spendRateDollarsPerHour: 0,
    tokensConsumed24h: 68400000,
    cost24h: 246.24,
    dailyBudgetDollars: 300.00,
    alertThresholdPercent: 85,
    qualityScore: 48.0,
    driftDrop24h: 38.5, // Severe drift drop!
    driftAlertActive: true,
    driftReason: 'Critical token recursion loop detected; model safety score fell below acceptable SLA (48.0/100).',
    qualityHistory: generateQualityHistory(75, 'dropping'),
    latencyP99Ms: 1420,
    errorRatePercent: 8.40,
    useCase: 'Cross-border EU MiFID II multilingual regulatory compliance document scanning',
    complianceRating: 'GDPR Strict',
    lastAudited: '2026-08-25T19:38:00Z'
  }
];

// Historical Cost & Token Spend Data for Recharts (24 hours timeline)
export const HOURLY_COST_SPEND_DATA: CostHistoryPoint[] = [
  { time: '00:00', gemini: 18.5, claude: 24.2, gpt4o: 31.0, llama: 10.5, mistral: 14.2, total: 98.4 },
  { time: '02:00', gemini: 16.2, claude: 22.0, gpt4o: 28.5, llama: 9.8, mistral: 12.0, total: 88.5 },
  { time: '04:00', gemini: 14.8, claude: 19.5, gpt4o: 24.0, llama: 9.2, mistral: 10.5, total: 78.0 },
  { time: '06:00', gemini: 19.4, claude: 25.1, gpt4o: 30.2, llama: 10.8, mistral: 13.4, total: 98.9 },
  { time: '08:00', gemini: 24.5, claude: 32.8, gpt4o: 38.6, llama: 12.0, mistral: 18.2, total: 126.1 },
  { time: '10:00', gemini: 28.2, claude: 36.4, gpt4o: 42.1, llama: 13.5, mistral: 24.8, total: 145.0 },
  { time: '12:00', gemini: 26.8, claude: 34.2, gpt4o: 40.0, llama: 12.8, mistral: 28.5, total: 142.3 },
  { time: '14:00', gemini: 25.0, claude: 33.1, gpt4o: 39.2, llama: 12.1, mistral: 32.0, total: 141.4 },
  { time: '16:00', gemini: 24.1, claude: 31.5, gpt4o: 37.8, llama: 11.9, mistral: 36.4, total: 141.7 },
  { time: '18:00', gemini: 23.5, claude: 30.2, gpt4o: 36.0, llama: 11.5, mistral: 38.0, total: 139.2 },
  { time: '19:40', gemini: 22.8, claude: 29.4, gpt4o: 35.2, llama: 11.4, mistral: 0.0, total: 98.8 }, // Mistral killed here
  { time: '21:00', gemini: 22.4, claude: 28.6, gpt4o: 34.5, llama: 11.3, mistral: 0.0, total: 96.8 },
  { time: 'Now',   gemini: 22.1, claude: 28.2, gpt4o: 34.0, llama: 11.2, mistral: 0.0, total: 95.5 }
];

// Placeholder Kill Switch Blocking Enforcement Function
export function executeModelKillSwitch(
  modelId: string,
  kill: boolean,
  userSignature: { name: string; role: UserRole; reason?: string }
): { success: boolean; message: string; gatewayResponseCode: number } {
  // In production, this issues an upstream gateway Envoy / Kong / Cloud Armor dynamic rate-limit filter
  // that instantly revokes API tokens and returns HTTP 403 / 503 circuit-breaker responses.
  const timestamp = new Date().toISOString();
  console.log(`[AI-GOVERNANCE] Circuit-Breaker ${kill ? 'KILL-SWITCH ACTIVATED' : 'RESTORED'} for ${modelId} by ${userSignature.name} (${userSignature.role}) at ${timestamp}. Reason: ${userSignature.reason || 'Manual override'}`);

  return {
    success: true,
    message: kill
      ? `Model endpoint ${modelId} traffic severed. Ingress gateway quota set to 0 RPS.`
      : `Model endpoint ${modelId} restored. Traffic routing enabled.`,
    gatewayResponseCode: kill ? 503 : 200
  };
}

export const AI_GOVERNANCE_UPDATED_EVENT = 'healix:ai-governance-updated';
const AI_GOV_STORAGE_PREFIX = 'healix_ai_governance_models_v1_';
const aiModelsMemoryCache = new Map<string, AIGovernanceModel[]>();

export async function ensureAIGovernanceSeeded(tenantId: string): Promise<boolean> {
  if (!auth.currentUser || !tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'ai_governance', async () => {
    await seedTenantCollectionIfEmpty(
      'ai_governance_models',
      tenantId,
      INITIAL_AI_MODELS.map((m) => ({ ...m, tenantId })),
      (m) => m.id
    );
  });
}

// Legacy alias kept for compatibility
export async function initializeAIGovernanceData(tenantId: string): Promise<boolean> {
  return ensureAIGovernanceSeeded(tenantId);
}

export function subscribeAIModels(
  tenantId: string,
  onUpdate: (models: AIGovernanceModel[]) => void
): () => void {
  if (!auth.currentUser) {
    return () => {};
  }
  void ensureAIGovernanceSeeded(tenantId);
  const q = query(
    collection(db, 'ai_governance_models'),
    where('tenantId', '==', tenantId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const loaded = snapshot.docs.map((d) => d.data() as AIGovernanceModel);
      aiModelsMemoryCache.set(tenantId, loaded);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent(AI_GOVERNANCE_UPDATED_EVENT, { detail: { tenantId, models: loaded } })
        );
      }
      onUpdate(loaded);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'ai_governance_models');
    }
  );
}

// Update Model in Firestore (uses scopedDocId so tenant documents stay isolated)
export async function updateAIModelInDb(
  modelId: string,
  updates: Partial<AIGovernanceModel>,
  tenantId?: string
): Promise<void> {
  const resolvedTenant = tenantId || updates.tenantId || 'tenant-global-fintech';
  const cached = aiModelsMemoryCache.get(resolvedTenant);
  if (cached) {
    aiModelsMemoryCache.set(
      resolvedTenant,
      cached.map((m) => (m.id === modelId ? { ...m, ...updates } : m))
    );
  }
  if (!auth.currentUser) return;
  const docId = scopedDocId(resolvedTenant, modelId);
  try {
    const ref = doc(db, 'ai_governance_models', docId);
    const cleaned = cleanFirestoreData({
      ...updates,
      id: modelId,
      tenantId: resolvedTenant,
    });
    if (Object.keys(cleaned).length > 0) {
      await setDoc(ref, cleaned, { merge: true });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `ai_governance_models/${docId}`);
  }
}

export function loadPersistedAIModels(tenantId: string): AIGovernanceModel[] {
  const cached = aiModelsMemoryCache.get(tenantId);
  if (auth.currentUser) {
    return cached || INITIAL_AI_MODELS.map((m) => ({ ...m, tenantId }));
  }
  if (cached) return cached;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${AI_GOV_STORAGE_PREFIX}${tenantId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
  }
  return INITIAL_AI_MODELS.map((m) => ({ ...m, tenantId }));
}

export function savePersistedAIModels(tenantId: string, models: AIGovernanceModel[]): void {
  aiModelsMemoryCache.set(tenantId, models);
  if (typeof window === 'undefined') return;
  if (!auth.currentUser) {
    try {
      window.localStorage.setItem(`${AI_GOV_STORAGE_PREFIX}${tenantId}`, JSON.stringify(models));
    } catch {
      // ignore storage errors
    }
  }
  window.dispatchEvent(new CustomEvent(AI_GOVERNANCE_UPDATED_EVENT, { detail: { tenantId, models } }));
}

// Add Model in Firestore
export async function addAIModelToDb(model: AIGovernanceModel, tenantId?: string): Promise<void> {
  if (!auth.currentUser) return;
  const resolvedTenant = tenantId || model.tenantId || 'tenant-global-fintech';
  const docId = scopedDocId(resolvedTenant, model.id);
  try {
    await setDoc(
      doc(db, 'ai_governance_models', docId),
      cleanFirestoreData({ ...model, id: model.id, tenantId: resolvedTenant }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `ai_governance_models/${docId}`);
  }
}

