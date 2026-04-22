import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import {
  getInvoices,
  addInvoice,
  updateInvoice,
  deleteInvoice,
  Invoice,
} from '../firebase/services/invoiceService';

export const INVOICES_KEY = 'invoices';

export function useInvoices() {
  const { currentUser } = useAuth();

  return useQuery({
    queryKey: [INVOICES_KEY, currentUser?.uid],
    queryFn: () => getInvoices(currentUser!),
    enabled: !!currentUser,
  });
}

type AddInvoiceData = Omit<Invoice, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;

export function useAddInvoice() {
  const qc = useQueryClient();
  const { currentUser } = useAuth();

  return useMutation({
    mutationFn: (data: AddInvoiceData) => addInvoice(data, currentUser!),
    onSuccess: () => qc.invalidateQueries({ queryKey: [INVOICES_KEY] }),
  });
}

export function useUpdateInvoice() {
  const qc = useQueryClient();
  const { currentUser } = useAuth();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Invoice> }) =>
      updateInvoice(id, data, currentUser!),
    onSuccess: () => qc.invalidateQueries({ queryKey: [INVOICES_KEY] }),
  });
}

export function useDeleteInvoice() {
  const qc = useQueryClient();
  const { currentUser } = useAuth();

  return useMutation({
    mutationFn: (id: string) => deleteInvoice(id, currentUser!),
    onSuccess: () => qc.invalidateQueries({ queryKey: [INVOICES_KEY] }),
  });
}
