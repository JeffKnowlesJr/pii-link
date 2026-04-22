import React, { useEffect, useMemo, useState } from 'react';
import { Box, Paper, InputAdornment, TextField, IconButton, Tooltip, Button, CircularProgress, Alert, Chip } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import VisibilityIcon from '@mui/icons-material/Visibility';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ReceiptIcon from '@mui/icons-material/Receipt';
import { Timestamp } from 'firebase/firestore';

import { useAuthGuard } from '../../hooks/useAuthGuard';
import { useAuth } from '../../contexts/AuthContext';
import { getExpenses, deleteExpense, Expense } from '../../firebase/services/expenseService';
import { QueryDocumentSnapshot, DocumentData } from 'firebase/firestore';
import { Client } from '../../firebase/services/clientService';
import { Project } from '../../firebase/services/projectService';
import { useClients } from '../../hooks/useClients';
import { useProjects } from '../../hooks/useProjects';
import { EXPENSES_KEY } from '../../hooks/useExpenses';
import { useQueryClient } from '@tanstack/react-query';
import { DataTable, Column } from '../../components/common/DataTable';
import { PageHeader } from '../../components/common/PageHeader';
import { formatDate } from '../../utils/dateFormatter';
import { formatCurrency } from '../../utils/currencyFormatter';
import ExpenseModal from '../../components/expenses/ExpenseModal';
import ExpenseViewModal from '../../components/expenses/ExpenseViewModal';

// Enhanced expense type with additional UI-specific fields
interface EnhancedExpense extends Expense {
  clientName?: string;
  projectName?: string;
  // Fields that will be added in future development but aren't in the current model
  reimbursed?: boolean;
}

// Sample data extensions - in a real app, these would be properly modeled in the database
const enhanceExpenseData = (expense: Expense): EnhancedExpense => {
  return {
    ...expense,
    // Default values for fields not in the current model
    reimbursed: Math.random() > 0.7,  // Randomly assign for demo
  };
};

const ExpensesPage: React.FC = () => {
  useAuthGuard();
  const { currentUser } = useAuth();
  const queryClient = useQueryClient();

  const { data: clientsData = [] } = useClients();
  const { data: projectsData = [] } = useProjects();

  const clientsMap = useMemo<Record<string, Client>>(() => {
    const map: Record<string, Client> = {};
    clientsData.forEach(c => { if (c.id) map[c.id] = c; });
    return map;
  }, [clientsData]);

  const projectsMap = useMemo<Record<string, Project>>(() => {
    const map: Record<string, Project> = {};
    projectsData.forEach(p => { if (p.id) map[p.id] = p; });
    return map;
  }, [projectsData]);

  const [rawExpenses, setRawExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [duplicateInitialData, setDuplicateInitialData] = useState<Expense | undefined>(undefined);
  const [lastDocCursor, setLastDocCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [renewalBannerDismissed, setRenewalBannerDismissed] = useState(false);

  const fetchExpenses = async () => {
    if (!currentUser) return;
    try {
      setLoading(true);
      setError(null);
      const result = await getExpenses(currentUser);
      setRawExpenses(result.data);
      setLastDocCursor(result.lastDoc);
      setHasMore(result.hasMore);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load expenses';
      if (process.env.NODE_ENV !== 'production') {
        console.error('Error fetching expenses:', err);
      }
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpenses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  const expenses = useMemo<EnhancedExpense[]>(() => {
    return rawExpenses.map(expense => ({
      ...enhanceExpenseData(expense),
      clientName: expense.clientId ? clientsMap[expense.clientId]?.name : undefined,
      projectName: expense.projectId ? projectsMap[expense.projectId]?.name : undefined,
    }));
  }, [rawExpenses, clientsMap, projectsMap]);

  const filteredExpenses = useMemo(() => {
    if (searchTerm.trim() === '') return expenses;
    const lc = searchTerm.toLowerCase();
    return expenses.filter(expense =>
      expense.description.toLowerCase().includes(lc) ||
      expense.category?.toLowerCase().includes(lc) ||
      (expense.clientName?.toLowerCase().includes(lc) || false) ||
      (expense.projectName?.toLowerCase().includes(lc) || false)
    );
  }, [searchTerm, expenses]);

  const upcomingRenewalsCount = useMemo(() => {
    const now = new Date();
    const thirtyDaysOut = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    return rawExpenses.filter(e => {
      if (!e.recurrenceNextDate) return false;
      const nextDate = e.recurrenceNextDate instanceof Timestamp
        ? e.recurrenceNextDate.toDate()
        : e.recurrenceNextDate;
      return nextDate <= thirtyDaysOut;
    }).length;
  }, [rawExpenses]);

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(event.target.value);
  };

  const handleLoadMore = async () => {
    if (!currentUser || !hasMore || !lastDocCursor) return;
    setLoadingMore(true);
    try {
      const result = await getExpenses(currentUser, { lastDoc: lastDocCursor });
      setRawExpenses(prev => [...prev, ...result.data]);
      setLastDocCursor(result.lastDoc);
      setHasMore(result.hasMore);
    } catch (err) {
      if (process.env.NODE_ENV !== 'production') {
        console.error('Error loading more expenses:', err);
      }
    } finally {
      setLoadingMore(false);
    }
  };

  const handleRefresh = () => {
    fetchExpenses();
  };

  const handleDeleteExpense = async (expenseId: string) => {
    if (!currentUser || !window.confirm('Are you sure you want to delete this expense?')) return;

    try {
      await deleteExpense(expenseId, currentUser);
      setRawExpenses(prev => prev.filter(expense => expense.id !== expenseId));
      queryClient.invalidateQueries({ queryKey: [EXPENSES_KEY] });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to delete expense';
      if (process.env.NODE_ENV !== 'production') {
        console.error('Error deleting expense:', err);
      }
      alert(errorMessage);
    }
  };

  const handleToggleReimbursed = async (expenseId: string, currentStatus: boolean) => {
    if (!currentUser) return;
    setRawExpenses(prev => prev.map(expense =>
      expense.id === expenseId
        ? { ...expense, reimbursed: !currentStatus } as Expense
        : expense
    ));
  };

  const handleAddExpense = () => {
    setIsModalOpen(true);
  };

  const handleEditExpense = (expense: Expense) => {
    setSelectedExpense(expense);
    setIsEditModalOpen(true);
  };

  const handleViewExpense = (expense: Expense) => {
    setSelectedExpense(expense);
    setIsViewModalOpen(true);
  };

  const handleDuplicateExpense = (expense: Expense) => {
    const dup: Expense = { ...expense };
    delete dup.id;
    if (expense.recurrenceNextDate) {
      dup.date = expense.recurrenceNextDate;
    }
    setDuplicateInitialData(dup);
    setIsModalOpen(true);
  };

  const handleSaveExpense = (_expense: Expense) => {
    fetchExpenses();
    queryClient.invalidateQueries({ queryKey: [EXPENSES_KEY] });
    setSelectedExpense(null);
    setDuplicateInitialData(undefined);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setIsEditModalOpen(false);
    setIsViewModalOpen(false);
    setSelectedExpense(null);
    setDuplicateInitialData(undefined);
  };
  
  const columns: Column<EnhancedExpense>[] = [
    { 
      id: 'date', 
      label: 'Date', 
      minWidth: 100,
      render: (expense) => formatDate(expense.date instanceof Timestamp ? expense.date.toDate() : expense.date)
    },
    { 
      id: 'description', 
      label: 'Description', 
      minWidth: 200 
    },
    { 
      id: 'category', 
      label: 'Category', 
      minWidth: 120 
    },
    { 
      id: 'amount', 
      label: 'Amount', 
      minWidth: 100,
      align: 'right',
      render: (expense) => formatCurrency(expense.amount, expense.currency || 'USD')
    },
    { 
      id: 'reimbursable', 
      label: 'Reimbursable', 
      minWidth: 100,
      render: (expense) => expense.reimbursable ? 'Yes' : 'No'
    },
    { 
      id: 'reimbursed', 
      label: 'Reimbursed', 
      minWidth: 100,
      render: (expense) => {
        if (!expense.reimbursable) return '—';
        return expense.reimbursed ? 'Yes' : 'No';
      }
    },
    {
      id: 'recurrence',
      label: 'Recurrence',
      minWidth: 100,
      render: (expense) => {
        if (!expense.recurrenceFrequency) return '—';
        const label = expense.recurrenceFrequency.charAt(0).toUpperCase() + expense.recurrenceFrequency.slice(1);
        return <Chip label={label} size="small" variant="outlined" />;
      }
    },
    {
      id: 'project',
      label: 'Project',
      minWidth: 150,
      render: (expense) => expense.projectName || '—'
    },
    {
      id: 'receipt',
      label: 'Receipt',
      minWidth: 100,
      render: (expense) => expense.receipt ? (
        <Tooltip title="View Receipt">
          <IconButton
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              window.open(expense.receipt!.downloadUrl, '_blank');
            }}
          >
            <ReceiptIcon color="primary" fontSize="small" />
          </IconButton>
        </Tooltip>
      ) : '—'
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      minWidth: 180,
      render: (expense) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Tooltip title="View Details">
            <IconButton
              onClick={(e) => {
                e.stopPropagation();
                handleViewExpense(expense);
              }}
              size="small"
            >
              <VisibilityIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          
          {expense.reimbursable && (
            <Tooltip title={expense.reimbursed ? "Mark as Not Reimbursed" : "Mark as Reimbursed"}>
              <IconButton
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleReimbursed(expense.id!, expense.reimbursed || false);
                }}
                size="small"
                color={expense.reimbursed ? "default" : "success"}
              >
                <CheckCircleIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          
          <Tooltip title="Edit">
            <IconButton
              onClick={(e) => {
                e.stopPropagation();
                handleEditExpense(expense);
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
                handleDeleteExpense(expense.id!);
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
        title="Expenses"
        createButtonLabel="Add Expense"
        createButtonAction={handleAddExpense}
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Expenses' }
        ]}
        actions={
          <Tooltip title="Refresh">
            <IconButton onClick={handleRefresh} disabled={loading}>
              <RefreshIcon />
            </IconButton>
          </Tooltip>
        }
      />
      
      <Paper sx={{ p: 2, mb: 2 }}>
        <TextField
          fullWidth
          placeholder="Search expenses by description, category, project, or client..."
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
      </Paper>
      
      {upcomingRenewalsCount > 0 && !renewalBannerDismissed && (
        <Alert
          severity="info"
          sx={{ mb: 2 }}
          onClose={() => setRenewalBannerDismissed(true)}
        >
          {upcomingRenewalsCount} recurring expense{upcomingRenewalsCount === 1 ? '' : 's'} {upcomingRenewalsCount === 1 ? 'has a' : 'have'} renewal due within the next 30 days.
        </Alert>
      )}

      <DataTable
        data={filteredExpenses}
        columns={columns}
        isLoading={loading}
        onRowClick={(expense) => handleViewExpense(expense)}
        emptyMessage={error || "No expenses found. Add a new expense to get started."}
      />
      {hasMore && !searchTerm && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
          <Button
            variant="outlined"
            onClick={handleLoadMore}
            disabled={loadingMore}
            startIcon={loadingMore ? <CircularProgress size={16} /> : undefined}
          >
            {loadingMore ? 'Loading...' : 'Load More'}
          </Button>
        </Box>
      )}

      {/* Add / Duplicate Expense Modal */}
      <ExpenseModal
        open={isModalOpen}
        onClose={handleCloseModal}
        onSaveSuccess={handleSaveExpense}
        user={currentUser}
        initialData={duplicateInitialData}
      />

      {/* Edit Expense Modal */}
      <ExpenseModal
        open={isEditModalOpen}
        onClose={handleCloseModal}
        onSaveSuccess={handleSaveExpense}
        user={currentUser}
        initialData={selectedExpense || undefined}
        editMode={true}
      />

      {/* View Expense Modal */}
      <ExpenseViewModal
        open={isViewModalOpen}
        onClose={handleCloseModal}
        expense={selectedExpense}
        onEdit={handleEditExpense}
        onDelete={handleDeleteExpense}
        onDuplicate={handleDuplicateExpense}
      />
    </Box>
  );
};

export default ExpensesPage;
