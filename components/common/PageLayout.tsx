import React, { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';

interface PageLayoutProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  action?: ReactNode;
}

/**
 * PageLayout Component
 * 
 * Standard layout for all content pages that maintains consistent spacing
 * and header styles throughout the application.
 * 
 * Note: Does NOT include the AppContainer - it expects to be rendered inside
 * the MainLayout which already provides AppContainer wrapping.
 * 
 * @param {string} title - The page title
 * @param {string} subtitle - Optional subtitle
 * @param {ReactNode} children - The page content
 * @param {ReactNode} action - Optional action buttons/elements for the page header
 * @returns {JSX.Element} The rendered page with consistent layout
 */
const PageLayout: React.FC<PageLayoutProps> = ({ 
  title, 
  subtitle, 
  children, 
  action 
}) => {
  return (
    <Box sx={{ width: '100%' }}>
      {/* Page header */}
      <Box sx={{ mb: 4 }}>
        <Box sx={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          mb: subtitle ? 1 : 3
        }}>
          <Typography variant="h4" component="h1" fontWeight="medium">
            {title}
          </Typography>
          {action && (
            <Box>
              {action}
            </Box>
          )}
        </Box>
        {subtitle && (
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            {subtitle}
          </Typography>
        )}
      </Box>
      
      {/* Page content */}
      {children}
    </Box>
  );
};

export default PageLayout; 