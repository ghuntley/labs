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
import { createProgress, lifecycle, storage } from "../../progress.js";
import { tuning } from "./tuning.js";
import { FlightControls, sampleStick, trickIndex } from "./controls.js";
import { FlightClock, steer, fly, thermalStep } from "./flight.js";
import { ChaseCamera } from "./camera.js";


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
const camera = new THREE.PerspectiveCamera(tuning.camera.baseFovDeg, window.innerWidth / window.innerHeight, 0.2, 5200);
const rig = new ChaseCamera(camera);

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
const clock = new FlightClock();
const controls = new FlightControls(startTrick, fireSwat);
const previousPos = new THREE.Vector3();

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
  shakeTimer: 0,
  flashSec: 0,
  flashCooldownSec: 0,
  inCloud: false,
  cloudSkimCool: 0,
  inThermal: false,
  trickIdx: 0,
  momentum: 0, // 0..1 preserved kinetic energy
  altBeepCool: 0,

  // Coyote Time & Input Buffering
  coyoteThermal: 0,
  coyotePull: 0,
  coyoteSaves: 0,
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

// Device-only comfort setting, never sent with the progress slot.
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const effectsKey = "skycat.reduce-effects";
const comfortBoxes = [$("reduce-effects"), $("p-reduce-effects")];
let preferReduced = storage.get(effectsKey) === "true";
let reduced;
function clearFeedback() {
  G.shakeTimer = G.flashSec = G.hitmarkerTimer = 0;
  fxFlash.style.opacity = "0";
  hitmarker.classList.remove("active");
}
function syncEffects() {
  reduced = !tuning.effects.enabled || motion.matches || preferReduced;
  document.body.dataset.reduced = String(reduced);
  for (const box of comfortBoxes) {
    box.checked = reduced;
    box.disabled = motion.matches || !tuning.effects.enabled;
  }
  if (reduced) clearFeedback();
}
for (const box of comfortBoxes) box.onchange = () => {
  preferReduced = box.checked;
  storage.set(effectsKey, String(preferReduced));
  syncEffects();
};
motion.addEventListener("change", syncEffects);
syncEffects();

function showCallout(text, color = "#ffffff") {
  calloutEl.textContent = text;
  calloutEl.style.color = color;
  calloutEl.classList.add("show");
  G.calloutTimer = 1.45;
}

function flashScreen(rgba, durationSec) {
  if (reduced || G.flashCooldownSec > 0 || durationSec <= 0) return;
  G.flashSec = durationSec;
  G.flashCooldownSec = tuning.effects.flashSpacingSec;
  fxFlash.style.background = rgba;
  fxFlash.style.opacity = String(tuning.effects.flashOpacityRatio);
}

function triggerHitConfirm(pos, colorHex, label) {
  G.hitConfirms++;
  const fx = tuning.effects;
  clock.hitstopSec = fx.hitstopSec;
  if (!reduced) {
    G.shakeTimer = fx.shakeSec;
    hitmarker.classList.add("active");
    G.hitmarkerTimer = fx.hitmarkerSec;
    if (fx.vibrationMs > 0) try { navigator.vibrate?.(fx.vibrationMs); } catch {}
  }
  world.spawnBurst(pos, colorHex, 16);
  audio.playHitConfirm(combo.mult);
  director.noteHit();
  if (label) showCallout(label, "#ffbe3b");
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

function press(action) {
  if (G.state !== "playing") return;
  if (G.phase === "ramp") { leapFromPlane(); return; }
  // Capture the intended move now, not the lagging pose or a later release.
  action.press(tuning.input.pressDirectionEnabled ? controls.direction : { x: G.steerX, y: G.steerY });
}

function startTrick(intent) {
  const cfg = tuning.buffer;
  if (G.phase === "canopy") {
    audio.playTrick(combo.mult);
    combo.add("CANOPY SPIRAL", 220);
    showCallout("CANOPY SPIRAL!", "#4ef29e");
    return { axis: "z", dir: intent.x >= 0 ? 1 : -1, durationSec: cfg.spiralDurationSec };
  }
  const idx = trickIndex(intent, G.trickIdx++ % cfg.tricks.length);
  const spec = cfg.tricks[idx];
  const harnessBoost = 1 + (save.upgrades.harness || 0) * cfg.harnessSpinRatioPerLevel;
  const momBoost = 1 + G.momentum * cfg.momentumSpinRatio;

  const enc = encumbranceStats(G.haulWeight);
  const res = combo.add(spec.name, Math.round(spec.pts * enc.diveBonus));
  audio.playTrick(combo.mult);
  if (Math.random() < 0.32) audio.playMeow(true);
  showCallout(res.stale ? `${spec.name} (STALE)` : `${spec.name} +${res.gained}`, "#ffbe3b");
  return { ...spec, durationSec: spec.durationSec / (harnessBoost * momBoost) };
}

function fireSwat(intent) {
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

  const dir = new THREE.Vector3(-intent.x * 0.35, -0.88, 0.35).normalize();
  if (bestTarget) {
    dir.copy(bestTarget.obj.mesh.position).sub(G.pos).normalize();
    G.magnetPulls++;
  }
  world.spawnYarnBolt(G.pos.clone().add(new THREE.Vector3(0, -0.5, 0.6)), dir, bestTarget);
  audio.playSwat();
  return { durationSec: tuning.buffer.swatCooldownSec };
}

function doChuteOrFlare(source) {
  if (G.state !== "playing") return;
  if (G.phase === "ramp") { leapFromPlane(); return; }
  if (G.phase === "freefall") {
    const altFt = G.pos.y * 10;
    if (altFt < 520 && G.coyotePull > 0) {
      G.coyoteSaves++;
      showCallout("COYOTE PULL SAVE!", "#4ef29e");
    }
    G.phase = "canopy";
    controls.deploy();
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
    controls.flares.add(source);
  }
}

// --- Keyboard Listeners ---
window.addEventListener("keydown", (e) => {
  if (G.state === "playing" && ["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space","Enter"].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === "KeyM") {
    const m = audio.toggleMute();
    $("btn-mute").textContent = m ? "🔇" : "🔊";
  } else if (e.code === "KeyP" || e.code === "Escape") {
    if (G.state === "playing") setPaused(true);
    else if (G.state === "paused") setPaused(false);
  } else if (G.state === "playing") {
    controls.keys.add(e.code);
    if (e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight") press(controls.trick);
    else if (e.code === "KeyE" || e.code === "KeyF") controls.grabs.add(e.code);
    else if (e.code === "KeyJ") press(controls.swat);
    else if (e.code === "KeyC" || e.code === "Enter") doChuteOrFlare(e.code);
  }
});

window.addEventListener("keyup", (e) => controls.release(e.code));
window.addEventListener("blur", () => { if (G.state === "playing") setPaused(true); });

canvas.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse") press(controls.swat);
});

// --- iPhone Touch Joystick & Thumb Buttons ---
const stick = { id: null, cx: 0, cy: 0 };
const pressed = new Map();
function updateStick(clientX, clientY) {
  controls.stick = sampleStick(clientX - stick.cx, clientY - stick.cy);
  const { dxPx, dyPx } = controls.stick;
  stickKnob.style.transform = `translate(calc(-50% + ${dxPx}px), calc(-50% + ${dyPx}px))`;
}

stickZone.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (stick.id !== null || G.state !== "playing") return;
  const rect = $("stick-base").getBoundingClientRect();
  stick.id = e.pointerId;
  stick.cx = rect.left + rect.width / 2;
  stick.cy = rect.top + rect.height / 2;
  stickZone.setPointerCapture(e.pointerId);
  updateStick(e.clientX, e.clientY);
});
stickZone.addEventListener("pointermove", (e) => {
  if (e.pointerId !== stick.id) return;
  e.preventDefault();
  updateStick(e.clientX, e.clientY);
});
const endStick = (e) => {
  if (e.pointerId !== stick.id) return;
  stick.id = null;
  controls.stick = { x: 0, y: 0 };
  stickKnob.style.transform = "";
};
stickZone.addEventListener("pointerup", endStick);
stickZone.addEventListener("pointercancel", endStick);
stickZone.addEventListener("lostpointercapture", endStick);

function bindTouchBtn(el, onDown) {
  el.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (G.state !== "playing") return;
    el.setPointerCapture(e.pointerId);
    pressed.set(e.pointerId, el);
    el.classList.add("pressed");
    onDown(e.pointerId);
  });
  const rel = (e) => {
    if (pressed.get(e.pointerId) !== el) return;
    pressed.delete(e.pointerId);
    controls.release(e.pointerId);
    if (![...pressed.values()].includes(el)) el.classList.remove("pressed");
  };
  el.addEventListener("pointerup", rel);
  el.addEventListener("pointercancel", rel);
  el.addEventListener("lostpointercapture", rel);
}
bindTouchBtn(btnTrick, () => press(controls.trick));
bindTouchBtn(btnSwat, () => press(controls.swat));
bindTouchBtn(btnGrab, id => controls.grabs.add(id));
bindTouchBtn(btnChute, doChuteOrFlare);

function releasePointers() {
  if (stick.id !== null) {
    if (stickZone.hasPointerCapture(stick.id)) stickZone.releasePointerCapture(stick.id);
    endStick({ pointerId: stick.id });
  }
  for (const [id, el] of pressed) {
    el.classList.remove("pressed");
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
  }
  pressed.clear();
}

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
  if (st !== "playing") {
    releasePointers();
    if (st === "paused") controls.pause();
    else controls.reset();
    clearFeedback();
  }
  document.body.dataset.state = st;
  menuEl.hidden = st !== "menu";
  pauseEl.hidden = st !== "paused";
  resultsEl.hidden = st !== "results";
  if (st !== "menu") shopEl.hidden = true;
  if (st === "menu" || st === "results") progress.menu();
}

function setPaused(p) {
  if (p) {
    renderTelemetry($("p-sys-grid"));
    setState("paused");
  } else {
    lastTime = performance.now();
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
  controls.reset();
  clock.reset();
  previousPos.copy(G.pos);
  rig.ramp(G.pos);
  clearFeedback();
  G.flashCooldownSec = G.calloutTimer = 0;
  calloutEl.classList.remove("show");
  G.invulnTimer = G.altBeepCool = G.cloudSkimCool = 0;
  G.inCloud = G.inThermal = false;
  G.trickIdx = 0;
  cat.ragdollTimer = 0;
  G.momentum = 0;
  G.coyoteThermal = 0;
  G.coyotePull = 0;
  G.coyoteSaves = 0;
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
  updateHud();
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
    G.score += finalBank + landPts + (controls.flaring ? 600 : 0);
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
    flashScreen("rgba(56, 224, 255, 0.45)", tuning.effects.protectionFlashSec);
    showCallout("ONESHOT PROTECTION SAVED YOU!", "#38e0ff");
    return;
  }
  G.shield = Math.max(0, G.shield - dmg);
  G.invulnTimer = 1.1;
  cat.triggerRagdollImpulse(0.85, 13);
  combo.bail();
  audio.playBalloonPop();
  flashScreen("rgba(255, 59, 92, 0.45)", tuning.effects.damageFlashSec);
  showCallout(`${reason}! COMBO BAILED`, "#ff5b7e");
}

// --- Physics & Interaction Step ---
function stepGameplay(dt) {
  G.runTime += dt;
  if (G.invulnTimer > 0) G.invulnTimer -= dt;
  if (G.cloudSkimCool > 0) G.cloudSkimCool -= dt;
  if (G.altBeepCool > 0) G.altBeepCool -= dt;

  const intent = controls.direction;
  steer(G, intent, dt);
  if (controls.trick.advance(dt)) G.bufferedExecs++;
  if (controls.swat.advance(dt)) G.bufferedExecs++;

  // On-ramp waiting state
  if (G.phase === "ramp") {
    audio.setOcclusion(0.82); // Muffled inside plane cabin!
    G.pos.set(0, 1399.6 + Math.sin(G.runTime * 4) * 0.08, 5.2);
    return;
  }

  const enc = encumbranceStats(G.haulWeight);
  const magLvl = save.upgrades.magnet || 0;

  fly(G, intent, controls.flaring, enc, save.upgrades, dt);
  if (G.phase === "freefall") {
    if (G.pos.y > 46 && G.pos.y < 95) G.coyotePull = tuning.timing.pullGraceSec;
    else if (G.coyotePull > 0) G.coyotePull -= dt;

    // Low altitude warning beep
    if (G.pos.y < 220 && G.altBeepCool <= 0) {
      audio.playAltBeep(G.pos.y < 120);
      G.altBeepCool = G.pos.y < 120 ? 0.35 : 0.75;
    }
    if (controls.grabDue(dt)) combo.add("PAW GRAB", 140, 2.8);
  }

  // Integrate position
  G.pos.addScaledVector(G.vel, dt);
  // Keep within scenic coastal airspace
  G.pos.x = Math.max(-420, Math.min(420, G.pos.x));
  G.pos.z = Math.max(-420, Math.min(420, G.pos.z));

  // --- Systemic Interactions: Clouds, Thermals, Rings, Balloons, Drones, Loot, Hazards ---
  // 1. Cumulus Clouds (Sound Occlusion + Condensation Mist + Cloud Skim bonus)
  let inCloudNow = false;
  for (const cz of world.cloudZones) {
    const dx = G.pos.x - cz.x, dy = G.pos.y - cz.y, dz = G.pos.z - cz.z;
    if (dx * dx + dy * dy + dz * dz < cz.r * cz.r) { inCloudNow = true; break; }
  }
  if (G.inCloud !== inCloudNow) fxCloud.style.opacity = inCloudNow ? "1" : "0";
  G.inCloud = inCloudNow;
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
  const thermal = thermalStep(G, inTherm, dt);
  if (thermal.liftSec > 0) combo.extend(thermal.liftSec * tuning.timing.comboExtensionRatio);
  if (thermal.entered) {
    G.systemicTriggers++;
    combo.add(G.phase === "canopy" ? "CHUTE THERMAL LIFT" : "THERMAL RIDE", 260);
    showCallout("THERMAL UPDRAFT!", "#4ef29e");
  }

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
        flashScreen("rgba(192, 107, 255, 0.35)", tuning.effects.stormFlashSec);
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

// The world (including drones and hazard cooldowns) shares the player's clock.
function stepFlight(dt) {
  previousPos.copy(G.pos);
  stepGameplay(dt);
  if (G.phase !== "ramp") world.plane.position.z -= dt * 42;
  G.rivalGap = world.update(dt, G.pos, combo.mult);
  return G.state === "playing";
}

// --- Main Animation Loop ---
let lastTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.max(0, Math.min(tuning.timing.maxCatchUpSec, (now - lastTime) / 1000));
  lastTime = now;

  if (G.state === "paused") {
    // Keep the audio scheduler current without advancing flight or the world.
    audio.update(dt, { mode: "menu" });
    return;
  }

  // Adaptive resolution step-down if FPS dips on mobile
  G.fpsAccum += dt;
  G.fpsFrames++;
  if (G.fpsAccum >= 2.0) {
    const fps = G.fpsFrames / G.fpsAccum;
    if (fps < 46 && resScale > 0.72) { resScale = Math.max(0.7, resScale - 0.12); resize(); }
    else if (fps > 57 && resScale < 1.0) { resScale = Math.min(1.0, resScale + 0.08); resize(); }
    G.fpsAccum = 0; G.fpsFrames = 0;
  }

  G.flashCooldownSec = Math.max(0, G.flashCooldownSec - dt);
  if (G.flashSec > 0) {
    G.flashSec -= dt;
    if (G.flashSec <= 0) fxFlash.style.opacity = "0";
  }
  if (G.calloutTimer > 0) {
    G.calloutTimer -= dt;
    if (G.calloutTimer <= 0) calloutEl.classList.remove("show");
  }
  if (G.hitmarkerTimer > 0) {
    G.hitmarkerTimer -= dt;
    if (G.hitmarkerTimer <= 0) hitmarker.classList.remove("active");
  }

  let simDt = dt;
  if (G.state === "playing") {
    simDt = clock.advance(dt, stepFlight);
    cat.root.position.lerpVectors(previousPos, G.pos, G.state === "playing" ? clock.alpha : 1);
    updateHud();
  } else {
    G.rivalGap = world.update(dt, G.pos, combo.mult);
  }
  const speed01 = Math.min(1, G.vel.length() / tuning.camera.fullSpeedMps);
  const trick = controls.trick.current;
  const angle = trick ? (1 - controls.trick.remainingSec / trick.durationSec) * Math.PI * 2 * trick.dir : 0;

  cat.update(simDt, {
    speed01,
    steerX: G.steerX,
    steerY: G.steerY,
    grabbing: controls.grabbing,
    reduced,
    canopyOpen: G.phase === "canopy",
    onRamp: G.phase === "ramp" || G.state === "menu",
    flaring: controls.flaring,
    altFt: G.pos.y * 10,
    comboMult: combo.mult,
    supercharged: combo.supercharge > 1,
    trickRotX: trick?.axis === "x" ? angle : 0,
    trickRotY: trick?.axis === "y" ? angle : 0,
    trickRotZ: trick?.axis === "z" ? angle : 0
  });

  rig.update(dt, G, cat.root.position, speed01, reduced);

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
