// firebase/services/clientPortalService.ts
import { db } from '../firebase';
import { User } from 'firebase/auth';
import { doc, setDoc, deleteDoc, Timestamp } from 'firebase/firestore';

export const addClientPortalUser = async (
  clientId: string,
  clientUid: string,
  owner: User
): Promise<void> => {
  if (!owner) throw new Error('Authentication required.');
  const ref = doc(db, 'clientPortal', clientId, 'users', clientUid);
  await setDoc(ref, { ownerId: owner.uid, role: 'viewer', createdAt: Timestamp.now() });
};

export const removeClientPortalUser = async (
  clientId: string,
  clientUid: string,
  owner: User
): Promise<void> => {
  if (!owner) throw new Error('Authentication required.');
  const ref = doc(db, 'clientPortal', clientId, 'users', clientUid);
  await deleteDoc(ref);
};


