import React from 'react';
import {
  Paper,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Box,
  Chip
} from '@mui/material';
import { formatCurrency } from '../../utils/currencyFormatter';
import { formatDate } from '../../utils/dateFormatter';
import { calculateTimesheetRevenue } from '../../firebase/services/timesheetService';

interface WeeklyTimeReportProps {
  timesheets: any[];
  clients: any[];
  projects: any[];
  startDate: string;
  endDate: string;
}

interface WeeklyData {
  weekStart: Date;
  weekEnd: Date;
  totalHours: number;
  billableHours: number;
  totalRevenue: number;
  byClient: Record<string, { totalHours: number; billableHours: number; totalRevenue: number }>;
  byProject: Record<string, { totalHours: number; billableHours: number; totalRevenue: number }>;
}

export const WeeklyTimeReport: React.FC<WeeklyTimeReportProps> = ({
  timesheets,
  clients,
  projects,
  startDate: _startDate,
  endDate: _endDate
}) => {
  const getClientName = (clientId: string) => {
    return clients.find(c => c.id === clientId)?.name || 'Unknown Client';
  };

  const getProjectName = (projectId: string) => {
    return projects.find(p => p.id === projectId)?.name || 'Unknown Project';
  };

  const getWeekStart = (date: Date) => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day;
    return new Date(d.setDate(diff));
  };

  const getWeekEnd = (date: Date) => {
    const weekStart = getWeekStart(date);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    return weekEnd;
  };

  const generateWeeklyData = (): WeeklyData[] => {
    const weeklyMap = new Map<string, WeeklyData>();

    timesheets.forEach(timesheet => {
      const timesheetDate = new Date(timesheet.date);
      const weekStart = getWeekStart(timesheetDate);
      const weekEnd = getWeekEnd(timesheetDate);
      const weekKey = weekStart.toISOString().split('T')[0];

      if (!weeklyMap.has(weekKey)) {
        weeklyMap.set(weekKey, {
          weekStart,
          weekEnd,
          totalHours: 0,
          billableHours: 0,
          totalRevenue: 0,
          byClient: {},
          byProject: {}
        });
      }

      const weekData = weeklyMap.get(weekKey)!;
      const hours = timesheet.duration || 0;
      const project = projects.find(p => p.id === timesheet.projectId);
      const revenue = calculateTimesheetRevenue(timesheet, project);

      weekData.totalHours += hours;
      if (timesheet.billable) {
        weekData.billableHours += hours;
        weekData.totalRevenue += revenue;
      }

      // Group by client
      if (!weekData.byClient[timesheet.clientId]) {
        weekData.byClient[timesheet.clientId] = { totalHours: 0, billableHours: 0, totalRevenue: 0 };
      }
      weekData.byClient[timesheet.clientId].totalHours += hours;
      if (timesheet.billable) {
        weekData.byClient[timesheet.clientId].billableHours += hours;
        weekData.byClient[timesheet.clientId].totalRevenue += revenue;
      }

      // Group by project
      if (!weekData.byProject[timesheet.projectId]) {
        weekData.byProject[timesheet.projectId] = { totalHours: 0, billableHours: 0, totalRevenue: 0 };
      }
      weekData.byProject[timesheet.projectId].totalHours += hours;
      if (timesheet.billable) {
        weekData.byProject[timesheet.projectId].billableHours += hours;
        weekData.byProject[timesheet.projectId].totalRevenue += revenue;
      }
    });

    return Array.from(weeklyMap.values()).sort((a, b) => 
      a.weekStart.getTime() - b.weekStart.getTime()
    );
  };

  const weeklyData = generateWeeklyData();

  return (
    <Paper sx={{ p: 3, mb: 3 }}>
      <Typography variant="h6" gutterBottom>
        Weekly Time Summary
      </Typography>
      
      {weeklyData.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No time entries found for the selected period.
        </Typography>
      ) : (
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Week</TableCell>
                <TableCell align="right">Total Hours</TableCell>
                <TableCell align="right">Billable Hours</TableCell>
                <TableCell align="right">Utilization</TableCell>
                <TableCell align="right">Revenue</TableCell>
                <TableCell>Top Client</TableCell>
                <TableCell>Top Project</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {weeklyData.map((week, index) => {
                const topClient = Object.entries(week.byClient).reduce((a, b) => 
                  a[1].totalHours > b[1].totalHours ? a : b
                );
                const topProject = Object.entries(week.byProject).reduce((a, b) => 
                  a[1].totalHours > b[1].totalHours ? a : b
                );
                const utilization = week.totalHours > 0 ? (week.billableHours / week.totalHours) * 100 : 0;

                return (
                  <TableRow key={index}>
                    <TableCell>
                      <Box>
                        <Typography variant="body2" fontWeight="medium">
                          {formatDate(week.weekStart)} - {formatDate(week.weekEnd)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Week {index + 1}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" fontWeight="medium">
                        {week.totalHours.toFixed(1)}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" fontWeight="medium">
                        {week.billableHours.toFixed(1)}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Chip
                        label={`${utilization.toFixed(1)}%`}
                        color={utilization >= 80 ? 'success' : utilization >= 60 ? 'warning' : 'error'}
                        size="small"
                      />
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" fontWeight="medium">
                        {formatCurrency(week.totalRevenue)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Box>
                        <Typography variant="body2">
                          {getClientName(topClient[0])}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {topClient[1].totalHours.toFixed(1)}h
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Box>
                        <Typography variant="body2">
                          {getProjectName(topProject[0])}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {topProject[1].totalHours.toFixed(1)}h
                        </Typography>
                      </Box>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Paper>
  );
}; 