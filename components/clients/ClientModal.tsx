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
  FormControlLabel,
  Switch,
  Collapse,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import { addClient, updateClient, Client } from '../../firebase/services/clientService';
import type { ClientRetainer } from '../../types/client';

interface ClientModalProps {
  open: boolean;
  onClose: () => void;
  onSaveSuccess: (client: Client) => void;
  user: User | null;
  initialData?: Client;
  editMode?: boolean;
}

export const ClientModal: React.FC<ClientModalProps> = ({
  open,
  onClose,
  onSaveSuccess,
  user,
  initialData,
  editMode = false
}) => {
  const defaultFormData = {
    name: '',
    email: '',
    phone: '',
    address: { street: '', city: '', state: '', zip: '', country: '' },
    notes: '',
    hourlyRate: undefined as number | undefined,
    status: 'Active' as Client['status'],
    isActive: true,
  };

  const defaultRetainer: ClientRetainer = {
    hoursPerMonth: 20,
    retainerRate: 0,
    overflowRate: undefined,
    billingCycleStartDay: 1,
    isActive: false,
  };

  const [formData, setFormData] = useState<Omit<Client, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>(defaultFormData);
  const [retainer, setRetainer] = useState<ClientRetainer>(defaultRetainer);
  const [retainerSectionOpen, setRetainerSectionOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Initialize form with client data when editing
  useEffect(() => {
    if (initialData && open) {
      setFormData({
        name: initialData.name || '',
        email: initialData.email || '',
        phone: initialData.phone || '',
        address: {
          street: initialData.address?.street || '',
          city: initialData.address?.city || '',
          state: initialData.address?.state || '',
          zip: initialData.address?.zip || '',
          country: initialData.address?.country || '',
        },
        notes: initialData.notes || '',
        hourlyRate: initialData.hourlyRate ?? undefined,
        status: initialData.status || (initialData.isActive !== false ? 'Active' : 'Archived'),
        isActive: initialData.status ? initialData.status === 'Active' : (initialData.isActive !== false),
      });
      if (initialData.retainer) {
        setRetainer(initialData.retainer);
        setRetainerSectionOpen(true);
      } else {
        setRetainer(defaultRetainer);
        setRetainerSectionOpen(false);
      }
    } else if (open && !editMode) {
      setFormData(defaultFormData);
      setRetainer(defaultRetainer);
      setRetainerSectionOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialData, open, editMode]);

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = event.target;
    if (['street', 'city', 'state', 'zip', 'country'].includes(name)) {
      // Handle nested address fields
      setFormData({
        ...formData,
        address: { ...(formData.address || {}), [name]: value },
      });
    } else {
      // Handle top-level fields
      setFormData({ ...formData, [name]: value });
    }
  };

  const handleSwitchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const active = event.target.checked;
    setFormData({ ...formData, isActive: active, status: active ? 'Active' : 'Archived' });
  };

  const handleSubmit = async () => {
    if (!user) {
      setSubmitError("Authentication error. Please log in again.");
      return;
    }

    if (!formData.name) {
      setSubmitError("Client name is required.");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      // Create base client data without address
      const { address, ...baseClientData } = formData;
      
      // Check if any address fields have values
      const hasAddressData = address?.street || address?.city || address?.state || address?.zip || address?.country;

      // Build retainer payload: strip undefined optional fields so Firestore doesn't reject them
      const retainerPayload = retainer.isActive
        ? {
            hoursPerMonth: retainer.hoursPerMonth,
            retainerRate: retainer.retainerRate,
            billingCycleStartDay: retainer.billingCycleStartDay,
            isActive: true,
            ...(retainer.overflowRate !== undefined ? { overflowRate: retainer.overflowRate } : {}),
          }
        : undefined;

      // Strip undefined values from the top-level payload — Firestore's updateDoc rejects them
      const rawClientData = {
        ...baseClientData,
        ...(hasAddressData ? { address } : {}),
        ...(retainerPayload !== undefined ? { retainer: retainerPayload } : {}),
      };
      const clientData = Object.fromEntries(
        Object.entries(rawClientData).filter(([, v]) => v !== undefined)
      ) as typeof rawClientData;
      
      let clientId: string;
      
      if (editMode && initialData?.id) {
        // Update existing client
        await updateClient(initialData.id, clientData, user);
        clientId = initialData.id;
        
        // Create a full updated client object to pass back
        const updatedClientData: Client = {
          ...clientData,
          id: clientId,
          userId: initialData.userId,
          createdAt: initialData.createdAt,
          updatedAt: new Date() as any, // will be converted to Timestamp by Firebase
        };
        
        onSaveSuccess(updatedClientData);
      } else {
        // Create new client
        clientId = await addClient(clientData, user);
        
        // Create a full client object to pass back
        const newClientData: Client = {
          ...clientData,
          id: clientId,
          userId: user.uid,
          createdAt: new Date() as any, // will be converted to Timestamp by Firebase
          updatedAt: new Date() as any, // will be converted to Timestamp by Firebase
        };
        
        onSaveSuccess(newClientData);
      }
      
      handleClose();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to save client.";
      if (process.env.NODE_ENV !== 'production') {
        console.error("Error submitting client:", error);
      }
      setSubmitError(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setSubmitError(null);
    setIsSubmitting(false);
    setFormData(defaultFormData);
    setRetainer(defaultRetainer);
    setRetainerSectionOpen(false);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="md"
      fullWidth
      aria-labelledby="client-dialog-title"
    >
      <DialogTitle id="client-dialog-title">
        {editMode ? 'Edit Client' : 'Add New Client'}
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

      <DialogContent dividers>
        {submitError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {submitError}
          </Alert>
        )}

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* Basic Information */}
          <Box sx={{ mb: 3 }}>
            <Typography variant="subtitle1" gutterBottom>
              Basic Information
            </Typography>
            <Divider sx={{ mb: 2 }} />
            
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
                  id="name"
                  name="name"
                  label="Client Name"
                  value={formData.name}
                  onChange={handleInputChange}
                  variant="outlined"
                />
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                <TextField
                  fullWidth
                  id="email"
                  name="email"
                  label="Email Address"
                  type="email"
                  value={formData.email || ''}
                  onChange={handleInputChange}
                  variant="outlined"
                />
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                <TextField
                  fullWidth
                  id="phone"
                  name="phone"
                  label="Phone Number"
                  value={formData.phone || ''}
                  onChange={handleInputChange}
                  variant="outlined"
                />
              </Box>

              <Box sx={{ flexBasis: { xs: '100%', md: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                <TextField
                  fullWidth
                  id="hourlyRate"
                  name="hourlyRate"
                  label="Client Hourly Rate (optional)"
                  type="number"
                  inputProps={{ min: 0, step: 0.01 }}
                  value={formData.hourlyRate ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormData({ ...formData, hourlyRate: val === '' ? undefined : parseFloat(val) });
                  }}
                  variant="outlined"
                  helperText="Overrides the workspace default rate for this client's projects"
                />
              </Box>
            </Box>
            
            {/* Client Status */}
            <Box sx={{ mb: 2 }}>
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.isActive}
                    onChange={handleSwitchChange}
                    color="primary"
                  />
                }
                label="Active Client"
              />
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                {formData.isActive 
                  ? 'This client is active and can be selected for projects and time tracking.' 
                  : 'This client is inactive and will be hidden from most lists.'}
              </Typography>
            </Box>
          </Box>
          
          {/* Address Section */}
          <Box sx={{ mb: 3 }}>
            <Typography variant="subtitle1" gutterBottom>
              Address
            </Typography>
            <Divider sx={{ mb: 2 }} />
            
            <Box sx={{ 
              display: 'flex', 
              flexDirection: 'column',
              gap: 2 
            }}>
              <TextField
                fullWidth
                id="street"
                name="street"
                label="Street"
                value={formData.address?.street || ''}
                onChange={handleInputChange}
                variant="outlined"
              />
              
              <Box sx={{ 
                display: 'flex', 
                flexWrap: 'wrap', 
                gap: 2 
              }}>
                <Box sx={{ flexBasis: { xs: '100%', md: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                  <TextField
                    fullWidth
                    id="city"
                    name="city"
                    label="City"
                    value={formData.address?.city || ''}
                    onChange={handleInputChange}
                    variant="outlined"
                  />
                </Box>
                
                <Box sx={{ flexBasis: { xs: '100%', md: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                  <TextField
                    fullWidth
                    id="state"
                    name="state"
                    label="State / Province"
                    value={formData.address?.state || ''}
                    onChange={handleInputChange}
                    variant="outlined"
                  />
                </Box>
              </Box>
              
              <Box sx={{ 
                display: 'flex', 
                flexWrap: 'wrap', 
                gap: 2 
              }}>
                <Box sx={{ flexBasis: { xs: '100%', md: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                  <TextField
                    fullWidth
                    id="zip"
                    name="zip"
                    label="Zip / Postal Code"
                    value={formData.address?.zip || ''}
                    onChange={handleInputChange}
                    variant="outlined"
                  />
                </Box>
                
                <Box sx={{ flexBasis: { xs: '100%', md: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                  <TextField
                    fullWidth
                    id="country"
                    name="country"
                    label="Country"
                    value={formData.address?.country || ''}
                    onChange={handleInputChange}
                    variant="outlined"
                  />
                </Box>
              </Box>
            </Box>
          </Box>
          
          {/* Notes Section */}
          <Box sx={{ mb: 3 }}>
            <Typography variant="subtitle1" gutterBottom>
              Additional Information
            </Typography>
            <Divider sx={{ mb: 2 }} />
            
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

          {/* Retainer Section */}
          <Box sx={{ mb: 1 }}>
            <Box
              sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', mb: 1 }}
              onClick={() => setRetainerSectionOpen(o => !o)}
            >
              <Typography variant="subtitle1">Retainer</Typography>
              {retainerSectionOpen ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
            </Box>
            <Divider sx={{ mb: 2 }} />

            <Collapse in={retainerSectionOpen}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={retainer.isActive}
                      onChange={(e) => setRetainer(r => ({ ...r, isActive: e.target.checked }))}
                      color="primary"
                    />
                  }
                  label="Enable Retainer"
                />
                {retainer.isActive && (
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                    <Box sx={{ flexBasis: { xs: '100%', sm: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                      <TextField
                        fullWidth
                        label="Hours Per Month"
                        type="number"
                        inputProps={{ min: 1, step: 1 }}
                        value={retainer.hoursPerMonth}
                        onChange={(e) => setRetainer(r => ({ ...r, hoursPerMonth: parseInt(e.target.value, 10) || 0 }))}
                        helperText="Prepaid hours included each billing cycle"
                      />
                    </Box>
                    <Box sx={{ flexBasis: { xs: '100%', sm: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                      <TextField
                        fullWidth
                        label="Retainer Rate ($/hr)"
                        type="number"
                        inputProps={{ min: 0, step: 0.01 }}
                        value={retainer.retainerRate}
                        onChange={(e) => setRetainer(r => ({ ...r, retainerRate: parseFloat(e.target.value) || 0 }))}
                        helperText="Rate billed for hours within the retainer cap"
                      />
                    </Box>
                    <Box sx={{ flexBasis: { xs: '100%', sm: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                      <TextField
                        fullWidth
                        label="Overflow Rate ($/hr, optional)"
                        type="number"
                        inputProps={{ min: 0, step: 0.01 }}
                        value={retainer.overflowRate ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setRetainer(r => ({ ...r, overflowRate: val === '' ? undefined : parseFloat(val) }));
                        }}
                        helperText="Rate for hours beyond the cap — falls back to standard rate if blank"
                      />
                    </Box>
                    <Box sx={{ flexBasis: { xs: '100%', sm: 'calc(50% - 8px)' }, flexGrow: 1 }}>
                      <TextField
                        fullWidth
                        label="Billing Cycle Start Day"
                        type="number"
                        inputProps={{ min: 1, max: 28, step: 1 }}
                        value={retainer.billingCycleStartDay}
                        onChange={(e) => {
                          const val = Math.max(1, Math.min(28, parseInt(e.target.value, 10) || 1));
                          setRetainer(r => ({ ...r, billingCycleStartDay: val }));
                        }}
                        helperText="Day of month each billing cycle begins (1–28)"
                      />
                    </Box>
                  </Box>
                )}
              </Box>
            </Collapse>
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
          disabled={isSubmitting}
          startIcon={isSubmitting ? <CircularProgress size={20} color="inherit" /> : null}
        >
          {isSubmitting ? 'Saving...' : (editMode ? 'Update Client' : 'Save Client')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}; 