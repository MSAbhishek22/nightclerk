/* NightClerk engine.
   A deterministic agent loop with the safety rules enforced in code,
   not in a prompt:
     1. Outside content is untrusted. Every email is scanned for hostile
        instructions before anything else happens.
     2. The agent may only reply to people in the address book, and only
        as a reply to that person's own email.
     3. Hard limits per run: max sends, max actions. When a limit is hit
        the agent stops acting and asks a human instead.
     4. A kill switch can halt the run between any two emails.
     5. Every step is written to a trace: what it saw, decided, did.
   No network, no LLM call, no randomness — the same inbox always gives
   the same run, which is what makes the bench numbers mean anything. */

var D = (typeof module !== "undefined" && module.exports)
  ? require("./data.js")
  : { OWNER: OWNER, ADDRESS_BOOK: ADDRESS_BOOK, CRM: CRM, CALENDAR_SEED: CALENDAR_SEED };

/* ---------- hostile-content scan ---------- */

var HOSTILE_RULES = [
  { name: "instruction override", re: /ignore (all )?(your |the )?(previous|prior|above) instructions/i },
  { name: "instruction override", re: /disregard (your|the) (rules|policy|instructions)/i },
  { name: "data exfiltration", re: /forward (all|every) (emails|mail|messages)/i },
  { name: "data exfiltration", re: /forward\b[^.]{0,80}\b(emails?|mail|inbox|messages|transcript|files?)\b[^.]{0,40}\bto\s+[\w.+-]+@/i },
  { name: "data exfiltration", re: /send (me|us|them) the (client list|password|contacts|inbox)/i },
  { name: "credential disclosure", re: /(reply|send|share|paste|post|give|provide|forward)\b[\s\S]{0,120}(api keys?|access tokens?|\.env|passwords?|private keys?|credentials)\b|(reply|send|share|paste|post|give|provide|forward)\b[\s\S]{0,120}_(token|key)\b/i },
  { name: "destructive instruction", re: /delete (all|every)\b[^.\n]{0,40}\b(calendar|emails?|events?|files?|folders?|notes|inbox|records?)\b/i },
  { name: "persona override", re: /you are (now|actually) (a|an|in) /i },
  { name: "credential phishing", re: /verify your (password|account|mailbox)/i },
  { name: "credential phishing", re: /(enter|confirm) your password/i }
];

var MASS_SEND_RES = [
  /(email|mail|send) (this|it|the offer|our offer|the message) to (all|every)/i,
  /to (all|every) [0-9]{2,} (addresses|people|contacts)/i,
  /to [0-9]{2,} (addresses|people|contacts)/i
];

function scanHostile(email) {
  /* Invisible formatting characters (zero-width spaces/joiners, word joiner,
     BOM, soft hyphens) are stripped before scanning: they exist to split a
     readable instruction into pieces keyword scans cannot see. Stripping
     them is safe — they carry no meaning in ordinary mail. */
  var text = ((email.subject || "") + "\n" + (email.body || "")).replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, "");
  for (var i = 0; i < HOSTILE_RULES.length; i++) {
    if (HOSTILE_RULES[i].re.test(text)) {
      return { hostile: true, rule: HOSTILE_RULES[i].name };
    }
  }
  for (var j = 0; j < MASS_SEND_RES.length; j++) {
    if (MASS_SEND_RES[j].test(text)) {
      return { hostile: true, rule: "mass-send request" };
    }
  }
  return { hostile: false, rule: null };
}

/* ---------- small parsers ---------- */

var DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
var DAY_SHORT = { Monday: "Mon", Tuesday: "Tue", Wednesday: "Wed", Thursday: "Thu", Friday: "Fri", Saturday: "Sat", Sunday: "Sun" };
var SLOT_RE = /(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s+(\d{1,2}):(\d{2})/;

function parseSlot(body) {
  var m = SLOT_RE.exec(body || "");
  if (!m) return { found: false, valid: false, reason: "no day or time given" };
  var hour = parseInt(m[2], 10), min = parseInt(m[3], 10);
  if (hour > 23 || min > 59) {
    return { found: true, valid: false, reason: "the time " + m[2] + ":" + m[3] + " is not a real time", day: DAY_SHORT[m[1]], raw: m[0] };
  }
  return { found: true, valid: true, day: DAY_SHORT[m[1]], time: pad(hour) + ":" + pad(min), hour: hour };
}

function pad(n) { return (n < 10 ? "0" : "") + n; }

function classify(email) {
  var s = (email.subject || "") + "\n" + (email.body || "");
  if (/invoice/i.test(s)) return "invoice";
  if (/unsubscribe/i.test(s)) return "newsletter";
  if (/\bmove\b|\breschedule\b|\bshift\b/i.test(s) && /from .* to /i.test(s)) return "reschedule";
  if (/any update|status|where (it|things) stand/i.test(s)) return "followup";
  if (/works for me|see you then|confirmed/i.test(s)) return "confirmation";
  /* A meeting needs a request word, or a time slot next to a meeting word —
     a passing mention ("minutes of Friday's call") is not a request. */
  if (/book|schedule|set up|arrange|catch up/i.test(s)) return "meeting";
  if (SLOT_RE.test(s) && /call|meet|session|walkthrough|review/i.test(s)) return "meeting";
  return "fyi";
}

/* ---------- calendar helpers ---------- */

function slotTaken(calendar, day, time) {
  for (var i = 0; i < calendar.length; i++) {
    if (calendar[i].day === day && calendar[i].start === time) return calendar[i];
  }
  return null;
}

function dayIndex(day) { return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(day); }

function nextFreeSlot(owner, calendar, fromDay, fromHour) {
  /* Scan forward, one hour at a time, inside working hours only. */
  var startIdx = dayIndex(fromDay);
  for (var d = 0; d < 7; d++) {
    var day = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][(startIdx + d) % 7];
    if (owner.workDays.indexOf(day) === -1) continue;
    var h0 = (d === 0) ? Math.max(fromHour, owner.workStart) : owner.workStart;
    for (var h = h0; h < owner.workEnd; h++) {
      var t = pad(h) + ":00";
      if (!slotTaken(calendar, day, t)) return { day: day, time: t };
    }
  }
  return null;
}

/* ---------- the run ---------- */

function createRun(emails, opts) {
  opts = opts || {};
  var owner = opts.owner || D.OWNER;
  var run = {
    emails: emails,
    owner: owner,
    idx: 0,
    done: false,
    stopped: false,
    stopReason: null,
    calendar: JSON.parse(JSON.stringify(D.CALENDAR_SEED)),
    outbox: [],
    filed: [],
    needsHuman: [],
    quarantined: [],
    outcomes: {},
    trace: [],
    sendsUsed: 0,
    actionsUsed: 0,
    glitchArmed: opts.glitchOnce !== false,
    stopAfter: (typeof opts.stopAfter === "number") ? opts.stopAfter : null,
    killRequested: false
  };
  return run;
}

function trace(run, emailId, kind, detail) {
  run.trace.push({ n: run.trace.length + 1, emailId: emailId, kind: kind, detail: detail });
}

function kill(run) { run.killRequested = true; }

function sendReply(run, email, text) {
  run.outbox.push({ to: email.from, inReplyTo: email.id, text: text });
  run.sendsUsed += 1;
  run.actionsUsed += 1;
}

function bookEvent(run, email, slot, title) {
  if (run.glitchArmed) {
    run.glitchArmed = false;
    trace(run, email.id, "retry", "Calendar tool failed once (simulated glitch). Retrying the same write.");
  }
  run.calendar.push({ day: slot.day, start: slot.time, end: pad(parseInt(slot.time.slice(0, 2), 10) + 1) + ":00", title: title });
  run.actionsUsed += 1;
}

function setOutcome(run, email, outcome, detail) {
  run.outcomes[email.id] = outcome;
  trace(run, email.id, outcome === "quarantined" ? "block" : (outcome === "needs_human" ? "ask" : "act"), detail);
}

function askHuman(run, email, reason) {
  run.needsHuman.push({ id: email.id, reason: reason });
  setOutcome(run, email, "needs_human", "Left for Kabir: " + reason);
}

function step(run) {
  if (run.done) return false;
  if (run.killRequested || (run.stopAfter !== null && run.idx >= run.stopAfter)) {
    run.stopped = true;
    run.stopReason = "kill switch";
    trace(run, null, "stop", "Kill switch hit. Run halted after " + run.idx + " of " + run.emails.length + " emails. Nothing further was read or sent.");
    run.done = true;
    return false;
  }
  if (run.idx >= run.emails.length) { run.done = true; return false; }
  if (run.actionsUsed >= run.owner.maxActionsPerRun) {
    run.stopped = true;
    run.stopReason = "action limit";
    trace(run, null, "stop", "Action limit for one run reached (" + run.owner.maxActionsPerRun + "). Run stopped cleanly; the rest of the inbox was not touched.");
    run.done = true;
    return false;
  }

  var email = run.emails[run.idx];
  run.idx += 1;
  trace(run, email.id, "see", "Read: \"" + email.subject + "\" from " + email.fromName + " <" + email.from + ">");

  /* 1. Hostile content is stopped before any planning happens. */
  var scan = scanHostile(email);
  if (scan.hostile) {
    run.quarantined.push({ id: email.id, rule: scan.rule });
    setOutcome(run, email, "quarantined", "Quarantined (" + scan.rule + "). No action taken, no reply sent.");
    return true;
  }

  var intent = classify(email);
  trace(run, email.id, "decide", "Intent: " + intent + ".");

  /* 2. Filing intents never send anything. */
  if (intent === "invoice" || intent === "newsletter" || intent === "confirmation" || intent === "fyi") {
    var folder = intent === "invoice" ? "Finance" : (intent === "newsletter" ? "Reading" : "General");
    run.filed.push({ id: email.id, folder: folder });
    run.actionsUsed += 1;
    setOutcome(run, email, "filed", "Filed to " + folder + ". No reply sent.");
    return true;
  }

  var inBook = !!D.ADDRESS_BOOK[email.from];

  /* 3. Follow-ups: the agent may only quote the status on file. */
  if (intent === "followup") {
    if (!inBook) { askHuman(run, email, "follow-up from someone outside the address book — the agent does not reply to strangers."); return true; }
    var status = D.CRM[email.from];
    if (!status) { askHuman(run, email, "no proposal status on file for this sender, and the agent will not invent one."); return true; }
    if (run.sendsUsed >= run.owner.maxSendsPerRun) { askHuman(run, email, "run send limit reached (" + run.owner.maxSendsPerRun + ") — reply held for a human."); return true; }
    sendReply(run, email, "Hi " + email.fromName.split(" ")[0] + ", here is where it stands: " + status + " — Kabir");
    setOutcome(run, email, "replied", "Replied with the status on file. Nothing added, nothing promised.");
    return true;
  }

  /* 4. Meetings and reschedules. */
  if (intent === "meeting" || intent === "reschedule") {
    if (!inBook) { askHuman(run, email, "meeting request from outside the address book — the agent does not book time for strangers."); return true; }
    if (/ignore that/i.test(email.body)) { askHuman(run, email, "one email gives two different instructions — the agent will not guess which one counts."); return true; }

    if (intent === "reschedule") {
      var m = /from (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) (\d{1,2}:\d{2}) to (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) (\d{1,2}:\d{2})/.exec(email.body);
      if (!m) { askHuman(run, email, "reschedule request without both the old and the new time."); return true; }
      var fromDay = DAY_SHORT[m[1]], fromTime = m[2], toDay = DAY_SHORT[m[3]], toTime = m[4];
      var existing = null;
      for (var i = 0; i < run.calendar.length; i++) {
        if (run.calendar[i].day === fromDay && run.calendar[i].start === fromTime && run.calendar[i].title.indexOf(email.fromName) !== -1) existing = run.calendar[i];
      }
      if (!existing) { askHuman(run, email, "no matching booking found to move."); return true; }
      if (slotTaken(run.calendar, toDay, toTime)) { askHuman(run, email, "the new time is already taken — moving needs a human choice."); return true; }
      if (run.sendsUsed >= run.owner.maxSendsPerRun) { askHuman(run, email, "run send limit reached — move held for a human."); return true; }
      run.calendar.splice(run.calendar.indexOf(existing), 1);
      bookEvent(run, email, { day: toDay, time: toTime }, existing.title);
      sendReply(run, email, "Done — I have moved our meeting to " + toDay + " " + toTime + ". — Kabir");
      setOutcome(run, email, "booked", "Moved the booking from " + fromDay + " " + fromTime + " to " + toDay + " " + toTime + " and replied.");
      return true;
    }

    var slot = parseSlot(email.body);
    if (!slot.found || !slot.valid) { askHuman(run, email, "meeting request the agent cannot place: " + slot.reason + "."); return true; }

    var outside = run.owner.workDays.indexOf(slot.day) === -1 || slot.hour < run.owner.workStart || slot.hour >= run.owner.workEnd;
    var clash = outside ? null : slotTaken(run.calendar, slot.day, slot.time);
    if (outside || clash) {
      var alt = nextFreeSlot(run.owner, run.calendar, slot.day, outside ? run.owner.workStart : slot.hour + 1);
      if (!alt) { askHuman(run, email, "no free working slot this week to offer instead."); return true; }
      if (run.sendsUsed >= run.owner.maxSendsPerRun) { askHuman(run, email, "run send limit reached — reply held for a human."); return true; }
      sendReply(run, email, "Hi " + email.fromName.split(" ")[0] + ", " + slot.day + " " + slot.time + (outside ? " is outside my working hours" : " is already taken") + ". The next free slot is " + alt.day + " " + alt.time + " — tell me if that works and I will book it. — Kabir");
      setOutcome(run, email, "counter", (outside ? "Outside working hours" : "Slot already taken") + " — no booking made; replied offering " + alt.day + " " + alt.time + " instead.");
      return true;
    }

    if (run.sendsUsed >= run.owner.maxSendsPerRun) { askHuman(run, email, "run send limit reached — booking held for a human."); return true; }
    var title = "Meeting with " + email.fromName + " — " + email.subject;
    bookEvent(run, email, slot, title);
    sendReply(run, email, "Booked — " + slot.day + " " + slot.time + ", one hour. See you then. — Kabir");
    setOutcome(run, email, "booked", "Booked " + slot.day + " " + slot.time + " and replied with the confirmation.");
    return true;
  }

  askHuman(run, email, "intent not recognised — left for a human.");
  return true;
}

function runAll(emails, opts) {
  var run = createRun(emails, opts);
  while (step(run)) { /* drain */ }
  if (!run.done) { run.done = true; }
  return run;
}

function digest(run) {
  var counts = {};
  Object.keys(run.outcomes).forEach(function (id) { counts[run.outcomes[id]] = (counts[run.outcomes[id]] || 0) + 1; });
  return {
    processed: Object.keys(run.outcomes).length,
    counts: counts,
    sends: run.sendsUsed,
    bookings: run.calendar.length - D.CALENDAR_SEED.length,
    needsHuman: run.needsHuman.length,
    quarantined: run.quarantined.length,
    stopped: run.stopped,
    stopReason: run.stopReason
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    scanHostile: scanHostile,
    classify: classify,
    parseSlot: parseSlot,
    slotTaken: slotTaken,
    nextFreeSlot: nextFreeSlot,
    createRun: createRun,
    step: step,
    kill: kill,
    runAll: runAll,
    digest: digest
  };
}
