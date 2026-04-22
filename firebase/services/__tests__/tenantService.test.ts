import { getOrCreateTenant, getTenantCollection, getTenantDocument, validateTenantAccess } from '../tenantService';
import type { User } from 'firebase/auth';
import { Timestamp } from 'firebase/firestore';

// Mock Firestore
jest.mock('../../firebase', () => ({
  db: {},
}));

jest.mock('firebase/firestore', () => ({
  collection: jest.fn((db, path) => ({ _path: path })),
  doc: jest.fn((db, ...segments) => ({
    _path: segments.join('/'),
  })),
  getDoc: jest.fn(),
  setDoc: jest.fn(),
  updateDoc: jest.fn(),
  Timestamp: {
    now: jest.fn(() => ({ seconds: 1234567890, nanoseconds: 0 })),
  },
}));

const mockFirestore = require('firebase/firestore');

describe('tenantService', () => {
  const mockUser: User = {
    uid: 'test-user-123',
    email: 'test@example.com',
    displayName: 'Test User',
  } as User;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getOrCreateTenant', () => {
    it('should return existing tenant if it exists', async () => {
      const existingTenant = {
        name: 'Existing Business',
        ownerId: mockUser.uid,
        status: 'active',
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      };

      mockFirestore.getDoc.mockResolvedValueOnce({
        exists: () => true,
        id: mockUser.uid,
        data: () => existingTenant,
      });

      const result = await getOrCreateTenant(mockUser);

      expect(result).toEqual({
        id: mockUser.uid,
        ...existingTenant,
      });
      expect(mockFirestore.getDoc).toHaveBeenCalledTimes(1);
      expect(mockFirestore.setDoc).not.toHaveBeenCalled();
    });

    it('should create new tenant if it does not exist', async () => {
      mockFirestore.getDoc.mockResolvedValueOnce({
        exists: () => false,
      });

      mockFirestore.setDoc.mockResolvedValueOnce(undefined);

      const result = await getOrCreateTenant(mockUser);

      expect(result).toMatchObject({
        id: mockUser.uid,
        name: 'Test User',
        ownerId: mockUser.uid,
        status: 'active',
      });
      expect(mockFirestore.setDoc).toHaveBeenCalledTimes(1);
    });

    it('should use email username if displayName is not available', async () => {
      const userWithoutName = {
        ...mockUser,
        displayName: null,
      } as User;

      mockFirestore.getDoc.mockResolvedValueOnce({
        exists: () => false,
      });

      const result = await getOrCreateTenant(userWithoutName);

      expect(result.name).toBe('test');
    });

    it('should use "My Business" as fallback name', async () => {
      const userWithoutNameOrEmail = {
        uid: 'test-user-123',
        displayName: null,
        email: null,
      } as User;

      mockFirestore.getDoc.mockResolvedValueOnce({
        exists: () => false,
      });

      const result = await getOrCreateTenant(userWithoutNameOrEmail);

      expect(result.name).toBe('My Business');
    });

    it('should throw error if user is not provided', async () => {
      await expect(getOrCreateTenant(null as any)).rejects.toThrow(
        'Authentication required to access tenant.'
      );
    });

    it('should create tenant with user.uid as document ID', async () => {
      mockFirestore.getDoc.mockResolvedValueOnce({
        exists: () => false,
      });

      await getOrCreateTenant(mockUser);

      expect(mockFirestore.doc).toHaveBeenCalledWith(
        expect.anything(),
        'tenants',
        mockUser.uid
      );
    });

    it('should include default settings in new tenant', async () => {
      mockFirestore.getDoc.mockResolvedValueOnce({
        exists: () => false,
      });

      const result = await getOrCreateTenant(mockUser);

      expect(result.settings).toEqual(expect.objectContaining({
        defaultCurrency: 'USD',
        defaultHourlyRate: 93.75,
        timezone: 'UTC',
        dateFormat: 'MM/DD/YYYY',
      }));
    });
  });

  describe('getTenantCollection', () => {
    it('should return correct collection path', () => {
      const tenantId = 'tenant-123';
      const collectionName = 'clients';

      const result = getTenantCollection(tenantId, collectionName);

      expect(mockFirestore.collection).toHaveBeenCalledWith(
        expect.anything(),
        'tenants',
        tenantId,
        collectionName
      );
    });
  });

  describe('getTenantDocument', () => {
    it('should return correct document path', () => {
      const tenantId = 'tenant-123';
      const collectionName = 'clients';
      const documentId = 'client-456';

      const result = getTenantDocument(tenantId, collectionName, documentId);

      expect(mockFirestore.doc).toHaveBeenCalledWith(
        expect.anything(),
        'tenants',
        tenantId,
        collectionName,
        documentId
      );
    });
  });

  describe('validateTenantAccess', () => {
    it('should return true if user owns the tenant', async () => {
      const tenant = {
        id: mockUser.uid,
        ownerId: mockUser.uid,
        name: 'Test Business',
        status: 'active' as const,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      };

      mockFirestore.getDoc.mockResolvedValueOnce({
        exists: () => true,
        id: mockUser.uid,
        data: () => tenant,
      });

      const result = await validateTenantAccess(mockUser.uid, mockUser);

      expect(result).toBe(true);
    });

    it('should return false if user does not have access', async () => {
      mockFirestore.getDoc.mockResolvedValueOnce({
        exists: () => false,
      });

      const result = await validateTenantAccess('other-tenant-id', mockUser);

      expect(result).toBe(false);
    });

    it('should return false if user is not provided', async () => {
      const result = await validateTenantAccess('tenant-123', null as any);

      expect(result).toBe(false);
    });
  });
});

