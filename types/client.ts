import { Timestamp } from 'firebase/firestore';

export interface ClientRetainer {
  /** Prepaid hours per billing cycle */
  hoursPerMonth: number;
  /** Effective rate for hours within the retainer */
  retainerRate: number;
  /** Rate for hours beyond the retainer; falls back to standard cascade when absent */
  overflowRate?: number;
  /** Day of month (1–28) on which each billing cycle begins */
  billingCycleStartDay: number;
  /** Toggle retainer on/off without removing the configuration */
  isActive: boolean;

  // --- Future-ready fields (Phase 2+) ---
  /** Hours expire N days after period end. undefined = no expiry (current behavior). */
  expirationDays?: number;
  /**
   * Percentage thresholds that trigger alerts on the dashboard retainer widget.
   * e.g. [75, 50, 25] means "alert when 75%, 50%, and 25% of hours remain".
   * When absent, the card defaults to hardcoded 75% and 90% used thresholds.
   */
  alertThresholds?: number[];
  /** When true, unused hours at period end roll over to the next period. */
  rolloverEnabled?: boolean;
  /** Maximum hours that may be rolled over. Only meaningful when rolloverEnabled is true. */
  rolloverCap?: number;
  /** Internal notes about the retainer agreement (not shown to clients). */
  notes?: string;
}

export interface Client {
  id?: string;
  userId: string;
  name: string;
  email?: string;
  phone?: string;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    zip?: string;
    country?: string;
  };
  notes?: string;
  hourlyRate?: number;
  retainer?: ClientRetainer;
  status: 'Active' | 'Archived';
  isActive?: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
