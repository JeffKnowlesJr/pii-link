import React, { useState, useEffect } from 'react';
import { useAuthGuard } from '../../hooks/useAuthGuard';
import { useAuth } from '../../contexts/AuthContext';
import {
  Box,
  Paper,
  Typography,
  Card,
  CardContent,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Chip,
  Alert,
  CircularProgress,
  SelectChangeEvent,
  Stack,
  Tabs,
  Tab,
  IconButton,
  Tooltip,
} from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import MonetizationOnIcon from '@mui/icons-material/MonetizationOn';
import AssignmentIcon from '@mui/icons-material/Assignment';
import GetAppIcon from '@mui/icons-material/GetApp';
import PrintIcon from '@mui/icons-material/Print';
import SearchIcon from '@mui/icons-material/Search';
import VisibilityIcon from '@mui/icons-material/Visibility';
import EditIcon from '@mui/icons-material/Edit';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import PageLayout from '../../components/common/PageLayout';

import { formatCurrency } from '../../utils/currencyFormatter';
import { formatDate } from '../../utils/dateFormatter';
import { getClients, Client } from '../../firebase/services/clientService';
import { getProjects, Project } from '../../firebase/services/projectService';
import {
  getTimesheetsByClient,
  getTimesheetsByProject,
  getTimesheetsByDateRange,
  calculateTimesheetRevenue,
  getTimesheetsByClientAndProject,
  updateTimesheetInvoicedStatus,
  Timesheet
} from '../../firebase/services/timesheetService';

import { WeeklyTimeReport } from '../../components/timesheets/WeeklyTimeReport';
import { TimeAnalyticsDashboard } from '../../components/timesheets/TimeAnalyticsDashboard';
import { TimeEntryModal } from '../../components/timesheets/TimeEntryModal';
import { TimeEntryViewModal } from '../../components/timesheets/TimeEntryViewModal';
import { dateRangeFromStrings } from '../../utils/dateTimezone';
import { getOrCreateTenant, type Tenant } from '../../firebase/services/tenantService';
import { escapeCsvCell, calculateSummaryFromTimesheets, type DetailedTimeSummary } from '../../utils/reportHelpers';
import { useTimeRounding } from '../../hooks/useTimeRounding';

const TimeReportsPage: React.FC = () => {
  useAuthGuard();
  const { currentUser } = useAuth();
  const { roundDuration, isRoundingEnabled } = useTimeRounding();

  // Data states
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [timesheets, setTimesheets] = useState<Timesheet[]>([]);
  const [summary, setSummary] = useState<DetailedTimeSummary>({
    totalHours: 0,
    billableHours: 0,
    totalRevenue: 0,
    byClient: {},
    byProject: {}
  });

  // Filter states with localStorage persistence
  const [selectedClient, setSelectedClient] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('timeReports_selectedClient') || '';
    }
    return '';
  });
  const [selectedProject, setSelectedProject] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('timeReports_selectedProject') || '';
    }
    return '';
  });
  const [startDate, setStartDate] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('timeReports_startDate') || 
        new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
    }
    return new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('timeReports_endDate') || 
        new Date().toISOString().split('T')[0];
    }
    return new Date().toISOString().split('T')[0];
  });
  const [searchTerm, setSearchTerm] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('timeReports_searchTerm') || '';
    }
    return '';
  });

  // Persist filters to localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('timeReports_selectedClient', selectedClient);
    }
  }, [selectedClient]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('timeReports_selectedProject', selectedProject);
    }
  }, [selectedProject]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('timeReports_startDate', startDate);
    }
  }, [startDate]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('timeReports_endDate', endDate);
    }
  }, [endDate]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('timeReports_searchTerm', searchTerm);
    }
  }, [searchTerm]);

  // UI states
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [activeTab, setActiveTab] = useState(0);

  // Entry view/edit state
  const [selectedTimesheet, setSelectedTimesheet] = useState<Timesheet | null>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Invoiced toggle state
  const [invoicedUpdating, setInvoicedUpdating] = useState<string | null>(null);

  // Load initial data
  useEffect(() => {
    if (!currentUser) return;

    const loadInitialData = async () => {
      try {
        setLoading(true);
        const [tenantData, clientsData, projectsData] = await Promise.all([
          getOrCreateTenant(currentUser),
          getClients(currentUser), // Load all clients (including archived) for historical name resolution
          getProjects(currentUser)
        ]);
        setTenant(tenantData);
        setClients(clientsData);
        setProjects(projectsData);
      } catch (err: any) {
        setError(err.message || 'Failed to load data');
      } finally {
        setLoading(false);
      }
    };

    loadInitialData();
  }, [currentUser]);

  // Load report data when filters change
  useEffect(() => {
    if (!currentUser || !startDate || !endDate) return;

    const loadReportData = async () => {
      try {
        setLoading(true);
        setError(null);

        const { start: startDateObj, end: endDateObj } = dateRangeFromStrings(
          startDate,
          endDate,
          tenant?.settings?.timezone
        );

        let timesheetsData: Timesheet[] = [];
        let summaryData: DetailedTimeSummary = {
          totalHours: 0,
          billableHours: 0,
          totalRevenue: 0,
          byClient: {},
          byProject: {}
        };

        // NEW COMBINED FILTERING LOGIC
        if (selectedClient && selectedProject) {
          // Both client and project selected - use combined filtering
          timesheetsData = await getTimesheetsByClientAndProject(selectedClient, selectedProject, startDateObj, endDateObj, currentUser);
        } else if (selectedClient) {
          // Only client selected
          timesheetsData = await getTimesheetsByClient(selectedClient, currentUser);
          // Filter by date range
          timesheetsData = timesheetsData.filter(timesheet => {
            const timesheetDate = new Date(timesheet.date);
            return timesheetDate >= startDateObj && timesheetDate <= endDateObj;
          });
        } else if (selectedProject) {
          // Only project selected
          timesheetsData = await getTimesheetsByProject(selectedProject, currentUser);
          // Filter by date range
          timesheetsData = timesheetsData.filter(timesheet => {
            const timesheetDate = new Date(timesheet.date);
            return timesheetDate >= startDateObj && timesheetDate <= endDateObj;
          });
        } else {
          // No specific client/project - get all within date range
          timesheetsData = await getTimesheetsByDateRange(startDateObj, endDateObj, currentUser);
        }

        // Calculate summary from filtered data, passing full rate cascade context
        summaryData = calculateSummaryFromTimesheets(timesheetsData, projects, clients, tenant?.settings);

        setTimesheets(timesheetsData);
        setSummary(summaryData);
      } catch (err: any) {
        setError(err.message || 'Failed to load report data');
      } finally {
        setLoading(false);
      }
    };

    loadReportData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, tenant?.settings?.timezone, selectedClient, selectedProject, startDate, endDate, refreshKey]);

  // Event handlers
  const handleClientChange = (event: SelectChangeEvent<string>) => {
    setSelectedClient(event.target.value);
    // Filter projects to only show those for the selected client
    if (event.target.value) {
      const clientProjects = projects.filter(p => p.clientId === event.target.value);
      // Clear project selection if current project doesn't belong to selected client
      if (selectedProject && !clientProjects.find(p => p.id === selectedProject)) {
        setSelectedProject('');
      }
    }
  };

  const handleProjectChange = (event: SelectChangeEvent<string>) => {
    setSelectedProject(event.target.value);
    // Auto-select the client for this project if not already selected
    if (event.target.value && !selectedClient) {
      const project = projects.find(p => p.id === event.target.value);
      if (project && project.clientId) {
        setSelectedClient(project.clientId);
      }
    }
  };

  // Quick filter functions
  const setQuickDateFilter = (days: number) => {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(endDate.getDate() - days);
    
    setStartDate(startDate.toISOString().split('T')[0]);
    setEndDate(endDate.toISOString().split('T')[0]);
  };

  const clearFilters = () => {
    setSelectedClient('');
    setSelectedProject('');
    setSearchTerm('');
    setStartDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]);
    setEndDate(new Date().toISOString().split('T')[0]);
    
    // Clear localStorage
    if (typeof window !== 'undefined') {
      localStorage.removeItem('timeReports_selectedClient');
      localStorage.removeItem('timeReports_selectedProject');
      localStorage.removeItem('timeReports_searchTerm');
      localStorage.removeItem('timeReports_startDate');
      localStorage.removeItem('timeReports_endDate');
    }
  };

  // Filter projects based on selected client
  const filteredProjects = selectedClient 
    ? projects.filter(p => p.clientId === selectedClient)
    : projects;

  const handleExportCSV = () => {
    const headers = ['Date', 'Client', 'Project', 'Description', 'Hours', 'Billable', 'Invoiced', 'Rate', 'Revenue'];
    const csvContent = [
      headers.map(escapeCsvCell).join(','),
      ...timesheets.map(timesheet => {
        const client = clients.find(c => c.id === timesheet.clientId);
        const project = projects.find(p => p.id === timesheet.projectId);
        const revenue = calculateTimesheetRevenue(timesheet, project, client, tenant?.settings);
        const rate = timesheet.appliedRate ?? project?.hourlyRate ?? client?.hourlyRate ?? tenant?.settings?.defaultHourlyRate ?? 0;
        return [
          escapeCsvCell(formatDate(timesheet.date)),
          escapeCsvCell(client?.name || 'Unknown'),
          escapeCsvCell(project?.name || 'Unknown'),
          escapeCsvCell(timesheet.description),
          escapeCsvCell(timesheet.duration.toFixed(2)),
          escapeCsvCell(timesheet.billable ? 'Yes' : 'No'),
          escapeCsvCell(timesheet.invoiced ? 'Yes' : 'No'),
          escapeCsvCell(rate.toFixed(2)),
          escapeCsvCell(formatCurrency(revenue))
        ].join(',');
      })
    ].join('\n');

    // Download CSV
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `time-report-${startDate}-to-${endDate}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  // Helper functions
  const getClientName = (clientId: string) => {
    return clients.find(c => c.id === clientId)?.name || 'Unknown Client';
  };

  const getProjectName = (projectId: string) => {
    return projects.find(p => p.id === projectId)?.name || 'Unknown Project';
  };

  // Search and filter timesheets
  const filteredTimesheets = timesheets.filter(timesheet => {
    if (!searchTerm) return true;
    
    const searchLower = searchTerm.toLowerCase();
    const clientName = getClientName(timesheet.clientId).toLowerCase();
    const projectName = getProjectName(timesheet.projectId).toLowerCase();
    const description = timesheet.description.toLowerCase();
    const notes = (timesheet.notes || '').toLowerCase();
    
    return (
      clientName.includes(searchLower) ||
      projectName.includes(searchLower) ||
      description.includes(searchLower) ||
      notes.includes(searchLower)
    );
  });

  // Pagination helpers
  const paginatedTimesheets = filteredTimesheets.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

  const handleChangePage = (event: unknown, newPage: number) => {
    setPage(newPage);
  };

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    setRowsPerPage(parseInt(event.target.value, 10));
    setPage(0);
  };

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setActiveTab(newValue);
  };

  const handleViewTimesheet = (timesheet: Timesheet) => {
    setSelectedTimesheet(timesheet);
    setIsViewModalOpen(true);
  };

  const handleEditTimesheet = (timesheet: Timesheet) => {
    setSelectedTimesheet(timesheet);
    setIsEditModalOpen(true);
  };

  const handleSaveSuccess = () => {
    setIsEditModalOpen(false);
    setIsViewModalOpen(false);
    setRefreshKey(k => k + 1);
  };

  const handleToggleInvoiced = async (timesheet: Timesheet) => {
    if (!currentUser || !timesheet.id) return;
    setInvoicedUpdating(timesheet.id);
    try {
      await updateTimesheetInvoicedStatus(timesheet.id, !timesheet.invoiced, currentUser);
      setTimesheets(prev =>
        prev.map(t => t.id === timesheet.id ? { ...t, invoiced: !timesheet.invoiced } : t)
      );
    } finally {
      setInvoicedUpdating(null);
    }
  };

  if (loading && timesheets.length === 0) {
    return (
      <PageLayout title="Time Tracking Reports" subtitle="View and analyze your time tracking data">
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
          <Stack spacing={2} alignItems="center">
            <CircularProgress />
            <Typography variant="body1" color="text.secondary">
              Loading time tracking data...
            </Typography>
          </Stack>
        </Box>
      </PageLayout>
    );
  }

  return (
    <PageLayout
      title="Time Tracking Reports"
      subtitle="View and analyze your time tracking data"
      action={
        <Stack direction="row" spacing={1}>
          <Button
            variant="outlined"
            startIcon={<GetAppIcon />}
            onClick={handleExportCSV}
            disabled={timesheets.length === 0}
            size="small"
          >
            Export CSV
          </Button>
          <Button
            variant="outlined"
            startIcon={<PrintIcon />}
            onClick={handlePrint}
            disabled={timesheets.length === 0}
            size="small"
          >
            Print
          </Button>
        </Stack>
      }
    >
      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {/* Filters */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          Report Filters
        </Typography>
        
        <Stack spacing={3}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
            <FormControl sx={{ minWidth: 200 }}>
              <InputLabel>Select Client</InputLabel>
              <Select
                value={selectedClient}
                onChange={handleClientChange}
                label="Select Client"
              >
                <MenuItem value="">All Clients</MenuItem>
                {clients.map(client => (
                  <MenuItem key={client.id} value={client.id}>
                    {client.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {selectedClient && (
              <FormControl sx={{ minWidth: 200 }}>
                <InputLabel>Select Project</InputLabel>
                <Select
                  value={selectedProject}
                  onChange={handleProjectChange}
                  label="Select Project"
                >
                  <MenuItem value="">All Projects</MenuItem>
                  {filteredProjects.map(project => (
                    <MenuItem key={project.id} value={project.id}>
                      {project.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}

            <TextField
              label="Search"
              placeholder="Search descriptions, clients, projects..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              InputProps={{
                startAdornment: <SearchIcon sx={{ mr: 1, color: 'text.secondary' }} />
              }}
              sx={{ minWidth: 300 }}
            />
          </Stack>

          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
            <TextField
              label="Start Date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              sx={{ minWidth: 200 }}
            />
            <TextField
              label="End Date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              sx={{ minWidth: 200 }}
            />
          </Stack>

          {/* Quick Date Filters */}
          <Box>
            <Typography variant="subtitle2" gutterBottom>
              Quick Date Filters:
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap">
              <Button
                size="small"
                variant="outlined"
                onClick={() => setQuickDateFilter(7)}
              >
                Last 7 Days
              </Button>
              <Button
                size="small"
                variant="outlined"
                onClick={() => setQuickDateFilter(30)}
              >
                Last 30 Days
              </Button>
              <Button
                size="small"
                variant="outlined"
                onClick={() => setQuickDateFilter(90)}
              >
                Last 90 Days
              </Button>
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  const now = new Date();
                  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
                  setStartDate(startOfMonth.toISOString().split('T')[0]);
                  setEndDate(now.toISOString().split('T')[0]);
                }}
              >
                This Month
              </Button>
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  const now = new Date();
                  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
                  const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);
                  setStartDate(startOfLastMonth.toISOString().split('T')[0]);
                  setEndDate(endOfLastMonth.toISOString().split('T')[0]);
                }}
              >
                Last Month
              </Button>
            </Stack>
          </Box>

          <Box>
            <Button
              variant="outlined"
              startIcon={<AssignmentIcon />}
              onClick={clearFilters}
              size="small"
            >
              Clear Filters
            </Button>
          </Box>
        </Stack>
      </Paper>

      {/* Report Tabs */}
      <Box sx={{ mb: 3 }}>
        <Tabs value={activeTab} onChange={handleTabChange}>
          <Tab label="Overview" />
          <Tab label="Analytics" />
          <Tab label="Weekly Report" />
          <Tab label="Detailed Entries" />
        </Tabs>
      </Box>

      {/* Tab Content */}
      {activeTab === 0 && (
        <>
          {/* Summary Cards */}
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} sx={{ mb: 3 }}>
            <Card sx={{ flex: 1 }}>
              <CardContent>
                <Box display="flex" alignItems="center" mb={1}>
                  <AccessTimeIcon color="primary" sx={{ mr: 1 }} />
                  <Typography variant="h6">Total Hours</Typography>
                </Box>
                <Typography variant="h4" color="primary">
                  {roundDuration(summary.totalHours).toFixed(1)}
                  {isRoundingEnabled && <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>(rounded)</Typography>}
                </Typography>
              </CardContent>
            </Card>

            <Card sx={{ flex: 1 }}>
              <CardContent>
                <Box display="flex" alignItems="center" mb={1}>
                  <MonetizationOnIcon color="success" sx={{ mr: 1 }} />
                  <Typography variant="h6">Billable Hours</Typography>
                </Box>
                <Typography variant="h4" color="success.main">
                  {roundDuration(summary.billableHours).toFixed(1)}
                </Typography>
              </CardContent>
            </Card>

            <Card sx={{ flex: 1 }}>
              <CardContent>
                <Box display="flex" alignItems="center" mb={1}>
                  <MonetizationOnIcon color="info" sx={{ mr: 1 }} />
                  <Typography variant="h6">Total Revenue</Typography>
                </Box>
                <Typography variant="h4" color="info.main">
                  {formatCurrency(summary.totalRevenue)}
                </Typography>
              </CardContent>
            </Card>

            <Card sx={{ flex: 1 }}>
              <CardContent>
                <Box display="flex" alignItems="center" mb={1}>
                  <AssignmentIcon color="secondary" sx={{ mr: 1 }} />
                  <Typography variant="h6">Utilization</Typography>
                </Box>
                <Typography variant="h4" color="secondary.main">
                  {summary.totalHours > 0 ? ((summary.billableHours / summary.totalHours) * 100).toFixed(1) : 0}%
                </Typography>
              </CardContent>
            </Card>
          </Stack>

          {/* Summary by Client/Project */}
          {!selectedClient && !selectedProject && (
            <Stack direction={{ xs: 'column', lg: 'row' }} spacing={3} sx={{ mb: 3 }}>
              <Paper sx={{ p: 3, flex: 1 }}>
                <Typography variant="h6" gutterBottom>
                  Hours by Client
                </Typography>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Client</TableCell>
                        <TableCell align="right">Total Hours</TableCell>
                        <TableCell align="right">Billable Hours</TableCell>
                        <TableCell align="right">Revenue</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {Object.entries(summary.byClient).map(([clientId, clientSummary]) => (
                        <TableRow key={clientId}>
                          <TableCell>{getClientName(clientId)}</TableCell>
                          <TableCell align="right">{roundDuration(clientSummary.totalHours).toFixed(1)}</TableCell>
                          <TableCell align="right">{roundDuration(clientSummary.billableHours).toFixed(1)}</TableCell>
                          <TableCell align="right">{formatCurrency(clientSummary.totalRevenue)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Paper>

              <Paper sx={{ p: 3, flex: 1 }}>
                <Typography variant="h6" gutterBottom>
                  Hours by Project
                </Typography>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Project</TableCell>
                        <TableCell align="right">Total Hours</TableCell>
                        <TableCell align="right">Billable Hours</TableCell>
                        <TableCell align="right">Revenue</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {Object.entries(summary.byProject).map(([projectId, projectSummary]) => (
                        <TableRow key={projectId}>
                          <TableCell>{getProjectName(projectId)}</TableCell>
                          <TableCell align="right">{roundDuration(projectSummary.totalHours).toFixed(1)}</TableCell>
                          <TableCell align="right">{roundDuration(projectSummary.billableHours).toFixed(1)}</TableCell>
                          <TableCell align="right">{formatCurrency(projectSummary.totalRevenue)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Paper>
            </Stack>
          )}

          {/* Filter Summary */}
          {(selectedClient || selectedProject) && (
            <Paper sx={{ p: 3, mb: 3 }}>
              <Typography variant="h6" gutterBottom>
                Active Filters
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap">
                {selectedClient && (
                  <Chip
                    label={`Client: ${getClientName(selectedClient)}`}
                    onDelete={() => setSelectedClient('')}
                    color="primary"
                  />
                )}
                {selectedProject && (
                  <Chip
                    label={`Project: ${getProjectName(selectedProject)}`}
                    onDelete={() => setSelectedProject('')}
                    color="secondary"
                  />
                )}
                <Chip
                  label={`Date Range: ${formatDate(startDate)} - ${formatDate(endDate)}`}
                  variant="outlined"
                />
              </Stack>
            </Paper>
          )}
        </>
      )}

      {activeTab === 1 && (
        <TimeAnalyticsDashboard
          timesheets={filteredTimesheets}
          clients={clients}
          projects={projects}
          summary={summary}
        />
      )}

      {activeTab === 2 && (
        <WeeklyTimeReport
          timesheets={filteredTimesheets}
          clients={clients}
          projects={projects}
          startDate={startDate}
          endDate={endDate}
        />
      )}

      {activeTab === 3 && (
        <>
          {/* Detailed Time Entries */}
          <Paper sx={{ p: 3 }}>
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
              <Typography variant="h6">
                Detailed Time Entries
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {searchTerm ? (
                  `Showing ${filteredTimesheets.length} of ${timesheets.length} entries`
                ) : (
                  `${timesheets.length} entries`
                )}
              </Typography>
            </Box>
            
            {filteredTimesheets.length === 0 ? (
              <Alert severity="info">
                {searchTerm ? 'No time entries found matching your search criteria.' : 'No time entries found for the selected criteria.'}
              </Alert>
            ) : (
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Date</TableCell>
                      <TableCell>Client</TableCell>
                      <TableCell>Project</TableCell>
                      <TableCell>Description</TableCell>
                      <TableCell align="right">Hours</TableCell>
                      <TableCell align="center">Billable</TableCell>
                      <TableCell align="center">Invoiced</TableCell>
                      <TableCell align="right">Revenue</TableCell>
                      <TableCell align="center" sx={{ width: 100 }}>Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {paginatedTimesheets.map((timesheet) => (
                      <TableRow
                        key={timesheet.id}
                        hover
                        onClick={() => handleViewTimesheet(timesheet)}
                        sx={{ cursor: 'pointer' }}
                      >
                        <TableCell>{formatDate(timesheet.date)}</TableCell>
                        <TableCell>{getClientName(timesheet.clientId)}</TableCell>
                        <TableCell>{getProjectName(timesheet.projectId)}</TableCell>
                        <TableCell sx={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {timesheet.description}
                        </TableCell>
                        <TableCell align="right">{roundDuration(timesheet.duration).toFixed(2)}</TableCell>
                        <TableCell align="center">
                          <Chip
                            label={timesheet.billable ? 'Yes' : 'No'}
                            color={timesheet.billable ? 'success' : 'default'}
                            size="small"
                          />
                        </TableCell>
                        <TableCell align="center" onClick={e => e.stopPropagation()}>
                          <Tooltip title={timesheet.invoiced ? 'Mark as uninvoiced' : 'Mark as invoiced'}>
                            <span>
                              <IconButton
                                size="small"
                                onClick={() => handleToggleInvoiced(timesheet)}
                                disabled={invoicedUpdating === timesheet.id}
                                color={timesheet.invoiced ? 'primary' : 'default'}
                              >
                                {invoicedUpdating === timesheet.id
                                  ? <CircularProgress size={16} />
                                  : <ReceiptLongIcon fontSize="small" />}
                              </IconButton>
                            </span>
                          </Tooltip>
                          {timesheet.invoiced && (
                            <Chip label="Invoiced" color="primary" size="small" variant="outlined" sx={{ ml: 0.5 }} />
                          )}
                        </TableCell>
                        <TableCell align="right">
                          {formatCurrency(calculateTimesheetRevenue(
                            timesheet,
                            projects.find(p => p.id === timesheet.projectId),
                            clients.find(c => c.id === timesheet.clientId),
                            tenant?.settings
                          ))}
                        </TableCell>
                        <TableCell align="center" onClick={e => e.stopPropagation()}>
                          <Tooltip title="View details">
                            <IconButton size="small" onClick={() => handleViewTimesheet(timesheet)}>
                              <VisibilityIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title={timesheet.invoiced ? 'Cannot edit invoiced entry' : 'Edit entry'}>
                            <span>
                              <IconButton
                                size="small"
                                onClick={() => handleEditTimesheet(timesheet)}
                                disabled={!!timesheet.invoiced}
                              >
                                <EditIcon fontSize="small" />
                              </IconButton>
                            </span>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
            
            {/* Pagination */}
            {filteredTimesheets.length > 0 && (
              <TablePagination
                component="div"
                count={filteredTimesheets.length}
                page={page}
                onPageChange={handleChangePage}
                rowsPerPage={rowsPerPage}
                onRowsPerPageChange={handleChangeRowsPerPage}
                rowsPerPageOptions={[10, 25, 50, 100]}
                labelRowsPerPage="Entries per page:"
              />
            )}
          </Paper>
        </>
      )}
      {/* View Time Entry Modal */}
      <TimeEntryViewModal
        open={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        timesheet={selectedTimesheet}
        clientName={selectedTimesheet ? getClientName(selectedTimesheet.clientId) : undefined}
        projectName={selectedTimesheet ? getProjectName(selectedTimesheet.projectId) : undefined}
        onEdit={() => {
          setIsViewModalOpen(false);
          setIsEditModalOpen(true);
        }}
      />

      {/* Edit Time Entry Modal */}
      <TimeEntryModal
        open={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSaveSuccess={handleSaveSuccess}
        user={currentUser}
        initialData={selectedTimesheet || undefined}
      />
    </PageLayout>
  );
};

export default TimeReportsPage; 