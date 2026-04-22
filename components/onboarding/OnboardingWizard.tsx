import React, { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Stepper,
  Step,
  StepLabel,
  TextField,
  Box,
  Typography,
  MenuItem,
  Alert,
  CircularProgress,
} from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import { useAuth } from '../../contexts/AuthContext';
import { updateTenantSettings } from '../../firebase/services/tenantService';
import { addMemo } from '../../firebase/services/memoService';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'CHF', 'NZD'];

const TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Vancouver',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Australia/Sydney',
];

const STEPS = ['Your Business', 'Billing Defaults', 'You\'re all set'];

interface Props {
  open: boolean;
  onClose: () => void;
}

export const OnboardingWizard: React.FC<Props> = ({ open, onClose }) => {
  const { currentUser, tenant, refreshTenant } = useAuth();
  const [activeStep, setActiveStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [businessName, setBusinessName] = useState(tenant?.name ?? '');
  const [timezone, setTimezone] = useState(tenant?.settings?.timezone ?? 'UTC');
  const [currency, setCurrency] = useState(tenant?.settings?.defaultCurrency ?? 'USD');
  const [hourlyRate, setHourlyRate] = useState<string>(
    String(tenant?.settings?.defaultHourlyRate ?? '')
  );

  const handleNext = () => setActiveStep(s => s + 1);
  const handleBack = () => setActiveStep(s => s - 1);

  const handleSkip = async () => {
    await markComplete();
    await postWelcomeMemo(tenant?.name || '');
    onClose();
  };

  const markComplete = async () => {
    if (!currentUser || !tenant?.id) return;
    try {
      await updateTenantSettings(tenant.id, { onboardingComplete: true }, currentUser);
      await refreshTenant();
    } catch {
      // non-critical; onboarding dismissed
    }
  };

  const postWelcomeMemo = async (name: string) => {
    try {
      await addMemo({
        title: `Welcome, ${name || 'new user'}!`,
        message: `Onboarding complete. Here are your next steps:\n\n• Add your first client (Clients → New Client)\n• Create a project and start tracking time\n• Log expenses as you go\n• Generate invoices from your time entries\n\nCheck Settings anytime to update your billing defaults, timezone, and integrations.`,
        author: 'Pii.link',
        category: 'recommendation',
        priority: 'low',
      });
    } catch {
      // non-critical; welcome memo is best-effort
    }
  };

  const handleFinish = async () => {
    if (!currentUser || !tenant?.id) return;
    setSaving(true);
    setError(null);
    try {
      const rate = parseFloat(hourlyRate);
      await updateTenantSettings(
        tenant.id,
        {
          defaultCurrency: currency,
          defaultHourlyRate: isNaN(rate) ? undefined : rate,
          timezone,
          onboardingComplete: true,
        },
        currentUser
      );
      // Update tenant name separately if changed
      if (businessName.trim() && businessName.trim() !== tenant.name) {
        const { doc, updateDoc } = await import('firebase/firestore');
        const { db } = await import('../../firebase/firebase');
        await updateDoc(doc(db, 'tenants', tenant.id), { name: businessName.trim() });
      }
      await refreshTenant();
      await postWelcomeMemo(businessName.trim() || tenant?.name || '');
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save settings. You can update these in Settings anytime.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} maxWidth="sm" fullWidth disableEscapeKeyDown>
      <DialogTitle sx={{ pb: 1 }}>
        Welcome to Pii.link
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          Let&apos;s get your workspace set up in 2 steps.
        </Typography>
      </DialogTitle>

      <DialogContent>
        <Stepper activeStep={activeStep} sx={{ mb: 3 }}>
          {STEPS.map(label => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {/* Step 1: Business name + timezone */}
        {activeStep === 0 && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
            <TextField
              label="Business name"
              value={businessName}
              onChange={e => setBusinessName(e.target.value)}
              placeholder="Your name or company name"
              fullWidth
              autoFocus
            />
            <TextField
              select
              label="Timezone"
              value={timezone}
              onChange={e => setTimezone(e.target.value)}
              fullWidth
            >
              {TIMEZONES.map(tz => (
                <MenuItem key={tz} value={tz}>{tz}</MenuItem>
              ))}
            </TextField>
          </Box>
        )}

        {/* Step 2: Currency + hourly rate */}
        {activeStep === 1 && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
            <TextField
              select
              label="Default currency"
              value={currency}
              onChange={e => setCurrency(e.target.value)}
              fullWidth
            >
              {CURRENCIES.map(c => (
                <MenuItem key={c} value={c}>{c}</MenuItem>
              ))}
            </TextField>
            <TextField
              label="Default hourly rate"
              value={hourlyRate}
              onChange={e => setHourlyRate(e.target.value)}
              type="number"
              inputProps={{ min: 0, step: 0.01 }}
              placeholder="e.g. 95"
              fullWidth
              helperText="Used as a default for new projects. You can override per project."
            />
          </Box>
        )}

        {/* Step 3: Done */}
        {activeStep === 2 && (
          <Box sx={{ textAlign: 'center', py: 2 }}>
            <CheckCircleOutlineIcon color="success" sx={{ fontSize: 64, mb: 2 }} />
            <Typography variant="h6" fontWeight={700} gutterBottom>
              You&apos;re ready to go
            </Typography>
            <Typography color="text.secondary" sx={{ mb: 2 }}>
              Your workspace is set up. You can change any of these settings later in the Settings page.
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, textAlign: 'left', maxWidth: 300, mx: 'auto' }}>
              {[
                'Add your first client',
                'Create a project and start tracking time',
                'Log expenses as you go',
                'Generate invoices from your time entries',
              ].map(item => (
                <Typography key={item} variant="body2" color="text.secondary">
                  · {item}
                </Typography>
              ))}
            </Box>
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2, justifyContent: 'space-between' }}>
        <Button onClick={handleSkip} color="inherit" disabled={saving}>
          Skip setup
        </Button>
        <Box sx={{ display: 'flex', gap: 1 }}>
          {activeStep > 0 && activeStep < 2 && (
            <Button onClick={handleBack} disabled={saving}>
              Back
            </Button>
          )}
          {activeStep < 1 && (
            <Button variant="contained" onClick={handleNext}>
              Next
            </Button>
          )}
          {activeStep === 1 && (
            <Button variant="contained" onClick={handleNext}>
              Next
            </Button>
          )}
          {activeStep === 2 && (
            <Button
              variant="contained"
              onClick={handleFinish}
              disabled={saving}
              startIcon={saving ? <CircularProgress size={16} /> : undefined}
            >
              {saving ? 'Saving…' : 'Go to dashboard'}
            </Button>
          )}
        </Box>
      </DialogActions>
    </Dialog>
  );
};
