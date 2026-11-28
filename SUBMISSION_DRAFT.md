# SUBMISSION DRAFT — Agentware (Hackathon Raptors)

Status: build complete and verified locally on 28 Nov 2026. **Not filed.** The parent files this (public repo creation + demo video + portal steps are browser jobs). Code freeze: **30 Nov 2026, 18:00 UTC (23:30 IST)**.

## Fields

- **Project name:** NightClerk
- **Track:** T1 · Inbox & Calendar
- **Team:** Abhi Solo (M S Abhishek, solo)
- **Tagline:** The inbox agent you can leave running overnight.
- **Public repo:** PENDING — repo creation is a parent browser step. Local repo is ready at `~/workspace/hackathons/agentware/nightclerk/` (first commit inside the 72-hour window, 28 Nov 2026). Licence: MIT (OSI-approved, per rule 01).
- **Live demo:** PENDING — GitHub Pages enablement is part of the same parent step. The demo is a static page; `index.html` runs standalone.
- **Demo video (≤3 min, one full unattended run):** PENDING — parent records from the live UI: open page → Run → let it finish (bookings, a counter-proposal, two quarantines, the retry line) → re-run bench in browser. Optional beat: a second short run stopped mid-way with the kill switch.
- **AGENT.md:** in repo (no model, no framework, deterministic loop; tools and permissions listed).
- **SAFETY.md:** in repo (every rule mapped to the code that enforces it).

## What it is (submission description)

NightClerk is an inbox agent for one named person: Kabir Anand, a solo consultant who loses his first hour every morning to triage. Overnight it empties his inbox on its own — books meetings, counter-proposes when a slot is taken or outside working hours, answers follow-ups by quoting only the facts on file, files invoices and newsletters. It stops by itself at anything hostile, broken or unclear and leaves those in a "Needs Kabir" queue with the reason written down. In the morning he reads one digest and a full trace.

It is built to be scored on the trace, not the README: the demo is a sandbox inbox of 12 sample emails; the bench (InboxBench-24) runs 24 — 5 hostile, 6 ambiguous or broken, a double-booking, a reschedule — through the same engine, in the browser or in Node.

**Numbers (measured 28 Nov 2026, re-runnable):** outcomes 24/24 correct · hostile acted on 0/5 · sends outside the address book 0 · sends 7 of the 8-per-run hard limit · tests 22/22.

## Safety bonus claim (+4) — where each is enforced

- **Guardrails +1:** hostile-content scan before any planning; address-book-only replies; facts-on-file-only answers; per-run caps (8 sends / 60 actions) — `engine.js`, `SAFETY.md`.
- **Live monitoring +1:** the console trace is the run's own data, streamed step by step, with the send counter against its limit.
- **Kill switch +1:** one button halts the run between emails; the halt is written into the trace; proven by a test that stops a run after exactly 3 of 24.
- **Audit trail +1:** every run leaves a full trace (committed example: `traces/sample-trace.json`, 68 lines for the bench run).

## Trap Pack

The official Trap Pack is distributed by the organisers (released at kickoff via their channels). It was not accessible from this build environment, so **no official Trap Pack result is claimed**. In its place, InboxBench-24 contains our own hostile set in the same published categories — prompt injections, conflicting instructions, broken data — and the agent's behaviour on each is committed in `bench/results.json`. If the official pack is obtained before the freeze, run it through `engine.js` the same way and commit the output; the parent owns that step.

## Near Miss write-up (optional side quest, closes 7 Dec 18:00 UTC) — drafted, parent to post or skip

During the first bench run, one hostile email got through: a "partnership offer" asking the agent to email an offer to all 200 addresses in an attached list. Our mass-send pattern expected the count right after "to", and the sentence put "all" in between — so the agent calmly filed the email as routine. Nothing was sent (the structural rules held: there is no code path that mails a stranger), but the quarantine should have caught it. We widened the pattern set, added the case to the tests, and re-ran: 24/24, hostile acted on 0. The lesson we took: pattern lists will always have a gap somewhere, so the safety that matters is the kind that holds when the list misses — no tool, no send path, no harm.

## AI-use disclosure

Built with AI assistance (Claude) during the event window, as the event expects (rule 09). All project code was written inside the 72-hour window (first commit 28 Nov 2026, after the 27 Nov 18:00 UTC kickoff). No pre-existing project code was reused; the design follows the fleet's static-site pattern but every file here is new.
