import {
  collection,
  query,
  orderBy,
  limit,
  getDocs,
  getCountFromServer,
  where,
  doc,
  addDoc,
  updateDoc,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { AdminMemo, AdminMemoCategory, AdminMemoPriority } from '../../types/adminMemo';

const MEMOS_COLLECTION = 'adminMemos';

function memosCollection() {
  return collection(db, MEMOS_COLLECTION);
}

export async function getMemos(limitCount = 50): Promise<AdminMemo[]> {
  const q = query(memosCollection(), orderBy('createdAt', 'desc'), limit(limitCount));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AdminMemo));
}

export async function getUnreadCount(): Promise<number> {
  const q = query(memosCollection(), where('read', '==', false));
  const snap = await getCountFromServer(q);
  return snap.data().count;
}

export async function markAsRead(memoId: string): Promise<void> {
  await updateDoc(doc(db, MEMOS_COLLECTION, memoId), { read: true, readAt: Timestamp.now() });
}

export async function markAllAsRead(): Promise<void> {
  const q = query(memosCollection(), where('read', '==', false));
  const snap = await getDocs(q);
  if (snap.empty) return;
  const batch = writeBatch(db);
  const now = Timestamp.now();
  snap.docs.forEach((d) => batch.update(d.ref, { read: true, readAt: now }));
  await batch.commit();
}

export async function deleteMemo(memoId: string): Promise<void> {
  const { deleteDoc } = await import('firebase/firestore');
  await deleteDoc(doc(db, MEMOS_COLLECTION, memoId));
}

export async function addMemo(
  memo: Omit<AdminMemo, 'id' | 'createdAt' | 'read'>
): Promise<string> {
  const ref = await addDoc(memosCollection(), {
    ...memo,
    read: false,
    createdAt: Timestamp.now(),
  } satisfies Omit<AdminMemo, 'id'>);
  return ref.id;
}

export type { AdminMemo, AdminMemoCategory, AdminMemoPriority };
