import React from 'react';

export const LiveIncidentMockup: React.FC = () => {
  return (
    <div
      id="dashboard-preview-mockup-frame"
      className="w-full max-w-[880px] mx-auto bg-[#07080D] rounded-t-2xl border-t border-x border-white/[0.1] p-1.5 relative shadow-2xl overflow-hidden"
    >
      <div className="bg-[#0D0E14] w-full h-full rounded-t-xl flex overflow-hidden">
        {/* Left Mini Sidebar */}
        <aside className="w-9 sm:w-14 border-r border-white/[0.07] flex flex-col items-center py-4 gap-4 sm:gap-5 bg-[#0F111A] shrink-0">
          <div className="w-6 h-6 rounded-md bg-[#006CFF]/15 border border-[#006CFF]/35 flex items-center justify-center">
            <div className="w-2 h-2 rounded-full bg-[#006CFF]" />
          </div>
          <div className="w-6 h-6 rounded-md bg-white/[0.04]" />
          <div className="w-6 h-6 rounded-md bg-white/[0.04]" />
          <div className="w-6 h-6 rounded-md bg-white/[0.04]" />
        </aside>

        {/* Main Dashboard Content */}
        <section className="flex-1 p-4 sm:p-6 overflow-hidden min-w-0">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3 mb-4 sm:mb-5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <h3 className="text-xs sm:text-sm font-semibold text-white truncate">
                Infrastructure Status: <span className="text-emerald-400 font-medium">Healthy</span>
              </h3>
            </div>
            <div className="text-xs text-zinc-400 font-mono tabular-nums shrink-0 pl-4 sm:pl-0">
              Last sync: 2m ago
            </div>
          </div>

          {/* 3 Metric Cards */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-4 sm:mb-5">
            <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-2.5 sm:p-3.5 overflow-hidden">
              <div className="text-xs text-zinc-400 mb-1 font-medium truncate" title="Fleet Health Score">
                <span>Health</span>
              </div>
              <div className="text-sm sm:text-lg font-semibold text-white tabular-nums flex items-baseline truncate">
                99.98<span className="text-emerald-400 text-xs ml-0.5 font-medium">%</span>
              </div>
            </div>

            <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-2.5 sm:p-3.5 overflow-hidden">
              <div className="text-xs text-zinc-400 mb-1 font-medium truncate" title="Autoremediated Incidents">
                <span className="hidden sm:inline">Autoremediated</span>
                <span className="sm:hidden">Healed</span>
              </div>
              <div className="text-sm sm:text-lg font-semibold text-white tabular-nums flex items-baseline truncate">
                1,242<span className="text-blue-400 text-xs ml-1 font-medium">ops</span>
              </div>
            </div>

            <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-2.5 sm:p-3.5 overflow-hidden">
              <div className="text-xs text-zinc-400 mb-1 font-medium truncate" title="Active Fleet Alerts">
                <span>Active Alerts</span>
              </div>
              <div className="text-sm sm:text-lg font-semibold text-amber-400 tabular-nums truncate">
                02
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="bg-[#07080D] border border-white/[0.08] rounded-xl overflow-x-auto no-scrollbar">
            <table className="w-full min-w-[440px] text-left text-xs">
              <thead className="bg-[#0F111A] text-zinc-400 border-b border-white/[0.07]">
                <tr>
                  <th className="px-3.5 sm:px-4 py-2.5 font-medium whitespace-nowrap">Incident</th>
                  <th className="px-3.5 sm:px-4 py-2.5 font-medium whitespace-nowrap">Target</th>
                  <th className="px-3.5 sm:px-4 py-2.5 font-medium whitespace-nowrap">Status</th>
                  <th className="px-3.5 sm:px-4 py-2.5 font-medium whitespace-nowrap">Action Taken</th>
                </tr>
              </thead>
              <tbody className="text-zinc-300 divide-y divide-white/[0.06]">
                <tr className="hover:bg-white/[0.02] transition-colors">
                  <td className="px-3.5 sm:px-4 py-2.5 font-medium text-white whitespace-nowrap">Redis OOM Warning</td>
                  <td className="px-3.5 sm:px-4 py-2.5 font-mono text-zinc-400 whitespace-nowrap">cache-prod-01</td>
                  <td className="px-3.5 sm:px-4 py-2.5 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      Healed
                    </span>
                  </td>
                  <td className="px-3.5 sm:px-4 py-2.5 text-zinc-400 whitespace-nowrap">Cluster Rescale</td>
                </tr>
                <tr className="hover:bg-white/[0.02] transition-colors">
                  <td className="px-3.5 sm:px-4 py-2.5 font-medium text-white whitespace-nowrap">API Latency Spike</td>
                  <td className="px-3.5 sm:px-4 py-2.5 font-mono text-zinc-400 whitespace-nowrap">gateway-us-east</td>
                  <td className="px-3.5 sm:px-4 py-2.5 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                      Optimizing
                    </span>
                  </td>
                  <td className="px-3.5 sm:px-4 py-2.5 text-zinc-400 whitespace-nowrap">Traffic Reroute</td>
                </tr>
                <tr className="hover:bg-white/[0.02] transition-colors">
                  <td className="px-3.5 sm:px-4 py-2.5 font-medium text-white whitespace-nowrap">SSL Cert Expiring</td>
                  <td className="px-3.5 sm:px-4 py-2.5 font-mono text-zinc-400 whitespace-nowrap">healix.ai</td>
                  <td className="px-3.5 sm:px-4 py-2.5 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      Healed
                    </span>
                  </td>
                  <td className="px-3.5 sm:px-4 py-2.5 text-zinc-400 whitespace-nowrap">Auto-renewed</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Swipe indicator hint for mobile viewports */}
          <div className="sm:hidden flex items-center justify-end gap-1 mt-2 text-xs text-zinc-500">
            <span>Swipe table horizontally</span> &rarr;
          </div>
        </section>
      </div>
    </div>
  );
};

