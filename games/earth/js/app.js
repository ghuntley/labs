import { T } from './tuning.js';
import * as G from './geo.js';
import { Renderer, QUALITY } from './render.js';
import { Terrain } from './terrain.js';
import { loadAssets } from './assets.js';
import { globalHeight, globalMask } from './field.js';
import { Rig, rigFromPose, blendPose } from './camera.js';
import { smootherstep } from './flight.js';
import { Input, BIND_NAMES, bindings, bindable, rebind, setBindings, keyName } from './input.js';
import { Fx } from './fx.js';
import { Overlay, fmtDist, distText, fmtSpeed, fmtCoord, layerName, fmtClock, css } from './hud.js';
import { SITES, PLACES, search, parseLatLon, siteById } from './sites.js';
import * as rules from './rules.js';
import { Expedition, PALETTE, colorFor } from './expedition.js';
import { Run, framing, autopilot } from './run.js';
import { Live, encode } from './live.js';
import { Synth } from './audio.js';
import { sunDir, moonDir, starRotation, timeForSun, scenicTime } from './astro.js';
import { Scene } from './scene.js';
import { HELP, ABOUT } from './help.js';
import { audioSession } from '../../audio-session.js';
import { createProgress, lifecycle, storage, read } from '../../progress.js';

const { DEG, clamp, lerp, smooth, damp } = G;
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
const FAST = params.has('fast'); // shortened flights for automated checks
const body = document.body;

// ---- settings -------------------------------------------------------------
const PREF = 'earth.preferences-v1';
const reducedOS = matchMedia('(prefers-reduced-motion: reduce)').matches;
const opts = Object.assign({ assist: true, tilt: true, invert: false, toggle: false, keys: {}, online: true, hints: true, reduced: reducedOS, motion: 70, shake: 50, flash: 50, haptics: true,
  music: 70, sfx: 80, muted: false, clouds: 100, stream: true, labels: true, quality: 'auto' }, {});
if (!TRAILER) { const saved = read(PREF); if (saved && typeof saved === 'object') for (const k in opts) if (typeof saved[k] === typeof opts[k]) opts[k] = typeof opts[k] === 'number' ? clamp(saved[k], 0, 100) : saved[k]; }
const saveOpts = () => { if (!TRAILER) storage.set(PREF, JSON.stringify(opts)); };
if (params.get('stream') === '0') opts.stream = false;

// ---- state ----------------------------------------------------------------
const S = {
  screen: 'loading', mode: 'free', t: 0, time: Date.now(), sunOff: 0, sunOffT: 0, sunLive: false,
  cam: null, blendK: 0, photo: null, clear: 0, clearN: [0, 1, 0], exposure: 0.34,
  idle: 0, hintT: 0, seen: new Set(), visit: null, visitScan: 0, pings: [], dest: null, lastInput: 0, auto: params.has('auto') || TRAILER,
};
let R, terrain, fx, rig, input, ov, scene, exp, live = null, synth = null, world, assets;
const progress = createProgress('earth', rules.records);
let rec = progress.data;

const audio = TRAILER ? { mute() {} } : audioSession({ muted: opts.muted, gain: 0.9, connect(ctx, out) { synth = new Synth(ctx, out); applyAudio(); } });
const cue = (n, a) => { S.cues?.push([S.t, n, a]); try { synth?.cue(n, a); } catch {} };
const applyAudio = () => synth?.levels(opts.music / 100, opts.sfx / 100);
const buzz = (ms) => { if (opts.haptics && !opts.reduced && input?.device === 'touch') try { navigator.vibrate?.(ms); } catch {} };

// ---- boot -----------------------------------------------------------------
function pickQuality() {
  const want = params.get('q') || opts.quality;
  const c = document.createElement('canvas'), gl = c.getContext('webgl2');
  if (!gl) return null;
  const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  const pick = (k) => ({ ...QUALITY[k], maxTex });
  if (Object.prototype.hasOwnProperty.call(QUALITY, want)) return pick(want);
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return pick('test');
  const mobile = matchMedia('(pointer: coarse)').matches;
  if (mobile) {
    if (/iPhone|iPad/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 4) >= 8) return { ...pick('medium'), lite: true, workers: 2, sourceCache: 32, cache: 300 };
    return pick('low');
  }
  if (/intel|mali|adreno|powervr/i.test(name) && !/arc/i.test(name)) return pick('medium');
  return pick('high');
}
function fatal(msg) {
  $('loading').hidden = true; $('fatal').hidden = false;
  if (msg) $('fatal-msg').textContent = msg;
  body.dataset.screen = 'error';
  $('fatal-retry').onclick = () => location.reload();
}

async function boot() {
  const Q = pickQuality();
  if (!Q) return fatal();
  const bar = (k) => ($('load-bar').style.transform = `scaleX(${k})`);
  const loading = loadAssets((k) => bar(k * 0.8), Q.lite, Q.maxTex || 4096);
  loading.catch(() => {});
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  try { R = new Renderer($('stage'), Q, { preserve: TRAILER, logz: params.has('logz') }); }
  catch (e) { console.error(e); return fatal(); }
  if (TRAILER) R.fixedSize = true;
  $('stage').addEventListener('webglcontextlost', (e) => { e.preventDefault(); S.lost = true; fatal('The graphics context was lost. Reload to carry on; your atlas is saved.'); });
  try { assets = await loading; } catch (e) { console.error(e); return fatal('The planet data could not be loaded. Check your connection and try again.'); }
  world = assets.world;
  R.setGlobals(assets.img);
  bar(0.9);
  const nW = clamp((navigator.hardwareConcurrency || 4) - 1, 1, Q.workers || 4);
  const cfg = { S: Q.S, C: Q.C, sourceCache: Q.sourceCache || 48, trees: Q.trees || 0 };
  const canStream = typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap !== 'undefined';
  S.canStream = canStream;
  const workers = await Promise.all(Array.from({ length: nW }, () => new Promise((res, rej) => {
    const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    w.onmessage = () => res(w); w.onerror = (e) => rej(new Error(e.message || 'worker'));
    w.postMessage({ type: 'init', cfg, world });
  }))).catch((e) => { console.error(e); return null; });
  if (!workers) return fatal('This browser could not start the terrain workers. Try a current version of Chrome, Safari, Firefox or Edge.');
  terrain = new Terrain({ gpu: R.tileStore, workers, cfg: Q, stream: canStream && opts.stream && navigator.onLine !== false });
  fx = new Fx(R);
  scene = new Scene(fx);
  rig = new Rig(heightAt);
  ov = new Overlay($('overlay'), $('tape-c'));
  const first = siteById(params.get('site'));
  exp = new Expedition({ seed: TRAILER ? 20270101 : undefined, now: TRAILER ? () => 1.8e12 + S.t * 1000 : undefined, site: first ? first.i : TRAILER ? 0 : pickFirstSite() });
  if (TRAILER) S.time = Date.UTC(2027, 5, 21, 9);
  setupInput(); setupUI(); applyOpts(); resize();
  addEventListener('resize', resize);
  // Focus changes must never scroll the fixed stage.
  $('game').addEventListener('scroll', (e) => { e.target.scrollTop = e.target.scrollLeft = 0; });

  const home = homeView(true);
  rig.set({ n: home, range: T.homeRangeM * 1.25, heading: 0, tilt: 0 });
  S.cam = rig.cam;
  // wait briefly for the base sphere
  const t0 = performance.now();
  while (performance.now() - t0 < 6000) {
    terrain.update(rig.cam.pos, R.camera(rig.cam).frustum, 0.016);
    if (terrain.roots.every((r) => r.children && r.children.every((c) => c.state === 'ready'))) break;
    await new Promise((r) => setTimeout(r, 30));
  }
  bar(1);
  $('loading').hidden = true;
  window.__earth = api;
  if (TRAILER) { const { director } = await import('./director.js'); setScreen('play'); director(api); return; }
  setScreen('title');
  rig.flyTo({ n: home, range: T.homeRangeM, heading: 0, tilt: 0 }, { sec: 4 });
  requestAnimationFrame(loop);
  progress.mount({
    hosts: [$('host'), $('host2')], boards: { 'descent-v1': 'Best descent' }, describe: rules.records.describe,
    apply: (d) => { rec = d; refreshAtlasCount(); if (!$('atlas').hidden) renderAtlas(); },
    ready(client) { live = new Live(client, liveHandlers); exp.live = live; syncLive(); },
  });
}
// Opening view: a recognisable stretch of land in daylight with the
// terminator in frame. The real sun is kept when it lights one.
const VISTAS = [[18, 38], [-8, -48], [22, 100], [28, -88], [-12, 140], [30, 75]];
function homeView(instant) {
  const [, slo] = G.latLonDeg(sunDir(sunTime()));
  const off = (v) => Math.abs(G.wrapAngle((v[1] - (slo + 35)) * DEG));
  const v = VISTAS.reduce((a, b) => (off(b) < off(a) ? b : a));
  const n = G.dirDeg(v[0], v[1]);
  if (!S.sunLive && off(v) > 25 * DEG) {
    // move the clock so the sun stands 35 degrees west of the view
    const t = sunTime(); let best = t, err = 9;
    for (let i = 0; i < 96; i++) { const c = t + i * 900000, e = Math.abs(G.wrapAngle(G.lonOf(sunDir(c)) - (v[1] - 35) * DEG)); if (e < err) { err = e; best = c; } }
    setSunTime(best, instant);
  }
  return n;
}
function pickFirstSite() {
  // Open with somewhere unseen, favouring the headline sites.
  const fresh = SITES.filter((s) => rec.atlas[s.i] < '2');
  const pool = fresh.length ? fresh.slice(0, 8) : SITES;
  return pool[Math.floor(Math.random() * pool.length)].i;
}

function heightAt(n) {
  const h = terrain.heightAt(n, NaN);
  return Number.isNaN(h) ? Math.max(0, globalHeight(world, G.latOf(n), G.lonOf(n))) : h;
}
const siteN = (s) => (s.n ??= G.dirDeg(s.lat, s.lon));
const sitePos = (s) => (s.pos ??= G.surface(siteN(s), s.elev));
const aimSite = (s, instant) => { if (!S.sunLive) setSunTime(scenicTime(S.time, siteN(s), s.heading * DEG, s.sunEl), instant); };

function resize() {
  const w = innerWidth, h = innerHeight;
  R.resize(w, h, devicePixelRatio || 1);
  rig.aspect = w / h;
  ov.resize(w, h, devicePixelRatio || 1);
  layoutShift(true);
}
function layoutShift(snap, dt = 0) {
  const portrait = rig.aspect < 0.9;
  let x = 0, y = 0;
  if (S.screen === 'title') { if (portrait) y = 0.42; else x = 0.36; }
  else if (!$('result').hidden && !portrait && rig.aspect > 1.2) x = -0.3;
  else if (!$('result').hidden && portrait) y = 0.5;
  const k = snap ? 1 : damp(2.5, dt);
  rig.shiftX += (x - rig.shiftX) * k; rig.shiftY += (y - rig.shiftY) * k;
}

// ---- screens --------------------------------------------------------------
function setScreen(s) {
  S.screen = s; body.dataset.screen = s;
  $('title').hidden = s !== 'title';
  $('hud').hidden = s === 'title' || s === 'loading';
  $('menu').hidden = s !== 'paused';
  $('hud').inert = $('result').inert = s === 'paused';
  input.enabled = s === 'play' || s === 'title';
  if (s !== 'play') input.clear();
  if (s === 'play') requestAnimationFrame(() => ov.resize(innerWidth, innerHeight, devicePixelRatio || 1));
  syncLive();
}
function setMode(m) {
  S.mode = m; body.dataset.mode = m;
  input.flightMode = m === 'dive'; input.latched = false;
  if (m !== 'dive' && input.mode === 'steer') { input.ptrs.clear(); input.endGesture(); }
  $('m-run').hidden = !(m === 'dive' || m === 'scan');
  rig.orbitLock = m === 'scan';
  refreshActions();
}
function syncLive() {
  if (!live) return;
  const want = opts.online && (S.screen === 'play') && !document.hidden;
  if (want && !live.active) live.play(); else if (!want && live.active) live.leave();
}
function enterPlay() {
  if (S.screen === 'play') return;
  rig.cancelFlight(); rig.stop();
  setScreen('play'); setMode('free');
  progress.hold();
  $('stage').focus({ preventScroll: true });
}

// ---- sun ------------------------------------------------------------------
const sunTime = () => S.time + S.sunOff;
function aimSun(n, el, morning, instant = false) {
  if (S.sunLive) return;
  // In midwinter high latitudes never see a useful sun; borrow the other solstice only if needed.
  let base = S.time, t = timeForSun(base, n, el, morning);
  if (G.dot(sunDir(t), n) < Math.sin(Math.min(el, 14) * DEG) * 0.8) {
    const d = new Date(base), north = n[1] > 0;
    base = Date.UTC(d.getUTCFullYear(), north ? 5 : 11, 21); t = timeForSun(base, n, el, morning);
  }
  setSunTime(t, instant);
}
function setSunTime(t, instant) {
  // travel the short way round the clock, carrying whole days silently
  const off = t - S.time, day = 86400000;
  S.sunOff += Math.round((off - S.sunOff) / day) * day; // whole days pass unseen
  S.sunOffT = off;
  if (instant) S.sunOff = off;
}
const localSolar = (n) => { const h = ((sunTime() / 3600000 + G.lonOf(n) / DEG / 15) % 24 + 24) % 24; return h; };

// ---- travel ---------------------------------------------------------------
function flyTo(to, o = {}) {
  if (S.mode === 'dive') return;
  const dur = o.sec;
  terrain.prefetch(to.n, 4, to.range < 50000 ? 15 : 10);
  S.dest = o.site || null;
  if (o.site) { terrain.warm(o.site.id); aimSite(o.site); clearOver(to.n, 1); }
  else if (to.range < 3e6) {
    if (G.dot(sunDir(S.time + S.sunOffT), to.n) < 0.15) aimSun(to.n, 30, true);
    clearOver(to.n, 0.7);
  }
  cue('launch');
  const fl = rig.flyTo(to, { sec: FAST ? 0.6 : dur, swing: o.swing, done: () => { refreshActions(); o.done?.(); }, cancel: () => { refreshActions(); o.cancel?.(); } });
  if (!FAST && !dur && o.slow) fl.dur = Math.min(T.flyMaxSec * 1.3, fl.dur * o.slow);
  S.prefetchAt = 0;
  refreshActions();
  return fl;
}
function clearOver(n, k) {
  S.clearT = k;
  if (S.clear < 0.01 || G.groundDist(n, S.clearN) < 5000) { S.clearN = n; S.clearNext = null; } else S.clearNext = n;
}
const siteView = (s) => ({ n: siteN(s), range: s.range, heading: s.heading * DEG, tilt: s.tilt * DEG, focus: s.elev });
function visit(s) {
  enterPlay(); closeResult(); leaveRun();
  flyTo(siteView(s), { site: s, slow: 1.25, swing: 0.25, done: () => banner(s.region, s.name, '') });
}
function goPlace(p) {
  enterPlay(); closeResult(); leaveRun();
  const range = p.kind === 'r' ? 2.5e6 : p.kind === 'c' ? 30000 : 18000;
  flyTo({ n: G.dirDeg(p.lat, p.lon), range, tilt: p.kind === 'r' ? 0.2 : 62 * DEG }, { done: () => banner('', p.name, '') });
}
function goHome() {
  leaveRun(); closeResult();
  S.clearT = 0;
  flyTo({ n: rig.n, range: T.homeRangeM, heading: 0, tilt: 0 });
}
function descendHere() {
  if (rig.range < 3000) { cue('refuse'); hint('You are already close to the ground. Drag to look around, or climb back out.', 4); return; }
  const near = nearestSite(rig.n, rig.range * 0.12);
  if (near && rig.range > near.range * 3) return visit(near);
  const target = rig.range > 200000 ? 9000 : Math.max(400, rig.range / 12);
  flyTo({ n: rig.n, range: target, heading: rig.heading }, { slow: 1.3, swing: 0.35 });
}
function nearestSite(n, maxD) {
  let best = null, bd = maxD;
  for (const s of SITES) { const d = G.groundDist(n, siteN(s)); if (d < bd) { bd = d; best = s; } }
  return best;
}

// ---- expedition flow ------------------------------------------------------
function joinExpedition(site = -1) {
  const promised = exp.local.site;
  enterPlay(); closeResult(); leaveRun();
  exp.assist = opts.assist;
  S.promised = promised;
  approach(exp.enlist(site, promised));
}
function approach(course) {
  setMode('approach');
  const probe = new Run(course), cam = probe.camera();
  const to = rigFromPose(cam, () => 0);
  to.tilt = Math.min(to.tilt, 68 * DEG);
  const s = course.site;
  banner(exp.solo ? 'Solo descent' : 'Expedition', s.name, s.region, 4);
  flyTo(to, { site: s, sec: FAST ? 0.6 : undefined, done: () => { if (S.mode === 'approach') launch(); }, cancel: () => { if (S.mode === 'approach') { exp.abandon(); setMode('free'); } } });
  if (rig.flight && !FAST) rig.flight.dur = clamp(rig.flight.dur, 3.5, 8);
  // warm the whole corridor
  for (let i = 0; i < course.gates.length; i += 3) terrain.prefetch(G.geodetic(course.gates[i].c).n, 5, 12);
}
function launch() {
  if (exp.enlisted !== exp.key()) { // the round moved on while we flew in
    approach(exp.enlist(exp.solo ? exp.site.i : -1));
    return;
  }
  const run = exp.start();
  if (FAST) { run.count = 0.3; run.warp = 5; for (const b of exp.bots) { b.run.count = 0.3; b.run.warp = 5; } }
  S.from = { ...S.cam }; S.blendK = 0;
  if (FAST || S.auto) progress.hold(); else progress.start('descent-v1');
  scene.reset();
  buildPips();
  setMode('dive');
  $('banner').classList.remove('show'); S.bannerEnd = 0;
  cue('count'); callout(String(Math.ceil(run.count)), '', 'big');
  S.shown = 0;
  hint(input.device === 'touch' ? 'Drag anywhere to steer through the rings' : input.device === 'pad' ? 'Steer with the left stick · hold A to boost' : 'Steer with W A S D or drag · hold Shift to boost · C to steady', 6);
}
function leaveRun() {
  if (exp.run || exp.enlisted || S.mode !== 'free') {
    if (S.mode === 'dive') handBack();
    if (exp.active) progress.hold();
    const m = S.mode; S.mode = 'free';
    if (m === 'approach') rig.cancelFlight();
    exp.abandon(); scene.reset(); setMode('free');
    $('reticle').classList.remove('on');
  }
}
function handBack(focus, site) {
  const from = { ...S.cam };
  const st = rigFromPose(from, site ? () => site.elev : heightAt, focus);
  rig.flight = null;
  rig.set({ n: st.n, range: st.range, f: st.f, tilt: Math.min(st.tilt, 86 * DEG), focus: site?.elev });
  S.from = from; S.blendK = 0; S.handback = true;
}

function onRunEvent(e) {
  const run = exp.run;
  switch (e.type) {
    case 'count': $('banner').classList.remove('show'); cue('count'); callout(String(e.n), '', 'big'); break;
    case 'go': cue('go'); callout('Descend', '', 'gold'); buzz(30); break;
    case 'gate': {
      cue('gate', e.chain - 1); if (e.perfect) cue('perfect', e.chain - 1);
      callout(e.perfect ? 'Bullseye' : e.chain >= 3 ? `Chain ×${e.chain}` : 'Gate', `+${e.pts}`, e.perfect ? 'gold' : '');
      scene.burst(run.course.gates[e.i], e.perfect);
      rig.trauma = Math.min(1, rig.trauma + (e.perfect ? 0.35 : 0.2));
      buzz(e.perfect ? [20, 40, 20] : 15);
      updatePips();
      break;
    }
    case 'miss': cue('miss'); callout('Missed', 'Chain reset', 'dim'); updatePips();
      if (run.results.filter((r) => r.type === 'miss').length === 3) hint('Hold steady to slow down and line up the next ring', 5);
      break;
    case 'slip': if (run.gate && S.t - (S.slipAt || -99) > 8) { S.slipAt = S.t; cue('slip'); callout('Slipstream', 'Riding a wake', ''); } break;
    case 'arrive': {
      cue('arrive'); $('callout').className = '';
      const s = run.course.site;
      handBack(siteN(s), s);
      setMode('scan');
      // settle toward the classic view unless the pilot takes over
      rig.flyTo(siteView(s), { sec: FAST ? 0.5 : 5, ramp: 0.3 });
      rig.flight.soft = true;
      banner('Frame your survey', s.name, 'Keep the landmark inside the ring', 3.5);
      break;
    }
    case 'captured': finishRun(); break;
  }
}

function finishRun() {
  const run = exp.run, s = run.course.site;
  exp.report();
  if (live && exp.shared) { live.lastSend = 0; sendPresence(performance.now()); }
  const fin = exp.finalScore();
  cue('captured'); buzz([30, 50, 60]); flash(0.5);
  $('reticle').classList.remove('on');
  S.capture = true;
  const prevBest = rec.best;
  const m = rules.medal(fin.score);
  rec = rules.stamp(rec, s.i, 1 + m, fin.score);
  if (!TRAILER) { if (FAST || S.auto) progress.checkpoint(rec); else progress.finish(fin.score, rec); }
  progress.hold();
  refreshAtlasCount();
  setMode('result');
  S.result = { run, s, fin, prevBest, m, at: S.t };
  live?.emit(2, siteN(s), s.i);
}
function showResult() {
  const { run, s, fin, prevBest, m } = S.result;
  $('r-title').textContent = s.name; $('r-blurb').textContent = s.blurb;
  $('r-kicker').textContent = s.region;
  const medal = $('r-medal'); medal.dataset.m = m; medal.textContent = ['', '▲ Bronze survey', '◆ Silver survey', '★ Gold survey'][m];
  const gates = rules.bits(run.g), perf = rules.bits(run.p), ch = rules.chainScore(run.g), firsts = rules.bits(fin.firsts);
  const lines = [[`Gates ${gates}/${rules.R.gates}`, gates * rules.R.gatePts], [`Bullseyes ×${perf}`, perf * rules.R.perfectPts], [`Chain bonus (best ${ch.best})`, ch.pts],
    [`First through ×${firsts}`, firsts * rules.R.firstPts], [`Photograph · ${run.q}% framed`, rules.R.capturePts + rules.frameScore(run.q)],
    [`Time ${ (run.ms / 1000).toFixed(1) } s`, rules.timeScore(run.ms)], ['Crew survey bonus', fin.crew ? rules.R.crewPts : 0]];
  $('r-lines').replaceChildren(...lines.filter((l, i) => l[1] > 0 || i === 0 || i === 5).flatMap(([k, v]) => [el('dt', k), el('dd', '+' + v)]));
  $('r-best').textContent = fin.score > prevBest ? (prevBest ? `New best, up ${fin.score - prevBest}` : 'Your first survey') : `Best ${prevBest.toLocaleString('en-US')}`;
  if (S.photo) $('r-img').src = S.photo; else $('r-img').removeAttribute('src');
  renderStandings($('r-crew'));
  $('result').hidden = false;
  S.roll = { t: 0, to: fin.score };
  $('final-score').textContent = '0';
  $('result').dataset.score = fin.score;
  refreshActions();
  if (input.device === 'keys') $('again').focus({ preventScroll: true });
}
function closeResult() {
  if ($('result').hidden && !S.result) return;
  $('result').hidden = true; S.result = null;
  if (S.mode === 'result') { exp.release(); scene.reset(); setMode('free'); }
}
function renderStandings(list) {
  const rows = exp.standings();
  list.replaceChildren(...(rows.length > 1 ? rows : []).map((r, i) => {
    const li = el('li'); const sw = el('i', '', 'swatch'); sw.style.setProperty('--c', css(r.color));
    const who = el('span', `${i + 1}. ${r.name}`, 'who'); who.append(el('small', `${r.bot ? 'AI pilot · ' : ''}${r.done ? 'Landed' : `${r.gates}/${rules.R.gates} gates`}`));
    li.append(sw, who, el('b', r.score.toLocaleString('en-US'), 'num')); return li;
  }));
}

// ---- live -----------------------------------------------------------------
const liveHandlers = {
  status(on) { body.dataset.live = on ? 'on' : 'off'; refreshLive(); if (!on) S.pings = S.pings.filter((p) => p.me); },
  joined(p) { feed(`${p.name} joined the sky`); cue('join'); },
  world(w, first) {
    if (first) refreshLive();
    // Follow the shared round if it changed under an approach.
    if (S.mode === 'approach' && exp.enlisted !== exp.key()) {
      S.mode = 'free'; rig.cancelFlight();
      approach(exp.enlist(-1, S.promised ?? -1));
    }
  },
  event(e, p, seat) {
    if (!p) return;
    const n = G.dirDeg(e.la / 1e5, e.lo / 1e5);
    if (e.k === 0) { addPing(n, p.name, colorFor(seat), Math.exp(e.d / 100)); feed(`${p.name} dropped a beacon`, () => flyToPoint(n, Math.exp(e.d / 100))); cue('ping'); }
    else if (e.k === 1) { p.wave = S.t; feed(`${p.name} waves`); cue('join'); }
    else if (e.k === 2 && SITES[e.d]) feed(`${p.name} surveyed ${SITES[e.d].name}`);
  },
};
function addPing(n, name, color, range) { S.pings = S.pings.filter((p) => p.name !== name); S.pings.push({ n, name, color, range, t: S.t, me: name === 'You' }); }
function ping() {
  const n = rig.n, range = clamp(rig.range, 500, 5e6);
  addPing(n, 'You', PALETTE[0], range); cue('ping');
  const sent = live?.emit(0, n, Math.log(range) * 100);
  feed(sent && live.peers.size ? 'Beacon dropped for your crew' : 'Beacon dropped');
}
function flyToPoint(n, range) { if (S.mode === 'dive') return cue('refuse'); closeResult(); leaveRun(); flyTo({ n, range: clamp(range, 800, 2e7) }); }
function flyToPeer(p) {
  if (!p.pos) return;
  const q = G.geodetic(p.pos);
  flyToPoint(q.n, clamp((q.h - heightAt(q.n)) * 1.6, 1500, 1.5e7));
}
function sendPresence(now) {
  if (!live?.online) return;
  const run = exp.run;
  const inDive = S.mode === 'dive' && run;
  live.send(encode(inDive ? run.pos : S.cam.pos, inDive ? run.S.t : S.cam.fwd, exp.shared ? exp.rep() : null), now);
}

// ---- input ----------------------------------------------------------------
function touched() { S.idle = 0; S.lastInput = S.t; if (S.screen === 'title' && rig.flight) rig.cancelFlight(); }
function manual() {
  touched();
  if (rig.flight) rig.cancelFlight();
}
function setupInput() {
  const playing = () => S.screen === 'play' && S.mode !== 'dive';
  input = new Input($('stage'), {
    device: (d) => { body.dataset.device = d === 'keys' ? 'mouse' : d; },
    wheel(dl, x, y, pinch) {
      if (S.screen === 'title') { if (Math.abs(dl) > 0.05) { enterPlay(); } else return; }
      if (!playing()) return;
      manual(); closePops();
      const hit = rig.pick(x, y);
      const ok = rig.zoomBy(dl, hit && hit.t < rig.range * 4 ? hit.n : null);
      if (!ok && !pinch && S.t - (S.refused || 0) > 1.5) { S.refused = S.t; cue('refuse'); }
    },
    grab(x, y) { if (S.mode === 'dive') return; manual(); closePops(); rig.grab(x, y); },
    drag(x, y, dt) { if (rig.held) { S.idle = 0; rig.drag(x, y, dt); } },
    release(idle) { if (rig.held) rig.release(idle); },
    look(dx, dy) { if (!playing()) return; manual(); rig.turn(dx * T.lookRadPerPx); rig.pitchBy(-dy * T.lookRadPerPx, true); },
    twist(a) { if (playing()) { manual(); rig.turn(a); } },
    hover(x, y) { const h = ov.hit((x * 0.5 + 0.5) * ov.w, (0.5 - y * 0.5) * ov.h); $('stage').style.cursor = h ? 'pointer' : ''; },
    tap(x, y) {
      closePops();
      const h = ov.hit((x * 0.5 + 0.5) * ov.w, (0.5 - y * 0.5) * ov.h);
      if (!h) return;
      cue('click');
      if (h.site) visit(h.site); else if (h.peer) flyToPeer(h.peer); else if (h.ping) flyToPoint(h.ping.n, h.ping.range); else if (h.place) goPlace(h.place);
    },
    dbl(x, y) {
      if (S.screen === 'title') enterPlay();
      if (!playing()) return;
      manual(); const hit = rig.pick(x, y);
      if (hit) rig.zoomBy(-T.doubleTapZoomLog, hit.n);
    },
    steerStart(x, y) { const g = $('steer-ghost'); g.hidden = false; g.style.transform = `translate(${x}px,${y}px)`; g.firstChild.style.transform = ''; },
    steerMove(x0, y0, x, y) { const g = $('steer-ghost'); g.style.transform = `translate(${x0}px,${y0}px)`; g.firstChild.style.transform = `translate(${x - x0}px,${y - y0}px)`; },
    steerEnd() { $('steer-ghost').hidden = true; },
    press() { touched(); if (S.screen === 'title') enterPlay(); },
    action,
  });
  body.dataset.device = input.device;
  input.bindStick($('stick'), $('knob'));
  input.bindHold($('c-up'), 'out'); input.bindHold($('c-down'), 'in');
  input.bindHold($('c-boost'), 'boost'); input.bindHold($('c-brake'), 'brake');
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !e.repeat && !document.querySelector('dialog[open]')) escape();
  });
}
function escape() {
  if (!$('atlas').hidden) closeAtlas(); else if (S.screen === 'paused') resume(); else if (S.screen === 'play' && !closePops()) pauseGame();
}
function action(code) {
  if (code === 'Escape') { if (input.device === 'pad') escape(); return false; }
  if (S.screen === 'title') { if ((code === 'Enter' && document.activeElement === body) || (code === 'KeyG' && input.device === 'pad')) { joinExpedition(); return true; } return false; }
  if (S.screen !== 'play') return false;
  switch (code) {
    case 'KeyG': case 'Enter': if (code === 'Enter' && document.activeElement?.tagName === 'BUTTON') return false; if (!$('result').hidden) $('again').click(); else if (!$('act-main').hidden && S.mode !== 'dive') mainAction(); return true;
    case 'KeyH': case 'KeyO': if (S.mode !== 'dive') altAction(); return true;
    case 'Tab': case 'KeyL': openAtlas(); return true;
    case 'KeyT': togglePop('sun'); return true;
    case 'KeyM': toggleSound(); return true;
    case 'KeyP': case 'KeyB': ping(); return true;
    case 'KeyN': faceNorth(); return true;
    case 'KeyK': togglePop('crew'); return true;
    case 'KeyV': body.toggleAttribute('data-clean'); return true;
    case 'KeyJ': if (S.mode === 'free') joinExpedition(); return true;
  }
  return false;
}
function faceNorth() {
  if (S.mode === 'dive') return;
  manual(); S.northing = true; cue('click');
}

// ---- actions --------------------------------------------------------------
function mainAction() {
  cue('click');
  if (rig.flight && S.mode !== 'scan') { rig.cancelFlight(); return; }
  if (S.mode === 'scan') { const s = exp.run.course.site; rig.flyTo(siteView(s), { sec: 2.5 }); return; }
  if (S.primary === 'join') joinExpedition(); else if (S.primary === 'run') joinExpedition(S.nearSite.i); else descendHere();
}
function altAction() {
  cue('click');
  if (S.secondary === 'join') joinExpedition();
  else if (S.secondary === 'descend') descendHere();
  else if (S.secondary === 'leave') leaveRun();
  else goHome();
}
function refreshActions() {
  if (!rig) return;
  let p = 'descend', pl = 'Descend', s = 'home', sl = 'Orbit';
  const flying = rig.flight && S.mode !== 'scan';
  S.nearSite = nearestSite(rig.n, Math.max(rig.range, 20000));
  if (S.mode === 'scan') { p = 'frame'; pl = 'Frame landmark'; s = 'leave'; sl = 'Leave'; }
  else if (flying) { p = 'stop'; pl = S.mode === 'approach' ? 'Cancel approach' : 'Take control'; if (S.mode === 'approach') s = null; }
  else if (rig.range > 1.5e6) { p = 'join'; pl = 'Join expedition'; s = 'descend'; sl = 'Descend here'; }
  else {
    if (rig.range < 3000 || (S.nearSite && rig.range < S.nearSite.range * 3)) {
      if (S.nearSite) { p = 'run'; pl = 'Fly this descent'; } else { p = 'join'; pl = 'Join expedition'; }
    } else if (S.nearSite && G.groundDist(rig.n, siteN(S.nearSite)) < rig.range * 0.12) pl = `Descend to ${S.nearSite.name}`;
  }
  S.primary = p; S.secondary = s;
  body.dataset.uncharted = S.nearSite && rig.range < 150000 && rec.atlas[S.nearSite.i] === '0' ? '1' : '0';
  setText('act-label', pl); if (s) setText('alt-label', sl);
  $('act-alt').hidden = !s;
  $('actions').hidden = S.mode === 'result' || S.mode === 'dive';
}

// ---- UI -------------------------------------------------------------------
function el(tag, text = '', cls = '') { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
const textCache = {};
function setText(id, v) { if (textCache[id] !== v) { textCache[id] = v; $(id).textContent = v; } }
function callout(main, sub, cls) {
  const c = $('callout'); $('callout-main').textContent = main; $('callout-sub').textContent = sub;
  c.className = ''; void c.offsetWidth; c.className = 'show ' + cls;
}
function banner(k, t, s, dur = 3.5) {
  $('banner-k').textContent = k; $('banner-t').textContent = t; $('banner-s').textContent = s;
  $('banner').classList.add('show'); S.bannerEnd = S.t + dur;
}
function hint(t, dur = 5) { if (!opts.hints) return; setText('hint', t); $('hint').classList.add('show'); S.hintEnd = S.t + dur; }
function once(key, t, dur) { if (S.seen.has(key)) return; S.seen.add(key); hint(t, dur); }
function feed(t, fn) {
  const li = el('li', t);
  if (fn) { const b = el('button', 'Fly there'); b.type = 'button'; b.style.marginLeft = '10px'; b.onclick = () => { fn(); li.remove(); }; li.append(b); }
  const f = $('feed'); f.append(li); while (f.children.length > 3) f.firstChild.remove();
  setTimeout(() => { li.style.opacity = 0; setTimeout(() => li.remove(), 700); }, fn ? 9000 : 4500);
}
function flash(a) {
  const k = opts.reduced ? 0 : (opts.flash / 100) * a;
  if (k > 0) $('flash').animate([{ opacity: k }, { opacity: 0 }], { duration: 500, easing: 'ease-out' });
}
function buildPips() { $('pips').replaceChildren(...Array.from({ length: rules.R.gates }, () => el('li'))); updatePips(); }
function updatePips() {
  const run = exp.run; if (!run) return;
  [...$('pips').children].forEach((li, i) => { const r = run.results[i]; li.className = r ? (r.type === 'miss' ? 'miss' : r.perfect ? 'perfect' : 'hit') : i === run.next ? 'next' : ''; });
  $('pips').setAttribute('aria-label', `${rules.bits(run.g)} of ${rules.R.gates} gates`);
}
function closePops() {
  let any = false;
  for (const [p, b] of [['crew', 'crew-btn'], ['sun', 'sun-btn']]) if (!$(p).hidden) { if ($(p).contains(document.activeElement)) $('stage').focus({ preventScroll: true }); $(p).hidden = true; $(b).setAttribute('aria-expanded', 'false'); any = true; }
  return any;
}
function togglePop(id) {
  if (S.screen !== 'play') return;
  const open = $(id).hidden; closePops();
  if (open) { $(id).hidden = false; $(id + '-btn').setAttribute('aria-expanded', 'true'); cue('open'); if (id === 'crew') renderCrew(); else syncSunUI(); }
  else cue('close');
}
function refreshLive() {
  setText('live', live?.online ? `${live.count} live` : 'Solo');
  if (!$('crew').hidden) renderCrew();
}
function renderCrew() {
  const rows = [];
  const st = new Map(exp.standings().map((r) => [r.seat, r]));
  const add = (name, color, sub, score, fn) => {
    const li = el('li'); const sw = el('i', '', 'swatch'); sw.style.setProperty('--c', css(color));
    const who = el('span', name, 'who'); who.append(el('small', sub)); li.append(sw, who);
    if (score != null) li.append(el('b', String(score), 'num'));
    if (fn) { const b = el('button', 'Go'); b.type = 'button'; b.setAttribute('aria-label', `Fly to ${name}`); b.onclick = () => { closePops(); fn(); }; li.append(b); }
    rows.push(li);
  };
  const desc = (r, a) => (r?.done ? 'Landed' : a === 1 ? `Descending · ${r?.gates || 0}/${rules.R.gates}` : a === 2 ? 'On approach' : 'Free flight');
  const me = st.get(exp.seat);
  add('You', PALETTE[0], desc(me, exp.active ? 1 : S.mode === 'approach' ? 2 : 0), me?.score);
  if (live?.online) for (const p of live.peers.values()) add(p.name, colorFor(p.seat), `${desc(st.get(p.seat), p.state.a)} · ${distText(Math.max(0, G.geodetic(p.pos).h))}`, st.get(p.seat)?.score, S.mode === 'dive' ? null : () => flyToPeer(p));
  for (const b of exp.bots) { const r = st.get(b.seat); add(b.name, b.color, `AI pilot · ${desc(r, 1)}`, r?.score); }
  $('crew-list').replaceChildren(...rows);
  setText('crew-note', !opts.online ? 'Live crews are off in settings.' : live?.online ? (live.peers.size ? 'Everyone here shares one expedition. First through each gate earns a bonus; fly in a wake for speed.' : 'You are first in this sky. AI pilots fly with you until others arrive.') : 'Flying offline with AI pilots.');
}
function syncSunUI() {
  const h = localSolar(rig.n);
  if (document.activeElement !== $('sun-range')) $('sun-range').value = Math.round(h * 60);
  setText('sun-time', `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')} solar${S.sunLive ? ' · live' : ''}`);
}
function toggleSound() { opts.muted = !opts.muted; audio.mute(opts.muted); $('sound').setAttribute('aria-pressed', String(!opts.muted)); saveOpts(); }
function pauseGame(section) {
  if (S.screen !== 'play' && S.screen !== 'title') return;
  closePops(); closeAtlas(); S.before = S.screen;
  setScreen('paused'); cue('open');
  if (S.before === 'title') $('hud').hidden = true;
  $('abandon').hidden = !(exp.active || S.mode === 'approach');
  $('quit').hidden = S.before === 'title';
  $('menu-h').textContent = S.before === 'title' ? 'About' : 'Paused';
  if (!exp.active) progress.menu();
  if (section) { const d = $(section), box = d.closest('.scroll'); d.open = true; box.scrollTop += d.getBoundingClientRect().top - box.getBoundingClientRect().top; }
  $('resume').focus({ preventScroll: true });
}
function resume() {
  if (S.screen !== 'paused') return;
  S.binding = null;
  cue('close'); setScreen(S.before || 'play');
  if (S.screen === 'play') { if (!exp.active) progress.hold(); $('stage').focus({ preventScroll: true }); }
}
function toTitle() {
  closeResult(); leaveRun(); S.sunLive = false; S.clearT = 0;
  setScreen('title'); progress.menu();
  setText('play-sub', `Descend to ${SITES[exp.local.site].name}`);
  rig.flyTo({ n: homeView(false), range: T.homeRangeM, heading: 0, tilt: 0 }, { sec: FAST ? 0.5 : 5 });
}

// atlas
const MARK = ['', '✓', '▲', '◆', '★'], MARKN = ['Not visited', 'Visited', 'Bronze', 'Silver', 'Gold'];
function refreshAtlasCount() { const n = [...rec.atlas].filter((c) => c !== '0').length; body.dataset.charted = n; body.dataset.runs = rec.runs; $('atlas-count').textContent = $('atlas-count2').textContent = `${n}/${SITES.length}`; }
function openAtlas() { if (S.screen !== 'play' && S.screen !== 'title') return; closePops(); $('atlas').hidden = false; $('q').value = ''; renderAtlas(); cue('open'); input.clear(); input.enabled = false; if (input.device !== 'touch') $('q').focus(); else $('atlas-close').focus(); }
function closeAtlas() { if ($('atlas').hidden) return; $('atlas').hidden = true; input.enabled = S.screen === 'play' || S.screen === 'title'; cue('close'); $('stage').focus({ preventScroll: true }); }
function renderAtlas() {
  const q = $('q').value, out = [], ll = parseLatLon(q), res = search(q);
  const item = (mark, m, name, sub, fn, cls = '') => {
    const li = el('li'), b = el('button'); b.type = 'button';
    const k = el('span', mark, 'mark ' + cls); k.dataset.m = m; k.setAttribute('aria-hidden', 'true');
    const w = el('span', '', 'who'); w.append(el('b', name), el('small', sub)); b.append(k, w);
    b.onclick = () => { closeAtlas(); cue('click'); fn(); }; li.append(b); out.push(li);
  };
  if (ll) item('', 0, `Go to ${ll.lat.toFixed(3)}, ${ll.lon.toFixed(3)}`, 'Coordinates', () => goPlace({ ...ll, name: fmtCoord(G.dirDeg(ll.lat, ll.lon), 1e5), kind: 'n' }), 'city');
  if (res.sites.length) out.push(el('li', 'Survey sites', 'group'));
  for (const s of res.sites) { const m = +rec.atlas[s.i]; item(MARK[m], m, s.name, `${s.region}${m ? ' · ' + MARKN[m] : ''}`, () => visit(s)); }
  if (res.places.length) out.push(el('li', 'Places', 'group'));
  for (const p of res.places) item('', 0, p.name, fmtCoord(G.dirDeg(p.lat, p.lon)), () => goPlace(p), 'city');
  if (!out.length) out.push(el('li', 'Nothing by that name. Try coordinates such as -33.86, 151.21 to go anywhere on Earth.', 'empty'));
  $('atlas-list').replaceChildren(...out);
}

function applyOpts() {
  const red = opts.reduced;
  body.toggleAttribute('data-reduced', red);
  rig.comfort.motion = red ? 0 : opts.motion / 100; rig.comfort.shake = red ? 0 : opts.shake / 100;
  for (const id of ['o-motion', 'shake', 'o-flash']) { $(id).disabled = red; $(id).parentElement.classList.toggle('off', red); }
  if (rig.autoTiltOn !== opts.tilt) { const cur = rig.tilt; rig.autoTiltOn = opts.tilt; rig.fixedTilt = cur; rig.tiltOff = rig.tiltOffT = cur - rig.baseTilt(); }
  scene.moteK = red ? 0 : Math.min(1, opts.motion / 60);
  input.invertY = opts.invert; input.toggleBoost = opts.toggle; setBindings(opts.keys); exp.assist = opts.assist; if (exp.run) exp.run.assist = opts.assist;
  terrain.stream = S.canStream && opts.stream;
  $('sound').setAttribute('aria-pressed', String(!opts.muted));
  applyAudio(); syncLive();
}
function setupUI() {
  const on = (id, fn) => $(id).addEventListener('click', (e) => { fn(e); if (e.detail && S.screen === 'play' && $('atlas').hidden && e.currentTarget.closest('#hud')) $('stage').focus({ preventScroll: true }); });
  on('play', () => { cue('click'); joinExpedition(); });
  on('explore', () => { cue('click'); enterPlay(); rig.zoomBy(-0.25); teach(); });
  on('title-atlas', openAtlas); on('atlas-btn', openAtlas); on('atlas-close', closeAtlas);
  on('act-main', mainAction); on('act-alt', altAction);
  on('crew-btn', () => togglePop('crew')); on('sun-btn', () => togglePop('sun'));
  on('sound', toggleSound); on('pause', () => pauseGame()); on('compass', faceNorth);
  on('resume', resume); on('menu-close', resume);
  on('abandon', () => { resume(); leaveRun(); }); on('quit', () => { setScreen('play'); toTitle(); });
  on('again', () => { cue('click'); const solo = exp.solo; const next = solo ? (exp.site.i + 1) % SITES.length : -1; closeResult(); joinExpedition(next); });
  on('stay', () => { cue('click'); closeResult(); $('stage').focus({ preventScroll: true }); });
  on('ping-btn', () => { closePops(); ping(); });
  on('wave-btn', () => { closePops(); cue('join'); feed(live?.emit(1, rig.n) && live.peers.size ? 'You wave to the crew' : 'You wave at the empty sky'); });
  on('attrib', () => pauseGame('about'));
  $('q').addEventListener('input', renderAtlas);
  $('search').addEventListener('submit', (e) => { e.preventDefault(); $('atlas-list').querySelector('button')?.click(); });
  $('sun-range').addEventListener('input', (e) => { S.sunLive = false; const want = e.target.value / 60; let d = want - localSolar(rig.n); d -= Math.round(d / 24) * 24; S.sunOff += d * 3600000; S.sunOffT = S.sunOff; syncSunUI(); });
  for (const b of document.querySelectorAll('[data-sun]')) b.addEventListener('click', () => {
    cue('click'); const k = b.dataset.sun; S.sunLive = false;
    if (k === 'live') { const cur = sunTime(); S.time = Date.now(); S.sunOff = cur - S.time; setSunTime(S.time); S.sunLive = true; }
    else if (k === 'night') setSunTime(timeForSun(S.time, rig.n, 60, true) + 43200000);
    else aimSun(rig.n, k === 'noon' ? 80 : 6, k !== 'dusk');
  });
  const bind = (id, key) => {
    const e = $(id), chk = e.type === 'checkbox';
    if (chk) e.checked = !!opts[key]; else e.value = opts[key];
    e.addEventListener(chk || e.tagName === 'SELECT' ? 'change' : 'input', () => {
      opts[key] = chk ? e.checked : e.tagName === 'SELECT' ? e.value : +e.value;
      if (key === 'quality') $('q-note').textContent = 'Detail changes apply after reloading the page.';
      saveOpts(); applyOpts();
    });
  };
  for (const k of ['assist', 'tilt', 'invert', 'toggle', 'online', 'hints', 'motion', 'flash', 'haptics', 'music', 'sfx', 'clouds', 'stream', 'labels', 'quality']) bind('o-' + k, k);
  bind('reduced', 'reduced'); bind('shake', 'shake');
  const keyBtn = (a) => $('binds').querySelector(`[data-a=${a}]`);
  const drawBinds = () => {
    const b = bindings(opts.keys);
    $('binds').replaceChildren(...Object.entries(BIND_NAMES).map(([a, name]) => {
      const row = el('div'), k = el('button', keyName(b[a][0])); k.type = 'button'; k.dataset.a = a; k.setAttribute('aria-label', `${name}: ${keyName(b[a][0])}`);
      k.onclick = () => { drawBinds(); const me = keyBtn(a); me.textContent = 'Press a key'; me.classList.add('wait'); me.focus(); S.binding = a; };
      row.append(el('span', name), k); return row;
    }));
  };
  addEventListener('keydown', (e) => {
    if (!S.binding || S.screen !== 'paused') return;
    const a = S.binding; S.binding = null; e.preventDefault(); e.stopImmediatePropagation();
    if (bindable(e.code)) { opts.keys = rebind(opts.keys, a, e.code); saveOpts(); applyOpts(); } else if (e.code !== 'Escape') cue('refuse');
    drawBinds(); keyBtn(a).focus();
  }, true);
  on('binds-reset', () => { S.binding = null; opts.keys = {}; saveOpts(); applyOpts(); drawBinds(); });
  drawBinds();
  $('q-note').textContent = `Rendering at ${R.q.label || R.q.name} detail.`;
  $('help-body').innerHTML = HELP; $('about-body').innerHTML = ABOUT;
  $('about-body').parentElement.id = 'about';
  refreshAtlasCount();
  setText('play-sub', `Descend to ${exp.site.name}`);
  lifecycle(() => { input.clear(); if (live?.active) live.leave(); if (S.screen === 'play' && exp.active && !exp.shared) pauseGame(); }, () => { last = performance.now(); syncLive(); });
}
function teach() {
  once('fly', input.device === 'touch' ? 'Drag to turn the globe · pinch to zoom · two fingers up or down to tilt' : 'Drag to move · scroll to zoom · right-drag to tilt and turn · double-click to dive in', 8);
}

// ---- frame ----------------------------------------------------------------
let last = performance.now(), perfAcc = 0, perfN = 0, slowFor = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (S.lost) return;
  const raw = (now - last) / 1000; last = now;
  if (document.hidden) return;
  adapt(raw);
  const dt = Math.min(Math.max(raw, 0), FAST ? 0.5 : 0.1);
  const n = Math.max(1, Math.ceil(dt / 0.1 - 1e-6));
  for (let i = 0; i < n; i++) step(dt / n);
  draw(dt);
}
// Trade resolution for a steady frame rate.
function adapt(raw) {
  if (raw > 0.5 || R.fixedSize || params.has('q')) return;
  perfAcc += raw; perfN++;
  if (perfAcc < 2) return;
  const avg = perfAcc / perfN; perfAcc = perfN = 0;
  let s = R.dynScale;
  if (avg > 1 / 40 && s > 0.6) { s = Math.max(0.6, s - 0.1); slowFor = 0; }
  else if (avg < 1 / 57 && s < 1) { if (++slowFor > 3) { s = Math.min(1, s + 0.1); slowFor = 0; } }
  if (s !== R.dynScale) { R.dynScale = s; R.resize(innerWidth, innerHeight, devicePixelRatio || 1); }
}

const pilot = (run) => autopilot(run, !!S.autoBoost);

function step(dt) {
  S.t += dt; S.idle += dt;
  if (!TRAILER) S.time += dt * 1000;
  const paused = S.screen === 'paused';
  let inp = S.screen === 'play' || S.screen === 'title' ? input.poll() : {};
  if (S.screen === 'paused') input.pollPad();
  if (S.override) inp = S.override;
  layoutShift(false, dt);

  // expedition
  const frozen = paused && !exp.shared;
  if (!frozen) {
    const run = exp.run;
    let ri = S.mode === 'dive' ? inp : {};
    if (run && S.auto && S.mode === 'dive') ri = pilot;
    exp.update(dt, ri);
    if (run && S.mode === 'dive' && exp.held > 0 && !S.gatherShown) { S.gatherShown = true; callout('Crew inbound', 'Holding for your crewmates', ''); }
    if (!run) S.gatherShown = false;
    if (run) {
      if (run.phase === 'scan') {
        const tgt = sitePos(run.course.site);
        // let the arrival glide finish most of the way before the shutter counts
        if (!rig.flight || rig.flight.t > 0.6 || run.scanT > 4) run.updateScan(FAST ? dt * 4 : dt, S.cam, tgt); else run.framing = framing(S.cam, tgt, run.course.site.range);
      }
      for (const e of run.events.splice(0)) onRunEvent(e);
    }
  }

  // camera
  if (S.mode === 'dive') {
    const run = exp.run, c = run.camera();
    S.blendK = Math.min(1, S.blendK + dt / (FAST ? 0.2 : T.blendSec));
    const p = blendPose(S.from, c, smootherstep(S.blendK));
    S.cam = finishCam(p, run, dt);
  } else if (!S.camLock) {
    const ri = S.screen === 'play' ? inp : {};
    if (ri.x || ri.y || ri.turn || ri.pitch || ri.zoom) { S.idle = 0; S.northing = false; }
    if (S.screen === 'title' && !rig.flight && !rig.held && S.idle > 2 && !opts.reduced) rig.rotateBy([0, 1, 0], -T.idleSpinDegPerSec * DEG * dt * smooth(2, 5, S.idle));
    if (S.northing) { const h = rig.heading; rig.f = G.headingDir(rig.n, h * Math.exp(-dt * 6)); if (Math.abs(h) < 0.002) S.northing = false; }
    if (S.mode === 'result' && !opts.reduced && !rig.held && S.idle > 1) { rig.orbitLock = true; rig.turn(0.03 * dt); } else if (S.mode === 'free') rig.orbitLock = false;
    rig.extraKick = 0;
    let cam = rig.update(dt, ri);
    if (S.handback) {
      S.blendK = Math.min(1, S.blendK + dt / (FAST ? 0.2 : T.blendSec * 1.3));
      if (S.blendK >= 1) S.handback = false;
      else cam = { ...cam, ...blendPose(S.from, cam, smootherstep(S.blendK)) };
    }
    S.cam = cam;
  }

  // sun and sky
  if (S.sunOff !== S.sunOffT) {
    const d = S.sunOffT - S.sunOff, mv = d * damp(1.2, dt);
    S.sunOff = Math.abs(d) < 2000 ? S.sunOffT : S.sunOff + mv;
  }
  if (S.clearNext) { S.clear = Math.max(0, S.clear - dt * (FAST ? 10 : 1.5)); if (S.clear <= 0.001) { S.clearN = S.clearNext; S.clearNext = null; } }
  else S.clear += ((S.clearT || 0) - S.clear) * damp(FAST ? 8 : 0.8, dt);

  // free-flight discovery
  if (S.mode === 'free' && S.screen === 'play') discover(dt);
  else if (S.mode !== 'scan') $('reticle').classList.remove('on');

  if (S.result && $('result').hidden && S.t - S.result.at > (FAST ? 0.1 : 1.3)) showResult();
  if (S.roll) {
    S.roll.t += dt; const k = Math.min(1, S.roll.t / (opts.reduced || FAST ? 0.01 : 1.1));
    $('final-score').textContent = Math.round(S.roll.to * (1 - (1 - k) ** 3)).toLocaleString('en-US');
    if (k >= 1) S.roll = null;
  }
  const now = performance.now();
  if (live) { for (const p of live.peers.values()) p.sample(now); if (S.screen === 'play') sendPresence(now); }
  scene.update(dt);
  S.pings = S.pings.filter((p) => S.t - p.t < 60);
  if (S.bannerEnd && S.t > S.bannerEnd) { $('banner').classList.remove('show'); S.bannerEnd = 0; }
  if (S.hintEnd && S.t > S.hintEnd) { $('hint').classList.remove('show'); S.hintEnd = 0; }

  // keep streaming ahead of a descent
  if (S.mode === 'dive' && S.t > (S.prefetchAt || 0)) {
    S.prefetchAt = S.t + 1.5;
    const run = exp.run, ahead = G.geodetic(run.course.at(Math.max(run.course.l1, run.l - 0.8)));
    const lvl = clamp(Math.round(Math.log2(1e7 * 2.3 / Math.max(ahead.h, 100))), 4, 16);
    terrain.prefetch(ahead.n, Math.max(4, lvl - 3), lvl + 1);
  }
  updateHud(dt);
}

function finishCam(p, run, dt) {
  const m = rig.comfort.motion;
  const sp = run.phase === 'dive' ? clamp((run.pace / run.course.pace - 0.8) * 1.4, 0, 1.3) : 0;
  rig.kick += (sp - rig.kick) * damp(3, dt);
  rig.bank += (clamp(run.va / T.steerPerSec, -1, 1) - rig.bank) * damp(4, dt);
  rig.trauma = Math.max(0, rig.trauma - dt * 1.6); rig.time += dt;
  let { fwd, right, up, pos } = p;
  const roll = rig.bank * T.bankDeg * 1.5 * DEG * m;
  if (roll) { right = G.rotate(right, fwd, roll); up = G.rotate(up, fwd, roll); }
  const sh = rig.trauma * rig.trauma * T.shakeDeg * DEG * rig.comfort.shake;
  if (sh > 0) { const t = rig.time * 23; fwd = G.norm(G.madd(G.madd(fwd, right, sh * Math.sin(t)), up, sh * Math.sin(t * 1.31 + 2))); right = G.norm(G.cross(fwd, up)); up = G.cross(right, fwd); }
  let q = G.geodetic(pos);
  const ground = q.h < 20000 ? heightAt(q.n) : 0;
  if (q.h < ground + 30) { pos = G.madd(pos, q.n, ground + 30 - q.h); q = G.geodetic(pos); }
  if (S.cam && dt > 0) rig.speed += (G.dist(pos, S.cam.pos) / dt - rig.speed) * damp(6, dt);
  const base = rig.aspect < 1 ? Math.min(1.3, 2 * Math.atan((Math.tan(rig.fov / 2) / Math.max(rig.aspect, 0.45)) * 0.6)) : rig.fov;
  return { pos, fwd, right, up, fov: Math.max(base, rig.fov) + (4 + rig.kick * T.fovKickDeg * 1.3) * DEG * m, alt: q.h, agl: Math.max(1, q.h - ground), up0: q.n, focusDist: run.S.s, shiftX: 0, shiftY: 0 };
}

function discover(dt) {
  const s = rig.range < 150000 ? nearestSite(rig.n, 60000) : null;
  let q = 0;
  if (s && rec.atlas[s.i] === '0' && (!rig.flight || rig.flight.t > 0.85)) {
    q = framing(S.cam, sitePos(s), s.range);
    if (S.visit !== s) { S.visit = s; S.visitScan = 0; }
  }
  if (q > 0) {
    S.visitScan += dt / (T.scanSec * (FAST ? 0.2 : 1));
    if (S.visitScan >= 1) {
      rec = rules.stamp(rec, s.i, 1); progress.checkpoint(rec); refreshAtlasCount();
      cue('stamp'); flash(0.25); buzz(25); callout('Charted', s.name, 'gold'); S.visitScan = 0; q = 0;
      hint(s.blurb, 8);
    }
  } else S.visitScan = Math.max(0, S.visitScan - dt * 0.5);
  S.scanNow = q > 0 ? S.visitScan : 0;
  setReticle(q > 0 || S.visitScan > 0, S.visitScan);
  if (S.screen === 'play' && !rig.flight) {
    if (rig.range < 400000 && rig.range > 20000) once('mid', input.device === 'touch' ? 'Use the stick to fly · hold Dive or Climb to change height' : 'W A S D to fly · Q E to turn · C down, Space up · Shift to hurry', 7);
    if (S.idle > 40 && !S.seen.has('idle')) once('idle', 'Open the Atlas to find somewhere worth the fall', 6);
  }
}
function setReticle(on, k) {
  $('reticle').classList.toggle('on', !!on);
  if (on) { $('scan-ring').style.strokeDashoffset = (326.7 * (1 - clamp(k, 0, 1))).toFixed(1); $('reticle').style.transform = `translate(${(rig.shiftX * innerWidth) / 2}px, ${(-rig.shiftY * innerHeight) / 2}px)`; }
}

let hudT = 0, slowT = 0;
function updateHud(dt) {
  if (S.screen !== 'play' && S.screen !== 'paused') return;
  const run = exp.run;
  if (run && (S.mode === 'dive' || S.mode === 'scan')) {
    const sc = run.score;
    if (sc !== S.shown || $('score').textContent !== String(sc)) { const e = $('score'); e.textContent = sc; if (sc > S.shown) { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); } S.shown = sc; }
    setText('chain', String(run.chain)); setText('timer', run.t.toFixed(1));
    if (S.mode === 'scan') { setReticle(true, run.scan); S.scanNow = run.framing > 0 ? Math.max(0.01, run.scan) : 0; if (run.scanT > 7 && !run.framing) once('frame' + run.course.seed, 'The landmark is out of frame. Use Frame landmark to line it up.', 5); }
  } else if (S.mode !== 'free') S.scanNow = 0;
  hudT -= dt; slowT -= dt;
  const cam = S.cam;
  $('needle').setAttribute('transform', `rotate(${(-G.headingOf(cam.up0, G.tangent(G.add(cam.fwd, cam.up), cam.up0)) / DEG).toFixed(1)} 20 20)`);
  if (hudT <= 0) {
    hudT = 0.08;
    const [v, u] = fmtDist(Math.max(0, cam.alt));
    setText('alt', v); setText('alt-u', u); setText('layer', layerName(cam.alt, cam.agl));
    const focus = S.mode === 'dive' ? cam.up0 : rig.n;
    setText('coord', fmtCoord(focus, cam.focusDist)); setText('speed', fmtSpeed(rig.speed));
    setText('ground', `${Math.round(heightAt(focus)).toLocaleString('en-US')} m`);
    body.dataset.alt = Math.round(cam.alt);
    body.dataset.gates = run ? rules.bits(run.g) : 0;
  }
  if (slowT <= 0) {
    slowT = 0.4;
    const w = exp.world, s = run && S.mode !== 'free' ? run.course.site : S.mode === 'free' ? exp.upcoming : exp.site;
    const inRun = S.mode !== 'free';
    setText('m-kicker', S.mode === 'dive' ? 'Descent' : S.mode === 'scan' ? 'Survey' : S.mode === 'approach' ? 'Approach' : S.mode === 'result' ? 'Surveyed' : exp.shared ? 'Live expedition' : 'Next expedition');
    setText('m-site', s.name); setText('m-region', s.region);
    setText('m-clock', exp.shared && w.go && S.mode !== 'result' && (w.closing || exp.remaining < 60000) ? (w.closing ? 'Next in ' : '') + fmtClock(exp.remaining) : '');
    const sv = exp.survey();
    $('survey-bar').style.transform = `scaleX(${sv.toFixed(3)})`;
    setText('survey-pct', `${Math.round(sv * 100)}%`);
    setText('survey-label', w.crewDone ? 'Crew survey complete' : w.goal > 1 ? `Crew survey · ${w.goal} pilots needed` : 'Survey progress');
    $('mission').querySelector('.survey').hidden = !inRun && !(exp.shared && w.go);
    refreshLive(); refreshActions();
    if (!$('sun').hidden) syncSunUI();
    if (!$('result').hidden) { renderStandings($('r-crew')); setText('again', exp.solo ? 'Next site' : exp.open ? 'Next expedition' : 'Practise next site'); }
  }
}

// ---- drawing --------------------------------------------------------------
function exposureFor(cam, sun) {
  const look = S.mode === 'dive' || cam.alt > 2e6 ? cam.up0 : rig.n;
  const mu = G.dot(look, sun);
  const low = 1 - smooth(2e4, 1.5e6, cam.alt);
  // eyes open up toward dusk and near the ground
  const dusk = 1 + 1.3 * (1 - smooth(0.0, 0.45, mu)) * low + 0.5 * (1 - smooth(-0.1, 0.3, mu)) * (1 - low);
  const night = 1 + 1.2 * smooth(0.0, -0.2, mu);
  // open up over dark forest, stop down over ice and desert
  let meter = 1;
  if (low > 0) {
    if (!S.meterAt || G.groundDist(S.meterAt, look) > 3000) { S.meterAt = look; S.meter = groundLum(look); }
    meter = lerp(1, clamp(Math.pow(0.16 / S.meter, 0.45), 0.8, 1.5), low);
  }
  return lerp(T.exposureOrbit, T.exposureGround, low) * dusk * night * meter;
}
function groundLum(n) {
  const u = G.lonOf(n) / (2 * Math.PI) + 0.5, v = 0.5 - G.latOf(n) / Math.PI;
  let s = 0, c = 0;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    const x = (((u * world.cw) | 0) + i * 2 + world.cw) % world.cw, y = clamp(((v * world.ch) | 0) + j * 2, 0, world.ch - 1), o = (y * world.cw + x) * 4;
    const l = ((world.color[o] * 0.3 + world.color[o + 1] * 0.59 + world.color[o + 2] * 0.11) / 255) ** 2.2;
    s += 0.92 * l ** 0.74; c++;
  }
  return Math.max(0.03, s / c);
}
function draw(dt = 1 / 60) {
  const cam = S.cam, st = sunTime();
  const sun = S.sunDir || sunDir(st);
  const target = S.exposureLock || exposureFor(cam, sun);
  S.exposure = S.snapExposure ? target : Math.exp(lerp(Math.log(S.exposure), Math.log(target), damp(2.5, dt)));
  R.exposure = S.exposure;
  const view = R.camera(cam);
  const list = terrain.update(cam.pos, view.frustum, dt);
  const md = moonDir(st);
  scene.draw({ cam, S, exp, live, heightAt, sitePos, rec, dt });
  const f = { cam, sun, time: S.t, cloudRot: (S.t * 0.00002) % 6.283, cloudAmt: (opts.clouds / 100) * (S.cloudScale ?? 1), starRot: starRotation(st), moon: [md[0], md[1], md[2], 0.0045],
    clear: [S.clearN[0], S.clearN[1], S.clearN[2], S.clear], shadowList: (c, r) => terrain.casters(c, r), stars: lerp(0.05, 0.12, smooth(0, -0.2, G.dot(cam.up0, sun))), fade: S.fade };
  const low = 1 - smooth(15000, 200000, cam.alt);
  f.skyGain = lerp(1.15, T.skyGain, low); f.haze = lerp(1, T.hazeGround, low);
  f.cityGain = (0.16 / S.exposure) * lerp(1, 1.8, low); f.nightLift = lerp(0.004, 0.012, low) / Math.max(S.exposure, 0.3) * 0.5;
  f.grade = [lerp(0.18, T.vibrance, low), T.contrast, 0.02 * low, 0];
  if (S.frame) Object.assign(f, S.frame);
  if (S.capture) { fx.n = 0; fx.crafts.length = 0; }
  R.render(f, list, terrain.k);
  if (S.capture) { S.capture = false; S.photo = snapshot(); }
  drawOverlay(cam);
  if (synth) {
    const air = 1 - smooth(8000, 60000, cam.alt);
    const rel = clamp(rig.speed / Math.max(cam.agl, 50) / 1.5, 0, 1);
    const sea = cam.agl < 1500 ? globalMask(world, G.latOf(cam.up0), G.lonOf(cam.up0), 0) * (1 - cam.agl / 1500) : 0;
    synth.bed({ air, speed: S.screen === 'paused' ? 0 : rel, sea, energy: S.mode === 'dive' ? 0.8 : rig.flight ? 0.45 : 0.1, scan: S.scanNow || 0, t: S.t });
  }
}
function snapshot() {
  try {
    const c = document.createElement('canvas'), src = R.canvas, w = 640, h = 360; c.width = w; c.height = h;
    const k = Math.max(w / src.width, h / src.height), sw = w / k, sh = h / k;
    c.getContext('2d').drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.85);
  } catch { return null; }
}

function drawOverlay(cam) {
  ov.begin(cam);
  if (S.hideOverlay) return;
  const run = exp.run, t = S.t;
  const marks = [];
  if (S.screen === 'title') {
    if (!TRAILER) { const s = exp.site; ov.label(sitePos(s), s.name, { kind: 'target', t, alpha: 0.9 * facing(cam, siteN(s)), data: null }); }
    return;
  }
  // pilots
  for (const p of scene.pilots) {
    const d = G.dist(p.pos, cam.pos);
    if (p.me) continue;
    marks.push({ alt: G.geodetic(p.pos).h, color: css(p.color) });
    const near = d < cam.focusDist * 3;
    ov.label(p.pos, p.wave ? `${p.name} waves` : p.name, { kind: 'peer', color: css(p.color), above: near, sub: near ? null : distText(d), force: !p.bot, alpha: p.bot ? 0.85 : 1, data: p.peer && S.mode !== 'dive' ? { peer: p.peer } : null, through: near });
  }
  for (const p of S.pings) ov.label(G.surface(p.n, heightAt(p.n)), p.me ? 'Your beacon' : p.name, { kind: 'ping', color: css(p.color), force: true, data: { ping: p } });

  if (S.mode === 'dive' && run) {
    const g = run.gate;
    if (g) {
      const q = ov.toScreen(g.c);
      if (q) ov.text(distText(G.dist(g.c, run.pos)), q.x, q.y + Math.min(160, (g.rad / q.d / Math.tan(cam.fov / 2)) * ov.h * 0.5 + 16), { align: 'center', size: 13, color: '#ffe2b0' });
      ov.edge(g.c, '', '#ffc46b');
    }
  } else if (S.mode === 'scan' && run) {
    const p = sitePos(run.course.site);
    ov.brackets(p, 26, run.framing > 0 ? '#ffc46b' : '#ffffff');
    ov.edge(p, run.course.site.name, '#ffc46b');
  } else if (S.mode !== 'result') {
    const target = S.mode === 'free' ? exp.upcoming : exp.site;
    if (opts.labels || S.mode !== 'free') {
      const tA = facing(cam, siteN(target));
      if (!(S.visit === target && S.visitScan > 0)) ov.label(sitePos(target), target.name, { kind: 'target', t, alpha: Math.max(tA, cam.alt < 1e5 ? 1 : 0), sub: 'Expedition', force: true, data: { site: target } });
    }
    if (S.mode === 'approach') ov.edge(sitePos(target), target.name, '#ffc46b');
    if (opts.labels && S.mode === 'free') {
      for (const s of SITES) {
        if (s === target) continue;
        const a = cam.alt > 3e5 ? facing(cam, siteN(s)) : 1 - smooth(150000, 400000, G.dist(sitePos(s), cam.pos));
        if (a <= 0) continue;
        if (S.visit === s && S.visitScan > 0) { ov.brackets(sitePos(s), 24, '#ffc46b'); continue; }
        ov.label(sitePos(s), s.name, { kind: rec.atlas[s.i] !== '0' ? 'done' : 'site', alpha: a, data: { site: s } });
      }
      const range = cam.focusDist;
      for (const p of PLACES) {
        p.n ??= G.dirDeg(p.lat, p.lon);
        if (p.kind === 'r') {
          const a = smooth(4e5, 1.2e6, range) * facing(cam, p.n) * (/Ocean/.test(p.name) ? 1 : 1 - smooth(1.2e7, 2e7, range) * 0.7);
          if (a > 0.05) ov.label((p.pos ??= G.surface(p.n, 0)), p.name, { kind: 'region', alpha: a });
          continue;
        }
        const lim = p.kind === 'c' ? 9e6 : 2.5e6;
        if (range > lim) continue;
        p.pos ??= G.surface(p.n, Math.max(0, globalHeight(world, p.lat * DEG, p.lon * DEG)));
        const d = G.dist(p.pos, cam.pos);
        const a = (1 - smooth(lim * 0.6, lim, range)) * (range > 5e5 ? facing(cam, p.n) : 1 - smooth(range * 2.5, range * 5, d));
        if (a > 0.05) ov.label(p.pos, p.name, { kind: p.kind === 'c' ? 'city' : 'nature', alpha: a * 0.9, data: { place: p } });
      }
    }
  }
  if (!S.noTape) ov.tape(cam.alt, marks);
}
const facing = (cam, n) => smooth(0.25, 0.5, G.dot(n, G.norm(G.sub(cam.pos, G.scale(n, 6.37e6)))));

// ---- hooks for tests and capture -----------------------------------------
const api = {
  S, T, G, opts, get R() { return R; }, get terrain() { return terrain; }, get rig() { return rig; }, get exp() { return exp; }, get live() { return live; },
  get scene() { return scene; }, get input() { return input; }, get rec() { return rec; },
  step, draw, joinExpedition, visit, launch, approach, enterPlay, setMode, setScreen, leaveRun, closeResult, aimSun, aimSite, setSunTime, heightAt, siteView, sitePos, siteN, banner, callout, finishCam, handBack, goHome, flyTo,
  state: () => ({ screen: S.screen, mode: S.mode, alt: S.cam.alt, agl: S.cam.agl, range: rig.range, heading: rig.heading, tilt: rig.tilt, ll: G.latLonDeg(rig.n), flying: !!rig.flight,
    score: exp.run?.score ?? 0, gates: exp.run ? rules.bits(exp.run.g) : 0, phase: exp.run?.phase, live: live?.online ? live.count : 0, peers: live ? live.peers.size : 0,
    tiles: terrain.draw.length, pending: terrain.stats.pending, streamed: terrain.stats.streamed, site: exp.site.id, round: exp.world.round, shared: !!exp.shared, atlas: rec.atlas }),
};

boot().catch((e) => { console.error(e); fatal('Something went wrong while starting. ' + (e?.message || '')); });
