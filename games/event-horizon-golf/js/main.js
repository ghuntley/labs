import { createProgress, lifecycle, storage, read } from '../../progress.js';
import { Renderer, PLAYER_COLORS } from './render.js';
import { Stage, Flight, courseAt } from './stage.js';
import { COURSE } from './course.js';
import { THEMES } from './themes.js';
import { FEEL, SIM } from './tuning.js';
import { simulate, launch, step, DT, launchSpeed, carrySec, angleToStep, stepToAngle, surfaceAt, defaultClub, puttPowerFor, puttRoll } from './physics.js';
import { HolePlay, scoreName, relPar, totals, strokePoints, STYLE, LOSS, POINTS, popcount } from './game.js';
import { search, pickRobust, solve, routeLeft } from './solver.js';
import { Sound } from './audio.js';
import { Arena, EMOTES, callsign } from './arena.js';
import { Uplink } from './net.js';
import { LIVE, CAUSES, PARS } from './round.js';
import { records, withHole, withTour } from './records.js';
import { clamp, ease } from './view.js';
import { drawOverlay, drawThumb } from './overlay.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
const colorCss = i => '#' + PLAYER_COLORS[i % 8].toString(16).padStart(6, '0');

// ------------------------------------------------------------------ prefs
const PREF_KEY = 'event-horizon-golf.prefs-v1', RUN_KEY = 'event-horizon-golf.run-v1';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const prefs = { muted: false, music: 0.6, sfx: 0.9, control: 'quick', guide: 'std', shake: reduced ? 0 : 0.6, flash: reduced ? 0.2 : 0.7, motion: !reduced, haptics: true, free: false, speed: 1, quality: 'auto', bots: 3, seen: 0 };
{
  const saved = read(PREF_KEY);
  if (saved && typeof saved === 'object') for (const k in prefs) if (typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
}
const savePrefs = () => { if (!TRAILER) storage.set(PREF_KEY, JSON.stringify(prefs)); };

// ------------------------------------------------------------------ boot
let R, stage, sound;
try {
  R = new Renderer($('scene'), { quality: TRAILER ? 'high' : params.get('q') || prefs.quality, preserve: TRAILER });
} catch (e) {
  console.warn(String(e));
  $('bootText').textContent = 'Event Horizon Golf needs WebGL 2. Try a current browser with hardware acceleration on.';
  document.querySelector('.spinner').hidden = true;
  document.body.dataset.screen = 'unsupported';
  await new Promise(() => {}); // nothing more to run without a renderer
}
if (TRAILER) { R.fixedDpr = Number(params.get('dpr')) || 1; R.forceMsaa = !params.has('nomsaa'); }
R.resize(true);
document.body.classList.toggle('lite', R.soft);
sound = TRAILER ? null : new Sound(prefs);
stage = new Stage(R, sound);
const overlay = $('overlay'), octx = overlay.getContext('2d');

const G = window.__ehg = { screen: 'boot', mode: null, phase: 'idle', play: null, arena: null, stage, R, prefs };

// ------------------------------------------------------------------ helpers
function text(id, s) { const n = typeof id === 'string' ? $(id) : id; s = String(s); if (n.textContent !== s) n.textContent = s; }
function show(id, on = true) { $(id).hidden = !on; }
function el(tag, cls, content) { const n = document.createElement(tag); if (cls) n.className = cls; if (content !== undefined) n.textContent = content; return n; }
function on(id, fn, cue = 'ui') { $(id).addEventListener('click', e => { if (cue) sound?.play(cue); fn(e); }); }
const isTouch = matchMedia('(pointer: coarse)').matches;
const metres = u => Math.round(u / 4);

function applyPrefs() {
  Object.assign(stage.comfort, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, haptics: prefs.haptics && isTouch });
  document.body.classList.toggle('calm', !prefs.motion);
  for (const b of document.querySelectorAll('.mute')) { b.querySelector('use').setAttribute('href', prefs.muted ? '#i-mute' : '#i-sound'); b.setAttribute('aria-label', prefs.muted ? 'Unmute' : 'Mute'); b.setAttribute('aria-pressed', String(prefs.muted)); }
  sound?.apply();
}
applyPrefs();

// ------------------------------------------------------------------ layout
function layout() {
  R.resize();
  const dpr = Math.min(devicePixelRatio || 1, 2);
  overlay.width = Math.round(R.cw * dpr); overlay.height = Math.round(R.ch * dpr);
  const portrait = R.ch > R.cw * 1.05;
  const short = R.ch < 520;
  const lift = G.nudging && portrait ? 50 : 0;
  const inset = TRAILER ? { l: 0, r: 0, t: 0, b: 0 } : portrait ? { l: 0, r: 0, t: G.arena ? 170 : 112, b: 76 + lift } : { l: 10, r: G.arena ? (short ? 120 : 190) : 10, t: short ? 56 : 76, b: short ? 50 : 62 };
  stage.setLayout(portrait && !TRAILER, inset);
  G.portrait = portrait;
}
addEventListener('resize', () => { layout(); if (G.screen !== 'play') stage.rig.apply(R); });

// ------------------------------------------------------------------ screens & modals
const SCREENS = ['title', 'hud', 'holeDone', 'final', 'pause'];
let modalStack = [];
function setScreen(name) {
  G.screen = name; document.body.dataset.screen = name;
  show('boot', false);
  show('title', name === 'title');
  show('hud', name === 'play' || name === 'done' || name === 'paused');
  show('holeDone', name === 'done');
  show('final', name === 'final');
  show('pause', name === 'paused');
  if (name !== 'play') { show('tally', false); cancelDrag(); }
  $('hud').inert = name !== 'play';
}
function openModal(id) { if (!modalStack.includes(id)) modalStack.push(id); show(id); cancelDrag(); setTimeout(() => $(id).querySelector('button:not([hidden]), input')?.focus({ preventScroll: true }), 30); syncModalFlag(); }
function closeModal(id = modalStack[modalStack.length - 1]) {
  if (!id) return;
  modalStack = modalStack.filter(m => m !== id); show(id, false);
  if (id === 'friends' && G.lobby) leaveLobby();
  syncModalFlag();
}
function syncModalFlag() { document.body.dataset.modal = modalStack[modalStack.length - 1] || ''; for (const s of SCREENS) $(s).inert = modalStack.length > 0 || (s === 'hud' && G.screen !== 'play'); }
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => { sound?.play('back'); closeModal(b.closest('section').id); }));
for (const id of ['settings', 'help', 'select']) $(id).addEventListener('click', e => { if (e.target.id === id) closeModal(id); });

// ------------------------------------------------------------------ progress & network
const progress = TRAILER ? { data: records.initial, mount() {}, start() {}, finish() {}, checkpoint() {}, menu() {}, hold() {} } : createProgress('event-horizon-golf', records);
let uplink = null, client = null;

function refreshTitle() {
  const run = loadRun(), d = progress.data;
  text('tourLabel', run ? 'Continue tour' : 'Tee off');
  text('tourSub', run ? `Hole ${run.card.length + 1} of 9 · ${relPar(totals(run.card, COURSE).rel)}` : d.tour ? `Solo tour · best ${d.tour.toLocaleString()} pts` : 'Solo tour · 9 holes · par ' + PARS.reduce((a, b) => a + b));
}
function loadRun() {
  const r = read(RUN_KEY);
  if (!r || !Array.isArray(r.card) || !r.card.length || r.card.length >= 9) return null;
  if (!r.card.every(h => h && Number.isInteger(h.strokes) && h.strokes >= 1 && h.strokes <= 9 && Number.isInteger(h.points) && h.points >= 0 && h.points <= 2000)) return null;
  return r;
}
const saveRun = () => storage.set(RUN_KEY, JSON.stringify(G.mode === 'tour' && G.card.length && G.card.length < 9 ? { card: G.card, assisted: G.assisted } : null));

// ------------------------------------------------------------------ title / attract
function toTitle() {
  leaveGame();
  setScreen('title');
  const t = $('title'); t.classList.remove('enter'); void t.offsetWidth; t.classList.add('enter');
  refreshTitle(); text('titleNote', '');
  progress.menu();
  startAttract(G.attractHole ?? 0);
}
function startAttract(i) {
  G.attract = { i, t: 0, shots: [], wait: 1 };
  stage.quiet = true; stage.rig.yaw = 0; stage.load(i); R.setTilt(0.5);
  stage.camMode = 'free';
  // a few precomputed beauty shots
  const c = stage.c;
  const res = solve(c, c.tee, { angles: 60, powers: 8, refine: 2, style: 60 });
  G.attract.pool = res.filter(r => r.state !== 'lost').filter((r, k) => k % 3 === 0).slice(0, 12).map(r => r.shot);
  for (let k = 0; k < 3; k++) { const a = stage.addActor(k, ''); a.tinted = true; a.mode = 'hidden'; }
}
function updateAttract(dt) {
  const A = G.attract; A.t += dt;
  const c = stage.c, b = c.bodies[0];
  const portrait = R.ch > R.cw;
  const ang = -1.9 + A.t * 0.035 * (prefs.motion ? 1 : 0);
  const dist = portrait ? 1500 : 1050, h = portrait ? 420 : 250;
  const at = [b.x, b.y, 10];
  stage.rig.override = { eye: [b.x + Math.cos(ang) * dist, b.y + Math.sin(ang) * dist, h + Math.sin(A.t * 0.1) * 30], at, fov: 0.75, shiftX: portrait ? 0 : -0.42, shiftY: portrait ? -0.5 : -0.05 };
  // keep the disk dramatic from this low angle
  R.holeTilt[0] = [Math.cos(ang + 2.6) * 0.12, Math.sin(ang + 2.6) * 0.12, 0.99];
  stage.scene.grid = 0.55; stage.scene.noFlag = false;
  A.wait -= dt;
  if (A.wait <= 0 && A.pool.length) {
    A.wait = 2.6;
    const a = stage.actors.find(x => x.mode !== 'fly');
    if (a) { const s = A.pool[Math.floor(Math.random() * A.pool.length)]; a.place(c, c.tee.x, c.tee.y, stepToAngle(s.a)); A.shots.push(new Flight(stage, a, c.tee, s)); a.g.vis = 0; a.trailW = 2.2; }
  }
  runFlights(A, dt, f => { f.actor.mode = 'hidden'; });
  for (const a of stage.actors) a.g.vis = 0;
}
function runFlights(A, dt, done) {
  A.acc = (A.acc || 0) + dt;
  let n = 0;
  while (A.acc >= DT && n++ < 30) { A.acc -= DT; for (const f of A.shots) if (!f.step() && !f.over) { f.over = true; done(f); } }
  if (n >= 30) A.acc = 0;
  A.shots = A.shots.filter(f => !f.over);
}

// ------------------------------------------------------------------ game lifecycle
function leaveGame(keepRoom) {
  if (!keepRoom) uplink?.leave();
  G.arena = null; G.play = null; G.mode = null; G.phase = 'idle'; G.lobby = false; G.rivals = new Map();
  if (G.holdFade) { G.holdFade = false; $('fade').classList.remove('on'); }
  G.spectate = false; G.queuedSwing = false; G.hintAt = 0; G.hintJob = null; G.settle = null; G.wasAiming = false; G.sideKey = ''; G.tallied = '';
  for (const k of ['live', 'phase', 'mode']) delete document.body.dataset[k];
  if (G.nudging) setNudging(false); show('emotes', false); show('tip', false);
  stage.me = null; stage.extra = []; stage.reticle = null; stage.preview = null; stage.timeScale = 1; stage.wide = false;
  show('intro', false); show('tally', false); $('banner').className = ''; $('feed').replaceChildren(); $('toasts').replaceChildren();
  document.body.classList.remove('multi');
  clearTimeout(G.timer); G.later = [];
  sound?.motion(0, 0, false); if (sound) sound.intensity = 0.25;
}
function later(sec, fn) { G.later.push({ t: sec, fn }); }
G.later = []; G.rivals = new Map();

function enterGame(mode) {
  leaveGame(mode === 'match');
  G.attract = null; G.mode = mode; stage.quiet = false; stage.rig.override = null; stage.scene.grid = 1; stage.camMode = 'auto';
  G.assisted = false;
  setScreen('play');
  const multi = mode === 'live' || mode === 'match';
  document.body.classList.toggle('multi', multi);
  show('side', multi); show('btnEmote', multi); show('btnHint', !multi);
  show('btnRestart', !multi); show('btnConcede', true);
  text('btnRestart', mode === 'tour' ? 'Restart tour' : 'Restart hole');
  $('btnView').setAttribute('aria-pressed', 'false');
  layout();
  if (sound) sound.intensity = multi ? 0.6 : 0.4;
}

function startTour(fresh) {
  const run = fresh ? null : loadRun();
  enterGame('tour');
  G.card = run ? run.card : []; G.assisted = !!run?.assisted;
  if (run) progress.hold(); else { storage.set(RUN_KEY, 'null'); progress.start('tour-v1'); }
  G.ranked = !run;
  startHole(G.card.length);
}
function startPractice(i) { enterGame('practice'); G.card = []; progress.hold(); startHole(i); }

function startHole(i, opts = {}) {
  G.later = []; G.hole = i; G.rivals = new Map();
  cancelDrag();
  stage.load(i); layout(); stage.overview(true);
  document.documentElement.style.setProperty('--accent', THEMES[COURSE[i].theme].accent);
  const solo = !G.arena;
  const play = G.play = new HolePlay(stage.c, { penalty: solo && prefs.free ? 0 : 1 });
  if (solo && (prefs.free || prefs.speed < 1)) G.assisted = true;
  G.styles = []; G.fails = 0; G.idle = 0; G.hint = null; G.hintJob = null; G.lastShot = null; G.acc = 0; G.clock = 0; G.fast = false; G.hintAt = 0; G.queuedSwing = false; G.settle = null; G.wasAiming = false;
  stage.moteChain = 0;
  const col = G.arena?.self?.col ?? 0;
  const me = stage.me = stage.addActor(col, 'You');
  me.tinted = !!G.arena;
  me.place(stage.c, play.lie.x, play.lie.y, stage.faceCup(play.lie.x, play.lie.y));
  resetAim();
  $('motes').replaceChildren(...stage.c.motes.map(() => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.innerHTML = '<use href="#i-gem"/>'; return s; }));
  $('btnHint').classList.remove('glow');
  show('tally', false); show('tip', false); $('banner').className = '';
  setScreen('play');
  G.holeNo = G.arena?.w.limit ? G.arena.w.idx + 1 : i + 1;
  text('hHole', G.holeNo); text('hName', COURSE[i].name); text('hPar', `Par ${COURSE[i].par}`);

  // intro sweep
  const quick = opts.quick || !prefs.motion;
  G.phase = 'intro'; G.introT = 0; G.introLen = quick ? 0.01 : G.arena ? 1.6 : FEEL.introSec + 0.6;
  text('iKicker', `${THEMES[COURSE[i].theme].name} · Hole ${G.holeNo}${G.arena?.w.limit ? ` of ${G.arena.w.limit}` : ''}`); text('iTitle', COURSE[i].name);
  text('iPar', `Par ${COURSE[i].par}`); text('iTip', COURSE[i].tip);
  $('intro').classList.remove('out'); show('intro', !quick);
  if (!quick) sound?.play('start');
  hud();
  if (quick) endIntro();
}
function endIntro() {
  if (G.phase !== 'intro') return;
  stage.rig.override = null;
  $('intro').classList.add('out'); later(0.3, () => { if (G.phase !== 'intro') show('intro', false); });
  G.phase = G.spectate ? 'wait' : 'aim';
  stage.updateCamera(0); stage.rig.x = stage.rig.goal.x; stage.rig.y = stage.rig.goal.y; stage.rig.dist = stage.rig.goal.dist;
  stage.rig.apply(R);
  coach();
  hud();
}
function updateIntro(dt) {
  G.introT += dt;
  const u = clamp(G.introT / G.introLen, 0, 1);
  // glide from a low hero angle behind the cup up to the play view
  stage.rig.override = null; stage.camMode = 'auto';
  const saveT = stage.rig.trauma;
  stage.updateCamera(1); stage.rig.x = stage.rig.goal.x; stage.rig.y = stage.rig.goal.y; stage.rig.dist = stage.rig.goal.dist; stage.rig.trauma = saveT; stage.rig.apply(R, 0);
  const endEye = R.cam.eye, endAt = R.cam.at;
  const c = stage.c, b = c.bodies.find(x => x.kind === 'hole') || c.bodies[0] || { x: 0, y: 0 };
  const base = Math.atan2(c.cup.y - c.tee.y, c.cup.x - c.tee.x);
  const a0 = base + 2.4 - u * 0.5;
  const hx = (b.x + c.cup.x) / 2 * 0.6 + b.x * 0.4, hy = (b.y + c.cup.y) / 2 * 0.6 + b.y * 0.4;
  const e0 = [hx + Math.cos(a0) * 900, hy + Math.sin(a0) * 900, 260];
  const k = ease.inOut(clamp((u - 0.35) / 0.65, 0, 1));
  const mix = (p, q) => p.map((v, j) => v + (q[j] - v) * k);
  if (u > 0.72) $('intro').classList.add('out');
  // blend the projection shift in as we arrive
  const sh = { x: -((stage.rig.inset.l - stage.rig.inset.r) / R.cw) * k, y: -((stage.rig.inset.b - stage.rig.inset.t) / R.ch) * k };
  stage.rig.override = { eye: mix(e0, endEye), at: mix([hx, hy, 0], endAt), fov: 0.8 + (stage.rig.fov - 0.8) * k, shiftX: sh.x || 1e-9, shiftY: sh.y };
  if (u >= 1) endIntro();
}

// ------------------------------------------------------------------ coaching
function tip(msg, sec = 0) {
  const t = $('tip'); clearTimeout(G.tipT);
  if (!msg) { t.hidden = true; return; }
  t.innerHTML = msg; t.hidden = false;
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  if (sec) G.tipT = setTimeout(() => (t.hidden = true), sec * 1000);
}
function coach() {
  const p = G.play; if (!p || G.spectate) return;
  const newbie = !(prefs.seen & 1);
  if (G.arena) { if (p.strokes === 0 && !(prefs.seen & 8)) { tip('Everyone tees off at once. Balls lost to the black hole make it stronger for all. Snag the <b style="color:#ffc56b">golden star</b>!', 7); prefs.seen |= 8; savePrefs(); } return; }
  if (p.strokes === 0 && G.hole === 0 && (newbie || G.mode === 'practice')) tip(isTouch ? '<b>Touch and pull back</b> anywhere, then let go to swing.' : '<b>Click and drag back</b> anywhere, then release to swing. Or use <kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> and <kbd>Space</kbd>.');
  else if (p.club === 1 && !(prefs.seen & 2)) { tip('On the green you putt. A firm roll drops; too firm lips out.', 5); prefs.seen |= 2; savePrefs(); }
  else if (p.surface === 'space' && !(prefs.seen & 4)) { tip('Anchored in open space. Inside the dashed ring your anchor can’t hold.', 5); prefs.seen |= 4; savePrefs(); }
  else if (p.surface === 'sand') tip('In the sand: 30% less power.', 3);
  else if (p.strokes === 0 && G.hole > 0 && !(prefs.seen & (256 << G.hole))) { tip(COURSE[G.hole].tip, 7); prefs.seen |= 256 << G.hole; savePrefs(); }
}

// ------------------------------------------------------------------ aiming
const aim = G.aim = { a: 0, p: 0, active: false, set: false, pv: null, key: '' };
function resetAim() {
  const p = G.play;
  aim.a = stage.faceCup(p.lie.x, p.lie.y); aim.p = p.club === 1 ? puttGuess() : 600; aim.active = false; aim.set = false; aim.pv = null; aim.key = '';
  if (G.lastShot && G.lastShot.lost) { aim.a = stepToAngle(G.lastShot.a); aim.p = G.lastShot.p; }
  stage.me.aim = aim.a; stage.me.power = 0; stage.me.club = p.club;
  stage.preview = null; stage.reticle = null;
}
function puttGuess() { const p = G.play, c = p.c; return p.club === 1 && defaultClub(c, p.lie.x, p.lie.y) === 1 ? clamp(puttPowerFor(Math.hypot(c.cup.x - p.lie.x, c.cup.y - p.lie.y) * 0.9), 60, 1000) : 350; }
const curTick = () => (G.arena ? G.arena.tick : Math.floor(G.clock * SIM.stepHz));
const curMass = () => (G.arena ? G.arena.mass : 0);
function shotNow() { return { a: angleToStep(aim.a), p: clamp(Math.round(aim.p), 1, 1000), k: G.play.club, t: curTick(), m: curMass(), s: -1 }; }

function verdict(b) {
  const c = stage.c;
  if (b.state === 'sunk') return ['In the cup!', 'gold'];
  if (b.state === 'lost') return [{ horizon: '✕ Event horizon', space: '✕ Into the void', orbit: '✕ Lost in orbit', jet: '✕ Pulsar beam', star: '✕ Burned up' }[b.cause], 'bad'];
  if (b.state !== 'rest') return ['Long flight…', ''];
  if (b.isl < 0) return ['Open space', ''];
  const s = surfaceAt(c, b.isl, b.x, b.y);
  if (s === 'sand') return ['Bunker', 'bad'];
  if (b.isl === c.cupIsland) return [`On the green · ${metres(Math.hypot(b.x - c.cup.x, b.y - c.cup.y))} m left`, 'good'];
  return [s === 'ice' ? 'Ice' : s === 'tee' ? 'Tee' : 'Fairway', s === 'ice' ? '' : 'good'];
}
const carryGuess = () => launchSpeed(aim.p, 0, G.play.surface) * carrySec(aim.p, G.play.surface);
// How much of the predicted path the guide reveals.
function guide(b) {
  const g = G.arena && prefs.guide === 'full' ? 'std' : prefs.guide;
  const putt = G.play.club === 1;
  const upto = sec => { const i = Math.floor(sec * 10); return i < b.marks.length ? b.marks[i] : Infinity; };
  if (g === 'full') return { limit: Infinity, kind: 'full' };
  if (putt) return g === 'short' ? { limit: b.total * 0.4, kind: 'part' } : { limit: Infinity, kind: 'putt' };
  if (g === 'short') return { limit: upto(FEEL.previewShortSec), kind: 'part' };
  const cap = upto(FEEL.previewStdSec);
  if (b.landLen >= 0 && b.landLen <= cap) {
    if (b.landIsl < 0 && b.state === 'rest') return { limit: Infinity, kind: 'full' };
    return { limit: Math.min(b.total, b.landLen + FEEL.previewRollU), kind: 'land' };
  }
  return cap >= b.total ? { limit: Infinity, kind: 'full' } : { limit: cap, kind: 'part' };
}

function computePreview(lie, shot) {
  // Same stepping as simulate(), recording distance per tenth of a second.
  const c = stage.c, b = launch(c, lie, { ...shot, got: G.play?.got || 0 });
  const path = [b.x, b.y], modes = [b.club ? 2 : 0], marks = [0];
  let len = 0; b.landLen = -1; b.landIsl = -1;
  while (b.state === 'live') {
    const mode = b.mode, pc = b.portals, x = b.x, y = b.y;
    step(c, b);
    const m = b.mode === 'fly' ? 0 : b.mode === 'fall' ? 1 : 2;
    if (b.portals !== pc) { path.push(NaN, NaN, b.x, b.y); modes.push(m, m); }
    else { len += Math.hypot(b.x - x, b.y - y); if (b.n % 3 === 0 || b.state !== 'live' || mode !== b.mode) { path.push(b.x, b.y); modes.push(m); } }
    if (b.landLen < 0 && b.landAt > 0) { b.landLen = len; b.landIsl = b.mode === 'roll' ? b.isl : -1; }
    else if (b.landLen >= 0 && b.landIsl < 0 && b.mode === 'roll') b.landIsl = b.isl; // slid off the anchor onto turf
    if (b.n % 12 === 0) marks.push(len);
  }
  b.path = path; b.modes = modes; b.marks = marks; b.total = len;
  return b;
}

function setNudging(on) { G.nudging = on; document.body.dataset.aim = on ? 'set' : ''; document.body.classList.toggle('nudging', on); layout(); }
function updateAim(dt) {
  const p = G.play, me = stage.me;
  const live = G.phase === 'aim' && (aim.active || aim.set);
  const nudging = G.phase === 'aim' && aim.set && !aim.active;
  show('aimInfo', live); show('nudge', nudging);
  // Make room for the fine-aim row so it never hides the ball.
  if (nudging !== !!G.nudging && !aim.drag) setNudging(nudging);
  if (live !== G.aimingShown) { G.aimingShown = live; document.body.classList.toggle('aiming', live); }
  if (!live) { stage.preview = null; stage.reticle = null; me.power = 0; if (G.phase === 'aim') me.aim = aim.a; return; }
  const shot = shotNow();
  if (G.hintAt && stage.c.dynamic) { if (!G.queuedSwing) rollHint(); shot.t = G.hintAt; }
  const tq = stage.c.dynamic ? Math.floor(shot.t / 4) : 0;
  const key = `${shot.a},${shot.p},${shot.k},${shot.m},${tq},${prefs.guide}`;
  if (key !== aim.key) {
    aim.key = key;
    const b = aim.pv = computePreview(p.lie, shot);
    const gd = guide(b), full = gd.kind === 'full' || (gd.kind === 'part' && gd.limit >= b.total);
    aim.opts = { limit: full ? Infinity : gd.limit, verdict: full, color: [1.3, 1.3, 1.35], land: gd.kind === 'land', cut: gd.kind !== 'full' };
    let v = '', cls = '';
    if (full) [v, cls] = verdict(b);
    else if (gd.kind === 'land') {
      const s = surfaceAt(stage.c, b.landIsl, b.landX, b.landY);
      [v, cls] = s === 'sand' ? ['Into the bunker', 'bad'] : b.landIsl === stage.c.cupIsland ? ['Finds the green', 'good'] : [s === 'ice' ? 'Onto the ice' : 'Finds the fairway', s === 'ice' ? '' : 'good'];
    } else if (gd.kind === 'putt') {
      [v, cls] = b.state === 'lost' ? ['✕ Off the edge', 'bad'] : [`Roll ≈ ${Math.max(1, metres(puttRoll(shot.p)))} m`, ''];
    } else if (gd.kind === 'part') v = G.play.club ? '' : `Carry ≈ ${metres(carryGuess())} m`;
    if (gd.kind !== 'part' && b.slings && !v.startsWith('✕')) v = `Slingshot · ${v}`;
    text('verdict', v); $('verdict').className = cls;
    const notch = Math.floor(shot.p / 50);
    if (notch !== aim.notch) { aim.notch = notch; sound?.play('tick', shot.p / 1000); }
  }
  stage.preview = aim.pv; stage.previewOpts = aim.opts;
  stage.reticle = { x: p.lie.x, y: p.lie.y, ang: aim.a, p: aim.p / 1000, col: [1.3, 1.3, 1.3] };
  me.aim = aim.a; me.power = aim.p / 1000; me.club = p.club;
  $('powerFill').style.width = `${aim.p / 10}%`; text('powerText', `${Math.round(aim.p / 10)}%`);
}

// ------------------------------------------------------------------ shooting
function canShoot() { return G.screen === 'play' && G.phase === 'aim' && !modalStack.length && G.play && !G.play.done; }
function shoot(shot = shotNow()) {
  if (!canShoot()) return false;
  const p = G.play;
  if (G.arena) { shot = { ...shot, comet: !G.arena.cometBy && !!stage.c.comet }; if (G.arena.w.phase !== 'play') return false; }
  const b = p.hit(shot);
  if (!b) return false;
  G.phase = 'fly'; G.acc = 0; G.hintAt = 0; G.queuedSwing = false; aim.active = aim.set = false; aim.drag = null;
  stage.preview = null; stage.reticle = null; stage.extra = []; G.hint = null; G.hintJob = null; G.idle = 0;
  $('btnHint').classList.remove('glow');
  stage.me.g.face = stepToAngle(shot.a); stage.me.snapGolfer();
  stage.onStrike(stage.me, b, shot.p / 1000);
  G.lastShot = { ...shot };
  // lookahead for drama: will this drop in the cup from range, or skim the abyss?
  G.fore = b.club === 0 ? simulate(stage.c, p.from, p.shot) : null;
  G.slowDone = false;
  if (!(prefs.seen & 1) && !G.arena) { prefs.seen |= 1; savePrefs(); }
  tip(b.club === 0 && !(prefs.seen & 16) && !G.arena && p.strokes >= 1 && G.hole <= 1 ? (isTouch ? 'Tap <b>Drop</b> to stop the ball early.' : 'Press <kbd>Space</kbd> to <b>drop</b> the ball early.') : '');
  if (b.club === 0 && !$('tip').hidden) { prefs.seen |= 16; savePrefs(); G.tipT = setTimeout(() => show('tip', false), 3500); }
  G.arena?.shotStarted(p);
  if (sound) sound.intensity = G.arena ? 0.8 : 0.6;
  bumpEl('hStrokes');
  hud();
  return true;
}
function bumpEl(id) { const n = $(id); n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); }

function tryDrop() {
  if (G.phase !== 'fly' || !G.play.ball) return;
  const r = G.play.pressDrop();
  if (r === 'now') dropped();
  if (r !== 'no') return;
  sound?.play('deny'); const n = $('btnDrop'); n.classList.remove('nope'); void n.offsetWidth; n.classList.add('nope');
}

function dropped() { G.arena?.shotDropped(G.play, G.play.ball.dropAt); G.fore = null; }

function stepPlay(dt) {
  const p = G.play;
  G.acc += dt;
  let n = 0;
  const maxSteps = FEEL.maxCatchUpSteps * (G.fast ? 3 : 1) * 2;
  while (G.acc >= DT && G.phase === 'fly') {
    if (n++ > maxSteps) { G.acc = 0; break; }
    G.acc -= DT;
    const b = p.ball;
    const queued = p.dropBuffer > 0;
    const out = p.tick();
    if (queued && b.dropAt >= 0 && !out) dropped();
    stage.me.sample(b);
    for (const e of b.events) {
      if (e.type === 'mote') markMotes(b.motes);
      if (e.type === 'comet' && G.arena) { p.comet = true; G.arena.claimComet(p); }
      stage.onEvent(stage.me, e, b);
    }
    b.events.length = 0;
    if (!G.slowDone && G.fore && !G.arena) {
      const left = (G.fore.n - b.n) * DT;
      if (G.fore.state === 'sunk' && left < 0.45 && b.dist > 250) { G.slowDone = true; stage.slowmo(1.1, 0.35); }
    }
    if (out) { finishShot(out); break; }
  }
}

function finishShot(out) {
  const p = G.play, me = stage.me, b = out.ball;
  G.fast = false; G.phase = 'settle';
  if (sound) sound.intensity = G.arena ? 0.6 : 0.4;
  show('tip', false);
  if (G.arena) {
    if (p.comet && G.arena.cometBy && G.arena.cometBy !== G.arena.me) p.comet = false;
    if (p.comet) out.comet = true;
    G.arena.shotEnded(p, out);
  }
  G.lastShot.lost = out.state === 'lost';
  markMotes(p.got);
  if (out.state === 'lost') {
    stage.onLost(me, b); G.fails++;
    stage.moteChain = popcount(p.got);
    const [t, why] = LOSS[out.cause] || LOSS.space;
    banner(out.penalty ? `+${out.penalty} stroke penalty` : 'No penalty', t, why, 'bad', 1.9);
    if (G.fails >= 2 && !G.arena) $('btnHint').classList.add('glow');
  } else {
    out.style.forEach((k, i) => { G.styles.push(k); later(0.15 + i * 0.35, () => { toast(STYLE[k].label, out.gained ? `+${STYLE[k].pts}` : ''); sound?.play('style', i); }); });
    if (out.state === 'sunk') {
      const d = p.strokes - p.c.par, grade = p.strokes === 1 ? 3 : d < 0 ? 2 : d === 0 ? 1 : 0;
      stage.onSink(me, b, grade);
      banner(`Hole ${G.holeNo} · ${p.strokes} stroke${p.strokes > 1 ? 's' : ''}`, scoreName(p.strokes, p.c.par), '', grade >= 2 ? 'epic' : '', grade >= 2 ? 2.8 : 2.2);
    } else {
      stage.onRest(me, b);
      const before = Math.hypot(out.from.x - p.c.cup.x, out.from.y - p.c.cup.y), after = Math.hypot(b.x - p.c.cup.x, b.y - p.c.cup.y);
      if (after > before - 40 && b.club === 0) { if (++G.fails >= 2 && !G.arena) $('btnHint').classList.add('glow'); }
    }
  }
  hud();
  if (out.done) {
    if (!p.sunk) later(out.state === 'lost' ? 1.6 : 0.4, () => banner('Stroke limit', 'Picked up', `Scored as ${p.strokes}. On to the next.`, 'bad', 1.8));
    G.phase = 'over';
    const wait = p.sunk ? (p.strokes < p.c.par || p.strokes === 1 ? FEEL.sinkBigSec : FEEL.sinkSec) : FEEL.sinkBigSec + 0.4;
    if (G.arena) { later(1.5, () => { G.phase = 'wait'; stage.me.g.cheer = 0; if (stage.me.mode === 'gone') stage.me.mode = 'hidden'; tip(G.arena && 'Waiting for the others…'); hud(); }); }
    else later(wait, holeComplete);
    return;
  }
  const settle = G.settle = () => {
    if (G.settle !== settle) return;
    G.settle = null;
    const a = stage.me;
    if (out.state === 'lost') { a.place(stage.c, p.lie.x, p.lie.y, stepToAngle(G.lastShot.a), false); a.g.face = a.aim; sound?.play('respawn'); stage.fx.ring(a.x, a.y, 4, 50, 8, [1, 1, 1], 0.4, 3); }
    else { const f = a.g.face; a.place(stage.c, p.lie.x, p.lie.y, f, false); a.appear = 1; a.g.vis = 0.01; if (Math.hypot(a.g.x - a.x, a.g.y - a.y) < 60) a.g.vis = 1; a.g.face = stage.faceCup(a.x, a.y); }
    G.phase = 'aim'; resetAim(); coach(); hud();
    if (G.fails === 3 && !G.arena) tip(isTouch ? 'Stuck? Tap the bulb for a caddie hint.' : 'Stuck? Press <kbd>H</kbd> for a caddie hint.', 5);
  };
  later(out.state === 'lost' ? FEEL.lossSec : FEEL.settleSec, settle);
}
// An eager player can cut the pause after a shot short.
function hurrySettle() { if (G.phase === 'settle' && G.settle && stage.me.t > 0.15) G.settle(); }

function banner(k, t, s, cls = '', dur = 2) {
  const n = $('banner'); text('bKicker', k); text('bTitle', t); text('bText', s);
  n.className = ''; void n.offsetWidth; n.style.setProperty('--dur', dur + 's'); n.className = `show ${cls}`;
}
function toast(t, pts) {
  const n = el('div', 'toast', t); if (pts) n.append(el('b', '', pts));
  $('toasts').append(n); while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  setTimeout(() => n.remove(), 2500);
}
function markMotes(got) { [...$('motes').children].forEach((m, i) => m.classList.toggle('on', !!(got & (1 << i)))); }

// ------------------------------------------------------------------ hint
function requestHint() {
  if (G.arena || !canShoot()) { sound?.play('deny'); return; }
  if (G.hintJob) return;
  if (G.hint) { useHint(); return; }
  planHint(false);
}
function planHint(auto) {
  const t = curTick() + (stage.c.dynamic ? Math.round((auto ? 0.8 : FEEL.hintLeadSec) * SIM.stepHz) : 0);
  G.hintJob = { auto, gen: search(stage.c, G.play.lie, { t, club: G.play.club, angles: 90, powers: 12, modest: true }) };
  tip(G.play.club ? 'Your caddie is reading the green…' : 'Your caddie is plotting a trajectory…');
}
function pumpHint() {
  if (!G.hintJob) return;
  const t0 = performance.now();
  while (performance.now() - t0 < 8) {
    const r = G.hintJob.gen.next();
    if (r.done) {
      const auto = G.hintJob.auto;
      G.hint = { ...pickRobust(stage.c, G.play.lie, r.value).shot }; G.hintJob = null;
      if (auto) { G.hintAt = G.hint.t; aim.a = stepToAngle(G.hint.a); aim.p = G.hint.p; aim.set = true; aim.key = ''; G.queuedSwing = true; return; }
      useHint();
      return;
    }
  }
}
// Moving courses repeat on one period, so a missed moment comes round again.
function cycleTicks() {
  const c = stage.c, ps = [...c.bodies, ...c.rocks].filter(o => o.orbit).map(o => o.orbit.period).concat(c.jets.map(j => (j.on ? 0 : j.period)));
  return ps.length && ps.every(p => p && Math.abs(p) === Math.abs(ps[0])) ? Math.round(Math.abs(ps[0]) * SIM.stepHz) : 0;
}
function rollHint() {
  const now = curTick(), cyc = cycleTicks();
  if (G.hintAt >= now - 2 || !cyc) return;
  G.hintAt += Math.ceil((now - G.hintAt) / cyc) * cyc;
}
function useHint() {
  const h = G.hint;
  aim.a = stepToAngle(h.a); aim.p = h.p; aim.set = true; aim.key = '';
  G.play.club = h.k;
  if (stage.c.dynamic) {
    G.hintAt = h.t || 1; rollHint();
    if (G.hintAt < curTick() - 2) { G.hintAt = 0; G.hint = null; return planHint(false); }
    tip('Caddie’s line set. Press Swing and your caddie times the release.', 4);
  } else { G.hintAt = 0; tip(isTouch ? 'Caddie’s line set. Tap Swing, or adjust it.' : 'Caddie’s line set. Press <kbd>Space</kbd> to swing or adjust it.', 4); }
  hud();
}

// ------------------------------------------------------------------ hole end (solo)
function scorecard(card, upto = 9, cur = -1) {
  const t = el('table', 'score');
  const row = (label, cells, cls, tot) => { const tr = el('tr', cls); tr.append(el(cls === 'h' ? 'th' : 'td', '', label)); cells.forEach((c, i) => { const td = el(cls === 'h' ? 'th' : 'td', i === cur ? 'cur' : ''); if (c instanceof Node) td.append(c); else td.textContent = c; tr.append(td); }); tr.append(el(cls === 'h' ? 'th' : 'td', 'tot', tot)); t.append(tr); };
  const idx = [...Array(upto).keys()];
  row('Hole', idx.map(i => i + 1), 'h', 'Tot');
  row('Par', idx.map(i => COURSE[i].par), '', PARS.reduce((a, b) => a + b));
  row('You', idx.map(i => { const h = card[i]; if (!h) return '·'; const d = h.strokes - COURSE[i].par; return el('i', d <= -2 ? 'u2' : d === -1 ? 'u1' : d === 1 ? 'o1' : d >= 2 ? 'o2' : '', h.strokes); }), 'me', totals(card, COURSE).strokes || '');
  return t;
}
function countUp(node, to, dur = 0.7) {
  const t0 = performance.now(); let lastTick = 0;
  node.dataset.v = to;
  const f = now => {
    if (node.dataset.v != to) return;
    const u = clamp((now - t0) / (dur * 1000), 0, 1), v = Math.round(to * ease.out(u));
    node.textContent = v.toLocaleString();
    if (u < 1) { if (now - lastTick > 60 && to) { sound?.play('tally', Math.floor(u * 20)); lastTick = now; } requestAnimationFrame(f); }
  };
  node.textContent = '0'; requestAnimationFrame(f);
}
function holeComplete() {
  const p = G.play; if (!p || G.phase === 'carded') return;
  G.phase = 'carded';
  const res = { strokes: p.strokes, points: p.points, sunk: p.sunk };
  const prevBest = progress.data.holes[G.hole];
  if (!G.assisted) progress.checkpoint(withHole(progress.data, G.hole, p.strokes, p.sunk));
  if (G.mode === 'tour') { G.card[G.hole] = res; saveRun(); }
  text('dKicker', `Hole ${G.hole + 1} · ${COURSE[G.hole].name}`);
  text('dTitle', scoreName(p.strokes, p.c.par, p.sunk));
  const best = !G.assisted && p.sunk && prevBest && p.strokes < prevBest;
  text('dSub', `${p.strokes} stroke${p.strokes > 1 ? 's' : ''} on a par ${p.c.par}${best ? ' · New personal best!' : prevBest ? ` · Best ${prevBest}` : ''}`);
  const rows = [[p.sunk ? scoreName(p.strokes, p.c.par).replace('!', '') : 'Did not finish', strokePoints(p.strokes, p.c.par, p.sunk)]];
  const m = popcount(p.got); if (m) rows.push([`Star shards × ${m}`, m * POINTS.mote]);
  if (p.style) rows.push([[...new Set(G.styles)].map(k => STYLE[k].label).join(', '), p.style]);
  $('dRows').replaceChildren(...rows.map(([k, v], i) => { const d = el('div'); d.style.animationDelay = `${0.1 + i * 0.12}s`; d.append(el('dt', '', k), el('dd', '', `+${v}`)); return d; }));
  $('dCard').replaceChildren(...(G.mode === 'tour' ? [scorecard(G.card, 9, G.hole)] : []));
  const last = G.hole === COURSE.length - 1;
  text('btnNext', G.mode === 'tour' ? (last ? 'See final card' : 'Next hole') : last ? 'Back to first hole' : 'Next hole');
  show('btnRetry', G.mode === 'practice');
  $('banner').className = '';
  setScreen('done');
  countUp($('dPoints'), p.points);
  setTimeout(() => $('btnNext').focus({ preventScroll: true }), 50);
}
function nextHole() {
  if (G.screen !== 'done') return;
  if (G.mode === 'tour' && G.card.length >= 9) return tourComplete();
  transition(() => startHole((G.hole + 1) % 9));
}
function transition(fn) {
  if (G.fading) return; G.fading = true;
  $('fade').classList.add('on');
  setTimeout(() => { G.fading = false; try { fn(); } finally { requestAnimationFrame(() => $('fade').classList.remove('on')); } }, prefs.motion ? 240 : 0);
}
function tourComplete() {
  const T = totals(G.card, COURSE), prev = progress.data;
  const ranked = G.ranked && !G.assisted;
  const improved = G.assisted ? prev : withTour(prev, T.points, T.strokes);
  progress.finish(ranked ? T.points : null, improved);
  if (!G.ranked && !G.assisted) progress.checkpoint(improved);
  storage.set(RUN_KEY, 'null');
  G.phase = 'final';
  const r = T.rel;
  text('fTitle', r <= -6 ? 'Master of Gravity' : r < 0 ? 'Champion of the Void' : r <= 4 ? 'Steady in Orbit' : r <= 12 ? 'Respectable Round' : 'The Abyss Remembers');
  text('fSub', `${T.strokes} strokes · ${relPar(r)} against par ${T.par}`);
  $('fCard').replaceChildren(scorecard(G.card));
  text('fBest', G.assisted ? 'Assisted round: not counted for records.' : T.points > prev.tour ? (prev.tour ? `New best! Up from ${prev.tour.toLocaleString()}.` : 'Your first tour is in the books.') : `Personal best ${prev.tour.toLocaleString()} pts.`);
  setScreen('final'); progress.menu();
  countUp($('fPoints'), T.points, 1.4);
  sound?.play('sink', 3);
}

// ------------------------------------------------------------------ live play
function makeArena(opts) {
  return new Arena({
    course: courseAt, now: () => (uplink ? uplink.now() : Date.now()),
    send: st => (G.mode === 'match' ? uplink?.sendMatch(st) : uplink?.send(st)) || false,
    emote: k => uplink?.emote(k),
    onJoin: r => {
      const a = stage.addActor(r.col, r.name); a.tinted = true; a.rival = r;
      a.place(stage.c, stage.c.tee.x, stage.c.tee.y, stage.faceCup(stage.c.tee.x, stage.c.tee.y));
      G.rivals.set(r.id, { r, a, flight: null, queue: null });
      if (!r.bot && G.arena && stage.time - G.enteredAt > 2) feedLine(`${r.name} joined`, r.col);
    },
    onLeave: r => { const v = G.rivals.get(r.id); if (v) { stage.removeActor(v.a); G.rivals.delete(r.id); } },
    onShot: (r, from, shot) => {
      const v = G.rivals.get(r.id); if (!v) return;
      v.a.place(stage.c, from.x, from.y, stepToAngle(shot.a)); v.a.club = shot.k;
      v.flight = new Flight(stage, v.a, from, { ...shot, got: 7 }); v.queue = null; v.acc = 0; v.pv = null;
      // catch up a little if the news is late
      const late = clamp(G.arena.tick - shot.t - 12, 0, 90);
      if (!r.bot) for (let i = 0; i < late && v.flight.step(); i++);
    },
    onDrop: (r, at) => { const v = G.rivals.get(r.id); if (v?.flight) v.flight.ball.dropAt = Math.max(at, v.flight.ball.n + 1); },
    onResult: (r, lie, o) => { const v = G.rivals.get(r.id); if (!v) return; v.queue = { lie, o }; if (!v.flight) settleRival(v); },
    onSettle: (r, lie, o, snap) => {
      const v = G.rivals.get(r.id); if (!v) return;
      if (v.flight || v.hold > 0) { if (!v.queue) v.queue = { lie, o: 1, quiet: true }; return; }
      placeRival(v, lie, o);
    },
    onEmote: (r, k) => { const v = G.rivals.get(r.id); if (v) v.a.emote = { k, t: 0 }; },
    onResync: () => { if (G.play && !G.spectate) G.arena.report(G.play); if (G.arena.self && stage.me) stage.me.ci = G.arena.self.col; },
  }, opts);
}
function placeRival(v, lie, o) {
  if (o === 2 || o === 8) { v.a.mode = 'hidden'; return; }
  if (v.a.mode === 'rest' && Math.hypot(v.a.x - lie.x, v.a.y - lie.y) < 1) return;
  v.a.place(stage.c, lie.x, lie.y, stage.faceCup(lie.x, lie.y), v.a.mode === 'rest');
}
function settleRival(v) {
  const q = v.queue; v.queue = null; if (!q) return;
  const b = v.flight?.ball; v.flight = null;
  const cause = CAUSES[q.o];
  if (q.o === 2) {
    if (b) stage.onSink(v.a, b, 0); else v.a.mode = 'hidden';
    const s = v.r.state?.s || 0; feedLine(`${v.r.name} · ${scoreName(s, stage.c.par)}`, v.r.col);
    v.hold = 0; v.doneAt = 1.5; return;
  }
  if (q.o >= 3 && q.o <= 7) {
    if (b) { if (b.cause !== cause) { b.cause = cause; if (cause === 'horizon' && b.hole < 0) b.hole = nearestHole(b); } stage.onLost(v.a, b); }
    if (cause === 'horizon') feedLine(`${v.r.name} fed the black hole`, v.r.col);
    v.hold = 1.3; v.after = q; return;
  }
  if (b) stage.onRest(v.a, b);
  placeRival(v, q.lie, 1);
}
function nearestHole(b) { let bi = 0, bd = 1e9; stage.c.bodies.forEach((o, i) => { const d = Math.hypot(o.x - b.x, o.y - b.y); if (o.kind === 'hole' && d < bd) { bd = d; bi = i; } }); return bi; }
function feedLine(msg, col) {
  const li = el('li', '', msg); li.style.setProperty('--c', colorCss(col));
  $('feed').append(li); while ($('feed').children.length > 4) $('feed').firstChild.remove();
  setTimeout(() => li.remove(), 5000);
}

function startLive() {
  enterGame('live');
  progress.hold();
  G.spectate = false;
  G.arena = makeArena({ bots: prefs.bots, start: Math.random() < 0.5 ? 0 : undefined });
  G.arenaRound = '';
  syncArena();
  uplink?.join();
}

function syncArena() {
  const A = G.arena; if (!A || A.settling || A.mode === 'pending') return;
  if (A.key !== A.roundKey || !G.arenaRound) {
    const self = A.self;
    G.spectate = !self || !self.in || (self.done && A.w.phase === 'play');
    G.arenaRound = A.roundKey;
    startHole(A.w.hole, { quick: false });
    stage.comet = !A.cometBy;
    if (G.spectate) { stage.me.mode = 'hidden'; stage.me.g.vis = 0; }
    G.enteredAt = stage.time;
    A.enterRound();
    if (G.holdFade) { G.holdFade = false; $('fade').classList.remove('on'); }
    G.lastMass = A.mass; G.lastComet = A.cometBy; G.lastFirst = A.w.first; G.tallied = '';
    if (G.spectate) tip(A.w.phase === 'play' ? 'This hole is nearly over. You’ll tee off on the next one.' : 'Joining the next hole…');
    else A.report(G.play);
  }
}

function updateArena(dt) {
  const A = G.arena;
  if (A.mode === 'pending') return;
  A.update(dt);
  syncArena();
  if (A.settling) return;
  const w = A.w;
  stage.mass = A.mass; stage.comet = !A.cometBy && !!stage.c.comet;
  if (A.mass > G.lastMass) { stage.pulse = stage.c.bodies.map(() => 1.2); sound?.play('feed'); toast('The black hole grows stronger', `+${Math.round(A.mass * SIM.massStep * 100)}%`); }
  G.lastMass = A.mass;
  if (A.cometBy && A.cometBy !== G.lastComet) { const mine = A.cometBy === A.me; if (mine) toast('Golden star!', `+${LIVE.cometPts}`); else { const r = A.rivals.get(A.cometBy); feedLine(`${A.nameOf(A.cometBy)} took the golden star`, r?.col ?? 2); } }
  G.lastComet = A.cometBy;
  if (w.first && w.first !== G.lastFirst && w.phase === 'play') { if (w.first === A.me) { if (w.players.filter(p => p.in).length > 1) toast('First in!', `+${LIVE.firstBonus}`); } else if (!G.play.done) toast('Hurry up!', `${Math.ceil(A.left / 1000)}s left`); }
  G.lastFirst = w.first;

  // rivals
  stage.extra = [];
  for (const v of G.rivals.values()) {
    if (v.a.emote && (v.a.emote.t += dt) > 2.5) v.a.emote = null;
    if (v.doneAt > 0 && (v.doneAt -= dt) <= 0) v.a.mode = 'hidden';
    if (v.hold > 0) { v.hold -= dt; if (v.hold <= 0) { const st = v.r.state; const done = st && st.d; if (done) v.a.mode = 'hidden'; else placeRival(v, v.queue?.lie || v.after.lie, 1); v.queue = null; } continue; }
    if (v.flight) {
      v.acc += dt * (v.queue && !v.r.bot ? 1.5 : 1);
      let n = 0;
      while (v.acc >= DT && n++ < 40) { v.acc -= DT; if (!v.flight.step()) break; }
      if (v.flight.ball.state !== 'live') {
        if (v.queue) settleRival(v);
        else { v.waitRes = (v.waitRes || 0) + dt; if (v.waitRes > 3) { v.queue = { lie: { x: v.flight.ball.x, y: v.flight.ball.y }, o: 1 }; } if (v.queue) { v.waitRes = 0; if (v.flight.ball.state === 'rest') settleRival(v); else { v.flight = null; v.queue = null; } } }
      }
    } else if (v.a.mode === 'rest') {
      const s = v.r.aim;
      v.a.power = s ? s.p / 1000 : 0;
      if (s) {
        v.a.aim = stepToAngle(s.a); v.a.club = s.k;
        const key = `${s.a},${s.p},${s.k}`;
        if (v.pvKey !== key && (!v.pvT || v.pvT < stage.time)) { v.pvKey = key; v.pvT = stage.time + 0.15; v.pv = simulate(stage.c, { x: v.a.x, y: v.a.y }, { ...s, t: A.tick, m: A.mass }, { path: true, every: 6, limit: 150 }); }
        if (v.pv) stage.extra.push({ pv: v.pv, color: R.golfer(v.a.ci).color, alpha: 0.55, verdict: false, limit: 500, width: 0.8 });
      }
    }
  }
  if (stage.me.emote && (stage.me.emote.t += dt) > 2.5) stage.me.emote = null;

  // share my aim a few times a second
  G.aimSendT = (G.aimSendT || 0) - dt;
  if (G.phase === 'aim' && G.aimSendT <= 0 && w.phase === 'play') {
    const aiming = aim.active || aim.set;
    if (aiming || G.wasAiming) { G.aimSendT = 0.2; A.report(G.play, aiming ? { aim: shotNow() } : {}); G.wasAiming = aiming; }
  }

  stage.camMode = G.spectate || G.phase === 'wait' ? 'overview' : 'auto';

  if (w.phase !== 'play' && G.tallied !== A.roundKey) {
    G.tallied = A.roundKey;
    if (G.phase === 'intro') endIntro();
    cancelDrag(); aim.set = false;
    G.later = []; G.settle = null;
    if (G.play.ball) { G.play.ball = null; stage.me.mode = 'hidden'; }
    if (!G.play.done && !G.spectate) { G.play.concede(); banner('Time!', 'Out of time', 'The field moves on.', 'bad', 1.6); }
    G.phase = 'wait'; tip(''); stage.preview = stage.reticle = null;
    later(1.2, () => showTally(false));
  }
  if (!$('tally').hidden && w.phase === 'tally') text('tNext', w.limit && w.idx + 1 >= w.limit ? `Final results in ${Math.ceil(A.left / 1000)}…` : `Next hole in ${Math.ceil(A.left / 1000)}…`);
  G.sideT = (G.sideT || 0) - dt;
  if (G.sideT <= 0) { G.sideT = 0.25; drawSide(); }
}

function showTally(final, note) {
  const A = G.arena; if (!A) return;
  const rows = A.table(), par = PARS[A.w.hole];
  const winner = rows[0];
  text('tKicker', final ? 'Private club · Final' : `${COURSE[A.w.hole].name} · Par ${par}`);
  const best = [...rows].filter(r => r.in).sort((a, b) => b.pts - a.pts)[0];
  text('tTitle', final ? (winner?.me ? 'You win!' : `${winner?.name ?? 'Nobody'} wins`) : best && best.pts > 0 ? (best.me ? 'You take the hole' : `${best.name} takes it`) : 'The void wins');
  $('tRows').replaceChildren(...rows.map((r, i) => {
    const li = el('li', r.me ? 'me' : ''); li.style.animationDelay = `${i * 0.07}s`;
    const sw = el('i', 'swatch'); sw.style.color = colorCss(r.col);
    const nm = el('span', '', r.name);
    nm.append(el('small', '', final ? `${r.played} hole${r.played === 1 ? '' : 's'}${r.card?.length ? ' · ' + r.card.reduce((a, b) => a + b, 0) + ' strokes' : ''}` : !r.in ? 'Sitting out' : `${scoreName(r.s, par, r.sunk).replace('!', '')} · ${r.s}${A.w.first === r.id ? ' · first in' : ''}${A.cometBy === r.id ? ' · ★' : ''}`));
    li.append(el('span', '', i + 1), sw, nm, el('em', '', final ? '' : `+${r.pts}`), el('b', '', r.total.toLocaleString()));
    return li;
  }));
  text('tNext', note || ''); text('tLeave', final ? 'Back to clubhouse' : 'Leave');
  show('tally');
  if (final) { G.phase = 'final'; sound?.play('sink', winner?.me ? 3 : 1); }
}

function drawSide() {
  const A = G.arena; if (!A) return;
  const s = Math.ceil(A.left / 1000);
  text('timer', A.w.phase === 'play' ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '–:––');
  $('clock').classList.toggle('hurry', A.w.phase === 'play' && s <= 10);
  if (A.w.phase === 'play' && s <= 5 && s > 0 && s !== G.lastBeep && !G.play.done) sound?.play('count', 0);
  G.lastBeep = s;
  const online = A.mode !== 'local';
  $('clock').classList.toggle('on', online);
  text('liveCount', online ? (A.mode === 'match' ? `Hole ${A.w.idx + 1}/${A.w.limit}` : `${A.humans} live`) : uplink?.joining ? 'Connecting' : 'Offline');
  document.body.dataset.live = online ? String(A.humans) : '0';
  let rows = A.table(); const cap = G.portrait ? 4 : R.ch < 520 ? 5 : 8;
  if (rows.length > cap) { const mine = rows.findIndex(r => r.me); rows = mine < cap ? rows.slice(0, cap) : [...rows.slice(0, cap - 1), rows[mine]]; }
  const key = JSON.stringify([G.portrait, rows.map(r => [r.id, r.name, r.s, r.done, r.total, r.in])]);
  if (key !== G.sideKey) {
    G.sideKey = key;
    $('board').replaceChildren(...rows.map(r => {
      const li = el('li', `${r.me ? 'me' : ''} ${r.done ? 'done' : ''}`);
      const sw = el('i', 'swatch'); sw.style.color = colorCss(r.col);
      li.append(sw, el('span', '', G.portrait ? r.name.split(' ').pop() : r.name), el('em', '', !r.in ? '–' : r.done ? (r.sunk ? `✓${r.s}` : `✗${r.s}`) : `${r.s}`), el('b', '', r.total));
      return li;
    }));
  }
  show('massBox', A.mass > 0);
  if (G.pips !== A.mass) { G.pips = A.mass; $('massPips').replaceChildren(...[...Array(LIVE.maxMass)].map((_, i) => el('u', i < A.mass ? 'on' : ''))); }
  const me = A.self; if (me) text('hTotal', me.total.toLocaleString());
}

// ------------------------------------------------------------------ private rooms
function openFriends(code) {
  openModal('friends');
  show('frLobbyPick', true); show('frLobby', false); text('frNote', client ? '' : 'Connecting to the club… Offline? Try the Live Open against bots.');
  $('btnCreate').disabled = $('btnJoin').disabled = !client;
  if (code) { $('codeIn').value = code; if (client) joinRoom(code); }
}
async function joinRoom(code) {
  if (!uplink || G.joiningRoom) return;
  code = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  G.joiningRoom = true; text('frNote', code ? 'Joining…' : 'Opening a room…');
  $('btnCreate').disabled = $('btnJoin').disabled = true;
  try { G.lobby = true; G.lobbyPhase = ''; await uplink.open(code || undefined); }
  catch (e) { G.lobby = false; text('frNote', { not_found: 'No room with that code.', full: 'That room is full.', wrong_phase: 'That match has already started.', rate_limited: 'Too many tries. Wait a moment.', invalid: 'Codes are 8 letters and numbers.', busy: 'The club is busy. Try again shortly.' }[e.code] || 'Couldn’t reach the club. Check your connection.'); }
  finally { G.joiningRoom = false; $('btnCreate').disabled = $('btnJoin').disabled = false; }
}
function leaveLobby() { G.lobby = false; if (G.mode !== 'match') uplink?.leave(); history.replaceState(null, '', location.pathname); }
function onLobby(v, pid) {
  if (G.mode === 'match' || !G.lobby) return;
  show('frLobbyPick', false); show('frLobby', true);
  text('roomCode', v.code || '');
  $('lobbyList').replaceChildren(...v.members.map(m => el('li', '', `${callsign(m.name)}${m.playerId === pid ? ' (you)' : ''}${m.playerId === v.ownerId ? ' · host' : ''}${m.online ? '' : ' · away'}`)));
  const host = v.ownerId === pid;
  show('btnStart', host && v.phase === 'lobby');
  $('btnStart').disabled = v.members.length < 2 || v.members.some(m => !m.online);
  if (v.phase === 'lobby') text('frNote', v.members.length < 2 ? 'Waiting for at least one friend. Tap the code to copy an invite link.' : host ? 'Ready when you are.' : 'Waiting for the host to start.');
  if (v.phase === 'countdown') { text('frNote', 'Starting…'); if (G.lobbyPhase !== 'countdown') sound?.play('count', 0); }
  G.lobbyPhase = v.phase;
  if (v.phase === 'running') {
    G.lobby = false; modalStack = modalStack.filter(m => m !== 'friends'); show('friends', false); syncModalFlag();
    history.replaceState(null, '', location.pathname);
    enterGame('match'); progress.hold();
    G.spectate = true; G.arenaRound = '';
    G.arena = makeArena({ bots: 0 }); G.arena.mode = 'pending';
    startHole(0, { quick: true }); stage.me.mode = 'hidden'; G.phase = 'wait';
    G.holdFade = true; $('fade').classList.add('on');
  }
}

function connect(c) {
  client = c;
  uplink = G.uplink = new Uplink(c, {
    world: (w, me, names, states, mode) => { if (!G.arena) return; if ((mode === 'match') !== (G.mode === 'match')) return; G.arena.onWorld(w, me, names, states, mode); },
    lost: reason => { if (G.mode === 'live' && G.arena && G.arena.mode === 'live') { G.arena.detach(); G.arenaRound = G.arena.key === G.arena.roundKey ? G.arena.key : G.arenaRound; feedLine('Connection lost · playing on offline', 1); } },
    emote: (seat, k) => { const v = G.rivals.get(seat); if (v) v.a.emote = { k, t: 0 }; },
    lobby: onLobby,
    closed: reason => {
      if (reason === 'left') return;
      if (G.mode === 'match') { if (G.phase !== 'final') { G.later = []; if (G.arena.mode === 'match') showTally(true, 'The match ended early.'); else toTitle(); } return; }
      G.lobby = false; show('frLobbyPick', true); show('frLobby', false);
      text('frNote', reason === 'owner_left' ? 'The host closed the room.' : reason === 'expired' ? 'The room expired.' : 'Disconnected from the room.');
    },
    over: m => { if (G.mode !== 'match' || G.phase === 'final') return; G.later = []; cancelDrag(); if (m.world) showTally(true, m.dead ? 'Everyone else left the match.' : 'Thanks for playing.'); else toTitle(); },
  });
  if (!$('friends').hidden) { $('btnCreate').disabled = $('btnJoin').disabled = false; text('frNote', ''); const code = $('codeIn').value; if (code.length === 8 && params.get('room')) joinRoom(code); }
  if (G.mode === 'live') uplink.join();
}

// ------------------------------------------------------------------ HUD
const LIES = { tee: 'Tee box', fairway: 'Fairway', green: 'Green', sand: 'Bunker · −30%', ice: 'Ice', space: 'Open space' };
function hud() {
  const p = G.play; if (!p) return;
  text('hStrokes', p.strokes);
  G.routeK = routeLeft(p.c, p.lie.x, p.lie.y);
  if (G.routeK > 4000) G.routeK = Math.hypot(p.lie.x - p.c.cup.x, p.lie.y - p.c.cup.y);
  text('hDist', `${metres(p.done ? 0 : G.routeK)} m to pin`);
  if (G.arena) text('hTotalLabel', 'Points');
  else if (G.mode === 'tour') { text('hTotalLabel', 'Total'); text('hTotal', relPar(totals(G.card, COURSE).rel)); }
  else { text('hTotalLabel', 'Best'); text('hTotal', progress.data.holes[G.hole] || '–'); }
  const aiming = G.phase === 'aim';
  show('dock', aiming || (G.arena && G.phase === 'wait'));
  show('btnClub', aiming); show('lieText', aiming);
  $('btnClub').disabled = !p.canPutt;
  text('clubText', p.club ? 'Putter' : 'Driver'); $('btnClub').setAttribute('aria-label', `${p.club ? 'Putter' : 'Driver'}, switch club`);
  text('lieText', LIES[p.surface] || '');
  const flying = G.phase === 'fly' && p.ball;
  show('flightPad', !!flying && p.ball.club === 0);
  show('btnFast', !G.arena);
  if (!aiming) { show('aimInfo', false); show('nudge', false); if (G.nudging) setNudging(false); G.aimingShown = false; document.body.classList.remove('aiming'); }
  $('btnHint').disabled = !aiming;
  const d = document.body.dataset;
  d.phase = G.phase; d.hole = G.hole + 1; d.strokes = p.strokes; d.mode = G.mode || ''; d.card = G.card?.length || 0; d.cap = p.cap;
}

// ------------------------------------------------------------------ input: pointer
const surf = $('game');
function dragFull() { return clamp(Math.min(R.cw, R.ch) * FEEL.dragFullFrac, FEEL.dragFullMinPx, FEEL.dragFullMaxPx) * (G.play?.club === 1 ? 1.1 : 1); }
function cancelDrag() { if (aim.drag) { try { surf.releasePointerCapture(aim.drag.id); } catch {} } aim.drag = null; aim.active = false; surf.classList.remove('dragging'); G.fast = false; }

surf.addEventListener('pointerdown', e => {
  if (G.screen !== 'play' || modalStack.length) return;
  show('emotes', false);
  if (G.phase === 'intro') { if (G.introT > 0.3) endIntro(); return; }
  if (e.button === 2) { if (aim.drag || aim.set) { cancelDrag(); aim.set = false; sound?.play('cancel'); } return; }
  if (G.phase === 'fly') { if (e.pointerType === 'mouse') G.fast = !G.arena; else if (!G.play.ball?.dropped && G.play.ball?.mode === 'fly') tryDrop(); else G.fast = !G.arena; return; }
  if (G.phase === 'over' && !G.arena) { for (const l of G.later) l.t = Math.min(l.t, 0.05); return; }
  hurrySettle();
  if (!canShoot() || aim.drag) return;
  e.preventDefault();
  try { surf.setPointerCapture(e.pointerId); } catch {}
  aim.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, vx: 0, vy: 0, lx: e.clientX, ly: e.clientY, moved: false, type: e.pointerType, trail: [] };
  // In confirm mode a new drag continues from the current aim.
  if (aim.set && prefs.control === 'confirm') {
    const full = dragFull(), s = screenDir(aim.a), L = FEEL.dragDeadPx + (aim.p / 1000) * (full - FEEL.dragDeadPx);
    aim.drag.vx = -s.x * L; aim.drag.vy = -s.y * L; aim.drag.rel = true;
  }
  surf.classList.add('dragging');
});
function screenDir(a) { const p = G.play.lie, o = R.project(p.x, p.y), q = R.project(p.x + Math.cos(a) * 50, p.y + Math.sin(a) * 50); const l = Math.hypot(q.x - o.x, q.y - o.y) || 1; return { x: (q.x - o.x) / l, y: (q.y - o.y) / l }; }
function worldDir(dx, dy) {
  // Map a screen-space pull onto the ground plane at the ball.
  const p = G.play.lie, o = R.project(p.x, p.y);
  const l = Math.hypot(dx, dy) || 1, k = 60 / l;
  const w = R.unproject(o.x + dx * k, o.y + dy * k);
  return Math.atan2(w.y - p.y, w.x - p.x);
}
surf.addEventListener('pointermove', e => {
  const d = aim.drag; if (!d || e.pointerId !== d.id) return;
  const k = e.shiftKey ? FEEL.fineAimFactor : 1;
  d.vx += (e.clientX - d.lx) * k; d.vy += (e.clientY - d.ly) * k; d.lx = d.x = e.clientX; d.ly = d.y = e.clientY;
  const L = Math.hypot(d.vx, d.vy), full = dragFull();
  if (L > full * 1.25 && d.rel) { d.vx *= (full * 1.25) / L; d.vy *= (full * 1.25) / L; }
  if (L < FEEL.dragDeadPx) { if (aim.active) sound?.play('cancel'); aim.active = false; if (d.moved && d.rel) aim.set = false; return; }
  if (!aim.active) { sound?.play('grab'); if (!$('tip').hidden && G.play.strokes === 0 && !G.arena) show('tip', false); }
  d.moved = true; aim.active = true; G.hintAt = 0;
  aim.a = worldDir(-d.vx, -d.vy);
  aim.p = clamp(((L - FEEL.dragDeadPx) / (full - FEEL.dragDeadPx)) * 1000, 10, 1000);
  d.trail.push({ t: e.timeStamp, vx: d.vx, vy: d.vy, a: aim.a, p: aim.p });
  while (d.trail.length > 2 && e.timeStamp - d.trail[1].t > 400) d.trail.shift();
});
// Fingers roll as they lift. If the aim was held steady and then twitched, keep the steady aim.
function steadyRelease(d, now) {
  if (d.type === 'mouse') return;
  const cut = now - FEEL.releaseSteadySec * 1000;
  let held = null, before = null;
  for (const s of d.trail) { if (s.t <= cut) held = s; if (s.t <= cut - 120) before = s; }
  if (!held || !before) return;
  if (Math.hypot(held.vx - before.vx, held.vy - before.vy) < 4 && Math.hypot(d.vx - held.vx, d.vy - held.vy) < FEEL.releaseTwitchPx) { aim.a = held.a; aim.p = held.p; }
}
function endDrag(e, cancel) {
  if (e.pointerType !== 'mouse' || G.phase === 'fly') G.fast = false;
  const d = aim.drag; if (!d || e.pointerId !== d.id) return;
  const fire = aim.active && !cancel;
  if (fire) steadyRelease(d, e.timeStamp);
  cancelDrag();
  if (!fire) { if (d.moved) aim.set = false; return; }
  if (prefs.control === 'confirm') { aim.set = true; return; }
  shoot();
}
surf.addEventListener('pointerup', e => endDrag(e, false));
surf.addEventListener('pointercancel', e => endDrag(e, true));
surf.addEventListener('lostpointercapture', e => { if (aim.drag && e.pointerId === aim.drag.id) endDrag(e, true); });
surf.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('blur', () => { cancelDrag(); keys.clear(); });

// ------------------------------------------------------------------ input: keyboard
const keys = new Set(); let keyHeld = 0;
const AIMKEYS = { ArrowLeft: [1, 0], KeyA: [1, 0], ArrowRight: [-1, 0], KeyD: [-1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] };
// Some virtual keyboards and automation omit `code`.
const NAMED = { 13: 'Enter', 27: 'Escape', 32: 'Space', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 16: 'ShiftLeft' };
function codeOf(e) {
  if (e.code) return e.code;
  const k = e.keyCode;
  return NAMED[k] || (k >= 65 && k <= 90 ? `Key${String.fromCharCode(k)}` : k >= 48 && k <= 57 ? `Digit${k - 48}` : e.key || '');
}
addEventListener('keydown', e => {
  const code = codeOf(e);
  if (document.querySelector('dialog[open]')) return;
  if (e.target.closest?.('input, select, textarea') && code !== 'Escape') return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (code === 'Escape' || code === 'KeyP') {
    if (modalStack.length) { if (code === 'Escape') { sound?.play('back'); closeModal(); } return; }
    if (aim.drag || (aim.set && code === 'Escape' && G.phase === 'aim')) { cancelDrag(); aim.set = false; sound?.play('cancel'); return; }
    if (G.screen === 'play') pause(); else if (G.screen === 'paused') resume();
    return;
  }
  if (modalStack.length) return;
  if (code === 'KeyM') { toggleMute(); return; }
  if (G.screen !== 'play') return;
  const onButton = e.target.closest?.('button');
  if (G.phase === 'intro' && (code === 'Space' || code === 'Enter')) { e.preventDefault(); endIntro(); return; }
  if (AIMKEYS[code]) {
    e.preventDefault();
    hurrySettle();
    if (!canShoot()) return;
    if (!aim.set) { aim.set = true; sound?.play('grab'); show('tip', false); }
    if (!e.repeat) { const [r, p] = AIMKEYS[code], f = e.shiftKey ? 0.2 : 1; aim.a += r * (FEEL.nudgeDeg * f * Math.PI) / 180; aim.p = clamp(aim.p + p * FEEL.nudgePower * f, 10, 1000); G.hintAt = 0; keyHeld = 0; }
    keys.add(code); return;
  }
  if (code === 'ShiftLeft' || code === 'ShiftRight') { keys.add('Shift'); return; }
  if (code === 'Space' || code === 'Enter') {
    if (onButton && code === 'Enter') return;
    if (onButton && !$('hud').contains(onButton)) return;
    if (onButton && !aim.set && G.phase !== 'fly') return;
    e.preventDefault(); if (e.repeat) return;
    if (G.phase === 'fly') { if (G.play.ball?.mode === 'fly' && !G.play.ball.dropped) tryDrop(); else if (!G.arena) G.fast = true; else tryDrop(); }
    else if (G.phase === 'over' && !G.arena) for (const l of G.later) l.t = Math.min(l.t, 0.05);
    else if (canShoot()) { if (aim.set || aim.active) swing(); else { aim.set = true; sound?.play('grab'); } }
    return;
  }
  if (e.repeat) return;
  if (code === 'KeyQ' || code === 'KeyE') toggleClub();
  if (code === 'KeyC' || code === 'KeyV') toggleView();
  if (code === 'KeyH') { hurrySettle(); requestHint(); }
  if (code === 'KeyF' && G.phase === 'fly' && !G.arena) G.fast = true;
  if (code === 'KeyR' && G.mode === 'practice') transition(() => startHole(G.hole, { quick: true }));
  if (/^Digit[1-6]$/.test(code) && G.arena) emote(+code[5] - 1);
});
addEventListener('keyup', e => { const code = codeOf(e); keys.delete(code); if (code.startsWith('Shift')) keys.delete('Shift'); if (code === 'Space' || code === 'KeyF') G.fast = false; });

function updateKeys(dt) {
  let r = 0, p = 0;
  for (const k of keys) if (AIMKEYS[k]) { r += AIMKEYS[k][0]; p += AIMKEYS[k][1]; }
  if ((!r && !p) || !canShoot()) { keyHeld = 0; return; }
  keyHeld += dt;
  if (keyHeld < 0.18) return;
  const fine = keys.has('Shift'), ramp = 0.25 + 0.75 * clamp((keyHeld - 0.18) / FEEL.keyTurnRampSec, 0, 1);
  const puttK = G.play.club ? 0.6 : 1;
  aim.a += (r * ((fine ? FEEL.keyTurnFineDegPerSec : FEEL.keyTurnDegPerSec * ramp * puttK) * Math.PI) / 180) * dt;
  aim.p = clamp(aim.p + p * (fine ? FEEL.keyPowerFinePerSec : FEEL.keyPowerPerSec * ramp) * 1000 * dt, 10, 1000);
}
function swing() {
  if (!canShoot()) return;
  // A caddie line on a moving course waits for its moment.
  if (G.hintJob?.auto) return;
  if (G.hintAt && G.hint && stage.c.dynamic) {
    rollHint();
    if (G.hintAt - curTick() > (FEEL.hintLeadSec + 0.5) * SIM.stepHz || G.hintAt < curTick() - 2) { G.hintAt = 0; G.hint = null; planHint(true); return; }
    G.queuedSwing = true; tip('Swinging on the caddie’s count…', 2); return;
  }
  cancelDrag(); shoot();
}
function toggleClub() {
  if (!canShoot()) return;
  if (!G.play.canPutt) { sound?.play('deny'); return; }
  G.play.club ^= 1; stage.me.club = G.play.club; aim.p = G.play.club ? puttGuess() : 450; aim.key = ''; G.hint = null; G.hintAt = 0; G.hintJob = null; sound?.play('ui'); hud();
}
function toggleView() { stage.wide = !stage.wide; $('btnView').setAttribute('aria-pressed', String(stage.wide)); }
function toggleMute() { prefs.muted = !prefs.muted; savePrefs(); applyPrefs(); }
function emote(k) { if (!G.arena || stage.time - (G.emoteT || -9) < 1) return; G.emoteT = stage.time; stage.me.emote = { k, t: 0 }; G.arena.emote(k, G.play); show('emotes', false); sound?.play('ui'); if (G.arena.mode === 'local') { const b = [...G.rivals.values()][Math.floor(Math.random() * G.rivals.size)]; if (b) later(0.8 + Math.random(), () => (b.a.emote = { k: [0, 1, 3, 3, 4, 5][k], t: 0 })); } }

// ------------------------------------------------------------------ pause
function pause() {
  if (G.screen !== 'play') return;
  keys.clear(); cancelDrag(); G.play?.clearBuffer();
  const multi = !!G.arena;
  text('pNote', multi ? 'The live clock keeps running.' : `${COURSE[G.hole].name} · stroke ${G.play.strokes + 1}`);
  $('pCard').replaceChildren(...(G.mode === 'tour' ? [scorecard(G.card, 9, G.hole)] : []));
  show('btnConcede', !G.play.done && !G.spectate && G.phase !== 'over');
  text('btnQuit', G.mode === 'tour' && G.card.length ? 'Save & quit' : multi ? 'Leave match' : 'Quit to clubhouse');
  setScreen('paused');
  if (!multi) sound?.motion(0, 0, false);
  setTimeout(() => $('btnResume').focus({ preventScroll: true }), 30);
}
function resume() {
  if (G.screen !== 'paused') return;
  setScreen('play'); last = performance.now(); hud();
  if (G.arena && G.tallied && G.tallied === G.arena.roundKey) showTally(G.phase === 'final');
}

// ------------------------------------------------------------------ settings UI
function bindSettings() {
  const range = (id, k) => { const n = $(id); n.value = Math.round(prefs[k] * 100); n.oninput = () => { prefs[k] = n.value / 100; if ((k === 'music' || k === 'sfx') && prefs.muted && prefs[k] > 0) prefs.muted = false; applyPrefs(); savePrefs(); }; if (k === 'sfx') n.onchange = () => sound?.play('mote', 1); };
  const check = (id, k) => { const n = $(id); n.checked = prefs[k]; n.onchange = () => { prefs[k] = n.checked; applyPrefs(); savePrefs(); if (k === 'free' && G.play && !G.arena) { G.play.penalty = prefs.free ? 0 : 1; if (prefs.free) G.assisted = true; } }; };
  const sel = (id, k, num, fn) => { const n = $(id); n.value = String(prefs[k]); n.onchange = () => { prefs[k] = num ? +n.value : n.value; savePrefs(); fn?.(); }; };
  range('sMusic', 'music'); range('sSfx', 'sfx'); range('sShake', 'shake'); range('sFlash', 'flash');
  check('sMotion', 'motion'); check('sHaptics', 'haptics'); check('sFree', 'free');
  sel('sControl', 'control'); sel('sGuide', 'guide', false, () => (aim.key = ''));
  sel('sSpeed', 'speed', true, () => { if (prefs.speed < 1 && G.play) G.assisted = true; });
  sel('sQuality', 'quality', false, () => { R.setQuality(prefs.quality); layout(); });
  sel('sBots', 'bots', true);
}
bindSettings();

function openSelect() {
  const grid = $('holeGrid');
  grid.replaceChildren(...COURSE.map((h, i) => {
    const b = el('button', 'holeCard'); b.dataset.hole = i + 1;
    const cv = el('canvas'); cv.width = 320; cv.height = 180; drawThumb(cv, courseAt(i), THEMES[h.theme]);
    const best = progress.data.holes[i];
    const d = el('div'); d.append(el('b', '', `${i + 1}. ${h.name}`), el('small', '', `Par ${h.par}${best ? ` · Best ${best}` : ''}`));
    b.append(cv, d); b.onclick = () => { sound?.play('ui'); closeModal('select'); transition(() => startPractice(i)); };
    return b;
  }));
  openModal('select');
}
function openBoard() { const b = $('labs-open'); if (b) b.click(); else { const n = G.screen === 'final' ? 'fBest' : 'titleNote'; text(n, 'Leaderboard unavailable right now. Your best rounds are saved on this device.'); } }

// ------------------------------------------------------------------ wiring
on('playTour', () => transition(() => startTour(false)));
on('playLive', () => transition(startLive));
on('playFriends', () => openFriends());
on('openCourse', openSelect);
on('openBoard', openBoard); on('btnFinalBoard', openBoard);
on('openHelp', () => openModal('help')); on('btnPHelp', () => openModal('help'));
on('openSettings', () => openModal('settings')); on('btnPSettings', () => openModal('settings'));
on('muteTitle', toggleMute, null); on('btnMute', toggleMute, null);
on('btnPause', pause); on('btnResume', resume, 'back');
on('btnRestart', () => transition(() => (G.mode === 'tour' ? startTour(true) : startHole(G.hole, { quick: true }))));
on('btnConcede', () => { resume(); const p = G.play; if (!p || p.done) return; G.later = []; G.settle = null; aim.set = false; if (G.phase === 'intro') endIntro(); p.concede(); G.phase = 'over'; stage.preview = stage.reticle = null; if (G.arena) { G.arena.report(p); G.phase = 'wait'; stage.me.mode = 'hidden'; tip('Waiting for the others…'); } else holeComplete(); hud(); });
on('btnQuit', () => transition(toTitle), 'back');
on('btnNext', nextHole); on('btnRetry', () => transition(() => startHole(G.hole, { quick: true })));
on('btnAgain', () => transition(() => startTour(true))); on('btnHome', () => transition(toTitle), 'back');
on('tLeave', () => transition(toTitle), 'back');
on('btnClub', e => { toggleClub(); e.currentTarget.blur(); }, null);
on('btnView', e => { toggleView(); e.currentTarget.blur(); });
on('btnHint', e => { requestHint(); e.currentTarget.blur(); });
on('btnSwing', swing, null);
on('btnEmote', () => show('emotes', $('emotes').hidden));
EMOTES.forEach((m, i) => { const b = el('button', '', m); b.setAttribute('aria-label', `Emote ${i + 1}`); b.onclick = () => emote(i); $('emotes').append(b); });
for (const b of document.querySelectorAll('[data-nudge]')) {
  let timer;
  const act = () => { const k = b.dataset.nudge; G.hintAt = 0; if (k === 'l' || k === 'r') aim.a += ((k === 'l' ? 1 : -1) * FEEL.nudgeDeg * Math.PI) / 180; else aim.p = clamp(aim.p + (k === 'u' ? 1 : -1) * FEEL.nudgePower, 10, 1000); };
  const stopN = () => { clearTimeout(timer); clearInterval(timer); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); act(); stopN(); timer = setTimeout(() => (timer = setInterval(act, 50)), 300); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stopN);
  b.addEventListener('click', e => { if (e.detail === 0) act(); });
}
$('btnDrop').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); tryDrop(); });
$('btnDrop').addEventListener('click', e => { if (e.detail === 0) tryDrop(); });
$('btnFast').addEventListener('pointerdown', e => { e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} G.fast = true; });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('btnFast').addEventListener(ev, () => (G.fast = false));

on('btnCreate', () => joinRoom(''));
$('joinForm').addEventListener('submit', e => { e.preventDefault(); const c = $('codeIn').value.trim(); if (c.length !== 8) { text('frNote', 'Codes are 8 letters and numbers.'); sound?.play('deny'); return; } $('codeIn').blur(); joinRoom(c); });
on('btnStart', () => uplink?.start()?.catch(() => text('frNote', 'Everyone needs to be connected to start.')));
on('roomCode', () => { const url = `${location.origin}${location.pathname}?room=${$('roomCode').textContent}`; navigator.clipboard?.writeText(url).then(() => text('frNote', 'Invite link copied.'), () => text('frNote', url)); if (!navigator.clipboard) text('frNote', url); });

// ------------------------------------------------------------------ main loop
function frame(dt) {
  if (G.attract) { updateAttract(dt); stage.tick += dt * 120; stage.update(dt, 1); stage.render(); octx.clearRect(0, 0, overlay.width, overlay.height); return; }
  if (!G.play) return;
  const frozen = !G.arena && (G.screen === 'paused' || modalStack.length > 0);
  if (!frozen) {
    const speed = G.arena ? 1 : prefs.speed * (G.fast && G.phase === 'fly' ? FEEL.fastForward : 1);
    let sdt = stage.clock(dt) * speed;
    if (G.arena && G.phase === 'fly') sdt = Math.max(sdt, dt * 0.5) ;
    // timers
    if (G.later.length) { const due = []; for (const l of G.later) if ((l.t -= dt) <= 0) due.push(l); if (due.length) { G.later = G.later.filter(l => !due.includes(l)); for (const l of due) l.fn(); } }
    if (!G.play) return;
    G.clock += sdt;
    if (G.phase === 'intro') updateIntro(dt);
    if (G.queuedSwing) { if (!aim.set || G.phase !== 'aim' || !G.hintAt) G.queuedSwing = false; else if (curTick() >= G.hintAt) { G.queuedSwing = false; const t = G.hintAt; G.hintAt = 0; shoot({ ...shotNow(), t }); } }
    updateKeys(dt); pumpHint();
    if (G.phase === 'fly') stepPlay(sdt);
    if (G.phase === 'aim') { G.idle += dt; if (G.idle > 40 && !G.arena) $('btnHint').classList.add('glow'); }
    updateAim(dt);
    if (G.arena && G.phase !== 'final') updateArena(dt);
    const b = G.play?.ball;
    stage.tick = b ? b.tick : G.arena ? G.arena.tick : curTick();
    if (b) { $('btnDrop').classList.toggle('spent', b.mode !== 'fly' || b.dropped); $('btnFast').classList.toggle('on', G.fast); }
    else if (!$('flightPad').hidden) hud();
    stage.me.idleLook = G.idle > 8 ? Math.sin(stage.time * 0.8) * 0.8 : 0;
    stage.update(sdt || (stage.hitStop > 0 ? dt * 0.1 : 0), G.phase === 'fly' ? clamp(G.acc / DT, 0, 1) : 1);
  }
  if (document.body.dataset.phase !== G.phase) hud();
  stage.render();
  drawOverlay(octx, R, stage, G, aim, { emotes: EMOTES, full: dragFull(), dead: FEEL.dragDeadPx, colorCss });
}

let last = performance.now(), rafOn = true;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(FEEL.maxFrameSec, Math.max(0, (now - last) / 1000));
  if (G.screen === 'title' && R.soft && now - last < 45) return; // spare the CPU on software GL
  if ((G.screen === 'paused' && !G.arena) && now - last < 250) return;
  last = now;
  if (document.hidden || !rafOn) return;
  if (G.screen === 'play') R.adapt(dt);
  frame(dt);
}

lifecycle(() => {
  cancelDrag(); keys.clear();
  if (G.screen === 'play' && !G.arena) pause();
  if (G.mode === 'live') { uplink?.leave(); if (G.arena?.mode === 'live') { G.arena.detach(); } }
}, () => { last = performance.now(); if (G.mode === 'live') uplink?.join(); });
$('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); rafOn = false; });
$('scene').addEventListener('webglcontextrestored', () => location.reload());

// test & debugging surface
Object.assign(G, {
  shoot: (a, p, k) => shoot({ ...shotNow(), a: angleToStep(a), p, k: k ?? G.play.club }),
  shootRaw: s => shoot({ ...shotNow(), ...s }),
  solve: () => pickRobust(stage.c, G.play.lie, solve(stage.c, G.play.lie, { t: curTick(), m: curMass() })).shot,
  best: () => solve(stage.c, G.play.lie, { t: curTick(), m: curMass() })[0].shot,
  startPractice, startTour, startLive, skip: endIntro, endHole: () => { G.play.concede(); G.phase = 'over'; holeComplete(); },
  toScreen: (x, y) => R.project(x, y, 0), frame, courseAt, defaultClub,
});

layout();
if (TRAILER) {
  import('./trailer.js').then(m => m.install({ R, stage, G, layout, octx, overlay, computePreview }));
} else {
  toTitle();
  requestAnimationFrame(t => { last = t; loop(t); });
  progress.mount({ hosts: [$('labsHost')], boards: { 'tour-v1': 'Nine-hole tour · points' }, describe: records.describe, apply: refreshTitle, ready: connect });
  const room = params.get('room');
  if (room && /^[A-Za-z0-9]{8}$/.test(room)) openFriends(room.toUpperCase());
}
