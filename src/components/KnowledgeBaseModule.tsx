import React, { useState, useEffect, useMemo } from 'react';
import {
  UserRole,
  Tenant,
  KnowledgeArticle,
  KnowledgeLayer,
  KnowledgeSeverity
} from '../types';
import {
  canCreateEditKnowledge,
  canDeleteKnowledge,
  INITIAL_KNOWLEDGE_ARTICLES,
  ensureKnowledgeSeeded,
  subscribeKnowledgeArticles,
  saveKnowledgeArticleToDb,
  deleteKnowledgeArticleFromDb
} from '../lib/knowledgeData';
import { auth } from '../lib/firebase';
import { SOPLibraryView } from './sop/SOPLibraryView';
import { Z_INDEX } from '../lib/layers';
import { SeverityBadge } from './ui/SemanticBadges';
import { DataSourceBadge } from './ui/DataSourceBadge';
import { ConsoleCard, ConsoleCardHeader, PillToggle } from './ui/ConsoleSystem';
import {
  loadPersistedArticles,
  savePersistedArticles,
  loadPostmortemActions,
  savePostmortemActions,
  subscribePostmortemActions,
  savePostmortemActionToDb,
  deletePostmortemActionFromDb,
  addPostmortemAction,
  POSTMORTEM_UPDATED_EVENT,
  PostmortemActionItem,
} from '../lib/postmortemData';
import { ALL_ENGINEERS } from '../lib/onCallData';
import {
  BookOpen,
  FileText,
  Search,
  Plus,
  Filter,
  Layers,
  AlertTriangle,
  Calendar,
  Tag,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  Clock,
  User,
  Edit3,
  Trash2,
  Eye,
  Sparkles,
  ArrowRight,
  ChevronRight,
  X,
  Code,
  FileCode,
  Cpu,
  Server,
  Activity,
  Zap,
  Info,
  Check
} from 'lucide-react';

interface KnowledgeBaseModuleProps {
  userRole: UserRole;
  activeTenant: Tenant;
  onNavigateModule?: (moduleId: string) => void;
}

export const KnowledgeBaseModule: React.FC<KnowledgeBaseModuleProps> = ({
  userRole,
  activeTenant,
  onNavigateModule
}) => {
  // State
  const [activeHubTab, setActiveHubTab] = useState<'skills_sops' | 'articles'>('skills_sops');
  const [articles, setArticles] = useState<KnowledgeArticle[]>(() =>
    auth?.currentUser
      ? loadPersistedArticles(activeTenant.id) || []
      : loadPersistedArticles(activeTenant.id) || INITIAL_KNOWLEDGE_ARTICLES
  );
  const [actionItems, setActionItems] = useState<PostmortemActionItem[]>(
    () => loadPostmortemActions(activeTenant.id)
  );
  const [selectedArticleId, setSelectedArticleId] = useState<string>(
    () =>
      (auth?.currentUser
        ? loadPersistedArticles(activeTenant.id) || []
        : loadPersistedArticles(activeTenant.id) || INITIAL_KNOWLEDGE_ARTICLES)[0]?.id || ''
  );
  const [newActionOwnerId, setNewActionOwnerId] = useState<string>(ALL_ENGINEERS[0]?.id || 'eng-1');
  const [newActionDueDate, setNewActionDueDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  });
  const [customActionText, setCustomActionText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [layerFilter, setLayerFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [dateRangeFilter, setDateRangeFilter] = useState<string>('all'); // all, 24h, 7d, 30d
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  // Editor Modal State
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<Partial<KnowledgeArticle> | null>(null);
  const [editorTagsInput, setEditorTagsInput] = useState('');
  const [editorPreventiveInput, setEditorPreventiveInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Toast feedback
  const [feedbackToast, setFeedbackToast] = useState<{ message: string; type: 'success' | 'error' | 'warning' } | null>(null);

  // Permissions
  const canEdit = canCreateEditKnowledge(userRole);
  const canDelete = canDeleteKnowledge(userRole);

  // Real-time synchronization with Firestore (and localStorage when signed out)
  useEffect(() => {
    let active = true;
    const onPmUpdate = () => {
      if (!auth?.currentUser) {
        const next = loadPersistedArticles(activeTenant.id);
        if (next) setArticles(next);
        setActionItems(loadPostmortemActions(activeTenant.id));
      }
    };
    window.addEventListener(POSTMORTEM_UPDATED_EVENT, onPmUpdate);

    void ensureKnowledgeSeeded(activeTenant.id);
    const unsubArticles = subscribeKnowledgeArticles(activeTenant.id, (loaded) => {
      if (!active) return;
      setArticles(loaded);
      savePersistedArticles(activeTenant.id, loaded);
      setSelectedArticleId((prev) => (loaded.some((a) => a.id === prev) ? prev : loaded[0]?.id || ''));
    });
    const unsubActions = subscribePostmortemActions(activeTenant.id, (items) => {
      if (!active) return;
      setActionItems(items);
    });

    return () => {
      active = false;
      window.removeEventListener(POSTMORTEM_UPDATED_EVENT, onPmUpdate);
      unsubArticles();
      unsubActions();
    };
  }, [activeTenant.id]);

  const showToast = (message: string, type: 'success' | 'error' | 'warning' = 'success') => {
    setFeedbackToast({ message, type });
    setTimeout(() => setFeedbackToast(null), 4000);
  };

  // Collect All Unique Tags
  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    articles.forEach((a) => a.tags?.forEach((t) => tagSet.add(t)));
    return Array.from(tagSet);
  }, [articles]);

  // Filtered Articles List
  const filteredArticles = useMemo(() => {
    return articles.filter((a) => {
      const matchesSearch =
        a.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.summary.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.author.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.contentMarkdown.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (a.sourceIncidentId && a.sourceIncidentId.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesType = typeFilter === 'all' || a.type === typeFilter;
      const matchesLayer = layerFilter === 'all' || a.layer === layerFilter;
      const matchesSeverity = severityFilter === 'all' || a.severity === severityFilter;
      const matchesTag = !selectedTag || a.tags?.includes(selectedTag);

      // Date filtering
      let matchesDate = true;
      if (dateRangeFilter !== 'all') {
        const articleDate = new Date(a.createdAt).getTime();
        const now = new Date('2026-08-25T22:33:00Z').getTime();
        const diffHours = (now - articleDate) / (1000 * 60 * 60);

        if (dateRangeFilter === '24h') matchesDate = diffHours <= 24;
        else if (dateRangeFilter === '7d') matchesDate = diffHours <= 24 * 7;
        else if (dateRangeFilter === '30d') matchesDate = diffHours <= 24 * 30;
      }

      return matchesSearch && matchesType && matchesLayer && matchesSeverity && matchesTag && matchesDate;
    });
  }, [articles, searchQuery, typeFilter, layerFilter, severityFilter, selectedTag, dateRangeFilter]);

  // Selected Article Object
  const selectedArticle = useMemo(() => {
    return articles.find((a) => a.id === selectedArticleId) || filteredArticles[0] || articles[0];
  }, [articles, selectedArticleId, filteredArticles]);

  // Handlers for Article Creation / Edit
  const handleOpenCreateNew = () => {
    if (!canEdit) {
      showToast('Permission Denied: Only Ops Engineers, Approvers, and Tenant Admins can create knowledge articles.', 'error');
      return;
    }

    setEditingArticle({
      id: `kb-doc-${Date.now()}`,
      tenantId: activeTenant.id,
      type: 'runbook_guide',
      title: '',
      summary: '',
      contentMarkdown: `## Overview\nDescribe the operational scenario, architecture, or diagnostic workflow.\n\n## Step-by-Step Procedure\n1. Check current system telemetry and log streams.\n2. Execute remediation command.\n\n## Verification\nEnsure metrics return to normal SLA thresholds.`,
      layer: 'Application',
      severity: 'medium',
      tags: ['Operational Guide', 'Application'],
      author: userRole === 'tenant_admin' ? 'Marcus Vance' : userRole === 'approver' ? 'Elena Rostova' : 'Alex Mercer',
      authorEmail: `${userRole}@apexfintech.internal`,
      authorRole: userRole,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      viewCount: 1,
      isVerified: true
    });
    setEditorTagsInput('Operational Guide, Application');
    setEditorPreventiveInput('');
    setIsEditorOpen(true);
  };

  const handleOpenEditArticle = (article: KnowledgeArticle) => {
    if (!canEdit) {
      showToast('Permission Denied: Viewers and Auditors have read-only access to the knowledge base.', 'error');
      return;
    }

    setEditingArticle({ ...article });
    setEditorTagsInput(article.tags?.join(', ') || '');
    setEditorPreventiveInput(article.preventiveActions?.join('\n') || '');
    setIsEditorOpen(true);
  };

  const handleSaveArticle = async () => {
    if (!editingArticle || !editingArticle.title?.trim() || !editingArticle.summary?.trim()) {
      showToast('Please provide an article title and summary.', 'error');
      return;
    }

    setIsSaving(true);
    const parsedTags = editorTagsInput
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    const parsedPreventive = editorPreventiveInput
      .split('\n')
      .map((p) => p.trim())
      .filter((p) => p.length > 0);

    const articleToSave: KnowledgeArticle = {
      id: editingArticle.id || `kb-art-${Date.now()}`,
      tenantId: editingArticle.tenantId || activeTenant.id,
      type: editingArticle.type || 'runbook_guide',
      title: editingArticle.title,
      summary: editingArticle.summary,
      contentMarkdown: editingArticle.contentMarkdown || '',
      layer: editingArticle.layer || 'Application',
      severity: editingArticle.severity || 'medium',
      tags: parsedTags,
      sourceIncidentId: editingArticle.sourceIncidentId || undefined,
      sourceIncidentTitle: editingArticle.sourceIncidentTitle || undefined,
      author: editingArticle.author || 'Engineering Team',
      authorEmail: editingArticle.authorEmail || 'ops@apexfintech.internal',
      authorRole: editingArticle.authorRole || userRole,
      createdAt: editingArticle.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      viewCount: editingArticle.viewCount || 1,
      isVerified: true,
      rootCauseCategory: editingArticle.rootCauseCategory || undefined,
      preventiveActions: parsedPreventive.length > 0 ? parsedPreventive : undefined,
      resolutionTimeMinutes: editingArticle.resolutionTimeMinutes || undefined,
      isSeeded: editingArticle.isSeeded ?? false,
    };

    // Update Local State & Persist
    const exists = articles.some((a) => a.id === articleToSave.id);
    const updatedList = exists
      ? articles.map((a) => (a.id === articleToSave.id ? articleToSave : a))
      : [articleToSave, ...articles];

    setArticles(updatedList);
    savePersistedArticles(activeTenant.id, updatedList);
    setSelectedArticleId(articleToSave.id);

    // Save to Firestore
    await saveKnowledgeArticleToDb(articleToSave, activeTenant.id);

    setIsSaving(false);
    setIsEditorOpen(false);
    showToast(`Saved article: "${articleToSave.title}"`, 'success');
  };

  const [pendingDeleteArticle, setPendingDeleteArticle] = useState<KnowledgeArticle | null>(null);

  const handleDeleteArticle = (articleId: string) => {
    if (!canDelete) {
      showToast('Permission Denied: Only Tenant Admins can delete knowledge articles.', 'error');
      return;
    }

    const target = articles.find((a) => a.id === articleId);
    if (!target) return;
    setPendingDeleteArticle(target);
  };

  const confirmDeleteArticle = async () => {
    if (!pendingDeleteArticle) return;
    const target = pendingDeleteArticle;
    setPendingDeleteArticle(null);
    const filtered = articles.filter((a) => a.id !== target.id);
    setArticles(filtered);
    savePersistedArticles(activeTenant.id, filtered);
    if (selectedArticleId === target.id) {
      setSelectedArticleId(filtered[0]?.id || '');
    }
    await deleteKnowledgeArticleFromDb(target.id, activeTenant.id);
    showToast(`Deleted article: "${target.title}"`, 'warning');
  };

  const handleConvertActionToChecklist = (article: KnowledgeArticle, text: string) => {
    const owner = ALL_ENGINEERS.find((e) => e.id === newActionOwnerId) || ALL_ENGINEERS[0];
    const next = addPostmortemAction(activeTenant.id, {
      articleId: article.id,
      sourceIncidentId: article.sourceIncidentId,
      text: text.trim(),
      ownerId: owner.id,
      ownerName: owner.name,
      dueDate: newActionDueDate,
    });
    setActionItems(next);
    showToast(`Added action item assigned to ${owner.name} (due ${newActionDueDate}).`, 'success');
  };

  const handleToggleChecklistItem = (id: string) => {
    const target = actionItems.find((it) => it.id === id);
    if (!target) return;
    const updated = { ...target, completed: !target.completed };
    const next = actionItems.map((it) => (it.id === id ? updated : it));
    setActionItems(next);
    savePostmortemActions(activeTenant.id, next);
    void savePostmortemActionToDb(activeTenant.id, updated);
  };

  const handleUpdateChecklistOwner = (id: string, ownerId: string) => {
    const owner = ALL_ENGINEERS.find((e) => e.id === ownerId);
    const target = actionItems.find((it) => it.id === id);
    if (!owner || !target) return;
    const updated = { ...target, ownerId: owner.id, ownerName: owner.name };
    const next = actionItems.map((it) => (it.id === id ? updated : it));
    setActionItems(next);
    savePostmortemActions(activeTenant.id, next);
    void savePostmortemActionToDb(activeTenant.id, updated);
  };

  const handleUpdateChecklistDue = (id: string, dueDate: string) => {
    const target = actionItems.find((it) => it.id === id);
    if (!target) return;
    const updated = { ...target, dueDate };
    const next = actionItems.map((it) => (it.id === id ? updated : it));
    setActionItems(next);
    savePostmortemActions(activeTenant.id, next);
    void savePostmortemActionToDb(activeTenant.id, updated);
  };

  const handleDeleteChecklistItem = (id: string) => {
    const next = actionItems.filter((it) => it.id !== id);
    setActionItems(next);
    savePostmortemActions(activeTenant.id, next);
    void deletePostmortemActionFromDb(activeTenant.id, id);
  };

  // Helper for Layer Icon
  const getLayerIcon = (layer: string) => {
    switch (layer) {
      case 'AI Workloads':
        return <Sparkles className="w-3.5 h-3.5 text-sky-400" />;
      case 'Network':
        return <Activity className="w-3.5 h-3.5 text-blue-400" />;
      case 'Hardware':
        return <Server className="w-3.5 h-3.5 text-amber-400" />;
      case 'OS':
        return <Cpu className="w-3.5 h-3.5 text-emerald-400" />;
      case 'Application':
        return <Code className="w-3.5 h-3.5 text-blue-400" />;
      default:
        return <Layers className="w-3.5 h-3.5 text-zinc-400" />;
    }
  };

  // Helper for Severity Badge (distinct sharp uppercase Severity family badge)
  const getSeverityBadge = (severity: string) => (
    <SeverityBadge severity={severity} />
  );

  return (
    <div id="knowledge-base-module" className="space-y-6 text-zinc-100">
      {/* Toast Feedback */}
      {feedbackToast && (
        <div
          id="kb-feedback-toast"
          className={`fixed bottom-6 right-6 ${Z_INDEX.TOAST} px-4 py-3 rounded-xl shadow-2xl border flex items-center gap-3 max-w-md ${
            feedbackToast.type === 'error'
              ? 'bg-[#0B0D14] text-rose-200 border-rose-500/35'
              : feedbackToast.type === 'warning'
              ? 'bg-[#0B0D14] text-amber-200 border-amber-500/35'
              : 'bg-[#0B0D14] text-emerald-200 border-emerald-500/35'
          }`}
        >
          {feedbackToast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : feedbackToast.type === 'warning' ? (
            <Info className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span className="text-xs font-medium leading-snug">{feedbackToast.message}</span>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {pendingDeleteArticle && (
        <div
          className={`fixed inset-0 ${Z_INDEX.MODAL} bg-black/75 backdrop-blur-sm flex items-center justify-center p-4`}
          onClick={() => setPendingDeleteArticle(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#07080D] border border-white/[0.12] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-rose-500/10 border border-rose-500/25 flex items-center justify-center text-rose-400 shrink-0">
                <Trash2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-white">Delete Knowledge Article</h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  Are you sure you want to permanently delete <span className="text-zinc-200 font-medium">"{pendingDeleteArticle.title}"</span>? This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => setPendingDeleteArticle(null)}
                className="h-9 px-4 rounded-lg bg-[#0B0D14] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-zinc-300 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteArticle}
                className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-medium text-white transition-colors cursor-pointer"
              >
                Delete Article
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Hub View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PillToggle
          ariaLabel="Knowledge hub section"
          value={activeHubTab}
          onChange={setActiveHubTab}
          options={[
            { id: 'skills_sops', label: 'Skills & SOPs Hub', icon: <Sparkles className="w-3.5 h-3.5" /> },
            { id: 'articles', label: 'Articles & Postmortems', icon: <BookOpen className="w-3.5 h-3.5" /> },
          ]}
        />

        <div className="text-[13px] text-[var(--hx-text-muted)] shrink-0">
          Tenant: <span className="text-[var(--hx-text-primary)] font-medium">{activeTenant.name}</span>
        </div>
      </div>

      {activeHubTab === 'skills_sops' ? (
        <SOPLibraryView
          userRole={userRole}
          tenantName={activeTenant.name}
          activeTenant={activeTenant}
        />
      ) : (
        <div className="space-y-6">
          {/* Header Bar */}
          <ConsoleCard padding="lg" className="space-y-4">
            <ConsoleCardHeader
              title={
                <span className="inline-flex flex-wrap items-center gap-2.5">
                  <span>Knowledge Base &amp; Postmortems</span>
                  <span className="text-[13px] font-normal text-[var(--hx-text-muted)] tabular-nums">
                    {articles.length} docs
                  </span>
                  {articles.some((a) => a.isSeeded) && <DataSourceBadge source="demo" compact />}
                </span>
              }
              subtitle="Searchable postmortems, architecture notes, and verified root cause guides."
              action={
                <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0">
            {/* RBAC Role Indicator */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-h-9 px-3 py-1.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] text-xs max-w-full">
              <span className="text-zinc-400">Access:</span>
              <span className="font-medium text-zinc-200 capitalize">{userRole.replace('_', ' ')}</span>
              {canEdit ? (
                <span className="flex items-center gap-1 text-emerald-400 font-medium ml-1">
                  <Edit3 className="w-3.5 h-3.5" /> Editor
                </span>
              ) : (
                <span className="flex items-center gap-1 text-zinc-400 font-medium ml-1">
                  <Eye className="w-3.5 h-3.5" /> Read Only
                </span>
              )}
            </div>

            {/* Create Article Button */}
            {canEdit && (
              <button
                id="btn-create-knowledge-article"
                onClick={handleOpenCreateNew}
                className="h-10 px-5 rounded-full bg-[var(--hx-text-primary)] text-[var(--hx-bg)] hover:opacity-90 text-[13px] font-semibold flex items-center gap-2 transition-opacity cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>New Knowledge Doc</span>
              </button>
            )}
                </div>
              }
            />

        {/* Global Filter Bar */}
        <div className="pt-4 border-t border-[var(--hx-border)] flex flex-wrap items-center gap-2.5">
          {/* Search */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--hx-text-muted)]" />
            <input
              type="text"
              placeholder="Search postmortems, RCA summaries, runbooks, or incident IDs (e.g. INC-042)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-[12px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-primary)] placeholder-[var(--hx-text-dim)] focus:outline-none focus:border-[var(--hx-accent-primary)]"
            />
          </div>

          {/* Doc Type Filter */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 rounded-[12px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-secondary)] focus:outline-none focus:border-[var(--hx-accent-primary)]"
          >
            <option value="all">All Document Types</option>
            <option value="postmortem">Postmortems (Auto-Stubbed)</option>
            <option value="runbook_guide">Operational Runbooks</option>
            <option value="architecture_note">Architecture Notes</option>
            <option value="troubleshooting">Troubleshooting Guides</option>
          </select>

          {/* Layer Filter */}
          <select
            value={layerFilter}
            onChange={(e) => setLayerFilter(e.target.value)}
            className="px-3 py-2 rounded-[12px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-secondary)] focus:outline-none focus:border-[var(--hx-accent-primary)]"
          >
            <option value="all">All System Layers</option>
            <option value="Network">Network Layer</option>
            <option value="Hardware">Hardware Layer</option>
            <option value="OS">OS & Kernel Layer</option>
            <option value="Application">Application Layer</option>
            <option value="UI">UI & Frontend</option>
            <option value="AI Workloads">AI Workloads Layer</option>
          </select>

          {/* Severity Filter */}
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="px-3 py-2 rounded-[12px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-secondary)] focus:outline-none focus:border-[var(--hx-accent-primary)]"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          {/* Date Range Filter */}
          <select
            value={dateRangeFilter}
            onChange={(e) => setDateRangeFilter(e.target.value)}
            className="px-3 py-2 rounded-[12px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-secondary)] focus:outline-none focus:border-[var(--hx-accent-primary)]"
          >
            <option value="all">Anytime</option>
            <option value="24h">Past 24 Hours</option>
            <option value="7d">Past 7 Days</option>
            <option value="30d">Past 30 Days</option>
          </select>

          {/* Tag Filter Chip if Active */}
          {selectedTag && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)] border border-[var(--border-brand)]">
              <Tag className="w-3 h-3" />
              Tag: {selectedTag}
              <button
                onClick={() => setSelectedTag(null)}
                className="hover:opacity-80 ml-0.5 cursor-pointer"
                title="Clear tag filter"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
        </div>
          </ConsoleCard>

      {/* Main Two-Pane Knowledge Explorer */}
      <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
        {/* Left Pane: Article List (40% width on desktop) */}
        <div id="kb-article-list" className="w-full md:w-[380px] lg:w-[440px] shrink-0 border-b md:border-b-0 md:border-r border-white/[0.08] flex flex-col bg-[#07080D] overflow-y-auto divide-y divide-white/[0.07] max-h-[260px] md:max-h-none">
          <div className="p-3 bg-[#0D0E14] text-xs text-zinc-400 font-semibold uppercase tracking-wider flex items-center justify-between sticky top-0 z-10 border-b border-white/[0.08]">
            <span>Knowledge Base ({filteredArticles.length})</span>
            <span className="text-[11px] font-normal text-zinc-500">Auto-synced</span>
          </div>

          {filteredArticles.length === 0 ? (
            <div className="p-8 text-center text-zinc-500 text-xs">
              <BookOpen className="w-8 h-8 mx-auto mb-2 text-zinc-600" />
              No matching knowledge articles or postmortems found. Try clearing your filters.
            </div>
          ) : (
            filteredArticles.map((article) => {
              const isSelected = selectedArticle?.id === article.id;
              const isPostmortem = article.type === 'postmortem';

              return (
                <div
                  key={article.id}
                  id={`kb-item-${article.id}`}
                  onClick={() => setSelectedArticleId(article.id)}
                  className={`p-4 transition-colors cursor-pointer hover:bg-white/[0.03] ${
                    isSelected ? 'bg-[#006CFF]/[0.1] ring-1 ring-inset ring-[#006CFF]/30' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {isPostmortem ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-950 text-sky-300 border border-sky-800">
                          POSTMORTEM
                        </span>
                      ) : article.type === 'runbook_guide' ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-950 text-teal-300 border border-teal-800">
                          RUNBOOK
                        </span>
                      ) : article.type === 'architecture_note' ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-950 text-blue-300 border border-blue-800">
                          ARCH NOTE
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-950 text-amber-300 border border-amber-800">
                          TROUBLESHOOT
                        </span>
                      )}

                      <span className="flex items-center gap-1 text-[11px] text-zinc-300 font-medium ml-1">
                        {getLayerIcon(article.layer)}
                        {article.layer}
                      </span>
                    </div>

                    {getSeverityBadge(article.severity)}
                  </div>

                  <h3 className="text-sm font-bold text-white mt-2 leading-snug line-clamp-2">
                    {article.title}
                  </h3>

                  <p className="text-xs text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                    {article.summary}
                  </p>

                  {/* Linked Incident Badge */}
                  {article.sourceIncidentId && (
                    <div className="mt-2 flex items-center gap-1.5 text-[11px] text-blue-300 bg-blue-950/40 px-2 py-1 rounded border border-blue-900/50 w-fit">
                      <ExternalLink className="w-3 h-3 text-blue-400" />
                      <span>Linked Incident: <strong>{article.sourceIncidentId}</strong></span>
                    </div>
                  )}

                  {/* Meta Details */}
                  <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500 font-mono gap-2">
                    <span className="flex items-center gap-1 min-w-0 truncate">
                      <User className="w-3 h-3 shrink-0" />
                      <span className="truncate">{article.author}</span>
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {article.isSeeded && <DataSourceBadge source="demo" compact />}
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(article.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Pane: Full Article Reader & Actions */}
        <div id="kb-article-reader" className="flex-1 flex flex-col min-w-0 bg-[#0D0E14] overflow-y-auto p-6 lg:p-8">
          {selectedArticle ? (
            <div className="max-w-4xl w-full mx-auto space-y-6">
              {/* Document Top Actions & Meta */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wider bg-[#0B0D14] text-teal-300 border border-teal-500/30">
                    {selectedArticle.type.replace('_', ' ')}
                  </span>
                  <span className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs bg-[#07080D] border border-white/[0.08] text-zinc-300">
                    {getLayerIcon(selectedArticle.layer)}
                    {selectedArticle.layer} Layer
                  </span>
                  {getSeverityBadge(selectedArticle.severity)}
                  {selectedArticle.isVerified && (
                    <span className="flex items-center gap-1 px-2 py-0.5 rounded text-xs text-emerald-300 bg-emerald-950/60 border border-emerald-800/60">
                      <ShieldCheck className="w-3.5 h-3.5" /> Peer Verified
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {/* Edit Button */}
                  {canEdit && (
                    <button
                      id="btn-edit-selected-article"
                      onClick={() => handleOpenEditArticle(selectedArticle)}
                      className="px-3 py-1.5 rounded-lg bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-200 border border-white/[0.12] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-zinc-400" />
                      Edit Doc
                    </button>
                  )}

                  {/* Delete Button (Tenant Admin Only) */}
                  {canDelete && (
                    <button
                      id="btn-delete-selected-article"
                      onClick={() => handleDeleteArticle(selectedArticle.id)}
                      className="p-1.5 rounded-lg bg-[#0B0D14] hover:bg-rose-950 text-zinc-400 hover:text-rose-300 border border-white/[0.12] hover:border-rose-800 transition-colors cursor-pointer"
                      title="Delete article"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Title & RCA Header */}
              <div>
                <h2 className="text-xl font-semibold text-white tracking-tight leading-snug">
                  {selectedArticle.title}
                </h2>

                {/* Author & Timestamp Bar */}
                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-zinc-400 font-mono">
                  <span className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-teal-400" />
                    Author: <strong className="text-zinc-200">{selectedArticle.author}</strong> ({selectedArticle.authorRole})
                  </span>
                  <span>&bull;</span>
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-zinc-500" />
                    Published: {new Date(selectedArticle.createdAt).toLocaleString()}
                  </span>
                  {selectedArticle.resolutionTimeMinutes && (
                    <>
                      <span>&bull;</span>
                      <span className="flex items-center gap-1.5 text-amber-300">
                        <Clock className="w-3.5 h-3.5" />
                        MTTR: {selectedArticle.resolutionTimeMinutes} mins
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Source Incident Link Banner */}
              {selectedArticle.sourceIncidentId && (
                <div className="p-4 rounded-xl bg-blue-950/30 border border-blue-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-900 text-blue-200">
                        Auto-Stubbed Postmortem
                      </span>
                      <span className="text-xs font-semibold text-zinc-200">
                        Source Incident: {selectedArticle.sourceIncidentId}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-400 mt-1">
                      {selectedArticle.sourceIncidentTitle || 'System Incident telemetry and RCA trace'}
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      if (onNavigateModule) onNavigateModule('correlation');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 self-start sm:self-auto transition-colors cursor-pointer"
                  >
                    View Source Incident
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Summary Card */}
              <div className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08]">
                <div className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-teal-400" />
                  Executive Summary
                </div>
                <p className="text-sm text-zinc-200 leading-relaxed">
                  {selectedArticle.summary}
                </p>
              </div>

              {/* Root Cause & Preventive Action Callout if available */}
              {(selectedArticle.rootCauseCategory || selectedArticle.preventiveActions) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {selectedArticle.rootCauseCategory && (
                    <div className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08]">
                      <div className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-1">
                        Root Cause Category
                      </div>
                      <div className="text-sm font-semibold text-zinc-200">
                        {selectedArticle.rootCauseCategory}
                      </div>
                    </div>
                  )}

                  {selectedArticle.preventiveActions && (
                    <div className="p-4 rounded-xl bg-[#07080D] border border-white/[0.08] space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                          Preventive Guardrails
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px]">
                          <select
                            aria-label="Default owner for new action items"
                            value={newActionOwnerId}
                            onChange={(e) => setNewActionOwnerId(e.target.value)}
                            className="bg-[#0D0E14] border border-white/10 rounded px-1.5 py-0.5 text-zinc-200"
                          >
                            {ALL_ENGINEERS.map((eng) => (
                              <option key={eng.id} value={eng.id}>{eng.name}</option>
                            ))}
                          </select>
                          <input
                            aria-label="Default due date for new action items"
                            type="date"
                            value={newActionDueDate}
                            onChange={(e) => setNewActionDueDate(e.target.value)}
                            className="bg-[#0D0E14] border border-white/10 rounded px-1.5 py-0.5 text-zinc-200 font-mono"
                          />
                        </div>
                      </div>
                      <ul className="text-xs text-zinc-300 space-y-1.5 mt-1">
                        {selectedArticle.preventiveActions.map((action, idx) => (
                          <li key={idx} className="flex items-start justify-between gap-2">
                            <span className="flex items-start gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                              <span>{action}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => handleConvertActionToChecklist(selectedArticle, action)}
                              className="px-2 py-0.5 rounded bg-sky-600/25 hover:bg-sky-600/40 border border-sky-500/35 text-sky-300 text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              + Track
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Interactive Postmortem Action Items Checklist (Part A #3) */}
              {(() => {
                const articleItems = actionItems.filter((it) => it.articleId === selectedArticle.id);
                if (selectedArticle.type !== 'postmortem' && articleItems.length === 0) return null;
                return (
                  <div id="postmortem-checklist-panel" className="p-4 rounded-xl bg-[#07080D] border border-sky-500/25 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300">
                          Action Items Checklist ({articleItems.filter((i) => i.completed).length}/{articleItems.length} Complete)
                        </h3>
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          Tracked with assigned owner and due date, persisted across navigation and reload.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        id="input-new-action-item"
                        type="text"
                        placeholder="Add follow-up action item..."
                        value={customActionText}
                        onChange={(e) => setCustomActionText(e.target.value)}
                        className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-[#0D0E14] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                      />
                      <select
                        value={newActionOwnerId}
                        onChange={(e) => setNewActionOwnerId(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0D0E14] border border-white/10 text-xs text-zinc-200"
                      >
                        {ALL_ENGINEERS.map((eng) => (
                          <option key={eng.id} value={eng.id}>{eng.name}</option>
                        ))}
                      </select>
                      <input
                        type="date"
                        value={newActionDueDate}
                        onChange={(e) => setNewActionDueDate(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0D0E14] border border-white/10 text-xs text-zinc-200 font-mono"
                      />
                      <button
                        id="btn-add-action-item"
                        type="button"
                        onClick={() => {
                          if (!customActionText.trim()) return;
                          handleConvertActionToChecklist(selectedArticle, customActionText);
                          setCustomActionText('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#006CFF] hover:bg-[#1E7BFF] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Add Item
                      </button>
                    </div>

                    {articleItems.length === 0 ? (
                      <p className="text-xs text-zinc-500 italic">
                        No tracked action items yet. Click "+ Track" above or add one here.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {articleItems.map((it) => (
                          <div
                            key={it.id}
                            className="p-2.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <label className="flex items-center gap-2 flex-1 min-w-[200px] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={it.completed}
                                onChange={() => handleToggleChecklistItem(it.id)}
                                className="rounded accent-emerald-500 cursor-pointer"
                              />
                              <span className={it.completed ? 'line-through text-zinc-500' : 'text-zinc-200'}>
                                {it.text}
                              </span>
                            </label>
                            <div className="flex items-center gap-2 shrink-0">
                              <select
                                value={it.ownerId}
                                onChange={(e) => handleUpdateChecklistOwner(it.id, e.target.value)}
                                className="px-2 py-1 rounded bg-[#07080D] border border-white/10 text-[11px] text-zinc-200"
                              >
                                {ALL_ENGINEERS.map((eng) => (
                                  <option key={eng.id} value={eng.id}>{eng.name}</option>
                                ))}
                              </select>
                              <input
                                type="date"
                                value={it.dueDate}
                                onChange={(e) => handleUpdateChecklistDue(it.id, e.target.value)}
                                className="px-2 py-1 rounded bg-[#07080D] border border-white/10 text-[11px] text-zinc-200 font-mono"
                              />
                              <button
                                type="button"
                                onClick={() => handleDeleteChecklistItem(it.id)}
                                className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                                title="Remove action item"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Article Content / Markdown Body */}
              <div className="p-6 rounded-xl bg-[#07080D] border border-white/[0.08] text-sm text-zinc-200 leading-relaxed font-sans space-y-4">
                <div className="prose prose-invert max-w-none">
                  {selectedArticle.contentMarkdown.split('\n\n').map((paragraph, i) => {
                    if (paragraph.startsWith('## ')) {
                      return (
                        <h2 key={i} className="text-lg font-bold text-white pt-2 border-b border-white/[0.08] pb-1">
                          {paragraph.replace('## ', '')}
                        </h2>
                      );
                    }
                    if (paragraph.startsWith('### ')) {
                      return (
                        <h3 key={i} className="text-base font-bold text-zinc-200 pt-1">
                          {paragraph.replace('### ', '')}
                        </h3>
                      );
                    }
                    if (paragraph.startsWith('```')) {
                      const codeContent = paragraph.replace(/```[a-z]*\n?/g, '');
                      return (
                        <pre key={i} className="p-3.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] font-mono text-xs text-teal-300 overflow-x-auto">
                          <code>{codeContent}</code>
                        </pre>
                      );
                    }
                    return (
                      <p key={i} className="text-zinc-300 leading-relaxed">
                        {paragraph}
                      </p>
                    );
                  })}
                </div>
              </div>

              {/* Tag Cloud */}
              {selectedArticle.tags && selectedArticle.tags.length > 0 && (
                <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center gap-2">
                  <span className="text-xs text-zinc-500 font-mono flex items-center gap-1 mr-1">
                    <Tag className="w-3.5 h-3.5" /> Tags:
                  </span>
                  {selectedArticle.tags.map((tag) => (
                    <button
                      key={tag}
                      onClick={() => setSelectedTag(tag)}
                      className="px-2.5 py-1 rounded-md text-xs font-medium bg-[#07080D] hover:bg-white/[0.06] text-teal-300 border border-white/[0.08] transition-colors cursor-pointer"
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-zinc-500">
              <BookOpen className="w-12 h-12 mb-3 text-zinc-700" />
              <div className="text-base font-bold text-zinc-400">No Document Selected</div>
              <p className="text-xs text-zinc-500 mt-1 max-w-sm">
                Select an article or postmortem from the left panel to inspect root cause findings and runbooks.
              </p>
            </div>
          )}
        </div>
      </div>
      </div>
      )}

      {/* Editor Modal for Adding / Editing Knowledge Articles */}
      {isEditorOpen && editingArticle && (
        <div
          id="kb-editor-modal-backdrop"
          className={`fixed inset-0 ${Z_INDEX.MODAL} bg-black/75 backdrop-blur-sm flex items-center justify-center p-4`}
        >
          <div
            id="kb-editor-modal"
            className="w-full max-w-3xl rounded-2xl bg-[#07080D] border border-white/[0.12] shadow-2xl p-6 overflow-hidden flex flex-col max-h-[90vh]"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-teal-500/10 border border-teal-500/30 text-teal-400">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">
                    {editingArticle.id?.startsWith('kb-doc-') ? 'Create New Knowledge Document' : 'Edit Knowledge Article'}
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Document operational procedures, postmortems, or architecture notes for the team.
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsEditorOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body / Form */}
            <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
              {/* Title */}
              <div>
                <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-1">
                  Document Title *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Operational Guide: Redis Cluster Failover & Replication Sync"
                  value={editingArticle.title || ''}
                  onChange={(e) => setEditingArticle({ ...editingArticle, title: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0D0E14] border border-white/[0.08] text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-teal-500"
                />
              </div>

              {/* Grid: Type, Layer, Severity */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-1">
                    Document Type
                  </label>
                  <select
                    value={editingArticle.type || 'runbook_guide'}
                    onChange={(e) => setEditingArticle({ ...editingArticle, type: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0D0E14] border border-white/[0.08] text-xs text-zinc-200 focus:outline-none focus:border-teal-500"
                  >
                    <option value="postmortem">Postmortem (RCA)</option>
                    <option value="runbook_guide">Operational Runbook</option>
                    <option value="architecture_note">Architecture Note</option>
                    <option value="troubleshooting">Troubleshooting Guide</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-1">
                    Target Layer
                  </label>
                  <select
                    value={editingArticle.layer || 'Application'}
                    onChange={(e) => setEditingArticle({ ...editingArticle, layer: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0D0E14] border border-white/[0.08] text-xs text-zinc-200 focus:outline-none focus:border-teal-500"
                  >
                    <option value="Network">Network Layer</option>
                    <option value="Hardware">Hardware Layer</option>
                    <option value="OS">OS & Kernel Layer</option>
                    <option value="Application">Application Layer</option>
                    <option value="UI">UI & Frontend</option>
                    <option value="AI Workloads">AI Workloads Layer</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-1">
                    Severity Context
                  </label>
                  <select
                    value={editingArticle.severity || 'medium'}
                    onChange={(e) => setEditingArticle({ ...editingArticle, severity: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0D0E14] border border-white/[0.08] text-xs text-zinc-200 focus:outline-none focus:border-teal-500"
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>

              {/* Summary */}
              <div>
                <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-1">
                  Executive Summary *
                </label>
                <textarea
                  rows={2}
                  placeholder="Brief 1-2 sentence description summarizing findings, steps, or purpose..."
                  value={editingArticle.summary || ''}
                  onChange={(e) => setEditingArticle({ ...editingArticle, summary: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0D0E14] border border-white/[0.08] text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-teal-500 leading-relaxed"
                />
              </div>

              {/* Markdown Content */}
              <div>
                <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-1 flex items-center justify-between">
                  <span>Markdown Article Content</span>
                  <span className="text-[11px] font-normal text-zinc-500 font-mono">Supports ## headings & ```bash</span>
                </label>
                <textarea
                  rows={8}
                  placeholder="Enter full technical document in Markdown format..."
                  value={editingArticle.contentMarkdown || ''}
                  onChange={(e) => setEditingArticle({ ...editingArticle, contentMarkdown: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] text-xs font-mono text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-teal-500 leading-relaxed"
                />
              </div>

              {/* Tags Input */}
              <div>
                <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-1">
                  Comma-Separated Tags
                </label>
                <input
                  type="text"
                  placeholder="e.g. Redis, Cache, Failover, High Availability"
                  value={editorTagsInput}
                  onChange={(e) => setEditorTagsInput(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0D0E14] border border-white/[0.08] text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-teal-500"
                />
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-4 border-t border-white/[0.08] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-300 text-xs font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                id="btn-save-knowledge-doc"
                type="button"
                onClick={handleSaveArticle}
                disabled={isSaving}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {isSaving ? 'Saving...' : 'Save Knowledge Doc'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
