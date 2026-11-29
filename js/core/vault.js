// The vault: one flat map of records keyed by id. Every record has
// { id, type, createdAt, updatedAt, deleted? }. Flat + last-writer-wins per record
// makes multi-device merging trivial and conflict-free for a single person.

import { uid, nowISO, similarity } from './util.js';

export const SCHEMA_VERSION = 1;

export const TYPES = [
  'venture', 'task', 'milestone', 'goal', 'note', 'decision', 'assumption', 'metric',
  'idea', 'problem', 'research', 'memory', 'person', 'campaign', 'content', 'experiment',
  'review', 'activity', 'inbox', 'profile',
];

const PREFIX = {
  venture: 'v_', task: 't_', milestone: 'ms_', goal: 'g_', note: 'n_', decision: 'd_',
  assumption: 'as_', metric: 'm_', idea: 'i_', problem: 'p_', research: 'r_', memory: 'mem_',
  person: 'pp_', campaign: 'c_', content: 'ct_', experiment: 'x_', review: 'rv_',
  activity: 'a_', inbox: 'in_', profile: 'profile',
};

export function createVault() {
  return { schema: SCHEMA_VERSION, records: {}, meta: { createdAt: nowISO() } };
}

export function isLive(r) { return r && !r.deleted; }

export function list(vault, type, filter) {
  const out = [];
  for (const id in vault.records) {
    const r = vault.records[id];
    if (r.deleted || r.type !== type) continue;
    if (filter && !filter(r)) continue;
    out.push(r);
  }
  return out;
}

export function get(vault, id) {
  const r = vault.records[id];
  return r && !r.deleted ? r : null;
}

// Monotonic timestamp so two writes in the same ms still order correctly.
let lastTs = 0;
function stamp() {
  let t = Date.now();
  if (t <= lastTs) t = lastTs + 1;
  lastTs = t;
  return new Date(t).toISOString();
}

export function put(vault, type, data = {}) {
  const ts = stamp();
  const id = data.id || (type === 'profile' ? 'profile' : uid(PREFIX[type] || 'x_'));
  const prev = vault.records[id];
  const rec = { ...(prev && !prev.deleted ? prev : {}), ...data, id, type, updatedAt: ts };
  if (!rec.createdAt) rec.createdAt = ts;
  delete rec.deleted;
  vault.records[id] = rec;
  return rec;
}

export function patch(vault, id, changes) {
  const prev = get(vault, id);
  if (!prev) return null;
  const rec = { ...prev, ...changes, id, type: prev.type, updatedAt: stamp() };
  vault.records[id] = rec;
  return rec;
}

export function remove(vault, id) {
  const prev = vault.records[id];
  if (!prev) return;
  vault.records[id] = { id, type: prev.type, deleted: true, createdAt: prev.createdAt, updatedAt: stamp() };
}

// Remove a venture and everything attached to it.
export function removeCascade(vault, id) {
  for (const rid in vault.records) {
    const r = vault.records[rid];
    if (!r.deleted && (r.ventureId === id)) remove(vault, rid);
  }
  remove(vault, id);
}

export function logActivity(vault, text, { ventureId = null, kind = 'log', source = 'app', refId = null } = {}) {
  return put(vault, 'activity', { text, ventureId, kind, source, refId, at: nowISO() });
}

// Last-writer-wins merge, per record. Pure: returns a new vault.
export function merge(a, b) {
  if (!a) return clone(b);
  if (!b) return clone(a);
  const out = { schema: Math.max(a.schema || 1, b.schema || 1), records: {}, meta: { ...(b.meta || {}), ...(a.meta || {}) } };
  const ids = new Set([...Object.keys(a.records || {}), ...Object.keys(b.records || {})]);
  for (const id of ids) {
    const x = a.records[id], y = b.records[id];
    if (!x) out.records[id] = y;
    else if (!y) out.records[id] = x;
    else if (x.updatedAt > y.updatedAt) out.records[id] = x;
    else if (y.updatedAt > x.updatedAt) out.records[id] = y;
    else out.records[id] = JSON.stringify(x) >= JSON.stringify(y) ? x : y;
  }
  return out;
}

export function clone(v) { return JSON.parse(JSON.stringify(v)); }

// Drop tombstones older than `days` and cap the activity log so the vault stays small.
export function compact(vault, { tombstoneDays = 120, maxActivity = 1500 } = {}) {
  const cutoff = new Date(Date.now() - tombstoneDays * 86400000).toISOString();
  for (const id in vault.records) {
    const r = vault.records[id];
    if (r.deleted && r.updatedAt < cutoff) delete vault.records[id];
  }
  const acts = list(vault, 'activity').sort((p, q) => (q.at || '').localeCompare(p.at || ''));
  for (const a of acts.slice(maxActivity)) delete vault.records[a.id];
  return vault;
}

export function fingerprint(vault) {
  // Cheap change detector: count + max updatedAt.
  let n = 0, max = '';
  for (const id in vault.records) { n++; const u = vault.records[id].updatedAt || ''; if (u > max) max = u; }
  return `${n}:${max}`;
}

export function findVenture(vault, nameOrId) {
  if (!nameOrId) return null;
  const direct = get(vault, nameOrId);
  if (direct && direct.type === 'venture') return direct;
  let best = null, score = 0;
  for (const v of list(vault, 'venture')) {
    const cands = [v.name, ...(v.aliases || [])];
    for (const c of cands) {
      const s = similarity(nameOrId, c);
      if (s > score) { score = s; best = v; }
    }
  }
  return score >= 0.6 ? best : null;
}

export function ventureName(vault, id) {
  const v = id && get(vault, id);
  return v ? v.name : '';
}

export function getProfile(vault) {
  return get(vault, 'profile') || { id: 'profile', type: 'profile', name: '', bio: '', interests: '', skills: '', goals: '', style: '' };
}
