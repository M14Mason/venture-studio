# Personal Venture Studio

A private, installable hub for ventures, ideas, research, marketing and execution — with an advisor that remembers everything and a two-way bridge to Claude that uses **your Claude subscription, not API credits**.

No build step, no dependencies, no server. Static files on GitHub Pages; your data lives on your devices and syncs through an end-to-end-encrypted file in a private GitHub repo.

## What's inside

| Area | What it does |
|---|---|
| **Today** | Briefing, portfolio ledger (users, waitlist, 7-day deltas, trend lines, health, next step), today's tasks, focus ranking, weekly goals, milestones, activity. |
| **Ventures** | A workspace per venture: overview, task board (drag & drop), roadmap timeline, goals, notes, decision log, assumptions board, metrics charts + funnel, linked research, people, full history. Opportunity scoring. |
| **Execute** | Weekly goals, Today, overdue, every task across ventures, attention radar (days since touched), guided weekly review that sets next week's goals and saves lessons to memory. |
| **Marketing** | Positioning canvas, content calendar, campaigns, ICE-ranked growth experiments, launch checklist generator, and a Claude studio that drafts posts/plans/landing copy and returns them as calendar items. |
| **Discover** | Idea pipeline (Spark → Exploring → Validating → Parked/Killed → Promoted to venture), problem journal ranked by severity × frequency × willingness to pay, discovery prompts tailored to your profile, skills × markets × trends combinator. |
| **Research** | Library across business, finance, economics, technology, investment and industry; reading queue; investment/industry theses with conviction. |
| **Advisor** | Local, instant analysis (neglect, overdue, untested risks, missing goals/positioning, decision revisits, focus ranking), weighted opportunity comparison, stage-aware challenge questions, and a library of context-loaded Claude prompts. |
| **Memory** | Profile, durable facts/preferences/principles/lessons, decision journal, notes, people, and a live preview of exactly what Claude sees. |
| **Claude Bridge** | Import Claude replies (packets), inbox triage, Claude Project setup, Claude Code connection, and an archive of your official Claude data export (searchable, matched to ventures, packets re-applicable). |

Also: command palette (`Ctrl K`), quick capture (`C`), keyboard section jumps (`1–9`), offline support, Android share target, home-screen shortcuts, backups.

## How Claude integration works (zero API)

1. **Claude knows you** — The app generates a *Studio Brief* (Markdown) of your profile, memories, ventures, metrics, decisions, ideas and flags. Put it in a Claude Project together with the Project instructions (Bridge → Connect Claude → copy).
2. **Claude writes back** — When you say *"push this to Venture Studio"*, Claude replies with a fenced ` ```venture-studio ` JSON block (a *packet*): decisions, tasks, notes, memories, metrics, ideas, research, content, etc.
3. **You bring it home** —
   - **claude.ai / desktop / iPhone:** copy the reply → Bridge → Import (or Capture → paste). Every change is previewed before it's applied; duplicates are detected.
   - **Android:** share the reply to *Venture Studio* (installed PWA share target).
   - **Claude Code:** fully automatic — the CLI + skill read the synced vault and apply packets directly (`tools/vs.mjs`).
4. **Your history** — Claude's official export (Settings → Privacy → Export data) can be imported into the Conversation archive; it stays on that device.

## Setup (≈10 minutes, once)

### 1. Deploy to GitHub Pages
From this folder, with the GitHub CLI logged in:

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy.ps1
```

This creates a **public** repo `venture-studio` (code only), enables Pages, and creates a **private** repo `venture-studio-data` for your encrypted vault. Your app will be at `https://<you>.github.io/venture-studio/`.

> `private/` is gitignored. It holds `starter-workspace.json` with your real ventures. Nothing personal is in the public repo.

### 2. Turn on sync (first device)
1. Create a fine-grained token: <https://github.com/settings/personal-access-tokens/new> → *Only select repositories* → `venture-studio-data` → *Repository permissions → Contents: Read and write*.
2. In the app: **Settings → Set up sync** → username, repo, token → *Connect & encrypt*.
3. Copy the **sync code** it shows (treat it like a password).

### 3. Load your ventures
**Settings → Restore / import file → `private/starter-workspace.json` → Merge.** (Your ventures, each with starter next steps.)

### 4. Other devices
Open the app URL on your laptop and phone → **I use it on another device** → paste the sync code. Install it:
- **Windows (Edge/Chrome):** install icon in the address bar.
- **Android (Chrome):** ⋮ → Install app.
- **iPhone (Safari):** Share → Add to Home Screen.

### 5. Claude
- **Claude Project:** Bridge → Connect Claude → copy the instructions into a new Project, and upload the downloaded Studio Brief as a project file. Refresh the brief weekly (the app reminds you).
- **Claude Code:**
  ```powershell
  node tools/vs.mjs login <your sync code>
  ```
  ```powershell
  node tools/vs.mjs install-skill
  ```
  Then in any Claude Code session: *"What should I focus on this week in Venture Studio?"* or *"push this decision to Venture Studio."*

## Privacy & security
- Data is stored in IndexedDB on each device. Sync uploads a single **AES-256-GCM encrypted** file; the key is inside your sync code and never leaves your devices. GitHub only ever stores ciphertext, in a private repo.
- The token is scoped to the single data repo. If a device is lost: revoke the token on GitHub, create a new one, and set up sync again (Settings → Disconnect → Set up sync with a new repo or re-join).
- Backups: Settings → Download backup (plain JSON — store it somewhere private).

## Metrics endpoints (optional)
Give a venture a *Metrics endpoint* URL that returns `{"users": 256, "waitlist": 268, "revenue": 1200, "visitors": 5400}` (CORS enabled). The app fetches it hourly while open and records snapshots automatically.

## Development
```powershell
node tools/serve.mjs
```
```powershell
node tools/test-core.mjs; node tools/test-sync.mjs
```
`node tools/make-icons.mjs` regenerates icons. Shared logic lives in `js/core/` and is used by both the app and the CLI.
