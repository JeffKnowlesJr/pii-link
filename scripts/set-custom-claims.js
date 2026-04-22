#!/usr/bin/env node
/**
 * Set Firebase Auth custom claims for a user.
 *
 * Usage:
 *   node scripts/set-custom-claims.js <uid> superAdmin
 *   node scripts/set-custom-claims.js <uid> clear
 *
 * Requires: gcloud auth login
 */

const { setCustomClaims } = require('./lib/identity-toolkit');

async function main() {
  const [, , uid, action] = process.argv;

  if (!uid || !action) {
    console.error('Usage: node scripts/set-custom-claims.js <uid> superAdmin|clear');
    process.exit(1);
  }

  if (action === 'superAdmin') {
    await setCustomClaims(uid, { superAdmin: true });
    console.log(`Set superAdmin claim on user ${uid}`);
    console.log('The user must sign out and sign back in for the claim to take effect.');
  } else if (action === 'clear') {
    await setCustomClaims(uid, {});
    console.log(`Cleared custom claims on user ${uid}`);
  } else {
    console.error(`Unknown action: ${action}. Use "superAdmin" or "clear".`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
