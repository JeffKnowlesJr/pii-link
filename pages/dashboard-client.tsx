import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import PageLayout from '../components/common/PageLayout';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase/firebase';
import { collection, getDocs, query, where, doc, getDoc, Timestamp, orderBy, limit } from 'firebase/firestore';
import { Box, Paper, Typography, CircularProgress, Alert, Chip } from '@mui/material';
import { formatDate } from '../utils/dateFormatter';

type ClientRow = {
  id: string;
  name?: string;
  tenantId?: string;
};

type ProjectRow = {
  id: string;
  name: string;
  status: string;
  clientId: string;
};

type TimesheetRow = {
  id: string;
  description: string;
  date: Date;
  duration: number;
  projectName?: string;
  billable: boolean;
};

export default function ClientViewerDashboard() {
  const { currentUser, loading, tenantEnabled, systemRole, clientViewerOf } = useAuth();
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [timesheets, setTimesheets] = useState<TimesheetRow[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);

  // Guard: only allow authenticated, non-tenant users here; tenants go to /dashboard
  useEffect(() => {
    if (loading) return;
    if (!currentUser) {
      router.push('/auth/login');
      return;
    }
    if (tenantEnabled && systemRole !== 'superAdmin') {
      router.replace('/dashboard');
      return;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, loading, router, tenantEnabled]);

  useEffect(() => {
    const run = async () => {
      if (!currentUser || !clientViewerOf) return;
      setIsLoading(true);
      setActivityLoading(true);
      try {
        // Parse clientViewerOf array which contains "tenantId:clientId" format
        const clientPromises = clientViewerOf.map(async (assignment) => {
          const [tenantId, clientId] = assignment.split(':');
          if (!tenantId || !clientId) return null;
          
          try {
            const clientRef = doc(db, 'tenants', tenantId, 'clients', clientId);
            const clientSnap = await getDoc(clientRef);
            if (clientSnap.exists()) {
              return { 
                id: clientSnap.id, 
                name: clientSnap.data().name || 'Unknown Client',
                tenantId 
              };
            }
          } catch (error) {
            if (process.env.NODE_ENV !== 'production') {
              console.error(`Error loading client ${clientId} from tenant ${tenantId}:`, error);
            }
          }
          return null;
        });
        
        const loadedClients = await Promise.all(clientPromises);
        const rows: ClientRow[] = loadedClients.filter((c): c is NonNullable<typeof c> => c !== null);
        setClients(rows);
        
        // Fetch activity data for all assigned clients
        await fetchActivityData(rows);
      } finally {
        setIsLoading(false);
      }
    };
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, clientViewerOf]);

  const fetchActivityData = async (clientRows: ClientRow[]) => {
    try {
      const allProjects: ProjectRow[] = [];
      const allTimesheets: TimesheetRow[] = [];

      console.log('[ClientPortal] Fetching activity for clients:', clientRows);

      for (const client of clientRows) {
        if (!client.tenantId) {
          console.log('[ClientPortal] Skipping client without tenantId:', client);
          continue;
        }

        console.log('[ClientPortal] Fetching projects for client:', client.id, 'in tenant:', client.tenantId);

        // Fetch projects for this client
        try {
          const projectsRef = collection(db, 'tenants', client.tenantId, 'projects');
          const projectsQuery = query(
            projectsRef, 
            where('clientId', '==', client.id),
            orderBy('createdAt', 'desc')
          );
          console.log('[ClientPortal] Running projects query...');
          const projectsSnap = await getDocs(projectsQuery);
          console.log('[ClientPortal] Projects query returned:', projectsSnap.size, 'documents');
          
          const clientProjects: ProjectRow[] = [];
          projectsSnap.forEach((doc) => {
            const data = doc.data();
            clientProjects.push({
              id: doc.id,
              name: data.name || 'Unnamed Project',
              status: data.status || 'Active',
              clientId: client.id
            });
          });
          allProjects.push(...clientProjects);

          // Fetch recent timesheets for this client (last 10)
          try {
            const timesheetsRef = collection(db, 'tenants', client.tenantId, 'timesheets');
            const timesheetsQuery = query(
              timesheetsRef,
              where('clientId', '==', client.id),
              orderBy('date', 'desc'),
              limit(10)
            );
            console.log('[ClientPortal] Running timesheets query...');
            const timesheetsSnap = await getDocs(timesheetsQuery);
            console.log('[ClientPortal] Timesheets query returned:', timesheetsSnap.size, 'documents');
            
            timesheetsSnap.forEach((doc) => {
              const data = doc.data();
              const projectName = clientProjects.find(p => p.id === data.projectId)?.name;
              
              allTimesheets.push({
                id: doc.id,
                description: data.description || 'No description',
                date: data.date instanceof Timestamp ? data.date.toDate() : new Date(data.date),
                duration: data.duration || 0,
                projectName,
                billable: data.billable || false
              });
            });
          } catch (error) {
            console.error(`[ClientPortal] Error loading timesheets for client ${client.id}:`, error);
          }
        } catch (error) {
          console.error(`[ClientPortal] Error loading projects for client ${client.id}:`, error);
        }
      }

      console.log('[ClientPortal] Final results - Projects:', allProjects.length, 'Timesheets:', allTimesheets.length);
      setProjects(allProjects);
      setTimesheets(allTimesheets);
    } catch (error) {
      console.error('[ClientPortal] Error loading activity data:', error);
    } finally {
      setActivityLoading(false);
    }
  };

  return (
    <PageLayout title="Client Portal" subtitle="Read-only access to your assigned projects and activity.">
      <Alert severity="info" sx={{ mb: 2 }}>
        You have read-only access. If you need more access, contact your administrator.
      </Alert>
      {isLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          {/* Compact Assigned Clients row */}
          {clients.length > 0 && (
            <Box sx={{ mb: 3 }}>
              <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1.5 }}>
                Viewing activity for:
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                {clients.map((c) => (
                  <Chip 
                    key={c.id} 
                    label={c.name || 'Client'} 
                    variant="outlined"
                    color="primary"
                    sx={{ fontWeight: 500 }}
                  />
                ))}
              </Box>
            </Box>
          )}

          {/* Two-column activity grid on wide screens */}
          {activityLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress />
            </Box>
          ) : (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 3 }}>
              {/* Projects Section */}
              <Paper variant="outlined" elevation={0} sx={{ p: 3, borderRadius: 2 }}>
                <Typography variant="h6" sx={{ mb: 2, fontWeight: 600 }}>
                  Projects ({projects.length})
                </Typography>
                {projects.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">No projects assigned yet.</Typography>
                ) : (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    {projects.map((project) => (
                      <Box
                        key={project.id}
                        sx={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          p: 2,
                          bgcolor: 'background.paper',
                          borderRadius: 1,
                          border: '1px solid',
                          borderColor: 'divider',
                          transition: 'all 0.2s',
                          '&:hover': { bgcolor: 'action.hover' }
                        }}
                      >
                        <Typography variant="body1" sx={{ fontWeight: 500 }}>{project.name}</Typography>
                        <Chip
                          label={project.status}
                          size="small"
                          color={project.status === 'Active' ? 'success' : 'default'}
                        />
                      </Box>
                    ))}
                  </Box>
                )}
              </Paper>

              {/* Recent Timesheets Section */}
              <Paper variant="outlined" elevation={0} sx={{ p: 3, borderRadius: 2 }}>
                <Typography variant="h6" sx={{ mb: 2, fontWeight: 600 }}>
                  Recent Time Entries
                </Typography>
                {timesheets.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">No time entries recorded yet.</Typography>
                ) : (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    {timesheets.map((timesheet) => (
                      <Box
                        key={timesheet.id}
                        sx={{
                          p: 2,
                          bgcolor: 'background.paper',
                          borderRadius: 1,
                          border: '1px solid',
                          borderColor: 'divider',
                          borderLeft: '4px solid',
                          borderLeftColor: timesheet.billable ? 'success.main' : 'divider',
                          transition: 'all 0.2s',
                          '&:hover': { bgcolor: 'action.hover' }
                        }}
                      >
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
                            <Typography variant="body1" sx={{ fontWeight: 500, flex: 1, pr: 2 }}>
                              {timesheet.description}
                            </Typography>
                            <Typography variant="h6" color="primary" sx={{ fontWeight: 600 }}>
                              {timesheet.duration.toFixed(1)}h
                            </Typography>
                          </Box>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Typography variant="body2" color="text.secondary">
                              {timesheet.projectName || 'No project'} • {formatDate(timesheet.date)}
                            </Typography>
                            {timesheet.billable && (
                              <Chip label="Billable" size="small" color="success" sx={{ height: 20, fontSize: '0.7rem' }} />
                            )}
                          </Box>
                        </Box>
                      ))}
                    </Box>
                  )}
                </Paper>
            </Box>
          )}
        </>
      )}
    </PageLayout>
  );
}


