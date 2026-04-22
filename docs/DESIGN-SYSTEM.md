# Pii.link Design System

**Last Updated:** December 22, 2025  
**Component Library:** MUI v7  
**See also:** [UIUX-THEMING.md](UIUX-THEMING.md) for color tokens, dark mode rules, and typography details.

---

## 1. Layout Model

Pii.link uses a **full-width, padding-only** layout model. There are no `maxWidth` caps on page content. Content fills the available viewport width after the padding scale is applied.

### Why No maxWidth?

This is a data-dense SaaS dashboard. Capping content at `xl` (1536px) wastes hundreds of pixels on standard 1920px displays and goes against the conventions established by Vercel, Linear, Stripe, and Datadog — all of which let their dashboard content breathe horizontally. Narrowing content for the sake of "readability" makes sense for reading long-form prose; it makes no sense for tables and metric cards.

### The AppContainer

`components/common/AppContainer.tsx` is the single layout wrapper used by `MainLayout`. It applies only responsive horizontal padding and uniform vertical padding — nothing else.

```
Horizontal padding scale:
  xs (< 600px):  px: 2  →  16px
  sm (≥ 600px):  px: 3  →  24px
  md (≥ 900px):  px: 4  →  32px
  lg (≥ 1200px): px: 5  →  40px

Vertical padding: py: 4  →  32px (top and bottom)
```

**Rules:**
- Never add a second `Container` or `Box maxWidth` inside a page that is already inside `MainLayout`. `AppContainer` provides all the spacing you need.
- Never add `py` to the page's root element — `AppContainer` already provides it.
- Auth pages (`/auth/login`, `/auth/register`) and the landing page (`/`) use `MinimalHeader`, not `MainLayout`. They manage their own layout independently.

### Layout Tiers

| Tier | When to use | Implementation |
|------|------------|----------------|
| **Full-width** | All data pages: dashboard, timesheets, reports, clients, projects, expenses, invoices, admin | `PageLayout` or plain `Box` inside `MainLayout`. No extra containers. |
| **Document** | Printable single-document views: invoice detail | `Container maxWidth="md"` is acceptable. A printed A4/letter document has a natural max width. |
| **Form constraint** | Individual form fields that look bad when stretched to 1600px | Apply `maxWidth` only to the field itself (`sx={{ maxWidth: 400 }}`), not to the page or card. |

---

## 2. Grid System

Use MUI `Box` with CSS Grid or Flexbox for all layouts. Do not use the legacy MUI `Grid` component (`<Grid item xs={6}>`).

### Metric Card Rows (Dashboard-style)

```tsx
<Box sx={{
  display: 'grid',
  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(4, 1fr)' },
  gap: 3
}}>
  <Card>...</Card>
  <Card>...</Card>
  <Card>...</Card>
  <Card>...</Card>
</Box>
```

Standard column counts:
- **4 columns** — metric summary cards (revenue, hours, rate, utilization)
- **2 columns** — settings cards, split content areas
- **1 column** — mobile, narrow detail cards, single-item display

### Gap Scale

| Gap value | px | When to use |
|-----------|-----|-------------|
| `gap: 2` | 16px | Tight lists, chip groups, icon+label pairs |
| `gap: 3` | 24px | Card grids, form field groups |
| `gap: 4` | 32px | Section separations |

---

## 3. Card Conventions

Cards are the primary content unit. They always use `elevation={0}` (set globally in `ThemeContext`) with a `1px border` instead.

### Card Structure

```tsx
<Card sx={{ border: 1, borderColor: 'divider' }}>
  <CardContent sx={{ p: 3 }}>
    <Typography variant="h6" gutterBottom>Card Title</Typography>
    {/* card body */}
  </CardContent>
</Card>
```

### Metric Cards (KPI cards)

Metric cards display a single number with supporting context. Use the following structure:

```tsx
<Card>
  <CardContent sx={{ p: 3 }}>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
      <Icon sx={{ color: 'text.secondary', fontSize: 20 }} />
      <Typography variant="overline" color="text.secondary" fontWeight="medium">
        LABEL
      </Typography>
    </Box>
    <Typography variant="h4" fontWeight="bold" color="primary.main">
      {value}
    </Typography>
    <Typography variant="caption" color="text.secondary">
      Supporting context
    </Typography>
  </CardContent>
</Card>
```

### Card Rules

- Never hardcode card `width` or `height`. Cards grow to fill their grid column.
- Use `p: 3` (24px) inside `CardContent`. Avoid `p: 2` (looks cramped) or `p: 4` (too much).
- Card titles use `variant="h6"`. Do not use `h4` or `h5` inside a card.
- Put actions (Edit, View, Delete) in the card footer or as an icon button in the card header, not inside the card body.

---

## 4. Table Conventions

Tables fill 100% of available width. Never constrain a table with a `maxWidth`.

### Standard Table Pattern

```tsx
<Paper sx={{ border: 1, borderColor: 'divider', overflow: 'hidden' }}>
  <TableContainer>
    <Table sx={{ minWidth: 650 }}>
      <TableHead>
        <TableRow>
          <TableCell>Column</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        <TableRow hover sx={{ cursor: 'pointer' }}>
          <TableCell>...</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </TableContainer>
  <TablePagination ... />
</Paper>
```

### Table Rules

- Use `hover` on `TableRow` for clickable rows.
- Use `TablePagination` for lists with more than 25 items.
- Action columns (Edit/Delete/View icons) go in the **last** column, right-aligned.
- Use `TableCell sx={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}` for description or free-text columns that would otherwise stretch the row.
- Use `sx={{ minWidth: 120 }}` on columns with numbers or dates that should not line-break.
- Never use horizontal scroll on desktop — hide less-important columns at small breakpoints instead.

### DataTable Component

For standard CRUD listings (Clients, Projects, etc.), use `components/common/DataTable.tsx` instead of rolling a new table. It includes pagination, loading skeleton, empty state, and column definitions.

### Full-page lists vs embedded tables

**Default behavior:** `DataTable` is content-driven in height — it grows with its rows and the page scrolls through `MainLayout`. Do **not** set a `maxHeight` on `TableContainer` for primary app routes (Clients, Projects, Expenses, Invoices, Timesheets).

**Anti-pattern to avoid:**

```
❌ short internal scrollbar (~440px)
❌ large empty area below the table card
```

This happens when a fixed `maxHeight` is applied to `TableContainer` inside a full-page layout. The table clips itself while the main viewport has unused space below it.

**Correct pattern for full-page lists:**

```tsx
// No maxHeight — table fills content height, page scrolls
<DataTable data={rows} columns={cols} />
```

**Optional override for embedded tables** (modals, split panels, drawers):

```tsx
// Constrain height and enable internal scroll only when the table lives
// inside a bounded container — NOT on a full-page route.
<DataTable
  data={rows}
  columns={cols}
  tableContainerSx={{ maxHeight: 360 }}
/>
```

---

## 5. Spacing Scale

MUI spacing is `8px × n`. Stick to the following values:

| Token | px | Common uses |
|-------|-----|------------|
| `1` | 8px | Icon padding, tight inline gaps |
| `2` | 16px | Field margin, chip gap, section padding |
| `3` | 24px | Card padding, grid gap, section spacing |
| `4` | 32px | Page vertical padding (`AppContainer`), major section gaps |
| `5` | 40px | Large screen page horizontal padding |
| `6` | 48px | Hero / landing sections |

**`mb: 3` before a new section, `mb: 4` to separate major page sections.**

---

## 6. Page Header Conventions

Use `PageLayout` from `components/common/PageLayout.tsx` for all authenticated pages. It provides:
- `h4` page title
- Optional subtitle in `body1` / `text.secondary`
- Optional right-side action slot (for "Add" buttons, export, etc.)
- `mb: 4` below the header before content

```tsx
<PageLayout
  title="Time Tracking Reports"
  subtitle="Analyze your time data and export to CSV"
  action={<Button variant="contained">Export</Button>}
>
  {/* page content */}
</PageLayout>
```

**Do not duplicate page headers.** If using `PageLayout`, do not also add a `Typography variant="h4"` inside your page content.

---

## 7. Typography Hierarchy

| Variant | Where used |
|---------|-----------|
| `h4` | Page title (via `PageLayout`) |
| `h5` | Major section headings within a page |
| `h6` | Card titles |
| `subtitle1` | Sub-section headings within cards |
| `subtitle2` | Labels above form groups or table sections |
| `body1` | Page subtitle, primary descriptive text |
| `body2` | Card descriptions, helper text |
| `caption` | Supporting context under a metric, timestamps, fine print |
| `overline` | Metric card labels (all-caps, small) |

Full color/font documentation: [UIUX-THEMING.md](UIUX-THEMING.md).

---

## 8. Form Layout Rules

Forms exist within full-width page frames. Constrain form content only when it genuinely becomes illegible at wide widths.

### When it is OK to constrain a form element

- A single `Select` dropdown that looks odd at 1000px wide: apply `sx={{ maxWidth: 400 }}` to the `FormControl`, not to the page or card.
- A password field or short numeric input: `sx={{ maxWidth: 300 }}` on the input itself.
- Never constrain the `Card` that wraps the form.

### Two-column Form Layout

For settings-style pages with multiple cards, use a CSS Grid two-column layout at `md` and above:

```tsx
<Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3 }}>
  <Card>...</Card>
  <Card>...</Card>
  <Card>...</Card>
  <Card>...</Card>
</Box>
```

Cards that must span full width (e.g., long billing info cards) go outside the grid.

---

## 9. Page Patterns Reference

| Page | Layout approach |
|------|----------------|
| Dashboard (`/dashboard`) | `PageLayout` → 4-col metric grid → charts |
| Timesheets (`/timesheets`) | `PageLayout` → filter bar → `DataTable` |
| Reports (`/timesheets/reports`) | `PageLayout` → filter bar → summary cards → tab panels |
| Clients (`/clients`) | `PageLayout` → search bar → `DataTable` |
| Projects (`/projects`) | `PageLayout` → search bar → `DataTable` |
| Expenses (`/expenses`) | `PageLayout` → filter bar → `DataTable` |
| Invoices (`/invoices`) | `PageLayout` → search bar → `DataTable` |
| Settings (`/settings`) | `PageLayout` → 2-col card grid |
| Profile (`/profile`) | `PageLayout` → single-column cards |
| Admin/Roles (`/admin/roles`) | `PageLayout` → tables |
| Invoice detail (`/invoices/[id]`) | `Container maxWidth="md"` — printable document |
| Auth pages | `MinimalHeader` — independent layout, centered card at max 450px |

---

## 10. Component Inventory

Located in `components/common/`:

| Component | File | Purpose |
|-----------|------|---------|
| **AppContainer** | `AppContainer.tsx` | Full-width page wrapper with responsive padding. Used once in `MainLayout`. Never nest a second one. |
| **DataTable** | `DataTable.tsx` | Generic CRUD table with pagination, skeleton, empty state, and column definitions. Use for all list pages. |
| **ErrorBoundary** | `ErrorBoundary.tsx` | React error boundary with fallback UI and retry button. |
| **FirebaseDebugger** | `FirebaseDebugger.tsx` | Dev-only Firestore diagnostic panel. |
| **InfoCard** | `InfoCard.tsx` | Hoverable card with icon, title, description, and optional nav link. |
| **MetricTooltip** | `MetricTooltip.tsx` | Info icon with hover tooltip explaining a metric in plain English. |
| **PageHeader** | `PageHeader.tsx` | Breadcrumbs + title + optional Create button. |
| **PageLayout** | `PageLayout.tsx` | Standard page wrapper: h4 title, subtitle, action slot, `mb: 4` below header. Use on every authenticated page. |
| **StatusBadge** | `StatusBadge.tsx` | MUI Chip for status display (project/invoice/expense status → semantic color). |

Layout components in `components/layout/`:

| Component | File | Purpose |
|-----------|------|---------|
| **MainLayout** | `MainLayout.tsx` | App chrome: AppBar, mobile drawer, Footer, FloatingTimer, offline banner. Wraps all authenticated pages. |
| **MinimalHeader** | `MinimalHeader.tsx` | Lightweight header for auth/landing pages. |
| **MinimalFooter** | `MinimalFooter.tsx` | Lightweight footer for auth/landing pages. |

---

## 11. Dark Mode

All color values must come from the MUI theme palette. Never hardcode hex values in `sx` props.

Full rules: [UIUX-THEMING.md → Dark Mode Rules](UIUX-THEMING.md#dark-mode-rules).

Quick reference:
- `bgcolor: 'background.default'` — page background
- `bgcolor: 'background.paper'` — cards, dialogs, elevated surfaces
- `color: 'text.primary'` — body text
- `color: 'text.secondary'` — muted labels, captions
- `borderColor: 'divider'` — card borders, separators

---

## 12. Don'ts

- **Don't** add a `Container` or `Box maxWidth` inside a page that is already in `MainLayout`. The outer `AppContainer` provides all width management.
- **Don't** set `px` or `py` on the root page element — `AppContainer` already provides `py: 4` and responsive `px`.
- **Don't** hardcode colors in `sx` props — always use theme tokens.
- **Don't** use `<Grid item xs={...}>` (legacy MUI Grid v1 API) — use `Box` with CSS Grid instead.
- **Don't** use `elevation > 0` on cards — the global theme override sets `elevation: 0`. Add a `border: 1, borderColor: 'divider'` if you need visual separation.
- **Don't** use `Typography variant="h1"` through `"h3"` inside the app — these are reserved for the landing page. The hierarchy starts at `h4` for page titles inside the authenticated shell.
