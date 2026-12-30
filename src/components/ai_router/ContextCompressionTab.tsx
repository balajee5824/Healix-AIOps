import React, { useState } from 'react';
import { copyToClipboard } from '../../lib/clipboard';
import { 
  Layers, 
  TrendingDown, 
  ArrowRight, 
  CheckCircle2, 
  Cpu, 
  Zap, 
  FileCode, 
  Activity, 
  Database, 
  Filter,
  Copy,
  Check
} from 'lucide-react';
import { SIMULATED_INCIDENTS } from '../../lib/slmRouterData';

export const ContextCompressionTab: React.FC = () => {
  const [copied, setCopied] = useState(false);
  const sampleCompression = SIMULATED_INCIDENTS[0].contextCompression;

  const rawSampleStream = `[10:43:00.102 UTC] [checkout-service-789f8b4c-xq2l8] INFO: HTTP GET /api/v1/health status=200 duration=2ms
[10:43:00.145 UTC] [checkout-service-789f8b4c-xq2l8] INFO: HTTP POST /cart/checkout user_id=98241 span_id=f48b92
[10:43:01.002 UTC] [checkout-service-789f8b4c-xq2l8] WARN: HikariCP - Connection acquisition wait time: 1450ms
[10:43:01.402 UTC] [checkout-service-789f8b4c-xq2l8] ERROR: org.postgresql.util.PSQLException: FATAL: remaining connection slots are reserved for non-replication superuser connections
[10:43:01.403 UTC] [checkout-service-789f8b4c-xq2l8] ERROR: HikariPool-1 - Connection is not available, request timed out after 3000ms.
[10:43:01.500 UTC] [envoy-ingress-proxy-us-east] INFO: [2026-09-10T10:43:01.500Z] "POST /api/v1/checkout HTTP/1.1" 500 - 0 1420 1420 "-" "Mozilla/5.0"
... [482,385 identical & peripheral telemetry lines suppressed by SLM compressor] ...
[10:43:42.990 UTC] [aurora-postgresql-cluster-01] METRIC: db.connections.active = 984 / max_connections = 1000 (98.4%)
[10:43:43.010 UTC] [argocd-server] AUDIT: Rollout completed checkout-service:v8.2 by deployment-bot at 10:37:12 UTC`;

  const handleCopy = () => {
    void copyToClipboard(JSON.stringify(sampleCompression.structuredIncidentContext, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Overview Banner */}
      <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-2">
        <div className="flex items-center gap-2">
          <span className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            <Layers className="w-4 h-4" />
          </span>
          <span className="text-xs font-semibold text-cyan-400 uppercase tracking-wider">
            Telemetry Context Compression Pipeline
          </span>
        </div>
        <h2 className="text-lg font-bold text-white">
          Deterministic Context Extraction & Token Reduction
        </h2>
        <p className="text-xs text-zinc-400 max-w-3xl leading-relaxed">
          Sending raw, unfiltered log streams and high-frequency metrics directly to LLMs wastes thousands of dollars and introduces hallucination-inducing noise. Healix uses specialized SLMs to filter, deduplicate, and distill millions of telemetry points into a concise, structured incident context format.
        </p>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-4.5">
          <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider block mb-1">
            Raw Ingested Telemetry
          </span>
          <div className="text-2xl font-bold text-white font-mono">
            {sampleCompression.rawEventsCount.toLocaleString()} events
          </div>
          <span className="text-xs text-zinc-500 mt-1 block">
            ~{(sampleCompression.rawInputTokens / 1000).toFixed(0)}K raw tokens
          </span>
        </div>

        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-4.5">
          <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider block mb-1">
            Filtered Relevant Signals
          </span>
          <div className="text-2xl font-bold text-cyan-400 font-mono">
            {sampleCompression.relevantEventsCount.toLocaleString()} events
          </div>
          <span className="text-xs text-zinc-500 mt-1 block">
            ~{(sampleCompression.compressedTokens / 1000).toFixed(0)}K structured tokens
          </span>
        </div>

        <div className="bg-[#07080D] border border-emerald-500/30 rounded-xl p-4.5 bg-emerald-950/10">
          <span className="text-xs font-medium text-emerald-400 uppercase tracking-wider block mb-1">
            Context Volume Reduction
          </span>
          <div className="text-2xl font-bold text-emerald-400 font-mono">
            {sampleCompression.contextReductionPercent}%
          </div>
          <span className="text-xs text-emerald-500/80 mt-1 block">
            99 in 100 noise signals eliminated
          </span>
        </div>

        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-4.5">
          <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider block mb-1">
            Estimated Token Cost Savings
          </span>
          <div className="text-2xl font-bold text-blue-400 font-mono">
            {sampleCompression.estimatedTokenSavingsPercent}%
          </div>
          <span className="text-xs text-zinc-500 mt-1 block">
            ~$11,200/month saved on context tokens
          </span>
        </div>
      </div>

      {/* Side-by-Side Comparison: Raw vs Structured JSON */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Raw Telemetry Stream */}
        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-rose-400" />
              <h3 className="text-sm font-bold text-white">Before: Unfiltered Telemetry Stream</h3>
            </div>
            <span className="text-[11px] text-zinc-500 font-mono">482K raw events</span>
          </div>
          <p className="text-xs text-zinc-400">
            High-frequency logs, CPU micro-metrics, and redundant 5xx errors flooding the buffer:
          </p>
          <pre className="text-[11px] font-mono text-zinc-300 bg-[#0D0E14] p-3.5 rounded-lg border border-white/[0.08] overflow-x-auto max-h-96 leading-relaxed">
            {rawSampleStream}
          </pre>
        </div>

        {/* Right: Compressed Structured JSON */}
        <div className="bg-[#07080D] border border-cyan-500/40 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
            <div className="flex items-center gap-2">
              <FileCode className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-bold text-white">After: Structured Incident Context JSON</h3>
            </div>
            <button
              onClick={handleCopy}
              className="text-xs text-zinc-400 hover:text-white flex items-center gap-1 bg-[#0D0E14] px-2 py-1 rounded border border-white/[0.08] transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy JSON'}
            </button>
          </div>
          <p className="text-xs text-zinc-400">
            SLM-synthesized context passed into the inference layer:
          </p>
          <pre className="text-[11px] font-mono text-cyan-300 bg-[#0D0E14] p-3.5 rounded-lg border border-cyan-500/30 overflow-x-auto max-h-96 leading-relaxed">
            {JSON.stringify(sampleCompression.structuredIncidentContext, null, 2)}
          </pre>
        </div>
      </div>
    </div>
  );
};
