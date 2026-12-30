import { ObservabilityLayer } from '../types';

export type DocumentFormat = 'pdf' | 'docx' | 'doc' | 'txt' | 'md' | 'yaml' | 'json' | 'zip';

export type DocumentProcessingStage =
  | 'idle'
  | 'uploading'
  | 'parsing'
  | 'analyzing'
  | 'extracting_procedures'
  | 'identifying_skills'
  | 'generating_sop_draft'
  | 'pending_human_review'
  | 'testing'
  | 'approved'
  | 'activated'
  | 'failed';

export type SOPStatus =
  | 'draft'
  | 'testing'
  | 'pending_approval'
  | 'approved'
  | 'active'
  | 'deprecated';

export type SOPSource =
  | 'uploaded_document'
  | 'manually_created'
  | 'ai_generated'
  | 'imported';

export type CloudPlatform = 'AWS' | 'Kubernetes' | 'GCP' | 'Azure' | 'On-Premises' | 'VMware' | 'Hybrid';

export interface SOPProcedureStep {
  stepNumber: number;
  title: string;
  action: string;
  commandSnippet?: string;
  expectedOutput: string;
  decisionPoint?: string;
  skillRequired?: string;
  risk: 'low' | 'medium' | 'high';
}

export interface StructuredSOP {
  id: string;
  title: string;
  purpose: string;
  version: string;
  status: SOPStatus;
  source: SOPSource;
  sourceDocumentName?: string;
  sourceDocumentId?: string;
  applicableMonitoringLayer: ObservabilityLayer;
  cloudPlatform: CloudPlatform;
  servicesInvolved: string[];
  triggerConditions: string[];
  preconditions: string[];
  requiredPermissions: string[];
  procedures: SOPProcedureStep[];
  decisionPoints: string[];
  skillsRequired: string[];
  validationSteps: string[];
  rollbackProcedure: string;
  riskLevel: 'low' | 'medium' | 'high';
  approvalRequirements: string;
  author: string;
  uploadedBy?: string;
  createdAt: string;
  updatedAt: string;
  lastTestedAt?: string;
  testStatus?: 'passed' | 'failed' | 'untested';
  versionHistory: {
    version: string;
    date: string;
    author: string;
    changes: string;
    diffSummary?: string;
    timestamp?: string;
  }[];
  auditHistory: {
    timestamp: string;
    action: string;
    actor: string;
    details: string;
  }[];
  isSeeded?: boolean;
}

export interface ClaudeSkillPackage {
  id: string;
  name: string;
  description: string;
  version: string;
  author: string;
  monitoringLayer: ObservabilityLayer;
  platform: CloudPlatform;
  awsServices: string[];
  triggerConditions: string[];
  requiredConnectors: string[];
  requiredPermissions: string[];
  preconditions: string[];
  procedure: {
    step: number;
    action: string;
    validation: string;
    rollback: string;
  }[];
  validation: string;
  rollback: string;
  risk: 'low' | 'medium' | 'high';
  examples: {
    input: string;
    output: string;
  }[];
  tags: string[];
  approvalStatus: 'pending_approval' | 'approved' | 'active' | 'deprecated';
  versionHistory: {
    version: string;
    date: string;
    notes: string;
  }[];
  sourcePackageName?: string;
  uploadedAt: string;
}

export interface UploadedSOPDocument {
  id: string;
  fileName: string;
  fileSizeFormatted: string;
  fileSizeBytes: number;
  format: DocumentFormat;
  version: string;
  uploadedBy: string;
  uploadDate: string;
  lastModified: string;
  processingStage: DocumentProcessingStage;
  progressPercent: number;
  extractedSopId?: string;
  extractedSopTitle?: string;
  associatedSkills: string[];
  associatedMonitoringLayers: ObservabilityLayer[];
  associatedCloud: CloudPlatform;
  riskLevel: 'low' | 'medium' | 'high';
  approvalStatus: 'draft' | 'pending_review' | 'approved' | 'rejected';
  rawTextPreview: string;
  structuredSopDraft?: StructuredSOP;
  versionHistory: {
    version: string;
    date: string;
    author: string;
    changes: string;
  }[];
  auditHistory: {
    timestamp: string;
    action: string;
    actor: string;
    details: string;
  }[];
}

export interface SOPTemplate {
  id: string;
  title: string;
  category: string;
  cloud: CloudPlatform;
  layer: ObservabilityLayer;
  risk: 'low' | 'medium' | 'high';
  description: string;
  skillsCount: number;
  sampleFile: string;
}

export interface IncidentToSOPRelationship {
  alertName: string;
  incidentId: string;
  incidentTitle: string;
  sopId: string;
  sopTitle: string;
  skills: string[];
  agentRole: string;
  actionTaken: string;
  verificationMethod: string;
  recoveryStatus: 'verified' | 'in_progress' | 'pending';
}
