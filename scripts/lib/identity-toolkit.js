/**
 * Lightweight Identity Toolkit REST client.
 *
 * Calls the Google Identity Toolkit v3 API using a gcloud access token,
 * with X-Goog-User-Project set to avoid quota-project issues that break
 * firebase-admin with user-type ADC credentials.
 */

const { execSync } = require('child_process');
const https = require('https');

const PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.GOOGLE_CLOUD_PROJECT ||
  'YOUR_PROJECT_ID';

function getAccessToken() {
  return execSync('gcloud auth print-access-token', {
    encoding: 'utf-8',
    stdio: ['pipe', 'pipe', 'pipe'],
  }).trim();
}

function apiCall(path, body) {
  const token = getAccessToken();
  const data = JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: 'www.googleapis.com',
        path,
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'X-Goog-User-Project': PROJECT_ID,
          'Content-Length': Buffer.byteLength(data),
        },
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          if (res.statusCode >= 400) {
            reject(new Error(`HTTP ${res.statusCode}: ${body}`));
          } else {
            resolve(JSON.parse(body));
          }
        });
      }
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function listUsers() {
  const result = await apiCall(
    '/identitytoolkit/v3/relyingparty/downloadAccount',
    { maxResults: 500, targetProjectId: PROJECT_ID }
  );
  return (result.users || []).map((u) => ({
    uid: u.localId,
    email: u.email || '',
    displayName: (u.displayName || '').trim(),
    disabled: !!u.disabled,
  }));
}

async function setCustomClaims(uid, claims) {
  await apiCall(
    '/identitytoolkit/v3/relyingparty/setAccountInfo',
    { localId: uid, customAttributes: JSON.stringify(claims) }
  );
}

module.exports = { listUsers, setCustomClaims, PROJECT_ID };
