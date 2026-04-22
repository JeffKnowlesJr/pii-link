import React, { ReactNode } from 'react';
import { Box, Typography, Button, Breadcrumbs, Link as MuiLink } from '@mui/material';
import Link from 'next/link';
import AddIcon from '@mui/icons-material/Add';

interface PageHeaderProps {
  title: string;
  createButtonLabel?: string;
  createButtonLink?: string;
  createButtonAction?: () => void;
  breadcrumbs?: { label: string; href?: string }[];
  actions?: ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  createButtonLabel,
  createButtonLink,
  createButtonAction,
  breadcrumbs,
  actions
}) => {
  return (
    <Box sx={{ mb: 3 }}>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <Breadcrumbs sx={{ mb: 1 }}>
          {breadcrumbs.map((crumb, index) => 
            crumb.href ? (
              <Link href={crumb.href} key={index}>
                <MuiLink underline="hover" color="primary" component="span">
                  {crumb.label}
                </MuiLink>
              </Link>
            ) : (
              <Typography color="text.primary" key={index}>
                {crumb.label}
              </Typography>
            )
          )}
        </Breadcrumbs>
      )}
      
      <Box sx={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 2
      }}>
        <Typography variant="h4" component="h1" sx={{ fontWeight: 600 }}>
          {title}
        </Typography>
        
        <Box sx={{ display: 'flex', gap: 1 }}>
          {actions}
          
          {createButtonLabel && createButtonAction && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={createButtonAction}
            >
              {createButtonLabel}
            </Button>
          )}
          
          {createButtonLabel && !createButtonAction && createButtonLink && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              component={Link}
              href={createButtonLink}
            >
              {createButtonLabel}
            </Button>
          )}
        </Box>
      </Box>
    </Box>
  );
}; 