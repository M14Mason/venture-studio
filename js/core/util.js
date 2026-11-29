// Shared, DOM-free helpers. Used by the PWA and by the Claude Code CLI (tools/vs.mjs).

export const DAY = 86400000;

export function uid(prefix = '') {
  const a = new Uint8Array(9);
  globalThis.crypto.getRandomValues(a);
  let s = '';
  for (const b of a) s += 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36];
  return prefix + s;
}

export const nowISO = () => new Date().toISOString();
export const todayISO = () => toLocalDate(new Date());

export function toLocalDate(d) {
  const x = new Date(d);
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return `${x.getFullYear()}-${m}-${day}`;
}

export function parseDate(s) {
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  const d = new Date(s);
  return isNaN(d) ? null : d;
}

export function daysBetween(a, b = new Date()) {
  const da = parseDate(a) || a, db = parseDate(b) || b;
  if (!da || !db) return null;
  const sa = new Date(da.getFullYear(), da.getMonth(), da.getDate());
  const sb = new Date(db.getFullYear(), db.getMonth(), db.getDate());
  return Math.round((sb - sa) / DAY);
}

export function daysSince(iso) {
  if (!iso) return Infinity;
  return (Date.now() - new Date(iso).getTime()) / DAY;
}

// ISO week key, e.g. "2026-W48"
export function weekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const wk = Math.ceil(((d - yearStart) / DAY + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(wk).padStart(2, '0')}`;
}

export function weekRange(key = weekKey()) {
  const [y, w] = key.split('-W').map(Number);
  const jan4 = new Date(y, 0, 4);
  const dow = jan4.getDay() || 7;
  const monday = new Date(y, 0, 4 - dow + 1 + (w - 1) * 7);
  const sunday = new Date(monday.getTime() + 6 * DAY);
  return { start: monday, end: sunday };
}

export function shiftWeek(key, n) {
  const { start } = weekRange(key);
  return weekKey(new Date(start.getTime() + n * 7 * DAY + DAY));
}

export function relTime(iso) {
  if (!iso) return '—';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 0) {
    const f = -s;
    if (f < 3600) return `in ${Math.round(f / 60)}m`;
    if (f < 86400) return `in ${Math.round(f / 3600)}h`;
    return `in ${Math.round(f / 86400)}d`;
  }
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)}d ago`;
  if (s < 86400 * 365) return `${Math.round(s / 86400 / 30)}mo ago`;
  return `${(s / 86400 / 365).toFixed(1)}y ago`;
}

export function fmtDate(s, opts = { month: 'short', day: 'numeric' }) {
  const d = parseDate(s);
  if (!d) return '';
  const o = { ...opts };
  if (d.getFullYear() !== new Date().getFullYear() && !o.year) o.year = 'numeric';
  return d.toLocaleDateString(undefined, o);
}

export function fmtNum(n, { compact = false, sign = false } = {}) {
  if (n === null || n === undefined || n === '' || isNaN(n)) return '—';
  n = Number(n);
  let s;
  if (compact && Math.abs(n) >= 10000) {
    s = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  } else {
    s = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(n);
  }
  return sign && n > 0 ? '+' + s : s;
}

export function fmtMoney(n) {
  if (n === null || n === undefined || n === '' || isNaN(n)) return '—';
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
}

export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function norm(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();
}

// Similarity in [0,1] for fuzzy venture-name matching ("fox & hound" ~ "Fox and Hound").
export function similarity(a, b) {
  a = norm(a).replace(/\band\b/g, '').replace(/\s+/g, '');
  b = norm(b).replace(/\band\b/g, '').replace(/\s+/g, '');
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) return 0.85 * Math.min(a.length, b.length) / Math.max(a.length, b.length) + 0.15;
  const grams = s => { const g = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); g.set(k, (g.get(k) || 0) + 1); } return g; };
  const ga = grams(a), gb = grams(b);
  let inter = 0;
  for (const [k, v] of ga) inter += Math.min(v, gb.get(k) || 0);
  return (2 * inter) / (Math.max(1, a.length - 1) + Math.max(1, b.length - 1));
}

export function groupBy(arr, fn) {
  const m = new Map();
  for (const x of arr) { const k = fn(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
  return m;
}

export function sum(arr, fn = x => x) { return arr.reduce((a, x) => a + (Number(fn(x)) || 0), 0); }

export function truncate(s, n) {
  s = String(s || '');
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
}

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function pick(arr, seed) {
  if (!arr.length) return undefined;
  const i = seed === undefined ? Math.floor(Math.random() * arr.length) : seed % arr.length;
  return arr[i];
}
