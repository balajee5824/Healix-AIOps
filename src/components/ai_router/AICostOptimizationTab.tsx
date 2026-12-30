import React, { useEffect, useState } from 'react';
import { 
  DollarSign, 
  TrendingDown, 
  ArrowUpRight, 
  Zap, 
  Cpu, 
  BarChart3, 
  Clock, 
  ShieldCheck, 
  Sliders, 
  Layers,
  Sparkles
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  Tooltip, 
  CartesianGrid, 
  Legend 
} from 'recharts';
import {
  AIRouterFleetStats,
  loadAIRouterState,
  subscribeAIRouterState,
} from '../../lib/slmRouterData';
import { auth } from '../../lib/firebase';
import { ModelRouterAdminConfig } from '../../types';

interface AICostOptimizationTabProps {
  tenantId?: string;
}

export const AICostOptimizationTab: React.FC<AICostOptimizationTabProps> = ({
  tenantId = 'tenant-global-fintech',
}) => {
  const [stats, setStats] = useState<AIRouterFleetStats>(() => loadAIRouterState(tenantId).stats);
  const [config, setConfig] = useState<ModelRouterAdminConfig>(() => loadAIRouterState(tenantId).config);

  useEffect(() => {
    const initial = loadAIRouterState(tenantId);
    setStats(initial.stats);
    setConfig(initial.config);
    if (!auth.currentUser) return;
    return subscribeAIRouterState(tenantId, (state) => {
      setStats(state.stats);
      setConfig(state.config);
    });
  }, [tenantId]);

  // Interactive volume calculator state
  const [monthlyRequests, setMonthlyRequests] = useState<number>(1500000);
  const [slmSharePercent, setSlmSharePercent] = useState<number>(88);

  // Dynamic calculations based on slider
  const slmReqs = Math.round((monthlyRequests * slmSharePercent) / 100);
  const llmReqs = monthlyRequests - slmReqs;

  // Average tokens per request: 12,000 input, 600 output
  const slmCost = ((slmReqs * 12000 * config.slmPricePer1MInputUSD) / 1000000) +
                  ((slmReqs * 600 * config.slmPricePer1MOutputUSD) / 1000000);
  const llmCost = ((llmReqs * 12000 * config.llmPricePer1MInputUSD) / 1000000) +
                  ((llmReqs * 600 * config.llmPricePer1MOutputUSD) / 1000000);
  const totalWithRouting = slmCost + llmCost;

  // If 100% went to LLM without SLM routing
  const totalWithoutRouting = ((monthlyRequests * 12000 * config.llmPricePer1MInputUSD) / 1000000) +
                             ((monthlyRequests * 600 * config.llmPricePer1MOutputUSD) / 1000000);
  const totalMonthlySavings = totalWithoutRouting - totalWithRouting;
  const savingsPercent = ((totalMonthlySavings / totalWithoutRouting) * 100).toFixed(1);

  return (
    <div className="space-y-6">
      {/* Executive Financial Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-4.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Actual Monthly AI Spend</span>
            <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <DollarSign className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl lg:text-3xl font-bold text-white font-mono">
            ${stats.estimatedMonthlySpendWithRoutingUSD.toLocaleString()}
          </div>
          <p className="text-xs text-zinc-500 mt-2">
            For 1.48M requests routed through tiered SLM architecture
          </p>
        </div>

        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-4.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Projected Without Routing</span>
            <span className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
              <BarChart3 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl lg:text-3xl font-bold text-zinc-400 font-mono line-through">
            ${stats.estimatedMonthlySpendWithoutRoutingUSD.toLocaleString()}
          </div>
          <p className="text-xs text-zinc-500 mt-2">
            Estimated if 100% of telemetry was sent to flagship LLMs
          </p>
        </div>

        <div className="bg-[#07080D] border border-emerald-500/30 rounded-xl p-4.5 bg-emerald-950/10">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-emerald-400 uppercase tracking-wider">Net Monthly Savings</span>
            <span className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl lg:text-3xl font-bold text-emerald-400 font-mono">
            ${stats.monthlyCostSavingsUSD.toLocaleString()}
          </div>
          <p className="text-xs text-emerald-500/80 mt-2">
            75.0% lower inference expense across current workload
          </p>
        </div>

        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-4.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Annual Run-Rate Saved</span>
            <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <Sparkles className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl lg:text-3xl font-bold text-blue-400 font-mono">
            ${(stats.monthlyCostSavingsUSD * 12).toLocaleString()}
          </div>
          <p className="text-xs text-zinc-500 mt-2">
            Projected annual capital preserved via intelligent routing
          </p>
        </div>
      </div>

      {/* Comparison Chart & Unit Economics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Daily Cost Comparison Chart (2 cols) */}
        <div className="lg:col-span-2 bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Daily Cost Comparison: With vs Without SLM Routing</h3>
              <p className="text-xs text-zinc-400">Daily financial expense comparison showing sustained 75% savings margin</p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1 text-emerald-400">
                <span className="w-2.5 h-2.5 rounded bg-emerald-500" /> With SLM Routing
              </span>
              <span className="flex items-center gap-1 text-zinc-400">
                <span className="w-2.5 h-2.5 rounded bg-zinc-600" /> Without Routing
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.costOverTime}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="time" stroke="#71717a" fontSize={12} />
                <YAxis stroke="#71717a" fontSize={12} tickFormatter={(v) => `$${v}`} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#18181b', borderColor: '#3f3f46', borderRadius: 8, fontSize: 12 }}
                  formatter={(value: any) => [`$${value}`, '']}
                />
                <Bar dataKey="withoutRouting" fill="#52525b" name="Without Routing ($)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="withRouting" fill="#10b981" name="With SLM Routing ($)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Token Pricing Unit Economics */}
        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Token Economics Comparison</h3>
            <p className="text-xs text-zinc-400 mb-3">Model tier unit pricing per 1 Million Tokens</p>

            <div className="space-y-3 text-xs">
              <div className="bg-[#0D0E14] p-3.5 rounded-lg border border-emerald-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-400 flex items-center gap-1.5">
                    <Zap className="w-4 h-4" /> AIOps SLM Tier
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-mono">
                    88% of Workload
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono">
                  <div>
                    <span className="text-zinc-500 text-[11px] block">Input Tokens:</span>
                    <span className="text-white font-bold">${config.slmPricePer1MInputUSD} / 1M</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 text-[11px] block">Output Tokens:</span>
                    <span className="text-white font-bold">${config.slmPricePer1MOutputUSD} / 1M</span>
                  </div>
                </div>
                <div className="text-[11px] text-zinc-400">
                  Typical latency: <strong>165 ms</strong>
                </div>
              </div>

              <div className="bg-[#0D0E14] p-3.5 rounded-lg border border-sky-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sky-400 flex items-center gap-1.5">
                    <Cpu className="w-4 h-4" /> Flagship LLM Tier
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/10 text-sky-400 font-mono">
                    12% Escalated
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono">
                  <div>
                    <span className="text-zinc-500 text-[11px] block">Input Tokens:</span>
                    <span className="text-white font-bold">${config.llmPricePer1MInputUSD} / 1M</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 text-[11px] block">Output Tokens:</span>
                    <span className="text-white font-bold">${config.llmPricePer1MOutputUSD} / 1M</span>
                  </div>
                </div>
                <div className="text-[11px] text-zinc-400">
                  Typical latency: <strong>1,420 ms</strong>
                </div>
              </div>
            </div>
          </div>

          <div className="p-3 bg-[#0D0E14] rounded-lg border border-white/[0.08] text-[11px] text-zinc-400">
            SLM inference cost is <strong>~94% lower</strong> per token than flagship models, allowing telemetry to be continuously analyzed in real-time without budget blowouts.
          </div>
        </div>
      </div>

      {/* Interactive Savings Projection Calculator */}
      <div className="bg-gradient-to-r from-zinc-900 via-zinc-900 to-zinc-950 border border-white/[0.08] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-400" />
              Interactive Fleet Savings Calculator
            </h3>
            <p className="text-xs text-zinc-400">
              Adjust monthly telemetry volume and SLM routing percentage to estimate infrastructure savings
            </p>
          </div>
          <span className="text-xs font-mono text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded border border-emerald-500/20">
            Real-Time Estimator
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4 text-xs">
            <div>
              <div className="flex justify-between text-zinc-300 font-medium mb-1.5">
                <span>Monthly Telemetry Requests:</span>
                <span className="text-emerald-400 font-mono font-bold">{monthlyRequests.toLocaleString()}</span>
              </div>
              <input 
                type="range" 
                min={200000} 
                max={10000000} 
                step={100000}
                value={monthlyRequests}
                onChange={(e) => setMonthlyRequests(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
              <div className="flex justify-between text-[11px] text-zinc-500 mt-1">
                <span>200K reqs</span>
                <span>5M reqs</span>
                <span>10M reqs</span>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-zinc-300 font-medium mb-1.5">
                <span>SLM Routing Share:</span>
                <span className="text-emerald-400 font-mono font-bold">{slmSharePercent}%</span>
              </div>
              <input 
                type="range" 
                min={50} 
                max={98} 
                step={1}
                value={slmSharePercent}
                onChange={(e) => setSlmSharePercent(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
              <div className="flex justify-between text-[11px] text-zinc-500 mt-1">
                <span>50% (Conservative)</span>
                <span>88% (Healix Default)</span>
                <span>98% (Aggressive)</span>
              </div>
            </div>
          </div>

          <div className="bg-[#0D0E14] p-4 rounded-xl border border-white/[0.08] flex flex-col justify-between space-y-3">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-zinc-500 block">Projected Monthly Spend:</span>
                <span className="text-xl font-bold text-white font-mono">
                  ${Math.round(totalWithRouting).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-zinc-500 block">Baseline (No Router):</span>
                <span className="text-xl font-bold text-zinc-500 font-mono line-through">
                  ${Math.round(totalWithoutRouting).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between">
              <div>
                <span className="text-xs text-zinc-400 block">Projected Monthly Savings:</span>
                <span className="text-2xl font-bold text-emerald-400 font-mono">
                  ${Math.round(totalMonthlySavings).toLocaleString()}
                </span>
              </div>
              <span className="text-sm font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/30">
                {savingsPercent}% Savings
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
