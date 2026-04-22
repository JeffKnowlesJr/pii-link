import { useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { roundTimeToInterval } from '../utils/timeRounding';

/**
 * Returns a `roundDuration` function that applies the tenant's rounding settings
 * when time rounding is enabled, and a no-op pass-through when disabled.
 *
 * Use this wherever hours need to be displayed in reports or invoices:
 *   const { roundDuration, isRoundingEnabled } = useTimeRounding();
 *   const displayed = roundDuration(rawHours);
 */
export function useTimeRounding() {
  const { tenant } = useAuth();

  const isRoundingEnabled = Boolean(tenant?.settings?.enableTimeRounding);
  const interval = tenant?.settings?.timeRoundingInterval ?? 15;
  const direction = tenant?.settings?.timeRoundingDirection ?? 'nearest';

  const roundDuration = useCallback(
    (hours: number): number => {
      if (!isRoundingEnabled) return hours;
      return roundTimeToInterval(hours, interval, direction);
    },
    [isRoundingEnabled, interval, direction]
  );

  return { roundDuration, isRoundingEnabled, interval, direction };
}
