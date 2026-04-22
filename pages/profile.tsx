import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { useAuthGuard } from '../hooks/useAuthGuard';
import { useAuth } from '../contexts/AuthContext';
import {
  updateProfile,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  EmailAuthProvider,
  GoogleAuthProvider,
  deleteUser,
} from 'firebase/auth';
import {
  doc,
  updateDoc,
  getDoc,
  deleteDoc,
  getDocs,
  collection,
  increment,
  Timestamp,
} from 'firebase/firestore';
import { db } from '../firebase/firebase';
import {
  Box,
  Typography,
  TextField,
  Button,
  Paper,
  Alert,
  AlertTitle,
  Divider,
  Avatar,
  CircularProgress,
  Card,
  CardContent,
  useTheme,
  alpha,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import EmailIcon from '@mui/icons-material/Email';
import BadgeIcon from '@mui/icons-material/Badge';
import DownloadIcon from '@mui/icons-material/Download';
import LockIcon from '@mui/icons-material/Lock';
import GoogleIcon from '@mui/icons-material/Google';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { getClients } from '../firebase/services/clientService';
import { getProjects } from '../firebase/services/projectService';
import { getTimesheets } from '../firebase/services/timesheetService';
import { getExpenses } from '../firebase/services/expenseService';
import { getOrCreateTenant } from '../firebase/services/tenantService';
import { formatDate } from '../utils/dateFormatter';
import PageLayout from '../components/common/PageLayout';

interface UserData {
  displayName?: string;
  email?: string;
  uid?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  photoURL?: string;
  [key: string]: unknown;
}

type PendingAction = 'export' | 'delete' | null;

/**
 * Profile Page Component
 *
 * Allows authenticated users to view and update their profile information,
 * export their data, and permanently delete their account.
 */
export default function ProfilePage() {
  useAuthGuard();
  const router = useRouter();
  const { currentUser, loading: authLoading } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [updateLoading, setUpdateLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);

  // Export state
  const [exportLoading, setExportLoading] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState(false);

  // Delete state
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Shared re-auth dialog state
  const [reauthOpen, setReauthOpen] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthError, setReauthError] = useState<string | null>(null);
  const [reauthLoading, setReauthLoading] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);

  const theme = useTheme();

  useEffect(() => {
    const fetchUserData = async () => {
      if (!currentUser) return;
      try {
        const userDocRef = doc(db, 'users', currentUser.uid);
        const userDocSnap = await getDoc(userDocRef);
        if (userDocSnap.exists()) {
          setUserData(userDocSnap.data() as UserData);
        }
      } catch (err) {
        console.error('Error fetching user data:', err);
      }
    };
    fetchUserData();
  }, [currentUser]);

  useEffect(() => {
    if (currentUser) {
      setDisplayName(currentUser.displayName || '');
    }
  }, [currentUser]);

  const handleUpdateProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setUpdateLoading(true);
    if (!currentUser) {
      setError('No user logged in.');
      setUpdateLoading(false);
      return;
    }
    try {
      await updateProfile(currentUser, { displayName });
      const userDocRef = doc(db, 'users', currentUser.uid);
      const userDocSnap = await getDoc(userDocRef);
      if (userDocSnap.exists()) {
        await updateDoc(userDocRef, { displayName, updatedAt: new Date() });
        setUserData({ ...userData, displayName, updatedAt: Timestamp.now() });
      }
      setSuccess('Profile updated successfully!');
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to update profile. Please try again.';
      setError(errorMessage);
    } finally {
      setUpdateLoading(false);
    }
  };

  const authProvider = currentUser?.providerData?.[0]?.providerId;

  // ── Export ────────────────────────────────────────────────────────────────

  const handleExportClick = () => {
    setReauthError(null);
    setReauthPassword('');
    setPendingAction('export');
    setReauthOpen(true);
  };

  const runExport = async () => {
    if (!currentUser) return;
    setExportLoading(true);
    setExportError(null);
    setExportSuccess(false);
    try {
      const [tenant, clients, projects, timesheetsResult, expensesResult] = await Promise.all([
        getOrCreateTenant(currentUser),
        getClients(currentUser, false),
        getProjects(currentUser),
        getTimesheets(currentUser),
        getExpenses(currentUser),
      ]);
      const timesheets = timesheetsResult.data;
      const expenses = expensesResult.data;

      const serialize = (obj: unknown): unknown => {
        if (obj === null || obj === undefined) return obj;
        if (obj instanceof Timestamp) return obj.toDate().toISOString();
        if (obj instanceof Date) return obj.toISOString();
        if (Array.isArray(obj)) return obj.map(serialize);
        if (typeof obj === 'object') {
          return Object.fromEntries(
            Object.entries(obj as Record<string, unknown>).map(([k, v]) => [k, serialize(v)])
          );
        }
        return obj;
      };

      const exportPayload = serialize({
        exportedAt: new Date().toISOString(),
        exportedBy: currentUser.email,
        tenant,
        clients,
        projects,
        timesheets,
        expenses,
      });

      const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const today = new Date().toISOString().split('T')[0];
      const a = document.createElement('a');
      a.href = url;
      a.download = `pii-link-export-${today}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setExportSuccess(true);
    } catch (err: unknown) {
      setExportError(err instanceof Error ? err.message : 'Failed to export data. Please try again.');
    } finally {
      setExportLoading(false);
    }
  };

  // ── Delete account ────────────────────────────────────────────────────────

  const handleDeleteClick = () => {
    setDeleteConfirmText('');
    setDeleteError(null);
    setDeleteConfirmOpen(true);
  };

  const handleDeleteConfirm = () => {
    setDeleteConfirmOpen(false);
    setReauthError(null);
    setReauthPassword('');
    setPendingAction('delete');
    setReauthOpen(true);
  };

  const runDeleteAccount = async () => {
    if (!currentUser) return;
    setDeleteLoading(true);
    setDeleteError(null);

    const uid = currentUser.uid;

    try {
      const subcollections = ['clients', 'projects', 'timesheets', 'expenses', 'invoices'];

      // Delete all subcollection documents
      for (const sub of subcollections) {
        const snap = await getDocs(collection(db, 'tenants', uid, sub));
        for (const docSnap of snap.docs) {
          await deleteDoc(docSnap.ref);
        }
      }

      // Delete activeTimers doc
      await deleteDoc(doc(db, 'tenants', uid, 'activeTimers', uid)).catch(() => {});

      // Delete the tenant doc
      await deleteDoc(doc(db, 'tenants', uid));

      // Delete userRoles doc
      await deleteDoc(doc(db, 'userRoles', uid)).catch(() => {});

      // Delete users doc
      await deleteDoc(doc(db, 'users', uid)).catch(() => {});

      // Decrement userCount
      await updateDoc(doc(db, 'system', 'config'), { userCount: increment(-1) }).catch(() => {});

      // Delete Firebase Auth account (must be last -- loses auth after this)
      await deleteUser(currentUser);

      router.replace('/auth/login');
    } catch (err: unknown) {
      console.error('Error deleting account:', err);
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete account. Please try again.');
      setDeleteLoading(false);
    }
  };

  // ── Shared re-auth ────────────────────────────────────────────────────────

  const handleReauthAndProceed = async () => {
    if (!currentUser) return;
    setReauthLoading(true);
    setReauthError(null);

    try {
      if (authProvider === 'google.com') {
        await reauthenticateWithPopup(currentUser, new GoogleAuthProvider());
      } else {
        if (!reauthPassword) {
          setReauthError('Please enter your password.');
          setReauthLoading(false);
          return;
        }
        const credential = EmailAuthProvider.credential(currentUser.email!, reauthPassword);
        await reauthenticateWithCredential(currentUser, credential);
      }

      setReauthOpen(false);
      setReauthPassword('');

      if (pendingAction === 'export') {
        await runExport();
      } else if (pendingAction === 'delete') {
        await runDeleteAccount();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Re-authentication failed.';
      if (msg.includes('wrong-password') || msg.includes('invalid-credential')) {
        setReauthError('Incorrect password. Please try again.');
      } else if (msg.includes('popup-closed') || msg.includes('cancelled')) {
        setReauthError('Sign-in was cancelled. Please try again.');
      } else {
        setReauthError(msg);
      }
    } finally {
      setReauthLoading(false);
    }
  };

  if (authLoading || !currentUser) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <PageLayout title="User Profile" subtitle="Manage your account information and settings">
      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 3 }}>
        {/* Left side - User info */}
        <Card
          elevation={0}
          sx={{
            flex: { md: '0 0 300px' },
            height: 'fit-content',
            border: `1px solid ${alpha(theme.palette.divider, 0.8)}`,
          }}
        >
          <CardContent sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', p: 3 }}>
            <Avatar
              src={currentUser.photoURL || undefined}
              alt={displayName || 'User'}
              sx={{
                width: 100,
                height: 100,
                backgroundColor: 'primary.main',
                mb: 2,
                fontSize: '2.5rem',
                boxShadow: theme.shadows[2],
              }}
            >
              {displayName?.charAt(0) || 'U'}
            </Avatar>

            <Typography variant="h6" sx={{ mb: 0.5 }}>
              {displayName || 'Anonymous User'}
            </Typography>

            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              <Box component="span" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
                <EmailIcon fontSize="small" />
                {currentUser.email}
              </Box>
            </Typography>

            <Divider sx={{ width: '100%', my: 2 }} />

            <Box sx={{ width: '100%' }}>
              <Typography variant="body2" sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <span>Account ID:</span>
                <span style={{ opacity: 0.7 }}>
                  {currentUser.uid.substring(0, 6)}...{currentUser.uid.substring(currentUser.uid.length - 4)}
                </span>
              </Typography>

              {userData?.createdAt && (
                <Typography variant="body2" sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Joined:</span>
                  <span style={{ opacity: 0.7 }}>{formatDate(userData.createdAt.toDate())}</span>
                </Typography>
              )}
            </Box>
          </CardContent>
        </Card>

        {/* Right side - Edit form + actions */}
        <Box sx={{ flex: 1 }}>
          {/* Profile form */}
          <Paper elevation={0} variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
            <Typography variant="h6" sx={{ mb: 3, display: 'flex', alignItems: 'center' }}>
              <BadgeIcon sx={{ mr: 1, color: 'primary.main' }} />
              Update Profile Information
            </Typography>

            {error && (
              <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
                <AlertTitle>Error</AlertTitle>
                {error}
              </Alert>
            )}

            {success && (
              <Alert severity="success" sx={{ mb: 3 }} onClose={() => setSuccess(null)}>
                <AlertTitle>Success</AlertTitle>
                {success}
              </Alert>
            )}

            <form onSubmit={handleUpdateProfile}>
              <TextField
                fullWidth
                label="Display Name"
                id="displayName"
                name="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                margin="normal"
                variant="outlined"
                sx={{ mb: 3 }}
              />

              <Button
                type="submit"
                variant="contained"
                color="primary"
                disabled={updateLoading}
                startIcon={updateLoading ? <CircularProgress size={20} color="inherit" /> : <SaveIcon />}
                sx={{ mt: 1 }}
              >
                {updateLoading ? 'Updating...' : 'Update Profile'}
              </Button>
            </form>
          </Paper>

          {/* Data export */}
          <Paper elevation={0} variant="outlined" sx={{ p: 3, mt: 3, borderRadius: 2 }}>
            <Typography variant="h6" sx={{ mb: 1, display: 'flex', alignItems: 'center' }}>
              <DownloadIcon sx={{ mr: 1, color: 'primary.main' }} />
              Data Export
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Download a copy of all your data — clients, projects, timesheets, expenses, and
              settings — as a JSON file. Receipt file links are included but the files themselves
              are not downloaded.
            </Typography>

            {exportError && (
              <Alert severity="error" sx={{ mb: 2 }} onClose={() => setExportError(null)}>
                <AlertTitle>Export Failed</AlertTitle>
                {exportError}
              </Alert>
            )}

            {exportSuccess && (
              <Alert severity="success" sx={{ mb: 2 }} onClose={() => setExportSuccess(false)}>
                Export downloaded successfully.
              </Alert>
            )}

            <Button
              variant="outlined"
              onClick={handleExportClick}
              disabled={exportLoading}
              startIcon={exportLoading ? <CircularProgress size={18} color="inherit" /> : <DownloadIcon />}
            >
              {exportLoading ? 'Preparing Export...' : 'Download My Data'}
            </Button>
          </Paper>

          {/* Danger zone - Delete account */}
          <Paper
            elevation={0}
            variant="outlined"
            sx={{
              p: 3,
              mt: 3,
              borderRadius: 2,
              borderColor: 'error.main',
              borderWidth: 1,
            }}
          >
            <Typography variant="h6" sx={{ mb: 1, display: 'flex', alignItems: 'center', color: 'error.main' }}>
              <DeleteForeverIcon sx={{ mr: 1 }} />
              Delete Account
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Permanently delete your account and all associated data — clients, projects,
              timesheets, expenses, and settings. Uploaded files (receipts, avatars) may be
              retained briefly and will be purged during routine maintenance.{' '}
              <strong>This action cannot be undone.</strong>
            </Typography>

            {deleteError && (
              <Alert severity="error" sx={{ mb: 2 }} onClose={() => setDeleteError(null)}>
                <AlertTitle>Deletion Failed</AlertTitle>
                {deleteError}
              </Alert>
            )}

            <Button
              variant="outlined"
              color="error"
              onClick={handleDeleteClick}
              disabled={deleteLoading}
              startIcon={deleteLoading ? <CircularProgress size={18} color="inherit" /> : <DeleteForeverIcon />}
            >
              {deleteLoading ? 'Deleting Account...' : 'Delete My Account'}
            </Button>
          </Paper>
        </Box>
      </Box>

      {/* Delete confirmation dialog (type DELETE) */}
      <Dialog open={deleteConfirmOpen} onClose={() => setDeleteConfirmOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'error.main' }}>
          <WarningAmberIcon />
          Delete Your Account?
        </DialogTitle>
        <DialogContent>
          <Alert severity="error" sx={{ mb: 2 }}>
            This will permanently delete all your data and cannot be undone.
          </Alert>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Type <strong>DELETE</strong> below to confirm.
          </Typography>
          <TextField
            fullWidth
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="DELETE"
            autoFocus
            inputProps={{ spellCheck: false }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDeleteConfirmOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleDeleteConfirm}
            disabled={deleteConfirmText !== 'DELETE'}
            startIcon={<DeleteForeverIcon />}
          >
            Continue
          </Button>
        </DialogActions>
      </Dialog>

      {/* Shared re-auth dialog */}
      <Dialog open={reauthOpen} onClose={() => setReauthOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <LockIcon color="primary" />
          Confirm Your Identity
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {pendingAction === 'delete'
              ? 'For security, please verify your identity before deleting your account.'
              : 'For security, please verify your identity before downloading your data.'}
          </Typography>

          {reauthError && (
            <Alert severity="error" sx={{ mb: 2 }} onClose={() => setReauthError(null)}>
              {reauthError}
            </Alert>
          )}

          {authProvider === 'google.com' ? (
            <Typography variant="body2" color="text.secondary">
              Click the button below to re-authenticate with Google.
            </Typography>
          ) : (
            <TextField
              fullWidth
              type="password"
              label="Password"
              value={reauthPassword}
              onChange={(e) => setReauthPassword(e.target.value)}
              autoFocus
              onKeyDown={(e) => { if (e.key === 'Enter') handleReauthAndProceed(); }}
            />
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setReauthOpen(false)} disabled={reauthLoading}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color={pendingAction === 'delete' ? 'error' : 'primary'}
            onClick={handleReauthAndProceed}
            disabled={reauthLoading}
            startIcon={
              reauthLoading
                ? <CircularProgress size={18} color="inherit" />
                : authProvider === 'google.com' ? <GoogleIcon /> : <LockIcon />
            }
          >
            {reauthLoading
              ? 'Verifying...'
              : authProvider === 'google.com'
                ? 'Re-authenticate with Google'
                : pendingAction === 'delete' ? 'Verify & Delete' : 'Verify & Export'
            }
          </Button>
        </DialogActions>
      </Dialog>
    </PageLayout>
  );
}
