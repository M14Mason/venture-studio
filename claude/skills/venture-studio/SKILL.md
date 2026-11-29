---
name: venture-studio
description: Read from and write to the user's Personal Venture Studio (their private hub of ventures, projects, tasks, decisions, research, ideas and memory). Use when the user says "push this to Venture Studio", "save/log this to the studio", "remember this", asks what they should focus on, or asks about the status of any of their ventures, projects, businesses, apps or internships — or when context about their projects would materially improve an answer.
---

# Venture Studio

The user's studio is an encrypted, synced vault. A local CLI reads and writes it:

```
node "{{CLI}}" <command>
```

## Reading context (do this before advising)
- `context` — the full Studio Brief (profile, memories, every venture, ideas, theses, flags). Read it when the user asks for advice, priorities, or anything about their work.
- `context "<venture name>"` — deep context for one venture.
- `status` — focus ranking and open flags.
- `list <type> [venture]` — types: venture, task, milestone, goal, note, decision, assumption, metric, idea, problem, research, memory, person, campaign, content, experiment.

Treat the brief as ground truth about the user's projects; don't ask them to re-explain what's in it.

## Writing ("push this to Venture Studio")
1. Distill what's worth keeping from the conversation: decisions (with rationale and alternatives), tasks (with due dates), notes, research findings, ideas, durable facts about the user (memory), metrics, milestones, log entries.
2. Write a packet to a temp file and apply it:

```
node "{{CLI}}" apply path/to/packet.md --dry   # preview
node "{{CLI}}" apply path/to/packet.md         # apply + sync
```

The file contains a fenced block:

````
```venture-studio
{"vs":1,"summary":"one line","ops":[
  {"op":"decision","venture":"Acme","title":"…","rationale":"…","alternatives":["…"],"confidence":"High"},
  {"op":"task","venture":"Acme","title":"…","due":"+3d","priority":"High"}
]}
```
````

Run `node "{{CLI}}" spec` for every op and field. Use exact venture names from `context`; add `"createVenture": true` to an op only if the user wants a new venture created.

3. Report back in one or two lines what changed (the CLI prints it). The user's phone and other computers pick it up on their next sync.

## Rules
- Only push what was actually discussed or decided; never invent metrics or facts.
- Prefer several small precise ops over one giant note.
- Confirm with the user before pushing anything that deletes, reverses a past decision, or changes a venture's status/priority, unless they asked for exactly that.
- If the CLI says "Not connected", tell the user to run `node "{{CLI}}" login <sync code>` with the code from the app (Settings → Add another device).
