import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useThemeMode, type ThemeMode } from '../../contexts/ThemeContext';
import { getOrCreateTenant, updateTenantSettings, type Tenant } from '../../firebase/services/tenantService';
import PageLayout from '../../components/common/PageLayout';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Switch,
  FormControlLabel,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  RadioGroup,
  Radio,
  Button,
  Alert,
  CircularProgress,
  Divider,
  ToggleButton,
  ToggleButtonGroup,
  Chip,
  TextField,
  InputAdornment,
} from '@mui/material';
import Brightness4Icon from '@mui/icons-material/Brightness4';
import Brightness7Icon from '@mui/icons-material/Brightness7';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { formatRoundingSettings } from '../../utils/timeRounding';
import { getFunctions, httpsCallable } from 'firebase/functions';

const BILLING_ENABLED = process.env.NEXT_PUBLIC_FEATURE_BILLING === 'true';

export default function SettingsPage() {
  const { currentUser } = useAuth();
  const { mode: currentThemeMode, setMode: applyThemeMode } = useThemeMode();
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Form state
  const [timezone, setTimezone] = useState('UTC');
  const [enableTimeRounding, setEnableTimeRounding] = useState(false);
  const [roundingInterval, setRoundingInterval] = useState<15 | 30 | 60>(15);
  const [roundingDirection, setRoundingDirection] = useState<'nearest' | 'up' | 'down'>('nearest');
  const [themeMode, setThemeMode] = useState<ThemeMode>(currentThemeMode);

  // Rate state
  const [defaultHourlyRate, setDefaultHourlyRate] = useState<string>('');
  const [travelRate, setTravelRate] = useState<string>('');
  const [weeklyCapacityHours, setWeeklyCapacityHours] = useState<string>('40');

  // Billing provider state
  const [billingProviders, setBillingProviders] = useState<{ billcom: boolean; square: boolean } | null>(null);
  const [checkingProviders, setCheckingProviders] = useState(false);

  useEffect(() => {
    if (currentUser) {
      loadSettings();
      if (BILLING_ENABLED) checkBillingProviders();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  const checkBillingProviders = async () => {
    setCheckingProviders(true);
    try {
      const fn = httpsCallable(getFunctions(), 'listBillingProviders');
      const result = await fn({}) as { data: { billcom: boolean; square: boolean } };
      setBillingProviders(result.data);
    } catch {
      // Functions may not be deployed yet; fail silently
      setBillingProviders(null);
    } finally {
      setCheckingProviders(false);
    }
  };

  const loadSettings = async () => {
    try {
      setLoading(true);
      setError(null);
      const tenantData = await getOrCreateTenant(currentUser!);
      setTenant(tenantData);

      // Load settings
      setTimezone(tenantData.settings?.timezone ?? 'UTC');
      setDefaultHourlyRate(tenantData.settings?.defaultHourlyRate?.toString() ?? '');
      setTravelRate(tenantData.settings?.travelRate?.toString() ?? '');
      setWeeklyCapacityHours(tenantData.settings?.weeklyCapacityHours?.toString() ?? '40');
      setEnableTimeRounding(tenantData.settings?.enableTimeRounding || false);
      setRoundingInterval(tenantData.settings?.timeRoundingInterval || 15);
      setRoundingDirection(tenantData.settings?.timeRoundingDirection || 'nearest');
      if (tenantData.settings?.themeMode) {
        setThemeMode(tenantData.settings.themeMode);
        applyThemeMode(tenantData.settings.themeMode);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!tenant?.id) return;

    try {
      setSaving(true);
      setError(null);
      setSuccess(false);

      await updateTenantSettings(
        tenant.id,
        {
          timezone,
          defaultHourlyRate: defaultHourlyRate !== '' ? parseFloat(defaultHourlyRate) : undefined,
          travelRate: travelRate !== '' ? parseFloat(travelRate) : undefined,
          weeklyCapacityHours: weeklyCapacityHours !== '' ? parseFloat(weeklyCapacityHours) : 40,
          enableTimeRounding,
          timeRoundingInterval: roundingInterval,
          timeRoundingDirection: roundingDirection,
          themeMode,
        },
        currentUser!
      );
      applyThemeMode(themeMode);

      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <PageLayout title="Settings" subtitle="Manage your workspace settings">
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      </PageLayout>
    );
  }

  return (
    <PageLayout title="Settings" subtitle="Manage your workspace settings">
      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {success && (
        <Alert severity="success" sx={{ mb: 3 }} onClose={() => setSuccess(false)}>
          Settings saved successfully!
        </Alert>
      )}

      {/* Row 1: Billing Rates + Timezone side-by-side (similar height) */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3, mb: 3 }}>

        {/* Billing Rates */}
        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Billing Rates
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Rates cascade from most-specific to least: Project rate &gt; Client rate &gt; Workspace default.
              Travel rate applies when a time entry is marked as travel.
            </Typography>
            <Divider sx={{ mb: 3 }} />
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <TextField
                fullWidth
                label="Default Hourly Rate"
                type="number"
                inputProps={{ min: 0, step: 0.01 }}
                value={defaultHourlyRate}
                onChange={(e) => setDefaultHourlyRate(e.target.value)}
                InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }}
                helperText="Fallback rate when no project or client rate is set"
              />
              <TextField
                fullWidth
                label="Travel Rate"
                type="number"
                inputProps={{ min: 0, step: 0.01 }}
                value={travelRate}
                onChange={(e) => setTravelRate(e.target.value)}
                InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }}
                helperText="Applied when a time entry is marked as Travel type"
              />
              <TextField
                fullWidth
                label="Weekly Capacity (hours)"
                type="number"
                inputProps={{ min: 1, max: 80, step: 1 }}
                value={weeklyCapacityHours}
                onChange={(e) => setWeeklyCapacityHours(e.target.value)}
                InputProps={{ endAdornment: <InputAdornment position="end">hrs/week</InputAdornment> }}
                helperText="Used to calculate utilization rate on your dashboard (default: 40)"
              />
            </Box>
          </CardContent>
        </Card>

        {/* Timezone + Appearance stacked in the right column */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Timezone
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Used for timesheet dates and report ranges so &quot;today&quot; matches your calendar.
              </Typography>
              <FormControl fullWidth>
                <InputLabel>Timezone</InputLabel>
                <Select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  label="Timezone"
                >
                  <MenuItem value="UTC">UTC</MenuItem>
                  <MenuItem value="America/New_York">Eastern (America/New_York)</MenuItem>
                  <MenuItem value="America/Chicago">Central (America/Chicago)</MenuItem>
                  <MenuItem value="America/Denver">Mountain (America/Denver)</MenuItem>
                  <MenuItem value="America/Los_Angeles">Pacific (America/Los_Angeles)</MenuItem>
                  <MenuItem value="Europe/London">Europe/London</MenuItem>
                  <MenuItem value="Europe/Paris">Europe/Paris</MenuItem>
                  <MenuItem value="Asia/Tokyo">Asia/Tokyo</MenuItem>
                  <MenuItem value="Australia/Sydney">Australia/Sydney</MenuItem>
                </Select>
              </FormControl>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Appearance
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Choose your preferred color scheme. Your selection is saved per workspace.
              </Typography>
              <ToggleButtonGroup
                value={themeMode}
                exclusive
                onChange={(_, val) => { if (val) setThemeMode(val as ThemeMode); }}
                aria-label="theme mode"
              >
                <ToggleButton value="light" aria-label="light mode">
                  <Brightness7Icon sx={{ mr: 1 }} /> Light
                </ToggleButton>
                <ToggleButton value="dark" aria-label="dark mode">
                  <Brightness4Icon sx={{ mr: 1 }} /> Dark
                </ToggleButton>
              </ToggleButtonGroup>
            </CardContent>
          </Card>
        </Box>

      </Box>

      {/* Time Rounding — full width (complex card with toggle, interval, direction, preview) */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Time Rounding
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            Configure how time is rounded in reports and invoices. Actual tracked time is always preserved.
          </Typography>
          <Divider sx={{ mb: 3 }} />

          {/* Toggle + Interval + Direction in a responsive row on wide screens */}
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr 1fr' }, gap: 4 }}>
            <Box>
              <FormControlLabel
                control={
                  <Switch
                    checked={enableTimeRounding}
                    onChange={(e) => setEnableTimeRounding(e.target.checked)}
                  />
                }
                label="Enable Time Rounding"
              />
              <Typography variant="caption" display="block" color="text.secondary" sx={{ mt: 1 }}>
                When enabled, time will be rounded in reports and invoices. Actual time is always preserved.
              </Typography>
            </Box>

            <FormControl fullWidth disabled={!enableTimeRounding}>
              <InputLabel>Rounding Interval</InputLabel>
              <Select
                value={roundingInterval}
                onChange={(e) => setRoundingInterval(e.target.value as 15 | 30 | 60)}
                label="Rounding Interval"
              >
                <MenuItem value={15}>15 minutes</MenuItem>
                <MenuItem value={30}>30 minutes</MenuItem>
                <MenuItem value={60}>60 minutes (1 hour)</MenuItem>
              </Select>
            </FormControl>

            <FormControl component="fieldset" disabled={!enableTimeRounding}>
              <Typography variant="subtitle2" gutterBottom>
                Rounding Direction
              </Typography>
              <RadioGroup
                value={roundingDirection}
                onChange={(e) => setRoundingDirection(e.target.value as 'nearest' | 'up' | 'down')}
              >
                <FormControlLabel value="nearest" control={<Radio />} label="Round to nearest" />
                <Typography variant="caption" display="block" color="text.secondary" sx={{ ml: 4, mb: 1 }}>
                  1h 7m → 1h 0m, 1h 8m → 1h 15m
                </Typography>
                <FormControlLabel value="up" control={<Radio />} label="Always round up" />
                <Typography variant="caption" display="block" color="text.secondary" sx={{ ml: 4, mb: 1 }}>
                  1h 1m → 1h 15m, 1h 16m → 1h 30m
                </Typography>
                <FormControlLabel value="down" control={<Radio />} label="Always round down" />
                <Typography variant="caption" display="block" color="text.secondary" sx={{ ml: 4, mb: 1 }}>
                  1h 14m → 1h 0m, 1h 29m → 1h 15m
                </Typography>
              </RadioGroup>
            </FormControl>
          </Box>

          {enableTimeRounding && (
            <Alert severity="info" sx={{ mt: 3 }}>
              <Typography variant="subtitle2" gutterBottom>Current Setting:</Typography>
              <Typography variant="body2">
                {formatRoundingSettings(roundingInterval, roundingDirection)}
              </Typography>
              <Typography variant="caption" display="block" sx={{ mt: 1 }}>
                This only affects reports and invoices. All actual time data is preserved.
              </Typography>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Billing Providers — full width */}
      {BILLING_ENABLED && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Billing Providers
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Connect Bill.com or Square to send invoices directly from Pii.link and automatically track payment status.
            </Typography>
            <Divider sx={{ mb: 2 }} />

            {checkingProviders ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <CircularProgress size={18} />
                <Typography variant="body2" color="text.secondary">Checking configured providers...</Typography>
              </Box>
            ) : billingProviders ? (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Typography variant="body2" sx={{ minWidth: 80 }}>Bill.com</Typography>
                  <Chip
                    size="small"
                    icon={billingProviders.billcom ? <CheckCircleIcon /> : undefined}
                    label={billingProviders.billcom ? 'Connected' : 'Not configured'}
                    color={billingProviders.billcom ? 'success' : 'default'}
                    variant={billingProviders.billcom ? 'filled' : 'outlined'}
                  />
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Typography variant="body2" sx={{ minWidth: 80 }}>Square</Typography>
                  <Chip
                    size="small"
                    icon={billingProviders.square ? <CheckCircleIcon /> : undefined}
                    label={billingProviders.square ? 'Connected' : 'Not configured'}
                    color={billingProviders.square ? 'success' : 'default'}
                    variant={billingProviders.square ? 'filled' : 'outlined'}
                  />
                </Box>
              </Box>
            ) : (
              <Alert severity="info" sx={{ mb: 0 }}>
                Billing provider status is unavailable. Provider connectivity is checked via a
                callable Cloud Function; this open-source snapshot does not include that backend,
                so provider chips will show &quot;unavailable&quot; until you add your own secure integration.
              </Alert>
            )}
          </CardContent>
        </Card>
      )}

      {/* Save Button */}
      <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Button
          variant="contained"
          onClick={handleSave}
          disabled={saving}
          size="large"
        >
          {saving ? <CircularProgress size={24} /> : 'Save Settings'}
        </Button>
      </Box>
    </PageLayout>
  );
}

