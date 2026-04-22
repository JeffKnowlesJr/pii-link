import React from 'react';
import {
  Box,
  Typography,
  LinearProgress,
  Alert,
  Divider,
  Tooltip,
} from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import { Client } from '../../firebase/services/clientService';
import type { RetainerUsage, RetainerBillingPeriod } from '../../utils/retainerUtils';
import { formatCurrency } from '../../utils/currencyFormatter';

interface ClientRetainerCardProps {
  client: Client;
  usage: RetainerUsage;
  period: RetainerBillingPeriod;
}

function progressColor(pct: number): 'success' | 'warning' | 'error' {
  if (pct >= 90) return 'error';
  if (pct >= 75) return 'warning';
  return 'success';
}

function formatDay(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatHours(h: number): string {
  const whole = Math.floor(h);
  const mins = Math.round((h - whole) * 60);
  if (whole === 0) return `${mins}m`;
  if (mins === 0) return `${whole}h`;
  return `${whole}h ${mins}m`;
}

export function ClientRetainerCard({ client, usage, period }: ClientRetainerCardProps) {
  const retainer = client.retainer!;
  const pct = usage.usagePercent;
  const color = progressColor(pct);

  return (
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
        <Typography variant="subtitle2" fontWeight="medium">
          {client.name}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {formatDay(period.start)} – {formatDay(period.end)}
        </Typography>
      </Box>

      {/* Progress bar */}
      <Tooltip
        title={`${pct.toFixed(0)}% of ${retainer.hoursPerMonth}h retainer used`}
        arrow
      >
        <Box sx={{ mb: 0.5 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="caption" color="text.secondary">
              Retainer Usage
            </Typography>
            <Typography variant="caption" color={`${color}.main`} fontWeight="medium">
              {pct.toFixed(0)}%
            </Typography>
          </Box>
          <LinearProgress
            variant="determinate"
            value={pct}
            color={color}
            sx={{ borderRadius: 1, height: 8 }}
          />
        </Box>
      </Tooltip>

      {/* Hours summary */}
      <Box sx={{ display: 'flex', gap: 2, mt: 1, flexWrap: 'wrap' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <AccessTimeIcon sx={{ fontSize: 14, color: 'text.secondary' }} />
          <Typography variant="caption" color="text.secondary">
            Used:{' '}
            <Typography component="span" variant="caption" fontWeight="medium">
              {formatHours(usage.retainerHoursUsed)}
            </Typography>
            {' / '}{retainer.hoursPerMonth}h
          </Typography>
        </Box>
        <Typography variant="caption" color="text.secondary">
          Remaining:{' '}
          <Typography component="span" variant="caption" fontWeight="medium" color={`${color}.main`}>
            {formatHours(usage.remainingHours)}
          </Typography>
        </Typography>
        {usage.overflowHours > 0 && (
          <Typography variant="caption" color="warning.main">
            Overflow: {formatHours(usage.overflowHours)}
          </Typography>
        )}
      </Box>

      {/* Revenue breakdown */}
      {usage.totalAmount > 0 && (
        <>
          <Divider sx={{ my: 1 }} />
          <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
            <Typography variant="caption" color="text.secondary">
              Retainer revenue:{' '}
              <Typography component="span" variant="caption" fontWeight="medium">
                {formatCurrency(usage.retainerAmount)}
              </Typography>
            </Typography>
            {usage.overflowAmount > 0 && (
              <Typography variant="caption" color="text.secondary">
                Overflow revenue:{' '}
                <Typography component="span" variant="caption" fontWeight="medium">
                  {formatCurrency(usage.overflowAmount)}
                </Typography>
              </Typography>
            )}
            <Typography variant="caption" color="text.secondary">
              Total:{' '}
              <Typography component="span" variant="caption" fontWeight="medium">
                {formatCurrency(usage.totalAmount)}
              </Typography>
            </Typography>
          </Box>
        </>
      )}

      {/* Threshold alerts */}
      {pct >= 75 && (
        <Alert severity={pct >= 90 ? 'error' : 'warning'} sx={{ mt: 1, py: 0 }}>
          {pct >= 90 ? 'Retainer nearly exhausted' : 'Approaching retainer limit'}
        </Alert>
      )}
    </Box>
  );
}
