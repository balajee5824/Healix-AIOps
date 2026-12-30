import { ObservabilityLayer } from '../types';

export type PlaybookNodeType =
  | 'trigger'
  | 'condition'
  | 'diagnostic'
  | 'remediation'
  | 'restart'
  | 'health_check'
  | 'notify'
  | 'approval';

export type PlaybookNodeExecState =
  | 'idle'
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'skipped'
  | 'awaiting_approval';

export interface PlaybookNodeRetryPolicy {
  maxRetries: number;
  backoffSeconds: number;
}

export interface PlaybookNodeConfig {
  command?: string;
  targetService?: string;
  conditionExpression?: string;
  channel?: string;
  approverRole?: string;
  expectedStatus?: string;
  timeoutSeconds: number;
  retry: PlaybookNodeRetryPolicy;
}

export interface PlaybookNode {
  id: string;
  type: PlaybookNodeType;
  label: string;
  description: string;
  x: number;
  y: number;
  config: PlaybookNodeConfig;
}

export type PlaybookEdgeBranch = 'default' | 'true' | 'false';

export interface PlaybookEdge {
  id: string;
  sourceId: string;
  targetId: string;
  branch: PlaybookEdgeBranch;
  label?: string;
}

export interface PlaybookVersionSnapshot {
  version: string;
  savedAt: string;
  author: string;
  note: string;
  nodes: PlaybookNode[];
  edges: PlaybookEdge[];
}

export interface RemediationPlaybook {
  id: string;
  name: string;
  description: string;
  layer: ObservabilityLayer;
  riskLevel: 'low' | 'medium' | 'high';
  status: 'draft' | 'published';
  version: string;
  updatedAt: string;
  isTemplate?: boolean;
  isSeeded?: boolean;
  tags: string[];
  nodes: PlaybookNode[];
  edges: PlaybookEdge[];
  versions: PlaybookVersionSnapshot[];
}

export interface PlaybookValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  message: string;
  nodeId?: string;
}

export interface PlaybookExecutionLogEntry {
  id: string;
  nodeId: string;
  nodeLabel: string;
  status: PlaybookNodeExecState;
  message: string;
  timestamp: string;
  durationMs?: number;
  attempt?: number;
}
