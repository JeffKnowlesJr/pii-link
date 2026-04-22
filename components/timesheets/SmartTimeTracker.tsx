// components/timesheets/SmartTimeTracker.tsx
import React, { useState, useEffect, useRef } from 'react';
import { User } from 'firebase/auth';
import { Box, Button, TextField, Typography, Paper, Alert } from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import StopIcon from '@mui/icons-material/Stop';
import PauseIcon from '@mui/icons-material/Pause';
import PlayCircleIcon from '@mui/icons-material/PlayCircle';
import { addTimesheet } from '../../firebase/services/timesheetService'; // Adjust path
import type { Timesheet } from '../../firebase/services/timesheetService';

interface SmartTimeTrackerProps {
  projectId: string;
  clientId: string;
  user: User | null;
  onSaveTimeEntry: (entry: Partial<Timesheet>) => Promise<void>; // Callback after saving
  checkInterval?: number; // Minutes between activity checks
}

export const SmartTimeTracker = ({ 
  projectId, 
  clientId,
  user,
  onSaveTimeEntry,
  checkInterval = 15 // Default: 15 minute check-ins
}: SmartTimeTrackerProps) => {
  const [isTracking, setIsTracking] = useState(false);
  const [startTime, setStartTime] = useState<Date | null>(null);
  const [elapsedTime, setElapsedTime] = useState(0); // in seconds
  const [lastCheckIn, setLastCheckIn] = useState<Date | null>(null);
  const [activityLog, setActivityLog] = useState<{time: Date, action: string}[]>([]);
  const [description, setDescription] = useState('');
  const [showCheckInPrompt, setShowCheckInPrompt] = useState(false);
  const [breakPeriods, setBreakPeriods] = useState<{start: Date, end: Date | null}[]>([]); // end can be null if break is ongoing
  const [onBreak, setOnBreak] = useState(false);
  
  const checkInTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Start tracking time
  const startTracking = () => {
    if (!description.trim()) {
        alert('Please enter a description.');
        return;
    }
    if (!user || !projectId || !clientId) {
        alert('User, Project, and Client must be set to start tracking.');
        return;
    }

    const now = new Date();
    setStartTime(now);
    setLastCheckIn(now);
    setIsTracking(true);
    setOnBreak(false);
    setElapsedTime(0);
    setActivityLog([{ time: now, action: 'Started tracking' }]);
    setBreakPeriods([]);
    
    // Start elapsed time counter
    elapsedTimerRef.current = setInterval(() => {
      if (!onBreak) {
        setElapsedTime(prev => prev + 1);
      }
    }, 1000);
    
    scheduleNextCheckIn();
  };

  const scheduleNextCheckIn = () => {
    if (checkInTimerRef.current) clearTimeout(checkInTimerRef.current);
    
    checkInTimerRef.current = setTimeout(() => {
      if (isTracking && !onBreak) { // Only prompt if tracking and not on break
        setShowCheckInPrompt(true);
        // Optional: Play a notification sound (ensure /notification.mp3 exists in public folder)
        // const audio = new Audio('/notification.mp3');
        // audio.play().catch(e => console.error('Error playing notification:', e));
      }
    }, checkInterval * 60 * 1000);
  };

  const logActivity = (action: string) => {
    setActivityLog(prev => [...prev, { time: new Date(), action }]);
  };

  const confirmActivity = () => {
    const now = new Date();
    setLastCheckIn(now);
    setShowCheckInPrompt(false);
    logActivity('Confirmed activity');
    scheduleNextCheckIn();
  };

  const reportTookBreak = () => {
    const now = new Date();
    if (lastCheckIn) {
      setBreakPeriods(prev => [...prev, { start: lastCheckIn, end: now }]);
      logActivity(`Reported break from ${lastCheckIn.toLocaleTimeString()} to ${now.toLocaleTimeString()}`);
    }
    setLastCheckIn(now); // Update last check-in to now
    setShowCheckInPrompt(false);
    scheduleNextCheckIn();
  };

  const toggleBreak = () => {
    const now = new Date();
    if (!onBreak) { // Starting a break
      setOnBreak(true);
      logActivity('Started break manually');
      // Add a new break period with only a start time
      setBreakPeriods(prev => [...prev, { start: now, end: null }]);
    } else { // Ending a break
      setOnBreak(false);
      logActivity('Ended break manually');
      // Find the ongoing break and set its end time
      setBreakPeriods(prev => prev.map(bp => bp.end === null ? { ...bp, end: now } : bp ));
      setLastCheckIn(now); // Consider activity resumed
      scheduleNextCheckIn(); // Reschedule check-in if needed
    }
  };

  const stopTracking = async () => {
    if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
    if (checkInTimerRef.current) clearTimeout(checkInTimerRef.current);
    
    setIsTracking(false);
    setShowCheckInPrompt(false);
    if (onBreak) setOnBreak(false); // Ensure break state is reset
    
    if (!startTime || !user) return;
    
    const finalEndTime = new Date();
    // If currently on break when stopping, end the break now.
    const finalBreakPeriods = breakPeriods.map(bp => 
        bp.end === null ? { ...bp, end: finalEndTime } : bp
    );

    // Calculate total work duration minus breaks
    let totalBreakDurationMs = 0;
    finalBreakPeriods.forEach(period => {
      if (period.end) { // Ensure period.end is not null
        totalBreakDurationMs += (period.end.getTime() - period.start.getTime());
      }
    });
    
    const grossDurationMs = finalEndTime.getTime() - startTime.getTime();
    const netDurationMs = grossDurationMs - totalBreakDurationMs;
    const netDurationHours = netDurationMs > 0 ? netDurationMs / (1000 * 60 * 60) : 0;

    logActivity('Stopped tracking');
    
    if (description && netDurationHours >= 0) { // Allow 0 duration entries if needed
      try {
        const timesheetEntryData: Omit<Timesheet, 'id' | 'createdAt' | 'updatedAt' | 'userId'> = {
          projectId,
          clientId,
          date: startTime, // Date of work start
          startTime,
          endTime: finalEndTime,
          duration: parseFloat(netDurationHours.toFixed(4)),
          description,
          billable: true, // Default, make configurable if needed
          invoiced: false,
          breakPeriods: finalBreakPeriods.filter(bp => bp.end !== null) as {start: Date, end: Date}[], // Ensure no null end dates
          activityLog,
        };
        // Use the addTimesheet function from the service directly
        const docId = await addTimesheet(timesheetEntryData, user);
        await onSaveTimeEntry({ ...timesheetEntryData, id: docId }); // Pass back the saved entry with ID
      } catch (error) {
        console.error('Failed to save timesheet:', error);
        alert('Error saving timesheet. Please check console.');
      }
    }
    
    // Reset state
    setStartTime(null);
    setElapsedTime(0);
    setDescription('');
    setBreakPeriods([]);
    setActivityLog([]);
    setOnBreak(false);
  };

  useEffect(() => {
    // Cleanup timers on unmount
    return () => {
      if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
      if (checkInTimerRef.current) clearTimeout(checkInTimerRef.current);
    };
  }, []);

  const formatTime = (seconds: number): string => {
    if (seconds < 0) seconds = 0;
    const h = Math.floor(seconds / 3600).toString().padStart(2, '0');
    const m = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0');
    const s = Math.floor(seconds % 60).toString().padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  const formatTimeAgo = (date: Date | null): string => {
    if (!date) return 'N/A';
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    if (diffMins < 1) return 'just now';
    return `${diffMins} minute${diffMins === 1 ? '' : 's'} ago`;
  };

  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, mt: 2 }}>
      <Typography variant="subtitle1" fontWeight={600} gutterBottom>
        Smart Timer (with Break Tracking)
      </Typography>

      <Typography
        variant="h3"
        sx={{ mb: 1, fontFamily: 'monospace', color: onBreak ? 'warning.main' : 'text.primary' }}
      >
        {formatTime(elapsedTime)}{onBreak && ' (On Break)'}
      </Typography>

      <TextField
        fullWidth
        size="small"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Task description..."
        disabled={isTracking}
        sx={{ mb: 1.5 }}
      />

      {!isTracking ? (
        <Button
          variant="contained"
          color="success"
          startIcon={<PlayArrowIcon />}
          onClick={startTracking}
          disabled={!description.trim() || !user || !projectId || !clientId}
        >
          Start Smart Tracking
        </Button>
      ) : (
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="contained"
            color="error"
            startIcon={<StopIcon />}
            onClick={stopTracking}
          >
            Stop Tracking
          </Button>
          <Button
            variant="contained"
            color={onBreak ? 'warning' : 'info'}
            startIcon={onBreak ? <PlayCircleIcon /> : <PauseIcon />}
            onClick={toggleBreak}
          >
            {onBreak ? 'End Break' : 'Start Break'}
          </Button>
        </Box>
      )}

      {showCheckInPrompt && (
        <Alert severity="warning" sx={{ mt: 2 }}>
          <Typography variant="subtitle2" gutterBottom>
            Are you still working on &quot;{description}&quot;?
          </Typography>
          <Typography variant="body2" sx={{ mb: 1 }}>
            Last activity confirmed: {formatTimeAgo(lastCheckIn)}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button size="small" variant="contained" color="success" onClick={confirmActivity}>
              Yes, I&apos;m working
            </Button>
            <Button size="small" variant="contained" color="warning" onClick={reportTookBreak}>
              No, I took a break
            </Button>
          </Box>
        </Alert>
      )}

      {!user && (
        <Typography variant="caption" color="error" display="block" sx={{ mt: 1 }}>
          User not logged in.
        </Typography>
      )}
      {user && (!projectId || !clientId) && (
        <Typography variant="caption" color="warning.main" display="block" sx={{ mt: 1 }}>
          Project/Client not selected.
        </Typography>
      )}
    </Paper>
  );
}; 