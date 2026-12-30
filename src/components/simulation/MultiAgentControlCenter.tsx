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
  Clock 
} from 'lucide-react';
import { AgentRole } from '../../types/agentSimulation';

interface MultiAgentControlCenterProps {
  currentRole: AgentRole;
  completedRoles: AgentRole[];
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
  onSelectRole?: (role: AgentRole) => void;
  selectedRole?: AgentRole | null;
}

interface AgentCardMeta {
  role: AgentRole;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  responsibility: string;
  currentSubtask: string;
  outputMetric: string;
}

const AGENTS_META: AgentCardMeta[] = [
  {
    role: 'detection',
    title: 'Detection Agent',
    icon: Radar,
    responsibility: 'SLO & Threshold Monitoring',
    currentSubtask: 'Ingesting 148 telemetry signals from Prometheus',
    outputMetric: 'MTTD: 2.1s'
  },
  {
    role: 'investigation',
    title: 'Investigation Agent',
    icon: Search,
    responsibility: 'Deep Telemetry & Logs Inspection',
    currentSubtask: 'Probing container tasks & DB connection pool metrics',
    outputMetric: '3/6 Tasks Degraded'
  },
  {
    role: 'correlation',
    title: 'Correlation Agent',
    icon: GitMerge,
    responsibility: 'Multi-layer Topology Clustering',
    currentSubtask: 'Grouping 148 signals into 12 related events',
    outputMetric: '91.9% Noise Reduction'
  },
  {
    role: 'root_cause',
    title: 'Root Cause Agent',
    icon: Target,
    responsibility: 'Bayesian Probabilistic RCA',
    currentSubtask: 'Ranking candidate causes by anomaly correlation',
    outputMetric: '94% DB Saturation'
  },
  {
    role: 'sop',
    title: 'SOP Agent',
    icon: BookOpen,
    responsibility: 'Runbook Vector Matching',
    currentSubtask: 'Retrieving approved runbooks from registry',
    outputMetric: '96.4% Match (v2.4)'
  },
  {
    role: 'policy',
    title: 'Policy Agent',
    icon: ShieldAlert,
    responsibility: 'RBAC & Blast Radius Guardrails',
    currentSubtask: 'Validating tenant autonomous operations policy',
    outputMetric: 'AUTO-APPROVED'
  },
  {
    role: 'remediation',
    title: 'Remediation Agent',
    icon: Wrench,
    responsibility: 'Operational Skill Runner',
    currentSubtask: 'Scaling ECS desired tasks 3 → 6 & recycling pool',
    outputMetric: '4 Skills Executed'
  },
  {
    role: 'verification',
    title: 'Verification Agent',
    icon: CheckCircle2,
    responsibility: 'Independent Telemetry Assertion',
    currentSubtask: 'Running synthetic checkout probe & alert checks',
    outputMetric: '5/5 Gates Passed'
  },
  {
    role: 'learning',
    title: 'Learning Agent',
    icon: GraduationCap,
    responsibility: 'Knowledge Base & Audit Ledger',
    currentSubtask: 'Logging cryptographic audit proof & updating SOP stats',
    outputMetric: 'Audit #AUD-9912'
  }
];

export const MultiAgentControlCenter: React.FC<MultiAgentControlCenterProps> = ({
  currentRole,
  completedRoles,
  agentTimes,
  onSelectRole,
  selectedRole
}) => {
  return (
    <div id="multi-agent-control-center" className="w-full bg-[#07080D] border border-white/10 rounded-2xl p-4 sm:p-5 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3 mb-4">
        <div>
          <h4 className="text-xs sm:text-sm font-bold text-white tracking-wide uppercase flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-sky-400" />
            Specialized Multi-Agent Control Center
          </h4>
          <p className="text-xs text-zinc-400 mt-0.5">
            Role-specialized autonomous agents collaborating across the remediation lifecycle
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono">
          <span className="text-zinc-400">Total Agent Time: <strong className="text-white">{agentTimes.totalSec}s</strong></span>
          <span className="text-zinc-400">MTTR Avoided: <strong className="text-emerald-400">{agentTimes.mttrAvoidedMin} mins</strong></span>
        </div>
      </div>

      {/* Grid of 9 Agents */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {AGENTS_META.map((meta) => {
          const isCompleted = completedRoles.includes(meta.role);
          const isActive = currentRole === meta.role;
          const isSelected = selectedRole === meta.role;
          const Icon = meta.icon;

          return (
            <div
              key={meta.role}
              id={`agent-card-${meta.role}`}
              onClick={() => onSelectRole?.(meta.role)}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                isActive
                  ? 'bg-blue-950/40 border-blue-500 text-white'
                  : isCompleted
                  ? 'bg-emerald-950/20 border-emerald-500/40 text-zinc-300'
                  : 'bg-white/5 border-white/5 text-zinc-400 opacity-70'
              } ${isSelected ? 'ring-2 ring-sky-400' : ''}`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className={`p-1.5 rounded-lg ${
                    isActive ? 'bg-blue-500 text-white' :
                    isCompleted ? 'bg-emerald-500/20 text-emerald-400' : 'bg-white/10 text-zinc-400'
                  }`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs font-bold text-white">{meta.title}</span>
                </div>

                <span className={`text-[11px] font-mono uppercase px-2 py-0.5 rounded-full font-bold border ${
                  isActive ? 'bg-blue-500/20 text-blue-300 border-blue-500/40' :
                  isCompleted ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' :
                  'bg-[#0B0D14] text-zinc-500 border-white/[0.12]'
                }`}>
                  {isActive ? 'WORKING' : isCompleted ? 'RESOLVED' : 'WAITING'}
                </span>
              </div>

              <div className="text-[11px] text-zinc-400 mb-2 leading-relaxed">
                {meta.responsibility}
              </div>

              <div className="p-2 rounded-lg bg-black/40 border border-white/5 text-[10px] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-500">Subtask:</span>
                  <span className="text-zinc-300 font-mono truncate max-w-[170px]" title={meta.currentSubtask}>
                    {meta.currentSubtask}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-500">Output:</span>
                  <span className="text-emerald-400 font-mono font-bold">
                    {meta.outputMetric}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
