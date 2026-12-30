import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  GitBranch,
  GitPullRequest,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { copyToClipboard } from '../../lib/clipboard';
import { markPilotMilestone } from '../../lib/pilotActivation';

export interface GeneratedFixPR {
  prTitle: string;
  branchName: string;
  repository: string;
  targetFile: string;
  summary: string;
  diffPatch: string;
  validationCommands: string[];
  rollbackSteps: string[];
  estimatedRiskReduction: string;
  source?: string;
}

interface FixPRGeneratorModalProps {
  isOpen: boolean;
  incidentId: string;
  tenantId?: string;
  isLoading: boolean;
  prData: GeneratedFixPR | null;
  onClose: () => void;
  onSendToImmuneGate?: (pr: GeneratedFixPR) => void;
}

export const FixPRGeneratorModal: React.FC<FixPRGeneratorModalProps> = ({
  isOpen,
  incidentId,
  tenantId = 'tenant-global-fintech',
  isLoading,
  prData,
  onClose,
  onSendToImmuneGate,
}) => {
  const [copiedDiff, setCopiedDiff] = useState(false);
  const [stagedInGate, setStagedInGate] = useState(false);
  const [showGithubForm, setShowGithubForm] = useState(false);
  const [ghRepo, setGhRepo] = useState('');
  const [ghBaseBranch, setGhBaseBranch] = useState('main');
  const [ghToken, setGhToken] = useState('');
  const [isCreatingPr, setIsCreatingPr] = useState(false);
  const [ghError, setGhError] = useState<string | null>(null);
  const [createdPr, setCreatedPr] = useState<{
    prNumber: number;
    prUrl: string;
    branchName: string;
    patchFilePath: string;
  } | null>(null);

  useEffect(() => {
    setCopiedDiff(false);
    setStagedInGate(false);
    setGhError(null);
    setCreatedPr(null);
    setGhToken('');
    if (prData?.repository && /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(prData.repository)) {
      setGhRepo(prData.repository);
    }
  }, [incidentId, prData?.branchName, prData?.repository]);

  useEffect(() => {
    if (!isOpen) {
      setGhToken('');
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCreateLiveGithubPr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prData) return;
    setGhError(null);

    const repoTrimmed = ghRepo.trim();
    if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repoTrimmed)) {
      setGhError('Enter repository as owner/repo (for example: my-org/infra-k8s).');
      return;
    }

    setIsCreatingPr(true);
    try {
      const resp = await fetch('/api/integrations/github/create-pr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repository: repoTrimmed,
          baseBranch: ghBaseBranch.trim() || 'main',
          branchName: prData.branchName,
          prTitle: prData.prTitle,
          summary: prData.summary,
          targetFile: prData.targetFile,
          diffPatch: prData.diffPatch,
          incidentId,
          ...(ghToken.trim() ? { githubToken: ghToken.trim() } : {}),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setGhError(data?.error || `GitHub PR creation failed (HTTP ${resp.status}).`);
        return;
      }
      setCreatedPr({
        prNumber: data.prNumber,
        prUrl: data.prUrl,
        branchName: data.branchName,
        patchFilePath: data.patchFilePath,
      });
      setGhToken('');
      markPilotMilestone(tenantId, 'outboundConnected');
    } catch (err: any) {
      setGhError(err?.message || 'Unable to reach /api/integrations/github/create-pr.');
    } finally {
      setIsCreatingPr(false);
    }
  };

  const handleDownloadPatch = () => {
    if (!prData) return;
    const content = `# ${prData.prTitle}\n# Branch: ${prData.branchName}\n# Target: ${prData.targetFile}\n\n${prData.diffPatch}\n`;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${incidentId.toLowerCase()}-preventive-fix.patch`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fix-pr-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#07080D] border border-white/[0.12] rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl text-zinc-100">
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-sky-400 font-mono">
              <GitPullRequest className="w-4 h-4" />
              <span>Closed-Loop Incident-to-Fix PR · {incidentId}</span>
            </div>
            <h2 id="fix-pr-modal-title" className="text-lg font-semibold text-white">
              {isLoading ? 'Synthesizing Preventive Infrastructure Patch...' : prData?.prTitle || 'Preventive Pull Request'}
            </h2>
            {prData && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 font-mono">
                <GitBranch className="w-3.5 h-3.5 text-emerald-400" />
                <span>{prData.repository}</span>
                <span>·</span>
                <span className="text-sky-300">{prData.branchName}</span>
                <span>·</span>
                <span className="text-emerald-400">{prData.estimatedRiskReduction}</span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close fix PR modal"
            className="p-1.5 rounded-lg bg-[#0D0E14] text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-xs text-zinc-400">
            <Sparkles className="w-6 h-6 text-sky-400 animate-pulse" />
            <span>Generating Kubernetes / Terraform root-cause patch with rollback validation...</span>
          </div>
        ) : prData ? (
          <>
            <p className="text-xs text-zinc-300 leading-relaxed bg-[#0D0E14] border border-white/[0.08] rounded-xl p-3.5">
              {prData.summary}
            </p>

            {/* Unified Git Diff */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono text-zinc-300">{prData.targetFile}</span>
                <button
                  type="button"
                  onClick={() => {
                    void copyToClipboard(prData.diffPatch);
                    setCopiedDiff(true);
                    setTimeout(() => setCopiedDiff(false), 2000);
                  }}
                  className="px-2.5 py-1 rounded-md bg-[#0D0E14] hover:bg-white/[0.08] border border-white/[0.1] text-zinc-300 flex items-center gap-1 cursor-pointer"
                >
                  {copiedDiff ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedDiff ? 'Copied Diff' : 'Copy Diff'}</span>
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-[#05060A] border border-white/[0.08] font-mono text-[11px] overflow-x-auto leading-relaxed">
                {prData.diffPatch.split('\n').map((line, i) => (
                  <div
                    key={i}
                    className={
                      line.startsWith('+') && !line.startsWith('+++')
                        ? 'text-emerald-300 bg-emerald-500/[0.08] px-1'
                        : line.startsWith('-') && !line.startsWith('---')
                        ? 'text-rose-300 bg-rose-500/[0.08] px-1'
                        : line.startsWith('@@')
                        ? 'text-sky-400'
                        : 'text-zinc-400'
                    }
                  >
                    {line}
                  </div>
                ))}
              </pre>
            </div>

            {/* Validation & Rollback */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#0D0E14] border border-white/[0.08] space-y-2">
                <div className="font-semibold text-zinc-200 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-sky-400" />
                  <span>CI Validation Commands</span>
                </div>
                <ul className="space-y-1 font-mono text-[11px] text-sky-300">
                  {prData.validationCommands.map((cmd, idx) => (
                    <li key={idx} className="break-all">$ {cmd}</li>
                  ))}
                </ul>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0D0E14] border border-white/[0.08] space-y-2">
                <div className="font-semibold text-zinc-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Rollback Plan</span>
                </div>
                <ul className="space-y-1 text-zinc-400 list-disc pl-4">
                  {prData.rollbackSteps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Live GitHub Pull Request Panel */}
            {showGithubForm && (
              <form
                onSubmit={(e) => void handleCreateLiveGithubPr(e)}
                className="p-4 rounded-xl bg-[#0D0E14] border border-sky-400/25 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <GitPullRequest className="w-4 h-4 text-sky-400" />
                    <span>Open Live GitHub Pull Request</span>
                  </div>
                  <span className="text-[11px] text-zinc-400 flex items-center gap-1">
                    <Lock className="w-3 h-3 text-emerald-400" />
                    <span>Token is never stored</span>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2 space-y-1">
                    <label htmlFor="fix-pr-gh-repo" className="text-[11px] text-zinc-400">
                      GitHub Repository (owner/repo)
                    </label>
                    <input
                      id="fix-pr-gh-repo"
                      type="text"
                      value={ghRepo}
                      onChange={(e) => setGhRepo(e.target.value)}
                      placeholder="my-org/platform-infra"
                      className="w-full h-9 rounded-lg bg-[#07080D] border border-white/[0.1] focus:border-sky-400/60 px-3 text-xs font-mono text-zinc-100 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="fix-pr-gh-base" className="text-[11px] text-zinc-400">
                      Base Branch
                    </label>
                    <input
                      id="fix-pr-gh-base"
                      type="text"
                      value={ghBaseBranch}
                      onChange={(e) => setGhBaseBranch(e.target.value)}
                      placeholder="main"
                      className="w-full h-9 rounded-lg bg-[#07080D] border border-white/[0.1] focus:border-sky-400/60 px-3 text-xs font-mono text-zinc-100 outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="fix-pr-gh-token" className="text-[11px] text-zinc-400">
                    GitHub Fine-Grained Token (Contents + Pull Requests write — optional if server GITHUB_TOKEN is set)
                  </label>
                  <input
                    id="fix-pr-gh-token"
                    type="password"
                    autoComplete="off"
                    value={ghToken}
                    onChange={(e) => setGhToken(e.target.value)}
                    placeholder="github_pat_..."
                    className="w-full h-9 rounded-lg bg-[#07080D] border border-white/[0.1] focus:border-sky-400/60 px-3 text-xs font-mono text-zinc-100 outline-none"
                  />
                </div>

                {ghError && (
                  <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 flex items-start gap-2 text-[11px]">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{ghError}</span>
                  </div>
                )}

                {createdPr && (
                  <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 space-y-1.5 text-[11px]">
                    <div className="font-semibold flex items-center gap-1.5 text-emerald-300">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Opened Pull Request #{createdPr.prNumber} on branch {createdPr.branchName}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {createdPr.prUrl && (
                        <a
                          href={createdPr.prUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-white font-medium"
                        >
                          <span>View PR on GitHub</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <span className="font-mono text-zinc-400">Artifact: {createdPr.patchFilePath}</span>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGithubForm(false)}
                    className="h-8 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    id="btn-submit-live-github-pr"
                    disabled={isCreatingPr}
                    className="h-8 px-3.5 rounded-lg bg-white hover:bg-zinc-200 text-black text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isCreatingPr ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Opening PR…</span>
                      </>
                    ) : (
                      <>
                        <GitPullRequest className="w-3.5 h-3.5" />
                        <span>Create Live GitHub PR</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* Footer */}
            <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                id="btn-toggle-live-github-pr"
                onClick={() => setShowGithubForm((prev) => !prev)}
                className="h-9 px-3.5 rounded-lg bg-[#0D0E14] hover:bg-white/[0.08] border border-sky-400/35 text-sky-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <GitBranch className="w-3.5 h-3.5 text-sky-400" />
                <span>{showGithubForm ? 'Hide GitHub PR Form' : 'Open Live GitHub PR'}</span>
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadPatch}
                  className="h-9 px-3.5 rounded-lg bg-[#0D0E14] hover:bg-white/[0.08] border border-white/[0.12] text-zinc-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-sky-400" />
                  <span>Download .patch</span>
                </button>

                {onSendToImmuneGate && (
                  <button
                    type="button"
                    disabled={stagedInGate}
                    onClick={() => {
                      onSendToImmuneGate(prData);
                      setStagedInGate(true);
                    }}
                    className="h-9 px-4 rounded-lg bg-[#006CFF] hover:bg-[#2563EB] disabled:bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {stagedInGate ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Staged in Pre-Deploy Immune Gate</span>
                      </>
                    ) : (
                      <>
                        <GitPullRequest className="w-3.5 h-3.5" />
                        <span>Stage in Pre-Deploy Immune Gate</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};
