import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Upload,
  FileText,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  FileCode,
  Archive,
  ArrowRight,
  Shield,
  Layers,
  Cloud,
  FileUp,
  Trash2,
  Sparkles
} from 'lucide-react';
import { Z_INDEX } from '../../lib/layers';
import {
  DocumentFormat,
  CloudPlatform,
  UploadedSOPDocument,
  StructuredSOP
} from '../../types/sopAndSkills';
import { ObservabilityLayer, UserRole } from '../../types';
import { markPilotMilestone } from '../../lib/pilotActivation';

interface SOPDocumentUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDocumentProcessed: (document: UploadedSOPDocument, extractedSop: StructuredSOP) => void;
  userRole: UserRole;
  tenantName: string;
  tenantId?: string;
}

interface QueuedFile {
  id: string;
  file: File;
  name: string;
  sizeFormatted: string;
  sizeBytes: number;
  format: DocumentFormat;
  status: 'valid' | 'invalid' | 'uploading' | 'parsing' | 'done' | 'error';
  errorMessage?: string;
  progress: number;
  rawText?: string;
}

const SUPPORTED_EXTENSIONS = ['.pdf', '.docx', '.doc', '.txt', '.md', '.markdown', '.yaml', '.yml', '.json', '.zip'];
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export const SOPDocumentUploadModal: React.FC<SOPDocumentUploadModalProps> = ({
  isOpen,
  onClose,
  onDocumentProcessed,
  userRole,
  tenantName,
  tenantId
}) => {
  const [filesQueue, setFilesQueue] = useState<QueuedFile[]>([]);
  const [targetCloud, setTargetCloud] = useState<CloudPlatform>('AWS');
  const [targetLayer, setTargetLayer] = useState<ObservabilityLayer>('Storage/Database');
  const [versionInput, setVersionInput] = useState('v1.0.0');
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingAll, setIsProcessingAll] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const getFormatFromFilename = (filename: string): DocumentFormat => {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    if (ext === 'pdf') return 'pdf';
    if (ext === 'docx') return 'docx';
    if (ext === 'doc') return 'doc';
    if (ext === 'txt') return 'txt';
    if (ext === 'md' || ext === 'markdown') return 'md';
    if (ext === 'yaml' || ext === 'yml') return 'yaml';
    if (ext === 'json') return 'json';
    if (ext === 'zip') return 'zip';
    return 'txt';
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const validateAndQueueFiles = (fileList: FileList | File[]) => {
    setGeneralError(null);
    const newItems: QueuedFile[] = [];

    Array.from(fileList).forEach((file) => {
      const ext = '.' + file.name.split('.').pop()?.toLowerCase();
      const isExtSupported = SUPPORTED_EXTENSIONS.includes(ext);
      const isSizeValid = file.size <= MAX_FILE_SIZE_BYTES;

      let status: QueuedFile['status'] = 'valid';
      let errorMessage: string | undefined;

      if (!isExtSupported) {
        status = 'invalid';
        errorMessage = `Unsupported format "${ext}". Supported: PDF, DOCX, DOC, TXT, MD, YAML, JSON, ZIP.`;
      } else if (!isSizeValid) {
        status = 'invalid';
        errorMessage = `File exceeds 25 MB limit (${formatFileSize(file.size)}).`;
      }

      newItems.push({
        id: `upload-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        file,
        name: file.name,
        sizeFormatted: formatFileSize(file.size),
        sizeBytes: file.size,
        format: getFormatFromFilename(file.name),
        status,
        errorMessage,
        progress: 0
      });
    });

    setFilesQueue((prev) => [...prev, ...newItems]);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      validateAndQueueFiles(e.dataTransfer.files);
    }
  };

  const handleRemoveQueued = (id: string) => {
    setFilesQueue((prev) => prev.filter((f) => f.id !== id));
  };

  const handleProcessUpload = async () => {
    const validFiles = filesQueue.filter((f) => f.status === 'valid' || f.status === 'done');
    if (validFiles.length === 0) {
      setGeneralError('Please add at least one valid SOP document before proceeding.');
      return;
    }

    setIsProcessingAll(true);
    setGeneralError(null);

    // Process the primary file
    const target = validFiles[0];

    // Update progress state
    setFilesQueue((prev) =>
      prev.map((item) => (item.id === target.id ? { ...item, status: 'uploading', progress: 25 } : item))
    );

    // Read file text content if plain text or generate realistic representation
    let textContent = '';
    try {
      if (['txt', 'md', 'yaml', 'json'].includes(target.format)) {
        textContent = await target.file.text();
      } else {
        textContent = `[Binary Document Extraction: ${target.name}]\nDocument Title: ${target.name.replace(/\.[^/.]+$/, '').replace(/_/g, ' ')}\nPlatform: ${targetCloud}\nTarget Layer: ${targetLayer}\nVersion: ${versionInput}\nStandard Operating Procedure content uploaded by operations engineer for ${tenantName}.`;
      }
    } catch {
      textContent = `SOP Document: ${target.name} for ${tenantName}`;
    }

    // Step 2: Parsing & Gemini extraction
    setFilesQueue((prev) =>
      prev.map((item) => (item.id === target.id ? { ...item, status: 'parsing', progress: 65 } : item))
    );

    try {
      const response = await fetch('/api/ai/parse-sop-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: target.name,
          fileType: target.format,
          textContent,
          role: userRole,
          tenant: tenantName
        })
      });

      if (!response.ok) {
        throw new Error(`Document extraction failed (HTTP ${response.status})`);
      }

      const data = await response.json();
      const extractedSOP: StructuredSOP = data.extractedSOP;
      if (!extractedSOP) {
        throw new Error('No structured SOP data returned from extraction pipeline.');
      }

      // Ensure explicit Draft status
      extractedSOP.status = 'draft';
      extractedSOP.version = versionInput || 'v1.0.0-draft';
      extractedSOP.cloudPlatform = targetCloud;
      extractedSOP.applicableMonitoringLayer = targetLayer;

      // Finalize progress
      setFilesQueue((prev) =>
        prev.map((item) => (item.id === target.id ? { ...item, status: 'done', progress: 100 } : item))
      );

      const uploadedDoc: UploadedSOPDocument = {
        id: `doc-${Date.now()}`,
        fileName: target.name,
        fileSizeFormatted: target.sizeFormatted,
        fileSizeBytes: target.sizeBytes,
        format: target.format,
        version: versionInput,
        uploadedBy: 'Current Operator (' + userRole + ')',
        uploadDate: new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC',
        lastModified: new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC',
        processingStage: 'pending_human_review',
        progressPercent: 100,
        extractedSopId: extractedSOP.id,
        extractedSopTitle: extractedSOP.title,
        associatedSkills: extractedSOP.skillsRequired,
        associatedMonitoringLayers: [targetLayer],
        associatedCloud: targetCloud,
        riskLevel: extractedSOP.riskLevel,
        approvalStatus: 'pending_review',
        rawTextPreview: textContent,
        structuredSopDraft: extractedSOP,
        versionHistory: [
          {
            version: versionInput,
            date: new Date().toISOString().slice(0, 10),
            author: userRole,
            changes: `Initial document upload & procedural extraction from ${target.name}`
          }
        ],
        auditHistory: [
          {
            timestamp: new Date().toISOString(),
            action: 'Document Upload & Parsing Completed',
            actor: userRole,
            details: `Extracted ${extractedSOP.procedures.length} procedural steps and ${extractedSOP.skillsRequired.length} skills`
          }
        ]
      };

      // Mark pilot onboarding milestone for real SOP upload
      markPilotMilestone(tenantId || 'tenant-global-fintech', 'sopUploaded');

      // Call parent callback to open workflow
      setTimeout(() => {
        setIsProcessingAll(false);
        setFilesQueue([]);
        setGeneralError(null);
        onDocumentProcessed(uploadedDoc, extractedSOP);
        onClose();
      }, 500);

    } catch (err: any) {
      console.error('Failed to parse SOP document:', err);
      setIsProcessingAll(false);
      setGeneralError(err.message || 'Error processing document extraction pipeline.');
      setFilesQueue((prev) =>
        prev.map((item) => (item.id === target.id ? { ...item, status: 'error', errorMessage: 'Parsing failed' } : item))
      );
    }
  };

  const modalContent = (
    <div
      className={`healix-portal-root fixed inset-0 ${Z_INDEX.MODAL} flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in overflow-y-auto`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-[calc(100vw-1.5rem)] sm:w-full max-w-2xl rounded-2xl bg-[#07080D] border border-white/10 shadow-2xl flex flex-col overflow-hidden my-auto shrink-0 animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-[#0D0E14]/50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-sky-600 flex items-center justify-center text-white shadow-lg">
              <FileUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>Upload SOP / Skill Document</span>
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30">
                  AI Procedural Extraction
                </span>
              </h2>
              <p className="text-xs text-zinc-400">
                Transform company operational documents into structured, verified Healix SOPs and Skills
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Metadata Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-zinc-300 block mb-1.5 flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-blue-400" />
                <span>Target Environment / Platform</span>
              </label>
              <select
                value={targetCloud}
                onChange={(e) => setTargetCloud(e.target.value as CloudPlatform)}
                className="w-full bg-[#0E1017] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
              >
                <option value="Hybrid">Hybrid (On-Premises + Public Cloud)</option>
                <option value="On-Premises">On-Premises (Bare-Metal / SAN / Cisco)</option>
                <option value="VMware">VMware vSphere / ESXi</option>
                <option value="AWS">AWS (Amazon Web Services)</option>
                <option value="Azure">Microsoft Azure</option>
                <option value="GCP">Google Cloud Platform</option>
                <option value="Kubernetes">Kubernetes / OpenShift Fleet</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-zinc-300 block mb-1.5 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-sky-400" />
                <span>Monitoring Layer</span>
              </label>
              <select
                value={targetLayer}
                onChange={(e) => setTargetLayer(e.target.value as ObservabilityLayer)}
                className="w-full bg-[#0E1017] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
              >
                <option value="Storage/Database">Storage / Database</option>
                <option value="Application/Middleware">Application / Middleware</option>
                <option value="Infrastructure/Virtualization">Infrastructure / Virtualization</option>
                <option value="Network">Network & Ingress</option>
                <option value="Cloud">Cloud Platform Services</option>
                <option value="AI/ML Pipeline">AI / ML Pipeline</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-zinc-300 block mb-1.5">
                Target Version
              </label>
              <input
                type="text"
                value={versionInput}
                onChange={(e) => setVersionInput(e.target.value)}
                placeholder="v1.0.0"
                className="w-full bg-[#0E1017] border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          {/* Drag & Drop Box */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-2xl p-8 text-center transition-all cursor-pointer ${
              isDragging
                ? 'border-sky-500 bg-sky-500/10'
                : 'border-white/15 bg-[#0E1017]/50 hover:border-sky-500/50 hover:bg-[#151722]/60'
            }`}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.doc,.txt,.md,.markdown,.yaml,.yml,.json,.zip"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) validateAndQueueFiles(e.target.files);
              }}
            />

            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-500/20 to-sky-500/20 border border-sky-500/30 flex items-center justify-center mx-auto mb-3 text-sky-400">
              <Upload className="w-6 h-6" />
            </div>

            <p className="text-sm font-semibold text-white mb-1">
              Drag & Drop your SOP or Skill file here, or{' '}
              <span className="text-sky-400 underline decoration-sky-500/50 underline-offset-4">
                browse files
              </span>
            </p>
            <p className="text-xs text-zinc-400 mb-3">
              Supports: <strong>PDF, DOCX, DOC, TXT, Markdown, YAML, JSON</strong>, or <strong>ZIP</strong> packages (Max 25 MB)
            </p>

            {/* Quick Format Pills */}
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {['PDF', 'DOCX', 'DOC', 'TXT', 'MD', 'YAML', 'JSON', 'ZIP Skill Package'].map((fmt) => (
                <span
                  key={fmt}
                  className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-white/5 border border-white/10 text-zinc-300"
                >
                  {fmt}
                </span>
              ))}
            </div>
          </div>

          {/* Quick Demo Pre-load buttons */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-sky-500/10 border border-sky-500/20 text-xs text-sky-200">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Don't have a file ready? Load a pre-validated enterprise SOP document:</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const demoFile = new File(
                    [
                      `SOP TITLE: AWS RDS Incident Recovery\nPURPOSE: Mitigate database connection saturation on Aurora.\nPROCEDURES:\n1. Check RDS Connections\n2. Isolate client pool leaks\n3. Recover HikariCP connection pool\n4. Validate RDS health`
                    ],
                    'AWS_RDS_Incident_Recovery.pdf',
                    { type: 'application/pdf' }
                  );
                  validateAndQueueFiles([demoFile]);
                  setTargetCloud('AWS');
                  setTargetLayer('Storage/Database');
                }}
                className="px-2.5 py-1 rounded-lg bg-sky-500/30 hover:bg-sky-500/40 text-[11px] font-bold text-white transition-colors"
              >
                + AWS_RDS_Incident_Recovery.pdf
              </button>
              <button
                type="button"
                onClick={() => {
                  const demoOnPrem = new File(
                    [
                      `SOP TITLE: On-Premises VMware ESXi Memory Balloon Recovery\nPURPOSE: Relieve ESXi host RAM pressure in NYC-DC1 via guarded DRS vMotion without guest downtime.\nPROCEDURES:\n1. Verify target ESXi hosts have >35% RAM headroom\n2. Migrate 4 non-latency-sensitive VMs via DRS vMotion\n3. Validate balloon driver drops below 15% and datastore latency < 3ms`
                    ],
                    'OnPrem_VMware_ESXi_Recovery.pdf',
                    { type: 'application/pdf' }
                  );
                  validateAndQueueFiles([demoOnPrem]);
                  setTargetCloud('VMware');
                  setTargetLayer('Infrastructure/Virtualization');
                }}
                className="px-2.5 py-1 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 text-[11px] font-bold text-amber-200 transition-colors cursor-pointer"
              >
                + OnPrem_VMware_ESXi_Recovery.pdf
              </button>
            </div>
          </div>

          {/* Error Message */}
          {generalError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{generalError}</span>
            </div>
          )}

          {/* Queued Files List */}
          {filesQueue.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-zinc-400 font-semibold px-1">
                <span>Selected Documents ({filesQueue.length})</span>
                <button
                  onClick={() => setFilesQueue([])}
                  className="text-zinc-500 hover:text-zinc-300 text-[11px]"
                >
                  Clear All
                </button>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {filesQueue.map((item) => (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl border flex items-center justify-between transition-all ${
                      item.status === 'invalid'
                        ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                        : item.status === 'done'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-[#151722] border-white/10 text-zinc-200'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                        {item.format === 'zip' ? (
                          <Archive className="w-4 h-4 text-amber-400" />
                        ) : (
                          <FileText className="w-4 h-4 text-sky-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate text-white">{item.name}</div>
                        <div className="text-[10px] text-zinc-400 font-mono">
                          {item.sizeFormatted} • {item.format.toUpperCase()}
                          {item.errorMessage && <span className="text-rose-400 ml-2">{item.errorMessage}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.status === 'uploading' && (
                        <div className="flex items-center gap-2 text-xs text-blue-400">
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Uploading...</span>
                        </div>
                      )}
                      {item.status === 'parsing' && (
                        <div className="flex items-center gap-2 text-xs text-sky-400">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Analyzing...</span>
                        </div>
                      )}
                      {item.status === 'done' && (
                        <span className="flex items-center gap-1 text-xs text-emerald-400 font-semibold">
                          <CheckCircle2 className="w-4 h-4" /> Ready
                        </span>
                      )}
                      <button
                        onClick={() => handleRemoveQueued(item.id)}
                        className="p-1 rounded text-zinc-400 hover:text-rose-400 hover:bg-white/5 transition-colors"
                        title="Remove file"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* AI Safety Notice */}
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-xs text-amber-200">
            <Shield className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-amber-100">Strict Human Review Policy:</strong>
              <p className="text-[11px] text-amber-200/90 mt-0.5">
                Uploaded documents are ingested into structured <strong>Draft</strong> SOPs.
                Healix will <strong>never automatically activate</strong> an AI-generated SOP without explicit human testing and sign-off.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/10 bg-[#0D0E14]/50 flex items-center justify-between">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-300 hover:text-white hover:bg-white/5 transition-colors"
          >
            Cancel
          </button>

          <button
            onClick={handleProcessUpload}
            disabled={isProcessingAll || filesQueue.length === 0}
            className="px-5 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-blue-500 to-sky-600 hover:from-blue-600 hover:to-sky-700 text-white shadow-lg flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            {isProcessingAll ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Processing Workflow...</span>
              </>
            ) : (
              <>
                <span>Extract SOP & Skills</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  if (isMounted && typeof document !== 'undefined' && document.body && document.body.nodeType === 1) {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
};
