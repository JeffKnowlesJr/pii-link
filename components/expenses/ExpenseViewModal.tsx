// components/expenses/ExpenseViewModal.tsx
import React from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  Chip,
  IconButton,
  Tooltip,
  Paper
} from '@mui/material';
import {
  Close,
  Download,
  Receipt,
  Edit,
  Delete,
  ContentCopy
} from '@mui/icons-material';
import { Expense } from '../../firebase/services/expenseService';
import { formatDate } from '../../utils/dateFormatter';
import { formatCurrency } from '../../utils/currencyFormatter';
import { Timestamp } from 'firebase/firestore';

interface ExpenseViewModalProps {
  open: boolean;
  onClose: () => void;
  expense: Expense | null;
  onEdit?: (expense: Expense) => void;
  onDelete?: (expenseId: string) => void;
  onDuplicate?: (expense: Expense) => void;
}

const ExpenseViewModal: React.FC<ExpenseViewModalProps> = ({
  open,
  onClose,
  expense,
  onEdit,
  onDelete,
  onDuplicate
}) => {
  if (!expense) return null;

  const handleEdit = () => {
    onEdit?.(expense);
    onClose();
  };

  const handleDelete = () => {
    if (window.confirm('Are you sure you want to delete this expense?')) {
      onDelete?.(expense.id!);
      onClose();
    }
  };

  const handleDuplicate = () => {
    onDuplicate?.(expense);
    onClose();
  };

  const handleDownloadReceipt = () => {
    if (expense.receipt) {
      window.open(expense.receipt.downloadUrl, '_blank');
    }
  };

  const getNextDateChipColor = (): 'error' | 'warning' | 'success' | 'default' => {
    if (!expense.recurrenceNextDate) return 'default';
    const nextDate = expense.recurrenceNextDate instanceof Timestamp
      ? expense.recurrenceNextDate.toDate()
      : expense.recurrenceNextDate;
    const now = new Date();
    const daysUntil = Math.ceil((nextDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (daysUntil < 0) return 'error';
    if (daysUntil <= 30) return 'warning';
    return 'success';
  };

  const frequencyLabel = expense.recurrenceFrequency
    ? expense.recurrenceFrequency.charAt(0).toUpperCase() + expense.recurrenceFrequency.slice(1)
    : null;

  return (
    <Dialog 
      open={open} 
      onClose={onClose}
      maxWidth="md"
      fullWidth
    >
      <DialogTitle>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6">Expense Details</Typography>
          <Box>
            {onDuplicate && (
              <Tooltip title="Duplicate Expense">
                <IconButton onClick={handleDuplicate} size="small">
                  <ContentCopy />
                </IconButton>
              </Tooltip>
            )}
            {onEdit && (
              <Tooltip title="Edit Expense">
                <IconButton onClick={handleEdit} size="small">
                  <Edit />
                </IconButton>
              </Tooltip>
            )}
            {onDelete && (
              <Tooltip title="Delete Expense">
                <IconButton onClick={handleDelete} size="small" color="error">
                  <Delete />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title="Close">
              <IconButton onClick={onClose} size="small">
                <Close />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>
      </DialogTitle>
      
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* Basic Information */}
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>
              Basic Information
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
              <Box>
                <Typography variant="subtitle2" color="text.secondary">
                  Description
                </Typography>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {expense.description}
                </Typography>
              </Box>
              <Box>
                <Typography variant="subtitle2" color="text.secondary">
                  Amount
                </Typography>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {formatCurrency(expense.amount, expense.currency || 'USD')}
                </Typography>
              </Box>
              <Box>
                <Typography variant="subtitle2" color="text.secondary">
                  Date
                </Typography>
                <Typography variant="body1">
                  {formatDate(expense.date instanceof Timestamp ? expense.date.toDate() : expense.date)}
                </Typography>
              </Box>
              <Box>
                <Typography variant="subtitle2" color="text.secondary">
                  Category
                </Typography>
                <Typography variant="body1">
                  {expense.category || '—'}
                </Typography>
              </Box>
            </Box>
          </Paper>

          {/* Additional Details */}
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>
              Additional Details
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
              <Box>
                <Typography variant="subtitle2" color="text.secondary">
                  Reimbursable
                </Typography>
                <Chip 
                  label={expense.reimbursable ? 'Yes' : 'No'}
                  color={expense.reimbursable ? 'success' : 'default'}
                  size="small"
                />
              </Box>
              <Box>
                <Typography variant="subtitle2" color="text.secondary">
                  Currency
                </Typography>
                <Typography variant="body1">
                  {expense.currency || 'USD'}
                </Typography>
              </Box>
              {expense.notes && (
                <Box sx={{ gridColumn: { xs: '1', md: '1 / -1' } }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Notes
                  </Typography>
                  <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap' }}>
                    {expense.notes}
                  </Typography>
                </Box>
              )}
            </Box>
          </Paper>

          {/* Recurrence */}
          {expense.recurrenceFrequency && (
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Recurrence
              </Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr 1fr' }, gap: 2 }}>
                <Box>
                  <Typography variant="subtitle2" color="text.secondary">
                    Frequency
                  </Typography>
                  <Chip label={frequencyLabel} color="primary" size="small" variant="outlined" />
                </Box>
                {expense.recurrenceNextDate && (
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary">
                      Next Renewal
                    </Typography>
                    <Chip
                      label={formatDate(
                        expense.recurrenceNextDate instanceof Timestamp
                          ? expense.recurrenceNextDate.toDate()
                          : expense.recurrenceNextDate
                      )}
                      color={getNextDateChipColor()}
                      size="small"
                    />
                  </Box>
                )}
                {expense.recurrenceEndDate && (
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary">
                      End Date
                    </Typography>
                    <Typography variant="body1">
                      {formatDate(
                        expense.recurrenceEndDate instanceof Timestamp
                          ? expense.recurrenceEndDate.toDate()
                          : expense.recurrenceEndDate
                      )}
                    </Typography>
                  </Box>
                )}
              </Box>
            </Paper>
          )}

          {/* Receipt & Documents */}
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>
              Receipt & Documents
            </Typography>
            
            {expense.receipt ? (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Box sx={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: 2, 
                  p: 2, 
                  border: '1px solid', 
                  borderColor: 'divider', 
                  borderRadius: 1,
                  backgroundColor: 'background.paper'
                }}>
                  <Receipt color="primary" />
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 500 }}>
                      {expense.receipt.fileName}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {expense.receipt.contentType} • {(expense.receipt.sizeBytes / 1024 / 1024).toFixed(2)} MB
                    </Typography>
                  </Box>
                  <Tooltip title="Download Receipt">
                    <IconButton onClick={handleDownloadReceipt} color="primary">
                      <Download />
                    </IconButton>
                  </Tooltip>
                </Box>
                
                {/* Preview for images */}
                {expense.receipt.contentType.startsWith('image/') && (
                  <Box sx={{ mt: 2 }}>
                    <Typography variant="subtitle2" gutterBottom>
                      Preview
                    </Typography>
                    <Box 
                      component="img"
                      src={expense.receipt.downloadUrl}
                      alt="Receipt preview"
                      sx={{ 
                        maxWidth: '100%', 
                        maxHeight: 300, 
                        objectFit: 'contain',
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 1
                      }}
                    />
                  </Box>
                )}
              </Box>
            ) : (
              <Box sx={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: 2, 
                p: 3, 
                border: '1px dashed', 
                borderColor: 'divider', 
                borderRadius: 1,
                backgroundColor: 'background.default'
              }}>
                <Receipt color="disabled" />
                <Typography color="text.secondary">
                  No receipt uploaded for this expense
                </Typography>
              </Box>
            )}
          </Paper>

          {/* Metadata */}
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>
              Metadata
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
              <Box>
                <Typography variant="subtitle2" color="text.secondary">
                  Created
                </Typography>
                <Typography variant="body2">
                  {formatDate(expense.createdAt instanceof Timestamp ? expense.createdAt.toDate() : expense.createdAt)}
                </Typography>
              </Box>
              <Box>
                <Typography variant="subtitle2" color="text.secondary">
                  Last Updated
                </Typography>
                <Typography variant="body2">
                  {formatDate(expense.updatedAt instanceof Timestamp ? expense.updatedAt.toDate() : expense.updatedAt)}
                </Typography>
              </Box>
            </Box>
          </Paper>
        </Box>
      </DialogContent>
      
      <DialogActions>
        <Button onClick={onClose}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ExpenseViewModal; 