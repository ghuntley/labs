// Boot, screens and the main loop.
import { T, F } from './tuning.js';
import { CHAPTERS, label, chapterIndex } from './story/index.js';
import { chapter as makeChapter, wait } from './story/dsl.js';
import { lineKey } from './story/script.js';
import { Game } from './sim.js';
import { Pilot } from './pilot.js';
import * as mark from './bookmark.js';
import { BOARD, blankSave, validSave, withStep, withRecord, withResult, withJob, found, grade, cleared, recordCount } from './rules.js';
import { Input, defaultKeys } from './input.js';
import { Rota } from './live.js';
import { Sound } from './audio.js';
import { Hud } from './hud.js';
import { cues } from './cues.js';
import * as ui from './ui.js';
import { TIERS, autoQuality, lowerTier, Governor } from './gfx/quality.js';
import { progress as fetched } from './gfx/assets.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: an autopilot plays the tail of a chapter for automated tests. Nothing is saved.
const QUICK = params.has('quick'), DEBUG = QUICK || params.has('debug');
const fmt = n => Math.round(n).toLocaleString('en-US');

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'service-model.prefs-v1', QCAP = 'service-model.qcap', MARK = 'service-model.mark-v1', SPARE = 'service-model.save-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
// iPads introduce themselves as Macs
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform || navigator.userAgent) && navigator.maxTouchPoints > 1);
const mobile = coarse || apple || /Android/.test(navigator.userAgent);
const prefs = { quality: 'auto', voice: 1, music: 0.6, sfx: 0.8, muted: false, subs: true, follow: true, autoText: false, captions: false, subbg: 0.72, scale: 1,
  shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.2 : 1, fov: 1, dof: true, assist: false, speed: 1, holdAssist: false, guide: false, hints: true,
  runMode: 'hold', sens: 1, invert: false, autoCam: true, rumble: true, livery: 1, live: true, seen: [], keys: defaultKeys() };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && k !== 'seen' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  if (Array.isArray(saved.seen)) prefs.seen = saved.seen.filter(s => typeof s === 'string');
  for (const k in prefs.keys) if (Array.isArray(saved.keys?.[k])) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 2);
}
if (prefs.quality !== 'auto' && !TIERS.includes(prefs.quality)) prefs.quality = 'auto';
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

const kept = () => { const d = TRAILER ? null : store.get(SPARE); return validSave(d) ? d : blankSave(); };
let progress = { data: kept(), start() {}, finish(s, d) { if (d) this.checkpoint(d); }, checkpoint(d) { this.data = d; store.set(SPARE, d); }, menu() {}, hold() {} };
const bookmark = d => { const b = store.get(MARK); return mark.fits(b, CHAPTERS[d.ch], d.st) ? b : null; };
const describe = d => `${cleared(d)}/${CHAPTERS.length} chapters · ${recordCount(d)} record${recordCount(d) === 1 ? '' : 's'} · best ${fmt(d.best)}`;

// ---------------------------------------------------------------- state
let View, view, hud, input, sound, rota, game = null, demo = null, pilot = null, script = null;
let screen = 'loading', acc = 0, last = 0, runId = 0, endT = -1, result = null, gov = new Governor(mobile), pending = null;
const forced = TIERS.includes(params.get('q')) ? params.get('q') : null;

function show(name) {
  screen = name; document.body.dataset.screen = name;
  $('title').hidden = name !== 'title'; $('pausemenu').hidden = name !== 'paused'; $('results').hidden = name !== 'results';
  $('hud').hidden = !(name === 'play' || name === 'paused'); $('lookzone').hidden = name !== 'play';
  input.enabled = name === 'play'; input.clear(); syncTouch();
}
function syncTouch() { const t = input.device === 'touch'; document.body.classList.toggle('touch', t); $('touch').hidden = !(t && screen === 'play'); }
function fail(msg) {
  screen = 'error'; document.body.dataset.screen = 'error'; rota?.leave(); game = null;
  for (const id of ['title', 'hud', 'pausemenu', 'results', 'touch']) $(id).hidden = true;
  $('loading').hidden = false; $('loading').classList.remove('out'); $('loadkicker').textContent = 'Service interrupted'; $('loadmsg').textContent = msg; $('loadblurb').textContent = '';
  $('reload').hidden = false; $('reload').onclick = () => location.reload();
}
let meter = 0;
function loading(on, kicker, msg, blurb = '') {
  const l = $('loading'); clearInterval(meter);
  if (on) {
    l.hidden = false; l.classList.remove('out'); $('loadkicker').textContent = kicker; $('loadmsg').textContent = msg; $('loadblurb').textContent = blurb;
    const a0 = fetched.got; $('loadbar').style.setProperty('--v', 0.08);
    meter = setInterval(() => { const n = fetched.asked - a0, d = fetched.got - a0; $('loadbar').style.setProperty('--v', Math.max(0.08, Math.min(0.95, d / Math.max(n, 40))).toFixed(2)); }, 100);
  } else { $('loadbar').style.setProperty('--v', 1); l.classList.add('out'); setTimeout(() => { if (l.classList.contains('out')) l.hidden = true; }, 450); }
}

// ---------------------------------------------------------------- graphics
function pickQuality() {
  if (forced) return forced;
  if (TRAILER) return 'high';
  if (TIERS.includes(prefs.quality)) return prefs.quality;
  let gpu = '';
  try { const gl = document.createElement('canvas').getContext('webgl2'); const ext = gl?.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER) || ''; gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* decided below */ }
  return autoQuality({ gpu, mobile, cores: navigator.hardwareConcurrency || 4, memory: navigator.deviceMemory || 8, cap: store.get(QCAP) });
}
function watch(v) {
  document.body.dataset.quality = v.R.qname;
  v.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (v.R.dead) return; save(); if (!forced && prefs.quality === 'auto') store.set(QCAP, lowerTier(v.R.qname)); fail('The picture was lost. Your progress is saved; reload to continue.'); });
  v.onStep = a => { if (screen === 'play' && game) sound.step(!!game.roomAt(a.x, a.z) || !v.E?.outdoor, a.speed > 4.5 ? 1.3 : 1); };
}
function resize() { const w = innerWidth, h = innerHeight; if (!w || !h) return; view.resize(w, h, devicePixelRatio || 1); if (screen === 'paused' && game && view.S) view.draw(game, 0, 0); }
async function setQuality(q) {
  if (q === view.R.qname) return;
  const old = view, c = old.canvas.cloneNode(false);
  old.dispose(); old.canvas.replaceWith(c);
  try { view = new View(c, q); } catch (e) { console.warn(e); return fail('The graphics could not restart. Reload to continue.'); }
  watch(view); Object.assign(view.opts, old.opts); gov = new Governor(mobile); resize();
  const v = view, g = game || demo; if (!g) return;
  try { await v.prepare(g.ch); } catch { return; }
  if (v !== view || (game || demo) !== g) return;
  v.enter(g); v.cam.yaw = old.cam.yaw; v.keepYaw = true; v.override = old.override; v.hideMarks = old.hideMarks; v.fade = 0; v.draw(g, 0.016, 0.016);
}

// ---------------------------------------------------------------- title backdrop
const STAGE = { manor: 'greet' };
async function backdrop(i) {
  const c = CHAPTERS[i], v = view;
  const ch = makeChapter({ id: c.id, at: c.at, start: STAGE[c.at] || c.start, wear: c.wear, look: c.look, lookAll: c.lookAll, grime: c.grime, setup: c.setup, noExtras: c.noExtras, cast: {}, steps: [wait(1e9)] });
  ch.setup = String(c.setup || '').split(';').filter(s => /^\s*(on|off|look|weather|crowd|tp me)\s/.test(s)).join(';');
  const S = await v.prepare(ch);
  if (v !== view || game) return;
  const g = demo = new Game(ch, S.W, { idx: i }); g.events.length = 0; g.p.pose = 'clasp';
  v.enter(g); v.hideMarks = true;
  // find an open angle in front of the valet
  const p = g.p; let best = p.yaw, room = -1;
  for (let k = 0; k < 16; k++) { const a = p.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.39, f = g.G.clear(p.x, p.y + 1.5, p.z, p.x + Math.sin(a) * 4, p.y + 1.6, p.z + Math.cos(a) * 4); if (f > room + 0.01) { room = f; best = a; } if (f >= 1) break; }
  p.yaw = best - 0.35; const d = Math.max(1.6, 3.4 * room); let t = 0;
  v.override = (g, v) => {
    t += v.dt || 0; const a = best + Math.sin(t * 0.08) * 0.25 * prefs.motion, wide = v.cw / v.ch > 1.1;
    const eye = [p.x + Math.sin(a) * d * (wide ? 1 : 1.2), p.y + 1.45, p.z + Math.cos(a) * d * (wide ? 1 : 1.2)];
    const off = wide ? d * 0.32 : 0; // push the valet to the right of the menu
    return { eye, at: [p.x - Math.cos(a) * off, p.y + (wide ? 1.15 : 0.75), p.z + Math.sin(a) * off], fov: wide ? 0.75 : 1.0, dof: [d, 3, 6, 0.5] };
  };
}
function paintTitle() {
  const d = progress.data, c = CHAPTERS[d.ch], b = bookmark(d), fresh = !d.done && !d.st && !d.ch && !b;
  $('play').firstChild.textContent = fresh ? 'Begin service' : 'Continue';
  const task = d.st && c.steps[d.st]?.text;
  $('play').lastChild.textContent = `${label(c)} · ${task || c.title}`;
  $('chapters').lastChild.textContent = fresh ? `${CHAPTERS.length} chapters, start to finish` : describe(d);
  $('mode').setAttribute('aria-pressed', String(prefs.live)); $('mode').lastChild.textContent = prefs.live ? 'Live with others' : 'Offline';
}
async function toTitle() {
  const id = ++runId; rota.leave(); sound.hush(); sound.engine(false); sound.muffle(false);
  game = null; result = null; endT = -1; pilot = null; progress.menu(); paintTitle();
  const i = progress.data.ch;
  if (!view.scenes.has(CHAPTERS[i].at)) { show('loading'); loading(true, 'Service Model', 'Preparing the household'); }
  try { await backdrop(i); } catch (e) { console.warn(e); if (id === runId) fail('The household could not be downloaded. Check your connection and try again.'); return; }
  if (id !== runId) return;
  loading(false); show('title'); sound.music('title'); sound.ambience(null);
  if (!coarse) $('play').focus({ preventScroll: true });
  sound.script(CHAPTERS[i].id).load();
}

// ---------------------------------------------------------------- play
function options(i, from, score) {
  const S = script;
  return { idx: i, from, score, found: found(progress.data, i), seed: QUICK ? 7 : (Math.random() * 1e9) | 0, quick: QUICK, god: QUICK,
    assist: prefs.assist ? 1 : 0, holdAssist: prefs.holdAssist, follow: prefs.follow,
    voice: k => sound.dur(S, k), act: k => S.act(k), commend: () => rota.commend, jobReady: j => rota.jobReady(j) };
}
const resumeGame = () => { const d = progress.data; start(d.ch, d.st, d.sc, bookmark(d)); };
async function start(i, from = 0, score = 0, b = null) {
  const c = CHAPTERS[i], id = ++runId;
  rota.leave(); sound.hush(); sound.muffle(false); sound.engine(false);
  game = null; demo = null; result = null; endT = -1;
  show('loading'); loading(true, label(c), c.title, c.blurb);
  progress.hold();
  script = sound.script(c.id);
  const voices = QUICK ? null : script.load();
  let S;
  try {
    await new Promise(r => setTimeout(r, 30));
    S = await view.prepare(c);
    if (voices && !prefs.muted && prefs.voice > 0) await Promise.race([voices, new Promise(r => setTimeout(r, 8000))]);
  } catch (e) { console.warn(e); if (id === runId) fail('This chapter could not be downloaded. Check your connection and try again.'); return; }
  if (id !== runId) return;
  if (QUICK && !from) { from = Math.max(0, c.steps.length - 4); while (from > 0 && !c.steps.slice(from).some(s => s.text)) from--; }
  const g = game = new Game(c, S.W, options(i, from, score)); g.autoText = prefs.autoText;
  if (b) mark.restore(g, b);
  view.override = null; view.hideMarks = false; view.enter(g);
  hud.reset(); hud.shown = g.score; hud.rotaSig = null; acc = 0; pending = null;
  pilot = QUICK || params.has('autoplay') ? new Pilot() : null;
  progress.start(BOARD);
  document.body.dataset.chapter = c.id; document.body.dataset.runs = +(document.body.dataset.runs || 0) + 1;
  loading(false); show('play');
  rota.look = prefs.livery; rota.attach(g, prefs.live);
  save(); savedAt = performance.now();
  if (from && !QUICK) hud.announce(label(c), c.title);
  last = performance.now();
  // fetch what comes next while playing
  const nx = CHAPTERS[i + 1];
  if (nx && !QUICK) setTimeout(() => { if (id === runId) { sound.script(nx.id).load(); } }, 20000);
}
let savedAt = 0;
function save() {
  if (!game || game.done || QUICK || pilot) return;
  savedAt = performance.now();
  const b = mark.capture(game); if (!b) return;
  store.set(MARK, b); progress.checkpoint(withStep(progress.data, game.idx, b.st, game.score));
}

function pause() {
  if (screen !== 'play' || !game || game.done) return;
  save(); rota.leave(); sound.hold();
  const c = game.ch; $('pausekicker').textContent = label(c); $('pausetitle').textContent = c.title;
  $('pausenote').textContent = game.goalText ? `Current task: ${game.goalText}.` : c.blurb;
  $('skipstep').hidden = !(game.S && (prefs.assist || game.fails >= 2 || game.stepT > 90) && game.si < c.steps.length - 1);
  show('paused'); $('resume').focus({ preventScroll: true });
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0; sound.muffle(false);
  rota.look = prefs.livery; rota.attach(game, prefs.live);
  const D = game.dlg;
  if (D?.v) { D.t = 0; sound.say(script, lineKey(D.line.who, D.line.text)); }
  else if (game.barks[0]?.v) { const b = game.barks[0]; b.t = b.dur; sound.say(script, lineKey(b.who, b.text), 'bark'); }
  hud.closeRec(false);
}
function skipStep() {
  const g = game, c = g.ch, n = new Game(c, g.W, options(g.idx, g.si + 1, g.score)); n.found = g.found; n.records.forEach((r, i) => { r.got = g.records[i].got; }); n.autoText = prefs.autoText; n.stats = g.stats;
  game = n; view.enter(n); hud.reset(); hud.shown = n.score; resume(); save();
}

function finish(e) {
  const g = game, d = progress.data; result = { ...e, prev: grade(d, g.idx) }; endT = 0;
  if (!QUICK && !pilot) store.set(MARK, null);
  if (!QUICK && !pilot) progress.finish(e.score > 0 ? e.score : null, withResult(d, g.idx, e.score, e.grade, rota.aided));
  else progress.finish(null, QUICK ? withResult(d, g.idx, e.score, e.grade, false) : null);
  sound.music(null); sound.sting('done'); sound.engine(false);
  hud.announce('Duties discharged', g.ch.title);
}
function showResults() {
  const g = game, e = result, c = g.ch, st = g.stats, nx = CHAPTERS[g.idx + 1];
  rota.leave();
  $('rkicker').textContent = nx ? `${label(c)} complete` : 'The journey is complete'; $('rtitle').textContent = c.title; $('rverdict').textContent = ui.VERDICTS[e.grade];
  $('rgrade').replaceChildren(ui.el('span', { textContent: ui.GRADES[e.grade] }));
  const rows = [['Tasks', st.tasks], ['Records', `${g.records.filter(r => r.got).length}/${g.records.length}`]];
  if (st.perfect + st.good + st.miss) rows.push(['Impeccable', `${st.perfect}/${st.perfect + st.good + st.miss}`]);
  if (st.right + st.wrong) rows.push(['Sound logic', `${st.right}/${st.right + st.wrong}`]);
  if (st.dodges) rows.push(['Escapes', st.dodges]); if (st.jobs) rows.push(['Odd jobs', st.jobs]);
  $('rstats').replaceChildren(...rows.map(([k, v]) => ui.el('div', {}, ui.el('dt', { textContent: k }), ui.el('dd', { textContent: v }))));
  $('rnext').textContent = nx ? `Next: ${label(nx)}, ${nx.title}. ${nx.blurb}` : `Every task on the list is done. ${describe(progress.data)}.`;
  $('next').hidden = !nx; $('rscore').textContent = '0'; $('results').dataset.score = e.score; $('results').dataset.chapter = g.idx;
  show('results'); (nx ? $('next') : $('home')).focus({ preventScroll: true });
  const t0 = performance.now(), tickUp = () => { const k = Math.min(1, (performance.now() - t0) / (T.countUpS * 1000)); $('rscore').textContent = fmt(e.score * (1 - (1 - k) ** 3)); if (k < 1 && screen === 'results') requestAnimationFrame(tickUp); }; tickUp();
}

function onEvents(g, evs) {
  view.handle(g, evs); hud.handle(g, evs); rota.handle(g, evs);
  for (const c of cues(g, evs, view.cam.yaw)) sound.play(c[0], c[1], c[2]);
  for (const e of evs) switch (e.type) {
    case 'line': {
      g.holdBarks = false; sound.say(script, e.key, 'line');
      const D = g.dlg; if (D) for (let i = D.i + 1; i < D.list.length; i++) if (!D.list[i].cmd) { sound.ahead(script, lineKey(D.list[i].who, D.list[i].text)); break; }
      break;
    }
    case 'bark': sound.say(script, e.key, 'bark'); break;
    case 'beat': case 'dlgEnd': if (sound.speaking === 'line' || (sound.speaking === 'bark' && !g.barks.length)) sound.hush(); break;
    case 'ask': if (e.key) { g.holdBarks = false; sound.say(script, e.key, 'ask'); } break;
    case 'right': if (sound.speaking === 'ask' && !g.ask) sound.hush(); break;
    case 'record': {
      if (!pilot) progress.checkpoint(withRecord(progress.data, g.idx, e.i));
      const d = sound.dur(script, e.key); hud.openRec(e, d);
      if (d) { g.barks.length = 0; g.holdBarks = true; sound.say(script, e.key, 'rec'); }
      break;
    }
    case 'job': if (!pilot) progress.checkpoint(withJob(progress.data)); break;
    case 'step': case 'pickup': save(); break;
    case 'task': save(); break;
    case 'hurt': input.rumble(0.6, 150); break;
    case 'hit': input.rumble(0.2, 30); break;
    case 'blast': if (Math.hypot(e.x - g.p.x, e.z - g.p.z) < 8) input.rumble(0.4, 120); break;
    case 'end': finish(e); break;
  }
}

// ---------------------------------------------------------------- loop
const take = held => { const I = pending || held; pending = null; return I; };
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.1);
  if ((innerWidth !== view.cw || innerHeight !== view.ch) && innerWidth && innerHeight) resize();
  input.poll();
  if (screen === 'title' && demo && view.S) {
    demo.time += dt; view.dt = dt * prefs.motion;
    if ((demo.fid = (demo.fid || 6) - dt) < 0) { demo.fid = 9; demo.p.gesture = ['inspect', 'bow', 'think'][Math.floor(demo.time / 9) % 3]; demo.p.gT = 2.5; }
    if (demo.p.gT > 0 && (demo.p.gT -= dt) <= 0) demo.p.gesture = null;
    view.draw(demo, dt, dt); return;
  }
  if (screen !== 'play' || !game || !view.S) return;
  const g = game;
  input.talking = !!(g.dlg || g.card || g.shot); input.asking = !!g.ask;
  const danger = g.S?.foes && g.S.s.t !== 'ride';
  // automated runs give the rota a moment to connect
  if (QUICK && prefs.live && (g.waited || 0) < 20 && (g.joined || 0) < 8) {
    const w = Math.min(raw, 0.5); g.waited = (g.waited || 0) + w; if (rota.status !== 'connecting') g.joined = (g.joined || 0) + w;
    rota.update(w); view.draw(g, dt, dt); hud.update(g, view, rota, 0.5); return;
  }
  const h = 1 / T.stepHz, k = QUICK ? 4 : danger ? prefs.speed : 1; g.o.rate = QUICK ? 1 : k;
  let held = null;
  if (!pilot) { // sample once a frame so no press is lost between steps
    const I = input.read(dt); I.cam = view.cam.yaw;
    if (pending) for (const f of ['useP', 'dodgeP', 'scanP', 'skip']) I[f] ||= pending[f];
    if (pending) { if (I.pick < 0) I.pick = pending.pick; if (I.emote < 0) I.emote = pending.emote; }
    pending = I; held = { ...I, useP: false, dodgeP: false, scanP: false, skip: false, pick: -1, emote: -1 };
  }
  const [lx, ly] = input.takeLook(); if ((lx || ly) && !g.locked) view.orbit(lx, ly);
  // the simulation keeps real time on slow devices, so speech and subtitles stay together
  const sim = Math.min(raw, 0.5), cap = Math.ceil(0.5 * T.stepHz * k);
  acc += sim * k; let n = 0;
  while (acc >= h && n++ < cap) { g.update(h, pilot ? pilot.input(g, h) : take(held)); acc -= h; if (g.done) break; }
  if (n > cap) acc = 0;
  if (raw > sim) { if (g.dlg?.v) g.dlg.t += raw - sim; else if (g.barks[0]?.v) g.barks[0].t -= raw - sim; }
  rota.update(sim);
  const evs = g.events.splice(0);
  if (evs.length) onEvents(g, evs);
  if (g.holdBarks && sound.speaking !== 'rec') g.holdBarks = false;
  if (!g.done && now - savedAt > T.autosaveS * 1000) save();
  if (!g.done) {
    sound.music(g.music);
    const z = view.zone; sound.ambience(z?.amb || (g.look === 'rain' && !g.roomAt(g.p.x, g.p.z) ? 'rain' : g.amb));
    sound.engine(!!g.p.ride, g.p.ride ? Math.min(1, g.p.ride.speed / 15) : 0);
  } else if ((endT += sim) > (QUICK ? 0.3 : 2.6)) { showResults(); return; }
  view.voice = sound.line ? sound.level() : -1;
  view.draw(g, dt * (danger ? prefs.speed : 1), dt);
  hud.update(g, view, rota, sim);
  if (!forced && prefs.quality === 'auto' && !QUICK) {
    const r = gov.sample(raw);
    if (r === 'resize') { view.R.dyn = gov.dyn; resize(); }
    else if (r === 'lower') { const q = lowerTier(view.R.qname, gov.avg > 0.1); if (q !== view.R.qname) { store.set(QCAP, q); setQuality(q); } }
  }
}

// ---------------------------------------------------------------- wiring
function apply(k) {
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, fov: prefs.fov, autoCam: prefs.autoCam, guide: prefs.guide, dof: prefs.dof });
  for (const v of ['voice', 'music', 'sfx']) sound.setVol(v, prefs[v]);
  sound.setMuted(prefs.muted);
  document.documentElement.style.setProperty('--u', prefs.scale); document.documentElement.style.setProperty('--subbg', prefs.subbg);
  if (game) { game.assist = prefs.assist ? 1 : 0; Object.assign(game.o, { holdAssist: prefs.holdAssist, follow: prefs.follow }); game.autoText = prefs.autoText; }
  if (k === 'keys') input.bind();
  if (k === 'quality') { store.set(QCAP, null); setQuality(pickQuality()); }
  if (k) savePrefs();
}
async function listen(c, r) {
  const S = sound.script(c.id); await S.load();
  if (game && S !== script) sound.scripts.set(script.id, script);
  sound.say(S, lineKey('R', r.text), 'rec');
}
function openLog() { if (screen !== 'play' && screen !== 'paused') return; const was = screen === 'play'; if (was) { pause(); $('pausemenu').hidden = true; } ui.taskLog(game, hud, listen, rota.others.filter(q => !q.ai)); $('dlg-log').addEventListener('close', () => { sound.hush(); const q = hud.joining; hud.joining = null; if (q) hud.onJoin(q); else if (was) resume(); }, { once: true }); }

function bind() {
  const on = (id, f, s = 'confirm') => { $(id).onclick = e => { sound.play(s); f(e); }; };
  on('play', resumeGame);
  on('chapters', () => ui.chapters(progress.data, i => (i === progress.data.ch && progress.data.st ? resumeGame() : start(i)), () => { progress.checkpoint({ ...progress.data, open: 1 }); }), 'ui');
  on('mode', () => { prefs.live = !prefs.live; savePrefs(); paintTitle(); }, 'ui');
  on('archive', () => ui.archive(progress.data, listen), 'ui');
  $('dlg-log').addEventListener('close', () => { if (screen === 'title') sound.hush(); });
  for (const id of ['help', 'help2']) on(id, () => ui.manual(prefs, input.device), 'ui');
  for (const id of ['settings', 'settings2']) on(id, () => ui.settings(prefs, apply, input), 'ui');
  on('credits', ui.credits, 'ui');
  on('pause', pause, 'ui'); on('logbtn', openLog, 'ui'); on('log2', openLog, 'ui');
  on('resume', resume, 'back'); on('skipstep', skipStep); on('restart', () => start(game.idx)); on('quit', () => { save(); toTitle(); }, 'back');
  on('next', () => start(game.idx + 1)); on('again', () => start(game.idx)); on('home', toTitle, 'back');
  for (const d of document.querySelectorAll('dialog')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('back'); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
  }
  input.onDevice = syncTouch;
  input.onAction = (a, e) => {
    if (a === 'mute') { if (ui.anyDlg()) return; prefs.muted = !prefs.muted; apply('muted'); if (screen === 'play') hud.toast(prefs.muted ? 'Sound off' : 'Sound on'); return; }
    if (ui.anyDlg()) { if (a === 'log' && ui.anyDlg().id === 'dlg-log') ui.anyDlg().close(); return; }
    if (a === 'pause') { if (screen === 'play') { e?.preventDefault(); setTimeout(pause, 0); } else if (screen === 'paused') resume(); }
    else if (a === 'log') openLog();
    else hud.nav(a);
  };
  input.onMenu = a => {
    const d = ui.anyDlg();
    if (a === 'dodge') { if (d) d.close(); else if (screen === 'paused') resume(); return; }
    if (a === 'pause' && screen === 'paused' && !d) { resume(); return; }
    const root = d || document.querySelector('.screen:not([hidden])'); if (!root) return;
    const bs = [...root.querySelectorAll('button:not(:disabled)')].filter(b => b.offsetParent), i = bs.indexOf(document.activeElement);
    if (a === 'up' || a === 'left') bs[(i - 1 + bs.length) % bs.length]?.focus();
    else if (a === 'down' || a === 'right') bs[(i + 1) % bs.length]?.focus();
    else if (a === 'use') (i >= 0 ? bs[i] : root.querySelector('.primary:not([hidden])') || bs[0])?.click();
  };
  hud.onSeen = k => { if (!prefs.seen.includes(k)) { prefs.seen.push(k); savePrefs(); } };
  hud.onRecClose = () => { if (game) game.holdBarks = false; if (sound.speaking === 'rec') sound.hush(); };
  hud.onJoin = q => { save(); start(q.c, Math.min(q.s, CHAPTERS[q.c].steps.length - 1), 0); };
  const hide = () => { save(); if (screen === 'play' && !QUICK) pause(); input.clear(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide); addEventListener('pageshow', () => { last = performance.now(); });
  addEventListener('resize', resize);
  // Safari settles the viewport a moment after the device turns
  addEventListener('orientationchange', () => { resize(); setTimeout(resize, 300); });
  window.visualViewport?.addEventListener('resize', () => { if (innerWidth !== view.cw || innerHeight !== view.ch) resize(); });
}

async function boot() {
  if (typeof DecompressionStream === 'undefined' || typeof createImageBitmap === 'undefined') return fail('Service Model needs a newer browser. Update Safari, Chrome or Firefox and try again.');
  try { ({ View } = await import('./view.js')); view = new View($('scene'), pickQuality(), { preserve: TRAILER }); }
  catch (e) { console.warn(e); return fail(/WebGL/.test(e.message) ? 'Service Model needs WebGL 2. Try a current browser with hardware acceleration turned on.' : 'The game failed to load. Check your connection and try again.'); }
  watch(view); resize();
  input = new Input($('game'), prefs); input.bindTouch($('touch'));
  hud = new Hud(input, prefs);
  sound = new Sound({ lean: mobile, muted: prefs.muted || TRAILER, music: prefs.music, sfx: prefs.sfx, voice: prefs.voice });
  rota = new Rota({
    note: (t, c) => { if (screen === 'play') hud.toast(c !== undefined && CHAPTERS[c] ? `${t}: ${CHAPTERS[c].title}` : t, 'note'); },
    commend: () => { if (screen === 'play') { hud.announce('Mutual aid', 'Commendation'); hud.toast('Half again as many points for 30 seconds'); sound.play('commend'); } },
  });
  apply();
  if (TRAILER) {
    view.R.fixed = true; resize(); addEventListener('resize', resize);
    const { install } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer';
    await install({ view, hud, input }); return;
  }
  bind();
  try {
    const mod = await import('../../progress.js');
    const real = mod.createProgress('service-model', { initial: blankSave(), valid: validSave, legacy: () => null });
    progress = QUICK ? { data: blankSave(), start: () => real.hold(), finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, hold() {}, menu() {}, mount: real.mount } : real;
  } catch { /* memory only */ }
  const jump = chapterIndex(params.get('ch'));
  if (jump >= 0 && DEBUG) start(jump, +params.get('from') || 0); else await toTitle();
  last = performance.now(); requestAnimationFrame(frame);
  let got = false;
  progress.mount?.({ hosts: [$('host'), $('host2')], boards: { [BOARD]: 'Best chapter score' }, describe, formatScore: fmt,
    apply: () => { if (screen === 'title') { paintTitle(); if (demo && demo.ch.at !== CHAPTERS[progress.data.ch].at) backdrop(progress.data.ch).catch(() => {}); } },
    ready: client => { got = true; rota.setClient(client); } });
  const off = () => { if (!got) { rota.unavailable = true; if (rota.status === 'connecting') rota.set('off'); } };
  const w = setInterval(() => { if (got) clearInterval(w); else if (document.querySelector('.labs-offline') || !progress.mount) { clearInterval(w); off(); } }, 300);
  setTimeout(off, 10000);
  if (DEBUG) window.SM = { get game() { return game; }, get screen() { return screen; }, get view() { return view; }, get demo() { return demo; }, get script() { return script; }, hud, input, sound, rota, prefs, T, F, start, pause, resume, setQuality, apply, CHAPTERS, progress: () => progress.data, setPilot: (on, o) => { pilot = on ? new Pilot(o) : null; } };
}
boot();
