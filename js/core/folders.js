// Folders, ordering and the status light for ventures.
import { list, getProfile, patch, put, get } from './vault.js';
import { ventureHealth } from './insights.js';
import { notWorthIt } from './board.js';

export const UNFILED = 'Unfiled';

export function folderList(vault) {
  const named = [...(getProfile(vault).folders || [])];
  for (const v of list(vault, 'venture')) if (v.folder && !named.includes(v.folder)) named.push(v.folder);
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
  return un.items.length ? [...out, un] : out;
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
