#!/usr/bin/env node
/**
 * List and search clients for a given tenant.
 *
 * Usage:
 *   node scripts/find-client.js <tenantId> [search-term]
 *
 * Examples:
 *   # List all clients for a tenant
 *   node scripts/find-client.js <tenantId>
 *
 *   # Filter by name or email
 *   node scripts/find-client.js <tenantId> acme
 *
 * Requires: Firebase Admin SDK credentials
 *   gcloud auth application-default login
 */

'use strict';

const admin = require('firebase-admin');

const [,, tenantId, searchTerm] = process.argv;

if (!tenantId) {
  console.error('Usage: node scripts/find-client.js <tenantId> [search-term]');
  console.error('');
  console.error('To find your tenantId (= Firebase Auth UID), run:');
  console.error('  npm run auth:users:list');
  process.exit(1);
}

const PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.GOOGLE_CLOUD_PROJECT ||
  'YOUR_PROJECT_ID';

admin.initializeApp({ projectId: PROJECT_ID });
const db = admin.firestore();

async function findClients() {
  const snapshot = await db.collection(`tenants/${tenantId}/clients`).get();

  if (snapshot.empty) {
    console.log(`No clients found for tenant ${tenantId}`);
    return;
  }

  const clients = [];
  snapshot.forEach(doc => {
    const data = doc.data();
    clients.push({ id: doc.id, ...data });
  });

  const filtered = searchTerm
    ? clients.filter(c =>
        (c.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (c.email || '').toLowerCase().includes(searchTerm.toLowerCase())
      )
    : clients;

  if (filtered.length === 0) {
    console.log(`No clients matching "${searchTerm}" for tenant ${tenantId}`);
    return;
  }

  console.log(`\nClients for tenant ${tenantId}${searchTerm ? ` matching "${searchTerm}"` : ''}:\n`);
  filtered.forEach(c => {
    const status = c.status || (c.isActive !== false ? 'Active' : 'Archived');
    console.log(`${c.name}`);
    console.log(`  ID:     ${c.id}`);
    console.log(`  Email:  ${c.email || '-'}`);
    console.log(`  Status: ${status}`);
    if (c.hourlyRate) console.log(`  Rate:   $${c.hourlyRate}/hr`);
    console.log('');
  });
}

findClients().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
