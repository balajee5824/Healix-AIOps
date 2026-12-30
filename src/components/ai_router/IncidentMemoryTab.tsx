import React, { useState } from 'react';
import { 
  Database, 
  Search, 
  Clock, 
  CheckCircle2, 
  Star, 
  Cpu, 
  Zap, 
  ArrowRight, 
  Tag, 
  Filter, 
  Sparkles,
  ExternalLink
} from 'lucide-react';
import { HISTORICAL_INCIDENT_MEMORY } from '../../lib/slmRouterData';
import { HistoricalIncidentMemoryItem } from '../../types';

export const IncidentMemoryTab: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMemory, setSelectedMemory] = useState<HistoricalIncidentMemoryItem>(HISTORICAL_INCIDENT_MEMORY[0]);

  const filtered = HISTORICAL_INCIDENT_MEMORY.filter(item => 
    item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.rootCause.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.affectedServices.some(s => s.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <Database className="w-4 h-4" />
            </span>
            <span className="text-xs font-semibold text-blue-300 uppercase tracking-wider">
              Semantic Vector Memory Bank
            </span>
          </div>
          <h2 className="text-lg font-bold text-white mt-1">
            Historical Incident Memory & Resolution Retrieval
          </h2>
          <p className="text-xs text-zinc-400 max-w-2xl mt-0.5">
            Healix indexes all past verified incident post-mortems and resolutions in a semantic vector store. When an SLM receives an incoming incident, it queries this memory bank to correlate symptoms and recommend proven fixes in milliseconds.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input 
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search past incidents or symptoms..."
              className="bg-[#0D0E14] border border-white/[0.12] text-xs text-white rounded-lg pl-8 pr-3 py-2 w-64 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {/* Main Grid: List on Left, Detail on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Memory Item Cards List (5 cols) */}
        <div className="lg:col-span-5 space-y-3">
          <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider flex items-center justify-between">
            <span>Indexed Past Incidents ({filtered.length})</span>
            <span className="text-zinc-500">Sorted by relevance</span>
          </div>

          {filtered.map((item) => (
            <div
              key={item.id}
              onClick={() => setSelectedMemory(item)}
              className={`p-4 rounded-xl border cursor-pointer transition-all space-y-2 ${
                selectedMemory.id === item.id
                  ? 'bg-[#07080D] border-blue-500 ring-1 ring-blue-500/40 shadow-lg'
                  : 'bg-[#07080D] border-white/[0.08] hover:border-white/[0.12]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                    {item.id}
                  </span>
                  <span className="text-xs text-zinc-400 font-mono">
                    MTTR: {item.timeToResolveMinutes}m
                  </span>
                </div>
                <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
                  {item.similarityPercent}% Match
                </span>
              </div>

              <h4 className="text-sm font-semibold text-white leading-tight">
                {item.title}
              </h4>

              <p className="text-xs text-zinc-400 line-clamp-2">
                {item.rootCause}
              </p>

              <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between text-xs text-zinc-500">
                <span className="font-mono text-[11px] text-zinc-400">
                  {item.modelUsed.split(' ')[0]}
                </span>
                <div className="flex items-center gap-0.5 text-amber-400">
                  {Array.from({ length: item.humanFeedbackRating }).map((_, i) => (
                    <Star key={i} className="w-3 h-3 fill-amber-400" />
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Selected Incident Memory Deep Dive (7 cols) */}
        <div className="lg:col-span-7 bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-mono font-bold text-blue-400 bg-blue-500/10 px-2.5 py-0.5 rounded border border-blue-500/20">
                  {selectedMemory.id}
                </span>
                <span className="text-xs text-zinc-500 font-mono">
                  Resolved: {new Date(selectedMemory.resolvedDate).toLocaleDateString()}
                </span>
                <span className="text-xs text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 font-semibold">
                  Verified Post-Mortem
                </span>
              </div>
              <h3 className="text-base font-bold text-white">
                {selectedMemory.title}
              </h3>
            </div>

            <div className="text-right">
              <div className="text-lg font-bold text-emerald-400 font-mono">
                {selectedMemory.similarityPercent}% Vector Similarity
              </div>
              <span className="text-xs text-zinc-400">Cosine embedding match</span>
            </div>
          </div>

          {/* Root Cause & Symptoms */}
          <div className="space-y-3 text-xs">
            <div className="bg-[#0D0E14] p-3.5 rounded-lg border border-white/[0.08] space-y-1">
              <span className="font-bold text-zinc-400 uppercase tracking-wider block">
                Historical Root Cause
              </span>
              <p className="text-white leading-relaxed font-medium">
                {selectedMemory.rootCause}
              </p>
            </div>

            <div className="bg-[#0D0E14] p-3.5 rounded-lg border border-white/[0.08] space-y-2">
              <span className="font-bold text-zinc-400 uppercase tracking-wider block">
                Recorded Symptoms
              </span>
              <ul className="space-y-1">
                {selectedMemory.symptoms.map((sym, idx) => (
                  <li key={idx} className="text-zinc-300 flex items-start gap-2">
                    <span className="text-emerald-400 font-bold">•</span>
                    <span>{sym}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Previous Proven Resolution */}
            <div className="bg-[#0D0E14] p-3.5 rounded-lg border border-emerald-500/30 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Proven Remediation Playbook
                </span>
                <span className="text-zinc-400 font-mono">MTTR: {selectedMemory.timeToResolveMinutes} minutes</span>
              </div>
              <p className="text-white font-medium text-xs">
                {selectedMemory.resolutionSummary}
              </p>
              <div className="text-zinc-400 pt-1 text-[11px]">
                <strong className="text-zinc-300">Playbook:</strong> {selectedMemory.remediationAction}
              </div>
            </div>

            {/* Human Reviewer & Continuous Learning */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#0D0E14] p-3 rounded-lg border border-white/[0.08]">
                <span className="text-zinc-500 block">Reviewer & Sign-Off</span>
                <span className="text-white font-medium">{selectedMemory.humanReviewer}</span>
              </div>
              <div className="bg-[#0D0E14] p-3 rounded-lg border border-white/[0.08]">
                <span className="text-zinc-500 block">Model That Executed</span>
                <span className="text-white font-medium">{selectedMemory.modelUsed}</span>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-blue-950/20 border border-blue-500/30 text-zinc-300 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-400" />
                <span>Continuous Learning: This playbook has been promoted to SLM fine-tuning datasets.</span>
              </div>
              <span className="text-blue-400 font-bold">5/5 Quality</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
