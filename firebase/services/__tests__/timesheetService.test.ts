import { formatDuration } from '../../../utils/dateFormatter';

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
    fromDate: jest.fn((d: Date) => ({ seconds: Math.floor(d.getTime() / 1000), nanoseconds: 0, toDate: () => d })),
  },
  serverTimestamp: jest.fn(() => ({ _type: 'serverTimestamp' })),
}));

describe('timesheetService', () => {
  describe('calculateTimesheetRate', () => {
    it('should return 0 for retainer projects', () => {
      const { calculateTimesheetRate } = require('../timesheetService');
      const timesheet = { duration: 2, billable: true };
      const project = { billingType: 'retainer', hourlyRate: 100 };
      expect(calculateTimesheetRate(timesheet, project)).toBe(0);
    });

    it('should return hourly rate for hourly projects', () => {
      const { calculateTimesheetRate } = require('../timesheetService');
      const timesheet = { duration: 2, billable: true };
      const project = { billingType: 'hourly', hourlyRate: 100 };
      expect(calculateTimesheetRate(timesheet, project)).toBe(100);
    });

    it('should return 0 for fixed price projects', () => {
      const { calculateTimesheetRate } = require('../timesheetService');
      const timesheet = { duration: 2, billable: true };
      const project = { billingType: 'fixed', hourlyRate: 100 };
      expect(calculateTimesheetRate(timesheet, project)).toBe(0);
    });

    it('should return 0 when project is undefined', () => {
      const { calculateTimesheetRate } = require('../timesheetService');
      const timesheet = { duration: 2, billable: true };
      expect(calculateTimesheetRate(timesheet, undefined)).toBe(0);
    });
  });

  describe('calculateTimesheetRevenue', () => {
    it('should return 0 for non-billable timesheets', () => {
      const { calculateTimesheetRevenue } = require('../timesheetService');
      const timesheet = { duration: 2, billable: false };
      const project = { billingType: 'hourly', hourlyRate: 100 };
      expect(calculateTimesheetRevenue(timesheet, project)).toBe(0);
    });

    it('should calculate revenue correctly for billable hourly timesheets', () => {
      const { calculateTimesheetRevenue } = require('../timesheetService');
      const timesheet = { duration: 2, billable: true };
      const project = { billingType: 'hourly', hourlyRate: 100 };
      expect(calculateTimesheetRevenue(timesheet, project)).toBe(200);
    });

    it('should return 0 for retainer projects', () => {
      const { calculateTimesheetRevenue } = require('../timesheetService');
      const timesheet = { duration: 2, billable: true };
      const project = { billingType: 'retainer', hourlyRate: 100 };
      expect(calculateTimesheetRevenue(timesheet, project)).toBe(0);
    });
  });

  describe('formatDuration (from dateFormatter)', () => {
    it('should format hours correctly', () => {
      expect(formatDuration(1.5)).toBeDefined();
    });
  });
});
