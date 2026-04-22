// hooks/useAuthGuard.ts
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import { useAuth } from '../contexts/AuthContext'; // Adjust path as needed
import { isRolesLoaded, isSuperAdmin as isAdmin, isClientViewer, isNoAccessUser } from '../utils/roles';

const PUBLIC_ROUTES = new Set<string>(['/', '/about', '/contact', '/privacy']);

/** When true, pending and no-access users are allowed through (open signup). Gate and dashboard-blank UI are kept but not enforced. */
const OPEN_SIGNUP = process.env.NEXT_PUBLIC_OPEN_SIGNUP === 'true';

export const useAuthGuard = () => {
  const { currentUser, loading, systemRole, tenantEnabled, clientViewerOf } = useAuth();
  const router = useRouter();
  const lastRedirect = useRef<string | null>(null);

  useEffect(() => {
    // Defer guard until auth is known AND role document has been fetched
    const rolesLoading = !!currentUser && !isRolesLoaded({ systemRole, tenantEnabled, clientViewerOf });
    if (loading || rolesLoading) return;

    const path = router.pathname;
    const isAuthed = !!currentUser;
    const isDevInternal = path.startsWith('/_');
    const isPublic = PUBLIC_ROUTES.has(path) || path.startsWith('/auth/') || isDevInternal;

    const doRedirect = (target: string, label: string) => {
      if (lastRedirect.current === target && (router.pathname === target || router.asPath === target)) {
        return;
      }
      lastRedirect.current = target;
      if (process.env.NODE_ENV !== 'production') console.log(`[guard] redirect -> ${target} (${label})`);
      router.push(target);
    };

    if (!isAuthed) {
      if (!isPublic) {
        doRedirect('/auth/login', 'unauth');
      }
      return;
    }

    // Super admin: allow anywhere - CHECK THIS FIRST to prevent incorrect redirects
    if (isAdmin({ systemRole, tenantEnabled, clientViewerOf })) {
      if (process.env.NODE_ENV !== 'production') console.log('[guard] Super admin access granted');
      return;
    }

    // Client Viewer: route to client dashboard from private app pages. 
    // CHECK THIS BEFORE PENDING APPROVAL - client viewers can have systemRole === null
    const clientViewer = isClientViewer({ systemRole, tenantEnabled, clientViewerOf });
    if (clientViewer) {
      if (path !== '/dashboard-client' && !isPublic) {
        doRedirect('/dashboard-client', 'clientViewer');
      }
      return;
    }

    // Users with NO role (systemRole === null) - pending approval
    // Only reaches here if NOT a client viewer (checked above)
    if (!OPEN_SIGNUP && !tenantEnabled && systemRole === null) {
      if (path !== '/dashboard-blank' && !isPublic) {
        doRedirect('/dashboard-blank', 'pendingApproval');
      }
      return;
    }

    // No Access: send to blank internal dashboard (unless open signup)
    if (!OPEN_SIGNUP && !tenantEnabled && systemRole === 'noAccess') {
      if (path !== '/dashboard-blank') {
        doRedirect('/dashboard-blank', 'noAccess');
      }
      return;
    }

    // Explicit No Access: keep to public pages + blank dashboard (unless open signup)
    const noAccess = isNoAccessUser({ systemRole, tenantEnabled, clientViewerOf });
    if (!OPEN_SIGNUP && noAccess) {
      if (!isPublic && path !== '/dashboard-blank') {
        doRedirect('/dashboard-blank', 'noAccess');
      }
      return;
    }
  }, [currentUser, loading, router, systemRole, tenantEnabled, clientViewerOf]);
};
