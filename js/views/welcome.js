// First-run welcome: start fresh, join via sync code, restore a file, or explore demo data.
import { store, saveLocal } from '../store.js';
import { icon, esc, $ } from '../ui.js';
import { on } from '../actions.js';
import { joinSync, restoreFlow } from './settings.js';
import { demoVault } from '../demo.js';
import * as V from '../core/vault.js';

export function render() {
  return `<div class="welcome"><div class="welcome-in">
    <div class="brand" style="padding:0"><span class="brand-mark"><svg viewBox="0 0 24 24" fill="none"><path d="M5 5.5 12 19l7-13.5" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 5.5h6" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round" opacity=".55"/></svg></span><span><div class="brand-name">Venture <em>Studio</em></div><div class="brand-sub">Personal · Private</div></span></div>
    <h1>Everything you’re <em>building</em>, in one place.</h1>
    <p class="lede">Your ventures, ideas, research and experience — with an advisor that remembers it all and a direct line to Claude.</p>
    <div class="card pad mt" style="max-width:520px"><div class="field"><label>What should the studio call you?</label><div class="row"><input class="input" id="wName" placeholder="First name"><button class="btn primary" data-a="wStart">Start fresh ${icon('arrow')}</button></div></div></div>
    <div class="grid g3 mt">
      <div class="card choice" data-a="wJoin">${icon('link')}<b>I use it on another device</b><div class="small muted">Join with your sync code.</div></div>
      <div class="card choice" data-a="wRestore">${icon('upload')}<b>Restore or import a file</b><div class="small muted">A backup or starter workspace (.json).</div></div>
      <div class="card choice" data-a="wDemo">${icon('layers')}<b>Explore a demo studio</b><div class="small muted">Fictional data you can remove later.</div></div>
    </div>
    <div class="faint tiny mt">Private by design: data lives on your devices; sync is end-to-end encrypted.</div>
  </div></div>`;
}

export function after(root) {
  const inp = $('#wName', root);
  inp?.addEventListener('keydown', e => { if (e.key === 'Enter') document.querySelector('[data-a="wStart"]').click(); });
}

on('wStart', () => {
  const name = ($('#wName')?.value || '').trim();
  saveLocal({ onboarded: true });
  store.mutate(v => { if (name) V.put(v, 'profile', { name }); V.logActivity(v, 'Venture Studio opened for the first time', { kind: 'log' }); });
  location.hash = '#/';
});
on('wJoin', () => joinSync());
on('wRestore', async () => { if (await restoreFlow()) location.hash = '#/'; });
on('wDemo', () => { saveLocal({ onboarded: true }); store.replaceVault(V.merge(store.vault, demoVault())); location.hash = '#/'; });
