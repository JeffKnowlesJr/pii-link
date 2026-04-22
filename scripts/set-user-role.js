#!/usr/bin/env node
/*
  Usage examples:
    node scripts/set-user-role.js --uid <FIREBASE_UID> --tenantEnabled true
    node scripts/set-user-role.js --uid <FIREBASE_UID> --role superAdmin --tenantEnabled true
    node scripts/set-user-role.js --uid <FIREBASE_UID> --role viewer --tenantEnabled false
    node scripts/set-user-role.js --addClientViewer <CLIENT_ID> --viewerUid <FIREBASE_UID>

  Auth:
    - Option A: Place service-account-key.json in project root (create a key from Firebase Console → Project settings → Service accounts)
    - Option B: Use Application Default Credentials (ADC):
        1) gcloud auth application-default login
        2) provide project via --projectId <PROJECT_ID> or env FIREBASE_PROJECT_ID/GOOGLE_CLOUD_PROJECT/GCLOUD_PROJECT
    - Option C: Set GOOGLE_APPLICATION_CREDENTIALS env var to your service account JSON path.
*/

const path = require('path');
const fs = require('fs');
const admin = require('firebase-admin');

function detectProjectId(explicitProjectId) {
  if (explicitProjectId && typeof explicitProjectId === 'string') return explicitProjectId;
  return (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.GCLOUD_PROJECT ||
    null
  );
}

function initAdmin(projectIdFromArgs) {
  // Prefer local service account file if present
  try {
    const keyPath = path.resolve(__dirname, '..', 'service-account-key.json');
    if (fs.existsSync(keyPath)) {
      const serviceAccount = require(keyPath);
      admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
      return;
    }
  } catch (e) {
    // fall through to ADC
  }

  // Application Default Credentials (gcloud ADC or GOOGLE_APPLICATION_CREDENTIALS)
  const credential = admin.credential.applicationDefault();
  const projectId = detectProjectId(projectIdFromArgs);

  if (!projectId) {
    throw new Error(
      'No projectId detected. Provide service-account-key.json OR authenticate with ADC (gcloud auth application-default login) and pass --projectId <PROJECT_ID> or set FIREBASE_PROJECT_ID/GOOGLE_CLOUD_PROJECT/GCLOUD_PROJECT.'
    );
  }

  admin.initializeApp({ credential, projectId });
}

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      args[key] = val;
    }
  }
  return args;
}

async function setUserRole(db, { uid, role, tenantEnabled, clientViewerOf }) {
  if (!uid) throw new Error('Missing --uid');
  const ref = db.collection('userRoles').doc(uid);
  const payload = { updatedAt: admin.firestore.FieldValue.serverTimestamp() };
  if (typeof role !== 'undefined') payload.systemRole = role === 'null' ? null : role;
  if (typeof tenantEnabled !== 'undefined') payload.tenantEnabled = tenantEnabled === 'true';
  if (typeof clientViewerOf !== 'undefined') {
    try {
      const parsed = JSON.parse(clientViewerOf);
      if (Array.isArray(parsed)) payload.clientViewerOf = parsed;
    } catch (e) {
      // ignore parse error
    }
  }
  await ref.set(payload, { merge: true });
  return { ok: true, ref: ref.path, payload };
}

async function addClientViewer(db, { clientId, viewerUid }) {
  if (!clientId || !viewerUid) throw new Error('Missing --addClientViewer <CLIENT_ID> and/or --viewerUid <UID>');
  const ref = db.collection('clients').doc(clientId);
  await ref.set({ viewerUids: admin.firestore.FieldValue.arrayUnion(viewerUid), updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
  return { ok: true, ref: ref.path, viewerUid };
}

async function main() {
  const args = parseArgs(process.argv);
  initAdmin(args.projectId);
  const db = admin.firestore();

  if (args.addClientViewer) {
    const res = await addClientViewer(db, { clientId: args.addClientViewer, viewerUid: args.viewerUid });
    console.log('✅ addClientViewer:', res);
    return;
  }

  const res = await setUserRole(db, {
    uid: args.uid,
    role: args.role,
    tenantEnabled: args.tenantEnabled,
    clientViewerOf: args.clientViewerOf,
  });
  console.log('✅ setUserRole:', res);
}

main().catch((err) => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});


