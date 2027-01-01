// Boot, screens and the main loop.
import { T, FEEL } from '../core/tuning.js';
import { SECTORS } from '../core/world.js';
import { ST, R as RULES, startStage, sectorOf } from '../core/battle.js';
import { MODE } from '../core/net.js';
import { Game, emptyInput } from './sim.js';
import { Autopilot, cruise } from './pilot.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link } from './live.js';
import { Sound } from './audio.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: an autopilot flies a shortened battle for automated tests. Nothing is recorded.
const QUICK = params.has('quick');
const AUTO = QUICK || params.has('autoplay');
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'xwing.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', music: 0.7, sfx: 0.9, muted: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.2 : 1, rumble: true,
  invert: false, mouse: true, sens: 1, toggleBoost: false, autoFire: true, guard: 'normal', hints: true, radio: true, hud: 1, sector: 0, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k])) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
if (!(prefs.sector >= 0 && prefs.sector < SECTORS.length)) prefs.sector = 0;
const GUARD = { story: { dmg: 0.5, aim: 1.4, avoid: true }, normal: { dmg: 1, aim: 1, avoid: false }, ace: { dmg: 1.4, aim: 0.6, avoid: false } };
if (!GUARD[prefs.guard]) prefs.guard = 'normal';
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

// ---------------------------------------------------------------- progress
const LIMITS = { best: 9_999_999, cleared: 7, kills: 100_000_000, battles: 10_000_000, wins: 10_000_000 };
const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 5 && Object.keys(LIMITS).every(k => Object.hasOwn(d, k) && Number.isSafeInteger(d[k]) && d[k] >= 0 && d[k] <= LIMITS[k]);
const blank = { best: 0, cleared: 0, kills: 0, battles: 0, wins: 0 };
const bits = n => [0, 1, 2].filter(i => n & (1 << i)).length;
const describe = d => `Best ${fmt(d.best)} · ${bits(d.cleared)}/3 battles won · ${fmt(d.kills)} kills`;
let progress = { data: { ...blank }, start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };

// ---------------------------------------------------------------- state
let view, hud, input, sound, link, G; // G: lazily imported graphics modules
let game = null, demo = null, pilot = new Autopilot(), screen = 'loading', mode = 'live';
let acc = 0, last = 0, slow = 1, slowT = 0, loading = null, runId = 0, endT = -1, result = null, taught = {}, hintsOn = true, perf = { t: 0, n: 0, good: 0 };
const sector = i => (G.cache[i] ||= G.sectorAssets(i).catch(e => { delete G.cache[i]; throw e; }));

function setLoad(f, text, kicker) {
  $('loadbar').style.setProperty('--v', f); if (text) $('loadtext').textContent = text; if (kicker) $('loadkicker').textContent = kicker;
}
function loadingScreen(on) { const l = $('loading'); if (on) { l.hidden = false; l.classList.remove('done'); } else { l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 450); } }
function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }

async function ensureSector(si) {
  if (view.env && view.si === si && loading === null) return true;
  loading = si;
  setLoad(0.5, SECTORS[si].name, 'Jumping to'); loadingScreen(true); document.body.dataset.loading = '1';
  try {
    const A = await sector(si);
    if (loading !== si) return false; // superseded by a later request
    setLoad(1); if (view.si !== si || !view.env) view.setSector(si, A);
    loading = null; loadingScreen(false); delete document.body.dataset.loading;
    return true;
  } catch (e) { console.warn(e); loading = null; fail('Battle data failed to load. Check your connection and try again.'); return false; }
}

function show(name) {
  screen = name; document.body.dataset.screen = name;
  $('title').hidden = name !== 'title'; $('pausemenu').hidden = name !== 'paused';
  $('hud').hidden = !(name === 'play' || name === 'paused');
  if ($('hud').hidden) hud?.clear();
  input.enabled = name === 'play'; input.clear();
  syncTouch();
  if (name !== 'play') { sound.update(null, [], 0); document.body.classList.remove('steering'); }
}
function syncTouch() {
  const t = input.device === 'touch'; document.body.classList.toggle('touch', t);
  $('touch').hidden = !(t && screen === 'play' && $('debrief').hidden);
  $('hud').classList.toggle('over', !$('debrief').hidden);
  if (hud) hud.evadeHint = t ? 'Tap Evade' : input.device === 'pad' ? 'Press B to evade' : `Press ${keyName(prefs.keys.evadeL[0])} or ${keyName(prefs.keys.evadeR[0])} to evade`;
}

// ---------------------------------------------------------------- flow
function startDemo() {
  demo = new Game({ seed: 11, stage: view.si, attract: true });
  const I = emptyInput(), p = demo.p, S = demo.S;
  demo.cruiseA = Math.atan2(p.pos.z - (S.center[2] - 300), p.pos.x - S.center[0]) + 0.5;
  demo.ap = { fly: g => cruise(g, I, g.time) };
  for (let i = 0; i < 60 * 12; i++) { demo.update(1 / 60, demo.ap.fly(demo)); demo.events.length = 0; }
  view.game = demo; view.resetStage(demo);
  const wide = innerWidth > innerHeight;
  view.cine = G.shot('orbit', { a0: 0.7, spin: 0.06, d: wide ? 27 : 40, h: 5, fov: wide ? 42 : 60, shift: wide ? 0.3 : 0 });
  if (!wide) { const c = view.cine; view.cine = (cam, dt, v) => { c(cam, dt, v); cam.rotateX(-0.3); }; }
}

async function toTitle() {
  runId++; link.leave(); game = null; result = null; endT = -1; slowT = 0;
  progress.menu();
  if (!view.env || loading !== null) { show('loading'); const id = runId; if (!await ensureSector(prefs.sector) || id !== runId) return; }
  buildSectors(); refreshRecord();
  startDemo(); show('title'); sound.score('theme');
  if (!coarse) $('play').focus({ preventScroll: true });
}

async function launch(m, stage = prefs.sector) {
  const id = ++runId; mode = m; link.leave();
  show('loading'); demo = null; game = null;
  if (!await ensureSector(sectorOf(stage)) || id !== runId) return;
  const seed = QUICK ? 5 : (Math.random() * 2 ** 31) >>> 0;
  game = new Game({ seed, stage, phase: QUICK ? 2 : 0, assist: GUARD[prefs.guard] });
  if (QUICK) quicken(game);
  view.game = game; view.cine = null; view.resetStage(game); view.fade = 1;
  hud.reset(); pilot = new Autopilot(); taught = {}; endT = -1; result = null; slowT = 0; acc = 0;
  hintsOn = prefs.hints && !AUTO;
  progress.start(MODE);
  for (const k in $('hud').dataset) delete $('hud').dataset[k];
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  show('play'); sound.score('battle', 0);
  if (m === 'live') link.attach(game);
  netLabel();
  // fetch the next battlefield in the background
  setTimeout(() => { if (id === runId) sector((sectorOf(stage) + 1) % 3).catch(() => {}); }, 8000);
}
function quicken(g) {
  const b = g.b; if (!b) return; g.god = true; b.stT = Math.min(b.stT, 1);
  const s = g.subs.find(s => s.phase === b.ph);
  for (const o of g.subs) if (o.phase === b.ph) b.subs[o.i].hp = o === s ? 20 : 0;
  b.goal = 1;
  // park in front of the objective
  if (s) { const p = g.p; p.pos.x = s.x + 150; p.pos.y = s.y + 200; p.pos.z = s.z + 450; const l = Math.hypot(150, 200, 450); Object.assign(p.f, { x: -150 / l, y: -200 / l, z: -450 / l }); }
}

function pause() {
  if (screen !== 'play' || !game) return;
  const shared = !!game.net;
  link.leave();
  $('pausenote').textContent = `${game.S.phases[game.view.ph].text}.` + (shared ? ' Your squadron flies on without you; resume to rejoin.' : '');
  show('paused'); $('resume').focus({ preventScroll: true });
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0;
  if (mode === 'live') link.attach(game);
}

function finish(e) {
  result = e; endT = 0;
  const d = progress.data, score = Math.min(LIMITS.best, Math.max(0, Math.floor(e.score)));
  e.best = score > d.best && !AUTO;
  const next = { best: Math.max(d.best, score), cleared: d.cleared | (e.won ? 1 << e.si : 0), kills: Math.min(LIMITS.kills, d.kills + e.kills), battles: Math.min(LIMITS.battles, d.battles + 1), wins: Math.min(LIMITS.wins, d.wins + (e.won ? 1 : 0)) };
  if (!AUTO) progress.finish(score > 0 && prefs.guard !== 'story' ? score : null, next);
  if (e.won && FEEL.slowMo && !game.net) { slowT = T.slowMoS * 1.6; }
  hud.banner(e.won ? SECTORS[e.si].name : e.why, e.won ? 'Victory' : 'Defeat', '', 3);
  sound.score(null); sound.sting(e.won ? 'victory' : 'defeat');
  if (QUICK && game.b) game.b.stT = 60;
}
function showDebrief() {
  const e = result; if (!e) return;
  const box = $('debrief'); box.hidden = false; box.classList.toggle('lost', !e.won);
  box.dataset.score = String(Math.floor(e.score)); box.dataset.won = e.won ? '1' : '0';
  $('dkicker').textContent = e.won ? (e.best ? 'New personal best' : SECTORS[e.si].name) : e.why;
  $('dtitle').textContent = e.won ? (e.si === 2 ? 'The fleet is broken' : 'Victory') : 'Defeat';
  const rows = [['Kills', e.kills], ['Accuracy', Math.round(e.acc * 100) + '%']];
  if (e.assists || e.saves) rows.push(['Assists', e.assists], ['Wingmen saved', e.saves]);
  rows.push(['Best score', fmt(Math.max(progress.data.best, AUTO ? 0 : e.score))]);
  $('dstats').replaceChildren(...rows.flatMap(([k, v]) => { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; return [a, b]; }));
  $('dgo').textContent = e.won ? 'Next battle' : 'Try again';
  $('dgo').hidden = !!game.net;
  input.clear(); input.enabled = false; syncTouch(); document.body.classList.remove('steering');
  if (!coarse) (game.net ? $('dquit') : $('dgo')).focus({ preventScroll: true });
}
function advance() { if (game?.b && game.view.st >= ST.WON) game.b.stT = 0; }

// ---------------------------------------------------------------- events
function teach(k, html, dur) { if (!hintsOn || taught[k]) return; taught[k] = 1; hud.hint(html, dur); }
const K = a => `<kbd>${keyName(prefs.keys[a][0])}</kbd>`;
function hints(g) {
  if (!hintsOn) return;
  const t = g.time, p = g.p, touch = input.device === 'touch', vet = progress.data.battles > 1;
  if (t > 3.5 && !vet) teach('fly', touch ? 'Drag on the left to steer · hold <b>Fire</b> to shoot' : `Steer with the <b>mouse</b> or ${K('up')}${K('left')}${K('down')}${K('right')} · <b>Click</b> or ${K('fire')} to fire`, 6);
  if (t > 11 && !vet) teach('boost', touch ? 'Hold <b>Boost</b> to close in' : `${K('boost')} boost · ${K('brake')} brake for tighter turns`, 5);
  if (p.lock >= 1 && p.torps > 0 && t > 8) teach('torp', touch ? 'Locked! Tap <b>Torpedo</b>' : `Target locked · <b>Right-click</b> or ${K('torpedo')} fires a torpedo`, 4);
  if (g.threat && t > 20 && !vet) teach('evade', touch ? 'Enemy on your tail · tap <b>Evade</b>' : `Enemy on your tail · ${K('evadeL')} ${K('evadeR')} to evade`, 4);
  if (p.over > 0) teach('heat', 'Cannons overheated · fire in shorter bursts', 3);
  if (g.view.ph > 0 && g.view.st === ST.FIGHT) teach('obj', touch ? 'Follow the gold diamonds · the corner button switches target' : `Follow the gold diamonds · ${K('target')} switches target`, 5);
}

function onEvents(g, evs) {
  for (const e of evs) {
    if (e.type === 'stage') {
      if (!$('debrief').hidden || result) { $('debrief').hidden = true; result = null; endT = -1; input.enabled = screen === 'play'; input.clear(); syncTouch(); progress.start(MODE); sound.score('battle', 0); hud.reset(); }
      if (view.si === g.si && g.time > 0.5) view.resetStage(g);
      if (QUICK && g.time > 1) quicken(g);
    }
    view.handle(g, e); hud.handle(g, e);
    switch (e.type) {
      case 'end': finish(e); break;
      case 'phase':
        if (e.st === ST.GAP) { sound.sting('clear'); sound.score('battle', 0.3); }
        if (e.st === ST.FIGHT) sound.score('battle', e.ph === 0 ? 0.55 : 1);
        break;
      case 'kill': if (e.mine) { input.rumble(e.t.heavy ? 0.8 : 0.3, e.t.heavy ? 250 : 60); if (e.t.heavy && e.t.kind !== 'turret' && FEEL.slowMo && !g.net) slowT = Math.max(slowT, 0.7); } break;
      case 'hurt': input.rumble(e.shield ? 0.25 : 0.6, 90); break;
      case 'torpedo': link.torpedo(e.id); break;
      case 'joined': case 'left': if (view.si === g.si) { view.fx.clear(); } break;
    }
  }
}

function netLabel() {
  const n = $('net'), s = link.status, k = game?.net ? game.view.p.filter(r => r[2]).length : 1;
  const t = s === 'live' ? (k > 1 ? `Live · ${k} pilots` : 'Live · waiting for wingmen') : { off: mode === 'live' ? 'Offline' : 'Solo', connecting: 'Connecting', retrying: 'Reconnecting' }[s];
  if (n.textContent !== t) { n.textContent = t; n.dataset.s = s; }
}

// ---------------------------------------------------------------- loop
function readInput(dt) {
  if (AUTO) return pilot.fly(game, dt);
  const s = input.read(dt); game.touch = s.touch;
  if (s.touch && prefs.autoFire && !s.fire && game.p.alive) {
    const t = game.targets.get(game.p.target), p = game.p;
    if (t && t.open && p.heat < 0.8) {
      const L = game.lead(t, {}), dx = L.x - p.pos.x, dy = L.y - p.pos.y, dz = L.z - p.pos.z, d = Math.hypot(dx, dy, dz);
      if (d < 900 && (dx * p.f.x + dy * p.f.y + dz * p.f.z) / d > Math.cos(0.09 + Math.atan(t.r / d))) s.fire = true;
    }
  }
  return s;
}

function adapt(dt) {
  // dynamic resolution keeps the frame rate up
  if (TRAILER || params.has('q')) return;
  perf.t += dt; perf.n++;
  if (perf.t < 2) return;
  const fps = perf.n / perf.t, R = view.R; perf.t = perf.n = 0;
  let d = R.dyn;
  if (fps < 40 && d > 0.6) { d = Math.max(0.6, d - 0.1); perf.good = 0; }
  else if (fps > 57 && d < 1 && ++perf.good > 3) { d = Math.min(1, d + 0.05); perf.good = 0; }
  if (d !== R.dyn) { R.dyn = d; R.resize(innerWidth, innerHeight, devicePixelRatio); }
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  let dt = Math.min(raw, 0.1);
  input.pollPad();
  if (screen === 'title' && demo && !loading) {
    demo.update(dt, demo.ap.fly(demo, dt));
    for (const e of demo.events) if (e.type !== 'spawn') view.handle(demo, e);
    demo.events.length = 0;
    if (demo.view.st >= ST.GAP || demo.time > 150 || demo.si !== view.si) startDemo();
    view.fade = Math.max(0, view.fade - dt * 2);
    view.render(demo, dt); adapt(raw);
    return;
  }
  if (screen !== 'play' || !game) return;
  const g = game;
  if (g.si !== view.si || loading !== null) {
    if (loading === null) ensureSector(g.si).then(ok => { if (ok && game === g) { view.resetStage(g); view.fade = 1; last = performance.now(); } });
    link.update(dt);
    return;
  }
  if (slowT > 0) { slowT -= dt; slow += (T.slowMoScale - slow) * Math.min(1, dt * 12); } else slow += (1 - slow) * Math.min(1, dt * 4);
  const sdt = dt * (slowT > 0 || slow < 0.99 ? slow : 1), h = 1 / T.stepHz;
  acc += sdt * (QUICK ? 3 : 1);
  let n = 0; const maxN = T.maxCatchUpSteps * (QUICK ? 4 : 1);
  while (acc >= h && n++ < maxN) { g.update(h, readInput(h)); acc -= h; if (QUICK && g.b) for (const e of g.b.en) if (e.obj) e.hp = Math.min(e.hp, 10); }
  if (n >= maxN) acc = 0;
  link.update(dt); netLabel();
  const evs = g.events.splice(0);
  onEvents(g, evs);
  sound.update(g, evs, dt);
  hints(g);
  if (endT >= 0) {
    endT += dt;
    const wait = QUICK ? 0.5 : result.won ? 5 : 2.5;
    if (endT > wait && $('debrief').hidden) showDebrief();
    if (!$('debrief').hidden) {
      const k = Math.min(1, (endT - wait) / 1.2); $('dscore').textContent = fmt(result.score * (1 - (1 - k) ** 3));
      const nx = SECTORS[sectorOf(result.won ? result.n + 1 : result.n)].name;
      $('dnext').textContent = `${result.won ? 'Next' : 'Retry'}: ${nx} in ${Math.max(0, Math.ceil(g.view.tt / 10))} s`;
      $('dgo').hidden = !!g.net;
    }
  }
  // fade out just before the jump to another battlefield
  const leaving = g.view.st === ST.WON && g.view.tt < 8;
  view.fade = leaving ? Math.min(1, view.fade + dt * 1.5) : Math.max(0, view.fade - dt * 1.5);
  document.body.classList.toggle('steering', input.mouseOn && input.enabled && prefs.mouse);
  view.render(g, sdt);
  hud.update(g, dt, input);
  adapt(raw);
}

// ---------------------------------------------------------------- menus
function buildSectors() {
  const box = $('sectors'); box.replaceChildren();
  SECTORS.forEach((S, i) => {
    const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.dataset.sector = i; b.title = S.sub;
    b.setAttribute('aria-checked', String(i === prefs.sector)); b.classList.toggle('won', !!(progress.data.cleared & (1 << i)));
    const s = document.createElement('small'); s.textContent = `0${i + 1}`; b.append(s, S.name);
    b.onclick = async () => {
      sound.play('ui'); prefs.sector = i; savePrefs();
      for (const c of box.children) c.setAttribute('aria-checked', String(+c.dataset.sector === i));
      clearTimeout(buildSectors.t);
      buildSectors.t = setTimeout(async () => { if (screen === 'title' && prefs.sector === i && (view.si !== i || loading !== null)) { demo = null; if (await ensureSector(i) && screen === 'title') { startDemo(); view.fade = 1; } } }, 350);
    };
    box.append(b);
  });
}
function refreshRecord() {
  const d = progress.data; $('record').textContent = d.battles ? describe(d) : SECTORS[prefs.sector].sub;
  for (const c of $('sectors').children) c.classList.toggle('won', !!(d.cleared & (1 << +c.dataset.sector)));
}

function applyPrefs() {
  if (view) Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion });
  if (hud) { hud.radioOn = prefs.radio; hud.scale = prefs.hud; }
  if (sound) { sound.setMuted(prefs.muted); sound.setVolume('music', prefs.music); sound.setVolume('sfx', prefs.sfx); }
  if (game) Object.assign(game.assist, GUARD[prefs.guard]);
  syncTouch();
}
const wantQuality = () => { const q = params.get('q'); return LEVELS.includes(q) && q !== 'auto' ? q : TRAILER ? 'high' : prefs.quality === 'auto' ? null : prefs.quality; };

function buildOptions() {
  const box = $('opts'); box.replaceChildren();
  const head = t => { const h = document.createElement('h3'); h.textContent = t; box.append(h); };
  const row = (label, ctl, note) => { const r = document.createElement('div'); r.className = 'opt'; const l = document.createElement('label'); l.textContent = label; if (note) { const s = document.createElement('small'); s.textContent = note; l.append(s); } const c = document.createElement('div'); c.className = 'ctl'; c.append(...ctl); r.append(l, c); box.append(r); (ctl[0]).setAttribute('aria-label', label); };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const slider = (k, label, lo = 0, hi = 1, note) => { const i = document.createElement('input'), o = document.createElement('output'); i.type = 'range'; i.min = lo; i.max = hi; i.step = 0.05; i.value = prefs[k]; i.id = 'o-' + k; const f = () => o.textContent = Math.round(i.value * 100) + '%'; f(); i.oninput = () => { f(); set(k, +i.value); }; row(label, [i, o], note); };
  const toggle = (k, label, note) => { const b = document.createElement('button'); b.id = 'o-' + k; const f = () => { b.setAttribute('aria-pressed', String(prefs[k])); b.textContent = prefs[k] ? 'On' : 'Off'; }; f(); b.onclick = () => { set(k, !prefs[k]); f(); sound.play('ui'); }; row(label, [b], note); };
  const select = (k, label, opts, note, after) => { const s = document.createElement('select'); s.id = 'o-' + k; for (const [v, t] of opts) s.add(new Option(t, v)); s.value = prefs[k]; s.onchange = () => { set(k, s.value); after?.(); }; row(label, [s], note); };
  head('Graphics');
  const names = { min: 'Minimal', low: 'Low (phones)', medium: 'Medium', high: 'High', ultra: 'Ultra' };
  select('quality', 'Quality', LEVELS.map(l => [l, l === 'auto' ? `Auto (${names[view.R.auto]})` : names[l]]), 'Lower this if the frame rate drops.', () => {
    const q = wantQuality() || view.R.auto; if (q !== view.R.level) { view.setQuality(q); $('scene').dataset.quality = q; const g = game || demo; if (g) { view.resetStage(g); view.render(g, 0); } }
  });
  slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('motion', 'Camera motion', 0, 1, 'Roll, speed zoom and blur'); slider('hud', 'HUD marker size', 0.8, 1.5);
  head('Audio');
  toggle('muted', 'Mute all'); slider('music', 'Music'); slider('sfx', 'Effects'); toggle('radio', 'Radio subtitles');
  head('Controls');
  toggle('mouse', 'Mouse steering'); slider('sens', 'Mouse sensitivity', 0.5, 2); toggle('invert', 'Invert pitch'); toggle('toggleBoost', 'Toggle boost', 'Press once instead of holding');
  toggle('autoFire', 'Auto-fire on touch'); toggle('rumble', 'Vibration');
  head('Assists');
  select('guard', 'Difficulty', [['story', 'Story'], ['normal', 'Pilot'], ['ace', 'Ace']], 'Story halves damage and steers clear of terrain. Story scores stay off the leaderboard.');
  toggle('hints', 'Control hints');
  if (!coarse) {
    head('Key bindings');
    for (const [a, label] of ACTIONS) {
      const b = document.createElement('button'); b.id = 'k-' + a; b.textContent = prefs.keys[a].map(keyName).join(' / ');
      b.onclick = () => { b.textContent = 'Press a key…'; input.capture = code => { if (code !== 'Escape' || a === 'pause') { for (const k in prefs.keys) prefs.keys[k] = prefs.keys[k].filter(c => c !== code); prefs.keys[a] = [code, ...DEFAULT_KEYS[a].slice(1).filter(c => c !== code && !Object.values(prefs.keys).some(l => l.includes(c)))]; if (!prefs.keys.pause.length) prefs.keys.pause = ['Escape']; savePrefs(); } const y = box.scrollTop; buildOptions(); box.scrollTop = y; }; };
      row(label, [b]);
    }
    const r = document.createElement('button'); r.textContent = 'Reset keys'; r.onclick = () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOptions(); }; row('', [r]);
  }
}
function buildHelp() {
  const k = a => prefs.keys[a].map(c => `<kbd>${keyName(c)}</kbd>`).join('');
  const rows = [['Steer', `Mouse · ${k('up')}${k('left')}${k('down')}${k('right')}`, 'Left stick', 'Left stick'], ['Cannons', `Left click · ${k('fire')}`, 'Fire (or auto)', 'RT'], ['Torpedo', `Right click · ${k('torpedo')}`, 'Torpedo', 'RB / X'],
    ['Boost', k('boost'), 'Boost', 'A'], ['Brake', k('brake'), '—', 'LT'], ['Evade', `${k('evadeL')} ${k('evadeR')}`, 'Evade', 'B'], ['Next target', `Middle click · ${k('target')}`, 'Corners', 'Y'], ['Pause', k('pause'), 'II', 'Start']];
  $('helptable').innerHTML = '<tr><th></th><th>Keyboard & mouse</th><th>Touch</th><th>Gamepad</th></tr>' + rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
}

function bindUi() {
  const on = (id, fn, snd = 'ui') => $(id).addEventListener('click', () => { sound.play(snd); fn(); });
  on('play', () => launch('live')); on('solo', () => launch('solo'));
  on('pause', pause); on('resume', resume); on('restart', () => launch(mode, game ? game.n : prefs.sector));
  on('quit', toTitle, 'back'); on('dquit', toTitle, 'back'); on('dgo', advance);
  const open = id => { if (id === 'dlg-settings') buildOptions(); else buildHelp(); $(id).showModal(); };
  on('settings', () => open('dlg-settings')); on('settings2', () => open('dlg-settings')); on('help', () => open('dlg-help')); on('help2', () => open('dlg-help'));
  for (const d of document.querySelectorAll('dialog')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('back'); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => { input.capture = null; });
    d.addEventListener('cancel', e => { if (input.capture) e.preventDefault(); });
  }
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    if (screen === 'paused' && (e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) { e.preventDefault(); resume(); }
  });
  input.onPause = () => setTimeout(pause, 0);
  input.onDevice = syncTouch;
  input.onPadMenu = i => {
    if (document.querySelector('dialog[open]')) { if (i === 1) document.querySelector('dialog[open]').close(); return; }
    if (screen === 'title' && (i === 0 || i === 9)) launch('live');
    else if (screen === 'paused' && (i === 0 || i === 9)) resume();
    else if (screen === 'play' && i === 0 && !$('debrief').hidden) advance();
  };
  const hide = () => { if (screen === 'play') pause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide);
}

function resize() { view.R.resize(innerWidth, innerHeight, devicePixelRatio || 1); hud.resize(innerWidth, innerHeight); if (screen === 'paused' && game) view.render(game, 0); }

async function boot() {
  try {
    setLoad(0.05);
    const [V, H, D] = await Promise.all([import('./view.js'), import('./hud.js'), import('./director.js')]);
    G = { ...V, shot: D.shot, cache: {} };
    try { view = new G.View($('scene'), wantQuality()); } catch (e) { console.warn(e); return fail('X-Wing Squadron needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
    $('scene').dataset.quality = view.R.level;
    $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics context was lost. Reload to fly again.'); });
    hud = new H.Hud(view);
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  sound = new Sound(prefs); link = new Link(() => netLabel());
  view.onRumble = (p, big) => { if (screen === 'play') sound.play(big ? 'bigboom' : 'boom1', big ? 1 : 0.4, 0.7 + Math.random() * 0.3, 0, big ? 1 : 0); };
  applyPrefs(); resize(); addEventListener('resize', resize);

  const first = TRAILER ? 0 : prefs.sector;
  const pre = sector(first); pre.catch(() => {});
  try { await view.load(f => setLoad(0.1 + f * 0.6)); setLoad(0.8, SECTORS[first].name); const A = await pre; view.setSector(first, A); setLoad(1); }
  catch (e) { console.warn(e); return fail('Game data failed to load. Check your connection and try again.'); }

  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer';
    await installTrailer({ view, hud, sector, G });
    return;
  }
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('xwing', { initial: { ...blank }, valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  await toTitle();
  view.fade = 1; view.render(demo, 0.016);
  loadingScreen(false);
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Best battle score' }, describe, apply: refreshRecord, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.XW = { get game() { return game; }, get demo() { return demo; }, get screen() { return screen; }, view, hud, input, link, prefs, sound, launch, T, FEEL, startStage, RULES, emptyInput };
}
boot();
