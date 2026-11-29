// Memory: the evolving knowledge base — profile, durable facts, decisions, people, notes —
// and a live preview of the brief Claude receives.
import { store } from '../store.js';
import { esc, icon, empty, pill, md, fieldHTML, readForm, toast, copyText, download } from '../ui.js';
import { relTime, todayISO, norm } from '../core/util.js';
import { MEMORY_CATS } from '../schema.js';
import { buildBrief } from '../core/brief.js';
import { on } from '../actions.js';
import { noteCard, decisionRow, vTag } from './common.js';
import { personRow } from './ventures.js';
import * as V from '../core/vault.js';

export const title = () => 'Memory';
export const crumbs = () => [{ label: 'Memory' }];

const TABS = [['knowledge', 'Knowledge'], ['profile', 'Profile'], ['decisions', 'Decision journal'], ['notes', 'Notes'], ['people', 'People'], ['brief', 'What Claude sees']];
let q = '';

export function render(r) {
  const tab = r.q.tab || 'knowledge';
  const counts = { knowledge: store.all('memory').length, decisions: store.all('decision').length, notes: store.all('note').length, people: store.all('person').length };
  return `
  <div class="page-head">
    <div><div class="eyebrow">Persistent memory</div><h1>Never explain it <em>twice</em>.</h1><div class="sub">Everything here flows into the Studio Brief that gives Claude full context about you and your work.</div></div>
    <div class="actions"><button class="btn primary" data-a="new" data-type="memory">${icon('plus')} Remember something</button></div>
  </div>
  <nav class="tabs">${TABS.map(([k, l]) => `<a href="#/memory?tab=${k}" class="${tab === k ? 'on' : ''}">${l}${counts[k] ? `<span class="count">${counts[k]}</span>` : ''}</a>`).join('')}</nav>
  ${(T[tab] || T.knowledge)()}`;
}

const T = {
  knowledge() {
    let ms = store.all('memory');
    if (q) { const nq = norm(q); ms = ms.filter(m => norm(m.title + ' ' + m.body).includes(nq)); }
    const groups = MEMORY_CATS.map(c => [c, ms.filter(m => (m.category || 'Context') === c).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updatedAt.localeCompare(a.updatedAt))]).filter(([, l]) => l.length);
    return `<div class="row mb"><input class="input" style="max-width:320px" placeholder="Search memory…" id="mq" value="${esc(q)}"></div>
    ${groups.length ? groups.map(([c, l]) => `<div class="sec" style="margin-top:8px;margin-bottom:22px"><div class="sec-head"><h2>${c}</h2><span class="faint small">${l.length}</span></div><div class="grid g2">${l.map(m => `
      <div class="card pad" style="cursor:pointer" data-a="edit" data-id="${m.id}"><div class="row between"><div style="font-weight:600">${m.pinned ? '📌 ' : ''}${esc(m.title)}</div><span class="tiny faint">${relTime(m.updatedAt)}</span></div>${m.body ? `<div class="prose small mt-s">${md(m.body)}</div>` : ''}<div class="row gap-s mt-s">${vTag(m.ventureId)}${m.source === 'claude' ? '<span class="tag">via Claude</span>' : ''}</div></div>`).join('')}</div></div>`).join('')
    : empty('Nothing remembered yet', 'Facts about you, preferences, principles, lessons, context. Tell Claude “remember that…” and push it here.', `<button class="btn primary" data-a="new" data-type="memory">${icon('plus')} Add a memory</button>`)}`;
  },

  profile() {
    const p = store.profile();
    const fields = [
      { key: 'name', label: 'Your name' },
      { key: 'location', label: 'Based in' },
      { key: 'bio', label: 'Who you are', kind: 'textarea', rows: 3, placeholder: 'Student / role, background, what you’re building toward.' },
      { key: 'interests', label: 'Interests & markets', kind: 'textarea', rows: 2, placeholder: 'fintech, wealth management, consumer apps… (comma separated)' },
      { key: 'skills', label: 'Skills & unfair advantages', kind: 'textarea', rows: 2, placeholder: 'financial analysis, full-stack dev… (comma separated)' },
      { key: 'goals', label: 'Long-term goals', kind: 'textarea', rows: 2 },
      { key: 'style', label: 'How you like to work', kind: 'textarea', rows: 2, placeholder: 'Deep work mornings, ships fast, prefers…' },
      { key: 'advisorStyle', label: 'How you want advice', kind: 'textarea', rows: 2, placeholder: 'Blunt. Challenge me. Use numbers. No fluff.' },
      { key: 'hours', label: 'Hours per week for ventures', kind: 'number' },
    ];
    return `<div class="card pad" style="max-width:820px"><form class="form-grid" id="profForm">${fields.map(f => fieldHTML(f, p[f.key])).join('')}</form>
      <div class="row mt"><span class="faint small grow">Included at the top of every Studio Brief.</span><button class="btn primary" data-a="saveProfile">Save profile</button></div></div>`;
  },

  decisions() {
    const ds = store.all('decision').sort((a, b) => (b.date || b.createdAt).localeCompare(a.date || a.createdAt));
    return `<div class="row between mb"><div class="muted small">Every decision across your studio, newest first. Fill in outcomes later to learn how good your judgement is.</div><button class="btn primary" data-a="new" data-type="decision">${icon('plus')} Decision</button></div>
    <div class="card pad">${ds.length ? `<div class="list">${ds.map(d => decisionRow(d)).join('')}</div>` : empty('No decisions logged yet')}</div>`;
  },

  notes() {
    const ns = store.all('note').sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updatedAt.localeCompare(a.updatedAt));
    return `<div class="row between mb"><div class="muted small">${ns.length} notes across all ventures.</div><button class="btn primary" data-a="new" data-type="note">${icon('plus')} Note</button></div>
    ${ns.length ? `<div class="grid g2">${ns.map(n => noteCard(n)).join('')}</div>` : empty('No notes yet')}`;
  },

  people() {
    const ps = store.all('person').sort((a, b) => (a.nextFollowUp || '9').localeCompare(b.nextFollowUp || '9'));
    return `<div class="row between mb"><div class="muted small">Your network across ventures — mentors, colleagues at your internship, users, partners.</div><button class="btn primary" data-a="new" data-type="person">${icon('plus')} Person</button></div>
    <div class="card pad">${ps.length ? `<div class="list">${ps.map(p => personRow(p).replace('</div></div>', `</div>${p.ventureId ? `<div class="tiny">${vTag(p.ventureId)}</div>` : ''}</div>`)).join('')}</div>` : empty('No people yet')}</div>`;
  },

  brief() {
    const b = buildBrief(store.vault);
    return `<div class="row between mb wrap"><div class="muted small" style="max-width:600px">This is exactly what Claude receives when you copy the Studio Brief (≈${Math.round(b.length / 4).toLocaleString()} tokens). Keep it in your Claude Project’s knowledge so every conversation starts fully informed.</div>
      <div class="row"><button class="btn" data-a="dlBrief">${icon('download')} .md</button><button class="btn primary" data-a="copyBrief">${icon('copy')} Copy brief</button></div></div>
    <div class="card pad"><div class="prose">${md(b)}</div></div>`;
  },
};

export function after(el) {
  const mq = el.querySelector('#mq');
  if (mq) mq.addEventListener('input', () => { q = mq.value; clearTimeout(mq._t); mq._t = setTimeout(() => { store.emit('ui'); setTimeout(() => { const n = document.getElementById('mq'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 0); }, 250); });
  el.querySelector('#profForm')?.addEventListener('submit', e => { e.preventDefault(); document.querySelector('[data-a="saveProfile"]')?.click(); });
}

const PROFILE_KEYS = ['name', 'location', 'bio', 'interests', 'skills', 'goals', 'style', 'advisorStyle', 'hours'];
on('saveProfile', () => {
  const form = document.getElementById('profForm'); if (!form) return;
  const vals = readForm(form, PROFILE_KEYS.map(k => ({ key: k, kind: k === 'hours' ? 'number' : 'text' })));
  store.mutate(v => V.get(v, 'profile') ? V.patch(v, 'profile', vals) : V.put(v, 'profile', vals));
  toast('Profile saved');
});
on('copyBrief', () => copyText(buildBrief(store.vault), 'Studio Brief copied'));
on('dlBrief', () => download(`venture-studio-brief-${todayISO()}.md`, buildBrief(store.vault), 'text/markdown'));
