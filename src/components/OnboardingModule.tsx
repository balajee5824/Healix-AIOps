import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { ModuleAction, ModuleId, Tenant, UserRole } from '../types';
import { PersonaConfig, UserOnboardingProgress } from '../types/onboarding';
import {
  ALL_CONSOLE_MODULES,
  ALL_MODULE_ACTIONS,
  DASHBOARD_WIDGET_META,
  ONBOARDING_UPDATED_EVENT,
  createEmptyChecklistItem,
  createEmptyTourStep,
  ensurePersonaConfigsSeeded,
  loadPersonaConfigs,
  loadUserOnboardingProgress,
  resetPersonaConfigToDefault,
  resetUserOnboardingProgress,
  saveSinglePersonaConfig,
  subscribePersonaConfigs,
  subscribeUserOnboardingProgress,
  toggleOnboardingChecklistItem,
} from '../lib/onboardingData';
import { ConsoleCard, ConsoleCardHeader } from './ui/ConsoleSystem';
import { DataSourceBadge } from './ui/DataSourceBadge';
import { PersonaAvatar } from './ui/PersonaAvatar';

interface OnboardingModuleProps {
  userRole: UserRole;
  userUid?: string | null;
  activeTenant: Tenant;
  onNavigateModule: (moduleId: ModuleId) => void;
  onStartTour: (targetRole?: UserRole, previewOnly?: boolean) => void;
}

type OnboardingTab = 'journey' | 'resources' | 'rbac_studio';

const ALL_ROLES: UserRole[] = [
  'super_admin',
  'tenant_admin',
  'ops_engineer',
  'approver',
  'auditor',
  'viewer',
];

export const OnboardingModule: React.FC<OnboardingModuleProps> = ({
  userRole,
  userUid,
  activeTenant,
  onNavigateModule,
  onStartTour,
}) => {
  const canConfigureRbac = userRole === 'super_admin' || userRole === 'tenant_admin';

  const [activeTab, setActiveTab] = useState<OnboardingTab>('journey');
  const [configs, setConfigs] = useState<Record<UserRole, PersonaConfig>>(() => loadPersonaConfigs());
  const [progress, setProgress] = useState<UserOnboardingProgress>(() =>
    loadUserOnboardingProgress(userUid)
  );
  const [selectedRbacRole, setSelectedRbacRole] = useState<UserRole>('ops_engineer');
  const [draftConfig, setDraftConfig] = useState<PersonaConfig>(() => loadPersonaConfigs().ops_engineer);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resourceSearch, setResourceSearch] = useState('');
  const [resourceCategory, setResourceCategory] = useState<'all' | 'walkthrough' | 'guide' | 'cheatsheet' | 'playbook'>('all');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' | 'warning' } | null>(null);

  const showToast = (message: string, type: 'success' | 'info' | 'warning' = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3500);
  };

  // Sync live updates from Firestore and tour completions/RBAC saves elsewhere
  useEffect(() => {
    void ensurePersonaConfigsSeeded(userRole);
    const unsubPersona = subscribePersonaConfigs((next) => setConfigs(next));
    const unsubProgress = subscribeUserOnboardingProgress(userUid, (next) => setProgress(next));
    const sync = () => {
      setConfigs(loadPersonaConfigs());
      setProgress(loadUserOnboardingProgress(userUid));
    };
    window.addEventListener(ONBOARDING_UPDATED_EVENT, sync);
    return () => {
      unsubPersona();
      unsubProgress();
      window.removeEventListener(ONBOARDING_UPDATED_EVENT, sync);
    };
  }, [userUid, userRole]);

  // Update RBAC studio draft when selecting a different role
  useEffect(() => {
    setDraftConfig(configs[selectedRbacRole]);
    setDirty(false);
  }, [selectedRbacRole, configs]);

  const activePersona = configs[userRole];
  const completedIds = useMemo(
    () => new Set(progress.completedChecklistIds[userRole] || []),
    [progress.completedChecklistIds, userRole]
  );
  const totalChecklist = activePersona.checklist.length;
  const completedCount = activePersona.checklist.filter((c) => completedIds.has(c.id)).length;
  const completionPct = totalChecklist > 0 ? Math.round((completedCount / totalChecklist) * 100) : 100;
  const tourCompletedAt = progress.completedTourByRole[userRole];

  const handleToggleChecklist = (itemId: string) => {
    toggleOnboardingChecklistItem(userRole, itemId, userUid);
    setProgress(loadUserOnboardingProgress(userUid));
  };

  const handleResetMyOnboarding = () => {
    resetUserOnboardingProgress(userRole, userUid);
    setProgress(loadUserOnboardingProgress(userUid));
    showToast(`Reset ${activePersona.personaLabel} onboarding progress & tour status.`, 'info');
  };

  // RBAC Studio draft mutators
  const patchDraft = (patch: Partial<PersonaConfig>) => {
    if (!canConfigureRbac) return;
    setDraftConfig((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  };

  const toggleModuleVisibility = (modId: ModuleId) => {
    if (!canConfigureRbac || modId === 'onboarding') return;
    const exists = draftConfig.allowedModules.includes(modId);
    const nextModules = exists
      ? draftConfig.allowedModules.filter((m) => m !== modId)
      : [...draftConfig.allowedModules, modId];
    const nextActions = { ...draftConfig.moduleActions };
    if (!exists && (!nextActions[modId] || nextActions[modId]!.length === 0)) {
      nextActions[modId] = ['read'];
    }
    patchDraft({ allowedModules: nextModules, moduleActions: nextActions });
  };

  const toggleModuleAction = (modId: ModuleId, action: ModuleAction) => {
    if (!canConfigureRbac) return;
    const curr = new Set(draftConfig.moduleActions[modId] || []);
    if (curr.has(action)) {
      curr.delete(action);
    } else {
      curr.add(action);
    }
    const nextActions = { ...draftConfig.moduleActions, [modId]: Array.from(curr) };
    patchDraft({ moduleActions: nextActions });
  };

  const handleSaveRbacPolicy = async () => {
    if (!canConfigureRbac) return;
    setSaving(true);
    try {
      const res = await saveSinglePersonaConfig(selectedRbacRole, draftConfig, userRole, activeTenant.id);
      setConfigs(loadPersonaConfigs());
      setDirty(false);
      showToast(
        res.syncedToFirestore
          ? `Saved ${draftConfig.personaLabel} policy & synced to Firestore.`
          : `Saved ${draftConfig.personaLabel} policy locally (live across console).`,
        'success'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetRbacPersona = () => {
    if (!canConfigureRbac) return;
    const fresh = resetPersonaConfigToDefault(selectedRbacRole);
    setConfigs(loadPersonaConfigs());
    setDraftConfig(fresh);
    setDirty(false);
    showToast(`Reset ${fresh.personaLabel} to factory defaults.`, 'info');
  };

  const filteredResources = useMemo(() => {
    const q = resourceSearch.trim().toLowerCase();
    return activePersona.resources.filter((res) => {
      if (resourceCategory !== 'all' && res.category !== resourceCategory) return false;
      if (!q) return true;
      return (
        res.title.toLowerCase().includes(q) ||
        res.summary.toLowerCase().includes(q) ||
        res.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [activePersona.resources, resourceSearch, resourceCategory]);

  return (
    <div id="onboarding-module-root" className="space-y-6">
      {/* Toast Feedback */}
      {toast && (
        <div
          className={`fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full border shadow-2xl text-xs font-semibold flex items-center gap-2 bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] ${
            toast.type === 'success'
              ? 'border-emerald-500/45'
              : toast.type === 'warning'
              ? 'border-amber-500/45'
              : 'border-[var(--hx-border-strong)]'
          }`}
        >
          <CheckCircle2
            className={`w-3.5 h-3.5 shrink-0 ${
              toast.type === 'success'
                ? 'text-emerald-500'
                : toast.type === 'warning'
                ? 'text-amber-500'
                : 'text-[var(--hx-accent-cyan)]'
            }`}
          />
          <span>{toast.message}</span>
        </div>
      )}

      {/* 1. HERO HEADER */}
      <ConsoleCard className="relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-3.5 max-w-2xl">
            <PersonaAvatar role={userRole} size="xl" className="hidden sm:inline-flex mt-0.5" />
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border"
                  style={{
                    color: activePersona.accentHex,
                    backgroundColor: `${activePersona.accentHex}18`,
                    borderColor: `${activePersona.accentHex}40`,
                  }}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>{activePersona.personaLabel}</span>
                </span>
                <span className="text-[11px] text-[var(--hx-text-dim)]">{activeTenant.name}</span>
                <DataSourceBadge source="live" compact label="Saved Per User" />
              </div>

              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--hx-text-primary)]">
                Onboarding, Guided Tours &amp; Persona RBAC
              </h1>
              <p className="text-[13.5px] text-[var(--hx-text-muted)] leading-relaxed">
                {activePersona.personaTagline}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="px-4 py-2.5 rounded-2xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-center min-w-[116px]">
              <div className="text-xl font-bold font-mono text-[var(--hx-text-primary)] leading-none">
                {completionPct}%
              </div>
              <div className="text-[10.5px] text-[var(--hx-text-muted)] mt-1">
                {completedCount}/{totalChecklist} tasks done
              </div>
            </div>

            <button
              id="onboarding-replay-tour-btn"
              type="button"
              onClick={() => onStartTour(userRole, false)}
              className="h-11 px-5 rounded-full bg-[var(--hx-accent-primary)] hover:opacity-90 text-white text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer transition-opacity shadow-sm"
            >
              <Compass className="w-4 h-4" />
              <span>{tourCompletedAt ? 'Replay My Tour' : 'Start First-Time Tour'}</span>
            </button>
          </div>
        </div>
      </ConsoleCard>

      {/* 2. TAB NAVIGATION */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Onboarding sections"
          className="inline-flex max-w-full overflow-x-auto no-scrollbar items-center gap-1 p-1 rounded-[14px] bg-[var(--hx-surface)] border border-[var(--hx-border)]"
        >
          <button
            id="onboarding-tab-journey"
            type="button"
            role="tab"
            aria-selected={activeTab === 'journey'}
            onClick={() => setActiveTab('journey')}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'journey'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>My Journey</span>
          </button>

          <button
            id="onboarding-tab-resources"
            type="button"
            role="tab"
            aria-selected={activeTab === 'resources'}
            onClick={() => setActiveTab('resources')}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'resources'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
            <span>Walkthroughs &amp; Resources</span>
          </button>

          <button
            id="onboarding-tab-rbac"
            type="button"
            role="tab"
            aria-selected={activeTab === 'rbac_studio'}
            onClick={() => setActiveTab('rbac_studio')}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'rbac_studio'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <Shield className="w-3.5 h-3.5 text-[var(--hx-accent-secondary)]" />
            <span>RBAC &amp; Persona Studio</span>
            {!canConfigureRbac && <Lock className="w-3 h-3 text-[var(--hx-text-dim)]" />}
          </button>
        </div>

        {activeTab === 'journey' && (
          <button
            type="button"
            onClick={handleResetMyOnboarding}
            className="h-9 px-3 rounded-xl bg-[var(--hx-surface)] border border-[var(--hx-border)] hover:border-[var(--hx-border-strong)] text-xs font-medium text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Progress &amp; Tour</span>
          </button>
        )}
      </div>

      {/* 3. TAB A: MY ONBOARDING JOURNEY */}
      {activeTab === 'journey' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <ConsoleCard className="xl:col-span-8 space-y-4">
            <ConsoleCardHeader
              title={`${activePersona.personaLabel} Onboarding Checklist`}
              subtitle="Complete these guided milestones tailored to your role responsibilities."
              action={
                <span className="text-xs font-mono text-[var(--hx-text-muted)]">
                  {completedCount} / {totalChecklist} done
                </span>
              }
            />

            <div className="space-y-3">
              {activePersona.checklist.map((item, idx) => {
                const isDone = completedIds.has(item.id);
                return (
                  <div
                    key={item.id}
                    className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                      isDone
                        ? 'bg-emerald-500/5 border-emerald-500/30'
                        : 'bg-[var(--hx-surface-inset)] border-[var(--hx-border)] hover:border-[var(--hx-border-strong)]'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        aria-label={isDone ? 'Mark incomplete' : 'Mark complete'}
                        onClick={() => handleToggleChecklist(item.id)}
                        className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 cursor-pointer transition-colors ${
                          isDone
                            ? 'bg-emerald-500 border-emerald-500 text-white'
                            : 'border-[var(--hx-border-strong)] hover:border-[var(--hx-accent-primary)]'
                        }`}
                      >
                        {isDone && <Check className="w-3.5 h-3.5" />}
                      </button>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-mono text-[var(--hx-text-dim)]">
                            0{idx + 1}
                          </span>
                          <span
                            className={`text-[13.5px] font-semibold ${
                              isDone
                                ? 'text-[var(--hx-text-muted)] line-through'
                                : 'text-[var(--hx-text-primary)]'
                            }`}
                          >
                            {item.title}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10.5px] text-[var(--hx-text-dim)] font-mono">
                            <Clock className="w-3 h-3" /> {item.estimatedMinutes}m
                          </span>
                        </div>
                        <p className="text-xs text-[var(--hx-text-muted)] leading-relaxed">
                          {item.description}
                        </p>
                        {item.tip && (
                          <p className="text-[11px] text-[var(--hx-accent-primary)] flex items-start gap-1 pt-0.5">
                            <Sparkles className="w-3 h-3 shrink-0 mt-0.5" />
                            <span>{item.tip}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onNavigateModule(item.targetModule)}
                      className="h-8 px-3 rounded-xl bg-[var(--hx-surface)] border border-[var(--hx-border-strong)] hover:border-[var(--hx-accent-primary)] text-xs font-semibold text-[var(--hx-text-primary)] inline-flex items-center gap-1 cursor-pointer shrink-0 self-start"
                    >
                      <span>Open</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </ConsoleCard>

          {/* Right Summary Card */}
          <div className="xl:col-span-4 space-y-5">
            <ConsoleCard className="space-y-3">
              <ConsoleCardHeader
                title="Tour Status"
                subtitle="Automatically shown on first login."
                action={<Compass className="w-4 h-4 text-[var(--hx-accent-primary)]" />}
              />
              <div className="p-3.5 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--hx-text-muted)]">Persona Track</span>
                  <span className="font-semibold text-[var(--hx-text-primary)]">
                    {activePersona.personaLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--hx-text-muted)]">Steps in Tour</span>
                  <span className="font-mono text-[var(--hx-text-primary)]">
                    {activePersona.tourSteps.length}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--hx-text-muted)]">Auto-Launch First Login</span>
                  <span className={activePersona.autoLaunchTour ? 'text-emerald-400 font-semibold' : 'text-[var(--hx-text-dim)]'}>
                    {activePersona.autoLaunchTour ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--hx-text-muted)]">Status</span>
                  <span className={tourCompletedAt ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                    {tourCompletedAt ? 'Completed' : 'Pending'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onStartTour(userRole, false)}
                className="w-full h-9 rounded-xl bg-[var(--hx-accent-primary-soft)] border border-[var(--border-brand)] text-xs font-semibold text-[var(--hx-accent-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Launch Interactive Walkthrough</span>
              </button>
            </ConsoleCard>

            <ConsoleCard className="space-y-3">
              <ConsoleCardHeader
                title="Effective Access"
                subtitle="Permissions assigned to your role."
                action={<ShieldCheck className="w-4 h-4 text-emerald-400" />}
              />
              <div className="flex flex-wrap gap-1.5">
                {activePersona.allowedModules.map((mod) => (
                  <span
                    key={mod}
                    className="text-[10.5px] font-medium px-2 py-1 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-[var(--hx-text-secondary)] capitalize"
                  >
                    {mod.replace(/_/g, ' ')}
                  </span>
                ))}
              </div>
            </ConsoleCard>
          </div>
        </div>
      )}

      {/* 4. TAB B: GUIDED WALKTHROUGHS & RESOURCES */}
      {activeTab === 'resources' && (
        <div className="space-y-6">
          {/* Interactive Persona Tour Gallery */}
          <ConsoleCard className="space-y-4">
            <ConsoleCardHeader
              title="Interactive Persona Tour Gallery"
              subtitle="Preview tailored guided tours designed for every role in your organization."
            />
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {ALL_ROLES.map((roleKey) => {
                const cfg = configs[roleKey];
                const isMine = roleKey === userRole;
                return (
                  <div
                    key={roleKey}
                    className={`p-4 rounded-2xl border bg-[var(--hx-surface-inset)] flex flex-col justify-between gap-3 ${
                      isMine ? 'border-[var(--border-brand)]' : 'border-[var(--hx-border)]'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PersonaAvatar role={roleKey} size="sm" />
                          <span
                            className="text-xs font-semibold px-2 py-0.5 rounded-full border truncate"
                            style={{
                              color: cfg.accentHex,
                              backgroundColor: `${cfg.accentHex}18`,
                              borderColor: `${cfg.accentHex}40`,
                            }}
                          >
                            {cfg.personaLabel}
                          </span>
                        </div>
                        <span className="text-[10.5px] font-mono text-[var(--hx-text-dim)] shrink-0">
                          {cfg.tourSteps.length} steps
                        </span>
                      </div>
                      <p className="text-xs text-[var(--hx-text-muted)] leading-relaxed">
                        {cfg.personaTagline}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--hx-border)]">
                      <span className="text-[10.5px] text-[var(--hx-text-dim)] capitalize">
                        Lands on {cfg.defaultLandingModule.replace(/_/g, ' ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => onStartTour(roleKey, !isMine)}
                        className="h-7 px-3 rounded-lg bg-[var(--hx-surface)] border border-[var(--hx-border-strong)] hover:border-[var(--hx-accent-primary)] text-[11px] font-semibold text-[var(--hx-text-primary)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        <span>{isMine ? 'Launch' : 'Preview'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </ConsoleCard>

          {/* Searchable Resources */}
          <ConsoleCard className="space-y-4">
            <ConsoleCardHeader
              title="Role-Specific Guides & Cheatsheets"
              subtitle={`Curated onboarding documentation for ${activePersona.personaLabel}.`}
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[var(--hx-text-dim)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={resourceSearch}
                      onChange={(e) => setResourceSearch(e.target.value)}
                      placeholder="Filter resources..."
                      className="h-8 pl-8 pr-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-primary)] focus:outline-none focus:border-[var(--hx-accent-primary)]"
                    />
                  </div>
                  <select
                    value={resourceCategory}
                    onChange={(e) => setResourceCategory(e.target.value as typeof resourceCategory)}
                    className="h-8 px-2.5 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-secondary)]"
                  >
                    <option value="all">All Types</option>
                    <option value="walkthrough">Walkthrough</option>
                    <option value="guide">Guide</option>
                    <option value="cheatsheet">Cheatsheet</option>
                    <option value="playbook">Playbook</option>
                  </select>
                </div>
              }
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredResources.map((res) => (
                <div
                  key={res.id}
                  className="p-4 rounded-2xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] hover:border-[var(--hx-accent-primary)]/45 flex flex-col justify-between gap-3 transition-colors"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[10.5px]">
                      <span className="uppercase tracking-wider font-semibold text-[var(--hx-accent-primary)] flex items-center gap-1">
                        <FileText className="w-3 h-3" /> {res.category}
                      </span>
                      <span className="font-mono text-[var(--hx-text-dim)]">{res.duration}</span>
                    </div>
                    <h4 className="text-sm font-semibold text-[var(--hx-text-primary)]">{res.title}</h4>
                    <p className="text-xs text-[var(--hx-text-muted)] leading-relaxed">{res.summary}</p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--hx-border)]">
                    <div className="flex flex-wrap gap-1">
                      {res.tags.map((t) => (
                        <span
                          key={t}
                          className="text-[10px] px-2 py-0.5 rounded bg-[var(--hx-surface)] text-[var(--hx-text-muted)]"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateModule(res.targetModule)}
                      className="text-xs font-semibold text-[var(--hx-accent-primary)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Open Module</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
              {filteredResources.length === 0 && (
                <p className="text-xs text-[var(--hx-text-muted)] col-span-full text-center py-6">
                  No resources matched your filter.
                </p>
              )}
            </div>
          </ConsoleCard>
        </div>
      )}

      {/* 5. TAB C: ADMIN RBAC & PERSONA STUDIO */}
      {activeTab === 'rbac_studio' && (
        <div className="space-y-5">
          {/* Role Picker + Save Toolbar */}
          <ConsoleCard className="space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--hx-text-primary)] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[var(--hx-accent-primary)]" />
                  <span>Persona Access &amp; Onboarding Policy Studio</span>
                </h2>
                <p className="text-xs text-[var(--hx-text-muted)] mt-0.5">
                  Configure navigation visibility, Overview dashboard widgets, module permissions, and onboarding journeys per role.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!canConfigureRbac && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-[11px] text-[var(--hx-text-muted)]">
                    <Lock className="w-3 h-3" /> Admin Edit Required
                  </span>
                )}
                {canConfigureRbac && (
                  <>
                    <button
                      type="button"
                      onClick={handleResetRbacPersona}
                      className="h-9 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] hover:border-[var(--hx-border-strong)] text-xs font-medium text-[var(--hx-text-secondary)] cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Defaults</span>
                    </button>
                    <button
                      id="rbac-studio-save-btn"
                      type="button"
                      disabled={saving}
                      onClick={handleSaveRbacPolicy}
                      className="h-9 px-4 rounded-xl bg-[var(--hx-accent-primary)] hover:opacity-90 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{saving ? 'Saving...' : dirty ? 'Save Policy *' : 'Save Policy'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--hx-border)]">
              {ALL_ROLES.map((r) => {
                const cfg = configs[r];
                const active = selectedRbacRole === r;
                return (
                  <button
                    key={r}
                    id={`rbac-role-pill-${r}`}
                    type="button"
                    onClick={() => setSelectedRbacRole(r)}
                    className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all ${
                      active
                        ? 'bg-[var(--hx-accent-primary-soft)] border-[var(--border-brand)] text-[var(--hx-accent-primary)]'
                        : 'bg-[var(--hx-surface-inset)] border-[var(--hx-border)] text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)]'
                    }`}
                  >
                    <PersonaAvatar role={r} size="xs" showRing={false} />
                    <span>{cfg.personaLabel}</span>
                  </button>
                );
              })}
            </div>
          </ConsoleCard>

          {/* General & Landing + Dashboard Widgets */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <ConsoleCard className="xl:col-span-5 space-y-4">
              <ConsoleCardHeader
                title="Journey & First-Login Settings"
                subtitle="Controls label, landing page, and automatic tour trigger."
              />
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--hx-text-muted)] mb-1">
                    Persona Display Name
                  </label>
                  <input
                    disabled={!canConfigureRbac}
                    value={draftConfig.personaLabel}
                    onChange={(e) => patchDraft({ personaLabel: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-primary)] focus:outline-none focus:border-[var(--hx-accent-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--hx-text-muted)] mb-1">
                    Role Tagline
                  </label>
                  <textarea
                    rows={2}
                    disabled={!canConfigureRbac}
                    value={draftConfig.personaTagline}
                    onChange={(e) => patchDraft({ personaTagline: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-primary)] focus:outline-none focus:border-[var(--hx-accent-primary)] resize-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--hx-text-muted)] mb-1">
                    Default Landing Module
                  </label>
                  <select
                    disabled={!canConfigureRbac}
                    value={draftConfig.defaultLandingModule}
                    onChange={(e) =>
                      patchDraft({ defaultLandingModule: e.target.value as ModuleId })
                    }
                    className="w-full h-9 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-primary)]"
                  >
                    {ALL_CONSOLE_MODULES.filter((m) =>
                      draftConfig.allowedModules.includes(m.id)
                    ).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] cursor-pointer">
                  <div>
                    <span className="block text-xs font-semibold text-[var(--hx-text-primary)]">
                      Auto-Launch Tour on First Login
                    </span>
                    <span className="block text-[11px] text-[var(--hx-text-muted)]">
                      Guide new {draftConfig.personaLabel} users automatically.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!canConfigureRbac}
                    checked={draftConfig.autoLaunchTour}
                    onChange={(e) => patchDraft({ autoLaunchTour: e.target.checked })}
                    className="w-4 h-4 accent-[#18B8E6] cursor-pointer"
                  />
                </label>

                {/* Global Capability Flags */}
                <div className="pt-2 border-t border-[var(--hx-border)] grid grid-cols-2 gap-2">
                  {(
                    [
                      ['canApproveHighRisk', 'Approve High-Risk'],
                      ['canManageTenants', 'Manage Tenants'],
                      ['canManageUsers', 'Manage Users'],
                      ['canViewAuditLogs', 'View Audit Logs'],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-[11px] font-medium text-[var(--hx-text-secondary)] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        disabled={!canConfigureRbac}
                        checked={draftConfig[key]}
                        onChange={(e) => patchDraft({ [key]: e.target.checked } as Partial<PersonaConfig>)}
                        className="accent-[#18B8E6]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </ConsoleCard>

            {/* Dashboard Widget Visibility */}
            <ConsoleCard className="xl:col-span-7 space-y-4">
              <ConsoleCardHeader
                title="Overview Dashboard Visibility"
                subtitle={`Choose which widgets ${draftConfig.personaLabel} sees on the Overview dashboard.`}
                action={<LayoutDashboard className="w-4 h-4 text-[var(--hx-accent-primary)]" />}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {DASHBOARD_WIDGET_META.map((widget) => {
                  const enabled = draftConfig.visibleDashboardWidgets[widget.id] ?? true;
                  return (
                    <button
                      key={widget.id}
                      id={`widget-toggle-${widget.id}`}
                      type="button"
                      disabled={!canConfigureRbac}
                      onClick={() =>
                        patchDraft({
                          visibleDashboardWidgets: {
                            ...draftConfig.visibleDashboardWidgets,
                            [widget.id]: !enabled,
                          },
                        })
                      }
                      className={`text-left p-3.5 rounded-xl border transition-all flex items-start justify-between gap-3 cursor-pointer ${
                        enabled
                          ? 'bg-[var(--hx-accent-primary-soft)] border-[var(--border-brand)]'
                          : 'bg-[var(--hx-surface-inset)] border-[var(--hx-border)] opacity-70'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--hx-text-primary)]">
                          {widget.label}
                        </div>
                        <p className="text-[11px] text-[var(--hx-text-muted)] mt-0.5 leading-snug">
                          {widget.description}
                        </p>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                          enabled
                            ? 'bg-[var(--hx-accent-primary)] border-[var(--hx-accent-primary)] text-white'
                            : 'border-[var(--hx-border-strong)] bg-[var(--hx-surface)]'
                        }`}
                      >
                        {enabled && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </ConsoleCard>
          </div>

          {/* Navigation & Action Permissions Matrix */}
          <ConsoleCard className="space-y-4">
            <ConsoleCardHeader
              title="Navigation Visibility & Granular Permissions Matrix"
              subtitle="Toggle sidebar visibility and exact action rights per console module."
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-[var(--hx-border)] text-[11px] uppercase tracking-wider text-[var(--hx-text-dim)]">
                    <th className="py-2.5 pr-4 font-semibold">Module</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Nav Visible</th>
                    {ALL_MODULE_ACTIONS.map((a) => (
                      <th key={a} className="py-2.5 px-2 font-semibold text-center capitalize">
                        {a}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hx-border)] text-xs">
                  {ALL_CONSOLE_MODULES.map((mod) => {
                    const visible = draftConfig.allowedModules.includes(mod.id);
                    const actions = draftConfig.moduleActions[mod.id] || [];
                    const isLockedOnboarding = mod.id === 'onboarding';
                    return (
                      <tr key={mod.id} className="hover:bg-[var(--hx-surface-inset)]/60">
                        <td className="py-2.5 pr-4">
                          <div className="font-semibold text-[var(--hx-text-primary)]">
                            {mod.label}
                          </div>
                          <div className="text-[11px] text-[var(--hx-text-dim)]">{mod.group}</div>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            disabled={!canConfigureRbac || isLockedOnboarding}
                            checked={visible}
                            onChange={() => toggleModuleVisibility(mod.id)}
                            className="w-4 h-4 accent-[#18B8E6] cursor-pointer"
                          />
                        </td>
                        {ALL_MODULE_ACTIONS.map((action) => (
                          <td key={action} className="py-2.5 px-2 text-center">
                            <input
                              type="checkbox"
                              disabled={!canConfigureRbac || !visible}
                              checked={visible && actions.includes(action)}
                              onChange={() => toggleModuleAction(mod.id, action)}
                              className="w-3.5 h-3.5 accent-[#10B981] cursor-pointer disabled:opacity-35"
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </ConsoleCard>

          {/* Editable Onboarding Checklist & Tour Steps */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <ConsoleCard className="space-y-4">
              <ConsoleCardHeader
                title="Onboarding Checklist Builder"
                subtitle={`${draftConfig.checklist.length} steps for ${draftConfig.personaLabel}.`}
                action={
                  canConfigureRbac && (
                    <button
                      type="button"
                      onClick={() =>
                        patchDraft({
                          checklist: [...draftConfig.checklist, createEmptyChecklistItem()],
                        })
                      }
                      className="h-8 px-3 rounded-lg bg-[var(--hx-accent-primary-soft)] border border-[var(--border-brand)] text-[11px] font-semibold text-[var(--hx-accent-primary)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Add Step
                    </button>
                  )
                }
              />
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {draftConfig.checklist.map((item, idx) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-[var(--hx-text-dim)]">
                        {idx + 1}.
                      </span>
                      <input
                        disabled={!canConfigureRbac}
                        value={item.title}
                        onChange={(e) =>
                          patchDraft({
                            checklist: draftConfig.checklist.map((c) =>
                              c.id === item.id ? { ...c, title: e.target.value } : c
                            ),
                          })
                        }
                        className="flex-1 h-8 px-2.5 rounded-lg bg-[var(--hx-surface)] border border-[var(--hx-border)] text-xs font-semibold text-[var(--hx-text-primary)]"
                      />
                      {canConfigureRbac && (
                        <button
                          type="button"
                          onClick={() =>
                            patchDraft({
                              checklist: draftConfig.checklist.filter((c) => c.id !== item.id),
                            })
                          }
                          className="p-1.5 text-[var(--hx-text-dim)] hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <input
                      disabled={!canConfigureRbac}
                      value={item.description}
                      onChange={(e) =>
                        patchDraft({
                          checklist: draftConfig.checklist.map((c) =>
                            c.id === item.id ? { ...c, description: e.target.value } : c
                          ),
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-[var(--hx-surface)] border border-[var(--hx-border)] text-[11px] text-[var(--hx-text-secondary)]"
                    />
                  </div>
                ))}
              </div>
            </ConsoleCard>

            <ConsoleCard className="space-y-4">
              <ConsoleCardHeader
                title="Product Tour Steps Builder"
                subtitle={`${draftConfig.tourSteps.length} guided steps for ${draftConfig.personaLabel}.`}
                action={
                  canConfigureRbac && (
                    <button
                      type="button"
                      onClick={() =>
                        patchDraft({
                          tourSteps: [
                            ...draftConfig.tourSteps,
                            createEmptyTourStep(draftConfig.tourSteps.length + 1),
                          ],
                        })
                      }
                      className="h-8 px-3 rounded-lg bg-[var(--hx-accent-primary-soft)] border border-[var(--border-brand)] text-[11px] font-semibold text-[var(--hx-accent-primary)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Add Tour Step
                    </button>
                  )
                }
              />
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {draftConfig.tourSteps.map((step, idx) => (
                  <div
                    key={step.id}
                    className="p-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-[var(--hx-text-dim)]">
                        {idx + 1}.
                      </span>
                      <input
                        disabled={!canConfigureRbac}
                        value={step.title}
                        onChange={(e) =>
                          patchDraft({
                            tourSteps: draftConfig.tourSteps.map((t) =>
                              t.id === step.id ? { ...t, title: e.target.value } : t
                            ),
                          })
                        }
                        className="flex-1 h-8 px-2.5 rounded-lg bg-[var(--hx-surface)] border border-[var(--hx-border)] text-xs font-semibold text-[var(--hx-text-primary)]"
                      />
                      {canConfigureRbac && (
                        <button
                          type="button"
                          onClick={() =>
                            patchDraft({
                              tourSteps: draftConfig.tourSteps.filter((t) => t.id !== step.id),
                            })
                          }
                          className="p-1.5 text-[var(--hx-text-dim)] hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <input
                      disabled={!canConfigureRbac}
                      value={step.summary}
                      onChange={(e) =>
                        patchDraft({
                          tourSteps: draftConfig.tourSteps.map((t) =>
                            t.id === step.id ? { ...t, summary: e.target.value } : t
                          ),
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-[var(--hx-surface)] border border-[var(--hx-border)] text-[11px] text-[var(--hx-text-secondary)]"
                    />
                  </div>
                ))}
              </div>
            </ConsoleCard>
          </div>
        </div>
      )}
    </div>
  );
};
