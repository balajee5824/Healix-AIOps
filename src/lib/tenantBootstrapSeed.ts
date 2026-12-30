import { auth } from './firebase';
import {
  canCurrentRoleSeedOperationalData,
  setFirestoreSeedActorRole,
} from './firestoreSeed';
import { ensureOverviewSeeded } from './overviewData';
import { initializeCorrelationData } from './correlationData';
import { initializeAuditData } from './auditData';
import { ensureFinOpsSeeded } from './finopsData';
import { ensureIntegrationsSeeded } from './integrationsData';
import { ensureDecisionEngineSeeded } from './decisionEngine';
import { ensureRemediationSeeded } from './remediationData';
import { ensureCustomAgentsSeeded } from './customAgentsData';
import { ensurePlaybooksSeeded } from './playbookEditorData';
import { ensureShadowEvaluationsSeeded } from './shadowModeData';
import { ensureSopsAndSkillsSeeded } from './sopAndSkillsData';
import { ensureSopDriftSeeded } from './sopDriftData';
import { ensureAIGovernanceSeeded } from './aiGovernanceData';
import { ensureAIRouterSeeded } from './slmRouterData';
import { ensureKnowledgeSeeded } from './knowledgeData';
import { ensureObservabilitySeeded } from './observabilityData';
import { ensureImmuneGateSeeded } from './immuneGateData';
import { ensureOnCallSeeded } from './onCallData';
import { ensurePilotActivationSeeded } from './pilotActivation';
import { ensurePersonaConfigsSeeded } from './onboardingData';

const bootstrapInFlight = new Map<string, Promise<void>>();
const bootstrapCompleted = new Set<string>();

/**
 * Ensures all dynamic operational & configuration domains for a tenant have been
 * seeded to Firestore once (guarded by persistent `tenant_seed_state/{tenantId}` sentinels).
 * Safe to invoke on authenticated login or tenant switch; skipped for read-only roles.
 */
export async function ensureAllTenantDomainsSeeded(
  tenantId: string,
  actorRole?: string | null
): Promise<void> {
  if (!auth?.currentUser || !tenantId || auth.currentUser.uid.startsWith('demo-')) {
    return;
  }

  setFirestoreSeedActorRole(actorRole || null);
  if (!canCurrentRoleSeedOperationalData()) {
    return;
  }

  const key = `${tenantId}::${actorRole || 'default'}`;
  if (bootstrapCompleted.has(key)) return;

  const existing = bootstrapInFlight.get(key);
  if (existing) {
    await existing;
    return;
  }

  const run = (async () => {
    try {
      await Promise.allSettled([
        ensureOverviewSeeded(tenantId),
        initializeCorrelationData(tenantId),
        initializeAuditData(tenantId),
        ensureFinOpsSeeded(tenantId),
        ensureIntegrationsSeeded(tenantId),
        ensureDecisionEngineSeeded(tenantId),
        ensureRemediationSeeded(tenantId),
        ensureCustomAgentsSeeded(tenantId),
        ensurePlaybooksSeeded(tenantId),
        ensureShadowEvaluationsSeeded(tenantId),
        ensureSopsAndSkillsSeeded(tenantId),
        ensureSopDriftSeeded(tenantId),
        ensureAIGovernanceSeeded(tenantId),
        ensureAIRouterSeeded(tenantId),
        ensureKnowledgeSeeded(tenantId),
        ensureObservabilitySeeded(tenantId),
        ensureImmuneGateSeeded(tenantId),
        ensureOnCallSeeded(tenantId),
        ensurePilotActivationSeeded(tenantId),
        ensurePersonaConfigsSeeded(actorRole),
      ]);
      bootstrapCompleted.add(key);
    } finally {
      bootstrapInFlight.delete(key);
    }
  })();

  bootstrapInFlight.set(key, run);
  await run;
}
