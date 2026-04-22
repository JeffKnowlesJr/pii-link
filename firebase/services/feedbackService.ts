import { addDoc, collection, collectionGroup, deleteDoc, doc, getDocs, limit, orderBy, query, Timestamp, updateDoc } from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db } from '../firebase';
import { getOrCreateTenant, getTenantCollection } from './tenantService';

export type FeedbackCategory = 'bug' | 'feature' | 'general';
export type FeedbackStatus = 'new' | 'acknowledged' | 'resolved' | 'archived';

export interface FeedbackEntry {
  id?: string;
  /** Firestore document path, e.g. tenants/{uid}/feedback/{id}. Set by getFeedbackAll for status updates. */
  _path?: string;
  category: FeedbackCategory;
  message: string;
  userId: string;
  userEmail?: string;
  createdAt: Timestamp;
  status?: FeedbackStatus;
  adminNote?: string;
  resolvedAt?: Timestamp;
}

export const addFeedback = async (
  message: string,
  category: FeedbackCategory,
  user: User
): Promise<void> => {
  const tenant = await getOrCreateTenant(user);
  const col = getTenantCollection(tenant.id!, 'feedback');
  await addDoc(col, {
    category,
    message: message.trim(),
    userId: user.uid,
    userEmail: user.email ?? undefined,
    createdAt: Timestamp.now(),
    status: 'new' as FeedbackStatus,
  });
};

export const getFeedbackAll = async (maxItems = 50): Promise<FeedbackEntry[]> => {
  const q = query(
    collectionGroup(db, 'feedback'),
    orderBy('createdAt', 'desc'),
    limit(maxItems)
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, _path: d.ref.path, ...d.data() } as FeedbackEntry));
};

/**
 * Fetch feedback for a specific tenant directly (no collection-group index required).
 * Preferred over getFeedbackAll when the caller's tenantId is known.
 */
export const getFeedbackForTenant = async (
  tenantId: string,
  maxItems = 50
): Promise<FeedbackEntry[]> => {
  const col = collection(db, 'tenants', tenantId, 'feedback');
  const q = query(col, orderBy('createdAt', 'desc'), limit(maxItems));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({
    id: d.id,
    _path: d.ref.path,
    ...d.data(),
  } as FeedbackEntry));
};

export const updateFeedback = async (
  tenantId: string,
  feedbackId: string,
  updates: { status?: FeedbackStatus; adminNote?: string }
): Promise<void> => {
  const ref = doc(db, 'tenants', tenantId, 'feedback', feedbackId);
  const payload: Record<string, unknown> = { ...updates };
  if (updates.status === 'resolved') {
    payload.resolvedAt = Timestamp.now();
  }
  await updateDoc(ref, payload);
};

export const deleteFeedback = async (tenantId: string, feedbackId: string): Promise<void> => {
  await deleteDoc(doc(db, 'tenants', tenantId, 'feedback', feedbackId));
};
