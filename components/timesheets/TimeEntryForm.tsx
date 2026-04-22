import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { getActiveProjects, Project } from '../../firebase/services/projectService';
import { getClients, Client } from '../../firebase/services/clientService';
import { 
  TextField, 
  Box, 
  Button, 
  Divider,
  Alert,
  CircularProgress,
  MenuItem,
  Select,
  InputLabel,
  FormControl,
  SelectChangeEvent,
  Typography
} from '@mui/material';
import type { Timesheet } from '../../firebase/services/timesheetService';

// Form data type, mirroring parts of Timesheet relevant to manual entry
type TimeEntryFormData = {
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  description: string;
  projectId?: string;
  clientId?: string;
  notes?: string;
};

// Props for the form component
interface TimeEntryFormProps {
  user: User;
  initialData?: Partial<Timesheet>; // For editing existing entries later
  onSubmit: (data: Omit<Timesheet, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<void>; // Async submit handler
  onCancel: () => void;
}

export const TimeEntryForm: React.FC<TimeEntryFormProps> = ({ user, initialData, onSubmit, onCancel }) => {
  const [formData, setFormData] = useState<TimeEntryFormData>(() => {
    // Initialize form state
    const defaultDate = new Date().toISOString().split('T')[0];
    if (initialData) {
      // If editing, populate form (need to format Date/Timestamp back to strings)
      return {
        date: initialData.date ? new Date(initialData.date).toISOString().split('T')[0] : defaultDate,
        startTime: initialData.startTime ? new Date(initialData.startTime).toTimeString().substring(0, 5) : '',
        endTime: initialData.endTime ? new Date(initialData.endTime).toTimeString().substring(0, 5) : '',
        description: initialData.description || '',
        projectId: initialData.projectId || '',
        clientId: initialData.clientId || '',
        notes: initialData.notes || '',
      };
    }
    // Default for new entry
    return {
      date: defaultDate,
      startTime: '',
      endTime: '',
      description: '',
      projectId: '',
      clientId: '',
      notes: '',
    };
  });

  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(false); // Form submission loading
  const [dataLoading, setDataLoading] = useState(true); // Fetching projects/clients
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null); // Success message state

  // Fetch projects and clients
  useEffect(() => {
      const fetchData = async () => {
          if (!user) return;
          try {
              setDataLoading(true);
              const [userProjects, userClients] = await Promise.all([
                  getActiveProjects(user),
                  getClients(user, true)
              ]);
              setProjects(userProjects);
              setClients(userClients);
              // Auto-select client if only one project is selected and it has a client
              if (formData.projectId && !formData.clientId) {
                  const selectedProject = userProjects.find(p => p.id === formData.projectId);
                  if (selectedProject?.clientId) {
                      setFormData(prev => ({ ...prev, clientId: selectedProject.clientId }));
                  }
              }
          } catch (err: any) {
              console.error("Error fetching projects/clients:", err);
              setError('Failed to load projects or clients.');
          } finally {
              setDataLoading(false);
          }
      };
      fetchData();
      // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]); // Depend only on user

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = event.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSelectChange = (event: SelectChangeEvent<string>) => {
    const { name, value } = event.target;
    setFormData(prev => {
        const newState = { ...prev, [name]: value };
        // If project changed, try auto-selecting client
        if (name === 'projectId') {
            const selectedProject = projects.find(p => p.id === value);
            if (selectedProject?.clientId) {
                newState.clientId = selectedProject.clientId;
            }
        }
        return newState;
    });
  };

  // Helper function to calculate duration in hours from HH:MM strings and date string
  const calculateDuration = (dateStr: string, startTime: string, endTime: string): number => {
    try {
      const date = new Date(dateStr);
      const [startHours, startMinutes] = startTime.split(':').map(Number);
      const [endHours, endMinutes] = endTime.split(':').map(Number);

      const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate(), startHours, startMinutes);
      const endDate = new Date(date.getFullYear(), date.getMonth(), date.getDate(), endHours, endMinutes);

      // Handle overnight case
      if (endDate <= startDate) {
          endDate.setDate(endDate.getDate() + 1);
      }

      const durationMs = endDate.getTime() - startDate.getTime();
      return durationMs / (1000 * 60 * 60); // Duration in hours
    } catch (e) {
        console.error("Error calculating duration:", e);
        return 0; // Return 0 if calculation fails
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    // Basic Validations
    if (!formData.date || !formData.startTime || !formData.endTime || !formData.description) {
        setError('Date, Start Time, End Time, and Description are required.');
        return;
    }
    const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
    if (!timeRegex.test(formData.startTime) || !timeRegex.test(formData.endTime)) {
        setError('Please enter start and end times in HH:MM format (e.g., 09:00).');
        return;
    }
    if (!formData.projectId || !formData.clientId) {
      setError('Please select both a Project and a Client.');
      return;
    }

    setLoading(true);
    
    try {
      const duration = calculateDuration(formData.date, formData.startTime, formData.endTime);
      if (duration <= 0) {
        throw new Error('End time must be after start time.');
      }

      // Construct Date objects from strings for saving
      const baseDate = new Date(formData.date);
      const [startHours, startMinutes] = formData.startTime.split(':').map(Number);
      const [endHours, endMinutes] = formData.endTime.split(':').map(Number);
      const startDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), startHours, startMinutes);
      const endDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), endHours, endMinutes);
        // Handle overnight case for saving correct end date
      if (endDate <= startDate) {
        endDate.setDate(endDate.getDate() + 1);
      }

      // Prepare data according to the Timesheet interface for submission
      const timesheetDataToSubmit: Omit<Timesheet, 'id' | 'userId' | 'createdAt' | 'updatedAt'> = {
        date: startDate, // Use the start date as the primary date
        startTime: startDate,
        endTime: endDate,
        duration: parseFloat(duration.toFixed(4)), // More precision
        description: formData.description,
        projectId: formData.projectId,
        clientId: formData.clientId,
        ...(formData.notes && { notes: formData.notes }),
        billable: true, // Default, can be made configurable
        invoiced: false, // Default
        // breakPeriods and activityLog would be handled by timer components if used
      };
      
      await onSubmit(timesheetDataToSubmit); // Call the async onSubmit prop
      setSuccess('Timesheet entry saved successfully!');
      // Optionally reset form after success, parent (Modal) will handle closing
      // setFormData({ /* reset state */ }); 

    } catch (err: any) {
      console.error("Error preparing/submitting timesheet entry:", err);
      setError(err.message || 'Failed to save timesheet entry.');
    } finally {
      setLoading(false);
    }
  };

  if (dataLoading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}><CircularProgress /></Box>;
  }

  return (
    <form onSubmit={handleSubmit}>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      {success && (
        <Alert severity="success" sx={{ mb: 2 }}>
          {success} (Modal will close shortly)
        </Alert>
      )}

      {/* Time Information */}
      <Box sx={{ mb: 3 }}>
          <Typography variant="subtitle1" gutterBottom>Time Information</Typography>
          <Divider sx={{ mb: 2 }} />
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 2 }}>
              <TextField name="date" label="Date" type="date" value={formData.date} onChange={handleInputChange} required fullWidth InputLabelProps={{ shrink: true }} sx={{ flexBasis: { xs: '100%', sm: 'calc(33% - 8px)' }, flexGrow: 1 }} />
              <TextField name="startTime" label="Start Time" type="time" value={formData.startTime} onChange={handleInputChange} required fullWidth InputLabelProps={{ shrink: true }} sx={{ flexBasis: { xs: '100%', sm: 'calc(33% - 8px)' }, flexGrow: 1 }} />
              <TextField name="endTime" label="End Time" type="time" value={formData.endTime} onChange={handleInputChange} required fullWidth InputLabelProps={{ shrink: true }} sx={{ flexBasis: { xs: '100%', sm: 'calc(33% - 8px)' }, flexGrow: 1 }} />
              <TextField name="description" label="Description" value={formData.description} onChange={handleInputChange} required fullWidth sx={{ flexBasis: '100%' }} />
          </Box>
      </Box>
      
      {/* Project/Client Section */}
      <Box sx={{ mb: 3 }}>
          <Typography variant="subtitle1" gutterBottom>Link to Project/Client</Typography>
          <Divider sx={{ mb: 2 }} />
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
              <FormControl fullWidth required sx={{ flexBasis: { xs: '100%', sm: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                  <InputLabel id="project-select-label">Project</InputLabel>
                  <Select labelId="project-select-label" name="projectId" value={formData.projectId || ''} label="Project" onChange={handleSelectChange}>
                      <MenuItem value="" disabled>-- Select Project --</MenuItem>
                      {projects
                        .filter(p => !formData.clientId || p.clientId === formData.clientId)
                        .map(p => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)
                      }
                  </Select>
              </FormControl>
              <FormControl fullWidth required sx={{ flexBasis: { xs: '100%', sm: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                  <InputLabel id="client-select-label">Client</InputLabel>
                  <Select labelId="client-select-label" name="clientId" value={formData.clientId || ''} label="Client" onChange={(e) => {
                      const value = (e.target as HTMLInputElement).value;
                      // If current project doesn't belong to selected client, clear project
                      const selectedClientId = value as any;
                      const validProject = projects.find(p => p.id === formData.projectId && p.clientId === selectedClientId);
                      if (!validProject) {
                        handleSelectChange({ target: { name: 'projectId', value: '' } } as any);
                      }
                      handleSelectChange(e as any);
                    }}>
                      <MenuItem value="" disabled>-- Select Client --</MenuItem>
                      {/* Filter clients based on selected project if applicable, or show all */}
                      {clients
                        .filter(c => !formData.projectId || projects.find(p=>p.id === formData.projectId)?.clientId === c.id || !projects.find(p=>p.id === formData.projectId)?.clientId) // Show client if linked to project, or if project has no client link
                        .map(c => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)
                      }
                      {/* Optionally show all clients if no project selected? */}
                      {clients.length === 0 && <MenuItem disabled>No clients found</MenuItem>}
                  </Select>
              </FormControl>
          </Box>
      </Box>
      
      {/* Notes Section */}
      <Box sx={{ mb: 3 }}>
          <Typography variant="subtitle1" gutterBottom>Additional Information</Typography>
          <Divider sx={{ mb: 2 }} />
          <TextField name="notes" label="Notes" multiline rows={3} value={formData.notes || ''} onChange={handleInputChange} fullWidth />
      </Box>
      
      {/* Action Buttons */}
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, mt: 2 }}>
          <Button variant="outlined" color="inherit" onClick={onCancel} disabled={loading}>
              Cancel
          </Button>
          <Button type="submit" variant="contained" color="primary" disabled={loading || success !== null}>
              {loading ? <CircularProgress size={24} /> : (initialData ? 'Update Entry' : 'Add Entry')}
          </Button>
      </Box>
    </form>
  );
}; 