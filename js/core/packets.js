// "Venture Studio packets": the bridge format Claude uses to push knowledge into the studio.
// Claude (claude.ai, the mobile app, or Claude Code) emits a fenced block:
//
//   ```venture-studio
//   {"vs":1,"ops":[{"op":"decision","venture":"Acme","title":"…","rationale":"…"}]}
//   ```
//
// The PWA parses pasted/shared text; the CLI applies packets straight to the synced vault.

import { list, get, put, patch, remove, findVenture, logActivity } from './vault.js';
import { todayISO, toLocalDate, weekKey, hashStr, nowISO, similarity, DAY } from './util.js';

export const OPS = {
  venture: 'Create or update a venture',
  note: 'Add a note',
  decision: 'Record a decision',
  task: 'Add a task',
  complete: 'Complete a task',
  milestone: 'Add/update a milestone',
  goal: 'Add a goal (week:"this" makes it a weekly goal)',
  assumption: 'Track an assumption',
  metric: 'Log a metrics snapshot',
  idea: 'Capture an idea',
  problem: 'Log a problem worth solving',
  research: 'Save research',
  memory: 'Remember a fact about me/my work',
  person: 'Add a person/contact',
  campaign: 'Add a marketing campaign',
  content: 'Add a content piece to the marketing calendar',
  experiment: 'Add a growth experiment',
  log: 'Add a history/timeline entry',
  profile: 'Update my profile',
  inbox: 'Drop raw text in the inbox for triage',
  forget: 'Delete an outdated memory (closest title match)',
};

const ALIASES = { add_task: 'task', todo: 'task', done: 'complete', complete_task: 'complete', fact: 'memory', remember: 'memory', thesis: 'research', post: 'content', update_venture: 'venture', project: 'venture', timeline: 'log', history: 'log', insight: 'note' };

// ---------- parsing ----------
export function parsePackets(text) {
  if (!text) return [];
  const out = [];
  const seen = new Set();
  const tryPush = (raw) => {
    const p = coerce(raw);
    if (!p) return;
    const k = JSON.stringify(p.ops);
    if (seen.has(k)) return;
    seen.add(k);
    out.push(p);
  };
  const fence = /```\s*(venture-studio|vs|json)?\s*\n([\s\S]*?)```/gi;
  let m;
  while ((m = fence.exec(text))) {
    const body = m[2].trim();
    const j = safeJSON(body);
    if (j && (m[1] && /venture|vs/i.test(m[1]) || looksLikePacket(j))) tryPush(j);
  }
  if (!out.length) {
    const t = text.trim();
    const j = safeJSON(t) || safeJSON(extractOuterJSON(t));
    if (j && looksLikePacket(j)) tryPush(j);
  }
  return out;
}

function extractOuterJSON(t) {
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  return a >= 0 && b > a ? t.slice(a, b + 1) : '';
}

function safeJSON(s) { try { return JSON.parse(s); } catch { return null; } }

function looksLikePacket(j) {
  if (!j) return false;
  if (Array.isArray(j)) return j.length > 0 && j.every(o => o && typeof o === 'object' && o.op);
  return !!(j.vs || Array.isArray(j.ops) || j.op);
}

function coerce(j) {
  if (!looksLikePacket(j)) return null;
  let ops = Array.isArray(j) ? j : Array.isArray(j.ops) ? j.ops : [j];
  ops = ops.filter(o => o && typeof o === 'object' && o.op).map(o => ({ ...o, op: normOp(o.op) })).filter(o => OPS[o.op]);
  if (!ops.length) return null;
  return { vs: 1, source: (!Array.isArray(j) && j.source) || 'claude', summary: (!Array.isArray(j) && j.summary) || '', ops };
}

function normOp(op) { op = String(op).toLowerCase().trim().replace(/[\s-]+/g, '_'); return ALIASES[op] || op; }

export function packetHash(packet) { return 'pk' + hashStr(JSON.stringify(packet.ops)).toString(36); }

export function alreadyApplied(vault, packet) {
  const h = packetHash(packet);
  return list(vault, 'activity', a => a.refId === h).length > 0;
}

// ---------- planning (preview) ----------
export function planPacket(vault, packet) {
  return packet.ops.map((op, i) => {
    const ventureName = op.venture || op.project || op.ventureName || '';
    let venture = null, needsVenture = false;
    if (op.op === 'venture') venture = findVenture(vault, op.name || op.venture);
    else if (ventureName) {
      venture = findVenture(vault, ventureName);
      // A venture created earlier in this same packet counts as found.
      const createdHere = !venture && packet.ops.slice(0, i).some(o => o.op === 'venture' && similarity(o.rename || o.name || '', ventureName) >= 0.6);
      needsVenture = !venture && !createdHere;
    }
    return { index: i, op, ventureName, venture, needsVenture, label: describe(op, venture) };
  });
}

function describe(op, venture) {
  const v = venture ? ` · ${venture.name}` : op.venture ? ` · ${op.venture}` : '';
  const t = op.title || op.name || op.statement || op.text || op.hypothesis || '';
  switch (op.op) {
    case 'venture': return `${venture ? 'Update' : 'Create'} venture “${op.name || op.venture}”`;
    case 'metric': return `Metrics${v}: ${['users', 'waitlist', 'revenue', 'visitors'].filter(k => op[k] !== undefined).map(k => `${k} ${op[k]}`).join(', ')}`;
    case 'profile': return 'Update profile: ' + Object.keys(op).filter(k => k !== 'op').join(', ');
    default: return `${OPS[op.op].replace(/ \(.*\)/, '')}${v}: ${String(t).slice(0, 90)}`;
  }
}

// ---------- applying ----------
export function resolveDate(s) {
  if (!s) return '';
  const t = String(s).trim().toLowerCase();
  const now = new Date();
  if (t === 'today') return todayISO();
  if (t === 'tomorrow') return toLocalDate(new Date(now.getTime() + DAY));
  const rel = t.match(/^\+?(\d+)\s*(d|day|days|w|week|weeks)$/);
  if (rel) return toLocalDate(new Date(now.getTime() + Number(rel[1]) * (rel[2].startsWith('w') ? 7 : 1) * DAY));
  if (t === 'next week') return toLocalDate(new Date(now.getTime() + 7 * DAY));
  if (t === 'end of week' || t === 'friday') { const d = new Date(now); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7)); return toLocalDate(d); }
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  const d = new Date(s);
  return isNaN(d) ? '' : toLocalDate(d);
}

const strip = (op, ...keys) => { const o = { ...op }; for (const k of ['op', 'venture', 'project', 'ventureName', ...keys]) delete o[k]; return o; };
const listify = v => Array.isArray(v) ? v.join(', ') : (v ?? '');

// options.ventureMap: { [index]: ventureId | '__new' | '__none' } overrides from the preview UI.
// options.skip: Set of op indexes to skip.
export function applyPacket(vault, packet, { ventureMap = {}, skip = new Set(), source = 'claude' } = {}) {
  const plan = planPacket(vault, packet);
  const results = [];
  for (const step of plan) {
    if (skip.has(step.index)) continue;
    try {
      results.push(applyOne(vault, step, ventureMap[step.index], source));
    } catch (e) {
      results.push({ ok: false, label: step.label, error: e.message });
    }
  }
  const okCount = results.filter(r => r.ok).length;
  logActivity(vault, `Claude update applied — ${okCount} change${okCount === 1 ? '' : 's'}${packet.summary ? ': ' + packet.summary : ''}`, { kind: 'claude', source, refId: packetHash(packet) });
  return results;
}

function applyOne(vault, step, override, source) {
  const { op } = step;
  if (op.op === 'venture') step.venture = findVenture(vault, op.name || op.venture);
  // Re-resolve at apply time: earlier ops in this packet may have created or renamed the venture.
  if (step.ventureName && op.op !== 'venture') {
    const now = findVenture(vault, step.ventureName);
    if (now) { step.venture = now; if (override === '__new') override = undefined; }
  }
  let ventureId = step.venture ? step.venture.id : null;
  if (override === '__none') ventureId = null;
  else if (override === '__new' || (step.needsVenture && override === undefined && op.createVenture)) {
    const v = put(vault, 'venture', { name: step.ventureName, status: 'Idea', stage: 'Exploration', priority: 'Medium', category: 'Business' });
    logActivity(vault, `Venture created: ${v.name}`, { ventureId: v.id, kind: 'venture', source });
    ventureId = v.id;
  } else if (override) ventureId = override;

  const base = { ventureId, source };
  let rec;
  switch (op.op) {
    case 'venture': {
      const fields = strip(op, 'name', 'rename');
      if (op.rename && step.venture) fields.name = op.rename;
      for (const k of ['tags', 'aliases']) if (fields[k] && !Array.isArray(fields[k])) fields[k] = String(fields[k]).split(',').map(s => s.trim()).filter(Boolean);
      if (step.venture) {
        rec = patch(vault, step.venture.id, fields);
        logActivity(vault, `Venture updated by Claude: ${rec.name}`, { ventureId: rec.id, kind: 'venture', source });
      } else {
        rec = put(vault, 'venture', { status: 'Idea', stage: 'Exploration', priority: 'Medium', category: 'Business', ...fields, name: op.name || op.venture });
        logActivity(vault, `Venture created: ${rec.name}`, { ventureId: rec.id, kind: 'venture', source });
      }
      break;
    }
    case 'note':
      rec = put(vault, 'note', { ...base, title: op.title || 'Note from Claude', body: op.body || op.text || op.content || '', tags: op.tags || [] });
      logActivity(vault, `Note: ${rec.title}`, { ventureId, kind: 'note', source, refId: rec.id });
      break;
    case 'decision':
      rec = put(vault, 'decision', { ...base, title: op.title || op.decision, decision: op.decision || op.title || '', rationale: op.rationale || op.why || '', alternatives: listify(op.alternatives), confidence: op.confidence || 'Medium', revisitOn: resolveDate(op.revisitOn || op.revisit), status: 'Active', date: todayISO() });
      logActivity(vault, `Decision: ${rec.title}`, { ventureId, kind: 'decision', source, refId: rec.id });
      break;
    case 'task':
      rec = put(vault, 'task', { ...base, title: op.title || op.text, notes: op.notes || '', priority: cap(op.priority) || 'Medium', due: resolveDate(op.due), status: op.status === 'done' ? 'done' : 'todo', today: !!op.today });
      break;
    case 'complete': {
      const open = list(vault, 'task', t => t.status !== 'done' && (!ventureId || t.ventureId === ventureId));
      let best = null, s = 0;
      for (const t of open) { const x = similarity(t.title, op.title || op.text || ''); if (x > s) { s = x; best = t; } }
      if (!best || s < 0.5) throw new Error(`No open task matching “${op.title}”`);
      rec = patch(vault, best.id, { status: 'done', doneAt: nowISO() });
      logActivity(vault, `Completed: ${rec.title}`, { ventureId: rec.ventureId, kind: 'task', source, refId: rec.id });
      break;
    }
    case 'milestone': {
      const existing = list(vault, 'milestone', m => m.ventureId === ventureId && similarity(m.title, op.title) > 0.85)[0];
      const fields = { ...base, title: op.title, date: resolveDate(op.date || op.due), status: cap(op.status) || 'Planned', description: op.description || op.notes || '' };
      if (existing) { for (const k of Object.keys(fields)) if (!fields[k]) delete fields[k]; rec = patch(vault, existing.id, fields); }
      else rec = put(vault, 'milestone', fields);
      logActivity(vault, `Milestone ${existing ? 'updated' : 'added'}: ${rec.title}`, { ventureId, kind: 'milestone', source, refId: rec.id });
      break;
    }
    case 'goal': {
      const wk = op.week === 'this' || op.weekly ? weekKey() : op.week === 'next' ? weekKey(new Date(Date.now() + 7 * DAY)) : (op.week || '');
      rec = put(vault, 'goal', { ...base, title: op.title, week: wk, target: op.target || '', due: resolveDate(op.due), progress: Number(op.progress) || 0, status: 'Active' });
      break;
    }
    case 'assumption':
      rec = put(vault, 'assumption', { ...base, statement: op.statement || op.title || op.text, risk: cap(op.risk) || 'Medium', status: (op.status || 'Untested'), test: op.test || '', evidence: op.evidence || '' });
      break;
    case 'metric': {
      const vals = {};
      for (const k of ['users', 'waitlist', 'revenue', 'visitors', 'signups']) if (op[k] !== undefined && op[k] !== '') vals[k] = Number(op[k]);
      rec = put(vault, 'metric', { ...base, date: resolveDate(op.date) || todayISO(), ...vals, note: op.note || '' });
      logActivity(vault, `Metrics logged`, { ventureId, kind: 'metric', source, refId: rec.id });
      break;
    }
    case 'idea':
      rec = put(vault, 'idea', { title: op.title, problem: op.problem || '', audience: op.audience || '', solution: op.solution || '', whyNow: op.whyNow || op.why_now || '', notes: op.notes || op.body || '', tags: op.tags || [], stage: op.stage || 'Spark', source });
      logActivity(vault, `Idea captured: ${rec.title}`, { kind: 'idea', source, refId: rec.id });
      break;
    case 'problem':
      rec = put(vault, 'problem', { text: op.text || op.title, who: op.who || op.audience || '', frequency: Number(op.frequency) || 3, severity: Number(op.severity) || 3, wtp: Number(op.wtp) || 3, notes: op.notes || '', source });
      break;
    case 'research':
      rec = put(vault, 'research', { ventureId, title: op.title, topic: op.topic || 'Business', kind: op.kind || 'Note', url: op.url || '', summary: op.summary || op.body || '', takeaways: listify(op.takeaways), status: op.status || 'Inbox', tags: op.tags || [], conviction: op.conviction || '', source });
      logActivity(vault, `Research saved: ${rec.title}`, { ventureId, kind: 'research', source, refId: rec.id });
      break;
    case 'memory':
      rec = put(vault, 'memory', { ...base, title: op.title || op.key || String(op.text || op.body).slice(0, 60), body: op.body || op.text || '', category: op.category || 'Context', pinned: !!op.pinned });
      break;
    case 'person':
      rec = put(vault, 'person', { ...base, name: op.name, role: op.role || '', org: op.org || '', email: op.email || '', notes: op.notes || '', lastContact: resolveDate(op.lastContact), nextFollowUp: resolveDate(op.followUp || op.nextFollowUp) });
      break;
    case 'campaign':
      rec = put(vault, 'campaign', { ...base, name: op.name || op.title, channel: op.channel || '', objective: op.objective || '', status: op.status || 'Planned', start: resolveDate(op.start), end: resolveDate(op.end), budget: op.budget || '', kpi: op.kpi || '', results: op.results || '' });
      break;
    case 'content':
      rec = put(vault, 'content', { ...base, title: op.title, channel: op.channel || 'X', status: op.status || 'Idea', date: resolveDate(op.date), body: op.body || op.draft || '', link: op.link || '' });
      break;
    case 'experiment':
      rec = put(vault, 'experiment', { ...base, hypothesis: op.hypothesis || op.title, channel: op.channel || '', metric: op.metric || '', impact: Number(op.impact) || 3, confidence: Number(op.confidence) || 3, ease: Number(op.ease) || 3, status: op.status || 'Backlog', result: op.result || '' });
      break;
    case 'log':
      rec = logActivity(vault, op.text || op.title, { ventureId, kind: 'log', source });
      break;
    case 'profile': {
      const prof = get(vault, 'profile');
      const f = strip(op);
      rec = prof ? patch(vault, 'profile', f) : put(vault, 'profile', f);
      break;
    }
    case 'forget': {
      let best = null, s = 0;
      for (const m of list(vault, 'memory')) { const x = similarity(m.title, op.title || op.text || ''); if (x > s) { s = x; best = m; } }
      if (!best || s < 0.6) throw new Error(`No memory matching “${op.title}”`);
      remove(vault, best.id);
      rec = { id: best.id };
      break;
    }
    case 'inbox':
      rec = put(vault, 'inbox', { text: op.text || op.body, source, status: 'new' });
      break;
    default:
      throw new Error('Unknown op ' + op.op);
  }
  return { ok: true, label: step.label, id: rec && rec.id };
}

function cap(s) { if (!s) return ''; s = String(s); return s[0].toUpperCase() + s.slice(1).toLowerCase(); }
