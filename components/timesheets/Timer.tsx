import React, { useState, useEffect, useRef } from 'react';
import { User } from 'firebase/auth';
import { Paper, Box, Typography, Button, TextField, CircularProgress, Alert } from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import StopIcon from '@mui/icons-material/Stop';
import { addTimesheet } from '../../firebase/services/timesheetService';

interface TimerProps {
  projectId: string;
  clientId: string;
  user: User | null;
  onTimerComplete?: (duration: number) => void;
}

export const Timer: React.FC<TimerProps> = ({ 
  projectId, 
  clientId, 
  user, 
  onTimerComplete 
}) => {
  const [isRunning, setIsRunning] = useState(false);
  const [startTime, setStartTime] = useState<Date | null>(null);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Load from localStorage on component mount
  useEffect(() => {
    const savedTimer = localStorage.getItem(`timer_${projectId}`);
    if (savedTimer) {
      try {
        const { start, description: savedDesc } = JSON.parse(savedTimer);
        const startDate = new Date(start);
        const now = new Date();
        
        // Calculate elapsed time in seconds
        const elapsedSeconds = Math.floor((now.getTime() - startDate.getTime()) / 1000);
        
        setStartTime(startDate);
        setDescription(savedDesc || '');
        setElapsedTime(elapsedSeconds);
        setIsRunning(true);
      } catch (err) {
        console.error('Error parsing saved timer:', err);
        localStorage.removeItem(`timer_${projectId}`);
      }
    }
  }, [projectId]);

  // Timer logic
  useEffect(() => {
    if (isRunning && startTime) {
      timerRef.current = setInterval(() => {
        const now = new Date();
        const start = startTime as Date;
        setElapsedTime(Math.floor((now.getTime() - start.getTime()) / 1000));
      }, 1000);
      
      // Save to localStorage
      localStorage.setItem(`timer_${projectId}`, JSON.stringify({
        start: startTime.toISOString(),
        description
      }));
    } else if (!isRunning && timerRef.current) {
      clearInterval(timerRef.current);
    }
    
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [isRunning, startTime, projectId, description]);

  const startTimer = () => {
    if (!description) {
      setError('Please enter a description of what you are working on');
      return;
    }
    
    setError(null);
    const now = new Date();
    setStartTime(now);
    setIsRunning(true);
  };

  const stopTimer = async () => {
    if (!user || !startTime) {
      setIsRunning(false);
      return;
    }
    
    setIsRunning(false);
    setLoading(true);
    
    try {
      const endTime = new Date();
      const durationHours = (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60);
      
      // Save timesheet entry
      await addTimesheet({
        projectId,
        clientId,
        date: new Date(),
        startTime,
        endTime,
        duration: durationHours,
        description,
        billable: true,
        invoiced: false
      }, user);
      
      if (onTimerComplete) {
        onTimerComplete(durationHours);
      }
      
      setDescription('');
      setElapsedTime(0);
      setStartTime(null);
      setSuccess(true);
      
      // Clear localStorage
      localStorage.removeItem(`timer_${projectId}`);
      
      // Hide success message after a delay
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

  // Format seconds as HH:MM:SS
  const formatTime = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <Paper 
      elevation={0} 
      variant="outlined" 
      sx={{ 
        p: 3, 
        borderRadius: 2,
        position: 'relative'
      }}
    >
      <Typography variant="h6" component="h2" gutterBottom>
        Project Timer
      </Typography>
      
      <Box sx={{ 
        backgroundColor: 'background.paper', 
        borderRadius: 1, 
        p: 2, 
        mb: 2,
        textAlign: 'center'
      }}>
        <Typography 
          variant="h3" 
          component="div" 
          sx={{ 
            fontFamily: 'monospace', 
            fontWeight: 'bold',
            color: isRunning ? 'success.main' : 'text.primary'
          }}
        >
          {formatTime(elapsedTime)}
        </Typography>
      </Box>
      
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      
      {success && (
        <Alert severity="success" sx={{ mb: 2 }}>
          Time entry saved successfully!
        </Alert>
      )}
      
      <Box sx={{ mb: 2 }}>
        <TextField
          label="What are you working on?"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          fullWidth
          disabled={isRunning || loading}
          required
          variant="outlined"
          size="medium" 
          sx={{ mb: 2 }}
        />
      </Box>
      
      {!isRunning ? (
        <Button 
          onClick={startTimer} 
          disabled={!description || loading}
          variant="contained"
          color="primary"
          fullWidth
          size="large"
          startIcon={<PlayArrowIcon />}
        >
          Start Timer
        </Button>
      ) : (
        <Button 
          onClick={stopTimer}
          variant="contained"
          color="error"
          fullWidth
          size="large"
          startIcon={loading ? <CircularProgress size={20} color="inherit" /> : <StopIcon />}
          disabled={loading}
        >
          {loading ? 'Saving...' : 'Stop & Save'}
        </Button>
      )}
    </Paper>
  );
}; 