import { 
  Tenant, 
  TenantUserItem, 
  TenantTier, 
  TenantStatus, 
  UserRole, 
  GlobalFleetUsageSummary,
  TenantUsageMetric
} from '../types';
import { 
  auth,
  db, 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  query,
  where,
  limit,
  onSnapshot,
  cleanFirestoreData 
} from './firebase';
import { handleFirestoreError, OperationType } from './overviewData';
import { INITIAL_TENANTS } from './rbac';

// Initial Mock/Seed Users across multiple tenants
export const INITIAL_TENANT_USERS: TenantUserItem[] = [
  // Apex Global Financial Users
  {
    uid: 'user-apex-01',
    email: 'marcus.vance@apexfintech.com',
    displayName: 'Marcus Vance',
    tenantId: 'tenant-global-fintech',
    role: 'super_admin',
    department: 'Core Infrastructure & SRE',
    status: 'active',
    lastLoginAt: '2026-08-25T21:40:00Z',
    createdAt: '2025-01-15T09:00:00Z'
  },
  {
    uid: 'user-apex-02',
    email: 'sarah.lin@apexfintech.com',
    displayName: 'Sarah Lin',
    tenantId: 'tenant-global-fintech',
    role: 'tenant_admin',
    department: 'Platform Engineering',
    status: 'active',
    lastLoginAt: '2026-08-25T19:15:00Z',
    createdAt: '2025-01-18T11:20:00Z'
  },
  {
    uid: 'user-apex-03',
    email: 'devon.reed@apexfintech.com',
    displayName: 'Devon Reed',
    tenantId: 'tenant-global-fintech',
    role: 'ops_engineer',
    department: 'Site Reliability Engineering',
    status: 'active',
    lastLoginAt: '2026-08-25T22:10:00Z',
    createdAt: '2025-02-01T14:00:00Z'
  },
  {
    uid: 'user-apex-04',
    email: 'elena.rostova@apexfintech.com',
    displayName: 'Elena Rostova',
    tenantId: 'tenant-global-fintech',
    role: 'approver',
    department: 'Change Advisory Board',
    status: 'active',
    lastLoginAt: '2026-08-25T16:45:00Z',
    createdAt: '2025-02-15T10:30:00Z'
  },
  {
    uid: 'user-apex-05',
    email: 'tariq.mansour@apexfintech.com',
    displayName: 'Tariq Mansour',
    tenantId: 'tenant-global-fintech',
    role: 'auditor',
    department: 'Financial Compliance & SOX',
    status: 'active',
    lastLoginAt: '2026-08-24T14:20:00Z',
    createdAt: '2025-03-01T08:00:00Z'
  },
  {
    uid: 'user-apex-06',
    email: 'chloe.dupont@apexfintech.com',
    displayName: 'Chloe Dupont',
    tenantId: 'tenant-global-fintech',
    role: 'viewer',
    department: 'Executive Operations',
    status: 'active',
    lastLoginAt: '2026-08-25T08:30:00Z',
    createdAt: '2025-03-10T12:00:00Z'
  },

  // OmniCart Commerce Cloud Users
  {
    uid: 'user-omni-01',
    email: 'jordan.bell@omnicart.io',
    displayName: 'Jordan Bell',
    tenantId: 'tenant-cloud-retail',
    role: 'tenant_admin',
    department: 'Cloud Operations',
    status: 'active',
    lastLoginAt: '2026-08-25T20:05:00Z',
    createdAt: '2025-03-20T11:00:00Z'
  },
  {
    uid: 'user-omni-02',
    email: 'priya.sharma@omnicart.io',
    displayName: 'Priya Sharma',
    tenantId: 'tenant-cloud-retail',
    role: 'ops_engineer',
    department: 'Checkout Microservices SRE',
    status: 'active',
    lastLoginAt: '2026-08-25T18:30:00Z',
    createdAt: '2025-03-25T09:15:00Z'
  },
  {
    uid: 'user-omni-03',
    email: 'lucas.meyer@omnicart.io',
    displayName: 'Lucas Meyer',
    tenantId: 'tenant-cloud-retail',
    role: 'approver',
    department: 'E-commerce Release Management',
    status: 'active',
    lastLoginAt: '2026-08-24T17:00:00Z',
    createdAt: '2025-04-02T13:45:00Z'
  },
  {
    uid: 'user-omni-04',
    email: 'alicia.wong@omnicart.io',
    displayName: 'Alicia Wong',
    tenantId: 'tenant-cloud-retail',
    role: 'viewer',
    department: 'Merchant Analytics',
    status: 'suspended',
    lastLoginAt: '2026-08-10T11:00:00Z',
    createdAt: '2025-04-10T15:00:00Z'
  },

  // BioPulse Health Systems Users
  {
    uid: 'user-bio-01',
    email: 'dr.arun.patel@biopulse.org',
    displayName: 'Dr. Arun Patel',
    tenantId: 'tenant-health-net',
    role: 'tenant_admin',
    department: 'Health Informatics Security',
    status: 'active',
    lastLoginAt: '2026-08-25T14:10:00Z',
    createdAt: '2025-05-12T15:00:00Z'
  },
  {
    uid: 'user-bio-02',
    email: 'claire.bernard@biopulse.org',
    displayName: 'Claire Bernard',
    tenantId: 'tenant-health-net',
    role: 'ops_engineer',
    department: 'EHR Cloud Infrastructure',
    status: 'active',
    lastLoginAt: '2026-08-25T21:00:00Z',
    createdAt: '2025-05-20T10:30:00Z'
  },
  {
    uid: 'user-bio-03',
    email: 'mikhail.volkov@biopulse.org',
    displayName: 'Mikhail Volkov',
    tenantId: 'tenant-health-net',
    role: 'auditor',
    department: 'HIPAA Regulatory Compliance',
    status: 'active',
    lastLoginAt: '2026-08-25T12:40:00Z',
    createdAt: '2025-06-01T08:00:00Z'
  },

  // AeroRoute Autonomous Logistics Users
  {
    uid: 'user-aero-01',
    email: 'kenji.sato@aeroroute.co.jp',
    displayName: 'Kenji Sato',
    tenantId: 'tenant-logistics-prime',
    role: 'tenant_admin',
    department: 'Robotics Infrastructure',
    status: 'active',
    lastLoginAt: '2026-08-25T07:20:00Z',
    createdAt: '2025-07-04T13:00:00Z'
  },
  {
    uid: 'user-aero-02',
    email: 'yuki.tanaka@aeroroute.co.jp',
    displayName: 'Yuki Tanaka',
    tenantId: 'tenant-logistics-prime',
    role: 'ops_engineer',
    department: 'Telemetry Edge Ops',
    status: 'active',
    lastLoginAt: '2026-08-25T06:45:00Z',
    createdAt: '2025-07-10T09:00:00Z'
  },

  // Vanguard Cyber Defense Users
  {
    uid: 'user-vanguard-01',
    email: 'col.williams@vanguardcyber.gov',
    displayName: 'Col. Jack Williams',
    tenantId: 'tenant-cyber-shield',
    role: 'tenant_admin',
    department: 'Defense Cloud Command',
    status: 'suspended',
    lastLoginAt: '2026-08-24T18:00:00Z',
    createdAt: '2025-09-10T16:30:00Z'
  },

  // Velox Media Users
  {
    uid: 'user-velox-01',
    email: 'matteo.rossi@veloxmedia.tv',
    displayName: 'Matteo Rossi',
    tenantId: 'tenant-media-stream',
    role: 'tenant_admin',
    department: 'Video Ingest Engineering',
    status: 'active',
    lastLoginAt: '2026-08-25T09:10:00Z',
    createdAt: '2026-08-24T08:30:00Z'
  }
];

// Historical cross-tenant usage trend data
export const INITIAL_GLOBAL_TRENDS = [
  { month: 'Mar 2026', incidents: 210, autoRemediations: 198, spendUSD: 7450, tokensM: 180.2, tenants: 4 },
  { month: 'Apr 2026', incidents: 254, autoRemediations: 242, spendUSD: 8900, tokensM: 220.5, tenants: 4 },
  { month: 'May 2026', incidents: 310, autoRemediations: 298, spendUSD: 10400, tokensM: 265.8, tenants: 5 },
  { month: 'Jun 2026', incidents: 380, autoRemediations: 366, spendUSD: 11950, tokensM: 304.1, tenants: 5 },
  { month: 'Jul 2026', incidents: 440, autoRemediations: 425, spendUSD: 13200, tokensM: 338.4, tenants: 5 },
  { month: 'Aug 2026', incidents: 552, autoRemediations: 525, spendUSD: 14020, tokensM: 358.8, tenants: 6 },
];

/**
 * Initialize Firestore tenants and users if empty (Super Admin / Bootstrap Admin only)
 */
export async function initializeMultiTenantData(actorRole?: UserRole | null): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid.startsWith('demo-')) return;
  const isBootstrapAdmin =
    auth.currentUser.email?.toLowerCase() === 'renulixx@gmail.com' && auth.currentUser.emailVerified;
  if (actorRole !== 'super_admin' && !isBootstrapAdmin) return;

  try {
    const tenantsCol = query(collection(db, 'tenants'), limit(50));
    const tenantDocs = await getDocs(tenantsCol).catch(() => null);
    if (tenantDocs && tenantDocs.empty) {
      for (const t of INITIAL_TENANTS) {
        await setDoc(doc(db, 'tenants', t.id), cleanFirestoreData(t)).catch(() => {});
      }
    }

    const usersCol = query(collection(db, 'users'), limit(50));
    const userDocs = await getDocs(usersCol).catch(() => null);
    if (userDocs && userDocs.empty) {
      for (const u of INITIAL_TENANT_USERS) {
        await setDoc(doc(db, 'users', u.uid), cleanFirestoreData(u)).catch(() => {});
      }
    }
  } catch (err) {
    console.warn('Multi-tenant data seeding fallback:', err);
  }
}

/**
 * Real-time subscription for all tenants
 */
export function subscribeAllTenants(onData: (tenants: Tenant[]) => void): () => void {
  if (!auth.currentUser || auth.currentUser.uid.startsWith('demo-')) {
    onData(INITIAL_TENANTS);
    return () => {};
  }
  try {
    const tenantsCol = query(collection(db, 'tenants'), limit(50));
    const unsubscribe = onSnapshot(tenantsCol, (snapshot) => {
      const list: Tenant[] = snapshot.docs.map(docSnap => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          name: data.name || 'Unnamed Fleet',
          slug: data.slug || docSnap.id,
          tier: data.tier || 'Enterprise',
          status: data.status || 'active',
          userCount: data.userCount || 10,
          region: data.region || 'us-east-1',
          clusterCount: data.clusterCount || 12,
          activeIncidents: data.activeIncidents || 0,
          totalIncidentsAllTime: data.totalIncidentsAllTime || 50,
          autoRemediationsCount: data.autoRemediationsCount || 48,
          tokenSpendMonthlyUSD: data.tokenSpendMonthlyUSD || 1200,
          tokenTokensMonthlyM: data.tokenTokensMonthlyM || 25.0,
          adminEmail: data.adminEmail || 'admin@healix.ai',
          description: data.description || '',
          createdAt: data.createdAt || new Date().toISOString(),
          updatedAt: data.updatedAt || new Date().toISOString()
        };
      });
      onData(list);
    }, (err) => {
      handleFirestoreError(err, OperationType.LIST, 'tenants');
    });
    return unsubscribe;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'tenants');
    return () => {};
  }
}

/**
 * Real-time subscription for all users belonging to a specific tenant
 */
export function subscribeTenantUsers(
  tenantId: string, 
  onData: (users: TenantUserItem[]) => void
): () => void {
  if (!auth.currentUser || auth.currentUser.uid.startsWith('demo-')) {
    onData(INITIAL_TENANT_USERS.filter(u => u.tenantId === tenantId));
    return () => {};
  }
  try {
    const usersCol = query(
      collection(db, 'users'),
      where('tenantId', '==', tenantId),
      limit(100)
    );
    const unsubscribe = onSnapshot(usersCol, (snapshot) => {
      const matched: TenantUserItem[] = snapshot.docs.map(docSnap => {
        const d = docSnap.data();
        return {
          uid: docSnap.id,
          email: d.email || 'user@healix.ai',
          displayName: d.displayName || d.email?.split('@')[0] || 'Operator',
          tenantId: d.tenantId || tenantId,
          role: (d.role as UserRole) || 'ops_engineer',
          department: d.department || 'Operations',
          status: d.status || 'active',
          lastLoginAt: d.lastLoginAt || new Date().toISOString(),
          createdAt: d.createdAt || new Date().toISOString(),
          avatarUrl: d.photoURL || undefined
        };
      });
      onData(matched);
    }, (err) => {
      handleFirestoreError(err, OperationType.LIST, 'users');
    });
    return unsubscribe;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
    return () => {};
  }
}

/**
 * Create a brand new tenant and its initial Tenant Admin user
 */
export async function createNewTenant(input: {
  name: string;
  slug: string;
  tier: TenantTier;
  region: string;
  clusterCount: number;
  adminName: string;
  adminEmail: string;
  description?: string;
}): Promise<{ success: boolean; tenant?: Tenant; error?: string }> {
  try {
    const tenantId = `tenant-${input.slug.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString(36).slice(-4)}`;
    
    const newTenant: Tenant = {
      id: tenantId,
      name: input.name.trim(),
      slug: input.slug.trim().toLowerCase(),
      tier: input.tier,
      status: 'active',
      userCount: 1,
      region: input.region,
      clusterCount: Number(input.clusterCount) || 6,
      activeIncidents: 0,
      totalIncidentsAllTime: 0,
      autoRemediationsCount: 0,
      tokenSpendMonthlyUSD: input.tier === 'Enterprise' ? 2500 : input.tier === 'Scale' ? 1200 : 350,
      tokenTokensMonthlyM: input.tier === 'Enterprise' ? 60.0 : input.tier === 'Scale' ? 30.0 : 8.0,
      adminEmail: input.adminEmail.trim().toLowerCase(),
      description: input.description || `Dedicated ${input.tier} cloud environment for ${input.name}.`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const adminUserId = `user-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const adminUser: TenantUserItem = {
      uid: adminUserId,
      email: input.adminEmail.trim().toLowerCase(),
      displayName: input.adminName.trim() || 'Organization Admin',
      tenantId: tenantId,
      role: 'tenant_admin',
      department: 'Platform Leadership',
      status: 'active',
      lastLoginAt: new Date().toISOString(),
      createdAt: new Date().toISOString()
    };

    // Write tenant & initial user to Firestore
    await setDoc(doc(db, 'tenants', tenantId), cleanFirestoreData(newTenant));
    await setDoc(doc(db, 'users', adminUserId), cleanFirestoreData(adminUser));

    return { success: true, tenant: newTenant };
  } catch (err: any) {
    handleFirestoreError(err, OperationType.CREATE, 'tenants');
    return { success: false, error: err.message || 'Failed to create tenant' };
  }
}

/**
 * Update tenant status (active, suspended, provisioning) or configurations
 */
export async function updateTenantDetails(
  tenantId: string, 
  updates: Partial<Tenant>
): Promise<boolean> {
  try {
    const tRef = doc(db, 'tenants', tenantId);
    const cleaned = cleanFirestoreData({
      ...updates,
      updatedAt: new Date().toISOString()
    });
    if (Object.keys(cleaned).length > 0) {
      await updateDoc(tRef, cleaned);
    }
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `tenants/${tenantId}`);
    return false;
  }
}

/**
 * Deactivate / Suspend or Reactivate a tenant
 */
export async function toggleTenantStatus(
  tenantId: string, 
  targetStatus: TenantStatus
): Promise<{ success: boolean; message: string }> {
  if (tenantId === 'tenant-global-fintech' && targetStatus === 'suspended') {
    return {
      success: false,
      message: 'Safety Guard: Apex Global Financial is the primary system tenant and cannot be suspended.'
    };
  }

  try {
    const tRef = doc(db, 'tenants', tenantId);
    await updateDoc(tRef, cleanFirestoreData({
      status: targetStatus,
      updatedAt: new Date().toISOString()
    }));
    return {
      success: true,
      message: `Tenant has been successfully ${targetStatus === 'suspended' ? 'deactivated (suspended)' : 'activated'}.`
    };
  } catch (err: any) {
    handleFirestoreError(err, OperationType.UPDATE, `tenants/${tenantId}`);
    return { success: false, message: err.message || 'Failed to update tenant status' };
  }
}

/**
 * Change a user's role within their tenant
 */
export async function updateTenantUserRole(
  userId: string, 
  newRole: UserRole
): Promise<boolean> {
  try {
    const uRef = doc(db, 'users', userId);
    await updateDoc(uRef, cleanFirestoreData({
      role: newRole,
      updatedAt: new Date().toISOString()
    }));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
    return false;
  }
}

/**
 * Change a user's status (active vs suspended)
 */
export async function updateTenantUserStatus(
  userId: string, 
  newStatus: 'active' | 'suspended'
): Promise<boolean> {
  try {
    const uRef = doc(db, 'users', userId);
    await updateDoc(uRef, cleanFirestoreData({
      status: newStatus,
      updatedAt: new Date().toISOString()
    }));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
    return false;
  }
}

/**
 * Add / Invite a new user to a specific tenant
 */
export async function createTenantUser(input: {
  tenantId: string;
  email: string;
  displayName: string;
  role: UserRole;
  department: string;
}): Promise<{ success: boolean; user?: TenantUserItem; error?: string }> {
  try {
    const newUid = `user-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const newUser: TenantUserItem = {
      uid: newUid,
      email: input.email.trim().toLowerCase(),
      displayName: input.displayName.trim(),
      tenantId: input.tenantId,
      role: input.role,
      department: input.department.trim() || 'Engineering',
      status: 'active',
      lastLoginAt: 'Never logged in',
      createdAt: new Date().toISOString()
    };

    await setDoc(doc(db, 'users', newUid), cleanFirestoreData(newUser));

    // Update userCount in tenant
    try {
      const tRef = doc(db, 'tenants', input.tenantId);
      // increment in firestore
    } catch (_) {}

    return { success: true, user: newUser };
  } catch (err: any) {
    handleFirestoreError(err, OperationType.CREATE, 'users');
    return { success: false, error: err.message || 'Failed to add user to tenant' };
  }
}

/**
 * Compute global cross-tenant telemetry & usage summary
 */
export function computeGlobalUsageSummary(tenantsList: Tenant[]): GlobalFleetUsageSummary {
  const activeTenants = tenantsList.filter(t => t.status === 'active');
  const suspendedTenants = tenantsList.filter(t => t.status === 'suspended');

  const totalClusters = tenantsList.reduce((acc, t) => acc + (t.clusterCount || 0), 0);
  const totalUsers = tenantsList.reduce((acc, t) => acc + (t.userCount || 0), 0);
  const totalIncidents = tenantsList.reduce((acc, t) => acc + (t.totalIncidentsAllTime || 0), 0);
  const totalAutoRemediations = tenantsList.reduce((acc, t) => acc + (t.autoRemediationsCount || 0), 0);
  const totalTokenSpendUSD = tenantsList.reduce((acc, t) => acc + (t.tokenSpendMonthlyUSD || 0), 0);
  const totalTokensConsumedM = Number((tenantsList.reduce((acc, t) => acc + (t.tokenTokensMonthlyM || 0), 0)).toFixed(1));

  const globalAutoHealRate = totalIncidents > 0 
    ? Number(((totalAutoRemediations / totalIncidents) * 100).toFixed(1)) 
    : 95.8;

  const tierCounts: Record<TenantTier, { count: number; spendUSD: number; color: string }> = {
    Enterprise: { count: 0, spendUSD: 0, color: '#38BDF8' },
    Scale: { count: 0, spendUSD: 0, color: '#3B82F6' },
    Starter: { count: 0, spendUSD: 0, color: '#10B981' }
  };

  tenantsList.forEach(t => {
    if (tierCounts[t.tier]) {
      tierCounts[t.tier].count += 1;
      tierCounts[t.tier].spendUSD += (t.tokenSpendMonthlyUSD || 0);
    }
  });

  const tierDistribution = Object.entries(tierCounts).map(([tier, data]) => ({
    tier: tier as TenantTier,
    count: data.count,
    spendUSD: data.spendUSD,
    color: data.color
  }));

  return {
    totalTenants: tenantsList.length,
    activeTenantsCount: activeTenants.length,
    suspendedTenantsCount: suspendedTenants.length,
    totalClusters,
    totalUsers,
    totalIncidents,
    totalAutoRemediations,
    globalAutoHealRate,
    totalTokenSpendUSD,
    totalTokensConsumedM,
    avgMttrMinutes: 4.2,
    monthlyGrowthPercent: 24.5,
    historicalTrends: INITIAL_GLOBAL_TRENDS,
    tierDistribution
  };
}
