import React, { useState } from 'react';
import { 
  Bot, 
  Cpu, 
  Zap, 
  CheckCircle2, 
  AlertTriangle, 
  ShieldAlert, 
  ShieldCheck, 
  ArrowRight, 
  Clock, 
  Layers, 
  Database, 
  Activity, 
  Server, 
  FileText, 
  Check, 
  Play, 
  RefreshCw, 
  Lock, 
  HelpCircle,
  ExternalLink,
  ChevronRight
} from 'lucide-react';
import { SIMULATED_INCIDENTS } from '../../lib/slmRouterData';
import { SLMIncidentDiagnosis, IncidentLifecycleStep } from '../../types';

interface IncidentIntelligenceTabProps {
  selectedIncidentId?: string;
  onNavigateToMemory?: () => void;
  onNavigateToCompression?: () => void;
}

const LIFECYCLE_STEPS: { id: IncidentLifecycleStep; label: string; desc: string }[] = [
  { id: 'DETECTED', label: '1. Detected', desc: 'Anomaly trigger' },
  { id: 'CORRELATED', label: '2. Correlated', desc: 'Storm suppressed' },
  { id: 'ANALYZED', label: '3. Analyzed', desc: 'SLM telemetry synthesis' },
  { id: 'ROOT_CAUSE', label: '4. Root Cause', desc: 'Definitive diagnosis' },
  { id: 'RECOMMENDATION', label: '5. Recommendation', desc: 'Safe playbook generated' },
  { id: 'APPROVAL', label: '6. Approval', desc: 'Human-in-the-loop gate' },
  { id: 'REMEDIATION', label: '7. Remediation', desc: 'Autonomous execution' },
  { id: 'VERIFIED', label: '8. Verified', desc: 'Metrics recovery confirmed' },
];

export const IncidentIntelligenceTab: React.FC<IncidentIntelligenceTabProps> = ({
  selectedIncidentId,
  onNavigateToMemory,
  onNavigateToCompression
}) => {
  const [incidents, setIncidents] = useState<SLMIncidentDiagnosis[]>(SIMULATED_INCIDENTS);
  const [activeId, setActiveId] = useState<string>(selectedIncidentId || incidents[0].id);
  const [activeStepTab, setActiveStepTab] = useState<IncidentLifecycleStep | null>(null);
  const [isExecutingRemediation, setIsExecutingRemediation] = useState(false);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [configNotice, setConfigNotice] = useState<string | null>(null);

  const activeIncident = incidents.find(i => i.id === activeId) || incidents[0];
  const displayedStep = activeStepTab || activeIncident.currentStep;

  // Simulate Human Approval & Execution
  const handleApproveAndExecute = () => {
    setShowApprovalModal(false);
    setIsExecutingRemediation(true);

    // Update status to executing
    setIncidents(prev => prev.map(inc => {
      if (inc.id === activeIncident.id) {
        return {
          ...inc,
          currentStep: 'REMEDIATION',
          approvalStatus: 'approved',
          approvedBy: 'Alex Rivera (Staff Site Reliability Engineer)',
          approvedAt: new Date().toISOString(),
          remediationStatus: 'executing',
          remediationLog: [
            '[10:48:02 UTC] Human approval authenticated via YubiKey SSO (Staff SRE)',
            '[10:48:03 UTC] Commencing playbook: SOP-DB-POOL-RESCALE',
            '[10:48:05 UTC] Applying Terraform / Helm release override: max_client_conn 100 -> 250',
            '[10:48:08 UTC] Gracefully recycling stalled connection sockets in PgBouncer pool...',
          ]
        };
      }
      return inc;
    }));

    // Simulate completion after 2.5 seconds
    setTimeout(() => {
      setIsExecutingRemediation(false);
      setIncidents(prev => prev.map(inc => {
        if (inc.id === activeIncident.id) {
          return {
            ...inc,
            currentStep: 'VERIFIED',
            remediationStatus: 'completed',
            remediationLog: [
              ...inc.remediationLog,
              '[10:48:12 UTC] PgBouncer pool scaled to 250 capacity. 734 client connections re-established.',
              '[10:48:15 UTC] Verification suite initiated: sampling 500 requests across checkout-service pods.',
              '[10:48:18 UTC] Verification SUCCESS: P99 Latency dropped to 42ms (Baseline < 80ms).',
              '[10:48:20 UTC] Verification SUCCESS: HTTP 5xx error rate normalized to 0.01% (Baseline < 0.10%).',
              '[10:48:22 UTC] Incident marked VERIFIED & RESOLVED autonomously.'
            ],
            verificationMetrics: inc.verificationMetrics.map(vm => {
              if (vm.metricName.includes('Latency')) {
                return { ...vm, postRemediationCurrent: '42 ms', status: 'restored' };
              }
              if (vm.metricName.includes('Error Rate')) {
                return { ...vm, postRemediationCurrent: '0.01%', status: 'restored' };
              }
              if (vm.metricName.includes('Connections')) {
                return { ...vm, postRemediationCurrent: '264 / 1000 (26.4%)', status: 'restored' };
              }
              return { ...vm, postRemediationCurrent: 'Restored to nominal', status: 'restored' };
            })
          };
        }
        return inc;
      }));
    }, 2500);
  };

  return (
    <div className="space-y-6">
      {/* Simulation Notice Banner */}
      <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-xl px-4 py-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="p-1 rounded bg-emerald-500/20 text-emerald-400">
            <Bot className="w-4 h-4" />
          </span>
          <div>
            <span className="text-xs font-bold text-emerald-300 uppercase tracking-wider block">
              Simulated AI Incident Intelligence Response
            </span>
            <span className="text-xs text-zinc-400">
              Deterministic AIOps telemetry evaluation. SLMs analyze telemetry first in under 200ms; larger LLMs engage only for deep multi-system reasoning.
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-400">Select Active Incident:</span>
          <select 
            value={activeId}
            onChange={(e) => {
              setActiveId(e.target.value);
              setActiveStepTab(null);
            }}
            className="bg-[#07080D] border border-white/[0.12] text-xs text-white rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-emerald-500"
          >
            {incidents.map(inc => (
              <option key={inc.id} value={inc.id}>
                {inc.incidentId} • {inc.service} ({inc.modelTier})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Primary Incident Header Card */}
      <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="text-xs font-mono font-bold text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20">
                {activeIncident.incidentId}
              </span>
              <span className="text-xs px-2 py-0.5 rounded bg-[#0B0D14] text-zinc-300 font-medium">
                {activeIncident.service}
              </span>
              <span className="text-xs px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 font-medium">
                {activeIncident.serviceCriticality}
              </span>
              <span className="text-xs text-zinc-500 font-mono">
                Cluster: {activeIncident.cluster}
              </span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              {activeIncident.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Model Used Tag */}
            <div className="bg-[#0D0E14] px-3.5 py-2 rounded-lg border border-white/[0.08] flex items-center gap-2">
              {activeIncident.modelTier === 'SLM' ? (
                <Zap className="w-4 h-4 text-emerald-400" />
              ) : (
                <Cpu className="w-4 h-4 text-sky-400" />
              )}
              <div>
                <span className="text-[10px] text-zinc-500 block uppercase font-mono">Model Assigned</span>
                <span className="text-xs font-bold text-white">{activeIncident.modelName}</span>
              </div>
            </div>

            {/* Confidence Score */}
            <div className="bg-[#0D0E14] px-3.5 py-2 rounded-lg border border-white/[0.08] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <div>
                <span className="text-[10px] text-zinc-500 block uppercase font-mono">AI Confidence</span>
                <span className="text-xs font-bold text-emerald-400">{activeIncident.confidence}% Confidence</span>
              </div>
            </div>

            {/* Risk Badge */}
            <div className="bg-[#0D0E14] px-3.5 py-2 rounded-lg border border-white/[0.08] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <div>
                <span className="text-[10px] text-zinc-500 block uppercase font-mono">Remediation Risk</span>
                <span className="text-xs font-bold text-amber-400 capitalize">{activeIncident.actionRisk} Blast Radius</span>
              </div>
            </div>
          </div>
        </div>

        {/* 8-Stage Visual Lifecycle Stepper */}
        <div className="pt-2">
          <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2 flex items-center justify-between">
            <span>Incident Intelligence Lifecycle (Click stage to inspect)</span>
            <span className="text-zinc-500 font-normal lowercase">current stage: <strong className="text-emerald-400 font-semibold">{activeIncident.currentStep}</strong></span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {LIFECYCLE_STEPS.map((step, idx) => {
              const currentStepIdx = LIFECYCLE_STEPS.findIndex(s => s.id === activeIncident.currentStep);
              const isPast = idx < currentStepIdx;
              const isCurrent = step.id === activeIncident.currentStep;
              const isSelected = displayedStep === step.id;

              return (
                <button
                  key={step.id}
                  onClick={() => setActiveStepTab(step.id)}
                  className={`p-2 rounded-lg text-left transition-all border ${
                    isSelected 
                      ? 'bg-emerald-500/20 border-emerald-500 text-white ring-1 ring-emerald-500/50' 
                      : isCurrent
                      ? 'bg-[#0B0D14] border-emerald-500/40 text-emerald-300'
                      : isPast
                      ? 'bg-[#0D0E14] border-white/[0.08] text-zinc-300'
                      : 'bg-[#0D0E14] border-zinc-900 text-zinc-600'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold font-mono">
                      {isPast ? <Check className="w-3 h-3 text-emerald-400" /> : `#${idx + 1}`}
                    </span>
                    {isCurrent && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    )}
                  </div>
                  <div className="text-xs font-bold truncate">{step.label.split('. ')[1]}</div>
                  <div className="text-[10px] text-zinc-500 truncate">{step.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Analysis & Correlation Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Telemetry Signals, Hypothesis, Root Cause */}
        <div className="lg:col-span-2 space-y-6">
          {/* SLM Preliminary Hypothesis & Discovery */}
          <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
                  <Bot className="w-4 h-4" />
                </span>
                <h3 className="text-sm font-bold text-white">
                  SLM First-Responder Diagnostic Summary
                </h3>
              </div>
              <span className="text-xs text-zinc-400 font-mono">Execution time: 168ms</span>
            </div>

            {/* The core prompt quote requested by user */}
            <div className="bg-[#0D0E14] p-4 rounded-lg border border-emerald-500/30 space-y-2">
              <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> High-Confidence Hypothesis Synthesized
              </div>
              <p className="text-sm text-zinc-200 leading-relaxed font-mono">
                "{activeIncident.preliminaryHypothesis}"
              </p>
            </div>

            {/* Root Cause Found */}
            <div className="bg-[#0D0E14] p-4 rounded-lg border border-white/[0.08] space-y-1.5">
              <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                Definitive Root Cause
              </div>
              <p className="text-sm text-white font-medium">
                {activeIncident.rootCauseFound}
              </p>
            </div>

            {/* Multi-Telemetry Evidence Points */}
            <div>
              <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2.5">
                Multi-Modal Telemetry Correlation Points
              </div>
              <div className="space-y-2">
                {activeIncident.evidencePoints.map((ev, idx) => (
                  <div 
                    key={idx}
                    className="bg-[#0D0E14] border border-white/[0.08] rounded-lg p-3 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{ev.label}</span>
                        <span className="text-zinc-500">• Source: {ev.source}</span>
                      </div>
                      <p className="text-zinc-300 font-mono">{ev.telemetryValue}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                      ev.status === 'critical' ? 'bg-rose-500/10 text-rose-400 border border-rose-500/30' :
                      ev.status === 'anomaly' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30' :
                      'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                    }`}>
                      {ev.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Remediation & Verification Block */}
          <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400">
                  <ShieldAlert className="w-4 h-4" />
                </span>
                <h3 className="text-sm font-bold text-white">
                  Autonomous Remediation & Human Approval Gate
                </h3>
              </div>
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                activeIncident.approvalStatus === 'approved' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' :
                'bg-amber-500/10 text-amber-400 border border-amber-500/30'
              }`}>
                {activeIncident.approvalStatus === 'approved' ? 'Approved & Verified' : 'Approval Required'}
              </span>
            </div>

            {/* Recommended Action Card */}
            <div className="bg-[#0D0E14] p-4 rounded-lg border border-amber-500/30 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                  Recommended Remediation Playbook
                </span>
                <span className="text-xs text-zinc-400 font-mono">
                  Risk Level: <strong className="text-amber-400 uppercase">{activeIncident.actionRisk}</strong>
                </span>
              </div>
              <p className="text-sm font-medium text-white">
                {activeIncident.recommendedAction}
              </p>
              <div className="text-xs text-zinc-400 leading-relaxed">
                <strong className="text-zinc-300">Why this recommendation:</strong> {activeIncident.whyRecommendationMade}
              </div>

              {/* Action Buttons */}
              {activeIncident.approvalStatus === 'pending' ? (
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => setShowApprovalModal(true)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-2 shadow-lg shadow-emerald-950"
                  >
                    <Check className="w-4 h-4" /> Approve & Execute Remediation
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfigNotice('Modifications can be configured in the AI Routing Configuration tab.')}
                    className="px-3.5 py-2 bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-300 text-xs font-medium rounded-lg border border-white/[0.12] transition-colors cursor-pointer"
                  >
                    Modify Parameters
                  </button>
                </div>
              ) : (
                <div className="pt-1 text-xs text-emerald-400 flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  Approved by {activeIncident.approvedBy} at {activeIncident.approvedAt ? new Date(activeIncident.approvedAt).toLocaleTimeString() : 'Recent'}
                </div>
              )}
              {configNotice && (
                <div className="mt-2 px-3 py-2 rounded-lg bg-blue-500/10 border border-blue-500/25 text-xs text-blue-300 flex items-center justify-between gap-2">
                  <span>{configNotice}</span>
                  <button
                    type="button"
                    onClick={() => setConfigNotice(null)}
                    className="text-blue-200 hover:text-white text-[11px] font-medium cursor-pointer shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>

            {/* Live Remediation Logs & Terminal */}
            {activeIncident.remediationLog.length > 0 && (
              <div className="bg-[#0D0E14] rounded-lg p-3.5 border border-white/[0.08] font-mono text-xs space-y-1">
                <div className="text-zinc-400 pb-1 border-b border-white/[0.08] flex items-center justify-between">
                  <span>Execution Log Stream</span>
                  {isExecutingRemediation && (
                    <span className="text-emerald-400 flex items-center gap-1">
                      <RefreshCw className="w-3 h-3 animate-spin" /> Executing...
                    </span>
                  )}
                </div>
                {activeIncident.remediationLog.map((log, lidx) => (
                  <div key={lidx} className="text-zinc-300">
                    {log}
                  </div>
                ))}
              </div>
            )}

            {/* Post-Remediation Verification Metrics Table */}
            <div>
              <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2 flex items-center justify-between">
                <span>Verification & Telemetry Restoration Checks</span>
                <span className="text-[11px] text-zinc-500">Autonomous post-check loop</span>
              </div>
              <div className="border border-white/[0.08] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#0D0E14] text-zinc-400 text-[10px] uppercase tracking-wider font-semibold border-b border-white/[0.08]">
                    <tr>
                      <th className="py-3 px-3 whitespace-nowrap">Key Metric</th>
                      <th className="py-3 px-3 whitespace-nowrap">Baseline</th>
                      <th className="py-3 px-3 whitespace-nowrap">Peak</th>
                      <th className="py-3 px-3 whitespace-nowrap">Current</th>
                      <th className="py-3 px-3 whitespace-nowrap">Threshold</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] bg-[#07080D]">
                    {activeIncident.verificationMetrics.map((m, idx) => (
                      <tr key={idx} className="hover:bg-white/[0.03] transition-colors">
                        <td className="py-3 px-3 font-medium text-white whitespace-nowrap">{m.metricName}</td>
                        <td className="py-3 px-3 text-zinc-400 font-mono tabular-nums whitespace-nowrap">{m.preIncidentBaseline}</td>
                        <td className="py-3 px-3 text-rose-400 font-mono font-semibold tabular-nums whitespace-nowrap">{m.duringIncidentPeak}</td>
                        <td className="py-3 px-3 font-mono font-bold text-white tabular-nums whitespace-nowrap">
                          {m.postRemediationCurrent}
                        </td>
                        <td className="py-3 px-3 text-zinc-400 font-mono tabular-nums whitespace-nowrap">{m.expectedThreshold}</td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold capitalize ${
                            m.status === 'restored' ? 'text-emerald-400' : 'text-rose-400'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${m.status === 'restored' ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                            {m.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Context Compression & Historical Memory */}
        <div className="space-y-6">
          {/* Historical Incident Memory Match */}
          <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400">
                  <Database className="w-4 h-4" />
                </span>
                <h3 className="text-sm font-bold text-white">
                  Historical Incident Memory
                </h3>
              </div>
              {onNavigateToMemory && (
                <button 
                  onClick={onNavigateToMemory}
                  className="text-xs text-emerald-400 hover:underline flex items-center gap-1"
                >
                  All Memory <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="space-y-3">
              {activeIncident.historicalMatches.map((match) => (
                <div 
                  key={match.id}
                  className="bg-[#0D0E14] p-3.5 rounded-lg border border-white/[0.08] hover:border-blue-500/40 transition-all space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                      {match.id}
                    </span>
                    <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
                      {match.similarityPercent}% Similarity
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-white leading-tight">
                    {match.title}
                  </div>
                  <p className="text-[11px] text-zinc-400 line-clamp-2">
                    {match.rootCause}
                  </p>
                  <div className="pt-1 border-t border-white/[0.08] flex items-center justify-between text-[11px]">
                    <span className="text-zinc-500">Resolved in {match.timeToResolveMinutes}m</span>
                    <span className="text-zinc-300 font-mono">Model: {match.modelUsed.split(' ')[0]}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Context Compression Summary Card */}
          <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-400">
                  <Layers className="w-4 h-4" />
                </span>
                <h3 className="text-sm font-bold text-white">
                  Context Compression Pipeline
                </h3>
              </div>
              {onNavigateToCompression && (
                <button 
                  onClick={onNavigateToCompression}
                  className="text-xs text-cyan-400 hover:underline flex items-center gap-1"
                >
                  Inspect <ChevronRight className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-[#0D0E14] p-3 rounded-lg border border-white/[0.08]">
                <span className="text-zinc-500 block">Raw Ingested Events</span>
                <span className="text-base font-bold text-white font-mono">
                  {activeIncident.contextCompression.rawEventsCount.toLocaleString()}
                </span>
              </div>
              <div className="bg-[#0D0E14] p-3 rounded-lg border border-white/[0.08]">
                <span className="text-zinc-500 block">Filtered Relevant Signals</span>
                <span className="text-base font-bold text-cyan-400 font-mono">
                  {activeIncident.contextCompression.relevantEventsCount.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="bg-[#0D0E14] p-3 rounded-lg border border-white/[0.08] space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Context Reduction</span>
                <span className="font-bold text-emerald-400">
                  {activeIncident.contextCompression.contextReductionPercent}%
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Token Savings vs Unfiltered</span>
                <span className="font-bold text-blue-400">
                  {activeIncident.contextCompression.estimatedTokenSavingsPercent}%
                </span>
              </div>
            </div>

            <div className="bg-[#0D0E14] p-3 rounded-lg border border-white/[0.08] space-y-1.5 text-xs font-mono">
              <span className="text-[10px] uppercase font-bold text-zinc-400 block">
                Structured Context JSON Sent to Model:
              </span>
              <pre className="text-[11px] text-zinc-300 overflow-x-auto max-h-40 p-2 bg-black/40 rounded border border-white/[0.08]">
                {JSON.stringify(activeIncident.contextCompression.structuredIncidentContext, null, 2)}
              </pre>
            </div>
          </div>

          {/* AI Explainability Decision Factors */}
          <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-white/[0.08]">
              <HelpCircle className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">AI Explainability & Routing Factors</h3>
            </div>
            
            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] space-y-1">
                <span className="font-semibold text-emerald-400 block">Why Routed to {activeIncident.modelTier}:</span>
                <p className="text-zinc-300 leading-relaxed">{activeIncident.whyRoutedToSLM}</p>
              </div>

              {activeIncident.isEscalated && (
                <div className="p-2.5 rounded-lg bg-[#0D0E14] border border-amber-500/30 space-y-1">
                  <span className="font-semibold text-amber-400 block">Why Escalated to LLM:</span>
                  <p className="text-zinc-300 leading-relaxed">{activeIncident.whyEscalated}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Human Approval Confirmation Modal */}
      {showApprovalModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#07080D] border border-white/[0.12] rounded-xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <span className="p-2 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/30">
                <ShieldAlert className="w-6 h-6" />
              </span>
              <div>
                <h3 className="text-base font-bold text-white">
                  Confirm Autonomous Remediation Execution
                </h3>
                <p className="text-xs text-zinc-400">
                  Human-in-the-loop authorization required for {activeIncident.actionRisk} risk tier
                </p>
              </div>
            </div>

            <div className="bg-[#0D0E14] p-4 rounded-lg border border-white/[0.08] text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-zinc-400">Incident ID:</span>
                <span className="font-mono text-white">{activeIncident.incidentId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Target Service:</span>
                <span className="font-mono text-white">{activeIncident.service}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Action:</span>
                <span className="font-medium text-emerald-400">{activeIncident.recommendedAction}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">AI Confidence:</span>
                <span className="font-bold text-white">{activeIncident.confidence}%</span>
              </div>
            </div>

            <div className="text-xs text-zinc-400 leading-relaxed">
              By authorizing this action, you permit the Healix autonomous controller to invoke the PgBouncer configuration update API and recycle active connection pools. An audit log will be permanently sealed in the compliance ledger.
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setShowApprovalModal(false)}
                className="px-4 py-2 bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-300 text-xs font-semibold rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleApproveAndExecute}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-2 shadow-lg shadow-emerald-950"
              >
                <Check className="w-4 h-4" /> Authorize & Run Playbook
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
