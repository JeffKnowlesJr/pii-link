#!/usr/bin/env node

/**
 * System Health Check Script
 * 
 * Tests critical functionality after fixes have been applied.
 * Run: node scripts/test-system-health.js
 */

const admin = require('firebase-admin');

// Detect project ID
function detectProjectId() {
  const envProjectId = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
  if (envProjectId) return envProjectId;
  
  try {
    const firebaseConfig = require('../firebase.json');
    if (firebaseConfig.projects?.default) return firebaseConfig.projects.default;
  } catch (e) {}
  
  return 'YOUR_PROJECT_ID'; // fallback — set FIREBASE_PROJECT_ID / GOOGLE_CLOUD_PROJECT for real runs
}

// Initialize Admin SDK
function initAdmin() {
  const projectId = detectProjectId();
  
  if (!admin.apps.length) {
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      admin.initializeApp({
        projectId,
        credential: admin.credential.applicationDefault(),
      });
    } else {
      admin.initializeApp({ projectId });
    }
  }
  
  return { db: admin.firestore(), auth: admin.auth() };
}

// Test functions
async function testUserRoles(db) {
  console.log('\n🔍 Testing User Roles Collection...');
  try {
    const rolesSnap = await db.collection('userRoles').limit(5).get();
    console.log(`✅ Found ${rolesSnap.size} user role documents`);
    
    rolesSnap.forEach(doc => {
      const data = doc.data();
      console.log(`  - ${doc.id}: systemRole=${data.systemRole}, tenantEnabled=${data.tenantEnabled}`);
    });
  } catch (error) {
    console.error('❌ Error accessing userRoles:', error.message);
  }
}

async function testClients(db) {
  console.log('\n🔍 Testing Clients Collections...');
  
  // Test legacy clients
  try {
    const legacySnap = await db.collection('clients').limit(3).get();
    console.log(`✅ Legacy clients: ${legacySnap.size} documents found`);
  } catch (error) {
    console.error('❌ Error accessing legacy clients:', error.message);
  }
  
  // Test tenant-scoped clients
  try {
    const tenantSnap = await db.collectionGroup('clients').limit(3).get();
    console.log(`✅ Tenant-scoped clients: ${tenantSnap.size} documents found (collection group)`);
  } catch (error) {
    console.error('❌ Error accessing tenant clients:', error.message);
  }
}

async function testSuperAdmins(db) {
  console.log('\n🔍 Checking Super Admin Accounts...');
  try {
    const superAdmins = await db.collection('userRoles')
      .where('systemRole', '==', 'superAdmin')
      .get();
    
    if (superAdmins.empty) {
      console.log('⚠️  No super admin accounts found!');
      console.log('   Run: node scripts/set-user-role.js YOUR_UID superAdmin');
    } else {
      console.log(`✅ Found ${superAdmins.size} super admin account(s)`);
      superAdmins.forEach(doc => {
        console.log(`  - ${doc.id}`);
      });
    }
  } catch (error) {
    console.error('❌ Error checking super admins:', error.message);
  }
}

async function testCloudFunctions() {
  console.log('\n🔍 Testing Cloud Functions Deployment...');
  console.log('   (This requires manual verification)');
  console.log('   1. Check deployment status:');
  console.log('      firebase functions:log --project', detectProjectId());
  console.log('   2. Test admin panel at: /admin/roles');
  console.log('   3. If "internal" errors persist, fix IAM permissions:');
  console.log('      - Go to Google Cloud Console > IAM');
  console.log('      - Add "Storage Object Viewer" to compute service account');
}

// Main
async function main() {
  console.log('=================================');
  console.log('System Health Check');
  console.log('Project ID:', detectProjectId());
  console.log('=================================');
  
  const { db } = initAdmin();
  
  await testUserRoles(db);
  await testClients(db);
  await testSuperAdmins(db);
  await testCloudFunctions();
  
  console.log('\n=================================');
  console.log('Health Check Complete');
  console.log('=================================');
  console.log('\nNext Steps:');
  console.log('1. Fix any ❌ errors shown above');
  console.log('2. Ensure you have at least one super admin');
  console.log('3. Test the admin panel at /admin/roles');
  console.log('4. Verify no "internal" errors appear');
  
  process.exit(0);
}

main().catch(error => {
  console.error('Health check failed:', error);
  process.exit(1);
});
