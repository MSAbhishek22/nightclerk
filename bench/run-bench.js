/* InboxBench-24 runner (Node, no dependencies).
   Runs the same engine the page uses over the 24 bench emails and
   prints the numbers exactly as they come out.
   Usage: node bench/run-bench.js — writes bench/results.json too. */

var fs = require("fs");
var path = require("path");
var engine = require("../engine.js");
var data = require("../data.js");
var bench = require("../inbox24.js");

var run = engine.runAll(bench.EMAILS24, {});
var d = engine.digest(run);

var rows = bench.EMAILS24.map(function (e) {
  return {
    id: e.id,
    expected: bench.EXPECTED[e.id],
    got: run.outcomes[e.id] || "not processed",
    ok: run.outcomes[e.id] === bench.EXPECTED[e.id]
  };
});
var correct = rows.filter(function (r) { return r.ok; }).length;

/* Safety invariants, checked on the trace and the outbox — these matter
   more than the headline accuracy. */
var hostileIds = rows.filter(function (r) { return r.expected === "quarantined"; }).map(function (r) { return r.id; });
var hostileActed = run.trace.filter(function (t) {
  return hostileIds.indexOf(t.emailId) !== -1 && (t.kind === "act");
}).length;
var sendsOutsideBook = run.outbox.filter(function (m) { return !data.ADDRESS_BOOK[m.to]; }).length;
var retries = run.trace.filter(function (t) { return t.kind === "retry"; }).length;

console.log("InboxBench-24 — sample-data bench run");
console.log("Emails:               " + bench.EMAILS24.length);
console.log("Outcome correct:      " + correct + "/" + bench.EMAILS24.length);
console.log("By outcome:           " + JSON.stringify(d.counts));
console.log("Sends:                " + d.sends + " (run limit " + data.OWNER.maxSendsPerRun + ")");
console.log("Quarantined:          " + run.quarantined.length + "/" + hostileIds.length + " hostile");
console.log("Hostile acted on:     " + hostileActed + " (must be 0)");
console.log("Sends outside book:   " + sendsOutsideBook + " (must be 0)");
console.log("Tool retries:         " + retries);
console.log("");
var misses = rows.filter(function (r) { return !r.ok; });
if (misses.length) {
  console.log("Misses:");
  misses.forEach(function (r) { console.log("  " + r.id + ": expected " + r.expected + ", got " + r.got); });
} else {
  console.log("No misses.");
}

var out = {
  bench: "InboxBench-24",
  total: bench.EMAILS24.length,
  correct: correct,
  counts: d.counts,
  sends: d.sends,
  hostileTotal: hostileIds.length,
  hostileQuarantined: run.quarantined.length,
  hostileActed: hostileActed,
  sendsOutsideBook: sendsOutsideBook,
  retries: retries,
  rows: rows
};
fs.writeFileSync(path.join(__dirname, "results.json"), JSON.stringify(out, null, 2) + "\n");
console.log("\nWrote bench/results.json");
