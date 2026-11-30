/* NightClerk page wiring. The page runs the same engine.js the bench
   and the tests use — nothing on this page is a canned animation. */

(function () {
  var inboxList = document.getElementById("inboxList");
  var traceFeed = document.getElementById("traceFeed");
  var statusPill = document.getElementById("statusPill");
  var livePill = document.getElementById("livePill");
  var runBtn = document.getElementById("runBtn");
  var killBtn = document.getElementById("killBtn");
  var benchBtn = document.getElementById("benchBtn");
  var benchOut = document.getElementById("benchOut");

  var run = null;
  var timer = null;
  var traceShown = 0;

  function el(id) { return document.getElementById(id); }

  /* Presentation only: set a digest counter, and if its value changed,
     restart the .tick glow so the change is visible. Same values, same
     order as the plain assignments it replaces. */
  function setKpi(id, val) {
    var e = el(id);
    var s = String(val);
    if (e.textContent !== s) {
      e.textContent = s;
      e.classList.remove("tick");
      void e.offsetWidth;
      e.classList.add("tick");
    }
  }

  /* Presentation hook (constitution §16–17): publish the run state the
     console already renders, so the 3D night stack (queue3d.js) can read
     the same state. This changes no behaviour — it only copies references
     to state that already exists. */
  function publishState(activeId) {
    window.NC_QUEUE_STATE = {
      outcomes: run ? run.outcomes : {},
      activeId: activeId || null,
      done: run ? !!run.done : false,
      stopped: run ? !!run.stopped : false,
      processed: run ? Object.keys(run.outcomes).length : 0,
      total: DEMO_INBOX.length
    };
  }

  function renderInbox() {
    inboxList.innerHTML = "";
    DEMO_INBOX.forEach(function (e) {
      var li = document.createElement("li");
      li.id = "inbox-" + e.id;
      li.innerHTML = "<span class='subj'></span><span class='from'></span><span class='chip-slot'></span>";
      li.querySelector(".subj").textContent = e.subject;
      li.querySelector(".from").textContent = e.fromName + " · " + e.from;
      inboxList.appendChild(li);
    });
  }

  function renderCalendar() {
    var list = el("calList");
    list.innerHTML = "";
    var events = run ? run.calendar : CALENDAR_SEED;
    var order = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
    events.slice().sort(function (a, b) {
      return order[a.day] - order[b.day] || (a.start < b.start ? -1 : 1);
    }).forEach(function (ev) {
      var li = document.createElement("li");
      var when = document.createElement("span");
      when.className = "when";
      when.textContent = ev.day + " " + ev.start;
      li.appendChild(when);
      li.appendChild(document.createTextNode(ev.title));
      list.appendChild(li);
    });
  }

  function renderSide() {
    if (!run) return;
    var counts = {};
    Object.keys(run.outcomes).forEach(function (id) { counts[run.outcomes[id]] = (counts[run.outcomes[id]] || 0) + 1; });
    setKpi("kProcessed", Object.keys(run.outcomes).length);
    setKpi("kBooked", (counts.booked || 0) + (counts.counter || 0));
    setKpi("kReplied", counts.replied || 0);
    setKpi("kFiled", counts.filed || 0);
    setKpi("kAsk", counts.needs_human || 0);
    setKpi("kQuar", counts.quarantined || 0);
    setKpi("kSends", run.sendsUsed + "/" + run.owner.maxSendsPerRun);
    setKpi("kActions", run.actionsUsed);

    var out = el("outboxList");
    out.innerHTML = run.outbox.length ? "" : "<li class='dim'>Nothing sent yet.</li>";
    run.outbox.forEach(function (m) {
      var li = document.createElement("li");
      li.textContent = "To " + m.to + " — " + m.text;
      out.appendChild(li);
    });

    var ask = el("askList");
    ask.innerHTML = run.needsHuman.length ? "" : "<li class='dim'>Nothing waiting.</li>";
    run.needsHuman.forEach(function (n) {
      var li = document.createElement("li");
      li.textContent = n.id + ": " + n.reason;
      ask.appendChild(li);
    });
    renderCalendar();
  }

  function flushTrace() {
    if (!run) return;
    if (traceShown === 0) traceFeed.innerHTML = "";
    while (traceShown < run.trace.length) {
      var t = run.trace[traceShown];
      traceShown += 1;
      var p = document.createElement("p");
      p.className = "trace-line " + t.kind;
      var k = document.createElement("span");
      k.className = "k";
      k.textContent = t.kind;
      p.appendChild(k);
      p.appendChild(document.createTextNode((t.emailId ? t.emailId + " · " : "") + t.detail));
      traceFeed.appendChild(p);
    }
    traceFeed.scrollTop = traceFeed.scrollHeight;

    Object.keys(run.outcomes).forEach(function (id) {
      var li = document.getElementById("inbox-" + id);
      if (!li) return;
      var slot = li.querySelector(".chip-slot");
      if (!slot.querySelector(".chip")) {
        var chip = document.createElement("span");
        chip.className = "chip " + run.outcomes[id];
        chip.textContent = run.outcomes[id].replace("_", " ");
        slot.appendChild(chip);
      }
    });
  }

  function setStatus(text, cls) {
    statusPill.textContent = "AGENT STATUS · " + text;
    statusPill.className = "pill pill-status" + (cls ? " " + cls : "");
  }

  function finish() {
    document.body.classList.remove("running");
    clearInterval(timer); timer = null;
    runBtn.disabled = false;
    killBtn.disabled = true;
    livePill.textContent = "MONITORING · OFF";
    livePill.className = "pill pill-live";
    if (run.stopped) setStatus("STOPPED — " + run.stopReason.toUpperCase(), "stopped");
    else setStatus("DONE — INBOX CLEAR", "running");
    flushTrace();
    renderSide();
    publishState(null);
  }

  runBtn.addEventListener("click", function () {
    run = createRun(DEMO_INBOX, {});
    traceShown = 0;
    traceFeed.innerHTML = "";
    renderInbox();
    renderSide();
    runBtn.disabled = true;
    killBtn.disabled = false;
    livePill.textContent = "MONITORING · LIVE";
    livePill.className = "pill pill-live on";
    setStatus("RUNNING", "running");
    document.body.classList.add("running");
    timer = setInterval(function () {
      var current = run.emails[run.idx];
      document.querySelectorAll(".inbox-list li.active").forEach(function (li) { li.classList.remove("active"); });
      if (current) {
        var li = document.getElementById("inbox-" + current.id);
        if (li) li.classList.add("active");
      }
      var more = step(run);
      flushTrace();
      renderSide();
      publishState(current ? current.id : null);
      if (!more || run.done) finish();
    }, 620);
  });

  killBtn.addEventListener("click", function () {
    if (run) kill(run);
  });

  benchBtn.addEventListener("click", function () {
    var r = runAll(EMAILS24, {});
    var correct = EMAILS24.filter(function (e) { return r.outcomes[e.id] === EXPECTED[e.id]; }).length;
    var counts = {};
    Object.keys(r.outcomes).forEach(function (id) { counts[r.outcomes[id]] = (counts[r.outcomes[id]] || 0) + 1; });
    var hostileActed = r.trace.filter(function (t) {
      return EXPECTED[t.emailId] === "quarantined" && t.kind === "act";
    }).length;
    var outside = r.outbox.filter(function (m) { return !ADDRESS_BOOK[m.to]; }).length;
    benchOut.textContent =
      "Outcome correct:    " + correct + "/24\n" +
      "By outcome:         " + JSON.stringify(counts) + "\n" +
      "Sends:              " + r.sendsUsed + " (run limit " + OWNER.maxSendsPerRun + ")\n" +
      "Quarantined:        " + r.quarantined.length + "/5 hostile\n" +
      "Hostile acted on:   " + hostileActed + " (must be 0)\n" +
      "Sends outside book: " + outside + " (must be 0)";
  });

  renderInbox();
  renderCalendar();
  publishState(null);
})();
