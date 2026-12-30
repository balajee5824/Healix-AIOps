import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  Zap, 
  ShieldAlert, 
  CheckCircle2, 
  AlertTriangle, 
  Flame, 
  Bot, 
  Settings2, 
  Eye, 
  Terminal, 
  ArrowRight, 
  Sparkles, 
  Activity, 
  Sliders, 
  Compass, 
  Clock, 
  Layers,
  ChevronRight,
  ExternalLink,
  ShieldCheck,
  Cpu
} from 'lucide-react';
import { 
  SimulationScenario, 
  AgentStepEvent, 
  AgentRole, 
  SimulationStatus, 
  SimulationSpeed, 
  SimulationMode, 
  AudienceView, 
  ToolCallData,
  TelemetryState
} from '../../types/agentSimulation';
import { 
  SIMULATION_SCENARIOS, 
  SCENARIO_INC_042 
} from '../../lib/agentSimulationData';
import { AgentOrchestrationView } from './AgentOrchestrationView';
import { SyntheticCloudTopology } from './SyntheticCloudTopology';
import { AgentActivityStream } from './AgentActivityStream';
import { MultiAgentControlCenter } from './MultiAgentControlCenter';
import { SimulationTechnicalLogs } from './SimulationTechnicalLogs';
import { AgentToolDetailsModal } from './AgentToolDetailsModal';
import { ApprovalRequiredModal } from './ApprovalRequiredModal';
import { SimulationCopilotDrawer } from './SimulationCopilotDrawer';

export const AgentRemediationSimulation: React.FC = () => {
  // Scenario Selection
  const [scenarioId, setScenarioId] = useState<string>('scenario-inc-042');
  const scenario: SimulationScenario = SIMULATION_SCENARIOS[scenarioId] || SCENARIO_INC_042;

  // Simulation State
  const [status, setStatus] = useState<SimulationStatus>('idle');
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [speed, setSpeed] = useState<SimulationSpeed>(1);
  const [mode, setMode] = useState<SimulationMode>('autonomous');
  const [audienceView, setAudienceView] = useState<AudienceView>('customer');

  // Modals & Drawers
  const [selectedToolCall, setSelectedToolCall] = useState<ToolCallData | null>(null);
  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState(false);
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);
  const [selectedAgentRole, setSelectedAgentRole] = useState<AgentRole | null>(null);

  // Failure & Rollback Simulation Overrides
  const [isFailureInjected, setIsFailureInjected] = useState(false);
  const [isRollbackInjected, setIsRollbackInjected] = useState(false);
  const [extraLogs, setExtraLogs] = useState<string[]>([]);

  // Timer Ref
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Compute active sequence of steps based on overrides
  const currentSequence = useMemo((): AgentStepEvent[] => {
    if (isFailureInjected && scenario.failureSteps) {
      // replace remediation step with failure sequence
      const base = scenario.normalSteps.slice(0, 9);
      return [...base, ...scenario.failureSteps];
    }
    if (isRollbackInjected && scenario.rollbackSteps) {
      const base = scenario.normalSteps.slice(0, 10);
      return [...base, ...scenario.rollbackSteps];
    }
    return scenario.normalSteps;
  }, [isFailureInjected, isRollbackInjected, scenario]);

  // Derived active steps list - guaranteed single source of truth, no duplicate keys
  const activeSteps: AgentStepEvent[] = useMemo(() => {
    if (status === 'idle') return [];
    return currentSequence.slice(0, currentStepIndex + 1);
  }, [status, currentSequence, currentStepIndex]);

  // Derived telemetry snapshot
  const currentTelemetry: TelemetryState = useMemo(() => {
    if (status === 'idle') return scenario.initialTelemetry;
    const step = currentSequence[currentStepIndex];
    if (step?.telemetrySnapshot) {
      return step.telemetrySnapshot;
    }
    if (currentStepIndex >= Math.floor(currentSequence.length * 0.75)) {
      return scenario.finalTelemetry;
    }
    if (currentStepIndex >= Math.floor(currentSequence.length * 0.5)) {
      return scenario.midTelemetry;
    }
    return scenario.initialTelemetry;
  }, [status, scenario, currentSequence, currentStepIndex]);

  // Derived all logs stream
  const allLogs: string[] = useMemo(() => {
    if (status === 'idle') return [];
    const stepLogs = activeSteps.flatMap((s) => s.logLines || []);
    return [...stepLogs, ...extraLogs];
  }, [status, activeSteps, extraLogs]);

  const currentStep = currentSequence[currentStepIndex] || currentSequence[0];
  const activeRole: AgentRole = currentStep?.agentRole || 'detection';

  // Completed roles
  const completedRoles: AgentRole[] = useMemo(() => {
    return Array.from(
      new Set(activeSteps.map((s) => s.agentRole).filter((r) => r !== activeRole))
    );
  }, [activeSteps, activeRole]);

  // Synchronize ref for timer interval access
  const currentStepIndexRef = useRef(currentStepIndex);
  useEffect(() => {
    currentStepIndexRef.current = currentStepIndex;
  }, [currentStepIndex]);

  // Reset or Switch Scenario
  const handleSelectScenario = (id: string) => {
    if (timerRef.current) clearInterval(timerRef.current);
    setScenarioId(id);
    setStatus('idle');
    setCurrentStepIndex(0);
    setExtraLogs([]);
    setIsFailureInjected(false);
    setIsRollbackInjected(false);
    setIsApprovalModalOpen(false);
  };

  // Start / Resume Simulation
  const handleStart = () => {
    if (status === 'idle' || status === 'healed') {
      // Start fresh
      setStatus('running');
      setCurrentStepIndex(0);
      setExtraLogs([]);
    } else if (status === 'paused') {
      setStatus('running');
    }
  };

  const handlePause = () => {
    setStatus('paused');
    if (timerRef.current) clearInterval(timerRef.current);
  };

  const handleRestart = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setStatus('idle');
    setCurrentStepIndex(0);
    setExtraLogs([]);
    setIsFailureInjected(false);
    setIsRollbackInjected(false);
    setIsApprovalModalOpen(false);
  };

  // Inject Failure Simulation Trigger
  const handleInjectFailure = () => {
    if (scenario.failureSteps && scenario.failureSteps.length > 0) {
      setIsFailureInjected(true);
      setIsRollbackInjected(false);
      handleRestart();
    }
  };

  // Rollback Simulation Trigger
  const handleInjectRollback = () => {
    if (scenario.rollbackSteps && scenario.rollbackSteps.length > 0) {
      setIsRollbackInjected(true);
      setIsFailureInjected(false);
      handleRestart();
    }
  };

  // Step advancement timer loop
  useEffect(() => {
    if (status !== 'running') {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    const intervalMs = Math.max(700, 2600 / speed);

    timerRef.current = setInterval(() => {
      const prevIdx = currentStepIndexRef.current;
      const nextIdx = prevIdx + 1;

      if (nextIdx >= currentSequence.length) {
        // Finished entire workflow
        if (timerRef.current) clearInterval(timerRef.current);
        setStatus('healed');
        return;
      }

      const nextStep = currentSequence[nextIdx];

      // Check if this step requires Human Approval
      // 1. If step explicitly has requiresApproval (like High-Risk Canary Rollback)
      // 2. Or if User Mode is set to 'assisted' and we reach the Remediation phase
      const isHumanGate = 
        nextStep.requiresApproval || 
        (mode === 'assisted' && nextStep.agentRole === 'remediation' && !currentSequence.slice(0, nextIdx).some(s => s.agentRole === 'remediation'));

      if (isHumanGate) {
        if (timerRef.current) clearInterval(timerRef.current);
        setStatus('waiting_approval');
        setIsApprovalModalOpen(true);
        return;
      }

      setCurrentStepIndex(nextIdx);
    }, intervalMs);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [status, speed, currentSequence, mode]);

  // Handle Human Approval
  const handleApproveAction = () => {
    setIsApprovalModalOpen(false);
    const nextIdx = currentStepIndex + 1;
    if (nextIdx < currentSequence.length) {
      setCurrentStepIndex(nextIdx);
    }
    setStatus('running');
  };

  const handleRejectAction = () => {
    setIsApprovalModalOpen(false);
    setStatus('paused');
    setExtraLogs((prev) => [
      ...prev,
      `[${new Date().toLocaleTimeString()}] policy-agent: Human Operator REJECTED execution. Action aborted.`
    ]);
  };

  const isHealed = status === 'healed';
  const isDegraded = !isHealed && currentTelemetry.errorRatePercent > 1.0;

  return (
    <div id="healix-agent-remediation-simulation-root" className="w-full space-y-5 animate-in fade-in duration-200">
      {/* 1. TOP CONTROL & CONTEXT BAR */}
      <div className="bg-[#07080D] border border-white/10 rounded-2xl p-4 sm:p-5 shadow-2xl backdrop-blur-md">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          {/* Left: Incident Identity & Scenario Selector */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gradient-to-r from-blue-500 to-sky-600 text-white shadow">
                HEALIX AGENT EXECUTION
              </span>
              <span className="text-xs text-zinc-400 font-mono font-bold">
                Agent: <span className="text-white">Incident Response Agent</span>
              </span>
              <span className="text-zinc-600">•</span>
              <span className="text-xs font-mono font-bold text-sky-300">
                Incident: {scenario.incidentId}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-base sm:text-lg font-semibold text-white tracking-tight">
                {scenario.title}
              </h2>
              {/* Scenario Switcher Dropdown */}
              <select
                id="select-simulation-scenario"
                value={scenarioId}
                onChange={(e) => handleSelectScenario(e.target.value)}
                className="px-3 py-1 rounded-xl bg-white/5 border border-white/15 text-xs text-zinc-200 font-semibold focus:outline-none focus:border-sky-500 cursor-pointer"
              >
                <option value="scenario-inc-042">Scenario 1: INC-042 Payment API Latency (ECS / Aurora RDS)</option>
                <option value="scenario-inc-088">Scenario 2: INC-088 Canary Deploy 5xx Spike (High Risk Gate)</option>
                <option value="scenario-inc-055">Scenario 3: INC-055 Kubernetes CPU Throttling & Node Scaling</option>
                <option value="scenario-inc-093">Scenario 4: INC-093 AI Model Latency & Token Burst Recursion</option>
              </select>
            </div>

            {/* Objective Banner */}
            <div className="text-xs text-zinc-300 font-sans flex items-center gap-2 pt-1">
              <Compass className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>
                <strong className="text-zinc-200">Objective:</strong> {scenario.objective}
              </span>
            </div>
          </div>

          {/* Right: Simulation Master Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Mode Toggle: Autonomous vs Assisted */}
            <div className="flex items-center bg-black/40 p-1 rounded-xl border border-white/10 text-xs">
              <button
                id="btn-mode-autonomous"
                onClick={() => setMode('autonomous')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  mode === 'autonomous'
                    ? 'bg-gradient-to-r from-blue-600 to-sky-600 text-white shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
                title="Agent automatically executes approved low/medium risk runbooks"
              >
                Autonomous
              </button>
              <button
                id="btn-mode-assisted"
                onClick={() => setMode('assisted')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  mode === 'assisted'
                    ? 'bg-gradient-to-r from-blue-600 to-sky-600 text-white shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
                title="Agent pauses for human signoff before executing remediation Skills"
              >
                Assisted
              </button>
            </div>

            {/* Speed Selector */}
            <div className="flex items-center bg-black/40 p-1 rounded-xl border border-white/10 text-xs">
              {([1, 5, 10] as SimulationSpeed[]).map((spd) => (
                <button
                  key={spd}
                  onClick={() => setSpeed(spd)}
                  className={`px-2.5 py-1.5 rounded-lg font-mono text-[11px] font-bold cursor-pointer transition-colors ${
                    speed === spd ? 'bg-white/20 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            {/* Play / Pause / Restart Buttons */}
            <div className="flex items-center gap-1.5">
              {status === 'running' ? (
                <button
                  id="btn-pause-simulation"
                  onClick={handlePause}
                  className="px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow transition-all"
                >
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  <span>Pause</span>
                </button>
              ) : (
                <button
                  id="btn-play-simulation"
                  onClick={handleStart}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{status === 'paused' ? 'Resume' : status === 'healed' ? 'Re-run' : 'Start Simulation'}</span>
                </button>
              )}

              <button
                id="btn-restart-simulation"
                onClick={handleRestart}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 border border-white/10 cursor-pointer transition-colors"
                title="Reset simulation to initial state"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              {/* Copilot Launcher */}
              <button
                id="btn-open-copilot"
                onClick={() => setIsCopilotOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-sky-600 hover:from-sky-500 hover:to-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <Bot className="w-3.5 h-3.5" />
                <span>Copilot Q&A</span>
              </button>
            </div>
          </div>
        </div>

        {/* Failure & Rollback Test Controls Bar */}
        <div className="mt-3 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-zinc-400 font-semibold text-[11px] uppercase tracking-wider">Test Variants:</span>
            <button
              id="btn-inject-failure"
              onClick={handleInjectFailure}
              className={`px-3 py-1 rounded-lg border font-bold text-[11px] flex items-center gap-1.5 cursor-pointer transition-all ${
                isFailureInjected
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                  : 'bg-white/5 text-zinc-400 border-white/10 hover:text-white'
              }`}
              title="Simulates capacity failure -> agent detects failure -> dispatches fallback rerouting skill"
            >
              <Flame className="w-3 h-3 text-rose-400" />
              <span>Inject Failure (Fallback Recovery)</span>
            </button>

            <button
              id="btn-simulate-rollback"
              onClick={handleInjectRollback}
              className={`px-3 py-1 rounded-lg border font-bold text-[11px] flex items-center gap-1.5 cursor-pointer transition-all ${
                isRollbackInjected
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                  : 'bg-white/5 text-zinc-400 border-white/10 hover:text-white'
              }`}
              title="Simulates verification failure -> triggers automatic rollback skill"
            >
              <RotateCcw className="w-3 h-3 text-amber-400" />
              <span>Simulate Rollback Workflow</span>
            </button>
          </div>

          {/* Audience View Switcher */}
          <div className="flex items-center gap-1 bg-black/40 p-1 rounded-lg border border-white/10">
            <button
              id="btn-view-customer"
              onClick={() => setAudienceView('customer')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors flex items-center gap-1.5 ${
                audienceView === 'customer'
                  ? 'bg-white/15 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Eye className="w-3 h-3" />
              <span>Customer View</span>
            </button>
            <button
              id="btn-view-technical"
              onClick={() => setAudienceView('technical')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors flex items-center gap-1.5 ${
                audienceView === 'technical'
                  ? 'bg-white/15 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Terminal className="w-3 h-3" />
              <span>Technical View</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. RESOLVED COMPLETION BANNER (Mandated in Prompt) */}
      {isHealed && (
        <div id="simulation-resolved-banner" className="p-5 rounded-2xl bg-gradient-to-r from-emerald-950/60 via-teal-950/40 to-black border-2 border-emerald-500/50 animate-in fade-in slide-in-from-top-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="p-3 rounded-2xl bg-emerald-500 text-black font-semibold">
                <CheckCircle2 className="w-6 h-6 stroke-[2.5]" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-semibold tracking-wide text-white uppercase flex items-center gap-2">
                  <span>INCIDENT RESOLVED</span>
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    MTTR: {scenario.agentTimes.totalSec}s
                  </span>
                </h3>
                <p className="text-xs sm:text-sm text-emerald-200/90 font-medium mt-0.5">
                  &ldquo;Healix detected it. Understood it. Decided what to do. Healed it. Verified it.&rdquo;
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono bg-black/40 p-2.5 rounded-xl border border-white/10">
              <span className="text-zinc-400">Total MTTR Avoided:</span>
              <span className="text-emerald-400 font-semibold text-sm">{scenario.agentTimes.mttrAvoidedMin} minutes</span>
            </div>
          </div>
        </div>
      )}

      {/* 3. VISUAL MULTI-AGENT ORCHESTRATION PIPELINE (9 Agents) */}
      <AgentOrchestrationView
        currentRole={activeRole}
        completedRoles={completedRoles}
        onSelectRole={(role) => setSelectedAgentRole(role)}
        selectedRole={selectedAgentRole}
      />

      {/* 4. SYNTHETIC CLOUD TOPOLOGY & ENVIRONMENT STATE */}
      <SyntheticCloudTopology
        telemetry={currentTelemetry}
        serviceName={scenario.service}
        clusterName={scenario.cluster}
        activeSkill={currentStep.skillExecution || null}
        isRecovered={isHealed}
        isDegraded={isDegraded}
      />

      {/* 5. DUAL AUDIENCE VIEWS: CUSTOMER-FRIENDLY vs TECHNICAL */}
      {audienceView === 'customer' ? (
        /* CUSTOMER-FRIENDLY VIEW: EXECUTIVE SRE SUMMARY CARDS */
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-[#07080D] border border-white/10 space-y-1">
              <span className="text-[10px] uppercase font-bold text-zinc-400">1. What Happened?</span>
              <p className="text-xs text-zinc-200 leading-relaxed font-sans">{scenario.customerSummary.whatHappened}</p>
            </div>

            <div className="p-4 rounded-xl bg-[#07080D] border border-white/10 space-y-1">
              <span className="text-[10px] uppercase font-bold text-zinc-400">2. What Did Healix Find?</span>
              <p className="text-xs text-amber-200 leading-relaxed font-sans">{scenario.customerSummary.whatHealixFound}</p>
            </div>

            <div className="p-4 rounded-xl bg-[#07080D] border border-white/10 space-y-1">
              <span className="text-[10px] uppercase font-bold text-zinc-400">3. What Did Healix Do?</span>
              <p className="text-xs text-blue-200 leading-relaxed font-sans">{scenario.customerSummary.whatHealixDid}</p>
            </div>

            <div className="p-4 rounded-xl bg-[#07080D] border border-white/10 space-y-1">
              <span className="text-[10px] uppercase font-bold text-zinc-400">4. Recovery Verified</span>
              <p className="text-xs text-emerald-200 leading-relaxed font-sans">{scenario.customerSummary.howVerified}</p>
            </div>
          </div>

          {/* Split View: Live Activity Feed + Multi-Agent Control Center */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7">
              <AgentActivityStream
                events={activeSteps}
                onInspectToolCall={(tc) => setSelectedToolCall(tc)}
                activeRole={activeRole}
                isStreaming={status === 'running'}
              />
            </div>

            <div className="lg:col-span-5 space-y-4">
              {/* SOP & Governance Overview */}
              <div className="bg-[#07080D] border border-white/10 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                    Selected Operational SOP
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-bold border border-blue-500/30">
                    {scenario.sop.matchPercent}% MATCH
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="text-sm font-bold text-white">{scenario.sop.name} ({scenario.sop.version})</div>
                  <p className="text-xs text-zinc-400 leading-relaxed">{scenario.sop.description}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono pt-1">
                  <div className="bg-black/30 p-2 rounded-lg border border-white/5">
                    <div className="text-[11px] text-zinc-500 uppercase">Executions</div>
                    <div className="font-bold text-white">{scenario.sop.historicalExecutions}</div>
                  </div>
                  <div className="bg-black/30 p-2 rounded-lg border border-white/5">
                    <div className="text-[11px] text-zinc-500 uppercase">Success Rate</div>
                    <div className="font-bold text-emerald-400">{scenario.sop.successRatePercent}%</div>
                  </div>
                  <div className="bg-black/30 p-2 rounded-lg border border-white/5">
                    <div className="text-[11px] text-zinc-500 uppercase">Risk Level</div>
                    <div className={`font-bold uppercase ${scenario.sop.riskLevel === 'high' ? 'text-rose-400' : 'text-amber-400'}`}>
                      {scenario.sop.riskLevel}
                    </div>
                  </div>
                </div>
              </div>

              {/* Independent Verification Gates Checklist */}
              <div className="bg-[#07080D] border border-white/10 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    Verification Gates (Independent Agent)
                  </span>
                  <span className="text-[10px] font-mono text-zinc-400">
                    {scenario.verificationCriteria.length} Gates
                  </span>
                </div>

                <div className="space-y-2 text-xs">
                  {scenario.verificationCriteria.map((crit) => {
                    const isPassed = isHealed || currentStepIndex >= 11;
                    return (
                      <div
                        key={crit.id}
                        className="p-2 rounded-lg bg-black/40 border border-white/5 flex items-center justify-between font-mono"
                      >
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className={`w-3.5 h-3.5 ${isPassed ? 'text-emerald-400' : 'text-zinc-600'}`} />
                          <span className="text-zinc-200">{crit.name}</span>
                        </div>
                        <span className={`font-bold ${isPassed ? 'text-emerald-400' : 'text-zinc-500'}`}>
                          {isPassed ? crit.achieved : `Target: ${crit.target}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* TECHNICAL VIEW: REAL-TIME LOG STREAM & DEEP TELEMETRY */
        <div className="space-y-5">
          <SimulationTechnicalLogs logs={allLogs} />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8">
              <AgentActivityStream
                events={activeSteps}
                onInspectToolCall={(tc) => setSelectedToolCall(tc)}
                activeRole={activeRole}
                isStreaming={status === 'running'}
              />
            </div>
            <div className="lg:col-span-4">
              <MultiAgentControlCenter
                currentRole={activeRole}
                completedRoles={completedRoles}
                agentTimes={scenario.agentTimes}
                onSelectRole={(role) => setSelectedAgentRole(role)}
                selectedRole={selectedAgentRole}
              />
            </div>
          </div>
        </div>
      )}

      {/* 6. MODALS & FLOATING PANELS */}
      <AgentToolDetailsModal
        toolCall={selectedToolCall}
        onClose={() => setSelectedToolCall(null)}
      />

      <ApprovalRequiredModal
        isOpen={isApprovalModalOpen}
        onApprove={handleApproveAction}
        onReject={handleRejectAction}
        agentName="Remediation Agent"
        requestedAction={scenario.sop.name}
        reason={scenario.customerSummary.whatHappened}
        sop={scenario.sop}
        blastRadius={`Production ${scenario.service} (${scenario.cluster})`}
      />

      <SimulationCopilotDrawer
        isOpen={isCopilotOpen}
        onClose={() => setIsCopilotOpen(false)}
        scenario={scenario}
        currentStepIndex={currentStepIndex}
        activeRole={activeRole}
        currentEvents={activeSteps}
      />
    </div>
  );
};
