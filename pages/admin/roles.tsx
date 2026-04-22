import React, { useState } from 'react';
import { useRouter } from 'next/router';
import PageLayout from '../../components/common/PageLayout';
import { Box, Paper, TextField, Button, MenuItem, Typography, Divider, Alert, Autocomplete, CircularProgress, Table, TableBody, TableCell, TableHead, TableRow, Chip, IconButton, Tooltip } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { useAuth } from '../../contexts/AuthContext';
import { useAuthGuard } from '../../hooks/useAuthGuard';
import { isRolesLoaded, isSuperAdmin } from '../../utils/roles';
import { db } from '../../firebase/firebase';
import { collection, collectionGroup, getDocs, orderBy, query, limit, doc, setDoc, updateDoc, getDoc, serverTimestamp, arrayUnion, arrayRemove } from 'firebase/firestore';

type ClientOption = { id: string; tenantId: string; name?: string };

type ViewerAssignment = {
  uid: string;
  email?: string;
  displayName?: string;
  tenantId: string;
  clientId: string;
  clientName?: string;
};

export default function RolesAdminPage() {
  useAuthGuard();
  const router = useRouter();
  const { systemRole, tenantEnabled, clientViewerOf, currentUser } = useAuth();
  const [targetUid, setTargetUid] = useState('');
  // role here represents the systemRole selection plus a UI-only 'admin' sentinel that maps to tenantEnabled=true
  const [role, setRole] = useState<'noAccess' | 'viewer' | 'admin' | 'superAdmin' | ''>('');
  const [tenantEnabledInput, setTenantEnabledInput] = useState('');
  const [selectedClient, setSelectedClient] = useState<ClientOption | null>(null);
  const [viewerUid, setViewerUid] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingLists, setLoadingLists] = useState(true);
  const [users, setUsers] = useState<{ id: string; email?: string; displayName?: string }[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [assignments, setAssignments] = useState<ViewerAssignment[]>([]);
  const [removingKey, setRemovingKey] = useState<string | null>(null);

  // Wait for role document to load before deciding access
  const rolesLoading = !isRolesLoaded({ systemRole, tenantEnabled, clientViewerOf });
  // Super admin privileges for actions; page renders read-only otherwise
  const isAdmin = isSuperAdmin({ systemRole, tenantEnabled, clientViewerOf });

  // Load options for users, clients, and existing viewer assignments
  React.useEffect(() => {
    const run = async () => {
      if (!currentUser || !isAdmin) {
        setLoadingLists(false);
        return;
      }
      
      try {
        const [usersSnap, clientsSnap, rolesSnap] = await Promise.all([
          // Users — may fail due to rules, handled gracefully
          getDocs(query(collection(db, 'users'), orderBy('email'), limit(200)))
            .catch(err => {
              console.warn('[admin] Could not load users', err);
              return { docs: [] } as any;
            }),
          // Clients via collectionGroup (legacy /clients is denied)
          getDocs(query(collectionGroup(db, 'clients'), orderBy('name'), limit(200)))
            .then(snap => ({
              docs: snap.docs.map(d => {
                const pathParts = d.ref.path.split('/');
                return { id: d.id, tenantId: pathParts[1] ?? '', name: d.data().name };
              })
            }))
            .catch(err => {
              console.warn('[admin] Could not load clients', err);
              return { docs: [] } as any;
            }),
          // All userRoles docs (superAdmin can list)
          getDocs(collection(db, 'userRoles'))
            .catch(err => {
              console.warn('[admin] Could not load userRoles', err);
              return { docs: [] } as any;
            }),
        ]);

        const loadedUsers: { id: string; email?: string; displayName?: string }[] =
          usersSnap.docs.map((d: any) => ({ id: d.id, ...(d.data() as any) }));
        const loadedClients: ClientOption[] =
          (clientsSnap.docs as ClientOption[]).filter((c) => c.tenantId);

        setUsers(loadedUsers);
        setClients(loadedClients);

        // Build flat assignment list from userRoles docs
        const flat: ViewerAssignment[] = [];
        for (const roleDoc of rolesSnap.docs as any[]) {
          const data = roleDoc.data();
          const cvo: string[] = Array.isArray(data.clientViewerOf) ? data.clientViewerOf : [];
          if (cvo.length === 0) continue;
          const user = loadedUsers.find(u => u.id === roleDoc.id);
          for (const key of cvo) {
            const [tenantId, clientId] = key.split(':');
            if (!tenantId || !clientId) continue;
            const client = loadedClients.find(c => c.id === clientId && c.tenantId === tenantId);
            flat.push({
              uid: roleDoc.id,
              email: user?.email,
              displayName: user?.displayName,
              tenantId,
              clientId,
              clientName: client?.name,
            });
          }
        }
        setAssignments(flat);
      } catch (e) {
        console.error('[admin] Unexpected error loading lists', e);
        setError('Failed to load admin data. Check console for details.');
      } finally {
        setLoadingLists(false);
      }
    };
    run();
  }, [currentUser, isAdmin]);

  // Refresh just the assignments panel after add/remove actions
  const refreshAssignments = async (
    currentUsers: { id: string; email?: string; displayName?: string }[],
    currentClients: ClientOption[]
  ) => {
    try {
      const rolesSnap = await getDocs(collection(db, 'userRoles'));
      const flat: ViewerAssignment[] = [];
      for (const roleDoc of rolesSnap.docs) {
        const data = roleDoc.data();
        const cvo: string[] = Array.isArray(data.clientViewerOf) ? data.clientViewerOf : [];
        if (cvo.length === 0) continue;
        const user = currentUsers.find(u => u.id === roleDoc.id);
        for (const key of cvo) {
          const [tenantId, clientId] = key.split(':');
          if (!tenantId || !clientId) continue;
          const client = currentClients.find(c => c.id === clientId && c.tenantId === tenantId);
          flat.push({
            uid: roleDoc.id,
            email: user?.email,
            displayName: user?.displayName,
            tenantId,
            clientId,
            clientName: client?.name,
          });
        }
      }
      setAssignments(flat);
    } catch (e) {
      console.warn('[admin] Could not refresh assignments', e);
    }
  };

  const userLabel = (u?: { id: string; email?: string; displayName?: string }) => {
    if (!u) return '';
    const name = (u.displayName || '').trim();
    const email = (u.email || '').trim();
    const shortId = u.id.slice(0, 6);
    if (name && email) return `${name} (${email})`;
    if (email) return `${email} (${shortId})`;
    if (name) return `${name} (${shortId})`;
    return shortId;
  };

  const clientLabel = (c?: ClientOption | null) => {
    if (!c) return '';
    return `${c.name || 'Client'} (${c.id.slice(0,4)})`;
  };

  const handleSetRole = async () => {
    setMessage(null); setError(null);
    try {
      const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (role === 'admin') {
        payload.systemRole = null;
        payload.tenantEnabled = true;
      } else {
        payload.systemRole = role || null;
        if (tenantEnabledInput !== '') payload.tenantEnabled = tenantEnabledInput === 'true';
      }
      await setDoc(doc(db, 'userRoles', targetUid), payload, { merge: true });
      setMessage('Role updated');
    } catch (e: any) {
      console.error('[admin] setUserRole failed:', e);
      const errorMsg = e.code ? `${e.code}: ${e.message}` : e.message || 'Failed';
      setError(`Role update failed: ${errorMsg}`);
    }
  };

  const handleAddViewer = async () => {
    setMessage(null); setError(null);
    if (!selectedClient || !viewerUid) {
      setError('Select a client and a viewer user.');
      return;
    }
    const assignmentKey = `${selectedClient.tenantId}:${selectedClient.id}`;
    try {
      const viewerRoleRef = doc(db, 'userRoles', viewerUid);
      const viewerSnap = await getDoc(viewerRoleRef);
      if (!viewerSnap.exists()) {
        await setDoc(viewerRoleRef, {
          systemRole: null,
          tenantEnabled: false,
          clientViewerOf: [assignmentKey],
          updatedAt: serverTimestamp()
        }, { merge: true });
      } else {
        await updateDoc(viewerRoleRef, {
          clientViewerOf: arrayUnion(assignmentKey),
          updatedAt: serverTimestamp()
        });
      }
      setMessage('Viewer added to client');
      await refreshAssignments(users, clients);
    } catch (e: any) {
      console.error('[admin] addViewer failed:', e);
      setError(e.message || 'Failed to add viewer');
    }
  };

  const handleRemoveViewer = async () => {
    setMessage(null); setError(null);
    if (!selectedClient || !viewerUid) {
      setError('Select a client and a viewer user.');
      return;
    }
    const assignmentKey = `${selectedClient.tenantId}:${selectedClient.id}`;
    try {
      await updateDoc(doc(db, 'userRoles', viewerUid), {
        clientViewerOf: arrayRemove(assignmentKey),
        updatedAt: serverTimestamp()
      });
      setMessage('Viewer removed from client');
      await refreshAssignments(users, clients);
    } catch (e: any) {
      console.error('[admin] removeViewer failed:', e);
      setError(e.message || 'Failed to remove viewer');
    }
  };

  // Inline remove from the audit table
  const handleRemoveAssignment = async (assignment: ViewerAssignment) => {
    setMessage(null); setError(null);
    const key = `${assignment.tenantId}:${assignment.clientId}`;
    setRemovingKey(`${assignment.uid}:${key}`);
    try {
      await updateDoc(doc(db, 'userRoles', assignment.uid), {
        clientViewerOf: arrayRemove(key),
        updatedAt: serverTimestamp()
      });
      setMessage(`Removed access for ${assignment.email || assignment.uid}`);
      await refreshAssignments(users, clients);
    } catch (e: any) {
      console.error('[admin] removeAssignment failed:', e);
      setError(e.message || 'Failed to remove assignment');
    } finally {
      setRemovingKey(null);
    }
  };

  if (rolesLoading) {
    return (
      <PageLayout title="Admin" subtitle="Super admin only">
        <Alert severity="info">Loading...</Alert>
      </PageLayout>
    );
  }

  if (!isAdmin) {
    router.replace('/dashboard');
    return null;
  }

  return (
    <PageLayout title="User & Role Administration" subtitle={isAdmin ? "Manage roles and client viewer assignments." : "Super admin only – actions are disabled for your account."}>
      {!isAdmin && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          You are not a super admin. The controls below are disabled.
        </Alert>
      )}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
        <Paper sx={{ p: 3, borderRadius: 2, flexBasis: '380px', flexGrow: 1 }} variant="outlined">
          <Typography variant="h6" sx={{ mb: 1 }}>Set User Role</Typography>
          <Divider sx={{ mb: 2 }} />
          <Autocomplete
            options={users}
            getOptionLabel={(o) => userLabel(o)}
            loading={loadingLists}
            disabled={!isAdmin}
            onChange={(_, val) => setTargetUid(val?.id || '')}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Target User"
                placeholder="Search user by name/email"
                sx={{ mb: 2 }}
                InputProps={{
                  ...params.InputProps,
                  endAdornment: (
                    <>
                      {loadingLists ? <CircularProgress color="inherit" size={16} /> : null}
                      {params.InputProps.endAdornment}
                    </>
                  )
                }}
              />
            )}
          />
          <TextField select fullWidth label="System Role" value={role} onChange={(e) => setRole(e.target.value as any)} sx={{ mb: 1 }} disabled={!isAdmin}>
            <MenuItem value="">(unset)</MenuItem>
            <MenuItem value="noAccess">No Access (default)</MenuItem>
            <MenuItem value="viewer">Viewer (client portal via assignments)</MenuItem>
            <MenuItem value="admin">Admin (tenant access)</MenuItem>
            <MenuItem value="superAdmin">Super Admin (full control)</MenuItem>
          </TextField>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
            Tip: Admin (tenant) access is controlled separately via the toggle below.
          </Typography>
          <TextField select fullWidth label="Admin (Tenant Access)" value={tenantEnabledInput} onChange={(e) => setTenantEnabledInput(e.target.value)} sx={{ mb: 2 }} disabled={!isAdmin}>
            <MenuItem value="">(no change)</MenuItem>
            <MenuItem value="true">Enable tenant access (Admin)</MenuItem>
            <MenuItem value="false">Disable tenant access</MenuItem>
          </TextField>
          <Button variant="contained" onClick={handleSetRole} disabled={!isAdmin}>Save</Button>
        </Paper>

        <Paper sx={{ p: 3, borderRadius: 2, flexBasis: '380px', flexGrow: 1 }} variant="outlined">
          <Typography variant="h6" sx={{ mb: 1 }}>Manage Client Viewers</Typography>
          <Divider sx={{ mb: 2 }} />
          <Autocomplete<ClientOption>
            options={clients}
            getOptionLabel={(o) => clientLabel(o)}
            value={selectedClient}
            loading={loadingLists}
            disabled={!isAdmin}
            onChange={(_, val) => setSelectedClient(val ?? null)}
            isOptionEqualToValue={(a, b) => a.tenantId === b.tenantId && a.id === b.id}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Client"
                placeholder="Select client"
                sx={{ mb: 2 }}
                InputProps={{
                  ...params.InputProps,
                  endAdornment: (
                    <>
                      {loadingLists ? <CircularProgress color="inherit" size={16} /> : null}
                      {params.InputProps.endAdornment}
                    </>
                  )
                }}
              />
            )}
          />
          <Autocomplete
            options={users}
            getOptionLabel={(o) => userLabel(o)}
            loading={loadingLists}
            disabled={!isAdmin}
            onChange={(_, val) => setViewerUid(val?.id || '')}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Viewer User"
                placeholder="Select viewer"
                sx={{ mb: 2 }}
                InputProps={{
                  ...params.InputProps,
                  endAdornment: (
                    <>
                      {loadingLists ? <CircularProgress color="inherit" size={16} /> : null}
                      {params.InputProps.endAdornment}
                    </>
                  )
                }}
              />
            )}
          />
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button variant="contained" onClick={handleAddViewer} disabled={!isAdmin || !selectedClient || !viewerUid}>Add</Button>
            <Button variant="outlined" color="error" onClick={handleRemoveViewer} disabled={!isAdmin || !selectedClient || !viewerUid}>Remove</Button>
          </Box>
        </Paper>
      </Box>

      {message && <Alert sx={{ mt: 2 }} severity="success">{message}</Alert>}
      {error && <Alert sx={{ mt: 2 }} severity="error">{error}</Alert>}

      {/* Viewer Assignments Audit Panel */}
      <Paper sx={{ p: 3, borderRadius: 2, mt: 3 }} variant="outlined">
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
          <Typography variant="h6">Client Viewer Assignments</Typography>
          {assignments.length > 0 && (
            <Chip label={`${assignments.length} active`} size="small" color="primary" variant="outlined" />
          )}
        </Box>
        <Divider sx={{ mb: 2 }} />

        {loadingLists ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 1 }}>
            <CircularProgress size={16} />
            <Typography variant="body2" color="text.secondary">Loading assignments…</Typography>
          </Box>
        ) : assignments.length === 0 ? (
          <Alert severity="info" sx={{ py: 0.75 }}>
            No client viewer assignments yet. Use the panel above to grant access.
          </Alert>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 600 }}>User</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Email</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Client</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Tenant ID</TableCell>
                <TableCell align="right" sx={{ fontWeight: 600 }}>Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {assignments.map((a) => {
                const rowKey = `${a.uid}:${a.tenantId}:${a.clientId}`;
                const isRemoving = removingKey === `${a.uid}:${a.tenantId}:${a.clientId}`;
                return (
                  <TableRow key={rowKey} sx={{ opacity: isRemoving ? 0.4 : 1 }}>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {a.displayName || a.uid.slice(0, 8) + '…'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">
                        {a.email || '—'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {a.clientName || a.clientId.slice(0, 8) + '…'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.disabled" sx={{ fontFamily: 'monospace' }}>
                        {a.tenantId.slice(0, 10)}…
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Tooltip title="Remove access">
                        <span>
                          <IconButton
                            size="small"
                            color="error"
                            disabled={!isAdmin || isRemoving}
                            onClick={() => handleRemoveAssignment(a)}
                          >
                            {isRemoving ? <CircularProgress size={16} /> : <DeleteOutlineIcon fontSize="small" />}
                          </IconButton>
                        </span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Paper>
    </PageLayout>
  );
}


