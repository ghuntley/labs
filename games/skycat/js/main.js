// Skycat — Main Game Loop, Physics, Controls & 27-System Orchestration
import * as THREE from "three";
import { SkyAudio } from "./audio.js";
import { RagdollCat } from "./cat.js";
import { SkyWorld } from "./world.js";
import {
  SHOP_ITEMS, CANOPY_PALETTES,
  dropBoard, shopItemCost, buyShopItem,
  rollLoot, ComboEngine, AIDirector, encumbranceStats, buildTelemetry
} from "./systems.js";
import { createProgress, lifecycle } from "../../progress.js";


// Lock mobile zoom: iOS Safari ignores user-scalable=no, so block pinch gestures
// and double-tap zoom. Gameplay buttons fire on pointerdown, so cancelling the
// second tap's compatibility click does not drop trick/swat/grab/chute input.
// Menu overlays, sliders, links and the unmute pill keep their click/drag defaults.
(() => {
  const stop = (e) => e.preventDefault();
  for (const ev of ["gesturestart", "gesturechange", "gestureend", "dblclick"]) {
    document.addEventListener(ev, stop, { passive: false });
  }
  document.addEventListener("selectstart", (e) => e.preventDefault());
  document.addEventListener("contextmenu", (e) => e.preventDefault());

  const exempt = (el) => !!(el && el.closest && el.closest(".overlay, input, select, textarea, a, #unmute"));
  const control = (el) => !!(el && el.closest && el.closest("#touch-ui, #stick-zone, .tbtn, #hud-actions, #game"));

  document.addEventListener("touchmove", (e) => {
    if (typeof e.scale === "number" && e.scale !== 1) {
      e.preventDefault();
      return;
    }
    if (e.touches.length > 1 && !exempt(e.target) && !control(e.target)) {
      e.preventDefault();
    }
  }, { passive: false });

  let lastTouchEnd = 0;
  document.addEventListener("touchend", (e) => {
    const now = performance.now();
    if (now - lastTouchEnd <= 350 && !exempt(e.target)) e.preventDefault();
    lastTouchEnd = now;
  }, { passive: false });
})();

const $ = (id) => document.getElementById(id);

// DOM handles
const canvas = $("game");
const fxFlash = $("fx-flash");
const fxCloud = $("fx-cloud");
const hitmarker = $("hitmarker");
const hudAlt = $("hud-alt");
const altPill = $("alt-pill");
const hudScore = $("hud-score");
const hudBucks = $("hud-bucks");
const hudSpeed = $("hud-speed");
const hudWeight = $("hud-weight");
const hudShield = $("hud-shield");
const hudRival = $("hud-rival");
const comboWrap = $("combo-wrap");
const comboPts = $("combo-pts");
const comboMult = $("combo-mult");
const comboChain = $("combo-chain");
const comboBarFill = $("combo-bar").firstElementChild;
const calloutEl = $("callout");
const rampPrompt = $("ramp-prompt");

const stickZone = $("stick-zone");
const stickKnob = $("stick-knob");
const btnTrick = $("t-trick");
const btnGrab = $("t-grab");
const btnSwat = $("t-swat");
const btnChute = $("t-chute");

const menuEl = $("menu");
const shopEl = $("shop");
const pauseEl = $("pause");
const resultsEl = $("results");

// Persistent save + core subsystems
const progress = createProgress("skycat");
const save = structuredClone(progress.data);
const audio = new SkyAudio($("unmute"));
const combo = new ComboEngine();
const director = new AIDirector();

// Three.js Renderer (iPhone-first: DPR <= 2, ACES Filmic tone mapping, adaptive scale)
const renderer = new THREE.WebGLRenderer({
  canvas, antialias: true, powerPreference: "high-performance", alpha: false
});
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;

let resScale = 1.0;
const maxDpr = Math.min(window.devicePixelRatio || 1, 2);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.2, 5200);

const world = new SkyWorld(scene);
const cat = new RagdollCat(save.canopyIdx);
scene.add(cat.root);
for (const r of cat.ribbons) scene.add(r.line);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.max(1, maxDpr * resScale));
  renderer.setSize(w, h, false);
}
window.addEventListener("resize", resize);
resize();

// --- Game State ---
const TRICKS = [
  { name: "BARREL ROLL",  pts: 240, axis: "z", dir: 1,  dur: 0.56 },
  { name: "BACKFLIP",     pts: 280, axis: "x", dir: -1, dur: 0.62 },
  { name: "FRONTFLIP",    pts: 260, axis: "x", dir: 1,  dur: 0.60 },
  { name: "TUCK SPIN",    pts: 300, axis: "y", dir: 1,  dur: 0.58 },
  { name: "TAIL WHIP",    pts: 270, axis: "y", dir: -1, dur: 0.54 },
  { name: "SUPERMAN ARCH",pts: 220, axis: "z", dir: -1, dur: 0.52 }
];

const G = {
  state: "menu", // menu | playing | paused | results
  phase: "ramp", // ramp | freefall | canopy | landed
  pos: new THREE.Vector3(0, 1399.6, 5.2),
  vel: new THREE.Vector3(0, 0, 0),
  steerX: 0,
  steerY: 0,
  bankAngle: 0,
  score: 0,
  runBucks: 0,
  haulWeight: 0,
  shield: 100,
  maxShield: 100,
  ospReady: true,
  invulnTimer: 0,
  hitstopTimer: 0,
  shakeTimer: 0,
  shakeMag: 0,
  inCloud: false,
  cloudSkimCool: 0,
  inThermal: false,
  flaring: false,
  grabbing: false,
  grabTick: 0,
  trick: null, // { name, axis, dir, elapsed, dur }
  trickIdx: 0,
  trickRotX: 0,
  trickRotY: 0,
  trickRotZ: 0,
  momentum: 0, // 0..1 preserved kinetic energy
  altBeepCool: 0,
  swatCool: 0,

  // Coyote Time & Input Buffering
  coyoteThermal: 0,
  coyotePull: 0,
  coyoteSaves: 0,
  inputBuffer: null, // { action, expires }
  bufferedExecs: 0,

  // Telemetry counters
  magnetPulls: 0,
  hitConfirms: 0,
  systemicTriggers: 0,
  jackpots: 0,
  bestTier: "None",
  rivalGap: 0,
  nextRingDist: 0,
  fpsAccum: 0,
  fpsFrames: 0,
  calloutTimer: 0,
  hitmarkerTimer: 0,
  runTime: 0,
  ringsHit: 0,
  dronesHit: 0,
  balloonsPopped: 0
};

// --- Input (Keyboard + iPhone Touch Stick & Thumb Buttons) ---
const keys = new Set();
const stick = { active: false, id: null, x: 0, y: 0, cx: 0, cy: 0 };

function queueInput(action) {
  G.inputBuffer = { action, expires: performance.now() + 165 };
}

function showCallout(text, color = "#ffffff") {
  calloutEl.textContent = text;
  calloutEl.style.color = color;
  calloutEl.classList.add("show");
  G.calloutTimer = 1.45;
}

function flashScreen(rgba, durMs = 150) {
  fxFlash.style.background = rgba;
  fxFlash.style.opacity = "1";
  setTimeout(() => { fxFlash.style.opacity = "0"; }, durMs);
}

function triggerHitConfirm(pos, colorHex, label) {
  G.hitConfirms++;
  G.hitstopTimer = 0.036; // Crisp 36ms micro-hitstop
  G.shakeTimer = 0.16;
  G.shakeMag = 0.55;
  hitmarker.classList.add("active");
  G.hitmarkerTimer = 0.14;
  world.spawnBurst(pos, colorHex, 16);
  audio.playHitConfirm(combo.mult);
  director.noteHit();
  if (label) showCallout(label, "#ffbe3b");
  if (navigator.vibrate) try { navigator.vibrate(14); } catch {}
}

// --- Gameplay Actions ---
function leapFromPlane() {
  if (G.phase !== "ramp") return;
  G.phase = "freefall";
  G.vel.set(0, -14, 24);
  G.momentum = 0.35;
  rampPrompt.hidden = true;
  btnChute.innerHTML = "<b>CHUTE</b><small>PULL</small>";
  audio.playMeow(true);
  audio.playTrick(1);
  director.noteEvent("Plane Exit!");
  combo.add("RAMP LEAP", 200);
  showCallout("GERONIMEOW! 14,000 FT", "#38e0ff");
}

function doTrick() {
  if (G.state !== "playing") return;
  if (G.phase === "ramp") { leapFromPlane(); return; }
  if (G.phase === "canopy") {
    // Canopy spiral / stall trick
    if (G.trick) { queueInput("trick"); return; }
    G.trick = { name: "CANOPY SPIRAL", axis: "z", dir: G.steerX >= 0 ? 1 : -1, elapsed: 0, dur: 0.65 };
    audio.playTrick(combo.mult);
    combo.add("CANOPY SPIRAL", 220);
    showCallout("CANOPY SPIRAL!", "#4ef29e");
    return;
  }
  if (G.trick) { queueInput("trick"); return; }

  // Pick directional trick
  let idx = G.trickIdx++ % TRICKS.length;
  if (Math.abs(G.steerX) > 0.45) idx = G.steerX > 0 ? 0 : 5;
  else if (G.steerY > 0.45) idx = 2;
  else if (G.steerY < -0.45) idx = 1;
  const spec = TRICKS[idx];

  const harnessBoost = 1 + (save.upgrades.harness || 0) * 0.14;
  const momBoost = 1 + G.momentum * 0.35; // Momentum preservation speeds up spin!
  G.trick = { ...spec, elapsed: 0, dur: spec.dur / (harnessBoost * momBoost) };

  const enc = encumbranceStats(G.haulWeight);
  const res = combo.add(spec.name, Math.round(spec.pts * enc.diveBonus));
  audio.playTrick(combo.mult);
  if (Math.random() < 0.32) audio.playMeow(true);
  showCallout(res.stale ? `${spec.name} (STALE)` : `${spec.name} +${res.gained}`, "#ffbe3b");
}

function doSwat() {
  if (G.state !== "playing") return;
  if (G.phase === "ramp") { leapFromPlane(); return; }
  if (G.swatCool > 0) { queueInput("swat"); return; }
  G.swatCool = 0.24;

  // Bullet Magnetism + Favor the Shooter: find best drone or balloon in a generous cone below/ahead
  const magLevel = save.upgrades.magnet || 0;
  const maxDist = 115 + magLevel * 22;
  let bestTarget = null;
  let bestScore = Infinity;

  const consider = (obj, kind) => {
    const p = obj.mesh.position;
    const dist = p.distanceTo(G.pos);
    if (dist > maxDist || p.y > G.pos.y + 18) return;
    if (dist < bestScore) { bestScore = dist; bestTarget = { obj, kind }; }
  };
  for (const d of world.drones) if (d.alive) consider(d, "drone");
  for (const b of world.balloons) if (!b.popped) consider(b, "balloon");

  const dir = new THREE.Vector3(G.steerX * 0.35, -0.88, 0.35).normalize();
  if (bestTarget) {
    dir.copy(bestTarget.obj.mesh.position).sub(G.pos).normalize();
    G.magnetPulls++;
  }
  world.spawnYarnBolt(G.pos.clone().add(new THREE.Vector3(0, -0.5, 0.6)), dir, bestTarget);
  audio.playSwat();
}

function doChuteOrFlare() {
  if (G.state !== "playing") return;
  if (G.phase === "ramp") { leapFromPlane(); return; }
  if (G.phase === "freefall") {
    const altFt = G.pos.y * 10;
    if (altFt < 520 && G.coyotePull > 0) {
      G.coyoteSaves++;
      showCallout("COYOTE PULL SAVE!", "#4ef29e");
    }
    G.phase = "canopy";
    G.trick = null;
    G.trickRotX = G.trickRotY = G.trickRotZ = 0;
    G.vel.y = Math.max(G.vel.y, -16);
    btnChute.innerHTML = "<b>FLARE</b><small>HOLD</small>";
    audio.playChuteCrack();
    director.noteEvent("Canopy Open");
    if (combo.active) {
      const banked = combo.bank();
      G.score += banked;
      audio.playComboBank(banked >= 2000);
      showCallout(`CHUTE BANKED +${banked.toLocaleString()}!`, "#4ef29e");
    } else {
      showCallout("CANOPY DEPLOYED!", "#4ef29e");
    }
  } else if (G.phase === "canopy") {
    G.flaring = true;
  }
}

// --- Keyboard Listeners ---
window.addEventListener("keydown", (e) => {
  if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === "KeyM") {
    const m = audio.toggleMute();
    $("btn-mute").textContent = m ? "🔇" : "🔊";
  } else if (e.code === "KeyP" || e.code === "Escape") {
    if (G.state === "playing") setPaused(true);
    else if (G.state === "paused") setPaused(false);
  } else if (G.state === "playing") {
    if (e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight") doTrick();
    else if (e.code === "KeyE" || e.code === "KeyF") G.grabbing = true;
    else if (e.code === "KeyJ") doSwat();
    else if (e.code === "KeyC" || e.code === "Enter") doChuteOrFlare();
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
  if (e.code === "KeyE" || e.code === "KeyF") G.grabbing = false;
  if (e.code === "KeyC" || e.code === "Enter") G.flaring = false;
});

canvas.addEventListener("pointerdown", (e) => {
  if (G.state === "playing" && e.pointerType === "mouse") doSwat();
});

// --- iPhone Touch Joystick & Thumb Buttons ---
function updateStick(clientX, clientY) {
  const maxR = 44;
  let dx = clientX - stick.cx;
  let dy = clientY - stick.cy;
  const dist = Math.hypot(dx, dy);
  if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
  stick.x = dx / maxR;
  stick.y = dy / maxR;
  stickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
}

stickZone.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  const rect = stickZone.getBoundingClientRect();
  stick.active = true;
  stick.id = e.pointerId;
  stick.cx = rect.left + rect.width / 2;
  stick.cy = rect.top + rect.height / 2;
  stickZone.setPointerCapture(e.pointerId);
  updateStick(e.clientX, e.clientY);
});
stickZone.addEventListener("pointermove", (e) => {
  if (!stick.active || e.pointerId !== stick.id) return;
  e.preventDefault();
  updateStick(e.clientX, e.clientY);
});
const endStick = (e) => {
  if (!stick.active || e.pointerId !== stick.id) return;
  stick.active = false;
  stick.x = 0; stick.y = 0;
  stickKnob.style.transform = "translate(-50%, -50%)";
};
stickZone.addEventListener("pointerup", endStick);
stickZone.addEventListener("pointercancel", endStick);
stickZone.addEventListener("lostpointercapture", endStick);

function bindTouchBtn(el, onDown, onUp) {
  el.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    el.classList.add("pressed");
    onDown();
  });
  const rel = () => { el.classList.remove("pressed"); if (onUp) onUp(); };
  el.addEventListener("pointerup", rel);
  el.addEventListener("pointercancel", rel);
  el.addEventListener("lostpointercapture", rel);
}
bindTouchBtn(btnTrick, doTrick);
bindTouchBtn(btnSwat, doSwat);
bindTouchBtn(btnGrab, () => { G.grabbing = true; }, () => { G.grabbing = false; });
bindTouchBtn(btnChute, doChuteOrFlare, () => { G.flaring = false; });

// --- Menu, Hangar Shop, Pause & Results UI ---
function renderTelemetry(container) {
  const enc = encumbranceStats(G.haulWeight);
  const rows = buildTelemetry({
    favorBonus: 0.25 + (save.upgrades.magnet || 0) * 0.06,
    magnetPulls: G.magnetPulls,
    hitConfirms: G.hitConfirms,
    occlusionHz: audio.occlusionHz,
    activeVoices: audio.activeVoices,
    rimStrength: 1.8,
    strafeSpeed: Math.hypot(G.vel.x, G.vel.z),
    momentum: G.momentum,
    coyoteSaves: G.coyoteSaves,
    bufferedExecs: G.bufferedExecs,
    sinceEvent: director.sinceEvent,
    band: director.band,
    nextRingDist: Math.round(G.nextRingDist),
    bankDeg: THREE.MathUtils.radToDeg(G.bankAngle),
    ragdollMode: cat.ragdollTimer > 0 ? "FLOPPY" : "ACTIVE",
    systemicTriggers: G.systemicTriggers,
    collarState: cat.collarState,
    duckDb: audio.duckDb,
    bestTier: G.bestTier,
    jackpots: G.jackpots,
    pity: G.state === "playing" ? G.pityCounter : save.pityCounter,
    bucks: save.bucks,
    weightLabel: enc.label,
    rivalGap: G.rivalGap,
    ospReady: G.ospReady,
    directorIntensity: director.intensity
  });
  container.innerHTML = rows.map(([k, v]) => `<div class="sys-item"><b>${k}</b><span>${v}</span></div>`).join("");
}

function refreshMenuStats() {
  $("m-best").textContent = save.bestScore.toLocaleString();
  $("m-combo").textContent = save.bestCombo.toLocaleString();
  $("m-bucks").textContent = `${save.bucks.toLocaleString()} 🐟`;
  $("s-bucks").textContent = save.bucks.toLocaleString();
  renderTelemetry($("sys-grid"));
}

function renderShop() {
  $("s-bucks").textContent = save.bucks.toLocaleString();
  const list = $("shop-list");
  list.innerHTML = "";
  for (const item of SHOP_ITEMS) {
    const cost = shopItemCost(item, save);
    let badge = "";
    let maxed = false;
    if (item.type === "upgrade") {
      const lvl = save.upgrades[item.id] || 0;
      badge = `Lv ${lvl}/${item.max}`;
      maxed = lvl >= item.max;
    } else if (item.type === "consumable") {
      const cnt = save.consumables[item.id] || 0;
      badge = `Owned: ${cnt}`;
      maxed = cnt >= item.max;
    } else {
      badge = CANOPY_PALETTES[save.canopyIdx].name;
    }
    const row = document.createElement("div");
    row.className = "shop-item";
    row.innerHTML = `<div><h3>${item.name} <small style="color:var(--accent)">(${badge})</small></h3><p>${item.desc}</p></div>`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = maxed ? "MAXED" : `${cost} 🐟`;
    btn.disabled = maxed || save.bucks < cost;
    btn.onclick = () => {
      if (buyShopItem(item.id, save)) {
        progress.checkpoint(save);
        cat.setCanopyPalette(save.canopyIdx);
        audio.playLoot(3);
        renderShop();
        refreshMenuStats();
      }
    };
    row.appendChild(btn);
    list.appendChild(row);
  }
}

function setState(st) {
  G.state = st;
  document.body.dataset.state = st;
  menuEl.hidden = st !== "menu";
  pauseEl.hidden = st !== "paused";
  resultsEl.hidden = st !== "results";
  if (st !== "menu") shopEl.hidden = true;
  if (st === "menu" || st === "results") progress.menu();
}

function setPaused(p) {
  if (p) {
    keys.clear();
    endStick({ pointerId: stick.id });
    G.inputBuffer = null;
    G.flaring = G.grabbing = false;
    renderTelemetry($("p-sys-grid"));
    setState("paused");
  } else {
    setState("playing");
  }
}

function startRun() {
  audio.ensure();
  world.populateRun();
  combo.reset();
  director.reset();

  world.plane.position.set(0, 1400, 0);
  G.phase = "ramp";
  G.pos.set(0, 1399.6, 5.2);
  G.vel.set(0, 0, 0);
  G.steerX = G.steerY = G.bankAngle = 0;
  G.score = 0;
  G.runBucks = 0;
  G.haulWeight = 0;
  G.maxShield = 100 + (save.upgrades.plush || 0) * 25;
  G.shield = G.maxShield;
  G.ospReady = true;
  G.invulnTimer = 0;
  G.hitstopTimer = 0;
  G.inCloud = false;
  G.inThermal = false;
  G.flaring = false;
  G.grabbing = false;
  G.trick = null;
  G.trickRotX = G.trickRotY = G.trickRotZ = 0;
  G.momentum = 0;
  G.coyoteThermal = 0;
  G.coyotePull = 0;
  G.coyoteSaves = 0;
  G.inputBuffer = null;
  G.bufferedExecs = 0;
  G.magnetPulls = 0;
  G.hitConfirms = 0;
  G.systemicTriggers = 0;
  G.jackpots = 0;
  G.bestTier = "None";
  G.runTime = 0;
  G.ringsHit = 0;
  G.dronesHit = 0;
  G.balloonsPopped = 0;

  progress.start(dropBoard(save));
  G.pityCounter = save.pityCounter;
  // Consume Catnip Turbo if owned
  if ((save.consumables.catnip || 0) > 0) {
    save.consumables.catnip--;
    progress.checkpoint(save);
    combo.triggerSupercharge(12);
    showCallout("CATNIP TURBO 2× ACTIVE!", "#c06bff");
  }

  cat.root.position.copy(G.pos);
  cat.resetTrails(G.pos);
  btnChute.innerHTML = "<b>JUMP</b><small>14K FT</small>";
  rampPrompt.hidden = false;
  fxCloud.style.opacity = "0";
  setState("playing");
}

function finishRun() {
  G.phase = "landed";
  const distBull = Math.hypot(G.pos.x - world.bullseyePos.x, G.pos.z - world.bullseyePos.z);
  const safeChute = G.vel.y > -24;

  let landLabel = "OCEAN SPLASH";
  let landPts = 150;
  if (distBull < 24) { landLabel = "DEAD-CENTER BULLSEYE!"; landPts = 5000; }
  else if (distBull < 58) { landLabel = "INNER BULLSEYE RING!"; landPts = 2500; }
  else if (distBull < 106) { landLabel = "BULLSEYE ZONE!"; landPts = 1200; }
  else if (distBull < 350) { landLabel = "ISLAND TOUCHDOWN"; landPts = 450; }

  let finalBank = 0;
  if (safeChute) {
    finalBank = combo.bank();
    G.score += finalBank + landPts + (G.flaring ? 600 : 0);
    audio.playComboBank(true);
    audio.playMeow(false);
  } else {
    combo.bail();
    cat.triggerRagdollImpulse(1.5, 18);
    landLabel = "RAGDOLL WIPEOUT (NO CHUTE!)";
    landPts = 0;
    audio.playBalloonPop();
  }

  const scoreBucks = Math.round(G.score / 28);
  const totalBucks = G.runBucks + scoreBucks;
  save.bucks += totalBucks;
  save.runs++;
  if (G.score > save.bestScore) save.bestScore = G.score;
  if (combo.bestRunCombo > save.bestCombo) save.bestCombo = combo.bestRunCombo;
  save.pityCounter = G.pityCounter;
  progress.finish(G.score, save);

  $("r-grade").textContent = safeChute ? `${Math.round(distBull)}M FROM BULLSEYE` : "HARD IMPACT";
  $("r-title").textContent = landLabel;
  $("r-score").textContent = G.score.toLocaleString();
  $("r-combo").textContent = combo.bestRunCombo.toLocaleString();
  $("r-bucks").textContent = `+${totalBucks.toLocaleString()} 🐟`;
  $("r-breakdown").innerHTML = [
    ["Landing Bonus", `+${landPts.toLocaleString()} pts`],
    ["Sky-Rings Threaded", `${G.ringsHit}`],
    ["Drones Swatted / Balloons", `${G.dronesHit} / ${G.balloonsPopped}`],
    ["Best Loot Tier", G.bestTier],
    ["Pity Timer Progress", `${save.pityCounter}/6`]
  ].map(([k, v]) => `<li><span>${k}</span><b>${v}</b></li>`).join("");

  refreshMenuStats();
  setState("results");
}

// Wire buttons
$("btn-play").onclick = startRun;
$("btn-again").onclick = startRun;
$("btn-restart").onclick = startRun;
$("btn-resume").onclick = () => setPaused(false);
$("btn-quit").onclick = () => { refreshMenuStats(); setState("menu"); };
$("btn-r-menu").onclick = () => { refreshMenuStats(); setState("menu"); };
$("btn-pause").onclick = () => { if (G.state === "playing") setPaused(true); };
$("btn-mute").onclick = () => {
  const m = audio.toggleMute();
  $("btn-mute").textContent = m ? "🔇" : "🔊";
};
const openShop = () => { renderShop(); menuEl.hidden = true; shopEl.hidden = false; };
$("btn-shop").onclick = openShop;
$("btn-r-shop").onclick = () => { setState("menu"); openShop(); };
$("btn-shop-close").onclick = () => { shopEl.hidden = true; menuEl.hidden = false; };

// Volume sliders (synced between menu and pause)
function bindSlider(id, isMusic) {
  const el = $(id);
  el.value = isMusic ? audio.vol.music : audio.vol.sfx;
  el.oninput = () => {
    const v = parseFloat(el.value);
    if (isMusic) { audio.setVolume(v, audio.vol.sfx); $("vol-music").value = $("p-vol-music").value = v; }
    else { audio.setVolume(audio.vol.music, v); $("vol-sfx").value = $("p-vol-sfx").value = v; }
  };
}
bindSlider("vol-music", true); bindSlider("p-vol-music", true);
bindSlider("vol-sfx", false); bindSlider("p-vol-sfx", false);
$("btn-mute").textContent = audio.muted ? "🔇" : "🔊";
refreshMenuStats();

// --- Oneshot Protection Damage Handler ---
function takeHazardHit(dmg, reason) {
  if (G.invulnTimer > 0) return;
  const threshold = G.maxShield * 0.35;
  if (G.shield - dmg <= 0 && G.ospReady && G.shield >= threshold) {
    // ONESHOT PROTECTION: survive at 1 HP with invuln + active ragdoll recovery!
    G.shield = 1;
    G.ospReady = false;
    G.invulnTimer = 1.9;
    cat.triggerRagdollImpulse(1.0, 14);
    audio.playOneshotSave();
    flashScreen("rgba(56, 224, 255, 0.45)", 240);
    showCallout("ONESHOT PROTECTION SAVED YOU!", "#38e0ff");
    return;
  }
  G.shield = Math.max(0, G.shield - dmg);
  G.invulnTimer = 1.1;
  cat.triggerRagdollImpulse(0.85, 13);
  combo.bail();
  audio.playBalloonPop();
  flashScreen("rgba(255, 59, 92, 0.45)", 200);
  showCallout(`${reason}! COMBO BAILED`, "#ff5b7e");
}

// --- Physics & Interaction Step ---
function stepGameplay(dt) {
  G.runTime += dt;
  if (G.invulnTimer > 0) G.invulnTimer -= dt;
  if (G.swatCool > 0) G.swatCool -= dt;
  if (G.cloudSkimCool > 0) G.cloudSkimCool -= dt;
  if (G.altBeepCool > 0) G.altBeepCool -= dt;

  // Read combined Touch Stick + Keyboard input
  let inX = stick.active ? stick.x : 0;
  let inY = stick.active ? stick.y : 0;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) inX -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) inX += 1;
  if (keys.has("KeyW") || keys.has("ArrowUp")) inY -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) inY += 1;
  inX = Math.max(-1, Math.min(1, inX));
  inY = Math.max(-1, Math.min(1, inY));

  // Weight Transfer & Drift Forgiveness (smooth spring-lagged steering + gentle auto-level)
  const resp = Math.abs(inX) > 0.05 ? 7.5 : 5.2;
  G.steerX += (inX - G.steerX) * Math.min(1, dt * resp);
  G.steerY += (inY - G.steerY) * Math.min(1, dt * 6.5);
  G.bankAngle += (-G.steerX * 0.62 - G.bankAngle) * Math.min(1, dt * 6.0);

  // Process Input Buffer when ready
  if (G.inputBuffer) {
    if (performance.now() > G.inputBuffer.expires) {
      G.inputBuffer = null;
    } else if (G.inputBuffer.action === "trick" && !G.trick) {
      G.inputBuffer = null;
      G.bufferedExecs++;
      doTrick();
    } else if (G.inputBuffer.action === "swat" && G.swatCool <= 0) {
      G.inputBuffer = null;
      G.bufferedExecs++;
      doSwat();
    }
  }

  // On-ramp waiting state
  if (G.phase === "ramp") {
    audio.setOcclusion(0.82); // Muffled inside plane cabin!
    G.pos.set(0, 1399.6 + Math.sin(G.runTime * 4) * 0.08, 5.2);
    cat.root.position.copy(G.pos);
    return;
  }

  const enc = encumbranceStats(G.haulWeight);
  const harnessLvl = save.upgrades.harness || 0;
  const canopyLvl = save.upgrades.canopy || 0;
  const magLvl = save.upgrades.magnet || 0;

  // --- Freefall / Canopy Aerodynamics (Air Strafing + Momentum Preservation + Encumbrance) ---
  if (G.phase === "freefall") {
    const diving = Math.max(0, G.steerY);
    const gliding = Math.max(0, -G.steerY);
    if (diving > 0.15) G.momentum = Math.min(1, G.momentum + dt * 0.65 * diving);
    else G.momentum = Math.max(0, G.momentum - dt * 0.22);

    const termVel = -(34 + diving * 24 - gliding * 10) * enc.fallMult;
    G.vel.y += (termVel - G.vel.y) * Math.min(1, dt * 2.4);

    // Air Strafing + Momentum-Preserved Glide Lift
    // Chase camera looks down +Z, so world +X is screen-left: negate steerX.
    const strafePow = (48 + harnessLvl * 7 + G.momentum * 24) * enc.liftMult;
    G.vel.x += (-G.steerX * strafePow - G.vel.x) * Math.min(1, dt * 4.2);
    G.vel.z += ((-G.steerY * strafePow * 0.85) - G.vel.z) * Math.min(1, dt * 3.8);

    // Coyote time on safe chute-pull altitude (around 500-900 ft)
    if (G.pos.y > 46 && G.pos.y < 95) G.coyotePull = 0.18;
    else if (G.coyotePull > 0) G.coyotePull -= dt;

    // Low altitude warning beep
    if (G.pos.y < 220 && G.altBeepCool <= 0) {
      audio.playAltBeep(G.pos.y < 120);
      G.altBeepCool = G.pos.y < 120 ? 0.35 : 0.75;
    }
  } else if (G.phase === "canopy") {
    const lift = (1 + canopyLvl * 0.15) * enc.liftMult;
    const targetVy = G.flaring ? -6.5 / lift : -13.5 / lift;
    G.vel.y += (targetVy - G.vel.y) * Math.min(1, dt * 3.5);
    const glideSpd = (38 + canopyLvl * 5) * (G.flaring ? 0.55 : 1.0);
    G.vel.x += (-G.steerX * glideSpd - G.vel.x) * Math.min(1, dt * 3.2);
    G.vel.z += ((-G.steerY * glideSpd) - G.vel.z) * Math.min(1, dt * 3.2);
  }

  // Systemic: Paw Grab hold ticks bonus points
  if (G.grabbing && G.phase === "freefall") {
    G.grabTick += dt;
    if (G.grabTick >= 0.48) {
      G.grabTick = 0;
      combo.add("PAW GRAB", 140, 2.8);
    }
  } else {
    G.grabTick = 0;
  }

  // Advance trick animation
  if (G.trick) {
    G.trick.elapsed += dt;
    const p = Math.min(1, G.trick.elapsed / G.trick.dur);
    const ang = p * Math.PI * 2 * G.trick.dir;
    G.trickRotX = G.trick.axis === "x" ? ang : 0;
    G.trickRotY = G.trick.axis === "y" ? ang : 0;
    G.trickRotZ = G.trick.axis === "z" ? ang : 0;
    if (p >= 1) {
      G.trick = null;
      G.trickRotX = G.trickRotY = G.trickRotZ = 0;
    }
  }

  // Integrate position
  G.pos.addScaledVector(G.vel, dt);
  // Keep within scenic coastal airspace
  G.pos.x = Math.max(-420, Math.min(420, G.pos.x));
  G.pos.z = Math.max(-420, Math.min(420, G.pos.z));
  cat.root.position.copy(G.pos);

  // --- Systemic Interactions: Clouds, Thermals, Rings, Balloons, Drones, Loot, Hazards ---
  // 1. Cumulus Clouds (Sound Occlusion + Condensation Mist + Cloud Skim bonus)
  let inCloudNow = false;
  for (const cz of world.cloudZones) {
    const dx = G.pos.x - cz.x, dy = G.pos.y - cz.y, dz = G.pos.z - cz.z;
    if (dx * dx + dy * dy + dz * dz < cz.r * cz.r) { inCloudNow = true; break; }
  }
  G.inCloud = inCloudNow;
  fxCloud.style.opacity = inCloudNow ? "1" : "0";
  if (inCloudNow && G.cloudSkimCool <= 0) {
    G.cloudSkimCool = 1.8;
    G.systemicTriggers++;
    combo.add("CLOUD SKIM", 180);
    showCallout("CLOUD SKIM! (SOUND MUFFLED)", "#a6ecff");
  }

  // Sound Occlusion level (cloud > behind balloon > clear)
  let occl = inCloudNow ? 0.92 : 0;
  for (const b of world.balloons) {
    if (!b.popped && b.pos.distanceTo(G.pos) < 26) occl = Math.max(occl, 0.55);
  }
  audio.setOcclusion(occl);

  // 2. Thermal Updrafts (+ Coyote Time grace)
  let inTherm = false;
  for (const th of world.thermals) {
    if (Math.abs(G.pos.y - th.pos.y) < th.halfH && Math.hypot(G.pos.x - th.pos.x, G.pos.z - th.pos.z) < th.radius) {
      inTherm = true; break;
    }
  }
  if (inTherm) G.coyoteThermal = 0.16;
  else if (G.coyoteThermal > 0) G.coyoteThermal -= dt;

  if (inTherm || G.coyoteThermal > 0) {
    const boost = G.phase === "canopy" ? 28 : 15;
    G.vel.y = Math.min(10, G.vel.y + boost * dt);
    combo.extend(dt * 1.4);
    if (!G.inThermal) {
      G.systemicTriggers++;
      combo.add(G.phase === "canopy" ? "CHUTE THERMAL LIFT" : "THERMAL RIDE", 260);
      showCallout("THERMAL UPDRAFT!", "#4ef29e");
    }
  }
  G.inThermal = inTherm;

  // 3. Sky-Rings & Storm Supercharge Rings (Favor the Shooter +25% radius)
  const favorMult = 1.25 + magLvl * 0.06;
  let nearestRingD = 999;
  for (const r of world.rings) {
    if (r.hit) continue;
    const d = r.pos.distanceTo(G.pos);
    if (r.pos.y < G.pos.y && d < nearestRingD) nearestRingD = d;
    if (Math.abs(G.pos.y - r.pos.y) < 7.5 && Math.hypot(G.pos.x - r.pos.x, G.pos.z - r.pos.z) < r.radius * favorMult) {
      r.hit = true;
      r.mesh.visible = false;
      G.ringsHit++;
      if (r.isStorm) {
        combo.triggerSupercharge(7.0);
        G.systemicTriggers++;
        combo.add("STORM RING 2×", 500);
        triggerHitConfirm(r.pos, 0xc06bff, "STORM SUPERCHARGE 2×!");
        flashScreen("rgba(192, 107, 255, 0.35)", 160);
      } else {
        combo.add("RING THREAD", 350);
        triggerHitConfirm(r.pos, 0xffbe3b, "RING THREAD!");
      }
      director.noteEvent("Ring Threaded");
    }
  }
  G.nextRingDist = nearestRingD < 999 ? nearestRingD : Math.round(G.pos.y);

  // 4. Hot-Air Balloons (Bounce + Piñata Loot!)
  for (const b of world.balloons) {
    if (b.popped) continue;
    if (b.pos.distanceTo(G.pos) < b.radius + 2.4) {
      b.popped = true;
      b.mesh.visible = false;
      G.balloonsPopped++;
      G.systemicTriggers++;
      G.vel.y = 18; // Huge upward bounce!
      cat.triggerRagdollImpulse(0.42, 8);
      audio.playBalloonPop();
      const drop = rollLoot(G, 1);
      applyLootDrop(drop, b.pos, "BALLOON BOUNCE");
    }
  }

  // 5. Loot Gradient Collectibles (with gentle magnetism)
  const lootPullR = 11 + magLvl * 3.5;
  for (const l of world.loots) {
    if (l.collected) continue;
    const d = l.pos.distanceTo(G.pos);
    if (d < lootPullR) {
      l.pos.lerp(G.pos, Math.min(1, dt * 8));
      l.mesh.position.copy(l.pos);
    }
    if (d < l.radius * favorMult) {
      l.collected = true;
      l.mesh.visible = false;
      const drop = rollLoot(G, 0);
      applyLootDrop(drop, l.pos, "LOOT GRAB");
    }
  }

  // 6. Yarn-Bolt Projectiles (Bullet Magnetism + Hit Confirmation)
  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const pr = world.projectiles[i];
    pr.life -= dt;
    if (pr.target && ((pr.target.kind === "drone" && pr.target.obj.alive) || (pr.target.kind === "balloon" && !pr.target.obj.popped))) {
      const toT = pr.target.obj.mesh.position.clone().sub(pr.mesh.position).normalize();
      pr.vel.lerp(toT.multiplyScalar(155), Math.min(1, dt * 11)); // Homing magnetism!
    }
    pr.mesh.position.addScaledVector(pr.vel, dt);

    let hit = false;
    for (const d of world.drones) {
      if (!d.alive) continue;
      if (d.mesh.position.distanceTo(pr.mesh.position) < d.radius * favorMult + 2.2) {
        d.alive = false;
        d.mesh.visible = false;
        G.dronesHit++;
        combo.add("AIR SWAT", 380);
        triggerHitConfirm(d.mesh.position, 0x38e0ff, "AIR SWAT HIT!");
        hit = true; break;
      }
    }
    if (!hit) {
      for (const b of world.balloons) {
        if (b.popped) continue;
        if (b.pos.distanceTo(pr.mesh.position) < b.radius + 3) {
          b.popped = true;
          b.mesh.visible = false;
          G.balloonsPopped++;
          audio.playBalloonPop();
          const drop = rollLoot(G, 1);
          applyLootDrop(drop, b.pos, "PIÑATA SWAT");
          hit = true; break;
        }
      }
    }
    if (hit || pr.life <= 0) {
      scene.remove(pr.mesh);
      world.projectiles.splice(i, 1);
    }
  }

  // 7. Storm Hazards (Oneshot Protection!)
  for (const h of world.hazards) {
    if (h.cool > 0) continue;
    if (h.pos.distanceTo(G.pos) < h.radius + 1.4) {
      h.cool = 2.0;
      takeHazardHit(G.maxShield * 0.65, "STORM ZAP");
    }
  }

  // Combo expiry banking + Oneshot Protection recharge on 4×+ combo bank
  const banked = combo.update(dt);
  if (banked && banked > 0) {
    G.score += banked;
    audio.playComboBank(banked >= 1800);
    showCallout(`COMBO BANKED +${banked.toLocaleString()}!`, "#4ef29e");
    if (banked >= 1600 && !G.ospReady) {
      G.ospReady = true;
      showCallout("ONESHOT PROTECTION RECHARGED!", "#38e0ff");
    }
  }

  // AI Director update
  director.update(dt, G.pos.y * 10, combo.mult, G.shield / G.maxShield);

  // Touchdown check at Y <= 9.2
  if (G.pos.y <= 9.2) {
    G.pos.y = 9.2;
    finishRun();
  }
}

function applyLootDrop(drop, pos, prefix) {
  G.runBucks += drop.bucks;
  G.haulWeight += drop.weight;
  if (drop.jackpot > 1) G.jackpots++;
  if (drop.tierIdx >= ["None","Common","Uncommon","Rare","Epic","Legendary"].indexOf(G.bestTier) - 1) {
    G.bestTier = drop.tier.name;
  }
  combo.add(`${prefix} (${drop.tier.name})`, drop.pts);
  audio.playLoot(drop.tierIdx);
  const tag = drop.pityTriggered
    ? `PITY ${drop.tier.name.toUpperCase()}! +${drop.bucks} 🐟`
    : drop.jackpot > 1
      ? `${drop.jackpot}× JACKPOT ${drop.tier.name.toUpperCase()}! +${drop.bucks} 🐟`
      : `${drop.tier.name.toUpperCase()} +${drop.bucks} 🐟`;
  triggerHitConfirm(pos, drop.tier.color, tag);
  director.noteEvent(`${drop.tier.name} Drop`);
}

// --- HUD Update ---
function updateHud() {
  const altFt = Math.max(0, Math.round(G.pos.y * 10));
  hudAlt.textContent = altFt.toLocaleString();
  altPill.classList.toggle("warn", altFt <= 4500 && altFt > 2000 && G.phase === "freefall");
  altPill.classList.toggle("danger", altFt <= 2000 && G.phase === "freefall");

  hudScore.textContent = G.score.toLocaleString();
  hudBucks.textContent = (save.bucks + G.runBucks).toLocaleString();

  const knots = Math.round(G.vel.length() * 2.1);
  hudSpeed.textContent = `${knots} KT`;

  const enc = encumbranceStats(G.haulWeight);
  hudWeight.hidden = G.haulWeight < 0.5;
  hudWeight.textContent = `⚖️ ${enc.label}`;

  hudShield.textContent = `🛡️ ${Math.round((G.shield / G.maxShield) * 100)}%${G.ospReady ? " ★" : ""}`;
  hudRival.hidden = Math.abs(G.rivalGap) > 25 || G.phase === "ramp";
  if (!hudRival.hidden) hudRival.textContent = `🏁 RIVAL ${G.rivalGap >= 0 ? "+" : ""}${G.rivalGap}m`;

  if (combo.active) {
    comboWrap.hidden = false;
    comboPts.textContent = combo.currentTotal().toLocaleString();
    comboMult.textContent = `×${combo.mult}${combo.supercharge > 1 ? " ⚡2×" : ""}`;
    comboChain.textContent = combo.chain.join(" + ");
    comboBarFill.style.transform = `scaleX(${Math.max(0, Math.min(1, combo.timer / combo.maxTimer))})`;
  } else {
    comboWrap.hidden = true;
  }
}

// --- Main Animation Loop ---
let lastTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  let dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  // Adaptive resolution step-down if FPS dips on mobile
  G.fpsAccum += dt;
  G.fpsFrames++;
  if (G.fpsAccum >= 2.0) {
    const fps = G.fpsFrames / G.fpsAccum;
    if (fps < 46 && resScale > 0.72) { resScale = Math.max(0.7, resScale - 0.12); resize(); }
    else if (fps > 57 && resScale < 1.0) { resScale = Math.min(1.0, resScale + 0.08); resize(); }
    G.fpsAccum = 0; G.fpsFrames = 0;
  }

  if (G.calloutTimer > 0) {
    G.calloutTimer -= dt;
    if (G.calloutTimer <= 0) calloutEl.classList.remove("show");
  }
  if (G.hitmarkerTimer > 0) {
    G.hitmarkerTimer -= dt;
    if (G.hitmarkerTimer <= 0) hitmarker.classList.remove("active");
  }

  // Micro-hitstop freeze-frame on Hit Confirmation
  const simDt = G.hitstopTimer > 0 ? dt * 0.12 : dt;
  if (G.hitstopTimer > 0) G.hitstopTimer = Math.max(0, G.hitstopTimer - dt);

  if (G.state === "playing") {
    stepGameplay(simDt);
    updateHud();
  }

  if (G.state === "playing" && G.phase !== "ramp") {
    world.plane.position.z -= simDt * 42;
  }
  const speed01 = Math.min(1, G.vel.length() / 65);
  G.rivalGap = world.update(simDt, G.pos, combo.mult);

  cat.update(simDt, {
    speed01,
    steerX: G.steerX,
    steerY: G.steerY,
    grabbing: G.grabbing,
    canopyOpen: G.phase === "canopy",
    onRamp: G.phase === "ramp" || G.state === "menu",
    flaring: G.flaring,
    altFt: G.pos.y * 10,
    comboMult: combo.mult,
    supercharged: combo.supercharge > 1,
    trickRotX: G.trickRotX,
    trickRotY: G.trickRotY,
    trickRotZ: G.trickRotZ
  });

  // Dynamic Camera Rig
  if (G.state === "menu") {
    const a = now * 0.0004;
    camera.position.set(Math.sin(a) * 2.4 + 1.2, 1400.6, 8.8 + Math.cos(a) * 0.8);
    camera.lookAt(0, 1399.7, 5.0);
    camera.fov = 54;
    camera.updateProjectionMatrix();
  } else if (G.phase === "ramp") {
    camera.position.set(0.6, 1400.7, 2.6);
    camera.lookAt(0, 1399.3, 10.5);
  } else {
    const isChute = G.phase === "canopy";
    const camOff = new THREE.Vector3(
      -G.steerX * 1.5,
      isChute ? 3.8 : 4.2 + speed01 * 1.4,
      isChute ? -9.8 : -5.6
    );
    const desired = G.pos.clone().add(camOff);
    camera.position.lerp(desired, Math.min(1, dt * 9.0));
    const lookTarget = G.pos.clone().add(new THREE.Vector3(G.steerX * 1.6, isChute ? 1.4 : -2.2, isChute ? 4.5 : 2.5));
    camera.lookAt(lookTarget);
    camera.rotation.z += G.bankAngle * 0.22;

    if (G.shakeTimer > 0) {
      G.shakeTimer -= dt;
      camera.position.x += (Math.random() - 0.5) * G.shakeMag;
      camera.position.y += (Math.random() - 0.5) * G.shakeMag;
    }

    const targetFov = isChute ? 62 : 64 + speed01 * 16 + G.momentum * 8;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
  }

  audio.update(dt, {
    mode: G.state === "menu" ? "menu" : G.phase,
    speed01,
    comboHeat: combo.mult
  });

  renderer.render(scene, camera);
}

lifecycle(() => { if (G.state === "playing") setPaused(true); }, () => { lastTime = performance.now(); });
requestAnimationFrame(loop);
progress.mount({
  hosts: [menuEl.querySelector('.btn-row'), resultsEl.querySelector('.btn-row')],
  boards: { 'stock-v1': 'Stock · no boosts', 'open-v1': 'Open · gear or catnip' },
  describe: d => `${d.bestScore} points · ${d.runs} drops · ${d.bucks} Fish Bucks · ${d.consumables.catnip} catnip · pity ${d.pityCounter}/6`,
  apply(d) {
    Object.assign(save, structuredClone(d));
    cat.setCanopyPalette(save.canopyIdx);
    refreshMenuStats();
    if (!shopEl.hidden) renderShop();
  },
});
