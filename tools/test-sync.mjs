// Run: node tools/test-sync.mjs — exercises the GitHub sync engine against an in-memory fake of the
// GitHub contents API (sha-based optimistic concurrency), simulating two devices.
import assert from 'node:assert/strict';
import { createVault, put, patch, list, clone } from '../js/core/vault.js';
import { randomSecret, decodeSyncCode, encodeSyncCode } from '../js/core/crypto.js';
import { syncVault, pull } from '../js/core/remote.js';

let file = null, shaN = 0, puts = 0, conflicts = 0, racer = null;
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url);
  const json = (status, body) => ({ ok: status < 300, status, json: async () => body });
  if (opts.headers?.Authorization !== 'Bearer tok') return json(401, { message: 'Bad credentials' });
  if (u.pathname === '/repos/me/data') return json(200, { private: true, full_name: 'me/data' });
  if (u.pathname === '/repos/me/data/contents/vault.json') {
    if (!opts.method || opts.method === 'GET') return file ? json(200, { content: file.content, encoding: 'base64', sha: file.sha }) : json(404, {});
    const body = JSON.parse(opts.body);
    if (racer) { const r = racer; racer = null; await r(); }  // another device sneaks in a write
    if ((file && body.sha !== file.sha) || (!file && body.sha)) { conflicts++; return json(409, { message: 'sha mismatch' }); }
    puts++; file = { content: body.content, sha: 's' + (++shaN) };
    return json(200, { content: { sha: file.sha } });
  }
  return json(404, {});
};

const cfg = decodeSyncCode(encodeSyncCode({ owner: 'me', repo: 'data', token: 'tok', secret: randomSecret() }));

// Device A creates data and syncs
let A = createVault();
const v = put(A, 'venture', { name: 'Acme' });
A = (await syncVault(cfg, A)).vault;
assert.equal(puts, 1);
assert.ok(!Buffer.from(file.content, 'base64').toString().includes('Acme'), 'remote must be ciphertext');

// Device B joins with empty vault → pulls everything
let B = (await syncVault(cfg, createVault())).vault;
assert.equal(list(B, 'venture')[0].name, 'Acme');

// Both edit offline, then sync — no data lost
put(A, 'task', { title: 'from A', ventureId: v.id });
await new Promise(r => setTimeout(r, 3));
put(B, 'task', { title: 'from B', ventureId: v.id });
patch(B, v.id, { status: 'Live' });
A = (await syncVault(cfg, A)).vault;
B = (await syncVault(cfg, B)).vault;
A = (await syncVault(cfg, A)).vault;
assert.deepEqual(list(A, 'task').map(t => t.title).sort(), ['from A', 'from B']);
assert.equal(A.records[v.id].status, 'Live');

// Race: another device writes between our pull and push → 409 → retry merges both
racer = async () => { const { vault: remote } = await pull(cfg); const c = clone(remote); put(c, 'note', { title: 'racer note' }); const { encryptJSON } = await import('../js/core/crypto.js'); file = { content: Buffer.from(JSON.stringify(await encryptJSON(c, cfg.secret))).toString('base64'), sha: 's' + (++shaN) }; };
put(A, 'idea', { title: 'idea during race' });
A = (await syncVault(cfg, A)).vault;
assert.equal(conflicts, 1);
const { vault: final } = await pull(cfg);
assert.equal(list(final, 'note').length, 1);
assert.equal(list(final, 'idea').length, 1);

// No-op sync doesn't push
const before = puts;
await syncVault(cfg, final);
assert.equal(puts, before);

// Wrong token is reported clearly
await assert.rejects(syncVault({ ...cfg, token: 'nope' }, A), /token/i);
console.log('sync tests passed (puts:', puts, 'conflicts handled:', conflicts + ')');
