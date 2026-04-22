// System-level roles (stored in systemRole field)
export type SystemRole = 'superAdmin' | 'noAccess' | null;

// Complete role state for a user
// Role Types:
// 1. SuperAdmin - Full access to all features
//    { systemRole: 'superAdmin', tenantEnabled: false/true, clientViewerOf: [] }
//
// 2. Tenant User (Freelancer) - Manages own business
//    { systemRole: null, tenantEnabled: true, clientViewerOf: [] }
//
// 3. Client Viewer - Portal access to specific clients
//    { systemRole: null, tenantEnabled: false, clientViewerOf: ['id1', 'id2'] }
//
// 4. No Access - Explicitly blocked
//    { systemRole: 'noAccess', tenantEnabled: false, clientViewerOf: [] }
//
// 5. Pending - No role document exists (handled by AuthContext)
export type RoleState = {
  systemRole?: SystemRole;
  tenantEnabled?: boolean;
  clientViewerOf?: string[];
};

export function isRolesLoaded(state: RoleState): boolean {
  return state.clientViewerOf !== undefined;
}

export function isSuperAdmin(state: RoleState): boolean {
  return state.systemRole === 'superAdmin';
}

export function isTenantUser(state: RoleState): boolean {
  return !!state.tenantEnabled;
}

export function isClientViewer(state: RoleState): boolean {
  return (
    !state.tenantEnabled && Array.isArray(state.clientViewerOf) && state.clientViewerOf.length > 0
  );
}

export function isNoAccessUser(state: RoleState): boolean {
  const noAssignments = !Array.isArray(state.clientViewerOf) || state.clientViewerOf.length === 0;
  return !state.tenantEnabled && state.systemRole === 'noAccess' && noAssignments;
}

export function isViewerOnly(state: RoleState): boolean {
  const noAssignments = !Array.isArray(state.clientViewerOf) || state.clientViewerOf.length === 0;
  return !state.tenantEnabled && state.systemRole !== 'noAccess' && noAssignments;
}


