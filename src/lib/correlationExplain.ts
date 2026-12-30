import { CorrelatedIncident } from '../types';

export interface ExplainabilitySignal {
  category: 'Service Graph' | 'Time Window' | 'Error Pattern' | 'Topology Edge' | 'Pattern Fingerprint' | 'Alert Sources';
  label: string;
  evidence: string;
  weightPercent: number;
}

export interface CorrelationExplanation {
  incidentId: string;
  collapsedCount: number;
  compressionRatioText: string;
  confidencePercent: number;
  windowLabel: string;
  sharedServices: string[];
  sharedErrorTokens: string[];
  alertSources: { source: string; count: number }[];
  topologyEdges: string[];
  signals: ExplainabilitySignal[];
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'have', 'been', 'were',
  'into', 'over', 'above', 'below', 'high', 'alert', 'error', 'warning', 'critical',
  'service', 'cluster', 'node', 'pod', 'host', 'on', 'in', 'of', 'to', 'at', 'by', 'is',
]);

function extractRecurringTokens(messages: string[]): string[] {
  const counts = new Map<string, number>();
  for (const msg of messages) {
    const tokens = msg
      .toLowerCase()
      .replace(/[^a-z0-9_.:/-]+/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 4 && !STOP_WORDS.has(t));
    const uniqueInMsg = new Set(tokens);
    for (const tok of uniqueInMsg) {
      counts.set(tok, (counts.get(tok) || 0) + 1);
    }
  }
  const repeated = Array.from(counts.entries())
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([t]) => t);
  if (repeated.length > 0) return repeated;
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([t]) => t);
}

export function buildCorrelationExplanation(incident: CorrelatedIncident): CorrelationExplanation {
  const samples = incident.rawAlertsSample || [];
  const sourceMap = new Map<string, number>();
  const serviceSet = new Set<string>(incident.affectedServices || []);

  for (const a of samples) {
    sourceMap.set(a.source, (sourceMap.get(a.source) || 0) + 1);
    if (a.service) serviceSet.add(a.service);
  }

  const alertSources =
    incident.awsLifecycle?.correlation?.sourcesBreakdown?.length
      ? incident.awsLifecycle.correlation.sourcesBreakdown.map((s) => ({ source: s.source, count: s.count }))
      : Array.from(sourceMap.entries()).map(([source, count]) => ({ source, count }));

  const sharedServices = Array.from(serviceSet);
  const sharedErrorTokens = extractRecurringTokens([
    incident.title,
    incident.rootCauseSummary,
    ...samples.map((a) => a.message),
  ]);

  const timeWindowSec = incident.awsLifecycle?.correlation?.timeWindowSeconds ?? Math.max(90, Math.min(900, samples.length * 75 || 180));
  const windowLabel =
    timeWindowSec >= 60 ? `${Math.round(timeWindowSec / 60)}m ${timeWindowSec % 60 > 0 ? `${timeWindowSec % 60}s` : ''}`.trim() : `${timeWindowSec}s`;

  const topoNodes = incident.awsLifecycle?.correlation?.topologyNodes || [];
  const topologyEdges: string[] = [];
  if (topoNodes.length >= 2) {
    for (let i = 0; i < topoNodes.length - 1; i++) {
      topologyEdges.push(`${topoNodes[i].label} (${topoNodes[i].status}) → ${topoNodes[i + 1].label} (${topoNodes[i + 1].status})`);
    }
  } else if (sharedServices.length >= 2) {
    for (let i = 0; i < Math.min(sharedServices.length - 1, 3); i++) {
      topologyEdges.push(`${sharedServices[i]} ↔ ${sharedServices[i + 1]} [${incident.cluster}]`);
    }
  } else {
    topologyEdges.push(`${sharedServices[0] || incident.layer} ⊂ ${incident.cluster}`);
  }

  const confidencePercent =
    incident.patternMatch?.confidencePercent ??
    incident.awsLifecycle?.correlation?.confidenceScore ??
    Math.min(96, 72 + Math.min(20, sharedServices.length * 5) + (sharedErrorTokens.length >= 2 ? 4 : 0));

  const signals: ExplainabilitySignal[] = [
    {
      category: 'Service Graph',
      label: `Matched ${sharedServices.length} connected service${sharedServices.length === 1 ? '' : 's'}`,
      evidence: sharedServices.slice(0, 4).join(', ') || incident.cluster,
      weightPercent: 32,
    },
    {
      category: 'Time Window',
      label: `Burst clustered within ${windowLabel}`,
      evidence: `${incident.correlatedAlertsCount} raw signals collapsed in cluster "${incident.cluster}"`,
      weightPercent: 24,
    },
    {
      category: 'Error Pattern',
      label: sharedErrorTokens.length > 0 ? `Shared tokens: ${sharedErrorTokens.slice(0, 3).join(', ')}` : 'Layer symptom signature matched',
      evidence: samples[0]?.message || incident.rootCauseSummary,
      weightPercent: 22,
    },
    {
      category: 'Topology Edge',
      label: `${topologyEdges.length} dependency path${topologyEdges.length === 1 ? '' : 's'} traversed`,
      evidence: topologyEdges[0],
      weightPercent: 14,
    },
  ];

  if (incident.patternMatch) {
    signals.push({
      category: 'Pattern Fingerprint',
      label: `Matched "${incident.patternMatch.patternName}"`,
      evidence: `${incident.patternMatch.matchedFingerprint} · ${incident.patternMatch.historicalOccurrences} prior occurrences (${incident.patternMatch.confidencePercent}%)`,
      weightPercent: 8,
    });
  } else if (alertSources.length > 0) {
    signals.push({
      category: 'Alert Sources',
      label: `${alertSources.length} distinct telemetry source${alertSources.length === 1 ? '' : 's'}`,
      evidence: alertSources.map((s) => `${s.source} (${s.count})`).join(' · '),
      weightPercent: 8,
    });
  }

  return {
    incidentId: incident.id,
    collapsedCount: incident.correlatedAlertsCount,
    compressionRatioText: `${incident.correlatedAlertsCount}:1`,
    confidencePercent,
    windowLabel,
    sharedServices,
    sharedErrorTokens,
    alertSources,
    topologyEdges,
    signals,
  };
}
