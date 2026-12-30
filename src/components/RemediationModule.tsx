import React, { useState, useEffect, useMemo } from 'react';
import {
  Zap,
  Search,
  Filter,
  Layers,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
  Shield,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Eye,
  Edit3,
  Check,
  X,
  ChevronDown,
  ChevronRight,
  Sparkles,
  RefreshCw,
  Cpu,
  Server,
  Network,
  Laptop,
  Bot,
  Activity,
  Play,
  RotateCcw,
  Plus,
  Trash2,
  FileCode,
  Sliders,
  ExternalLink,
  Flame,
  HelpCircle,
  ArrowUpRight,
  CheckCircle,
  XCircle,
  Terminal,
  User,
  History,
  Timer,
  AlertOctagon,
  Copy,
  Workflow
} from 'lucide-react';
import {
  UserRole,
  Tenant,
  Runbook,
  RemediationAction,
  RemediationStatus,
  RemediationAuditStep,
  ObservabilityLayer,
  RunbookStep,
  ModuleId,
  AutonomousRemediationAgent
} from '../types';
import { StructuredSOP } from '../types/sopAndSkills';
import {
  INITIAL_RUNBOOKS,
  INITIAL_REMEDIATION_ACTIONS,
  canTriggerRemediation,
  canApproveHighRisk,
  canToggleAutoApprove,
  canManageRunbooks,
  canDeleteRunbook,
  ensureRemediationSeeded,
  subscribeRunbooks,
  subscribeRemediations,
  updateRunbookInDb,
  addRunbookToDb,
  updateRemediationInDb,
  addRemediationToDb,
  transitionRemediationStatusAtomic
} from '../lib/remediationData';
import { createAuditLogEntry } from '../lib/auditData';
import { DataSourceBadge } from './ui/DataSourceBadge';
import { RiskBadge, StatusBadge, LayerBadge } from './ui/SemanticBadges';
import { ConsoleCard, ConsoleCardHeader, StatCard } from './ui/ConsoleSystem';
import { loadPersistedRemediationRuns, savePersistedRemediationRuns, REMEDIATIONS_UPDATED_EVENT } from '../lib/sopVersioning';
import { INITIAL_STRUCTURED_SOPS } from '../lib/sopAndSkillsData';
import {
  loadLocalCustomAgents,
  ensureCustomAgentsSeeded,
  subscribeCustomAgents,
  saveCustomAgentToDb,
  updateCustomAgentInDb,
  deleteCustomAgentFromDb
} from '../lib/customAgentsData';
import { ROLE_DEFINITIONS } from '../lib/rbac';
import { auth, db, collection, query, where, limit, onSnapshot } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/overviewData';
import { AgentRemediationSimulation } from './simulation/AgentRemediationSimulation';
import { ShadowModePanel } from './remediation/ShadowModePanel';
import { CustomAgentsRegistryPanel } from './remediation/CustomAgentsRegistryPanel';
import { DeployCustomAgentWizardModal } from './remediation/DeployCustomAgentWizardModal';
import { PlaybookEditorPanel } from './remediation/PlaybookEditorPanel';

interface RemediationModuleProps {
  userRole: UserRole;
  activeTenant: Tenant;
  onNavigateModule?: (moduleId: ModuleId) => void;
  initialTab?: RemediationTab;
}

export type RemediationTab = 'active_remediations' | 'runbooks' | 'playbook_editor' | 'agent_simulation' | 'shadow_mode' | 'custom_agents';

export const RemediationModule: React.FC<RemediationModuleProps> = ({
  userRole,
  activeTenant,
  onNavigateModule,
  initialTab = 'active_remediations'
}) => {
  // RBAC Permission checks
  const canTrigger = canTriggerRemediation(userRole);
  const canApprove = canApproveHighRisk(userRole);
  const canToggleAuto = canToggleAutoApprove(userRole);
  const canEdit = canManageRunbooks(userRole);
  const canDelete = canDeleteRunbook(userRole);
  const roleDef = ROLE_DEFINITIONS[userRole];

  // Active Tab
  const [activeTab, setActiveTab] = useState<RemediationTab>(initialTab);

  // Core Data States
  const [runbooks, setRunbooks] = useState<Runbook[]>(() =>
    auth.currentUser ? [] : INITIAL_RUNBOOKS
  );
  const [remediations, setRemediations] = useState<RemediationAction[]>(
    () => loadPersistedRemediationRuns(activeTenant.id) || (auth.currentUser ? [] : INITIAL_REMEDIATION_ACTIONS)
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!auth.currentUser) {
      savePersistedRemediationRuns(remediations, activeTenant.id);
    }
  }, [remediations, activeTenant.id]);

  useEffect(() => {
    const onRemUpdated = () => {
      const latest = loadPersistedRemediationRuns(activeTenant.id);
      if (latest && latest.length !== remediations.length) {
        setRemediations(latest);
      }
    };
    window.addEventListener(REMEDIATIONS_UPDATED_EVENT, onRemUpdated);
    return () => window.removeEventListener(REMEDIATIONS_UPDATED_EVENT, onRemUpdated);
  }, [activeTenant.id, remediations.length]);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [riskFilter, setRiskFilter] = useState<string>('all');
  const [layerFilter, setLayerFilter] = useState<string>('all');

  // Selected Audit Action Modal
  const [selectedAction, setSelectedAction] = useState<RemediationAction | null>(null);

  // Runbook Trigger Modal
  const [isTriggerModalOpen, setIsTriggerModalOpen] = useState(false);
  const [triggerRunbook, setTriggerRunbook] = useState<Runbook | null>(null);
  const [targetResourceInput, setTargetResourceInput] = useState('');
  const [linkedIncidentInput, setLinkedIncidentInput] = useState('');

  // Runbook Editor Modal
  const [isEditorModalOpen, setIsEditorModalOpen] = useState(false);
  const [editingRunbook, setEditingRunbook] = useState<Runbook | null>(null);
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formLayer, setFormLayer] = useState<ObservabilityLayer>('Application/Middleware');
  const [formRisk, setFormRisk] = useState<'low' | 'medium' | 'high'>('medium');
  const [formVersion, setFormVersion] = useState('v1.0.0');
  const [formAutoApprove, setFormAutoApprove] = useState(false);
  const [formSteps, setFormSteps] = useState<RunbookStep[]>([]);
  const [formSafetyGuards, setFormSafetyGuards] = useState<string[]>([]);

  // Rollback Confirmation Modal
  const [rollbackAction, setRollbackAction] = useState<RemediationAction | null>(null);
  const [rollbackReason, setRollbackReason] = useState('');

  // Toast notification
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'warning' | 'info' | 'error' } | null>(null);

  // Custom Autonomous Remediation Agents & Wizard Modal State
  const [customAgents, setCustomAgents] = useState<AutonomousRemediationAgent[]>(() =>
    loadLocalCustomAgents(activeTenant.id)
  );
  const [availableSops, setAvailableSops] = useState<StructuredSOP[]>(INITIAL_STRUCTURED_SOPS);
  const [isDeployAgentWizardOpen, setIsDeployAgentWizardOpen] = useState(false);
  const [editingCustomAgent, setEditingCustomAgent] = useState<AutonomousRemediationAgent | null>(null);

  // Sync with Firestore
  useEffect(() => {
    if (!auth.currentUser) {
      setRunbooks(INITIAL_RUNBOOKS);
      setRemediations(loadPersistedRemediationRuns(activeTenant.id) || INITIAL_REMEDIATION_ACTIONS);
      setCustomAgents(loadLocalCustomAgents(activeTenant.id));
      setAvailableSops(INITIAL_STRUCTURED_SOPS);
      setLoading(false);
      return;
    }

    let cancelled = false;
    let unsubRunbooks: (() => void) | undefined;
    let unsubRemediations: (() => void) | undefined;
    let unsubCustomAgents: (() => void) | undefined;
    let unsubSops: (() => void) | undefined;

    setLoading(true);
    (async () => {
      try {
        await Promise.all([
          ensureRemediationSeeded(activeTenant.id),
          ensureCustomAgentsSeeded(activeTenant.id),
        ]);
        if (cancelled) return;

        unsubRunbooks = subscribeRunbooks(activeTenant.id, (list) => {
          setRunbooks(list);
          setLoading(false);
        });

        unsubRemediations = subscribeRemediations(activeTenant.id, (list) => {
          setRemediations(list);
        });

        unsubCustomAgents = subscribeCustomAgents(activeTenant.id, (list) => {
          setCustomAgents(list);
        });

        // Structured SOPs listener (for SOP Rule Trigger binding)
        unsubSops = onSnapshot(
          query(
            collection(db, 'structured_sops'),
            where('tenantId', '==', activeTenant.id),
            limit(50)
          ),
          (snapshot) => {
            const remote = snapshot.docs.map((d) => d.data() as StructuredSOP);
            setAvailableSops(remote);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'structured_sops')
        );
      } catch (err) {
        console.warn('Fallback to local remediation memory state:', err);
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (unsubRunbooks) unsubRunbooks();
      if (unsubRemediations) unsubRemediations();
      if (unsubCustomAgents) unsubCustomAgents();
      if (unsubSops) unsubSops();
    };
  }, [activeTenant.id]);

  // Filtered Remediations
  const filteredRemediations = useMemo(() => {
    return remediations.filter((rem) => {
      if (statusFilter !== 'all' && rem.status !== statusFilter) return false;
      if (riskFilter !== 'all' && rem.riskLevel !== riskFilter) return false;
      if (layerFilter !== 'all' && rem.targetLayer !== layerFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesId = rem.id.toLowerCase().includes(q);
        const matchesName = rem.runbookName.toLowerCase().includes(q);
        const matchesResource = rem.targetResource.toLowerCase().includes(q);
        const matchesIncident = rem.linkedIncidentId?.toLowerCase().includes(q) || rem.linkedIncidentTitle?.toLowerCase().includes(q);
        const matchesTriggered = rem.triggeredBy.name.toLowerCase().includes(q);
        if (!matchesId && !matchesName && !matchesResource && !matchesIncident && !matchesTriggered) return false;
      }
      return true;
    });
  }, [remediations, statusFilter, riskFilter, layerFilter, searchQuery]);

  // Filtered Runbooks
  const filteredRunbooks = useMemo(() => {
    return runbooks.filter((rb) => {
      if (riskFilter !== 'all' && rb.riskLevel !== riskFilter) return false;
      if (layerFilter !== 'all' && rb.layer !== layerFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = rb.name.toLowerCase().includes(q);
        const matchesDesc = rb.description.toLowerCase().includes(q);
        const matchesAuthor = rb.author.toLowerCase().includes(q);
        if (!matchesName && !matchesDesc && !matchesAuthor) return false;
      }
      return true;
    });
  }, [runbooks, riskFilter, layerFilter, searchQuery]);

  // Summary Metrics
  const pendingApprovalCount = useMemo(() => {
    return remediations.filter((r) => r.status === 'pending_approval').length;
  }, [remediations]);

  const runningCount = useMemo(() => {
    return remediations.filter((r) => r.status === 'running').length;
  }, [remediations]);

  const successRate = useMemo(() => {
    const completed = remediations.filter((r) => r.status === 'succeeded' || r.status === 'failed');
    if (completed.length === 0) return 100;
    const succ = completed.filter((r) => r.status === 'succeeded').length;
    return Math.round((succ / completed.length) * 100);
  }, [remediations]);

  // Trigger Runbook Handler
  const handleOpenTriggerModal = (runbook: Runbook) => {
    if (!canTrigger) {
      setToast({
        message: `Action Restricted: Role '${roleDef?.name || userRole}' has read-only permissions. Ops Engineer or higher required.`,
        type: 'warning'
      });
      setTimeout(() => setToast(null), 4000);
      return;
    }
    setTriggerRunbook(runbook);
    setTargetResourceInput(
      runbook.layer === 'Application/Middleware'
        ? 'rds-aurora-postgres-primary.us-east-1'
        : runbook.layer === 'Operating System'
        ? 'gke-prod-cluster-us-east-1 / worker-pod-group'
        : runbook.layer === 'Network'
        ? 'edge-border-router-eqx-sv5'
        : runbook.layer === 'AI/LLM Workloads'
        ? 'gpu-node-h100-rack-04b'
        : 'fastly-cdn-apex-frontend'
    );
    setLinkedIncidentInput('');
    setIsTriggerModalOpen(true);
  };

  const handleExecuteTrigger = async () => {
    if (!triggerRunbook) return;

    const now = new Date();
    const timeIso = now.toISOString();
    const timeFormatted = now.toTimeString().split(' ')[0].substring(0, 5);
    const newRemId = `REM-${Math.floor(10000 + Math.random() * 90000)}`;

    const isHighRisk = triggerRunbook.riskLevel === 'high';
    const isAutoApproved = !isHighRisk && triggerRunbook.autoApprove;

    // High risk actions REQUIRE approval if triggered by ops_engineer or if autoApprove is false
    let initialStatus: RemediationStatus = 'pending_approval';
    if (isAutoApproved) {
      initialStatus = 'running';
    } else if (isHighRisk) {
      initialStatus = 'pending_approval';
    } else {
      initialStatus = 'running';
    }

    const auditSteps: RemediationAuditStep[] = triggerRunbook.steps.map((st, idx) => {
      const step: RemediationAuditStep = {
        stepNumber: st.stepNumber,
        action: st.action,
        validation: st.validation,
        risk: st.risk,
        status: initialStatus === 'running' && idx === 0 ? 'running' : 'pending'
      };
      if (initialStatus === 'running' && idx === 0) {
        step.startedAt = timeFormatted;
      }
      return step;
    });

    const initialLogs = [
      `[${timeFormatted}] Remediation ${newRemId} initiated by ${roleDef.name} (${userRole}).`,
      isAutoApproved
        ? `[${timeFormatted}] Auto-approval policy applied: ${triggerRunbook.riskLevel.toUpperCase()} risk runbook pre-authorized by Tenant Admin.`
        : isHighRisk
        ? `[${timeFormatted}] High-Risk Approval Gate: High-blast-radius action requires Approver or Tenant Admin authorization before execution.`
        : `[${timeFormatted}] Execution started.`
    ];

    const newAction: RemediationAction = {
      id: newRemId,
      tenantId: activeTenant.id,
      runbookId: triggerRunbook.id,
      runbookName: triggerRunbook.name,
      targetLayer: triggerRunbook.layer,
      riskLevel: triggerRunbook.riskLevel,
      status: initialStatus,
      linkedIncidentId: linkedIncidentInput.trim() || undefined,
      linkedIncidentTitle: linkedIncidentInput.trim() ? `Targeted Incident (${linkedIncidentInput.trim()})` : undefined,
      targetResource: targetResourceInput.trim() || 'default-cluster-resource',
      triggeredBy: {
        name: userRole === 'ops_engineer' ? 'Alex Rivera' : roleDef.name,
        email: userRole === 'ops_engineer' ? 'alex.rivera@apexfintech.internal' : `${userRole}@healix.internal`,
        role: userRole
      },
      triggeredAt: timeIso,
      triggeredTimestamp: Date.now(),
      autoApproved: isAutoApproved,
      approvedBy: isAutoApproved
        ? {
            name: 'System Policy Engine (Auto-Approved)',
            email: 'policy-engine@healix.internal',
            role: 'tenant_admin'
          }
        : undefined,
      approvedAt: isAutoApproved ? timeIso : undefined,
      outcomeSummary: isAutoApproved
        ? `Step 1 of ${auditSteps.length} in execution.`
        : isHighRisk
        ? 'Awaiting Approver or Tenant Admin signoff.'
        : `Step 1 of ${auditSteps.length} in execution.`,
      rollbackAvailable: true,
      steps: auditSteps,
      logs: initialLogs
    };

    setRemediations((prev) => [newAction, ...prev]);
    await addRemediationToDb(newAction);

    setIsTriggerModalOpen(false);
    setToast({
      message: isHighRisk
        ? `High-risk remediation ${newRemId} staged. Awaiting approval from Approver or Tenant Admin.`
        : `Remediation ${newRemId} triggered successfully.`,
      type: isHighRisk ? 'warning' : 'success'
    });
    setTimeout(() => setToast(null), 4000);

    // If it started running immediately, simulate step completion
    if (initialStatus === 'running') {
      simulateStepProgression(newRemId, auditSteps, initialLogs, triggerRunbook.name);
    }
  };

  // Simulate Step Progression
  const simulateStepProgression = (
    remId: string,
    steps: RemediationAuditStep[],
    currentLogs: string[],
    runbookName: string
  ) => {
    setTimeout(async () => {
      const now = new Date();
      const timeFormatted = now.toTimeString().split(' ')[0].substring(0, 5);

      const completedSteps = steps.map((s, idx) => ({
        ...s,
        status: 'completed' as const,
        startedAt: timeFormatted,
        completedAt: timeFormatted,
        logOutput: `Step ${idx + 1} validation succeeded: ${s.validation || 'Exit code 0'}`
      }));

      const updatedLogs = [
        ...currentLogs,
        `[${timeFormatted}] All ${steps.length} steps executed and validated.`,
        `[${timeFormatted}] Remediation ${remId} finished successfully with zero errors.`
      ];

      const updates: Partial<RemediationAction> = {
        status: 'succeeded',
        completedAt: new Date().toISOString(),
        durationSeconds: Math.floor(Math.random() * 45) + 30,
        outcomeSummary: `Successfully executed '${runbookName}' across ${steps.length} steps. All health checks passed.`,
        steps: completedSteps,
        logs: updatedLogs
      };

      setRemediations((prev) =>
        prev.map((r) => (r.id === remId ? { ...r, ...updates } : r))
      );
      if (selectedAction && selectedAction.id === remId) {
        setSelectedAction((prev) => (prev ? { ...prev, ...updates } : null));
      }
      await updateRemediationInDb(remId, updates, activeTenant.id);
    }, 4500);
  };

  // Approve High-Risk Action Handler (Approver & Tenant Admin) — atomic conflict guard
  const handleApproveAction = async (action: RemediationAction) => {
    if (!canApprove) {
      setToast({
        message: `Approval Denied: Role '${roleDef?.name || userRole}' cannot approve high-risk actions. Approver or Tenant Admin role required.`,
        type: 'error'
      });
      setTimeout(() => setToast(null), 4500);
      return;
    }

    const now = new Date();
    const timeIso = now.toISOString();
    const timeFormatted = now.toTimeString().split(' ')[0].substring(0, 5);
    const actorName = userRole === 'approver' ? 'Sarah Chen (Approver)' : `${roleDef.name}`;

    const updatedSteps = action.steps.map((st, idx) => {
      const step: RemediationAuditStep = {
        ...st,
        status: idx === 0 ? ('running' as const) : ('pending' as const)
      };
      if (idx === 0) {
        step.startedAt = timeFormatted;
      } else {
        delete (step as any).startedAt;
      }
      return step;
    });

    const newLogs = [
      ...action.logs,
      `[${timeFormatted}] High-Risk Approval Granted by ${roleDef.name} (${userRole}).`,
      `[${timeFormatted}] Step 1 execution started.`
    ];

    const updates: Partial<RemediationAction> = {
      status: 'running',
      approvedBy: {
        name: actorName,
        email: userRole === 'approver' ? 'sarah.chen@apexfintech.internal' : `${userRole}@healix.internal`,
        role: userRole
      },
      approvedAt: timeIso,
      outcomeSummary: `Approved by ${roleDef.name}. Step 1 of ${action.steps.length} running.`,
      steps: updatedSteps,
      logs: newLogs
    };

    const result = await transitionRemediationStatusAtomic(
      action.id,
      'pending_approval',
      updates,
      actorName,
      activeTenant.id
    );
    if (!result.ok) {
      setToast({
        message: result.conflict
          ? `Already actioned: ${result.message}`
          : result.message || 'Unable to approve action right now. Please retry.',
        type: result.conflict ? 'warning' : 'error'
      });
      if (result.conflict && result.currentStatus) {
        const syncedStatus = result.currentStatus as RemediationStatus;
        setRemediations((prev) =>
          prev.map((r) => (r.id === action.id ? { ...r, status: syncedStatus } : r))
        );
        if (selectedAction && selectedAction.id === action.id) {
          setSelectedAction((prev) => (prev ? { ...prev, status: syncedStatus } : null));
        }
      }
      setTimeout(() => setToast(null), 5000);
      return;
    }

    await createAuditLogEntry(
      activeTenant.id,
      {
        id: auth.currentUser?.uid || 'usr-approver',
        name: auth.currentUser?.displayName || actorName,
        email: auth.currentUser?.email || `${userRole}@healix.internal`,
        role: userRole,
        mfaAuthenticated: true
      },
      'remediation_approved',
      'remediation',
      `Approved High-Risk Remediation: ${action.runbookName}`,
      {
        type: 'Runbook Execution',
        id: action.id,
        name: action.runbookName,
        layer: action.targetLayer,
        tenantId: activeTenant.id
      },
      'remediation',
      'high',
      `High-risk remediation action "${action.runbookName}" approved by ${actorName} (${userRole}).`,
      { remediationId: action.id, riskLevel: action.riskLevel, decision: 'approved' }
    );

    setRemediations((prev) =>
      prev.map((r) => (r.id === action.id ? { ...r, ...updates } : r))
    );
    if (selectedAction && selectedAction.id === action.id) {
      setSelectedAction((prev) => (prev ? { ...prev, ...updates } : null));
    }

    setToast({
      message: `Remediation ${action.id} approved and launched.`,
      type: 'success'
    });
    setTimeout(() => setToast(null), 3500);

    // Simulate completion
    simulateStepProgression(action.id, updatedSteps, newLogs, action.runbookName);
  };

  // Reject High-Risk Action — atomic conflict guard
  const handleRejectAction = async (action: RemediationAction) => {
    if (!canApprove) {
      setToast({
        message: `Action Restricted: Only Approvers and Tenant Admins can reject high-risk remediation requests.`,
        type: 'warning'
      });
      setTimeout(() => setToast(null), 4000);
      return;
    }

    const now = new Date();
    const timeFormatted = now.toTimeString().split(' ')[0].substring(0, 5);
    const actorName = userRole === 'approver' ? 'Sarah Chen (Approver)' : `${roleDef.name}`;

    const updates: Partial<RemediationAction> = {
      status: 'failed',
      approvedBy: {
        name: actorName,
        email: `${userRole}@healix.internal`,
        role: userRole
      },
      outcomeSummary: `Remediation rejected by ${roleDef.name}. Execution cancelled.`,
      logs: [
        ...action.logs,
        `[${timeFormatted}] Execution request rejected by ${roleDef.name} (${userRole}).`
      ]
    };

    const result = await transitionRemediationStatusAtomic(
      action.id,
      'pending_approval',
      updates,
      actorName,
      activeTenant.id
    );
    if (!result.ok) {
      setToast({
        message: result.conflict
          ? `Already actioned: ${result.message}`
          : result.message || 'Unable to reject action right now. Please retry.',
        type: result.conflict ? 'warning' : 'error'
      });
      if (result.conflict && result.currentStatus) {
        const syncedStatus = result.currentStatus as RemediationStatus;
        setRemediations((prev) =>
          prev.map((r) => (r.id === action.id ? { ...r, status: syncedStatus } : r))
        );
        if (selectedAction && selectedAction.id === action.id) {
          setSelectedAction((prev) => (prev ? { ...prev, status: syncedStatus } : null));
        }
      }
      setTimeout(() => setToast(null), 5000);
      return;
    }

    await createAuditLogEntry(
      activeTenant.id,
      {
        id: auth.currentUser?.uid || 'usr-approver',
        name: auth.currentUser?.displayName || actorName,
        email: auth.currentUser?.email || `${userRole}@healix.internal`,
        role: userRole,
        mfaAuthenticated: true
      },
      'remediation_rejected',
      'remediation',
      `Rejected High-Risk Remediation: ${action.runbookName}`,
      {
        type: 'Runbook Execution',
        id: action.id,
        name: action.runbookName,
        layer: action.targetLayer,
        tenantId: activeTenant.id
      },
      'remediation',
      'high',
      `High-risk remediation action "${action.runbookName}" rejected and cancelled by ${actorName} (${userRole}).`,
      { remediationId: action.id, riskLevel: action.riskLevel, decision: 'rejected' }
    );

    setRemediations((prev) =>
      prev.map((r) => (r.id === action.id ? { ...r, ...updates } : r))
    );
    if (selectedAction && selectedAction.id === action.id) {
      setSelectedAction((prev) => (prev ? { ...prev, ...updates } : null));
    }

    setToast({
      message: `Remediation ${action.id} cancelled.`,
      type: 'info'
    });
    setTimeout(() => setToast(null), 3500);
  };

  // Rollback Action Handler
  const handleTriggerRollback = (action: RemediationAction) => {
    if (!canTrigger) {
      setToast({
        message: `Action Restricted: Role '${roleDef?.name || userRole}' cannot execute rollbacks.`,
        type: 'warning'
      });
      setTimeout(() => setToast(null), 4000);
      return;
    }
    setRollbackAction(action);
    setRollbackReason('');
  };

  const handleConfirmRollback = async () => {
    if (!rollbackAction) return;

    const now = new Date();
    const timeIso = now.toISOString();
    const timeFormatted = now.toTimeString().split(' ')[0].substring(0, 5);

    const rolledSteps = rollbackAction.steps.map((st) => ({
      ...st,
      status: 'rolled_back' as const,
      logOutput: 'Rollback compensation executed.'
    }));

    const newLogs = [
      ...rollbackAction.logs,
      `[${timeFormatted}] Rollback initiated by ${roleDef.name} (${userRole}). Reason: ${rollbackReason || 'Operator rollback requested'}.`,
      `[${timeFormatted}] Target cluster restored to previous baseline checkpoint.`
    ];

    const updates: Partial<RemediationAction> = {
      status: 'rolled_back',
      rollbackAvailable: false,
      rollbackTriggeredBy: {
        name: userRole === 'ops_engineer' ? 'Alex Rivera' : roleDef.name,
        email: `${userRole}@healix.internal`,
        role: userRole
      },
      rollbackAt: timeIso,
      rollbackReason: rollbackReason.trim() || 'Manual operator rollback',
      outcomeSummary: `Rolled back by ${roleDef.name}. Target state restored to previous healthy state.`,
      steps: rolledSteps,
      logs: newLogs
    };

    setRemediations((prev) =>
      prev.map((r) => (r.id === rollbackAction.id ? { ...r, ...updates } : r))
    );
    if (selectedAction && selectedAction.id === rollbackAction.id) {
      setSelectedAction((prev) => (prev ? { ...prev, ...updates } : null));
    }
    await updateRemediationInDb(rollbackAction.id, updates, activeTenant.id);

    setRollbackAction(null);
    setToast({
      message: `Rollback completed for ${rollbackAction.id}.`,
      type: 'success'
    });
    setTimeout(() => setToast(null), 3500);
  };

  // Toggle Auto-Approve on Low/Medium Risk Runbooks (Tenant Admin only)
  const handleToggleAutoApprove = async (runbook: Runbook) => {
    if (!canToggleAuto) {
      setToast({
        message: `Permission Restricted: Only Tenant Admins and Super Admins can configure auto-approval policies.`,
        type: 'warning'
      });
      setTimeout(() => setToast(null), 4000);
      return;
    }

    if (runbook.riskLevel === 'high') {
      setToast({
        message: `Policy Guardrail: High-risk runbooks cannot be auto-approved. Strict dual-operator approval is mandatory.`,
        type: 'error'
      });
      setTimeout(() => setToast(null), 4500);
      return;
    }

    const newAuto = !runbook.autoApprove;
    setRunbooks((prev) =>
      prev.map((rb) => (rb.id === runbook.id ? { ...rb, autoApprove: newAuto } : rb))
    );
    await updateRunbookInDb(runbook.id, { autoApprove: newAuto }, activeTenant.id);

    setToast({
      message: `Auto-approval for '${runbook.name}' set to ${newAuto ? 'ENABLED' : 'DISABLED'}.`,
      type: 'success'
    });
    setTimeout(() => setToast(null), 3500);
  };

  // Runbook Editor Handlers
  const handleOpenEditor = (runbook?: Runbook) => {
    if (!canEdit) {
      setToast({
        message: `Action Restricted: Read-only role cannot edit runbooks.`,
        type: 'warning'
      });
      setTimeout(() => setToast(null), 4000);
      return;
    }

    if (runbook) {
      setEditingRunbook(runbook);
      setFormName(runbook.name);
      setFormDesc(runbook.description);
      setFormLayer(runbook.layer);
      setFormRisk(runbook.riskLevel);
      setFormVersion(runbook.version);
      setFormAutoApprove(runbook.autoApprove);
      setFormSteps([...runbook.steps]);
      setFormSafetyGuards([...runbook.safetyGuards]);
    } else {
      setEditingRunbook(null);
      setFormName('');
      setFormDesc('');
      setFormLayer('Application/Middleware');
      setFormRisk('medium');
      setFormVersion('v1.0.0');
      setFormAutoApprove(false);
      setFormSteps([
        {
          stepNumber: 1,
          action: 'Perform diagnostic health probe snapshot',
          validation: 'HTTP 200 OK response from health check endpoint',
          risk: 'low'
        },
        {
          stepNumber: 2,
          action: 'Apply target configuration patch or service reload',
          validation: 'Configuration reload signal acknowledged',
          risk: 'medium'
        }
      ]);
      setFormSafetyGuards(['Pre-check replication lag is below 250ms']);
    }
    setIsEditorModalOpen(true);
  };

  const handleAddStepToForm = () => {
    const nextNum = formSteps.length + 1;
    setFormSteps((prev) => [
      ...prev,
      {
        stepNumber: nextNum,
        action: '',
        validation: '',
        risk: 'low'
      }
    ]);
  };

  const handleRemoveStepFromForm = (index: number) => {
    const updated = formSteps.filter((_, idx) => idx !== index);
    const renumbered = updated.map((st, i) => ({ ...st, stepNumber: i + 1 }));
    setFormSteps(renumbered);
  };

  const handleUpdateStepInForm = (index: number, field: keyof RunbookStep, value: any) => {
    setFormSteps((prev) =>
      prev.map((st, idx) => (idx === index ? { ...st, [field]: value } : st))
    );
  };

  const handleSaveRunbook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || formSteps.length === 0) {
      setToast({
        message: 'Please provide runbook name and at least one execution step.',
        type: 'warning'
      });
      setTimeout(() => setToast(null), 3500);
      return;
    }

    if (editingRunbook) {
      // Version bump
      const vParts = formVersion.replace('v', '').split('.');
      const nextPatch = (parseInt(vParts[2] || '0', 10) + 1).toString();
      const updatedVersion = `v${vParts[0] || '1'}.${vParts[1] || '0'}.${nextPatch}`;

      const updates: Partial<Runbook> = {
        name: formName.trim(),
        description: formDesc.trim(),
        layer: formLayer,
        riskLevel: formRisk,
        version: updatedVersion,
        autoApprove: formRisk === 'high' ? false : formAutoApprove,
        steps: formSteps,
        safetyGuards: formSafetyGuards,
        lastUpdated: new Date().toISOString()
      };

      setRunbooks((prev) =>
        prev.map((rb) => (rb.id === editingRunbook.id ? { ...rb, ...updates } : rb))
      );
      await updateRunbookInDb(editingRunbook.id, updates, activeTenant.id);

      setToast({
        message: `Runbook '${formName}' updated to ${updatedVersion}.`,
        type: 'success'
      });
    } else {
      const newId = `rb-${Date.now().toString(36)}`;
      const newRb: Runbook = {
        id: newId,
        tenantId: activeTenant.id,
        name: formName.trim(),
        description: formDesc.trim(),
        layer: formLayer,
        riskLevel: formRisk,
        version: formVersion.trim() || 'v1.0.0',
        autoApprove: formRisk === 'high' ? false : formAutoApprove,
        steps: formSteps,
        safetyGuards: formSafetyGuards,
        successRatePercent: 100.0,
        averageDurationSeconds: 60,
        lastUpdated: new Date().toISOString(),
        author: `${roleDef.name} (${userRole})`,
        executionCount: 0
      };

      setRunbooks((prev) => [newRb, ...prev]);
      await addRunbookToDb(newRb);

      setToast({
        message: `Runbook '${formName}' published successfully.`,
        type: 'success'
      });
    }

    setIsEditorModalOpen(false);
    setTimeout(() => setToast(null), 3500);
  };

  // Custom Autonomous Remediation Agent Handlers
  const handleOpenDeployAgentWizard = (agentToEdit?: AutonomousRemediationAgent) => {
    if (!canEdit) {
      setToast({
        message: `Action Restricted: Role '${roleDef?.name || userRole}' has read-only permissions. Ops Engineer or higher required to deploy agents.`,
        type: 'warning',
      });
      setTimeout(() => setToast(null), 4000);
      return;
    }
    setEditingCustomAgent(agentToEdit || null);
    setIsDeployAgentWizardOpen(true);
  };

  const handleSaveCustomAgent = async (agent: AutonomousRemediationAgent) => {
    setCustomAgents((prev) => {
      const exists = prev.some((a) => a.id === agent.id);
      return exists ? prev.map((a) => (a.id === agent.id ? agent : a)) : [agent, ...prev];
    });
    await saveCustomAgentToDb(agent);
    setActiveTab('custom_agents');
    setToast({
      message: editingCustomAgent
        ? `Updated SOP trigger policy for agent '${agent.name}'.`
        : `Deployed autonomous agent '${agent.name}' with ${agent.sopRuleTrigger.conditions.length} armed SOP rule trigger${agent.sopRuleTrigger.conditions.length > 1 ? 's' : ''}.`,
      type: 'success',
    });
    setTimeout(() => setToast(null), 4500);
  };

  const handleChangeCustomAgentStatus = async (
    agent: AutonomousRemediationAgent,
    nextStatus: AutonomousRemediationAgent['status']
  ) => {
    if (!canEdit) return;
    setCustomAgents((prev) =>
      prev.map((a) => (a.id === agent.id ? { ...a, status: nextStatus } : a))
    );
    await updateCustomAgentInDb(agent.id, activeTenant.id, { status: nextStatus });
    setToast({
      message: `Agent '${agent.name}' is now ${nextStatus.toUpperCase()}.`,
      type: 'info',
    });
    setTimeout(() => setToast(null), 3500);
  };

  const handleDeleteCustomAgent = async (agent: AutonomousRemediationAgent) => {
    if (!canDelete) {
      setToast({
        message: 'Permission Restricted: Only Tenant Admins and Super Admins can remove deployed agents.',
        type: 'warning',
      });
      setTimeout(() => setToast(null), 4000);
      return;
    }
    setCustomAgents((prev) => prev.filter((a) => a.id !== agent.id));
    await deleteCustomAgentFromDb(agent.id, activeTenant.id);
    setToast({
      message: `Decommissioned custom agent '${agent.name}'.`,
      type: 'info',
    });
    setTimeout(() => setToast(null), 3500);
  };

  const handleSimulateCustomAgentTrigger = async (agent: AutonomousRemediationAgent) => {
    if (!canTrigger) {
      setToast({
        message: `Action Restricted: Role '${roleDef?.name || userRole}' cannot simulate agent remediation triggers.`,
        type: 'warning',
      });
      setTimeout(() => setToast(null), 4000);
      return;
    }

    const now = new Date();
    const timeFormatted = now.toTimeString().split(' ')[0].substring(0, 5);
    const matchedCond = agent.sopRuleTrigger.conditions[0];
    const newRemId = `REM-${Math.floor(10000 + Math.random() * 90000)}`;
    const requiresSignoff =
      agent.riskLevel === 'high' && agent.guardrails.requireApproverForHighRisk;

    const boundRb =
      runbooks.find((rb) => rb.id === agent.boundRunbookId) || runbooks[0];

    const auditSteps: RemediationAuditStep[] = (boundRb?.steps || []).map((st, idx) => ({
      stepNumber: st.stepNumber,
      action: st.action,
      validation: st.validation,
      risk: st.risk,
      status: requiresSignoff ? 'pending' : idx === 0 ? 'running' : 'pending',
      ...(requiresSignoff || idx !== 0 ? {} : { startedAt: timeFormatted }),
    }));

    const initialLogs = [
      `[${timeFormatted}] Custom Agent '${agent.name}' matched SOP rule trigger (${agent.sopRuleTrigger.matchLogic}: ${matchedCond ? `${matchedCond.metricSource} ${matchedCond.signalName} ${matchedCond.operator} ${matchedCond.threshold}` : 'SOP Rule'}).`,
      `[${timeFormatted}] Bound SOP: ${agent.boundSopTitle} (${agent.boundSopId}) | Canary cap: ${agent.guardrails.maxCanaryPercent}%.`,
      requiresSignoff
        ? `[${timeFormatted}] High-Risk Guardrail: Queued for Approver signoff prior to cluster execution.`
        : `[${timeFormatted}] Execution started in ${agent.guardrails.executionMode.replace('_', ' ')} mode.`,
    ];

    const newAction: RemediationAction = {
      id: newRemId,
      tenantId: activeTenant.id,
      runbookId: boundRb?.id || agent.boundSopId,
      runbookName: `[Agent: ${agent.name}] ${agent.boundSopTitle}`,
      targetLayer: agent.sopRuleTrigger.targetLayer,
      riskLevel: agent.riskLevel,
      status: requiresSignoff ? 'pending_approval' : 'running',
      targetResource: agent.sopRuleTrigger.clusterScope,
      triggeredBy: {
        name: agent.name,
        email: `${agent.id}@agents.healix.internal`,
        role: userRole,
      },
      triggeredAt: now.toISOString(),
      triggeredTimestamp: Date.now(),
      autoApproved: !requiresSignoff,
      outcomeSummary: requiresSignoff
        ? 'SOP trigger fired; awaiting Approver signoff.'
        : `Autonomous execution started across ${auditSteps.length} steps.`,
      rollbackAvailable: agent.guardrails.autoRollbackOnRegression,
      steps: auditSteps,
      logs: initialLogs,
    };

    const nextMatched = agent.triggersMatchedCount + 1;
    const nextHealed = requiresSignoff ? agent.successfulHealCount : agent.successfulHealCount + 1;
    setCustomAgents((prev) =>
      prev.map((a) =>
        a.id === agent.id
          ? {
              ...a,
              triggersMatchedCount: nextMatched,
              successfulHealCount: nextHealed,
              lastTriggeredAt: now.toISOString(),
            }
          : a
      )
    );
    await updateCustomAgentInDb(agent.id, activeTenant.id, {
      triggersMatchedCount: nextMatched,
      successfulHealCount: nextHealed,
      lastTriggeredAt: now.toISOString(),
    });

    setRemediations((prev) => [newAction, ...prev]);
    await addRemediationToDb(newAction);

    setToast({
      message: requiresSignoff
        ? `SOP trigger fired for '${agent.name}' (${newRemId}). Staged for Approver signoff.`
        : `SOP trigger fired for '${agent.name}' (${newRemId}). Remediation running with ${agent.guardrails.maxCanaryPercent}% canary cap.`,
      type: requiresSignoff ? 'warning' : 'success',
    });
    setTimeout(() => setToast(null), 4500);

    if (!requiresSignoff && auditSteps.length > 0) {
      simulateStepProgression(newRemId, auditSteps, initialLogs, newAction.runbookName);
    }
  };

  // Layer Icon Helper
  const getLayerIcon = (layer: string, className = 'w-3.5 h-3.5') => {
    if (layer.includes('Network')) return <Network className={className} />;
    if (layer.includes('Hardware')) return <Server className={className} />;
    if (layer.includes('Operating System') || layer.includes('OS')) return <Cpu className={className} />;
    if (layer.includes('Application')) return <Layers className={className} />;
    if (layer.includes('User Interface')) return <Laptop className={className} />;
    if (layer.includes('AI')) return <Bot className={className} />;
    return <Activity className={className} />;
  };

  // Risk Pill Helper (distinct dashed Risk family badge)
  const renderRiskPill = (risk: 'low' | 'medium' | 'high') => <RiskBadge risk={risk} />;

  // Status Pill Helper for Active Remediations (distinct full-pill Status family badge)
  const renderStatusPill = (status: RemediationStatus) => <StatusBadge status={status} />;

  return (
    <div className="space-y-6">
      {/* 1. REFERENCE HEADER & OVERSIZED STAT CARDS */}
      <ConsoleCard padding="lg" className="space-y-6">
        <ConsoleCardHeader
          title={
            <span className="inline-flex flex-wrap items-center gap-2.5">
              <span>Remediation &amp; Shadow Mode</span>
              {remediations.some((r) => r.isSeeded) && <DataSourceBadge source="demo" compact />}
            </span>
          }
          subtitle={`Autonomous L1/L2 runbooks with Shadow Mode ROI verification, blast-radius guards & rollback · ${roleDef?.name || userRole}`}
          action={
            <button
              type="button"
              id="btn-open-deploy-agent-wizard"
              onClick={() => handleOpenDeployAgentWizard()}
              className="h-10 px-5 rounded-full text-[13px] font-semibold bg-[var(--hx-text-primary)] text-[var(--hx-bg)] hover:opacity-90 flex items-center gap-2 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
            >
              <Bot className="w-4 h-4 text-[var(--hx-accent-primary)]" />
              <span>Deploy Custom Agent</span>
            </button>
          }
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <StatCard
            hero
            title="Pending Approval"
            subtitle="High-risk actions gated for dual signoff"
            value={pendingApprovalCount}
            delta={pendingApprovalCount > 0 ? 'Action needed' : 'Clear'}
            deltaLabel="Approval queue"
            deltaDirection={pendingApprovalCount > 0 ? 'down' : 'up'}
            metaLeft="RBAC human-in-the-loop gate"
            metaRight="Atomic lock"
          />
          <StatCard
            title="Active Executions"
            subtitle="Runbooks currently executing across fleet"
            value={runningCount}
            delta="Live"
            deltaLabel="Orchestrator"
            deltaDirection="neutral"
            metaLeft="Canary blast-radius guards"
            metaRight="Auto-rollback ready"
          />
          <StatCard
            title="Success Rate"
            subtitle="Completed runs passing health validation"
            value={`${successRate}%`}
            delta="SLA Met"
            deltaLabel="Verification checks"
            deltaDirection="up"
            metaLeft="Post-action telemetry checks"
            metaRight={`${remediations.length} total runs`}
          />
        </div>
      </ConsoleCard>

      {/* Notification Toast */}
      {toast && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs animate-in fade-in slide-in-from-top-2 ${
            toast.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
              : toast.type === 'warning'
              ? 'bg-amber-500/15 border-amber-500/30 text-amber-200'
              : toast.type === 'error'
              ? 'bg-rose-500/15 border-rose-500/30 text-rose-200'
              : 'bg-sky-500/15 border-sky-500/30 text-sky-200'
          }`}
        >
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

      {/* 2. SINGLE-ROW PILL SUB-NAVIGATION TABS */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Remediation Views"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[14px] bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]"
        >
          <button
            id="tab-btn-remediations"
            role="tab"
            aria-selected={activeTab === 'active_remediations'}
            onClick={() => setActiveTab('active_remediations')}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'active_remediations'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <Activity className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
            <span>Active Remediations</span>
            <span className="text-[11px] font-mono text-[var(--hx-text-dim)] tabular-nums">{remediations.length}</span>
          </button>

          <button
            id="tab-btn-shadow-mode"
            role="tab"
            aria-selected={activeTab === 'shadow_mode'}
            onClick={() => setActiveTab('shadow_mode')}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'shadow_mode'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <Eye className="w-3.5 h-3.5 text-[var(--hx-success)]" />
            <span>Shadow Mode ROI</span>
          </button>

          <button
            id="tab-btn-runbooks"
            role="tab"
            aria-selected={activeTab === 'runbooks'}
            onClick={() => setActiveTab('runbooks')}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'runbooks'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <Zap className="w-3.5 h-3.5 text-[var(--hx-accent-secondary)]" />
            <span>Runbook Library</span>
            <span className="text-[11px] font-mono text-[var(--hx-text-dim)] tabular-nums">{runbooks.length}</span>
          </button>

          <button
            id="tab-btn-playbook-editor"
            role="tab"
            aria-selected={activeTab === 'playbook_editor'}
            onClick={() => setActiveTab('playbook_editor')}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'playbook_editor'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <Workflow className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
            <span>Playbook Editor</span>
          </button>

          <button
            id="tab-btn-custom-agents"
            role="tab"
            aria-selected={activeTab === 'custom_agents'}
            onClick={() => setActiveTab('custom_agents')}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'custom_agents'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 text-[var(--hx-accent-violet)]" />
            <span>Custom Agents</span>
            <span className="text-[11px] font-mono text-[var(--hx-text-dim)] tabular-nums">{customAgents.length}</span>
          </button>

          <button
            id="tab-btn-agent-simulation"
            role="tab"
            aria-selected={activeTab === 'agent_simulation'}
            onClick={() => setActiveTab('agent_simulation')}
            className={`h-9 px-3.5 rounded-[10px] text-[13px] font-medium flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'agent_simulation'
                ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] border border-transparent'
            }`}
          >
            <Bot className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
            <span>AI Simulation</span>
          </button>
        </div>

        {activeTab === 'runbooks' && canEdit && (
          <button
            id="btn-create-runbook"
            onClick={() => handleOpenEditor()}
            className="h-10 px-5 rounded-full text-[13px] font-semibold bg-[var(--hx-text-primary)] text-[var(--hx-bg)] hover:opacity-90 flex items-center gap-1.5 cursor-pointer transition-opacity whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Runbook</span>
          </button>
        )}
      </div>

      {/* 3. TAB CONTENT: ACTIVE REMEDIATIONS TABLE */}
      {activeTab === 'active_remediations' && (
        <div className="space-y-5">
          {/* Filter Bar */}
          <div className="p-4 sm:p-5 rounded-[20px] bg-[var(--hx-surface)] border border-[var(--hx-border)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
              {/* Search */}
              <div className="relative flex-1 min-w-[200px] max-w-md">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--hx-text-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by ID, runbook, cluster, incident ID..."
                  className="w-full bg-[#0D0E14] border border-white/10 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500/50"
                />
              </div>

              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-sky-500/50 cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="pending_approval">Pending Approval</option>
                <option value="running">Running</option>
                <option value="succeeded">Succeeded</option>
                <option value="failed">Failed</option>
                <option value="rolled_back">Rolled Back</option>
              </select>

              {/* Risk Filter */}
              <select
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value)}
                className="bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-sky-500/50 cursor-pointer"
              >
                <option value="all">All Risk Levels</option>
                <option value="high">High Risk</option>
                <option value="medium">Medium Risk</option>
                <option value="low">Low Risk</option>
              </select>

              {/* Layer Filter */}
              <select
                value={layerFilter}
                onChange={(e) => setLayerFilter(e.target.value)}
                className="bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-sky-500/50 cursor-pointer"
              >
                <option value="all">All 6 Layers</option>
                <option value="Network">Network</option>
                <option value="Hardware & Resources">Hardware & Resources</option>
                <option value="Operating System">Operating System</option>
                <option value="Application/Middleware">Application/Middleware</option>
                <option value="User Interface">User Interface</option>
                <option value="AI/LLM Workloads">AI/LLM Workloads</option>
              </select>
            </div>

            <div className="text-xs text-zinc-400">
              Showing <strong className="text-white">{filteredRemediations.length}</strong> of {remediations.length} actions
            </div>
          </div>

          {/* Reference Table Styled Container */}
          <div className="rounded-[20px] bg-[var(--hx-surface)] border border-[var(--hx-border)] overflow-hidden" style={{ boxShadow: 'var(--hx-shadow-card)' }}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-[var(--hx-border)] bg-[var(--hx-surface-inset)] text-[11px] uppercase font-semibold text-[var(--hx-text-dim)] tracking-[0.06em]">
                    <th className="py-3.5 px-4 whitespace-nowrap">Action &amp; Status</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Runbook &amp; Target</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Incident</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Triggered By</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Approval</th>
                    <th className="py-3.5 px-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hx-border)] font-normal text-[var(--hx-text-secondary)]">
                  {filteredRemediations.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-zinc-500">
                        <Activity className="w-8 h-8 mx-auto mb-2 text-zinc-600" />
                        <p className="font-semibold text-xs">No remediation actions found.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredRemediations.map((rem) => {
                      const isPending = rem.status === 'pending_approval';
                      const riskColor =
                        rem.riskLevel === 'high'
                          ? 'text-rose-400'
                          : rem.riskLevel === 'medium'
                          ? 'text-amber-400'
                          : 'text-emerald-400';
                      const riskLabel =
                        rem.riskLevel === 'high' ? 'High' : rem.riskLevel === 'medium' ? 'Med' : 'Low';

                      return (
                        <tr
                          key={rem.id}
                          id={`remediation-row-${rem.id}`}
                          onClick={() => setSelectedAction(rem)}
                          className="hover:bg-white/[0.03] transition-colors cursor-pointer group"
                        >
                          {/* Action ID, Risk & Status */}
                          <td className="py-3.5 px-3 whitespace-nowrap align-top">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-semibold text-white tabular-nums whitespace-nowrap">{rem.id}</span>
                              {renderRiskPill(rem.riskLevel)}
                            </div>
                            <div className="mt-1.5">{renderStatusPill(rem.status)}</div>
                          </td>

                          {/* Runbook Name, Layer & Target Resource */}
                          <td className="py-3.5 px-3 max-w-[225px] align-top">
                            <div
                              className="font-semibold text-white group-hover:text-sky-300 transition-colors truncate"
                              title={rem.runbookName}
                            >
                              {rem.runbookName}
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 mt-1.5 min-w-0">
                              <LayerBadge layer={rem.targetLayer} />
                              <span className="font-mono text-zinc-400 truncate" title={rem.targetResource}>
                                {rem.targetResource}
                              </span>
                            </div>
                          </td>

                          {/* Linked Incident */}
                          <td className="py-3.5 px-3 max-w-[125px] align-top">
                            {rem.linkedIncidentId ? (
                              <div className="space-y-0.5 min-w-0">
                                <div className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-sky-400 whitespace-nowrap">
                                  <AlertOctagon className="w-3 h-3 shrink-0" />
                                  <span>{rem.linkedIncidentId}</span>
                                </div>
                                <div
                                  className="text-[11px] text-zinc-400 truncate"
                                  title={rem.linkedIncidentTitle}
                                >
                                  {rem.linkedIncidentTitle}
                                </div>
                              </div>
                            ) : (
                              <span className="text-zinc-500 text-[11px] whitespace-nowrap">Routine run</span>
                            )}
                          </td>

                          {/* Triggered By & Timestamp */}
                          <td className="py-3.5 px-3 whitespace-nowrap align-top">
                            <div className="text-zinc-200 font-medium truncate max-w-[115px]" title={rem.triggeredBy.name}>
                              {rem.triggeredBy.name}
                            </div>
                            <div className="text-[11px] text-zinc-500 font-mono tabular-nums mt-0.5">
                              {new Date(rem.triggeredTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </td>

                          {/* Approval State / Gate */}
                          <td className="py-3.5 px-3 whitespace-nowrap align-top">
                            {rem.autoApproved ? (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                                  <CheckCircle className="w-3 h-3 shrink-0" />
                                  Auto-Approved
                                </span>
                                <div className="text-[10px] text-zinc-500">Low/Med policy</div>
                              </div>
                            ) : rem.approvedBy ? (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-300">
                                  <ShieldCheck className="w-3 h-3 text-blue-400 shrink-0" />
                                  Approved
                                </span>
                                <div className="text-[10px] text-zinc-400 truncate max-w-[105px]" title={rem.approvedBy.name}>
                                  {rem.approvedBy.name}
                                </div>
                              </div>
                            ) : isPending ? (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400">
                                  <ShieldAlert className="w-3 h-3 shrink-0" />
                                  Gate Active
                                </span>
                                <div className="text-[10px] text-amber-300/75">Needs approver</div>
                              </div>
                            ) : (
                              <span className="text-zinc-500 text-[11px]">—</span>
                            )}
                          </td>

                          {/* Action Buttons (Approve / Audit / Rollback) */}
                          <td className="py-3.5 px-3 text-right whitespace-nowrap align-top" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1.5">
                              {/* If Pending Approval: Show Approve button for Approver/Tenant Admin, or Disabled for Ops Engineer */}
                              {isPending && (
                                <>
                                  {canApprove ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        id={`btn-approve-${rem.id}`}
                                        onClick={() => handleApproveAction(rem)}
                                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1 shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
                                        title="Approve & Execute Runbook"
                                      >
                                        <Check className="w-3 h-3 shrink-0" />
                                        <span>Approve</span>
                                      </button>
                                      <button
                                        id={`btn-reject-${rem.id}`}
                                        onClick={() => handleRejectAction(rem)}
                                        className="p-1 rounded-lg hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 border border-white/10 transition-colors cursor-pointer shrink-0"
                                        title="Reject Execution"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[11px] text-amber-300 whitespace-nowrap shrink-0">
                                      <Lock className="w-3 h-3 shrink-0" />
                                      <span>Signoff Req.</span>
                                    </span>
                                  )}
                                </>
                              )}

                              {/* Rollback button if completed/failed and rollback available */}
                              {(rem.status === 'succeeded' || rem.status === 'failed') && rem.rollbackAvailable && canTrigger && (
                                <button
                                  id={`btn-rollback-${rem.id}`}
                                  onClick={() => handleTriggerRollback(rem)}
                                  className="px-2 py-1 rounded-lg text-[11px] font-medium bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border border-sky-500/25 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                  title="Initiate Rollback compensation"
                                >
                                  <RotateCcw className="w-3 h-3 shrink-0" />
                                  <span>Rollback</span>
                                </button>
                              )}

                              {/* View Audit Trail button */}
                              <button
                                onClick={() => setSelectedAction(rem)}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/[0.04] hover:bg-white/[0.1] text-zinc-300 hover:text-white border border-white/10 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <History className="w-3 h-3 shrink-0" />
                                <span>Audit</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 4. TAB CONTENT: RUNBOOK LIBRARY */}
      {activeTab === 'runbooks' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="p-4 rounded-xl bg-[#07080D] border border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
              <div className="relative flex-1 min-w-[200px] max-w-md">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search runbook name, description, author..."
                  className="w-full bg-[#0D0E14] border border-white/10 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500/50"
                />
              </div>

              {/* Risk Filter */}
              <select
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value)}
                className="bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-sky-500/50 cursor-pointer"
              >
                <option value="all">All Risk Levels</option>
                <option value="high">High Risk</option>
                <option value="medium">Medium Risk</option>
                <option value="low">Low Risk</option>
              </select>

              {/* Layer Filter */}
              <select
                value={layerFilter}
                onChange={(e) => setLayerFilter(e.target.value)}
                className="bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-sky-500/50 cursor-pointer"
              >
                <option value="all">All 6 Layers</option>
                <option value="Network">Network</option>
                <option value="Hardware & Resources">Hardware & Resources</option>
                <option value="Operating System">Operating System</option>
                <option value="Application/Middleware">Application/Middleware</option>
                <option value="User Interface">User Interface</option>
                <option value="AI/LLM Workloads">AI/LLM Workloads</option>
              </select>
            </div>

            <div className="text-xs text-zinc-400">
              Showing <strong className="text-white">{filteredRunbooks.length}</strong> of {runbooks.length} runbooks
            </div>
          </div>

          {/* Runbooks Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredRunbooks.map((rb) => (
              <div
                key={rb.id}
                id={`runbook-card-${rb.id}`}
                className="rounded-2xl p-5 bg-[#07080D] border border-white/10 hover:border-sky-500/40 transition-all flex flex-col justify-between space-y-4 group shadow-[0_4px_20px_rgba(0,0,0,0.3)]"
              >
                <div className="space-y-3">
                  {/* Card Top: Layer, Risk Pill & Version */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-white/5 text-zinc-300 border border-white/10">
                        {getLayerIcon(rb.layer, 'w-3 h-3 text-sky-400')}
                        <span>{rb.layer}</span>
                      </span>
                      {renderRiskPill(rb.riskLevel)}
                    </div>

                    <span className="text-[10px] font-mono text-zinc-400 bg-white/5 px-2 py-0.5 rounded border border-white/5">
                      {rb.version}
                    </span>
                  </div>

                  {/* Title & Description */}
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-bold text-white group-hover:text-sky-200 transition-colors leading-snug">
                      {rb.name}
                    </h3>
                    <p className="text-xs text-zinc-400 leading-relaxed line-clamp-3">
                      {rb.description}
                    </p>
                  </div>

                  {/* Ordered Step Preview */}
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[10px] uppercase font-bold text-zinc-500 flex items-center justify-between">
                      <span>Ordered Steps ({rb.steps.length})</span>
                      <span className="text-emerald-400 font-mono">{rb.successRatePercent}% Success</span>
                    </div>

                    <div className="space-y-1">
                      {rb.steps.slice(0, 3).map((st) => (
                        <div key={st.stepNumber} className="p-2 rounded-lg bg-[#0D0E14] border border-white/5 text-[11px] flex items-start gap-2">
                          <span className="w-4 h-4 rounded bg-white/10 flex items-center justify-center font-mono font-bold text-zinc-300 text-[11px] shrink-0 mt-0.5">
                            {st.stepNumber}
                          </span>
                          <span className="text-zinc-300 truncate">{st.action}</span>
                        </div>
                      ))}
                      {rb.steps.length > 3 && (
                        <div className="text-[10px] text-zinc-500 text-center font-mono">
                          +{rb.steps.length - 3} more steps
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Safety Guards Tag */}
                  {rb.safetyGuards.length > 0 && (
                    <div className="text-[10px] text-zinc-400 flex items-center gap-1 pt-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">{rb.safetyGuards[0]}</span>
                    </div>
                  )}
                </div>

                {/* Card Bottom: Auto-Approve Toggle & Trigger CTA */}
                <div className="pt-3 border-t border-white/10 space-y-3">
                  {/* Auto-Approve Policy Switch for Tenant Admins */}
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="text-zinc-400 text-[11px]">Auto-Approve:</span>
                      {rb.riskLevel === 'high' ? (
                        <span className="text-[10px] text-rose-300/80 font-semibold flex items-center gap-0.5">
                          <Lock className="w-2.5 h-2.5" /> High Risk Locked
                        </span>
                      ) : (
                        <span className={`text-[10px] font-bold ${rb.autoApprove ? 'text-emerald-400' : 'text-zinc-400'}`}>
                          {rb.autoApprove ? 'Enabled' : 'Disabled'}
                        </span>
                      )}
                    </div>

                    {rb.riskLevel !== 'high' && (
                      <button
                        onClick={() => handleToggleAutoApprove(rb)}
                        disabled={!canToggleAuto}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          rb.autoApprove ? 'bg-emerald-600' : 'bg-zinc-700'
                        } ${!canToggleAuto ? 'opacity-50 cursor-not-allowed' : ''}`}
                        title={canToggleAuto ? 'Toggle Auto-Approve for Tenant' : 'Tenant Admin only'}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                            rb.autoApprove ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    )}
                  </div>

                  {/* Actions: Edit and Trigger */}
                  <div className="flex items-center gap-2">
                    {canEdit && (
                      <button
                        onClick={() => handleOpenEditor(rb)}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white border border-white/10 flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Steps</span>
                      </button>
                    )}

                    <button
                      id={`btn-trigger-${rb.id}`}
                      onClick={() => handleOpenTriggerModal(rb)}
                      disabled={!canTrigger}
                      className={`flex-1 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer ${
                        canTrigger
                          ? 'bg-gradient-to-r from-[#3B82F6] to-[#006CFF] hover:from-[#2563EB] hover:to-[#6D28D9] text-white'
                          : 'bg-[#0B0D14] text-zinc-500 cursor-not-allowed'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Run Playbook</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4.5 TAB CONTENT: REAL-TIME AI AGENT REMEDIATION SIMULATION */}
      {activeTab === 'agent_simulation' && (
        <AgentRemediationSimulation />
      )}

      {/* 4.6 TAB CONTENT: SHADOW MODE AUTO-PILOT & VERIFIED ROI */}
      {activeTab === 'shadow_mode' && (
        <ShadowModePanel
          tenant={activeTenant}
          userRole={userRole}
          canToggleAuto={canToggleAuto}
          onNotify={(message, type = 'info') => {
            setToast({ message, type });
            setTimeout(() => setToast(null), 4000);
          }}
        />
      )}

      {/* 4.7 TAB CONTENT: CUSTOM AUTONOMOUS REMEDIATION AGENTS */}
      {activeTab === 'custom_agents' && (
        <CustomAgentsRegistryPanel
          agents={customAgents}
          userRole={userRole}
          canEdit={canEdit}
          canDelete={canDelete}
          onOpenDeployWizard={() => handleOpenDeployAgentWizard()}
          onEditAgent={(agent) => handleOpenDeployAgentWizard(agent)}
          onChangeAgentStatus={handleChangeCustomAgentStatus}
          onSimulateTrigger={handleSimulateCustomAgentTrigger}
          onDeleteAgent={handleDeleteCustomAgent}
        />
      )}

      {/* 4.8 TAB CONTENT: VISUAL DRAG-AND-DROP PLAYBOOK EDITOR */}
      {activeTab === 'playbook_editor' && (
        <PlaybookEditorPanel
          userRole={userRole}
          activeTenant={activeTenant}
          onNotify={(message, type = 'info') => {
            setToast({ message, type });
            setTimeout(() => setToast(null), 4000);
          }}
        />
      )}

      {/* 5. AUDIT TRAIL MODAL (Detailed Execution History) */}
      {selectedAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[#07080D] border border-white/15 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-6 shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-white/10 pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-sky-400">{selectedAction.id}</span>
                  {renderRiskPill(selectedAction.riskLevel)}
                  {renderStatusPill(selectedAction.status)}
                </div>
                <h2 className="text-lg font-bold text-white leading-tight">
                  {selectedAction.runbookName}
                </h2>
                <div className="flex items-center gap-2 text-xs text-zinc-400 font-mono">
                  {getLayerIcon(selectedAction.targetLayer, 'w-3.5 h-3.5 text-sky-400')}
                  <span>{selectedAction.targetLayer}</span>
                  <span>•</span>
                  <span>Target: {selectedAction.targetResource}</span>
                </div>
              </div>

              <button
                onClick={() => setSelectedAction(null)}
                className="p-1.5 hover:bg-white/10 rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Signature & Timing Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
              {/* Trigger Signature */}
              <div className="p-3 rounded-xl bg-[#0D0E14] border border-white/5 space-y-1">
                <div className="text-[10px] uppercase font-bold text-zinc-500">Initiated By</div>
                <div className="font-semibold text-white">{selectedAction.triggeredBy.name}</div>
                <div className="text-[10px] text-zinc-400 font-mono">{selectedAction.triggeredBy.role}</div>
                <div className="text-[10px] text-zinc-500 font-mono pt-1">
                  {new Date(selectedAction.triggeredTimestamp).toLocaleString()}
                </div>
              </div>

              {/* Approval Signature */}
              <div className="p-3 rounded-xl bg-[#0D0E14] border border-white/5 space-y-1">
                <div className="text-[10px] uppercase font-bold text-zinc-500">Approval Authority</div>
                {selectedAction.autoApproved ? (
                  <>
                    <div className="font-semibold text-emerald-400 flex items-center gap-1">
                      <CheckCircle className="w-3 h-3" /> Auto-Approved
                    </div>
                    <div className="text-[10px] text-zinc-400">Pre-authorized Low/Med Policy</div>
                  </>
                ) : selectedAction.approvedBy ? (
                  <>
                    <div className="font-semibold text-blue-300">{selectedAction.approvedBy.name}</div>
                    <div className="text-[10px] text-zinc-400 font-mono">{selectedAction.approvedBy.role}</div>
                    <div className="text-[10px] text-zinc-500 font-mono pt-1">
                      {selectedAction.approvedAt ? new Date(selectedAction.approvedAt).toLocaleTimeString() : 'Approved'}
                    </div>
                  </>
                ) : (
                  <div className="text-amber-400 font-semibold flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5" /> Awaiting Authorization
                  </div>
                )}
              </div>

              {/* Outcome & Duration */}
              <div className="p-3 rounded-xl bg-[#0D0E14] border border-white/5 space-y-1 sm:col-span-2 md:col-span-1">
                <div className="text-[10px] uppercase font-bold text-zinc-500">Execution Result</div>
                <div className="font-semibold text-white capitalize">{selectedAction.status.replace('_', ' ')}</div>
                <div className="text-[10px] text-zinc-400 font-mono">
                  Duration: {selectedAction.durationSeconds ? `${selectedAction.durationSeconds}s` : 'In Progress'}
                </div>
                {selectedAction.linkedIncidentId && (
                  <div className="text-[10px] text-sky-400 font-mono pt-1">
                    Incident: {selectedAction.linkedIncidentId}
                  </div>
                )}
              </div>
            </div>

            {/* Step-by-Step Progress & Validation Logs */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
                <Sliders className="w-3.5 h-3.5 text-sky-400" />
                <span>Ordered Execution Step Audit ({selectedAction.steps.length} Steps)</span>
              </h3>

              <div className="space-y-2">
                {selectedAction.steps.map((st) => (
                  <div
                    key={st.stepNumber}
                    className="p-3 rounded-xl bg-[#0D0E14] border border-white/5 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-semibold text-white">
                        <span className="w-5 h-5 rounded-md bg-white/10 flex items-center justify-center font-mono text-[10px]">
                          {st.stepNumber}
                        </span>
                        <span>{st.action}</span>
                      </div>

                      <span
                        className={`text-[11px] uppercase font-bold px-2 py-0.5 rounded ${
                          st.status === 'completed'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : st.status === 'running'
                            ? 'bg-blue-500/20 text-blue-300'
                            : st.status === 'failed'
                            ? 'bg-rose-500/20 text-rose-300'
                            : st.status === 'rolled_back'
                            ? 'bg-sky-500/20 text-sky-300'
                            : 'bg-zinc-700 text-zinc-400'
                        }`}
                      >
                        {st.status}
                      </span>
                    </div>

                    {st.validation && (
                      <div className="text-[11px] text-zinc-400 font-mono pl-7">
                        Validation: {st.validation}
                      </div>
                    )}

                    {st.logOutput && (
                      <div className="p-2 rounded bg-black/40 text-[10px] font-mono text-emerald-400/90 border border-emerald-500/25">
                        {st.logOutput}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Live Console Output / Audit Logs */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
                <Terminal className="w-3.5 h-3.5 text-sky-400" />
                <span>Forensic Terminal Audit Stream</span>
              </h3>
              <div className="p-3.5 rounded-xl bg-[#09070D] border border-white/10 font-mono text-[11px] text-zinc-300 space-y-1 max-h-44 overflow-y-auto">
                {selectedAction.logs.map((log, idx) => (
                  <div key={idx} className="leading-relaxed">
                    {log}
                  </div>
                ))}
              </div>
            </div>

            {/* Rollback Details if applicable */}
            {selectedAction.rollbackAt && (
              <div className="p-3.5 rounded-xl bg-sky-950/30 border border-sky-500/30 space-y-1 text-xs text-sky-200">
                <div className="font-bold flex items-center gap-1.5">
                  <RotateCcw className="w-4 h-4 text-sky-400" />
                  <span>Compensating Rollback Executed</span>
                </div>
                <div className="text-[11px] text-zinc-400">
                  Triggered by: {selectedAction.rollbackTriggeredBy?.name} at {new Date(selectedAction.rollbackAt).toLocaleString()}
                </div>
                <div className="text-[11px] text-sky-300">
                  Reason: {selectedAction.rollbackReason}
                </div>
              </div>
            )}

            {/* Footer Action Bar */}
            <div className="pt-2 border-t border-white/10 flex items-center justify-between">
              {/* Approval button inside modal if pending */}
              {selectedAction.status === 'pending_approval' && canApprove ? (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleApproveAction(selectedAction)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Authorize & Launch</span>
                  </button>
                  <button
                    onClick={() => handleRejectAction(selectedAction)}
                    className="px-3 py-2 rounded-xl text-xs font-semibold bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 border border-rose-500/30 cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              ) : selectedAction.rollbackAvailable && canTrigger ? (
                <button
                  onClick={() => {
                    setSelectedAction(null);
                    handleTriggerRollback(selectedAction);
                  }}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/40 flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Initiate Rollback</span>
                </button>
              ) : (
                <div />
              )}

              <button
                onClick={() => setSelectedAction(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-white border border-white/10 cursor-pointer"
              >
                Close Audit View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. TRIGGER RUNBOOK MODAL */}
      {isTriggerModalOpen && triggerRunbook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[#07080D] border border-white/15 rounded-2xl w-full max-w-lg p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-white/10 pb-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Play className="w-4 h-4 text-emerald-400" />
                  <h2 className="text-base font-bold text-white">Execute Runbook Playbook</h2>
                </div>
                <div className="text-xs text-zinc-400">{triggerRunbook.name}</div>
              </div>
              <button
                onClick={() => setIsTriggerModalOpen(false)}
                className="p-1 hover:bg-white/10 rounded text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Runbook Meta Notice */}
            <div className="p-3 rounded-xl bg-[#0D0E14] border border-white/5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Target Layer:</span>
                <span className="font-mono text-white flex items-center gap-1">
                  {getLayerIcon(triggerRunbook.layer, 'w-3 h-3 text-sky-400')}
                  {triggerRunbook.layer}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Risk Level:</span>
                {renderRiskPill(triggerRunbook.riskLevel)}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Approval Policy:</span>
                <span className="font-semibold text-zinc-300">
                  {triggerRunbook.riskLevel === 'high'
                    ? 'Mandatory Approver Signoff'
                    : triggerRunbook.autoApprove
                    ? 'Auto-Approved (Immediate Run)'
                    : 'Standard Execution'}
                </span>
              </div>
            </div>

            {/* Input Fields */}
            <div className="space-y-3 text-xs">
              <div className="space-y-1.5">
                <label className="font-semibold text-zinc-300">Target Resource / Endpoint *</label>
                <input
                  type="text"
                  value={targetResourceInput}
                  onChange={(e) => setTargetResourceInput(e.target.value)}
                  placeholder="e.g. rds-aurora-postgres-primary.us-east-1"
                  className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-white font-mono placeholder-zinc-600 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-zinc-300">Linked Incident ID (Optional)</label>
                <input
                  type="text"
                  value={linkedIncidentInput}
                  onChange={(e) => setLinkedIncidentInput(e.target.value)}
                  placeholder="e.g. INC-7821"
                  className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-white font-mono placeholder-zinc-600 focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            {/* Approval Gate Warning for Ops Engineer on High-Risk */}
            {triggerRunbook.riskLevel === 'high' && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-200">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  <strong>High-Risk Action Gate:</strong> Because this runbook touches critical infrastructure, it will be queued in <code>pending_approval</code> status until an authorized Approver or Tenant Admin signs off.
                </span>
              </div>
            )}

            {/* Modal Buttons */}
            <div className="pt-3 border-t border-white/10 flex items-center justify-end gap-2">
              <button
                onClick={() => setIsTriggerModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-white border border-white/10"
              >
                Cancel
              </button>
              <button
                id="btn-confirm-trigger"
                onClick={handleExecuteTrigger}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#3B82F6] to-[#006CFF] hover:from-[#2563EB] hover:to-[#6D28D9] text-white shadow-md flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{triggerRunbook.riskLevel === 'high' ? 'Stage for Approval' : 'Trigger Immediately'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. RUNBOOK EDITOR MODAL (Add / Edit Ordered Steps) */}
      {isEditorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <form
            onSubmit={handleSaveRunbook}
            className="bg-[#07080D] border border-white/15 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-white/10 pb-3">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-sky-400" />
                  <span>{editingRunbook ? `Edit Runbook (${editingRunbook.version})` : 'Create New Runbook'}</span>
                </h2>
                <div className="text-xs text-zinc-400">Configure ordered execution steps, target layer, and risk level</div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditorModalOpen(false)}
                className="p-1 hover:bg-white/10 rounded text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Basic Info */}
            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-zinc-300">Runbook Name *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Redis Cluster Memory Flush & Replica Sync"
                  className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-white placeholder-zinc-600 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-zinc-300">Description</label>
                <textarea
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Detailed playbook procedure overview and expected system response..."
                  className="w-full bg-[#0D0E14] border border-white/10 rounded-xl p-3 text-white placeholder-zinc-600 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-300">Target Layer</label>
                  <select
                    value={formLayer}
                    onChange={(e) => setFormLayer(e.target.value as ObservabilityLayer)}
                    className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-sky-500 cursor-pointer"
                  >
                    <option value="Network">Network</option>
                    <option value="Hardware & Resources">Hardware & Resources</option>
                    <option value="Operating System">Operating System</option>
                    <option value="Application/Middleware">Application/Middleware</option>
                    <option value="User Interface">User Interface</option>
                    <option value="AI/LLM Workloads">AI/LLM Workloads</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-zinc-300">Risk Level</label>
                  <select
                    value={formRisk}
                    onChange={(e) => setFormRisk(e.target.value as 'low' | 'medium' | 'high')}
                    className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-sky-500 cursor-pointer"
                  >
                    <option value="low">Low Risk</option>
                    <option value="medium">Medium Risk</option>
                    <option value="high">High Risk (Requires Approver)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-zinc-300">Initial Version</label>
                  <input
                    type="text"
                    value={formVersion}
                    onChange={(e) => setFormVersion(e.target.value)}
                    className="w-full bg-[#0D0E14] border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>
            </div>

            {/* Ordered Steps Editor */}
            <div className="space-y-3 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                  Ordered Execution Steps ({formSteps.length})
                </label>
                <button
                  type="button"
                  onClick={handleAddStepToForm}
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-sky-600/20 hover:bg-sky-600/30 text-sky-300 border border-sky-500/30 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Step</span>
                </button>
              </div>

              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {formSteps.map((step, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-[#0D0E14] border border-white/5 space-y-2 text-xs relative group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-sky-400 text-[11px]">
                        Step {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveStepFromForm(idx)}
                        className="text-zinc-500 hover:text-rose-400 p-1"
                        title="Remove step"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <input
                        type="text"
                        required
                        value={step.action}
                        onChange={(e) => handleUpdateStepInForm(idx, 'action', e.target.value)}
                        placeholder="Action command or procedure (e.g. kubectl rollout restart deployment/...)"
                        className="w-full bg-[#07080D] border border-white/10 rounded-lg px-2.5 py-1.5 text-white placeholder-zinc-600 focus:outline-none focus:border-sky-500 font-mono text-[11px]"
                      />
                      <input
                        type="text"
                        value={step.validation}
                        onChange={(e) => handleUpdateStepInForm(idx, 'validation', e.target.value)}
                        placeholder="Validation criteria (e.g. Healthcheck HTTP 200 OK latency < 100ms)"
                        className="w-full bg-[#07080D] border border-white/10 rounded-lg px-2.5 py-1.5 text-zinc-300 placeholder-zinc-600 focus:outline-none focus:border-sky-500 font-mono text-[10px]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-3 border-t border-white/10 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditorModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-white border border-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#3B82F6] to-[#006CFF] hover:from-[#2563EB] hover:to-[#6D28D9] text-white shadow-md cursor-pointer"
              >
                {editingRunbook ? 'Save Changes' : 'Create Runbook'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 8. ROLLBACK REASON MODAL */}
      {rollbackAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[#07080D] border border-white/15 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-sky-400">
              <RotateCcw className="w-5 h-5" />
              <h2 className="text-base font-bold text-white">Initiate Runbook Rollback</h2>
            </div>

            <p className="text-xs text-zinc-300">
              You are executing a compensating rollback for action <strong className="text-white font-mono">{rollbackAction.id}</strong> ({rollbackAction.runbookName}).
            </p>

            <div className="space-y-1.5 text-xs">
              <label className="font-semibold text-zinc-300">Rollback Justification / Reason *</label>
              <textarea
                rows={3}
                required
                value={rollbackReason}
                onChange={(e) => setRollbackReason(e.target.value)}
                placeholder="Reason for rolling back changes to target infrastructure..."
                className="w-full bg-[#0D0E14] border border-white/10 rounded-xl p-3 text-white placeholder-zinc-600 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="pt-3 border-t border-white/10 flex items-center justify-end gap-2 text-xs">
              <button
                onClick={() => setRollbackAction(null)}
                className="px-3.5 py-1.5 rounded-xl font-semibold bg-white/5 hover:bg-white/10 text-white border border-white/10"
              >
                Cancel
              </button>
              <button
                id="btn-confirm-rollback"
                onClick={handleConfirmRollback}
                className="px-4 py-1.5 rounded-xl font-bold bg-sky-600 hover:bg-sky-500 text-white shadow-md cursor-pointer flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Confirm Rollback</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 9. DEPLOY CUSTOM AUTONOMOUS AGENT WIZARD MODAL */}
      <DeployCustomAgentWizardModal
        isOpen={isDeployAgentWizardOpen}
        onClose={() => {
          setIsDeployAgentWizardOpen(false);
          setEditingCustomAgent(null);
        }}
        onDeployAgent={handleSaveCustomAgent}
        tenant={activeTenant}
        userRole={userRole}
        availableSops={availableSops}
        availableRunbooks={runbooks}
        editingAgent={editingCustomAgent}
      />
    </div>
  );
};
