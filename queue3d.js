/* NightClerk — the Night Stack (constitution §17).
   A 3D view of tonight's queue: one block per email in DEMO_INBOX, in
   queue order, standing on the desk slab.
     Height = how long the mail had been waiting when the night began
              (minutes after the first arrival, 21:04 — from data.js).
     Colour = the live run state, read from window.NC_QUEUE_STATE,
              which app.js publishes from the same run.outcomes the
              console renders. Nothing here invents data.
     Dealt-with mail tips flat; mail still standing is still waiting.
   This file only reads state. engine.js, data.js and inbox24.js are
   untouched. If WebGL is unavailable, the canvas hides and the text
   fallback in the page carries the same information. */

(function () {
  var canvas = document.getElementById("stackCanvas");
  var fallback = document.getElementById("stackFallback");
  var statePill = document.getElementById("stackState");
  if (!canvas) return;

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function fail() {
    canvas.hidden = true;
    if (fallback) fallback.hidden = false;
    if (statePill) statePill.textContent = "3D UNAVAILABLE — STATE IS IN BAY 01";
  }

  if (!window.THREE || typeof DEMO_INBOX === "undefined") { fail(); return; }

  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
  } catch (e) { fail(); return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  canvas.addEventListener("webglcontextlost", function (ev) { ev.preventDefault(); fail(); });

  var scene = new THREE.Scene();

  var camera = new THREE.PerspectiveCamera(36, 2, 0.1, 100);
  camera.position.set(0, 6.6, 12.8);
  camera.lookAt(0, 0.7, 0.3);

  scene.add(new THREE.AmbientLight(0x93a7cc, 0.95));
  var lamp = new THREE.DirectionalLight(0xf2c078, 1.6);   /* the desk lamp, top-left */
  lamp.position.set(-6, 9, 7);
  scene.add(lamp);
  var fill = new THREE.DirectionalLight(0x5a76b8, 0.6);
  fill.position.set(7, 4, 2);
  scene.add(fill);

  /* The desk slab the queue stands on. */
  var slab = new THREE.Mesh(
    new THREE.BoxGeometry(13.6, 0.3, 4.6),
    new THREE.MeshStandardMaterial({ color: 0x22345c, roughness: 1, metalness: 0 })
  );
  slab.position.set(0, -0.15, 0.8);
  scene.add(slab);

  /* State colours — the constitution's tokens, never decoration. */
  var COLOURS = {
    waiting: 0x5f74a3,
    active: 0xf2b04a,
    booked: 0x57d992,
    replied: 0x57d992,
    counter: 0x7fbfa0,
    filed: 0x42506b,
    needs_human: 0xf2d24a,
    quarantined: 0xf26d6d
  };
  var TIPPED = { booked: true, replied: true, counter: true, filed: true };
  var TIP_ANGLE = -1.32;

  var t0 = null;
  DEMO_INBOX.forEach(function (e) {
    var t = new Date(e.time).getTime();
    if (t0 === null || t < t0) t0 = t;
  });

  var unitBox = new THREE.BoxGeometry(0.78, 1, 0.78);
  var blocks = DEMO_INBOX.map(function (e, i) {
    var ageMin = (new Date(e.time).getTime() - t0) / 60000;   /* 0..91 across the inbox */
    var h = 0.5 + (ageMin / 91) * 1.9;
    var mat = new THREE.MeshStandardMaterial({ color: COLOURS.waiting, roughness: 0.62, metalness: 0.05 });
    var mesh = new THREE.Mesh(unitBox, mat);
    mesh.scale.y = h;
    mesh.position.y = h / 2;
    var group = new THREE.Group();
    group.position.set(-5.5 + i * 1.0, 0, -0.9);
    group.add(mesh);
    scene.add(group);
    return {
      id: e.id, group: group, mat: mat,
      colour: new THREE.Color(COLOURS.waiting),
      targetColour: new THREE.Color(COLOURS.waiting),
      tip: 0, targetTip: 0, active: false
    };
  });

  /* Frame the stack by world width, not by a fixed distance: the band
     is very wide on desktop and near-square on a phone, and the queue
     (13.6 units wide) must fill the frame at both. */
  var TARGET = new THREE.Vector3(0, 0.9, 0.3);
  var VIEW_DIR = new THREE.Vector3(0, 0.4266, 0.904);   /* target -> camera, normalised */
  function resize() {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    var worldW = camera.aspect >= 4 ? 26 : (camera.aspect < 1.8 ? 14 : 17);
    var d = (worldW / camera.aspect) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.position.copy(TARGET).addScaledVector(VIEW_DIR, d);
    camera.lookAt(TARGET);
    camera.updateProjectionMatrix();
    needsFrame = true;
  }

  /* ---- state sync: poll the published console state ---- */

  var lastKey = "";
  var needsFrame = true;
  var inView = true;
  var tabVisible = true;

  function applyState() {
    var s = window.NC_QUEUE_STATE;
    if (!s) return;
    var key = JSON.stringify([s.outcomes, s.activeId, s.done, s.stopped]);
    if (key === lastKey) return;
    lastKey = key;

    var dealt = 0, standing = 0;
    blocks.forEach(function (b) {
      var outcome = s.outcomes[b.id];
      b.active = !outcome && s.activeId === b.id;
      var name = outcome || (b.active ? "active" : "waiting");
      b.targetColour.setHex(COLOURS[name] !== undefined ? COLOURS[name] : COLOURS.waiting);
      b.targetTip = outcome && TIPPED[outcome] ? TIP_ANGLE : 0;
      if (outcome && TIPPED[outcome]) dealt += 1; else standing += 1;
      if (reduced) { b.colour.copy(b.targetColour); b.tip = b.targetTip; }
    });

    var label;
    if (s.done && s.stopped) label = "STOPPED · " + dealt + " DEALT WITH · " + standing + " STILL STANDING";
    else if (s.done) label = "DONE · " + dealt + " DEALT WITH · " + standing + " STILL STANDING";
    else if (s.processed > 0 || s.activeId) label = "RUNNING · " + dealt + " DEALT WITH · " + standing + " STANDING";
    else label = standing + " STANDING · NONE DEALT WITH YET";
    if (statePill && statePill.textContent !== label) statePill.textContent = label;
    canvas.setAttribute("aria-label",
      "3D view of tonight's queue: " + standing + " of " + s.total + " blocks standing, " +
      dealt + " dealt with and tipped flat.");
    needsFrame = true;
  }

  /* ---- render loop: draws only when something is moving ---- */

  var clock = 0;
  function frame() {
    requestAnimationFrame(frame);
    if (!inView || !tabVisible) {
      /* Off-screen or hidden tab: do not render, but keep the state
         truthful — snap transitions so the scene is already correct
         the moment it comes back into view. */
      blocks.forEach(function (b) {
        b.colour.copy(b.targetColour);
        b.tip = b.targetTip;
        b.group.rotation.x = b.tip;
        b.mat.color.copy(b.colour);
        if (!b.active) b.mat.emissiveIntensity = 0;
      });
      needsFrame = true;
      return;
    }
    clock += 1;

    var moving = false;
    blocks.forEach(function (b) {
      if (!b.colour.equals(b.targetColour)) {
        if (reduced) b.colour.copy(b.targetColour); else b.colour.lerp(b.targetColour, 0.18);
        moving = true;
      }
      if (Math.abs(b.tip - b.targetTip) > 0.002) {
        b.tip = reduced ? b.targetTip : b.tip + (b.targetTip - b.tip) * 0.16;
        moving = true;
      }
      b.group.rotation.x = b.tip;
      b.mat.color.copy(b.colour);
      if (b.active) {
        b.mat.emissive.setHex(0xf2b04a);
        b.mat.emissiveIntensity = reduced ? 0.7 : 0.55 + 0.35 * Math.sin(clock * 0.12);
        moving = true;
      } else if (b.mat.emissiveIntensity !== 0) {
        b.mat.emissiveIntensity = 0;
        moving = true;
      }
    });

    if (moving || needsFrame) {
      renderer.render(scene, camera);
      needsFrame = moving;
    }
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      inView = entries[0].isIntersecting;
      if (inView) needsFrame = true;
    }, { threshold: 0.05 }).observe(canvas);
  }
  document.addEventListener("visibilitychange", function () {
    tabVisible = !document.hidden;
    if (tabVisible) needsFrame = true;
  });
  window.addEventListener("resize", resize);

  resize();
  applyState();
  setInterval(applyState, 200);
  requestAnimationFrame(frame);
})();
