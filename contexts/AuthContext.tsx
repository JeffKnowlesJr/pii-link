// contexts/AuthContext.tsx
import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { auth } from '../firebase/firebase';
import { User } from 'firebase/auth';
import { getOrCreateTenant, type Tenant } from '../firebase/services/tenantService';

/** When true, users with no role or noAccess are treated as tenant (open signup). */
const OPEN_SIGNUP = process.env.NEXT_PUBLIC_OPEN_SIGNUP === 'true';

interface AuthContextType {
  currentUser: User | null;
  loading: boolean;
  logout: () => Promise<void>;
  forceTokenRefresh: () => Promise<void>;
  refreshTenant: () => Promise<void>;
  systemRole?: 'superAdmin' | 'noAccess' | null;
  /** True only when the Firebase JWT token contains the superAdmin custom claim.
   *  This is what Firestore security rules check — distinct from systemRole which
   *  can be set via the Firestore userRoles doc even before the claim is provisioned. */
  superAdminClaim?: boolean;
  tenantEnabled?: boolean;
  clientViewerOf?: string[];
  tenant?: Tenant | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [systemRole, setSystemRole] = useState<'superAdmin' | 'noAccess' | null>(null);
  const [superAdminClaim, setSuperAdminClaim] = useState<boolean>(false);
  const [tenantEnabled, setTenantEnabled] = useState<boolean>(false);
  const [clientViewerOf, setClientViewerOf] = useState<string[] | undefined>(undefined);
  const [tenant, setTenant] = useState<Tenant | null>(null);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      setCurrentUser(user);
      setSystemRole(null);
      setSuperAdminClaim(false);
      setTenantEnabled(false);
      setClientViewerOf(undefined);
      setTenant(null);
      
      if (!user) {
        setLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  // Fetch role document and tenant
  useEffect(() => {
    const fetchRolesAndTenant = async () => {
      if (!currentUser) return;
      try {
        if (process.env.NODE_ENV !== 'production') {
          console.log('[Auth] fetching roles for uid', currentUser.uid);
        }

        // Fetch token claims and Firestore role document in parallel.
        // The superAdmin custom claim (set by scripts/set-custom-claims.js) is the authoritative
        // source for Firestore rules access. The userRoles doc is the fallback for UI display
        // while a claim is being provisioned, and the sole source for tenantEnabled/clientViewerOf.
        const [idTokenResult, roleSnap] = await Promise.all([
          currentUser.getIdTokenResult(),
          getDoc(doc(db, 'userRoles', currentUser.uid)),
        ]);

        const superAdminFromClaim = idTokenResult.claims['superAdmin'] === true;
        setSuperAdminClaim(superAdminFromClaim);

        if (roleSnap.exists()) {
          const data = roleSnap.data() as any;
          const roleFromFirestore = (data.systemRole as 'superAdmin' | 'noAccess' | null) ?? null;
          const hasClientViewerOf = Array.isArray(data.clientViewerOf) && data.clientViewerOf.length > 0;

          // Warn in dev when the custom claim and Firestore field disagree on superAdmin.
          // The claim governs what Firestore rules allow; the field governs what the UI shows.
          // When they diverge, the user may see admin UI but have Firestore operations denied.
          // Fix: run `npm run claims:set <uid> superAdmin` to sync.
          if (process.env.NODE_ENV !== 'production') {
            const claimAdmin = superAdminFromClaim;
            const firestoreAdmin = roleFromFirestore === 'superAdmin';
            if (claimAdmin !== firestoreAdmin) {
              console.warn(
                '[Auth] superAdmin claim and userRoles.systemRole disagree — run `npm run claims:set <uid> superAdmin` to sync.',
                { claimSaysAdmin: claimAdmin, firestoreSaysAdmin: firestoreAdmin }
              );
            }
          }

          // Merge: claim is primary for superAdmin; fall back to Firestore field so the UI
          // remains functional during the window before a new claim propagates.
          const loadedRole: 'superAdmin' | 'noAccess' | null = superAdminFromClaim
            ? 'superAdmin'
            : roleFromFirestore === 'superAdmin'
              ? 'superAdmin'
              : roleFromFirestore;

          const effectiveTenantEnabled = Boolean(data.tenantEnabled) ||
            (OPEN_SIGNUP && (loadedRole === null || (loadedRole === 'noAccess' && !hasClientViewerOf)));
          if (process.env.NODE_ENV !== 'production') {
            console.log('[Auth] roles loaded', { systemRole: loadedRole, tenantEnabled: !!data.tenantEnabled, clientViewerOf: Array.isArray(data.clientViewerOf) ? data.clientViewerOf.length : 'n/a', openSignupTenant: OPEN_SIGNUP && effectiveTenantEnabled && !data.tenantEnabled });
          }
          setSystemRole(loadedRole);
          setTenantEnabled(effectiveTenantEnabled);
          setClientViewerOf(Array.isArray(data.clientViewerOf) ? data.clientViewerOf : []);

          if (effectiveTenantEnabled) {
            try {
              const tenantData = await getOrCreateTenant(currentUser);
              setTenant(tenantData);
              if (process.env.NODE_ENV !== 'production') {
                console.log('[Auth] tenant loaded', tenantData.id);
              }
            } catch (e) {
              if (process.env.NODE_ENV !== 'production') console.warn('[Auth] tenant fetch failed', e);
            }
          }
        } else {
          if (process.env.NODE_ENV !== 'production') {
            console.warn('[Auth] userRoles doc not found for uid', currentUser.uid);
          }
          // No Firestore role doc — check claim as a fallback for superAdmin
          const loadedRole: 'superAdmin' | 'noAccess' | null = superAdminFromClaim ? 'superAdmin' : null;
          setSystemRole(loadedRole);
          setTenantEnabled(OPEN_SIGNUP);
          setClientViewerOf([]);
          if (OPEN_SIGNUP) {
            try {
              const tenantData = await getOrCreateTenant(currentUser);
              setTenant(tenantData);
              if (process.env.NODE_ENV !== 'production') {
                console.log('[Auth] tenant loaded (open signup)', tenantData.id);
              }
            } catch (e) {
              if (process.env.NODE_ENV !== 'production') console.warn('[Auth] tenant fetch failed', e);
            }
          }
        }
      } catch (e) {
        if (process.env.NODE_ENV !== 'production') console.warn('[Auth] fetchRoles failed', e);
        setSystemRole(null);
        setTenantEnabled(false);
        setClientViewerOf([]);
      } finally {
        setLoading(false);
      }
    };
    fetchRolesAndTenant();
  }, [currentUser]);

  const logout = async () => {
    await auth.signOut();
  };

  const refreshTenant = async () => {
    if (!currentUser) return;
    try {
      const tenantData = await getOrCreateTenant(currentUser);
      setTenant(tenantData);
    } catch (e) {
      if (process.env.NODE_ENV !== 'production') console.warn('[Auth] refreshTenant failed', e);
    }
  };

  // Force an ID token refresh so newly-set custom claims (e.g. superAdmin) take effect immediately.
  // Firestore rules read from the ID token; this makes the updated claim available without sign-out.
  const forceTokenRefresh = async () => {
    if (!currentUser) return;
    await currentUser.getIdToken(true);
    // Re-run the role fetch so the UI reflects the refreshed claims immediately.
    setCurrentUser({ ...currentUser });
  };

  const value = {
    currentUser,
    loading,
    logout,
    forceTokenRefresh,
    refreshTenant,
    systemRole,
    superAdminClaim,
    tenantEnabled,
    clientViewerOf,
    tenant,
  };

  return <AuthContext.Provider value={value}>{!loading && children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
