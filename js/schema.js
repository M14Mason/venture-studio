// Field schemas for every record type + a generic editor.
import { store } from './store.js';
import { formModal, toast } from './ui.js';
import { todayISO, nowISO, weekKey } from './core/util.js';
import * as V from './core/vault.js';

export const VENTURE_STATUS = ['Idea', 'Validating', 'Building', 'Waitlist', 'Live', 'Active', 'Paused', 'Completed', 'Archived', 'Killed'];
export const STAGES = ['Exploration', 'Validation', 'Build', 'Launch', 'Growth', 'Scale'];
export const CATEGORIES = ['Fintech', 'Software', 'Business', 'Website', 'Experience', 'Research', 'Creative'];
export const PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
export const TASK_PRI = ['High', 'Medium', 'Low'];
export const TOPICS = ['Business', 'Finance', 'Economics', 'Technology', 'Investment', 'Industry', 'Other'];
export const RESEARCH_KINDS = ['Article', 'Report', 'Paper', 'Thesis', 'Note', 'Dataset', 'Video', 'Book'];
export const RESEARCH_STATUS = ['Inbox', 'Reading', 'Done'];
export const IDEA_STAGES = ['Spark', 'Exploring', 'Validating', 'Parked', 'Killed', 'Promoted'];
export const MEMORY_CATS = ['Profile', 'Preference', 'Principle', 'Context', 'Lesson', 'Fact'];
export const CHANNELS = ['X', 'LinkedIn', 'Threads', 'Bluesky', 'Instagram', 'TikTok', 'YouTube', 'Email', 'Blog', 'Reddit', 'Product Hunt', 'Hacker News', 'Community', 'Paid', 'SEO', 'Partnerships', 'Other'];
export const CONTENT_STATUS = ['Idea', 'Drafting', 'Scheduled', 'Published'];
export const CAMPAIGN_STATUS = ['Planned', 'Active', 'Done'];
export const EXP_STATUS = ['Backlog', 'Running', 'Won', 'Lost', 'Inconclusive'];
export const MILESTONE_STATUS = ['Planned', 'In progress', 'Done', 'Missed'];
export const ASSUMPTION_STATUS = ['Untested', 'Testing', 'Validated', 'Invalidated'];

const ventureF = { key: 'ventureId', label: 'Venture', kind: 'venture' };

export const SCHEMAS = {
  venture: [
    { key: 'name', label: 'Name', required: true, placeholder: 'e.g. Acme' },
    { key: 'category', label: 'Type', kind: 'select', options: CATEGORIES, default: 'Business' },
    { key: 'status', label: 'Status', kind: 'select', options: VENTURE_STATUS, default: 'Idea' },
    { key: 'stage', label: 'Stage', kind: 'select', options: STAGES, default: 'Exploration' },
    { key: 'priority', label: 'Priority', kind: 'select', options: PRIORITIES, default: 'Medium' },
    { key: 'url', label: 'Website / domain', placeholder: 'meridian.app' },
    { key: 'repo', label: 'GitHub repo', placeholder: 'owner/repo' },
    { key: 'summary', label: 'What is it?', kind: 'textarea', rows: 3, placeholder: 'One paragraph a smart friend would understand.' },
    { key: 'thesis', label: 'Why it matters to you', kind: 'textarea', rows: 2, placeholder: 'Your conviction, edge, and why now.' },
    { key: 'startDate', label: 'Started', kind: 'date' },
    { key: 'tags', label: 'Tags', kind: 'tags' },
    { key: 'color', label: 'Color', kind: 'color', full: true },
    { key: 'focus', label: 'Focus', kind: 'check', text: 'Pin as a current focus venture' },
    { key: 'metricsUrl', label: 'Metrics endpoint (optional)', kind: 'url', full: true, hint: 'A URL returning JSON like {"users":256,"waitlist":268} — fetched hourly when the app is open.' },
  ],
  task: [
    { key: 'title', label: 'Task', required: true, full: true },
    ventureF,
    { key: 'priority', label: 'Priority', kind: 'select', options: TASK_PRI, default: 'Medium' },
    { key: 'due', label: 'Due', kind: 'date' },
    { key: 'status', label: 'Status', kind: 'select', options: [['todo', 'To do'], ['doing', 'In progress'], ['done', 'Done']], default: 'todo' },
    { key: 'notes', label: 'Notes', kind: 'textarea', rows: 3 },
    { key: 'today', label: '', kind: 'check', text: 'Add to Today' },
  ],
  milestone: [
    { key: 'title', label: 'Milestone', required: true, full: true },
    ventureF,
    { key: 'date', label: 'Target date', kind: 'date' },
    { key: 'status', label: 'Status', kind: 'select', options: MILESTONE_STATUS },
    { key: 'description', label: 'Definition of done', kind: 'textarea', rows: 3 },
  ],
  goal: [
    { key: 'title', label: 'Goal', required: true, full: true, placeholder: 'e.g. 500 waitlist signups' },
    ventureF,
    { key: 'target', label: 'Measure', placeholder: 'How you’ll know' },
    { key: 'due', label: 'By', kind: 'date' },
    { key: 'progress', label: 'Progress %', kind: 'number' },
    { key: 'status', label: 'Status', kind: 'select', options: ['Active', 'Done', 'Dropped'] },
  ],
  note: [
    { key: 'title', label: 'Title', required: true, full: true },
    ventureF,
    { key: 'tags', label: 'Tags', kind: 'tags' },
    { key: 'body', label: 'Note', kind: 'textarea', rows: 10, placeholder: 'Markdown supported: **bold**, - lists, `code`, links' },
    { key: 'pinned', label: '', kind: 'check', text: 'Pin to top' },
  ],
  decision: [
    { key: 'title', label: 'Decision', required: true, full: true, placeholder: 'What did you decide?' },
    ventureF,
    { key: 'date', label: 'Date', kind: 'date' },
    { key: 'rationale', label: 'Why', kind: 'textarea', rows: 3 },
    { key: 'alternatives', label: 'Alternatives considered', kind: 'textarea', rows: 2 },
    { key: 'confidence', label: 'Confidence', kind: 'select', options: ['Low', 'Medium', 'High'], default: 'Medium' },
    { key: 'revisitOn', label: 'Revisit on', kind: 'date' },
    { key: 'status', label: 'Status', kind: 'select', options: ['Active', 'Reversed', 'Superseded'] },
    { key: 'outcome', label: 'Outcome (fill in later)', kind: 'textarea', rows: 2 },
  ],
  assumption: [
    { key: 'statement', label: 'We believe that…', required: true, full: true, kind: 'textarea', rows: 2 },
    ventureF,
    { key: 'risk', label: 'Risk if wrong', kind: 'select', options: ['High', 'Medium', 'Low'] },
    { key: 'status', label: 'Status', kind: 'select', options: ASSUMPTION_STATUS },
    { key: 'test', label: 'How to test it', kind: 'textarea', rows: 2 },
    { key: 'evidence', label: 'Evidence so far', kind: 'textarea', rows: 2 },
  ],
  metric: [
    ventureF,
    { key: 'date', label: 'Date', kind: 'date' },
    { key: 'users', label: 'Users', kind: 'number' },
    { key: 'waitlist', label: 'Waitlist', kind: 'number' },
    { key: 'revenue', label: 'Revenue (MRR $)', kind: 'number' },
    { key: 'visitors', label: 'Visitors (week)', kind: 'number' },
    { key: 'note', label: 'Note', full: true },
  ],
  idea: [
    { key: 'title', label: 'Idea', required: true, full: true },
    { key: 'problem', label: 'Problem', kind: 'textarea', rows: 2, placeholder: 'Who hurts, and how?' },
    { key: 'audience', label: 'Audience' },
    { key: 'stage', label: 'Stage', kind: 'select', options: IDEA_STAGES },
    { key: 'solution', label: 'Solution sketch', kind: 'textarea', rows: 2 },
    { key: 'whyNow', label: 'Why now?', kind: 'textarea', rows: 2 },
    { key: 'notes', label: 'Notes', kind: 'textarea', rows: 3 },
    { key: 'tags', label: 'Tags', kind: 'tags' },
  ],
  problem: [
    { key: 'text', label: 'The problem', required: true, full: true, kind: 'textarea', rows: 2, placeholder: 'What annoyed, slowed, or cost someone?' },
    { key: 'who', label: 'Who has it' },
    { key: 'where', label: 'Where you saw it', placeholder: 'internship, class, a friend…' },
    { key: 'severity', label: 'Severity', kind: 'rating' },
    { key: 'frequency', label: 'Frequency', kind: 'rating' },
    { key: 'wtp', label: 'Willingness to pay', kind: 'rating' },
    { key: 'notes', label: 'Notes', kind: 'textarea', rows: 2 },
  ],
  research: [
    { key: 'title', label: 'Title', required: true, full: true },
    { key: 'topic', label: 'Topic', kind: 'select', options: TOPICS },
    { key: 'kind', label: 'Kind', kind: 'select', options: RESEARCH_KINDS },
    { key: 'url', label: 'Link', kind: 'url', full: true },
    { key: 'summary', label: 'Summary', kind: 'textarea', rows: 4 },
    { key: 'takeaways', label: 'Key takeaways', kind: 'textarea', rows: 3, placeholder: 'One per line' },
    { key: 'status', label: 'Status', kind: 'select', options: RESEARCH_STATUS },
    { key: 'conviction', label: 'Conviction (theses)', kind: 'select', options: ['', 'Low', 'Medium', 'High'] },
    ventureF,
    { key: 'tags', label: 'Tags', kind: 'tags' },
  ],
  memory: [
    { key: 'title', label: 'What should the studio remember?', required: true, full: true },
    { key: 'body', label: 'Details', kind: 'textarea', rows: 4 },
    { key: 'category', label: 'Category', kind: 'select', options: MEMORY_CATS },
    ventureF,
    { key: 'pinned', label: '', kind: 'check', text: 'Pinned (always included in briefs)' },
  ],
  person: [
    { key: 'name', label: 'Name', required: true },
    { key: 'role', label: 'Role' },
    { key: 'org', label: 'Organization' },
    ventureF,
    { key: 'email', label: 'Email / handle' },
    { key: 'lastContact', label: 'Last contact', kind: 'date' },
    { key: 'nextFollowUp', label: 'Next follow-up', kind: 'date' },
    { key: 'notes', label: 'Notes', kind: 'textarea', rows: 3 },
  ],
  campaign: [
    { key: 'name', label: 'Campaign', required: true, full: true },
    ventureF,
    { key: 'channel', label: 'Primary channel', kind: 'select', options: CHANNELS },
    { key: 'objective', label: 'Objective', full: true, placeholder: 'e.g. 300 waitlist signups before launch' },
    { key: 'status', label: 'Status', kind: 'select', options: CAMPAIGN_STATUS },
    { key: 'kpi', label: 'KPI' },
    { key: 'start', label: 'Start', kind: 'date' },
    { key: 'end', label: 'End', kind: 'date' },
    { key: 'budget', label: 'Budget ($)', kind: 'number' },
    { key: 'results', label: 'Results & learnings', kind: 'textarea', rows: 3 },
  ],
  content: [
    { key: 'title', label: 'Post / piece', required: true, full: true },
    ventureF,
    { key: 'channel', label: 'Channel', kind: 'select', options: CHANNELS },
    { key: 'status', label: 'Status', kind: 'select', options: CONTENT_STATUS },
    { key: 'date', label: 'Publish date', kind: 'date' },
    { key: 'campaignId', label: 'Campaign', kind: 'select', options: [] },
    { key: 'body', label: 'Draft', kind: 'textarea', rows: 6 },
    { key: 'link', label: 'Published link', kind: 'url' },
    { key: 'results', label: 'Results', placeholder: 'views, clicks, signups' },
  ],
  experiment: [
    { key: 'hypothesis', label: 'If we… then… because…', required: true, full: true, kind: 'textarea', rows: 2 },
    ventureF,
    { key: 'channel', label: 'Channel', kind: 'select', options: CHANNELS },
    { key: 'metric', label: 'Success metric' },
    { key: 'status', label: 'Status', kind: 'select', options: EXP_STATUS },
    { key: 'impact', label: 'Impact', kind: 'rating' },
    { key: 'confidence', label: 'Confidence', kind: 'rating' },
    { key: 'ease', label: 'Ease', kind: 'rating' },
    { key: 'result', label: 'Result', kind: 'textarea', rows: 2 },
  ],
};

const LABEL = { venture: 'Venture', task: 'Task', milestone: 'Milestone', goal: 'Goal', note: 'Note', decision: 'Decision', assumption: 'Assumption', metric: 'Metrics snapshot', idea: 'Idea', problem: 'Problem', research: 'Research', memory: 'Memory', person: 'Person', campaign: 'Campaign', content: 'Content', experiment: 'Experiment' };
export const typeLabel = t => LABEL[t] || t;

const DEFAULTS = {
  task: { status: 'todo', priority: 'Medium' },
  milestone: { status: 'Planned' },
  goal: { status: 'Active', progress: 0 },
  decision: () => ({ date: todayISO(), confidence: 'Medium', status: 'Active' }),
  assumption: { risk: 'Medium', status: 'Untested' },
  metric: () => ({ date: todayISO() }),
  idea: { stage: 'Spark' },
  problem: { severity: 3, frequency: 3, wtp: 3 },
  research: { topic: 'Business', kind: 'Article', status: 'Inbox' },
  memory: { category: 'Context' },
  campaign: { status: 'Planned', channel: 'X' },
  content: { status: 'Idea', channel: 'X' },
  experiment: { status: 'Backlog', impact: 3, confidence: 3, ease: 3 },
  venture: { status: 'Idea', stage: 'Exploration', priority: 'Medium', category: 'Business' },
};

const LOGGED = { venture: 'Venture created', note: 'Note', decision: 'Decision', milestone: 'Milestone added', research: 'Research saved', idea: 'Idea captured', assumption: 'Assumption added', campaign: 'Campaign planned', experiment: 'Experiment added' };

// Open an editor for a new or existing record.
export function edit(type, rec = null, preset = {}) {
  let fields = SCHEMAS[type];
  if (type === 'content') {
    const camps = store.all('campaign');
    fields = fields.map(f => f.key === 'campaignId' ? { ...f, options: [['', '— None —'], ...camps.map(c => [c.id, c.name])] } : f);
  }
  const d = typeof DEFAULTS[type] === 'function' ? DEFAULTS[type]() : (DEFAULTS[type] || {});
  const data = rec ? { ...rec } : { ...d, ...preset };
  if (type === 'research' && Array.isArray(data.takeaways)) data.takeaways = data.takeaways.join('\n');
  return formModal({
    title: rec ? `Edit ${typeLabel(type).toLowerCase()}` : `New ${typeLabel(type).toLowerCase()}`,
    fields, data, ctx: { ventures: store.ventures() },
    wide: type === 'note',
    onSave: vals => {
      for (const k of Object.keys(vals)) if (vals[k] === undefined) delete vals[k];
      if (rec) {
        const before = rec;
        store.mutate(v => {
          if (type === 'task' && vals.status === 'done' && before.status !== 'done') vals.doneAt = nowISO();
          const r = V.patch(v, rec.id, vals);
          if (type === 'venture' && before.status !== vals.status) V.logActivity(v, `${r.name}: ${before.status} → ${vals.status}`, { ventureId: r.id, kind: 'venture' });
          if (type === 'milestone' && vals.status === 'Done' && before.status !== 'Done') V.logActivity(v, `Milestone reached: ${r.title}`, { ventureId: r.ventureId, kind: 'milestone' });
        });
        toast('Saved');
      } else {
        store.mutate(v => {
          if (type === 'task' && vals.status === 'done') vals.doneAt = nowISO();
          const r = V.put(v, type, { ...preset, ...vals });
          if (LOGGED[type]) V.logActivity(v, `${LOGGED[type]}: ${r.name || r.title || r.statement || r.hypothesis}`, { ventureId: type === 'venture' ? r.id : r.ventureId, kind: type, refId: r.id });
          if (type === 'venture' && !preset.noRoute) setTimeout(() => location.hash = `#/v/${r.id}`, 0);
        });
        toast(`${typeLabel(type)} added`);
      }
    },
    onDelete: rec ? () => { type === 'venture' ? store.removeVenture(rec.id) : store.remove(rec.id); toast('Deleted'); if (type === 'venture') location.hash = '#/ventures'; } : null,
  });
}

export function weeklyGoal(preset = {}) { return edit('goal', null, { week: weekKey(), ...preset }); }
