// Claude Bridge: two-way knowledge flow with Claude — zero API credits.
//   In:  paste/share Claude replies containing venture-studio packets; inbox triage;
//        import your official Claude data export (conversations.json) and mine it.
//   Out: the Studio Brief + Project instructions for claude.ai; CLI + skill for Claude Code.
import { store, local, saveLocal, getConvos, setConvos } from '../store.js';
import { esc, icon, empty, pill, modal, toast, copyText, download, pickFile, md, $, $$, ventureIcon } from '../ui.js';
import { parsePackets, planPacket, applyPacket, alreadyApplied, OPS } from '../core/packets.js';
import { buildBrief, PACKET_SPEC } from '../core/brief.js';
import { relTime, todayISO, truncate, norm, fmtDate } from '../core/util.js';
import { on } from '../actions.js';
import { edit } from '../schema.js';
import * as V from '../core/vault.js';

export const title = () => 'Claude Bridge';
export const crumbs = () => [{ label: 'Claude Bridge' }];

const TABS = [['import', 'Import & inbox'], ['setup', 'Connect Claude'], ['conversations', 'Conversation archive'], ['log', 'Update log']];

export function render(r) {
  const tab = r.q.tab || 'import';
  const inbox = store.all('inbox', i => i.status !== 'done').length;
  return `
  <div class="page-head">
    <div><div class="eyebrow">Claude integration</div><h1>The <em>bridge</em>.</h1><div class="sub">Claude reads your studio through the Brief and writes back through packets — on your Claude subscription, with no API credits.</div></div>
    <div class="actions"><button class="btn" data-a="copyBriefB">${icon('copy')} Copy Studio Brief</button><button class="btn primary" data-a="openImport">${icon('download')} Import from Claude</button></div>
  </div>
  <nav class="tabs">${TABS.map(([k, l]) => `<a href="#/bridge?tab=${k}" class="${tab === k ? 'on' : ''}">${l}${k === 'import' && inbox ? `<span class="count">${inbox}</span>` : ''}</a>`).join('')}</nav>
  ${(T[tab] || T.import)()}`;
}

const T = {
  import() {
    const inbox = store.all('inbox', i => i.status !== 'done').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const vs = store.ventures();
    return `<div class="grid g-main">
      <div class="col gap-l">
        <div class="card pad">
          <div class="row between wrap"><div class="upper faint">Paste a Claude reply</div><button class="btn sm" data-a="pasteClip">${icon('copy')} Paste from clipboard</button></div>
          <textarea class="input mt-s" id="bridgeText" rows="7" placeholder="Paste Claude's whole reply — the studio finds the \`\`\`venture-studio block(s) automatically."></textarea>
          <div class="row mt-s"><span class="faint small grow" id="bridgeDetect">Waiting for a packet…</span><button class="btn" data-a="bridgeToInbox">Save as inbox note</button><button class="btn primary" data-a="bridgeReview">Review & apply</button></div>
        </div>
        <div class="card">
          <div class="card-head"><h3>Inbox</h3><span class="faint small">captured thoughts, shared text — triage into the right place</span></div>
          <div class="card-body">${inbox.length ? `<div class="list">${inbox.map(i => `
            <div class="li" style="align-items:flex-start">
              <div class="grow" style="min-width:0"><div class="small" style="white-space:pre-wrap">${esc(truncate(i.text, 500))}</div><div class="meta mt-s">${relTime(i.createdAt)} · ${esc(i.source || 'capture')}${i.ventureId ? ' · ' + esc(V.ventureName(store.vault, i.ventureId)) : ''}</div></div>
              <div class="row gap-s" style="flex-wrap:wrap;justify-content:flex-end;max-width:240px">
                ${parsePackets(i.text).length ? `<button class="btn sm primary" data-a="inboxApply" data-id="${i.id}">Apply packet</button>` : ''}
                <button class="btn sm" data-a="triage" data-id="${i.id}" data-to="task">Task</button><button class="btn sm" data-a="triage" data-id="${i.id}" data-to="note">Note</button><button class="btn sm" data-a="triage" data-id="${i.id}" data-to="idea">Idea</button><button class="btn sm" data-a="triage" data-id="${i.id}" data-to="memory">Memory</button><button class="btn sm ghost icon" data-a="triageDone" data-id="${i.id}" title="Dismiss">${icon('check')}</button>
              </div>
            </div>`).join('')}</div>` : `<div class="faint small">Inbox zero.</div>`}</div>
        </div>
      </div>
      <div class="col gap-l">
        <div class="card pad"><div class="upper acc">The loop</div>
          <div class="steps mt">
            <div class="step"><div><b>Claude knows you</b><div class="small muted">Your Claude Project holds the Studio Brief + instructions.</div></div></div>
            <div class="step"><div><b>Work with Claude normally</b><div class="small muted">Then say <span class="mono">“push this to Venture Studio”</span>.</div></div></div>
            <div class="step"><div><b>Bring it home</b><div class="small muted">Paste here, share to the app (Android), or let Claude Code apply it directly.</div></div></div>
          </div>
          <a class="btn sm mt" href="#/bridge?tab=setup">Set it up</a>
        </div>
        <div class="card pad"><div class="upper faint">Brief freshness</div><div class="small mt-s">${local.briefCopiedAt ? `Last copied ${relTime(local.briefCopiedAt)}.` : 'Never copied yet.'} ${local.briefCopiedAt && (Date.now() - new Date(local.briefCopiedAt)) > 7 * 864e5 ? '<span class="warn">Refresh your Claude Project’s copy.</span>' : ''}</div><div class="row mt-s"><button class="btn sm" data-a="copyBriefB">${icon('copy')} Copy</button><button class="btn sm" data-a="dlBriefB">${icon('download')} Download .md</button></div></div>
        <div class="card pad"><div class="upper faint">Supported changes</div><div class="chips mt-s">${Object.keys(OPS).map(k => `<span class="tag" title="${esc(OPS[k])}">${k}</span>`).join('')}</div></div>
      </div>
    </div>`;
  },

  setup() {
    const code = local.syncCode;
    const instructions = projectInstructions();
    return `<div class="grid g2">
      <div class="card pad">
        <div class="row">${icon('claude').replace('<svg', '<svg style="width:22px;height:22px;color:var(--accent)"')}<h2 class="serif" style="margin:0;font-size:24px;font-weight:400">Claude app & claude.ai</h2></div>
        <div class="small muted mt-s">Works on desktop, web and your phone. One-time setup, ~3 minutes.</div>
        <div class="steps mt">
          <div class="step"><div><b>Create a Project</b> named “Venture Studio” at <a class="link" href="https://claude.ai/projects" target="_blank" rel="noopener">claude.ai/projects</a>.</div></div>
          <div class="step"><div><b>Paste the Project instructions</b><div class="row mt-s"><button class="btn sm primary" data-a="copyInstr">${icon('copy')} Copy instructions</button></div></div></div>
          <div class="step"><div><b>Add your Studio Brief</b> as a project file (download the .md and upload it, or paste as text). Refresh it weekly — the app reminds you.<div class="row mt-s"><button class="btn sm" data-a="dlBriefB">${icon('download')} Download brief</button><button class="btn sm" data-a="copyBriefB">${icon('copy')} Copy brief</button></div></div></div>
          <div class="step"><div><b>Use it.</b> In any project chat say <span class="mono">“push this to Venture Studio”</span>. Copy the reply and paste it into Import — or on Android, tap Share → Venture Studio.</div></div>
        </div>
        <details class="mt"><summary class="small muted" style="cursor:pointer">Preview instructions</summary><div class="codebox mt-s">${esc(instructions)}</div></details>
      </div>
      <div class="card pad">
        <div class="row">${icon('bolt').replace('<svg', '<svg style="width:22px;height:22px;color:var(--accent)"')}<h2 class="serif" style="margin:0;font-size:24px;font-weight:400">Claude Code</h2></div>
        <div class="small muted mt-s">Claude Code reads and writes your synced studio directly via a tiny CLI and skill — so “push this to Venture Studio” just works, no copy-paste.</div>
        ${code ? `<div class="steps mt">
          <div class="step"><div><b>Connect the CLI</b> (once per computer) from the Venture Studio folder:<div class="codebox mt-s">node tools/vs.mjs login ${esc(code.slice(0, 14))}…</div><button class="btn sm mt-s" data-a="copyLogin">${icon('copy')} Copy full command</button><div class="tiny faint mt-s">Contains your sync code — keep it private.</div></div></div>
          <div class="step"><div><b>Install the skill</b> so every Claude Code session knows how:<div class="codebox mt-s">node tools/vs.mjs install-skill</div></div></div>
          <div class="step"><div><b>Try it</b> in any Claude Code session: <span class="mono">“What should I focus on in Venture Studio this week?”</span> or <span class="mono">“push this decision to Venture Studio”</span>.</div></div>
        </div>` : `<div class="card pad mt" style="background:var(--bg-2)"><div class="small">Claude Code connects through sync. <a class="link" href="#/settings">Turn on sync first</a> — it takes two minutes and also links your phone and laptop.</div></div>`}
        <div class="divider"></div>
        <div class="upper faint">Without sync</div><div class="small muted mt-s">Claude Code can also emit packets you paste here, exactly like claude.ai.</div>
      </div>
      <div class="card pad">
        <div class="upper faint">Android</div><div class="small muted mt-s">Install the app to your home screen, then in the Claude app long-press a reply → Share → <b>Venture Studio</b>. Packets open straight into review; plain text lands in your inbox.</div>
      </div>
      <div class="card pad">
        <div class="upper faint">iPhone</div><div class="small muted mt-s">iOS doesn’t let web apps receive shares, so: copy Claude’s reply → open Venture Studio → Capture (+) → paste, or Bridge → <i>Paste from clipboard</i>. The packet is detected automatically.</div>
      </div>
    </div>`;
  },

  conversations() {
    return `<div id="convoRoot"><div class="faint small">Loading archive…</div></div>`;
  },

  log() {
    const acts = store.all('activity', a => a.kind === 'claude').sort((a, b) => (b.at || '').localeCompare(a.at || ''));
    return `<div class="card pad">${acts.length ? `<div class="timeline">${acts.map(a => `<div class="tl-item done"><div class="tl-date">${new Date(a.at).toLocaleString()} · ${esc(a.source || 'claude')}</div><div class="small">${esc(a.text)}</div></div>`).join('')}</div>` : empty('No Claude updates yet', 'Applied packets are logged here.')}</div>`;
  },
};

function projectInstructions() {
  return `You are my venture advisor and chief of staff inside my Personal Venture Studio — a private app where I manage all my ventures, projects, research, ideas and experiences.

The attached "Venture Studio Brief" is my live context: who I am, every venture with its status, metrics, goals, decisions, assumptions and open tasks, plus my idea pipeline, theses and memories. Treat it as ground truth; don't ask me to re-explain what's in it. If it seems stale or contradicts what I say, trust me and note what to update.

How to help me:
- Be direct and specific. Challenge my assumptions, point out when my actions don't match my stated priorities, and prefer concrete next steps with dates.
- Think like an experienced founder, product strategist and investor.
- When we reach decisions, insights, plans or facts worth keeping, offer to push them to the studio.

${PACKET_SPEC}`;
}

// ---------------- import review ----------------
export function openImport(text = '') {
  const packets = parsePackets(text);
  if (!packets.length) {
    const m = modal({ title: 'Import from Claude', wide: true, body: `<textarea class="input" id="impText" rows="10" placeholder="Paste Claude's reply here">${esc(text)}</textarea><div class="small faint mt-s" id="impMsg">${text ? 'No venture-studio block found in that text.' : 'The studio looks for a ```venture-studio block.'}</div>`, foot: `<button class="btn" data-clip>${icon('copy')} Paste from clipboard</button><span class="grow"></span><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-next>Review</button>` });
    const go = () => { const t = $('#impText', m.el).value; if (parsePackets(t).length) { m.close(); openImport(t); } else $('#impMsg', m.el).innerHTML = '<span class="neg">No packet found.</span> Ask Claude to “push this to Venture Studio” so it includes the block.'; };
    m.el.querySelector('[data-next]').onclick = go;
    m.el.querySelector('[data-clip]').onclick = async () => { try { $('#impText', m.el).value = await navigator.clipboard.readText(); go(); } catch { toast('Clipboard access was blocked — paste manually', { error: true }); } };
    return;
  }
  const vs = store.ventures();
  const allOps = packets.flatMap((p, pi) => planPacket(store.vault, p).map(s => ({ ...s, pi })));
  const dupes = packets.filter(p => alreadyApplied(store.vault, p)).length;
  const m = modal({
    title: 'Review Claude’s update', wide: true,
    body: `${dupes ? `<div class="card pad mb" style="border-color:rgba(232,197,111,.35);padding:12px 14px"><span class="warn small">${dupes === packets.length ? 'This update was already applied before.' : 'Part of this was already applied before.'} Applying again would create duplicates.</span></div>` : ''}
      ${packets.map(p => p.summary).filter(Boolean).map(s => `<div class="quote mb" style="font-size:18px">${esc(s)}</div>`).join('')}
      <div class="list">${allOps.map((s, k) => `
        <div class="li" style="align-items:flex-start">
          <input type="checkbox" checked data-k="${k}" style="accent-color:var(--accent);margin-top:4px">
          <div class="grow" style="min-width:0">
            <div class="row gap-s"><span class="tag">${esc(s.op.op)}</span><span class="small" style="font-weight:500">${esc(s.label)}</span></div>
            ${s.op.body || s.op.rationale || s.op.summary ? `<div class="tiny muted mt-s">${esc(truncate(s.op.body || s.op.rationale || s.op.summary, 220))}</div>` : ''}
            ${s.needsVenture ? `<div class="row mt-s"><span class="tiny warn">Venture “${esc(s.ventureName)}” not found →</span><select class="input" data-vmap="${k}" style="height:30px;width:auto;font-size:12.5px"><option value="__new">Create “${esc(s.ventureName)}”</option><option value="__none">Don’t link to a venture</option>${vs.map(v => `<option value="${v.id}">${esc(v.name)}</option>`).join('')}</select></div>` : ''}
          </div>
        </div>`).join('')}</div>`,
    foot: `<span class="faint small">${allOps.length} change${allOps.length === 1 ? '' : 's'} from ${packets.length} packet${packets.length === 1 ? '' : 's'}</span><span class="grow"></span><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-apply>${icon('check')} Apply</button>`,
  });
  m.el.querySelector('[data-apply]').onclick = () => {
    let ok = 0, fail = [];
    store.mutate(vault => {
      packets.forEach((p, pi) => {
        const skip = new Set(), ventureMap = {};
        allOps.forEach((s, k) => {
          if (s.pi !== pi) return;
          if (!m.el.querySelector(`[data-k="${k}"]`).checked) skip.add(s.index);
          const sel = m.el.querySelector(`[data-vmap="${k}"]`);
          if (sel) ventureMap[s.index] = sel.value;
        });
        if (skip.size === p.ops.length) return;
        const res = applyPacket(vault, p, { skip, ventureMap, source: 'claude' });
        ok += res.filter(r => r.ok).length; fail.push(...res.filter(r => !r.ok));
      });
    });
    m.close();
    toast(`Applied ${ok} change${ok === 1 ? '' : 's'}${fail.length ? ` · ${fail.length} skipped: ${fail[0].error}` : ''}`, { error: !!fail.length, ms: 5000 });
    return true;
  };
}

export function copyBrief() {
  saveLocal({ briefCopiedAt: new Date().toISOString() });
  return copyText(buildBrief(store.vault), 'Studio Brief copied — paste it into your Claude Project');
}

// ---------------- actions ----------------
on('openImport', () => openImport(''));
on('copyBriefB', () => copyBrief());
on('dlBriefB', () => { saveLocal({ briefCopiedAt: new Date().toISOString() }); download(`Venture Studio Brief ${todayISO()}.md`, buildBrief(store.vault), 'text/markdown'); });
on('copyInstr', () => copyText(projectInstructions(), 'Project instructions copied'));
on('copyLogin', () => copyText(`node tools/vs.mjs login ${local.syncCode}`, 'Command copied'));
on('pasteClip', async () => {
  try { const t = await navigator.clipboard.readText(); const ta = document.getElementById('bridgeText'); if (ta) { ta.value = t; ta.dispatchEvent(new Event('input')); } }
  catch { toast('Clipboard access was blocked — long-press and paste instead', { error: true }); }
});
on('bridgeReview', () => { const t = document.getElementById('bridgeText')?.value || ''; openImport(t); });
on('bridgeToInbox', () => { const ta = document.getElementById('bridgeText'); const t = ta?.value.trim(); if (!t) return; store.add('inbox', { text: t, status: 'new', source: 'paste' }); toast('Saved to inbox'); });
on('inboxApply', el => { const i = store.one(el.dataset.id); if (!i) return; openImport(i.text); store.update(i.id, { status: 'done' }); });
on('triageDone', el => store.update(el.dataset.id, { status: 'done' }));
on('triage', el => {
  const i = store.one(el.dataset.id); if (!i) return;
  const [first, ...rest] = i.text.split('\n');
  const body = rest.join('\n').trim();
  const preset = {
    task: { title: truncate(first, 140), notes: body, ventureId: i.ventureId },
    note: { title: truncate(first, 100), body: body || i.text, ventureId: i.ventureId },
    idea: { title: truncate(first, 100), notes: body || i.text },
    memory: { title: truncate(first, 120), body, ventureId: i.ventureId },
  }[el.dataset.to];
  const m = edit(el.dataset.to, null, preset);
  // When the editor saves, mark the inbox item done.
  const btn = m.el.querySelector('[data-save]');
  btn.addEventListener('click', () => setTimeout(() => { if (!document.body.contains(m.el)) store.update(i.id, { status: 'done' }); }, 0));
});

// ---------------- conversation archive ----------------
let cq = '';
export async function after(el, r) {
  const ta = el.querySelector('#bridgeText');
  if (ta) ta.addEventListener('input', () => {
    const p = parsePackets(ta.value);
    el.querySelector('#bridgeDetect').innerHTML = p.length ? `<span class="pos">✓ ${p.reduce((a, x) => a + x.ops.length, 0)} change${p.length ? 's' : ''} detected</span>` : ta.value.trim() ? 'No packet found — you can still save it to the inbox.' : 'Waiting for a packet…';
  });
  const root = el.querySelector('#convoRoot');
  if (!root) return;
  const convos = await getConvos();
  const vs = store.ventures();
  let list = convos;
  if (cq) { const n = norm(cq); list = convos.filter(c => norm(c.name + ' ' + c.preview).includes(n) || c.messages.some(mm => norm(mm.t).includes(n))); }
  const withPk = convos.filter(c => c.packets > 0).length;
  root.innerHTML = `
    <div class="card pad mb"><div class="row wrap gap-l"><div class="grow" style="min-width:260px"><div class="upper faint">Import your Claude history</div>
      <div class="small muted mt-s">Use Claude’s official export: <b>Settings → Privacy → Export data</b>. You’ll get an email with a .zip — import the zip (or the <span class="mono">conversations.json</span> inside it). It stays on this device only and is searchable here; packets inside old chats can be applied, and conversations are matched to your ventures.</div></div>
      <div class="col" style="align-items:flex-end"><button class="btn primary" data-a="importConvos">${icon('upload')} Import export file</button>${convos.length ? `<button class="btn ghost sm danger" data-a="clearConvos">Clear archive</button>` : ''}</div></div></div>
    ${convos.length ? `<div class="row wrap mb"><input class="input" id="cq" style="max-width:320px" placeholder="Search ${convos.length} conversations…" value="${esc(cq)}"><span class="faint small">${withPk} contain packets</span></div>
    <div class="card" style="padding:8px 10px"><div class="list">${list.slice(0, 150).map(c => {
      const matched = vs.filter(v => (c.ventureHits || []).includes(v.id));
      return `<div class="li click" data-a="openConvo" data-id="${esc(c.id)}"><div class="grow" style="min-width:0"><div class="title ellipsis">${esc(c.name || 'Untitled')}</div><div class="meta ellipsis">${fmtDate(c.updated?.slice(0, 10))} · ${c.messages.length} messages · ${esc(truncate(c.preview, 90))}</div></div><div class="row gap-s">${matched.slice(0, 3).map(v => `<span class="dot" title="${esc(v.name)}" style="--c:${v.color || 'var(--accent)'}"></span>`).join('')}${c.packets ? pill(c.packets + ' packet' + (c.packets > 1 ? 's' : ''), 'acc') : ''}</div></div>`;
    }).join('') || '<div class="faint small" style="padding:12px">No matches.</div>'}</div></div>` : ''}`;
  const qi = root.querySelector('#cq');
  if (qi) qi.addEventListener('input', () => { cq = qi.value; clearTimeout(qi._t); qi._t = setTimeout(async () => { await after(el, r); const n = el.querySelector('#cq'); n?.focus(); n?.setSelectionRange(n.value.length, n.value.length); }, 300); });
}

async function readExportFile(file) {
  if (/\.zip$/i.test(file.name)) {
    const { unzipSync, strFromU8 } = await import('https://cdn.jsdelivr.net/npm/fflate@0.8.2/esm/browser.js');
    const files = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: f => /conversations\.json$/i.test(f.name) });
    const key = Object.keys(files)[0];
    if (!key) throw new Error('No conversations.json inside that zip.');
    return JSON.parse(strFromU8(files[key]));
  }
  return JSON.parse(await file.text());
}

on('importConvos', async () => {
  const file = await pickFile('.json,.zip,application/json,application/zip');
  if (!file) return;
  try {
    toast('Reading export…');
    const raw = await readExportFile(file);
    const arr = Array.isArray(raw) ? raw : raw.conversations || [];
    const vs = store.ventures();
    const existing = new Map((await getConvos()).map(c => [c.id, c]));
    let added = 0;
    for (const c of arr) {
      const msgs = (c.chat_messages || c.messages || []).map(mm => ({
        s: mm.sender || mm.role || '?',
        t: (mm.text || (Array.isArray(mm.content) ? mm.content.filter(x => x.type === 'text').map(x => x.text).join('\n') : '') || '').slice(0, 40000),
        at: mm.created_at || '',
      })).filter(mm => mm.t);
      if (!msgs.length) continue;
      const all = msgs.map(mm => mm.t).join('\n');
      const lower = norm(all);
      const ventureHits = vs.filter(v => [v.name, ...(v.aliases || [])].some(n => n && n.length > 2 && lower.includes(norm(n)))).map(v => v.id);
      const packets = msgs.filter(mm => mm.s === 'assistant').reduce((a, mm) => a + parsePackets(mm.t).length, 0);
      const id = c.uuid || c.id || (c.name + c.created_at);
      if (!existing.has(id)) added++;
      existing.set(id, { id, name: c.name || c.title || 'Untitled', created: c.created_at, updated: c.updated_at || c.created_at, messages: msgs, preview: msgs[0].t.slice(0, 200), ventureHits, packets });
    }
    const out = [...existing.values()].sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
    await setConvos(out);
    toast(`Imported ${added} new conversation${added === 1 ? '' : 's'} (${out.length} total)`);
    store.emit('ui');
  } catch (e) { toast('Import failed: ' + e.message, { error: true, ms: 6000 }); }
});
on('clearConvos', async () => { const { confirmBox } = await import('../ui.js'); if (await confirmBox('Remove the conversation archive from this device?', { ok: 'Clear' })) { await setConvos([]); store.emit('ui'); } });
on('openConvo', async el => {
  const c = (await getConvos()).find(x => x.id === el.dataset.id); if (!c) return;
  const m = modal({
    title: esc(c.name), wide: true,
    body: `<div class="faint small mb">${fmtDate(c.created?.slice(0, 10))} · ${c.messages.length} messages</div>
      <div class="col gap-l" style="max-height:58vh;overflow:auto">${c.messages.map((mm, i) => `<div><div class="upper ${mm.s === 'human' || mm.s === 'user' ? 'faint' : 'acc'}">${mm.s === 'human' || mm.s === 'user' ? 'You' : 'Claude'}</div><div class="prose small mt-s">${md(truncate(mm.t, 6000))}</div>${mm.s === 'assistant' && parsePackets(mm.t).length ? `<button class="btn sm primary mt-s" data-pk="${i}">${icon('download')} Apply packet from this message</button>` : ''}</div>`).join('')}</div>`,
    foot: `<button class="btn" data-note>${icon('note')} Save as note</button><span class="grow"></span><button class="btn" data-ask>${icon('claude')} Ask Claude to distill it</button>`,
  });
  m.el.querySelectorAll('[data-pk]').forEach(b => b.onclick = () => { m.close(); openImport(c.messages[Number(b.dataset.pk)].t); });
  m.el.querySelector('[data-note]').onclick = () => { m.close(); edit('note', null, { title: c.name, body: c.messages.map(mm => `**${mm.s === 'assistant' ? 'Claude' : 'Me'}:** ${truncate(mm.t, 1500)}`).join('\n\n').slice(0, 20000), ventureId: c.ventureHits?.[0] || '', tags: ['claude-chat'] }); };
  m.el.querySelector('[data-ask]').onclick = async () => {
    const txt = c.messages.map(mm => `${mm.s === 'assistant' ? 'Claude' : 'Me'}: ${truncate(mm.t, 3000)}`).join('\n\n').slice(0, 60000);
    await copyText(`Below is a past conversation of ours titled "${c.name}". Distill what's worth keeping in my Venture Studio — decisions (with rationale), facts about me, ideas, research findings, and open tasks — and output it as a venture-studio packet.\n\n${PACKET_SPEC}\n\n---\n${txt}`, 'Distill prompt copied — paste into Claude');
    window.open('https://claude.ai/new', '_blank', 'noopener');
  };
});
