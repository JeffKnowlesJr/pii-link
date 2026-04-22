// components/timesheets/TimeCalendar.tsx
import React, { useState, useEffect, useMemo } from 'react';
import { User } from 'firebase/auth';
import { 
  Box, 
  Typography, 
  ToggleButtonGroup, 
  ToggleButton, 
  IconButton, 
  CircularProgress, 
  useTheme, 
  useMediaQuery,
  Alert
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import TodayIcon from '@mui/icons-material/Today';
import ViewDayIcon from '@mui/icons-material/ViewDay';
import ViewWeekIcon from '@mui/icons-material/ViewWeek';
import CalendarViewMonthIcon from '@mui/icons-material/CalendarViewMonth';
import { getTimesheetsByDateRange, Timesheet } from '../../firebase/services/timesheetService';
import { getProjects, Project } from '../../firebase/services/projectService';
import { getClients, Client } from '../../firebase/services/clientService';
import { DayView } from './calendar/DayView';
import { WeekView } from './calendar/WeekView';
import { MonthView } from './calendar/MonthView';

// Define view types
type CalendarView = 'day' | 'week' | 'month';

interface TimeCalendarProps {
  user: User | null;
  initialView?: CalendarView;
  initialDate?: Date;
  onSelectTimesheet?: (timesheet: Timesheet) => void;
}

export const TimeCalendar: React.FC<TimeCalendarProps> = ({
  user,
  initialView = 'week',
  initialDate = new Date(),
  onSelectTimesheet
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  
  const [view, setView] = useState<CalendarView>(initialView);
  const [selectedDate, setSelectedDate] = useState<Date>(initialDate);
  const [timesheets, setTimesheets] = useState<Timesheet[]>([]);
  const [projects, setProjects] = useState<Record<string, Project>>({});
  const [clients, setClients] = useState<Record<string, Client>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Calculate the date range based on selected date and view
  const dateRange = useMemo(() => {
    return calculateDateRange(selectedDate, view);
  }, [selectedDate, view]);
  
  // Function to calculate date range for different views
  function calculateDateRange(date: Date, viewType: CalendarView): {start: Date, end: Date} {
    const start = new Date(date);
    const end = new Date(date);
    
    if (viewType === 'day') {
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
    } else if (viewType === 'week') {
      const day = start.getDay();
      const diff = day === 0 ? 6 : day - 1; // Make Monday the first day
      start.setDate(start.getDate() - diff);
      start.setHours(0, 0, 0, 0);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 59, 999);
    } else if (viewType === 'month') {
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
      end.setMonth(end.getMonth() + 1);
      end.setDate(0);
      end.setHours(23, 59, 59, 999);
    }
    
    return { start, end };
  }
  
  // Fetch timesheets when date range changes
  useEffect(() => {
    async function fetchData() {
      if (!user) return;
      
      setIsLoading(true);
      setError(null);
      
      try {
        const [timesheetData, projectsData, clientsData] = await Promise.all([
          getTimesheetsByDateRange(dateRange.start, dateRange.end, user),
          getProjects(user),
          getClients(user, true) // Only get active clients
        ]);
        
        // Convert projects and clients to lookup objects
        const projectsMap: Record<string, Project> = {};
        projectsData.forEach(project => {
          if (project.id) projectsMap[project.id] = project;
        });
        
        const clientsMap: Record<string, Client> = {};
        clientsData.forEach(client => {
          if (client.id) clientsMap[client.id] = client;
        });
        
        setTimesheets(timesheetData);
        setProjects(projectsMap);
        setClients(clientsMap);
      } catch (err: any) {
        console.error('Error fetching calendar data:', err);
        setError(err.message || 'Failed to load timesheet data');
      } finally {
        setIsLoading(false);
      }
    }
    
    fetchData();
  }, [user, dateRange]);
  
  // Handle view change
  const handleViewChange = (_event: React.MouseEvent<HTMLElement>, newView: CalendarView | null) => {
    if (newView !== null) {
      setView(newView);
    }
  };
  
  // Navigate to previous period
  const goToPrevious = () => {
    const newDate = new Date(selectedDate);
    if (view === 'day') {
      newDate.setDate(newDate.getDate() - 1);
    } else if (view === 'week') {
      newDate.setDate(newDate.getDate() - 7);
    } else if (view === 'month') {
      newDate.setMonth(newDate.getMonth() - 1);
    }
    setSelectedDate(newDate);
  };
  
  // Navigate to next period
  const goToNext = () => {
    const newDate = new Date(selectedDate);
    if (view === 'day') {
      newDate.setDate(newDate.getDate() + 1);
    } else if (view === 'week') {
      newDate.setDate(newDate.getDate() + 7);
    } else if (view === 'month') {
      newDate.setMonth(newDate.getMonth() + 1);
    }
    setSelectedDate(newDate);
  };
  
  // Go to today
  const goToToday = () => {
    setSelectedDate(new Date());
  };
  
  // Get formatted title for the current view
  const getViewTitle = (): string => {
    const options: Intl.DateTimeFormatOptions = {};
    
    if (view === 'day') {
      options.weekday = 'long';
      options.year = 'numeric';
      options.month = 'long';
      options.day = 'numeric';
      return new Intl.DateTimeFormat('en-US', options).format(selectedDate);
    } else if (view === 'week') {
      const start = new Date(dateRange.start);
      const end = new Date(dateRange.end);
      const startMonth = start.getMonth();
      const endMonth = end.getMonth();
      const startYear = start.getFullYear();
      const endYear = end.getFullYear();
      
      if (startMonth === endMonth && startYear === endYear) {
        return `${start.getDate()} - ${end.getDate()} ${new Intl.DateTimeFormat('en-US', { month: 'long' }).format(start)} ${startYear}`;
      } else if (startYear === endYear) {
        return `${new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short' }).format(start)} - ${new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short' }).format(end)} ${startYear}`;
      } else {
        return `${new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', year: 'numeric' }).format(start)} - ${new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', year: 'numeric' }).format(end)}`;
      }
    } else if (view === 'month') {
      options.year = 'numeric';
      options.month = 'long';
      return new Intl.DateTimeFormat('en-US', options).format(selectedDate);
    }
    
    return '';
  };
  
  // Helper to get a color for a project
  const getProjectColor = (projectId: string): string => {
    const projectColors = [
      theme.palette.primary.main,
      theme.palette.secondary.main,
      theme.palette.success.main,
      theme.palette.info.main,
      theme.palette.warning.main,
      theme.palette.error.main,
    ];
    
    // Generate consistent color based on project ID
    const hash = projectId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return projectColors[hash % projectColors.length];
  };
  
  // Get container height based on view
  const getViewHeight = (): string => {
    if (isMobile) {
      return '300px';
    }
    
    switch (view) {
      case 'day':
        return '500px'; // Day view can be taller
      case 'week':
        return '500px';
      case 'month':
        return '600px'; // Increase month view height significantly
      default:
        return '500px';
    }
  };
  
  // Handle day select from month view (switch to day view)
  const handleDaySelect = (date: Date) => {
    setSelectedDate(date);
    setView('day');
  };

  return (
    <Box sx={{ 
      display: 'flex', 
      flexDirection: 'column',
      width: '100%',
      height: '100%',
      overflow: 'hidden',
      position: 'relative'
    }}>
      {/* Header with title and navigation */}
      <Box sx={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        mb: 2,
        px: 1,
        flexShrink: 0
      }}>
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <IconButton onClick={goToPrevious} size="small">
            <ArrowBackIcon />
          </IconButton>
          <Typography 
            variant="h6" 
            sx={{ 
              mx: 1,
              fontSize: { xs: '0.9rem', sm: '1.25rem' }, // Smaller on mobile
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: { xs: '120px', sm: '200px', md: 'none' } // Limit width on smaller screens
            }}
          >
            {getViewTitle()}
          </Typography>
          <IconButton onClick={goToNext} size="small">
            <ArrowForwardIcon />
          </IconButton>
          <IconButton onClick={goToToday} size="small" sx={{ ml: 1 }}>
            <TodayIcon />
          </IconButton>
        </Box>
        
        <ToggleButtonGroup
          value={view}
          exclusive
          onChange={handleViewChange}
          aria-label="calendar view"
          size="small"
        >
          <ToggleButton value="day" aria-label="day view">
            <ViewDayIcon fontSize="small" />
            {!isMobile && <Box component="span" sx={{ ml: 1 }}>Day</Box>}
          </ToggleButton>
          <ToggleButton value="week" aria-label="week view">
            <ViewWeekIcon fontSize="small" />
            {!isMobile && <Box component="span" sx={{ ml: 1 }}>Week</Box>}
          </ToggleButton>
          <ToggleButton value="month" aria-label="month view">
            <CalendarViewMonthIcon fontSize="small" />
            {!isMobile && <Box component="span" sx={{ ml: 1 }}>Month</Box>}
          </ToggleButton>
        </ToggleButtonGroup>
      </Box>
      
      {/* Loading indicator */}
      {isLoading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      )}
      
      {/* Error message */}
      {error && (
        <Alert severity="error" sx={{ m: 2 }}>
          {error}
        </Alert>
      )}
      
      {/* Calendar content */}
      {!isLoading && !error && (
        <Box sx={{ 
          flexGrow: 1, 
          overflow: 'hidden',
          width: '100%',
          height: '100%', // Ensure the box takes all available height
          display: 'flex',
          flexDirection: 'column'
        }}>
          {view === 'day' && (
            <DayView
              timesheets={timesheets}
              projects={projects}
              clients={clients}
              selectedDate={selectedDate}
              dateRange={dateRange}
              getProjectColor={getProjectColor}
              viewHeight={getViewHeight()}
              isMobile={isMobile}
              onSelectTimesheet={onSelectTimesheet}
            />
          )}
          {view === 'week' && (
            <WeekView
              timesheets={timesheets}
              projects={projects}
              clients={clients}
              selectedDate={selectedDate}
              dateRange={dateRange}
              getProjectColor={getProjectColor}
              viewHeight={getViewHeight()}
              isMobile={isMobile}
              onSelectTimesheet={onSelectTimesheet}
            />
          )}
          {view === 'month' && (
            <MonthView
              timesheets={timesheets}
              projects={projects}
              clients={clients}
              selectedDate={selectedDate}
              dateRange={dateRange}
              getProjectColor={getProjectColor}
              viewHeight={getViewHeight()}
              isMobile={isMobile}
              onSelectTimesheet={onSelectTimesheet}
              onDaySelect={handleDaySelect}
            />
          )}
        </Box>
      )}
    </Box>
  );
}; 