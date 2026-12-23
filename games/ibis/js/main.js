import { Sound } from "./audio.js";
import { createProgress, lifecycle } from "../../progress.js";
import { pick } from "./lines.js";
import * as D from "./draw.js";

const { H, GROUND, WORLD, NEST, ITEMS } = D;
const $ = (id) => document.getElementById(id);
const canvas = $("game");
const g = canvas.getContext("2d");
const sound = new Sound();
const rand = (a, b) => a + Math.random() * (b - a);
const any = (a) => a[Math.floor(Math.random() * a.length)];
const DAY = 70;
const MAX_CARRY = 4;
const FOODS = ["chips", "chips", "scallop", "sanga", "snag", "pie"];

const progress = createProgress("ibis");
let W = 960, scale = 1, oy = 0, cam = 0, t = 0, mode = "menu", best = progress.data.score;
let s; // Current run.

// Input ----------------------------------------------------------------------

const held = new Set();
const KEYS = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  ArrowUp: "flap", KeyW: "flap", Space: "flap", ArrowDown: "tuck", KeyS: "tuck",
  KeyJ: "peck", KeyK: "honk",
};
const press = (act) => {
  if (mode !== "play") return;
  if (act === "peck") peck();
  if (act === "honk") honk();
};
addEventListener("keydown", (e) => {
  if (e.code === "KeyM") return setMute(!sound.muted && true);
  if (e.code === "Escape" || e.code === "KeyP") return mode === "play" ? setMode("paused") : mode === "paused" && setMode("play");
  if (e.code === "Enter" && (mode === "menu" || mode === "over")) return newGame();
  const act = KEYS[e.code];
  if (!act) return;
  e.preventDefault();
  if (!e.repeat) press(act);
  held.add(act);
});
addEventListener("keyup", (e) => held.delete(KEYS[e.code]));
addEventListener("blur", () => { held.clear(); if (mode === "play") setMode("paused"); });
lifecycle(() => {
  held.clear();
  for (const b of document.querySelectorAll("#touch .on")) b.classList.remove("on");
  if (mode === "play") setMode("paused");
}, () => { last = performance.now(); });
canvas.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") press("peck"); });
for (const b of document.querySelectorAll("#touch button")) {
  const act = b.dataset.act;
  const down = (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); b.classList.add("on"); held.add(act); press(act); };
  const up = () => { b.classList.remove("on"); held.delete(act); };
  b.addEventListener("pointerdown", down);
  b.addEventListener("pointerup", up);
  b.addEventListener("pointercancel", up);
  b.addEventListener("lostpointercapture", up);
}

// UI ---------------------------------------------------------------------------

function setMode(m) {
  mode = m;
  document.body.dataset.state = m;
  if (m === "menu" || m === "over") progress.menu();
  if (m === "menu") sound.setSong("menu");
  if (m === "play") sound.setSong("game");
  held.clear();
}

function setMute(m) {
  if (m !== sound.muted) sound.toggleMute();
  $("mute").textContent = sound.muted ? "🔇 Unmute (M)" : "🔊 Mute (M)";
}
$("mute").onclick = () => setMute(!sound.muted);
for (const bus of ["music", "sfx"]) {
  const el = $(`vol-${bus}`);
  el.value = sound.vol[bus];
  el.oninput = () => { sound.setVolume(bus, +el.value); if (bus === "sfx") sound.play("honk", 0.6); };
}
setMute(sound.muted);
sound.onState((st) => { $("unmute").hidden = st === "running"; });
$("unmute").onclick = () => sound.start();
$("play").onclick = $("again").onclick = () => newGame();
$("resume").onclick = () => setMode("play");
$("pause-btn").onclick = () => setMode("paused");
$("quit").onclick = $("to-menu").onclick = () => setMode("menu");
$("menu-best").textContent = best;

let tickerT = 0;
function say(key, vars) {
  $("ticker").textContent = pick(key, vars);
  $("ticker").style.opacity = 1;
  tickerT = 2.8;
}
function pop(x, y, text, color = "#fff") { s.pops.push({ x, y, text, color, life: 1.2 }); }

// Run setup -------------------------------------------------------------------

function newGame() {
  progress.start();
  sound.start();
  const tables = [];
  for (let tx = 520, i = 0; tx < WORLD - 120; tx += rand(250, 330), i++) {
    const side = i % 2 ? -1 : 1;
    tables.push({ tx, x: tx - side * 48, side, look: Math.floor(rand(0, 99)), food: any(FOODS), state: "eat", timer: rand(1, 4), swat: 0, cool: 0, refill: 0 });
  }
  s = {
    score: 0, day: 1, timeLeft: DAY, banked: 0, lives: 3, streak: 0,
    b: { x: 150, y: NEST.y, vx: 0, vy: 0, face: 1, ground: true, walk: 0, flapT: 0, flapCd: 0, glide: false, peckT: 0, tuck: false, stun: 0, blink: 0, carry: [], honkCd: 0 },
    tables,
    bins: [420, 1180, 1880, 2560].map((x) => ({ x, hits: 0, tipped: false, wobble: 0, refill: 0 })),
    scraps: [], gulls: [], pops: [],
    ranger: { x: 2200, face: -1, step: 0, state: "patrol", chaseT: 0, windup: 0, swingT: 0, whistle: 0, cool: 0, lost: 0 },
    cocky: { x: 1500, y: 330 - 20, shout: 0, next: rand(10, 15), text: "" },
    ferries: [{ x: 300, dir: 1, flash: 0 }, { x: 900, dir: -1, flash: 0 }],
    hornT: rand(14, 20), warned: false, gullT: 3,
  };
  sound.play("start");
  setMode("play");
  say("start");
}

// Actions ---------------------------------------------------------------------

const mult = () => 1 + Math.min(4, Math.floor(s.streak / 3));
const beak = () => ({ x: s.b.x + s.b.face * 48, y: s.b.y - 52 });

function gain(kind, x, y, line) {
  const before = mult();
  s.b.carry.push(kind);
  s.streak++;
  sound.play("crunch");
  pop(x, y - 20, `${ITEMS[kind].name} +${ITEMS[kind].value}`, "#ffd98e");
  if (mult() > before) { sound.play("combo", mult()); say("combo", { n: mult() }); pop(s.b.x, s.b.y - 110, `x${mult()} STREAK`, "#ffd23a"); }
  else if (line) say(line, { item: ITEMS[kind].name.toLowerCase() });
}

function lose(n, why) {
  s.streak = 0;
  for (let i = 0; i < n && s.b.carry.length; i++) {
    s.scraps.push({ x: s.b.x + rand(-20, 20), y: s.b.y - 50, vy: -200, kind: s.b.carry.pop() });
    sound.play("drop");
  }
  if (why) say(why);
}

function peck() {
  const b = s.b;
  if (b.stun > 0 || b.peckT > 0 || b.tuck) return;
  b.peckT = 0.25;
  sound.play("peck");
  const p = beak();
  const near = (x, y, rx = 40, ry = 50) => Math.abs(x - p.x) < rx && Math.abs(y - p.y) < ry;
  for (const gl of s.gulls) if (gl.state !== "flee" && near(gl.x, gl.y, 45, 45)) return scareGull(gl, true);
  const full = b.carry.length >= MAX_CARRY;
  const sc = s.scraps.find((c) => c.vy === 0 && near(c.x, c.y));
  if (sc) {
    if (full) return say("full");
    s.scraps.splice(s.scraps.indexOf(sc), 1);
    return gain(sc.kind, sc.x, sc.y);
  }
  for (const tb of s.tables) {
    if (!tb.food || !near(tb.tx - tb.side * 18, 424)) continue;
    if (tb.state === "alert") return swat(tb, true);
    if (full) return say("full");
    const k = tb.food;
    tb.food = null;
    tb.refill = rand(6, 11);
    alert(tb, 2.5);
    tb.cool = 0.5; // A beat to get away before the swat.
    sound.play("squawk");
    return gain(k, tb.tx, 424, ITEMS[k].value >= 25 ? "bigsteal" : "steal");
  }
  for (const bn of s.bins) {
    if (bn.tipped || !near(bn.x, GROUND - 40, 40, 60)) continue;
    bn.wobble = 0.25;
    sound.play("bin", 0.5);
    if (++bn.hits >= 3) {
      bn.tipped = true;
      bn.refill = 22;
      sound.play("bin");
      for (let i = 0; i < 3; i++) s.scraps.push({ x: bn.x + 20 + i * 18, y: GROUND - 30, vy: -150, kind: any(["chips", "chips", "scallop", "snag"]) });
      say("bin");
    }
    return;
  }
}

function honk() {
  const b = s.b;
  if (b.honkCd > 0 || b.stun > 0) return;
  b.honkCd = 2.5;
  sound.play("honk");
  pop(b.x, b.y - 100, "HONK!", "#fff");
  for (const gl of s.gulls) if (Math.hypot(gl.x - b.x, gl.y - b.y) < 340) scareGull(gl);
  for (const tb of s.tables) {
    if (Math.abs(tb.x - b.x) > 230 || tb.state === "alert") continue;
    if (tb.food) {
      s.scraps.push({ x: tb.tx - tb.side * 18 + rand(-10, 10), y: 424, vy: -180, kind: tb.food });
      tb.food = null;
      tb.refill = rand(7, 12);
    }
    alert(tb, 2);
  }
  if (Math.abs(s.ranger.x - b.x) < 450 && s.ranger.state === "patrol" && s.ranger.cool <= 0) spot();
  say("honk");
}

function alert(tb, dur) { tb.state = "alert"; tb.timer = dur; }

function swat(tb, provoked) {
  if (tb.swat > 0 || tb.cool > 0) return;
  tb.swat = 0.35;
  tb.cool = 1.4;
  if (provoked) tb.swat = 0.15;
}

function hurtByTourist() {
  const b = s.b;
  if (b.blink > 0) return;
  sound.play("swat");
  b.stun = 0.8;
  b.vx = -b.face * 160;
  lose(1, "swat");
}

function scareGull(gl, pecked) {
  if (gl.item) { s.scraps.push({ x: gl.x, y: gl.y, vy: 0.01, kind: gl.item }); gl.item = null; }
  gl.state = "flee";
  gl.vy = -260;
  gl.vx = (gl.x > s.b.x ? 1 : -1) * 240;
  sound.play("gull", 0.7);
  if (pecked) say("gullScare");
}

function spot() {
  const r = s.ranger;
  r.state = "chase";
  r.chaseT = 0;
  r.whistle = 1;
  sound.play("whistle");
  say("ranger");
}

function caught() {
  const b = s.b;
  sound.play("net");
  s.lives--;
  s.streak = 0;
  b.carry.length = 0;
  say("caught");
  s.ranger.state = "patrol";
  s.ranger.cool = 5;
  if (s.lives <= 0) return gameOver("over");
  Object.assign(b, { x: 150, y: NEST.y, vx: 0, vy: 0, stun: 0, blink: 2.5 });
}

function gameOver(key) {
  sound.sting("over");
  const isBest = s.score > best;
  if (isBest) best = s.score;
  progress.finish(s.score, isBest ? { score: best } : null);
  $("over-title").textContent = key === "quota" ? "Quota missed" : "Netted for good";
  $("over-line").textContent = pick(key);
  $("over-score").textContent = s.score;
  $("over-best").textContent = isBest ? "New best haul!" : `Best haul: ${best}`;
  $("menu-best").textContent = best;
  setMode("over");
}

// Simulation ----------------------------------------------------------------

function update(dt) {
  const b = s.b;
  s.timeLeft -= dt;
  const quota = 120 + 80 * (s.day - 1);
  if (s.timeLeft <= 0) {
    if (s.banked < quota) return gameOver("quota");
    s.score += 50 * s.day;
    s.day++;
    s.timeLeft = DAY;
    s.banked = 0;
    sound.sting("wave");
    say("wave");
  }

  // Ibis.
  for (const k of ["stun", "blink", "peckT", "honkCd", "flapCd"]) b[k] = Math.max(0, b[k] - dt);
  const ctl = b.stun <= 0;
  const dir = ctl ? (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0) : 0;
  b.tuck = ctl && b.ground && held.has("tuck");
  if (dir) b.face = dir;
  const target = b.tuck ? 0 : dir * (b.ground ? 190 : 230);
  b.vx += (target - b.vx) * Math.min(1, dt * (b.ground ? 10 : 4));
  if (ctl && held.has("flap") && b.flapCd <= 0 && (b.ground || b.vy > -120)) {
    b.vy = -360;
    b.flapCd = 0.22;
    b.flapT = 0;
    b.ground = false;
    sound.play("flap", 0.7);
  }
  b.glide = !b.ground && held.has("flap") && b.vy > 0;
  if (!b.ground) {
    b.flapT += dt;
    b.vy += (b.glide ? 320 : 1100) * dt;
    if (b.glide) b.vy = Math.min(b.vy, 70);
    if (held.has("tuck")) b.vy += 900 * dt;
  }
  const prevY = b.y;
  b.x = Math.max(30, Math.min(WORLD - 30, b.x + b.vx * dt));
  b.y += b.vy * dt;
  if (b.y < 70) (b.y = 70), (b.vy = Math.max(0, b.vy));
  const onNest = b.x > NEST.x0 && b.x < NEST.x1;
  if (b.vy >= 0 && onNest && prevY <= NEST.y && b.y >= NEST.y) land(NEST.y);
  else if (b.y >= GROUND) land(GROUND);
  else if (b.ground && b.y === NEST.y && !onNest) b.ground = false;
  if (b.ground && Math.abs(b.vx) > 10) b.walk += dt * Math.abs(b.vx) * 0.07;
  if (b.ground && b.y === NEST.y && onNest && b.carry.length) bank();

  // Tourists.
  for (const tb of s.tables) {
    tb.timer -= dt;
    tb.cool -= dt;
    if (!tb.food && (tb.refill -= dt) <= 0) tb.food = any(FOODS);
    const close = Math.abs(b.x - tb.x) < 110 && b.y > 360;
    if (tb.timer <= 0) {
      if (tb.state === "eat") (tb.state = "selfie"), (tb.timer = rand(1.6, 3));
      else (tb.state = Math.random() < 0.25 + s.day * 0.05 ? "alert" : "eat"), (tb.timer = rand(1.5, 3.5));
    }
    if (tb.state === "eat" && close && Math.random() < dt * (0.5 + s.day * 0.15)) alert(tb, 2);
    if (tb.state === "alert" && Math.abs(b.x - tb.tx) < 70 && b.y > 380) swat(tb);
    if (tb.swat > 0 && (tb.swat -= dt) <= 0 && Math.abs(b.x - tb.tx) < 80 && b.y > 370) hurtByTourist();
  }

  // Bins and scraps.
  for (const bn of s.bins) {
    bn.wobble = Math.max(0, bn.wobble - dt);
    if (bn.tipped && (bn.refill -= dt) <= 0) Object.assign(bn, { tipped: false, hits: 0 });
  }
  for (const c of s.scraps) {
    if (!c.vy) continue;
    c.vy += 900 * dt;
    c.y += c.vy * dt;
    if (c.y >= GROUND - 4) (c.y = GROUND - 4), (c.vy = 0);
  }
  if (s.scraps.length > 14) s.scraps.shift();

  updateGulls(dt);
  updateRanger(dt);

  // Ferry horn.
  for (const f of s.ferries) {
    f.x += f.dir * 22 * dt;
    if (f.x > WORLD * 0.3 + 1400) f.x = -200;
    if (f.x < -200) f.x = WORLD * 0.3 + 1400;
    f.flash = Math.max(0, f.flash - dt);
  }
  s.hornT -= dt;
  if (s.hornT < 1.6 && !s.warned) { s.warned = true; say("ferry"); $("warn").textContent = "⚠ FERRY HORN — TUCK (S)"; }
  if (s.hornT <= 0) {
    s.hornT = rand(16, 24) - s.day;
    s.warned = false;
    $("warn").textContent = "";
    sound.play("horn");
    const f = s.ferries.reduce((a, c) => (Math.abs(c.x - cam * 0.3 - W / 2) < Math.abs(a.x - cam * 0.3 - W / 2) ? c : a));
    f.flash = 1;
    if (b.tuck || b.blink > 0) say("ferryOk");
    else { sound.play("stun"); b.stun = 1.2; b.ground || (b.vy = 120); lose(1, "ferryHit"); }
  }

  // Cockatoo.
  const ck = s.cocky;
  ck.shout = Math.max(0, ck.shout - dt);
  if ((ck.next -= dt) <= 0) {
    ck.next = rand(9, 15);
    ck.shout = 2;
    ck.text = pick("cockatooSays");
    sound.play("cockatoo");
    say("cockatoo");
    for (const tb of s.tables) if (Math.abs(tb.x - b.x) < 380) alert(tb, 2.5);
  }

  for (const p of s.pops) (p.life -= dt), (p.y -= 40 * dt);
  s.pops = s.pops.filter((p) => p.life > 0);
  if ((tickerT -= dt) <= 0) $("ticker").style.opacity = 0;

  sound.heat = s.ranger.state === "chase" ? 2 : s.timeLeft < 15 ? 3 : b.carry.length >= 3 ? 1 : 0;
  cam += (Math.max(0, Math.min(WORLD - W, b.x - W * 0.4)) - cam) * Math.min(1, dt * 5);
  hud(quota);
}

function land(y) {
  const b = s.b;
  if (!b.ground && b.vy > 200) sound.play("peck");
  b.y = y;
  b.vy = 0;
  b.ground = true;
}

function bank() {
  const b = s.b;
  const raw = b.carry.reduce((n, k) => n + ITEMS[k].value, 0);
  const pts = raw * mult();
  s.score += pts;
  s.banked += pts;
  sound.play("bank");
  pop(150, NEST.y - 60, `BANKED +${pts}${mult() > 1 ? ` (x${mult()})` : ""}`, "#9be37a");
  b.carry.length = 0;
  say("bank");
}

function updateGulls(dt) {
  const b = s.b;
  s.gullT -= dt;
  const live = s.gulls.filter((gl) => gl.state !== "flee").length;
  if (s.gullT <= 0 && live < Math.min(5, 1 + s.day)) {
    s.gullT = rand(4, 8) / s.day;
    const left = Math.random() < 0.5;
    s.gulls.push({ x: cam + (left ? -40 : W + 40), y: rand(80, 160), vx: left ? 120 : -120, vy: 0, state: "circle", timer: rand(2, 4), seed: rand(0, 9), item: null, tx: 0, ty: 0 });
    sound.play("gull", 0.5);
  }
  for (const gl of s.gulls) {
    gl.timer -= dt;
    if (gl.state === "circle") {
      const cx = b.x + Math.sin(t * 0.7 + gl.seed) * 200;
      gl.vx += ((cx - gl.x) * 1.2 - gl.vx) * dt;
      gl.vy += ((120 + Math.sin(t + gl.seed) * 30 - gl.y) * 2 - gl.vy) * dt;
      if (gl.timer <= 0) {
        gl.state = "dive";
        const food = s.scraps.find((c) => !c.vy) || s.tables.find((tb) => tb.food && tb.state !== "alert" && Math.abs(tb.x - b.x) < 600);
        gl.prey = b.carry.length || !food ? "ibis" : food;
        sound.play("gull", 0.6);
      }
    } else if (gl.state === "dive") {
      const p = gl.prey;
      const tx = p === "ibis" ? b.x : p.tx ? p.tx - p.side * 18 : p.x;
      const ty = p === "ibis" ? b.y - 50 : p.tx ? 420 : p.y;
      const d = Math.hypot(tx - gl.x, ty - gl.y) || 1;
      gl.vx = ((tx - gl.x) / d) * 300;
      gl.vy = ((ty - gl.y) / d) * 300;
      if (d < 26) {
        if (p === "ibis") {
          if (b.carry.length && b.blink <= 0) { gl.item = b.carry.pop(); s.streak = 0; say("gullSteal"); sound.play("gull"); }
        } else if (p.tx) { if (p.food) (gl.item = p.food), (p.food = null), (p.refill = rand(6, 10)); }
        else if (s.scraps.includes(p)) (gl.item = p.kind), s.scraps.splice(s.scraps.indexOf(p), 1);
        gl.state = "flee";
        gl.vy = -200;
        gl.vx = gl.vx >= 0 ? 200 : -200;
      }
      if (gl.timer < -4) gl.state = "circle", (gl.timer = rand(2, 4));
    } else {
      gl.vy -= 100 * dt;
    }
    gl.x += gl.vx * dt;
    gl.y += gl.vy * dt;
  }
  s.gulls = s.gulls.filter((gl) => gl.y > -80 && gl.x > cam - 300 && gl.x < cam + W + 300);
}

function updateRanger(dt) {
  const r = s.ranger, b = s.b;
  r.whistle = Math.max(0, r.whistle - dt);
  r.cool -= dt;
  const dx = b.x - r.x;
  let speed = 50;
  if (r.state === "patrol") {
    if (r.x < 420) r.face = 1;
    if (r.x > WORLD - 80) r.face = -1;
    if (r.cool <= 0 && b.carry.length && Math.abs(dx) < 280 && b.y > 320 && b.blink <= 0) spot();
  } else {
    r.chaseT += dt;
    r.face = dx > 0 ? 1 : -1;
    speed = r.windup > 0 || r.swingT > 0 ? 0 : 115 + 15 * s.day;
    r.lost = b.y < 320 || (b.x < NEST.x1 && b.y <= NEST.y) ? r.lost + dt : 0;
    if (r.lost > 1.5 || r.chaseT > 7) { r.state = "patrol"; r.cool = 4; say("escape"); }
    else if (r.windup <= 0 && r.swingT <= 0 && Math.abs(dx) < 70 && b.y > GROUND - 90) { r.windup = 0.5; sound.play("net", 0.5); }
    if (r.windup > 0 && (r.windup -= dt) <= 0) {
      r.swingT = 0.4;
      if (Math.abs(b.x - r.x) < 85 && b.y > GROUND - 95 && b.blink <= 0) caught();
    }
    r.swingT = Math.max(0, r.swingT - dt);
  }
  r.x += r.face * speed * dt;
  r.step += speed * dt * 0.08;
}

let hudCache = "";
function hud(quota) {
  const b = s.b;
  const key = [s.score, s.day, Math.ceil(s.timeLeft), s.banked, s.lives, mult(), b.carry.join()].join();
  if (key === hudCache) return;
  hudCache = key;
  $("score").textContent = s.score;
  $("best").textContent = Math.max(best, s.score);
  $("day").textContent = `Day ${s.day}`;
  $("timer").textContent = Math.max(0, Math.ceil(s.timeLeft));
  $("quota").firstElementChild.style.width = `${Math.min(100, (s.banked / quota) * 100)}%`;
  $("quota").lastElementChild.textContent = `nest ${s.banked}/${quota}`;
  $("lives").textContent = "🪶".repeat(Math.max(0, s.lives));
  $("mult").textContent = mult() > 1 ? `x${mult()}` : "";
  $("carry").textContent = b.carry.length ? `Beak: ${b.carry.map((k) => ITEMS[k].name.toLowerCase()).join(", ")} (${b.carry.length}/${MAX_CARRY})` : "";
}

// Render ----------------------------------------------------------------------

function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  // Fit the 540-unit-high scene; on portrait screens fit at least 560 wide
  // and park the extra height mostly above the scene (sky), a bit below.
  scale = Math.min(canvas.height / H, canvas.width / 560);
  W = canvas.width / scale;
  oy = (canvas.height / scale - H) * 0.7;
}
addEventListener("resize", resize);
resize();

function render() {
  g.setTransform(scale, 0, 0, scale, 0, oy * scale);
  if (oy > 0) {
    g.fillStyle = "#3b2d5c";
    g.fillRect(0, -oy, W, oy);
    g.fillStyle = "#8c6c55";
    g.fillRect(0, H - 1, W, canvas.height / scale);
  }
  D.drawSky(g, W, t);
  D.drawSkyline(g, W, cam);
  D.drawWater(g, W, cam, t, s ? s.ferries : demoFerries);
  g.save();
  g.translate(-cam, 0);
  D.drawPromenade(g, cam, W);
  D.drawFig(g);
  for (const x of [700, 1500, 2300]) D.drawLamp(g, x, 330);
  if (s) {
    for (const bn of s.bins) D.drawBin(g, bn);
    for (const tb of s.tables) { D.drawTable(g, tb.tx); D.drawTourist(g, tb, t); }
    for (const c of s.scraps) D.drawItem(g, c.kind, c.x, c.y);
    D.drawRanger(g, s.ranger, t);
    D.drawIbis(g, s.b, t);
    for (const gl of s.gulls) D.drawGull(g, gl, t);
    D.drawCockatoo(g, s.cocky, t);
    if (s.cocky.shout > 0) bubble(s.cocky.x, s.cocky.y - 50, s.cocky.text);
    g.textAlign = "center";
    g.font = "bold 16px system-ui, sans-serif";
    for (const p of s.pops) {
      g.globalAlpha = Math.min(1, p.life * 2);
      g.fillStyle = "#000a";
      g.fillText(p.text, p.x + 1, p.y + 2);
      g.fillStyle = p.color;
      g.fillText(p.text, p.x, p.y);
    }
    g.globalAlpha = 1;
  } else {
    D.drawIbis(g, demoIbis, t);
  }
  g.restore();
  // Golden-hour wash.
  g.fillStyle = "rgba(255,150,60,0.08)";
  g.fillRect(0, -oy, W, canvas.height / scale);
}

function bubble(x, y, text) {
  g.font = "bold 13px system-ui, sans-serif";
  const w = g.measureText(text).width + 16;
  g.fillStyle = "#fff";
  g.beginPath();
  g.roundRect(x - w / 2, y - 26, w, 24, 8);
  g.fill();
  g.beginPath();
  g.moveTo(x - 4, y - 3);
  g.lineTo(x + 4, y - 3);
  g.lineTo(x, y + 6);
  g.fill();
  g.fillStyle = "#222";
  g.textAlign = "center";
  g.fillText(text, x, y - 9);
}

// The menu backdrop: an ibis waddling back and forth in front of the fig.
const demoFerries = [{ x: 200, dir: 1, flash: 0 }];
const demoIbis = { x: 330, y: GROUND, vx: 60, vy: 0, face: 1, ground: true, walk: 0, flapT: 0, glide: false, peckT: 0, tuck: false, stun: 0, blink: 0, carry: ["chips"] };
function demo(dt) {
  const b = demoIbis;
  b.x += b.vx * dt;
  if (b.x > 600 || b.x < 300) b.vx = -b.vx;
  b.face = Math.sign(b.vx);
  b.walk += dt * 4;
  b.peckT = Math.max(0, b.peckT - dt);
  if (Math.random() < dt * 0.5) b.peckT = 0.25;
  demoFerries[0].x += 20 * dt;
  if (demoFerries[0].x > 1400) demoFerries[0].x = -200;
  cam = 0;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  t += dt;
  if (mode === "play") update(dt);
  else if (mode === "menu") demo(dt);
  if (mode === "menu") s = null;
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
progress.mount({
  hosts: [$("play"), $("to-menu")], boards: { "score-v1": "Haul score" },
  describe: d => `Best haul: ${d.score}`,
  apply(d) {
    best = d.score;
    $("menu-best").textContent = best;
    $("over-best").textContent = `Best haul: ${best}`;
  },
});
