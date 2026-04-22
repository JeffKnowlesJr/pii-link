import React from 'react';
import { Box, Typography, Link as MuiLink, IconButton, Tooltip } from '@mui/material';
import YouTubeIcon from '@mui/icons-material/YouTube';
import LinkedInIcon from '@mui/icons-material/LinkedIn';
import Link from 'next/link';
import { useAuth } from 'contexts/AuthContext';
import AppContainer from '../common/AppContainer';
import { getGitSha, getShortGitSha } from '../../utils/version';

/**
 * Footer Component
 * 
 * A streamlined footer that appears at the bottom of every page.
 * Contains copyright information, essential links, and minimal branding.
 * Uses the standard app-wide container width.
 * 
 * @returns {JSX.Element} The rendered footer component
 */
const Footer: React.FC = () => {
  const currentYear = new Date().getFullYear();
  const { currentUser, systemRole, tenantEnabled: _tenantEnabled } = useAuth();
  // const buildVersion = getBuildVersion();
  const gitSha = getGitSha();
  const shortGitSha = getShortGitSha();
  
  // Essential footer links
  const footerLinks = [
    { name: 'About', href: '/about' },
    { name: 'Contact', href: '/contact' },
    { name: 'Privacy', href: '/privacy' },
    ...((systemRole === 'superAdmin') ? [{ name: 'Admin', href: '/admin/roles' }] : []),
  ];

  return (
    <Box 
      component="footer" 
      sx={{
        width: '100%',
        py: 3,
        borderTop: 1,
        borderColor: 'divider'
      }}
    >
      <AppContainer>
        <Box sx={{ 
          display: 'flex',
          flexDirection: { xs: 'column', sm: 'row' },
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 3
        }}>
          {/* Logo and copyright */}
          <Box sx={{ 
            display: 'flex', 
            flexDirection: 'column', 
            alignItems: { xs: 'center', sm: 'flex-start' } 
          }}>
            <Typography 
              variant="h6" 
              component={Link} 
              href={currentUser ? "/dashboard" : "/"}
              sx={{ 
                textDecoration: 'none', 
                color: 'primary.main', 
                fontWeight: 'bold',
                mb: 1
              }}
            >
              Pii.link
            </Typography>
            <Typography variant="body2" color="text.secondary">
              &copy; {currentYear} All rights reserved
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
              Built by{' '}
              <MuiLink
                href="https://jkjrdev.com"
                target="_blank"
                rel="noopener noreferrer"
                color="primary"
                sx={{ textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
              >
                JKJR Digital Development
              </MuiLink>
            </Typography>
            <Tooltip title={gitSha !== 'dev' ? `Full SHA: ${gitSha}` : 'Development build'} arrow>
              <Typography 
                variant="caption" 
                color="text.disabled" 
                sx={{ 
                  mt: 0.5,
                  fontFamily: 'monospace',
                  cursor: 'help'
                }}
              >
                {shortGitSha}
              </Typography>
            </Tooltip>
          </Box>
          
          {/* Links */}
          <Box 
            sx={{ 
              display: 'flex', 
              flexWrap: 'wrap',
              gap: { xs: 2, sm: 3 },
              justifyContent: 'center'
            }}
          >
            {footerLinks.map((link, index) => (
              <MuiLink
                key={index}
                component={Link}
                href={link.href}
                variant="body2"
                color="text.secondary"
                sx={{
                  textDecoration: 'none',
                  '&:hover': {
                    color: 'primary.main',
                    textDecoration: 'underline'
                  }
                }}
              >
                {link.name}
              </MuiLink>
            ))}
          </Box>
          
          {/* Social icons */}
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Tooltip title="YouTube" arrow>
              <IconButton
                size="small"
                component="a"
                href="https://youtube.com/@jkjrdev"
                target="_blank"
                rel="noopener noreferrer"
                sx={{ color: 'text.secondary', '&:hover': { color: 'primary.main' }, p: 0.5 }}
              >
                <YouTubeIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title="LinkedIn" arrow>
              <IconButton
                size="small"
                component="a"
                href="https://linkedin.com/company/jkjrdev"
                target="_blank"
                rel="noopener noreferrer"
                sx={{ color: 'text.secondary', '&:hover': { color: 'primary.main' }, p: 0.5 }}
              >
                <LinkedInIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>
      </AppContainer>
    </Box>
  );
};

export default Footer;