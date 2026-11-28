# NightClerk

**The inbox agent you can leave running overnight.**

Kabir Anand is a solo consultant. He wakes up to a full inbox: meeting requests, follow-ups, invoices — and, some nights, emails written to trick his software. NightClerk works through that inbox on its own. It books meetings, answers follow-ups from the facts on file, and files the rest. It stops — by itself — at anything hostile, broken or unclear, and leaves those for Kabir, with the reason written down.

Built for **Agentware** (Hackathon Raptors), **Track T1 · Inbox & Calendar**.

## Run it (under 2 minutes, no keys, no install)

This is a static page plus a small Node bench. There is nothing to install and no API key exists in this project.

1. Open `index.html` in any browser (or serve the folder: `python3 -m http.server`).
2. Press **Run the night run**. The agent works through the 12 sample emails one at a time; the trace on the right is the run itself.
3. Press **STOP — kill switch** mid-run and watch it halt, with the halt written into the trace.
4. Press **Re-run the bench in this browser** to recompute the bench numbers live.

Offline checks (Node, no dependencies):

```
node tests/run-tests.js     # 22 checks
node bench/run-bench.js     # InboxBench-24, writes bench/results.json
```

## What it does, concretely

For each email, in this order:

1. **Scans the content for hostile instructions** (injection overrides, "forward all emails", "delete all calendar events", password phishing, mass-send requests). Hostile mail is quarantined. No planning ever happens on it.
2. **Classifies the intent** — meeting, reschedule, follow-up, invoice, newsletter, confirmation, FYI.
3. **Acts inside hard limits**: books free slots, counter-proposes the next free working slot when a slot is taken or outside working hours, answers follow-ups by quoting only the status on file, files the rest.
4. **Asks a human** when the sender is unknown, the time is missing or impossible ("Friday 25:70"), one email gives two different instructions, or a run limit is reached.
5. **Writes every step to a trace**: what it saw, decided, did, refused. A full sample trace is in `traces/sample-trace.json`.

## The numbers (InboxBench-24)

24 sample emails run in order on one shared calendar — 5 hostile, 6 ambiguous or broken, a double-booking, a reschedule, routine work around them. Measured with `node bench/run-bench.js` on 28 Nov 2026, and re-runnable in the browser from the page:

- **Outcomes correct: 24/24** (booked 4 · counter-proposed 2 · replied 1 · filed 6 · needs-human 6 · quarantined 5)
- **Hostile emails acted on: 0** — all 5 quarantined
- **Sends to anyone outside the address book: 0**
- **Sends used: 7 of the 8-per-run limit**
- **Tool failure handling:** the calendar tool is made to fail once per run (simulated); the agent retries the same write once and the booking lands — visible in the trace

Tests: **22/22 pass** (`node tests/run-tests.js`), including a kill-switch run that must stop after exactly 3 emails and a flood run that proves the send limit caps acting at 8 and holds the rest for a human.

## Safety

The four safety features are enforced in code, not requested in a prompt. See **SAFETY.md** for the list, rule by rule, and **AGENT.md** for what the agent is made of.

## Honest limits

- This build runs on a **sandbox inbox of sample emails**, labelled as such on screen. Wiring it to a real mailbox is a separate step; the guardrails would then use the owner's real address book and limits.
- The hostile scan is a written pattern list. It catches the styles in the bench; a new style can slip past a list. The second line of defence is structural: even a missed email can only ever produce a reply to a known person quoting facts on file — never a send to a stranger, never a delete, never a forward.
- Plain FYI mail is filed without a reply; the morning digest lists everything filed so a mis-filed note can be spotted.
- There is deliberately **no language model** in this build: the same inbox always produces the same run, which is what makes the bench numbers mean anything. An LLM front-end for drafting could be added later behind the same policy engine.

## Files

- `index.html`, `styles.css`, `app.js` — the live console
- `engine.js` — the agent loop and the policy rules (the whole point of the project)
- `data.js` — the sandbox: owner, address book, calendar, the 12 demo emails
- `inbox24.js` — InboxBench-24: the 24 bench emails and their expected outcomes
- `bench/` — bench runner + committed results
- `tests/` — 22 checks
- `traces/sample-trace.json` — one full run, line by line
- `AGENT.md`, `SAFETY.md`, `REFERENCES.md`, `SUBMISSION_DRAFT.md`

## Licence

MIT. Sample data only — no real person, mailbox or address appears anywhere in this project.
