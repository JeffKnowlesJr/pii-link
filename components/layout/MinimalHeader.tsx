import React from 'react';
import Link from 'next/link';
import { AppBar, Toolbar, Typography, Button, Box } from '@mui/material';
import { useTheme } from '@mui/material/styles';

const MinimalHeader: React.FC = () => {
  const theme = useTheme();

  return (
    <AppBar 
      position="static" 
      elevation={0} 
      sx={{ 
        backgroundColor: theme.palette.background.paper,
        borderBottom: `1px solid ${theme.palette.divider}`,
        px: 0 
      }}
    >
      <Toolbar disableGutters sx={{ justifyContent: 'space-between', px: { xs: 2, sm: 3, md: 4 } }}>
        <Link href="/" passHref style={{ textDecoration: 'none' }}>
          <Typography 
            variant="h6" 
            component="span"
            sx={{ 
              color: theme.palette.primary.main, 
              fontWeight: 'bold',
            }}
          >
            Pii.link
          </Typography>
        </Link>
        <Box>
          <Button component={Link} href="/auth/login" sx={{ color: theme.palette.text.primary, mr: 1 }}>
            Login
          </Button>
          <Button variant="contained" component={Link} href="/auth/register">
            Register
          </Button>
        </Box>
      </Toolbar>
    </AppBar>
  );
};

export default MinimalHeader; 