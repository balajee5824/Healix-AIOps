import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Zap,
  Search,
  GitBranch,
  ShieldCheck,
  Wrench,
  RotateCw,
  HeartPulse,
  Bell,
  Play,
  Square,
  RotateCcw,
  Plus,
  Copy,
  Trash2,
  Save,
  History,
  LayoutGrid,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Layers,
  X,
  ZoomIn,
  ZoomOut,
  ArrowRight,
  Link2,
  Unlink,
  BookTemplate,
  Sparkles,
  Loader2,
  Lock,
  Check,
  Sliders,
  Terminal,
  ChevronDown,
} from 'lucide-react';
import { ObservabilityLayer, Tenant, UserRole } from '../../types';
import {
  PlaybookEdge,
  PlaybookEdgeBranch,
  PlaybookExecutionLogEntry,
  PlaybookNode,
  PlaybookNodeExecState,
  PlaybookNodeType,
  PlaybookValidationIssue,
  PlaybookVersionSnapshot,
  RemediationPlaybook,
} from '../../types/playbookEditor';
import {
  PLAYBOOK_NODE_PALETTE,
  PLAYBOOK_TEMPLATES,
  createNodeByType,
  getNodeMeta,
  loadSavedPlaybooks,
  savePlaybooks,
  ensurePlaybooksSeeded,
  subscribePlaybooks,
  savePlaybookToDb,
  deletePlaybookFromDb,
  validatePlaybook,
} from '../../lib/playbookEditorData';
import { auth } from '../../lib/firebase';
import { canApproveHighRisk, canManageRunbooks } from '../../lib/remediationData';
import { DataSourceBadge } from '../ui/DataSourceBadge';

interface PlaybookEditorPanelProps {
  userRole: UserRole;
  activeTenant: Tenant;
  onNotify?: (message: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

const NODE_W = 228;
const NODE_H = 104;
const GRID_SNAP = 16;

const LAYER_OPTIONS: ObservabilityLayer[] = [
  'Database',
  'Operating System',
  'Networking',
  'Application/Middleware',
  'Storage/Database',
  'Infrastructure/Virtualization',
  'Compute',
  'Cloud',
  'AI/LLM Workloads',
];

function renderNodeIcon(type: PlaybookNodeType, className = 'w-4 h-4') {
  switch (type) {
    case 'trigger':
      return <Zap className={className} />;
    case 'diagnostic':
      return <Search className={className} />;
    case 'condition':
      return <GitBranch className={className} />;
    case 'approval':
      return <ShieldCheck className={className} />;
    case 'remediation':
      return <Wrench className={className} />;
    case 'restart':
      return <RotateCw className={className} />;
    case 'health_check':
      return <HeartPulse className={className} />;
    case 'notify':
      return <Bell className={className} />;
  }
}

function getSourcePort(node: PlaybookNode, branch: PlaybookEdgeBranch): { x: number; y: number } {
  if (node.type === 'condition') {
    if (branch === 'true') return { x: node.x + NODE_W, y: node.y + 39 };
    if (branch === 'false') return { x: node.x + NODE_W, y: node.y + 73 };
  }
  return { x: node.x + NODE_W, y: node.y + NODE_H / 2 };
}

function getTargetPort(node: PlaybookNode): { x: number; y: number } {
  return { x: node.x, y: node.y + NODE_H / 2 };
}

function buildBezierPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.max(56, Math.abs(x2 - x1) * 0.45);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

function bumpSemver(version: string, kind: 'patch' | 'minor' | 'major'): string {
  const clean = version.replace(/^v/, '');
  const parts = clean.split('.').map((p) => Number.parseInt(p, 10) || 0);
  const [maj = 1, min = 0, pat = 0] = parts;
  if (kind === 'major') return `v${maj + 1}.0.0`;
  if (kind === 'minor') return `v${maj}.${min + 1}.0`;
  return `v${maj}.${min}.${pat + 1}`;
}

function clonePlaybookGraph(pb: RemediationPlaybook): { nodes: PlaybookNode[]; edges: PlaybookEdge[] } {
  return {
    nodes: pb.nodes.map((n) => ({
      ...n,
      config: { ...n.config, retry: { ...n.config.retry } },
    })),
    edges: pb.edges.map((e) => ({ ...e })),
  };
}

function autoLayoutGraph(nodes: PlaybookNode[], edges: PlaybookEdge[]): PlaybookNode[] {
  if (nodes.length === 0) return nodes;
  const triggers = nodes.filter((n) => n.type === 'trigger');
  const roots = triggers.length > 0 ? [triggers[0].id] : [nodes[0].id];

  const depthMap = new Map<string, number>();
  const queue: string[] = [];
  roots.forEach((id) => {
    depthMap.set(id, 0);
    queue.push(id);
  });

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currDepth = depthMap.get(curr) ?? 0;
    for (const edge of edges) {
      if (edge.sourceId === curr) {
        const prevDepth = depthMap.get(edge.targetId);
        if (prevDepth === undefined || prevDepth < currDepth + 1) {
          if (currDepth + 1 <= nodes.length) {
            depthMap.set(edge.targetId, currDepth + 1);
            queue.push(edge.targetId);
          }
        }
      }
    }
  }

  // Place disconnected nodes after max depth
  let maxDepth = 0;
  depthMap.forEach((d) => {
    if (d > maxDepth) maxDepth = d;
  });
  nodes.forEach((n) => {
    if (!depthMap.has(n.id)) {
      depthMap.set(n.id, maxDepth + 1);
    }
  });

  const columns = new Map<number, PlaybookNode[]>();
  nodes.forEach((n) => {
    const d = depthMap.get(n.id) ?? 0;
    const list = columns.get(d) ?? [];
    list.push(n);
    columns.set(d, list);
  });

  const positioned = new Map<string, { x: number; y: number }>();
  const colSpacing = 272;
  const rowSpacing = 148;
  columns.forEach((colNodes, depth) => {
    const totalH = colNodes.length * rowSpacing;
    const startY = Math.max(48, Math.round((240 - totalH / 2) / GRID_SNAP) * GRID_SNAP);
    colNodes.forEach((n, idx) => {
      positioned.set(n.id, {
        x: 32 + depth * colSpacing,
        y: startY + idx * rowSpacing,
      });
    });
  });

  return nodes.map((n) => {
    const pos = positioned.get(n.id);
    return pos ? { ...n, x: pos.x, y: pos.y } : n;
  });
}

function getExecBadgeClass(state: PlaybookNodeExecState): string {
  switch (state) {
    case 'running':
      return 'bg-sky-500/20 text-sky-400 border-sky-500/40';
    case 'completed':
      return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40';
    case 'failed':
      return 'bg-rose-500/20 text-rose-400 border-rose-500/40';
    case 'awaiting_approval':
      return 'bg-amber-500/20 text-amber-400 border-amber-500/40';
    case 'skipped':
      return 'bg-slate-500/15 text-[var(--hx-text-dim)] border-[var(--hx-border)]';
    case 'pending':
      return 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30';
    default:
      return '';
  }
}

function getExecLabel(state: PlaybookNodeExecState): string {
  switch (state) {
    case 'running':
      return 'Running';
    case 'completed':
      return 'Completed';
    case 'failed':
      return 'Failed';
    case 'awaiting_approval':
      return 'Awaiting Approval';
    case 'skipped':
      return 'Skipped';
    case 'pending':
      return 'Pending';
    default:
      return 'Idle';
  }
}

function getNodeCardBorderClass(
  state: PlaybookNodeExecState,
  isSelected: boolean,
  hasValidationError: boolean,
  hasValidationWarning: boolean
): string {
  if (state === 'running') return 'border-sky-400 ring-2 ring-sky-400/35';
  if (state === 'completed') return 'border-emerald-500/70 ring-1 ring-emerald-500/25';
  if (state === 'failed') return 'border-rose-500/80 ring-2 ring-rose-500/30';
  if (state === 'awaiting_approval') return 'border-amber-400/80 ring-2 ring-amber-400/35';
  if (isSelected) return 'border-[var(--hx-accent-primary)] ring-2 ring-[var(--hx-accent-primary)]/25';
  if (hasValidationError) return 'border-rose-500/70';
  if (hasValidationWarning) return 'border-amber-500/60';
  return 'border-[var(--hx-border-strong)] hover:border-[var(--hx-accent-primary)]/60';
}

export const PlaybookEditorPanel: React.FC<PlaybookEditorPanelProps> = ({
  userRole,
  activeTenant,
  onNotify,
}) => {
  const canEdit = canManageRunbooks(userRole);
  const canApprove = canApproveHighRisk(userRole);

  const [playbooks, setPlaybooks] = useState<RemediationPlaybook[]>(() =>
    loadSavedPlaybooks(activeTenant.id)
  );
  const [activeId, setActiveId] = useState<string>(() => {
    const initial = loadSavedPlaybooks(activeTenant.id);
    return initial[0]?.id ?? '';
  });
  const saveDebounceRef = useRef<number | null>(null);

  useEffect(() => {
    if (!auth?.currentUser) {
      const local = loadSavedPlaybooks(activeTenant.id);
      setPlaybooks(local);
      setActiveId((prev) => (local.some((p) => p.id === prev) ? prev : local[0]?.id ?? ''));
      return;
    }

    let cancelled = false;
    let unsub: (() => void) | undefined;
    (async () => {
      await ensurePlaybooksSeeded(activeTenant.id);
      if (cancelled) return;
      unsub = subscribePlaybooks(activeTenant.id, (list) => {
        setPlaybooks(list);
        setActiveId((prev) => (list.some((p) => p.id === prev) ? prev : list[0]?.id ?? ''));
      });
    })();

    return () => {
      cancelled = true;
      if (unsub) unsub();
      if (saveDebounceRef.current) window.clearTimeout(saveDebounceRef.current);
    };
  }, [activeTenant.id]);

  const activePlaybook = useMemo(
    () => playbooks.find((p) => p.id === activeId) ?? playbooks[0] ?? null,
    [playbooks, activeId]
  );

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<'properties' | 'simulation'>('properties');
  const [zoom, setZoom] = useState<number>(0.74);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showSaveVersion, setShowSaveVersion] = useState(false);
  const [showValidationBar, setShowValidationBar] = useState(false);
  const [versionBump, setVersionBump] = useState<'patch' | 'minor' | 'major'>('minor');
  const [versionNote, setVersionNote] = useState('');
  const [dirty, setDirty] = useState(false);

  // Connecting state
  const [connectingFrom, setConnectingFrom] = useState<{
    sourceId: string;
    branch: PlaybookEdgeBranch;
  } | null>(null);
  const [pointerCanvasPos, setPointerCanvasPos] = useState<{ x: number; y: number } | null>(null);

  // Dragging node state
  const dragStateRef = useRef<{
    nodeId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const canvasScrollRef = useRef<HTMLDivElement | null>(null);
  const canvasStageRef = useRef<HTMLDivElement | null>(null);

  // Palette drop hover feedback
  const [isPaletteDragOver, setIsPaletteDragOver] = useState(false);

  // Simulation engine state
  const [nodeExecStates, setNodeExecStates] = useState<Record<string, PlaybookNodeExecState>>({});
  const [traversedEdgeIds, setTraversedEdgeIds] = useState<Set<string>>(new Set());
  const [execLog, setExecLog] = useState<PlaybookExecutionLogEntry[]>([]);
  const [isSimulating, setIsSimulating] = useState(false);
  const [awaitingApprovalNodeId, setAwaitingApprovalNodeId] = useState<string | null>(null);
  const [conditionOutcomes, setConditionOutcomes] = useState<Record<string, 'true' | 'false'>>({});
  const [injectFailNodeId, setInjectFailNodeId] = useState<string>('');
  const simRunTokenRef = useRef(0);
  const simTimerRef = useRef<number | null>(null);
  const approvalResolverRef = useRef<((approved: boolean) => void) | null>(null);

  // Persist playbooks automatically whenever list changes
  const persistPlaybooks = useCallback(
    (next: RemediationPlaybook[], changedPlaybook?: RemediationPlaybook) => {
      setPlaybooks(next);
      savePlaybooks(next, activeTenant.id);
      if (changedPlaybook && auth?.currentUser) {
        void savePlaybookToDb(activeTenant.id, changedPlaybook);
      }
    },
    [activeTenant.id]
  );

  const updateActivePlaybook = useCallback(
    (updater: (pb: RemediationPlaybook) => RemediationPlaybook, markDirty = true) => {
      let updatedRecord: RemediationPlaybook | null = null;
      setPlaybooks((prev) => {
        const next = prev.map((pb) => {
          if (pb.id !== activeId) return pb;
          updatedRecord = { ...updater(pb), updatedAt: new Date().toISOString() };
          return updatedRecord;
        });
        savePlaybooks(next, activeTenant.id);
        return next;
      });
      if (markDirty) setDirty(true);
      if (auth?.currentUser) {
        if (saveDebounceRef.current) window.clearTimeout(saveDebounceRef.current);
        saveDebounceRef.current = window.setTimeout(() => {
          if (updatedRecord) {
            void savePlaybookToDb(activeTenant.id, updatedRecord);
          }
        }, 350);
      }
    },
    [activeId, activeTenant.id]
  );

  // Reset transient simulation & selection when switching playbooks
  const handleSelectPlaybook = useCallback((nextId: string) => {
    simRunTokenRef.current += 1;
    if (simTimerRef.current) window.clearTimeout(simTimerRef.current);
    if (approvalResolverRef.current) {
      approvalResolverRef.current(false);
      approvalResolverRef.current = null;
    }
    setActiveId(nextId);
    setSelectedNodeId(null);
    setConnectingFrom(null);
    setNodeExecStates({});
    setTraversedEdgeIds(new Set());
    setExecLog([]);
    setIsSimulating(false);
    setAwaitingApprovalNodeId(null);
    setInjectFailNodeId('');
    setShowValidationBar(false);
    setDirty(false);
  }, []);

  useEffect(() => {
    return () => {
      simRunTokenRef.current += 1;
      if (simTimerRef.current) window.clearTimeout(simTimerRef.current);
    };
  }, []);

  // Validation
  const validationIssues = useMemo<PlaybookValidationIssue[]>(
    () => (activePlaybook ? validatePlaybook(activePlaybook) : []),
    [activePlaybook]
  );
  const errorCount = validationIssues.filter((i) => i.severity === 'error').length;
  const warningCount = validationIssues.filter((i) => i.severity === 'warning').length;

  const selectedNode = useMemo(
    () => activePlaybook?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [activePlaybook, selectedNodeId]
  );

  const conditionNodes = useMemo(
    () => activePlaybook?.nodes.filter((n) => n.type === 'condition') ?? [],
    [activePlaybook]
  );

  // Dynamic canvas bounds so scrolling always fits all nodes comfortably
  const canvasSize = useMemo(() => {
    const nodes = activePlaybook?.nodes ?? [];
    let maxX = 1120;
    let maxY = 540;
    nodes.forEach((n) => {
      if (n.x + NODE_W + 180 > maxX) maxX = n.x + NODE_W + 180;
      if (n.y + NODE_H + 160 > maxY) maxY = n.y + NODE_H + 160;
    });
    return { width: maxX, height: maxY };
  }, [activePlaybook]);

  // Add node helper
  const addNodeToCanvas = useCallback(
    (type: PlaybookNodeType, x?: number, y?: number) => {
      if (!canEdit || !activePlaybook) {
        onNotify?.('Your role has read-only access to playbooks.', 'warning');
        return;
      }
      const fallbackX = 64 + ((activePlaybook.nodes.length * 48) % 512);
      const fallbackY = 96 + ((activePlaybook.nodes.length * 64) % 256);
      const newNode = createNodeByType(type, x ?? fallbackX, y ?? fallbackY);
      updateActivePlaybook((pb) => ({
        ...pb,
        nodes: [...pb.nodes, newNode],
      }));
      setSelectedNodeId(newNode.id);
      setRightTab('properties');
      onNotify?.(`Added "${newNode.label}" step to canvas.`, 'info');
    },
    [activePlaybook, canEdit, onNotify, updateActivePlaybook]
  );

  // Drag-and-drop from left palette
  const handleCanvasDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setIsPaletteDragOver(true);
  };

  const handleCanvasDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsPaletteDragOver(false);
    const nodeType = e.dataTransfer.getData('application/healix-node-type') as PlaybookNodeType;
    if (!nodeType || !canvasStageRef.current) return;
    const rect = canvasStageRef.current.getBoundingClientRect();
    const rawX = (e.clientX - rect.left) / zoom - NODE_W / 2;
    const rawY = (e.clientY - rect.top) / zoom - NODE_H / 2;
    addNodeToCanvas(nodeType, Math.max(16, rawX), Math.max(16, rawY));
  };

  // Pointer drag for moving nodes on canvas
  const handleNodePointerDown = (e: React.PointerEvent, node: PlaybookNode) => {
    if ((e.target as HTMLElement).closest('[data-port="true"]')) return;
    e.stopPropagation();
    setSelectedNodeId(node.id);
    if (!canEdit) return;
    dragStateRef.current = {
      nodeId: node.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: node.x,
      origY: node.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleNodePointerMove = (e: React.PointerEvent) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const dx = (e.clientX - drag.startClientX) / zoom;
    const dy = (e.clientY - drag.startClientY) / zoom;
    const nextX = Math.max(16, Math.round((drag.origX + dx) / GRID_SNAP) * GRID_SNAP);
    const nextY = Math.max(16, Math.round((drag.origY + dy) / GRID_SNAP) * GRID_SNAP);
    setPlaybooks((prev) =>
      prev.map((pb) =>
        pb.id === activeId
          ? {
              ...pb,
              nodes: pb.nodes.map((n) =>
                n.id === drag.nodeId ? { ...n, x: nextX, y: nextY } : n
              ),
            }
          : pb
      )
    );
  };

  const handleNodePointerUp = (e: React.PointerEvent) => {
    if (!dragStateRef.current) return;
    dragStateRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    setPlaybooks((prev) => {
      savePlaybooks(prev);
      return prev;
    });
    setDirty(true);
  };

  // Track pointer for live connection wire
  const handleStageMouseMove = (e: React.MouseEvent) => {
    if (!connectingFrom || !canvasStageRef.current) return;
    const rect = canvasStageRef.current.getBoundingClientRect();
    setPointerCanvasPos({
      x: (e.clientX - rect.left) / zoom,
      y: (e.clientY - rect.top) / zoom,
    });
  };

  // Wiring ports
  const handleOutputPortClick = (
    e: React.MouseEvent,
    sourceId: string,
    branch: PlaybookEdgeBranch
  ) => {
    e.stopPropagation();
    if (!canEdit) {
      onNotify?.('Your role has read-only access to playbook connections.', 'warning');
      return;
    }
    if (connectingFrom?.sourceId === sourceId && connectingFrom?.branch === branch) {
      setConnectingFrom(null);
      setPointerCanvasPos(null);
      return;
    }
    setConnectingFrom({ sourceId, branch });
    if (canvasStageRef.current && activePlaybook) {
      const src = activePlaybook.nodes.find((n) => n.id === sourceId);
      if (src) {
        const pt = getSourcePort(src, branch);
        setPointerCanvasPos(pt);
      }
    }
  };

  const handleInputPortClick = (e: React.MouseEvent, targetId: string) => {
    e.stopPropagation();
    if (!connectingFrom || !activePlaybook || !canEdit) return;
    if (connectingFrom.sourceId === targetId) {
      onNotify?.('A step cannot connect directly to itself.', 'warning');
      return;
    }
    const alreadyExists = activePlaybook.edges.some(
      (edge) =>
        edge.sourceId === connectingFrom.sourceId &&
        edge.targetId === targetId &&
        edge.branch === connectingFrom.branch
    );
    if (alreadyExists) {
      onNotify?.('That connection already exists.', 'info');
      setConnectingFrom(null);
      setPointerCanvasPos(null);
      return;
    }

    const label =
      connectingFrom.branch === 'true'
        ? 'True'
        : connectingFrom.branch === 'false'
        ? 'False'
        : undefined;

    const newEdge: PlaybookEdge = {
      id: `edge-${Math.random().toString(36).slice(2, 8)}`,
      sourceId: connectingFrom.sourceId,
      targetId,
      branch: connectingFrom.branch,
      label,
    };

    updateActivePlaybook((pb) => ({
      ...pb,
      edges: [
        // Replace existing edge on the exact same branch port to keep branching deterministic
        ...pb.edges.filter(
          (edge) =>
            !(
              edge.sourceId === connectingFrom.sourceId &&
              edge.branch === connectingFrom.branch &&
              connectingFrom.branch !== 'default'
            )
        ),
        newEdge,
      ],
    }));
    setConnectingFrom(null);
    setPointerCanvasPos(null);
    onNotify?.('Connected workflow steps.', 'success');
  };

  const handleDeleteEdge = (edgeId: string) => {
    if (!canEdit) return;
    updateActivePlaybook((pb) => ({
      ...pb,
      edges: pb.edges.filter((e) => e.id !== edgeId),
    }));
  };

  // Node editing helpers
  const updateSelectedNode = (patch: Partial<PlaybookNode>) => {
    if (!selectedNode || !canEdit) return;
    updateActivePlaybook((pb) => ({
      ...pb,
      nodes: pb.nodes.map((n) => (n.id === selectedNode.id ? { ...n, ...patch } : n)),
    }));
  };

  const updateSelectedNodeConfig = (patch: Partial<PlaybookNode['config']>) => {
    if (!selectedNode || !canEdit) return;
    updateActivePlaybook((pb) => ({
      ...pb,
      nodes: pb.nodes.map((n) =>
        n.id === selectedNode.id ? { ...n, config: { ...n.config, ...patch } } : n
      ),
    }));
  };

  const handleDuplicateSelectedNode = () => {
    if (!selectedNode || !canEdit) return;
    const copy: PlaybookNode = {
      ...selectedNode,
      id: `node-${selectedNode.type}-${Math.random().toString(36).slice(2, 7)}`,
      label: `${selectedNode.label} (Copy)`,
      x: selectedNode.x + 32,
      y: selectedNode.y + 32,
      config: { ...selectedNode.config, retry: { ...selectedNode.config.retry } },
    };
    updateActivePlaybook((pb) => ({ ...pb, nodes: [...pb.nodes, copy] }));
    setSelectedNodeId(copy.id);
    onNotify?.('Duplicated step.', 'info');
  };

  const handleDeleteSelectedNode = () => {
    if (!selectedNode || !canEdit) return;
    const idToRemove = selectedNode.id;
    updateActivePlaybook((pb) => ({
      ...pb,
      nodes: pb.nodes.filter((n) => n.id !== idToRemove),
      edges: pb.edges.filter((e) => e.sourceId !== idToRemove && e.targetId !== idToRemove),
    }));
    setSelectedNodeId(null);
    onNotify?.('Removed step from playbook.', 'info');
  };

  // Playbook lifecycle actions
  const handleCreateBlankPlaybook = () => {
    if (!canEdit) return;
    const triggerNode = createNodeByType('trigger', 48, 160);
    triggerNode.label = 'Alert Signal Detected';
    const id = `pb-custom-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const fresh: RemediationPlaybook = {
      id,
      name: 'New Remediation Playbook',
      description: 'Draft automated SRE recovery workflow.',
      layer: 'Compute',
      riskLevel: 'medium',
      status: 'draft',
      version: 'v0.1.0',
      updatedAt: now,
      isSeeded: false,
      tags: ['Custom'],
      nodes: [triggerNode],
      edges: [],
      versions: [
        {
          version: 'v0.1.0',
          savedAt: now,
          author: userRole.replace('_', ' '),
          note: 'Initial blank playbook created',
          nodes: [triggerNode],
          edges: [],
        },
      ],
    };
    persistPlaybooks([fresh, ...playbooks], fresh);
    handleSelectPlaybook(id);
    setSelectedNodeId(triggerNode.id);
    onNotify?.('Created new blank playbook.', 'success');
  };

  const handleDuplicatePlaybook = () => {
    if (!activePlaybook || !canEdit) return;
    const cloned = clonePlaybookGraph(activePlaybook);
    const id = `pb-copy-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const copy: RemediationPlaybook = {
      ...activePlaybook,
      id,
      name: `${activePlaybook.name} (Copy)`,
      status: 'draft',
      version: 'v0.1.0',
      updatedAt: now,
      isTemplate: false,
      isSeeded: false,
      nodes: cloned.nodes,
      edges: cloned.edges,
      versions: [
        {
          version: 'v0.1.0',
          savedAt: now,
          author: userRole.replace('_', ' '),
          note: `Cloned from ${activePlaybook.name} ${activePlaybook.version}`,
          nodes: cloned.nodes,
          edges: cloned.edges,
        },
      ],
    };
    persistPlaybooks([copy, ...playbooks], copy);
    handleSelectPlaybook(id);
    onNotify?.('Duplicated playbook as draft.', 'success');
  };

  const handleUseTemplate = (tpl: RemediationPlaybook) => {
    if (!canEdit) return;
    const cloned = clonePlaybookGraph(tpl);
    const id = `pb-tpl-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const next: RemediationPlaybook = {
      ...tpl,
      id,
      name: `${tpl.name}`,
      status: 'draft',
      version: 'v1.0.0',
      updatedAt: now,
      isTemplate: false,
      isSeeded: false,
      nodes: cloned.nodes,
      edges: cloned.edges,
      versions: [
        {
          version: 'v1.0.0',
          savedAt: now,
          author: userRole.replace('_', ' '),
          note: `Instantiated from template (${tpl.version})`,
          nodes: cloned.nodes,
          edges: cloned.edges,
        },
      ],
    };
    persistPlaybooks([next, ...playbooks], next);
    handleSelectPlaybook(id);
    setShowTemplates(false);
    onNotify?.(`Loaded template "${tpl.name}".`, 'success');
  };

  const handleAutoLayout = () => {
    if (!activePlaybook || !canEdit) return;
    updateActivePlaybook((pb) => ({
      ...pb,
      nodes: autoLayoutGraph(pb.nodes, pb.edges),
    }));
    onNotify?.('Auto-arranged playbook steps.', 'info');
  };

  const handleSaveVersion = () => {
    if (!activePlaybook || !canEdit) return;
    const nextVer = bumpSemver(activePlaybook.version, versionBump);
    const cloned = clonePlaybookGraph(activePlaybook);
    const now = new Date().toISOString();
    const snapshot: PlaybookVersionSnapshot = {
      version: nextVer,
      savedAt: now,
      author: userRole.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()),
      note: versionNote.trim() || `Saved ${versionBump} snapshot`,
      nodes: cloned.nodes,
      edges: cloned.edges,
    };
    updateActivePlaybook(
      (pb) => ({
        ...pb,
        version: nextVer,
        versions: [snapshot, ...pb.versions].slice(0, 12),
      }),
      false
    );
    setDirty(false);
    setVersionNote('');
    setShowSaveVersion(false);
    onNotify?.(`Saved snapshot ${nextVer}.`, 'success');
  };

  const handleRestoreSnapshot = (snap: PlaybookVersionSnapshot) => {
    if (!activePlaybook || !canEdit) return;
    if (snap.nodes.length === 0) {
      onNotify?.('This seeded historical note has no stored graph snapshot.', 'warning');
      return;
    }
    updateActivePlaybook((pb) => ({
      ...pb,
      version: snap.version,
      nodes: snap.nodes.map((n) => ({ ...n, config: { ...n.config, retry: { ...n.config.retry } } })),
      edges: snap.edges.map((e) => ({ ...e })),
    }));
    setShowHistory(false);
    onNotify?.(`Restored graph from ${snap.version}.`, 'success');
  };

  const handleDeletePlaybook = () => {
    if (!activePlaybook || !canEdit || playbooks.length <= 1) {
      onNotify?.('Keep at least one playbook in the workspace.', 'warning');
      return;
    }
    const deletedId = activePlaybook.id;
    const remaining = playbooks.filter((p) => p.id !== deletedId);
    persistPlaybooks(remaining);
    if (auth?.currentUser) {
      void deletePlaybookFromDb(activeTenant.id, deletedId);
    }
    handleSelectPlaybook(remaining[0].id);
    onNotify?.(`Deleted "${activePlaybook.name}".`, 'info');
  };

  // Simulation Helpers
  const pushLog = useCallback(
    (entry: Omit<PlaybookExecutionLogEntry, 'id' | 'timestamp'>) => {
      const full: PlaybookExecutionLogEntry = {
        ...entry,
        id: `log-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      };
      setExecLog((prev) => [...prev, full]);
    },
    []
  );

  const sleep = (ms: number, token: number) =>
    new Promise<boolean>((resolve) => {
      simTimerRef.current = window.setTimeout(() => {
        resolve(simRunTokenRef.current === token);
      }, ms);
    });

  const handleResetSimulation = () => {
    simRunTokenRef.current += 1;
    if (simTimerRef.current) window.clearTimeout(simTimerRef.current);
    if (approvalResolverRef.current) {
      approvalResolverRef.current(false);
      approvalResolverRef.current = null;
    }
    setNodeExecStates({});
    setTraversedEdgeIds(new Set());
    setExecLog([]);
    setIsSimulating(false);
    setAwaitingApprovalNodeId(null);
  };

  const handleApprovalDecision = (approved: boolean) => {
    if (!canApprove) {
      onNotify?.('Only Approver, Tenant Admin, or Super Admin can approve checkpoints.', 'warning');
      return;
    }
    if (approvalResolverRef.current) {
      const resolve = approvalResolverRef.current;
      approvalResolverRef.current = null;
      resolve(approved);
    }
  };

  const handleRunSimulation = async () => {
    if (!activePlaybook) return;
    if (errorCount > 0) {
      setShowValidationBar(true);
      onNotify?.('Fix validation errors before running simulation.', 'error');
      return;
    }

    const triggers = activePlaybook.nodes.filter((n) => n.type === 'trigger');
    if (triggers.length === 0) return;

    handleResetSimulation();
    const token = simRunTokenRef.current;
    setRightTab('simulation');
    setIsSimulating(true);

    // Initialize all nodes to pending
    const initStates: Record<string, PlaybookNodeExecState> = {};
    activePlaybook.nodes.forEach((n) => {
      initStates[n.id] = 'pending';
    });
    setNodeExecStates(initStates);

    pushLog({
      nodeId: triggers[0].id,
      nodeLabel: activePlaybook.name,
      status: 'running',
      message: `Dry-run started for tenant ${activeTenant.name} (${activePlaybook.version}).`,
    });

    const nodeMap = new Map<string, PlaybookNode>(activePlaybook.nodes.map((n) => [n.id, n]));
    const executed = new Set<string>();
    const queue: string[] = [triggers[0].id];

    while (queue.length > 0 && simRunTokenRef.current === token) {
      const nodeId = queue.shift()!;
      if (executed.has(nodeId)) continue;
      const node = nodeMap.get(nodeId);
      if (!node) continue;
      executed.add(nodeId);

      setNodeExecStates((prev) => ({ ...prev, [node.id]: 'running' }));
      setSelectedNodeId(node.id);

      // Handle interactive approval checkpoint
      if (node.type === 'approval') {
        setNodeExecStates((prev) => ({ ...prev, [node.id]: 'awaiting_approval' }));
        setAwaitingApprovalNodeId(node.id);
        pushLog({
          nodeId: node.id,
          nodeLabel: node.label,
          status: 'awaiting_approval',
          message: `Paused awaiting ${node.config.approverRole || 'approver'} RBAC sign-off.`,
        });

        const approved = await new Promise<boolean>((resolve) => {
          approvalResolverRef.current = resolve;
        });
        setAwaitingApprovalNodeId(null);

        if (simRunTokenRef.current !== token) return;

        if (!approved) {
          setNodeExecStates((prev) => ({ ...prev, [node.id]: 'failed' }));
          pushLog({
            nodeId: node.id,
            nodeLabel: node.label,
            status: 'failed',
            message: 'Approval rejected — halting workflow safely.',
          });
          setIsSimulating(false);
          onNotify?.('Simulation halted at approval checkpoint.', 'warning');
          return;
        }

        setNodeExecStates((prev) => ({ ...prev, [node.id]: 'completed' }));
        pushLog({
          nodeId: node.id,
          nodeLabel: node.label,
          status: 'completed',
          message: `Approved by ${userRole.replace(/_/g, ' ')}. Continuing execution.`,
          durationMs: 240,
        });
      } else {
        // Handle simulated retries + optional injected failure
        const shouldFail = injectFailNodeId === node.id;
        const maxAttempts = Math.max(1, (node.config.retry?.maxRetries ?? 0) + 1);
        let passed = true;

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          const ok = await sleep(attempt === 1 ? 750 : 650, token);
          if (!ok) return;

          if (shouldFail) {
            passed = false;
            pushLog({
              nodeId: node.id,
              nodeLabel: node.label,
              status: 'failed',
              attempt,
              durationMs: 380 + attempt * 90,
              message:
                attempt < maxAttempts
                  ? `Injected timeout/error — retrying in ${node.config.retry.backoffSeconds || 5}s (simulated)...`
                  : `Step failed after ${maxAttempts} attempt(s). Execution aborted.`,
            });
          } else {
            passed = true;
            pushLog({
              nodeId: node.id,
              nodeLabel: node.label,
              status: 'completed',
              attempt: maxAttempts > 1 ? attempt : undefined,
              durationMs: 210 + Math.floor(Math.random() * 440),
              message:
                node.type === 'condition'
                  ? `Evaluated "${node.config.conditionExpression || 'expression'}" → ${
                      (conditionOutcomes[node.id] ?? 'true').toUpperCase()
                    }.`
                  : node.config.command
                  ? `Simulated: ${node.config.command.slice(0, 68)}`
                  : `${getNodeMeta(node.type).label} succeeded.`,
            });
            break;
          }
        }

        if (!passed) {
          setNodeExecStates((prev) => ({ ...prev, [node.id]: 'failed' }));
          setIsSimulating(false);
          onNotify?.(`Simulation failed at "${node.label}".`, 'error');
          return;
        }
        setNodeExecStates((prev) => ({ ...prev, [node.id]: 'completed' }));
      }

      // Enqueue outgoing edges
      const outgoing = activePlaybook.edges.filter((e) => e.sourceId === node.id);
      if (node.type === 'condition') {
        const chosen = conditionOutcomes[node.id] ?? 'true';
        const takenEdges = outgoing.filter((e) => e.branch === chosen);
        const skippedEdges = outgoing.filter((e) => e.branch !== chosen);

        // Mark unchosen branch nodes as skipped
        skippedEdges.forEach((se) => {
          setNodeExecStates((prev) => ({
            ...prev,
            [se.targetId]: prev[se.targetId] === 'completed' ? 'completed' : 'skipped',
          }));
        });
        takenEdges.forEach((te) => {
          setTraversedEdgeIds((prev) => new Set(prev).add(te.id));
          queue.push(te.targetId);
        });
      } else {
        outgoing.forEach((e) => {
          setTraversedEdgeIds((prev) => new Set(prev).add(e.id));
          queue.push(e.targetId);
        });
      }
    }

    if (simRunTokenRef.current === token) {
      setIsSimulating(false);
      // Mark any unvisited pending nodes as skipped
      setNodeExecStates((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((id) => {
          if (next[id] === 'pending') next[id] = 'skipped';
        });
        return next;
      });
      onNotify?.(`Simulation completed for "${activePlaybook.name}".`, 'success');
    }
  };

  if (!activePlaybook) {
    return (
      <div className="p-8 rounded-[20px] bg-[var(--hx-surface)] border border-[var(--hx-border)] text-center space-y-3">
        <p className="text-sm text-[var(--hx-text-muted)]">No remediation playbooks available.</p>
        {canEdit && (
          <button
            onClick={handleCreateBlankPlaybook}
            className="h-9 px-4 rounded-full bg-[var(--hx-accent-primary)] text-white text-xs font-semibold cursor-pointer"
          >
            Create First Playbook
          </button>
        )}
      </div>
    );
  }

  const connectingSourceNode = connectingFrom
    ? activePlaybook.nodes.find((n) => n.id === connectingFrom.sourceId)
    : null;
  const connectingStart = connectingSourceNode && connectingFrom
    ? getSourcePort(connectingSourceNode, connectingFrom.branch)
    : null;

  return (
    <div id="playbook-editor-root" className="space-y-4">
      {/* 1. TOP TOOLBAR */}
      <div className="p-3.5 sm:p-4 rounded-[20px] bg-[var(--hx-surface)] border border-[var(--hx-border)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {/* Playbook Selector */}
          <div className="relative">
            <select
              id="playbook-selector"
              aria-label="Select remediation playbook"
              value={activePlaybook.id}
              onChange={(e) => handleSelectPlaybook(e.target.value)}
              className="h-9 pl-3 pr-8 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] text-[13px] font-semibold text-[var(--hx-text-primary)] focus:outline-none focus:border-[var(--hx-accent-primary)] cursor-pointer appearance-none max-w-[260px] truncate"
            >
              {playbooks.map((pb) => (
                <option key={pb.id} value={pb.id}>
                  {pb.name} ({pb.version})
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[var(--hx-text-muted)] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>

          <button
            id="playbook-templates-btn"
            onClick={() => setShowTemplates(true)}
            className="h-9 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] hover:border-[var(--hx-border-strong)] text-xs font-medium text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <BookTemplate className="w-3.5 h-3.5 text-[var(--hx-accent-secondary)]" />
            <span>Templates</span>
          </button>

          {canEdit && (
            <>
              <button
                id="playbook-new-btn"
                onClick={handleCreateBlankPlaybook}
                title="Create blank playbook"
                className="h-9 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] hover:border-[var(--hx-border-strong)] text-xs font-medium text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New</span>
              </button>
              <button
                id="playbook-duplicate-btn"
                onClick={handleDuplicatePlaybook}
                title="Duplicate active playbook"
                className="h-9 px-2.5 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] hover:border-[var(--hx-border-strong)] text-xs font-medium text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                id="playbook-autolayout-btn"
                onClick={handleAutoLayout}
                title="Auto-arrange workflow steps"
                className="h-9 px-2.5 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] hover:border-[var(--hx-border-strong)] text-xs font-medium text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] flex items-center gap-1 cursor-pointer transition-colors"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>

        {/* Right Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            id="playbook-validate-btn"
            onClick={() => setShowValidationBar((v) => !v)}
            className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              errorCount > 0
                ? 'bg-rose-500/10 border-rose-500/40 text-rose-400'
                : warningCount > 0
                ? 'bg-amber-500/10 border-amber-500/40 text-amber-400'
                : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-400'
            }`}
          >
            {errorCount > 0 ? (
              <XCircle className="w-3.5 h-3.5" />
            ) : warningCount > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            <span>Validate</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--hx-surface-inset)]">
              {validationIssues.length}
            </span>
          </button>

          <button
            id="playbook-history-btn"
            onClick={() => setShowHistory((v) => !v)}
            className="h-9 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] hover:border-[var(--hx-border-strong)] text-xs font-medium text-[var(--hx-text-secondary)] hover:text-[var(--hx-text-primary)] flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <History className="w-3.5 h-3.5" />
            <span>Versions</span>
            <span className="font-mono text-[10px] text-[var(--hx-text-dim)]">
              {activePlaybook.versions.length}
            </span>
          </button>

          {canEdit && (
            <button
              id="playbook-save-version-btn"
              onClick={() => setShowSaveVersion(true)}
              className="h-9 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border-strong)] hover:border-[var(--hx-accent-primary)]/60 text-xs font-semibold text-[var(--hx-text-primary)] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Save className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
              <span>Save Version</span>
              {dirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
            </button>
          )}

          {isSimulating ? (
            <button
              id="playbook-stop-sim-btn"
              onClick={handleResetSimulation}
              className="h-9 px-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-400 text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-rose-500/25 transition-colors"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Stop Run</span>
            </button>
          ) : (
            <button
              id="playbook-simulate-btn"
              onClick={handleRunSimulation}
              className="h-9 px-4 rounded-xl bg-[var(--hx-accent-primary)] hover:opacity-90 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-opacity shadow-sm"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Simulate</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. METADATA STRIP */}
      <div className="px-4 py-3 rounded-[16px] bg-[var(--hx-surface)] border border-[var(--hx-border)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <input
            aria-label="Playbook name"
            type="text"
            disabled={!canEdit}
            value={activePlaybook.name}
            onChange={(e) => updateActivePlaybook((pb) => ({ ...pb, name: e.target.value }))}
            className="bg-transparent border border-transparent hover:border-[var(--hx-border)] focus:border-[var(--hx-accent-primary)] focus:bg-[var(--hx-surface-inset)] rounded-lg px-2 py-1 text-sm font-semibold text-[var(--hx-text-primary)] focus:outline-none flex-1 min-w-[260px] max-w-[460px]"
          />
          <select
            aria-label="Observability layer"
            disabled={!canEdit}
            value={activePlaybook.layer}
            onChange={(e) =>
              updateActivePlaybook((pb) => ({
                ...pb,
                layer: e.target.value as ObservabilityLayer,
              }))
            }
            className="h-7 px-2 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-[11px] font-medium text-[var(--hx-text-secondary)] focus:outline-none cursor-pointer"
          >
            {LAYER_OPTIONS.map((layer) => (
              <option key={layer} value={layer}>
                {layer}
              </option>
            ))}
          </select>
          <select
            aria-label="Risk level"
            disabled={!canEdit}
            value={activePlaybook.riskLevel}
            onChange={(e) =>
              updateActivePlaybook((pb) => ({
                ...pb,
                riskLevel: e.target.value as RemediationPlaybook['riskLevel'],
              }))
            }
            className={`h-7 px-2 rounded-lg border text-[11px] font-semibold uppercase tracking-wide focus:outline-none cursor-pointer ${
              activePlaybook.riskLevel === 'high'
                ? 'bg-rose-500/10 border-rose-500/35 text-rose-400'
                : activePlaybook.riskLevel === 'medium'
                ? 'bg-amber-500/10 border-amber-500/35 text-amber-400'
                : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-400'
            }`}
          >
            <option value="low">Low Risk</option>
            <option value="medium">Medium Risk</option>
            <option value="high">High Risk</option>
          </select>
          <button
            disabled={!canEdit}
            onClick={() =>
              updateActivePlaybook((pb) => ({
                ...pb,
                status: pb.status === 'published' ? 'draft' : 'published',
              }))
            }
            className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold capitalize cursor-pointer transition-colors ${
              activePlaybook.status === 'published'
                ? 'bg-sky-500/15 border-sky-500/35 text-sky-400'
                : 'bg-[var(--hx-surface-inset)] border-[var(--hx-border)] text-[var(--hx-text-muted)]'
            }`}
          >
            {activePlaybook.status}
          </button>
          <span className="text-[11px] font-mono text-[var(--hx-text-dim)]">
            {activePlaybook.version}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <DataSourceBadge
            source={activePlaybook.isSeeded ? 'seeded' : 'live'}
            compact
            label={
              auth?.currentUser
                ? activePlaybook.isSeeded
                  ? 'Template Seed · Firestore'
                  : 'Saved in Firestore'
                : activePlaybook.isSeeded
                ? 'Template Seed · Local'
                : 'Saved Locally'
            }
          />
          {!canEdit && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--hx-text-muted)]">
              <Lock className="w-3 h-3" /> Read-only
            </span>
          )}
          {canEdit && playbooks.length > 1 && (
            <button
              onClick={handleDeletePlaybook}
              title="Delete playbook"
              className="p-1.5 rounded-lg text-[var(--hx-text-dim)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 3. VALIDATION ISSUES BAR */}
      {showValidationBar && (
        <div
          id="playbook-validation-bar"
          className="p-3.5 rounded-[16px] bg-[var(--hx-surface)] border border-[var(--hx-border-strong)] space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--hx-text-primary)] flex items-center gap-1.5">
              {validationIssues.length === 0 ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Playbook validation passed — ready for dry-run simulation.</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  <span>
                    {validationIssues.length} validation finding
                    {validationIssues.length > 1 ? 's' : ''} ({errorCount} errors, {warningCount}{' '}
                    warnings)
                  </span>
                </>
              )}
            </span>
            <button
              onClick={() => setShowValidationBar(false)}
              className="p-1 rounded hover:bg-[var(--hx-surface-inset)] text-[var(--hx-text-muted)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {validationIssues.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {validationIssues.map((issue) => (
                <button
                  key={issue.id}
                  onClick={() => {
                    if (issue.nodeId) {
                      setSelectedNodeId(issue.nodeId);
                      setRightTab('properties');
                    }
                  }}
                  className={`px-2.5 py-1.5 rounded-lg border text-left text-[11px] flex items-center gap-1.5 cursor-pointer transition-colors ${
                    issue.severity === 'error'
                      ? 'bg-rose-500/10 border-rose-500/35 text-rose-400'
                      : 'bg-amber-500/10 border-amber-500/35 text-amber-400'
                  }`}
                >
                  {issue.severity === 'error' ? (
                    <XCircle className="w-3 h-3 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                  )}
                  <span>{issue.message}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. THREE-PANE VISUAL BUILDER WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-[204px_minmax(0,1fr)_296px] gap-4 items-stretch">
        {/* LEFT PANE: STEP PALETTE */}
        <aside className="rounded-[20px] bg-[var(--hx-surface)] border border-[var(--hx-border)] p-3.5 flex flex-col gap-3">
          <div>
            <h3 className="text-xs font-semibold text-[var(--hx-text-primary)] tracking-tight">
              Workflow Steps
            </h3>
            <p className="text-[11px] text-[var(--hx-text-muted)] mt-0.5">
              Drag onto canvas or click to add.
            </p>
          </div>

          <div className="space-y-1.5 flex-1">
            {PLAYBOOK_NODE_PALETTE.map((item) => (
              <button
                key={item.type}
                type="button"
                draggable={canEdit}
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/healix-node-type', item.type);
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => addNodeToCanvas(item.type)}
                className="w-full p-2.5 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] hover:border-[var(--hx-accent-primary)]/50 text-left flex items-start gap-2.5 cursor-grab active:cursor-grabbing transition-all group"
              >
                <span
                  className={`w-7 h-7 rounded-lg shrink-0 flex items-center justify-center ${item.badgeBg} ${item.badgeText}`}
                >
                  {renderNodeIcon(item.type, 'w-3.5 h-3.5')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-semibold text-[var(--hx-text-primary)] leading-tight group-hover:text-[var(--hx-accent-primary)] transition-colors">
                    {item.label}
                  </span>
                  <span className="block text-[10px] text-[var(--hx-text-muted)] leading-snug mt-0.5 line-clamp-2">
                    {item.description}
                  </span>
                </span>
              </button>
            ))}
          </div>

          <div className="pt-2.5 border-t border-[var(--hx-border)] text-[10px] text-[var(--hx-text-dim)] space-y-1 leading-relaxed">
            <p className="flex items-center gap-1.5">
              <Link2 className="w-3 h-3 shrink-0" />
              Click right port → left port to connect.
            </p>
            <p className="flex items-center gap-1.5">
              <Unlink className="w-3 h-3 shrink-0" />
              Click any wire badge to disconnect.
            </p>
          </div>
        </aside>

        {/* CENTER PANE: INTERACTIVE CANVAS */}
        <section className="rounded-[20px] bg-[var(--hx-surface)] border border-[var(--hx-border)] flex flex-col overflow-hidden min-h-[560px]">
          {/* Canvas Sub-header */}
          <div className="px-3.5 py-2.5 border-b border-[var(--hx-border)] flex items-center justify-between gap-2 bg-[var(--hx-surface-inset)]/60">
            <div className="flex items-center gap-2 text-[11px] text-[var(--hx-text-muted)]">
              <Layers className="w-3.5 h-3.5 text-[var(--hx-accent-primary)]" />
              <span className="font-mono">{activePlaybook.nodes.length} steps</span>
              <span>·</span>
              <span className="font-mono">{activePlaybook.edges.length} connections</span>
              {connectingFrom && (
                <span className="ml-2 px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/35 text-sky-400 font-semibold flex items-center gap-1">
                  Wiring {connectingFrom.branch !== 'default' ? `(${connectingFrom.branch})` : ''} — click target input port
                  <button
                    onClick={() => {
                      setConnectingFrom(null);
                      setPointerCanvasPos(null);
                    }}
                    className="ml-1 hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))}
                className="p-1.5 rounded-lg hover:bg-[var(--hx-surface-raised)] text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono text-[var(--hx-text-secondary)] w-10 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(1.25, Number((z + 0.1).toFixed(2))))}
                className="p-1.5 rounded-lg hover:bg-[var(--hx-surface-raised)] text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              {(Object.keys(nodeExecStates).length > 0 || execLog.length > 0) && (
                <button
                  onClick={handleResetSimulation}
                  className="ml-1.5 px-2 py-1 rounded-lg text-[11px] text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface-raised)] flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              )}
            </div>
          </div>

          {/* Scrollable Grid Viewport */}
          <div
            ref={canvasScrollRef}
            onDragOver={handleCanvasDragOver}
            onDragLeave={() => setIsPaletteDragOver(false)}
            onDrop={handleCanvasDrop}
            onClick={() => {
              if (connectingFrom) {
                setConnectingFrom(null);
                setPointerCanvasPos(null);
              } else {
                setSelectedNodeId(null);
              }
            }}
            className={`relative flex-1 overflow-auto transition-colors ${
              isPaletteDragOver ? 'bg-sky-500/5 ring-2 ring-inset ring-sky-500/40' : 'bg-[var(--hx-surface-inset)]'
            }`}
            style={{
              backgroundImage:
                'radial-gradient(circle, var(--hx-border-strong) 1px, transparent 1px)',
              backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
            }}
          >
            <div
              ref={canvasStageRef}
              onMouseMove={handleStageMouseMove}
              className="relative origin-top-left"
              style={{
                width: `${canvasSize.width}px`,
                height: `${canvasSize.height}px`,
                transform: `scale(${zoom})`,
              }}
            >
              {/* SVG Edge Connector Layer */}
              <svg
                className="absolute inset-0 pointer-events-none"
                width={canvasSize.width}
                height={canvasSize.height}
              >
                <defs>
                  <marker
                    id="pb-arrow-default"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#38BDF8" />
                  </marker>
                  <marker
                    id="pb-arrow-true"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#10B981" />
                  </marker>
                  <marker
                    id="pb-arrow-false"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#F43F5E" />
                  </marker>
                </defs>

                {activePlaybook.edges.map((edge) => {
                  const src = activePlaybook.nodes.find((n) => n.id === edge.sourceId);
                  const dst = activePlaybook.nodes.find((n) => n.id === edge.targetId);
                  if (!src || !dst) return null;
                  const p1 = getSourcePort(src, edge.branch);
                  const p2 = getTargetPort(dst);
                  const pathD = buildBezierPath(p1.x, p1.y, p2.x, p2.y);
                  const isTraversed = traversedEdgeIds.has(edge.id);
                  const isHovered = hoveredEdgeId === edge.id;
                  const stroke =
                    edge.branch === 'true'
                      ? '#10B981'
                      : edge.branch === 'false'
                      ? '#F43F5E'
                      : '#38BDF8';
                  const markerId =
                    edge.branch === 'true'
                      ? 'url(#pb-arrow-true)'
                      : edge.branch === 'false'
                      ? 'url(#pb-arrow-false)'
                      : 'url(#pb-arrow-default)';

                  return (
                    <g key={edge.id}>
                      {/* Wider hit area */}
                      <path
                        d={pathD}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={18}
                        className="pointer-events-auto cursor-pointer"
                        onMouseEnter={() => setHoveredEdgeId(edge.id)}
                        onMouseLeave={() => setHoveredEdgeId(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (canEdit) handleDeleteEdge(edge.id);
                        }}
                      />
                      <path
                        d={pathD}
                        fill="none"
                        stroke={stroke}
                        strokeOpacity={isHovered ? 1 : isTraversed ? 0.95 : 0.55}
                        strokeWidth={isHovered || isTraversed ? 2.6 : 1.9}
                        strokeDasharray={isTraversed ? '7 4' : undefined}
                        markerEnd={markerId}
                      />
                    </g>
                  );
                })}

                {/* Live Wiring Rubber-band */}
                {connectingStart && pointerCanvasPos && (
                  <path
                    d={buildBezierPath(
                      connectingStart.x,
                      connectingStart.y,
                      pointerCanvasPos.x,
                      pointerCanvasPos.y
                    )}
                    fill="none"
                    stroke={
                      connectingFrom?.branch === 'true'
                        ? '#10B981'
                        : connectingFrom?.branch === 'false'
                        ? '#F43F5E'
                        : '#38BDF8'
                    }
                    strokeWidth={2}
                    strokeDasharray="6 4"
                  />
                )}
              </svg>

              {/* Edge Midpoint Labels / Delete Pills */}
              {activePlaybook.edges.map((edge) => {
                const src = activePlaybook.nodes.find((n) => n.id === edge.sourceId);
                const dst = activePlaybook.nodes.find((n) => n.id === edge.targetId);
                if (!src || !dst) return null;
                const p1 = getSourcePort(src, edge.branch);
                const p2 = getTargetPort(dst);
                const mx = (p1.x + p2.x) / 2;
                const my = (p1.y + p2.y) / 2;
                const isHovered = hoveredEdgeId === edge.id;
                if (!edge.label && !isHovered) return null;
                return (
                  <button
                    key={`lbl-${edge.id}`}
                    type="button"
                    onMouseEnter={() => setHoveredEdgeId(edge.id)}
                    onMouseLeave={() => setHoveredEdgeId(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (canEdit) handleDeleteEdge(edge.id);
                    }}
                    title={canEdit ? 'Click to disconnect' : undefined}
                    style={{ left: `${mx}px`, top: `${my}px` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-full text-[10px] font-semibold border shadow-sm flex items-center gap-1 cursor-pointer transition-all z-10 ${
                      isHovered && canEdit
                        ? 'bg-rose-500 text-white border-rose-400'
                        : edge.branch === 'true'
                        ? 'bg-[var(--hx-surface)] text-emerald-400 border-emerald-500/45'
                        : edge.branch === 'false'
                        ? 'bg-[var(--hx-surface)] text-rose-400 border-rose-500/45'
                        : 'bg-[var(--hx-surface)] text-[var(--hx-text-secondary)] border-[var(--hx-border-strong)]'
                    }`}
                  >
                    <span>{isHovered && canEdit ? 'Remove' : edge.label}</span>
                  </button>
                );
              })}

              {/* WORKFLOW NODES */}
              {activePlaybook.nodes.map((node) => {
                const meta = getNodeMeta(node.type);
                const execState = nodeExecStates[node.id] ?? 'idle';
                const isSelected = selectedNodeId === node.id;
                const nodeIssues = validationIssues.filter((i) => i.nodeId === node.id);
                const hasError = nodeIssues.some((i) => i.severity === 'error');
                const hasWarning = nodeIssues.some((i) => i.severity === 'warning');
                const isDropTargetForWire =
                  connectingFrom !== null && connectingFrom.sourceId !== node.id;

                return (
                  <div
                    key={node.id}
                    id={`pb-node-${node.id}`}
                    onPointerDown={(e) => handleNodePointerDown(e, node)}
                    onPointerMove={handleNodePointerMove}
                    onPointerUp={handleNodePointerUp}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isDropTargetForWire) {
                        handleInputPortClick(e, node.id);
                        return;
                      }
                      setSelectedNodeId(node.id);
                    }}
                    style={{
                      left: `${node.x}px`,
                      top: `${node.y}px`,
                      width: `${NODE_W}px`,
                      height: `${NODE_H}px`,
                    }}
                    className={`absolute rounded-2xl bg-[var(--hx-surface-raised)] border shadow-md p-3 flex flex-col justify-between select-none transition-shadow z-20 ${
                      canEdit ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                    } ${getNodeCardBorderClass(execState, isSelected, hasError, hasWarning)}`}
                  >
                    {/* Input Port (Left) */}
                    {node.type !== 'trigger' && (
                      <button
                        type="button"
                        data-port="true"
                        title="Connect incoming step here"
                        onClick={(e) => handleInputPortClick(e, node.id)}
                        className={`absolute -left-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 flex items-center justify-center transition-all cursor-crosshair z-30 ${
                          isDropTargetForWire
                            ? 'bg-sky-400 border-white scale-125 animate-pulse'
                            : 'bg-[var(--hx-surface)] border-[var(--hx-border-strong)] hover:border-sky-400 hover:scale-110'
                        }`}
                      />
                    )}

                    {/* Node Header */}
                    <div className="flex items-start gap-2">
                      <span
                        className={`w-7 h-7 rounded-lg shrink-0 flex items-center justify-center ${meta.badgeBg} ${meta.badgeText}`}
                      >
                        {execState === 'running' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          renderNodeIcon(node.type, 'w-3.5 h-3.5')
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--hx-text-dim)] truncate">
                            {meta.shortLabel}
                          </span>
                          {(hasError || hasWarning) && execState === 'idle' && (
                            <span
                              className={hasError ? 'text-rose-400' : 'text-amber-400'}
                              title={nodeIssues[0].message}
                            >
                              <AlertTriangle className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <p className="text-[12.5px] font-semibold text-[var(--hx-text-primary)] leading-tight truncate mt-0.5">
                          {node.label}
                        </p>
                      </div>
                    </div>

                    {/* Node Footer Meta */}
                    <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-[var(--hx-border)]">
                      {execState !== 'idle' ? (
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-semibold ${getExecBadgeClass(
                            execState
                          )}`}
                        >
                          {execState === 'completed' && <CheckCircle2 className="w-2.5 h-2.5" />}
                          {execState === 'failed' && <XCircle className="w-2.5 h-2.5" />}
                          {execState === 'awaiting_approval' && <Clock className="w-2.5 h-2.5" />}
                          {getExecLabel(execState)}
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-[var(--hx-text-dim)] truncate">
                          {node.config.timeoutSeconds}s timeout
                        </span>
                      )}

                      {node.config.retry?.maxRetries > 0 && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--hx-surface-inset)] text-[var(--hx-text-muted)] shrink-0">
                          {node.config.retry.maxRetries}x retry
                        </span>
                      )}
                    </div>

                    {/* Output Port(s) (Right) */}
                    {node.type === 'condition' ? (
                      <>
                        <button
                          type="button"
                          data-port="true"
                          title="Connect TRUE branch"
                          onClick={(e) => handleOutputPortClick(e, node.id, 'true')}
                          className={`absolute -right-[9px] top-[30px] w-[18px] h-[18px] rounded-full border-2 text-[9px] leading-none font-bold flex items-center justify-center cursor-crosshair transition-transform z-30 ${
                            connectingFrom?.sourceId === node.id && connectingFrom?.branch === 'true'
                              ? 'bg-emerald-500 border-white text-white scale-125'
                              : 'bg-[var(--hx-surface)] border-emerald-500 text-emerald-400 hover:scale-110'
                          }`}
                        >
                          T
                        </button>
                        <button
                          type="button"
                          data-port="true"
                          title="Connect FALSE branch"
                          onClick={(e) => handleOutputPortClick(e, node.id, 'false')}
                          className={`absolute -right-[9px] top-[64px] w-[18px] h-[18px] rounded-full border-2 text-[9px] leading-none font-bold flex items-center justify-center cursor-crosshair transition-transform z-30 ${
                            connectingFrom?.sourceId === node.id && connectingFrom?.branch === 'false'
                              ? 'bg-rose-500 border-white text-white scale-125'
                              : 'bg-[var(--hx-surface)] border-rose-500 text-rose-400 hover:scale-110'
                          }`}
                        >
                          F
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        data-port="true"
                        title="Connect to next step"
                        onClick={(e) => handleOutputPortClick(e, node.id, 'default')}
                        className={`absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 cursor-crosshair transition-all z-30 ${
                          connectingFrom?.sourceId === node.id
                            ? 'bg-sky-400 border-white scale-125'
                            : 'bg-[var(--hx-surface)] border-[var(--hx-accent-primary)] hover:bg-[var(--hx-accent-primary)] hover:scale-110'
                        }`}
                      />
                    )}
                  </div>
                );
              })}

              {activePlaybook.nodes.length === 0 && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="p-6 rounded-2xl border border-dashed border-[var(--hx-border-strong)] bg-[var(--hx-surface)]/80 text-center space-y-1.5">
                    <Sparkles className="w-6 h-6 mx-auto text-[var(--hx-accent-primary)]" />
                    <p className="text-sm font-semibold text-[var(--hx-text-primary)]">
                      Empty Playbook Canvas
                    </p>
                    <p className="text-xs text-[var(--hx-text-muted)]">
                      Drag a step from the left palette or load a pre-built template.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT PANE: PROPERTIES & SIMULATION LOG */}
        <aside className="rounded-[20px] bg-[var(--hx-surface)] border border-[var(--hx-border)] flex flex-col overflow-hidden min-h-[560px]">
          <div className="p-2 border-b border-[var(--hx-border)] grid grid-cols-2 gap-1 bg-[var(--hx-surface-inset)]/60">
            <button
              id="playbook-tab-properties"
              onClick={() => setRightTab('properties')}
              className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                rightTab === 'properties'
                  ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                  : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)]'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Properties</span>
            </button>
            <button
              id="playbook-tab-simulation"
              onClick={() => setRightTab('simulation')}
              className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                rightTab === 'simulation'
                  ? 'bg-[var(--hx-surface-raised)] text-[var(--hx-text-primary)] border border-[var(--hx-border-strong)] shadow-sm'
                  : 'text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)]'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Simulation</span>
              {execLog.length > 0 && (
                <span className="font-mono text-[10px] px-1.5 rounded-full bg-sky-500/20 text-sky-400">
                  {execLog.length}
                </span>
              )}
            </button>
          </div>

          <div className="p-4 flex-1 overflow-y-auto space-y-4">
            {rightTab === 'properties' ? (
              selectedNode ? (
                <>
                  {/* Selected Node Header */}
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--hx-border)]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-lg shrink-0 flex items-center justify-center ${
                          getNodeMeta(selectedNode.type).badgeBg
                        } ${getNodeMeta(selectedNode.type).badgeText}`}
                      >
                        {renderNodeIcon(selectedNode.type, 'w-4 h-4')}
                      </span>
                      <div className="min-w-0">
                        <span className="block text-[10px] uppercase tracking-wider font-semibold text-[var(--hx-text-dim)]">
                          {getNodeMeta(selectedNode.type).label}
                        </span>
                        <span className="block text-xs font-mono text-[var(--hx-text-muted)] truncate">
                          {selectedNode.id}
                        </span>
                      </div>
                    </div>
                    {canEdit && (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={handleDuplicateSelectedNode}
                          title="Duplicate step"
                          className="p-1.5 rounded-lg text-[var(--hx-text-muted)] hover:text-[var(--hx-text-primary)] hover:bg-[var(--hx-surface-inset)] cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={handleDeleteSelectedNode}
                          title="Delete step"
                          className="p-1.5 rounded-lg text-[var(--hx-text-muted)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Fields */}
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--hx-text-muted)] mb-1">
                        Step Title
                      </label>
                      <input
                        disabled={!canEdit}
                        value={selectedNode.label}
                        onChange={(e) => updateSelectedNode({ label: e.target.value })}
                        className="w-full h-9 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-primary)] focus:outline-none focus:border-[var(--hx-accent-primary)]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[var(--hx-text-muted)] mb-1">
                        Description
                      </label>
                      <textarea
                        disabled={!canEdit}
                        rows={2}
                        value={selectedNode.description}
                        onChange={(e) => updateSelectedNode({ description: e.target.value })}
                        className="w-full p-2.5 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-primary)] focus:outline-none focus:border-[var(--hx-accent-primary)] resize-none"
                      />
                    </div>

                    {(selectedNode.type === 'trigger' ||
                      selectedNode.type === 'diagnostic' ||
                      selectedNode.type === 'remediation' ||
                      selectedNode.type === 'restart') && (
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--hx-text-muted)] mb-1">
                          Target Service / Cluster
                        </label>
                        <input
                          disabled={!canEdit}
                          value={selectedNode.config.targetService ?? ''}
                          onChange={(e) =>
                            updateSelectedNodeConfig({ targetService: e.target.value })
                          }
                          placeholder="e.g., payments-prod-rds"
                          className="w-full h-9 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs font-mono text-[var(--hx-text-primary)] focus:outline-none focus:border-[var(--hx-accent-primary)]"
                        />
                      </div>
                    )}

                    {selectedNode.type === 'condition' && (
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--hx-text-muted)] mb-1">
                          Condition Expression
                        </label>
                        <textarea
                          disabled={!canEdit}
                          rows={2}
                          value={selectedNode.config.conditionExpression ?? ''}
                          onChange={(e) =>
                            updateSelectedNodeConfig({ conditionExpression: e.target.value })
                          }
                          placeholder="metric > threshold"
                          className="w-full p-2.5 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs font-mono text-amber-400 focus:outline-none focus:border-[var(--hx-accent-primary)] resize-none"
                        />
                      </div>
                    )}

                    {(selectedNode.type === 'trigger' ||
                      selectedNode.type === 'diagnostic' ||
                      selectedNode.type === 'remediation' ||
                      selectedNode.type === 'restart' ||
                      selectedNode.type === 'health_check') && (
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--hx-text-muted)] mb-1">
                          Command / Probe Expression
                        </label>
                        <textarea
                          disabled={!canEdit}
                          rows={2}
                          value={selectedNode.config.command ?? ''}
                          onChange={(e) => updateSelectedNodeConfig({ command: e.target.value })}
                          placeholder="healix exec ..."
                          className="w-full p-2.5 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-[11px] font-mono text-[var(--hx-text-primary)] focus:outline-none focus:border-[var(--hx-accent-primary)] resize-none"
                        />
                      </div>
                    )}

                    {selectedNode.type === 'health_check' && (
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--hx-text-muted)] mb-1">
                          Expected Healthy State
                        </label>
                        <input
                          disabled={!canEdit}
                          value={selectedNode.config.expectedStatus ?? ''}
                          onChange={(e) =>
                            updateSelectedNodeConfig({ expectedStatus: e.target.value })
                          }
                          className="w-full h-9 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-emerald-400 focus:outline-none focus:border-[var(--hx-accent-primary)]"
                        />
                      </div>
                    )}

                    {selectedNode.type === 'notify' && (
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--hx-text-muted)] mb-1">
                          Notification Channel / Escalation
                        </label>
                        <input
                          disabled={!canEdit}
                          value={selectedNode.config.channel ?? ''}
                          onChange={(e) => updateSelectedNodeConfig({ channel: e.target.value })}
                          placeholder="#sre-incidents · PagerDuty"
                          className="w-full h-9 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-primary)] focus:outline-none focus:border-[var(--hx-accent-primary)]"
                        />
                      </div>
                    )}

                    {selectedNode.type === 'approval' && (
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--hx-text-muted)] mb-1">
                          Required Approver Role
                        </label>
                        <select
                          disabled={!canEdit}
                          value={selectedNode.config.approverRole ?? 'approver'}
                          onChange={(e) =>
                            updateSelectedNodeConfig({ approverRole: e.target.value })
                          }
                          className="w-full h-9 px-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-primary)] focus:outline-none"
                        >
                          <option value="approver">Approver</option>
                          <option value="tenant_admin">Tenant Admin</option>
                          <option value="super_admin">Super Admin</option>
                        </select>
                      </div>
                    )}

                    {/* Execution Policy */}
                    <div className="pt-3 border-t border-[var(--hx-border)] space-y-2.5">
                      <span className="block text-[11px] font-semibold text-[var(--hx-text-secondary)]">
                        Timeout & Retry Policy
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] text-[var(--hx-text-dim)] mb-1">
                            Timeout (s)
                          </label>
                          <input
                            type="number"
                            min={5}
                            max={3600}
                            disabled={!canEdit}
                            value={selectedNode.config.timeoutSeconds}
                            onChange={(e) =>
                              updateSelectedNodeConfig({
                                timeoutSeconds: Math.max(5, Number(e.target.value) || 30),
                              })
                            }
                            className="w-full h-8 px-2 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs font-mono text-[var(--hx-text-primary)]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[var(--hx-text-dim)] mb-1">
                            Retries
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={5}
                            disabled={!canEdit}
                            value={selectedNode.config.retry?.maxRetries ?? 0}
                            onChange={(e) =>
                              updateSelectedNodeConfig({
                                retry: {
                                  ...selectedNode.config.retry,
                                  maxRetries: Math.min(5, Math.max(0, Number(e.target.value) || 0)),
                                },
                              })
                            }
                            className="w-full h-8 px-2 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs font-mono text-[var(--hx-text-primary)]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[var(--hx-text-dim)] mb-1">
                            Backoff (s)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={300}
                            disabled={!canEdit}
                            value={selectedNode.config.retry?.backoffSeconds ?? 0}
                            onChange={(e) =>
                              updateSelectedNodeConfig({
                                retry: {
                                  ...selectedNode.config.retry,
                                  backoffSeconds: Math.max(0, Number(e.target.value) || 0),
                                },
                              })
                            }
                            className="w-full h-8 px-2 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs font-mono text-[var(--hx-text-primary)]"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Outgoing Connections */}
                    <div className="pt-3 border-t border-[var(--hx-border)] space-y-2">
                      <span className="block text-[11px] font-semibold text-[var(--hx-text-secondary)]">
                        Outgoing Connections
                      </span>
                      {activePlaybook.edges.filter((e) => e.sourceId === selectedNode.id).length ===
                      0 ? (
                        <p className="text-[11px] text-[var(--hx-text-dim)]">
                          No outgoing wires yet. Click the right port on this step to connect.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {activePlaybook.edges
                            .filter((e) => e.sourceId === selectedNode.id)
                            .map((edge) => {
                              const target = activePlaybook.nodes.find((n) => n.id === edge.targetId);
                              return (
                                <div
                                  key={edge.id}
                                  className="px-2.5 py-1.5 rounded-lg bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] flex items-center justify-between gap-2 text-[11px]"
                                >
                                  <span className="flex items-center gap-1.5 min-w-0 truncate text-[var(--hx-text-secondary)]">
                                    {edge.branch !== 'default' && (
                                      <span
                                        className={`font-semibold uppercase text-[10px] ${
                                          edge.branch === 'true' ? 'text-emerald-400' : 'text-rose-400'
                                        }`}
                                      >
                                        {edge.branch}
                                      </span>
                                    )}
                                    <ArrowRight className="w-3 h-3 text-[var(--hx-text-dim)] shrink-0" />
                                    <span className="truncate">{target?.label ?? edge.targetId}</span>
                                  </span>
                                  {canEdit && (
                                    <button
                                      onClick={() => handleDeleteEdge(edge.id)}
                                      className="text-[var(--hx-text-dim)] hover:text-rose-400 cursor-pointer shrink-0"
                                      title="Disconnect"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <div>
                    <h4 className="text-xs font-semibold text-[var(--hx-text-primary)]">
                      Playbook Summary
                    </h4>
                    <p className="text-[11px] text-[var(--hx-text-muted)] mt-1 leading-relaxed">
                      {activePlaybook.description}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]">
                      <span className="block text-[10px] text-[var(--hx-text-dim)] uppercase tracking-wider">
                        Total Steps
                      </span>
                      <span className="text-lg font-bold font-mono text-[var(--hx-text-primary)]">
                        {activePlaybook.nodes.length}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]">
                      <span className="block text-[10px] text-[var(--hx-text-dim)] uppercase tracking-wider">
                        Branches
                      </span>
                      <span className="text-lg font-bold font-mono text-[var(--hx-text-primary)]">
                        {conditionNodes.length}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]">
                      <span className="block text-[10px] text-[var(--hx-text-dim)] uppercase tracking-wider">
                        Approvals
                      </span>
                      <span className="text-lg font-bold font-mono text-amber-400">
                        {activePlaybook.nodes.filter((n) => n.type === 'approval').length}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]">
                      <span className="block text-[10px] text-[var(--hx-text-dim)] uppercase tracking-wider">
                        Retry Steps
                      </span>
                      <span className="text-lg font-bold font-mono text-sky-400">
                        {
                          activePlaybook.nodes.filter((n) => (n.config.retry?.maxRetries ?? 0) > 0)
                            .length
                        }
                      </span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl border border-dashed border-[var(--hx-border-strong)] text-center text-[11px] text-[var(--hx-text-muted)]">
                    Select any step on the canvas to configure commands, condition logic, timeouts, and retries.
                  </div>
                </div>
              )
            ) : (
              /* SIMULATION TAB */
              <div className="space-y-4">
                <div className="space-y-2.5 p-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)]">
                  <span className="block text-[11px] font-semibold text-[var(--hx-text-primary)]">
                    Simulation Controls
                  </span>

                  {conditionNodes.length > 0 && (
                    <div className="space-y-1.5">
                      {conditionNodes.map((cn) => {
                        const val = conditionOutcomes[cn.id] ?? 'true';
                        return (
                          <div key={cn.id} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-[var(--hx-text-secondary)] truncate">{cn.label}</span>
                            <div className="inline-flex rounded-lg border border-[var(--hx-border)] overflow-hidden shrink-0">
                              <button
                                onClick={() =>
                                  setConditionOutcomes((prev) => ({ ...prev, [cn.id]: 'true' }))
                                }
                                className={`px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                                  val === 'true'
                                    ? 'bg-emerald-500/20 text-emerald-400'
                                    : 'text-[var(--hx-text-dim)]'
                                }`}
                              >
                                True
                              </button>
                              <button
                                onClick={() =>
                                  setConditionOutcomes((prev) => ({ ...prev, [cn.id]: 'false' }))
                                }
                                className={`px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                                  val === 'false'
                                    ? 'bg-rose-500/20 text-rose-400'
                                    : 'text-[var(--hx-text-dim)]'
                                }`}
                              >
                                False
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div>
                    <label className="block text-[10px] text-[var(--hx-text-dim)] mb-1">
                      Inject Failure on Step (Optional)
                    </label>
                    <select
                      value={injectFailNodeId}
                      onChange={(e) => setInjectFailNodeId(e.target.value)}
                      className="w-full h-8 px-2 rounded-lg bg-[var(--hx-surface)] border border-[var(--hx-border)] text-[11px] text-[var(--hx-text-secondary)] focus:outline-none"
                    >
                      <option value="">None (Happy Path)</option>
                      {activePlaybook.nodes
                        .filter((n) => n.type !== 'trigger' && n.type !== 'approval')
                        .map((n) => (
                          <option key={n.id} value={n.id}>
                            Fail at: {n.label}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {/* Inline Approval Gate Action */}
                {awaitingApprovalNodeId && (
                  <div
                    id="playbook-approval-card"
                    className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/40 space-y-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-semibold text-amber-400">Approval Required</p>
                        <p className="text-[11px] text-[var(--hx-text-secondary)] mt-0.5">
                          Dry-run paused at human checkpoint before executing remediation.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        id="playbook-approve-btn"
                        disabled={!canApprove}
                        onClick={() => handleApprovalDecision(true)}
                        className="flex-1 h-8 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        id="playbook-reject-btn"
                        disabled={!canApprove}
                        onClick={() => handleApprovalDecision(false)}
                        className="flex-1 h-8 rounded-lg bg-rose-500/20 border border-rose-500/40 hover:bg-rose-500/30 disabled:opacity-40 text-rose-400 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                )}

                {/* Execution Timeline */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[var(--hx-text-secondary)]">
                      Execution Log
                    </span>
                    <span className="text-[10px] font-mono text-[var(--hx-text-dim)]">
                      {isSimulating ? 'Live' : execLog.length > 0 ? 'Finished' : 'Ready'}
                    </span>
                  </div>

                  {execLog.length === 0 ? (
                    <div className="p-4 rounded-xl border border-dashed border-[var(--hx-border-strong)] text-center text-[11px] text-[var(--hx-text-muted)]">
                      Click <strong className="text-[var(--hx-text-primary)]">Simulate</strong> to trace execution step-by-step with branching, retries, and approval gates.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {execLog.map((entry) => (
                        <div
                          key={entry.id}
                          className="p-2.5 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[var(--hx-text-primary)] truncate">
                              {entry.nodeLabel}
                            </span>
                            <span
                              className={`text-[9.5px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${getExecBadgeClass(
                                entry.status
                              )}`}
                            >
                              {getExecLabel(entry.status)}
                            </span>
                          </div>
                          <p className="text-[10.5px] text-[var(--hx-text-muted)] font-mono break-words leading-snug">
                            {entry.message}
                          </p>
                          <div className="flex items-center justify-between text-[9.5px] text-[var(--hx-text-dim)] font-mono">
                            <span>{entry.timestamp}</span>
                            <span>
                              {entry.attempt ? `Attempt #${entry.attempt} · ` : ''}
                              {entry.durationMs ? `${entry.durationMs}ms` : ''}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* 5. TEMPLATES MODAL */}
      {showTemplates && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-[24px] bg-[var(--hx-surface)] border border-[var(--hx-border-strong)] p-6 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[var(--hx-text-primary)]">
                  SRE Playbook Templates
                </h3>
                <p className="text-xs text-[var(--hx-text-muted)] mt-0.5">
                  Start from a production-tested recovery blueprint and customize it visually.
                </p>
              </div>
              <button
                onClick={() => setShowTemplates(false)}
                className="p-1.5 rounded-lg hover:bg-[var(--hx-surface-inset)] text-[var(--hx-text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PLAYBOOK_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-4 rounded-2xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] hover:border-[var(--hx-accent-primary)]/50 flex flex-col justify-between gap-3 transition-colors"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--hx-accent-primary)]">
                        {tpl.layer}
                      </span>
                      <span className="text-[10px] font-mono text-[var(--hx-text-dim)]">
                        {tpl.nodes.length} steps
                      </span>
                    </div>
                    <h4 className="text-sm font-semibold text-[var(--hx-text-primary)]">
                      {tpl.name}
                    </h4>
                    <p className="text-[11px] text-[var(--hx-text-muted)] leading-relaxed">
                      {tpl.description}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--hx-border)]">
                    <div className="flex flex-wrap gap-1">
                      {tpl.tags.slice(0, 2).map((tag) => (
                        <span
                          key={tag}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--hx-surface)] text-[var(--hx-text-muted)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    <button
                      disabled={!canEdit}
                      onClick={() => handleUseTemplate(tpl)}
                      className="h-7 px-3 rounded-lg bg-[var(--hx-accent-primary)] disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer hover:opacity-90"
                    >
                      Use Template
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 6. SAVE VERSION MODAL */}
      {showSaveVersion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[22px] bg-[var(--hx-surface)] border border-[var(--hx-border-strong)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-bold text-[var(--hx-text-primary)]">
                  Save Playbook Version
                </h3>
                <p className="text-xs text-[var(--hx-text-muted)] mt-0.5">
                  Snapshot current graph from {activePlaybook.version} to{' '}
                  <span className="font-mono text-[var(--hx-accent-primary)]">
                    {bumpSemver(activePlaybook.version, versionBump)}
                  </span>
                  .
                </p>
              </div>
              <button
                onClick={() => setShowSaveVersion(false)}
                className="p-1 rounded-lg hover:bg-[var(--hx-surface-inset)] text-[var(--hx-text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['patch', 'minor', 'major'] as const).map((kind) => (
                <button
                  key={kind}
                  onClick={() => setVersionBump(kind)}
                  className={`h-9 rounded-xl border text-xs font-semibold capitalize cursor-pointer ${
                    versionBump === kind
                      ? 'bg-[var(--hx-accent-primary)]/15 border-[var(--hx-accent-primary)] text-[var(--hx-accent-primary)]'
                      : 'bg-[var(--hx-surface-inset)] border-[var(--hx-border)] text-[var(--hx-text-secondary)]'
                  }`}
                >
                  {kind}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={versionNote}
              onChange={(e) => setVersionNote(e.target.value)}
              placeholder="Summarize what changed in this version..."
              className="w-full p-3 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] text-xs text-[var(--hx-text-primary)] focus:outline-none focus:border-[var(--hx-accent-primary)] resize-none"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowSaveVersion(false)}
                className="h-9 px-4 rounded-xl bg-[var(--hx-surface-inset)] text-xs font-medium text-[var(--hx-text-secondary)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveVersion}
                className="h-9 px-4 rounded-xl bg-[var(--hx-accent-primary)] text-white text-xs font-semibold cursor-pointer hover:opacity-90"
              >
                Save Snapshot
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. VERSION HISTORY DRAWER */}
      {showHistory && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm h-full bg-[var(--hx-surface)] border-l border-[var(--hx-border-strong)] p-5 flex flex-col gap-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--hx-border)] pb-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--hx-text-primary)]">Version History</h3>
                <p className="text-[11px] text-[var(--hx-text-muted)]">{activePlaybook.name}</p>
              </div>
              <button
                onClick={() => setShowHistory(false)}
                className="p-1.5 rounded-lg hover:bg-[var(--hx-surface-inset)] text-[var(--hx-text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2.5">
              {activePlaybook.versions.length === 0 ? (
                <p className="text-xs text-[var(--hx-text-muted)]">No version snapshots saved yet.</p>
              ) : (
                activePlaybook.versions.map((snap, i) => (
                  <div
                    key={`${snap.version}-${i}`}
                    className="p-3.5 rounded-xl bg-[var(--hx-surface-inset)] border border-[var(--hx-border)] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold text-[var(--hx-accent-primary)]">
                        {snap.version}
                      </span>
                      <span className="text-[10px] text-[var(--hx-text-dim)]">
                        {new Date(snap.savedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--hx-text-secondary)] leading-snug">
                      {snap.note}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] text-[var(--hx-text-dim)]">
                        {snap.author} · {snap.nodes.length > 0 ? `${snap.nodes.length} steps` : 'Metadata note'}
                      </span>
                      {canEdit && snap.nodes.length > 0 && (
                        <button
                          onClick={() => handleRestoreSnapshot(snap)}
                          className="text-[11px] font-semibold text-[var(--hx-accent-primary)] hover:underline cursor-pointer"
                        >
                          Restore
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
