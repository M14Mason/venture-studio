// A fictional sample studio for exploring features. Every record carries demo:true
// so Settings → Remove demo data deletes exactly these.
import { createVault, put, logActivity } from './core/vault.js';
import { toLocalDate, weekKey, DAY, nowISO } from './core/util.js';

export function demoVault() {
  const v = createVault();
  const d = n => toLocalDate(new Date(Date.now() + n * DAY));
  const P = (type, data) => put(v, type, { ...data, demo: true });

  const ledger = P('venture', { name: 'Northwind Ledger', category: 'Fintech', status: 'Waitlist', stage: 'Validation', priority: 'High', url: 'northwindledger.app', color: '#93b4ff', focus: true,
    summary: 'Automated cash-flow forecasting for freelancers who get paid irregularly.', thesis: 'Freelancers are 36% of the workforce and still budget in spreadsheets.', oneLiner: 'Know your next three months of cash — even when clients pay late.', icp: 'Independent designers and developers earning $60–200k with 3+ clients', pricing: '$12/mo, founding members $8/mo for life',
    scores: { market: 4, pain: 4, edge: 3, passion: 5, revenue: 4, speed: 3, effort: 3 } });
  const pocket = P('venture', { name: 'Pocket Atelier', category: 'Business', status: 'Live', stage: 'Growth', priority: 'Medium', url: 'pocketatelier.shop', color: '#d6b98a',
    summary: 'Small-batch leather goods sold direct to consumer.', oneLiner: 'Quiet luxury you can carry every day.', scores: { market: 3, pain: 2, edge: 3, passion: 4, revenue: 4, speed: 4, effort: 3 } });
  const relay = P('venture', { name: 'Relay CLI', category: 'Software', status: 'Building', stage: 'Build', priority: 'Medium', url: 'github.com/relay-cli', color: '#74d3a8',
    summary: 'A developer tool that turns runbooks into executable checklists.', scores: { market: 3, pain: 3, edge: 4, passion: 3, revenue: 2, speed: 4, effort: 2 } });
  const intern = P('venture', { name: 'Harbor Capital Internship', category: 'Experience', status: 'Active', stage: 'Build', priority: 'High', color: '#c39bff',
    summary: 'Summer analyst internship in a wealth management firm — client reporting and portfolio analytics.' });

  const series = (vid, base, growth, keys) => { for (let w = 9; w >= 0; w--) { const k = 9 - w; const vals = {}; for (const key of keys) vals[key] = Math.round(base[key] * Math.pow(1 + growth[key], k) + (k % 3) * 3); P('metric', { ventureId: vid, date: d(-w * 7), ...vals }); } };
  series(ledger.id, { waitlist: 60, visitors: 900 }, { waitlist: 0.17, visitors: 0.09 }, ['waitlist', 'visitors']);
  series(pocket.id, { users: 140, revenue: 1800, visitors: 2400 }, { users: 0.08, revenue: 0.06, visitors: 0.05 }, ['users', 'revenue', 'visitors']);
  series(relay.id, { users: 12, waitlist: 40 }, { users: 0.22, waitlist: 0.1 }, ['users', 'waitlist']);

  const T = (vid, title, extra = {}) => P('task', { ventureId: vid, title, status: 'todo', priority: 'Medium', ...extra });
  T(ledger.id, 'Interview 5 freelancers about invoicing pain', { priority: 'High', due: d(2), today: true });
  T(ledger.id, 'Ship landing page v2 with pricing', { status: 'doing', due: d(4) });
  T(ledger.id, 'Connect Plaid sandbox for bank sync', { due: d(10) });
  T(ledger.id, 'Write the founding-member offer email', { status: 'done', doneAt: nowISO() });
  T(pocket.id, 'Reorder full-grain hides for Q1', { priority: 'High', due: d(-2) });
  T(pocket.id, 'Photograph the new card holder', { due: d(5) });
  T(relay.id, 'Implement `relay run --dry`', { status: 'doing' });
  T(intern.id, 'Draft Q4 client performance summary template', { priority: 'High', due: d(1), today: true });
  T(intern.id, 'Coffee chat with the portfolio analytics lead', { due: d(6) });

  P('milestone', { ventureId: ledger.id, title: 'Private beta (20 users)', date: d(18), status: 'In progress' });
  P('milestone', { ventureId: ledger.id, title: 'Public launch', date: d(52), status: 'Planned' });
  P('milestone', { ventureId: ledger.id, title: 'Waitlist page live', date: d(-40), status: 'Done' });
  P('milestone', { ventureId: relay.id, title: 'v0.1 on npm', date: d(9), status: 'Planned' });
  P('goal', { ventureId: ledger.id, title: '500 waitlist signups', target: 'Waitlist count', due: d(45), progress: 58, status: 'Active' });
  P('goal', { title: 'Finish 5 customer interviews', week: weekKey(), ventureId: ledger.id, status: 'Active', progress: 40 });
  P('goal', { title: 'Publish two build-in-public posts', week: weekKey(), status: 'Done', progress: 100 });

  P('decision', { ventureId: ledger.id, title: 'Focus on freelancers, not small agencies', rationale: 'Agencies already use accounting tools with forecasting; freelancers have nothing between spreadsheets and full accounting suites.', alternatives: 'Agencies; gig workers broadly', confidence: 'Medium', date: d(-20), revisitOn: d(40), status: 'Active' });
  P('decision', { ventureId: pocket.id, title: 'Pause wholesale; DTC only', rationale: 'Wholesale margins were 22% vs 61% direct.', confidence: 'High', date: d(-55), status: 'Active' });
  P('assumption', { ventureId: ledger.id, statement: 'Freelancers will connect their bank account to a new app', risk: 'High', status: 'Untested', test: 'Fake-door the bank connect step on the landing page; measure clickthrough.' });
  P('assumption', { ventureId: ledger.id, statement: 'Late client payments are the #1 cash-flow stressor', risk: 'Medium', status: 'Validated', evidence: '7 of 9 interviews named it first.' });
  P('note', { ventureId: ledger.id, title: 'Interview synthesis — round 1', body: '- Most track income in a spreadsheet updated **monthly**\n- Biggest fear: a 60-day dry spell\n- Willing to pay if it saves the end-of-month panic', pinned: true });
  P('note', { ventureId: intern.id, title: 'What I’m learning', body: 'Client reporting is 70% manual reconciliation. Possible venture idea?' });

  P('idea', { title: 'Client-report automation for RIAs', problem: 'Advisors spend days each quarter assembling performance reports by hand.', audience: 'Independent RIAs with 50–300 clients', stage: 'Exploring', scores: { market: 4, pain: 4, edge: 5, passion: 4, revenue: 4, speed: 3, effort: 3 } });
  P('idea', { title: 'Campus sublet marketplace', problem: 'Students lose deposits when they leave for internships.', stage: 'Spark' });
  P('problem', { text: 'Reconciling custodian exports into the reporting template takes hours every week', who: 'Wealth management analysts', where: 'internship', severity: 4, frequency: 5, wtp: 4 });
  P('research', { title: 'The freelance economy in 2026', topic: 'Economics', kind: 'Report', status: 'Done', summary: 'Independent workers keep growing; income volatility remains the top financial stressor.', takeaways: 'Income volatility is the core pain\nTools fragment across invoicing, banking and tax', ventureId: ledger.id });
  P('research', { title: 'Thesis: vertical AI for wealth managers', topic: 'Investment', kind: 'Thesis', status: 'Reading', conviction: 'High', summary: 'Wealth management back-office work is repetitive, regulated and data-rich — ideal for vertical AI tooling sold to RIAs.' });
  P('memory', { title: 'Prefers blunt, numbers-first feedback', category: 'Preference', pinned: true });
  P('memory', { title: 'Best deep-work window is 7–10am', category: 'Context' });
  P('person', { name: 'Dana Whitfield', role: 'Portfolio analytics lead', org: 'Harbor Capital', ventureId: intern.id, nextFollowUp: d(3) });
  const camp = P('campaign', { ventureId: ledger.id, name: 'Founding member push', channel: 'X', objective: '300 waitlist signups before beta', status: 'Active', start: d(-10), end: d(20), kpi: 'Waitlist signups' });
  P('content', { ventureId: ledger.id, campaignId: camp.id, title: 'Why I’m building a cash-flow app for freelancers', channel: 'X', status: 'Published', date: d(-6) });
  P('content', { ventureId: ledger.id, campaignId: camp.id, title: 'The 60-day dry spell problem (thread)', channel: 'X', status: 'Scheduled', date: d(2) });
  P('content', { ventureId: ledger.id, campaignId: camp.id, title: 'Founder story for LinkedIn', channel: 'LinkedIn', status: 'Drafting', date: d(5) });
  P('content', { ventureId: pocket.id, title: 'Behind the stitching reel', channel: 'Instagram', status: 'Idea' });
  P('experiment', { ventureId: ledger.id, hypothesis: 'If we offer founding-member pricing, waitlist conversion rises 25% because urgency + identity.', channel: 'Email', metric: 'Visitor → waitlist %', impact: 4, confidence: 3, ease: 5, status: 'Running' });
  P('experiment', { ventureId: pocket.id, hypothesis: 'If we add gift wrapping, AOV increases 10%.', channel: 'Other', impact: 3, confidence: 3, ease: 4, status: 'Backlog' });
  for (const [t, vid] of [['Waitlist crossed 250', ledger.id], ['Shipped landing page v1', ledger.id], ['Monthly revenue record', pocket.id]]) { const a = logActivity(v, t, { ventureId: vid, kind: 'milestone' }); a.demo = true; }
  return v;
}
