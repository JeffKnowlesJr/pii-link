import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuthGuard } from '../hooks/useAuthGuard';
import { useAuth } from '../contexts/AuthContext';
import { 
  Typography, 
  Box, 
  Paper, 
  Button, 
  Divider, 
  CircularProgress,
  Chip
} from '@mui/material';
import PeopleIcon from '@mui/icons-material/People';
import AssignmentIcon from '@mui/icons-material/Assignment';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import BarChartIcon from '@mui/icons-material/BarChart';
import SpeedIcon from '@mui/icons-material/Speed';
import RefreshIcon from '@mui/icons-material/Refresh';
import Tooltip from '@mui/material/Tooltip';
import IconButton from '@mui/material/IconButton';
import PageLayout from '../components/common/PageLayout';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { getClients, Client } from '../firebase/services/clientService';
import { getProjects, Project } from '../firebase/services/projectService';
import { getTimesheetsByDateRange, Timesheet, calculateTimesheetRevenue } from '../firebase/services/timesheetService';
import { getInvoices } from '../firebase/services/invoiceService';
import { formatCurrency as fmtCurrency } from '../utils/currencyFormatter';
import { getExpenses, Expense } from '../firebase/services/expenseService';
import { Timestamp } from 'firebase/firestore';
import MonetizationOnIcon from '@mui/icons-material/MonetizationOn';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import dynamic from 'next/dynamic';

const BarChart = dynamic(() => import('recharts').then(m => m.BarChart), { ssr: false });
const Bar = dynamic(() => import('recharts').then(m => m.Bar), { ssr: false });
const XAxis = dynamic(() => import('recharts').then(m => m.XAxis), { ssr: false });
const YAxis = dynamic(() => import('recharts').then(m => m.YAxis), { ssr: false });
const CartesianGrid = dynamic(() => import('recharts').then(m => m.CartesianGrid), { ssr: false });
const ChartTooltip = dynamic(() => import('recharts').then(m => m.Tooltip), { ssr: false });
const Legend = dynamic(() => import('recharts').then(m => m.Legend), { ssr: false });
const PieChart = dynamic(() => import('recharts').then(m => m.PieChart), { ssr: false });
const Pie = dynamic(() => import('recharts').then(m => m.Pie), { ssr: false });
const Cell = dynamic(() => import('recharts').then(m => m.Cell), { ssr: false });
const ResponsiveContainer = dynamic(() => import('recharts').then(m => m.ResponsiveContainer), { ssr: false });
import { ClientModal } from '../components/clients/ClientModal';
import { ProjectModal } from '../components/projects/ProjectModal';
import { TimeEntryModal } from '../components/timesheets/TimeEntryModal';
import { ClientRetainerCard } from '../components/clients/ClientRetainerCard';
import { OnboardingWizard } from '../components/onboarding/OnboardingWizard';
import { MetricTooltip } from '../components/common/MetricTooltip';
import { getClientRetainerUsage } from '../utils/retainerUtils';

/**
 * Dashboard Page Component
 *
 * The primary dashboard view for authenticated users providing an overview
 * of clients, projects, invoices, and other important metrics.
 */
export default function DashboardPage() {
  useAuthGuard();
  const { currentUser, systemRole, tenantEnabled, tenant } = useAuth();
  const showOnboarding = tenantEnabled && tenant?.settings?.onboardingComplete !== true;
  const router = useRouter();

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [recentTimesheets, setRecentTimesheets] = useState<Timesheet[]>([]);
  const [allTimesheets, setAllTimesheets] = useState<Timesheet[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedClientId, _setSelectedClientId] = useState<string>('');

  // KPI state
  const [weeklyHours, setWeeklyHours] = useState<number>(0);
  const [lastWeekHours, setLastWeekHours] = useState<number>(0);
  const [monthlyRevenue, setMonthlyRevenue] = useState<number>(0);
  const [monthlyBillableHours, setMonthlyBillableHours] = useState<number>(0);
  const [monthlyTotalHours, setMonthlyTotalHours] = useState<number>(0);
  const [todaysHours, setTodaysHours] = useState<number>(0);
  const [outstandingInvoicesCount, setOutstandingInvoicesCount] = useState<number>(0);
  const [outstandingInvoicesAmount, setOutstandingInvoicesAmount] = useState<number>(0);
  const [utilizationRate, setUtilizationRate] = useState<number>(0);
  const [effectiveRate, setEffectiveRate] = useState<number>(0);

  // Chart state
  const [weeklyChartData, setWeeklyChartData] = useState<{ date: string; billable: number; nonBillable: number }[]>([]);
  const [revenueByClientData, setRevenueByClientData] = useState<{ name: string; value: number }[]>([]);

  // Upcoming renewals
  const [upcomingRenewals, setUpcomingRenewals] = useState<Expense[]>([]);

  // Modal states
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [isTimeEntryModalOpen, setIsTimeEntryModalOpen] = useState(false);

  const fetchDashboardData = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    setError(null);

      try {
        const tenantSettings = tenant?.settings;
        const weeklyCapacity = tenantSettings?.weeklyCapacityHours ?? 40;

        // Fetch clients and projects in parallel
        const [clientsData, projectsData] = await Promise.all([
          getClients(currentUser), // Load all clients (including archived) for accurate revenue calculations
          getProjects(currentUser),
        ]);

        setProjects(projectsData);
        setClients(clientsData);

        // Fetch timesheets for the last 30 days (covers this month + last week comparison + 14-day chart)
        const now = new Date();
        const fetchStart = new Date(now);
        fetchStart.setDate(fetchStart.getDate() - 30);
        fetchStart.setHours(0, 0, 0, 0);
        const timesheetsData = await getTimesheetsByDateRange(fetchStart, now, currentUser, 'server');
        setAllTimesheets(timesheetsData);

        // --- Weekly hours (billable only, rolling 7 days) ---
        const weekStart = new Date(now);
        weekStart.setDate(weekStart.getDate() - 7);
        const prevWeekStart = new Date(now);
        prevWeekStart.setDate(prevWeekStart.getDate() - 14);

        const weeklyBillable = timesheetsData.filter(ts => new Date(ts.date) >= weekStart && ts.billable);
        const prevWeekBillable = timesheetsData.filter(ts => {
          const d = new Date(ts.date);
          return d >= prevWeekStart && d < weekStart && ts.billable;
        });
        setWeeklyHours(weeklyBillable.reduce((sum, ts) => sum + ts.duration, 0));
        setLastWeekHours(prevWeekBillable.reduce((sum, ts) => sum + ts.duration, 0));

        // --- Today's hours ---
        const today = new Date();
        const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);
        const todaysHoursTotal = timesheetsData
          .filter(ts => { const d = new Date(ts.date); return d >= todayStart && d < todayEnd; })
          .reduce((sum, ts) => sum + ts.duration, 0);
        setTodaysHours(todaysHoursTotal);

        // --- Monthly metrics ---
        const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
        const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
        const monthlyCapacityHours = weeklyCapacity * (daysInMonth / 7);

        const monthlyTimesheets = timesheetsData.filter(ts => new Date(ts.date) >= monthStart);
        const monthlyBillable = monthlyTimesheets.filter(ts => ts.billable);
        const billableHoursTotal = monthlyBillable.reduce((sum, ts) => sum + ts.duration, 0);
        const totalHoursMonthly = monthlyTimesheets.reduce((sum, ts) => sum + ts.duration, 0);

        // Revenue: use appliedRate when snapshotted, otherwise full cascade with client + tenantSettings
        const revenueTotal = monthlyBillable.reduce((sum, ts) => {
          const project = projectsData.find(p => p.id === ts.projectId);
          const client = clientsData.find(c => c.id === ts.clientId);
          return sum + calculateTimesheetRevenue(ts, project, client, tenantSettings);
        }, 0);

        setMonthlyRevenue(revenueTotal);
        setMonthlyBillableHours(billableHoursTotal);
        setMonthlyTotalHours(totalHoursMonthly);
        setUtilizationRate(monthlyCapacityHours > 0 ? (billableHoursTotal / monthlyCapacityHours) * 100 : 0);
        setEffectiveRate(billableHoursTotal > 0 ? revenueTotal / billableHoursTotal : 0);

        // --- Outstanding invoices ---
        try {
          const invoicesData = await getInvoices(currentUser);
          const outstanding = invoicesData.filter(inv => inv.status !== 'paid' && inv.status !== 'cancelled');
          setOutstandingInvoicesCount(outstanding.length);
          setOutstandingInvoicesAmount(outstanding.reduce((sum, inv) => sum + (inv.total ?? 0), 0));
        } catch {
          // Invoices may not exist yet; silently ignore
        }

        // --- Hours trend chart (last 14 days) ---
        const chartStart = new Date(now);
        chartStart.setDate(chartStart.getDate() - 13);
        chartStart.setHours(0, 0, 0, 0);
        const dayMap: Record<string, { billable: number; nonBillable: number }> = {};
        for (let i = 0; i < 14; i++) {
          const d = new Date(chartStart);
          d.setDate(d.getDate() + i);
          dayMap[d.toISOString().split('T')[0]] = { billable: 0, nonBillable: 0 };
        }
        timesheetsData.forEach(ts => {
          const key = new Date(ts.date).toISOString().split('T')[0];
          if (dayMap[key]) {
            if (ts.billable) dayMap[key].billable += ts.duration;
            else dayMap[key].nonBillable += ts.duration;
          }
        });
        setWeeklyChartData(
          Object.entries(dayMap).map(([date, v]) => ({
            date: new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
            billable: parseFloat(v.billable.toFixed(2)),
            nonBillable: parseFloat(v.nonBillable.toFixed(2)),
          }))
        );

        // --- Revenue by client this month ---
        const clientRevenueMap: Record<string, number> = {};
        monthlyBillable.forEach(ts => {
          const project = projectsData.find(p => p.id === ts.projectId);
          const client = clientsData.find(c => c.id === ts.clientId);
          const rev = calculateTimesheetRevenue(ts, project, client, tenantSettings);
          const clientId = ts.clientId;
          clientRevenueMap[clientId] = (clientRevenueMap[clientId] ?? 0) + rev;
        });
        const revenueByClient = Object.entries(clientRevenueMap)
          .map(([clientId, value]) => ({
            name: clientsData.find(c => c.id === clientId)?.name ?? 'Unknown',
            value: parseFloat(value.toFixed(2)),
          }))
          .filter(d => d.value > 0)
          .sort((a, b) => b.value - a.value)
          .slice(0, 6);
        setRevenueByClientData(revenueByClient);

        // --- Recent activity (last 5 entries by date, then startTime within the same day) ---
        const recentEntries = [...timesheetsData]
          .sort((a, b) => {
            const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
            if (dateDiff !== 0) return dateDiff;
            const aStart = a.startTime ? new Date(a.startTime).getTime() : 0;
            const bStart = b.startTime ? new Date(b.startTime).getTime() : 0;
            return bStart - aStart;
          })
          .slice(0, 5);
        setRecentTimesheets(recentEntries);

        // --- Upcoming expense renewals (next 30 days) ---
        try {
          const expenseResult = await getExpenses(currentUser);
          const thirtyDaysOut = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
          const renewals = expenseResult.data
            .filter(e => {
              if (!e.recurrenceNextDate) return false;
              const nextDate = e.recurrenceNextDate instanceof Timestamp
                ? e.recurrenceNextDate.toDate()
                : e.recurrenceNextDate;
              return nextDate <= thirtyDaysOut;
            })
            .sort((a, b) => {
              const aDate = a.recurrenceNextDate instanceof Timestamp ? a.recurrenceNextDate.toDate() : a.recurrenceNextDate!;
              const bDate = b.recurrenceNextDate instanceof Timestamp ? b.recurrenceNextDate.toDate() : b.recurrenceNextDate!;
              return (aDate as Date).getTime() - (bDate as Date).getTime();
            })
            .slice(0, 5);
          setUpcomingRenewals(renewals);
        } catch {
          // Expenses may fail; don't block dashboard
        }

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load dashboard data';
      if (process.env.NODE_ENV !== 'production') {
        console.error('Error loading dashboard data:', err);
      }
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, tenant?.settings?.weeklyCapacityHours]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Refetch whenever the user navigates back to /dashboard via client-side routing.
  // Without this, Next.js Pages Router reuses the mounted component and never
  // re-runs the initial useEffect, so timesheets edited on another page stay stale.
  const isMountedRef = useRef(false);
  useEffect(() => {
    // Skip the very first render — the fetchDashboardData effect above handles it.
    if (!isMountedRef.current) {
      isMountedRef.current = true;
      return;
    }
    const handleRouteChange = (url: string) => {
      if (url === '/dashboard' || url.startsWith('/dashboard?')) {
        fetchDashboardData();
      }
    };
    router.events.on('routeChangeComplete', handleRouteChange);
    return () => router.events.off('routeChangeComplete', handleRouteChange);
  }, [router.events, fetchDashboardData]);

  // Also refetch when the browser tab becomes visible again (e.g. user opened
  // timesheets in a new tab or switched away and back).
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchDashboardData();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [fetchDashboardData]);

  const quickActions = [
    { label: 'New Client', action: () => setIsClientModalOpen(true), icon: <PeopleIcon />, color: 'primary', primary: true },
    { label: 'New Project', action: () => setIsProjectModalOpen(true), icon: <AssignmentIcon />, color: 'success' },
    { label: 'Track Time', action: () => setIsTimeEntryModalOpen(true), icon: <AccessTimeIcon />, color: 'warning' },
  ];

  const handleClientSaveSuccess = (newClient: Client) => {
    setClients(prev => [...prev, newClient]);
  };

  const handleProjectSaveSuccess = (newProject: Project) => {
    setProjects(prev => [...prev, newProject]);
    if (newProject.clientId === selectedClientId) {
      setSelectedProjectId(newProject.id || '');
    }
  };

  const handleTimeEntrySaveSuccess = () => {
    setIsTimeEntryModalOpen(false);
    fetchDashboardData();
  };

  const isSuperAdmin = systemRole === 'superAdmin';
  const dailyCapacity = (tenant?.settings?.weeklyCapacityHours ?? 40) / 5;

  return (
    <PageLayout 
      title={isSuperAdmin ? 'Admin Dashboard' : 'Dashboard'} 
      subtitle={isSuperAdmin ? 'Manage users, roles, and client viewer assignments.' : 'Welcome to your business overview. Manage your clients, projects, and finances all in one place.'}
    >
      {isSuperAdmin && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 3 }}>
          <Button variant="contained" color="secondary" onClick={() => router.push('/admin/roles')}>
            Manage Users & Roles
          </Button>
          <Button variant="outlined" onClick={() => router.push('/clients')}>Clients</Button>
          <Button variant="outlined" onClick={() => router.push('/projects')}>Projects</Button>
        </Box>
      )}
      {error && (
        <Paper elevation={0} variant="outlined" sx={{ p: 2, mb: 3, borderColor: 'error.main' }}>
          <Typography color="error">{error}</Typography>
        </Paper>
      )}

      {/* KPI Cards — 4 cards */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3, mb: 4 }}>

        {/* 1. Billable hours this week */}
        <Box sx={{ flexBasis: { xs: '100%', sm: 'calc(50% - 12px)', md: 'calc(25% - 18px)' }, flexGrow: 1, minWidth: 160 }}>
          <Paper elevation={0} variant="outlined" component={Link} href="/timesheets" sx={{ p: 3, borderRadius: 2, display: 'block', textDecoration: 'none', color: 'text.primary', '&:hover': { boxShadow: 2, transform: 'translateY(-2px)' }, transition: 'all 0.2s' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <MetricTooltip
                  label="This Week (Billable)"
                  explanation="Billable hours logged in the last 7 days. Compares to the previous 7-day window."
                />
                <Typography variant="h4" fontWeight="bold" sx={{ mt: 0.5 }}>
                  {isLoading ? <CircularProgress size={24} /> : `${weeklyHours.toFixed(1)}h`}
                </Typography>
                {!isLoading && lastWeekHours > 0 && (
                  <Typography variant="caption" color={weeklyHours >= lastWeekHours ? 'success.main' : 'error.main'}>
                    {weeklyHours >= lastWeekHours ? '+' : ''}{(weeklyHours - lastWeekHours).toFixed(1)}h vs last week
                  </Typography>
                )}
              </Box>
              <AccessTimeIcon color="primary" sx={{ fontSize: 36, ml: 1 }} />
            </Box>
          </Paper>
        </Box>

        {/* 2. Revenue this month */}
        <Box sx={{ flexBasis: { xs: '100%', sm: 'calc(50% - 12px)', md: 'calc(25% - 18px)' }, flexGrow: 1, minWidth: 160 }}>
          <Paper elevation={0} variant="outlined" component={Link} href="/invoices" sx={{ p: 3, borderRadius: 2, display: 'block', textDecoration: 'none', color: 'text.primary', '&:hover': { boxShadow: 2, transform: 'translateY(-2px)' }, transition: 'all 0.2s' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <MetricTooltip
                  label="Revenue (This Month)"
                  explanation="Billable revenue estimated from tracked hours and rates this month. Uses the most specific rate available: entry rate → project → client → workspace default."
                />
                <Typography variant="h4" fontWeight="bold" color="success.main" sx={{ mt: 0.5 }}>
                  {isLoading ? <CircularProgress size={24} /> : fmtCurrency(monthlyRevenue)}
                </Typography>
                {!isLoading && monthlyBillableHours > 0 && (
                  <Typography variant="caption" color="text.secondary">
                    {monthlyBillableHours.toFixed(1)}h billed
                  </Typography>
                )}
              </Box>
              <MonetizationOnIcon color="success" sx={{ fontSize: 36, ml: 1 }} />
            </Box>
          </Paper>
        </Box>

        {/* 3. Utilization this month */}
        <Box sx={{ flexBasis: { xs: '100%', sm: 'calc(50% - 12px)', md: 'calc(25% - 18px)' }, flexGrow: 1, minWidth: 160 }}>
          <Paper elevation={0} variant="outlined" component={Link} href="/timesheets/reports" sx={{ p: 3, borderRadius: 2, display: 'block', textDecoration: 'none', color: 'text.primary', '&:hover': { boxShadow: 2, transform: 'translateY(-2px)' }, transition: 'all 0.2s' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <MetricTooltip
                  label="Utilization (This Month)"
                  explanation="Billable hours as a percentage of your weekly capacity target for this month. 65–80% is the healthy freelancer sweet spot. Set your weekly capacity in Settings."
                />
                <Typography variant="h4" fontWeight="bold" color={utilizationRate >= 65 ? 'success.main' : utilizationRate >= 40 ? 'warning.main' : 'text.primary'} sx={{ mt: 0.5 }}>
                  {isLoading ? <CircularProgress size={24} /> : `${utilizationRate.toFixed(0)}%`}
                </Typography>
                {!isLoading && (
                  <Typography variant="caption" color="text.secondary">
                    of {(tenant?.settings?.weeklyCapacityHours ?? 40)}h/wk capacity
                  </Typography>
                )}
              </Box>
              <TrendingUpIcon color="info" sx={{ fontSize: 36, ml: 1 }} />
            </Box>
          </Paper>
        </Box>

        {/* 4. Effective Rate this month */}
        <Box sx={{ flexBasis: { xs: '100%', sm: 'calc(50% - 12px)', md: 'calc(25% - 18px)' }, flexGrow: 1, minWidth: 160 }}>
          <Paper elevation={0} variant="outlined" component={Link} href="/timesheets/reports" sx={{ p: 3, borderRadius: 2, display: 'block', textDecoration: 'none', color: 'text.primary', '&:hover': { boxShadow: 2, transform: 'translateY(-2px)' }, transition: 'all 0.2s' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <MetricTooltip
                  label="Effective Rate (This Month)"
                  explanation="Your blended hourly rate this month: total billable revenue ÷ total billable hours. Measures whether rate changes and project mix are moving your average rate in the right direction."
                />
                {isLoading ? (
                  <CircularProgress size={24} sx={{ mt: 0.5 }} />
                ) : effectiveRate > 0 ? (
                  <>
                    <Typography variant="h4" fontWeight="bold" color="primary.main" sx={{ mt: 0.5 }}>
                      {fmtCurrency(effectiveRate)}/h
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {monthlyBillableHours.toFixed(1)}h billable / {monthlyTotalHours.toFixed(1)}h total
                    </Typography>
                  </>
                ) : (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    Log billable hours to see rate
                  </Typography>
                )}
              </Box>
              <SpeedIcon color="secondary" sx={{ fontSize: 36, ml: 1 }} />
            </Box>
          </Paper>
        </Box>
      </Box>

      {/* Charts row */}
      {(weeklyChartData.some(d => d.billable + d.nonBillable > 0) || revenueByClientData.length > 0) && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3, mb: 4 }}>
          {weeklyChartData.some(d => d.billable + d.nonBillable > 0) && (
            <Box sx={{ flexBasis: { xs: '100%', md: 'calc(60% - 12px)' }, flexGrow: 1, minWidth: 280 }}>
              <Paper elevation={0} variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
                <Typography variant="h6" fontWeight="medium" gutterBottom>
                  Hours Trend (Last 14 Days)
                </Typography>
                <Divider sx={{ mb: 2 }} />
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={weeklyChartData} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} unit="h" />
                    <ChartTooltip formatter={(v: unknown) => [`${(v as number).toFixed(2)}h`]} />
                    <Legend />
                    <Bar dataKey="billable" name="Billable" stackId="a" fill="#556cd6" />
                    <Bar dataKey="nonBillable" name="Non-billable" stackId="a" fill="#b0bec5" />
                  </BarChart>
                </ResponsiveContainer>
              </Paper>
            </Box>
          )}

          {revenueByClientData.length > 0 && (
            <Box sx={{ flexBasis: { xs: '100%', md: 'calc(40% - 12px)' }, flexGrow: 1, minWidth: 240 }}>
              <Paper elevation={0} variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
                <Typography variant="h6" fontWeight="medium" gutterBottom>
                  Revenue by Client (This Month)
                </Typography>
                <Divider sx={{ mb: 2 }} />
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie
                      data={revenueByClientData}
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      dataKey="value"
                      label={({ name, percent }: { name?: string; percent?: number }) => name ? `${name} ${((percent ?? 0) * 100).toFixed(0)}%` : ''}
                      labelLine={false}
                    >
                      {revenueByClientData.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={['#556cd6','#19857b','#f57c00','#e53935','#8e24aa','#00acc1'][index % 6]} />
                      ))}
                    </Pie>
                    <ChartTooltip formatter={(v: unknown) => [fmtCurrency(v as number), 'Revenue']} />
                  </PieChart>
                </ResponsiveContainer>
              </Paper>
            </Box>
          )}
        </Box>
      )}

      {/* Content row */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>

        {/* Business Summary */}
        <Box sx={{ flexBasis: { xs: '100%', md: 'calc(70% - 12px)' }, flexGrow: 1 }}>
          <Paper elevation={0} variant="outlined" sx={{ p: 3, height: '100%', borderRadius: 2 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h6" component="h2" fontWeight="medium">
                Business Summary
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Tooltip title="Refresh dashboard data">
                  <span>
                    <IconButton size="small" onClick={() => fetchDashboardData()} disabled={isLoading}>
                      <RefreshIcon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
                <Button variant="text" color="primary" size="small" endIcon={<BarChartIcon />} component={Link} href="/timesheets/reports">
                  View Reports
                </Button>
              </Box>
            </Box>
            <Divider sx={{ mb: 2 }} />

            {isLoading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
                <CircularProgress />
              </Box>
            ) : (
              <Box>
                <Box sx={{ py: 1.5, display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="body1">Active Projects:</Typography>
                  <Typography variant="body1" fontWeight="bold">
                    {projects.filter(p => p.status === 'Active').length}
                  </Typography>
                </Box>

                <Box sx={{ py: 1.5, display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="body1">Active Clients:</Typography>
                  <Typography variant="body1" fontWeight="bold">
                    {clients.filter(c => c.status === 'Active').length}
                  </Typography>
                </Box>

                <Box sx={{ py: 1.5, display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="body1">Hours (Today):</Typography>
                  <Typography variant="body1" fontWeight="bold" color={todaysHours > 0 ? 'success.main' : 'text.secondary'}>
                    {todaysHours.toFixed(1)}h
                  </Typography>
                </Box>

                {/* Outstanding Invoices */}
                <Box
                  sx={{ py: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid', borderColor: 'divider', cursor: 'pointer', '&:hover': { color: 'primary.main' } }}
                  component={Link}
                  href="/invoices"
                  style={{ textDecoration: 'none', color: 'inherit' }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <ReceiptLongIcon sx={{ fontSize: 18, color: outstandingInvoicesCount > 0 ? 'warning.main' : 'text.disabled' }} />
                    <Typography variant="body1">Outstanding Invoices:</Typography>
                  </Box>
                  <Box sx={{ textAlign: 'right' }}>
                    <Typography variant="body1" fontWeight="bold" color={outstandingInvoicesCount > 0 ? 'warning.main' : 'text.secondary'}>
                      {outstandingInvoicesCount}
                    </Typography>
                    {outstandingInvoicesAmount > 0 && (
                      <Typography variant="caption" color="text.secondary" display="block">
                        {fmtCurrency(outstandingInvoicesAmount)} owed
                      </Typography>
                    )}
                  </Box>
                </Box>

                <Divider sx={{ my: 2 }} />

                {/* Today's Progress */}
                <Box sx={{ mb: 3 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                    <Typography variant="subtitle2" color="text.secondary">
                      Today&apos;s Progress
                    </Typography>
                    <Typography variant="body2" color={todaysHours >= dailyCapacity ? 'success.main' : 'warning.main'}>
                      {todaysHours.toFixed(1)} / {dailyCapacity.toFixed(1)}h
                    </Typography>
                  </Box>
                  <Box sx={{ width: '100%', height: 6, bgcolor: 'grey.200', borderRadius: 3, overflow: 'hidden' }}>
                    <Box sx={{
                      width: `${Math.min((todaysHours / dailyCapacity) * 100, 100)}%`,
                      height: '100%',
                      bgcolor: todaysHours >= dailyCapacity ? 'success.main' : 'primary.main',
                      transition: 'width 0.3s ease'
                    }} />
                  </Box>
                </Box>

                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 2 }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Recent Activity
                  </Typography>
                  <Typography variant="caption" color="text.disabled">
                    Last 30 days
                  </Typography>
                </Box>

                {recentTimesheets.length > 0 ? (
                  <Box>
                    {recentTimesheets.map((timesheet, index) => {
                      const client = clients.find(c => c.id === timesheet.clientId);
                      const project = projects.find(p => p.id === timesheet.projectId);
                      const rev = calculateTimesheetRevenue(timesheet, project, client, tenant?.settings);

                      return (
                        <Box
                          key={timesheet.id}
                          sx={{ py: 1.5, borderBottom: index < recentTimesheets.length - 1 ? '1px solid' : 'none', borderColor: 'divider' }}
                        >
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 0.5 }}>
                            <Typography variant="body2" sx={{ fontWeight: 500, flex: 1, pr: 1 }}>
                              {timesheet.description}
                            </Typography>
                            <Typography variant="body2" color="success.main" sx={{ fontWeight: 600 }}>
                              {timesheet.duration.toFixed(1)}h
                            </Typography>
                          </Box>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Typography variant="caption" color="text.secondary">
                              {client?.name || 'Unknown'} • {project?.name || 'Unknown'}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {new Date(timesheet.date).toLocaleDateString()} {timesheet.billable && rev > 0 ? `• ${fmtCurrency(rev)}` : ''}
                            </Typography>
                          </Box>
                        </Box>
                      );
                    })}
                  </Box>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    No recent activity recorded yet.
                  </Typography>
                )}
              </Box>
            )}
          </Paper>
        </Box>

        {/* Quick Actions */}
        <Box sx={{ flexBasis: { xs: '100%', md: 'calc(30% - 12px)' }, flexGrow: 1 }}>
          <Paper elevation={0} variant="outlined" sx={{ p: 3, borderRadius: 2, height: '100%' }}>
            <Typography variant="h6" component="h2" fontWeight="medium" gutterBottom>
              Quick Actions
            </Typography>
            <Divider sx={{ mb: 2 }} />

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {quickActions.map((action, index) => (
                <Button
                  key={index}
                  onClick={action.action}
                  variant={action.primary ? 'contained' : 'outlined'}
                  color={action.color as 'primary' | 'success' | 'warning'}
                  startIcon={action.icon}
                  fullWidth
                  sx={{ justifyContent: 'flex-start', textAlign: 'left', py: 1.5 }}
                >
                  {action.label}
                </Button>
              ))}
            </Box>

            <Divider sx={{ my: 3 }} />

            <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 2 }}>
              Reports &amp; Timesheets
            </Typography>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <Button
                variant="outlined"
                color="primary"
                startIcon={<BarChartIcon />}
                fullWidth
                component={Link}
                href="/timesheets/reports"
              >
                View Time Reports
              </Button>

              <Button
                variant="outlined"
                color="secondary"
                startIcon={<AccessTimeIcon />}
                fullWidth
                component={Link}
                href="/timesheets"
              >
                View All Timesheets
              </Button>
            </Box>
          </Paper>
        </Box>

        {/* Upcoming Renewals — full width, conditional */}
        {upcomingRenewals.length > 0 && (
          <Box sx={{ flexBasis: '100%' }}>
            <Paper elevation={0} variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6" component="h2" fontWeight="medium">
                  Upcoming Renewals
                </Typography>
                <Button variant="text" size="small" component={Link} href="/expenses">
                  View All
                </Button>
              </Box>
              <Divider sx={{ mb: 2 }} />
              {upcomingRenewals.map((expense) => {
                const nextDate = expense.recurrenceNextDate instanceof Timestamp
                  ? expense.recurrenceNextDate.toDate()
                  : expense.recurrenceNextDate!;
                const daysUntil = Math.ceil(((nextDate as Date).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
                const chipColor: 'error' | 'warning' | 'success' = daysUntil < 0 ? 'error' : daysUntil <= 14 ? 'warning' : 'success';
                const chipLabel = daysUntil < 0 ? `${Math.abs(daysUntil)}d overdue` : daysUntil === 0 ? 'Today' : `in ${daysUntil}d`;
                const freqLabel = expense.recurrenceFrequency
                  ? expense.recurrenceFrequency.charAt(0).toUpperCase() + expense.recurrenceFrequency.slice(1)
                  : '';

                return (
                  <Box
                    key={expense.id}
                    sx={{ py: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid', borderColor: 'divider', '&:last-child': { borderBottom: 'none' } }}
                  >
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {expense.description}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {freqLabel} &middot; {(nextDate as Date).toLocaleDateString()}
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, ml: 2 }}>
                      <Typography variant="body2" fontWeight="bold">
                        {fmtCurrency(expense.amount, expense.currency || 'USD')}
                      </Typography>
                      <Chip label={chipLabel} color={chipColor} size="small" />
                    </Box>
                  </Box>
                );
              })}
            </Paper>
          </Box>
        )}

        {/* Client Retainer Status — full width, conditional */}
        {(() => {
          const retainerClients = clients.filter(c => c.retainer?.isActive && c.status === 'Active');
          if (retainerClients.length === 0) return null;
          const cards = retainerClients.flatMap(client => {
            const result = getClientRetainerUsage(client, allTimesheets, projects, tenant?.settings);
            if (!result) return [];
            return [{ client, ...result }];
          });
          if (cards.length === 0) return null;
          return (
            <Box sx={{ flexBasis: '100%' }}>
              <Paper elevation={0} variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                  <Typography variant="h6" component="h2" fontWeight="medium">
                    Active Retainers
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Typography variant="caption" color="text.disabled">
                      Based on last 30 days
                    </Typography>
                    <Tooltip title="Refresh retainer data">
                      <span>
                        <IconButton size="small" onClick={() => fetchDashboardData()} disabled={isLoading}>
                          <RefreshIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </Box>
                </Box>
                <Divider sx={{ mb: 2 }} />
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                  {cards.map(({ client, usage, period }) => (
                    <Box key={client.id} sx={{ flex: '1 1 280px', minWidth: 240 }}>
                      <ClientRetainerCard client={client} usage={usage} period={period} />
                    </Box>
                  ))}
                </Box>
              </Paper>
            </Box>
          );
        })()}
      </Box>

      <ClientModal
        open={isClientModalOpen}
        onClose={() => setIsClientModalOpen(false)}
        onSaveSuccess={handleClientSaveSuccess}
        user={currentUser}
      />

      <ProjectModal
        open={isProjectModalOpen}
        onClose={() => setIsProjectModalOpen(false)}
        onSaveSuccess={handleProjectSaveSuccess}
        user={currentUser}
        clientId={selectedClientId}
      />

      <TimeEntryModal
        open={isTimeEntryModalOpen}
        onClose={() => setIsTimeEntryModalOpen(false)}
        onSaveSuccess={handleTimeEntrySaveSuccess}
        user={currentUser}
        clientId={selectedClientId}
        projectId={selectedProjectId}
      />

      <OnboardingWizard open={!!showOnboarding} onClose={() => {}} />
    </PageLayout>
  );
}
