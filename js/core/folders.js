// Folders, ordering and the status light for ventures.
import { list, getProfile, patch, put, get } from './vault.js';
import { ventureHealth } from './insights.js';
import { notWorthIt } from './board.js';
import { logActivity, remove } from './vault.js';

export const CLOSED = 'Closed';
export const OUTCOMES = {
  Finished: { status: 'Completed', label: 'Finished', hint: 'Shipped and done — nothing left to do' },
  Shelved: { status: 'Archived', label: 'Shelved', hint: 'Stopped for now — might come back' },
  Killed: { status: 'Killed', label: 'Killed', hint: 'Not worth it — done for good' },
};
export const isClosed = v => !!v.closed || ['Completed', 'Archived', 'Killed'].includes(v.status);

// Pick the closed sub-folder automatically from what the venture looks like.
export function autoOutcome(vault, v) {
  if (['Live', 'Active', 'Completed'].includes(v.status)) return 'Finished';
  const kill = notWorthIt(vault).some(f => f.kind === 'venture' && f.ventureId === v.id && f.verdict === 'Kill');
  const dead = list(vault, 'assumption', a => a.ventureId === v.id && a.status === 'Invalidated' && a.risk === 'High').length;
  if (kill || dead || ['Idea', 'Validating'].includes(v.status)) return 'Killed';
  return 'Shelved';
}

export function closeVenture(vault, id, outcome = null) {
  const v = get(vault, id); if (!v || v.closed) return null;
  const o = outcome || autoOutcome(vault, v);
  const folder = `${CLOSED}/${o}`;
  const prev = { status: v.status, folder: v.folder || '', focus: !!v.focus, priority: v.priority };
  setFolders(vault, folderList(vault).includes(CLOSED) ? folderList(vault) : [...folderList(vault), CLOSED]);
  patch(vault, id, { closed: { at: new Date().toISOString(), outcome: o, prev }, status: OUTCOMES[o].status, folder, focus: false, attention: false });
  for (const t of list(vault, 'task', t => t.ventureId === id && t.status !== 'done')) patch(vault, t.id, { parked: true, today: false });
  for (const c of list(vault, 'content', c => c.ventureId === id && c.status !== 'Published' && c.autopilot)) remove(vault, c.id);
  logActivity(vault, `Closed (${o.toLowerCase()})`, { ventureId: id, kind: 'venture' });
  return o;
}

export function reopenVenture(vault, id) {
  const v = get(vault, id); if (!v) return;
  const p = v.closed?.prev || {};
  patch(vault, id, { closed: null, status: p.status && !['Completed', 'Archived', 'Killed'].includes(p.status) ? p.status : 'Building', folder: p.folder || '', focus: !!p.focus });
  for (const t of list(vault, 'task', t => t.ventureId === id && t.parked)) patch(vault, t.id, { parked: false });
  logActivity(vault, 'Reopened', { ventureId: id, kind: 'venture' });
}

export const UNFILED = 'Unfiled';

export function folderList(vault) {
  const named = [...(getProfile(vault).folders || [])];
  for (const v of list(vault, 'venture')) if (v.folder && !named.includes(v.folder)) named.push(v.folder);
  for (const n of [...named]) if (n.includes('/') && !named.includes(n.split('/')[0])) named.push(n.split('/')[0]);
  return named;
}

export function setFolders(vault, folders) {
  const clean = [...new Set(folders.map(f => String(f).trim()).filter(Boolean))];
  return get(vault, 'profile') ? patch(vault, 'profile', { folders: clean }) : put(vault, 'profile', { folders: clean });
}

const PRI = { Critical: 0, High: 1, Medium: 2, Low: 3 };
const SIG = { red: 0, yellow: 1, green: 2, grey: 3 };
export const SORTS = [['manual', 'My order'], ['signal', 'Needs attention'], ['priority', 'Priority'], ['recent', 'Recently touched'], ['name', 'Name']];

export function sortVentures(vault, vs, mode = 'manual') {
  const sig = mode === 'signal' ? signals(vault) : null;
  return [...vs].sort((a, b) => {
    if (mode === 'name') return a.name.localeCompare(b.name);
    if (mode === 'priority') return (PRI[a.priority] ?? 2) - (PRI[b.priority] ?? 2) || a.name.localeCompare(b.name);
    if (mode === 'recent') return (ventureHealth(vault, a).idle - ventureHealth(vault, b).idle);
    if (mode === 'signal') return SIG[sig[a.id].color] - SIG[sig[b.id].color] || (PRI[a.priority] ?? 2) - (PRI[b.priority] ?? 2);
    return (a.order ?? 1e6) - (b.order ?? 1e6) || (PRI[a.priority] ?? 2) - (PRI[b.priority] ?? 2) || a.name.localeCompare(b.name);
  });
}

// Group ventures into folders, in folder order; empty folders are kept so you can drop into them.
export function grouped(vault, vs, mode = 'manual') {
  const folders = folderList(vault);
  const out = folders.map(name => ({ name, items: [] }));
  const un = { name: UNFILED, items: [] };
  for (const v of vs) (out.find(g => g.name === v.folder) || un).items.push(v);
  for (const g of out) g.items = sortVentures(vault, g.items, mode);
  un.items = sortVentures(vault, un.items, mode);
  // Nest "Parent/Child" folders under their parent; children follow the parent in a fixed order.
  const top = out.filter(g => !g.name.includes('/'));
  const kids = out.filter(g => g.name.includes('/') && g.items.length);
  const order = Object.keys(OUTCOMES);
  const res = [];
  const parents = [...top.map(g => g.name), ...kids.map(k => k.name.split('/')[0])].filter((x, i, a) => a.indexOf(x) === i);
  for (const p of parents) {
    const g = top.find(t => t.name === p) || { name: p, items: [] };
    const ch = kids.filter(k => k.name.split('/')[0] === p).sort((a, b) => order.indexOf(a.name.split('/')[1]) - order.indexOf(b.name.split('/')[1]) || a.name.localeCompare(b.name));
    if (!g.items.length && !ch.length && p === CLOSED) continue;
    res.push({ ...g, depth: 0, label: p, total: g.items.length + ch.reduce((s, k) => s + k.items.length, 0), hasKids: ch.length > 0 });
    for (const k of ch) res.push({ ...k, depth: 1, parent: p, label: k.name.split('/')[1] });
  }
  return un.items.length ? [...res.filter(g => g.name !== CLOSED && g.parent !== CLOSED), un, ...res.filter(g => g.name === CLOSED || g.parent === CLOSED)] : res;
}

// Status light: red = needs you now, yellow = in progress, green = live and fine, grey = parked.
export function signals(vault) {
  const flags = notWorthIt(vault);
  const out = {};
  for (const v of list(vault, 'venture')) out[v.id] = signal(vault, v, flags);
  return out;
}

export function signal(vault, v, flags = null) {
  if (['Paused', 'Archived', 'Completed', 'Killed'].includes(v.status)) return { color: 'grey', label: v.status || 'Parked' };
  const h = ventureHealth(vault, v);
  const red = [];
  if (h.overdue) red.push(`${h.overdue} overdue task${h.overdue > 1 ? 's' : ''}`);
  const urgent = list(vault, 'task', t => t.ventureId === v.id && t.status !== 'done' && (t.priority === 'Critical' || (t.priority === 'High' && t.flag)));
  if (urgent.length) red.push(`${urgent.length} critical task${urgent.length > 1 ? 's' : ''}`);
  if (h.neglected && ['Critical', 'High'].includes(v.priority)) red.push(`untouched ${Math.floor(h.idle)} days`);
  const f = (flags || notWorthIt(vault)).find(x => x.kind === 'venture' && x.ventureId === v.id && x.severity >= 3);
  if (f) red.push(`advisor: ${f.verdict.toLowerCase()}`);
  if (v.attention) red.push('flagged by you');
  if (red.length) return { color: 'red', label: 'Needs attention — ' + red.join(', ') };
  if (['Live', 'Active'].includes(v.status)) return { color: 'green', label: `${v.status} · ${h.label.toLowerCase()}` };
  return { color: 'yellow', label: `${v.status || 'In progress'} — not done yet` };
}

// Move a venture to a folder and position (before another venture, or at the end).
export function moveVenture(vault, id, { folder, beforeId = null, mode = 'manual' }) {
  const v = get(vault, id); if (!v) return;
  const target = folder === UNFILED ? '' : folder;
  const peers = sortVentures(vault, list(vault, 'venture', x => (x.folder || '') === target && x.id !== id), 'manual');
  const idx = beforeId ? peers.findIndex(x => x.id === beforeId) : -1;
  peers.splice(idx < 0 ? peers.length : idx, 0, v);
  peers.forEach((x, i) => { const changes = { order: (i + 1) * 10 }; if (x.id === id) changes.folder = target; if (x.order !== changes.order || x.id === id) patch(vault, x.id, changes); });
}
