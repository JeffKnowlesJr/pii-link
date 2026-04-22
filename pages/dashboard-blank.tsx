import React from 'react';
import PageLayout from '../components/common/PageLayout';
import { Box, Typography, Alert, Paper } from '@mui/material';
import { useAuthGuard } from '../hooks/useAuthGuard';
import { useAuth } from '../contexts/AuthContext';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';

export default function BlankDashboard() {
  useAuthGuard();
  const { systemRole } = useAuth();
  
  const isPending = systemRole === null;
  const _isNoAccess = systemRole === 'noAccess';
  
  return (
    <PageLayout 
      title="Welcome" 
      subtitle={isPending ? "Your account is pending approval" : "Your account currently has no access"}
    >
      <Alert severity={isPending ? "info" : "warning"} sx={{ mb: 3 }}>
        {isPending ? (
          <>
            <strong>Account Pending Approval</strong><br/>
            Your account has been created successfully. An administrator needs to assign you permissions before you can access the system.
          </>
        ) : (
          <>
            <strong>No Access</strong><br/>
            Your account is active but has no assigned permissions. Please contact an administrator.
          </>
        )}
      </Alert>
      
      <Paper elevation={0} sx={{ p: 4, textAlign: 'center', bgcolor: 'background.default' }}>
        <Box sx={{ display: 'flex', justifyContent: 'center', mb: 2 }}>
          <HourglassEmptyIcon sx={{ fontSize: 64, color: 'text.secondary', opacity: 0.5 }} />
        </Box>
        <Typography variant="h6" sx={{ mb: 2, color: 'text.secondary' }}>
          {isPending ? 'Waiting for Approval' : 'No Access Granted'}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 500, mx: 'auto' }}>
          {isPending ? (
            <>
              Once an administrator assigns you a role, you&apos;ll be able to:<br/>
              • Access your dashboard<br/>
              • Manage projects and time tracking<br/>
              • View client portals (if assigned)
            </>
          ) : (
            <>
              Contact your system administrator to request access.<br/>
              They can assign you permissions through the admin panel.
            </>
          )}
        </Typography>
      </Paper>
    </PageLayout>
  );
}


