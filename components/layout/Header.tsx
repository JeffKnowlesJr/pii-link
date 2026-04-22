import React from 'react';
import Link from 'next/link';
import { 
  AppBar, 
  Toolbar, 
  Typography, 
  Button, 
  Box
} from '@mui/material';
import { useAuth } from 'contexts/AuthContext';
import AppContainer from '../common/AppContainer';

/**
 * Header Component
 * 
 * Primary navigation component that displays the app title and authentication actions.
 * Shows login/signup buttons for unauthenticated users and sign out button for authenticated users.
 * 
 * Container width: Full width with responsive padding { xs: 2, sm: 3, md: 4 }
 * Follows the application-wide container width standard.
 * 
 * @returns {JSX.Element} The rendered header component
 */
const Header: React.FC = () => {
  const { currentUser, logout } = useAuth();

  /**
   * Handles user sign out action
   */
  const handleSignOut = async () => {
    try {
      await logout();
      // Redirect or perform other actions after sign out if needed
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  return (
    <AppBar 
      position="static" 
      color="default" 
      elevation={0}
      sx={{ 
        borderBottom: 1, 
        borderColor: 'divider',
        bgcolor: 'background.paper'
      }}
    >
      <AppContainer sx={{ py: 0 }}>
        <Toolbar sx={{ height: 64, px: 0 }}>
          <Typography 
            variant="h6" 
            component={Link} 
            href={currentUser ? "/dashboard" : "/"} 
            sx={{ 
              flexGrow: 1, 
              fontWeight: 'bold',
              color: 'primary.main',
              textDecoration: 'none'
            }}
          >
            Pii.link
          </Typography>
          
          <Box>
            {currentUser ? (
              // If user is logged in, show Sign Out
              <Button 
                variant="outlined" 
                color="inherit" 
                onClick={handleSignOut}
                size="small"
              >
                Sign Out
              </Button>
            ) : (
              // If user is not logged in, show Login and Sign Up
              <>
                <Button 
                  color="inherit" 
                  component={Link} 
                  href="/auth/login"
                  sx={{ mr: 1 }}
                  size="small"
                >
                  Login
                </Button>
                <Button 
                  variant="outlined" 
                  color="primary" 
                  component={Link} 
                  href="/auth/register"
                  size="small"
                >
                  Sign Up
                </Button>
              </>
            )}
          </Box>
        </Toolbar>
      </AppContainer>
    </AppBar>
  );
};

export default Header;