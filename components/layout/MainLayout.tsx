import Link from 'next/link'
import React, { ReactNode, useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import { useAuth } from 'contexts/AuthContext'
import { useThemeMode } from '../../contexts/ThemeContext'
import { isRolesLoaded, isSuperAdmin as isAdmin, isClientViewer, isViewerOnly as isViewer, isNoAccessUser } from '../../utils/roles'
import { hasPendingEntries, replayQueue } from '../../utils/offlineQueue'
import { addTimesheet } from '../../firebase/services/timesheetService'
import {
  AppBar,
  Box,
  Toolbar,
  IconButton,
  Typography,
  Menu,
  Avatar,
  Tooltip,
  MenuItem,
  Button,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Divider,
  useTheme,
  useMediaQuery,
  Alert
} from '@mui/material'
import WifiOffIcon from '@mui/icons-material/WifiOff'
import MenuIcon from '@mui/icons-material/Menu'
import Brightness4Icon from '@mui/icons-material/Brightness4'
import Brightness7Icon from '@mui/icons-material/Brightness7'
import DashboardIcon from '@mui/icons-material/Dashboard'
import PeopleIcon from '@mui/icons-material/People'
import BusinessCenterIcon from '@mui/icons-material/BusinessCenter'
import AccessTimeIcon from '@mui/icons-material/AccessTime'
import ExpenseIcon from '@mui/icons-material/Receipt'
import InvoiceIcon from '@mui/icons-material/RequestQuote'
import SettingsIcon from '@mui/icons-material/Settings'
import PersonIcon from '@mui/icons-material/Person'
import { DevelopmentFirebaseDebugger } from '../common/FirebaseDebugger'
import AppContainer from '../common/AppContainer'
import { FloatingTimer } from '../timesheets/FloatingTimer'
import { FeedbackWidget } from '../feedback/FeedbackWidget'
import { AdminMemos } from '../admin/AdminMemos'
import Footer from './Footer'

type MainLayoutProps = {
  children: ReactNode
}

// Define interfaces for nav items
interface BaseNavItem {
  label: string
  path: string
}

interface AuthenticatedNavItem extends BaseNavItem {
  icon: React.ReactNode
}

//

/**
 * MainLayout component - serves as the primary layout wrapper for the application
 *
 * Provides consistent layout structure including:
 * - Top navigation bar with responsive menu
 * - Side drawer for mobile navigation
 * - User authentication menu
 * - Common footer
 * - Firebase debugger in development mode
 * - Floating timer widget for time tracking
 *
 * Container width: Full width with responsive padding { xs: 2, sm: 3, md: 4 }
 * This container width standard should be used across all page components.
 *
 * @param {ReactNode} children - The page content to render within the layout
 * @returns {JSX.Element} The rendered layout with children
 */
export default function MainLayout({ children }: MainLayoutProps) {
  const { currentUser, logout, loading, systemRole, tenantEnabled, clientViewerOf } = useAuth()
  const { mode, toggleTheme } = useThemeMode()
  const router = useRouter()
  const theme = useTheme()
  const isMobile = useMediaQuery(theme.breakpoints.down('md'))
  const [isOffline, setIsOffline] = useState(false)

  useEffect(() => {
    const updateOnline = () => setIsOffline(!navigator.onLine)
    setIsOffline(!navigator.onLine)

    const handleOnline = async () => {
      setIsOffline(false)
      if (currentUser && hasPendingEntries()) {
        try {
          const count = await replayQueue(async (data) => {
            await addTimesheet(data as any, currentUser)
          })
          if (count > 0) {
            console.log(`[OfflineQueue] Replayed ${count} offline time entries`)
          }
        } catch (e) {
          if (process.env.NODE_ENV !== 'production') console.warn('[OfflineQueue] Replay failed', e)
        }
      }
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', updateOnline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', updateOnline)
    }
  }, [currentUser])
  // For mobile drawer
  const [drawerOpen, setDrawerOpen] = useState(false)

  // For user profile menu
  const [anchorElUser, setAnchorElUser] = useState<null | HTMLElement>(null)

  // Navigation items based on authentication state
  const unauthenticatedNavItems: BaseNavItem[] = [
    { label: 'Home', path: '/' },
    { label: 'Login', path: '/auth/login' },
    { label: 'Register', path: '/auth/register' }
  ]

  const roles = { systemRole, tenantEnabled, clientViewerOf }
  const isSuperAdmin = isAdmin(roles)
  const rolesLoading = !!currentUser && !isRolesLoaded(roles)
  const isNoAccess = isNoAccessUser(roles)
  const isClientViewerOnly = !rolesLoading && isClientViewer(roles) && !isSuperAdmin
  const isViewerOnly = !rolesLoading && isViewer(roles) && !isSuperAdmin
  const isAdminUser = isSuperAdmin

  const baseAppNav: AuthenticatedNavItem[] = [
    { label: 'Dashboard', path: '/dashboard', icon: <DashboardIcon /> },
    { label: 'Clients', path: '/clients', icon: <PeopleIcon /> },
    { label: 'Projects', path: '/projects', icon: <BusinessCenterIcon /> },
    { label: 'Timesheets', path: '/timesheets', icon: <AccessTimeIcon /> },
    { label: 'Expenses', path: '/expenses', icon: <ExpenseIcon /> },
    { label: 'Invoices', path: '/invoices', icon: <InvoiceIcon /> },
  ]

  const authenticatedNavItems: AuthenticatedNavItem[] = (
    rolesLoading
      ? baseAppNav
      : isNoAccess
      ? [
          { label: 'Dashboard', path: '/dashboard-blank', icon: <DashboardIcon /> }
        ]
      : isClientViewerOnly
      ? [
          { label: 'Client Portal', path: '/dashboard-client', icon: <DashboardIcon /> }
        ]
      : isViewerOnly
      ? []
      : [
          // Super admin: put admin links at the top
          ...(isAdminUser
            ? [
                { label: 'Admin', path: '/admin/roles', icon: <PersonIcon /> }
              ]
            : []),
          ...baseAppNav,
          // Non-admins will not see admin links
        ]
  )

  const navItemsRaw = currentUser
    ? (authenticatedNavItems.length > 0 ? authenticatedNavItems : baseAppNav)
    : unauthenticatedNavItems

  // Dedupe by path to avoid React key collisions when arrays merge
  const navItems = navItemsRaw.filter((item, index, arr) => arr.findIndex(i => i.path === item.path) === index)

  // Determine the logo destination based on user role
  const logoHref = !currentUser
    ? '/'
    : isNoAccess
    ? '/dashboard-blank'
    : isClientViewerOnly
    ? '/dashboard-client'
    : isViewerOnly
    ? '/'
    : '/dashboard'

  const handleOpenUserMenu = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorElUser(event.currentTarget)
  }

  const handleCloseUserMenu = () => {
    setAnchorElUser(null)
  }

  const handleLogout = async () => {
    try {
      setAnchorElUser(null) // Close menu
      await logout()
      router.push('/auth/login')
    } catch (error) {
      console.error('Failed to log out:', error)
    }
  }

  const toggleDrawer =
    (open: boolean) => (event: React.KeyboardEvent | React.MouseEvent) => {
      if (
        event.type === 'keydown' &&
        ((event as React.KeyboardEvent).key === 'Tab' ||
          (event as React.KeyboardEvent).key === 'Shift')
      ) {
        return
      }
      setDrawerOpen(open)
    }

  // Mobile drawer content
  const drawerContent = (
    <Box
      sx={{ width: 280 }}
      role="presentation"
      onClick={toggleDrawer(false)}
      onKeyDown={toggleDrawer(false)}
    >
      <Box
        sx={{
          p: 2,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          bgcolor: 'primary.main',
          color: 'white'
        }}
      >
        <Typography variant="h6" component="div" sx={{ fontWeight: 700 }}>
          Pii.link
        </Typography>
        {currentUser && (
          <Typography variant="body2" sx={{ mt: 1, opacity: 0.8 }}>
            {currentUser.email}
          </Typography>
        )}
      </Box>
      <Divider />
      <List>
        {navItems.map((item) => (
          <ListItem key={item.path} disablePadding>
            <ListItemButton
              component={Link}
              href={item.path}
              selected={router.pathname === item.path}
            >
              {/* Conditionally render icon only for authenticated items with icons */}
              {currentUser && (
                <ListItemIcon>
                  {/* Safe access to icon property */}
                  {(item as AuthenticatedNavItem).icon}
                </ListItemIcon>
              )}
              <ListItemText primary={item.label} />
            </ListItemButton>
          </ListItem>
        ))}

        {currentUser && (
          <>
            <Divider sx={{ my: 1 }} />
            <ListItem disablePadding>
              <ListItemButton
                component={Link}
                href="/profile"
                selected={router.pathname === '/profile'}
              >
                <ListItemIcon>
                  <PersonIcon />
                </ListItemIcon>
                <ListItemText primary="Profile" />
              </ListItemButton>
            </ListItem>
            <ListItem disablePadding>
              <ListItemButton
                component={Link}
                href="/settings"
                onClick={toggleDrawer(false)}
                selected={router.pathname === '/settings'}
              >
                <ListItemIcon>
                  <SettingsIcon />
                </ListItemIcon>
                <ListItemText primary="Settings" />
              </ListItemButton>
            </ListItem>
            <ListItem disablePadding>
              <ListItemButton onClick={handleLogout}>
                <ListItemText primary="Logout" />
              </ListItemButton>
            </ListItem>
          </>
        )}
      </List>
    </Box>
  )

  if (loading) {
    return (
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          height: '100vh',
          bgcolor: 'background.default'
        }}
      >
        <Typography>Loading application...</Typography>
      </Box>
    )
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          bgcolor: 'background.paper',
          color: 'text.primary',
          borderBottom: 1,
          borderColor: 'divider'
        }}
      >
        <AppContainer sx={{ py: 0 }}>
          <Toolbar sx={{ height: 70, px: 0 }}>
            {/* Mobile menu icon */}
            {isMobile && (
              <IconButton
                color="inherit"
                aria-label="open drawer"
                edge="start"
                onClick={toggleDrawer(true)}
                sx={{ mr: 2 }}
              >
                <MenuIcon />
              </IconButton>
            )}

            {/* Logo */}
            <Typography
              variant="h6"
              noWrap
              component={Link}
              href={logoHref}
              sx={{
                mr: 2,
                display: { xs: 'flex' },
                flexGrow: isMobile ? 1 : 0,
                fontWeight: 700,
                color: 'primary.main',
                textDecoration: 'none',
                letterSpacing: '.1rem'
              }}
            >
              Pii.link
            </Typography>

            {/* Desktop navigation */}
            {!isMobile && (
              <Box sx={{ flexGrow: 1, display: 'flex', ml: 4 }}>
                {navItems.map((item) => (
                  <Button
                    key={item.path}
                    component={Link}
                    href={item.path}
                    sx={{
                      color: 'text.primary',
                      display: 'block',
                      borderRadius: 0,
                      px: 2,
                      borderBottom: router.pathname === item.path ? 2 : 0,
                      borderColor: 'primary.main',
                      '&:hover': {
                        backgroundColor: 'action.hover'
                      }
                    }}
                  >
                    {item.label}
                  </Button>
                ))}
              </Box>
            )}

            {/* Admin memos bell (superAdmin only) */}
            {isAdminUser && <AdminMemos />}

            {/* Dark mode toggle */}
            <Tooltip title={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
              <IconButton onClick={toggleTheme} color="inherit" sx={{ ml: 2 }}>
                {mode === 'dark' ? <Brightness7Icon /> : <Brightness4Icon />}
              </IconButton>
            </Tooltip>

            {/* User menu (if authenticated) */}
            {currentUser && (
              <Box sx={{ flexGrow: 0, ml: 2 }}>
                <Tooltip title="Open settings">
                  <IconButton onClick={handleOpenUserMenu} sx={{ p: 0 }}>
                    <Avatar
                      src={currentUser.photoURL || undefined}
                      alt={currentUser.displayName || (currentUser.email || '')}
                    />
                  </IconButton>
                </Tooltip>
                <Menu
                  sx={{ mt: '45px' }}
                  id="menu-appbar"
                  anchorEl={anchorElUser}
                  anchorOrigin={{
                    vertical: 'top',
                    horizontal: 'right'
                  }}
                  keepMounted
                  transformOrigin={{
                    vertical: 'top',
                    horizontal: 'right'
                  }}
                  open={Boolean(anchorElUser)}
                  onClose={handleCloseUserMenu}
                >
                  {isAdminUser && (
                    <MenuItem
                      component={Link}
                      href="/admin/roles"
                      onClick={handleCloseUserMenu}
                    >
                      <Typography textAlign="center">Admin</Typography>
                    </MenuItem>
                  )}
                  <MenuItem
                    component={Link}
                    href="/profile"
                    onClick={handleCloseUserMenu}
                  >
                    <Typography textAlign="center">Profile</Typography>
                  </MenuItem>
                  <MenuItem
                    component={Link}
                    href="/settings"
                    onClick={handleCloseUserMenu}
                  >
                    <Typography textAlign="center">Settings</Typography>
                  </MenuItem>
                  <MenuItem onClick={handleLogout}>
                    <Typography textAlign="center">Logout</Typography>
                  </MenuItem>
                </Menu>
              </Box>
            )}

            {/* Authentication buttons for unauthenticated users */}
            {!currentUser && !isMobile && (
              <Box sx={{ flexGrow: 0, display: 'flex', gap: 1 }}>
                <Button variant="outlined" component={Link} href="/auth/login">
                  Login
                </Button>
                <Button
                  variant="contained"
                  component={Link}
                  href="/auth/register"
                >
                  Register
                </Button>
              </Box>
            )}
          </Toolbar>
        </AppContainer>
      </AppBar>

      {/* Offline indicator */}
      {isOffline && (
        <Alert
          severity="warning"
          icon={<WifiOffIcon />}
          sx={{ borderRadius: 0, py: 0.5, justifyContent: 'center' }}
        >
          You are offline. Time entries will be saved locally and synced when you reconnect.
        </Alert>
      )}

      {/* Mobile drawer */}
      <Drawer anchor="left" open={drawerOpen} onClose={toggleDrawer(false)}>
        {drawerContent}
      </Drawer>

      {/* Main content */}
      <Box
        sx={{
          flexGrow: 1,
          width: '100%',
          overflow: 'auto',
          py: 0,
          bgcolor: 'background.default',
          margin: 0,
          padding: 0
        }}
      >
        <AppContainer>{children}</AppContainer>
      </Box>

      {/* Footer */}
      <Footer />

      {/* Floating Timer Widget (only for authenticated users) */}
      {(currentUser && (tenantEnabled || isSuperAdmin)) && <FloatingTimer user={currentUser} />}

      {(currentUser && (tenantEnabled || isSuperAdmin)) && <FeedbackWidget />}

      {/* Firebase Debugger (only in development) */}
      <DevelopmentFirebaseDebugger />
    </Box>
  )
}
