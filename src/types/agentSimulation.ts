import { ObservabilityLayer, UserRole } from '../types';

export type AgentRole = 
  | 'detection'
  | 'investigation'
  | 'correlation'
  | 'root_cause'
  | 'sop'
  | 'policy'
  | 'remediation'
  | 'verification'
  | 'learning';

export type SimulationStatus = 
  | 'idle' 
  | 'running' 
  | 'paused' 
  | 'waiting_approval' 
  | 'healed' 
  | 'failed' 
  | 'rolled_back';

export type SimulationSpeed = 1 | 5 | 10;
export type SimulationMode = 'autonomous' | 'assisted';
export type AudienceView = 'customer' | 'technical';

export interface ToolCallData {
  agentRole: AgentRole;
  toolName: string;
  target: string;
  input: Record<string, any>;
  output: Record<string, any>;
  threshold?: string;
  actual?: string;
  expected?: string;
  conclusion?: string;
  status: 'success' | 'degraded' | 'failed';
  durationMs: number;
}

export interface SkillExecutionData {
  skillNumber: number;
  skillName: string;
  status: 'waiting' | 'executing' | 'complete' | 'failed';
  durationSec: number;
  actionText: string;
  resultText: string;
  targetService: string;
  instancesBefore?: string;
  instancesAfter?: string;
}

export interface TelemetryState {
  cpuPercent: number;
  memoryPercent: number;
  latencyMs: number;
  errorRatePercent: number;
  healthyInstances: number;
  totalInstances: number;
  requestVolumeRps: number;
  dbConnectionUtilizationPercent: number;
}

export interface AgentStepEvent {
  id: string;
  stepIndex: number;
  timeOffsetSec: number;
  displayTime: string;
  agentRole: AgentRole;
  title: string;
  category: 
    | 'observation'
    | 'evidence'
    | 'decision'
    | 'action'
    | 'result'
    | 'tool'
    | 'skill'
    | 'policy'
    | 'verification'
    | 'learning';
  summary: string;
  observation?: string;
  evidence?: string;
  decision?: string;
  action?: string;
  result?: string;
  toolCall?: ToolCallData;
  skillExecution?: SkillExecutionData;
  telemetrySnapshot?: TelemetryState;
  logLines?: string[];
  requiresApproval?: boolean;
}

export interface RootCauseCandidate {
  cause: string;
  confidencePercent: number;
  selected: boolean;
  rationale: string;
}

export interface VerificationCriterion {
  id: string;
  name: string;
  metric: string;
  target: string;
  achieved: string;
  status: 'pass' | 'fail' | 'pending';
}

export interface SopDefinition {
  id: string;
  name: string;
  version: string;
  matchPercent: number;
  historicalExecutions: number;
  successRatePercent: number;
  riskLevel: 'low' | 'medium' | 'high';
  status: 'Approved' | 'Review Required';
  requiresApproval: boolean;
  skillsCount: number;
  description: string;
}

export interface SimulationScenario {
  id: string;
  incidentId: string;
  title: string;
  severity: 'critical' | 'high' | 'warning';
  service: string;
  cluster: string;
  layer: ObservabilityLayer;
  objective: string;
  initialTelemetry: TelemetryState;
  midTelemetry: TelemetryState;
  finalTelemetry: TelemetryState;
  sop: SopDefinition;
  agentTimes: {
    detectionSec: number;
    investigationSec: number;
    correlationSec: number;
    sopSec: number;
    remediationSec: number;
    verificationSec: number;
    totalSec: number;
    mttrAvoidedMin: number;
  };
  rootCauseCandidates: RootCauseCandidate[];
  verificationCriteria: VerificationCriterion[];
  customerSummary: {
    whatHappened: string;
    whatHealixFound: string;
    whatHealixDid: string;
    skillsUsed: string;
    didRequireApproval: string;
    didItRecover: string;
    howVerified: string;
  };
  normalSteps: AgentStepEvent[];
  failureSteps?: AgentStepEvent[];
  rollbackSteps?: AgentStepEvent[];
}
