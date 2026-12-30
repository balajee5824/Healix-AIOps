import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Cpu,
  Database,
  Flame,
  HardDrive,
  Layers,
  Network,
  Play,
  Plus,
  Rocket,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  AgentExecutionGuardrails,
  AutonomousRemediationAgent,
  CustomAgentSpecialty,
  IncidentSeverity,
  ObservabilityLayer,
  Runbook,
  SOPRuleTriggerConfig,
  SOPTriggerCondition,
  SOPTriggerMetricSource,
  SOPTriggerOperator,
  Tenant,
  UserRole,
} from '../../types';
import { CloudPlatform, StructuredSOP } from '../../types/sopAndSkills';
import { INITIAL_STRUCTURED_SOPS } from '../../lib/sopAndSkillsData';
import { INITIAL_RUNBOOKS } from '../../lib/remediationData';
import {
  CUSTOM_AGENT_CONSTRAINTS,
  buildDefaultConditionsFromSop,
  sanitizeAutonomousAgent,
} from '../../lib/customAgentsData';
import { Z_INDEX } from '../../lib/layers';

interface DeployCustomAgentWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDeployAgent: (agent: AutonomousRemediationAgent) => Promise<void> | void;
  tenant: Tenant;
  userRole: UserRole;
  availableSops?: StructuredSOP[];
  availableRunbooks?: Runbook[];
  preselectedSop?: StructuredSOP | null;
  editingAgent?: AutonomousRemediationAgent | null;
}

type WizardStep = 1 | 2 | 3 | 4;

const SPECIALTY_OPTIONS: {
  id: CustomAgentSpecialty;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'database_recovery',
    label: 'Database Recovery',
    desc: 'RDS pools, PgBouncer drains, replication lag',
    icon: Database,
  },
  {
    id: 'k8s_workload',
    label: 'Kubernetes Workload',
    desc: 'CrashLoopBackOff, OOMKilled, HPA scaling',
    icon: Cpu,
  },
  {
    id: 'network_edge',
    label: 'Network & Edge',
    desc: 'ALB 5xx spikes, BGP failover, packet loss',
    icon: Network,
  },
  {
    id: 'gpu_inference',
    label: 'GPU & AI Inference',
    desc: 'H100 NVLink cordons, vLLM drain, KV flush',
    icon: Bot,
  },
  {
    id: 'storage_finops',
    label: 'Storage & FinOps',
    desc: 'EBS expansion, volume pruning, idle reclaim',
    icon: HardDrive,
  },
  {
    id: 'custom_sop',
    label: 'Custom SOP Agent',
    desc: 'Custom telemetry thresholds & runbook rules',
    icon: Layers,
  },
];

const METRIC_SOURCES: SOPTriggerMetricSource[] = [
  'CloudWatch',
  'Prometheus',
  'Datadog',
  'ADOT EKS',
  'RDS Performance Insights',
  'ALB / VPC Flow',
];

const OPERATORS: SOPTriggerOperator[] = ['>', '>=', '<', '<=', '==', 'contains'];

const WINDOWS = ['1m', '3m', '5m', '10m', '15m'];

const SIGNAL_SUGGESTIONS = [
  'DatabaseConnectionsUtilization',
  'DBLoadWaitQueueLatency',
  'container_oom_events_total',
  'pod_memory_working_set_percent',
  'HTTPCode_Target_5XX_Count',
  'TargetResponseTime_p99',
  'NetworkPacketLossPercent',
  'CPUUtilization',
  'VolumeUtilizationPercent',
  'NVLinkThermalThrottleCount',
];

const SEVERITY_OPTIONS: { id: IncidentSeverity; label: string }[] = [
  { id: 'disaster', label: 'Disaster (P1)' },
  { id: 'critical', label: 'Critical (P2)' },
  { id: 'warning', label: 'Warning (P3)' },
  { id: 'info', label: 'Info (P4)' },
];

const NOTIFICATION_CHANNELS: ('Slack' | 'PagerDuty' | 'Jira' | 'ServiceNow')[] = [
  'Slack',
  'PagerDuty',
  'Jira',
  'ServiceNow',
];

export const DeployCustomAgentWizardModal: React.FC<DeployCustomAgentWizardModalProps> = ({
  isOpen,
  onClose,
  onDeployAgent,
  tenant,
  userRole,
  availableSops = INITIAL_STRUCTURED_SOPS,
  availableRunbooks = INITIAL_RUNBOOKS,
  preselectedSop = null,
  editingAgent = null,
}) => {
  const [step, setStep] = useState<WizardStep>(1);
  const [isMounted, setIsMounted] = useState(false);

  // Step 1: Identity & SOP Binding
  const defaultSop = preselectedSop || availableSops[0];
  const [agentName, setAgentName] = useState('');
  const [description, setDescription] = useState('');
  const [specialty, setSpecialty] = useState<CustomAgentSpecialty>('database_recovery');
  const [selectedSopId, setSelectedSopId] = useState<string>(defaultSop?.id || '');
  const [selectedRunbookId, setSelectedRunbookId] = useState<string>(availableRunbooks[0]?.id || '');
  const [cloudPlatform, setCloudPlatform] = useState<CloudPlatform>('AWS');
  const [clusterScope, setClusterScope] = useState('eks-prod-us-east-1 · core-services');

  // Step 2: SOP Rule Trigger Configuration
  const [matchLogic, setMatchLogic] = useState<'ALL' | 'ANY'>('ALL');
  const [severityFilter, setSeverityFilter] = useState<IncidentSeverity[]>(['critical', 'disaster']);
  const [targetLayer, setTargetLayer] = useState<ObservabilityLayer>('Application/Middleware');
  const [cooldownMinutes, setCooldownMinutes] = useState<number>(10);
  const [conditions, setConditions] = useState<SOPTriggerCondition[]>([]);
  const [dryRunResult, setDryRunResult] = useState<{
    evaluatedAt: string;
    matched: boolean;
    summary: string;
    simulatedValues: { signal: string; observed: string; passed: boolean }[];
  } | null>(null);

  // Step 3: Autonomy & Safety Guardrails
  const [executionMode, setExecutionMode] =
    useState<AgentExecutionGuardrails['executionMode']>('canary_approval');
  const [maxCanaryPercent, setMaxCanaryPercent] = useState<number>(15);
  const [modelTierPreference, setModelTierPreference] =
    useState<AgentExecutionGuardrails['modelTierPreference']>('slm_first');
  const [requireApproverForHighRisk, setRequireApproverForHighRisk] = useState<boolean>(true);
  const [autoRollbackOnRegression, setAutoRollbackOnRegression] = useState<boolean>(true);
  const [notifyChannels, setNotifyChannels] = useState<
    ('Slack' | 'PagerDuty' | 'Jira' | 'ServiceNow')[]
  >(['Slack', 'PagerDuty']);

  // Step 4: Validation & Deploy
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isDeploying, setIsDeploying] = useState(false);
  const [deployDone, setDeployDone] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Reset / Initialize wizard state whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setValidationError(null);
    setIsDeploying(false);
    setDeployDone(false);
    setDryRunResult(null);

    if (editingAgent) {
      setAgentName(editingAgent.name);
      setDescription(editingAgent.description);
      setSpecialty(editingAgent.agentSpecialty);
      setSelectedSopId(editingAgent.boundSopId);
      setSelectedRunbookId(editingAgent.boundRunbookId || availableRunbooks[0]?.id || '');
      setCloudPlatform(editingAgent.cloudPlatform);
      setClusterScope(editingAgent.sopRuleTrigger.clusterScope);
      setMatchLogic(editingAgent.sopRuleTrigger.matchLogic);
      setSeverityFilter(editingAgent.sopRuleTrigger.severityFilter);
      setTargetLayer(editingAgent.sopRuleTrigger.targetLayer);
      setCooldownMinutes(editingAgent.sopRuleTrigger.cooldownMinutes);
      setConditions(editingAgent.sopRuleTrigger.conditions.map((c) => ({ ...c })));
      setExecutionMode(editingAgent.guardrails.executionMode);
      setMaxCanaryPercent(editingAgent.guardrails.maxCanaryPercent);
      setModelTierPreference(editingAgent.guardrails.modelTierPreference);
      setRequireApproverForHighRisk(editingAgent.guardrails.requireApproverForHighRisk);
      setAutoRollbackOnRegression(editingAgent.guardrails.autoRollbackOnRegression);
      setNotifyChannels([...editingAgent.guardrails.notifyChannels]);
      return;
    }

    const sop = preselectedSop || availableSops[0];
    if (sop) {
      const shortTitle = sop.title.replace(/\s+SOP$/i, '');
      setAgentName(`${shortTitle} Sentinel`);
      setDescription(sop.purpose);
      setSelectedSopId(sop.id);
      setCloudPlatform(sop.cloudPlatform);
      setTargetLayer(sop.applicableMonitoringLayer);
      setClusterScope(
        sop.cloudPlatform === 'Kubernetes'
          ? `eks-prod-us-east-1 · ${tenant.slug}`
          : `${tenant.region.split(' ')[0]} · ${tenant.slug}`
      );
      setConditions(buildDefaultConditionsFromSop(sop));
      setSpecialty(
        sop.applicableMonitoringLayer.includes('Database') ||
          sop.applicableMonitoringLayer.includes('Storage')
          ? 'database_recovery'
          : sop.cloudPlatform === 'Kubernetes'
          ? 'k8s_workload'
          : sop.applicableMonitoringLayer.includes('Network')
          ? 'network_edge'
          : 'custom_sop'
      );
      const matchingRunbook =
        availableRunbooks.find((rb) =>
          rb.name.toLowerCase().includes(shortTitle.split(' ')[0].toLowerCase())
        ) || availableRunbooks[0];
      setSelectedRunbookId(matchingRunbook?.id || '');
      setExecutionMode(sop.riskLevel === 'low' ? 'autonomous' : 'canary_approval');
    } else {
      setAgentName('Custom Telemetry Auto-Healer');
      setDescription('Autonomous agent evaluating telemetry triggers against approved SOPs.');
      setConditions([
        {
          id: `cond-${Date.now().toString(36)}`,
          metricSource: 'CloudWatch',
          signalName: 'HTTPCode_Target_5XX_Count',
          operator: '>',
          threshold: '3.5%',
          evaluationWindow: '3m',
        },
      ]);
    }
  }, [isOpen, editingAgent, preselectedSop, availableSops, availableRunbooks, tenant.region, tenant.slug]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeploying) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isDeploying, onClose]);

  const selectedSop = useMemo(
    () => availableSops.find((s) => s.id === selectedSopId) || availableSops[0] || null,
    [availableSops, selectedSopId]
  );

  const selectedRunbook = useMemo(
    () => availableRunbooks.find((r) => r.id === selectedRunbookId) || null,
    [availableRunbooks, selectedRunbookId]
  );

  const effectiveRiskLevel: 'low' | 'medium' | 'high' = selectedSop?.riskLevel || 'medium';

  const handleSelectSop = (sopId: string) => {
    setSelectedSopId(sopId);
    const sop = availableSops.find((s) => s.id === sopId);
    if (!sop) return;
    setCloudPlatform(sop.cloudPlatform);
    setTargetLayer(sop.applicableMonitoringLayer);
    setConditions(buildDefaultConditionsFromSop(sop));
    setDryRunResult(null);
    if (!editingAgent) {
      const baseTitle = sop.title.replace(/\s+SOP$/i, '');
      setAgentName(`${baseTitle} Sentinel`);
      setDescription(sop.purpose);
      if (sop.riskLevel === 'high' && executionMode === 'autonomous') {
        setExecutionMode('canary_approval');
      }
    }
  };

  const handleToggleSeverity = (sev: IncidentSeverity) => {
    setSeverityFilter((prev) => {
      if (prev.includes(sev)) {
        return prev.length > 1 ? prev.filter((s) => s !== sev) : prev;
      }
      return [...prev, sev];
    });
  };

  const handleAddCondition = () => {
    if (conditions.length >= CUSTOM_AGENT_CONSTRAINTS.MAX_CONDITIONS) return;
    setConditions((prev) => [
      ...prev,
      {
        id: `cond-${Date.now().toString(36)}-${prev.length}`,
        metricSource: cloudPlatform === 'Kubernetes' ? 'Prometheus' : 'CloudWatch',
        signalName: 'TargetResponseTime_p99',
        operator: '>',
        threshold: '350ms',
        evaluationWindow: '3m',
      },
    ]);
    setDryRunResult(null);
  };

  const handleRemoveCondition = (id: string) => {
    if (conditions.length <= 1) return;
    setConditions((prev) => prev.filter((c) => c.id !== id));
    setDryRunResult(null);
  };

  const handleUpdateCondition = (
    id: string,
    field: keyof SOPTriggerCondition,
    value: string
  ) => {
    setConditions((prev) =>
      prev.map((c) => (c.id === id ? { ...c, [field]: value } : c))
    );
    setDryRunResult(null);
  };

  const handleImportFromSop = () => {
    if (!selectedSop) return;
    setConditions(buildDefaultConditionsFromSop(selectedSop));
    setDryRunResult(null);
  };

  const handleRunRuleDryRun = () => {
    const simulatedValues = conditions.map((c, idx) => {
      const numericMatch = c.threshold.match(/(\d+(?:\.\d+)?)/);
      const baseNum = numericMatch ? parseFloat(numericMatch[1]) : 80;
      const suffix = c.threshold.replace(/[\d.\s]/g, '');
      const shouldFailOne = matchLogic === 'ANY' && idx > 0;
      let observedNum = baseNum;
      if (c.operator === '<' || c.operator === '<=') {
        observedNum = shouldFailOne ? baseNum + 15 : Math.max(1, baseNum - 12);
      } else {
        observedNum = shouldFailOne ? Math.max(0, baseNum - 18) : Math.round((baseNum + 9) * 10) / 10;
      }
      return {
        signal: `${c.metricSource}:${c.signalName}`,
        observed: c.operator === 'contains' ? `matched("${c.threshold}")` : `${observedNum}${suffix}`,
        passed: !shouldFailOne,
      };
    });

    const matched =
      matchLogic === 'ALL'
        ? simulatedValues.every((s) => s.passed)
        : simulatedValues.some((s) => s.passed);

    setDryRunResult({
      evaluatedAt: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      matched,
      summary: matched
        ? `Rule fired (${matchLogic} semantics). Agent would dispatch SOP "${selectedSop?.title || 'SOP'}" in ${executionMode.replace('_', ' ')} mode.`
        : 'Rule conditions did not cross threshold; telemetry kept under passive observation.',
      simulatedValues,
    });
  };

  const handleToggleNotifyChannel = (ch: 'Slack' | 'PagerDuty' | 'Jira' | 'ServiceNow') => {
    setNotifyChannels((prev) =>
      prev.includes(ch) ? prev.filter((item) => item !== ch) : [...prev, ch]
    );
  };

  const validateStep = (targetStep: WizardStep): string | null => {
    if (targetStep >= 2) {
      if (!agentName.trim()) return 'Please provide an autonomous agent name.';
      if (!selectedSop) return 'Please select an approved SOP to bind to this agent.';
      if (!clusterScope.trim()) return 'Please specify a target cluster or infrastructure scope.';
    }
    if (targetStep >= 3) {
      if (conditions.length === 0) return 'Add at least one SOP rule trigger condition.';
      const hasBlankSignal = conditions.some(
        (c) => !c.signalName.trim() || !c.threshold.trim()
      );
      if (hasBlankSignal) {
        return 'Each SOP trigger condition requires both a telemetry signal and threshold value.';
      }
    }
    return null;
  };

  const handleNext = () => {
    const nextStep = Math.min(4, step + 1) as WizardStep;
    const err = validateStep(nextStep);
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError(null);
    setStep(nextStep);
  };

  const handleBack = () => {
    setValidationError(null);
    setStep((prev) => Math.max(1, prev - 1) as WizardStep);
  };

  const compiledRuleExpression = useMemo(() => {
    const joiner = matchLogic === 'ALL' ? '\n  AND ' : '\n  OR  ';
    const condLines = conditions
      .map(
        (c) =>
          `${c.metricSource}.${c.signalName || '<signal>'} ${c.operator} "${
            c.threshold || '<threshold>'
          }" [win:${c.evaluationWindow}]`
      )
      .join(joiner);
    return `WHEN severity IN [${severityFilter.join(', ')}]\n  IF (${condLines})\n  COOLDOWN ${cooldownMinutes}m ON "${clusterScope || 'fleet'}"\n  THEN EXECUTE "${selectedSop?.title || 'Bound SOP'}"`;
  }, [matchLogic, conditions, severityFilter, cooldownMinutes, clusterScope, selectedSop]);

  const handleDeploySubmit = async () => {
    const err = validateStep(4);
    if (err || !selectedSop) {
      setValidationError(err || 'Unable to resolve bound SOP.');
      return;
    }
    setValidationError(null);
    setIsDeploying(true);

    const nowIso = new Date().toISOString();
    const triggerRule: SOPRuleTriggerConfig = {
      matchLogic,
      severityFilter,
      targetLayer,
      clusterScope: clusterScope.trim(),
      cooldownMinutes,
      conditions,
    };

    const effectiveExecutionMode: AgentExecutionGuardrails['executionMode'] =
      effectiveRiskLevel === 'high' &&
      requireApproverForHighRisk &&
      executionMode === 'autonomous'
        ? 'canary_approval'
        : executionMode;

    const guardrails: AgentExecutionGuardrails = {
      executionMode: effectiveExecutionMode,
      maxCanaryPercent,
      modelTierPreference,
      requireApproverForHighRisk,
      autoRollbackOnRegression,
      notifyChannels,
    };

    const agentStatus: AutonomousRemediationAgent['status'] =
      effectiveExecutionMode === 'shadow' ? 'shadow' : 'active';

    const rawAgent: AutonomousRemediationAgent = {
      id: editingAgent?.id || `agent-${Date.now().toString(36)}`,
      tenantId: tenant.id,
      name: agentName.trim(),
      description: description.trim() || selectedSop.purpose,
      agentSpecialty: specialty,
      status: editingAgent?.status === 'paused' ? 'paused' : agentStatus,
      boundSopId: selectedSop.id,
      boundSopTitle: selectedSop.title,
      boundRunbookId: selectedRunbook?.id,
      boundRunbookName: selectedRunbook?.name,
      cloudPlatform,
      riskLevel: effectiveRiskLevel,
      sopRuleTrigger: triggerRule,
      guardrails,
      deployedBy:
        editingAgent?.deployedBy ||
        (userRole === 'ops_engineer'
          ? 'Alex Rivera (Ops Engineer)'
          : userRole === 'approver'
          ? 'Sarah Chen (Approver)'
          : `${userRole.replace('_', ' ')}`),
      deployedRole: editingAgent?.deployedRole || userRole,
      deployedAt: editingAgent?.deployedAt || nowIso,
      updatedAt: nowIso,
      triggersMatchedCount: editingAgent?.triggersMatchedCount ?? 0,
      successfulHealCount: editingAgent?.successfulHealCount ?? 0,
      lastTriggeredAt: editingAgent?.lastTriggeredAt,
    };

    const sanitized = sanitizeAutonomousAgent(rawAgent);

    try {
      await onDeployAgent(sanitized);
      setDeployDone(true);
      setTimeout(() => {
        setIsDeploying(false);
        onClose();
      }, 650);
    } catch {
      setIsDeploying(false);
      setValidationError('Failed to save agent configuration. Please retry.');
    }
  };

  if (!isOpen || !isMounted) return null;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="deploy-agent-wizard-title"
      className={`healix-portal-root fixed inset-0 ${Z_INDEX.MODAL} flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-md overflow-y-auto`}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDeploying) onClose();
      }}
    >
      <div
        className="w-[calc(100vw-1.5rem)] sm:w-full max-w-5xl rounded-2xl bg-[#07080D] border border-white/[0.12] shadow-2xl flex flex-col overflow-hidden my-auto max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-white/[0.08] bg-[#0B0D14] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/35 text-sky-300 flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="deploy-agent-wizard-title"
                className="text-base sm:text-lg font-semibold text-white truncate"
              >
                {editingAgent
                  ? `Configure Agent · ${editingAgent.name}`
                  : 'Deploy Custom Autonomous Remediation Agent'}
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                {tenant.name} · Bind an approved SOP with rule triggers and blast-radius guardrails
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close agent deployment wizard"
            disabled={isDeploying}
            onClick={onClose}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4-Step Progress Bar */}
        <div className="px-5 sm:px-6 py-3 border-b border-white/[0.07] bg-[#090B11] grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
          {[
            { num: 1 as const, label: '01. Identity & SOP' },
            { num: 2 as const, label: '02. SOP Rule Triggers' },
            { num: 3 as const, label: '03. Guardrails & AI' },
            { num: 4 as const, label: '04. Review & Deploy' },
          ].map((item) => {
            const isCurrent = step === item.num;
            const isCompleted = step > item.num;
            return (
              <button
                key={item.num}
                type="button"
                onClick={() => {
                  if (item.num < step) {
                    setValidationError(null);
                    setStep(item.num);
                  } else if (item.num > step) {
                    const err = validateStep(item.num);
                    if (!err) {
                      setValidationError(null);
                      setStep(item.num);
                    } else {
                      setValidationError(err);
                    }
                  }
                }}
                className={`px-3 py-2 rounded-xl border text-left text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
                  isCurrent
                    ? 'bg-[#0D1A38] border-sky-400/55 text-white'
                    : isCompleted
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                    : 'bg-[#0D0E14] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {isCompleted ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isCurrent ? 'bg-sky-400' : 'bg-zinc-600'
                    }`}
                  />
                )}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main Wizard Body (Left Config + Right Live Rule Preview) */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Form Column */}
          <div className="lg:col-span-7 space-y-5">
            {validationError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{validationError}</span>
              </div>
            )}

            {/* STEP 1: IDENTITY & SOP BINDING */}
            {step === 1 && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-white mb-2">
                    Agent Specialty
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {SPECIALTY_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const active = specialty === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSpecialty(opt.id)}
                          className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-2.5 ${
                            active
                              ? 'bg-[#0D1A38] border-sky-400/55 text-white'
                              : 'bg-[#0B0D14] border-white/[0.08] text-zinc-300 hover:border-white/[0.18]'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 mt-0.5 shrink-0 ${
                              active ? 'text-sky-300' : 'text-zinc-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white">{opt.label}</p>
                            <p className="text-[11px] text-zinc-400 truncate">{opt.desc}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="wizard-agent-name"
                      className="text-xs font-medium text-zinc-300 block"
                    >
                      Agent Name *
                    </label>
                    <input
                      id="wizard-agent-name"
                      type="text"
                      maxLength={CUSTOM_AGENT_CONSTRAINTS.NAME_MAX}
                      value={agentName}
                      onChange={(e) => setAgentName(e.target.value)}
                      placeholder="e.g. Aurora Connection Pool Sentinel"
                      className="w-full bg-[#0D0E14] border border-white/[0.12] rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="wizard-cluster-scope"
                      className="text-xs font-medium text-zinc-300 block"
                    >
                      Target Cluster / Resource Scope *
                    </label>
                    <input
                      id="wizard-cluster-scope"
                      type="text"
                      maxLength={CUSTOM_AGENT_CONSTRAINTS.CLUSTER_SCOPE_MAX}
                      value={clusterScope}
                      onChange={(e) => setClusterScope(e.target.value)}
                      placeholder="e.g. eks-prod-us-east-1 · checkout"
                      className="w-full bg-[#0D0E14] border border-white/[0.12] rounded-xl px-3 py-2 text-xs font-mono text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="wizard-agent-desc"
                    className="text-xs font-medium text-zinc-300 block"
                  >
                    Operational Objective
                  </label>
                  <textarea
                    id="wizard-agent-desc"
                    rows={2}
                    maxLength={CUSTOM_AGENT_CONSTRAINTS.DESCRIPTION_MAX}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe what telemetry anomalies this agent monitors and how it resolves them..."
                    className="w-full bg-[#0D0E14] border border-white/[0.12] rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="wizard-sop-select"
                      className="text-xs font-medium text-zinc-300 block"
                    >
                      Bound SOP Document *
                    </label>
                    <select
                      id="wizard-sop-select"
                      value={selectedSopId}
                      onChange={(e) => handleSelectSop(e.target.value)}
                      className="w-full bg-[#0D0E14] border border-white/[0.12] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400 cursor-pointer"
                    >
                      {availableSops.map((sop) => (
                        <option key={sop.id} value={sop.id}>
                          {sop.title} ({sop.version} · {sop.riskLevel.toUpperCase()})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="wizard-runbook-select"
                      className="text-xs font-medium text-zinc-300 block"
                    >
                      Executable Runbook Playbook
                    </label>
                    <select
                      id="wizard-runbook-select"
                      value={selectedRunbookId}
                      onChange={(e) => setSelectedRunbookId(e.target.value)}
                      className="w-full bg-[#0D0E14] border border-white/[0.12] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400 cursor-pointer"
                    >
                      <option value="">SOP Native Procedures Only</option>
                      {availableRunbooks.map((rb) => (
                        <option key={rb.id} value={rb.id}>
                          {rb.name} ({rb.version})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-zinc-300 block">
                    Target Cloud Platform
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(['AWS', 'Kubernetes', 'GCP', 'Azure', 'Hybrid'] as CloudPlatform[]).map(
                      (platform) => (
                        <button
                          key={platform}
                          type="button"
                          onClick={() => setCloudPlatform(platform)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            cloudPlatform === platform
                              ? 'bg-sky-500/20 border-sky-400/55 text-white'
                              : 'bg-[#0D0E14] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {platform}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: CONFIGURABLE SOP RULE TRIGGERS */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      SOP Rule Trigger Conditions
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Configure telemetry thresholds and evaluation windows that wake this agent.
                    </p>
                  </div>
                  {selectedSop && (
                    <button
                      type="button"
                      onClick={handleImportFromSop}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-300 transition-colors cursor-pointer"
                    >
                      Import from SOP Rules
                    </button>
                  )}
                </div>

                {/* Match Logic, Layer & Cooldown */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-zinc-300 block">
                      Rule Evaluation Logic
                    </span>
                    <div className="grid grid-cols-2 p-1 rounded-xl bg-[#0D0E14] border border-white/[0.09]">
                      <button
                        type="button"
                        onClick={() => setMatchLogic('ALL')}
                        className={`py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          matchLogic === 'ALL'
                            ? 'bg-white text-black'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        ALL (AND)
                      </button>
                      <button
                        type="button"
                        onClick={() => setMatchLogic('ANY')}
                        className={`py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          matchLogic === 'ANY'
                            ? 'bg-white text-black'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        ANY (OR)
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="wizard-layer-select"
                      className="text-xs font-medium text-zinc-300 block"
                    >
                      Monitoring Layer
                    </label>
                    <select
                      id="wizard-layer-select"
                      value={targetLayer}
                      onChange={(e) => setTargetLayer(e.target.value as ObservabilityLayer)}
                      className="w-full bg-[#0D0E14] border border-white/[0.12] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400 cursor-pointer"
                    >
                      <option value="Storage/Database">Storage / Database</option>
                      <option value="Application/Middleware">Application / Middleware</option>
                      <option value="Operating System">Operating System</option>
                      <option value="Network">Network</option>
                      <option value="Compute">Compute</option>
                      <option value="AI/LLM Workloads">AI / LLM Workloads</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="wizard-cooldown-select"
                      className="text-xs font-medium text-zinc-300 block"
                    >
                      Trigger Cooldown
                    </label>
                    <select
                      id="wizard-cooldown-select"
                      value={cooldownMinutes}
                      onChange={(e) => setCooldownMinutes(Number(e.target.value))}
                      className="w-full bg-[#0D0E14] border border-white/[0.12] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400 cursor-pointer"
                    >
                      <option value={1}>1 min debounce</option>
                      <option value={5}>5 min debounce</option>
                      <option value={10}>10 min debounce</option>
                      <option value={15}>15 min debounce</option>
                      <option value={30}>30 min debounce</option>
                    </select>
                  </div>
                </div>

                {/* Severity Filter */}
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-zinc-300 block">
                    Incident Severity Filter
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {SEVERITY_OPTIONS.map((sev) => {
                      const active = severityFilter.includes(sev.id);
                      return (
                        <button
                          key={sev.id}
                          type="button"
                          onClick={() => handleToggleSeverity(sev.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0D1A38] border-sky-400/55 text-white'
                              : 'bg-[#0D0E14] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {sev.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Dynamic Condition Builder */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-300">
                      Rule Conditions ({conditions.length} / {CUSTOM_AGENT_CONSTRAINTS.MAX_CONDITIONS})
                    </span>
                    <button
                      type="button"
                      onClick={handleAddCondition}
                      disabled={conditions.length >= CUSTOM_AGENT_CONSTRAINTS.MAX_CONDITIONS}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 border border-white/[0.12] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Condition</span>
                    </button>
                  </div>

                  <datalist id="healix-signal-suggestions">
                    {SIGNAL_SUGGESTIONS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>

                  <div className="space-y-2.5">
                    {conditions.map((cond, idx) => (
                      <div
                        key={cond.id}
                        className="p-3 rounded-xl bg-[#0B0D14] border border-white/[0.09] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono text-sky-300">
                            Condition {idx + 1}
                          </span>
                          {conditions.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Remove condition ${idx + 1}`}
                              onClick={() => handleRemoveCondition(cond.id)}
                              className="p-1 rounded text-zinc-400 hover:text-rose-400 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                          <select
                            aria-label={`Condition ${idx + 1} metric source`}
                            value={cond.metricSource}
                            onChange={(e) =>
                              handleUpdateCondition(cond.id, 'metricSource', e.target.value)
                            }
                            className="sm:col-span-4 bg-[#07080D] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-400"
                          >
                            {METRIC_SOURCES.map((src) => (
                              <option key={src} value={src}>
                                {src}
                              </option>
                            ))}
                          </select>

                          <input
                            aria-label={`Condition ${idx + 1} signal name`}
                            list="healix-signal-suggestions"
                            type="text"
                            maxLength={CUSTOM_AGENT_CONSTRAINTS.SIGNAL_NAME_MAX}
                            value={cond.signalName}
                            onChange={(e) =>
                              handleUpdateCondition(cond.id, 'signalName', e.target.value)
                            }
                            placeholder="Metric / signal"
                            className="sm:col-span-4 bg-[#07080D] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400"
                          />

                          <select
                            aria-label={`Condition ${idx + 1} operator`}
                            value={cond.operator}
                            onChange={(e) =>
                              handleUpdateCondition(cond.id, 'operator', e.target.value)
                            }
                            className="sm:col-span-1 bg-[#07080D] border border-white/[0.1] rounded-lg px-1.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
                          >
                            {OPERATORS.map((op) => (
                              <option key={op} value={op}>
                                {op}
                              </option>
                            ))}
                          </select>

                          <input
                            aria-label={`Condition ${idx + 1} threshold`}
                            type="text"
                            maxLength={CUSTOM_AGENT_CONSTRAINTS.THRESHOLD_MAX}
                            value={cond.threshold}
                            onChange={(e) =>
                              handleUpdateCondition(cond.id, 'threshold', e.target.value)
                            }
                            placeholder="88%"
                            className="sm:col-span-2 bg-[#07080D] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400"
                          />

                          <select
                            aria-label={`Condition ${idx + 1} window`}
                            value={cond.evaluationWindow}
                            onChange={(e) =>
                              handleUpdateCondition(cond.id, 'evaluationWindow', e.target.value)
                            }
                            className="sm:col-span-1 bg-[#07080D] border border-white/[0.1] rounded-lg px-1.5 py-1.5 text-xs font-mono text-zinc-200 focus:outline-none focus:border-sky-400"
                          >
                            {WINDOWS.map((w) => (
                              <option key={w} value={w}>
                                {w}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Rule Dry-Run Tester */}
                <div className="pt-1 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-zinc-400">
                      Validate rule behavior against synthetic burst telemetry
                    </span>
                    <button
                      type="button"
                      id="wizard-test-rule-btn"
                      onClick={handleRunRuleDryRun}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-medium bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Test Rule Expression</span>
                    </button>
                  </div>

                  {dryRunResult && (
                    <div
                      id="wizard-rule-dryrun-result"
                      className="p-3.5 rounded-xl bg-emerald-950/25 border border-emerald-500/35 text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between text-emerald-300 font-medium">
                        <span>Rule Dry-Run Evaluation ({dryRunResult.evaluatedAt})</span>
                        <span className="font-mono">
                          {dryRunResult.matched ? 'TRIGGER MATCHED' : 'NO MATCH'}
                        </span>
                      </div>
                      <p className="text-zinc-200">{dryRunResult.summary}</p>
                      <div className="space-y-1 font-mono text-[11px] text-zinc-300">
                        {dryRunResult.simulatedValues.map((item) => (
                          <div key={item.signal} className="flex items-center justify-between gap-2">
                            <span className="truncate">{item.signal}</span>
                            <span className={item.passed ? 'text-emerald-300' : 'text-zinc-400'}>
                              observed {item.observed} ({item.passed ? 'MATCH' : 'BELOW'})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 3: AUTONOMY, AI ROUTER & SAFETY GUARDRAILS */}
            {step === 3 && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-white">
                    Execution Autonomy Mode
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      {
                        id: 'shadow' as const,
                        title: 'Shadow Only',
                        desc: 'Read-only dry-run parity scoring with zero cluster mutations.',
                        icon: Shield,
                      },
                      {
                        id: 'canary_approval' as const,
                        title: 'Canary + Approval',
                        desc: 'Pre-flight check + Approver gate prior to bounded rollout.',
                        icon: ShieldCheck,
                      },
                      {
                        id: 'autonomous' as const,
                        title: 'Autonomous Heal',
                        desc: 'Executes bounded canary steps immediately on trigger match.',
                        icon: Zap,
                      },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const isBlockedHighRisk =
                        opt.id === 'autonomous' &&
                        effectiveRiskLevel === 'high' &&
                        requireApproverForHighRisk;
                      const active = executionMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={isBlockedHighRisk}
                          onClick={() => setExecutionMode(opt.id)}
                          className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed space-y-1.5 ${
                            active
                              ? 'bg-[#0D1A38] border-sky-400/55 text-white'
                              : 'bg-[#0B0D14] border-white/[0.08] text-zinc-300 hover:border-white/[0.18]'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <Icon
                              className={`w-4 h-4 ${
                                active ? 'text-sky-300' : 'text-zinc-400'
                              }`}
                            />
                            <span className="text-xs font-semibold text-white">{opt.title}</span>
                          </div>
                          <p className="text-[11px] text-zinc-400 leading-relaxed">{opt.desc}</p>
                        </button>
                      );
                    })}
                  </div>

                  {effectiveRiskLevel === 'high' && requireApproverForHighRisk && (
                    <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-500/35 text-xs text-amber-200 flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        Bound SOP is classified <strong>High Risk</strong>. Mandatory Approver signoff keeps full autonomous bypass disabled until risk policy changes.
                      </span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-zinc-300 block">
                      AI Diagnostic Model Policy
                    </span>
                    <select
                      value={modelTierPreference}
                      onChange={(e) =>
                        setModelTierPreference(
                          e.target.value as AgentExecutionGuardrails['modelTierPreference']
                        )
                      }
                      className="w-full bg-[#0D0E14] border border-white/[0.12] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400 cursor-pointer"
                    >
                      <option value="slm_first">SLM-First + LLM Escalation (Recommended)</option>
                      <option value="slm_only">Deterministic SLM-Only (Lowest Cost)</option>
                      <option value="llm_escalated">Frontier LLM Deep RCA</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-300">Canary Blast-Radius Cap</span>
                      <span className="font-mono text-sky-300">{maxCanaryPercent}% of nodes</span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={50}
                      step={5}
                      value={maxCanaryPercent}
                      onChange={(e) => setMaxCanaryPercent(Number(e.target.value))}
                      className="w-full accent-sky-400 cursor-pointer mt-2"
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <label className="flex items-start gap-3 p-3 rounded-xl bg-[#0B0D14] border border-white/[0.08] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={requireApproverForHighRisk}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setRequireApproverForHighRisk(checked);
                        if (
                          checked &&
                          effectiveRiskLevel === 'high' &&
                          executionMode === 'autonomous'
                        ) {
                          setExecutionMode('canary_approval');
                        }
                      }}
                      className="mt-0.5 accent-sky-400"
                    />
                    <div className="text-xs">
                      <p className="font-medium text-white">
                        Require Approver signoff on High-Risk steps
                      </p>
                      <p className="text-zinc-400">
                        Enforces dual-operator RBAC gate before executing high-impact cluster actions.
                      </p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-3 rounded-xl bg-[#0B0D14] border border-white/[0.08] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoRollbackOnRegression}
                      onChange={(e) => setAutoRollbackOnRegression(e.target.checked)}
                      className="mt-0.5 accent-sky-400"
                    />
                    <div className="text-xs">
                      <p className="font-medium text-white">
                        Automatic rollback on P99 or 5xx regression
                      </p>
                      <p className="text-zinc-400">
                        Reverts to pinned baseline checkpoint if post-step verification probes degrade.
                      </p>
                    </div>
                  </label>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-zinc-300 block">
                    Outbound Notification Dispatch
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {NOTIFICATION_CHANNELS.map((ch) => {
                      const active = notifyChannels.includes(ch);
                      return (
                        <button
                          key={ch}
                          type="button"
                          onClick={() => handleToggleNotifyChannel(ch)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0D1A38] border-sky-400/55 text-white'
                              : 'bg-[#0D0E14] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {ch}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: REVIEW & DEPLOY */}
            {step === 4 && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Pre-Deployment Verification & Summary
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Confirm the agent manifest, SOP rule trigger syntax, and blast-radius controls before activating.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-[#0B0D14] border border-white/[0.08] space-y-1">
                    <span className="text-zinc-400">Agent Identity</span>
                    <p className="font-semibold text-white">{agentName}</p>
                    <p className="text-zinc-400 font-mono text-[11px]">
                      {cloudPlatform} · {clusterScope}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#0B0D14] border border-white/[0.08] space-y-1">
                    <span className="text-zinc-400">Bound SOP &amp; Runbook</span>
                    <p className="font-semibold text-white truncate">{selectedSop?.title}</p>
                    <p className="text-zinc-400 font-mono text-[11px] truncate">
                      {selectedRunbook?.name || 'SOP Native Steps'}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#0B0D14] border border-white/[0.08] space-y-1">
                    <span className="text-zinc-400">Autonomy &amp; Canary Cap</span>
                    <p className="font-semibold text-white capitalize">
                      {executionMode.replace('_', ' ')} · {maxCanaryPercent}% Cap
                    </p>
                    <p className="text-zinc-400 text-[11px]">
                      Auto-Rollback: {autoRollbackOnRegression ? 'Enabled' : 'Disabled'}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#0B0D14] border border-white/[0.08] space-y-1">
                    <span className="text-zinc-400">AI Router &amp; Notifications</span>
                    <p className="font-semibold text-white">{modelTierPreference.replace('_', ' ')}</p>
                    <p className="text-zinc-400 text-[11px]">
                      {notifyChannels.length > 0 ? notifyChannels.join(', ') : 'Console only'}
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-2 text-xs">
                  <p className="font-medium text-emerald-300">Deployment Readiness Checks</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-zinc-200">
                    {[
                      `RBAC Authority (${userRole.replace('_', ' ')}) verified`,
                      `${conditions.length} SOP trigger condition${conditions.length > 1 ? 's' : ''} compiled`,
                      `Blast-radius cap locked at ${maxCanaryPercent}%`,
                      'Audit ledger logging enabled',
                    ].map((check) => (
                      <div key={check} className="flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>{check}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Live SOP Rule & Manifest Preview Column */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="rounded-xl bg-[#05060A] border border-white/[0.09] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-zinc-300 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-sky-400" />
                  <span>Compiled SOP Rule Expression</span>
                </span>
                <span className="font-mono text-[11px] text-amber-300">
                  {effectiveRiskLevel.toUpperCase()} RISK
                </span>
              </div>

              <pre className="p-3 rounded-lg bg-[#0B0D14] border border-white/[0.07] text-[11px] font-mono text-sky-200 whitespace-pre-wrap leading-relaxed overflow-x-auto">
                {compiledRuleExpression}
              </pre>

              {selectedSop && (
                <div className="space-y-1.5 pt-1 border-t border-white/[0.07] text-xs">
                  <div className="flex items-center justify-between text-zinc-400">
                    <span>SOP Procedures</span>
                    <span className="font-mono text-white">
                      {selectedSop.procedures.length} ordered steps
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-zinc-400">
                    <span>Required Skills</span>
                    <span className="font-mono text-zinc-200">
                      {selectedSop.skillsRequired.length} bound
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-zinc-400">
                    <span>Rollback Guard</span>
                    <span className="text-emerald-300 font-medium">
                      {autoRollbackOnRegression ? 'Automatic' : 'Manual'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {selectedSop && selectedSop.triggerConditions.length > 0 && (
              <div className="rounded-xl bg-[#0B0D14] border border-white/[0.08] p-4 space-y-2">
                <p className="text-xs font-medium text-zinc-300">
                  SOP Source Trigger Definitions ({selectedSop.id})
                </p>
                <ul className="space-y-1.5 text-[11px] text-zinc-400">
                  {selectedSop.triggerConditions.map((tc) => (
                    <li key={tc} className="flex items-start gap-2">
                      <Zap className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                      <span>{tc}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Wizard Footer */}
        <div className="px-5 sm:px-6 py-4 border-t border-white/[0.08] bg-[#0B0D14] flex items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-zinc-400 font-mono">Step {step} of 4</div>

          <div className="flex items-center gap-2.5">
            {step > 1 && (
              <button
                type="button"
                disabled={isDeploying}
                onClick={handleBack}
                className="px-4 py-2 rounded-xl text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}

            <button
              type="button"
              disabled={isDeploying}
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-zinc-300 cursor-pointer"
            >
              Cancel
            </button>

            {step < 4 ? (
              <button
                type="button"
                id="wizard-next-btn"
                onClick={handleNext}
                className="px-5 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-zinc-200 text-black inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <span>Continue</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                id="wizard-deploy-agent-submit"
                disabled={isDeploying || deployDone}
                onClick={handleDeploySubmit}
                className="px-5 py-2 rounded-xl text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-black inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-70"
              >
                {deployDone ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Agent Deployed</span>
                  </>
                ) : (
                  <>
                    <Rocket className="w-3.5 h-3.5" />
                    <span>
                      {isDeploying
                        ? 'Deploying Agent...'
                        : editingAgent
                        ? 'Save Agent Policy'
                        : 'Deploy Autonomous Agent'}
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
