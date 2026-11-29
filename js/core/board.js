// Advisory board + "Not worth it" detector. Deterministic, local, zero API.
// Each advisor looks at a venture through one lens and returns a verdict with reasons.
// Claude can then role-play the same board with full judgement (see advisor.js prompts).

import { list, get, getProfile } from './vault.js';
import { daysSince, daysBetween, similarity, norm } from './util.js';
import { ventureHealth, latestMetrics, opportunityScore, isActiveVenture, metricSeries, focusRanking } from './insights.js';

export const ADVISORS = [
  { id: 'investor', name: 'The Investor', title: 'Venture partner', icon: 'chart', lens: 'Market size, defensibility, and whether this can become big.', voice: 'a seasoned early-stage VC partner who has seen thousands of pitches; blunt about market size, moats and whether the founder is the right person' },
  { id: 'cfo', name: 'The CFO', title: 'Finance chief', icon: 'scale', lens: 'Revenue path, pricing, unit economics, cost of your time.', voice: 'a pragmatic CFO obsessed with unit economics, pricing power, cash and the opportunity cost of the founder\'s hours' },
  { id: 'growth', name: 'The Growth Lead', title: 'Head of growth', icon: 'marketing', lens: 'Distribution, channels, funnel, momentum.', voice: 'a head of growth who believes distribution beats product; focused on one channel that works, funnels and measurable experiments' },
  { id: 'product', name: 'The Product Lead', title: 'Product chief', icon: 'layers', lens: 'Real user problem, scope, what to cut, activation.', voice: 'a product leader who ruthlessly cuts scope, insists on talking to users and defines activation precisely' },
  { id: 'operator', name: 'The Operator', title: 'COO', icon: 'execute', lens: 'Focus, execution cadence, time allocation.', voice: 'a COO who cares about focus, weekly cadence, deadlines and finishing things — allergic to spreading thin' },
  { id: 'skeptic', name: 'The Skeptic', title: 'Devil\'s advocate', icon: 'question', lens: 'Kill criteria, weakest assumptions, sunk cost.', voice: 'a sharp devil\'s advocate whose job is to find the reasons this fails and to call out sunk-cost thinking and vanity work' },
  { id: 'counsel', name: 'The Counsel', title: 'Legal & regulatory', icon: 'shield', lens: 'Regulatory, compliance, liability — especially in finance.', voice: 'a startup lawyer with fintech and securities experience who flags regulatory, licensing, data-privacy and liability risks early and practically' },
  { id: 'mentor', name: 'The Mentor', title: 'Career mentor', icon: 'person', lens: 'Learning, energy, career leverage, the long game.', voice: 'a wise mentor who cares about the founder\'s growth, energy, reputation and long-term leverage more than any single project' },
];

const verdictOf = s => s >= 72 ? 'Back it' : s >= 55 ? 'Fix first' : s >= 38 ? 'Concerned' : 'Pass';
const clamp = s => Math.max(5, Math.min(95, Math.round(s)));

function ctx(vault, v) {
  const tasks = list(vault, 'task', t => t.ventureId === v.id);
  const open = tasks.filter(t => t.status !== 'done');
  return {
    v, h: ventureHealth(vault, v), m: latestMetrics(vault, v.id), series: metricSeries(vault, v.id),
    tasks, open, done30: tasks.filter(t => t.status === 'done' && daysSince(t.doneAt || t.updatedAt) <= 30).length,
    asm: list(vault, 'assumption', a => a.ventureId === v.id),
    decisions: list(vault, 'decision', d => d.ventureId === v.id),
    goals: list(vault, 'goal', g => g.ventureId === v.id && !g.week),
    ms: list(vault, 'milestone', x => x.ventureId === v.id),
    exps: list(vault, 'experiment', x => x.ventureId === v.id),
    content: list(vault, 'content', x => x.ventureId === v.id),
    people: list(vault, 'person', x => x.ventureId === v.id),
    research: list(vault, 'research', x => x.ventureId === v.id),
    sc: v.scores || {}, opp: opportunityScore(v.scores || {}),
    activeCount: list(vault, 'venture', isActiveVenture).length,
    profile: getProfile(vault),
    early: ['Idea', 'Validating', 'Building'].includes(v.status) || ['Exploration', 'Validation', 'Build'].includes(v.stage),
  };
}

const LENSES = {
  investor(c) {
    const p = [], { sc, v, m } = c; let s = 50;
    if (sc.market) { s += (sc.market - 3) * 9; p.push(sc.market >= 4 ? '+ You rate the market as large.' : sc.market <= 2 ? '− Small market by your own rating — caps the outcome.' : '· Mid-sized market.'); } else p.push('? No market-size rating. How big can this get?');
    if (sc.edge) { s += (sc.edge - 3) * 8; p.push(sc.edge >= 4 ? '+ Clear founder edge.' : sc.edge <= 2 ? '− Weak edge: why you, vs. anyone else?' : '· Some edge.'); }
    if (v.competitors) p.push('+ You\'ve mapped alternatives.'); else { s -= 5; p.push('− No competitor map — investors will ask first.'); }
    if (m && (m.dUsers > 0 || m.dWaitlist > 0)) { s += 10; p.push('+ Traction is moving week over week.'); }
    else if (!m && !c.early) { s -= 8; p.push('− No numbers to show.'); }
    if (v.category === 'Experience') return { s: 50, p: ['· Not an investment case — judged by the Mentor instead.'], ask: 'What will you take from this experience into your own ventures?' };
    return { s, p, ask: 'If this works perfectly, how big is it in 5 years — and what stops a bigger player copying it?' };
  },
  cfo(c) {
    const p = [], { v, sc, m } = c; let s = 50;
    if (v.category === 'Experience') return { s: 60, p: ['· Paid in skills and network, not revenue. Track accomplishments.'], ask: 'What is this experience worth to your career, concretely?' };
    if (v.pricing) { s += 12; p.push('+ Pricing is defined.'); } else { s -= 10; p.push(c.early ? '− No pricing hypothesis yet. Decide what someone pays on day one.' : '− Still no pricing — this is now urgent.'); }
    if (m && m.revenue) { s += 18; p.push(`+ Revenue: $${m.revenue}/mo${m.dRevenue ? ` (${m.dRevenue > 0 ? '+' : ''}${m.dRevenue} wk)` : ''}.`); }
    else if (['Live', 'Growth', 'Scale'].includes(v.status) || ['Growth', 'Scale'].includes(v.stage)) { s -= 12; p.push('− Live without revenue logged. Is it making money?'); }
    if (sc.revenue) { s += (sc.revenue - 3) * 7; if (sc.revenue <= 2) p.push('− You rate the revenue path as weak.'); }
    if (sc.effort >= 4) { s -= 8; p.push('− High effort for the return — expensive use of your hours.'); }
    return { s, p, ask: 'What does one customer pay, what does it cost you to win them, and when does this cover its costs?' };
  },
  growth(c) {
    const p = [], { v, m, exps, content, series } = c; let s = 50;
    if (v.category === 'Experience') return { s: 55, p: ['· Growth here = your network. Log people worth keeping.'], ask: 'Who here could open doors for your ventures later?' };
    if (v.icp) { s += 8; p.push('+ Ideal customer defined.'); } else { s -= 8; p.push('− No ideal customer — you can\'t pick a channel without one.'); }
    const channels = new Set(content.map(x => x.channel).filter(Boolean));
    if (channels.size > 3) { s -= 6; p.push(`− Spread across ${channels.size} channels. Pick one and win it.`); }
    else if (channels.size) { s += 5; p.push(`+ Focused channels: ${[...channels].join(', ')}.`); }
    else p.push('? No content planned. How will anyone hear about it?');
    if (exps.some(e => ['Won', 'Lost', 'Inconclusive'].includes(e.status))) { s += 8; p.push('+ You\'re running and closing experiments.'); }
    else if (!exps.length && !c.early) { s -= 6; p.push('− No growth experiments.'); }
    if (series.length >= 3) {
      const last = series[series.length - 1], first = series[Math.max(0, series.length - 6)];
      const a = (last.users || 0) + (last.waitlist || 0), b = (first.users || 0) + (first.waitlist || 0);
      if (b && a / b > 1.3) { s += 12; p.push('+ Strong audience growth recently.'); } else if (b && a <= b) { s -= 12; p.push('− Audience flat or shrinking.'); }
    }
    return { s, p, ask: 'Where exactly do the next 100 users come from — which single channel, and what\'s the weekly number?' };
  },
  product(c) {
    const p = [], { v, asm, people, open } = c; let s = 50;
    if (v.category === 'Experience') return { s: 60, p: ['· Note the product problems you see at work — they\'re idea fuel.'], ask: 'What workflow here is painful enough that someone would pay to fix it?' };
    if (v.problem || v.summary) s += 4; else { s -= 8; p.push('− The problem isn\'t written down.'); }
    const validated = asm.filter(a => a.status === 'Validated').length, risky = asm.filter(a => a.risk === 'High' && a.status === 'Untested').length;
    if (!asm.length) { s -= 6; p.push('− No assumptions listed — what must be true for users to care?'); }
    if (validated) { s += 8 * Math.min(2, validated); p.push(`+ ${validated} assumption${validated > 1 ? 's' : ''} validated with evidence.`); }
    if (risky) { s -= 6 * Math.min(2, risky); p.push(`− ${risky} high-risk assumption${risky > 1 ? 's' : ''} untested.`); }
    if (people.length) { s += 5; p.push('+ You\'re tracking real people around this.'); }
    if (open.length > 25) { s -= 8; p.push(`− ${open.length} open tasks — the scope is bloated. Cut it in half.`); }
    return { s, p, ask: 'What\'s the one thing a user must experience in the first 5 minutes — and what can you delete to get there faster?' };
  },
  operator(c) {
    const p = [], { h, done30, ms, goals, activeCount, profile } = c; let s = 55;
    if (h.overdue) { s -= 6 * Math.min(3, h.overdue); p.push(`− ${h.overdue} overdue task${h.overdue > 1 ? 's' : ''}.`); }
    if (done30 >= 6) { s += 12; p.push(`+ ${done30} tasks shipped in 30 days — good cadence.`); } else if (done30 <= 1) { s -= 10; p.push('− Almost nothing finished in the last month.'); }
    if (h.neglected) { s -= 12; p.push(`− Untouched ${Math.floor(h.idle)} days.`); }
    if (!ms.some(x => x.status !== 'Done' && x.date)) { s -= 5; p.push('− No dated milestone ahead.'); } else p.push('+ A dated milestone exists.');
    if (!goals.length) { s -= 4; p.push('− No outcome goal.'); }
    if (activeCount >= 5) { s -= 6; p.push(`− You're running ${activeCount} active ventures${profile.hours ? ` on ~${profile.hours}h/week` : ''}. Something has to give.`); }
    return { s, p, ask: 'What will be visibly finished 14 days from now?' };
  },
  skeptic(c) {
    const p = [], { v, opp, sc, h, series, decisions, asm } = c; let s = 55;
    if (opp !== null && opp < 50) { s -= 15; p.push(`− Opportunity score only ${opp}/100 by your own ratings.`); }
    if (sc.passion && sc.passion <= 2) { s -= 10; p.push('− Low energy for it. You won\'t outwork anyone on this.'); }
    const age = daysSince(v.startDate || v.createdAt);
    if (age > 120 && series.length < 2 && !c.early) { s -= 8; p.push(`− ${Math.round(age)} days in, still no measurable signal.`); }
    if (h.idle > h.limit * 2 && isActiveVenture(v)) { s -= 10; p.push('− You\'ve effectively stopped — keeping it "active" is self-deception.'); }
    const invalid = asm.filter(a => a.status === 'Invalidated').length;
    if (invalid) { s -= 8 * invalid; p.push(`− ${invalid} core assumption${invalid > 1 ? 's' : ''} already invalidated. Pivot or stop.`); }
    if (!decisions.some(d => /kill|stop|pause|pivot/i.test(d.title + ' ' + (d.rationale || '')))) p.push('? No kill criteria decided. Write down what result would make you stop.');
    if (!p.length) p.push('+ Hard to argue against right now. Keep looking for disconfirming evidence.');
    return { s, p, ask: 'What specific result by what date would make you stop this — and are you honestly tracking it?' };
  },
  counsel(c) {
    const p = [], { v } = c; let s = 70;
    const text = norm([v.name, v.summary, v.thesis, v.category, (v.tags || []).join(' ')].join(' '));
    const fin = v.category === 'Fintech' || /fintech|bank|payment|lend|loan|credit|invest|wealth|brokerage|crypto|stablecoin|trading|insurance|advis/.test(text);
    const data = /health|medical|kid|child|student|biometric|location|personal data|ssn/.test(text);
    if (fin) { s -= 18; p.push('− Financial product: check money-transmission, lending, securities/investment-adviser rules before handling money or giving advice.'); p.push('· Use licensed partners (banking-as-a-service, brokers) instead of becoming regulated yourself.'); }
    if (data) { s -= 10; p.push('− Sensitive personal data likely: privacy policy, consent, data minimisation.'); }
    if (v.category === 'Experience') { s = 70; p.push('· Respect confidentiality: keep client and employer data out of your own projects.'); }
    if (!fin && !data && v.category !== 'Experience') p.push('+ No obvious regulatory landmines. Basic terms, privacy policy and an LLC when revenue starts.');
    return { s, p, ask: 'Which activity here would need a license, a disclosure, or a contract — and who could you partner with instead?' };
  },
  mentor(c) {
    const p = [], { v, sc, profile, done30 } = c; let s = 60;
    if (sc.passion >= 4) { s += 10; p.push('+ You have real energy for this.'); } else if (sc.passion && sc.passion <= 2) { s -= 12; p.push('− Low energy. Life is short — is this the best use of your 20s?'); }
    if (v.category === 'Experience') { s += 8; p.push('+ Experiences compound: log wins, people and lessons as you go.'); }
    if (profile.goals && norm(profile.goals).split(' ').some(w => w.length > 4 && norm(v.summary + ' ' + v.thesis + ' ' + v.category).includes(w))) { s += 8; p.push('+ Aligned with your long-term goals.'); }
    else if (profile.goals) p.push('? Not obviously connected to your stated long-term goals.');
    else p.push('? Fill in your long-term goals (Memory → Profile) so the board can judge fit.');
    if (done30 >= 3) p.push('+ You\'re building the habit of finishing.');
    return { s, p, ask: 'In three years, what will you be glad you learned from this — even if it fails?' };
  },
};

export function boardReview(vault, v) {
  const c = ctx(vault, v);
  const reviews = ADVISORS.map(a => {
    const r = LENSES[a.id](c);
    const score = clamp(r.s);
    return { advisor: a, score, verdict: verdictOf(score), points: r.p.slice(0, 5), ask: r.ask };
  });
  const relevant = reviews.filter(r => !(v.category === 'Experience' && ['investor', 'cfo', 'growth'].includes(r.advisor.id)));
  const avg = Math.round(relevant.reduce((a, r) => a + r.score, 0) / relevant.length);
  const votes = { 'Back it': 0, 'Fix first': 0, Concerned: 0, Pass: 0 };
  for (const r of relevant) votes[r.verdict]++;
  const consensus = verdictOf(avg);
  const weakest = [...relevant].sort((a, b) => a.score - b.score)[0];
  return { reviews, avg, votes, consensus, weakest };
}

// ---------------- Not worth it ----------------
// Each flag: { id, kind, refId, verdict: Kill|Pause|Drop|Defer|Merge|Close|Fix, title, reason, severity 1-3, ventureId }
const VANITY = /\b(logo|rebrand|brand identity|business cards?|merch|swag|stickers?|perfect|polish|pixel|refactor|rewrite|redesign|office|custom domain|buy domain|more domains|dark mode|animations?|investor deck|pitch deck|press release|font|color palette|mascot)\b/i;

export function notWorthIt(vault) {
  const out = [];
  const add = (f) => { const rec = get(vault, f.refId); if (rec && rec.nwiKeep && rec.nwiKeep === f.kind + ':' + f.verdict) return; out.push({ id: f.kind + ':' + f.refId + ':' + f.verdict, ...f }); };
  const profile = getProfile(vault);
  const ventures = list(vault, 'venture', isActiveVenture);

  // Ventures
  const ranking = focusRanking(vault);
  const building = ventures.filter(v => v.category !== 'Experience' && ['Idea', 'Validating', 'Building', 'Waitlist'].includes(v.status));
  const capacity = profile.hours ? Math.max(1, Math.floor(Number(profile.hours) / 8)) : 3;
  if (building.length > capacity) {
    const ids = new Set(building.map(b => b.id));
    const tail = ranking.filter(r => ids.has(r.venture.id)).slice(capacity);
    for (const r of tail) add({ kind: 'venture', refId: r.venture.id, ventureId: r.venture.id, verdict: 'Pause', severity: 2, title: r.venture.name, reason: `You have ${building.length} things in active build${profile.hours ? ` and ~${profile.hours}h/week` : ''} — realistic capacity is ~${capacity}. This ranks #${ranking.indexOf(r) + 1} for your attention; pausing it frees real time for the leaders.` });
  }
  for (const v of ventures) {
    const h = ventureHealth(vault, v);
    const opp = opportunityScore(v.scores || {});
    if (v.category === 'Experience') continue;
    if (opp !== null && opp < 45 && (v.scores?.effort || 3) >= 4) add({ kind: 'venture', refId: v.id, ventureId: v.id, verdict: 'Kill', severity: 3, title: v.name, reason: `Your own scores say low upside (${opp}/100) and high effort. That combination rarely turns around.` });
    else if (opp !== null && opp < 40) add({ kind: 'venture', refId: v.id, ventureId: v.id, verdict: 'Pause', severity: 2, title: v.name, reason: `Opportunity score ${opp}/100 — weakest in your portfolio. Prove it deserves time or park it.` });
    if (h.idle > h.limit * 3 && h.idle > 21) add({ kind: 'venture', refId: v.id, ventureId: v.id, verdict: 'Pause', severity: 2, title: v.name, reason: `Untouched for ${Math.floor(h.idle)} days. You've already paused it in practice — make it official so it stops weighing on you.` });
    const s = metricSeries(vault, v.id);
    if (s.length >= 5 && daysBetween(s[0].date) >= 35) {
      const tot = m => (m.users || 0) + (m.waitlist || 0);
      const a = tot(s[s.length - 1]), b = tot(s[Math.max(0, s.length - 6)]);
      if (b > 0 && a <= b * 1.03) add({ kind: 'venture', refId: v.id, ventureId: v.id, verdict: 'Fix', severity: 2, title: v.name, reason: `Audience flat for ~6 snapshots (${b} → ${a}). More of the same won't work — change the approach or stop.` });
    }
    if (list(vault, 'assumption', x => x.ventureId === v.id && x.status === 'Invalidated' && x.risk === 'High').length) add({ kind: 'venture', refId: v.id, ventureId: v.id, verdict: 'Fix', severity: 3, title: v.name, reason: 'A high-risk core assumption was invalidated, yet the plan hasn\'t changed. Pivot deliberately or stop.' });
  }

  // Tasks
  const openTasks = list(vault, 'task', t => t.status !== 'done');
  const seen = [];
  for (const t of openTasks) {
    const v = t.ventureId && get(vault, t.ventureId);
    const age = daysSince(t.updatedAt);
    const m = v && latestMetrics(vault, v.id);
    const noTraction = v && v.category !== 'Experience' && (!m || (!m.users && !m.revenue));
    if (VANITY.test(t.title) && noTraction && !t.launch) add({ kind: 'task', refId: t.id, ventureId: t.ventureId, verdict: 'Defer', severity: 2, title: t.title, reason: `Premature: ${v.name} has no users or revenue yet. This feels productive but won't change the outcome — do it after people are using the product.` });
    else if (age > 30 && t.priority !== 'High' && t.status !== 'doing' && !t.due) add({ kind: 'task', refId: t.id, ventureId: t.ventureId, verdict: 'Drop', severity: 1, title: t.title, reason: `Sitting untouched for ${Math.floor(age)} days with no deadline. If it mattered, you'd have done it.` });
    else if (t.due && daysBetween(t.due) > 21) add({ kind: 'task', refId: t.id, ventureId: t.ventureId, verdict: 'Drop', severity: 1, title: t.title, reason: `${daysBetween(t.due)} days overdue. Either it's not important or the deadline was fiction — drop it or recommit with a real date.` });
    if (v && !isActiveVenture(v)) add({ kind: 'task', refId: t.id, ventureId: t.ventureId, verdict: 'Drop', severity: 1, title: t.title, reason: `Belongs to ${v.name}, which is ${v.status.toLowerCase()}. Clear it out.` });
    const dup = seen.find(o => o.ventureId === t.ventureId && similarity(o.title, t.title) > 0.82);
    if (dup) add({ kind: 'task', refId: t.id, ventureId: t.ventureId, verdict: 'Merge', severity: 1, title: t.title, reason: `Near-duplicate of “${dup.title}”.` });
    seen.push(t);
  }

  // Ideas
  for (const i of list(vault, 'idea', x => !['Killed', 'Promoted', 'Parked'].includes(x.stage))) {
    const sc = opportunityScore(i.scores || {});
    if (sc !== null && sc < 45) add({ kind: 'idea', refId: i.id, verdict: 'Kill', severity: 2, title: i.title, reason: `Scored ${sc}/100. Keeping weak ideas alive costs attention.` });
    else if (i.stage === 'Spark' && daysSince(i.updatedAt) > 45) add({ kind: 'idea', refId: i.id, verdict: 'Kill', severity: 1, title: i.title, reason: `A spark for ${Math.floor(daysSince(i.updatedAt))} days with no follow-up. It didn't grab you.` });
    else if (!i.problem && daysSince(i.createdAt) > 14) add({ kind: 'idea', refId: i.id, verdict: 'Fix', severity: 1, title: i.title, reason: 'A solution looking for a problem. Name who hurts and how — or let it go.' });
  }

  // Experiments, campaigns, content, research, goals
  for (const x of list(vault, 'experiment', e => e.status === 'Backlog')) { const ice = (x.impact || 0) * (x.confidence || 0) * (x.ease || 0); if (ice && ice < 18) add({ kind: 'experiment', refId: x.id, ventureId: x.ventureId, verdict: 'Drop', severity: 1, title: x.hypothesis, reason: `ICE ${ice}/125 — you have better bets.` }); }
  for (const x of list(vault, 'experiment', e => e.status === 'Running' && daysSince(e.updatedAt) > 30)) add({ kind: 'experiment', refId: x.id, ventureId: x.ventureId, verdict: 'Close', severity: 1, title: x.hypothesis, reason: 'Running 30+ days. Call it — won, lost or inconclusive — and learn.' });
  for (const c of list(vault, 'campaign', x => x.status === 'Active')) {
    if (c.end && daysBetween(c.end) > 3) add({ kind: 'campaign', refId: c.id, ventureId: c.ventureId, verdict: 'Close', severity: 1, title: c.name, reason: 'End date has passed. Close it and record the results.' });
    else if (!c.kpi && !c.objective) add({ kind: 'campaign', refId: c.id, ventureId: c.ventureId, verdict: 'Fix', severity: 2, title: c.name, reason: 'No KPI or objective — you can\'t tell if it\'s working, so it isn\'t worth running yet.' });
  }
  for (const c of list(vault, 'content', x => x.status === 'Idea' && daysSince(x.createdAt) > 45)) add({ kind: 'content', refId: c.id, ventureId: c.ventureId, verdict: 'Drop', severity: 1, title: c.title, reason: 'Content idea untouched for 45+ days.' });
  for (const r of list(vault, 'research', x => (x.status || 'Inbox') === 'Inbox' && daysSince(x.createdAt) > 60)) add({ kind: 'research', refId: r.id, ventureId: r.ventureId, verdict: 'Drop', severity: 1, title: r.title, reason: 'In your reading inbox for 2+ months. You won\'t read it — archive it guilt-free.' });
  for (const g of list(vault, 'goal', x => !x.week && x.status === 'Active' && x.due && daysBetween(x.due) > 0 && (x.progress || 0) < 50)) add({ kind: 'goal', refId: g.id, ventureId: g.ventureId, verdict: 'Fix', severity: 2, title: g.title, reason: `Deadline passed at ${g.progress || 0}%. Reset it honestly or drop it.` });

  const seenRef = new Set();
  return out.sort((a, b) => b.severity - a.severity).filter(f => { const k = f.kind + f.refId; if (seenRef.has(k)) return false; seenRef.add(k); return true; });
}

export const NWI_ACTION = {
  Kill: { label: 'Kill it', venture: { status: 'Archived', focus: false }, idea: { stage: 'Killed' } },
  Pause: { label: 'Pause', venture: { status: 'Paused', focus: false } },
  Drop: { label: 'Drop', remove: true, research: { status: 'Done', archived: true } },
  Defer: { label: 'Defer to later', task: { priority: 'Low', today: false, deferred: true, due: '' } },
  Merge: { label: 'Delete duplicate', remove: true },
  Close: { label: 'Close it', experiment: { status: 'Inconclusive' }, campaign: { status: 'Done' } },
  Fix: { label: 'Open it' },
};
