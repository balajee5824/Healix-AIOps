import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  Cpu,
  FileUp,
  Search,
  Filter,
  Layers,
  Cloud,
  Shield,
  CheckCircle2,
  Clock,
  Sparkles,
  ExternalLink,
  ChevronRight,
  ArrowRight,
  BookOpen,
  Archive,
  Eye,
  History,
  AlertCircle,
  Copy,
  Plus,
  RotateCcw,
  CloudOff,
  Pencil,
  Trash2,
  X,
  Bot,
  ChevronDown
} from 'lucide-react';
import { ConsoleCard, ConsoleCardHeader, CollapsibleCard, PillToggle } from '../ui/ConsoleSystem';
import { auth } from '../../lib/firebase';
import {
  StructuredSOP,
  ClaudeSkillPackage,
  UploadedSOPDocument,
  SOPTemplate,
  SOPStatus,
  CloudPlatform
} from '../../types/sopAndSkills';
import { ObservabilityLayer, Tenant, UserRole } from '../../types';
import { SOPDocumentUploadModal } from './SOPDocumentUploadModal';
import { DocumentProcessingWorkflow } from './DocumentProcessingWorkflow';
import { SOPDocumentViewerModal } from './SOPDocumentViewerModal';
import { SkillUploadModal } from './SkillUploadModal';
import { LivingSOPDriftPanel } from './LivingSOPDriftPanel';
import { DeployCustomAgentWizardModal } from '../remediation/DeployCustomAgentWizardModal';
import { saveCustomAgentToDb } from '../../lib/customAgentsData';
import { INITIAL_TENANTS } from '../../lib/rbac';
import { SOPDriftFinding } from '../../lib/sopDriftData';
import {
  INITIAL_STRUCTURED_SOPS,
  INITIAL_CLAUDE_SKILLS,
  INITIAL_UPLOADED_DOCUMENTS,
  INITIAL_SOP_TEMPLATES,
  deleteSkillFromDb,
  deleteSopFromDb,
  saveSkillToDb,
  saveSopToDb,
  saveUploadedSopDocToDb,
  subscribeSkillPackages,
  subscribeStructuredSops,
  subscribeUploadedSopDocs,
} from '../../lib/sopAndSkillsData';
import { DataSourceBadge } from '../ui/DataSourceBadge';
import {
  bumpMinorVersion,
  computeSOPDiffSummary,
  loadPersistedSOPs,
  savePersistedSOPs,
} from '../../lib/sopVersioning';
import {
  loadBoolPref,
  saveBoolPref,
  loadCardDensityPref,
  saveCardDensityPref,
  CardDensityMode,
} from '../../lib/uiPreferences';

interface SOPLibraryViewProps {
  userRole: UserRole;
  tenantName: string;
  activeTenant?: Tenant;
}

export const SOPLibraryView: React.FC<SOPLibraryViewProps> = ({ userRole, tenantName, activeTenant }) => {
  const resolvedTenant =
    activeTenant ||
    INITIAL_TENANTS.find((t) => t.name === tenantName) ||
    INITIAL_TENANTS[0];
  const userPrefScope = auth.currentUser?.email || userRole;

  const [activeTab, setActiveTab] = useState<'sops' | 'skills' | 'documents' | 'templates' | 'versions' | 'drift'>('sops');
  const [sopsList, setSopsList] = useState<StructuredSOP[]>(
    () => loadPersistedSOPs(resolvedTenant.id) || (auth.currentUser ? [] : INITIAL_STRUCTURED_SOPS)
  );
  const [skillsList, setSkillsList] = useState<ClaudeSkillPackage[]>(
    () => (auth.currentUser ? [] : INITIAL_CLAUDE_SKILLS)
  );
  const [documentsList, setDocumentsList] = useState<UploadedSOPDocument[]>(
    () => (auth.currentUser ? [] : INITIAL_UPLOADED_DOCUMENTS)
  );
  const [templatesList] = useState<SOPTemplate[]>(INITIAL_SOP_TEMPLATES);

  // Modals & Active Selections
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isSkillModalOpen, setIsSkillModalOpen] = useState(false);
  const [activeDocForWorkflow, setActiveDocForWorkflow] = useState<{
    doc: UploadedSOPDocument;
    sop: StructuredSOP;
  } | null>(null);
  const [activeViewerData, setActiveViewerData] = useState<{
    doc: UploadedSOPDocument;
    sop: StructuredSOP;
  } | null>(null);

  // Filters & Search (persisted per user — Part C #11, #12, #13, #14)
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLayer, setSelectedLayer] = useState<string>('all');
  const [selectedCloud, setSelectedCloud] = useState<string>('all');
  const [selectedRisk, setSelectedRisk] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedSource, setSelectedSource] = useState<string>('all');
  const [showFilters, setShowFilters] = useState<boolean>(() =>
    loadBoolPref('sop_filters_open', userPrefScope, false)
  );
  const [govExplainerOpen, setGovExplainerOpen] = useState<boolean>(() =>
    loadBoolPref('sop_gov_explainer_open', userPrefScope, true)
  );
  const [cardDensity, setCardDensity] = useState<CardDensityMode>(() =>
    loadCardDensityPref('sop_cards', userPrefScope, 'condensed')
  );
  const [expandedSopIds, setExpandedSopIds] = useState<Record<string, boolean>>({});
  const [moreViewsOpen, setMoreViewsOpen] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [isCloudSynced, setIsCloudSynced] = useState(false);

  const toggleFilters = () => {
    setShowFilters((prev) => {
      const next = !prev;
      saveBoolPref('sop_filters_open', userPrefScope, next);
      return next;
    });
  };

  const toggleGovExplainer = () => {
    setGovExplainerOpen((prev) => {
      const next = !prev;
      saveBoolPref('sop_gov_explainer_open', userPrefScope, next);
      return next;
    });
  };

  const changeCardDensity = (next: CardDensityMode) => {
    setCardDensity(next);
    saveCardDensityPref('sop_cards', userPrefScope, next);
  };

  const secondaryFilterCount =
    (selectedLayer !== 'all' ? 1 : 0) +
    (selectedCloud !== 'all' ? 1 : 0) +
    (selectedRisk !== 'all' ? 1 : 0) +
    (selectedStatus !== 'all' ? 1 : 0) +
    (selectedSource !== 'all' ? 1 : 0);

  // Edit & Delete Modal States
  const [editingSop, setEditingSop] = useState<StructuredSOP | null>(null);
  const [editForm, setEditForm] = useState<{
    title: string;
    purpose: string;
    riskLevel: 'low' | 'medium' | 'high';
    status: SOPStatus;
    cloudPlatform: CloudPlatform;
    step1Action: string;
  }>({
    title: '',
    purpose: '',
    riskLevel: 'medium',
    status: 'draft',
    cloudPlatform: 'AWS',
    step1Action: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'sop' | 'skill';
    id: string;
    name: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deployWizardSop, setDeployWizardSop] = useState<StructuredSOP | null>(null);

  const canManageOps =
    userRole === 'super_admin' ||
    userRole === 'tenant_admin' ||
    userRole === 'ops_engineer' ||
    userRole === 'approver';

  const canDeleteItems = userRole === 'super_admin' || userRole === 'tenant_admin';

  const canPersistToCloud = Boolean(auth.currentUser) && canManageOps;

  // Subscribe to tenant-scoped Firestore collections when authenticated (bounded with limit(50))
  useEffect(() => {
    if (!auth.currentUser) {
      setIsCloudSynced(false);
      setSopsList(loadPersistedSOPs(resolvedTenant.id) || INITIAL_STRUCTURED_SOPS);
      setSkillsList(INITIAL_CLAUDE_SKILLS);
      setDocumentsList(INITIAL_UPLOADED_DOCUMENTS);
      return;
    }

    const unsubSops = subscribeStructuredSops(resolvedTenant.id, (remote) => {
      setSopsList(remote);
      setIsCloudSynced(true);
    });
    const unsubDocs = subscribeUploadedSopDocs(resolvedTenant.id, (remote) => {
      setDocumentsList(remote);
    });
    const unsubSkills = subscribeSkillPackages(resolvedTenant.id, (remote) => {
      setSkillsList(remote);
    });

    return () => {
      unsubSops();
      unsubDocs();
      unsubSkills();
    };
  }, [resolvedTenant.id]);

  const showSyncToast = useCallback((message: string) => {
    setSyncNotice(message);
    setTimeout(() => setSyncNotice(null), 4000);
  }, []);

  const persistSOP = useCallback(
    async (sop: StructuredSOP) => {
      if (!canPersistToCloud) {
        showSyncToast('Saved locally for this preview session.');
        return;
      }
      try {
        await saveSopToDb(resolvedTenant.id, sop);
      } catch {
        showSyncToast('Saved locally — cloud sync requires Ops or Admin permissions.');
      }
    },
    [canPersistToCloud, resolvedTenant.id, showSyncToast]
  );

  const persistDocument = useCallback(
    async (uploadedDoc: UploadedSOPDocument) => {
      if (!canPersistToCloud) return;
      try {
        await saveUploadedSopDocToDb(resolvedTenant.id, uploadedDoc);
      } catch {
        // Handled cleanly in helper
      }
    },
    [canPersistToCloud, resolvedTenant.id]
  );

  const persistSkill = useCallback(
    async (skill: ClaudeSkillPackage) => {
      if (!canPersistToCloud) {
        showSyncToast('Skill saved locally for this preview session.');
        return;
      }
      try {
        await saveSkillToDb(resolvedTenant.id, skill);
        showSyncToast(`Saved skill package "${skill.name}" to workspace library.`);
      } catch {
        showSyncToast('Saved locally — cloud sync requires Ops or Admin permissions.');
      }
    },
    [canPersistToCloud, resolvedTenant.id, showSyncToast]
  );

  // Handle new document uploaded (always marked isSeeded: false)
  const handleDocumentProcessed = (newDoc: UploadedSOPDocument, newSop: StructuredSOP) => {
    const cleanSop: StructuredSOP = {
      ...newSop,
      isSeeded: false,
      versionHistory: [
        {
          version: newSop.version || 'v1.0.0',
          date: new Date().toISOString().split('T')[0],
          timestamp: new Date().toISOString(),
          author: userRole.replace('_', ' '),
          changes: `Ingested from uploaded document "${newDoc.fileName}".`,
          diffSummary: `Initial extraction (${newSop.procedures.length} steps)`,
        },
        ...(newSop.versionHistory || []),
      ],
    };
    setDocumentsList((prev) => [newDoc, ...prev.filter((d) => d.id !== newDoc.id)]);
    setSopsList((prev) => {
      const next = [cleanSop, ...prev.filter((s) => s.id !== cleanSop.id)];
      savePersistedSOPs(resolvedTenant.id, next);
      return next;
    });
    setActiveDocForWorkflow({ doc: newDoc, sop: cleanSop });
    void persistDocument(newDoc);
    void persistSOP(cleanSop);
    if (canPersistToCloud) {
      showSyncToast(`Persisted "${newDoc.fileName}" and extracted SOP to workspace.`);
    }
  };

  // Handle skill uploaded
  const handleSkillUploaded = (newSkill: ClaudeSkillPackage) => {
    setSkillsList((prev) => [newSkill, ...prev.filter((s) => s.id !== newSkill.id)]);
    void persistSkill(newSkill);
  };

  // Edit SOP Modal handlers
  const openEditSop = (sop: StructuredSOP) => {
    setEditingSop(sop);
    setEditForm({
      title: sop.title,
      purpose: sop.purpose,
      riskLevel: sop.riskLevel,
      status: sop.status,
      cloudPlatform: sop.cloudPlatform,
      step1Action: sop.procedures[0]?.action || '',
    });
  };

  const handleSaveSopEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSop || !canManageOps) return;
    const trimmedTitle = editForm.title.trim();
    if (!trimmedTitle) return;
    const updatedProcedures = editingSop.procedures.map((p, idx) =>
      idx === 0 && editForm.step1Action.trim()
        ? { ...p, action: editForm.step1Action.trim() }
        : p
    );
    const nextDraft: StructuredSOP = {
      ...editingSop,
      title: trimmedTitle,
      purpose: editForm.purpose.trim(),
      riskLevel: editForm.riskLevel,
      status: editForm.status,
      cloudPlatform: editForm.cloudPlatform,
      procedures: updatedProcedures,
    };
    const nextVersion = bumpMinorVersion(editingSop.version);
    const diffSummary = computeSOPDiffSummary(editingSop, nextDraft);
    const nowIso = new Date().toISOString();
    const updatedSop: StructuredSOP = {
      ...nextDraft,
      version: nextVersion,
      updatedAt: nowIso.split('T')[0],
      isSeeded: false,
      versionHistory: [
        {
          version: nextVersion,
          date: nowIso.split('T')[0],
          timestamp: nowIso,
          author: userRole.replace('_', ' '),
          changes: diffSummary,
          diffSummary,
        },
        ...(editingSop.versionHistory || []),
      ],
    };
    setSopsList((prev) => {
      const next = prev.map((s) => (s.id === updatedSop.id ? updatedSop : s));
      savePersistedSOPs(resolvedTenant.id, next);
      return next;
    });
    setEditingSop(null);
    void persistSOP(updatedSop);
    showSyncToast(`Saved ${updatedSop.version} of "${updatedSop.title}" (${diffSummary}).`);
  };

  const handleToggleArchiveSop = (sop: StructuredSOP) => {
    if (!canManageOps) return;
    const nextStatus: SOPStatus = sop.status === 'deprecated' ? 'active' : 'deprecated';
    const updatedSop: StructuredSOP = {
      ...sop,
      status: nextStatus,
      updatedAt: new Date().toISOString().split('T')[0],
    };
    setSopsList((prev) => {
      const next = prev.map((s) => (s.id === updatedSop.id ? updatedSop : s));
      savePersistedSOPs(resolvedTenant.id, next);
      return next;
    });
    void persistSOP(updatedSop);
    showSyncToast(
      nextStatus === 'deprecated'
        ? `Archived SOP "${updatedSop.title}".`
        : `Restored SOP "${updatedSop.title}" to active.`
    );
  };

  const handleToggleArchiveSkill = (skill: ClaudeSkillPackage) => {
    if (!canManageOps) return;
    const nextStatus: ClaudeSkillPackage['approvalStatus'] =
      skill.approvalStatus === 'deprecated' ? 'active' : 'deprecated';
    const updatedSkill: ClaudeSkillPackage = {
      ...skill,
      approvalStatus: nextStatus,
    };
    setSkillsList((prev) => prev.map((s) => (s.id === updatedSkill.id ? updatedSkill : s)));
    void persistSkill(updatedSkill);
    if (!canPersistToCloud) {
      showSyncToast(
        nextStatus === 'deprecated'
          ? `Archived skill "${updatedSkill.name}" locally.`
          : `Restored skill "${updatedSkill.name}" locally.`
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !canDeleteItems) return;
    setIsDeleting(true);
    const { type, id, name } = deleteTarget;

    try {
      if (auth.currentUser) {
        if (type === 'sop') {
          await deleteSopFromDb(resolvedTenant.id, id);
        } else {
          await deleteSkillFromDb(resolvedTenant.id, id);
        }
      }
      if (type === 'sop') {
        setSopsList((prev) => {
          const next = prev.filter((s) => s.id !== id);
          savePersistedSOPs(resolvedTenant.id, next);
          return next;
        });
      } else {
        setSkillsList((prev) => prev.filter((s) => s.id !== id));
      }
      setDeleteTarget(null);
      showSyncToast(
        auth.currentUser
          ? `Deleted "${name}" from ${type === 'sop' ? 'SOP library' : 'skill library'}.`
          : `Removed "${name}" from local preview.`
      );
    } catch {
      showSyncToast('Could not delete item — check admin permissions and try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedLayer !== 'all' ||
    selectedCloud !== 'all' ||
    selectedRisk !== 'all' ||
    selectedStatus !== 'all' ||
    selectedSource !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedLayer('all');
    setSelectedCloud('all');
    setSelectedRisk('all');
    setSelectedStatus('all');
    setSelectedSource('all');
  };

  // Filtered SOPs
  const filteredSOPs = sopsList.filter((sop) => {
    const matchesSearch =
      sop.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      sop.purpose.toLowerCase().includes(searchQuery.toLowerCase()) ||
      sop.servicesInvolved.some((s) => s.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesLayer = selectedLayer === 'all' || sop.applicableMonitoringLayer === selectedLayer;
    const matchesCloud = selectedCloud === 'all' || sop.cloudPlatform === selectedCloud;
    const matchesRisk = selectedRisk === 'all' || sop.riskLevel === selectedRisk;
    const matchesStatus = selectedStatus === 'all' || sop.status === selectedStatus;
    const matchesSource = selectedSource === 'all' || sop.source === selectedSource;
    return matchesSearch && matchesLayer && matchesCloud && matchesRisk && matchesStatus && matchesSource;
  });

  // Filtered Skills
  const filteredSkills = skillsList.filter((skill) => {
    const matchesSearch =
      skill.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      skill.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      skill.tags.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesLayer = selectedLayer === 'all' || skill.monitoringLayer === selectedLayer;
    const matchesCloud = selectedCloud === 'all' || skill.platform === selectedCloud;
    const matchesRisk = selectedRisk === 'all' || skill.risk === selectedRisk;
    const matchesStatus =
      selectedStatus === 'all' ||
      selectedStatus === 'draft' ||
      skill.approvalStatus === selectedStatus;
    return matchesSearch && matchesLayer && matchesCloud && matchesRisk && matchesStatus;
  });

  // Filtered Documents
  const filteredDocs = documentsList.filter((doc) => {
    const matchesSearch =
      doc.fileName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doc.extractedSopTitle?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCloud = selectedCloud === 'all' || doc.associatedCloud === selectedCloud;
    return matchesSearch && matchesCloud;
  });

  return (
    <div className="space-y-6">
      {/* 1. Header Card with Title & Primary Actions */}
      <ConsoleCard padding="lg">
        <ConsoleCardHeader
          title={
            <span className="inline-flex flex-wrap items-center gap-2.5">
              <span>Skills &amp; SOPs Hub</span>
              <span className="text-[13px] font-normal text-[var(--hx-text-muted)] tabular-nums">
                {sopsList.length} SOPs · {skillsList.length} Skills
              </span>
              <DataSourceBadge source={isCloudSynced ? 'live' : 'demo'} compact />
            </span>
          }
          subtitle={`Operational runbook repository, document-to-SOP ingestion pipeline & agent skill packages · ${tenantName}`}
          action={
            <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0">
              {!isCloudSynced && (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--hx-text-muted)] px-2.5 py-1.5 rounded-full bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]">
                  <CloudOff className="w-3.5 h-3.5 text-[var(--hx-text-dim)]" />
                  <span>Local preview</span>
                </span>
              )}
              <button
                onClick={() => setIsSkillModalOpen(true)}
                className="h-10 px-4 rounded-full text-[13px] font-medium bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] hover:bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Archive className="w-3.5 h-3.5 text-[var(--hx-accent-secondary)]" />
                <span>Upload Skill</span>
              </button>

              <button
                onClick={() => setIsUploadModalOpen(true)}
                className="h-10 px-5 rounded-full text-[13px] font-semibold bg-[var(--hx-text-primary)] text-[var(--hx-bg)] hover:opacity-90 flex items-center gap-2 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>Upload SOP / Skill</span>
              </button>
            </div>
          }
        />
      </ConsoleCard>

      {syncNotice && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-xl bg-sky-500/10 border border-sky-500/25 text-xs text-sky-200 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
          <span>{syncNotice}</span>
        </div>
      )}

      {/* 2. Collapsible SOP / Skill Governance Model Explainer */}
      {(() => {
        const featuredSop =
          sopsList.find((s) => s.status === 'active') || sopsList[0];
        const activeSkillCount = skillsList.filter(
          (s) => s.approvalStatus !== 'deprecated'
        ).length;
        const featuredTitle = featuredSop ? featuredSop.title : 'Structured Runbook';
        const featuredLayer = featuredSop
          ? featuredSop.applicableMonitoringLayer
          : 'Cloud Operations';
        return (
          <CollapsibleCard
            buttonId="btn-toggle-gov-explainer"
            open={govExplainerOpen}
            onToggle={toggleGovExplainer}
            title={
              <span className="inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--hx-accent-primary)] shrink-0" />
                <span>Operational Governance Model</span>
              </span>
            }
            subtitle={`Live traceability from telemetry to recovery · ${sopsList.filter((s) => s.status === 'active').length} active SOPs · ${activeSkillCount} skills`}
          >
            {/* Chain Visualizer */}
            <div className="pt-4 flex flex-wrap items-center gap-2 text-xs">
              <div className="px-3 py-1.5 rounded-full bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] text-[var(--status-danger)] font-medium flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-danger)]" />
                <span>Signal: {featuredLayer}</span>
              </div>

              <ArrowRight className="w-3.5 h-3.5 text-[var(--hx-text-dim)] shrink-0" />

              <div className="px-3 py-1.5 rounded-full bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] text-[var(--status-warning)] font-medium flex items-center gap-1.5">
                <span>Incident Triage</span>
              </div>

              <ArrowRight className="w-3.5 h-3.5 text-[var(--hx-text-dim)] shrink-0" />

              <div className="px-3 py-1.5 rounded-full bg-[var(--hx-accent-primary-soft)] border border-[var(--border-brand)] text-[var(--hx-accent-primary)] font-medium flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[220px]">SOP: {featuredTitle}</span>
              </div>

              <ArrowRight className="w-3.5 h-3.5 text-[var(--hx-text-dim)] shrink-0" />

              <div className="px-3 py-1.5 rounded-full bg-[var(--status-info-bg)] border border-[var(--status-info-border)] text-[var(--status-info)] font-medium flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 shrink-0" />
                <span>Skills: {featuredSop?.skillsRequired.length ?? activeSkillCount} Linked</span>
              </div>

              <ArrowRight className="w-3.5 h-3.5 text-[var(--hx-text-dim)] shrink-0" />

              <div className="px-3 py-1.5 rounded-full bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-[var(--hx-text-primary)] font-medium">
                <span>Agent Execution</span>
              </div>

              <ArrowRight className="w-3.5 h-3.5 text-[var(--hx-text-dim)] shrink-0" />

              <div className="px-3 py-1.5 rounded-full bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-[var(--status-success)] font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Audit &amp; Verification</span>
              </div>
            </div>
          </CollapsibleCard>
        );
      })()}

      {/* 3. Active Document Processing Pipeline View (if triggered) */}
      {activeDocForWorkflow && (
        <DocumentProcessingWorkflow
          document={activeDocForWorkflow.doc}
          sopDraft={activeDocForWorkflow.sop}
          onOpenViewer={() => setActiveViewerData(activeDocForWorkflow)}
          onActivateSOP={(updatedSop) => {
            setSopsList((prev) => prev.map((s) => (s.id === updatedSop.id ? updatedSop : s)));
            void persistSOP(updatedSop);
            showSyncToast(`SOP "${updatedSop.title}" updated to ${updatedSop.status.replace('_', ' ')}.`);
          }}
          userRole={userRole}
        />
      )}

      {/* 4. SINGLE-ROW NAVIGATION TABS + More views dropdown (Part C #14) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[14px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]">
            {[
              { id: 'sops', label: 'SOPs', count: sopsList.length },
              { id: 'skills', label: 'Skills', count: skillsList.length },
              { id: 'versions', label: 'Versions', count: sopsList.reduce((acc, s) => acc + (s.versionHistory?.length || 0), 0) },
              { id: 'drift', label: 'Living SOP Drift', count: 'Live' }
            ].map((tab) => (
              <button
                key={tab.id}
                id={`sop-tab-${tab.id}`}
                type="button"
                onClick={() => { setActiveTab(tab.id as any); setMoreViewsOpen(false); }}
                className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                    : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
                }`}
              >
                <span>{tab.label}</span>
                <span className="text-[11px] font-mono text-[var(--hx-text-dim)] tabular-nums">
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="relative">
            <button
              id="sop-more-views-btn"
              type="button"
              onClick={() => setMoreViewsOpen((v) => !v)}
              className={`h-11 px-4 rounded-[14px] text-[13px] font-medium transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer border ${
                activeTab === 'documents' || activeTab === 'templates'
                  ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border-[var(--hx-border-strong)]'
                  : 'bg-[var(--hx-surface-inset)] text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border-[var(--hx-border)]'
              }`}
            >
              <span>
                {activeTab === 'documents'
                  ? `Documents (${documentsList.length})`
                  : activeTab === 'templates'
                  ? `Templates (${templatesList.length})`
                  : 'More views'}
              </span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${moreViewsOpen ? 'rotate-180' : ''}`} />
            </button>
            {moreViewsOpen && (
              <div className="absolute left-0 top-12 z-30 w-48 rounded-[16px] bg-[var(--hx-surface-raised)] border border-[var(--hx-border-strong)] shadow-2xl p-1.5 space-y-1">
                <button
                  type="button"
                  onClick={() => { setActiveTab('documents'); setMoreViewsOpen(false); }}
                  className={`w-full px-3 py-2 rounded-[10px] text-[13px] font-medium text-left cursor-pointer ${
                    activeTab === 'documents' ? 'bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)]' : 'text-[var(--hx-text-secondary)] hover:bg-[var(--hx-surface-inset)]'
                  }`}
                >
                  Documents ({documentsList.length})
                </button>
                <button
                  type="button"
                  onClick={() => { setActiveTab('templates'); setMoreViewsOpen(false); }}
                  className={`w-full px-3 py-2 rounded-[10px] text-[13px] font-medium text-left cursor-pointer ${
                    activeTab === 'templates' ? 'bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)]' : 'text-[var(--hx-text-secondary)] hover:bg-[var(--hx-surface-inset)]'
                  }`}
                >
                  Templates ({templatesList.length})
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Condensed / Expanded Toggle (Part C #13) */}
        <PillToggle
          size="sm"
          ariaLabel="SOP card density"
          value={cardDensity}
          onChange={changeCardDensity}
          options={[
            { id: 'condensed', label: 'Condensed' },
            { id: 'expanded', label: 'Expanded' },
          ]}
        />
      </div>

      {/* 5. Compact Search + Collapsible Secondary Filters */}
      <div className="p-4 sm:p-5 rounded-[20px] bg-[var(--hx-surface)] border border-[var(--hx-border)] space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Search */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search procedures, skills, commands, cloud services..."
              className="w-full bg-[#0A0C13] border border-white/10 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              id="sop-filters-toggle"
              aria-expanded={showFilters}
              onClick={toggleFilters}
              className={`h-8 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                showFilters || secondaryFilterCount > 0
                  ? 'bg-[#006CFF]/15 border-[#006CFF]/40 text-sky-300'
                  : 'bg-[#0A0C13] border-white/10 text-zinc-300 hover:text-white'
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

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="h-8 px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-200 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5 text-sky-400" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {showFilters && (
          <div id="sop-filters-drawer" className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center gap-2">
            <select
              value={selectedCloud}
              onChange={(e) => setSelectedCloud(e.target.value)}
              className="bg-[#0A0C13] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-sky-500"
            >
              <option value="all">All Platforms</option>
              <option value="AWS">AWS</option>
              <option value="Kubernetes">Kubernetes (EKS)</option>
              <option value="Hybrid">Hybrid</option>
            </select>

            <select
              value={selectedLayer}
              onChange={(e) => setSelectedLayer(e.target.value)}
              className="bg-[#0A0C13] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-sky-500"
            >
              <option value="all">All Monitoring Layers</option>
              <option value="Storage/Database">Storage / Database</option>
              <option value="Application/Middleware">Application / Middleware</option>
              <option value="Infrastructure/Virtualization">Infrastructure</option>
              <option value="Network">Network</option>
              <option value="Cloud">Cloud Services</option>
            </select>

            <select
              value={selectedRisk}
              onChange={(e) => setSelectedRisk(e.target.value)}
              className="bg-[#0A0C13] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-sky-500"
            >
              <option value="all">All Risk Levels</option>
              <option value="low">Low Risk</option>
              <option value="medium">Medium Risk</option>
              <option value="high">High Risk (Dual Signoff)</option>
            </select>

            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="bg-[#0A0C13] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-sky-500"
            >
              <option value="all">All Statuses</option>
              <option value="draft">Draft</option>
              <option value="pending_approval">Pending Approval</option>
              <option value="approved">Approved</option>
              <option value="active">Active</option>
              <option value="deprecated">Archived / Deprecated</option>
            </select>

            <select
              value={selectedSource}
              onChange={(e) => setSelectedSource(e.target.value)}
              className="bg-[#0A0C13] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-sky-500"
            >
              <option value="all">All Sources</option>
              <option value="uploaded_document">Uploaded Document</option>
              <option value="manually_created">Manually Created</option>
              <option value="ai_generated">AI Generated</option>
              <option value="imported">Imported</option>
            </select>
          </div>
        )}
      </div>

      {/* 6. TAB CONTENT: SOPs */}
      {activeTab === 'sops' && (
        filteredSOPs.length === 0 ? (
          <div className="p-10 rounded-2xl bg-[#07080D] border border-white/10 text-center space-y-3">
            <Search className="w-6 h-6 text-zinc-500 mx-auto" />
            <h3 className="text-sm font-semibold text-white">No matching SOPs found</h3>
            <p className="text-xs text-zinc-400 max-w-md mx-auto">
              Adjust your search terms or clear active filters to view all structured procedures.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#006CFF] hover:bg-[#2563EB] text-white transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset filters</span>
              </button>
            )}
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSOPs.map((sop) => {
            const matchedDoc = documentsList.find((d) => d.id === sop.sourceDocumentId);
            const isExpanded = cardDensity === 'expanded' || Boolean(expandedSopIds[sop.id]);
            return (
              <div
                key={sop.id}
                onClick={() => {
                  if (cardDensity === 'condensed') {
                    setExpandedSopIds((prev) => ({ ...prev, [sop.id]: !prev[sop.id] }));
                  }
                }}
                className="p-4 sm:p-5 rounded-2xl bg-[#07080D] border border-white/10 hover:border-sky-500/40 transition-all flex flex-col justify-between group shadow-md hover:shadow-sky-500/5 cursor-pointer"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-white/5 border border-white/10 text-zinc-300">
                        {sop.cloudPlatform}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-sky-500/15 text-sky-300 border border-sky-500/30">
                        {sop.applicableMonitoringLayer}
                      </span>
                      {sop.isSeeded && <DataSourceBadge source="demo" compact />}
                    </div>

                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                        sop.status === 'active'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : sop.status === 'approved'
                          ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                          : sop.status === 'deprecated'
                          ? 'bg-zinc-500/20 text-zinc-400 border border-zinc-500/30'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {sop.status === 'deprecated' ? 'archived' : sop.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div>
                    <h3 className="healix-card-title text-white group-hover:text-sky-300 transition-colors">
                      {sop.title}
                    </h3>
                    {isExpanded && (
                      <p className="text-xs text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                        {sop.purpose}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5 pt-1 text-xs">
                    <div className="flex items-center justify-between text-zinc-400">
                      <span>Procedures:</span>
                      <span className="font-semibold text-zinc-200">{sop.procedures.length} Steps</span>
                    </div>
                    <div className="flex items-center justify-between text-zinc-400">
                      <span>Skills Required:</span>
                      <span className="font-semibold text-zinc-200">{sop.skillsRequired.length} Skills</span>
                    </div>
                    <div className="flex items-center justify-between text-zinc-400">
                      <span>Risk Level:</span>
                      <span
                        className={`font-semibold uppercase text-[11px] ${
                          sop.riskLevel === 'high' ? 'text-rose-400' : 'text-amber-400'
                        }`}
                      >
                        {sop.riskLevel}
                      </span>
                    </div>
                    {sop.sourceDocumentName && (
                      <div className="flex items-center justify-between text-zinc-400 text-[11px]">
                        <span>Source Doc:</span>
                        <span className="text-sky-300 font-mono truncate max-w-[150px]">
                          {sop.sourceDocumentName}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-4 mt-4 border-t border-white/5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-zinc-500 font-mono mr-1">{sop.version}</span>
                    {canManageOps && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditSop(sop)}
                          aria-label={`Edit ${sop.title}`}
                          title="Edit SOP"
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-sky-300 hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleArchiveSop(sop)}
                          aria-label={sop.status === 'deprecated' ? `Restore ${sop.title}` : `Archive ${sop.title}`}
                          title={sop.status === 'deprecated' ? 'Restore to active' : 'Archive / Deprecate'}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-amber-300 hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          {sop.status === 'deprecated' ? (
                            <RotateCcw className="w-3.5 h-3.5" />
                          ) : (
                            <Archive className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </>
                    )}
                    {canDeleteItems && (
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ type: 'sop', id: sop.id, name: sop.title })
                        }
                        aria-label={`Delete ${sop.title}`}
                        title="Delete SOP"
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {matchedDoc && (
                      <button
                        type="button"
                        onClick={() => setActiveViewerData({ doc: matchedDoc, sop })}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#0D0E14] hover:bg-white/10 text-zinc-300 flex items-center gap-1 transition-colors cursor-pointer"
                        title="View Source Document & Extraction"
                      >
                        <Eye className="w-3 h-3 text-sky-400" />
                        <span>Compare</span>
                      </button>
                    )}

                    {canManageOps && (
                      <button
                        type="button"
                        onClick={() => setDeployWizardSop(sop)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 flex items-center gap-1 transition-colors cursor-pointer"
                        title="Deploy Autonomous Agent from this SOP"
                      >
                        <Bot className="w-3 h-3" />
                        <span>Deploy Agent</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const fallbackDoc = matchedDoc || {
                          id: sop.id,
                          fileName: sop.sourceDocumentName || 'SOP_Document.pdf',
                          fileSizeFormatted: '1.8 MB',
                          fileSizeBytes: 1800000,
                          format: 'pdf',
                          version: sop.version,
                          uploadedBy: sop.uploadedBy || 'Elena Vance',
                          uploadDate: sop.createdAt,
                          lastModified: sop.updatedAt,
                          processingStage: 'approved',
                          progressPercent: 100,
                          extractedSopId: sop.id,
                          extractedSopTitle: sop.title,
                          associatedSkills: sop.skillsRequired,
                          associatedMonitoringLayers: [sop.applicableMonitoringLayer],
                          associatedCloud: sop.cloudPlatform,
                          riskLevel: sop.riskLevel,
                          approvalStatus: 'approved',
                          rawTextPreview: `STANDARD OPERATING PROCEDURE: ${sop.title}\n${sop.purpose}`,
                          versionHistory: sop.versionHistory,
                          auditHistory: sop.auditHistory
                        };
                        setActiveDocForWorkflow({ doc: fallbackDoc, sop });
                      }}
                      className="px-3 py-1 rounded-lg text-[11px] font-semibold bg-sky-600/30 hover:bg-sky-600/50 border border-sky-500/40 text-sky-200 flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <span>Review SOP</span>
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        )
      )}

      {/* 7. TAB CONTENT: Skills */}
      {activeTab === 'skills' && (
        filteredSkills.length === 0 ? (
          <div className="p-10 rounded-2xl bg-[#07080D] border border-white/10 text-center space-y-3">
            <Cpu className="w-6 h-6 text-zinc-500 mx-auto" />
            <h3 className="text-sm font-semibold text-white">No matching skill packages</h3>
            <p className="text-xs text-zinc-400 max-w-md mx-auto">
              Try another keyword or reset your filters to inspect all automation skill packages.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#006CFF] hover:bg-[#2563EB] text-white transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset filters</span>
              </button>
            )}
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSkills.map((skill) => (
            <div
              key={skill.id}
              className="p-5 rounded-2xl bg-[#07080D] border border-white/10 hover:border-sky-500/40 transition-all flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-8 h-8 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-500/30 flex items-center justify-center">
                    <Cpu className="w-4 h-4" />
                  </div>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                      skill.approvalStatus === 'deprecated'
                        ? 'bg-zinc-500/20 text-zinc-400 border-zinc-500/30'
                        : skill.approvalStatus === 'pending_approval'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                        : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                    }`}
                  >
                    {skill.approvalStatus === 'deprecated'
                      ? 'Archived'
                      : skill.approvalStatus === 'pending_approval'
                      ? 'Pending'
                      : 'Active Skill'}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-white">{skill.name}</h3>
                  <p className="text-xs text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                    {skill.description}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {skill.awsServices.map((svc, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded text-[10px] font-mono bg-white/5 border border-white/10 text-zinc-300"
                    >
                      {svc}
                    </span>
                  ))}
                </div>

                <div className="space-y-1 text-xs text-zinc-400 pt-1">
                  <div className="flex items-center justify-between">
                    <span>Procedure Steps:</span>
                    <span className="font-semibold text-zinc-200">{skill.procedure.length} Actions</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Connectors:</span>
                    <span className="font-mono text-[11px] text-zinc-300">
                      {skill.requiredConnectors.join(', ')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-white/5 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1">
                  <span className="text-zinc-500 font-mono text-[11px] mr-1">{skill.version}</span>
                  {canManageOps && (
                    <button
                      type="button"
                      onClick={() => handleToggleArchiveSkill(skill)}
                      aria-label={
                        skill.approvalStatus === 'deprecated'
                          ? `Restore ${skill.name}`
                          : `Archive ${skill.name}`
                      }
                      title={
                        skill.approvalStatus === 'deprecated'
                          ? 'Restore skill'
                          : 'Archive / Deprecate skill'
                      }
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-amber-300 hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      {skill.approvalStatus === 'deprecated' ? (
                        <RotateCcw className="w-3.5 h-3.5" />
                      ) : (
                        <Archive className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  {canDeleteItems && (
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({ type: 'skill', id: skill.id, name: skill.name })
                      }
                      aria-label={`Delete ${skill.name}`}
                      title="Delete skill"
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <span className="text-sky-400 font-semibold truncate max-w-[140px]">
                  {skill.sourcePackageName}
                </span>
              </div>
            </div>
          ))}
        </div>
        )
      )}

      {/* 8. TAB CONTENT: Documents */}
      {activeTab === 'documents' && (
        filteredDocs.length === 0 ? (
          <div className="p-10 rounded-2xl bg-[#07080D] border border-white/10 text-center space-y-3">
            <FileText className="w-6 h-6 text-zinc-500 mx-auto" />
            <h3 className="text-sm font-semibold text-white">No matching uploaded documents</h3>
            <p className="text-xs text-zinc-400 max-w-md mx-auto">
              Clear active filters or upload a new SOP document to begin extraction.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#006CFF] hover:bg-[#2563EB] text-white transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset filters</span>
              </button>
            )}
          </div>
        ) : (
        <div className="space-y-3">
          {filteredDocs.map((doc) => {
            const matchedSop = sopsList.find((s) => s.id === doc.extractedSopId) || sopsList[0];
            return (
              <div
                key={doc.id}
                className="p-4 rounded-2xl bg-[#07080D] border border-white/10 hover:border-sky-500/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-sky-600/20 text-sky-300 border border-sky-500/30 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-white truncate">{doc.fileName}</h4>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-zinc-300 border border-white/10">
                        {doc.version}
                      </span>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                        {doc.processingStage}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Extracted SOP: <strong className="text-zinc-200">{doc.extractedSopTitle}</strong> • {doc.fileSizeFormatted} • Uploaded by {doc.uploadedBy}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => setActiveViewerData({ doc, sop: matchedSop })}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#0D0E14] hover:bg-white/10 border border-white/10 text-zinc-200 hover:text-white flex items-center gap-1.5 transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5 text-sky-400" />
                    <span>Side-by-Side Viewer</span>
                  </button>

                  <button
                    onClick={() => setActiveDocForWorkflow({ doc, sop: matchedSop })}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-sky-600/30 hover:bg-sky-600/50 border border-sky-500/40 text-sky-200 flex items-center gap-1.5 transition-colors"
                  >
                    <span>Pipeline Workflow</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        )
      )}

      {/* 9. TAB CONTENT: Templates */}
      {activeTab === 'templates' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templatesList.map((tmpl) => (
            <div
              key={tmpl.id}
              className="p-5 rounded-2xl bg-[#07080D] border border-white/10 hover:border-sky-500/40 transition-all flex flex-col justify-between space-y-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                    {tmpl.category}
                  </span>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-white/5 text-zinc-400">
                    {tmpl.risk} Risk
                  </span>
                </div>
                <h3 className="text-sm font-bold text-white">{tmpl.title}</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">{tmpl.description}</p>
              </div>

              <div className="pt-3 border-t border-white/5 flex items-center justify-between text-xs">
                <span className="text-zinc-500 font-mono text-[11px]">{tmpl.sampleFile}</span>
                <button
                  onClick={() => setIsUploadModalOpen(true)}
                  className="px-3 py-1 rounded-lg text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white transition-colors"
                >
                  Use Template
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 10. TAB CONTENT: Versions */}
      {activeTab === 'versions' && (
        <div className="p-5 rounded-2xl bg-[#07080D] border border-white/10 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
            Enterprise SOP Version Audit Trail
          </h3>
          <div className="space-y-3">
            {sopsList.flatMap((s) =>
              s.versionHistory.map((v, i) => (
                <div
                  key={`${s.id}-${i}`}
                  className="p-3.5 rounded-xl bg-[#151826] border border-white/5 flex items-center justify-between text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <strong className="text-white">{s.title}</strong>
                      <span className="font-mono text-sky-300 font-bold">{v.version}</span>
                    </div>
                    <p className="text-zinc-400 text-[11px]">{v.changes}</p>
                  </div>
                  <div className="text-right text-[11px] text-zinc-500">
                    <div>{v.date}</div>
                    <div>By: {v.author}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 10.5 TAB CONTENT: Living SOP Drift Detector */}
      {activeTab === 'drift' && (
        <LivingSOPDriftPanel
          tenantId={resolvedTenant.id}
          tenantName={tenantName}
          userRole={userRole}
          canManageOps={canManageOps}
          sopsList={sopsList}
          onNotify={showSyncToast}
          onApplySopUpdate={(finding: SOPDriftFinding) => {
            const matched = sopsList.find((s) => s.id === finding.sopId) || sopsList[0];
            if (matched) {
              const updatedProcedures = matched.procedures.map((proc, idx) =>
                idx === 0 || idx === 1
                  ? {
                      ...proc,
                      action: idx === 0 ? proc.action : finding.proposedStepText,
                      commandSnippet: finding.proposedCommandSnippet,
                    }
                  : proc
              );
              const nowIso = new Date().toISOString();
              const nextVersion = bumpMinorVersion(matched.version);
              const nextDraft: StructuredSOP = {
                ...matched,
                procedures: updatedProcedures,
              };
              const diffSummary = computeSOPDiffSummary(matched, nextDraft);
              const updatedSop: StructuredSOP = {
                ...nextDraft,
                version: nextVersion,
                updatedAt: nowIso.split('T')[0],
                isSeeded: false,
                versionHistory: [
                  {
                    version: nextVersion,
                    date: nowIso.split('T')[0],
                    timestamp: nowIso,
                    author: `Living SOP Sync (${finding.sourceIncidentId})`,
                    changes: finding.summary,
                    diffSummary,
                  },
                  ...matched.versionHistory,
                ],
              };
              setSopsList((prev) => {
                const next = prev.map((s) => (s.id === updatedSop.id ? updatedSop : s));
                savePersistedSOPs(resolvedTenant.id, next);
                return next;
              });
              void persistSOP(updatedSop);
              showSyncToast(
                `Synced "${updatedSop.title}" to ${nextVersion} (${diffSummary}).`
              );
            } else {
              showSyncToast(`Applied Living SOP update ${finding.proposedVersion}.`);
            }
          }}
        />
      )}

      {/* Modals */}
      <SOPDocumentUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onDocumentProcessed={handleDocumentProcessed}
        userRole={userRole}
        tenantName={tenantName}
        tenantId={activeTenant?.id}
      />

      <SkillUploadModal
        isOpen={isSkillModalOpen}
        onClose={() => setIsSkillModalOpen(false)}
        onSkillUploaded={handleSkillUploaded}
        userRole={userRole}
      />

      {activeViewerData && (
        <SOPDocumentViewerModal
          isOpen={true}
          onClose={() => setActiveViewerData(null)}
          document={activeViewerData.doc}
          sop={activeViewerData.sop}
          userRole={userRole}
          onApprove={() => {
            const approvedSop: StructuredSOP = {
              ...activeViewerData.sop,
              status: 'active',
              updatedAt: new Date().toISOString().split('T')[0],
            };
            const approvedDoc: UploadedSOPDocument = {
              ...activeViewerData.doc,
              approvalStatus: 'approved',
              processingStage: 'activated',
              progressPercent: 100,
              lastModified: new Date().toISOString().split('T')[0],
            };
            setSopsList((prev) => prev.map((s) => (s.id === approvedSop.id ? approvedSop : s)));
            setDocumentsList((prev) => prev.map((d) => (d.id === approvedDoc.id ? approvedDoc : d)));
            setActiveViewerData({ doc: approvedDoc, sop: approvedSop });
            void persistSOP(approvedSop);
            void persistDocument(approvedDoc);
            showSyncToast(`Promoted "${approvedSop.title}" to active.`);
          }}
        />
      )}

      {/* Edit SOP Modal */}
      {editingSop && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-sop-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingSop(null);
          }}
        >
          <form
            onSubmit={handleSaveSopEdit}
            className="w-full max-w-lg rounded-2xl bg-[#0B0D14] border border-white/10 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-sky-400" />
                <h2 id="edit-sop-modal-title" className="text-sm font-semibold text-white">
                  Edit Structured SOP
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingSop(null)}
                aria-label="Close edit modal"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="block font-medium text-zinc-300" htmlFor="edit-sop-title">
                  SOP Title
                </label>
                <input
                  id="edit-sop-title"
                  type="text"
                  required
                  value={editForm.title}
                  onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                  className="w-full rounded-xl bg-[#07080D] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-medium text-zinc-300" htmlFor="edit-sop-purpose">
                  Purpose &amp; Scope
                </label>
                <textarea
                  id="edit-sop-purpose"
                  rows={2}
                  value={editForm.purpose}
                  onChange={(e) => setEditForm((f) => ({ ...f, purpose: e.target.value }))}
                  className="w-full rounded-xl bg-[#07080D] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500 resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-medium text-zinc-300" htmlFor="edit-sop-step1">
                  Procedure Step 1 Action (tracked in Version Diff)
                </label>
                <input
                  id="edit-sop-step1"
                  type="text"
                  value={editForm.step1Action}
                  onChange={(e) => setEditForm((f) => ({ ...f, step1Action: e.target.value }))}
                  className="w-full rounded-xl bg-[#07080D] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="block font-medium text-zinc-300" htmlFor="edit-sop-risk">
                    Risk Level
                  </label>
                  <select
                    id="edit-sop-risk"
                    value={editForm.riskLevel}
                    onChange={(e) =>
                      setEditForm((f) => ({
                        ...f,
                        riskLevel: e.target.value as 'low' | 'medium' | 'high',
                      }))
                    }
                    className="w-full rounded-xl bg-[#07080D] border border-white/10 px-2.5 py-2 text-xs text-zinc-200 focus:outline-none focus:border-sky-500"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-medium text-zinc-300" htmlFor="edit-sop-status">
                    Status
                  </label>
                  <select
                    id="edit-sop-status"
                    value={editForm.status}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, status: e.target.value as SOPStatus }))
                    }
                    className="w-full rounded-xl bg-[#07080D] border border-white/10 px-2.5 py-2 text-xs text-zinc-200 focus:outline-none focus:border-sky-500"
                  >
                    <option value="draft">Draft</option>
                    <option value="testing">Testing</option>
                    <option value="pending_approval">Pending Approval</option>
                    <option value="approved">Approved</option>
                    <option value="active">Active</option>
                    <option value="deprecated">Archived / Deprecated</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-medium text-zinc-300" htmlFor="edit-sop-platform">
                    Platform
                  </label>
                  <select
                    id="edit-sop-platform"
                    value={editForm.cloudPlatform}
                    onChange={(e) =>
                      setEditForm((f) => ({
                        ...f,
                        cloudPlatform: e.target.value as CloudPlatform,
                      }))
                    }
                    className="w-full rounded-xl bg-[#07080D] border border-white/10 px-2.5 py-2 text-xs text-zinc-200 focus:outline-none focus:border-sky-500"
                  >
                    <option value="AWS">AWS</option>
                    <option value="Kubernetes">Kubernetes</option>
                    <option value="Hybrid">Hybrid</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-white/[0.08] bg-[#07080D] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingSop(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-zinc-300 hover:text-white bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-medium text-white bg-[#006CFF] hover:bg-[#2563EB] transition-colors cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Modal (Admin only — never window.confirm) */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isDeleting) setDeleteTarget(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-[#0B0D14] border border-rose-500/30 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-rose-400" />
                <h2 id="delete-confirm-title" className="text-sm font-semibold text-white">
                  Delete {deleteTarget.type === 'sop' ? 'SOP' : 'Skill Package'}
                </h2>
              </div>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                aria-label="Close delete confirmation"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-2 text-xs text-zinc-300 leading-relaxed">
              <p>
                Permanently delete{' '}
                <strong className="text-white">{deleteTarget.name}</strong> from the
                workspace library?
              </p>
              <p className="text-zinc-400">
                This action cannot be undone. To keep history for audits, consider archiving instead.
              </p>
            </div>

            <div className="px-5 py-3.5 border-t border-white/[0.08] bg-[#07080D] flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-zinc-300 hover:text-white bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-lg text-xs font-medium text-white bg-rose-600 hover:bg-rose-500 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 11. Deploy Custom Autonomous Agent Wizard Modal (SOP-bound) */}
      <DeployCustomAgentWizardModal
        isOpen={Boolean(deployWizardSop)}
        onClose={() => setDeployWizardSop(null)}
        onDeployAgent={async (agent) => {
          await saveCustomAgentToDb(agent);
          showSyncToast(
            `Autonomous agent "${agent.name}" deployed with ${agent.sopRuleTrigger.conditions.length} armed SOP rule trigger${agent.sopRuleTrigger.conditions.length > 1 ? 's' : ''}.`
          );
        }}
        tenant={resolvedTenant}
        userRole={userRole}
        availableSops={sopsList}
        preselectedSop={deployWizardSop}
      />
    </div>
  );
};
