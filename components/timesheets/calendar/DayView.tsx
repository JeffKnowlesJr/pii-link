import React from 'react';
import { Box, Paper, Typography } from '@mui/material';
import type { Timesheet } from '../../../types/timesheet';
import type { Project } from '../../../types/project';
import type { Client } from '../../../types/client';
import { formatTime } from '../../../utils/dateFormatter';

// Helper to format time from hours and minutes components
const formatTimeFromComponents = (hours: number, minutes: number): string => {
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return formatTime(date);
};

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

export const DayView: React.FC<CalendarViewProps> = ({
  timesheets,
  projects,
  selectedDate,
  getProjectColor,
  viewHeight,
  onSelectTimesheet,
}) => {
  const hours = Array.from({ length: 24 }, (_, i) => i);

  return (
    <Box sx={{
      display: 'flex',
      flexDirection: 'column',
      height: viewHeight,
      overflowY: 'auto',
      width: '100%'
    }}>
      {hours.map(hour => {
        const hourStart = new Date(selectedDate);
        hourStart.setHours(hour, 0, 0, 0);

        const hourEnd = new Date(selectedDate);
        hourEnd.setHours(hour, 59, 59, 999);

        const hourTimesheets = timesheets.filter(ts => {
          if (!ts.startTime || !ts.endTime) return false;
          return (
            (ts.startTime >= hourStart && ts.startTime <= hourEnd) ||
            (ts.endTime >= hourStart && ts.endTime <= hourEnd) ||
            (ts.startTime <= hourStart && ts.endTime >= hourEnd)
          );
        });

        return (
          <Box
            key={hour}
            sx={{
              display: 'flex',
              borderBottom: '1px solid',
              borderColor: 'divider',
              minHeight: '60px',
              width: '100%'
            }}
          >
            <Box sx={{
              width: '50px',
              p: 1,
              borderRight: '1px solid',
              borderColor: 'divider',
              textAlign: 'center',
              color: 'text.secondary',
              flexShrink: 0
            }}>
              {hour === 0 ? '12 AM' : hour < 12 ? `${hour} AM` : hour === 12 ? '12 PM' : `${hour - 12} PM`}
            </Box>
            <Box sx={{ flexGrow: 1, p: 1, position: 'relative', overflow: 'hidden' }}>
              {hourTimesheets.map(ts => (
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
                  <Typography variant="subtitle2" noWrap>{ts.description}</Typography>
                  <Typography variant="caption" color="text.secondary" noWrap>
                    {ts.startTime && ts.endTime ?
                      `${formatTimeFromComponents(ts.startTime.getHours(), ts.startTime.getMinutes())} - ${formatTimeFromComponents(ts.endTime.getHours(), ts.endTime.getMinutes())}`
                      : `${ts.duration.toFixed(2)} hours`}
                    {projects[ts.projectId] && ` • ${projects[ts.projectId].name}`}
                  </Typography>
                </Paper>
              ))}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
};
