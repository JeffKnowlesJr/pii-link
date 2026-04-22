#!/usr/bin/env node
/**
 * List all Firebase Auth users.
 *
 * Usage:  node scripts/list-auth-users.js
 *   (or)  npm run auth:users:list
 *
 * Requires: gcloud auth login
 */

const { listUsers } = require('./lib/identity-toolkit');

async function main() {
  const users = await listUsers();
  console.table(users);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
