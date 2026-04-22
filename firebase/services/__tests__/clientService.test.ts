import { addClient, getClients, updateClient, deleteClient } from '../clientService';
import type { User } from 'firebase/auth';

jest.mock('../tenantService', () => ({
  getOrCreateTenant: jest.fn(),
  getTenantCollection: jest.fn((tenantId: string, collectionName: string) => ({
    _path: `tenants/${tenantId}/${collectionName}`,
  })),
  getTenantDocument: jest.fn((tenantId: string, collectionName: string, docId: string) => ({
    _path: `tenants/${tenantId}/${collectionName}/${docId}`,
  })),
}));

jest.mock('../../firebase', () => ({
  db: {},
}));

jest.mock('firebase/firestore', () => ({
  addDoc: jest.fn(),
  getDocs: jest.fn(),
  getDoc: jest.fn(),
  updateDoc: jest.fn(),
  deleteDoc: jest.fn(),
  query: jest.fn((...args: unknown[]) => ({ _query: args })),
  where: jest.fn((field: string, op: string, value: unknown) => ({ field, op, value })),
  orderBy: jest.fn((field: string, direction?: string) => ({ field, direction })),
  Timestamp: {
    now: jest.fn(() => ({ seconds: 1234567890, nanoseconds: 0 })),
  },
  serverTimestamp: jest.fn(() => ({ _type: 'serverTimestamp' })),
}));

const mockFirestore = require('firebase/firestore');
const mockTenantService = require('../tenantService');

describe('clientService', () => {
  const mockUser: User = {
    uid: 'test-user-123',
    email: 'test@example.com',
    displayName: 'Test User',
  } as User;

  const mockTenant = {
    id: 'tenant-123',
    ownerId: mockUser.uid,
    name: 'Test Business',
    status: 'active' as const,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockTenantService.getOrCreateTenant.mockResolvedValue(mockTenant);
  });

  describe('addClient', () => {
    it('should add a new client successfully', async () => {
      const clientData = {
        name: 'Acme Corp',
        email: 'contact@acme.com',
        phone: '555-1234',
      };

      mockFirestore.addDoc.mockResolvedValueOnce({ id: 'new-client-id' });

      const result = await addClient(clientData, mockUser);

      expect(result).toBe('new-client-id');
      expect(mockTenantService.getOrCreateTenant).toHaveBeenCalledWith(mockUser);
      expect(mockFirestore.addDoc).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({
          ...clientData,
          userId: mockUser.uid,
          isActive: true,
        })
      );
    });

    it('should throw error if user is not authenticated', async () => {
      await expect(addClient({ name: 'Test' }, null as any)).rejects.toThrow(
        'Authentication required to add a client.'
      );
    });
  });

  describe('getClients', () => {
    it('should retrieve all clients for a user', async () => {
      const mockDocs = [
        { id: 'client-1', data: () => ({ userId: mockUser.uid, name: 'Client 1', isActive: true }) },
        { id: 'client-2', data: () => ({ userId: mockUser.uid, name: 'Client 2', isActive: false }) },
      ];

      mockFirestore.getDocs.mockResolvedValueOnce({
        docs: mockDocs,
        forEach: (cb: (doc: any) => void) => mockDocs.forEach(cb),
      });

      const result = await getClients(mockUser);

      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({ id: 'client-1', name: 'Client 1' });
      expect(mockTenantService.getOrCreateTenant).toHaveBeenCalledWith(mockUser);
    });

    it('should return empty array if user is not authenticated', async () => {
      const result = await getClients(null as any);
      expect(result).toEqual([]);
    });
  });

  describe('updateClient', () => {
    it('should update client successfully', async () => {
      const updates = { name: 'Updated Name', email: 'newemail@example.com' };

      mockFirestore.getDoc.mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ userId: mockUser.uid, name: 'Old Name' }),
      });
      mockFirestore.updateDoc.mockResolvedValueOnce(undefined);

      await updateClient('client-123', updates, mockUser);

      expect(mockTenantService.getOrCreateTenant).toHaveBeenCalledWith(mockUser);
      expect(mockFirestore.updateDoc).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({ ...updates })
      );
    });

    it('should throw error if user is not authenticated', async () => {
      await expect(
        updateClient('client-123', { name: 'Test' }, null as any)
      ).rejects.toThrow('Authentication required to update a client.');
    });
  });

  describe('deleteClient', () => {
    it('should delete client successfully', async () => {
      mockFirestore.getDoc.mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ userId: mockUser.uid, name: 'Client To Delete' }),
      });
      mockFirestore.deleteDoc.mockResolvedValueOnce(undefined);

      await deleteClient('client-123', mockUser);

      expect(mockTenantService.getOrCreateTenant).toHaveBeenCalledWith(mockUser);
      expect(mockFirestore.deleteDoc).toHaveBeenCalledWith(expect.any(Object));
    });

    it('should throw error if user is not authenticated', async () => {
      await expect(deleteClient('client-123', null as any)).rejects.toThrow(
        'Authentication required to delete a client.'
      );
    });
  });
});
