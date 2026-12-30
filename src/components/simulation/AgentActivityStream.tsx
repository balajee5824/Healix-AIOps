import React, { useState } from 'react';
import { 
  Terminal, 
  Search, 
  Wrench, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  Eye, 
  FileText, 
  Sparkles,
  Layers,
  ChevronDown,
  ChevronUp,
  Cpu,
  ArrowUpRight
} from 'lucide-react';
import { AgentStepEvent, AgentRole, ToolCallData } from '../../types/agentSimulation';

interface AgentActivityStreamProps {
  events: AgentStepEvent[];
  onInspectToolCall?: (toolCall: ToolCallData) => void;
  activeRole?: AgentRole;
  isStreaming?: boolean;
}

export const AgentActivityStream: React.FC<AgentActivityStreamProps> = ({
  events,
  onInspectToolCall,
  activeRole,
  isStreaming
}) => {
  const [filter, setFilter] = useState<'all' | 'reasoning' | 'tools' | 'skills'>('all');
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);

  const filteredEvents = events.filter((ev) => {
    if (filter === 'all') return true;
    if (filter === 'reasoning') return ev.observation || ev.decision || ev.result;
    if (filter === 'tools') return !!ev.toolCall;
    if (filter === 'skills') return !!ev.skillExecution;
    return true;
  });

  const getRoleBadge = (role: AgentRole) => {
    switch (role) {
      case 'detection':
        return { label: 'Detection Agent', color: 'bg-rose-500/20 text-rose-300 border-rose-500/30' };
      case 'investigation':
        return { label: 'Investigation Agent', color: 'bg-blue-500/20 text-blue-300 border-blue-500/30' };
      case 'correlation':
        return { label: 'Correlation Agent', color: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' };
      case 'root_cause':
        return { label: 'Root Cause Agent', color: 'bg-amber-500/20 text-amber-300 border-amber-500/30' };
      case 'sop':
        return { label: 'SOP Agent', color: 'bg-blue-500/20 text-blue-300 border-blue-500/30' };
      case 'policy':
        return { label: 'Policy Agent', color: 'bg-sky-500/20 text-sky-300 border-sky-500/30' };
      case 'remediation':
        return { label: 'Remediation Agent', color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' };
      case 'verification':
        return { label: 'Verification Agent', color: 'bg-teal-500/20 text-teal-300 border-teal-500/30' };
      case 'learning':
        return { label: 'Learning Agent', color: 'bg-amber-500/20 text-amber-300 border-amber-500/30' };
      default:
        return { label: 'Agent', color: 'bg-zinc-700 text-zinc-300 border-zinc-600' };
    }
  };

  return (
    <div id="agent-activity-stream" className="w-full bg-[#120F1E]/90 border border-white/10 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col h-full">
      {/* Header with Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3 mb-3">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-sky-400" />
          <h4 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-zinc-200">
            Live Agent Execution Stream
          </h4>
          {isStreaming && (
            <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-400 border border-blue-500/40">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
              STREAMING
            </span>
          )}
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1 bg-black/40 p-1 rounded-lg border border-white/5 text-[11px]">
          <button
            onClick={() => setFilter('all')}
            className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
              filter === 'all' ? 'bg-white/15 text-white font-bold' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            All Events ({events.length})
          </button>
          <button
            onClick={() => setFilter('reasoning')}
            className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
              filter === 'reasoning' ? 'bg-white/15 text-white font-bold' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Reasoning Summaries
          </button>
          <button
            onClick={() => setFilter('tools')}
            className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
              filter === 'tools' ? 'bg-white/15 text-white font-bold' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Tool Calls
          </button>
          <button
            onClick={() => setFilter('skills')}
            className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
              filter === 'skills' ? 'bg-white/15 text-white font-bold' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Skills
          </button>
        </div>
      </div>

      {/* Stream List */}
      <div className="flex-1 overflow-y-auto space-y-3 pr-1 max-h-[520px]">
        {filteredEvents.length === 0 ? (
          <div className="p-8 text-center text-zinc-500 text-xs">
            Simulation initialized. Waiting for incoming telemetry events...
          </div>
        ) : (
          filteredEvents.map((ev, index) => {
            const badge = getRoleBadge(ev.agentRole);
            const isExpanded = expandedEventId === ev.id;
            const isLatest = index === filteredEvents.length - 1;

            return (
              <div
                key={`${ev.id}-${index}`}
                id={`event-row-${ev.id}-${index}`}
                className={`p-3.5 rounded-xl border transition-all ${
                  isLatest
                    ? 'bg-gradient-to-r from-blue-950/40 to-sky-950/30 border-blue-500/40'
                    : 'bg-white/5 border-white/5 hover:border-white/15'
                }`}
              >
                {/* Event Top Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-zinc-400 font-semibold flex items-center gap-1">
                      <Clock className="w-3 h-3 text-zinc-500" />
                      {ev.displayTime}
                    </span>
                    <span className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-md border font-bold ${badge.color}`}>
                      {badge.label}
                    </span>
                    {ev.skillExecution && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                        <Wrench className="w-3 h-3 text-emerald-400" />
                        Skill #{ev.skillExecution.skillNumber}
                      </span>
                    )}
                    {ev.toolCall && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                        TOOL: {ev.toolCall.toolName}
                      </span>
                    )}
                  </div>

                  <button
                    onClick={() => setExpandedEventId(isExpanded ? null : ev.id)}
                    className="text-[11px] text-zinc-400 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <span>{isExpanded ? 'Collapse' : 'Inspect'}</span>
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* Event Title & Summary */}
                <h5 className="text-xs font-bold text-white mb-1">
                  {ev.title}
                </h5>
                <p className="text-xs text-zinc-300 mb-2 leading-relaxed">
                  {ev.summary}
                </p>

                {/* Safe Operational Reasoning Summary Box (Prompt Mandate) */}
                {(ev.observation || ev.evidence || ev.decision || ev.action || ev.result) && (
                  <div className="bg-black/40 border border-white/5 rounded-lg p-2.5 space-y-1 text-[11px] font-sans">
                    {ev.observation && (
                      <div className="flex items-start gap-1.5">
                        <span className="font-bold text-sky-400 shrink-0 uppercase tracking-wide text-[10px]">Observation:</span>
                        <span className="text-zinc-200">{ev.observation}</span>
                      </div>
                    )}
                    {ev.evidence && (
                      <div className="flex items-start gap-1.5">
                        <span className="font-bold text-amber-400 shrink-0 uppercase tracking-wide text-[10px]">Evidence:</span>
                        <span className="text-zinc-300">{ev.evidence}</span>
                      </div>
                    )}
                    {ev.decision && (
                      <div className="flex items-start gap-1.5">
                        <span className="font-bold text-blue-400 shrink-0 uppercase tracking-wide text-[10px]">Decision:</span>
                        <span className="text-zinc-200">{ev.decision}</span>
                      </div>
                    )}
                    {ev.action && (
                      <div className="flex items-start gap-1.5">
                        <span className="font-bold text-emerald-400 shrink-0 uppercase tracking-wide text-[10px]">Action:</span>
                        <span className="text-zinc-200">{ev.action}</span>
                      </div>
                    )}
                    {ev.result && (
                      <div className="flex items-start gap-1.5">
                        <span className="font-bold text-cyan-400 shrink-0 uppercase tracking-wide text-[10px]">Result:</span>
                        <span className="text-zinc-200">{ev.result}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Visual Tool Call Block (Prompt Requirement: Investigation Agent -> tool -> result) */}
                {ev.toolCall && (
                  <div className="mt-2.5 p-2.5 rounded-lg bg-[#181528] border border-cyan-500/30 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-mono">
                      <span className="text-zinc-400">{ev.agentRole}</span>
                      <span className="text-cyan-400">→</span>
                      <span className="font-bold text-cyan-300">{ev.toolCall.toolName}</span>
                      <span className="text-zinc-400">→</span>
                      <span className="text-zinc-300 font-semibold">{ev.toolCall.target}</span>
                      <span className="text-zinc-400">→</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold ${
                        ev.toolCall.status === 'success' ? 'bg-emerald-500/20 text-emerald-300' :
                        ev.toolCall.status === 'degraded' ? 'bg-amber-500/20 text-amber-300' : 'bg-rose-500/20 text-rose-300'
                      }`}>
                        Result: {ev.toolCall.output?.status || ev.toolCall.status}
                      </span>
                    </div>

                    <button
                      onClick={() => onInspectToolCall?.(ev.toolCall!)}
                      className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <span>Tool Details</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {/* Expanded Deep Log Lines */}
                {isExpanded && ev.logLines && ev.logLines.length > 0 && (
                  <div className="mt-2.5 p-2.5 rounded-lg bg-black/80 font-mono text-[10px] text-zinc-300 border border-white/5 space-y-1">
                    <div className="text-zinc-500 font-bold mb-1">RAW EXECUTION LOGS:</div>
                    {ev.logLines.map((line, lidx) => (
                      <div key={lidx} className="text-emerald-400/90 leading-tight">
                        {line}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
