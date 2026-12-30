import { RemediationAction } from '../types';
import { StructuredSOP } from '../types/sopAndSkills';
import { SOPDriftFinding } from './sopDriftData';
import { auth } from './firebase';

export const SOPS_STORAGE_PREFIX = 'healix_sops_v1_';
export const REMEDIATION_LOG_STORAGE_PREFIX = 'healix_remediation_runs_v1_';
export const SOPS_UPDATED_EVENT = 'healix:sops-updated';
export const REMEDIATIONS_UPDATED_EVENT = 'healix:remediations-updated';

const sopMemoryCache = new Map<string, StructuredSOP[]>();
const remediationMemoryCache = new Map<string, RemediationAction[]>();

export function bumpMinorVersion(version: string): string {
  const m = version.match(/v?(\d+)\.(\d+)\.(\d+)/);
  if (!m) return 'v1.1.0';
  return `v${m[1]}.${Number(m[2]) + 1}.0`;
}

export function computeSOPDiffSummary(prev: StructuredSOP, next: StructuredSOP): string {
  const changes: string[] = [];
  if (prev.title !== next.title) {
    changes.push(`Title changed: "${prev.title}" → "${next.title}"`);
  }
  if (prev.riskLevel !== next.riskLevel) {
    changes.push(`Risk: ${prev.riskLevel} → ${next.riskLevel}`);
  }
  if (prev.purpose !== next.purpose) {
    changes.push('Purpose updated');
  }
  const prevSteps = prev.procedures || [];
  const nextSteps = next.procedures || [];
  if (prevSteps.length !== nextSteps.length) {
    changes.push(`Procedure steps: ${prevSteps.length} → ${nextSteps.length}`);
  }
  const maxLen = Math.max(prevSteps.length, nextSteps.length);
  for (let i = 0; i < maxLen; i++) {
    const a = prevSteps[i];
    const b = nextSteps[i];
    if (a && b) {
      if (a.action !== b.action || a.commandSnippet !== b.commandSnippet || a.title !== b.title) {
        changes.push(`Step ${i + 1} modified ("${a.title || a.action.slice(0, 28)}" → "${b.title || b.action.slice(0, 28)}")`);
      }
    } else if (!a && b) {
      changes.push(`Step ${i + 1} added ("${b.title}")`);
    } else if (a && !b) {
      changes.push(`Step ${i + 1} removed ("${a.title}")`);
    }
  }
  return changes.length > 0 ? changes.join(' · ') : 'Metadata refreshed';
}

export function setPersistedSOPsCache(tenantKey: string, sops: StructuredSOP[]): void {
  sopMemoryCache.set(tenantKey, sops);
  if (typeof window !== 'undefined') {
    if (!auth?.currentUser) {
      try {
        window.localStorage.setItem(`${SOPS_STORAGE_PREFIX}${tenantKey}`, JSON.stringify(sops));
      } catch {
        // ignore
      }
    }
    window.dispatchEvent(new CustomEvent(SOPS_UPDATED_EVENT, { detail: { tenantKey, count: sops.length } }));
  }
}

export function loadPersistedSOPs(tenantKey: string): StructuredSOP[] | null {
  if (auth?.currentUser) {
    const cached = sopMemoryCache.get(tenantKey);
    return cached ? [...cached] : null;
  }
  const mem = sopMemoryCache.get(tenantKey);
  if (mem) return [...mem];
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${SOPS_STORAGE_PREFIX}${tenantKey}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function savePersistedSOPs(tenantKey: string, sops: StructuredSOP[]): void {
  setPersistedSOPsCache(tenantKey, sops);
}

export function setPersistedRemediationRunsCache(tenantKey: string, runs: RemediationAction[]): void {
  remediationMemoryCache.set(tenantKey, runs);
  remediationMemoryCache.set('default', runs);
  if (typeof window !== 'undefined') {
    if (!auth?.currentUser) {
      try {
        window.localStorage.setItem(`${REMEDIATION_LOG_STORAGE_PREFIX}${tenantKey}`, JSON.stringify(runs));
      } catch {
        // ignore
      }
    }
    window.dispatchEvent(new CustomEvent(REMEDIATIONS_UPDATED_EVENT, { detail: { tenantKey, count: runs.length } }));
  }
}

export function loadPersistedRemediationRuns(tenantKey: string = 'default'): RemediationAction[] | null {
  if (auth?.currentUser) {
    const cached = remediationMemoryCache.get(tenantKey) ?? remediationMemoryCache.get('default');
    return cached ? [...cached] : null;
  }
  const mem = remediationMemoryCache.get(tenantKey) ?? remediationMemoryCache.get('default');
  if (mem) return [...mem];
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.localStorage.getItem(`${REMEDIATION_LOG_STORAGE_PREFIX}${tenantKey}`) ||
      window.localStorage.getItem(`${REMEDIATION_LOG_STORAGE_PREFIX}default`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function savePersistedRemediationRuns(runs: RemediationAction[], tenantKey: string = 'default'): void {
  setPersistedRemediationRunsCache(tenantKey, runs);
}

function tokenSet(str: string): Set<string> {
  return new Set(
    str
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 4)
  );
}

function jaccardSimilarity(a: string, b: string): number {
  const sa = tokenSet(a);
  const sb = tokenSet(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  for (const t of sa) if (sb.has(t)) inter++;
  return inter / (sa.size + sb.size - inter);
}

/**
 * Compares each SOP's documented procedure steps against actual RemediationAction
 * execution logs to flag real step-level mismatches.
 */
export function computeRealSOPDriftFindings(
  sops: StructuredSOP[],
  executions: RemediationAction[],
  existingStatuses: Record<string, 'drift_detected' | 'synced' | 'dismissed'> = {}
): SOPDriftFinding[] {
  const findings: SOPDriftFinding[] = [];

  for (const sop of sops) {
    const sopTitleTokens = tokenSet(`${sop.title} ${sop.cloudPlatform} ${sop.applicableMonitoringLayer}`);
    // Match remediation runs that share meaningful domain keywords with this SOP
    const matchedRuns = executions.filter((run) => {
      if (run.runbookId === sop.id) return true;
      const runTokens = tokenSet(`${run.runbookName} ${run.targetLayer} ${run.targetResource}`);
      let overlap = 0;
      for (const t of runTokens) if (sopTitleTokens.has(t)) overlap++;
      return overlap >= 2;
    });

    if (matchedRuns.length === 0) continue;

    // Inspect the last 3 matched executions step-by-step against SOP procedures
    const recentRuns = [...matchedRuns]
      .sort((a, b) => (b.triggeredTimestamp || 0) - (a.triggeredTimestamp || 0))
      .slice(0, 3);

    const maxStep = Math.max(
      sop.procedures.length,
      ...recentRuns.map((r) => (r.steps || []).length)
    );

    for (let sIdx = 0; sIdx < maxStep; sIdx++) {
      const docStep = sop.procedures[sIdx];
      const execSteps = recentRuns
        .map((r) => ({ run: r, step: r.steps?.[sIdx] }))
        .filter((x) => Boolean(x.step));

      if (!docStep || execSteps.length === 0) continue;

      const latestExec = execSteps[0];
      const sim = jaccardSimilarity(
        `${docStep.title} ${docStep.action}`,
        latestExec.step!.action
      );

      // Flag a real mismatch when execution text diverges materially from the documented step
      if (sim < 0.28) {
        const id = `live-drift-${sop.id}-step-${sIdx + 1}`;
        findings.push({
          id,
          sopId: sop.id,
          sopTitle: sop.title,
          currentVersion: sop.version,
          proposedVersion: bumpMinorVersion(sop.version),
          sourceIncidentId: latestExec.run.linkedIncidentId || latestExec.run.id,
          driftCategory: 'winning_fix_divergence',
          summary: `SOP step ${sIdx + 1} diverges from the last ${execSteps.length} execution${execSteps.length === 1 ? '' : 's'} (match ${(sim * 100).toFixed(0)}%). Documented "${docStep.title}", while run ${latestExec.run.id} executed "${latestExec.step!.action.slice(0, 90)}${latestExec.step!.action.length > 90 ? '…' : ''}".`,
          oldStepText: `Step ${sIdx + 1}: ${docStep.title} — ${docStep.action}`,
          proposedStepText: `Step ${sIdx + 1}: ${latestExec.step!.action}`,
          proposedCommandSnippet: latestExec.step!.logOutput || latestExec.run.logs?.[0] || docStep.commandSnippet || '',
          status: existingStatuses[id] || 'drift_detected',
          detectedAt: latestExec.run.completedAt || latestExec.run.triggeredAt || new Date().toISOString(),
        });
        break; // Surface highest-priority step drift per SOP cleanly
      }
    }
  }

  return findings;
}
