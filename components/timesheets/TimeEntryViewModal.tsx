import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  IconButton,
  Typography,
  Box,
  Divider,
  Chip,
  Tooltip
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import EditIcon from '@mui/icons-material/Edit';
import ReceiptIcon from '@mui/icons-material/Receipt';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import PauseIcon from '@mui/icons-material/Pause';
import InfoIcon from '@mui/icons-material/Info';
import { Timesheet } from '../../firebase/services/timesheetService';
import { formatDate, formatTime, formatDuration, formatDateTime } from '../../utils/dateFormatter';
import { formatCurrency } from '../../utils/currencyFormatter';
import { roundTimeToInterval } from '../../utils/timeRounding';
import { Timestamp } from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';
import { getOrCreateTenant, type Tenant } from '../../firebase/services/tenantService';

interface TimeEntryViewModalProps {
  open: boolean;
  onClose: () => void;
  timesheet: Timesheet | null;
  onEdit: () => void;
  onCreateInvoice?: () => void;
  clientName?: string;
  projectName?: string;
  hourlyRate?: number;
}

export const TimeEntryViewModal: React.FC<TimeEntryViewModalProps> = ({
  open,
  onClose,
  timesheet,
  onEdit,
  onCreateInvoice,
  clientName,
  projectName,
  hourlyRate = 0
}) => {
  const { currentUser } = useAuth();
  const [tenant, setTenant] = useState<Tenant | null>(null);

  useEffect(() => {
    if (currentUser && open) {
      getOrCreateTenant(currentUser).then(setTenant).catch(console.error);
    }
  }, [currentUser, open]);

  if (!timesheet) return null;
  
  // Convert Timestamp to Date if needed
  const formatTimesheetDate = (date: any) => {
    if (!date) return 'N/A';
    
    if (date instanceof Timestamp) {
      return formatDate(date.toDate());
    }
    
    return formatDate(date);
  };

  // Calculate rounded duration if enabled
  const actualDuration = timesheet.duration;
  const roundingEnabled = tenant?.settings?.enableTimeRounding || false;
  const roundedDuration = roundingEnabled
    ? roundTimeToInterval(
        actualDuration,
        tenant?.settings?.timeRoundingInterval || 15,
        tenant?.settings?.timeRoundingDirection || 'nearest'
      )
    : actualDuration;
  const displayDuration = roundingEnabled ? roundedDuration : actualDuration;
  const hasRoundingDifference = roundingEnabled && Math.abs(roundedDuration - actualDuration) > 0.01;
  
  // Calculate total amount (use rounded duration if rounding is enabled)
  const totalAmount = timesheet.billable ? (displayDuration * hourlyRate) : 0;

  // Option A: derive Start/End from segments when present; else use stored startTime/endTime
  const hasSegments = timesheet.timeSegments && timesheet.timeSegments.length > 0;
  const displayStartTime = hasSegments
    ? (timesheet.timeSegments![0].start instanceof Timestamp
        ? timesheet.timeSegments![0].start.toDate()
        : new Date(timesheet.timeSegments![0].start))
    : (timesheet.startTime
        ? (timesheet.startTime instanceof Timestamp ? timesheet.startTime.toDate() : new Date(timesheet.startTime))
        : null);
  const displayEndTime = hasSegments
    ? (() => {
        const segs = timesheet.timeSegments!;
        const last = segs[segs.length - 1];
        return last.end instanceof Timestamp ? last.end.toDate() : new Date(last.end);
      })()
    : (timesheet.endTime
        ? (timesheet.endTime instanceof Timestamp ? timesheet.endTime.toDate() : new Date(timesheet.endTime))
        : null);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      aria-labelledby="timesheet-view-dialog-title"
    >
      <DialogTitle id="timesheet-view-dialog-title">
        Time Entry Details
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
                  Date
                </Typography>
                <Typography variant="body1">
                  {formatTimesheetDate(timesheet.date)}
                </Typography>
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                <Typography variant="body2" color="text.secondary">
                  Duration
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography variant="body1">
                    {formatDuration(displayDuration)}
                  </Typography>
                  {hasRoundingDifference && (
                    <Tooltip title={`Actual: ${formatDuration(actualDuration)} (rounded for billing)`}>
                      <Chip
                        size="small"
                        icon={<InfoIcon />}
                        label={`Actual: ${formatDuration(actualDuration)}`}
                        variant="outlined"
                        color="info"
                      />
                    </Tooltip>
                  )}
                </Box>
              </Box>
              
              <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                <Typography variant="body2" color="text.secondary">
                  Project
                </Typography>
                <Typography variant="body1">
                  {projectName || 'N/A'}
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
              
              {displayStartTime && displayEndTime && (
                <>
                  <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                    <Typography variant="body2" color="text.secondary">
                      Start Time
                    </Typography>
                    <Typography variant="body1">
                      {formatTime(displayStartTime)}
                    </Typography>
                  </Box>
                  <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                    <Typography variant="body2" color="text.secondary">
                      End Time
                    </Typography>
                    <Typography variant="body1">
                      {formatTime(displayEndTime)}
                    </Typography>
                  </Box>
                </>
              )}
            </Box>
          </Box>
          
          {/* Time Segments - only display if there are multiple segments */}
          {timesheet.timeSegments && timesheet.timeSegments.length > 0 && (
            <Box>
              <Typography variant="subtitle1" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <AccessTimeIcon fontSize="small" />
                Time Tracking History
                <Chip 
                  label={`${timesheet.timeSegments.length} segment${timesheet.timeSegments.length > 1 ? 's' : ''}`} 
                  size="small" 
                  color={timesheet.timeSegments.length > 1 ? 'info' : 'default'}
                />
              </Typography>
              <Divider sx={{ mb: 2 }} />
              
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                {timesheet.timeSegments.map((segment, index) => {
                  const segmentStart = segment.start instanceof Timestamp 
                    ? segment.start.toDate() 
                    : new Date(segment.start);
                  const segmentEnd = segment.end instanceof Timestamp 
                    ? segment.end.toDate() 
                    : new Date(segment.end);
                  
                  const segmentDuration = (segmentEnd.getTime() - segmentStart.getTime()) / (1000 * 60 * 60);
                  
                  return (
                    <Box 
                      key={index}
                      sx={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: 2,
                        p: 1.5,
                        backgroundColor: 'background.default',
                        borderRadius: 1,
                        border: '1px solid',
                        borderColor: 'divider'
                      }}
                    >
                      <Box sx={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center',
                        minWidth: 40,
                        height: 40,
                        borderRadius: '50%',
                        backgroundColor: 'primary.main',
                        color: 'white',
                        fontWeight: 'bold',
                        fontSize: '0.875rem'
                      }}>
                        {index + 1}
                      </Box>
                      
                      <Box sx={{ flex: 1 }}>
                        <Box sx={{ display: 'flex', gap: 3, mb: 0.5 }}>
                          <Box>
                            <Typography variant="caption" color="text.secondary">
                              Start
                            </Typography>
                            <Typography variant="body2" fontWeight="medium">
                              {formatTime(segmentStart)}
                            </Typography>
                          </Box>
                          
                          <Box>
                            <Typography variant="caption" color="text.secondary">
                              End
                            </Typography>
                            <Typography variant="body2" fontWeight="medium">
                              {formatTime(segmentEnd)}
                            </Typography>
                          </Box>
                          
                          <Box>
                            <Typography variant="caption" color="text.secondary">
                              Duration
                            </Typography>
                            <Typography variant="body2" fontWeight="medium">
                              {formatDuration(segmentDuration)}
                            </Typography>
                          </Box>
                        </Box>
                      </Box>
                      
                      {index < (timesheet.timeSegments?.length || 0) - 1 && (
                        <Chip 
                          icon={<PauseIcon />}
                          label="Paused" 
                          size="small" 
                          color="warning" 
                          variant="outlined"
                        />
                      )}
                    </Box>
                  );
                })}
              </Box>
              
              {timesheet.timeSegments.length > 1 && (
                <Box sx={{ mt: 1.5, p: 1.5, backgroundColor: 'info.light', borderRadius: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                  <AccessTimeIcon fontSize="small" sx={{ color: 'info.dark' }} />
                  <Typography variant="body2" color="info.dark">
                    This entry includes {timesheet.timeSegments.length - 1} pause{timesheet.timeSegments.length > 2 ? 's' : ''} during work.
                  </Typography>
                </Box>
              )}
            </Box>
          )}

          {/* Change history */}
          {timesheet.activityLog && timesheet.activityLog.length > 0 && (
            <Box>
              <Typography variant="subtitle1" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <AccessTimeIcon fontSize="small" />
                Change history
                <Chip label={`${timesheet.activityLog.length} edit${timesheet.activityLog.length !== 1 ? 's' : ''}`} size="small" color="default" variant="outlined" />
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                {[...timesheet.activityLog]
                  .sort((a, b) => {
                    const tA = a.time instanceof Date ? a.time.getTime() : new Date(a.time).getTime();
                    const tB = b.time instanceof Date ? b.time.getTime() : new Date(b.time).getTime();
                    return tB - tA;
                  })
                  .map((log, index) => {
                    const logTime = log.time instanceof Date ? log.time : new Date(log.time);
                    return (
                      <Box
                        key={index}
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 2,
                          p: 1.5,
                          backgroundColor: 'background.default',
                          borderRadius: 1,
                          border: '1px solid',
                          borderColor: 'divider'
                        }}
                      >
                        <Typography variant="body2" color="text.secondary">
                          {formatDateTime(logTime)}
                        </Typography>
                        <Typography variant="body2" fontWeight="medium">
                          {log.action}
                        </Typography>
                      </Box>
                    );
                  })}
              </Box>
            </Box>
          )}

          {/* Description */}
          <Box>
            <Typography variant="subtitle1" gutterBottom>
              Description
            </Typography>
            <Divider sx={{ mb: 2 }} />
            
            <Typography variant="body1">
              {timesheet.description}
            </Typography>
          </Box>
          
          {/* Billing Information */}
          <Box>
            <Typography variant="subtitle1" gutterBottom>
              Billing Information
            </Typography>
            <Divider sx={{ mb: 2 }} />
            
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
              <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                <Typography variant="body2" color="text.secondary">
                  Billable
                </Typography>
                <Chip 
                  label={timesheet.billable ? 'Yes' : 'No'} 
                  color={timesheet.billable ? 'primary' : 'default'} 
                  size="small"
                />
              </Box>
              
              {timesheet.billable && (
                <>
                  <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                    <Typography variant="body2" color="text.secondary">
                      Invoiced
                    </Typography>
                    <Chip 
                      label={timesheet.invoiced ? 'Yes' : 'No'} 
                      color={timesheet.invoiced ? 'success' : 'warning'} 
                      size="small"
                    />
                  </Box>
                  
                  <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                    <Typography variant="body2" color="text.secondary">
                      Hourly Rate
                    </Typography>
                    <Typography variant="body1">
                      {formatCurrency(hourlyRate)}
                    </Typography>
                  </Box>
                  
                  <Box sx={{ flexBasis: { xs: '100%', md: '48%' } }}>
                    <Typography variant="body2" color="text.secondary">
                      Total Amount
                    </Typography>
                    <Typography variant="body1" fontWeight="bold">
                      {formatCurrency(totalAmount)}
                    </Typography>
                  </Box>
                </>
              )}
            </Box>
          </Box>
          
          {/* Notes - only display if there are notes */}
          {timesheet.notes && (
            <Box>
              <Typography variant="subtitle1" gutterBottom>
                Notes
              </Typography>
              <Divider sx={{ mb: 2 }} />
              
              <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap' }}>
                {timesheet.notes}
              </Typography>
            </Box>
          )}
        </Box>
      </DialogContent>

      <DialogActions sx={{ p: 2, justifyContent: 'space-between' }}>
        <Box>
          {timesheet.billable && !timesheet.invoiced && onCreateInvoice && (
            <Button 
              onClick={onCreateInvoice} 
              startIcon={<ReceiptIcon />}
              color="primary"
              variant="outlined"
              sx={{ mr: 1 }}
            >
              Create Invoice
            </Button>
          )}
          {!timesheet.invoiced && (
            <Button 
              onClick={onEdit} 
              startIcon={<EditIcon />}
              color="primary"
            >
              Edit Entry
            </Button>
          )}
        </Box>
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