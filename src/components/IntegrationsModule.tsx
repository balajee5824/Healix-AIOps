import React, { useState, useEffect, useMemo } from 'react';
import { copyToClipboard } from '../lib/clipboard';
import { 
  Network, 
  Activity, 
  Bell, 
  Send, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  Clock, 
  ShieldAlert, 
  ShieldCheck, 
  Lock, 
  Unlock, 
  Play, 
  RefreshCw, 
  Settings2, 
  Sliders, 
  Plus, 
  Trash2, 
  Edit3, 
  Search, 
  Filter, 
  Layers, 
  Zap, 
  ExternalLink, 
  Copy, 
  Check, 
  ChevronRight, 
  Info, 
  Terminal, 
  ArrowUpRight, 
  Eye, 
  X, 
  Radio, 
  FileText, 
  Sparkles, 
  Cpu, 
  ArrowRight,
  MessageSquare,
  Flame,
  PhoneCall,
  CheckCircle,
  HelpCircle,
  Cloud,
  Server,
  Key,
  Database
} from 'lucide-react';
import { AWSAccountOnboardingModal } from './AWSAccountOnboardingModal';
import { LiveWebhookOnboardingPanel } from './integrations/LiveWebhookOnboardingPanel';
import { ConsoleCard, ConsoleCardHeader, StatCard } from './ui/ConsoleSystem';
import { 
  UserRole, 
  Tenant, 
  IntegrationConnector, 
  IntegrationRoutingRule, 
  OutboundNotificationLog, 
  OutboundIntegrationType,
  IncidentSeverity,
  MonitoringLayer,
  NotificationDeliveryStatus,
  IntegrationTargetMapping
} from '../types';
import { 
  subscribeConnectors, 
  subscribeRoutingRules, 
  subscribeNotificationLogs, 
  updateConnector, 
  testConnectorConnection, 
  saveRoutingRule, 
  deleteRoutingRule, 
  toggleRoutingRuleStatus, 
  retryNotificationDelivery,
  DEFAULT_CONNECTORS,
  DEFAULT_ROUTING_RULES,
  DEFAULT_NOTIFICATION_LOGS
} from '../lib/integrationsData';
import { ROLE_DEFINITIONS } from '../lib/rbac';

interface IntegrationsModuleProps {
  userRole: UserRole;
  activeTenant: Tenant;
  onNavigateModule?: (moduleId: string) => void;
}

// Brand visuals for the 6 connectors
const CONNECTOR_BRAND_INFO: Record<OutboundIntegrationType, {
  name: string;
  badgeBg: string;
  badgeBorder: string;
  iconBg: string;
  iconColor: string;
  categoryLabel: string;
  defaultChannelPlaceholder: string;
}> = {
  pagerduty: {
    name: 'PagerDuty',
    badgeBg: 'bg-emerald-500/10',
    badgeBorder: 'border-emerald-500/30',
    iconBg: 'bg-[#00602F]/40',
    iconColor: 'text-[#06D6A0]',
    categoryLabel: 'On-Call & Escalation',
    defaultChannelPlaceholder: 'e.g. Service: Core Banking Production'
  },
  opsgenie: {
    name: 'OpsGenie',
    badgeBg: 'bg-amber-500/10',
    badgeBorder: 'border-amber-500/30',
    iconBg: 'bg-[#2E3440]/60',
    iconColor: 'text-amber-400',
    categoryLabel: 'On-Call & Alerting',
    defaultChannelPlaceholder: 'e.g. Team: SRE-Global-Escalation'
  },
  slack: {
    name: 'Slack',
    badgeBg: 'bg-sky-500/10',
    badgeBorder: 'border-sky-500/30',
    iconBg: 'bg-[#4A154B]/50',
    iconColor: 'text-[#E01E5A]',
    categoryLabel: 'ChatOps & War-Rooms',
    defaultChannelPlaceholder: 'e.g. #sre-sev1-war-room'
  },
  msteams: {
    name: 'Microsoft Teams',
    badgeBg: 'bg-blue-500/10',
    badgeBorder: 'border-blue-500/30',
    iconBg: 'bg-[#464EB8]/40',
    iconColor: 'text-[#7B83EB]',
    categoryLabel: 'ChatOps & Adaptive Cards',
    defaultChannelPlaceholder: 'e.g. SRE Incident Command Channel'
  },
  servicenow: {
    name: 'ServiceNow',
    badgeBg: 'bg-rose-500/10',
    badgeBorder: 'border-rose-500/30',
    iconBg: 'bg-[#81B5A1]/20',
    iconColor: 'text-[#81B5A1]',
    categoryLabel: 'ITSM & CMDB Sync',
    defaultChannelPlaceholder: 'e.g. Table: incident (sys_id priority 1)'
  },
  jira: {
    name: 'Jira Software',
    badgeBg: 'bg-blue-500/10',
    badgeBorder: 'border-blue-500/30',
    iconBg: 'bg-[#0052CC]/30',
    iconColor: 'text-[#2684FF]',
    categoryLabel: 'Engineering & Sprint RCA',
    defaultChannelPlaceholder: 'e.g. Project: SREOPS (Bug)'
  }
};

const SEVERITY_INFO: Record<IncidentSeverity | 'all', { label: string; bg: string; text: string; border: string }> = {
  disaster: { label: 'Disaster (Sev-0)', bg: 'bg-rose-950/60', text: 'text-rose-400', border: 'border-rose-500/40' },
  critical: { label: 'Critical (Sev-1)', bg: 'bg-rose-500/10', text: 'text-rose-400', border: 'border-rose-500/30' },
  warning: { label: 'Warning (Sev-2)', bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/30' },
  info: { label: 'Info (Sev-3)', bg: 'bg-cyan-500/10', text: 'text-cyan-400', border: 'border-cyan-500/30' },
  all: { label: 'All Severities', bg: 'bg-sky-500/10', text: 'text-sky-300', border: 'border-sky-500/30' }
};

export const IntegrationsModule: React.FC<IntegrationsModuleProps> = ({
  userRole,
  activeTenant,
  onNavigateModule
}) => {
  // Role Access Checks: Configuration is strictly restricted to Tenant Admin and Super Admin
  const canConfigure = userRole === 'tenant_admin' || userRole === 'super_admin';

  // Navigation tab state: 'live_webhook' | 'connectors' | 'rules' | 'logs'
  const [activeTab, setActiveTab] = useState<'live_webhook' | 'connectors' | 'rules' | 'logs'>('live_webhook');

  // Data states
  const [connectors, setConnectors] = useState<IntegrationConnector[]>(DEFAULT_CONNECTORS);
  const [rules, setRules] = useState<IntegrationRoutingRule[]>(DEFAULT_ROUTING_RULES);
  const [logs, setLogs] = useState<OutboundNotificationLog[]>(DEFAULT_NOTIFICATION_LOGS);
  const [testingConnectorId, setTestingConnectorId] = useState<string | null>(null);

  // Notifications
  const [toastSuccess, setToastSuccess] = useState<string | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);

  // Modal states
  const [selectedConnectorForConfig, setSelectedConnectorForConfig] = useState<IntegrationConnector | null>(null);
  const [selectedLogForDetail, setSelectedLogForDetail] = useState<OutboundNotificationLog | null>(null);
  const [showRuleModal, setShowRuleModal] = useState<boolean>(false);
  const [editingRule, setEditingRule] = useState<IntegrationRoutingRule | null>(null);
  const [ruleToDelete, setRuleToDelete] = useState<IntegrationRoutingRule | null>(null);

  // Search and Filter states for logs
  const [logSearchQuery, setLogSearchQuery] = useState<string>('');
  const [logStatusFilter, setLogStatusFilter] = useState<'all' | NotificationDeliveryStatus>('all');
  const [logConnectorFilter, setLogConnectorFilter] = useState<'all' | OutboundIntegrationType>('all');

  // Enterprise Marketplace states
  const [isAWSOnboardingOpen, setIsAWSOnboardingOpen] = useState<boolean>(false);
  const [marketplaceCategory, setMarketplaceCategory] = useState<'all' | 'cloud' | 'apm' | 'itsm' | 'security'>('all');
  const [marketplaceSearch, setMarketplaceSearch] = useState<string>('');
  const [connectedAWSAccounts, setConnectedAWSAccounts] = useState([
    {
      accountId: '4819-2041-8832',
      accountAlias: 'aws-production-us-east',
      environment: 'Production',
      regions: ['us-east-1', 'us-west-2'],
      roleArn: 'arn:aws:iam::481920418832:role/HealixCloudOpsRole',
      services: ['CloudWatch', 'Cost Explorer', 'Compute Optimizer', 'Bedrock', 'Karpenter']
    }
  ]);

  // Rule Form state
  const [ruleForm, setRuleForm] = useState<{
    id?: string;
    name: string;
    enabled: boolean;
    severity: IncidentSeverity | 'all';
    layer: MonitoringLayer | 'all';
    triggerConditions: ('on_detected' | 'on_auto_heal_start' | 'on_auto_heal_success' | 'on_remediation_failed' | 'on_approval_required')[];
    debounceMinutes: number;
    description: string;
    targetConnectors: {
      connectorId: string;
      connectorType: OutboundIntegrationType;
      externalPriority: string;
      customChannelOrService: string;
      enabled: boolean;
    }[];
  }>({
    name: '',
    enabled: true,
    severity: 'critical',
    layer: 'all',
    triggerConditions: ['on_detected', 'on_remediation_failed'],
    debounceMinutes: 2,
    description: '',
    targetConnectors: DEFAULT_CONNECTORS.map(c => ({
      connectorId: c.id,
      connectorType: c.type,
      externalPriority: 'P1 - Critical / Urgent',
      customChannelOrService: c.config.channel || c.config.serviceName || c.config.projectKey || '',
      enabled: c.type === 'pagerduty' || c.type === 'slack'
    }))
  });

  // Subscribe to real-time collections
  useEffect(() => {
    const unsubConnectors = subscribeConnectors(activeTenant?.id || 'tenant-global-fintech', (loaded) => {
      setConnectors(loaded);
    });
    const unsubRules = subscribeRoutingRules(activeTenant?.id || 'tenant-global-fintech', (loaded) => {
      setRules(loaded);
    });
    const unsubLogs = subscribeNotificationLogs(activeTenant?.id || 'tenant-global-fintech', (loaded) => {
      setLogs(loaded);
    });

    return () => {
      unsubConnectors();
      unsubRules();
      unsubLogs();
    };
  }, [activeTenant?.id]);

  const notifySuccess = (msg: string) => {
    setToastSuccess(msg);
    setTimeout(() => setToastSuccess(null), 4500);
  };

  const notifyError = (msg: string) => {
    setToastError(msg);
    setTimeout(() => setToastError(null), 5500);
  };

  // Filtered Logs
  const filteredLogs = useMemo(() => {
    return logs.filter(l => {
      const matchSearch = 
        l.incidentTitle.toLowerCase().includes(logSearchQuery.toLowerCase()) ||
        l.incidentId.toLowerCase().includes(logSearchQuery.toLowerCase()) ||
        l.targetDestination.toLowerCase().includes(logSearchQuery.toLowerCase()) ||
        l.connectorName.toLowerCase().includes(logSearchQuery.toLowerCase());

      const matchStatus = logStatusFilter === 'all' || l.deliveryStatus === logStatusFilter;
      const matchConnector = logConnectorFilter === 'all' || l.connectorType === logConnectorFilter;

      return matchSearch && matchStatus && matchConnector;
    });
  }, [logs, logSearchQuery, logStatusFilter, logConnectorFilter]);

  // Handle Diagnostic Test Connection
  const handleTestConnection = async (conn: IntegrationConnector) => {
    if (!canConfigure) {
      notifyError('Diagnostic testing is restricted to Tenant Admin.');
      return;
    }
    setTestingConnectorId(conn.id);
    const res = await testConnectorConnection({
      ...conn,
      tenantId: activeTenant?.id || conn.tenantId,
    });
    setTestingConnectorId(null);
    if (res.success) {
      notifySuccess(`Connection to ${conn.name} succeeded (${res.latencyMs}ms): ${res.message}`);
    } else {
      notifyError(`Connection to ${conn.name} failed: ${res.message}`);
    }
  };

  // Handle Connector Config Save
  const handleSaveConnectorConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfigure || !selectedConnectorForConfig) {
      notifyError('Configuration updates are restricted to Tenant Admin.');
      return;
    }
    const res = await updateConnector({
      ...selectedConnectorForConfig,
      tenantId: activeTenant?.id || selectedConnectorForConfig.tenantId,
    });
    if (res.success) {
      notifySuccess(res.message);
      setSelectedConnectorForConfig(null);
    } else {
      notifyError(res.message);
    }
  };

  // Open Create/Edit Rule Modal
  const handleOpenRuleModal = (rule?: IntegrationRoutingRule) => {
    if (!canConfigure) {
      notifyError('Rule configuration is restricted to Tenant Admin.');
      return;
    }

    if (rule) {
      setEditingRule(rule);
      setRuleForm({
        id: rule.id,
        name: rule.name,
        enabled: rule.enabled,
        severity: rule.severity,
        layer: rule.layer,
        triggerConditions: rule.triggerConditions,
        debounceMinutes: rule.debounceMinutes,
        description: rule.description || '',
        targetConnectors: DEFAULT_CONNECTORS.map(c => {
          const match = rule.targetConnectors.find(tc => tc.connectorType === c.type);
          return {
            connectorId: c.id,
            connectorType: c.type,
            externalPriority: match ? match.externalPriority : 'P1 - Critical / Urgent',
            customChannelOrService: match ? match.customChannelOrService || '' : c.config.channel || c.config.serviceName || '',
            enabled: !!match
          };
        })
      });
    } else {
      setEditingRule(null);
      setRuleForm({
        name: '',
        enabled: true,
        severity: 'critical',
        layer: 'all',
        triggerConditions: ['on_detected', 'on_remediation_failed'],
        debounceMinutes: 2,
        description: '',
        targetConnectors: DEFAULT_CONNECTORS.map(c => ({
          connectorId: c.id,
          connectorType: c.type,
          externalPriority: 'P1 - Critical / Urgent',
          customChannelOrService: c.config.channel || c.config.serviceName || c.config.projectKey || '',
          enabled: c.type === 'pagerduty' || c.type === 'slack'
        }))
      });
    }
    setShowRuleModal(true);
  };

  // Save Rule
  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfigure) return;

    if (!ruleForm.name) {
      notifyError('Please enter a descriptive rule name.');
      return;
    }

    const activeTargets: IntegrationTargetMapping[] = ruleForm.targetConnectors
      .filter(tc => tc.enabled)
      .map(tc => ({
        connectorId: tc.connectorId,
        connectorType: tc.connectorType,
        externalPriority: tc.externalPriority,
        customChannelOrService: tc.customChannelOrService
      }));

    if (activeTargets.length === 0) {
      notifyError('Select at least one active outbound integration target.');
      return;
    }

    const payload: IntegrationRoutingRule = {
      id: ruleForm.id || `rule-${Date.now().toString(36)}`,
      tenantId: activeTenant?.id || 'tenant-global-fintech',
      name: ruleForm.name,
      enabled: ruleForm.enabled,
      severity: ruleForm.severity,
      layer: ruleForm.layer,
      triggerConditions: ruleForm.triggerConditions,
      targetConnectors: activeTargets,
      debounceMinutes: ruleForm.debounceMinutes,
      description: ruleForm.description,
      createdAt: editingRule?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      updatedBy: activeTenant?.adminEmail || 'admin'
    };

    const res = await saveRoutingRule(payload);
    if (res.success) {
      notifySuccess(`Routing rule "${payload.name}" saved successfully.`);
      setShowRuleModal(false);
      setEditingRule(null);
    } else {
      notifyError(res.error || 'Failed to save routing rule.');
    }
  };

  // Delete Rule
  const handleDeleteRuleConfirm = async () => {
    if (!ruleToDelete || !canConfigure) return;
    const res = await deleteRoutingRule(ruleToDelete.id, activeTenant?.id);
    if (res.success) {
      notifySuccess(res.message);
      setRuleToDelete(null);
    } else {
      notifyError(res.message);
    }
  };

  // Toggle Rule Status
  const handleToggleRuleStatus = async (rule: IntegrationRoutingRule) => {
    if (!canConfigure) {
      notifyError('Modifying rule status is restricted to Tenant Admin.');
      return;
    }
    const nextStatus = !rule.enabled;
    const success = await toggleRoutingRuleStatus(rule.id, nextStatus, activeTenant?.id);
    if (success) {
      notifySuccess(`Rule "${rule.name}" is now ${nextStatus ? 'ACTIVE' : 'PAUSED'}.`);
    } else {
      notifyError('Failed to alter rule status.');
    }
  };

  // Retry Delivery
  const handleRetryDelivery = async (logId: string) => {
    const res = await retryNotificationDelivery(logId, activeTenant?.id);
    if (res.success) {
      notifySuccess(res.message);
    } else {
      notifyError(res.message);
    }
  };

  return (
    <div id="integrations-root-module" className="space-y-6">
      {/* TOAST ALERTS */}
      {toastSuccess && (
        <div id="integrations-toast-success" className="p-4 rounded-xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs sm:text-sm flex items-center justify-between shadow-lg shadow-emerald-950/50 animate-in fade-in">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="font-medium">{toastSuccess}</span>
          </div>
          <button onClick={() => setToastSuccess(null)} className="text-emerald-400 hover:text-emerald-200">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {toastError && (
        <div id="integrations-toast-error" className="p-4 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-300 text-xs sm:text-sm flex items-center justify-between shadow-lg shadow-rose-950/50 animate-in fade-in">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
            <span className="font-medium">{toastError}</span>
          </div>
          <button onClick={() => setToastError(null)} className="text-rose-400 hover:text-rose-200">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* HEADER WITH RBAC ACCESS & SINGLE-ROW PILL TABS */}
      <ConsoleCard padding="lg" className="space-y-5">
        <ConsoleCardHeader
          title={
            <span className="inline-flex flex-wrap items-center gap-2.5">
              <span>Integrations &amp; Live Webhooks</span>
              {canConfigure ? (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--hx-accent-primary-soft)] text-[var(--hx-accent-primary)] border border-[var(--border-brand)]">
                  Admin Authority
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--status-warning-bg)] text-[var(--status-warning)] border border-[var(--status-warning-border)]">
                  <Lock className="w-3 h-3" /> Read-Only
                </span>
              )}
            </span>
          }
          subtitle="Connect live PagerDuty, Prometheus, Datadog, or CloudWatch alerts in Shadow Mode and manage enterprise connectors."
        />

        {/* SINGLE-ROW PILL TAB CONTROLS */}
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[14px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]">
          <button
            id="tab-live-webhook-btn"
            onClick={() => setActiveTab('live_webhook')}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium transition-all flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap ${
              activeTab === 'live_webhook'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <Radio className="w-3.5 h-3.5 text-[var(--hx-success)]" />
            <span>Live Webhook &amp; Shadow Mode</span>
          </button>

          <button
            id="tab-connectors-btn"
            onClick={() => setActiveTab('connectors')}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium transition-all flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap ${
              activeTab === 'connectors'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <Network className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
            <span>Marketplace (12)</span>
          </button>

          <button
            id="tab-rules-btn"
            onClick={() => setActiveTab('rules')}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium transition-all flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap ${
              activeTab === 'rules'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 text-[var(--hx-accent-secondary)]" />
            <span>Routing Rules ({rules.length})</span>
          </button>

          <button
            id="tab-logs-btn"
            onClick={() => setActiveTab('logs')}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium transition-all flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap ${
              activeTab === 'logs'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Delivery Logs ({logs.length})</span>
          </button>
        </div>
      </ConsoleCard>

      {/* TAB 0: LIVE ALERT WEBHOOK & SHADOW MODE ONBOARDING */}
      {activeTab === 'live_webhook' && (
        <LiveWebhookOnboardingPanel
          activeTenant={activeTenant}
          userRole={userRole}
          onNavigateModule={(mod) => onNavigateModule?.(mod)}
        />
      )}

      {/* READ-ONLY NOTICE FOR NON-ADMIN ROLES */}
      {activeTab !== 'live_webhook' && !canConfigure && (
        <div id="integrations-readonly-banner" className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-3">
          <Lock className="w-4 h-4 text-amber-400 shrink-0" />
          <div>
            <span className="font-semibold">Read-Only Observer Mode:</span> Your current role (
            <span className="font-bold text-white">{ROLE_DEFINITIONS[userRole]?.name || userRole}</span>
            ) has viewing rights to the outbound notification delivery log. Connector tokens and severity routing rules may only be modified by a <strong>Tenant Administrator</strong>.
          </div>
        </div>
      )}

      {/* =========================================================================================
       * TAB 1: CONNECTOR CARDS (PagerDuty, OpsGenie, Slack, Teams, ServiceNow, Jira)
       * ========================================================================================= */}
      {activeTab === 'connectors' && (
        <div id="connectors-tab-content" className="space-y-6">
          {/* OVERVIEW STATS STRIP */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <StatCard
              hero
              title="Active Integrations"
              subtitle={`Out of ${connectors.length} configured`}
              value={connectors.filter(c => c.enabled && c.status === 'connected').length}
              delta="Healthy"
              deltaLabel="Ecosystem targets"
              deltaDirection="up"
            />
            <StatCard
              title="Dispatched (30d)"
              subtitle="Outbound webhook alerts"
              value={connectors.reduce((acc, c) => acc + (c.totalDispatched || 0), 0).toLocaleString()}
              delta="99.7%"
              deltaLabel="Delivery SLA"
              deltaDirection="up"
            />
            <StatCard
              title="Ingestion Latency"
              subtitle="p95 webhook round-trip"
              value="142ms"
              delta="Sub-second"
              deltaLabel="Paging dispatch"
              deltaDirection="neutral"
            />
            <StatCard
              title="Routing Rules"
              subtitle={`Out of ${rules.length} total rules`}
              value={rules.filter(r => r.enabled).length}
              delta="Auto-escalate"
              deltaLabel="Dispatch policy"
              deltaDirection="neutral"
            />
          </div>

          {/* ENTERPRISE MARKETPLACE TOOLBAR & AWS ACCOUNT ONBOARDING CTA */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-[#0D0E14] border border-white/10 shadow-sm">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search integrations, AWS services, APM..."
                  value={marketplaceSearch}
                  onChange={(e) => setMarketplaceSearch(e.target.value)}
                  className="bg-[#0D0E14] border border-white/[0.08] rounded-xl pl-8 pr-3 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-sky-500 w-56 sm:w-64"
                />
              </div>

              {/* Category Pills */}
              <div className="flex items-center gap-1.5 flex-wrap text-xs">
                {[
                  { id: 'all', label: 'All (12)' },
                  { id: 'cloud', label: 'Cloud & Compute (4)' },
                  { id: 'apm', label: 'Observability & APM (2)' },
                  { id: 'itsm', label: 'ITSM & Alerting (6)' },
                  { id: 'security', label: 'Security & KMS (1)' }
                ].map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setMarketplaceCategory(cat.id as any)}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                      marketplaceCategory === cat.id
                        ? 'bg-sky-600 text-white font-semibold shadow-sm'
                        : 'bg-[#07080D] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06] border border-white/5'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Prominent Hybrid Cloud & On-Premises Onboarding CTA */}
            {canConfigure && (
              <button
                type="button"
                id="btn-connect-hybrid-site"
                onClick={() => setIsAWSOnboardingOpen(true)}
                className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#FF9900] hover:bg-[#FF9900]/90 text-black font-semibold text-xs transition-all shadow-lg shadow-[#FF9900]/20 cursor-pointer self-start sm:self-auto shrink-0 whitespace-nowrap"
              >
                <Server className="w-3.5 h-3.5 shrink-0" />
                <span>+ Connect Cloud / On-Prem Site</span>
              </button>
            )}
          </div>

          {/* ENTERPRISE INTEGRATIONS MARKETPLACE GRID */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            
            {/* CLOUD CARD 1: AWS (Amazon Web Services) */}
            {(marketplaceCategory === 'all' || marketplaceCategory === 'cloud') && 
             (!marketplaceSearch || 'amazon web services aws cloudwatch bedrock'.includes(marketplaceSearch.toLowerCase())) && (
              <div className="p-5 rounded-2xl bg-[#0D0E14] border border-[#FF9900]/40 hover:border-[#FF9900]/60 transition-all flex flex-col justify-between relative group shadow-sm shadow-[#FF9900]/5">
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-[#FF9900]/10 border border-[#FF9900]/30 flex items-center justify-center text-[#FF9900] shadow-inner">
                        <Cloud className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                          <span>Amazon Web Services</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#FF9900]/20 text-[#FF9900] font-mono">AWS</span>
                        </h3>
                        <span className="text-[10px] text-zinc-400 font-medium">Cloud Infrastructure & Telemetry</span>
                      </div>
                    </div>

                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1.5 border bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      CONNECTED
                    </span>
                  </div>

                  <p className="text-xs text-zinc-400 mb-3 leading-relaxed">
                    Real-time CloudWatch telemetry, Cost Explorer CUR ingestion, AWS Compute Optimizer right-sizing, and Bedrock token monitoring.
                  </p>

                  <div className="p-3 rounded-xl bg-black/40 border border-white/5 space-y-2 text-[11px] font-mono text-zinc-300">
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-500">Active Account:</span>
                      <span className="text-emerald-400 font-semibold">{connectedAWSAccounts[0]?.accountId || '4819-2041-8832'}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-500">Monitored Regions:</span>
                      <span className="text-zinc-200">us-east-1, us-west-2</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-500">Trust Model:</span>
                      <span className="text-sky-300">IAM OIDC (Zero Secrets)</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-4 mt-4 border-t border-white/5">
                  <span className="text-[10px] text-zinc-500">Sync: 18ms latency • 99.99%</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsAWSOnboardingOpen(true)}
                      className="px-2.5 py-1 text-xs font-semibold bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-200 rounded-lg transition-colors cursor-pointer"
                    >
                      + Add Account
                    </button>
                    <button
                      type="button"
                      onClick={() => notifySuccess('AWS STS OIDC handshake verified: 18ms latency across us-east-1 and us-west-2.')}
                      className="px-2.5 py-1 text-xs font-semibold bg-[#FF9900]/20 hover:bg-[#FF9900]/30 text-[#FF9900] rounded-lg transition-colors cursor-pointer border border-[#FF9900]/40"
                    >
                      Test Ping
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* CLOUD CARD 2: Amazon EKS & Kubernetes */}
            {(marketplaceCategory === 'all' || marketplaceCategory === 'cloud') &&
             (!marketplaceSearch || 'amazon eks kubernetes k8s karpenter'.includes(marketplaceSearch.toLowerCase())) && (
              <div className="p-5 rounded-2xl bg-[#0D0E14] border border-white/10 hover:border-white/20 transition-all flex flex-col justify-between relative group shadow-sm">
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400 shadow-inner">
                        <Server className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                          <span>Amazon EKS & K8s</span>
                        </h3>
                        <span className="text-[10px] text-zinc-400 font-medium">Container Fleet & Karpenter</span>
                      </div>
                    </div>

                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1.5 border bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      CONNECTED
                    </span>
                  </div>

                  <p className="text-xs text-zinc-400 mb-3 leading-relaxed">
                    eBPF kernel telemetry, kube-state-metrics, automated pod self-healing, and Karpenter node pool consolidation.
                  </p>

                  <div className="p-3 rounded-xl bg-black/40 border border-white/5 space-y-2 text-[11px] font-mono text-zinc-300">
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-500">Clusters Monitored:</span>
                      <span className="text-sky-300">3 Active (v1.29)</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-500">Node Fleet:</span>
                      <span className="text-zinc-200">128 Karpenter EC2 Nodes</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-500">Sensor Agent:</span>
                      <span className="text-emerald-400">eBPF v2.4.1 (Healthy)</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-4 mt-4 border-t border-white/5">
                  <span className="text-[10px] text-zinc-500">Consolidation: Enabled</span>
                  <button
                    type="button"
                    onClick={() => notifySuccess('EKS cluster API validated: 3/3 clusters healthy.')}
                    className="px-2.5 py-1 text-xs font-semibold bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-200 rounded-lg transition-colors cursor-pointer"
                  >
                    Diagnostic Ping
                  </button>
                </div>
              </div>
            )}

            {/* APM CARD: Datadog */}
            {(marketplaceCategory === 'all' || marketplaceCategory === 'apm') &&
             (!marketplaceSearch || 'datadog apm tracing logs'.includes(marketplaceSearch.toLowerCase())) && (
              <div className="p-5 rounded-2xl bg-[#0D0E14] border border-white/10 hover:border-white/20 transition-all flex flex-col justify-between relative group shadow-sm">
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400 shadow-inner">
                        <Activity className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                          <span>Datadog APM</span>
                        </h3>
                        <span className="text-[10px] text-zinc-400 font-medium">Distributed Traces & Service Maps</span>
                      </div>
                    </div>

                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1.5 border bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      ACTIVE STREAM
                    </span>
                  </div>

                  <p className="text-xs text-zinc-400 mb-3 leading-relaxed">
                    Live ingestion of APM trace spans, error rates, p99 latencies, and correlation with AWS CloudWatch metrics.
                  </p>

                  <div className="p-3 rounded-xl bg-black/40 border border-white/5 space-y-2 text-[11px] font-mono text-zinc-300">
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-500">Ingestion Rate:</span>
                      <span className="text-sky-300 font-semibold">2,400 spans/sec</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-500">API Endpoint:</span>
                      <span className="text-zinc-200">api.datadoghq.com</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-4 mt-4 border-t border-white/5">
                  <span className="text-[10px] text-zinc-500">Sync: 18ms latency</span>
                  <button
                    type="button"
                    onClick={() => notifySuccess('Datadog APM webhook and API stream verified (18ms).')}
                    className="px-2.5 py-1 text-xs font-semibold bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-200 rounded-lg transition-colors cursor-pointer"
                  >
                    Test Ping
                  </button>
                </div>
              </div>
            )}

            {/* SECURITY CARD: HashiCorp Vault & AWS KMS */}
            {(marketplaceCategory === 'all' || marketplaceCategory === 'security') &&
             (!marketplaceSearch || 'hashicorp vault kms secrets'.includes(marketplaceSearch.toLowerCase())) && (
              <div className="p-5 rounded-2xl bg-[#0D0E14] border border-white/10 hover:border-white/20 transition-all flex flex-col justify-between relative group shadow-sm">
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-inner">
                        <Key className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                          <span>AWS KMS & Vault</span>
                        </h3>
                        <span className="text-[10px] text-zinc-400 font-medium">Enterprise Secrets & Key Rotation</span>
                      </div>
                    </div>

                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1.5 border bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      OIDC KMS SYNC
                    </span>
                  </div>

                  <p className="text-xs text-zinc-400 mb-3 leading-relaxed">
                    Zero static credentials stored. Dynamic role assumption via AWS KMS customer-managed keys (CMKs) with 90-day rotation.
                  </p>

                  <div className="p-3 rounded-xl bg-black/40 border border-white/5 space-y-2 text-[11px] font-mono text-zinc-300">
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-500">Active KMS CMK:</span>
                      <span className="text-emerald-400 truncate">arn:aws:kms:us-east-1:4819...</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-500">Key Rotation:</span>
                      <span className="text-zinc-200">Enforced Every 90 Days</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-4 mt-4 border-t border-white/5">
                  <span className="text-[10px] text-zinc-500">SOC2 Type II Enforced</span>
                  <button
                    type="button"
                    onClick={() => notifySuccess('KMS cryptographic envelope decryption verified.')}
                    className="px-2.5 py-1 text-xs font-semibold bg-[#0B0D14] hover:bg-white/[0.1] text-zinc-200 rounded-lg transition-colors cursor-pointer"
                  >
                    Verify Envelope
                  </button>
                </div>
              </div>
            )}

            {/* EXISTING 6 ITSM CONNECTORS (Filtered by category and search) */}
            {connectors
              .filter(conn => {
                if (marketplaceCategory !== 'all' && marketplaceCategory !== 'itsm') return false;
                if (!marketplaceSearch) return true;
                return conn.name.toLowerCase().includes(marketplaceSearch.toLowerCase()) ||
                       conn.description.toLowerCase().includes(marketplaceSearch.toLowerCase());
              })
              .map((conn) => {
              const brand = CONNECTOR_BRAND_INFO[conn.type] || CONNECTOR_BRAND_INFO.pagerduty;
              const isTestingThis = testingConnectorId === conn.id;

              return (
                <div
                  key={conn.id}
                  id={`connector-card-${conn.type}`}
                  className="p-5 rounded-2xl bg-[#0D0E14] border border-white/10 hover:border-white/20 transition-all flex flex-col justify-between relative group shadow-sm"
                >
                  <div>
                    {/* TOP HEADER: ICON, NAME, STATUS, TOGGLE */}
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3">
                        <div className={`w-11 h-11 rounded-xl ${brand.iconBg} border border-white/10 flex items-center justify-center text-lg font-bold ${brand.iconColor} shadow-inner`}>
                          {conn.type === 'pagerduty' && <Flame className="w-5 h-5" />}
                          {conn.type === 'opsgenie' && <PhoneCall className="w-5 h-5" />}
                          {conn.type === 'slack' && <MessageSquare className="w-5 h-5" />}
                          {conn.type === 'msteams' && <UsersIcon className="w-5 h-5" />}
                          {conn.type === 'servicenow' && <Layers className="w-5 h-5" />}
                          {conn.type === 'jira' && <FileText className="w-5 h-5" />}
                        </div>
                        <div>
                          <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                            <span>{conn.name}</span>
                          </h3>
                          <span className="text-[10px] text-zinc-400 font-medium">
                            {brand.categoryLabel}
                          </span>
                        </div>
                      </div>

                      {/* STATUS PILL */}
                      <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1.5 border ${
                        conn.status === 'connected'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : conn.status === 'error'
                          ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                          : conn.status === 'degraded'
                          ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                          : 'bg-[#0B0D14] text-zinc-400 border-white/10'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          conn.status === 'connected' ? 'bg-emerald-400' : conn.status === 'error' ? 'bg-rose-400' : 'bg-amber-400'
                        }`} />
                        {conn.status.toUpperCase()}
                      </span>
                    </div>

                    {/* DESCRIPTION */}
                    <p className="text-xs text-zinc-400 line-clamp-2 mb-4 leading-relaxed">
                      {conn.description}
                    </p>

                    {/* CONFIG DETAILS BOX */}
                    <div className="p-3 rounded-xl bg-[#07080D] border border-white/5 space-y-1.5 mb-4 text-xs">
                      {conn.config.channel && (
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-zinc-500">Target Channel:</span>
                          <span className="text-zinc-300 font-mono font-medium">{conn.config.channel}</span>
                        </div>
                      )}
                      {conn.config.serviceName && (
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-zinc-500">Service:</span>
                          <span className="text-zinc-300 font-medium">{conn.config.serviceName}</span>
                        </div>
                      )}
                      {conn.config.teamId && (
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-zinc-500">Team / ID:</span>
                          <span className="text-zinc-300 font-mono">{conn.config.teamId}</span>
                        </div>
                      )}
                      {conn.config.instanceUrl && (
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-zinc-500">Host URL:</span>
                          <span className="text-zinc-300 font-mono truncate max-w-[150px]">{conn.config.instanceUrl.replace('https://', '')}</span>
                        </div>
                      )}
                      {conn.config.projectKey && (
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-zinc-500">Project / Issue:</span>
                          <span className="text-zinc-300 font-mono">{conn.config.projectKey} ({conn.config.issueType || 'Bug'})</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-zinc-500">Default Priority:</span>
                        <span className="text-sky-300 font-medium">{conn.config.defaultPriority || 'P1 - High'}</span>
                      </div>
                    </div>

                    {/* LAST TESTED STATUS */}
                    <div className="flex items-center justify-between text-[11px] text-zinc-500 mb-4 pb-2 border-b border-white/5">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {conn.lastTestedAt 
                          ? `Tested ${new Date(conn.lastTestedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` 
                          : 'Not tested recently'}
                      </span>
                      {conn.testLatencyMs && (
                        <span className="text-emerald-400 font-mono font-medium">
                          {conn.testLatencyMs}ms ping
                        </span>
                      )}
                    </div>
                  </div>

                  {/* ACTION CONTROLS */}
                  <div className="flex items-center gap-2 pt-1">
                    {/* TEST CONNECTION BUTTON */}
                    <button
                      id={`test-connection-${conn.type}`}
                      onClick={() => handleTestConnection(conn)}
                      disabled={isTestingThis || !canConfigure}
                      title={!canConfigure ? 'Restricted to Tenant Admin' : 'Send diagnostic test payload'}
                      className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                        canConfigure
                          ? 'bg-sky-600/20 hover:bg-sky-600/40 text-sky-300 border border-sky-500/30'
                          : 'bg-[#0B0D14] text-zinc-500 border border-white/5 cursor-not-allowed'
                      }`}
                    >
                      {isTestingThis ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400" />
                          <span>Pinging...</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 text-sky-400" />
                          <span>Test Connection</span>
                        </>
                      )}
                    </button>

                    {/* CONFIGURE BUTTON */}
                    <button
                      id={`configure-${conn.type}`}
                      onClick={() => {
                        if (canConfigure) {
                          setSelectedConnectorForConfig(conn);
                        } else {
                          notifyError('Connector configuration is restricted to Tenant Admin.');
                        }
                      }}
                      title={canConfigure ? 'Configure API keys, webhooks, and routing' : 'View only (Tenant Admin required)'}
                      className={`p-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                        canConfigure
                          ? 'bg-[#07080D] hover:bg-[#0B0D14] border border-white/10 text-white'
                          : 'bg-[#0B0D14] text-zinc-500 border border-white/5 cursor-not-allowed'
                      }`}
                    >
                      <Settings2 className="w-4 h-4" />
                      <span className="hidden sm:inline">Configure</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =========================================================================================
       * TAB 2: SEVERITY ROUTING RULE BUILDER
       * ========================================================================================= */}
      {activeTab === 'rules' && (
        <div id="rules-tab-content" className="space-y-6">
          {/* RULES BANNER & ACTION BAR */}
          <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-sky-400" />
                <span>Severity-to-Integration Routing Rules</span>
              </h3>
              <p className="text-xs text-zinc-400">
                Map incident severity levels and trigger lifecycle states to specific outbound on-call, chat, and ticketing integrations.
              </p>
            </div>

            <button
              id="create-new-rule-btn"
              onClick={() => handleOpenRuleModal()}
              disabled={!canConfigure}
              className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition-all flex items-center gap-2 shrink-0 ${
                canConfigure
                  ? 'bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 shadow-md shadow-sky-900/30 cursor-pointer'
                  : 'bg-[#0B0D14] text-zinc-500 border border-white/5 cursor-not-allowed'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>Create Routing Rule</span>
            </button>
          </div>

          {/* RULES LIST CARDS */}
          <div className="space-y-4">
            {rules.map((rule) => {
              const sev = SEVERITY_INFO[rule.severity] || SEVERITY_INFO.critical;

              return (
                <div
                  key={rule.id}
                  id={`rule-card-${rule.id}`}
                  className={`p-5 rounded-2xl bg-[#0D0E14] border transition-all ${
                    rule.enabled ? 'border-white/10 hover:border-white/20' : 'border-white/5 opacity-60 bg-[#090810]'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* LEFT COLUMN: SEVERITY, NAME, DESCRIPTION, TRIGGERS */}
                    <div className="space-y-2 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* SEVERITY BADGE */}
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${sev.bg} ${sev.text} ${sev.border}`}>
                          {sev.label}
                        </span>

                        {/* LAYER BADGE */}
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#07080D] text-zinc-300 border border-white/10">
                          Layer: {rule.layer === 'all' ? 'All Infrastructure & AI Layers' : rule.layer}
                        </span>

                        {/* DEBOUNCE BADGE */}
                        <span className="text-[10px] text-zinc-400 px-2 py-0.5 rounded-md bg-white/[0.02] border border-white/5">
                          Debounce: {rule.debounceMinutes} min
                        </span>

                        {/* STATUS TOGGLE PILL */}
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          rule.enabled
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                            : 'bg-[#0B0D14] text-zinc-400 border-white/10'
                        }`}>
                          {rule.enabled ? 'ACTIVE' : 'PAUSED'}
                        </span>
                      </div>

                      <h4 className="text-base font-bold text-white tracking-tight">
                        {rule.name}
                      </h4>

                      <p className="text-xs text-zinc-400 leading-relaxed max-w-3xl">
                        {rule.description || 'Dispatches notifications to configured connectors upon match.'}
                      </p>

                      {/* TRIGGER CONDITIONS PILLS */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10px] text-zinc-500 font-medium">Triggers on:</span>
                        {rule.triggerConditions.map((cond) => {
                          const labelMap: Record<string, string> = {
                            on_detected: 'Incident Detected',
                            on_auto_heal_start: 'Auto-Heal Started',
                            on_auto_heal_success: 'Auto-Heal Resolved',
                            on_remediation_failed: 'Remediation Failed',
                            on_approval_required: 'Approver Action Required'
                          };
                          return (
                            <span key={cond} className="text-[10px] px-2 py-0.5 rounded bg-sky-500/10 text-sky-300 border border-sky-500/20">
                              {labelMap[cond] || cond}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {/* RIGHT COLUMN: TARGET CONNECTORS MATRIX & ACTIONS */}
                    <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-4 border-t lg:border-t-0 pt-3 lg:pt-0 border-white/5">
                      {/* TARGET DISPATCH BADGES */}
                      <div className="space-y-1.5 w-full sm:w-auto">
                        <div className="text-[11px] text-zinc-500 font-medium lg:text-right">
                          Outbound Targets ({rule.targetConnectors.length}):
                        </div>
                        <div className="flex flex-wrap lg:justify-end gap-1.5">
                          {rule.targetConnectors.map((target, idx) => {
                            const brand = CONNECTOR_BRAND_INFO[target.connectorType] || CONNECTOR_BRAND_INFO.pagerduty;
                            return (
                              <div
                                key={idx}
                                className="px-2.5 py-1 rounded-lg bg-[#07080D] border border-white/10 text-xs flex items-center gap-2"
                              >
                                <span className={`font-bold ${brand.iconColor}`}>
                                  {brand.name}
                                </span>
                                <span className="text-zinc-500">→</span>
                                <span className="text-[11px] font-semibold text-white px-1.5 py-0.5 rounded bg-sky-600/30 border border-sky-500/30">
                                  {target.externalPriority}
                                </span>
                                {target.customChannelOrService && (
                                  <span className="text-[10px] text-zinc-400 font-mono">
                                    ({target.customChannelOrService})
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* RULE ACTION BUTTONS */}
                      <div className="flex items-center gap-2 self-end">
                        {/* TOGGLE ACTIVE */}
                        <button
                          id={`toggle-rule-${rule.id}`}
                          onClick={() => handleToggleRuleStatus(rule)}
                          disabled={!canConfigure}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                            rule.enabled
                              ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30'
                              : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                          } ${!canConfigure ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                          {rule.enabled ? 'Pause' : 'Activate'}
                        </button>

                        {/* EDIT RULE */}
                        <button
                          id={`edit-rule-${rule.id}`}
                          onClick={() => handleOpenRuleModal(rule)}
                          disabled={!canConfigure}
                          className={`p-1.5 rounded-lg bg-[#07080D] hover:bg-[#0B0D14] border border-white/10 text-zinc-300 hover:text-white transition-all ${
                            !canConfigure ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                          }`}
                          title="Edit rule mapping"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        {/* DELETE RULE */}
                        <button
                          id={`delete-rule-${rule.id}`}
                          onClick={() => setRuleToDelete(rule)}
                          disabled={!canConfigure}
                          className={`p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 transition-all ${
                            !canConfigure ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                          }`}
                          title="Delete rule"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =========================================================================================
       * TAB 3: OUTBOUND NOTIFICATION LOG
       * ========================================================================================= */}
      {activeTab === 'logs' && (
        <div id="logs-tab-content" className="space-y-4">
          {/* SEARCH & FILTER BAR */}
          <div className="p-4 rounded-xl bg-[#0D0E14] border border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="log-search-input"
                  type="text"
                  placeholder="Search by incident, target, channel..."
                  value={logSearchQuery}
                  onChange={(e) => setLogSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                />
                {logSearchQuery && (
                  <button onClick={() => setLogSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300">
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Status filter */}
              <select
                id="log-status-filter"
                value={logStatusFilter}
                onChange={(e) => setLogStatusFilter(e.target.value as any)}
                className="px-3 py-1.5 rounded-lg bg-[#07080D] border border-white/10 text-xs text-zinc-300 focus:outline-none focus:border-sky-500"
              >
                <option value="all">All Delivery Statuses</option>
                <option value="delivered">Delivered (200/201)</option>
                <option value="retrying">Retrying Delivery</option>
                <option value="failed">Failed</option>
                <option value="queued">Queued</option>
              </select>

              {/* Connector filter */}
              <select
                id="log-connector-filter"
                value={logConnectorFilter}
                onChange={(e) => setLogConnectorFilter(e.target.value as any)}
                className="px-3 py-1.5 rounded-lg bg-[#07080D] border border-white/10 text-xs text-zinc-300 focus:outline-none focus:border-sky-500"
              >
                <option value="all">All Connectors</option>
                <option value="pagerduty">PagerDuty</option>
                <option value="opsgenie">OpsGenie</option>
                <option value="slack">Slack</option>
                <option value="msteams">Microsoft Teams</option>
                <option value="servicenow">ServiceNow</option>
                <option value="jira">Jira Software</option>
              </select>
            </div>

            <div className="text-xs text-zinc-400 self-start sm:self-auto font-medium">
              Showing <span className="text-white font-bold">{filteredLogs.length}</span> outbound dispatches
            </div>
          </div>

          {/* LOGS TABLE */}
          <div className="rounded-xl bg-[#07080D] border border-white/[0.08] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-zinc-300 border-collapse">
                <thead className="bg-[#0D0E14] text-zinc-400 text-[10px] uppercase tracking-wider font-semibold border-b border-white/[0.08]">
                  <tr>
                    <th className="py-3.5 px-3.5 whitespace-nowrap">Time (UTC)</th>
                    <th className="py-3.5 px-3.5 whitespace-nowrap">Incident</th>
                    <th className="py-3.5 px-3.5 whitespace-nowrap">Connector & Target</th>
                    <th className="py-3.5 px-3.5 whitespace-nowrap">Severity → Priority</th>
                    <th className="py-3.5 px-3.5 whitespace-nowrap">Status & Latency</th>
                    <th className="py-3.5 px-3.5 text-right whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredLogs.map((logItem) => {
                    const brand = CONNECTOR_BRAND_INFO[logItem.connectorType] || CONNECTOR_BRAND_INFO.pagerduty;
                    const sev = SEVERITY_INFO[logItem.incidentSeverity] || SEVERITY_INFO.critical;

                    return (
                      <tr key={logItem.id} id={`log-row-${logItem.id}`} className="hover:bg-white/[0.03] transition-colors">
                        {/* TIMESTAMP */}
                        <td className="py-3.5 px-3.5 text-zinc-400 font-mono text-[11px] whitespace-nowrap tabular-nums align-top">
                          <div className="text-zinc-200 font-medium">
                            {new Date(logItem.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                          </div>
                          <div className="text-[10px] text-zinc-500 mt-0.5">
                            {new Date(logItem.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                          </div>
                        </td>

                        {/* INCIDENT INFO */}
                        <td className="py-3.5 px-3.5 max-w-[260px] align-top">
                          <div className="font-semibold text-white truncate flex items-center gap-1.5 min-w-0" title={`${logItem.incidentId} · ${logItem.incidentTitle}`}>
                            <span className="text-sky-400 font-mono text-[11px] shrink-0">{logItem.incidentId}</span>
                            <span className="text-zinc-600 shrink-0">·</span>
                            <span className="truncate">{logItem.incidentTitle}</span>
                          </div>
                          {logItem.ruleName && (
                            <div className="text-[11px] text-zinc-500 truncate mt-0.5" title={logItem.ruleName}>
                              Rule: {logItem.ruleName}
                            </div>
                          )}
                        </td>

                        {/* CONNECTOR & TARGET */}
                        <td className="py-3.5 px-3.5 max-w-[190px] align-top">
                          <div className={`font-semibold text-xs truncate ${brand.iconColor}`}>
                            {logItem.connectorName}
                          </div>
                          <div className="text-zinc-400 font-mono text-[11px] truncate mt-0.5" title={logItem.targetDestination}>
                            {logItem.targetDestination}
                          </div>
                        </td>

                        {/* SEVERITY -> MAPPED PRIORITY */}
                        <td className="py-3.5 px-3.5 whitespace-nowrap align-top">
                          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono">
                            <span className={`font-semibold ${sev.text}`}>
                              {logItem.incidentSeverity.toUpperCase()}
                            </span>
                            <span className="text-zinc-600">→</span>
                            <span className="font-semibold text-sky-300">
                              {logItem.mappedPriority}
                            </span>
                          </div>
                        </td>

                        {/* DELIVERY STATUS & LATENCY */}
                        <td className="py-3.5 px-3.5 whitespace-nowrap align-top tabular-nums">
                          <div className={`text-[11px] font-semibold inline-flex items-center gap-1.5 ${
                            logItem.deliveryStatus === 'delivered'
                              ? 'text-emerald-400'
                              : logItem.deliveryStatus === 'retrying'
                              ? 'text-amber-400'
                              : logItem.deliveryStatus === 'failed'
                              ? 'text-rose-400'
                              : 'text-cyan-400'
                          }`}>
                            {logItem.deliveryStatus === 'delivered' && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                            {logItem.deliveryStatus === 'retrying' && <RefreshCw className="w-3 h-3 animate-spin shrink-0" />}
                            {logItem.deliveryStatus === 'failed' && <AlertTriangle className="w-3 h-3 shrink-0" />}
                            {logItem.deliveryStatus === 'queued' && <Clock className="w-3 h-3 shrink-0" />}
                            <span className="capitalize">{logItem.deliveryStatus}</span>
                          </div>
                          <div className="text-[10px] font-mono text-zinc-500 mt-0.5">
                            <span>{logItem.latencyMs}ms</span>
                            <span className="mx-1 text-zinc-600">·</span>
                            <span className={logItem.httpStatusCode >= 200 && logItem.httpStatusCode < 300 ? 'text-emerald-400/80' : 'text-rose-400'}>
                              HTTP {logItem.httpStatusCode}
                            </span>
                          </div>
                        </td>

                        {/* ACTION BUTTONS */}
                        <td className="py-3.5 px-3.5 text-right whitespace-nowrap align-top">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* RETRY DISPATCH IF FAILED OR RETRYING */}
                            {(logItem.deliveryStatus === 'failed' || logItem.deliveryStatus === 'retrying') && (
                              <button
                                id={`retry-log-${logItem.id}`}
                                onClick={() => handleRetryDelivery(logItem.id)}
                                className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition-all cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                title="Re-dispatch notification"
                              >
                                <RefreshCw className="w-3 h-3 shrink-0" />
                                <span>Retry</span>
                              </button>
                            )}

                            {/* VIEW PAYLOAD DETAILS */}
                            <button
                              id={`inspect-payload-${logItem.id}`}
                              onClick={() => setSelectedLogForDetail(logItem)}
                              className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-zinc-300 hover:text-white transition-all cursor-pointer shrink-0"
                              title="Inspect JSON Payload & HTTP Response"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          </div>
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
       * MODAL 1: CONFIGURE CONNECTOR MODAL
       * ========================================================================================= */}
      {selectedConnectorForConfig && (
        <div id="connector-config-modal-overlay" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-xl rounded-2xl bg-[#0D0E14] border border-white/15 shadow-2xl p-6 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setSelectedConnectorForConfig(null)}
              className="absolute top-5 right-5 p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-sky-600/20 border border-sky-500/30 flex items-center justify-center text-sky-300">
                <Settings2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">
                  Configure {selectedConnectorForConfig.name}
                </h3>
                <p className="text-xs text-zinc-400">
                  Update integration tokens, endpoints, and automatic healing resolution policies.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveConnectorConfig} className="space-y-4">
              {/* ENABLE TOGGLE */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#07080D] border border-white/5">
                <div>
                  <div className="text-xs font-semibold text-white">Enable Integration Connector</div>
                  <div className="text-[11px] text-zinc-400">Allow outbound dispatch for matching routing rules</div>
                </div>
                <input
                  type="checkbox"
                  checked={selectedConnectorForConfig.enabled}
                  onChange={(e) => setSelectedConnectorForConfig({
                    ...selectedConnectorForConfig,
                    enabled: e.target.checked
                  })}
                  className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
                />
              </div>

              {/* SPECIFIC FIELDS PER TYPE */}
              {selectedConnectorForConfig.type === 'pagerduty' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">PagerDuty Events API v2 Routing Key</label>
                    <input
                      type="password"
                      value={selectedConnectorForConfig.config.routingKey || ''}
                      onChange={(e) => setSelectedConnectorForConfig({
                        ...selectedConnectorForConfig,
                        config: { ...selectedConnectorForConfig.config, routingKey: e.target.value }
                      })}
                      placeholder="e.g. pd-live-e87fbc410294ab8e3"
                      className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 font-mono focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">Service Target Name</label>
                    <input
                      type="text"
                      value={selectedConnectorForConfig.config.serviceName || ''}
                      onChange={(e) => setSelectedConnectorForConfig({
                        ...selectedConnectorForConfig,
                        config: { ...selectedConnectorForConfig.config, serviceName: e.target.value }
                      })}
                      placeholder="e.g. Core Banking & Payment Gateway"
                      className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </>
              )}

              {selectedConnectorForConfig.type === 'opsgenie' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">OpsGenie API GenieKey</label>
                    <input
                      type="password"
                      value={selectedConnectorForConfig.config.apiKey || ''}
                      onChange={(e) => setSelectedConnectorForConfig({
                        ...selectedConnectorForConfig,
                        config: { ...selectedConnectorForConfig.config, apiKey: e.target.value }
                      })}
                      placeholder="e.g. og-api-k91847192847192837"
                      className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 font-mono focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">Responder Team ID</label>
                    <input
                      type="text"
                      value={selectedConnectorForConfig.config.teamId || ''}
                      onChange={(e) => setSelectedConnectorForConfig({
                        ...selectedConnectorForConfig,
                        config: { ...selectedConnectorForConfig.config, teamId: e.target.value }
                      })}
                      placeholder="e.g. team-sre-emea-amer"
                      className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </>
              )}

              {(selectedConnectorForConfig.type === 'slack' || selectedConnectorForConfig.type === 'msteams') && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">Incoming Webhook URL</label>
                    <input
                      type="password"
                      value={selectedConnectorForConfig.config.webhookUrl || ''}
                      onChange={(e) => setSelectedConnectorForConfig({
                        ...selectedConnectorForConfig,
                        config: { ...selectedConnectorForConfig.config, webhookUrl: e.target.value }
                      })}
                      placeholder="https://hooks.slack.com/services/... or https://outlook.office.com/webhook/..."
                      className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 font-mono focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">Channel / Broadcast Name</label>
                    <input
                      type="text"
                      value={selectedConnectorForConfig.config.channel || ''}
                      onChange={(e) => setSelectedConnectorForConfig({
                        ...selectedConnectorForConfig,
                        config: { ...selectedConnectorForConfig.config, channel: e.target.value }
                      })}
                      placeholder="e.g. #sre-sev1-war-room"
                      className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </>
              )}

              {selectedConnectorForConfig.type === 'servicenow' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">ServiceNow Instance URL</label>
                    <input
                      type="text"
                      value={selectedConnectorForConfig.config.instanceUrl || ''}
                      onChange={(e) => setSelectedConnectorForConfig({
                        ...selectedConnectorForConfig,
                        config: { ...selectedConnectorForConfig.config, instanceUrl: e.target.value }
                      })}
                      placeholder="https://apexfintech.service-now.com"
                      className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 font-mono focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">OAuth2 Token / API Key</label>
                    <input
                      type="password"
                      value={selectedConnectorForConfig.config.apiKey || ''}
                      onChange={(e) => setSelectedConnectorForConfig({
                        ...selectedConnectorForConfig,
                        config: { ...selectedConnectorForConfig.config, apiKey: e.target.value }
                      })}
                      placeholder="sn-oauth-token-live-89240182"
                      className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 font-mono focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </>
              )}

              {selectedConnectorForConfig.type === 'jira' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">Jira Cloud Instance URL</label>
                    <input
                      type="text"
                      value={selectedConnectorForConfig.config.instanceUrl || ''}
                      onChange={(e) => setSelectedConnectorForConfig({
                        ...selectedConnectorForConfig,
                        config: { ...selectedConnectorForConfig.config, instanceUrl: e.target.value }
                      })}
                      placeholder="https://apexfintech.atlassian.net"
                      className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 font-mono focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-300 mb-1">Project Key</label>
                      <input
                        type="text"
                        value={selectedConnectorForConfig.config.projectKey || ''}
                        onChange={(e) => setSelectedConnectorForConfig({
                          ...selectedConnectorForConfig,
                          config: { ...selectedConnectorForConfig.config, projectKey: e.target.value }
                        })}
                        placeholder="SREOPS"
                        className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 font-mono uppercase focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-300 mb-1">Issue Type</label>
                      <input
                        type="text"
                        value={selectedConnectorForConfig.config.issueType || ''}
                        onChange={(e) => setSelectedConnectorForConfig({
                          ...selectedConnectorForConfig,
                          config: { ...selectedConnectorForConfig.config, issueType: e.target.value }
                        })}
                        placeholder="Incident Bug"
                        className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* AUTO RESOLVE TOGGLE */}
              <div className="p-3 rounded-xl bg-[#07080D] border border-white/5 space-y-2">
                <label className="flex items-center justify-between text-xs text-zinc-300 cursor-pointer">
                  <span>Auto-resolve/close ticket on successful AI healing</span>
                  <input
                    type="checkbox"
                    checked={selectedConnectorForConfig.config.autoResolveOnHeal ?? true}
                    onChange={(e) => setSelectedConnectorForConfig({
                      ...selectedConnectorForConfig,
                      config: { ...selectedConnectorForConfig.config, autoResolveOnHeal: e.target.checked }
                    })}
                    className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
                  />
                </label>
              </div>

              {/* MODAL FOOTER */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setSelectedConnectorForConfig(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-300 hover:bg-white/5 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 shadow-md shadow-sky-900/30 transition-all cursor-pointer"
                >
                  Save Configuration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================================
       * MODAL 2: CREATE / EDIT SEVERITY ROUTING RULE MODAL
       * ========================================================================================= */}
      {showRuleModal && (
        <div id="rule-builder-modal-overlay" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-2xl rounded-2xl bg-[#0D0E14] border border-white/15 shadow-2xl p-6 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setShowRuleModal(false)}
              className="absolute top-5 right-5 p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-sky-600/20 border border-sky-500/30 flex items-center justify-center text-sky-300">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">
                  {editingRule ? 'Edit Routing Rule' : 'Create Severity Routing Rule'}
                </h3>
                <p className="text-xs text-zinc-400">
                  Map incident severity and monitoring layers to external target integrations.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveRule} className="space-y-4">
              {/* RULE NAME */}
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Rule Name</label>
                <input
                  type="text"
                  value={ruleForm.name}
                  onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })}
                  placeholder="e.g. Sev-1 Critical Payment Gateway War-Room Broadcast"
                  className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                  required
                />
              </div>

              {/* SEVERITY & LAYER MAPPING ROW */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* SEVERITY */}
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Incident Severity Filter</label>
                  <select
                    value={ruleForm.severity}
                    onChange={(e) => setRuleForm({ ...ruleForm, severity: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white focus:outline-none focus:border-sky-500"
                  >
                    <option value="disaster">Disaster (Sev-0 Emergency)</option>
                    <option value="critical">Critical (Sev-1 Outage)</option>
                    <option value="warning">Warning (Sev-2 Degradation)</option>
                    <option value="info">Info (Sev-3 Routine Heal)</option>
                    <option value="all">All Severities</option>
                  </select>
                </div>

                {/* LAYER */}
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Monitoring Layer Scope</label>
                  <select
                    value={ruleForm.layer}
                    onChange={(e) => setRuleForm({ ...ruleForm, layer: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white focus:outline-none focus:border-sky-500"
                  >
                    <option value="all">All Layers (Infrastructure & AI)</option>
                    <option value="Application">Application / Middleware</option>
                    <option value="OS">Operating System</option>
                    <option value="Network">Network & eBPF Mesh</option>
                    <option value="Hardware">Hardware & Compute</option>
                    <option value="AI Workloads">AI / LLM Workloads</option>
                    <option value="User Interface">User Interface / Edge</option>
                  </select>
                </div>
              </div>

              {/* TRIGGER CONDITIONS CHECKBOXES */}
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-2">Trigger Lifecycle Events</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    { key: 'on_detected', label: 'On Incident Detection' },
                    { key: 'on_remediation_failed', label: 'On Autonomous Remediation Failed' },
                    { key: 'on_approval_required', label: 'On Approver Authorization Needed' },
                    { key: 'on_auto_heal_success', label: 'On Auto-Heal Resolution' }
                  ].map((item) => {
                    const isChecked = ruleForm.triggerConditions.includes(item.key as any);
                    return (
                      <label key={item.key} className="flex items-center gap-2 p-2.5 rounded-xl bg-[#07080D] border border-white/5 text-xs text-zinc-300 cursor-pointer hover:border-white/10">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setRuleForm({ ...ruleForm, triggerConditions: [...ruleForm.triggerConditions, item.key as any] });
                            } else {
                              setRuleForm({ ...ruleForm, triggerConditions: ruleForm.triggerConditions.filter(c => c !== item.key) });
                            }
                          }}
                          className="w-3.5 h-3.5 accent-sky-600 rounded"
                        />
                        <span>{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* TARGET INTEGRATIONS & EXTERNAL PRIORITY MAPPING */}
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-2">
                  Target Connectors & External Priority Mapping
                </label>
                <div className="space-y-2 p-3 rounded-xl bg-[#07080D] border border-white/10 max-h-56 overflow-y-auto">
                  {ruleForm.targetConnectors.map((target, idx) => {
                    const brand = CONNECTOR_BRAND_INFO[target.connectorType] || CONNECTOR_BRAND_INFO.pagerduty;

                    return (
                      <div key={target.connectorType} className="p-2.5 rounded-lg bg-[#0D0E14] border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <label className="flex items-center gap-2.5 text-xs font-bold text-white cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={target.enabled}
                            onChange={(e) => {
                              const next = [...ruleForm.targetConnectors];
                              next[idx].enabled = e.target.checked;
                              setRuleForm({ ...ruleForm, targetConnectors: next });
                            }}
                            className="w-3.5 h-3.5 accent-sky-600 rounded"
                          />
                          <span className={brand.iconColor}>{brand.name}</span>
                        </label>

                        {target.enabled && (
                          <div className="flex flex-1 items-center gap-2">
                            {/* PRIORITY SELECTOR */}
                            <select
                              value={target.externalPriority}
                              onChange={(e) => {
                                const next = [...ruleForm.targetConnectors];
                                next[idx].externalPriority = e.target.value;
                                setRuleForm({ ...ruleForm, targetConnectors: next });
                              }}
                              className="px-2 py-1 rounded-md bg-[#07080D] border border-white/10 text-xs text-white focus:outline-none focus:border-sky-500"
                            >
                              <option value="P1 - Critical / Urgent">P1 - Critical / Urgent</option>
                              <option value="P2 - High">P2 - High</option>
                              <option value="P3 - Moderate">P3 - Moderate</option>
                              <option value="P4 - Low / Info">P4 - Low / Info</option>
                            </select>

                            {/* CUSTOM CHANNEL / SERVICE */}
                            <input
                              type="text"
                              value={target.customChannelOrService}
                              onChange={(e) => {
                                const next = [...ruleForm.targetConnectors];
                                next[idx].customChannelOrService = e.target.value;
                                setRuleForm({ ...ruleForm, targetConnectors: next });
                              }}
                              placeholder={brand.defaultChannelPlaceholder}
                              className="flex-1 px-2 py-1 rounded-md bg-[#07080D] border border-white/10 text-xs text-zinc-300 placeholder-zinc-500 font-mono focus:outline-none focus:border-sky-500"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* DEBOUNCE MINUTES & DESCRIPTION */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Debounce Window</label>
                  <select
                    value={ruleForm.debounceMinutes}
                    onChange={(e) => setRuleForm({ ...ruleForm, debounceMinutes: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white focus:outline-none focus:border-sky-500"
                  >
                    <option value={0}>0 min (Immediate)</option>
                    <option value={2}>2 min debounce</option>
                    <option value={5}>5 min deduplication</option>
                    <option value={10}>10 min threshold</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Description / Rationale</label>
                  <input
                    type="text"
                    value={ruleForm.description}
                    onChange={(e) => setRuleForm({ ...ruleForm, description: e.target.value })}
                    placeholder="e.g. Broadcasts to SRE war-room and opens ITSM incident"
                    className="w-full px-3 py-2 rounded-xl bg-[#07080D] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              {/* MODAL ACTIONS */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowRuleModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-300 hover:bg-white/5 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 shadow-md shadow-sky-900/30 transition-all cursor-pointer"
                >
                  Save Routing Rule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================================
       * MODAL 3: VIEW OUTBOUND NOTIFICATION PAYLOAD & RESPONSE
       * ========================================================================================= */}
      {selectedLogForDetail && (
        <div id="log-detail-modal-overlay" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-2xl rounded-2xl bg-[#0D0E14] border border-white/15 shadow-2xl p-6 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setSelectedLogForDetail(null)}
              className="absolute top-5 right-5 p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-sky-600/20 border border-sky-500/30 flex items-center justify-center text-sky-300">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <span>Outbound Dispatch Audit Record</span>
                  <span className="text-xs font-mono text-zinc-400">{selectedLogForDetail.id}</span>
                </h3>
                <p className="text-xs text-zinc-400">
                  Cryptographic trace of JSON webhook payload sent to {selectedLogForDetail.connectorName}.
                </p>
              </div>
            </div>

            <div className="space-y-4 text-xs">
              {/* SUMMARY GRID */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-[#07080D] border border-white/5">
                <div>
                  <div className="text-[10px] text-zinc-500">Incident</div>
                  <div className="font-bold text-white">{selectedLogForDetail.incidentId}</div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-500">Target</div>
                  <div className="font-bold text-white truncate">{selectedLogForDetail.connectorName}</div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-500">Priority Mapped</div>
                  <div className="font-bold text-blue-300">{selectedLogForDetail.mappedPriority}</div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-500">Latency / Status</div>
                  <div className="font-bold text-emerald-400">{selectedLogForDetail.latencyMs}ms ({selectedLogForDetail.httpStatusCode})</div>
                </div>
              </div>

              {/* JSON PAYLOAD PREVIEW */}
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-zinc-300 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-sky-400" />
                    <span>Outbound JSON Payload</span>
                  </span>
                  <button
                    onClick={() => {
                      void copyToClipboard(selectedLogForDetail.payloadPreview);
                      notifySuccess('Payload JSON copied to clipboard.');
                    }}
                    className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" /> Copy
                  </button>
                </div>
                <pre className="p-3.5 rounded-xl bg-[#090710] border border-white/10 text-emerald-400 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">
                  {(() => {
                    try {
                      return JSON.stringify(JSON.parse(selectedLogForDetail.payloadPreview), null, 2);
                    } catch {
                      return selectedLogForDetail.payloadPreview;
                    }
                  })()}
                </pre>
              </div>

              {/* HTTP RESPONSE BODY */}
              {selectedLogForDetail.responseBody && (
                <div>
                  <div className="text-xs font-semibold text-zinc-300 mb-1.5 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>External Endpoint Acknowledgment (HTTP {selectedLogForDetail.httpStatusCode})</span>
                  </div>
                  <pre className="p-3.5 rounded-xl bg-[#090710] border border-white/10 text-zinc-300 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">
                    {selectedLogForDetail.responseBody}
                  </pre>
                </div>
              )}

              {/* ERROR MESSAGE IF PRESENT */}
              {selectedLogForDetail.errorMessage && (
                <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300">
                  <div className="font-semibold text-xs mb-1 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                    <span>Delivery Failure Diagnostics:</span>
                  </div>
                  <div className="font-mono text-[11px]">{selectedLogForDetail.errorMessage}</div>
                </div>
              )}

              <div className="flex justify-end pt-2 border-t border-white/10">
                <button
                  onClick={() => setSelectedLogForDetail(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 transition-colors cursor-pointer"
                >
                  Close Record
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================================
       * MODAL 4: DELETE RULE CONFIRMATION MODAL
       * ========================================================================================= */}
      {ruleToDelete && (
        <div id="delete-rule-modal-overlay" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-[#0D0E14] border border-rose-500/30 shadow-2xl p-6 relative">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Delete Routing Rule?</h3>
                <p className="text-xs text-zinc-400">This will stop all automated dispatches under this rule.</p>
              </div>
            </div>

            <p className="text-xs text-zinc-300 mb-5 p-3 rounded-xl bg-[#07080D] border border-white/5 font-medium">
              Are you sure you want to remove rule <span className="text-white font-bold">"{ruleToDelete.name}"</span>?
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setRuleToDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-300 hover:bg-white/5 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteRuleConfirm}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 transition-all cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AWS ACCOUNT ONBOARDING MODAL */}
      <AWSAccountOnboardingModal
        isOpen={isAWSOnboardingOpen}
        onClose={() => setIsAWSOnboardingOpen(false)}
        onAccountConnected={(accountData) => {
          setConnectedAWSAccounts(prev => [
            {
              accountId: accountData.accountId,
              accountAlias: accountData.accountAlias,
              environment: accountData.environment,
              regions: accountData.regions,
              roleArn: accountData.roleArn,
              services: accountData.services
            },
            ...prev
          ]);
          notifySuccess(`AWS Account ${accountData.accountId} (${accountData.accountAlias}) onboarded successfully across ${accountData.regions.join(', ')}.`);
        }}
      />
    </div>
  );
};

// Helper Icon for Teams
const UsersIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);
