import React, { useEffect, useState } from 'react';
import { 
  Bot, 
  Cpu, 
  Zap, 
  Settings2, 
  ShieldCheck, 
  AlertTriangle, 
  Clock, 
  DollarSign, 
  Activity, 
  Sliders, 
  Play,
  RotateCcw,
  CheckCircle2,
  Info
} from 'lucide-react';
import { 
  loadAIRouterState,
  subscribeAIRouterState,
  evaluateModelRoute 
} from '../../lib/slmRouterData';
import { auth } from '../../lib/firebase';
import { 
  TaskComplexity, 
  IncidentSeverity, 
  ModelRoutingDecision,
  ServiceCriticalityPolicy,
} from '../../types';

interface ModelRouterTestBenchTabProps {
  tenantId?: string;
}

export const ModelRouterTestBenchTab: React.FC<ModelRouterTestBenchTabProps> = ({
  tenantId = 'tenant-global-fintech',
}) => {
  const [taskDescription, setTaskDescription] = useState('Checkout API latency increased by 300% & DB connection starvation');
  const [serviceName, setServiceName] = useState('checkout-service');
  const [complexity, setComplexity] = useState<TaskComplexity>('medium_diagnostic');
  const [severity, setSeverity] = useState<IncidentSeverity>('critical');
  const [rawEventCount, setRawEventCount] = useState<number>(48200);
  const [requiresMultiStep, setRequiresMultiStep] = useState<boolean>(false);
  const [isSensitiveData, setIsSensitiveData] = useState<boolean>(false);
  const [latencyConstraintMs, setLatencyConstraintMs] = useState<number>(250);
  const [historicalAccuracy, setHistoricalAccuracy] = useState<number>(94);
  const [config, setConfig] = useState(() => loadAIRouterState(tenantId).config);
  const [policies, setPolicies] = useState<ServiceCriticalityPolicy[]>(
    () => loadAIRouterState(tenantId).servicePolicies
  );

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

  const [decision, setDecision] = useState<ModelRoutingDecision>(() => 
    evaluateModelRoute(
      {
        taskDescription: 'Checkout API latency increased by 300% & DB connection starvation',
        serviceName: 'checkout-service',
        complexity: 'medium_diagnostic',
        severity: 'critical',
        rawEventCount: 48200,
        requiresMultiStepReasoning: false,
        isSensitiveData: false,
        latencyConstraintMs: 250,
        historicalAccuracyPercent: 94
      },
      config,
      policies
    )
  );

  const handleRunEvaluation = () => {
    const res = evaluateModelRoute(
      {
        taskDescription,
        serviceName,
        complexity,
        severity,
        rawEventCount,
        requiresMultiStepReasoning: requiresMultiStep,
        isSensitiveData,
        latencyConstraintMs,
        historicalAccuracyPercent: historicalAccuracy
      },
      config,
      policies
    );
    setDecision(res);
  };

  const loadPreset = (preset: 'simple_alert' | 'complex_cascade' | 'auth_canary' | 'redis_quorum') => {
    if (preset === 'simple_alert') {
      setTaskDescription('Filter 4,000 duplicate database timeout alerts');
      setServiceName('database-primary');
      setComplexity('simple_repetitive');
      setSeverity('warning');
      setRawEventCount(12000);
      setRequiresMultiStep(false);
      setIsSensitiveData(false);
      setLatencyConstraintMs(150);
      setHistoricalAccuracy(98);
    } else if (preset === 'complex_cascade') {
      setTaskDescription('37-service distributed timeout cascade with cyclic dependencies');
      setServiceName('payments-processor');
      setComplexity('complex_reasoning');
      setSeverity('disaster');
      setRawEventCount(340000);
      setRequiresMultiStep(true);
      setIsSensitiveData(false);
      setLatencyConstraintMs(2000);
      setHistoricalAccuracy(72);
    } else if (preset === 'auth_canary') {
      setTaskDescription('Canary v2.1.4 memory gradient & OOMKilled diagnosis');
      setServiceName('user-auth-gateway');
      setComplexity('medium_diagnostic');
      setSeverity('critical');
      setRawEventCount(31000);
      setRequiresMultiStep(false);
      setIsSensitiveData(true);
      setLatencyConstraintMs(250);
      setHistoricalAccuracy(89);
    } else if (preset === 'redis_quorum') {
      setTaskDescription('Sentinel split-brain election reset & volatile-lru eviction check');
      setServiceName('session-cache-redis');
      setComplexity('simple_repetitive');
      setSeverity('warning');
      setRawEventCount(8500);
      setRequiresMultiStep(false);
      setIsSensitiveData(false);
      setLatencyConstraintMs(180);
      setHistoricalAccuracy(96);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Presets */}
      <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Sliders className="w-5 h-5 text-emerald-400" />
            Interactive AI Model Router Test Bench
          </h2>
          <p className="text-xs text-zinc-400 mt-1">
            Simulate how Healix evaluates all 8 operational factors to determine whether an SLM or flagship LLM handles the task.
          </p>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs text-zinc-500 font-medium mr-1">Presets:</span>
          <button
            onClick={() => { loadPreset('simple_alert'); handleRunEvaluation(); }}
            className="px-2.5 py-1 bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-300 text-xs rounded border border-white/[0.12] transition-colors"
          >
            Alert Deduplication
          </button>
          <button
            onClick={() => { loadPreset('auth_canary'); handleRunEvaluation(); }}
            className="px-2.5 py-1 bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-300 text-xs rounded border border-white/[0.12] transition-colors"
          >
            Canary Leak (Auth)
          </button>
          <button
            onClick={() => { loadPreset('complex_cascade'); handleRunEvaluation(); }}
            className="px-2.5 py-1 bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-300 text-xs rounded border border-white/[0.12] transition-colors"
          >
            37-Service Cascade
          </button>
          <button
            onClick={() => { loadPreset('redis_quorum'); handleRunEvaluation(); }}
            className="px-2.5 py-1 bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-300 text-xs rounded border border-white/[0.12] transition-colors"
          >
            Redis Split-Brain
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Input Variables Form (5 columns) */}
        <div className="lg:col-span-5 bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-white pb-2 border-b border-white/[0.08] flex items-center justify-between">
            <span>Input Incident Variables</span>
            <span className="text-xs font-normal text-zinc-500 font-mono">Live Inputs</span>
          </h3>

          <div className="space-y-3.5 text-xs">
            <div>
              <label className="text-zinc-400 font-medium block mb-1">Task / Incident Description</label>
              <textarea
                rows={2}
                value={taskDescription}
                onChange={(e) => setTaskDescription(e.target.value)}
                className="w-full bg-[#0D0E14] border border-white/[0.12] rounded-lg p-2.5 text-white text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-zinc-400 font-medium block mb-1">Target Service</label>
                <select
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  className="w-full bg-[#0D0E14] border border-white/[0.12] rounded-lg p-2 text-white text-xs focus:outline-none focus:border-emerald-500"
                >
                  <option value="checkout-service">checkout-service (Tier 1)</option>
                  <option value="user-auth-gateway">user-auth-gateway (Tier 1)</option>
                  <option value="payments-processor">payments-processor (Tier 1)</option>
                  <option value="catalog-search-api">catalog-search-api (Tier 2)</option>
                  <option value="session-cache-redis">session-cache-redis (Tier 2)</option>
                  <option value="fluentd-log-collector">fluentd-log-collector (Tier 3)</option>
                </select>
              </div>

              <div>
                <label className="text-zinc-400 font-medium block mb-1">Task Complexity</label>
                <select
                  value={complexity}
                  onChange={(e) => setComplexity(e.target.value as TaskComplexity)}
                  className="w-full bg-[#0D0E14] border border-white/[0.12] rounded-lg p-2 text-white text-xs focus:outline-none focus:border-emerald-500"
                >
                  <option value="simple_repetitive">Simple / Repetitive (SLM Favor)</option>
                  <option value="medium_diagnostic">Medium Diagnostic</option>
                  <option value="complex_reasoning">Complex Reasoning (LLM Favor)</option>
                  <option value="critical_high_risk">Critical High Risk</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-zinc-400 font-medium block mb-1">Incident Severity</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
                  className="w-full bg-[#0D0E14] border border-white/[0.12] rounded-lg p-2 text-white text-xs focus:outline-none focus:border-emerald-500"
                >
                  <option value="info">Info</option>
                  <option value="warning">Warning</option>
                  <option value="critical">Critical</option>
                  <option value="disaster">Disaster</option>
                </select>
              </div>

              <div>
                <label className="text-zinc-400 font-medium block mb-1">
                  Raw Events Count: <strong className="text-emerald-400 font-mono">{rawEventCount.toLocaleString()}</strong>
                </label>
                <input
                  type="range"
                  min={1000}
                  max={500000}
                  step={5000}
                  value={rawEventCount}
                  onChange={(e) => setRawEventCount(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-zinc-400 font-medium block mb-1">
                  Target Latency: <strong className="text-emerald-400 font-mono">{latencyConstraintMs} ms</strong>
                </label>
                <input
                  type="range"
                  min={100}
                  max={2000}
                  step={50}
                  value={latencyConstraintMs}
                  onChange={(e) => setLatencyConstraintMs(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>

              <div>
                <label className="text-zinc-400 font-medium block mb-1">
                  SLM Historical Accuracy: <strong className="text-emerald-400 font-mono">{historicalAccuracy}%</strong>
                </label>
                <input
                  type="range"
                  min={50}
                  max={99}
                  value={historicalAccuracy}
                  onChange={(e) => setHistoricalAccuracy(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>
            </div>

            {/* Boolean Toggles */}
            <div className="pt-2 border-t border-white/[0.08] space-y-2">
              <label className="flex items-center justify-between p-2 rounded bg-[#0D0E14] border border-white/[0.08] cursor-pointer">
                <span className="text-zinc-300">Requires Multi-Step Reasoning</span>
                <input
                  type="checkbox"
                  checked={requiresMultiStep}
                  onChange={(e) => setRequiresMultiStep(e.target.checked)}
                  className="rounded bg-[#0B0D14] border-white/[0.12] text-emerald-500 focus:ring-0 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded bg-[#0D0E14] border border-white/[0.08] cursor-pointer">
                <div>
                  <span className="text-zinc-300 block">Sensitive Telemetry / VPC-Only</span>
                  <span className="text-[10px] text-zinc-500">Route strictly to local private SLM</span>
                </div>
                <input
                  type="checkbox"
                  checked={isSensitiveData}
                  onChange={(e) => setIsSensitiveData(e.target.checked)}
                  className="rounded bg-[#0B0D14] border-white/[0.12] text-emerald-500 focus:ring-0 w-4 h-4"
                />
              </label>
            </div>

            <button
              onClick={handleRunEvaluation}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold transition-colors flex items-center justify-center gap-2 shadow-lg shadow-emerald-950 mt-2"
            >
              <Play className="w-4 h-4" /> Evaluate Model Route
            </button>
          </div>
        </div>

        {/* Right: Real-Time Decision Card & Factor Scoring (7 columns) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Main Decision Output Card */}
          <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                {decision.modelTier === 'SLM' ? (
                  <span className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    <Zap className="w-5 h-5" />
                  </span>
                ) : (
                  <span className="p-2 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/30">
                    <Cpu className="w-5 h-5" />
                  </span>
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-zinc-500">{decision.requestId}</span>
                    <span className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                      decision.modelTier === 'SLM' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-sky-500/20 text-sky-300'
                    }`}>
                      {decision.modelTier} Assigned
                    </span>
                    {decision.isEscalated && (
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                        Auto-Escalated
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-white mt-0.5">
                    Model: {decision.modelSelected}
                  </h3>
                </div>
              </div>

              <div className="text-right">
                <div className="text-xl font-bold text-emerald-400 font-mono">
                  {decision.confidence}% Conf
                </div>
                <div className="text-xs text-zinc-400 font-mono">
                  {decision.latencyMs}ms • ${decision.estimatedCostUSD.toFixed(4)}
                </div>
              </div>
            </div>

            {/* Why This Decision Was Made */}
            <div className="bg-[#0D0E14] p-4 rounded-lg border border-white/[0.08] space-y-1.5">
              <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider block">
                Routing Decision Factor Synthesis
              </span>
              <p className="text-sm text-zinc-200 leading-relaxed font-medium">
                {decision.routingReason}
              </p>
              {decision.escalationReason && (
                <p className="text-xs text-amber-400 pt-1 border-t border-white/[0.08] mt-2">
                  <strong className="text-amber-300">Escalation Trigger:</strong> {decision.escalationReason}
                </p>
              )}
            </div>

            {/* Human Approval Required Notice */}
            <div className="flex items-center justify-between text-xs px-3.5 py-2.5 rounded-lg bg-[#0D0E14] border border-white/[0.08]">
              <span className="text-zinc-400">Human Approval Required:</span>
              <span className={`font-semibold ${
                decision.requiresHumanApproval ? 'text-amber-400' : 'text-emerald-400'
              }`}>
                {decision.requiresHumanApproval ? 'Yes (High Blast Radius)' : 'No (Autonomous Execution Permitted)'}
              </span>
            </div>
          </div>

          {/* 8-Factor Breakdown Table */}
          <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-3">
            <h4 className="text-sm font-bold text-white flex items-center justify-between">
              <span>Detailed Evaluation Factors (Multi-Variable Analysis)</span>
              <span className="text-xs text-zinc-500 font-normal">Weighted Matrix</span>
            </h4>

            <div className="space-y-2.5">
              {decision.factors.map((factor, idx) => (
                <div 
                  key={idx}
                  className="bg-[#0D0E14] border border-white/[0.08] rounded-lg p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white">{factor.name}</span>
                      <span className="text-[10px] text-zinc-500 font-mono">Weight: {(factor.weight * 100).toFixed(0)}%</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      factor.favor === 'SLM' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                      'bg-sky-500/10 text-sky-400 border border-sky-500/20'
                    }`}>
                      Favors {factor.favor}
                    </span>
                  </div>

                  {/* Progress Bar for factor score */}
                  <div className="w-full bg-[#07080D] h-1.5 rounded-full overflow-hidden">
                    <div 
                      className={`h-full rounded-full ${factor.favor === 'SLM' ? 'bg-emerald-500' : 'bg-sky-500'}`}
                      style={{ width: `${Math.max(factor.score, 10)}%` }}
                    />
                  </div>

                  <p className="text-[11px] text-zinc-400 leading-tight">
                    {factor.explanation}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
