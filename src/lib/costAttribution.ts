import { CorrelatedIncident, IncidentRecord, IncidentSeverity } from '../types';
import { getStoredFinOpsSummary, getStoredFinOpsBreakdown } from './finopsData';

export interface IncidentCostEstimate {
  incidentId: string;
  durationMinutes: number;
  hourlyFleetBurnUSD: number;
  computeImpactUSD: number;
  aiTokenSpendUSD: number;
  sreResponseCostUSD: number;
  totalUSD: number;
  severityMultiplier: number;
  formulaLabel: string;
}

const SEVERITY_IMPACT_FRACTION: Record<IncidentSeverity, number> = {
  disaster: 0.45,
  critical: 0.22,
  warning: 0.08,
  info: 0.015,
};

const SRE_HOURLY_RATE_USD = 145;

export function getTenantFinOpsRates(tenantId: string): {
  hourlyFleetBurnUSD: number;
  aiCostPerIncidentUSD: number;
  computeHourlyRateUSD: number;
  monthlySpendUSD: number;
} {
  const summary = getStoredFinOpsSummary(tenantId);
  const breakdowns = getStoredFinOpsBreakdown(tenantId);
  const computeCat = breakdowns.find((c) => c.category === 'compute');
  const monthlySpendUSD = summary.totalMonthlySpend || 128200;
  const hourlyFleetBurnUSD = monthlySpendUSD / 730;
  const computeHourlyRateUSD = (computeCat?.currentSpend || monthlySpendUSD * 0.37) / 730;
  const aiCostPerIncidentUSD = summary.unitEconomics?.costPerIncidentResolved || 1.18;

  return {
    hourlyFleetBurnUSD,
    aiCostPerIncidentUSD,
    computeHourlyRateUSD,
    monthlySpendUSD,
  };
}

export function estimateIncidentCost(
  incident: {
    id: string;
    severity: IncidentSeverity;
    detectedTimestamp: number;
    resolvedTimestamp?: number;
    status?: string;
    mttrSavedSeconds?: number;
    correlatedAlertsCount?: number;
  },
  tenantId: string,
  nowMs: number = Date.now()
): IncidentCostEstimate {
  const rates = getTenantFinOpsRates(tenantId);
  const isResolved = incident.status === 'healed' || incident.status === 'auto-resolved';
  const endMs =
    incident.resolvedTimestamp && incident.resolvedTimestamp > incident.detectedTimestamp
      ? incident.resolvedTimestamp
      : isResolved
      ? incident.detectedTimestamp + Math.max(8 * 60_000, Math.min(45 * 60_000, (incident.mttrSavedSeconds || 900) * 0.45 * 1000))
      : nowMs;

  const rawMinutes = Math.max(1, (endMs - incident.detectedTimestamp) / 60_000);
  // Cap runaway live demo elapsed time at 6 hours so numbers remain realistic across stale timestamps
  const durationMinutes = Math.min(360, Math.round(rawMinutes));
  const durationHours = durationMinutes / 60;

  const sevFactor = SEVERITY_IMPACT_FRACTION[incident.severity] ?? 0.08;
  const computeImpactUSD = rates.computeHourlyRateUSD * sevFactor * durationHours + rates.hourlyFleetBurnUSD * (sevFactor * 0.25) * durationHours;

  const alertMultiplier = Math.max(1, Math.min(8, Math.ceil((incident.correlatedAlertsCount || 1) / 20)));
  const aiTokenSpendUSD = rates.aiCostPerIncidentUSD * alertMultiplier;

  const sreResponseCostUSD = isResolved
    ? SRE_HOURLY_RATE_USD * (Math.min(20, durationMinutes) / 60) * (incident.severity === 'critical' || incident.severity === 'disaster' ? 1.5 : 0.75)
    : SRE_HOURLY_RATE_USD * (Math.min(90, durationMinutes) / 60);

  const totalUSD = Math.round((computeImpactUSD + aiTokenSpendUSD + sreResponseCostUSD) * 100) / 100;

  return {
    incidentId: incident.id,
    durationMinutes,
    hourlyFleetBurnUSD: Math.round(rates.hourlyFleetBurnUSD * 100) / 100,
    computeImpactUSD: Math.round(computeImpactUSD * 100) / 100,
    aiTokenSpendUSD: Math.round(aiTokenSpendUSD * 100) / 100,
    sreResponseCostUSD: Math.round(sreResponseCostUSD * 100) / 100,
    totalUSD,
    severityMultiplier: sevFactor,
    formulaLabel: `(${durationMinutes}m × $${rates.hourlyFleetBurnUSD.toFixed(0)}/hr fleet × ${(sevFactor * 100).toFixed(0)}% blast) + $${aiTokenSpendUSD.toFixed(2)} AI tokens + $${sreResponseCostUSD.toFixed(2)} SRE`,
  };
}

export function calculateMonthlyIncidentCostRollup(
  tenantId: string,
  overviewIncidents: IncidentRecord[],
  correlatedIncidents: CorrelatedIncident[]
): {
  totalUSD: number;
  incidentCount: number;
  computeTotalUSD: number;
  aiTokenTotalUSD: number;
  sreTotalUSD: number;
  breakdown: Array<{ id: string; title: string; severity: IncidentSeverity; totalUSD: number; durationMinutes: number; isSeeded: boolean }>;
} {
  const seen = new Set<string>();
  const breakdown: Array<{ id: string; title: string; severity: IncidentSeverity; totalUSD: number; durationMinutes: number; isSeeded: boolean }> = [];
  let computeTotalUSD = 0;
  let aiTokenTotalUSD = 0;
  let sreTotalUSD = 0;

  for (const inc of correlatedIncidents) {
    seen.add(inc.id);
    const est = estimateIncidentCost(inc, tenantId);
    computeTotalUSD += est.computeImpactUSD;
    aiTokenTotalUSD += est.aiTokenSpendUSD;
    sreTotalUSD += est.sreResponseCostUSD;
    breakdown.push({
      id: inc.id,
      title: inc.title,
      severity: inc.severity,
      totalUSD: est.totalUSD,
      durationMinutes: est.durationMinutes,
      isSeeded: Boolean(inc.isSeeded),
    });
  }

  for (const inc of overviewIncidents) {
    if (seen.has(inc.id)) continue;
    const est = estimateIncidentCost(inc, tenantId);
    computeTotalUSD += est.computeImpactUSD;
    aiTokenTotalUSD += est.aiTokenSpendUSD;
    sreTotalUSD += est.sreResponseCostUSD;
    breakdown.push({
      id: inc.id,
      title: inc.title,
      severity: inc.severity,
      totalUSD: est.totalUSD,
      durationMinutes: est.durationMinutes,
      isSeeded: Boolean(inc.isSeeded),
    });
  }

  const totalUSD = Math.round((computeTotalUSD + aiTokenTotalUSD + sreTotalUSD) * 100) / 100;
  return {
    totalUSD,
    incidentCount: breakdown.length,
    computeTotalUSD: Math.round(computeTotalUSD * 100) / 100,
    aiTokenTotalUSD: Math.round(aiTokenTotalUSD * 100) / 100,
    sreTotalUSD: Math.round(sreTotalUSD * 100) / 100,
    breakdown: breakdown.sort((a, b) => b.totalUSD - a.totalUSD),
  };
}

export function formatUSD(amount: number): string {
  return `$${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
