import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { useAuth } from 'contexts/AuthContext';
import { isClientViewer, isNoAccessUser, isSuperAdmin, isTenantUser } from '../utils/roles';

/** When true, pending/no-access users are sent to dashboard (open signup). */
const OPEN_SIGNUP = process.env.NEXT_PUBLIC_OPEN_SIGNUP === 'true';
const MAX_USERS = 8;

import { 
  Box, 
  Typography, 
  Button, 
  useTheme,
  alpha
} from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';

// Feature-specific grid removed to keep landing page focused on broad messaging

export default function HomePage() {
  const theme = useTheme();
  const { currentUser, loading, systemRole, tenantEnabled, clientViewerOf } = useAuth();
  const router = useRouter();
  const [spotsRemaining, setSpotsRemaining] = useState<number | null>(null);

  useEffect(() => {
    getDoc(doc(db, 'system', 'config')).then(snap => {
      const count = snap.exists() ? (snap.data()?.userCount ?? 0) : 0;
      setSpotsRemaining(Math.max(0, MAX_USERS - count));
    }).catch(() => { /* non-critical */ });
  }, []);

  useEffect(() => {
    if (loading || !currentUser) return;
    // Role-aware landing redirect after login
    if (isSuperAdmin({ systemRole, tenantEnabled, clientViewerOf })) {
      router.replace('/dashboard');
      return;
    }
    if (isTenantUser({ systemRole, tenantEnabled, clientViewerOf })) {
      router.replace('/dashboard');
      return;
    }
    // Client viewers - check BEFORE pending approval
    // (client viewers can have systemRole === null)
    if (isClientViewer({ systemRole, tenantEnabled, clientViewerOf })) {
      router.replace('/dashboard-client');
      return;
    }
    // Users with no role (pending approval) or no access — dashboard-blank unless open signup
    if (!OPEN_SIGNUP && !tenantEnabled && systemRole === null) {
      router.replace('/dashboard-blank');
      return;
    }
    if (!OPEN_SIGNUP && isNoAccessUser({ systemRole, tenantEnabled, clientViewerOf })) {
      router.replace('/dashboard-blank');
      return;
    }
    // Open signup: pending/noAccess go to dashboard (AuthContext treats them as tenant)
    if (OPEN_SIGNUP && (!tenantEnabled && (systemRole === null || systemRole === 'noAccess'))) {
      router.replace('/dashboard');
      return;
    }
    // Viewer/default: stay on home (no redirect)
  }, [currentUser, loading, router, systemRole, tenantEnabled, clientViewerOf]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        {/* Optional: <CircularProgress /> */}
      </Box>
    );
  }
  
  return (
    <>
      {/* Hero Section with Split Layout */}
      <Box
        sx={{
          position: 'relative',
          overflow: 'hidden',
          pt: { xs: 4, sm: 6, md: 0 },
          pb: { xs: 8, sm: 12, md: 0 },
          background: `linear-gradient(140deg, ${
            theme.palette.background.paper
          } 0%, ${alpha(theme.palette.primary.main, 0.04)} 50%, ${alpha(
            theme.palette.background.paper,
            0.8
          )} 100%)`,
          width: '100%',
          m: 0,
          p: 0
        }}
      >
        {/* Main background pattern */}
        <Box
          sx={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            opacity: 0.4,
            backgroundImage: `radial-gradient(${alpha(
              theme.palette.primary.main,
              0.15
            )} 2px, transparent 2px), radial-gradient(${alpha(
              theme.palette.secondary.main,
              0.15
            )} 2px, transparent 2px)`,
            backgroundSize: '50px 50px, 30px 30px',
            backgroundPosition: '0 0, 25px 25px',
            zIndex: 0
          }}
        />

        {/* Background decorative elements - top right blob */}
        <Box
          sx={{
            position: 'absolute',
            top: '-5%',
            right: '-5%',
            width: { xs: '300px', md: '600px' },
            height: { xs: '300px', md: '600px' },
            borderRadius: '50%',
            background: `linear-gradient(135deg, ${alpha(
              theme.palette.primary.main,
              0.2
            )} 0%, ${alpha(theme.palette.primary.main, 0.05)} 100%)`,
            filter: 'blur(70px)',
            zIndex: 0
          }}
        />

        {/* Bottom left blob */}
        <Box
          sx={{
            position: 'absolute',
            bottom: '-15%',
            left: '-5%',
            width: { xs: '250px', md: '500px' },
            height: { xs: '250px', md: '500px' },
            borderRadius: '50%',
            background: `linear-gradient(135deg, ${alpha(
              theme.palette.secondary.main,
              0.15
            )} 0%, ${alpha(theme.palette.secondary.main, 0.03)} 100%)`,
            filter: 'blur(80px)',
            zIndex: 0
          }}
        />

        {/* Additional decorative elements */}
        <Box
          sx={{
            position: 'absolute',
            top: '20%',
            left: '15%',
            width: '10px',
            height: '10px',
            borderRadius: '50%',
            backgroundColor: alpha(theme.palette.primary.main, 0.5),
            boxShadow: `0 0 20px ${alpha(theme.palette.primary.main, 0.5)}`,
            zIndex: 0
          }}
        />

        <Box
          sx={{
            position: 'absolute',
            bottom: '30%',
            right: '10%',
            width: '15px',
            height: '15px',
            borderRadius: '50%',
            backgroundColor: alpha(theme.palette.secondary.main, 0.6),
            boxShadow: `0 0 30px ${alpha(theme.palette.secondary.main, 0.4)}`,
            zIndex: 0
          }}
        />

        <Box
          sx={{
            position: 'absolute',
            top: '60%',
            left: '30%',
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            backgroundColor: alpha(theme.palette.primary.dark, 0.4),
            boxShadow: `0 0 15px ${alpha(theme.palette.primary.dark, 0.3)}`,
            zIndex: 0
          }}
        />

        {/* Hero Content */}
        <Box
          sx={{
            width: '100%',
            maxWidth: '1600px',
            mx: 'auto',
            position: 'relative',
            zIndex: 1
          }}
        >
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', md: 'row' },
              minHeight: { md: '100vh' },
              alignItems: 'center',
              gap: { xs: 8, md: 4 },
              py: { xs: 8, md: 16 },
              px: { xs: 2, sm: 3, md: 4 }
            }}
          >
            {/* Hero Left Side - Content */}
            <Box
              sx={{
                flex: '1 1 50%',
                pr: { md: 6 },
                textAlign: { xs: 'center', md: 'left' }
              }}
            >
              <Typography
                component="span"
                sx={{
                  color: theme.palette.primary.main,
                  fontWeight: 700,
                  fontSize: { xs: '1rem', md: '1.1rem' },
                  letterSpacing: 1,
                  mb: 3,
                  display: 'block',
                  textTransform: 'uppercase'
                }}
              >
                Pii.link
              </Typography>

              <Typography
                variant="h1"
                component="h1"
                fontWeight={800}
                sx={{
                  fontSize: {
                    xs: '2.5rem',
                    sm: '3rem',
                    md: '3.5rem',
                    lg: '4rem'
                  },
                  lineHeight: 1.1,
                  mb: { xs: 3, md: 4 },
                  background: `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.dark} 100%)`,
                  backgroundClip: 'text',
                  textFillColor: 'transparent',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent'
                }}
              >
                Manage Your Freelance Business Efficiently
              </Typography>

              <Typography
                variant="h5"
                component="p"
                sx={{
                  mb: { xs: 4, md: 5 },
                  color: alpha(theme.palette.text.primary, 0.7),
                  fontSize: { xs: '1.1rem', md: '1.25rem' },
                  lineHeight: 1.6,
                  maxWidth: '550px',
                  mx: { xs: 'auto', md: 0 }
                }}
              >
                Streamline your projects, clients, invoices, and timesheets with
                our all-in-one management platform built specifically for
                freelancers.
              </Typography>

              <Box
                sx={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 2,
                  justifyContent: { xs: 'center', md: 'flex-start' }
                }}
              >
                <Button
                  variant="contained"
                  size="large"
                  component={Link}
                  href="/auth/register"
                  sx={{
                    py: { xs: 1.5, md: 2 },
                    px: { xs: 4, md: 5 },
                    fontSize: { xs: '1rem', md: '1.1rem' },
                    fontWeight: 600,
                    borderRadius: '50px',
                    backgroundColor: theme.palette.primary.main,
                    boxShadow: `0 8px 25px ${alpha(
                      theme.palette.primary.main,
                      0.35
                    )}`,
                    '&:hover': {
                      backgroundColor: theme.palette.primary.dark,
                      boxShadow: `0 10px 30px ${alpha(
                        theme.palette.primary.main,
                        0.45
                      )}`,
                      transform: 'translateY(-3px)'
                    },
                    transition: 'all 0.3s ease-in-out'
                  }}
                  endIcon={<ArrowForwardIcon />}
                >
                  GET STARTED
                </Button>

                <Button
                  variant="outlined"
                  size="large"
                  component={Link}
                  href="/about"
                  sx={{
                    py: { xs: 1.5, md: 2 },
                    px: { xs: 4, md: 5 },
                    fontSize: { xs: '1rem', md: '1.1rem' },
                    fontWeight: 600,
                    borderRadius: '50px',
                    borderColor: theme.palette.primary.main,
                    color: theme.palette.primary.main,
                    borderWidth: 2,
                    '&:hover': {
                      borderWidth: 2,
                      backgroundColor: alpha(theme.palette.primary.main, 0.04)
                    }
                  }}
                >
                  LEARN MORE
                </Button>
              </Box>
            </Box>

            {/* Hero Right Side - App Mockup */}
            <Box
              sx={{
                flex: '1 1 50%',
                display: { xs: 'none', md: 'flex' },
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              {/* App window mockup */}
              <Box
                sx={{
                  width: '100%',
                  maxWidth: 520,
                  borderRadius: 3,
                  overflow: 'hidden',
                  boxShadow: `0 24px 64px ${alpha(theme.palette.primary.main, 0.18)}, 0 4px 16px ${alpha('#000', 0.12)}`,
                  border: `1px solid ${alpha(theme.palette.divider, 0.5)}`,
                  backgroundColor: theme.palette.background.default,
                  transform: 'perspective(1200px) rotateY(-6deg) rotateX(2deg)',
                  transition: 'transform 0.4s ease',
                  '&:hover': { transform: 'perspective(1200px) rotateY(-2deg) rotateX(1deg)' }
                }}
              >
                {/* Mock app bar */}
                <Box sx={{ backgroundColor: theme.palette.background.paper, borderBottom: `1px solid ${alpha(theme.palette.divider, 0.6)}`, px: 2.5, py: 1.5, display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Typography sx={{ fontWeight: 800, color: theme.palette.primary.main, fontSize: '1rem', letterSpacing: '.05rem' }}>Pii.link</Typography>
                  <Box sx={{ display: 'flex', gap: 1.5, ml: 1 }}>
                    {['Dashboard', 'Clients', 'Timesheets'].map(label => (
                      <Typography key={label} variant="caption" sx={{ color: label === 'Dashboard' ? theme.palette.primary.main : alpha(theme.palette.text.primary, 0.5), fontWeight: label === 'Dashboard' ? 700 : 400, borderBottom: label === 'Dashboard' ? `2px solid ${theme.palette.primary.main}` : 'none', pb: 0.25 }}>{label}</Typography>
                    ))}
                  </Box>
                  <Box sx={{ ml: 'auto', width: 28, height: 28, borderRadius: '50%', backgroundColor: alpha(theme.palette.primary.main, 0.15), display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Typography variant="caption" sx={{ fontWeight: 700, color: theme.palette.primary.main, fontSize: '0.65rem' }}>JK</Typography>
                  </Box>
                </Box>

                {/* Mock dashboard content */}
                <Box sx={{ p: 2.5, backgroundColor: theme.palette.background.default }}>
                  <Typography variant="caption" sx={{ fontWeight: 700, color: alpha(theme.palette.text.primary, 0.5), letterSpacing: 1, textTransform: 'uppercase', fontSize: '0.65rem' }}>Dashboard</Typography>

                  {/* Stat cards */}
                  <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 1.5, mt: 1.5 }}>
                    {[
                      { label: 'This Week', value: '18.5h', sub: '+3.2h vs last week', color: theme.palette.primary.main },
                      { label: 'Revenue', value: '$2,840', sub: 'This month', color: theme.palette.success.main },
                      { label: 'Invoices', value: '3', sub: 'Outstanding', color: theme.palette.warning.main },
                    ].map(({ label, value, sub, color }) => (
                      <Box key={label} sx={{ backgroundColor: theme.palette.background.paper, borderRadius: 2, p: 1.5, border: `1px solid ${alpha(theme.palette.divider, 0.5)}` }}>
                        <Typography variant="caption" sx={{ color: alpha(theme.palette.text.primary, 0.55), fontSize: '0.6rem', display: 'block' }}>{label}</Typography>
                        <Typography sx={{ fontWeight: 800, color, fontSize: '1.1rem', lineHeight: 1.2, mt: 0.25 }}>{value}</Typography>
                        <Typography variant="caption" sx={{ color: alpha(theme.palette.text.primary, 0.4), fontSize: '0.55rem' }}>{sub}</Typography>
                      </Box>
                    ))}
                  </Box>

                  {/* Mock timesheet rows */}
                  <Box sx={{ mt: 2, backgroundColor: theme.palette.background.paper, borderRadius: 2, border: `1px solid ${alpha(theme.palette.divider, 0.5)}`, overflow: 'hidden' }}>
                    <Box sx={{ px: 1.5, py: 1, borderBottom: `1px solid ${alpha(theme.palette.divider, 0.4)}` }}>
                      <Typography variant="caption" sx={{ fontWeight: 700, color: alpha(theme.palette.text.primary, 0.6), fontSize: '0.65rem' }}>Recent Time Entries</Typography>
                    </Box>
                    {[
                      { desc: 'Client portal integration', client: 'Acme Corp', time: '2.5h', tag: 'billable' },
                      { desc: 'Dashboard analytics', client: 'Studio One', time: '1.75h', tag: 'billable' },
                      { desc: 'Weekly strategy call', client: 'Acme Corp', time: '1.0h', tag: 'billable' },
                    ].map(({ desc, client, time, tag }, i) => (
                      <Box key={i} sx={{ px: 1.5, py: 1, display: 'flex', alignItems: 'center', gap: 1, borderBottom: i < 2 ? `1px solid ${alpha(theme.palette.divider, 0.3)}` : 'none' }}>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography sx={{ fontSize: '0.7rem', fontWeight: 600, color: theme.palette.text.primary, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{desc}</Typography>
                          <Typography sx={{ fontSize: '0.6rem', color: alpha(theme.palette.text.primary, 0.5) }}>{client}</Typography>
                        </Box>
                        <Box sx={{ backgroundColor: alpha(theme.palette.success.main, 0.12), borderRadius: 1, px: 0.75, py: 0.25 }}>
                          <Typography sx={{ fontSize: '0.55rem', fontWeight: 700, color: theme.palette.success.main }}>{tag}</Typography>
                        </Box>
                        <Typography sx={{ fontSize: '0.7rem', fontWeight: 700, color: theme.palette.text.primary, minWidth: 32, textAlign: 'right' }}>{time}</Typography>
                      </Box>
                    ))}
                  </Box>
                </Box>

                {/* Mock floating timer pill */}
                <Box sx={{ backgroundColor: theme.palette.background.paper, borderTop: `1px solid ${alpha(theme.palette.divider, 0.4)}`, px: 2.5, py: 1.25, display: 'flex', justifyContent: 'flex-end' }}>
                  <Box sx={{ backgroundColor: theme.palette.success.main, borderRadius: 50, px: 2, py: 0.75, display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Box sx={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: 'white', opacity: 0.9, animation: 'blink 1.5s infinite', '@keyframes blink': { '0%,100%': { opacity: 0.9 }, '50%': { opacity: 0.3 } } }} />
                    <Typography sx={{ fontSize: '0.7rem', fontWeight: 800, color: 'white', fontFamily: 'monospace' }}>01:24:37</Typography>
                  </Box>
                </Box>
              </Box>
            </Box>
          </Box>
        </Box>
      </Box>

      {/* Overview Section */}
      <Box sx={{ py: { xs: 8, md: 12 }, backgroundColor: alpha(theme.palette.primary.main, 0.02), width: '100%' }}>
        <Box sx={{ maxWidth: '1200px', mx: 'auto', px: { xs: 2, sm: 3, md: 4 }, textAlign: 'center' }}>
          <Typography variant="h2" component="h2" fontWeight={700} sx={{ fontSize: { xs: '2rem', md: '2.75rem' }, mb: 3 }}>
            One workspace for your independent practice
          </Typography>
          <Typography variant="h6" component="p" sx={{ color: alpha(theme.palette.text.primary, 0.7), maxWidth: '780px', mx: 'auto' }}>
            Pii.link keeps your day organized — clients, work, and billing together — so you can focus on
            delivering value instead of managing tools.
          </Typography>
        </Box>
      </Box>

      {/* Feature Grid */}
      <Box sx={{ py: { xs: 8, md: 12 }, width: '100%' }}>
        <Box sx={{ maxWidth: '1200px', mx: 'auto', px: { xs: 2, sm: 3, md: 4 } }}>
          <Typography variant="h3" fontWeight={700} textAlign="center" sx={{ mb: 2, fontSize: { xs: '1.75rem', md: '2.25rem' } }}>
            Everything you need, nothing you don&apos;t
          </Typography>
          <Typography textAlign="center" sx={{ color: alpha(theme.palette.text.primary, 0.65), mb: 7, maxWidth: 600, mx: 'auto' }}>
            Built for solo operators and small shops. No bloat, no upsells — just the tools that matter.
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: '1fr 1fr 1fr' }, gap: 3 }}>
            {[
              { icon: '👥', title: 'Client Management', desc: 'Full CRUD for clients with active/archive status, per-client hourly rates, and viewer access grants.' },
              { icon: '📁', title: 'Project Tracking', desc: 'Tie projects to clients with billing types — hourly, retainer, or fixed. Retainer burn-rate tracked with visual progress bars.' },
              { icon: '⏱️', title: 'Time Tracking', desc: 'Floating timer that persists across navigation and syncs across devices in real time. Tag entries and filter by tag.' },
              { icon: '🧾', title: 'Invoicing', desc: 'Create, edit, and track invoices with line items and tax. Download as PDF. Mark draft, sent, paid, or overdue.' },
              { icon: '💸', title: 'Expense Logging', desc: 'Log and categorize expenses against clients and projects. Paginated history with search.' },
              { icon: '📊', title: 'Dashboard Analytics', desc: 'At-a-glance stats: billable hours, monthly revenue, outstanding invoices, and utilization rate. 14-day charts.' },
              { icon: '🌙', title: 'Dark Mode', desc: 'Full light and dark theme support. Toggle in the nav bar. Preference saved per account.' },
              { icon: '📱', title: 'Works Offline', desc: 'Installable as a Progressive Web App. Time entries queued offline and synced automatically when you reconnect.' },
              { icon: '🔒', title: 'Secure & Isolated', desc: 'Each account gets its own isolated data space. Role-based access control with client-viewer portal support.' },
            ].map(({ icon, title, desc }) => (
              <Box
                key={title}
                sx={{
                  p: 3,
                  borderRadius: 3,
                  border: `1px solid ${alpha(theme.palette.divider, 0.6)}`,
                  backgroundColor: theme.palette.background.paper,
                  transition: 'box-shadow 0.2s',
                  '&:hover': { boxShadow: `0 4px 24px ${alpha(theme.palette.primary.main, 0.1)}` },
                }}
              >
                <Typography fontSize="2rem" mb={1}>{icon}</Typography>
                <Typography variant="h6" fontWeight={700} mb={1}>{title}</Typography>
                <Typography variant="body2" color="text.secondary">{desc}</Typography>
              </Box>
            ))}
          </Box>
        </Box>
      </Box>

      {/* Pricing / CTA Section */}
      <Box sx={{ py: { xs: 8, md: 12 }, backgroundColor: alpha(theme.palette.primary.main, 0.04), width: '100%' }}>
        <Box sx={{ maxWidth: '640px', mx: 'auto', px: { xs: 2, sm: 3 }, textAlign: 'center' }}>
          <Typography variant="h3" fontWeight={700} sx={{ mb: 2, fontSize: { xs: '1.75rem', md: '2.25rem' } }}>
            Free during beta
          </Typography>
          <Typography sx={{ color: alpha(theme.palette.text.primary, 0.7), mb: 4 }}>
            Pii.link is in open beta with a limited number of spots. Sign up free — no credit card required.
            Pricing will be announced before general availability.
          </Typography>
          <Button
            variant="contained"
            size="large"
            component={Link}
            href="/auth/register"
            sx={{
              py: 2,
              px: 6,
              fontSize: '1.1rem',
              fontWeight: 700,
              borderRadius: '50px',
            }}
            endIcon={<ArrowForwardIcon />}
          >
            Claim your spot
          </Button>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            {spotsRemaining !== null
              ? `${spotsRemaining} spot${spotsRemaining !== 1 ? 's' : ''} remaining · Your data is isolated and private`
              : 'Limited beta spots · Your data is isolated and private'
            }
          </Typography>
        </Box>
      </Box>
    </>
  )
}
