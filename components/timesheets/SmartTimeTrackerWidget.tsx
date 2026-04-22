import React, { useState, useEffect, useRef } from 'react';
import { User } from 'firebase/auth';
import { 
  Paper, 
  Box, 
  Typography, 
  Button, 
  TextField, 
  Divider, 
  FormControl, 
  InputLabel, 
  Select, 
  MenuItem, 
  Dialog, 
  DialogTitle, 
  DialogContent, 
  DialogActions, 
  Alert,
  CircularProgress,
  SelectChangeEvent 
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import StopIcon from '@mui/icons-material/Stop';
import PauseIcon from '@mui/icons-material/Pause';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { addTimesheet } from '../../firebase/services/timesheetService';
import { getActiveProjects, Project } from '../../firebase/services/projectService';
import { getClients, Client } from '../../firebase/services/clientService';
import { formatElapsedSeconds } from '../../utils/dateFormatter';

interface SmartTimeTrackerWidgetProps {
  user: User | null;
  onTimesheetCreated?: () => void;
}

export const SmartTimeTrackerWidget: React.FC<SmartTimeTrackerWidgetProps> = ({ 
  user,
  onTimesheetCreated
}) => {
  // Timer state
  const [isTracking, setIsTracking] = useState(false);
  const [onBreak, setOnBreak] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [startTime, setStartTime] = useState<Date | null>(null);
  const [description, setDescription] = useState('');
  const [breakPeriods, setBreakPeriods] = useState<{start: Date, end: Date}[]>([]);
  const [projectId, setProjectId] = useState<string>('');
  const [clientId, setClientId] = useState<string>('');
  
  // Check-in state
  const [lastCheckIn, setLastCheckIn] = useState<Date | null>(null);
  const [showCheckInPrompt, setShowCheckInPrompt] = useState(false);
  const [activityLog, setActivityLog] = useState<{time: Date, action: string}[]>([]);

  // UI state
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  
  // Timer refs
  const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const checkInTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const checkInterval = 15; // Minutes between activity checks

  // Fetch projects and clients
  useEffect(() => {
    const fetchData = async () => {
      if (!user) return;
      try {
        const [projectsData, clientsData] = await Promise.all([
          getActiveProjects(user),
          getClients(user, true)
        ]);
        setProjects(projectsData);
        setClients(clientsData);
      } catch (err) {
        console.error('Error fetching projects/clients:', err);
      }
    };
    fetchData();
  }, [user]);

  // Local storage persistence
  useEffect(() => {
    // Load timer state from localStorage on component mount
    const savedTimer = localStorage.getItem('smart_timer_state');
    if (savedTimer) {
      try {
        const savedState = JSON.parse(savedTimer);
        if (savedState.isTracking) {
          setIsTracking(true);
          setOnBreak(savedState.onBreak || false);
          setDescription(savedState.description || '');
          setProjectId(savedState.projectId || '');
          setClientId(savedState.clientId || '');
          
          // Restore start time and calculate elapsed time
          const startTimeDate = new Date(savedState.startTime);
          setStartTime(startTimeDate);
          
          const now = new Date();
          let totalElapsed = Math.floor((now.getTime() - startTimeDate.getTime()) / 1000);
          
          // Restore break periods
          if (savedState.breakPeriods && Array.isArray(savedState.breakPeriods)) {
            const parsedBreakPeriods = savedState.breakPeriods.map((bp: any) => ({
              start: new Date(bp.start),
              end: new Date(bp.end)
            }));
            setBreakPeriods(parsedBreakPeriods);
            
            // Subtract break time from elapsed time
            for (const period of parsedBreakPeriods) {
              const breakDuration = Math.floor((period.end.getTime() - period.start.getTime()) / 1000);
              totalElapsed -= breakDuration;
            }
          }
          
          // Restore activity log
          if (savedState.activityLog && Array.isArray(savedState.activityLog)) {
            const parsedActivityLog = savedState.activityLog.map((log: any) => ({
              time: new Date(log.time),
              action: log.action
            }));
            setActivityLog(parsedActivityLog);
          }
          
          setElapsedTime(Math.max(0, totalElapsed));
          
          // Restore last check-in
          if (savedState.lastCheckIn) {
            setLastCheckIn(new Date(savedState.lastCheckIn));
          }
          
          // Start timers
          startTimers();
        }
      } catch (error) {
        console.error('Error restoring timer state:', error);
        // Reset corrupted state
        localStorage.removeItem('smart_timer_state');
      }
    }
    
    return () => {
      if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
      if (checkInTimerRef.current) clearTimeout(checkInTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save state to localStorage when it changes
  useEffect(() => {
    if (isTracking && startTime) {
      const stateToSave = {
        isTracking,
        onBreak,
        startTime: startTime.toISOString(),
        description,
        projectId,
        clientId,
        breakPeriods: breakPeriods.map(bp => ({
          start: bp.start.toISOString(),
          end: bp.end.toISOString()
        })),
        activityLog: activityLog.map(log => ({
          time: log.time.toISOString(),
          action: log.action
        })),
        lastCheckIn: lastCheckIn ? lastCheckIn.toISOString() : null
      };
      localStorage.setItem('smart_timer_state', JSON.stringify(stateToSave));
    } else if (!isTracking) {
      localStorage.removeItem('smart_timer_state');
    }
  }, [isTracking, onBreak, startTime, description, projectId, clientId, breakPeriods, activityLog, lastCheckIn]);

  // Start the timers for tracking and check-ins
  const startTimers = () => {
    // Start elapsed time counter if not on break
    if (!onBreak) {
      elapsedTimerRef.current = setInterval(() => {
        setElapsedTime(prev => prev + 1);
      }, 1000);
    }
    
    // Schedule next check-in
    scheduleNextCheckIn();
  };

  // Schedule the next check-in prompt
  const scheduleNextCheckIn = () => {
    if (checkInTimerRef.current) {
      clearTimeout(checkInTimerRef.current);
    }
    
    checkInTimerRef.current = setTimeout(() => {
      setShowCheckInPrompt(true);
      // Could play a notification sound here
    }, checkInterval * 60 * 1000);
  };

  // Start tracking time
  const startTracking = () => {
    if (!description || !projectId || !clientId) {
      setError('Please enter a description and select a project and client');
      return;
    }
    
    setError(null);
    const now = new Date();
    setStartTime(now);
    setLastCheckIn(now);
    setIsTracking(true);
    logActivity('Started tracking');
    
    startTimers();
  };

  // Complete time tracking session
  const stopTracking = async () => {
    // Clean up timers
    if (elapsedTimerRef.current) {
      clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    if (checkInTimerRef.current) {
      clearTimeout(checkInTimerRef.current);
      checkInTimerRef.current = null;
    }
    
    if (!user || !startTime) {
      setIsTracking(false);
      return;
    }
    
    try {
      setLoading(true);
      
      const endTime = new Date();
      const totalDuration = elapsedTime / 3600; // Convert seconds to hours
      
      // Save the time entry
      await addTimesheet({
        projectId,
        clientId,
        date: startTime,
        startTime,
        endTime,
        duration: totalDuration,
        description,
        billable: true,
        invoiced: false,
        breakPeriods: breakPeriods.length > 0 ? breakPeriods : undefined,
        activityLog: activityLog.length > 0 ? activityLog : undefined
      }, user);
      
      // Reset the state
      setIsTracking(false);
      setOnBreak(false);
      setStartTime(null);
      setElapsedTime(0);
      setBreakPeriods([]);
      setActivityLog([]);
      setSaveSuccess(true);
      
      // Call the callback if provided
      if (onTimesheetCreated) {
        onTimesheetCreated();
      }
      
      // Hide success message after a delay
      setTimeout(() => {
        setSaveSuccess(false);
      }, 3000);
    } catch (err: any) {
      console.error('Error saving timesheet:', err);
      setError(err.message || 'Failed to save timesheet');
    } finally {
      setLoading(false);
    }
  };

  // User confirms they're still working
  const confirmActivity = () => {
    const now = new Date();
    setLastCheckIn(now);
    setShowCheckInPrompt(false);
    logActivity('Confirmed activity');
    scheduleNextCheckIn();
  };

  // User reports they took a break
  const reportBreak = () => {
    const now = new Date();
    if (lastCheckIn) {
      // Record a break period
      setBreakPeriods(prev => [
        ...prev, 
        { start: lastCheckIn, end: now }
      ]);
      logActivity('Reported break');
    }
    setLastCheckIn(now);
    setShowCheckInPrompt(false);
    scheduleNextCheckIn();
  };

  // Manual break tracking
  const startBreak = () => {
    const now = new Date();
    setOnBreak(true);
    logActivity('Started break');
    
    // Pause time tracking during break
    if (elapsedTimerRef.current) {
      clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    
    // Save the current time as break start
    setBreakPeriods(prev => [
      ...prev,
      { start: now, end: new Date(0) } // Temp end date
    ]);
  };

  const endBreak = () => {
    const now = new Date();
    setOnBreak(false);
    logActivity('Ended break');
    
    // Update the end time of the last break
    setBreakPeriods(prev => {
      const updated = [...prev];
      if (updated.length > 0) {
        updated[updated.length - 1].end = now;
      }
      return updated;
    });
    
    // Resume time tracking
    if (!elapsedTimerRef.current) {
      elapsedTimerRef.current = setInterval(() => {
        setElapsedTime(prev => prev + 1);
      }, 1000);
    }
  };

  // Log user activity for analysis
  const logActivity = (action: string) => {
    setActivityLog(prev => [
      ...prev,
      { time: new Date(), action }
    ]);
  };

  // Handle project selection
  const handleProjectChange = (event: SelectChangeEvent<string>) => {
    const newProjectId = event.target.value;
    setProjectId(newProjectId);
    
    // Auto-select client if the project is associated with one
    const selectedProject = projects.find(p => p.id === newProjectId);
    if (selectedProject?.clientId) {
      setClientId(selectedProject.clientId);
    }
  };

  return (
    <Paper 
      elevation={0} 
      variant="outlined"
      sx={{ 
        p: 3, 
        borderRadius: 2,
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h6" component="h2" fontWeight="medium">
          Time Tracker
        </Typography>
        <Typography 
          variant="h4" 
          component="div" 
          sx={{ 
            fontFamily: 'monospace',
            fontWeight: 'bold',
            color: onBreak ? 'warning.main' : isTracking ? 'success.main' : 'text.primary'
          }}
        >
          {formatElapsedSeconds(elapsedTime)}
        </Typography>
      </Box>
      
      <Divider sx={{ mb: 2 }} />
      
      {saveSuccess && (
        <Alert 
          severity="success" 
          sx={{ mb: 2 }}
          icon={<CheckCircleIcon fontSize="inherit" />}
        >
          Time entry saved successfully!
        </Alert>
      )}
      
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      
      {!isTracking ? (
        <Box>
          <Box sx={{ mb: 2 }}>
            <TextField
              fullWidth
              label="What are you working on?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              margin="normal"
              required
            />
          </Box>
          
          <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
            <FormControl fullWidth margin="normal" required>
              <InputLabel id="project-select-label">Project</InputLabel>
              <Select
                labelId="project-select-label"
                value={projectId}
                label="Project"
                onChange={handleProjectChange}
              >
                <MenuItem value="" disabled>-- Select Project --</MenuItem>
                {projects
                  .filter(p => !clientId || p.clientId === clientId)
                  .map(p => (
                  <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
            
            <FormControl fullWidth margin="normal" required>
              <InputLabel id="client-select-label">Client</InputLabel>
              <Select
                labelId="client-select-label"
                value={clientId}
                label="Client"
                onChange={(e) => setClientId(e.target.value)}
              >
                <MenuItem value="">All Clients</MenuItem>
                {clients.map(c => (
                  <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
          
          <Button
            fullWidth
            variant="contained"
            color="primary"
            size="large"
            startIcon={<PlayArrowIcon />}
            onClick={startTracking}
            disabled={!description || !projectId || !clientId}
            sx={{ mt: 1 }}
          >
            Start Timer
          </Button>
        </Box>
      ) : (
        <Box>
          <Box sx={{ mb: 3 }}>
            <Typography variant="h6" gutterBottom>
              {description}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Project: {projects.find(p => p.id === projectId)?.name || projectId}
              <br />
              Client: {clients.find(c => c.id === clientId)?.name || clientId}
            </Typography>
          </Box>
          
          <Box sx={{ display: 'flex', gap: 2 }}>
            <Button
              fullWidth
              variant="contained"
              color="error"
              startIcon={<StopIcon />}
              onClick={stopTracking}
              disabled={loading}
            >
              {loading ? <CircularProgress size={24} /> : 'Stop & Save'}
            </Button>
            
            {!onBreak ? (
              <Button
                fullWidth
                variant="outlined"
                color="warning"
                startIcon={<PauseIcon />}
                onClick={startBreak}
                disabled={loading}
              >
                Start Break
              </Button>
            ) : (
              <Button
                fullWidth
                variant="outlined"
                color="success"
                startIcon={<PlayArrowIcon />}
                onClick={endBreak}
                disabled={loading}
              >
                End Break
              </Button>
            )}
          </Box>
        </Box>
      )}
      
      {/* Activity check-in dialog */}
      <Dialog open={showCheckInPrompt} onClose={confirmActivity}>
        <DialogTitle>Are you still working?</DialogTitle>
        <DialogContent>
          <Typography gutterBottom>
            We haven&apos;t detected any activity recently. Are you still working on this task?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={reportBreak} color="warning">
            No, I took a break
          </Button>
          <Button onClick={confirmActivity} variant="contained" color="primary" autoFocus>
            Yes, still working
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}; 