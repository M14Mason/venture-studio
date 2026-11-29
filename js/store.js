// App state: the vault (persisted to IndexedDB), device-local settings, and sync engine.
import * as V from './core/vault.js';
import { decodeSyncCode } from './core/crypto.js';
import { syncVault } from './core/remote.js';

// ---------- tiny IndexedDB key-value ----------
const DB_NAME = 'venture-studio', STORE = 'kv';
let dbp;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
export async function idbGet(key) {
  try { const d = await db(); return await new Promise((res, rej) => { const q = d.transaction(STORE).objectStore(STORE).get(key); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
  catch { const s = localStorage.getItem('pvs.' + key); return s ? JSON.parse(s) : undefined; }
}
export async function idbSet(key, val) {
  try { const d = await db(); await new Promise((res, rej) => { const t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(val, key); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
  catch { try { localStorage.setItem('pvs.' + key, JSON.stringify(val)); } catch { /* quota */ } }
}

// ---------- device-local settings (never synced) ----------
const LOCAL_KEY = 'pvs.local';
export const local = Object.assign({ syncCode: '', lastSync: '', accent: 'champagne', deviceName: '', weights: null, metricsFetchedAt: {} }, safeParse(localStorage.getItem(LOCAL_KEY)));
function safeParse(s) { try { return JSON.parse(s) || {}; } catch { return {}; } }
export function saveLocal(patch = {}) { Object.assign(local, patch); localStorage.setItem(LOCAL_KEY, JSON.stringify(local)); }

// ---------- store ----------
const subs = new Set();
export const store = {
  vault: V.createVault(),
  ready: false,
  subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  emit(reason) { for (const fn of subs) { try { fn(reason); } catch (e) { console.error(e); } } },

  all(type, filter) { return V.list(this.vault, type, filter); },
  one(id) { return V.get(this.vault, id); },
  ventures() { return V.list(this.vault, 'venture').sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name)); },
  profile() { return V.getProfile(this.vault); },

  mutate(fn, { silent = false } = {}) {
    const r = fn(this.vault);
    persist();
    if (!silent) this.emit('change');
    return r;
  },
  add(type, data) { return this.mutate(v => V.put(v, type, data)); },
  update(id, changes) { return this.mutate(v => V.patch(v, id, changes)); },
  remove(id) { return this.mutate(v => V.remove(v, id)); },
  removeVenture(id) { return this.mutate(v => V.removeCascade(v, id)); },
  log(text, opts) { return this.mutate(v => V.logActivity(v, text, opts)); },

  replaceVault(next, reason = 'replace') {
    this.vault = next;
    persist(true);
    this.emit(reason);
  },
};

let saveT;
function persist(immediate = false) {
  clearTimeout(saveT);
  const go = () => { idbSet('vault', store.vault); sync.schedule(); };
  if (immediate) go(); else saveT = setTimeout(go, 250);
}

export async function loadStore() {
  const v = await idbGet('vault');
  if (v && v.records) store.vault = v;
  store.ready = true;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  return !!(v && Object.keys(v.records || {}).length);
}

// ---------- sync engine ----------
export const sync = {
  state: 'off', // off | idle | syncing | error | offline
  error: '',
  timer: null,
  running: null,
  listeners: new Set(),
  cfg() { if (!local.syncCode) return null; try { return decodeSyncCode(local.syncCode); } catch { return null; } },
  set(state, error = '') { this.state = state; this.error = error; for (const f of this.listeners) f(); },
  schedule(ms = 2500) {
    if (!this.cfg()) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.run(), ms);
  },
  async run({ manual = false } = {}) {
    const cfg = this.cfg();
    if (!cfg) { this.set('off'); return; }
    if (!navigator.onLine) { this.set('offline'); return; }
    if (this.running) return this.running;
    this.set('syncing');
    this.running = (async () => {
      try {
        const before = V.fingerprint(store.vault);
        const snapshot = V.clone(store.vault);
        V.compact(snapshot);
        const res = await syncVault(cfg, snapshot, { message: `sync from ${local.deviceName || deviceLabel()}` });
        // Edits may have happened while we were talking to GitHub — fold them in.
        let next = res.vault;
        const changedMeanwhile = V.fingerprint(store.vault) !== before;
        if (changedMeanwhile) next = V.merge(next, store.vault);
        if (res.pulledChanges || changedMeanwhile) { store.vault = next; await idbSet('vault', next); store.emit('sync'); }
        else { store.vault = next; await idbSet('vault', next); }
        saveLocal({ lastSync: new Date().toISOString() });
        this.set('idle');
        if (changedMeanwhile) this.schedule(1500);
        if (manual) return { pulled: res.pulledChanges, pushed: res.pushed };
      } catch (e) {
        console.warn('sync failed', e);
        this.set(navigator.onLine ? 'error' : 'offline', e.message);
        if (manual) throw e;
      } finally { this.running = null; }
    })();
    return this.running;
  },
};

export function deviceLabel() {
  const ua = navigator.userAgent;
  if (/iPhone|Android.+Mobile/.test(ua)) return 'phone';
  if (/iPad|Android/.test(ua)) return 'tablet';
  return /Windows/.test(ua) ? 'windows' : 'desktop';
}

export function startSyncLoop() {
  if (!sync.cfg()) { sync.set('off'); return; }
  sync.run();
  setInterval(() => { if (document.visibilityState === 'visible') sync.run(); }, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync.schedule(300); else if (sync.state !== 'off') sync.run(); });
  window.addEventListener('online', () => sync.schedule(300));
  window.addEventListener('offline', () => sync.set('offline'));
}

// ---------- conversation archive (device-local; can be large) ----------
export async function getConvos() { return (await idbGet('convos')) || []; }
export async function setConvos(list) { await idbSet('convos', list); }
