import {
  auth,
  db,
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  query,
  where,
  limit,
  onSnapshot,
  cleanFirestoreData,
  handleFirestoreError,
  OperationType
} from './firebase';
import { ensureTenantDomainSeeded, scopedDocId, seedTenantCollectionIfEmpty } from './firestoreSeed';
import { createAuditLogEntry } from './auditData';

export interface GlobalAdminPolicyConfig {
  tenantId: string;
  enforceSsoMfa: boolean;
  sessionTimeoutMinutes: number;
  ssoProvider: string;
  ssoMetadataUrl: string;
  activeLlmEngine: string;
  maxMonthlyTenantTokensUSD: number;
  kmsProvider: string;
  kmsKeyArn: string;
  keyRotationDays: number;
  auditRetentionDays: number;
  emergencyKillSwitchActive: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface GlobalPolicyChangelogEntry {
  id: string;
  tenantId: string;
  timestamp: string;
  field: string;
  previousValue: string;
  newValue: string;
  changedBy: string;
  rationale: string;
}

export const DEFAULT_GLOBAL_POLICIES: GlobalAdminPolicyConfig = {
  tenantId: 'tenant-global-fintech',
  enforceSsoMfa: true,
  sessionTimeoutMinutes: 60,
  ssoProvider: 'aws_iam_identity_center',
  ssoMetadataUrl: 'https://portal.sso.us-east-1.amazonaws.com/saml/metadata/Njk4MjE0NDEyMDA5',
  activeLlmEngine: 'healix_copilot',
  maxMonthlyTenantTokensUSD: 25000,
  kmsProvider: 'aws_kms',
  kmsKeyArn: 'arn:aws:kms:us-east-1:481920418832:key/c48921ea-782b-4190-b1a9',
  keyRotationDays: 90,
  auditRetentionDays: 365,
  emergencyKillSwitchActive: false,
  updatedAt: '2026-08-25T00:00:00Z',
  updatedBy: 'Sarah Lin (super_admin)'
};

const globalPoliciesMemoryCache = new Map<string, GlobalAdminPolicyConfig>();

export async function ensureGlobalPoliciesSeeded(tenantId: string): Promise<boolean> {
  if (!tenantId) return false;
  return ensureTenantDomainSeeded(tenantId, 'global_policies', async () => {
    await seedTenantCollectionIfEmpty(
      'global_policies',
      tenantId,
      [{ ...DEFAULT_GLOBAL_POLICIES, tenantId }],
      (item) => item.tenantId
    );
  });
}

export function subscribeGlobalPolicies(
  tenantId: string,
  onUpdate: (policy: GlobalAdminPolicyConfig) => void
): () => void {
  if (!auth?.currentUser || !db || !tenantId) {
    onUpdate(globalPoliciesMemoryCache.get(tenantId) || { ...DEFAULT_GLOBAL_POLICIES, tenantId });
    return () => {};
  }
  void ensureGlobalPoliciesSeeded(tenantId);
  const docRef = doc(db, 'global_policies', scopedDocId(tenantId, tenantId));
  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as GlobalAdminPolicyConfig;
        globalPoliciesMemoryCache.set(tenantId, data);
        onUpdate(data);
      } else {
        const fallback = globalPoliciesMemoryCache.get(tenantId) || { ...DEFAULT_GLOBAL_POLICIES, tenantId };
        onUpdate(fallback);
      }
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, `global_policies/${tenantId}`);
    }
  );
}

export async function saveGlobalPoliciesToDb(
  tenantId: string,
  config: GlobalAdminPolicyConfig,
  actorName: string
): Promise<void> {
  globalPoliciesMemoryCache.set(tenantId, config);
  if (!auth?.currentUser || !db) return;
  const docId = scopedDocId(tenantId, tenantId);
  try {
    await setDoc(
      doc(db, 'global_policies', docId),
      cleanFirestoreData({
        ...config,
        tenantId,
        updatedAt: new Date().toISOString(),
        updatedBy: actorName
      }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `global_policies/${docId}`);
  }
}

export async function logGlobalPolicyChange(
  tenantId: string,
  field: string,
  previousValue: string,
  newValue: string,
  changedBy: string,
  rationale: string
): Promise<void> {
  if (!auth?.currentUser || !db) return;
  const entryId = `gpol-change-${Date.now().toString().slice(-6)}`;
  const docId = scopedDocId(tenantId, entryId);
  const entry: GlobalPolicyChangelogEntry = {
    id: entryId,
    tenantId,
    timestamp: new Date().toISOString(),
    field,
    previousValue,
    newValue,
    changedBy,
    rationale
  };
  try {
    await setDoc(doc(db, 'global_policy_changelog', docId), cleanFirestoreData(entry), { merge: true });
    await createAuditLogEntry(
      tenantId,
      {
        id: 'usr-super-admin',
        name: changedBy,
        email: auth.currentUser?.email || 'admin@healix.internal',
        role: 'super_admin',
        mfaAuthenticated: true
      },
      'global_policy_updated',
      'system_policy',
      `Global Policy Updated: ${field}`,
      {
        type: 'Global Admin Policy',
        id: field,
        name: field,
        tenantId
      },
      'settings',
      'high',
      `Global policy "${field}" changed from "${previousValue}" to "${newValue}". Rationale: ${rationale}`,
      { field, previousValue, newValue, rationale }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `global_policy_changelog/${docId}`);
  }
}
