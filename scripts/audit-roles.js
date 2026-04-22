#!/usr/bin/env node

/**
 * Role Audit Script
 * 
 * Audits all user roles in Firebase to identify:
 * - Current role distribution
 * - Misconfigured roles
 * - Missing required fields
 * - Pending approval users
 */

const admin = require('firebase-admin');

// Initialize Firebase Admin with Application Default Credentials
admin.initializeApp({
  projectId:
    process.env.FIREBASE_PROJECT_ID ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.GCLOUD_PROJECT ||
    'YOUR_PROJECT_ID'
});

const db = admin.firestore();

async function auditRoles() {
  console.log('🔍 Auditing User Roles in Firebase...\n');
  console.log(
    'Project:',
    process.env.FIREBASE_PROJECT_ID ||
      process.env.GOOGLE_CLOUD_PROJECT ||
      process.env.GCLOUD_PROJECT ||
      'YOUR_PROJECT_ID'
  );
  console.log('Collection: /userRoles\n');
  console.log('═'.repeat(80));
  console.log('');

  try {
    // Get all userRoles documents
    const rolesSnapshot = await db.collection('userRoles').get();
    
    // Also get users collection for email lookup
    const usersSnapshot = await db.collection('users').get();
    const userEmails = new Map();
    usersSnapshot.forEach(doc => {
      userEmails.set(doc.id, doc.data().email || doc.data().displayName || doc.id);
    });
    
    // Statistics
    const stats = {
      total: rolesSnapshot.size,
      superAdmin: 0,
      tenantEnabled: 0,
      clientViewer: 0,
      noAccess: 0,
      misconfigured: 0,
      types: {
        'superAdmin': [],
        'tenant': [],
        'clientViewer': [],
        'noAccess': [],
        'viewer': []
      }
    };

    console.log('📊 ROLE DISTRIBUTION\n');
    
    // Analyze each role
    rolesSnapshot.forEach(doc => {
      const data = doc.data();
      const uid = doc.id;
      
      const role = {
        uid,
        systemRole: data.systemRole || null,
        tenantEnabled: Boolean(data.tenantEnabled),
        clientViewerOf: Array.isArray(data.clientViewerOf) ? data.clientViewerOf : [],
        createdAt: data.createdAt?.toDate?.() || 'unknown',
        updatedAt: data.updatedAt?.toDate?.() || 'unknown'
      };

      const email = userEmails.get(uid) || 'unknown';
      
      // Categorize role
      if (role.systemRole === 'superAdmin') {
        stats.superAdmin++;
        stats.types.superAdmin.push({ uid, email });
        console.log(`👑 SuperAdmin: ${email}`);
        console.log(`   UID: ${uid}`);
        console.log(`   System Role: superAdmin`);
        console.log(`   Tenant Enabled: ${role.tenantEnabled}`);
        console.log(`   Created: ${role.createdAt}`);
        console.log('');
      } else if (role.tenantEnabled) {
        stats.tenantEnabled++;
        stats.types.tenant.push({ uid, email });
        console.log(`💼 Tenant User: ${email}`);
        console.log(`   UID: ${uid}`);
        console.log(`   System Role: ${role.systemRole || 'null'}`);
        console.log(`   Tenant Enabled: true`);
        console.log(`   Created: ${role.createdAt}`);
        console.log('');
      } else if (role.clientViewerOf.length > 0) {
        stats.clientViewer++;
        stats.types.clientViewer.push({ uid, email, clients: role.clientViewerOf.length });
        console.log(`👀 Client Viewer: ${email}`);
        console.log(`   UID: ${uid}`);
        console.log(`   System Role: ${role.systemRole || 'null'}`);
        console.log(`   Assigned Clients: ${role.clientViewerOf.length}`);
        console.log(`   Client IDs: ${role.clientViewerOf.join(', ')}`);
        console.log(`   Created: ${role.createdAt}`);
        console.log('');
      } else if (role.systemRole === 'noAccess') {
        stats.noAccess++;
        stats.types.noAccess.push({ uid, email });
        console.log(`🚫 No Access: ${email}`);
        console.log(`   UID: ${uid}`);
        console.log(`   System Role: noAccess`);
        console.log(`   Created: ${role.createdAt}`);
        console.log('');
      } else if (role.systemRole === 'viewer') {
        stats.types.viewer.push({ uid, email });
        console.log(`⚠️  VIEWER ROLE (DEPRECATED): ${email}`);
        console.log(`   UID: ${uid}`);
        console.log(`   System Role: viewer`);
        console.log(`   Tenant Enabled: ${role.tenantEnabled}`);
        console.log(`   NOTE: 'viewer' role is deprecated and should be converted`);
        console.log('');
        stats.misconfigured++;
      } else {
        console.log(`❓ MISCONFIGURED: ${email}`);
        console.log(`   UID: ${uid}`);
        console.log(`   System Role: ${role.systemRole || 'null'}`);
        console.log(`   Tenant Enabled: ${role.tenantEnabled}`);
        console.log(`   Client Viewer Of: ${role.clientViewerOf.length} clients`);
        console.log(`   NOTE: No clear role assignment`);
        console.log('');
        stats.misconfigured++;
      }
    });

    // Check for users without roles (in /users but not in /userRoles)
    const roleUids = new Set(rolesSnapshot.docs.map(doc => doc.id));
    const pendingUsers = [];
    usersSnapshot.forEach(doc => {
      if (!roleUids.has(doc.id)) {
        pendingUsers.push({
          uid: doc.id,
          email: doc.data().email || doc.data().displayName || doc.id,
          createdAt: doc.data().createdAt?.toDate?.() || 'unknown'
        });
      }
    });

    if (pendingUsers.length > 0) {
      console.log('═'.repeat(80));
      console.log('\n⏳ PENDING APPROVAL USERS\n');
      
      for (const user of pendingUsers) {
        console.log(`📋 ${user.email}`);
        console.log(`   UID: ${user.uid}`);
        console.log(`   Created: ${user.createdAt}`);
        console.log(`   STATUS: No role document - pending approval`);
        console.log('');
      }
    }

    // Summary
    console.log('═'.repeat(80));
    console.log('\n📈 SUMMARY\n');
    console.log(`Total Users in /users: ${usersSnapshot.size}`);
    console.log(`Total Role Documents: ${stats.total}`);
    console.log(`Pending Approval: ${pendingUsers.length}`);
    console.log('');
    console.log('Role Breakdown:');
    console.log(`  👑 SuperAdmins: ${stats.superAdmin}`);
    console.log(`  💼 Tenant Users: ${stats.tenantEnabled}`);
    console.log(`  👀 Client Viewers: ${stats.clientViewer}`);
    console.log(`  🚫 No Access: ${stats.noAccess}`);
    console.log(`  ⚠️  Deprecated/Misconfigured: ${stats.misconfigured}`);
    console.log('');

    if (stats.misconfigured > 0) {
      console.log('⚠️  WARNING: Found misconfigured or deprecated roles');
      console.log('   Run: node scripts/setup-user-role.js to fix');
      console.log('');
    }

    if (pendingUsers.length > 0) {
      console.log(`📌 ACTION REQUIRED: ${pendingUsers.length} user(s) pending role assignment`);
      console.log('   Assign roles using: node scripts/setup-user-role.js --uid USER_UID --type [superadmin|tenant|client-viewer|no-access]');
      console.log('');
    }

    console.log('═'.repeat(80));
    
    process.exit(0);

  } catch (error) {
    console.error('❌ Error auditing roles:', error.message);
    console.error(error);
    process.exit(1);
  }
}

// Run the audit
auditRoles();

