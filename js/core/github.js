// GitHub connector: reads your public repos (no token, no setup) and links them to ventures,
// so the studio knows what you shipped and when. Private repos stay invisible here by design.
import { norm, similarity, daysSince } from './util.js';
import { list, getProfile } from './vault.js';

const CACHE = 'pvs.gh';
const TTL = 30 * 60 * 1000;

// Work out the GitHub owner from anything in the vault: profile, repo fields, URLs.
export function ghOwner(vault) {
  const p = getProfile(vault);
  if (p.github) return String(p.github).replace(/^@/, '').trim();
  const counts = {};
  for (const v of list(vault, 'venture')) {
    for (const s of [v.repo, v.url]) {
      const m = String(s || '').match(/github\.com\/([A-Za-z0-9-]+)/i) || String(s || '').match(/^([A-Za-z0-9-]+)\.github\.io/i) || String(s || '').match(/^([A-Za-z0-9-]+)\/[A-Za-z0-9._-]+$/);
      if (m) counts[m[1].toLowerCase()] = (counts[m[1].toLowerCase()] || 0) + 1;
    }
  }
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : '';
}

export function cached() {
  try { return JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch { return null; }
}

export async function fetchRepos(owner, { force = false } = {}) {
  if (!owner) return { owner, repos: [], error: 'no-owner' };
  const c = cached();
  if (!force && c && c.owner === owner.toLowerCase() && Date.now() - c.at < TTL) return c;
  try {
    const res = await fetch(`https://api.github.com/users/${encodeURIComponent(owner)}/repos?per_page=100&sort=pushed`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error(res.status === 403 ? 'GitHub rate limit — try again in a bit' : 'GitHub ' + res.status);
    const raw = await res.json();
    const repos = raw.map(r => ({ name: r.name, full: r.full_name, desc: r.description || '', homepage: r.homepage || '', pages: r.has_pages ? `${owner.toLowerCase()}.github.io/${r.name}` : '', pushed: r.pushed_at, created: r.created_at, stars: r.stargazers_count, issues: r.open_issues_count, lang: r.language || '', fork: r.fork, archived: r.archived, url: r.html_url }));
    const out = { owner: owner.toLowerCase(), at: Date.now(), repos };
    localStorage.setItem(CACHE, JSON.stringify(out));
    return out;
  } catch (e) {
    return c ? { ...c, error: e.message } : { owner, repos: [], error: e.message };
  }
}

const slug = s => norm(String(s || '').replace(/[-_.]/g, ' '));

// Which repo belongs to this venture? Explicit repo field, then URL, then name/alias match.
export function repoFor(v, repos) {
  if (!repos?.length) return null;
  const want = [];
  const rf = String(v.repo || '').split('/').pop();
  if (rf) want.push(rf);
  const u = String(v.url || '');
  const gm = u.match(/github\.com\/[^/]+\/([^/?#]+)/i); if (gm) want.push(gm[1]);
  const pm = u.match(/\.github\.io\/([^/?#]+)/i); if (pm) want.push(pm[1]);
  for (const w of want) { const r = repos.find(r => r.name.toLowerCase() === w.toLowerCase()); if (r) return r; }
  const host = u.replace(/^https?:\/\//, '').replace(/\/$/, '');
  if (host) { const r = repos.find(r => r.homepage && r.homepage.replace(/^https?:\/\//, '').replace(/\/$/, '') === host); if (r) return r; }
  for (const n of [v.name, ...(v.aliases || [])]) {
    const r = repos.find(r => slug(r.name) === slug(n)) || repos.find(r => similarity(slug(r.name), slug(n)) >= 0.85);
    if (r) return r;
  }
  return null;
}

export function linkAll(vault, repos) {
  const vs = list(vault, 'venture');
  const linked = vs.map(v => ({ v, r: repoFor(v, repos) }));
  const used = new Set(linked.filter(x => x.r).map(x => x.r.name));
  const unlinked = repos.filter(r => !used.has(r.name) && !r.fork && !/^\.github$|\.github\.io$|-data$/i.test(r.name));
  return { linked, unlinked };
}

export function shipLabel(r) {
  if (!r?.pushed) return '';
  const d = Math.floor(daysSince(r.pushed));
  return d <= 0 ? 'shipped today' : d === 1 ? 'shipped yesterday' : `shipped ${d}d ago`;
}

// Turn a repo into a venture draft for one-click import.
export function ventureFromRepo(r) {
  const days = daysSince(r.pushed);
  const live = !!(r.homepage || r.pages);
  return {
    name: r.name.replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
    category: 'Software', status: days > 120 ? 'Paused' : live ? 'Live' : 'Building', stage: live ? 'Launch' : 'Build', priority: 'Low',
    summary: r.desc || '', url: r.homepage || r.pages || r.url.replace(/^https?:\/\//, ''), repo: r.full, tags: [r.lang].filter(Boolean).map(s => s.toLowerCase()),
  };
}
