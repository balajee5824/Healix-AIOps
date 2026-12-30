import React, { useState, useEffect } from 'react';
import { copyToClipboard } from '../../lib/clipboard';
import { createPortal } from 'react-dom';
import {
  X,
  FileText,
  Cpu,
  Layers,
  Cloud,
  CheckCircle2,
  Clock,
  History,
  Shield,
  ArrowRight,
  Sparkles,
  ExternalLink,
  Code,
  Download,
  Check
} from 'lucide-react';
import { Z_INDEX } from '../../lib/layers';
import { UploadedSOPDocument, StructuredSOP } from '../../types/sopAndSkills';
import { UserRole } from '../../types';
import { ChatMarkdown } from '../chat/ChatMarkdown';

interface SOPDocumentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  document: UploadedSOPDocument;
  sop: StructuredSOP;
  userRole: UserRole;
  onApprove?: () => void;
}

export const SOPDocumentViewerModal: React.FC<SOPDocumentViewerModalProps> = ({
  isOpen,
  onClose,
  document,
  sop,
  userRole,
  onApprove
}) => {
  const [activeSideTab, setActiveSideTab] = useState<'source' | 'extracted' | 'skills' | 'history'>('extracted');
  const [sourceViewMode, setSourceViewMode] = useState<'formatted' | 'raw'>('formatted');
  const [isCopied, setIsCopied] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Close on Escape key and prevent background scroll
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopySOP = () => {
    void copyToClipboard(JSON.stringify(sop, null, 2));
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const handleDownloadSource = () => {
    const content = document.rawTextPreview || `${sop.title}\n\n${sop.purpose}`;
    const ext = document.format === 'md' ? 'md' : document.format === 'yaml' ? 'yaml' : document.format === 'json' ? 'json' : 'txt';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = window.document.createElement('a');
    link.href = url;
    link.download = document.fileName.includes('.') ? document.fileName : `${document.fileName}.${ext}`;
    window.document.body.appendChild(link);
    link.click();
    window.document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const modalContent = (
    <div
      id="sop-document-viewer-modal-backdrop"
      className={`healix-portal-root fixed inset-0 ${Z_INDEX.MODAL} flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/85 backdrop-blur-md animate-in fade-in overflow-y-auto`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-[calc(100vw-1rem)] sm:w-[calc(100vw-2.5rem)] max-w-6xl h-[90vh] max-h-[92vh] rounded-2xl bg-[#10121D] border border-white/10 shadow-2xl flex flex-col overflow-hidden my-auto shrink-0 animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Bar */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-white/10 flex items-center justify-between bg-[#151826] gap-3 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-sky-600/30 border border-sky-500/40 flex items-center justify-center text-sky-300 shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h2 className="text-xs sm:text-sm font-bold text-white truncate max-w-[200px] sm:max-w-md">
                  {document.fileName}
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 border border-white/10 text-zinc-300 shrink-0">
                  {document.version}
                </span>
                <span
                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0 ${
                    sop.status === 'active' || sop.status === 'approved'
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {sop.status}
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-zinc-400 truncate">
                Uploaded by {document.uploadedBy} • {document.uploadDate}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadSource}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg text-xs bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 flex items-center gap-1.5 transition-colors cursor-pointer"
              aria-label="Download source document"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>

            <button
              type="button"
              onClick={handleCopySOP}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg text-xs bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 flex items-center gap-1.5 transition-colors cursor-pointer"
              aria-label="Copy extracted SOP JSON"
            >
              {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Code className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isCopied ? 'Copied JSON' : 'Export JSON'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              title="Close viewer"
              aria-label="Close document viewer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Metadata Strip */}
        <div className="px-4 sm:px-6 py-2.5 bg-[#0D0E14] border-b border-white/5 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-300 shrink-0">
          <div className="flex flex-wrap items-center gap-3 sm:gap-5 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <Cloud className="w-3.5 h-3.5 text-blue-400" />
              <span className="text-zinc-500">Cloud:</span>
              <span className="font-semibold text-white">{sop.cloudPlatform}</span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Layers className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-zinc-500">Layer:</span>
              <span className="font-semibold text-white">{sop.applicableMonitoringLayer}</span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Shield className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-zinc-500">Risk:</span>
              <span className="font-semibold uppercase text-amber-300">{sop.riskLevel}</span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Cpu className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-zinc-500">Skills:</span>
              <span className="font-semibold text-white">{sop.skillsRequired.length} Linked</span>
            </div>
          </div>

          <div className="text-[10px] sm:text-[11px] text-zinc-500 font-mono shrink-0">
            SHA256: e8f9...31c2 • Size: {document.fileSizeFormatted}
          </div>
        </div>

        {/* Side-by-Side Content Area */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-white/10 overflow-hidden min-h-0">
          {/* Left Panel: Source Document Preview */}
          <div className="flex flex-col h-full bg-[#0A0C13] overflow-hidden min-w-0 min-h-0">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-b border-white/5 flex items-center justify-between bg-[#0F111B] shrink-0 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300 truncate">
                  Source Document ({document.format.toUpperCase()})
                </h3>
              </div>
              <div className="flex items-center gap-1 bg-[#07080D] p-0.5 rounded-lg border border-white/10 shrink-0">
                <button
                  type="button"
                  onClick={() => setSourceViewMode('formatted')}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                    sourceViewMode === 'formatted' ? 'bg-sky-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Preview
                </button>
                <button
                  type="button"
                  onClick={() => setSourceViewMode('raw')}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                    sourceViewMode === 'raw' ? 'bg-sky-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Raw
                </button>
              </div>
            </div>

            <div className="flex-1 p-4 sm:p-5 overflow-y-auto selection:bg-sky-500/30">
              {sourceViewMode === 'formatted' ? (
                <div className="text-xs text-zinc-200 leading-relaxed">
                  <ChatMarkdown
                    content={document.rawTextPreview || `### ${sop.title}\n\nNo inline preview available for this document.`}
                  />
                </div>
              ) : (
                <pre className="font-mono text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap break-words">
                  {document.rawTextPreview || 'No preview available for this document.'}
                </pre>
              )}
            </div>

            <div className="p-2.5 sm:p-3 border-t border-white/5 bg-[#0F111B] text-[10px] sm:text-[11px] text-zinc-500 flex items-center justify-between gap-2 shrink-0">
              <span className="truncate">{document.fileName}</span>
              <span className="shrink-0">Preserved for audit</span>
            </div>
          </div>

          {/* Right Panel: Healix Extracted SOP */}
          <div className="flex flex-col h-full bg-[#10121D] overflow-hidden min-w-0 min-h-0">
            <div className="px-4 sm:px-5 py-2.5 border-b border-white/5 flex items-center justify-between bg-[#151826] gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-white truncate">
                  Healix Extracted SOP
                </h3>
              </div>

              {/* View Switcher */}
              <div className="flex items-center gap-1 bg-[#0A0C13] p-1 rounded-lg border border-white/5 shrink-0">
                {[
                  { id: 'extracted', label: 'Procedures' },
                  { id: 'skills', label: 'Skills' },
                  { id: 'history', label: 'Audit Trail' }
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setActiveSideTab(t.id as any)}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-all ${
                      activeSideTab === t.id
                        ? 'bg-sky-600 text-white shadow'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Extracted Details Scroll Area */}
            <div className="flex-1 p-5 overflow-y-auto space-y-4">
              {activeSideTab === 'extracted' && (
                <>
                  <div className="p-3.5 rounded-xl bg-[#151826] border border-white/5 space-y-1.5">
                    <span className="text-[10px] uppercase font-bold text-zinc-400">Purpose</span>
                    <p className="text-xs text-zinc-200">{sop.purpose}</p>
                  </div>

                  <div className="space-y-3">
                    <span className="text-[10px] uppercase font-bold text-zinc-400 block">
                      Extracted Procedural Steps ({sop.procedures.length})
                    </span>

                    {sop.procedures.map((p) => (
                      <div
                        key={p.stepNumber}
                        className="p-3.5 rounded-xl bg-[#0B0D14] border border-white/10 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded-md bg-sky-600 text-white text-[11px] font-bold flex items-center justify-center">
                              {p.stepNumber}
                            </span>
                            <span className="text-xs font-bold text-white">{p.title}</span>
                          </div>
                          {p.skillRequired && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                              Skill: {p.skillRequired}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-zinc-300">{p.action}</p>

                        {p.commandSnippet && (
                          <div className="p-2 rounded bg-black/40 font-mono text-[11px] text-emerald-300 overflow-x-auto">
                            {p.commandSnippet}
                          </div>
                        )}

                        <div className="text-[11px] text-zinc-400">
                          <span className="text-zinc-500">Expected: </span>
                          {p.expectedOutput}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Safety & Rollback summary */}
                  <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 space-y-1 text-xs">
                    <span className="font-bold text-rose-300 block">Rollback Safeguard:</span>
                    <p className="text-rose-200/90 text-[11px]">{sop.rollbackProcedure}</p>
                  </div>
                </>
              )}

              {activeSideTab === 'skills' && (
                <div className="space-y-3">
                  <p className="text-xs text-zinc-400">
                    Healix has mapped the procedural commands in this SOP to Claude-style modular execution Skills.
                  </p>
                  {sop.skillsRequired.map((skill, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-[#151826] border border-white/10 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center">
                          <Cpu className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-white">{skill}</h4>
                          <span className="text-[10px] text-zinc-500 font-mono">
                            Connector: aws-rds-connector • Risk: {sop.riskLevel}
                          </span>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        Agent Ready
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {activeSideTab === 'history' && (
                <div className="space-y-4">
                  <div>
                    <h4 className="text-xs font-bold uppercase text-zinc-400 mb-2">Version History</h4>
                    <div className="space-y-2">
                      {document.versionHistory.map((v, i) => (
                        <div key={i} className="p-3 rounded-lg bg-[#0B0D14] border border-white/5 text-xs">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-bold font-mono text-sky-300">{v.version}</span>
                            <span className="text-zinc-500 text-[11px]">{v.date}</span>
                          </div>
                          <p className="text-zinc-300 text-[11px]">{v.changes}</p>
                          <span className="text-zinc-500 text-[10px] mt-1 block">Author: {v.author}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold uppercase text-zinc-400 mb-2">Audit Log</h4>
                    <div className="space-y-2">
                      {document.auditHistory.map((a, i) => (
                        <div key={i} className="p-2.5 rounded-lg bg-[#0D0E14] border border-white/5 text-[11px] space-y-0.5">
                          <div className="flex items-center justify-between text-zinc-400">
                            <span className="font-semibold text-zinc-200">{a.action}</span>
                            <span className="text-zinc-500 font-mono">{a.timestamp.slice(0, 16)}</span>
                          </div>
                          <p className="text-zinc-400">{a.details}</p>
                          <span className="text-zinc-500 text-[10px]">Actor: {a.actor}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Approval Footer */}
            <div className="p-3.5 border-t border-white/10 bg-[#151826] flex items-center justify-between">
              <span className="text-xs text-zinc-400">
                Current Status:{' '}
                <strong className="text-white capitalize">{sop.status.replace('_', ' ')}</strong>
              </span>

              {sop.status !== 'active' && onApprove && (
                <button
                  onClick={onApprove}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg flex items-center gap-1.5 transition-all"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Approve & Promote SOP</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (isMounted && typeof document !== 'undefined' && document.body && document.body.nodeType === 1) {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
};
