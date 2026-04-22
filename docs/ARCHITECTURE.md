# Pii.link Architecture Documentation

**Last Updated:** February 5, 2026  
**Version:** 1.0  
**Status:** Production Architecture

---

## Table of Contents

1. [Overview](#overview)
2. [Architecture Decision](#architecture-decision)
3. [Data Storage Pattern](#data-storage-pattern)
4. [Multi-Tenant Implementation](#multi-tenant-implementation)
5. [Security Model](#security-model)
6. [Service Layer](#service-layer)
7. [Frontend Architecture](#frontend-architecture)
8. [Cloud Functions](#cloud-functions)
9. [Authentication & Authorization](#authentication--authorization)
10. [Data Flow](#data-flow)
11. [Scalability Considerations](#scalability-considerations)

---

## Overview

Pii.link is a freelancer business management application built on Next.js and Firebase. The application uses a **multi-tenant architecture** where each user operates as their own tenant, with data isolated in tenant-scoped Firestore subcollections.

### Technology Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Frontend | Next.js (Pages Router) | 15.1.3 |
| UI Framework | Material UI (MUI) | v7 |
| Backend | Firebase | - |
| Database | Cloud Firestore | - |
| Storage | Cloud Storage | - |
| Functions | Optional (not required for static hosting) | — |
| Authentication | Firebase Auth | - |
| Hosting | Firebase Hosting | - |

---

## Architecture Decision

### Chosen Pattern: Multi-Tenant (Single-User Tenant Model)

**Decision Date:** Prior to December 2025  
**Status:** ✅ Implemented and Active

### Rationale

We chose a multi-tenant architecture with a single-user tenant model for the following reasons:

1. **Data Isolation:** Each user's data is physically separated in Firestore subcollections
2. **Scalability:** Easier to scale to true multi-user tenants in the future
3. **Security:** Clear data boundaries at the collection level
4. **Organization:** Logical grouping of related data under tenant context
5. **Future-Proofing:** Can evolve to support team/organization tenants

### Pattern: Tenant ID = User ID

In our implementation:
- Each Firebase Auth user automatically gets a tenant
- `tenantId` = `userId` (Firebase Auth UID)
- This is a **single-user tenant** model
- Future evolution: Support multiple users per tenant

---

## Data Storage Pattern

### Current Structure (Multi-Tenant)

```
/tenants/{tenantId}/
  ├── clients/{clientId}
  │   ├── userId: string
  │   ├── name: string
  │   ├── email: string
  │   ├── phone: string
  │   ├── isActive: boolean
  │   ├── viewerUids: string[]
  │   ├── createdAt: Timestamp
  │   └── updatedAt: Timestamp
  │
  ├── projects/{projectId}
  │   ├── userId: string
  │   ├── clientId: string
  │   ├── name: string
  │   ├── status: 'Active' | 'Completed' | 'Archived'
  │   ├── billingType: 'hourly' | 'retainer' | 'fixed'
  │   ├── hourlyRate: number
  │   ├── createdAt: Timestamp
  │   └── updatedAt: Timestamp
  │
  ├── timesheets/{timesheetId}
  │   ├── userId: string
  │   ├── clientId: string
  │   ├── projectId: string
  │   ├── date: Timestamp
  │   ├── hours: number
  │   ├── description: string
  │   ├── billable: boolean
  │   ├── createdAt: Timestamp
  │   └── updatedAt: Timestamp
  │
  ├── expenses/{expenseId}
  │   ├── userId: string
  │   ├── clientId: string
  │   ├── projectId: string
  │   ├── date: Timestamp
  │   ├── amount: number
  │   ├── category: string
  │   ├── receiptUrl: string
  │   ├── createdAt: Timestamp
  │   └── updatedAt: Timestamp
  │
  └── activeTimers/{userId}   (one doc per user; cross-device sync)
      ├── startTime: Timestamp | null
      ├── description: string
      ├── projectId: string
      ├── clientId: string
      ├── segments: [{ start: Timestamp, end?: Timestamp }]
      ├── isActive: boolean
      └── updatedAt: Timestamp

/tenants/{tenantId}
  ├── id: string (= userId)
  ├── name: string
  ├── ownerId: string (= userId)
  ├── status: 'active' | 'inactive' | 'suspended'
  ├── settings: object
  ├── createdAt: Timestamp
  └── updatedAt: Timestamp

/users/{userId}
  ├── uid: string
  ├── email: string
  ├── displayName: string
  ├── createdAt: Timestamp
  └── updatedAt: Timestamp

/userRoles/{userId}
  ├── systemRole: 'superAdmin' | 'viewer' | 'noAccess' | null
  ├── tenantEnabled: boolean
  ├── clientViewerOf: string[]
  └── updatedAt: Timestamp
```

### Legacy Structure (Backward Compatibility)

The Firestore security rules also support legacy root collections for backward compatibility:

```
/clients/{clientId}
/projects/{projectId}
/timesheets/{timesheetId}
/expenses/{expenseId}
/invoices/{invoiceId}
/documents/{documentId}
```

**Note:** All new data is written to tenant-scoped collections. Legacy paths are supported in rules but not used by the application.

**Migrating legacy data:** If you still have root-level `clients` / `projects` / etc., migrate them into `tenants/{userId}/...` using a one-off Admin SDK script (dry-run first, then apply). Requires Application Default Credentials or a service account. Set `FIREBASE_PROJECT_ID` (or `GOOGLE_CLOUD_PROJECT` / `GCLOUD_PROJECT`) to your Firebase project.

---

## Multi-Tenant Implementation

### Tenant Service

**File:** `firebase/services/tenantService.ts`

The tenant service provides the core multi-tenant functionality:

```typescript
// Get or create tenant for a user
export const getOrCreateTenant = async (user: User): Promise<Tenant> => {
  // Try to get existing tenant
  const tenantDoc = await getDoc(doc(db, 'tenants', user.uid));
  
  if (tenantDoc.exists()) {
    return { id: tenantDoc.id, ...tenantDoc.data() };
  }
  
  // Create new tenant if it doesn't exist
  const newTenant = {
    name: user.displayName || user.email?.split('@')[0] || 'My Business',
    ownerId: user.uid,
    status: 'active',
    settings: { /* default settings */ },
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now()
  };
  
  // Use setDoc with user.uid as document ID
  const docRef = doc(db, 'tenants', user.uid);
  await setDoc(docRef, newTenant);
  return { id: user.uid, ...newTenant };
};
```

### Key Functions

1. **`getOrCreateTenant(user)`** - Get or create tenant for user
2. **`getTenantCollection(tenantId, collectionName)`** - Get collection reference
3. **`getTenantDocument(tenantId, collectionName, documentId)`** - Get document reference
4. **`validateTenantAccess(tenantId, user)`** - Validate user has access to tenant

### Usage Pattern

All service functions follow this pattern:

```typescript
export const addClient = async (clientData, user) => {
  // 1. Get or create tenant
  const tenant = await getOrCreateTenant(user);
  
  // 2. Get tenant-scoped collection
  const clientsCollection = getTenantCollection(tenant.id!, 'clients');
  
  // 3. Perform operation
  const newClient = {
    ...clientData,
    userId: user.uid,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now()
  };
  
  const docRef = await addDoc(clientsCollection, newClient);
  return docRef.id;
};
```

---

## Security Model

### Firestore Security Rules

**File:** `firestore.rules` (224 lines)

#### Default Deny

```javascript
match /{document=**} {
  allow read, write: if false;
}
```

#### Tenant-Scoped Collections

```javascript
match /tenants/{tenantId}/clients/{clientId} {
  // Allow listing for authenticated users
  allow list: if request.auth != null;
  
  // Owners can create/update/delete
  allow create: if request.auth != null 
    && request.resource.data.userId == request.auth.uid;
  allow update, delete: if request.auth != null 
    && resource.data.userId == request.auth.uid;
  
  // Allow read for owners, viewers, or super admins
  allow read: if request.auth != null && (
    resource.data.userId == request.auth.uid || 
    (request.auth.uid in resource.data.viewerUids) || 
    get(/databases/$(database)/documents/userRoles/$(request.auth.uid))
      .data.systemRole == 'superAdmin'
  );
}
```

### Storage Security Rules

**File:** `storage.rules`

```javascript
// Multi-tenant structure
match /tenants/{tenantId}/{userId}/{fileType}/{allPaths=**} {
  allow read, write: if request.auth != null 
    && request.auth.uid == userId 
    && request.auth.uid == tenantId;
}

// Legacy structure (backward compatibility)
match /{userId}/{fileType}/{allPaths=**} {
  allow read, write: if request.auth != null 
    && request.auth.uid == userId;
}
```

### Security Principles

1. **Authentication Required:** All operations require authenticated user
2. **Owner-Based Access:** Users can only access their own data (userId filtering)
3. **Viewer Permissions:** Clients can have additional viewers via `viewerUids` array
4. **SuperAdmin Access:** SuperAdmins can access all data
5. **Default Deny:** Explicit allow rules required for all access

---

## Service Layer

### Service Architecture

All data access goes through service functions in `firebase/services/`:

```
firebase/services/
  ├── tenantService.ts      - Tenant management
  ├── clientService.ts      - Client CRUD operations
  ├── projectService.ts     - Project CRUD operations
  ├── timesheetService.ts   - Timesheet CRUD operations
  ├── expenseService.ts     - Expense CRUD operations
  ├── clientPortalService.ts - Client portal access
  ├── activeTimerService.ts - Active timer read/write/subscribe (cross-device sync)
  └── storageService.ts     - File upload/download
```

### Service Pattern

Each service follows this pattern:

```typescript
// 1. Import dependencies
import { db } from '../firebase';
import { getOrCreateTenant, getTenantCollection, getTenantDocument } from './tenantService';

// 2. Define TypeScript interfaces
export interface Client {
  id?: string;
  userId: string;
  name: string;
  // ... other fields
}

// 3. CRUD operations
export const addClient = async (clientData, user) => { /* ... */ };
export const getClients = async (user, activeOnly?) => { /* ... */ };
export const getClientById = async (id, user) => { /* ... */ };
export const updateClient = async (id, clientData, user) => { /* ... */ };
export const deleteClient = async (id, user) => { /* ... */ };
```

### Key Principles

1. **User Context:** All functions require authenticated `User` parameter
2. **Tenant Resolution:** First action is `getOrCreateTenant(user)`
3. **Scoped Collections:** Use `getTenantCollection()` for queries
4. **Scoped Documents:** Use `getTenantDocument()` for document refs
5. **Authorization:** Verify `userId` matches authenticated user
6. **Error Handling:** Throw descriptive errors for auth/permission failures

---

## Frontend Architecture

### Pages Router Structure

```
pages/
  ├── _app.tsx              - App wrapper with AuthProvider, ErrorBoundary
  ├── _document.tsx         - HTML document structure
  ├── index.tsx             - Landing page
  ├── auth/
  │   ├── login.tsx         - Login page
  │   └── register.tsx      - Registration page
  ├── dashboard.tsx         - Main dashboard
  ├── clients/
  │   └── index.tsx         - Clients list
  ├── projects/
  │   └── index.tsx         - Projects list
  ├── timesheets/
  │   ├── index.tsx         - Timesheets list
  │   └── reports.tsx       - Time reports
  └── expenses/
      ├── index.tsx         - Expenses list
      └── [id]/
          ├── index.tsx     - Expense detail
          └── edit.tsx      - Expense edit
```

### Component Structure

```
components/
  ├── auth/
  │   └── ProtectedRoute.tsx - Route protection HOC
  ├── common/
  │   ├── ErrorBoundary.tsx  - Error boundary
  │   ├── DataTable.tsx      - Reusable data table
  │   ├── PageLayout.tsx     - Page layout wrapper
  │   └── PageHeader.tsx     - Page header
  ├── clients/
  │   ├── ClientModal.tsx    - Client create/edit modal
  │   └── ClientViewModal.tsx - Client view modal
  ├── projects/
  │   └── ProjectModal.tsx   - Project create/edit modal
  ├── timesheets/
  │   ├── TimeEntryModal.tsx - Time entry modal
  │   ├── Timer.tsx          - Time tracker
  │   └── FloatingTimer.tsx  - Floating timer widget
  └── expenses/
      └── ExpenseModal.tsx   - Expense create/edit modal
```

### Context Providers

**AuthContext** (`contexts/AuthContext.tsx`):
- Manages Firebase Authentication state
- Provides `user`, `loading`, `signIn`, `signUp`, `signOut`
- Wraps entire app in `_app.tsx`

**TimeTrackingContext** (`contexts/TimeTrackingContext.tsx`):
- Manages active time tracking state (start/pause/resume/stop, segments, description, project, client)
- Provides timer functionality to `FloatingTimer` and other consumers
- **Cross-device sync:** Persists active timer to Firestore at `tenants/{tenantId}/activeTimers/{userId}`; realtime subscription keeps all tabs and devices in sync. Document is deleted when the timer is stopped.
- **UX:** Task description is always synced to context; changing client clears project selection; state is reset on user change so the previous user's timer is never shown.
- LocalStorage is still updated as a cache; Firestore is the source of truth when the subscription is active.

### Static Export

**Configuration:** `next.config.js`

```javascript
module.exports = {
  output: 'export',  // Static site generation
  reactStrictMode: true,
  // ...
};
```

**Build Output:** `out/` directory with 59 static HTML files

---

## Cloud Functions

### Deployment Status

This repository snapshot is **static export + Firestore/Storage rules** only: `firebase deploy` targets hosting, Firestore rules/indexes, and storage. **Callable Cloud Functions are optional** for this architecture; role management is done from the in-app Admin panel (`/admin/roles`), maintenance scripts under `scripts/`, or the Firestore Console. If you add Functions later, keep them in a separate package and wire IAM the same way you would for any Firebase project.

### Functions Architecture (reference)

When Functions are used, they are typically **HTTPS callable** functions (not raw HTTP endpoints). The sketches below describe common patterns (not necessarily files present in this tree).

### Function Inventory

#### 1. setUserRole (RBAC Management)

```typescript
export const setUserRole = functions.https.onCall(async (data, context) => {
  // Verify caller is superAdmin
  const caller = context.auth?.uid;
  if (!caller || !(await isSuperAdmin(caller))) {
    throw new functions.https.HttpsError('permission-denied', 'Admin required');
  }
  
  // Set user role
  const { uid, systemRole, tenantEnabled, clientViewerOf } = data;
  await admin.firestore().doc(`userRoles/${uid}`).set({
    systemRole,
    tenantEnabled,
    clientViewerOf,
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  }, { merge: true });
  
  return { ok: true };
});
```

#### 2. addClientViewer (Viewer Management)

```typescript
export const addClientViewer = functions.https.onCall(async (data, context) => {
  // Verify caller is superAdmin
  // Add viewerUid to client's viewerUids array
  // Supports both legacy and tenant-scoped clients
});
```

#### 3. removeClientViewer (Viewer Management)

```typescript
export const removeClientViewer = functions.https.onCall(async (data, context) => {
  // Verify caller is superAdmin
  // Remove viewerUid from client's viewerUids array
});
```

#### 4. getMyRole (User Role Retrieval)

```typescript
export const getMyRole = functions.https.onCall(async (data, context) => {
  // Return calling user's role
  // No admin check required (users can get their own role)
});
```

#### 5. issueDataKey (Placeholder)

Encryption key management (not implemented, scaffold only)

#### 6. unwrapDataKey (Placeholder)

Encryption key unwrapping (not implemented, scaffold only)

### Function Security

1. **Authentication:** All functions require `context.auth.uid`
2. **Authorization:** Admin functions check `isSuperAdmin(uid)`
3. **Error Handling:** Use `functions.https.HttpsError` for proper error responses
4. **Validation:** Input validation on all parameters

---

## Authentication & Authorization

### Authentication Flow

```mermaid
graph TD
    A[User visits site] --> B{Authenticated?}
    B -->|No| C[Redirect to /auth/login]
    B -->|Yes| D[Load user data]
    C --> E[User enters credentials]
    E --> F[Firebase Auth]
    F -->|Success| G[Create/update user doc]
    G --> H[Get or create tenant]
    H --> I[Load dashboard]
    F -->|Failure| J[Show error]
    J --> E
```

### Authorization Model

#### System Roles

Stored in `/userRoles/{uid}`:

1. **superAdmin**
   - Full access to all data
   - Can manage user roles
   - Can add/remove client viewers

2. **viewer**
   - Can view assigned clients only
   - Read-only access
   - Specified in `clientViewerOf` array

3. **noAccess**
   - No access to system
   - Cannot log in

4. **null** (default)
   - Standard user access
   - Can access own data only

#### Client-Level Permissions

Stored in `/tenants/{tenantId}/clients/{clientId}`:

- **viewerUids:** Array of user IDs who can view this client
- Managed via Cloud Functions (`addClientViewer`, `removeClientViewer`)
- Used for client portal access

### Permission Checks

**In Firestore Rules:**
```javascript
// Owner check
resource.data.userId == request.auth.uid

// Viewer check
request.auth.uid in resource.data.viewerUids

// SuperAdmin check
get(/databases/$(database)/documents/userRoles/$(request.auth.uid))
  .data.systemRole == 'superAdmin'
```

**In Application Code:**
```typescript
// Check in service functions
if (!user) throw new Error('Authentication required');

// Check ownership
if (docSnap.data().userId !== user.uid) {
  throw new Error('Permission denied');
}
```

---

## Data Flow

### Create Operation Flow

```mermaid
graph LR
    A[User Action] --> B[Component]
    B --> C[Service Function]
    C --> D[getOrCreateTenant]
    D --> E[getTenantCollection]
    E --> F[addDoc]
    F --> G[Firestore]
    G --> H[Security Rules Check]
    H -->|Allow| I[Document Created]
    H -->|Deny| J[Error]
    I --> K[Return ID]
    K --> B
    J --> B
```

### Read Operation Flow

```mermaid
graph LR
    A[User Action] --> B[Component]
    B --> C[Service Function]
    C --> D[getOrCreateTenant]
    D --> E[getTenantCollection]
    E --> F[query + where]
    F --> G[getDocs]
    G --> H[Firestore]
    H --> I[Security Rules Filter]
    I --> J[Return Docs]
    J --> C
    C --> K[Transform Data]
    K --> B
```

### File Upload Flow

```mermaid
graph LR
    A[User Selects File] --> B[Component]
    B --> C[storageService]
    C --> D[Generate Path]
    D --> E[tenants/userId/receipts/]
    E --> F[uploadBytes]
    F --> G[Cloud Storage]
    G --> H[Storage Rules Check]
    H -->|Allow| I[File Uploaded]
    H -->|Deny| J[Error]
    I --> K[Get Download URL]
    K --> L[Save URL to Firestore]
    L --> B
    J --> B
```

---

## Scalability Considerations

### Current Limitations

1. **Single-User Tenants:** Each user is their own tenant
2. **No Pagination:** List queries load all documents
3. **No Caching:** No client-side caching strategy
4. **No Rate Limiting:** Cloud Functions not rate-limited

### Scaling to Multi-User Tenants

To support teams/organizations (multiple users per tenant):

1. **Tenant Membership:**
   ```
   /tenants/{tenantId}/members/{userId}
     ├── role: 'owner' | 'admin' | 'member'
     ├── permissions: string[]
     └── joinedAt: Timestamp
   ```

2. **Update Security Rules:**
   ```javascript
   // Check if user is member of tenant
   exists(/databases/$(database)/documents/tenants/$(tenantId)/members/$(request.auth.uid))
   ```

3. **Update Service Functions:**
   ```typescript
   // Instead of tenantId = userId
   const tenant = await getUserTenant(user);  // Look up user's tenant
   ```

### Performance Optimizations

**Immediate:**
1. Add pagination to list views (limit 50, cursor-based)
2. Implement client-side caching (React Query)
3. Add rate limiting to Cloud Functions (Firebase App Check)

**Future:**
1. Implement Firestore query cursors for large datasets
2. Add search functionality (Algolia or Typesense)
3. Optimize bundle size (lazy loading, code splitting)
4. Add service workers for offline support

### Cost Optimization

**Current Costs (Estimated for 100 users):**
- Firestore: ~$1-5/month (reads/writes)
- Cloud Functions: ~$0-2/month (invocations)
- Storage: ~$0-1/month (storage + bandwidth)
- Hosting: Free (under 10GB/month)

**Optimization Strategies:**
1. Minimize Firestore reads (caching, pagination)
2. Batch operations where possible
3. Use Cloud Functions sparingly
4. Optimize images before upload
5. Set up billing alerts

---

## Future Enhancements

### Planned Features

1. **Invoicing System**
   - Generate invoices from timesheets
   - PDF generation
   - Email delivery

2. **Client Portal**
   - Clients can view their projects/timesheets
   - Approval workflows
   - Document sharing

3. **Reporting & Analytics**
   - Advanced time reports
   - Revenue analytics
   - Client profitability

4. **Integrations**
   - QuickBooks/Xero accounting
   - Stripe payment processing
   - Calendar sync (Google Calendar)

### Technical Improvements

1. **Testing**
   - Increase test coverage to 70%+
   - Add E2E tests (Playwright/Cypress)
   - Add visual regression tests

2. **Monitoring**
   - Firebase Crashlytics
   - Performance monitoring
   - User analytics

3. **CI/CD**
   - GitHub Actions workflow
   - Automated testing
   - Automated deployment

4. **Infrastructure**
   - Staging environment
   - Automated backups
   - Disaster recovery plan

---

## Codebase Size and AI Development

### Current Metrics (December 2025)

| Metric | Value |
|--------|-------|
| Total lines (main app) | ~18,000 |
| Total .ts/.tsx files | ~90 |
| Largest file | ~880 lines |
| Files over 500 lines | 9 |
| Monorepo / workspace config | None (single Next.js app) |

### Structure

The codebase is **not a monorepo** and does not need to become one. At ~18K lines across ~90 files, the full architecture fits comfortably in AI context. The existing separation (pages, components, services, contexts, utils) is clean and navigable.

### Guidelines for keeping the codebase AI-friendly

1. **Keep files under 400 lines.** Files above 500 lines should be split into subcomponents or helper modules. The `components/timesheets/` directory has several files in the 700-800 line range that have been refactored into subdirectories (`calendar/`, `floating-timer/`, `time-entry/`, `reports/`).
2. **Shared types live in `types/`.** Domain interfaces (`Client`, `Project`, `Timesheet`, `Expense`, `Tenant`, `FileInfo`, `FileType`) are defined in `types/*.ts` and re-exported from the service files for backward compatibility.
3. **Shared utilities live in `utils/`.** Functions used across multiple components (e.g., `formatElapsedSeconds`, `escapeCsvCell`) belong in `utils/` rather than being duplicated locally.
4. **Documentation is the single biggest accelerator.** This file plus `AUTHENTICATION.md`, `DESIGN-SYSTEM.md`, `RATE-HIERARCHY.md`, and `UIUX-THEMING.md` give contributors enough context to orient on most tasks without reading every source file.

---

## Appendix: Key Files Reference

### Configuration Files

| File | Purpose |
|------|---------|
| `firebase.json` | Firebase project configuration |
| `firestore.rules` | Firestore security rules |
| `firestore.indexes.json` | Composite index definitions |
| `storage.rules` | Cloud Storage security rules |
| `next.config.js` | Next.js configuration |
| `tsconfig.json` | TypeScript configuration |

### Service Files

| File | Purpose |
|------|---------|
| `firebase/config.ts` | Firebase client configuration |
| `firebase/firebase.ts` | Firebase initialization |
| `firebase/services/tenantService.ts` | Tenant management |
| `firebase/services/clientService.ts` | Client CRUD |
| `firebase/services/projectService.ts` | Project CRUD |
| `firebase/services/timesheetService.ts` | Timesheet CRUD |
| `firebase/services/expenseService.ts` | Expense CRUD |

---

**Document Version:** 1.0  
**Last Updated:** February 5, 2026  
**Next Review:** After major architecture changes

