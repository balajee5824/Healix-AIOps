import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getAuth, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInAnonymously,
  sendPasswordResetEmail,
  signOut as fbSignOut,
  onAuthStateChanged,
  onIdTokenChanged,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
  User as FirebaseUser
} from 'firebase/auth';
import { 
  getFirestore, 
  initializeFirestore,
  doc, 
  getDoc,
  getDocFromServer,
  setDoc, 
  updateDoc, 
  deleteDoc,
  deleteField,
  collection, 
  getDocs, 
  query, 
  where,
  orderBy,
  limit,
  onSnapshot,
  runTransaction,
  writeBatch
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

export const auth = getAuth(app);

let persistenceInitPromise: Promise<void> | null = null;
export function ensureAuthPersistence(): Promise<void> {
  if (!persistenceInitPromise) {
    persistenceInitPromise = (async () => {
      try {
        await setPersistence(auth, browserLocalPersistence);
      } catch {
        try {
          await setPersistence(auth, browserSessionPersistence);
        } catch {
          try {
            await setPersistence(auth, inMemoryPersistence);
          } catch {
            // Preserve default runtime persistence if all browser storage layers are locked down
          }
        }
      }
    })();
  }
  return persistenceInitPromise;
}

const databaseId = firebaseConfig.firestoreDatabaseId;
let firestoreDb: ReturnType<typeof getFirestore>;
try {
  firestoreDb = databaseId
    ? initializeFirestore(app, { ignoreUndefinedProperties: true }, databaseId)
    : initializeFirestore(app, { ignoreUndefinedProperties: true });
} catch {
  firestoreDb = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
}
export const db = firestoreDb;
export const googleProvider = new GoogleAuthProvider();

let connectionChecked = false;
export function testConnection(): void {
  if (connectionChecked) return;
  connectionChecked = true;
  void getDocFromServer(doc(db, 'test', 'connection')).catch((error: unknown) => {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline')) {
      console.warn('Firestore startup check: client is offline or unable to reach Firebase backend.');
    }
  });
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): void {
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
}

/**
 * Strips undefined values recursively (handling objects and arrays at all depths)
 * so Firestore never throws "Unsupported field value: undefined"
 */
export function cleanFirestoreData<T>(data: T): any {
  if (data === undefined) {
    return undefined;
  }
  if (data === null || typeof data !== 'object') {
    return data;
  }
  if (data instanceof Date) {
    return data;
  }
  if (Array.isArray(data)) {
    return data
      .map((item) => cleanFirestoreData(item))
      .filter((item) => item !== undefined);
  }
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(data as Record<string, any>)) {
    if (value === undefined) {
      continue;
    }
    const cleaned = cleanFirestoreData(value);
    if (cleaned !== undefined) {
      result[key] = cleaned;
    }
  }
  return result;
}

export {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInAnonymously,
  sendPasswordResetEmail,
  fbSignOut,
  onAuthStateChanged,
  onIdTokenChanged,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  collection,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  runTransaction,
  writeBatch
};
export type { FirebaseUser };
