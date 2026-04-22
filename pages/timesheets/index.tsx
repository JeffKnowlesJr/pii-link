import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import { Box, Paper, InputAdornment, TextField, IconButton, Tooltip, Button, Typography, Divider, Collapse, CircularProgress, Chip, Autocomplete } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import VisibilityIcon from '@mui/icons-material/Visibility';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import AssessmentIcon from '@mui/icons-material/Assessment';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import MoneyOffIcon from '@mui/icons-material/MoneyOff';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import dynamic from 'next/dynamic';

import { useAuthGuard } from '../../hooks/useAuthGuard';
import { useAuth } from '../../contexts/AuthContext';
import { getTimesheets, deleteTimesheet, resolveRate, updateTimesheetInvoicedStatus, Timesheet } from '../../firebase/services/timesheetService';
import { QueryDocumentSnapshot, DocumentData } from 'firebase/firestore';
import { Client } from '../../firebase/services/clientService';
import { Project } from '../../firebase/services/projectService';
import { useClients } from '../../hooks/useClients';
import { useProjects } from '../../hooks/useProjects';
import { TIMESHEETS_KEY } from '../../hooks/useTimesheets';
import { useQueryClient } from '@tanstack/react-query';
import { DataTable, Column } from '../../components/common/DataTable';
import { PageHeader } from '../../components/common/PageHeader';
import { formatDate } from '../../utils/dateFormatter';
import { formatCurrency } from '../../utils/currencyFormatter';
import { formatDuration } from '../../utils/dateFormatter';
import { TimeEntryModal } from '../../components/timesheets/TimeEntryModal';
import { TimeEntryViewModal } from '../../components/timesheets/TimeEntryViewModal';

// Dynamically import TimeCalendar for code splitting (it's a large component)
const TimeCalendar = dynamic(() => import('../../components/timesheets/TimeCalendar').then(mod => ({ default: mod.TimeCalendar })), {
  loading: () => (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 400 }}>
      <CircularProgress />
    </Box>
  ),
  ssr: false,
});

// Use the new Timesheet interface
interface EnhancedTimesheet extends Timesheet {
  clientName?: string;
  projectName?: string;
  hourlyRate?: number;
  totalAmount?: number;
}

const TimesheetsPage: React.FC = () => {
  useAuthGuard();
  const router = useRouter();
  const { currentUser, tenant } = useAuth();
  const queryClient = useQueryClient();

  const { data: clientsData = [] } = useClients();
  const { data: projectsData = [] } = useProjects();

  const clientsMap = useMemo<Record<string, Client>>(() => {
    const map: Record<string, Client> = {};
    clientsData.forEach(c => { if (c.id) map[c.id] = c; });
    return map;
  }, [clientsData]);

  const projectsMap = useMemo<Record<string, Project>>(() => {
    const map: Record<string, Project> = {};
    projectsData.forEach(p => { if (p.id) map[p.id] = p; });
    return map;
  }, [projectsData]);

  const [rawTimesheets, setRawTimesheets] = useState<Timesheet[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [tagFilter, setTagFilter] = useState<string[]>([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [tableExpanded, setTableExpanded] = useState(true);
  const [selectedTimesheet, setSelectedTimesheet] = useState<EnhancedTimesheet | null>(null);
  const [calendarExpanded, setCalendarExpanded] = useState(true);
  const [lastDocCursor, setLastDocCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [invoicedUpdating, setInvoicedUpdating] = useState<string | null>(null);

  const fetchTimesheets = async (showLoading = true) => {
    if (!currentUser) return;
    try {
      if (showLoading) setLoading(true);
      setError(null);
      const result = await getTimesheets(currentUser);
      setRawTimesheets(result.data);
      setLastDocCursor(result.lastDoc);
      setHasMore(result.hasMore);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load data';
      if (process.env.NODE_ENV !== 'production') {
        console.error('Error fetching timesheets:', err);
      }
      setError(errorMessage);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchTimesheets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  const timesheets = useMemo<EnhancedTimesheet[]>(() => {
    return rawTimesheets.map(entry => {
      const project = entry.projectId ? projectsMap[entry.projectId] : undefined;
      const client = entry.clientId ? clientsMap[entry.clientId] : undefined;
      // Treat appliedRate === 0 as absent so entries saved before the tenant-settings
      // fix are auto-corrected on display (fall through to the full rate cascade).
      const { rate: hourlyRate } = (entry.appliedRate !== undefined && entry.appliedRate > 0)
        ? { rate: entry.appliedRate }
        : resolveRate(project, client, tenant?.settings ?? undefined, entry.rateType);
      return {
        ...entry,
        clientName: entry.clientId ? clientsMap[entry.clientId]?.name : undefined,
        projectName: entry.projectId ? projectsMap[entry.projectId]?.name : undefined,
        hourlyRate,
        totalAmount: entry.duration * hourlyRate,
      };
    });
  }, [rawTimesheets, clientsMap, projectsMap, tenant]);

  const allTags = useMemo<string[]>(() => {
    const tagSet = new Set<string>();
    timesheets.forEach(t => t.tags?.forEach(tag => tagSet.add(tag)));
    return Array.from(tagSet).sort();
  }, [timesheets]);

  const filteredTimesheets = useMemo(() => {
    return timesheets.filter(entry => {
      if (searchTerm.trim() !== '') {
        const lc = searchTerm.toLowerCase();
        const textMatch =
          entry.description.toLowerCase().includes(lc) ||
          (entry.clientName?.toLowerCase().includes(lc) || false) ||
          (entry.projectName?.toLowerCase().includes(lc) || false);
        if (!textMatch) return false;
      }
      if (tagFilter.length > 0) {
        const entryTags = entry.tags ?? [];
        const hasAllTags = tagFilter.every(t => entryTags.includes(t));
        if (!hasAllTags) return false;
      }
      return true;
    });
  }, [searchTerm, tagFilter, timesheets]);

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(event.target.value);
  };

  const handleLoadMore = async () => {
    if (!currentUser || !hasMore || !lastDocCursor) return;
    setLoadingMore(true);
    try {
      const result = await getTimesheets(currentUser, { lastDoc: lastDocCursor });
      setRawTimesheets(prev => [...prev, ...result.data]);
      setLastDocCursor(result.lastDoc);
      setHasMore(result.hasMore);
    } catch (err) {
      if (process.env.NODE_ENV !== 'production') {
        console.error('Error loading more timesheets:', err);
      }
    } finally {
      setLoadingMore(false);
    }
  };

  const handleRefresh = () => {
    fetchTimesheets();
  };

  const handleSaveSuccess = (_newEntry: Timesheet) => {
    fetchTimesheets(false);
    queryClient.invalidateQueries({ queryKey: [TIMESHEETS_KEY] });
  };

  const handleDeleteTimesheet = async (timesheetId: string) => {
    if (!currentUser || !window.confirm('Are you sure you want to delete this timesheet entry?')) return;

    try {
      await deleteTimesheet(timesheetId, currentUser);
      setRawTimesheets(prev => prev.filter(entry => entry.id !== timesheetId));
      queryClient.invalidateQueries({ queryKey: [TIMESHEETS_KEY] });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to delete timesheet';
      if (process.env.NODE_ENV !== 'production') {
        console.error('Error deleting timesheet:', err);
      }
      alert(errorMessage);
    }
  };
  
  const handleViewTimesheet = (timesheet: EnhancedTimesheet) => {
    setSelectedTimesheet(timesheet);
    setIsViewModalOpen(true);
  };
  
  const handleEditTimesheet = (timesheet: EnhancedTimesheet) => {
    setSelectedTimesheet(timesheet);
    setIsEditModalOpen(true);
  };
  
  const handleToggleTable = () => {
    setTableExpanded(!tableExpanded);
  };
  
  const handleToggleCalendar = () => {
    setCalendarExpanded(!calendarExpanded);
  };
  
  const handleToggleInvoiced = async (entry: EnhancedTimesheet) => {
    if (!currentUser || !entry.id) return;
    setInvoicedUpdating(entry.id);
    try {
      await updateTimesheetInvoicedStatus(entry.id, !entry.invoiced, currentUser);
      setRawTimesheets(prev =>
        prev.map(t => t.id === entry.id ? { ...t, invoiced: !entry.invoiced } : t)
      );
    } finally {
      setInvoicedUpdating(null);
    }
  };

  const handleCalendarEntrySelect = (timesheet: Timesheet) => {
    // Find the enhanced timesheet with client and project names
    const enhancedEntry = timesheets.find(entry => entry.id === timesheet.id);
    if (enhancedEntry) {
      setSelectedTimesheet(enhancedEntry);
      setIsViewModalOpen(true);
    }
  };
  
  const columns: Column<EnhancedTimesheet>[] = [
    { 
      id: 'date', 
      label: 'Date', 
      minWidth: 100,
      render: (entry) => formatDate(entry.date)
    },
    { 
      id: 'projectName', 
      label: 'Project', 
      minWidth: 150 
    },
    { 
      id: 'clientName', 
      label: 'Client', 
      minWidth: 150 
    },
    { 
      id: 'duration', 
      label: 'Hours', 
      minWidth: 100,
      render: (entry) => formatDuration(entry.duration)
    },
    { 
      id: 'description', 
      label: 'Description', 
      minWidth: 200,
      render: (entry) => (
        <Box>
          <Typography variant="body2">{entry.description}</Typography>
          {entry.tags && entry.tags.length > 0 && (
            <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
              {entry.tags.map(tag => (
                <Chip key={tag} label={tag} size="small" variant="outlined" sx={{ fontSize: '0.7rem', height: 20 }} />
              ))}
            </Box>
          )}
        </Box>
      )
    },
    { 
      id: 'billable', 
      label: 'Billable', 
      minWidth: 80,
      render: (entry) => entry.billable
        ? <Tooltip title="Billable"><CheckCircleIcon fontSize="small" sx={{ color: 'success.main', verticalAlign: 'middle' }} /></Tooltip>
        : <Tooltip title="Non-billable"><MoneyOffIcon fontSize="small" sx={{ color: 'text.disabled', verticalAlign: 'middle' }} /></Tooltip>
    },
    {
      id: 'hourlyRate',
      label: 'Rate',
      minWidth: 110,
      align: 'right',
      render: (entry) => {
        if (!entry.billable) return '—';
        const rate = entry.hourlyRate ?? 0;
        const source = entry.rateSource;
        const rateType = entry.rateType;
        const label = rateType === 'travel' ? 'Travel' : source === 'project' ? 'Project' : source === 'client' ? 'Client' : 'Default';
        return (
          <Tooltip title={`${label} rate`} arrow>
            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
              <Typography variant="body2">{formatCurrency(rate)}/hr</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem', whiteSpace: 'nowrap' }}>
                {label}
              </Typography>
            </Box>
          </Tooltip>
        );
      }
    },
    { 
      id: 'totalAmount', 
      label: 'Amount', 
      minWidth: 100,
      align: 'right',
      render: (entry) => {
        if (!entry.billable) return '—';
        return formatCurrency(entry.totalAmount || 0);
      }
    },
    {
      id: 'invoiced',
      label: 'Invoiced',
      minWidth: 100,
      align: 'center',
      render: (entry) => (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5 }}>
          <Tooltip title={entry.invoiced ? 'Mark as uninvoiced' : 'Mark as invoiced'}>
            <span>
              <IconButton
                size="small"
                onClick={(e) => { e.stopPropagation(); handleToggleInvoiced(entry); }}
                disabled={invoicedUpdating === entry.id}
                color={entry.invoiced ? 'primary' : 'default'}
              >
                {invoicedUpdating === entry.id
                  ? <CircularProgress size={16} />
                  : <ReceiptLongIcon fontSize="small" />}
              </IconButton>
            </span>
          </Tooltip>
          {entry.invoiced && (
            <Chip label="Invoiced" color="primary" size="small" variant="outlined" />
          )}
        </Box>
      )
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      minWidth: 180,
      render: (entry) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Tooltip title="View Details">
            <IconButton
              onClick={(e) => {
                e.stopPropagation();
                handleViewTimesheet(entry);
              }}
              size="small"
            >
              <VisibilityIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          
          <Tooltip title="Edit">
            <IconButton
              onClick={(e) => {
                e.stopPropagation();
                handleEditTimesheet(entry);
              }}
              size="small"
              disabled={entry.invoiced}
            >
              <EditIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          
          <Tooltip title="Delete">
            <IconButton
              onClick={(e) => {
                e.stopPropagation();
                handleDeleteTimesheet(entry.id!);
              }}
              size="small"
              color="error"
              disabled={entry.invoiced}
            >
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      )
    }
  ];
  
  return (
    <Box>
      <PageHeader
        title="Timesheets"
        createButtonLabel="Add Time Entry"
        createButtonAction={() => setIsCreateModalOpen(true)}
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Timesheets' }
        ]}
        actions={
          <>
            <Button
              variant="outlined"
              startIcon={<AssessmentIcon />}
              onClick={() => router.push('/timesheets/reports')}
              sx={{ mr: 1 }}
            >
              Reports
            </Button>
            <Tooltip title="Refresh">
              <IconButton onClick={handleRefresh} disabled={loading}>
                <RefreshIcon />
              </IconButton>
            </Tooltip>
          </>
        }
      />
      
      {/* Calendar View Section - Make collapsible */}
      <Paper sx={{ mb: 2, overflow: 'hidden' }}>
        <Box sx={{ 
          p: 2, 
          display: 'flex', 
          justifyContent: 'space-between',
          alignItems: 'center',
          cursor: 'pointer'
        }}
        onClick={handleToggleCalendar}
        >
          <Typography variant="h6">
            Calendar View
          </Typography>
          <IconButton>
            {calendarExpanded ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
          </IconButton>
        </Box>
        
        <Collapse in={calendarExpanded}>
          <Divider />
          <Box sx={{ p: 3 }}>
            <Box 
              sx={{ 
                height: { xs: '400px', md: '500px' },
                width: '100%',
                position: 'relative',
                '& .fc': { // Target fullcalendar root element
                  width: '100%',
                  height: '100%'
                },
                '& .fc-view-harness': {
                  height: '100% !important' // Force height
                },
                '& .fc-scrollgrid': {
                  border: 'none' // Remove double borders
                },
                '& .fc-scrollgrid-section-header, & .fc-scrollgrid-section-body': {
                  overflow: 'hidden !important' // Prevent overflow
                }
              }}
            >
              <TimeCalendar 
                user={currentUser}
                initialView="month"
                onSelectTimesheet={handleCalendarEntrySelect}
              />
            </Box>
          </Box>
        </Collapse>
      </Paper>
      
      {/* Table Section - Collapsible */}
      <Paper sx={{ mb: 2 }}>
        <Box sx={{ 
          p: 2, 
          display: 'flex', 
          justifyContent: 'space-between',
          alignItems: 'center',
          cursor: 'pointer'
        }}
        onClick={handleToggleTable}
        >
          <Typography variant="h6">
            Time Entries
          </Typography>
          <IconButton>
            {tableExpanded ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
          </IconButton>
        </Box>
        
        <Collapse in={tableExpanded}>
          <Divider />
          <Box sx={{ p: 2, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <TextField
              sx={{ flex: 1, minWidth: 240 }}
              placeholder="Search timesheets by description, project, or client..."
              value={searchTerm}
              onChange={handleSearchChange}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                )
              }}
              variant="outlined"
              size="small"
            />
            {allTags.length > 0 && (
              <Autocomplete
                multiple
                options={allTags}
                value={tagFilter}
                onChange={(_, val) => setTagFilter(val)}
                renderTags={(value, getTagProps) =>
                  value.map((option, index) => (
                    <Chip label={option} size="small" {...getTagProps({ index })} key={option} />
                  ))
                }
                renderInput={(params) => (
                  <TextField {...params} size="small" placeholder="Filter by tag..." label="Tags" />
                )}
                sx={{ minWidth: 200, flex: 1 }}
              />
            )}
          </Box>
          
          <DataTable<EnhancedTimesheet>
            data={filteredTimesheets}
            columns={columns}
            isLoading={loading}
            onRowClick={handleViewTimesheet}
            emptyMessage={error || "No timesheet entries found. Add a new time entry to get started."}
          />
          {hasMore && !searchTerm && (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
              <Button
                variant="outlined"
                onClick={handleLoadMore}
                disabled={loadingMore}
                startIcon={loadingMore ? <CircularProgress size={16} /> : undefined}
              >
                {loadingMore ? 'Loading...' : 'Load More'}
              </Button>
            </Box>
          )}
        </Collapse>
      </Paper>
      
      {/* Create/Edit Time Entry Modal */}
      <TimeEntryModal 
        open={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSaveSuccess={handleSaveSuccess}
        user={currentUser} 
      />
      
      {/* View Time Entry Modal */}
      <TimeEntryViewModal
        open={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        timesheet={selectedTimesheet}
        clientName={selectedTimesheet?.clientName}
        projectName={selectedTimesheet?.projectName}
        hourlyRate={selectedTimesheet?.hourlyRate}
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
    </Box>
  );
};

export default TimesheetsPage;
