import { useCallback } from 'react';
import { logEvent as firebaseLogEvent } from 'firebase/analytics';
import { analytics } from '../firebase/firebase';

export const useAnalytics = () => {
  const logPageView = useCallback((pagePath: string) => {
    if (!analytics) return;
    firebaseLogEvent(analytics, 'page_view', { page_path: pagePath });
  }, []);

  const logEvent = useCallback((eventName: string, params?: Record<string, unknown>) => {
    if (!analytics) return;
    firebaseLogEvent(analytics, eventName, params);
  }, []);

  return { logPageView, logEvent };
};
