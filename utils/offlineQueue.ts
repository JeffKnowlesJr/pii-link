/**
 * Offline queue utility for time entry writes.
 *
 * When the browser is offline, addTimesheet calls are intercepted and stored
 * in localStorage. On reconnect, the queue is replayed sequentially.
 *
 * Scope: time entry creation only. Reads rely on Firestore's built-in cache.
 */

export interface OfflineTimesheetEntry {
  id: string;
  data: Record<string, unknown>;
  enqueuedAt: string;
}

const QUEUE_KEY = 'pii-offline-queue';

export function isOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
}

function loadQueue(): OfflineTimesheetEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as OfflineTimesheetEntry[]) : [];
  } catch {
    return [];
  }
}

function saveQueue(queue: OfflineTimesheetEntry[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

export function enqueueTimesheetEntry(data: Record<string, unknown>): string {
  const queue = loadQueue();
  const id = `offline-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  queue.push({ id, data, enqueuedAt: new Date().toISOString() });
  saveQueue(queue);
  return id;
}

export function getPendingCount(): number {
  return loadQueue().length;
}

export function hasPendingEntries(): boolean {
  return getPendingCount() > 0;
}

/**
 * Replay queued entries by calling the provided save function for each.
 * Removes successfully replayed entries from the queue.
 * Returns the number of successfully replayed entries.
 */
export async function replayQueue(
  saveFn: (data: Record<string, unknown>) => Promise<void>
): Promise<number> {
  const queue = loadQueue();
  if (queue.length === 0) return 0;

  const remaining: OfflineTimesheetEntry[] = [];
  let replayed = 0;

  for (const entry of queue) {
    try {
      await saveFn(entry.data);
      replayed++;
    } catch {
      remaining.push(entry);
    }
  }

  saveQueue(remaining);
  return replayed;
}

export function clearQueue(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(QUEUE_KEY);
  }
}
