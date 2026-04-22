import type { ClientRetainer } from '../types/client';
import type { Timesheet } from '../firebase/services/timesheetService';
import type { Project } from '../types/project';
import type { Client } from '../types/client';
import { resolveRate } from '../firebase/services/timesheetService';
import type { Tenant } from '../types/tenant';

export interface RetainerBillingPeriod {
  start: Date;
  end: Date;
}

/**
 * Returns the start and end of the billing cycle that contains `referenceDate`
 * (defaults to today). The cycle starts on `billingCycleStartDay` of some month
 * and ends the day before the same day number in the following month.
 *
 * `billingCycleStartDay` is clamped to the last valid day of each month so that
 * e.g. day 31 still works in February.
 */
export function getRetainerBillingPeriod(
  billingCycleStartDay: number,
  referenceDate: Date = new Date()
): RetainerBillingPeriod {
  const day = Math.max(1, Math.min(28, billingCycleStartDay));
  const ref = new Date(referenceDate);

  const todayDay = ref.getDate();

  let startYear = ref.getFullYear();
  let startMonth = ref.getMonth(); // 0-indexed

  if (todayDay < day) {
    // Cycle started in the previous month
    startMonth -= 1;
    if (startMonth < 0) {
      startMonth = 11;
      startYear -= 1;
    }
  }

  const clampDay = (year: number, month: number, d: number): Date => {
    const lastDay = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(d, lastDay), 0, 0, 0, 0);
  };

  const start = clampDay(startYear, startMonth, day);

  let endYear = startYear;
  let endMonth = startMonth + 1;
  if (endMonth > 11) {
    endMonth = 0;
    endYear += 1;
  }
  const end = clampDay(endYear, endMonth, day);

  return { start, end };
}

export interface RetainerUsage {
  /** Hours consumed within the retainer cap */
  retainerHoursUsed: number;
  /** Hours beyond the retainer cap */
  overflowHours: number;
  /** Total billable hours in this billing cycle */
  totalHours: number;
  /** Revenue for the retainer-rate portion */
  retainerAmount: number;
  /** Revenue for the overflow-rate portion */
  overflowAmount: number;
  /** Total revenue (retainer + overflow) */
  totalAmount: number;
  /** Hours remaining within the retainer cap (>= 0) */
  remainingHours: number;
  /** Percentage of retainer consumed (0–100) */
  usagePercent: number;
}

/**
 * Computes retainer usage from a set of timesheets (already filtered to the
 * correct billing period and client). Entries are processed in chronological
 * order so that early entries consume retainer hours first.
 *
 * `overflowFallbackRate` is used when the retainer has no explicit overflowRate
 * configured (e.g. the rate resolved from project/tenant cascade).
 */
export function computeRetainerUsage(
  retainer: ClientRetainer,
  timesheets: Timesheet[],
  overflowFallbackRate: number
): RetainerUsage {
  const cap = retainer.hoursPerMonth;
  const retainerRate = retainer.retainerRate;
  const overflowRate = retainer.overflowRate ?? overflowFallbackRate;

  // Sort ascending so earlier entries consume retainer hours first
  const sorted = [...timesheets]
    .filter(ts => ts.billable)
    .sort((a, b) => {
      const dateDiff = new Date(a.date).getTime() - new Date(b.date).getTime();
      if (dateDiff !== 0) return dateDiff;
      const aStart = a.startTime ? new Date(a.startTime).getTime() : 0;
      const bStart = b.startTime ? new Date(b.startTime).getTime() : 0;
      return aStart - bStart;
    });

  let accumulated = 0;
  let retainerAmount = 0;
  let overflowAmount = 0;

  for (const ts of sorted) {
    const hours = ts.duration ?? 0;
    if (hours <= 0) continue;

    const before = accumulated;
    accumulated += hours;

    if (before >= cap) {
      // Entirely in overflow
      overflowAmount += hours * overflowRate;
    } else if (accumulated <= cap) {
      // Entirely in retainer
      retainerAmount += hours * retainerRate;
    } else {
      // Straddles the boundary
      const inRetainer = cap - before;
      const inOverflow = accumulated - cap;
      retainerAmount += inRetainer * retainerRate;
      overflowAmount += inOverflow * overflowRate;
    }
  }

  const retainerHoursUsed = Math.min(accumulated, cap);
  const overflowHours = Math.max(0, accumulated - cap);
  const remainingHours = Math.max(0, cap - retainerHoursUsed);
  const usagePercent = cap > 0 ? Math.min(100, (retainerHoursUsed / cap) * 100) : 0;

  return {
    retainerHoursUsed,
    overflowHours,
    totalHours: accumulated,
    retainerAmount,
    overflowAmount,
    totalAmount: retainerAmount + overflowAmount,
    remainingHours,
    usagePercent,
  };
}

/**
 * Convenience wrapper used by the dashboard. Returns the usage for a client's
 * active retainer given the full pool of loaded timesheets. Returns null if the
 * client has no active retainer.
 */
export function getClientRetainerUsage(
  client: Client,
  allTimesheets: Timesheet[],
  projects: Project[],
  tenantSettings?: Tenant['settings'],
  referenceDate?: Date
): { usage: RetainerUsage; period: RetainerBillingPeriod } | null {
  if (!client.retainer?.isActive || !client.id) return null;

  const retainer = client.retainer;
  const period = getRetainerBillingPeriod(retainer.billingCycleStartDay, referenceDate);

  const periodTimesheets = allTimesheets.filter(ts => {
    if (ts.clientId !== client.id) return false;
    const d = new Date(ts.date);
    return d >= period.start && d < period.end;
  });

  // Determine a fallback overflow rate from the rate cascade
  const overflowFallbackRate = (() => {
    if (retainer.overflowRate !== undefined) return retainer.overflowRate;
    // Use tenant default as a reasonable fallback; project-level rates aren't
    // client-specific so we skip that step here.
    if (client.hourlyRate) return client.hourlyRate;
    if (tenantSettings?.defaultHourlyRate) return tenantSettings.defaultHourlyRate;
    return 0;
  })();

  const usage = computeRetainerUsage(retainer, periodTimesheets, overflowFallbackRate);
  return { usage, period };
}
