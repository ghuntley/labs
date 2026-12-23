// Box the Roo: first-person boxing against kangaroos that want you dead.
import * as THREE from "three";
import { Roo, POSES } from "./roo.js";
import { Arena } from "./arena.js";
import { Sound } from "./audio.js";
import { FIGHTERS, pick } from "./lines.js";
import { createProgress, lifecycle, storage } from "../../progress.js";

const $ = (s) => document.querySelector(s);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const rand = (a, b) => a + Math.random() * (b - a);
const ease = (t) => Math.sin(Math.PI * clamp(t, 0, 1));
const coarse = matchMedia("(pointer: coarse)").matches;
const lowEnd = coarse || Math.min(innerWidth, innerHeight) < 600;

const ROUND_TIME = 60, ROUNDS = 3, REACH = 1.45;
const ITEMS = { pie: "meat pie", vegemite: "jar of Vegemite", thong: "thong", esky: "Esky" };

// ---------- renderer, scene, camera ----------
const canvas = $("#game");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowEnd, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, lowEnd ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.03, 200);
scene.add(camera);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 78 : 62;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

// ---------- player gloves (camera space) ----------
function glove(color) {
  const g = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.15 });
  const fist = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 18), mat);
  fist.scale.set(1, 0.95, 1.25);
  const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), mat);
  thumb.position.set(0, 0.04, 0.02);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.09, 20), new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.6 }));
  cuff.rotation.x = Math.PI / 2;
  cuff.position.z = 0.1;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.5, 14), new THREE.MeshStandardMaterial({ color: 0xd39a78, roughness: 0.7 }));
  arm.rotation.x = Math.PI / 2;
  arm.position.z = 0.38;
  g.add(fist, thumb, cuff, arm);
  g.scale.setScalar(0.85);
  camera.add(g);
  return g;
}
const gloves = [glove(0xc8102e), glove(0xc8102e)];
const REST = [new THREE.Vector3(-0.21, -0.25, -0.5), new THREE.Vector3(0.21, -0.25, -0.5)];
const pieMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.035, 18), new THREE.MeshStandardMaterial({ color: 0xc58a3d, roughness: 0.6 }));
pieMesh.position.set(0, 0.05, 0);
pieMesh.visible = false;
gloves[1].add(pieMesh);
const eskyMesh = new THREE.Group();
{
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.1), new THREE.MeshStandardMaterial({ color: 0x1565c0, roughness: 0.5 }));
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.06, 0.11), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  lid.position.y = 0.18;
  eskyMesh.add(box, lid);
  eskyMesh.position.set(0, -0.32, -0.5);
  eskyMesh.visible = false;
  camera.add(eskyMesh);
}

// ---------- particles ----------
const MAXP = 600;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3);
const pVel = new Float32Array(MAXP * 3), pLife = new Float32Array(MAXP);
pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
const dot = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.4, "rgba(255,255,255,0.6)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.06, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
points.frustumCulled = false;
scene.add(points);
let pNext = 0;
function burst(pos, n, color, speed = 3, up = 1) {
  const c = new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    const k = pNext++ % MAXP;
    pPos.set([pos.x, pos.y, pos.z], k * 3);
    pVel.set([rand(-1, 1) * speed, rand(0, 1.2) * speed * up, rand(-0.2, 1) * speed], k * 3);
    pCol.set([c.r, c.g, c.b], k * 3);
    pLife[k] = rand(0.3, 0.7);
  }
}
function updateParticles(dt) {
  for (let k = 0; k < MAXP; k++) {
    if (pLife[k] <= 0) continue;
    pLife[k] -= dt;
    pVel[k * 3 + 1] -= 9 * dt;
    for (let a = 0; a < 3; a++) pPos[k * 3 + a] += pVel[k * 3 + a] * dt;
    if (pLife[k] <= 0) pPos[k * 3 + 1] = -99;
  }
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.color.needsUpdate = true;
}

// ---------- props: thong projectile, magpie, drop bear, stun stars ----------
const thongMesh = new THREE.Group();
{
  const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.12, 4, 12), new THREE.MeshStandardMaterial({ color: 0x1e88e5 }));
  sole.scale.z = 0.25;
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.006, 6, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0xffeb3b }));
  strap.position.z = 0.012;
  thongMesh.add(sole, strap);
  thongMesh.visible = false;
  scene.add(thongMesh);
}
const magpie = new THREE.Group();
{
  const black = new THREE.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.6 }), white = new THREE.MeshStandardMaterial({ color: 0xf2f2f2 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), black);
  body.scale.set(0.9, 0.85, 1.4);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), black);
  head.position.set(0, 0.06, 0.15);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.09, 6), new THREE.MeshStandardMaterial({ color: 0xb0b8c0 }));
  beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.05, 0.24);
  const wings = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.015, 0.16), white);
    w.geometry.translate(s * 0.16, 0, 0);
    magpie.add(w);
    wings.push(w);
  }
  magpie.add(body, head, beak);
  magpie.userData.wings = wings;
  magpie.visible = false;
  scene.add(magpie);
}
const dropbear = new THREE.Group();
{
  const fur = new THREE.MeshStandardMaterial({ color: 0x8d8d8d, roughness: 0.95 }), pale = new THREE.MeshStandardMaterial({ color: 0xe8e2da, roughness: 0.95 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), fur);
  body.scale.y = 1.2;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), fur);
  head.position.set(0, 0.22, 0.04);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), pale);
    ear.scale.z = 0.5; ear.position.set(s * 0.12, 0.3, 0.02);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff1a1a }));
    eye.position.set(s * 0.045, 0.25, 0.145);
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.04, 6), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    fang.rotation.x = Math.PI; fang.position.set(s * 0.02, 0.16, 0.15);
    dropbear.add(ear, eye, fang);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.3 }));
  nose.scale.set(0.9, 1.2, 0.8); nose.position.set(0, 0.2, 0.15);
  dropbear.add(body, head, nose);
  dropbear.visible = false;
  scene.add(dropbear);
}
const stars = new THREE.Group();
for (let i = 0; i < 4; i++) {
  const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.03), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffeb3b : 0xff8a65 }));
  stars.add(s);
}
stars.visible = false;
scene.add(stars);

// ---------- state ----------
const audio = new Sound();
const progress = createProgress("roo");
let voiceOn = storage.get("roo.voice") !== "0";
let unlocked = progress.data.unlocked;
let selected = 0;
let arena = null, roo = null, arenaKind = null;
let mode = "menu", paused = false;
let time = 0, slowT = 0, hitstop = 0, shake = 0, flashT = 0;
const P = {}, R = {};
const events = [];

function later(delay, fn) { events.push({ t: delay, fn }); }

// ---------- HUD ----------
const hud = {
  php: $("#p-hp i"), pst: $("#p-st i"), rhp: $("#r-hp i"), rname: $("#r-name"), round: $("#round"), timer: $("#timer"),
  callout: $("#callout"), ticker: $("#ticker"), combo: $("#combo"), flash: $("#flash"), warn: $("#warn"),
};
let calloutTimer = 0, tickerTimer = 0;
function callout(text, cls = "", dur = 1.2) {
  hud.callout.textContent = text;
  hud.callout.className = "show " + cls;
  calloutTimer = dur;
}
let lastSpoke = 0;
function say(key, vars, { force = false, speak = true } = {}) {
  const line = pick(key, vars);
  hud.ticker.innerHTML = "<b>Davo:</b> " + line.replace(/</g, "&lt;");
  hud.ticker.classList.add("show");
  tickerTimer = 4;
  if (speak && voiceOn && "speechSynthesis" in window && (force || performance.now() - lastSpoke > 2600)) {
    const u = new SpeechSynthesisUtterance(line);
    const vs = speechSynthesis.getVoices();
    u.voice = vs.find((v) => v.lang === "en-AU") || vs.find((v) => /australia/i.test(v.name)) || vs.find((v) => v.lang === "en-GB") || null;
    u.lang = "en-AU"; u.rate = 1.1; u.pitch = 0.85;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    lastSpoke = performance.now();
  }
}
function pop(text, pos3, cls = "") {
  const v = pos3.clone().project(camera);
  const el = document.createElement("div");
  el.className = "pop " + cls;
  el.textContent = text;
  el.style.left = ((v.x + 1) / 2) * innerWidth + "px";
  el.style.top = ((1 - v.y) / 2) * innerHeight + "px";
  $("#pops").appendChild(el);
  setTimeout(() => el.remove(), 900);
}
function flash(color = "rgba(200,0,0,0.45)") {
  hud.flash.style.background = color;
  flashT = 0.25;
}
function updateItems() {
  for (const k of Object.keys(ITEMS)) {
    const b = document.querySelector(`[data-item="${k}"]`);
    b.querySelector("em").textContent = P.inv?.[k] ?? 0;
    b.disabled = !(P.inv?.[k] > 0);
  }
}

// ---------- fight setup ----------
function loadFighter(i) {
  const f = FIGHTERS[i];
  if (arenaKind !== f.arena) {
    arena?.dispose();
    arena = new Arena(scene, f.arena);
    arenaKind = f.arena;
  }
  if (roo) {
    roo.root.removeFromParent();
    roo.root.traverse((o) => o.geometry?.dispose());
  }
  roo = new Roo(f, { furLayers: lowEnd ? 4 : 8 });
  roo.root.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
  scene.add(roo.root);
  return f;
}

function startFight(i) {
  if (i >= unlocked) return;
  events.length = 0;
  selected = i;
  const f = loadFighter(i);
  progress.start(`${f.id}-v1`);
  Object.assign(P, {
    finished: false,
    hp: 100, st: 100, act: null, actT: 0, block: false, dodge: 0, dodgeT: 0, duckT: 0, grabbed: false, mash: 0,
    inv: { pie: 1, vegemite: 1, thong: 3, esky: 1 }, eskyT: 0, vegT: 0, comboN: 0, comboT: 0, knock: 0, ko: false,
    camX: 0, camY: 0, landed: 0, taken: 0, koT: 0,
  });
  Object.assign(R, {
    f, lvl: i, hp: f.hp, max: f.hp, dist: 7, x: 0, state: "hopIn", t: 0, dur: 0, wait: 1, target: 2.2, swipes: 0,
    stagger: 0, enraged: false, air: 0, hopPhase: 0, side: 1, hit: false, dropped: false, nextHazard: rand(18, 26), nextGift: rand(20, 30),
  });
  R.dist = 7;
  time = 0;
  P.round = 1;
  P.timer = ROUND_TIME;
  mode = "intro";
  document.body.classList.remove("dead", "paused");
  paused = false;
  updateItems();
  document.body.dataset.state = "fight";
  hud.rname.textContent = `${f.name} “${f.title}”`;
  hud.round.textContent = "Round 1";
  callout(`${f.name.toUpperCase()}`, "big", 2.4);
  hud.warn.textContent = arena.name;
  hud.warn.className = "show";
  setTimeout(() => (hud.warn.className = ""), 2400);
  audio.start();
  audio.setSong("fight");
  audio.setIntensity(1);
  say("intro", {}, { force: true });
  later(2.6, () => {
    mode = "fight";
    callout("ROUND 1 — FIGHT!", "big", 1.2);
    audio.play("horn");
    music();
  });
}

function endRound() {
  if (P.round >= ROUNDS) {
    const win = R.hp / R.max < P.hp / 100;
    finish(win, win ? "decisionWin" : "decisionLose", win ? "Judges' decision: YOU WIN" : "Judges' decision: ROO WINS");
    return;
  }
  mode = "break";
  P.round++;
  P.hp = Math.min(100, P.hp + 15);
  P.st = 100;
  P.grabbed = false;
  P.inv.pie++;
  setRoo("hopOut");
  R.target = 2.6;
  updateItems();
  callout("BELL! Back to your corner", "", 2);
  audio.setSong("break");
  later(3.2, () => {
    mode = "fight";
    P.timer = ROUND_TIME;
    hud.round.textContent = "Round " + P.round;
    R.state = "idle"; R.t = 0; R.wait = 0.8;
    R.dist = Math.max(R.dist, 2.2);
    callout(`ROUND ${P.round}`, "big", 1.2);
    say("round", { n: P.round }, { force: true });
    audio.play("horn");
    audio.setSong("fight");
    music();
  });
}

function finish(win, key, title) {
  if (P.finished) return;
  P.finished = true;
  mode = "over";
  say(key, {}, { force: true });
  const last = selected === FIGHTERS.length - 1;
  const advanced = win && selected + 1 >= unlocked && !last;
  if (advanced) unlocked = selected + 2;
  progress.finish(P.landed, advanced ? { unlocked } : null);
  later(win ? 3 : 2.2, () => {
    mode = "over";
    audio.sting(win ? "win" : "lose");
    later(3.5, () => { if (mode === "over") audio.setSong("menu"); });
    $("#result h2").textContent = title;
    $("#result p").textContent = win && last ? pick("final") : `Punches landed: ${P.landed}. Damage taken: ${Math.round(P.taken)}.`;
    $("#next").hidden = !win || last;
    $("#again").disabled = false;
    document.body.dataset.state = "result";
    progress.menu();
    renderMenu();
  });
}

// ---------- player actions ----------
const COST = { jab: 11, hook: 20, shove: 12, dodge: 10 };
function act(kind) {
  if (mode !== "fight" || paused || P.ko) return;
  if (kind === "dodgeL" || kind === "dodgeR") {
    if (P.dodgeT > 0 || P.grabbed) return;
    P.dodge = kind === "dodgeL" ? -1 : 1;
    P.dodgeT = 0.45;
    spend(COST.dodge);
    audio.play("whoosh");
    return;
  }
  if (kind === "duck") {
    if (P.duckT > 0 || P.grabbed) return;
    P.duckT = 0.55;
    audio.play("whoosh");
    return;
  }
  if (P.act) return;
  if (P.grabbed && kind !== "shove") return;
  const dur = P.grabbed ? 0.2 : { jab: 0.26, hook: 0.48, shove: 0.4, eat: 0.8 }[kind];
  const tired = P.st < (COST[kind] ?? 0) && P.vegT <= 0;
  P.act = kind;
  P.actT = 0;
  P.actDur = dur * (tired ? 1.5 : 1);
  P.weak = tired;
  P.landedThis = false;
  if (kind !== "eat") { spend(COST[kind]); audio.play("whoosh"); }
}
function spend(n) { if (P.vegT <= 0) P.st = Math.max(0, P.st - n); }

function useItem(k) {
  if (mode !== "fight" || paused || !(P.inv[k] > 0) || P.ko) return;
  if (k === "pie") {
    if (P.act) return;
    P.inv.pie--;
    act("eat");
    audio.play("nom");
    say("pie", {}, { force: true });
  } else if (k === "vegemite") {
    P.inv.vegemite--;
    P.st = 100; P.vegT = 6;
    audio.play("slurp");
    callout("VEGEMITE RUSH", "gold", 1.2);
    say("vegemite", {}, { force: true });
  } else if (k === "thong") {
    if (thongMesh.visible) return;
    P.inv.thong--;
    thongMesh.visible = true;
    thongMesh.userData = { t: 0, from: camera.position.clone().add(new THREE.Vector3(0.2, -0.1, -0.3)) };
    audio.play("whoosh");
  } else if (k === "esky") {
    if (P.eskyT > 0) return;
    P.inv.esky--;
    P.eskyT = 6;
    audio.play("esky");
    say("esky", {}, { force: true });
  }
  updateItems();
}

function rooPoint(which = "head") {
  return roo.j[which].getWorldPosition(new THREE.Vector3());
}

// Resolve a player strike against the roo.
function strike(kind) {
  const f = R.f;
  if (R.state === "ko") return;
  const air = R.air > 0.05;
  if (R.dist > REACH + (kind === "shove" ? 0.1 : 0) || air) {
    pop("WHIFF", rooPoint("chest"), "miss");
    if (Math.random() < 0.3) say("whiff");
    return;
  }
  const vulnerable = ["puff", "sideeye", "lean", "recover", "swipeUp", "grabReach", "stun", "stagger"].includes(R.state);
  if (kind === "jab" && R.state === "idle" && Math.random() < 0.12 + R.lvl * 0.06) {
    pop("SLIPPED", rooPoint("head"), "miss");
    roo.hit(P.dodge || (Math.random() < 0.5 ? -1 : 1), 0.4);
    say("whiff");
    return;
  }
  const guarded = R.state === "idle" && !vulnerable;
  let dmg = { jab: 4, hook: 10, shove: 2 }[kind] * (P.weak ? 0.5 : 1);
  let stag = { jab: 8, hook: 22, shove: 18 }[kind];
  if (guarded) {
    dmg *= kind === "hook" ? 0.6 : 0.3;
    stag *= 0.5;
    audio.play("block");
    pop("BLOCKED", rooPoint("head"), "miss");
    if (Math.random() < 0.3) say("blocked");
  } else if (vulnerable && R.state !== "stun" && R.state !== "stagger") {
    dmg *= 1.8;
    stag *= 2;
    pop("COUNTER!", rooPoint("head"), "gold");
    if (R.state === "puff" || R.state === "sideeye") say("tauntPunish", {}, { force: true });
    else say("counter", {}, { force: true });
  }
  R.hp = Math.max(0, R.hp - dmg);
  R.stagger += stag;
  P.landed++;
  const dx = kind === "hook" ? -1 : kind === "jab" ? 0.4 : 0;
  roo.hit(dx, kind === "hook" ? 1.2 : kind === "jab" ? 0.5 : 0.7);
  const at = rooPoint(kind === "shove" ? "chest" : "head");
  burst(at, kind === "hook" ? 40 : 18, 0xfff2b0, kind === "hook" ? 3.5 : 2);
  burst(at, 12, f.fur, 1.5);
  audio.play(kind, P.weak ? 0.6 : 1);
  if (!guarded) audio.play("grunt", kind === "hook" ? 1.2 : 0.7);
  if (!guarded && kind === "hook") audio.play("crowd", 0.5);
  if (!guarded) pop(kind === "hook" ? "WHACK!" : kind === "shove" ? "SHOVE!" : "POP", at, kind === "hook" ? "big" : "");
  hitstop = kind === "hook" ? 0.085 : 0.045;
  shake = Math.max(shake, kind === "hook" ? 0.35 : 0.15);
  if (!guarded) {
    P.comboN = P.comboT > 0 ? P.comboN + 1 : 1;
    P.comboT = 1.3;
    if (P.comboN >= 3) {
      hud.combo.textContent = P.comboN + " HIT COMBO";
      hud.combo.className = "show";
      if (P.comboN % 3 === 0) say("combo", { n: P.comboN });
    } else if (kind === "hook" && Math.random() < 0.5) say("hook");
    else if (kind === "jab" && Math.random() < 0.15) say("jab");
  }
  if (kind === "shove") {
    R.dist = Math.min(R.dist + 0.9, 3);
    if (R.state === "lean" || R.state === "grabReach") {
      setRoo("stun", 1.6);
      callout(R.state === "lean" ? "TIPPED HIM OVER!" : "SHOVED OFF!", "gold");
    }
  }
  if (R.state === "lean" && kind !== "jab") {
    setRoo("stagger", 0.8);
    callout("INTERRUPTED!", "gold");
  }
  if (R.hp <= 0) return knockout();
  if (R.stagger >= 100) {
    R.stagger = 0;
    setRoo("stun", 1.5);
    callout("HE'S WOBBLING!", "gold");
    arena.scare(0.5);
    audio.play("galah");
  } else if (!guarded && kind === "hook" && !["stun", "lean", "kick"].includes(R.state)) {
    setRoo("stagger", 0.45);
  }
  if (!R.enraged && R.hp / R.max < 0.35) {
    R.enraged = true;
    music();
    audio.play("hiss", 1.5);
    say("enrage", {}, { force: true });
    callout("HE'S CRANKY NOW", "red", 1.4);
  }
}

function knockout() {
  setRoo("ko", 99);
  slowT = 1.8;
  shake = 0.8;
  P.grabbed = false;
  audio.play("ko");
  audio.sting("ko");
  arena.scare(1);
  audio.play("galah");
  callout("K.O.!", "huge", 3);
  say("ko", {}, { force: true });
  const last = selected === FIGHTERS.length - 1;
  finish(true, "ko", last ? "UNDISPUTED CHAMPION OF STRAYA" : `${R.f.name} has gone for a lie down`);
  mode = "ko";
}

function hurt(dmg, { kind = "hit", push = 0 } = {}) {
  if (P.ko) return;
  if (P.eskyT > 0 && dmg >= 6) {
    P.eskyT = 0;
    audio.play("smash");
    burst(camera.localToWorld(new THREE.Vector3(0, -0.3, -0.5)), 50, 0xbfe9ff, 2.5);
    say("eskyBreak", {}, { force: true });
    callout("ESKY SAVED YA", "gold");
    return false;
  }
  P.hp = Math.max(0, P.hp - dmg);
  P.taken += dmg;
  P.knock = Math.max(P.knock, push);
  P.comboT = 0;
  shake = Math.max(shake, 0.25 + dmg / 40);
  flash();
  audio.play("hurt");
  if (P.act === "eat") { P.act = null; pieMesh.visible = false; }
  if (P.hp <= 0) {
    P.ko = true;
    mode = "ko";
    slowT = 1.4;
    audio.play("ko");
    callout("YOU'RE COOKED", "huge red", 3);
    document.body.classList.add("dead");
    finish(false, "playerKo", "You've been absolutely rooted");
  } else if (P.hp < 30 && Math.random() < 0.4) say("lowHp");
  else if (Math.random() < 0.25) say("hurtPlayer");
  return true;
}

// ---------- roo AI ----------
function setRoo(state, dur = 0) {
  R.state = state;
  R.t = 0;
  R.dur = dur;
  R.hit = false;
}

function music() { audio.setIntensity(P.round + (R.enraged ? 1 : 0)); }

function speed() { return R.f.speed * (R.enraged ? 1.25 : 1) * (1 + (P.round - 1) * 0.06); }

function decide() {
  const f = R.f, ag = clamp(f.aggro + (P.round - 1) * 0.08 + (R.enraged ? 0.2 : 0), 0, 1.2);
  if (R.dist > 1.5) {
    setRoo("hopIn");
    R.target = rand(0.95, 1.2);
    return;
  }
  const w = {
    swipe: 3 + ag * 2 + (f.id === "shazza" ? 2 : 0),
    grab: 1.2 + (f.id === "kev" ? 3 : 0),
    kick: 1 + ag * 3 + (f.id === "trev" ? 2 : 0),
    taunt: Math.max(0.3, 2.2 - ag * 2) + (f.id === "kev" ? 1 : 0),
    cheap: ag > 0.45 ? 0.8 + (f.id === "gazza" ? 2 : 0) : 0,
    hopOut: 0.7,
  };
  let r = Math.random() * Object.values(w).reduce((a, b) => a + b, 0);
  let pickd = "swipe";
  for (const [k, v] of Object.entries(w)) { if ((r -= v) <= 0) { pickd = k; break; } }
  const s = speed();
  if (pickd === "swipe") { R.swipes = 1 + Math.floor(Math.random() * (1 + R.lvl * 0.6 + (R.enraged ? 1 : 0))); setRoo("swipeUp", 0.5 / s); R.side = Math.random() < 0.5 ? 1 : -1; }
  if (pickd === "grab") setRoo("grabReach", 0.55 / s);
  if (pickd === "kick") {
    setRoo("lean", R.f.windup / (R.enraged ? 1.15 : 1));
    audio.play("boing");
    callout("TAIL KICK — DODGE!", "red", R.dur);
    say("telegraph", {}, { force: true });
    burst(roo.root.position.clone().add(new THREE.Vector3(0, 0.05, -0.4)), 25, 0x9a7a55, 1.5, 0.5);
  }
  if (pickd === "taunt") {
    setRoo(Math.random() < 0.5 ? "puff" : "sideeye", rand(1.3, 2));
    say("taunt");
    audio.play("hiss");
  }
  if (pickd === "cheap") { setRoo("fakeOut", 0.5); R.target = 2.4; }
  if (pickd === "hopOut") { setRoo("hopOut"); R.target = rand(2.2, 3); }
}

function updateRoo(dt) {
  const s = speed();
  R.t += dt;
  R.stagger = Math.max(0, R.stagger - dt * 12);
  let pose = POSES.guard, rate = 9, breathe = 1;
  R.air = 0;
  const hop = () => {
    const per = 0.42 / Math.sqrt(s), prev = R.hopPhase;
    R.hopPhase += dt / per;
    const p = R.hopPhase % 1;
    R.air = Math.sin(p * Math.PI) * 0.22;
    pose = p > 0.12 && p < 0.88 ? POSES.hop : POSES.guard;
    rate = 18;
    if (p > 0.1 && p < 0.9) R.dist += Math.sign(R.target - R.dist) * Math.min(Math.abs(R.target - R.dist), 2.4 * s * dt);
    if (Math.floor(R.hopPhase) !== Math.floor(prev)) {
      burst(roo.root.position.clone(), 8, 0x8a7a60, 1, 0.4);
      audio.play("hop", clamp(2 / R.dist, 0.3, 1));
      if (Math.abs(R.dist - R.target) < 0.03) { R.hopPhase = 0; R.air = 0; return true; }
    }
    return false;
  };
  switch (R.state) {
    case "idle":
      pose = R.f.id === "kev" && R.t % 6 > 4 ? POSES.stand : POSES.guard;
      R.x += (Math.sin(time * 0.9) * 0.15 - R.x) * dt;
      if (mode === "fight" && R.t > R.wait) decide();
      break;
    case "hopIn":
    case "hopOut":
      if (hop()) { setRoo("idle"); R.wait = rand(0.2, 0.6) / s; }
      break;
    case "fakeOut":
      if (hop()) { setRoo("cheapIn", 0.3 / s); say("cheap", {}, { force: true }); audio.play("boo"); }
      break;
    case "cheapIn":
      pose = POSES.swipeDown; rate = 25;
      R.dist += (1.0 - R.dist) * Math.min(1, dt * 12);
      R.air = Math.sin(clamp(R.t / R.dur, 0, 1) * Math.PI) * 0.15;
      if (!R.hit && R.t >= R.dur) {
        R.hit = true;
        if (P.dodgeT > 0.03 || P.duckT > 0.05) { pop("DODGED", rooPoint("head"), "miss"); }
        else hurt(11 + R.lvl, { push: 0.4 });
        setRoo("recover", 0.5);
      }
      break;
    case "swipeUp":
      pose = R.side > 0 ? POSES.swipeUp : mirror(POSES.swipeUp); rate = 14;
      if (R.t > R.dur) setRoo("swipeDown", 0.16);
      break;
    case "swipeDown":
      pose = R.side > 0 ? POSES.swipeDown : mirror(POSES.swipeDown); rate = 32;
      if (!R.hit && R.t > 0.06) {
        R.hit = true;
        audio.play("whoosh");
        if (R.dist > REACH + 0.1) pop("MISSED", rooPoint("head"), "miss");
        else if (P.dodgeT > 0.03 || P.duckT > 0.05) pop("DODGED", rooPoint("head"), "miss");
        else if (P.block) { hurt((6 + R.lvl) * 0.15); audio.play("block"); }
        else { hurt(6 + R.lvl, { push: 0.15 }); if (Math.random() < 0.4) say("swipe"); }
      }
      if (R.t > R.dur) {
        R.swipes--;
        if (R.swipes > 0) { R.side *= -1; setRoo("swipeUp", 0.28 / s); }
        else setRoo("recover", 0.35 / s);
      }
      break;
    case "grabReach":
      pose = POSES.grab; rate = 10;
      if (R.t > R.dur) {
        if (R.dist < REACH && !(P.dodgeT > 0.03)) {
          setRoo("clinch", 3.2);
          P.grabbed = true;
          P.mash = 0;
          P.act = null;
          say("grab", {}, { force: true });
          audio.play("hiss", 1.2);
          audio.play("grunt");
          callout("MASH SHOVE!", "red", 1.2);
        } else setRoo("recover", 0.5);
      }
      break;
    case "clinch": {
      pose = POSES.grab; rate = 14;
      const nib = (R.t % 0.7) / 0.7;
      roo.cur.jaw[0] = nib < 0.5 ? 0.4 : 0;
      roo.cur.head[0] = POSES.grab.head[0] + (nib < 0.5 ? 0.25 : 0);
      if (Math.floor(R.t / 0.7) !== Math.floor((R.t - dt) / 0.7)) { hurt(3 + R.lvl * 0.5); audio.play("nom"); }
      if (P.mash >= 3 + Math.floor(R.lvl / 2)) {
        P.grabbed = false;
        R.dist = Math.min(R.dist + 1, 2.6);
        setRoo("stagger", 0.7);
        say("grabEscape", {}, { force: true });
        callout("BROKE FREE!", "gold");
      } else if (R.t > R.dur) {
        P.grabbed = false;
        if (R.lvl >= 2) { setRoo("lean", 0.45); say("telegraph", {}, { force: true }); callout("POINT BLANK KICK — DODGE!", "red", 0.45); }
        else setRoo("recover", 0.5);
      }
      break;
    }
    case "lean":
      pose = POSES.lean; rate = 7; breathe = 0;
      roo.cur.hips[2] = Math.sin(time * 40) * 0.02;
      if (R.t > R.dur) { setRoo("kick", 0.22); audio.play("kick"); }
      break;
    case "kick":
      pose = POSES.kick; rate = 40;
      if (!R.hit && R.t > 0.08) {
        R.hit = true;
        const dmg = 24 + R.lvl * 2;
        if (R.dist > 1.9) { pop("TOO FAR", rooPoint("chest"), "miss"); }
        else if (P.dodgeT > 0.03 && P.dodgeT < 0.42) { pop("DODGED!", rooPoint("chest"), "gold"); say("kickDodge", {}, { force: true }); audio.play("crowd", 0.6); }
        else if (P.block) { hurt(dmg * 0.45, { push: 0.6 }); P.st = Math.max(0, P.st - 30); say("kickBlocked", {}, { force: true }); }
        else if (hurt(dmg, { push: 1.2 })) { say("kickHit", {}, { force: true }); arena.scare(0.4); audio.play("crowd", 0.8); }
      }
      if (R.t > R.dur) { R.dist = Math.min(R.dist + 0.35, 2.4); setRoo("recover", 0.7 / s); }
      break;
    case "recover":
      pose = POSES.stand; rate = 6;
      if (R.t > R.dur) { setRoo("idle"); R.wait = rand(0.25, 0.9) / s * (1.3 - R.f.aggro * 0.6); }
      break;
    case "puff":
      pose = POSES.puff; rate = 6;
      if (R.t > R.dur) { setRoo("idle"); R.wait = 0.3; }
      break;
    case "sideeye":
      pose = POSES.sideeye; rate = 5;
      if (R.t > R.dur) { setRoo("idle"); R.wait = 0.2; }
      break;
    case "stagger":
      pose = POSES.stagger; rate = 14;
      if (R.t > R.dur) { setRoo("idle"); R.wait = 0.3 / s; }
      break;
    case "stun":
      pose = POSES.stagger; rate = 6;
      roo.cur.hips[2] = Math.sin(time * 4) * 0.15;
      if (R.t > R.dur) { setRoo("idle"); R.wait = 0.2; }
      break;
    case "ko":
      pose = POSES.ko; rate = 4; breathe = 0.2;
      roo.fall.rotation.x += (-1.45 - roo.fall.rotation.x) * Math.min(1, dt * 3);
      break;
  }
  if (P.grabbed && R.state !== "clinch") P.grabbed = false;
  R.dist = clamp(R.dist, 0.85, 8);
  roo.pose(pose, dt, rate);
  roo.root.position.set(R.x, 0, -R.dist);
  roo.root.rotation.y = Math.atan2(P.camX - R.x, R.dist) * 0.8;
  roo.update(dt, time, { breathe, air: R.air, glow: R.enraged ? 1 : 0 });
  const stunned = R.state === "stun";
  stars.visible = stunned;
  if (stunned) {
    const h = rooPoint("head");
    stars.children.forEach((st, i) => {
      const a = time * 5 + (i * Math.PI) / 2;
      st.position.set(h.x + Math.cos(a) * 0.18, h.y + 0.2 + Math.sin(time * 7 + i) * 0.02, h.z + Math.sin(a) * 0.18);
      st.rotation.y = time * 6;
    });
  }
}

function mirror(p) {
  const m = {};
  for (const [k, v] of Object.entries(p)) {
    const o = k.endsWith("L") ? k.slice(0, -1) + "R" : k.endsWith("R") ? k.slice(0, -1) + "L" : k;
    m[o] = [v[0], -v[1], -v[2]];
  }
  return m;
}

// ---------- hazards and gifts ----------
function updateHazards(dt) {
  if (mode !== "fight") return;
  R.nextGift -= dt;
  if (R.nextGift <= 0) {
    R.nextGift = rand(22, 32);
    const k = ["pie", "vegemite", "thong", "esky"][Math.floor(Math.random() * 4)];
    P.inv[k]++;
    updateItems();
    say("gift", { item: ITEMS[k] });
    audio.play("crowd", 0.6);
  }
  R.nextHazard -= dt;
  if (R.nextHazard <= 0 && !magpie.visible) {
    R.nextHazard = rand(16, 26);
    if (P.round >= 2 && !R.dropped && Math.random() < 0.5 && R.state !== "ko") {
      R.dropped = true;
      dropbear.visible = true;
      dropbear.userData = { t: 0 };
      say("dropbear", {}, { force: true });
      callout("DROP BEAR!", "red", 1.4);
    } else {
      magpie.visible = true;
      magpie.userData.t = 0;
      magpie.userData.side = Math.random() < 0.5 ? -1 : 1;
      audio.play("magpie");
      say("magpie", {}, { force: true });
      callout("SWOOP! DUCK!", "red", 1.1);
    }
  }
}
function updateProps(dt) {
  if (magpie.visible) {
    const u = magpie.userData;
    u.t += dt;
    const k = u.t / 1.2;
    const from = new THREE.Vector3(u.side * 6, 3.5, -8), to = camera.position.clone().add(new THREE.Vector3(-u.side * 0.1, 0.25, 0));
    magpie.position.lerpVectors(from, to, Math.min(k, 1));
    magpie.position.y += Math.sin(Math.min(k, 1) * Math.PI) * 0.6;
    magpie.lookAt(to);
    const flap = Math.sin(time * 35) * 0.8;
    u.wings[0].rotation.z = flap; u.wings[1].rotation.z = -flap;
    if (k >= 1 && !u.done) {
      u.done = true;
      audio.play("whoosh", 1.5);
      if (P.duckT > 0) { say("magpieMiss"); callout("DUCKED IT!", "gold"); }
      else { hurt(5); say("magpieHit", {}, { force: true }); }
    }
    if (k > 1.5) { magpie.visible = false; u.done = false; }
  }
  if (dropbear.visible) {
    const u = dropbear.userData;
    u.t += dt;
    const head = rooPoint("head");
    if (u.t < 0.7) {
      dropbear.position.set(head.x, head.y + 6 * (1 - u.t / 0.7) ** 2 + 0.15, head.z);
      dropbear.rotation.z = u.t * 12;
    } else if (u.t < 2.4) {
      if (!u.hit) {
        u.hit = true;
        audio.play("dropbear");
        R.hp = Math.max(1, R.hp - 10);
        if (R.state !== "ko") setRoo("stun", 2);
        burst(head, 30, 0x9e9e9e, 2);
        arena.scare(0.8);
      }
      dropbear.position.set(head.x, head.y + 0.15, head.z - 0.02);
      dropbear.rotation.set(0, Math.sin(time * 20) * 0.3, 0);
    } else {
      dropbear.position.y -= dt * 3;
      dropbear.position.x += dt * 1.5;
      if (u.t > 3.2) dropbear.visible = false;
    }
  }
  if (thongMesh.visible) {
    const u = thongMesh.userData;
    u.t += dt;
    const k = u.t / 0.35;
    const to = rooPoint("head");
    thongMesh.position.lerpVectors(u.from, to, Math.min(k, 1));
    thongMesh.position.y += Math.sin(Math.min(k, 1) * Math.PI) * 0.25;
    thongMesh.rotation.set(u.t * 20, u.t * 13, 0);
    if (k >= 1) {
      thongMesh.visible = false;
      if (R.dist < 6 && R.state !== "ko") {
        audio.play("thwack");
        burst(to, 25, 0xffeb3b, 2.5);
        pop("THWACK!", to, "big");
        say("thong", {}, { force: true });
        R.hp = Math.max(0, R.hp - 6);
        P.landed++;
        roo.hit(0.6, 1);
        if (R.state === "lean" || R.state === "kick") callout("INTERRUPTED!", "gold");
        setRoo("stagger", 0.7);
        if (R.hp <= 0) knockout();
      } else say("thongMiss");
    }
  }
}

// ---------- player update / camera ----------
function updatePlayer(dt, dtReal) {
  const regen = P.block ? 8 : 24;
  if (P.vegT > 0) { P.vegT -= dt; P.st = 100; }
  else P.st = Math.min(100, P.st + regen * dt);
  P.dodgeT = Math.max(0, P.dodgeT - dt);
  P.duckT = Math.max(0, P.duckT - dt);
  P.eskyT = Math.max(0, P.eskyT - dt);
  P.comboT -= dt;
  if (P.comboT <= 0) hud.combo.className = "";
  P.knock = Math.max(0, P.knock - dt * 3);
  if (P.act) {
    P.actT += dt;
    const impact = P.actDur * (P.act === "hook" ? 0.5 : 0.4);
    if (!P.landedThis && P.actT >= impact) {
      P.landedThis = true;
      if (P.act === "eat") { P.hp = Math.min(100, P.hp + 35); pieMesh.visible = false; burst(camera.localToWorld(new THREE.Vector3(0, -0.15, -0.3)), 20, 0xb71c1c, 1); }
      else if (P.grabbed && P.act === "shove") { P.mash++; roo.hit(0, 0.3); audio.play("jab", 0.5); }
      else strike(P.act);
    }
    if (P.act === "eat") pieMesh.visible = P.actT < impact;
    if (P.actT >= P.actDur) P.act = null;
  }
  // Camera: dodge, duck, knockback, shake, and death.
  const dodgeK = P.dodgeT > 0 ? ease(1 - P.dodgeT / 0.45) : 0;
  const duckK = P.duckT > 0 ? ease(1 - P.duckT / 0.55) : 0;
  P.camX += (P.dodge * 0.6 * dodgeK - P.camX) * Math.min(1, dtReal * 20);
  P.camY += (-0.42 * duckK - P.camY) * Math.min(1, dtReal * 20);
  shake = Math.max(0, shake - dtReal * 1.6);
  const sh = shake * shake;
  camera.position.set(P.camX + rand(-1, 1) * sh * 0.12, 1.62 + P.camY + rand(-1, 1) * sh * 0.1, P.knock * 0.4);
  const look = new THREE.Vector3(R.x * 0.5, 1.3 + P.camY * 0.5, -Math.max(R.dist, 1));
  camera.lookAt(look);
  camera.rotateZ(-P.camX * 0.12 + rand(-1, 1) * sh * 0.03);
  camera.rotateX(-P.knock * 0.15);
  if (P.ko) {
    P.koT = (P.koT ?? 0) + dtReal;
    camera.position.y = Math.max(0.35, 1.62 - P.koT * 1.2);
    camera.rotateZ(Math.min(1.2, P.koT * 0.9));
  }
  // Gloves.
  for (let i = 0; i < 2; i++) {
    const g = gloves[i], target = REST[i].clone(), side = i ? 1 : -1;
    let rx = 0, ry = 0, rz = 0;
    const bob = Math.sin(time * 6 + i * 1.7) * 0.008;
    target.y += bob;
    if (P.block) { target.set(side * 0.09, -0.1, -0.36); rz = side * -0.3; }
    if (P.grabbed) { target.set(side * 0.06, -0.12, -0.62); target.x += Math.sin(time * 30) * 0.01; }
    if (P.act) {
      const k = ease(P.actT / P.actDur);
      if (P.act === "jab" && i === 0) target.lerp(new THREE.Vector3(-0.04, -0.06, -0.78), k);
      if (P.act === "hook" && i === 1) { target.lerp(new THREE.Vector3(-0.05, -0.02, -0.68), k); ry = k * 0.9; rz = k * -1.1; }
      if (P.act === "shove") target.lerp(new THREE.Vector3(side * 0.12, -0.1, -0.74), k);
      if (P.act === "eat" && i === 1) { target.lerp(new THREE.Vector3(0.03, -0.14, -0.22), k); rx = -k * 0.8; }
    }
    g.position.lerp(target, Math.min(1, dtReal * 28));
    g.rotation.set(rx, ry, rz);
  }
  eskyMesh.visible = P.eskyT > 0;
}

// ---------- HUD update ----------
function updateHud(dtReal) {
  hud.php.style.width = P.hp + "%";
  hud.pst.style.width = P.st + "%";
  hud.pst.parentElement.classList.toggle("veg", P.vegT > 0);
  hud.rhp.style.width = (R.hp / R.max) * 100 + "%";
  hud.timer.textContent = Math.ceil(Math.max(0, P.timer));
  calloutTimer -= dtReal;
  if (calloutTimer <= 0) hud.callout.className = "";
  tickerTimer -= dtReal;
  if (tickerTimer <= 0) hud.ticker.classList.remove("show");
  flashT -= dtReal;
  hud.flash.style.opacity = Math.max(0, flashT * 4);
}

// ---------- menu ----------
function renderMenu() {
  const list = $("#fighters");
  list.innerHTML = "";
  FIGHTERS.forEach((f, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "fighter" + (i === selected ? " sel" : "");
    b.disabled = i >= unlocked;
    b.innerHTML = `<strong>${i + 1}. ${f.name}</strong> <span>“${f.title}”</span><small>${i < unlocked ? f.blurb : "Locked. Beat the last roo, ya mug."}</small>`;
    b.addEventListener("click", () => { selected = i; loadFighter(i); setRoo("idle"); R.state = "showcase"; renderMenu(); });
    list.appendChild(b);
  });
  $("#voice").textContent = "Commentary voice: " + (voiceOn ? "on" : "off");
  $("#mute").textContent = "Sound: " + (audio.muted ? "off" : "on");
  $("#vol-music").value = audio.vol.music;
  $("#vol-sfx").value = audio.vol.sfx;
}

function showcase(dt) {
  const cycle = ["guard", "puff", "sideeye", "guard", "lean", "kick", "stand"];
  const k = Math.floor(time / 1.6) % cycle.length;
  roo.pose(POSES[cycle[k]], dt, cycle[k] === "kick" ? 20 : 5);
  roo.root.position.set(0, 0, 0);
  roo.root.rotation.y = Math.sin(time * 0.3) * 0.6;
  roo.fall.rotation.x = 0;
  roo.update(dt, time, { glow: 0.6 });
  const a = time * 0.12;
  const narrow = innerWidth < innerHeight;
  camera.position.set(Math.sin(a) * 0.6 + (narrow ? 0 : -0.7), 1.35, narrow ? 4 : 3.2);
  camera.lookAt(narrow ? 0 : -0.7, narrow ? 0.45 : 1.05, 0);
}

function toMenu() {
  events.length = 0;
  mode = "menu";
  progress.menu();
  selected = Math.min(selected, unlocked - 1);
  paused = false;
  speechSynthesis?.cancel?.();
  document.body.dataset.state = "menu";
  document.body.classList.remove("dead", "paused");
  audio.setSong("menu");
  P.ko = false; P.koT = 0;
  magpie.visible = dropbear.visible = thongMesh.visible = stars.visible = false;
  loadFighter(selected);
  renderMenu();
}

// ---------- input ----------
const KEYS = {
  KeyJ: "jab", KeyZ: "jab", KeyK: "hook", KeyX: "hook", KeyL: "shove", KeyC: "shove", KeyE: "shove",
  KeyA: "dodgeL", ArrowLeft: "dodgeL", KeyD: "dodgeR", ArrowRight: "dodgeR", KeyS: "duck", ArrowDown: "duck",
};
const ITEM_KEYS = { Digit1: "pie", Digit2: "vegemite", Digit3: "thong", Digit4: "esky" };
addEventListener("keydown", (e) => {
  if (e.repeat && !["Space", "ShiftLeft", "ShiftRight"].includes(e.code)) return;
  if (e.code === "KeyM") { audio.toggleMute(); renderMenu(); return; }
  if (e.code === "KeyV") { $("#voice").click(); return; }
  if (mode === "menu" && (e.code === "Enter" || e.code === "Space")) { e.preventDefault(); startFight(selected); return; }
  if (e.code === "Escape" || e.code === "KeyP") { togglePause(); return; }
  if (e.code === "Space" || e.code.startsWith("Shift")) { P.block = mode === "fight"; e.preventDefault(); return; }
  if (KEYS[e.code]) { act(KEYS[e.code]); e.preventDefault(); }
  if (ITEM_KEYS[e.code]) useItem(ITEM_KEYS[e.code]);
});
addEventListener("keyup", (e) => { if (e.code === "Space" || e.code.startsWith("Shift")) P.block = false; });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  if (mode !== "fight" || e.pointerType !== "mouse") return;
  act(e.button === 0 ? "jab" : e.button === 2 ? "hook" : "shove");
});
// Touch on the canvas: tap to jab, swipe left/right to dodge, down to duck, up to hook.
let touchStart = null;
canvas.addEventListener("touchcancel", () => { touchStart = null; });
canvas.addEventListener("touchstart", (e) => { const t = e.changedTouches[0]; touchStart = { x: t.clientX, y: t.clientY, t: performance.now() }; }, { passive: true });
canvas.addEventListener("touchend", (e) => {
  if (!touchStart) return;
  const t = e.changedTouches[0], dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
  touchStart = null;
  if (Math.hypot(dx, dy) < 30) return act("jab");
  if (Math.abs(dx) > Math.abs(dy)) act(dx < 0 ? "dodgeL" : "dodgeR");
  else act(dy > 0 ? "duck" : "hook");
}, { passive: true });
for (const b of document.querySelectorAll("[data-act]")) {
  const a = b.dataset.act;
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    if (a === "block") P.block = mode === "fight";
    else act(a);
  });
  if (a === "block") for (const ev of ["pointerup", "pointerleave", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, () => (P.block = false));
}
for (const b of document.querySelectorAll("[data-item]")) b.addEventListener("pointerdown", (e) => { e.preventDefault(); useItem(b.dataset.item); });
$("#start").addEventListener("click", () => startFight(selected));
$("#again").addEventListener("click", () => { document.body.classList.remove("dead"); P.koT = 0; startFight(selected); });
$("#next").addEventListener("click", () => { document.body.classList.remove("dead"); startFight(Math.min(selected + 1, FIGHTERS.length - 1)); });
$("#menu-btn").addEventListener("click", toMenu);
$("#quit").addEventListener("click", toMenu);
$("#resume").addEventListener("click", () => togglePause());
$("#pause-btn").addEventListener("click", () => togglePause());
$("#voice").addEventListener("click", () => { voiceOn = !voiceOn; storage.set("roo.voice", voiceOn ? "1" : "0"); renderMenu(); });
$("#mute").addEventListener("click", () => { audio.toggleMute(); renderMenu(); });
$("#vol-music").addEventListener("input", (e) => audio.setVolume("music", +e.target.value));
$("#vol-sfx").addEventListener("input", (e) => audio.setVolume("sfx", +e.target.value));
$("#vol-sfx").addEventListener("change", () => audio.play("hook"));
$("#unmute").addEventListener("click", () => { if (audio.muted) { audio.toggleMute(); renderMenu(); } audio.start(); });
audio.onState((state) => {
  const pill = $("#unmute");
  pill.hidden = state === "running" && !audio.muted;
  pill.textContent = audio.muted ? "🔇 Muted — tap or press M" : "🔊 Tap for sound";
});
function togglePause() {
  if (mode === "menu" || P.finished) return;
  paused = !paused;
  document.body.classList.toggle("paused", paused);
  if (paused) speechSynthesis?.cancel?.();
}
lifecycle(() => {
  P.block = false;
  touchStart = null;
  if (!paused && !P.finished) togglePause();
}, () => { last = performance.now(); });

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dtReal = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (paused) { renderer.render(scene, camera); return; }
  let dt = dtReal;
  if (slowT > 0) { slowT -= dtReal; dt *= 0.25; }
  if (hitstop > 0) { hitstop -= dtReal; dt *= 0.05; }
  time += dt;
  for (let i = events.length - 1; i >= 0; i--) {
    events[i].t -= dtReal;
    if (events[i].t <= 0) { const e = events.splice(i, 1)[0]; e.fn(); }
  }
  audio.tick();
  arena?.update(dt, time);
  if (mode === "menu") showcase(dt);
  else {
    if (mode === "fight") {
      P.timer -= dt;
      if (P.timer <= 0) endRound();
    }
    updateRoo(dt);
    updateHazards(dt);
    updateProps(dt);
    updatePlayer(dt, dtReal);
    updateHud(dtReal);
  }
  updateParticles(dt);
  renderer.render(scene, camera);
}

loadFighter(0);
Object.assign(R, { state: "showcase" });
renderMenu();
document.body.dataset.state = "menu";
requestAnimationFrame(frame);
if ("speechSynthesis" in window) speechSynthesis.getVoices();
progress.mount({
  hosts: [$("#start"), $("#result .row")],
  boards: Object.fromEntries(FIGHTERS.map(f => [`${f.id}-v1`, `${f.name} · punches landed`])),
  describe: d => `${d.unlocked} of ${FIGHTERS.length} opponents unlocked`,
  apply(d) {
    unlocked = d.unlocked;
    if (mode === "menu" && selected >= unlocked) {
      selected = unlocked - 1;
      loadFighter(selected);
    }
    $("#again").disabled = selected >= unlocked;
    if (selected + 1 >= unlocked) $("#next").hidden = true;
    renderMenu();
  },
});
