import React, { useState } from 'react';
import { copyToClipboard as safeCopyToClipboard } from '../lib/clipboard';
import {
  Settings as SettingsIcon,
  User,
  Shield,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Key,
  KeyRound,
  Bell,
  Clock,
  Database,
  Server,
  Cloud,
  Terminal,
  Cpu,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Sparkles,
  Sliders,
  Flame,
  Volume2,
  VolumeX,
  FileText,
  ExternalLink,
  ChevronRight,
  Info
} from 'lucide-react';
import { UserRole, Tenant } from '../types';
import { ROLE_DEFINITIONS } from '../lib/rbac';
import { useAuth } from '../context/AuthContext';
import { useTheme, Theme } from '../context/ThemeContext';
import {
  auth,
  db,
  doc,
  getDoc,
  updateDoc,
  cleanFirestoreData,
  handleFirestoreError,
  OperationType
} from '../lib/firebase';
import { ConsoleCard, ConsoleCardHeader, PillToggle } from './ui/ConsoleSystem';
import { PersonaAvatar } from './ui/PersonaAvatar';
import { getPersonaAvatarMeta } from '../lib/personaAvatars';
import { subscribeGlobalPolicies, saveGlobalPoliciesToDb, logGlobalPolicyChange } from '../lib/globalPoliciesData';

interface SettingsModuleProps {
  userRole: UserRole;
  activeTenant: Tenant;
  onNavigateModule?: (moduleId: string) => void;
}

export const SettingsModule: React.FC<SettingsModuleProps> = ({
  userRole,
  activeTenant,
  onNavigateModule
}) => {
  const isSuperAdmin = userRole === 'super_admin';
  const roleDef = ROLE_DEFINITIONS[userRole];
  const { userProfile } = useAuth();
  const { theme, setTheme, syncThemeForUser } = useTheme();

  // Active section tab: 'preferences' | 'admin'
  const [activeTab, setActiveTab] = useState<'preferences' | 'admin'>(isSuperAdmin ? 'admin' : 'preferences');

  React.useEffect(() => {
    if (!isSuperAdmin && activeTab === 'admin') {
      setActiveTab('preferences');
    }
  }, [isSuperAdmin, activeTab]);

  // Toast feedback
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' | 'warning' } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const showToast = (message: string, type: 'success' | 'info' | 'warning' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const copyToClipboard = (text: string, label: string) => {
    void safeCopyToClipboard(text);
    setCopiedField(label);
    showToast(`Copied ${label} to clipboard`, 'info');
    setTimeout(() => setCopiedField(null), 2000);
  };

  // User Preference States (persisted in localStorage)
  const [userPreferences, setUserPreferences] = useState(() => {
    const personaMeta = getPersonaAvatarMeta(userRole);
    const defaults = {
      displayName: userProfile?.displayName || personaMeta.personaName,
      email: userProfile?.email || `${userRole}@healix.ai`,
      timezone: 'UTC',
      density: 'comfortable',
      soundEnabled: true,
      browserNotifications: true,
      sev0Push: true,
      weeklyFinOpsDigest: true,
      personalApiKey: 'hlx_usr_live_88f921e04a7b9012'
    };
    try {
      const saved = localStorage.getItem('healix_user_preferences_v1');
      if (saved) {
        return {
          ...defaults,
          ...JSON.parse(saved),
          displayName: userProfile?.displayName || defaults.displayName,
          email: userProfile?.email || defaults.email,
        };
      }
    } catch {
      // Ignore storage read errors
    }
    return defaults;
  });

  React.useEffect(() => {
    if (userProfile) {
      setUserPreferences(prev => ({
        ...prev,
        displayName: userProfile.displayName || prev.displayName,
        email: userProfile.email || prev.email,
      }));
    }
  }, [userProfile?.displayName, userProfile?.email, userRole]);

  // Hydrate personal preferences from Firestore when authenticated
  React.useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    let active = true;
    getDoc(doc(db, 'users', uid))
      .then((snap) => {
        if (!active || !snap.exists()) return;
        const data = snap.data() as Record<string, any>;
        if (data.preferences && typeof data.preferences === 'object') {
          if (data.preferences.theme === 'light' || data.preferences.theme === 'dark') {
            syncThemeForUser(uid, data.preferences.theme);
          }
          setUserPreferences((prev) => ({
            ...prev,
            ...data.preferences,
            displayName: typeof data.displayName === 'string' ? data.displayName : prev.displayName,
            email: typeof data.email === 'string' ? data.email : prev.email,
          }));
        }
      })
      .catch((err) => {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      });
    return () => {
      active = false;
    };
  }, [userProfile?.uid]);

  const tenantId = activeTenant?.id || 'tenant-global-fintech';

  // Super Admin Configuration States
  const [adminConfig, setAdminConfig] = useState({
    enforceSsoMfa: true,
    sessionTimeoutMinutes: 60,
    ssoProvider: 'aws_iam_identity_center',
    ssoMetadataUrl: 'https://portal.sso.us-east-1.amazonaws.com/saml/metadata/Njk4MjE0NDEyMDA5',
    activeLlmEngine: 'healix_copilot',
    geminiServerStatus: 'Active & Verified (Server-Side Secret)',
    maxMonthlyTenantTokensUSD: 25000,
    kmsProvider: 'aws_kms',
    kmsKeyArn: 'arn:aws:kms:us-east-1:481920418832:key/c48921ea-782b-4190-b1a9',
    keyRotationDays: 90,
    auditRetentionDays: 365,
    immutableLedgerStatus: 'SHA-256 Merkle Verification Active',
    emergencyKillSwitchActive: false
  });

  React.useEffect(() => {
    const unsub = subscribeGlobalPolicies(tenantId, (policy) => {
      setAdminConfig((prev) => ({
        ...prev,
        ...policy
      }));
    });
    return () => unsub();
  }, [tenantId]);

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    const prefsToPersist = { ...userPreferences, theme };
    try {
      localStorage.setItem('healix_user_preferences_v1', JSON.stringify(prefsToPersist));
    } catch {
      // Ignore storage write errors
    }
    const uid = auth.currentUser?.uid || userProfile?.uid;
    setTheme(theme, uid);
    if (auth.currentUser?.uid) {
      try {
        const { personalApiKey: _omitKey, email: _omitEmail, ...syncablePrefs } = prefsToPersist;
        await updateDoc(
          doc(db, 'users', auth.currentUser.uid),
          cleanFirestoreData({
            displayName: userPreferences.displayName.slice(0, 128),
            preferences: syncablePrefs,
          })
        );
        showToast('Personal preferences and theme synced to your account.', 'success');
        return;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${auth.currentUser.uid}`);
        showToast('Saved locally — account sync unavailable in preview mode.', 'info');
        return;
      }
    }
    showToast('Personal preferences and theme updated for your profile.', 'success');
  };

  const handleSaveAdminConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      showToast('Action forbidden: Super Admin credentials required.', 'warning');
      return;
    }
    await saveGlobalPoliciesToDb(tenantId, {
      tenantId,
      ...adminConfig
    }, userProfile?.displayName || 'Super Admin');
    await logGlobalPolicyChange(
      tenantId,
      'global_admin_config',
      'previous_config',
      JSON.stringify(adminConfig),
      userProfile?.displayName || 'Super Admin',
      'Updated global tenancy and security compliance policies'
    );
    showToast('Global Super Admin policies persisted to Firestore & applied.', 'success');
  };

  const handleToggleEmergencyKillSwitch = async () => {
    if (!isSuperAdmin) {
      showToast('Only Super Administrators may trigger the emergency kill-switch.', 'warning');
      return;
    }
    const next = !adminConfig.emergencyKillSwitchActive;
    const nextConfig = { ...adminConfig, emergencyKillSwitchActive: next };
    setAdminConfig(nextConfig);
    await saveGlobalPoliciesToDb(tenantId, {
      tenantId,
      ...nextConfig
    }, userProfile?.displayName || 'Super Admin');
    await logGlobalPolicyChange(
      tenantId,
      'emergency_kill_switch',
      String(!next),
      String(next),
      userProfile?.displayName || 'Super Admin',
      next ? 'Emergency kill-switch engaged globally' : 'Emergency kill-switch disengaged'
    );
    if (next) {
      showToast('EMERGENCY KILL-SWITCH ENGAGED & PERSISTED: All autonomous remediation playbooks paused globally.', 'warning');
    } else {
      showToast('Emergency kill-switch disengaged. Autonomous playbooks resumed.', 'info');
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Feedback */}
      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-2xl border text-xs sm:text-sm flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-3 ${
          toast.type === 'success' ? 'bg-emerald-950/90 text-emerald-200 border-emerald-800' :
          toast.type === 'info' ? 'bg-blue-950/90 text-blue-200 border-blue-800' :
          'bg-rose-950/90 text-rose-200 border-rose-800'
        }`}>
          {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          {toast.type === 'info' && <Info className="w-4 h-4 text-blue-400 shrink-0" />}
          {toast.type === 'warning' && <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header Card */}
      <ConsoleCard padding="lg" className="space-y-4">
        <ConsoleCardHeader
          title="Settings & Administration"
          subtitle={`Profile preferences, display settings, and Super Admin security policies · ${roleDef.name} · ${activeTenant.name}`}
          action={
            <PillToggle
              ariaLabel="Settings section"
              value={activeTab}
              onChange={setActiveTab}
              options={[
                { id: 'preferences', label: 'User Preferences', icon: <User className="w-3.5 h-3.5" /> },
                {
                  id: 'admin',
                  label: isSuperAdmin ? 'Super Admin (ROOT)' : 'Super Admin',
                  icon: <ShieldCheck className="w-3.5 h-3.5" />,
                },
              ]}
            />
          }
        />
      </ConsoleCard>

      {/* TAB 1: USER PREFERENCES (Accessible to all roles) */}
      {activeTab === 'preferences' && (
        <form onSubmit={handleSavePreferences} className="space-y-6">
          {/* Card 1: Identity & Profile */}
          <ConsoleCard padding="lg" className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--hx-border)]">
              <div className="flex items-center gap-3.5 min-w-0">
                <PersonaAvatar
                  role={userRole}
                  photoUrl={userProfile?.photoURL}
                  name={userPreferences.displayName}
                  size="xl"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-[var(--hx-accent-primary)] shrink-0" />
                    <h2 className="text-[16px] font-semibold text-[var(--hx-text-primary)] truncate">
                      User Profile &amp; Identity
                    </h2>
                  </div>
                  <p className="text-xs text-[var(--hx-text-muted)] truncate mt-0.5">
                    {userPreferences.displayName} · {getPersonaAvatarMeta(userRole).title} · {roleDef.name}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono text-[var(--hx-text-dim)] px-2.5 py-1 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] shrink-0">
                {userProfile?.department || getPersonaAvatarMeta(userRole).department}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">Display Name</label>
                <input
                  type="text"
                  value={userPreferences.displayName}
                  onChange={(e) => setUserPreferences({ ...userPreferences, displayName: e.target.value })}
                  className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">Email Address (SSO Authenticated)</label>
                <input
                  type="email"
                  value={userPreferences.email}
                  disabled
                  className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-400 cursor-not-allowed font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">Assigned RBAC Role</label>
                <div className="p-2.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-sky-400" />
                    <span className="text-xs font-semibold text-zinc-200">{roleDef.name}</span>
                  </div>
                  <span className="text-[10px] text-zinc-500">Managed by Tenant Admin</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">Active Tenant Organization</label>
                <div className="p-2.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-blue-400" />
                    <span className="text-xs font-semibold text-zinc-200">{activeTenant.name}</span>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500">{activeTenant.tier} Tier</span>
                </div>
              </div>
            </div>
          </ConsoleCard>

          {/* Card 2: Interface & Display Preferences */}
          <ConsoleCard padding="lg" className="space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[var(--hx-border)]">
              <Sliders className="w-4 h-4 text-[var(--hx-accent-primary)]" />
              <h2 className="text-[16px] font-semibold text-[var(--hx-text-primary)]">Display &amp; Interface Settings</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="space-y-1.5">
                <label htmlFor="settings-theme-select" className="font-semibold text-zinc-300">
                  Application Theme
                </label>
                <select
                  id="settings-theme-select"
                  value={theme}
                  onChange={(e) => {
                    const nextTheme = e.target.value as Theme;
                    const uid = auth.currentUser?.uid || userProfile?.uid;
                    setTheme(nextTheme, uid);
                    showToast(
                      `Theme switched to ${nextTheme === 'light' ? 'Clean Light' : 'Enterprise Dark'}.`,
                      'info'
                    );
                    if (auth.currentUser?.uid) {
                      void updateDoc(
                        doc(db, 'users', auth.currentUser.uid),
                        cleanFirestoreData({ 'preferences.theme': nextTheme })
                      ).catch(() => {});
                    }
                  }}
                  className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-sky-500 cursor-pointer"
                >
                  <option value="dark">Enterprise Dark (Default)</option>
                  <option value="light">Clean Light</option>
                </select>
                <p className="text-[11px] text-zinc-400">
                  Persisted per user ({userProfile?.email || 'local session'}).
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-zinc-300">Timezone Display</label>
                <select
                  value={userPreferences.timezone}
                  onChange={(e) => setUserPreferences({ ...userPreferences, timezone: e.target.value })}
                  className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-sky-500 font-mono"
                >
                  <option value="UTC">UTC (Coordinated Universal Time)</option>
                  <option value="America/New_York">America/New_York (EST / EDT)</option>
                  <option value="America/Los_Angeles">America/Los_Angeles (PST / PDT)</option>
                  <option value="Europe/London">Europe/London (GMT / BST)</option>
                  <option value="Asia/Tokyo">Asia/Tokyo (JST)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-zinc-300">Table & Metric Density</label>
                <select
                  value={userPreferences.density}
                  onChange={(e) => setUserPreferences({ ...userPreferences, density: e.target.value })}
                  className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-sky-500"
                >
                  <option value="comfortable">Comfortable Spacing</option>
                  <option value="compact">Compact (SRE High Density)</option>
                </select>
              </div>
            </div>
          </ConsoleCard>

          {/* Card 3: Alert & Notification Preferences */}
          <div className="bg-[var(--hx-surface)] border border-[var(--hx-border)] rounded-[20px] p-6 space-y-4" style={{ boxShadow: 'var(--hx-shadow-card)' }}>
            <div className="flex items-center gap-2.5 pb-3 border-b border-[var(--hx-border)]">
              <Bell className="w-4 h-4 text-[var(--hx-success)]" />
              <h2 className="text-[16px] font-semibold text-[var(--hx-text-primary)]">Personal Notification Preferences</h2>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#0D0E14] border border-white/[0.08]">
                <div className="space-y-0.5">
                  <div className="font-semibold text-zinc-200 flex items-center gap-2">
                    {userPreferences.soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-zinc-500" />}
                    Auditory Alerts for Disaster (Sev-0) Incidents
                  </div>
                  <div className="text-[11px] text-zinc-400">Play an audible chime when an active Sev-0 incident triggers an escalation.</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={userPreferences.soundEnabled}
                  aria-label="Toggle auditory alerts for Sev-0 incidents"
                  onClick={() => setUserPreferences({ ...userPreferences, soundEnabled: !userPreferences.soundEnabled })}
                  className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                    userPreferences.soundEnabled ? 'bg-emerald-600' : 'bg-zinc-700'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                    userPreferences.soundEnabled ? 'left-6' : 'left-1'
                  }`} />
                </button>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-[#0D0E14] border border-white/[0.08]">
                <div className="space-y-0.5">
                  <div className="font-semibold text-zinc-200">Browser Desktop Notifications</div>
                  <div className="text-[11px] text-zinc-400">Display OS notification banners for critical alerts when Healix is running in background.</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={userPreferences.browserNotifications}
                  aria-label="Toggle browser desktop notifications"
                  onClick={() => setUserPreferences({ ...userPreferences, browserNotifications: !userPreferences.browserNotifications })}
                  className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                    userPreferences.browserNotifications ? 'bg-emerald-600' : 'bg-zinc-700'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                    userPreferences.browserNotifications ? 'left-6' : 'left-1'
                  }`} />
                </button>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-[#0D0E14] border border-white/[0.08]">
                <div className="space-y-0.5">
                  <div className="font-semibold text-zinc-200">Weekly FinOps Savings Digest</div>
                  <div className="text-[11px] text-zinc-400">Receive an email summary of autonomous cloud cost optimizations and captured savings.</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={userPreferences.weeklyFinOpsDigest}
                  aria-label="Toggle weekly FinOps savings digest"
                  onClick={() => setUserPreferences({ ...userPreferences, weeklyFinOpsDigest: !userPreferences.weeklyFinOpsDigest })}
                  className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                    userPreferences.weeklyFinOpsDigest ? 'bg-emerald-600' : 'bg-zinc-700'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                    userPreferences.weeklyFinOpsDigest ? 'left-6' : 'left-1'
                  }`} />
                </button>
              </div>
            </div>
          </div>

          {/* Card 4: Personal CLI / API Token */}
          <div className="bg-[#07080D] border border-white/[0.08] rounded-2xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center gap-2.5 pb-3 border-b border-white/[0.08]">
              <KeyRound className="w-4 h-4 text-sky-400" />
              <h2 className="text-sm font-bold text-zinc-100">Personal Healix CLI Access Token</h2>
            </div>

            <div className="space-y-2 text-xs">
              <p className="text-zinc-400 text-[11px]">
                Use this scoped token to authenticate the <code className="text-zinc-200 bg-[#0D0E14] px-1 py-0.5 rounded">healix</code> CLI tool from your local terminal.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  value={userPreferences.personalApiKey}
                  readOnly
                  className="flex-1 bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 font-mono text-zinc-300 text-xs focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => copyToClipboard(userPreferences.personalApiKey, 'API Key')}
                  className="px-3 py-2 bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-200 border border-white/[0.12] rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedField === 'API Key' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Copy</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="submit"
              className="px-5 py-2.5 text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white rounded-xl transition-colors shadow-lg shadow-sky-950/40 cursor-pointer"
            >
              Save Preferences
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: SUPER ADMIN & FLEET CONTROLS (Strictly separated) */}
      {activeTab === 'admin' && (
        <div className="space-y-6">
          {/* Super Admin Notice Banner */}
          <div className={`p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isSuperAdmin
              ? 'bg-[var(--status-warning-bg)] border-[var(--status-warning-border)]'
              : 'bg-[var(--hx-surface)] border-[var(--hx-border)]'
          }`}>
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl border ${
                isSuperAdmin
                  ? 'bg-amber-500/15 border-[var(--status-warning-border)] text-[var(--status-warning)]'
                  : 'bg-[var(--hx-surface-inset)] text-[var(--hx-text-dim)] border-[var(--hx-border)]'
              }`}>
                {isSuperAdmin ? <ShieldAlert className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
              </div>
              <div>
                <h3 className="text-sm font-bold text-[var(--hx-text-primary)] flex flex-wrap items-center gap-2">
                  <span>SUPER ADMIN SYSTEM CONTROLS</span>
                  {isSuperAdmin ? (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-[var(--status-warning)] font-mono font-bold border border-[var(--status-warning-border)]">
                      ROOT PRIVILEGES ACTIVE
                    </span>
                  ) : (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--hx-surface-inset)] text-[var(--hx-text-muted)] font-mono border border-[var(--hx-border)]">
                      READ-ONLY (ELEVATED ROLE REQUIRED)
                    </span>
                  )}
                </h3>
                <p className="text-xs text-[var(--hx-text-muted)] mt-0.5">
                  Global cryptographic keys, enterprise SSO federation, Gemini AI server configurations, and platform blast-radius kill-switches.
                </p>
              </div>
            </div>

            {isSuperAdmin && (
              <button
                type="button"
                onClick={handleToggleEmergencyKillSwitch}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-lg flex items-center gap-2 cursor-pointer ${
                  adminConfig.emergencyKillSwitchActive
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950/40'
                    : 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-950/40'
                }`}
              >
                <Flame className="w-4 h-4" />
                <span>
                  {adminConfig.emergencyKillSwitchActive ? 'Disengage Kill-Switch' : 'Emergency Kill-Switch'}
                </span>
              </button>
            )}
          </div>

          <form onSubmit={handleSaveAdminConfig} className="space-y-6">
            {/* Section 1: Enterprise SSO & OIDC */}
            <div className="bg-[#07080D] border border-white/[0.08] rounded-2xl p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
                <div className="flex items-center gap-2.5">
                  <Lock className="w-4 h-4 text-sky-400" />
                  <h3 className="text-sm font-bold text-zinc-100">Enterprise Single Sign-On (SSO) & OIDC</h3>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-semibold border border-emerald-500/40">
                  SAML 2.0 / OIDC Active
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1.5">
                  <label className="font-semibold text-zinc-300">Identity Provider Federation</label>
                  <select
                    value={adminConfig.ssoProvider}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setAdminConfig({ ...adminConfig, ssoProvider: e.target.value })}
                    className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-zinc-200 focus:outline-none focus:border-sky-500 disabled:opacity-60"
                  >
                    <option value="aws_iam_identity_center">AWS IAM Identity Center (AWS SSO)</option>
                    <option value="okta">Okta Universal Directory</option>
                    <option value="azure_ad">Microsoft Entra ID (Azure AD)</option>
                    <option value="google_workspace">Google Workspace Enterprise</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-semibold text-zinc-300">Session Max Inactivity Timeout</label>
                  <select
                    value={adminConfig.sessionTimeoutMinutes}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setAdminConfig({ ...adminConfig, sessionTimeoutMinutes: Number(e.target.value) })}
                    className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-zinc-200 focus:outline-none focus:border-sky-500 disabled:opacity-60 font-mono"
                  >
                    <option value={15}>15 Minutes (High Security Banking)</option>
                    <option value={60}>60 Minutes (Standard Enterprise)</option>
                    <option value={480}>8 Hours (Operations Floor)</option>
                  </select>
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label className="font-semibold text-zinc-300">Identity Provider SAML Metadata Endpoint</label>
                  <input
                    type="text"
                    value={adminConfig.ssoMetadataUrl}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setAdminConfig({ ...adminConfig, ssoMetadataUrl: e.target.value })}
                    className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-zinc-300 font-mono text-[11px] focus:outline-none focus:border-sky-500 disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-[#0D0E14] border border-white/[0.08] text-xs">
                <div className="space-y-0.5">
                  <div className="font-semibold text-zinc-200">Enforce Hardware Security Keys / MFA</div>
                  <div className="text-[11px] text-zinc-400">Require FIDO2 / WebAuthn token authentication for all Tenant Admins.</div>
                </div>
                <input
                  type="checkbox"
                  checked={adminConfig.enforceSsoMfa}
                  disabled={!isSuperAdmin}
                  onChange={(e) => setAdminConfig({ ...adminConfig, enforceSsoMfa: e.target.checked })}
                  className="rounded text-sky-500 focus:ring-0 w-4 h-4 disabled:opacity-60"
                />
              </div>
            </div>

            {/* Section 2: AI Model & LLM Engine Configuration */}
            <div className="bg-[#07080D] border border-white/[0.08] rounded-2xl p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-sky-400" />
                  <h3 className="text-sm font-bold text-zinc-100">AI Model & LLM Engine Configuration</h3>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono font-semibold border border-sky-500/40">
                  Server-Side Gemini API Key
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1.5">
                  <label className="font-semibold text-zinc-300">Active Copilot & RCA Model</label>
                  <select
                    value={adminConfig.activeLlmEngine}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setAdminConfig({ ...adminConfig, activeLlmEngine: e.target.value })}
                    className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-zinc-200 focus:outline-none focus:border-sky-500 disabled:opacity-60"
                  >
                    <option value="healix_copilot">Healix Copilot (Active Production Engine)</option>
                    <option value="gemini_flash_lite">Google Gemini Flash Lite (High Throughput)</option>
                    <option value="bedrock_claude_3_5">Anthropic Claude 3.5 Sonnet (Amazon Bedrock)</option>
                    <option value="bedrock_titan">Amazon Titan Text Premier</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-semibold text-zinc-300">Server-Side Secret Pipeline</label>
                  <div className="p-2.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] flex items-center justify-between">
                    <span className="font-mono text-emerald-400 text-[11px] flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {adminConfig.geminiServerStatus}
                    </span>
                    <span className="text-[10px] text-zinc-500">Zero Client Exposure</span>
                  </div>
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label className="font-semibold text-zinc-300">Global Tenant Monthly Token Spend Ceiling</label>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      value={adminConfig.maxMonthlyTenantTokensUSD}
                      disabled={!isSuperAdmin}
                      onChange={(e) => setAdminConfig({ ...adminConfig, maxMonthlyTenantTokensUSD: Number(e.target.value) })}
                      className="w-48 bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-zinc-200 font-mono text-xs focus:outline-none focus:border-sky-500 disabled:opacity-60"
                    />
                    <span className="text-zinc-400 text-xs font-mono">USD per month across all tenant fleets</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Section 3: Cryptographic KMS & Audit Ledger */}
            <div className="bg-[#07080D] border border-white/[0.08] rounded-2xl p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
                <div className="flex items-center gap-2.5">
                  <Key className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-sm font-bold text-zinc-100">Cryptographic KMS & Immutable Ledger</h3>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-semibold border border-emerald-500/40">
                  SOC2 Type II & HIPAA Enforced
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1.5">
                  <label className="font-semibold text-zinc-300">Key Management Service (KMS)</label>
                  <input
                    type="text"
                    value={adminConfig.kmsKeyArn}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setAdminConfig({ ...adminConfig, kmsKeyArn: e.target.value })}
                    className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-zinc-300 font-mono text-[11px] focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-semibold text-zinc-300">Audit Log Retention Policy</label>
                  <select
                    value={adminConfig.auditRetentionDays}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setAdminConfig({ ...adminConfig, auditRetentionDays: Number(e.target.value) })}
                    className="w-full bg-[#0D0E14] border border-white/[0.08] rounded-lg px-3 py-2 text-zinc-200 font-mono focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                  >
                    <option value={90}>90 Days (Development Fleet)</option>
                    <option value={365}>365 Days (1 Year SOC2 Standard)</option>
                    <option value={2555}>7 Years (Banking & FINRA Strict)</option>
                  </select>
                </div>
              </div>
            </div>

            {isSuperAdmin && (
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-black rounded-xl transition-colors shadow-lg shadow-amber-950/40 cursor-pointer font-mono font-bold"
                >
                  Apply Global Super Admin Policies
                </button>
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
};
