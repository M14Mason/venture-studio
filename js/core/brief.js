// Builds the "Studio Brief": a compact Markdown snapshot of everything Claude should
// know. Paste it into a Claude Project, or Claude Code reads it via `vs context`.

import { list, get, getProfile, ventureName } from './vault.js';
import { ventureHealth, latestMetrics, isActiveVenture, focusRanking, observations } from './insights.js';
import { todayISO, weekKey, truncate, fmtNum, toLocalDate } from './util.js';

const line = (k, v) => (v !== undefined && v !== null && String(v).trim() !== '' ? `- **${k}:** ${String(v).trim()}\n` : '');
const byNew = (a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '');

export function buildBrief(vault, { ventureId = null, depth = 'full' } = {}) {
  const compact = depth === 'compact';
  let md = '';
  const p = getProfile(vault);
  if (!ventureId) {
    md += `# Venture Studio Brief\n_Snapshot ${todayISO()} · week ${weekKey()}. This is my private venture studio — use it as persistent context about me and my work._\n\n`;
    md += `## About me\n`;
    md += line('Name', p.name) + line('Bio', p.bio) + line('Interests', p.interests) + line('Skills', p.skills) + line('Long-term goals', p.goals) + line('How I like to work', p.style) + line('How I want advice', p.advisorStyle);
    const mems = list(vault, 'memory').sort((a, b) => (b.pinned - a.pinned) || byNew(a, b));
    if (mems.length) {
      md += `\n## Things to remember\n`;
      for (const m of mems.slice(0, compact ? 15 : 60)) md += `- ${m.category ? `[${m.category}] ` : ''}**${m.title}**${m.body && m.body !== m.title ? ' — ' + truncate(m.body.replace(/\s+/g, ' '), compact ? 160 : 400) : ''}${m.ventureId ? ` _(${ventureName(vault, m.ventureId)})_` : ''}\n`;
    }
    const focus = focusRanking(vault).slice(0, 5);
    if (focus.length) {
      md += `\n## Current focus ranking (computed)\n`;
      focus.forEach((f, i) => { md += `${i + 1}. **${f.venture.name}** — ${f.reasons.join('; ')}${f.next ? ` · next: ${f.next.title}` : ''}\n`; });
    }
    const wk = weekKey();
    const goals = list(vault, 'goal', g => g.week === wk);
    if (goals.length) { md += `\n## This week's goals\n`; for (const g of goals) md += `- [${g.status === 'Done' || g.progress >= 100 ? 'x' : ' '}] ${g.title}${g.ventureId ? ` (${ventureName(vault, g.ventureId)})` : ''}\n`; }
  }

  const ventures = ventureId ? [get(vault, ventureId)].filter(Boolean) : list(vault, 'venture').sort((a, b) => isActiveVenture(b) - isActiveVenture(a) || (a.name || '').localeCompare(b.name || ''));
  if (ventures.length) md += `\n## Ventures\n`;
  for (const v of ventures) md += ventureSection(vault, v, compact && !ventureId);

  if (!ventureId) {
    const ideas = list(vault, 'idea', i => !['Killed', 'Promoted'].includes(i.stage)).sort(byNew);
    if (ideas.length) { md += `\n## Idea pipeline\n`; for (const i of ideas.slice(0, compact ? 8 : 30)) md += `- **${i.title}** [${i.stage}]${i.problem ? ' — problem: ' + truncate(i.problem, 160) : ''}\n`; }
    const probs = list(vault, 'problem').sort(byNew);
    if (probs.length && !compact) { md += `\n## Problems I've noticed\n`; for (const x of probs.slice(0, 20)) md += `- ${x.text}${x.who ? ` (for ${x.who})` : ''}\n`; }
    const theses = list(vault, 'research', r => r.kind === 'Thesis').sort(byNew);
    if (theses.length) { md += `\n## Investment / industry theses\n`; for (const r of theses.slice(0, 10)) md += `- **${r.title}**${r.conviction ? ` (conviction: ${r.conviction})` : ''} — ${truncate(r.summary, 220)}\n`; }
    const research = list(vault, 'research', r => r.kind !== 'Thesis' && !r.ventureId).sort(byNew);
    if (research.length && !compact) { md += `\n## Recent research\n`; for (const r of research.slice(0, 12)) md += `- [${r.topic}] **${r.title}**${r.summary ? ' — ' + truncate(r.summary, 180) : ''}\n`; }
    const obs = observations(vault).filter(o => o.level !== 'info').slice(0, 8);
    if (obs.length) { md += `\n## Open flags (computed)\n`; for (const o of obs) md += `- ${o.title} — ${o.detail}\n`; }
  }
  return md.trim() + '\n';
}

function ventureSection(vault, v, compact) {
  const h = ventureHealth(vault, v);
  const m = latestMetrics(vault, v.id);
  let md = `\n### ${v.name}\n`;
  md += line('Type / status / stage', [v.category, v.status, v.stage].filter(Boolean).join(' · '));
  md += line('Priority', v.priority) + line('Summary', v.summary) + line('Why it matters', v.thesis) + line('URL', v.url);
  md += line('One-liner', v.oneLiner) + line('Ideal customer', v.icp) + line('Pricing', v.pricing);
  if (m) md += line('Latest metrics', [m.users != null && `${fmtNum(m.users)} users${m.dUsers ? ` (${m.dUsers > 0 ? '+' : ''}${m.dUsers} wk)` : ''}`, m.waitlist != null && `${fmtNum(m.waitlist)} waitlist${m.dWaitlist ? ` (${m.dWaitlist > 0 ? '+' : ''}${m.dWaitlist} wk)` : ''}`, m.revenue != null && `$${fmtNum(m.revenue)} MRR`].filter(Boolean).join(', ') + ` as of ${m.last.date}`);
  md += line('Health', `${h.label} (${h.score}/100), last touched ${Math.floor(h.idle)}d ago`);
  const goals = list(vault, 'goal', g => g.ventureId === v.id && g.status !== 'Done' && !g.week);
  if (goals.length) md += `- **Goals:** ${goals.map(g => `${g.title}${g.progress ? ` (${g.progress}%)` : ''}`).join('; ')}\n`;
  const ms = list(vault, 'milestone', x => x.ventureId === v.id && x.status !== 'Done').sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
  if (ms.length) md += `- **Upcoming milestones:** ${ms.slice(0, 4).map(x => `${x.title}${x.date ? ` (${x.date})` : ''}`).join('; ')}\n`;
  const tasks = list(vault, 'task', t => t.ventureId === v.id && t.status !== 'done');
  if (tasks.length) md += `- **Open tasks (${tasks.length}):** ${tasks.slice(0, compact ? 3 : 8).map(t => t.title + (t.due ? ` [due ${t.due}]` : '')).join('; ')}\n`;
  if (compact) return md;
  const decisions = list(vault, 'decision', d => d.ventureId === v.id).sort(byNew);
  if (decisions.length) { md += `- **Key decisions:**\n`; for (const d of decisions.slice(0, 6)) md += `  - ${d.date || ''} ${d.title}${d.rationale ? ' — because ' + truncate(d.rationale, 200) : ''}\n`; }
  const asm = list(vault, 'assumption', a => a.ventureId === v.id && a.status !== 'Validated');
  if (asm.length) md += `- **Open assumptions:** ${asm.slice(0, 5).map(a => `${a.statement} [${a.risk} risk, ${a.status}]`).join('; ')}\n`;
  const notes = list(vault, 'note', n => n.ventureId === v.id).sort((a, b) => (b.pinned - a.pinned) || byNew(a, b));
  if (notes.length) { md += `- **Notes:**\n`; for (const n of notes.slice(0, 5)) md += `  - ${n.title}: ${truncate((n.body || '').replace(/\s+/g, ' '), 260)}\n`; }
  const acts = list(vault, 'activity', a => a.ventureId === v.id).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  if (acts.length) md += `- **Recent history:** ${acts.slice(0, 5).map(a => `${a.at ? toLocalDate(a.at) : ''} ${a.text}`).join('; ')}\n`;
  return md;
}

export const PACKET_SPEC = `## Pushing updates to Venture Studio
When I say "push this to Venture Studio" (or "save to studio", "log this", "remember this"), reply with ONE fenced code block tagged \`venture-studio\` containing JSON, then a one-line summary. I will paste it into the app (Bridge → Import), or Claude Code will apply it directly.

\`\`\`venture-studio
{"vs":1,"summary":"short description","ops":[
  {"op":"note","venture":"Acme","title":"…","body":"markdown…"},
  {"op":"decision","venture":"Acme","title":"…","rationale":"…","alternatives":["…"],"confidence":"High","revisitOn":"+30d"}
]}
\`\`\`

Ops (use exact venture names from the brief; omit "venture" for general items):
- venture {name, status: Idea|Validating|Building|Waitlist|Live|Active|Paused|Completed|Archived, stage: Exploration|Validation|Build|Launch|Growth|Scale, category: Business|Software|Website|Fintech|Experience|Research|Creative, priority: Critical|High|Medium|Low, summary, thesis, url, oneLiner, icp, pricing, competitors}
- note {venture?, title, body, tags?}
- decision {venture?, title, decision?, rationale, alternatives?, confidence: Low|Medium|High, revisitOn?}
- task {venture?, title, priority?: High|Medium|Low, due?: YYYY-MM-DD|today|tomorrow|+3d, notes?, today?: true}
- complete {venture?, title}  — marks the closest-matching open task done
- milestone {venture, title, date?, status?: Planned|In progress|Done|Missed, description?}
- goal {venture?, title, week?: "this"|"next", target?, due?}
- assumption {venture, statement, risk: High|Medium|Low, test?}
- metric {venture, users?, waitlist?, revenue?, visitors?, date?}
- idea {title, problem, audience?, solution?, whyNow?, tags?}
- problem {text, who?, severity?: 1-5, frequency?: 1-5, wtp?: 1-5}
- research {title, topic: Business|Finance|Economics|Technology|Investment|Industry|Other, kind?: Article|Report|Paper|Thesis|Note, url?, summary, takeaways?, conviction?, venture?}
- memory {title, body, category?: Profile|Preference|Principle|Context|Lesson|Fact, pinned?}
- person {name, role?, org?, venture?, notes?, followUp?}
- campaign {venture, name, channel, objective?, status?, start?, end?, kpi?}
- content {venture, title, channel: X|LinkedIn|Instagram|TikTok|Email|Blog|Reddit|YouTube|Product Hunt|Other, status?: Idea|Drafting|Scheduled|Published, date?, body?}
- experiment {venture, hypothesis, channel?, metric?, impact?:1-5, confidence?:1-5, ease?:1-5}
- log {venture?, text}  — a timeline/history entry
- profile {bio?, interests?, skills?, goals?, style?}
- inbox {text}  — when unsure where something belongs
- forget {title}  — delete an outdated memory
- venture {name, rename}  — rename an existing venture

Rules: only include what we actually discussed; prefer several small precise ops over one giant note; capture decisions with their rationale; record durable facts about me as "memory".`;
