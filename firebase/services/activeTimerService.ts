import { db } from '../firebase';
import {
  doc,
  onSnapshot,
  setDoc,
  deleteDoc,
  Timestamp,
  Unsubscribe
} from 'firebase/firestore';

export interface ActiveTimerSegment {
  start: Date;
  end?: Date;
}

export interface ActiveTimerData {
  startTime: Date | null;
  description: string;
  projectId: string;
  clientId: string;
  notes: string;
  billable: boolean;
  segments: ActiveTimerSegment[];
  isActive: boolean;
  updatedAt: Date;
}

function activeTimerRef(tenantId: string, userId: string) {
  return doc(db, 'tenants', tenantId, 'activeTimers', userId);
}

function toFirestore(data: ActiveTimerData): Record<string, unknown> {
  return {
    startTime: data.startTime ? Timestamp.fromDate(data.startTime) : null,
    description: data.description ?? '',
    projectId: data.projectId ?? '',
    clientId: data.clientId ?? '',
    notes: data.notes ?? '',
    billable: data.billable ?? true,
    segments: (data.segments ?? []).map(seg => ({
      start: Timestamp.fromDate(seg.start),
      end: seg.end ? Timestamp.fromDate(seg.end) : null
    })),
    isActive: data.isActive ?? false,
    updatedAt: Timestamp.fromDate(data.updatedAt)
  };
}

function fromFirestore(data: Record<string, unknown> | undefined): ActiveTimerData | null {
  if (!data) return null;
  const startTime = data.startTime instanceof Timestamp
    ? data.startTime.toDate()
    : data.startTime ? new Date(data.startTime as string) : null;
  const segments = Array.isArray(data.segments)
    ? (data.segments as { start: Timestamp; end?: Timestamp }[]).map(seg => ({
        start: seg.start instanceof Timestamp ? seg.start.toDate() : new Date(seg.start as unknown as string),
        end: seg.end instanceof Timestamp ? seg.end.toDate() : seg.end ? new Date(seg.end as unknown as string) : undefined
      })).filter(seg => !isNaN(seg.start.getTime()))
    : [];
  const updatedAt = data.updatedAt instanceof Timestamp
    ? data.updatedAt.toDate()
    : new Date((data.updatedAt as string) || Date.now());
  return {
    startTime,
    description: (data.description as string) ?? '',
    projectId: (data.projectId as string) ?? '',
    clientId: (data.clientId as string) ?? '',
    notes: (data.notes as string) ?? '',
    billable: typeof data.billable === 'boolean' ? data.billable : true,
    segments,
    isActive: (data.isActive as boolean) ?? false,
    updatedAt
  };
}

/**
 * Subscribe to the active timer document for a user. Returns an unsubscribe function.
 */
export function subscribeActiveTimer(
  tenantId: string,
  userId: string,
  onSnapshotCallback: (data: ActiveTimerData | null) => void
): Unsubscribe {
  const ref = activeTimerRef(tenantId, userId);
  return onSnapshot(ref, (snap) => {
    const data = snap.exists() ? fromFirestore(snap.data() as Record<string, unknown>) : null;
    onSnapshotCallback(data);
  });
}

/**
 * Write the active timer document. Overwrites the document.
 */
export async function setActiveTimer(
  tenantId: string,
  userId: string,
  data: ActiveTimerData
): Promise<void> {
  const ref = activeTimerRef(tenantId, userId);
  await setDoc(ref, toFirestore(data));
}

/**
 * Remove the active timer document (e.g. when timer is stopped).
 */
export async function deleteActiveTimer(tenantId: string, userId: string): Promise<void> {
  const ref = activeTimerRef(tenantId, userId);
  await deleteDoc(ref);
}
