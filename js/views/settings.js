// Settings: sync (GitHub private repo + E2E encryption), backup/restore, appearance, install, data.
import { store, local, saveLocal, sync, idbSet } from '../store.js';
import { esc, icon, toast, copyText, download, pickFile, confirmBox, modal, $ } from '../ui.js';
import { encodeSyncCode, decodeSyncCode, randomSecret } from '../core/crypto.js';
import { checkAccess } from '../core/remote.js';
import { relTime, todayISO } from '../core/util.js';
import { on } from '../actions.js';
import * as V from '../core/vault.js';
import { demoVault } from '../demo.js';

export const title = () => 'Settings';
export const crumbs = () => [{ label: 'Settings' }];

let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });

export function render() {
  const cfg = sync.cfg();
  const n = Object.values(store.vault.records).filter(r => !r.deleted).length;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const demoCount = Object.values(store.vault.records).filter(r => r.demo && !r.deleted).length;
  return `
  <div class="page-head"><div><div class="eyebrow">Settings</div><h1>Studio <em>controls</em>.</h1><div class="sub">${n.toLocaleString()} records stored on this device${cfg ? ' and synced, end-to-end encrypted' : ''}.</div></div></div>
  <div class="grid g2">
    <div class="card pad" id="syncCard">
      <div class="row">${icon('sync').replace('<svg', '<svg style="width:20px;height:20px;color:var(--accent)"')}<h2 class="serif" style="margin:0;font-size:24px;font-weight:400">Sync across devices</h2></div>
      ${cfg ? `
        <div class="row mt"><span class="pill ${sync.state === 'error' ? 'neg' : 'pos'}"><span class="d"></span>${sync.state === 'error' ? 'Error' : 'Connected'}</span><span class="small muted">${esc(cfg.owner)}/${esc(cfg.repo)} · last sync ${relTime(local.lastSync)}</span></div>
        ${sync.error ? `<div class="small neg mt-s">${esc(sync.error)}</div>` : ''}
        <div class="small muted mt">Your studio is encrypted on this device before upload (AES-256). GitHub only stores ciphertext in your private repo. Syncs automatically on changes, on open, and every 5 minutes.</div>
        <div class="row wrap mt"><button class="btn primary" data-a="syncNow">${icon('sync')} Sync now</button><button class="btn" data-a="showCode">${icon('link')} Add another device</button><button class="btn ghost danger" data-a="disconnect">Disconnect this device</button></div>
      ` : `
        <div class="small muted mt-s">Free, private, no server to run. Your encrypted studio lives in a private GitHub repository; each device joins with one sync code.</div>
        <div class="row wrap mt"><button class="btn primary" data-a="setupSync">${icon('plus')} Set up sync (first device)</button><button class="btn" data-a="joinSync">${icon('link')} Join with a sync code</button></div>
      `}
    </div>

    <div class="card pad">
      <div class="row">${icon('shield').replace('<svg', '<svg style="width:20px;height:20px;color:var(--accent)"')}<h2 class="serif" style="margin:0;font-size:24px;font-weight:400">Backup & recovery</h2></div>
      <div class="small muted mt-s">Download a full backup any time. Restoring merges by default, so nothing newer is lost. ${local.lastBackup ? `Last backup ${relTime(local.lastBackup)}.` : '<span class="warn">No backup downloaded yet.</span>'}</div>
      <div class="row wrap mt"><button class="btn primary" data-a="backup">${icon('download')} Download backup</button><button class="btn" data-a="restore">${icon('upload')} Restore / import file</button></div>
    </div>

    <div class="card pad">
      <div class="upper faint">Appearance</div>
      <div class="row wrap mt">${[['champagne', '#d6b98a'], ['jade', '#8fd4b8'], ['iris', '#aeb4ff'], ['ember', '#f0a37f'], ['silver', '#d4d6dc']].map(([k, c]) => `<button class="chip ${(local.accent || 'champagne') === k ? 'on' : ''}" data-a="accent" data-k="${k}"><span class="dot" style="--c:${c}"></span>${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>
      <div class="field mt"><label>This device’s name (shown in sync history)</label><input class="input" data-change="deviceName" value="${esc(local.deviceName || '')}" placeholder="e.g. Desktop, Laptop, Phone"></div>
    </div>

    <div class="card pad">
      <div class="upper faint">Install the app</div>
      ${standalone ? `<div class="small mt-s pos">✓ Running as an installed app.</div>` : `
      <div class="small muted mt-s"><b>Windows (Edge/Chrome):</b> click the install icon in the address bar, or the button below.<br><b>Android (Chrome):</b> menu ⋮ → Install app.<br><b>iPhone (Safari):</b> Share → Add to Home Screen.</div>
      <button class="btn mt" data-a="install">${icon('download')} Install Venture Studio</button>`}
      <div class="small muted mt">Keyboard: <span class="mono">Ctrl K</span> search · <span class="mono">C</span> capture · <span class="mono">1–9</span> sections</div>
    </div>

    <div class="card pad">
      <div class="upper faint">Demo data</div>
      <div class="small muted mt-s">Load a fictional sample studio to explore every feature, then remove it cleanly.</div>
      <div class="row mt">${demoCount ? `<button class="btn" data-a="removeDemo">Remove demo data (${demoCount})</button>` : `<button class="btn" data-a="loadDemo">Load demo studio</button>`}</div>
    </div>

    <div class="card pad" style="border-color:rgba(239,141,128,.2)">
      <div class="upper neg">Danger zone</div>
      <div class="small muted mt-s">Erase the studio from this device only. If sync is on, your other devices and the encrypted copy are untouched.</div>
      <button class="btn danger mt" data-a="eraseLocal">${icon('trash')} Erase this device</button>
    </div>
  </div>`;
}

// ---------- sync setup ----------
on('setupSync', () => {
  const m = modal({
    title: 'Set up sync', wide: true,
    body: `<div class="steps">
      <div class="step"><div><b>Create a private repository</b> on GitHub named <span class="mono">venture-studio-data</span> (Private, empty).<div class="row mt-s"><a class="btn sm" href="https://github.com/new?name=venture-studio-data&visibility=private" target="_blank" rel="noopener">${icon('ext')} Create repo</a></div></div></div>
      <div class="step"><div><b>Create a fine-grained token</b> limited to that one repo: Repository access → <i>Only select repositories</i> → venture-studio-data; Permissions → <i>Contents: Read and write</i>. Choose the longest expiration offered.<div class="row mt-s"><a class="btn sm" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">${icon('ext')} Create token</a></div></div></div>
      <div class="step"><div><b>Connect</b>
        <div class="form-grid mt-s"><div class="field"><label>GitHub username</label><input class="input" id="sOwner" placeholder="your-username"></div><div class="field"><label>Repository</label><input class="input" id="sRepo" value="venture-studio-data"></div>
        <div class="field full"><label>Token</label><input class="input mono" id="sToken" placeholder="github_pat_…" autocomplete="off" spellcheck="false"></div></div></div></div>
    </div><div class="small mt" id="sMsg"></div>`,
    foot: `<span class="faint small">The token stays on your devices, inside your sync code.</span><span class="grow"></span><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-go>Connect & encrypt</button>`,
  });
  m.el.querySelector('[data-go]').onclick = async () => {
    const owner = $('#sOwner', m.el).value.trim(), repo = $('#sRepo', m.el).value.trim(), token = $('#sToken', m.el).value.trim();
    const msg = $('#sMsg', m.el);
    if (!owner || !repo || !token) { msg.innerHTML = '<span class="neg">All three fields are required.</span>'; return; }
    msg.textContent = 'Checking access…';
    try {
      const info = await checkAccess({ owner, repo, token });
      if (!info.private) { msg.innerHTML = '<span class="neg">That repository is public. Make it private first — your data must not live in a public repo.</span>'; return; }
      const code = encodeSyncCode({ owner, repo, token, secret: randomSecret() });
      // If a vault already exists there, we can't decrypt it with a fresh secret.
      const probe = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/vault.json`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      if (probe.ok) { msg.innerHTML = '<span class="warn">This repo already holds a vault. Use “Join with a sync code” with the code from your first device instead.</span>'; return; }
      saveLocal({ syncCode: code, onboarded: true });
      msg.textContent = 'Encrypting and uploading…';
      await sync.run({ manual: true });
      m.close();
      showCode(true);
    } catch (e) { msg.innerHTML = `<span class="neg">${esc(e.message)}</span>`; }
  };
});

on('joinSync', () => joinSync());
export function joinSync() {
  const m = modal({
    title: 'Join with a sync code',
    body: `<div class="small muted mb">Paste the sync code from another device (Settings → Add another device). Anything already on this device is merged in.</div><textarea class="input mono" id="jCode" rows="4" placeholder="VS1-…" spellcheck="false"></textarea><div class="small mt-s" id="jMsg"></div>`,
    foot: `<span class="grow"></span><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-go>Join</button>`,
  });
  m.el.querySelector('[data-go]').onclick = async () => {
    const msg = $('#jMsg', m.el);
    try {
      const code = $('#jCode', m.el).value.trim();
      const cfg = decodeSyncCode(code);
      msg.textContent = 'Connecting…';
      await checkAccess(cfg);
      saveLocal({ syncCode: code, onboarded: true });
      await sync.run({ manual: true });
      m.close();
      toast('Joined — your studio is synced');
      store.emit('sync');
    } catch (e) { saveLocal({ syncCode: '' }); msg.innerHTML = `<span class="neg">${esc(e.message)}</span>`; }
  };
}

function showCode(fresh = false) {
  const code = local.syncCode;
  const m = modal({
    title: fresh ? 'Sync is on ✓' : 'Add another device', wide: true,
    body: `<div class="small muted">On your laptop and phone, open Venture Studio → <b>Join with a sync code</b> and paste this. It also connects Claude Code (Bridge → Connect Claude).</div>
      <div class="codebox mt" style="font-size:12px">${esc(code)}</div>
      <div class="small warn mt">Treat this like a password: it grants access to your encrypted studio. Send it to yourself privately (e.g. a note to self), never post it.</div>`,
    foot: `<span class="grow"></span><button class="btn primary" data-copy>${icon('copy')} Copy sync code</button>`,
  });
  m.el.querySelector('[data-copy]').onclick = () => copyText(code, 'Sync code copied');
}
on('showCode', () => showCode());
on('disconnect', async () => {
  if (!(await confirmBox('Stop syncing on this device? Your data stays here and in the encrypted repo.', { ok: 'Disconnect', danger: true }))) return;
  saveLocal({ syncCode: '', lastSync: '' }); sync.set('off'); store.emit('ui'); toast('Sync disconnected on this device');
});

// ---------- backup ----------
on('backup', () => {
  const data = JSON.stringify({ app: 'personal-venture-studio', exportedAt: new Date().toISOString(), vault: store.vault }, null, 1);
  download(`venture-studio-backup-${todayISO()}.json`, data);
  saveLocal({ lastBackup: new Date().toISOString() });
  store.emit('ui');
});
on('restore', () => restoreFlow());
export async function restoreFlow() {
  const file = await pickFile('.json,application/json');
  if (!file) return false;
  let j;
  try { j = JSON.parse(await file.text()); } catch { toast('That file isn’t valid JSON', { error: true }); return false; }
  const incoming = j.vault || (j.records ? j : null);
  if (!incoming || !incoming.records) { toast('Not a Venture Studio backup', { error: true }); return false; }
  const n = Object.values(incoming.records).filter(r => !r.deleted).length;
  return new Promise(res => {
    const m = modal({
      title: 'Restore backup', body: `<div class="small muted">${n} records in <span class="mono">${esc(file.name)}</span>.</div><div class="small mt"><b>Merge</b> keeps the newest version of every record (safe). <b>Replace</b> discards what’s on this device first.</div>`,
      foot: `<span class="grow"></span><button class="btn ghost" data-close>Cancel</button><button class="btn danger" data-replace>Replace</button><button class="btn primary" data-merge>Merge</button>`,
      onClose: () => res(false),
    });
    m.el.querySelector('[data-merge]').onclick = () => { store.replaceVault(V.merge(store.vault, incoming)); saveLocal({ onboarded: true }); m.el.remove(); toast(`Merged ${n} records`); res(true); };
    m.el.querySelector('[data-replace]').onclick = async () => { if (!(await confirmBox('Replace everything on this device with the backup?', { ok: 'Replace' }))) return; store.replaceVault(V.merge(V.createVault(), incoming)); saveLocal({ onboarded: true }); m.el.remove(); toast('Restored'); res(true); };
  });
}

// ---------- misc ----------
on('accent', el => { saveLocal({ accent: el.dataset.k }); document.documentElement.dataset.accent = el.dataset.k; store.emit('ui'); });
on('deviceName', el => saveLocal({ deviceName: el.value.trim() }));
on('install', async () => {
  if (installEvt) { installEvt.prompt(); await installEvt.userChoice; installEvt = null; }
  else toast('Use your browser’s menu: “Install app” / “Add to Home Screen”', { ms: 5000 });
});
on('loadDemo', () => { store.replaceVault(V.merge(store.vault, demoVault())); saveLocal({ onboarded: true }); toast('Demo studio loaded'); location.hash = '#/'; });
on('removeDemo', () => { store.mutate(v => { for (const id in v.records) if (v.records[id].demo) V.remove(v, id); }); toast('Demo data removed'); });
on('eraseLocal', async () => {
  if (!(await confirmBox('Erase all Venture Studio data from this device? Download a backup first if sync is off.', { ok: 'Erase' }))) return;
  await idbSet('vault', V.createVault()); await idbSet('convos', []);
  localStorage.removeItem('pvs.local');
  location.hash = '#/'; location.reload();
});
