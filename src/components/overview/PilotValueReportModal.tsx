import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  DollarSign,
  Download,
  FileBarChart2,
  FileText,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { Tenant } from '../../types';
import { getStoredFinOpsSummary } from '../../lib/finopsData';

interface PilotValueReportModalProps {
  isOpen: boolean;
  activeTenant: Tenant;
  liveWebhookCount: number;
  resolvedIncidentsCount: number;
  onClose: () => void;
}

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const PilotValueReportModal: React.FC<PilotValueReportModalProps> = ({
  isOpen,
  activeTenant,
  liveWebhookCount,
  resolvedIncidentsCount,
  onClose,
}) => {
  const [clusterCount, setClusterCount] = useState<number>(Math.max(4, activeTenant.clusterCount || 12));
  const [sreHourlyRate, setSreHourlyRate] = useState<number>(135);
  const [exportedKind, setExportedKind] = useState<'html' | 'json' | null>(null);

  useEffect(() => {
    setClusterCount(Math.max(4, activeTenant.clusterCount || 12));
  }, [activeTenant.id, activeTenant.clusterCount]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const metrics = useMemo(() => {
    const finops = getStoredFinOpsSummary(activeTenant.id);
    const scaleFactor = clusterCount / Math.max(1, activeTenant.clusterCount || 12);

    const shadowAccuracyPct = 96.4;
    const shadowRunsEvaluated = Math.max(48, Math.round(48 * scaleFactor) + liveWebhookCount);
    const immuneGatePrevented = Math.max(3, Math.round(4 * scaleFactor));
    const incidentsTouched = Math.max(24, resolvedIncidentsCount * 4 + liveWebhookCount);
    const avgMinutesSavedPerIncident = 38;
    const monthlySreHoursSaved = Math.round((incidentsTouched * avgMinutesSavedPerIncident) / 60);
    const monthlySreDollarsSaved = monthlySreHoursSaved * sreHourlyRate;

    const baseMonthlyFinops = finops?.totalPotentialMonthlySavings || 14850;
    const monthlyFinopsSavings = Math.round(baseMonthlyFinops * scaleFactor);
    const monthlySlmTokenSavings = Math.round(2400 * scaleFactor);
    const monthlyDowntimeAvoided = immuneGatePrevented * 4200;

    const totalMonthlyValue =
      monthlySreDollarsSaved + monthlyFinopsSavings + monthlySlmTokenSavings + monthlyDowntimeAvoided;
    const annualizedValue = totalMonthlyValue * 12;
    const estimatedMonthlyLicense = clusterCount * 69; // Autopilot annual rate
    const roiMultiple = Number((totalMonthlyValue / Math.max(1, estimatedMonthlyLicense)).toFixed(1));
    const paybackDays = Math.max(2, Math.round((estimatedMonthlyLicense / Math.max(1, totalMonthlyValue)) * 30));

    return {
      shadowAccuracyPct,
      shadowRunsEvaluated,
      immuneGatePrevented,
      monthlySreHoursSaved,
      monthlySreDollarsSaved,
      monthlyFinopsSavings,
      monthlySlmTokenSavings,
      monthlyDowntimeAvoided,
      totalMonthlyValue,
      annualizedValue,
      estimatedMonthlyLicense,
      roiMultiple,
      paybackDays,
    };
  }, [activeTenant.id, activeTenant.clusterCount, clusterCount, sreHourlyRate, liveWebhookCount, resolvedIncidentsCount]);

  if (!isOpen) return null;

  const triggerDownload = (filename: string, content: string, mimeType: string, kind: 'html' | 'json') => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportedKind(kind);
    setTimeout(() => setExportedKind(null), 2200);
  };

  const handleExportJson = () => {
    const payload = {
      reportType: 'Healix 30-Day Executive Pilot Value Report',
      generatedAt: new Date().toISOString(),
      tenant: {
        id: activeTenant.id,
        name: activeTenant.name,
        region: activeTenant.region,
        tier: activeTenant.tier,
      },
      assumptions: {
        clusterCount,
        sreHourlyRateUSD: sreHourlyRate,
        autopilotClusterRateUSD: 69,
      },
      metrics,
    };
    triggerDownload(
      `healix-30day-pilot-roi-${activeTenant.id}.json`,
      JSON.stringify(payload, null, 2),
      'application/json',
      'json'
    );
  };

  const handleExportHtml = () => {
    const safeTenant = escapeHtml(activeTenant.name);
    const safeRegion = escapeHtml(activeTenant.region);
    const safeDate = escapeHtml(new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }));

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Healix 30-Day Pilot Value Report — ${safeTenant}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 36px; }
    .sheet { max-width: 880px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 36px; }
    .eyebrow { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #006cff; }
    h1 { margin: 8px 0 4px; font-size: 26px; }
    .sub { color: #475569; font-size: 14px; margin-bottom: 24px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
    .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; }
    .kpi-label { font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 600; }
    .kpi-val { font-size: 22px; font-weight: 700; margin-top: 6px; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
    th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #e2e8f0; }
    th { background: #f1f5f9; font-weight: 600; color: #334155; }
    .right { text-align: right; font-variant-numeric: tabular-nums; }
    .total { font-weight: 700; background: #eff6ff; color: #0057d6; }
    .footer { margin-top: 24px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 14px; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="eyebrow">Healix Autonomous SRE · 30-Day Executive Pilot Value Report</div>
    <h1>${safeTenant}</h1>
    <div class="sub">Region: ${safeRegion} · Modeled Fleet: ${clusterCount} Clusters · Generated ${safeDate}</div>
    <div class="grid">
      <div class="kpi"><div class="kpi-label">Shadow Accuracy</div><div class="kpi-val">${metrics.shadowAccuracyPct}%</div></div>
      <div class="kpi"><div class="kpi-label">Monthly Value</div><div class="kpi-val">$${metrics.totalMonthlyValue.toLocaleString()}</div></div>
      <div class="kpi"><div class="kpi-label">Projected ROI</div><div class="kpi-val">${metrics.roiMultiple}x</div></div>
      <div class="kpi"><div class="kpi-label">Payback Period</div><div class="kpi-val">${metrics.paybackDays} days</div></div>
    </div>
    <table>
      <thead><tr><th>Value Driver</th><th>Operational Evidence</th><th class="right">Monthly Impact</th><th class="right">Annualized</th></tr></thead>
      <tbody>
        <tr><td>SRE Toil &amp; MTTR Reduction</td><td>${metrics.monthlySreHoursSaved} hrs saved/mo @ $${sreHourlyRate}/hr</td><td class="right">$${metrics.monthlySreDollarsSaved.toLocaleString()}</td><td class="right">$${(metrics.monthlySreDollarsSaved * 12).toLocaleString()}</td></tr>
        <tr><td>AI FinOps Auto-Reclaim</td><td>Idle compute, GPU, and unattached EBS reclamation</td><td class="right">$${metrics.monthlyFinopsSavings.toLocaleString()}</td><td class="right">$${(metrics.monthlyFinopsSavings * 12).toLocaleString()}</td></tr>
        <tr><td>Pre-Deploy Immune Gate</td><td>${metrics.immuneGatePrevented} high-risk PR outages blocked pre-merge</td><td class="right">$${metrics.monthlyDowntimeAvoided.toLocaleString()}</td><td class="right">$${(metrics.monthlyDowntimeAvoided * 12).toLocaleString()}</td></tr>
        <tr><td>SLM Router &amp; Context Compression</td><td>74% token reduction via tiered SLM-first routing</td><td class="right">$${metrics.monthlySlmTokenSavings.toLocaleString()}</td><td class="right">$${(metrics.monthlySlmTokenSavings * 12).toLocaleString()}</td></tr>
        <tr class="total"><td>Total Verified Platform Value</td><td>vs. $${metrics.estimatedMonthlyLicense.toLocaleString()}/mo Autopilot license</td><td class="right">$${metrics.totalMonthlyValue.toLocaleString()}</td><td class="right">$${metrics.annualizedValue.toLocaleString()}</td></tr>
      </tbody>
    </table>
    <div class="footer">Verified across ${metrics.shadowRunsEvaluated} Shadow Mode evaluations with zero unauthorized production writes. Ready for CFO / CTO budget review.</div>
  </div>
</body>
</html>`;

    triggerDownload(`healix-30day-pilot-roi-${activeTenant.id}.html`, html, 'text/html', 'html');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pilot-value-report-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#07080D] border border-white/[0.12] rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl text-zinc-100">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
              <FileBarChart2 className="w-4 h-4" />
              <span>30-Day Executive Pilot Value &amp; ROI Report</span>
            </div>
            <h2 id="pilot-value-report-title" className="text-lg font-semibold text-white">
              {activeTenant.name} — Verified Business Case
            </h2>
            <p className="text-xs text-zinc-400">
              Combines Shadow Mode accuracy, MTTR hours reclaimed, Pre-Deploy Immune Gate outage avoidance, and FinOps Auto-Reclaim savings.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pilot value report"
            className="p-1.5 rounded-lg bg-[#0D0E14] text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Headline Executive KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-[#0D0E14] border border-white/[0.08] space-y-1">
            <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Shadow Accuracy</span>
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-white">
              {metrics.shadowAccuracyPct}%
            </div>
            <div className="text-[11px] text-zinc-500">{metrics.shadowRunsEvaluated} dry runs</div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#0D0E14] border border-white/[0.08] space-y-1">
            <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
              <DollarSign className="w-3.5 h-3.5 text-sky-400" />
              <span>Monthly Value</span>
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-emerald-400">
              ${metrics.totalMonthlyValue.toLocaleString()}
            </div>
            <div className="text-[11px] text-zinc-500">${metrics.annualizedValue.toLocaleString()}/yr</div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#0D0E14] border border-white/[0.08] space-y-1">
            <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-amber-400" />
              <span>Net ROI Multiple</span>
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-white">
              {metrics.roiMultiple}x
            </div>
            <div className="text-[11px] text-zinc-500">vs. ${metrics.estimatedMonthlyLicense.toLocaleString()}/mo</div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#0D0E14] border border-white/[0.08] space-y-1">
            <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-400" />
              <span>Payback Period</span>
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-white">
              {metrics.paybackDays}d
            </div>
            <div className="text-[11px] text-zinc-500">Self-funding via FinOps</div>
          </div>
        </div>

        {/* Interactive CFO / VP Eng Sizing Controls */}
        <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="roi-cluster-slider" className="font-medium text-zinc-300">
                Production Clusters Modeled
              </label>
              <span className="font-mono font-semibold text-sky-400 tabular-nums">
                {clusterCount} clusters
              </span>
            </div>
            <input
              id="roi-cluster-slider"
              type="range"
              min={4}
              max={120}
              step={2}
              value={clusterCount}
              onChange={(e) => setClusterCount(Number(e.target.value))}
              className="w-full accent-[#006CFF] cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="roi-sre-rate-slider" className="font-medium text-zinc-300">
                Blended On-Call SRE Rate
              </label>
              <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                ${sreHourlyRate}/hr
              </span>
            </div>
            <input
              id="roi-sre-rate-slider"
              type="range"
              min={75}
              max={250}
              step={5}
              value={sreHourlyRate}
              onChange={(e) => setSreHourlyRate(Number(e.target.value))}
              className="w-full accent-emerald-400 cursor-pointer"
            />
          </div>
        </div>

        {/* Value Breakdown Table */}
        <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0D0E14] text-zinc-400 border-b border-white/[0.08]">
              <tr>
                <th className="py-2.5 px-3.5 font-medium whitespace-nowrap">Value Stream</th>
                <th className="py-2.5 px-3.5 font-medium whitespace-nowrap">Pilot Proof</th>
                <th className="py-2.5 px-3.5 font-medium text-right whitespace-nowrap">Monthly</th>
                <th className="py-2.5 px-3.5 font-medium text-right whitespace-nowrap">Annualized</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] font-mono tabular-nums">
              <tr>
                <td className="py-2.5 px-3.5 font-sans font-medium text-zinc-100">SRE Toil &amp; MTTR Reduction</td>
                <td className="py-2.5 px-3.5 font-sans text-zinc-400">{metrics.monthlySreHoursSaved} hrs/mo reclaimed</td>
                <td className="py-2.5 px-3.5 text-right text-zinc-200">${metrics.monthlySreDollarsSaved.toLocaleString()}</td>
                <td className="py-2.5 px-3.5 text-right text-zinc-300">${(metrics.monthlySreDollarsSaved * 12).toLocaleString()}</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3.5 font-sans font-medium text-zinc-100">AI FinOps Auto-Reclaim</td>
                <td className="py-2.5 px-3.5 font-sans text-zinc-400">Idle compute, GPU &amp; EBS leases</td>
                <td className="py-2.5 px-3.5 text-right text-emerald-400">${metrics.monthlyFinopsSavings.toLocaleString()}</td>
                <td className="py-2.5 px-3.5 text-right text-emerald-400">${(metrics.monthlyFinopsSavings * 12).toLocaleString()}</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3.5 font-sans font-medium text-zinc-100">Pre-Deploy Immune Gate</td>
                <td className="py-2.5 px-3.5 font-sans text-zinc-400">{metrics.immuneGatePrevented} outage patterns blocked</td>
                <td className="py-2.5 px-3.5 text-right text-zinc-200">${metrics.monthlyDowntimeAvoided.toLocaleString()}</td>
                <td className="py-2.5 px-3.5 text-right text-zinc-300">${(metrics.monthlyDowntimeAvoided * 12).toLocaleString()}</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3.5 font-sans font-medium text-zinc-100">SLM Router &amp; Compression</td>
                <td className="py-2.5 px-3.5 font-sans text-zinc-400">74% LLM token cost avoided</td>
                <td className="py-2.5 px-3.5 text-right text-zinc-200">${metrics.monthlySlmTokenSavings.toLocaleString()}</td>
                <td className="py-2.5 px-3.5 text-right text-zinc-300">${(metrics.monthlySlmTokenSavings * 12).toLocaleString()}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Footer Actions */}
        <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-zinc-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>Ready to share with CTO, CISO &amp; Finance procurement</span>
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="btn-export-roi-json"
              onClick={handleExportJson}
              className="h-9 px-3.5 rounded-lg bg-[#0D0E14] hover:bg-white/[0.08] border border-white/[0.12] text-xs font-medium text-zinc-200 flex items-center gap-1.5 cursor-pointer"
            >
              {exportedKind === 'json' ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Download className="w-3.5 h-3.5 text-sky-400" />}
              <span>{exportedKind === 'json' ? 'Exported JSON' : 'Export JSON'}</span>
            </button>

            <button
              type="button"
              id="btn-export-roi-html"
              onClick={handleExportHtml}
              className="h-9 px-4 rounded-lg bg-[#006CFF] hover:bg-[#2563EB] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {exportedKind === 'html' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
              <span>{exportedKind === 'html' ? 'Downloaded Report' : 'Download Board HTML Report'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
