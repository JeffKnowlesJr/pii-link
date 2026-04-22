#!/usr/bin/env node

/**
 * Git SHA Capture Script
 *
 * Captures the current Git commit SHA, branch, and build time, and writes
 * them to .env.build.local — a separate file that is loaded by next.config.js
 * at build time. This deliberately does NOT touch .env.local so developer
 * Firebase keys are preserved across builds.
 *
 * Usage: node scripts/get-git-sha.js   (runs automatically via "npm run build")
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const BUILD_ENV_PATH = path.join(process.cwd(), '.env.build.local');

try {
  const gitSha = execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
  const shortSha = gitSha.substring(0, 7);
  const branch = execSync('git rev-parse --abbrev-ref HEAD', { encoding: 'utf8' }).trim();

  const envContent = [
    `NEXT_PUBLIC_COMMIT_HASH=${gitSha}`,
    `NEXT_PUBLIC_SHORT_COMMIT_HASH=${shortSha}`,
    `NEXT_PUBLIC_BRANCH=${branch}`,
    `NEXT_PUBLIC_BUILD_TIME=${new Date().toISOString()}`,
  ].join('\n') + '\n';

  fs.writeFileSync(BUILD_ENV_PATH, envContent);

  console.log('Git SHA captured:');
  console.log(`  Full SHA:  ${gitSha}`);
  console.log(`  Short SHA: ${shortSha}`);
  console.log(`  Branch:    ${branch}`);
  console.log(`  Written to: .env.build.local`);
} catch (error) {
  console.error('Could not capture Git SHA:', error.message);
  console.log('Using fallback build metadata.');

  const fallback = [
    'NEXT_PUBLIC_COMMIT_HASH=dev',
    'NEXT_PUBLIC_SHORT_COMMIT_HASH=dev',
    'NEXT_PUBLIC_BRANCH=unknown',
    `NEXT_PUBLIC_BUILD_TIME=${new Date().toISOString()}`,
  ].join('\n') + '\n';

  fs.writeFileSync(BUILD_ENV_PATH, fallback);
}
