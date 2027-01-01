// Ghost Driver: boot, screens and the main loop.
import { T, F } from './tuning.js';
import { R } from './rules.js';
import { CHAPTERS, chapterStart } from './road.js';
import { Game } from './sim.js';
import { Autopilot } from './pilot.js';
import { View, QUALITY, FINISHES } from './view.js';
import { Hud, fmt } from './hud.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Sound } from './audio.js';
import { Narrator, scoreFor, SONG_FOR } from './cues.js';
import { Link } from './live.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1 is a compressed, unrecorded autopilot run for automated tests.
const QUICK = params.has('quick');
const BOT = QUICK || params.has('autoplay');
const clone = o => JSON.parse(JSON.stringify(o));

// ------------------------------------------------------------ preferences
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const PREF = 'ghost-driver.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const prefs = {
  quality: 'auto', music: 0.8, sfx: 0.8, voice: 0.9, muted: false,
  shake: calm ? 0 : 1, flash: calm ? 0.25 : 1, motion: calm ? 0.25 : 1, rumble: true,
  toggleSurge: false, autoSurge: false, guard: false, speed: 1, hints: true, captions: true, intro: true,
  arrows: false, sens: 1, cam: 0, finish: 0, keys: clone(DEFAULT_KEYS),
};
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 4);
}
if (!['auto', 'low', 'medium', 'high', 'ultra'].includes(prefs.quality)) prefs.quality = 'auto';
for (const k of ['music', 'sfx', 'voice', 'shake', 'flash', 'motion']) prefs[k] = Math.max(0, Math.min(1, prefs[k] || 0));
prefs.speed = Math.max(0.6, Math.min(1, prefs.speed || 1)); prefs.sens = Math.max(0.6, Math.min(1.6, prefs.sens || 1));
prefs.cam = [0, 1, 2].includes(prefs.cam) ? prefs.cam : 0;
if (!FINISHES[prefs.finish]) prefs.finish = 0;
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

// ------------------------------------------------------------ progress
const LIMITS = { best: 99_999_999, heat: R.maxScore, unlocked: 4, takedowns: 100_000_000, runs: 10_000_000, escapes: 10_000_000, wins: 10_000_000 };
const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 7 &&
  Object.keys(LIMITS).every(k => Object.hasOwn(d, k) && Number.isSafeInteger(d[k]) && d[k] >= 0 && d[k] <= LIMITS[k]);
const blank = { best: 0, heat: 0, unlocked: 0, takedowns: 0, runs: 0, escapes: 0, wins: 0 };
const describe = d => `Best ${fmt(d.best)} · ${d.unlocked + 1}/5 chapters · ${fmt(d.takedowns)} takedowns · ${d.escapes} escapes`;
let progress = { data: { ...blank }, start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };

// ------------------------------------------------------------ state
let view, hud, input, sound, link, game = null;
const pilot = new Autopilot({ feints: true }), narrator = new Narrator();
let screen = 'loading', mode = 'solo', startCh = 0, pickCh = 0;
let acc = 0, last = 0, W = 1, H = 1, demoT = 0, taught = {}, bank = null, shownAt = 0, introOn = false, idle = {}, runs = 0;

function show(name) {
  screen = name; document.body.dataset.screen = name;
  $('title').hidden = name !== 'title'; $('pausemenu').hidden = name !== 'paused'; $('results').hidden = name !== 'results';
  $('hud').hidden = !(name === 'play' || name === 'paused');
  if (name !== 'play') { hud.clearCanvas(); hud.tape(false); }
  input.enabled = name === 'play'; input.clear();
  syncTouch();
  if (name !== 'play') sound.update(null);
}
function syncTouch() {
  const t = input.device === 'touch';
  document.body.classList.toggle('touch', t); document.body.classList.toggle('arrows', prefs.arrows);
  hud.touch = t; if (view) view.lift = t ? -0.22 : 0;
  $('touch').hidden = !(t && screen === 'play' && game?.phase !== 'podium');
}
function fail(msg) {
  $('errmsg').textContent = msg; $('error').hidden = false; document.body.dataset.screen = 'error';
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
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'low';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* default below */ }
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) return 'min';
  if (coarse || /Android|iPhone|iPad/i.test(navigator.userAgent)) return /Apple|Adreno \(TM\) [78]|Mali-G7[1-9]|Immortalis/i.test(gpu) ? 'medium' : 'low';
  if (/Intel/i.test(gpu) && !/Arc/i.test(gpu)) return 'medium';
  return 'high';
}
function makeView() {
  const old = $('scene'), c = old.cloneNode(false); old.replaceWith(c);
  const q = pickQuality();
  let cfg = q;
  if (TRAILER) {
    cfg = { ...QUALITY[q], scale: 1, maxPx: 1e8 };
    for (const k of ['msaa', 'taps', 'bloom', 'lights']) if (params.has(k)) cfg[k] = Math.max(k === 'taps' || k === 'lights' ? 1 : 0, Math.min(k === 'lights' ? 8 : 16, +params.get(k) || 0));
  }
  view = new View(c, cfg, { preserve: TRAILER });
  view.qualityName = q; c.dataset.quality = q;
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (c === $('scene')) fail('The graphics context was lost. Reload to get back on the road.'); });
  view.onThunder = () => { if (screen === 'play') setTimeout(() => sound.play('thunder', 0.5, 0.8 + Math.random() * 0.3), 600); };
  applyPrefs(); resize();
}
function resize() {
  W = Math.max(1, innerWidth); H = Math.max(1, innerHeight);
  const dpr = TRAILER ? 1 : Math.min(devicePixelRatio || 1, 2);
  view?.resize(Math.round(W * dpr), Math.round(H * dpr));
  hud?.resize(W, H);
}
const perf = { t: 0, n: 0, fast: 0 };
function govern(dt) {
  if (prefs.quality !== 'auto' || params.get('q')) return;
  perf.t += dt; perf.n++;
  if (perf.t < 1.5) return;
  const avg = perf.t / perf.n; perf.t = perf.n = 0;
  if (avg > 1 / 40 && view.dyn > 0.6) { view.dyn = Math.max(0.6, view.dyn - 0.1); perf.fast = 0; resize(); }
  else if (avg < 1 / 57 && view.dyn < 1) { if (++perf.fast >= 4) { view.dyn = Math.min(1, view.dyn + 0.05); perf.fast = 0; resize(); } }
  else perf.fast = 0;
}
const gameOpts = () => ({ guard: prefs.guard, autoSurge: prefs.autoSurge });
function applyPrefs() {
  if (FINISHES[prefs.finish].need > progress.data.takedowns && !TRAILER) prefs.finish = 0;
  if (view) Object.assign(view.settings, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, finish: prefs.finish, camMode: prefs.cam });
  if (hud) { hud.hints = prefs.hints; hud.captions = prefs.captions; for (const k of document.querySelectorAll('kbd[data-key]')) k.textContent = input?.device === 'pad' ? PAD[k.dataset.key] : keyName(prefs.keys[k.dataset.key][0]); }
  if (game && screen !== 'title') { Object.assign(game.opts, gameOpts()); if (assisted()) game.unranked = true; }
  if (input) syncTouch();
}
const assisted = () => prefs.guard || (mode === 'solo' && prefs.speed < 1);

// ------------------------------------------------------------ title backdrop
function toTitle() {
  link.leave(); sound.hush(); introOn = false;
  progress.menu();
  document.body.classList.remove('pack');
  startDemo();
  show('title'); refreshRecord();
  sound.score(scoreFor(null));
}
function startDemo() {
  game = new Game({ seed: (Math.random() * 1e9) >>> 0, chapter: pickCh, opts: { god: true, introSec: 0 } });
  game.rifts = []; game.p.s += 250; game.spawnT = 0;
  game.step(1 / 60, {});
  game.spawnCop('cruiser', { s: game.p.s - 16, x: game.p.x - 4 });
  for (let i = 0; i < 90; i++) game.step(1 / 60, demoInput(game, 1 / 60));
  game.events.length = 0; demoT = 0; acc = 0;
  view.reset(); view.override = demoCam; view.hideTele = true; view.warm(game);
}
function demoInput(g, h) {
  const i = pilot.input(g, h);
  i.vanish = false; i.brake = false; i.surge = g.p.surge ? g.p.spirit > 40 : (demoT % 30) > 24 && g.p.spirit > 60;
  g.dread = 0; g.rifts.length = 0;
  if (g.p.x > 3) i.steer = Math.min(i.steer, -0.3);
  return i;
}
function demoCam(v, g) {
  const p = g.p, t = demoT, narrow = W <= 760 && H > 520, short = H <= 520;
  const garage = $('dlg-garage').open;
  // positive offsets move the subject left / down
  let shiftX = narrow ? 0 : short ? 0.1 : -0.42, shiftY = narrow ? -0.12 : 0.05;
  const fov = narrow ? 62 : 40, k = narrow ? 1.25 : 1;
  const side = 1; // keep the camera inland so the ocean and moon sit behind the car
  let eye, at = [p.s, p.x, 0.65];
  if (garage) {
    const a = 0.7 + t * 0.25;
    if (narrow) shiftY = -0.55; else shiftX = -0.45;
    return { eye: [p.s + Math.cos(a) * 6.5 * k, p.x + Math.sin(a) * 5.5, 1.5], at, fov, shiftX, shiftY, shake: 0 };
  }
  const seg = Math.floor(t / 9) % 4, u = (t % 9) / 9;
  if (v.seg !== seg) { v.seg = seg; v.side = side; }
  const s = v.side;
  if (seg === 0) eye = [p.s + (7 - u * 2.5) * k, p.x + s * (3.4 + u), 1.0 + u * 0.4];
  else if (seg === 1) { eye = [p.s - (7 + u * 2) * k, p.x + s * 3, 1.3 + u]; at = [p.s + 6, p.x - 1, 0.8]; }
  else if (seg === 2) eye = [p.s + (-3 + u * 6), Math.min(11, p.x + s * 6.5 * k), 0.8];
  else { eye = [p.s - 14 * k, p.x - s * 1.5, 4 + u * 3]; at = [p.s + 10, p.x, 0]; }
  return { eye, at, fov: seg === 3 ? fov + 10 : fov, shiftX, shiftY, shake: 0.15 };
}

// Dashcam of the cruiser behind, for the opening seconds.
function introCam(v, g) {
  const p = g.p, u = g.phaseT;
  return { eye: [p.s - 17 + u * 1.5, p.x * 0.6 + 1.2, 1.45], at: [p.s + 10, p.x * 0.8, 1.0], fov: W < H ? 70 : 52, vhs: prefs.motion > 0.3 ? 1 : 0.3, shake: 0.4 };
}
function endIntro() {
  if (!introOn) return;
  introOn = false; view.override = null; view.camS.init = false; view.hideTele = false;
  hud.e.hud.classList.remove('intro'); hud.tape(false);
  if (game.phase === 'intro') game.phaseT = Math.max(game.phaseT, game.opts.introSec ?? T.introSec);
}

// ------------------------------------------------------------ run flow
function launch(m = mode, ch = pickCh) {
  link.leave(); sound.hush(); sound.prepare();
  mode = m; startCh = m === 'solo' ? ch : 0;
  const seed = QUICK ? 7 : (Math.random() * 2 ** 32) >>> 0;
  introOn = m === 'solo' && prefs.intro && !QUICK;
  const introSec = !introOn ? 0.3 : runs === 0 && progress.data.runs < 3 ? 4.2 : 1.8;
  game = new Game({ seed, chapter: startCh, mode: m === 'solo' ? 'solo' : 'pack', opts: { ...gameOpts(), introSec } });
  game.look = prefs.finish;
  if (BOT || assisted()) game.unranked = true;
  if (QUICK && m === 'solo') {
    game.p.s = chapterStart(startCh + 1) - 700; game.prevS = game.p.s; game.opts.god = true; game.rifts = []; game.p.spirit = 100;
    game.spawnCop('cruiser', { s: game.p.s + 30, x: game.p.x, state: 'stalk' });
  }
  taught = {}; idle = { surge: 0, vanish: 0 }; bank = { td: 0, run: 0, before: progress.data.takedowns }; acc = 0;
  runs++; document.body.dataset.runs = String(runs);
  document.body.classList.toggle('pack', m !== 'solo');
  narrator.reset(); hud.reset();
  view.reset();
  if (introOn) { view.override = introCam; view.hideTele = true; hud.e.hud.classList.add('intro'); }
  if (m === 'solo' && startCh === 0) game.emit('intro');
  view.warm(game);
  show('play');
  document.activeElement?.blur?.();
  if (!QUICK) progress.start(m === 'solo' ? 'escape-v1' : 'heat-v1');
  sound.request(SONG_FOR[game.chapter % 5]);
  if (m === 'live') link.attach(game);
  setNet();
}

function setNet() {
  const el = $('net'), s = link.status, n = game ? game.humans : 1;
  let txt = 'SOLO';
  if (mode === 'live') txt = screen === 'paused' ? 'PAUSED' : s === 'live' ? (n > 1 ? `LIVE · ${n} GHOSTS` : 'LIVE · AI RIVALS') : !link.client || s === 'off' ? 'OFFLINE · AI RIVALS' : s === 'retrying' ? 'RECONNECTING' : 'CONNECTING';
  if (el.textContent !== txt) el.textContent = txt;
  el.classList.toggle('live', mode === 'live' && s === 'live');
}

function pause() {
  if (screen !== 'play' || !game || game.over) return;
  const live = !!game.net && game.humans > 1;
  link.leave(); sound.hush();
  $('pausenote').textContent = `${game.info.name} · ${fmt(game.total)} points. ` + (mode === 'solo' ? 'Outrun the patrol and vanish through the last fence.' : live ? 'The pack drives on without you. Resume to rejoin.' : 'Outscore the other ghosts before the heat ends.');
  show('paused'); setNet();
  $('resume').focus({ preventScroll: true });
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); document.activeElement?.blur?.();
  last = performance.now(); acc = 0; game.clearInput();
  if (mode === 'live') link.attach(game);
}

function record({ final = false, won = false, heat = false } = {}) {
  const d = progress.data, g = game, cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v)));
  const n = { ...d };
  n.takedowns = cap('takedowns', d.takedowns + Math.max(0, g.stats.takedowns - bank.td)); bank.td = g.stats.takedowns;
  if (final && !bank.run) { n.runs = cap('runs', d.runs + 1); bank.run = 1; }
  if (mode === 'solo') {
    n.unlocked = Math.max(d.unlocked, Math.min(4, g.chapter));
    if (startCh === 0 && !g.unranked) n.best = cap('best', Math.max(d.best, g.total));
    if (won) n.escapes = cap('escapes', d.escapes + 1);
  } else if (heat) {
    if (!g.unranked) n.heat = cap('heat', Math.max(d.heat, g.total));
    if (won) n.wins = cap('wins', d.wins + 1);
  }
  return n;
}

function rank(g, won) {
  const s = g.stats, mins = Math.max(0.5, g.time / 60);
  const v = (g.total / Math.max(1.5, mins)) / 14000 + (won ? 1.5 : 0) - s.hits / mins * 0.4 + Math.min(1, s.perfects / mins / 2);
  return v > 6.5 ? 'S' : v > 5 ? 'A' : v > 3.5 ? 'B' : v > 2 ? 'C' : 'D';
}
function fillStats(dl, rows) {
  dl.replaceChildren(...rows.map(([k, v]) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = typeof v === 'number' ? fmt(v) : v; d.append(a, b); return d; }));
}

function finish(won) {
  const g = game, prev = bank.best ?? progress.data.best, total = g.total;
  const ranked = startCh === 0 && !g.unranked;
  if (!QUICK) progress.finish(ranked ? Math.min(LIMITS.best, total) : null, record({ final: true, won }));
  g.unranked = true;
  const r = $('results');
  r.dataset.score = String(total); r.className = 'screen modal ' + (won ? 'won' : 'lost');
  $('rkicker').textContent = won ? 'Case file 86 · Unsolved' : `${g.info.name} · ${g.cause || 'Presence lost'}`;
  $('rtitle').textContent = won ? 'Escaped' : 'Caught';
  $('rrank').textContent = rank(g, won);
  const best = ranked && total > prev;
  $('rbest').textContent = best ? '★ New personal best' : ranked ? `Personal best ${fmt(prev)}` : 'Unranked run';
  $('rbest').classList.toggle('new', best);
  const s = g.stats;
  fillStats($('rstats'), [['Takedowns', s.takedowns], ['Near misses', s.near], ['Best chain', s.bestChain], ['Top speed', `${s.top} mph`], ['Perfect vanishes', s.perfects], ['Feints', s.feints], ['Dodges', s.dodges], ['Chapters', s.chapters]]);
  const un = FINISHES.filter(f => f.need > bank.before && f.need <= progress.data.takedowns).pop();
  $('runlock').hidden = !un; if (un) $('runlock').textContent = `New finish unlocked in the garage: ${un.name}`;
  const cont = $('continue');
  cont.hidden = !won && g.chapter === startCh;
  cont.dataset.kind = won ? 'endless' : 'retry';
  cont.firstElementChild.textContent = won ? 'Keep haunting' : `Retry ${g.info.name}`;
  show('results');
  sound.score(scoreFor(g));
  const t0 = performance.now();
  const up = now => { const k = Math.min(1, Math.max(0, (now - t0) / 900)); $('rscore').textContent = fmt(total * (1 - (1 - k) ** 3)); if (k < 1 && screen === 'results') requestAnimationFrame(up); };
  $('rscore').textContent = '0'; requestAnimationFrame(up);
  (cont.hidden || won ? $('again') : cont).focus({ preventScroll: true });
  shownAt = performance.now();
}
// Keys still held from the chase must not skip the results.
const settled = e => e.detail > 0 || performance.now() - shownAt > 700;

function refreshRecord() {
  const d = progress.data;
  if (pickCh > d.unlocked) pickCh = 0;
  $('record').innerHTML = d.runs || d.best ? `Best <b>${fmt(d.best)}</b> · <b>${fmt(d.takedowns)}</b> takedowns · <b>${d.escapes}</b> ${d.escapes === 1 ? 'escape' : 'escapes'}` : '';
  $('solosub').textContent = pickCh ? `From ${CHAPTERS[pickCh].name} · unranked` : 'Five stretches of coast. One way out.';
}

// ------------------------------------------------------------ teaching
const PAD = { surge: 'RT', vanish: 'A', brake: 'LT' };
function keyFor(a) {
  if (input.device === 'touch') return { surge: 'Hold SURGE', vanish: 'Tap VANISH', brake: 'Hold FEINT', steer: prefs.arrows ? 'Use the arrows' : H > W ? 'Drag anywhere above the buttons' : 'Drag on the left' }[a];
  if (input.device === 'pad') return a === 'steer' ? 'Left stick' : `<kbd>${PAD[a]}</kbd>`;
  if (a === 'steer') return `<kbd>${keyName(prefs.keys.left[0])}</kbd><kbd>${keyName(prefs.keys.right[0])}</kbd>`;
  return `<kbd>${keyName(prefs.keys[a][0])}</kbd>`;
}
const hold = a => input.device === 'touch' ? keyFor(a) : `${a === 'surge' && prefs.toggleSurge ? 'Press' : 'Hold'} ${keyFor(a)}`;
const press = a => input.device === 'touch' ? keyFor(a) : `Press ${keyFor(a)}`;

function teach(g, ev, dt) {
  if (!prefs.hints || BOT || g.phase !== 'run' || !g.p.alive) return;
  const p = g.p, vet = progress.data.runs > 2;
  const once = (k, html, d = 4.5) => { if (taught[k]) return; taught[k] = 1; hud.hint(html, d); };
  const done = k => { if (taught[k] === 1) { taught[k] = 2; hud.unhint(); } taught[k] = 2; };
  if (!vet && g.time > (g.opts.introSec || 0) + 0.5) once('steer', mode === 'solo' ? `${keyFor('steer')} to steer. Skim past traffic to build <b>spirit</b>.` : `${keyFor('steer')} to steer. Grab the gold relics before anyone else.`);
  if (!vet) {
    idle.surge = p.spirit > 50 && !g.stats.surges ? idle.surge + dt : 0;
    if (idle.surge > 2.5 && hud.hintT <= 0) once('surge', `${hold('surge')} to <b>surge</b>. Nothing solid can stop you.`);
    idle.vanish = !g.stats.vanishes && g.chasers().length ? idle.vanish + dt : 0;
    if (idle.vanish > T.hintAfterSec * 0.5) once('vanish', `${press('vanish')} to <b>vanish</b> through anything and leave a decoy.`);
    if (g.stats.vanishes && g.stats.surges && !g.stats.feints && g.time > 40 && g.chasers().length && hud.hintT <= 0 && p.feintCool <= 0) once('feint', `${hold('brake')} to fake pulling over, then let go for a <b>feint</b>.`, 5);
  }
  for (const e of ev) {
    if (e.type === 'surge') done('surge');
    else if (e.type === 'vanish') { done('vanish'); done('attack'); done('sealed'); }
    else if (e.type === 'feint') done('feint');
    else if (e.type === 'windup' && !vet) once('attack', `Incoming! Swerve away, or ${press('vanish').replace(/^./, c => c.toLowerCase())} to <b>vanish</b>.`, 3);
    else if (e.type === 'blockAhead' && e.m.sealed) once('sealed', `Only <b>vanishing</b> gets through a sealed blockade. ${press('vanish')} just before you hit.`, 4);
    else if (e.type === 'cop' && e.c.kind === 'heavy' && !vet) once('heavy', 'Armored truck. It takes two <b>surge</b> hits to bring down.');
    else if (e.type === 'enforcer' && !vet) once('enforcer', `Line up behind the Enforcer, then <b>surge</b> or <b>vanish</b> into it.`, 5);
    else if (e.type === 'rift' && !vet) once('rift', 'You’re untouchable here. Gather the wisps.', 3);
    else if (e.type === 'refuse' && e.what === 'surge' && !vet) once('nospirit', 'Not enough spirit. Near misses and wisps refill it.', 3);
  }
}

// ------------------------------------------------------------ loop
function onEvents(g, ev) {
  for (const e of ev) switch (e.type) {
    case 'go': endIntro(); break;
    case 'hurt': input.rumble(0.9, 0.7, 220); break;
    case 'takedown': input.rumble(0.6, 0.5, 160); break;
    case 'smash': input.rumble(0.3, 0.4, 80); break;
    case 'surge': input.rumble(0.2, 0.6, 200); break;
    case 'vanish': input.rumble(0, 0.4, 50); break;
    case 'chapter':
      if (!e.first && !QUICK) progress.checkpoint(record());
      sound.request(SONG_FOR[(e.chapter + 1) % 5]);
      break;
    case 'heat': bank.td = 0; if (mode === 'live' && !QUICK && g.time > 1) progress.start('heat-v1'); syncTouch(); break;
    case 'heatEnd': {
      const won = g.standings()[0]?.me && g.total > 0;
      if (!QUICK) progress.finish(g.unranked ? null : Math.min(R.maxScore, g.total), record({ final: true, won, heat: true }));
      syncTouch();
      break;
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  input.pollPad();
  if (!game || screen === 'paused' || screen === 'error') return;
  tick(Math.min(raw, 0.25));
  if (screen === 'play') govern(raw);
}
function stepFixed(g, dt, fn) {
  const h = 1 / (dt > 1 / 25 ? 60 : T.stepHz);
  acc += Math.min(dt, QUICK ? 0.25 : T.maxFrameSec);
  const t0 = g.time;
  while (acc >= h - 1e-9) { g.step(h, fn(h)); acc -= h; }
  return g.time - t0;
}
function control(h) {
  if (!BOT) return input.read();
  const g = game;
  if (QUICK && mode === 'solo' && g.chapter > startCh && g.time > (g.crossedAt ??= g.time) + 5 && g.p.alive) {
    g.opts.god = false; g.bust('Caught in the test run');
  }
  const i = pilot.input(g, h);
  if (QUICK && mode === 'solo') { if (g.time > 1 && g.time < 2.5) i.surge = true; if (!g.stats.vanishes && g.time > 3) i.vanish = true; }
  return i;
}

function tick(dt) {
  const g = game;
  if (screen === 'title') {
    demoT += dt;
    if (g.progress > 0.85 || g.phase !== 'run') return startDemo();
    const sim = stepFixed(g, dt, h => demoInput(g, h));
    view.handle(g, g.events.splice(0));
    view.frame(g, sim, W / H);
    return;
  }
  if (screen === 'results') { const sim = stepFixed(g, dt, () => ({})); g.events.length = 0; view.frame(g, sim, W / H); return; }
  if (screen !== 'play') return;
  link.update(dt);
  const sim = stepFixed(g, dt * (mode === 'solo' ? prefs.speed : 1), control);
  const ev = g.events.splice(0);
  if (input.latch && !g.p.surge && g.p.spirit < T.surgeMinStart && !ev.some(e => e.type === 'surge')) input.latch = false;
  onEvents(g, ev);
  if (ev.some(e => e.type === 'heat')) { view.warm(g); }
  view.handle(g, ev); hud.handle(g, ev);
  teach(g, ev, dt);
  sound.update(g, ev, dt);
  sound.score(scoreFor(g));
  const line = narrator.frame(g, ev, dt);
  if (line) { sound.speak(line); hud.caption(line); }
  view.frame(g, sim, W / H);
  hud.tape(introOn || (g.phase === 'escape' && g.phaseT > 0.5), g);
  hud.e.hud.classList.toggle('intro', introOn || g.phase === 'escape');
  setNet();
  hud.update(g, view, dt);
  const over = ev.find(e => e.type === 'over');
  if (over) finish(over.won);
}

// ------------------------------------------------------------ menus
const on = (id, fn, snd = 'uiOk') => $(id).addEventListener('click', e => { sound.play(snd, 0.8); fn(e); });
function openDlg(id) {
  if (id === 'dlg-settings') buildSettings(); if (id === 'dlg-garage') buildGarage(); if (id === 'dlg-help') buildHelp();
  $(id).showModal();
  if (id === 'dlg-garage') $('title').style.visibility = 'hidden';
}
function buildHelp() {
  const k = a => prefs.keys[a].slice(0, 3).map(c => `<kbd>${keyName(c)}</kbd>`).join(' ');
  const rows = [['Steer', `${k('left')} ${k('right')}`, 'Left stick', 'Drag, or arrows'], ['Surge', k('surge'), 'RT or X', 'Hold SURGE'], ['Vanish', k('vanish'), 'A or RB', 'Tap VANISH'], ['Brake / feint', k('brake'), 'LT or B', 'Hold FEINT'], ['Camera', k('camera'), 'Y', 'In settings'], ['Pause', k('pause'), 'Start', '❚❚']];
  $('helptable').innerHTML = '<tr><th></th><th>Keys</th><th>Pad</th><th>Touch</th></tr>' + rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
}
function buildGarage() {
  const d = progress.data, col = (c, k = 1) => `rgb(${c.map(v => Math.round(Math.min(1, Math.pow(v * k, 0.5)) * 255)).join(',')})`;
  $('finishes').replaceChildren(...FINISHES.map((f, i) => {
    const b = document.createElement('button'), lock = f.need > d.takedowns;
    b.disabled = lock; b.setAttribute('aria-pressed', String(prefs.finish === i));
    b.innerHTML = `<i style="background:${col(f.paint, 1.6)};box-shadow:0 0 8px 2px ${col(f.glow)}"></i>${f.name}${lock ? ` <small>${f.need} takedowns</small>` : ''}`;
    b.onclick = () => { prefs.finish = i; savePrefs(); applyPrefs(); sound.play('uiMove'); buildGarage(); $('finishes').children[i].focus(); };
    return b;
  }));
  $('chsel').replaceChildren(...CHAPTERS.map((c, i) => {
    const b = document.createElement('button');
    b.disabled = i > d.unlocked; b.setAttribute('aria-pressed', String(pickCh === i));
    b.innerHTML = `<span>${i + 1}. ${c.name}</span><small>${i > d.unlocked ? 'Locked' : c.sub}</small>`;
    b.onclick = () => { pickCh = i; sound.play('uiMove'); buildGarage(); refreshRecord(); startDemo(); $('chsel').children[i].focus(); };
    return b;
  }));
  fillStats($('career'), [['Best escape', d.best], ['Best heat', d.heat], ['Takedowns', d.takedowns], ['Runs', d.runs], ['Escapes', d.escapes], ['Heats won', d.wins]]);
}
function buildSettings() {
  const root = $('opts'); root.replaceChildren();
  const head = t => { const h = document.createElement('h3'); h.textContent = t; root.append(h); };
  const row = (label, ctl, note) => { const r = document.createElement('label'); r.className = 'opt'; const s = document.createElement('span'); s.textContent = label; if (note) { const n = document.createElement('small'); n.textContent = note; s.append(n); } r.append(s, ctl); root.append(r); };
  const changed = () => { savePrefs(); applyPrefs(); buildKeys(); };
  const toggle = (k, label, note, fn) => {
    const b = document.createElement('button'); b.type = 'button'; b.id = 'o-' + k;
    const set = () => { b.setAttribute('aria-pressed', String(prefs[k])); b.textContent = prefs[k] ? 'On' : 'Off'; };
    set(); b.onclick = e => { e.preventDefault(); prefs[k] = !prefs[k]; set(); fn?.(prefs[k]); changed(); sound.play('uiMove'); };
    row(label, b, note);
  };
  const slider = (k, label, fn, min = 0, max = 1, step = 0.05, note) => {
    const i = document.createElement('input'); i.type = 'range'; Object.assign(i, { min, max, step, value: prefs[k], id: 'o-' + k });
    i.oninput = () => { prefs[k] = +i.value; fn?.(+i.value); changed(); };
    row(label, i, note);
  };
  const select = (k, label, opts, fn, note) => {
    const s = document.createElement('select'); s.id = 'o-' + k;
    for (const [v, t] of opts) s.add(new Option(t, v, false, String(prefs[k]) === String(v)));
    s.onchange = () => { prefs[k] = typeof prefs[k] === 'number' ? +s.value : s.value; changed(); fn?.(); };
    row(label, s, note);
  };
  head('Sound');
  toggle('muted', 'Mute all', null, v => sound.setMuted(v));
  slider('music', 'Music', v => sound.setVolume('music', v)); slider('sfx', 'Effects', v => sound.setVolume('sfx', v)); slider('voice', 'Voices', v => sound.setVolume('voice', v));
  toggle('captions', 'Captions');
  head('Display');
  select('quality', 'Graphics quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], rebuildView, `Now ${view.qualityName === 'min' ? 'minimum (software rendering)' : view.qualityName}`);
  select('cam', 'Camera', [[0, 'Chase'], [1, 'Far'], [2, 'Low']]);
  slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('motion', 'Camera motion and speed blur');
  toggle('intro', 'Dashcam intro'); toggle('hints', 'Hints');
  head('Controls');
  toggle('toggleSurge', 'Toggle surge', 'Press once instead of holding');
  toggle('autoSurge', 'Automatic surge', 'Surges by itself when spirit is high');
  toggle('arrows', 'Touch steering arrows', 'Buttons instead of dragging');
  slider('sens', 'Touch sensitivity', null, 0.6, 1.6, 0.1);
  toggle('rumble', 'Vibration');
  head('Assists');
  toggle('guard', 'Half damage', 'Assisted runs keep unlocks but aren’t ranked');
  select('speed', 'Game speed', [[1, '100%'], [0.9, '90%'], [0.8, '80%'], [0.7, '70%'], [0.6, '60%']], null, 'Escape mode only');
  head('Key bindings');
  const rebuild = () => { const y = root.scrollTop; buildSettings(); root.scrollTop = y; };
  for (const [a, label] of ACTIONS) {
    const b = document.createElement('button'); b.type = 'button'; b.id = 'k-' + a;
    b.textContent = prefs.keys[a].map(keyName).join(' / ');
    b.onclick = e => {
      e.preventDefault(); b.textContent = 'Press a key…'; b.classList.add('wait');
      input.capture = code => {
        if (code !== 'Escape') {
          for (const o in prefs.keys) if (o !== a && prefs.keys[o].includes(code)) { prefs.keys[o] = prefs.keys[o].filter(c => c !== code); if (!prefs.keys[o].length) prefs.keys[o] = [prefs.keys[a][0]]; }
          prefs.keys[a] = [code, ...prefs.keys[a].filter(c => c !== code)].slice(0, 4);
        }
        changed(); rebuild(); $('k-' + a).focus({ preventScroll: true });
      };
    };
    row(label, b);
  }
  const rb = document.createElement('button'); rb.type = 'button'; rb.textContent = 'Reset';
  rb.onclick = e => { e.preventDefault(); prefs.keys = clone(DEFAULT_KEYS); changed(); rebuild(); };
  row('Restore default keys', rb);
}
function rebuildView() {
  const old = view, keep = { override: old.override, hideTele: old.hideTele };
  try { makeView(); } catch (e) { return fail(e.message); }
  old.dispose();
  Object.assign(view, keep);
  if (game) view.warm(game);
}
function buildKeys() { $('keys').innerHTML = `<span>${keyFor('steer')} steer</span><span>${keyFor('surge')} surge</span><span>${keyFor('vanish')} vanish</span><span>${keyFor('brake')} feint</span>`; }

function quit() { if (game && !QUICK) { const n = record({ final: game.time > 20 }); progress.finish(null, n); progress.checkpoint(n); } toTitle(); }

function bindUi() {
  const start = (m, ch) => { launch(m, ch); bank.best = progress.data.best; };
  on('solo', () => start('solo')); on('play', () => start('live'));
  on('garage', () => openDlg('dlg-garage'));
  on('settings', () => openDlg('dlg-settings')); on('settings2', () => openDlg('dlg-settings'));
  on('help', () => openDlg('dlg-help')); on('help2', () => openDlg('dlg-help'));
  on('pause', pause); on('resume', resume);
  on('restart', () => { if (!QUICK) progress.checkpoint(record()); start(mode, startCh); });
  on('quit', quit, 'uiBack'); on('pleave', quit, 'uiBack');
  on('again', e => { if (settled(e)) start(mode, startCh); });
  on('home', toTitle, 'uiBack');
  on('continue', e => {
    if (!settled(e) || !game) return;
    if ($('continue').dataset.kind === 'endless') {
      game.resumeEndless(); progress.hold(); bank.before = progress.data.takedowns;
      hud.reset(); view.camS.init = false; show('play'); last = performance.now();
    } else start('solo', Math.min(4, game.chapter));
  });
  for (const d of document.querySelectorAll('dialog.dlg')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('uiBack', 0.8); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.addEventListener('close', () => { input.capture = null; $('title').style.visibility = ''; });
    d.addEventListener('cancel', e => { if (input.capture) { e.preventDefault(); const c = input.capture; input.capture = null; c('Escape'); } });
  }
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    if (screen === 'paused' && (e.code === 'Escape' || prefs.keys.pause.includes(e.code)) && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); resume(); }
    else if (screen === 'play' && e.code === 'KeyM' && !input.actionFor('KeyM')) { prefs.muted = !prefs.muted; sound.setMuted(prefs.muted); savePrefs(); hud.feed(prefs.muted ? 'Sound off' : 'Sound on'); }
    else if (screen === 'play' && e.code === 'Enter' && introOn) endIntro();
    else if ((screen === 'title' || screen === 'paused' || screen === 'results') && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) { e.preventDefault(); menuMove(e.code === 'ArrowDown' ? 1 : -1); }
    else if (screen === 'title' && e.code === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); start('solo'); }
  }, true);
  input.onPause = pause;
  input.onAny = () => { if (introOn && game.phaseT > 0.6) endIntro(); };
  input.onCamera = () => { prefs.cam = (prefs.cam + 1) % 3; savePrefs(); applyPrefs(); hud.feed(['Chase camera', 'Far camera', 'Low camera'][prefs.cam]); };
  input.onDevice = () => { applyPrefs(); buildKeys(); };
  input.onPadMenu = i => {
    const dlg = document.querySelector('dialog[open]');
    if (dlg) { if (i === 1 || i === 9) dlg.close(); return; }
    if (screen === 'paused' && (i === 9 || i === 1)) return resume();
    if (i === 0 || i === 9) { const a = document.activeElement; (a instanceof HTMLButtonElement && a.offsetParent ? a : $(screen === 'title' ? 'solo' : screen === 'paused' ? 'resume' : 'again'))?.click(); }
    if (i === 12 || i === 14) menuMove(-1); if (i === 13 || i === 15) menuMove(1);
  };
  const suspend = () => { input.clear(); if (screen === 'play') pause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else last = performance.now(); });
  addEventListener('pagehide', suspend);
  addEventListener('pageshow', () => { last = performance.now(); });
  addEventListener('resize', () => { resize(); if (screen === 'paused' && game) view.frame(game, 0, W / H); });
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
  sound = new Sound({ muted: prefs.muted || TRAILER, music: prefs.music, sfx: prefs.sfx, voice: prefs.voice });
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  try { makeView(); } catch (e) { console.warn(e); return fail(/WebGL|context/i.test(e.message) ? 'Ghost Driver needs WebGL 2. Try a current browser with hardware acceleration turned on.' : `The renderer failed to start: ${e.message}`); }
  input = new Input(prefs); input.bindTouch($('touch'));
  hud.keyFor = keyFor;
  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    await installTrailer({ view, hud, show, setGame: g => { game = g; }, size: () => [W, H] });
    return;
  }
  link = new Link();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('ghost-driver', { initial: { ...blank }, valid: validSave, legacy: () => null, describe }); } catch { /* in-memory fallback */ }
  applyPrefs(); bindUi(); buildKeys();
  toTitle();
  last = performance.now();
  requestAnimationFrame(frame);
  setTimeout(() => sound.request('coast'), 400);
  progress.mount?.({
    hosts: [$('host'), $('host2')], boards: { 'escape-v1': 'Full escape score', 'heat-v1': 'Live heat score' }, describe,
    apply: () => { refreshRecord(); applyPrefs(); }, formatScore: n => fmt(n),
    ready: client => link.setClient(client),
  });
  if (params.has('debug')) window.GD = { get game() { return game; }, get view() { return view; }, get screen() { return screen; }, link, T, F, launch, hud, input, prefs, sound, narrator };
}
boot();
