import React from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  IconButton,
  Typography,
  Box,
  Divider
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import EditIcon from '@mui/icons-material/Edit';
import { Client } from '../../firebase/services/clientService';
import { formatDate } from '../../utils/dateFormatter';
import { Timestamp } from 'firebase/firestore';

interface ClientViewModalProps {
  open: boolean;
  onClose: () => void;
  client: Client | null;
  onEdit: () => void;
}

export const ClientViewModal: React.FC<ClientViewModalProps> = ({
  open,
  onClose,
  client,
  onEdit
}) => {
  if (!client) return null;
  
  // Convert Timestamp to Date if needed
  const formatClientDate = (date: any) => {
    if (!date) return 'N/A';
    
    if (date instanceof Timestamp) {
      return formatDate(date.toDate());
    }
    
    return formatDate(date);
  };
  
  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      aria-labelledby="client-view-dialog-title"
    >
      <DialogTitle id="client-view-dialog-title">
        Client Details
        <IconButton
          aria-label="close"
          onClick={onClose}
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
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* Basic Information */}
          <Box>
            <Typography variant="subtitle1" gutterBottom>
              Basic Information
            </Typography>
            <Divider sx={{ mb: 2 }} />
            
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
              <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                <Typography variant="body2" color="text.secondary">
                  Name
                </Typography>
                <Typography variant="body1">
                  {client.name}
                </Typography>
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                <Typography variant="body2" color="text.secondary">
                  Email
                </Typography>
                <Typography variant="body1">
                  {client.email || 'N/A'}
                </Typography>
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                <Typography variant="body2" color="text.secondary">
                  Phone
                </Typography>
                <Typography variant="body1">
                  {client.phone || 'N/A'}
                </Typography>
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                <Typography variant="body2" color="text.secondary">
                  Created
                </Typography>
                <Typography variant="body1">
                  {formatClientDate(client.createdAt)}
                </Typography>
              </Box>
            </Box>
          </Box>
          
          {/* Address Information - only display if there's address data */}
          {client.address && (client.address.street || client.address.city || client.address.state || client.address.zip || client.address.country) && (
            <Box>
              <Typography variant="subtitle1" gutterBottom>
                Address
              </Typography>
              <Divider sx={{ mb: 2 }} />
              
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                {client.address.street && (
                  <Box sx={{ flexBasis: '100%' }}>
                    <Typography variant="body2" color="text.secondary">
                      Street
                    </Typography>
                    <Typography variant="body1">
                      {client.address.street}
                    </Typography>
                  </Box>
                )}
                
                <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                  <Typography variant="body2" color="text.secondary">
                    City
                  </Typography>
                  <Typography variant="body1">
                    {client.address.city || 'N/A'}
                  </Typography>
                </Box>
                
                <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                  <Typography variant="body2" color="text.secondary">
                    State / Province
                  </Typography>
                  <Typography variant="body1">
                    {client.address.state || 'N/A'}
                  </Typography>
                </Box>
                
                <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                  <Typography variant="body2" color="text.secondary">
                    Zip / Postal Code
                  </Typography>
                  <Typography variant="body1">
                    {client.address.zip || 'N/A'}
                  </Typography>
                </Box>
                
                <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                  <Typography variant="body2" color="text.secondary">
                    Country
                  </Typography>
                  <Typography variant="body1">
                    {client.address.country || 'N/A'}
                  </Typography>
                </Box>
              </Box>
            </Box>
          )}
          
          {/* Notes - only display if there are notes */}
          {client.notes && (
            <Box>
              <Typography variant="subtitle1" gutterBottom>
                Notes
              </Typography>
              <Divider sx={{ mb: 2 }} />
              
              <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap' }}>
                {client.notes}
              </Typography>
            </Box>
          )}
        </Box>
      </DialogContent>

      <DialogActions sx={{ p: 2, justifyContent: 'space-between' }}>
        <Button 
          onClick={onEdit} 
          startIcon={<EditIcon />}
          color="primary"
        >
          Edit Client
        </Button>
        <Button 
          onClick={onClose} 
          color="inherit"
        >
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}; 