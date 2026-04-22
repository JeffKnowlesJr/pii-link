// firebase/services/expenseService.ts
import { db, storage } from '../firebase';
import { collection, addDoc, getDocs, query, where, doc, getDoc, updateDoc, deleteDoc, orderBy, Timestamp, limit as firestoreLimit, startAfter, QueryDocumentSnapshot, DocumentData, QueryConstraint } from 'firebase/firestore';
import { User } from 'firebase/auth';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import type { FileInfo } from '../../types/storage';
import { getOrCreateTenant, getTenantCollection, getTenantDocument } from './tenantService';

export type { Expense } from '../../types/expense';
import type { Expense } from '../../types/expense';

// Utility function to clean expense data for Firestore
const cleanExpenseData = (data: any): any => {
  const cleaned = { ...data };
  Object.keys(cleaned).forEach(key => {
    if (cleaned[key] === undefined || cleaned[key] === null) {
      delete cleaned[key];
    }
  });
  return cleaned;
};

// Function to add a new expense
export const addExpense = async (
  expenseData: Omit<Expense, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  user: User
): Promise<string> => {
  if (!user) throw new Error('Authentication required to add an expense.');
  if (typeof expenseData.amount !== 'number') throw new Error('Amount must be a number.');
  if (!(expenseData.date instanceof Timestamp)) throw new Error('Date must be a Firebase Timestamp.');

  const tenant = await getOrCreateTenant(user);
  const expensesCollection = getTenantCollection(tenant.id!, 'expenses');

  const newExpense = cleanExpenseData({
    ...expenseData,
    userId: user.uid,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });

  const docRef = await addDoc(expensesCollection, newExpense);
  return docRef.id;
};

export interface PaginatedResult<T> {
  data: T[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

const DEFAULT_PAGE_SIZE = 100;

// Function to get expenses for the current user with cursor-based pagination
export const getExpenses = async (
  user: User,
  options?: { pageSize?: number; lastDoc?: QueryDocumentSnapshot<DocumentData> | null }
): Promise<PaginatedResult<Expense>> => {
  if (!user) return { data: [], lastDoc: null, hasMore: false };

  const tenant = await getOrCreateTenant(user);
  const expensesCollection = getTenantCollection(tenant.id!, 'expenses');
  const size = options?.pageSize ?? DEFAULT_PAGE_SIZE;

  const constraints: QueryConstraint[] = [
    where('userId', '==', user.uid),
    orderBy('date', 'desc'),
    orderBy('createdAt', 'desc'),
    firestoreLimit(size + 1),
  ];
  if (options?.lastDoc) {
    constraints.push(startAfter(options.lastDoc));
  }

  const q = query(expensesCollection, ...constraints);
  const querySnapshot = await getDocs(q);

  const docs = querySnapshot.docs;
  const hasMore = docs.length > size;
  const pageDocs = hasMore ? docs.slice(0, size) : docs;

  return {
    data: pageDocs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() } as Expense)),
    lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
    hasMore,
  };
};

// Function to get a single expense by ID
export const getExpenseById = async (id: string, user: User): Promise<Expense | null> => {
  if (!user) return null;

  const tenant = await getOrCreateTenant(user);
  const docRef = getTenantDocument(tenant.id!, 'expenses', id);
  const docSnap = await getDoc(docRef);

  if (docSnap.exists() && docSnap.data().userId === user.uid) {
    return { id: docSnap.id, ...docSnap.data() } as Expense;
  }
  return null;
};

// Function to update an expense
export const updateExpense = async (
  id: string,
  expenseData: Partial<Omit<Expense, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>,
  user: User
): Promise<void> => {
  if (!user) throw new Error('Authentication required to update an expense.');

  const tenant = await getOrCreateTenant(user);
  const expenseRef = getTenantDocument(tenant.id!, 'expenses', id);
  const expenseSnap = await getDoc(expenseRef);

  if (!expenseSnap.exists() || expenseSnap.data().userId !== user.uid) {
    throw new Error('Expense not found or you do not have permission to update it.');
  }

  const dataToUpdate: Partial<Omit<Expense, 'id' | 'userId' | 'createdAt' | 'updatedAt'>> = { ...expenseData };

  if (dataToUpdate.date && !(dataToUpdate.date instanceof Timestamp)) {
    dataToUpdate.date = Timestamp.fromDate(dataToUpdate.date as any);
  }

  await updateDoc(expenseRef, cleanExpenseData({
    ...dataToUpdate,
    updatedAt: Timestamp.now(),
  }));
};

// Function to delete an expense
export const deleteExpense = async (id: string, user: User): Promise<void> => {
  if (!user) throw new Error('Authentication required to delete an expense.');

  const tenant = await getOrCreateTenant(user);
  const expenseRef = getTenantDocument(tenant.id!, 'expenses', id);
  const expenseSnap = await getDoc(expenseRef);

  if (!expenseSnap.exists() || expenseSnap.data().userId !== user.uid) {
    throw new Error('Expense not found or you do not have permission to delete it.');
  }

  await deleteDoc(expenseRef);
};

// Add receipt upload functionality
export const uploadExpenseReceipt = async (
  expenseId: string,
  file: File,
  user: User
): Promise<FileInfo> => {
  if (!user) throw new Error('Authentication required to upload receipt.');

  const timestamp = new Date().getTime();
  const filePath = `${user.uid}/receipts/${expenseId}/${timestamp}_${file.name}`;
  const storageRef = ref(storage, filePath);

  try {
    const snapshot = await uploadBytes(storageRef, file);
    const downloadUrl = await getDownloadURL(snapshot.ref);

    const fileInfo: FileInfo = {
      fileName: file.name,
      downloadUrl,
      contentType: file.type,
      uploadedAt: new Date(),
      sizeBytes: file.size
    };

    const tenant = await getOrCreateTenant(user);
    const expenseRef = getTenantDocument(tenant.id!, 'expenses', expenseId);
    await updateDoc(expenseRef, {
      receipt: fileInfo,
      updatedAt: Timestamp.now()
    });

    return fileInfo;
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      console.error('Error uploading receipt:', error);
    }
    throw new Error('Failed to upload receipt. Please try again.');
  }
};

// Delete expense receipt
export const deleteExpenseReceipt = async (expenseId: string, user: User): Promise<void> => {
  if (!user) throw new Error('Authentication required to delete receipt.');

  try {
    const expenseDoc = await getExpenseById(expenseId, user);
    if (!expenseDoc || !expenseDoc.receipt) {
      throw new Error('Receipt not found.');
    }

    const url = new URL(expenseDoc.receipt.downloadUrl);
    const pathMatch = url.pathname.match(/\/o\/(.*?)(\?|$)/);
    if (!pathMatch || !pathMatch[1]) {
      throw new Error('Invalid receipt URL');
    }

    const filePath = decodeURIComponent(pathMatch[1]);
    const storageRef = ref(storage, filePath);

    await deleteObject(storageRef);

    const tenant = await getOrCreateTenant(user);
    const expenseRef = getTenantDocument(tenant.id!, 'expenses', expenseId);
    await updateDoc(expenseRef, {
      receipt: null,
      updatedAt: Timestamp.now()
    });
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      console.error('Error deleting receipt:', error);
    }
    throw new Error('Failed to delete receipt. Please try again.');
  }
};
