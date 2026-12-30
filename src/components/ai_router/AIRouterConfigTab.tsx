import React, { useEffect, useState } from 'react';
import { 
  Settings, 
  Sliders, 
  ShieldCheck, 
  Save, 
  RotateCcw, 
  Plus, 
  Trash2, 
  Bot, 
  Cpu, 
  Zap, 
  DollarSign, 
  Layers,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import {
  DEFAULT_ROUTER_CONFIG,
  DEFAULT_SERVICE_POLICIES,
  loadAIRouterState,
  saveAIRouterStateToDb,
  subscribeAIRouterState,
} from '../../lib/slmRouterData';
import { auth } from '../../lib/firebase';
import { ModelRouterAdminConfig, ServiceCriticalityPolicy, ServiceCriticality, SLMModelName, LLMModelName } from '../../types';

interface AIRouterConfigTabProps {
  tenantId?: string;
}

export const AIRouterConfigTab: React.FC<AIRouterConfigTabProps> = ({
  tenantId = 'tenant-global-fintech',
}) => {
  const [config, setConfig] = useState<ModelRouterAdminConfig>(() => loadAIRouterState(tenantId).config);
  const [policies, setPolicies] = useState<ServiceCriticalityPolicy[]>(
    () => loadAIRouterState(tenantId).servicePolicies
  );
  const [saveToast, setSaveToast] = useState(false);

  useEffect(() => {
    const initial = loadAIRouterState(tenantId);
    setConfig(initial.config);
    setPolicies(initial.servicePolicies);
    if (!auth.currentUser) return;
    return subscribeAIRouterState(tenantId, (state) => {
      setConfig(state.config);
      setPolicies(state.servicePolicies);
    });
  }, [tenantId]);

  const handleSave = async () => {
    await saveAIRouterStateToDb(tenantId, { config, servicePolicies: policies });
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 2500);
  };

  const handleReset = async () => {
    setConfig(DEFAULT_ROUTER_CONFIG);
    setPolicies(DEFAULT_SERVICE_POLICIES);
    await saveAIRouterStateToDb(tenantId, {
      config: DEFAULT_ROUTER_CONFIG,
      servicePolicies: DEFAULT_SERVICE_POLICIES,
    });
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 2500);
  };

  const updatePolicy = (id: string, updates: Partial<ServiceCriticalityPolicy>) => {
    setPolicies(prev => prev.map(p => p.id === id ? { ...p, ...updates } : p));
  };

  return (
    <div className="space-y-6">
      {/* Header with Save/Reset */}
      <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Settings className="w-4 h-4" />
            </span>
            <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
              Governance & Policies
            </span>
          </div>
          <h2 className="text-lg font-bold text-white mt-1">
            AI Model Router & Service Criticality Configuration
          </h2>
          <p className="text-xs text-zinc-400 max-w-2xl mt-0.5">
            Configure system-wide routing thresholds, cost optimization strategies, and per-service auto-healing criticality policies.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleReset}
            className="px-3.5 py-2 bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-300 text-xs font-medium rounded-lg border border-white/[0.12] transition-colors flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-lg shadow-emerald-950"
          >
            <Save className="w-3.5 h-3.5" /> Save Configuration
          </button>
        </div>
      </div>

      {saveToast && (
        <div className="bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 text-xs px-4 py-2.5 rounded-lg flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>Routing configuration & service policies persisted successfully.</span>
        </div>
      )}

      {/* Global Routing Thresholds */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Core Escalation & Confidence Thresholds */}
        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-white pb-2 border-b border-white/[0.08] flex items-center gap-2">
            <Sliders className="w-4 h-4 text-emerald-400" />
            Global Routing & Escalation Thresholds
          </h3>

          <div className="space-y-4 text-xs">
            <div>
              <div className="flex justify-between text-zinc-300 font-medium mb-1">
                <span>SLM Confidence Threshold:</span>
                <span className="text-emerald-400 font-mono font-bold">{config.slmConfidenceThreshold}%</span>
              </div>
              <input 
                type="range"
                min={60}
                max={95}
                value={config.slmConfidenceThreshold}
                onChange={(e) => setConfig({ ...config, slmConfidenceThreshold: Number(e.target.value) })}
                className="w-full accent-emerald-500"
              />
              <p className="text-[11px] text-zinc-500 mt-1">
                If SLM confidence falls below this value, the request is automatically escalated to a flagship LLM.
              </p>
            </div>

            <div>
              <div className="flex justify-between text-zinc-300 font-medium mb-1">
                <span>Critical Incident Confidence Threshold:</span>
                <span className="text-emerald-400 font-mono font-bold">{config.criticalIncidentThreshold}%</span>
              </div>
              <input 
                type="range"
                min={75}
                max={99}
                value={config.criticalIncidentThreshold}
                onChange={(e) => setConfig({ ...config, criticalIncidentThreshold: Number(e.target.value) })}
                className="w-full accent-emerald-500"
              />
              <p className="text-[11px] text-zinc-500 mt-1">
                Minimum confidence required to suggest an autonomous playbook for critical or disaster severity.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div>
                <label className="text-zinc-400 font-medium block mb-1">Max SLM Latency Budget</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    value={config.maxSlmProcessingTimeSec}
                    onChange={(e) => setConfig({ ...config, maxSlmProcessingTimeSec: Number(e.target.value) })}
                    className="w-full bg-[#0D0E14] border border-white/[0.12] rounded-lg p-2 text-white font-mono text-xs focus:outline-none focus:border-emerald-500"
                  />
                  <span className="text-zinc-500 text-xs">sec</span>
                </div>
              </div>

              <div>
                <label className="text-zinc-400 font-medium block mb-1">Context Token Limit</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    value={config.maxContextSizeTokens}
                    onChange={(e) => setConfig({ ...config, maxContextSizeTokens: Number(e.target.value) })}
                    className="w-full bg-[#0D0E14] border border-white/[0.12] rounded-lg p-2 text-white font-mono text-xs focus:outline-none focus:border-emerald-500"
                  />
                  <span className="text-zinc-500 text-xs">tokens</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Safety & Cost Optimization Mode */}
        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-white pb-2 border-b border-white/[0.08] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Safety & Cost Optimization Modes
          </h3>

          <div className="space-y-3.5 text-xs">
            <div>
              <label className="text-zinc-400 font-medium block mb-1.5">Routing Optimization Mode</label>
              <div className="grid grid-cols-3 gap-2">
                {(['Balanced', 'Aggressive Cost', 'Quality-First'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setConfig({ ...config, costOptimizationMode: mode })}
                    className={`py-2 px-2.5 rounded-lg border text-center transition-all ${
                      config.costOptimizationMode === mode
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 font-bold'
                        : 'bg-[#0D0E14] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-zinc-500 mt-1.5">
                {config.costOptimizationMode === 'Balanced' && 'Standard trade-off between SLM speed/cost and LLM deep analysis.'}
                {config.costOptimizationMode === 'Aggressive Cost' && 'Maximizes SLM routing to &gt;95%, only escalating in severe catastrophic cases.'}
                {config.costOptimizationMode === 'Quality-First' && 'Routes to LLM for all non-trivial multi-service dependencies.'}
              </p>
            </div>

            <div className="pt-2 border-t border-white/[0.08] space-y-2">
              <label className="flex items-center justify-between p-2.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] cursor-pointer">
                <div>
                  <span className="text-zinc-200 block font-medium">Automatic LLM Escalation</span>
                  <span className="text-[11px] text-zinc-500">Allow router to dynamically escalate to the Flagship Reasoning LLM when SLM confidence drops</span>
                </div>
                <input
                  type="checkbox"
                  checked={config.llmEscalationEnabled}
                  onChange={(e) => setConfig({ ...config, llmEscalationEnabled: e.target.checked })}
                  className="rounded bg-[#0B0D14] border-white/[0.12] text-emerald-500 focus:ring-0 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] cursor-pointer">
                <div>
                  <span className="text-zinc-200 block font-medium">Human Approval for High Risk</span>
                  <span className="text-[11px] text-zinc-500">Require human SRE authorization before executing disruptive runbooks</span>
                </div>
                <input
                  type="checkbox"
                  checked={config.humanApprovalRequiredForHighRisk}
                  onChange={(e) => setConfig({ ...config, humanApprovalRequiredForHighRisk: e.target.checked })}
                  className="rounded bg-[#0B0D14] border-white/[0.12] text-emerald-500 focus:ring-0 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] cursor-pointer">
                <div>
                  <span className="text-zinc-200 block font-medium">Human Approval for Medium Risk</span>
                  <span className="text-[11px] text-zinc-500">Gate pod restarts and cache evictions behind human click</span>
                </div>
                <input
                  type="checkbox"
                  checked={config.humanApprovalRequiredForMediumRisk}
                  onChange={(e) => setConfig({ ...config, humanApprovalRequiredForMediumRisk: e.target.checked })}
                  className="rounded bg-[#0B0D14] border-white/[0.12] text-emerald-500 focus:ring-0 w-4 h-4"
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Service-Specific Criticality Policies */}
      <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-400" />
              Service-Specific Criticality & Model Policies
            </h3>
            <p className="text-xs text-zinc-400">
              Fine-grained routing controls based on service tier (Tier-1 Mission-Critical, Tier-2 Core, Tier-3 NonProd)
            </p>
          </div>
          <span className="text-xs text-zinc-500 font-mono">
            {policies.length} Active Service Policies
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#0D0E14] text-zinc-400 text-[10px] uppercase tracking-wider font-semibold border-b border-white/[0.08]">
              <tr>
                <th className="py-3.5 px-3.5 whitespace-nowrap">Service</th>
                <th className="py-3.5 px-3.5 whitespace-nowrap">Tier</th>
                <th className="py-3.5 px-3.5 whitespace-nowrap">Min Conf.</th>
                <th className="py-3.5 px-3.5 whitespace-nowrap">Approval Gate</th>
                <th className="py-3.5 px-3.5 whitespace-nowrap">Primary SLM</th>
                <th className="py-3.5 px-3.5 whitespace-nowrap">Fallback LLM</th>
                <th className="py-3.5 px-3.5 whitespace-nowrap">Owner</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] bg-[#07080D]">
              {policies.map((p) => {
                const shortTier =
                  p.criticality === 'Tier-1 Mission-Critical'
                    ? 'Tier-1 Critical'
                    : p.criticality === 'Tier-2 Business-Core'
                    ? 'Tier-2 Core'
                    : 'Tier-3 NonProd';
                const tierColor =
                  p.criticality === 'Tier-1 Mission-Critical'
                    ? 'text-rose-300'
                    : p.criticality === 'Tier-2 Business-Core'
                    ? 'text-blue-300'
                    : 'text-zinc-400';
                const tierDot =
                  p.criticality === 'Tier-1 Mission-Critical'
                    ? 'bg-rose-400'
                    : p.criticality === 'Tier-2 Business-Core'
                    ? 'bg-blue-400'
                    : 'bg-zinc-500';

                return (
                  <tr key={p.id} className="hover:bg-white/[0.03] transition-colors">
                    <td className="py-3.5 px-3.5 font-semibold text-white font-mono whitespace-nowrap">
                      {p.serviceName}
                    </td>
                    <td className="py-3.5 px-3.5 whitespace-nowrap" title={p.criticality}>
                      <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${tierColor}`}>
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tierDot}`} />
                        {shortTier}
                      </span>
                    </td>
                    <td className="py-3.5 px-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={50}
                          max={99}
                          value={p.minConfidenceForSLMAutoHeal}
                          onChange={(e) => updatePolicy(p.id, { minConfidenceForSLMAutoHeal: Number(e.target.value) })}
                          className="w-14 bg-[#0D0E14] border border-white/[0.12] rounded-md px-2 py-1 text-white font-mono tabular-nums text-xs focus:outline-none focus:border-emerald-500"
                        />
                        <span className="text-zinc-500 font-mono">%</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-3.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => updatePolicy(p.id, { requireApprovalForAnyAction: !p.requireApprovalForAnyAction })}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          p.requireApprovalForAnyAction
                            ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25'
                            : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'
                        }`}
                      >
                        {p.requireApprovalForAnyAction ? 'Approval Req.' : 'Autonomous'}
                      </button>
                    </td>
                    <td className="py-3.5 px-3.5 text-zinc-300 font-mono text-[11px] whitespace-nowrap">
                      {p.preferredSLM}
                    </td>
                    <td className="py-3.5 px-3.5 text-sky-300 font-mono text-[11px] whitespace-nowrap">
                      {p.fallbackLLM}
                    </td>
                    <td className="py-3.5 px-3.5 text-zinc-400 text-xs max-w-[140px] truncate" title={p.teamOwner}>
                      {p.teamOwner}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
