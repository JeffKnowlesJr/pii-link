import { Timestamp } from 'firebase/firestore';

export interface Project {
  id?: string;
  userId: string;
  name: string;
  description?: string;
  clientId?: string;
  startDate?: Timestamp;
  endDate?: Timestamp;
  hourlyRate?: number;
  /**
   * @deprecated Use the parent client's `retainer.hoursPerMonth` instead.
   * The client-level retainer (types/client.ts `ClientRetainer`) is the canonical
   * retainer system. Project-level retainer fields store stale counters and will
   * be removed in a future release.
   */
  retainerHoursPerMonth?: number;
  /**
   * @deprecated Use the parent client's `retainer.retainerRate` instead.
   */
  retainerAmountPerMonth?: number;
  /**
   * @deprecated Use the parent client's `retainer.overflowRate` instead.
   */
  overflowHourlyRate?: number;
  /**
   * @deprecated Use the parent client's `retainer.retainerRate` instead.
   */
  retainerRate?: number;
  /**
   * @deprecated Use the parent client's `retainer.hoursPerMonth` instead.
   */
  retainerHours?: number;
  /**
   * @deprecated Stale counter. Retainer usage is now computed dynamically from
   * timesheets via `computeRetainerUsage()` in utils/retainerUtils.ts.
   */
  retainerHoursUsed?: number;
  /**
   * @deprecated Stale counter. Retainer remaining hours are now computed dynamically
   * via `computeRetainerUsage()` in utils/retainerUtils.ts.
   */
  retainerHoursRemaining?: number;
  /**
   * @deprecated Use `billingType === 'retainer'` check and the client's `retainer`
   * config instead.
   */
  isRetainer?: boolean;
  billingType: 'hourly' | 'retainer' | 'fixed';
  fixedPrice?: number;
  status: 'Active' | 'Completed' | 'Archived';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
