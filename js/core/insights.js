// The local "advisor brain": deterministic analysis that runs on every device with
// zero API usage. Claude adds judgement on top via exported briefs and packets.

import { list, get } from './vault.js';
import { daysSince, daysBetween, todayISO, weekKey, shiftWeek, sum, DAY } from './util.js';

const PRIORITY_W = { Critical: 4, High: 3, Medium: 2, Low: 1 };
const NEGLECT_DAYS = { Critical: 4, High: 7, Medium: 14, Low: 30 };
export const ACTIVE_STATUSES = ['Building', 'Waitlist', 'Live', 'Active', 'Validating'];
export const CLOSED_STATUSES = ['Archived', 'Completed', 'Killed', 'Paused'];

export function isActiveVenture(v) { return !CLOSED_STATUSES.includes(v.status); }

export function lastTouch(vault, v) {
  let max = v.updatedAt || v.createdAt || '';
  for (const id in vault.records) {
    const r = vault.records[id];
    if (r.deleted || r.ventureId !== v.id) continue;
    const t = r.type === 'activity' ? r.at : r.updatedAt;
    if (t && t > max) max = t;
  }
  return max;
}

export function metricSeries(vault, ventureId) {
  return list(vault, 'metric', m => m.ventureId === ventureId).sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.createdAt.localeCompare(b.createdAt));
}

export function latestMetrics(vault, ventureId) {
  const s = metricSeries(vault, ventureId);
  if (!s.length) return null;
  const last = s[s.length - 1];
  const cut = new Date(Date.now() - 7 * DAY);
  // value ~7 days ago: last snapshot at or before cut, else the first snapshot
  let prev = null;
  for (const m of s) { if (new Date(m.date) <= cut) prev = m; }
  if (!prev && s.length > 1) prev = s[0];
  const delta = k => (last[k] !== undefined && prev && prev !== last && prev[k] !== undefined) ? last[k] - prev[k] : null;
  return {
    last, prev, series: s,
    users: last.users ?? null, waitlist: last.waitlist ?? null, revenue: last.revenue ?? null, visitors: last.visitors ?? null,
    dUsers: delta('users'), dWaitlist: delta('waitlist'), dRevenue: delta('revenue'),
  };
}

export function ventureHealth(vault, v) {
  const touch = lastTouch(vault, v);
  const idle = daysSince(touch);
  const limit = NEGLECT_DAYS[v.priority] || 14;
  const tasks = list(vault, 'task', t => t.ventureId === v.id);
  const open = tasks.filter(t => t.status !== 'done');
  const overdue = open.filter(t => t.due && daysBetween(t.due) > 0);
  const done14 = tasks.filter(t => t.status === 'done' && daysSince(t.doneAt || t.updatedAt) <= 14).length;
  const m = latestMetrics(vault, v.id);
  let score = 70;
  score -= Math.min(40, Math.max(0, (idle - limit / 2)) * (30 / limit));
  score -= Math.min(20, overdue.length * 6);
  score += Math.min(20, done14 * 4);
  if (m && ((m.dUsers || 0) + (m.dWaitlist || 0)) > 0) score += 10;
  if (m && ((m.dUsers || 0) < 0)) score -= 10;
  if (!open.length && isActiveVenture(v)) score -= 10;
  score = Math.max(0, Math.min(100, Math.round(score)));
  const label = !isActiveVenture(v) ? 'Dormant' : score >= 75 ? 'Thriving' : score >= 55 ? 'Steady' : score >= 35 ? 'Slipping' : 'Neglected';
  return { score, label, idle, touch, open: open.length, overdue: overdue.length, done14, neglected: isActiveVenture(v) && idle > limit, limit };
}

export function nextTask(vault, ventureId) {
  const pr = { High: 0, Critical: 0, Medium: 1, Low: 2 };
  return list(vault, 'task', t => t.ventureId === ventureId && t.status !== 'done')
    .sort((a, b) => (b.status === 'doing') - (a.status === 'doing') || (pr[a.priority] ?? 1) - (pr[b.priority] ?? 1) || (a.due || '9999').localeCompare(b.due || '9999'))[0] || null;
}

// Ranked focus recommendations with human-readable reasons.
export function focusRanking(vault) {
  const out = [];
  for (const v of list(vault, 'venture', isActiveVenture)) {
    const h = ventureHealth(vault, v);
    const pw = PRIORITY_W[v.priority] || 2;
    const reasons = [];
    let s = pw * 10;
    if (v.focus) { s += 15; reasons.push('Pinned as a focus venture'); }
    if (h.overdue) { s += 8 * h.overdue; reasons.push(`${h.overdue} overdue task${h.overdue > 1 ? 's' : ''}`); }
    if (h.neglected) { s += 10; reasons.push(`Untouched for ${Math.floor(h.idle)} days`); }
    const ms = list(vault, 'milestone', m => m.ventureId === v.id && m.status !== 'Done' && m.date);
    const soon = ms.filter(m => { const d = -daysBetween(m.date); return d >= 0 && d <= 10; });
    if (soon.length) { s += 12; reasons.push(`Milestone “${soon[0].title}” in ${-daysBetween(soon[0].date)}d`); }
    const m = latestMetrics(vault, v.id);
    if (m && m.dWaitlist > 0 && v.status === 'Waitlist') { s += 5; reasons.push(`Waitlist +${m.dWaitlist} this week — momentum`); }
    if (h.done14 >= 3) reasons.push(`Strong momentum (${h.done14} tasks done in 14d)`);
    if (!reasons.length) reasons.push(`${v.priority || 'Medium'} priority`);
    out.push({ venture: v, score: s, reasons, health: h, next: nextTask(vault, v.id) });
  }
  return out.sort((a, b) => b.score - a.score);
}

// Rule-based observations. Each: { level: 'alert'|'warn'|'info'|'good', title, detail, ventureId?, action? }
export function observations(vault) {
  const obs = [];
  const ventures = list(vault, 'venture');
  const active = ventures.filter(isActiveVenture);
  const building = active.filter(v => ['Building', 'Validating'].includes(v.status));
  if (building.length >= 4) obs.push({ level: 'warn', title: `${building.length} ventures in active build`, detail: 'Spreading build energy across this many projects usually slows all of them. Consider pausing one or setting a clear rotation.' });

  for (const v of active) {
    const h = ventureHealth(vault, v);
    if (h.neglected) obs.push({ level: (v.priority === 'High' || v.priority === 'Critical') ? 'alert' : 'warn', title: `${v.name} is going quiet`, detail: `No activity for ${Math.floor(h.idle)} days (your ${v.priority || 'Medium'}-priority threshold is ${h.limit}). Decide: re-engage, pause, or lower its priority.`, ventureId: v.id });
    if (h.overdue) obs.push({ level: 'alert', title: `${h.overdue} overdue in ${v.name}`, detail: 'Reschedule honestly or cut scope — stale deadlines erode trust in your own plan.', ventureId: v.id });
    const tasks = list(vault, 'task', t => t.ventureId === v.id && t.status !== 'done');
    if (!tasks.length) obs.push({ level: 'info', title: `${v.name} has no next action`, detail: 'Every active venture should have one concrete next step.', ventureId: v.id, action: 'addTask' });
    if (!list(vault, 'goal', g => g.ventureId === v.id && g.status !== 'Done' && !g.week).length && ['Building', 'Live', 'Waitlist'].includes(v.status))
      obs.push({ level: 'info', title: `No outcome goal for ${v.name}`, detail: 'Define what success looks like this quarter (e.g. “500 waitlist signups by Feb 1”).', ventureId: v.id });
    const risky = list(vault, 'assumption', a => a.ventureId === v.id && a.risk === 'High' && a.status === 'Untested');
    if (risky.length) obs.push({ level: 'warn', title: `${risky.length} high-risk assumption${risky.length > 1 ? 's' : ''} untested · ${v.name}`, detail: `Start with: “${risky[0].statement}”`, ventureId: v.id });
    if ((v.status === 'Live' || v.status === 'Waitlist') && !list(vault, 'metric', m => m.ventureId === v.id && daysSince(m.createdAt) < 14).length)
      obs.push({ level: 'info', title: `Log fresh numbers for ${v.name}`, detail: 'No metrics in the last 14 days. Momentum you can’t see is momentum you can’t manage.', ventureId: v.id });
    if (!v.oneLiner && ['Waitlist', 'Live', 'Building'].includes(v.status)) obs.push({ level: 'info', title: `Sharpen ${v.name}'s positioning`, detail: 'No one-liner yet. Marketing → Positioning.', ventureId: v.id });
    const m = latestMetrics(vault, v.id);
    if (m && m.dUsers !== null && m.dUsers < 0) obs.push({ level: 'warn', title: `${v.name} users declined ${m.dUsers}`, detail: 'Check churn and activation before pushing acquisition.', ventureId: v.id });
    if (m && m.dWaitlist > 0 && v.status === 'Waitlist' && !list(vault, 'milestone', x => x.ventureId === v.id && /launch/i.test(x.title)).length)
      obs.push({ level: 'good', title: `${v.name} waitlist is growing`, detail: 'Demand is showing up but there is no launch milestone. Put a date on it.', ventureId: v.id });
    const revisit = list(vault, 'decision', d => d.ventureId === v.id && d.revisitOn && daysBetween(d.revisitOn) >= 0 && d.status !== 'Reversed' && !d.outcome);
    for (const d of revisit) obs.push({ level: 'info', title: `Revisit decision: ${d.title}`, detail: `You planned to re-evaluate this on ${d.revisitOn}. Record the outcome.`, ventureId: v.id });
  }

  const wk = weekKey();
  if (!list(vault, 'goal', g => g.week === wk).length) obs.push({ level: 'info', title: 'Set this week’s goals', detail: 'Three outcomes for the week keeps the portfolio honest.', action: 'weekly' });
  const lastWk = shiftWeek(wk, -1);
  if (new Date().getDay() !== 1 && !list(vault, 'review', r => r.week === lastWk || r.week === wk).length && ventures.length)
    obs.push({ level: 'info', title: 'Weekly review pending', detail: 'Ten minutes: wins, misses, lessons, next focus.', action: 'review' });
  const staleSparks = list(vault, 'idea', i => i.stage === 'Spark' && daysSince(i.createdAt) > 30);
  if (staleSparks.length >= 3) obs.push({ level: 'info', title: `${staleSparks.length} ideas parked as sparks for 30+ days`, detail: 'Promote one to exploring, or kill the rest. Idea debt is real.' });
  const follow = list(vault, 'person', p => p.nextFollowUp && daysBetween(p.nextFollowUp) >= 0);
  if (follow.length) obs.push({ level: 'warn', title: `${follow.length} follow-up${follow.length > 1 ? 's' : ''} due`, detail: follow.slice(0, 3).map(p => p.name).join(', ') });
  const inbox = list(vault, 'inbox', i => i.status !== 'done');
  if (inbox.length) obs.push({ level: 'info', title: `${inbox.length} item${inbox.length > 1 ? 's' : ''} in your inbox`, detail: 'Triage captured thoughts into ventures.', action: 'inbox' });
  const order = { alert: 0, warn: 1, good: 2, info: 3 };
  return obs.sort((a, b) => order[a.level] - order[b.level]);
}

// Stage-aware questions that challenge assumptions. Picks those most relevant to gaps.
const QUESTION_BANK = {
  any: [
    'If you could only work on this for 5 more hours, what would you do with them?',
    'What would have to be true for this to be a clear failure 12 months from now?',
    'Who is the one person whose reaction would tell you the most right now?',
    'What are you avoiding on this project, and why?',
    'If a well-funded competitor launched this tomorrow, what would still be yours?',
    'Which of your current tasks would you skip if you were 2x more ambitious?',
  ],
  Exploration: [
    'Can you name 10 specific people with this problem? Have you talked to 3?',
    'What is the most expensive workaround people use today?',
    'Why hasn’t this been solved already — what changed that makes it possible now?',
    'Is this a vitamin or a painkiller for the people you named?',
  ],
  Validation: [
    'What evidence would make you kill this idea? Have you looked for it?',
    'Has anyone offered to pay, pre-order, or commit time? If not, what would it take?',
    'Are your interviewees describing past behavior or hypothetical intent?',
    'What is the smallest test that could invalidate your riskiest assumption this week?',
  ],
  Build: [
    'What can you cut from v1 and still deliver the core promise?',
    'Who are your first 10 users by name, and when do they get access?',
    'What are you building that no user has asked for?',
    'How will you know in week one whether the product works?',
  ],
  Launch: [
    'Where exactly do your first 100 users come from — one channel, specifically?',
    'What does activation mean for this product, as a measurable event?',
    'What will you do the day after launch if nobody shows up?',
  ],
  Growth: [
    'Which acquisition channel has the best payback, and are you doubling down on it?',
    'What is retention at week 4? Is growth hiding a leaky bucket?',
    'What would 10x the current growth rate require — and is any of it feasible?',
  ],
  Scale: [
    'What breaks first at 10x the current volume — systems, support, or you?',
    'What should you stop doing personally so the venture can keep scaling?',
  ],
  Experience: [
    'What three accomplishments from this would you put on a resume today?',
    'Who here should you keep in touch with, and what value can you offer them?',
    'What skill are you building here that transfers to your own ventures?',
  ],
};

export function challengeQuestions(vault, v, n = 4) {
  const bank = [...(QUESTION_BANK[v.category === 'Experience' ? 'Experience' : v.stage] || []), ...QUESTION_BANK.any];
  const gaps = [];
  if (!list(vault, 'assumption', a => a.ventureId === v.id).length) gaps.push('You haven’t written down any assumptions. What are the three beliefs this venture depends on?');
  if (!v.oneLiner) gaps.push('Describe this venture in one sentence a stranger would understand. Can you?');
  if (!list(vault, 'decision', d => d.ventureId === v.id).length) gaps.push('What is the biggest decision you’ve already made here — and what did you rule out?');
  if (!v.pricing && ['Business', 'Software', 'Website'].includes(v.category) && v.stage !== 'Exploration') gaps.push('How will this make money, and what would someone pay on day one?');
  const seed = Number(todayISO().replace(/-/g, '')) + v.name.length;
  const rotated = bank.map((q, i) => ({ q, k: (i * 7919 + seed) % 97 })).sort((a, b) => a.k - b.k).map(x => x.q);
  return [...gaps, ...rotated].slice(0, n);
}

// Opportunity scoring. Criteria each 1-5. Effort is inverted.
export const CRITERIA = [
  { key: 'market', label: 'Market size', hint: 'How big is the prize?' },
  { key: 'pain', label: 'Problem pain', hint: 'How badly do people need this?' },
  { key: 'edge', label: 'Your edge', hint: 'Unfair advantage: skills, access, insight' },
  { key: 'passion', label: 'Energy', hint: 'Would you work on this for years?' },
  { key: 'revenue', label: 'Revenue path', hint: 'Clarity of monetisation' },
  { key: 'speed', label: 'Speed to signal', hint: 'How fast can you learn if it works?' },
  { key: 'effort', label: 'Effort (low = good)', hint: 'Cost in time and money', inverse: true },
];

export function opportunityScore(scores = {}, weights = {}) {
  let tot = 0, wsum = 0;
  for (const c of CRITERIA) {
    const raw = Number(scores[c.key]);
    if (!raw) continue;
    const val = c.inverse ? 6 - raw : raw;
    const w = Number(weights[c.key] ?? 1);
    tot += val * w; wsum += 5 * w;
  }
  return wsum ? Math.round((tot / wsum) * 100) : null;
}

export function weekStats(vault, wk = weekKey()) {
  const goals = list(vault, 'goal', g => g.week === wk);
  const done = goals.filter(g => g.status === 'Done' || g.progress >= 100).length;
  const tasksDone = list(vault, 'task', t => t.status === 'done' && t.doneAt && weekKey(new Date(t.doneAt)) === wk).length;
  return { goals, done, tasksDone };
}

export function portfolioTotals(vault) {
  const vs = list(vault, 'venture', isActiveVenture);
  const ms = vs.map(v => latestMetrics(vault, v.id)).filter(Boolean);
  return {
    ventures: vs.length,
    live: vs.filter(v => v.status === 'Live').length,
    users: sum(ms, m => m.users), waitlist: sum(ms, m => m.waitlist), revenue: sum(ms, m => m.revenue),
    dUsers: sum(ms, m => m.dUsers), dWaitlist: sum(ms, m => m.dWaitlist),
  };
}

export { get };
