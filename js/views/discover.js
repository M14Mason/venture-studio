// Discover: idea pipeline, problem journal, discovery prompts, and an opportunity combinator.
import { store } from '../store.js';
import { esc, icon, empty, pill, toast, modal, confirmBox } from '../ui.js';
import { opportunityScore } from '../core/insights.js';
import { relTime, truncate, todayISO, hashStr } from '../core/util.js';
import { IDEA_STAGES, edit } from '../schema.js';
import { on } from '../actions.js';
import { askClaude } from './advisor.js';
import { scoreModal } from './ventures.js';
import * as V from '../core/vault.js';

export const title = () => 'Discover';
export const crumbs = () => [{ label: 'Discover' }];

const TABS = [['pipeline', 'Idea pipeline'], ['problems', 'Problems worth solving'], ['prompts', 'Discovery prompts'], ['combinator', 'Combinator']];

export function render(r) {
  const tab = r.q.tab || 'pipeline';
  return `
  <div class="page-head">
    <div><div class="eyebrow">Opportunity discovery</div><h1>What’s <em>next</em>?</h1><div class="sub">Notice problems, generate ideas, score them honestly, and promote the best into ventures.</div></div>
    <div class="actions"><button class="btn" data-a="ask" data-mode="ideas">${icon('claude')} Ideas from Claude</button><button class="btn" data-a="new" data-type="problem">${icon('plus')} Problem</button><button class="btn primary" data-a="new" data-type="idea">${icon('plus')} Idea</button></div>
  </div>
  <nav class="tabs">${TABS.map(([k, l]) => `<a href="#/discover?tab=${k}" class="${tab === k ? 'on' : ''}">${l}</a>`).join('')}</nav>
  ${(T[tab] || T.pipeline)()}`;
}

const T = {
  pipeline() {
    const ideas = store.all('idea');
    const lanes = ['Spark', 'Exploring', 'Validating', 'Parked'];
    const closed = ideas.filter(i => ['Killed', 'Promoted'].includes(i.stage));
    return `<div class="board">${lanes.map(l => {
      const its = ideas.filter(i => (i.stage || 'Spark') === l).sort((a, b) => (opportunityScore(b.scores) ?? -1) - (opportunityScore(a.scores) ?? -1) || b.updatedAt.localeCompare(a.updatedAt));
      return `<div class="lane" data-ilane="${l}"><div class="lane-head">${l}<span class="faint">${its.length}</span>${l === 'Spark' ? `<button class="btn ghost sm icon" style="margin-left:auto;width:22px;height:22px" data-a="new" data-type="idea">${icon('plus')}</button>` : ''}</div>
        ${its.map(ideaCard).join('')}</div>`;
    }).join('')}</div>
    ${closed.length ? `<div class="sec"><div class="sec-head"><h2>Archive</h2></div><div class="card pad"><div class="list">${closed.map(i => `<div class="li click" data-a="edit" data-id="${i.id}"><div class="grow"><div class="title">${esc(i.title)}</div><div class="meta">${i.stage}${i.ventureId ? ' → <a class="link" href="#/v/' + i.ventureId + '">venture</a>' : ''} · ${relTime(i.updatedAt)}</div></div>${pill(i.stage, i.stage === 'Promoted' ? 'pos' : 'neg')}</div>`).join('')}</div></div></div>` : ''}`;
  },

  problems() {
    const ps = store.all('problem').map(p => ({ ...p, s: (p.severity || 3) * (p.frequency || 3) * (p.wtp || 3) })).sort((a, b) => b.s - a.s);
    return `<div class="row between mb wrap"><div class="muted small" style="max-width:620px">Great ventures start as noticed pain. Log problems as you encounter them — at your internship, in class, from friends. They’re ranked by severity × frequency × willingness to pay.</div><button class="btn primary" data-a="new" data-type="problem">${icon('plus')} Log a problem</button></div>
    <div class="card" style="padding:8px 10px">${ps.length ? `<table class="ledger"><thead><tr><th>Problem</th><th class="hide-m">Who</th><th class="r hide-m">Sev</th><th class="r hide-m">Freq</th><th class="r hide-m">WTP</th><th class="r">Score</th><th></th></tr></thead><tbody>${ps.map(p => `<tr data-a="edit" data-id="${p.id}"><td><div style="font-weight:500">${esc(truncate(p.text, 140))}</div>${p.where ? `<div class="tiny faint">seen: ${esc(p.where)}</div>` : ''}</td><td class="hide-m small muted">${esc(p.who || '')}</td><td class="r num hide-m">${p.severity || '–'}</td><td class="r num hide-m">${p.frequency || '–'}</td><td class="r num hide-m">${p.wtp || '–'}</td><td class="r num" style="font-weight:600">${p.s}</td><td class="r"><button class="btn ghost sm" data-a="problemToIdea" data-id="${p.id}" title="Turn into idea">${icon('bulb')}</button></td></tr>`).join('')}</tbody></table>` : empty('No problems logged', 'Tip: keep this app on your phone’s home screen and capture friction the moment you notice it.')}</div>`;
  },

  prompts() {
    const p = store.profile();
    const deck = discoveryDeck(p);
    const i = Number(sessionStorage.getItem('pvs.q') || hashStr(todayISO()) % deck.length) % deck.length;
    const q = deck[i];
    return `<div class="grid g-main">
      <div class="col gap-l">
        <div class="card question-card"><div class="upper acc">${esc(q.cat)}</div><div class="quote" style="font-size:28px;margin:18px 0">${esc(q.q)}</div>
          <div class="row wrap"><button class="btn primary" data-a="answerPrompt" data-q="${esc(q.q)}">${icon('edit')} Answer</button><button class="btn" data-a="nextPrompt" data-n="${deck.length}">${icon('shuffle')} Another</button><span class="faint small" style="margin-left:auto">${i + 1} / ${deck.length}</span></div>
        </div>
        <div class="card pad"><div class="upper faint">How to use this</div><div class="small muted mt-s">Answer quickly and concretely. Each answer becomes a problem in your journal or an idea in the pipeline. Five minutes a few times a week compounds into a deep backlog of real opportunities.</div></div>
      </div>
      <div class="card pad"><div class="upper faint">Your lenses</div><div class="small muted mt-s">Prompts are tailored to the interests and skills in your profile.</div>
        <div class="mt"><div class="small"><span class="faint">Interests:</span> ${esc(p.interests || '—')}</div><div class="small mt-s"><span class="faint">Skills:</span> ${esc(p.skills || '—')}</div></div>
        <a class="btn sm mt" href="#/memory?tab=profile">Edit profile</a></div>
    </div>`;
  },

  combinator() {
    const p = store.profile();
    const skills = splitList(p.skills, ['financial analysis', 'software engineering', 'product design', 'sales', 'writing']);
    const markets = splitList(p.interests, ['wealth management', 'students', 'small businesses', 'creators', 'real estate']);
    const trends = ['AI agents', 'embedded finance', 'creator economy', 'remote work', 'regulatory change', 'aging population', 'open banking', 'vertical SaaS', 'stablecoin payments', 'personal data ownership', 'climate & energy transition', 'ultra-personalization'];
    const seed = Number(sessionStorage.getItem('pvs.combo') || 1);
    const pick = (arr, k) => arr[(seed * (k * 7 + 3) + k) % arr.length];
    const combo = [pick(skills, 1), pick(markets, 2), pick(trends, 3)];
    return `<div class="card question-card mb"><div class="upper acc">Spin a combination</div>
      <div class="quote" style="font-size:26px;margin:16px 0">Use <span class="acc">${esc(combo[0])}</span> to serve <span class="acc">${esc(combo[1])}</span>, riding <span class="acc">${esc(combo[2])}</span>.</div>
      <div class="row wrap"><button class="btn" data-a="spin">${icon('shuffle')} Spin</button><button class="btn primary" data-a="comboIdea" data-c="${esc(combo.join('|'))}">${icon('bulb')} Capture as idea</button><button class="btn" data-a="comboClaude" data-c="${esc(combo.join('|'))}">${icon('claude')} Explore with Claude</button></div></div>
    <div class="grid g3">${[['Your skills', skills], ['Markets you care about', markets], ['Trends', trends]].map(([t, l]) => `<div class="card pad"><div class="upper faint">${t}</div><div class="chips mt-s">${l.map(x => `<span class="tag">${esc(x)}</span>`).join('')}</div></div>`).join('')}</div>
    <div class="faint small mt">Skills and markets come from your profile (Memory → Profile).</div>`;
  },
};

function ideaCard(i) {
  const sc = opportunityScore(i.scores);
  return `<div class="kcard" data-a="edit" data-id="${i.id}" draggable="true" data-idea="${i.id}">
    <div class="row between"><div class="kt">${esc(i.title)}</div>${sc !== null ? `<span class="num acc" style="font-weight:600">${sc}</span>` : ''}</div>
    ${i.problem ? `<div class="tiny muted mt-s">${esc(truncate(i.problem, 110))}</div>` : ''}
    <div class="km"><span>${relTime(i.createdAt)}</span>${i.source === 'claude' ? '<span class="tag">Claude</span>' : ''}
      <span style="margin-left:auto" class="row gap-s"><button class="btn ghost sm" style="height:22px;padding:0 6px" data-a="scoreRow" data-id="${i.id}">Score</button><button class="btn ghost sm" style="height:22px;padding:0 6px" data-a="ideaMenu" data-id="${i.id}">${icon('more')}</button></span></div>
  </div>`;
}

function splitList(s, fallback) { const l = String(s || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean); return l.length >= 2 ? l : [...new Set([...l, ...fallback])]; }

function discoveryDeck(p) {
  const interests = splitList(p.interests, ['finance', 'technology']).slice(0, 4);
  const base = [
    ['Friction', 'What did you do manually this week that software should have done for you?'],
    ['Friction', 'What process at work involves copying data between two tools?'],
    ['Friction', 'What do people around you complain about at least once a week?'],
    ['Money', 'Where have you seen someone pay for a bad solution because nothing better existed?'],
    ['Money', 'What expensive service could be 10x cheaper with software and AI?'],
    ['Money', 'Which professionals bill by the hour for work that is mostly repeatable?'],
    ['Edge', 'What do you know that most people your age don’t?'],
    ['Edge', 'What access do you have — people, data, industries — that others lack?'],
    ['Edge', 'What have friends asked you to help them with more than twice?'],
    ['Change', 'What became possible in the last 12 months that wasn’t before?'],
    ['Change', 'Which regulation, platform shift, or new behavior is creating winners right now?'],
    ['Change', 'What will feel obviously outdated in five years?'],
    ['Ambition', 'If you had to start a company that makes $10k/month in a year, what would it be?'],
    ['Ambition', 'Which of your current ventures could become 10x bigger with one change?'],
    ['Inversion', 'What popular product do people use but quietly hate?'],
    ['Inversion', 'What would the opposite of the industry standard look like?'],
  ];
  for (const it of interests) {
    base.push([`Lens: ${it}`, `What is the most painful workflow in ${it}?`]);
    base.push([`Lens: ${it}`, `Who in ${it} is underserved by existing tools — and why?`]);
  }
  return base.map(([cat, q]) => ({ cat, q }));
}

// ---------- actions ----------
on('nextPrompt', el => { const n = Number(el.dataset.n); const cur = Number(sessionStorage.getItem('pvs.q') || 0); sessionStorage.setItem('pvs.q', String((cur + 1 + Math.floor(Math.random() * (n - 1))) % n)); store.emit('ui'); });
on('answerPrompt', el => {
  const q = el.dataset.q;
  const m = modal({
    title: 'Your answer', body: `<div class="small muted mb">${esc(q)}</div><textarea class="input" id="ans" rows="5" placeholder="Be specific — names, numbers, situations."></textarea>`,
    foot: `<span class="grow"></span><button class="btn" data-as="problem">Save as problem</button><button class="btn primary" data-as="idea">Save as idea</button>`,
  });
  m.el.querySelectorAll('[data-as]').forEach(b => b.onclick = () => {
    const t = m.el.querySelector('#ans').value.trim(); if (!t) return;
    if (b.dataset.as === 'idea') store.add('idea', { title: truncate(t.split('\n')[0], 100), notes: `Prompt: ${q}\n\n${t}`, stage: 'Spark' });
    else store.add('problem', { text: t, notes: `Prompt: ${q}`, severity: 3, frequency: 3, wtp: 3 });
    toast(`Saved as ${b.dataset.as}`); m.close();
  });
});
on('spin', () => { sessionStorage.setItem('pvs.combo', String(Math.floor(Math.random() * 1e6))); store.emit('ui'); });
on('comboIdea', el => { const [s, m, t] = el.dataset.c.split('|'); edit('idea', null, { title: `${s} for ${m}`, whyNow: t, stage: 'Spark', tags: ['combinator'] }); });
on('comboClaude', el => { const [s, m, t] = el.dataset.c.split('|'); askClaude('ideas', { extra: `Constrain this round to the combination: use "${s}" to serve "${m}", riding the "${t}" trend. Give 5 specific opportunities within that space.` }); });
on('problemToIdea', el => { const p = store.one(el.dataset.id); if (p) edit('idea', null, { title: truncate(p.text, 80), problem: p.text, audience: p.who, stage: 'Spark', problemId: p.id }); });
on('ideaMenu', el => {
  const i = store.one(el.dataset.id); if (!i) return;
  import('../ui.js').then(u => u.popMenu(el, [
    ...IDEA_STAGES.filter(s => s !== i.stage && s !== 'Promoted').map(s => ({ label: `Move to ${s}`, icon: 'arrow', run: () => store.update(i.id, { stage: s }) })),
    '-',
    { label: 'Promote to venture', icon: 'ventures', run: () => promote(i) },
    { label: 'Pressure-test with Claude', icon: 'claude', run: () => askClaude('premortem', { extra: `The idea to pressure-test (not yet a venture): **${i.title}**\nProblem: ${i.problem || '?'}\nAudience: ${i.audience || '?'}\nSolution: ${i.solution || '?'}\nWhy now: ${i.whyNow || '?'}\nNotes: ${i.notes || ''}` }) },
    { label: 'Delete', icon: 'trash', danger: true, run: async () => { if (await confirmBox('Delete this idea?')) store.remove(i.id); } },
  ]));
});

function promote(i) {
  let vid;
  store.mutate(v => {
    const ven = V.put(v, 'venture', { name: i.title, summary: [i.problem && `**Problem:** ${i.problem}`, i.solution && `**Solution:** ${i.solution}`, i.audience && `**Audience:** ${i.audience}`].filter(Boolean).join('\n\n'), thesis: i.whyNow || '', status: 'Validating', stage: 'Validation', priority: 'Medium', category: 'Business', scores: i.scores, fromIdea: i.id });
    V.patch(v, i.id, { stage: 'Promoted', ventureId: ven.id });
    V.logActivity(v, `Idea promoted to venture: ${ven.name}`, { ventureId: ven.id, kind: 'venture' });
    vid = ven.id;
  });
  toast('Promoted — welcome to the portfolio');
  location.hash = `#/v/${vid}`;
}

export function after(el) {
  let drag = null;
  el.querySelectorAll('[data-idea]').forEach(c => { c.addEventListener('dragstart', () => { drag = c.dataset.idea; c.classList.add('dragging'); }); c.addEventListener('dragend', () => c.classList.remove('dragging')); });
  el.querySelectorAll('[data-ilane]').forEach(l => {
    l.addEventListener('dragover', e => { e.preventDefault(); l.classList.add('drop'); });
    l.addEventListener('dragleave', () => l.classList.remove('drop'));
    l.addEventListener('drop', e => { e.preventDefault(); l.classList.remove('drop'); if (drag) store.update(drag, { stage: l.dataset.ilane }); });
  });
}
