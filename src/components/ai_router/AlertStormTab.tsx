import React, { useState } from 'react';
import { 
  Layers, 
  AlertTriangle, 
  CheckCircle2, 
  Filter, 
  ShieldCheck, 
  ArrowRight, 
  Database, 
  Activity, 
  Zap, 
  Radio, 
  ChevronRight,
  TrendingDown
} from 'lucide-react';
import { SIMULATED_ALERT_STORM } from '../../lib/slmRouterData';
import { AlertStormItem } from '../../types';

export const AlertStormTab: React.FC = () => {
  const storm = SIMULATED_ALERT_STORM;
  const [activeFilter, setActiveFilter] = useState<'all' | 'root_cause' | 'symptom' | 'downstream_effect' | 'duplicate' | 'independent'>('all');

  const allAlerts: AlertStormItem[] = [
    storm.rootCauseAlert,
    ...storm.symptoms,
    ...storm.downstreamEffects,
    ...storm.duplicatesSample,
    ...storm.independentIncidents
  ];

  const displayedAlerts = allAlerts.filter(a => {
    if (activeFilter === 'all') return true;
    return a.alertType === activeFilter;
  });

  return (
    <div className="space-y-6">
      {/* Alert Storm Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-4.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Raw Alerts Ingested</span>
            <span className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
              <Radio className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl lg:text-3xl font-bold text-white font-mono">
            {storm.totalAlertsIngested.toLocaleString()}
          </div>
          <p className="text-xs text-zinc-500 mt-2">
            Generated within a 4-minute burst during primary DB outage
          </p>
        </div>

        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-4.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Noise Reduction</span>
            <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl lg:text-3xl font-bold text-emerald-400 font-mono">
            {storm.noiseReductionPercent}%
          </div>
          <p className="text-xs text-zinc-500 mt-2">
            {storm.suppressedDuplicateAlerts.toLocaleString()} duplicate noise signals clustered & silenced
          </p>
        </div>

        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-4.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Correlated Incidents</span>
            <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <Zap className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl lg:text-3xl font-bold text-white font-mono">
            1 Root Incident
          </div>
          <p className="text-xs text-zinc-500 mt-2">
            SLM synthesized 4,000 alerts into a single actionable incident record
          </p>
        </div>

        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-4.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Impacted Services</span>
            <span className="p-1.5 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl lg:text-3xl font-bold text-sky-400 font-mono">
            {storm.affectedServicesCount} Services
          </div>
          <p className="text-xs text-zinc-500 mt-2">
            Downstream cascading blast radius isolated in eBPF topology
          </p>
        </div>
      </div>

      {/* Primary Correlated Root Incident Banner */}
      <div className="bg-[#07080D] border border-emerald-500/40 rounded-xl p-5 relative overflow-hidden space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div>
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider block">
                Correlated Root Cause Identified by SLM
              </span>
              <h3 className="text-base font-bold text-white">
                {storm.rootIncidentTitle}
              </h3>
            </div>
          </div>
          <div className="text-xs text-zinc-400 bg-[#0D0E14] px-3 py-1.5 rounded-lg border border-white/[0.08] font-mono">
            Suppressed: <strong className="text-emerald-400">{storm.suppressedDuplicateAlerts}</strong> alerts
          </div>
        </div>

        <p className="text-xs text-zinc-300 leading-relaxed font-mono bg-[#0D0E14] p-3 rounded-lg border border-white/[0.08]">
          <strong>Synthesized Diagnosis:</strong> {storm.rootCause}. Instead of paging on-call engineers with 4,000 separate PagerDuty notifications, Healix clustered 37 impacted microservices and identified Aurora connection pool saturation as the singular primary driver.
        </p>

        {/* Affected Services Badges */}
        <div>
          <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider block mb-2">
            Cascade Impact Across {storm.affectedServicesCount} Dependent Microservices:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {storm.affectedServices.map((svc, idx) => (
              <span 
                key={idx}
                className="text-xs px-2.5 py-1 rounded bg-[#0D0E14] text-zinc-300 border border-white/[0.08] font-mono"
              >
                {svc}
              </span>
            ))}
            <span className="text-xs px-2.5 py-1 rounded bg-[#07080D] text-zinc-500 font-mono">
              +25 more services
            </span>
          </div>
        </div>
      </div>

      {/* Alert Breakdown & Clustering Table */}
      <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white">
              Alert Topology & Categorization Breakdown
            </h3>
            <p className="text-xs text-zinc-400">
              Deterministic categorization separating the Root Cause from Symptoms, Downstream Cascades, and Duplicates
            </p>
          </div>

          <div className="flex flex-wrap gap-1 bg-[#0D0E14] p-1 rounded-lg border border-white/[0.08] text-xs">
            <button
              onClick={() => setActiveFilter('all')}
              className={`px-2.5 py-1 rounded transition-colors ${activeFilter === 'all' ? 'bg-[#0B0D14] text-white font-bold' : 'text-zinc-400'}`}
            >
              All Signals
            </button>
            <button
              onClick={() => setActiveFilter('root_cause')}
              className={`px-2.5 py-1 rounded transition-colors ${activeFilter === 'root_cause' ? 'bg-rose-500/20 text-rose-300 font-bold' : 'text-zinc-400'}`}
            >
              Root Cause (1)
            </button>
            <button
              onClick={() => setActiveFilter('symptom')}
              className={`px-2.5 py-1 rounded transition-colors ${activeFilter === 'symptom' ? 'bg-amber-500/20 text-amber-300 font-bold' : 'text-zinc-400'}`}
            >
              Symptoms ({storm.symptoms.length})
            </button>
            <button
              onClick={() => setActiveFilter('downstream_effect')}
              className={`px-2.5 py-1 rounded transition-colors ${activeFilter === 'downstream_effect' ? 'bg-blue-500/20 text-blue-300 font-bold' : 'text-zinc-400'}`}
            >
              Downstream ({storm.downstreamEffects.length})
            </button>
            <button
              onClick={() => setActiveFilter('duplicate')}
              className={`px-2.5 py-1 rounded transition-colors ${activeFilter === 'duplicate' ? 'bg-[#0B0D14] text-zinc-300 font-bold' : 'text-zinc-400'}`}
            >
              Suppressed ({storm.suppressedDuplicateAlerts.toLocaleString()})
            </button>
            <button
              onClick={() => setActiveFilter('independent')}
              className={`px-2.5 py-1 rounded transition-colors ${activeFilter === 'independent' ? 'bg-sky-500/20 text-sky-300 font-bold' : 'text-zinc-400'}`}
            >
              Independent ({storm.independentIncidents.length})
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {displayedAlerts.map((alert) => (
            <div
              key={alert.id}
              className={`border rounded-lg p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-all ${
                alert.alertType === 'root_cause' ? 'bg-rose-950/20 border-rose-500/40 ring-1 ring-rose-500/30' :
                alert.alertType === 'symptom' ? 'bg-amber-950/10 border-amber-500/30' :
                alert.alertType === 'downstream_effect' ? 'bg-blue-950/10 border-blue-500/30' :
                alert.alertType === 'duplicate' ? 'bg-[#0D0E14] border-white/[0.08] opacity-70' :
                'bg-sky-950/10 border-sky-500/30'
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    alert.alertType === 'root_cause' ? 'bg-rose-500/20 text-rose-300' :
                    alert.alertType === 'symptom' ? 'bg-amber-500/20 text-amber-300' :
                    alert.alertType === 'downstream_effect' ? 'bg-blue-500/20 text-blue-300' :
                    alert.alertType === 'duplicate' ? 'bg-[#0B0D14] text-zinc-400' :
                    'bg-sky-500/20 text-sky-300'
                  }`}>
                    {alert.alertType.replace('_', ' ')}
                  </span>
                  <span className="text-xs font-semibold text-white">{alert.service}</span>
                  <span className="text-xs text-zinc-500 font-mono">• {alert.timestamp}</span>
                </div>
                <p className="text-xs text-zinc-200 font-mono">{alert.message}</p>
              </div>

              <div className="flex md:flex-col items-center md:items-end justify-between md:justify-center gap-1 shrink-0">
                <span className="text-xs text-zinc-400 font-mono">Source: {alert.source}</span>
                {alert.suppressed ? (
                  <span className="text-[11px] font-semibold text-zinc-500 bg-[#07080D] px-2 py-0.5 rounded border border-white/[0.08]">
                    Suppressed Noise
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    Active Signal
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
