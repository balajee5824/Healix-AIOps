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
  cleanFirestoreData,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { writeBatch } from 'firebase/firestore';

export type SeedDomainKey =
  | 'overview'
  | 'audit'
  | 'correlation'
  | 'finops'
  | 'integrations'
  | 'decision_engine'
  | 'remediation'
  | 'custom_agents'
  | 'playbooks'
  | 'shadow_mode'
  | 'observability'
  | 'ai_governance'
  | 'ai_router'
  | 'knowledge'
  | 'sops'
  | 'sop_drift'
  | 'immune_gate'
  | 'on_call'
  | 'status_page'
  | 'pilot_activation'
  | 'multi_tenant'
  | 'persona_configs'
  | 'global_policies';

const inFlightSeeds = new Map<string, Promise<boolean>>();
const completedSeedCache = new Set<string>();

let activeSeedActorRole: string | null = null;

/**
 * Keeps seeding helper aware of the current signed-in user's role so read-only
 * roles (viewer, auditor) skip automatic collection seeding writes without errors.
 */
export function setFirestoreSeedActorRole(role: string | null): void {
  activeSeedActorRole = role;
}

export function canCurrentRoleSeedOperationalData(): boolean {
  if (!auth?.currentUser) return false;
  if (auth.currentUser.email === 'renulixx@gmail.com' && auth.currentUser.emailVerified) {
    return true;
  }
  if (!activeSeedActorRole) return true;
  return (
    activeSeedActorRole === 'super_admin' ||
    activeSeedActorRole === 'tenant_admin' ||
    activeSeedActorRole === 'ops_engineer' ||
    activeSeedActorRole === 'approver'
  );
}

/**
 * Generates a deterministic, tenant-scoped Firestore document ID
 * complying with ^[a-zA-Z0-9_\-.]+$ and maxLength <= 128.
 */
export function scopedDocId(tenantId: string, rawId: string): string {
  const cleanTenant = String(tenantId || 'default').replace(/[^a-zA-Z0-9_\-.]/g, '_');
  const cleanRaw = String(rawId || 'item').replace(/[^a-zA-Z0-9_\-.]/g, '_');
  if (cleanRaw.startsWith(`${cleanTenant}__`)) {
    return cleanRaw.slice(0, 128);
  }
  return `${cleanTenant}__${cleanRaw}`.slice(0, 128);
}

/**
 * Clears in-memory seed tracking (useful during explicit test/reset flows, never used in production reloads).
 */
export function clearLocalSeedCache(tenantId?: string): void {
  if (!tenantId) {
    completedSeedCache.clear();
    return;
  }
  for (const key of Array.from(completedSeedCache)) {
    if (key.startsWith(`${tenantId}::`)) {
      completedSeedCache.delete(key);
    }
  }
}

/**
 * Writes an array of records into a Firestore collection in atomic batches (max 400 per batch)
 * ONLY if the collection currently has 0 documents for `tenantId`.
 */
export async function seedTenantCollectionIfEmpty<T extends Record<string, any>>(
  collectionName: string,
  tenantId: string,
  items: T[],
  getId: (item: T) => string,
  options?: { omitTenantWhereCheck?: boolean }
): Promise<boolean> {
  if (!auth?.currentUser || !db || !tenantId || items.length === 0) return false;
  if (!canCurrentRoleSeedOperationalData()) return false;

  const colRef = collection(db, collectionName);
  const checkQ = options?.omitTenantWhereCheck
    ? query(colRef, limit(1))
    : query(colRef, where('tenantId', '==', tenantId), limit(1));

  const existingSnap = await getDocs(checkQ);
  if (!existingSnap.empty) {
    return false;
  }

  const chunkSize = 400;
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const item of chunk) {
      const rawId = getId(item);
      const docId = options?.omitTenantWhereCheck ? rawId : scopedDocId(tenantId, rawId);
      const payload = cleanFirestoreData({
        ...item,
        id: item.id || rawId,
        tenantId: item.tenantId || tenantId,
      });
      batch.set(doc(db, collectionName, docId), payload, { merge: true });
    }
    await batch.commit();
  }
  return true;
}

/**
 * Ensures a tenant domain is seeded at most once using a persistent Firestore sentinel
 * (`tenant_seed_state/{tenantId}`) plus an in-flight deduplication promise map.
 * Never overwrites existing Firestore records on subsequent runs or reloads.
 */
export async function ensureTenantDomainSeeded(
  tenantId: string,
  domain: SeedDomainKey,
  seedFn: () => Promise<void>
): Promise<boolean> {
  if (!auth?.currentUser || !db || !tenantId) return false;
  if (!canCurrentRoleSeedOperationalData()) return false;

  const cacheKey = `${tenantId}::${domain}`;
  if (completedSeedCache.has(cacheKey)) return true;

  const existingPromise = inFlightSeeds.get(cacheKey);
  if (existingPromise) return existingPromise;

  const promise = (async () => {
    try {
      const sentinelRef = doc(db, 'tenant_seed_state', tenantId);
      let alreadySeeded = false;
      try {
        const sentinelSnap = await getDoc(sentinelRef);
        if (sentinelSnap.exists() && sentinelSnap.data()?.seededDomains?.[domain] === true) {
          alreadySeeded = true;
        }
      } catch {
        // Proceed with collection-level emptiness check if sentinel cannot be read yet
      }

      if (alreadySeeded) {
        completedSeedCache.add(cacheKey);
        return true;
      }

      await seedFn();

      await setDoc(
        sentinelRef,
        cleanFirestoreData({
          tenantId,
          seededDomains: { [domain]: true },
          updatedAt: new Date().toISOString(),
        }),
        { merge: true }
      ).catch((err) => {
        handleFirestoreError(err, OperationType.WRITE, `tenant_seed_state/${tenantId}`);
      });

      completedSeedCache.add(cacheKey);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `seed/${tenantId}/${domain}`);
      return false;
    } finally {
      inFlightSeeds.delete(cacheKey);
    }
  })();

  inFlightSeeds.set(cacheKey, promise);
  return promise;
}
