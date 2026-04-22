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

export interface MonthViewProps extends CalendarViewProps {
  onDaySelect: (date: Date) => void;
}

export const MonthView: React.FC<MonthViewProps> = ({
  timesheets,
  projects: _projects,
  selectedDate,
  getProjectColor: _getProjectColor,
  viewHeight,
  isMobile,
  onSelectTimesheet,
  onDaySelect,
}) => {
  const theme = useTheme();

  // Calculate first day of the month
  const firstDay = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
  // Calculate last day of the month
  const lastDay = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0);

  // Get the day of the week for the first day (0 = Sunday)
  let firstDayOfWeek = firstDay.getDay();
  // Adjust to make Monday = 0
  firstDayOfWeek = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;

  // Create array of all days to display (including days from previous/next month to fill the grid)
  const daysToDisplay: { date: Date; isCurrentMonth: boolean }[] = [];

  // Add days from previous month
  const prevMonth = new Date(firstDay);
  prevMonth.setDate(0); // Last day of previous month
  const daysInPrevMonth = prevMonth.getDate();

  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    const day = new Date(prevMonth);
    day.setDate(daysInPrevMonth - i);
    daysToDisplay.push({
      date: day,
      isCurrentMonth: false
    });
  }

  // Add days from current month
  const daysInMonth = lastDay.getDate();
  for (let i = 1; i <= daysInMonth; i++) {
    const day = new Date(firstDay);
    day.setDate(i);
    daysToDisplay.push({
      date: day,
      isCurrentMonth: true
    });
  }

  // Add days from next month to complete the grid (6 rows x 7 days = 42 total cells)
  const totalCellsNeeded = 42;
  const remainingCells = totalCellsNeeded - daysToDisplay.length;

  const nextMonth = new Date(lastDay);
  nextMonth.setDate(lastDay.getDate() + 1);

  for (let i = 1; i <= remainingCells; i++) {
    const day = new Date(nextMonth);
    day.setDate(i);
    daysToDisplay.push({
      date: day,
      isCurrentMonth: false
    });
  }

  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  // Group days into weeks
  const weeks: { date: Date; isCurrentMonth: boolean }[][] = [];
  for (let i = 0; i < daysToDisplay.length; i += 7) {
    weeks.push(daysToDisplay.slice(i, i + 7));
  }

  return (
    <Box sx={{
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      height: viewHeight,
      overflow: 'auto'
    }}>
      {/* Day names header */}
      <Box sx={{
        display: 'flex',
        borderBottom: '1px solid',
        borderColor: 'divider',
        backgroundColor: theme.palette.mode === 'dark' ? theme.palette.grey[900] : theme.palette.grey[50],
        position: 'sticky',
        top: 0,
        zIndex: 1,
        width: '100%'
      }}>
        {dayNames.map((name, index) => (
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
            <Typography variant="caption" noWrap>{name}</Typography>
          </Box>
        ))}
      </Box>

      {/* Calendar grid */}
      <Box sx={{ width: '100%', flexGrow: 1 }}>
        {weeks.map((week, weekIndex) => (
          <Box
            key={weekIndex}
            sx={{
              display: 'flex',
              borderBottom: weekIndex < weeks.length - 1 ? '1px solid' : 'none',
              borderColor: 'divider',
              minHeight: { xs: '70px', sm: '90px' },
              width: '100%'
            }}
          >
            {week.map((day, dayIndex) => {
              const dayStart = new Date(day.date);
              dayStart.setHours(0, 0, 0, 0);

              const dayEnd = new Date(day.date);
              dayEnd.setHours(23, 59, 59, 999);

              const dayTimesheets = timesheets.filter(ts => {
                const tsDate = new Date(ts.date);
                return tsDate >= dayStart && tsDate <= dayEnd;
              });

              // Calculate total hours for the day
              const totalHours = dayTimesheets.reduce((total, ts) => total + ts.duration, 0);

              const isToday = day.date.toDateString() === new Date().toDateString();

              return (
                <Box
                  key={dayIndex}
                  sx={{
                    flex: 1,
                    borderRight: dayIndex < 6 ? '1px solid' : 'none',
                    borderColor: 'divider',
                    backgroundColor: isToday ?
                      (theme.palette.mode === 'dark' ? theme.palette.grey[800] : theme.palette.grey[100]) :
                      day.isCurrentMonth ? 'transparent' : (theme.palette.mode === 'dark' ? theme.palette.grey[900] : theme.palette.grey[50]),
                    opacity: day.isCurrentMonth ? 1 : 0.6,
                    p: 0.5,
                    position: 'relative',
                    overflow: 'hidden',
                    minWidth: 0
                  }}
                >
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: isToday ? 'bold' : 'normal',
                      color: isToday ? theme.palette.primary.main : 'text.secondary',
                      display: 'block',
                      mb: 0.5
                    }}
                  >
                    {day.date.getDate()}
                  </Typography>

                  {totalHours > 0 && (
                    <Box>
                      <Paper
                        elevation={0}
                        sx={{
                          p: 0.5,
                          mb: 0.5,
                          backgroundColor: theme.palette.primary.main + '20',
                          borderLeft: '3px solid',
                          borderColor: theme.palette.primary.main,
                          cursor: 'pointer',
                        }}
                        onClick={() => {
                          // If we have entries, let the user click on one specifically
                          if (dayTimesheets.length === 1 && onSelectTimesheet) {
                            onSelectTimesheet(dayTimesheets[0]);
                          } else {
                            // Select the day and switch to day view if multiple entries
                            onDaySelect(day.date);
                          }
                        }}
                      >
                        <Typography variant="caption" fontWeight="bold" noWrap>
                          {totalHours.toFixed(1)} hours
                        </Typography>
                        {!isMobile && dayTimesheets.length > 0 && (
                          <Typography variant="caption" display="block" noWrap>
                            {dayTimesheets.length} {dayTimesheets.length === 1 ? 'entry' : 'entries'}
                          </Typography>
                        )}
                      </Paper>
                    </Box>
                  )}
                </Box>
              );
            })}
          </Box>
        ))}
      </Box>
    </Box>
  );
};
