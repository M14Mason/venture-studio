// Remote storage: one encrypted JSON file in a PRIVATE GitHub repository,
// read/written through the GitHub REST API (CORS-enabled, free, no server to run).
// Shared by the PWA and the Claude Code CLI.

import { encryptJSON, decryptJSON, utf8ToB64, b64ToUtf8 } from './crypto.js';
import { merge } from './vault.js';

const API = 'https://api.github.com';

function headers(cfg, extra = {}) {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${cfg.token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    ...extra,
  };
}

const contentsUrl = cfg => `${API}/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${cfg.path.split('/').map(encodeURIComponent).join('/')}`;

async function ghError(res, what) {
  let msg = '';
  try { msg = (await res.json()).message || ''; } catch { /* ignore */ }
  if (res.status === 401) return new Error(`GitHub rejected the token (${what}). It may have expired — create a new token and a new sync code.`);
  if (res.status === 403) return new Error(`GitHub denied access (${what}): ${msg || 'token lacks Contents read/write on this repo'}.`);
  if (res.status === 404) return new Error(`Repository not found (${what}). Check the repo name and that the token can access it.`);
  return new Error(`GitHub ${res.status} during ${what}: ${msg}`);
}

export async function checkAccess(cfg) {
  const res = await fetch(`${API}/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`, { headers: headers(cfg), cache: 'no-store' });
  if (!res.ok) throw await ghError(res, 'repository check');
  const j = await res.json();
  return { private: !!j.private, fullName: j.full_name };
}

// Returns { envelope|null, sha|null }
export async function pullRaw(cfg) {
  const res = await fetch(contentsUrl(cfg) + `?t=${Date.now()}`, { headers: headers(cfg), cache: 'no-store' });
  if (res.status === 404) {
    // Either the file doesn't exist yet (fine) or the repo isn't reachable.
    await checkAccess(cfg);
    return { envelope: null, sha: null };
  }
  if (!res.ok) throw await ghError(res, 'download');
  const j = await res.json();
  let text;
  if (j.content && j.encoding === 'base64') text = b64ToUtf8(j.content);
  else {
    // Files over 1 MB: fetch the blob.
    const r2 = await fetch(`${API}/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/git/blobs/${j.sha}`, { headers: headers(cfg), cache: 'no-store' });
    if (!r2.ok) throw await ghError(r2, 'download (blob)');
    text = b64ToUtf8((await r2.json()).content);
  }
  return { envelope: JSON.parse(text), sha: j.sha };
}

export async function pushRaw(cfg, envelope, sha, message) {
  const body = { message: message || `vault update ${new Date().toISOString()}`, content: utf8ToB64(JSON.stringify(envelope)) };
  if (sha) body.sha = sha;
  const res = await fetch(contentsUrl(cfg), { method: 'PUT', headers: headers(cfg, { 'Content-Type': 'application/json' }), body: JSON.stringify(body) });
  if (res.status === 409 || res.status === 422) return { conflict: true };
  if (!res.ok) throw await ghError(res, 'upload');
  const j = await res.json();
  return { sha: j.content.sha };
}

export async function pull(cfg) {
  const { envelope, sha } = await pullRaw(cfg);
  if (!envelope) return { vault: null, sha: null };
  return { vault: await decryptJSON(envelope, cfg.secret), sha };
}

// Full sync: pull → merge with local → push if anything differs. Retries on races.
// Returns { vault: merged, sha, pushed, pulledChanges }
export async function syncVault(cfg, local, { message, attempts = 4 } = {}) {
  for (let i = 0; i < attempts; i++) {
    const { vault: remote, sha } = await pull(cfg);
    const merged = merge(local, remote);
    const remoteSame = remote && sameRecords(merged, remote);
    const localSame = sameRecords(merged, local);
    if (remoteSame) return { vault: merged, sha, pushed: false, pulledChanges: !localSame };
    const env = await encryptJSON(merged, cfg.secret);
    const res = await pushRaw(cfg, env, sha, message);
    if (res.conflict) { local = merged; continue; }
    return { vault: merged, sha: res.sha, pushed: true, pulledChanges: !localSame };
  }
  throw new Error('Sync kept colliding with another device. Try again in a moment.');
}

function sameRecords(a, b) {
  const ka = Object.keys(a.records), kb = Object.keys(b.records);
  if (ka.length !== kb.length) return false;
  for (const k of ka) {
    const x = a.records[k], y = b.records[k];
    if (!y || x.updatedAt !== y.updatedAt || !!x.deleted !== !!y.deleted) return false;
  }
  return true;
}
