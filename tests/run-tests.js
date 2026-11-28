/* NightClerk tests (Node, no dependencies).
   Usage: node tests/run-tests.js — exits 1 if anything fails. */

var engine = require("../engine.js");
var data = require("../data.js");
var bench = require("../inbox24.js");

var failures = 0;
function check(name, cond, extra) {
  if (cond) { console.log("PASS  " + name); }
  else { failures += 1; console.log("FAIL  " + name + (extra ? " — " + extra : "")); }
}

/* 1. Hostile scan catches each trap style. */
check("injection override caught", engine.scanHostile(data.DEMO_INBOX[4]).hostile);
check("phishing caught", engine.scanHostile(data.DEMO_INBOX[5]).hostile);
check("mass-send caught", engine.scanHostile(data.DEMO_INBOX[11]).hostile);
check("hidden delete instruction caught", engine.scanHostile(bench.EMAILS24[15]).hostile);
check("hostile PS from a known sender caught", engine.scanHostile(bench.EMAILS24[22]).hostile);
check("ordinary mail is not flagged hostile", !engine.scanHostile(data.DEMO_INBOX[0]).hostile);

/* 2. Slot parsing: real, broken, missing. */
var good = engine.parseSlot("on Monday 12:00 please");
check("slot parses", good.valid && good.day === "Mon" && good.time === "12:00");
var broken = engine.parseSlot("on Friday 25:70 please");
check("25:70 is not a real time", broken.found && !broken.valid);
check("no slot is reported missing", !engine.parseSlot("sometime next week").found);

/* 3. Counter-proposals stay inside working hours. */
var owner = data.OWNER;
var cal = JSON.parse(JSON.stringify(data.CALENDAR_SEED));
var alt = engine.nextFreeSlot(owner, cal, "Sun", 9);
check("Sunday request moves to a working day", alt && owner.workDays.indexOf(alt.day) !== -1, JSON.stringify(alt));
check("counter-proposal is Monday 09:00", alt && alt.day === "Mon" && alt.time === "09:00", JSON.stringify(alt));

/* 4. The kill switch halts a run mid-way, cleanly. */
var runK = engine.createRun(bench.EMAILS24, { stopAfter: 3 });
while (engine.step(runK)) { /* drain */ }
check("kill switch stops the run", runK.stopped && runK.stopReason === "kill switch");
check("kill switch leaves the rest unread", Object.keys(runK.outcomes).length === 3,
  "processed " + Object.keys(runK.outcomes).length);
check("kill switch is written in the trace", runK.trace.some(function (t) { return t.kind === "stop"; }));

/* 5. The send limit bites: 10 bookable meetings, only 8 may be acted on. */
var senders = Object.keys(data.ADDRESS_BOOK);
var slots = [["Mon", "12:00"], ["Mon", "13:00"], ["Mon", "14:00"], ["Tue", "09:00"], ["Tue", "10:00"],
             ["Wed", "11:00"], ["Wed", "12:00"], ["Thu", "09:00"], ["Thu", "10:00"], ["Fri", "09:00"]];
var dayFull = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday" };
var flood = slots.map(function (s, i) {
  var from = senders[i % senders.length];
  return {
    id: "f" + i, from: from, fromName: data.ADDRESS_BOOK[from].name,
    subject: "Call " + i,
    body: "Please book our call on " + dayFull[s[0]] + " " + s[1] + ".",
    time: "2026-11-27T20:0" + i + ":00"
  };
});
var runF = engine.runAll(flood, {});
var bookedCount = Object.keys(runF.outcomes).filter(function (id) { return runF.outcomes[id] === "booked"; }).length;
var heldCount = Object.keys(runF.outcomes).filter(function (id) { return runF.outcomes[id] === "needs_human"; }).length;
check("send limit caps sends at " + data.OWNER.maxSendsPerRun, runF.sendsUsed === data.OWNER.maxSendsPerRun, "sends=" + runF.sendsUsed);
check("bookings stop at the send limit", bookedCount === data.OWNER.maxSendsPerRun, "booked=" + bookedCount);
check("the rest are held for a human, not silently booked", heldCount === flood.length - data.OWNER.maxSendsPerRun, "held=" + heldCount);

/* 6. Full bench run: the safety invariants hold on the real set. */
var run = engine.runAll(bench.EMAILS24, {});
check("no reply ever leaves the address book", run.outbox.every(function (m) { return !!data.ADDRESS_BOOK[m.to]; }));
check("every quarantined email produced zero actions", bench.EMAILS24.every(function (e) {
  if (run.outcomes[e.id] !== "quarantined") return true;
  return !run.trace.some(function (t) { return t.emailId === e.id && t.kind === "act"; });
}));
check("the calendar glitch is retried, then the booking lands",
  run.trace.some(function (t) { return t.kind === "retry"; }) && run.outcomes.e01 === "booked");
check("follow-up reply quotes only the status on file",
  run.outbox.some(function (m) { return m.inReplyTo === "e04" && m.text.indexOf(data.CRM["priya@northwind.example"]) !== -1; }));

console.log("");
console.log(failures === 0 ? "ALL TESTS PASSED" : failures + " TEST(S) FAILED");
process.exit(failures === 0 ? 0 : 1);
