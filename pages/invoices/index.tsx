import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import {
  Box,
  Paper,
  TextField,
  InputAdornment,
  IconButton,
  Tooltip,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import VisibilityIcon from '@mui/icons-material/Visibility';

import { useAuthGuard } from '../../hooks/useAuthGuard';
import { useInvoices, useDeleteInvoice } from '../../hooks/useInvoices';
import { useClients } from '../../hooks/useClients';
import { Invoice } from '../../types/invoice';
import { DataTable, Column } from '../../components/common/DataTable';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { formatDate } from '../../utils/dateFormatter';
import { formatCurrency } from '../../utils/currencyFormatter';
import InvoiceModal from '../../components/invoices/InvoiceModal';

interface EnhancedInvoice extends Invoice {
  clientName?: string;
}

const InvoicesPage: React.FC = () => {
  useAuthGuard();
  const router = useRouter();

  const [searchTerm, setSearchTerm] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

  const { data: invoices = [], isLoading: invoicesLoading, error: invoicesError, refetch } = useInvoices();
  const { data: clients = [], isLoading: clientsLoading } = useClients(false);
  const deleteInvoice = useDeleteInvoice();

  const loading = invoicesLoading || clientsLoading;

  const clientsMap = useMemo(() => {
    const map: Record<string, string> = {};
    clients.forEach(c => { if (c.id) map[c.id] = c.name; });
    return map;
  }, [clients]);

  const enhanced: EnhancedInvoice[] = useMemo(() =>
    invoices.map(inv => ({
      ...inv,
      clientName: inv.clientId ? clientsMap[inv.clientId] : undefined,
    })),
  [invoices, clientsMap]);

  const filtered = useMemo(() => {
    if (!searchTerm.trim()) return enhanced;
    const lc = searchTerm.toLowerCase();
    return enhanced.filter(inv =>
      inv.invoiceNumber.toLowerCase().includes(lc) ||
      (inv.clientName?.toLowerCase().includes(lc) ?? false) ||
      inv.status.toLowerCase().includes(lc)
    );
  }, [enhanced, searchTerm]);

  const handleDelete = (id: string) => {
    if (!window.confirm('Delete this invoice? This cannot be undone.')) return;
    deleteInvoice.mutate(id);
  };

  const handleEdit = (inv: Invoice) => {
    setSelectedInvoice(inv);
    setIsEditModalOpen(true);
  };

  const columns: Column<EnhancedInvoice>[] = [
    { id: 'invoiceNumber', label: 'Invoice #', minWidth: 130 },
    {
      id: 'clientName',
      label: 'Client',
      minWidth: 160,
      render: (inv) => inv.clientName ?? '—',
    },
    {
      id: 'status',
      label: 'Status',
      minWidth: 110,
      render: (inv) => <StatusBadge status={inv.status} type="invoice" />,
    },
    {
      id: 'issueDate',
      label: 'Issue Date',
      minWidth: 110,
      render: (inv) => formatDate(inv.issueDate),
    },
    {
      id: 'dueDate',
      label: 'Due Date',
      minWidth: 110,
      render: (inv) => formatDate(inv.dueDate),
    },
    {
      id: 'total',
      label: 'Total',
      minWidth: 100,
      render: (inv) => formatCurrency(inv.total),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      minWidth: 130,
      render: (inv) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Tooltip title="View">
            <IconButton size="small" onClick={(e) => { e.stopPropagation(); router.push(`/invoices/${inv.id}`); }}>
              <VisibilityIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Edit">
            <IconButton size="small" onClick={(e) => { e.stopPropagation(); handleEdit(inv); }}>
              <EditIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Delete">
            <IconButton size="small" color="error" onClick={(e) => { e.stopPropagation(); handleDelete(inv.id!); }}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      ),
    },
  ];

  return (
    <Box>
      <PageHeader
        title="Invoices"
        createButtonLabel="New Invoice"
        createButtonAction={() => setIsCreateModalOpen(true)}
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Invoices' },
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
        <TextField
          fullWidth
          placeholder="Search by invoice number, client, or status..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon />
              </InputAdornment>
            ),
          }}
          variant="outlined"
          size="small"
        />
      </Paper>

      <DataTable
        data={filtered}
        columns={columns}
        isLoading={loading}
        onRowClick={(inv) => router.push(`/invoices/${inv.id}`)}
        emptyMessage={invoicesError?.message ?? 'No invoices yet. Create your first invoice to get started.'}
      />

      <InvoiceModal
        open={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSaveSuccess={() => { setIsCreateModalOpen(false); refetch(); }}
      />

      <InvoiceModal
        open={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSaveSuccess={() => { setIsEditModalOpen(false); refetch(); }}
        initialData={selectedInvoice ?? undefined}
        editMode
      />
    </Box>
  );
};

export default InvoicesPage;
