import React from 'react';
import { Box, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';

const MinimalFooter: React.FC = () => {
  const theme = useTheme();

  return (
    <Box 
      component="footer" 
      sx={{ 
        py: 3, 
        mt: 'auto', // Push footer to the bottom
        backgroundColor: theme.palette.mode === 'light' 
          ? theme.palette.grey[200] 
          : theme.palette.grey[800],
        borderTop: `1px solid ${theme.palette.divider}`,
        width: '100%', // Ensure it spans full width
      }}
    >
      <Typography variant="body2" color="text.secondary" align="center" sx={{ px: { xs: 2, sm: 3, md: 4 } }}>
        {'Copyright © '}
        Pii.link {new Date().getFullYear()}.
      </Typography>
      <Typography variant="caption" color="text.secondary" align="center" display="block" sx={{ mt: 0.5, px: { xs: 2, sm: 3, md: 4 } }}>
        Built by{' '}
        <Typography
          component="a"
          variant="caption"
          href="https://jkjrdev.com"
          target="_blank"
          rel="noopener noreferrer"
          sx={{ color: 'primary.main', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
        >
          JKJR Digital Development
        </Typography>
      </Typography>
    </Box>
  );
};

export default MinimalFooter; 