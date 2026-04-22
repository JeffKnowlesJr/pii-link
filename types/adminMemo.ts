import { Timestamp } from 'firebase/firestore';

export type AdminMemoCategory = 'status' | 'recommendation' | 'alert' | 'changelog';
export type AdminMemoPriority = 'low' | 'medium' | 'high';

export interface AdminMemo {
  id?: string;
  title: string;
  message: string;
  author: string;
  category: AdminMemoCategory;
  priority: AdminMemoPriority;
  read: boolean;
  readAt?: Timestamp;
  createdAt: Timestamp;
}
