import { AppCacheProvider } from '@mui/material-nextjs/v13-pagesRouter';
import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';
import { useEffect } from 'react';
import * as Sentry from '@sentry/react';
import MainLayout from '../components/layout/MainLayout';
import MinimalHeader from '../components/layout/MinimalHeader';
import MinimalFooter from '../components/layout/MinimalFooter';
import { AuthProvider } from '../contexts/AuthContext';
import { TimeTrackingProvider } from '../contexts/TimeTrackingContext';
import { ThemeContextProvider, useThemeMode } from '../contexts/ThemeContext';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { useAnalytics } from '../hooks/useAnalytics';
import '../styles/globals.css';
import '@fontsource/roboto/300.css';
import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/roboto/700.css';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { Box } from '@mui/material';
import { SnackbarProvider } from 'notistack';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Sentry is opt-in: only initialises when NEXT_PUBLIC_SENTRY_DSN is set.
// The app functions normally without it.
if (typeof window !== 'undefined' && process.env.NEXT_PUBLIC_SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    environment: process.env.NODE_ENV,
    tracesSampleRate: 0.2,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
  });
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ThemedApp({ Component, pageProps }: AppProps) {
  const router = useRouter();
  const { theme } = useThemeMode();
  const { logPageView } = useAnalytics();
  const noLayoutRoutes = ['/auth/login', '/auth/register', '/'];
  const shouldUseMainLayout = !noLayoutRoutes.includes(router.pathname);

  // Log a page view on each client-side route change
  useEffect(() => {
    logPageView(router.asPath);
  }, [router.asPath, logPageView]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <SnackbarProvider
        maxSnack={3}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        autoHideDuration={5000}
      >
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <TimeTrackingProvider>
              {shouldUseMainLayout ? (
                <MainLayout>
                  <Component {...pageProps} />
                </MainLayout>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
                  <MinimalHeader />
                  <Box component="main" sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
                    <Component {...pageProps} />
                  </Box>
                  <MinimalFooter />
                </Box>
              )}
            </TimeTrackingProvider>
          </AuthProvider>
        </QueryClientProvider>
      </SnackbarProvider>
    </ThemeProvider>
  );
}

function MyApp(props: AppProps) {
  return (
    <AppCacheProvider {...props}>
      <ErrorBoundary>
        <ThemeContextProvider>
          <ThemedApp {...props} />
        </ThemeContextProvider>
      </ErrorBoundary>
    </AppCacheProvider>
  );
}

export default MyApp;
