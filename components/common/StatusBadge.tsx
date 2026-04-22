import React from 'react';
import { Chip, ChipProps } from '@mui/material';

type StatusType = 'project' | 'invoice' | 'expense' | 'client';

export interface StatusBadgeProps {
  status: string;
  type: StatusType;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, type }) => {
  // Get the appropriate color based on the status and type
  const getStatusColor = (): ChipProps['color'] => {
    switch (type) {
      case 'project':
        switch (status) {
          case 'Active': return 'primary';
          case 'Completed': return 'success';
          case 'Archived': return 'default';
          // legacy values
          case 'planned': return 'default';
          case 'in-progress': return 'primary';
          case 'completed': return 'success';
          case 'on-hold': return 'warning';
          case 'cancelled': return 'error';
          default: return 'default';
        }
      
      case 'invoice':
        switch (status) {
          case 'draft': return 'default';
          case 'sent': return 'primary';
          case 'paid': return 'success';
          case 'overdue': return 'error';
          case 'cancelled': return 'error';
          default: return 'default';
        }
      
      case 'client':
        switch (status) {
          case 'Active': return 'primary';
          case 'Archived': return 'default';
          default: return 'default';
        }

      case 'expense':
        switch (status) {
          case 'pending': return 'default';
          case 'approved': return 'success';
          case 'reimbursed': return 'success';
          case 'rejected': return 'error';
          default: return 'default';
        }
      
      default:
        return 'default';
    }
  };

  // Format status text for display
  const formatStatus = (status: string): string => {
    return status
      .split('-')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  return (
    <Chip 
      label={formatStatus(status)} 
      color={getStatusColor()} 
      size="small"
      variant="filled"
      sx={{ fontWeight: 500 }}
    />
  );
}; 