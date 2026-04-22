import { Timestamp } from 'firebase/firestore';
import type { FileInfo } from './storage';

export interface Expense {
  id?: string;
  userId: string;
  description: string;
  amount: number;
  date: Timestamp;
  category?: string;
  projectId?: string;
  clientId?: string;
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  receipt?: FileInfo;
  reimbursable: boolean;
  reimbursed?: boolean;
  currency: string;
  recurrenceFrequency?: 'monthly' | 'quarterly' | 'annual';
  recurrenceNextDate?: Timestamp;
  recurrenceEndDate?: Timestamp;
}
