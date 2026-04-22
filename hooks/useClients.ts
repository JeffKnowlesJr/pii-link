import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { getClients, addClient, updateClient, deleteClient, Client } from '../firebase/services/clientService';

const CLIENTS_KEY = 'clients';

export function useClients(activeOnly = false) {
  const { currentUser } = useAuth();

  return useQuery({
    queryKey: [CLIENTS_KEY, currentUser?.uid, activeOnly],
    queryFn: () => getClients(currentUser!, activeOnly),
    enabled: !!currentUser,
  });
}

export function useAddClient() {
  const qc = useQueryClient();
  const { currentUser } = useAuth();

  return useMutation({
    mutationFn: (data: Omit<Client, 'id' | 'createdAt' | 'updatedAt' | 'userId' | 'isActive' | 'status'>) =>
      addClient(data, currentUser!),
    onSuccess: () => qc.invalidateQueries({ queryKey: [CLIENTS_KEY] }),
  });
}

export function useUpdateClient() {
  const qc = useQueryClient();
  const { currentUser } = useAuth();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Client> }) =>
      updateClient(id, data, currentUser!),
    onSuccess: () => qc.invalidateQueries({ queryKey: [CLIENTS_KEY] }),
  });
}

export function useDeleteClient() {
  const qc = useQueryClient();
  const { currentUser } = useAuth();

  return useMutation({
    mutationFn: (id: string) => deleteClient(id, currentUser!),
    onSuccess: () => qc.invalidateQueries({ queryKey: [CLIENTS_KEY] }),
  });
}
