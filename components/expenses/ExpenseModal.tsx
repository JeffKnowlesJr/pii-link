// components/expenses/ExpenseModal.tsx
import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Box,
  Typography,
  Alert,
  CircularProgress,
  Chip,
  IconButton,
  Tooltip,
  Switch,
  FormControlLabel
} from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { addMonths } from 'date-fns';
import {
  AttachFile,
  Delete,
  Download,
  Receipt
} from '@mui/icons-material';
import { User } from 'firebase/auth';
import { Timestamp } from 'firebase/firestore';
import { Expense, addExpense, updateExpense, uploadExpenseReceipt, deleteExpenseReceipt } from '../../firebase/services/expenseService';
import { getClients, Client } from '../../firebase/services/clientService';
import { getActiveProjects, Project } from '../../firebase/services/projectService';
import { FileInfo } from '../../firebase/services/storageService';

interface ExpenseModalProps {
  open: boolean;
  onClose: () => void;
  onSaveSuccess: (expense: Expense) => void;
  user: User | null;
  initialData?: Expense;
  editMode?: boolean;
}

const ExpenseModal: React.FC<ExpenseModalProps> = ({
  open,
  onClose,
  onSaveSuccess,
  user,
  initialData,
  editMode = false
}) => {
  const [formData, setFormData] = useState({
    description: '',
    amount: '',
    date: new Date(),
    category: '',
    projectId: '',
    clientId: '',
    notes: '',
    reimbursable: true,
    currency: 'USD',
    recurring: false,
    recurrenceFrequency: 'annual' as 'monthly' | 'quarterly' | 'annual',
    recurrenceEndDate: null as Date | null
  });

  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [currentReceipt, setCurrentReceipt] = useState<FileInfo | null>(null);

  // Load initial data and reference data
  useEffect(() => {
    if (open) {
      loadReferenceData();
      if (initialData) {
        setFormData({
          description: initialData.description || '',
          amount: initialData.amount?.toString() || '',
          date: initialData.date instanceof Timestamp ? initialData.date.toDate() : new Date(initialData.date),
          category: initialData.category || '',
          projectId: initialData.projectId || '',
          clientId: initialData.clientId || '',
          notes: initialData.notes || '',
          reimbursable: initialData.reimbursable ?? true,
          currency: initialData.currency || 'USD',
          recurring: !!initialData.recurrenceFrequency,
          recurrenceFrequency: initialData.recurrenceFrequency || 'annual',
          recurrenceEndDate: initialData.recurrenceEndDate instanceof Timestamp
            ? initialData.recurrenceEndDate.toDate()
            : null
        });
        setCurrentReceipt(initialData.receipt || null);
      } else {
        resetForm();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialData]);

  const loadReferenceData = async () => {
    if (!user) return;

    try {
      const [clientsData, projectsData] = await Promise.all([
        getClients(user, true),
        getActiveProjects(user)
      ]);
      setClients(clientsData);
      setProjects(projectsData);
    } catch (err) {
      console.error('Error loading reference data:', err);
    }
  };

  const resetForm = () => {
    setFormData({
      description: '',
      amount: '',
      date: new Date(),
      category: '',
      projectId: '',
      clientId: '',
      notes: '',
      reimbursable: true,
      currency: 'USD',
      recurring: false,
      recurrenceFrequency: 'annual',
      recurrenceEndDate: null
    });
    setReceiptFile(null);
    setCurrentReceipt(null);
    setError(null);
  };

  const handleChange = (field: string, value: any) => {
    // Convert empty strings to undefined for Select fields
    const processedValue = (field === 'clientId' || field === 'projectId') && value === '' ? undefined : value;
    setFormData(prev => ({ ...prev, [field]: processedValue }));
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'application/pdf'];
      if (!allowedTypes.includes(file.type)) {
        setError('Please select a valid file type (JPEG, PNG, GIF, or PDF)');
        return;
      }
      
      // Validate file size (5MB limit)
      if (file.size > 5 * 1024 * 1024) {
        setError('File size must be less than 5MB');
        return;
      }

      setReceiptFile(file);
      setError(null);
    }
  };

  const handleRemoveReceipt = async () => {
    if (!user || !initialData?.id) return;

    try {
      setUploadingReceipt(true);
      await deleteExpenseReceipt(initialData.id, user);
      setCurrentReceipt(null);
    } catch (err) {
      console.error('Error removing receipt:', err);
      setError('Failed to remove receipt');
    } finally {
      setUploadingReceipt(false);
    }
  };

  const computeNextDate = (date: Date, frequency: 'monthly' | 'quarterly' | 'annual'): Date => {
    const monthsToAdd = frequency === 'monthly' ? 1 : frequency === 'quarterly' ? 3 : 12;
    return addMonths(date, monthsToAdd);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!formData.description.trim()) {
      setError('Description is required');
      return;
    }

    if (!formData.amount || parseFloat(formData.amount) <= 0) {
      setError('Amount must be greater than 0');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);

      const expenseData = {
        description: formData.description.trim(),
        amount: parseFloat(formData.amount),
        date: Timestamp.fromDate(formData.date),
        category: formData.category?.trim() || undefined,
        projectId: formData.projectId || undefined,
        clientId: formData.clientId || undefined,
        notes: formData.notes?.trim() || undefined,
        reimbursable: formData.reimbursable,
        currency: formData.currency,
        recurrenceFrequency: formData.recurring ? formData.recurrenceFrequency : undefined,
        recurrenceNextDate: formData.recurring
          ? Timestamp.fromDate(computeNextDate(formData.date, formData.recurrenceFrequency))
          : undefined,
        recurrenceEndDate: formData.recurring && formData.recurrenceEndDate
          ? Timestamp.fromDate(formData.recurrenceEndDate)
          : undefined,
      } as Omit<Expense, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;

      let expenseId: string;
      let expense: Expense;

      if (editMode && initialData?.id) {
        // Update existing expense
        await updateExpense(initialData.id, expenseData, user);
        expenseId = initialData.id;
        expense = { ...initialData, ...expenseData };
      } else {
        // Create new expense
        expenseId = await addExpense(expenseData, user);
        expense = {
          id: expenseId,
          userId: user.uid,
          ...expenseData,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now()
        };
      }

      // Upload receipt if a new file was selected
      if (receiptFile) {
        try {
          setUploadingReceipt(true);
          const fileInfo = await uploadExpenseReceipt(expenseId, receiptFile, user);
          expense.receipt = fileInfo;
        } catch (err) {
          console.error('Error uploading receipt:', err);
          setError('Expense saved but failed to upload receipt');
        } finally {
          setUploadingReceipt(false);
        }
      }

      onSaveSuccess(expense);
      onClose();
      resetForm();
    } catch (err) {
      console.error('Error saving expense:', err);
      setError(err instanceof Error ? err.message : 'Failed to save expense');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (!isSubmitting && !uploadingReceipt) {
      onClose();
      resetForm();
    }
  };

  return (
    <Dialog 
      open={open} 
      onClose={handleClose}
      maxWidth="md"
      fullWidth
    >
      <DialogTitle>
        {editMode ? 'Edit Expense' : 'Add New Expense'}
      </DialogTitle>
      
      <form onSubmit={handleSubmit}>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {error && (
              <Alert severity="error" onClose={() => setError(null)}>
                {error}
              </Alert>
            )}

            {/* Basic Information */}
            <Box>
              <Typography variant="h6" gutterBottom>
                Basic Information
              </Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
                <TextField
                  name="description"
                  label="Description"
                  value={formData.description}
                  onChange={(e) => handleChange('description', e.target.value)}
                  required
                  fullWidth
                />
                
                <TextField
                  name="amount"
                  label="Amount"
                  type="number"
                  value={formData.amount}
                  onChange={(e) => handleChange('amount', e.target.value)}
                  required
                  fullWidth
                  inputProps={{ min: 0, step: 0.01 }}
                />
              </Box>
            </Box>

            {/* Date and Category */}
            <Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
                <LocalizationProvider dateAdapter={AdapterDateFns}>
                  <DatePicker
                    label="Date"
                    value={formData.date}
                    onChange={(newValue) => handleChange('date', newValue || new Date())}
                    slotProps={{
                      textField: {
                        fullWidth: true,
                        required: true
                      }
                    }}
                  />
                </LocalizationProvider>

                <TextField
                  name="category"
                  label="Category"
                  value={formData.category}
                  onChange={(e) => handleChange('category', e.target.value)}
                  fullWidth
                  placeholder="e.g., Travel, Supplies, Software"
                />
              </Box>
            </Box>

            {/* Client and Project */}
            <Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
                <FormControl fullWidth>
                  <InputLabel>Client (Optional)</InputLabel>
                  <Select
                    value={formData.clientId || ''}
                    onChange={(e) => handleChange('clientId', e.target.value)}
                    label="Client (Optional)"
                  >
                    <MenuItem value="">None</MenuItem>
                    {clients.map((client) => (
                      <MenuItem key={client.id} value={client.id}>
                        {client.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <FormControl fullWidth>
                  <InputLabel>Project (Optional)</InputLabel>
                  <Select
                    value={formData.projectId || ''}
                    onChange={(e) => handleChange('projectId', e.target.value)}
                    label="Project (Optional)"
                  >
                    <MenuItem value="">None</MenuItem>
                    {projects
                      .filter(project => !formData.clientId || project.clientId === formData.clientId)
                      .map((project) => (
                        <MenuItem key={project.id} value={project.id}>
                          {project.name}
                        </MenuItem>
                      ))}
                  </Select>
                </FormControl>
              </Box>
            </Box>

            {/* Additional Details */}
            <Box>
              <TextField
                name="notes"
                label="Notes"
                value={formData.notes}
                onChange={(e) => handleChange('notes', e.target.value)}
                fullWidth
                multiline
                rows={3}
                placeholder="Additional notes about this expense..."
              />
            </Box>

            {/* Settings */}
            <Box>
              <Typography variant="h6" gutterBottom>
                Settings
              </Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
                <FormControl fullWidth>
                  <InputLabel>Currency</InputLabel>
                  <Select
                    value={formData.currency}
                    onChange={(e) => handleChange('currency', e.target.value)}
                    label="Currency"
                  >
                    <MenuItem value="USD">USD ($)</MenuItem>
                    <MenuItem value="EUR">EUR (€)</MenuItem>
                    <MenuItem value="GBP">GBP (£)</MenuItem>
                    <MenuItem value="CAD">CAD (C$)</MenuItem>
                  </Select>
                </FormControl>

                <FormControl fullWidth>
                  <InputLabel>Reimbursable</InputLabel>
                  <Select
                    value={formData.reimbursable.toString()}
                    onChange={(e) => handleChange('reimbursable', e.target.value === 'true')}
                    label="Reimbursable"
                  >
                    <MenuItem value="true">Yes</MenuItem>
                    <MenuItem value="false">No</MenuItem>
                  </Select>
                </FormControl>
              </Box>
            </Box>

            {/* Recurrence */}
            <Box>
              <Typography variant="h6" gutterBottom>
                Recurrence
              </Typography>
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.recurring}
                    onChange={(e) => handleChange('recurring', e.target.checked)}
                  />
                }
                label="Recurring expense"
              />
              {formData.recurring && (
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2, mt: 2 }}>
                  <FormControl fullWidth>
                    <InputLabel>Frequency</InputLabel>
                    <Select
                      value={formData.recurrenceFrequency}
                      onChange={(e) => handleChange('recurrenceFrequency', e.target.value)}
                      label="Frequency"
                    >
                      <MenuItem value="monthly">Monthly</MenuItem>
                      <MenuItem value="quarterly">Quarterly</MenuItem>
                      <MenuItem value="annual">Annual</MenuItem>
                    </Select>
                  </FormControl>

                  <LocalizationProvider dateAdapter={AdapterDateFns}>
                    <DatePicker
                      label="End date (optional)"
                      value={formData.recurrenceEndDate}
                      onChange={(newValue) => handleChange('recurrenceEndDate', newValue)}
                      slotProps={{
                        textField: { fullWidth: true },
                        field: { clearable: true }
                      }}
                    />
                  </LocalizationProvider>
                </Box>
              )}
            </Box>

            {/* Receipt Upload */}
            <Box>
              <Typography variant="h6" gutterBottom>
                Receipt & Documents
              </Typography>
              
              {/* Current Receipt Display */}
              {currentReceipt && (
                <Box sx={{ mb: 2, p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                    <Receipt color="primary" />
                    <Typography variant="subtitle2">
                      Current Receipt: {currentReceipt.fileName}
                    </Typography>
                  </Box>
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <Chip 
                      label={`${(currentReceipt.sizeBytes / 1024 / 1024).toFixed(2)} MB`}
                      size="small"
                      variant="outlined"
                    />
                    <Chip 
                      label={currentReceipt.contentType}
                      size="small"
                      variant="outlined"
                    />
                    <Tooltip title="Download">
                      <IconButton 
                        size="small"
                        onClick={() => window.open(currentReceipt.downloadUrl, '_blank')}
                      >
                        <Download />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Remove">
                      <IconButton 
                        size="small"
                        onClick={handleRemoveReceipt}
                        disabled={uploadingReceipt}
                      >
                        <Delete />
                      </IconButton>
                    </Tooltip>
                  </Box>
                </Box>
              )}

              {/* File Upload */}
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Button
                  variant="outlined"
                  component="label"
                  startIcon={<AttachFile />}
                  disabled={isSubmitting || uploadingReceipt}
                >
                  {currentReceipt ? 'Replace Receipt' : 'Upload Receipt'}
                  <input
                    type="file"
                    hidden
                    accept="image/*,.pdf"
                    onChange={handleFileChange}
                  />
                </Button>
                
                {receiptFile && (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Chip 
                      label={receiptFile.name}
                      onDelete={() => setReceiptFile(null)}
                      color="primary"
                    />
                    <Typography variant="caption" color="text.secondary">
                      ({(receiptFile.size / 1024 / 1024).toFixed(2)} MB)
                    </Typography>
                  </Box>
                )}
              </Box>
              
              <Typography variant="caption" color="text.secondary">
                Supported formats: JPEG, PNG, GIF, PDF (max 5MB)
              </Typography>
            </Box>
          </Box>
        </DialogContent>
        
        <DialogActions>
          <Button 
            onClick={handleClose}
            disabled={isSubmitting || uploadingReceipt}
          >
            Cancel
          </Button>
          <Button 
            type="submit"
            variant="contained"
            disabled={isSubmitting || uploadingReceipt}
            startIcon={isSubmitting ? <CircularProgress size={16} /> : undefined}
          >
            {isSubmitting ? 'Saving...' : (editMode ? 'Update Expense' : 'Add Expense')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};

export default ExpenseModal; 