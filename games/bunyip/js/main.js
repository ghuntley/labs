import { Sound } from "./audio.js";
import { createProgress, lifecycle, storage } from "../../progress.js";
import { W, H, WALL, WATER, STAIRS, KINDS, idx, inside, generate, canKeepWalking, traceThrow } from "./world.js";
import { TurnInput, direction, mapGesture } from "./controls.js";
import { stepTo, position } from "./motion.js";
import { tuning } from "./tuning.js";

const $ = (id) => document.getElementById(id);
const canvas = $("game");
const g = canvas.getContext("2d");
const sound = new Sound();
const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

const ITEMS = {
  gold:   { ch: "$", color: "#ffd24a" },
  tea:    { ch: "!", color: "#ff9a4a" },
  damper: { ch: "%", color: "#e8c890" },
  rang:   { ch: "(", color: "#d8a060" },
  scroll: { ch: "?", color: "#c8f0ff" },
  axe:    { ch: "/", color: "#e0e0e0" },
  armour: { ch: "[", color: "#e0e0e0" },
};
const MCOLOR = { dropbear: "#c8b090", snake: "#d8e060", dingo: "#f0a050", hoopsnake: "#90f070", yowie: "#e0e0ff", bunyip: "#60ffd0" };

let mode = "menu";
const progress = createProgress("bunyip");
let { score: best, depth: bestDepth } = progress.data;
let run = null;
const input = new TurnInput();
const padPointers = new Map();
let touch = null;
let T = 0, lastSec = performance.now() / 1000;

// Sample on input as well as draw. A tap between paints shouldn't be dated
// to the previous paint, nor should time on the pause screen count.
function syncClock() {
  const nowSec = performance.now() / 1000;
  const dt = nowSec - lastSec;
  lastSec = nowSec;
  if (mode !== "paused") T += dt;
  return dt;
}

// ---------- run ----------

function newRun() {
  progress.start();
  sound.start();
  sound.play("start");
  run = {
    p: { x: 0, y: 0, px: 0, py: 0, hp: 24, max: 24, atk: 4, def: 0, lvl: 1, xp: 0, gold: 0, tea: 1, rang: 1, kills: 0, face: 1, hurt: -Infinity, bump: null },
    depth: 0, turn: 0, score: 0, log: [], fx: [], pops: [], shakeUntilSec: 0, flashAtSec: -Infinity, throwAim: false, dead: false, won: false,
  };
  descend();
  setMode("play");
}

function descend() {
  clearInput();
  const r = run;
  r.throwAim = false;
  r.p.bump = null;
  r.p.moveAtSec = null;
  r.p.hurt = r.flashAtSec = -Infinity;
  r.shakeUntilSec = 0;
  r.depth++;
  r.level = generate(r.depth);
  const L = r.level;
  r.p.x = r.p.px = L.start.x;
  r.p.y = r.p.py = L.start.y;
  r.seen = new Uint8Array(W * H);
  r.vis = new Uint8Array(W * H);
  r.fx = []; r.pops = [];
  fov();
  sound.depth = r.depth;
  if (r.depth > 1) { sound.sting("down"); log(`You climb down to level ${r.depth}.`); }
  else log("The billabong is quiet. Too quiet.");
  if (r.depth === 8) log("Something vast shifts in the water below...");
  hud();
}

const log = (s) => { run.log.push(s); if (run.log.length > 40) run.log.shift(); hudLog(); };
const pop = (x, y, text, color = "#fff") => run.pops.push({ x, y, text, color, t: T });

// ---------- field of view ----------

function los(x0, y0, x1, y1) {
  const m = run.level.m;
  let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx - dy;
  let x = x0, y = y0;
  for (;;) {
    if (x === x1 && y === y1) return true;
    if (!(x === x0 && y === y0) && m[idx(x, y)] === WALL) return false;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}

function fov() {
  const r = run, p = r.p, R = 8;
  r.vis.fill(0);
  for (let y = Math.max(0, p.y - R); y <= Math.min(H - 1, p.y + R); y++)
    for (let x = Math.max(0, p.x - R); x <= Math.min(W - 1, p.x + R); x++) {
      if (Math.hypot(x - p.x, y - p.y) > R + 0.5) continue;
      if (los(p.x, p.y, x, y)) r.vis[idx(x, y)] = r.seen[idx(x, y)] = 1;
    }
}

const onStairs = () => run.p.x === run.level.stairs.x && run.p.y === run.level.stairs.y;
const monsterAt = (x, y) => run.level.monsters.find((m) => m.hp > 0 && m.x === x && m.y === y);
const walkable = (x, y) => inside(x, y) && run.level.m[idx(x, y)] !== WALL && run.level.m[idx(x, y)] !== WATER;

// ---------- player turns ----------

const playing = () => mode === "play" && run && !run.dead;

function request(action, source) {
  if (!playing()) return;
  syncClock();
  // Aiming and cancelling are free. Answer immediately, even in recovery,
  // so a quick CHUCK + direction cannot turn into a walk (or vice versa).
  if (action.kind === "rang" || (run.throwAim && ["wait", "tea"].includes(action.kind))) {
    input.stop();
    return aimRang();
  }
  perform(input.press(action, T, source));
}

function perform(action) {
  if (!action) return;
  const { kind, dx, dy, repeat } = action;
  if (repeat && !canKeepWalking(run, dx, dy)) return input.stop();
  if (kind === "move") move(dx, dy);
  else if (kind === "wait") endTurn();
  else if (kind === "tea") drink();
  else if (kind === "stairs") takeStairs();
}

function move(dx, dy) {
  const p = run.p, nx = p.x + dx, ny = p.y + dy;
  if (dx) p.face = Math.sign(dx);
  if (run.throwAim) return throwRang(dx, dy);
  const mon = monsterAt(nx, ny);
  if (mon) { input.stop(); return attack(mon); }
  if (!walkable(nx, ny)) {
    input.stop();
    if (inside(nx, ny) && run.level.m[idx(nx, ny)] === WATER) log("That's billabong. Bunyip country. You stay on dry land.");
    p.bump = { dx, dy, t: T };
    sound.play("bump");
    return;
  }
  stepTo(p, nx, ny, T);
  p.bump = null;
  if (onStairs()) input.stop();
  sound.play("step");
  pickup();
  endTurn();
}

function pickup() {
  const p = run.p, items = run.level.items;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.x !== p.x || it.y !== p.y) continue;
    input.stop();
    items.splice(i, 1);
    switch (it.kind) {
      case "gold": { const n = ri(4, 10) + run.depth * 2; p.gold += n; run.score += n; sound.play("gold"); log(`You pocket ${n} gold in nuggets.`); pop(p.x, p.y, `+${n}`, "#ffd24a"); break; }
      case "tea": p.tea++; sound.play("pickup"); log("A billy of tea. Still warm, somehow."); break;
      case "rang": p.rang++; sound.play("pickup"); log("A boomerang. Chuck it and it'll come back."); break;
      case "damper": p.hp = Math.min(p.max, p.hp + 10); sound.play("heal"); log("Damper with golden syrup. +10 HP."); pop(p.x, p.y, "+10", "#7dff9a"); break;
      case "scroll": burst(); break;
      case "axe": p.atk += 2; sound.play("pickup"); log("A bush axe. You hit harder (+2 attack)."); pop(p.x, p.y, "ATK+2", "#fff"); break;
      case "armour": p.def += 1; sound.play("pickup"); log("An Akubra lined with fencing wire (+1 defence)."); pop(p.x, p.y, "DEF+1", "#fff"); break;
    }
  }
}

function burst() {
  sound.play("zap");
  flash("200,240,255", tuning.scrollFlashSec);
  let n = 0;
  for (const m of run.level.monsters) {
    if (m.hp <= 0 || !run.vis[idx(m.x, m.y)]) continue;
    n++;
    m.asleep = false;
    hurtMonster(m, ri(6, 10), "zap");
  }
  log(n ? `You read the bush scroll aloud. A willy-willy tears through ${n} critter${n > 1 ? "s" : ""}!` : "You read the bush scroll. The wind picks up, finds nothing, and wanders off.");
}

function attack(m) {
  const p = run.p;
  p.bump = { dx: Math.sign(m.x - p.x), dy: Math.sign(m.y - p.y), t: T };
  if (m.asleep) { m.asleep = false; log("You poke the sleeping drop bear. It is not a koala."); }
  const crit = Math.random() < 0.12;
  const dmg = Math.max(1, ri(p.atk - 1, p.atk + 2) + (crit ? p.atk : 0));
  sound.play("hit");
  if (crit) pop(m.x, m.y - 0.6, "THONK!", "#fff");
  hurtMonster(m, dmg, "hit");
  endTurn();
}

function hurtMonster(m, dmg, how) {
  m.hp -= dmg;
  if (!reduced && T - m.flash >= tuning.flashSpacingSec) m.flash = T;
  pop(m.x, m.y, `-${dmg}`, how === "zap" ? "#c8f0ff" : "#ffea9a");
  burstFx(m.x, m.y, MCOLOR[m.kind], 8);
  if (m.hp <= 0) {
    const k = KINDS[m.kind];
    run.p.kills++;
    run.p.xp += k.xp;
    run.score += k.xp * 2;
    sound.play("kill");
    burstFx(m.x, m.y, MCOLOR[m.kind], 18);
    log(m.kind === "bunyip" ? "The Bunyip sinks beneath the billabong with a last, enormous croak." : `The ${k.name} is cactus.`);
    if (m.kind === "bunyip") { run.won = true; run.score += 250; }
  } else if (how === "hit") log(`You hit the ${KINDS[m.kind].name} for ${dmg}.`);
  levelUp();
}

function levelUp() {
  const p = run.p, need = p.lvl * 12;
  if (p.xp < need) return;
  p.xp -= need;
  p.lvl++;
  p.max += 5;
  p.hp = Math.min(p.max, p.hp + 5);
  p.atk += 1;
  sound.sting("level");
  log(`Level up! You're a level ${p.lvl} bushie now.`);
  pop(p.x, p.y, "LEVEL UP", "#7dff9a");
}

function drink() {
  const p = run.p;
  if (!p.tea) return log("No billy tea left. Tragic.");
  if (p.hp === p.max) return log("You're already full as a goog.");
  p.tea--;
  const n = Math.min(p.max - p.hp, 8 + p.lvl * 2);
  p.hp += n;
  sound.play("heal");
  log(`You sip the billy tea. +${n} HP.`);
  pop(p.x, p.y, `+${n}`, "#7dff9a");
  endTurn();
}

function aimRang() {
  if (run.throwAim) { run.throwAim = false; log("You tuck the boomerang away."); hud(); return; }
  if (!run.p.rang) return log("No boomerangs. Chuck a rock? No, don't chuck a rock.");
  run.throwAim = true;
  log("Pick a direction to chuck. Wait to cancel.");
  hud();
}

function throwRang(dx, dy) {
  const r = run, p = r.p;
  input.stop();
  const { path, hit } = traceThrow(r.level, p, dx, dy);
  if (!path.length) {
    sound.play("bump");
    return log("No room to chuck that way. Pick another direction.");
  }
  r.throwAim = false;
  p.rang--;
  sound.play("throw");
  // Resolve contact like a melee hit, before critters act. Only the return
  // flight is cosmetic; no timer can hit a dead target or change a paused run.
  r.fx.push({ kind: "rang", path, t: T, dur: tuning.returnDurationSec });
  if (hit) {
    hit.asleep = false;
    const dmg = ri(3, 6) + p.lvl;
    sound.play("hit");
    hurtMonster(hit, dmg, "rang");
    log(`The boomerang clocks the ${KINDS[hit.kind].name} for ${dmg} and comes back.`);
  } else log("The boomerang whistles off and comes back. Show-off.");
  endTurn();
}

function takeStairs() {
  if (!onStairs()) return log("No way down here.");
  run.score += 25 * run.depth;
  descend();
}

// ---------- monsters ----------

function endTurn() {
  const r = run;
  r.turn++;
  fov();
  input.endTurn(T);
  monstersAct();
  fov();
  hud();
  if (r.p.hp <= 0) die();
}

function stepToward(m, tx, ty, steps = 1) {
  for (let s = 0; s < steps; s++) {
    if (Math.max(Math.abs(tx - m.x), Math.abs(ty - m.y)) <= 1) return;
    const opts = DIRS.map(([dx, dy]) => [m.x + dx, m.y + dy])
      .filter(([x, y]) => walkable(x, y) && !monsterAt(x, y))
      .sort((a, b) => Math.hypot(a[0] - tx, a[1] - ty) - Math.hypot(b[0] - tx, b[1] - ty));
    const b = opts[0];
    if (!b || Math.hypot(b[0] - tx, b[1] - ty) >= Math.hypot(m.x - tx, m.y - ty)) return;
    stepTo(m, b[0], b[1], T);
  }
}

function monstersAct() {
  const r = run, p = r.p;
  for (const m of r.level.monsters) {
    if (m.hp <= 0) continue;
    if (m.stun > 0) { m.stun--; continue; }
    const dx = p.x - m.x, dy = p.y - m.y, dist = Math.max(Math.abs(dx), Math.abs(dy));
    const sees = dist <= 8 && los(m.x, m.y, p.x, p.y);
    m.awake = m.awake || sees;

    if (m.asleep) {
      if (dist <= 1) { m.asleep = false; dropBear(m); }
      continue;
    }
    if (dist <= 1) { monsterHit(m); continue; }
    if (!m.awake) continue;

    switch (m.kind) {
      case "snake": // Slithers every other turn, but bites hard for its size.
        if (r.turn % 2) stepToward(m, p.x, p.y);
        break;
      case "hoopsnake": // Rolls into a hoop and bowls along in a straight line.
        if (sees && dist <= 5 && dist > 2 && (dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy)) && clearLine(m, p)) {
          stepToward(m, p.x, p.y, 2);
          if (Math.max(Math.abs(p.x - m.x), Math.abs(p.y - m.y)) <= 1) monsterHit(m, 1.5);
        } else stepToward(m, p.x, p.y);
        break;
      case "bunyip":
        if (sees && dist <= 6 && m.windup === 0 && Math.random() < 0.35) {
          m.windup = 1; log("The Bunyip gulps a lungful of billabong water..."); sound.play("croak");
        } else if (m.windup) {
          m.windup = 0;
          r.fx.push({ kind: "spit", x0: m.x, y0: m.y, x1: p.x, y1: p.y, t: T, dur: tuning.spitDurationSec });
          hurtPlayer(ri(4, 7), "The Bunyip spits a torrent of black water at you");
        } else stepToward(m, p.x, p.y);
        break;
      default:
        if (sees || m.awake && dist < 12) stepToward(m, p.x, p.y);
        else if (Math.random() < 0.3) {
          const [a, b] = DIRS[ri(0, 7)];
          if (walkable(m.x + a, m.y + b) && !monsterAt(m.x + a, m.y + b)) stepTo(m, m.x + a, m.y + b, T);
        }
    }
  }
}

function clearLine(m, p) {
  const sx = Math.sign(p.x - m.x), sy = Math.sign(p.y - m.y);
  for (let x = m.x + sx, y = m.y + sy; x !== p.x || y !== p.y; x += sx, y += sy) if (!walkable(x, y) || monsterAt(x, y)) return false;
  return true;
}

function dropBear(m) {
  sound.play("drop");
  if (!reduced) run.shakeUntilSec = T + tuning.dropShakeDurationSec;
  log("A drop bear drops on you from the gum tree!");
  monsterHit(m, 1.5);
}

function monsterHit(m, mult = 1) {
  const k = KINDS[m.kind], p = run.p;
  let atk = k.atk;
  if (m.kind === "dingo") {
    const mates = run.level.monsters.filter((o) => o !== m && o.hp > 0 && o.kind === "dingo" && Math.max(Math.abs(o.x - p.x), Math.abs(o.y - p.y)) <= 2).length;
    if (mates && Math.random() < 0.3) sound.play("howl");
    atk += mates;
  }
  const miss = Math.random() < 0.1;
  const dmg = miss ? 0 : Math.max(1, Math.round(ri(atk - 1, atk + 1) * mult) - p.def);
  if (dmg === 0) { log(`The ${k.name} misses you. Or you dodged. Let's say dodged.`); return; }
  hurtPlayer(dmg, `The ${k.name} hits you`);
}

function flash(rgb, durationSec) {
  if (reduced || T - run.flashAtSec < tuning.flashSpacingSec) return;
  run.flashAtSec = T;
  run.flashRgb = rgb;
  run.flashDurationSec = durationSec;
}

function hurtPlayer(dmg, what) {
  input.stop();
  const p = run.p;
  p.hp -= dmg;
  if (!reduced && T - p.hurt >= tuning.flashSpacingSec) p.hurt = T;
  if (!reduced) run.shakeUntilSec = Math.max(run.shakeUntilSec, T + tuning.shakeDurationSec);
  flash("255,40,30", tuning.hurtTintSec);
  sound.play("hurt");
  pop(p.x, p.y, `-${dmg}`, "#ff6a5a");
  log(`${what} for ${dmg}.`);
}

function die() {
  const r = run;
  r.dead = true;
  clearInput();
  sound.sting("over");
  const isBest = r.score > best;
  if (isBest) best = r.score;
  bestDepth = Math.max(bestDepth, r.depth);
  progress.finish(r.score, { score: best, depth: bestDepth });
  $("over-title").textContent = r.won ? "The billabong is quiet again" : "You're cactus";
  $("over-line").textContent = r.won ? "You beat the Bunyip, then something else got you." : pickDeath();
  $("over-score").textContent = r.score;
  $("over-detail").textContent = `Level ${r.depth} · ${r.p.kills} critters dealt with · ${r.p.gold} gold`;
  $("over-best").textContent = isBest ? "New best!" : `Best: ${best} · deepest: level ${bestDepth}`;
  $("menu-best").textContent = bestLine();
  r.overAtSec = T + tuning.resultDelaySec;
}

const pickDeath = () => { const a = ["The bush always wins.", "Tell 'em you were wrestling a croc.", "Should've stayed at the servo.", "Gone walkabout. Permanently."]; return a[ri(0, a.length - 1)]; };
const bestLine = () => (best || bestDepth ? `Best: ${best}${bestDepth ? ` · deepest: level ${bestDepth}` : ""}` : "");

function burstFx(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 3;
    run.fx.push({ kind: "bit", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, ch: ["*", ".", "'", "+"][ri(0, 3)], color, t: T, dur: tuning.particleDurationSec + Math.random() * tuning.particleVariationSec });
  }
}

// ---------- UI ----------

function setMode(m) {
  if (m === "paused" && !playing()) return;
  syncClock();
  clearInput();
  if (m === "paused" && run.throwAim) aimRang();
  mode = m;
  document.body.dataset.state = m;
  if (m === "menu" || m === "over") progress.menu();
  if (m === "menu") sound.setSong("menu");
  if (m === "play") sound.setSong("game");
}

const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
let reduceByChoice = storage.get("bunyip.reduceMotion") === "1";
let reduced;
function syncMotion() {
  reduced = motionQuery.matches || reduceByChoice;
  document.body.dataset.reduced = reduced;
  for (const toggle of document.querySelectorAll(".reduce-motion")) {
    toggle.checked = reduced;
    toggle.disabled = motionQuery.matches;
  }
}
for (const toggle of document.querySelectorAll(".reduce-motion")) {
  toggle.onchange = () => {
    reduceByChoice = toggle.checked;
    storage.set("bunyip.reduceMotion", reduceByChoice ? "1" : "0");
    syncMotion();
  };
}
motionQuery.addEventListener("change", syncMotion);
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
      if (bus === "sfx") sound.play("gold");
    };
  }
}
setMute(sound.muted);
sound.onState((st) => { $("unmute").hidden = st === "running"; });
$("unmute").onclick = () => sound.start();
$("play").onclick = $("again").onclick = () => newRun();
$("resume").onclick = () => setMode("play");
$("pause-btn").onclick = () => mode === "play" && setMode("paused");
$("quit").onclick = $("to-menu").onclick = () => setMode("menu");
$("menu-best").textContent = bestLine();

function hud() {
  if (!run) return;
  const p = run.p;
  $("hp-text").textContent = `${Math.max(0, p.hp)}/${p.max}`;
  $("hp-bar").style.width = `${clamp(p.hp / p.max, 0, 1) * 100}%`;
  $("depth").textContent = `Level ${run.depth}`;
  $("score").textContent = run.score;
  $("stats").textContent = `bushie ${p.lvl} · atk ${p.atk} · def ${p.def} · $${p.gold}`;
  $("tea-n").textContent = p.tea;
  $("rang-n").textContent = p.rang;
  $("down").hidden = !onStairs();
  $("rang").setAttribute("aria-pressed", run.throwAim);
  $("hud").dataset.turn = run.turn;
  hudLog();
}
function hudLog() {
  if (!run) return;
  $("log").replaceChildren(...run.log.slice(-3).map((s) => Object.assign(document.createElement("div"), { textContent: s })));
}

// ---------- input ----------

const KEYS = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0], Numpad4: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], Numpad6: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1], Numpad8: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], Numpad2: [0, 1],
  Numpad7: [-1, -1], Numpad9: [1, -1], Numpad1: [-1, 1], Numpad3: [1, 1],
  KeyQ: [-1, -1], KeyE: [1, -1], KeyZ: [-1, 1], KeyC: [1, 1],
};
function clearInput() {
  input.reset();
  touch = null;
  for (const b of padPointers.values()) b.classList.remove("on");
  padPointers.clear();
}

const step = (dx, dy, source) => request({ kind: "move", dx, dy }, source);
const ACTIONS = { Space: "wait", Numpad5: "wait", Period: "stairs", Enter: "stairs", KeyT: "tea", KeyH: "tea", KeyF: "rang", KeyB: "rang" };
// Some keyboards only report the printable key, not a physical Key* code.
function keyCode(e) {
  if (/^[a-z]$/i.test(e.key) && !e.code?.startsWith("Key")) return "Key" + e.key.toUpperCase();
  return e.key === " " ? "Space" : e.code;
}
addEventListener("keydown", (e) => {
  if (e.repeat) return;
  const code = keyCode(e);
  if (code === "KeyM") return setMute(!sound.muted);
  if (code === "Escape" || code === "KeyP") return mode === "play" ? setMode("paused") : mode === "paused" && setMode("play");
  if (code === "Enter" && (mode === "menu" || mode === "over")) {
    if (!e.target.matches?.("button, input, a")) newRun();
    return;
  }
  if (!playing()) return;
  const kind = code === "Comma" && e.shiftKey ? "stairs" : ACTIONS[code];
  if (!KEYS[code] && !kind) return;
  e.preventDefault();
  if (kind) request({ kind }, code);
  else step(...KEYS[code], code);
});
addEventListener("keyup", e => { syncClock(); input.release(keyCode(e), T); });
const suspend = () => { if (mode === "play") setMode("paused"); };
addEventListener("blur", suspend);
lifecycle(suspend, () => { lastSec = performance.now() / 1000; });

// Safari may ignore the viewport lock. Keep native button clicks and panel
// scrolling: only the pointer-driven surfaces suppress a second touchend.
const prevent = e => e.preventDefault();
for (const type of ["gesturestart", "gesturechange", "gestureend"]) {
  document.addEventListener(type, prevent, { passive: false });
}
document.addEventListener("touchmove", e => {
  if (e.touches.length > 1) e.preventDefault();
}, { passive: false });
let lastTapSec = -Infinity;
for (const surface of [canvas, $("touch"), $("down")]) {
  surface.addEventListener("touchend", e => {
    const nowSec = e.timeStamp / 1000;
    if (nowSec - lastTapSec < tuning.doubleTapSec) e.preventDefault();
    lastTapSec = nowSec;
  }, { passive: false });
}

for (const b of document.querySelectorAll("#touch button, #down")) {
  b.addEventListener("pointerdown", e => {
    if (!playing() || e.button !== 0) return;
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    padPointers.set(e.pointerId, b);
    b.classList.add("on");
    if (b.dataset.act) request({ kind: b.dataset.act }, e.pointerId);
    else step(+b.dataset.dx, +b.dataset.dy, e.pointerId);
  });
  const up = e => {
    // lostpointercapture also follows a successful pointerup.
    if (!padPointers.delete(e.pointerId)) return;
    if (![...padPointers.values()].includes(b)) b.classList.remove("on");
    syncClock();
    input.release(e.pointerId, T, e.type !== "pointerup");
  };
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(type, up);
}

canvas.addEventListener("pointerdown", e => {
  if (!playing() || e.button !== 0) return;
  if (touch) { touch = null; return; } // Pinch, not a second map order.
  canvas.setPointerCapture(e.pointerId);
  touch = { x: e.clientX, y: e.clientY, id: e.pointerId, startSec: e.timeStamp / 1000 };
});
function onMap(e) {
  if (touch?.id !== e.pointerId || !playing()) return;
  const released = e.type === "pointerup";
  const gesture = mapGesture(e.clientX - touch.x, e.clientY - touch.y, e.timeStamp / 1000 - touch.startSec, released);
  if (released || gesture) touch = null; // One step per swipe, even before lift.
  if (!gesture) return;
  if (gesture !== "tap") return step(...gesture);
  // @ stays at the view centre, even mid-step. Don't aim from the logical
  // destination while the camera is still crossing a tile.
  const ax = Math.round((e.clientX - view.x - view.w / 2) / cw);
  const ay = Math.round((e.clientY - view.y - view.h / 2) / chh);
  if (!ax && !ay) return request({ kind: onStairs() ? "stairs" : "wait" });
  if (tuning.directMapEnabled || run.throwAim) step(...direction(ax, ay));
  else step(Math.sign(ax), Math.sign(ay));
}
canvas.addEventListener("pointermove", onMap);
canvas.addEventListener("pointerup", onMap);
for (const event of ["pointercancel", "lostpointercapture"]) canvas.addEventListener(event, e => {
  if (touch?.id === e.pointerId) touch = null;
});

// ---------- rendering ----------

let dpr = 1, cw = 14, chh = 24, cam = { x: 0, y: 0 }, view = { x: 0, y: 0, w: 0, h: 0 };
const FONT = '"Courier New", Courier, ui-monospace, monospace';

function resize() {
  dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  const portrait = innerHeight >= innerWidth;
  const coarse = matchMedia("(pointer: coarse)").matches;
  // Touch controls sit along the bottom in portrait; in landscape they live in
  // the side margins, so the map keeps the full height.
  const top = portrait ? 104 : 64, bottom = coarse && portrait ? 236 : portrait ? 40 : 16;
  const side = coarse && !portrait ? 180 : 0;
  view = { x: side, y: top, w: innerWidth - 2 * side, h: Math.max(120, innerHeight - top - bottom) };
  const cols = portrait ? 17 : 33;
  cw = Math.max(9, Math.min(view.w / cols, view.h / (portrait ? 20 : 13), 30));
  chh = cw * 1.7;
}
addEventListener("resize", resize);
addEventListener("orientationchange", () => setTimeout(resize, 100));
resize();

const tileX = (x) => view.x + view.w / 2 + (x + 0.5 - cam.x) * cw;
const tileY = (y) => view.y + view.h / 2 + (y + 0.5 - cam.y) * chh;

function glyph(ch, x, y, color, { glow = 0, alpha = 1, size = 1 } = {}) {
  g.globalAlpha = alpha;
  g.fillStyle = color;
  if (glow) { g.shadowColor = color; g.shadowBlur = glow; }
  g.font = `bold ${Math.round(chh * 0.78 * size)}px ${FONT}`;
  g.fillText(ch, tileX(x), tileY(y) + chh * 0.04);
  g.shadowBlur = 0;
  g.globalAlpha = 1;
}

const lerp = (a, b, t) => a + (b - a) * t;
function render(dt) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = "#020603";
  g.fillRect(0, 0, innerWidth, innerHeight);
  g.textAlign = "center";
  g.textBaseline = "middle";
  if (!run) return ambient(dt);

  const p = run.p;
  const [ppx, ppy] = position(p, T, reduced);
  cam.x = ppx + 0.5; cam.y = ppy + 0.5;
  const shakePx = (run.shakeUntilSec - T) * tuning.shakeSpeedPxPerSec;
  if (!reduced && shakePx > 0 && mode === "play") {
    g.translate(Math.sin(T * tuning.shakeXRadPerSec) * shakePx, Math.cos(T * tuning.shakeYRadPerSec) * shakePx);
  }

  const m = run.level.m;
  const x0 = Math.max(0, Math.floor(cam.x - view.w / cw / 2) - 1), x1 = Math.min(W - 1, Math.ceil(cam.x + view.w / cw / 2) + 1);
  const y0 = Math.max(0, Math.floor(cam.y - view.h / chh / 2) - 1), y1 = Math.min(H - 1, Math.ceil(cam.y + view.h / chh / 2) + 1);
  const waterFrame = reduced ? 0 : Math.floor(T * 2);

  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, y);
    if (!run.seen[i]) continue;
    const v = run.vis[i], t = m[i];
    const dim = v ? 1 : 0.32;
    if (t === WALL) {
      const edge = DIRS.some(([dx, dy]) => inside(x + dx, y + dy) && m[idx(x + dx, y + dy)] !== WALL);
      glyph(edge ? "▓" : "█", x, y, v ? "#3fe070" : "#1d7a3c", { alpha: dim * (edge ? 0.95 : 0.5), glow: v && edge ? 4 : 0 });
    } else if (t === WATER) {
      glyph((x + y + waterFrame) % 3 ? "≈" : "~", x, y, v ? "#3fd0ff" : "#1c6a85", { alpha: dim * 0.9, glow: v ? 6 : 0 });
    } else if (t === STAIRS) {
      glyph(">", x, y, "#ffffff", { alpha: dim, glow: v ? 12 : 0 });
    } else {
      glyph("·", x, y, v ? "#3aa85a" : "#1f5a30", { alpha: dim });
    }
  }

  for (const it of run.level.items) {
    const i = idx(it.x, it.y);
    if (!run.seen[i]) continue;
    const I = ITEMS[it.kind], bob = !reduced && run.vis[i] ? Math.sin(T * 3 + it.x) * 0.06 : 0;
    glyph(I.ch, it.x, it.y + bob, I.color, { alpha: run.vis[i] ? 1 : 0.35, glow: run.vis[i] ? 8 : 0 });
  }

  for (const mo of run.level.monsters) {
    if (mo.hp <= 0 || !run.vis[idx(mo.x, mo.y)]) continue;
    const k = KINDS[mo.kind];
    const [mx, my] = position(mo, T, reduced);
    if (mo.asleep) {
      glyph("b", mx, my, "#7a8a70", { alpha: 0.8 });
      glyph("z", mx + 0.45, my - 0.45 + (reduced ? 0 : Math.sin(T * 2) * 0.08), "#9fb89a", { size: 0.6 });
      continue;
    }
    const flash = !reduced && T - mo.flash < tuning.hitTintSec;
    const jig = !reduced && mo.kind === "bunyip" ? Math.sin(T * 4) * 0.05 : 0;
    glyph(k.ch, mx, my + jig, flash ? "#ffffff" : MCOLOR[mo.kind], { glow: mo.kind === "bunyip" ? 18 : 8, size: mo.kind === "bunyip" ? 1.25 : 1 });
    if (mo.windup) glyph("!", mx, my - 0.8, "#ff5a4a", { glow: 10 });
    if (mo.hp < mo.max) {
      const bw = cw * 0.8, by = tileY(my) - chh * 0.55;
      g.fillStyle = "#000a"; g.fillRect(tileX(mx) - bw / 2, by, bw, 4);
      g.fillStyle = "#ff6a5a"; g.fillRect(tileX(mx) - bw / 2, by, bw * (mo.hp / mo.max), 4);
    }
  }

  let ox = 0, oy = 0;
  if (!reduced && p.bump && T - p.bump.t < tuning.bumpDurationSec) {
    const k = Math.sin((T - p.bump.t) / tuning.bumpDurationSec * Math.PI) * tuning.bumpDistanceTiles;
    ox = p.bump.dx * k; oy = p.bump.dy * k;
  }
  const hurt = !reduced && T - p.hurt < tuning.hurtTintSec;
  glyph("@", ppx + ox, ppy + oy, hurt ? "#ff6a5a" : run.dead ? "#446644" : "#ffe9a0", { glow: 16, size: 1.1 });
  if (run.throwAim && tuning.throwGuideEnabled) {
    for (const [dx, dy] of DIRS) {
      const { path, hit } = traceThrow(run.level, p, dx, dy);
      for (const [x, y] of path) {
        if (!run.vis[idx(x, y)]) break;
        if (hit && x === hit.x && y === hit.y) {
          g.strokeStyle = "#ffd24a";
          g.strokeRect(tileX(x) - cw / 2, tileY(y) - chh / 2, cw, chh);
        } else glyph("•", x, y, "#ffd24a", { alpha: 0.7, size: 0.6 });
      }
    }
  }

  for (let i = run.fx.length - 1; i >= 0; i--) {
    const f = run.fx[i], a = (T - f.t) / f.dur;
    if (reduced || a >= 1) { run.fx.splice(i, 1); continue; }
    if (f.kind === "bit") {
      glyph(f.ch, f.x + f.vx * a * 0.6, f.y + f.vy * a * 0.6 + a * a * 0.5, f.color, { alpha: 1 - a, size: 0.8 });
    } else if (f.kind === "rang") {
      const [x, y] = f.path[f.path.length - 1 - Math.floor(a * f.path.length)];
      glyph(["(", "∩", ")", "∪"][Math.floor(T * tuning.spinRateHz) % 4], x, y, "#ffd9a0", { glow: 10 });
    } else if (f.kind === "spit") {
      glyph("~", lerp(f.x0, f.x1, a), lerp(f.y0, f.y1, a), "#60ffd0", { glow: 12, size: 1.3 });
    }
  }
  for (let i = run.pops.length - 1; i >= 0; i--) {
    const q = run.pops[i];
    const ageSec = T - q.t, leftSec = tuning.popDurationSec - ageSec;
    if (leftSec <= 0) { run.pops.splice(i, 1); continue; }
    g.globalAlpha = Math.min(1, leftSec / tuning.popFadeSec);
    g.fillStyle = q.color;
    g.font = `bold ${Math.round(chh * 0.5)}px ${FONT}`;
    g.fillText(q.text, tileX(q.x), tileY(q.y) - chh * (0.5 + (reduced ? 0 : ageSec * tuning.popRiseTilesPerSec)));
    g.globalAlpha = 1;
  }

  // Torchlight vignette around the player.
  const cx = tileX(ppx), cy = tileY(ppy), R = 9 * Math.max(cw, chh);
  const grad = g.createRadialGradient(cx, cy, R * 0.45, cx, cy, R);
  grad.addColorStop(0, "rgba(2,6,3,0)");
  grad.addColorStop(1, "rgba(2,6,3,0.7)");
  g.fillStyle = grad;
  g.fillRect(-50, -50, innerWidth + 100, innerHeight + 100);
  const flashAgeSec = T - run.flashAtSec;
  if (!reduced && flashAgeSec < run.flashDurationSec) {
    g.fillStyle = `rgba(${run.flashRgb},${tuning.flashOpacityRatio * (1 - flashAgeSec / run.flashDurationSec)})`;
    g.fillRect(-50, -50, innerWidth + 100, innerHeight + 100);
  }
}

// Menu background: drifting glyphs in the dark.
const ambientBits = Array.from({ length: 40 }, () => ({ x: Math.random(), y: Math.random(), ch: ["·", "≈", "b", "s", "d", "▓", "$"][ri(0, 6)], s: 0.01 + Math.random() * 0.02 }));
function ambient(dt) {
  g.font = `bold ${Math.round(Math.min(innerWidth, innerHeight) / 22)}px ${FONT}`;
  for (const b of ambientBits) {
    if (!reduced) b.y -= b.s * dt;
    if (b.y < -0.05) { b.y = 1.05; b.x = Math.random(); }
    g.fillStyle = "#1f7a3a";
    g.globalAlpha = reduced ? 0.35 : 0.35 + 0.2 * Math.sin(T * 2 + b.x * 10);
    g.fillText(b.ch, b.x * innerWidth, b.y * innerHeight);
  }
  g.globalAlpha = 1;
}

function frame() {
  const dt = syncClock();
  if (playing()) perform(input.poll(T));
  if (mode === "play" && run.dead && T >= run.overAtSec) setMode("over");
  render(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
progress.mount({
  hosts: [$("play"), $("to-menu")], boards: { "score-v1": "Billabong score" },
  describe: d => `${d.score} points · deepest level ${d.depth}`,
  apply(d) {
    best = d.score;
    bestDepth = d.depth;
    $("menu-best").textContent = $("over-best").textContent = bestLine();
  },
});

// Smoke-test hook.
window.__bunyip = { get run() { return run; }, get mode() { return mode; }, get audio() { return sound.state; }, move: step, newRun };
