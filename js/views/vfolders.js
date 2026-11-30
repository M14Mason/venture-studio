// Folder + drag-and-drop interactions shared by the sidebar and the Ventures page.
import { store, local, saveLocal } from '../store.js';
import { esc, icon, toast, popMenu, formModal, confirmBox } from '../ui.js';
import { on } from '../actions.js';
import { folderList, setFolders, moveVenture, UNFILED, SORTS, CLOSED, OUTCOMES, closeVenture, reopenVenture, autoOutcome } from '../core/folders.js';
import * as V from '../core/vault.js';

export const sortMode = () => local.vSort || 'manual';
export const isCollapsed = (where, name) => { const c = (local.collapsed || {})[where + ':' + name]; return c === undefined ? (where === 'side' && name === CLOSED) : !!c; };

export const sigDot = s => `<span class="sig sig-${s.color}" title="${esc(s.label)}"></span>`;

export const legend = () => `<div class="sig-legend"><span>${sigDot({ color: 'red', label: '' })}Needs attention</span><span>${sigDot({ color: 'yellow', label: '' })}In progress</span><span>${sigDot({ color: 'green', label: '' })}Live</span><span>${sigDot({ color: 'grey', label: '' })}Parked</span></div>`;

export const sortSelect = () => `<label class="small muted row gap-s">Sort <select class="input sm" data-change="vSort">${SORTS.map(([k, l]) => `<option value="${k}" ${sortMode() === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;

on('vSort', el => { saveLocal({ vSort: el.value }); store.emit('ui'); });
on('toggleFolder', el => { const k = el.dataset.where + ':' + el.dataset.folder; const c = { ...(local.collapsed || {}) }; c[k] = !isCollapsed(el.dataset.where, el.dataset.folder); saveLocal({ collapsed: c }); store.emit('ui'); });

function askName(title, value = '') {
  return new Promise(res => formModal({ title, fields: [{ key: 'name', label: 'Folder name', required: true, full: true, placeholder: 'e.g. Main bets' }], data: { name: value }, saveLabel: 'Save', onSave: vals => res(vals.name?.trim() || '') }));
}

on('newFolder', async el => {
  const name = await askName('New folder'); if (!name) return;
  if (folderList(store.vault).includes(name)) return toast('That folder already exists', { error: true });
  store.mutate(x => { setFolders(x, [...folderList(x), name]); if (el.dataset.v) moveVenture(x, el.dataset.v, { folder: name }); });
  toast(`Folder “${name}” created — drag ventures into it`);
});

on('folderMenu', el => {
  const name = el.dataset.folder;
  const fs = folderList(store.vault); const i = fs.indexOf(name);
  popMenu(el, [
    { label: 'Rename', icon: 'edit', run: async () => { const n = await askName('Rename folder', name); if (!n || n === name) return; store.mutate(x => { setFolders(x, folderList(x).map(f => f === name ? n : f)); for (const v of V.list(x, 'venture', v => v.folder === name)) V.patch(x, v.id, { folder: n }); }); } },
    i > 0 && { label: 'Move folder up', icon: 'back', run: () => store.mutate(x => { const a = folderList(x); [a[i - 1], a[i]] = [a[i], a[i - 1]]; setFolders(x, a); }) },
    i < fs.length - 1 && { label: 'Move folder down', icon: 'arrow', run: () => store.mutate(x => { const a = folderList(x); [a[i + 1], a[i]] = [a[i], a[i + 1]]; setFolders(x, a); }) },
    '-',
    { label: 'Delete folder (keeps ventures)', icon: 'trash', danger: true, run: async () => { if (!(await confirmBox(`Delete the folder “${name}”? Its ventures move to Unfiled.`, { ok: 'Delete folder' }))) return; store.mutate(x => { setFolders(x, folderList(x).filter(f => f !== name)); for (const v of V.list(x, 'venture', v => v.folder === name)) V.patch(x, v.id, { folder: '' }); }); } },
  ]);
});

on('vcardMenu', el => {
  const v = store.one(el.dataset.id); if (!v) return;
  const fs = folderList(store.vault).filter(f => f !== v.folder && f !== CLOSED && !f.startsWith(CLOSED + '/'));
  popMenu(el, [
    ...fs.map(f => ({ label: `Move to ${f}`, icon: 'layers', run: () => { store.mutate(x => moveVenture(x, v.id, { folder: f })); toast(`${v.name} → ${f}`); } })),
    v.folder && { label: 'Move to Unfiled', icon: 'layers', run: () => store.mutate(x => moveVenture(x, v.id, { folder: UNFILED })) },
    { label: 'New folder with this…', icon: 'plus', run: () => actionsNewFolder(v.id) },
    '-',
    v.closed ? { label: 'Reopen', icon: 'back', run: () => doReopen(v.id) } : { label: `Close → ${autoOutcome(store.vault, v)}`, icon: 'check', run: () => doClose(v.id) },
    ...(!v.closed ? Object.keys(OUTCOMES).filter(o => o !== autoOutcome(store.vault, v)).map(o => ({ label: `Close as ${o.toLowerCase()}`, icon: 'check', run: () => doClose(v.id, o) })) : []),
    '-',
    { label: v.attention ? 'Clear red flag' : 'Flag: needs attention', icon: 'flag', run: () => store.update(v.id, { attention: !v.attention }) },
    { label: v.focus ? 'Unpin focus' : 'Pin as focus', icon: 'star', run: () => store.update(v.id, { focus: !v.focus }) },
    { label: 'Edit', icon: 'edit', run: () => import('../schema.js').then(s => s.edit('venture', v)) },
  ]);
});
function actionsNewFolder(id) { const b = document.createElement('button'); b.dataset.v = id; import('../actions.js').then(a => a.actions.newFolder(b)); }

// ---------- drag and drop (mouse/trackpad) ----------
let dragId = null;
document.addEventListener('dragstart', e => {
  const el = e.target.closest?.('[data-drag-v]'); if (!el) return;
  dragId = el.dataset.dragV;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragId);
  requestAnimationFrame(() => el.classList.add('dragging'));
  document.body.classList.add('is-dragging');
});
document.addEventListener('dragend', () => { dragId = null; document.body.classList.remove('is-dragging'); document.querySelectorAll('.dragging,.drop-before,.drop-into').forEach(n => n.classList.remove('dragging', 'drop-before', 'drop-into')); });
function target(e) {
  const v = e.target.closest?.('[data-drag-v]');
  if (v && v.dataset.dragV !== dragId) return { el: v, before: v.dataset.dragV, folder: v.dataset.folder };
  const f = e.target.closest?.('[data-drop-folder]');
  if (f) return { el: f, before: null, folder: f.dataset.dropFolder };
  return null;
}
document.addEventListener('dragover', e => {
  if (!dragId) return;
  const t = target(e); if (!t) return;
  e.preventDefault(); e.dataTransfer.dropEffect = 'move';
  document.querySelectorAll('.drop-before,.drop-into').forEach(n => n !== t.el && n.classList.remove('drop-before', 'drop-into'));
  t.el.classList.add(t.before ? 'drop-before' : 'drop-into');
});
document.addEventListener('drop', e => {
  if (!dragId) return;
  const t = target(e); if (!t) return;
  e.preventDefault();
  const id = dragId; const v = store.one(id);
  const into = t.folder === CLOSED || t.folder.startsWith(CLOSED + '/');
  if (into) { if (!v?.closed) doClose(id, OUTCOMES[t.folder.split('/')[1]] ? t.folder.split('/')[1] : null); else store.mutate(x => { moveVenture(x, id, { folder: t.folder, beforeId: t.before }); const o = t.folder.split('/')[1]; if (OUTCOMES[o]) V.patch(x, id, { status: OUTCOMES[o].status, closed: { ...v.closed, outcome: o } }); }); return; }
  if (v?.closed) store.mutate(x => reopenVenture(x, id));
  store.mutate(x => moveVenture(x, id, { folder: t.folder, beforeId: t.before }));
  if (sortMode() !== 'manual') { saveLocal({ vSort: 'manual' }); store.emit('ui'); }
  if (v && (v.folder || UNFILED) !== t.folder) toast(`${v.name} → ${t.folder}`);
});

// ---------- close / reopen ----------
export function doClose(id, outcome = null) {
  const v = store.one(id); if (!v) return;
  const o = store.mutate(x => closeVenture(x, id, outcome));
  if (!o) return;
  toast(`${v.name} closed → ${CLOSED} / ${o}`, { action: { label: 'Undo', run: () => store.mutate(x => reopenVenture(x, id)) }, ms: 7000 });
}
export function doReopen(id) {
  const v = store.one(id); if (!v) return;
  store.mutate(x => reopenVenture(x, id));
  toast(`${v.name} reopened`);
}
on('closeVenture', el => doClose(el.dataset.id, el.dataset.outcome || null));
on('reopenVenture', el => doReopen(el.dataset.id));
