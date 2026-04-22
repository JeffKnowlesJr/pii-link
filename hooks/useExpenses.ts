import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import {
  getExpenses,
  addExpense,
  updateExpense,
  deleteExpense,
  Expense,
} from '../firebase/services/expenseService';
import { Timestamp } from 'firebase/firestore';

export const EXPENSES_KEY = 'expenses';

export function useExpenses() {
  const { currentUser } = useAuth();

  return useQuery({
    queryKey: [EXPENSES_KEY, currentUser?.uid],
    queryFn: () => getExpenses(currentUser!),
    enabled: !!currentUser,
  });
}

type AddExpenseData = Omit<Expense, 'id' | 'userId' | 'createdAt' | 'updatedAt'> & {
  date: Timestamp;
};

export function useAddExpense() {
  const qc = useQueryClient();
  const { currentUser } = useAuth();

  return useMutation({
    mutationFn: (data: AddExpenseData) => addExpense(data, currentUser!),
    onSuccess: () => qc.invalidateQueries({ queryKey: [EXPENSES_KEY] }),
  });
}

export function useUpdateExpense() {
  const qc = useQueryClient();
  const { currentUser } = useAuth();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Expense> }) =>
      updateExpense(id, data, currentUser!),
    onSuccess: () => qc.invalidateQueries({ queryKey: [EXPENSES_KEY] }),
  });
}

export function useDeleteExpense() {
  const qc = useQueryClient();
  const { currentUser } = useAuth();

  return useMutation({
    mutationFn: (id: string) => deleteExpense(id, currentUser!),
    onSuccess: () => qc.invalidateQueries({ queryKey: [EXPENSES_KEY] }),
  });
}
