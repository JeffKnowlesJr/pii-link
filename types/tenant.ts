import { Timestamp } from 'firebase/firestore';

export interface Tenant {
  id?: string;
  name: string;
  ownerId: string;
  status: 'active' | 'inactive' | 'suspended';
  settings?: {
    defaultCurrency?: string;
    defaultHourlyRate?: number;
    timezone?: string;
    dateFormat?: string;
    enableTimeRounding?: boolean;
    timeRoundingInterval?: 15 | 30 | 60;
    timeRoundingDirection?: 'nearest' | 'up' | 'down';
    themeMode?: 'light' | 'dark';
    onboardingComplete?: boolean;
    billingProvider?: 'billcom' | 'square';
    travelRate?: number;
    weeklyCapacityHours?: number;
  };
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
