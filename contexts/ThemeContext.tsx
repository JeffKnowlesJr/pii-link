import React, { createContext, useContext, useState, useMemo, ReactNode, useCallback } from 'react';
import { createTheme, Theme } from '@mui/material/styles';

export type ThemeMode = 'light' | 'dark';

interface ThemeContextType {
  mode: ThemeMode;
  toggleTheme: () => void;
  setMode: (mode: ThemeMode) => void;
  theme: Theme;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const STORAGE_KEY = 'pii-theme-mode';

function buildTheme(mode: ThemeMode): Theme {
  const isDark = mode === 'dark';
  return createTheme({
    palette: {
      mode,
      // Dark mode:  deep navy + bright cyan-teal  (#2dd4bf on #0b1121)
      // Light mode: warm cream/beige + deep teal  (#0d9488 on #f5f1eb)
      // Shared teal hue ties both modes together; temperature inverts (cool ↔ warm).
      primary: { main: isDark ? '#2dd4bf' : '#0d9488' },
      secondary: { main: '#19857b' },
      error: { main: isDark ? '#ef5350' : '#d32f2f' },
      success: { main: isDark ? '#66bb6a' : '#388e3c' },
      warning: { main: isDark ? '#ffa726' : '#f57c00' },
      info: { main: isDark ? '#29b6f6' : '#0288d1' },
      background: isDark
        ? { default: '#0b1121', paper: '#111a2e' }
        : { default: '#f5f1eb', paper: '#fdfbf7' },
      ...(isDark
        ? { text: { primary: '#e2e8f0', secondary: '#94a3b8' } }
        : { text: { primary: '#1c1917', secondary: '#78716c' } }),
      divider: isDark ? '#1e3048' : 'rgba(120,113,108,0.2)',
    },
    components: {
      MuiCard: {
        defaultProps: { elevation: 0 },
      },
      MuiPaper: {
        styleOverrides: {
          root: isDark
            ? { backgroundImage: 'none' }
            : {},
        },
      },
    },
  });
}

function getInitialMode(): ThemeMode {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem(STORAGE_KEY) as ThemeMode | null;
    if (stored === 'light' || stored === 'dark') return stored;
  }
  return 'light';
}

export function ThemeContextProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(getInitialMode);

  const theme = useMemo(() => buildTheme(mode), [mode]);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, next);
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setMode(mode === 'light' ? 'dark' : 'light');
  }, [mode, setMode]);

  return (
    <ThemeContext.Provider value={{ mode, toggleTheme, setMode, theme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemeMode() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useThemeMode must be used within ThemeContextProvider');
  return ctx;
}
