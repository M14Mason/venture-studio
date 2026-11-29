// UI primitives: escaping, icons, charts, modals, forms, toasts, menus, markdown.
import { fmtNum, fmtDate, relTime } from './core/util.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const attr = esc;
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

// ---------- icons (1.6px stroke line set) ----------
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  ventures: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  execute: '<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
  marketing: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
  discover: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  research: '<path d="M4 19.5V5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 19.5A2 2 0 0 0 6 21.5h13"/><path d="M9 7h6M9 11h4"/>',
  advisor: '<path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  memory: '<path d="M12 4a4 4 0 0 0-4 4 3.5 3.5 0 0 0-3 5.5A3.5 3.5 0 0 0 8 19h1a3 3 0 0 0 3 2 3 3 0 0 0 3-2h1a3.5 3.5 0 0 0 3-5.5A3.5 3.5 0 0 0 16 8a4 4 0 0 0-4-4z"/><path d="M12 4v17"/>',
  bridge: '<path d="M4 17c2.5-5 5.5-7.5 8-7.5S17.5 12 20 17"/><path d="M2 17h20"/><path d="M7 17v-4M12 17V9.5M17 17v-4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  back: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  sync: '<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16"/><path d="M20 20v-4h-4"/>',
  download: '<path d="M12 4v12M6 10l6 6 6-6M4 20h16"/>',
  upload: '<path d="M12 20V8M6 14l6-6 6 6M4 4h16"/>',
  bolt: '<path d="M13 3 4 14h7l-1 7 9-11h-7z"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
  note: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  scale: '<path d="M12 4v16M5 20h14M6 8h12"/><path d="m6 8-3 6a3 3 0 0 0 6 0zM18 8l-3 6a3 3 0 0 0 6 0z"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V17h5v-1.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  inbox: '<path d="M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 13h5l1 3h6l1-3h5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  claude: '<path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5M5.3 5.3l3.5 3.5M15.2 15.2l3.5 3.5M5.3 18.7l3.5-3.5M15.2 8.8l3.5-3.5"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
  question: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01"/>',
  shuffle: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  logo: '<path d="M4 5l8 14 8-14" stroke-linejoin="round"/><path d="M8.5 5h7" />',
};
export function icon(name, cls = '') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.more}</svg>`;
}

// ---------- palette per venture ----------
export const VENTURE_COLORS = ['#d6b98a', '#74d3a8', '#93b4ff', '#ef8d80', '#c39bff', '#7fd6e6', '#e8c56f', '#f2a7c3', '#a8c66c', '#b0b4bd'];
export const vColor = v => (v && v.color) || VENTURE_COLORS[(v?.name || '').length % VENTURE_COLORS.length];
export const monogram = v => esc(((v?.name || '?').match(/[A-Za-z0-9]/) || ['?'])[0].toUpperCase());
export const ventureIcon = (v, lg = false) => `<span class="mono-ico${lg ? ' lg' : ''}" style="--c:${vColor(v)}">${monogram(v)}</span>`;

// ---------- small components ----------
const STATUS_TONE = { Live: 'pos', Active: 'pos', Waitlist: 'info', Building: 'acc', Validating: 'warn', Idea: '', Paused: '', Completed: 'pos', Archived: '', Killed: 'neg' };
export const statusPill = s => s ? `<span class="pill ${STATUS_TONE[s] ?? ''}"><span class="d"></span>${esc(s)}</span>` : '';
const PRI_TONE = { Critical: 'neg', High: 'warn', Medium: '', Low: '' };
export const priPill = p => p ? `<span class="pill ${PRI_TONE[p] ?? ''}">${esc(p)}</span>` : '';
export const pill = (t, tone = '') => `<span class="pill ${tone}">${esc(t)}</span>`;
export const delta = (n, { money = false, suffix = '' } = {}) => {
  if (n === null || n === undefined || isNaN(n) || n === 0) return `<span class="faint">—</span>`;
  return `<span class="${n > 0 ? 'pos' : 'neg'} num">${n > 0 ? '+' : '−'}${money ? '$' : ''}${fmtNum(Math.abs(n), { compact: true })}${suffix}</span>`;
};
export const healthBadge = h => {
  const c = h.score >= 75 ? 'var(--pos)' : h.score >= 55 ? 'var(--accent)' : h.score >= 35 ? 'var(--warn)' : 'var(--neg)';
  return `<span class="health" title="Health ${h.score}/100"><span class="health-bar" style="--hc:${c}"><i style="width:${h.score}%"></i></span>${esc(h.label)}</span>`;
};
export const empty = (title, text = '', btn = '') => `<div class="empty"><div class="em-t">${esc(title)}</div>${text ? `<div class="small">${text}</div>` : ''}${btn}</div>`;
export const progress = p => `<div class="progress"><i style="width:${Math.max(0, Math.min(100, p || 0))}%"></i></div>`;
export const ring = p => `<div class="ring" style="--p:${Math.round(p)}"><span>${Math.round(p)}%</span></div>`;
export const dateLabel = d => {
  if (!d) return '';
  const day = Math.round((new Date(d + 'T00:00') - new Date(new Date().toDateString())) / 864e5);
  const txt = day === 0 ? 'Today' : day === 1 ? 'Tomorrow' : day === -1 ? 'Yesterday' : fmtDate(d);
  return `<span class="${day < 0 ? 'neg' : day <= 2 ? 'acc' : 'faint'}">${txt}</span>`;
};
export { fmtNum, fmtDate, relTime };

// ---------- charts (hand-rolled SVG) ----------
export function sparkline(values, { w = 120, h = 34, color = 'var(--accent)', fill = true, dots = false } = {}) {
  const v = values.filter(x => x !== null && x !== undefined && !isNaN(x)).map(Number);
  if (v.length < 2) return `<svg width="${w}" height="${h}"><line x1="0" y1="${h - 2}" x2="${w}" y2="${h - 2}" stroke="var(--line-2)" stroke-dasharray="2 3"/></svg>`;
  const min = Math.min(...v), max = Math.max(...v), rng = max - min || 1;
  const pts = v.map((y, i) => [(i / (v.length - 1)) * (w - 4) + 2, h - 3 - ((y - min) / rng) * (h - 8)]);
  const d = smoothPath(pts);
  const id = 'g' + Math.random().toString(36).slice(2, 8);
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="overflow:visible">
    ${fill ? `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".28"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${d} L${pts[pts.length - 1][0]},${h} L${pts[0][0]},${h} Z" fill="url(#${id})"/>` : ''}
    <path d="${d}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="${pts[pts.length - 1][0]}" cy="${pts[pts.length - 1][1]}" r="2.4" fill="${color}"/>
    ${dots ? pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="1.6" fill="${color}" opacity=".6"/>`).join('') : ''}
  </svg>`;
}
function smoothPath(pts) {
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  return d;
}

// Multi-series area chart with axis labels.
export function lineChart(series, { w = 640, h = 200, labels = [] } = {}) {
  const all = series.flatMap(s => s.values).filter(x => x !== null && !isNaN(x));
  if (all.length < 2) return `<div class="empty small" style="padding:20px">Log at least two snapshots to see a trend.</div>`;
  const max = Math.max(...all) * 1.08 || 1, min = 0;
  const n = Math.max(...series.map(s => s.values.length));
  const X = i => 36 + (i / Math.max(1, n - 1)) * (w - 48), Y = v => h - 24 - ((v - min) / (max - min)) * (h - 40);
  let g = '';
  for (let k = 0; k <= 3; k++) { const v = min + (max - min) * k / 3; g += `<line x1="36" x2="${w - 8}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" /><text x="30" y="${Y(v) + 3}" text-anchor="end" font-size="10" fill="var(--text-3)">${fmtNum(Math.round(v), { compact: true })}</text>`; }
  const step = Math.ceil(labels.length / 6) || 1;
  labels.forEach((l, i) => { if (i % step === 0 || i === labels.length - 1) g += `<text x="${X(i)}" y="${h - 6}" text-anchor="middle" font-size="10" fill="var(--text-3)">${esc(l)}</text>`; });
  for (const s of series) {
    const pts = s.values.map((v, i) => v === null || isNaN(v) ? null : [X(i), Y(v)]).filter(Boolean);
    if (pts.length < 2) continue;
    const d = smoothPath(pts);
    const id = 'lc' + Math.random().toString(36).slice(2, 8);
    g += `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".22"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient></defs>
      <path d="${d} L${pts[pts.length - 1][0]},${h - 24} L${pts[0][0]},${h - 24} Z" fill="url(#${id})"/>
      <path d="${d}" fill="none" stroke="${s.color}" stroke-width="1.8"/>
      ${pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="2.2" fill="var(--bg)" stroke="${s.color}" stroke-width="1.4"/>`).join('')}`;
  }
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" preserveAspectRatio="none" style="display:block;height:${h}px">${g}</svg>`;
}

// ---------- markdown (small, safe subset) ----------
export function md(src = '') {
  const lines = esc(src).split(/\r?\n/);
  let out = '', inList = false, inCode = false, code = '';
  const inline = s => s
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|\s)(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  for (const l of lines) {
    if (l.startsWith('```')) { if (inCode) { out += `<pre>${code}</pre>`; code = ''; } inCode = !inCode; continue; }
    if (inCode) { code += l + '\n'; continue; }
    const li = l.match(/^\s*[-*]\s+(.*)/) || l.match(/^\s*\d+\.\s+(.*)/);
    if (li) { if (!inList) { out += '<ul>'; inList = true; } out += `<li>${inline(li[1].replace(/^\[ \]\s*/, '☐ ').replace(/^\[x\]\s*/i, '☑ '))}</li>`; continue; }
    if (inList) { out += '</ul>'; inList = false; }
    const hm = l.match(/^(#{1,3})\s+(.*)/);
    if (hm) { out += `<h3>${inline(hm[2])}</h3>`; continue; }
    if (l.trim()) out += `<p>${inline(l)}</p>`;
  }
  if (inList) out += '</ul>';
  if (inCode) out += `<pre>${code}</pre>`;
  return out;
}

// ---------- toasts ----------
export function toast(msg, { error = false, action = null, ms = 3200 } = {}) {
  let box = $('.toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'toast' + (error ? ' err' : '');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button class="link">${esc(action.label)}</button>` : ''}`;
  if (action) t.querySelector('button').onclick = () => { action.run(); t.remove(); };
  box.appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, ms);
}

// ---------- modal ----------
export function modal({ title = '', body = '', foot = '', wide = false, cls = '', onClose } = {}) {
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  scrim.innerHTML = `<div class="modal ${wide ? 'wide' : ''} ${cls}" role="dialog" aria-modal="true">
    ${title ? `<div class="modal-head"><h3>${title}</h3><button class="btn ghost icon sm x" data-close aria-label="Close">${icon('x')}</button></div>` : ''}
    <div class="modal-body">${body}</div>${foot ? `<div class="modal-foot">${foot}</div>` : ''}</div>`;
  const close = () => { scrim.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(); };
  const onKey = e => { if (e.key === 'Escape' && document.querySelector('.scrim:last-of-type') === scrim) close(); };
  scrim.addEventListener('mousedown', e => { if (e.target === scrim) close(); });
  scrim.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(scrim);
  const first = scrim.querySelector('input:not([type=checkbox]):not([type=hidden]), textarea, select');
  if (first && matchMedia('(min-width: 821px)').matches) setTimeout(() => first.focus(), 30);
  return { el: scrim, close };
}

export function confirmBox(text, { ok = 'Delete', danger = true } = {}) {
  return new Promise(res => {
    const m = modal({ title: 'Are you sure?', body: `<p class="muted" style="margin:0">${esc(text)}</p>`, foot: `<button class="btn ghost" data-close style="margin-left:auto">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button>`, onClose: () => res(false) });
    m.el.querySelector('[data-ok]').onclick = () => { res(true); m.el.remove(); };
  });
}

// ---------- schema-driven forms ----------
// field: { key, label, kind: text|textarea|select|date|number|rating|check|tags|venture|color|url, options, hint, full, placeholder }
export function fieldHTML(f, value, ctx = {}) {
  const id = 'f_' + f.key;
  const ph = f.placeholder ? ` placeholder="${attr(f.placeholder)}"` : '';
  let input;
  switch (f.kind) {
    case 'textarea': input = `<textarea class="input" id="${id}" name="${f.key}" rows="${f.rows || 4}"${ph}>${esc(value ?? '')}</textarea>`; break;
    case 'select': input = `<select class="input" id="${id}" name="${f.key}">${(f.options || []).map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${attr(v)}" ${String(value ?? f.default ?? '') === String(v) ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`; break;
    case 'venture': input = `<select class="input" id="${id}" name="${f.key}"><option value="">${f.noneLabel || '— None —'}</option>${(ctx.ventures || []).map(v => `<option value="${attr(v.id)}" ${value === v.id ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select>`; break;
    case 'date': input = `<input class="input" type="date" id="${id}" name="${f.key}" value="${attr(value || '')}">`; break;
    case 'number': input = `<input class="input num" type="number" step="any" id="${id}" name="${f.key}" value="${attr(value ?? '')}"${ph}>`; break;
    case 'check': input = `<label class="check"><input type="checkbox" name="${f.key}" ${value ? 'checked' : ''}> <span>${esc(f.text || f.label)}</span></label>`; break;
    case 'rating': input = `<div class="rating" data-rating="${f.key}">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="${Number(value) === n ? 'on' : ''}" data-v="${n}">${n}</button>`).join('')}<input type="hidden" name="${f.key}" value="${attr(value ?? '')}"></div>`; break;
    case 'tags': input = `<input class="input" id="${id}" name="${f.key}" value="${attr(Array.isArray(value) ? value.join(', ') : value || '')}" placeholder="${attr(f.placeholder || 'comma, separated')}">`; break;
    case 'color': input = `<div class="row gap-s">${VENTURE_COLORS.map(c => `<label style="cursor:pointer"><input type="radio" name="${f.key}" value="${c}" ${value === c ? 'checked' : ''} style="display:none"><span class="dot" style="--c:${c};width:20px;height:20px;display:block;${value === c ? 'outline:2px solid var(--text);outline-offset:2px' : ''}"></span></label>`).join('')}</div>`; break;
    default: input = `<input class="input" type="${f.kind === 'url' ? 'url' : 'text'}" id="${id}" name="${f.key}" value="${attr(value ?? '')}"${ph}>`;
  }
  if (f.kind === 'check') return `<div class="field ${f.full ? 'full' : ''}">${input}</div>`;
  return `<div class="field ${f.full || f.kind === 'textarea' ? 'full' : ''}"><label for="${id}">${esc(f.label)}</label>${input}${f.hint ? `<div class="hint">${esc(f.hint)}</div>` : ''}</div>`;
}

export function readForm(el, fields) {
  const out = {};
  for (const f of fields) {
    const inp = el.querySelector(`[name="${f.key}"]`);
    if (!inp) continue;
    if (f.kind === 'check') out[f.key] = inp.checked;
    else if (f.kind === 'number') out[f.key] = inp.value === '' ? null : Number(inp.value);
    else if (f.kind === 'rating') out[f.key] = inp.value === '' ? null : Number(inp.value);
    else if (f.kind === 'tags') out[f.key] = inp.value.split(',').map(s => s.trim()).filter(Boolean);
    else if (f.kind === 'color') { const c = el.querySelector(`[name="${f.key}"]:checked`); out[f.key] = c ? c.value : undefined; }
    else out[f.key] = inp.value.trim();
  }
  return out;
}

export function formModal({ title, fields, data = {}, ctx = {}, onSave, onDelete, saveLabel = 'Save', wide = false, extra = '' }) {
  const body = `<form class="form-grid" autocomplete="off">${fields.map(f => fieldHTML(f, data[f.key], ctx)).join('')}</form>${extra}`;
  const foot = `${onDelete ? `<button class="btn ghost danger" data-del>${icon('trash')} Delete</button>` : ''}<span class="grow"></span><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-save>${esc(saveLabel)}</button>`;
  const m = modal({ title: esc(title), body, foot, wide });
  const form = m.el.querySelector('form');
  m.el.addEventListener('click', e => {
    const rb = e.target.closest('[data-rating] button');
    if (rb) { const wrap = rb.parentElement; wrap.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === rb)); wrap.querySelector('input').value = rb.dataset.v; }
    const sw = e.target.closest('input[type=radio]');
    if (sw) { sw.closest('.row').querySelectorAll('.dot').forEach(d => d.style.outline = ''); sw.nextElementSibling.style.outline = '2px solid var(--text)'; sw.nextElementSibling.style.outlineOffset = '2px'; }
  });
  const save = () => {
    const vals = readForm(form, fields);
    const req = fields.find(f => f.required && !vals[f.key]);
    if (req) { toast(`${req.label} is required`, { error: true }); form.querySelector(`[name="${req.key}"]`)?.focus(); return; }
    if (onSave(vals) !== false) m.close();
  };
  m.el.querySelector('[data-save]').onclick = save;
  form.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); } if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') { e.preventDefault(); save(); } });
  form.addEventListener('submit', e => { e.preventDefault(); save(); });
  if (onDelete) m.el.querySelector('[data-del]').onclick = async () => { if (await confirmBox('This cannot be undone (except from a backup).')) { onDelete(); m.close(); } };
  return m;
}

// ---------- popover menu ----------
export function popMenu(anchor, items) {
  document.querySelectorAll('.menu').forEach(m => m.remove());
  const m = document.createElement('div');
  m.className = 'menu';
  m.innerHTML = items.filter(Boolean).map((it, i) => it === '-' ? '<div class="divider" style="margin:4px 0"></div>' : `<button data-i="${i}" class="${it.danger ? 'danger' : ''}" style="${it.danger ? 'color:var(--neg)' : ''}">${it.icon ? icon(it.icon) : ''}${esc(it.label)}</button>`).join('');
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect();
  const left = Math.min(window.innerWidth - m.offsetWidth - 10, r.right - m.offsetWidth + 4);
  m.style.left = Math.max(10, left) + 'px';
  const top = r.bottom + 6 + window.scrollY;
  m.style.top = (r.bottom + m.offsetHeight > window.innerHeight ? r.top + window.scrollY - m.offsetHeight - 6 : top) + 'px';
  const list = items.filter(Boolean);
  m.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; m.remove(); list[b.dataset.i]?.run?.(); });
  setTimeout(() => document.addEventListener('mousedown', function h(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('mousedown', h); } }), 0);
}

export async function copyText(text, msg = 'Copied to clipboard') {
  try { await navigator.clipboard.writeText(text); toast(msg); return true; }
  catch {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast(msg); return true; } catch { toast('Copy failed — select and copy manually', { error: true }); return false; } finally { ta.remove(); }
  }
}

export function download(filename, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function pickFile(accept = '.json') {
  return new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept;
    i.onchange = () => res(i.files[0] || null);
    i.click();
  });
}
