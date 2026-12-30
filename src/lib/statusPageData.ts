import { CorrelatedIncident, IncidentRecord, IncidentSeverity, UserRole } from '../types';
import {
  auth,
  db,
  doc,
  setDoc,
  collection,
  query,
  where,
  limit,
  onSnapshot,
  cleanFirestoreData,
} from './firebase';
import { handleFirestoreError, OperationType } from './overviewData';
import { scopedDocId } from './firestoreSeed';

export type ComponentHealthState = 'operational' | 'degraded' | 'outage';

export interface StatusComponentDef {
  id: string;
  name: string;
  region: string;
  matchTokens: string[];
  description: string;
}

export interface StatusPageUpdateEntry {
  id: string;
  tenantId: string;
  componentId: string;
  componentName: string;
  incidentId?: string;
  status: ComponentHealthState;
  message: string;
  authorName: string;
  authorRole: UserRole;
  createdAt: string;
  isSeeded?: boolean;
}

export const STATUS_COMPONENTS: StatusComponentDef[] = [
  {
    id: 'comp-payments-rds',
    name: 'Payments Core Database (payments-prod-rds)',
    region: 'AWS us-east-1',
    matchTokens: ['payments-prod-rds', 'rds', 'aurora', 'pgbouncer', 'postgres', 'payments'],
    description: 'Primary transactional Aurora PostgreSQL cluster & PgBouncer connection tier.',
  },
  {
    id: 'comp-payments-api',
    name: 'Payments & Checkout API',
    region: 'AWS us-east-1',
    matchTokens: ['payments-api', 'checkout', 'payment-authorizer', 'api gateway', 'alb'],
    description: 'Public API edge gateway, ALB ingress, and checkout authorizer microservices.',
  },
  {
    id: 'comp-vsphere-nyc',
    name: 'Trading Rack Compute (NYC-DC1 vSphere)',
    region: 'NYC-DC1 On-Prem',
    matchTokens: ['esxi', 'vmware', 'nyc-dc1', 'vsphere', 'bm-db-primary'],
    description: 'On-premises ESXi hypervisor clusters and bare-metal settlement hosts.',
  },
  {
    id: 'comp-dx-network',
    name: 'Hybrid DirectConnect Interconnect',
    region: 'NYC-DC1 ↔ AWS DX',
    matchTokens: ['nexus', 'bgp', 'directconnect', 'nx9k', 'flannel', 'vxlan', 'network'],
    description: 'Dual-path Equinix DirectConnect BGP circuits bridging DC racks to public cloud.',
  },
  {
    id: 'comp-san-storage',
    name: 'Ledger Storage Fabric (NetApp SAN)',
    region: 'London LD4 Colo',
    matchTokens: ['netapp', 'san', 'ontap', 'ld4', 'ebs', 'storage', 'volume'],
    description: 'High-IOPS ONTAP SAN aggregates and replicated volume snapshots.',
  },
  {
    id: 'comp-k8s-edge',
    name: 'Kubernetes & AI Inference Gateway',
    region: 'Multi-Region EKS/GKE',
    matchTokens: ['kubernetes', 'eks', 'k8s', 'pod', 'oom', 'mistral', 'ai', 'llm', 'ingress'],
    description: 'Container orchestration platform and production AI/LLM routing endpoints.',
  },
];

export const STATUS_UPDATES_EVENT = 'healix:status-updates-changed';
export const SHARED_INCIDENTS_EVENT = 'healix:shared-incidents-changed';

const UPDATES_KEY_PREFIX = 'healix_status_updates_v1_';
const CORR_INCIDENTS_KEY_PREFIX = 'healix_corr_incidents_v1_';
const OV_INCIDENTS_KEY_PREFIX = 'healix_ov_incidents_v1_';

const statusUpdatesMemoryCache = new Map<string, StatusPageUpdateEntry[]>();
const corrIncidentsMemoryCache = new Map<string, CorrelatedIncident[]>();
const ovIncidentsMemoryCache = new Map<string, IncidentRecord[]>();

export function canPostStatusUpdate(role: UserRole): boolean {
  return role === 'ops_engineer' || role === 'approver' || role === 'tenant_admin' || role === 'super_admin';
}

export function loadStatusUpdates(tenantId: string): StatusPageUpdateEntry[] {
  const mem = statusUpdatesMemoryCache.get(tenantId);
  if (mem) return [...mem];
  if (auth?.currentUser) return [];
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${UPDATES_KEY_PREFIX}${tenantId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
  }
  return [];
}

export function subscribeStatusUpdates(
  tenantId: string,
  onUpdate: (entries: StatusPageUpdateEntry[]) => void
): () => void {
  if (!auth?.currentUser || !db || !tenantId) {
    onUpdate(loadStatusUpdates(tenantId));
    return () => {};
  }

  const q = query(
    collection(db, 'status_updates'),
    where('tenantId', '==', tenantId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => d.data() as StatusPageUpdateEntry)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      statusUpdatesMemoryCache.set(tenantId, items);
      onUpdate(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'status_updates');
    }
  );
}

export function postStatusUpdate(
  tenantId: string,
  entry: Omit<StatusPageUpdateEntry, 'id' | 'tenantId' | 'createdAt' | 'isSeeded'>
): StatusPageUpdateEntry {
  const created: StatusPageUpdateEntry = {
    ...entry,
    id: `stu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    tenantId,
    createdAt: new Date().toISOString(),
    isSeeded: false,
  };
  const next = [created, ...loadStatusUpdates(tenantId)].slice(0, 100);
  statusUpdatesMemoryCache.set(tenantId, next);

  if (typeof window !== 'undefined') {
    if (!auth?.currentUser) {
      try {
        window.localStorage.setItem(`${UPDATES_KEY_PREFIX}${tenantId}`, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
    window.dispatchEvent(new CustomEvent(STATUS_UPDATES_EVENT, { detail: { tenantId, updates: next } }));
  }

  if (auth?.currentUser) {
    setDoc(
      doc(db, 'status_updates', scopedDocId(tenantId, created.id)),
      cleanFirestoreData(created),
      { merge: true }
    ).catch((err) => handleFirestoreError(err, OperationType.WRITE, `status_updates/${created.id}`));
  }
  return created;
}

export function saveSharedCorrelationIncidents(tenantId: string, incidents: CorrelatedIncident[]): void {
  corrIncidentsMemoryCache.set(tenantId, incidents);
  if (typeof window === 'undefined') return;
  try {
    if (!auth?.currentUser) {
      window.localStorage.setItem(`${CORR_INCIDENTS_KEY_PREFIX}${tenantId}`, JSON.stringify(incidents));
    }
    window.dispatchEvent(new CustomEvent(SHARED_INCIDENTS_EVENT, { detail: { tenantId, source: 'correlation' } }));
  } catch {
    // ignore
  }
}

export function loadSharedCorrelationIncidents(tenantId: string): CorrelatedIncident[] | null {
  const mem = corrIncidentsMemoryCache.get(tenantId);
  if (mem) return [...mem];
  if (auth?.currentUser || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${CORR_INCIDENTS_KEY_PREFIX}${tenantId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveSharedOverviewIncidents(tenantId: string, incidents: IncidentRecord[]): void {
  ovIncidentsMemoryCache.set(tenantId, incidents);
  if (typeof window === 'undefined') return;
  try {
    if (!auth?.currentUser) {
      window.localStorage.setItem(`${OV_INCIDENTS_KEY_PREFIX}${tenantId}`, JSON.stringify(incidents));
    }
    window.dispatchEvent(new CustomEvent(SHARED_INCIDENTS_EVENT, { detail: { tenantId, source: 'overview' } }));
  } catch {
    // ignore
  }
}

export function loadSharedOverviewIncidents(tenantId: string): IncidentRecord[] | null {
  const mem = ovIncidentsMemoryCache.get(tenantId);
  if (mem) return [...mem];
  if (auth?.currentUser || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${OV_INCIDENTS_KEY_PREFIX}${tenantId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export interface UnifiedActiveIncident {
  id: string;
  title: string;
  severity: IncidentSeverity;
  active: boolean;
  statusLabel: string;
  haystack: string;
  source: 'overview' | 'correlation' | 'webhook';
  isSeeded: boolean;
  detectedAt: string;
  assignedEngineerName?: string;
}

export function deriveComponentStatuses(
  overviewIncidents: IncidentRecord[],
  correlatedIncidents: CorrelatedIncident[]
): {
  components: Array<
    StatusComponentDef & {
      status: ComponentHealthState;
      activeIncidents: UnifiedActiveIncident[];
      resolvedCount: number;
    }
  >;
  overall: ComponentHealthState;
  activeCount: number;
  allUnified: UnifiedActiveIncident[];
} {
  const map = new Map<string, UnifiedActiveIncident>();

  for (const inc of overviewIncidents) {
    const isResolved = inc.status === 'healed';
    map.set(inc.id, {
      id: inc.id,
      title: inc.title,
      severity: inc.severity,
      active: !isResolved,
      statusLabel: inc.status.replace(/_/g, ' '),
      haystack: `${inc.id} ${inc.title} ${inc.service} ${inc.cluster} ${inc.siteLabel || ''} ${inc.layer}`.toLowerCase(),
      source: 'overview',
      isSeeded: Boolean(inc.isSeeded),
      detectedAt: inc.detectedAt,
      assignedEngineerName: inc.assignedEngineer?.name,
    });
  }

  for (const c of correlatedIncidents) {
    const isResolved = c.status === 'auto-resolved';
    const existing = map.get(c.id);
    if (existing) {
      // If either view marked it resolved/auto-resolved, honor resolved status
      if (isResolved) existing.active = false;
      existing.haystack += ` ${c.affectedServices.join(' ')} ${c.cluster} ${c.layer}`.toLowerCase();
      if (!c.isSeeded) existing.isSeeded = false;
      continue;
    }
    map.set(c.id, {
      id: c.id,
      title: c.title,
      severity: c.severity,
      active: !isResolved,
      statusLabel: c.status.replace(/_/g, ' '),
      haystack: `${c.id} ${c.title} ${c.affectedServices.join(' ')} ${c.cluster} ${c.layer}`.toLowerCase(),
      source: c.id.startsWith('LIVE-') || c.id.startsWith('WH-') ? 'webhook' : 'correlation',
      isSeeded: Boolean(c.isSeeded),
      detectedAt: c.detectedAt,
      assignedEngineerName: c.assignedEngineer?.name,
    });
  }

  const allUnified = Array.from(map.values());

  const components = STATUS_COMPONENTS.map((comp) => {
    const matching = allUnified.filter((inc) => comp.matchTokens.some((tok) => inc.haystack.includes(tok)));
    const activeIncidents = matching.filter((i) => i.active);
    const resolvedCount = matching.length - activeIncidents.length;

    let status: ComponentHealthState = 'operational';
    if (activeIncidents.some((i) => i.severity === 'critical' || i.severity === 'disaster')) {
      status = 'outage';
    } else if (activeIncidents.length > 0) {
      status = 'degraded';
    }

    return {
      ...comp,
      status,
      activeIncidents,
      resolvedCount,
    };
  });

  const overall: ComponentHealthState = components.some((c) => c.status === 'outage')
    ? 'outage'
    : components.some((c) => c.status === 'degraded')
    ? 'degraded'
    : 'operational';

  const activeCount = allUnified.filter((i) => i.active).length;

  return { components, overall, activeCount, allUnified };
}
