// firebase/services/projectService.ts
import { db } from '../firebase';
import { collection, addDoc, getDocs, query, where, doc, getDoc, updateDoc, deleteDoc, orderBy, Timestamp } from 'firebase/firestore';
import { User } from 'firebase/auth';
import { getOrCreateTenant, getTenantCollection, getTenantDocument } from './tenantService';

export type { Project } from '../../types/project';
import type { Project } from '../../types/project';

// Function to add a new project
export const addProject = async (
  projectData: Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'status'> & { status?: 'Active' | 'Completed' | 'Archived' },
  user: User,
  tenantId?: string
): Promise<string> => {
  if (!user) throw new Error('Authentication required to add a project.');

  const effectiveTenantId = tenantId || (await getOrCreateTenant(user)).id!;
  const projectsCollection = getTenantCollection(effectiveTenantId, 'projects');

  const newProject = {
    ...projectData,
    userId: user.uid,
    status: projectData.status || 'Active',
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  };

  const docRef = await addDoc(projectsCollection, newProject);
  return docRef.id;
};

// Function to get all projects for the current user, with optional status filter
export const getProjects = async (
  user: User,
  tenantId?: string,
  statusFilter?: Project['status'][]
): Promise<Project[]> => {
  if (!user) return [];

  const effectiveTenantId = tenantId || (await getOrCreateTenant(user)).id!;
  const projectsCollection = getTenantCollection(effectiveTenantId, 'projects');

  const q = query(projectsCollection, where('userId', '==', user.uid), orderBy('createdAt', 'desc'));
  const querySnapshot = await getDocs(q);
  
  const projects: Project[] = [];
  querySnapshot.forEach((docSnap) => {
    projects.push({
      id: docSnap.id,
      ...docSnap.data()
    } as Project);
  });

  if (statusFilter && statusFilter.length > 0) {
    return projects.filter(p => statusFilter.includes(p.status));
  }
  return projects;
};

// Convenience wrapper: returns only Active projects for use in dropdowns
export const getActiveProjects = (user: User, tenantId?: string): Promise<Project[]> =>
  getProjects(user, tenantId, ['Active']);

// Function to get a single project by ID
export const getProjectById = async (id: string, user: User, tenantId?: string): Promise<Project | null> => {
  if (!user) return null;

  const effectiveTenantId = tenantId || (await getOrCreateTenant(user)).id!;
  const docRef = getTenantDocument(effectiveTenantId, 'projects', id);
  const docSnap = await getDoc(docRef);

  if (docSnap.exists() && docSnap.data().userId === user.uid) {
    return { id: docSnap.id, ...docSnap.data() } as Project;
  }
  return null;
};

// Function to update a project
export const updateProject = async (
  id: string,
  projectData: Partial<Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>,
  user: User,
  tenantId?: string
): Promise<void> => {
  if (!user) throw new Error('Authentication required to update a project.');

  const effectiveTenantId = tenantId || (await getOrCreateTenant(user)).id!;
  const projectRef = getTenantDocument(effectiveTenantId, 'projects', id);
  const projectSnap = await getDoc(projectRef);

  if (!projectSnap.exists() || projectSnap.data().userId !== user.uid) {
    throw new Error('Project not found or you do not have permission to update it.');
  }

  await updateDoc(projectRef, {
    ...projectData,
    updatedAt: Timestamp.now(),
  });
};

// Function to delete a project
export const deleteProject = async (id: string, user: User, tenantId?: string): Promise<void> => {
  if (!user) throw new Error('Authentication required to delete a project.');

  const effectiveTenantId = tenantId || (await getOrCreateTenant(user)).id!;
  const projectRef = getTenantDocument(effectiveTenantId, 'projects', id);
  const projectSnap = await getDoc(projectRef);

  if (!projectSnap.exists() || projectSnap.data().userId !== user.uid) {
    throw new Error('Project not found or you do not have permission to delete it.');
  }

  await deleteDoc(projectRef);
};

/**
 * @deprecated The project-level retainer counter model is deprecated. Retainer
 * tracking is now handled by the client-level `ClientRetainer` configuration
 * and computed dynamically from timesheets via `computeRetainerUsage()` in
 * utils/retainerUtils.ts. This function will be removed in a future release.
 */
export const updateRetainerHoursUsed = async (
  projectId: string,
  hoursToAdd: number,
  user: User,
  tenantId?: string
): Promise<void> => {
  if (!user) throw new Error('Authentication required to update retainer hours.');

  const effectiveTenantId = tenantId || (await getOrCreateTenant(user)).id!;
  const projectRef = getTenantDocument(effectiveTenantId, 'projects', projectId);
  const projectSnap = await getDoc(projectRef);

  if (!projectSnap.exists() || projectSnap.data().userId !== user.uid) {
    throw new Error('Project not found or you do not have permission to update it.');
  }

  const projectData = projectSnap.data() as Project;

  if (projectData.billingType === 'retainer') {
    const currentUsed = projectData.retainerHoursUsed || 0;
    const newUsed = currentUsed + hoursToAdd;
    const totalRetainer = projectData.retainerHours || 0;

    await updateDoc(projectRef, {
      retainerHoursUsed: newUsed,
      retainerHoursRemaining: Math.max(0, totalRetainer - newUsed),
      updatedAt: Timestamp.now(),
    });
  }
};

/**
 * @deprecated The project-level retainer counter model is deprecated. Retainer
 * status is now computed dynamically from timesheets via `getClientRetainerUsage()`
 * in utils/retainerUtils.ts. This function will be removed in a future release.
 */
export const getRetainerStatus = async (
  projectId: string,
  user: User,
  tenantId?: string
): Promise<{
  isRetainer: boolean;
  totalHours: number;
  usedHours: number;
  remainingHours: number;
  retainerRate: number;
  overflowRate: number;
} | null> => {
  if (!user) return null;

  const effectiveTenantId = tenantId || (await getOrCreateTenant(user)).id!;
  const projectRef = getTenantDocument(effectiveTenantId, 'projects', projectId);
  const projectSnap = await getDoc(projectRef);

  if (!projectSnap.exists() || projectSnap.data().userId !== user.uid) {
    return null;
  }

  const project = projectSnap.data() as Project;

  if (project.billingType !== 'retainer') {
    return {
      isRetainer: false,
      totalHours: 0,
      usedHours: 0,
      remainingHours: 0,
      retainerRate: 0,
      overflowRate: project.hourlyRate || 0
    };
  }

  const totalHours = project.retainerHoursPerMonth || project.retainerHours || 0;
  const usedHours = project.retainerHoursUsed || 0;
  const remainingHours = Math.max(0, totalHours - usedHours);

  return {
    isRetainer: true,
    totalHours,
    usedHours,
    remainingHours,
    retainerRate: 0,
    overflowRate: project.overflowHourlyRate || project.hourlyRate || 0
  };
};
