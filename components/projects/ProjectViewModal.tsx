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
import { Project } from '../../firebase/services/projectService';
import { formatDate } from '../../utils/dateFormatter';
import { Timestamp } from 'firebase/firestore';
import { StatusBadge } from '../common/StatusBadge';
import { RetainerProgress } from './RetainerProgress';
import type { Client } from '../../types/client';

interface ProjectViewModalProps {
  open: boolean;
  onClose: () => void;
  project: Project | null;
  onEdit: () => void;
  clientName?: string;
  /** Pass the project's parent client so RetainerProgress can use the canonical
   *  client retainer when available. */
  client?: Client;
}

export const ProjectViewModal: React.FC<ProjectViewModalProps> = ({
  open,
  onClose,
  project,
  onEdit,
  clientName,
  client,
}) => {
  if (!project) return null;
  
  // Convert Timestamp to Date if needed
  const formatProjectDate = (date: any) => {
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
      aria-labelledby="project-view-dialog-title"
    >
      <DialogTitle id="project-view-dialog-title">
        Project Details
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
                  Project Name
                </Typography>
                <Typography variant="body1">
                  {project.name}
                </Typography>
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                <Typography variant="body2" color="text.secondary">
                  Client
                </Typography>
                <Typography variant="body1">
                  {clientName || 'N/A'}
                </Typography>
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                <Typography variant="body2" color="text.secondary">
                  Status
                </Typography>
                <Box>
                  <StatusBadge status={project.status} type="project" />
                </Box>
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                <Typography variant="body2" color="text.secondary">
                  Hourly Rate
                </Typography>
                <Typography variant="body1">
                  {project.hourlyRate ? `$${project.hourlyRate.toFixed(2)}/hr` : '—'}
                </Typography>
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                <Typography variant="body2" color="text.secondary">
                  Created
                </Typography>
                <Typography variant="body1">
                  {formatProjectDate(project.createdAt)}
                </Typography>
              </Box>
            </Box>
          </Box>
          
          {/* Timeline */}
          <Box>
            <Typography variant="subtitle1" gutterBottom>
              Timeline
            </Typography>
            <Divider sx={{ mb: 2 }} />
            
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
              <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                <Typography variant="body2" color="text.secondary">
                  Start Date
                </Typography>
                <Typography variant="body1">
                  {project.startDate ? formatProjectDate(project.startDate) : 'N/A'}
                </Typography>
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                <Typography variant="body2" color="text.secondary">
                  End Date
                </Typography>
                <Typography variant="body1">
                  {project.endDate ? formatProjectDate(project.endDate) : 'N/A'}
                </Typography>
              </Box>
            </Box>
          </Box>
          
          {/* Description - only display if there is a description */}
          {project.description && (
            <Box>
              <Typography variant="subtitle1" gutterBottom>
                Description
              </Typography>
              <Divider sx={{ mb: 2 }} />
              
              <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap' }}>
                {project.description}
              </Typography>
            </Box>
          )}

                <Typography variant="h6" gutterBottom>
                  Billing Information
                </Typography>
                <Divider sx={{ mb: 2 }} />
                
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">
                      Billing Type:
                    </Typography>
                    <Typography variant="body2" fontWeight="medium">
                      {project.billingType === 'hourly' ? 'Hourly Rate' : 
                       project.billingType === 'retainer' ? 'Retainer (Prepaid Hours)' : 
                       project.billingType === 'fixed' ? 'Fixed Price' : 'Hourly Rate'}
                    </Typography>
                  </Box>
                  
                  {project.billingType === 'hourly' && (
                    <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                      <Typography variant="body2" color="text.secondary">
                        Hourly Rate:
                      </Typography>
                      <Typography variant="body2" fontWeight="medium">
                        ${project.hourlyRate?.toFixed(2) || '—'}/hr
                      </Typography>
                    </Box>
                  )}
                  
                  {project.billingType === 'retainer' && (
                    <>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Typography variant="body2" color="text.secondary">
                          Retainer Rate:
                        </Typography>
                        <Typography variant="body2" fontWeight="medium">
                          {project.retainerRate ? `$${project.retainerRate.toFixed(2)}/hr` : '—'}
                        </Typography>
                      </Box>
                      
                      <Box>
                        <RetainerProgress project={project} client={client} />
                      </Box>
                      
                      <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Typography variant="body2" color="text.secondary">
                          Overflow Rate:
                        </Typography>
                        <Typography variant="body2" fontWeight="medium">
                          ${project.hourlyRate?.toFixed(2) || '—'}/hr
                        </Typography>
                      </Box>
                    </>
                  )}
                  
                  {project.billingType === 'fixed' && (
                    <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                      <Typography variant="body2" color="text.secondary">
                        Fixed Price:
                      </Typography>
                      <Typography variant="body2" fontWeight="medium">
                        ${project.fixedPrice?.toFixed(2) || '0.00'}
                      </Typography>
                    </Box>
                  )}
                </Box>
        </Box>
      </DialogContent>

      <DialogActions sx={{ p: 2, justifyContent: 'space-between' }}>
        <Button 
          onClick={onEdit} 
          startIcon={<EditIcon />}
          color="primary"
        >
          Edit Project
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