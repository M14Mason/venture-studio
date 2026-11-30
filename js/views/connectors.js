// Connectors: everything the studio plugs into. Most work with zero setup.
import { store, local, saveLocal } from '../store.js';
import { esc, icon, pill, toast, download, copyText, ventureIcon, empty } from '../ui.js';
import { relTime, todayISO } from '../core/util.js';
import { ghOwner, fetchRepos, cached, linkAll, shipLabel, ventureFromRepo } from '../core/github.js';
import { icsFor, POST_CHANNELS } from '../core/autopilot.js';
import { ventureName } from '../core/vault.js';
import { on } from '../actions.js';
import * as V from '../core/vault.js';

export const title = () => 'Connectors';
export const crumbs = () => [{ label: 'Connectors' }];

let gh = null, loading = false;
export async function refreshGitHub(force = false) {
  const owner = ghOwner(store.vault);
  if (!owner || loading) return;
  loading = true;
  gh = await fetchRepos(owner, { force });
  loading = false;
  store.emit('ui');
}

export function ghState() { return gh || cached(); }

const card = (ico, name, status, body, tone = 'pos') => `<div class="card pad conn">
  <div class="row between"><div class="row gap-s"><span class="conn-ico">${icon(ico)}</span><b>${name}</b></div>${pill(status, tone)}</div>
  <div class="mt-s">${body}</div></div>`;

export function render() {
  const owner = ghOwner(store.vault);
  const g = ghState();
  if (owner && (!g || g.owner !== owner.toLowerCase())) setTimeout(() => refreshGitHub(), 0);
  const { linked = [], unlinked = [] } = g?.repos?.length ? linkAll(store.vault, g.repos) : {};
  const hits = linked.filter(x => x.r);
  const scheduled = store.all('content', c => c.date && c.status !== 'Published');
  const hook = local.webhookUrl || '';
  return `
  <div class="page-head">
    <div><div class="eyebrow">Integrations</div><h1>Connectors</h1><div class="sub">What the studio plugs into. Everything here works without accounts, keys or setup unless it says otherwise.</div></div>
    <div class="actions"><button class="btn" data-a="ghRefresh">${icon('sync')} Refresh GitHub</button></div>
  </div>

  <div class="grid g3 mb">
    ${card('layers', 'GitHub', owner ? 'Connected' : 'Waiting', owner ? `<div class="small muted">Reading <b>${esc(owner)}</b>'s public repos${g?.at ? ` · updated ${relTime(new Date(g.at).toISOString())}` : ''}. ${hits.length} ventures linked, ${unlinked.length} repos not in the studio yet.${g?.error ? `<div class="warn tiny mt-s">${esc(g.error)}</div>` : ''}</div>` : `<div class="small muted">Add a github.com or *.github.io link to any venture and this connects itself.</div>`, owner ? 'pos' : 'warn')}
    ${card('marketing', 'Social publishing', 'Ready', `<div class="small muted">One click opens ${POST_CHANNELS.slice(0, 5).join(', ')} with the post already written. Instagram and TikTok copy the caption and open the app. Nothing to log into here.</div>`)}
    ${card('calendar', 'Calendar', 'Ready', `<div class="small muted">${scheduled.length} scheduled posts. Download them into Google, Apple or Outlook Calendar.</div><button class="btn sm mt-s" data-a="icsAll">${icon('download')} Download calendar (.ics)</button>`)}
    ${card('claude', 'Claude', 'Ready', `<div class="small muted">Claude reads your Studio Brief and writes back through packets — no API credits. <a class="link" href="#/bridge">Open the Bridge</a>.</div>`)}
    ${card('bolt', 'Automation webhook', hook ? 'On' : 'Optional', `<div class="small muted">Point this at a Zapier, Make, n8n or IFTTT webhook and every post you send fires it — use it to auto-post to Buffer, Typefully, Notion, Slack or a spreadsheet.</div>
      <div class="row mt-s"><input class="input" style="flex:1;min-width:0" id="hookUrl" placeholder="https://hooks.zapier.com/…" value="${esc(hook)}"><button class="btn sm" data-a="hookSave">Save</button>${hook ? `<button class="btn ghost sm" data-a="hookTest">Test</button>` : ''}</div>`, hook ? 'pos' : '')}
    ${card('chart', 'Metrics feeds', `${store.ventures().filter(v => v.metricsUrl).length} on`, `<div class="small muted">Any venture can pull live numbers from a JSON URL (e.g. your waitlist counter). Set it in the venture's edit screen under “Metrics endpoint”.</div>`, store.ventures().some(v => v.metricsUrl) ? 'pos' : '')}
  </div>

  ${owner ? `<div class="grid g-main">
    <div class="card"><div class="card-head"><h3>Shipping pulse</h3><span class="faint small">from GitHub pushes</span></div><div class="card-body"><div class="list">
      ${hits.sort((a, b) => (b.r.pushed || '').localeCompare(a.r.pushed || '')).map(({ v, r }) => `<div class="li click" onclick="location.hash='#/v/${v.id}'">${ventureIcon(v)}<div class="grow" style="min-width:0"><div class="title small">${esc(v.name)}</div><div class="meta"><span class="mono tiny">${esc(r.name)}</span>${r.lang ? ` · ${esc(r.lang)}` : ''}${r.stars ? ` · ★ ${r.stars}` : ''}</div></div><span class="small ${/today|yesterday|[1-6]d/.test(shipLabel(r)) ? 'pos' : 'faint'}">${shipLabel(r)}</span></div>`).join('') || `<div class="faint small">No ventures linked to public repos yet.</div>`}
    </div></div></div>
    <div class="card"><div class="card-head"><h3>Repos not in the studio</h3>${unlinked.length ? `<button class="btn sm primary" data-a="ghImportAll">${icon('plus')} Add all ${unlinked.length}</button>` : ''}</div><div class="card-body"><div class="list">
      ${unlinked.map(r => `<div class="li"><div class="grow" style="min-width:0"><div class="title small">${esc(r.name)}</div><div class="meta">${esc(r.desc || 'No description')} · ${shipLabel(r)}</div></div><button class="btn sm" data-a="ghImport" data-name="${esc(r.name)}">Add</button></div>`).join('') || `<div class="faint small">Every public repo is already a venture.</div>`}
    </div></div></div>
  </div>` : ''}`;
}

on('ghRefresh', () => { toast('Checking GitHub…'); refreshGitHub(true); });
function importRepos(rs) {
  store.mutate(x => { for (const r of rs) { const d = ventureFromRepo(r); const v = V.put(x, 'venture', d); V.logActivity(x, `Added from GitHub (${r.full})`, { ventureId: v.id, kind: 'venture', source: 'github' }); } });
  toast(`Added ${rs.length} venture${rs.length === 1 ? '' : 's'} from GitHub`);
}
on('ghImport', el => { const r = ghState()?.repos.find(r => r.name === el.dataset.name); if (r) importRepos([r]); });
on('ghImportAll', () => { const g = ghState(); if (g) importRepos(linkAll(store.vault, g.repos).unlinked); });
on('icsAll', () => {
  const items = store.all('content', c => c.date && c.status !== 'Published');
  if (!items.length) return toast('Nothing scheduled yet — run Marketing → Autopilot first');
  download(`venture-studio-content-${todayISO()}.ics`, icsFor(items, id => ventureName(store.vault, id)), 'text/calendar');
});
on('hookSave', () => { const u = document.getElementById('hookUrl')?.value.trim() || ''; if (u && !/^https:\/\//.test(u)) return toast('Use an https:// webhook URL', { error: true }); saveLocal({ webhookUrl: u }); toast(u ? 'Webhook saved on this device' : 'Webhook removed'); store.emit('ui'); });
on('hookTest', () => fireWebhook({ test: true, title: 'Venture Studio test', body: 'If you can see this, the webhook works.', channel: 'Test' }).then(ok => toast(ok ? 'Test sent' : 'Could not reach the webhook', { error: !ok })));

// Sends a post to the user's automation webhook (fire-and-forget; works with no-cors hosts).
export async function fireWebhook(payload) {
  if (!local.webhookUrl) return false;
  try { await fetch(local.webhookUrl, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ source: 'venture-studio', sentAt: new Date().toISOString(), ...payload }) }); return true; }
  catch { return false; }
}
