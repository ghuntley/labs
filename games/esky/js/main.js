import { Sound } from "./audio.js";
import { tuning } from "./tuning.js";
import { advanceThong, blend, hitFlash, impactsAllowed, lawnCell, shakeOffset, shotPose, smokeCount, WaveInput } from "./feel.js";
import { createProgress, lifecycle, storage } from "../../progress.js";
import { T, COLS, ROWS, PATH_LEN, ESKY_AT, pathAt, tileAt, paintBackground } from "./map.js";
import * as S from "./sprites.js";

const $ = (id) => document.getElementById(id);
const canvas = $("game");
const ctx = canvas.getContext("2d");
const buf = document.createElement("canvas");
const g = buf.getContext("2d");
const bg = document.createElement("canvas");
const sound = new Sound();
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const TAU = Math.PI * 2;
const STEP = tuning.simStepSec;

// Towers: per-level stats (index 0..2).
const TOWERS = {
  thong: { name: "Thong Flinger", cost: [40, 55, 90], range: [2.4, 2.7, 3.1], rate: [1.1, 1.5, 2.0], dmg: [4, 7, 12], blurb: "Hits anything." },
  spray: { name: "Aerogard", cost: [60, 70, 110], range: [1.5, 1.7, 1.9], rate: [2, 2, 2], dmg: [1, 1.8, 3], slow: [0.4, 0.5, 0.6], blurb: "Slows the lot." },
  zap: { name: "Bug Zapper", cost: [90, 90, 140], range: [2.2, 2.4, 2.7], rate: [0.8, 1, 1.2], dmg: [5, 9, 15], chain: [3, 4, 6], blurb: "Chains. Fries flyers." },
  snag: { name: "Snag Barbie", cost: [120, 110, 170], range: [3.4, 3.8, 4.2], rate: [0.45, 0.55, 0.7], dmg: [14, 24, 40], splash: [1, 1.15, 1.3], blurb: "Splash. Ground only." },
};
const ORDER = ["thong", "spray", "zap", "snag"];
const PESTS = {
  fly: { hp: 6, speed: 1.6, bounty: 3, fly: true, lives: 1, sfx: "splat", col: ["#257179", "#b13e53", "#94b0c2"] },
  mozzie: { hp: 3, speed: 2.0, bounty: 2, fly: true, lives: 1, sfx: "splat", col: ["#333c57", "#94b0c2", "#b13e53"] },
  toad: { hp: 30, speed: 0.6, bounty: 8, fly: false, lives: 2, sfx: "croak", col: ["#8b5a2b", "#5d3a1a", "#ffcd75"] },
  magpie: { hp: 14, speed: 1.3, bounty: 6, fly: true, lives: 1, sfx: "squawk", col: ["#1a1c2c", "#f4f4f4", "#1a1c2c"] },
  dropbear: { hp: 300, speed: 0.45, bounty: 60, fly: false, lives: 5, sfx: "roar", col: ["#94b0c2", "#566c86", "#b13e53"] },
};
const QUIPS = [
  "Blowies inbound.", "Mozzies. Thousands of 'em.", "Cane toads. Bloody hell.", "Swooping season.", "DROP BEAR. Not a myth.",
  "They've brought mates.", "Who left the screen door open?", "Hide the snags.", "It's a plague, mate.", "DROP BEAR. Again.",
];

let mode = "menu", s = null, sel = null, hover = null, preview = null;
let drag = null;
const waveInput = new WaveInput();
const progress = createProgress("esky");
let best = progress.data;
let land = false, scale = 1, dpr = 1, bw = 0, bh = 0, ox = 0, oy = 0;
let impacts = true, shake = 0, shakeX = 0, shakeY = 0, tod = 0;
const tmp = { x: 0, y: 0, dx: 0, dy: 0 };

// Layout --------------------------------------------------------------------------

const probe = document.createElement("div");
probe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
document.body.append(probe);

// Map tile coords to buffer pixels; landscape draws the yard transposed.
const scr = (x, y) => (land ? [ox + y * T, oy + x * T] : [ox + x * T, oy + y * T]);

function layout() {
  cancelDrag();
  hover = null;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const vw = innerWidth, vh = innerHeight, cs = getComputedStyle(probe);
  const safe = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  land = vw > vh;
  const compact = land && vh < 560;
  document.body.classList.toggle("compact", compact);
  // Room for the 4px fence each side.
  const mw = (land ? ROWS : COLS) * T + 8, mh = (land ? COLS : ROWS) * T + 8;
  const top = safe.t + (compact ? 40 : 52), bottom = safe.b + (compact ? 6 : 80);
  const side = compact ? 116 : 2, left = safe.l + side, right = safe.r + side;
  const aw = (vw - left - right) * dpr, ah = (vh - top - bottom) * dpr;
  scale = Math.max(1, Math.floor(Math.min(aw / mw, ah / mh)));
  bw = Math.ceil((vw * dpr) / scale);
  bh = Math.ceil((vh * dpr) / scale);
  buf.width = bg.width = bw;
  buf.height = bg.height = bh;
  canvas.width = bw * scale;
  canvas.height = bh * scale;
  canvas.style.width = (bw * scale) / dpr + "px";
  canvas.style.height = (bh * scale) / dpr + "px";
  const k = dpr / scale;
  ox = Math.round(left * k + ((vw - left - right) * k - (mw - 8)) / 2);
  oy = Math.round(top * k + ((vh - top - bottom) * k - (mh - 8)) / 2);
  const bgc = bg.getContext("2d");
  paintBackground(bgc, bw, bh, scr, land);
  g.imageSmoothingEnabled = false;
  ctx.imageSmoothingEnabled = false;
  placeSheet();
}
addEventListener("resize", layout);
addEventListener("orientationchange", () => setTimeout(layout, 200));

// Run state ----------------------------------------------------------------------

function newGame() {
  progress.start();
  acc = 0;
  shake = shakeX = shakeY = tod = 0;
  s = { wave: 0, lives: 20, cash: 100, score: 0, kills: 0, enemies: [], towers: new Map(), shots: [], bolts: [], parts: [], floats: [], rings: [], queue: [], clock: 0, countdown: -1, cleared: true, speed: 1, lidPop: 0 };
  sel = null;
  layout();
  setMode("play");
  sound.setSong("build");
  showSpeed();
  banner("Defend the Esky", "Tap the lawn to build");
  hud();
}

function hpMul(n) { return 1 + 0.18 * (n - 1) + 0.012 * (n - 1) ** 2; }

function makeWave(n) {
  const groups = [];
  const add = (type, count, gap) => groups.push({ type, count, gap });
  if (n === 1) add("fly", 8, 0.8);
  else if (n === 2) add("mozzie", 14, 0.35);
  else if (n === 3) { add("toad", 5, 1.6); add("fly", 6, 0.6); }
  else if (n === 4) add("magpie", 8, 0.9);
  else if (n === 5) { add("dropbear", 1, 1); add("fly", 10, 0.5); }
  else {
    const types = ["fly", "mozzie", "toad", "magpie"];
    const k = 2 + Math.floor(n / 6);
    for (let i = 0; i < k; i++) {
      const type = types[Math.floor(Math.random() * types.length)];
      const base = { fly: 8, mozzie: 14, toad: 4, magpie: 6 }[type];
      add(type, Math.round(base * (0.7 + n * 0.06)), { fly: 0.55, mozzie: 0.3, toad: 1.3, magpie: 0.75 }[type]);
    }
    if (n % 5 === 0) add("dropbear", 1 + Math.floor(n / 15), 4);
  }
  // Groups overlap a little so waves feel like a stream, not a queue.
  let at = 0;
  const out = [];
  for (const gr of groups) {
    for (let i = 0; i < gr.count; i++) out.push({ type: gr.type, at: s.clock + at + i * gr.gap, wave: n });
    at += gr.count * gr.gap * 0.6 + 1;
  }
  return out;
}

function requestWave() {
  if (mode !== "play") return;
  if (waveInput.press(s)) return sendWave();
  if (waveInput.queued) { sound.play("click"); hudWave(); }
  else sound.play("deny");
}

function sendWave() {
  if (mode !== "play" || s.queue.length) return;
  const early = s.countdown > 0 ? Math.ceil(s.countdown) : 0;
  if (early) { s.cash += early; float(...scr(ESKY_AT[0], ESKY_AT[1] - 1), "+$" + early, "#ffcd75"); }
  s.wave++;
  s.queue.push(...makeWave(s.wave));
  s.queue.sort((a, b) => a.at - b.at);
  s.countdown = -1;
  s.cleared = false;
  const boss = s.wave % 5 === 0;
  sound.heat = s.wave / 3;
  sound.sting(boss ? "boss" : "send", boss ? "boss" : "wave");
  banner("Wave " + s.wave, QUIPS[(s.wave - 1) % QUIPS.length]);
  hud();
}

function spawn(type, wave) {
  const p = PESTS[type], hp = Math.round(p.hp * hpMul(wave));
  s.enemies.push({ type, hp, max: hp, d: -Math.random() * 0.3, speed: p.speed * rand(0.95, 1.05), slow: 1, slowT: 0, t: Math.random() * 10, x: null, y: null, face: 1, wob: rand(0, TAU), bounty: Math.round(p.bounty * (1 + 0.04 * (wave - 1))) });
  if (type === "dropbear") { sound.play("roar"); kick(tuning.bossEntryShakePx); }
}

// Towers -------------------------------------------------------------------------

const key = (x, y) => x + "," + y;
const spent = (t) => TOWERS[t.type].cost.slice(0, t.lvl + 1).reduce((a, b) => a + b, 0);
const refund = (t) => Math.floor(spent(t) * 0.7);

function build(type, x, y) {
  const cost = TOWERS[type].cost[0];
  if (tileAt(x, y) !== 0 || s.towers.has(key(x, y))) return;
  if (s.cash < cost) { sound.play("deny"); deny(type); return; }
  s.cash -= cost;
  s.towers.set(key(x, y), { type, lvl: 0, x: x + 0.5, y: y + 0.5, tx: x, ty: y, cd: 0.3, recoil: 0, drop: 1, aim: 0 });
  sound.play("build");
  const [px, py] = scr(x + 0.5, y + 0.5);
  burst(px, py + 5, ["#e0bf85", "#b58a55", "#f4f4f4"], 12, 30);
  kick(tuning.buildShakePx);
  sel = { x, y };
  hud();
  sheet();
}

function upgrade(t) {
  if (t.lvl >= 2) return;
  const cost = TOWERS[t.type].cost[t.lvl + 1];
  if (s.cash < cost) { sound.play("deny"); deny("up"); return; }
  s.cash -= cost;
  t.lvl++;
  t.drop = 0.5;
  sound.play("upgrade");
  const [px, py] = scr(t.x, t.y);
  burst(px, py, ["#ffcd75", "#f4f4f4", "#73eff7"], 18, 45, -40);
  hud();
  sheet();
}

function sell(t) {
  const v = refund(t);
  s.cash += v;
  s.towers.delete(key(t.tx, t.ty));
  sound.play("sell");
  const [px, py] = scr(t.x, t.y);
  burst(px, py, ["#8b5a2b", "#5d3a1a", "#94b0c2"], 14, 40);
  float(px, py - 8, "+$" + v, "#ffcd75");
  sel = null;
  hud();
  sheet();
}

function inRange(t, e, r) { return (e.x - t.x) ** 2 + (e.y - t.y) ** 2 <= r * r; }

function target(t, r, groundOnly) {
  let bestE = null;
  for (const e of s.enemies) if (e.hp > 0 && e.d > 0 && !(groundOnly && PESTS[e.type].fly) && inRange(t, e, r) && (!bestE || e.d > bestE.d)) bestE = e;
  return bestE;
}

function fire(t, dt) {
  const def = TOWERS[t.type], L = t.lvl, r = def.range[L];
  t.cd -= dt;
  t.recoil = Math.max(0, t.recoil - dt * 8);
  t.drop = Math.max(0, t.drop - dt * 4);
  if (t.cd > 0) return;
  if (t.type === "spray") {
    let hit = false;
    for (const e of s.enemies) if (e.hp > 0 && e.d > 0 && inRange(t, e, r)) {
      hit = true;
      e.slow = Math.min(e.slow, 1 - def.slow[L]);
      e.slowT = 0.7;
      damage(e, def.dmg[L]);
    }
    if (!hit) { t.cd = 0.1; return; }
    t.cd = 1 / def.rate[L];
    t.recoil = 1;
    sound.play("spray");
    const [px, py] = scr(t.x, t.y);
    s.rings.push({ x: px, y: py - 6, r: 2, max: r * T, life: 0.35, col: "#f4f4f4" });
    if (!impacts) return;
    for (let i = 0; i < 6; i++) {
      const a = rand(0, TAU), v = rand(10, r * T * 1.6);
      s.parts.push({ x: px, y: py - 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, g: -4, life: 0.6, max: 0.6, col: Math.random() < 0.5 ? "#f4f4f4" : "#c8f0ff", size: 2, drag: 3 });
    }
    return;
  }
  const e = target(t, r, t.type === "snag");
  if (!e) { t.cd = 0.1; return; }
  t.cd = 1 / def.rate[L];
  t.recoil = 1;
  t.aim = (land ? e.y < t.y : e.x < t.x) ? -1 : 1;
  if (t.type === "thong") {
    s.shots.push({ kind: "thong", x: t.x, y: t.y, liftTiles: tuning.thongLaunchTiles, e, dmg: def.dmg[L], spin: 0 });
    sound.play("thong");
  } else if (t.type === "zap") {
    const hits = [e];
    while (hits.length < def.chain[L]) {
      const last = hits[hits.length - 1];
      let next = null, nd = 1.7 * 1.7;
      for (const o of s.enemies) {
        if (o.hp <= 0 || o.d <= 0 || hits.includes(o)) continue;
        const d2 = (o.x - last.x) ** 2 + (o.y - last.y) ** 2;
        if (d2 < nd) { nd = d2; next = o; }
      }
      if (!next) break;
      hits.push(next);
    }
    const [px, py] = scr(t.x, t.y);
    const pts = [[px, py - tuning.zapLaunchTiles * T]];
    for (const h of hits) {
      pts.push(enemyPx(h));
      damage(h, def.dmg[L] * (PESTS[h.type].fly ? 2 : 1));
    }
    s.bolts.push({ pts, life: tuning.boltLifeSec });
    sound.play("zap");
  } else if (t.type === "snag") {
    // Lead the target: aim where it'll be when the snag lands.
    const dur = tuning.snagFlightSec;
    pathAt(e.d + e.speed * e.slow * dur, tmp);
    s.shots.push({ kind: "snag", sx: t.x, sy: t.y, tx: tmp.x, ty: tmp.y, t: 0, dur, dmg: def.dmg[L], splash: def.splash[L] });
    sound.play("lob");
  }
}

// Damage and death -----------------------------------------------------------------

function enemyPx(e) {
  const [px, py] = scr(e.x, e.y);
  return [px, py - (PESTS[e.type].fly ? 9 : 3)];
}

function damage(e, dmg) {
  if (e.hp <= 0) return;
  e.hp -= dmg;
  if (e.hp > 0) {
    if (impacts) hitFlash(e, fxSec);
    return;
  }
  const p = PESTS[e.type];
  s.cash += e.bounty;
  s.score += e.bounty * 10;
  s.kills++;
  const [px, py] = enemyPx(e);
  burst(px, py, p.col, e.type === "dropbear" ? 50 : 14, e.type === "dropbear" ? 70 : 40);
  float(px, py - 6, "+$" + e.bounty, "#ffcd75");
  if (impacts) s.rings.push({ x: px, y: py, r: 1, max: e.type === "dropbear" ? 24 : 7, life: 0.25, col: "#f4f4f4" });
  sound.play(p.sfx);
  sound.play("coin");
  if (e.type === "dropbear") kick(tuning.bossKillShakePx);
}

function leak(e) {
  const p = PESTS[e.type];
  e.hp = 0;
  s.lives = Math.max(0, s.lives - p.lives);
  kick(tuning.leakShakePx);
  if (impacts) { s.lidPop = 1; s.hurt = tuning.leakBorderSec; }
  sound.play("leak");
  const [px, py] = scr(ESKY_AT[0], ESKY_AT[1]);
  if (impacts) for (let i = 0; i < p.lives; i++) s.parts.push({ x: px, y: py - 10, vx: rand(-40, 40), vy: rand(-110, -70), g: 260, life: 1.1, max: 1.1, sprite: S.TINNY });
  float(px, py - 16, "-" + p.lives, "#e43b44");
  hud();
  if (s.lives <= 0) gameOver();
}

function gameOver() {
  if (mode !== "play") return; // Multiple leaks can land in the same simulation step.
  sound.sting("over");
  const isBest = s.score > best.score;
  if (isBest) best = { wave: s.wave, score: s.score };
  progress.finish(s.score, isBest ? best : null);
  setMode("over");
  $("res-title").textContent = s.wave >= 20 ? "Legend. Still lost the tinnies." : s.wave >= 10 ? "Fair effort, mate." : "They drank the lot.";
  $("res-score").textContent = s.score.toLocaleString();
  $("res-detail").textContent = `Wave ${s.wave} · ${s.kills} pests sorted`;
  $("res-best").textContent = isBest ? "New personal best!" : `Best: ${best.score.toLocaleString()} (wave ${best.wave})`;
}

// Juice ----------------------------------------------------------------------------

function kick(px) { if (impacts) shake = Math.max(shake, px); }
function burst(x, y, cols, n, v, up = 0) {
  if (!impacts) return;
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), sp = rand(v * 0.3, v);
    s.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + up, g: 120, life: rand(0.3, 0.7), max: 0.7, col: cols[i % cols.length], size: Math.random() < 0.3 ? 2 : 1, drag: 2 });
  }
}
function float(x, y, txt, col) { s.floats.push({ x, y, txt, col, life: 0.9 }); }

// Update ---------------------------------------------------------------------------

function update(dt) {
  s.clock += dt;
  const incoming = s.queue.length;
  while (s.queue.length && s.queue[0].at <= s.clock) { const q = s.queue.shift(); spawn(q.type, q.wave); }
  if (!s.queue.length && s.wave > 0 && s.countdown < 0) {
    s.countdown = s.wave < 4 ? 20 : 14;
    if (waveInput.take(s)) sendWave();
    else hudWave();
  } else if (s.queue.length && (incoming !== s.queue.length || shownGate !== waveInput.state(s))) hudWave();
  if (s.countdown > 0) {
    const before = Math.ceil(s.countdown);
    s.countdown -= dt;
    if (s.countdown <= 0) sendWave();
    else if (Math.ceil(s.countdown) !== before) hudWave();
  }

  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    e.t += dt;
    if ((e.slowT -= dt) <= 0) e.slow = 1;
    e.d += e.speed * e.slow * dt;
    if (e.d >= PATH_LEN) { leak(e); continue; }
    pathAt(Math.max(0, e.d), tmp);
    let wx = tmp.x, wy = tmp.y;
    // Magpies swoop side to side; mozzies jitter.
    const w = e.type === "magpie" ? Math.sin(e.t * 3 + e.wob) * 0.3 : e.type === "mozzie" ? Math.sin(e.t * 17 + e.wob) * 0.08 : 0;
    wx += -tmp.dy * w;
    wy += tmp.dx * w;
    const sdx = land ? tmp.dy : tmp.dx;
    if (Math.abs(sdx) > 0.1) e.face = sdx > 0 ? 1 : -1;
    e.prevX = e.x;
    e.prevY = e.y;
    e.x = wx;
    e.y = wy;
  }
  if (s.enemies.some((e) => e.hp <= 0)) s.enemies = s.enemies.filter((e) => e.hp > 0);
  if (mode !== "play") return;

  // Refresh the wallet once per combat step, including spray and chain kills.
  const killsBefore = s.kills;
  for (const t of s.towers.values()) fire(t, dt);

  for (const sh of s.shots) {
    if (sh.kind === "thong") {
      const lift = PESTS[sh.e.type].fly ? tuning.thongFlyerTiles : tuning.thongGroundTiles;
      if (advanceThong(sh, lift, dt)) {
        sh.dead = true;
        if (sh.e.hp > 0) { damage(sh.e, sh.dmg); sound.play("slap"); const [px, py] = enemyPx(sh.e); burst(px, py, ["#41a6f6", "#f4f4f4"], 4, 25); }
      }
    } else {
      sh.prevT = sh.t;
      sh.t += dt;
      if (sh.t >= sh.dur) {
        sh.dead = true;
        for (const e of s.enemies) if (e.hp > 0 && !PESTS[e.type].fly && (e.x - sh.tx) ** 2 + (e.y - sh.ty) ** 2 <= sh.splash ** 2) damage(e, sh.dmg);
        const [px, py] = scr(sh.tx, sh.ty);
        burst(px, py, ["#ef7d57", "#ffcd75", "#b13e53", "#333c57"], 22, 55, -30);
        if (impacts) for (let i = 0; i < 5; i++) s.parts.push({ x: px + rand(-4, 4), y: py, vx: rand(-6, 6), vy: rand(-20, -10), g: -6, life: 1.2, max: 1.2, col: "#566c86", size: 3, drag: 1 });
        s.rings.push({ x: px, y: py, r: 2, max: sh.splash * T, life: 0.3, col: "#ffcd75" });
        scorch(px, py);
        kick(tuning.snagShakePx);
        sound.play("boom", 0.8);
      }
    }
  }
  if (s.shots.some((x) => x.dead)) s.shots = s.shots.filter((x) => !x.dead);

  if (!s.cleared && !s.queue.length && !s.enemies.length && s.wave > 0) {
    s.cleared = true;
    const bonus = 5 + s.wave;
    s.cash += bonus;
    s.score += s.wave * 25;
    sound.sting("clear", "build");
    banner("Sorted", `Wave ${s.wave} cleared · +$${bonus}`);
    hud();
  } else if (s.kills !== killsBefore) hud();
}

function scorch(px, py) {
  const b = bg.getContext("2d");
  for (let i = 0; i < 6; i++) {
    b.fillStyle = Math.random() < 0.5 ? "rgba(40,30,20,0.2)" : "rgba(20,20,20,0.15)";
    b.fillRect(Math.round(px + rand(-5, 5)), Math.round(py + rand(-3, 3)), 1 + (Math.random() < 0.4), 1);
  }
}

function smoke(dt) {
  for (const t of s.towers.values()) {
    if (t.type !== "snag" || !smokeCount(t, dt, tuning.grillPuffsPerSec)) continue;
    const [x, y] = scr(t.x, t.y);
    s.parts.push({ x: x + rand(-3, 3), y: y + 8 - S.TOWER_ART.snag.height, vx: rand(-3, 3), vy: -10, g: -3, life: 1.2, max: 1.2, col: "#94b0c2", size: 1, drag: 0.5 });
  }
  for (const sh of s.shots) {
    if (sh.kind !== "snag") continue;
    const count = smokeCount(sh, dt, tuning.trailPuffsPerSec);
    if (!count) continue;
    const pose = shotPose(sh, 1, T), [x, y] = scr(pose.x, pose.y);
    for (let i = 0; i < count; i++) s.parts.push({ x, y: y - pose.liftPx, vx: rand(-5, 5), vy: -8, g: -4, life: 0.5, max: 0.5, col: "#94b0c2", size: 1, drag: 1 });
  }
}

function updateFx(dt) {
  if (impacts) smoke(dt);
  for (const p of s.parts) {
    p.life -= dt;
    p.vy += p.g * dt;
    if (p.drag) { p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  s.parts = s.parts.filter((p) => p.life > 0);
  for (const f of s.floats) { f.life -= dt; if (impacts) f.y -= 18 * dt; }
  s.floats = s.floats.filter((f) => f.life > 0);
  for (const b of s.bolts) b.life -= dt;
  s.bolts = s.bolts.filter((b) => b.life > 0);
  const ringBlend = impacts ? 1 - Math.exp(-tuning.ringEasePerSec * dt) : 1;
  for (const r of s.rings) { r.life -= dt; r.r += (r.max - r.r) * ringBlend; }
  s.rings = s.rings.filter((r) => r.life > 0);
  s.lidPop = Math.max(0, s.lidPop - dt * 2.5);
  s.hurt = Math.max(0, (s.hurt || 0) - dt);
  shake = Math.max(0, shake - dt * tuning.shakeDecayPxPerSec);
  // Time of day drifts with the waves: arvo, golden hour, dusk, night, dawn.
  const goal = (s.wave % 8) / 8;
  let diff = goal - (tod % 1);
  if (diff < 0) diff += 1;
  tod = (tod + Math.min(diff, dt * 0.05)) % 1;
}

// Render ---------------------------------------------------------------------------

const glow = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const x = c.getContext("2d"), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = gr;
  x.fillRect(0, 0, 32, 32);
  return c;
})();
const tinted = {};
function glowOf(col) {
  if (tinted[col]) return tinted[col];
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const x = c.getContext("2d");
  x.drawImage(glow, 0, 0);
  x.globalCompositeOperation = "source-in";
  x.fillStyle = col;
  x.fillRect(0, 0, 32, 32);
  return (tinted[col] = c);
}
function light(x, y, r, col, a = 1) {
  g.globalAlpha = a;
  g.drawImage(glowOf(col), x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 1;
}

function circleDots(cx, cy, r, col, t, guide = false) {
  const n = Math.max(16, Math.floor(r * (guide ? tuning.rangeDotsPerPx : 1.5)));
  g.fillStyle = col;
  for (let i = 0; i < n; i++) {
    if ((i + Math.floor(t * 8)) % 3 === 0) continue;
    const a = (i / n) * TAU;
    const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
    if (guide) {
      // A dark edge keeps the preview legible over sand as well as grass.
      g.fillStyle = "#1a1c2c";
      g.fillRect(x, y + 1, 1, 1);
      g.fillStyle = col;
    }
    g.fillRect(x, y, 1, 1);
  }
}

function shadow(x, y, w) {
  g.fillStyle = "rgba(0,0,0,0.28)";
  g.fillRect(Math.round(x - w / 2), Math.round(y), w, 2);
  g.fillRect(Math.round(x - w / 2 + 1), Math.round(y - 1), w - 2, 1);
}

function lightingTint() {
  // 0 arvo .. 0.35 golden .. 0.5 dusk .. 0.6-0.85 night .. 1 dawn.
  const k = tod;
  const night = clamp(1 - Math.abs(k - 0.72) / 0.22, 0, 1);
  const gold = clamp(1 - Math.abs(k - 0.42) / 0.16, 0, 1);
  return { night, gold };
}

function render(now) {
  g.globalCompositeOperation = "source-over";
  g.drawImage(bg, 0, 0);
  if (!s) { present(); return; }
  if (!impacts) now = 0; // static range dashes, idle animation and lights
  const alpha = tuning.smoothMotionEnabled && (mode === "play" || mode === "paused") ? acc / STEP : 1;

  // Selection / hover.
  // The highlighted tile must be the one the keyboard shortcuts will act on.
  const focus = preview ? sel : hover || sel;
  if (focus && mode === "play") {
    const [px, py] = scr(focus.x, focus.y);
    const t = s.towers.get(key(focus.x, focus.y));
    const ok = tileAt(focus.x, focus.y) === 0;
    g.fillStyle = t || ok ? "rgba(255,255,255,0.18)" : "rgba(228,59,68,0.25)";
    g.fillRect(px, py, T, T);
    g.fillStyle = "#f4f4f4";
    for (const [cx, cy] of [[0, 0], [T - 3, 0], [0, T - 1], [T - 3, T - 1]]) g.fillRect(px + cx, py + cy, 3, 1);
    for (const [cx, cy] of [[0, 0], [T - 1, 0], [0, T - 3], [T - 1, T - 3]]) g.fillRect(px + cx, py + cy, 1, 3);
    if (t) circleDots(px + T / 2, py + T / 2, TOWERS[t.type].range[t.lvl] * T, "#f4f4f4", now, true);
    if (preview) circleDots(px + T / 2, py + T / 2, preview.rangeTiles * T, tuning.previewColorHex, now, true);
  }

  // Depth-sorted sprites.
  const items = [];
  for (const t of s.towers.values()) items.push({ y: scr(t.x, t.y)[1], t });
  for (const e of s.enemies) if (e.d > -0.2 && e.hp > 0) {
    const [px, py] = scr(blend(e.prevX, e.x, alpha), blend(e.prevY, e.y, alpha));
    items.push({ y: py + (PESTS[e.type].fly ? 6 : 0), px, py, e });
  }
  items.push({ y: scr(ESKY_AT[0], ESKY_AT[1])[1] + 2, esky: true });
  items.sort((a, b) => a.y - b.y);

  for (const it of items) {
    if (it.t) drawTower(it.t, now);
    else if (it.e) drawPest(it.e, it.px, it.py);
    else drawEsky(now);
  }

  // Project the ground point first: height is vertical on both phone axes.
  for (const sh of s.shots) {
    const pose = shotPose(sh, alpha, T), [px, py] = scr(pose.x, pose.y);
    if (sh.kind === "thong") {
      const fr = S.THONG_FRAMES[Math.floor((sh.spin % 1) * S.THONG_FRAMES.length)];
      g.drawImage(fr, Math.round(px - fr.width / 2), Math.round(py - pose.liftPx - fr.height / 2));
    } else {
      shadow(px, py, 4);
      g.drawImage(S.SNAG, Math.round(px - 3), Math.round(py - pose.liftPx - 1));
    }
  }

  // Particles.
  for (const p of s.parts) {
    if (p.sprite) { g.drawImage(p.sprite, Math.round(p.x - 2), Math.round(p.y - 3)); continue; }
    g.globalAlpha = clamp(p.life / p.max * 1.5, 0, 1);
    g.fillStyle = p.col;
    g.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  }
  g.globalAlpha = 1;
  for (const r of s.rings) {
    g.globalAlpha = clamp(r.life * 4, 0, 1);
    circleDots(r.x, r.y, r.r, r.col, 0);
  }
  g.globalAlpha = 1;

  // Lighting: tint the scene, then add glows on top.
  const { night, gold } = lightingTint();
  if (night > 0 || gold > 0) {
    g.globalCompositeOperation = "multiply";
    g.fillStyle = `rgb(${255 - night * 150 - gold * 10},${255 - night * 135 - gold * 60},${255 - night * 60 - gold * 110})`;
    g.fillRect(0, 0, bw, bh);
  }
  g.globalCompositeOperation = "lighter";
  for (const t of s.towers.values()) {
    if (t.type !== "zap") continue;
    const [px, py] = scr(t.x, t.y);
    light(px, py - 8, 14 + night * 10 + Math.sin(now * 9 + t.x) * 1.5, "#3b5dc9", 0.5 + night * 0.4);
  }
  if (night > 0.05) {
    // Fairy lights strung along the fence come on after dark.
    const [x0, y0] = scr(0, 0), [x1, y1] = scr(COLS, ROWS);
    const cols = ["#e43b44", "#ffcd75", "#38b764", "#41a6f6"];
    const mw = Math.abs(x1 - x0), mh = Math.abs(y1 - y0), mx = Math.min(x0, x1), my = Math.min(y0, y1);
    for (let i = 0; i * 10 < mw; i++) {
      const tw = 0.5 + 0.5 * Math.sin(now * 3 + i * 1.7);
      light(mx + i * 10 + 4, my - 3, 5, cols[i % 4], night * tw);
      light(mx + i * 10 + 4, my + mh + 2, 5, cols[(i + 2) % 4], night * (1 - tw));
    }
    const [ex, ey] = scr(ESKY_AT[0], ESKY_AT[1]);
    light(ex, ey - 4, 26, "#ffcd75", night * 0.35);
  }
  if (impacts) for (const b of s.bolts) {
    for (let i = 1; i < b.pts.length; i++) light(b.pts[i][0], b.pts[i][1], 10, "#73eff7", 0.8);
  }
  if (impacts) for (const r of s.rings) if (r.col === "#ffcd75") light(r.x, r.y, 24, "#ef7d57", r.life * 2);
  g.globalCompositeOperation = "source-over";
  for (const b of s.bolts) drawBolt(b);

  // Floating numbers.
  for (const f of s.floats) {
    S.text(g, f.txt, f.x, f.y, f.col);
  }
  if (impacts && s.hurt > 0) {
    g.fillStyle = `rgba(228,59,68,${s.hurt * 0.5})`;
    g.fillRect(0, 0, bw, 3); g.fillRect(0, bh - 3, bw, 3); g.fillRect(0, 0, 3, bh); g.fillRect(bw - 3, 0, 3, bh);
  }
  present();
}

function present() {
  if (impacts && shake > 0) [shakeX, shakeY] = shakeOffset(shake, fxSec);
  else shakeX = shakeY = 0;
  ctx.drawImage(buf, shakeX * scale, shakeY * scale, bw * scale, bh * scale);
}

function drawBolt(b) {
  for (let i = 1; i < b.pts.length; i++) {
    const [ax, ay] = b.pts[i - 1], [bx, by] = b.pts[i];
    const n = Math.max(2, Math.floor(Math.hypot(bx - ax, by - ay) / 4));
    let px = ax, py = ay;
    for (let j = 1; j <= n; j++) {
      const u = j / n, jit = !impacts || j === n ? 0 : tuning.boltJitterPx;
      const phase = (fxSec * tuning.boltJitterHz + u) * TAU + j;
      const x = ax + (bx - ax) * u + Math.sin(phase) * jit, y = ay + (by - ay) * u + Math.cos(phase) * jit;
      line(px, py, x, y, "#3b5dc9", 1);
      line(px, py, x, y, impacts && b.life > tuning.boltLifeSec - tuning.boltBrightSec ? "#f4f4f4" : "#73eff7", 0);
      px = x; py = y;
    }
  }
}

// Bresenham, so lightning stays crisp pixel art.
function line(x0, y0, x1, y1, col, thick) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  g.fillStyle = col;
  for (let i = 0; i < 200; i++) {
    g.fillRect(x0 - thick, y0 - thick, 1 + thick * 2, 1 + thick * 2);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

function drawTower(t, now) {
  const [px, py] = scr(t.x, t.y);
  const art = S.TOWER_ART[t.type];
  const bounce = impacts && t.drop > 0 ? -Math.round(Math.abs(Math.sin(t.drop * 7)) * t.drop * 10) : 0;
  const x = Math.round(px - art.width / 2), y = Math.round(py + 7 - art.height) + bounce + (impacts && t.recoil > 0.5 ? 1 : 0);
  // Paver base, upgraded to sandstone then brick.
  g.fillStyle = ["#94b0c2", "#ffcd75", "#b13e53"][t.lvl];
  g.fillRect(Math.round(px - 7), Math.round(py + 3), 14, 4);
  g.fillStyle = "rgba(0,0,0,0.3)";
  g.fillRect(Math.round(px - 7), Math.round(py + 6), 14, 1);
  shadow(px, py + 4, art.width - 2);
  if (t.aim < 0) { g.save(); g.translate(x * 2 + art.width, 0); g.scale(-1, 1); g.drawImage(art, x, y); g.restore(); }
  else g.drawImage(art, x, y);
  // Level pips.
  for (let i = 0; i <= t.lvl; i++) { g.fillStyle = "#1a1c2c"; g.fillRect(Math.round(px - 5 + i * 4), Math.round(py + 4), 3, 2); g.fillStyle = "#ffcd75"; g.fillRect(Math.round(px - 4 + i * 4), Math.round(py + 4), 1, 1); }
  if (impacts && t.type === "zap" && Math.sin(now * TAU * tuning.zapSparkHz + t.x * 9) > 0.7) { g.fillStyle = "#f4f4f4"; g.fillRect(x + 3 + Math.floor(now * 30) % 4, y + 5, 1, 1); }
}

function drawPest(e, px, py) {
  const p = PESTS[e.type], spr = S.PESTS[e.type];
  const frame = impacts ? Math.floor(e.t * (p.fly ? 14 : 5)) % 2 : 0;
  const set = impacts && e.flashUntilSec > fxSec ? (e.face > 0 ? spr.flash : spr.flashL) : (e.face > 0 ? spr.r : spr.l);
  const hop = impacts && e.type === "toad" ? Math.round(Math.abs(Math.sin(e.t * 5)) * 3) : 0;
  const lift = p.fly ? 9 + (impacts ? Math.round(Math.sin(e.t * 6 + e.wob)) : 0) : 0;
  shadow(px, py + 3, Math.max(4, spr.w - 4));
  const x = Math.round(px - spr.w / 2), y = Math.round(py + 4 - spr.h - lift - hop);
  g.drawImage(set[frame], x, y);
  if (e.slow < 1) { g.fillStyle = "rgba(200,240,255,0.8)"; g.fillRect(x + ((e.t * 20) | 0) % spr.w, y - 1, 1, 1); }
  if (e.hp < e.max) {
    const w = Math.max(6, spr.w), f = Math.max(0, e.hp / e.max);
    g.fillStyle = "#1a1c2c";
    g.fillRect(Math.round(px - w / 2) - 1, y - 4, w + 2, 3);
    g.fillStyle = f > 0.5 ? "#38b764" : f > 0.25 ? "#ffcd75" : "#e43b44";
    g.fillRect(Math.round(px - w / 2), y - 3, Math.ceil(w * f), 1);
  }
}

function drawEsky(now) {
  const [px, py] = scr(ESKY_AT[0], ESKY_AT[1]);
  const x = Math.round(px - S.ESKY.width / 2), y = Math.round(py + 6 - S.ESKY.height);
  shadow(px, py + 5, S.ESKY.width);
  g.drawImage(S.ESKY, x, y);
  const pop = impacts && s.lidPop > 0 ? Math.round(Math.sin(s.lidPop * Math.PI) * 6) : 0;
  g.drawImage(S.ESKY_LID, x, y - pop);
  // Condensation sparkle.
  if (Math.sin(now * 2) > 0.95) { g.fillStyle = "#f4f4f4"; g.fillRect(x + 3, y + 6, 1, 1); }
}

// UI -------------------------------------------------------------------------------

function setMode(m) {
  mode = m;
  last = performance.now();
  document.body.dataset.state = m;
  if (m === "menu" || m === "over") progress.menu();
  if (m === "menu") sound.setSong("menu");
  waveInput.reset();
  if (m !== "play") { drag = hover = sel = null; sheet(); }
  if (s && s.queue.length) hudWave();
}

function hud() {
  if (!s) return;
  $("lives").textContent = s.lives;
  $("cash").textContent = s.cash;
  $("score").textContent = s.score.toLocaleString();
  hudWave();
  if (sel) refreshSheet();
}

let shownGate, shownLabel;
function hudWave() {
  const wave = s.wave ? "Wave " + s.wave : "Ready";
  if ($("wave").textContent !== wave) $("wave").textContent = wave;
  const b = $("send"), gate = waveInput.state(s);
  if (gate !== shownGate) {
    b.dataset.gate = shownGate = gate;
    b.disabled = gate === "locked" || gate === "queued";
  }
  const seconds = Math.ceil(s.countdown);
  const label = gate === "queued" ? "Wave queued" : gate === "open" ? "Queue next wave" :
    gate === "locked" ? `Incoming… <small>${s.queue.length} to spawn</small>` : s.wave === 0 ? "Let 'em come <small>Space</small>" :
    `Next wave <small>${seconds}s · +$${seconds}</small>`;
  if (label !== shownLabel) b.innerHTML = shownLabel = label;
}

let bannerTimer = 0;
function banner(title, sub) {
  const el = $("banner");
  el.innerHTML = `<b>${title}</b><span>${sub}</span>`;
  el.classList.remove("show");
  void el.offsetWidth;
  el.classList.add("show");
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove("show"), tuning.bannerSec * 1000);
}

function deny(what) {
  const btn = what === "up" ? document.querySelector('#sheet [data-act="up"]') : document.querySelector(`#sheet [data-type="${what}"]`);
  if (!impacts) { if (btn) previewRange(btn); return; }
  btn?.classList.remove("nope");
  void btn?.offsetWidth;
  btn?.classList.add("nope");
  const c = $("cash").parentElement;
  c.classList.remove("nope");
  void c.offsetWidth;
  c.classList.add("nope");
}

addEventListener("animationend", (e) => e.target.classList?.remove("nope"));

const ICONS = Object.fromEntries(ORDER.map((t) => [t, S.icon(S.TOWER_ART[t], 4)]));
$("i-lives").src = S.icon(S.TINNY, 4);
$("i-cash").src = S.icon(S.COIN, 4);

function sheet() {
  preview = null;
  const el = $("sheet");
  if (!sel || mode !== "play") { el.hidden = true; return; }
  const t = s.towers.get(key(sel.x, sel.y));
  if (t) {
    const def = TOWERS[t.type], L = t.lvl, n = L < 2 ? L + 1 : L;
    const stat = (k, f = (v) => v) => (def[k] ? `${f(def[k][L])}${L < 2 ? ` → ${f(def[k][n])}` : ""}` : "");
    const extra = t.type === "spray" ? `Slow ${stat("slow", (v) => Math.round(v * 100) + "%")}` : t.type === "zap" ? `Chain ${stat("chain")}` : t.type === "snag" ? `Splash ${stat("splash")}` : `Rate ${stat("rate")}/s`;
    el.innerHTML = `<div class="info"><img src="${ICONS[t.type]}" alt=""><div><b>${def.name}</b> <small>Lv ${L + 1}</small><br><small>Dmg ${stat("dmg")} · Range ${stat("range")} · ${extra}</small></div></div>
      <div class="acts">${L < 2 ? `<button data-act="up" type="button">Upgrade <b>$${def.cost[L + 1]}</b> <kbd>U</kbd></button>` : `<button type="button" disabled>Maxed out</button>`}
      <button data-act="sell" type="button">Sell <b>+$${refund(t)}</b> <kbd>S</kbd></button></div>`;
  } else if (tileAt(sel.x, sel.y) === 0) {
    el.innerHTML = `<div class="opts">${ORDER.map((k, i) => {
      const d = TOWERS[k];
      return `<button data-type="${k}" type="button"><img src="${ICONS[k]}" alt=""><b>${d.name}</b><span>$${d.cost[0]}</span><small>${d.blurb}</small><kbd>${i + 1}</kbd></button>`;
    }).join("")}</div>`;
  } else { el.hidden = true; return; }
  if (!s.wave) $("banner").classList.remove("show");
  if (tuning.previewEnabled && (!t || t.lvl < 2)) {
    const plan = document.createElement("div");
    plan.id = "plan";
    plan.textContent = rangeHint();
    el.append(plan);
  }
  el.hidden = false;
  refreshSheet();
  placeSheet();
}

function refreshSheet() {
  const el = $("sheet");
  if (el.hidden || !s || !sel) return;
  for (const b of el.querySelectorAll("[data-type]")) b.classList.toggle("poor", s.cash < TOWERS[b.dataset.type].cost[0]);
  const t = s.towers.get(key(sel.x, sel.y)), up = el.querySelector('[data-act="up"]');
  if (t && up) up.classList.toggle("poor", s.cash < TOWERS[t.type].cost[t.lvl + 1]);
  if (preview) {
    const short = preview.cost - s.cash;
    $("plan").textContent = `Range ${preview.rangeTiles} tiles` + (short > 0 ? ` · Need $${short} more` : "");
  }
}

// A press previews immediately. Only a native button click spends money.
const rangeHint = () => matchMedia("(pointer: coarse)").matches ? "Hold for range" : "Hover for range";
function previewRange(button) {
  const plan = $("plan");
  if (!plan || mode !== "play" || !sel || preview?.button === button) return;
  preview?.button.classList.remove("preview");
  preview = null;
  if (!button) {
    plan.textContent = rangeHint();
    return;
  }
  const t = s.towers.get(key(sel.x, sel.y));
  const def = TOWERS[button.dataset.type || t.type], level = t ? t.lvl + 1 : 0;
  preview = { button, rangeTiles: def.range[level], cost: def.cost[level] };
  button.classList.add("preview");
  refreshSheet();
}

const options = $("sheet");
const option = (e) => e.target.closest('button[data-type], button[data-act="up"]');
options.addEventListener("pointerover", (e) => { if (e.pointerType === "mouse") previewRange(option(e)); });
options.addEventListener("pointerdown", (e) => previewRange(option(e)));
options.addEventListener("pointerout", (e) => { if (!option(e)?.contains(e.relatedTarget)) previewRange(null); });
options.addEventListener("pointercancel", () => previewRange(null));
// A sideways slide off a card cancels the purchase. Don't let the browser
// interpret it as a fling and consume the next tap to stop that fling.
options.addEventListener("touchmove", (e) => {
  if (!preview || !e.cancelable || e.touches.length !== 1) return;
  const { clientX, clientY } = e.touches[0];
  const r = preview.button.getBoundingClientRect();
  if (clientY >= r.top && clientY <= r.bottom && (clientX < r.left || clientX > r.right)) e.preventDefault();
}, { passive: false });
options.addEventListener("focusin", (e) => { if (e.target.matches(":focus-visible")) previewRange(option(e)); });
options.addEventListener("focusout", () => previewRange(null));

// Dock the sheet on the side of the screen away from the selected tile.
function placeSheet() {
  const el = $("sheet");
  if (!sel || el.hidden) return;
  const [px, py] = scr(sel.x + 0.5, sel.y + 0.5);
  const k = scale / dpr, cx = px * k, cy = py * k;
  el.className = document.body.classList.contains("compact") ? (cx > innerWidth / 2 ? "left" : "right") : (cy > innerHeight / 2 ? "top" : "bottom");
}

options.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || !sel || mode !== "play") return;
  // A finger can slide off to cancel even under implicit pointer capture.
  if (e.detail && !b.contains(document.elementFromPoint(e.clientX, e.clientY))) return;
  const t = s.towers.get(key(sel.x, sel.y));
  if (b.dataset.type) build(b.dataset.type, sel.x, sel.y);
  else if (b.dataset.act === "up" && t) upgrade(t);
  else if (b.dataset.act === "sell" && t) sell(t);
});

function tileFromEvent(e, previous) {
  const k = dpr / scale;
  const a = (e.clientX * k - ox - shakeX) / T, b = (e.clientY * k - oy - shakeY) / T;
  const x = land ? b : a, y = land ? a : b;
  if (e.pointerType !== "mouse") return lawnCell(x, y, tileAt, previous);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x: Math.floor(x), y: Math.floor(y) } : null;
}

const sameCell = (a, b) => a?.x === b?.x && a?.y === b?.y;
function moveDrag(e) {
  if (drag?.id !== e.pointerId) return;
  const at = tileFromEvent(e, drag.at);
  if (sameCell(at, drag.at)) return;
  sel = drag.at = at;
  sheet();
}
function cancelDrag(e) {
  if (!drag || (e && drag.id !== e.pointerId)) return;
  sel = drag.before;
  drag = null;
  sheet();
}
canvas.addEventListener("pointerdown", (e) => {
  if (mode !== "play" || !e.isPrimary || e.button !== 0 || drag) return;
  e.preventDefault();
  hover = null;
  const at = tileFromEvent(e);
  if (e.pointerType !== "mouse" && tuning.placementEnabled) {
    drag = { id: e.pointerId, before: sel, at };
    canvas.setPointerCapture(e.pointerId);
  }
  sel = at && !sameCell(sel, at) && tileAt(at.x, at.y) === 0 ? at : null;
  if (sel) sound.play("click");
  sheet();
});
canvas.addEventListener("pointermove", (e) => {
  if (mode !== "play") return;
  if (drag) moveDrag(e);
  else hover = e.pointerType === "mouse" ? tileFromEvent(e) : null;
});
canvas.addEventListener("pointerup", (e) => {
  if (drag?.id !== e.pointerId) return;
  moveDrag(e);
  drag = null;
});
canvas.addEventListener("pointercancel", cancelDrag);
canvas.addEventListener("lostpointercapture", cancelDrag);
canvas.addEventListener("pointerleave", () => { hover = null; });

// Safari can ignore viewport restrictions. Only the pointer-driven yard
// cancels touch boundaries: buttons still need their native click, panels scroll.
const blockPinch = (e) => { if (e.cancelable && e.touches.length > 1) e.preventDefault(); };
for (const type of ["gesturestart", "gesturechange", "gestureend"]) {
  addEventListener(type, (e) => e.preventDefault(), { passive: false });
}
canvas.addEventListener("touchstart", blockPinch, { passive: false });
addEventListener("touchmove", blockPinch, { passive: false });
let lastTapSec = -Infinity;
canvas.addEventListener("touchend", (e) => {
  const nowSec = performance.now() / 1000;
  if (e.cancelable && nowSec - lastTapSec < tuning.doubleTapSec) e.preventDefault();
  lastTapSec = nowSec;
}, { passive: false });

const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
let userReduced = storage.get("esky.reduceMotion") === "1";
function syncMotion() {
  impacts = impactsAllowed(motionQuery.matches, userReduced);
  document.body.dataset.motion = impacts ? "full" : "reduced";
  for (const button of document.querySelectorAll(".motion")) {
    button.disabled = motionQuery.matches || !tuning.impactsEnabled;
    button.setAttribute("aria-pressed", String(!impacts));
    button.textContent = "Reduce motion: " + (motionQuery.matches ? "System" : impacts ? "Off" : "On");
  }
  if (!impacts) {
    shake = shakeX = shakeY = 0;
    for (const el of document.querySelectorAll(".nope")) el.classList.remove("nope");
    if (s) {
      s.parts.length = s.rings.length = 0;
      s.lidPop = s.hurt = 0;
      for (const e of s.enemies) e.flashUntilSec = 0;
    }
  }
}
for (const button of document.querySelectorAll(".motion")) button.onclick = () => {
  userReduced = !userReduced;
  storage.set("esky.reduceMotion", userReduced ? "1" : "0");
  syncMotion();
};
motionQuery.addEventListener("change", syncMotion);
document.body.style.setProperty("--banner-duration", tuning.bannerSec + "s");
document.body.style.setProperty("--denial-duration", tuning.denialSec + "s");
document.body.style.setProperty("--denial-shake", tuning.denialShakePx + "px");
syncMotion();

function setMute(m) {
  if (m !== sound.muted) sound.toggleMute();
  for (const b of document.querySelectorAll(".mute")) b.textContent = sound.muted ? "🔇 Unmute (M)" : "🔊 Mute (M)";
}
for (const b of document.querySelectorAll(".mute")) b.onclick = () => setMute(!sound.muted);
for (const bus of ["music", "sfx"]) {
  for (const el of document.querySelectorAll(`.vol-${bus}`)) {
    el.value = sound.vol[bus];
    el.oninput = () => {
      sound.setVolume(bus, +el.value);
      for (const o of document.querySelectorAll(`.vol-${bus}`)) o.value = el.value;
      if (bus === "sfx") sound.play("coin");
    };
  }
}
setMute(sound.muted);
sound.onState((st) => { $("unmute").hidden = st === "running"; });
$("unmute").onclick = () => sound.start();
$("play").onclick = $("again").onclick = () => newGame();
$("resume").onclick = () => { setMode("play"); sound.setSong(s.queue.length || s.enemies.length ? (s.wave % 5 ? "wave" : "boss") : "build"); };
$("quit").onclick = $("to-menu").onclick = () => { setMode("menu"); showBest(); };
$("pause-btn").onclick = () => pause();
$("send").onclick = requestWave;
$("speed").onclick = () => toggleSpeed();

function pause() {
  if (mode !== "play") return;
  setMode("paused");
  sound.setSong("menu");
}
function showSpeed() {
  $("speed").textContent = s.speed === 1 ? "▶ 1×" : "⏩ 2×";
  $("speed").classList.toggle("on", s.speed > 1);
}
function toggleSpeed() {
  if (mode !== "play") return;
  s.speed = s.speed === 1 ? 2 : 1;
  hudWave();
  showSpeed();
  sound.play("click");
}
function showBest() { $("best").textContent = best.score ? `Best: ${best.score.toLocaleString()} · wave ${best.wave}` : ""; }
showBest();

addEventListener("keydown", (e) => {
  if (e.repeat) { if (e.code === "Space" && mode === "play") e.preventDefault(); return; }
  if (e.code === "Enter" && e.target.matches?.("button, input, a")) return;
  if (e.code === "KeyM") return setMute(!sound.muted);
  if (e.code === "Enter" && (mode === "menu" || mode === "over")) return newGame();
  if (e.code === "Escape" || e.code === "KeyP") {
    if (mode === "play" && sel && e.code === "Escape") { sel = null; return sheet(); }
    if (mode === "play") return pause();
    if (mode === "paused") return $("resume").click();
  }
  if (mode !== "play") return;
  const at = preview ? sel : hover || sel;
  const t = at && s.towers.get(key(at.x, at.y));
  if (e.code === "Space") { e.preventDefault(); requestWave(); }
  else if (e.code === "KeyF") toggleSpeed();
  else if (/^Digit[1-4]$/.test(e.code) && at && !t) build(ORDER[+e.code.slice(5) - 1], at.x, at.y);
  else if (e.code === "KeyU" && t) upgrade(t);
  else if (e.code === "KeyS" && t) sell(t);
});
addEventListener("blur", () => pause());
lifecycle(() => { hover = null; pause(); }, () => { last = performance.now(); acc = 0; });

// Loop -----------------------------------------------------------------------------

let last = performance.now(), acc = 0, fxSec = 0;
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, tuning.maxCatchupSec);
  last = now;
  if (mode !== "paused") fxSec += dt;
  if (s && mode === "play") {
    acc += dt * s.speed;
    while (mode === "play" && acc >= STEP) { update(STEP); acc -= STEP; }
  }
  if (s && mode === "menu") for (const e of s.enemies) {
    if (impacts) { e.t += dt; e.d = (e.d + dt * 0.4) % PATH_LEN; }
    pathAt(e.d, tmp);
    e.x = tmp.x;
    e.y = tmp.y;
    const sdx = land ? tmp.dy : tmp.dx;
    if (Math.abs(sdx) > 0.1) e.face = sdx > 0 ? 1 : -1;
  }
  if (s && mode !== "paused") updateFx(dt);
  render(fxSec);
  requestAnimationFrame(frame);
}

layout();
// A demo yard behind the menu so it isn't a blank screen.
s = { wave: 0, enemies: [], towers: new Map(), shots: [], bolts: [], parts: [], floats: [], rings: [], queue: [], lidPop: 0 };
for (const [type, x, y, lvl] of [["thong", 3, 3, 0], ["zap", 5, 6, 1], ["snag", 0, 7, 2], ["spray", 6, 9, 0]]) s.towers.set(key(x, y), { type, lvl, x: x + 0.5, y: y + 0.5, tx: x, ty: y, cd: 0, recoil: 0, drop: 0, aim: 1 });
for (let i = 0; i < 9; i++) spawnDemo(["fly", "mozzie", "toad", "magpie"][i % 4], i * 3.6 + 1);
function spawnDemo(type, d) {
  s.enemies.push({ type, hp: 1, max: 1, d, speed: 0, slow: 1, slowT: 0, t: Math.random() * 9, x: 0, y: 0, face: 1, wob: 0 });
}
requestAnimationFrame(frame);
progress.mount({
  hosts: [$("play"), $("to-menu")], boards: { "score-v1": "Yard score" },
  describe: d => `${d.score} points · wave ${d.wave}`,
  apply(d) {
    best = d;
    showBest();
    $("res-best").textContent = $("best").textContent;
  },
});
