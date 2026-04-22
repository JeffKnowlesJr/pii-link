import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/router';
import { Box, Paper, InputAdornment, TextField, IconButton, Tooltip, Switch, FormControlLabel, FormControl, InputLabel, Select, MenuItem } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { useSnackbar } from 'notistack';

import { useAuthGuard } from '../../hooks/useAuthGuard';
import { useAuth } from '../../contexts/AuthContext';
import { deleteClient, toggleClientStatus, Client } from '../../firebase/services/clientService';
import { useClients } from '../../hooks/useClients';
import { DataTable, Column } from '../../components/common/DataTable';
import { PageHeader } from '../../components/common/PageHeader';
import { formatDate } from '../../utils/dateFormatter';
import { ClientModal } from '../../components/clients/ClientModal';
import { ClientViewModal } from '../../components/clients/ClientViewModal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { handleError } from '../../utils/errorMessages';

const ClientsPage: React.FC = () => {
  useAuthGuard();
  const _router = useRouter();
  const { currentUser } = useAuth();
  const { enqueueSnackbar } = useSnackbar();
  
  const { data: clients = [], isLoading: loading, error: queryError, refetch } = useClients();
  const error = queryError ? handleError(queryError, 'fetch clients') : null;

  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Active' | 'Archived'>('Active');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [clientToDelete, setClientToDelete] = useState<string | null>(null);

  const filteredClients = useMemo(() => {
    const base = statusFilter === 'all' ? clients : clients.filter(c => {
      const clientStatus = c.status || (c.isActive !== false ? 'Active' : 'Archived');
      return clientStatus === statusFilter;
    });
    if (!searchTerm.trim()) return base;
    const lc = searchTerm.toLowerCase();
    return base.filter(client => (
      client.name.toLowerCase().includes(lc) ||
      (client.email?.toLowerCase().includes(lc) || false) ||
      (client.phone?.toLowerCase().includes(lc) || false) ||
      (client.address?.city?.toLowerCase().includes(lc) || false)
    ));
  }, [searchTerm, clients, statusFilter]);
  
  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(event.target.value);
  };
  
  const handleRefresh = () => {
    refetch();
  };
  
  const handleDeleteClick = (clientId: string) => {
    setClientToDelete(clientId);
    setDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!currentUser || !clientToDelete) return;
    
    try {
      await deleteClient(clientToDelete, currentUser);
      refetch();
      enqueueSnackbar('Client deleted successfully', { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(handleError(err, 'delete client'), { variant: 'error' });
    } finally {
      setDeleteConfirmOpen(false);
      setClientToDelete(null);
    }
  };

  const handleCancelDelete = () => {
    setDeleteConfirmOpen(false);
    setClientToDelete(null);
  };

  const handleToggleStatus = async (clientId: string) => {
    if (!currentUser) return;
    
    try {
      await toggleClientStatus(clientId, currentUser);
      refetch();
      enqueueSnackbar('Client status updated', { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(handleError(err, 'update client status'), { variant: 'error' });
    }
  };

  const handleClientSaveSuccess = (_client: Client) => {
    refetch();
    enqueueSnackbar('Client created successfully', { variant: 'success' });
  };
  
  const handleClientUpdateSuccess = (_client: Client) => {
    refetch();
    enqueueSnackbar('Client updated successfully', { variant: 'success' });
  };

  // Handle edit button click
  const handleEditClient = (client: Client) => {
    setSelectedClient(client);
    setIsEditModalOpen(true);
  };
  
  // Handle view button click
  const handleViewClient = (client: Client) => {
    setSelectedClient(client);
    setIsViewModalOpen(true);
  };
  
  const columns: Column<Client>[] = [
    { id: 'name', label: 'Name', minWidth: 150 },
    { id: 'email', label: 'Email', minWidth: 180 },
    { id: 'phone', label: 'Phone', minWidth: 120 },
    { 
      id: 'address.city', 
      label: 'City', 
      minWidth: 100,
      render: (client) => client.address?.city || '-'
    },
    {
      id: 'status',
      label: 'Status',
      minWidth: 100,
      render: (client) => {
        const currentStatus = client.status || (client.isActive !== false ? 'Active' : 'Archived');
        return (
          <FormControlLabel
            control={
              <Switch
                checked={currentStatus === 'Active'}
                onChange={() => handleToggleStatus(client.id!)}
                size="small"
                color="primary"
              />
            }
            label={currentStatus}
            sx={{ margin: 0 }}
          />
        );
      }
    },
    { 
      id: 'createdAt', 
      label: 'Created', 
      minWidth: 100,
      format: (value) => formatDate(value)
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      minWidth: 120,
      render: (client) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Tooltip title="View Details">
            <IconButton
              onClick={(e) => {
                e.stopPropagation();
                handleViewClient(client);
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
                handleEditClient(client);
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
                handleDeleteClick(client.id!);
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
        title="Clients"
        createButtonLabel="Add Client"
        createButtonAction={() => setIsCreateModalOpen(true)}
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Clients' }
        ]}
        actions={
          <Tooltip title="Refresh">
            <span>
              <IconButton onClick={handleRefresh} disabled={loading}>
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
            placeholder="Search clients by name, email, phone, or city..."
            value={searchTerm}
            onChange={handleSearchChange}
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
          <FormControl size="small" sx={{ minWidth: 130 }}>
            <InputLabel>Status</InputLabel>
            <Select
              value={statusFilter}
              label="Status"
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            >
              <MenuItem value="Active">Active</MenuItem>
              <MenuItem value="Archived">Archived</MenuItem>
              <MenuItem value="all">All</MenuItem>
            </Select>
          </FormControl>
        </Box>
      </Paper>
      
      <DataTable
        data={filteredClients}
        columns={columns}
        isLoading={loading}
        onRowClick={(client) => handleViewClient(client)}
        emptyMessage={error || "No clients found. Add a new client to get started."}
      />

      {/* Create Client Modal */}
      <ClientModal
        open={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSaveSuccess={handleClientSaveSuccess}
        user={currentUser}
      />

      {/* Edit Client Modal */}
      <ClientModal
        open={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSaveSuccess={handleClientUpdateSuccess}
        user={currentUser}
        initialData={selectedClient || undefined}
        editMode={true}
      />

      {/* View Client Modal */}
      <ClientViewModal
        open={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        client={selectedClient}
        onEdit={() => {
          setIsViewModalOpen(false);
          setIsEditModalOpen(true);
        }}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Delete Client"
        message="Are you sure you want to delete this client? This action cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        severity="error"
        onConfirm={handleConfirmDelete}
        onCancel={handleCancelDelete}
      />
    </Box>
  );
};

export default ClientsPage;
