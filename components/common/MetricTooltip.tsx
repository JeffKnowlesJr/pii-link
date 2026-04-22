import React from 'react';
import { Box, Tooltip, Typography } from '@mui/material';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';

interface MetricTooltipProps {
  label: string;
  explanation: string;
  learnMore?: string;
}

export function MetricTooltip({ label, explanation, learnMore }: MetricTooltipProps) {
  const tooltipContent = (
    <Box sx={{ maxWidth: 260 }}>
      <Typography variant="body2" sx={{ mb: learnMore ? 1 : 0 }}>
        {explanation}
      </Typography>
      {learnMore && (
        <Typography variant="caption" color="inherit" sx={{ opacity: 0.8 }}>
          {learnMore}
        </Typography>
      )}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Tooltip title={tooltipContent} arrow placement="top">
        <InfoOutlinedIcon
          sx={{ fontSize: 14, color: 'text.disabled', cursor: 'help', flexShrink: 0 }}
        />
      </Tooltip>
    </Box>
  );
}
