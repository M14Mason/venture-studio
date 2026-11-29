#!/usr/bin/env node
// Venture Studio CLI — lets Claude Code read and update your synced studio directly.
// Zero API credits: Claude Code (on your subscription) runs these commands locally.
//
//   node tools/vs.mjs login <VS1-sync-code>     connect this computer (stored in ~/.venture-studio/config.json)
//   node tools/vs.mjs context [venture] [--compact]   print the Studio Brief (Markdown)
//   node tools/vs.mjs status                    focus ranking + open flags
//   node tools/vs.mjs list <type> [venture]     list records (venture, task, note, decision, idea, research, memory…)
//   node tools/vs.mjs apply [file|-] [--dry]    apply a venture-studio packet (from file or stdin)
//   node tools/vs.mjs import <backup.json>      merge a backup/starter workspace into the synced studio
//   node tools/vs.mjs export <file.json>        write a decrypted backup
//   node tools/vs.mjs spec                      print the packet format
//   node tools/vs.mjs install-skill             install the Claude Code skill to ~/.claude/skills
//
// Set VS_LOCAL_VAULT=path.json to work against a plain local file instead of sync (testing).

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeSyncCode } from '../js/core/crypto.js';
import { pull, syncVault, checkAccess } from '../js/core/remote.js';
import { createVault, merge, list, findVenture, compact, clone } from '../js/core/vault.js';
import { parsePackets, planPacket, applyPacket, alreadyApplied } from '../js/core/packets.js';
import { buildBrief, PACKET_SPEC } from '../js/core/brief.js';
import { focusRanking, observations } from '../js/core/insights.js';
import { notWorthIt, boardReview } from '../js/core/board.js';
import { isActiveVenture } from '../js/core/insights.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONF_DIR = join(homedir(), '.venture-studio');
const CONF = join(CONF_DIR, 'config.json');
const [cmd, ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter(a => a.startsWith('--')));
const args = rest.filter(a => !a.startsWith('--'));

const die = (m) => { console.error('✗ ' + m); process.exit(1); };

function cfg() {
  const code = process.env.VS_SYNC_CODE || (existsSync(CONF) ? JSON.parse(readFileSync(CONF, 'utf8')).syncCode : '');
  if (!code) die('Not connected. Run: node tools/vs.mjs login <sync code>  (copy it from the app: Settings → Add another device)');
  return decodeSyncCode(code);
}

async function load() {
  if (process.env.VS_LOCAL_VAULT) { const p = process.env.VS_LOCAL_VAULT; return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : createVault(); }
  const { vault } = await pull(cfg());
  return vault || createVault();
}

async function save(vault, message) {
  if (process.env.VS_LOCAL_VAULT) { writeFileSync(process.env.VS_LOCAL_VAULT, JSON.stringify(vault, null, 1)); return; }
  const v = compact(clone(vault));
  await syncVault(cfg(), v, { message: message || 'update from Claude Code' });
}

async function readInput(src) {
  if (!src || src === '-') { let s = ''; for await (const c of process.stdin) s += c; return s; }
  return readFileSync(resolve(src), 'utf8');
}

const commands = {
  async login() {
    const code = args[0] || die('Usage: login <VS1-…sync code>');
    const c = decodeSyncCode(code);
    const info = await checkAccess(c);
    if (!info.private) die('That repository is public — refusing to use it.');
    mkdirSync(CONF_DIR, { recursive: true });
    writeFileSync(CONF, JSON.stringify({ syncCode: code }, null, 2), { mode: 0o600 });
    const { vault } = await pull(c);
    console.log(`✓ Connected to ${info.fullName}. ${vault ? Object.values(vault.records).filter(r => !r.deleted).length + ' records.' : 'Vault is empty (open the app once to create it).'}`);
  },
  async logout() { if (existsSync(CONF)) writeFileSync(CONF, '{}'); console.log('✓ Logged out'); },

  async context() {
    const vault = await load();
    let ventureId = null;
    if (args[0]) { const v = findVenture(vault, args.join(' ')); if (!v) die(`No venture matching "${args.join(' ')}"`); ventureId = v.id; }
    process.stdout.write(buildBrief(vault, { ventureId, depth: flags.has('--compact') ? 'compact' : 'full' }));
  },

  async status() {
    const vault = await load();
    console.log('Focus ranking:');
    focusRanking(vault).slice(0, 6).forEach((f, i) => console.log(`  ${i + 1}. ${f.venture.name} — ${f.reasons.join('; ')}${f.next ? ` [next: ${f.next.title}]` : ''}`));
    const cut = notWorthIt(vault);
    if (cut.length) { console.log('\nNot worth it:'); for (const f of cut.slice(0, 12)) console.log(`  [${f.verdict}] ${f.kind}: ${f.title} — ${f.reason}`); }
    console.log('\nAdvisory board:');
    for (const v of list(vault, 'venture', isActiveVenture)) { const b = boardReview(vault, v); console.log(`  ${v.name}: ${b.avg} (${b.consensus}) — ${b.reviews.map(r => r.advisor.name.replace('The ', '') + ' ' + r.score).join(', ')}`); }
    const obs = observations(vault);
    if (obs.length) { console.log('\nFlags:'); for (const o of obs.slice(0, 12)) console.log(`  ${{ alert: '!!', warn: '! ', good: '+ ', info: '· ' }[o.level]} ${o.title} — ${o.detail}`); }
  },

  async list() {
    const type = args[0] || 'venture';
    const vault = await load();
    let items = list(vault, type);
    if (args[1]) { const v = findVenture(vault, args.slice(1).join(' ')); if (v) items = items.filter(r => r.ventureId === v.id); }
    const name = id => (vault.records[id] && vault.records[id].name) || '';
    for (const r of items.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))) {
      const t = r.name || r.title || r.statement || r.text || r.hypothesis || r.id;
      const extra = [r.status, r.stage, r.priority, r.due && 'due ' + r.due, r.ventureId && name(r.ventureId)].filter(Boolean).join(' · ');
      console.log(`- ${t}${extra ? `  (${extra})` : ''}  [${r.id}]`);
    }
    if (!items.length) console.log(`(no ${type} records)`);
  },

  async apply() {
    const text = await readInput(args[0]);
    const packets = parsePackets(text);
    if (!packets.length) die('No venture-studio packet found in the input.');
    const vault = await load();
    for (const p of packets) {
      if (alreadyApplied(vault, p) && !flags.has('--force')) { console.log('⚠ This packet was already applied — skipping (use --force to apply again).'); continue; }
      const plan = planPacket(vault, p);
      for (const s of plan) console.log(`${s.needsVenture ? '?' : '•'} ${s.label}${s.needsVenture ? `  (venture "${s.ventureName}" not found — ${p.ops[s.index].createVenture ? 'will create' : 'saved unlinked'})` : ''}`);
      if (flags.has('--dry')) continue;
      const res = applyPacket(vault, p, { source: 'claude-code' });
      for (const r of res.filter(r => !r.ok)) console.log(`  ✗ ${r.label}: ${r.error}`);
    }
    if (flags.has('--dry')) { console.log('(dry run — nothing saved)'); return; }
    await save(vault, 'packet applied from Claude Code');
    console.log('✓ Saved and synced. Your devices will pick it up on next sync.');
  },

  async import() {
    const file = args[0] || die('Usage: import <backup.json>');
    const j = JSON.parse(readFileSync(resolve(file), 'utf8'));
    const incoming = j.vault || j;
    if (!incoming.records) die('Not a Venture Studio backup/starter file.');
    const vault = merge(await load(), incoming);
    await save(vault, 'import ' + file.split(/[\\/]/).pop());
    console.log(`✓ Merged ${Object.keys(incoming.records).length} records.`);
  },

  async export() {
    const file = args[0] || die('Usage: export <file.json>');
    writeFileSync(resolve(file), JSON.stringify({ app: 'personal-venture-studio', exportedAt: new Date().toISOString(), vault: await load() }, null, 1));
    console.log('✓ Wrote ' + file);
  },

  async spec() { console.log(PACKET_SPEC); },

  async 'install-skill'() {
    const src = readFileSync(join(HERE, '..', 'claude', 'skills', 'venture-studio', 'SKILL.md'), 'utf8');
    const cli = resolve(HERE, 'vs.mjs').replace(/\\/g, '/');
    const dest = join(homedir(), '.claude', 'skills', 'venture-studio');
    mkdirSync(dest, { recursive: true });
    writeFileSync(join(dest, 'SKILL.md'), src.replaceAll('{{CLI}}', cli));
    console.log(`✓ Skill installed to ${dest}\n  Claude Code will now handle "push this to Venture Studio" in any session.`);
  },
};

if (!cmd || !commands[cmd]) {
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 16).map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(cmd ? 1 : 0);
}
commands[cmd]().catch(e => die(e.message));
