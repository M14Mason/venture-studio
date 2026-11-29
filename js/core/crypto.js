// End-to-end encryption for the synced vault (AES-256-GCM, WebCrypto).
// Works identically in browsers and Node 18+ (globalThis.crypto.subtle).
// The storage provider (a private GitHub repo) only ever sees ciphertext.

const subtle = () => globalThis.crypto.subtle;
const te = new TextEncoder();
const td = new TextDecoder();

export function bytesToB64(bytes) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(s);
}

export function b64ToBytes(b64) {
  const s = atob(b64.replace(/\s+/g, ''));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export const b64url = b64 => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64url = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return s; };

export function utf8ToB64(str) { return bytesToB64(te.encode(str)); }
export function b64ToUtf8(b64) { return td.decode(b64ToBytes(b64)); }

export function randomSecret() {
  const a = new Uint8Array(32);
  globalThis.crypto.getRandomValues(a);
  return b64url(bytesToB64(a));
}

async function keyFrom(secret) {
  const raw = b64ToBytes(unb64url(secret));
  const material = await subtle().digest('SHA-256', raw); // normalise length
  return subtle().importKey('raw', material, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function streamBytes(bytes, Stream, fmt) {
  const s = new Blob([bytes]).stream().pipeThrough(new Stream(fmt));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
const canGzip = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

export async function encryptJSON(obj, secret) {
  const key = await keyFrom(secret);
  let data = te.encode(JSON.stringify(obj));
  let z = false;
  if (canGzip()) { data = await streamBytes(data, CompressionStream, 'gzip'); z = true; }
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, data));
  return { pvs: 1, alg: 'AES-GCM', z, iv: bytesToB64(iv), ct: bytesToB64(ct), at: new Date().toISOString() };
}

export async function decryptJSON(env, secret) {
  if (!env || env.pvs !== 1) throw new Error('Not a Venture Studio vault');
  const key = await keyFrom(secret);
  let data;
  try {
    data = new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: b64ToBytes(env.iv) }, key, b64ToBytes(env.ct)));
  } catch {
    throw new Error('Could not decrypt — the sync code does not match this vault.');
  }
  if (env.z) data = await streamBytes(data, DecompressionStream, 'gzip');
  return JSON.parse(td.decode(data));
}

// Sync code: everything a device needs, in one pasteable string.
//   VS1-<base64url(JSON{o,r,t,k,p})>
//   o/r = GitHub owner/repo (private), t = fine-grained token scoped to that repo,
//   k = encryption secret, p = file path in the repo.
export function encodeSyncCode({ owner, repo, token, secret, path = 'vault.json' }) {
  return 'VS1-' + b64url(utf8ToB64(JSON.stringify({ o: owner, r: repo, t: token, k: secret, p: path })));
}

export function decodeSyncCode(code) {
  code = String(code || '').trim();
  if (!code.startsWith('VS1-')) throw new Error('That is not a Venture Studio sync code (should start with VS1-).');
  let j;
  try { j = JSON.parse(b64ToUtf8(unb64url(code.slice(4)))); } catch { throw new Error('Sync code is damaged — copy it again.'); }
  if (!j.o || !j.r || !j.t || !j.k) throw new Error('Sync code is incomplete.');
  return { owner: j.o, repo: j.r, token: j.t, secret: j.k, path: j.p || 'vault.json' };
}
