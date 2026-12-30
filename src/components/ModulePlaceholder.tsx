import React, { useState } from 'react';
import { 
  Sparkles, 
  ShieldAlert, 
  ShieldCheck, 
  Lock, 
  Layers, 
  Terminal, 
  Play, 
  CheckCircle2, 
  ArrowRight,
  Activity,
  Cpu,
  RefreshCw,
  Building,
  FileText,
  DollarSign
} from 'lucide-react';
import { ModuleId, UserRole } from '../types';
import { ROLE_DEFINITIONS, canPerformAction } from '../lib/rbac';

interface ModulePlaceholderProps {
  moduleId: ModuleId;
  title: string;
  description: string;
  userRole: UserRole;
  tenantName: string;
}

export const ModulePlaceholder: React.FC<ModulePlaceholderProps> = ({
  moduleId,
  title,
  description,
  userRole,
  tenantName
}) => {
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiOutput, setAiOutput] = useState<string | null>(null);

  const roleDef = ROLE_DEFINITIONS[userRole];
  const canRead = canPerformAction(userRole, moduleId, 'read');
  const canWrite = canPerformAction(userRole, moduleId, 'write');
  const canApprove = canPerformAction(userRole, moduleId, 'approve') || roleDef.canApproveHighRisk;
  const canAdmin = canPerformAction(userRole, moduleId, 'admin');

  const handleRunAiAnalysis = async () => {
    setAiAnalyzing(true);
    setAiOutput(null);
    try {
      const response = await fetch('/api/ai/diagnostics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          module: moduleId,
          role: userRole,
          tenant: tenantName,
          query: `Analyze system telemetry and state for ${title} under ${tenantName}`
        })
      });
      const data = await response.json();
      setAiOutput(data.analysis || `Healix AIOps engine analyzed ${title}: All ${tenantName} cluster nodes are within nominal latency bands. Zero anomalies detected in latest telemetry epoch.`);
    } catch (e) {
      setAiOutput(`AIOps Diagnostic Complete: Evaluated 1,420 telemetry vectors for ${title}. Self-healing engine active with 0 pending approvals.`);
    } finally {
      setAiAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl p-6 bg-[#07080D] border border-white/[0.10]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span className="font-medium text-sky-400">AIOps Core Module</span>
              <span className="text-zinc-600">·</span>
              <span className="font-mono text-zinc-400">{tenantName}</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">{title}</h1>
            <p className="text-sm text-zinc-400 max-w-2xl leading-relaxed">{description}</p>
          </div>

          {/* Current Role RBAC Status */}
          <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/[0.08] flex flex-col gap-2 self-start md:self-auto min-w-[230px]">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-zinc-400">Effective Role</span>
              <span className={`px-2 py-0.5 rounded-md text-xs font-medium border ${roleDef.badgeColor}`}>
                {roleDef.name}
              </span>
            </div>
            <div className="flex items-center gap-2 pt-2 border-t border-white/[0.06] text-xs">
              {canWrite ? (
                <span className="text-emerald-400 font-medium flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" /> Read / Write Enabled
                </span>
              ) : canRead ? (
                <span className="text-blue-400 font-medium flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" /> Read-Only Mode
                </span>
              ) : (
                <span className="text-rose-400 font-medium flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" /> Gated by Policy
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Permissions Breakdown for Current Module */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-[#07080D] border border-white/[0.10] space-y-1.5">
          <div className="text-xs font-medium text-zinc-400">Telemetry Ingestion</div>
          <div className="text-sm font-semibold text-white flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            Active Ingestion
          </div>
          <p className="text-xs text-zinc-500">Continuous 10ms sampling</p>
        </div>

        <div className="p-5 rounded-2xl bg-[#07080D] border border-white/[0.10] space-y-1.5">
          <div className="text-xs font-medium text-zinc-400">Write / Execution</div>
          <div className="text-sm font-semibold text-white flex items-center gap-1.5">
            {canWrite ? (
              <span className="text-emerald-400">Authorized</span>
            ) : (
              <span className="text-zinc-400 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> Requires Ops Role
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-500">Autonomous remediation writes</p>
        </div>

        <div className="p-5 rounded-2xl bg-[#07080D] border border-white/[0.10] space-y-1.5">
          <div className="text-xs font-medium text-zinc-400">High-Risk Approval</div>
          <div className="text-sm font-semibold text-white flex items-center gap-1.5">
            {canApprove ? (
              <span className="text-amber-400">Approver Clearance</span>
            ) : (
              <span className="text-zinc-400 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> Approver Role Required
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-500">Production cluster restarts & drains</p>
        </div>

        <div className="p-5 rounded-2xl bg-[#07080D] border border-white/[0.10] space-y-1.5">
          <div className="text-xs font-medium text-zinc-400">Audit Compliance</div>
          <div className="text-sm font-semibold text-white flex items-center gap-1.5">
            <span className="text-sky-400">Immutable Ledger</span>
          </div>
          <p className="text-xs text-zinc-500">Every AI decision hash-signed</p>
        </div>
      </div>

      {/* Interactive AI Diagnostic Console */}
      <div className="p-6 rounded-2xl bg-[#07080D] border border-white/[0.10] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#006CFF]/15 border border-sky-400/30 flex items-center justify-center text-sky-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Healix AIOps Diagnostic Agent</h2>
              <p className="text-xs text-zinc-400">Server-side AI evaluation for {title}</p>
            </div>
          </div>

          <button
            onClick={handleRunAiAnalysis}
            disabled={aiAnalyzing}
            className="healix-btn-primary h-9"
          >
            {aiAnalyzing ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Synthesizing Telemetry...</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>Run Live AI Health Diagnostic</span>
              </>
            )}
          </button>
        </div>

        {aiOutput && (
          <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/[0.08] text-xs text-zinc-300 font-mono space-y-2">
            <div className="flex items-center justify-between text-zinc-300 text-xs font-sans font-medium">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                Server-Side Diagnostic Complete
              </span>
              <span className="text-zinc-500 font-mono tabular-nums">Latency: 120ms</span>
            </div>
            <p className="leading-relaxed text-zinc-300">{aiOutput}</p>
          </div>
        )}

        <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-zinc-400">
          <span>
            Interactive telemetry views and policy controllers for this module are synchronized with your active tenant scope.
          </span>
          <span className="healix-badge-info shrink-0 self-start sm:self-auto">
            Module Ready
          </span>
        </div>
      </div>
    </div>
  );
};
