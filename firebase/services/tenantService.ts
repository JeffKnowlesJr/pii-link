// firebase/services/tenantService.ts
import { db } from '../firebase';
import { collection, addDoc, getDocs, query, where, doc, getDoc, updateDoc, deleteDoc, orderBy, Timestamp, setDoc } from 'firebase/firestore';
import { User } from 'firebase/auth';

export type { Tenant } from '../../types/tenant';
import type { Tenant } from '../../types/tenant';

const tenantsCollection = collection(db, 'tenants');

/**
 * Get or create tenant for a user
 * This is the main function used to get the tenant context for a user
 */
export const getOrCreateTenant = async (user: User): Promise<Tenant> => {
  if (!user) throw new Error('Authentication required to access tenant.');
  
  // Try to get existing tenant
  const tenantDoc = await getDoc(doc(db, 'tenants', user.uid));
  
  if (tenantDoc.exists()) {
    return { id: tenantDoc.id, ...tenantDoc.data() as Omit<Tenant, 'id'> };
  }
  
  // Create new tenant if it doesn't exist
  const newTenant: Omit<Tenant, 'id'> = {
    name: user.displayName || user.email?.split('@')[0] || 'My Business',
    ownerId: user.uid,
    status: 'active',
    settings: {
      defaultCurrency: 'USD',
      defaultHourlyRate: 93.75,
      timezone: 'UTC',
      dateFormat: 'MM/DD/YYYY',
      enableTimeRounding: false,  // Disabled by default
      timeRoundingInterval: 15,    // 15-minute blocks
      timeRoundingDirection: 'nearest'
    },
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now()
  };
  
  // Use setDoc with user.uid as document ID to ensure consistency
  const docRef = doc(db, 'tenants', user.uid);
  await setDoc(docRef, newTenant);
  return { id: user.uid, ...newTenant };
};

/**
 * Get tenant by ID
 */
export const getTenantById = async (tenantId: string, user: User): Promise<Tenant | null> => {
  if (!user) return null;
  
  const docRef = doc(db, 'tenants', tenantId);
  const docSnap = await getDoc(docRef);
  
  if (docSnap.exists()) {
    const tenant = { id: docSnap.id, ...docSnap.data() as Omit<Tenant, 'id'> };
    
    // Check if user has access to this tenant
    if (tenant.ownerId === user.uid) {
      return tenant;
    }
  }
  
  return null;
};

/**
 * Update tenant settings
 */
export const updateTenant = async (
  tenantId: string, 
  tenantData: Partial<Omit<Tenant, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>, 
  user: User
): Promise<void> => {
  if (!user) throw new Error('Authentication required to update tenant.');
  
  const tenantRef = doc(db, 'tenants', tenantId);
  const tenantSnap = await getDoc(tenantRef);
  
  if (!tenantSnap.exists() || tenantSnap.data().ownerId !== user.uid) {
    throw new Error('Tenant not found or you do not have permission to update it.');
  }
  
  await updateDoc(tenantRef, {
    ...tenantData,
    updatedAt: Timestamp.now()
  });
};

/**
 * Get tenant collection reference
 * This is a utility function used by other services to get the correct collection path
 */
export const getTenantCollection = (tenantId: string, collectionName: string) => {
  return collection(db, 'tenants', tenantId, collectionName);
};

/**
 * Get tenant document reference
 * This is a utility function used by other services to get the correct document path
 */
export const getTenantDocument = (tenantId: string, collectionName: string, documentId: string) => {
  return doc(db, 'tenants', tenantId, collectionName, documentId);
};

/**
 * Validate tenant access
 * This is a utility function used by other services to validate tenant access
 */
export const validateTenantAccess = async (tenantId: string, user: User): Promise<boolean> => {
  if (!user) return false;
  
  const tenant = await getTenantById(tenantId, user);
  return tenant !== null;
};

/**
 * Update tenant settings
 * @param tenantId ID of the tenant to update
 * @param settings Partial settings object to update
 * @param user Authenticated user (must be tenant owner)
 */
export const updateTenantSettings = async (
  tenantId: string,
  settings: Partial<Tenant['settings']>,
  user: User
): Promise<void> => {
  if (!user) throw new Error('Authentication required to update tenant settings.');
  
  const tenantRef = doc(db, 'tenants', tenantId);
  const tenantSnap = await getDoc(tenantRef);
  
  if (!tenantSnap.exists()) {
    throw new Error('Tenant not found.');
  }
  
  if (tenantSnap.data().ownerId !== user.uid) {
    throw new Error('Permission denied. Only the tenant owner can update settings.');
  }
  
  const currentSettings = tenantSnap.data().settings || {};
  
  await updateDoc(tenantRef, {
    settings: {
      ...currentSettings,
      ...settings
    },
    updatedAt: Timestamp.now()
  });
}; 