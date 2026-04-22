import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuthGuard } from '../../../hooks/useAuthGuard';
import { useAuth } from '../../../contexts/AuthContext';
import { getExpenseById, deleteExpense, Expense } from '../../../firebase/services/expenseService';
import { getProjectById } from '../../../firebase/services/projectService';
import { getClientById } from '../../../firebase/services/clientService';
import { Timestamp } from 'firebase/firestore';
import {
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Typography,
  Alert,
  Divider,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import PageLayout from '../../../components/common/PageLayout';
import { formatCurrency } from '../../../utils/currencyFormatter';

const ExpenseDetailsPage = () => {
  useAuthGuard();
  const { currentUser, loading: authLoading } = useAuth();
  const router = useRouter();
  const { id } = router.query;

  const [expense, setExpense] = useState<Expense | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [linkedProjectName, setLinkedProjectName] = useState<string | null>(null);
  const [linkedClientName, setLinkedClientName] = useState<string | null>(null);

  useEffect(() => {
    const fetchExpense = async () => {
      if (!id || !currentUser) {
        setLoading(false);
        return;
      }
      try {
        setError(null);
        setLoading(true);
        const expenseId = Array.isArray(id) ? id[0] : id;
        const expenseData = await getExpenseById(expenseId, currentUser);
        setExpense(expenseData);

        if (expenseData) {
          if (expenseData.projectId) {
            try {
              const project = await getProjectById(expenseData.projectId, currentUser);
              setLinkedProjectName(project?.name ?? null);
            } catch {
              setLinkedProjectName(null);
            }
          }
          if (expenseData.clientId) {
            try {
              const client = await getClientById(expenseData.clientId, currentUser);
              setLinkedClientName(client?.name ?? null);
            } catch {
              setLinkedClientName(null);
            }
          }
        } else {
          setError('Expense not found or you do not have permission.');
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to fetch expense details.');
      } finally {
        setLoading(false);
      }
    };

    if (!authLoading) fetchExpense();
  }, [id, currentUser, authLoading]);

  const handleDelete = async () => {
    if (!expense || !currentUser) return;
    setIsDeleting(true);
    setError(null);
    try {
      await deleteExpense(expense.id!, currentUser);
      router.push('/expenses');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete expense.');
      setIsDeleting(false);
    }
    setDeleteDialogOpen(false);
  };

  const expenseId = Array.isArray(id) ? id[0] : id;

  const formatDate = (date: Timestamp | null | undefined): string => {
    if (!date) return 'N/A';
    if (date instanceof Timestamp) return date.toDate().toLocaleDateString();
    return 'N/A';
  };

  if (authLoading || loading) {
    return (
      <PageLayout title="Expense Details">
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      </PageLayout>
    );
  }

  if (error && !expense) {
    return (
      <PageLayout title="Expense Details">
        <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>
        <Button component={Link} href="/expenses" startIcon={<ArrowBackIcon />}>
          Back to Expenses
        </Button>
      </PageLayout>
    );
  }

  if (!expense) {
    return (
      <PageLayout title="Expense Details">
        <Alert severity="warning">Expense not found.</Alert>
      </PageLayout>
    );
  }

  return (
    <PageLayout
      title={expense.description}
      subtitle={`Expense · ${formatDate(expense.date)}`}
      action={
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<EditIcon />}
            component={Link}
            href={`/expenses/${expenseId}/edit`}
          >
            Edit
          </Button>
          <Button
            variant="outlined"
            color="error"
            startIcon={<DeleteIcon />}
            onClick={() => setDeleteDialogOpen(true)}
            disabled={isDeleting}
          >
            Delete
          </Button>
        </Box>
      }
    >
      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3, mb: 3 }}>
        {/* Main details */}
        <Card>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>Details</Typography>
            <Divider sx={{ mb: 2 }} />
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="body2" color="text.secondary">Amount</Typography>
                <Typography variant="h5" fontWeight="bold" color="primary.main">
                  {formatCurrency(expense.amount)}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">Date</Typography>
                <Typography variant="body1">{formatDate(expense.date)}</Typography>
              </Box>
              {expense.category && (
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography variant="body2" color="text.secondary">Category</Typography>
                  <Chip label={expense.category} size="small" variant="outlined" />
                </Box>
              )}
              {linkedClientName && (
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Client</Typography>
                  <Typography variant="body1">{linkedClientName}</Typography>
                </Box>
              )}
              {linkedProjectName && (
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Project</Typography>
                  <Typography variant="body1">{linkedProjectName}</Typography>
                </Box>
              )}
            </Box>
          </CardContent>
        </Card>

        {/* Notes */}
        {expense.notes && (
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>Notes</Typography>
              <Divider sx={{ mb: 2 }} />
              <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap' }}>
                {expense.notes}
              </Typography>
            </CardContent>
          </Card>
        )}
      </Box>

      <Button component={Link} href="/expenses" startIcon={<ArrowBackIcon />} variant="text">
        Back to Expenses
      </Button>

      {/* Delete confirmation dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete Expense</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to delete &ldquo;{expense.description}&rdquo;? This action cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleDelete} color="error" disabled={isDeleting}>
            {isDeleting ? <CircularProgress size={20} /> : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>
    </PageLayout>
  );
};

export default ExpenseDetailsPage;
