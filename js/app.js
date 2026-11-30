// Shell: router, navigation, global actions, command palette, capture, boot.
import { store, sync, local, saveLocal, loadStore, startSyncLoop } from './store.js';
import { icon, esc, $, $$, modal, toast, popMenu, ventureIcon, vColor } from './ui.js';
import { edit, typeLabel } from './schema.js';
import { parsePackets } from './core/packets.js';
import { nowISO, todayISO, relTime, norm } from './core/util.js';
import * as V from './core/vault.js';
import { latestMetrics } from './core/insights.js';

import * as home from './views/home.js';
import * as ventures from './views/ventures.js';
import * as execute from './views/execute.js';
import * as marketing from './views/marketing.js';
import * as discover from './views/discover.js';
import * as research from './views/research.js';
import * as advisor from './views/advisor.js';
import * as memory from './views/memory.js';
import * as bridge from './views/bridge.js';
import * as settings from './views/settings.js';
import * as welcome from './views/welcome.js';
import * as connectors from './views/connectors.js';

import { actions, on } from './actions.js';
import { signals, grouped, UNFILED } from './core/folders.js';
import { sigDot, sortMode, isCollapsed } from './views/vfolders.js';

const NAV = [
  { id: 'home', label: 'Today', icon: 'home', href: '#/' },
  { id: 'ventures', label: 'Ventures', icon: 'ventures', href: '#/ventures' },
  { id: 'execute', label: 'Execute', icon: 'execute', href: '#/execute' },
  { id: 'marketing', label: 'Marketing', icon: 'marketing', href: '#/marketing' },
  { id: 'discover', label: 'Discover', icon: 'discover', href: '#/discover' },
  { id: 'research', label: 'Research', icon: 'research', href: '#/research' },
  { id: 'advisor', label: 'Advisor', icon: 'advisor', href: '#/advisor' },
  { id: 'memory', label: 'Memory', icon: 'memory', href: '#/memory' },
  { id: 'bridge', label: 'Claude Bridge', icon: 'bridge', href: '#/bridge' },
  { id: 'connectors', label: 'Connectors', icon: 'link', href: '#/connectors' },
];

const ROUTES = { '': home, ventures, v: ventures, execute, marketing, discover, research, advisor, memory, bridge, settings, connectors };

function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  const q = Object.fromEntries(new URLSearchParams(query));
  return { name: parts[0] || '', parts, q };
}

let current = null;
export function render(reason) {
  if (!store.ready) return;
  const root = $('#app');
  if (showWelcome()) { root.innerHTML = welcome.render(); welcome.after?.(root); current = 'welcome'; return; }
  const route = parseRoute();
  const view = ROUTES[route.name] || home;
  const sameView = current === location.hash && reason;
  const scrollY = window.scrollY;
  if (!$('.app', root)) root.innerHTML = shell();
  $('.side', root).innerHTML = sidebar(route);
  $('.mobile-nav', root).innerHTML = mobileNav(route);
  $('.crumbs', root).innerHTML = (view.crumbs?.(route) || [])
    .map((c, i, a) => i === a.length - 1 ? `<b>${esc(c.label)}</b>` : `<a href="${c.href}">${esc(c.label)}</a><span>/</span>`).join('');
  const viewEl = $('.view', root);
  viewEl.innerHTML = view.render(route);
  if (!sameView) { viewEl.style.animation = 'none'; viewEl.offsetHeight; viewEl.style.animation = ''; }
  view.after?.(viewEl, route);
  if (sameView) window.scrollTo(0, scrollY); else window.scrollTo(0, 0);
  document.title = (view.title?.(route) || 'Venture Studio') + ' · Venture Studio';
  current = location.hash;
  updateSyncChip();
}

function showWelcome() {
  return !local.onboarded && !local.syncCode && Object.keys(store.vault.records).length === 0;
}

function shell() {
  return `<div class="app">
    <aside class="side"></aside>
    <div class="main">
      <header class="top">
        <nav class="crumbs"></nav>
        <button class="search-btn" data-a="palette">${icon('search')}<span>Search or jump to…</span><span class="kbd">Ctrl K</span></button>
        <button class="btn primary sm" data-a="capture" title="Quick capture (C)">${icon('plus')}<span class="hide-m">Capture</span></button>
      </header>
      <main class="view"></main>
    </div>
    <nav class="mobile-nav"></nav>
  </div>`;
}

function sidebar(route) {
  const vs = store.ventures();
  const inbox = store.all('inbox', i => i.status !== 'done').length;
  const active = route.name === 'v' ? 'ventures' : (route.name || 'home');
  return `
    <a class="brand" href="#/">
      <span class="brand-mark">${logoSVG()}</span>
      <span><div class="brand-name">Venture <em>Studio</em></div><div class="brand-sub">Personal · Private</div></span>
    </a>
    ${NAV.map(n => `<a class="nav-item ${active === n.id ? 'on' : ''}" href="${n.href}">${icon(n.icon)}<span>${n.label}</span>${n.id === 'bridge' && inbox ? `<span class="badge">${inbox}</span>` : ''}</a>`).join('')}
    <div class="nav-label"><span>Ventures</span><span class="row" style="gap:2px"><button class="btn ghost sm icon" data-a="newFolder" title="New folder" style="height:20px;width:20px">${icon('layers')}</button><button class="btn ghost sm icon" data-a="new" data-type="venture" title="New venture" style="height:20px;width:20px">${icon('plus')}</button></span></div>
    ${(() => { if (!vs.length) return `<div class="faint small" style="padding:4px 10px">No ventures yet</div>`; const sig = signals(store.vault); const groups = grouped(store.vault, vs, sortMode()); const flat = groups.length === 1 && groups[0].name === UNFILED;
      const item = (v, g) => `<a class="nav-item nav-venture ${route.name === 'v' && route.parts[1] === v.id ? 'on' : ''}" href="#/v/${v.id}" draggable="true" data-drag-v="${v.id}" data-folder="${esc(g)}">${sigDot(sig[v.id])}<span class="ellipsis">${esc(v.name)}</span>${v.focus ? `<span class="faint" style="margin-left:auto">${icon('star').replace('<svg', '<svg style="width:11px;height:11px"')}</span>` : ''}</a>`;
      let parentShut = false; return groups.map(g => { if (g.depth === 1 && parentShut) return ''; const shut = isCollapsed('side', g.name); if (!g.depth) parentShut = shut; const reds = g.items.filter(v => sig[v.id].color === 'red').length;
        return (flat ? '' : `<div class="side-folder ${shut ? 'shut' : ''} ${g.depth ? 'sub' : ''}" data-drop-folder="${esc(g.name)}"><button class="side-folder-h" data-a="toggleFolder" data-where="side" data-folder="${esc(g.name)}"><svg class="caret" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg><span class="ellipsis">${esc(g.label || g.name)}</span>${reds ? `<span class="sig sig-red" title="${reds} need attention"></span>` : ''}<span class="cnt">${g.total ?? g.items.length}</span></button></div>`)
          + (shut ? '' : `<div class="side-folder-list ${g.depth ? 'sub' : ''}" data-drop-folder="${esc(g.name)}">${g.items.map(v => item(v, g.name)).join('') || (g.hasKids ? '' : `<div class="side-empty">Drop ventures here</div>`)}</div>`); }).join(''); })()}
    <div class="side-foot">
      <a class="nav-item ${active === 'settings' ? 'on' : ''}" href="#/settings">${icon('settings')}<span>Settings</span></a>
      <div class="sync-chip" data-a="syncNow" title="Sync"><span class="led"></span><span class="sync-text">Sync</span></div>
    </div>`;
}

function mobileNav(route) {
  const a = route.name === 'v' ? 'ventures' : (route.name || 'home');
  const item = (id, label, ic, href) => `<a href="${href}" class="${a === id ? 'on' : ''}">${icon(ic)}<span>${label}</span></a>`;
  return item('home', 'Today', 'home', '#/') + item('ventures', 'Ventures', 'ventures', '#/ventures')
    + `<button class="cap" data-a="capture" aria-label="Capture"><span class="c">${icon('plus')}</span></button>`
    + item('execute', 'Execute', 'execute', '#/execute') + `<button data-a="moreMenu" class="${['marketing', 'discover', 'research', 'advisor', 'memory', 'bridge', 'settings'].includes(a) ? 'on' : ''}">${icon('menu')}<span>More</span></button>`;
}

export function logoSVG() {
  return `<svg viewBox="0 0 24 24" fill="none"><path d="M5 5.5 12 19l7-13.5" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 5.5h6" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round" opacity=".55"/></svg>`;
}

function updateSyncChip() {
  const chip = $('.sync-chip');
  if (!chip) return;
  const s = sync.state;
  chip.className = 'sync-chip ' + ({ idle: 'ok', syncing: 'busy', error: 'err' }[s] || '');
  const txt = { off: 'Sync off · set up', idle: `Synced ${relTime(local.lastSync)}`, syncing: 'Syncing…', error: 'Sync error', offline: 'Offline · saved locally' }[s];
  chip.querySelector('.sync-text').textContent = txt;
  chip.title = sync.error || txt;
}
sync.listeners.add(updateSyncChip);
setInterval(updateSyncChip, 30000);

// ---------- event delegation ----------
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const fn = actions[el.dataset.a];
  if (fn) { e.preventDefault(); e.stopPropagation(); fn(el, e); }
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-change]');
  if (el && actions[el.dataset.change]) actions[el.dataset.change](el, e);
});
window.addEventListener('scroll', () => $('.top')?.classList.toggle('scrolled', window.scrollY > 4), { passive: true });

// ---------- common actions ----------
on('new', el => edit(el.dataset.type, null, el.dataset.venture ? { ventureId: el.dataset.venture } : {}));
on('edit', el => { const r = store.one(el.dataset.id); if (r) edit(r.type, r); });
on('toggleTask', el => {
  const t = store.one(el.dataset.id); if (!t) return;
  const done = t.status !== 'done';
  store.mutate(v => {
    V.patch(v, t.id, { status: done ? 'done' : 'todo', doneAt: done ? nowISO() : null });
    if (done) V.logActivity(v, `Completed: ${t.title}`, { ventureId: t.ventureId, kind: 'task', refId: t.id });
  });
  if (done) toast('Nice — task complete', { action: { label: 'Undo', run: () => store.update(t.id, { status: 'todo', doneAt: null }) } });
});
on('starTask', el => { const t = store.one(el.dataset.id); if (t) store.update(t.id, { today: !t.today, todayDate: !t.today ? todayISO() : null }); });
on('syncNow', async () => {
  if (!sync.cfg()) { location.hash = '#/settings'; return; }
  try { const r = await sync.run({ manual: true }); toast(r ? (r.pulled ? 'Synced — pulled updates from your other devices' : 'Synced — everything up to date') : 'Synced'); }
  catch (e) { toast(e.message, { error: true, ms: 6000 }); }
});
on('palette', () => openPalette());
on('capture', () => openCapture());
on('moreMenu', el => popMenu(el, [
  { label: 'Marketing', icon: 'marketing', run: () => location.hash = '#/marketing' },
  { label: 'Discover', icon: 'discover', run: () => location.hash = '#/discover' },
  { label: 'Research', icon: 'research', run: () => location.hash = '#/research' },
  { label: 'Advisor', icon: 'advisor', run: () => location.hash = '#/advisor' },
  { label: 'Memory', icon: 'memory', run: () => location.hash = '#/memory' },
  { label: 'Claude Bridge', icon: 'bridge', run: () => location.hash = '#/bridge' },
  '-',
  { label: 'Settings & sync', icon: 'settings', run: () => location.hash = '#/settings' },
]));
on('go', el => { location.hash = el.dataset.href; });

// ---------- quick capture ----------
const CAPTURE_TYPES = [['inbox', 'Inbox'], ['task', 'Task'], ['note', 'Note'], ['idea', 'Idea'], ['decision', 'Decision'], ['memory', 'Memory']];
export function openCapture(preset = {}) {
  let type = preset.type || 'inbox';
  const vs = store.ventures();
  const routeV = parseRoute().name === 'v' ? parseRoute().parts[1] : '';
  const m = modal({
    title: 'Capture',
    body: `<div class="col gap-l">
      <div class="seg" data-seg>${CAPTURE_TYPES.map(([k, l]) => `<button type="button" data-k="${k}" class="${k === type ? 'on' : ''}">${l}</button>`).join('')}</div>
      <textarea class="input" id="capText" rows="4" placeholder="What’s on your mind? Paste a Claude reply with a venture-studio block and it will be detected.">${esc(preset.text || '')}</textarea>
      <div class="row wrap"><select class="input" id="capV" style="max-width:260px"><option value="">No venture</option>${vs.map(v => `<option value="${v.id}" ${v.id === (preset.ventureId || routeV) ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select>
      <span class="faint small grow hide-m">Ctrl+Enter to save · Inbox items get triaged later</span></div>
      <div id="capDetect"></div></div>`,
    foot: `<span class="grow"></span><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-save>Save</button>`,
  });
  const ta = $('#capText', m.el);
  setTimeout(() => ta.focus(), 30);
  $('[data-seg]', m.el).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; type = b.dataset.k; $$('[data-seg] button', m.el).forEach(x => x.classList.toggle('on', x === b)); });
  const detect = () => {
    const pk = parsePackets(ta.value);
    $('#capDetect', m.el).innerHTML = pk.length ? `<div class="card pad row" style="padding:12px 14px">${icon('claude')}<span class="grow small">Claude packet detected — ${pk.reduce((a, p) => a + p.ops.length, 0)} changes.</span><button class="btn sm primary" data-review>Review & apply</button></div>` : '';
    const rb = $('[data-review]', m.el); if (rb) rb.onclick = () => { m.close(); bridge.openImport(ta.value); };
  };
  ta.addEventListener('input', detect); detect();
  const save = () => {
    const text = ta.value.trim(); if (!text) return m.close();
    const ventureId = $('#capV', m.el).value || null;
    const [first, ...rest] = text.split('\n');
    const body = rest.join('\n').trim();
    store.mutate(v => {
      if (type === 'inbox') V.put(v, 'inbox', { text, ventureId, status: 'new', source: 'capture' });
      else if (type === 'task') V.put(v, 'task', { title: first, notes: body, ventureId, status: 'todo', priority: 'Medium' });
      else if (type === 'note') { const r = V.put(v, 'note', { title: first.slice(0, 120), body: body || (first.length > 120 ? first : ''), ventureId }); V.logActivity(v, `Note: ${r.title}`, { ventureId, kind: 'note', refId: r.id }); }
      else if (type === 'idea') { const r = V.put(v, 'idea', { title: first, notes: body, stage: 'Spark' }); V.logActivity(v, `Idea captured: ${r.title}`, { kind: 'idea', refId: r.id }); }
      else if (type === 'decision') { const r = V.put(v, 'decision', { title: first, rationale: body, ventureId, date: todayISO(), confidence: 'Medium', status: 'Active' }); V.logActivity(v, `Decision: ${r.title}`, { ventureId, kind: 'decision', refId: r.id }); }
      else if (type === 'memory') V.put(v, 'memory', { title: first, body, ventureId, category: 'Context' });
    });
    toast(`Saved to ${CAPTURE_TYPES.find(c => c[0] === type)[1]}`);
    m.close();
  };
  $('[data-save]', m.el).onclick = save;
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } });
}

// ---------- command palette ----------
function openPalette() {
  const m = modal({ cls: 'cmdk', body: `<input placeholder="Search ventures, tasks, notes, research… or type a command" id="pq"><div class="cmdk-list" id="pl"></div>` });
  m.el.querySelector('.modal-body').style.padding = '0';
  const inp = $('#pq', m.el), listEl = $('#pl', m.el);
  let items = [], sel = 0;
  const cmds = [
    { label: 'New venture', icon: 'plus', run: () => edit('venture') },
    { label: 'New task', icon: 'execute', run: () => edit('task') },
    { label: 'Quick capture', icon: 'inbox', run: () => openCapture() },
    { label: 'Import from Claude', icon: 'claude', run: () => bridge.openImport('') },
    { label: 'Copy Studio Brief for Claude', icon: 'copy', run: () => bridge.copyBrief() },
    { label: 'Weekly review', icon: 'history', run: () => execute.openReview() },
    { label: 'Sync now', icon: 'sync', run: () => actions.syncNow() },
    ...NAV.map(n => ({ label: 'Go to ' + n.label, icon: n.icon, run: () => location.hash = n.href })),
    { label: 'Go to Settings', icon: 'settings', run: () => location.hash = '#/settings' },
  ];
  const TYPES = ['venture', 'task', 'note', 'decision', 'idea', 'research', 'memory', 'person', 'milestone', 'campaign', 'content', 'problem', 'assumption'];
  const search = q => {
    const nq = norm(q);
    const res = [];
    if (!nq) {
      res.push({ sec: 'Ventures' }, ...store.ventures().slice(0, 6).map(v => ({ label: v.name, icon: 'ventures', k: v.status, run: () => location.hash = `#/v/${v.id}` })));
      res.push({ sec: 'Commands' }, ...cmds.slice(0, 7));
      return res;
    }
    const c = cmds.filter(x => norm(x.label).includes(nq));
    if (c.length) res.push({ sec: 'Commands' }, ...c.slice(0, 5));
    const hits = [];
    for (const id in store.vault.records) {
      const r = store.vault.records[id];
      if (r.deleted || !TYPES.includes(r.type)) continue;
      const title = r.name || r.title || r.statement || r.text || '';
      const hay = norm(title + ' ' + (r.body || '') + ' ' + (r.summary || '') + ' ' + (r.notes || ''));
      const ix = hay.indexOf(nq);
      if (ix < 0) continue;
      hits.push({ r, title, score: (norm(title).startsWith(nq) ? 0 : norm(title).includes(nq) ? 1 : 2) });
    }
    hits.sort((a, b) => a.score - b.score);
    if (hits.length) res.push({ sec: 'Results' }, ...hits.slice(0, 14).map(({ r, title }) => ({
      label: title.slice(0, 90), icon: { venture: 'ventures', task: 'execute', note: 'note', decision: 'scale', idea: 'bulb', research: 'research', memory: 'memory', person: 'person' }[r.type] || 'note',
      k: typeLabel(r.type) + (r.ventureId ? ' · ' + V.ventureName(store.vault, r.ventureId) : ''),
      run: () => r.type === 'venture' ? location.hash = `#/v/${r.id}` : edit(r.type, r),
    })));
    res.push({ sec: 'Capture' }, { label: `Capture “${q.slice(0, 50)}” to inbox`, icon: 'plus', run: () => { store.add('inbox', { text: q, status: 'new', source: 'palette' }); toast('Captured to inbox'); } });
    return res;
  };
  const draw = () => {
    items = search(inp.value);
    const runnable = items.filter(i => !i.sec);
    sel = Math.min(sel, runnable.length - 1);
    let n = -1;
    listEl.innerHTML = items.map(i => i.sec ? `<div class="cmdk-sec">${esc(i.sec)}</div>` : `<div class="cmdk-item ${++n === sel ? 'sel' : ''}" data-n="${n}">${icon(i.icon)}<span class="ellipsis">${esc(i.label)}</span>${i.k ? `<span class="k">${esc(i.k)}</span>` : ''}</div>`).join('');
  };
  const runSel = () => { const r = items.filter(i => !i.sec)[sel]; if (r) { m.close(); r.run(); } };
  inp.addEventListener('input', () => { sel = 0; draw(); });
  inp.addEventListener('keydown', e => {
    const n = items.filter(i => !i.sec).length;
    if (e.key === 'ArrowDown') { sel = (sel + 1) % n; draw(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { sel = (sel - 1 + n) % n; draw(); e.preventDefault(); }
    if (e.key === 'Enter') { e.preventDefault(); runSel(); }
  });
  listEl.addEventListener('click', e => { const it = e.target.closest('[data-n]'); if (it) { sel = Number(it.dataset.n); runSel(); } });
  draw();
  setTimeout(() => inp.focus(), 20);
}

document.addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!$('.cmdk')) openPalette(); }
  if (typing || $('.scrim') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'c') { e.preventDefault(); openCapture(); }
  if (e.key === '/') { e.preventDefault(); openPalette(); }
  const go = { g: null, '1': '#/', '2': '#/ventures', '3': '#/execute', '4': '#/marketing', '5': '#/discover', '6': '#/research', '7': '#/advisor', '8': '#/memory', '9': '#/bridge' }[e.key];
  if (go) location.hash = go;
});

// ---------- metrics endpoints (optional, hourly while open) ----------
async function fetchMetrics() {
  const fetched = local.metricsFetchedAt || {};
  for (const v of store.all('venture', x => x.metricsUrl)) {
    if (fetched[v.id] && Date.now() - fetched[v.id] < 3600e3) continue;
    try {
      const r = await fetch(v.metricsUrl, { cache: 'no-store' });
      if (!r.ok) continue;
      const j = await r.json();
      const vals = {};
      for (const k of ['users', 'waitlist', 'revenue', 'visitors']) if (j[k] !== undefined && !isNaN(j[k])) vals[k] = Number(j[k]);
      fetched[v.id] = Date.now();
      if (!Object.keys(vals).length) continue;
      const last = latestMetrics(store.vault, v.id)?.last;
      const changed = !last || Object.keys(vals).some(k => last[k] !== vals[k]);
      if (!changed) continue;
      if (last && last.date === todayISO() && last.source === 'endpoint') store.update(last.id, vals);
      else store.add('metric', { ventureId: v.id, date: todayISO(), ...vals, source: 'endpoint' });
    } catch { /* CORS or offline — ignore */ }
  }
  saveLocal({ metricsFetchedAt: fetched });
}

// ---------- boot ----------
async function boot() {
  document.documentElement.dataset.accent = local.accent || 'champagne';
  await loadStore();
  store.subscribe(reason => render(reason));
  window.addEventListener('hashchange', () => { $$('.menu').forEach(m => m.remove()); render(); });
  render();
  startSyncLoop();
  fetchMetrics(); setInterval(fetchMetrics, 15 * 60 * 1000);

  // Web Share Target (Android: share text from the Claude app straight into the studio).
  const sp = new URLSearchParams(location.search);
  if (sp.has('share') || sp.has('text')) {
    const text = [sp.get('title'), sp.get('text'), sp.get('url')].filter(Boolean).join('\n');
    history.replaceState(null, '', location.pathname + location.hash);
    if (text) {
      if (parsePackets(text).length) { location.hash = '#/bridge'; setTimeout(() => bridge.openImport(text), 200); }
      else { local.onboarded = true; saveLocal(); store.add('inbox', { text, status: 'new', source: 'share' }); toast('Shared text saved to your inbox'); }
    }
  }
  if (sp.get('capture') !== null) { history.replaceState(null, '', location.pathname + location.hash); setTimeout(() => openCapture(), 200); }

  // Installed desktop app: measure the window buttons and keep the top bar clear of them.
  const wco = navigator.windowControlsOverlay;
  if (wco) {
    const fit = () => {
      const root = document.documentElement.style;
      if (!wco.visible) { root.removeProperty('--wco-r'); root.removeProperty('--wco-h'); return; }
      const r = wco.getTitlebarAreaRect();
      root.setProperty('--wco-r', Math.max(0, window.innerWidth - (r.x + r.width)) + 'px');
      root.setProperty('--wco-h', r.height + 'px');
    };
    fit(); wco.addEventListener('geometrychange', fit); window.addEventListener('resize', fit);
  }

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // When a new version takes over, reload once so updates apply without hunting for a banner.
    let reloading = false;
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading || document.querySelector('.scrim')) return;
      reloading = true; location.reload();
    });
    navigator.serviceWorker.register('./sw.js').then(reg => {
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw?.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) toast('A new version is ready', { action: { label: 'Reload', run: () => location.reload() }, ms: 10000 }); });
      });
    }).catch(() => {});
  }
}

boot();
export { render as rerender, parseRoute };
