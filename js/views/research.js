// Research Center: business, finance, economics, technology, investment and industry research.
import { store } from '../store.js';
import { esc, icon, empty, pill, md, modal, toast } from '../ui.js';
import { relTime, truncate, norm } from '../core/util.js';
import { TOPICS, edit } from '../schema.js';
import { on } from '../actions.js';
import { vTag } from './common.js';
import { askClaude } from './advisor.js';

export const title = () => 'Research';
export const crumbs = () => [{ label: 'Research' }];

const f = { topic: '', status: '', q: '', kind: '' };
const TOPIC_ICON = { Business: 'ventures', Finance: 'chart', Economics: 'scale', Technology: 'bolt', Investment: 'target', Industry: 'layers', Other: 'note' };

export function render() {
  const all = store.all('research');
  let rs = all.filter(r => (!f.topic || r.topic === f.topic) && (!f.status || (r.status || 'Inbox') === f.status) && (!f.kind || (f.kind === 'Thesis' ? r.kind === 'Thesis' : r.kind !== 'Thesis')));
  if (f.q) { const q = norm(f.q); rs = rs.filter(r => norm([r.title, r.summary, r.takeaways, (r.tags || []).join(' ')].join(' ')).includes(q)); }
  rs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const theses = all.filter(r => r.kind === 'Thesis');
  const queue = all.filter(r => (r.status || 'Inbox') !== 'Done' && r.kind !== 'Thesis');
  const counts = Object.fromEntries(TOPICS.map(t => [t, all.filter(r => r.topic === t).length]));
  return `
  <div class="page-head">
    <div><div class="eyebrow">Research center</div><h1>Know the <em>terrain</em>.</h1><div class="sub">Articles, reports, theses and notes across business, finance, economics, technology and industries.</div></div>
    <div class="actions"><button class="btn" data-a="ask" data-mode="research">${icon('claude')} Research with Claude</button><button class="btn" data-a="newThesis">${icon('target')} Thesis</button><button class="btn primary" data-a="new" data-type="research">${icon('plus')} Research</button></div>
  </div>
  <div class="grid g4 mb">${[['Library', all.length], ['Reading queue', queue.length], ['Theses', theses.length], ['Linked to ventures', all.filter(r => r.ventureId).length]].map(([l, n]) => `<div class="card pad"><div class="score num">${n}</div><div class="tiny faint mt-s">${l}</div></div>`).join('')}</div>
  <div class="row wrap mb">
    <input class="input" style="max-width:280px" placeholder="Search research…" value="${esc(f.q)}" id="rq">
    <div class="seg">${[['', 'All'], ['Inbox', 'Inbox'], ['Reading', 'Reading'], ['Done', 'Done']].map(([k, l]) => `<button class="${f.status === k ? 'on' : ''}" data-a="rf" data-k="status" data-v="${k}">${l}</button>`).join('')}</div>
    <div class="seg">${[['', 'Everything'], ['Thesis', 'Theses only']].map(([k, l]) => `<button class="${f.kind === k ? 'on' : ''}" data-a="rf" data-k="kind" data-v="${k}">${l}</button>`).join('')}</div>
  </div>
  <div class="chips mb"><button class="chip ${!f.topic ? 'on' : ''}" data-a="rf" data-k="topic" data-v="">All topics</button>${TOPICS.map(t => `<button class="chip ${f.topic === t ? 'on' : ''}" data-a="rf" data-k="topic" data-v="${t}">${t} <span class="faint">${counts[t]}</span></button>`).join('')}</div>
  ${rs.length ? `<div class="grid g2">${rs.map(card).join('')}</div>` : empty(all.length ? 'No matches' : 'Your research library is empty', 'Save articles, reports and your own analysis. Ask Claude to research a market and push the result here.', `<button class="btn primary" data-a="new" data-type="research">${icon('plus')} Add research</button>`)}`;
}

function card(r) {
  const tone = { Inbox: '', Reading: 'acc', Done: 'pos' };
  const conv = { High: 'pos', Medium: 'warn', Low: '' };
  return `<div class="card pad" style="cursor:pointer;display:flex;flex-direction:column;gap:10px" data-a="readResearch" data-id="${r.id}">
    <div class="row"><span class="faint" style="display:grid">${icon(TOPIC_ICON[r.topic] || 'note').replace('<svg', '<svg style="width:16px;height:16px"')}</span><span class="tiny faint upper">${esc(r.topic || 'Other')} · ${esc(r.kind || 'Note')}</span><span style="margin-left:auto">${r.kind === 'Thesis' && r.conviction ? pill(r.conviction + ' conviction', conv[r.conviction]) : pill(r.status || 'Inbox', tone[r.status] || '')}</span></div>
    <div style="font-weight:600;font-size:15px;line-height:1.35">${esc(r.title)}</div>
    ${r.summary ? `<div class="small muted">${esc(truncate(r.summary, 200))}</div>` : ''}
    <div class="row gap-s tiny faint wrap" style="margin-top:auto">${vTag(r.ventureId)}${(r.tags || []).slice(0, 4).map(t => `<span class="tag">${esc(t)}</span>`).join('')}${r.source === 'claude' ? '<span class="tag">via Claude</span>' : ''}<span style="margin-left:auto">${relTime(r.updatedAt)}</span></div>
  </div>`;
}

export function after(el) {
  const q = el.querySelector('#rq');
  if (q) { q.addEventListener('input', () => { f.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { store.emit('ui'); setTimeout(() => { const n = document.getElementById('rq'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 0); }, 250); }); }
}

on('rf', el => { f[el.dataset.k] = el.dataset.v; store.emit('ui'); });
on('newThesis', () => edit('research', null, { kind: 'Thesis', topic: 'Investment', status: 'Reading', conviction: 'Medium' }));
on('readResearch', el => {
  const r = store.one(el.dataset.id); if (!r) return;
  const take = Array.isArray(r.takeaways) ? r.takeaways : String(r.takeaways || '').split('\n').filter(Boolean);
  const m = modal({
    title: esc(r.title), wide: true,
    body: `<div class="row gap-s wrap mb">${pill(r.topic || 'Other')}${pill(r.kind || 'Note')}${pill(r.status || 'Inbox', r.status === 'Done' ? 'pos' : '')}${r.conviction ? pill(r.conviction + ' conviction', 'acc') : ''}${vTag(r.ventureId)}</div>
      ${r.url ? `<a class="link small" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(truncate(r.url, 80))} ↗</a>` : ''}
      ${r.summary ? `<div class="prose mt">${md(r.summary)}</div>` : ''}
      ${take.length ? `<div class="upper faint mt">Key takeaways</div><ul class="prose">${take.map(t => `<li>${esc(t.replace(/^[-*]\s*/, ''))}</li>`).join('')}</ul>` : ''}`,
    foot: `<button class="btn ghost" data-ask>${icon('claude')} Discuss with Claude</button><span class="grow"></span>${r.status !== 'Done' ? `<button class="btn" data-done>Mark done</button>` : ''}<button class="btn primary" data-edit>${icon('edit')} Edit</button>`,
  });
  m.el.querySelector('[data-edit]').onclick = () => { m.close(); edit('research', r); };
  const d = m.el.querySelector('[data-done]'); if (d) d.onclick = () => { store.update(r.id, { status: 'Done' }); m.close(); toast('Marked done'); };
  m.el.querySelector('[data-ask]').onclick = () => { m.close(); askClaude('research', { ventureId: r.ventureId, extra: `Start from my saved research “${r.title}”:\n${r.summary || ''}\n${take.join('\n')}\n${r.url || ''}\nHelp me go deeper: what's missing, what's the implication for my ventures, and what would change my view?` }); };
});
