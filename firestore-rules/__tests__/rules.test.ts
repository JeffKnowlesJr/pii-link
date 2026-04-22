import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where } from 'firebase/firestore';
import * as fs from 'fs';
import * as path from 'path';

let testEnv: RulesTestEnvironment;

const OWNER_UID = 'owner-uid';
const OTHER_UID = 'other-uid';
const VIEWER_UID = 'viewer-uid';
const SUPER_ADMIN_UID = 'admin-uid';
const PROJECT_ID = 'pii-rules-test';

beforeAll(async () => {
  const rulesPath = path.resolve(__dirname, '../../firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules },
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

afterEach(async () => {
  await testEnv.clearFirestore();
});

async function seedRoles(roles: Record<string, any>) {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [uid, data] of Object.entries(roles)) {
      await setDoc(doc(db, 'userRoles', uid), data);
    }
  });
}

async function seedSystemConfig(data: Record<string, any>) {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'system', 'config'), data);
  });
}

describe('Firestore Security Rules', () => {
  // ============ /users/{userId} ============
  describe('users collection', () => {
    it('owner can read own user doc', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'users', OWNER_UID), { uid: OWNER_UID, email: 'a@b.com' });
      });
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertSucceeds(getDoc(doc(db, 'users', OWNER_UID)));
    });

    it('user cannot read another users doc', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'users', OWNER_UID), { uid: OWNER_UID, email: 'a@b.com' });
      });
      const db = testEnv.authenticatedContext(OTHER_UID).firestore();
      await assertFails(getDoc(doc(db, 'users', OWNER_UID)));
    });

    it('user can create own user doc when under limit', async () => {
      await seedSystemConfig({ userCount: 3 });
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertSucceeds(setDoc(doc(db, 'users', OWNER_UID), { uid: OWNER_UID, email: 'a@b.com' }));
    });

    it('user cannot create doc when at limit', async () => {
      await seedSystemConfig({ userCount: 8 });
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertFails(setDoc(doc(db, 'users', OWNER_UID), { uid: OWNER_UID, email: 'a@b.com' }));
    });

    it('user can update own doc', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'users', OWNER_UID), { uid: OWNER_UID, email: 'a@b.com' });
      });
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertSucceeds(updateDoc(doc(db, 'users', OWNER_UID), { email: 'new@b.com', uid: OWNER_UID }));
    });

    it('user can delete own doc', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'users', OWNER_UID), { uid: OWNER_UID, email: 'a@b.com' });
      });
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertSucceeds(deleteDoc(doc(db, 'users', OWNER_UID)));
    });

    it('unauthenticated user cannot read', async () => {
      const db = testEnv.unauthenticatedContext().firestore();
      await assertFails(getDoc(doc(db, 'users', OWNER_UID)));
    });
  });

  // ============ /userRoles/{uid} ============
  describe('userRoles collection', () => {
    it('user can read own role doc', async () => {
      await seedRoles({ [OWNER_UID]: { systemRole: null, tenantEnabled: true } });
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertSucceeds(getDoc(doc(db, 'userRoles', OWNER_UID)));
    });

    it('user cannot read another users role doc', async () => {
      await seedRoles({ [OWNER_UID]: { systemRole: null, tenantEnabled: true } });
      const db = testEnv.authenticatedContext(OTHER_UID).firestore();
      await assertFails(getDoc(doc(db, 'userRoles', OWNER_UID)));
    });

    it('superAdmin can create role docs', async () => {
      const db = testEnv.authenticatedContext(SUPER_ADMIN_UID, { superAdmin: true }).firestore();
      await assertSucceeds(setDoc(doc(db, 'userRoles', OTHER_UID), { systemRole: null, tenantEnabled: true }));
    });

    it('non-admin cannot create role docs for others', async () => {
      await seedRoles({ [OWNER_UID]: { systemRole: null, tenantEnabled: true } });
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertFails(setDoc(doc(db, 'userRoles', OTHER_UID), { systemRole: null, tenantEnabled: true }));
    });

    it('user can delete own role doc', async () => {
      await seedRoles({ [OWNER_UID]: { systemRole: null, tenantEnabled: true } });
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertSucceeds(deleteDoc(doc(db, 'userRoles', OWNER_UID)));
    });
  });

  // ============ /tenants/{tenantId}/clients/{clientId} ============
  describe('tenant-scoped clients', () => {
    it('owner can create client', async () => {
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertSucceeds(
        setDoc(doc(db, 'tenants', OWNER_UID, 'clients', 'c1'), { userId: OWNER_UID, name: 'Acme' })
      );
    });

    it('other user cannot create client in owners tenant', async () => {
      const db = testEnv.authenticatedContext(OTHER_UID).firestore();
      await assertFails(
        setDoc(doc(db, 'tenants', OWNER_UID, 'clients', 'c1'), { userId: OTHER_UID, name: 'Acme' })
      );
    });

    it('owner can list own clients', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'tenants', OWNER_UID, 'clients', 'c1'), { userId: OWNER_UID, name: 'A' });
      });
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertSucceeds(getDocs(collection(db, 'tenants', OWNER_UID, 'clients')));
    });

    it('other user cannot list owners clients', async () => {
      const db = testEnv.authenticatedContext(OTHER_UID).firestore();
      await assertFails(getDocs(collection(db, 'tenants', OWNER_UID, 'clients')));
    });

    it('client viewer can read assigned client doc', async () => {
      await seedRoles({ [VIEWER_UID]: { clientViewerOf: [`${OWNER_UID}:c1`], tenantEnabled: false } });
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'tenants', OWNER_UID, 'clients', 'c1'), { userId: OWNER_UID, name: 'A' });
      });
      const db = testEnv.authenticatedContext(VIEWER_UID).firestore();
      await assertSucceeds(getDoc(doc(db, 'tenants', OWNER_UID, 'clients', 'c1')));
    });
  });

  // ============ /tenants/{tenantId}/projects/{projectId} ============
  describe('tenant-scoped projects', () => {
    it('owner can create project', async () => {
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertSucceeds(
        setDoc(doc(db, 'tenants', OWNER_UID, 'projects', 'p1'), { userId: OWNER_UID, name: 'Proj' })
      );
    });

    it('owner can list own projects', async () => {
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertSucceeds(getDocs(collection(db, 'tenants', OWNER_UID, 'projects')));
    });

    it('user without viewer role cannot list others projects', async () => {
      await seedRoles({ [OTHER_UID]: { systemRole: null, tenantEnabled: true, clientViewerOf: [] } });
      const db = testEnv.authenticatedContext(OTHER_UID).firestore();
      await assertFails(getDocs(collection(db, 'tenants', OWNER_UID, 'projects')));
    });

    it('client viewer with assignments can list projects', async () => {
      await seedRoles({ [VIEWER_UID]: { clientViewerOf: [`${OWNER_UID}:c1`], tenantEnabled: false } });
      const db = testEnv.authenticatedContext(VIEWER_UID).firestore();
      await assertSucceeds(getDocs(collection(db, 'tenants', OWNER_UID, 'projects')));
    });
  });

  // ============ /tenants/{tenantId}/timesheets/{timesheetId} ============
  describe('tenant-scoped timesheets', () => {
    it('owner can create timesheet', async () => {
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertSucceeds(
        setDoc(doc(db, 'tenants', OWNER_UID, 'timesheets', 't1'), { userId: OWNER_UID, duration: 1 })
      );
    });

    it('owner can list own timesheets', async () => {
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertSucceeds(getDocs(collection(db, 'tenants', OWNER_UID, 'timesheets')));
    });

    it('user without viewer role cannot list others timesheets', async () => {
      await seedRoles({ [OTHER_UID]: { systemRole: null, tenantEnabled: true, clientViewerOf: [] } });
      const db = testEnv.authenticatedContext(OTHER_UID).firestore();
      await assertFails(getDocs(collection(db, 'tenants', OWNER_UID, 'timesheets')));
    });
  });

  // ============ /tenants/{tenantId}/expenses/{expenseId} ============
  describe('tenant-scoped expenses', () => {
    it('owner can create expense', async () => {
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertSucceeds(
        setDoc(doc(db, 'tenants', OWNER_UID, 'expenses', 'e1'), { userId: OWNER_UID, amount: 100 })
      );
    });

    it('other user cannot list owners expenses', async () => {
      const db = testEnv.authenticatedContext(OTHER_UID).firestore();
      await assertFails(getDocs(collection(db, 'tenants', OWNER_UID, 'expenses')));
    });
  });

  // ============ Legacy collections (sealed) ============
  describe('legacy collections (sealed)', () => {
    const legacyCollections = ['clients', 'projects', 'timesheets', 'expenses', 'invoices', 'documents'];

    for (const col of legacyCollections) {
      it(`denies read to legacy /${col}`, async () => {
        const db = testEnv.authenticatedContext(OWNER_UID).firestore();
        await assertFails(getDoc(doc(db, col, 'doc1')));
      });

      it(`denies write to legacy /${col}`, async () => {
        const db = testEnv.authenticatedContext(OWNER_UID).firestore();
        await assertFails(setDoc(doc(db, col, 'doc1'), { data: 'test' }));
      });
    }
  });

  // ============ Unauthenticated access ============
  describe('unauthenticated access', () => {
    it('can read system config', async () => {
      await seedSystemConfig({ userCount: 3 });
      const db = testEnv.unauthenticatedContext().firestore();
      await assertSucceeds(getDoc(doc(db, 'system', 'config')));
    });

    it('cannot write to users', async () => {
      const db = testEnv.unauthenticatedContext().firestore();
      await assertFails(setDoc(doc(db, 'users', 'x'), { uid: 'x' }));
    });

    it('cannot read tenants', async () => {
      const db = testEnv.unauthenticatedContext().firestore();
      await assertFails(getDoc(doc(db, 'tenants', 'x')));
    });
  });

  // ============ superAdmin cross-tenant data access ============
  describe('superAdmin cross-tenant data access', () => {
    it('superAdmin can read a client doc in another tenant', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'tenants', OWNER_UID, 'clients', 'c1'), { userId: OWNER_UID, name: 'A' });
      });
      const db = testEnv.authenticatedContext(SUPER_ADMIN_UID, { superAdmin: true }).firestore();
      await assertSucceeds(getDoc(doc(db, 'tenants', OWNER_UID, 'clients', 'c1')));
    });

    it('superAdmin can list clients in another tenant', async () => {
      const db = testEnv.authenticatedContext(SUPER_ADMIN_UID, { superAdmin: true }).firestore();
      await assertSucceeds(getDocs(collection(db, 'tenants', OWNER_UID, 'clients')));
    });

    it('superAdmin can read a project doc in another tenant', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'tenants', OWNER_UID, 'projects', 'p1'), { userId: OWNER_UID, name: 'Proj' });
      });
      const db = testEnv.authenticatedContext(SUPER_ADMIN_UID, { superAdmin: true }).firestore();
      await assertSucceeds(getDoc(doc(db, 'tenants', OWNER_UID, 'projects', 'p1')));
    });

    it('superAdmin can read a timesheet doc in another tenant', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'tenants', OWNER_UID, 'timesheets', 't1'), { userId: OWNER_UID, duration: 2 });
      });
      const db = testEnv.authenticatedContext(SUPER_ADMIN_UID, { superAdmin: true }).firestore();
      await assertSucceeds(getDoc(doc(db, 'tenants', OWNER_UID, 'timesheets', 't1')));
    });

    it('non-superAdmin cannot read another tenants client doc', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'tenants', OWNER_UID, 'clients', 'c1'), { userId: OWNER_UID, name: 'A' });
      });
      const db = testEnv.authenticatedContext(OTHER_UID).firestore();
      await assertFails(getDoc(doc(db, 'tenants', OWNER_UID, 'clients', 'c1')));
    });

    it('user without superAdmin claim cannot list another tenants clients even with isSuperAdmin false', async () => {
      const db = testEnv.authenticatedContext(OTHER_UID).firestore();
      await assertFails(getDocs(collection(db, 'tenants', OWNER_UID, 'clients')));
    });
  });

  // ============ clientPortal/{clientId}/users ============
  describe('clientPortal collection', () => {
    it('owner can read own portal user doc', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'clientPortal', 'c1', 'users', VIEWER_UID), { ownerId: OWNER_UID });
      });
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertSucceeds(getDoc(doc(db, 'clientPortal', 'c1', 'users', VIEWER_UID)));
    });

    it('viewer can read own portal user doc', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'clientPortal', 'c1', 'users', VIEWER_UID), { ownerId: OWNER_UID });
      });
      const db = testEnv.authenticatedContext(VIEWER_UID).firestore();
      await assertSucceeds(getDoc(doc(db, 'clientPortal', 'c1', 'users', VIEWER_UID)));
    });

    it('arbitrary authenticated user cannot list portal users', async () => {
      const db = testEnv.authenticatedContext(OTHER_UID).firestore();
      await assertFails(getDocs(collection(db, 'clientPortal', 'c1', 'users')));
    });

    it('superAdmin can list portal users', async () => {
      const db = testEnv.authenticatedContext(SUPER_ADMIN_UID, { superAdmin: true }).firestore();
      await assertSucceeds(getDocs(collection(db, 'clientPortal', 'c1', 'users')));
    });

    it('unauthenticated user cannot list portal users', async () => {
      const db = testEnv.unauthenticatedContext().firestore();
      await assertFails(getDocs(collection(db, 'clientPortal', 'c1', 'users')));
    });
  });

  // ============ system/config userCount ============
  describe('system config userCount', () => {
    it('any authenticated user can increment userCount by 1', async () => {
      await seedSystemConfig({ userCount: 3 });
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertSucceeds(updateDoc(doc(db, 'system', 'config'), { userCount: 4 }));
    });

    it('any authenticated user can decrement userCount by 1', async () => {
      await seedSystemConfig({ userCount: 3 });
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertSucceeds(updateDoc(doc(db, 'system', 'config'), { userCount: 2 }));
    });

    it('user cannot change userCount by more than 1', async () => {
      await seedSystemConfig({ userCount: 3 });
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertFails(updateDoc(doc(db, 'system', 'config'), { userCount: 5 }));
    });

    it('user cannot write extra fields alongside userCount', async () => {
      await seedSystemConfig({ userCount: 3 });
      const db = testEnv.authenticatedContext(OWNER_UID).firestore();
      await assertFails(updateDoc(doc(db, 'system', 'config'), { userCount: 4, adminNotes: 'injected' }));
    });
  });
});
