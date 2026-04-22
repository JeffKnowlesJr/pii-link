import React, { useState, useEffect, useRef } from 'react';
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
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Typography,
  Switch,
  Divider,
  Chip,
  Autocomplete,
  ToggleButtonGroup,
  ToggleButton,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import TimerIcon from '@mui/icons-material/Timer';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import StopIcon from '@mui/icons-material/Stop';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SaveIcon from '@mui/icons-material/Save';
import { SegmentEditor } from './time-entry/SegmentEditor';
import { addTimesheet, updateTimesheet, resolveRate } from '../../firebase/services/timesheetService';
import type { RateType } from '../../types/timesheet';
import { isOnline, enqueueTimesheetEntry } from '../../utils/offlineQueue';
import { useSnackbar } from 'notistack';
import { useAuth } from '../../contexts/AuthContext';
import { getActiveProjects, Project } from '../../firebase/services/projectService';
import { getClients, Client } from '../../firebase/services/clientService';
import type { Timesheet } from '../../firebase/services/timesheetService';
import { formatElapsedSeconds } from '../../utils/dateFormatter';

interface TimeEntryModalProps {
  open: boolean;
  onClose: () => void;
  onSaveSuccess: (newEntry: Timesheet) => void; // Callback with the newly saved entry
  user: User | null;
  projectId?: string;
  clientId?: string;
  initialData?: Partial<Timesheet>;
}

export const TimeEntryModal: React.FC<TimeEntryModalProps> = ({
  open,
  onClose,
  onSaveSuccess,
  user,
  projectId,
  clientId,
  initialData
}) => {
  const { enqueueSnackbar } = useSnackbar();
  const { tenant } = useAuth();
  // Form state
  const [description, setDescription] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [duration, setDuration] = useState('');
  const [timerClientId, setTimerClientId] = useState(clientId || '');
  const [timerProjectId, setTimerProjectId] = useState(projectId || '');
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [billable, setBillable] = useState(true);
  const [rateType, setRateType] = useState<RateType>('standard');
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  // When editing: one row per segment (start/end as "HH:mm")
  const [segments, setSegments] = useState<Array<{ start: string; end: string }>>([{ start: '', end: '' }]);
  
  // Timer state
  const [isRunning, setIsRunning] = useState(false);
  const [timerStartTime, setTimerStartTime] = useState<Date | null>(null);
  const [elapsedTime, setElapsedTime] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  
  // UI state
  const [loading, setLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Initialize form with today's date
  useEffect(() => {
    const today = new Date().toISOString().split('T')[0];
    setSelectedDate(today);
  }, [open]);

  const dateToTimeStr = (d: Date): string => {
    const date = d instanceof Date ? d : new Date(d);
    return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
  };

  // Initialize form with initial data when editing
  useEffect(() => {
    if (initialData && open) {
      if (initialData.description) setDescription(initialData.description);
      if (initialData.notes) setNotes(initialData.notes || '');
      if (initialData.tags) setTags(initialData.tags);

      if (initialData.date) {
        const date = initialData.date instanceof Date ? initialData.date : new Date(initialData.date);
        setSelectedDate(date.toISOString().split('T')[0]);
      }

      if (initialData.projectId) setTimerProjectId(initialData.projectId);
      if (initialData.clientId) setTimerClientId(initialData.clientId);
      if (initialData.billable !== undefined) setBillable(initialData.billable);

      if (initialData.id) {
        // Edit mode: load segments
        if (initialData.timeSegments && initialData.timeSegments.length > 0) {
          setSegments(initialData.timeSegments.map(seg => ({
            start: dateToTimeStr(seg.start),
            end: dateToTimeStr(seg.end)
          })));
        } else {
          const start = initialData.startTime ? dateToTimeStr(initialData.startTime) : '';
          const end = initialData.endTime ? dateToTimeStr(initialData.endTime) : '';
          setSegments([{ start, end }]);
        }
      } else {
        setSegments([{ start: '', end: '' }]);
      }

      // Single start/end/duration for create mode and timer
      if (initialData.startTime && initialData.endTime) {
        setStartTime(dateToTimeStr(initialData.startTime));
        setEndTime(dateToTimeStr(initialData.endTime));
      }
      if (initialData.duration != null) setDuration(initialData.duration.toString());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialData, open]);

  // Reset form when modal closes
  useEffect(() => {
    if (!open) {
      resetForm();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Fetch projects and clients when modal opens
  useEffect(() => {
    if (!user || !open) return;
    
    const fetchData = async () => {
      setLoading(true);
      try {
        const [projectsData, clientsData] = await Promise.all([
          getActiveProjects(user),
          getClients(user, true)
        ]);
        setProjects(projectsData);
        setClients(clientsData);
        
        // Auto-select client if project is selected and has a client reference
        if (timerProjectId && !timerClientId) {
          const selectedProject = projectsData.find(p => p.id === timerProjectId);
          if (selectedProject?.clientId) {
            setTimerClientId(selectedProject.clientId);
          }
        }
      } catch (err) {
        console.error('Error fetching projects/clients:', err);
        setSubmitError('Failed to load projects or clients');
      } finally {
        setLoading(false);
      }
    };
    
    fetchData();
  }, [user, open, timerProjectId, timerClientId]);

  // Timer logic
  useEffect(() => {
    if (isRunning && timerStartTime) {
      timerRef.current = setInterval(() => {
        const now = new Date();
        const start = timerStartTime;
        setElapsedTime(Math.floor((now.getTime() - start.getTime()) / 1000));
      }, 1000);
    } else if (!isRunning && timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isRunning, timerStartTime]);

  // Update duration when start/end times change
  useEffect(() => {
    if (startTime && endTime && !isRunning) {
      const [startHours, startMinutes] = startTime.split(':').map(Number);
      const [endHours, endMinutes] = endTime.split(':').map(Number);
      
      // Create date objects for comparison
      const startDate = new Date();
      startDate.setHours(startHours, startMinutes, 0, 0);
      
      const endDate = new Date();
      endDate.setHours(endHours, endMinutes, 0, 0);
      
      // Handle case where end time is on the next day
      if (endDate < startDate) {
        endDate.setDate(endDate.getDate() + 1);
      }
      
      // Calculate duration in hours
      const durationHours = (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60);
      setDuration(durationHours.toFixed(2));
    }
  }, [startTime, endTime, isRunning]);

  // Handle timer controls
  // (Timer UI not modified for retainer logic; classification handled in service layer if needed)
  const startTimer = () => {
    const now = new Date();
    setTimerStartTime(now);
    setIsRunning(true);
    setElapsedTime(0);
  };

  const stopTimer = () => {
    if (!isRunning || !timerStartTime) return;
    setIsRunning(false);
  };

  const clearTimer = () => {
    if (isRunning) {
      stopTimer();
    }
    setElapsedTime(0);
    setTimerStartTime(null);
  };

  const logTimerTime = () => {
    if (!timerStartTime || elapsedTime === 0) {
      setSubmitError("No time to log. Please start and use the timer first.");
      return;
    }
    
    // Calculate times
    const now = new Date();
    const startTimeDate = new Date(now.getTime() - (elapsedTime * 1000));
    
    // Set the times in the form
    setEndTime(formatTimeFromDate(now));
    setStartTime(formatTimeFromDate(startTimeDate));
    
    // Set duration
    const durationHours = elapsedTime / 3600;
    setDuration(durationHours.toFixed(2));
    
    // Clear the timer
    clearTimer();
  };

  // Helper to format Date as HH:MM for time input
  const formatTimeFromDate = (date: Date): string => {
    return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
  };


  // Handle project selection
  const handleProjectChange = (event: React.ChangeEvent<{ value: unknown }> | any) => {
    const newProjectId = event.target.value as string;
    setTimerProjectId(newProjectId);
    
    // Auto-select associated client
    const selectedProject = projects.find(p => p.id === newProjectId);
    if (selectedProject?.clientId) {
      setTimerClientId(selectedProject.clientId);
    }
  };

  // Reset the form
  const resetForm = () => {
    setDescription('');
    setSelectedDate(new Date().toISOString().split('T')[0]);
    setStartTime('');
    setEndTime('');
    setDuration('');
    setSegments([{ start: '', end: '' }]);
    setTimerProjectId(projectId || '');
    setTimerClientId(clientId || '');
    setBillable(true);
    setRateType('standard');
    setNotes('');
    setTags([]);
    setIsRunning(false);
    setTimerStartTime(null);
    setElapsedTime(0);
    setSubmitError(null);
    setIsSubmitting(false);
  };

  const setSegmentAt = (index: number, field: 'start' | 'end', value: string) => {
    setSegments(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const addSegment = () => {
    setSegments(prev => [...prev, { start: '', end: '' }]);
  };

  const removeSegment = (index: number) => {
    if (segments.length <= 1) return;
    setSegments(prev => prev.filter((_, i) => i !== index));
  };

  // Handle form submission
  const handleSubmit = async () => {
    if (!user) {
      setSubmitError("Authentication error. Please log in again.");
      return;
    }

    // Stop timer if it's running
    if (isRunning) {
      await stopTimer();
    }

    // Check required fields
    if (!description || !selectedDate || !timerProjectId || !timerClientId) {
      setSubmitError("Please fill all required fields (description, date, project, and client).");
      return;
    }

    const [year, month, day] = selectedDate.split('-').map(num => parseInt(num, 10));
    const dateObj = new Date(year, month - 1, day, 12, 0, 0);

    // Robust "HH:mm" or "HH:mm:ss" parser — guards against NaN from split/Number
    const timeStrToDate = (timeStr: string): Date => {
      const parts = timeStr.split(':').map(Number);
      const h = Number.isFinite(parts[0]) ? parts[0] : 0;
      const m = Number.isFinite(parts[1]) ? parts[1] : 0;
      const s = Number.isFinite(parts[2]) ? parts[2] : 0;
      const d = new Date(dateObj);
      d.setHours(h, m, s, 0);
      return d;
    };

    if (initialData?.id) {
      // Edit: require at least one segment with both start and end
      const validSegments = segments.filter(s => s.start && s.end);
      if (validSegments.length === 0) {
        setSubmitError('Please provide start and end time for at least one segment.');
        return;
      }
      // Validate that the segments produce a positive duration
      const previewDuration = validSegments.reduce((sum, s) => {
        const startD = timeStrToDate(s.start);
        const endD = timeStrToDate(s.end);
        const adjustedEnd = endD <= startD
          ? new Date(endD.getTime() + 24 * 60 * 60 * 1000)
          : endD;
        return sum + (adjustedEnd.getTime() - startD.getTime()) / (1000 * 60 * 60);
      }, 0);
      if (previewDuration <= 0) {
        setSubmitError('Total hours computed from segments is 0. Please check that end times are after start times.');
        return;
      }
    } else {
      if (!duration && (!startTime || !endTime)) {
        setSubmitError('Please either specify duration or provide start and end times.');
        return;
      }
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const activeProject = projects.find(p => p.id === timerProjectId);
      const activeClient = clients.find(c => c.id === timerClientId);
      const { rate: appliedRate, source: rateSource } = resolveRate(
        activeProject,
        activeClient,
        tenant?.settings ?? undefined,
        rateType
      );

      const baseData = {
        projectId: timerProjectId,
        clientId: timerClientId,
        date: dateObj,
        description,
        billable,
        invoiced: initialData?.invoiced ?? false,
        rateType,
        appliedRate,
        rateSource,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        ...(tags.length > 0 ? { tags } : {})
      };

      if (initialData?.id) {
        const timeSegmentsForSave = segments
          .filter(s => s.start && s.end)
          .map(s => {
            const startDate = timeStrToDate(s.start);
            const endDate = timeStrToDate(s.end);
            if (endDate <= startDate) endDate.setDate(endDate.getDate() + 1);
            return { start: startDate, end: endDate };
          });
        const computedDuration = timeSegmentsForSave.reduce(
          (sum, seg) => sum + (seg.end.getTime() - seg.start.getTime()) / (1000 * 60 * 60),
          0
        );
        const timesheetData = { ...baseData, timeSegments: timeSegmentsForSave, duration: computedDuration };
        await updateTimesheet(initialData.id, timesheetData, user);
        const updatedEntryData: Timesheet = {
          ...baseData,
          id: initialData.id,
          userId: initialData.userId || user.uid,
          timeSegments: timeSegmentsForSave,
          duration: computedDuration,
          createdAt: initialData.createdAt || new Date(),
          updatedAt: new Date()
        } as Timesheet;
        onSaveSuccess(updatedEntryData);
      } else {
        let startTimeObj: Date | undefined;
        let endTimeObj: Date | undefined;
        if (startTime && endTime) {
          startTimeObj = timeStrToDate(startTime);
          endTimeObj = timeStrToDate(endTime);
          if (endTimeObj <= startTimeObj) endTimeObj.setDate(endTimeObj.getDate() + 1);
        }
        const timeSegmentsForCreate = startTimeObj && endTimeObj
          ? [{ start: startTimeObj, end: endTimeObj }]
          : undefined;
        const durationHours = timeSegmentsForCreate
          ? (timeSegmentsForCreate[0].end.getTime() - timeSegmentsForCreate[0].start.getTime()) / (1000 * 60 * 60)
          : parseFloat(duration);
        const timesheetData = {
          ...baseData,
          duration: durationHours,
          ...(timeSegmentsForCreate ? { timeSegments: timeSegmentsForCreate } : {}),
          ...(startTimeObj ? { startTime: startTimeObj } : {}),
          ...(endTimeObj ? { endTime: endTimeObj } : {})
        };
        if (!isOnline()) {
          // Store offline and return a synthetic entry
          const offlineId = enqueueTimesheetEntry(timesheetData as unknown as Record<string, unknown>);
          enqueueSnackbar('Saved offline — will sync when connected', { variant: 'info' });
          const offlineEntry: Timesheet = {
            ...baseData,
            id: offlineId,
            userId: user.uid,
            duration: durationHours,
            timeSegments: timeSegmentsForCreate,
            startTime: startTimeObj,
            endTime: endTimeObj,
            createdAt: new Date(),
            updatedAt: new Date()
          } as Timesheet;
          onSaveSuccess(offlineEntry);
        } else {
          const newEntryId = await addTimesheet(timesheetData as any, user);
          const newEntryData: Timesheet = {
            ...baseData,
            id: newEntryId,
            userId: user.uid,
            duration: durationHours,
            timeSegments: timeSegmentsForCreate,
            startTime: startTimeObj,
            endTime: endTimeObj,
            createdAt: new Date(),
            updatedAt: new Date()
          } as Timesheet;
          onSaveSuccess(newEntryData);
        }
      }

      handleClose();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to save time entry.";
      if (process.env.NODE_ENV !== 'production') {
        console.error("Error submitting time entry:", error);
      }
      setSubmitError(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle modal close
  const handleClose = () => {
    // Stop timer if running
    if (isRunning && timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
      setIsRunning(false);
    }
    
    resetForm();
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="md"
      fullWidth
      aria-labelledby="time-entry-dialog-title"
    >
      <DialogTitle id="time-entry-dialog-title">
        {initialData ? 'Edit Time Entry' : 'Add New Time Entry'}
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
          {/* Description Field - Always visible and required */}
          <TextField
            label="What are you working on?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            fullWidth
            required
            variant="outlined"
            placeholder="Description of your task..."
            error={!description && isSubmitting}
            helperText={!description && isSubmitting ? "Description is required" : ""}
          />
          
          {/* Project and Client Selection */}
          <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 2 }}>
            <FormControl fullWidth required error={!timerProjectId && isSubmitting}>
              <InputLabel id="project-label">Project</InputLabel>
              <Select
                labelId="project-label"
                value={timerProjectId}
                onChange={handleProjectChange}
                label="Project"
                disabled={loading}
              >
                <MenuItem value="" disabled>-- Select Project --</MenuItem>
                {projects
                  .filter(project => !timerClientId || project.clientId === timerClientId)
                  .map(project => (
                    <MenuItem key={project.id} value={project.id}>{project.name}</MenuItem>
                  ))
                }
              </Select>
            </FormControl>
            
            <FormControl fullWidth required error={!timerClientId && isSubmitting}>
              <InputLabel id="client-label">Client</InputLabel>
              <Select
                labelId="client-label"
                value={timerClientId}
                onChange={(e) => setTimerClientId(e.target.value as string)}
                label="Client"
                disabled={loading}
              >
                <MenuItem value="" disabled>-- Select Client --</MenuItem>
                {clients.map(client => (
                  <MenuItem key={client.id} value={client.id}>{client.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
          
          {/* Date Picker */}
          <TextField
            fullWidth
            id="date"
            name="date"
            label="Date"
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
            variant="outlined"
            required
          />
          
          <Divider />
          
          {/* Compact Timer */}
          <Box sx={{ 
            p: 2, 
            display: 'flex', 
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2,
            bgcolor: 'background.paper',
            borderRadius: 1,
            border: '1px solid',
            borderColor: 'divider'
          }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <TimerIcon color="primary" fontSize="small" />
              <Typography 
                variant="h6" 
                sx={{ 
                  fontFamily: 'monospace',
                  color: isRunning ? 'success.main' : 'text.primary',
                  fontWeight: 'bold'
                }}
              >
                {formatElapsedSeconds(elapsedTime)}
              </Typography>
            </Box>
            
            <Box sx={{ display: 'flex', gap: 1 }}>
              {!isRunning ? (
                <Button
                  variant="contained"
                  color="primary"
                  size="small"
                  startIcon={<PlayArrowIcon />}
                  onClick={startTimer}
                  disabled={isSubmitting}
                >
                  Start
                </Button>
              ) : (
                <Button
                  variant="contained"
                  color="error"
                  size="small"
                  startIcon={<StopIcon />}
                  onClick={stopTimer}
                >
                  Stop
                </Button>
              )}
              
              <Button
                variant="outlined"
                color="inherit"
                size="small"
                startIcon={<RestartAltIcon />}
                onClick={clearTimer}
                disabled={isRunning || elapsedTime === 0}
              >
                Clear
              </Button>
              
              <Button
                variant="outlined"
                color="success"
                size="small"
                startIcon={<SaveIcon />}
                onClick={logTimerTime}
                disabled={isRunning || elapsedTime === 0}
              >
                Log
              </Button>
            </Box>
          </Box>
          
          {/* Time: segment-based when editing, single block when creating */}
          {initialData?.id ? (
            <SegmentEditor
              segments={segments}
              onSegmentChange={setSegmentAt}
              onAddSegment={addSegment}
              onRemoveSegment={removeSegment}
            />
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 2 }}>
                <TextField
                  fullWidth
                  label="Start Time"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                  variant="outlined"
                />
                <TextField
                  fullWidth
                  label="End Time"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                  variant="outlined"
                />
                <TextField
                  fullWidth
                  label="Duration (hours)"
                  type="number"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  variant="outlined"
                  InputProps={{ inputProps: { min: 0, step: 0.25 } }}
                  helperText="Will auto-calculate from times if provided"
                />
              </Box>
            </Box>
          )}
          
          {/* Additional Options */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'wrap' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography>Billable</Typography>
              <Switch
                checked={billable}
                onChange={(e) => setBillable(e.target.checked)}
              />
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography variant="body2" color="text.secondary">Rate Type:</Typography>
              <ToggleButtonGroup
                value={rateType}
                exclusive
                size="small"
                onChange={(_, val) => { if (val) setRateType(val as RateType); }}
                aria-label="Rate type"
              >
                <ToggleButton value="standard" aria-label="Standard rate">Standard</ToggleButton>
                <ToggleButton value="travel" aria-label="Travel rate">Travel</ToggleButton>
              </ToggleButtonGroup>
            </Box>
          </Box>
          
          {/* Notes */}
          <TextField
            fullWidth
            label="Notes (Optional)"
            multiline
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            variant="outlined"
            placeholder="Add any additional information about this time entry..."
          />

          {/* Tags */}
          <Autocomplete
            multiple
            freeSolo
            options={[]}
            value={tags}
            onChange={(_, newValue) => setTags(newValue as string[])}
            renderTags={(value, getTagProps) =>
              value.map((option, index) => (
                <Chip variant="outlined" label={option} size="small" {...getTagProps({ index })} key={option} />
              ))
            }
            renderInput={(params) => (
              <TextField
                {...params}
                label="Tags (Optional)"
                placeholder="Add tags and press Enter..."
                variant="outlined"
                helperText="Type a tag and press Enter to add it"
              />
            )}
          />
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
          disabled={isSubmitting || isRunning}
          startIcon={isSubmitting ? <CircularProgress size={20} color="inherit" /> : null}
        >
          {isSubmitting ? 'Saving...' : (initialData ? 'Update Entry' : 'Save Entry')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}; 