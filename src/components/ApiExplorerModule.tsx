import React, { useState } from 'react';
import { 
  Terminal, 
  Send, 
  RefreshCw, 
  CheckCircle2, 
  AlertTriangle, 
  Copy, 
  Check, 
  Code2, 
  Radio, 
  Server,
  Cpu,
  ShieldCheck,
  FileJson,
  Sparkles
} from 'lucide-react';
import { ConsoleCard, ConsoleCardHeader, PillToggle } from './ui/ConsoleSystem';
import { UserRole, Tenant } from '../types';
import { DataSourceBadge } from './ui/DataSourceBadge';

interface ApiExplorerModuleProps {
  userRole: UserRole;
  activeTenant: Tenant;
}

type EndpointKey = 'health' | 'webhooks_get' | 'webhooks_post' | 'ai_diagnostics' | 'ai_copilot' | 'slack_notify' | 'github_pr';

const ENDPOINTS: Record<EndpointKey, { method: 'GET' | 'POST'; path: string; label: string; description: string; defaultBody?: any }> = {
  health: {
    method: 'GET',
    path: '/api/health',
    label: 'Health Check',
    description: 'Verify backend server status, Gemini connectivity, and environment readiness.'
  },
  webhooks_get: {
    method: 'GET',
    path: '/api/webhooks/alerts',
    label: 'List Ingested Webhook Alerts',
    description: 'Retrieve live webhook alerts buffered on the server and synced with Firestore.'
  },
  webhooks_post: {
    method: 'POST',
    path: '/api/webhooks/alerts',
    label: 'Ingest Live Alert Webhook',
    description: 'Send a normalized or provider-formatted alert (PagerDuty, Prometheus, Datadog, CloudWatch, Zabbix, vCenter).',
    defaultBody: {
      provider: 'pagerduty',
      title: '[API Explorer Test] PostgreSQL Connection Pool Saturation >92%',
      service: 'checkout-payments-rds',
      severity: 'critical',
      layer: 'Application',
      rawSummary: 'DB connection exhaustion detected on prod-rds-writer-01. Automatic failover triggered.',
      tenantId: 'tenant-global-fintech'
    }
  },
  ai_diagnostics: {
    method: 'POST',
    path: '/api/ai/diagnostics',
    label: 'AI Root-Cause Diagnostics',
    description: 'Trigger server-side Gemini AI analysis on incident telemetry.',
    defaultBody: {
      incidentId: 'INC-2026-9901',
      title: 'EKS Ingress 5xx Spike on Edge Gateway',
      telemetry: { errorRate: '14.2%', latencyP99: '1850ms', podRestarts: 12 },
      tenantId: 'tenant-global-fintech'
    }
  },
  ai_copilot: {
    method: 'POST',
    path: '/api/ai/copilot',
    label: 'Healix AI Copilot Reasoning',
    description: 'Query the Healix Copilot engine for runbook recommendations and incident mitigation steps.',
    defaultBody: {
      prompt: 'How do I drain idle-in-transaction PostgreSQL connections safely without disrupting active payment checkouts?',
      incidentContext: { id: 'INC-2026-8812', title: 'PostgreSQL Active Connection Saturation' },
      tenantId: 'tenant-global-fintech'
    }
  },
  slack_notify: {
    method: 'POST',
    path: '/api/integrations/slack/notify',
    label: 'Dispatch Slack Block Kit Alert',
    description: 'Test outbound Slack Webhook notification dispatch.',
    defaultBody: {
      webhookUrl: 'https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXXXXXX',
      message: 'Healix Autonomous Ops: Severity-1 incident correlation complete on settlement queue.',
      severity: 'critical',
      incidentId: 'INC-2026-8902'
    }
  },
  github_pr: {
    method: 'POST',
    path: '/api/integrations/github/create-pr',
    label: 'Create Preventive Fix PR',
    description: 'Generate or submit a live GitHub Pull Request for runbook patch updates.',
    defaultBody: {
      repo: 'apexfintech/checkout-service-infra',
      title: 'Healix Autonomous Runbook Update: PgBouncer Max Connections',
      branchName: 'healix-patch-pgbouncer-v1.5',
      changes: [
        { path: 'deploy/pgbouncer.yaml', content: 'max_client_conn: 4000\ndefault_pool_size: 100' }
      ]
    }
  }
};

const WEBHOOK_PRESETS = [
  {
    name: 'PagerDuty v3 Webhook',
    payload: {
      event: {
        event_type: 'incident.trigger',
        incident: {
          id: 'PD-INC-901',
          title: '[PagerDuty] High Memory Fragmentation on Redis Cache Tier',
          service: { summary: 'Redis Session Cache' },
          urgency: 'high',
          body: { details: { summary: 'Memory usage exceeded 94% threshold on primary node.' } }
        }
      },
      tenantId: 'tenant-global-fintech'
    }
  },
  {
    name: 'Prometheus Alertmanager',
    payload: {
      receiver: 'healix-aiops-webhook',
      status: 'firing',
      alerts: [
        {
          status: 'firing',
          labels: { alertname: 'KubePodCrashLooping', severity: 'critical', namespace: 'checkout-prod', pod: 'payment-gateway-7b9f' },
          annotations: { summary: 'Pod crash looping due to OOMKilled in container payment-gateway' }
        }
      ],
      tenantId: 'tenant-global-fintech'
    }
  },
  {
    name: 'Datadog Event Payload',
    payload: {
      title: '[Datadog] API Gateway Latency Anomaly Detected',
      text: 'P99 latency exceeded 1200ms across us-east-1 ingress nodes.',
      date: Date.now(),
      priority: 'normal',
      alert_type: 'error',
      source_type_name: 'API Gateway',
      tenantId: 'tenant-global-fintech'
    }
  },
  {
    name: 'AWS CloudWatch / SNS',
    payload: {
      Type: 'Notification',
      MessageId: 'cw-sns-test-01',
      TopicArn: 'arn:aws:sns:us-east-1:481920418832:HealixOpsAlerts',
      Subject: 'ALARM: "RDS CPU Utilization > 90%" in US-East-1',
      Message: JSON.stringify({ AlarmName: 'RDS CPU Utilization', NewStateValue: 'ALARM', Reason: 'Threshold Crossed: 92.4% CPU' }),
      tenantId: 'tenant-global-fintech'
    }
  }
];

export const ApiExplorerModule: React.FC<ApiExplorerModuleProps> = ({ userRole, activeTenant }) => {
  const [selectedEndpoint, setSelectedEndpoint] = useState<EndpointKey>('webhooks_post');
  const [requestBody, setRequestBody] = useState<string>(() => 
    JSON.stringify(ENDPOINTS.webhooks_post.defaultBody || {}, null, 2)
  );
  const [webhookSecretHeader, setWebhookSecretHeader] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [responseResult, setResponseResult] = useState<{
    status: number;
    statusText: string;
    data: any;
    latencyMs: number;
  } | null>(null);
  const [copiedResponse, setCopiedResponse] = useState(false);

  const currentEp = ENDPOINTS[selectedEndpoint];

  const handleSelectEndpoint = (key: EndpointKey) => {
    setSelectedEndpoint(key);
    const ep = ENDPOINTS[key];
    setRequestBody(ep.defaultBody ? JSON.stringify(ep.defaultBody, null, 2) : '');
    setResponseResult(null);
  };

  const handleApplyPreset = (presetPayload: any) => {
    setRequestBody(JSON.stringify(presetPayload, null, 2));
  };

  const handleExecuteRequest = async () => {
    setIsLoading(true);
    setResponseResult(null);
    const startTime = performance.now();

    try {
      let parsedBody: any = undefined;
      if (currentEp.method === 'POST' && requestBody.trim()) {
        try {
          parsedBody = JSON.parse(requestBody);
        } catch (e: any) {
          setIsLoading(false);
          setResponseResult({
            status: 400,
            statusText: 'Bad Request (JSON Parse Error)',
            data: { error: `Invalid JSON body: ${e.message}` },
            latencyMs: Math.round(performance.now() - startTime)
          });
          return;
        }
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      if (webhookSecretHeader.trim()) {
        headers['X-Healix-Webhook-Secret'] = webhookSecretHeader.trim();
      }

      const resp = await fetch(currentEp.path, {
        method: currentEp.method,
        headers,
        body: parsedBody !== undefined ? JSON.stringify(parsedBody) : undefined
      });

      const latencyMs = Math.round(performance.now() - startTime);
      let data: any = null;
      const contentType = resp.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        data = await resp.json();
      } else {
        data = await resp.text();
      }

      setResponseResult({
        status: resp.status,
        statusText: resp.statusText || (resp.ok ? 'OK' : 'Error'),
        data,
        latencyMs
      });
    } catch (err: any) {
      const latencyMs = Math.round(performance.now() - startTime);
      setResponseResult({
        status: 500,
        statusText: 'Network / Execution Exception',
        data: { error: err?.message || String(err) },
        latencyMs
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyResponse = async () => {
    if (!responseResult) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(responseResult.data, null, 2));
      setCopiedResponse(true);
      setTimeout(() => setCopiedResponse(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Hero Header */}
      <ConsoleCard variant="hero" padding="lg" className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-[16px] bg-sky-500/10 border border-sky-500/30 flex items-center justify-center shrink-0">
              <Terminal className="w-6 h-6 text-sky-400" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[12px] text-sky-400 font-medium">
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                <span>Live Server &amp; Webhook API Explorer</span>
                <span>·</span>
                <span>Tenant: {activeTenant.name}</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--hx-text-primary)]">
                Interactive API &amp; Webhook Sandbox
              </h1>
              <p className="text-[13px] text-[var(--hx-text-muted)] max-w-2xl">
                Test live server.ts endpoints, dispatch formatted alerts from monitoring providers directly into the persistent server-side Firestore webhook buffer, and inspect response contracts in real time.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <DataSourceBadge source="live" compact />
            <span className="text-[11px] font-mono text-[var(--hx-text-dim)] px-2.5 py-1 rounded-md bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]">
              Node.js / Express Server
            </span>
          </div>
        </div>
      </ConsoleCard>

      {/* Main Explorer Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Endpoint Selector & Request Config */}
        <ConsoleCard className="lg:col-span-6 space-y-5">
          <ConsoleCardHeader 
            title="Endpoint &amp; Payload Configuration" 
            subtitle="Select a server endpoint and configure request headers/body."
          />

          <div className="space-y-3">
            <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--hx-text-dim)]">
              Target API Endpoint
            </label>
            <div className="grid grid-cols-1 gap-2">
              {(Object.keys(ENDPOINTS) as EndpointKey[]).map((key) => {
                const ep = ENDPOINTS[key];
                const isSelected = selectedEndpoint === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectEndpoint(key)}
                    className={`w-full text-left p-3 rounded-[12px] border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected 
                        ? 'bg-[var(--hx-surface-raised)] border-sky-500/50 shadow-md' 
                        : 'bg-[var(--hx-surface-inset)] border-[var(--hx-border)] hover:bg-[var(--hx-surface-raised)]/40'
                    }`}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                          ep.method === 'GET' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-sky-500/20 text-sky-300'
                        }`}>
                          {ep.method}
                        </span>
                        <span className="text-[13px] font-semibold text-[var(--hx-text-primary)] truncate">
                          {ep.label}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-[var(--hx-text-muted)] truncate">
                        {ep.path}
                      </div>
                    </div>
                    {isSelected && <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Webhook Presets (if webhooks_post) */}
          {selectedEndpoint === 'webhooks_post' && (
            <div className="space-y-2 pt-2 border-t border-[var(--hx-border)]">
              <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--hx-text-dim)] flex items-center justify-between">
                <span>Quick Provider Presets</span>
                <span className="text-[10px] font-mono text-sky-400">Normalizes automatically</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {WEBHOOK_PRESETS.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleApplyPreset(preset.payload)}
                    className="p-2.5 rounded-[10px] bg-[var(--hx-surface-inset)] hover:bg-[var(--hx-surface-raised)] border border-[var(--hx-border)] text-left text-[12px] font-medium text-[var(--hx-text-secondary)] transition-colors cursor-pointer truncate"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Optional Webhook Secret Header */}
          {currentEp.method === 'POST' && currentEp.path.includes('webhook') && (
            <div className="space-y-1.5 pt-2 border-t border-[var(--hx-border)]">
              <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--hx-text-dim)]">
                X-Healix-Webhook-Secret Header (Optional)
              </label>
              <input
                type="text"
                value={webhookSecretHeader}
                onChange={(e) => setWebhookSecretHeader(e.target.value)}
                placeholder="Enter shared secret if HEALIX_WEBHOOK_SECRET is gated..."
                className="w-full h-10 px-3.5 rounded-[10px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-[13px] font-mono text-[var(--hx-text-primary)] focus:outline-none focus:border-sky-500"
              />
            </div>
          )}

          {/* Request Body JSON Editor */}
          {currentEp.method === 'POST' && (
            <div className="space-y-1.5 pt-2 border-t border-[var(--hx-border)]">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--hx-text-dim)]">
                  Request Payload (JSON)
                </label>
                <span className="text-[11px] font-mono text-[var(--hx-text-dim)]">
                  Tenant: {activeTenant.id}
                </span>
              </div>
              <textarea
                rows={9}
                value={requestBody}
                onChange={(e) => setRequestBody(e.target.value)}
                className="w-full p-3 rounded-[12px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-[12px] font-mono text-[var(--hx-text-primary)] focus:outline-none focus:border-sky-500 leading-relaxed resize-none"
              />
            </div>
          )}

          <button
            type="button"
            onClick={handleExecuteRequest}
            disabled={isLoading}
            className="w-full h-11 rounded-full bg-[var(--hx-text-primary)] text-[var(--hx-bg)] hover:opacity-90 font-semibold text-[13px] flex items-center justify-center gap-2 cursor-pointer transition-opacity disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Executing Request...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Send {currentEp.method} Request to {currentEp.path}</span>
              </>
            )}
          </button>
        </ConsoleCard>

        {/* Right Column: Live Response Viewer */}
        <ConsoleCard className="lg:col-span-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <ConsoleCardHeader 
              title="Live Server Response" 
              subtitle="Inspect HTTP status code, round-trip latency, and JSON response payload."
              action={
                responseResult && (
                  <button
                    type="button"
                    onClick={handleCopyResponse}
                    className="h-8 px-3 rounded-lg bg-[var(--hx-surface-inset)] hover:bg-[var(--hx-surface-raised)] border border-[var(--hx-border)] text-[12px] font-medium text-[var(--hx-text-secondary)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedResponse ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedResponse ? 'Copied' : 'Copy JSON'}</span>
                  </button>
                )
              }
            />

            {!responseResult && !isLoading && (
              <div className="p-14 rounded-[16px] border border-dashed border-[var(--hx-border-strong)] text-center space-y-2">
                <Terminal className="w-8 h-8 text-[var(--hx-text-dim)] mx-auto" />
                <p className="text-[13px] font-medium text-[var(--hx-text-secondary)]">
                  No request executed yet.
                </p>
                <p className="text-[12px] text-[var(--hx-text-dim)]">
                  Select an endpoint on the left and click &ldquo;Send Request&rdquo; to test live server integration.
                </p>
              </div>
            )}

            {isLoading && (
              <div className="p-14 rounded-[16px] border border-[var(--hx-border)] bg-[var(--hx-surface-inset)] text-center space-y-3">
                <RefreshCw className="w-7 h-7 text-sky-400 animate-spin mx-auto" />
                <p className="text-[13px] font-medium text-[var(--hx-text-primary)]">
                  Calling {currentEp.method} {currentEp.path}...
                </p>
              </div>
            )}

            {responseResult && (
              <div className="space-y-3">
                {/* Status Bar */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="p-3 rounded-[12px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] space-y-0.5">
                    <div className="text-[10px] uppercase font-semibold text-[var(--hx-text-dim)]">Status</div>
                    <div className={`text-[15px] font-bold font-mono ${
                      responseResult.status >= 200 && responseResult.status < 300 
                        ? 'text-emerald-400' 
                        : 'text-rose-400'
                    }`}>
                      {responseResult.status} {responseResult.statusText}
                    </div>
                  </div>

                  <div className="p-3 rounded-[12px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] space-y-0.5">
                    <div className="text-[10px] uppercase font-semibold text-[var(--hx-text-dim)]">Latency</div>
                    <div className="text-[15px] font-bold font-mono text-[var(--hx-text-primary)]">
                      {responseResult.latencyMs} ms
                    </div>
                  </div>

                  <div className="p-3 rounded-[12px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] space-y-0.5">
                    <div className="text-[10px] uppercase font-semibold text-[var(--hx-text-dim)]">Target</div>
                    <div className="text-[13px] font-bold font-mono text-sky-400 truncate">
                      {currentEp.path}
                    </div>
                  </div>
                </div>

                {/* JSON Body Viewer */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--hx-text-dim)]">
                    Response Payload
                  </div>
                  <pre className="p-4 rounded-[14px] bg-[#05060A] border border-white/[0.08] text-[12px] font-mono text-sky-200 overflow-auto max-h-[380px] leading-relaxed">
                    {typeof responseResult.data === 'string'
                      ? responseResult.data
                      : JSON.stringify(responseResult.data, null, 2)}
                  </pre>
                </div>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[var(--hx-border)] text-[12px] text-[var(--hx-text-muted)] flex items-center justify-between">
            <span>Server Route: <strong className="font-mono text-[var(--hx-text-primary)]">server.ts</strong></span>
            <span className="text-emerald-400 font-medium inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Live Proxy Active</span>
            </span>
          </div>
        </ConsoleCard>
      </div>
    </div>
  );
};
