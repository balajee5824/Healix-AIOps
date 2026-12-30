import React, { useEffect, useState } from 'react';
import { 
  Bot, 
  Cpu, 
  Zap, 
  TrendingDown, 
  ArrowUpRight, 
  Layers, 
  CheckCircle2, 
  AlertTriangle, 
  ShieldCheck, 
  Clock, 
  DollarSign, 
  Filter, 
  Activity,
  ArrowRight
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  Tooltip, 
  CartesianGrid 
} from 'recharts';
import { 
  RECENT_ROUTING_DECISIONS, 
  evaluateModelRoute,
  loadAIRouterState,
  subscribeAIRouterState,
  PersistedAIRouterState,
} from '../../lib/slmRouterData';
import { auth } from '../../lib/firebase';
import { ModelRoutingDecision } from '../../types';

interface AIOverviewTabProps {
  tenantId?: string;
  onSelectTab: (tabId: string) => void;
  onSelectIncident: (incidentId: string) => void;
}

export const AIOverviewTab: React.FC<AIOverviewTabProps> = ({
  tenantId = 'tenant-global-fintech',
  onSelectTab,
  onSelectIncident
}) => {
  const [routerState, setRouterState] = useState<PersistedAIRouterState>(() => loadAIRouterState(tenantId));
  const [filterTier, setFilterTier] = useState<'all' | 'SLM' | 'LLM' | 'escalated'>('all');
  const [quickPrompt, setQuickPrompt] = useState('Checkout database connection timeout spike');
  const [quickDecision, setQuickDecision] = useState<ModelRoutingDecision | null>(null);

  useEffect(() => {
    setRouterState(loadAIRouterState(tenantId));
    if (!auth.currentUser) return;
    return subscribeAIRouterState(tenantId, setRouterState);
  }, [tenantId]);

  const filteredDecisions = RECENT_ROUTING_DECISIONS.filter(d => {
    if (filterTier === 'all') return true;
    if (filterTier === 'SLM') return d.modelTier === 'SLM' && !d.isEscalated;
    if (filterTier === 'LLM') return d.modelTier === 'LLM' && !d.isEscalated;
    if (filterTier === 'escalated') return d.isEscalated;
    return true;
  });

  const handleQuickTest = () => {
    const res = evaluateModelRoute(
      {
        taskDescription: quickPrompt,
        serviceName: 'checkout-service',
        complexity: 'medium_diagnostic',
        severity: 'critical',
        rawEventCount: 48200,
        requiresMultiStepReasoning: false,
        isSensitiveData: false,
        latencyConstraintMs: 250,
        historicalAccuracyPercent: 96
      },
      routerState.config,
      routerState.servicePolicies
    );
    setQuickDecision(res);
  };

  return (
    <div className="space-y-6">
      {/* Executive KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-4.5 relative overflow-hidden group hover:border-emerald-500/40 transition-all">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">SLM Routing Ratio</span>
            <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Zap className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl lg:text-3xl font-bold text-white tracking-tight">88.0%</span>
            <span className="text-xs font-semibold text-emerald-400 flex items-center">
              <ArrowUpRight className="w-3.5 h-3.5" /> 1.30M / 1.48M
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-2">
            High-volume alerts handled by lightweight SLMs before reaching LLMs
          </p>
          <div className="w-full bg-[#0B0D14] h-1.5 rounded-full mt-3 overflow-hidden">
            <div className="bg-gradient-to-r from-emerald-500 to-teal-400 h-full rounded-full" style={{ width: '88%' }} />
          </div>
        </div>

        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-4.5 relative overflow-hidden group hover:border-blue-500/40 transition-all">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Cost Reduction</span>
            <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl lg:text-3xl font-bold text-white tracking-tight">75.0%</span>
            <span className="text-xs font-semibold text-blue-400 flex items-center">
              -$9,300/mo saved
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-2">
            $3.1K actual spend vs $12.4K unrouted LLM baseline projection
          </p>
          <div className="w-full bg-[#0B0D14] h-1.5 rounded-full mt-3 overflow-hidden">
            <div className="bg-gradient-to-r from-blue-500 to-cyan-400 h-full rounded-full" style={{ width: '75%' }} />
          </div>
        </div>

        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-4.5 relative overflow-hidden group hover:border-sky-500/40 transition-all">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Average Latency</span>
            <span className="p-1.5 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl lg:text-3xl font-bold text-white tracking-tight">182 ms</span>
            <span className="text-xs font-semibold text-sky-400 flex items-center">
              -87% vs LLM
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-2">
            SLM response at 165ms vs 1,420ms for complex reasoning models
          </p>
          <div className="w-full bg-[#0B0D14] h-1.5 rounded-full mt-3 overflow-hidden">
            <div className="bg-gradient-to-r from-sky-500 to-blue-400 h-full rounded-full" style={{ width: '87%' }} />
          </div>
        </div>

        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-4.5 relative overflow-hidden group hover:border-amber-500/40 transition-all">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Auto-Escalation Rate</span>
            <span className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl lg:text-3xl font-bold text-white tracking-tight">2.8%</span>
            <span className="text-xs font-semibold text-amber-400">
              41.5K escalations
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-2">
            Low confidence (&lt;80%) or multi-step logic automatically escalates
          </p>
          <div className="w-full bg-[#0B0D14] h-1.5 rounded-full mt-3 overflow-hidden">
            <div className="bg-gradient-to-r from-amber-500 to-rose-400 h-full rounded-full" style={{ width: '12%' }} />
          </div>
        </div>
      </div>

      {/* Model Router Topology Banner */}
      <div className="bg-gradient-to-r from-zinc-900 via-zinc-900 to-zinc-950 border border-white/[0.08] rounded-xl p-5 relative overflow-hidden">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                Intelligent Model Router Active
              </span>
              <span className="text-xs text-zinc-400 font-mono">Tiered AI Architecture</span>
            </div>
            <h3 className="text-lg font-semibold text-white mt-1">
              SLM-First Observability & Dynamic Multi-Model Escalation
            </h3>
            <p className="text-xs text-zinc-400 max-w-2xl mt-0.5">
              Small Language Models handle high-frequency telemetry ingestion, alert clustering, and initial diagnosis. Larger reasoning models engage only when confidence drops or blast-radius dictates.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onSelectTab('intelligence')}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-lg shadow-emerald-950/40"
            >
              Live Incident Responder <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onSelectTab('router')}
              className="px-3 py-2 rounded-lg bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-200 text-xs font-medium border border-white/[0.12] transition-colors"
            >
              Test Bench
            </button>
          </div>
        </div>

        {/* Visual Architecture Steps */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-4">
          <div className="bg-[#0D0E14] border border-white/[0.08] rounded-lg p-3 relative">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">1. Ingestion & Compression</span>
              <Layers className="w-3.5 h-3.5 text-cyan-400" />
            </div>
            <div className="text-sm font-semibold text-white">Context Compressor</div>
            <p className="text-xs text-zinc-400 mt-1">
              Filters 480K raw telemetry events down to 4.8K relevant signals (99% reduction).
            </p>
          </div>

          <div className="bg-[#0D0E14] border border-emerald-500/30 rounded-lg p-3 relative">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">2. First Responder</span>
              <Bot className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="text-sm font-semibold text-emerald-300">Fast-Triage SLM (88%)</div>
            <p className="text-xs text-zinc-400 mt-1">
              Healix Fast-Triage SLM classifies symptoms &amp; checks incident memory in &lt;180ms.
            </p>
          </div>

          <div className="bg-[#0D0E14] border border-sky-500/30 rounded-lg p-3 relative">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold text-sky-400 uppercase tracking-wider">3. Escalation Layer</span>
              <Cpu className="w-3.5 h-3.5 text-sky-400" />
            </div>
            <div className="text-sm font-semibold text-sky-300">Flagship Reasoning LLM (12%)</div>
            <p className="text-xs text-zinc-400 mt-1">
              Flagship Reasoning LLM resolves multi-system distributed cascades and root-cause ambiguity.
            </p>
          </div>

          <div className="bg-[#0D0E14] border border-amber-500/30 rounded-lg p-3 relative">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">4. Safe Remediation</span>
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
            </div>
            <div className="text-sm font-semibold text-amber-300">Human Approval & Verification</div>
            <p className="text-xs text-zinc-400 mt-1">
              High-risk actions require dual sign-off with post-action metric restoration checks.
            </p>
          </div>
        </div>
      </div>

      {/* Charts & Interactive Simulator Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Real-time Fleet Requests Volume Chart */}
        <div className="lg:col-span-2 bg-[#07080D] border border-white/[0.08] rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h4 className="text-sm font-semibold text-white">Fleet AI Requests & Routing Split</h4>
              <p className="text-xs text-zinc-400">Hourly throughput distribution between SLM, LLM, and automatic escalations</p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5 text-emerald-400">
                <span className="w-2.5 h-2.5 rounded bg-emerald-500" /> SLM (88%)
              </span>
              <span className="flex items-center gap-1.5 text-sky-400">
                <span className="w-2.5 h-2.5 rounded bg-sky-500" /> LLM (12%)
              </span>
              <span className="flex items-center gap-1.5 text-amber-400">
                <span className="w-2.5 h-2.5 rounded bg-amber-500" /> Escalations (2.8%)
              </span>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={routerState.stats.usageOverTime}>
                <defs>
                  <linearGradient id="slmGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="llmGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="time" stroke="#71717a" fontSize={12} />
                <YAxis stroke="#71717a" fontSize={12} tickFormatter={(v) => `${v / 1000}k`} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#18181b', borderColor: '#3f3f46', borderRadius: 8, fontSize: 12 }}
                  formatter={(value: any) => [`${Number(value).toLocaleString()} requests`, '']}
                />
                <Area type="monotone" dataKey="slmRequests" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#slmGradient)" name="SLM Ingestion" />
                <Area type="monotone" dataKey="llmRequests" stroke="#2563EB" strokeWidth={2} fillOpacity={1} fill="url(#llmGradient)" name="LLM Deep Reasoning" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Quick Route Evaluation Widget */}
        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-semibold text-white">Instant Model Routing Test</h4>
              <span className="text-[11px] px-2 py-0.5 rounded bg-[#0B0D14] text-zinc-300 font-mono">Live Evaluator</span>
            </div>
            <p className="text-xs text-zinc-400 mb-3">
              Type an incident symptom to see how the multi-variable router decides tier and model.
            </p>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-zinc-400 block mb-1">Incident Symptom</label>
                <input 
                  type="text"
                  value={quickPrompt}
                  onChange={(e) => setQuickPrompt(e.target.value)}
                  className="w-full bg-[#0D0E14] border border-white/[0.12] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  placeholder="e.g. Memory leak in auth canary pod"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-[#0D0E14] p-2.5 rounded-lg border border-white/[0.08]">
                  <span className="text-zinc-500 block">Service</span>
                  <span className="text-zinc-200 font-medium">checkout-service (Tier 1)</span>
                </div>
                <div className="bg-[#0D0E14] p-2.5 rounded-lg border border-white/[0.08]">
                  <span className="text-zinc-500 block">Event Stream</span>
                  <span className="text-zinc-200 font-medium">48.2K telemetry points</span>
                </div>
              </div>

              <button
                onClick={handleQuickTest}
                className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 shadow-md shadow-emerald-950"
              >
                <Bot className="w-3.5 h-3.5" /> Evaluate Route
              </button>
            </div>

            {quickDecision && (
              <div className="mt-3 bg-[#0D0E14] border border-emerald-500/30 rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5" /> {quickDecision.modelTier} Selected
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400">
                    {quickDecision.latencyMs}ms • ${quickDecision.estimatedCostUSD}
                  </span>
                </div>
                <div className="text-xs font-medium text-white">{quickDecision.modelSelected}</div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  {quickDecision.routingReason}
                </p>
                <div className="flex items-center justify-between pt-1 border-t border-white/[0.08] text-[11px]">
                  <span className="text-zinc-400">Confidence Score</span>
                  <span className="font-bold text-emerald-400">{quickDecision.confidence}%</span>
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-white/[0.08] mt-3 flex items-center justify-between text-xs text-zinc-500">
            <span>Config: {routerState.config.costOptimizationMode} Optimizer</span>
            <button 
              onClick={() => onSelectTab('config')}
              className="text-emerald-400 hover:underline font-medium"
            >
              Configure Rules →
            </button>
          </div>
        </div>
      </div>

      {/* Live Routing Decision Feed */}
      <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
          <div>
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              Live AI Model Routing Decision Stream
            </h4>
            <p className="text-xs text-zinc-400">
              Real-time audit log of incoming telemetry tasks and automated tier assignment
            </p>
          </div>
          <div className="flex items-center gap-1.5 bg-[#0D0E14] p-1 rounded-lg border border-white/[0.08] text-xs">
            <button
              onClick={() => setFilterTier('all')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                filterTier === 'all' ? 'bg-[#0B0D14] text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              All ({RECENT_ROUTING_DECISIONS.length})
            </button>
            <button
              onClick={() => setFilterTier('SLM')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                filterTier === 'SLM' ? 'bg-emerald-500/20 text-emerald-300' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              SLM Native
            </button>
            <button
              onClick={() => setFilterTier('LLM')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                filterTier === 'LLM' ? 'bg-sky-500/20 text-sky-300' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              LLM Flagship
            </button>
            <button
              onClick={() => setFilterTier('escalated')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                filterTier === 'escalated' ? 'bg-amber-500/20 text-amber-300' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Auto-Escalated
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {filteredDecisions.map((decision) => (
            <div 
              key={decision.id}
              className="bg-[#0D0E14] border border-white/[0.08] hover:border-white/[0.12] rounded-lg p-3.5 transition-all flex flex-col md:flex-row md:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono text-zinc-500">{decision.requestId}</span>
                  <span className="text-xs text-zinc-400 font-medium">• {decision.timestamp}</span>
                  
                  {decision.isEscalated ? (
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> Auto-Escalated to LLM
                    </span>
                  ) : decision.modelTier === 'SLM' ? (
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                      <Zap className="w-3 h-3" /> SLM Handled
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/30 flex items-center gap-1">
                      <Cpu className="w-3 h-3" /> LLM Flagship
                    </span>
                  )}

                  <span className="text-xs px-2 py-0.5 rounded bg-[#07080D] text-zinc-300 border border-white/[0.08]">
                    {decision.service}
                  </span>
                </div>

                <div className="text-sm font-semibold text-white">
                  {decision.incidentTitle}
                </div>
                <p className="text-xs text-zinc-400">
                  <span className="text-zinc-500">Routing Decision: </span>
                  {decision.routingReason}
                </p>
              </div>

              <div className="flex md:flex-col items-center md:items-end justify-between md:justify-center gap-1 pt-2 md:pt-0 border-t md:border-t-0 border-white/[0.08]">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-zinc-300 font-medium">
                    {decision.modelSelected}
                  </span>
                  <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                    {decision.confidence}% Conf
                  </span>
                </div>
                <div className="text-[11px] text-zinc-500 font-mono">
                  {decision.latencyMs} ms • ${decision.estimatedCostUSD.toFixed(4)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
