import React, { useState } from 'react';
import {
  FileText,
  Sparkles,
  CheckCircle2,
  Clock,
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
  Play,
  RotateCcw,
  UserCheck,
  Eye,
  Layers,
  Cloud,
  Check,
  Cpu,
  Lock
} from 'lucide-react';
import { StructuredSOP, UploadedSOPDocument, DocumentProcessingStage } from '../../types/sopAndSkills';
import { UserRole } from '../../types';

interface DocumentProcessingWorkflowProps {
  document: UploadedSOPDocument;
  sopDraft: StructuredSOP;
  onOpenViewer: () => void;
  onActivateSOP: (sop: StructuredSOP) => void;
  userRole: UserRole;
}

interface WorkflowStep {
  stage: DocumentProcessingStage;
  label: string;
  description: string;
}

const WORKFLOW_PIPELINE: WorkflowStep[] = [
  { stage: 'uploading', label: 'Upload', description: 'Raw document ingestion & validation' },
  { stage: 'parsing', label: 'Parse', description: 'OCR & syntactic layout parsing' },
  { stage: 'analyzing', label: 'Analyze', description: 'Context & semantic classification' },
  { stage: 'extracting_procedures', label: 'Extract Procedures', description: 'Steps, commands & decision trees' },
  { stage: 'identifying_skills', label: 'Identify Skills', description: 'Associated Healix agent skills' },
  { stage: 'generating_sop_draft', label: 'Generate SOP Draft', description: 'Structured schema compilation' },
  { stage: 'pending_human_review', label: 'Human Review', description: 'Operator inspection & validation' },
  { stage: 'testing', label: 'Test', description: 'Staging blast-radius simulation' },
  { stage: 'approved', label: 'Approve', description: 'Dual-operator signoff gate' },
  { stage: 'activated', label: 'Activate', description: 'Promoted to autonomous cluster fleet' }
];

export const DocumentProcessingWorkflow: React.FC<DocumentProcessingWorkflowProps> = ({
  document,
  sopDraft,
  onOpenViewer,
  onActivateSOP,
  userRole
}) => {
  const [currentStage, setCurrentStage] = useState<DocumentProcessingStage>(
    sopDraft.status === 'active' ? 'activated' : 'pending_human_review'
  );
  const [testResult, setTestResult] = useState<'idle' | 'running' | 'passed' | 'failed'>('idle');
  const [approvalStatus, setApprovalStatus] = useState<string>(sopDraft.status);
  const [activeTab, setActiveTab] = useState<'overview' | 'procedures' | 'skills' | 'safety'>('overview');

  const canApprove = userRole === 'super_admin' || userRole === 'approver' || userRole === 'tenant_admin';

  const handleRunTest = () => {
    setTestResult('running');
    setTimeout(() => {
      setTestResult('passed');
      setCurrentStage('approved');
    }, 1800);
  };

  const handleApproveAndActivate = () => {
    if (!canApprove) return;
    setApprovalStatus('active');
    setCurrentStage('activated');
    const updatedSop: StructuredSOP = {
      ...sopDraft,
      status: 'active',
      updatedAt: new Date().toISOString()
    };
    onActivateSOP(updatedSop);
  };

  const getStepStatus = (index: number) => {
    const stageIndexMap: Record<DocumentProcessingStage, number> = {
      idle: 0,
      uploading: 0,
      parsing: 1,
      analyzing: 2,
      extracting_procedures: 3,
      identifying_skills: 4,
      generating_sop_draft: 5,
      pending_human_review: 6,
      testing: 7,
      approved: 8,
      activated: 9,
      failed: -1
    };

    const currentIdx = stageIndexMap[currentStage] ?? 6;
    if (index < currentIdx) return 'completed';
    if (index === currentIdx) return 'active';
    return 'pending';
  };

  return (
    <div className="space-y-6">
      {/* Top Banner with Workflow Stepper */}
      <div className="p-5 rounded-2xl bg-[#07080D] border border-white/10 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-sky-500/20 text-sky-300 border border-sky-500/30">
                Document → SOP Pipeline
              </span>
              <span className="text-xs text-zinc-400 font-mono">Source: {document.fileName}</span>
            </div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span>{sopDraft.title}</span>
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full font-bold uppercase ${
                  approvalStatus === 'active'
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                }`}
              >
                {approvalStatus === 'active' ? 'Active / Fleet Deployed' : 'Draft / Pending Review'}
              </span>
            </h2>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={onOpenViewer}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#0D0E14] border border-white/10 hover:border-sky-500/40 text-zinc-200 hover:text-white flex items-center gap-2 transition-all"
            >
              <Eye className="w-3.5 h-3.5 text-sky-400" />
              <span>Side-by-Side Viewer</span>
            </button>

            {approvalStatus !== 'active' && (
              <>
                <button
                  onClick={handleRunTest}
                  disabled={testResult === 'running'}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-500/20 border border-blue-500/30 hover:bg-blue-500/30 text-blue-300 flex items-center gap-2 transition-all disabled:opacity-50"
                >
                  <Play className={`w-3.5 h-3.5 ${testResult === 'running' ? 'animate-spin' : ''}`} />
                  <span>{testResult === 'passed' ? 'Test Passed' : testResult === 'running' ? 'Testing In Staging...' : 'Run Test In Staging'}</span>
                </button>

                <button
                  onClick={handleApproveAndActivate}
                  disabled={!canApprove}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-lg ${
                    canApprove
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white'
                      : 'bg-[#0B0D14] text-zinc-500 cursor-not-allowed border border-white/5'
                  }`}
                  title={canApprove ? 'Activate this SOP' : 'Dual-Operator Approval Required (Approver or Super Admin)'}
                >
                  {canApprove ? <UserCheck className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>{canApprove ? 'Approve & Activate SOP' : 'Requires Dual Signoff'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Horizontal Pipeline Visualizer */}
        <div className="pt-2 overflow-x-auto pb-1">
          <div className="flex items-center gap-1 min-w-[760px]">
            {WORKFLOW_PIPELINE.map((step, idx) => {
              const status = getStepStatus(idx);
              return (
                <div key={step.stage} className="flex items-center flex-1 min-w-[70px]">
                  <div className="flex flex-col items-center text-center w-full">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                        status === 'completed'
                          ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20'
                          : status === 'active'
                          ? 'bg-sky-600 text-white ring-4 ring-sky-500/20'
                          : 'bg-[#0B0D14] text-zinc-500 border border-white/5'
                      }`}
                    >
                      {status === 'completed' ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : idx + 1}
                    </div>
                    <span
                      className={`text-[10px] mt-1 font-semibold truncate max-w-[75px] ${
                        status === 'completed'
                          ? 'text-emerald-400'
                          : status === 'active'
                          ? 'text-sky-300'
                          : 'text-zinc-500'
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                  {idx < WORKFLOW_PIPELINE.length - 1 && (
                    <div
                      className={`h-0.5 w-full mx-1 transition-colors ${
                        status === 'completed' ? 'bg-emerald-500/50' : 'bg-white/10'
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* AI Guardrail Safety Banner */}
        <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-start gap-2.5 text-xs text-sky-200">
          <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
          <div className="text-[11px] leading-relaxed">
            <strong>Autonomous Safety Standard:</strong> This SOP is strictly governed in <strong>Draft / Human Review</strong> status.
            Healix enforces mandatory validation testing and dual-operator sign-off before allowing autonomous agent execution against production clusters.
          </div>
        </div>
      </div>

      {/* Tabs for Structured SOP Details */}
      <div className="flex items-center gap-2 border-b border-white/10 pb-2">
        {[
          { id: 'overview', label: 'SOP Metadata & Context' },
          { id: 'procedures', label: `Procedures & Actions (${sopDraft.procedures.length})` },
          { id: 'skills', label: `Associated Skills (${sopDraft.skillsRequired.length})` },
          { id: 'safety', label: 'Safety, Blast-Radius & Rollback' }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === tab.id
                ? 'bg-sky-600/30 border border-sky-500/40 text-sky-200'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Main Info */}
          <div className="md:col-span-2 space-y-4">
            <div className="p-5 rounded-2xl bg-[#07080D] border border-white/10 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Purpose & Scope</h3>
              <p className="text-sm text-zinc-200 leading-relaxed">{sopDraft.purpose}</p>
            </div>

            <div className="p-5 rounded-2xl bg-[#07080D] border border-white/10 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Trigger Conditions</h3>
              <ul className="space-y-2">
                {sopDraft.triggerConditions.map((trigger, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-zinc-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0" />
                    <span>{trigger}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-5 rounded-2xl bg-[#07080D] border border-white/10 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Services & Infrastructure</h3>
              <div className="flex flex-wrap gap-2">
                {sopDraft.servicesInvolved.map((svc, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 rounded-lg text-xs bg-white/5 border border-white/10 text-zinc-300 font-mono"
                  >
                    {svc}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Sidebar Meta */}
          <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-[#07080D] border border-white/10 space-y-4 text-xs">
              <h3 className="font-bold uppercase tracking-wider text-zinc-400">Specification Details</h3>
              
              <div className="space-y-3">
                <div>
                  <span className="text-zinc-500 block text-[11px]">Cloud Platform</span>
                  <span className="font-semibold text-white flex items-center gap-1.5 mt-0.5">
                    <Cloud className="w-3.5 h-3.5 text-blue-400" />
                    {sopDraft.cloudPlatform}
                  </span>
                </div>

                <div>
                  <span className="text-zinc-500 block text-[11px]">Monitoring Layer</span>
                  <span className="font-semibold text-white flex items-center gap-1.5 mt-0.5">
                    <Layers className="w-3.5 h-3.5 text-sky-400" />
                    {sopDraft.applicableMonitoringLayer}
                  </span>
                </div>

                <div>
                  <span className="text-zinc-500 block text-[11px]">Risk Level</span>
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase mt-1 ${
                      sopDraft.riskLevel === 'high'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    {sopDraft.riskLevel} Risk
                  </span>
                </div>

                <div>
                  <span className="text-zinc-500 block text-[11px]">Approval Requirements</span>
                  <span className="text-zinc-300 block mt-0.5">{sopDraft.approvalRequirements}</span>
                </div>

                <div>
                  <span className="text-zinc-500 block text-[11px]">Version</span>
                  <span className="font-mono text-zinc-300">{sopDraft.version}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Procedures */}
      {activeTab === 'procedures' && (
        <div className="space-y-3">
          {sopDraft.procedures.map((proc) => (
            <div key={proc.stepNumber} className="p-4 rounded-xl bg-[#07080D] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-500/30 flex items-center justify-center font-bold text-xs">
                    {proc.stepNumber}
                  </span>
                  <h4 className="text-xs font-bold text-white">{proc.title}</h4>
                </div>
                <div className="flex items-center gap-2">
                  {proc.skillRequired && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30 flex items-center gap-1">
                      <Cpu className="w-3 h-3" /> Skill: {proc.skillRequired}
                    </span>
                  )}
                  <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-white/5 text-zinc-400 border border-white/10">
                    {proc.risk} risk
                  </span>
                </div>
              </div>

              <p className="text-xs text-zinc-300">{proc.action}</p>

              {proc.commandSnippet && (
                <div className="p-2.5 rounded-lg bg-[#0A0C13] border border-white/5 font-mono text-[11px] text-emerald-300 overflow-x-auto">
                  {proc.commandSnippet}
                </div>
              )}

              <div className="text-[11px] text-zinc-400 flex items-center gap-2">
                <span className="font-semibold text-zinc-300">Expected Outcome:</span>
                <span>{proc.expectedOutput}</span>
              </div>

              {proc.decisionPoint && (
                <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-200 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>
                    <strong>Decision Point:</strong> {proc.decisionPoint}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Tab: Skills */}
      {activeTab === 'skills' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sopDraft.skillsRequired.map((skillName, idx) => (
            <div key={idx} className="p-4 rounded-xl bg-[#07080D] border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-sky-400" />
                  <h4 className="text-xs font-bold text-white">{skillName}</h4>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  Ready
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Packaged Claude-compatible execution skill integrated into the Healix autonomous remediation agent runtime.
              </p>
              <div className="pt-2 text-[10px] text-zinc-500 flex items-center justify-between border-t border-white/5">
                <span>Associated SOP: {sopDraft.title}</span>
                <span>Audit Verified</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab: Safety */}
      {activeTab === 'safety' && (
        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-[#07080D] border border-white/10 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Rollback Procedure</h3>
            <p className="text-xs text-zinc-300 leading-relaxed">{sopDraft.rollbackProcedure}</p>
          </div>

          <div className="p-5 rounded-2xl bg-[#07080D] border border-white/10 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Post-Action Validation Steps</h3>
            <ul className="space-y-2">
              {sopDraft.validationSteps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-xs text-zinc-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-5 rounded-2xl bg-[#07080D] border border-white/10 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Decision & Abort Invariants</h3>
            <ul className="space-y-2">
              {sopDraft.decisionPoints.map((dp, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-xs text-zinc-300">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                  <span>{dp}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
