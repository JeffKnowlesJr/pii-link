import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { useAuthGuard } from '../../hooks/useAuthGuard';
import { useAuth } from '../../contexts/AuthContext';
import { addExpense, Expense } from '../../firebase/services/expenseService'; 
import { getProjects, Project } from '../../firebase/services/projectService'; 
import { getClients, Client } from '../../firebase/services/clientService';
import { Timestamp } from 'firebase/firestore';
import { 
  Typography, 
  TextField, 
  Box, 
  Paper, 
  Button, 
  Divider,
  Alert,
  CircularProgress,
  MenuItem,
  FormControlLabel,
  Checkbox,
  Select,
  InputLabel,
  FormControl
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import PageLayout from '../../components/common/PageLayout';

// Define the form data type, excluding the fields managed by the backend
type ExpenseFormData = Omit<Expense, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'date'> & { date: string; }; // Date handled as string input initially

/**
 * New Expense Page Component
 * 
 * Allows users to create a new expense with various details.
 * 
 * @returns {JSX.Element} The new expense form
 */
export default function NewExpensePage() {
  useAuthGuard(); // Ensure user is logged in
  const { currentUser, loading: authLoading } = useAuth(); // Added authLoading
  const router = useRouter();

  const [formData, setFormData] = useState<ExpenseFormData>({
    description: '',
    amount: 0,
    date: new Date().toISOString().split('T')[0], // Default to today's date in YYYY-MM-DD format
    category: '',
    projectId: '',
    clientId: '',
    notes: '',
    reimbursable: false, // Default to not reimbursable
    currency: 'USD', // Default currency
  });

  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(false); // This is for form submission loading
  const [dataLoading, setDataLoading] = useState(true); // This is for fetching projects/clients
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Fetch projects and clients to link expenses
  useEffect(() => {
      const fetchData = async () => {
          if (!currentUser) return;
          try {
              setDataLoading(true);
              const userProjects = await getProjects(currentUser);
              const userClients = await getClients(currentUser, true); // Only get active clients
              setProjects(userProjects);
              setClients(userClients);
          } catch (err: any) {
              console.error("Error fetching projects/clients:", err);
              // Decide how to handle this error - maybe allow adding expense without linking?
          } finally {
              setDataLoading(false);
          }
      };
      if (currentUser && !authLoading) { // Ensure auth is resolved before fetching
          fetchData();
      }
  }, [currentUser, authLoading]);

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type, checked } = event.target as HTMLInputElement;

    // Handle checkboxes
    if (type === 'checkbox') {
      setFormData({ ...formData, [name]: checked });
    } 
    // Handle amount input to ensure it's a number
    else if (name === 'amount') {
      setFormData({ ...formData, [name]: parseFloat(value) || 0 }); // Convert to float
    } else {
      setFormData({ ...formData, [name]: value });
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true); // Form submission loading

    if (!currentUser) {
      setError('You must be logged in to add an expense.');
      setLoading(false);
      return;
    }
    if (!formData.description || !formData.amount || !formData.date) {
        setError('Description, Amount, and Date are required.');
        setLoading(false);
        return;
    }

    try {
       // Convert date string to Firebase Timestamp
      const expenseDataToAdd = {
          ...formData,
          amount: Number(formData.amount), // Ensure amount is a number
          date: Timestamp.fromDate(new Date(formData.date)), // Convert date string to Timestamp
          // Only include projectId and clientId if they are not empty strings
          projectId: formData.projectId || undefined,
          clientId: formData.clientId || undefined,
      };

      const expenseId = await addExpense(expenseDataToAdd, currentUser);
      setSuccess('Expense added successfully!');
      setFormData({
        description: '',
        amount: 0,
        date: new Date().toISOString().split('T')[0],
        category: '',
        projectId: '',
        clientId: '',
        notes: '',
        reimbursable: false,
        currency: 'USD',
      }); // Clear form
      
      // Redirect after a brief delay to show success message
      setTimeout(() => {
        router.push(`/expenses/${expenseId}`);
      }, 1000);
    } catch (err: any) {
      console.error("Error adding expense:", err);
      setError(err.message || 'Failed to add expense. Please try again.');
    } finally {
      setLoading(false); // Form submission loading
    }
  };

  const backButton = (
    <Button
      component={Link}
      href="/expenses"
      startIcon={<ArrowBackIcon />}
      variant="outlined"
      size="small"
    >
      Back to Expenses
    </Button>
  );

  // Show loading state while auth is resolving, data is fetching, or user is not available
  if (authLoading || dataLoading || (!currentUser && !authLoading)) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <PageLayout title="Add New Expense" action={backButton}>
      <Paper 
        elevation={0} 
        variant="outlined" 
        sx={{ p: 3, borderRadius: 2, width: '100%', maxWidth: '100%' }}
      >
        {error && (
          <Alert severity="error" sx={{ mb: 3 }}>
            {error}
          </Alert>
        )}
        
        {success && (
          <Alert severity="success" sx={{ mb: 3 }}>
            {success}
          </Alert>
        )}
        
        <form onSubmit={handleSubmit}>
          {/* Basic Information */}
          <Box sx={{ mb: 3 }}>
            <Typography variant="h6" gutterBottom>
              Basic Information
            </Typography>
            <Divider sx={{ mb: 3 }} />
            
            <Box sx={{ 
              display: 'flex', 
              flexWrap: 'wrap', 
              gap: 2,
              mb: 2 
            }}>
              <Box sx={{ flexBasis: { xs: '100%', md: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                <TextField
                  fullWidth
                  required
                  id="description"
                  name="description"
                  label="Description"
                  value={formData.description}
                  onChange={handleInputChange}
                  variant="outlined"
                />
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                <TextField
                  fullWidth
                  required
                  id="amount"
                  name="amount"
                  label="Amount"
                  type="number"
                  inputProps={{ step: "0.01" }}
                  value={formData.amount}
                  onChange={handleInputChange}
                  variant="outlined"
                />
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: 'calc(33% - 8px)' }, flexGrow: 1 }}>
                <TextField
                  fullWidth
                  required
                  id="date"
                  name="date"
                  label="Date"
                  type="date"
                  value={formData.date}
                  onChange={handleInputChange}
                  variant="outlined"
                  InputLabelProps={{ shrink: true }}
                />
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: 'calc(33% - 8px)' }, flexGrow: 1 }}>
                <TextField
                  fullWidth
                  id="category"
                  name="category"
                  label="Category"
                  value={formData.category || ''}
                  onChange={handleInputChange}
                  variant="outlined"
                />
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: 'calc(33% - 8px)' }, flexGrow: 1 }}>
                <FormControl fullWidth variant="outlined">
                  <InputLabel id="currency-label">Currency</InputLabel>
                  <Select
                    labelId="currency-label"
                    id="currency"
                    name="currency"
                    value={formData.currency}
                    onChange={handleInputChange as any}
                    label="Currency"
                  >
                    <MenuItem value="USD">USD</MenuItem>
                    <MenuItem value="EUR">EUR</MenuItem>
                    <MenuItem value="GBP">GBP</MenuItem>
                    <MenuItem value="CAD">CAD</MenuItem>
                    <MenuItem value="AUD">AUD</MenuItem>
                  </Select>
                </FormControl>
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%' }, flexGrow: 1 }}>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={formData.reimbursable}
                      onChange={handleInputChange}
                      name="reimbursable"
                    />
                  }
                  label="Reimbursable"
                />
              </Box>
            </Box>
          </Box>
          
          {/* Relationship Section */}
          <Box sx={{ mb: 3 }}>
            <Typography variant="h6" gutterBottom>
              Link to Project/Client
            </Typography>
            <Divider sx={{ mb: 3 }} />
            
            <Box sx={{ 
              display: 'flex', 
              flexWrap: 'wrap', 
              gap: 2 
            }}>
              <Box sx={{ flexBasis: { xs: '100%', md: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                <FormControl fullWidth variant="outlined">
                  <InputLabel id="project-label">Project</InputLabel>
                  <Select
                    labelId="project-label"
                    id="projectId"
                    name="projectId"
                    value={formData.projectId || ''}
                    onChange={handleInputChange as any}
                    label="Project"
                  >
                    <MenuItem value="">-- Select Project --</MenuItem>
                    {projects.map(project => (
                      <MenuItem key={project.id} value={project.id}>{project.name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                <FormControl fullWidth variant="outlined">
                  <InputLabel id="client-label">Client</InputLabel>
                  <Select
                    labelId="client-label"
                    id="clientId"
                    name="clientId"
                    value={formData.clientId || ''}
                    onChange={handleInputChange as any}
                    label="Client"
                  >
                    <MenuItem value="">-- Select Client --</MenuItem>
                    {clients.map(client => (
                      <MenuItem key={client.id} value={client.id}>{client.name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Box>
            </Box>
          </Box>
          
          {/* Notes Section */}
          <Box sx={{ mb: 3 }}>
            <Typography variant="h6" gutterBottom>
              Additional Information
            </Typography>
            <Divider sx={{ mb: 3 }} />
            
            <TextField
              fullWidth
              id="notes"
              name="notes"
              label="Notes"
              multiline
              rows={4}
              value={formData.notes || ''}
              onChange={handleInputChange}
              variant="outlined"
            />
          </Box>
          
          {/* Action Buttons */}
          <Box sx={{ 
            display: 'flex', 
            justifyContent: 'flex-end', 
            gap: 2, 
            mt: 3 
          }}>
            <Button 
              component={Link} 
              href="/expenses" 
              variant="outlined" 
              color="inherit"
            >
              Cancel
            </Button>
            <Button 
              type="submit" 
              variant="contained" 
              color="primary" 
              disabled={loading}
              startIcon={loading ? <CircularProgress size={20} color="inherit" /> : null}
            >
              {loading ? 'Adding Expense...' : 'Add Expense'}
            </Button>
          </Box>
        </form>
      </Paper>
    </PageLayout>
  );
}
