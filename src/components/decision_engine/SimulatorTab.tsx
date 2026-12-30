import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FlaskConical,
  History,
  Play,
  ShieldAlert,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { IncidentSeverity } from '../../types';
import {
  DecisionEscalationOverride,
  DecisionOutputBucket,
  DecisionPolicy,
  DecisionRiskCeiling,
  DecisionSignalItem,
  ESCALATION_OVERRIDE_LABELS,
  LIVE_FLOW_INPUT_SOURCES,
  LIVE_FLOW_OUTPUT_BUCKETS,
  LiveFlowInputSource,
  SimulationOutcomeSnapshot,
  SimulationRunRecord,
  clearSimulationHistory,
  findMatchingDecisionPolicy,
  runIsolatedReplaySimulation,
  runIsolatedSyntheticSimulation,
} from '../../lib/decisionEngine';
import { loadPersistedSOPs } from '../../lib/sopVersioning';
import { INITIAL_STRUCTURED_SOPS } from '../../lib/sopAndSkillsData';
import { RiskBadge } from '../ui/SemanticBadges';
import { PlatformBrandGlyph, PlatformBrandIcon, inferServicePlatformIcon } from '../icons/PlatformBrandIcon';

interface SimulatorTabProps {
  tenantId: string;
  signals: DecisionSignalItem[];
  policies: DecisionPolicy[];
  history: SimulationRunRecord[];
  onHistoryChanged: () => void;
}

function getBucketMeta(bucket: DecisionOutputBucket) {
  return (
    LIVE_FLOW_OUTPUT_BUCKETS.find((b) => b.id === bucket) || {
      id: bucket,
      label: bucket,
      shortLabel: bucket,
      subtitle: '',
      tone: 'neutral' as const,
    }
  );
}

const BUCKET_TEXT_CLASS: Record<DecisionOutputBucket, string> = {
  auto_approved: 'text-[var(--hx-success)]',
  pending_approval: 'text-[var(--hx-warning)]',
  escalated: 'text-[var(--hx-critical)]',
  dismissed: 'text-[var(--hx-text-muted)]',
};

const OutcomeCard: React.FC<{
  heading: string;
  snapshot: SimulationOutcomeSnapshot;
  highlightChanged?: boolean;
}> = ({ heading, snapshot, highlightChanged }) => {
  const meta = getBucketMeta(snapshot.bucket);
  return (
    <div
      className={`rounded-[16px] p-4 border space-y-3 ${
        highlightChanged
          ? 'bg-[var(--hx-surface-raised)] border-[var(--border-brand)]'
          : 'bg-[var(--hx-surface-inset)] border-[var(--hx-border)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--hx-border)] pb-2.5">
        <span className="text-xs font-semibold text-[var(--hx-text-muted)]">{heading}</span>
        <span className={`text-xs font-bold ${BUCKET_TEXT_CLASS[snapshot.bucket]}`}>
          {meta.label}
        </span>
      </div>

      <div className="space-y-1.5 text-xs">
        <div className="font-semibold text-[var(--hx-text-primary)]">{snapshot.sopTitle}</div>
        <p className="text-[var(--hx-text-muted)] leading-relaxed">{snapshot.reason}</p>
      </div>

      <div className="grid grid-cols-3 gap-2 pt-1 text-xs font-mono tabular-nums">
        <div className="p-2 rounded-lg bg-[var(--hx-surface)] border border-[var(--hx-border)]">
          <div className="text-[10px] text-[var(--hx-text-dim)]">Confidence</div>
          <div className="font-semibold text-[var(--hx-accent-primary)]">{snapshot.confidence}%</div>
        </div>
        <div className="p-2 rounded-lg bg-[var(--hx-surface)] border border-[var(--hx-border)]">
          <div className="text-[10px] text-[var(--hx-text-dim)]">Risk</div>
          <div className="mt-0.5">
            <RiskBadge risk={snapshot.risk} />
          </div>
        </div>
        <div className="p-2 rounded-lg bg-[var(--hx-surface)] border border-[var(--hx-border)]">
          <div className="text-[10px] text-[var(--hx-text-dim)]">Route Target</div>
          <div className="font-semibold text-[var(--hx-text-primary)] truncate" title={snapshot.escalationTarget}>
            {snapshot.escalationTarget}
          </div>
        </div>
      </div>

      <div className="space-y-1.5 pt-2 border-t border-[var(--hx-border)]">
        <div className="text-[11px] font-medium text-[var(--hx-text-muted)]">Policy Gate Trace</div>
        {snapshot.gateSteps.map((step, i) => (
          <div key={i} className="flex items-start gap-2 text-[11px]">
            {step.passed ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--hx-success)] shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-3.5 h-3.5 text-[var(--hx-critical)] shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <span className="font-medium text-[var(--hx-text-primary)]">{step.gate}: </span>
              <span className="text-[var(--hx-text-muted)]">{step.detail}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const SimulatorTab: React.FC<SimulatorTabProps> = ({
  tenantId,
  signals,
  policies,
  history,
  onHistoryChanged,
}) => {
  const [mode, setMode] = useState<'replay' | 'synthetic'>('replay');
  const [activeResult, setActiveResult] = useState<SimulationRunRecord | null>(
    () => history[0] || null
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  // Replay State
  const [selectedSignalId, setSelectedSignalId] = useState<string>(() => signals[0]?.id || '');
  const selectedSignal = useMemo(
    () => signals.find((s) => s.id === selectedSignalId) || signals[0],
    [signals, selectedSignalId]
  );

  const matchedReplayPolicy = useMemo(() => {
    if (!selectedSignal) return policies[0];
    return findMatchingDecisionPolicy(policies, {
      sopId: selectedSignal.matchedSopId,
      sopTitle: selectedSignal.matchedSopTitle,
      title: selectedSignal.title,
      service: selectedSignal.service,
      layer: selectedSignal.layer,
    });
  }, [policies, selectedSignal]);

  const [replayThreshold, setReplayThreshold] = useState<number>(
    matchedReplayPolicy?.autoApproveConfidenceThreshold ?? 85
  );
  const [replayRiskCeiling, setReplayRiskCeiling] = useState<DecisionRiskCeiling>(
    matchedReplayPolicy?.riskCeiling ?? 'medium'
  );
  const [replayEscalation, setReplayEscalation] = useState<DecisionEscalationOverride>(
    matchedReplayPolicy?.escalationPathOverride ?? 'approver_queue'
  );
  const [replaySopVersion, setReplaySopVersion] = useState<string>('Current Active Policy');

  useEffect(() => {
    if (!selectedSignalId && signals.length > 0) {
      setSelectedSignalId(signals[0].id);
    }
  }, [signals, selectedSignalId]);

  useEffect(() => {
    if (matchedReplayPolicy) {
      setReplayThreshold(matchedReplayPolicy.autoApproveConfidenceThreshold);
      setReplayRiskCeiling(matchedReplayPolicy.riskCeiling);
      setReplayEscalation(matchedReplayPolicy.escalationPathOverride);
    }
  }, [matchedReplayPolicy?.id]);

  const sopVersionOptions = useMemo(() => {
    const sops = loadPersistedSOPs(tenantId) || INITIAL_STRUCTURED_SOPS;
    const matched = selectedSignal
      ? sops.find(
          (s) =>
            s.id === selectedSignal.matchedSopId ||
            s.title.toLowerCase() === selectedSignal.matchedSopTitle.toLowerCase()
        )
      : undefined;
    const base = ['Current Active Policy', 'Draft vNext (Dry-Run)'];
    if (matched?.versionHistory?.length) {
      return [
        'Current Active Policy',
        ...matched.versionHistory.map((v) => `${v.version} (${v.author})`),
      ];
    }
    return base;
  }, [tenantId, selectedSignal]);

  // Synthetic Alert State
  const [synProvider, setSynProvider] = useState<LiveFlowInputSource>('pagerduty');
  const [synService, setSynService] = useState('payments-prod-rds');
  const [synSeverity, setSynSeverity] = useState<IncidentSeverity>('critical');
  const [synSummary, setSynSummary] = useState(
    'Aurora PostgreSQL connection pool > 96% saturation with 22 idle-in-transaction locks stalling checkout API'
  );
  const [synUseCustomThresholds, setSynUseCustomThresholds] = useState(false);
  const [synThreshold, setSynThreshold] = useState(85);
  const [synRiskCeiling, setSynRiskCeiling] = useState<DecisionRiskCeiling>('medium');

  const handleRunReplay = () => {
    setValidationError(null);
    if (!selectedSignal) {
      setValidationError('Select an incident signal from the dropdown before running a replay.');
      return;
    }
    if (!Number.isFinite(replayThreshold) || replayThreshold < 0 || replayThreshold > 100) {
      setValidationError('Simulation confidence threshold must be between 0% and 100%.');
      return;
    }
    const record = runIsolatedReplaySimulation({
      tenantId,
      signal: selectedSignal,
      overrideThreshold: Math.round(replayThreshold),
      overrideRiskCeiling: replayRiskCeiling,
      overrideEscalation: replayEscalation,
      sopVersionLabel: replaySopVersion,
    });
    setActiveResult(record);
    onHistoryChanged();
  };

  const handleRunSynthetic = () => {
    setValidationError(null);
    if (!synService.trim() || !synSummary.trim()) {
      setValidationError('Both target service name and alert metric/summary are required.');
      return;
    }
    const record = runIsolatedSyntheticSimulation({
      tenantId,
      service: synService.trim(),
      summary: synSummary.trim(),
      severity: synSeverity,
      sourceProvider: synProvider,
      ...(synUseCustomThresholds
        ? { overrideThreshold: synThreshold, overrideRiskCeiling: synRiskCeiling }
        : {}),
    });
    setActiveResult(record);
    onHistoryChanged();
  };

  const handleClearHistory = () => {
    clearSimulationHistory(tenantId);
    setActiveResult(null);
    onHistoryChanged();
  };

  return (
    <div
      id="decision-simulator-workspace"
      className="rounded-[22px] border-2 border-dashed border-[var(--status-warning-border)] bg-[var(--hx-surface)]/70 p-5 space-y-5"
    >
      {/* Persistent Sandbox Isolation Banner */}
      <div
        id="simulator-isolation-banner"
        className="rounded-[14px] bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
      >
        <div className="flex items-center gap-2.5 text-xs font-semibold text-[var(--hx-warning)]">
          <FlaskConical className="w-4 h-4 shrink-0" />
          <span>SIMULATION MODE — no real action taken</span>
        </div>
        <span className="text-xs text-[var(--hx-text-secondary)]">
          Strictly isolated sandbox · zero writes to Incidents, Remediations, or Governance Audit Ledger
        </span>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]">
          <button
            id="sim-mode-replay"
            type="button"
            onClick={() => {
              setMode('replay');
              setValidationError(null);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'replay'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)]'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            Replay Past Incident
          </button>
          <button
            id="sim-mode-synthetic"
            type="button"
            onClick={() => {
              setMode('synthetic');
              setValidationError(null);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'synthetic'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)]'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            Build Synthetic Alert
          </button>
        </div>

        <span className="text-xs font-mono tabular-nums text-[var(--hx-text-dim)]">
          {history.length} isolated dry-run{history.length === 1 ? '' : 's'} saved
        </span>
      </div>

      {validationError && (
        <div
          id="simulator-validation-error"
          role="alert"
          className="p-3 rounded-xl bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] text-xs text-[var(--hx-critical)] flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Main Split: Left Configurator / Right Outcome & History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Dry-Run Controls */}
        <div className="xl:col-span-5 rounded-[18px] bg-[var(--hx-surface)] border border-dashed border-[var(--hx-border-strong)] p-5 space-y-4">
          {mode === 'replay' ? (
            <>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[var(--hx-text-primary)]">
                  Replay Real Historical Incident
                </h3>
                <p className="text-xs text-[var(--hx-text-muted)]">
                  Test how modified thresholds, risk ceilings, or SOP revisions alter a past decision without touching production history.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="sim-replay-incident-select"
                  className="flex items-center gap-1.5 text-xs font-medium text-[var(--hx-text-secondary)]"
                >
                  {selectedSignal && (
                    <PlatformBrandGlyph id={selectedSignal.sourceProvider} className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>Select Past Incident</span>
                </label>
                <select
                  id="sim-replay-incident-select"
                  value={selectedSignal?.id || ''}
                  onChange={(e) => setSelectedSignalId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs text-[var(--hx-text-primary)] outline-none"
                >
                  {signals.length === 0 ? (
                    <option value="">No historical signals in selected window</option>
                  ) : (
                    signals.map((sig) => (
                      <option key={sig.id} value={sig.id}>
                        [{sig.sourceLabel}] {sig.title.slice(0, 62)} ({sig.confidencePercent}%)
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="sim-replay-threshold"
                    className="font-medium text-[var(--hx-text-secondary)]"
                  >
                    What-If Confidence Threshold
                  </label>
                  <span className="font-mono font-bold tabular-nums text-[var(--hx-warning)]">
                    {replayThreshold}%
                  </span>
                </div>
                <input
                  id="sim-replay-threshold"
                  type="range"
                  min={0}
                  max={100}
                  value={replayThreshold}
                  onChange={(e) => setReplayThreshold(Number(e.target.value))}
                  className="w-full accent-[#F59E0B] cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="sim-replay-risk"
                    className="block text-xs font-medium text-[var(--hx-text-secondary)]"
                  >
                    What-If Risk Ceiling
                  </label>
                  <select
                    id="sim-replay-risk"
                    value={replayRiskCeiling}
                    onChange={(e) => setReplayRiskCeiling(e.target.value as DecisionRiskCeiling)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs text-[var(--hx-text-primary)] outline-none"
                  >
                    <option value="low">Low risk only</option>
                    <option value="medium">Low + Medium risk</option>
                    <option value="high">Low + Medium + High</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="sim-replay-version"
                    className="block text-xs font-medium text-[var(--hx-text-secondary)]"
                  >
                    SOP Revision
                  </label>
                  <select
                    id="sim-replay-version"
                    value={replaySopVersion}
                    onChange={(e) => setReplaySopVersion(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs text-[var(--hx-text-primary)] outline-none"
                  >
                    {sopVersionOptions.map((ver) => (
                      <option key={ver} value={ver}>
                        {ver}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="sim-replay-escalation"
                  className="block text-xs font-medium text-[var(--hx-text-secondary)]"
                >
                  Escalation Path Override
                </label>
                <select
                  id="sim-replay-escalation"
                  value={replayEscalation}
                  onChange={(e) => setReplayEscalation(e.target.value as DecisionEscalationOverride)}
                  className="w-full h-9 px-3 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs text-[var(--hx-text-primary)] outline-none"
                >
                  {(Object.keys(ESCALATION_OVERRIDE_LABELS) as DecisionEscalationOverride[]).map((k) => (
                    <option key={k} value={k}>
                      {ESCALATION_OVERRIDE_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>

              <button
                id="btn-run-replay-sim"
                type="button"
                onClick={handleRunReplay}
                disabled={signals.length === 0}
                className="w-full h-10 px-4 rounded-xl bg-[var(--hx-accent-secondary)] hover:opacity-90 disabled:opacity-40 text-[#0A1020] text-xs font-bold inline-flex items-center justify-center gap-2 transition-opacity cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Run Replay Simulation</span>
              </button>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[var(--hx-text-primary)]">
                  Synthetic Alert Dry-Run Builder
                </h3>
                <p className="text-xs text-[var(--hx-text-muted)]">
                  Construct a hypothetical alert payload to verify which SOP and output queue Healix routes it to right now.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="sim-synthetic-provider"
                    className="flex items-center gap-1.5 text-xs font-medium text-[var(--hx-text-secondary)]"
                  >
                    <PlatformBrandGlyph id={synProvider} className="w-3.5 h-3.5 shrink-0" />
                    <span>Alert Source</span>
                  </label>
                  <select
                    id="sim-synthetic-provider"
                    value={synProvider}
                    onChange={(e) => setSynProvider(e.target.value as LiveFlowInputSource)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs text-[var(--hx-text-primary)] outline-none"
                  >
                    {LIVE_FLOW_INPUT_SOURCES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="sim-synthetic-severity"
                    className="block text-xs font-medium text-[var(--hx-text-secondary)]"
                  >
                    Severity
                  </label>
                  <select
                    id="sim-synthetic-severity"
                    value={synSeverity}
                    onChange={(e) => setSynSeverity(e.target.value as IncidentSeverity)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs text-[var(--hx-text-primary)] outline-none"
                  >
                    <option value="disaster">Disaster</option>
                    <option value="critical">Critical</option>
                    <option value="warning">Warning</option>
                    <option value="info">Info</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="sim-synthetic-service"
                  className="block text-xs font-medium text-[var(--hx-text-secondary)]"
                >
                  Target Service / Cluster
                </label>
                <input
                  id="sim-synthetic-service"
                  type="text"
                  value={synService}
                  onChange={(e) => setSynService(e.target.value)}
                  placeholder="e.g. payments-prod-rds"
                  className="w-full h-9 px-3 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs text-[var(--hx-text-primary)] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="sim-synthetic-summary"
                  className="block text-xs font-medium text-[var(--hx-text-secondary)]"
                >
                  Metric / Alert Summary
                </label>
                <textarea
                  id="sim-synthetic-summary"
                  rows={3}
                  value={synSummary}
                  onChange={(e) => setSynSummary(e.target.value)}
                  placeholder="Describe the synthetic anomaly, metric threshold crossed, or error pattern..."
                  className="w-full p-3 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-xs text-[var(--hx-text-primary)] outline-none resize-y"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--hx-text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={synUseCustomThresholds}
                  onChange={(e) => setSynUseCustomThresholds(e.target.checked)}
                  className="accent-[#F59E0B]"
                />
                <span>Override policy threshold &amp; risk ceiling for this dry-run</span>
              </label>

              {synUseCustomThresholds && (
                <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]">
                  <div className="space-y-1">
                    <label className="block text-[11px] text-[var(--hx-text-muted)]">
                      Threshold ({synThreshold}%)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={synThreshold}
                      onChange={(e) => setSynThreshold(Number(e.target.value))}
                      className="w-full accent-[#F59E0B]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] text-[var(--hx-text-muted)]">Risk Ceiling</label>
                    <select
                      value={synRiskCeiling}
                      onChange={(e) => setSynRiskCeiling(e.target.value as DecisionRiskCeiling)}
                      className="w-full h-8 px-2 rounded-lg bg-[var(--hx-surface)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-primary)]"
                    >
                      <option value="low">Low only</option>
                      <option value="medium">Low + Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                </div>
              )}

              <button
                id="btn-run-synthetic-sim"
                type="button"
                onClick={handleRunSynthetic}
                className="w-full h-10 px-4 rounded-xl bg-[var(--hx-accent-secondary)] hover:opacity-90 text-[#0A1020] text-xs font-bold inline-flex items-center justify-center gap-2 transition-opacity cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Run Synthetic Dry-Run</span>
              </button>
            </>
          )}
        </div>

        {/* Right: Side-by-Side Comparison & History */}
        <div className="xl:col-span-7 space-y-4">
          {!activeResult ? (
            <div className="rounded-[18px] bg-[var(--hx-surface)] border border-dashed border-[var(--hx-border-strong)] p-10 text-center space-y-2">
              <FlaskConical className="w-7 h-7 text-[var(--hx-warning)] mx-auto" />
              <div className="text-sm font-semibold text-[var(--hx-text-primary)]">
                Ready for Dry-Run Verification
              </div>
              <p className="text-xs text-[var(--hx-text-muted)] max-w-md mx-auto">
                Run a Replay or Synthetic simulation on the left to inspect policy gates side-by-side without affecting production state.
              </p>
            </div>
          ) : (
            <div
              id="sim-comparison-result"
              className="rounded-[18px] bg-[var(--hx-surface)] border border-dashed border-[var(--hx-border-strong)] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hx-border)] pb-3">
                <div className="flex items-start gap-3 min-w-0">
                  <PlatformBrandIcon
                    id={inferServicePlatformIcon(activeResult.scenarioTitle)}
                    size="sm"
                    className="mt-0.5"
                  />
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[var(--hx-warning)]">{activeResult.id}</span>
                      <span className="text-[var(--hx-text-dim)]" aria-hidden="true">·</span>
                      <span className="text-[var(--hx-text-muted)]">
                        {activeResult.mode === 'replay' ? 'Historical Replay' : 'Synthetic Dry-Run'}
                      </span>
                      <span className="text-[var(--hx-text-dim)]" aria-hidden="true">·</span>
                      <span className="font-mono text-[var(--hx-text-muted)]">{activeResult.sopVersionLabel}</span>
                    </div>
                    <h4 className="text-sm font-semibold text-[var(--hx-text-primary)] truncate">
                      {activeResult.scenarioTitle}
                    </h4>
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    activeResult.changed ? 'text-[var(--hx-accent-primary)]' : 'text-[var(--hx-text-muted)]'
                  }`}
                >
                  {activeResult.mode === 'replay'
                    ? activeResult.changed
                      ? 'Outcome Shifted'
                      : 'Outcome Unchanged'
                    : 'Dry-Run Complete'}
                </span>
              </div>

              <div className="px-3.5 py-2.5 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-secondary)] flex items-center gap-2">
                <ArrowRight className="w-3.5 h-3.5 text-[var(--hx-warning)] shrink-0" />
                <span>{activeResult.diffSummary}</span>
              </div>

              <div
                className={`grid gap-4 ${
                  activeResult.baselineOutcome ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {activeResult.baselineOutcome && (
                  <OutcomeCard
                    heading="Original Production Outcome"
                    snapshot={activeResult.baselineOutcome}
                  />
                )}
                <OutcomeCard
                  heading="Simulated Outcome"
                  snapshot={activeResult.simulatedOutcome}
                  highlightChanged={activeResult.changed}
                />
              </div>
            </div>
          )}

          {/* Isolated Simulation History */}
          <div
            id="sim-history-list"
            className="rounded-[18px] bg-[var(--hx-surface)] border border-[var(--hx-border)] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--hx-text-primary)]">
                <History className="w-3.5 h-3.5 text-[var(--hx-warning)]" />
                <span>Simulation History (Sandbox Only)</span>
              </div>
              {history.length > 0 && (
                <button
                  type="button"
                  id="btn-clear-sim-history"
                  onClick={handleClearHistory}
                  className="text-xs text-[var(--hx-text-muted)] hover:text-[var(--hx-critical)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <div className="py-4 text-center text-xs text-[var(--hx-text-dim)]">
                No past simulation runs yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {history.map((run) => {
                  const isCurrent = activeResult?.id === run.id;
                  return (
                    <button
                      key={run.id}
                      type="button"
                      onClick={() => setActiveResult(run)}
                      className={`w-full text-left p-3 rounded-xl border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                        isCurrent
                          ? 'bg-[var(--hx-surface-raised)] border-[var(--border-brand)]'
                          : 'bg-[var(--hx-surface-inset)] border-[var(--hx-border)] hover:border-[var(--hx-border-strong)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[11px] font-mono">
                          <span className="font-semibold text-[var(--hx-warning)]">{run.id}</span>
                          <span className="text-[var(--hx-text-dim)]">·</span>
                          <span className="text-[var(--hx-text-muted)] uppercase">{run.mode}</span>
                          <span className="text-[var(--hx-text-dim)]">·</span>
                          <span className="text-[var(--hx-text-muted)]">{run.service}</span>
                        </div>
                        <div className="text-xs font-medium text-[var(--hx-text-primary)] truncate mt-0.5">
                          {run.diffSummary}
                        </div>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-[var(--hx-text-dim)] inline-flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3" />
                        {new Date(run.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
