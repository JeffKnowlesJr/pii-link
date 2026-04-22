/** @type {import('next').NextConfig} */
const fs = require('fs');
const path = require('path');

// Load build-time metadata written by scripts/get-git-sha.js.
// This file is gitignored (.env*.local) and must not be confused with .env.local,
// which holds developer Firebase keys and is never touched by the build script.
const buildEnvPath = path.join(__dirname, '.env.build.local');
if (fs.existsSync(buildEnvPath)) {
  fs.readFileSync(buildEnvPath, 'utf8')
    .split('\n')
    .forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const eq = trimmed.indexOf('=');
      if (eq === -1) return;
      const key = trimmed.slice(0, eq);
      const value = trimmed.slice(eq + 1);
      if (!process.env[key]) process.env[key] = value;
    });
}

const withPWA = require('next-pwa')({
  dest: 'public',
  disable: process.env.NODE_ENV === 'development',
  register: true,
  skipWaiting: true,
  // Static export requires the service worker to be a static file;
  // next-pwa generates sw.js in the public/ dir which is included in the export.
  buildExcludes: [/middleware-manifest\.json$/],
});

const nextConfig = withPWA({
  reactStrictMode: true,
  output: 'export',
});

module.exports = nextConfig;
