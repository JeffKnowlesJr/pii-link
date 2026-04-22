import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuthGuard } from '../../../hooks/useAuthGuard';
import { useAuth } from '../../../contexts/AuthContext';
import { getExpenseById, updateExpense, Expense } from '../../../firebase/services/expenseService';
import { getProjects, Project } from '../../../firebase/services/projectService';
import { getClients, Client } from '../../../firebase/services/clientService';
import { Timestamp } from 'firebase/firestore';
import {
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Typography,
  Alert,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  InputAdornment,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SaveIcon from '@mui/icons-material/Save';
import PageLayout from '../../../components/common/PageLayout';

type ExpenseFormData = Partial<Omit<Expense, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'date'> & { date?: string }>;

const EditExpensePage = () => {
  useAuthGuard();
  const { currentUser, loading: authLoading } = useAuth();
  const router = useRouter();
  const { id } = router.query;

  const [expense, setExpense] = useState<Expense | null>(null);
  const [formData, setFormData] = useState<ExpenseFormData>({});
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const fetchExpenseAndData = async () => {
      if (!id || !currentUser) {
        setLoading(false);
        setDataLoading(false);
        return;
      }
      try {
        setError(null);
        setLoading(true);
        setDataLoading(true);
        const expenseId = Array.isArray(id) ? id[0] : id;
        const [expenseData, projectList, clientList] = await Promise.all([
          getExpenseById(expenseId, currentUser),
          getProjects(currentUser),
          getClients(currentUser),
        ]);

        if (expenseData) {
          setExpense(expenseData);
          const dateStr = expenseData.date instanceof Timestamp
            ? expenseData.date.toDate().toISOString().split('T')[0]
            : '';
          setFormData({
            description: expenseData.description,
            amount: expenseData.amount,
            date: dateStr,
            category: expenseData.category,
            projectId: expenseData.projectId,
            clientId: expenseData.clientId,
            notes: expenseData.notes,
          });
        } else {
          setError('Expense not found or you do not have permission.');
        }
        setProjects(projectList);
        setClients(clientList);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load expense.');
      } finally {
        setLoading(false);
        setDataLoading(false);
      }
    };

    if (!authLoading) fetchExpenseAndData();
  }, [id, currentUser, authLoading]);

  const handleInputChange = (name: string, value: string | number) => {
    if (name === 'amount') {
      setFormData(prev => ({ ...prev, [name]: parseFloat(String(value)) || 0 }));
    } else if (name === 'projectId' || name === 'clientId') {
      setFormData(prev => ({ ...prev, [name]: value || undefined }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSaving(true);

    if (!expense || !currentUser) {
      setError('Expense data not loaded or user not authenticated.');
      setIsSaving(false);
      return;
    }

    const expenseId = Array.isArray(id) ? id[0] : id;
    if (!expenseId) {
      setError('Invalid expense ID.');
      setIsSaving(false);
      return;
    }

    try {
      const dataToUpdate: Partial<Omit<Expense, 'id' | 'userId' | 'createdAt' | 'updatedAt'>> = {
        ...formData,
        date: formData.date ? Timestamp.fromDate(new Date(formData.date)) : undefined,
        amount: typeof formData.amount === 'number' ? formData.amount : Number(formData.amount) || 0,
      };
      await updateExpense(expenseId, dataToUpdate, currentUser);
      setSuccess(true);
      setTimeout(() => router.push(`/expenses/${expenseId}`), 1200);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update expense. Please try again.');
      setIsSaving(false);
    }
  };

  const expenseId = Array.isArray(id) ? id[0] : id;

  if (authLoading || loading || dataLoading) {
    return (
      <PageLayout title="Edit Expense">
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      </PageLayout>
    );
  }

  if (error && !expense) {
    return (
      <PageLayout title="Edit Expense">
        <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>
        <Button component={Link} href="/expenses" startIcon={<ArrowBackIcon />}>
          Back to Expenses
        </Button>
      </PageLayout>
    );
  }

  if (!expense) {
    return (
      <PageLayout title="Edit Expense">
        <Alert severity="warning">Expense not found.</Alert>
      </PageLayout>
    );
  }

  return (
    <PageLayout
      title={`Edit: ${expense.description}`}
      subtitle="Update the expense details below"
      action={
        <Button
          component={Link}
          href={`/expenses/${expenseId}`}
          startIcon={<ArrowBackIcon />}
          variant="outlined"
        >
          Cancel
        </Button>
      }
    >
      {error && <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 3 }}>Expense updated successfully! Redirecting...</Alert>}

      <Box component="form" onSubmit={handleSubmit}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3, mb: 3 }}>

          {/* Core details */}
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>Details</Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, mt: 2 }}>
                <TextField
                  fullWidth
                  required
                  label="Description"
                  value={formData.description ?? ''}
                  onChange={(e) => handleInputChange('description', e.target.value)}
                />
                <TextField
                  fullWidth
                  required
                  label="Amount"
                  type="number"
                  inputProps={{ min: 0, step: 0.01 }}
                  value={formData.amount ?? ''}
                  onChange={(e) => handleInputChange('amount', e.target.value)}
                  InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }}
                />
                <TextField
                  fullWidth
                  required
                  label="Date"
                  type="date"
                  value={formData.date ?? ''}
                  onChange={(e) => handleInputChange('date', e.target.value)}
                  InputLabelProps={{ shrink: true }}
                />
                <TextField
                  fullWidth
                  label="Category"
                  value={formData.category ?? ''}
                  onChange={(e) => handleInputChange('category', e.target.value)}
                />
              </Box>
            </CardContent>
          </Card>

          {/* Associations + Notes */}
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>Associations & Notes</Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, mt: 2 }}>
                <FormControl fullWidth>
                  <InputLabel>Link to Client</InputLabel>
                  <Select
                    value={formData.clientId ?? ''}
                    onChange={(e) => handleInputChange('clientId', e.target.value)}
                    label="Link to Client"
                  >
                    <MenuItem value="">— None —</MenuItem>
                    {clients.map(client => (
                      <MenuItem key={client.id} value={client.id}>{client.name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControl fullWidth>
                  <InputLabel>Link to Project</InputLabel>
                  <Select
                    value={formData.projectId ?? ''}
                    onChange={(e) => handleInputChange('projectId', e.target.value)}
                    label="Link to Project"
                  >
                    <MenuItem value="">— None —</MenuItem>
                    {projects.map(project => (
                      <MenuItem key={project.id} value={project.id}>{project.name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <TextField
                  fullWidth
                  label="Notes"
                  multiline
                  rows={4}
                  value={formData.notes ?? ''}
                  onChange={(e) => handleInputChange('notes', e.target.value)}
                />
              </Box>
            </CardContent>
          </Card>
        </Box>

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
          <Button
            component={Link}
            href={`/expenses/${expenseId}`}
            variant="outlined"
            startIcon={<ArrowBackIcon />}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={isSaving}
            startIcon={isSaving ? <CircularProgress size={18} /> : <SaveIcon />}
          >
            {isSaving ? 'Saving...' : 'Save Changes'}
          </Button>
        </Box>
      </Box>
    </PageLayout>
  );
};

export default EditExpensePage;
