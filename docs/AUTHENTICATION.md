# Authentication Guide

## Overview

Pii.link uses Firebase Authentication with an **approval-based registration system**. New users can register freely, subject to a **configurable cap** enforced in Firestore security rules (see `firestore.rules` and your `system/config` document). When **open signup** is disabled (default), they require admin approval before accessing the application. When **open signup** is enabled (`NEXT_PUBLIC_OPEN_SIGNUP=true`), new users are treated as tenants and can use the app immediately; the pending-approval and no-access placeholder screens are kept in the code but not enforced.

## Authentication Methods

### Enabled Providers
- ✅ **Google Sign-In** - OAuth authentication via Google accounts
- ✅ **Email/Password** - Traditional email/password authentication

Both methods are fully functional and production-ready.

## User Flow

### New User Registration

1. **User Registers**
   - Navigate to `/auth/register`
   - Choose Google Sign-In OR Email/Password
   - Account created in Firebase Authentication
   - User document created at `/users/{uid}`
   - **No role assigned yet**

2. **Pending Approval** (when open signup is off)
   - User is redirected to `/dashboard-blank`
   - Sees "Pending Approval" message
   - Cannot access application features
   - Waits for admin to assign role  
   When open signup is on (`NEXT_PUBLIC_OPEN_SIGNUP=true`), the user is sent to `/dashboard` and can use the app as a tenant immediately.

3. **Admin Approval**
   - SuperAdmin creates `userRoles` document in Firestore Console
   - User can now sign in and access system based on assigned role

### Existing User Login

1. Navigate to `/auth/login`
2. Sign in with Google or Email/Password
3. System loads role from `/userRoles/{uid}`
4. Redirected based on role:
   - `superAdmin` → `/dashboard` (full access)
   - `tenantEnabled: true` → `/dashboard` (tenant features)
   - `clientViewerOf: [...]` → `/dashboard-client` (client portal)
   - `systemRole: 'noAccess'` → `/dashboard-blank` (no access)
   - No role document → `/dashboard-blank` (pending approval)

## Role Management

### Data Model

**Two Separate Collections:**

1. `/users/{uid}` - User profile information
   ```typescript
   {
     uid: string
     displayName: string
     email: string
     photoURL?: string
     provider: 'google' | 'email'
     createdAt: Timestamp
     lastLogin: Timestamp
   }
   ```

2. `/userRoles/{uid}` - User permissions (admin-managed only)
   ```typescript
   {
     systemRole: 'superAdmin' | 'noAccess' | null  // System-level role
     tenantEnabled: boolean                         // Can manage own business
     clientViewerOf: string[]                       // Array of client IDs for portal access
     createdAt: Timestamp
     updatedAt: Timestamp
   }
   ```
   
   **Important:** Only ONE of these should be true for a user:
   - `systemRole === 'superAdmin'` → SuperAdmin
   - `tenantEnabled === true` → Tenant User
   - `clientViewerOf.length > 0` → Client Viewer
   - `systemRole === 'noAccess'` → Blocked User
   - *(None of the above)* → Pending Approval

### Role Types

| Role | Access Level | Use Case | Role Document |
|------|-------------|----------|---------------|
| **SuperAdmin** | Full system access | System administrators | `{ systemRole: 'superAdmin', tenantEnabled: false, clientViewerOf: [] }` |
| **Tenant User** | Own business data | Freelancers managing their business | `{ systemRole: null, tenantEnabled: true, clientViewerOf: [] }` |
| **Client Viewer** | Assigned client portals | Clients viewing their projects | `{ systemRole: null, tenantEnabled: false, clientViewerOf: ['tenantId:clientId1', 'tenantId:clientId2'] }` |
| **No Access** | Blocked | Explicitly denied users | `{ systemRole: 'noAccess', tenantEnabled: false, clientViewerOf: [] }` |
| **Pending** | No access | New users awaiting approval | *(No role document exists)* |

**Note:** `systemRole` can only be `'superAdmin'`, `'noAccess'`, or `null` (not set). The deprecated `'viewer'` role has been removed.

### Creating Roles

**Method 1: Using Script (Recommended)**

Use the role setup script for easy role creation:

```bash
# Create a superadmin
node scripts/setup-user-role.js --uid USER_UID --type superadmin

# Create a tenant user (freelancer)
node scripts/setup-user-role.js --uid USER_UID --type tenant

# Create a client viewer with access to specific clients
node scripts/setup-user-role.js --uid USER_UID --type client-viewer --tenant-owner OWNER_UID --clients clientId1,clientId2

# Block a user
node scripts/setup-user-role.js --uid USER_UID --type no-access
```

**Method 2: Via Firestore Console**

1. In Firebase Console, open **your project** → **Firestore**
2. Navigate to `userRoles` collection
3. Click "Add document"
4. **Document ID:** User's Firebase Auth UID (must match exactly!)
5. Add fields based on role type (see examples below)

**Method 3: Admin Panel (Super admins only)**

Use the **Admin > Roles** page in the app to set a user's role or add/remove client viewer assignments. No Cloud Functions required; the panel writes directly to the `userRoles` collection. Only signed-in super admins can access and use these controls.

**Example SuperAdmin Role:**
```
Document ID: <user-firebase-uid>
Fields:
  systemRole: "superAdmin"  (string)
  tenantEnabled: false      (boolean)
  clientViewerOf: []        (array - empty)
  createdAt: [timestamp]
  updatedAt: [timestamp]
```

**Example Tenant User Role:**
```
Document ID: abc123def456
Fields:
  systemRole: null          (null)
  tenantEnabled: true       (boolean)
  clientViewerOf: []        (array - empty)
  createdAt: [timestamp]
  updatedAt: [timestamp]
```

**Example Client Viewer Role:**
```
Document ID: xyz789abc012
Fields:
  systemRole: null          (null)
  tenantEnabled: false      (boolean)
  clientViewerOf: ["ownerTenantId:clientId1", "ownerTenantId:clientId2"]  (array - tenant:client format)
  createdAt: [timestamp]
  updatedAt: [timestamp]

Note: clientViewerOf uses "tenantOwnerId:clientId" format to identify which tenant owns each client.
Example: `"<tenant-uid>:<client-id>"`
```

## Security

### Firestore Rules

```javascript
// Users can read their own role
match /userRoles/{uid} {
  allow get: if request.auth != null && request.auth.uid == uid;
  allow create, update, delete: if false; // Admin-only via backend
}
```

**Key Points:**
- Users can READ their own role
- Users CANNOT create or modify roles
- Only backend (Cloud Functions or manual Firestore Console) can manage roles
- Prevents privilege escalation attacks

### Protected Routes

The `useAuthGuard` hook enforces role-based access:

```typescript
// Redirect logic
- Not authenticated → /auth/login
- superAdmin → Allow all routes
- No role (null) → /dashboard-blank (pending approval)
- noAccess → /dashboard-blank (no access)
- clientViewer → /dashboard-client (client portal)
- tenantUser → /dashboard (full features)
```

## Admin Tasks

### Auditing Current Roles

To see all current roles in the system:

```bash
node scripts/audit-roles.js
```

This will show:
- All users with roles (by email)
- Role distribution and statistics
- Pending approval users
- Misconfigured or deprecated roles

### Finding User UIDs

**Method 1: Audit Script (Easiest)**
```bash
node scripts/audit-roles.js
```
Shows all users with their UIDs and emails.

**Method 2: Firebase Console**
1. Go to Firebase Console → Authentication → Users
2. Find the user by email
3. Copy their UID

**Method 3: Application Logs**
- Users' UIDs appear in browser console during development
- Check AuthContext logs

### Assigning Roles

**Recommended: Use Script**
```bash
# Audit current roles
node scripts/audit-roles.js

# Assign a role
node scripts/setup-user-role.js --uid USER_UID --type [superadmin|tenant|client-viewer|no-access]
```

**Alternative: Firestore Console** (manual process):
1. Get user's UID from Authentication panel or audit script
2. Create document in `userRoles` collection
3. Document ID = User's UID
4. Set appropriate role fields (see "Creating Roles" section above)

**Future:** Cloud Functions deployment will enable programmatic role assignment via admin panel.

## Production Setup

### Authorized Domains (Required for Custom Domain)

When using custom domains like pii.link, you **must** add them to Firebase Authentication authorized domains:

**Location:** Firebase Console → Authentication → Settings → Authorized domains

**Domains to add:**
- `pii.link`
- `www.pii.link`

**Why needed:** Firebase Auth blocks OAuth popups from unauthorized domains. Custom domains must be explicitly allowed.

**Typical authorized domains:**
- ✅ localhost (development)
- ✅ `your-project.web.app` (default Firebase Hosting URL)
- ✅ `your-project.firebaseapp.com` (Firebase hosting alternate)
- ✅ Any custom domains you add in Firebase Console

### DNS Configuration

**Custom domains:** Add your domain in Firebase Hosting and follow the console’s DNS verification steps (records differ by registrar). Ensure the domain is also listed under Authentication → Authorized domains so OAuth works.

## Troubleshooting

### User sees "Pending Approval" after registration
**Expected behavior.** Admin needs to create their `userRoles` document.

### User can't access /admin/roles
**Check:** User must have `systemRole: 'superAdmin'` in their `userRoles` document.

### Google Sign-In fails with "unauthorized domain"
**Fix:** Add your domain to Firebase Auth authorized domains
1. Go to Firebase Console → Authentication → Settings
2. Scroll to "Authorized domains"
3. Click "Add domain"
4. Enter your domain (e.g., pii.link)
5. Save and retry

### Google Sign-In popup blocked
**Check:** 
1. Browser popup blocker disabled for your domain
2. Domain is in authorized domains list (see above)
3. No COOP header blocking popups (already fixed in firebase.json)

### Email/Password sign-in fails
**Check:**
1. Email/Password provider enabled in Firebase Console
2. Password is at least 6 characters
3. Account exists (check Authentication panel)

## Development

### Local Testing

1. Use Firebase emulators for local development
2. Create test users in Firebase Auth
3. Manually add `userRoles` documents in emulated Firestore
4. Test different role scenarios

### Testing Role Flows

1. Create account without role → Should see pending approval
2. Add `superAdmin` role → Should access all features
3. Add `tenantEnabled` → Should access tenant features
4. Add `clientViewerOf` → Should access client portals
5. Set `noAccess` → Should be restricted

---

**Last Updated:** February 5, 2026  
**Version:** 2a

