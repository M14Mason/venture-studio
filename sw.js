// Service worker: offline app shell (stale-while-revalidate for app files, cache-first for fonts).
// API calls to GitHub are never cached.
const VERSION = 'pvs-v1.5.0';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/actions.js', './js/store.js', './js/ui.js', './js/schema.js', './js/demo.js',
  './js/core/util.js', './js/core/vault.js', './js/core/crypto.js', './js/core/remote.js', './js/core/packets.js', './js/core/insights.js', './js/core/brief.js', './js/core/board.js',
  './js/core/autopilot.js',
  './js/core/github.js',
  './js/views/connectors.js',
  './js/core/folders.js',
  './js/views/vfolders.js',
  './js/views/common.js', './js/views/home.js', './js/views/ventures.js', './js/views/execute.js', './js/views/marketing.js', './js/views/discover.js',
  './js/views/research.js', './js/views/advisor.js', './js/views/memory.js', './js/views/bridge.js', './js/views/settings.js', './js/views/welcome.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== 'pvs-runtime').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.hostname === 'api.github.com') return; // always network
  const isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname) || url.hostname === 'cdn.jsdelivr.net';
  if (isFont) {
    e.respondWith(caches.open('pvs-runtime').then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok || res.type === 'opaque') c.put(e.request, res.clone());
      return res;
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  // Navigations (incl. share-target ?text=…) → app shell
  const req = e.request.mode === 'navigate' ? new Request('./index.html') : e.request;
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
