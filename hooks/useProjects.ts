import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { getProjects, addProject, updateProject, deleteProject, Project } from '../firebase/services/projectService';

const PROJECTS_KEY = 'projects';

export function useProjects() {
  const { currentUser } = useAuth();

  return useQuery({
    queryKey: [PROJECTS_KEY, currentUser?.uid],
    queryFn: () => getProjects(currentUser!),
    enabled: !!currentUser,
  });
}

type AddProjectData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'status'> & { status?: 'Active' | 'Completed' | 'Archived' };

export function useAddProject() {
  const qc = useQueryClient();
  const { currentUser } = useAuth();

  return useMutation({
    mutationFn: (data: AddProjectData) => addProject(data, currentUser!),
    onSuccess: () => qc.invalidateQueries({ queryKey: [PROJECTS_KEY] }),
  });
}

export function useUpdateProject() {
  const qc = useQueryClient();
  const { currentUser } = useAuth();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Project> }) =>
      updateProject(id, data, currentUser!),
    onSuccess: () => qc.invalidateQueries({ queryKey: [PROJECTS_KEY] }),
  });
}

export function useDeleteProject() {
  const qc = useQueryClient();
  const { currentUser } = useAuth();

  return useMutation({
    mutationFn: (id: string) => deleteProject(id, currentUser!),
    onSuccess: () => qc.invalidateQueries({ queryKey: [PROJECTS_KEY] }),
  });
}
