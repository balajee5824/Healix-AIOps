import React, { useEffect, useState } from 'react';
import { 
  ShieldAlert, 
  Flame, 
  CheckCircle2, 
  XCircle, 
  BookOpen, 
  FileSearch, 
  AlertTriangle, 
  Check, 
  UserCheck 
} from 'lucide-react';
import { SopDefinition } from '../../types/agentSimulation';

interface ApprovalRequiredModalProps {
  isOpen: boolean;
  onApprove: () => void;
  onReject: () => void;
  agentName?: string;
  requestedAction?: string;
  reason?: string;
  sop?: SopDefinition;
  blastRadius?: string;
}

export const ApprovalRequiredModal: React.FC<ApprovalRequiredModalProps> = ({
  isOpen,
  onApprove,
  onReject,
  agentName = 'Remediation Agent',
  requestedAction = 'Rollback Production Deployment',
  reason = 'Current deployment causing 32% HTTP 5xx errors across checkout ingress.',
  sop,
  blastRadius = 'Production Kubernetes Cluster (checkout-frontend service)'
}) => {
  const [activeTab, setActiveTab] = useState<'decision' | 'sop' | 'evidence'>('decision');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onReject();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onReject]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Human Approval Required"
    >
      <div className="bg-[#171324] border-2 border-rose-500/50 rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
        {/* Banner */}
        <div className="bg-gradient-to-r from-rose-900/60 via-amber-900/40 to-black p-4 sm:p-5 border-b border-rose-500/30 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/40">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-semibold tracking-wide text-white uppercase">
                  Human Approval Required
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white uppercase tracking-wider">
                  HIGH RISK
                </span>
              </div>
              <p className="text-xs text-rose-200/80 mt-0.5">
                Healix Policy Agent paused execution pending operator authorization
              </p>
            </div>
          </div>
        </div>

        {/* View Switcher Tabs */}
        <div className="flex border-b border-white/10 bg-black/40 px-4 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('decision')}
            className={`py-2.5 px-3 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'decision'
                ? 'border-rose-400 text-rose-300'
                : 'border-transparent text-zinc-400 hover:text-white'
            }`}
          >
            Approval Decision
          </button>
          <button
            onClick={() => setActiveTab('sop')}
            className={`py-2.5 px-3 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'sop'
                ? 'border-rose-400 text-rose-300'
                : 'border-transparent text-zinc-400 hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            View SOP Details
          </button>
          <button
            onClick={() => setActiveTab('evidence')}
            className={`py-2.5 px-3 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'evidence'
                ? 'border-rose-400 text-rose-300'
                : 'border-transparent text-zinc-400 hover:text-white'
            }`}
          >
            <FileSearch className="w-3.5 h-3.5" />
            View Evidence
          </button>
        </div>

        {/* Body Content */}
        <div className="p-5 space-y-4 max-h-[60vh] overflow-y-auto text-xs">
          {activeTab === 'decision' && (
            <>
              {/* Agent & Requested Action Grid */}
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-black/40 border border-white/10">
                <div>
                  <div className="text-[10px] uppercase font-bold text-zinc-400 mb-0.5">Requesting Agent</div>
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-400" />
                    {agentName}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase font-bold text-zinc-400 mb-0.5">Procedure Classification</div>
                  <div className="font-bold text-rose-400 flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" />
                    Tier-1 High Risk Execution
                  </div>
                </div>
              </div>

              {/* Requested Action */}
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-[10px] uppercase font-bold text-zinc-400 mb-1">Requested Action</div>
                <div className="text-sm font-semibold text-white mb-2">{requestedAction}</div>
                <div className="text-zinc-300 leading-relaxed bg-black/30 p-2.5 rounded-lg border border-white/5">
                  <strong className="text-rose-300 block mb-1 text-[11px]">Reason for Execution:</strong>
                  {reason}
                </div>
              </div>

              {/* Blast Radius & Target */}
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200">
                <div className="flex items-center gap-2 font-bold mb-1">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Blast Radius & Target Environment</span>
                </div>
                <p className="text-[11px] text-amber-200/90 leading-relaxed">
                  {blastRadius}. Rollback will shift 100% of ingress network traffic from canary release back to stable deployment.
                </p>
              </div>
            </>
          )}

          {activeTab === 'sop' && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-black/40 border border-white/10 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-bold text-white">{sop?.name || 'Production Deployment Rollback'}</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-sky-500/20 text-sky-300 font-bold">
                    {sop?.version || 'v3.1'}
                  </span>
                </div>
                <p className="text-zinc-300 leading-relaxed">
                  {sop?.description || 'Drains canary traffic, isolates crash-looping front-end pods, and shifts Istio virtual service routing weights to previous stable replica.'}
                </p>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-center font-mono">
                  <div className="bg-white/5 p-2 rounded">
                    <div className="text-[11px] text-zinc-400 uppercase">Match Score</div>
                    <div className="text-emerald-400 font-bold">{sop?.matchPercent || 98.2}%</div>
                  </div>
                  <div className="bg-white/5 p-2 rounded">
                    <div className="text-[11px] text-zinc-400 uppercase">Executions</div>
                    <div className="text-white font-bold">{sop?.historicalExecutions || 8}</div>
                  </div>
                  <div className="bg-white/5 p-2 rounded">
                    <div className="text-[11px] text-zinc-400 uppercase">Success Rate</div>
                    <div className="text-emerald-400 font-bold">{sop?.successRatePercent || 100}%</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'evidence' && (
            <div className="space-y-2.5">
              <div className="p-3 rounded-xl bg-black/50 border border-white/10 font-mono text-[11px] text-zinc-300 space-y-1">
                <div className="text-rose-400 font-bold mb-1">TELEMETRY ANOMALY EVIDENCE:</div>
                <div>• Ingress HTTP 5xx spike: 32.4% (Baseline: 0.08%)</div>
                <div>• Pod status: 14 instances in CrashLoopBackOff</div>
                <div>• Uncaught Exception: TypeError: Object(...) is not a function in chunk-vendor.js</div>
                <div>• ArgoCD deployment sync triggered 90s prior to error surge</div>
                <div>• Correlation score: 0.99 with git commit #7a4f91e</div>
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons (Prompt Requirement: Approve / Reject / View SOP / View Evidence) */}
        <div className="p-4 bg-black/40 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('sop')}
              className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 text-xs font-semibold cursor-pointer transition-colors"
            >
              View SOP
            </button>
            <button
              onClick={() => setActiveTab('evidence')}
              className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 text-xs font-semibold cursor-pointer transition-colors"
            >
              View Evidence
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={onReject}
              className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <XCircle className="w-4 h-4 text-rose-400" />
              <span>Reject Execution</span>
            </button>
            <button
              onClick={onApprove}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <UserCheck className="w-4 h-4" />
              <span>Authorize & Resume</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
