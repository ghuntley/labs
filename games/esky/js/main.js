import { Sound } from "./audio.js";
import { createProgress, lifecycle } from "../../progress.js";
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
const STEP = 1 / 60;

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

let mode = "menu", s = null, sel = null, hover = null;
const progress = createProgress("esky");
let best = progress.data;
let land = false, scale = 1, dpr = 1, bw = 0, bh = 0, ox = 0, oy = 0;
let shake = 0, flash = 0, tod = 0;
const tmp = { x: 0, y: 0, dx: 0, dy: 0 };

// Layout --------------------------------------------------------------------------

const probe = document.createElement("div");
probe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
document.body.append(probe);

// Map tile coords to buffer pixels; landscape draws the yard transposed.
const scr = (x, y) => (land ? [ox + y * T, oy + x * T] : [ox + x * T, oy + y * T]);

function layout() {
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
  s = { wave: 0, lives: 20, cash: 100, score: 0, kills: 0, enemies: [], towers: new Map(), shots: [], bolts: [], parts: [], floats: [], rings: [], queue: [], clock: 0, countdown: -1, cleared: true, speed: 1, lidPop: 0 };
  sel = null;
  layout();
  setMode("play");
  sound.setSong("build");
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
  s.enemies.push({ type, hp, max: hp, d: -Math.random() * 0.3, speed: p.speed * rand(0.95, 1.05), slow: 1, slowT: 0, flash: 0, t: Math.random() * 10, x: 0, y: 0, face: 1, wob: rand(0, TAU), bounty: Math.round(p.bounty * (1 + 0.04 * (wave - 1))) });
  if (type === "dropbear") { sound.play("roar"); shake = Math.max(shake, 4); }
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
  shake = Math.max(shake, 1.5);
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
      damage(e, def.dmg[L], true);
    }
    if (!hit) { t.cd = 0.1; return; }
    t.cd = 1 / def.rate[L];
    t.recoil = 1;
    sound.play("spray");
    const [px, py] = scr(t.x, t.y);
    s.rings.push({ x: px, y: py - 6, r: 2, max: r * T, life: 0.35, col: "#f4f4f4" });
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
  t.aim = e.x < t.x ? -1 : 1;
  if (t.type === "thong") {
    s.shots.push({ kind: "thong", x: t.x, y: t.y - 0.3, e, dmg: def.dmg[L], spin: 0 });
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
    const pts = [scr(t.x, t.y - 0.55)];
    for (const h of hits) {
      pts.push(enemyPx(h));
      damage(h, def.dmg[L] * (PESTS[h.type].fly ? 2 : 1));
    }
    s.bolts.push({ pts, life: 0.14 });
    flash = Math.max(flash, 0.12);
    sound.play("zap");
  } else if (t.type === "snag") {
    // Lead the target: aim where it'll be when the snag lands.
    const dur = 0.7;
    pathAt(e.d + e.speed * e.slow * dur, tmp);
    s.shots.push({ kind: "snag", sx: t.x, sy: t.y - 0.4, tx: tmp.x, ty: tmp.y, t: 0, dur, dmg: def.dmg[L], splash: def.splash[L] });
    sound.play("lob");
  }
}

// Damage and death -----------------------------------------------------------------

function enemyPx(e) {
  const [px, py] = scr(e.x, e.y);
  return [px, py - (PESTS[e.type].fly ? 9 : 3)];
}

function damage(e, dmg, quiet) {
  if (e.hp <= 0) return;
  e.hp -= dmg;
  e.flash = 0.07;
  if (e.hp > 0) return;
  const p = PESTS[e.type];
  s.cash += e.bounty;
  s.score += e.bounty * 10;
  s.kills++;
  const [px, py] = enemyPx(e);
  burst(px, py, p.col, e.type === "dropbear" ? 50 : 14, e.type === "dropbear" ? 70 : 40);
  float(px, py - 6, "+$" + e.bounty, "#ffcd75");
  s.rings.push({ x: px, y: py, r: 1, max: e.type === "dropbear" ? 24 : 7, life: 0.25, col: "#f4f4f4" });
  sound.play(p.sfx);
  sound.play("coin");
  if (e.type === "dropbear") { shake = 8; flash = 0.3; }
  if (!quiet) hud();
}

function leak(e) {
  const p = PESTS[e.type];
  e.hp = 0;
  s.lives = Math.max(0, s.lives - p.lives);
  s.lidPop = 1;
  shake = Math.max(shake, 5);
  s.hurt = 0.4;
  sound.play("leak");
  const [px, py] = scr(ESKY_AT[0], ESKY_AT[1]);
  for (let i = 0; i < p.lives; i++) s.parts.push({ x: px, y: py - 10, vx: rand(-40, 40), vy: rand(-110, -70), g: 260, life: 1.1, max: 1.1, sprite: S.TINNY });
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

function burst(x, y, cols, n, v, up = 0) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), sp = rand(v * 0.3, v);
    s.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + up, g: 120, life: rand(0.3, 0.7), max: 0.7, col: cols[i % cols.length], size: Math.random() < 0.3 ? 2 : 1, drag: 2 });
  }
}
function float(x, y, txt, col) { s.floats.push({ x, y, txt, col, life: 0.9 }); }

// Update ---------------------------------------------------------------------------

function update(dt) {
  s.clock += dt;
  while (s.queue.length && s.queue[0].at <= s.clock) { const q = s.queue.shift(); spawn(q.type, q.wave); }
  if (!s.queue.length && s.wave > 0 && s.countdown < 0) s.countdown = s.wave < 4 ? 20 : 14;
  if (s.countdown > 0) {
    const before = Math.ceil(s.countdown);
    s.countdown -= dt;
    if (Math.ceil(s.countdown) !== before) hudWave();
    if (s.countdown <= 0) sendWave();
  }

  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    e.t += dt;
    e.flash = Math.max(0, e.flash - dt);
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
    e.x = wx;
    e.y = wy;
  }
  if (s.enemies.some((e) => e.hp <= 0)) s.enemies = s.enemies.filter((e) => e.hp > 0);
  if (mode !== "play") return;

  for (const t of s.towers.values()) fire(t, dt);

  for (const sh of s.shots) {
    if (sh.kind === "thong") {
      const tx = sh.e.x, ty = sh.e.y - (PESTS[sh.e.type].fly ? 0.5 : 0.15);
      const dx = tx - sh.x, dy = ty - sh.y, d = Math.hypot(dx, dy), v = 9 * dt;
      sh.spin += dt * 20;
      if (d <= v) {
        sh.dead = true;
        if (sh.e.hp > 0) { damage(sh.e, sh.dmg); sound.play("slap"); const [px, py] = enemyPx(sh.e); burst(px, py, ["#41a6f6", "#f4f4f4"], 4, 25); }
      } else { sh.x += (dx / d) * v; sh.y += (dy / d) * v; }
    } else {
      sh.t += dt;
      if (sh.t >= sh.dur) {
        sh.dead = true;
        for (const e of s.enemies) if (e.hp > 0 && !PESTS[e.type].fly && (e.x - sh.tx) ** 2 + (e.y - sh.ty) ** 2 <= sh.splash ** 2) damage(e, sh.dmg);
        const [px, py] = scr(sh.tx, sh.ty);
        burst(px, py, ["#ef7d57", "#ffcd75", "#b13e53", "#333c57"], 22, 55, -30);
        for (let i = 0; i < 5; i++) s.parts.push({ x: px + rand(-4, 4), y: py, vx: rand(-6, 6), vy: rand(-20, -10), g: -6, life: 1.2, max: 1.2, col: "#566c86", size: 3, drag: 1 });
        s.rings.push({ x: px, y: py, r: 2, max: sh.splash * T, life: 0.3, col: "#ffcd75" });
        scorch(px, py);
        shake = Math.max(shake, 2.5);
        flash = Math.max(flash, 0.15);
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
  }
}

function scorch(px, py) {
  const b = bg.getContext("2d");
  for (let i = 0; i < 6; i++) {
    b.fillStyle = Math.random() < 0.5 ? "rgba(40,30,20,0.2)" : "rgba(20,20,20,0.15)";
    b.fillRect(Math.round(px + rand(-5, 5)), Math.round(py + rand(-3, 3)), 1 + (Math.random() < 0.4), 1);
  }
}

function updateFx(dt) {
  for (const p of s.parts) {
    p.life -= dt;
    p.vy += p.g * dt;
    if (p.drag) { p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  s.parts = s.parts.filter((p) => p.life > 0);
  for (const f of s.floats) { f.life -= dt; f.y -= 18 * dt; }
  s.floats = s.floats.filter((f) => f.life > 0);
  for (const b of s.bolts) b.life -= dt;
  s.bolts = s.bolts.filter((b) => b.life > 0);
  for (const r of s.rings) { r.life -= dt; r.r += (r.max - r.r) * Math.min(1, dt * 14); }
  s.rings = s.rings.filter((r) => r.life > 0);
  s.lidPop = Math.max(0, s.lidPop - dt * 2.5);
  s.hurt = Math.max(0, (s.hurt || 0) - dt);
  shake = Math.max(0, shake - dt * 20);
  flash = Math.max(0, flash - dt);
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

function circleDots(cx, cy, r, col, t) {
  g.fillStyle = col;
  const n = Math.max(16, Math.floor(r * 1.5));
  for (let i = 0; i < n; i++) {
    if ((i + Math.floor(t * 8)) % 3 === 0) continue;
    const a = (i / n) * TAU;
    g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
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

function render(time) {
  g.globalCompositeOperation = "source-over";
  g.drawImage(bg, 0, 0);
  if (!s) { present(); return; }
  const now = time / 1000;

  // Selection / hover.
  const focus = sel || hover;
  if (focus && mode === "play") {
    const [px, py] = scr(focus.x, focus.y);
    const t = s.towers.get(key(focus.x, focus.y));
    const ok = tileAt(focus.x, focus.y) === 0;
    g.fillStyle = t || ok ? "rgba(255,255,255,0.18)" : "rgba(228,59,68,0.25)";
    g.fillRect(px, py, T, T);
    g.fillStyle = "#f4f4f4";
    for (const [cx, cy] of [[0, 0], [T - 3, 0], [0, T - 1], [T - 3, T - 1]]) g.fillRect(px + cx, py + cy, 3, 1);
    for (const [cx, cy] of [[0, 0], [T - 1, 0], [0, T - 3], [T - 1, T - 3]]) g.fillRect(px + cx, py + cy, 1, 3);
    if (t) circleDots(px + T / 2, py + T / 2, TOWERS[t.type].range[t.lvl] * T, "#f4f4f4", now);
  }

  // Depth-sorted sprites.
  const items = [];
  for (const t of s.towers.values()) items.push({ y: scr(t.x, t.y)[1], t });
  for (const e of s.enemies) if (e.d > -0.2) items.push({ y: scr(e.x, e.y)[1] + (PESTS[e.type].fly ? 6 : 0), e });
  items.push({ y: scr(ESKY_AT[0], ESKY_AT[1])[1] + 2, esky: true });
  items.sort((a, b) => a.y - b.y);

  for (const it of items) {
    if (it.t) drawTower(it.t, now);
    else if (it.e) drawPest(it.e);
    else drawEsky(now);
  }

  // Shots.
  for (const sh of s.shots) {
    if (sh.kind === "thong") {
      const [px, py] = scr(sh.x, sh.y);
      const fr = S.THONG_FRAMES[Math.floor(sh.spin) % 4];
      g.drawImage(fr, Math.round(px - fr.width / 2), Math.round(py - fr.height / 2));
    } else {
      const u = sh.t / sh.dur, x = sh.sx + (sh.tx - sh.sx) * u, y = sh.sy + (sh.ty - sh.sy) * u;
      const [px, py] = scr(x, y), [gx, gy] = scr(sh.sx + (sh.tx - sh.sx) * u, sh.sy + (sh.ty - sh.sy) * u + 0.4);
      shadow(gx, gy, 4);
      const h = Math.sin(u * Math.PI) * 26;
      g.drawImage(S.SNAG, Math.round(px - 3), Math.round(py - h - 1));
      if (Math.random() < 0.5) s.parts.push({ x: px, y: py - h, vx: rand(-5, 5), vy: -8, g: -4, life: 0.5, max: 0.5, col: "#94b0c2", size: 1, drag: 1 });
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
  for (const b of s.bolts) {
    for (let i = 1; i < b.pts.length; i++) light(b.pts[i][0], b.pts[i][1], 10, "#73eff7", 0.8);
  }
  for (const r of s.rings) if (r.col === "#ffcd75") light(r.x, r.y, 24, "#ef7d57", r.life * 2);
  g.globalCompositeOperation = "source-over";
  for (const b of s.bolts) drawBolt(b);

  // Floating numbers.
  for (const f of s.floats) {
    if (f.life < 0.2 && Math.floor(f.life * 40) % 2) continue;
    S.text(g, f.txt, f.x, f.y, f.col);
  }
  if (flash > 0) { g.fillStyle = `rgba(255,255,255,${Math.min(0.25, flash)})`; g.fillRect(0, 0, bw, bh); }
  if (s.hurt > 0) {
    g.fillStyle = `rgba(228,59,68,${s.hurt * 0.5})`;
    g.fillRect(0, 0, bw, 3); g.fillRect(0, bh - 3, bw, 3); g.fillRect(0, 0, 3, bh); g.fillRect(bw - 3, 0, 3, bh);
  }
  present();
}

function present() {
  const sx = shake > 0 ? Math.round(rand(-shake, shake)) : 0, sy = shake > 0 ? Math.round(rand(-shake, shake)) : 0;
  ctx.drawImage(buf, sx * scale, sy * scale, bw * scale, bh * scale);
}

function drawBolt(b) {
  for (let i = 1; i < b.pts.length; i++) {
    const [ax, ay] = b.pts[i - 1], [bx, by] = b.pts[i];
    const n = Math.max(2, Math.floor(Math.hypot(bx - ax, by - ay) / 4));
    let px = ax, py = ay;
    for (let j = 1; j <= n; j++) {
      const u = j / n, jit = j === n ? 0 : 2.5;
      const x = ax + (bx - ax) * u + rand(-jit, jit), y = ay + (by - ay) * u + rand(-jit, jit);
      line(px, py, x, y, "#3b5dc9", 1);
      line(px, py, x, y, b.life > 0.07 ? "#f4f4f4" : "#73eff7", 0);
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
  const bounce = t.drop > 0 ? -Math.round(Math.abs(Math.sin(t.drop * 7)) * t.drop * 10) : 0;
  const x = Math.round(px - art.width / 2), y = Math.round(py + 7 - art.height) + bounce + (t.recoil > 0.5 ? 1 : 0);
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
  if (t.type === "snag" && Math.random() < 0.06) s.parts.push({ x: px + rand(-3, 3), y: y + 1, vx: rand(-3, 3), vy: -10, g: -3, life: 1.2, max: 1.2, col: "#94b0c2", size: 1, drag: 0.5 });
  if (t.type === "zap" && Math.sin(now * 23 + t.x * 9) > 0.7) { g.fillStyle = "#f4f4f4"; g.fillRect(x + 3 + Math.floor(now * 30) % 4, y + 5, 1, 1); }
}

function drawPest(e) {
  const p = PESTS[e.type], spr = S.PESTS[e.type];
  const [px, py] = scr(e.x, e.y);
  const frame = Math.floor(e.t * (p.fly ? 14 : 5)) % 2;
  const set = e.flash > 0 ? (e.face > 0 ? spr.flash : spr.flashL) : (e.face > 0 ? spr.r : spr.l);
  const hop = e.type === "toad" ? Math.round(Math.abs(Math.sin(e.t * 5)) * 3) : 0;
  const lift = p.fly ? 9 + Math.round(Math.sin(e.t * 6 + e.wob)) : 0;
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
  const pop = s.lidPop > 0 ? Math.round(Math.sin(s.lidPop * Math.PI) * 6) : 0;
  g.drawImage(S.ESKY_LID, x, y - pop);
  // Condensation sparkle.
  if (Math.sin(now * 2) > 0.95) { g.fillStyle = "#f4f4f4"; g.fillRect(x + 3, y + 6, 1, 1); }
}

// UI -------------------------------------------------------------------------------

function setMode(m) {
  mode = m;
  document.body.dataset.state = m;
  if (m === "menu" || m === "over") progress.menu();
  if (m === "menu") sound.setSong("menu");
  if (m !== "play") { sel = null; sheet(); }
}

function hud() {
  if (!s) return;
  $("lives").textContent = s.lives;
  $("cash").textContent = s.cash;
  $("score").textContent = s.score.toLocaleString();
  hudWave();
  if (sel) refreshSheet();
}

function hudWave() {
  $("wave").textContent = s.wave ? "Wave " + s.wave : "Ready";
  const b = $("send");
  b.disabled = s.queue.length > 0;
  b.innerHTML = s.wave === 0 ? "Let 'em come <small>Space</small>" : s.queue.length ? "Incoming…" : `Next wave <small>${Math.ceil(s.countdown)}s · +$${Math.ceil(s.countdown)}</small>`;
}

let bannerTimer = 0;
function banner(title, sub) {
  const el = $("banner");
  el.innerHTML = `<b>${title}</b><span>${sub}</span>`;
  el.classList.remove("show");
  void el.offsetWidth;
  el.classList.add("show");
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

function deny(what) {
  const btn = what === "up" ? document.querySelector('#sheet [data-act="up"]') : document.querySelector(`#sheet [data-type="${what}"]`);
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
}

// Dock the sheet on the side of the screen away from the selected tile.
function placeSheet() {
  const el = $("sheet");
  if (!sel || el.hidden) return;
  const [px, py] = scr(sel.x + 0.5, sel.y + 0.5);
  const k = scale / dpr, cx = px * k, cy = py * k;
  el.className = document.body.classList.contains("compact") ? (cx > innerWidth / 2 ? "left" : "right") : (cy > innerHeight / 2 ? "top" : "bottom");
}

$("sheet").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || !sel || mode !== "play") return;
  const t = s.towers.get(key(sel.x, sel.y));
  if (b.dataset.type) build(b.dataset.type, sel.x, sel.y);
  else if (b.dataset.act === "up" && t) upgrade(t);
  else if (b.dataset.act === "sell" && t) sell(t);
});

function tileFromEvent(e) {
  const k = dpr / scale, bx = e.clientX * k, by = e.clientY * k;
  const a = Math.floor((bx - ox) / T), b = Math.floor((by - oy) / T);
  const x = land ? b : a, y = land ? a : b;
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

canvas.addEventListener("pointerdown", (e) => {
  if (mode !== "play") return;
  e.preventDefault();
  const t = tileFromEvent(e);
  if (!t || (sel && sel.x === t.x && sel.y === t.y) || (tileAt(t.x, t.y) !== 0 && !s.towers.has(key(t.x, t.y)))) sel = null;
  else { sel = t; sound.play("click"); }
  sheet();
});
canvas.addEventListener("pointermove", (e) => { hover = e.pointerType === "mouse" ? tileFromEvent(e) : null; });
canvas.addEventListener("pointerleave", () => { hover = null; });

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
$("send").onclick = () => sendWave();
$("speed").onclick = () => toggleSpeed();

function pause() {
  if (mode !== "play") return;
  setMode("paused");
  sound.setSong("menu");
}
function toggleSpeed() {
  if (!s) return;
  s.speed = s.speed === 1 ? 2 : 1;
  $("speed").textContent = s.speed === 1 ? "▶ 1×" : "⏩ 2×";
  $("speed").classList.toggle("on", s.speed > 1);
  sound.play("click");
}
function showBest() { $("best").textContent = best.score ? `Best: ${best.score.toLocaleString()} · wave ${best.wave}` : ""; }
showBest();

addEventListener("keydown", (e) => {
  if (e.code === "KeyM") return setMute(!sound.muted);
  if (e.code === "Enter" && (mode === "menu" || mode === "over")) return newGame();
  if (e.code === "Escape" || e.code === "KeyP") {
    if (mode === "play" && sel && e.code === "Escape") { sel = null; return sheet(); }
    if (mode === "play") return pause();
    if (mode === "paused") return $("resume").click();
  }
  if (mode !== "play") return;
  const at = hover || sel;
  const t = at && s.towers.get(key(at.x, at.y));
  if (e.code === "Space") { e.preventDefault(); sendWave(); }
  else if (e.code === "KeyF") toggleSpeed();
  else if (/^Digit[1-4]$/.test(e.code) && at && !t) build(ORDER[+e.code.slice(5) - 1], at.x, at.y);
  else if (e.code === "KeyU" && t) upgrade(t);
  else if (e.code === "KeyS" && t) sell(t);
});
addEventListener("blur", () => pause());
lifecycle(() => { hover = null; pause(); }, () => { last = performance.now(); acc = 0; });

// Loop -----------------------------------------------------------------------------

let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (s && mode === "play") {
    acc += dt * s.speed;
    while (mode === "play" && acc >= STEP) { update(STEP); acc -= STEP; }
  }
  if (s && mode === "menu") for (const e of s.enemies) { e.t += dt; e.d = (e.d + dt * 0.4) % PATH_LEN; pathAt(e.d, tmp); e.x = tmp.x; e.y = tmp.y; const sdx = land ? tmp.dy : tmp.dx; if (Math.abs(sdx) > 0.1) e.face = sdx > 0 ? 1 : -1; }
  if (s && mode !== "paused") updateFx(dt);
  render(now);
  requestAnimationFrame(frame);
}

layout();
// A demo yard behind the menu so it isn't a blank screen.
s = { wave: 0, enemies: [], towers: new Map(), shots: [], bolts: [], parts: [], floats: [], rings: [], queue: [], lidPop: 0 };
for (const [type, x, y, lvl] of [["thong", 3, 3, 0], ["zap", 5, 6, 1], ["snag", 0, 7, 2], ["spray", 6, 9, 0]]) s.towers.set(key(x, y), { type, lvl, x: x + 0.5, y: y + 0.5, tx: x, ty: y, cd: 0, recoil: 0, drop: 0, aim: 1 });
for (let i = 0; i < 9; i++) spawnDemo(["fly", "mozzie", "toad", "magpie"][i % 4], i * 3.6 + 1);
function spawnDemo(type, d) {
  s.enemies.push({ type, hp: 1, max: 1, d, speed: 0, slow: 1, slowT: 0, flash: 0, t: Math.random() * 9, x: 0, y: 0, face: 1, wob: 0 });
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
