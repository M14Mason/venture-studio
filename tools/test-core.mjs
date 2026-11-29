// Run: node tools/test-core.mjs  — sanity tests for the shared core (no network).
import assert from 'node:assert/strict';
import { createVault, put, patch, remove, merge, list, findVenture, clone } from '../js/core/vault.js';
import { encryptJSON, decryptJSON, encodeSyncCode, decodeSyncCode, randomSecret } from '../js/core/crypto.js';
import { parsePackets, applyPacket, planPacket, alreadyApplied } from '../js/core/packets.js';
import { buildBrief } from '../js/core/brief.js';
import { observations, focusRanking, latestMetrics } from '../js/core/insights.js';
import { weekKey, similarity } from '../js/core/util.js';

let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log('  ✓', name); };

await t('similarity', () => {
  assert.ok(similarity('fox & hound', 'Fox and Hound') > 0.8);
  assert.ok(similarity('Acme', 'ORBIT') < 0.4);
});

await t('crud + merge LWW + tombstones', async () => {
  const a = createVault();
  const v = put(a, 'venture', { name: 'Acme', priority: 'High', status: 'Building' });
  const b = clone(a);
  await new Promise(r => setTimeout(r, 5));
  patch(b, v.id, { status: 'Live' });
  put(a, 'task', { ventureId: v.id, title: 'Ship onboarding' });
  const m = merge(a, b);
  assert.equal(m.records[v.id].status, 'Live');
  assert.equal(list(m, 'task').length, 1);
  remove(b, v.id);
  const m2 = merge(m, b);
  assert.equal(list(m2, 'venture').length, 0);
});

await t('encrypt / decrypt / sync code', async () => {
  const secret = randomSecret();
  const v = createVault(); put(v, 'note', { title: 'secret note', body: 'x'.repeat(5000) });
  const env = await encryptJSON(v, secret);
  assert.ok(!JSON.stringify(env).includes('secret note'));
  const back = await decryptJSON(env, secret);
  assert.deepEqual(back, v);
  await assert.rejects(decryptJSON(env, randomSecret()));
  const code = encodeSyncCode({ owner: 'me', repo: 'data', token: 'github_pat_x', secret });
  assert.deepEqual(decodeSyncCode(code), { owner: 'me', repo: 'data', token: 'github_pat_x', secret, path: 'vault.json' });
});

await t('packet parse + apply', () => {
  const v = createVault();
  put(v, 'venture', { name: 'Fox and Hound', priority: 'Medium', status: 'Building' });
  put(v, 'task', { ventureId: findVenture(v, 'fox and hound').id, title: 'Draft pricing page', status: 'todo' });
  const text = `Sure! Here you go:\n\n\`\`\`venture-studio\n${JSON.stringify({ vs: 1, summary: 'pricing call', ops: [
    { op: 'decision', venture: 'Fox & Hound', title: 'Charge $29/mo', rationale: 'anchors against agencies' },
    { op: 'complete', venture: 'fox and hound', title: 'draft the pricing page' },
    { op: 'task', venture: 'Fox and Hound', title: 'Email 5 beta users', due: '+3d', priority: 'high' },
    { op: 'metric', venture: 'Fox and Hound', users: 12, waitlist: 140 },
    { op: 'memory', title: 'Prefers blunt feedback', category: 'Preference' },
    { op: 'note', venture: 'Unknown Co', title: 'orphan' },
  ] })}\n\`\`\`\nDone.`;
  const ps = parsePackets(text);
  assert.equal(ps.length, 1);
  const plan = planPacket(v, ps[0]);
  assert.equal(plan[5].needsVenture, true);
  const res = applyPacket(v, ps[0]);
  assert.equal(res.filter(r => r.ok).length, 6, JSON.stringify(res));
  assert.equal(list(v, 'task', x => x.status === 'done').length, 1);
  assert.equal(list(v, 'decision').length, 1);
  assert.ok(alreadyApplied(v, ps[0]));
  assert.equal(latestMetrics(v, findVenture(v, 'Fox and Hound').id).waitlist, 140);
  // raw array + bare json
  assert.equal(parsePackets('[{"op":"idea","title":"x"}]').length, 1);
  assert.equal(parsePackets('hello world').length, 0);
});

await t('brief + insights', () => {
  const v = createVault();
  const m = put(v, 'venture', { name: 'Acme', priority: 'High', status: 'Building', stage: 'Build', updatedAt: '2020-01-01' });
  v.records[m.id].updatedAt = '2020-01-01T00:00:00.000Z';
  put(v, 'goal', { title: 'Ship beta', week: weekKey() });
  const md = buildBrief(v);
  assert.ok(md.includes('### Acme'));
  const obs = observations(v);
  assert.ok(obs.some(o => o.title.includes('going quiet')));
  assert.equal(focusRanking(v)[0].venture.name, 'Acme');
});

console.log(`\n${n} core tests passed`);
