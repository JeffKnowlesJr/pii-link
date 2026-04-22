import { useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';

/**
 * Returns a handler that checks if a caught error is a Firestore permission-denied error
 * and, if so, offers to force an ID token refresh so newly-set custom claims propagate.
 *
 * Usage:
 *   const handlePermissionError = usePermissionError();
 *   try { await someFirestoreOp(); } catch (err) { handlePermissionError(err); }
 */
export function usePermissionError() {
  const { forceTokenRefresh, currentUser } = useAuth();

  return useCallback(
    async (err: unknown): Promise<boolean> => {
      const isPermissionDenied =
        err instanceof Error &&
        (err.message.includes('permission-denied') ||
          err.message.includes('Missing or insufficient permissions'));

      if (!isPermissionDenied || !currentUser) return false;

      const shouldRefresh = window.confirm(
        'Access was denied. Your permissions may have changed recently.\n\n' +
          'Click OK to refresh your permissions and try again, or Cancel to stay on this page.'
      );

      if (shouldRefresh) {
        await forceTokenRefresh();
      }

      return true;
    },
    [forceTokenRefresh, currentUser]
  );
}
