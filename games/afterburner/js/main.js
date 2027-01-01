// Burn Vector: boot, screens, main loop.
import { T, F } from './tuning.js';
import * as L from './rules.js';
import { Game } from './sim.js';
import { Autopilot } from './pilot.js';
import { View } from './view.js';
import { QUALITY } from './gfx/renderer.js';
import { LIVERIES } from './gfx/skins.js';
import { Hud } from './hud.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Sound } from './audio.js';
import { scoreFor, STAGE_SONG } from './cues.js';
import { Link } from './live.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1 compresses a run for automated flow tests: an autopilot flies the
// tail of stage one, crosses into stage two and is shot down. Never recorded.
const QUICK = params.has('quick');
const bot = QUICK || params.has('autoplay');
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));

// ------------------------------------------------------------ preferences
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const PREF = 'afterburner.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const prefs = {
  quality: 'auto', music: 0.7, sfx: 0.9, muted: false,
  shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.2 : 1, rumble: true,
  invert: false, mouse: false, toggleBoost: false, doubleTap: true, autoFire: coarse, autoMissile: false,
  assist: true, guard: false, hints: true, radio: true, livery: 0, keys: clone(DEFAULT_KEYS),
};
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k])) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!['auto', 'low', 'medium', 'high', 'ultra'].includes(prefs.quality)) prefs.quality = 'auto';
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

// ------------------------------------------------------------ progress
const int = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const LIMITS = { best: 99_999_999, unlocked: 4, kills: 100_000_000, sorties: 10_000_000, wins: 10_000_000 };
const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 5 &&
  Object.keys(LIMITS).every(k => Object.hasOwn(d, k) && int(d[k], LIMITS[k]));
const blank = { best: 0, unlocked: 0, kills: 0, sorties: 0, wins: 0 };
const describe = d => `Best ${fmt(d.best)} · ${d.unlocked + 1}/5 stages · ${fmt(d.kills)} kills · ${d.wins} wins`;
let progress = { data: { ...blank }, start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };

// ------------------------------------------------------------ state
let view, hud, input, sound, link;
let game = null, pilot = new Autopilot(), screen = 'loading', mode = 'live', launchStage = 0;
let acc = 0, last = 0, loadingStage = -1, runId = 0, demoT = 0, taught = {}, idleT = 0, banked = null, startStage = 0;

function show(name) {
  screen = name;
  document.body.dataset.screen = name;
  $('title').hidden = name !== 'title';
  $('pausemenu').hidden = name !== 'paused';
  $('results').hidden = name !== 'results';
  $('hud').hidden = !(name === 'play' || name === 'paused');
  if ($('hud').hidden) hud.clearCanvas();
  syncTouch();
  input.enabled = name === 'play';
  input.clear();
  if (name !== 'play') sound.update(null, [], 0, false);
}
function syncTouch() {
  const t = input.device === 'touch';
  document.body.classList.toggle('touch', t);
  $('touch').hidden = !(t && screen === 'play');
}

function fail(msg) {
  $('errmsg').textContent = msg; $('error').hidden = false;
  document.body.dataset.screen = 'error';
  $('reload').onclick = () => location.reload();
}

// ------------------------------------------------------------ renderer
function pickQuality() {
  const q = params.get('q');
  if (q && Object.hasOwn(QUALITY, q)) return q;
  if (TRAILER) return 'high';
  if (prefs.quality !== 'auto') return prefs.quality;
  let gpu = '';
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2');
    if (!gl) return 'low';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* fall through */ }
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) return 'min';
  if (coarse || /Android|iPhone|iPad/i.test(navigator.userAgent)) return /Apple|Adreno \(TM\) [78]|Mali-G7[1-9]|Immortalis/i.test(gpu) ? 'medium' : 'low';
  if (/Intel/i.test(gpu) && !/Arc/i.test(gpu)) return 'medium';
  return 'high';
}

function makeView() {
  const old = $('scene'), c = old.cloneNode(false);
  old.replaceWith(c);
  const q = pickQuality();
  view = new View(c, TRAILER ? { ...QUALITY[q], scale: 1, maxPx: 1e8 } : q, { preserve: TRAILER });
  view.qualityName = q;
  c.dataset.engine = 'webgl2'; c.dataset.quality = q;
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (view && c === $('scene')) fail('The graphics context was lost. Reload to fly again.'); });
  view.onThunder = d => { if (screen === 'play') setTimeout(() => sound.play('thunder', 0.5, 0.8 + Math.random() * 0.3), Math.min(1500, d / 3)); };
  applyPrefs();
  resize();
}
function applyPrefs() {
  if (view) Object.assign(view.settings, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, livery: prefs.livery });
  if (hud) { hud.hintsOff = !prefs.hints; hud.radioOn = prefs.radio; hud.rollKey = rollLabel(); }
  if (game && screen !== 'title') Object.assign(game.opts, gameOpts());
}
const gameOpts = () => ({ assist: prefs.assist, guard: prefs.guard, autoFire: prefs.autoFire, autoMissile: prefs.autoMissile });

let W = 1, H = 1;
function resize() {
  W = Math.max(1, innerWidth); H = Math.max(1, innerHeight);
  const dpr = TRAILER ? 1 : Math.min(devicePixelRatio || 1, 2);
  view?.R.resize(Math.round(W * dpr), Math.round(H * dpr));
  hud?.resize(W, H);
}

// Dynamic resolution keeps the frame rate up when quality is automatic.
const perf = { t: 0, n: 0, slow: 0, fast: 0 };
function govern(dt) {
  if (prefs.quality !== 'auto' || params.get('q') || TRAILER) return;
  perf.t += dt; perf.n++;
  if (perf.t < 1.5) return;
  const avg = perf.t / perf.n; perf.t = perf.n = 0;
  const R = view.R;
  if (avg > 1 / 40) { perf.slow++; perf.fast = 0; } else if (avg < 1 / 57) { perf.fast++; perf.slow = 0; } else perf.slow = perf.fast = 0;
  if (perf.slow >= 1 && R.dyn > 0.55) { R.dyn = Math.max(0.55, R.dyn - 0.12); perf.slow = 0; resize(); }
  else if (perf.fast >= 4 && R.dyn < 1) { R.dyn = Math.min(1, R.dyn + 0.06); perf.fast = 0; resize(); }
}

async function ensure(stage) {
  if (!view.ready(stage)) {
    loadingStage = stage;
    document.body.classList.add('loading');
    $('loadtext').textContent = `Charting ${L.STAGES[stage].name}`;
    try { await view.load(stage); } finally { if (loadingStage === stage) { loadingStage = -1; document.body.classList.remove('loading'); } }
  }
}

// ------------------------------------------------------------ flow
function newGame(stage, opts, seed = (Math.random() * 2 ** 32) >>> 0) {
  const g = new Game({ seed, stage, course: view.courses[stage], opts });
  return g;
}

async function toTitle() {
  const id = ++runId;
  link.leave();
  game = null;
  progress.menu();
  show('title');
  refreshRecord();
  sound.score(scoreFor(null));
  await startDemo(launchStage, id);
}
async function startDemo(stage, id = runId) {
  try { await ensure(stage); } catch (e) { return fail(`Terrain data failed to load (${e.message}).`); }
  if (id !== runId) return;
  view.use(stage); view.dropIn = false; view.fade = 0;
  game = newGame(stage, { god: true, autoFire: false });
  // skip ahead into the action
  for (let i = 0; i < 60 * 5; i++) { game.step(1 / 60, pilot.input(game, 1 / 60)); }
  game.events.length = 0;
  demoT = 0;
  view.calm = true;
  view.override = demoCam;
}

// The backdrop pilot cruises and only occasionally opens fire.
function demoInput(g, h) {
  const i = pilot.input(g, h), quiet = $('dlg-hangar').open || (demoT % 12) < 5;
  return { tx: i.tx * 0.5, ty: i.ty * 0.5, fire: !quiet && i.fire, missile: !quiet && i.missile, boost: !quiet && i.boost, roll: 0 };
}

// Slow cinematic orbit for the menu backdrop.
function demoCam(v, g) {
  v.hideMates = $('dlg-hangar').open;
  const p = g.p, t = demoT, narrow = W < 760 && H > 520;
  // shift pushes the subject clear of the menu (clip-space offsets)
  const shiftX = narrow ? 0 : -0.4, shiftY = narrow ? -0.45 : 0;
  if ($('dlg-hangar').open) {
    const a = 0.6 + Math.sin(t * 0.3) * 1.1 + Math.PI;
    const r = narrow ? 40 : 27;
    return { eye: v.W(p.x + Math.sin(a) * r, p.y + 8, p.z + Math.cos(a) * r), at: v.W(p.x, p.y, p.z), fov: narrow ? 62 : 42, shiftX: narrow ? 0 : -0.45, shiftY: narrow ? -0.55 : 0 };
  }
  const seg = Math.floor(t / 12) % 3, u = (t % 12) / 12;
  let eye, at;
  const k = narrow ? 1.5 : 1.15;
  if (seg === 0) { eye = v.W(p.x - (16 - u * 8) * k, p.y + 4 + u * 2, p.z + (22 - u * 6) * k); at = v.W(p.x - 2, p.y, p.z - 4); }
  else if (seg === 1) { eye = v.W(p.x + 10 - u * 14, p.y + 6, p.z - 30 * k); at = v.W(p.x, p.y + 2, p.z + 40); }
  else { eye = v.W(p.x + 24 * k, p.y + 1 + u * 4, p.z + (-8 + u * 22) * k); at = v.W(p.x, p.y + 1, p.z); }
  return { eye, at, fov: narrow ? 62 : 46, roll: 0.08 * Math.sin(t * 0.4), shiftX, shiftY };
}

async function launch(m = mode, stage = launchStage) {
  const id = ++runId;
  mode = m;
  link.leave();
  sound.prepare();
  sound.request(...STAGE_SONG[stage]);
  game = null;
  show('play');
  hud.reset(); hud.clearCanvas();
  for (const k of Object.keys($('hud').dataset)) delete $('hud').dataset[k];
  try { await ensure(stage); } catch (e) { return fail(`Terrain data failed to load (${e.message}).`); }
  if (id !== runId) return;
  view.use(stage); view.override = null; view.calm = view.hideMates = false; view.dropIn = true; view.fade = 0;
  game = newGame(stage, gameOpts());
  taught = {}; idleT = 0; banked = { kills: 0, sorties: 0, wins: 0 }; acc = 0;
  startStage = stage;
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  if (bot) game.unranked = true;
  if (QUICK && mode === 'solo') { game.lives = 1; game.w.t0 -= 40000; game.enterStage(true); game.events.splice(0, 1); }
  else progress.start('sortie-v1');
  setNet(mode === 'live' ? 'connecting' : 'off');
  if (mode === 'live') link.attach(game);
}

function setNet(s) {
  const el = $('net');
  const n = game ? game.humans : 1;
  let txt = 'OFFLINE';
  if (mode !== 'live') txt = 'SOLO';
  else if (screen === 'paused') txt = 'PAUSED';
  else if (s === 'live') txt = n > 1 ? `LIVE · ${n} PILOTS` : 'LIVE';
  else if (link.client && s === 'connecting') txt = 'CONNECTING';
  else if (link.client && s === 'retrying') txt = 'RECONNECTING';
  if (el.textContent !== txt) el.textContent = txt;
  el.classList.toggle('live', s === 'live' && mode === 'live');
}

function pause() {
  if (screen !== 'play' || !game || game.over) return;
  const live = !!game.net && game.humans > 1;
  link.leave();
  $('pausenote').textContent = `${game.info.name} · ${fmt(game.score)} pts · ${game.stats.kills} kills. ` +
    (live ? 'Your squadron flies on without you. Resume to rejoin them.' : L.isFinal(game.n) ? 'Bring down the Leviathan.' : 'Clear the corridor and reach the next stage.');
  show('paused');
  setNet('off');
  $('resume').focus({ preventScroll: true });
}
function resume() {
  if (screen !== 'paused') return;
  show('play');
  document.activeElement?.blur?.();
  last = performance.now(); acc = 0;
  if (mode === 'live') link.attach(game);
}

function record(final, won) {
  const d = progress.data, g = game;
  const reached = Math.max(d.unlocked, g.n >= 5 ? 4 : g.stage + (g.cleared && !L.isFinal(g.n) ? 1 : 0));
  const next = {
    best: Math.min(LIMITS.best, Math.max(d.best, Math.floor(g.score))),
    unlocked: Math.min(4, reached),
    kills: Math.min(LIMITS.kills, d.kills + g.stats.kills - banked.kills),
    sorties: Math.min(LIMITS.sorties, d.sorties + (final && !banked.sorties ? 1 : 0)),
    wins: Math.min(LIMITS.wins, d.wins + (won ? 1 : 0)),
  };
  banked.kills = g.stats.kills; if (final) banked.sorties = 1;
  return next;
}

function rank(g, won) {
  const mins = Math.max(1, g.time / 60), kpm = g.stats.kills / mins;
  const s = kpm / 12 + (won ? 2 : 0) + g.stats.stages * 0.4 - g.stats.deaths * 0.5 + Math.min(1, g.stats.perfects / 8);
  return s > 6.5 ? 'S' : s > 5 ? 'A' : s > 3.5 ? 'B' : s > 2 ? 'C' : 'D';
}

function finish(won) {
  const g = game, prevBest = progress.data.best;
  const ranked = startStage === 0 && !prefs.guard && !g.unranked;
  g.unranked = true;
  if (!QUICK) progress.finish(ranked ? Math.floor(g.score) : null, record(true, won));
  $('results').dataset.score = String(g.score);
  const live = mode === 'live' && g.net && g.humans > 1;
  link.leave();
  $('results').className = 'screen modal ' + (won ? 'won' : 'lost');
  $('rkicker').textContent = won ? 'ALL THEATRES SECURED' : `${g.info.name.toUpperCase()} · ${(g.cause && g.lives <= 0 ? g.cause : 'The Leviathan escaped').toUpperCase()}`;
  $('rtitle').textContent = won ? 'MISSION COMPLETE' : g.lives <= 0 ? 'SQUADRON DOWN' : 'TARGET LOST';
  $('rrank').textContent = rank(g, won);
  $('rbest').textContent = g.score > prevBest && g.score > 0 ? '★ New personal best' : `Personal best ${fmt(prevBest)}`;
  $('rbest').classList.toggle('new', g.score > prevBest && g.score > 0);
  if (!ranked && (startStage || prefs.guard)) $('rbest').textContent += ' · unranked run';
  const s = g.stats;
  fillStats($('rstats'), [['Kills', s.kills], ['Assists', s.assists], ['Best chain', s.bestChain], ['Accuracy', s.shots ? Math.round(s.hits / s.shots * 100) + '%' : '—'],
    ['Perfect dodges', s.perfects], ['Wingmen saved', s.saves], ['Crossfires', s.crossfires], ['Stages cleared', s.stages]]);
  $('continue').hidden = false;
  $('continue').firstElementChild.textContent = won ? 'FLY ON · HARDER' : live ? 'REJOIN SQUADRON' : `RETRY STAGE ${g.stage + 1}`;
  $('continue').dataset.kind = won ? 'endless' : 'retry';
  show('results');
  // count up
  const t0 = performance.now(), total = g.score;
  const tickUp = now => { const k = Math.min(1, (now - t0) / 900); $('rscore').textContent = fmt(total * (1 - (1 - k) ** 3)); if (k < 1 && screen === 'results') requestAnimationFrame(tickUp); else $('rscore').textContent = fmt(total); };
  requestAnimationFrame(tickUp);
  $('again').focus({ preventScroll: true });
  shownAt = performance.now();
}
// A key still being hammered from the fight must not skip the results.
let shownAt = 0;
const settled = e => e.detail > 0 || performance.now() - shownAt > 600;
function fillStats(dl, rows) {
  dl.replaceChildren(...rows.map(([k, v]) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = typeof v === 'number' ? fmt(v) : v; d.append(a, b); return d; }));
}

function refreshRecord() {
  const d = progress.data;
  if (launchStage > d.unlocked) launchStage = 0;
  $('record').innerHTML = d.sorties || d.best ? `BEST <b>${fmt(d.best)}</b> · ${fmt(d.kills)} KILLS · ${d.wins} ${d.wins === 1 ? 'VICTORY' : 'VICTORIES'}` : '';
  $('solo').lastElementChild.textContent = launchStage ? `Offline from ${L.STAGES[launchStage].name}` : 'Offline, with two AI wingmen';
}

// ------------------------------------------------------------ teaching
const K = a => `<kbd>${keyName(prefs.keys[a][0])}</kbd>`;
function rollLabel() { return !input ? 'ROLL' : input.device === 'touch' ? 'ROLL!' : input.device === 'pad' ? 'LB · ROLL' : `${keyName(prefs.keys.rollL[0])}/${keyName(prefs.keys.rollR[0])} ROLL`; }
function prompt(a) {
  const d = input.device;
  const P = {
    keys: { move: `${K('up')}${K('left')}${K('down')}${K('right')} to steer`, fire: `Hold ${K('fire')} for cannon`, missile: `Press ${K('missile')} to launch missiles`, roll: `${K('rollL')} or ${K('rollR')} to barrel roll`, boost: `Hold ${K('boost')} for afterburner` },
    mouse: { move: 'Move the mouse to steer', fire: 'Hold <kbd>Left click</kbd> for cannon', missile: '<kbd>Right click</kbd> to launch missiles', roll: `${K('rollL')} or ${K('rollR')} to barrel roll`, boost: `Hold ${K('boost')} for afterburner` },
    touch: { move: 'Drag on the left to steer', fire: 'Hold GUN for cannon', missile: 'Tap MISSILE to launch', roll: 'Tap ROLL to evade', boost: 'Hold BURN for afterburner' },
    pad: { move: 'Left stick to steer', fire: 'Hold <kbd>RT</kbd> for cannon', missile: 'Press <kbd>RB</kbd> to launch missiles', roll: '<kbd>LB</kbd> to barrel roll', boost: 'Hold <kbd>LT</kbd> for afterburner' },
  };
  return P[d][a];
}
function teach(g, ev, dt) {
  if (!prefs.hints || g.over || bot) return;
  const once = (k, html, dur) => { if (taught[k]) return; taught[k] = 1; hud.hint(html, dur); };
  const veteran = progress.data.sorties > 2;
  if (!veteran) {
    if (g.t > 1 && g.phase === 'intro') once('move', `${prompt('move')}. Sweep the reticle over enemies to lock on.`, 4.5);
    if (g.locks.length >= 2 && !g.stats.missiles) once('missile', `Locked! ${prompt('missile')}.`, 4);
    if (g.stats.missiles && g.t > 12 && !g.stats.shots && !prefs.autoFire) once('fire', `${prompt('fire')}. Ammunition is unlimited.`);
    if (g.t > 24 && !taught.boost && g.phase === 'combat') once('boost', `${prompt('boost')}: faster locks and bonus score.`);
  }
  for (const e of ev) {
    if (e.type === 'incoming' && (!veteran || !g.stats.rolls) && g.stats.rolls < 2) once('roll', `Missile incoming! ${prompt('roll')}.`, 3);
    if (e.type === 'cover' && !veteran) once('cover', 'Shoot the <b style="color:#ff6ad5">pink missile</b> to save your wingman.', 3.5);
    if (e.type === 'salvo' && taught.missile === 1) { taught.missile = 2; hud.hintT = 0.01; }
  }
  // late nudge for players who never fire missiles
  idleT = g.locks.length >= 3 ? idleT + dt : 0;
  if (idleT > T.hintAfterSec * 0.6) { idleT = -10; hud.hint(`${prompt('missile')}.`, 3); }
}

// ------------------------------------------------------------ loop
function onEvents(g, ev) {
  for (const e of ev) {
    if (e.type === 'stage') {
      if (e.jumped === 'quiet') continue;
      const st = L.STAGES[e.stage];
      if (screen === 'play') {
        hud.reset();
        hud.banner(st.name.toUpperCase(), `Stage ${e.stage + 1}${g.loop ? ` · Loop ${g.loop + 1}` : ''} · ${st.sub}`, '', 3.4);
        if (e.jumped) hud.feed('Joined a live squadron in flight', 'mate');
        hud.say('Overwatch', BRIEF[e.stage]);
      }
    }
    if (screen !== 'play' || TRAILER) continue;
    if (e.type === 'salvo') link.salvo(e.ids);
    else if (e.type === 'hurt') input.rumble(0.8, 0.6, 180);
    else if (e.type === 'kill' && e.mine) input.rumble(e.e.K.heavy ? 0.8 : 0.15, 0.4, e.e.K.heavy ? 250 : 50);
    else if (e.type === 'launch' && e.mine) input.rumble(0.1, 0.3, 40);
    else if (e.type === 'clear') {
      if (!QUICK) progress.checkpoint(record(false, false));
      const nx = L.stageOf(g.n + 1);
      view.R.fetchTerrain(nx).catch(() => {});
      sound.request(...STAGE_SONG[nx]);
    }
  }
}
const BRIEF = [
  'Vector One, you’re clear to engage. Sweep the islands.',
  'Stay low in the canyon. SAM sites on the floor.',
  'Hostiles holding the fjord. Watch for their cruiser.',
  'Climbing through the storm. Aces are hunting up here.',
  'This is it. The Leviathan is over the caldera.',
];

function stageSync() {
  // returns false while the needed world is still loading
  const g = game;
  if (view.stage === g.stage && view.ready(g.stage)) {
    if (g.course !== view.course) g.course = view.course;
    return true;
  }
  if (view.ready(g.stage)) { view.use(g.stage); view.dropIn = true; g.course = view.course; reanchor(g); return true; }
  if (loadingStage !== g.stage) ensure(g.stage).catch(e => fail(`Terrain data failed to load (${e.message}).`));
  return false;
}
function reanchor(g) { for (const e of g.enemies) if (e.anchor) g.anchor(e); }

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.25);
  input.padState = input.pollPad();
  if (!game || !view) return;
  if (screen === 'paused') return;
  tick(dt);
  if (screen === 'play') govern(raw);
}

function tick(dt) {
  const g = game;
  if (screen === 'title' || screen === 'results') {
    demoT += dt;
    if (screen === 'title') {
      if (g.t > g.end - 2 || g.over) { const st = g.stage; view.reset(); game = newGame(st, { god: true }); for (let i = 0; i < 300; i++) game.step(1 / 60, pilot.input(game, 1 / 60)); game.events.length = 0; return; }
      stepFixed(g, dt, h => demoInput(g, h));
    } else stepFixed(g, dt, () => ({}));
    const ev = g.events.splice(0);
    if (!stageSync()) return;
    if (!view.eye || !view.cam.init) view.frame(g, 0, W / H);
    view.handle(g, ev);
    view.frame(g, dt * g.timeScale, W / H);
    return;
  }
  if (screen !== 'play') return;
  link.update(dt);
  if (!stageSync()) { if (g.net) { g.step(0, {}); } return; }
  const simDt = stepFixed(g, dt, control);
  const ev = g.events.splice(0);
  if (!stageSync()) { g.events.unshift(...ev); return; }
  if (!view.cam.init) view.frame(g, 0, W / H);
  onEvents(g, ev);
  view.handle(g, ev);
  hud.handle(g, ev);
  teach(g, ev, dt);
  sound.update(g, ev, dt, true);
  sound.score(scoreFor(g));
  if (input.boostLatch && !g.p.boosting && g.p.boost < 0.02) input.boostLatch = false;
  view.frame(g, simDt, W / H);
  hud.update(g, view, dt);
  setNet(link.status);
  if (!$('touch').hidden) {
    const n = g.locks.length, b = $('t-locks');
    if (b.textContent !== (n ? String(n) : '')) { b.textContent = n ? String(n) : ''; $('t-missile').classList.toggle('ready', n > 0); }
  }
  const over = ev.find(e => e.type === 'over');
  if (over) finish(over.won);
}

function control(h) {
  if (!bot) return input.read();
  if (QUICK && mode === 'solo') {
    const g = game;
    if (g.n === startStage) {
      g.opts.god = true;
      // jump ahead once a few kills are banked
      if (!g.skipped && g.time > 9) { g.skipped = true; if (g.t < g.end - 1) g.w.t0 -= (g.end - 1 - g.t) * 1000; }
      if (g.skipped && g.cleared && g.t > g.end + 2.5 && g.t < g.end + 7) g.w.t0 -= (g.end + 7 - g.t) * 1000;
    } else {
      g.opts.god = false;
      if (g.t > 6 && g.p.alive) { g.p.invuln = 0; g.hurt(999, 'Missile from Hunter', [0, 0, 100]); }
    }
  }
  return pilot.input(game, h);
}

function stepFixed(g, dt, fn) {
  // Slow devices get several sub-steps; cap to avoid a spiral.
  const h = 1 / (dt > 1 / 25 ? 60 : T.stepHz);
  acc += Math.min(dt, QUICK ? 0.25 : T.maxFrameSec);
  let sim = 0;
  while (acc >= h - 1e-9) {
    const before = g.time;
    g.step(h, fn(h));
    sim += g.time - before;
    acc -= h;
  }
  return sim;
}

// ------------------------------------------------------------ menus
function on(id, fn, snd = 'uiOk') { $(id).addEventListener('click', e => { sound.play(snd, 0.8); fn(e); }); }

function openDlg(id) { const d = $(id); if (id === 'dlg-settings') buildSettings(); if (id === 'dlg-hangar') buildHangar(); if (id === 'dlg-help') buildHelp(); d.showModal(); }

function buildHelp() {
  const k = a => prefs.keys[a].slice(0, 2).map(c => `<kbd>${keyName(c)}</kbd>`).join(' ');
  const rows = [['Steer', `${K('up')}${K('left')}${K('down')}${K('right')} / arrows`, 'Left stick', 'Left side drag'], ['Cannon', `${k('fire')} / L-click`, 'RT or A', 'GUN'],
    ['Missiles', `${k('missile')} / R-click`, 'RB or B', 'MISSILE'], ['Afterburner', k('boost'), 'LT or Y', 'BURN'], ['Barrel roll', `${k('rollL')} ${k('rollR')}${prefs.doubleTap ? ' / double-tap' : ''}`, 'LB', 'ROLL'], ['Pause', k('pause'), 'Start', '❚❚']];
  $('helptable').innerHTML = '<tr><th></th><th>Keys</th><th>Pad</th><th>Touch</th></tr>' + rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
}

function buildHangar() {
  const css = c => `rgb(${c.map(v => Math.round(Math.min(1, Math.sqrt(v) * 1.5) * 255)).join(',')})`;
  $('liveries').replaceChildren(...LIVERIES.map((l, i) => {
    const b = document.createElement('button');
    b.setAttribute('aria-pressed', String(prefs.livery === i));
    b.innerHTML = `<i style="background:linear-gradient(135deg,${css(l.a)} 55%,${css(l.c)} 55%)"></i>${l.name}`;
    b.onclick = () => { prefs.livery = i; savePrefs(); applyPrefs(); sound.play('uiMove'); buildHangar(); };
    return b;
  }));
  const d = progress.data;
  $('stagesel').replaceChildren(...L.STAGES.map((s, i) => {
    const b = document.createElement('button');
    b.disabled = i > d.unlocked;
    b.setAttribute('aria-pressed', String(launchStage === i));
    b.innerHTML = `<span>${i + 1}. ${s.name}</span><small>${i > d.unlocked ? 'Locked' : s.sub}</small>`;
    b.onclick = () => { launchStage = i; sound.play('uiMove'); buildHangar(); refreshRecord(); const id = ++runId; game = null; startDemo(i, id); };
    return b;
  }));
  fillStats($('career'), [['Best score', d.best], ['Sorties', d.sorties], ['Total kills', d.kills], ['Victories', d.wins]]);
}

function buildSettings() {
  const root = $('opts'); root.replaceChildren();
  const head = t => { const h = document.createElement('h3'); h.textContent = t; root.append(h); };
  const row = (label, ctl, note) => { const r = document.createElement('label'); r.className = 'opt'; const s = document.createElement('span'); s.textContent = label; if (note) { const n = document.createElement('small'); n.textContent = note; s.append(n); } r.append(s, ctl); root.append(r); return r; };
  const changed = () => { savePrefs(); applyPrefs(); buildKeys(); };
  const toggle = (k, label, note, fn) => {
    const b = document.createElement('button'); b.type = 'button'; b.id = 'o-' + k;
    const set = () => { b.setAttribute('aria-pressed', String(prefs[k])); b.textContent = prefs[k] ? 'On' : 'Off'; };
    set(); b.onclick = e => { e.preventDefault(); prefs[k] = !prefs[k]; set(); fn?.(prefs[k]); changed(); sound.play('uiMove'); };
    row(label, b, note);
  };
  const slider = (k, label, fn) => {
    const i = document.createElement('input'); i.type = 'range'; i.min = 0; i.max = 1; i.step = 0.05; i.value = prefs[k]; i.id = 'o-' + k;
    i.oninput = () => { prefs[k] = +i.value; fn?.(+i.value); changed(); };
    row(label, i);
  };
  head('Display');
  const sel = document.createElement('select'); sel.id = 'o-quality';
  for (const [v, t] of [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']]) sel.add(new Option(t, v, false, prefs.quality === v));
  sel.onchange = () => { prefs.quality = sel.value; changed(); rebuildView(); };
  row('Graphics quality', sel, `Running at ${view.qualityName === 'min' ? 'minimum (software rendering)' : view.qualityName}`);
  slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('motion', 'Camera motion & speed blur');
  head('Audio');
  toggle('muted', 'Mute all', null, v => sound.setMuted(v));
  slider('music', 'Music', v => sound.setVolume('music', v)); slider('sfx', 'Effects', v => sound.setVolume('sfx', v));
  head('Controls');
  toggle('autoFire', 'Automatic cannon', 'Fires whenever a target is under the reticle');
  toggle('autoMissile', 'Automatic missiles', 'Launches once locks build up');
  toggle('assist', 'Aim assist', 'Bends cannon fire toward nearby targets');
  toggle('toggleBoost', 'Toggle afterburner', 'Press once instead of holding');
  toggle('invert', 'Invert pitch');
  toggle('mouse', 'Mouse steering');
  toggle('doubleTap', 'Double-tap to roll');
  toggle('rumble', 'Vibration');
  head('Assists & interface');
  toggle('guard', 'Reinforced armor', 'Take half damage. Runs are not ranked.', v => { if (v && game && screen === 'paused') game.unranked = true; });
  toggle('hints', 'Hints'); toggle('radio', 'Radio subtitles');
  head('Key bindings');
  for (const [a, label] of ACTIONS) {
    const b = document.createElement('button'); b.type = 'button'; b.id = 'k-' + a;
    b.textContent = prefs.keys[a].map(keyName).join(' / ') || '—';
    b.onclick = e => {
      e.preventDefault(); b.textContent = 'Press a key…'; b.classList.add('wait');
      input.capture = code => {
        if (code !== 'Escape' && code !== 'Backspace') { // Esc cancels
          for (const o in prefs.keys) prefs.keys[o] = prefs.keys[o].filter(c => c !== code);
          prefs.keys[a] = [code, ...prefs.keys[a]].slice(0, 3);
          if (!prefs.keys.pause.length) prefs.keys.pause = ['Escape'];
        }
        changed(); const y = root.scrollTop; buildSettings(); root.scrollTop = y;
      };
    };
    row(label, b);
  }
  const rb = document.createElement('button'); rb.type = 'button'; rb.textContent = 'Reset';
  rb.onclick = e => { e.preventDefault(); prefs.keys = clone(DEFAULT_KEYS); changed(); buildSettings(); };
  row('Restore default keys', rb);
}

async function rebuildView() {
  const stage = game ? game.stage : launchStage;
  const id = runId;
  try { const old = view; makeView(); old.R.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  catch (e) { return fail(e.message); }
  const g = game; game = null;
  await ensure(stage).catch(e => fail(e.message));
  if (id !== runId) return;
  view.use(stage);
  game = g;
  if (g) { g.course = view.course; reanchor(g); if (screen === 'title') { view.override = demoCam; view.calm = true; } else { view.frame(g, 0, W / H); } }
}

function buildKeys() {
  $('keys').innerHTML = `<span>${K('up')}${K('left')}${K('down')}${K('right')} steer</span><span>${K('fire')} cannon</span><span>${K('missile')} missiles</span><span>${K('rollL')}${K('rollR')} roll</span><span>${K('boost')} burner</span>`;
}

function bindUi() {
  on('play', () => launch('live'));
  on('solo', () => launch('solo'));
  on('hangar', () => openDlg('dlg-hangar'));
  on('settings', () => openDlg('dlg-settings')); on('settings2', () => openDlg('dlg-settings'));
  on('help', () => openDlg('dlg-help')); on('help2', () => openDlg('dlg-help'));
  on('pause', pause); on('resume', resume);
  on('restart', () => launch(mode, startStage));
  on('quit', () => { if (game && !QUICK) progress.finish(null, record(true, false)); toTitle(); }, 'uiBack');
  on('again', e => { if (settled(e)) launch(mode, startStage); });
  on('home', toTitle, 'uiBack');
  on('continue', e => {
    if (!settled(e)) return;
    if ($('continue').dataset.kind === 'endless' && game) {
      game.resumeEndless(); progress.hold(); progress.start('sortie-v1');
      show('play'); hud.reset(); last = performance.now();
      if (mode === 'live') link.attach(game);
    } else launch(mode, game ? game.stage : 0);
  });
  for (const d of document.querySelectorAll('dialog.dlg')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('uiBack', 0.8); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.addEventListener('close', () => { input.capture = null; });
    d.addEventListener('cancel', e => { if (input.capture) e.preventDefault(); });
  }
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    if (screen === 'paused' && (e.code === 'Escape' || prefs.keys.pause.includes(e.code)) && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); resume(); }
    else if (screen === 'play' && e.code === 'KeyM' && !input.actionFor('KeyM')) { prefs.muted = !prefs.muted; sound.setMuted(prefs.muted); savePrefs(); hud.feed(prefs.muted ? 'Sound off' : 'Sound on'); }
    else if ((screen === 'title' || screen === 'paused' || screen === 'results') && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) {
      e.preventDefault(); menuMove(e.code === 'ArrowDown' ? 1 : -1);
    } else if (screen === 'title' && e.code === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); launch('live'); }
  }, true);
  input.onPause = pause;
  input.onDevice = () => { syncTouch(); applyPrefs(); };
  input.onPadMenu = i => {
    const dlg = document.querySelector('dialog[open]');
    if (dlg) { if (i === 1 || i === 9) dlg.close(); return; }
    if (screen === 'paused' && (i === 9 || i === 1)) return resume();
    if (i === 0 || i === 9) { const a = document.activeElement; (a instanceof HTMLButtonElement && a.offsetParent ? a : $(screen === 'title' ? 'play' : screen === 'paused' ? 'resume' : 'again'))?.click(); }
    if (i === 14) menuMove(-1); if (i === 15) menuMove(1);
  };
  const suspend = () => { input.clear(); if (screen === 'play') pause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else last = performance.now(); });
  addEventListener('pagehide', suspend);
  addEventListener('pageshow', () => { last = performance.now(); });
  addEventListener('resize', resize);
}
function menuMove(d) {
  const root = $(screen === 'title' ? 'title' : screen === 'paused' ? 'pausemenu' : 'results');
  const bs = [...root.querySelectorAll('button')].filter(b => b.offsetParent);
  const i = bs.indexOf(document.activeElement);
  bs[(i + d + bs.length) % bs.length]?.focus();
  sound.play('uiMove', 0.6);
}

// ------------------------------------------------------------ boot
async function boot() {
  hud = new Hud();
  sound = new Sound({ muted: prefs.muted || TRAILER, music: prefs.music, sfx: prefs.sfx });
  hud.onRadio = () => sound.play('radio', 0.5);
  try { makeView(); } catch (e) { console.warn(e); return fail(/WebGL/.test(e.message) ? 'Burn Vector needs WebGL 2. Try a current browser with hardware acceleration turned on.' : `The renderer failed to start: ${e.message}`); }
  // Input listens on the container so a rebuilt canvas keeps working.
  input = new Input($('game'), prefs);
  input.bindTouch($('touch'));
  applyPrefs();
  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    await installTrailer({ view, hud, ensure, show: n => { show(n); }, setGame: g => { game = g; }, size: () => [W, H], onEvents, T, F });
    return;
  }
  link = new Link();
  bindUi(); buildKeys();
  try {
    const mod = await import('../../progress.js');
    progress = mod.createProgress('afterburner', { initial: { ...blank }, valid: validSave, legacy: () => null, describe });
  } catch { /* local-only fallback above */ }
  view.warm(['raider', 'dart', 'missileModel']);
  try { await ensure(0); } catch (e) { return fail(`Terrain data failed to load (${e.message}). Check your connection and try again.`); }
  await toTitle();
  last = performance.now();
  requestAnimationFrame(frame);
  // Build the remaining models between frames.
  const later = ['striker', 'hunter', 'boat', 'bomber', 'supply', 'debris', 'debris2', 'ace', 'samSite', 'tanker', 'cruiser', 'radarPost', 'pylon', 'skyFort', 'fortress', 'bossTurret', 'bossCore'];
  const idle = () => { const n = later.shift(); if (n) { view.model(n); setTimeout(idle, 120); } };
  setTimeout(idle, 500);
  setTimeout(() => { sound.prepare(); sound.request('menu'); }, 300);
  progress.mount?.({
    hosts: [$('host'), $('host2')], boards: { 'sortie-v1': 'Full sortie score' }, describe,
    apply: () => refreshRecord(), formatScore: n => fmt(n),
    ready: client => link.setClient(client),
  });
  if (params.has('debug')) window.BV = { get game() { return game; }, get view() { return view; }, link, T, F, launch, hud, input, prefs, sound };
}
boot();
