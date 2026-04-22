import React from 'react';
import { Box, Paper, Typography, useTheme } from '@mui/material';
import type { Timesheet } from '../../../types/timesheet';
import type { Project } from '../../../types/project';
import type { Client } from '../../../types/client';

export interface CalendarViewProps {
  timesheets: Timesheet[];
  projects: Record<string, Project>;
  clients: Record<string, Client>;
  selectedDate: Date;
  dateRange: { start: Date; end: Date };
  getProjectColor: (projectId: string) => string;
  viewHeight: string;
  isMobile: boolean;
  onSelectTimesheet?: (timesheet: Timesheet) => void;
}

export const WeekView: React.FC<CalendarViewProps> = ({
  timesheets,
  projects,
  dateRange,
  getProjectColor,
  viewHeight,
  isMobile,
  onSelectTimesheet,
}) => {
  const theme = useTheme();

  const days = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(dateRange.start);
    day.setDate(day.getDate() + i);
    return day;
  });

  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  return (
    <Box sx={{
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      height: '100%'
    }}>
      {/* Days header */}
      <Box sx={{
        display: 'flex',
        borderBottom: '1px solid',
        borderColor: 'divider',
        backgroundColor: theme.palette.mode === 'dark' ? theme.palette.grey[900] : theme.palette.grey[50],
        width: '100%'
      }}>
        {days.map((day, index) => (
          <Box
            key={index}
            sx={{
              flex: 1,
              p: 1,
              textAlign: 'center',
              fontWeight: 'bold',
              borderRight: index < 6 ? '1px solid' : 'none',
              borderColor: 'divider',
              minWidth: 0
            }}
          >
            <Typography variant="subtitle2" noWrap>{dayNames[index]}</Typography>
            <Typography
              variant="body2"
              sx={{
                color: day.toDateString() === new Date().toDateString() ?
                  theme.palette.primary.main : 'text.primary'
              }}
            >
              {day.getDate()}
            </Typography>
          </Box>
        ))}
      </Box>

      {/* Days content */}
      <Box sx={{
        display: 'flex',
        height: viewHeight,
        width: '100%'
      }}>
        {days.map((day, index) => {
          const dayStart = new Date(day);
          dayStart.setHours(0, 0, 0, 0);

          const dayEnd = new Date(day);
          dayEnd.setHours(23, 59, 59, 999);

          const dayTimesheets = timesheets.filter(ts => {
            const tsDate = new Date(ts.date);
            return tsDate >= dayStart && tsDate <= dayEnd;
          });

          return (
            <Box
              key={index}
              sx={{
                flex: 1,
                borderRight: index < 6 ? '1px solid' : 'none',
                borderColor: 'divider',
                overflowY: 'auto',
                backgroundColor: day.toDateString() === new Date().toDateString() ?
                  (theme.palette.mode === 'dark' ? theme.palette.grey[800] : theme.palette.grey[50]) : 'transparent',
                p: 1,
                minWidth: 0
              }}
            >
              {dayTimesheets.length > 0 ? (
                dayTimesheets.map(ts => (
                  <Paper
                    key={ts.id}
                    elevation={0}
                    sx={{
                      p: 1,
                      mb: 1,
                      backgroundColor: getProjectColor(ts.projectId) + '20',
                      borderLeft: '4px solid',
                      borderColor: getProjectColor(ts.projectId),
                      cursor: 'pointer',
                    }}
                    onClick={() => onSelectTimesheet && onSelectTimesheet(ts)}
                  >
                    <Typography variant="subtitle2" noWrap>
                      {ts.description}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {ts.duration.toFixed(2)} hrs
                      {isMobile ? '' : ` • ${projects[ts.projectId]?.name || 'Unknown'}`}
                    </Typography>
                  </Paper>
                ))
              ) : (
                <Typography variant="caption" color="text.secondary" sx={{ p: 1, display: 'block' }}>
                  No entries
                </Typography>
              )}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
};
