import React, { useEffect, useMemo, useState } from 'react';
import {
  Radio,
  Copy,
  Check,
  Send,
  ShieldCheck,
  Eye,
  Sparkles,
  RefreshCw,
  Terminal,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Layers,
  Clock,
  Lock,
} from 'lucide-react';
import { copyToClipboard } from '../../lib/clipboard';
import { ModuleId, Tenant, UserRole } from '../../types';
import {
  LiveWebhookAlertRecord,
  SAMPLE_WEBHOOK_PAYLOADS,
  WebhookProvider,
  fetchServerLiveWebhookAlerts,
  persistLiveWebhookAlert,
  subscribeLiveWebhookAlerts,
  updateLiveWebhookAlertStatus,
} from '../../lib/liveWebhookAlerts';
import { markPilotMilestone } from '../../lib/pilotActivation';
import { DataSourceBadge } from '../ui/DataSourceBadge';
import { RiskBadge, StatusBadge } from '../ui/SemanticBadges';
import { getAssignedEngineerForNewIncident } from '../../lib/onCallData';
import {
  PlatformBrandGlyph,
  PlatformServiceIconId,
  inferServicePlatformIcon,
} from '../icons/PlatformBrandIcon';
import {
  LIVE_FLOW_OUTPUT_BUCKETS,
  routeLiveWebhookAlertWithEngine,
} from '../../lib/decisionEngine';

interface FailedWebhookAttempt {
  id: string;
  status: number;
  code: string;
  reason: string;
  details?: string;
  payloadSnippet: string;
  timestamp: string;
}

interface LiveWebhookOnboardingPanelProps {
  activeTenant: Tenant;
  userRole: UserRole;
  onNavigateModule?: (moduleId: ModuleId) => void;
}

type ProviderKey = Exclude<WebhookProvider, 'generic'>;

export const LiveWebhookOnboardingPanel: React.FC<LiveWebhookOnboardingPanelProps> = ({
  activeTenant,
  userRole,
  onNavigateModule,
}) => {
  const [selectedProvider, setSelectedProvider] = useState<ProviderKey>('pagerduty');
  const [payloadText, setPayloadText] = useState<string>(() =>
    JSON.stringify(SAMPLE_WEBHOOK_PAYLOADS.pagerduty.payload, null, 2)
  );
  const [slackWebhookUrl, setSlackWebhookUrl] = useState<string>('');
  const [isSending, setIsSending] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<LiveWebhookAlertRecord[]>([]);
  const [failedAttempts, setFailedAttempts] = useState<FailedWebhookAttempt[]>([]);
  const [secretConfigured, setSecretConfigured] = useState<boolean>(false);
  const [isSendingSlackCard, setIsSendingSlackCard] = useState(false);
  const [slackTestResult, setSlackTestResult] = useState<{
    ok: boolean;
    dryRun: boolean;
    detail: string;
    payload?: any;
  } | null>(null);

  const canPromote =
    userRole === 'super_admin' ||
    userRole === 'tenant_admin' ||
    userRole === 'approver' ||
    userRole === 'ops_engineer';

  const webhookUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/api/webhooks/alerts';
    return `${window.location.origin}/api/webhooks/alerts`;
  }, []);

  useEffect(() => {
    const unsub = subscribeLiveWebhookAlerts(activeTenant.id, (list) => {
      setAlerts(list);
    });
    void fetch(`/api/webhooks/alerts?tenantId=${encodeURIComponent(activeTenant.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.secretConfigured === 'boolean') {
          setSecretConfigured(data.secretConfigured);
        }
      })
      .catch(() => {});
    return unsub;
  }, [activeTenant.id]);

  const handleSelectProvider = (provider: ProviderKey) => {
    setSelectedProvider(provider);
    setPayloadText(JSON.stringify(SAMPLE_WEBHOOK_PAYLOADS[provider].payload, null, 2));
    setErrorMessage(null);
  };

  const handleCopy = async (key: string, value: string) => {
    await copyToClipboard(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const curlSnippet = useMemo(() => {
    const compactPayload = JSON.stringify({
      ...SAMPLE_WEBHOOK_PAYLOADS[selectedProvider].payload,
      tenantId: activeTenant.id,
    });
    const secretLine = secretConfigured
      ? ` \\\n  -H "X-Healix-Webhook-Secret: $HEALIX_WEBHOOK_SECRET"`
      : '';
    return `curl -X POST "${webhookUrl}" \\\n  -H "Content-Type: application/json"${secretLine} \\\n  -d '${compactPayload}'`;
  }, [selectedProvider, webhookUrl, activeTenant.id, secretConfigured]);

  const recordFailure = (status: number, code: string, reason: string, rawBody: string, details?: string) => {
    setFailedAttempts((prev) =>
      [
        {
          id: `wh-err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          status,
          code,
          reason,
          details,
          payloadSnippet: rawBody.slice(0, 180),
          timestamp: new Date().toISOString(),
        },
        ...prev,
      ].slice(0, 5)
    );
  };

  const handleSendTestAlert = async (overrideRawBody?: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const rawInput = overrideRawBody ?? payloadText;
    let parsedPayload: Record<string, any>;
    try {
      const candidate = JSON.parse(rawInput);
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
        const msg = 'Malformed webhook payload: expected a JSON object, not an array or primitive.';
        setErrorMessage(msg);
        recordFailure(400, 'INVALID_WEBHOOK_PAYLOAD', msg, rawInput);
        return;
      }
      parsedPayload = candidate;
    } catch {
      const msg = 'Invalid JSON payload. Check quotes and brackets before sending.';
      setErrorMessage(msg);
      recordFailure(400, 'INVALID_JSON_PAYLOAD', msg, rawInput);
      return;
    }

    const trimmedSlack = slackWebhookUrl.trim();
    if (!overrideRawBody && trimmedSlack && !trimmedSlack.startsWith('https://hooks.slack.com/services/')) {
      setErrorMessage('Slack webhook URL must start with https://hooks.slack.com/services/...');
      return;
    }

    setIsSending(true);
    try {
      const bodyToSend = JSON.stringify({
        ...parsedPayload,
        ...(overrideRawBody ? {} : { tenantId: activeTenant.id }),
        ...(!overrideRawBody && trimmedSlack ? { slackWebhookUrl: trimmedSlack } : {}),
      });
      const resp = await fetch('/api/webhooks/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: bodyToSend,
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.alert) {
        const reason = data?.error || `Webhook ingestion failed (HTTP ${resp.status}).`;
        const code = data?.code || `HTTP_${resp.status}`;
        setErrorMessage(reason);
        recordFailure(resp.status, code, reason, rawInput, data?.details);
        return;
      }

      const record: LiveWebhookAlertRecord = data.alert;
      const onCallOwner = getAssignedEngineerForNewIncident(activeTenant.id, record.severity);
      const { enrichedAlert, evaluation } = routeLiveWebhookAlertWithEngine(activeTenant.id, record);
      await persistLiveWebhookAlert(enrichedAlert);
      markPilotMilestone(activeTenant.id, 'webhookIngested');
      if (enrichedAlert.slackDelivery?.ok) {
        markPilotMilestone(activeTenant.id, 'outboundConnected');
      }
      const outcomeLabel =
        LIVE_FLOW_OUTPUT_BUCKETS.find((b) => b.id === evaluation.outcome)?.label || evaluation.outcome;
      setSuccessMessage(
        `Ingested ${enrichedAlert.provider.toUpperCase()} alert — Decision Engine routed to "${outcomeLabel}" (${evaluation.confidencePercent}% confidence vs ${evaluation.matchedPolicy.autoApproveConfidenceThreshold}% threshold; on-call ${onCallOwner.name}). Synced to Live Flow, Incidents & Status Page.`
      );
    } catch (err: any) {
      const reason = err?.message || 'Unable to reach /api/webhooks/alerts.';
      setErrorMessage(reason);
      recordFailure(0, 'NETWORK_ERROR', reason, rawInput);
    } finally {
      setIsSending(false);
    }
  };

  const handleTestMalformedPayload = async () => {
    const badBody = JSON.stringify({});
    await handleSendTestAlert(badBody);
  };

  const handleTestSlackCard = async (dryRun: boolean) => {
    setSlackTestResult(null);
    const trimmedSlack = slackWebhookUrl.trim();
    if (!dryRun && !trimmedSlack.startsWith('https://hooks.slack.com/services/')) {
      setSlackTestResult({
        ok: false,
        dryRun: false,
        detail: 'Paste a valid Slack Incoming Webhook URL starting with https://hooks.slack.com/services/... or use Preview Card.',
      });
      return;
    }

    const latest = alerts[0];
    setIsSendingSlackCard(true);
    try {
      const resp = await fetch('/api/integrations/slack/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dryRun,
          webhookUrl: trimmedSlack,
          tenantName: activeTenant.name,
          title: latest?.title || 'Aurora RDS Connection Pool Saturation (98%)',
          service: latest?.service || 'payments-rds-primary',
          severity: latest?.severity || 'critical',
          provider: latest?.provider || selectedProvider,
          rootCause: latest?.analysis?.rootCause,
          matchedSopTitle: latest?.analysis?.matchedSopTitle,
          confidencePercent: latest?.analysis?.confidencePercent,
          blastRadiusRisk: latest?.analysis?.blastRadiusRisk,
          estimatedMttrSavedMin: latest?.analysis?.estimatedMttrSavedMin,
          proposedActions: latest?.analysis?.proposedActions,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setSlackTestResult({
          ok: false,
          dryRun,
          detail: data?.error || `Slack delivery returned HTTP ${resp.status}`,
          payload: data?.payload,
        });
        return;
      }
      if (data.delivered) {
        markPilotMilestone(activeTenant.id, 'outboundConnected');
      }
      setSlackTestResult({
        ok: true,
        dryRun: Boolean(data.dryRun),
        detail: data.detail || 'Slack Block Kit card validated.',
        payload: data.payload,
      });
    } catch (err: any) {
      setSlackTestResult({
        ok: false,
        dryRun,
        detail: err?.message || 'Unable to reach /api/integrations/slack/notify.',
      });
    } finally {
      setIsSendingSlackCard(false);
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      const list = await fetchServerLiveWebhookAlerts(activeTenant.id);
      setAlerts(list);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handlePromote = async (id: string, nextStatus: 'promoted' | 'dismissed') => {
    await updateLiveWebhookAlertStatus(id, nextStatus, activeTenant.id);
  };

  const totalMttrSaved = alerts.reduce((sum, a) => sum + (a.analysis?.estimatedMttrSavedMin || 0), 0);

  return (
    <div id="live-webhook-onboarding-panel" className="space-y-5">
      {/* Top 3-step zero-risk Shadow Mode onboarding strip */}
      <div className="rounded-xl bg-[#07080D] border border-white/[0.09] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/[0.07] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <span className="font-medium text-emerald-400">Read-Only Shadow Mode Active</span>
              <span className="text-zinc-600">·</span>
              <span>Zero production write access required</span>
            </div>
            <h2 className="text-lg font-semibold text-white tracking-tight">
              Connect Live Alerts in 5 Minutes
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
              Point PagerDuty, Prometheus Alertmanager, Datadog, AWS CloudWatch, or on-premises Zabbix &amp; VMware vCenter at your live Healix webhook. Healix diagnoses root cause, matches your SOPs, and quantifies MTTR savings before you ever enable remediation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="px-3 py-2 rounded-lg bg-[#0D0E14] border border-white/[0.08] text-xs">
              <div className="text-zinc-500">Live Alerts Analyzed</div>
              <div className="font-mono font-semibold text-white tabular-nums mt-0.5">{alerts.length}</div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-[#0D0E14] border border-white/[0.08] text-xs">
              <div className="text-zinc-500">Est. MTTR Saved</div>
              <div className="font-mono font-semibold text-emerald-400 tabular-nums mt-0.5">
                {totalMttrSaved} min
              </div>
            </div>
          </div>
        </div>

        {/* Live Endpoint URL Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          <div className="lg:col-span-8 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#0D0E14] border border-white/[0.1] font-mono text-xs text-zinc-200 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold shrink-0">
                POST
              </span>
              <span className="truncate select-all">{webhookUrl}</span>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy('url', webhookUrl)}
              className="px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              {copiedKey === 'url' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'url' ? 'Copied' : 'Copy URL'}</span>
            </button>
          </div>

          <div className="lg:col-span-4 flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[#0D0E14] border border-white/[0.08] text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Lock className={`w-3.5 h-3.5 shrink-0 ${secretConfigured ? 'text-emerald-400' : 'text-amber-400'}`} />
              <span className="text-zinc-300 truncate">
                {secretConfigured ? 'Webhook secret enforced' : 'Preview open (set HEALIX_WEBHOOK_SECRET)'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Live Ingestion Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Provider payload tester + curl snippet */}
        <div className="xl:col-span-6 rounded-xl bg-[#07080D] border border-white/[0.09] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-white">Send Live Webhook Alert</h3>
            </div>
            <span className="text-[11px] font-mono text-zinc-400">Real backend + Gemini</span>
          </div>

          {/* Provider selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(Object.keys(SAMPLE_WEBHOOK_PAYLOADS) as ProviderKey[]).map((key) => {
              const active = selectedProvider === key;
              return (
                <button
                  key={key}
                  id={`webhook-preset-${key}`}
                  type="button"
                  onClick={() => handleSelectProvider(key)}
                  className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-white/[0.1] text-white border border-sky-400/40'
                      : 'bg-[#0D0E14] text-zinc-400 hover:text-white border border-white/[0.07]'
                  }`}
                >
                  <PlatformBrandGlyph id={key as PlatformServiceIconId} className="w-3.5 h-3.5 shrink-0" />
                  <span>{SAMPLE_WEBHOOK_PAYLOADS[key].label}</span>
                </button>
              );
            })}
          </div>

          <p className="text-xs text-zinc-400">
            {SAMPLE_WEBHOOK_PAYLOADS[selectedProvider].description}
          </p>

          {/* Editable JSON payload */}
          <div className="space-y-1.5">
            <label htmlFor="live-webhook-json-input" className="text-[11px] font-medium text-zinc-400">
              Incoming JSON Payload (editable)
            </label>
            <textarea
              id="live-webhook-json-input"
              rows={9}
              value={payloadText}
              onChange={(e) => setPayloadText(e.target.value)}
              className="w-full rounded-lg bg-[#0D0E14] border border-white/[0.1] focus:border-sky-400/60 p-3 font-mono text-[11px] leading-relaxed text-zinc-200 outline-none resize-y"
            />
          </div>

          {/* Optional Slack #healix-shadow webhook + Live Block Kit Tester */}
          <div className="space-y-2 p-3.5 rounded-xl bg-[#0D0E14] border border-white/[0.08]">
            <label htmlFor="live-webhook-slack-input" className="text-[11px] font-medium text-zinc-300 flex items-center justify-between gap-2">
              <span>Live Slack ChatOps Delivery (#healix-shadow)</span>
              <span className="font-mono text-zinc-500">hooks.slack.com only</span>
            </label>
            <input
              id="live-webhook-slack-input"
              type="url"
              value={slackWebhookUrl}
              onChange={(e) => setSlackWebhookUrl(e.target.value)}
              placeholder="https://hooks.slack.com/services/T00000/B00000/XXXXXXXX"
              className="w-full h-9 rounded-lg bg-[#07080D] border border-white/[0.1] focus:border-sky-400/60 px-3 text-xs text-zinc-200 placeholder-zinc-600 outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-zinc-500">
                Posts formatted Block Kit RCA + SOP approval cards directly to your channel.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  id="btn-preview-slack-card"
                  disabled={isSendingSlackCard}
                  onClick={() => void handleTestSlackCard(true)}
                  className="h-7 px-2.5 rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-[11px] text-zinc-200 cursor-pointer disabled:opacity-50"
                >
                  Preview Card
                </button>
                <button
                  type="button"
                  id="btn-send-slack-card"
                  disabled={isSendingSlackCard || !slackWebhookUrl.trim()}
                  onClick={() => void handleTestSlackCard(false)}
                  className="h-7 px-2.5 rounded-md bg-[#006CFF] hover:bg-[#2563EB] disabled:opacity-40 text-white text-[11px] font-medium cursor-pointer"
                >
                  {isSendingSlackCard ? 'Sending…' : 'Send to Slack'}
                </button>
              </div>
            </div>

            {slackTestResult && (
              <div
                className={`mt-2 p-2.5 rounded-lg border text-[11px] space-y-1.5 ${
                  slackTestResult.ok
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                }`}
              >
                <div className="font-medium">{slackTestResult.detail}</div>
                {slackTestResult.payload && (
                  <pre className="p-2 rounded bg-[#05060A] border border-white/[0.07] text-[10px] font-mono text-zinc-300 overflow-x-auto max-h-36">
                    {JSON.stringify(slackTestResult.payload, null, 2)}
                  </pre>
                )}
              </div>
            )}
          </div>

          {errorMessage && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopy('curl', curlSnippet)}
                className="h-9 px-3 rounded-lg bg-[#0D0E14] hover:bg-white/[0.06] border border-white/[0.1] text-xs font-medium text-zinc-300 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedKey === 'curl' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'curl' ? 'Copied cURL' : 'Copy cURL'}</span>
              </button>
              <button
                type="button"
                id="btn-test-malformed-webhook"
                disabled={isSending}
                onClick={() => void handleTestMalformedPayload()}
                className="h-9 px-3 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-medium text-rose-300 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Test Malformed</span>
              </button>
            </div>

            <button
              type="button"
              id="btn-send-live-webhook-alert"
              onClick={() => void handleSendTestAlert()}
              disabled={isSending}
              className="h-9 px-4 rounded-lg bg-[#006CFF] hover:bg-[#1E7BFF] text-white text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSending ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Analyzing in Shadow Mode…</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Real Test Alert</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right: Live Shadow Mode Feed */}
        <div className="xl:col-span-6 rounded-xl bg-[#07080D] border border-white/[0.09] p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-white">Live Shadow Mode Feed</h3>
                <span className="text-xs font-mono text-zinc-400 tabular-nums">({alerts.length})</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleRefresh()}
                  disabled={isRefreshing}
                  className="h-8 px-2.5 rounded-lg bg-[#0D0E14] hover:bg-white/[0.06] border border-white/[0.1] text-xs text-zinc-300 flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                  <span>Sync</span>
                </button>
                {onNavigateModule && (
                  <button
                    type="button"
                    onClick={() => onNavigateModule('correlation')}
                    className="h-8 px-2.5 rounded-lg bg-[#0D0E14] hover:bg-white/[0.06] border border-white/[0.1] text-xs text-sky-400 flex items-center gap-1 cursor-pointer"
                  >
                    <span>Incidents</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {failedAttempts.length > 0 && (
              <div id="live-webhook-error-feed" className="space-y-2.5" role="alert">
                {failedAttempts.map((fail) => (
                  <div
                    key={fail.id}
                    className="rounded-xl bg-rose-500/10 border border-rose-500/35 p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-rose-300">
                        <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                        <span>Webhook Rejected ({fail.status ? `HTTP ${fail.status}` : 'Network'})</span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/30">
                          {fail.code}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFailedAttempts((prev) => prev.filter((item) => item.id !== fail.id))}
                        className="text-[11px] text-rose-300/80 hover:text-white cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                    <p className="text-xs text-rose-200 leading-relaxed">{fail.reason}</p>
                    {fail.details && <p className="text-[11px] text-rose-300/85">{fail.details}</p>}
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-rose-300/75 pt-1 border-t border-rose-500/20">
                      <span className="truncate">Payload: {fail.payloadSnippet || '(empty)'}</span>
                      <span className="shrink-0">{new Date(fail.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {alerts.length === 0 ? (
              <div className="rounded-xl bg-[#0D0E14] border border-dashed border-white/[0.12] p-8 text-center space-y-2.5">
                <Eye className="w-6 h-6 text-zinc-500 mx-auto" />
                <p className="text-sm font-medium text-zinc-200">Waiting for your first live alert</p>
                <p className="text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">
                  Click <strong className="text-white">Send Real Test Alert</strong> on the left or paste the cURL snippet into your terminal to watch Healix correlate root cause and match an SOP in real time.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                {alerts.map((alert) => (
                    <div
                      key={alert.id}
                      className="rounded-xl bg-[#0D0E14] border border-white/[0.09] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                            <DataSourceBadge source="live" compact />
                            <span className="inline-flex items-center gap-1 uppercase text-sky-400 font-semibold">
                              <PlatformBrandGlyph
                                id={
                                  (alert.provider === 'generic'
                                    ? 'generic_service'
                                    : alert.provider) as PlatformServiceIconId
                                }
                                className="w-3.5 h-3.5"
                              />
                              <span>{alert.provider}</span>
                            </span>
                            <span className="text-zinc-600">·</span>
                            <span className="inline-flex items-center gap-1 text-zinc-300">
                              <PlatformBrandGlyph
                                id={inferServicePlatformIcon(alert.service)}
                                className="w-3.5 h-3.5"
                              />
                              <span>{alert.service}</span>
                            </span>
                            <RiskBadge risk={alert.analysis.blastRadiusRisk} />
                          </div>
                          <h4 className="text-sm font-semibold text-white leading-snug">{alert.title}</h4>
                        </div>
                        <StatusBadge
                          status={
                            alert.status === 'promoted'
                              ? 'succeeded'
                              : alert.status === 'dismissed'
                              ? 'dismissed'
                              : 'shadow_mode'
                          }
                          label={
                            alert.decisionRouting?.outcome === 'auto_approved'
                              ? 'Auto-Approved'
                              : alert.decisionRouting?.outcome === 'escalated'
                              ? 'Escalated'
                              : alert.decisionRouting?.outcome === 'pending_approval'
                              ? 'Pending Approval'
                              : alert.status === 'promoted'
                              ? 'Promoted'
                              : alert.status === 'dismissed'
                              ? 'Dismissed'
                              : 'Shadow Mode'
                          }
                        />
                      </div>

                      {alert.decisionRouting?.reason && (
                        <div className="text-[11px] text-sky-300/90 bg-sky-500/10 border border-sky-500/20 rounded-lg px-2.5 py-1.5">
                          Decision Engine: {alert.decisionRouting.reason}
                        </div>
                      )}

                      <p className="text-xs text-zinc-300 leading-relaxed">{alert.analysis.rootCause}</p>

                      <div className="p-2.5 rounded-lg bg-[#07080D] border border-white/[0.07] space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-sky-300 flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{alert.analysis.matchedSopTitle}</span>
                          </span>
                          <span className="font-mono text-emerald-400">
                            {alert.analysis.confidencePercent}% · saves ~{alert.analysis.estimatedMttrSavedMin}m
                          </span>
                        </div>
                        <ul className="space-y-1 text-[11px] text-zinc-400 pl-4 list-disc">
                          {alert.analysis.proposedActions.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ul>
                      </div>

                      {alert.slackDelivery && (
                        <div className="text-[11px] font-mono text-zinc-400 flex items-center gap-1.5">
                          <ExternalLink className="w-3 h-3 text-sky-400" />
                          <span>Slack: {alert.slackDelivery.detail}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
                        <span className="text-[11px] font-mono text-zinc-500 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(alert.receivedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                          <span>· {alert.analysis.source === 'gemini' ? alert.analysis.model : 'fast-triage'}</span>
                        </span>

                        {canPromote && alert.status === 'shadow_analyzed' && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handlePromote(alert.id, 'dismissed')}
                              className="px-2.5 py-1 rounded-md text-[11px] text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                            >
                              Dismiss
                            </button>
                            <button
                              type="button"
                              onClick={() => void handlePromote(alert.id, 'promoted')}
                              className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 flex items-center gap-1 cursor-pointer"
                            >
                              <ShieldCheck className="w-3 h-3" />
                              <span>Approve for Remediation</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-white/[0.07] flex items-center justify-between text-[11px] text-zinc-500">
            <span className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-sky-400" />
              <span>Persists automatically to Incidents, Correlation &amp; Audit Ledger</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
