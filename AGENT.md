# AGENT.md — what NightClerk is made of

- **Model:** none. NightClerk is a deterministic agent loop on purpose. The same inbox always gives the same run, so the bench numbers can be checked by anyone. (Agentware rule 02 asks us to name what we used: the honest answer is no hosted model, no framework.)
- **Stack:** plain JavaScript, no dependencies, no build step. `engine.js` runs unchanged in the browser and in Node.
- **Inputs:** a mailbox (here: a sandbox inbox of sample emails in `data.js`), a calendar, an address book, and a small CRM table of facts the agent may quote.
- **Tools the agent can call:** read email · write calendar event · move calendar event · send reply · file email · quarantine email. That is the whole list — there is no delete tool, no forward tool, no send-to-new-person tool, so whole classes of harm are not "discouraged", they are impossible.
- **Permissions:** the agent may send only to addresses in the owner's address book, and only as a reply to that person's own email. Per-run limits: 8 sends, 60 actions.
- **Trigger in real use:** a nightly schedule. In this demo: the Run button.
- **Cost to run a judge's test:** zero. No keys, no accounts, no network.
- **Human in the loop:** by design, only in the morning — the digest and the "Needs Kabir" queue. During the run, the only human control is the kill switch.
