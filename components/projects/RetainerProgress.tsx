import React from 'react';
import { Box, LinearProgress, Typography, Tooltip } from '@mui/material';
import { Project } from '../../firebase/services/projectService';
import type { Client } from '../../types/client';
import { computeRetainerUsage, getRetainerBillingPeriod } from '../../utils/retainerUtils';

interface RetainerProgressProps {
  project: Project;
  /** When the project's parent client has an active retainer, pass it here so
   *  usage is computed dynamically from timesheets rather than from stale
   *  project-level counters. Falls back to legacy project fields when absent. */
  client?: Client;
  /** Pre-loaded timesheets for the current billing period, filtered to this client.
   *  Only used when `client` has an active retainer. When absent, legacy project
   *  counters are used as a fallback. */
  periodTimesheets?: import('../../firebase/services/timesheetService').Timesheet[];
  compact?: boolean;
}

function getProgressColor(pct: number): 'success' | 'warning' | 'error' {
  if (pct >= 90) return 'error';
  if (pct >= 75) return 'warning';
  return 'success';
}

export function RetainerProgress({
  project,
  client,
  periodTimesheets,
  compact = false,
}: RetainerProgressProps) {
  // --- Client retainer path (canonical) ---
  if (client?.retainer?.isActive && periodTimesheets !== undefined) {
    const retainer = client.retainer;
    const overflowFallback =
      retainer.overflowRate ?? client.hourlyRate ?? 0;
    const usage = computeRetainerUsage(retainer, periodTimesheets, overflowFallback);
    const { hoursPerMonth } = retainer;
    const pct = usage.usagePercent;
    const color = getProgressColor(pct);
    const period = getRetainerBillingPeriod(retainer.billingCycleStartDay);

    const periodLabel = `${period.start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${period.end.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;

    const label = compact
      ? `${usage.retainerHoursUsed.toFixed(1)}h / ${hoursPerMonth}h`
      : `${usage.retainerHoursUsed.toFixed(1)} / ${hoursPerMonth} hours used (${usage.remainingHours.toFixed(1)}h remaining) · ${periodLabel}`;

    return (
      <Tooltip title={`${pct.toFixed(0)}% of retainer hours used`} arrow>
        <Box sx={{ width: '100%' }}>
          {!compact && (
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
              <Typography variant="caption" color="text.secondary">
                Retainer Usage
              </Typography>
              <Typography variant="caption" color={`${color}.main`} fontWeight="medium">
                {pct.toFixed(0)}%
              </Typography>
            </Box>
          )}
          <LinearProgress
            variant="determinate"
            value={pct}
            color={color}
            sx={{ borderRadius: 1, height: compact ? 6 : 8 }}
          />
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mt: 0.5 }}
          >
            {label}
          </Typography>
        </Box>
      </Tooltip>
    );
  }

  // --- Legacy project-counter fallback ---
  const total = project.retainerHours ?? 0;
  const used = project.retainerHoursUsed ?? 0;
  const remaining = project.retainerHoursRemaining ?? Math.max(0, total - used);
  const pct = total > 0 ? Math.min(100, (used / total) * 100) : 0;
  const color = getProgressColor(pct);

  if (total === 0) return null;

  const label = compact
    ? `${used.toFixed(1)}h / ${total}h`
    : `${used.toFixed(1)} / ${total} hours used (${remaining.toFixed(1)}h remaining)`;

  return (
    <Tooltip title={`${pct.toFixed(0)}% of retainer hours used`} arrow>
      <Box sx={{ width: '100%' }}>
        {!compact && (
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="caption" color="text.secondary">
              Retainer Usage
            </Typography>
            <Typography variant="caption" color={`${color}.main`} fontWeight="medium">
              {pct.toFixed(0)}%
            </Typography>
          </Box>
        )}
        <LinearProgress
          variant="determinate"
          value={pct}
          color={color}
          sx={{ borderRadius: 1, height: compact ? 6 : 8 }}
        />
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: 'block', mt: 0.5 }}
        >
          {label}
        </Typography>
      </Box>
    </Tooltip>
  );
}
