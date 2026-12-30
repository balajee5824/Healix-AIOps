import React, { useEffect } from 'react';
import { X, Wrench, CheckCircle2, AlertTriangle, Terminal, ArrowRight } from 'lucide-react';
import { ToolCallData } from '../../types/agentSimulation';

interface AgentToolDetailsModalProps {
  toolCall: ToolCallData | null;
  onClose: () => void;
}

export const AgentToolDetailsModal: React.FC<AgentToolDetailsModalProps> = ({
  toolCall,
  onClose
}) => {
  useEffect(() => {
    if (!toolCall) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toolCall, onClose]);

  if (!toolCall) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={`Tool call details: ${toolCall.toolName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#151221] border border-white/20 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between bg-black/30">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/40">
              <Terminal className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white font-mono">
                  {toolCall.toolName}
                </h3>
                <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border ${
                  toolCall.status === 'success'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : toolCall.status === 'degraded'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                }`}>
                  {toolCall.status}
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Invoked by <strong className="text-zinc-200">{toolCall.agentRole} agent</strong> against <span className="text-cyan-300 font-mono">{toolCall.target}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close tool call details"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto text-xs">
          {/* Diagnostic Metrics Evaluation */}
          {(toolCall.threshold || toolCall.actual || toolCall.expected) && (
            <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-black/40 border border-white/10">
              <div>
                <div className="text-[10px] uppercase font-bold text-zinc-400 mb-1">Threshold</div>
                <div className="font-mono text-zinc-200">{toolCall.threshold || 'N/A'}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-zinc-400 mb-1">Actual Observed</div>
                <div className="font-mono text-amber-300 font-bold">{toolCall.actual || 'N/A'}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-zinc-400 mb-1">Expected State</div>
                <div className="font-mono text-emerald-300 font-bold">{toolCall.expected || 'N/A'}</div>
              </div>
            </div>
          )}

          {toolCall.conclusion && (
            <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-200">
              <strong className="text-white block mb-0.5 uppercase tracking-wide text-[10px]">Agent Conclusion:</strong>
              {toolCall.conclusion}
            </div>
          )}

          {/* Input Payload */}
          <div>
            <div className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1.5">
              Tool Input Arguments
            </div>
            <pre className="p-3 rounded-xl bg-black/60 border border-white/10 font-mono text-[11px] text-zinc-300 overflow-x-auto">
              {JSON.stringify(toolCall.input, null, 2)}
            </pre>
          </div>

          {/* Output Payload */}
          <div>
            <div className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1.5">
              Tool Execution Result Output
            </div>
            <pre className="p-3 rounded-xl bg-black/60 border border-white/10 font-mono text-[11px] text-emerald-300 overflow-x-auto">
              {JSON.stringify(toolCall.output, null, 2)}
            </pre>
          </div>

          <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-2 border-t border-white/10">
            <span>Execution Duration: {toolCall.durationMs}ms</span>
            <span>Security Policy: Enforced with read/query permissions</span>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-white/10 bg-black/20 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs cursor-pointer transition-colors"
          >
            Close Inspector
          </button>
        </div>
      </div>
    </div>
  );
};
