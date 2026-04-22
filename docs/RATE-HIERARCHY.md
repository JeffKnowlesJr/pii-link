# Rate Hierarchy

This document describes the complete billing rate system — every layer, how they interact, and where each is configured.

---

## Overview: Two Separate Rate Systems

There are two rate systems that operate at different scopes:

1. **Per-timesheet rate** — resolves the hourly rate applied to an individual time entry at save time, snapshotted for historical stability.
2. **Client retainer** — a billing-cycle-level calculation that splits a client's hours into a retainer block (at one rate) and overflow (at another), computed on read from actual timesheets. Shown on the dashboard retainer widget; does not affect individual timesheet `appliedRate` values.

---

## System 1: Per-Timesheet Rate Cascade

Every time entry resolves to a single hourly rate via the `resolveRate()` function in `firebase/services/timesheetService.ts`. The cascade resolves top-to-bottom and stops at the first match.

```
┌─────────────────────────────────────────────────────────────────┐
│  RATE TYPE: TRAVEL                                              │
│  Source: tenant.settings.travelRate                             │
│  Triggers when: rateType === 'travel' on the time entry         │
│  Bypasses all other levels.                                     │
└───────────────────────────┬─────────────────────────────────────┘
                            │ (not travel — standard rateType)
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  LEVEL 1: PROJECT HOURLY RATE                                   │
│  Source: project.hourlyRate                                     │
│  Applies when: project.billingType === 'hourly'                 │
│                AND project.hourlyRate is set (> 0)              │
│  Does NOT apply for billingType 'retainer' or 'fixed'.          │
└───────────────────────────┬─────────────────────────────────────┘
                            │ (no project hourly rate)
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  LEVEL 2: CLIENT HOURLY RATE                                    │
│  Source: client.hourlyRate                                      │
│  Applies when: client.hourlyRate is set (> 0)                   │
│  Overrides the workspace default for all of this client's work. │
└───────────────────────────┬─────────────────────────────────────┘
                            │ (no client hourly rate)
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  LEVEL 3: TENANT (WORKSPACE) DEFAULT RATE                       │
│  Source: tenant.settings.defaultHourlyRate                      │
│  Applies when: defaultHourlyRate is set (> 0)                   │
│  The fallback for all work with no project or client rate.      │
└───────────────────────────┬─────────────────────────────────────┘
                            │ (nothing configured)
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  LEVEL 4: ZERO                                                  │
│  $0.00/hr — no rate has been configured at any level.           │
└─────────────────────────────────────────────────────────────────┘
```

### Rate snapshot at save time

When a time entry is created or edited, the resolved rate is **snapshotted** into the Firestore document:

```
timesheet.appliedRate  — the dollar amount per hour at save time
timesheet.rateSource   — 'project' | 'client' | 'tenant'
timesheet.rateType     — 'standard' | 'travel'
```

This snapshot ensures historical entries remain accurate even if project or client rates change later.

### Rate display rules

- If `appliedRate` is present and **> 0**: use the snapshot.
- If `appliedRate` is `0` or absent: fall back to live `resolveRate()` with current project/client/tenant data. (Entries saved before the tenant-settings bug fix had `appliedRate: 0` incorrectly; they are auto-corrected on display.)

---

## System 2: Client Retainer

Configured on the **Client** document. Applies on top of the per-timesheet cascade for dashboard display only.

### Data fields (`client.retainer`)

| Field | Type | Description |
|---|---|---|
| `isActive` | boolean | Whether the retainer is currently active |
| `hoursPerMonth` | number | Prepaid hours per billing cycle |
| `retainerRate` | number | $/hr for hours within the cap |
| `overflowRate` | number (optional) | $/hr for hours beyond the cap |
| `billingCycleStartDay` | number (1–28) | Day of month the billing cycle resets |

### How the retainer rate works

For each billing cycle, billable timesheets for this client are sorted chronologically and accumulated:

```
Hours 0 → hoursPerMonth:      billed at retainerRate
Hours hoursPerMonth → ∞:      billed at overflowRate
                               (or falls back to client.hourlyRate →
                                tenant.settings.defaultHourlyRate → 0
                                if overflowRate is not set)
```

If an individual entry straddles the boundary, it is split proportionally.

### What the retainer affects

- **Dashboard "Active Retainers" widget** — shows progress bar, hours used/remaining, overflow, revenue breakdown.
- **Individual `appliedRate` snapshots** — NOT affected. Each timesheet's rate is still resolved via the standard per-timesheet cascade above.

---

## Project Billing Types

The project's `billingType` controls how Level 1 of the per-timesheet cascade behaves:

| billingType | Effect on resolveRate |
|---|---|
| `'hourly'` | Level 1 uses `project.hourlyRate` if set |
| `'retainer'` | Level 1 is skipped (returns 0 for the project step); legacy project-level retainer fields (`retainerHours`, `retainerRate`) track prepaid hours manually |
| `'fixed'` | Level 1 is skipped (project is billed as a flat amount, not per hour) |

---

## Where Rates Are Configured

| Rate | Location | Field |
|---|---|---|
| Workspace default hourly rate | Settings → Billing Rates | `tenant.settings.defaultHourlyRate` |
| Travel rate | Settings → Billing Rates | `tenant.settings.travelRate` |
| Client hourly rate | Clients → Edit Client → Basic Information | `client.hourlyRate` |
| Client retainer | Clients → Edit Client → Retainer section | `client.retainer.*` |
| Project hourly rate | Projects → Edit Project → Billing (hourly type only) | `project.hourlyRate` |
| Project retainer (legacy) | Projects → Edit Project → Billing (retainer type) | `project.retainerRate`, `project.retainerHours` |

---

## Code References

| Concern | File |
|---|---|
| `resolveRate()` implementation | `firebase/services/timesheetService.ts` |
| `calculateTimesheetRate()` (snapshot-aware read) | `firebase/services/timesheetService.ts` |
| `calculateTimesheetRevenue()` | `firebase/services/timesheetService.ts` |
| Retainer billing period calculation | `utils/retainerUtils.ts` — `getRetainerBillingPeriod()` |
| Retainer usage computation | `utils/retainerUtils.ts` — `computeRetainerUsage()` |
| Dashboard retainer widget | `components/clients/ClientRetainerCard.tsx` |
| Timesheets list rate display | `pages/timesheets/index.tsx` — `timesheets` useMemo |

---

## Quick Reference: Rate Priority (highest → lowest)

1. Travel rate ← `rateType === 'travel'` only
2. Project hourly rate ← `billingType === 'hourly'` projects only
3. Client hourly rate
4. Workspace default rate
5. $0.00

Client retainer is a **billing-cycle overlay** on top of this cascade, not a step within it.
