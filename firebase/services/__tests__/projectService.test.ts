jest.mock('../../firebase', () => ({
  db: {},
}));

jest.mock('../tenantService', () => ({
  getOrCreateTenant: jest.fn(),
  getTenantCollection: jest.fn(),
  getTenantDocument: jest.fn(),
}));

jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  addDoc: jest.fn(),
  getDocs: jest.fn(),
  getDoc: jest.fn(),
  updateDoc: jest.fn(),
  deleteDoc: jest.fn(),
  doc: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
  orderBy: jest.fn(),
  Timestamp: {
    now: jest.fn(() => ({ seconds: 1234567890, nanoseconds: 0 })),
    fromDate: jest.fn((d: Date) => ({ seconds: Math.floor(d.getTime() / 1000), nanoseconds: 0 })),
  },
  serverTimestamp: jest.fn(() => ({ _type: 'serverTimestamp' })),
}));

describe('projectService', () => {
  describe('addProject', () => {
    it('should throw error when user is not authenticated', async () => {
      const { addProject } = require('../projectService');
      const projectData = { name: 'Test Project', billingType: 'hourly' as const };
      await expect(addProject(projectData, null as any)).rejects.toThrow(
        'Authentication required to add a project.'
      );
    });
  });

  describe('updateProject', () => {
    it('should throw error when user is not authenticated', async () => {
      const { updateProject } = require('../projectService');
      const projectData = { name: 'Updated Project' };
      await expect(updateProject('project-id', projectData, null as any)).rejects.toThrow(
        'Authentication required to update a project.'
      );
    });
  });

  describe('deleteProject', () => {
    it('should throw error when user is not authenticated', async () => {
      const { deleteProject } = require('../projectService');
      await expect(deleteProject('project-id', null as any)).rejects.toThrow(
        'Authentication required to delete a project.'
      );
    });
  });

  describe('updateRetainerHoursUsed', () => {
    it('should throw error when user is not authenticated', async () => {
      const { updateRetainerHoursUsed } = require('../projectService');
      await expect(updateRetainerHoursUsed('project-id', 5, null as any)).rejects.toThrow(
        'Authentication required to update retainer hours.'
      );
    });
  });
});
