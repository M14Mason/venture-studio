// Advisor: local analysis (free, instant) + context-loaded prompts that hand the
// heavy thinking to Claude on your subscription. Claude's answers come back as packets.
import { store, local, saveLocal } from '../store.js';
import { esc, icon, empty, pill, healthBadge, ventureIcon, modal, copyText, toast, vColor } from '../ui.js';
import { observations, focusRanking, challengeQuestions, CRITERIA, opportunityScore, isActiveVenture, ventureHealth } from '../core/insights.js';
import { buildBrief, PACKET_SPEC } from '../core/brief.js';
import { weekKey } from '../core/util.js';
import { on } from '../actions.js';
import { scoreModal } from './ventures.js';
import { ADVISORS, boardReview, notWorthIt, NWI_ACTION } from '../core/board.js';
import * as V from '../core/vault.js';
import { edit } from '../schema.js';

export const title = () => 'Advisor';
export const crumbs = () => [{ label: 'Advisor' }];

const TABS = [['briefing', 'Briefing'], ['board', 'Advisory board'], ['cut', 'Not worth it'], ['compare', 'Compare opportunities'], ['challenge', 'Challenge me'], ['prompts', 'Ask Claude']];

export function render(r) {
  const tab = r.q.tab || 'briefing';
  return `
  <div class="page-head">
    <div><div class="eyebrow">Venture advisor</div><h1>Think <em>clearly</em>.</h1><div class="sub">The studio analyses your portfolio locally; Claude brings the judgement — on your subscription, not API credits.</div></div>
    <div class="actions"><button class="btn primary" data-a="askOpen">${icon('claude')} Ask Claude anything</button></div>
  </div>
  <nav class="tabs">${TABS.map(([k, l]) => `<a href="#/advisor?tab=${k}" class="${tab === k ? 'on' : ''}">${l}</a>`).join('')}</nav>
  ${(T[tab] || T.briefing)(r)}`;
}

const T = {
  briefing() {
    const obs = observations(store.vault);
    const focus = focusRanking(store.vault);
    return `<div class="grid g-main">
      <div class="card"><div class="card-head"><h3>Observations</h3><span class="faint small">${obs.length}</span></div><div class="card-body">${obs.length ? obs.map(o => `<div class="insight ${o.level}"><span class="mark"></span><div class="grow"><div class="t">${o.ventureId ? `<a href="#/v/${o.ventureId}">${esc(o.title)}</a>` : esc(o.title)}</div><div class="d">${esc(o.detail)}</div></div></div>`).join('') : `<div class="faint small">Nothing flagged. Add ventures, tasks and metrics and the advisor will start noticing patterns.</div>`}</div></div>
      <div class="col gap-l">
        <div class="card"><div class="card-head"><h3>Where your attention should go</h3></div><div class="card-body">${focus.length ? focus.map((f, i) => `<div class="focus-item"><div class="focus-rank num">${i + 1}</div><div style="min-width:0"><a href="#/v/${f.venture.id}" style="font-weight:600">${esc(f.venture.name)}</a><div class="small muted">${esc(f.reasons.join(' · '))}</div></div><div class="num faint small">${f.score}</div></div>`).join('') : `<div class="faint small">No active ventures.</div>`}</div></div>
        <div class="card pad"><div class="upper faint">Get a second opinion</div><div class="small muted mt-s">Send this briefing plus your full studio context to Claude for a candid weekly strategy memo.</div><button class="btn mt" data-a="ask" data-mode="weekly">${icon('claude')} Weekly strategy memo</button></div>
      </div>
    </div>`;
  },

  compare() {
    const weights = local.weights || {};
    const rows = [
      ...store.all('venture', isActiveVenture).map(v => ({ kind: 'Venture', id: v.id, name: v.name, scores: v.scores || {}, color: vColor(v) })),
      ...store.all('idea', i => !['Killed', 'Promoted'].includes(i.stage)).map(i => ({ kind: 'Idea', id: i.id, name: i.title, scores: i.scores || {}, color: 'var(--text-3)' })),
    ].map(r => ({ ...r, score: opportunityScore(r.scores, weights) })).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    return `<div class="card pad mb"><div class="row between wrap"><div><div class="upper faint">Criteria weights</div><div class="small muted mt-s">How much each factor matters to you right now. Scores update live.</div></div><button class="btn ghost sm" data-a="resetWeights">Reset</button></div>
      <div class="grid g4 mt">${CRITERIA.map(c => `<label class="field"><span class="small">${c.label} <span class="faint num">×${weights[c.key] ?? 1}</span></span><input type="range" min="0" max="3" step="0.5" value="${weights[c.key] ?? 1}" data-change="setWeight" data-k="${c.key}" style="accent-color:var(--accent)"></label>`).join('')}</div></div>
    <div class="card" style="padding:8px 10px">${rows.length ? `<table class="ledger"><thead><tr><th>Opportunity</th>${CRITERIA.map(c => `<th class="r hide-m" title="${esc(c.hint)}">${esc(c.label.split(' ')[0])}</th>`).join('')}<th class="r">Score</th><th></th></tr></thead><tbody>${rows.map(r => `<tr data-a="${r.kind === 'Venture' ? 'go' : 'edit'}" data-href="#/v/${r.id}" data-id="${r.id}"><td><div class="row"><span class="dot" style="--c:${r.color}"></span><div><div style="font-weight:500">${esc(r.name)}</div><div class="tiny faint">${r.kind}</div></div></div></td>${CRITERIA.map(c => `<td class="r num hide-m ${r.scores[c.key] ? '' : 'faint'}">${r.scores[c.key] || '–'}</td>`).join('')}<td class="r"><span class="score num" style="font-size:22px">${r.score ?? '—'}</span></td><td class="r"><button class="btn ghost sm" data-a="scoreRow" data-id="${r.id}">Score</button></td></tr>`).join('')}</tbody></table>` : empty('Nothing to compare yet')}</div>
    <div class="row mt"><button class="btn" data-a="ask" data-mode="compare">${icon('claude')} Ask Claude to pressure-test this ranking</button></div>`;
  },

  challenge() {
    const vs = store.all('venture', isActiveVenture);
    return `<div class="muted small mb">Questions chosen from each venture’s stage and the gaps in what you’ve recorded. Answer one in a note, or take it to Claude.</div>
    <div class="grid g2">${vs.map(v => `<div class="card pad"><div class="row">${ventureIcon(v)}<div class="grow"><a href="#/v/${v.id}" style="font-weight:600">${esc(v.name)}</a><div class="tiny faint">${esc(v.stage || '')} · ${healthBadge(ventureHealth(store.vault, v))}</div></div><button class="btn ghost sm" data-a="ask" data-mode="challenge" data-v="${v.id}">${icon('claude')}</button></div>
      <div class="col mt" style="gap:10px">${challengeQuestions(store.vault, v, 4).map(q => `<div class="row" style="align-items:flex-start"><span class="acc" style="margin-top:1px">→</span><div class="small grow">${esc(q)}</div><button class="btn ghost sm" data-a="answerQ" data-v="${v.id}" data-q="${esc(q)}" title="Answer in a note">${icon('edit')}</button></div>`).join('')}</div></div>`).join('') || empty('No active ventures')}</div>`;
  },

  board(r) {
    const vs = store.all('venture', isActiveVenture);
    if (!vs.length) return empty('No active ventures', 'Add a venture and the board will review it.');
    const ranked = focusRanking(store.vault).map(f => f.venture.id);
    const vid = (r.q.v && store.one(r.q.v)) ? r.q.v : (ranked[0] || vs[0].id);
    const v = store.one(vid);
    const b = boardReview(store.vault, v);
    const tone = { 'Back it': 'pos', 'Fix first': 'acc', Concerned: 'warn', Pass: 'neg' };
    const all = vs.map(x => ({ v: x, b: boardReview(store.vault, x) })).sort((a, c) => c.b.avg - a.b.avg);
    const concern = b.weakest.points.find(p => p.startsWith('−')) || b.weakest.points[0] || '';
    return `<div class="chips mb">${vs.map(x => `<a class="chip ${x.id === vid ? 'on' : ''}" href="#/advisor?tab=board&v=${x.id}"><span class="dot" style="--c:${vColor(x)}"></span>${esc(x.name)}</a>`).join('')}</div>
    <div class="grid g-main mb">
      <div class="card pad" style="background:radial-gradient(600px 220px at 100% 0%, var(--accent-soft), transparent), var(--surface)">
        <div class="row gap-l wrap">${ventureIcon(v, true)}<div class="grow"><div class="upper faint">Board consensus · ${esc(v.name)}</div><div class="row gap-l mt-s"><div class="score num" style="font-size:52px">${b.avg}</div><div>${pill(b.consensus, tone[b.consensus])}<div class="small muted mt-s">${Object.entries(b.votes).filter(([, n]) => n).map(([k, n]) => `${n} × ${k}`).join(' · ')}</div></div></div></div></div>
        <div class="small muted mt">Biggest concern — <b style="color:var(--text)">${esc(b.weakest.advisor.name)}</b>: ${esc(concern.replace(/^[−+?·]\s*/, ''))}</div>
        <div class="row wrap mt"><button class="btn primary" data-a="ask" data-mode="board" data-v="${v.id}">${icon('claude')} Convene the board with Claude</button><button class="btn" data-a="scoreVenture" data-id="${v.id}">Rescore</button></div>
      </div>
      <div class="card pad"><div class="upper faint">How the board works</div><div class="small muted mt-s">Eight advisors read the same studio data through different lenses and score it locally — instantly and free. Verdicts sharpen as you log scores, assumptions, pricing, metrics and decisions. For real debate, convene them in Claude: each argues and votes, and the board hands back decisions and tasks as a packet.</div></div>
    </div>
    <div class="grid g4">${b.reviews.map(rv => `<div class="card pad" style="display:flex;flex-direction:column;gap:10px">
      <div class="row"><span class="acc" style="display:grid">${icon(rv.advisor.icon).replace('<svg', '<svg style="width:18px;height:18px"')}</span><div class="grow" style="min-width:0"><div style="font-weight:600">${esc(rv.advisor.name)}</div><div class="tiny faint">${esc(rv.advisor.title)}</div></div><span class="num" style="font-weight:600">${rv.score}</span></div>
      <div>${pill(rv.verdict, tone[rv.verdict])}</div>
      <div class="col" style="gap:5px">${rv.points.map(p => `<div class="small" style="line-height:1.45"><span class="${p.startsWith('+') ? 'pos' : p.startsWith('−') ? 'neg' : 'faint'}">${esc(p[0])}</span>${esc(p.slice(1))}</div>`).join('')}</div>
      <div class="small" style="margin-top:auto;font-style:italic;color:var(--text-2)">“${esc(rv.ask)}”</div>
      <button class="btn sm" data-a="ask" data-mode="adv:${rv.advisor.id}" data-v="${v.id}">${icon('claude')} Ask ${esc(rv.advisor.name.replace('The ', ''))}</button>
    </div>`).join('')}</div>
    <div class="sec"><div class="sec-head"><h2>Portfolio through the board’s eyes</h2></div>
    <div class="card" style="padding:8px 10px;overflow-x:auto"><table class="ledger"><thead><tr><th>Venture</th>${ADVISORS.map(a => `<th class="r hide-m" title="${esc(a.lens)}">${esc(a.name.replace('The ', ''))}</th>`).join('')}<th class="r">Board</th><th>Verdict</th></tr></thead><tbody>${all.map(({ v: x, b: bb }) => `<tr data-a="go" data-href="#/advisor?tab=board&v=${x.id}"><td><div class="row"><span class="dot" style="--c:${vColor(x)}"></span><span style="font-weight:500">${esc(x.name)}</span></div></td>${bb.reviews.map(rv => `<td class="r num hide-m" style="color:${rv.score >= 72 ? 'var(--pos)' : rv.score >= 55 ? 'var(--text)' : rv.score >= 38 ? 'var(--warn)' : 'var(--neg)'}">${rv.score}</td>`).join('')}<td class="r num" style="font-weight:600">${bb.avg}</td><td>${pill(bb.consensus, tone[bb.consensus])}</td></tr>`).join('')}</tbody></table></div></div>`;
  },

  cut() {
    const flags = notWorthIt(store.vault);
    const tone = { Kill: 'neg', Pause: 'warn', Drop: '', Defer: 'info', Merge: '', Close: 'acc', Fix: 'acc' };
    const kinds = [['venture', 'Ventures'], ['task', 'Tasks'], ['idea', 'Ideas'], ['goal', 'Goals'], ['experiment', 'Experiments'], ['campaign', 'Campaigns'], ['content', 'Content'], ['research', 'Research']];
    const counts = {}; for (const f of flags) counts[f.verdict] = (counts[f.verdict] || 0) + 1;
    const vtag = id => { const vv = id && store.one(id); return vv ? `<span class="row gap-s" style="display:inline-flex"><span class="dot" style="--c:${vColor(vv)}"></span>${esc(vv.name)}</span>` : ''; };
    return `<div class="card pad mb" style="background:radial-gradient(600px 200px at 100% 0%, var(--neg-soft), transparent), var(--surface)">
      <div class="row wrap gap-l"><div class="grow" style="min-width:240px"><div class="upper neg">Ruthless mode</div><div class="quote mt-s" style="font-size:22px">${flags.length ? `${flags.length} thing${flags.length > 1 ? 's are' : ' is'} probably not worth your time.` : 'Nothing obviously wasteful. Nice.'}</div>
      <div class="small muted mt-s">Flagged from your own data: low scores, stalled metrics, vanity work before traction, stale tasks and ideas, too many parallel builds. One click to cut — or tell the studio it matters and it won’t flag it again.</div></div>
      <div class="col" style="align-items:flex-end"><div class="row wrap">${Object.entries(counts).map(([k, n]) => pill(`${n} ${k}`, tone[k])).join('')}</div><button class="btn mt-s" data-a="ask" data-mode="prune">${icon('claude')} Ruthless prune with Claude</button></div></div></div>
    ${flags.length ? kinds.map(([k, l]) => { const fs = flags.filter(f => f.kind === k); return fs.length ? `<div class="sec" style="margin-top:6px;margin-bottom:20px"><div class="sec-head"><h2>${l}</h2><span class="faint small">${fs.length}</span></div><div class="card" style="padding:4px 18px"><div class="list">${fs.map(f => `
      <div class="li" style="align-items:flex-start;gap:14px;flex-wrap:wrap">
        <div style="padding-top:2px">${pill(f.verdict, tone[f.verdict])}</div>
        <div class="grow" style="min-width:200px"><div class="title">${esc(f.title)}</div><div class="small muted mt-s">${esc(f.reason)}</div>${f.kind !== 'venture' && f.ventureId ? `<div class="tiny mt-s">${vtag(f.ventureId)}</div>` : ''}</div>
        <div class="row gap-s"><button class="btn sm ${['Kill', 'Pause', 'Drop', 'Merge'].includes(f.verdict) ? 'danger' : ''}" data-a="nwiApply" data-id="${esc(f.id)}">${esc(NWI_ACTION[f.verdict].label)}</button><button class="btn ghost sm" data-a="nwiKeep" data-id="${esc(f.id)}" title="It matters — stop flagging this">Keep</button></div>
      </div>`).join('')}</div></div></div>` : ''; }).join('') : empty('All clear', 'Add scores, metrics and tasks — the more the studio knows, the sharper this gets.')}`;
  },

  prompts() {
    return `<div class="muted small mb">Each prompt bundles the relevant context from your studio, copies it, and opens Claude. Ask Claude to “push this to Venture Studio” at the end and paste the reply into Bridge → Import.</div>
    <div class="grid g3">${Object.entries(PROMPTS).filter(([, p]) => !p.hidden).map(([k, p]) => `<div class="card pad choice" data-a="ask" data-mode="${k}">${icon(p.icon || 'claude')}<b>${esc(p.label)}</b><div class="small muted">${esc(p.desc)}</div></div>`).join('')}</div>`;
  },
};

// ---------------- prompt library ----------------
const PROMPTS = {
  board: { label: 'Board meeting', icon: 'users', desc: 'Your eight-person advisory board debates a venture and votes.', task: '' },
  prune: { label: 'Ruthless prune', icon: 'trash', desc: 'What to kill, pause, cut and stop — across everything.', task: `Be my ruthless chief of staff. Across all my ventures, ideas, tasks, campaigns and research, identify what is NOT worth my time: things to kill, pause, delegate, defer or drop — including vanity work that feels productive but doesn't move outcomes, and anything I'm keeping alive out of sunk cost. Also review the studio's own flags below and tell me where they're wrong. Rank by hours reclaimed. Then give me a venture-studio packet: decisions for each kill/pause (with rationale) and status updates via op "venture" (status Paused/Archived) — only for items I confirm.` },
  weekly: { label: 'Weekly strategy memo', icon: 'advisor', desc: 'A candid memo: what to double down on, what to drop, and this week’s 3 outcomes.', task: `Write me a candid weekly strategy memo. Be direct, challenge me where my priorities and actions don't match. Structure: 1) What's working 2) What I'm avoiding or over-investing in 3) The 3 outcomes I should commit to this week 4) One thing to stop. End with a venture-studio packet containing the 3 weekly goals (op "goal" with week "this") and any decisions we reach.` },
  prioritize: { label: 'Prioritize my portfolio', icon: 'target', desc: 'Rank ventures by expected value vs. effort and say what to pause.', task: `Help me prioritize across my ventures. Rank them by expected value relative to the time I have, call out anything I should pause or kill, and explain your reasoning. Ask me up to 3 clarifying questions first if something critical is missing. When we agree, give me a venture-studio packet updating priorities (op "venture") and logging the decision (op "decision").` },
  compare: { label: 'Compare opportunities', icon: 'scale', desc: 'Pressure-test my opportunity scores and ranking.', task: `Here are my ventures and ideas with my self-assessed scores. Pressure-test them: where am I likely over- or under-rating? What evidence would change the ranking? Recommend which single opportunity deserves my next 30 days and why.` },
  premortem: { label: 'Pre-mortem', icon: 'question', desc: 'Imagine it failed in 12 months — why?', task: `Run a pre-mortem: it's 12 months from now and this has failed. Give the 7 most likely reasons, ranked by likelihood × impact, and for each the cheapest early warning signal and mitigation. Then give me a venture-studio packet adding the top risks as assumptions (op "assumption", risk High/Medium) with a test for each.` },
  challenge: { label: 'Devil’s advocate', icon: 'question', desc: 'Argue against my plan as strongly as possible.', task: `Be my devil's advocate. Steelman the case AGAINST what I'm doing with this venture, challenge my assumptions one by one, and ask me the hard questions I've been avoiding. Don't soften it. Afterwards, capture any assumptions I should test as a venture-studio packet.` },
  venture: { label: 'Venture deep-dive', icon: 'ventures', desc: 'Strategic review of one venture with next steps.', task: `Give me a strategic review of this venture: where it really stands, the biggest risk, the highest-leverage next move, and a concrete 2-week plan. Then output a venture-studio packet with the tasks (op "task" with due dates) and milestones for that plan.` },
  ideas: { label: 'Generate opportunities', icon: 'bulb', desc: 'Ideas that fit my skills, interests and unfair advantages.', task: `Based on my profile, ventures, problems I've noticed and research, propose 8 business or software opportunities that fit my unfair advantages. For each: problem, who pays, why now, why me, and the smallest test. Push the 3 strongest to the studio as ideas (op "idea") in a venture-studio packet.` },
  research: { label: 'Research a market', icon: 'research', desc: 'Structured market research with sources to verify.', task: `Research the market for the topic I'll describe next (ask me if unclear). Cover: market size and growth (with how you estimated it), key players and positioning, customer segments, regulation, trends, and where the gap is. Flag anything I should verify. Save the result as a venture-studio packet with op "research" (with summary and takeaways).` },
  decision: { label: 'Make a decision', icon: 'scale', desc: 'Think through a decision; log it with rationale.', task: `Help me make a decision I'm stuck on (I'll describe it next). Clarify the options, the criteria that matter to me, the reversibility, and what I'd need to believe for each option. Recommend one. When I decide, give me a venture-studio packet with the decision, rationale, alternatives and a revisit date.` },
  'mk:positioning': { hidden: true, label: 'Positioning canvas', task: `Draft a sharp positioning canvas for this venture: one-liner, ideal customer, problem, 3 value propositions, why us/why now, alternatives, pricing & offer, brand voice, keywords/hooks. Ask me up to 3 questions if critical info is missing. Then output a venture-studio packet with ONE op "venture" (name = the venture) setting fields oneLiner, icp, problem, valueProps, differentiators, competitors, pricing, voice, keywords.` },
  'mk:posts': { hidden: true, label: 'Social posts', task: `Write 5 social posts (mix of X and LinkedIn) for this venture in an authentic founder voice — no hype, no emoji spam, concrete details. Vary formats: story, insight, behind-the-scenes, question, milestone. Then output a venture-studio packet with each as op "content" (status "Drafting", channel, title = hook, body = full post, suggested date).` },
  'mk:plan': { hidden: true, label: '30-day content sprint', task: `Plan a 30-day content sprint for this venture starting next Monday: pick the 2 best channels for my audience and stage, a weekly rhythm, and specific post ideas. Output a venture-studio packet with one op "campaign" and each post as op "content" (status "Scheduled", dated YYYY-MM-DD, channel, title, short body outline).` },
  'mk:landing': { hidden: true, label: 'Landing page copy', task: `Write landing page copy for this venture: hero headline (3 options), subhead, 3 value prop blocks, social proof placeholder, FAQ (5), and CTA. Save it as a venture-studio packet with op "note" titled "Landing page copy".` },
  'mk:launch': { hidden: true, label: 'Launch plan', task: `Create a launch plan for this venture: pre-launch (2–3 weeks), launch day hour by hour, and the week after. Output a venture-studio packet with op "campaign", op "milestone" for launch day, op "task" items with due dates, and op "content" for key launch posts.` },
  'mk:experiments': { hidden: true, label: 'Growth experiments', task: `Propose 8 growth experiments suited to this venture's stage and audience. For each: hypothesis (If we… then… because…), channel, success metric, and ICE scores (1–5). Output them as a venture-studio packet with op "experiment".` },
  'mk:email': { hidden: true, label: 'Waitlist email', task: `Write a warm, concise update email to this venture's waitlist: progress, what's coming, a specific ask (reply/feedback/share), and a P.S. Give 3 subject lines. Save as op "content" (channel Email, status Drafting) in a venture-studio packet.` },
  'mk:competitors': { hidden: true, label: 'Competitor teardown', task: `Do a competitor teardown for this venture: list the main alternatives, how each positions itself (headline, audience, pricing), their weaknesses, and the positioning gap I can own. Flag what I should verify. Save as op "research" (topic Industry) in a venture-studio packet.` },
};

function promptFor(mode) {
  if (mode === 'board') {
    return { ...PROMPTS.board, task: `Run a board meeting about the venture below with my advisory board. Play each member distinctly and in character:\n${ADVISORS.map(a => `- **${a.name}** (${a.title}): ${a.voice}.`).join('\n')}\n\nFormat: 1) Each advisor gives an honest take (3–5 sentences, specific to my data, no generic advice) and a vote: Back it / Fix first / Concerned / Pass. 2) They argue the biggest disagreement. 3) The chair summarises the decision, the 3 actions for the next 14 days, and the kill criteria. Then a venture-studio packet with the decision, tasks (with due dates) and assumptions to test. The studio's local scores for each advisor are included — challenge them if they're wrong.` };
  }
  if (mode && mode.startsWith('adv:')) {
    const a = ADVISORS.find(x => x.id === mode.slice(4)) || ADVISORS[0];
    return { label: `Ask ${a.name}`, icon: a.icon, task: `Act as ${a.name} on my advisory board: ${a.voice}. Focus on your lens — ${a.lens} Review the venture below in character: what you like, what worries you, the hard questions you'd ask me, and exactly what you'd have me do in the next two weeks. Be specific to my data and don't hedge. Finish with your vote (Back it / Fix first / Concerned / Pass) and a venture-studio packet with any tasks, assumptions or decisions we agree on.` };
  }
  return PROMPTS[mode] || PROMPTS.weekly;
}

export function buildPrompt(mode, { ventureId = null, extra = '' } = {}) {
  const p = promptFor(mode);
  const v = ventureId && store.one(ventureId);
  const profile = store.profile();
  let ctx;
  if (v) ctx = buildBrief(store.vault, { ventureId: v.id }) + (profile.name || profile.bio ? `\n## About me\n${profile.name ? '- ' + profile.name + '\n' : ''}${profile.bio ? '- ' + profile.bio + '\n' : ''}${profile.advisorStyle ? '- Advice style: ' + profile.advisorStyle + '\n' : ''}` : '');
  else ctx = buildBrief(store.vault, { depth: mode === 'weekly' || mode === 'compare' || mode === 'prioritize' ? 'full' : 'compact' });
  if ((mode === 'board' || (mode || '').startsWith('adv:')) && v) {
    const b = boardReview(store.vault, v);
    ctx += `\n## The studio's local board scores (0–100)\n` + b.reviews.map(rv => `- ${rv.advisor.name}: ${rv.score} (${rv.verdict}) — ${rv.points.join(' ')}`).join('\n') + `\n- Consensus: ${b.avg} (${b.consensus})\n`;
  }
  if (mode === 'prune') {
    ctx += `\n## The studio's "not worth it" flags\n` + notWorthIt(store.vault).map(f => `- [${f.verdict}] ${f.kind}: ${f.title} — ${f.reason}`).join('\n') + '\n';
  }
  if (mode === 'compare') {
    const rows = [...store.all('venture', isActiveVenture).map(x => [x.name, x.scores]), ...store.all('idea', i => !['Killed', 'Promoted'].includes(i.stage)).map(i => [i.title + ' (idea)', i.scores])];
    ctx += `\n## My opportunity scores (1–5; effort: lower is better)\n` + rows.map(([n, s]) => `- ${n}: ${s ? CRITERIA.map(c => `${c.key} ${s[c.key] ?? '?'}`).join(', ') : 'unscored'}`).join('\n') + '\n';
  }
  return `You are my venture advisor inside my Personal Venture Studio. Use the context below; don't ask me to re-explain what's already there.

${p.task}${v ? `\n\nVenture in focus: **${v.name}**.` : ''}${extra ? '\n\n' + extra : ''}

---
${ctx}
---
${PACKET_SPEC}`;
}

export function askClaude(mode, opts = {}) {
  const prompt = buildPrompt(mode, opts);
  const p = promptFor(mode);
  const m = modal({
    title: `${icon('claude').replace('<svg', '<svg style="width:20px;height:20px;vertical-align:-3px;color:var(--accent)"')} ${esc(p.label)}`, wide: true,
    body: `<div class="steps">
      <div class="step"><div><b>Copy the prompt</b> <span class="faint small">(${Math.round(prompt.length / 1000)}k characters of context)</span><div class="small muted">It already includes the relevant studio context and the packet format.</div></div></div>
      <div class="step"><div><b>Paste into Claude</b><div class="small muted">Use your “Venture Studio” Claude Project for best results — claude.ai, desktop or mobile app.</div></div></div>
      <div class="step"><div><b>Bring the result back</b><div class="small muted">Copy Claude’s reply → <a class="link" href="#/bridge" data-close>Bridge → Import</a>. On Android you can share it straight to the app.</div></div></div>
    </div>
    <details class="mt"><summary class="small muted" style="cursor:pointer">Preview prompt</summary><div class="codebox mt-s">${esc(prompt)}</div></details>`,
    foot: `<span class="grow"></span><button class="btn" data-copy>${icon('copy')} Copy only</button><button class="btn primary" data-go>${icon('ext')} Copy & open Claude</button>`,
  });
  m.el.querySelector('[data-copy]').onclick = () => copyText(prompt, 'Prompt copied — paste it into Claude');
  m.el.querySelector('[data-go]').onclick = async () => { await copyText(prompt, 'Prompt copied — paste it into Claude'); window.open('https://claude.ai/new', '_blank', 'noopener'); };
}

on('ask', el => askClaude(el.dataset.mode, { ventureId: el.dataset.v || null }));
on('askOpen', () => {
  const vs = store.ventures();
  const m = modal({
    title: 'Ask Claude', body: `<div class="col gap-l"><div class="field"><label>About</label><select class="input" id="aV"><option value="">My whole studio</option>${vs.map(v => `<option value="${v.id}">${esc(v.name)}</option>`).join('')}</select></div>
      <div class="field"><label>Your question</label><textarea class="input" id="aQ" rows="4" placeholder="e.g. Should I launch Acme’s waitlist before or after the internship ends?"></textarea></div></div>`,
    foot: `<span class="grow"></span><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-go>${icon('ext')} Copy & open Claude</button>`,
  });
  m.el.querySelector('[data-go]').onclick = async () => {
    const q = m.el.querySelector('#aQ').value.trim();
    const vid = m.el.querySelector('#aV').value || null;
    const prompt = buildPrompt(vid ? 'venture' : 'weekly', { ventureId: vid }).replace(/^(You are my venture advisor[^\n]*\n\n)[\s\S]*?(\n\n---)/, `$1My question: ${q || '(ask me what I need)'}\n\nAnswer directly, challenge my assumptions where warranted, and if we reach conclusions, end with a venture-studio packet.$2`);
    await copyText(prompt, 'Prompt copied — paste it into Claude');
    window.open('https://claude.ai/new', '_blank', 'noopener');
    m.close();
  };
});
on('setWeight', el => { const w = { ...(local.weights || {}) }; w[el.dataset.k] = Number(el.value); saveLocal({ weights: w }); store.emit('ui'); });
on('resetWeights', () => { saveLocal({ weights: null }); store.emit('ui'); });
on('scoreRow', el => {
  const r = store.one(el.dataset.id); if (!r) return;
  scoreModal(r.name || r.title, r.scores || {}, scores => store.update(r.id, { scores }));
});
on('answerQ', el => import('../schema.js').then(s => s.edit('note', null, { ventureId: el.dataset.v, title: el.dataset.q, tags: ['reflection'] })));

// ---------- not-worth-it actions ----------
function findFlag(id) { return notWorthIt(store.vault).find(f => f.id === id); }
on('nwiApply', el => {
  const f = findFlag(el.dataset.id); if (!f) return;
  const act = NWI_ACTION[f.verdict];
  if (f.verdict === 'Fix') { if (f.kind === 'venture') location.hash = `#/v/${f.refId}`; else { const r = store.one(f.refId); if (r) edit(r.type, r); } return; }
  const before = store.one(f.refId);
  store.mutate(vault => {
    if (act[f.kind]) V.patch(vault, f.refId, act[f.kind]);
    else if (act.remove) V.remove(vault, f.refId);
    V.logActivity(vault, `Cut (${f.verdict.toLowerCase()}): ${f.title}`, { ventureId: f.ventureId || null, kind: 'log' });
    if (f.kind === 'venture' && ['Kill', 'Pause'].includes(f.verdict)) V.put(vault, 'decision', { ventureId: f.refId, title: `${f.verdict === 'Kill' ? 'Stop' : 'Pause'} ${f.title}`, rationale: f.reason, date: new Date().toISOString().slice(0, 10), confidence: 'Medium', status: 'Active' });
  });
  toast(`${act.label}: ${f.title.slice(0, 50)}`, { action: before ? { label: 'Undo', run: () => store.mutate(vault => { vault.records[before.id] = { ...before, updatedAt: new Date().toISOString() }; }) } : null });
});
on('nwiKeep', el => {
  const f = findFlag(el.dataset.id); if (!f) return;
  store.update(f.refId, { nwiKeep: f.kind + ':' + f.verdict });
  toast('Got it — it matters. Won’t flag it again.');
});
