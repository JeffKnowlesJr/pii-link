// firebase/services/timesheetService.ts
import { db } from '../firebase';
import { collection, addDoc, getDocs, getDocsFromServer, query, where, doc, getDoc, updateDoc, deleteDoc, orderBy, Timestamp, serverTimestamp, limit as firestoreLimit, startAfter, QueryDocumentSnapshot, DocumentData, QueryConstraint } from 'firebase/firestore';
import { User } from 'firebase/auth';
import type { Project } from '../../types/project';
import type { Client } from '../../types/client';
import type { Tenant } from '../../types/tenant';
import { getOrCreateTenant, getTenantCollection, getTenantDocument } from './tenantService';

export type { TimeSegment, Timesheet } from '../../types/timesheet';
import type { TimeSegment, Timesheet, RateType } from '../../types/timesheet';

// Helper to convert Timesheet data with Date objects to Firestore-compatible data with Timestamp objects
const timesheetToFirestore = (timesheet: Partial<Timesheet>): Record<string, unknown> => {
  // First, remove all undefined fields (Firestore doesn't accept undefined)
  const cleanData: Record<string, unknown> = {};
  Object.entries(timesheet).forEach(([key, value]) => {
    if (value !== undefined) {
      cleanData[key] = value;
    }
  });
  
  const data: Record<string, unknown> = { ...cleanData };
  if (timesheet.date) data.date = Timestamp.fromDate(new Date(timesheet.date));
  if (timesheet.startTime) data.startTime = Timestamp.fromDate(new Date(timesheet.startTime));
  if (timesheet.endTime) data.endTime = Timestamp.fromDate(new Date(timesheet.endTime));
  if (timesheet.createdAt) data.createdAt = Timestamp.fromDate(new Date(timesheet.createdAt));
  if (timesheet.updatedAt) data.updatedAt = Timestamp.fromDate(new Date(timesheet.updatedAt));

  if (timesheet.timeSegments) {
    data.timeSegments = timesheet.timeSegments.map(seg => ({
      start: Timestamp.fromDate(new Date(seg.start)),
      end: Timestamp.fromDate(new Date(seg.end))
    }));
  }

  if (timesheet.breakPeriods) {
    data.breakPeriods = timesheet.breakPeriods.map(bp => ({
      start: Timestamp.fromDate(new Date(bp.start)),
      end: Timestamp.fromDate(new Date(bp.end)),
    }));
  }
  if (timesheet.activityLog) {
    data.activityLog = timesheet.activityLog.map(log => ({
      time: Timestamp.fromDate(new Date(log.time)),
      action: log.action,
    }));
  }
  return data;
};

// Helper to convert Firestore data with Timestamp objects to Timesheet data with Date objects
const timesheetFromFirestore = (docSnap: { id: string; data: () => Record<string, unknown> }): Timesheet => {
  const data = docSnap.data();

  const toDate = (v: unknown): Date =>
    v instanceof Timestamp ? v.toDate() : new Date(v as string | number | Date);
  const toDateOrUndef = (v: unknown): Date | undefined =>
    v ? toDate(v) : undefined;

  const timesheet: Timesheet = {
    ...(data as Omit<Timesheet, 'id' | 'date' | 'startTime' | 'endTime' | 'createdAt' | 'updatedAt'>),
    id: docSnap.id,
    date: toDate(data.date),
    startTime: toDateOrUndef(data.startTime),
    endTime: toDateOrUndef(data.endTime),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    // Strictly coerce booleans — Firestore may store them as strings in legacy data,
    // and JS truthiness checks would make "false" (string) behave as truthy.
    billable: data.billable === true,
    invoiced: data.invoiced === true,
  };

  if (data.timeSegments && Array.isArray(data.timeSegments)) {
    timesheet.timeSegments = data.timeSegments.map((seg) => ({
      start: (seg as { start: Timestamp | Date }).start instanceof Timestamp 
        ? ((seg as { start: Timestamp }).start as Timestamp).toDate() 
        : new Date((seg as { start: Date | string }).start),
      end: (seg as { end: Timestamp | Date }).end instanceof Timestamp 
        ? ((seg as { end: Timestamp }).end as Timestamp).toDate() 
        : new Date((seg as { end: Date | string }).end),
    }));
    // Always derive duration from the actual segments so the list and calendar
    // stay accurate even if the stored duration field diverged.
    const recomputed = calculateDurationHoursFromSegments(timesheet.timeSegments);
    if (recomputed > 0) {
      timesheet.duration = recomputed;
    }
  }

  if (data.breakPeriods && Array.isArray(data.breakPeriods)) {
    timesheet.breakPeriods = data.breakPeriods.map((bp) => ({
      start: (bp as { start: Timestamp | Date }).start instanceof Timestamp 
        ? ((bp as { start: Timestamp }).start as Timestamp).toDate() 
        : new Date((bp as { start: Date | string }).start),
      end: (bp as { end: Timestamp | Date }).end instanceof Timestamp 
        ? ((bp as { end: Timestamp }).end as Timestamp).toDate() 
        : new Date((bp as { end: Date | string }).end),
    }));
  }
  if (data.activityLog && Array.isArray(data.activityLog)) {
    timesheet.activityLog = data.activityLog.map((log) => ({
      time: (log as { time: Timestamp | Date }).time instanceof Timestamp 
        ? ((log as { time: Timestamp }).time as Timestamp).toDate() 
        : new Date((log as { time: Date | string }).time),
      action: (log as { action: string }).action,
    }));
  }
  return timesheet;
};

// Calculate duration in hours from a list of time segments
const calculateDurationHoursFromSegments = (segments: TimeSegment[]): number => {
  if (!segments || segments.length === 0) return 0;
  let totalMs = 0;
  for (const seg of segments) {
    const startMs = new Date(seg.start).getTime();
    const endMs = new Date(seg.end).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      totalMs += (endMs - startMs);
    }
  }
  const hours = totalMs / (1000 * 60 * 60);
  return Math.round(hours * 1000) / 1000;
};

// Function to add a new timesheet entry
export const addTimesheet = async (
  timesheetData: Omit<Timesheet, 'id' | 'createdAt' | 'updatedAt' | 'userId'>,
  user: User
): Promise<string> => {
  if (!user) throw new Error('Authentication required to add a timesheet entry.');
  if (!timesheetData.date || !timesheetData.description || typeof timesheetData.duration !== 'number') {
    throw new Error('Date, Description, and Duration are required.');
  }

  // Ensure every new entry has timeSegments for consistency (e.g. manual Floating Timer entry)
  let segments = timesheetData.timeSegments && timesheetData.timeSegments.length > 0
    ? timesheetData.timeSegments.map(seg => ({ start: new Date(seg.start), end: new Date(seg.end) }))
    : undefined;
  if (!segments && timesheetData.startTime && timesheetData.endTime) {
    segments = [{ start: new Date(timesheetData.startTime), end: new Date(timesheetData.endTime) }];
  }

  const computedDuration = segments && segments.length > 0
    ? calculateDurationHoursFromSegments(segments)
    : timesheetData.duration;

  const convertSource: Partial<Timesheet> = {
    ...timesheetData,
    ...(segments && { timeSegments: segments }),
    duration: computedDuration,
    userId: user.uid,
  } as Partial<Timesheet>;

  const firestoreData: Record<string, unknown> = timesheetToFirestore(convertSource);
  firestoreData.createdAt = serverTimestamp();
  firestoreData.updatedAt = serverTimestamp();

  const tenant = await getOrCreateTenant(user);
  const timesheetsCollection = getTenantCollection(tenant.id!, 'timesheets');

  const docRef = await addDoc(timesheetsCollection, firestoreData);
  return docRef.id;
};

export interface PaginatedResult<T> {
  data: T[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

// Default page size for paginated queries
const DEFAULT_PAGE_SIZE = 100;

// Function to get timesheet entries for the current user with cursor-based pagination
export const getTimesheets = async (
  user: User,
  options?: { pageSize?: number; lastDoc?: QueryDocumentSnapshot<DocumentData> | null }
): Promise<PaginatedResult<Timesheet>> => {
  if (!user) return { data: [], lastDoc: null, hasMore: false };

  const tenant = await getOrCreateTenant(user);
  const timesheetsCollection = getTenantCollection(tenant.id!, 'timesheets');
  const size = options?.pageSize ?? DEFAULT_PAGE_SIZE;

  const constraints: QueryConstraint[] = [
    where('userId', '==', user.uid),
    orderBy('date', 'desc'),
    orderBy('startTime', 'desc'),
    firestoreLimit(size + 1),
  ];
  if (options?.lastDoc) {
    constraints.push(startAfter(options.lastDoc));
  }

  const q = query(timesheetsCollection, ...constraints);
  const querySnapshot = await getDocs(q);

  const docs = querySnapshot.docs;
  const hasMore = docs.length > size;
  const pageDocs = hasMore ? docs.slice(0, size) : docs;

  return {
    data: pageDocs.map(docSnap => timesheetFromFirestore(docSnap)),
    lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
    hasMore,
  };
};

// Function to get a single timesheet entry by ID
export const getTimesheet = async (id: string, user: User): Promise<Timesheet | null> => {
  if (!user) return null;

  const tenant = await getOrCreateTenant(user);
  const docRef = getTenantDocument(tenant.id!, 'timesheets', id);
  const docSnap = await getDoc(docRef);

  if (docSnap.exists() && docSnap.data().userId === user.uid) {
    return timesheetFromFirestore(docSnap);
  }
  return null;
};

// Function to update a timesheet entry
export const updateTimesheet = async (
  id: string,
  timesheetData: Partial<Omit<Timesheet, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>,
  user: User
): Promise<void> => {
  if (!user) throw new Error('Authentication required to update a timesheet entry.');

  const tenant = await getOrCreateTenant(user);
  const entryRef = getTenantDocument(tenant.id!, 'timesheets', id);
  const entrySnap = await getDoc(entryRef);

  if (!entrySnap.exists() || entrySnap.data().userId !== user.uid) {
    throw new Error('Timesheet entry not found or you do not have permission to update it.');
  }

  const existing = timesheetFromFirestore(entrySnap);
  const now = new Date();
  const activityLogEntry = { time: now, action: 'Entry edited' };
  const nextActivityLog = [...(existing.activityLog || []), activityLogEntry];

  let nextSegments: TimeSegment[];
  let nextDuration: number;
  let nextStartTime: Date | undefined;
  let nextEndTime: Date | undefined;

  if (timesheetData.timeSegments && timesheetData.timeSegments.length > 0) {
    nextSegments = timesheetData.timeSegments.map(seg => ({
      start: new Date(seg.start),
      end: new Date(seg.end)
    }));
    nextDuration = calculateDurationHoursFromSegments(nextSegments);
    nextStartTime = nextSegments[0].start;
    nextEndTime = nextSegments[nextSegments.length - 1].end;
  } else if (timesheetData.startTime && timesheetData.endTime) {
    const start = new Date(timesheetData.startTime);
    const end = new Date(timesheetData.endTime);
    nextSegments = [{ start, end }];
    nextDuration = calculateDurationHoursFromSegments(nextSegments);
    nextStartTime = start;
    nextEndTime = end;
  } else {
    nextSegments = existing.timeSegments || [];
    nextDuration = nextSegments.length > 0
      ? calculateDurationHoursFromSegments(nextSegments)
      : (timesheetData.duration ?? existing.duration ?? 0);
    nextStartTime = timesheetData.startTime ? new Date(timesheetData.startTime) : (nextSegments[0]?.start);
    nextEndTime = timesheetData.endTime ? new Date(timesheetData.endTime) : (nextSegments[nextSegments.length - 1]?.end);
  }

  // Segments are present but duration is zero — data would be silently wrong.
  if (nextSegments.length > 0 && nextDuration <= 0) {
    throw new Error(
      'Cannot save: time segments are present but total computed duration is 0. ' +
      'Ensure all end times are after their corresponding start times.'
    );
  }

  const dataToUpdate: Partial<Timesheet> = {
    ...timesheetData,
    timeSegments: nextSegments,
    duration: nextDuration,
    activityLog: nextActivityLog,
    updatedAt: now
  };
  if (nextStartTime) dataToUpdate.startTime = nextStartTime;
  if (nextEndTime) dataToUpdate.endTime = nextEndTime;

  const firestoreData = timesheetToFirestore(dataToUpdate);
  firestoreData.updatedAt = Timestamp.fromDate(now);

  await updateDoc(entryRef, firestoreData);
};

// Function to delete a timesheet entry
export const deleteTimesheet = async (id: string, user: User): Promise<void> => {
  if (!user) throw new Error('Authentication required to delete a timesheet entry.');

  const tenant = await getOrCreateTenant(user);
  const entryRef = getTenantDocument(tenant.id!, 'timesheets', id);
  const entrySnap = await getDoc(entryRef);

  if (!entrySnap.exists() || entrySnap.data().userId !== user.uid) {
    throw new Error('Timesheet entry not found or you do not have permission to delete it.');
  }

  await deleteDoc(entryRef);
};

// Get timesheets within a date range.
// Pass source: 'server' to bypass the Firestore client cache — useful for pages
// that need fresh data after navigating back without a full page reload.
export const getTimesheetsByDateRange = async (
  startDate: Date,
  endDate: Date,
  user: User,
  source: 'default' | 'server' = 'default'
): Promise<Timesheet[]> => {
  if (!user) return [];

  const tenant = await getOrCreateTenant(user);
  const timesheetsCollection = getTenantCollection(tenant.id!, 'timesheets');

  const q = query(
    timesheetsCollection,
    where('userId', '==', user.uid),
    where('date', '>=', Timestamp.fromDate(startDate)),
    where('date', '<=', Timestamp.fromDate(endDate)),
    orderBy('date', 'asc'),
    orderBy('startTime', 'asc')
  );

  const querySnapshot = source === 'server' ? await getDocsFromServer(q) : await getDocs(q);
  return querySnapshot.docs.map(docSnap => timesheetFromFirestore(docSnap));
};

// Append a new work segment to an existing timesheet and update duration
export const appendTimeSegment = async (
  id: string,
  segment: TimeSegment,
  user: User
): Promise<void> => {
  if (!user) throw new Error('Authentication required to update a timesheet entry.');

  const tenant = await getOrCreateTenant(user);
  const entryRef = getTenantDocument(tenant.id!, 'timesheets', id);
  const entrySnap = await getDoc(entryRef);
  if (!entrySnap.exists() || entrySnap.data().userId !== user.uid) {
    throw new Error('Timesheet entry not found or you do not have permission to update it.');
  }

  const existing = timesheetFromFirestore(entrySnap);
  const updatedSegments = [...(existing.timeSegments || []), segment];
  const updatedDuration = calculateDurationHoursFromSegments(updatedSegments);

  const updatePayload = timesheetToFirestore({
    timeSegments: updatedSegments,
    duration: updatedDuration,
    updatedAt: new Date()
  });
  updatePayload.updatedAt = serverTimestamp();

  await updateDoc(entryRef, updatePayload);
};

// Get time summary by project
export const getTimeSummaryByProject = async (
  projectId: string,
  startDate: Date,
  endDate: Date,
  user: User
): Promise<{ totalHours: number, billableHours: number }> => {
  if (!user) return { totalHours: 0, billableHours: 0 };

  const tenant = await getOrCreateTenant(user);
  const timesheetsCollection = getTenantCollection(tenant.id!, 'timesheets');

  const q = query(
    timesheetsCollection,
    where('userId', '==', user.uid),
    where('projectId', '==', projectId),
    where('date', '>=', Timestamp.fromDate(startDate)),
    where('date', '<=', Timestamp.fromDate(endDate))
  );

  const querySnapshot = await getDocs(q);
  let totalHours = 0;
  let billableHours = 0;

  querySnapshot.forEach((docSnap) => {
    const data = timesheetFromFirestore(docSnap);
    totalHours += data.duration || 0;
    if (data.billable) {
      billableHours += data.duration || 0;
    }
  });

  return { totalHours, billableHours };
};

// Get timesheets by client ID
export const getTimesheetsByClient = async (clientId: string, user: User): Promise<Timesheet[]> => {
  if (!user) return [];

  const tenant = await getOrCreateTenant(user);
  const timesheetsCollection = getTenantCollection(tenant.id!, 'timesheets');

  const q = query(
    timesheetsCollection,
    where('userId', '==', user.uid),
    where('clientId', '==', clientId),
    orderBy('date', 'desc'),
    orderBy('startTime', 'desc')
  );

  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map(docSnap => timesheetFromFirestore(docSnap));
};

// Get timesheets for client portal
export const getTimesheetsForClientPortal = async (clientId: string, user: User): Promise<Timesheet[]> => {
  if (!user) return [];

  const tenant = await getOrCreateTenant(user);
  const timesheetsCollection = getTenantCollection(tenant.id!, 'timesheets');

  const q = query(
    timesheetsCollection,
    where('clientId', '==', clientId),
    orderBy('date', 'desc'),
    orderBy('startTime', 'desc')
  );
  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map(docSnap => timesheetFromFirestore(docSnap));
};

// Get timesheets by project ID
export const getTimesheetsByProject = async (projectId: string, user: User): Promise<Timesheet[]> => {
  if (!user) return [];

  const tenant = await getOrCreateTenant(user);
  const timesheetsCollection = getTenantCollection(tenant.id!, 'timesheets');

  const q = query(
    timesheetsCollection,
    where('userId', '==', user.uid),
    where('projectId', '==', projectId),
    orderBy('date', 'desc'),
    orderBy('startTime', 'desc')
  );

  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map(docSnap => timesheetFromFirestore(docSnap));
};

// Get time summary by client
export const getTimeSummaryByClient = async (
  clientId: string,
  startDate: Date,
  endDate: Date,
  user: User,
  projects?: Project[],
  client?: Client,
  tenantSettings?: Tenant['settings']
): Promise<{ totalHours: number, billableHours: number, totalRevenue: number }> => {
  if (!user) return { totalHours: 0, billableHours: 0, totalRevenue: 0 };

  const tenant = await getOrCreateTenant(user);
  const timesheetsCollection = getTenantCollection(tenant.id!, 'timesheets');

  const q = query(
    timesheetsCollection,
    where('userId', '==', user.uid),
    where('clientId', '==', clientId),
    where('date', '>=', Timestamp.fromDate(startDate)),
    where('date', '<=', Timestamp.fromDate(endDate))
  );

  const querySnapshot = await getDocs(q);
  let totalHours = 0;
  let billableHours = 0;
  let totalRevenue = 0;

  querySnapshot.forEach((docSnap) => {
    const data = timesheetFromFirestore(docSnap);
    totalHours += data.duration || 0;
    if (data.billable) {
      billableHours += data.duration || 0;
      const project = projects?.find(p => p.id === data.projectId);
      const revenue = calculateTimesheetRevenue(data, project, client, tenantSettings);
      totalRevenue += revenue;
    }
  });

  return { totalHours, billableHours, totalRevenue };
};

// Get comprehensive time summary for all timesheets in date range
export const getTimeSummaryByDateRange = async (
  startDate: Date,
  endDate: Date,
  user: User,
  projects?: Project[],
  clients?: Client[],
  tenantSettings?: Tenant['settings']
): Promise<{
  totalHours: number;
  billableHours: number;
  totalRevenue: number;
  byClient: Record<string, { totalHours: number; billableHours: number; totalRevenue: number }>;
  byProject: Record<string, { totalHours: number; billableHours: number; totalRevenue: number }>;
}> => {
  if (!user) return {
    totalHours: 0,
    billableHours: 0,
    totalRevenue: 0,
    byClient: {},
    byProject: {}
  };

  const timesheets = await getTimesheetsByDateRange(startDate, endDate, user);

  let totalHours = 0;
  let billableHours = 0;
  let totalRevenue = 0;
  const byClient: Record<string, { totalHours: number; billableHours: number; totalRevenue: number }> = {};
  const byProject: Record<string, { totalHours: number; billableHours: number; totalRevenue: number }> = {};

  timesheets.forEach((timesheet) => {
    const hours = timesheet.duration || 0;
    const project = projects?.find(p => p.id === timesheet.projectId);
    const client = clients?.find(c => c.id === timesheet.clientId);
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
};

// Get timesheets by both client and project with date range
export const getTimesheetsByClientAndProject = async (
  clientId: string,
  projectId: string,
  startDate: Date,
  endDate: Date,
  user: User
): Promise<Timesheet[]> => {
  if (!user) return [];

  const tenant = await getOrCreateTenant(user);
  const timesheetsCollection = getTenantCollection(tenant.id!, 'timesheets');

  const q = query(
    timesheetsCollection,
    where('userId', '==', user.uid),
    where('clientId', '==', clientId),
    where('projectId', '==', projectId),
    where('date', '>=', Timestamp.fromDate(startDate)),
    where('date', '<=', Timestamp.fromDate(endDate)),
    orderBy('date', 'desc'),
    orderBy('startTime', 'desc')
  );

  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map(docSnap => timesheetFromFirestore(docSnap));
};

export interface ResolvedRate {
  rate: number;
  source: 'project' | 'client' | 'tenant';
}

/**
 * Resolves the effective hourly rate using the cascade:
 *   Travel rate (tenant) > Project rate > Client rate > Tenant default
 *
 * For retainer/fixed projects, the project rate is intentionally 0 per-hour.
 * The resolved rate is snapshotted into `appliedRate` at save time so historical
 * entries remain stable when rates change later.
 */
export function resolveRate(
  project?: Project,
  client?: Client,
  tenantSettings?: Tenant['settings'],
  rateType: RateType = 'standard'
): ResolvedRate {
  if (rateType === 'travel' && tenantSettings?.travelRate) {
    return { rate: tenantSettings.travelRate, source: 'tenant' };
  }

  if (project?.billingType === 'hourly' && project.hourlyRate) {
    return { rate: project.hourlyRate, source: 'project' };
  }
  if (client?.hourlyRate) {
    return { rate: client.hourlyRate, source: 'client' };
  }
  if (tenantSettings?.defaultHourlyRate) {
    return { rate: tenantSettings.defaultHourlyRate, source: 'tenant' };
  }
  return { rate: 0, source: 'tenant' };
}

// Helper function to calculate the correct rate for a timesheet.
// Uses appliedRate snapshot if present (for historical stability), otherwise resolves dynamically.
export const calculateTimesheetRate = (
  timesheet: Timesheet,
  project?: Project,
  client?: Client,
  tenantSettings?: Tenant['settings']
): number => {
  if (timesheet.appliedRate !== undefined) {
    return timesheet.appliedRate;
  }
  return resolveRate(project, client, tenantSettings, timesheet.rateType).rate;
};

// Helper function to calculate revenue for a timesheet
export const calculateTimesheetRevenue = (
  timesheet: Timesheet,
  project?: Project,
  client?: Client,
  tenantSettings?: Tenant['settings']
): number => {
  if (!timesheet.billable) {
    return 0;
  }

  const rate = calculateTimesheetRate(timesheet, project, client, tenantSettings);
  return timesheet.duration * rate;
};

// Mark or unmark a time entry as invoiced.
export const updateTimesheetInvoicedStatus = async (
  id: string,
  invoiced: boolean,
  user: User,
  invoiceId?: string
): Promise<void> => {
  const tenant = await getOrCreateTenant(user);
  const ref = getTenantDocument(tenant.id!, 'timesheets', id);
  const payload: Record<string, unknown> = {
    invoiced,
    updatedAt: Timestamp.now(),
  };
  if (invoiced && invoiceId) {
    payload.invoiceId = invoiceId;
  } else if (!invoiced) {
    payload.invoiceId = null;
  }
  await updateDoc(ref, payload);
};
