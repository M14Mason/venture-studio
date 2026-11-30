// Execute: today, weekly goals, every open task across ventures, neglect radar, weekly review.
import { store } from '../store.js';
import { esc, icon, empty, progress, pill, modal, toast, healthBadge, ventureIcon, fieldHTML, readForm } from '../ui.js';
import { weekKey, shiftWeek, weekRange, todayISO, fmtDate, nowISO, daysSince } from '../core/util.js';
import { ventureHealth, isActiveVenture, weekStats } from '../core/insights.js';
import { taskRow, sortTasks, vTag, sectionHead } from './common.js';
import { weeklyGoal } from '../schema.js';
import { on } from '../actions.js';
import * as V from '../core/vault.js';

export const title = () => 'Execute';
export const crumbs = () => [{ label: 'Execute' }];

let wk = weekKey();
let tf = { venture: '', pri: '', show: 'open' };

export function render() {
  const range = weekRange(wk);
  const isThis = wk === weekKey();
  const stats = weekStats(store.vault, wk);
  const today = todayISO();
  const open = store.all('task', t => t.status !== 'done' && !t.parked);
  const overdue = sortTasks(open.filter(t => t.due && t.due < today));
  const todayList = sortTasks(open.filter(t => t.today || t.due === today));
  let all = store.all('task', t => tf.show === 'open' ? t.status !== 'done' && !t.parked : tf.show === 'done' ? t.status === 'done' : true);
  if (tf.venture) all = all.filter(t => (tf.venture === '_none' ? !t.ventureId : t.ventureId === tf.venture));
  if (tf.pri) all = all.filter(t => t.priority === tf.pri);
  const groups = new Map();
  for (const t of sortTasks(all)) { const k = t.ventureId || '_none'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  const neglected = store.all('venture', isActiveVenture).map(v => ({ v, h: ventureHealth(store.vault, v) })).sort((a, b) => b.h.idle - a.h.idle);
  const reviews = store.all('review').sort((a, b) => b.week.localeCompare(a.week));
  const thisReview = reviews.find(r => r.week === wk);

  return `
  <div class="page-head">
    <div><div class="eyebrow">Execution</div><h1>Make it <em>happen</em>.</h1><div class="sub">Weekly outcomes, daily actions, and an honest look at what’s slipping.</div></div>
    <div class="actions"><button class="btn" data-a="openReview">${icon('history')} Weekly review</button><button class="btn primary" data-a="new" data-type="task">${icon('plus')} Task</button></div>
  </div>

  <div class="grid g-main">
    <div class="col gap-l">
      <div class="card">
        <div class="card-head"><h3>Week of ${fmtDate(range.start)} – ${fmtDate(range.end)}</h3>
          <div class="more row gap-s"><button class="btn ghost sm icon" data-a="wkShift" data-n="-1" aria-label="Previous week">${icon('back')}</button>${!isThis ? `<button class="btn ghost sm" data-a="wkShift" data-n="0">This week</button>` : ''}<button class="btn ghost sm icon" data-a="wkShift" data-n="1" aria-label="Next week">${icon('arrow')}</button></div></div>
        <div class="card-body">
          <div class="row gap-l mb"><div class="score num">${stats.done}<span class="faint" style="font-size:16px">/${stats.goals.length}</span></div><div class="grow">${progress(stats.goals.length ? stats.done / stats.goals.length * 100 : 0)}<div class="tiny faint mt-s">goals achieved · ${stats.tasksDone} tasks completed</div></div></div>
          <div class="list">${stats.goals.map(g => `<div class="li"><button class="tick ${g.status === 'Done' ? 'on' : ''}" data-a="toggleGoal" data-id="${g.id}"></button><div class="grow" style="min-width:0;cursor:pointer" data-a="edit" data-id="${g.id}"><div class="title ${g.status === 'Done' ? 'done-text' : ''}">${esc(g.title)}</div><div class="meta row gap-s">${vTag(g.ventureId)}${g.target ? `<span>${esc(g.target)}</span>` : ''}</div></div></div>`).join('') || `<div class="faint small" style="padding:6px 0">No goals for this week.</div>`}</div>
          <button class="btn sm mt" data-a="addWeekGoal">${icon('target')} Add weekly goal</button>
          ${!isThis ? '' : thisReview ? `<div class="small muted mt">${icon('check').replace('<svg', '<svg style="width:13px;height:13px;vertical-align:-2px"')} Reviewed this week.</div>` : ''}
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Today</h3><span class="faint small">${todayList.length} task${todayList.length === 1 ? '' : 's'} · star tasks to add</span></div>
        <div class="card-body" style="padding-top:4px"><div class="list">${todayList.map(t => taskRow(t)).join('') || `<div class="faint small" style="padding:10px 0">Nothing starred for today.</div>`}</div></div>
      </div>

      ${overdue.length ? `<div class="card" style="border-color:rgba(239,141,128,.25)"><div class="card-head"><h3 class="neg">Overdue</h3><div class="more"><button class="btn ghost sm" data-a="rescheduleOverdue">Move all to today</button></div></div><div class="card-body" style="padding-top:4px"><div class="list">${overdue.map(t => taskRow(t)).join('')}</div></div></div>` : ''}

      <div>
        ${sectionHead('All tasks')}
        <div class="row wrap mb">
          <div class="seg">${[['open', 'Open'], ['done', 'Done'], ['all', 'All']].map(([k, l]) => `<button class="${tf.show === k ? 'on' : ''}" data-a="tf" data-k="show" data-v="${k}">${l}</button>`).join('')}</div>
          <select class="input" style="width:auto;height:32px" data-change="tfSel" data-k="venture"><option value="">All ventures</option>${store.ventures().map(v => `<option value="${v.id}" ${tf.venture === v.id ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}<option value="_none" ${tf.venture === '_none' ? 'selected' : ''}>No venture</option></select>
          <select class="input" style="width:auto;height:32px" data-change="tfSel" data-k="pri"><option value="">Any priority</option>${['High', 'Medium', 'Low'].map(p => `<option ${tf.pri === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
        </div>
        ${groups.size ? [...groups].map(([k, ts]) => {
          const v = store.one(k);
          return `<div class="card mb"><div class="card-head">${v ? `<a href="#/v/${v.id}" class="row">${ventureIcon(v)}<h3>${esc(v.name)}</h3></a>` : `<h3>No venture</h3>`}<span class="faint small">${ts.length}</span><div class="more"><button class="btn ghost sm icon" data-a="new" data-type="task" ${v ? `data-venture="${v.id}"` : ''}>${icon('plus')}</button></div></div><div class="card-body" style="padding-top:4px"><div class="list">${ts.slice(0, 40).map(t => taskRow(t, { showVenture: false })).join('')}</div></div></div>`;
        }).join('') : empty('No tasks match', '', `<button class="btn" data-a="new" data-type="task">${icon('plus')} Task</button>`)}
      </div>
    </div>

    <div class="col gap-l">
      <div class="card">
        <div class="card-head"><h3>Attention radar</h3><span class="faint small">days since touched</span></div>
        <div class="card-body">${neglected.length ? `<div class="list">${neglected.map(({ v, h }) => `<a class="li click" href="#/v/${v.id}">${ventureIcon(v)}<div class="grow" style="min-width:0"><div class="title ellipsis">${esc(v.name)}</div><div class="meta">${h.open} open${h.overdue ? ` · <span class="neg">${h.overdue} overdue</span>` : ''}</div></div><div style="text-align:right"><div class="num ${h.neglected ? 'neg' : ''}" style="font-weight:600">${isFinite(h.idle) ? Math.floor(h.idle) + 'd' : '—'}</div>${healthBadge(h)}</div></a>`).join('')}</div>` : `<div class="faint small">No active ventures.</div>`}</div>
      </div>
      <div class="card">
        <div class="card-head"><h3>Past reviews</h3></div>
        <div class="card-body">${reviews.length ? `<div class="list">${reviews.slice(0, 8).map(r => `<div class="li click" data-a="viewReview" data-id="${r.id}"><div class="grow"><div class="title">${esc(r.week.replace('-', ' '))}</div><div class="meta ellipsis">${esc((r.wins || '').split('\n')[0] || '—')}</div></div>${r.energy ? pill('Energy ' + r.energy + '/5') : ''}</div>`).join('')}</div>` : `<div class="faint small">Your weekly reviews will build a record of how you work.</div><button class="btn sm mt-s" data-a="openReview">Start the first one</button>`}</div>
      </div>
    </div>
  </div>`;
}

on('wkShift', el => { const n = Number(el.dataset.n); wk = n === 0 ? weekKey() : shiftWeek(wk, n); store.emit('ui'); });
on('addWeekGoal', () => weeklyGoal({ week: wk }));
on('tf', el => { tf[el.dataset.k] = el.dataset.v; store.emit('ui'); });
on('tfSel', el => { tf[el.dataset.k] = el.value; store.emit('ui'); });
on('rescheduleOverdue', () => {
  const today = todayISO();
  store.mutate(v => { for (const t of V.list(v, 'task', t => t.status !== 'done' && t.due && t.due < today)) V.patch(v, t.id, { due: today, today: true }); });
  toast('Overdue tasks moved to today');
});
on('openReview', () => openReview());
on('viewReview', el => { const r = store.one(el.dataset.id); if (r) openReview(r); });

export function openReview(existing = null) {
  const week = existing?.week || weekKey();
  const { start, end } = weekRange(week);
  const inWeek = iso => iso && new Date(iso) >= start && new Date(iso) <= new Date(end.getTime() + 864e5);
  const done = store.all('task', t => t.status === 'done' && inWeek(t.doneAt));
  const decisions = store.all('decision', d => inWeek(d.createdAt));
  const goals = store.all('goal', g => g.week === week);
  const fields = [
    { key: 'wins', label: 'Wins — what moved forward?', kind: 'textarea', rows: 3 },
    { key: 'misses', label: 'Misses — what slipped, and why?', kind: 'textarea', rows: 3 },
    { key: 'lessons', label: 'Lessons — what would you tell yourself last Monday?', kind: 'textarea', rows: 2 },
    { key: 'energy', label: 'Energy this week', kind: 'rating' },
    { key: 'focus', label: 'Next week’s top outcomes (one per line — become weekly goals)', kind: 'textarea', rows: 3 },
  ];
  const m = modal({
    title: `Weekly review · ${week.replace('-', ' ')}`, wide: true,
    body: `<div class="grid g3 mb">
        <div class="card pad"><div class="score num">${done.length}</div><div class="tiny faint">tasks completed</div></div>
        <div class="card pad"><div class="score num">${goals.filter(g => g.status === 'Done').length}/${goals.length}</div><div class="tiny faint">weekly goals hit</div></div>
        <div class="card pad"><div class="score num">${decisions.length}</div><div class="tiny faint">decisions logged</div></div>
      </div>
      ${done.length ? `<div class="small muted mb">Completed: ${done.slice(0, 12).map(t => esc(t.title)).join(' · ')}${done.length > 12 ? '…' : ''}</div>` : ''}
      <form class="form-grid">${fields.map(f => fieldHTML(f, existing?.[f.key])).join('')}</form>`,
    foot: `${existing ? '' : `<span class="faint small">Saving also logs a memory of your lessons.</span>`}<span class="grow"></span><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-save>${existing ? 'Update' : 'Complete review'}</button>`,
  });
  m.el.addEventListener('click', e => { const rb = e.target.closest('[data-rating] button'); if (rb) { const w = rb.parentElement; w.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === rb)); w.querySelector('input').value = rb.dataset.v; } });
  m.el.querySelector('[data-save]').onclick = () => {
    const vals = readForm(m.el.querySelector('form'), fields);
    store.mutate(v => {
      if (existing) { V.patch(v, existing.id, vals); return; }
      V.put(v, 'review', { week, ...vals, tasksDone: done.length });
      const next = shiftWeek(week, 1);
      for (const line of (vals.focus || '').split('\n').map(s => s.replace(/^[-*\d.\s]+/, '').trim()).filter(Boolean).slice(0, 5)) V.put(v, 'goal', { title: line, week: next, status: 'Active', progress: 0 });
      if (vals.lessons) V.put(v, 'memory', { title: `Lesson (${week})`, body: vals.lessons, category: 'Lesson' });
      V.logActivity(v, `Weekly review completed (${week})`, { kind: 'review' });
    });
    m.close();
    toast(existing ? 'Review updated' : 'Review saved — next week’s goals are set');
  };
}
