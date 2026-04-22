import React from 'react';
import {
  Paper,
  Typography,
  Box,
  Card,
  CardContent,
  LinearProgress,
  Chip,
  Stack,
  Divider
} from '@mui/material';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import MonetizationOnIcon from '@mui/icons-material/MonetizationOn';
import { formatCurrency } from '../../utils/currencyFormatter';

interface TimeAnalyticsDashboardProps {
  timesheets: any[];
  clients: any[];
  projects: any[];
  summary: {
    totalHours: number;
    billableHours: number;
    totalRevenue: number;
    byClient: Record<string, { totalHours: number; billableHours: number; totalRevenue: number }>;
    byProject: Record<string, { totalHours: number; billableHours: number; totalRevenue: number }>;
  };
}

export const TimeAnalyticsDashboard: React.FC<TimeAnalyticsDashboardProps> = ({
  timesheets,
  clients,
  projects,
  summary
}) => {
  const getClientName = (clientId: string) => {
    return clients.find(c => c.id === clientId)?.name || 'Unknown Client';
  };

  const getProjectName = (projectId: string) => {
    return projects.find(p => p.id === projectId)?.name || 'Unknown Project';
  };

  // Calculate analytics
  const utilizationRate = summary.totalHours > 0 ? (summary.billableHours / summary.totalHours) * 100 : 0;
  const averageHourlyRate = summary.billableHours > 0 ? summary.totalRevenue / summary.billableHours : 0;
  
  // Top performers
  const topClients = Object.entries(summary.byClient)
    .sort(([,a], [,b]) => b.totalRevenue - a.totalRevenue)
    .slice(0, 3);
  
  const topProjects = Object.entries(summary.byProject)
    .sort(([,a], [,b]) => b.totalHours - a.totalHours)
    .slice(0, 3);

  // Recent trends (last 7 days vs previous 7 days)
  const now = new Date();
  const last7Days = timesheets.filter((t: any) => {
    const timesheetDate = new Date(t.date);
    const daysAgo = Math.floor((now.getTime() - timesheetDate.getTime()) / (1000 * 60 * 60 * 24));
    return daysAgo <= 7;
  });
  
  const previous7Days = timesheets.filter((t: any) => {
    const timesheetDate = new Date(t.date);
    const daysAgo = Math.floor((now.getTime() - timesheetDate.getTime()) / (1000 * 60 * 60 * 24));
    return daysAgo > 7 && daysAgo <= 14;
  });

  const last7DaysHours = last7Days.reduce((sum: number, t: any) => sum + (t.duration || 0), 0);
  const previous7DaysHours = previous7Days.reduce((sum: number, t: any) => sum + (t.duration || 0), 0);
  const weeklyTrend = previous7DaysHours > 0 ? ((last7DaysHours - previous7DaysHours) / previous7DaysHours) * 100 : 0;

  return (
    <Box>
      {/* Key Metrics */}
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} sx={{ mb: 3 }}>
        <Card sx={{ flex: 1 }}>
          <CardContent>
            <Box display="flex" alignItems="center" justifyContent="space-between">
              <Box>
                <Typography variant="h6" color="primary">
                  {utilizationRate.toFixed(1)}%
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Utilization Rate
                </Typography>
              </Box>
              <AccessTimeIcon color="primary" />
            </Box>
            <LinearProgress 
              variant="determinate" 
              value={Math.min(utilizationRate, 100)} 
              sx={{ mt: 1 }}
              color={utilizationRate >= 80 ? 'success' : utilizationRate >= 60 ? 'warning' : 'error'}
            />
          </CardContent>
        </Card>

        <Card sx={{ flex: 1 }}>
          <CardContent>
            <Box display="flex" alignItems="center" justifyContent="space-between">
              <Box>
                <Typography variant="h6" color="success.main">
                  {formatCurrency(averageHourlyRate)}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Avg. Hourly Rate
                </Typography>
              </Box>
              <MonetizationOnIcon color="success" />
            </Box>
          </CardContent>
        </Card>

        <Card sx={{ flex: 1 }}>
          <CardContent>
            <Box display="flex" alignItems="center" justifyContent="space-between">
              <Box>
                <Typography variant="h6">
                  {last7DaysHours.toFixed(1)}h
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Last 7 Days
                </Typography>
              </Box>
              <Box display="flex" alignItems="center">
                {weeklyTrend > 0 ? (
                  <TrendingUpIcon color="success" />
                ) : weeklyTrend < 0 ? (
                  <TrendingDownIcon color="error" />
                ) : null}
                <Typography 
                  variant="caption" 
                  color={weeklyTrend > 0 ? 'success.main' : weeklyTrend < 0 ? 'error.main' : 'text.secondary'}
                  sx={{ ml: 0.5 }}
                >
                  {weeklyTrend > 0 ? '+' : ''}{weeklyTrend.toFixed(1)}%
                </Typography>
              </Box>
            </Box>
          </CardContent>
        </Card>

        <Card sx={{ flex: 1 }}>
          <CardContent>
            <Box display="flex" alignItems="center" justifyContent="space-between">
              <Box>
                <Typography variant="h6">
                  {Object.keys(summary.byClient).length}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Active Clients
                </Typography>
              </Box>
            </Box>
          </CardContent>
        </Card>
      </Stack>

      <Stack direction={{ xs: 'column', lg: 'row' }} spacing={3}>
        {/* Top Clients */}
        <Paper sx={{ p: 3, flex: 1 }}>
          <Typography variant="h6" gutterBottom>
            Top Clients by Revenue
          </Typography>
          <Stack spacing={2}>
            {topClients.map(([clientId, data], index) => (
              <Box key={clientId}>
                <Box display="flex" justifyContent="space-between" alignItems="center">
                  <Box>
                    <Typography variant="body2" fontWeight="medium">
                      {getClientName(clientId)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {data.billableHours.toFixed(1)}h billable
                    </Typography>
                  </Box>
                  <Box textAlign="right">
                    <Typography variant="body2" fontWeight="medium">
                      {formatCurrency(data.totalRevenue)}
                    </Typography>
                    <Chip 
                      label={`#${index + 1}`} 
                      size="small" 
                      color={index === 0 ? 'primary' : 'default'}
                    />
                  </Box>
                </Box>
                <LinearProgress 
                  variant="determinate" 
                  value={topClients.length > 0 ? (data.totalRevenue / topClients[0][1].totalRevenue) * 100 : 0}
                  sx={{ mt: 1 }}
                />
                {index < topClients.length - 1 && <Divider sx={{ mt: 2 }} />}
              </Box>
            ))}
          </Stack>
        </Paper>

        {/* Top Projects */}
        <Paper sx={{ p: 3, flex: 1 }}>
          <Typography variant="h6" gutterBottom>
            Top Projects by Hours
          </Typography>
          <Stack spacing={2}>
            {topProjects.map(([projectId, data], index) => (
              <Box key={projectId}>
                <Box display="flex" justifyContent="space-between" alignItems="center">
                  <Box>
                    <Typography variant="body2" fontWeight="medium">
                      {getProjectName(projectId)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {data.totalHours > 0 ? ((data.billableHours / data.totalHours) * 100).toFixed(1) : 0}% billable
                    </Typography>
                  </Box>
                  <Box textAlign="right">
                    <Typography variant="body2" fontWeight="medium">
                      {data.totalHours.toFixed(1)}h
                    </Typography>
                    <Chip 
                      label={`#${index + 1}`} 
                      size="small" 
                      color={index === 0 ? 'secondary' : 'default'}
                    />
                  </Box>
                </Box>
                <LinearProgress 
                  variant="determinate" 
                  value={topProjects.length > 0 ? (data.totalHours / topProjects[0][1].totalHours) * 100 : 0}
                  sx={{ mt: 1 }}
                  color="secondary"
                />
                {index < topProjects.length - 1 && <Divider sx={{ mt: 2 }} />}
              </Box>
            ))}
          </Stack>
        </Paper>
      </Stack>
    </Box>
  );
}; 