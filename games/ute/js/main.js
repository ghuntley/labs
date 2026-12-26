import * as THREE from "three";
import { Sound } from "./audio.js";
import { createProgress, lifecycle, storage } from "../../progress.js";
import { tuning } from "./tuning.js";
import { Controls } from "./controls.js";
import { advance, honk, resetDriver, steer, updateHorn } from "./drive.js";
import { pick } from "./lines.js";
import * as W from "./world.js";

const $ = (id) => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sound = new Sound();

const LANE = 2; // Keep left: you drive at x = -2, oncoming traffic at +2.
const SERVO_EVERY = [7000, 9500];
const TANK = 11000; // Metres on a full tank at a steady cruise.

// Renderer, scene, camera -----------------------------------------------------

const canvas = $("game");
const phone = matchMedia("(pointer: coarse)").matches;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: "high-performance" });
let dpr = Math.min(devicePixelRatio, 2);
renderer.setPixelRatio(dpr);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#05060d");
scene.fog = new THREE.FogExp2("#0d1022", 0.012);
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 1400);

const { mesh: skyMesh, moonDir } = W.sky();
scene.add(skyMesh);
scene.add(new THREE.HemisphereLight("#4a5a99", "#4a2210", 1.6));
const moon = new THREE.DirectionalLight("#a9bcff", 1.1);
moon.position.copy(moonDir).multiplyScalar(100);
scene.add(moon, moon.target);
const ground = W.ground();
const scatter = W.scatter();
const signs = W.signs();
const dust = W.dust();
scene.add(ground.group, scatter.group, signs.group, dust.points);
const car = W.ute();
scene.add(car.root);
const servoLamp = new THREE.PointLight("#ffe3b0", 0, 45, 1.4);
scene.add(servoLamp);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 78 : 62;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

// Input ---------------------------------------------------------------------------

const controls = new Controls();
const pads = Object.fromEntries([...document.querySelectorAll("#touch button")].map(b => [b.dataset.act, b]));
const KEYS = {
  KeyW: "gas", ArrowUp: "gas", KeyS: "brake", ArrowDown: "brake", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
  Space: "hand", KeyH: "horn", KeyB: "beam", KeyC: "cam", KeyR: "radio",
};
const ONESHOT = {
  horn: () => { sound.play("horn"); honk(s); },
  beam: toggleBeam, cam: () => (s.cam = (s.cam + 1) % 2), radio,
};
function press(id, act) {
  if (!controls.press(id, act)) return;
  pads[act]?.classList.add("on");
  ONESHOT[act]?.();
}
function release(id) {
  const act = controls.release(id);
  if (act && !controls.has(act)) pads[act]?.classList.remove("on");
}
addEventListener("keydown", (e) => {
  if (e.repeat || e.composedPath().some(n => n.matches?.('input, textarea, select, [contenteditable="true"]'))) return;
  if (e.code === "KeyM") return setMute(!sound.muted);
  if (e.code === "KeyP" || e.code === "Escape") return mode === "play" ? setMode("paused") : mode === "paused" && setMode("play");
  if (e.code === "Enter" && ["menu", "ending", "over"].includes(mode) && !e.composedPath().some(n => n.matches?.("button, a"))) return newGame();
  const act = KEYS[e.code];
  if (!act || mode !== "play") return;
  e.preventDefault();
  press(e.code, act);
});
addEventListener("keyup", (e) => release(e.code));
function pause() { if (mode === "play") setMode("paused"); }
addEventListener("blur", pause);
lifecycle(pause, () => { last = performance.now(); });

// A second finger may work the pedals, but can't steal or release the wheel.
const wheel = $("wheel");
let wheelId = null, wheelX = 0;
wheel.addEventListener("pointerdown", (e) => {
  if (mode !== "play" || wheelId !== null) return;
  e.preventDefault();
  wheelId = e.pointerId;
  wheelX = e.clientX;
  wheel.setPointerCapture(wheelId);
});
wheel.addEventListener("pointermove", (e) => {
  if (e.pointerId !== wheelId) return;
  const range = wheel.clientWidth * tuning.thumb.travelWidthRatio;
  const raw = clamp((e.clientX - wheelX) / range, -1, 1);
  controls.drag(raw);
  wheel.style.setProperty("--k", `${raw * range}px`);
});
function centreWheel() {
  wheelId = null;
  controls.drag(0);
  wheel.style.removeProperty("--k");
}
for (const [act, b] of Object.entries(pads)) {
  b.addEventListener("pointerdown", (e) => {
    if (mode !== "play") return;
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    press(e.pointerId, act);
  });
}
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  wheel.addEventListener(type, e => { if (wheelId === e.pointerId) centreWheel(); });
  for (const b of Object.values(pads)) b.addEventListener(type, e => release(e.pointerId));
}
function dropInputs() {
  if (wheelId !== null && wheel.hasPointerCapture(wheelId)) wheel.releasePointerCapture(wheelId);
  centreWheel();
  for (const [id, act] of controls.held) {
    const b = pads[act];
    if (typeof id === "number" && b.hasPointerCapture(id)) b.releasePointerCapture(id);
    b?.classList.remove("on");
  }
  resetDriver(s, controls);
}

// UI --------------------------------------------------------------------------------

const progress = createProgress("ute");
let mode = "menu", best = progress.data.metres / 1000, s = null;
function setMode(m) {
  mode = m;
  document.body.dataset.state = m;
  if (m === "menu" || m === "over") progress.menu();
  dropInputs();
  stopEffects();
  if (m === "menu") { sound.setSong("menu"); clearRun(); }
  if (m === "play") { last = performance.now(); sound.setSong(sound.radio); }
  if (m !== "play") sound.idle();
}
function setMute(m) {
  if (m !== sound.muted) sound.toggleMute();
  $("mute").textContent = sound.muted ? "🔇 Unmute (M)" : "🔊 Mute (M)";
}
$("mute").onclick = () => setMute(!sound.muted);
for (const bus of ["music", "sfx"]) {
  const el = $(`vol-${bus}`);
  el.value = sound.vol[bus];
  el.oninput = () => { sound.setVolume(bus, +el.value); if (bus === "sfx") sound.play("horn"); };
}
setMute(sound.muted);
sound.onState((st) => { $("unmute").hidden = st === "running"; });
$("unmute").onclick = () => sound.start();
$("play").onclick = $("again").onclick = () => newGame();
$("resume").onclick = () => setMode("play");
$("pause-btn").onclick = pause;
$("quit").onclick = $("to-menu").onclick = () => setMode("menu");
$("menu-best").textContent = best.toFixed(1);

let capT = 0;
function say(key, vars) {
  $("caption").textContent = pick(key, vars);
  $("caption").style.opacity = 1;
  capT = 3.2;
}

const systemMotion = matchMedia("(prefers-reduced-motion: reduce)");
const motionOptions = document.querySelectorAll("[data-reduce-motion]");
let userReduced = storage.get("ute.reduceMotion") === "1";
let reducedMotion = false, flashAnimation;
function stopEffects() {
  flashAnimation?.cancel();
  if (s) s.shake = 0;
}
function applyMotion() {
  reducedMotion = systemMotion.matches || userReduced;
  for (const option of motionOptions) {
    option.checked = reducedMotion;
    option.disabled = systemMotion.matches;
  }
  if (reducedMotion) stopEffects();
}
for (const option of motionOptions) option.onchange = () => {
  userReduced = option.checked;
  storage.set("ute.reduceMotion", userReduced ? "1" : "0");
  applyMotion();
};
systemMotion.addEventListener("change", applyMotion);
applyMotion();
function flash() {
  const t = tuning.motion;
  if (reducedMotion || !t.flashOpacityRatio || s.flashWaitSec > 0) return;
  s.flashWaitSec = t.minFlashIntervalSec;
  flashAnimation?.cancel();
  flashAnimation = $("flash").animate([{ opacity: t.flashOpacityRatio }, { opacity: 0 }], t.flashFadeSec * 1000);
}

// Run ---------------------------------------------------------------------------------

function clearRun() {
  if (!s) return;
  for (const o of [...s.animals, ...s.trains, s.servo].filter(Boolean)) scene.remove(o.g);
  car.bar.rotation.x = car.bar.position.y = 0;
  servoLamp.intensity = 0;
  s = null;
}

function newGame() {
  progress.start();
  sound.start();
  clearRun();
  s = {
    x: -LANE, z: 0, heading: 0, vx: 0, vz: 0, speed: 0, steer: 0, yaw: 0,
    elapsedSec: 0, flashWaitSec: 0, dustCredit: 0,
    hp: 100, fuel: 100, bar: true, chiko: 0, boostT: 0, beam: false, cam: 0, misses: 0,
    pitch: 0, pv: 0, roll: 0, rv: 0, bob: 0, shake: 0, offroad: 0,
    animals: [], trains: [], servo: null, nextServo: rnd(...SERVO_EVERY) * 0.7, servicing: 0,
    nextAnimal: 160, trainT: rnd(14, 22), lastKm: 0, cbT: rnd(20, 40), driftSaid: 0,
    fuelSaid: false, ended: false,
  };
  sound.play("start");
  setMode("play");
  hudKey = "";
  hud();
  say("start");
}

function toggleBeam() {
  s.beam = !s.beam;
  sound.play("beam");
  if (s.beam && s.trains.some((t) => s.z - t.pos.z < 300 && t.pos.z < s.z)) say("beam");
}

function radio() {
  $("station").textContent = sound.changeStation() === "pub" ? "Triple Pub FM" : "Boogie 102.7";
  say("radio");
}

// Spawning ----------------------------------------------------------------------------

function spawnAnimal() {
  const km = -s.z / 1000;
  const r = Math.random();
  const kind = r < 0.62 ? "roo" : r < 0.76 ? "emu" : r < 0.9 || km < 2 ? "wombat" : "camel";
  const mob = kind === "roo" && Math.random() < 0.35 ? 3 : 1;
  const side = Math.random() < 0.5 ? -1 : 1;
  const z = s.z - rnd(140, 200);
  for (let i = 0; i < mob; i++) {
    const g = W.animal(kind);
    const a = { kind, g, state: "lurk", vx: 0, vz: 0, phase: rnd(0, 6), trigger: rnd(35, 75) + i * 6, minDx: 99, passed: false, hit: false };
    g.position.set(side * rnd(9, 18), 0, z - i * rnd(3, 8));
    if (kind === "wombat") {
      // Wombats are already on the road, waddling.
      g.position.x = rnd(-5, 5);
      a.state = "cross";
      a.vx = rnd(0.5, 1) * (Math.random() < 0.5 ? -1 : 1);
    }
    a.pos = g.position.clone();
    a.prev = a.pos.clone();
    g.rotation.y = Math.PI / 2 * -side;
    scene.add(g);
    s.animals.push(a);
  }
}

function spawnTrain() {
  const g = W.roadTrain();
  g.position.set(LANE, 0, s.z - 520);
  scene.add(g);
  s.trains.push({ g, pos: g.position.clone(), prev: g.position.clone(), v: rnd(26, 30), horned: false, passed: false, minDx: 99 });
  if (Math.random() < 0.6) { sound.play("cb"); say("cb"); }
}

function spawnServo() {
  const g = W.servo();
  g.position.set(0, 0, s.z - 560);
  scene.add(g);
  s.servo = { g, done: false };
  servoLamp.position.set(-12, 4.2, g.position.z);
  servoLamp.intensity = 300;
  say("servoSoon");
}

// Update ------------------------------------------------------------------------------

function hit(kind, a) {
  const hard = { roo: 34, emu: 25, wombat: 55, camel: 100, train: 100 }[kind];
  if (!reducedMotion) s.shake = 1;
  if (kind === "roo" && s.bar) {
    s.bar = false;
    car.bar.rotation.x = 0.35;
    car.bar.position.y = -0.1;
    sound.play("bar");
    say("bar");
    s.speed *= 0.8;
  } else {
    s.hp -= hard;
    sound.play(kind === "camel" || kind === "train" ? "crash" : "thud");
    s.speed *= kind === "wombat" ? 0.35 : kind === "camel" ? 0.1 : 0.7;
    say(kind === "wombat" ? "wombat" : kind === "camel" ? "camel" : "hurt");
    flash();
  }
  if (a) {
    a.hit = true;
    a.state = "gone";
    a.vx = (a.pos.x - s.x || 1) * 3;
    a.vz = -s.speed * 0.6;
  }
  if (s.hp <= 0) end("over");
}

function end(key) {
  if (s.ended) return;
  s.ended = true;
  dropInputs();
  sound.sting("over");
  sound.idle();
  const km = -s.z / 1000;
  const metres = Math.max(0, Math.round(-s.z));
  const isBest = metres > Math.round(best * 1000);
  if (isBest) best = metres / 1000;
  progress.finish(metres, isBest ? { metres } : null);
  $("over-title").textContent = key === "empty" ? "Out of fuel" : "Ute's cactus";
  $("over-line").textContent = pick(key);
  $("over-dist").textContent = km.toFixed(1);
  $("over-misses").textContent = s.misses;
  $("over-best").textContent = isBest ? "New personal best!" : `Furthest: ${best.toFixed(1)} km`;
  $("menu-best").textContent = best.toFixed(1);
  mode = "ending";
  s.resultsDelaySec = tuning.run.resultsDelaySec;
}

function update(dt) {
  s.prevX = s.x;
  s.prevZ = s.z;
  s.prevHeading = s.heading;
  s.elapsedSec += dt;
  s.flashWaitSec = Math.max(0, s.flashWaitSec - dt);
  const gas = Number(controls.has("gas")), brake = Number(controls.has("brake")), hand = controls.has("hand");
  const off = Math.abs(s.x) > W.ROAD_HALF + 0.6;
  s.offroad += (Number(off) - s.offroad) * (1 - Math.exp(-tuning.steering.surfaceBlendPerSec * dt));
  if (s.offroad > 0.5 && !s.wasOff) say("offroad");
  s.wasOff = s.offroad > 0.5;

  // Longitudinal.
  const boosting = s.boostT > 0;
  s.boostT = Math.max(0, s.boostT - dt);
  const top = boosting ? tuning.run.boostSpeedMps : tuning.run.topSpeedMps;
  const fuelOk = s.fuel > 0;
  let acc = fuelOk ? gas * (boosting ? 14 : 8.5) * (1 - s.speed / top) : 0;
  acc -= brake * 16 + (hand ? 7 : 0) + 0.25 + s.speed * 0.012 + s.offroad * (2 + s.speed * 0.05);
  if (s.speed > top) acc = Math.min(acc, -3);
  const prev = s.speed;
  s.speed = Math.max(0, s.speed + acc * dt);
  if (s.servicing > 0) s.speed = 0;
  s.fuel = Math.max(0, s.fuel - (s.speed * dt / TANK) * 100 * (0.6 + gas * 0.6));
  if (s.fuel < 20 && !s.fuelSaid) { s.fuelSaid = true; sound.play("low"); say("fuel"); }
  if (!fuelOk && s.speed < 0.3) return end("empty");

  // Steering and slip: velocity chases heading; the handbrake lets it go.
  const slip = steer(s, controls.steer, hand, dt);
  if (hand && slip > 4 && s.speed > 12) {
    if (Math.random() < dt * 4) sound.play("skid", 0.6);
    if ((s.driftSaid -= dt) <= 0) { s.driftSaid = 12; say("drift"); }
  }
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  if (Math.abs(s.x) > 40) { s.x = Math.sign(s.x) * 40; s.vx = 0; }

  // Suspension: pitch under accel/brake, roll into corners, bumps off-road.
  const longAcc = (s.speed - prev) / Math.max(dt, 1e-3);
  const latAcc = s.yaw * s.speed;
  s.pv += (-longAcc * 0.006 - s.pitch) * 60 * dt - s.pv * 8 * dt;
  s.pitch += s.pv * dt;
  s.rv += (latAcc * 0.006 - s.roll) * 50 * dt - s.rv * 7 * dt;
  s.roll += s.rv * dt;
  const motion = tuning.motion;
  s.bob = s.speed / tuning.run.topSpeedMps * (s.offroad * Math.sin(s.elapsedSec * motion.dirtBobRadPerSec) * motion.dirtBobM +
    Math.sin(-s.z * motion.roadBobRadPerM) * motion.roadBobM);

  if ((-s.z / 1000 | 0) > s.lastKm) {
    s.lastKm = -s.z / 1000 | 0;
    if (s.lastKm % 5 === 0) say("km", { n: s.lastKm });
  }

  // Spawns.
  if (s.z < -s.nextAnimal) {
    spawnAnimal();
    s.nextAnimal = -s.z + rnd(70, 150) * Math.max(0.45, 1 - -s.z / 40000);
  }
  if ((s.trainT -= dt) <= 0) { spawnTrain(); s.trainT = rnd(16, 30); }
  if (!s.servo && -s.z > s.nextServo - 560) spawnServo();
  if ((s.cbT -= dt) <= 0) { s.cbT = rnd(35, 60); sound.play("cb"); say("cb"); }

  updateHorn(s, dt);
  updateAnimals(dt);
  if (s.ended) return;
  updateTrains(dt);
  if (s.ended) return;
  updateServo(dt);

  const { roadDustRatio, dirtDustRatio, fullDustMps, dustMaxPerSec } = motion;
  const dustRate = (roadDustRatio + s.offroad * dirtDustRatio) * Math.min(1, s.speed / fullDustMps);
  s.dustCredit += Math.min(1, dustRate) * dustMaxPerSec * dt;
  while (s.dustCredit >= 1) {
    s.dustCredit--;
    const fx = -Math.sin(s.heading), fz = -Math.cos(s.heading);
    const side = Math.random() < 0.5 ? -0.85 : 0.85;
    dust.emit(s.x + side - fx * 2.4, 0.3, s.z - fz * 2.4, rnd(-1, 1) + s.vx * 0.3, rnd(0.5, 1.5), s.vz * 0.3 + rnd(-1, 1));
  }
}

function updateAnimals(dt) {
  for (const a of s.animals) {
    const p = a.pos;
    a.prev.copy(p);
    const dz = s.z - p.z;
    a.phase += dt * (a.kind === "roo" ? 9 : a.kind === "emu" ? 14 : 4);
    if (a.state === "lurk" && dz < a.trigger) {
      a.state = "cross";
      const dir = -Math.sign(p.x);
      a.vx = dir * (a.kind === "roo" ? rnd(7, 10) : a.kind === "emu" ? rnd(9, 13) : rnd(1.2, 2));
      if (a.kind === "roo") say("roo");
      if (a.kind === "emu") { say("emu"); sound.play("emu"); a.vz = -rnd(6, 12); }
    }
    if (a.state === "cross" && !(s.horn && a.lastHorn === s.horn)) {
      // Dumb roos sometimes stop dead in the lane, or double back.
      if (a.kind === "roo" && Math.abs(p.x) < 4 && Math.random() < dt * 0.6) a.vx *= Math.random() < 0.5 ? -1 : 0.2;
      if (a.kind === "roo" && Math.abs(a.vx) < 2 && Math.random() < dt) a.vx = (Math.random() < 0.5 ? -1 : 1) * 9;
      if (a.kind === "emu" && Math.random() < dt * 0.8) a.vx = -a.vx;
    }
    if (a.state === "gone") {
      const drag = Math.exp(-tuning.motion.wildlifeDragPerSec * dt);
      a.vx *= drag;
      a.vz *= drag;
    }
    p.x += a.vx * dt;
    p.z += a.vz * dt;
    if (a.vx || a.vz) a.g.rotation.y = Math.atan2(-a.vx, -a.vz);
    const rig = a.g.children[0];
    if (a.kind === "roo") {
      rig.position.y = a.state === "lurk" ? 0 : Math.abs(Math.sin(a.phase)) * 0.9;
      rig.rotation.x = a.state === "lurk" ? 0 : -0.3 + Math.cos(a.phase) * 0.2;
    } else if (a.g.userData.legs) {
      a.g.userData.legs.forEach((l, i) => (l.rotation.x = Math.sin(a.phase + i * Math.PI) * 0.6));
      rig.position.y = Math.abs(Math.sin(a.phase)) * 0.05;
    } else rig.rotation.z = Math.sin(a.phase) * 0.06;
    if (a.state === "gone" && a.hit) { rig.rotation.z += dt * 6; p.y = Math.max(0, p.y + (a.vy = (a.vy ?? 6) - 20 * dt) * dt); }
    // Collision and near misses against the ute's footprint.
    const dx = Math.abs(p.x - s.x), r = a.g.userData.r;
    if (!a.hit && Math.abs(dz) < 2.4 + r && dx < 0.95 + r) hit(a.kind, a);
    if (s.ended) return;
    if (Math.abs(dz) < 3) a.minDx = Math.min(a.minDx, dx);
    if (!a.passed && dz < -3) {
      a.passed = true;
      if (!a.hit && a.minDx < 2.8 && s.speed > 15) nearMiss();
    }
  }
  s.animals = s.animals.filter((a) => {
    const keep = a.pos.z < s.z + 40 && Math.abs(a.pos.x) < 60;
    if (!keep) scene.remove(a.g);
    return keep;
  });
}

function nearMiss() {
  s.misses++;
  sound.play("miss");
  if (Math.random() < 0.5) say("miss");
}

function updateTrains(dt) {
  for (const t of s.trains) {
    const p = t.pos;
    t.prev.copy(p);
    p.z += t.v * dt;
    const front = p.z + 4.8, back = p.z - 45;
    const gap = s.z - front;
    if (!t.horned && gap < 170) {
      t.horned = true;
      sound.play("airhorn", Math.abs(s.x - LANE) < 2.5 ? 1.4 : 0.8);
      sound.play("rumble");
      say("train");
    }
    const dx = Math.abs(s.x - p.x);
    if (s.z < front + 2.4 && s.z > back - 2.4) {
      t.minDx = Math.min(t.minDx, dx);
      if (dx < 2.2) { hit("train"); return; }
      if (!t.buffet && dx < 5) {
        t.buffet = true;
        sound.play("buffet");
        s.vx -= Math.sign(p.x - s.x) * 4;
        if (!reducedMotion) s.shake = tuning.motion.buffetShakeRatio;
      }
    }
    if (!t.passed && s.z > back) {
      t.passed = true;
      if (t.minDx < 3.4 && s.speed > 15) nearMiss();
    }
  }
  s.trains = s.trains.filter((t) => {
    const keep = t.pos.z - 60 < s.z + 60;
    if (!keep) scene.remove(t.g);
    return keep;
  });
}

function updateServo(dt) {
  const sv = s.servo;
  if (!sv) return;
  const dz = s.z - sv.g.position.z;
  if (!sv.done && Math.abs(dz) < 20 && s.x < -7 && s.speed < 2.5) {
    sv.done = true;
    s.servicing = tuning.run.serviceSec;
    sound.play("bell");
    sound.play("pump");
  }
  if (s.servicing > 0) {
    const snackAtSec = tuning.run.serviceSec - tuning.run.snackAtSec;
    if (s.servicing > snackAtSec && s.servicing - dt <= snackAtSec) sound.play("munch");
    s.servicing -= dt;
    s.fuel = Math.min(100, s.fuel + dt * 45);
    if (s.servicing <= 0) {
      s.fuel = 100;
      s.hp = Math.min(100, s.hp + 35);
      s.bar = true;
      car.bar.rotation.x = 0;
      car.bar.position.y = 0;
      s.chiko = 1;
      s.fuelSaid = false;
      say("servo");
    }
  }
  if (s.chiko && s.speed > 8 && s.servicing <= 0 && sv.done && Math.abs(dz) > 25) {
    s.chiko = 0;
    s.boostT = 7;
    sound.play("boost");
    say("chiko");
  }
  if (dz < -80) {
    scene.remove(sv.g);
    s.servo = null;
    servoLamp.intensity = 0;
    s.nextServo = -s.z + rnd(...SERVO_EVERY);
  }
}

let hudKey = "";
function hud() {
  const km = -s.z / 1000;
  const key = [Math.round(s.speed * 3.6), km.toFixed(1), s.fuel | 0, s.hp | 0, s.bar, s.beam, s.chiko || s.boostT > 0, s.misses].join();
  if (key === hudKey) return;
  hudKey = key;
  $("speed").textContent = Math.round(s.speed * 3.6);
  $("dist").textContent = km.toFixed(1);
  $("best").textContent = Math.max(best, km).toFixed(1);
  $("fuel").firstElementChild.style.width = `${s.fuel}%`;
  $("hp").firstElementChild.style.width = `${Math.max(0, s.hp)}%`;
  $("hp").firstElementChild.style.background = s.hp > 50 ? "#6bd16b" : s.hp > 25 ? "#ffb347" : "#ff4a2a";
  $("l-bar").classList.toggle("on", s.bar);
  $("l-beam").classList.toggle("on", s.beam);
  $("l-fuel").classList.toggle("on", s.fuel < 20);
  $("l-chiko").classList.toggle("on", !!s.chiko || s.boostT > 0);
  $("misses").textContent = s.misses;
  if ($("station").textContent === "—") $("station").textContent = sound.radio === "pub" ? "Triple Pub FM" : "Boogie 102.7";
}

// Render ------------------------------------------------------------------------------

const camPos = new THREE.Vector3(), chase = new THREE.Vector3(), look = new THREE.Vector3();
let demoT = 0, cameraRun, cameraMode;
function place(dt, alpha) {
  const st = s ?? { x: -LANE, z: -demoT * 22, heading: 0, steer: Math.sin(demoT * 0.4) * 0.2, speed: 22, pitch: 0, roll: 0, bob: 0, beam: true, cam: 0, shake: 0 };
  const x = THREE.MathUtils.lerp(st.prevX ?? st.x, st.x, alpha);
  const z = THREE.MathUtils.lerp(st.prevZ ?? st.z, st.z, alpha);
  const heading = THREE.MathUtils.lerp(st.prevHeading ?? st.heading, st.heading, alpha);
  const bob = reducedMotion ? 0 : st.bob;
  if (s) {
    for (const a of s.animals) a.g.position.lerpVectors(a.prev, a.pos, alpha);
    for (const t of s.trains) t.g.position.lerpVectors(t.prev, t.pos, alpha);
  }
  car.root.position.set(x, 0, z);
  car.root.rotation.y = heading;
  car.body.position.y = bob;
  car.body.rotation.set(st.pitch, 0, st.roll);
  const spin = st.speed / 0.4;
  for (const w of car.wheels) {
    w.tyre.rotation.x -= spin * dt;
    if (w.front) w.w.rotation.y = st.steer * 0.45;
  }
  car.beam.intensity = st.beam ? 2600 : 900;
  car.beam.distance = st.beam ? 170 : 80;
  car.beam.angle = st.beam ? 0.42 : 0.55;
  car.beam.target.position.set(0, st.beam ? 0.6 : 0.2, st.beam ? -60 : -35);
  const braking = controls.has("brake") && mode === "play";
  car.tailMat.emissiveIntensity = braking ? 3 : 0.8;

  const fx = -Math.sin(heading), fz = -Math.cos(heading);
  car.bar.visible = st.cam !== 1;
  if (st.cam === 1) {
    camPos.set(x + fx * 1.9, 1.5 + bob, z + fz * 1.9);
    look.set(x + fx * 40, 1.2, z + fz * 40);
  } else {
    const back = 7.5 + st.speed * 0.04;
    chase.set(x - fx * back, 3 + st.speed * 0.015, z - fz * back);
    // A menu drive, retry or camera cut is a teleport, not a long pan.
    if (cameraRun !== s || cameraMode !== st.cam) camPos.copy(chase);
    else camPos.lerp(chase, 1 - Math.exp(-tuning.motion.chasePerSec * dt));
    look.set(x + fx * 8, 1.3, z + fz * 8);
  }
  cameraRun = s;
  cameraMode = st.cam;
  camera.position.copy(camPos);
  if (!reducedMotion && st.shake > 0) {
    const { shakePeakM, shakeDecayPerSec, shakeXHz, shakeYHz } = tuning.motion;
    const remainingSec = st.shake / shakeDecayPerSec;
    const amplitude = st.shake ** 2 * shakePeakM;
    camera.position.x += amplitude * Math.sin(2 * Math.PI * shakeXHz * remainingSec);
    camera.position.y += amplitude * Math.sin(2 * Math.PI * shakeYHz * remainingSec);
    st.shake = Math.max(0, st.shake - dt * shakeDecayPerSec);
  }
  camera.lookAt(look);
  skyMesh.position.copy(camera.position);
  moon.target.position.set(x, 0, z);
  moon.position.copy(moonDir).multiplyScalar(100).add(moon.target.position);
  ground.follow(z);
  scatter.update(z);
  signs.update(z);
  dust.update(dt);
}

// Drop resolution while frames run slow (iPhone thermal throttling, older GPUs).
let slow = 0;
function adapt(dt) {
  slow = dt > 1 / 50 ? slow + dt : Math.max(0, slow - dt * 0.5);
  if (slow > 1.5 && dpr > 1) {
    dpr = Math.max(1, dpr - 0.25);
    renderer.setPixelRatio(dpr);
    resize();
    slow = 0;
  }
}

let last = performance.now();
function frame(now) {
  const elapsedSec = Math.max(0, (now - last) / 1000);
  last = now;
  if (!document.hidden) adapt(elapsedSec);
  const stopped = mode === "paused" || (mode === "menu" && reducedMotion);
  const dt = stopped ? 0 : Math.min(tuning.fixedStep.maxCatchUpSec, elapsedSec);
  let alpha = 1;
  if (mode === "play") {
    alpha = advance(s, dt, update);
    if (!s.ended) sound.engine(Math.min(1, s.speed / tuning.run.topSpeedMps), Number(controls.has("gas")), s.offroad);
    hud();
  } else if (mode === "ending") {
    s.resultsDelaySec -= dt;
    if (s.resultsDelaySec <= 0) setMode("over");
  }
  if (mode === "menu") demoT += dt;
  if ((capT -= dt) <= 0) $("caption").style.opacity = 0;
  place(dt, alpha);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
progress.mount({
  hosts: [$("play"), $("to-menu")], boards: { "metres-v1": "Distance" },
  formatScore: m => `${m.toLocaleString()} m`,
  describe: d => `Furthest: ${d.metres.toLocaleString()} m`,
  apply(d) {
    best = d.metres / 1000;
    $("menu-best").textContent = best.toFixed(1);
    $("over-best").textContent = `Furthest: ${best.toFixed(1)} km`;
  },
});
