#!/usr/bin/env node

/**
 * User Role Setup Script
 * 
 * Easily create or update user roles in Firebase
 * 
 * Usage:
 *   node scripts/setup-user-role.js --uid USER_UID --type superadmin
 *   node scripts/setup-user-role.js --uid USER_UID --type tenant
 *   node scripts/setup-user-role.js --uid USER_UID --type client-viewer --clients client1,client2
 *   node scripts/setup-user-role.js --uid USER_UID --type no-access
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

// Parse command line arguments
function parseArgs() {
  const args = process.argv.slice(2);
  const parsed = {
    uid: null,
    type: null,
    clients: [],
    tenantOwner: null  // For client-viewer assignments
  };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--uid' && args[i + 1]) {
      parsed.uid = args[i + 1];
      i++;
    } else if (args[i] === '--type' && args[i + 1]) {
      parsed.type = args[i + 1].toLowerCase();
      i++;
    } else if (args[i] === '--clients' && args[i + 1]) {
      parsed.clients = args[i + 1].split(',').map(c => c.trim()).filter(c => c);
      i++;
    } else if (args[i] === '--tenant-owner' && args[i + 1]) {
      parsed.tenantOwner = args[i + 1];
      i++;
    }
  }

  return parsed;
}

function showUsage() {
  console.log('');
  console.log('═'.repeat(80));
  console.log('User Role Setup Script');
  console.log('═'.repeat(80));
  console.log('');
  console.log('Usage:');
  console.log('  node scripts/setup-user-role.js --uid USER_UID --type ROLE_TYPE [--clients CLIENT_IDS]');
  console.log('');
  console.log('Role Types:');
  console.log('  superadmin       Full system access (can manage all users and data)');
  console.log('  tenant           Freelancer managing their own business');
  console.log('  client-viewer    Portal access to specific clients (requires --clients)');
  console.log('  no-access        Explicitly blocked from system');
  console.log('');
  console.log('Examples:');
  console.log('  # Create superadmin');
  console.log('  node scripts/setup-user-role.js --uid abc123 --type superadmin');
  console.log('');
  console.log('  # Create tenant user (freelancer)');
  console.log('  node scripts/setup-user-role.js --uid def456 --type tenant');
  console.log('');
  console.log('  # Create client viewer with access to 2 clients');
  console.log('  node scripts/setup-user-role.js --uid ghi789 --type client-viewer --clients client1,client2');
  console.log('');
  console.log('  # Block a user');
  console.log('  node scripts/setup-user-role.js --uid jkl012 --type no-access');
  console.log('');
  console.log('═'.repeat(80));
  console.log('');
}

async function setupUserRole(uid, type, clients = [], tenantOwner = null) {
  try {
    // Validate inputs
    if (!uid) {
      console.error('❌ Error: --uid is required');
      showUsage();
      process.exit(1);
    }

    if (!type) {
      console.error('❌ Error: --type is required');
      showUsage();
      process.exit(1);
    }

    // Check if user exists in /users collection
    const userDoc = await db.collection('users').doc(uid).get();
    if (!userDoc.exists) {
      console.log('⚠️  Warning: User not found in /users collection');
      console.log(`   UID: ${uid}`);
      console.log('   This user may not have registered yet.');
      console.log('');
      const readline = require('readline').createInterface({
        input: process.stdin,
        output: process.stdout
      });
      
      const answer = await new Promise(resolve => {
        readline.question('   Continue anyway? (y/N): ', resolve);
      });
      readline.close();
      
      if (answer.toLowerCase() !== 'y') {
        console.log('   Cancelled.');
        process.exit(0);
      }
      console.log('');
    } else {
      const userData = userDoc.data();
      console.log(`👤 User found: ${userData.email || userData.displayName || uid}`);
      console.log('');
    }

    // Build role document based on type
    let roleData = {
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    };

    // Check if role document already exists
    const roleDoc = await db.collection('userRoles').doc(uid).get();
    if (!roleDoc.exists) {
      roleData.createdAt = admin.firestore.FieldValue.serverTimestamp();
    }

    switch (type) {
      case 'superadmin':
        roleData.systemRole = 'superAdmin';
        roleData.tenantEnabled = false;
        roleData.clientViewerOf = [];
        console.log('🔧 Creating SuperAdmin role...');
        console.log('   - Full system access');
        console.log('   - Can manage all users and data');
        break;

      case 'tenant':
        roleData.systemRole = null;
        roleData.tenantEnabled = true;
        roleData.clientViewerOf = [];
        console.log('🔧 Creating Tenant User role...');
        console.log('   - Can manage their own business');
        console.log('   - Access to clients, projects, timesheets, expenses');
        break;

      case 'client-viewer':
        if (!clients || clients.length === 0) {
          console.error('❌ Error: client-viewer type requires --clients parameter');
          console.error('   Example: --clients clientId1,clientId2 --tenant-owner ownerUid');
          process.exit(1);
        }
        if (!tenantOwner) {
          console.error('❌ Error: client-viewer type requires --tenant-owner parameter');
          console.error('   This is the UID of the tenant that owns the clients');
          console.error('   Example: --tenant-owner <tenant-uid>');
          process.exit(1);
        }
        roleData.systemRole = null;
        roleData.tenantEnabled = false;
        // Format: tenantId:clientId for each assignment
        roleData.clientViewerOf = clients.map(clientId => `${tenantOwner}:${clientId}`);
        console.log('🔧 Creating Client Viewer role...');
        console.log(`   - Portal access to ${clients.length} client(s) from tenant ${tenantOwner}`);
        console.log(`   - Assignments: ${roleData.clientViewerOf.join(', ')}`);
        break;

      case 'no-access':
        roleData.systemRole = 'noAccess';
        roleData.tenantEnabled = false;
        roleData.clientViewerOf = [];
        console.log('🔧 Creating No Access role...');
        console.log('   - User will be blocked from system');
        break;

      default:
        console.error(`❌ Error: Invalid role type "${type}"`);
        console.error('   Valid types: superadmin, tenant, client-viewer, no-access');
        showUsage();
        process.exit(1);
    }

    // Write to Firestore
    await db.collection('userRoles').doc(uid).set(roleData, { merge: true });

    console.log('');
    console.log('✅ Role successfully created/updated!');
    console.log('');
    console.log('📋 Role Details:');
    console.log(`   UID: ${uid}`);
    console.log(`   System Role: ${roleData.systemRole || 'null'}`);
    console.log(`   Tenant Enabled: ${roleData.tenantEnabled}`);
    console.log(`   Client Viewer Of: ${roleData.clientViewerOf.length > 0 ? roleData.clientViewerOf.join(', ') : '[]'}`);
    console.log('');
    console.log('🔄 The user will need to sign out and sign in again to see their new role.');
    console.log('');

    process.exit(0);

  } catch (error) {
    console.error('❌ Error setting up user role:', error.message);
    console.error(error);
    process.exit(1);
  }
}

// Main
const args = parseArgs();

if (!args.uid || !args.type) {
  showUsage();
  process.exit(1);
}

setupUserRole(args.uid, args.type, args.clients, args.tenantOwner);

