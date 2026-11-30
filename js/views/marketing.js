// Marketing: positioning, content calendar, campaigns, growth experiments, launch checklist,
// and Claude-powered content drafting that flows back in as packets.
import { store } from '../store.js';
import { esc, icon, empty, pill, progress, fmtNum, vColor, ventureIcon, modal, toast, fieldHTML, readForm, md, statusPill } from '../ui.js';
import { latestMetrics } from '../core/insights.js';
import { todayISO, toLocalDate, fmtDate, truncate, DAY } from '../core/util.js';
import { edit, CHANNELS } from '../schema.js';
import { on } from '../actions.js';
import { vTag } from './common.js';
import { askClaude } from './advisor.js';
import * as V from '../core/vault.js';
import { planSprint, shareTarget, POST_CHANNELS } from '../core/autopilot.js';
import { local, saveLocal } from '../store.js';
import { copyText } from '../ui.js';
import { fireWebhook } from './connectors.js';

export const title = () => 'Marketing';
export const crumbs = r => { const v = r.q.v && store.one(r.q.v); return v ? [{ label: 'Marketing', href: '#/marketing' }, { label: v.name }] : [{ label: 'Marketing' }]; };

const TABS = [['autopilot', 'Autopilot'], ['overview', 'Overview'], ['positioning', 'Positioning'], ['calendar', 'Content calendar'], ['campaigns', 'Campaigns'], ['experiments', 'Experiments'], ['launch', 'Launch'], ['studio', 'Claude studio']];
let calMonth = null;

export function render(r) {
  const vid = r.q.v || '';
  const tab = r.q.tab || 'autopilot';
  const v = vid && store.one(vid);
  const vs = store.ventures().filter(x => !['Archived', 'Completed', 'Killed'].includes(x.status) && x.category !== 'Experience');
  const link = (q) => '#/marketing?' + new URLSearchParams(Object.entries({ v: vid, tab, ...q }).filter(([, x]) => x)).toString();
  return `
  <div class="page-head">
    <div><div class="eyebrow">Go-to-market</div><h1>Marketing</h1><div class="sub">Positioning, content, campaigns and growth experiments for every venture — with Claude drafting the work.</div></div>
    <div class="actions"><button class="btn" data-a="new" data-type="content" ${vid ? `data-venture="${vid}"` : ''}>${icon('plus')} Content</button><button class="btn primary" data-a="new" data-type="campaign" ${vid ? `data-venture="${vid}"` : ''}>${icon('plus')} Campaign</button></div>
  </div>
  <div class="chips mb"><a class="chip ${!vid ? 'on' : ''}" href="${link({ v: '' })}">All ventures</a>${vs.map(x => `<a class="chip ${vid === x.id ? 'on' : ''}" href="${link({ v: x.id })}"><span class="dot" style="--c:${vColor(x)}"></span>${esc(x.name)}</a>`).join('')}</div>
  <nav class="tabs">${TABS.map(([k, l]) => `<a href="${link({ tab: k })}" class="${tab === k ? 'on' : ''}">${l}</a>`).join('')}</nav>
  ${(T[tab] || T.autopilot)(v, vid)}`;
}

const scope = (type, vid) => store.all(type, x => !vid || x.ventureId === vid);
const needVenture = (what) => empty(`Choose a venture`, `${what} is defined per venture — pick one above.`);

const T = {
  autopilot(v, vid) {
    const cfg = apCfg();
    const all = apVentures();
    const chosen = vid ? [vid] : cfg.ventures.filter(id => store.one(id));
    const today = todayISO();
    const due = store.all('content', c => c.date && c.date <= today && c.status !== 'Published' && c.body && (!vid || c.ventureId === vid)).sort((a, b) => a.date.localeCompare(b.date));
    const upcoming = store.all('content', c => c.date && c.date > today && c.status !== 'Published' && (!vid || c.ventureId === vid)).sort((a, b) => a.date.localeCompare(b.date));
    const posted = store.all('content', c => c.status === 'Published' && (c.publishedAt || '').slice(0, 7) === today.slice(0, 7)).length;
    return `<div class="card pad mb" style="background:radial-gradient(700px 220px at 100% 0%, var(--accent-soft), transparent), var(--surface)">
      <div class="row between wrap gap-l"><div style="max-width:560px"><div class="upper acc">Marketing autopilot</div><div class="serif" style="font-size:26px;margin-top:4px">Posts write themselves. You press one button.</div><div class="small muted mt-s">The studio drafts posts from each venture's own facts, what you shipped and what you finished, spreads them over your calendar, and opens each network's composer pre-filled when it's time. No accounts, no API.</div></div>
      <div class="row gap-l"><div><div class="score num">${due.length}</div><div class="tiny faint">due now</div></div><div><div class="score num">${upcoming.length}</div><div class="tiny faint">scheduled</div></div><div><div class="score num pos">${posted}</div><div class="tiny faint">posted this month</div></div></div></div>
    </div>
    <div class="grid g-main">
      <div class="col gap-l">
        <div class="card"><div class="card-head"><h3>Post now</h3><span class="faint small">${due.length ? 'opens the app with the text ready — just hit post' : ''}</span></div><div class="card-body">
          ${due.length ? due.map(postCard).join('') : `<div class="faint small">Nothing due. ${upcoming.length ? `Next post: ${fmtDate(upcoming[0].date)}.` : 'Generate a plan on the right.'}</div>`}
        </div></div>
        ${upcoming.length ? `<div class="card"><div class="card-head"><h3>Coming up</h3><a class="btn ghost sm" href="#/marketing?${vid ? `v=${vid}&` : ''}tab=calendar">Calendar</a></div><div class="card-body"><div class="list">${upcoming.slice(0, 12).map(contentRow).join('')}</div>${upcoming.length > 12 ? `<div class="tiny faint mt-s">+${upcoming.length - 12} more</div>` : ''}</div></div>` : ''}
      </div>
      <div class="col gap-l">
        <div class="card pad"><div class="upper faint">Plan</div>
          ${vid ? `<div class="small mt-s">For <b>${esc(v.name)}</b></div>` : `<div class="small muted mt-s">Ventures to promote</div><div class="chips mt-s">${all.map(x => `<button class="chip ${chosen.includes(x.id) ? 'on' : ''}" data-a="apToggleV" data-id="${x.id}"><span class="dot" style="--c:${vColor(x)}"></span>${esc(x.name)}</button>`).join('')}</div>`}
          <div class="small muted mt">Channels</div><div class="chips mt-s">${POST_CHANNELS.map(ch => `<button class="chip ${cfg.channels.includes(ch) ? 'on' : ''}" data-a="apToggleCh" data-ch="${ch}">${ch}</button>`).join('')}</div>
          <div class="row mt wrap"><label class="small muted">Posts / week <select class="input sm" data-change="apPer">${[2, 3, 5, 7].map(n => `<option ${cfg.perWeek === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="small muted">Weeks <select class="input sm" data-change="apWeeks">${[1, 2, 4].map(n => `<option ${cfg.weeks === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
          <button class="btn primary mt" style="width:100%" data-a="apGenerate" data-v="${vid}">${icon('bolt')} Generate ${cfg.perWeek * cfg.weeks} posts</button>
          <button class="btn ghost sm mt-s" style="width:100%" data-a="mkAsk" data-mode="posts" data-v="${vid}">${icon('claude')} Want sharper copy? Have Claude rewrite them</button>
          ${store.all('content', c => c.autopilot && c.status !== 'Published').length ? `<button class="btn ghost sm mt-s danger" style="width:100%" data-a="apClear">Clear unposted autopilot drafts</button>` : ''}
        </div>
        <div class="card pad"><div class="upper faint">Automate further</div><div class="small muted mt-s">Download the plan into your calendar, or wire a Zapier/Make webhook so posts go out on their own. <a class="link" href="#/connectors">Connectors →</a></div></div>
      </div>
    </div>`;
  },

  overview(v, vid) {
    const content = scope('content', vid);
    const today = todayISO();
    const in14 = toLocalDate(new Date(Date.now() + 14 * DAY));
    const upcoming = content.filter(c => c.date && c.date >= today && c.date <= in14 && c.status !== 'Published').sort((a, b) => a.date.localeCompare(b.date));
    const month = today.slice(0, 7);
    const published = content.filter(c => c.status === 'Published' && (c.date || '').startsWith(month)).length;
    const camps = scope('campaign', vid).filter(c => c.status === 'Active');
    const exps = scope('experiment', vid);
    const running = exps.filter(e => e.status === 'Running');
    const won = exps.filter(e => e.status === 'Won').length, lost = exps.filter(e => e.status === 'Lost').length;
    const byCh = {}; for (const c of content) byCh[c.channel || 'Other'] = (byCh[c.channel || 'Other'] || 0) + 1;
    const chMax = Math.max(1, ...Object.values(byCh));
    const lm = v && latestMetrics(store.vault, v.id);
    const funnel = lm ? [['Visitors', lm.last.visitors], ['Waitlist', lm.waitlist], ['Users', lm.users]].filter(x => x[1] != null) : [];
    return `<div class="grid g4 mb">
      ${[['Published this month', published], ['Scheduled · next 14d', upcoming.length], ['Active campaigns', camps.length], ['Experiments running', running.length]].map(([l, n]) => `<div class="card pad"><div class="score num">${n}</div><div class="tiny faint mt-s">${l}</div></div>`).join('')}
    </div>
    <div class="grid g-main">
      <div class="col gap-l">
        <div class="card"><div class="card-head"><h3>Up next</h3><div class="more"><a class="btn ghost sm" href="#/marketing?${vid ? `v=${vid}&` : ''}tab=calendar">Calendar</a></div></div>
          <div class="card-body">${upcoming.length ? `<div class="list">${upcoming.map(contentRow).join('')}</div>` : `<div class="faint small">Nothing scheduled in the next two weeks. <a class="link" data-a="mkPlan" data-v="${vid}">Have Claude plan a content sprint</a></div>`}</div></div>
        <div class="card"><div class="card-head"><h3>Active campaigns</h3></div><div class="card-body">${camps.length ? camps.map(campaignCard).join('') : `<div class="faint small">No active campaigns.</div>`}</div></div>
      </div>
      <div class="col gap-l">
        ${v ? `<div class="card pad"><div class="upper faint">Positioning</div>${v.oneLiner ? `<div class="quote mt-s" style="font-size:18px">${esc(v.oneLiner)}</div>` : `<div class="small muted mt-s">No one-liner yet.</div>`}<a class="link small mt-s" style="display:inline-block" href="#/marketing?v=${vid}&tab=positioning">Open positioning canvas →</a></div>` : ''}
        ${funnel.length > 1 ? `<div class="card pad"><div class="upper faint">Funnel</div><div class="funnel mt">${funnel.map(([l, n], i) => `<div class="funnel-step"><span class="muted">${l}</span><div class="funnel-bar" style="width:${Math.max(8, (n / funnel[0][1]) * 100)}%"></div><span class="num">${fmtNum(n, { compact: true })}${i ? ` <span class="faint tiny">${Math.round(n / funnel[i - 1][1] * 100)}%</span>` : ''}</span></div>`).join('')}</div></div>` : ''}
        <div class="card pad"><div class="upper faint">Channel mix</div><div class="bars mt">${Object.keys(byCh).length ? Object.entries(byCh).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div class="bar-row"><span>${esc(k)}</span><div class="bar"><i style="width:${n / chMax * 100}%"></i></div><span class="num faint">${n}</span></div>`).join('') : `<div class="faint small">Content you plan will show up here by channel.</div>`}</div></div>
        <div class="card pad"><div class="upper faint">Experiment record</div><div class="row gap-l mt"><div><div class="score num pos">${won}</div><div class="tiny faint">won</div></div><div><div class="score num neg">${lost}</div><div class="tiny faint">lost</div></div><div><div class="score num">${exps.filter(e => e.status === 'Backlog').length}</div><div class="tiny faint">in backlog</div></div></div></div>
      </div>
    </div>`;
  },

  positioning(v) {
    if (!v) return needVenture('Positioning');
    const blocks = [
      ['oneLiner', 'One-liner', 'The sentence on the homepage. Who it’s for + the outcome.'],
      ['icp', 'Ideal customer', 'Be painfully specific: role, situation, trigger moment.'],
      ['problem', 'Problem', 'What they struggle with today, in their words.'],
      ['valueProps', 'Value propositions', 'Top 3 outcomes, not features.'],
      ['differentiators', 'Why us / why now', 'Your unfair advantage and the shift that makes this possible.'],
      ['competitors', 'Alternatives', 'What they use instead (including spreadsheets and doing nothing).'],
      ['pricing', 'Pricing & offer', 'Price, packaging, early-access deal.'],
      ['voice', 'Brand voice', 'Three adjectives + words you never use.'],
      ['keywords', 'Keywords & hooks', 'Phrases your audience searches for or reacts to.'],
    ];
    const filled = blocks.filter(([k]) => v[k]).length;
    return `<div class="row between mb wrap"><div class="row gap-l"><div class="ring" style="--p:${Math.round(filled / blocks.length * 100)}"><span>${filled}/${blocks.length}</span></div><div class="muted small" style="max-width:460px">A sharp positioning canvas makes every post, landing page and pitch easier. Fill it yourself or let Claude draft it from what the studio knows.</div></div>
      <div class="row"><button class="btn" data-a="mkAsk" data-mode="positioning" data-v="${v.id}">${icon('claude')} Draft with Claude</button><button class="btn primary" data-a="editPositioning" data-v="${v.id}">${icon('edit')} Edit canvas</button></div></div>
    <div class="grid g3">${blocks.map(([k, l, hint]) => `<div class="card pad" style="cursor:pointer;min-height:140px" data-a="editPositioning" data-v="${v.id}"><div class="upper ${v[k] ? 'acc' : 'faint'}">${l}</div>${v[k] ? `<div class="prose mt-s" style="color:var(--text)">${md(v[k])}</div>` : `<div class="small faint mt-s">${hint}</div>`}</div>`).join('')}</div>`;
  },

  calendar(v, vid) {
    const now = new Date();
    if (!calMonth) calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const y = calMonth.getFullYear(), mo = calMonth.getMonth();
    const first = new Date(y, mo, 1);
    const startOff = (first.getDay() + 6) % 7;
    const start = new Date(y, mo, 1 - startOff);
    const content = scope('content', vid);
    const byDate = {}; for (const c of content) if (c.date) (byDate[c.date] ||= []).push(c);
    const unscheduled = content.filter(c => !c.date && c.status !== 'Published');
    const today = todayISO();
    let cells = '';
    for (let i = 0; i < 42; i++) {
      const d = new Date(start.getTime() + i * DAY + 3600e3);
      const iso = toLocalDate(d);
      const items = byDate[iso] || [];
      const other = d.getMonth() !== mo;
      if (i >= 35 && other && d.getDay() === 1) break;
      cells += `<div class="cal-d ${other ? 'other' : ''} ${iso === today ? 'today' : ''} ${items.length ? '' : 'emptyday'}"><div class="n"><span>${d.getDate()}<span class="hide-d" style="display:none"> ${d.toLocaleDateString(undefined, { weekday: 'short' })}</span></span><button class="btn ghost sm icon" style="width:18px;height:18px" data-a="mkAddOn" data-date="${iso}" data-v="${vid}" aria-label="Add">${icon('plus').replace('<svg', '<svg style="width:11px;height:11px"')}</button></div>${items.map(c => { const vv = store.one(c.ventureId); return `<div class="cal-ev ${c.status === 'Published' ? 'pub' : ''}" style="--c:${vv ? vColor(vv) : 'var(--accent)'}" data-a="edit" data-id="${c.id}" title="${esc(c.title)}">${esc(c.channel || '')} · ${esc(c.title)}</div>`; }).join('')}</div>`;
    }
    return `<div class="row between mb"><div class="row"><button class="btn sm icon" data-a="calShift" data-n="-1">${icon('back')}</button><h2 class="serif" style="margin:0;font-size:26px;min-width:190px;text-align:center">${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2><button class="btn sm icon" data-a="calShift" data-n="1">${icon('arrow')}</button><button class="btn ghost sm" data-a="calShift" data-n="0">Today</button></div>
      <button class="btn" data-a="mkPlan" data-v="${vid}">${icon('claude')} Plan a sprint with Claude</button></div>
    <div class="cal-wrap">
      <div><div class="cal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div class="cal-h">${d}</div>`).join('')}${cells}</div></div>
      <div class="card pad"><div class="upper faint">Unscheduled ideas</div><div class="list mt-s">${unscheduled.map(contentRow).join('') || `<div class="faint small">None.</div>`}</div><button class="btn sm mt" data-a="new" data-type="content" ${vid ? `data-venture="${vid}"` : ''}>${icon('plus')} Idea</button></div>
    </div>`;
  },

  campaigns(v, vid) {
    const cs = scope('campaign', vid);
    const order = { Active: 0, Planned: 1, Done: 2 };
    return `<div class="row between mb"><div class="muted small">A campaign is a focused push with one objective, a channel and a deadline.</div><button class="btn primary" data-a="new" data-type="campaign" ${vid ? `data-venture="${vid}"` : ''}>${icon('plus')} Campaign</button></div>
      ${cs.length ? `<div class="grid g2">${cs.sort((a, b) => order[a.status] - order[b.status]).map(campaignCard).join('')}</div>` : empty('No campaigns yet', 'Examples: “Waitlist push — 300 signups before launch”, “Product Hunt launch day”, “LinkedIn founder story series”.')}`;
  },

  experiments(v, vid) {
    const xs = scope('experiment', vid).map(x => ({ ...x, ice: (x.impact || 0) * (x.confidence || 0) * (x.ease || 0) })).sort((a, b) => b.ice - a.ice);
    const tone = { Won: 'pos', Lost: 'neg', Running: 'acc', Inconclusive: 'warn' };
    return `<div class="row between mb"><div class="muted small">Growth experiments ranked by ICE (impact × confidence × ease). Run the top one, record the result, repeat.</div><button class="btn primary" data-a="new" data-type="experiment" ${vid ? `data-venture="${vid}"` : ''}>${icon('plus')} Experiment</button></div>
    <div class="card" style="padding:8px 10px">${xs.length ? `<table class="ledger"><thead><tr><th>Hypothesis</th><th class="hide-m">Channel</th><th class="r">ICE</th><th>Status</th></tr></thead><tbody>${xs.map(x => `<tr data-a="edit" data-id="${x.id}"><td><div style="font-weight:500">${esc(truncate(x.hypothesis, 120))}</div><div class="tiny faint">${vTag(x.ventureId, !vid)}${x.metric ? ' · ' + esc(x.metric) : ''}${x.result ? ' · ' + esc(truncate(x.result, 60)) : ''}</div></td><td class="hide-m small muted">${esc(x.channel || '')}</td><td class="r num" style="font-weight:600">${x.ice}</td><td>${pill(x.status || 'Backlog', tone[x.status] || '')}</td></tr>`).join('')}</tbody></table>` : empty('No experiments yet', 'e.g. “If we post a build-in-public thread twice a week, waitlist signups grow 20% because founders follow the journey.”')}</div>`;
  },

  launch(v) {
    if (!v) return needVenture('A launch checklist');
    const items = store.all('task', t => t.ventureId === v.id && t.launch);
    const done = items.filter(t => t.status === 'done').length;
    const phases = ['Foundation', 'Pre-launch', 'Launch day', 'Post-launch'];
    return `<div class="row between mb wrap"><div class="row gap-l"><div class="ring" style="--p:${items.length ? Math.round(done / items.length * 100) : 0}"><span>${items.length ? Math.round(done / items.length * 100) : 0}%</span></div><div class="muted small" style="max-width:480px">A launch checklist for ${esc(v.name)}. Items are real tasks — they show up in Execute and on the venture board.</div></div>
      <div class="row">${items.length ? '' : `<button class="btn primary" data-a="mkLaunchTpl" data-v="${v.id}">${icon('flag')} Generate checklist</button>`}<button class="btn" data-a="mkAddLaunch" data-v="${v.id}">${icon('plus')} Item</button></div></div>
    ${items.length ? `<div class="grid g2">${phases.map(ph => { const its = items.filter(t => (t.phase || 'Foundation') === ph); return its.length ? `<div class="card"><div class="card-head"><h3>${ph}</h3><span class="faint small">${its.filter(t => t.status === 'done').length}/${its.length}</span></div><div class="card-body" style="padding-top:4px"><div class="list">${its.map(t => `<div class="li"><button class="tick ${t.status === 'done' ? 'on' : ''}" data-a="toggleTask" data-id="${t.id}"></button><div class="grow" style="cursor:pointer" data-a="edit" data-id="${t.id}"><div class="title small ${t.status === 'done' ? 'done-text' : ''}">${esc(t.title)}</div></div></div>`).join('')}</div></div></div>` : ''; }).join('')}</div>` : empty('No checklist yet', 'Generate a proven launch checklist, then trim it to fit.')}`;
  },

  studio(v, vid) {
    const prompts = [
      ['positioning', 'Positioning canvas', 'Draft the full positioning canvas from everything the studio knows.'],
      ['posts', 'Social posts', '5 posts for X/LinkedIn in your voice, returned as content items.'],
      ['plan', '30-day content sprint', 'A dated content calendar across your best channels.'],
      ['landing', 'Landing page copy', 'Hero, subhead, 3 value props, FAQ and CTA.'],
      ['launch', 'Launch plan', 'Pre-launch → launch day → week after, as a campaign + tasks.'],
      ['experiments', 'Growth experiments', '8 ICE-scored experiments for the current stage.'],
      ['email', 'Waitlist email', 'A warm update email for your waitlist.'],
      ['competitors', 'Competitor teardown', 'How alternatives position themselves and where the gap is.'],
    ];
    return `<div class="card pad mb" style="background:radial-gradient(600px 200px at 100% 0%, var(--accent-soft), transparent), var(--surface)">
      <div class="row gap-l wrap"><div class="grow" style="min-width:240px"><div class="upper acc">How it works</div><div class="small muted mt-s">Pick a job. The studio copies a prompt loaded with ${v ? esc(v.name) + '’s' : 'your'} context and opens Claude. Claude replies with a <span class="mono">venture-studio</span> block — paste it into <a class="link" href="#/bridge">Bridge → Import</a> and the drafts land on your calendar as content, campaigns and experiments. Uses your Claude subscription, zero API credits.</div></div></div>
    </div>
    ${!v ? `<div class="muted small mb">Tip: choose a venture above for sharper prompts.</div>` : ''}
    <div class="grid g4">${prompts.map(([k, l, d]) => `<div class="card pad choice" data-a="mkAsk" data-mode="${k}" data-v="${vid}">${icon('claude')}<b>${l}</b><div class="small muted">${d}</div></div>`).join('')}</div>`;
  },
};

function contentRow(c) {
  const tone = { Published: 'pos', Scheduled: 'info', Drafting: 'acc' };
  return `<div class="li click" data-a="edit" data-id="${c.id}"><span class="tag">${esc(c.channel || '—')}</span><div class="grow" style="min-width:0"><div class="title ellipsis small">${esc(c.title)}</div><div class="meta">${c.date ? fmtDate(c.date) : 'Unscheduled'} ${vTag(c.ventureId)}</div></div>${c.body && c.status !== 'Published' ? `<button class="btn ghost sm icon" title="Post" data-a="apPost" data-id="${c.id}">${icon('ext')}</button>` : ''}${pill(c.status || 'Idea', tone[c.status] || '')}</div>`;
}

function campaignCard(c) {
  const items = store.all('content', x => x.campaignId === c.id);
  const pub = items.filter(x => x.status === 'Published').length;
  const tone = { Active: 'acc', Done: 'pos' };
  return `<div class="card pad mb" style="cursor:pointer" data-a="edit" data-id="${c.id}">
    <div class="row between"><div style="font-weight:600">${esc(c.name)}</div>${pill(c.status || 'Planned', tone[c.status] || '')}</div>
    ${c.objective ? `<div class="small muted mt-s">${esc(c.objective)}</div>` : ''}
    <div class="row gap-s meta mt-s small faint wrap">${c.channel ? `<span class="tag">${esc(c.channel)}</span>` : ''}${c.start ? `<span>${fmtDate(c.start)}${c.end ? ' – ' + fmtDate(c.end) : ''}</span>` : ''}${vTag(c.ventureId)}${c.kpi ? `<span>KPI: ${esc(c.kpi)}</span>` : ''}</div>
    ${items.length ? `<div class="mt-s">${progress(pub / items.length * 100)}<div class="tiny faint mt-s">${pub}/${items.length} pieces published</div></div>` : ''}
  </div>`;
}

// ---------- autopilot ----------
const AP_DEFAULT = { ventures: null, channels: ['X', 'LinkedIn'], perWeek: 3, weeks: 2 };
function apVentures() {
  return store.ventures().filter(x => !['Archived', 'Completed', 'Paused', 'Idea'].includes(x.status) && x.category !== 'Experience' && !/personal/i.test(x.name));
}
function apCfg() {
  const c = { ...AP_DEFAULT, ...(local.autopilot || {}) };
  if (!c.ventures) c.ventures = apVentures().filter(x => ['Critical', 'High', 'Medium'].includes(x.priority)).map(x => x.id);
  return c;
}
const apSave = patch => { saveLocal({ autopilot: { ...apCfg(), ...patch } }); store.emit('ui'); };
on('apToggleV', el => { const c = apCfg(); const id = el.dataset.id; apSave({ ventures: c.ventures.includes(id) ? c.ventures.filter(x => x !== id) : [...c.ventures, id] }); });
on('apToggleCh', el => { const c = apCfg(); const ch = el.dataset.ch; const next = c.channels.includes(ch) ? c.channels.filter(x => x !== ch) : [...c.channels, ch]; if (next.length) apSave({ channels: next }); });
on('apPer', el => apSave({ perWeek: Number(el.value) }));
on('apWeeks', el => apSave({ weeks: Number(el.value) }));
on('apGenerate', el => {
  const c = apCfg();
  const ids = el.dataset.v ? [el.dataset.v] : c.ventures;
  if (!ids.length) return toast('Pick at least one venture', { error: true });
  const items = planSprint(store.vault, { ventureIds: ids, channels: c.channels, perWeek: c.perWeek, weeks: c.weeks });
  if (!items.length) return toast('Every angle for these ventures is already scheduled — add a venture or channel');
  store.mutate(x => { for (const it of items) V.put(x, 'content', it); V.logActivity(x, `Autopilot scheduled ${items.length} posts`, { kind: 'campaign' }); });
  toast(`Scheduled ${items.length} posts`);
});
on('apClear', () => { store.mutate(x => { for (const c of V.list(x, 'content', c => c.autopilot && c.status !== 'Published')) V.remove(x, c.id); }); toast('Cleared unposted drafts'); });
on('apSkip', el => { const c = store.one(el.dataset.id); if (!c) return; store.update(c.id, { date: toLocalDate(new Date(Date.now() + 2 * DAY)) }); toast('Moved 2 days later'); });
on('apCopy', el => { const c = store.one(el.dataset.id); if (c) copyText(c.body); });
on('apPost', el => {
  const c = store.one(el.dataset.id); if (!c) return;
  const t = shareTarget(c.channel, c.body || c.title);
  copyText(c.body || c.title, t.copyOnly ? `Caption copied — paste it in ${c.channel}` : `Opening ${c.channel} (text also copied)`);
  if (t.href) window.open(t.href, '_blank', 'noopener');
  store.mutate(x => { V.patch(x, c.id, { status: 'Published', publishedAt: new Date().toISOString() }); V.logActivity(x, `Posted on ${c.channel}: ${c.title}`, { ventureId: c.ventureId, kind: 'campaign' }); });
  fireWebhook({ title: c.title, body: c.body, channel: c.channel, venture: store.one(c.ventureId)?.name || '', date: c.date });
});

function postCard(c) {
  const vv = store.one(c.ventureId);
  return `<div class="post-card"><div class="row between"><div class="row gap-s"><span class="tag">${esc(c.channel)}</span><span class="small" style="font-weight:600">${esc(c.title)}</span></div><span class="tiny faint">${vv ? esc(vv.name) + ' · ' : ''}${fmtDate(c.date)}</span></div>
    <div class="post-body">${esc(c.body || '')}</div>
    <div class="row mt-s"><button class="btn sm primary" data-a="apPost" data-id="${c.id}">${icon('ext')} Post to ${esc(c.channel)}</button><button class="btn sm" data-a="apCopy" data-id="${c.id}">${icon('copy')} Copy</button><button class="btn ghost sm" data-a="edit" data-id="${c.id}">${icon('edit')} Edit</button><span class="grow"></span><button class="btn ghost sm" data-a="apSkip" data-id="${c.id}">Later</button></div></div>`;
}

// ---------- actions ----------
on('calShift', el => { const n = Number(el.dataset.n); const n0 = new Date(); calMonth = n === 0 ? new Date(n0.getFullYear(), n0.getMonth(), 1) : new Date(calMonth.getFullYear(), calMonth.getMonth() + n, 1); store.emit('ui'); });
on('mkAddOn', el => edit('content', null, { date: el.dataset.date, status: 'Scheduled', ...(el.dataset.v ? { ventureId: el.dataset.v } : {}) }));
on('mkAsk', el => askClaude('mk:' + el.dataset.mode, { ventureId: el.dataset.v || null }));
on('mkPlan', el => askClaude('mk:plan', { ventureId: el.dataset.v || null }));

const POS_FIELDS = [
  { key: 'oneLiner', label: 'One-liner', full: true },
  { key: 'icp', label: 'Ideal customer', kind: 'textarea', rows: 2 },
  { key: 'problem', label: 'Problem', kind: 'textarea', rows: 2 },
  { key: 'valueProps', label: 'Value propositions', kind: 'textarea', rows: 3 },
  { key: 'differentiators', label: 'Why us / why now', kind: 'textarea', rows: 2 },
  { key: 'competitors', label: 'Alternatives & competitors', kind: 'textarea', rows: 2 },
  { key: 'pricing', label: 'Pricing & offer', kind: 'textarea', rows: 2 },
  { key: 'voice', label: 'Brand voice', kind: 'textarea', rows: 2 },
  { key: 'keywords', label: 'Keywords & hooks', kind: 'textarea', rows: 2 },
];
on('editPositioning', el => {
  const v = store.one(el.dataset.v); if (!v) return;
  import('../ui.js').then(u => u.formModal({ title: `${v.name} · positioning`, fields: POS_FIELDS, data: v, wide: true, onSave: vals => { store.mutate(x => { V.patch(x, v.id, vals); V.logActivity(x, 'Positioning updated', { ventureId: v.id, kind: 'campaign' }); }); toast('Positioning saved'); } }));
});

on('mkAddLaunch', el => edit('task', null, { ventureId: el.dataset.v, launch: true, phase: 'Pre-launch' }));

const LAUNCH_TEMPLATE = {
  Foundation: ['Write the one-liner and positioning canvas', 'Landing page with clear CTA', 'Waitlist / signup form connected', 'Analytics installed (signups, activation)', 'Define activation event and launch success metric'],
  'Pre-launch': ['List 50 people/communities to tell personally', 'Draft launch announcement post', 'Record a 60-second demo video', 'Prepare Product Hunt / Hacker News assets', 'Email waitlist a sneak peek and launch date', 'Line up 5 friendly users to give early feedback'],
  'Launch day': ['Publish launch posts across channels', 'Email the waitlist', 'Reply to every comment within an hour', 'Post in 3 relevant communities (follow their rules)'],
  'Post-launch': ['Collect feedback from first 20 users', 'Write a launch retrospective (decisions + lessons)', 'Log metrics snapshot day 1, 7, 30', 'Pick the best-performing channel and double down'],
};
on('mkLaunchTpl', el => {
  const vid = el.dataset.v;
  store.mutate(x => {
    for (const [phase, items] of Object.entries(LAUNCH_TEMPLATE)) for (const t of items) V.put(x, 'task', { title: t, ventureId: vid, launch: true, phase, status: 'todo', priority: phase === 'Launch day' ? 'High' : 'Medium' });
    V.logActivity(x, 'Launch checklist created', { ventureId: vid, kind: 'campaign' });
  });
  toast('Launch checklist created');
});
