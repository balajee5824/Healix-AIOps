import React, { useState, useEffect, useRef } from 'react';
import { copyToClipboard } from '../lib/clipboard';
import {
  Cloud,
  Activity,
  Database,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Zap,
  Server,
  Clock,
  Play,
  Terminal,
  Check,
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  ExternalLink,
  Sparkles,
  BarChart2,
  Layers,
  Copy,
  AlertOctagon,
  ShieldAlert,
  Network,
  Maximize2,
  Minimize2,
  Download,
  ArrowLeft,
  GitPullRequest,
  FileCheck
} from 'lucide-react';
import {
  CorrelatedIncident,
  CorrelatedIncidentStatus,
  AWSLifecycleStageId,
  UserRole,
  ModuleId
} from '../types';
import { FixPRGeneratorModal, GeneratedFixPR } from './correlation/FixPRGeneratorModal';
import { EvidencePackModal } from './audit/EvidencePackModal';
import { buildSignedEvidenceBundle, SignedIncidentEvidenceBundle } from '../lib/evidencePack';
import { addImmuneGateCheck } from '../lib/immuneGateData';
import { estimateIncidentCost, formatUSD } from '../lib/costAttribution';
import { formatEscalationSummary, getPolicyForSeverity, loadOnCallState, resolveOnCallAt } from '../lib/onCallData';
import { getPostmortemForIncident, upsertPostmortemArticle, POSTMORTEM_UPDATED_EVENT } from '../lib/postmortemData';
import { INITIAL_KNOWLEDGE_ARTICLES } from '../lib/knowledgeData';
import { KnowledgeArticle } from '../types';

interface IncidentDetailViewProps {
  incident: CorrelatedIncident;
  userRole?: UserRole;
  tenantId?: string;
  tenantName?: string;
  canModifyStatus?: boolean;
  onStatusChange?: (incidentId: string, newStatus: CorrelatedIncidentStatus) => void;
  onNavigateModule?: (targetModule: ModuleId) => void;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  onBackToList?: () => void;
}

export const IncidentDetailView: React.FC<IncidentDetailViewProps> = ({
  incident,
  userRole,
  tenantId = 'tenant-global-fintech',
  tenantName = 'Apex Global Financial',
  canModifyStatus = true,
  onStatusChange,
  onNavigateModule,
  isExpanded = false,
  onToggleExpand,
  onBackToList
}) => {

  // Active Lifecycle Stage State (default to incident's current stage or cloudwatch_detection)
  const [activeStage, setActiveStage] = useState<AWSLifecycleStageId>(
    incident.awsLifecycle?.currentStage || 'cloudwatch_detection'
  );

  // Simulation execution state
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [copiedPayload, setCopiedPayload] = useState<boolean>(false);
  const [copiedQuery, setCopiedQuery] = useState<boolean>(false);
  const [copiedLogProof, setCopiedLogProof] = useState<boolean>(false);
  const [isFixPrOpen, setIsFixPrOpen] = useState<boolean>(false);
  const [isFixPrLoading, setIsFixPrLoading] = useState<boolean>(false);
  const [fixPrData, setFixPrData] = useState<GeneratedFixPR | null>(null);
  const [evidenceBundle, setEvidenceBundle] = useState<SignedIncidentEvidenceBundle | null>(null);
  const [isGeneratingPostmortem, setIsGeneratingPostmortem] = useState(false);
  const [postmortemError, setPostmortemError] = useState<string | null>(null);
  const [linkedPostmortem, setLinkedPostmortem] = useState<KnowledgeArticle | undefined>(() =>
    getPostmortemForIncident(tenantId, incident.id)
  );
  const simulationIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    setLinkedPostmortem(getPostmortemForIncident(tenantId, incident.id));
    setPostmortemError(null);
  }, [tenantId, incident.id]);

  useEffect(() => {
    const onPm = () => setLinkedPostmortem(getPostmortemForIncident(tenantId, incident.id));
    window.addEventListener(POSTMORTEM_UPDATED_EVENT, onPm);
    return () => window.removeEventListener(POSTMORTEM_UPDATED_EVENT, onPm);
  }, [tenantId, incident.id]);

  useEffect(() => {
    return () => {
      if (simulationIntervalRef.current !== null) {
        window.clearInterval(simulationIntervalRef.current);
        simulationIntervalRef.current = null;
      }
    };
  }, []);

  // Sync active stage if incident changes
  useEffect(() => {
    if (incident.awsLifecycle?.currentStage) {
      setActiveStage(incident.awsLifecycle.currentStage);
    }
    setFixPrData(null);
    setEvidenceBundle(null);
    setPostmortemError(null);
  }, [incident.id]);

  const costEstimate = estimateIncidentCost(incident, tenantId);
  const onCallState = loadOnCallState(tenantId);
  const onCallResolution = resolveOnCallAt(onCallState.schedule, Date.now());
  const escalationPolicy = getPolicyForSeverity(onCallState.policies, incident.severity);
  const escalationChainLabel = formatEscalationSummary(escalationPolicy, onCallResolution);

  const handleGeneratePostmortem = async () => {
    setPostmortemError(null);
    setIsGeneratingPostmortem(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 25000);
    try {
      const resp = await fetch('/api/ai/generate-postmortem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          incident: {
            id: incident.id,
            title: incident.title,
            severity: incident.severity,
            layer: incident.layer,
            cluster: incident.cluster,
            affectedServices: incident.affectedServices,
            detectedAt: incident.detectedAt,
            resolvedAt: incident.resolvedAt || new Date().toISOString(),
            rootCauseSummary: incident.rootCauseSummary,
            impactSummary: incident.impactSummary || incident.blastRadius,
            matchedSopTitle: incident.suggestedRunbook?.name || incident.awsLifecycle?.sopSelection?.sopTitle,
            remediationSummary: (incident.awsLifecycle?.agentRemediation?.steps || [])
              .map((s) => `${s.title}: ${s.commandOrAction}`)
              .join('; '),
            estimatedCostUSD: costEstimate.totalUSD,
            timeline: (incident.rootCauseTimeline || []).map((t) => ({
              relativeTime: t.relativeTime,
              timestamp: t.timestamp,
              title: t.title,
              description: t.description,
            })),
          },
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || `Postmortem generator returned HTTP ${resp.status}.`);
      }

      const pm = data.postmortem || data;
      const timelineMd = Array.isArray(pm.timeline)
        ? pm.timeline.map((t: any) => `- **${t.timestamp || t.time || 'N/A'}** — ${t.event || t}${t.actor ? ` (${t.actor})` : ''}`).join('\n')
        : '';
      const actionsList: string[] = Array.isArray(pm.actionItems)
        ? pm.actionItems.map((a: any) =>
            typeof a === 'string'
              ? a
              : `${a.text || a.task || a.title || JSON.stringify(a)}${a.suggestedRole ? ` [${a.suggestedRole}]` : ''}${a.priority ? ` (${a.priority})` : ''}`
          )
        : [];
      const markdown = [
        `## Summary\n${pm.summary || incident.rootCauseSummary}`,
        pm.impact ? `## Customer Impact\n${pm.impact}` : '',
        `## Timeline\n${timelineMd || '- Timeline derived from incident telemetry.'}`,
        `## Root Cause Analysis\n${pm.rootCause || incident.rootCauseSummary}`,
        `## Cost Attribution\nEstimated incident cost: **${formatUSD(costEstimate.totalUSD)}** (${costEstimate.formulaLabel}).`,
        actionsList.length > 0 ? `## Action Items\n${actionsList.map((a) => `- [ ] ${a}`).join('\n')}` : '',
      ].filter(Boolean).join('\n\n');

      const article: KnowledgeArticle = {
        id: `pm-${incident.id}`,
        tenantId,
        type: 'postmortem',
        title: pm.title || `Postmortem: ${incident.title}`,
        summary: pm.summary || incident.rootCauseSummary,
        contentMarkdown: markdown,
        layer: (incident.layer.includes('Network') ? 'Network' : incident.layer.includes('Hardware') ? 'Hardware' : incident.layer.includes('Operating') ? 'OS' : incident.layer.includes('AI') ? 'AI Workloads' : incident.layer.includes('User') ? 'UI' : 'Application'),
        severity: incident.severity === 'disaster' || incident.severity === 'critical' ? 'critical' : incident.severity === 'warning' ? 'medium' : 'low',
        tags: ['Postmortem', incident.layer, incident.id, 'AI-Generated'],
        sourceIncidentId: incident.id,
        sourceIncidentTitle: incident.title,
        author: 'Healix AI Postmortem Engine',
        authorEmail: 'ai-postmortem@healix.internal',
        authorRole: 'approver',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        viewCount: 1,
        isVerified: false,
        rootCauseCategory: pm.rootCauseCategory || `${incident.layer} Failure`,
        preventiveActions: actionsList,
        resolutionTimeMinutes: costEstimate.durationMinutes,
        generatedByModel: data.model || 'gemini-helium',
        isSeeded: false,
      };
      upsertPostmortemArticle(tenantId, article, INITIAL_KNOWLEDGE_ARTICLES);
      setLinkedPostmortem(article);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setPostmortemError('Postmortem generation timed out after 25s. Please retry.');
      } else {
        setPostmortemError(err?.message || 'Unable to generate postmortem from Gemini backend.');
      }
    } finally {
      window.clearTimeout(timer);
      setIsGeneratingPostmortem(false);
    }
  };

  const primaryTarget = incident.affectedServices?.[0] || incident.cluster || 'production-service';
  const fallbackSop = incident.suggestedRunbook;
  const fallbackConfidence = incident.patternMatch?.confidencePercent || fallbackSop?.successRatePercent || 94.0;

  // Dynamic fallback lifecycle data derived from the selected incident when custom awsLifecycle is absent
  const lifecycle = incident.awsLifecycle || {
    currentStage: (incident.status === 'auto-resolved' ? 'verification' : 'root_cause') as AWSLifecycleStageId,
    cloudwatchDetection: {
      alarmName: `${primaryTarget}-${incident.layer.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-anomaly`,
      alarmArn: `arn:aws:cloudwatch:us-east-1:481920418832:alarm:${primaryTarget}-anomaly`,
      metricName: incident.layer === 'Database' ? 'DatabaseConnections' : 'ServiceAnomalyRate',
      namespace: `Healix/${incident.layer}`,
      statistic: 'Average',
      periodSeconds: 60,
      threshold: 85,
      comparisonOperator: 'GreaterThanOrEqualToThreshold',
      evaluationPeriods: 3,
      datapointsToAlarm: 3,
      stateValue: (incident.status === 'auto-resolved' ? 'OK' : 'ALARM') as 'OK' | 'ALARM',
      stateReason: incident.rawAlertsSample?.[0]?.message || incident.rootCauseSummary,
      stateUpdatedTimestamp: incident.detectedAt,
      region: 'us-east-1',
      dimensions: [
        { name: 'Service', value: primaryTarget },
        { name: 'Cluster', value: incident.cluster },
        { name: 'Layer', value: incident.layer }
      ],
      snsTopicArn: 'arn:aws:sns:us-east-1:481920418832:healix-ops-critical-alerts',
      metricHistory: [
        { time: 'T-4m', value: 48, threshold: 85 },
        { time: 'T-3m', value: 64, threshold: 85 },
        { time: 'T-2m', value: 87, threshold: 85 },
        { time: 'T-1m', value: 93, threshold: 85 },
        { time: 'Now', value: 96, threshold: 85 }
      ]
    },
    correlation: {
      deduplicatedCount: incident.correlatedAlertsCount || 1,
      noiseReductionPercent: 91.4,
      timeWindowSeconds: 45,
      sourcesBreakdown: (incident.rawAlertsSample?.length
        ? incident.rawAlertsSample.slice(0, 4).map((a) => ({
            source: a.source,
            count: Math.max(1, Math.round((incident.correlatedAlertsCount || 1) / Math.min(4, incident.rawAlertsSample.length))),
            category: incident.layer
          }))
        : [{ source: 'Multi-Signal Telemetry', count: incident.correlatedAlertsCount || 1, category: incident.layer }]),
      topologyNodes: [
        { id: 'node-ingress', label: 'Ingress Gateway', type: 'Gateway', status: 'healthy' as const },
        { id: 'node-cluster', label: incident.cluster, type: 'Cluster', status: 'degraded' as const },
        { id: 'node-target', label: primaryTarget, type: incident.layer, status: (incident.status === 'auto-resolved' ? 'healthy' : 'critical') as 'healthy' | 'critical' }
      ],
      confidenceScore: fallbackConfidence,
      clusteringMethod: 'Temporal Graph Neural Network & Dependency Topological Correlator'
    },
    rootCause: {
      primaryCause: incident.rootCauseSummary,
      resourceType: `${incident.layer} Target`,
      resourceId: `${primaryTarget} (${incident.cluster})`,
      metricsSnapshot: [
        { label: 'Target Entity', current: primaryTarget, normal: 'Nominal', unit: '', status: incident.status === 'auto-resolved' ? 'normal' as const : 'critical' as const },
        { label: 'Correlated Signals', current: `${incident.correlatedAlertsCount}`, normal: '0', unit: 'alerts', status: 'warning' as const },
        { label: 'Pattern Confidence', current: `${fallbackConfidence}%`, normal: '>= 85%', unit: '', status: 'normal' as const },
        { label: 'Cluster Scope', current: incident.cluster, normal: 'Isolated', unit: '', status: 'normal' as const }
      ],
      blastRadiusSummary: incident.blastRadius || incident.impactSummary,
      evidenceLogs: (incident.rawAlertsSample?.length
        ? incident.rawAlertsSample.slice(0, 3).map((a) => ({
            timestamp: a.timestamp.slice(11, 19) || 'Live',
            level: (a.severity === 'critical' || a.severity === 'disaster' ? 'ERROR' : 'WARN') as 'ERROR' | 'WARN',
            message: a.message,
            component: a.service
          }))
        : [{ timestamp: 'Live', level: 'ERROR' as const, message: incident.rootCauseSummary, component: primaryTarget }])
    },
    sopSelection: {
      sopId: fallbackSop?.id || incident.patternMatch?.patternId || 'SOP-AUTO-001',
      sopTitle: fallbackSop?.name || incident.patternMatch?.patternName || `${primaryTarget} Recovery SOP`,
      sopCategory: `${incident.layer} Automated Recovery`,
      matchingConfidence: fallbackConfidence,
      historicalSuccessRate: fallbackSop?.successRatePercent || fallbackConfidence,
      estimatedMTTR: fallbackSop?.estimatedExecutionTime || '2m 15s',
      executionMode: (fallbackSop?.tier === 'supervised_l2' ? 'supervised_l2' : 'autonomous_l1') as 'autonomous_l1' | 'supervised_l2',
      requiredPermissions: ['Scoped least-privilege remediation role', 'Pre-flight health verification'],
      preFlightChecks: (fallbackSop?.safetyGuards?.length
        ? fallbackSop.safetyGuards.map((g) => ({ check: g, status: 'passed' as const, detail: 'Guardrail active and verified' }))
        : [{ check: 'Blast-Radius Boundary Check', status: 'passed' as const, detail: `Isolated to ${primaryTarget}` }]),
      rollbackTrigger: 'Automated rollback initiates if error rate or latency fails to normalize within 60 seconds.'
    },
    agentRemediation: {
      agentName: 'Healix Autonomous SRE Agent',
      agentModel: 'Healix Flagship Reasoning Engine',
      executionStatus: incident.status === 'auto-resolved' ? 'completed' : 'not_started',
      startedAt: incident.detectedAt.slice(11, 19) || 'Live',
      completedAt: incident.status === 'auto-resolved' ? incident.detectedAt.slice(11, 19) : undefined,
      durationMs: 42000,
      steps: (fallbackSop?.steps?.length
        ? fallbackSop.steps.map((s) => ({
            stepNumber: s.stepNumber,
            title: `Step ${s.stepNumber}`,
            commandOrAction: s.action,
            targetResource: primaryTarget,
            status: (incident.status === 'auto-resolved' ? 'completed' : 'pending') as 'completed' | 'pending',
            outputSnippet: s.validation,
            latencyMs: 320
          }))
        : [
            {
              stepNumber: 1,
              title: 'Diagnose & Isolate Target',
              commandOrAction: `healix remediate --target ${primaryTarget} --mode dry-run`,
              targetResource: primaryTarget,
              status: (incident.status === 'auto-resolved' ? 'completed' : 'pending') as 'completed' | 'pending',
              outputSnippet: 'Pre-flight checks passed.',
              latencyMs: 240
            }
          ]),
      executionLogs: [
        { time: incident.detectedAt.slice(11, 19) || 'Live', level: 'INFO', text: `Correlated ${incident.correlatedAlertsCount} signals targeting ${primaryTarget}.` },
        { time: incident.detectedAt.slice(11, 19) || 'Live', level: 'SUCCESS', text: `Matched ${fallbackSop?.name || 'Recovery SOP'} (${fallbackConfidence}% confidence).` }
      ]
    },
    verification: {
      verificationStatus: incident.status === 'auto-resolved' ? 'passed' : 'pending',
      verifiedAt: incident.status === 'auto-resolved' ? incident.detectedAt : undefined,
      alarmRestored: incident.status === 'auto-resolved',
      restoredAlarmState: (incident.status === 'auto-resolved' ? 'OK' : 'ALARM') as 'OK' | 'ALARM',
      metricsComparison: [
        { metric: `${primaryTarget} SLA Health`, preRemediation: incident.severity.toUpperCase(), postRemediation: incident.status === 'auto-resolved' ? 'Nominal' : 'Pending', expectedThreshold: 'Nominal', status: incident.status === 'auto-resolved' ? 'healthy' : 'recovering' }
      ],
      p99LatencyBeforeMs: 1840,
      p99LatencyAfterMs: incident.status === 'auto-resolved' ? 38 : 1840,
      errorRateBeforePercent: 5.4,
      errorRateAfterPercent: incident.status === 'auto-resolved' ? 0.0 : 5.4,
      mttrSeconds: 64,
      auditSignOff: `Cryptographically signed by Healix SRE Engine · ${incident.id}`
    }
  };

  // 6 Stages Metadata for the Continuous AWS Lifecycle Stepper (Detect → Correlate → Root Cause → SOP Selection)
  const LIFECYCLE_STAGES: {
    id: AWSLifecycleStageId;
    stepNumber: number;
    stepLabel: string;
    title: string;
    subtitle: string;
    icon: any;
    badgeText: string;
    badgeColor: string;
  }[] = [
    {
      id: 'cloudwatch_detection',
      stepNumber: 1,
      stepLabel: 'Detect',
      title: 'CloudWatch Alarm',
      subtitle: 'Alarm: ' + lifecycle.cloudwatchDetection.alarmName,
      icon: Cloud,
      badgeText: lifecycle.cloudwatchDetection.stateValue,
      badgeColor: lifecycle.cloudwatchDetection.stateValue === 'ALARM' ? 'bg-rose-500/20 text-rose-400 border-rose-500/40' : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
    },
    {
      id: 'correlation',
      stepNumber: 2,
      stepLabel: 'Correlate',
      title: 'Correlation Engine',
      subtitle: `${lifecycle.correlation.deduplicatedCount} alerts collapsed`,
      icon: Layers,
      badgeText: `${lifecycle.correlation.confidenceScore}% Match`,
      badgeColor: 'bg-sky-500/20 text-sky-300 border-sky-500/40'
    },
    {
      id: 'root_cause',
      stepNumber: 3,
      stepLabel: 'Root Cause',
      title: 'Root Cause Isolation',
      subtitle: 'RDS Pool Saturation',
      icon: AlertTriangle,
      badgeText: 'Isolated',
      badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/40'
    },
    {
      id: 'sop_selection',
      stepNumber: 4,
      stepLabel: 'SOP Selection',
      title: 'SOP Selection',
      subtitle: lifecycle.sopSelection.sopId,
      icon: Zap,
      badgeText: `${lifecycle.sopSelection.historicalSuccessRate}% Match`,
      badgeColor: 'bg-sky-500/20 text-sky-300 border-sky-500/40'
    },
    {
      id: 'agent_remediation',
      stepNumber: 5,
      stepLabel: 'Remediation',
      title: 'Agent Remediation',
      subtitle: '3/3 steps executed',
      icon: Terminal,
      badgeText: 'Autonomous',
      badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
    },
    {
      id: 'verification',
      stepNumber: 6,
      stepLabel: 'Verification',
      title: 'Verification',
      subtitle: 'State: OK (Normalized)',
      icon: CheckCircle2,
      badgeText: 'Verified',
      badgeColor: 'bg-teal-500/20 text-teal-300 border-teal-500/40'
    }
  ];

  const currentStageIndex = LIFECYCLE_STAGES.findIndex(s => s.id === activeStage);

  // Helper for simulating the lifecycle stages sequentially
  const handleSimulateFullLifecycle = () => {
    setIsSimulating(true);
    const stages: AWSLifecycleStageId[] = [
      'cloudwatch_detection',
      'correlation',
      'root_cause',
      'sop_selection',
      'agent_remediation',
      'verification'
    ];

    if (simulationIntervalRef.current !== null) {
      window.clearInterval(simulationIntervalRef.current);
      simulationIntervalRef.current = null;
    }

    let currentIdx = 0;
    simulationIntervalRef.current = window.setInterval(() => {
      currentIdx++;
      if (currentIdx < stages.length) {
        setActiveStage(stages[currentIdx]);
      } else {
        if (simulationIntervalRef.current !== null) {
          window.clearInterval(simulationIntervalRef.current);
          simulationIntervalRef.current = null;
        }
        setIsSimulating(false);
        if (onStatusChange && incident.status !== 'auto-resolved') {
          onStatusChange(incident.id, 'auto-resolved');
        }
      }
    }, 1600);
  };

  const handleCopyJson = () => {
    void copyToClipboard(JSON.stringify(lifecycle, null, 2));
    setCopiedPayload(true);
    setTimeout(() => setCopiedPayload(false), 2000);
  };

  const handleCopyQuery = (text: string) => {
    void copyToClipboard(text);
    setCopiedQuery(true);
    setTimeout(() => setCopiedQuery(false), 2000);
  };

  const handleOpenFixPrGenerator = async () => {
    setIsFixPrOpen(true);
    if (fixPrData) return;
    setIsFixPrLoading(true);
    try {
      const response = await fetch('/api/ai/generate-fix-pr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          incidentId: incident.id,
          title: incident.title,
          rootCause: lifecycle.rootCause.primaryCause || incident.rootCauseSummary,
          targetEntity: lifecycle.rootCause.resourceId,
          layer: incident.layer,
          tenant: tenantName,
        }),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      setFixPrData(data as GeneratedFixPR);
    } catch {
      setFixPrData({
        prTitle: `fix(${lifecycle.rootCause.resourceId.split(' ')[0]}): preventive capacity & circuit-breaker guard for ${incident.id}`,
        branchName: `healix/prevent-${incident.id.toLowerCase().replace(/[^a-z0-9-]/g, '-')}`,
        repository: 'apex-infra/k8s-terraform-platform',
        targetFile: 'helm/services/checkout-api/values.yaml',
        summary: `Hardens connection & resource limits to eliminate recurrence of "${incident.title}".`,
        diffPatch: `--- a/helm/services/checkout-api/values.yaml\n+++ b/helm/services/checkout-api/values.yaml\n@@ -14,5 +14,8 @@ pool:\n-  maxConnections: 120\n-  acquireTimeoutMs: 30000\n+  maxConnections: 80\n+  acquireTimeoutMs: 2500\n+  circuitBreakerErrorThresholdPct: 25`,
        validationCommands: [
          'helm lint helm/services/checkout-api --strict',
          'kubectl apply --dry-run=server -f rendered-manifests.yaml',
        ],
        rollbackSteps: [
          'Revert PR commit via ArgoCD automated rollback hook if p99 latency > 220ms.',
          'Run `kubectl rollout undo deployment/checkout-api -n production`.',
        ],
        estimatedRiskReduction: '94% lower recurrence probability',
        source: 'local_fallback',
      });
    } finally {
      setIsFixPrLoading(false);
    }
  };

  const handleStagePrInImmuneGate = (pr: GeneratedFixPR) => {
    addImmuneGateCheck(tenantId, {
      id: `imm-pr-${Date.now()}`,
      tenantId,
      prNumber: `PR #${4210 + (incident.id.charCodeAt(incident.id.length - 1) % 70)}`,
      service: lifecycle.rootCause.resourceId.split(' ')[0] || 'checkout-api',
      targetCluster: 'eks-prod-us-east-1',
      author: 'healix-auto-pr[bot]',
      changeSummary: `${pr.prTitle} (${pr.targetFile})`,
      verdict: 'PASS',
      confidencePercent: 98,
      matchedIncidentId: incident.id,
      matchedPatternName: 'Closed-Loop Preventive Patch Verified',
      attachedGuardrail: pr.rollbackSteps[0] || 'Automated canary rollback enabled',
      rationale: pr.summary,
      checkedAt: new Date().toISOString(),
    });
  };

  const handleOpenEvidencePack = async () => {
    const bundle = await buildSignedEvidenceBundle({
      tenantName,
      incidentId: incident.id,
      incidentTitle: incident.title,
      severity: incident.severity,
      targetResource: lifecycle.rootCause.resourceId,
      layer: incident.layer,
      rootCauseSummary: lifecycle.rootCause.primaryCause || incident.rootCauseSummary,
      mttrSeconds: lifecycle.verification.mttrSeconds,
      actorName: userRole ? `Authorized (${userRole.replace('_', ' ')})` : 'Alex Rivera',
      actorRole: userRole || 'approver',
      remediationSteps: lifecycle.agentRemediation.steps.map(
        (s) => `${s.title} (${s.targetResource}): ${s.outputSnippet}`
      ),
      telemetryProof: lifecycle.verification.metricsComparison.map((m) => ({
        metric: m.metric,
        before: m.preRemediation,
        after: m.postRemediation,
        threshold: m.expectedThreshold,
      })),
    });
    setEvidenceBundle(bundle);
  };

  return (
    <div
      id="aws-incident-detail-container"
      className={`rounded-2xl border transition-all shadow-xl space-y-6 ${
        'bg-[#07080D] border-white/10 text-zinc-100'
      } p-5 sm:p-6 lg:p-7`}
    >
      {/* 1. TOP INCIDENT CONTEXT HEADER */}
      <div className="space-y-4 border-b border-white/10 pb-5">
        {/* Row 1: Back button (if available) + Badges + Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            {onBackToList && (
              <button
                type="button"
                onClick={onBackToList}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer mr-1 ${
                  'bg-white/5 hover:bg-white/10 border-white/10 text-zinc-300'
                }`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Incident Queue</span>
              </button>
            )}

            {/* Severity Pill */}
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                incident.severity === 'critical' || incident.severity === 'disaster'
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                  : incident.severity === 'high' || incident.severity === 'warning'
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                  : 'bg-blue-500/20 text-blue-400 border border-blue-500/40'
              }`}
            >
              <AlertOctagon className="w-3.5 h-3.5" />
              <span>{incident.severity}</span>
            </span>

            {/* Observability Layer Badge */}
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono uppercase border ${
                'bg-white/5 text-zinc-300 border-white/10'
              }`}
            >
              <Database className="w-3.5 h-3.5 text-[#FF9900]" />
              <span>{incident.layer}</span>
            </span>

            {/* AWS Cloud Region Indicator */}
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono bg-[#FF9900]/15 text-[#FF9900] border border-[#FF9900]/30 font-semibold">
              <Cloud className="w-3.5 h-3.5" />
              <span>AWS us-east-1</span>
            </span>

            {/* Incident ID */}
            <span className="text-xs text-zinc-400 font-mono">
              ID: {incident.id}
            </span>
          </div>

          {/* Right Action Controls: Fix PR, Evidence Pack, Expand toggle, JSON copy, Status dropdown */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              id="btn-generate-fix-pr"
              type="button"
              onClick={handleOpenFixPrGenerator}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#006CFF] hover:bg-[#2563EB] text-white transition-colors cursor-pointer"
              title="Generate preventive Kubernetes / Terraform Fix PR from verified root cause"
            >
              <GitPullRequest className="w-3.5 h-3.5" />
              <span>Generate Fix PR</span>
            </button>

            <button
              id="btn-export-evidence-pack"
              type="button"
              onClick={handleOpenEvidencePack}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 transition-colors cursor-pointer"
              title="Generate Regulator & Board Signed Evidence Pack"
            >
              <FileCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Evidence Pack</span>
            </button>

            {incident.status === 'auto-resolved' && (
              linkedPostmortem ? (
                <button
                  id="btn-view-postmortem"
                  type="button"
                  onClick={() => onNavigateModule?.('knowledge')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>View Postmortem</span>
                </button>
              ) : (
                <button
                  id="btn-generate-postmortem"
                  type="button"
                  disabled={isGeneratingPostmortem}
                  onClick={() => void handleGeneratePostmortem()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${isGeneratingPostmortem ? 'animate-spin' : ''}`} />
                  <span>{isGeneratingPostmortem ? 'Generating…' : 'Generate Postmortem'}</span>
                </button>
              )
            )}

            {onToggleExpand && (
              <button
                type="button"
                onClick={onToggleExpand}
                title={isExpanded ? 'Collapse to Split View' : 'Expand to Full Investigation View'}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                  'bg-white/5 hover:bg-white/10 border-white/10 text-zinc-300'
                }`}
              >
                {isExpanded ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5 text-sky-400" />
                    <span className="hidden sm:inline">Split View</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5 text-sky-400" />
                    <span className="hidden sm:inline">Expand View</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyJson}
              title="Copy Complete Lifecycle JSON Payload"
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                'bg-white/5 hover:bg-white/10 border-white/10 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {copiedPayload ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>

            {/* Status Selector */}
            <div className="flex items-center gap-1.5">
              <span className={`text-xs ${'text-zinc-400'}`}>Status:</span>
              {canModifyStatus && onStatusChange ? (
                <select
                  value={incident.status}
                  onChange={(e) => onStatusChange(incident.id, e.target.value as CorrelatedIncidentStatus)}
                  className={`text-xs font-bold rounded-xl px-3 py-1.5 border focus:outline-none focus:border-sky-500 cursor-pointer ${
                    'bg-[#0D0E14] text-zinc-200 border-white/20'
                  }`}
                >
                  <option value="new">New</option>
                  <option value="investigating">Investigating</option>
                  <option value="auto-resolved">Auto-Resolved</option>
                  <option value="escalated">Escalated</option>
                </select>
              ) : (
                <span className="px-3 py-1 rounded-lg text-xs font-bold bg-white/5 text-zinc-200 border border-white/10">
                  {incident.status.toUpperCase()}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Row 2: Title & Detailed Root Cause Summary */}
        <div className="space-y-1.5">
          <h2
            className={`text-xl sm:text-2xl font-bold tracking-tight leading-snug ${
              'text-white'
            }`}
          >
            {incident.title}
          </h2>
          <p
            className={`text-xs sm:text-sm leading-relaxed ${
              'text-zinc-300'
            }`}
          >
            {incident.rootCauseSummary}
          </p>
        </div>

        {/* Row 3: AWS Resource, Blast Radius, & Detection Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
          <div
            className={`p-3.5 rounded-xl border space-y-1 ${
              'bg-[#0D0E14] border-white/5'
            }`}
          >
            <span className={`text-[10px] uppercase font-bold flex items-center gap-1.5 ${
              'text-zinc-400'
            }`}>
              <Server className="w-3.5 h-3.5 text-zinc-500" />
              Target AWS Resource
            </span>
            <div
              className={`font-mono truncate font-semibold ${
                'text-zinc-200'
              }`}
              title={lifecycle.rootCause.resourceId}
            >
              {lifecycle.rootCause.resourceId}
            </div>
          </div>

          <div
            className={`p-3.5 rounded-xl border space-y-1 ${
              'bg-[#0D0E14] border-white/5'
            }`}
          >
            <span className={`text-[10px] uppercase font-bold flex items-center gap-1.5 ${
              'text-zinc-400'
            }`}>
              <Activity className="w-3.5 h-3.5 text-zinc-500" />
              Blast Radius
            </span>
            <div
              className={`truncate font-medium ${
                'text-zinc-200'
              }`}
              title={incident.blastRadius}
            >
              {incident.blastRadius}
            </div>
          </div>

          <div
            className="p-3.5 rounded-xl border space-y-1 bg-[#0D0E14] border-white/5"
          >
            <span className="text-[10px] uppercase font-bold flex items-center gap-1.5 text-zinc-400">
              <Clock className="w-3.5 h-3.5 text-zinc-500" />
              Detected At
            </span>
            <div className="font-mono text-zinc-200">
              {incident.detectedAt} ({costEstimate.durationMinutes}m)
            </div>
          </div>
        </div>

        {/* Row 4: Real Cost Attribution + Assigned On-Call & Escalation Chain (Part A #1 & #5) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs pt-1">
          <div id="incident-cost-attribution-card" className="p-3.5 rounded-xl border bg-[#0D0E14] border-amber-500/20 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] uppercase font-bold text-amber-300">Estimated Incident Cost</span>
              <span className="font-mono text-sm font-bold text-amber-200 tabular-nums">{formatUSD(costEstimate.totalUSD)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-zinc-400 tabular-nums">
              <span>Compute: <strong className="text-zinc-200">{formatUSD(costEstimate.computeImpactUSD)}</strong></span>
              <span>AI tokens: <strong className="text-zinc-200">{formatUSD(costEstimate.aiTokenSpendUSD)}</strong></span>
              <span>SRE response: <strong className="text-zinc-200">{formatUSD(costEstimate.sreResponseCostUSD)}</strong></span>
            </div>
            <p className="text-[10px] font-mono text-zinc-500 leading-relaxed">{costEstimate.formulaLabel}</p>
          </div>

          <div id="incident-oncall-escalation-card" className="p-3.5 rounded-xl border bg-[#0D0E14] border-sky-500/20 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] uppercase font-bold text-sky-300">On-Call Owner &amp; Escalation</span>
              <span className="font-mono text-xs font-semibold text-white">
                {incident.assignedEngineer?.name || 'Unassigned'}
              </span>
            </div>
            <p className="text-[11px] text-zinc-300 leading-relaxed">
              Policy: <strong className="text-sky-200">{escalationPolicy?.name || 'Default'}</strong> — {escalationChainLabel}
            </p>
          </div>
        </div>

        {/* Honest Error & Retry Card for Gemini Postmortem Generation */}
        {postmortemError && (
          <div
            id="postmortem-error-card"
            role="alert"
            className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-start gap-2 text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-rose-300">Postmortem Generation Failed</div>
                <p className="text-rose-200/90 mt-0.5">{postmortemError}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPostmortemError(null)}
                className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-200 cursor-pointer"
              >
                Dismiss
              </button>
              <button
                id="btn-retry-postmortem"
                type="button"
                onClick={() => void handleGeneratePostmortem()}
                className="px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 2. THE CONTINUOUS AWS OPERATIONAL LIFECYCLE PIPELINE (RESPONSIVE STEPPED VISUAL REPRESENTATION) */}
      <div className="space-y-4">
        {/* Pipeline Bar Header & Simulation Control */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#FF9900]/20 border border-[#FF9900]/40 flex items-center justify-center text-[#FF9900] shadow-sm shrink-0">
              <Cloud className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className={`text-xs sm:text-sm font-bold uppercase tracking-wider ${
                  'text-white'
                }`}>
                  Continuous AWS Operational Lifecycle
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">
                  Step {currentStageIndex + 1} of {LIFECYCLE_STAGES.length}: {LIFECYCLE_STAGES[currentStageIndex].stepLabel}
                </span>
              </div>
              <p className={`text-xs mt-0.5 ${'text-zinc-400'}`}>
                Linear Progression: <strong className="text-sky-400">Detect</strong> → <strong className="text-sky-400">Correlate</strong> → <strong className="text-sky-400">Root Cause</strong> → <strong className="text-sky-400">SOP Selection</strong> → <span className="opacity-80">Remediate</span> → <span className="opacity-80">Verify</span>
              </p>
            </div>
          </div>

          {/* Stepper Navigation & Simulation Buttons */}
          <div className="flex items-center gap-2 flex-wrap self-end sm:self-center">
            <div className={`flex items-center border rounded-xl overflow-hidden divide-x ${
              'bg-white/5 border-white/10 divide-white/10'
            }`}>
              <button
                type="button"
                disabled={currentStageIndex <= 0}
                onClick={() => {
                  if (currentStageIndex > 0) {
                    setActiveStage(LIFECYCLE_STAGES[currentStageIndex - 1].id);
                  }
                }}
                className={`p-2 hover:bg-sky-500/10 transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer ${
                  'text-zinc-300'
                }`}
                title={`Previous: ${currentStageIndex > 0 ? LIFECYCLE_STAGES[currentStageIndex - 1].stepLabel : 'None'}`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={currentStageIndex >= LIFECYCLE_STAGES.length - 1}
                onClick={() => {
                  if (currentStageIndex < LIFECYCLE_STAGES.length - 1) {
                    setActiveStage(LIFECYCLE_STAGES[currentStageIndex + 1].id);
                  }
                }}
                className={`p-2 hover:bg-sky-500/10 transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer ${
                  'text-zinc-300'
                }`}
                title={`Next: ${currentStageIndex < LIFECYCLE_STAGES.length - 1 ? LIFECYCLE_STAGES[currentStageIndex + 1].stepLabel : 'None'}`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleSimulateFullLifecycle}
              disabled={isSimulating}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white shadow-md transition-all cursor-pointer disabled:opacity-50"
            >
              <Play className={`w-3.5 h-3.5 ${isSimulating ? 'animate-spin' : ''}`} />
              <span>{isSimulating ? 'Simulating Pipeline...' : 'Simulate Lifecycle'}</span>
            </button>
          </div>
        </div>

        {/* STEPPED PIPELINE PROGRESS RAIL (Visual connected progress track) */}
        <div className={`p-3 rounded-2xl border ${
          'bg-[#0D0E14] border-white/5'
        }`}>
          <div className="flex items-center justify-between gap-1 sm:gap-2 overflow-x-auto pb-1 no-scrollbar">
            {LIFECYCLE_STAGES.map((stage, idx) => {
              const isCurrent = activeStage === stage.id;
              const isPast = currentStageIndex > idx;
              const isLast = idx === LIFECYCLE_STAGES.length - 1;

              return (
                <React.Fragment key={`rail-${stage.id}`}>
                  {/* Step Node Button */}
                  <button
                    type="button"
                    onClick={() => setActiveStage(stage.id)}
                    className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl transition-all shrink-0 cursor-pointer ${
                      isCurrent
                        ? 'bg-sky-600 text-white font-bold ring-2 ring-sky-500/40'
                        : isPast
                        ? 'bg-emerald-950/40 text-emerald-300 border border-emerald-500/30 font-medium'
                        : 'bg-white/5 text-zinc-400 border border-white/5 hover:border-white/15'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono font-bold shrink-0 ${
                        isCurrent
                          ? 'bg-white text-sky-700'
                          : isPast
                          ? 'bg-emerald-500 text-white'
                          : 'bg-white/10 text-zinc-400'
                      }`}
                    >
                      {isPast ? <Check className="w-3 h-3 stroke-[3]" /> : stage.stepNumber}
                    </span>
                    <span className="text-xs font-semibold whitespace-nowrap">
                      {stage.stepLabel}
                    </span>
                  </button>

                  {/* Connector Arrow between steps */}
                  {!isLast && (
                    <div className="flex items-center justify-center shrink-0 px-0.5 sm:px-1 text-zinc-500">
                      <ChevronRight className={`w-3.5 h-3.5 transition-colors ${
                        isPast ? 'text-emerald-500' : isCurrent ? 'text-sky-400' : 'text-zinc-600'
                      }`} />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* RESPONSIVE STEPPED CARDS GRID (Scales gracefully on smaller viewports, prevents content overlap) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {LIFECYCLE_STAGES.map((stage, idx) => {
            const Icon = stage.icon;
            const isActive = activeStage === stage.id;
            const isCompleted = currentStageIndex > idx;

            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => setActiveStage(stage.id)}
                className={`p-3.5 rounded-2xl text-left transition-all relative border flex flex-col justify-between group cursor-pointer ${
                  isActive
                    ? 'bg-sky-950/40 border-sky-500 ring-2 ring-sky-500/50'
                    : isCompleted
                    ? 'bg-[#0D0E14] border-emerald-500/30 hover:border-emerald-500/60'
                    : 'bg-[#0D0E14] border-white/10 hover:border-white/20'
                }`}
              >
                {/* Top Row: Step Index, Icon & Status Badge */}
                <div className="flex items-center justify-between gap-1.5 mb-2.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-mono font-bold shrink-0 shadow-sm ${
                        isActive
                          ? 'bg-sky-600 text-white'
                          : isCompleted
                          ? 'bg-emerald-500 text-white'
                          : 'bg-white/10 text-zinc-300'
                      }`}
                    >
                      {isCompleted ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : `0${stage.stepNumber}`}
                    </span>
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive
                          ? 'text-sky-500'
                          : isCompleted
                          ? 'text-emerald-500'
                          : 'text-zinc-400'
                      }`}
                    />
                  </div>

                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${stage.badgeColor}`}
                  >
                    {stage.badgeText}
                  </span>
                </div>

                {/* Middle Content: Phase Label & Titles with clean non-overlapping typography */}
                <div className="space-y-1 my-1">
                  <div className="flex items-center gap-1">
                    <span className={`text-[10px] uppercase font-bold tracking-wider ${
                      isActive
                        ? 'text-sky-600 dark:text-sky-400'
                        : isCompleted
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-zinc-400'
                    }`}>
                      Step {stage.stepNumber}: {stage.stepLabel}
                    </span>
                  </div>

                  <div
                    className={`text-xs font-bold leading-snug line-clamp-1 ${
                      isActive
                        ? 'text-white'
                        : 'text-zinc-200 group-hover:text-white'
                    }`}
                    title={stage.title}
                  >
                    {stage.title}
                  </div>

                  <div
                    className={`text-[11px] leading-tight font-mono line-clamp-2 ${
                      'text-zinc-400'
                    }`}
                    title={stage.subtitle}
                  >
                    {stage.subtitle}
                  </div>
                </div>

                {/* Bottom Step Progression Indicator */}
                <div className="mt-2.5 pt-2 border-t border-white/5 flex items-center justify-between text-[10px]">
                  {isActive ? (
                    <span className="inline-flex items-center gap-1 font-bold text-sky-500">
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                      Active Stage
                    </span>
                  ) : isCompleted ? (
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-500">
                      <Check className="w-3 h-3" />
                      Completed
                    </span>
                  ) : (
                    <span className={`inline-flex items-center gap-1 ${'text-zinc-500'}`}>
                      Phase {stage.stepNumber} of 6
                    </span>
                  )}

                  <ChevronRight className={`w-3 h-3 transition-transform group-hover:translate-x-0.5 ${
                    isActive ? 'text-sky-400' : 'text-zinc-600'
                  }`} />
                </div>

                {/* Active Underline Indicator */}
                {isActive && (
                  <div className="absolute bottom-0 left-4 right-4 h-0.5 bg-gradient-to-r from-sky-500 to-blue-500 rounded-full" />
                )}
              </button>
            );
          })}
        </div>

        {/* ACTIVE STAGE HIGHLIGHT BANNER & QUICK TRANSITIONS */}
        <div className={`p-3.5 sm:p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          'bg-sky-950/20 border-sky-500/30 text-zinc-200'
        }`}>
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />
            <div className="text-xs">
              <strong className="font-semibold text-sky-600 dark:text-sky-300">
                Phase {currentStageIndex + 1} ({LIFECYCLE_STAGES[currentStageIndex].stepLabel}):
              </strong>{' '}
              <span>{LIFECYCLE_STAGES[currentStageIndex].title}</span>
              <span className="hidden md:inline text-zinc-400 ml-1">
                — {LIFECYCLE_STAGES[currentStageIndex].subtitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold shrink-0">
            {currentStageIndex > 0 && (
              <button
                type="button"
                onClick={() => setActiveStage(LIFECYCLE_STAGES[currentStageIndex - 1].id)}
                className={`px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                  'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
                }`}
              >
                ← {LIFECYCLE_STAGES[currentStageIndex - 1].stepLabel}
              </button>
            )}
            {currentStageIndex < LIFECYCLE_STAGES.length - 1 && (
              <button
                type="button"
                onClick={() => setActiveStage(LIFECYCLE_STAGES[currentStageIndex + 1].id)}
                className="px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white shadow-sm transition-colors cursor-pointer"
              >
                Proceed to {LIFECYCLE_STAGES[currentStageIndex + 1].stepLabel} →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3. STAGE DETAILS DEEP-DIVE PANELS (WITH COMFORTABLE SPACING AND HIGH LEGIBILITY) */}
      <div
        className={`p-5 sm:p-6 rounded-2xl border space-y-5 ${
          'bg-[#0D0E14] border-white/10'
        }`}
      >
        {/* ========================================================================= */}
        {/* STAGE 1: CLOUDWATCH ALERT DETECTION */}
        {/* ========================================================================= */}
        {activeStage === 'cloudwatch_detection' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FF9900]/20 border border-[#FF9900]/40 flex items-center justify-center text-[#FF9900] shrink-0">
                  <Cloud className="w-5 h-5" />
                </div>
                <div>
                  <h4
                    className={`text-base font-bold flex items-center gap-2 flex-wrap ${
                      'text-white'
                    }`}
                  >
                    <span>AWS CloudWatch Alarm Detection</span>
                    <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-500/20 text-rose-400 border border-rose-500/40">
                      STATE: {lifecycle.cloudwatchDetection.stateValue}
                    </span>
                  </h4>
                  <p className="text-xs text-zinc-400 font-mono mt-0.5 break-all">
                    {lifecycle.cloudwatchDetection.alarmArn}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-lg text-xs font-mono bg-white/5 border border-white/10 text-zinc-300">
                  Evaluated: 3/3 Datapoints Breached
                </span>
              </div>
            </div>

            {/* CloudWatch Alarm Attributes Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs font-mono">
              <div className={`p-3.5 rounded-xl border ${'bg-black/40 border-white/5'}`}>
                <span className="text-[10px] text-zinc-400 block uppercase font-sans font-semibold">Metric Namespace</span>
                <span className={`text-sm font-bold block mt-1 ${'text-zinc-100'}`}>
                  {lifecycle.cloudwatchDetection.namespace}
                </span>
              </div>
              <div className={`p-3.5 rounded-xl border ${'bg-black/40 border-white/5'}`}>
                <span className="text-[10px] text-zinc-400 block uppercase font-sans font-semibold">Metric Name</span>
                <span className="text-sm text-[#FF9900] font-bold block mt-1">
                  {lifecycle.cloudwatchDetection.metricName}
                </span>
              </div>
              <div className={`p-3.5 rounded-xl border ${'bg-black/40 border-white/5'}`}>
                <span className="text-[10px] text-zinc-400 block uppercase font-sans font-semibold">Threshold</span>
                <span className="text-sm text-rose-400 font-bold block mt-1">
                  &gt;= {lifecycle.cloudwatchDetection.threshold} conns (92%)
                </span>
              </div>
              <div className={`p-3.5 rounded-xl border ${'bg-black/40 border-white/5'}`}>
                <span className="text-[10px] text-zinc-400 block uppercase font-sans font-semibold">Statistic / Period</span>
                <span className={`text-sm font-bold block mt-1 ${'text-zinc-100'}`}>
                  {lifecycle.cloudwatchDetection.statistic} ({lifecycle.cloudwatchDetection.periodSeconds}s)
                </span>
              </div>
            </div>

            {/* Alarm State Reason Callout */}
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-1.5">
              <div className="flex items-center gap-2 text-rose-400 text-xs font-bold uppercase tracking-wider">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>CloudWatch Alarm Trigger Reason</span>
              </div>
              <p className="text-xs text-rose-200 font-mono leading-relaxed">
                {lifecycle.cloudwatchDetection.stateReason}
              </p>
            </div>

            {/* Metric History Visualizer Bar Chart */}
            <div className={`p-4 sm:p-5 rounded-xl border space-y-3 ${'bg-black/50 border-white/5'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className={`font-bold flex items-center gap-1.5 ${'text-zinc-200'}`}>
                  <BarChart2 className="w-4 h-4 text-sky-400" />
                  CloudWatch Ingestion Telemetry: DatabaseConnections vs Threshold ({lifecycle.cloudwatchDetection.threshold})
                </span>
                <span className="text-rose-400 font-mono text-xs font-semibold px-2 py-0.5 rounded bg-rose-500/10 border border-rose-500/20">
                  Peak: 980 connections (98% saturation)
                </span>
              </div>

              <div className="space-y-2.5 pt-1">
                {lifecycle.cloudwatchDetection.metricHistory.map((dp) => {
                  const percent = Math.min(100, Math.round((dp.value / 1000) * 100));
                  const isBreached = dp.value >= dp.threshold;

                  return (
                    <div key={dp.time} className="flex items-center gap-3 text-xs font-mono">
                      <span className="w-12 text-zinc-400 text-[11px] font-semibold">{dp.time}</span>
                      <div className="flex-1 h-3.5 rounded-full bg-[#0B0D14] overflow-hidden relative">
                        {/* Threshold Marker */}
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-10"
                          style={{ left: `${(dp.threshold / 1000) * 100}%` }}
                          title={`Threshold: ${dp.threshold}`}
                        />
                        <div
                          className={`h-full rounded-full transition-all ${
                            isBreached ? 'bg-gradient-to-r from-amber-500 to-rose-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                      <span className={`w-24 text-right font-bold text-xs ${isBreached ? 'text-rose-400' : 'text-zinc-300'}`}>
                        {dp.value} conns
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Dimensions and SNS Delivery */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 text-xs border-t border-white/5">
              <div className="flex items-center gap-2 flex-wrap font-mono text-[11px]">
                {lifecycle.cloudwatchDetection.dimensions.map((dim) => (
                  <span
                    key={dim.name}
                    className={`px-2.5 py-1 rounded-lg border ${
                      'bg-[#07080D] text-zinc-300 border-white/5'
                    }`}
                  >
                    {dim.name}: <span className="text-[#FF9900] font-semibold">{dim.value}</span>
                  </span>
                ))}
              </div>
              <span className="font-mono text-[11px] text-zinc-400 truncate">
                SNS Topic: {lifecycle.cloudwatchDetection.snsTopicArn}
              </span>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* STAGE 2: CORRELATION ENGINE */}
        {/* ========================================================================= */}
        {activeStage === 'correlation' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400 shrink-0">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h4 className={`text-base font-bold flex items-center gap-2 ${'text-white'}`}>
                    <span>Cross-Telemetry Correlation Engine</span>
                    <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-sky-500/20 text-sky-300 border border-sky-500/40">
                      {lifecycle.correlation.confidenceScore}% Confidence Match
                    </span>
                  </h4>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {lifecycle.correlation.clusteringMethod}
                  </p>
                </div>
              </div>

              <div className="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold shrink-0">
                {lifecycle.correlation.noiseReductionPercent}% Alert Noise Suppressed
              </div>
            </div>

            {/* Deduplication Metric Callout */}
            <div className={`p-4 sm:p-5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              'bg-sky-950/20 border-sky-500/30'
            }`}>
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-sky-400" />
                  Multivariate Graph Clustering Synthesis
                </span>
                <p className={`text-xs sm:text-sm leading-relaxed ${'text-zinc-200'}`}>
                  Collapsed <strong className={'text-white'}>{lifecycle.correlation.deduplicatedCount} raw alerts</strong> into this single operational incident within a {lifecycle.correlation.timeWindowSeconds}-second rolling window.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className={`text-center px-4 py-2.5 rounded-xl border ${
                  'bg-black/40 border-white/5'
                }`}>
                  <div className={`text-xl font-bold font-mono ${'text-white'}`}>
                    {lifecycle.correlation.deduplicatedCount}
                  </div>
                  <div className="text-[10px] text-zinc-400 uppercase font-semibold">Signals Ingested</div>
                </div>
                <div className="text-xl text-zinc-500 font-bold">→</div>
                <div className="text-center px-4 py-2.5 rounded-xl bg-sky-500/20 border border-sky-500/40">
                  <div className="text-xl font-bold font-mono text-sky-300">1</div>
                  <div className="text-[10px] text-sky-200 uppercase font-semibold">Unified Incident</div>
                </div>
              </div>
            </div>

            {/* Multi-Source Ingestion Breakdown */}
            <div className="space-y-2.5">
              <span className={`text-[11px] font-bold uppercase tracking-wider block ${'text-zinc-400'}`}>
                Correlated Signal Ingestion Breakdown
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {lifecycle.correlation.sourcesBreakdown.map((src) => (
                  <div
                    key={src.source}
                    className={`p-3.5 rounded-xl border flex items-center justify-between text-xs ${
                      'bg-black/40 border-white/5'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className={`font-semibold ${'text-zinc-200'}`}>{src.source}</div>
                      <div className="text-[10px] text-zinc-400">{src.category}</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-300 font-mono font-bold text-xs border border-sky-500/20">
                      {src.count} alerts
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Causal Topology Dependency Graph (Spacious & Clean Flow) */}
            <div className={`p-4 sm:p-5 rounded-xl border space-y-3.5 ${'bg-black/50 border-white/5'}`}>
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${'text-zinc-300'}`}>
                  <Network className="w-4 h-4 text-sky-400" />
                  Causal Topology Dependency Graph
                </span>
                <span className="text-[10px] text-zinc-400 font-mono">
                  Upstream Ingress → Downstream Primary
                </span>
              </div>

              {/* Connected Flow Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
                {lifecycle.correlation.topologyNodes.map((node, index) => (
                  <div
                    key={node.id}
                    className={`p-3.5 rounded-xl border text-xs space-y-1.5 relative ${
                      node.status === 'critical'
                        ? 'bg-rose-500/10 border-rose-500/40 text-rose-300'
                        : node.status === 'degraded'
                        ? 'bg-amber-500/10 border-amber-500/40 text-amber-300'
                        : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] text-zinc-400 font-mono">Step 0{index + 1}</span>
                      <span className={`text-[11px] uppercase font-bold px-1.5 py-0.5 rounded ${
                        node.status === 'critical' ? 'bg-rose-500/20 text-rose-400' : node.status === 'degraded' ? 'bg-amber-500/20 text-amber-400' : 'bg-emerald-500/20 text-emerald-400'
                      }`}>
                        {node.status}
                      </span>
                    </div>

                    <div className="font-bold text-sm text-white truncate" title={node.label}>
                      {node.label}
                    </div>
                    <div className="text-[10px] text-zinc-400 font-mono">
                      {node.type}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* STAGE 3: ROOT CAUSE IDENTIFICATION */}
        {/* ========================================================================= */}
        {activeStage === 'root_cause' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className={`text-base font-bold flex items-center gap-2 ${'text-white'}`}>
                    <span>Root Cause Isolated: AWS RDS Connection Pool Exhaustion</span>
                    <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                      IDENTIFIED
                    </span>
                  </h4>
                  <p className="text-xs text-zinc-400 font-mono mt-0.5">
                    Target Resource: {lifecycle.rootCause.resourceId}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-rose-400 px-3 py-1 rounded-lg bg-rose-500/10 border border-rose-500/20 font-bold">
                  Lock Cascade: 142 Waiting Backends
                </span>
              </div>
            </div>

            {/* Diagnostic Verdict Card */}
            <div className="p-4 sm:p-5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Primary Diagnostic Verdict</span>
              </div>
              <p className={`text-sm sm:text-base font-semibold leading-relaxed ${'text-zinc-100'}`}>
                {lifecycle.rootCause.primaryCause}
              </p>
              <div className="text-xs text-amber-200/90 leading-relaxed pt-1.5 border-t border-amber-500/20">
                {lifecycle.rootCause.blastRadiusSummary}
              </div>
            </div>

            {/* Culprit Query Inspection Box */}
            {lifecycle.rootCause.culpritQueryOrProcess && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs flex-wrap gap-2">
                  <span className={`font-bold uppercase tracking-wider text-[11px] flex items-center gap-1.5 ${'text-zinc-300'}`}>
                    <Database className="w-3.5 h-3.5 text-[#FF9900]" />
                    Culprit Unindexed Query (Holding Exclusive RowShareLock)
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-rose-400 font-mono text-[11px] font-semibold">PID: 41908 • Lock Duration: 184s</span>
                    <button
                      type="button"
                      onClick={() => handleCopyQuery(lifecycle.rootCause.culpritQueryOrProcess)}
                      className="px-2.5 py-1 rounded-lg bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-300 font-mono text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      {copiedQuery ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedQuery ? 'Copied' : 'Copy SQL'}</span>
                    </button>
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-black border border-rose-500/40 font-mono text-xs text-emerald-400 overflow-x-auto shadow-inner">
                  <code>{lifecycle.rootCause.culpritQueryOrProcess}</code>
                </div>
              </div>
            )}

            {/* Database Metrics Snapshot (Current vs Normal) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {lifecycle.rootCause.metricsSnapshot.map((m) => (
                <div
                  key={m.label}
                  className={`p-4 rounded-xl border space-y-1.5 ${
                    'bg-black/40 border-white/5'
                  }`}
                >
                  <span className="text-[10px] text-zinc-400 uppercase block font-semibold">{m.label}</span>
                  <div className="flex items-baseline justify-between">
                    <span
                      className={`text-lg font-bold font-mono ${
                        m.status === 'critical' ? 'text-rose-400' : m.status === 'warning' ? 'text-amber-400' : 'text-zinc-200'
                      }`}
                    >
                      {m.current}
                    </span>
                    <span className="text-[10px] text-zinc-400 font-mono">Normal: {m.normal}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Corroborating Evidence Logs */}
            <div className="space-y-2">
              <span className={`text-[11px] font-bold uppercase tracking-wider block ${'text-zinc-400'}`}>
                Corroborating Evidence Logs
              </span>
              <div className="space-y-2 font-mono text-xs">
                {lifecycle.rootCause.evidenceLogs.map((log, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl border flex items-start gap-3 ${
                      'bg-black/40 border-white/5'
                    }`}
                  >
                    <span className="text-[11px] text-zinc-400 mt-0.5 shrink-0">{log.timestamp}</span>
                    <span
                      className={`text-[11px] uppercase px-1.5 py-0.5 rounded font-bold shrink-0 ${
                        log.level === 'FATAL'
                          ? 'bg-rose-500/20 text-rose-400'
                          : log.level === 'ERROR'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {log.level}
                    </span>
                    <span className={`flex-1 min-w-0 break-words ${'text-zinc-200'}`}>
                      {log.message}
                    </span>
                    <span className="text-[10px] text-zinc-400 shrink-0">[{log.component}]</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* STAGE 4: SOP SELECTION */}
        {/* ========================================================================= */}
        {activeStage === 'sop_selection' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400 shrink-0">
                  <Zap className="w-5 h-5" />
                </div>
                <div>
                  <h4 className={`text-base font-bold flex items-center gap-2 ${'text-white'}`}>
                    <span>Standard Operating Procedure (SOP) Matched</span>
                    <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-sky-500/20 text-sky-300 border border-sky-500/40">
                      {lifecycle.sopSelection.sopId}
                    </span>
                  </h4>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {lifecycle.sopSelection.sopTitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-[10px] font-bold uppercase px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  {lifecycle.sopSelection.executionMode === 'autonomous_l1' ? 'L1 Autonomous Execution' : 'L2 Supervised'}
                </span>
                <span className="text-xs font-mono text-emerald-400 font-bold px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
                  {lifecycle.sopSelection.historicalSuccessRate}% Historical Success
                </span>
              </div>
            </div>

            {/* SOP Overview & MTTR Estimate */}
            <div className={`p-4 sm:p-5 rounded-xl border grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs ${
              'bg-black/40 border-white/5'
            }`}>
              <div>
                <span className="text-[10px] text-zinc-400 uppercase block font-semibold">Category</span>
                <span className={`font-semibold block mt-1 ${'text-zinc-200'}`}>
                  {lifecycle.sopSelection.sopCategory}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-zinc-400 uppercase block font-semibold">Estimated Autonomous MTTR</span>
                <span className="font-bold text-emerald-400 font-mono text-sm block mt-1">
                  {lifecycle.sopSelection.estimatedMTTR} <span className="text-zinc-400 text-xs font-normal">(vs manual 38m)</span>
                </span>
              </div>
              <div>
                <span className="text-[10px] text-zinc-400 uppercase block font-semibold">Required AWS IAM Scopes</span>
                <span className="font-mono text-sky-400 text-xs block mt-1">
                  rds:*, rds-data:*
                </span>
              </div>
            </div>

            {/* Pre-Flight Safety Checks (4/4 Passed) */}
            <div className="space-y-2.5">
              <span className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${'text-zinc-300'}`}>
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Pre-Flight Safety Guardrails (4/4 Passed)
              </span>

              <div className="space-y-2">
                {lifecycle.sopSelection.preFlightChecks.map((chk, idx) => (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-xl border flex items-start gap-3 text-xs ${
                      'bg-black/40 border-white/5'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5 flex-1">
                      <div className={`font-semibold ${'text-zinc-200'}`}>{chk.check}</div>
                      <div className="text-[11px] text-zinc-400 font-mono">{chk.detail}</div>
                    </div>
                    <span className="text-[11px] uppercase px-2.5 py-1 rounded font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      PASSED
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Rollback Trigger Guarantee */}
            <div className="p-4 rounded-xl bg-[#07080D] border border-white/10 flex items-start gap-3 text-xs">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-zinc-100 block">Automated Rollback Guarantee</span>
                <p className="text-zinc-300 text-xs leading-relaxed mt-0.5">
                  {lifecycle.sopSelection.rollbackTrigger}
                </p>
              </div>
            </div>

            {/* Action Advance Button */}
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveStage('agent_remediation')}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg flex items-center gap-2 transition-all cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Advance to Agent Remediation</span>
              </button>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* STAGE 5: AGENT REMEDIATION */}
        {/* ========================================================================= */}
        {activeStage === 'agent_remediation' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                  <Terminal className="w-5 h-5" />
                </div>
                <div>
                  <h4 className={`text-base font-bold flex items-center gap-2 ${'text-white'}`}>
                    <span>Healix Autonomous SRE Agent Remediation</span>
                    <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      STATUS: {lifecycle.agentRemediation.executionStatus.toUpperCase()}
                    </span>
                  </h4>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Engine: {lifecycle.agentRemediation.agentModel} • Duration: 84s
                  </p>
                </div>
              </div>

              {onNavigateModule && (
                <button
                  type="button"
                  onClick={() => onNavigateModule('remediation')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                    'bg-[#0B0D14] hover:bg-white/[0.1] border-white/10 text-zinc-200'
                  }`}
                >
                  <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
                  <span>Open in Remediation Studio</span>
                </button>
              )}
            </div>

            {/* Step-by-Step Executed Actions */}
            <div className="space-y-2.5">
              <span className={`text-[11px] font-bold uppercase tracking-wider block ${'text-zinc-400'}`}>
                Autonomous Action Steps (3/3 Executed Successfully)
              </span>

              <div className="space-y-2.5">
                {lifecycle.agentRemediation.steps.map((step) => (
                  <div
                    key={step.stepNumber}
                    className={`p-4 rounded-xl border space-y-2.5 text-xs ${
                      'bg-black/50 border-white/5'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-mono font-bold text-[10px]">
                          {step.stepNumber}
                        </span>
                        <span className={`font-bold text-sm ${'text-white'}`}>
                          {step.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-zinc-400">{step.latencyMs}ms</span>
                        <span className="text-[11px] uppercase font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          COMPLETED
                        </span>
                      </div>
                    </div>

                    {/* Terminal Command executed */}
                    <div className="p-3 rounded-lg bg-[#0A0B0E] border border-white/10 font-mono text-[11px] text-sky-300 overflow-x-auto">
                      <code>$ {step.commandOrAction}</code>
                    </div>

                    {/* Output Snippet */}
                    {step.outputSnippet && (
                      <div className="p-2.5 rounded-lg bg-black/40 text-[11px] text-zinc-400 font-mono truncate border border-white/5">
                        Output: {step.outputSnippet}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Live Terminal Output Console */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className={`font-bold uppercase tracking-wider text-[11px] flex items-center gap-1.5 ${'text-zinc-300'}`}>
                  <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                  Agent Execution Log Stream
                </span>
                <span className="text-[10px] font-mono text-zinc-400">
                  Role: arn:aws:iam::481920418832:role/HealixCloudOpsRole
                </span>
              </div>

              <div className="p-4 rounded-xl bg-black border border-white/10 font-mono text-xs space-y-1.5 max-h-52 overflow-y-auto">
                {lifecycle.agentRemediation.executionLogs.map((entry, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 leading-relaxed">
                    <span className="text-zinc-500 text-[10px] select-none shrink-0">{entry.time}</span>
                    <span
                      className={`text-[10px] uppercase font-bold shrink-0 ${
                        entry.level === 'SUCCESS' ? 'text-emerald-400' : entry.level === 'EXEC' ? 'text-sky-400' : 'text-zinc-400'
                      }`}
                    >
                      [{entry.level}]
                    </span>
                    <span className="text-zinc-200 flex-1">{entry.text}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Proceed to Verification */}
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveStage('verification')}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white shadow-lg flex items-center gap-2 transition-all cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Verify Telemetry Recovery</span>
              </button>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* STAGE 6: VERIFICATION & NORMALIZATION */}
        {/* ========================================================================= */}
        {activeStage === 'verification' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-500/40 flex items-center justify-center text-teal-400 shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h4 className={`text-base font-bold flex items-center gap-2 ${'text-white'}`}>
                    <span>Automated Verification & Telemetry Normalization</span>
                    <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      CloudWatch: {lifecycle.verification.restoredAlarmState} (OK)
                    </span>
                  </h4>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    SLA Preserved • MTTR: {lifecycle.verification.mttrSeconds}s • Zero Data Loss
                  </p>
                </div>
              </div>

              <div className="px-3.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2 shrink-0">
                <Check className="w-4 h-4" />
                <span>INCIDENT VERIFIED RESOLVED</span>
              </div>
            </div>

            {/* Telemetry Recovery Table: Before vs After (Spacious & Responsive) */}
            <div className="space-y-2.5">
              <span className={`text-[11px] font-bold uppercase tracking-wider block ${'text-zinc-400'}`}>
                Post-Remediation Telemetry Recovery Matrix
              </span>

              <div className={`overflow-x-auto rounded-xl border ${'border-white/10'}`}>
                <table className="w-full text-left text-xs font-mono min-w-[550px]">
                  <thead className={`text-[10px] uppercase tracking-wider border-b ${
                    'bg-black/60 text-zinc-400 border-white/5'
                  }`}>
                    <tr>
                      <th className="p-3.5 whitespace-nowrap">Telemetry Metric</th>
                      <th className="p-3.5 text-rose-400 whitespace-nowrap">Pre-Remediation (Peak)</th>
                      <th className="p-3.5 text-emerald-400 whitespace-nowrap">Post-Remediation (Live)</th>
                      <th className="p-3.5 text-zinc-400 whitespace-nowrap">Target SLA Threshold</th>
                      <th className="p-3.5 text-right whitespace-nowrap">Audit Status</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${'divide-white/5 text-zinc-300'}`}>
                    {lifecycle.verification.metricsComparison.map((m) => (
                      <tr key={m.metric} className="hover:bg-white/[0.02]">
                        <td className={`p-3.5 font-sans font-bold ${'text-white'}`}>{m.metric}</td>
                        <td className="p-3.5 text-rose-400 font-semibold">{m.preRemediation}</td>
                        <td className="p-3.5 text-emerald-400 font-bold">{m.postRemediation}</td>
                        <td className="p-3.5 text-zinc-400">{m.expectedThreshold}</td>
                        <td className="p-3.5 text-right">
                          <span className="px-2.5 py-1 rounded text-[11px] uppercase font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            NORMALIZED
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Cryptographic Sign-Off Callout */}
            <div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
              'bg-black/40 border-white/5'
            }`}>
              <div className="space-y-1">
                <span className="text-[10px] text-zinc-400 uppercase font-bold block">Cryptographic Audit Proof</span>
                <span className={`font-mono text-xs ${'text-zinc-200'}`}>
                  {lifecycle.verification.auditSignOff}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void copyToClipboard(lifecycle.verification.auditSignOff);
                    setCopiedLogProof(true);
                    setTimeout(() => setCopiedLogProof(false), 2000);
                  }}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    'bg-[#0B0D14] hover:bg-white/[0.1] border-white/10 text-zinc-300'
                  }`}
                >
                  {copiedLogProof ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLogProof ? 'Copied' : 'Copy Hash'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const postMortemData = {
                      incidentId: incident.id,
                      title: incident.title,
                      rootCause: lifecycle.rootCause.primaryCause,
                      mttr: `${lifecycle.verification.mttrSeconds}s`,
                      timeline: incident.rootCauseTimeline,
                      auditProof: lifecycle.verification.auditSignOff
                    };
                    const blob = new Blob([JSON.stringify(postMortemData, null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `incident-${incident.id}-postmortem.json`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Post-Mortem</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4. FOOTER SAMPLE OF RAW ALERTS (SPACIOUS ACCORDION/LIST) */}
      {incident.rawAlertsSample && incident.rawAlertsSample.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between text-xs">
            <span className={`font-bold uppercase tracking-wider text-[11px] ${'text-zinc-400'}`}>
              Deduplicated Telemetry Alerts ({incident.rawAlertsSample.length} samples shown)
            </span>
            <span className="text-zinc-400 font-mono text-[11px]">
              {incident.correlatedAlertsCount} raw alerts collapsed into this incident
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-mono text-xs max-h-48 overflow-y-auto pr-1">
            {incident.rawAlertsSample.map((alert) => (
              <div
                key={alert.id}
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                  'bg-[#0D0E14] border-white/5 text-zinc-200'
                }`}
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="text-[11px] truncate font-medium">
                    {alert.message}
                  </div>
                  <div className="text-[10px] text-zinc-400 flex items-center gap-2">
                    <span className="text-[#FF9900] font-semibold">{alert.source}</span>
                    <span>•</span>
                    <span>{alert.service}</span>
                  </div>
                </div>
                <span className="text-[10px] text-zinc-400 shrink-0 font-semibold">
                  {alert.timestamp}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <FixPRGeneratorModal
        isOpen={isFixPrOpen}
        incidentId={incident.id}
        tenantId={tenantId}
        isLoading={isFixPrLoading}
        prData={fixPrData}
        onClose={() => setIsFixPrOpen(false)}
        onSendToImmuneGate={handleStagePrInImmuneGate}
      />

      <EvidencePackModal
        bundle={evidenceBundle}
        onClose={() => setEvidenceBundle(null)}
      />
    </div>
  );
};
