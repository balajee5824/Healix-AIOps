import React from 'react';
import { 
  Radar, 
  Search, 
  GitMerge, 
  Target, 
  BookOpen, 
  ShieldAlert, 
  Wrench, 
  CheckCircle2, 
  GraduationCap, 
  Check, 
  Loader2, 
  ArrowRight
} from 'lucide-react';
import { AgentRole } from '../../types/agentSimulation';

interface AgentOrchestrationViewProps {
  currentRole: AgentRole;
  completedRoles: AgentRole[];
  onSelectRole?: (role: AgentRole) => void;
  selectedRole?: AgentRole | null;
  agentTimes?: Record<string, number>;
}

interface AgentNodeDef {
  role: AgentRole;
  label: string;
  shortName: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}

const AGENT_NODES: AgentNodeDef[] = [
  { role: 'detection', label: 'Detection Agent', shortName: 'Detection', icon: Radar, description: 'Detects & ingests raw telemetry anomalies' },
  { role: 'investigation', label: 'Investigation Agent', shortName: 'Investigation', icon: Search, description: 'Collects metrics, logs & dependency maps' },
  { role: 'correlation', label: 'Correlation Agent', shortName: 'Correlation', icon: GitMerge, description: 'Clusters multi-layer signals into topology' },
  { role: 'root_cause', label: 'Root Cause Agent', shortName: 'Root Cause', icon: Target, description: 'Evaluates probable causes & confidence' },
  { role: 'sop', label: 'SOP Agent', shortName: 'SOP Matching', icon: BookOpen, description: 'Finds & matches pre-approved operational runbooks' },
  { role: 'policy', label: 'Policy Agent', shortName: 'Policy & Risk', icon: ShieldAlert, description: 'Verifies RBAC, blast radius & approval gates' },
  { role: 'remediation', label: 'Remediation Agent', shortName: 'Remediation', icon: Wrench, description: 'Executes verified Skills against infrastructure' },
  { role: 'verification', label: 'Verification Agent', shortName: 'Verification', icon: CheckCircle2, description: 'Independently confirms telemetry recovery' },
  { role: 'learning', label: 'Learning Agent', shortName: 'Learning', icon: GraduationCap, description: 'Updates knowledge base, SOP stats & audit ledger' }
];

export const AgentOrchestrationView: React.FC<AgentOrchestrationViewProps> = ({
  currentRole,
  completedRoles,
  onSelectRole,
  selectedRole
}) => {
  return (
    <div id="agent-orchestration-pipeline" className="w-full bg-[#120F1D]/90 border border-white/10 rounded-2xl p-4 sm:p-5 shadow-xl backdrop-blur-md overflow-x-auto">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-sky-400" />
          <h4 className="text-xs sm:text-sm font-bold tracking-wide uppercase text-zinc-200">
            Orchestration Flow — 9 Autonomous Agents
          </h4>
        </div>
        <div className="text-[11px] text-zinc-400 font-mono hidden sm:flex items-center gap-2">
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" /> Done</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-400 inline-block" /> Active</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-zinc-600 inline-block" /> Queued</span>
        </div>
      </div>

      {/* Nodes Strip */}
      <div className="flex items-center justify-between min-w-[860px] gap-1.5 py-2">
        {AGENT_NODES.map((node, index) => {
          const isCompleted = completedRoles.includes(node.role);
          const isActive = currentRole === node.role;
          const isSelected = selectedRole === node.role;
          const Icon = node.icon;

          let statusClass = 'border-white/10 bg-white/5 text-zinc-400';
          if (isActive) {
            statusClass = 'border-blue-500 bg-gradient-to-b from-blue-500/20 to-sky-600/20 text-white scale-105';
          } else if (isCompleted) {
            statusClass = 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300';
          }

          return (
            <React.Fragment key={node.role}>
              <button
                id={`agent-node-${node.role}`}
                onClick={() => onSelectRole?.(node.role)}
                className={`flex-1 relative flex flex-col items-center text-center p-2.5 rounded-xl border transition-all cursor-pointer ${statusClass} ${
                  isSelected ? 'ring-2 ring-sky-400 ring-offset-2 ring-offset-[#120F1D]' : ''
                } hover:border-sky-400/60`}
                title={`${node.label}: ${node.description}`}
              >
                {/* Status Indicator Icon */}
                <div className="relative mb-1.5">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                    isActive ? 'bg-blue-500 text-white' :
                    isCompleted ? 'bg-emerald-500/20 text-emerald-400' : 'bg-white/5 text-zinc-500'
                  }`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  {isCompleted && (
                    <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-black flex items-center justify-center text-[11px] font-semibold shadow">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </div>
                  )}
                  {isActive && (
                    <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-blue-500 text-white flex items-center justify-center text-[11px] shadow animate-spin">
                      <Loader2 className="w-2.5 h-2.5" />
                    </div>
                  )}
                </div>

                {/* Node Label */}
                <span className="text-[11px] font-bold tracking-tight whitespace-nowrap">
                  {node.shortName}
                </span>

                {/* Status Pill */}
                <span className={`mt-1 text-[11px] font-mono uppercase px-1.5 py-0.5 rounded-md ${
                  isActive ? 'bg-blue-500/30 text-blue-200 font-semibold' :
                  isCompleted ? 'bg-emerald-500/20 text-emerald-300' :
                  'bg-[#0B0D14] text-zinc-500'
                }`}>
                  {isActive ? 'ACTIVE' : isCompleted ? 'DONE' : 'QUEUED'}
                </span>
              </button>

              {/* Connecting arrow if not last node */}
              {index < AGENT_NODES.length - 1 && (
                <div className="shrink-0 flex items-center px-0.5 text-zinc-600">
                  <ArrowRight className={`w-3.5 h-3.5 transition-colors ${
                    isCompleted ? 'text-emerald-400/80' : isActive ? 'text-blue-400' : 'text-zinc-700'
                  }`} />
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
