import { Sound } from "./audio.js";
import { createProgress, lifecycle, storage } from "../../progress.js";
import { SONGS, build } from "./songs.js";
import { pick } from "./lines.js";
import { tuning } from "./tuning.js";
import { Rhythm, eventSongSec, laneAt } from "./rhythm.js";
import { travelRatio, laneCall } from "./highway.js";

const $ = (id) => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TAU = Math.PI * 2;
const sound = new Sound();

const { stage, timingCalls } = tuning;
const LANES = ["#3ddc84", "#ffd23a", "#ff4b3e", "#3aa0ff"]; // Green, gold, red, blue.
const KEYS = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 };

const canvas = $("game");
const g = canvas.getContext("2d");
const calls = LANES.map(() => {
  const el = document.createElement("span");
  $("calls").append(el);
  return { el, untilSec: null };
});
let W = 0, H = 0, L = null, bg = null;
let mode = "menu", run = null;
const progress = createProgress("thongs");
let offset = +storage.get("thongs.offset") || 0; // ms, user calibration.

// Layout ---------------------------------------------------------------------------

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth;
  H = innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const portrait = H > W;
  const bottom = portrait ? Math.min(W * 0.96, 480) : Math.min(W * 0.48, 560);
  L = {
    portrait, dpr,
    cx: W / 2,
    farY: portrait ? H * 0.3 : H * 0.14,
    hitY: portrait ? H * 0.8 : H * 0.83,
    bottom, top: bottom * 0.3,
    floorY: portrait ? H * 0.3 : H * 0.42,
  };
  // Reserve a row below the pads when possible; on short screens use the
  // space above them. Calls stay in their own lanes through rotation.
  const gap = bottom * stage.padRadiusRatio + timingCalls.padGapPx;
  const below = L.hitY + gap;
  const above = L.hitY - gap - timingCalls.labelHeightPx;
  $("calls").style.width = `${bottom}px`;
  $("calls").style.top = `${below + timingCalls.labelHeightPx < H ? below : above}px`;
  bg = backdrop(dpr);
}
addEventListener("resize", resize);

// Perspective along the highway: d = 0 at the hit line, 1 at the far end.
function project(d) {
  const f = travelRatio(d);
  return { y: L.hitY - (L.hitY - L.farY) * f, s: 1 - (1 - L.top / L.bottom) * Math.min(1, f) };
}
const laneX = (lane, s) => L.cx + (lane - 1.5) * (L.bottom / 4) * s;

// Static pub: timber wall, neon, dartboard, stage boards. Drawn once per resize.
function backdrop(dpr) {
  const c = document.createElement("canvas");
  c.width = Math.round(W * dpr);
  c.height = Math.round(H * dpr);
  const b = c.getContext("2d");
  b.scale(dpr, dpr);
  const wall = b.createLinearGradient(0, 0, 0, L.floorY);
  wall.addColorStop(0, "#2a1210");
  wall.addColorStop(1, "#4a2418");
  b.fillStyle = wall;
  b.fillRect(0, 0, W, L.floorY);
  for (let x = 0; x < W; x += 26) {
    b.fillStyle = `rgba(0,0,0,${0.15 + ((x * 7) % 5) * 0.03})`;
    b.fillRect(x, 0, 2, L.floorY);
  }
  b.fillStyle = "#1c0b08";
  b.fillRect(0, L.floorY - 8, W, 8);
  const neon = (text, x, y, size, color) => {
    b.font = `bold ${size}px "Trebuchet MS", system-ui, sans-serif`;
    b.textAlign = "center";
    b.shadowColor = color;
    b.shadowBlur = 18;
    b.fillStyle = color;
    b.fillText(text, x, y);
    b.shadowBlur = 6;
    b.fillStyle = "#fff";
    b.globalAlpha = 0.7;
    b.fillText(text, x, y);
    b.globalAlpha = 1;
    b.shadowBlur = 0;
  };
  const u = Math.min(W, 700) / 700;
  neon("COLD BEER", W * 0.2, L.floorY * 0.28, 30 * u + 8, "#ff3d8b");
  neon("LIVE MUSIC", W * 0.8, L.floorY * 0.24, 26 * u + 8, "#3aa0ff");
  neon("ROYAL HOTEL", W / 2, L.floorY * 0.13, 22 * u + 8, "#ffd23a");
  // Dartboard.
  const dx = W * 0.9, dy = L.floorY * 0.55, dr = 18 * u + 8;
  for (const [r, col] of [[1, "#111"], [0.8, "#d8c79a"], [0.55, "#1d5a2a"], [0.3, "#b8282d"], [0.1, "#1d5a2a"]]) {
    b.fillStyle = col;
    b.beginPath();
    b.arc(dx, dy, dr * r, 0, TAU);
    b.fill();
  }
  // Stage boards, sticky with beer.
  const fl = b.createLinearGradient(0, L.floorY, 0, H);
  fl.addColorStop(0, "#3a2016");
  fl.addColorStop(1, "#140806");
  b.fillStyle = fl;
  b.fillRect(0, L.floorY, W, H - L.floorY);
  b.strokeStyle = "rgba(0,0,0,0.35)";
  for (let i = -20; i <= 20; i++) {
    b.beginPath();
    b.moveTo(W / 2 + i * 40, L.floorY);
    b.lineTo(W / 2 + i * 160, H);
    b.stroke();
  }
  for (let i = 0; i < 14; i++) {
    b.fillStyle = "rgba(255,200,90,0.07)";
    b.beginPath();
    b.ellipse(rnd(0, W), rnd(L.floorY + 20, H), rnd(20, 60), rnd(4, 10), 0, 0, TAU);
    b.fill();
  }
  // Amp stacks either side.
  for (const x of [W * 0.06, W * 0.94]) {
    const aw = 60 * u + 20, ah = 80 * u + 30;
    b.fillStyle = "#151515";
    b.fillRect(x - aw / 2, L.floorY - ah * 0.6, aw, ah);
    b.fillStyle = "#2a2a2a";
    b.fillRect(x - aw / 2 + 5, L.floorY - ah * 0.6 + 14, aw - 10, ah - 20);
    b.fillStyle = "#c9a14a";
    b.fillRect(x - aw / 2, L.floorY - ah * 0.6, aw, 8);
  }
  return c;
}

// Input ---------------------------------------------------------------------------

let inputSinceSec = 0;
const xLanes = x => (x - L.cx) / (L.bottom / 4) + 2;
function inputTime(e) {
  if (mode !== "play" || !run.active) return null;
  return eventSongSec(songTime(), performance.now() / 1000, e.timeStamp / 1000, inputSinceSec);
}
canvas.addEventListener("pointerdown", (e) => {
  const t = inputTime(e);
  if (t === null) return;
  e.preventDefault();
  canvas.setPointerCapture(e.pointerId);
  run.press(e.pointerId, laneAt(xLanes(e.clientX)), t);
});
canvas.addEventListener("pointermove", (e) => {
  if (!run?.sources.has(e.pointerId)) return;
  const t = inputTime(e);
  if (t !== null) run.slide(e.pointerId, xLanes(e.clientX), t);
});
const lift = (e) => {
  const t = inputTime(e);
  if (t !== null) run.release(e.pointerId, t, e.type !== "pointerup");
};
canvas.addEventListener("pointerup", lift);
canvas.addEventListener("pointercancel", lift);
canvas.addEventListener("lostpointercapture", lift);
function releaseCaptures() {
  for (const source of run.sources.keys()) {
    if (typeof source === "number" && canvas.hasPointerCapture(source)) canvas.releasePointerCapture(source);
  }
}
addEventListener("keydown", (e) => {
  if (e.composedPath().some(node => node.matches?.('dialog, input, textarea, select, [contenteditable="true"]'))) return;
  if (e.code === "KeyM" && !e.repeat) return setMute(!sound.muted);
  if ((mode === "play" || mode === "paused") && ["KeyP", "Escape", "Space"].includes(e.code)) {
    e.preventDefault();
    if (!e.repeat) pause(mode === "play");
    return;
  }
  const lane = KEYS[e.code];
  if (lane === undefined || mode !== "play") return;
  e.preventDefault();
  const t = inputTime(e);
  if (!e.repeat && t !== null) run.press(e.code, lane, t);
});
addEventListener("keyup", (e) => {
  if (KEYS[e.code] === undefined) return;
  const t = inputTime(e);
  if (t !== null) run.release(e.code, t);
});
lifecycle(() => { if (mode === "play") pause(true); }, () => { last = performance.now(); });

// Menu ---------------------------------------------------------------------------

function renderSongs() {
  const b = progress.data;
  $("songs").replaceChildren(...SONGS.map((s, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    const rec = b[s.id];
    btn.innerHTML = `<span><b>${s.title}</b><small>${s.style} · ${s.bpm} BPM · ${s.diff}</small></span><span class="st">${rec ? "★".repeat(rec.stars) + "☆".repeat(5 - rec.stars) + `<br><small>${rec.score}</small>` : "☆☆☆☆☆"}</span>`;
    btn.onclick = () => startSong(i);
    return btn;
  }));
}
function menu() {
  run = null;
  setMode("menu");
  renderSongs();
  jam();
}
// The band noodles on the first song's verse while you pick.
function jam() {
  const s = SONGS[0], ev = build(s).events.filter((e) => e.b >= 8 && e.b < 24 && e.k !== "lead" && e.k !== "crash");
  sound.play(s, ev.map((e) => ({ ...e, b: e.b - 8 })), sound.now + 0.1, 16);
}
function setMode(m) {
  if (m === "play") inputSinceSec = performance.now() / 1000;
  else clearCalls();
  mode = m;
  document.body.dataset.state = m;
  if (m === "menu" || m === "results") progress.menu();
}
function setMute(m) {
  if (m !== sound.muted) sound.toggleMute();
  $("mute").textContent = sound.muted ? "🔇 Unmute (M)" : "🔊 Mute (M)";
}
$("mute").onclick = () => setMute(!sound.muted);
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
let effectsOn;
function setEffects(on) {
  effectsOn = on;
  document.body.dataset.effects = on ? "on" : "off";
  $("motion").setAttribute("aria-pressed", String(on));
  $("motion").textContent = `Stage FX: ${on ? "on" : "off"}`;
}
function syncMotion() {
  const saved = storage.get("thongs.effects");
  setEffects(saved === null ? !reduceMotion.matches : saved === "1");
}
syncMotion();
reduceMotion.addEventListener("change", syncMotion);
$("motion").onclick = () => {
  setEffects(!effectsOn);
  storage.set("thongs.effects", effectsOn ? "1" : "0");
};
$("slide-hint").hidden = !tuning.slideStrum.enabled;
if (tuning.holdGrace.enabled) $("grace").textContent = ` (lift up to ${Math.round(tuning.holdGrace.releaseGraceSec * 1000)} ms early)`;
for (const bus of ["music", "sfx"]) {
  const el = $(`vol-${bus}`);
  el.value = sound.vol[bus];
  el.oninput = () => { sound.setVolume(bus, +el.value); if (bus === "sfx") sound.fx("thong"); };
}
const showOffset = () => ($("offset").textContent = `${offset > 0 ? "+" : ""}${offset} ms`);
for (const [id, d] of [["off-down", -10], ["off-up", 10]]) $(id).onclick = () => {
  offset = clamp(offset + d, -200, 200);
  storage.set("thongs.offset", offset);
  showOffset();
  sound.fx("tick");
};
showOffset();
setMute(sound.muted);
// Any first gesture unlocks audio. Only show the retry chip after an actual
// attempt, so it can't intercept the first tap on a setting on short screens.
sound.onState((st) => { $("unmute").hidden = !sound.ctx || st === "running" || sound.held; });
$("unmute").onclick = () => sound.start();
$("resume").onclick = () => pause(false);
$("pause-btn").onclick = () => pause(true);
$("quit").onclick = $("to-menu").onclick = () => { sound.hold(false); menu(); };
$("again").onclick = () => startSong(run.index);

let capT = 0;
function say(text) {
  $("caption").textContent = text;
  $("caption").style.opacity = 1;
  capT = 3;
}

// Run -------------------------------------------------------------------------------

function startSong(index) {
  sound.start();
  const song = SONGS[index];
  progress.start(`${song.id}-v1`);
  const { events, chart, beats } = build(song);
  const spb = 60 / song.bpm;
  const t0 = sound.now + stage.leadInSec;
  run = Object.assign(new Rhythm(chart, spb, judge), {
    index, song, t0, length: beats * spb, lastDampSec: -Infinity,
    flying: [], sparks: [], surfer: null, shout: null, lastHigh: 0,
  });
  sound.play(song, events, t0);
  setMode("play");
  $("song-name").textContent = song.title;
  hud();
  say(pick("start"));
}

// Song clock: the audio clock, minus output latency and the player's calibration.
const songTime = () => sound.now - run.t0 - sound.latency - offset / 1000;

function clearCalls(t = Infinity) {
  for (const call of calls) {
    if (call.untilSec === null || t < call.untilSec) continue;
    call.untilSec = null;
    call.el.textContent = "";
    delete call.el.dataset.grade;
  }
}

function judge(grade, lane, errorSec) {
  const t = songTime();
  const { text, untilSec, damp } = laneCall(grade, errorSec, t, run.lastDampSec);
  if (text) {
    const call = calls[lane];
    call.el.dataset.grade = grade;
    call.el.textContent = text;
    call.untilSec = untilSec;
  }
  if (grade === "stray") {
    if (damp) {
      run.lastDampSec = t;
      sound.fx("damp");
    }
    return;
  }
  if (grade === "miss") {
    sound.guitar(false);
    sound.fx("miss");
    if (effectsOn && Math.random() < 0.45 + (1 - run.crowd) * 0.4) throwThing();
    if (Math.random() < 0.25) say(pick(run.crowd < 0.3 ? "low" : "miss"));
    return;
  }
  if (grade !== "perfect" && grade !== "good") return;
  sound.guitar(true);
  if (effectsOn) {
    const count = grade === "perfect" ? stage.perfectSparkCount : stage.goodSparkCount;
    for (let i = 0; i < count; i++) run.sparks.push({
      x: laneX(lane, 1), y: L.hitY, color: LANES[lane],
      vx: rnd(-stage.sparkSpeedXPxPerSec, stage.sparkSpeedXPxPerSec),
      vy: -rnd(stage.sparkRiseMinPxPerSec, stage.sparkRiseMaxPxPerSec),
      life: rnd(stage.sparkLifeMinSec, stage.sparkLifeMaxSec),
    });
  }
  if (run.combo % 25 === 0) { say(pick("combo", { n: run.combo })); sound.fx("cheer", 1.2); run.surfer = { x: -40, t: 0 }; }
}

function throwThing() {
  const kind = ["thong", "thong", "stubby", "pie"][Math.floor(rnd(0, 4))];
  const x = rnd(W * 0.1, W * 0.9), tx = clamp(x + rnd(-W * 0.3, W * 0.3), 20, W - 20);
  const ty = rnd(L.floorY * 0.6, L.hitY - 60);
  run.flying.push({ kind, x, y: H + 20, sx: x, sy: H + 20, tx, ty, t: 0, dur: rnd(0.55, 0.8), spin: rnd(-14, 14), landed: 0 });
  sound.fx("whoosh");
}

function finish(failed) {
  if (run.done) return;
  releaseCaptures();
  run.finish();
  hud();
  const { perfect, good, miss: missed } = run.counts;
  const total = run.notes.length;
  const acc = (perfect + good * 0.6) / total;
  const stars = failed ? 0 : acc >= 0.95 ? 5 : acc >= 0.85 ? 4 : acc >= 0.7 ? 3 : acc >= 0.5 ? 2 : 1;
  if (failed) { sound.stop(); sound.fx("fail"); } else sound.fx("win");
  const b = progress.data, prev = b[run.song.id];
  const isBest = !failed && (!prev || run.score > prev.score);
  const record = { score: run.score, stars: Math.max(stars, prev?.stars ?? 0) };
  progress.finish(run.score, isBest ? { ...b, [run.song.id]: record } : null);
  $("res-title").textContent = failed ? "Booed off stage" : run.song.title;
  $("res-stars").textContent = "★".repeat(stars) + "☆".repeat(5 - stars);
  $("res-score").textContent = run.score.toLocaleString("en-AU");
  $("res-detail").textContent = `${Math.round(acc * 100)}% · ${perfect} perfect · ${good} good · ${missed} missed · best combo ${run.maxCombo}`;
  $("res-best").textContent = failed ? pick("fail") : isBest ? `New best! ${pick("win")}` : `${pick("win")} Best: ${prev.score.toLocaleString("en-AU")}`;
  for (let i = 0; i < stars; i++) setTimeout(() => sound.fx("star", i * 2), 600 + i * 180);
  setTimeout(() => setMode("results"), failed ? 1200 : 900);
}

async function pause(on) {
  if (!run || run.done) return;
  if (on) {
    releaseCaptures();
    run.lastDampSec = -Infinity;
  }
  run.pause(on, songTime());
  if (run.crowd <= 0) return finish(true);
  hud();
  setMode(on ? "paused" : "play");
  await sound.hold(on);
}

function update(dt) {
  const t = songTime();
  run.tick(t);
  clearCalls(t);
  if (effectsOn) for (const n of run.holds) {
    if (Math.random() < dt * stage.holdSparksPerSec) run.sparks.push({ x: laneX(n.lane, 1), y: L.hitY, vx: rnd(-60, 60), vy: rnd(-200, -60), life: 0.3, color: LANES[n.lane] });
  }
  if (run.crowd > 0.85 && t - run.lastHigh > 12) {
    run.lastHigh = t;
    run.shout = { text: pick("yell"), x: rnd(W * 0.2, W * 0.8), life: 2 };
    sound.fx("yell");
    if (Math.random() < 0.5) say(pick("high"));
  }
  if (run.crowd <= 0) return finish(true);
  if (t > run.length + stage.outroSec) return finish(false);

  for (const f of run.flying) {
    f.t += dt;
    if (!f.landed && f.t >= f.dur) {
      f.landed = 1;
      sound.fx(f.kind);
    }
  }
  run.flying = run.flying.filter((f) => f.t < f.dur + 1.2);
  for (const s of run.sparks) { s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 600 * dt; }
  run.sparks = run.sparks.filter((s) => s.life > 0);
  if (run.surfer && (run.surfer.t += dt) > 4) run.surfer = null;
  if (run.shout && (run.shout.life -= dt) <= 0) run.shout = null;
}

// Render -------------------------------------------------------------------------------

function render() {
  const songSec = run ? songTime() : sound.now;
  const t = effectsOn ? songSec : 0;
  const spb = run ? run.spb : 60 / SONGS[0].bpm;
  const beat = ((t / spb) % 1 + 1) % 1;
  const pulse = effectsOn ? Math.max(0, 1 - beat * 3) : 0;
  const energy = run ? run.crowd : 0.6;
  g.drawImage(bg, 0, 0, W, H);

  // Stage lights sweep on the beat.
  g.globalCompositeOperation = "lighter";
  const cols = ["255,61,139", "58,160,255", "255,210,58"];
  for (let i = 0; i < 3; i++) {
    const x = W * (0.2 + i * 0.3), ang = Math.sin(t * 0.8 + i * 2) * 0.5;
    const gr = g.createLinearGradient(x, 0, x + Math.sin(ang) * H, H);
    gr.addColorStop(0, `rgba(${cols[i]},${0.22 + pulse * 0.2 * energy})`);
    gr.addColorStop(1, `rgba(${cols[i]},0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(x - 6, 0);
    g.lineTo(x + 6, 0);
    g.lineTo(x + Math.sin(ang) * H + 140, H);
    g.lineTo(x + Math.sin(ang) * H - 140, H);
    g.fill();
  }
  g.globalCompositeOperation = "source-over";
  band(t, beat, pulse);
  highway(songSec);
  crowd(t, beat, energy);
  if (run && effectsOn) effects(t);
}

function band(t, beat, pulse) {
  const u = Math.min(W, H * 1.2) / 700;
  const y = L.floorY;
  const bob = pulse * 6 * u;
  g.save();
  g.fillStyle = "#0c0508";
  // Drummer behind the kit, centre back.
  const dx = W / 2, dy = y - 10 * u;
  g.beginPath(); g.arc(dx, dy - 95 * u + bob, 16 * u, 0, TAU); g.fill();
  g.fillRect(dx - 22 * u, dy - 80 * u + bob, 44 * u, 50 * u);
  const sticks = Math.sin(beat * TAU) * 0.8;
  g.strokeStyle = "#0c0508"; g.lineWidth = 6 * u; g.lineCap = "round";
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(dx + s * 20 * u, dy - 70 * u + bob); g.lineTo(dx + s * 45 * u, dy - 50 * u - sticks * s * 20 * u); g.stroke(); }
  g.fillStyle = "#7a1830";
  g.beginPath(); g.ellipse(dx, dy - 25 * u, 36 * u, 30 * u, 0, 0, TAU); g.fill();
  g.fillStyle = "#e8d8b0";
  g.font = `bold ${11 * u + 4}px system-ui`; g.textAlign = "center";
  g.fillText("THUNDER", dx, dy - 22 * u);
  for (const s of [-1, 1]) { g.fillStyle = "#c9a14a"; g.beginPath(); g.ellipse(dx + s * 62 * u, dy - 70 * u - (s > 0 ? pulse * 4 : 0), 22 * u, 5 * u, s * 0.2, 0, TAU); g.fill(); }
  // Bassist and singer either side.
  const figure = (x, lean, mic) => {
    g.fillStyle = "#0c0508";
    g.save();
    g.translate(x, y + 30 * u);
    g.rotate(lean + Math.sin(t * 3 + x) * 0.05);
    g.fillRect(-14 * u, -110 * u - bob, 28 * u, 70 * u);
    g.fillRect(-12 * u, -40 * u, 9 * u, 40 * u);
    g.fillRect(4 * u, -40 * u, 9 * u, 40 * u);
    g.beginPath(); g.arc(0, -125 * u - bob, 14 * u, 0, TAU); g.fill();
    // Mullet.
    g.fillRect(-14 * u, -125 * u - bob, 9 * u, 26 * u);
    if (!mic) { g.fillStyle = "#5a3020"; g.save(); g.translate(0, -75 * u - bob); g.rotate(-0.5); g.fillRect(-10 * u, -6 * u, 80 * u, 9 * u); g.fillRect(-26 * u, -14 * u, 22 * u, 26 * u); g.restore(); }
    g.restore();
    if (mic) { g.strokeStyle = "#333"; g.lineWidth = 3 * u; g.beginPath(); g.moveTo(x + 22 * u, y + 30 * u); g.lineTo(x + 22 * u, y - 100 * u); g.lineTo(x + 8 * u, y - 112 * u); g.stroke(); }
  };
  const side = L.portrait ? W * 0.17 : Math.max(W / 2 - L.bottom / 2 - 70 * u, W * 0.12);
  figure(side, -0.06, false);
  figure(W - side, 0.06, true);
  g.restore();
}

function highway(t) {
  const far = project(1), near = project(-0.12);
  const hw = (s) => (L.bottom / 2) * s;
  g.fillStyle = "rgba(10,4,10,0.78)";
  g.beginPath();
  g.moveTo(L.cx - hw(far.s), far.y);
  g.lineTo(L.cx + hw(far.s), far.y);
  g.lineTo(L.cx + hw(near.s), near.y);
  g.lineTo(L.cx - hw(near.s), near.y);
  g.fill();
  g.strokeStyle = "rgba(255,255,255,0.12)";
  g.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    g.beginPath();
    g.moveTo(L.cx + (i - 2) * (L.bottom / 4) * far.s, far.y);
    g.lineTo(L.cx + (i - 2) * (L.bottom / 4) * near.s, near.y);
    g.stroke();
  }
  if (!run) return;
  const ap = run.song.approach;
  // Beat lines scroll with the song.
  const b0 = Math.ceil(t / run.spb);
  for (let b = b0; b * run.spb - t < ap; b++) {
    const p = project((b * run.spb - t) / ap);
    g.strokeStyle = b % 4 ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.22)";
    g.lineWidth = b % 4 ? 1 : 2;
    g.beginPath();
    g.moveTo(L.cx - hw(p.s), p.y);
    g.lineTo(L.cx + hw(p.s), p.y);
    g.stroke();
  }
  // Pads at the hit line.
  const hp = project(0);
  for (let i = 0; i < 4; i++) {
    const x = laneX(i, 1), r = L.bottom * stage.padRadiusRatio;
    g.fillStyle = `rgba(0,0,0,0.5)`;
    g.beginPath(); g.arc(x, hp.y, r, 0, TAU); g.fill();
    const strength = effectsOn ? run.padStrength(i, t) : 0;
    g.lineWidth = !effectsOn && run.held[i] ? stage.pressedStrokePx : stage.padStrokePx;
    g.strokeStyle = LANES[i];
    g.globalAlpha = effectsOn ? 0.5 + strength * 0.5 : 1;
    g.beginPath(); g.arc(x, hp.y, r, 0, TAU); g.stroke();
    if (strength > 0) {
      g.fillStyle = LANES[i];
      g.globalAlpha = strength * 0.6;
      g.beginPath(); g.arc(x, hp.y, r * (1 + (1 - strength) * 0.3), 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  }
  // Notes, far to near so closer ones draw on top.
  for (let i = run.notes.length - 1; i >= run.next - 8 && i >= 0; i--) {
    const n = run.notes[i];
    const d = (n.t - t) / ap;
    if (d > 1.02) continue;
    if (n.state === 1 && (!n.hold || n.completed)) continue;
    if (n.hold && (n.state !== 2)) {
      const d1 = clamp((n.end - t) / ap, -0.1, 1);
      const d0 = n.holding ? 0 : clamp(n.state === 1 ? Math.max(0, d) : d, -0.1, 1);
      if (d1 > d0 && (n.state === 0 || n.holding || t < n.end)) {
        const a = project(d0), b = project(d1);
        const w = L.bottom / 28;
        g.fillStyle = LANES[n.lane];
        g.globalAlpha = n.state === 1 && !n.holding ? 0.25 : 0.75;
        g.beginPath();
        g.moveTo(laneX(n.lane, a.s) - w * a.s, a.y);
        g.lineTo(laneX(n.lane, b.s) - w * b.s, b.y);
        g.lineTo(laneX(n.lane, b.s) + w * b.s, b.y);
        g.lineTo(laneX(n.lane, a.s) + w * a.s, a.y);
        g.fill();
        g.globalAlpha = 1;
      }
      if (n.state === 1) continue;
    }
    if (d < -0.15) continue;
    const p = project(d), x = laneX(n.lane, p.s), r = (L.bottom / 11) * p.s;
    g.globalAlpha = n.state === 2 ? 0.3 : 1;
    g.fillStyle = "rgba(0,0,0,0.4)";
    g.beginPath(); g.ellipse(x, p.y + r * 0.35, r, r * 0.45, 0, 0, TAU); g.fill();
    g.fillStyle = LANES[n.lane];
    g.beginPath(); g.ellipse(x, p.y, r, r * 0.62, 0, 0, TAU); g.fill();
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.beginPath(); g.ellipse(x, p.y - r * 0.12, r * 0.45, r * 0.22, 0, 0, TAU); g.fill();
    g.globalAlpha = 1;
  }
}

function crowd(t, beat, energy) {
  const base = H + 6;
  const n = Math.ceil(W / 34) + 1;
  const jump = energy > 0.5 ? (energy - 0.5) * 2 : 0;
  for (let i = 0; i < n; i++) {
    const x = i * 34 + ((i * 13) % 11);
    const ph = beat * TAU + i * 0.7;
    const y = base - 28 - Math.max(0, Math.sin(ph)) * 14 * jump - ((i * 7) % 3) * 6 + (energy < 0.3 ? 6 : 0);
    g.fillStyle = `hsl(${(i * 47) % 40 + 10}, 30%, ${10 + (i % 3) * 4}%)`;
    if (energy > 0.7) {
      g.strokeStyle = g.fillStyle;
      g.lineWidth = 6;
      g.lineCap = "round";
      const up = Math.sin(ph) * 6;
      g.beginPath(); g.moveTo(x - 10, y + 22); g.lineTo(x - 16, y - 12 + up); g.moveTo(x + 10, y + 22); g.lineTo(x + 18, y - 14 - up); g.stroke();
    }
    g.beginPath(); g.arc(x, y, 13, 0, TAU); g.fill();
    g.fillRect(x - 18, y + 10, 36, 40);
  }
}

function effects(t) {
  // Crowd-surfer drifting across on outstretched hands.
  if (run.surfer) {
    const s = run.surfer, x = -40 + (s.t / 4) * (W + 80), y = H - 70 + Math.sin(s.t * 6) * 4;
    g.fillStyle = "#1a0c10";
    g.save(); g.translate(x, y); g.rotate(-0.15);
    g.fillRect(-30, -8, 60, 16); g.beginPath(); g.arc(38, -2, 10, 0, TAU); g.fill();
    g.restore();
  }
  for (const f of run.flying) {
    const k = Math.min(1, f.t / f.dur);
    const x = f.sx + (f.tx - f.sx) * k;
    const y = f.sy + (f.ty - f.sy) * k - Math.sin(k * Math.PI) * 140;
    const fade = f.landed ? 1 - (f.t - f.dur) / 1.2 : 1;
    g.save();
    g.globalAlpha = Math.max(0, fade);
    g.translate(x, y + (f.landed ? (f.t - f.dur) * 30 : 0));
    g.rotate(f.landed ? 0.3 : f.t * f.spin);
    drawThing(f.kind, f.landed);
    g.restore();
  }
  for (const s of run.sparks) {
    g.globalAlpha = Math.min(1, s.life * 3);
    g.fillStyle = s.color;
    g.fillRect(s.x - 2, s.y - 2, 4, 4);
  }
  g.globalAlpha = 1;
  g.textAlign = "center";
  if (run.shout) {
    const s = run.shout, y = H - 110;
    g.font = "900 18px system-ui, sans-serif";
    const w = g.measureText(s.text).width + 20;
    g.globalAlpha = Math.min(1, s.life * 2);
    g.fillStyle = "#fff";
    g.beginPath(); g.roundRect(s.x - w / 2, y - 22, w, 30, 10); g.fill();
    g.beginPath(); g.moveTo(s.x - 6, y + 8); g.lineTo(s.x + 6, y + 8); g.lineTo(s.x, y + 20); g.fill();
    g.fillStyle = "#c41f1f";
    g.fillText(s.text, s.x, y);
    g.globalAlpha = 1;
  }
}

function drawThing(kind, landed) {
  if (kind === "thong") {
    g.fillStyle = "#2a7bd6";
    g.beginPath(); g.ellipse(0, 0, 9, 20, 0, 0, TAU); g.fill();
    g.strokeStyle = "#ffd23a"; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-7, 2); g.lineTo(0, -10); g.lineTo(7, 2); g.stroke();
  } else if (kind === "stubby") {
    g.fillStyle = "#6b3a12";
    g.fillRect(-6, -8, 12, 20);
    g.fillRect(-3, -16, 6, 9);
    g.fillStyle = "#f2e0b0";
    g.fillRect(-6, -2, 12, 7);
  } else if (landed) {
    g.fillStyle = "#c98a45";
    g.beginPath(); g.ellipse(0, 4, 22, 7, 0, 0, TAU); g.fill();
    g.fillStyle = "#7a2a10";
    for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(rnd(-18, 18), rnd(0, 8), 3, 0, TAU); g.fill(); }
  } else {
    g.fillStyle = "#b5732f";
    g.beginPath(); g.ellipse(0, 0, 13, 9, 0, 0, TAU); g.fill();
    g.fillStyle = "#d9a35a";
    g.beginPath(); g.ellipse(0, -2, 11, 6, 0, 0, TAU); g.fill();
  }
}

let hudKey = "";
function hud() {
  const k = [run.score, run.combo, Math.round(run.crowd * 50), Math.round(songTime())].join();
  if (k === hudKey) return;
  hudKey = k;
  $("score").textContent = run.score.toLocaleString("en-AU");
  $("combo").textContent = run.combo > 1 ? run.combo : "";
  $("mult").textContent = run.combo > 1 ? `combo${run.multiplier > 1 ? ` ×${run.multiplier}` : ""}` : "";
  $("crowd").firstElementChild.style.width = `${run.crowd * 100}%`;
  $("progress").firstElementChild.style.width = `${clamp(songTime() / run.length, 0, 1) * 100}%`;
}

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, stage.maxEffectStepSec);
  last = now;
  if (mode === "play" && run && !run.done) { update(dt); hud(); }
  if ((capT -= dt) <= 0) $("caption").style.opacity = 0;
  render();
  requestAnimationFrame(frame);
}

resize();
menu();
requestAnimationFrame(frame);
progress.mount({
  hosts: [$("songs"), $("to-menu")],
  boards: Object.fromEntries(SONGS.map(s => [`${s.id}-v1`, s.title])),
  describe: d => SONGS.filter(s => d[s.id]).map(s => `${s.title}: ${d[s.id].score} (${d[s.id].stars}★)`).join(" · "),
  apply(d) {
    renderSongs();
    if (run?.done) {
      const best = d[run.song.id];
      $("res-best").textContent = best ? `Best: ${best.score.toLocaleString("en-AU")}` : "";
    }
  },
});
