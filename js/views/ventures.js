// Ventures: portfolio grid and the per-venture workspace.
import { store } from '../store.js';
import { esc, icon, statusPill, priPill, pill, healthBadge, ventureIcon, vColor, fmtNum, delta, empty, progress, md, lineChart, sparkline, dateLabel, popMenu, toast, modal, $, $$, copyText } from '../ui.js';
import { latestMetrics, ventureHealth, isActiveVenture, challengeQuestions, metricSeries, opportunityScore, CRITERIA } from '../core/insights.js';
import { fmtDate, daysBetween, relTime, todayISO, nowISO, truncate, fmtMoney } from '../core/util.js';
import { buildBrief } from '../core/brief.js';
import { taskRow, sortTasks, noteCard, decisionRow, activityList, recentActivity, sectionHead, vTag } from './common.js';
import { edit } from '../schema.js';
import { on } from '../actions.js';
import * as V from '../core/vault.js';
import { askClaude } from './advisor.js';
import { boardReview } from '../core/board.js';
import { signals, grouped, UNFILED, isClosed, OUTCOMES } from '../core/folders.js';
import { sigDot, legend, sortSelect, sortMode, isCollapsed } from './vfolders.js';
import { ghState } from './connectors.js';
import { repoFor, shipLabel } from '../core/github.js';

const TABS = [
  ['overview', 'Overview'], ['tasks', 'Tasks'], ['roadmap', 'Roadmap'], ['notes', 'Notes'], ['decisions', 'Decisions'],
  ['assumptions', 'Assumptions'], ['metrics', 'Metrics'], ['research', 'Research'], ['people', 'People'], ['history', 'History'],
];

export function title(r) {
  if (r.name === 'v') return store.one(r.parts[1])?.name || 'Venture';
  return 'Ventures';
}
export function crumbs(r) {
  if (r.name === 'v') { const v = store.one(r.parts[1]); return [{ label: 'Ventures', href: '#/ventures' }, { label: v?.name || '—' }]; }
  return [{ label: 'Ventures' }];
}

let filter = 'active';
export function render(r) {
  if (r.name === 'v') return workspace(r);
  const all = store.ventures();
  const groups = { active: all.filter(v => isActiveVenture(v) && !isClosed(v)), focus: all.filter(v => v.focus && isActiveVenture(v) && !isClosed(v)), dormant: all.filter(v => v.status === 'Paused' && !isClosed(v)), closed: all.filter(isClosed), all };
  const list = groups[filter] || groups.active;
  return `
  <div class="page-head">
    <div><div class="eyebrow">Portfolio</div><h1>Ventures</h1><div class="sub">Businesses, software, websites, research and experiences — each with its own workspace.</div></div>
    <div class="actions"><button class="btn" data-a="go" data-href="#/advisor?tab=compare">${icon('scale')} Compare</button><button class="btn primary" data-a="new" data-type="venture">${icon('plus')} New venture</button></div>
  </div>
  <div class="row between wrap mb gap-s"><div class="chips">${[['active', 'Active'], ['focus', 'Focus'], ['dormant', 'Paused'], ['closed', 'Closed'], ['all', 'All']].map(([k, l]) => `<button class="chip ${filter === k ? 'on' : ''}" data-a="vFilter" data-k="${k}">${l} <span class="faint">${groups[k].length}</span></button>`).join('')}</div>
    <div class="row gap-s wrap">${sortSelect()}<button class="btn sm" data-a="newFolder">${icon('layers')} New folder</button></div></div>
  ${legend()}
  ${list.length ? (() => { const sig = signals(store.vault); const gs = grouped(store.vault, list, sortMode()); const flat = gs.length === 1 && gs[0].name === UNFILED;
    let pShut = false; return gs.map(g => { if (g.depth === 1 && pShut) return ''; if (!['active', 'all'].includes(filter) && !(g.total ?? g.items.length)) return ''; const shut = isCollapsed('page', g.name); if (!g.depth) pShut = shut; const c = { red: 0, yellow: 0, green: 0, grey: 0 }; g.items.forEach(v => c[sig[v.id].color]++);
      return `<section class="vfolder ${shut ? 'shut' : ''} ${g.depth ? 'sub' : ''}" data-drop-folder="${esc(g.name)}">
        ${flat ? '' : `<div class="vfolder-h"><button class="vfolder-t" data-a="toggleFolder" data-where="page" data-folder="${esc(g.name)}"><svg class="caret" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg><h2>${esc(g.label || g.name)}</h2><span class="cnt">${g.total ?? g.items.length}</span>${g.depth && OUTCOMES[g.label] ? `<span class="tiny faint">${esc(OUTCOMES[g.label].hint)}</span>` : ''}</button><span class="row gap-s tiny faint">${['red', 'yellow', 'green', 'grey'].filter(k => c[k]).map(k => `<span class="row" style="gap:5px">${sigDot({ color: k, label: '' })}${c[k]}</span>`).join('')}</span>${g.name !== UNFILED && !g.depth && g.name !== 'Closed' ? `<button class="btn ghost sm icon" data-a="folderMenu" data-folder="${esc(g.name)}" title="Folder options">${icon('more')}</button>` : ''}</div>`}
        ${shut || (g.hasKids && !g.items.length) ? '' : `<div class="grid g3">${g.items.map(v => card(v, sig[v.id], g.name)).join('') || `<div class="drop-hint">Drag ventures here</div>`}</div>`}
      </section>`; }).join(''); })() : empty('No ventures here', 'Add a startup, an internship, a side project — anything you are building or learning from.', `<button class="btn primary" data-a="new" data-type="venture">${icon('plus')} New venture</button>`)}`;
}
on('vFilter', el => { filter = el.dataset.k; store.emit('ui'); });

function card(v, sg = null, folder = '') {
  const m = latestMetrics(store.vault, v.id);
  const h = ventureHealth(store.vault, v);
  const next = store.all('task', t => t.ventureId === v.id && t.status !== 'done').length;
  const s = m ? m.series.slice(-10) : [];
  return `<div class="card vcard" style="--c:${vColor(v)}" data-a="go" data-href="#/v/${v.id}" draggable="true" data-drag-v="${v.id}" data-folder="${esc(folder || UNFILED)}">
    <div class="row">${sg ? `<span class="vcard-sig">${sigDot(sg)}</span>` : ''}${ventureIcon(v)}<div class="grow" style="min-width:0"><h3 class="ellipsis">${esc(v.name)}${v.focus ? ` <span class="acc" style="font-size:12px">★</span>` : ''}</h3><div class="faint tiny ellipsis">${esc(v.url || v.category || '')}</div></div>${statusPill(v.status)}${v.closed ? `<button class="btn ghost sm vcard-close" data-a="reopenVenture" data-id="${v.id}" title="Bring it back">${icon('back')} Reopen</button>` : `<button class="btn ghost sm vcard-close" data-a="closeVenture" data-id="${v.id}" title="Close it — moves to Closed and stops tracking it">${icon('check')} Close</button>`}<button class="btn ghost sm icon vcard-more" data-a="vcardMenu" data-id="${v.id}" title="Move, flag, pin">${icon('more')}</button></div>
    ${sg && sg.color === 'red' ? `<div class="vcard-alert">${esc(sg.label.replace('Needs attention — ', ''))}</div>` : ''}
    <div class="sum">${esc(v.oneLiner || v.summary || 'No summary yet.')}</div>
    ${m ? `<div class="row between"><div class="row gap-l">${m.users !== null ? `<div><div class="num" style="font-size:17px;font-weight:500">${fmtNum(m.users, { compact: true })}</div><div class="tiny faint">users ${delta(m.dUsers)}</div></div>` : ''}${m.waitlist !== null ? `<div><div class="num" style="font-size:17px;font-weight:500">${fmtNum(m.waitlist, { compact: true })}</div><div class="tiny faint">waitlist ${delta(m.dWaitlist)}</div></div>` : ''}</div>${sparkline(s.map(x => (x.users || 0) + (x.waitlist || 0)), { w: 80, h: 28, color: vColor(v) })}</div>` : ''}
    <div class="foot">${healthBadge(h)}<span>·</span><span>${next} open</span><span>·</span><span>${esc(v.stage || '')}</span><span style="margin-left:auto">${relTime(h.touch)}</span></div>
  </div>`;
}

// ---------------- workspace ----------------
function workspace(r) {
  const v = store.one(r.parts[1]);
  if (!v || v.type !== 'venture') return empty('Venture not found', 'It may have been deleted on another device.', `<a class="btn" href="#/ventures">Back to ventures</a>`);
  const tab = r.parts[2] || 'overview';
  const m = latestMetrics(store.vault, v.id);
  const h = ventureHealth(store.vault, v);
  const count = t => store.all(t, x => x.ventureId === v.id).length;
  const counts = { tasks: store.all('task', t => t.ventureId === v.id && t.status !== 'done').length, notes: count('note'), decisions: count('decision'), assumptions: count('assumption'), research: count('research'), people: count('person'), roadmap: count('milestone') };
  return `
  <div class="v-hero">
    ${ventureIcon(v, true)}
    <div style="min-width:0">
      <h1>${esc(v.name)}</h1>
      <div class="meta">${statusPill(v.status)}${pill(v.stage || 'Exploration')}${pill(v.category || 'Business')}${priPill(v.priority)}${v.url ? `<a class="small muted row gap-s" style="display:inline-flex" href="${/^https?:/.test(v.url) ? esc(v.url) : 'https://' + esc(v.url)}" target="_blank" rel="noopener">${esc(v.url)} ${icon('ext').replace('<svg', '<svg style="width:12px;height:12px"')}</a>` : ''}</div>
    </div>
    <div class="actions">
      <button class="btn" data-a="askVenture" data-id="${v.id}">${icon('claude')} Ask Claude</button>
      <button class="btn" data-a="edit" data-id="${v.id}">${icon('edit')} Edit</button>
      ${v.closed ? `<button class="btn" data-a="reopenVenture" data-id="${v.id}">${icon('back')} Reopen</button>` : `<button class="btn" data-a="closeVenture" data-id="${v.id}" title="Moves it to Closed and stops tracking it">${icon('check')} Close</button>`}
      <button class="btn icon" data-a="ventureMenu" data-id="${v.id}" aria-label="More">${icon('more')}</button>
    </div>
  </div>
  <div class="stat-strip">
    <div><div class="v num">${m && m.users !== null ? fmtNum(m.users) : '—'} <span class="small">${m ? delta(m.dUsers) : ''}</span></div><div class="l">Users</div></div>
    <div><div class="v num">${m && m.waitlist !== null ? fmtNum(m.waitlist) : '—'} <span class="small">${m ? delta(m.dWaitlist) : ''}</span></div><div class="l">Waitlist</div></div>
    <div><div class="v num">${counts.tasks}</div><div class="l">Open tasks${h.overdue ? ` · <span class="neg">${h.overdue} overdue</span>` : ''}</div></div>
    <div><div class="v">${healthBadge(h)}</div><div class="l">Touched ${relTime(h.touch)}</div></div>
  </div>
  <nav class="tabs">${TABS.map(([k, l]) => `<a href="#/v/${v.id}/${k}" class="${tab === k ? 'on' : ''}">${l}${counts[k] ? `<span class="count">${counts[k]}</span>` : ''}</a>`).join('')}<a href="#/marketing?v=${v.id}">Marketing ${icon('ext').replace('<svg', '<svg style="width:11px;height:11px"')}</a></nav>
  ${(TAB_RENDER[tab] || TAB_RENDER.overview)(v)}`;
}

const TAB_RENDER = {
  overview(v) {
    const tasks = sortTasks(store.all('task', t => t.ventureId === v.id && t.status !== 'done')).slice(0, 6);
    const goals = store.all('goal', g => g.ventureId === v.id && !g.week && g.status !== 'Dropped');
    const ms = store.all('milestone', m => m.ventureId === v.id).sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
    const decisions = store.all('decision', d => d.ventureId === v.id).sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 3);
    const qs = challengeQuestions(store.vault, v, 3);
    const score = opportunityScore(v.scores || {});
    return `<div class="grid g-main">
      <div class="col gap-l">
        <div class="card pad">
          <div class="row between"><div class="upper faint">About</div><button class="btn ghost sm" data-a="edit" data-id="${v.id}">${icon('edit')}</button></div>
          ${v.oneLiner ? `<div class="quote mt-s" style="font-size:19px">${esc(v.oneLiner)}</div>` : ''}
          <div class="prose mt-s">${v.summary ? md(v.summary) : `<span class="faint">Describe what ${esc(v.name)} is. </span><a class="link" data-a="edit" data-id="${v.id}">Add a summary</a>`}</div>
          ${v.thesis ? `<div class="divider"></div><div class="upper faint">Why it matters</div><div class="prose mt-s">${md(v.thesis)}</div>` : ''}
        </div>
        <div class="card">
          <div class="card-head"><h3>Next actions</h3><div class="more"><a class="btn ghost sm" href="#/v/${v.id}/tasks">Board</a></div></div>
          <div class="card-body" style="padding-top:4px">
            <form class="row mt-s" data-quickadd="${v.id}"><input class="input" name="t" placeholder="Add a task and press Enter"></form>
            <div class="list mt-s">${tasks.map(t => taskRow(t, { showVenture: false })).join('') || `<div class="faint small" style="padding:10px 0">No open tasks. What is the single next step?</div>`}</div>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><h3>Goals</h3><div class="more"><button class="btn ghost sm" data-a="new" data-type="goal" data-venture="${v.id}">${icon('plus')} Goal</button></div></div>
          <div class="card-body">${goals.length ? goals.map(g => `<div style="padding:8px 0;cursor:pointer" data-a="edit" data-id="${g.id}"><div class="row between small"><span style="font-weight:500" class="${g.status === 'Done' ? 'done-text' : ''}">${esc(g.title)}</span><span class="faint num">${g.progress || 0}%${g.due ? ' · ' + fmtDate(g.due) : ''}</span></div><div class="mt-s">${progress(g.progress)}</div>${g.target ? `<div class="tiny faint mt-s">${esc(g.target)}</div>` : ''}</div>`).join('') : `<div class="faint small">What does success look like this quarter?</div>`}</div>
        </div>
        <div class="card">
          <div class="card-head"><h3>Roadmap</h3><div class="more"><a class="btn ghost sm" href="#/v/${v.id}/roadmap">Open</a></div></div>
          <div class="card-body">${roadmapTrack(ms)}</div>
        </div>
      </div>
      <div class="col gap-l">
        <div class="card pad" style="background:radial-gradient(400px 160px at 100% 0%, var(--accent-soft), transparent), var(--surface)">
          <div class="row between"><div class="upper acc">Advisor challenge</div><button class="btn ghost sm" data-a="askVenture" data-id="${v.id}" data-mode="challenge">${icon('claude')} Go deeper</button></div>
          <div class="col mt-s" style="gap:12px">${qs.map(q => `<div class="small" style="line-height:1.5">${esc(q)}</div>`).join('<div class="divider" style="margin:0"></div>')}</div>
        </div>
        ${(() => { const g = ghState(); const r = g?.repos && repoFor(v, g.repos); const sched = store.all('content', c => c.ventureId === v.id && c.status !== 'Published' && c.date).length; const posted = store.all('content', c => c.ventureId === v.id && c.status === 'Published').length; return `<div class="card pad">
          <div class="row between"><div class="upper faint">Shipping & marketing</div><a class="btn ghost sm" href="#/marketing?v=${v.id}&tab=autopilot">${icon('bolt')} Autopilot</a></div>
          <div class="row gap-l mt-s"><div><div class="score num">${sched}</div><div class="tiny faint">posts scheduled</div></div><div><div class="score num pos">${posted}</div><div class="tiny faint">posted</div></div></div>
          ${r ? `<div class="small muted mt-s">${icon('layers').replace('<svg', '<svg style="width:13px;height:13px;vertical-align:-2px"')} <a class="link" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.full)}</a> · ${shipLabel(r)}${r.stars ? ` · ★ ${r.stars}` : ''}</div>` : `<div class="tiny faint mt-s">No public GitHub repo linked${v.repo ? ' (private repos stay hidden)' : ''}.</div>`}
        </div>`; })()}
        ${(() => { const b = boardReview(store.vault, v); const tone = { 'Back it': 'pos', 'Fix first': 'acc', Concerned: 'warn', Pass: 'neg' }; return `<div class="card" style="cursor:pointer" data-a="go" data-href="#/advisor?tab=board&v=${v.id}">
          <div class="card-head"><h3>Advisory board</h3><div class="more">${pill(b.consensus, tone[b.consensus])}</div></div>
          <div class="card-body"><div class="row gap-l"><div class="score num">${b.avg}</div><div class="grow small muted">${b.reviews.filter(r => !(v.category === 'Experience' && ['investor', 'cfo', 'growth'].includes(r.advisor.id))).map(r => `<span title="${esc(r.advisor.name)}: ${r.verdict}" style="display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:4px;background:${r.score >= 72 ? 'var(--pos)' : r.score >= 55 ? 'var(--accent)' : r.score >= 38 ? 'var(--warn)' : 'var(--neg)'}"></span>`).join('')}<div class="mt-s">Top concern (${esc(b.weakest.advisor.name.replace('The ', ''))}): ${esc((b.weakest.points.find(p => p.startsWith('−')) || b.weakest.points[0] || '').replace(/^[−+?·]\s*/, ''))}</div></div></div></div>
        </div>`; })()}
        <div class="card">
          <div class="card-head"><h3>Opportunity score</h3><div class="more"><button class="btn ghost sm" data-a="scoreVenture" data-id="${v.id}">${score === null ? 'Score it' : 'Rescore'}</button></div></div>
          <div class="card-body">${score === null ? `<div class="faint small">Rate market, pain, edge, energy and effort to compare this against other ventures and ideas.</div>` : `<div class="row gap-l"><div class="score num">${score}</div><div class="bars grow">${CRITERIA.map(c => `<div class="bar-row"><span>${c.label.replace(' (low = good)', '')}</span><div class="bar"><i style="width:${(v.scores?.[c.key] || 0) * 20}%"></i></div><span class="num faint">${v.scores?.[c.key] || '–'}</span></div>`).join('')}</div></div>`}</div>
        </div>
        <div class="card">
          <div class="card-head"><h3>Recent decisions</h3><div class="more"><button class="btn ghost sm" data-a="new" data-type="decision" data-venture="${v.id}">${icon('plus')}</button></div></div>
          <div class="card-body">${decisions.length ? `<div class="list">${decisions.map(d => decisionRow(d, { showVenture: false })).join('')}</div>` : `<div class="faint small">Log decisions with their reasoning — future you will thank you.</div>`}</div>
        </div>
        <div class="card">
          <div class="card-head"><h3>History</h3><div class="more"><a class="btn ghost sm" href="#/v/${v.id}/history">All</a></div></div>
          <div class="card-body" style="padding-top:4px">${activityList(recentActivity(a => a.ventureId === v.id), { showVenture: false, limit: 6 })}</div>
        </div>
      </div>
    </div>`;
  },

  tasks(v) {
    const ts = store.all('task', t => t.ventureId === v.id);
    const lanes = [['todo', 'To do'], ['doing', 'In progress'], ['done', 'Done']];
    return `<div class="row between mb"><form class="row grow" data-quickadd="${v.id}" style="max-width:520px"><input class="input" name="t" placeholder="Add a task and press Enter"></form><button class="btn" data-a="new" data-type="task" data-venture="${v.id}">${icon('plus')} Detailed task</button></div>
    <div class="board">${lanes.map(([k, l]) => {
      let items = sortTasks(ts.filter(t => (t.status || 'todo') === k));
      if (k === 'done') items = items.sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || '')).slice(0, 25);
      return `<div class="lane" data-lane="${k}"><div class="lane-head">${l}<span class="faint">${ts.filter(t => (t.status || 'todo') === k).length}</span></div>
        ${items.map(t => `<div class="kcard" draggable="true" data-task="${t.id}" data-a="edit" data-id="${t.id}"><div class="kt ${k === 'done' ? 'done-text' : ''}">${esc(t.title)}</div><div class="km">${t.priority === 'High' ? priPill('High') : ''}${t.due && k !== 'done' ? dateLabel(t.due) : ''}${t.today ? '<span class="acc">★ Today</span>' : ''}</div></div>`).join('')}
      </div>`;
    }).join('')}</div><div class="faint tiny mt">Drag cards between columns.</div>`;
  },

  roadmap(v) {
    const ms = store.all('milestone', m => m.ventureId === v.id).sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
    const today = todayISO();
    return `<div class="row between mb"><div class="muted small">Milestones on a timeline. Mark them done to build your venture’s history.</div><button class="btn primary" data-a="new" data-type="milestone" data-venture="${v.id}">${icon('flag')} Milestone</button></div>
    <div class="card pad mb">${roadmapTrack(ms)}</div>
    <div class="card pad">${ms.length ? `<div class="timeline">${ms.map(m => {
      const cls = m.status === 'Done' ? 'done' : m.status === 'Missed' ? 'miss' : m.status === 'In progress' ? 'now' : '';
      return `<div class="tl-item ${cls}" style="cursor:pointer" data-a="edit" data-id="${m.id}"><div class="tl-date">${m.date ? fmtDate(m.date, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No date'} · ${esc(m.status || 'Planned')}${m.date && m.status !== 'Done' && m.date < today ? ' · <span class="neg">past due</span>' : ''}</div><div style="font-weight:500">${esc(m.title)}</div>${m.description ? `<div class="small muted">${esc(m.description)}</div>` : ''}</div>`;
    }).join('')}</div>` : empty('No milestones yet', 'Break the journey into 3–6 visible checkpoints: first prototype, first user, launch, first revenue…')}</div>`;
  },

  notes(v) {
    const ns = store.all('note', n => n.ventureId === v.id).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updatedAt.localeCompare(a.updatedAt));
    return `<div class="row between mb"><div class="muted small">${ns.length} note${ns.length === 1 ? '' : 's'}</div><button class="btn primary" data-a="new" data-type="note" data-venture="${v.id}">${icon('plus')} Note</button></div>
    ${ns.length ? `<div class="grid g2">${ns.map(n => noteCard(n, { showVenture: false })).join('')}</div>` : empty('No notes yet', 'Meeting notes, specs, brainstorms — or ask Claude to push a summary here.')}`;
  },

  decisions(v) {
    const ds = store.all('decision', d => d.ventureId === v.id).sort((a, b) => (b.date || b.createdAt).localeCompare(a.date || a.createdAt));
    return `<div class="row between mb"><div class="muted small">A decision log keeps you honest: what you chose, why, and what you ruled out.</div><button class="btn primary" data-a="new" data-type="decision" data-venture="${v.id}">${icon('plus')} Decision</button></div>
    <div class="card pad">${ds.length ? `<div class="list">${ds.map(d => decisionRow(d, { showVenture: false })).join('')}</div>` : empty('No decisions logged')}</div>`;
  },

  assumptions(v) {
    const as = store.all('assumption', a => a.ventureId === v.id);
    const order = { High: 0, Medium: 1, Low: 2 };
    const cols = ['Untested', 'Testing', 'Validated', 'Invalidated'];
    return `<div class="row between mb"><div class="muted small">Every venture rests on beliefs. Write them down, rank by risk, test the scariest first.</div><button class="btn primary" data-a="new" data-type="assumption" data-venture="${v.id}">${icon('plus')} Assumption</button></div>
    <div class="board">${cols.map(c => `<div class="lane"><div class="lane-head">${c}<span class="faint">${as.filter(a => (a.status || 'Untested') === c).length}</span></div>
      ${as.filter(a => (a.status || 'Untested') === c).sort((a, b) => order[a.risk] - order[b.risk]).map(a => `<div class="kcard" data-a="edit" data-id="${a.id}" style="cursor:pointer"><div class="kt">${esc(a.statement)}</div><div class="km">${pill(a.risk + ' risk', a.risk === 'High' ? 'neg' : a.risk === 'Medium' ? 'warn' : '')}</div>${a.test ? `<div class="tiny faint mt-s">Test: ${esc(truncate(a.test, 100))}</div>` : ''}</div>`).join('')}
    </div>`).join('')}</div>`;
  },

  metrics(v) {
    const s = metricSeries(store.vault, v.id);
    const labels = s.map(m => fmtDate(m.date));
    const has = k => s.some(m => m[k] !== undefined && m[k] !== null);
    const series = [has('users') && { name: 'Users', color: 'var(--pos)', values: s.map(m => m.users ?? null) }, has('waitlist') && { name: 'Waitlist', color: 'var(--info)', values: s.map(m => m.waitlist ?? null) }].filter(Boolean);
    const rev = has('revenue') ? [{ name: 'MRR', color: 'var(--accent)', values: s.map(m => m.revenue ?? null) }] : [];
    const latest = latestMetrics(store.vault, v.id);
    const funnel = latest && latest.last.visitors ? [['Visitors', latest.last.visitors], ['Waitlist', latest.waitlist], ['Users', latest.users]].filter(x => x[1] !== null) : null;
    return `<div class="row between mb wrap"><div class="muted small">Snapshots you log (or Claude pushes, or your metrics endpoint reports).${v.metricsUrl ? ` Auto-fetching from <span class="mono">${esc(truncate(v.metricsUrl, 40))}</span>` : ''}</div><button class="btn primary" data-a="new" data-type="metric" data-venture="${v.id}">${icon('plus')} Log snapshot</button></div>
    <div class="grid ${funnel ? 'g-main' : ''}">
      <div class="card pad"><div class="row between"><div class="upper faint">Audience</div><div class="legend">${series.map(x => `<span><i style="background:${x.color}"></i>${x.name}</span>`).join('')}</div></div><div class="mt">${lineChart(series, { labels })}</div></div>
      ${funnel ? `<div class="card pad"><div class="upper faint">Funnel (latest)</div><div class="funnel mt">${funnel.map(([l, n], i) => `<div class="funnel-step"><span class="muted">${l}</span><div class="funnel-bar" style="width:${Math.max(8, (n / funnel[0][1]) * 100)}%"></div><span class="num">${fmtNum(n, { compact: true })}${i ? ` <span class="faint tiny">${Math.round((n / funnel[i - 1][1]) * 100)}%</span>` : ''}</span></div>`).join('')}</div></div>` : ''}
    </div>
    ${rev.length ? `<div class="card pad mt"><div class="upper faint">Revenue (MRR)</div><div class="mt">${lineChart(rev, { labels, h: 160 })}</div></div>` : ''}
    <div class="card mt" style="padding:8px 10px">${s.length ? `<table class="ledger"><thead><tr><th>Date</th><th class="r">Users</th><th class="r">Waitlist</th><th class="r hide-m">MRR</th><th class="r hide-m">Visitors</th><th class="hide-m">Note</th></tr></thead><tbody>${s.slice().reverse().map(m => `<tr data-a="edit" data-id="${m.id}"><td>${fmtDate(m.date, { month: 'short', day: 'numeric', year: 'numeric' })}</td><td class="r num">${fmtNum(m.users)}</td><td class="r num">${fmtNum(m.waitlist)}</td><td class="r num hide-m">${m.revenue != null ? fmtMoney(m.revenue) : '—'}</td><td class="r num hide-m">${fmtNum(m.visitors)}</td><td class="hide-m small muted">${esc(m.note || (m.source === 'endpoint' ? 'auto' : m.source === 'claude' ? 'via Claude' : ''))}</td></tr>`).join('')}</tbody></table>` : empty('No snapshots yet', 'Log users, waitlist, revenue or visitors. Weekly is plenty.')}</div>`;
  },

  research(v) {
    const rs = store.all('research', r => r.ventureId === v.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return `<div class="row between mb"><div class="muted small">Research linked to ${esc(v.name)}. Everything also lives in the Research Center.</div><button class="btn primary" data-a="new" data-type="research" data-venture="${v.id}">${icon('plus')} Research</button></div>
    <div class="card pad">${rs.length ? `<div class="list">${rs.map(r => `<div class="li click" data-a="edit" data-id="${r.id}"><span class="faint">${icon('research').replace('<svg', '<svg style="width:16px;height:16px"')}</span><div class="grow" style="min-width:0"><div class="title ellipsis">${esc(r.title)}</div><div class="meta ellipsis">${esc(r.topic)} · ${esc(r.kind)}${r.summary ? ' · ' + esc(truncate(r.summary, 100)) : ''}</div></div>${pill(r.status || 'Inbox')}</div>`).join('')}</div>` : empty('Nothing linked yet', 'Market sizing, competitors, regulations, user interviews…')}</div>`;
  },

  people(v) {
    const ps = store.all('person', p => p.ventureId === v.id);
    return `<div class="row between mb"><div class="muted small">Advisors, users, partners, colleagues.</div><button class="btn primary" data-a="new" data-type="person" data-venture="${v.id}">${icon('plus')} Person</button></div>
    <div class="card pad">${ps.length ? `<div class="list">${ps.map(personRow).join('')}</div>` : empty('No people yet')}</div>`;
  },

  history(v) {
    const acts = recentActivity(a => a.ventureId === v.id);
    return `<div class="row between mb"><form class="row grow" data-logform="${v.id}" style="max-width:620px"><input class="input" name="t" placeholder="Log a moment: “Talked to 3 advisors about pricing”"><button class="btn">Log</button></form></div>
    <div class="card pad">${acts.length ? `<div class="timeline">${acts.map(a => `<div class="tl-item ${a.kind === 'milestone' ? 'done' : ''}"><div class="tl-date">${new Date(a.at).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}${a.source === 'claude' ? ' · via Claude' : ''}</div><div class="small">${esc(a.text)}</div></div>`).join('')}</div>` : empty('No history yet')}</div>`;
  },
};

export function personRow(p) {
  return `<div class="li click" data-a="edit" data-id="${p.id}"><span class="mono-ico" style="--c:var(--text-2);width:30px;height:30px;font-size:14px">${esc((p.name || '?')[0])}</span><div class="grow" style="min-width:0"><div class="title">${esc(p.name)}</div><div class="meta ellipsis">${esc([p.role, p.org].filter(Boolean).join(' · '))}${p.lastContact ? ' · last ' + fmtDate(p.lastContact) : ''}</div></div>${p.nextFollowUp ? `<span class="small">follow up ${dateLabel(p.nextFollowUp)}</span>` : ''}</div>`;
}

export function roadmapTrack(ms) {
  const dated = ms.filter(m => m.date);
  if (!dated.length) return `<div class="faint small">No dated milestones. <a class="link" data-a="new" data-type="milestone" data-venture="${ms[0]?.ventureId || ''}">Add one</a></div>`;
  const ts = dated.map(m => new Date(m.date + 'T00:00').getTime());
  const now = Date.now();
  let min = Math.min(...ts, now), max = Math.max(...ts, now);
  const pad = (max - min) * 0.08 || 864e5 * 7; min -= pad; max += pad;
  const X = t => ((t - min) / (max - min)) * 100;
  return `<div class="roadmap"><div class="rm-track"><div class="rm-line"></div><div class="rm-today" style="left:${X(now)}%"><span>Today</span></div>
    ${dated.map(m => `<div class="rm-pt ${m.status === 'Done' ? 'done' : m.status === 'In progress' ? 'prog' : ''}" style="left:${X(new Date(m.date + 'T00:00').getTime())}%" data-a="edit" data-id="${m.id}" title="${esc(m.title)} · ${m.date}"><i></i><span>${esc(m.title)}</span></div>`).join('')}
  </div></div>`;
}

// ---------- actions ----------
export function after(el, r) {
  if (r.name !== 'v') return;
  const vid = r.parts[1];
  el.querySelectorAll('[data-quickadd]').forEach(f => f.addEventListener('submit', e => {
    e.preventDefault();
    const t = f.t.value.trim(); if (!t) return;
    store.add('task', { title: t, ventureId: vid, status: 'todo', priority: 'Medium' });
    setTimeout(() => $('[data-quickadd] input')?.focus(), 30);
  }));
  el.querySelectorAll('[data-logform]').forEach(f => f.addEventListener('submit', e => {
    e.preventDefault(); const t = f.t.value.trim(); if (!t) return;
    store.log(t, { ventureId: vid, kind: 'log' });
  }));
  // Kanban drag & drop
  let dragId = null;
  el.querySelectorAll('.kcard[draggable]').forEach(c => {
    c.addEventListener('dragstart', e => { dragId = c.dataset.task; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
    c.addEventListener('dragend', () => c.classList.remove('dragging'));
  });
  el.querySelectorAll('.lane[data-lane]').forEach(l => {
    l.addEventListener('dragover', e => { e.preventDefault(); l.classList.add('drop'); });
    l.addEventListener('dragleave', () => l.classList.remove('drop'));
    l.addEventListener('drop', e => {
      e.preventDefault(); l.classList.remove('drop');
      const t = dragId && store.one(dragId); if (!t) return;
      const st = l.dataset.lane;
      if (t.status === st) return;
      store.mutate(vlt => {
        V.patch(vlt, t.id, { status: st, doneAt: st === 'done' ? nowISO() : null });
        if (st === 'done') V.logActivity(vlt, `Completed: ${t.title}`, { ventureId: t.ventureId, kind: 'task', refId: t.id });
      });
    });
  });
}

on('ventureMenu', el => {
  const v = store.one(el.dataset.id); if (!v) return;
  popMenu(el, [
    { label: v.focus ? 'Unpin focus' : 'Pin as focus', icon: 'star', run: () => store.update(v.id, { focus: !v.focus }) },
    { label: 'Log metrics', icon: 'chart', run: () => edit('metric', null, { ventureId: v.id }) },
    { label: 'Copy venture brief (Markdown)', icon: 'copy', run: () => copyText(buildBrief(store.vault, { ventureId: v.id }), 'Venture brief copied') },
    { label: 'Marketing workspace', icon: 'marketing', run: () => location.hash = `#/marketing?v=${v.id}` },
    '-',
    { label: v.status === 'Paused' ? 'Resume' : 'Pause venture', icon: 'history', run: () => { store.mutate(x => { V.patch(x, v.id, { status: v.status === 'Paused' ? 'Building' : 'Paused' }); V.logActivity(x, `${v.name} ${v.status === 'Paused' ? 'resumed' : 'paused'}`, { ventureId: v.id, kind: 'venture' }); }); } },
    { label: 'Archive', icon: 'layers', run: () => { store.mutate(x => { V.patch(x, v.id, { status: 'Archived', focus: false }); V.logActivity(x, `${v.name} archived`, { ventureId: v.id, kind: 'venture' }); }); } },
    { label: 'Delete venture…', icon: 'trash', danger: true, run: () => import('../ui.js').then(async u => { if (await u.confirmBox(`Delete ${v.name} and everything linked to it?`)) { store.removeVenture(v.id); location.hash = '#/ventures'; toast('Venture deleted'); } }) },
  ]);
});

on('askVenture', el => {
  const v = store.one(el.dataset.id); if (!v) return;
  askClaude(el.dataset.mode === 'challenge' ? 'challenge' : 'venture', { ventureId: v.id });
});

on('scoreVenture', el => {
  const v = store.one(el.dataset.id); if (!v) return;
  scoreModal(v.name, v.scores || {}, scores => store.update(v.id, { scores }));
});

export function scoreModal(name, scores, onSave) {
  const m = modal({
    title: `Score ${esc(name)}`,
    body: `<div class="col gap-l">${CRITERIA.map(c => `<div class="row between wrap"><div><div style="font-weight:500">${c.label}</div><div class="tiny faint">${c.hint}</div></div><div class="rating" data-k="${c.key}">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="${scores[c.key] === n ? 'on' : ''}" data-v="${n}">${n}</button>`).join('')}</div></div>`).join('')}</div>`,
    foot: `<span class="grow"></span><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-save>Save score</button>`,
  });
  const s = { ...scores };
  m.el.addEventListener('click', e => { const b = e.target.closest('.rating button'); if (!b) return; const w = b.parentElement; s[w.dataset.k] = Number(b.dataset.v); w.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); });
  m.el.querySelector('[data-save]').onclick = () => { onSave(s); m.close(); toast('Scored'); };
}
