import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, FileCheck, FileText, Hash, ShieldCheck, X } from 'lucide-react';
import {
  SignedIncidentEvidenceBundle,
  downloadEvidenceBundleHtml,
  downloadEvidenceBundleJson,
} from '../../lib/evidencePack';
import { copyToClipboard } from '../../lib/clipboard';

interface EvidencePackModalProps {
  bundle: SignedIncidentEvidenceBundle | null;
  onClose: () => void;
}

export const EvidencePackModal: React.FC<EvidencePackModalProps> = ({ bundle, onClose }) => {
  const [copiedHash, setCopiedHash] = useState(false);

  useEffect(() => {
    if (!bundle) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [bundle, onClose]);

  if (!bundle) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="evidence-pack-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#07080D] border border-white/[0.12] rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl text-zinc-100">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-cyan-400 font-mono">
              <FileCheck className="w-4 h-4" />
              <span>{bundle.bundleId}</span>
              <span className="text-zinc-600">·</span>
              <span className="text-emerald-400">SHA-256 Sealed</span>
            </div>
            <h2 id="evidence-pack-modal-title" className="text-lg font-semibold text-white">
              Regulator &amp; Board Incident Evidence Pack
            </h2>
            <p className="text-xs text-zinc-400">
              {bundle.tenantName} · {bundle.incidentId} — {bundle.incidentTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close evidence pack modal"
            className="p-1.5 rounded-lg bg-[#0D0E14] text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cryptographic Hash Proof */}
        <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/[0.08] space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-medium text-zinc-300 flex items-center gap-1.5">
              <Hash className="w-3.5 h-3.5 text-cyan-400" />
              <span>Cryptographic Merkle Root Proof</span>
            </span>
            <button
              type="button"
              onClick={() => {
                void copyToClipboard(bundle.merkleRootSha256);
                setCopiedHash(true);
                setTimeout(() => setCopiedHash(false), 2000);
              }}
              className="px-2.5 py-1 rounded-md bg-[#07080D] hover:bg-white/[0.08] border border-white/[0.1] text-zinc-300 flex items-center gap-1 cursor-pointer"
            >
              {copiedHash ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copiedHash ? 'Copied' : 'Copy SHA-256'}</span>
            </button>
          </div>
          <div className="font-mono text-[11px] text-emerald-400 break-all bg-[#05060A] p-2.5 rounded-lg border border-white/[0.06]">
            {bundle.merkleRootSha256}
          </div>
          <div className="font-mono text-[11px] text-zinc-400">
            Parent Block: {bundle.parentBlockHash} · Verified MTTR: {bundle.mttrSeconds}s
          </div>
        </div>

        {/* RBAC Approval Chain */}
        <div className="space-y-2 text-xs">
          <h3 className="font-semibold text-zinc-200">RBAC Authorization &amp; Remediation Proof</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {bundle.approvalChain.map((entry, idx) => (
              <div key={idx} className="p-3 rounded-lg bg-[#0D0E14] border border-white/[0.08] space-y-1">
                <div className="font-medium text-white">{entry.actor}</div>
                <div className="text-[11px] font-mono text-sky-400">Role: {entry.role}</div>
                <div className="text-zinc-400">{entry.decision}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Telemetry Recovery Proof */}
        <div className="space-y-2 text-xs">
          <h3 className="font-semibold text-zinc-200">Pre vs Post Telemetry Proof</h3>
          <div className="overflow-x-auto rounded-lg border border-white/[0.08]">
            <table className="w-full text-left font-mono text-[11px]">
              <thead className="bg-[#0D0E14] text-zinc-400 border-b border-white/[0.08]">
                <tr>
                  <th className="p-2.5 whitespace-nowrap">Metric</th>
                  <th className="p-2.5 text-rose-400 whitespace-nowrap">Pre-Remediation</th>
                  <th className="p-2.5 text-emerald-400 whitespace-nowrap">Post-Remediation</th>
                  <th className="p-2.5 whitespace-nowrap">SLA Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {bundle.telemetryProof.map((m, idx) => (
                  <tr key={idx}>
                    <td className="p-2.5 text-zinc-200 font-sans">{m.metric}</td>
                    <td className="p-2.5 text-rose-400">{m.before}</td>
                    <td className="p-2.5 text-emerald-400">{m.after}</td>
                    <td className="p-2.5 text-zinc-400">{m.threshold}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Compliance Mapping */}
        <div className="space-y-2 text-xs">
          <h3 className="font-semibold text-zinc-200 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Mapped Regulatory Controls</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {bundle.controlsSatisfied.map((ctrl, idx) => (
              <div key={idx} className="p-3 rounded-lg bg-[#0D0E14] border border-white/[0.08] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{ctrl.framework}</span>
                  <span className="text-[11px] font-mono text-emerald-400">{ctrl.controlId}</span>
                </div>
                <p className="text-zinc-400">{ctrl.requirement}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Export Actions */}
        <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => downloadEvidenceBundleJson(bundle)}
            className="h-9 px-3.5 rounded-lg bg-[#0D0E14] hover:bg-white/[0.08] border border-white/[0.12] text-zinc-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-sky-400" />
            <span>Download JSON Bundle</span>
          </button>
          <button
            type="button"
            onClick={() => downloadEvidenceBundleHtml(bundle)}
            className="h-9 px-4 rounded-lg bg-[#006CFF] hover:bg-[#2563EB] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Download Auditor HTML Report</span>
          </button>
        </div>
      </div>
    </div>
  );
};
