import type { Timesheet } from '../types/timesheet';
import type { Project } from '../types/project';
import type { Client } from '../types/client';
import type { Tenant } from '../types/tenant';
import { calculateTimesheetRevenue } from '../firebase/services/timesheetService';

export interface TimeSummary {
  totalHours: number;
  billableHours: number;
  totalRevenue: number;
}

export interface DetailedTimeSummary extends TimeSummary {
  byClient: Record<string, TimeSummary>;
  byProject: Record<string, TimeSummary>;
}

/** Escape a value for CSV: wrap in double quotes and escape internal " as "". */
export function escapeCsvCell(value: string | number): string {
  const s = String(value ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

/** Calculate a DetailedTimeSummary from a list of timesheets. */
export function calculateSummaryFromTimesheets(
  timesheets: Timesheet[],
  projects: Project[],
  clients: Client[] = [],
  tenantSettings?: Tenant['settings']
): DetailedTimeSummary {
  let totalHours = 0;
  let billableHours = 0;
  let totalRevenue = 0;
  const byClient: Record<string, TimeSummary> = {};
  const byProject: Record<string, TimeSummary> = {};

  timesheets.forEach((timesheet) => {
    const hours = timesheet.duration || 0;
    const project = projects.find(p => p.id === timesheet.projectId);
    const client = clients.find(c => c.id === timesheet.clientId);
    const revenue = calculateTimesheetRevenue(timesheet, project, client, tenantSettings);

    totalHours += hours;
    if (timesheet.billable) {
      billableHours += hours;
      totalRevenue += revenue;
    }

    if (!byClient[timesheet.clientId]) {
      byClient[timesheet.clientId] = { totalHours: 0, billableHours: 0, totalRevenue: 0 };
    }
    byClient[timesheet.clientId].totalHours += hours;
    if (timesheet.billable) {
      byClient[timesheet.clientId].billableHours += hours;
      byClient[timesheet.clientId].totalRevenue += revenue;
    }

    if (!byProject[timesheet.projectId]) {
      byProject[timesheet.projectId] = { totalHours: 0, billableHours: 0, totalRevenue: 0 };
    }
    byProject[timesheet.projectId].totalHours += hours;
    if (timesheet.billable) {
      byProject[timesheet.projectId].billableHours += hours;
      byProject[timesheet.projectId].totalRevenue += revenue;
    }
  });

  return { totalHours, billableHours, totalRevenue, byClient, byProject };
}
