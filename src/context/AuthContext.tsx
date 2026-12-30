import React, { createContext, useContext, useEffect, useState } from 'react';
import { 
  auth, 
  db, 
  googleProvider, 
  ensureAuthPersistence,
  testConnection,
  signInWithPopup, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signInAnonymously,
  fbSignOut, 
  onAuthStateChanged,
  onIdTokenChanged,
  doc, 
  getDoc, 
  setDoc, 
  collection, 
  getDocs,
  query,
  limit,
  onSnapshot,
  cleanFirestoreData,
  FirebaseUser
} from '../lib/firebase';
import { UserProfile, UserRole, Tenant, RolePermission } from '../types';
import { INITIAL_TENANTS, ROLE_DEFINITIONS } from '../lib/rbac';
import { useTheme, Theme } from './ThemeContext';
import { getPersonaAvatarMeta } from '../lib/personaAvatars';
import { clearChunkReloadGuard } from '../lib/lazyWithRetry';

const UI_SESSION_KEY = 'healix_ui_session_v1';
const NAV_STATE_KEY = 'healix_nav_state_v1';
const TOKEN_KEEPALIVE_INTERVAL_MS = 45 * 60 * 1000;
const VALID_ROLES: UserRole[] = [
  'super_admin',
  'tenant_admin',
  'ops_engineer',
  'approver',
  'auditor',
  'viewer',
];

interface UiSessionContinuity {
  mode: 'preview' | 'firebase';
  role: UserRole;
  simulatedRole: UserRole | null;
  tenantId: string;
  uid?: string;
  displayName?: string;
  email?: string;
}

function isValidRole(value: unknown): value is UserRole {
  return typeof value === 'string' && VALID_ROLES.includes(value as UserRole);
}

/**
 * Reads ONLY non-sensitive UI continuity metadata (active role/tenant/preview flag).
 * Never stores passwords, ID tokens, OAuth secrets, or API keys.
 */
function readUiSession(): UiSessionContinuity | null {
  for (const storage of [
    () => window.sessionStorage,
    () => window.localStorage,
  ]) {
    try {
      const raw = storage().getItem(UI_SESSION_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Partial<UiSessionContinuity>;
      if (
        (parsed.mode === 'preview' || parsed.mode === 'firebase') &&
        isValidRole(parsed.role)
      ) {
        return {
          mode: parsed.mode,
          role: parsed.role,
          simulatedRole: isValidRole(parsed.simulatedRole) ? parsed.simulatedRole : null,
          tenantId:
            typeof parsed.tenantId === 'string' && parsed.tenantId.trim()
              ? parsed.tenantId
              : INITIAL_TENANTS[0].id,
          uid: typeof parsed.uid === 'string' ? parsed.uid : undefined,
          displayName: typeof parsed.displayName === 'string' ? parsed.displayName : undefined,
          email: typeof parsed.email === 'string' ? parsed.email : undefined,
        };
      }
    } catch {
      // Ignore storage access errors in sandboxed iframes
    }
  }
  return null;
}

function writeUiSession(session: UiSessionContinuity): void {
  const serialized = JSON.stringify(session);
  try {
    window.sessionStorage.setItem(UI_SESSION_KEY, serialized);
  } catch {
    // Ignore storage write errors
  }
  try {
    window.localStorage.setItem(UI_SESSION_KEY, serialized);
  } catch {
    // Ignore storage write errors
  }
}

function clearUiSession(): void {
  for (const key of [UI_SESSION_KEY, NAV_STATE_KEY]) {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore
    }
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore
    }
  }
  clearChunkReloadGuard();
}

function buildPreviewProfile(role: UserRole, tenantId: string, overrides?: Partial<UserProfile>): UserProfile {
  const personaMeta = getPersonaAvatarMeta(role);
  const roleInfo = ROLE_DEFINITIONS[role];
  return {
    uid: overrides?.uid || `demo-${role}`,
    email: overrides?.email || `${role}@healix.ai`,
    displayName: overrides?.displayName || `${personaMeta.personaName} (${roleInfo?.name || role})`,
    photoURL: personaMeta.imageUrl,
    tenantId: tenantId || INITIAL_TENANTS[0].id,
    role,
    status: 'active',
    department: overrides?.department || personaMeta.department || 'Operations',
    createdAt: overrides?.createdAt || new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
  };
}

interface AuthContextType {
  user: FirebaseUser | null;
  userProfile: UserProfile | null;
  activeTenant: Tenant | null;
  tenants: Tenant[];
  roles: Record<UserRole, RolePermission>;
  loading: boolean;
  error: string | null;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  registerWithEmail: (email: string, pass: string, name: string, role?: UserRole) => Promise<void>;
  logout: () => Promise<void>;
  switchTenant: (tenantId: string) => void;
  simulateRole: (role: UserRole) => void;
  isSimulatedRole: boolean;
  sessionExpiredMessage: string | null;
  expireSession: (reason?: string) => Promise<void>;
  clearSessionExpiredMessage: () => void;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialUiSession = React.useMemo(() => readUiSession(), []);
  const initialPreviewProfile = React.useMemo(() => {
    if (initialUiSession?.mode === 'preview') {
      const effectiveRole = initialUiSession.simulatedRole || initialUiSession.role;
      return buildPreviewProfile(effectiveRole, initialUiSession.tenantId, {
        uid: initialUiSession.uid || `demo-${initialUiSession.role}`,
        displayName: initialUiSession.displayName,
        email: initialUiSession.email,
      });
    }
    return null;
  }, [initialUiSession]);

  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(initialPreviewProfile);
  const [activeTenant, setActiveTenant] = useState<Tenant | null>(() => {
    if (initialUiSession?.tenantId) {
      return INITIAL_TENANTS.find((t) => t.id === initialUiSession.tenantId) || INITIAL_TENANTS[0];
    }
    return INITIAL_TENANTS[0];
  });
  const [tenants, setTenants] = useState<Tenant[]>(INITIAL_TENANTS);
  const [roles, setRoles] = useState<Record<UserRole, RolePermission>>(ROLE_DEFINITIONS);
  const [loading, setLoading] = useState<boolean>(() => !initialPreviewProfile);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState<string | null>(null);
  const [simulatedRole, setSimulatedRole] = useState<UserRole | null>(
    () => initialUiSession?.simulatedRole || null
  );
  const { syncThemeForUser } = useTheme();

  const tenantsRef = React.useRef<Tenant[]>(INITIAL_TENANTS);
  const registeringRef = React.useRef<boolean>(false);
  const initialHydrationDoneRef = React.useRef<boolean>(Boolean(initialPreviewProfile));
  const manualDemoSessionRef = React.useRef<boolean>(Boolean(initialPreviewProfile));
  const userProfileRef = React.useRef<UserProfile | null>(initialPreviewProfile);
  const simulatedRoleRef = React.useRef<UserRole | null>(initialUiSession?.simulatedRole || null);
  const activeTenantRef = React.useRef<Tenant | null>(activeTenant);

  useEffect(() => {
    tenantsRef.current = tenants;
  }, [tenants]);

  useEffect(() => {
    userProfileRef.current = userProfile;
  }, [userProfile]);

  useEffect(() => {
    simulatedRoleRef.current = simulatedRole;
  }, [simulatedRole]);

  useEffect(() => {
    activeTenantRef.current = activeTenant;
  }, [activeTenant]);

  // Sync theme immediately if restoring a persisted preview session on reload
  useEffect(() => {
    if (initialPreviewProfile) {
      syncThemeForUser(initialPreviewProfile.uid);
    }
  }, [initialPreviewProfile, syncThemeForUser]);

  // Configure persistence once and listen to Firebase Auth & ID token updates without unmounting AppShell
  useEffect(() => {
    let active = true;
    let resolved = Boolean(initialPreviewProfile);

    const safetyTimer = window.setTimeout(() => {
      if (!resolved && active) {
        resolved = true;
        initialHydrationDoneRef.current = true;
        setLoading(false);
      }
    }, 4500);

    let unsubscribeAuth = () => {};
    let unsubscribeIdToken = () => {};

    const bootstrapAuth = async () => {
      await ensureAuthPersistence();
      const authWithReady = auth as typeof auth & { authStateReady?: () => Promise<void> };
      if (typeof authWithReady.authStateReady === 'function') {
        await authWithReady.authStateReady().catch(() => {});
      }
      if (!active) return;

      unsubscribeAuth = onAuthStateChanged(auth, async (fbUser) => {
        if (!active) return;
        resolved = true;
        window.clearTimeout(safetyTimer);

        if (fbUser) {
          manualDemoSessionRef.current = false;
          testConnection();
          setUser(fbUser);

          try {
            const userDocRef = doc(db, 'users', fbUser.uid);
            const userDocSnap = await getDoc(userDocRef).catch((offlineErr) => {
              console.warn('User profile document fetch warning (client offline or initializing):', offlineErr?.message || offlineErr);
              return null;
            });

            if (!active) return;

            if (userDocSnap && userDocSnap.exists()) {
              const data = userDocSnap.data() as UserProfile & { preferences?: { theme?: Theme } };
              const savedUi = readUiSession();
              const restoredTenantId =
                savedUi?.mode === 'firebase' && savedUi.uid === fbUser.uid
                  ? savedUi.tenantId
                  : data.tenantId;
              const restoredSimRole =
                savedUi?.mode === 'firebase' && savedUi.uid === fbUser.uid
                  ? savedUi.simulatedRole
                  : simulatedRoleRef.current;
              const tenantMatch =
                tenantsRef.current.find((t) => t.id === restoredTenantId) || INITIAL_TENANTS[0];

              setUserProfile(data);
              if (restoredSimRole) {
                setSimulatedRole(restoredSimRole);
              }
              setActiveTenant(tenantMatch);
              syncThemeForUser(fbUser.uid, data.preferences?.theme || null);
              writeUiSession({
                mode: 'firebase',
                role: data.role,
                simulatedRole: restoredSimRole || null,
                tenantId: tenantMatch.id,
                uid: fbUser.uid,
              });
            } else if (!registeringRef.current) {
              const isBootstrapAdmin =
                fbUser.email?.toLowerCase() === 'renulixx@gmail.com' && fbUser.emailVerified;
              const defaultRole: UserRole = isBootstrapAdmin ? 'super_admin' : 'tenant_admin';
              const newProfile: UserProfile = {
                uid: fbUser.uid,
                email: fbUser.email || 'operator@healix.ai',
                displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Enterprise Operator',
                photoURL: fbUser.photoURL || undefined,
                tenantId: INITIAL_TENANTS[0].id,
                role: defaultRole,
                status: 'active',
                department: 'Site Reliability Engineering',
                createdAt: new Date().toISOString(),
                lastLoginAt: new Date().toISOString(),
              };

              await setDoc(userDocRef, cleanFirestoreData(newProfile)).catch(() => {});
              if (!active) return;
              setUserProfile(newProfile);
              setActiveTenant(INITIAL_TENANTS[0]);
              writeUiSession({
                mode: 'firebase',
                role: newProfile.role,
                simulatedRole: simulatedRoleRef.current || null,
                tenantId: newProfile.tenantId,
                uid: fbUser.uid,
              });
            }
          } catch (err: any) {
            console.warn('User profile initialization fallback:', err?.message || err);
            if (!active) return;
            const isBootstrapAdmin =
              fbUser.email?.toLowerCase() === 'renulixx@gmail.com' && fbUser.emailVerified;
            const fallbackRole: UserRole = isBootstrapAdmin ? 'super_admin' : 'tenant_admin';
            setUserProfile({
              uid: fbUser.uid,
              email: fbUser.email || 'operator@healix.ai',
              displayName: fbUser.displayName || 'Operations Lead',
              photoURL: fbUser.photoURL || undefined,
              tenantId: INITIAL_TENANTS[0].id,
              role: fallbackRole,
              status: 'active',
              createdAt: new Date().toISOString(),
            });
            writeUiSession({
              mode: 'firebase',
              role: fallbackRole,
              simulatedRole: simulatedRoleRef.current || null,
              tenantId: INITIAL_TENANTS[0].id,
              uid: fbUser.uid,
            });
          }
        } else {
          // Preserve active local demo / Quick Role Preview sessions across auth checks & reloads
          const savedUi = readUiSession();
          const currentProfile = userProfileRef.current;
          if (
            manualDemoSessionRef.current ||
            savedUi?.mode === 'preview' ||
            currentProfile?.uid?.startsWith('demo-')
          ) {
            if (!currentProfile && savedUi?.mode === 'preview') {
              const roleToUse = savedUi.simulatedRole || savedUi.role;
              setUserProfile(
                buildPreviewProfile(roleToUse, savedUi.tenantId, {
                  uid: savedUi.uid || `demo-${savedUi.role}`,
                  displayName: savedUi.displayName,
                  email: savedUi.email,
                })
              );
              if (savedUi.simulatedRole) {
                setSimulatedRole(savedUi.simulatedRole);
              }
            }
          } else {
            setUser(null);
            setUserProfile(null);
            setSimulatedRole(null);
            syncThemeForUser(null);
            clearUiSession();
          }
        }

        initialHydrationDoneRef.current = true;
        setLoading(false);
      });

      // Keep Firebase user credentials fresh silently without toggling loading/unmounting workspace
      unsubscribeIdToken = onIdTokenChanged(auth, (fbUser) => {
        if (!active || !fbUser) return;
        setUser(fbUser);
      });
    };

    void bootstrapAuth();

    return () => {
      active = false;
      window.clearTimeout(safetyTimer);
      unsubscribeAuth();
      unsubscribeIdToken();
    };
  }, [initialPreviewProfile, syncThemeForUser]);

  // Silent token keep-alive when tab returns to foreground or on long sessions
  useEffect(() => {
    const terminalAuthCodes = new Set([
      'auth/user-disabled',
      'auth/user-token-expired',
      'auth/invalid-user-token',
      'auth/user-not-found',
    ]);

    const refreshCurrentToken = async () => {
      const currentUser = auth.currentUser;
      if (!currentUser) return;
      try {
        await currentUser.getIdToken(false);
      } catch (err: any) {
        const code = err?.code || '';
        if (terminalAuthCodes.has(code)) {
          manualDemoSessionRef.current = false;
          clearUiSession();
          await fbSignOut(auth).catch(() => {});
          setUser(null);
          setUserProfile(null);
          setSimulatedRole(null);
          setSessionExpiredMessage(
            'Your authentication credentials were revoked or expired. Please sign in again.'
          );
        }
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshCurrentToken();
      }
    };

    const keepAliveTimer = window.setInterval(() => {
      void refreshCurrentToken();
    }, TOKEN_KEEPALIVE_INTERVAL_MS);

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(keepAliveTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Global listener for expired/invalid session events — verifies token refresh before forcing sign-out
  useEffect(() => {
    const onSessionExpired = async (event: Event) => {
      const custom = event as CustomEvent<{ reason?: string; force?: boolean }>;
      const reason =
        custom?.detail?.reason ||
        'Your session has expired or is no longer valid. Please sign in again to continue.';

      // Ignore false-positive API 401 notifications in preview/demo mode unless forced
      if (!custom?.detail?.force && (!auth.currentUser || manualDemoSessionRef.current)) {
        return;
      }

      if (!custom?.detail?.force && auth.currentUser) {
        try {
          await auth.currentUser.getIdToken(true);
          return;
        } catch {
          // Proceed with sign-out if refresh fails
        }
      }

      manualDemoSessionRef.current = false;
      clearUiSession();
      void fbSignOut(auth).catch(() => {});
      setUser(null);
      setUserProfile(null);
      setSimulatedRole(null);
      setSessionExpiredMessage(reason);
    };
    window.addEventListener('healix:session-expired', onSessionExpired as EventListener);
    return () => window.removeEventListener('healix:session-expired', onSessionExpired as EventListener);
  }, []);

  // Initialize and subscribe to Firestore tenants & roles ONLY when signed in to Firebase Auth
  useEffect(() => {
    if (!auth.currentUser || !user || user.uid.startsWith('demo-')) {
      return;
    }

    let unsubscribeTenants = () => {};
    let cancelled = false;
    const isBootstrapAdmin =
      user.email?.toLowerCase() === 'renulixx@gmail.com' && user.emailVerified;
    const canSeedGlobal = isBootstrapAdmin || userProfile?.role === 'super_admin';

    async function syncTenantsAndRoles() {
      try {
        const tenantsQuery = query(collection(db, 'tenants'), limit(50));
        const tenantDocs = await getDocs(tenantsQuery).catch(() => null);
        if (cancelled) return;

        if (tenantDocs && !tenantDocs.empty) {
          const loadedTenants = tenantDocs.docs.map(d => ({ id: d.id, ...d.data() } as Tenant));
          setTenants(loadedTenants);
          setActiveTenant(prev => loadedTenants.find(t => t.id === prev?.id) || loadedTenants[0]);
        } else if (canSeedGlobal) {
          for (const t of INITIAL_TENANTS) {
            await setDoc(doc(db, 'tenants', t.id), cleanFirestoreData(t)).catch(() => {});
          }
        }

        if (cancelled) return;
        unsubscribeTenants = onSnapshot(tenantsQuery, (snapshot) => {
          if (!snapshot.empty) {
            const loadedTenants = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Tenant));
            setTenants(loadedTenants);
            setActiveTenant(prev => loadedTenants.find(t => t.id === prev?.id) || loadedTenants[0]);
          }
        }, (err) => {
          console.warn('Tenants real-time listener error:', err);
        });

        const roleQuery = query(collection(db, 'role_permissions'), limit(20));
        const roleDocs = await getDocs(roleQuery).catch(() => null);
        if (cancelled) return;

        if (roleDocs && !roleDocs.empty) {
          const loadedRoles = { ...ROLE_DEFINITIONS };
          roleDocs.docs.forEach(d => {
            const data = d.data() as RolePermission;
            loadedRoles[d.id as UserRole] = data;
          });
          setRoles(loadedRoles);
        } else if (canSeedGlobal) {
          for (const [key, value] of Object.entries(ROLE_DEFINITIONS)) {
            await setDoc(doc(db, 'role_permissions', key), cleanFirestoreData(value)).catch(() => {});
          }
        }
      } catch (err) {
        console.warn('Firestore seeding check (using local in-memory fallback):', err);
      }
    }

    void syncTenantsAndRoles();
    return () => {
      cancelled = true;
      unsubscribeTenants();
    };
  }, [user, userProfile?.role]);

  const loginWithGoogle = async () => {
    try {
      setError(null);
      manualDemoSessionRef.current = false;
      await ensureAuthPersistence();
      if (!initialHydrationDoneRef.current) {
        setLoading(true);
      }
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      console.warn('Google Sign-In failed or popup was closed:', err?.message || err);
      setError(err.message || 'Failed to sign in with Google');
      setLoading(false);
      throw err;
    }
  };

  const loginWithEmail = async (email: string, pass: string) => {
    try {
      setError(null);
      manualDemoSessionRef.current = false;
      await ensureAuthPersistence();
      if (!initialHydrationDoneRef.current) {
        setLoading(true);
      }
      await signInWithEmailAndPassword(auth, email, pass);
    } catch (err: any) {
      console.warn('Email Sign-In note:', err?.code || err?.message || err);
      // If Email/Password auth is disabled in Firebase Console, fallback to Anonymous or Local Demo Session
      if (err.code === 'auth/operation-not-allowed' || String(err.message).includes('operation-not-allowed')) {
        try {
          const anonCred = await signInAnonymously(auth);
          const inferredRole: UserRole = email.includes('admin') ? 'tenant_admin' : 'ops_engineer';
          const fallbackProfile: UserProfile = {
            uid: anonCred.user.uid,
            email,
            displayName: email.split('@')[0] || 'Enterprise Operator',
            tenantId: INITIAL_TENANTS[0].id,
            role: inferredRole,
            status: 'active',
            department: 'Operations',
            createdAt: new Date().toISOString(),
            lastLoginAt: new Date().toISOString(),
          };
          await setDoc(doc(db, 'users', anonCred.user.uid), cleanFirestoreData(fallbackProfile)).catch(() => {});
          setUser(anonCred.user);
          setUserProfile(fallbackProfile);
          writeUiSession({
            mode: 'firebase',
            role: inferredRole,
            simulatedRole: null,
            tenantId: fallbackProfile.tenantId,
            uid: anonCred.user.uid,
          });
          setLoading(false);
          return;
        } catch {
          const inferredRole: UserRole = email.includes('admin') ? 'tenant_admin' : 'ops_engineer';
          const demoUid = `demo-${inferredRole}`;
          const mockUser: any = {
            uid: demoUid,
            email,
            displayName: email.split('@')[0],
            emailVerified: true,
            isAnonymous: true,
          };
          const fallbackProfile = buildPreviewProfile(inferredRole, INITIAL_TENANTS[0].id, {
            uid: demoUid,
            email,
            displayName: email.split('@')[0] || 'Enterprise Operator',
          });
          manualDemoSessionRef.current = true;
          writeUiSession({
            mode: 'preview',
            role: inferredRole,
            simulatedRole: null,
            tenantId: fallbackProfile.tenantId,
            uid: demoUid,
            displayName: fallbackProfile.displayName,
            email: fallbackProfile.email,
          });
          setUser(mockUser);
          setUserProfile(fallbackProfile);
          setLoading(false);
          return;
        }
      }

      let msg = err.message || 'Failed to sign in';
      if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
        msg = 'Invalid credentials or user not found. You can click "Sign up" or use the 1-Click Role Simulator below.';
      }
      setError(msg);
      setLoading(false);
      throw err;
    }
  };

  const registerWithEmail = async (email: string, pass: string, name: string, role: UserRole = 'tenant_admin') => {
    const safeRole: UserRole = role === 'super_admin' && email.toLowerCase() !== 'renulixx@gmail.com'
      ? 'tenant_admin'
      : role;
    try {
      setError(null);
      manualDemoSessionRef.current = false;
      await ensureAuthPersistence();
      if (!initialHydrationDoneRef.current) {
        setLoading(true);
      }
      registeringRef.current = true;
      const userCred = await createUserWithEmailAndPassword(auth, email, pass);
      const newProfile: UserProfile = {
        uid: userCred.user.uid,
        email,
        displayName: name || email.split('@')[0],
        tenantId: INITIAL_TENANTS[0].id,
        role: safeRole,
        status: 'active',
        department: 'Operations',
        createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'users', userCred.user.uid), cleanFirestoreData(newProfile)).catch(() => {});
      setUserProfile(newProfile);
      writeUiSession({
        mode: 'firebase',
        role: safeRole,
        simulatedRole: null,
        tenantId: newProfile.tenantId,
        uid: userCred.user.uid,
      });
    } catch (err: any) {
      console.warn('Registration note:', err?.code || err?.message || err);
      // If Email/Password auth is disabled in Firebase Console, fallback to Anonymous or Local Demo Session
      if (err.code === 'auth/operation-not-allowed' || String(err.message).includes('operation-not-allowed')) {
        try {
          const anonCred = await signInAnonymously(auth);
          const newProfile: UserProfile = {
            uid: anonCred.user.uid,
            email,
            displayName: name || email.split('@')[0],
            tenantId: INITIAL_TENANTS[0].id,
            role: safeRole,
            status: 'active',
            department: 'Operations',
            createdAt: new Date().toISOString(),
            lastLoginAt: new Date().toISOString(),
          };
          await setDoc(doc(db, 'users', anonCred.user.uid), cleanFirestoreData(newProfile)).catch(() => {});
          setUser(anonCred.user);
          setUserProfile(newProfile);
          writeUiSession({
            mode: 'firebase',
            role: safeRole,
            simulatedRole: null,
            tenantId: newProfile.tenantId,
            uid: anonCred.user.uid,
          });
          setLoading(false);
          return;
        } catch {
          const demoUid = `demo-${safeRole}`;
          const mockUser: any = {
            uid: demoUid,
            email,
            displayName: name || email.split('@')[0],
            emailVerified: true,
            isAnonymous: true,
          };
          const newProfile = buildPreviewProfile(safeRole, INITIAL_TENANTS[0].id, {
            uid: demoUid,
            email,
            displayName: name || email.split('@')[0],
          });
          manualDemoSessionRef.current = true;
          writeUiSession({
            mode: 'preview',
            role: safeRole,
            simulatedRole: null,
            tenantId: newProfile.tenantId,
            uid: demoUid,
            displayName: newProfile.displayName,
            email: newProfile.email,
          });
          setUser(mockUser);
          setUserProfile(newProfile);
          setLoading(false);
          return;
        }
      }

      setError(err.message || 'Failed to create account');
      setLoading(false);
      throw err;
    } finally {
      registeringRef.current = false;
    }
  };

  const logout = async () => {
    try {
      manualDemoSessionRef.current = false;
      clearUiSession();
      await fbSignOut(auth).catch(() => {});
      setUser(null);
      setUserProfile(null);
      setSimulatedRole(null);
      setSessionExpiredMessage(null);
      syncThemeForUser(null);
    } catch (err: any) {
      console.warn('Logout note:', err);
    }
  };

  const expireSession = async (reason?: string) => {
    manualDemoSessionRef.current = false;
    clearUiSession();
    await fbSignOut(auth).catch(() => {});
    setUser(null);
    setUserProfile(null);
    setSimulatedRole(null);
    setSessionExpiredMessage(
      reason || 'Your session has expired or is no longer valid. Please sign in again to continue.'
    );
  };

  const switchTenant = (tenantId: string) => {
    const found = tenants.find(t => t.id === tenantId);
    if (found) {
      setActiveTenant(found);
      if (userProfile) {
        setUserProfile(prev => prev ? { ...prev, tenantId } : null);
      }
      const existing = readUiSession();
      const mode: 'preview' | 'firebase' =
        auth.currentUser && !manualDemoSessionRef.current ? 'firebase' : 'preview';
      writeUiSession({
        mode,
        role: userProfile?.role || existing?.role || 'tenant_admin',
        simulatedRole: simulatedRoleRef.current,
        tenantId,
        uid: userProfile?.uid || existing?.uid,
        displayName: userProfile?.displayName || existing?.displayName,
        email: userProfile?.email || existing?.email,
      });
    }
  };

  const simulateRole = (role: UserRole) => {
    setError(null);
    setSessionExpiredMessage(null);
    setSimulatedRole(role);
    const tenantId = activeTenantRef.current?.id || INITIAL_TENANTS[0].id;
    const isFirebaseSession = Boolean(auth.currentUser) && !manualDemoSessionRef.current;

    if (!userProfileRef.current) {
      manualDemoSessionRef.current = true;
      const previewProfile = buildPreviewProfile(role, tenantId);
      syncThemeForUser(previewProfile.uid);
      setUserProfile(previewProfile);
      writeUiSession({
        mode: 'preview',
        role,
        simulatedRole: role,
        tenantId,
        uid: previewProfile.uid,
        displayName: previewProfile.displayName,
        email: previewProfile.email,
      });
      return;
    }

    const currentProfile = userProfileRef.current;
    const personaMeta = getPersonaAvatarMeta(role);
    const roleInfo = ROLE_DEFINITIONS[role];
    const isDemoProfile = currentProfile.uid.startsWith('demo-');
    writeUiSession({
      mode: isFirebaseSession ? 'firebase' : 'preview',
      role: currentProfile.role,
      simulatedRole: role,
      tenantId,
      uid: currentProfile.uid,
      displayName: isDemoProfile ? `${personaMeta.personaName} (${roleInfo?.name || role})` : currentProfile.displayName,
      email: isDemoProfile ? `${role}@healix.ai` : currentProfile.email,
    });
  };

  const effectiveProfile: UserProfile | null = userProfile ? (() => {
    const activeRole = simulatedRole || userProfile.role;
    const personaMeta = getPersonaAvatarMeta(activeRole);
    const roleInfo = ROLE_DEFINITIONS[activeRole];
    const isDemoProfile = userProfile.uid.startsWith('demo-');
    return {
      ...userProfile,
      role: activeRole,
      photoURL: simulatedRole ? personaMeta.imageUrl : userProfile.photoURL || personaMeta.imageUrl,
      ...(simulatedRole && isDemoProfile
        ? {
            displayName: `${personaMeta.personaName} (${roleInfo?.name || activeRole})`,
            email: `${activeRole}@healix.ai`,
            department: personaMeta.department,
          }
        : {}),
    };
  })() : null;

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile: effectiveProfile,
        activeTenant,
        tenants,
        roles,
        loading,
        error,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        logout,
        switchTenant,
        simulateRole,
        isSimulatedRole: !!simulatedRole,
        sessionExpiredMessage,
        expireSession,
        clearSessionExpiredMessage: () => setSessionExpiredMessage(null),
        clearError: () => setError(null)
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
