export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'overdue' | 'cancelled';

export type BillingProviderType = 'billcom' | 'square';

export interface InvoiceLineItem {
  timesheetId?: string;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface Invoice {
  id?: string;
  userId: string;
  clientId: string;
  projectId?: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  issueDate: Date;
  dueDate: Date;
  lineItems: InvoiceLineItem[];
  subtotal: number;
  taxRate?: number;
  taxAmount?: number;
  total: number;
  notes?: string;
  currency: string;
  createdAt: Date;
  updatedAt: Date;
  billingProvider?: BillingProviderType;
  externalInvoiceId?: string;
  externalStatus?: string;
  lastSyncedAt?: Date;
}
