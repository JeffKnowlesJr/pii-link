import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import {
  getTimesheets,
  addTimesheet,
  updateTimesheet,
  deleteTimesheet,
  Timesheet,
} from '../firebase/services/timesheetService';

export const TIMESHEETS_KEY = 'timesheets';

export function useTimesheets() {
  const { currentUser } = useAuth();

  return useQuery({
    queryKey: [TIMESHEETS_KEY, currentUser?.uid],
    queryFn: () => getTimesheets(currentUser!),
    enabled: !!currentUser,
  });
}

type AddTimesheetData = Omit<Timesheet, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;

export function useAddTimesheet() {
  const qc = useQueryClient();
  const { currentUser } = useAuth();

  return useMutation({
    mutationFn: (data: AddTimesheetData) => addTimesheet(data, currentUser!),
    onSuccess: () => qc.invalidateQueries({ queryKey: [TIMESHEETS_KEY] }),
  });
}

export function useUpdateTimesheet() {
  const qc = useQueryClient();
  const { currentUser } = useAuth();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Timesheet> }) =>
      updateTimesheet(id, data, currentUser!),
    onSuccess: () => qc.invalidateQueries({ queryKey: [TIMESHEETS_KEY] }),
  });
}

export function useDeleteTimesheet() {
  const qc = useQueryClient();
  const { currentUser } = useAuth();

  return useMutation({
    mutationFn: (id: string) => deleteTimesheet(id, currentUser!),
    onSuccess: () => qc.invalidateQueries({ queryKey: [TIMESHEETS_KEY] }),
  });
}
