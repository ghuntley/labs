import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { T, FX } from './tuning.js';
import { L, TABLE_Y, SEATS } from './layout.js';
import { Stage, createRenderer, seatTransform, QUALITY, liteMaterial } from './stage.js';
import { loadAssets } from './assets.js';
import { Station } from './station.js';
import { Avatar, LOOKS, loadAvatarAssets } from './avatar.js';
import { TONES, TONE_NAMES } from './skin.js';
import { OBJECTS } from './actor.js';
import { Session, rankFor } from './goals.js';
import { Bot } from './bot.js';
import { Table, toWorld, toSeat } from './table.js';
import { HeadCam } from './camera.js';
import { Fx, GoldenStar } from './fx.js';
import { Input, BINDINGS, DEFAULT_KEYS, keyName, touchStick, holdButton, tapButton } from './input.js';
import { Hud, $, hintFor, verb, NAMES } from './hud.js';
import { createAudio } from './audio.js';
import { live } from './live.js';
import { damp, rng, clamp } from './motion.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.get('trailer') === '1';
const DEMO = params.get('demo');
const QUICK = params.get('quick') === '1'; // autopilot at triple speed, for flow tests
const body = document.body;

// ------------------------------------------------------------------ preferences
const PREF_KEY = 'hands-on.preferences-v1', BEST_KEY = 'hands-on.best-v1';
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } },
  set(k, v) { if (TRAILER || DEMO) return; try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const reducedOS = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEFAULTS = { music: 60, sfx: 85, mute: false, captions: false, reduced: reducedOS, shake: 50, flash: 80, rumble: true, large: false, assist: false, hints: true, online: true, companions: true, tone: 'a', quality: 'auto', keys: {} };
const prefs = { ...DEFAULTS };
if (!TRAILER && !DEMO) {
  const saved = store.get(PREF_KEY);
  for (const k in DEFAULTS) if (typeof saved[k] === typeof DEFAULTS[k] && saved[k] !== null) prefs[k] = saved[k];
  if (!TONES.includes(prefs.tone)) prefs.tone = 'a';
  prefs.keys = Object.fromEntries(Object.entries(prefs.keys).filter(([a, c]) => a in DEFAULT_KEYS && typeof c === 'string'));
}
const record = { best: 0, rounds: 0 };
if (!TRAILER && !DEMO) { const r = store.get(BEST_KEY); if (Number.isFinite(r.best)) record.best = clamp(Math.floor(r.best), 0, T.maxScore); if (Number.isFinite(r.rounds)) record.rounds = clamp(Math.floor(r.rounds), 0, 9999); }

const audio = TRAILER ? { mix() {}, cue(type, e, opts) { audio.log?.(type, e, opts); }, loops() {}, setEnergy() {}, setSlow() {} } : createAudio(prefs);
const progress = (p, text) => { $('load-bar').style.transform = `scaleX(${p})`; if (text) $('load-text').textContent = text; };
const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

// ------------------------------------------------------------------ boot
const canvas = $('scene');
const renderer = createRenderer(canvas, TRAILER);
const assets = await loadAssets(p => progress(p));
progress(0.8, 'Warming up the lights…'); await frame();
const qParam = params.get('q') ?? prefs.quality;
const quality = TRAILER && !params.has('q') ? 2 : ['0', '1', '2'].includes(qParam) ? +qParam : QUALITY.includes(qParam) ? QUALITY.indexOf(qParam) : null;
const stage = new Stage(renderer, { quality });
await loadAvatarAssets(assets);
const skins = Object.fromEntries(await Promise.all(TONES.map(async t => [t, await assets.skin(t)])));
progress(0.9); await frame();

const seed = TRAILER || DEMO ? 11 : (Math.random() * 1e6) | 0;
const rand = rng(seed + 1);
const hero = new Station(assets, { hero: true, skin: skins[prefs.tone], seed, lite: stage.lite, light: !stage.lite });
const me = hero.actor;
const others = [];
for (let i = 1; i < SEATS; i++) {
  const look = LOOKS[i - 1];
  others.push(new Station(assets, { palette: i, seed: seed + i * 7, lane: i, avatar: new Avatar(look), skin: skins[look.tone], light: stage.q > 0, lite: stage.lite }));
}
const stations = [hero, ...others];
stations.forEach((s, i) => { seatTransform(i, s.group); stage.scene.add(s.group); });
for (const [i, s] of others.entries()) toSeat(i + 1, new THREE.Vector3(0, 1.2, 1), s.gaze);

const fx = new Fx(stage.scene), star = new GoldenStar(stage.scene);
if (TRAILER) fx.rand = rng(5);
stage.simplify();
if (stage.lite) { hero.skinMap = liteMaterial; body.classList.add('lite'); }
const cam = new HeadCam(stage.camera);
const hud = new Hud();
const input = new Input(prefs.keys, (a, dev) => action(a, dev));

// ------------------------------------------------------------------ state
const G = {
  screen: 'loading', session: new Session({ free: true }), slow: false, timeScale: 1, finale: 0, acc: 0,
  bot: null, hover: null, pick: 0, net: 'offline', sendT: 0, sparkN: 0, sparkT: 0, misses: 0, run: null, assisted: false,
  glowK: 0, flash: 0, speed: DEMO === 'fast' || QUICK ? 3 : 1, override: null,
};
const css = c => '#' + new THREE.Color(c).getHexString();
const table = new Table(me, others.map(s => s.actor), { seed, emit: onTable, companions: prefs.companions });

let client = null, net = null;

// ------------------------------------------------------------------ helpers
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _p = { x: 0, y: 0, on: false };
const W = p => toWorld(0, p, new THREE.Vector3());
function project(world, out = _p) {
  _v.copy(world).project(stage.camera);
  out.x = (_v.x * 0.5 + 0.5) * innerWidth; out.y = (-_v.y * 0.5 + 0.5) * innerHeight; out.on = _v.z < 1 && _v.z > -1;
  return out;
}
const lampPoint = new THREE.Vector3();
hero.lamp.bulb.getWorldPosition(lampPoint); hero.group.worldToLocal(lampPoint);
/** Anchor points (seat space) and pick radii (m) for each object. */
function anchors(obj) {
  switch (obj) {
    case 'pad': return [[me.padProp.xf.pos, 0.1]];
    case 'mug': return [[new THREE.Vector3(0, 0.05, 0).applyQuaternion(me.mug.xf.quat).add(me.mug.xf.pos), 0.065]];
    case 'ball': return [[me.ball.xf.pos, 0.055]];
    case 'drawer': return [[me.drawerXf.pos, 0.09]];
    case 'lamp': return [[new THREE.Vector3(L.sw.x, TABLE_Y + L.sw.y + 0.02, L.sw.z), 0.04], [lampPoint, 0.06]];
  }
  return [];
}
function pickAt(x, y) {
  let best = null, bd = 1;
  const pxPerM = innerHeight / (2 * Math.tan((stage.camera.fov * Math.PI) / 360));
  for (const obj of OBJECTS) for (const [p, r] of anchors(obj)) {
    toWorld(0, p, _w);
    const dist = _w.distanceTo(stage.camera.position), s = project(_w);
    if (!s.on) continue;
    const rad = Math.max((r / dist) * pxPerM, T.pickRadiusPx * 0.6);
    const d = Math.hypot(s.x - x, s.y - y) / rad;
    if (d < bd) { bd = d; best = obj; }
  }
  return best;
}
function screenOf(p, dy = 0) { toWorld(0, p, _w); _w.y += dy; const s = project(_w, {}); return s; }

function buzz(strength, ms) {
  if (!prefs.rumble || TRAILER) return;
  if (input.device === 'gamepad') input.rumble(strength, ms);
  else if (input.device === 'touch') try { navigator.vibrate?.(Math.min(ms, 40)); } catch { /* unsupported */ }
}
const CAPTIONS = { power: 'Controller chimes on', takeoff: 'Drone whirs up', ring: 'Chime: through the ring', spark: 'Spark collected', sip: 'Sipping', catch: 'Ball caught', miss: 'Ball dropped', switch: 'Click', drawerOpen: 'Drawer slides open', drawerClose: 'Drawer slides shut', place: 'Set down', refill: 'Coffee refills', goal: 'Goal complete', star: 'Golden star!', glow: 'The table glows', starUp: 'A golden star appears', join: 'Someone sits down' };
function cue(type, e, opts) {
  audio.cue(type, e, opts);
  if (prefs.captions && CAPTIONS[type] && !opts?.pan) hud.caption(`[${CAPTIONS[type]}]`);
}
function refuse(obj) {
  cue('refuse');
  const b = obj && $('use-' + obj); if (b) hud.retrigger(b, 'nope');
}

// ------------------------------------------------------------------ flow
function setScreen(s) {
  G.screen = s; body.dataset.screen = s;
  $('loading').hidden = s !== 'loading'; $('title').hidden = s !== 'title';
  $('hud').hidden = !(s === 'play' || s === 'paused'); $('results').hidden = s !== 'results';
  layoutView();
}
function dropInput() { input.clear(); me.clearInput(); for (const end of enders) end(); drag = null; cam.dragging = false; canvas.classList.remove('grabbing'); }

function startGame(free) {
  dropInput();
  me.resetAll(); applyPrefs();
  G.session = new Session({ free, round: record.rounds, rand, assist: prefs.assist });
  G.assisted = prefs.assist; G.finale = 0; G.run = null; G.misses = 0; G.slow = false; G.timeScale = 1; G.endT = 0;
  G.bot = DEMO || (QUICK && !free) ? new Bot(me, { follow: G.session, rand, delay: 0.3 }) : null;
  G.runs = (G.runs || 0) + 1;
  body.dataset.runs = G.runs;
  hud.clear(); fx.clear(); cam.lookYaw = cam.lookPitch = 0; cam.snap = true;
  setSlow(false, true);
  setScreen('play');
  drawHud(0);
  syncNet();
  if (!free) hud.banner(record.rounds ? `Evening ${record.rounds + 1}` : 'Welcome', record.rounds ? 'Another round?' : 'Settle in');
  document.activeElement?.blur?.();
}
function toTitle() {
  dropInput(); net?.pause();
  me.resetAll(); applyPrefs();
  G.session = new Session({ free: true }); G.finale = 0; setSlow(false, true);
  G.bot = new Bot(me, { rand, delay: 0.6, gap: [0.8, 1.6], plan: [{ obj: 'pad', sec: 9 }, { obj: 'mug', count: 1 }, { obj: 'ball', count: 3 }, { obj: 'lamp', count: 1 }, { obj: 'drawer', count: 2 }] });
  $('title-best').textContent = record.best ? `Your best evening: ${record.best} points` : '';
  hud.clear(); cam.lookYaw = cam.lookPitch = 0; cam.snap = true;
  setScreen('title');
}
function setSlow(on, quiet) {
  G.slow = on; body.classList.toggle('slow', on); $('slow').setAttribute('aria-pressed', on); hud.data('slow', on ? 1 : 0);
  audio.setSlow(on);
  if (!quiet) cue(on ? 'slowOn' : 'slowOff');
}
function syncNet() {
  if (!net) return;
  if (prefs.online && (G.screen === 'play' || G.screen === 'results' || peeking()) && !document.hidden) net.play(); else net.pause();
}

// Checking who is at the table keeps your seat and lets the others carry on.
const peeking = () => G.screen === 'paused' && G.peek;

function finish() {
  const s = G.session, isBest = s.score > record.best;
  if (isBest) record.best = s.score;
  record.rounds++;
  store.set(BEST_KEY, record);
  dropInput(); setSlow(false, true);
  if (me.holding) me.putDown();
  G.run = { runId: crypto.randomUUID?.() ?? fallbackId(), score: s.score, stats: {} };
  G.posted = false;
  $('res-eyebrow').textContent = `Evening ${record.rounds} complete`;
  $('res-rank').textContent = rankFor(s.score);
  $('res-score').textContent = s.score;
  $('res-best').textContent = isBest ? 'New personal best' : `Best ${record.best}`;
  $('res-best').classList.toggle('new', isBest);
  const t = s.tally, m = Math.floor(s.time / 60), sec = String(Math.floor(s.time % 60)).padStart(2, '0');
  $('res-stats').innerHTML = [['Time', `${m}:${sec}`], ['Speed bonus', t.bonus], ['Rings', t.rings], ['Sparks', t.sparks], ['Best streak', t.bestStreak], ['Perfect catches', t.perfects], ['Golden stars', t.stars], ['Together', t.together]]
    .map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  const canPost = !!client && !G.assisted && !DEMO && !QUICK;
  $('post').hidden = !canPost; $('post').disabled = false; $('post').textContent = 'Post score to leaderboard';
  $('post-note').textContent = G.assisted ? 'Scores with automatic catching stay on this device.' : '';
  setScreen('results');
  $('again').focus({ preventScroll: true });
}
function fallbackId() { return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)); }
async function post() {
  if (!client || !G.run || G.posted) return;
  const run = G.run;
  $('post').disabled = true; $('post-note').textContent = 'Posting…';
  try {
    await client.board('evening-v1').submit(run);
    if (G.run !== run) return;
    G.posted = true; $('post-note').textContent = 'Posted. Find it on the leaderboard in the menu.';
  } catch {
    if (G.run !== run) return;
    $('post').disabled = false; $('post').textContent = 'Try posting again';
    $('post-note').textContent = 'Couldn’t confirm the score. Your best is saved on this device.';
  }
}

// ------------------------------------------------------------------ actions
const TRICKS = { pulse: 1, spin: 0, roll: 3 };
function use(obj) {
  if (G.session.over) return;
  cam.recenter();
  if (me.use(obj)) { cue('select'); buzz(0.2, 15); }
  else refuse(obj);
}
function action(a, dev) {
  if (dev) setDevice(dev);
  if (a === 'mute') return toggleMute();
  if (a === 'menu') { if ($('menu').open) return closeMenu(); if (G.screen === 'play') return openMenu('pause'); return; }
  if (dev === 'gamepad' && G.screen !== 'play') {
    if (a === 'act') { if ($('menu').open) closeMenu(); else if (G.screen === 'title') startGame(false); else if (G.screen === 'results') startGame(false); }
    else if (a === 'down' && $('menu').open) closeMenu();
    return;
  }
  if (G.screen !== 'play') return;
  if (a === 'slow') return setSlow(!G.slow);
  if (G.bot || G.session.over) return;
  if (OBJECTS.includes(a) || a === 'wave' || a === 'cheer') return use(a);
  if (a === 'next' || a === 'prev') {
    const list = [...OBJECTS, 'wave', 'cheer'];
    G.pick = (G.pick + (a === 'next' ? 1 : list.length - 1)) % list.length; G.hover = list[G.pick]; cue('ui'); return;
  }
  if (a === 'down') { if (me.putDown()) { cue('back'); cam.recenter(); } else refuse(); return; }
  if (a in TRICKS) { if (me.holding === 'pad' && !me.press(TRICKS[a]) && !me.ready) refuse(); return; }
  if (a === 'act') {
    if (me.holding || me.task) { if (me.primary()) cam.recenter(); return; }
    const target = (dev === 'gamepad' && G.hover) || G.hover || G.session.goal?.obj;
    if (target) use(target); else refuse();
  }
}
function setDevice(d) {
  if (input.device === d && body.dataset.dev === d) return;
  input.device = d; body.dataset.dev = d;
  body.classList.toggle('touch', d === 'touch'); body.classList.toggle('gamepad', d === 'gamepad');
  if (d === 'gamepad' && !G.hover) { G.hover = G.session.goal?.obj || 'pad'; G.pick = Math.max(0, OBJECTS.indexOf(G.hover)); }
  if (d === 'touch') G.hover = null;
  layoutView();
}

// ------------------------------------------------------------------ events
function award(res, at) {
  if (res.feat) table.credit(res.feat);
  if (res.points && res.label && at) {
    const s = screenOf(at, 0.06);
    hud.pop(s.x, s.y, `${res.label} +${res.points - goalPts(res)}`, res.label === 'Perfect' ? 'good' : '');
  }
  if (res.points) hud.retrigger($('score'), 'bump');
  for (const g of res.completed) {
    hud.retrigger($('goal'), 'flash');
    if (G.session.over) {
      G.finale = T.finaleSlowSec; G.endT = 2.4;
      cue('finale'); hud.banner('Evening complete', `${G.session.score} points`);
      fx.burst(W(new THREE.Vector3(0, 1.15, -0.9)), 0xffc070, { n: 80, speed: 0.9, life: 1.6, g: 0.4, spread: 0.4 });
      buzz(0.8, 250);
      for (const s of table.seats) if (s.bot && !s.actor.task) s.reply = { kind: 'cheer', t: 0.4 + s.i * 0.3 };
    } else {
      cue('goal'); hud.toast(`✓ ${g.title}  +${T.goalPoints + g.bonus}`, true); buzz(0.4, 60);
      if (input.device === 'gamepad' && G.session.goal) { G.hover = G.session.goal.obj; G.pick = [...OBJECTS, 'wave', 'cheer'].indexOf(G.hover); }
    }
  }
}
const goalPts = res => res.completed.reduce((n, g) => n + T.goalPoints + g.bonus, 0);

function where(e) {
  switch (e.type) {
    case 'ring': return me.drone.lastRing || me.drone.pos;
    case 'spark': return me.drone.lastSpark || me.drone.pos;
    case 'flip': case 'pulse': case 'star': return me.drone.pos;
    case 'sip': return me.mug.xf.pos;
    case 'catch': return me.ball.xf.pos;
  }
  return new THREE.Vector3(0, 1.1, -0.7);
}

function onMine(e) {
  table.onMine(e);
  G.bot?.onEvent(e);
  const playing = G.screen === 'play';
  const col = hero.pal.light;
  // effects run on the title screen too
  if (e.type === 'ring' && me.drone.lastRing) { const p = W(me.drone.lastRing); fx.burst(p, col, { n: 26, speed: 0.6 }); fx.shock(p, col, 0.2); }
  if (e.type === 'spark') fx.burst(W(me.drone.pos), 0xffc860, { n: 12, speed: 0.35, life: 0.4 });
  if (e.type === 'pulse') fx.shock(W(me.drone.pos), col, T.pulseRangeM);
  if (e.type === 'catch' && e.grade === 'perfect') fx.burst(W(me.ball.xf.pos), 0xffd890, { n: 14, speed: 0.3, life: 0.5 });
  if (e.type === 'drawerDone' && e.open) fx.burst(W(me.drawerXf.pos).add(new THREE.Vector3(0, 0.03, -0.06)), 0xffc860, { n: 14, speed: 0.15, up: 0.2, g: 0, life: 1, spread: 0.06 });
  if (!playing) return;

  if (e.type === 'spark') { G.sparkN = table.time - G.sparkT < 2.5 ? G.sparkN + 1 : 0; G.sparkT = table.time; e.n = G.sparkN; }
  if (e.type === 'ring') e.n = me.drone.ring.n;
  cue(e.type, e);
  switch (e.type) {
    case 'ring': cam.kick(0.25); buzz(0.5, 120); G.flash = 0.03; break;
    case 'spark': buzz(0.25, 50); break;
    case 'place': if (!e.soft) { cam.kick(0.15); buzz(0.2, 30); } break;
    case 'switch': buzz(0.3, 25); break;
    case 'drawerDone': cam.kick(e.open ? 0.1 : 0.25); buzz(0.3, 40); break;
    case 'catch': {
      cam.kick(0.2); buzz(e.grade === 'perfect' ? 0.6 : 0.35, 50); G.misses = 0;
      if (G.session.free) { const s = screenOf(me.ball.xf.pos, 0.08); hud.pop(s.x, s.y, `${e.grade === 'perfect' ? 'Perfect' : 'Caught'} ×${e.streak}`, e.grade === 'perfect' ? 'good' : 'plain'); }
      break;
    }
    case 'early': { const s = screenOf(me.ballHoldXf().pos, -0.08); hud.pop(s.x, s.y, 'Too early', 'plain'); break; }
    case 'miss': {
      const s = screenOf(me.ballHoldXf().pos, 0.05); hud.pop(s.x, s.y, 'Too late', 'bad'); cam.kick(0.3);
      if (++G.misses === 3 && prefs.hints) hud.toast('Press as the dashed ring meets the circle. Automatic catching is in Settings.');
      break;
    }
    case 'refuse': if (e.why === 'empty') hud.toast('The mug is empty. Put it down and it refills.'); break;
    case 'cooldown': { const s = screenOf(me.drone.pos, 0.06); hud.pop(s.x, s.y, 'Recharging', 'plain'); break; }
  }
  if (!G.session.over) award(G.session.record(e), where(e));
}

const PEER_QUIET = new Set(['reach', 'trigger', 'button', 'windup', 'sipStart', 'early', 'lift', 'grab', 'spark', 'cooldown', 'landed']);
const SAYS = { wave: 'waves', cheer: 'thumbs up', sip: 'sips', miss: 'oops', ring: 'nice flying' };
function onTable(type, d) {
  const playing = G.screen === 'play';
  switch (type) {
    case 'seat': {
      const st = others[d.i - 1];
      st.body.visible = d.kind !== 'empty';
      for (const s of st.shHands) s.userData.o = d.kind === 'empty' ? 0 : 0.35;
      hud.tag(d, css(st.pal.light));
      break;
    }
    case 'join': if (playing) { hud.toast(`${d.name} sat down at your table`, true); cue('join'); } break;
    case 'leave': if (playing) { hud.toast(`${d.name} left the table`); cue('leave'); } break;
    case 'peer': {
      const { seat, e } = d, st = others[seat.i - 1], a = seat.actor;
      if (e.type === 'ring' && a.drone.lastRing) fx.burst(toWorld(seat.i, a.drone.lastRing), st.pal.light, { n: 12, speed: 0.4 });
      if (e.type === 'pulse') fx.shock(toWorld(seat.i, a.drone.pos), st.pal.light, 0.25);
      if (!playing) break;
      if (!PEER_QUIET.has(e.type)) audio.cue(e.type, e, { gain: 0.22, pan: seat.i === 1 ? 0.5 : -0.5 });
      if (SAYS[e.type] && (e.type !== 'ring' || seat.kind === 'peer')) hud.say(seat, SAYS[e.type]);
      if (e.type === 'catch' && e.streak % 3 === 0) hud.say(seat, `×${e.streak}`);
      break;
    }
    case 'invite':
      if (!playing) break;
      if (d.kind === 'wave') hud.toast(`${d.seat.name} waved at you. Wave back!`);
      else if (d.kind === 'cheer') hud.toast(`${d.seat.name} gave a thumbs up`);
      else if (d.kind === 'sip' && me.holding === 'mug') hud.toast(`${d.seat.name} is sipping. Join in for a toast!`);
      break;
    case 'together':
      if (!playing || G.session.over) break;
      cue('together'); hud.say(d.seat, '♥');
      hud.toast(`${d.label} with ${d.seat.name}`, true);
      award(G.session.record({ type: 'together', label: d.label }), where(d));
      break;
    case 'starUp':
      if (playing && me.holding === 'pad') { cue('starUp'); hud.toast('A golden star appeared. Fly into it first!'); }
      break;
    case 'star': {
      const p = W(table.starAt);
      fx.burst(p, 0xffc040, { n: 40, speed: 0.7, life: 0.9 }); fx.shock(p, 0xffc040, 0.3);
      if (!playing) break;
      if (d.mine) { cue('star'); buzz(0.7, 200); G.flash = 0.05; if (!G.session.over) { const r = G.session.record({ type: 'star' }); r.feat = 0; award(r, me.drone.pos); } if (G.session.free) hud.toast('You caught the golden star!', true); }
      else if (d.who) { hud.say(d.who, '★'); if (me.holding === 'pad') hud.toast(`${d.who.name} caught the golden star`); }
      break;
    }
    case 'glow':
      fx.burst(new THREE.Vector3(0, 1.3, 0), 0xffb860, { n: 90, speed: 0.5, life: 2.2, g: 0.15, spread: 1.2 });
      if (!playing) break;
      cue('glow'); hud.banner('Everyone pitched in', 'Table glow'); G.flash = 0.05;
      if (!G.session.over) award(G.session.record({ type: 'glow' }), where(d));
      break;
  }
}

// ------------------------------------------------------------------ simulation
const STEP = 1 / T.stepHz;
function step(dt) {
  if (G.bot) G.bot.update(dt);
  else if (G.screen === 'play' && !G.manual) Object.assign(me.input, input.sample(dt));
  me.update(dt);
  if (me.events.length) { const evs = me.events.splice(0); for (const e of evs) onMine(e); }
  if (G.screen === 'play' && !G.session.over) {
    G.session.update(dt);
    const r = G.session.settle(me); if (r.completed.length) award(r, null);
  }
  table.update(dt);
}

function advance(dt) {
  const target = G.slow ? T.slowMoScale : G.finale > 0 && !prefs.reduced ? 0.35 : 1;
  G.finale = Math.max(0, G.finale - dt);
  G.timeScale = damp(G.timeScale, target, T.slowMoEaseRate, dt);
  G.acc += dt * G.timeScale * G.speed;
  let n = 0; const cap = (stage.lite ? T.stepHz : T.maxStepsPerFrame) * G.speed;
  while (G.acc >= STEP && n < cap) { step(STEP); G.acc -= STEP; n++; }
  if (n >= cap) G.acc = 0;
  return n * STEP;
}

// ------------------------------------------------------------------ render
function draw(dt, simDt) {
  G.syncDt = (G.syncDt || 0) + simDt;
  if (!G.skipDraw) { for (const s of stations) s.sync(G.syncDt); G.syncDt = 0; }
  if (G.override) G.override(dt, stage.camera); else cam.update(dt, me);
  star.update(simDt, table.star.live, toWorld(0, table.starAt, _w));
  fx.update(simDt, stage.camera);
  G.glowK = damp(G.glowK, table.glowing ? 1 : 0, 2, dt);
  G.flash = damp(G.flash, 0, 6, dt);
  const fl = prefs.reduced ? 0 : prefs.flash / 100;
  stage.fx.flash = G.flash * fl;
  stage.fx.slow = prefs.reduced ? 0 : clamp((1 - G.timeScale) / (1 - T.slowMoScale)) * (G.slow ? 1 : 0.5);
  stage.fx.exposure = 1 + G.glowK * 0.12;
  stage.key.intensity = 5.5 + G.glowK * 1.5;
  if (G.glowK > 0.5 && fx.rand() < simDt * 12) fx.burst(_w.set((fx.rand() - 0.5) * 1.6, 1.9, (fx.rand() - 0.5) * 1.6), 0xffb860, { n: 1, speed: 0.05, life: 2.5, g: 0.25 });
  G.drawDt = (G.drawDt || 0) + simDt;
  if (!G.skipDraw) { stage.render(G.drawDt); G.drawDt = 0; }
}

function drawHud(dt) {
  const s = G.session, g = s.goal, dev = input.device;
  hud.goal(s); hud.score(s.score, dt); hud.actions(me); hud.legend(me, dev, input.keys);
  hud.want(g && g.obj !== me.current ? g.obj : null);
  const showHint = prefs.hints && !s.over && (s.free ? true : s.round === 0 || s.goalT > T.hintAfterSec || (me.holding === 'pad'));
  hud.html('hint', showHint && !(me.holding === 'pad' && s.free && dev !== 'touch') ? hintFor(g, me, dev, input.keys) : '');
  const gl = table.glowing;
  $('glow-bar').style.transform = `scaleX(${gl ? 1 : table.glow})`;
  hud.text('glow-label', gl ? 'Glowing!' : 'Table glow');
  body.classList.toggle('glowing', gl);
  body.classList.toggle('free', s.free);
  const peers = table.peers;
  hud.text('net-text', G.net === 'live' ? (peers ? `${peers + 1} live` : 'Live') : G.net === 'joining' ? 'Joining' : 'Solo');
  $('net').classList.toggle('live', G.net === 'live');
  $('pulse').classList.toggle('cool', me.drone.pulseCool > 0);

  if ((G.measureT = (G.measureT || 0) - dt) <= 0) { G.measureT = 0.5; measure(); }
  // goal marker
  const mk = $('marker');
  let markAt = null, label = '';
  if (g && !me.task && OBJECTS.includes(g.obj) && prefs.hints) { markAt = anchors(g.obj).at(-1)[0]; label = g.obj === G.hover ? '' : NAMES[g.obj]; }
  else if (me.holding === 'pad' && me.ready && g?.kind === 'ring') markAt = me.drone.ring.pos;
  mk.classList.toggle('on', !!markAt);
  if (markAt) {
    const p = screenOf(markAt, me.holding === 'pad' ? 0.13 : 0.11);
    hud.place(mk, clamp(p.x, 30, innerWidth - 30), clamp(p.y, 30, innerHeight - 30));
    if (mk.lastChild.textContent !== label) mk.lastChild.textContent = label;
  }
  // hover label
  const hv = $('hover'), hobj = G.hover && !me.task ? G.hover : null;
  hv.classList.toggle('on', !!hobj && OBJECTS.includes(hobj));
  if (hobj && OBJECTS.includes(hobj)) {
    const p = screenOf(anchors(hobj).at(-1)[0], 0.1);
    hud.text('hover', verb(hobj, me));
    hud.place(hv, clamp(p.x, 90, innerWidth - 90), p.y - 14, 'translate(-50%, -100%)');
  }
  for (const b of hud.dock) b.classList.toggle('focus', dev === 'gamepad' && b.dataset.obj === G.hover);

  // catch timing ring
  const cr = $('catch'), air = me.holding === 'ball' && me.ballState === 'air' && !me.assist;
  cr.classList.toggle('on', air);
  let now = false;
  if (air) {
    const p = screenOf(me.ballHoldXf().pos), toGo = me.tossHit - me.tossT;
    now = toGo <= T.catchWindowSec;
    hud.place(cr, p.x, p.y);
    cr.lastChild.style.transform = `scale(${(1 + Math.max(0, toGo) * 2.4).toFixed(3)})`;
    cr.classList.toggle('now', now && !me.locked); cr.classList.toggle('ok', !!me.locked && me.locked !== 'miss');
  }
  $('act').classList.toggle('now', now && !me.locked);

  for (const seat of table.seats) {
    const t = hud.tags.get(seat.i); if (!t) continue;
    const p = project(toWorld(seat.i, _w.set(0, 1.42, -0.05), _w));
    t.el.style.visibility = p.on && p.x > -40 && p.x < innerWidth + 40 ? 'visible' : 'hidden';
    hud.place(t.el, clamp(p.x, 70, innerWidth - 70), Math.max(p.y, G.tagTop || 100), 'translate(-50%, -100%)');
    if (seat.kind === 'peer') { const txt = seat.goals === 9 ? 'free play' : `${seat.score}`; if (t.el.children[1].textContent !== txt) t.el.children[1].textContent = txt; }
  }
  hud.update(dt);

  // machine-readable mirror for tests
  hud.data('mode', s.free ? 'free' : 'goals'); hud.data('score', s.score); hud.data('goals', s.done);
  hud.data('goal', g ? g.kind : ''); hud.data('holding', me.holding || ''); hud.data('phase', me.phase);
  hud.data('ready', me.ready ? 1 : 0); hud.data('lamp', me.lampOn ? 1 : 0); hud.data('drawer', me.drawerOpen ? 1 : 0);
  hud.data('coffee', me.coffee); hud.data('ball', me.ballState); hud.data('catches', me.stats.catches); hud.data('sips', me.stats.sips);
  hud.data('tricks', me.stats.flips); hud.data('rings', me.stats.rings); hud.data('sparks', me.stats.sparks);
  hud.data('online', G.net === 'live' ? 1 : 0); hud.data('peers', peers);
  hud.data('peeracts', table.seats.filter(q => q.kind === 'peer').map(q => (q.actor.current || 'idle') + (q.actor.lampOn ? '+lamp' : '')).join(','));
  hud.data('lx', me.input.lx.toFixed(1)); hud.data('rt', me.input.rt.toFixed(1));
  hud.data('slow', G.slow ? 1 : 0); hud.data('seated', table.seats.filter(q => q.kind !== 'empty').length);
}

// ------------------------------------------------------------------ layout
function layoutView() {
  const w = innerWidth, h = innerHeight, c = stage.camera;
  stage.resize(w, h, TRAILER ? 1 : undefined);
  if (G.screen === 'title') {
    // shift the scene away from the title text
    if (w / h > 1.1) c.setViewOffset(w, h, -w * 0.16, 0, w, h); else c.setViewOffset(w, h, 0, h * 0.2, w, h);
  } else c.clearViewOffset();
  cam.fixedView = G.screen === 'title';
  cam.bias = input.device === 'touch' ? 0.05 : 0.02;
  measure();
}
function measure() {
  if ($('hud').hidden) return;
  const narrow = innerWidth <= 760 || innerWidth <= innerHeight;
  G.tagTop = (narrow ? $('goal') : document.querySelector('.tools')).getBoundingClientRect().bottom + 34;
}
addEventListener('resize', layoutView);

// ------------------------------------------------------------------ input wiring
const enders = [];
enders.push(touchStick($('stick-l'), v => { input.touch.l = v; }));
enders.push(touchStick($('stick-r'), v => { input.touch.r = v; }));
enders.push(holdButton($('climb'), () => { input.touch.up = 1; }, () => { input.touch.up = 0; }));
enders.push(holdButton($('sink'), () => { input.touch.sink = 1; }, () => { input.touch.sink = 0; }));
enders.push(holdButton($('flip'), () => action('act')));
enders.push(holdButton($('pulse'), () => action('pulse')));
enders.push(holdButton($('act'), () => action('act')));
enders.push(holdButton($('down'), () => action('down')));
for (const b of hud.dock) tapButton(b, () => {
  const o = b.dataset.obj;
  if (me.holding === o && !G.bot) action('down'); else action(o);
});

let drag = null;
canvas.addEventListener('pointerdown', e => {
  setDevice(e.pointerType === 'mouse' ? 'keys' : 'touch');
  if (G.screen !== 'play') return;
  if (e.button === 2) { if (me.holding) action('down'); return; }
  if (e.button !== 0 || drag) return;
  // timing-critical: act on press while the ball is in hand
  if (me.holding === 'ball' && !G.bot) { action('act'); return; }
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
  try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
});
canvas.addEventListener('pointermove', e => {
  if (G.screen !== 'play') return;
  if (drag && drag.id === e.pointerId) {
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > T.tapSlopPx) { drag.moved = true; cam.dragging = true; canvas.classList.add('grabbing'); }
    if (drag.moved) cam.drag(e.clientX - drag.x, e.clientY - drag.y);
    drag.x = e.clientX; drag.y = e.clientY;
  } else if (e.pointerType === 'mouse') {
    G.mouse = [e.clientX, e.clientY];
  }
});
canvas.addEventListener('pointerleave', () => { G.mouse = null; if (input.device === 'keys') G.hover = null; });
const endDrag = (e, cancel) => {
  if (!drag || drag.id !== e.pointerId) return;
  const d = drag; drag = null; cam.dragging = false; canvas.classList.remove('grabbing');
  if (cancel || d.moved || G.screen !== 'play' || G.bot) return;
  const obj = pickAt(e.clientX, e.clientY);
  if (me.holding === 'mug') { if (!obj || obj === 'mug') action('act'); else action(obj); return; }
  if (me.holding === 'pad') return; // stray clicks shouldn't drop the controller
  if (obj) action(obj);
};
canvas.addEventListener('pointerup', e => endDrag(e, false));
canvas.addEventListener('pointercancel', e => endDrag(e, true));
canvas.addEventListener('lostpointercapture', e => endDrag(e, true));

let binding = null;
addEventListener('keydown', e => {
  if (binding) { e.preventDefault(); e.stopPropagation(); finishBind(e.code); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if ($('menu').open) return;
  if (G.screen !== 'play') { if (e.code === 'Escape' && G.screen === 'results') toTitle(); return; }
  if (e.code === 'Escape' || e.code === 'KeyP' && !input.actionFor('KeyP')) { e.preventDefault(); action('menu'); return; }
  const a = input.actionFor(e.code); if (!a) return;
  if ((e.code === 'Enter' || e.code === 'Space') && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return;
  e.preventDefault();
  if (e.repeat) return;
  setDevice('keys');
  input.press(a);
  action(a);
});
addEventListener('keyup', e => { const a = input.actionFor(e.code); if (a) input.lift(a); });
addEventListener('blur', dropInput);
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setDevice('touch'); }, true);

// ------------------------------------------------------------------ menus
const menu = $('menu');
let pane = 'pause', stopBoard = null, period = 'daily';
const TITLES = { pause: 'Paused', settings: 'Settings', help: 'How to play', board: 'Leaderboard', table: 'At the table' };
function showPane(p) {
  pane = p; binding = null;
  for (const s of menu.querySelectorAll('[data-pane]')) s.hidden = s.dataset.pane !== p;
  $('menu-title').textContent = TITLES[p];
  menu.querySelector('footer').hidden = p === 'pause';
  $('menu-scroll').scrollTop = 0;
  stopBoard?.(); stopBoard = null;
  if (p === 'pause') {
    const s = G.session;
    $('pause-note').textContent = s.free ? 'Free play. Take your time.' : `Goal ${Math.min(s.index + 1, s.goals.length)} of ${s.goals.length}: ${s.goal?.title ?? 'done'}. ${s.score} points.`;
    $('restart').textContent = s.free ? 'Start an evening of goals' : 'Start a new evening';
    $('to-free').hidden = s.free;
  }
  if (p === 'settings') fillSettings();
  if (p === 'help') fillHelp();
  if (p === 'board') watchBoard();
}
function openMenu(p) {
  if (p === 'table') fillRoster();
  if (G.screen === 'play') { dropInput(); G.peek = p === 'table'; setScreen('paused'); syncNet(); audio.loops(0, 0, 0); }
  cue('ui');
  showPane(p);
  if (!menu.open) menu.showModal();
  (p === 'pause' ? $('resume') : $('back')).focus({ preventScroll: true });
}
function closeMenu() { if (menu.open) { menu.close(); closed(); } }
function closed() {
  if (menu.open) return;
  binding = null; stopBoard?.(); stopBoard = null;
  if (G.screen === 'paused') { G.peek = false; setScreen('play'); syncNet(); last = performance.now(); document.activeElement?.blur?.(); }
}
menu.addEventListener('close', closed);
menu.addEventListener('cancel', e => { e.preventDefault(); if (binding) finishBind('Escape'); else closeMenu(); });
menu.addEventListener('click', e => { if (e.target === menu) closeMenu(); });
$('close').onclick = $('resume').onclick = () => { cue('back'); closeMenu(); };
$('back').onclick = () => { cue('back'); if (G.screen === 'paused' && !G.peek) showPane('pause'); else closeMenu(); };
for (const b of menu.querySelectorAll('[data-go]')) b.onclick = () => { cue('ui'); showPane(b.dataset.go); };
const leaveTo = fn => () => { cue('ui'); G.screen = 'switching'; G.peek = false; closeMenu(); fn(); };
$('restart').onclick = leaveTo(() => startGame(false));
$('to-free').onclick = leaveTo(() => startGame(true));
$('quit').onclick = leaveTo(toTitle);
$('play').onclick = () => { cue('ui'); startGame(false); };
$('free').onclick = () => { cue('ui'); startGame(true); };
$('open-settings').onclick = () => openMenu('settings');
$('open-help').onclick = () => openMenu('help');
$('open-board').onclick = () => openMenu('board');
$('pause').onclick = () => openMenu('pause');
$('net').onclick = () => openMenu('table');
$('slow').onclick = e => { if (e.detail) e.currentTarget.blur(); action('slow'); };
$('mute').onclick = e => { if (e.detail) e.currentTarget.blur(); toggleMute(); };
$('again').onclick = () => { cue('ui'); startGame(false); };
$('res-free').onclick = () => { cue('ui'); startGame(true); };
$('res-home').onclick = () => { cue('back'); toTitle(); };
$('post').onclick = post;

function toggleMute() { prefs.mute = !prefs.mute; applyPrefs(); savePrefs(); }
const savePrefs = () => store.set(PREF_KEY, prefs);
function applyPrefs() {
  const r = prefs.reduced;
  body.classList.toggle('reduced', r); document.documentElement.classList.toggle('large', prefs.large);
  cam.shake = r ? 0 : prefs.shake / 100; cam.motion = r ? 0.3 : 1;
  fx.scale = r ? Math.min(0.3, prefs.flash / 100) : prefs.flash / 100;
  me.assist = prefs.assist; me.rumbleScale = r ? 0 : 1;
  if (prefs.assist && G.screen !== 'title') G.assisted = true;
  $('mute').setAttribute('aria-pressed', prefs.mute); $('mute').setAttribute('aria-label', prefs.mute ? 'Unmute' : 'Mute');
  $('mute-icon').setAttribute('href', prefs.mute ? '#i-mute' : '#i-sound');
  hero.setSkin(skins[prefs.tone]);
  if (table.companions !== prefs.companions) table.setCompanions(prefs.companions);
  audio.mix();
}

const FIELDS = ['music', 'sfx', 'captions', 'reduced', 'shake', 'flash', 'rumble', 'large', 'assist', 'hints', 'online', 'companions', 'quality'];
for (const f of FIELDS) {
  const el = $('set-' + f);
  el.addEventListener(el.type === 'range' ? 'input' : 'change', () => {
    prefs[f] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
    if ((f === 'music' || f === 'sfx') && prefs[f] > 0) prefs.mute = false;
    applyPrefs(); savePrefs(); fillSettings();
    if (f !== 'music') cue('ui');
  });
}
const SWATCH = { d: '#e8c0a4', a: '#d4a080', b: '#a8714c', c: '#6a4330' };
for (const t of ['d', 'a', 'b', 'c']) {
  const b = document.createElement('button'); b.style.background = SWATCH[t]; b.dataset.tone = t;
  b.setAttribute('role', 'radio'); b.setAttribute('aria-label', TONE_NAMES[t]); b.title = TONE_NAMES[t];
  b.onclick = () => { prefs.tone = t; applyPrefs(); savePrefs(); fillSettings(); cue('ui'); };
  $('set-tone').append(b);
}
const FX_NAMES = { anticipate: 'Anticipation', preshape: 'Finger pre-shaping', followThrough: 'Follow-through', idle: 'Idle breathing and sway', stagger: 'Staggered fingers', weight: 'Weight' };
for (const f in FX) {
  const l = document.createElement('label'); l.className = 'field'; l.textContent = FX_NAMES[f] || f;
  const c = document.createElement('input'); c.type = 'checkbox'; c.checked = FX[f]; c.onchange = () => { FX[f] = c.checked; };
  l.append(c); $('fx-list').append(l);
}
function fillSettings() {
  for (const f of FIELDS) { const el = $('set-' + f); if (el.type === 'checkbox') el.checked = prefs[f]; else el.value = prefs[f]; }
  $('set-shake').disabled = prefs.reduced;
  for (const b of $('set-tone').children) b.setAttribute('aria-checked', b.dataset.tone === prefs.tone);
  $('quality-note').textContent = `Now ${QUALITY[stage.q]}. Changes apply after reloading.`;
  const list = $('binds'); list.textContent = '';
  const used = {}; for (const c of Object.values(input.keys)) used[c] = (used[c] || 0) + 1;
  for (const [a, label] of BINDINGS) {
    const row = document.createElement('div'); row.className = 'field';
    const sp = document.createElement('span'); sp.textContent = label;
    const b = document.createElement('button'); b.className = 'bind'; b.textContent = keyName(input.keys[a]);
    if (used[input.keys[a]] > 1) { b.classList.add('clash'); b.title = 'This key is used twice'; }
    b.setAttribute('aria-label', `${label}: ${keyName(input.keys[a])}`);
    b.onclick = () => { fillSettings(); const nb = [...list.querySelectorAll('.bind')][BINDINGS.findIndex(x => x[0] === a)]; binding = a; nb.textContent = 'Press a key'; nb.classList.add('wait'); nb.focus(); };
    row.append(sp, b); list.append(row);
  }
}
function finishBind(code) {
  const a = binding; binding = null;
  if (code !== 'Escape') { prefs.keys = { ...prefs.keys, [a]: code }; input.rebind(prefs.keys); hud.keys(input.keys); savePrefs(); }
  fillSettings();
  [...$('binds').querySelectorAll('.bind')][BINDINGS.findIndex(x => x[0] === a)]?.focus();
}
$('reset-keys').onclick = () => { prefs.keys = {}; input.rebind({}); hud.keys(input.keys); savePrefs(); fillSettings(); };

function fillHelp() {
  const K = a => keyName(input.keys[a]);
  const rows = input.device === 'touch' ? [
    ['Pick up', 'Tap something on the table or in the bar below. Drag to look around.'],
    ['Fly', 'Left stick moves the drone. The arrows climb and descend.'],
    ['Beam', 'Push the right stick toward a spark to pull it in. The pulse button grabs every spark nearby.'],
    ['Coffee', 'Tap Sip. Put an empty mug down and it refills.'],
    ['Ball', 'Tap Toss, then tap anywhere as the dashed ring meets the circle.'],
    ['Slow motion', 'The stopwatch slows everything down so you can watch the fingers.'],
  ] : input.device === 'gamepad' ? [
    ['Pick up', 'L1 / R1 choose, ✕ picks up, ○ puts down.'],
    ['Fly', 'Left stick moves. R2 climbs, L2 descends.'],
    ['Beam', 'Right stick aims the beam. ○ sends a magnet pulse.'],
    ['Tricks', '✕ flips, △ spins, □ rolls. Share puts the controller down.'],
    ['Gestures', 'D-pad up waves, D-pad down gives a thumbs up. R3 toggles slow motion.'],
  ] : [
    ['Pick up', `Click something on the table, or press ${['pad', 'mug', 'ball', 'drawer', 'lamp'].map(K).join(' ')}. Drag to look around.`],
    ['Use', `${K('act')} sips, tosses and catches. ${K('down')} or right-click puts it down.`],
    ['Fly', `${['fwd', 'left', 'back', 'right'].map(K).join(' ')} move the drone. ${K('up')} climbs, ${K('sink')} descends.`],
    ['Beam', `Arrow keys aim the beam at sparks. ${K('pulse')} sends a magnet pulse.`],
    ['Tricks', `${K('act')} flips, ${K('spin')} spins, ${K('roll')} rolls.`],
    ['Ball', `Press ${K('act')} to toss and again as the dashed ring meets the circle.`],
    ['More', `${K('wave')} waves, ${K('cheer')} gives a thumbs up, ${K('slow')} slows time, ${K('mute')} mutes, Esc pauses. A game controller works too.`],
  ];
  const dl = $('help-list'); dl.textContent = '';
  for (const [a, b] of rows) { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = a; dd.textContent = b; dl.append(dt, dd); }
}
function fillRoster() {
  const ul = $('roster'); ul.textContent = '';
  const row = (c, name, info) => { const li = document.createElement('li'); li.innerHTML = '<i></i><span></span><span></span>'; li.style.setProperty('--c', css(c)); li.children[1].textContent = name; li.children[2].textContent = info; ul.append(li); };
  row(hero.pal.light, 'You', G.session.free ? 'Free play' : `${G.session.score}`);
  for (const s of table.seats) if (s.kind !== 'empty') row(others[s.i - 1].pal.light, s.name, s.kind === 'bot' ? 'Computer' : s.goals === 9 ? 'Free play' : `${s.score} · ${s.goals}/8`);
  $('roster-note').textContent = !prefs.online ? 'Live tables are off. Turn them on in Settings.' : G.net === 'live' ? (table.peers ? 'You are sharing this table live.' : 'You have a live seat. Other players will join you here.') : 'Playing offline on this device.';
}
function watchBoard() {
  stopBoard?.(); stopBoard = null;
  for (const b of document.querySelectorAll('[data-period]')) b.setAttribute('aria-pressed', b.dataset.period === period);
  const list = $('board-list'), note = $('board-note'); list.textContent = '';
  if (!client) { note.textContent = 'The leaderboard is unavailable offline.'; return; }
  note.textContent = 'Loading…';
  const row = r => { const li = document.createElement('li'); if (r.playerId === client.playerId) li.className = 'me'; for (const v of [r.rank, r.name, r.score]) { const s = document.createElement('span'); s.textContent = v; li.append(s); } list.append(li); };
  try {
    stopBoard = client.board('evening-v1').watch({ period, limit: 10 }, ({ rows, me: mine }) => {
      list.textContent = ''; rows.forEach(row);
      if (mine && !rows.some(r => r.playerId === mine.playerId)) row(mine);
      note.textContent = rows.length ? '' : 'No scores yet. Finish an evening and post yours.';
    }, () => { note.textContent = list.children.length ? 'Showing the last scores received.' : 'The leaderboard can’t be reached right now.'; });
  } catch { note.textContent = 'The leaderboard can’t be reached right now.'; }
}
for (const b of document.querySelectorAll('[data-period]')) b.onclick = () => { period = b.dataset.period; watchBoard(); };

// ------------------------------------------------------------------ loop
let last = performance.now(), perfT = 0, perfN = 0;
function tick(dt) {
  input.flying = me.holding === 'pad';
  input.enabled = G.screen === 'play';
  if (!TRAILER) input.poll();
  if (G.screen === 'paused') {
    if (!G.peek) return;
    for (let n = Math.min(30, Math.round(dt / STEP)); n > 0; n--) table.update(STEP);
    if ((G.rosterT = (G.rosterT || 0) - dt) <= 0) { G.rosterT = 1; fillRoster(); }
    return;
  }
  const simDt = advance(dt);
  if (G.screen === 'play') {
    if (input.device === 'keys') { G.hover = G.mouse && !drag?.moved ? pickAt(G.mouse[0], G.mouse[1]) : null; canvas.classList.toggle('point', !!G.hover && me.holding !== 'pad'); }
    if (G.endT > 0 && (G.endT -= dt) <= 0) finish();
  }
  const d = me.drone;
  audio.loops(G.screen === 'play' ? d.power : 0, clamp(d.vel.length() / T.droneSpeedMps), G.screen === 'play' ? d.beamOn : 0);
  audio.setEnergy(me.holding === 'pad' || table.glowing ? 1 : 0);
  if (net?.seated && (G.sendT -= dt) <= 0) {
    G.sendT = 1 / T.sendHz;
    net.send(table.enc.encode(me, { score: G.session.score, goals: G.session.free ? 9 : G.session.done, slow: G.slow, tone: TONES.indexOf(prefs.tone) }));
  }
  draw(dt, simDt);
  if (G.screen === 'play' || G.screen === 'trailer') drawHud(dt);
}
function loop(now) {
  requestAnimationFrame(loop);
  if (stage.lite) { // software GL: the timer below runs the game; draw at a modest rate
    if (document.hidden || G.screen === 'paused' || !stage.idle(now, 1000 / T.liteDrawHz)) return;
    for (const s of stations) s.sync(G.syncDt || 0); G.syncDt = 0; stage.render(G.drawDt || 0); G.drawDt = 0; stage.mark(now); return;
  }
  const raw = (now - last) / 1000; last = now;
  if (document.hidden) return;
  tick(Math.min(Math.max(raw, 0), 0.25));
  // trade resolution for frame rate when struggling
  if (G.screen === 'play' && raw < 0.5 && !stage.lite) {
    perfT += raw; perfN++;
    if (perfT > 3) {
      const avg = perfT / perfN; perfT = perfN = 0;
      if (avg > 1 / 40 && stage.scale > 0.6) { stage.scale = Math.max(0.6, stage.scale - 0.15); layoutView(); }
      else if (avg < 1 / 57 && stage.scale < 1) { stage.scale = Math.min(1, stage.scale + 0.05); layoutView(); }
    }
  }
}
function onHide(hidden) {
  dropInput(); last = performance.now();
  if (hidden && G.screen === 'play' && !DEMO && !QUICK) openMenu('pause');
  syncNet();
}
document.addEventListener('visibilitychange', () => onHide(document.hidden));
addEventListener('pagehide', e => { dropInput(); net?.pause(); if (!e.persisted) { net?.close(); client?.close(); } });
addEventListener('pageshow', e => { if (e.persisted) onHide(document.hidden); });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); $('error-text').textContent = 'The graphics context was lost. Reload to carry on.'; $('reload').onclick = () => location.reload(); $('error').hidden = false; body.dataset.screen = 'error'; });

// ------------------------------------------------------------------ go
applyPrefs(); hud.keys(input.keys);
setDevice(matchMedia('(pointer: coarse)').matches && !TRAILER ? 'touch' : 'keys');
layoutView();
for (let i = 0; i < 30; i++) step(STEP);
progress(1);
try { renderer.compile(stage.scene, stage.camera); } catch { /* optional */ }
canvas.dataset.engine = 'webgl2';

if (TRAILER) {
  const { installTrailer } = await import('./trailer.js');
  body.classList.add('trailer');
  G.screen = 'trailer'; body.dataset.screen = 'trailer'; $('loading').hidden = true; $('hud').hidden = false;
  layoutView();
  G.manual = true; G.screen = 'play';
  installTrailer({ THREE, G, stage, hero, me, others, stations, table, cam, fx, star, hud, input, assets, skins, audio, step, draw, drawHud, tick, onMine, award, STEP, startGame });
} else {
  // read-mostly handle for browser tests and tuning
  window.__handsOn = { G, me, table, cam, stage, input, audio, T, FX, Bot, pickAt, award, where: obj => screenOf(anchors(obj).at(-1)[0]) };
  if (DEMO) startGame(false); else toTitle();
  draw(0.016, 0.016);
  requestAnimationFrame(t => { last = t; loop(t); });
  if (stage.lite) {
    G.skipDraw = true; let prev = performance.now();
    setInterval(() => { const n = performance.now(), dt = Math.min(1, (n - prev) / 1000); prev = n; if (!document.hidden) tick(dt); }, 1000 / 30);
  }
  if (!DEMO || params.has('online')) {
    import('/sdk/labs.js').then(({ createLabs }) => {
      client = createLabs({ game: 'hands-on' });
      net = live(client, {
        view: (v, id) => table.view(v, id),
        clear: () => table.clearPeers(),
        status: s => { G.net = s; },
      });
      table.now = () => client.now();
      syncNet();
      if (menu.open && pane === 'board') watchBoard();
    }).catch(() => { G.net = 'offline'; });
  }
}
