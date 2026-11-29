// Shared row/card renderers used across views.
import { store } from '../store.js';
import { esc, icon, dateLabel, priPill, pill, md, relTime, fmtDate, vColor } from '../ui.js';
import { ventureName } from '../core/vault.js';
import { truncate } from '../core/util.js';

export const vName = id => ventureName(store.vault, id);
export const vTag = (id, show = true) => {
  if (!id || !show) return '';
  const v = store.one(id);
  return v ? `<a href="#/v/${v.id}" class="row gap-s small muted" style="display:inline-flex" onclick="event.stopPropagation()"><span class="dot" style="--c:${vColor(v)}"></span>${esc(v.name)}</a>` : '';
};

const PRI_ORDER = { High: 0, Medium: 1, Low: 2 };
export function sortTasks(ts) {
  return ts.sort((a, b) => (a.status === 'done') - (b.status === 'done') || (b.status === 'doing') - (a.status === 'doing') || (a.due || '9999').localeCompare(b.due || '9999') || (PRI_ORDER[a.priority] ?? 1) - (PRI_ORDER[b.priority] ?? 1));
}

export function taskRow(t, { showVenture = true } = {}) {
  const done = t.status === 'done';
  return `<div class="li">
    <button class="tick ${done ? 'on' : ''}" data-a="toggleTask" data-id="${t.id}" aria-label="Complete"></button>
    <div class="grow" style="min-width:0;cursor:pointer" data-a="edit" data-id="${t.id}">
      <div class="title ellipsis ${done ? 'done-text' : ''}">${esc(t.title)}</div>
      <div class="row gap-s meta">${t.status === 'doing' ? pill('In progress', 'acc') : ''}${t.priority === 'High' && !done ? priPill('High') : ''}${t.due && !done ? dateLabel(t.due) : ''}${vTag(t.ventureId, showVenture)}${t.notes ? `<span class="faint">${icon('note').replace('<svg', '<svg style="width:12px;height:12px"')}</span>` : ''}</div>
    </div>
    <button class="star ${t.today ? 'on' : ''}" data-a="starTask" data-id="${t.id}" title="${t.today ? 'Remove from Today' : 'Add to Today'}">${icon('star')}</button>
  </div>`;
}

export function noteCard(n, { showVenture = true } = {}) {
  return `<div class="card pad click" style="cursor:pointer;padding:16px 18px" data-a="edit" data-id="${n.id}">
    <div class="row between"><div class="title" style="font-weight:600">${n.pinned ? '📌 ' : ''}${esc(n.title)}</div><span class="faint tiny">${relTime(n.updatedAt)}</span></div>
    <div class="prose small mt-s" style="max-height:120px;overflow:hidden;mask-image:linear-gradient(#000 70%,transparent)">${md(truncate(n.body || '', 600))}</div>
    <div class="row gap-s mt-s">${vTag(n.ventureId, showVenture)}${(n.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join('')}${n.source === 'claude' ? `<span class="tag">via Claude</span>` : ''}</div>
  </div>`;
}

export function decisionRow(d, { showVenture = true } = {}) {
  return `<div class="li click" data-a="edit" data-id="${d.id}" style="align-items:flex-start">
    <div style="color:var(--accent);margin-top:2px">${icon('scale').replace('<svg', '<svg style="width:16px;height:16px"')}</div>
    <div class="grow" style="min-width:0">
      <div class="title">${esc(d.title)} ${d.status && d.status !== 'Active' ? pill(d.status, 'warn') : ''}</div>
      ${d.rationale ? `<div class="small muted mt-s">${esc(truncate(d.rationale, 220))}</div>` : ''}
      <div class="row gap-s meta mt-s">${d.date ? `<span>${fmtDate(d.date)}</span>` : ''}${pill((d.confidence || 'Medium') + ' confidence')}${d.revisitOn ? `<span>revisit ${dateLabel(d.revisitOn)}</span>` : ''}${vTag(d.ventureId, showVenture)}</div>
      ${d.outcome ? `<div class="small mt-s"><span class="faint">Outcome:</span> ${esc(d.outcome)}</div>` : ''}
    </div>
  </div>`;
}

const ACT_ICON = { task: 'check', note: 'note', decision: 'scale', milestone: 'flag', metric: 'chart', venture: 'ventures', research: 'research', idea: 'bulb', claude: 'claude', log: 'history', review: 'history', campaign: 'marketing', experiment: 'bolt', assumption: 'question' };
export function activityList(acts, { showVenture = true, limit = 12 } = {}) {
  if (!acts.length) return `<div class="faint small" style="padding:8px 0">Nothing yet — history builds itself as you work.</div>`;
  return `<div class="list">${acts.slice(0, limit).map(a => `
    <div class="li" style="padding:9px 0;gap:10px">
      <span class="faint" style="display:grid">${icon(ACT_ICON[a.kind] || 'history').replace('<svg', '<svg style="width:14px;height:14px"')}</span>
      <div class="grow small ellipsis">${esc(a.text)}</div>
      ${showVenture && a.ventureId ? `<span class="hide-m">${vTag(a.ventureId)}</span>` : ''}
      <span class="faint tiny" style="white-space:nowrap">${relTime(a.at)}</span>
    </div>`).join('')}</div>`;
}

export const recentActivity = (filter) => store.all('activity', filter).sort((a, b) => (b.at || '').localeCompare(a.at || ''));

export function sectionHead(title, more = '') {
  return `<div class="sec-head"><h2>${title}</h2>${more ? `<div class="more">${more}</div>` : ''}</div>`;
}
