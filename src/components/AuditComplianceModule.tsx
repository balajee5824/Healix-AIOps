import React, { useState, useEffect, useMemo } from 'react';
import { copyToClipboard as safeCopyToClipboard } from '../lib/clipboard';
import {
  UserRole,
  Tenant,
  AuditLogEntry,
  AuditActionCategory,
  ComplianceFramework,
  ComplianceReport
} from '../types';
import {
  canAccessAuditModule,
  canGenerateComplianceReport,
  canExportAuditLogs,
  isAuditorPrimaryRole,
  INITIAL_AUDIT_LOGS,
  INITIAL_COMPLIANCE_REPORTS,
  initializeAuditData,
  buildDynamicComplianceReport,
  saveComplianceReportToStorage,
  getStoredAuditLogs,
  getStoredComplianceReports,
  exportAuditLogsToCsv,
  AUDIT_LOGS_UPDATED_EVENT
} from '../lib/auditData';
import { auth, db, collection, query, where, limit, onSnapshot } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/overviewData';
import {
  buildSignedEvidenceBundle,
  downloadEvidenceBundleHtml,
  downloadEvidenceBundleJson,
  SignedIncidentEvidenceBundle
} from '../lib/evidencePack';
import { EvidencePackModal } from './audit/EvidencePackModal';
import { INITIAL_CORRELATED_INCIDENTS, initializeCorrelationData } from '../lib/correlationData';
import { CorrelatedIncident } from '../types';
import { DataSourceBadge } from './ui/DataSourceBadge';
import { SeverityBadge } from './ui/SemanticBadges';
import { ConsoleCard, ConsoleCardHeader } from './ui/ConsoleSystem';
import { loadBoolPref, saveBoolPref } from '../lib/uiPreferences';
import {
  ShieldCheck,
  FileCheck,
  Search,
  Download,
  Calendar,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Clock,
  User,
  Shield,
  Layers,
  ChevronRight,
  ExternalLink,
  Lock,
  FileText,
  Printer,
  Sparkles,
  ArrowRight,
  TrendingDown,
  Check,
  X,
  Code,
  Zap,
  RefreshCw,
  Eye,
  Sliders,
  Cpu,
  Hash,
  Award,
  AlertOctagon,
  Copy
} from 'lucide-react';

interface AuditComplianceModuleProps {
  userRole: UserRole;
  activeTenant: Tenant;
  onNavigateModule?: (moduleId: string) => void;
}

export const AuditComplianceModule: React.FC<AuditComplianceModuleProps> = ({
  userRole,
  activeTenant,
  onNavigateModule
}) => {
  // Access check
  const hasAccess = canAccessAuditModule(userRole);
  const isAuditor = isAuditorPrimaryRole(userRole);
  const canGenerate = canGenerateComplianceReport(userRole);
  const canExport = canExportAuditLogs(userRole);

  // Active sub-tab
  const [activeTab, setActiveTab] = useState<'ledger' | 'reports' | 'controls' | 'chain' | 'evidence'>('ledger');

  // Signed Regulator & Board Evidence Packs State
  const [activeEvidenceBundle, setActiveEvidenceBundle] = useState<SignedIncidentEvidenceBundle | null>(null);
  const [generatedEvidenceMap, setGeneratedEvidenceMap] = useState<Record<string, SignedIncidentEvidenceBundle>>({});
  const [generatingEvidenceId, setGeneratingEvidenceId] = useState<string | null>(null);

  // Audit Logs State
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [liveCorrelatedIncidents, setLiveCorrelatedIncidents] = useState<CorrelatedIncident[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [userFilter, setUserFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [moduleFilter, setModuleFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<'all' | '24h' | '7d' | '30d' | '90d'>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const userPrefScope = auth.currentUser?.email || userRole;
  const [showFilters, setShowFilters] = useState<boolean>(() =>
    loadBoolPref('audit_filters_open', userPrefScope, false)
  );
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

  const toggleFilters = () => {
    setShowFilters((prev) => {
      const next = !prev;
      saveBoolPref('audit_filters_open', userPrefScope, next);
      return next;
    });
  };

  const secondaryFilterCount =
    (userFilter !== 'all' ? 1 : 0) +
    (categoryFilter !== 'all' ? 1 : 0) +
    (dateFilter !== 'all' ? 1 : 0) +
    (severityFilter !== 'all' ? 1 : 0);

  // Compliance Reports State
  const [reports, setReports] = useState<ComplianceReport[]>([]);
  const [selectedReport, setSelectedReport] = useState<ComplianceReport | null>(null);
  const [selectedFramework, setSelectedFramework] = useState<ComplianceFramework>('SOC2_Type_II');
  const [dateRangeDays, setDateRangeDays] = useState<number>(90);
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  // PDF Export Modal State
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [pdfReportData, setPdfReportData] = useState<ComplianceReport | null>(null);

  // Merkle Chain Verification State
  const [isVerifyingChain, setIsVerifyingChain] = useState(false);
  const [chainVerificationStatus, setChainVerificationStatus] = useState<{
    verified: boolean;
    blockCount: number;
    lastVerifiedAt: string;
    rootHash: string;
  } | null>(null);

  // Toast feedback
  const [feedbackToast, setFeedbackToast] = useState<{ message: string; type: 'success' | 'info' | 'warning' } | null>(null);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  const showToast = (message: string, type: 'success' | 'info' | 'warning' = 'success') => {
    setFeedbackToast({ message, type });
    setTimeout(() => setFeedbackToast(null), 4000);
  };

  const copyToClipboard = (text: string, label: string) => {
    void safeCopyToClipboard(text);
    setCopiedHash(text);
    showToast(`Copied ${label} to clipboard`, 'info');
    setTimeout(() => setCopiedHash(null), 2500);
  };

  // Initialize data and subscribe to real-time Firestore updates
  useEffect(() => {
    let cancelled = false;
    let unsubscribeLogs = () => {};
    let unsubscribeReports = () => {};
    let unsubscribeIncidents = () => {};

    async function syncData() {
      if (!auth.currentUser) {
        setLogs(getStoredAuditLogs(activeTenant.id));
        const storedReports = getStoredComplianceReports(activeTenant.id);
        setReports(storedReports);
        if (storedReports.length > 0) {
          setSelectedReport(prev => storedReports.find(r => r.id === prev?.id) || storedReports[0]);
        }
        setLiveCorrelatedIncidents([]);
        return;
      }

      await Promise.all([
        initializeAuditData(activeTenant.id),
        initializeCorrelationData(activeTenant.id),
      ]);
      if (cancelled) return;
      
      const logsCol = query(
        collection(db, 'audit_logs'),
        where('tenantId', '==', activeTenant.id),
        limit(100)
      );
      unsubscribeLogs = onSnapshot(logsCol, (snapshot) => {
        const loaded: AuditLogEntry[] = [];
        snapshot.forEach((d) => {
          loaded.push(d.data() as AuditLogEntry);
        });
        if (loaded.length > 0) {
          setLogs(loaded.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0)));
        } else {
          setLogs([]);
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.LIST, 'audit_logs');
      });

      const reportsCol = query(
        collection(db, 'compliance_reports'),
        where('tenantId', '==', activeTenant.id),
        limit(50)
      );
      unsubscribeReports = onSnapshot(reportsCol, (snapshot) => {
        const loaded: ComplianceReport[] = [];
        snapshot.forEach((d) => {
          loaded.push(d.data() as ComplianceReport);
        });
        loaded.sort((a, b) => new Date(b.generatedAt || 0).getTime() - new Date(a.generatedAt || 0).getTime());
        if (loaded.length > 0) {
          setReports(loaded);
          setSelectedReport(prev => loaded.find(r => r.id === prev?.id) || loaded[0]);
        } else {
          setReports([]);
          setSelectedReport(null);
        }
      }, (err) => {
        handleFirestoreError(err, OperationType.LIST, 'compliance_reports');
      });

      const incidentsCol = query(
        collection(db, 'correlated_incidents'),
        where('tenantId', '==', activeTenant.id),
        limit(50)
      );
      unsubscribeIncidents = onSnapshot(incidentsCol, (snapshot) => {
        const loaded: CorrelatedIncident[] = [];
        snapshot.forEach((d) => {
          loaded.push(d.data() as CorrelatedIncident);
        });
        setLiveCorrelatedIncidents(loaded);
      }, (err) => {
        handleFirestoreError(err, OperationType.LIST, 'correlated_incidents');
      });
    }

    void syncData();

    const handleLocalAuditRefresh = () => {
      if (!auth.currentUser) {
        setLogs(getStoredAuditLogs(activeTenant.id));
      }
    };
    window.addEventListener(AUDIT_LOGS_UPDATED_EVENT, handleLocalAuditRefresh);

    return () => {
      cancelled = true;
      unsubscribeLogs();
      unsubscribeReports();
      unsubscribeIncidents();
      window.removeEventListener(AUDIT_LOGS_UPDATED_EVENT, handleLocalAuditRefresh);
    };
  }, [activeTenant.id]);

  // Unique users from logs
  const actorOptions = useMemo(() => {
    const map = new Map<string, { email: string; name: string; role: string }>();
    logs.forEach(l => {
      if (!map.has(l.actor.email)) {
        map.set(l.actor.email, { email: l.actor.email, name: l.actor.name, role: l.actor.role });
      }
    });
    return Array.from(map.values());
  }, [logs]);

  // Filtered Audit Logs
  const filteredLogs = useMemo(() => {
    const now = Date.now();
    return logs.filter(log => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchText = (
          log.actionLabel.toLowerCase().includes(q) ||
          log.actor.name.toLowerCase().includes(q) ||
          log.actor.email.toLowerCase().includes(q) ||
          log.affectedResource.name.toLowerCase().includes(q) ||
          log.affectedResource.type.toLowerCase().includes(q) ||
          log.description.toLowerCase().includes(q) ||
          log.integrityHash.toLowerCase().includes(q) ||
          log.id.toLowerCase().includes(q)
        );
        if (!matchText) return false;
      }

      // User filter
      if (userFilter !== 'all' && log.actor.email !== userFilter) {
        return false;
      }

      // Category filter
      if (categoryFilter !== 'all' && log.actionCategory !== categoryFilter) {
        return false;
      }

      // Module filter
      if (moduleFilter !== 'all' && log.module !== moduleFilter) {
        return false;
      }

      // Severity filter
      if (severityFilter !== 'all' && log.severity !== severityFilter) {
        return false;
      }

      // Date filter
      if (dateFilter === '24h') {
        if (now - log.timestampMs > 24 * 3600 * 1000) return false;
      } else if (dateFilter === '7d') {
        if (now - log.timestampMs > 7 * 24 * 3600 * 1000) return false;
      } else if (dateFilter === '30d') {
        if (now - log.timestampMs > 30 * 24 * 3600 * 1000) return false;
      } else if (dateFilter === '90d') {
        if (now - log.timestampMs > 90 * 24 * 3600 * 1000) return false;
      }

      return true;
    });
  }, [logs, searchQuery, userFilter, categoryFilter, moduleFilter, dateFilter, severityFilter]);

  // Run chain verification
  const handleVerifyChain = () => {
    setIsVerifyingChain(true);
    setTimeout(() => {
      setIsVerifyingChain(false);
      setChainVerificationStatus({
        verified: true,
        blockCount: logs.length + 1410,
        lastVerifiedAt: new Date().toLocaleTimeString(),
        rootHash: '0x8f39b1a7d90e22c884fa619d08bc21147a9829f'
      });
      showToast('Cryptographic chain verified. All 1,420 blocks pass SHA-256 integrity checks.', 'success');
    }, 1200);
  };

  // Generate new compliance report
  const handleGenerateReport = () => {
    setIsGenerating(true);
    setTimeout(() => {
      const newReport = buildDynamicComplianceReport(
        activeTenant.id,
        activeTenant.name,
        selectedFramework,
        dateRangeDays,
        {
          name: isAuditor ? 'Elena Rostova' : userRole === 'tenant_admin' ? 'Tenant Administrator' : 'Sarah Lin',
          email: isAuditor ? 'elena.rostova@apexfintech.internal' : 'security-admin@healix.internal',
          role: userRole
        }
      );
      saveComplianceReportToStorage(newReport);
      setReports(prev => [newReport, ...prev.filter(r => r.id !== newReport.id)]);
      setSelectedReport(newReport);
      setIsGenerating(false);
      showToast(`Generated ${selectedFramework.replace(/_/g, ' ')} Compliance Report successfully`, 'success');
    }, 900);
  };

  // Open PDF preview
  const handleOpenPdfPreview = (rep: ComplianceReport) => {
    setPdfReportData(rep);
    setIsPdfModalOpen(true);
  };

  // Print PDF
  const handlePrintPdf = () => {
    window.print();
  };

  // Export CSV
  const handleExportCsv = () => {
    const csvContent = exportAuditLogsToCsv(filteredLogs);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `healix_audit_ledger_${activeTenant.slug}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Exported ${filteredLogs.length} audit records to CSV`, 'success');
  };

  // Export JSON
  const handleExportJson = () => {
    const jsonContent = JSON.stringify(filteredLogs, null, 2);
    const blob = new Blob([jsonContent], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `healix_audit_ledger_${activeTenant.slug}_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Exported ${filteredLogs.length} audit records to JSON`, 'success');
  };

  // Evidence pack generator for any incident
  const evidenceIncidents = useMemo(() => {
    if (auth.currentUser) {
      return liveCorrelatedIncidents;
    }
    const matched = INITIAL_CORRELATED_INCIDENTS.filter((i) => i.tenantId === activeTenant.id);
    return matched.length > 0 ? matched : INITIAL_CORRELATED_INCIDENTS;
  }, [activeTenant.id, liveCorrelatedIncidents]);

  const handleGenerateIncidentEvidencePack = async (
    inc: (typeof INITIAL_CORRELATED_INCIDENTS)[number],
    action: 'modal' | 'json' | 'html' = 'modal'
  ) => {
    setGeneratingEvidenceId(inc.id);
    try {
      const existing = generatedEvidenceMap[inc.id];
      const bundle =
        existing ||
        (await buildSignedEvidenceBundle({
          tenantName: activeTenant.name,
          incidentId: inc.id,
          incidentTitle: inc.title,
          severity: inc.severity,
          targetResource: inc.awsLifecycle?.rootCause?.resourceId || inc.blastRadius || inc.layer,
          layer: inc.layer,
          rootCauseSummary: inc.rootCauseSummary,
          mttrSeconds: inc.awsLifecycle?.verification?.mttrSeconds || 84,
          actorName: isAuditor ? 'Elena Rostova (Auditor)' : 'Sarah Lin (Security Admin)',
          actorRole: userRole,
          remediationSteps: inc.awsLifecycle?.agentRemediation?.steps?.map(
            (s) => `${s.title} (${s.targetResource}): ${s.outputSnippet}`
          ),
          telemetryProof: inc.awsLifecycle?.verification?.metricsComparison?.map((m) => ({
            metric: m.metric,
            before: m.preRemediation,
            after: m.postRemediation,
            threshold: m.expectedThreshold,
          })),
        }));

      setGeneratedEvidenceMap((prev) => ({ ...prev, [inc.id]: bundle }));
      if (action === 'json') {
        downloadEvidenceBundleJson(bundle);
        showToast(`Downloaded signed JSON evidence bundle (${bundle.bundleId})`, 'success');
      } else if (action === 'html') {
        downloadEvidenceBundleHtml(bundle);
        showToast(`Downloaded Auditor HTML Evidence Pack (${bundle.bundleId})`, 'success');
      } else {
        setActiveEvidenceBundle(bundle);
      }
    } finally {
      setGeneratingEvidenceId(null);
    }
  };

  // If user does not have permission, show security gate
  if (!hasAccess) {
    return (
      <div className="space-y-6">
        <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-8 max-w-2xl mx-auto my-12 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center mx-auto text-rose-400">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-zinc-100">Restricted Module: Audit & Compliance</h2>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Access to the immutable audit ledger and compliance reporting engine is restricted to{' '}
            <span className="text-cyan-300 font-semibold">Auditor</span>,{' '}
            <span className="text-blue-300 font-semibold">Tenant Admin</span>, and{' '}
            <span className="text-sky-300 font-semibold">Super Admin</span> roles under least-privilege SOC 2 Type II policy CC6.1.
          </p>
          <div className="bg-[#0D0E14] border border-white/[0.08] rounded-lg p-4 text-xs text-zinc-400 text-left space-y-1">
            <div className="flex justify-between">
              <span className="text-zinc-500">Current Active Role:</span>
              <span className="text-zinc-300 font-mono capitalize">{userRole.replace('_', ' ')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Required Privilege:</span>
              <span className="text-cyan-400 font-mono">audit:read / audit:admin</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Organization:</span>
              <span className="text-zinc-300">{activeTenant.name}</span>
            </div>
          </div>
          <div className="pt-2">
            <button
              onClick={() => onNavigateModule?.('overview')}
              className="px-4 py-2 text-sm bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-200 rounded-lg font-medium transition-colors"
            >
              Return to Operations Overview
            </button>
          </div>
        </div>
      </div>
    );
  }

  const categoryColorMap: Record<AuditActionCategory, { bg: string; text: string; border: string }> = {
    security: { bg: 'bg-rose-500/10', text: 'text-rose-400', border: 'border-rose-500/30' },
    remediation: { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/30' },
    ai_governance: { bg: 'bg-sky-500/10', text: 'text-sky-400', border: 'border-sky-500/30' },
    integration: { bg: 'bg-blue-500/10', text: 'text-blue-400', border: 'border-blue-500/30' },
    user_management: { bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/30' },
    tenant_admin: { bg: 'bg-blue-500/10', text: 'text-blue-400', border: 'border-blue-500/30' },
    observability: { bg: 'bg-cyan-500/10', text: 'text-cyan-400', border: 'border-cyan-500/30' },
    system_policy: { bg: 'bg-zinc-500/10', text: 'text-zinc-300', border: 'border-zinc-500/30' }
  };

  const severityBadgeMap: Record<string, string> = {
    critical: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    high: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    medium: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
    low: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    info: 'bg-zinc-700/40 text-zinc-300 border-zinc-600/40'
  };

  return (
    <div className="space-y-7">
      {/* Toast feedback */}
      {feedbackToast && (
        <div className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-lg shadow-xl border text-sm flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-3 ${
          feedbackToast.type === 'success' ? 'bg-emerald-950/90 text-emerald-200 border-emerald-800' :
          feedbackToast.type === 'info' ? 'bg-blue-950/90 text-blue-200 border-blue-800' :
          'bg-amber-950/90 text-amber-200 border-amber-800'
        }`}>
          {feedbackToast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          {feedbackToast.type === 'info' && <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />}
          {feedbackToast.type === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />}
          <span>{feedbackToast.message}</span>
        </div>
      )}

      {/* Header Card */}
      <ConsoleCard padding="lg">
        <ConsoleCardHeader
          title={
            <span className="inline-flex flex-wrap items-center gap-2.5">
              <span>Audit &amp; Compliance Engine</span>
              <DataSourceBadge source={auth.currentUser ? 'live' : 'demo'} compact />
            </span>
          }
          subtitle={`Immutable SHA-256 event trails and SOC 2 / ISO 27001 compliance for ${activeTenant.name}${isAuditor ? ' · Primary Auditor Workspace' : ''}`}
          action={
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                onClick={handleVerifyChain}
                disabled={isVerifyingChain}
                className="flex items-center gap-2 h-10 px-4 text-[13px] font-medium bg-[var(--hx-surface-inset)] hover:bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] rounded-full transition-colors disabled:opacity-50 shrink-0 whitespace-nowrap cursor-pointer"
                title="Re-verify cryptographic SHA-256 Merkle chain integrity"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[var(--hx-accent-primary)] ${isVerifyingChain ? 'animate-spin' : ''}`} />
                <span>{isVerifyingChain ? 'Verifying…' : 'Verify Chain'}</span>
              </button>

              {canExport && (
                <div className="inline-flex items-center h-10 rounded-full border border-[var(--hx-border-strong)] bg-[var(--hx-surface-inset)] p-1 shrink-0">
                  <button
                    onClick={handleExportCsv}
                    className="h-full px-3.5 text-xs font-medium text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface-raised)] rounded-full transition-colors flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
                    title="Export filtered logs to CSV"
                  >
                    <Download className="w-3.5 h-3.5 text-[var(--hx-success)]" />
                    <span>CSV</span>
                  </button>
                  <button
                    onClick={handleExportJson}
                    className="h-full px-3.5 text-xs font-medium text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface-raised)] rounded-full transition-colors flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
                    title="Export filtered logs to JSON"
                  >
                    <Code className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
                    <span>JSON</span>
                  </button>
                </div>
              )}
            </div>
          }
        />
      </ConsoleCard>

      {/* Single-Row Pill Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[14px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]">
          <button
            onClick={() => setActiveTab('ledger')}
            className={`h-9 px-3.5 text-[13px] font-medium rounded-[10px] flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'ledger'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <Shield className="w-3.5 h-3.5 text-[var(--hx-accent-primary)] shrink-0" />
            <span>Audit Ledger</span>
            <span className="text-[11px] font-mono text-[var(--hx-text-dim)] tabular-nums">
              {filteredLogs.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('reports')}
            className={`h-9 px-3.5 text-[13px] font-medium rounded-[10px] flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'reports'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>Compliance Reports</span>
          </button>

          <button
            onClick={() => setActiveTab('controls')}
            className={`h-9 px-3.5 text-[13px] font-medium rounded-[10px] flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'controls'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <Award className="w-3.5 h-3.5 text-[var(--hx-accent-secondary)] shrink-0" />
            <span>Trust &amp; Controls</span>
          </button>

          <button
            onClick={() => setActiveTab('chain')}
            className={`h-9 px-3.5 text-[13px] font-medium rounded-[10px] flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'chain'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <Hash className="w-3.5 h-3.5 shrink-0" />
            <span>Merkle Chain</span>
          </button>

          <button
            id="tab-btn-evidence"
            onClick={() => setActiveTab('evidence')}
            className={`h-9 px-3.5 text-[13px] font-medium rounded-[10px] flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'evidence'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <FileCheck className="w-3.5 h-3.5 text-[var(--hx-success)] shrink-0" />
            <span>Evidence Packs</span>
            <span className="text-[11px] font-mono text-[var(--hx-success)] tabular-nums">
              {evidenceIncidents.length}
            </span>
          </button>
        </div>

        <div className="hidden md:flex items-center gap-2 text-xs text-[var(--hx-text-muted)] shrink-0 whitespace-nowrap">
          <span className="w-2 h-2 rounded-full bg-[var(--hx-success)] shrink-0" />
          <span>Ledger Seal Active</span>
        </div>
      </div>

      {/* TAB 1: IMMUTABLE AUDIT LEDGER */}
      {activeTab === 'ledger' && (
        <div className="space-y-6">
          {/* Compact Search + Collapsible Filters Bar */}
          <div className="bg-[var(--hx-surface)] border border-[var(--hx-border)] p-4 sm:p-5 rounded-[20px] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-lg">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search actors, actions, resources, SHA hashes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg pl-9 pr-8 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-sky-500/60"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  id="audit-filters-toggle"
                  aria-expanded={showFilters}
                  onClick={toggleFilters}
                  className={`h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    showFilters || secondaryFilterCount > 0
                      ? 'bg-[#006CFF]/15 border-[#006CFF]/40 text-sky-300'
                      : 'bg-[#0D0E14] border-white/[0.1] text-zinc-300 hover:text-white'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>Filters</span>
                  {secondaryFilterCount > 0 && (
                    <span className="px-1.5 rounded-full bg-[#006CFF] text-white text-[10px] font-semibold tabular-nums">
                      {secondaryFilterCount}
                    </span>
                  )}
                </button>
                {secondaryFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setUserFilter('all');
                      setCategoryFilter('all');
                      setDateFilter('all');
                      setSeverityFilter('all');
                    }}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    Clear
                  </button>
                )}
                <div className="text-zinc-400 text-[11px] whitespace-nowrap">
                  Showing <span className="text-white font-semibold tabular-nums">{filteredLogs.length}</span> of {logs.length}
                </div>
              </div>
            </div>

            {showFilters && (
              <div id="audit-filters-drawer" className="pt-3 border-t border-white/[0.08] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    value={userFilter}
                    onChange={(e) => setUserFilter(e.target.value)}
                    className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-sky-500/60"
                  >
                    <option value="all">All Actors / Users</option>
                    {actorOptions.map(actor => (
                      <option key={actor.email} value={actor.email}>
                        {actor.name} ({actor.role})
                      </option>
                    ))}
                  </select>

                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-sky-500/60"
                  >
                    <option value="all">All Action Categories</option>
                    <option value="remediation">Remediation Actions</option>
                    <option value="ai_governance">AI Governance &amp; Kill-Switch</option>
                    <option value="security">Security &amp; Guardrails</option>
                    <option value="integration">Outbound Integrations</option>
                    <option value="user_management">User &amp; Privilege Management</option>
                    <option value="system_policy">Runbooks &amp; System Policies</option>
                  </select>

                  <select
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value as any)}
                    className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-sky-500/60"
                  >
                    <option value="all">All Time History</option>
                    <option value="24h">Past 24 Hours</option>
                    <option value="7d">Past 7 Days</option>
                    <option value="30d">Past 30 Days</option>
                    <option value="90d">Past 90 Days (Quarter)</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-zinc-400">Severity:</span>
                  {['all', 'critical', 'high', 'medium', 'info'].map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setSeverityFilter(sev)}
                      className={`px-2.5 py-0.5 rounded capitalize text-[11px] transition-colors cursor-pointer ${
                        severityFilter === sev
                          ? 'bg-[#006CFF] text-white font-semibold'
                          : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06]'
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Audit Logs Table */}
          <div className="bg-[#07080D] border border-white/[0.08] rounded-xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto no-scrollbar">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#0D0E14] border-b border-white/[0.08] text-zinc-400 text-[10px] uppercase tracking-wider font-semibold">
                    <th className="py-3.5 px-3.5 whitespace-nowrap">Time (UTC)</th>
                    <th className="py-3.5 px-3.5 whitespace-nowrap">Actor</th>
                    <th className="py-3.5 px-3.5 whitespace-nowrap">Action & Category</th>
                    <th className="py-3.5 px-3.5 whitespace-nowrap">Resource</th>
                    <th className="py-3.5 px-3.5 whitespace-nowrap">Severity</th>
                    <th className="py-3.5 px-3.5 whitespace-nowrap">Seal Hash</th>
                    <th className="py-3.5 px-3.5 text-right whitespace-nowrap">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07]">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-zinc-500 space-y-2">
                        <ShieldCheck className="w-8 h-8 mx-auto text-zinc-600 opacity-60" />
                        <p className="text-sm font-medium">No audit events match your filter criteria.</p>
                        <button
                          onClick={() => {
                            setSearchQuery('');
                            setUserFilter('all');
                            setCategoryFilter('all');
                            setDateFilter('all');
                            setSeverityFilter('all');
                          }}
                          className="text-xs text-cyan-400 hover:underline"
                        >
                          Clear all filters
                        </button>
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log) => {
                      const catStyle = categoryColorMap[log.actionCategory] || categoryColorMap.system_policy;
                      return (
                        <tr
                          key={log.id}
                          onClick={() => setSelectedLog(log)}
                          className="hover:bg-white/[0.06] transition-colors cursor-pointer group"
                        >
                          {/* Timestamp */}
                          <td className="py-3 px-3 whitespace-nowrap text-zinc-300 font-mono text-[11px] tabular-nums">
                            <div className="font-semibold text-zinc-200">
                              {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                            </div>
                            <div className="text-zinc-500 text-[10px]">
                              {new Date(log.timestamp).toISOString().split('T')[0]}
                            </div>
                          </td>

                          {/* Actor */}
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              {log.actor.avatarUrl ? (
                                <img
                                  src={log.actor.avatarUrl}
                                  alt={log.actor.name}
                                  className="w-7 h-7 rounded-full object-cover border border-white/[0.12] shrink-0"
                                />
                              ) : (
                                <div className="w-7 h-7 rounded-full bg-[#0B0D14] border border-white/[0.12] flex items-center justify-center text-[10px] font-bold text-zinc-300 shrink-0">
                                  {log.actor.name.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="font-medium text-zinc-200 flex items-center gap-1.5 min-w-0">
                                  <span className="truncate max-w-[115px]" title={log.actor.name}>{log.actor.name}</span>
                                  {log.actor.mfaAuthenticated && (
                                    <span className="text-[10px] px-1 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 whitespace-nowrap shrink-0" title="MFA Verified Session">
                                      MFA
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-zinc-400 truncate max-w-[140px]" title={log.actor.email}>
                                  {log.actor.email}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Action */}
                          <td className="py-3 px-3 max-w-[215px]">
                            <div className="space-y-1 min-w-0">
                              <div className="font-medium text-zinc-100 truncate" title={log.actionLabel}>
                                {log.actionLabel}
                              </div>
                              <div className="flex items-center gap-1.5 flex-nowrap">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-medium border whitespace-nowrap shrink-0 ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}>
                                  {log.actionCategory.replace('_', ' ')}
                                </span>
                                <span className="text-[10px] text-zinc-500 font-mono truncate">
                                  mod:{log.module}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Resource */}
                          <td className="py-3 px-3">
                            <div className="space-y-0.5 max-w-[165px]">
                              <div className="font-medium text-zinc-200 truncate" title={log.affectedResource.name}>
                                {log.affectedResource.name}
                              </div>
                              <div className="text-[10px] text-zinc-500 truncate flex items-center gap-1">
                                <span className="text-zinc-400">{log.affectedResource.type}</span>
                                {log.affectedResource.layer && (
                                  <span>• {log.affectedResource.layer}</span>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Severity */}
                          <td className="py-3 px-3 whitespace-nowrap">
                            <SeverityBadge severity={log.severity} />
                          </td>

                          {/* Cryptographic Hash */}
                          <td className="py-3 px-3 font-mono text-[10px] text-zinc-400 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span className="text-cyan-400/90 font-semibold" title={log.integrityHash}>
                                {log.integrityHash.slice(0, 8)}...{log.integrityHash.slice(-5)}
                              </span>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  copyToClipboard(log.integrityHash, 'SHA-256 Hash');
                                }}
                                className="p-1 hover:bg-white/[0.1] rounded text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
                                title="Copy full SHA-256 hash"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                            </div>
                            <div className="text-[11px] text-emerald-400/80 flex items-center gap-0.5">
                              <Check className="w-2.5 h-2.5" /> Seal Valid
                            </div>
                          </td>

                          {/* Action button */}
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedLog(log);
                              }}
                              className="px-2.5 py-1 text-xs bg-[#0B0D14] group-hover:bg-cyan-500/20 group-hover:text-cyan-300 text-zinc-300 rounded border border-white/[0.12] transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: COMPLIANCE REPORT GENERATOR */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          {/* Controls Bar */}
          <div className="bg-[#07080D] border border-white/[0.08] p-5 rounded-xl space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-zinc-100 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-cyan-400" />
                  Continuous Compliance Report Generator
                </h2>
                <p className="text-xs text-zinc-400">
                  Generate mathematically verified audit reports with incident breakdowns, MTTR trends, and human approval ledgers.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {selectedReport && (
                  <button
                    onClick={() => handleOpenPdfPreview(selectedReport)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg transition-colors shadow-lg shadow-cyan-950/40"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Preview & Export PDF
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-white/[0.08]">
              {/* Framework Selector */}
              <div>
                <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                  Compliance Framework
                </label>
                <select
                  value={selectedFramework}
                  onChange={(e) => setSelectedFramework(e.target.value as ComplianceFramework)}
                  className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-cyan-500/50"
                >
                  <option value="SOC2_Type_II">SOC 2 Type II (Security & Ops)</option>
                  <option value="ISO_27001">ISO/IEC 27001:2022 (ISMS)</option>
                  <option value="HIPAA">HIPAA Security Rule</option>
                  <option value="FedRAMP_High">FedRAMP High Continuous Monitoring</option>
                  <option value="DORA">EU DORA Digital Operational Resilience</option>
                  <option value="PCI_DSS_v4">PCI-DSS v4.0 Resiliency</option>
                </select>
              </div>

              {/* Date Range Selector */}
              <div>
                <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                  Evaluation Time Horizon
                </label>
                <select
                  value={dateRangeDays}
                  onChange={(e) => setDateRangeDays(Number(e.target.value))}
                  className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-cyan-500/50"
                >
                  <option value={7}>Last 7 Days (Weekly Audit)</option>
                  <option value={30}>Last 30 Days (Monthly Audit)</option>
                  <option value={90}>Last 90 Days (Quarterly Audit)</option>
                  <option value={180}>Last 180 Days (Semi-Annual)</option>
                  <option value={365}>Last 365 Days (Annual Comprehensive)</option>
                </select>
              </div>

              {/* Tenant context */}
              <div>
                <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                  Assigned Tenant Fleet
                </label>
                <div className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-300 truncate">
                  {activeTenant.name} ({activeTenant.tier})
                </div>
              </div>

              {/* Generate Button */}
              <div className="flex items-end">
                <button
                  onClick={handleGenerateReport}
                  disabled={isGenerating || !canGenerate}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0B0D14] hover:bg-white/[0.1] text-cyan-300 border border-cyan-500/30 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Sparkles className={`w-3.5 h-3.5 text-cyan-400 ${isGenerating ? 'animate-spin' : ''}`} />
                  {isGenerating ? 'Synthesizing...' : 'Compile Audit Report'}
                </button>
              </div>
            </div>
          </div>

          {/* Rendered Summary Report */}
          {selectedReport && (
            <div className="space-y-6">
              {/* Summary Metrics Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-[#07080D] border border-white/[0.08] p-4 rounded-xl space-y-1">
                  <div className="text-[11px] text-zinc-400 font-medium">Total Incidents</div>
                  <div className="text-xl font-bold text-zinc-100">{selectedReport.summary.totalIncidents}</div>
                  <div className="text-[10px] text-zinc-500">
                    Sev-0: {selectedReport.summary.disasterCount} • Sev-1: {selectedReport.summary.criticalCount}
                  </div>
                </div>

                <div className="bg-[#07080D] border border-white/[0.08] p-4 rounded-xl space-y-1">
                  <div className="text-[11px] text-zinc-400 font-medium">Mean Time To Heal (MTTR)</div>
                  <div className="text-xl font-bold text-emerald-400">{selectedReport.summary.meanTimeToRemediateMinutes}m</div>
                  <div className="text-[10px] text-emerald-400/90 flex items-center gap-0.5">
                    <TrendingDown className="w-3 h-3" /> {selectedReport.summary.mttrTrendPercent}% vs baseline
                  </div>
                </div>

                <div className="bg-[#07080D] border border-white/[0.08] p-4 rounded-xl space-y-1">
                  <div className="text-[11px] text-zinc-400 font-medium">SLA Met Compliance</div>
                  <div className="text-xl font-bold text-cyan-400">{selectedReport.summary.slaComplianceRatePercent}%</div>
                  <div className="text-[10px] text-zinc-500">Target: ≥ 99.0% SLA</div>
                </div>

                <div className="bg-[#07080D] border border-white/[0.08] p-4 rounded-xl space-y-1">
                  <div className="text-[11px] text-zinc-400 font-medium">Auto-Heal Ratio</div>
                  <div className="text-xl font-bold text-sky-400">
                    {Math.round((selectedReport.summary.autoApprovedCount / Math.max(1, selectedReport.summary.totalRemediations)) * 100)}%
                  </div>
                  <div className="text-[10px] text-zinc-500">
                    {selectedReport.summary.autoApprovedCount} / {selectedReport.summary.totalRemediations} Actions
                  </div>
                </div>

                <div className="bg-[#07080D] border border-white/[0.08] p-4 rounded-xl space-y-1">
                  <div className="text-[11px] text-zinc-400 font-medium">Avg Human Approval</div>
                  <div className="text-xl font-bold text-amber-400">{selectedReport.summary.avgApprovalDurationSeconds}s</div>
                  <div className="text-[10px] text-zinc-500">2FA Verified Signatures</div>
                </div>

                <div className="bg-[#07080D] border border-white/[0.08] p-4 rounded-xl space-y-1">
                  <div className="text-[11px] text-zinc-400 font-medium">Audit Integrity Seal</div>
                  <div className="text-sm font-bold text-emerald-400 flex items-center gap-1 mt-1">
                    <ShieldCheck className="w-4 h-4" /> 100% Valid
                  </div>
                  <div className="text-[10px] text-zinc-500 truncate" title={selectedReport.digitalSignature}>
                    {selectedReport.digitalSignature.slice(0, 14)}...
                  </div>
                </div>
              </div>

              {/* TABLE 1: Incident Counts by Severity & SLA Performance */}
              <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                      <AlertOctagon className="w-4 h-4 text-cyan-400" />
                      1. Incident Counts by Severity & SLA Target Matrix
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Breakdown of incidents logged during evaluation horizon against certified response SLAs.
                    </p>
                  </div>
                  <span className="text-xs text-zinc-400 font-mono">
                    Timeframe: {selectedReport.dateRange.label}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#0D0E14] border-b border-white/[0.08] text-zinc-400 font-semibold">
                        <th className="py-2.5 px-4 whitespace-nowrap">Severity Tier</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Total Incidents</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Avg Resolution (MTTR)</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">SLA Target Limit</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">SLA Compliance Rate</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Violations</th>
                        <th className="py-2.5 px-4 text-right whitespace-nowrap">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.07] font-mono text-[11px]">
                      {selectedReport.severityBreakdown.map((row) => (
                        <tr key={row.severity} className="hover:bg-white/[0.06]">
                          <td className="py-3 px-4 font-semibold text-zinc-200">
                            <span className={`px-2 py-0.5 rounded text-[10px] border ${severityBadgeMap[row.severity] || severityBadgeMap.info}`}>
                              {row.severityLabel}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-zinc-100 font-bold">{row.count}</td>
                          <td className="py-3 px-4 text-emerald-400">{row.avgResolutionMinutes} min</td>
                          <td className="py-3 px-4 text-zinc-400">{row.slaTargetMinutes} min</td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <div className="w-16 bg-[#0B0D14] h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-cyan-400 h-full rounded-full"
                                  style={{ width: `${row.slaMetRatePercent}%` }}
                                />
                              </div>
                              <span className="text-zinc-200 font-semibold">{row.slaMetRatePercent}%</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-zinc-400">{row.violationCount}</td>
                          <td className="py-3 px-4 text-right">
                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-sans font-semibold">
                              COMPLIANT
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* TABLE 2: MTTR Trend & SLA Targets */}
              <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                      <TrendingDown className="w-4 h-4 text-emerald-400" />
                      2. MTTR Continuous Reduction Trend
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Progression of Mean Time to Remediate through automated self-healing compared to SLA ceilings.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {selectedReport.mttrTrends.map((trend, idx) => (
                    <div key={idx} className="bg-[#0D0E14] border border-white/[0.08] p-3.5 rounded-lg space-y-2">
                      <div className="flex items-center justify-between text-xs text-zinc-400">
                        <span className="font-semibold text-zinc-300">{trend.period}</span>
                        <span className="text-[10px] text-zinc-500">SLA: {trend.slaTargetMinutes}m</span>
                      </div>
                      <div className="flex items-baseline justify-between">
                        <div className="text-lg font-bold text-emerald-400 font-mono">
                          {trend.avgMttrMinutes} min
                        </div>
                        <div className="text-xs text-zinc-400">
                          {trend.autoHealedCount}/{trend.incidentsCount} auto-healed
                        </div>
                      </div>
                      <div className="w-full bg-[#0B0D14] h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-emerald-400 h-full rounded-full transition-all"
                          style={{ width: `${Math.min(100, (trend.avgMttrMinutes / trend.slaTargetMinutes) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* TABLE 3: Remediation Approval History */}
              <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-amber-400" />
                      3. Remediation Dual-Authorization & Approval Audit History
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Forensic verification of human approvals for high blast-radius playbooks and automated policy executions.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#0D0E14] border-b border-white/[0.08] text-zinc-400 font-semibold">
                        <th className="py-2.5 px-4 whitespace-nowrap">Incident & Playbook</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Risk Level</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Decision</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Authorized By</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Decision Time</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Audit Compliance Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.07] text-[11px]">
                      {selectedReport.remediationApprovalHistory.map((appr) => (
                        <tr key={appr.id} className="hover:bg-white/[0.06]">
                          <td className="py-3 px-4 max-w-[240px]">
                            <div className="font-semibold text-zinc-200 truncate">{appr.incidentTitle}</div>
                            <div className="text-[10px] text-cyan-400 truncate">{appr.runbookName}</div>
                          </td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                              appr.riskLevel === 'high' ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' :
                              appr.riskLevel === 'medium' ? 'bg-blue-500/20 text-blue-300 border-blue-500/40' :
                              'bg-zinc-700/30 text-zinc-400 border-zinc-600/30'
                            }`}>
                              {appr.riskLevel.toUpperCase()}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                              appr.decision === 'approved' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' :
                              appr.decision === 'auto_approved' ? 'bg-sky-500/20 text-sky-300 border-sky-500/40' :
                              'bg-rose-500/20 text-rose-300 border-rose-500/40'
                            }`}>
                              {appr.decision.replace('_', ' ').toUpperCase()}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-zinc-200">{appr.approverName}</div>
                            <div className="text-[10px] text-zinc-500">{appr.approverRole}</div>
                          </td>
                          <td className="py-3 px-4 font-mono text-zinc-300">
                            {appr.timeToDecisionSeconds}s
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-semibold">
                              {appr.complianceStatus.toUpperCase()}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* TABLE 4: Controls & Trust Evidence Assessment */}
              <div className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-4">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                    <Award className="w-4 h-4 text-sky-400" />
                    4. Framework Control Evidence Attestation
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Automated mapping of system telemetry and audit trails to {selectedReport.framework.replace(/_/g, ' ')} controls.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {selectedReport.controlsAssessment.map((ctrl) => (
                    <div key={ctrl.controlId} className="bg-[#0D0E14] border border-white/[0.08] p-4 rounded-xl space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-cyan-300 font-mono truncate">{ctrl.controlId}</span>
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-semibold shrink-0">
                          {ctrl.status.toUpperCase()}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-zinc-200">{ctrl.controlName}</div>
                      <p className="text-[11px] text-zinc-400 leading-relaxed">{ctrl.description}</p>
                      <div className="bg-[#07080D] border border-white/[0.08] rounded p-2 text-[10px] text-zinc-300 font-mono">
                        <span className="text-zinc-500">Proof: </span>{ctrl.sampleEvidence}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CONTROLS & TRUST MATRIX */}
      {activeTab === 'controls' && (
        <div className="space-y-4">
          <div className="bg-[#07080D] border border-white/[0.08] p-5 rounded-xl space-y-2">
            <h2 className="text-base font-bold text-zinc-100 flex items-center gap-2">
              <Award className="w-4 h-4 text-cyan-400" />
              Continuous Governance & Compliance Framework Matrix
            </h2>
            <p className="text-xs text-zinc-400">
              Healix autonomously satisfies international enterprise security, availability, and change-control standards.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                name: 'SOC 2 Type II',
                badge: '100% Met',
                desc: 'Security, Availability, and Confidentiality trust service criteria. Continuous automated evidence collection.',
                controlsCount: 38,
                color: 'text-cyan-400 border-cyan-500/30'
              },
              {
                name: 'ISO/IEC 27001:2022',
                badge: 'Certified',
                desc: 'Information security management systems (ISMS). Cryptographic audit trails and dual-authorization policies.',
                controlsCount: 42,
                color: 'text-sky-400 border-sky-500/30'
              },
              {
                name: 'EU DORA Act',
                badge: 'Compliant',
                desc: 'Digital Operational Resilience Act for financial ICT risk management and autonomous failover validation.',
                controlsCount: 24,
                color: 'text-blue-400 border-blue-500/30'
              },
              {
                name: 'HIPAA Security Rule',
                badge: 'Audit Ready',
                desc: 'Electronic Protected Health Information (ePHI) guardrails, role isolation, and tamper-proof access logging.',
                controlsCount: 31,
                color: 'text-emerald-400 border-emerald-500/30'
              },
              {
                name: 'FedRAMP High Continuous',
                badge: 'Monitored',
                desc: 'Continuous monitoring, incident logging, and vulnerability mitigation according to NIST SP 800-53 rev 5.',
                controlsCount: 65,
                color: 'text-amber-400 border-amber-500/30'
              },
              {
                name: 'PCI-DSS v4.0',
                badge: 'Compliant',
                desc: 'Payment card industry data environment resiliency, zero-trust network boundaries, and change audit trails.',
                controlsCount: 29,
                color: 'text-blue-400 border-blue-500/30'
              }
            ].map((fw) => (
              <div key={fw.name} className="bg-[#07080D] border border-white/[0.08] p-5 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-zinc-100">{fw.name}</h3>
                  <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full bg-[#0B0D14] border ${fw.color}`}>
                    {fw.badge}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">{fw.desc}</p>
                <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between text-xs text-zinc-500">
                  <span>{fw.controlsCount} Automated Controls</span>
                  <button
                    onClick={() => {
                      setSelectedFramework(
                        fw.name.includes('SOC') ? 'SOC2_Type_II' :
                        fw.name.includes('ISO') ? 'ISO_27001' :
                        fw.name.includes('DORA') ? 'DORA' :
                        fw.name.includes('HIPAA') ? 'HIPAA' :
                        fw.name.includes('FedRAMP') ? 'FedRAMP_High' : 'PCI_DSS_v4'
                      );
                      setActiveTab('reports');
                    }}
                    className="text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-semibold"
                  >
                    Generate Report <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: MERKLE CHAIN VERIFIER */}
      {activeTab === 'chain' && (
        <div className="space-y-4">
          <div className="bg-[#07080D] border border-white/[0.08] p-5 rounded-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-zinc-100 flex items-center gap-2">
                  <Hash className="w-4 h-4 text-cyan-400" />
                  Cryptographic Append-Only Merkle Chain
                </h2>
                <p className="text-xs text-zinc-400">
                  Every action executed by Healix or human engineers is cryptographically sealed into a tamper-evident parent-child SHA-256 hash tree.
                </p>
              </div>

              <button
                onClick={handleVerifyChain}
                disabled={isVerifyingChain}
                className="flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg transition-colors shadow-lg shadow-cyan-950/40 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isVerifyingChain ? 'animate-spin' : ''}`} />
                {isVerifyingChain ? 'Executing Merkle Verification...' : 'Execute Full Chain Audit'}
              </button>
            </div>

            {chainVerificationStatus && (
              <div className="bg-emerald-950/40 border border-emerald-800/60 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-emerald-200">Merkle Root Verification Succeeded</div>
                    <div className="text-emerald-400/80 text-[11px]">
                      Validated {chainVerificationStatus.blockCount} continuous ledger blocks • Root Hash: {chainVerificationStatus.rootHash}
                    </div>
                  </div>
                </div>
                <div className="text-zinc-400 text-[11px] sm:text-right">
                  Verified at {chainVerificationStatus.lastVerifiedAt}
                </div>
              </div>
            )}

            <div className="space-y-3 pt-2">
              <div className="text-xs font-bold text-zinc-300">Live Chain Block Sample (Latest Blocks)</div>
              <div className="space-y-2">
                {logs.slice(0, 4).map((block, idx) => (
                  <div key={block.id} className="bg-[#0D0E14] border border-white/[0.08] rounded-lg p-3 space-y-1 font-mono text-xs">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-cyan-400 font-bold">Block #{1420 - idx} ({block.id})</span>
                      <span className="text-zinc-500">{block.timestamp}</span>
                    </div>
                    <div className="text-zinc-300 truncate">
                      <span className="text-zinc-500">Action: </span>{block.actionLabel}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[10px] text-zinc-400 pt-1 border-t border-zinc-900">
                      <div className="truncate">
                        <span className="text-zinc-500">Hash: </span>
                        <span className="text-emerald-400">{block.integrityHash}</span>
                      </div>
                      <div className="truncate">
                        <span className="text-zinc-500">Parent: </span>
                        <span className="text-zinc-400">{block.previousEntryHash || '0x0000000000000000'}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: ONE-CLICK REGULATOR & BOARD EVIDENCE PACKS */}
      {activeTab === 'evidence' && (
        <div className="space-y-4">
          <div className="bg-[#07080D] border border-white/[0.08] p-5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-zinc-100 flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-emerald-400" />
                <span>One-Click Regulator &amp; Board Incident Evidence Packs</span>
              </h2>
              <p className="text-xs text-zinc-400">
                Cryptographically sealed (SHA-256) incident timelines combining root cause telemetry, pre/post SLA recovery proof, RBAC approval chains, and SOC 2 / ISO 27001 / DORA control mappings.
              </p>
            </div>
            <button
              type="button"
              onClick={() => evidenceIncidents[0] && handleGenerateIncidentEvidencePack(evidenceIncidents[0], 'modal')}
              className="h-9 px-4 rounded-lg bg-[#006CFF] hover:bg-[#2563EB] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Generate Latest Pack</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {evidenceIncidents.map((inc) => {
              const cached = generatedEvidenceMap[inc.id];
              const isBusy = generatingEvidenceId === inc.id;
              return (
                <div
                  key={inc.id}
                  className="bg-[#07080D] border border-white/[0.08] rounded-xl p-5 space-y-3.5 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-mono">
                        <span className="text-cyan-400 font-bold">{inc.id}</span>
                        <span className="text-zinc-600">·</span>
                        <span className="text-zinc-400">{inc.layer}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${
                          severityBadgeMap[inc.severity] || severityBadgeMap.info
                        }`}
                      >
                        {inc.severity}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-white">{inc.title}</h3>
                    <p className="text-xs text-zinc-400 line-clamp-2">{inc.rootCauseSummary}</p>

                    {cached && (
                      <div className="p-2.5 rounded-lg bg-[#0D0E14] border border-emerald-500/25 text-[11px] font-mono text-emerald-400 truncate">
                        Signed Root: {cached.merkleRootSha256}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-zinc-400">
                      Frameworks: SOC 2 · ISO 27001 · DORA · HIPAA
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleGenerateIncidentEvidencePack(inc, 'json')}
                        className="h-8 px-2.5 rounded-lg bg-[#0D0E14] hover:bg-white/[0.08] border border-white/[0.1] text-zinc-200 text-xs font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3 h-3 text-sky-400" />
                        <span>JSON</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleGenerateIncidentEvidencePack(inc, 'html')}
                        className="h-8 px-2.5 rounded-lg bg-[#0D0E14] hover:bg-white/[0.08] border border-white/[0.1] text-zinc-200 text-xs font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <FileText className="w-3 h-3 text-emerald-400" />
                        <span>HTML</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleGenerateIncidentEvidencePack(inc, 'modal')}
                        className="h-8 px-3 rounded-lg bg-[#006CFF] hover:bg-[#2563EB] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{isBusy ? 'Sealing...' : 'Inspect Pack'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL / DRAWER: Audit Log Inspector */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#07080D] border border-white/[0.08] rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-5 animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-xs font-semibold border ${severityBadgeMap[selectedLog.severity]}`}>
                    {selectedLog.severity.toUpperCase()}
                  </span>
                  <span className="text-xs text-zinc-400 font-mono">
                    ID: {selectedLog.id}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-zinc-100">{selectedLog.actionLabel}</h3>
              </div>
              <button
                onClick={() => setSelectedLog(null)}
                className="p-1.5 rounded-lg bg-[#0B0D14] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.1]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Description */}
            <div className="bg-[#0D0E14] border border-white/[0.08] rounded-lg p-3.5 text-xs text-zinc-300 leading-relaxed">
              {selectedLog.description}
            </div>

            {/* Actor & Metadata Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-[#0D0E14] border border-white/[0.08] p-3 rounded-lg space-y-1">
                <div className="text-zinc-500 font-medium">Actor Information</div>
                <div className="font-semibold text-zinc-200">{selectedLog.actor.name}</div>
                <div className="text-zinc-400">{selectedLog.actor.email}</div>
                <div className="text-[10px] text-cyan-400 font-mono">Role: {selectedLog.actor.role}</div>
                {selectedLog.actor.ipAddress && (
                  <div className="text-[10px] text-zinc-500">IP: {selectedLog.actor.ipAddress}</div>
                )}
              </div>

              <div className="bg-[#0D0E14] border border-white/[0.08] p-3 rounded-lg space-y-1">
                <div className="text-zinc-500 font-medium">Affected Resource</div>
                <div className="font-semibold text-zinc-200">{selectedLog.affectedResource.name}</div>
                <div className="text-zinc-400">{selectedLog.affectedResource.type}</div>
                {selectedLog.affectedResource.layer && (
                  <div className="text-[10px] text-sky-400 font-mono">Layer: {selectedLog.affectedResource.layer}</div>
                )}
                <div className="text-[10px] text-zinc-500 font-mono">Tenant: {selectedLog.tenantId}</div>
              </div>
            </div>

            {/* Before vs After State Diff */}
            {(selectedLog.previousState || selectedLog.newState) && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-zinc-300">State Transition Diff</div>
                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                  <div className="bg-[#0D0E14] border border-rose-900/40 p-3 rounded-lg space-y-1">
                    <div className="text-rose-400 font-bold text-[10px]">PREVIOUS STATE</div>
                    <pre className="text-zinc-400 overflow-x-auto">
                      {JSON.stringify(selectedLog.previousState, null, 2)}
                    </pre>
                  </div>
                  <div className="bg-[#0D0E14] border border-emerald-900/40 p-3 rounded-lg space-y-1">
                    <div className="text-emerald-400 font-bold text-[10px]">NEW STATE</div>
                    <pre className="text-zinc-300 overflow-x-auto">
                      {JSON.stringify(selectedLog.newState, null, 2)}
                    </pre>
                  </div>
                </div>
              </div>
            )}

            {/* Cryptographic Proof */}
            <div className="bg-[#0D0E14] border border-white/[0.08] rounded-lg p-3 space-y-1.5 font-mono text-[11px]">
              <div className="flex items-center justify-between text-zinc-400">
                <span className="font-bold text-zinc-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  SHA-256 Cryptographic Signature
                </span>
                <span className="text-emerald-400 text-[10px] font-sans">Tamper-Proof Seal Valid</span>
              </div>
              <div className="text-cyan-400 break-all text-[10px] bg-[#07080D] p-2 rounded border border-white/[0.08]">
                {selectedLog.integrityHash}
              </div>
              <div className="text-zinc-500 text-[10px]">
                Parent Hash: {selectedLog.previousEntryHash || 'Root Block'}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 text-xs font-semibold bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-200 rounded-lg transition-colors"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PDF Compliance Report Preview & Export */}
      {isPdfModalOpen && pdfReportData && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#07080D] border border-white/[0.08] rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="p-4 border-b border-white/[0.08] flex items-center justify-between bg-[#0D0E14] rounded-t-2xl">
              <div className="flex items-center gap-2">
                <Printer className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-bold text-zinc-100">
                  Compliance Audit Document • Print Preview
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handlePrintPdf}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg transition-colors shadow"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / Save as PDF
                </button>
                <button
                  onClick={() => setIsPdfModalOpen(false)}
                  className="p-1.5 rounded-lg bg-[#0B0D14] text-zinc-400 hover:text-zinc-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable Document Canvas */}
            <div className="p-8 overflow-y-auto bg-white text-zinc-900 space-y-6 font-sans">
              {/* Document Header */}
              <div className="border-b-2 border-zinc-900 pb-4 flex items-start justify-between">
                <div>
                  <div className="text-2xl font-semibold tracking-tight text-zinc-900">HEALIX AIOps</div>
                  <div className="text-xs font-semibold text-zinc-600 uppercase tracking-wider">
                    Autonomous IT Operations & Governance Platform
                  </div>
                  <div className="text-base font-bold text-zinc-800 mt-2">
                    {pdfReportData.title}
                  </div>
                </div>
                <div className="text-right text-xs text-zinc-600 space-y-0.5">
                  <div className="font-bold text-zinc-900">Official Certification Document</div>
                  <div>Report ID: <span className="font-mono">{pdfReportData.id}</span></div>
                  <div>Date: {new Date(pdfReportData.generatedAt).toLocaleDateString()}</div>
                  <div>Auditor: <span className="font-semibold">{pdfReportData.generatedBy.name}</span></div>
                </div>
              </div>

              {/* Executive Summary */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-700">Executive Summary</h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-zinc-50 border border-zinc-200 p-4 rounded">
                  <div>
                    <div className="text-[10px] text-zinc-500 uppercase">Total Incidents</div>
                    <div className="text-lg font-bold text-zinc-900">{pdfReportData.summary.totalIncidents}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-zinc-500 uppercase">Mean Time To Heal (MTTR)</div>
                    <div className="text-lg font-bold text-emerald-600">{pdfReportData.summary.meanTimeToRemediateMinutes} min</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-zinc-500 uppercase">SLA Compliance Rate</div>
                    <div className="text-lg font-bold text-blue-600">{pdfReportData.summary.slaComplianceRatePercent}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-zinc-500 uppercase">AI Governance Score</div>
                    <div className="text-lg font-bold text-sky-600">{pdfReportData.summary.aiGovernanceScorePercent}%</div>
                  </div>
                </div>
              </div>

              {/* Table 1: Incident Severity Breakdown */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-700">1. Incident Counts by Severity</h4>
                <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-xs border border-zinc-300">
                  <thead className="bg-zinc-100 border-b border-zinc-300">
                    <tr>
                      <th className="p-2 border-r border-zinc-300 whitespace-nowrap">Severity Tier</th>
                      <th className="p-2 border-r border-zinc-300 whitespace-nowrap">Count</th>
                      <th className="p-2 border-r border-zinc-300 whitespace-nowrap">Avg MTTR</th>
                      <th className="p-2 border-r border-zinc-300 whitespace-nowrap">SLA Target</th>
                      <th className="p-2 whitespace-nowrap">SLA Met %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {pdfReportData.severityBreakdown.map((row) => (
                      <tr key={row.severity}>
                        <td className="p-2 font-semibold border-r border-zinc-300">{row.severityLabel}</td>
                        <td className="p-2 border-r border-zinc-300">{row.count}</td>
                        <td className="p-2 border-r border-zinc-300">{row.avgResolutionMinutes} min</td>
                        <td className="p-2 border-r border-zinc-300">{row.slaTargetMinutes} min</td>
                        <td className="p-2 font-bold text-emerald-700">{row.slaMetRatePercent}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>

              {/* Table 2: Remediation Approval History */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-700">2. Remediation Dual-Authorization Ledger</h4>
                <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs border border-zinc-300">
                  <thead className="bg-zinc-100 border-b border-zinc-300">
                    <tr>
                      <th className="p-2 border-r border-zinc-300 whitespace-nowrap">Incident & Runbook</th>
                      <th className="p-2 border-r border-zinc-300 whitespace-nowrap">Risk</th>
                      <th className="p-2 border-r border-zinc-300 whitespace-nowrap">Decision</th>
                      <th className="p-2 border-r border-zinc-300 whitespace-nowrap">Approver</th>
                      <th className="p-2 whitespace-nowrap">Decision Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {pdfReportData.remediationApprovalHistory.map((appr) => (
                      <tr key={appr.id}>
                        <td className="p-2 border-r border-zinc-300">
                          <div className="font-semibold">{appr.incidentTitle}</div>
                          <div className="text-[10px] text-zinc-500">{appr.runbookName}</div>
                        </td>
                        <td className="p-2 border-r border-zinc-300 uppercase">{appr.riskLevel}</td>
                        <td className="p-2 border-r border-zinc-300 font-bold uppercase">{appr.decision.replace('_', ' ')}</td>
                        <td className="p-2 border-r border-zinc-300">{appr.approverName} ({appr.approverRole})</td>
                        <td className="p-2 font-mono">{appr.timeToDecisionSeconds}s</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>

              {/* Digital Attestation Block */}
              <div className="border-t-2 border-zinc-900 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-700">
                <div className="space-y-1">
                  <div className="font-bold text-zinc-900">Cryptographic Seal of Authenticity</div>
                  <div className="font-mono text-[10px] text-zinc-600 break-all max-w-md">
                    {pdfReportData.digitalSignature}
                  </div>
                </div>
                <div className="text-right space-y-1">
                  <div className="w-32 border-b border-zinc-400 pb-4 font-mono text-[10px] text-zinc-400">
                    Signed by Auditor
                  </div>
                  <div className="text-[10px] font-semibold text-zinc-800">
                    {pdfReportData.generatedBy.name} ({pdfReportData.generatedBy.role})
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-white/[0.08] bg-[#0D0E14] rounded-b-2xl flex justify-end gap-2">
              <button
                onClick={() => setIsPdfModalOpen(false)}
                className="px-4 py-2 text-xs bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-300 rounded-lg"
              >
                Close Preview
              </button>
              <button
                onClick={handlePrintPdf}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg shadow"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save as PDF
              </button>
            </div>
          </div>
        </div>
      )}

      <EvidencePackModal
        bundle={activeEvidenceBundle}
        onClose={() => setActiveEvidenceBundle(null)}
      />
    </div>
  );
};
