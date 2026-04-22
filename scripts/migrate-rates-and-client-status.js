/**
 * Migration script: back-fill client `status` field and timesheet `appliedRate`/`rateSource`/`rateType`
 *
 * What this does:
 *   1. Client docs: adds `status: 'Active' | 'Archived'` based on existing `isActive` boolean.
 *   2. Timesheet docs: adds `rateType: 'standard'`, and computes + stores `appliedRate` and `rateSource`
 *      by resolving against the current project → client → tenant rate cascade.
 *
 * Usage:
 *   # Preview only (no writes)
 *   node scripts/migrate-rates-and-client-status.js --dry-run
 *
 *   # Apply changes
 *   node scripts/migrate-rates-and-client-status.js
 *
 * Requires: Firebase Admin SDK or gcloud application-default credentials.
 *   gcloud auth application-default login
 *   FIREBASE_PROJECT_ID env var or auto-detected from gcloud config.
 */

'use strict';

const admin = require('firebase-admin');

const DRY_RUN = process.argv.includes('--dry-run');

const PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.GOOGLE_CLOUD_PROJECT ||
  process.env.GCLOUD_PROJECT ||
  'YOUR_PROJECT_ID';

admin.initializeApp({ projectId: PROJECT_ID });
const db = admin.firestore();

console.log(`\n=== Rate & Client Status Migration ===`);
console.log(`Project  : ${PROJECT_ID}`);
console.log(`Mode     : ${DRY_RUN ? 'DRY RUN (no writes)' : 'LIVE (writing to Firestore)'}\n`);

// ─── Helpers ──────────────────────────────────────────────────────────────────

function resolveRate(project, client, tenantDefaultRate) {
  if (project && project.billingType === 'hourly' && project.hourlyRate) {
    return { rate: project.hourlyRate, source: 'project' };
  }
  if (client && client.hourlyRate) {
    return { rate: client.hourlyRate, source: 'client' };
  }
  if (tenantDefaultRate) {
    return { rate: tenantDefaultRate, source: 'tenant' };
  }
  return { rate: 0, source: 'tenant' };
}

// ─── Step 1: Migrate client docs ──────────────────────────────────────────────

async function migrateClients(tenantId) {
  const clientsRef = db.collection(`tenants/${tenantId}/clients`);
  const snap = await clientsRef.get();

  let updated = 0;
  let skipped = 0;

  for (const docSnap of snap.docs) {
    const data = docSnap.data();

    if (data.status) {
      // Already migrated
      skipped++;
      continue;
    }

    const newStatus = data.isActive !== false ? 'Active' : 'Archived';
    console.log(
      `  [CLIENT] ${docSnap.id} (${data.name || 'unnamed'}) → status: ${newStatus}` +
        (DRY_RUN ? ' [DRY RUN]' : '')
    );

    if (!DRY_RUN) {
      await docSnap.ref.update({ status: newStatus });
    }
    updated++;
  }

  return { updated, skipped };
}

// ─── Step 2: Migrate timesheet docs ───────────────────────────────────────────

async function migrateTimesheets(tenantId, projectsMap, clientsMap, tenantDefaultRate) {
  const timesheetsRef = db.collection(`tenants/${tenantId}/timesheets`);
  const snap = await timesheetsRef.get();

  let updated = 0;
  let skipped = 0;

  for (const docSnap of snap.docs) {
    const data = docSnap.data();

    if (data.appliedRate !== undefined) {
      // Already has a snapshotted rate
      skipped++;
      continue;
    }

    const project = projectsMap[data.projectId] || null;
    const client = clientsMap[data.clientId] || null;
    const { rate: appliedRate, source: rateSource } = resolveRate(project, client, tenantDefaultRate);

    const update = {
      rateType: data.rateType || 'standard',
      appliedRate,
      rateSource,
    };

    console.log(
      `  [TIMESHEET] ${docSnap.id} → appliedRate: ${appliedRate}, source: ${rateSource}` +
        (DRY_RUN ? ' [DRY RUN]' : '')
    );

    if (!DRY_RUN) {
      await docSnap.ref.update(update);
    }
    updated++;
  }

  return { updated, skipped };
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const tenantsSnap = await db.collection('tenants').get();
  console.log(`Found ${tenantsSnap.size} tenant(s).\n`);

  for (const tenantDoc of tenantsSnap.docs) {
    const tenantId = tenantDoc.id;
    const tenantData = tenantDoc.data();
    const tenantDefaultRate = tenantData.settings?.defaultHourlyRate || 0;

    console.log(`\n── Tenant: ${tenantId} (default rate: $${tenantDefaultRate}/hr) ──`);

    // Load lookup maps
    const [projectsSnap, clientsSnap] = await Promise.all([
      db.collection(`tenants/${tenantId}/projects`).get(),
      db.collection(`tenants/${tenantId}/clients`).get(),
    ]);

    const projectsMap = {};
    projectsSnap.forEach(d => { projectsMap[d.id] = d.data(); });

    const clientsMap = {};
    clientsSnap.forEach(d => { clientsMap[d.id] = d.data(); });

    // Step 1: Clients
    const clientResult = await migrateClients(tenantId);
    console.log(
      `  Clients: ${clientResult.updated} updated, ${clientResult.skipped} already migrated.`
    );

    // Step 2: Timesheets
    const timesheetResult = await migrateTimesheets(
      tenantId,
      projectsMap,
      clientsMap,
      tenantDefaultRate
    );
    console.log(
      `  Timesheets: ${timesheetResult.updated} updated, ${timesheetResult.skipped} already migrated.`
    );
  }

  console.log(`\n=== Migration ${DRY_RUN ? 'dry run' : 'complete'} ===`);
  if (DRY_RUN) {
    console.log('No data was written. Re-run without --dry-run to apply changes.');
  }
}

main().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
