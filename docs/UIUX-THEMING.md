# UI/UX and Theming Guide

**Last Updated:** March 10, 2026

---

## Component Library: Material UI (MUI) v7

| Package | Version | Purpose |
|---------|---------|---------|
| `@mui/material` | 7.3.6 | Core components (Button, Card, TextField, DataGrid, etc.) |
| `@mui/icons-material` | 7.3.6 | Icon set |
| `@mui/x-data-grid` | 8.22.1 | Advanced data tables (used in timesheets, invoices, expenses) |
| `@mui/x-date-pickers` | 8.22.1 | Date/time pickers |
| `@emotion/react` | 11.14.0 | CSS-in-JS runtime (MUI's styling engine) |
| `@emotion/styled` | 11.14.1 | Styled component API |
| `@fontsource/roboto` | 5.2.9 | Self-hosted Roboto font (installed, not yet imported — see Known Issues #24) |
| `notistack` | 3.0.2 | Snackbar/toast notifications |

### Why MUI?

MUI was selected for Pii.link because:

- **Comprehensive component set** — 100+ pre-built, accessible components covering forms, tables, navigation, dialogs, and data display. Pii.link uses nearly all of them.
- **Theming system** — built-in dark mode support, palette customisation, component overrides, and design tokens.
- **DataGrid and DatePickers** — `@mui/x-data-grid` and `@mui/x-date-pickers` provide production-grade table pagination/sorting and date input without third-party packages.
- **Ecosystem maturity** — large community, well-documented API, TypeScript-first, active maintenance.

### Should we migrate away?

**No, not now.** The migration cost would be enormous — MUI is used across every page, 9 reusable common components, the entire theme system, DataGrid, and DatePickers. For Pii.link's current scale (small private beta, static export SPA), MUI v7 is more than adequate.

**Alternatives worth watching for future projects:**

| Library | Strength | Trade-off |
|---------|----------|-----------|
| Shadcn/UI + Tailwind | 2026 trend leader; copy-paste components, zero runtime, full code ownership | Expensive to migrate to; no DataGrid equivalent |
| Radix UI (headless) | Maximum design control, AAA accessibility | Requires building all visual styles from scratch |
| Mantine | Lighter (~60KB), good DX, built-in hooks | Smaller ecosystem than MUI |
| Ant Design | Enterprise dashboards, extensive components | Heavier bundle (150-300KB), opinionated design |

**When to reconsider:** Only if starting a new project, or if MUI bundle size becomes a measurable performance bottleneck.

---

## Theme Architecture

### Provider Stack

Theme is managed by `contexts/ThemeContext.tsx` and wired into the app in `pages/_app.tsx`:

```
ErrorBoundary
  └─ ThemeContextProvider (manages mode, builds MUI theme)
       └─ ThemeProvider (MUI — receives theme object)
            └─ CssBaseline (CSS reset)
                 └─ SnackbarProvider (notistack)
                      └─ QueryClientProvider (TanStack Query)
                           └─ AuthProvider
                                └─ TimeTrackingProvider
                                     └─ Layout (MainLayout or MinimalHeader/Footer)
```

### ThemeContext API

```typescript
useThemeMode() → {
  mode: 'light' | 'dark',    // current mode
  toggleTheme: () => void,    // switch between light/dark
  setMode: (mode) => void,    // set explicitly
  theme: Theme                // MUI theme object
}
```

**Persistence:** Mode is saved to `localStorage` under key `pii-theme-mode`. On load, `getInitialMode()` reads from localStorage; defaults to `'light'` on first visit. The Settings page also saves mode to Firestore tenant settings, but on login the Firestore value is not synced back to ThemeContext (documented as a known UX gap in issue tracking).

### Color Palettes

#### Dark Mode

| Token | Value | Usage |
|-------|-------|-------|
| `primary.main` | `#2dd4bf` | Teal — buttons, links, active states |
| `secondary.main` | `#19857b` | Darker teal — secondary actions |
| `background.default` | `#0b1121` | Page background |
| `background.paper` | `#111a2e` | Cards, dialogs, elevated surfaces |
| `text.primary` | `#e2e8f0` | Body text |
| `text.secondary` | `#94a3b8` | Muted text, labels |
| `divider` | `#1e3048` | Borders, dividers |

#### Light Mode

| Token | Value | Usage |
|-------|-------|-------|
| `primary.main` | `#556cd6` | Indigo — buttons, links, active states |
| `secondary.main` | `#19857b` | Teal — secondary actions |
| `background.default` | `#fafafa` | Page background |
| `background.paper` | `#ffffff` | Cards, dialogs, elevated surfaces |
| `text.primary` | MUI default | Body text |
| `text.secondary` | MUI default | Muted text, labels |

### Component Overrides

Applied globally in `ThemeContext.tsx`:

| Component | Override | Reason |
|-----------|----------|--------|
| `MuiCard` | `elevation: 0` | Flat card aesthetic |
| `MuiPaper` | `backgroundImage: 'none'` (dark mode) | Removes MUI's default gradient overlay in dark mode |

---

## Dark Mode Rules

Follow these rules when writing new components or modifying existing ones:

### Do

- Use **MUI theme tokens** for all colors: `'background.paper'`, `'text.primary'`, `'action.hover'`, `'divider'`, etc.
- Use **mode-conditional values** when tokens alone aren't enough:
  ```typescript
  backgroundColor: theme.palette.mode === 'dark' ? theme.palette.grey[900] : theme.palette.grey[50]
  ```
- Use **`sx` prop** with theme-aware shorthand: `sx={{ bgcolor: 'background.default', color: 'text.secondary' }}`
- Use **`theme.palette.action.hover`** for interactive element hover states
- Test both modes visually after making styling changes

### Don't

- Never hardcode hex colors in component `sx` or `style` props (e.g. `backgroundColor: '#f5f5f5'`)
- Never use `color: 'white'` or `color: 'black'` — use `'text.primary'` / `'text.secondary'`
- Never set `backgroundColor: 'white'` — use `'background.paper'`
- Never use `rgba(0,0,0,...)` for hover/focus states — use `'action.hover'`, `'action.selected'`, `'action.focus'`
- Never add inline `style={{ color: '...' }}` — use MUI's `sx` prop instead

### Acceptable Exceptions

| Context | Why it's OK |
|---------|-------------|
| PDF export (`InvoicePDF.tsx`) | PDFs are always rendered on white; no dark mode needed |
| Recharts fill colors | Library doesn't consume MUI theme |
| `_document.tsx` theme-color meta | Static HTML; can't read runtime theme at build time |

---

## Reusable Components

Located in `components/common/`:

| Component | File | Purpose |
|-----------|------|---------|
| **AppContainer** | `AppContainer.tsx` | Full-width page wrapper with responsive padding (`px: {xs:2, sm:3, md:4, lg:5}`, `py: 4`). No `maxWidth` cap — content fills the viewport. See [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md). |
| **DataTable** | `DataTable.tsx` | Generic table with column definitions, pagination, loading skeleton, row click handler, and empty state |
| **ErrorBoundary** | `ErrorBoundary.tsx` | React error boundary with Sentry reporting and retry button fallback UI |
| **FirebaseDebugger** | `FirebaseDebugger.tsx` | Dev-only debug panel for Firestore diagnostics and cache clearing |
| **InfoCard** | `InfoCard.tsx` | Card with title, description, icon, and optional navigation link; theme-aware hover |
| **MetricTooltip** | `MetricTooltip.tsx` | Label + info icon; hover shows plain-English metric explanation with optional "learn more" text |
| **PageHeader** | `PageHeader.tsx` | Page header with breadcrumbs, title, optional create button and actions slot |
| **PageLayout** | `PageLayout.tsx` | Page wrapper with title, subtitle, and optional action slot |
| **StatusBadge** | `StatusBadge.tsx` | MUI Chip for status display (project/invoice/expense); maps status strings to semantic colors |

### Layout Components

| Component | File | Purpose |
|-----------|------|---------|
| **MainLayout** | `layout/MainLayout.tsx` | Full app chrome: AppBar with dark mode toggle, navigation drawer, footer, `FloatingTimer`, offline indicator banner |
| **MinimalHeader** | `layout/MinimalHeader.tsx` | Lightweight header for auth pages (login, register, landing) |
| **MinimalFooter** | `layout/MinimalFooter.tsx` | Lightweight footer for auth pages |

### When to create a new common component

Create a new `components/common/` component when:
- The same UI pattern appears in 3+ pages
- The pattern involves non-trivial logic (not just styling)
- The component needs theme-aware styling that would be error-prone to duplicate

---

## Typography

**Font:** Roboto (via `@fontsource/roboto` — imported in `pages/_app.tsx` weights 300/400/500/700)  
**Hosting:** Self-hosted; no Google Fonts CDN request  
**Scale:** MUI's default typography scale (`h1`–`h6`, `subtitle1/2`, `body1/2`, `caption`, `overline`)  
**Customisation:** None beyond MUI defaults

---

## Styling Approach

- **Primary:** MUI `sx` prop for component-level styles
- **Emotion `styled()`:** Used sparingly for complex components
- **Global CSS:** Minimal (`styles/globals.css`) — basic resets only; everything else comes from MUI's `CssBaseline` and theme
- **Inline `style` prop:** Avoided; use `sx` instead. Exception: PDF rendering components where MUI isn't available.
- **CSS variables:** Not used directly; MUI handles all tokens via its theme object
- **Tailwind:** Not used

---

---

## Layout System

Layout conventions (full-width model, grid patterns, card/table rules, spacing scale, typography hierarchy, form layout, component inventory) are documented in **[DESIGN-SYSTEM.md](DESIGN-SYSTEM.md)**.

Key rule: `AppContainer` is the single layout wrapper used by `MainLayout`. It provides full-width content (no `maxWidth` cap) with responsive horizontal padding. Never add a second `Container` or `Box maxWidth` inside a page that is already inside `MainLayout`.

---

## Related Documentation

| Document | What it covers |
|----------|---------------|
| [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) | Layout model, grid system, card/table conventions, spacing, typography, component inventory |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System architecture and data model |
| [AUTHENTICATION.md](AUTHENTICATION.md) | Auth flows, roles, and Firestore role documents |
| [RATE-HIERARCHY.md](RATE-HIERARCHY.md) | Hourly rate resolution for timesheets and billing |
