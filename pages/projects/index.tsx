import React, { useMemo, useState } from 'react';
import { Box, Paper, InputAdornment, TextField, IconButton, Tooltip, FormControl, InputLabel, Select, MenuItem } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import VisibilityIcon from '@mui/icons-material/Visibility';

import { useAuthGuard } from '../../hooks/useAuthGuard';
import { useAuth } from '../../contexts/AuthContext';
import { useProjects, useDeleteProject } from '../../hooks/useProjects';
import { useClients } from '../../hooks/useClients';
import { Project } from '../../firebase/services/projectService';
import { Client } from '../../firebase/services/clientService';
import { DataTable, Column } from '../../components/common/DataTable';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { formatDate } from '../../utils/dateFormatter';
import { formatCurrency } from '../../utils/currencyFormatter';
import { ProjectModal } from '../../components/projects/ProjectModal';
import { ProjectViewModal } from '../../components/projects/ProjectViewModal';
import { RetainerProgress } from '../../components/projects/RetainerProgress';

interface EnhancedProject extends Project {
  clientName?: string;
}

const ProjectsPage: React.FC = () => {
  useAuthGuard();
  const { currentUser } = useAuth();

  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Active' | 'Completed' | 'Archived'>('Active');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  const { data: projectsResult, isLoading: projectsLoading, error: projectsError, refetch } = useProjects();
  const { data: clientsResult, isLoading: clientsLoading } = useClients(false);
  const deleteProjectMutation = useDeleteProject();

  const loading = projectsLoading || clientsLoading;
  const error = projectsError?.message ?? null;

  const clientsMap = useMemo<Record<string, Client>>(() => {
    const map: Record<string, Client> = {};
    (clientsResult ?? []).forEach(c => { if (c.id) map[c.id] = c; });
    return map;
  }, [clientsResult]);

  const projects: EnhancedProject[] = useMemo(() => {
    return (projectsResult ?? []).map(p => ({
      ...p,
      clientName: p.clientId ? (clientsMap[p.clientId]?.name ?? 'Unknown Client') : undefined,
    }));
  }, [projectsResult, clientsMap]);

  const filteredProjects = useMemo(() => {
    const base = statusFilter === 'all' ? projects : projects.filter(p => p.status === statusFilter);
    if (!searchTerm.trim()) return base;
    const lc = searchTerm.toLowerCase();
    return base.filter(p =>
      p.name.toLowerCase().includes(lc) ||
      (p.description?.toLowerCase().includes(lc) ?? false) ||
      (p.clientName?.toLowerCase().includes(lc) ?? false) ||
      p.status.toLowerCase().includes(lc)
    );
  }, [projects, searchTerm, statusFilter]);

  const handleDeleteProject = (projectId: string) => {
    if (!window.confirm('Are you sure you want to delete this project?')) return;
    deleteProjectMutation.mutate(projectId);
  };

  const handleEditProject = (project: Project) => {
    setSelectedProject(project);
    setIsEditModalOpen(true);
  };

  const handleViewProject = (project: Project) => {
    setSelectedProject(project);
    setIsViewModalOpen(true);
  };
  
  const columns: Column<EnhancedProject>[] = [
    { id: 'name', label: 'Project Name', minWidth: 180 },
    { 
      id: 'clientName', 
      label: 'Client', 
      minWidth: 150,
      render: (project) => clientsMap[project.clientId!]?.name || '—'
    },
    { 
      id: 'status', 
      label: 'Status', 
      minWidth: 120,
      render: (project) => <StatusBadge status={project.status} type="project" />
    },
    { 
      id: 'startDate', 
      label: 'Start Date', 
      minWidth: 100,
      format: (value) => formatDate(value)
    },
    { 
      id: 'endDate', 
      label: 'End Date', 
      minWidth: 100,
      format: (value) => formatDate(value)
    },
    {
      id: 'hourlyRate',
      label: 'Rate / Retainer',
      minWidth: 140,
      render: (project) => {
        const client = project.clientId ? clientsMap[project.clientId] : undefined;
        if (project.billingType === 'retainer') {
          // Show RetainerProgress when either the client has an active retainer
          // or the project has legacy retainerHours stored.
          if (client?.retainer?.isActive || project.retainerHours) {
            return <RetainerProgress project={project} client={client} compact />;
          }
        }
        return project.hourlyRate ? formatCurrency(project.hourlyRate) + '/hr' : '—';
      }
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      minWidth: 120,
      render: (project) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Tooltip title="View Details">
            <IconButton
              onClick={(e) => {
                e.stopPropagation();
                handleViewProject(project);
              }}
              size="small"
            >
              <VisibilityIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Edit">
            <IconButton
              onClick={(e) => {
                e.stopPropagation();
                handleEditProject(project);
              }}
              size="small"
            >
              <EditIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Delete">
            <IconButton
              onClick={(e) => {
                e.stopPropagation();
                handleDeleteProject(project.id!);
              }}
              size="small"
              color="error"
            >
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      )
    }
  ];
  
  return (
    <Box>
      <PageHeader
        title="Projects"
        createButtonLabel="Add Project"
        createButtonAction={() => setIsCreateModalOpen(true)}
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Projects' }
        ]}
        actions={
          <Tooltip title="Refresh">
            <span>
              <IconButton onClick={() => refetch()} disabled={loading}>
                <RefreshIcon />
              </IconButton>
            </span>
          </Tooltip>
        }
      />

      <Paper sx={{ p: 2, mb: 2 }}>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          <TextField
            fullWidth
            placeholder="Search projects by name, description, client, or status..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              )
            }}
            variant="outlined"
            size="small"
          />
          <FormControl size="small" sx={{ minWidth: 140 }}>
            <InputLabel>Status</InputLabel>
            <Select
              value={statusFilter}
              label="Status"
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            >
              <MenuItem value="Active">Active</MenuItem>
              <MenuItem value="Completed">Completed</MenuItem>
              <MenuItem value="Archived">Archived</MenuItem>
              <MenuItem value="all">All</MenuItem>
            </Select>
          </FormControl>
        </Box>
      </Paper>

      <DataTable
        data={filteredProjects}
        columns={columns}
        isLoading={loading}
        onRowClick={(project) => handleViewProject(project)}
        emptyMessage={error ?? 'No projects found. Add a new project to get started.'}
      />

      <ProjectModal
        open={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSaveSuccess={() => { setIsCreateModalOpen(false); refetch(); }}
        user={currentUser}
      />

      <ProjectModal
        open={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSaveSuccess={() => { setIsEditModalOpen(false); refetch(); }}
        user={currentUser}
        initialData={selectedProject ?? undefined}
        editMode={true}
      />

      <ProjectViewModal
        open={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        project={selectedProject}
        clientName={selectedProject?.clientId ? clientsMap[selectedProject.clientId]?.name : undefined}
        client={selectedProject?.clientId ? clientsMap[selectedProject.clientId] : undefined}
        onEdit={() => {
          setIsViewModalOpen(false);
          setIsEditModalOpen(true);
        }}
      />
    </Box>
  );
};

export default ProjectsPage;
