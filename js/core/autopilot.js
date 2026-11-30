// Marketing autopilot: writes ready-to-post drafts from what the studio already knows,
// spreads them over a calendar, and turns them into one-click posts. No API, no accounts.
import { list } from './vault.js';
import { toLocalDate, DAY, hashStr, truncate } from './util.js';

export const POST_CHANNELS = ['X', 'LinkedIn', 'Threads', 'Bluesky', 'Reddit', 'Instagram', 'TikTok', 'Email'];
const LIMIT = { X: 280, Threads: 500, Bluesky: 300 };

const sentences = s => String(s || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z0-9])/).map(x => x.trim()).filter(x => x.length > 12);
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
const fullUrl = u => !u ? '' : /^https?:\/\//.test(u) ? u : 'https://' + u.replace(/^\/+/, '');
const tagify = t => '#' + String(t).replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => c ? c.toUpperCase() : '').replace(/^./, c => c.toUpperCase());

export function hashtags(v, n = 3) {
  return (v.tags || []).filter(t => !/personal/i.test(t)).slice(0, n).map(tagify).join(' ');
}

export function utm(url, { source = 'social', medium = 'organic', campaign = 'studio' } = {}) {
  const u = fullUrl(url);
  if (!u || /github\.com/.test(u)) return u;
  try { const x = new URL(u); x.searchParams.set('utm_source', source.toLowerCase()); x.searchParams.set('utm_medium', medium); x.searchParams.set('utm_campaign', campaign); return x.toString(); } catch { return u; }
}

// The angles every venture can post about, built only from its own record + recent history.
function angles(vault, v) {
  const s = sentences(v.summary);
  const one = clean(v.oneLiner) || s[0] || clean(v.summary);
  const feats = s.slice(1).filter(x => x.length < 220);
  const logs = list(vault, 'activity', a => a.ventureId === v.id && (a.kind || 'log') === 'log' && !/created|updated|added|Positioning|Posted on|Autopilot/i.test(a.text || '')).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const done = list(vault, 'task', t => t.ventureId === v.id && t.status === 'done').sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const live = ['Live', 'Active'].includes(v.status);
  const out = [];
  out.push({ key: 'intro', title: `What ${v.name} is`, text: live ? `${one}\n\nThat's ${v.name}. Try it:` : `Building ${v.name}: ${one.replace(/\.$/, '')}.\n\nFollow along:` });
  if (v.problem || v.icp) out.push({ key: 'problem', title: `The problem ${v.name} solves`, text: `${clean(v.problem) || `If you're ${clean(v.icp)}, you know the pain.`}\n\n${v.name} fixes it. ${one}` });
  feats.slice(0, 3).forEach((f, i) => out.push({ key: 'feat' + i, title: `${v.name}: feature spotlight ${i + 1}`, text: `${v.name} tip: ${f}` }));
  if (logs[0]) out.push({ key: 'ship', title: `Shipped: ${truncate(logs[0].text, 60)}`, text: `Just shipped: ${clean(logs[0].text)}.\n\n${one}` });
  if (done[0]) out.push({ key: 'bip', title: `Build in public: ${truncate(done[0].title, 50)}`, text: `Build-in-public update on ${v.name}: ${clean(done[0].title).replace(/\.$/, '')} — done.\n\nNext up: ${clean((list(vault, 'task', t => t.ventureId === v.id && t.status !== 'done')[0] || {}).title || 'more shipping')}.` });
  out.push({ key: 'founder', title: `Why I built ${v.name}`, text: `I'm in high school and I build things I wish existed. ${v.name} is one: ${one.replace(/\.$/, '')}.\n\nFeedback welcome.` });
  if (live) out.push({ key: 'cta', title: `${v.name}: try it`, text: `${v.name} is live and free to try. ${one}` });
  return out;
}

function shape(channel, text, v, url) {
  const tags = hashtags(v);
  const link = url ? '\n\n' + url : '';
  if (channel === 'LinkedIn') return `${text}${link}\n\n${tags}`.trim();
  if (channel === 'Reddit') return `${text}\n\n(I'm the builder — honest feedback appreciated.)${link}`;
  if (channel === 'Instagram' || channel === 'TikTok') return `${text}\n\nLink in bio.\n\n${tags} #buildinpublic #studentfounder`;
  if (channel === 'Email') return `Hi,\n\n${text}${link}\n\nThanks,\nMason`;
  const max = LIMIT[channel] || 500;
  let body = `${text}${link}${tags ? '\n\n' + tags : ''}`;
  if (body.length > max) body = `${text}${link}`;
  if (body.length > max) body = truncate(text, max - link.length - 2) + link;
  return body;
}

export function draftsFor(vault, v, channels = ['X', 'LinkedIn']) {
  const url = v.url && !/github\.com/.test(v.url) ? v.url : '';
  return angles(vault, v).flatMap(a => channels.map(ch => ({
    ventureId: v.id, channel: ch, title: a.title, angle: a.key,
    body: shape(ch, a.text, v, url && utm(url, { source: ch, campaign: 'autopilot' })),
  })));
}

// Spread drafts over the next N weeks on the chosen weekdays, rotating ventures and angles.
export function planSprint(vault, { ventureIds, channels = ['X', 'LinkedIn'], perWeek = 3, weeks = 2, start = new Date(), days = null }) {
  days = days || ({ 1: [3], 2: [2, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] }[perWeek] || [0, 1, 2, 3, 4, 5, 6]);
  const vs = ventureIds.map(id => vault.records[id]).filter(Boolean);
  if (!vs.length) return [];
  const existing = new Set(list(vault, 'content').map(c => c.ventureId + '|' + c.title + '|' + c.channel));
  const pools = vs.map(v => angles(vault, v).map(a => ({ v, a })).filter(({ a }) => channels.some(ch => !existing.has(v.id + '|' + a.title + '|' + ch))));
  const slots = [];
  for (let d = 0; slots.length < perWeek * weeks && d < weeks * 7 + 14; d++) {
    if (d === 0 && !days.includes(start.getDay())) { slots.push(toLocalDate(start)); continue; }
    const day = new Date(start.getTime() + d * DAY);
    if (days.includes(day.getDay()) || days.length === 0) slots.push(toLocalDate(day));
  }
  const out = [];
  let i = 0;
  for (const date of slots.slice(0, perWeek * weeks)) {
    let pick = null;
    for (let k = 0; k < pools.length && !pick; k++) { const p = pools[(i + k) % pools.length]; if (p.length) pick = p.shift(); }
    i++;
    if (!pick) break;
    const url = pick.v.url && !/github\.com/.test(pick.v.url) ? pick.v.url : '';
    for (const ch of channels) {
      if (existing.has(pick.v.id + '|' + pick.a.title + '|' + ch)) continue;
      out.push({ ventureId: pick.v.id, channel: ch, title: pick.a.title, date, status: 'Scheduled', autopilot: true, body: shape(ch, pick.a.text, pick.v, url && utm(url, { source: ch, campaign: 'autopilot' })) });
    }
  }
  return out;
}

// One-click publishing: every network's own compose screen, prefilled. No accounts to connect.
export function shareTarget(channel, text, url = '') {
  const t = encodeURIComponent(text);
  switch (channel) {
    case 'X': return { href: `https://x.com/intent/post?text=${t}` };
    case 'LinkedIn': return { href: `https://www.linkedin.com/feed/?shareActive=true&text=${t}` };
    case 'Threads': return { href: `https://www.threads.net/intent/post?text=${t}` };
    case 'Bluesky': return { href: `https://bsky.app/intent/compose?text=${t}` };
    case 'Reddit': { const first = text.split('\n')[0].slice(0, 280); const u = (text.match(/https?:\/\/\S+/) || [url])[0]; return { href: u ? `https://www.reddit.com/submit?url=${encodeURIComponent(u)}&title=${encodeURIComponent(first)}` : `https://www.reddit.com/submit?type=TEXT&title=${encodeURIComponent(first)}&text=${t}` }; }
    case 'Email': { const [first, ...rest] = text.split('\n'); return { href: `mailto:?subject=${encodeURIComponent(first.replace(/^Hi,?/, 'Update').slice(0, 120))}&body=${t}` }; }
    case 'Instagram': return { href: 'https://www.instagram.com/', copyOnly: true };
    case 'TikTok': return { href: 'https://www.tiktok.com/upload', copyOnly: true };
    case 'Facebook': return { href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}` };
    default: return { href: '', copyOnly: true };
  }
}

// Calendar feed of scheduled content — import into Google/Apple/Outlook calendar.
export function icsFor(items, ventureName = id => '') {
  const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, m => '\\' + m);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const ev = items.filter(c => c.date).map(c => {
    const d = c.date.replace(/-/g, '');
    const next = toLocalDate(new Date(new Date(c.date + 'T12:00:00').getTime() + DAY)).replace(/-/g, '');
    return ['BEGIN:VEVENT', `UID:${c.id || hashStr(c.title + c.date)}@venture-studio`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`, `SUMMARY:${esc(`[${c.channel || 'Post'}] ${ventureName(c.ventureId)}: ${c.title}`)}`, `DESCRIPTION:${esc(c.body || '')}`, 'END:VEVENT'].join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Venture Studio//Marketing//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Venture Studio content', ...ev, 'END:VCALENDAR'].join('\r\n');
}

export function gcalLink(c, ventureName = '') {
  const d = c.date.replace(/-/g, '');
  const next = toLocalDate(new Date(new Date(c.date + 'T12:00:00').getTime() + DAY)).replace(/-/g, '');
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`[${c.channel}] ${ventureName}: ${c.title}`)}&dates=${d}/${next}&details=${encodeURIComponent(c.body || '')}`;
}
