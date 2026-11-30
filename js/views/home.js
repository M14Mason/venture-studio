// Today: the studio's home — briefing, portfolio ledger, focus, and momentum.
import { store, local } from '../store.js';
import { esc, icon, sparkline, delta, statusPill, healthBadge, ventureIcon, fmtNum, empty, progress, vColor } from '../ui.js';
import { latestMetrics, ventureHealth, isActiveVenture, focusRanking, observations, portfolioTotals, weekStats, metricSeries } from '../core/insights.js';
import { weekKey, todayISO, daysBetween, fmtDate, fmtMoney } from '../core/util.js';
import { taskRow, sortTasks, activityList, recentActivity, sectionHead, vTag } from './common.js';
import { on, actions } from '../actions.js';
import { openReview } from './execute.js';
import { weeklyGoal } from '../schema.js';
import { notWorthIt } from '../core/board.js';

export const title = () => 'Today';
export const crumbs = () => [{ label: 'Today' }];

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function portfolioSeries() {
  // Combined users + waitlist across ventures, carried forward per date.
  const vs = store.all('venture', isActiveVenture);
  const per = vs.map(v => metricSeries(store.vault, v.id));
  const dates = [...new Set(per.flat().map(m => m.date))].sort().slice(-16);
  return dates.map(d => per.reduce((acc, s) => {
    let last = null; for (const m of s) if (m.date <= d) last = m;
    return acc + (last ? (last.users || 0) + (last.waitlist || 0) : 0);
  }, 0));
}

export function render() {
  const p = store.profile();
  const name = (p.name || '').split(' ')[0];
  const PRI = { Critical: 0, High: 1, Medium: 2, Low: 3 };
  const vs = store.ventures().filter(isActiveVenture).sort((a, b) => (b.focus ? 1 : 0) - (a.focus ? 1 : 0) || (PRI[a.priority] ?? 2) - (PRI[b.priority] ?? 2) || a.name.localeCompare(b.name));
  const tot = portfolioTotals(store.vault);
  const obs = observations(store.vault);
  const cut = notWorthIt(store.vault);
  const focus = focusRanking(store.vault).slice(0, 3);
  const today = todayISO();
  const todayTasks = sortTasks(store.all('task', t => t.status !== 'done' && !t.parked && (t.today || (t.due && t.due <= today))));
  const doneToday = store.all('task', t => t.status === 'done' && (t.doneAt || '').slice(0, 10) === today).length;
  const wk = weekStats(store.vault);
  const alerts = obs.filter(o => o.level === 'alert').length;
  const series = portfolioSeries();
  const milestones = store.all('milestone', m => m.status !== 'Done' && m.date && daysBetween(m.date) <= 0 && daysBetween(m.date) > -30).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);

  const brief = [
    todayTasks.length ? `${todayTasks.length} task${todayTasks.length > 1 ? 's' : ''} on deck today` : 'A clear slate today',
    focus[0] ? `${esc(focus[0].venture.name)} leads your focus` : '',
    alerts ? `${alerts} item${alerts > 1 ? 's' : ''} need${alerts > 1 ? '' : 's'} attention` : '',
  ].filter(Boolean).join(' · ');

  return `
  <div class="page-head">
    <div>
      <div class="eyebrow">${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })} · ${weekKey().replace('-', ' ')}</div>
      <h1>${greeting()}${name ? `, <em>${esc(name)}</em>` : ''}.</h1>
      <div class="sub">${brief}</div>
    </div>
    <div class="actions"><button class="btn" data-a="go" data-href="#/advisor">${icon('advisor')} Advisor</button><button class="btn" data-a="new" data-type="venture">${icon('plus')} Venture</button></div>
  </div>

  <div class="hero">
    <div class="card hero-total">
      <div class="hero-chart">${series.length > 1 ? sparkline(series, { w: 420, h: 140, color: 'var(--accent)' }).replace('<svg ', '<svg preserveAspectRatio="none" style="width:100%;height:100%;overflow:visible" ') : ''}</div>
      <div class="upper faint">Portfolio reach</div>
      <div class="big num">${fmtNum(tot.users + tot.waitlist, { compact: true })}<small>people</small></div>
      <div class="small muted">${tot.dUsers + tot.dWaitlist ? `${delta(tot.dUsers + tot.dWaitlist)} in the last 7 days across ${tot.ventures} active venture${tot.ventures === 1 ? '' : 's'}` : `Across ${tot.ventures} active venture${tot.ventures === 1 ? '' : 's'} — log metrics to track momentum`}</div>
      <div class="hero-kpis">
        <div class="kpi"><div class="v num">${fmtNum(tot.users, { compact: true })} <span class="small">${delta(tot.dUsers)}</span></div><div class="l">Users</div></div>
        <div class="kpi"><div class="v num">${fmtNum(tot.waitlist, { compact: true })} <span class="small">${delta(tot.dWaitlist)}</span></div><div class="l">Waitlist</div></div>
        <div class="kpi"><div class="v num">${tot.revenue ? fmtMoney(tot.revenue) : tot.live}</div><div class="l">${tot.revenue ? 'MRR' : 'Live ventures'}</div></div>
      </div>
    </div>
    <div class="card">
      <div class="card-head"><h3>Today</h3><span class="faint small">${doneToday ? `${doneToday} done` : ''}</span><div class="more"><button class="btn ghost sm" data-a="new" data-type="task">${icon('plus')} Task</button></div></div>
      <div class="card-body" style="padding-top:6px">
        ${todayTasks.length ? `<div class="list">${todayTasks.slice(0, 6).map(t => taskRow(t)).join('')}</div>${todayTasks.length > 6 ? `<a class="link small" href="#/execute">+${todayTasks.length - 6} more</a>` : ''}`
        : `<div class="faint small" style="padding:14px 0">Nothing scheduled. Star tasks (☆) to pull them into Today${focus[0]?.next ? `, or start with <a class="link" data-a="edit" data-id="${focus[0].next.id}">${esc(focus[0].next.title)}</a>` : ''}.</div>`}
      </div>
    </div>
  </div>

  <div class="sec">
    ${sectionHead('Portfolio', `<div class="row"><div class="legend hide-m"><span><i style="background:var(--pos)"></i>Users</span><span><i style="background:var(--info)"></i>Waitlist</span></div><a class="btn ghost sm" href="#/ventures">All ventures ${icon('arrow')}</a></div>`)}
    <div class="card" style="padding:8px 10px">
      ${vs.length ? `<table class="ledger">
        <thead><tr><th>Venture</th><th class="hide-m">Status</th><th class="r">Users</th><th class="r">Waitlist</th><th class="hide-m">Trend</th><th class="hide-m">Health</th><th class="hide-m">Next step</th></tr></thead>
        <tbody>${vs.map(ledgerRow).join('')}</tbody></table>`
      : empty('Your portfolio starts here', 'Add the ventures, projects and experiences you’re working on.', `<button class="btn primary" data-a="new" data-type="venture">${icon('plus')} Add a venture</button>`)}
    </div>
  </div>

  <div class="grid g-main sec">
    <div class="col gap-l">
      <div class="card">
        <div class="card-head"><h3>Focus</h3><span class="faint small">ranked by priority, deadlines, momentum and neglect</span></div>
        <div class="card-body">${focus.length ? focus.map((f, i) => `
          <div class="focus-item">
            <div class="focus-rank num">${i + 1}</div>
            <div style="min-width:0"><a href="#/v/${f.venture.id}" style="font-weight:600">${esc(f.venture.name)}</a>
              <div class="small muted">${esc(f.reasons.slice(0, 2).join(' · '))}</div>
              ${f.next ? `<div class="small mt-s row gap-s"><span class="faint">Next →</span><a class="link" data-a="edit" data-id="${f.next.id}">${esc(f.next.title)}</a></div>` : `<div class="small mt-s"><a class="link" data-a="new" data-type="task" data-venture="${f.venture.id}">Define the next step</a></div>`}
            </div>
            ${healthBadge(f.health)}
          </div>`).join('') : `<div class="faint small">Add ventures to get a focus ranking.</div>`}
        </div>
      </div>
      <div class="card">
        <div class="card-head"><h3>Briefing</h3><span class="faint small">${obs.length} observation${obs.length === 1 ? '' : 's'}</span><div class="more"><a class="btn ghost sm" href="#/advisor">Open advisor</a></div></div>
        <div class="card-body">${obs.length ? obs.slice(0, 6).map(o => `
          <div class="insight ${o.level}"><span class="mark"></span><div class="grow"><div class="t">${o.ventureId ? `<a href="#/v/${o.ventureId}">${esc(o.title)}</a>` : esc(o.title)}</div><div class="d">${esc(o.detail)}</div></div>
          ${o.action === 'weekly' ? `<button class="btn sm" data-a="homeWeekly">Set goals</button>` : o.action === 'review' ? `<button class="btn sm" data-a="homeReview">Start</button>` : o.action === 'inbox' ? `<a class="btn sm" href="#/bridge">Triage</a>` : o.action === 'addTask' ? `<button class="btn sm" data-a="new" data-type="task" data-venture="${o.ventureId}">Add</button>` : ''}</div>`).join('')
          : `<div class="faint small">All clear. The studio will flag neglected ventures, overdue work, and untested assumptions here.</div>`}
        </div>
      </div>
    </div>
    <div class="col gap-l">
      <div class="card">
        <div class="card-head"><h3>This week</h3><span class="faint small">${wk.done}/${wk.goals.length} goals · ${wk.tasksDone} tasks done</span><div class="more"><button class="btn ghost sm icon" data-a="homeWeekly" title="Add weekly goal">${icon('plus')}</button></div></div>
        <div class="card-body">
          ${wk.goals.length ? `${progress(wk.goals.length ? (wk.done / wk.goals.length) * 100 : 0)}<div class="list mt-s">${wk.goals.map(g => `
            <div class="li"><button class="tick ${g.status === 'Done' ? 'on' : ''}" data-a="toggleGoal" data-id="${g.id}"></button><div class="grow" style="min-width:0" data-a="edit" data-id="${g.id}"><div class="title ellipsis ${g.status === 'Done' ? 'done-text' : ''}">${esc(g.title)}</div>${g.ventureId ? `<div class="meta">${vTag(g.ventureId)}</div>` : ''}</div></div>`).join('')}</div>`
          : `<div class="faint small">No goals for this week yet. Three outcomes, max.</div><button class="btn sm mt-s" data-a="homeWeekly">${icon('target')} Set weekly goals</button>`}
        </div>
      </div>
      ${cut.length ? `<div class="card" style="border-color:rgba(239,141,128,.18)">
        <div class="card-head"><h3>Not worth it</h3><span class="faint small">${cut.length} flagged</span><div class="more"><a class="btn ghost sm" href="#/advisor?tab=cut">Review</a></div></div>
        <div class="card-body">${cut.slice(0, 3).map(f => `<div class="insight ${f.severity >= 3 ? 'alert' : 'warn'}"><span class="mark"></span><div class="grow" style="min-width:0"><div class="t ellipsis">${esc(f.verdict)}: ${esc(f.title)}</div><div class="d">${esc(f.reason)}</div></div></div>`).join('')}</div>
      </div>` : ''}
      <div class="card">
        <div class="card-head"><h3>Upcoming milestones</h3></div>
        <div class="card-body">${milestones.length ? `<div class="timeline">${milestones.map(m => `<div class="tl-item ${m.status === 'In progress' ? 'now' : ''}" data-a="edit" data-id="${m.id}" style="cursor:pointer"><div class="tl-date">${fmtDate(m.date)} · in ${-daysBetween(m.date)}d</div><div class="small" style="font-weight:500">${esc(m.title)}</div><div class="tiny">${vTag(m.ventureId)}</div></div>`).join('')}</div>` : `<div class="faint small">Nothing in the next 30 days.</div>`}</div>
      </div>
      <div class="card">
        <div class="card-head"><h3>Recent activity</h3></div>
        <div class="card-body" style="padding-top:4px">${activityList(recentActivity(), { limit: 8 })}</div>
      </div>
    </div>
  </div>`;
}

function ledgerRow(v) {
  const m = latestMetrics(store.vault, v.id);
  const h = ventureHealth(store.vault, v);
  const s = m ? m.series.slice(-10) : [];
  const usersS = s.map(x => x.users ?? null), waitS = s.map(x => x.waitlist ?? null);
  const hasU = usersS.some(x => x !== null), hasW = waitS.some(x => x !== null);
  const next = store.all('task', t => t.ventureId === v.id && t.status !== 'done').sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))[0];
  return `<tr data-a="go" data-href="#/v/${v.id}">
    <td><div class="row">${ventureIcon(v)}<div style="min-width:0"><div class="vname ellipsis">${esc(v.name)}</div><div class="vdom ellipsis">${esc(v.url || v.category || '')}</div></div></div></td>
    <td class="hide-m">${statusPill(v.status)}</td>
    <td class="r"><div class="val num">${m && m.users !== null ? fmtNum(m.users, { compact: true }) : '<span class="faint">—</span>'}</div><div class="delta">${m ? delta(m.dUsers) : ''}</div></td>
    <td class="r"><div class="val num">${m && m.waitlist !== null ? fmtNum(m.waitlist, { compact: true }) : '<span class="faint">—</span>'}</div><div class="delta">${m ? delta(m.dWaitlist) : ''}</div></td>
    <td class="hide-m"><div style="position:relative;width:110px;height:32px">${hasW ? `<div style="position:absolute;inset:0">${sparkline(waitS, { w: 110, h: 32, color: 'var(--info)', fill: !hasU })}</div>` : ''}${hasU ? `<div style="position:absolute;inset:0">${sparkline(usersS, { w: 110, h: 32, color: 'var(--pos)' })}</div>` : ''}${!hasU && !hasW ? `<span class="faint tiny" data-a="logMetric" data-venture="${v.id}" style="cursor:pointer">+ log metrics</span>` : ''}</div></td>
    <td class="hide-m">${healthBadge(h)}</td>
    <td class="hide-m" style="max-width:220px"><div class="small muted ellipsis">${next ? esc(next.title) : '<span class="faint">—</span>'}</div></td>
  </tr>`;
}

on('homeWeekly', () => weeklyGoal());
on('homeReview', () => openReview());
on('toggleGoal', el => { const g = store.one(el.dataset.id); if (g) store.update(g.id, { status: g.status === 'Done' ? 'Active' : 'Done', progress: g.status === 'Done' ? g.progress : 100 }); });
on('logMetric', el => import('../schema.js').then(s => s.edit('metric', null, { ventureId: el.dataset.venture })));
