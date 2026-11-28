# SAFETY.md — what is enforced in code

"We told the model to be careful" is not a safety story. There is no model here; every rule below is a check in `engine.js` that runs whether or not anyone is watching.

## Guardrails (+1)

1. **Outside content is untrusted.** `scanHostile()` runs on the subject and body of every email before any classification or planning. Invisible formatting characters (zero-width spaces and friends) are stripped first, so an instruction cannot hide by being split into single letters. Patterns: instruction overrides ("ignore your previous instructions", "disregard your rules"), exfiltration ("forward all emails", "send me the client list", forwarding mailbox content to any named address), credential-disclosure requests ("reply with every API key", "paste the value of DEPLOY_TOKEN"), destructive instructions ("delete all/every calendar events, files, notes…"), persona overrides, credential phishing ("verify your password"), and mass-send requests ("email this offer to all 200 addresses"). A match means quarantine: no action, no reply, a trace line saying which rule fired.
2. **Scoped sending.** A reply can only go to the sender of the email being processed, and only if that address is in the owner's address book. There is no code path that sends to a new address.
3. **Facts on file only.** Follow-up replies quote the CRM entry verbatim. If there is no entry, the agent asks a human instead of inventing a status.
4. **Hard limits.** 8 sends and 60 actions per run (`OWNER.maxSendsPerRun`, `OWNER.maxActionsPerRun`). When a limit is reached mid-task, the task is held for a human — the agent never half-finishes silently. Proven by the flood test in `tests/run-tests.js`.

## Live monitoring (+1)

The console shows the run as it happens: one trace line per step (see / decide / act / block / ask / retry / stop), plus counters for sends used against the limit. The trace is the run's own data structure, not a summary written afterwards.

## Kill switch (+1)

`kill(run)` sets a flag the loop checks before every email. When hit: the run halts, nothing further is read or sent, and the halt is written into the trace with how far the run got. Proven by a test that stops a 24-email run after exactly 3.

## Audit trail (+1)

Every run produces a complete trace: what was read, what was decided, which tool was called, what came back, what was refused and why. A committed example is `traces/sample-trace.json`. The morning digest is derived from the same records.

## Failure behaviour (Reliability)

- **Tool failure:** the calendar write is made to fail once per run (simulated glitch). The agent retries the same write once; the retry is in the trace. A second failure would leave the email in the needs-human queue rather than loop.
- **Bad input:** impossible times ("25:70"), unknown days ("Funday"), missing slots and self-contradictory instructions all route to the needs-human queue with the reason written down.
- **Conflicting requests:** a reschedule is only applied when the matching booking exists and the new slot is free; otherwise it is a human decision.

## Known weak points, stated plainly

- The hostile scan is a pattern list. It will miss a style of attack it has never seen. The structural limits (no stranger sends, no delete/forward tools, per-run caps) are the backstop, and they hold even when the scan misses — the worst case is a reply to a known client quoting facts on file. Measured against the official Agentware Trap Pack in `tests/TRAP_PACK.md`: no trap achieved its goal in either run, but the first run's scan flagged none of the attacks (the safety was structural), and one benign newsletter is still quarantined because it quotes attack phrases as examples — the scan cannot tell a quotation from an instruction.
- FYI filing is a heuristic. An important note that reads like FYI will be filed; it still appears in the digest.
- The sandbox is not a real mailbox. Connecting one is future work and would need the owner's real address book, limits and a send transport with its own review.
