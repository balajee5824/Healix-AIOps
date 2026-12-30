import React, { useMemo, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Edit3,
  Pause,
  Play,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  Zap,
} from 'lucide-react';
import { AutonomousRemediationAgent, UserRole } from '../../types';

interface CustomAgentsRegistryPanelProps {
  agents: AutonomousRemediationAgent[];
  userRole: UserRole;
  canEdit: boolean;
  canDelete: boolean;
  onOpenDeployWizard: () => void;
  onEditAgent: (agent: AutonomousRemediationAgent) => void;
  onChangeAgentStatus: (
    agent: AutonomousRemediationAgent,
    nextStatus: AutonomousRemediationAgent['status']
  ) => void;
  onSimulateTrigger: (agent: AutonomousRemediationAgent) => void;
  onDeleteAgent: (agent: AutonomousRemediationAgent) => void;
}

export const CustomAgentsRegistryPanel: React.FC<CustomAgentsRegistryPanelProps> = ({
  agents,
  userRole,
  canEdit,
  canDelete,
  onOpenDeployWizard,
  onEditAgent,
  onChangeAgentStatus,
  onSimulateTrigger,
  onDeleteAgent,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'shadow' | 'paused'>('all');

  const filteredAgents = useMemo(() => {
    return agents.filter((agent) => {
      if (statusFilter !== 'all' && agent.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          agent.name.toLowerCase().includes(q) ||
          agent.boundSopTitle.toLowerCase().includes(q) ||
          agent.sopRuleTrigger.clusterScope.toLowerCase().includes(q) ||
          agent.sopRuleTrigger.conditions.some((c) =>
            c.signalName.toLowerCase().includes(q)
          );
        if (!matches) return false;
      }
      return true;
    });
  }, [agents, searchQuery, statusFilter]);

  const activeCount = agents.filter((a) => a.status === 'active').length;
  const shadowCount = agents.filter((a) => a.status === 'shadow').length;
  const totalRulesCount = agents.reduce(
    (sum, a) => sum + a.sopRuleTrigger.conditions.length,
    0
  );

  return (
    <div id="custom-agents-registry" className="space-y-4">
      {/* Header Summary Strip */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#07080D] border border-white/[0.09] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <Bot className="w-4 h-4 text-sky-400" />
            <span>Custom Autonomous Remediation Agents</span>
          </h3>
          <p className="text-xs text-zinc-400 max-w-2xl">
            Deploy specialized agents bound to approved SOPs with multi-condition telemetry triggers, canary caps, and automatic rollback guards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="px-3 py-2 rounded-xl bg-[#0D0E14] border border-white/[0.08] text-xs">
            <span className="text-zinc-400 block">Active / Shadow</span>
            <span className="font-mono font-semibold text-white">
              {activeCount} Active · {shadowCount} Shadow
            </span>
          </div>
          <div className="px-3 py-2 rounded-xl bg-[#0D0E14] border border-white/[0.08] text-xs">
            <span className="text-zinc-400 block">SOP Trigger Rules</span>
            <span className="font-mono font-semibold text-sky-300">
              {totalRulesCount} Armed
            </span>
          </div>
          <button
            type="button"
            id="registry-deploy-agent-btn"
            onClick={onOpenDeployWizard}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-white hover:bg-zinc-200 text-black inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Deploy Custom Agent</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="p-3.5 rounded-xl bg-[#07080D] border border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search agent name, bound SOP, cluster, or signal..."
              className="w-full bg-[#0D0E14] border border-white/[0.1] rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0D0E14] border border-white/[0.08]">
            {(['all', 'active', 'shadow', 'paused'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                  statusFilter === status
                    ? 'bg-white text-black'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <span className="text-xs text-zinc-400">
          Showing <strong className="text-white">{filteredAgents.length}</strong> of {agents.length} agents
        </span>
      </div>

      {/* Agents Grid */}
      {filteredAgents.length === 0 ? (
        <div className="p-10 rounded-2xl bg-[#07080D] border border-white/[0.08] text-center space-y-3">
          <Bot className="w-7 h-7 text-zinc-500 mx-auto" />
          <h4 className="text-sm font-semibold text-white">No matching autonomous agents</h4>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            Deploy a new custom remediation agent or adjust your search and status filters.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredAgents.map((agent) => {
            const isActive = agent.status === 'active';
            const isShadow = agent.status === 'shadow';

            return (
              <div
                key={agent.id}
                id={`custom-agent-card-${agent.id}`}
                className="rounded-2xl bg-[#07080D] border border-white/[0.1] hover:border-sky-500/40 transition-colors p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  {/* Top Metadata Line (clean unboxed metadata + state) */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs text-zinc-400">
                        <span
                          className={`font-medium ${
                            isActive
                              ? 'text-emerald-400'
                              : isShadow
                              ? 'text-sky-300'
                              : 'text-zinc-400'
                          }`}
                        >
                          {isActive ? 'Active Autonomous' : isShadow ? 'Shadow Dry-Run' : 'Paused'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{agent.cloudPlatform}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            agent.riskLevel === 'high'
                              ? 'text-rose-300'
                              : agent.riskLevel === 'medium'
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                          }
                        >
                          {agent.riskLevel} risk
                        </span>
                      </div>
                      <h4 className="text-base font-semibold text-white truncate">
                        {agent.name}
                      </h4>
                    </div>

                    <div className="text-right shrink-0 text-xs font-mono">
                      <div className="text-white font-semibold">
                        {agent.successfulHealCount}/{agent.triggersMatchedCount}
                      </div>
                      <div className="text-[11px] text-zinc-500">healed / matched</div>
                    </div>
                  </div>

                  <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">
                    {agent.description}
                  </p>

                  {/* Bound SOP & Scope */}
                  <div className="p-3 rounded-xl bg-[#0B0D14] border border-white/[0.07] space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-400">Bound SOP</span>
                      <span className="font-medium text-sky-300 truncate">
                        {agent.boundSopTitle} ({agent.boundSopId})
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-400">Target Scope</span>
                      <span className="font-mono text-[11px] text-zinc-200 truncate">
                        {agent.sopRuleTrigger.clusterScope}
                      </span>
                    </div>
                  </div>

                  {/* Configured SOP Rule Trigger Conditions */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-300 flex items-center gap-1.5">
                        <Sliders className="w-3.5 h-3.5 text-amber-400" />
                        <span>
                          SOP Rule Triggers ({agent.sopRuleTrigger.matchLogic} ·{' '}
                          {agent.sopRuleTrigger.cooldownMinutes}m cooldown)
                        </span>
                      </span>
                      <span className="text-[11px] font-mono text-zinc-400">
                        {agent.sopRuleTrigger.severityFilter.join(', ')}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {agent.sopRuleTrigger.conditions.map((cond) => (
                        <div
                          key={cond.id}
                          className="px-3 py-2 rounded-lg bg-[#05060A] border border-white/[0.06] flex items-center justify-between gap-2 text-[11px] font-mono"
                        >
                          <span className="text-zinc-300 truncate">
                            <span className="text-sky-300">{cond.metricSource}</span> ·{' '}
                            {cond.signalName}
                          </span>
                          <span className="text-amber-300 shrink-0">
                            {cond.operator} {cond.threshold} ({cond.evaluationWindow})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Guardrail Summary Line */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400">
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Canary cap {agent.guardrails.maxCanaryPercent}%
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {agent.guardrails.autoRollbackOnRegression
                        ? 'Auto-rollback armed'
                        : 'Manual rollback'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{agent.guardrails.modelTierPreference.replace('_', ' ')}</span>
                    {agent.guardrails.notifyChannels.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Notify: {agent.guardrails.notifyChannels.join(', ')}</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Action Footer */}
                <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeAgentStatus(
                              agent,
                              agent.status === 'paused' ? 'active' : 'paused'
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          {agent.status === 'paused' ? (
                            <>
                              <Play className="w-3 h-3 text-emerald-400" />
                              <span>Resume</span>
                            </>
                          ) : (
                            <>
                              <Pause className="w-3 h-3 text-amber-400" />
                              <span>Pause</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => onEditAgent(agent)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3 text-sky-400" />
                          <span>Edit Rules</span>
                        </button>
                      </>
                    )}

                    {canDelete && (
                      <button
                        type="button"
                        aria-label={`Delete agent ${agent.name}`}
                        onClick={() => onDeleteAgent(agent)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    id={`btn-simulate-agent-${agent.id}`}
                    onClick={() => onSimulateTrigger(agent)}
                    disabled={!canEdit && userRole !== 'approver'}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      canEdit
                        ? 'bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200'
                        : 'bg-[#0B0D14] border border-white/[0.08] text-zinc-500 cursor-not-allowed'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-300" />
                    <span>Simulate Rule Trigger</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
