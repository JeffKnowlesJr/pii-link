import React, { useState } from 'react';
import { 
  Box, 
  Button, 
  Typography, 
  Dialog, 
  DialogTitle, 
  DialogContent, 
  DialogActions,
  Switch,
  FormControlLabel,
  Alert
} from '@mui/material';
import { useAuth } from '../../contexts/AuthContext';
import { enableFirestoreDebug, clearFirestoreCache } from '../../firebase/debug';
import { app, db } from '../../firebase/firebase';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { doc, getDoc } from 'firebase/firestore';

/**
 * A debugging component for Firebase that can be conditionally rendered in development
 */
export const FirebaseDebugger: React.FC = () => {
  const { currentUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [debugEnabled, setDebugEnabled] = useState(false);
  const [message, setMessage] = useState<{text: string, type: 'success' | 'error' | 'info'} | null>(null);
  const [diagRunning, setDiagRunning] = useState(false);
  const [diag, setDiag] = useState<null | {
    projectId: string | undefined;
    uid: string | undefined;
    email: string | undefined;
    userRolesExists?: boolean;
    userRolesData?: any;
    userRolesError?: string;
    getMyRoleData?: any;
    getMyRoleError?: string;
  }>(null);

  const handleToggleDebug = () => {
    try {
      enableFirestoreDebug(!debugEnabled);
      setDebugEnabled(!debugEnabled);
      setMessage({
        text: debugEnabled ? 'Debug logging disabled' : 'Debug logging enabled',
        type: 'success'
      });
    } catch (error) {
      setMessage({
        text: `Error toggling debug mode: ${error}`,
        type: 'error'
      });
    }
  };

  const handleClearCache = async () => {
    try {
      await clearFirestoreCache();
      setMessage({
        text: 'Cache cleared successfully. The page will reload.',
        type: 'success'
      });
      // Reload the page after a short delay
      setTimeout(() => {
        window.location.reload();
      }, 2000);
    } catch (error) {
      setMessage({
        text: `Error clearing cache: ${error}`,
        type: 'error'
      });
    }
  };

  const runDiagnostics = async () => {
    setDiagRunning(true);
    try {
      const projectId = (app.options as any)?.projectId as string | undefined;
      const uid = currentUser?.uid;
      const email = currentUser?.email || undefined;
      const result: any = { projectId, uid, email };
      if (uid) {
        try {
          const ref = doc(db, 'userRoles', uid);
          const snap = await getDoc(ref);
          result.userRolesExists = snap.exists();
          if (snap.exists()) {
            result.userRolesData = snap.data();
          }
        } catch (e: any) {
          result.userRolesError = e?.message || String(e);
        }

        // Try callable to fetch role via Admin SDK (bypasses client rules)
        try {
          const fn = getFunctions(app);
          const callable = httpsCallable(fn, 'getMyRole');
          const res: any = await callable({});
          result.getMyRoleData = res?.data || null;
        } catch (e: any) {
          result.getMyRoleError = e?.message || String(e);
        }
      }
      setDiag(result);
    } finally {
      setDiagRunning(false);
    }
  };

  return (
    <>
      <Button 
        onClick={() => setOpen(true)} 
        variant="outlined" 
        color="warning" 
        size="small"
        sx={{ position: 'fixed', bottom: 10, right: 10, opacity: 0.8, zIndex: 9999 }}
      >
        Firebase Debug
      </Button>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Firebase Debugger</DialogTitle>
        <DialogContent>
          {message && (
            <Alert 
              severity={message.type} 
              sx={{ mb: 2 }}
              onClose={() => setMessage(null)}
            >
              {message.text}
            </Alert>
          )}

          <Typography variant="h6" gutterBottom>Authentication</Typography>
          <Box sx={{ mb: 2 }}>
            <Typography variant="body2">
              User Status: {currentUser ? '✅ Logged In' : '❌ Not Logged In'}
            </Typography>
            {currentUser && (
              <>
                <Typography variant="body2">UID: {currentUser.uid}</Typography>
                <Typography variant="body2">Email: {currentUser.email}</Typography>
              </>
            )}
          </Box>

          <Typography variant="h6" gutterBottom>Role Diagnostics</Typography>
          <Box sx={{ mb: 2 }}>
            <Typography variant="body2">Project Id: {(app.options as any)?.projectId || '(unknown)'}</Typography>
            <Button onClick={runDiagnostics} variant="contained" size="small" sx={{ mt: 1 }} disabled={diagRunning}>
              {diagRunning ? 'Running…' : 'Run Role Diagnostics'}
            </Button>
            {diag && (
              <Box sx={{ mt: 2, p: 1.5, bgcolor: 'action.hover', borderRadius: 1 }}>
                <Typography variant="body2">UID: {diag.uid}</Typography>
                <Typography variant="body2">Email: {diag.email}</Typography>
                <Typography variant="body2">userRoles Exists: {String(diag.userRolesExists)}</Typography>
                {diag.userRolesError && (
                  <Alert severity="error" sx={{ mt: 1 }}>userRoles error: {diag.userRolesError}</Alert>
                )}
                {diag.userRolesData && (
                  <Box sx={{ mt: 1 }}>
                    <Typography variant="body2">userRoles Data:</Typography>
                    <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{JSON.stringify(diag.userRolesData, null, 2)}</pre>
                  </Box>
                )}
                {diag.getMyRoleError && (
                  <Alert severity="error" sx={{ mt: 1 }}>getMyRole error: {diag.getMyRoleError}</Alert>
                )}
                {diag.getMyRoleData && (
                  <Box sx={{ mt: 1 }}>
                    <Typography variant="body2">getMyRole (callable) Data:</Typography>
                    <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{JSON.stringify(diag.getMyRoleData, null, 2)}</pre>
                  </Box>
                )}
              </Box>
            )}
          </Box>

          <Typography variant="h6" gutterBottom>Firestore</Typography>
          <Box sx={{ mb: 2 }}>
            <FormControlLabel
              control={
                <Switch checked={debugEnabled} onChange={handleToggleDebug} />
              }
              label="Enable Verbose Logging"
            />
            <Typography variant="body2" color="text.secondary">
              Enables detailed Firebase logs in browser console
            </Typography>
          </Box>

          <Typography variant="h6" gutterBottom>Troubleshooting</Typography>
          <Box>
            <Button 
              variant="outlined" 
              color="error" 
              onClick={handleClearCache}
              size="small"
              sx={{ mt: 1 }}
            >
              Clear Firestore Cache
            </Button>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Use this if you&apos;re experiencing data inconsistency issues
            </Typography>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

/**
 * Conditionally rendered Firebase debugger only in development mode
 */
export const DevelopmentFirebaseDebugger: React.FC = () => {
  // Only render in development mode
  if (process.env.NODE_ENV !== 'development') {
    return null;
  }

  return <FirebaseDebugger />;
}; 