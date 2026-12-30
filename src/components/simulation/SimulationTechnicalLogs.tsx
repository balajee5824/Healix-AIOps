import React, { useState } from 'react';
import { copyToClipboard } from '../../lib/clipboard';
import { Terminal, Copy, Check, Filter, Search, ArrowDown } from 'lucide-react';

interface SimulationTechnicalLogsProps {
  logs: string[];
}

export const SimulationTechnicalLogs: React.FC<SimulationTechnicalLogsProps> = ({ logs }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('ALL');
  const [copied, setCopied] = useState(false);

  const TAGS = [
    'ALL',
    'detection-agent',
    'investigation-agent',
    'correlation-agent',
    'root-cause-agent',
    'sop-agent',
    'policy-agent',
    'remediation-agent',
    'skill-runner',
    'synthetic-cloud',
    'verification-agent',
    'learning-agent'
  ];

  const filteredLogs = logs.filter((line) => {
    const matchesSearch = line.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesTag = selectedTag === 'ALL' || line.includes(selectedTag);
    return matchesSearch && matchesTag;
  });

  const handleCopyLogs = () => {
    void copyToClipboard(logs.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getTagColor = (line: string) => {
    if (line.includes('[remediation-agent]')) return 'text-emerald-400';
    if (line.includes('[skill-runner]')) return 'text-amber-400';
    if (line.includes('[policy-agent]')) return 'text-sky-400';
    if (line.includes('[verification-agent]')) return 'text-cyan-400';
    if (line.includes('[synthetic-cloud]')) return 'text-blue-400';
    if (line.includes('[detection-agent]')) return 'text-rose-400';
    if (line.includes('[investigation-agent]')) return 'text-blue-400';
    return 'text-zinc-300';
  };

  return (
    <div id="simulation-technical-logs" className="w-full bg-[#0B0A12] border border-white/10 rounded-2xl p-4 sm:p-5 shadow-2xl font-mono text-xs">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3 mb-3">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-emerald-400" />
          <span className="font-bold text-white uppercase tracking-wider">
            Technical Remediation Stream
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] bg-white/5 text-zinc-400 border border-white/5">
            {filteredLogs.length} entries
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder="Search telemetry & logs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-zinc-200 placeholder-zinc-500 text-xs focus:outline-none focus:border-sky-500"
            />
          </div>

          {/* Copy Button */}
          <button
            onClick={handleCopyLogs}
            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 border border-white/10 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy All'}</span>
          </button>
        </div>
      </div>

      {/* Tag Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-3 text-[10px]">
        {TAGS.map((t) => (
          <button
            key={t}
            onClick={() => setSelectedTag(t)}
            className={`px-2.5 py-1 rounded-md border whitespace-nowrap cursor-pointer transition-colors ${
              selectedTag === t
                ? 'bg-sky-500/20 text-sky-200 border-sky-500/40 font-bold'
                : 'bg-white/5 text-zinc-400 border-white/5 hover:text-white'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Console Display */}
      <div className="p-4 rounded-xl bg-black/80 border border-white/5 h-[340px] overflow-y-auto space-y-1 select-text">
        {filteredLogs.length === 0 ? (
          <div className="text-zinc-600 text-center py-12">No logs matching filter criteria</div>
        ) : (
          filteredLogs.map((line, idx) => (
            <div key={idx} className={`leading-relaxed hover:bg-white/5 px-1 rounded ${getTagColor(line)}`}>
              {line}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
