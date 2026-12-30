import React from 'react';
import { 
  Server, 
  Database, 
  Globe, 
  Cpu, 
  Layers, 
  Zap, 
  AlertCircle, 
  CheckCircle2, 
  RefreshCw,
  Activity
} from 'lucide-react';
import { TelemetryState, SkillExecutionData } from '../../types/agentSimulation';

interface SyntheticCloudTopologyProps {
  telemetry: TelemetryState;
  serviceName: string;
  clusterName: string;
  activeSkill?: SkillExecutionData | null;
  isRecovered: boolean;
  isDegraded: boolean;
}

export const SyntheticCloudTopology: React.FC<SyntheticCloudTopologyProps> = ({
  telemetry,
  serviceName,
  clusterName,
  activeSkill,
  isRecovered,
  isDegraded
}) => {
  const healthyCount = telemetry.healthyInstances;
  const totalCount = telemetry.totalInstances;
  const instances = Array.from({ length: totalCount }, (_, i) => ({
    id: `node-${i + 1}`,
    isHealthy: i < healthyCount,
    taskName: `task-${serviceName.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`,
    ip: `10.0.1.${20 + i}`,
    isScalingUp: activeSkill?.skillName.toLowerCase().includes('scale') && i >= 3
  }));

  return (
    <div id="synthetic-cloud-topology" className="w-full bg-[#0D0E14] border border-white/10 rounded-2xl p-4 sm:p-5 shadow-2xl relative overflow-hidden">
      {/* Background Grid Pattern */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none" />

      {/* Header Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-blue-500/20 text-blue-400 border border-blue-500/30">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-xs sm:text-sm font-bold text-white tracking-wide">
                Synthetic Cloud Environment (AWS us-east-1)
              </h4>
              <span className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full font-bold border ${
                isRecovered
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : isDegraded
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
              }`}>
                {isRecovered ? 'Nominal / Recovered' : isDegraded ? 'Service Degraded' : 'Healing in Progress'}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 font-mono mt-0.5">
              Target: <span className="text-zinc-200">{serviceName}</span> on <span className="text-zinc-200">{clusterName}</span>
            </p>
          </div>
        </div>

        {/* Live Active Skill Banner if running */}
        {activeSkill && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-sky-500/20 border border-sky-500/40 text-sky-200 text-xs">
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span className="font-bold">Active Skill:</span>
            <span>{activeSkill.skillName}</span>
          </div>
        )}
      </div>

      {/* Interactive Infrastructure Grid */}
      <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
        {/* Tier 1: Ingress & API Gateway */}
        <div className="md:col-span-3 bg-white/5 border border-white/10 rounded-xl p-3.5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] uppercase font-bold text-zinc-400 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-cyan-400" />
                Ingress Gateway
              </span>
              <span className="text-[10px] font-mono text-zinc-400">ALB / Envoy</span>
            </div>
            <div className="space-y-2 text-xs">
              <div className="p-2 rounded-lg bg-black/40 border border-white/5 flex items-center justify-between">
                <span className="text-zinc-400">Request Rate:</span>
                <span className="font-mono font-bold text-white">{telemetry.requestVolumeRps} RPS</span>
              </div>
              <div className="p-2 rounded-lg bg-black/40 border border-white/5 flex items-center justify-between">
                <span className="text-zinc-400">p95 Latency:</span>
                <span className={`font-mono font-bold ${
                  telemetry.latencyMs > 1000 ? 'text-rose-400' : 'text-emerald-400'
                }`}>
                  {telemetry.latencyMs} ms
                </span>
              </div>
              <div className="p-2 rounded-lg bg-black/40 border border-white/5 flex items-center justify-between">
                <span className="text-zinc-400">HTTP 5xx Rate:</span>
                <span className={`font-mono font-bold ${
                  telemetry.errorRatePercent > 1.0 ? 'text-rose-400' : 'text-emerald-400'
                }`}>
                  {telemetry.errorRatePercent}%
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-white/10 text-[10px] text-zinc-500 flex items-center gap-1">
            <Activity className="w-3 h-3 text-cyan-400" />
            <span>Health Check: /healthz (200 OK)</span>
          </div>
        </div>

        {/* Tier 2: Compute ECS Tasks (Shows dynamic instance scaling) */}
        <div className="md:col-span-6 bg-white/5 border border-white/10 rounded-xl p-3.5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] uppercase font-bold text-zinc-400 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-blue-400" />
              Compute Instances (ECS Fargate Tasks)
            </span>
            <span className={`text-[11px] font-mono font-bold ${
              healthyCount === totalCount ? 'text-emerald-400' : 'text-amber-400'
            }`}>
              {healthyCount} / {totalCount} Healthy
            </span>
          </div>

          {/* Container Tasks Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3">
            {instances.map((inst) => (
              <div
                key={inst.id}
                className={`p-2.5 rounded-lg border transition-all ${
                  inst.isHealthy
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                } ${inst.isScalingUp ? 'ring-2 ring-blue-400' : ''}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-mono font-bold truncate max-w-[80px]">
                    {inst.taskName}
                  </span>
                  {inst.isHealthy ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="w-3 h-3 text-rose-400 shrink-0" />
                  )}
                </div>
                <div className="text-[11px] font-mono text-zinc-400 flex items-center justify-between">
                  <span>{inst.ip}</span>
                  <span className={`uppercase font-bold ${inst.isHealthy ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {inst.isHealthy ? 'READY' : 'DEGRADED'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Compute Resource Bars */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/10 text-xs">
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-zinc-400">Cluster CPU Load</span>
                <span className="font-mono text-white">{telemetry.cpuPercent}%</span>
              </div>
              <div className="w-full bg-[#0B0D14] rounded-full h-1.5 overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    telemetry.cpuPercent > 80 ? 'bg-rose-500' : telemetry.cpuPercent > 65 ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${telemetry.cpuPercent}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-zinc-400">Cluster Memory</span>
                <span className="font-mono text-white">{telemetry.memoryPercent}%</span>
              </div>
              <div className="w-full bg-[#0B0D14] rounded-full h-1.5 overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    telemetry.memoryPercent > 80 ? 'bg-rose-500' : telemetry.memoryPercent > 65 ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${telemetry.memoryPercent}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Tier 3: Database & Storage (Aurora RDS / PgBouncer) */}
        <div className="md:col-span-3 bg-white/5 border border-white/10 rounded-xl p-3.5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] uppercase font-bold text-zinc-400 flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-sky-400" />
                Aurora PostgreSQL RDS
              </span>
              <span className="text-[10px] font-mono text-zinc-400">Multi-AZ</span>
            </div>

            <div className="space-y-2 text-xs">
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-zinc-400">Connection Pool</span>
                  <span className={`font-mono font-bold ${
                    telemetry.dbConnectionUtilizationPercent >= 90 ? 'text-rose-400' : 'text-emerald-400'
                  }`}>
                    {telemetry.dbConnectionUtilizationPercent}% ({Math.round(500 * (telemetry.dbConnectionUtilizationPercent / 100))}/500)
                  </span>
                </div>
                <div className="w-full bg-[#0B0D14] rounded-full h-1.5 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${
                      telemetry.dbConnectionUtilizationPercent >= 90 ? 'bg-rose-500' : telemetry.dbConnectionUtilizationPercent >= 60 ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${telemetry.dbConnectionUtilizationPercent}%` }}
                  />
                </div>
              </div>

              <div className="p-2 rounded-lg bg-black/40 border border-white/5 text-[11px]">
                <div className="flex justify-between text-zinc-400 mb-0.5">
                  <span>Replica Lag:</span>
                  <span className="font-mono text-white">18 ms</span>
                </div>
                <div className="flex justify-between text-zinc-400">
                  <span>PgBouncer Proxy:</span>
                  <span className={`font-mono ${telemetry.dbConnectionUtilizationPercent >= 90 ? 'text-rose-400 font-bold' : 'text-emerald-400'}`}>
                    {telemetry.dbConnectionUtilizationPercent >= 90 ? 'CONGESTED' : 'HEALTHY'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-white/10 text-[10px] text-zinc-500 flex items-center gap-1">
            <Server className="w-3 h-3 text-sky-400" />
            <span>aurora-primary.us-east-1.internal</span>
          </div>
        </div>
      </div>
    </div>
  );
};
