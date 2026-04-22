import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  IconButton,
  Box,
  CircularProgress,
  Alert,
  TextField,
  Typography,
  Divider,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  FormHelperText
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { addProject, updateProject, Project } from '../../firebase/services/projectService';
import { getClients, Client } from '../../firebase/services/clientService';
import { Timestamp } from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';

interface ProjectModalProps {
  open: boolean;
  onClose: () => void;
  onSaveSuccess: (project: Project) => void;
  /** Optional; when omitted, the signed-in user from AuthContext is used (avoids empty client dropdowns). */
  user?: User | null;
  clientId?: string; // Optional pre-selected client ID
  initialData?: Project; // When used for editing
  editMode?: boolean;
}

// Define the form data type without the fields managed by the backend
type ProjectFormData = {
  name: string;
  description: string;
  clientId: string; // Required - project must be associated with a client
  startDate: string;
  endDate: string;
  hourlyRate: string; // Standard hourly rate
  retainerRate: string; // Discounted retainer rate
  retainerHours: string; // Total retainer hours
  billingType: 'hourly' | 'retainer' | 'fixed';
  fixedPrice: string; // For fixed-price projects
  status: 'Active' | 'Completed' | 'Archived';
};

export const ProjectModal: React.FC<ProjectModalProps> = ({
  open,
  onClose,
  onSaveSuccess,
  user,
  clientId,
  initialData,
  editMode = false
}) => {
  const { currentUser: authUser } = useAuth();
  const effectiveUser = user ?? authUser ?? null;

  const defaultFormData: ProjectFormData = {
    name: '',
    description: '',
    clientId: clientId || '',
    startDate: '',
    endDate: '',
    hourlyRate: '0', // Default to 0 for unset rates
    retainerRate: '75.00', // Your discounted retainer rate
    retainerHours: '0',
    billingType: 'hourly',
    fixedPrice: '0',
    status: 'Active'
  };
  
  const [formData, setFormData] = useState<ProjectFormData>(defaultFormData);
  const [clients, setClients] = useState<Client[]>([]);
  const [_loading, _setLoading] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  // Fetch clients when modal opens
  useEffect(() => {
    if (!effectiveUser || !open) return;
    
    const fetchClients = async () => {
      setDataLoading(true);
      try {
        const clientsData = await getClients(effectiveUser, true);
        setClients(clientsData);
        
        // If clientId is passed as prop, validate it exists
        const selectedId = clientId || (initialData?.clientId);
        if (selectedId && clientsData.length > 0) {
          const clientExists = clientsData.some(c => c.id === selectedId);
          if (!clientExists) {
            setSubmitError('Selected client not found');
          }
        }
      } catch (err: any) {
        console.error('Error fetching clients:', err);
        setSubmitError('Failed to load clients. Please try again.');
      } finally {
        setDataLoading(false);
      }
    };
    
    fetchClients();
  }, [effectiveUser, open, clientId, initialData]);
  
  // Initialize form with project data when editing
  useEffect(() => {
    if (initialData && open && editMode) {
      // Convert Timestamps to date strings
      const startDateStr = initialData.startDate 
        ? (initialData.startDate instanceof Timestamp 
            ? initialData.startDate.toDate().toISOString().split('T')[0]
            : new Date(initialData.startDate).toISOString().split('T')[0])
        : '';
      
      const endDateStr = initialData.endDate
        ? (initialData.endDate instanceof Timestamp 
            ? initialData.endDate.toDate().toISOString().split('T')[0]
            : new Date(initialData.endDate).toISOString().split('T')[0])
        : '';
      
      setFormData({
        name: initialData.name || '',
        description: initialData.description || '',
        clientId: initialData.clientId || '',
        startDate: startDateStr,
        endDate: endDateStr,
        hourlyRate: initialData.hourlyRate?.toString() || '0', // Get hourly rate or use default
        retainerRate: initialData.retainerRate?.toString() || '75.00', // Get retainer rate or use default
        retainerHours: initialData.retainerHours?.toString() || '0', // Get retainer hours or use default
        billingType: initialData.billingType as 'hourly' | 'retainer' | 'fixed' || 'hourly', // Get billing type or use default
        fixedPrice: initialData.fixedPrice?.toString() || '0', // Get fixed price or use default
        status: initialData.status as 'Active' | 'Completed' | 'Archived'
      });
    } else if (open && !editMode) {
      // Reset to default for new project, but keep any provided clientId
      setFormData({
        ...defaultFormData,
        clientId: clientId || ''
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialData, open, editMode, clientId]);

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = event.target;
    setFormData({ ...formData, [name]: value });
    
    // Clear validation errors when field changes
    if (validationErrors[name]) {
      setValidationErrors({ ...validationErrors, [name]: '' });
    }
  };

  const handleSelectChange = (event: React.ChangeEvent<{ name?: string; value: unknown }>) => {
    const name = event.target.name as string;
    const value = event.target.value as string;
    setFormData({ ...formData, [name]: value });
    
    // Clear validation errors when field changes
    if (validationErrors[name]) {
      setValidationErrors({ ...validationErrors, [name]: '' });
    }
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    
    if (!formData.name.trim()) {
      errors.name = 'Project name is required';
    }
    
    if (!formData.clientId) {
      errors.clientId = 'Client is required';
    }
    
    if (formData.startDate && formData.endDate) {
      const start = new Date(formData.startDate);
      const end = new Date(formData.endDate);
      
      if (end < start) {
        errors.endDate = 'End date cannot be before start date';
      }
    }
    
    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async () => {
    if (!effectiveUser) {
      setSubmitError("Authentication error. Please log in again.");
      return;
    }

    // Validate the form
    if (!validateForm()) {
      setSubmitError("Please fix the errors in the form.");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const projectData: any = {
        name: formData.name,
        description: formData.description || null,
        clientId: formData.clientId, // Client association is required
        status: formData.status || 'Active',
        hourlyRate: parseFloat(formData.hourlyRate) || 0, // Parse hourly rate to number
        retainerRate: parseFloat(formData.retainerRate) || 0, // Parse retainer rate to number
        retainerHours: parseInt(formData.retainerHours, 10) || 0, // Parse retainer hours to number
        billingType: formData.billingType || 'hourly',
        fixedPrice: parseFloat(formData.fixedPrice) || 0, // Parse fixed price to number
      };

      // Conditionally add dates if they are valid
      if (formData.startDate) {
        projectData.startDate = Timestamp.fromDate(new Date(formData.startDate));
      }
      if (formData.endDate) {
        projectData.endDate = Timestamp.fromDate(new Date(formData.endDate));
      }

      if (editMode && initialData?.id) {
        // Update existing project
        await updateProject(initialData.id, projectData, effectiveUser);
        
        // Create a full updated project object to pass back
        const updatedProjectData: Project = {
          ...projectData,
          id: initialData.id,
          userId: initialData.userId,
          createdAt: initialData.createdAt,
          updatedAt: new Date() as any, // will be converted to Timestamp by Firebase
        };
        
        onSaveSuccess(updatedProjectData);
      } else {
        // Create new project
        const projectId = await addProject(projectData, effectiveUser);
        
        // Create a full project object to pass back
        const newProjectData: Project = {
          ...projectData,
          id: projectId,
          userId: effectiveUser.uid,
          createdAt: new Date() as any, // will be converted to Timestamp by Firebase
          updatedAt: new Date() as any, // will be converted to Timestamp by Firebase
        };
        
        onSaveSuccess(newProjectData);
      }
      
      handleClose();
    } catch (error: any) {
      console.error("Error submitting project:", error);
      setSubmitError(error.message || "Failed to save project.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setSubmitError(null);
    setValidationErrors({});
    setIsSubmitting(false);
    setFormData({
      ...defaultFormData,
      clientId: clientId || ''
    });
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="md"
      fullWidth
      aria-labelledby="project-dialog-title"
      scroll="paper"
    >
      <DialogTitle id="project-dialog-title">
        {editMode ? 'Edit Project' : 'Add New Project'}
        <IconButton
          aria-label="close"
          onClick={handleClose}
          sx={{
            position: 'absolute',
            right: 8,
            top: 8,
            color: (theme) => theme.palette.grey[500],
          }}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent>
        {submitError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {submitError}
          </Alert>
        )}

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, pt: 1 }}>
          {/* Client Selection - Required */}
          <Box sx={{ mb: 3 }}>
            <Typography variant="subtitle1" gutterBottom>
              Client Association
            </Typography>
            <Divider sx={{ mb: 2 }} />
            
            <FormControl 
              fullWidth 
              required 
              error={!!validationErrors.clientId}
              disabled={(!!clientId && !editMode) || dataLoading}
            >
              <InputLabel id="client-label">Client</InputLabel>
              <Select
                labelId="client-label"
                id="clientId"
                name="clientId"
                value={formData.clientId}
                onChange={handleSelectChange as any}
                label="Client"
              >
                <MenuItem value="" disabled>-- Select Client --</MenuItem>
                {clients.map(client => (
                  <MenuItem key={client.id} value={client.id}>{client.name}</MenuItem>
                ))}
                {clients.length === 0 && !dataLoading && (
                  <MenuItem disabled>No clients available. Please create a client first.</MenuItem>
                )}
              </Select>
              {validationErrors.clientId && (
                <FormHelperText error>{validationErrors.clientId}</FormHelperText>
              )}
            </FormControl>
          </Box>

          {/* Basic Information */}
          <Box sx={{ mb: 3 }}>
            <Typography variant="subtitle1" gutterBottom>
              Project Information
            </Typography>
            <Divider sx={{ mb: 2 }} />
            
            <Box sx={{ 
              display: 'flex', 
              flexDirection: 'column',
              gap: 2
            }}>
              <TextField
                fullWidth
                required
                id="name"
                name="name"
                label="Project Name"
                value={formData.name}
                onChange={handleInputChange}
                variant="outlined"
                error={!!validationErrors.name}
                helperText={validationErrors.name}
              />
              
              <TextField
                fullWidth
                id="description"
                name="description"
                label="Description"
                multiline
                rows={3}
                value={formData.description || ''}
                onChange={handleInputChange}
                variant="outlined"
              />
            </Box>
          </Box>
          
          {/* Timeline Section */}
          <Box sx={{ mb: 3 }}>
            <Typography variant="subtitle1" gutterBottom>
              Timeline & Billing
            </Typography>
            <Divider sx={{ mb: 2 }} />
            
            <Box sx={{ 
              display: 'flex', 
              flexWrap: 'wrap', 
              gap: 2,
              mb: 3
            }}>
              <Box sx={{ flexBasis: { xs: '100%', md: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                <TextField
                  fullWidth
                  id="startDate"
                  name="startDate"
                  label="Start Date"
                  type="date"
                  value={formData.startDate}
                  onChange={handleInputChange}
                  InputLabelProps={{ shrink: true }}
                  variant="outlined"
                />
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                <TextField
                  fullWidth
                  id="endDate"
                  name="endDate"
                  label="End Date"
                  type="date"
                  value={formData.endDate}
                  onChange={handleInputChange}
                  InputLabelProps={{ shrink: true }}
                  variant="outlined"
                  error={!!validationErrors.endDate}
                  helperText={validationErrors.endDate}
                />
              </Box>
            </Box>

            {/* Billing Configuration */}
            <Box sx={{ mb: 3 }}>
              <Typography variant="subtitle2" gutterBottom>
                Billing Configuration
              </Typography>
              
              <Box sx={{ 
                display: 'flex', 
                flexWrap: 'wrap', 
                gap: 2,
                mb: 2
              }}>
                <Box sx={{ flexBasis: { xs: '100%', md: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                  <FormControl fullWidth variant="outlined">
                    <InputLabel id="billing-type-label">Billing Type</InputLabel>
                    <Select
                      labelId="billing-type-label"
                      id="billingType"
                      name="billingType"
                      value={formData.billingType}
                      onChange={handleSelectChange as any}
                      label="Billing Type"
                    >
                      <MenuItem value="hourly">Hourly Rate</MenuItem>
                      <MenuItem value="retainer">Retainer (Prepaid Hours)</MenuItem>
                      <MenuItem value="fixed">Fixed Price</MenuItem>
                    </Select>
                  </FormControl>
                </Box>
                
                <Box sx={{ flexBasis: { xs: '100%', md: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                  <FormControl fullWidth variant="outlined">
                    <InputLabel id="status-label">Status</InputLabel>
                    <Select
                      labelId="status-label"
                      id="status"
                      name="status"
                      value={formData.status}
                      onChange={handleSelectChange as any}
                      label="Status"
                    >
                      <MenuItem value="Active">Active</MenuItem>
                      <MenuItem value="Completed">Completed</MenuItem>
                      <MenuItem value="Archived">Archived</MenuItem>
                    </Select>
                  </FormControl>
                </Box>
              </Box>

              {/* Rate Configuration based on billing type */}
              {formData.billingType === 'hourly' && (
                <Box sx={{ 
                  display: 'flex', 
                  flexWrap: 'wrap', 
                  gap: 2 
                }}>
                  <Box sx={{ flexBasis: { xs: '100%', md: 'calc(100% - 0px)' } }}>
                    <TextField
                      fullWidth
                      id="hourlyRate"
                      name="hourlyRate"
                      label="Hourly Rate ($)"
                      type="number"
                      value={formData.hourlyRate}
                      onChange={handleInputChange}
                      variant="outlined"
                      InputProps={{ inputProps: { min: 0, step: 0.01 } }}
                      helperText="Your standard hourly rate for this project"
                    />
                  </Box>
                </Box>
              )}

              {formData.billingType === 'retainer' && (
                <Box sx={{ 
                  display: 'flex', 
                  flexWrap: 'wrap', 
                  gap: 2 
                }}>
                  <Box sx={{ flexBasis: { xs: '100%', md: 'calc(33% - 8px)' }, flexGrow: 1 }}>
                    <TextField
                      fullWidth
                      id="retainerRate"
                      name="retainerRate"
                      label="Retainer Rate ($)"
                      type="number"
                      value={formData.retainerRate}
                      onChange={handleInputChange}
                      variant="outlined"
                      InputProps={{ inputProps: { min: 0, step: 0.01 } }}
                      helperText="Discounted rate for retainer hours"
                    />
                  </Box>
                  
                  <Box sx={{ flexBasis: { xs: '100%', md: 'calc(33% - 8px)' }, flexGrow: 1 }}>
                    <TextField
                      fullWidth
                      id="retainerHours"
                      name="retainerHours"
                      label="Retainer Hours"
                      type="number"
                      value={formData.retainerHours}
                      onChange={handleInputChange}
                      variant="outlined"
                      InputProps={{ inputProps: { min: 0, step: 1 } }}
                      helperText="Total prepaid hours"
                    />
                  </Box>
                  
                  <Box sx={{ flexBasis: { xs: '100%', md: 'calc(33% - 8px)' }, flexGrow: 1 }}>
                    <TextField
                      fullWidth
                      id="hourlyRate"
                      name="hourlyRate"
                      label="Overflow Rate ($)"
                      type="number"
                      value={formData.hourlyRate}
                      onChange={handleInputChange}
                      variant="outlined"
                      InputProps={{ inputProps: { min: 0, step: 0.01 } }}
                      helperText="Rate for hours beyond retainer"
                    />
                  </Box>
                </Box>
              )}

              {formData.billingType === 'fixed' && (
                <Box sx={{ 
                  display: 'flex', 
                  flexWrap: 'wrap', 
                  gap: 2 
                }}>
                  <Box sx={{ flexBasis: { xs: '100%', md: 'calc(100% - 0px)' } }}>
                    <TextField
                      fullWidth
                      id="fixedPrice"
                      name="fixedPrice"
                      label="Fixed Price ($)"
                      type="number"
                      value={formData.fixedPrice}
                      onChange={handleInputChange}
                      variant="outlined"
                      InputProps={{ inputProps: { min: 0, step: 0.01 } }}
                      helperText="Total fixed price for this project"
                    />
                  </Box>
                </Box>
              )}
            </Box>
          </Box>
        </Box>
      </DialogContent>

      <DialogActions sx={{ p: 2 }}>
        <Button onClick={handleClose} color="inherit">
          Cancel
        </Button>
        <Button 
          onClick={handleSubmit} 
          variant="contained" 
          color="primary"
          disabled={isSubmitting || dataLoading}
          startIcon={isSubmitting ? <CircularProgress size={20} color="inherit" /> : null}
        >
          {isSubmitting ? 'Saving...' : (editMode ? 'Update Project' : 'Save Project')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}; 