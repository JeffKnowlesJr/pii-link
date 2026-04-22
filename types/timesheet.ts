export interface TimeSegment {
  start: Date;
  end: Date;
}

export type RateType = 'standard' | 'travel';

export interface Timesheet {
  id?: string;
  userId: string;
  projectId: string;
  clientId: string;
  date: Date;
  startTime?: Date;
  endTime?: Date;
  duration: number;
  timeSegments?: TimeSegment[];
  description: string;
  billable: boolean;
  invoiced: boolean;
  invoiceId?: string;
  notes?: string;
  tags?: string[];
  rateType?: RateType;
  appliedRate?: number;
  rateSource?: 'project' | 'client' | 'tenant';
  createdAt: Date;
  updatedAt: Date;
  breakPeriods?: { start: Date; end: Date; }[];
  activityLog?: { time: Date; action: string; }[];
}
