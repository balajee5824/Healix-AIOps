import React, { useState, useEffect, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid
} from 'recharts';
import {
  Activity,
  Network,
  Server,
  Cpu,
  Layers,
  Laptop,
  Bot,
  Database,
  HardDrive,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  SlidersHorizontal,
  ExternalLink,
  Lock,
  Eye,
  ShieldCheck,
  Sparkles,
  Clock,
  Key,
  Check,
  X,
  ChevronDown,
  ChevronRight,
  ArrowUpRight,
  BarChart2,
  Radio,
  Trash2,
  TrendingUp,
  TrendingDown,
  Zap,
  Info,
  Cloud
} from 'lucide-react';
import {
  UserRole,
  Tenant,
  ObservabilityLayer,
  ObservabilityConnector,
  MetricTelemetry,
  ConnectorProvider,
  ConnectorCategory,
  ConnectorStatus,
  ModuleId,
  InfrastructureEnvironment
} from '../types';
import {
  OBSERVABILITY_LAYERS,
  CONNECTOR_CATALOG,
  INITIAL_CONNECTORS,
  INITIAL_METRICS_CATALOG,
  canConfigureObservability,
  ensureObservabilitySeeded,
  subscribeObservabilityConnectors,
  subscribeObservabilityMetrics,
  addObservabilityConnector,
  updateObservabilityConnector,
  deleteObservabilityConnector
} from '../lib/observabilityData';
import { ROLE_DEFINITIONS } from '../lib/rbac';
import { auth } from '../lib/firebase';

interface ObservabilityModuleProps {
  userRole: UserRole;
  activeTenant: Tenant;
  onNavigateModule?: (moduleId: ModuleId) => void;
}

export const ObservabilityModule: React.FC<ObservabilityModuleProps> = ({
  userRole,
  activeTenant,
  onNavigateModule
}) => {
  // RBAC Permission Check
  const canConfigure = canConfigureObservability(userRole);
  const roleDef = ROLE_DEFINITIONS[userRole];
  const isReadOnly = !canConfigure;

  // Data States
  const [connectors, setConnectors] = useState<ObservabilityConnector[]>(() =>
    auth?.currentUser ? [] : INITIAL_CONNECTORS
  );
  const [metrics, setMetrics] = useState<MetricTelemetry[]>(() =>
    auth?.currentUser ? [] : INITIAL_METRICS_CATALOG
  );
  const [selectedMetricId, setSelectedMetricId] = useState<string>(INITIAL_METRICS_CATALOG[0]?.id || '');
  const [loading, setLoading] = useState(false);
  const [syncingConnectorId, setSyncingConnectorId] = useState<string | null>(null);

  // Filters & Search for Connectors & Metrics Explorer
  const [selectedEnvironment, setSelectedEnvironment] = useState<InfrastructureEnvironment>('all');
  const [metricSearchQuery, setMetricSearchQuery] = useState('');
  const [selectedLayerFilter, setSelectedLayerFilter] = useState<string>('all');

  // Modal / Add Connector Flow State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [modalCategory, setModalCategory] = useState<ConnectorCategory>('cloud_native');
  const [selectedProvider, setSelectedProvider] = useState<ConnectorProvider>('AWS CloudWatch');
  const [selectedLayer, setSelectedLayer] = useState<ObservabilityLayer>('Compute');
  const [connectorName, setConnectorName] = useState('');
  const [connectorEndpoint, setConnectorEndpoint] = useState('');
  const [authType, setAuthType] = useState<'api_key' | 'iam_role' | 'bearer_token' | 'agent_daemon'>('iam_role');
  const [authSecret, setAuthSecret] = useState('');
  const [testResult, setTestResult] = useState<{ success: boolean; latency: number; message: string } | null>(null);
  const [testingConnection, setTestingConnection] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Notification Toast
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'warning' | 'info' } | null>(null);

  // Sync with Firestore
  useEffect(() => {
    let active = true;
    if (!auth?.currentUser) {
      setConnectors(INITIAL_CONNECTORS);
      setMetrics(INITIAL_METRICS_CATALOG);
      setLoading(false);
      return;
    }

    setLoading(true);
    void ensureObservabilitySeeded(activeTenant.id).finally(() => {
      if (active) setLoading(false);
    });

    const unsubConn = subscribeObservabilityConnectors(activeTenant.id, (list) => {
      if (!active) return;
      setConnectors(list);
      setLoading(false);
    });
    const unsubMetrics = subscribeObservabilityMetrics(activeTenant.id, (list) => {
      if (!active) return;
      setMetrics(list);
      if (list.length > 0) {
        setSelectedMetricId((prev) => (list.some((m) => m.id === prev) ? prev : list[0].id));
      }
    });

    return () => {
      active = false;
      unsubConn();
      unsubMetrics();
    };
  }, [activeTenant.id]);

  const envCounts = useMemo(() => {
    const onPrem = connectors.filter(c => c.environment === 'on_prem' || c.category === 'on_prem').length;
    return { all: connectors.length, on_prem: onPrem, public_cloud: connectors.length - onPrem };
  }, [connectors]);

  // Filtered metrics list
  const filteredMetrics = useMemo(() => {
    return metrics.filter(metric => {
      const mEnv = metric.environment === 'on_prem' ? 'on_prem' : 'public_cloud';
      if (selectedEnvironment !== 'all' && mEnv !== selectedEnvironment) {
        return false;
      }
      // Layer filter
      if (selectedLayerFilter !== 'all' && metric.layer !== selectedLayerFilter) {
        return false;
      }
      // Search query
      if (metricSearchQuery.trim()) {
        const q = metricSearchQuery.toLowerCase();
        const matchesName = metric.name.toLowerCase().includes(q);
        const matchesDisplayName = metric.displayName.toLowerCase().includes(q);
        const matchesSource = metric.source.toLowerCase().includes(q);
        const matchesTags = metric.tags.some(t => t.toLowerCase().includes(q));
        if (!matchesName && !matchesDisplayName && !matchesSource && !matchesTags) {
          return false;
        }
      }
      return true;
    });
  }, [metrics, selectedEnvironment, selectedLayerFilter, metricSearchQuery]);

  // Selected metric details (auto-fallback to first visible metric when filter switches)
  const selectedMetric = useMemo(() => {
    return filteredMetrics.find(m => m.id === selectedMetricId) || filteredMetrics[0] || metrics[0];
  }, [filteredMetrics, metrics, selectedMetricId]);

  const filteredConnectors = useMemo(() => {
    return connectors.filter(conn => {
      const cEnv = conn.environment === 'on_prem' || conn.category === 'on_prem' ? 'on_prem' : 'public_cloud';
      if (selectedEnvironment !== 'all' && cEnv !== selectedEnvironment) {
        return false;
      }
      return true;
    });
  }, [connectors, selectedEnvironment]);

  // Group connectors by layer
  const connectorsByLayer = useMemo(() => {
    const grouped: Partial<Record<ObservabilityLayer, ObservabilityConnector[]>> = {
      'Compute': [],
      'Database': [],
      'Networking': [],
      'Storage': [],
      'Application': [],
      'AI/LLM Workloads': [],
      'Cloud': [],
      'Operating System': [],
      'User Interface': []
    };

    filteredConnectors.forEach(conn => {
      if (!grouped[conn.layer]) {
        grouped[conn.layer] = [];
      }
      grouped[conn.layer]?.push(conn);
    });

    return grouped;
  }, [filteredConnectors]);

  // Layer Icon Helper
  const getLayerIcon = (layer: ObservabilityLayer, className = "w-4 h-4") => {
    switch (layer) {
      case 'Compute': return <Cpu className={className} />;
      case 'Database': return <Database className={className} />;
      case 'Networking': return <Network className={className} />;
      case 'Storage': return <HardDrive className={className} />;
      case 'Application': return <Layers className={className} />;
      case 'AI/LLM Workloads': return <Bot className={className} />;
      default: return <Activity className={className} />;
    }
  };

  // Status Pill Renderer matching table style
  const renderStatusPill = (status: ConnectorStatus) => {
    switch (status) {
      case 'connected':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
            Connected
          </span>
        );
      case 'error':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/35">
            <AlertTriangle className="w-3 h-3 text-rose-400" />
            Error
          </span>
        );
      case 'not_configured':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-500/15 text-zinc-400 border border-zinc-500/30">
            <XCircle className="w-3 h-3 text-zinc-500" />
            Not Configured
          </span>
        );
    }
  };

  // Trigger Connector Re-sync simulation
  const handleReSyncConnector = async (connector: ObservabilityConnector, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isReadOnly) {
      setToast({
        message: 'Access Denied: Read-only roles cannot trigger telemetry synchronization.',
        type: 'warning'
      });
      setTimeout(() => setToast(null), 4000);
      return;
    }

    setSyncingConnectorId(connector.id);
    await new Promise(r => setTimeout(r, 900));

    // Update connector
    const newStatus: ConnectorStatus = connector.status === 'not_configured' ? 'connected' : connector.status === 'error' ? 'connected' : 'connected';
    const newLatency = Math.floor(Math.random() * 30) + 8;
    const newCount = connector.metricsCount > 0 ? connector.metricsCount : Math.floor(Math.random() * 25) + 10;

    const updated: Partial<ObservabilityConnector> = {
      status: newStatus,
      latencyMs: newLatency,
      lastSync: 'Just now',
      metricsCount: newCount
    };

    setConnectors(prev => prev.map(c => {
      if (c.id === connector.id) {
        const copy = { ...c, ...updated };
        delete copy.errorDetails;
        return copy;
      }
      return c;
    }));
    await updateObservabilityConnector(connector.id, updated, activeTenant.id);

    setSyncingConnectorId(null);
    setToast({
      message: `Connector '${connector.name}' synchronized successfully (${newLatency}ms latency).`,
      type: 'success'
    });
    setTimeout(() => setToast(null), 4000);
  };

  // Open Modal Helper with prefilled layer
  const handleOpenAddModal = (targetLayer?: ObservabilityLayer) => {
    if (isReadOnly) {
      setToast({
        message: `Action Denied: Role '${roleDef?.name || userRole}' has read-only access. Tenant Admin or Ops Engineer required.`,
        type: 'warning'
      });
      setTimeout(() => setToast(null), 4000);
      return;
    }

    if (targetLayer) {
      setSelectedLayer(targetLayer);
    }
    setConnectorName('');
    setConnectorEndpoint('');
    setAuthSecret('');
    setTestResult(null);
    setIsAddModalOpen(true);
  };

  // Test Connection in Add Modal
  const handleTestConnection = async () => {
    if (!connectorEndpoint.trim()) {
      setTestResult({
        success: false,
        latency: 0,
        message: 'Endpoint host or URL is required to test connectivity.'
      });
      return;
    }

    setTestingConnection(true);
    setTestResult(null);

    await new Promise(r => setTimeout(r, 800));

    const simLatency = Math.floor(Math.random() * 45) + 12;
    setTestResult({
      success: true,
      latency: simLatency,
      message: `Handshake verified with ${selectedProvider} (${simLatency}ms round-trip). Telemetry stream valid.`
    });
    setTestingConnection(false);
  };

  // Save new connector
  const handleSaveConnector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connectorName.trim() || !connectorEndpoint.trim()) {
      setToast({
        message: 'Please provide both a connector name and endpoint URL.',
        type: 'warning'
      });
      setTimeout(() => setToast(null), 4000);
      return;
    }

    setIsSubmitting(true);

    const newConnectorId = `conn-${Date.now().toString(36)}`;
    const newConn: ObservabilityConnector = {
      id: newConnectorId,
      name: connectorName.trim(),
      provider: selectedProvider,
      category: modalCategory,
      environment: modalCategory === 'on_prem' ? 'on_prem' : 'public_cloud',
      siteLabel: modalCategory === 'on_prem' ? 'On-Prem Data Center' : 'Public Cloud',
      layer: selectedLayer,
      status: 'connected',
      endpoint: connectorEndpoint.trim(),
      authType: authType,
      metricsCount: Math.floor(Math.random() * 20) + 15,
      latencyMs: testResult?.latency || 24,
      lastSync: 'Just now',
      tenantId: activeTenant.id,
      sampleMetrics: [`${selectedProvider.toLowerCase().replace(/\s+/g, '_')}_telemetry_stream`]
    };

    // Update local state
    setConnectors(prev => [newConn, ...prev]);

    // Save to Firestore
    await addObservabilityConnector(newConn);

    setIsSubmitting(false);
    setIsAddModalOpen(false);
    setToast({
      message: `Connector '${newConn.name}' successfully provisioned and bound to ${newConn.layer}.`,
      type: 'success'
    });
    setTimeout(() => setToast(null), 5000);
  };

  const [pendingDeleteConnector, setPendingDeleteConnector] = useState<{ id: string; name: string } | null>(null);

  // Delete connector
  const handleDeleteConnector = (id: string, name: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isReadOnly) return;
    setPendingDeleteConnector({ id, name });
  };

  const confirmDeleteConnector = async () => {
    if (!pendingDeleteConnector) return;
    const { id, name } = pendingDeleteConnector;
    setPendingDeleteConnector(null);
    setConnectors(prev => prev.filter(c => c.id !== id));
    await deleteObservabilityConnector(id, activeTenant.id);
    setToast({
      message: `Connector '${name}' removed.`,
      type: 'info'
    });
    setTimeout(() => setToast(null), 3000);
  };

  return (
    <div className="space-y-6">
      {pendingDeleteConnector && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPendingDeleteConnector(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#07080D] border border-white/[0.12] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-semibold text-white">Remove Telemetry Connector</h3>
              <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                Are you sure you want to remove <span className="text-zinc-200 font-medium">"{pendingDeleteConnector.name}"</span>? Telemetry ingestion from this source will stop immediately.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => setPendingDeleteConnector(null)}
                className="h-9 px-4 rounded-lg bg-[#0B0D14] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-zinc-300 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteConnector}
                className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-medium text-white transition-colors cursor-pointer"
              >
                Remove Connector
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1. TOP HEADER & RBAC BAR */}
      <div className="rounded-xl p-5 sm:p-6 bg-[#07080D] border border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
            <span className="font-medium text-sky-300">Hybrid Ingestion Fabric</span>
            <span className="text-zinc-600">·</span>
            <span className="text-amber-300 font-mono tabular-nums">{envCounts.on_prem} On-Prem Pipelines</span>
            <span className="text-zinc-600">·</span>
            <span className="text-sky-300 font-mono tabular-nums">{envCounts.public_cloud} Public Cloud Pipelines</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-white flex flex-wrap items-baseline gap-2">
            <span>Hybrid Observability &amp; Connectors</span>
            <span className="text-zinc-600 text-lg font-normal">/</span>
            <span className="text-zinc-300 text-lg font-medium">{activeTenant.name}</span>
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Unified full-stack telemetry across on-premises data centers (VMware, Bare-Metal, SAN, SNMP) and public clouds (AWS, Azure, GCP).
          </p>
        </div>

        {/* Action Header Controls: Environment Filter + Add Connector */}
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div
            role="group"
            aria-label="Filter telemetry by environment"
            className="inline-flex items-center p-1 rounded-xl bg-[#0D0E14] border border-white/10"
          >
            {(
              [
                { id: 'all', label: 'All Fleet', count: envCounts.all },
                { id: 'on_prem', label: 'On-Premises', count: envCounts.on_prem },
                { id: 'public_cloud', label: 'Public Cloud', count: envCounts.public_cloud },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                id={`obs-env-${tab.id}`}
                onClick={() => setSelectedEnvironment(tab.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  selectedEnvironment === tab.id
                    ? 'bg-[#006CFF] text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          {isReadOnly ? (
            <div className="h-9 px-3.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] flex items-center gap-2 text-xs text-zinc-400">
              <Lock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
              <span>
                <strong className="text-zinc-200 font-medium">Read-Only:</strong> {roleDef?.name || userRole}
              </span>
            </div>
          ) : (
            <button
              id="btn-add-connector-top"
              onClick={() => handleOpenAddModal()}
              className="h-9 px-4 rounded-lg text-xs font-medium bg-[#006CFF] hover:bg-[#2563EB] text-white flex items-center gap-2 cursor-pointer transition-colors shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Add Connector</span>
            </button>
          )}
        </div>
      </div>

      {/* RBAC Read-Only Alert Banner if Viewer / Auditor */}
      {isReadOnly && (
        <div className="px-4 py-3 rounded-xl bg-[#07080D] border border-white/[0.08] flex items-center justify-between gap-3 text-xs text-zinc-300">
          <div className="flex items-center gap-2.5">
            <Eye className="w-4 h-4 text-zinc-400 shrink-0" />
            <span>
              <strong className="text-white font-medium">{roleDef?.name || 'Read-Only'}:</strong> Connector configuration requires <strong className="text-sky-300 font-medium">Tenant Admin</strong> or <strong className="text-sky-300 font-medium">Ops Engineer</strong>.
            </span>
          </div>
          <span className="text-xs font-mono bg-white/[0.05] px-2 py-0.5 rounded-md text-zinc-400 shrink-0">
            Read Only
          </span>
        </div>
      )}

      {/* Notification Toast */}
      {toast && (
        <div className={`p-4 rounded-xl border flex items-center justify-between text-xs animate-in fade-in slide-in-from-top-2 ${
          toast.type === 'success'
            ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
            : toast.type === 'warning'
            ? 'bg-amber-500/15 border-amber-500/30 text-amber-200'
            : 'bg-sky-500/15 border-sky-500/30 text-sky-200'
        }`}>
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="font-medium">{toast.message}</span>
          </div>
          <button
            onClick={() => setToast(null)}
            className="p-1 hover:bg-white/10 rounded text-zinc-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. CARDS FOR THE 6 MONITORING LAYERS */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-sky-400" />
            <h2 className="text-base font-bold text-white uppercase tracking-wider">
              Monitoring Layers & Data Connectors (6 Layers)
            </h2>
          </div>
          <span className="text-xs text-zinc-400">
            {connectors.filter(c => c.status === 'connected').length} Connected • {connectors.filter(c => c.status === 'error').length} Errors • {connectors.length} Total
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {OBSERVABILITY_LAYERS.map((layer) => {
            const layerConnectors = connectorsByLayer[layer.id] || [];
            const connectedCount = layerConnectors.filter(c => c.status === 'connected').length;
            const hasError = layerConnectors.some(c => c.status === 'error');

            return (
              <div
                key={layer.id}
                id={`layer-card-${layer.id.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
                className="rounded-2xl p-5 bg-[#07080D] border border-white/10 hover:border-sky-500/30 transition-all flex flex-col justify-between space-y-4 relative group shadow-[0_4px_20px_rgba(0,0,0,0.3)]"
              >
                {/* Layer Card Header */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center border shadow-sm ${
                        hasError
                          ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                          : connectedCount > 0
                          ? 'bg-sky-500/15 border-sky-500/30 text-sky-400'
                          : 'bg-[#0B0D14] border-white/[0.12] text-zinc-400'
                      }`}>
                        {getLayerIcon(layer.id)}
                      </div>
                      <div>
                        <h3 className="font-bold text-sm text-white group-hover:text-sky-200 transition-colors">
                          {layer.title}
                        </h3>
                        <span className="text-[11px] text-zinc-400">
                          {connectedCount} / {layerConnectors.length} active pipelines
                        </span>
                      </div>
                    </div>

                    {!isReadOnly && (
                      <button
                        onClick={() => handleOpenAddModal(layer.id)}
                        className="w-7 h-7 rounded-lg bg-white/5 hover:bg-sky-500/20 text-zinc-400 hover:text-white border border-white/10 flex items-center justify-center transition-colors cursor-pointer"
                        title={`Add connector to ${layer.title}`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <p className="text-[11px] text-zinc-400 line-clamp-2 leading-relaxed">
                    {layer.shortDesc}
                  </p>
                </div>

                {/* List of Configured Data Sources */}
                <div className="space-y-2 pt-1 border-t border-white/5">
                  <div className="text-[10px] uppercase font-bold tracking-wider text-zinc-400 flex items-center justify-between">
                    <span>Configured Ingestion Sources</span>
                    <span className="text-zinc-400">{layerConnectors.length} sources</span>
                  </div>

                  {layerConnectors.length === 0 ? (
                    <div className="p-3 rounded-xl bg-[#0D0E14] border border-dashed border-white/10 text-center text-xs text-zinc-500">
                      <span>No sources configured.</span>
                      {!isReadOnly && (
                        <button
                          onClick={() => handleOpenAddModal(layer.id)}
                          className="text-sky-400 hover:text-sky-300 font-semibold block mx-auto mt-1 text-[11px]"
                        >
                          + Bind First Connector
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {layerConnectors.map((connector) => (
                        <div
                          key={connector.id}
                          className="p-2.5 rounded-xl bg-[#0D0E14] border border-white/5 hover:border-white/15 transition-colors flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 space-y-0.5 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-xs text-zinc-200 truncate">
                                {connector.name}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-400 font-mono">
                              <span className={connector.environment === 'on_prem' || connector.category === 'on_prem' ? 'text-amber-300 font-medium' : 'text-sky-300 font-medium'}>
                                {connector.environment === 'on_prem' || connector.category === 'on_prem' ? 'On-Prem' : 'Cloud'}
                              </span>
                              <span>·</span>
                              <span>{connector.provider}</span>
                              <span>·</span>
                              <span>{connector.latencyMs > 0 ? `${connector.latencyMs}ms` : '—'}</span>
                              <span>·</span>
                              <span>{connector.metricsCount} metrics</span>
                            </div>
                            {connector.errorDetails && (
                              <div className="text-[10px] text-rose-400 truncate">
                                {connector.errorDetails}
                              </div>
                            )}
                          </div>

                          {/* Status Pill & Re-sync Control */}
                          <div className="flex items-center gap-1.5 shrink-0">
                            {renderStatusPill(connector.status)}

                            {!isReadOnly && (
                              <button
                                onClick={(e) => handleReSyncConnector(connector, e)}
                                disabled={syncingConnectorId === connector.id}
                                className="p-1.5 rounded-lg bg-white/5 hover:bg-sky-500/20 text-zinc-400 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                                title="Re-sync and ping endpoint"
                              >
                                <RefreshCw className={`w-3 h-3 ${syncingConnectorId === connector.id ? 'animate-spin text-sky-400' : ''}`} />
                              </button>
                            )}

                            {!isReadOnly && (
                              <button
                                onClick={(e) => handleDeleteConnector(connector.id, connector.name, e)}
                                className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 text-zinc-500 hover:text-rose-400 transition-colors cursor-pointer"
                                title="Delete connector"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. METRICS EXPLORER SECTION */}
      <div className="rounded-2xl bg-[#07080D] border border-white/10 overflow-hidden shadow-[0_8px_32px_rgba(0,0,0,0.5)] space-y-0">
        {/* Explorer Header */}
        <div className="p-5 border-b border-white/10 bg-[#0D0E14] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <BarChart2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>Unified Metrics Explorer</span>
                <span className="text-xs font-normal text-sky-300 px-2 py-0.5 rounded-full bg-sky-500/10 border border-sky-500/20">
                  {filteredMetrics.length} Streams
                </span>
              </h2>
              <p className="text-xs text-zinc-400">
                Search ingested telemetry time-series across Network, OS, Application, and AI pipelines
              </p>
            </div>
          </div>

          {/* Search & Layer Selector for Metrics */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search Input */}
            <div className="relative min-w-[200px] sm:min-w-[240px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={metricSearchQuery}
                onChange={(e) => setMetricSearchQuery(e.target.value)}
                placeholder="Search metrics, tags, sources..."
                className="w-full bg-[#07080D] border border-white/10 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500/50 transition-colors"
              />
              {metricSearchQuery && (
                <button
                  onClick={() => setMetricSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white text-xs"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Layer Filter */}
            <select
              value={selectedLayerFilter}
              onChange={(e) => setSelectedLayerFilter(e.target.value)}
              className="bg-[#07080D] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-sky-500/50 cursor-pointer"
            >
              <option value="all">All 6 Layers</option>
              {OBSERVABILITY_LAYERS.map(l => (
                <option key={l.id} value={l.id}>{l.title}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Explorer Body: 2 Column Layout (Left: Searchable Metric List, Right: Time-Series Chart) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[460px]">
          {/* Left Column: Searchable Metric List */}
          <div className="lg:col-span-5 border-r border-white/10 bg-[#0D0E14] p-4 space-y-2 max-h-[520px] overflow-y-auto">
            <div className="text-[10px] uppercase font-bold tracking-wider text-zinc-400 px-1 flex items-center justify-between">
              <span>Telemetry Streams</span>
              <span>Click to render chart</span>
            </div>

            {filteredMetrics.length === 0 ? (
              <div className="p-8 text-center text-zinc-500">
                <Info className="w-6 h-6 mx-auto mb-2 text-zinc-600" />
                <p className="text-xs font-medium">No metrics match your search query.</p>
              </div>
            ) : (
              filteredMetrics.map((m) => {
                const isSelected = m.id === selectedMetricId;

                return (
                  <div
                    key={m.id}
                    id={`metric-item-${m.id}`}
                    onClick={() => setSelectedMetricId(m.id)}
                    className={`p-3 rounded-xl border transition-all cursor-pointer space-y-1.5 ${
                      isSelected
                        ? 'bg-sky-600/15 border-sky-500/50'
                        : 'bg-[#07080D] border-white/5 hover:border-white/15 hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`w-2 h-2 rounded-full ${
                          m.status === 'critical'
                            ? 'bg-rose-400'
                            : m.status === 'warning'
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                        }`} />
                        <span className="font-mono text-xs font-semibold text-white truncate">
                          {m.name}
                        </span>
                      </div>
                      <span className="text-xs font-bold font-mono text-white whitespace-nowrap">
                        {m.formattedValue}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-zinc-400">
                      <div className="flex items-center gap-1.5">
                        <span className="text-zinc-300 font-medium">{m.displayName}</span>
                      </div>
                      <span className={`text-[10px] font-semibold flex items-center gap-0.5 ${
                        m.changePercent >= 0 ? 'text-emerald-400' : 'text-zinc-400'
                      }`}>
                        {m.changePercent >= 0 ? '+' : ''}{m.changePercent}%
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
                      <span className="text-[11px] uppercase px-1.5 py-0.5 rounded bg-white/5 text-zinc-400 border border-white/5">
                        {m.layer}
                      </span>
                      <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-300 border border-sky-500/20">
                        {m.provider}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right Column: Time-Series Chart Component on Selection */}
          <div className="lg:col-span-7 p-6 flex flex-col justify-between space-y-5 bg-[#07080D]">
            {selectedMetric ? (
              <>
                {/* Metric Summary Header */}
                <div className="space-y-2 border-b border-white/5 pb-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-sky-400 bg-sky-500/10 px-2 py-0.5 rounded border border-sky-500/20">
                          {selectedMetric.name}
                        </span>
                        <span className="text-xs text-zinc-400 font-mono">({selectedMetric.unit})</span>
                      </div>
                      <h3 className="text-lg font-bold text-white mt-1">
                        {selectedMetric.displayName}
                      </h3>
                    </div>

                    {/* Big Value Card */}
                    <div className="text-right">
                      <div className="text-2xl font-semibold text-white font-mono tracking-tight">
                        {selectedMetric.formattedValue}
                      </div>
                      <div className="text-[11px] text-zinc-400 flex items-center justify-end gap-1">
                        <span>Source:</span>
                        <span className="font-mono text-zinc-300 truncate max-w-[160px]" title={selectedMetric.source}>
                          {selectedMetric.source}
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {selectedMetric.description}
                  </p>
                </div>

                {/* Recharts Time-Series Chart */}
                <div className="h-64 w-full pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={selectedMetric.history}
                      margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="metricGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#006CFF" stopOpacity={0.6} />
                          <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                      <XAxis 
                        dataKey="timestamp" 
                        stroke="#71717a" 
                        fontSize={10} 
                        tickLine={false} 
                      />
                      <YAxis 
                        stroke="#71717a" 
                        fontSize={10} 
                        tickLine={false} 
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B0D14',
                          borderColor: 'rgba(255,255,255,0.15)',
                          borderRadius: '12px',
                          boxShadow: '0 4px 20px rgba(0,0,0,0.6)',
                          fontSize: '12px',
                          color: '#fff'
                        }}
                        itemStyle={{ color: '#c4b5fd' }}
                        formatter={(val: any) => [`${val} ${selectedMetric.unit}`, 'Telemetry Ingest']}
                        labelFormatter={(label) => `Timestamp: ${label}`}
                      />
                      {selectedMetric.history[0]?.threshold && (
                        <ReferenceLine
                          y={selectedMetric.history[0].threshold}
                          stroke="#ef4444"
                          strokeDasharray="4 4"
                          label={{
                            value: `Threshold: ${selectedMetric.history[0].threshold}`,
                            fill: '#ef4444',
                            fontSize: 10,
                            position: 'top'
                          }}
                        />
                      )}
                      <Area
                        type="monotone"
                        dataKey="value"
                        stroke="#006CFF"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#metricGradient)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                {/* Footer Telemetry Insights */}
                <div className="grid grid-cols-3 gap-3 pt-3 border-t border-white/5 text-center">
                  <div className="p-2.5 rounded-xl bg-[#0D0E14] border border-white/5">
                    <div className="text-[10px] text-zinc-400 uppercase font-bold">p95 Ingestion</div>
                    <div className="text-sm font-bold text-white font-mono mt-0.5">
                      {selectedMetric.history[selectedMetric.history.length - 1]?.p95 || '—'} {selectedMetric.unit}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#0D0E14] border border-white/5">
                    <div className="text-[10px] text-zinc-400 uppercase font-bold">Sampling Interval</div>
                    <div className="text-sm font-bold text-emerald-400 font-mono mt-0.5">
                      5 sec real-time
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#0D0E14] border border-white/5">
                    <div className="text-[10px] text-zinc-400 uppercase font-bold">Anomaly Status</div>
                    <div className="text-sm font-bold text-emerald-400 font-mono mt-0.5 flex items-center justify-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Nominal</span>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="py-20 text-center text-zinc-500">
                <BarChart2 className="w-8 h-8 mx-auto mb-2 text-zinc-600" />
                <p>Select a metric to visualize time-series telemetry.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. "ADD CONNECTOR" MODAL / FLOW */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-xl rounded-2xl bg-[#07080D] border border-white/15 p-6 shadow-[0_16px_48px_rgba(0,0,0,0.7)] relative space-y-5">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#3B82F6] to-[#006CFF] flex items-center justify-center text-white shadow-inner">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    Add Telemetry Connector
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Connect cloud-native or on-premise monitoring infrastructure
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveConnector} className="space-y-4">
              {/* Category Switcher: Public Cloud vs On-Premises vs Third-Party */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  1. Infrastructure Environment
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0D0E14] border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setModalCategory('cloud_native');
                      setSelectedProvider('AWS CloudWatch');
                      setAuthType('iam_role');
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                      modalCategory === 'cloud_native'
                        ? 'bg-[#006CFF] text-white shadow-md'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Cloud className="w-3.5 h-3.5 shrink-0" />
                    <span>Public Cloud</span>
                  </button>
                  <button
                    type="button"
                    id="obs-modal-cat-onprem"
                    onClick={() => {
                      setModalCategory('on_prem');
                      setSelectedProvider('VMware vCenter');
                      setAuthType('agent_daemon');
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                      modalCategory === 'on_prem'
                        ? 'bg-amber-500 text-black shadow-md'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Server className="w-3.5 h-3.5 shrink-0" />
                    <span>On-Premises</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModalCategory('third_party');
                      setSelectedProvider('Prometheus');
                      setAuthType('bearer_token');
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                      modalCategory === 'third_party'
                        ? 'bg-[#006CFF] text-white shadow-md'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Activity className="w-3.5 h-3.5 shrink-0" />
                    <span>Third-Party</span>
                  </button>
                </div>
              </div>

              {/* Provider Selection Dropdown */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  2. Select Provider
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {CONNECTOR_CATALOG.filter(c => c.category === modalCategory).map((p) => {
                    const isSelected = selectedProvider === p.provider;
                    return (
                      <button
                        key={p.provider}
                        type="button"
                        onClick={() => setSelectedProvider(p.provider)}
                        className={`p-2.5 rounded-xl border text-left transition-all ${
                          isSelected
                            ? 'bg-sky-500/20 border-sky-500/60 text-white'
                            : 'bg-[#0D0E14] border-white/10 text-zinc-400 hover:text-zinc-200 hover:border-white/20'
                        }`}
                      >
                        <div className="text-xs font-bold truncate text-white">{p.provider}</div>
                        <div className="text-[10px] text-zinc-400 truncate mt-0.5">Port {p.defaultPort}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Monitoring Layer Binding */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    3. Target Monitoring Layer
                  </label>
                  <select
                    value={selectedLayer}
                    onChange={(e) => setSelectedLayer(e.target.value as ObservabilityLayer)}
                    className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500/50 cursor-pointer"
                  >
                    {OBSERVABILITY_LAYERS.map(l => (
                      <option key={l.id} value={l.id}>{l.title}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Authentication Protocol
                  </label>
                  <select
                    value={authType}
                    onChange={(e) => setAuthType(e.target.value as any)}
                    className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500/50 cursor-pointer"
                  >
                    <option value="iam_role">AWS / Cloud IAM Role</option>
                    <option value="api_key">API Secret Key</option>
                    <option value="bearer_token">OAuth2 Bearer Token</option>
                    <option value="agent_daemon">Host Daemon (eBPF)</option>
                  </select>
                </div>
              </div>

              {/* Connector Name & Endpoint */}
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-300">
                    Connector Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={connectorName}
                    onChange={(e) => setConnectorName(e.target.value)}
                    placeholder="e.g., AWS CloudWatch US-East Prod"
                    className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500/50"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-300">
                    Endpoint URL / gRPC Host
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={connectorEndpoint}
                      onChange={(e) => setConnectorEndpoint(e.target.value)}
                      placeholder="e.g., otel-collector.prod.internal:4317 or https://..."
                      className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500/50"
                    />
                    <button
                      type="button"
                      onClick={handleTestConnection}
                      disabled={testingConnection}
                      className="px-3 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-zinc-300 border border-white/10 whitespace-nowrap cursor-pointer flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${testingConnection ? 'animate-spin text-sky-400' : ''}`} />
                      <span>{testingConnection ? 'Testing...' : 'Test Sync'}</span>
                    </button>
                  </div>
                </div>

                {/* Connection Test Result Banner */}
                {testResult && (
                  <div className={`p-3 rounded-xl border text-xs flex items-center gap-2 animate-in fade-in ${
                    testResult.success 
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200' 
                      : 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                  }`}>
                    {testResult.success ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <XCircle className="w-4 h-4 text-rose-400 shrink-0" />}
                    <span>{testResult.message}</span>
                  </div>
                )}
              </div>

              {/* Form Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-medium text-zinc-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-full text-xs font-bold bg-gradient-to-r from-[#3B82F6] to-[#006CFF] hover:from-[#2563EB] hover:to-[#6D28D9] text-white transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Provisioning...' : 'Add Connector'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
