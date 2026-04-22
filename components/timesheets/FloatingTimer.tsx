import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { 
  Box, 
  Typography, 
  Button, 
  TextField, 
  CircularProgress, 
  Alert, 
  Paper, 
  Slide, 
  IconButton,
  Fade,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  SelectChangeEvent,
  Switch,
  Divider,
  Chip,
  ToggleButtonGroup,
  ToggleButton,
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
// import StopIcon from '@mui/icons-material/Stop';
import PauseIcon from '@mui/icons-material/Pause';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SaveIcon from '@mui/icons-material/Save';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import { addTimesheet } from '../../firebase/services/timesheetService';
import { getActiveProjects, Project } from '../../firebase/services/projectService';
import { resolveRate } from '../../firebase/services/timesheetService';
import type { RateType } from '../../types/timesheet';
import { getClients, Client } from '../../firebase/services/clientService';
import { getOrCreateTenant, type Tenant } from '../../firebase/services/tenantService';
import { dateAtNoonInTimezone } from '../../utils/dateTimezone';
import { formatElapsedSeconds } from '../../utils/dateFormatter';
import { useTimeTracking } from '../../contexts/TimeTrackingContext';
import { useAuth } from '../../contexts/AuthContext';

interface FloatingTimerProps {
  user: User | null;
}

export const FloatingTimer: React.FC<FloatingTimerProps> = ({ user }) => {
  const { systemRole, tenantEnabled } = useAuth();
  const isRestricted = !tenantEnabled && (systemRole === 'noAccess' || !systemRole);
  // UI state
  const [isExpanded, setIsExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  
  // Data
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  
  // Form fields (local versions that sync with context)
  const [localDescription, setLocalDescription] = useState('');
  const [localProjectId, setLocalProjectId] = useState('');
  const [localClientId, setLocalClientId] = useState('');
  const [localRateType, setLocalRateType] = useState<RateType>('standard');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  
  // Get time tracking state from context
  const { 
    isTimerActive, 
    elapsedTime, 
    description, 
    projectId, 
    clientId,
    notes,
    billable,
    startTime,
    timeSegments,
    startTimer, 
    pauseTimer,
    resumeTimer,
    stopTimer,
    resetTimer,
    updateTimerData
  } = useTimeTracking();

  // Load data on mount
  useEffect(() => {
    if (!user) return;
    
    const fetchData = async () => {
      setDataLoading(true);
      try {
        const [projectsData, clientsData, tenantData] = await Promise.all([
          getActiveProjects(user),
          getClients(user, true),
          getOrCreateTenant(user)
        ]);
        setProjects(projectsData);
        setClients(clientsData);
        setTenant(tenantData);
      } catch (err) {
        console.error('Error fetching data:', err);
      } finally {
        setDataLoading(false);
      }
    };
    
    fetchData();
  }, [user]);

  // Sync local form with context (context/Firestore is source of truth).
  // Never overwrite project/client/notes/billable while the form is expanded so user edits always stick.
  useEffect(() => {
    setLocalDescription(description);
    if (!isExpanded) {
      setLocalProjectId(projectId ?? '');
      setLocalClientId(clientId ?? '');
    }
  }, [description, projectId, clientId, isExpanded]);

  // Add an effect to auto-clear error messages
  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        setError(null);
      }, 3000); // 3 seconds
      
      return () => clearTimeout(timer);
    }
  }, [error]);

  const toggleExpand = () => {
    setIsExpanded(!isExpanded);
  };

  const handleStartTimer = () => {
    // If we have an elapsed time or existing segments, we're resuming
    if ((elapsedTime > 0 || timeSegments.length > 0) && !isTimerActive) {
      resumeTimer();
    } else {
      // Otherwise we're starting from scratch
      setError(null);
      startTimer(localDescription, localProjectId, localClientId, notes, billable);
    }
  };

  const handlePauseTimer = () => {
    if (!isTimerActive) return;
    
    setError(null);
    pauseTimer();
  };

  // const handleStopTimer = () => {
  //   if (!startTime) {
  //     return;
  //   }
  //   
  //   setError(null);
  //   stopTimer();
  // };

  // Function that only resets the timer but keeps form data
  const handleResetTimer = () => {
    resetTimer();
    
    // Only reset elapsed time, not the form fields
    setError(null);
    setSuccess(false);
  };

  // Keep this function for clearing the entire form
  const handleClearForm = () => {
    setLocalDescription('');
    setLocalProjectId('');
    setLocalClientId('');
    setSelectedDate(new Date().toISOString().split('T')[0]);
    updateTimerData({ description: '', projectId: '', clientId: '', notes: '', billable: true });
    setError(null);
    setSuccess(false);
  };

  const handleSaveEntry = async () => {
    if (!user) {
      setError('User not authenticated');
      return;
    }
    
    // Require description and project/client selection regardless of timer state
    if (!localDescription) {
      setError('Please enter a description of what you are working on');
      return;
    }
    
    if (!localProjectId || !localClientId) {
      setError('Please select a project and client');
      return;
    }
    
    setLoading(true);
    
    try {
      let durationHours = 0;
      let startTimeObj: Date | null = null;
      const endTimeObj = new Date();
      
      // Calculate duration and determine start time from time segments
      if (timeSegments.length > 0) {
        // Find earliest start time from all segments
        const sortedSegments = [...timeSegments].sort(
          (a, b) => a.start.getTime() - b.start.getTime()
        );
        
        startTimeObj = sortedSegments[0].start;
        
        // Calculate total duration from all segments
        const totalSeconds = timeSegments.reduce((sum, segment) => {
          const endTime = segment.end || (isTimerActive && segment === timeSegments[timeSegments.length - 1] 
            ? new Date() : segment.start);
          return sum + (endTime.getTime() - segment.start.getTime()) / 1000;
        }, 0);
        
        durationHours = totalSeconds / 3600; // Convert seconds to hours
      } else if (startTime) {
        // Fallback to using startTime if no segments (shouldn't normally occur)
        startTimeObj = startTime;
        durationHours = (endTimeObj.getTime() - startTime.getTime()) / (1000 * 60 * 60);
      } else {
        // For manual entry, just use the current time (will show as 0 duration)
        startTimeObj = endTimeObj;
      }
      
      // Build date in tenant timezone so the stored date matches the chosen calendar day
      const dateObj = dateAtNoonInTimezone(selectedDate, tenant?.settings?.timezone);
      
      // Prepare time segments for database - ensure all segments have end times
      const firestoreSegments = timeSegments.length > 0 ? timeSegments.map(seg => ({
        start: seg.start,
        end: seg.end || (isTimerActive ? new Date() : seg.start)
      })) : undefined;
      
      // Resolve and snapshot the rate at save time
      const activeProject = projects.find(p => p.id === localProjectId);
      const activeClient = clients.find(c => c.id === localClientId);
      const { rate: appliedRate, source: rateSource } = resolveRate(
        activeProject,
        activeClient,
        tenant?.settings ?? undefined,
        localRateType
      );

      // Save timesheet entry
      await addTimesheet({
        projectId: localProjectId,
        clientId: localClientId,
        date: dateObj,
        startTime: startTimeObj,
        endTime: endTimeObj,
        duration: durationHours,
        description: localDescription,
        billable,
        invoiced: false,
        rateType: localRateType,
        appliedRate,
        rateSource,
        ...(notes.trim() && { notes: notes.trim() }),
        timeSegments: firestoreSegments
      }, user);
      
      // Stop timer - deletes Firestore doc and resets context state.
      // Do NOT call handleClearForm() here: it calls updateTimerData() which would
      // re-create the Firestore doc that stopTimer just deleted (stale closure bug).
      stopTimer();

      // Reset local form state directly
      setLocalDescription('');
      setLocalProjectId('');
      setLocalClientId('');
      setLocalRateType('standard');
      setSelectedDate(new Date().toISOString().split('T')[0]);
      setError(null);

      // Show success message
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
      }, 3000);
    } catch (err: any) {
      console.error('Error saving timer entry:', err);
      setError(err.message || 'Failed to save time entry');
    } finally {
      setLoading(false);
    }
  };

  // Handle project selection change
  const handleProjectChange = (event: SelectChangeEvent<string>) => {
    const newProjectId = (event.target.value ?? '') as string;
    setLocalProjectId(newProjectId);
    const selectedProject = projects.find(p => p.id === newProjectId);
    const newClientId = selectedProject?.clientId ?? '';
    setLocalClientId(newClientId);
    updateTimerData({ projectId: newProjectId, clientId: newClientId });
  };

  // If no user or restricted role, don't show the timer
  if (!user || isRestricted) return null;

  return (
    <Box
      sx={{
        position: 'fixed',
        bottom: 20,
        right: 20,
        zIndex: 1000,
        transition: 'all 0.3s ease',
        maxWidth: isExpanded ? { xs: 350, md: 550 } : 140,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end'
      }}
    >
      {/* Collapsed view */}
      <Fade in={!isExpanded && !isTimerActive && timeSegments.length === 0}>
        <Box sx={{ display: (isExpanded || timeSegments.length > 0) ? 'none' : 'block', width: '100%' }}>
          <Button
            variant="contained"
            color="primary"
            startIcon={<AccessTimeIcon />}
            onClick={toggleExpand}
            sx={{ borderRadius: 50 }}
            fullWidth
          >
            Track Time
          </Button>
        </Box>
      </Fade>

      {/* Running timer collapsed view - Update to show only time and icon */}
      <Fade in={!isExpanded && isTimerActive}>
        <Paper
          elevation={3}
          sx={{
            display: isExpanded ? 'none' : 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 1,
            borderRadius: 50,
            bgcolor: 'success.main',
            color: 'success.contrastText',
            width: '100%',
            cursor: 'pointer'
          }}
          onClick={toggleExpand}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, ml: 1 }}>
            <AccessTimeIcon fontSize="small" />
            <Typography variant="body2" sx={{ fontFamily: 'monospace', fontWeight: 'bold' }}>
              {formatElapsedSeconds(elapsedTime)}
            </Typography>
          </Box>
          <IconButton size="small" color="inherit">
            <ExpandMoreIcon />
          </IconButton>
        </Paper>
      </Fade>

      {/* Paused timer collapsed view */}
      <Fade in={!isExpanded && !isTimerActive && timeSegments.length > 0}>
        <Paper
          elevation={3}
          sx={{
            display: isExpanded ? 'none' : 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 1,
            borderRadius: 50,
            bgcolor: 'warning.main',
            color: 'warning.contrastText',
            width: '100%',
            cursor: 'pointer'
          }}
          onClick={toggleExpand}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, ml: 1 }}>
            <AccessTimeIcon fontSize="small" />
            <Typography variant="body2" sx={{ fontFamily: 'monospace', fontWeight: 'bold' }}>
              {formatElapsedSeconds(elapsedTime)} (Paused)
            </Typography>
          </Box>
          <IconButton size="small" color="inherit">
            <ExpandMoreIcon />
          </IconButton>
        </Paper>
      </Fade>

      {/* Expanded view */}
      <Slide direction="up" in={isExpanded} mountOnEnter unmountOnExit>
        <Paper
          elevation={3}
          sx={{
            p: 2,
            borderRadius: 2,
            width: '100%',
            maxWidth: { xs: 350, md: 550 },
            maxHeight: '80vh',
            overflow: 'auto'
          }}
        >
          <Box 
            sx={{ 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center', 
              mb: 2,
              cursor: 'pointer', 
              '&:hover': { bgcolor: 'action.hover' },
              p: 1,
              borderRadius: 1
            }}
            onClick={toggleExpand}
          >
            <Typography variant="subtitle1" fontWeight="bold">
              {isTimerActive ? 'Timer Running' : 'Track Time'}
            </Typography>
            <IconButton 
              size="small" 
              onClick={(e) => {
                e.stopPropagation();
                toggleExpand();
              }}
              sx={{ 
                color: 'text.secondary',
                '&:hover': { color: 'primary.main' }
              }}
            >
              <ExpandLessIcon />
            </IconButton>
          </Box>

          {/* Timer Display and Controls */}
          <Box sx={{ 
            display: 'flex', 
            flexDirection: { xs: 'column', md: 'row' }, 
            gap: 2, 
            mb: 3,
            backgroundColor: 'background.paper',
            p: 2,
            borderRadius: 1,
            border: '1px solid',
            borderColor: 'divider'
          }}>
            {/* Timer Display and Controls in the same row */}
            <Box sx={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center', 
              gap: 2,
              width: '100%'
            }}>
              {/* Timer Display */}
              <Box
                sx={{
                  backgroundColor: isTimerActive ? 'success.light' : elapsedTime > 0 ? 'warning.light' : 'action.disabledBackground',
                  color: isTimerActive ? 'success.contrastText' : elapsedTime > 0 ? 'warning.contrastText' : 'text.primary',
                  borderRadius: 1,
                  p: 1,
                  minWidth: '140px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Typography variant="h5" component="div" sx={{ fontFamily: 'monospace', fontWeight: 'bold' }}>
                  {formatElapsedSeconds(elapsedTime)}
                </Typography>
              </Box>
              
              {/* Time segments indicator (only when there are multiple segments) */}
              {timeSegments.length > 1 && (
                <Chip 
                  size="small" 
                  color={isTimerActive ? "success" : "warning"} 
                  label={`${timeSegments.length} time periods`} 
                  sx={{ ml: -1 }}
                />
              )}
              
              {/* Rounding indicator */}
              {tenant?.settings?.enableTimeRounding && (
                <Chip 
                  size="small" 
                  label={`${tenant.settings.timeRoundingInterval}min rounding`}
                  variant="outlined"
                  color="info"
                  sx={{ ml: 1 }}
                />
              )}
              
              {/* Timer Controls right next to the timer */}
              <Box sx={{ 
                display: 'flex', 
                gap: 1,
                alignItems: 'center'
              }}>
                {!isTimerActive ? (
                  <Button
                    onClick={handleStartTimer}
                    disabled={loading}
                    variant="contained"
                    color="primary"
                    size="small"
                    startIcon={<PlayArrowIcon />}
                  >
                    {timeSegments.length > 0 ? 'Resume' : 'Start'}
                  </Button>
                ) : (
                  <Button
                    onClick={handlePauseTimer}
                    variant="outlined"
                    color="warning"
                    size="small"
                    startIcon={<PauseIcon />}
                    disabled={loading}
                  >
                    Pause
                  </Button>
                )}
                <Button
                  onClick={handleResetTimer}
                  variant="outlined"
                  color="error"
                  size="small"
                  startIcon={<RestartAltIcon />}
                  disabled={loading || isTimerActive || elapsedTime === 0}
                >
                  Reset
                </Button>
              </Box>
            </Box>
          </Box>

          {/* Messages positioned below the timer */}
          <Box sx={{ width: '100%', mb: 2 }}>
            <Fade in={!!error}>
              <Box sx={{ width: '100%' }}>
                {error && (
                  <Alert severity="error" sx={{ fontSize: '0.75rem' }}>
                    {error}
                  </Alert>
                )}
              </Box>
            </Fade>
            
            <Fade in={success}>
              <Box sx={{ width: '100%' }}>
                {success && (
                  <Alert severity="success" sx={{ fontSize: '0.75rem' }}>
                    Time entry saved successfully!
                  </Alert>
                )}
              </Box>
            </Fade>
            
            <Fade in={isTimerActive && !localDescription}>
              <Box sx={{ width: '100%' }}>
                {isTimerActive && !localDescription && (
                  <Alert severity="info" sx={{ fontSize: '0.75rem' }}>
                    Please enter a description of what you are working on
                  </Alert>
                )}
              </Box>
            </Fade>
          </Box>

          {/* Form Fields */}
          <Box sx={{ 
            display: 'flex', 
            flexDirection: { xs: 'column', md: 'row' },
            gap: 2,
            flexWrap: 'wrap'
          }}>
            {/* Left Column - Primary Fields */}
            <Box sx={{ 
              flexDirection: 'column', 
              gap: 2, 
              display: 'flex',
              flex: { xs: '1 1 100%', md: '3 1 60%' }
            }}>
              {/* Description */}
              <TextField
                label="What are you working on?"
                value={localDescription}
                onChange={(e) => {
                  const newValue = e.target.value;
                  setLocalDescription(newValue);
                  updateTimerData({ description: newValue });
                }}
                fullWidth
                disabled={loading}
                required
                variant="outlined"
                size="small"
              />

              {/* Notes */}
              <TextField
                label="Notes (Optional)"
                multiline
                rows={3}
                value={notes}
                onChange={(e) => updateTimerData({ notes: e.target.value })}
                variant="outlined"
                placeholder="Add any additional information about this time entry..."
                size="small"
                fullWidth
              />
            </Box>

            {/* Right Column - Secondary Fields */}
            <Box sx={{ 
              flexDirection: 'column', 
              gap: 2, 
              display: 'flex',
              flex: { xs: '1 1 100%', md: '2 1 40%' }
            }}>
              {/* Project and Client */}
              <FormControl fullWidth size="small">
                <InputLabel id="project-label">Project</InputLabel>
                <Select
                  labelId="project-label"
                  value={localProjectId ?? ''}
                  label="Project"
                  onChange={handleProjectChange}
                  disabled={dataLoading || loading}
                  size="small"
                >
                  <MenuItem value="" disabled>-- Select Project --</MenuItem>
                  {projects
                    .filter(project =>
                      !localClientId ||
                      project.clientId === localClientId ||
                      project.id === localProjectId
                    )
                    .map(project => (
                      <MenuItem key={project.id} value={project.id ?? ''}>{project.name}</MenuItem>
                    ))
                  }
                </Select>
              </FormControl>
              
              <FormControl fullWidth size="small">
                <InputLabel id="client-label">Client</InputLabel>
                <Select
                  labelId="client-label"
                  value={localClientId ?? ''}
                  label="Client"
                  onChange={(e) => {
                    const newValue = e.target.value as string;
                    setLocalClientId(newValue);
                    setLocalProjectId('');
                    updateTimerData({ clientId: newValue, projectId: '' });
                  }}
                  disabled={dataLoading || loading}
                  size="small"
                >
                  <MenuItem value="">
                    All Clients
                  </MenuItem>
                  {clients.map(client => (
                    <MenuItem key={client.id} value={client.id}>{client.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>

              {/* Date and Billable */}
              <Box sx={{ display: 'flex', gap: 2 }}>
                <TextField
                  label="Date"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  size="small"
                  fullWidth
                  InputLabelProps={{ shrink: true }}
                />
                
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography variant="body2">Billable</Typography>
                  <Switch
                    checked={billable}
                    onChange={(e) => updateTimerData({ billable: e.target.checked })}
                    size="small"
                  />
                </Box>

                <ToggleButtonGroup
                  value={localRateType}
                  exclusive
                  size="small"
                  onChange={(_, val) => { if (val) setLocalRateType(val as RateType); }}
                  aria-label="Rate type"
                >
                  <ToggleButton value="standard" aria-label="Standard rate">Std</ToggleButton>
                  <ToggleButton value="travel" aria-label="Travel rate">Travel</ToggleButton>
                </ToggleButtonGroup>
              </Box>
            </Box>
          </Box>

          <Divider sx={{ my: 2 }} />

          {/* Form Controls */}
          <Box sx={{ 
            display: 'flex', 
            justifyContent: 'space-between',
            gap: 2
          }}>
            <Button
              onClick={handleClearForm}
              variant="outlined"
              color="inherit"
              startIcon={<RestartAltIcon />}
              disabled={loading}
              sx={{ flex: '1 0 auto' }}
            >
              Clear Form
            </Button>
            
            <Button
              onClick={handleSaveEntry}
              variant="contained"
              color="primary"
              startIcon={loading ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
              disabled={loading}
              sx={{ flex: '2 0 auto' }}
            >
              {loading ? 'Saving...' : 'Save Entry'}
            </Button>
          </Box>
        </Paper>
      </Slide>
    </Box>
  );
}; 