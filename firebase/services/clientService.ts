// firebase/services/clientService.ts
import { db } from '../firebase';
import { collection, addDoc, getDocs, query, where, doc, getDoc, updateDoc, deleteDoc, orderBy, Timestamp } from 'firebase/firestore';
import { User } from 'firebase/auth';
import { getOrCreateTenant, getTenantCollection, getTenantDocument } from './tenantService';

export type { Client } from '../../types/client';
import type { Client } from '../../types/client';

// Function to add a new client
export const addClient = async (
  clientData: Omit<Client, 'id' | 'createdAt' | 'updatedAt' | 'userId' | 'isActive' | 'status'>,
  user: User,
  tenantId?: string
): Promise<string> => {
  if (!user) throw new Error('Authentication required to add a client.');

  const effectiveTenantId = tenantId || (await getOrCreateTenant(user)).id!;
  const clientsCollection = getTenantCollection(effectiveTenantId, 'clients');

  const newClient: Omit<Client, 'id'> = {
    ...clientData,
    userId: user.uid,
    status: 'Active',
    isActive: true,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  };

  const docRef = await addDoc(clientsCollection, newClient);
  return docRef.id;
};

// Function to get all clients for the current user, with optional status filter.
// activeOnly is kept for backwards compatibility (true = only 'Active' status).
export const getClients = async (
  user: User,
  activeOnly: boolean = false,
  tenantId?: string,
  statusFilter?: Client['status'][]
): Promise<Client[]> => {
  if (!user) return [];

  const effectiveTenantId = tenantId || (await getOrCreateTenant(user)).id!;
  const clientsCollection = getTenantCollection(effectiveTenantId, 'clients');

  // Fetch all then filter in-app to avoid needing multiple composite indexes
  const q = query(clientsCollection, where('userId', '==', user.uid), orderBy('createdAt', 'desc'));

  const querySnapshot = await getDocs(q);
  const clients: Client[] = [];
  
  querySnapshot.forEach((docSnap) => {
    const data = docSnap.data();
    // Normalise legacy docs that have isActive but no status
    if (!data.status) {
      data.status = data.isActive !== false ? 'Active' : 'Archived';
    }
    clients.push({ id: docSnap.id, ...data } as Client);
  });

  if (statusFilter && statusFilter.length > 0) {
    return clients.filter(c => statusFilter.includes(c.status));
  }
  if (activeOnly) {
    return clients.filter(c => c.status === 'Active');
  }
  return clients;
};

// Convenience wrapper: returns only Active clients for use in dropdowns
export const getActiveClients = (user: User, tenantId?: string): Promise<Client[]> =>
  getClients(user, false, tenantId, ['Active']);

// Function to get a single client by ID
export const getClientById = async (id: string, user: User, tenantId?: string): Promise<Client | null> => {
  if (!user) return null;

  const effectiveTenantId = tenantId || (await getOrCreateTenant(user)).id!;
  const docRef = getTenantDocument(effectiveTenantId, 'clients', id);
  const docSnap = await getDoc(docRef);

  if (docSnap.exists() && docSnap.data().userId === user.uid) {
    return { id: docSnap.id, ...docSnap.data() } as Client;
  }
  return null;
};

// Function to update a client
export const updateClient = async (
  id: string,
  clientData: Partial<Omit<Client, 'id' | 'createdAt' | 'updatedAt' | 'userId'>>,
  user: User,
  tenantId?: string
): Promise<void> => {
  if (!user) throw new Error('Authentication required to update a client.');

  const effectiveTenantId = tenantId || (await getOrCreateTenant(user)).id!;
  const clientRef = getTenantDocument(effectiveTenantId, 'clients', id);
  const clientSnap = await getDoc(clientRef);

  if (!clientSnap.exists() || clientSnap.data().userId !== user.uid) {
    throw new Error('Client not found or you do not have permission to update it.');
  }

  await updateDoc(clientRef, {
    ...clientData,
    updatedAt: Timestamp.now(),
  });
};

// Function to toggle client active status (sets both status and isActive for compatibility)
export const toggleClientStatus = async (id: string, user: User, tenantId?: string): Promise<void> => {
  if (!user) throw new Error('Authentication required to toggle client status.');

  const effectiveTenantId = tenantId || (await getOrCreateTenant(user)).id!;
  const clientRef = getTenantDocument(effectiveTenantId, 'clients', id);
  const clientSnap = await getDoc(clientRef);

  if (!clientSnap.exists() || clientSnap.data().userId !== user.uid) {
    throw new Error('Client not found or you do not have permission to update it.');
  }

  const data = clientSnap.data();
  const currentlyActive = data.status ? data.status === 'Active' : data.isActive !== false;
  const newStatus: Client['status'] = currentlyActive ? 'Archived' : 'Active';
  await updateDoc(clientRef, {
    status: newStatus,
    isActive: newStatus === 'Active',
    updatedAt: Timestamp.now(),
  });
};

// Set client status explicitly
export const updateClientStatus = async (
  id: string,
  newStatus: Client['status'],
  user: User,
  tenantId?: string
): Promise<void> => {
  if (!user) throw new Error('Authentication required to update client status.');

  const effectiveTenantId = tenantId || (await getOrCreateTenant(user)).id!;
  const clientRef = getTenantDocument(effectiveTenantId, 'clients', id);
  const clientSnap = await getDoc(clientRef);

  if (!clientSnap.exists() || clientSnap.data().userId !== user.uid) {
    throw new Error('Client not found or you do not have permission to update it.');
  }

  await updateDoc(clientRef, {
    status: newStatus,
    isActive: newStatus === 'Active',
    updatedAt: Timestamp.now(),
  });
};

// Function to delete a client
export const deleteClient = async (id: string, user: User, tenantId?: string): Promise<void> => {
  if (!user) throw new Error('Authentication required to delete a client.');

  const effectiveTenantId = tenantId || (await getOrCreateTenant(user)).id!;
  const clientRef = getTenantDocument(effectiveTenantId, 'clients', id);
  const clientSnap = await getDoc(clientRef);

  if (!clientSnap.exists() || clientSnap.data().userId !== user.uid) {
    throw new Error('Client not found or you do not have permission to delete it.');
  }

  await deleteDoc(clientRef);
};
