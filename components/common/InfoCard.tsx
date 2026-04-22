import React from 'react';
import Link from 'next/link';
import { Card, Box, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';

interface InfoCardProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  href?: string;
  children?: React.ReactNode;
}

export const InfoCard: React.FC<InfoCardProps> = ({ title, description, icon, href, children }) => {
  const theme = useTheme();

  const card = (
    <Card
      elevation={0}
      sx={{
        height: '100%',
        borderRadius: 3,
        transition: 'all 0.3s ease',
        background: 'transparent',
        border: `1px solid ${alpha(theme.palette.divider, 0.8)}`,
        position: 'relative',
        overflow: 'visible',
        p: { xs: 3, md: 4 },
        display: 'flex',
        flexDirection: 'column',
        '&:hover': {
          backgroundColor: 'background.paper',
          transform: 'translateY(-8px)',
          boxShadow: theme.shadows[4],
          borderColor: 'transparent',
          '& .icon-wrapper': {
            backgroundColor: theme.palette.primary.main,
            color: 'white',
            transform: 'scale(1.06)'
          }
        }
      }}
    >
      {icon && (
        <Box
          className="icon-wrapper"
          sx={{
            width: 56,
            height: 56,
            borderRadius: '14px',
            backgroundColor: alpha(theme.palette.primary.main, 0.08),
            color: theme.palette.primary.main,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            mb: 2.5,
            transition: 'all 0.3s ease'
          }}
        >
          {icon}
        </Box>
      )}
      <Typography variant="h6" component="h3" fontWeight={600} gutterBottom>
        {title}
      </Typography>
      {description && (
        <Typography variant="body1" sx={{ color: 'text.secondary', lineHeight: 1.7 }}>
          {description}
        </Typography>
      )}
      {children}
    </Card>
  );

  if (href) {
    return (
      <Box component={Link} href={href} sx={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
        {card}
      </Box>
    );
  }

  return card;
};

export default InfoCard;


