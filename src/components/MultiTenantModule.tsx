import React, { useState, useEffect, useMemo } from 'react';
import { 
  Building2, 
  Users, 
  ShieldCheck, 
  ShieldAlert, 
  Plus, 
  Search, 
  Filter, 
  ArrowLeft, 
  ChevronRight, 
  Zap, 
  Activity, 
  DollarSign, 
  Layers, 
  Cpu, 
  Check, 
  AlertTriangle, 
  Lock, 
  Unlock, 
  RefreshCw, 
  UserPlus, 
  MoreVertical, 
  Sparkles, 
  Globe, 
  Server, 
  Clock, 
  Eye, 
  EyeOff, 
  Trash2, 
  Power, 
  Sliders, 
  ArrowUpRight, 
  TrendingUp, 
  FileText, 
  BarChart3, 
  Download, 
  CheckCircle2, 
  XCircle, 
  X
} from 'lucide-react';
import { ConsoleCard, ConsoleCardHeader } from './ui/ConsoleSystem';
import { PersonaAvatar } from './ui/PersonaAvatar';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  BarChart, 
  Bar, 
  PieChart, 
  Pie, 
  Cell, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend 
} from 'recharts';
import { 
  UserRole, 
  Tenant, 
  TenantUserItem, 
  TenantTier, 
  TenantStatus, 
  GlobalFleetUsageSummary 
} from '../types';
import { 
  subscribeAllTenants, 
  subscribeTenantUsers, 
  createNewTenant, 
  updateTenantDetails, 
  toggleTenantStatus, 
  updateTenantUserRole, 
  updateTenantUserStatus, 
  createTenantUser, 
  computeGlobalUsageSummary, 
  INITIAL_TENANT_USERS 
} from '../lib/multiTenantData';
import { ROLE_DEFINITIONS } from '../lib/rbac';
import { useAuth } from '../context/AuthContext';

interface MultiTenantModuleProps {
  userRole: UserRole;
  activeTenant: Tenant;
  onNavigateModule?: (moduleId: string) => void;
}

export const MultiTenantModule: React.FC<MultiTenantModuleProps> = ({
  userRole,
  activeTenant,
  onNavigateModule
}) => {
  const { switchTenant } = useAuth();

  // Active view tabs: 'fleets' | 'detail' | 'global_usage'
  const [activeTab, setActiveTab] = useState<'fleets' | 'detail' | 'global_usage'>('fleets');
  
  // Data states
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState<string>('tenant-global-fintech');
  const [tenantUsers, setTenantUsers] = useState<TenantUserItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);
  const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(null);

  // Search and filter states
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | TenantStatus>('all');
  const [tierFilter, setTierFilter] = useState<'all' | TenantTier>('all');
  const [userSearchQuery, setUserSearchQuery] = useState<string>('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | UserRole>('all');

  // Modal states
  const [showCreateTenantModal, setShowCreateTenantModal] = useState<boolean>(false);
  const [showAddUserModal, setShowAddUserModal] = useState<boolean>(false);
  const [showDeactivateModal, setShowDeactivateModal] = useState<boolean>(false);
  const [tenantToDeactivate, setTenantToDeactivate] = useState<Tenant | null>(null);

  // New Tenant Form
  const [newTenantForm, setNewTenantForm] = useState({
    name: '',
    slug: '',
    tier: 'Enterprise' as TenantTier,
    region: 'us-east-1 (N. Virginia)',
    clusterCount: 16,
    adminName: '',
    adminEmail: '',
    description: ''
  });
  const [isCreatingTenant, setIsCreatingTenant] = useState<boolean>(false);

  // New User Form
  const [newUserForm, setNewUserForm] = useState({
    displayName: '',
    email: '',
    role: 'ops_engineer' as UserRole,
    department: 'Site Reliability Engineering'
  });
  const [isAddingUser, setIsAddingUser] = useState<boolean>(false);

  // 1. Subscribe to all tenants
  useEffect(() => {
    setIsLoading(true);
    const unsubscribe = subscribeAllTenants((loadedTenants) => {
      setTenants(loadedTenants);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // 2. Subscribe to users of selected tenant
  useEffect(() => {
    if (!selectedTenantId) return;
    const unsubscribe = subscribeTenantUsers(selectedTenantId, (loadedUsers) => {
      setTenantUsers(loadedUsers);
    });
    return () => unsubscribe();
  }, [selectedTenantId]);

  // Selected tenant object
  const currentSelectedTenant = useMemo(() => {
    return tenants.find(t => t.id === selectedTenantId) || tenants[0] || activeTenant;
  }, [tenants, selectedTenantId, activeTenant]);

  // Global usage metrics computation
  const globalSummary: GlobalFleetUsageSummary = useMemo(() => {
    return computeGlobalUsageSummary(tenants);
  }, [tenants]);

  // Filtered tenants list
  const filteredTenants = useMemo(() => {
    return tenants.filter(t => {
      const matchSearch = 
        t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.slug.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.region.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.adminEmail.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchStatus = statusFilter === 'all' || t.status === statusFilter;
      const matchTier = tierFilter === 'all' || t.tier === tierFilter;
      
      return matchSearch && matchStatus && matchTier;
    });
  }, [tenants, searchQuery, statusFilter, tierFilter]);

  // Filtered tenant users
  const filteredUsers = useMemo(() => {
    return tenantUsers.filter(u => {
      const matchSearch = 
        u.displayName.toLowerCase().includes(userSearchQuery.toLowerCase()) ||
        u.email.toLowerCase().includes(userSearchQuery.toLowerCase()) ||
        u.department.toLowerCase().includes(userSearchQuery.toLowerCase());
      
      const matchRole = userRoleFilter === 'all' || u.role === userRoleFilter;
      return matchSearch && matchRole;
    });
  }, [tenantUsers, userSearchQuery, userRoleFilter]);

  // Auto-dismiss feedback notifications
  const notifySuccess = (msg: string) => {
    setActionSuccessMessage(msg);
    setTimeout(() => setActionSuccessMessage(null), 4500);
  };
  const notifyError = (msg: string) => {
    setActionErrorMessage(msg);
    setTimeout(() => setActionErrorMessage(null), 5500);
  };

  // Handlers
  const handleAutoSlug = (name: string) => {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    setNewTenantForm(prev => ({ ...prev, name, slug }));
  };

  const handleCreateTenantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTenantForm.name || !newTenantForm.adminEmail) {
      notifyError('Please specify the organization name and administrator email.');
      return;
    }
    setIsCreatingTenant(true);
    const result = await createNewTenant({
      name: newTenantForm.name,
      slug: newTenantForm.slug || newTenantForm.name.toLowerCase().replace(/[^a-z0-9]/g, '-'),
      tier: newTenantForm.tier,
      region: newTenantForm.region,
      clusterCount: newTenantForm.clusterCount,
      adminName: newTenantForm.adminName || 'Admin',
      adminEmail: newTenantForm.adminEmail,
      description: newTenantForm.description
    });
    setIsCreatingTenant(false);
    if (result.success && result.tenant) {
      notifySuccess(`Tenant "${result.tenant.name}" provisioned successfully with Admin access.`);
      setShowCreateTenantModal(false);
      setSelectedTenantId(result.tenant.id);
      setActiveTab('detail');
      setNewTenantForm({
        name: '',
        slug: '',
        tier: 'Enterprise',
        region: 'us-east-1 (N. Virginia)',
        clusterCount: 16,
        adminName: '',
        adminEmail: '',
        description: ''
      });
    } else {
      notifyError(result.error || 'Failed to provision tenant.');
    }
  };

  const handleAddUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserForm.email || !newUserForm.displayName) {
      notifyError('Please enter user name and corporate email address.');
      return;
    }
    setIsAddingUser(true);
    const result = await createTenantUser({
      tenantId: currentSelectedTenant.id,
      email: newUserForm.email,
      displayName: newUserForm.displayName,
      role: newUserForm.role,
      department: newUserForm.department
    });
    setIsAddingUser(false);
    if (result.success && result.user) {
      notifySuccess(`User ${result.user.displayName} (${result.user.email}) added as ${ROLE_DEFINITIONS[result.user.role].name}.`);
      setShowAddUserModal(false);
      setNewUserForm({
        displayName: '',
        email: '',
        role: 'ops_engineer',
        department: 'Site Reliability Engineering'
      });
    } else {
      notifyError(result.error || 'Failed to add user to tenant.');
    }
  };

  const handleRoleChange = async (userId: string, newRole: UserRole) => {
    const success = await updateTenantUserRole(userId, newRole);
    if (success) {
      notifySuccess(`Role updated to ${ROLE_DEFINITIONS[newRole].name}.`);
    } else {
      notifyError('Failed to update role in directory.');
    }
  };

  const handleUserStatusToggle = async (user: TenantUserItem) => {
    const nextStatus = user.status === 'active' ? 'suspended' : 'active';
    const success = await updateTenantUserStatus(user.uid, nextStatus);
    if (success) {
      notifySuccess(`User ${user.displayName} has been ${nextStatus === 'suspended' ? 'suspended' : 'reactivated'}.`);
    } else {
      notifyError('Failed to alter user status.');
    }
  };

  const handleDeactivateTenantConfirm = async () => {
    if (!tenantToDeactivate) return;
    const nextStatus: TenantStatus = tenantToDeactivate.status === 'active' ? 'suspended' : 'active';
    const res = await toggleTenantStatus(tenantToDeactivate.id, nextStatus);
    if (res.success) {
      notifySuccess(res.message);
      setShowDeactivateModal(false);
      setTenantToDeactivate(null);
    } else {
      notifyError(res.message);
    }
  };

  /* =========================================================================================
   * 403 SECURITY GATE: STRICT SUPER ADMIN CHECK
   * If any other role navigates here, show a security lockdown message and audit notice.
   * ========================================================================================= */
  if (userRole !== 'super_admin') {
    return (
      <div id="multi-tenant-forbidden-gate" className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="relative mb-6">
          <div className="w-20 h-20 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
            <ShieldAlert className="w-10 h-10" />
          </div>
          <div className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-rose-500 text-white flex items-center justify-center text-xs font-bold">
            <Lock className="w-3.5 h-3.5" />
          </div>
        </div>

        <span className="px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase bg-rose-500/10 text-rose-300 border border-rose-500/30 mb-3">
          403 Access Forbidden • Super Admin Zone
        </span>

        <h2 className="text-2xl sm:text-3xl font-bold text-white mb-3">
          Multi-Tenant Fleet Administration Restricted
        </h2>

        <p className="text-sm text-zinc-400 max-w-lg mb-6 leading-relaxed">
          This control surface manages global cross-organization tenant infrastructure, billing quotas, 
          and cross-cluster routing policies. Your current role (<span className="text-white font-semibold">{ROLE_DEFINITIONS[userRole]?.name || userRole}</span>) does not hold global Super Admin privileges.
        </p>

        <div className="p-3.5 rounded-xl bg-[#110E1C] border border-white/10 text-xs text-zinc-400 max-w-md mb-8 flex items-center gap-3">
          <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0" />
          <span>Unauthorized access attempts are cryptographically timestamped in the immutable audit ledger.</span>
        </div>

        <button
          id="back-to-overview-forbidden-btn"
          onClick={() => onNavigateModule ? onNavigateModule('overview') : null}
          className="px-6 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 shadow-lg shadow-sky-900/30 transition-all cursor-pointer flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Return to Incident Overview
        </button>
      </div>
    );
  }

  return (
    <div id="multi-tenant-admin-root" className="space-y-6">
      {/* SUCCESS / ERROR TOAST NOTIFICATIONS */}
      {actionSuccessMessage && (
        <div id="tenant-action-success-toast" className="p-4 rounded-xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-sm flex items-center justify-between shadow-lg shadow-emerald-950/50 animate-in fade-in">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="font-medium">{actionSuccessMessage}</span>
          </div>
          <button onClick={() => setActionSuccessMessage(null)} className="text-emerald-400 hover:text-emerald-200">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {actionErrorMessage && (
        <div id="tenant-action-error-toast" className="p-4 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-300 text-sm flex items-center justify-between shadow-lg shadow-rose-950/50 animate-in fade-in">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
            <span className="font-medium">{actionErrorMessage}</span>
          </div>
          <button onClick={() => setActionErrorMessage(null)} className="text-rose-400 hover:text-rose-200">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* HEADER WITH SUPER ADMIN CONTEXT AND PILL TABS */}
      <ConsoleCard padding="lg" className="space-y-5">
        <ConsoleCardHeader
          title={
            <span className="inline-flex flex-wrap items-center gap-2.5">
              <span>Multi-Tenant Fleet Administration</span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)] border border-[var(--border-brand)]">
                {tenants.length} Organizations
              </span>
            </span>
          }
          subtitle="Enterprise organizations, role hierarchies, and fleet lifecycle management · Super Admin Only"
        />

        {/* SINGLE-ROW PILL TAB CONTROLS */}
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[14px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] max-w-full">
          <button
            id="tab-fleets-btn"
            onClick={() => setActiveTab('fleets')}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium transition-all flex items-center gap-2 cursor-pointer shrink-0 whitespace-nowrap ${
              activeTab === 'fleets'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
            <span>Fleet Directory</span>
            <span className="text-[11px] font-mono text-[var(--hx-text-dim)] tabular-nums">{tenants.length}</span>
          </button>

          <button
            id="tab-detail-btn"
            onClick={() => setActiveTab('detail')}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium transition-all flex items-center gap-2 cursor-pointer shrink-0 whitespace-nowrap ${
              activeTab === 'detail'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Tenant Detail &amp; Users</span>
          </button>

          <button
            id="tab-global-usage-btn"
            onClick={() => setActiveTab('global_usage')}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium transition-all flex items-center gap-2 cursor-pointer shrink-0 whitespace-nowrap ${
              activeTab === 'global_usage'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 text-[var(--hx-accent-secondary)]" />
            <span>Global Usage</span>
          </button>
        </div>
      </ConsoleCard>

      {/* =========================================================================================
       * TAB 1: FLEET DIRECTORY & TENANT LIST
       * ========================================================================================= */}
      {activeTab === 'fleets' && (
        <div id="fleets-view-container" className="space-y-6">
          {/* SUPER ADMIN FLEET SUMMARY RIBBON */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/10 hover:border-sky-500/30 transition-all">
              <div className="flex items-center justify-between text-zinc-400 text-xs font-medium mb-1">
                <span>Active Fleets</span>
                <Building2 className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-2xl font-bold text-white flex items-baseline gap-2">
                <span>{globalSummary.activeTenantsCount}</span>
                <span className="text-xs text-zinc-500 font-normal">/ {globalSummary.totalTenants} total</span>
              </div>
              <div className="text-[11px] text-emerald-400 mt-1 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                {globalSummary.suspendedTenantsCount} suspended
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/10 hover:border-sky-500/30 transition-all">
              <div className="flex items-center justify-between text-zinc-400 text-xs font-medium mb-1">
                <span>Total Managed Clusters</span>
                <Server className="w-4 h-4 text-cyan-400" />
              </div>
              <div className="text-2xl font-bold text-white flex items-baseline gap-2">
                <span>{globalSummary.totalClusters}</span>
                <span className="text-xs text-zinc-500 font-normal">K8s & eBPF</span>
              </div>
              <div className="text-[11px] text-cyan-400 mt-1 flex items-center gap-1">
                Across 6 global cloud regions
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/10 hover:border-sky-500/30 transition-all">
              <div className="flex items-center justify-between text-zinc-400 text-xs font-medium mb-1">
                <span>Global Autonomous Rate</span>
                <Zap className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-bold text-white flex items-baseline gap-2">
                <span>{globalSummary.globalAutoHealRate}%</span>
                <span className="text-xs text-emerald-400 font-medium">auto-resolved</span>
              </div>
              <div className="text-[11px] text-zinc-400 mt-1">
                {globalSummary.totalAutoRemediations} / {globalSummary.totalIncidents} incidents
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/10 hover:border-sky-500/30 transition-all">
              <div className="flex items-center justify-between text-zinc-400 text-xs font-medium mb-1">
                <span>Monthly AI Token Spend</span>
                <DollarSign className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-bold text-white flex items-baseline gap-2">
                <span>${globalSummary.totalTokenSpendUSD.toLocaleString()}</span>
                <span className="text-xs text-zinc-500 font-normal">USD</span>
              </div>
              <div className="text-[11px] text-sky-400 mt-1 flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                {globalSummary.totalTokensConsumedM}M LLM tokens consumed
              </div>
            </div>
          </div>

          {/* SEARCH, FILTER AND ACTION BAR */}
          <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="tenant-search-input"
                  type="text"
                  placeholder="Search tenants, slug, region..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300">
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Status filter */}
              <select
                id="tenant-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-3 py-1.5 rounded-lg bg-[#07080D] border border-white/10 text-xs text-zinc-300 focus:outline-none focus:border-sky-500"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="suspended">Suspended</option>
                <option value="provisioning">Provisioning</option>
              </select>

              {/* Tier filter */}
              <select
                id="tenant-tier-filter"
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value as any)}
                className="px-3 py-1.5 rounded-lg bg-[#07080D] border border-white/10 text-xs text-zinc-300 focus:outline-none focus:border-sky-500"
              >
                <option value="all">All Tiers</option>
                <option value="Enterprise">Enterprise Tier</option>
                <option value="Scale">Scale Tier</option>
                <option value="Starter">Starter Tier</option>
              </select>
            </div>

            {/* CREATE NEW TENANT BUTTON */}
            <button
              id="create-new-tenant-modal-btn"
              onClick={() => setShowCreateTenantModal(true)}
              className="w-full sm:w-auto px-4 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 shadow-md shadow-sky-900/30 transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Tenant</span>
            </button>
          </div>

          {/* TENANT CARDS GRID */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTenants.map((t) => {
              const isSelected = selectedTenantId === t.id;
              const isCurrentSessionActive = activeTenant?.id === t.id;

              return (
                <div
                  key={t.id}
                  id={`tenant-card-${t.id}`}
                  className={`p-5 rounded-2xl bg-[#0D0E14] border transition-all relative flex flex-col justify-between ${
                    isSelected
                      ? 'border-sky-500/60 ring-1 ring-sky-500/40'
                      : 'border-white/10 hover:border-white/20'
                  }`}
                >
                  <div>
                    {/* TOP ROW: TIER, STATUS, CLUSTER BADGE */}
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                          t.tier === 'Enterprise'
                            ? 'bg-sky-500/10 text-sky-300 border-sky-500/30'
                            : t.tier === 'Scale'
                            ? 'bg-blue-500/10 text-blue-300 border-blue-500/30'
                            : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                        }`}>
                          {t.tier} Tier
                        </span>

                        {isCurrentSessionActive && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-300 border border-blue-500/30">
                            Active Context
                          </span>
                        )}
                      </div>

                      {/* STATUS PILL */}
                      <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1.5 border ${
                        t.status === 'active'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : t.status === 'suspended'
                          ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                          : 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          t.status === 'active' ? 'bg-emerald-400' : t.status === 'suspended' ? 'bg-amber-400' : 'bg-cyan-400'
                        }`} />
                        {t.status.toUpperCase()}
                      </span>
                    </div>

                    {/* NAME & SLUG */}
                    <h3 className="text-base font-bold text-white mb-1 tracking-tight flex items-center justify-between">
                      <span>{t.name}</span>
                    </h3>
                    <div className="text-xs text-zinc-500 font-mono mb-3">
                      slug: {t.slug}
                    </div>

                    <p className="text-xs text-zinc-400 line-clamp-2 mb-4 leading-relaxed">
                      {t.description || 'Enterprise workload cluster with autonomous incident resolution and real-time observability.'}
                    </p>

                    {/* METRIC MATRIX FOR THIS TENANT */}
                    <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-[#07080D] border border-white/5 mb-4 text-center">
                      <div>
                        <div className="text-[10px] text-zinc-500">Users</div>
                        <div className="text-xs font-bold text-zinc-200 mt-0.5 flex items-center justify-center gap-1">
                          <Users className="w-3 h-3 text-sky-400" />
                          <span>{t.userCount}</span>
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-zinc-500">Clusters</div>
                        <div className="text-xs font-bold text-zinc-200 mt-0.5 flex items-center justify-center gap-1">
                          <Server className="w-3 h-3 text-cyan-400" />
                          <span>{t.clusterCount}</span>
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-zinc-500">Monthly Spend</div>
                        <div className="text-xs font-bold text-emerald-400 mt-0.5">
                          ${t.tokenSpendMonthlyUSD?.toLocaleString()}
                        </div>
                      </div>
                    </div>

                    {/* REGION & ADMIN EMAIL */}
                    <div className="space-y-1.5 text-xs text-zinc-400 pb-2 border-b border-white/5 mb-4">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-zinc-500 flex items-center gap-1">
                          <Globe className="w-3 h-3" /> Region:
                        </span>
                        <span className="text-zinc-300 font-mono">{t.region}</span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-zinc-500 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Created:
                        </span>
                        <span className="text-zinc-400">
                          {new Date(t.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* ACTIONS */}
                  <div className="flex items-center gap-2 pt-2">
                    <button
                      id={`inspect-tenant-${t.id}`}
                      onClick={() => {
                        setSelectedTenantId(t.id);
                        setActiveTab('detail');
                      }}
                      className="flex-1 py-2 rounded-xl text-xs font-bold text-white bg-sky-600/30 hover:bg-sky-600/50 border border-sky-500/40 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-sky-300" />
                      <span>Inspect & Users</span>
                    </button>

                    <button
                      id={`switch-context-${t.id}`}
                      onClick={() => {
                        switchTenant(t.id);
                        notifySuccess(`Switched active context to ${t.name}`);
                      }}
                      title="Switch active session tenant context"
                      className="p-2 rounded-xl bg-[#07080D] hover:bg-[#201b38] border border-white/10 text-zinc-300 hover:text-white transition-all cursor-pointer"
                    >
                      <ArrowUpRight className="w-4 h-4" />
                    </button>

                    {/* DEACTIVATE / ACTIVATE TOGGLE */}
                    <button
                      id={`toggle-status-${t.id}`}
                      onClick={() => {
                        setTenantToDeactivate(t);
                        setShowDeactivateModal(true);
                      }}
                      title={t.status === 'active' ? 'Deactivate / Suspend Tenant' : 'Reactivate Tenant'}
                      className={`p-2 rounded-xl border transition-all cursor-pointer ${
                        t.status === 'active'
                          ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border-amber-500/30'
                          : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                      }`}
                    >
                      <Power className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =========================================================================================
       * TAB 2: PER-TENANT DETAIL VIEW & USER ROLE MANAGEMENT
       * ========================================================================================= */}
      {activeTab === 'detail' && currentSelectedTenant && (
        <div id="tenant-detail-container" className="space-y-6">
          {/* HEADER ROW WITH TENANT SELECTOR & QUICK ACTIONS */}
          <div className="p-5 rounded-2xl bg-[#0D0E14] border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3">
              <button
                onClick={() => setActiveTab('fleets')}
                className="p-2 rounded-xl bg-[#07080D] hover:bg-[#0B0D14] border border-white/10 text-zinc-400 hover:text-white transition-all cursor-pointer"
                title="Back to all fleets"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h2 className="text-xl font-bold text-white tracking-tight">
                    {currentSelectedTenant.name}
                  </h2>
                  <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                    currentSelectedTenant.tier === 'Enterprise'
                      ? 'bg-sky-500/10 text-sky-300 border-sky-500/30'
                      : 'bg-blue-500/10 text-blue-300 border-blue-500/30'
                  }`}>
                    {currentSelectedTenant.tier}
                  </span>
                  <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                    currentSelectedTenant.status === 'active'
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                  }`}>
                    {currentSelectedTenant.status.toUpperCase()}
                  </span>
                </div>
                <div className="text-xs text-zinc-400 flex flex-wrap items-center gap-3">
                  <span>ID: <code className="text-zinc-300 font-mono">{currentSelectedTenant.id}</code></span>
                  <span>•</span>
                  <span>Region: <span className="text-zinc-300 font-mono">{currentSelectedTenant.region}</span></span>
                  <span>•</span>
                  <span>Admin: <span className="text-sky-300">{currentSelectedTenant.adminEmail}</span></span>
                </div>
              </div>
            </div>

            {/* TENANT SELECTOR DROPDOWN & ACTIONS */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                id="tenant-detail-selector"
                value={selectedTenantId}
                onChange={(e) => setSelectedTenantId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-zinc-200 focus:outline-none focus:border-sky-500"
              >
                {tenants.map(t => (
                  <option key={t.id} value={t.id}>{t.name} ({t.tier})</option>
                ))}
              </select>

              <button
                id="switch-tenant-detail-btn"
                onClick={() => {
                  switchTenant(currentSelectedTenant.id);
                  notifySuccess(`Switched workspace context to ${currentSelectedTenant.name}`);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600/30 hover:bg-blue-600/50 border border-blue-500/30 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Switch Context</span>
              </button>

              <button
                id="deactivate-tenant-detail-btn"
                onClick={() => {
                  setTenantToDeactivate(currentSelectedTenant);
                  setShowDeactivateModal(true);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
                  currentSelectedTenant.status === 'active'
                    ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30'
                    : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{currentSelectedTenant.status === 'active' ? 'Deactivate Tenant' : 'Activate Tenant'}</span>
              </button>
            </div>
          </div>

          {/* TENANT STATS STRIP */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/10">
              <div className="text-[11px] text-zinc-400 mb-1 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-sky-400" />
                <span>Directory Users</span>
              </div>
              <div className="text-xl font-bold text-white">{tenantUsers.length} Users</div>
              <div className="text-[11px] text-zinc-500 mt-0.5">
                {tenantUsers.filter(u => u.status === 'active').length} active, {tenantUsers.filter(u => u.status === 'suspended').length} suspended
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/10">
              <div className="text-[11px] text-zinc-400 mb-1 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-rose-400" />
                <span>All-Time Incidents</span>
              </div>
              <div className="text-xl font-bold text-white">{currentSelectedTenant.totalIncidentsAllTime}</div>
              <div className="text-[11px] text-emerald-400 mt-0.5">
                {currentSelectedTenant.autoRemediationsCount} auto-healed
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/10">
              <div className="text-[11px] text-zinc-400 mb-1 flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-cyan-400" />
                <span>Cluster Quota</span>
              </div>
              <div className="text-xl font-bold text-white">{currentSelectedTenant.clusterCount} Nodes</div>
              <div className="text-[11px] text-zinc-400 mt-0.5">
                eBPF Mesh active
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/10">
              <div className="text-[11px] text-zinc-400 mb-1 flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                <span>AI Token Budget</span>
              </div>
              <div className="text-xl font-bold text-emerald-400">${currentSelectedTenant.tokenSpendMonthlyUSD?.toLocaleString()}</div>
              <div className="text-[11px] text-zinc-500 mt-0.5">
                {currentSelectedTenant.tokenTokensMonthlyM}M tokens/mo
              </div>
            </div>
          </div>

          {/* USER DIRECTORY & ROLE MANAGEMENT SECTION */}
          <div className="p-5 rounded-2xl bg-[#0D0E14] border border-white/10 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/5">
              <div>
                <h3 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                  <Users className="w-4 h-4 text-sky-400" />
                  User List & Role Hierarchy ({filteredUsers.length})
                </h3>
                <p className="text-xs text-zinc-400">
                  Assign granular permissions across Super Admin, Tenant Admin, Ops Engineer, Approver, Auditor, and Viewer.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3 h-3 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="user-search-input"
                    type="text"
                    placeholder="Search users..."
                    value={userSearchQuery}
                    onChange={(e) => setUserSearchQuery(e.target.value)}
                    className="pl-8 pr-3 py-1.5 rounded-lg bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500 w-40 sm:w-48"
                  />
                </div>

                <select
                  id="user-role-filter"
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#07080D] border border-white/10 text-xs text-zinc-300 focus:outline-none focus:border-sky-500"
                >
                  <option value="all">All Roles</option>
                  <option value="super_admin">Super Admin</option>
                  <option value="tenant_admin">Tenant Admin</option>
                  <option value="ops_engineer">Ops Engineer</option>
                  <option value="approver">Approver</option>
                  <option value="auditor">Auditor</option>
                  <option value="viewer">Viewer</option>
                </select>

                <button
                  id="open-add-user-modal-btn"
                  onClick={() => setShowAddUserModal(true)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Invite Member</span>
                </button>
              </div>
            </div>

            {/* USERS TABLE */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-zinc-300">
                <thead className="bg-[#07080D] text-zinc-400 font-semibold border-b border-white/5">
                  <tr>
                    <th className="py-3 px-4 rounded-l-xl whitespace-nowrap">User</th>
                    <th className="py-3 px-4 whitespace-nowrap">Department</th>
                    <th className="py-3 px-4 whitespace-nowrap">Role Assignment</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 whitespace-nowrap">Last Activity</th>
                    <th className="py-3 px-4 text-right rounded-r-xl whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredUsers.map((u) => {
                    const roleInfo = ROLE_DEFINITIONS[u.role] || ROLE_DEFINITIONS.viewer;

                    return (
                      <tr key={u.uid} id={`user-row-${u.uid}`} className="hover:bg-white/[0.02] transition-colors">
                        {/* USER NAME & EMAIL */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <PersonaAvatar
                              role={u.role}
                              photoUrl={u.photoURL}
                              name={u.displayName}
                              size="sm"
                            />
                            <div>
                              <div className="font-semibold text-white flex items-center gap-1.5">
                                {u.displayName}
                                {u.role === 'super_admin' && (
                                  <ShieldCheck className="w-3.5 h-3.5 text-sky-400" title="Super Admin Authority" />
                                )}
                              </div>
                              <div className="text-zinc-500 font-mono text-[11px]">{u.email}</div>
                            </div>
                          </div>
                        </td>

                        {/* DEPARTMENT */}
                        <td className="py-3.5 px-4 text-zinc-400">
                          {u.department || 'Infrastructure'}
                        </td>

                        {/* ROLE SELECTOR DROPDOWN */}
                        <td className="py-3.5 px-4">
                          <select
                            id={`role-select-${u.uid}`}
                            value={u.role}
                            onChange={(e) => handleRoleChange(u.uid, e.target.value as UserRole)}
                            className="px-2.5 py-1 rounded-lg bg-[#07080D] border border-white/10 text-xs font-medium text-white focus:outline-none focus:border-sky-500"
                          >
                            <option value="super_admin">Super Admin (Global)</option>
                            <option value="tenant_admin">Tenant Admin</option>
                            <option value="ops_engineer">Ops Engineer</option>
                            <option value="approver">Approver</option>
                            <option value="auditor">Auditor</option>
                            <option value="viewer">Viewer (Read-Only)</option>
                          </select>
                        </td>

                        {/* STATUS PILL */}
                        <td className="py-3.5 px-4">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            u.status === 'active'
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                              : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                          }`}>
                            {u.status.toUpperCase()}
                          </span>
                        </td>

                        {/* LAST LOGIN */}
                        <td className="py-3.5 px-4 text-zinc-400 text-[11px]">
                          {u.lastLoginAt.includes('T')
                            ? new Date(u.lastLoginAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                            : u.lastLoginAt}
                        </td>

                        {/* ACTION BUTTONS */}
                        <td className="py-3.5 px-4 text-right">
                          <button
                            id={`user-toggle-status-${u.uid}`}
                            onClick={() => handleUserStatusToggle(u)}
                            className={`p-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                              u.status === 'active'
                                ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30'
                                : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                            }`}
                            title={u.status === 'active' ? 'Suspend User Access' : 'Reactivate User'}
                          >
                            {u.status === 'active' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================================
       * TAB 3: GLOBAL USAGE VIEW (INTERNAL HEALIX ONLY)
       * ========================================================================================= */}
      {activeTab === 'global_usage' && (
        <div id="global-usage-container" className="space-y-6">
          {/* INTERNAL HEALIX WATERMARK BANNER */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-sky-950/40 via-[#120E22] to-blue-950/40 border border-sky-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg shadow-sky-950/20">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-300 shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-sky-300 flex items-center gap-2">
                  <span>Healix Internal Telemetry & Fleet Ledger</span>
                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-sky-500/30 text-white font-mono">CONFIDENTIAL</span>
                </div>
                <div className="text-xs text-zinc-400 mt-0.5">
                  Aggregated telemetry across all active customer tenants, LLM token consumption, and autonomous auto-heal rates.
                </div>
              </div>
            </div>

            <button
              id="export-telemetry-btn"
              onClick={() => {
                notifySuccess('Telemetry report snapshot exported to client memory.');
              }}
              className="px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/30 text-xs font-semibold text-sky-200 transition-all flex items-center justify-center gap-2 cursor-pointer self-start sm:self-auto shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Fleet Report</span>
            </button>
          </div>

          {/* TOP 4 AGGREGATE STATS */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-[#0D0E14] border border-white/10">
              <div className="text-xs text-zinc-400 mb-1 flex items-center justify-between">
                <span>Total Fleet Incidents</span>
                <Activity className="w-4 h-4 text-rose-400" />
              </div>
              <div className="text-2xl font-bold text-white">{globalSummary.totalIncidents.toLocaleString()}</div>
              <div className="text-xs text-emerald-400 mt-1 flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5" />
                +{globalSummary.monthlyGrowthPercent}% month-over-month
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-[#0D0E14] border border-white/10">
              <div className="text-xs text-zinc-400 mb-1 flex items-center justify-between">
                <span>Auto-Remediations Executed</span>
                <Zap className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-bold text-white">{globalSummary.totalAutoRemediations.toLocaleString()}</div>
              <div className="text-xs text-emerald-400 mt-1">
                {globalSummary.globalAutoHealRate}% Success Rate without human paging
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-[#0D0E14] border border-white/10">
              <div className="text-xs text-zinc-400 mb-1 flex items-center justify-between">
                <span>Total AI Token Spend</span>
                <DollarSign className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-bold text-white">${globalSummary.totalTokenSpendUSD.toLocaleString()}</div>
              <div className="text-xs text-sky-400 mt-1">
                {globalSummary.totalTokensConsumedM}M total LLM tokens processed
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-[#0D0E14] border border-white/10">
              <div className="text-xs text-zinc-400 mb-1 flex items-center justify-between">
                <span>Fleetwide MTTR</span>
                <Clock className="w-4 h-4 text-cyan-400" />
              </div>
              <div className="text-2xl font-bold text-white">{globalSummary.avgMttrMinutes} mins</div>
              <div className="text-xs text-emerald-400 mt-1">
                Down from 38.5 mins legacy MTTR
              </div>
            </div>
          </div>

          {/* TELEMETRY CHARTS: INCIDENT & REMEDIATION TRENDS + TOKEN SPEND BY TENANT */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* HISTORICAL TRENDS AREA CHART */}
            <div className="p-5 rounded-2xl bg-[#0D0E14] border border-white/10 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white tracking-tight">
                    Cross-Tenant Incident Volume vs Auto-Remediation
                  </h3>
                  <p className="text-xs text-zinc-400">Monthly progression of autonomous self-healing fleet resolution</p>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={globalSummary.historicalTrends} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="incidentGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="#F59E0B" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="remediationGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.5}/>
                        <stop offset="95%" stopColor="#38BDF8" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#221F38" />
                    <XAxis dataKey="month" stroke="#71717A" tick={{ fontSize: 11 }} />
                    <YAxis stroke="#71717A" tick={{ fontSize: 11 }} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#0B0D14', borderColor: 'rgba(255,255,255,0.12)', borderRadius: '10px', fontSize: '12px', color: '#fff' }} 
                    />
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                    <Area type="monotone" dataKey="incidents" name="Total Incidents" stroke="#F59E0B" fillOpacity={1} fill="url(#incidentGrad)" strokeWidth={2} />
                    <Area type="monotone" dataKey="autoRemediations" name="Auto-Remediated" stroke="#38BDF8" fillOpacity={1} fill="url(#remediationGrad)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* MONTHLY TOKEN SPEND PER TENANT BAR CHART */}
            <div className="p-5 rounded-2xl bg-[#0D0E14] border border-white/10 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white tracking-tight">
                    Monthly AI Token Spend ($ USD) by Organization
                  </h3>
                  <p className="text-xs text-zinc-400">Live compute & reasoning consumption across enterprise tiers</p>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={tenants} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#221F38" />
                    <XAxis dataKey="slug" stroke="#71717A" tick={{ fontSize: 10 }} />
                    <YAxis stroke="#71717A" tick={{ fontSize: 11 }} />
                    <Tooltip 
                      formatter={(val: any) => [`$${val}`, 'Monthly Spend']}
                      contentStyle={{ backgroundColor: '#0B0D14', borderColor: 'rgba(255,255,255,0.12)', borderRadius: '10px', fontSize: '12px', color: '#fff' }} 
                    />
                    <Bar dataKey="tokenSpendMonthlyUSD" name="Spend ($ USD)" fill="#38BDF8" radius={[6, 6, 0, 0]}>
                      {tenants.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.tier === 'Enterprise' ? '#38BDF8' : entry.tier === 'Scale' ? '#3B82F6' : '#10B981'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* CROSS-TENANT COMPARATIVE PERFORMANCE MATRIX */}
          <div className="p-5 rounded-2xl bg-[#0D0E14] border border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-sky-400" />
                  Cross-Tenant Comparative Performance Matrix
                </h3>
                <p className="text-xs text-zinc-400">
                  Direct comparison of incident volume, auto-heal efficacy, and monthly billing metrics.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-zinc-300">
                <thead className="bg-[#07080D] text-zinc-400 font-semibold border-b border-white/5">
                  <tr>
                    <th className="py-3 px-4 rounded-l-xl whitespace-nowrap">Tenant Organization</th>
                    <th className="py-3 px-4 whitespace-nowrap">Tier & Status</th>
                    <th className="py-3 px-4 whitespace-nowrap">Clusters</th>
                    <th className="py-3 px-4 whitespace-nowrap">Incidents</th>
                    <th className="py-3 px-4 whitespace-nowrap">Auto-Healed</th>
                    <th className="py-3 px-4 whitespace-nowrap">Success Rate</th>
                    <th className="py-3 px-4 whitespace-nowrap">Tokens Burned</th>
                    <th className="py-3 px-4 text-right rounded-r-xl whitespace-nowrap">Monthly Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {tenants.map((t) => {
                    const successRate = t.totalIncidentsAllTime > 0 
                      ? ((t.autoRemediationsCount / t.totalIncidentsAllTime) * 100).toFixed(1)
                      : '100.0';

                    return (
                      <tr key={t.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-3.5 px-4 font-semibold text-white">
                          <div>{t.name}</div>
                          <div className="text-[11px] text-zinc-500 font-mono">{t.slug}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-500/10 text-sky-300 border border-sky-500/30">
                              {t.tier}
                            </span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                              t.status === 'active' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'
                            }`}>
                              {t.status}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-zinc-300 font-mono">{t.clusterCount} nodes</td>
                        <td className="py-3.5 px-4 text-zinc-300">{t.totalIncidentsAllTime}</td>
                        <td className="py-3.5 px-4 text-emerald-400 font-medium">{t.autoRemediationsCount}</td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <div className="w-16 h-1.5 rounded-full bg-[#0B0D14] overflow-hidden">
                              <div 
                                className="h-full bg-emerald-400 rounded-full" 
                                style={{ width: `${Math.min(Number(successRate), 100)}%` }} 
                              />
                            </div>
                            <span className="font-semibold text-emerald-400">{successRate}%</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-sky-300 font-mono">{t.tokenTokensMonthlyM}M</td>
                        <td className="py-3.5 px-4 text-right font-bold text-white">
                          ${t.tokenSpendMonthlyUSD?.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================================
       * MODAL 1: CREATE NEW TENANT
       * ========================================================================================= */}
      {showCreateTenantModal && (
        <div id="create-tenant-modal-backdrop" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg rounded-2xl bg-[#0D0E14] border border-white/15 p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center">
                  <Plus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white tracking-tight">Create New Tenant Fleet</h3>
                  <p className="text-xs text-zinc-400">Provision an isolated organization with dedicated quotas</p>
                </div>
              </div>
              <button 
                onClick={() => setShowCreateTenantModal(false)}
                className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-white/5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTenantSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Organization / Fleet Name *
                </label>
                <input
                  id="new-tenant-name"
                  type="text"
                  required
                  placeholder="e.g. Nexus Media Systems"
                  value={newTenantForm.name}
                  onChange={(e) => handleAutoSlug(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Slug Identifier *
                  </label>
                  <input
                    id="new-tenant-slug"
                    type="text"
                    required
                    placeholder="nexus-media"
                    value={newTenantForm.slug}
                    onChange={(e) => setNewTenantForm(prev => ({ ...prev, slug: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-zinc-300 font-mono focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Plan Tier *
                  </label>
                  <select
                    id="new-tenant-tier"
                    value={newTenantForm.tier}
                    onChange={(e) => setNewTenantForm(prev => ({ ...prev, tier: e.target.value as TenantTier }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white focus:outline-none focus:border-sky-500"
                  >
                    <option value="Enterprise">Enterprise (Unlimited, 24/7 SLA)</option>
                    <option value="Scale">Scale (Up to 32 clusters)</option>
                    <option value="Starter">Starter (Up to 8 clusters)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Primary Cloud Region
                  </label>
                  <select
                    id="new-tenant-region"
                    value={newTenantForm.region}
                    onChange={(e) => setNewTenantForm(prev => ({ ...prev, region: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white focus:outline-none focus:border-sky-500"
                  >
                    <option value="us-east-1 (N. Virginia)">us-east-1 (N. Virginia)</option>
                    <option value="us-west-2 (Oregon)">us-west-2 (Oregon)</option>
                    <option value="eu-west-1 (Ireland)">eu-west-1 (Ireland)</option>
                    <option value="ap-northeast-1 (Tokyo)">ap-northeast-1 (Tokyo)</option>
                    <option value="eu-central-1 (Frankfurt)">eu-central-1 (Frankfurt)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Initial Cluster Allocation
                  </label>
                  <input
                    id="new-tenant-clusters"
                    type="number"
                    min={1}
                    max={128}
                    value={newTenantForm.clusterCount}
                    onChange={(e) => setNewTenantForm(prev => ({ ...prev, clusterCount: parseInt(e.target.value) || 6 }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Admin Contact Name *
                  </label>
                  <input
                    id="new-tenant-admin-name"
                    type="text"
                    required
                    placeholder="Alex Morgan"
                    value={newTenantForm.adminName}
                    onChange={(e) => setNewTenantForm(prev => ({ ...prev, adminName: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Admin Corporate Email *
                  </label>
                  <input
                    id="new-tenant-admin-email"
                    type="email"
                    required
                    placeholder="alex@nexusmedia.com"
                    value={newTenantForm.adminEmail}
                    onChange={(e) => setNewTenantForm(prev => ({ ...prev, adminEmail: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Description / Workload Details
                </label>
                <textarea
                  id="new-tenant-description"
                  rows={2}
                  placeholder="Primary microservices, streaming ingestion, and critical database replica nodes."
                  value={newTenantForm.description}
                  onChange={(e) => setNewTenantForm(prev => ({ ...prev, description: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowCreateTenantModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white hover:bg-white/5 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  id="confirm-create-tenant-submit"
                  type="submit"
                  disabled={isCreatingTenant}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isCreatingTenant ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Provision Fleet</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================================
       * MODAL 2: ADD USER TO TENANT
       * ========================================================================================= */}
      {showAddUserModal && (
        <div id="add-user-modal-backdrop" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-[#0D0E14] border border-white/15 p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white tracking-tight">Invite Member</h3>
                  <p className="text-xs text-zinc-400">Add user to {currentSelectedTenant.name}</p>
                </div>
              </div>
              <button 
                onClick={() => setShowAddUserModal(false)}
                className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-white/5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddUserSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Full Name *
                </label>
                <input
                  id="new-user-name"
                  type="text"
                  required
                  placeholder="Taylor Swift"
                  value={newUserForm.displayName}
                  onChange={(e) => setNewUserForm(prev => ({ ...prev, displayName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Corporate Email *
                </label>
                <input
                  id="new-user-email"
                  type="email"
                  required
                  placeholder="taylor@company.com"
                  value={newUserForm.email}
                  onChange={(e) => setNewUserForm(prev => ({ ...prev, email: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Role Hierarchy *
                  </label>
                  <select
                    id="new-user-role"
                    value={newUserForm.role}
                    onChange={(e) => setNewUserForm(prev => ({ ...prev, role: e.target.value as UserRole }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white focus:outline-none focus:border-sky-500"
                  >
                    <option value="tenant_admin">Tenant Admin</option>
                    <option value="ops_engineer">Ops Engineer</option>
                    <option value="approver">Approver</option>
                    <option value="auditor">Auditor</option>
                    <option value="viewer">Viewer</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Department
                  </label>
                  <input
                    id="new-user-dept"
                    type="text"
                    placeholder="SRE / Cloud Ops"
                    value={newUserForm.department}
                    onChange={(e) => setNewUserForm(prev => ({ ...prev, department: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowAddUserModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white hover:bg-white/5 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  id="confirm-add-user-submit"
                  type="submit"
                  disabled={isAddingUser}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isAddingUser ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Grant Access</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================================
       * MODAL 3: DEACTIVATE / REACTIVATE TENANT CONFIRMATION
       * ========================================================================================= */}
      {showDeactivateModal && tenantToDeactivate && (
        <div id="deactivate-tenant-modal-backdrop" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-[#0D0E14] border border-white/15 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-amber-400">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white tracking-tight">
                  {tenantToDeactivate.status === 'active' ? 'Suspend Tenant Fleet?' : 'Reactivate Tenant Fleet?'}
                </h3>
                <span className="text-xs text-zinc-400 font-mono">{tenantToDeactivate.name}</span>
              </div>
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed">
              {tenantToDeactivate.status === 'active'
                ? `Deactivating this organization will halt autonomous auto-remediation playbooks, pause eBPF telemetry streaming, and suspend user authentication for all members in ${tenantToDeactivate.name}.`
                : `Reactivating this organization will immediately restore cluster connectivity, re-enable autonomous remediation playbooks, and permit tenant users to sign in.`}
            </p>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  setShowDeactivateModal(false);
                  setTenantToDeactivate(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white hover:bg-white/5 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                id="confirm-deactivate-tenant-btn"
                onClick={handleDeactivateTenantConfirm}
                className={`px-5 py-2 rounded-xl text-xs font-bold text-white shadow-md transition-all flex items-center gap-2 cursor-pointer ${
                  tenantToDeactivate.status === 'active'
                    ? 'bg-amber-600 hover:bg-amber-500'
                    : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>Confirm {tenantToDeactivate.status === 'active' ? 'Suspension' : 'Reactivation'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
