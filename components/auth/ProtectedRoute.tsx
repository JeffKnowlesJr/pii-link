// components/auth/ProtectedRoute.tsx
import React, { ReactNode, useEffect } from 'react';
import { useRouter } from 'next/router';
import { useAuth } from '../../contexts/AuthContext';

type ProtectedRouteProps = {
  children: ReactNode;
};

export default function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { currentUser, loading, systemRole, tenantEnabled, clientViewerOf } = useAuth();
  const router = useRouter();

  useEffect(() => {
    const rolesLoading = !!currentUser && clientViewerOf === undefined;
    if (loading || rolesLoading) return;
    if (!currentUser) {
      router.push('/auth/login?redirectedFrom=' + router.pathname);
      return;
    }
    // Redirect non-tenant users (no role assigned yet, or noAccess)
    const isViewer = !tenantEnabled && !systemRole;
    if (isViewer) {
      router.push('/');
    }
  }, [currentUser, loading, router, systemRole, tenantEnabled, clientViewerOf]);

  const rolesLoading = !!currentUser && clientViewerOf === undefined;
  if (loading || rolesLoading || !currentUser) {
    // You can show a loading spinner or a blank page while checking auth
    return <div>Loading or Redirecting...</div>;
  }

  return <>{children}</>;
}
