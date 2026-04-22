import { db } from '../firebase';
import {
  addDoc,
  getDocs,
  getDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  Timestamp,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { getOrCreateTenant, getTenantCollection, getTenantDocument } from './tenantService';

export type { Invoice, InvoiceLineItem, InvoiceStatus } from '../../types/invoice';
import type { Invoice, InvoiceLineItem } from '../../types/invoice';

const invoiceFromFirestore = (docSnap: { id: string; data: () => Record<string, unknown> }): Invoice => {
  const d = docSnap.data();
  const toDate = (v: unknown): Date =>
    v instanceof Timestamp ? v.toDate() : new Date(v as string | number | Date);

  return {
    ...(d as Omit<Invoice, 'id' | 'issueDate' | 'dueDate' | 'createdAt' | 'updatedAt'>),
    id: docSnap.id,
    issueDate: toDate(d.issueDate),
    dueDate: toDate(d.dueDate),
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
    lineItems: Array.isArray(d.lineItems) ? (d.lineItems as InvoiceLineItem[]) : [],
  };
};

const invoiceToFirestore = (invoice: Partial<Invoice>): Record<string, unknown> => {
  const data: Record<string, unknown> = { ...invoice };
  if (invoice.issueDate) data.issueDate = Timestamp.fromDate(new Date(invoice.issueDate));
  if (invoice.dueDate) data.dueDate = Timestamp.fromDate(new Date(invoice.dueDate));
  if (invoice.createdAt) data.createdAt = Timestamp.fromDate(new Date(invoice.createdAt));
  if (invoice.updatedAt) data.updatedAt = Timestamp.fromDate(new Date(invoice.updatedAt));
  return data;
};

export const addInvoice = async (
  invoiceData: Omit<Invoice, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  user: User
): Promise<string> => {
  const tenant = await getOrCreateTenant(user);
  const col = getTenantCollection(tenant.id!, 'invoices');
  const now = new Date();
  const docRef = await addDoc(col, invoiceToFirestore({
    ...invoiceData,
    userId: user.uid,
    createdAt: now,
    updatedAt: now,
  }));
  return docRef.id;
};

export const getInvoices = async (user: User): Promise<Invoice[]> => {
  const tenant = await getOrCreateTenant(user);
  const col = getTenantCollection(tenant.id!, 'invoices');
  const q = query(col, orderBy('issueDate', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => invoiceFromFirestore({ id: d.id, data: () => d.data() as Record<string, unknown> }));
};

export const getInvoice = async (invoiceId: string, user: User): Promise<Invoice | null> => {
  const tenant = await getOrCreateTenant(user);
  const docRef = getTenantDocument(tenant.id!, 'invoices', invoiceId);
  const snap = await getDoc(docRef);
  if (!snap.exists()) return null;
  return invoiceFromFirestore({ id: snap.id, data: () => snap.data() as Record<string, unknown> });
};

export const updateInvoice = async (
  invoiceId: string,
  data: Partial<Invoice>,
  user: User
): Promise<void> => {
  const tenant = await getOrCreateTenant(user);
  const docRef = getTenantDocument(tenant.id!, 'invoices', invoiceId);
  await updateDoc(docRef, invoiceToFirestore({ ...data, updatedAt: new Date() }));
};

export const deleteInvoice = async (invoiceId: string, user: User): Promise<void> => {
  const tenant = await getOrCreateTenant(user);
  const docRef = getTenantDocument(tenant.id!, 'invoices', invoiceId);
  await deleteDoc(docRef);
};

export const generateInvoiceNumber = (existingCount: number): string => {
  const year = new Date().getFullYear();
  const seq = String(existingCount + 1).padStart(4, '0');
  return `INV-${year}-${seq}`;
};
