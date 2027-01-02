// Boot, screens, the frame loop and the glue between temple, programs and network.
import { $, h, btn, setText, show, stars as starStr } from './dom.js';
import { T, LOOK } from '../core/tuning.js';
import { PROGRAMS, CATS, byId, TOUR, loadSim } from '../core/catalog.js';
import { Hub, CAT_COLORS } from '../core/hub.js';
import * as S from '../core/save.js';
import { blankInput } from '../core/sim.js';
import { sequence } from '../core/music.js';
import { wordAt } from '../core/oracle.js';
import { clamp, hashStr } from '../core/util.js';
import { Renderer, TIERS } from './gfx/renderer.js';
import { View } from './gfx/view.js';
import { loading } from './gfx/assets.js';
import { Input, typing } from './input.js';
import { Hud } from './hud.js';
import { Sound, songFor } from './audio.js';
import { Live, MODE, FIRE_GOAL } from './live.js';
import { APPS, newOracle, forgetShell } from './apps.js';
import * as Keep from '../core/resume.js';
import { Voice } from './voice.js';
import { LORE, HUB, GOD, NAMES, outcomeKey, chunkAt, wordsKey } from '../core/lines.js';
import { VERSES } from '../core/data/words.js';

const params = new URLSearchParams(location.search), QUICK = params.has('quick'), TRAILER = params.has('trailer'), AUTO = QUICK || params.has('auto');
const body = document.body, STEP = 1 / T.stepHz;

// ---------------------------------------------------------------- preferences
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const prefs = { q: 'auto', classic: false, muted: false, music: .7, sfx: .8, voice: 1, subs: true, sing: true, speaker: false, shake: calm ? 0 : 1, flash: calm ? .3 : 1, motion: calm ? 0 : 1, dof: 1, assist: false, speed: 1, rumble: true, scale: 1, tour: true, look: 1, invert: false, ratings: {} };
try { Object.assign(prefs, JSON.parse(localStorage.getItem('templeos.prefs-v1') || '{}')); } catch { /* defaults */ }
const savePrefs = () => { try { localStorage.setItem('templeos.prefs-v1', JSON.stringify(prefs)); } catch { /* private mode */ } };

// ---------------------------------------------------------------- state
let R, view, input, hud, sound, voice, live, progress = { data: S.blank(), checkpoint() {}, hold() {}, start() {}, finish() {}, menu() {} };
let save = S.blank(), screen = 'loading', hub, sim = null, prog = null, app = null, appId = '', wrev = 0, busy = false, token = 0;
let vTalk = false, vCard = '', vSaid = '', vBanner = '', vUI = -1, hold = null, greeted = false, tourSaid = '', seen = new Set();
let online = false, acc = 0, last = 0, stopT = 0, slowT = 0, fire = 0, blaze = 0, runs = 0, overlay = '', fails = {}, ended = false, frameN = 0, cat = 'all';
const heard = []; let sharedAt = -1e9;
const DEEDS = ['god', 'water', 'quail', 'court', 'battle', 'clouds', 'map', 'comics'];
const DEED_NAMES = { god: 'Talk with God', water: 'Make Water', quail: 'Beg for Meat', court: 'Hold Court', battle: 'Battle', clouds: 'View Clouds', map: 'View Map', comics: 'Moses Comics' };

function setScreen(s) {
  screen = s; voice?.pause(s === 'paused'); body.dataset.screen = s; if (voice?.line) showSub(voice.line);
  show($('title'), s === 'title'); show($('pausemenu'), s === 'paused'); show($('result'), s === 'result'); show($('app'), s === 'app');
  show($('hud'), s === 'hub' || s === 'play' || s === 'paused' || s === 'result');
  if (s !== 'hub' && s !== 'play') hud?.clear();
  syncInput();
}
function syncInput() { input?.enable((screen === 'hub' || screen === 'play') && !overlay && !busy); if (hub) hub.frozen = screen !== 'hub'; }
function veil(on, t = '', s = '') { const v = $('veil'); v.classList.toggle('off', !on); body.dataset.loading = on ? '1' : '0'; if (on) { setText($('veil-t'), t); setText($('veil-s'), s); } busy = on; syncInput(); }
function toast(text, kind = '') {
  const box = $('toasts'), e = h('div', { class: 'toast ' + kind }, text); box.append(e); while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 400); }, kind === 'seal' ? 4200 : 3200);
}

// ---------------------------------------------------------------- progress
const commit = () => { progress.checkpoint(save); refresh(); };
function publish(assisted) { const p = S.points(save); if (p > 0 && !prefs.assist && prefs.speed >= 1 && !assisted) { progress.start(MODE); progress.finish(p, save); progress.hold(); } }
function refresh() {
  const n = S.seals(save); body.dataset.seals = n; body.dataset.points = S.points(save);
  setText($('seals'), `◆ ${n}/${S.N}`); setText($('record'), S.visited(save) ? S.describe(save) : '');
  setText($('play'), S.visited(save) ? 'Return to the temple' : 'Enter the temple');
  const c = KEEP && place.prog && S.visited(save) ? byId[place.prog] : null; show($('continue'), !!c); $('play').classList.toggle('main', !c); $('play').classList.toggle('big', !c);
  if (c) setText($('continue'), `Continue: ${c.title}`);
  if (hub) { hub.setSeals(n); const t = prefs.tour ? S.nextTour(save) : null; hub.goal = t ? stationFor(t[0]) : ''; }
  drawTour();
}
const stationFor = id => { const p = byId[id]; return p.cat === 'core' || p.cat === 'egypt' ? id : 'cat:' + p.cat; };
function drawTour() {
  const t = S.nextTour(save), el = $('tour'); show(el, screen === 'hub' && prefs.tour);
  if (screen !== 'hub') return;
  el.replaceChildren(h('small', null, t ? `Tour ${S.tourDone(save) + 1} of ${TOUR.length} · ${byId[t[0]].title}` : 'Tour complete'), h('span', null, t ? t[1] : `${S.seals(save)} of ${S.N} seals gathered. Explore freely.`), h('em', null, t ? 'Go ▸' : 'Programs ▸'));
}
function seal(id, st, score = 0, assisted = false) {
  const r = S.award(save, id, st, score);
  if (r.first) { toast(`◆ Seal earned: ${byId[id].title}`, 'seal'); sound.sfx('seal'); live.offer(10); addFire(10); if (S.tourDone(save) === TOUR.length && TOUR.some(t => t[0] === id)) setTimeout(() => { toast(HUB.toured, 'seal'); if (screen !== 'title') voice.say(HUB.toured, { mode: 'queue' }); }, 1500); }
  else if (r.better) { toast(`${byId[id].title} ${starStr(st)}`, 'seal'); live.offer(4); }
  commit(); if (r.first || r.better) publish(assisted); return r;
}
function visit(id) { if (S.visit(save, id)) commit(); }

// ---------------------------------------------------------------- resuming
const PLACE = 'templeos.place-v1', KEEP = !TRAILER && !AUTO;
let place = Keep.blankPlace(), keptT = 0, entered = false;
if (KEEP) try { place = Keep.validPlace(JSON.parse(localStorage.getItem(PLACE))) || place; } catch { /* start fresh */ }
const storePlace = () => { if (KEEP) try { localStorage.setItem(PLACE, JSON.stringify(place)); } catch { /* storage full or private */ } };
function forgetPlace() { place = Keep.blankPlace(); entered = false; forgetShell(); try { localStorage.removeItem(PLACE); } catch { /* private mode */ } Object.assign(hub.me, { x: 0, y: 0, z: 36, ry: Math.PI, vx: 0, vz: 0 }); hub.camYaw = hub.cam.yaw = Math.PI; fire = 0; hub.setOffering(0); }
/** Note the state of the program in progress. */
function noteRun() {
  if (!KEEP || !prog || !sim || sim === hub || ended || sim.state !== 'play') return;
  if (prog.id === 'egypt') { if (!sim.free) place.egypt = { day: sim.day, people: sim.people, score: sim.score, t: sim.t, comic: sim.comic }; return; }
  const r = sim.rec; if (!r) return;
  if (r.full || sim.pvp || sim.duo) { if (place.run?.id === prog.id) place.run = null; return; }
  if (sim.t >= T.keepRunSec) place.run = { id: prog.id, opts: sim.recOpts, log: r.log, print: Keep.print(sim), pct: Math.round(clamp(sim.progress || 0, 0, 1) * 100) };
}
function keepPlace() {
  if (!KEEP || !entered || busy) return;
  keptT = 0; noteRun(); app?.flush?.();
  const w = app?.where?.(); if (w !== undefined && appId) place.apps[appId] = String(w).slice(0, 200);
  Object.assign(place, { net: online, at: [+hub.me.x.toFixed(2), +hub.me.z.toFixed(2), +hub.camYaw.toFixed(3)], fire: blaze > 0 ? 0 : Math.min(FIRE_GOAL - 1, fire) });
  place.prog = appId || (prog && !ended && sim?.state === 'play' && !sim.pvp ? prog.id : '');
  storePlace();
}
function standAt([x, z, a]) { Object.assign(hub.me, { x, y: 0, z, ry: a, vx: 0, vz: 0 }); hub.blocked(hub.me); hub.camYaw = hub.cam.yaw = a; hub.cam.cut = (hub.cam.cut || 0) + 1; if (z < 10) seen.add('hall'); if (z < -18) seen.add('oracle'); }

// ---------------------------------------------------------------- the altar
function addFire(n) { if (live.world) return; if (blaze > 0) return; fire = Math.min(FIRE_GOAL, fire + n); if (fire >= FIRE_GOAL) { blaze = 15; onBlaze(); } hub?.setOffering(fire / FIRE_GOAL); }
function onBlaze() { sound.sfx('holy'); sound.sfx('fire'); toast(live.world ? HUB.blazeLive : HUB.blaze, 'seal'); if (screen !== 'title') voice.say(live.world ? HUB.blazeLive : HUB.blaze, { mode: screen === 'app' ? 'queue' : 'cut', stale: 5 }); if (screen === 'hub') { view.event({ k: 'white', v: .25, c: [1, .7, .3] }); for (let i = 0; i < 5; i++) setTimeout(() => view.sim === hub && view.event({ k: 'burst', x: -11 + (i - 2) * 2, y: 9 + i, z: 44, c: '#ffc060', n: 40, s: 3 }), i * 250); } }

// ---------------------------------------------------------------- voices
function hush() { voice?.stop(); vCard = vBanner = vSaid = ''; vUI = -1; hold = null; vTalk = false; }
function showSub(l) {
  const el = $('subs'), on = !!l && l.sub && prefs.subs; show(el, on); body.dataset.voice = l ? l.who : '';
  // subtitles share the lower dock in play and take their own strip inside an app
  if (on) { const home = screen === 'app' ? $('app') : screen === 'hub' || screen === 'play' || screen === 'paused' ? $('subs-slot') : body; if (el.parentNode !== home) home === body ? body.insertBefore(el, $('toasts')) : home.append(el); }
  if (on) { setText(el.firstChild, l.who === 'narr' || l.who === 'guide' ? '' : NAMES[l.who] || ''); setText(el.lastChild, caption(l.text)); }
}
const caption = t => chunkAt(t, voice.progress, innerWidth < 600 || innerHeight < 500 ? T.captionNarrow : T.captionWide);
function speakSim() {
  const c = sim.card, ck = c && !c.log ? c.say || c.text || '' : '', eg = prog.id === 'egypt';
  const fresh = vUI === -1, banner = sim.banner !== vBanner ? sim.banner : ''; vBanner = sim.banner;
  if (eg) {
    const opening = fresh || (ck && ck !== vCard && banner && sim.st < .5);
    if (banner && voice.has(banner)) {
      // what to do comes before the scripture; what just happened interrupts it
      if (opening) voice.say(banner, { mode: 'queue', stale: 6 });
      else if (/Golden Calf/.test(banner)) voice.say(banner, { gap: 20 });
      else voice.say(banner, { gap: sim.scene === 'battle' && !sim.ending ? 12 : 0 });
    }
  }
  if (ck !== vCard) {
    vCard = ck;
    if (ck && ck !== vSaid) {
      const card = c, big = !!c.big;
      if (ck === VERSES.bush[1]) voice.preloadFor(sim.said?.say || sim.said?.text);
      const cut = big || ck === VERSES.bush[1];
      if (voice.say(ck, { mode: cut ? 'cut' : 'queue', gap: ck === VERSES.calf[1] ? 120 : 0, each: () => { hold = big ? null : card; }, done: () => { if (hold === card) hold = null; } })) { vSaid = ck; if (cut) hold = null; }
    }
  }
  if (!eg && banner && voice.has(banner)) {
    const count = prog.id === 'varoom' && /^([123]|GO!)$/.test(banner);
    voice.say(banner, { mode: count ? 'cut' : fresh ? 'queue' : 'drop', gap: count ? 0 : T.barkGapSec, stale: fresh ? T.introWaitSec : T.barkStaleSec });
    if (banner === 'GO!' && count && !seen.has('varoom')) { seen.add('varoom'); voice.say(prog.blurb, { mode: 'queue', sub: true }); }
  }
  if (sim.uiRev !== vUI) {
    vUI = sim.uiRev; const u = sim.ui;
    if (u?.kind === 'comic') {
      hud.drawUI(sim);
      const lit = i => { for (const p of $('simui').querySelectorAll('[data-line]')) { const on = +p.dataset.line === i; p.classList.toggle('now', on); if (on) p.scrollIntoView({ block: 'nearest' }); } };
      voice.say(u.lines.map(([w, t]) => (w === '|' ? '' : t)), { pause: T.comicGapSec, each: lit, done: () => lit(-1) });
    } else if (u?.kind === 'dialog' && u.text) { voice.say(u.text, { mode: vTalk || sim.scene === 'camp' ? 'cut' : 'queue' }); vTalk = true; }
    else if (!u && eg && (sim.scene === 'camp' ? vTalk : sim.scene === 'comics')) { voice.stop(); vTalk = false; }
  }
}
function speakHub() {
  if (!voice.awake && voice.on) return;
  if (!greeted) { greeted = true; voice.say(S.visited(save) ? HUB.back : HUB.welcome, { sub: true, only: true }); }
  const t = prefs.tour ? S.nextTour(save) : null;
  if (t && t[0] !== tourSaid && !overlay) { tourSaid = t[0]; voice.say(t[1], { mode: 'queue', sub: true }); }
  const m = hub.me;
  if (!seen.has('hall') && m.z < 10 && Math.abs(m.x) < 9) { seen.add('hall'); voice.say(HUB.hall, { mode: 'queue', sub: true, only: true }); }
  if (!seen.has('oracle') && m.z < -18 && Math.abs(m.x) < 9) { seen.add('oracle'); voice.say([HUB.oracle, GOD.meet], { mode: 'queue', sub: true, only: true }); }
}
const PACKS_FOR = { oracle: ['oracle0'], library: ['docs0'], demos: ['demos'] };

// ---------------------------------------------------------------- moving between places
const AMB = { desert: 'wind', golden: 'wind', warm: 'wind', dusk: 'wind', snow: 'wind', snownight: 'wind', night: 'wind', sea: 'sea', space: 'space', dungeon: 'cave', indoor: 'hall', overcast: 'wind' };
const ambFor = s => (s === hub ? 'hall' : s.world.weather === 'rain' ? 'rain' : s.world.water && !s.world.water.size || s.world.water?.size > 1000 ? 'sea' : AMB[s.world.env] || 'air');

async function stage(s, title, sub, keep) {
  if (keep) { vUI = -1; vCard = vBanner = ''; } else hush();
  const my = ++token; veil(true, title, sub); hud.clear(); sound.tone(0);
  await new Promise(r => setTimeout(r, TRAILER || QUICK ? 0 : 120)); if (my !== token) return false;
  try { wrev = s.wrev; const ok = await view.load(s); if (!ok || my !== token) return false; }
  catch (e) { console.error(e); if (my === token) { veil(false); toast('That scene could not be built.'); } return false; }
  sim = s; hud.reset(s); input.setCtl(s.ctl); input.ptr.on = input.ptr.has = false; acc = 0; stopT = slowT = 0;
  view.inset = [0, 0]; view.render(0); sound.ambience(ambFor(s)); veil(false); return true;
}
function closeApp() { if (!app) return; hush(); const w = app.where?.(); if (w !== undefined && appId) place.apps[appId] = String(w).slice(0, 200); const a = app; app = null; appId = ''; a.close?.(); $('app-body').replaceChildren(); $('app-body').className = ''; delete body.dataset.app; sound.ona(0); }
function dropSim() { noteRun(); if (prog?.id === 'tictactoe') live.sit(false); prog = null; ended = false; delete body.dataset.prog; sound.tone(0); }

async function toHub(at) {
  closeApp(); closeOverlay(); const from = prog?.id; dropSim();
  if (at || from) hub.place(at || stationFor(from));
  hush(); voice.preload('hub');
  if (view.sim !== hub || busy) { if (!await stage(hub, 'The Temple', 'Solomon\'s house, rebuilt in light')) return; }
  sim = hub; view.override = null; hub.me.hide = false; setScreen('hub'); body.dataset.prog = 'hub';
  setText($('title-now'), 'The Temple'); input.setCtl(hub.ctl); sound.bg(songFor('hub', 'theme', 'core')); refresh(); keepPlace();
}
async function open(id, arg, opts = {}) {
  if (id === 'menu') return openLauncher();
  if (id === 'hub') return toHub();
  const p = byId[id]; if (!p) return;
  closeOverlay(); sound.sfx('open');
  if (p.app) return openApp(id, arg);
  closeApp(); dropSim(); hush();
  const { again, ...rest } = opts; opts = rest;
  if (again && place.run?.id === id) place.run = null;
  const kept = KEEP && !Object.keys(opts).length && place.run?.id === id ? place.run : null;
  const my = ++token; veil(true, p.title, kept ? 'Finding your place…' : p.blurb); setScreen('play'); body.dataset.prog = id; prog = p; sim = null;
  setText($('title-now'), p.title);
  let s;
  try {
    const C = await loadSim(id); if (my !== token) return;
    const shared = live.seed, seed = opts.seed ?? (shared !== null ? (shared ^ hashStr(id)) >>> 0 : QUICK ? 1 : (Math.random() * 1e9) >>> 0);
    const eg = id === 'egypt' ? (S.level(save, id) > 1 ? (opts.scene ? { free: true, done: DEEDS.filter((d, i) => S.has(save, 'egypt', i)) } : {}) : { done: DEEDS.filter((d, i) => S.has(save, 'egypt', i)), kept: again ? null : place.egypt }) : {};
    const talk = id === 'egypt' && voice.on && !QUICK ? { secs: t => (voice.on ? voice.dur(t) : 0) } : {};
    if (id === 'egypt') voice.preload('egypt', 'comics'); else voice.preload('games');
    let back = null;
    if (kept) {
      const it = Keep.replaying(C, kept, STEP); let t0 = performance.now();
      for (;;) { const r = it.next(); if (r.done) { back = r.value; break; } if (performance.now() - t0 > 30) { await new Promise(f => setTimeout(f, 0)); if (my !== token) return; t0 = performance.now(); } }
      if (!back) place.run = null;
    }
    const o = back ? kept.opts : { seed, assist: prefs.assist || !!opts.assist, skipIntro: S.level(save, id) > 0 && !opts.intro };
    s = back ? back.sim : new C({ ...talk, ...eg, ...o, quick: QUICK, ...opts });
    if (KEEP && id !== 'egypt' && !Object.keys(opts).some(k => k !== 'assist' && k !== 'seed')) { s.rec = back ? back.rec : new Keep.Recorder(); s.recOpts = { ...o }; }
    s.resumed = !!back;
    s.assisted = o.assist || prefs.assist || !!opts.assist; s.launchOpts = opts;
  } catch (e) { console.error(e); veil(false); toast('That program failed to start.'); return toHub(); }
  if (id === 'tictactoe') wireTable(s);
  hush();
  if (!await stage(s, p.title, p.blurb)) { if (prog === p && !busy) toHub(); return; }
  visit(id); if (!s.resumed) save.runs = Math.min(1e7, save.runs + 1); runs++; body.dataset.runs = runs;
  sound.bg(s.song === '' ? null : songFor(id, s.song, p.cat)); s.songNow = s.song;
  if (s.resumed) { seen.add(id); vBanner = s.banner; vCard = vSaid = s.card?.text || ''; vUI = s.uiRev; pause(); setText($('p-title'), `Welcome back to ${p.title}`); keepPlace(); return; }
  keepPlace();
  if (id !== 'egypt' && id !== 'varoom' && !seen.has(id) && !voice.has(s.banner) && !(s.card?.text && voice.has(s.card.text))) { seen.add(id); voice.say(p.blurb, { sub: true, stale: T.introWaitSec }); }
  if (live.seed !== null && [...live.peers.values()].some(q => q.g === p.i + 1)) toast('Other pilgrims are here. You share the same world.');
}
async function openApp(id, arg) {
  closeApp();
  if (prog || view.sim !== hub) { await toHub(id); if (screen !== 'hub') return; }
  else if (hub.near?.id !== id && !TRAILER) hub.place(id);
  visit(id); appId = id; body.dataset.app = id; const p = byId[id];
  setText($('app-title'), p.title); setText($('app-src'), '::/' + p.src); $('app').dataset.app = id;
  setScreen('app'); view.override = APP_CAMS[id] || null; hub.me.hide = !!view.override;
  hush(); voice.preload(...(PACKS_FOR[id] || []));
  if (id === 'oracle') { if (!seen.has('@greet')) { seen.add('@greet'); voice.say([GOD.greet, HUB.ask], { stale: T.introWaitSec }); } }
  else if (id !== 'library' && id !== 'demos' && !seen.has(id) && !arg) { seen.add(id); voice.say(p.blurb, { sub: true, stale: T.introWaitSec }); }
  app = APPS[id](ctx, $('app-body'), arg); keepPlace();
}
const cam = (pos, at, fov = 55) => ({ mode: 'fixed', pos, at, fov, k: 2.5 });
const APP_CAMS = { oracle: cam([0, 3.2, -23.5], [0, 4.2, -34], 60), shell: cam([0, 2.1, -3.6], [0, 1.75, -6], 45) };

const ctx = {
  quick: QUICK, prefs, heard, get place() { return KEEP ? place : null; }, get voice() { return voice; }, get sound() { return sound; }, get live() { return live; }, get save() { return save; }, get touch() { return input.touch; }, get classic() { return prefs.classic; },
  oracle: newOracle(), open: (id, a) => open(id, a), toast, savePrefs, setPref: (k, v) => setPref(k, v),
  has: (k, i) => S.has(save, k, i), count: k => S.count(save, k), sealed: id => S.level(save, id) > 1, seal,
  mark(k, i, goal, full) {
    if (!S.mark(save, k, i)) return false; const n = S.count(save, k);
    if (n >= goal) { const st = n >= full ? 3 : n >= (goal + full) / 2 || n >= goal * 2 ? 2 : 1; if (st > S.stars(save, k)) seal(k, st, n * 10); else { S.award(save, k, st, n * 10); commit(); } } else commit();
    return true;
  },
  setSong(s) { if (s !== save.song) { save.song = s; commit(); } },
  link(l) { if (l.startsWith('D:')) open('library', l.slice(2)); else if (l.startsWith('G:')) open(l.slice(2)); else if (l.startsWith('R:')) open('shell', l.slice(2)); },
  song(n) { sound.play(sequence([[n]], 3), { inst: 'harp' }); },
  glory() { hub.gloryK = .5; },
};

function wireTable(s) {
  if (!online) return;
  s.net = (a, i) => { if (a === 'join') { live.st.g = byId.tictactoe.i + 1; s.round0 = undefined; live.sit(true); s.waiting = true; s.side = 0; setTimeout(() => syncTable(live.table()), 300); } else if (a === 'leave') live.sit(false); else if (a === 'move') live.move(i); };
  s.tools(); if (s.pvp) s.net('join');
}
function syncTable(t) {
  if (prog?.id !== 'tictactoe' || !sim?.sync || !sim.pvp || ended) return;
  if (!t) { sim.waiting = true; return; }
  if (t.taken) { sim.say('The live table is taken. Try again soon.'); return; }
  if (!t.side) return;
  if (sim.round0 !== t.r) { if (sim.round0 !== undefined && sim.b.some(Boolean)) { if (sim.over && (sim.tally[sim.side] || sim.draws >= 3)) return; sim.reset(); } sim.round0 = t.r; }
  if (t.full && sim.waiting) sim.say(`${t.rival || 'A rival'} sits down. You play ${t.side === 1 ? 'X' : 'O'}.`);
  sim.sync(t); sim.turn = t.b.filter(Boolean).length % 2 ? 2 : 1;
}

// ---------------------------------------------------------------- results
function finish() {
  ended = true; const s = sim, p = prog, won = s.state === 'won'; sound.tone(0);
  if (p.id === 'tictactoe') live.sit(false);
  let r = {};
  if (p.id === 'egypt') { s.done.forEach(d => S.mark(save, 'egypt', DEEDS.indexOf(d))); place.egypt = null; }
  if (place.run?.id === p.id) place.run = null;
  keepPlace();
  hush(); voice.say(voice.has(s.why) ? s.why : outcomeKey(p.id, won), { sub: !voice.exact(s.why), gap: won ? 0 : T.lossGapSec });
  if (won) { fails[p.id] = 0; r = seal(p.id, s.stars, s.score, s.assisted); } else { fails[p.id] = (fails[p.id] || 0) + 1; commit(); }
  const el = $('result'); el.dataset.won = won ? '1' : '0'; el.dataset.score = s.score;
  setText($('r-kicker'), p.title); setText($('r-title'), won ? (r.first ? 'Seal earned' : 'Victory') : 'Not this time');
  $('r-stars').replaceChildren(...(won ? [1, 2, 3].map(i => h('i', { class: i <= s.stars ? 'on' : '', style: `animation-delay:${i * 180}ms` }, '★')) : []));
  setText($('r-why'), s.why || ''); setText($('r-note'), won ? (r.best ? 'New best score!' : r.better ? 'More stars than before!' : `Best ${save.b[p.i].toLocaleString('en')}`) : (s.hint || ''));
  const nx = nextAfter(p.id); $('r-next').dataset.id = nx || ''; show($('r-next'), won && !!nx); if (nx) setText($('r-next'), `Next: ${byId[nx].title}`);
  $('r-again').classList.toggle('main', !won); setText($('r-again'), won ? 'Play again' : 'Try again');
  show($('r-assist'), !won && !s.assisted && fails[p.id] >= Math.min(2, T.hintAfterFails));
  setScreen('result');
  const t0 = performance.now(), dur = QUICK ? 1 : T.countUpSec * 1000, tickN = () => { const k = clamp((performance.now() - t0) / dur, 0, 1); setText($('r-score'), Math.round(s.score * (1 - (1 - k) ** 3)).toLocaleString('en')); if (k < 1 && screen === 'result') requestAnimationFrame(tickN); }; tickN();
  if (!input.touch) (won && nx ? $('r-next') : $('r-again')).focus({ preventScroll: true });
}
function nextAfter(id) {
  const t = prefs.tour && S.nextTour(save); if (t && t[0] !== id) return t[0];
  const i = byId[id].i; for (let k = 1; k < S.N; k++) { const p = PROGRAMS[(i + k) % S.N]; if (S.level(save, p.id) < 2) return p.id; } return null;
}

// ---------------------------------------------------------------- overlays
function setOverlay(o) { overlay = o; body.dataset.overlay = o; show($('launcher'), o === 'launcher'); show($('modal'), o === 'modal'); syncInput(); if (o) sound.tone(0); }
function closeOverlay() { if (overlay) { if (overlay === 'modal' && modalVoice) { modalVoice = false; voice.stop(); voice.pause(screen === 'paused'); } setOverlay(''); if (screen === 'title') progress.menu(); } }
function openLauncher(c) {
  if (busy) return; cat = c || (overlay === 'launcher' ? cat : 'all'); $('l-find').value = ''; show($('roster'), false);
  setOverlay('launcher'); drawLauncher(); sound.sfx('click');
  if (!input.touch && !c) $('l-find').focus({ preventScroll: true });
}
function drawLauncher() {
  const q = $('l-find').value.trim().toLowerCase();
  $('l-cats').replaceChildren(...[['all', 'All'], ...CATS].map(([id, l]) => btn(l, () => { cat = id; sound.sfx('click'); drawLauncher(); }, { class: cat === id ? 'on' : '', 'data-cat': id })));
  const here = {}; for (const p of live.peers.values()) here[p.g] = (here[p.g] || 0) + 1;
  const list = PROGRAMS.filter(p => (q ? (p.id + ' ' + p.title + ' ' + p.blurb + ' ' + p.src + ' ' + p.cat).toLowerCase().includes(q) : cat === 'all' || p.cat === cat));
  if (q) { const rank = p => (p.title.toLowerCase().startsWith(q) || p.id === q ? 0 : p.title.toLowerCase().includes(q) ? 1 : 2); list.sort((a, b) => rank(a) - rank(b)); }
  const tour = S.nextTour(save)?.[0];
  $('l-grid').replaceChildren(...list.map(p => {
    const lv = S.level(save, p.id);
    return btn([h('i', { class: 'gem' + (lv > 1 ? ' lit' : lv ? ' seen' : '') }), h('b', null, p.title), h('span', null, p.blurb), h('small', null, place.run?.id === p.id ? `In progress${place.run.pct ? ` · ${place.run.pct}%` : ''}` : lv > 1 ? starStr(lv - 1) : lv ? 'Visited' : p.id === tour ? 'Next on the tour' : '::/' + p.src), here[p.i + 1] ? h('em', null, `● ${here[p.i + 1]} here`) : null],
      () => launch(p.id), { class: 'tile' + (p.id === tour ? ' tour' : ''), 'data-id': p.id, style: `--c:${CAT_COLORS[p.cat] || '#e8c060'}`, onfocus: () => info(p), onpointerenter: () => info(p) });
  }));
  if (!list.length) $('l-grid').append(h('p', { class: 'dim' }, 'No program matches.'));
  $('l-grid').scrollTop = 0;
  const eg = $('l-grid').querySelector('[data-id=egypt]'); if (eg) eg.after(egyptPicker());
  setText($('l-info'), `${S.describe(save)}. Everything is open from the start.`);
}
const info = p => setText($('l-info'), `${p.keys}${save.b[p.i] ? `  ·  Best ${save.b[p.i].toLocaleString('en')}` : ''}`);
function egyptPicker() { return h('div', { class: 'scenes' }, h('span', null, 'AfterEgypt scenes'), ...DEEDS.map((d, i) => btn((S.has(save, 'egypt', i) ? '✓ ' : '') + DEED_NAMES[d], () => launch('egypt', { scene: d === 'god' ? 'horeb' : d }), { 'data-scene': d }))); }
function launch(id, opts) { if (screen === 'title') enter(true, true); open(id, undefined, opts); }

let modalVoice = false;
const modalSay = (...t) => { modalVoice = voice.say(t); if (modalVoice) voice.pause(false); };
function modal(...kids) { $('modal-body').replaceChildren(...kids.flat().filter(Boolean)); setOverlay('modal'); $('modal-body').scrollTop = 0; }
const closeB = (l = 'Done') => btn(l, closeOverlay, { class: 'main', id: 'm-close' });

function setPref(k, v) {
  prefs[k] = v; savePrefs(); applyPrefs();
  if (k === 'q') { R.setTier(v); if (sim) { const s = sim, o = view.override; stage(s, 'Adjusting', `Graphics: ${v}`).then(ok => { if (ok) view.override = o; }); } }
  if (k === 'speaker' || k === 'classic') { const w = sound.want; sound.bg(null); sound.bg(w); }
  if (k === 'tour') refresh();
  if ((k === 'voice' || k === 'muted') && !voice.on) voice.stop();
  if (k === 'subs') { if (!voice.on && !v) voice.stop(); showSub(voice.line); }
}
function applyPrefs() {
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, dof: prefs.dof }); $('scene').dataset.dof = prefs.dof;
  R.setClassic(!!prefs.classic); body.classList.toggle('classic', !!prefs.classic); body.classList.toggle('calm', !prefs.motion);
  $('b-classic').setAttribute('aria-pressed', !!prefs.classic); document.documentElement.style.setProperty('--ui', prefs.scale); sound.apply();
}
function settings() {
  const range = (k, l, lo = 0, hi = 1, st = .05) => h('label', { class: 'opt' }, h('span', null, l), h('input', { type: 'range', id: 'o-' + k, min: lo, max: hi, step: st, value: prefs[k], oninput: e => setPref(k, +e.target.value) }));
  const check = (k, l) => h('label', { class: 'opt' }, h('span', null, l), h('input', { type: 'checkbox', id: 'o-' + k, checked: !!prefs[k], onchange: e => setPref(k, e.target.checked) }));
  const sel = h('select', { id: 'o-q', onchange: e => setPref('q', e.target.value) }, ['auto', ...Object.keys(TIERS)].map(t => h('option', { value: t, selected: prefs.q === t }, { auto: `Auto (${R.tier})`, min: 'Minimal', low: 'Low (phones)', medium: 'Medium', high: 'High', ultra: 'Ultra' }[t])));
  modal(h('h2', null, 'Settings'), h('label', { class: 'opt' }, h('span', null, 'Graphics quality'), sel), check('classic', 'Classic 16 colours, 640×480'),
    check('muted', 'Mute'), range('voice', 'Voices'), check('subs', 'Subtitles'), range('music', 'Music'), range('sfx', 'Effects'), check('speaker', 'PC speaker sound'),
    range('shake', 'Screen shake'), range('flash', 'Flashes'), range('motion', 'Camera motion'), range('dof', 'Depth of field'), range('look', 'Look sensitivity', .3, 2.5), check('invert', 'Invert look'), range('scale', 'Interface size', .8, 1.4),
    check('rumble', 'Vibration'), check('assist', 'Assist mode (gentler; scores stay off the board)'), range('speed', 'Game speed', .5, 1, .1), check('tour', 'Show the guided tour'),
    h('div', { class: 'row' }, closeB(), progress.requestReset && screen === 'title' ? btn('Reset progress', () => { closeOverlay(); progress.requestReset(); }) : null));
}
function help() {
  const rows = input.touch ? [['Move', 'Left thumb anywhere on the left side'], ['Look', 'Drag on the right side'], ['Act', 'Buttons at the lower right, or tap the prompt'], ['Jump anywhere', '☰ Programs']]
    : [['Move', 'WASD or arrow keys'], ['Act', 'Space or Enter'], ['Second / third action', 'E / Q'], ['Look', 'Drag with the mouse'], ['Sprint in the temple', 'Shift'], ['Wave', 'G'], ['All programs', 'Tab or Ctrl-M'], ['16-colour mode', 'C'], ['Oracle', 'F7 word, F6 song'], ['Pause', 'Esc or P']];
  modal(h('h2', null, 'How to play'), h('p', null, HUB.help1),
    h('p', null, HUB.help2),
    h('dl', null, rows.flatMap(([a, b]) => [h('dt', null, a), h('dd', null, b)])),
    h('p', { class: 'dim' }, 'Models built in Blender. Textures and skies from Poly Haven (CC0). Characters from Microsoft Rocketbox (MIT), animation by Quaternius (CC0) and mocap.cs.cmu.edu. Hymns, font and ideas from the public-domain TempleOS sources. Original synthetic voices made with Qwen3-TTS and VoxCPM2; hymns sung with SoulX-Singer.'), closeB('Got it'));
  modalSay(HUB.help1, HUB.help2);
}
function altar() {
  const bar = h('u'), txt = h('p'), upd = () => { const f = live.world ? live.world.fire : fire, on = live.world ? live.world.until > 0 : blaze > 0; bar.style.width = f / FIRE_GOAL * 100 + '%'; setText(txt, on ? 'The fire roars toward heaven!' : `The fire is at ${Math.round(f / FIRE_GOAL * 100)}%.`); };
  let cool = 0;
  const give = () => { const t = performance.now(); if (t - cool < 450) return; cool = t; save.gifts = Math.min(1e7, save.gifts + 1); live.offer(2); addFire(2); sound.sfx('fire', .6); if (view.sim === hub) view.event({ k: 'burst', x: -11, y: 5, z: 44, c: '#ffa040', n: 24, s: 2 }); setTimeout(upd, 150); upd(); };
  upd(); const iv = setInterval(() => (bar.isConnected && overlay ? upd() : (clearInterval(iv), commit())), 300);
  modal(h('h2', null, 'Altar of Offerings'), h('p', null, live.world ? HUB.altarLive : HUB.altarSolo),
    h('div', { class: 'firebar' }, bar), txt, h('div', { class: 'row' }, btn('Make an offering', give, { class: 'main', id: 'offer' }), btn('Leave', closeOverlay, { id: 'm-close' })));
  modalSay(live.world ? HUB.altarLive : HUB.altarSolo);
}
function station(id) {
  if (id.startsWith('cat:')) openLauncher(id.slice(4)); else if (id === 'offering') altar();
  else if (LORE[id]) { modal(h('h2', null, LORE[id][0]), h('blockquote', null, LORE[id][1]), h('cite', null, LORE[id][2]), h('div', { class: 'row' }, closeB('Amen'))); modalSay(LORE[id][1]); }
  else open(id);
}

function drawNet() {
  const n = live.peers.size, st = !online ? 'Solo' : live.status === 'live' ? `Live · ${n + 1}` : live.status === 'joining' ? 'Joining…' : 'Offline';
  setText($('net'), st); $('b-net').dataset.s = online ? live.status : 'solo'; body.dataset.peers = n;
  if (!$('roster').hidden) drawRoster();
}
function drawRoster() {
  const el = $('roster');
  if (!online || live.status !== 'live') { el.replaceChildren(h('p', null, online ? 'Not connected. You can keep playing; the temple reconnects by itself.' : 'You are walking alone.'), ...(online ? [] : [btn('Join other pilgrims', () => { online = true; live.play(); if (prog?.id === 'tictactoe' && sim && !sim.net) wireTable(sim); drawNet(); drawRoster(); }, { class: 'main' })])); return; }
  const w = live.world;
  el.replaceChildren(h('h3', null, 'Pilgrims'), h('p', { class: 'dim' }, `Shared altar fire ${Math.round((w?.fire || 0) / FIRE_GOAL * 100)}%`),
    ...(live.peers.size ? [...live.peers.values()].map(p => { const g = PROGRAMS[p.g - 1]; return h('div', { class: 'peer' }, h('i', { style: `background:${p.color}` }), h('div', null, h('b', null, p.name), h('small', null, `${g ? g.title : 'In the temple'} · ◆${p.n}${g && !g.app ? ` · ${p.pr}%` : ''}`)), (g?.id || 'hub') !== (prog?.id || 'hub') || (!g && screen === 'hub') ? btn('Join', () => { show(el, false); if (g) open(g.id, undefined, g.id === 'tictactoe' ? { pvp: true } : {}); else { const q = p.buf[p.buf.length - 1]; toHub().then(() => { if (q && screen === 'hub') { Object.assign(hub.me, { x: q.x + 1, z: q.z + 1 }); hub.blocked(hub.me); hub.cam.cut = (hub.cam.cut || 0) + 1; } }); } }) : null); }) : [h('p', null, 'No one else is here yet. Invite a friend to open this page.')]),
    h('div', { class: 'row' }, screen === 'hub' ? btn('Wave', () => { input.cmd('wave'); show(el, false); }) : null, btn('Go solo', () => { online = false; live.pause(); drawNet(); })));
}

// ---------------------------------------------------------------- flow
function enter(net, quiet) {
  online = net; if (net) live.play(); else live.pause(); progress.hold(); drawNet(); sound.sfx('confirm');
  if (!entered && place.at) { standAt(place.at); fire = place.fire; hub.setOffering(fire / FIRE_GOAL); }
  entered = true;
  if (!quiet) toHub();
}
function carryOn() { const id = place.prog; if (!byId[id]) return enter(true); enter(place.net, true); hub.place(stationFor(id)); open(id); }
function pause() {
  if (screen !== 'hub' && screen !== 'play' || busy) return;
  sim?.buf?.clear?.(); hub.j.buf = 0;
  setText($('p-title'), prog ? prog.title : 'The Temple'); setText($('p-keys'), prog ? prog.keys : S.describe(save));
  show($('restart'), !!prog); show($('leave'), !!prog); show($('roster'), false); setScreen('paused'); sound.tone(0); sound.sfx('click'); keepPlace();
  if (!input.touch) $('resume').focus({ preventScroll: true });
}
function resume() { if (screen === 'paused') { setScreen(prog ? 'play' : 'hub'); document.activeElement?.blur?.(); } }
async function toTitle() {
  keepPlace(); entered = false;
  hush();
  closeApp(); closeOverlay(); dropSim(); delete body.dataset.prog; live.pause(); online = false; drawNet(); progress.checkpoint(save);
  if (view.sim !== hub) { if (!await stage(hub, 'TempleOS', '')) return; }
  sim = hub; hub.me.hide = true; hub.goal = ''; setScreen('title'); titleCam(0); sound.bg(songFor('hub', 'theme', 'core')); progress.menu(); refresh(); hub.goal = '';
}
let titleT = 0;
function titleCam(dt) { titleT += dt * (prefs.motion ? 1 : .2); const a = Math.sin(titleT * .05) * .5 - .25; view.override = { mode: 'fixed', pos: [6 + Math.sin(a) * 14, 5 + Math.sin(titleT * .07) * 1.2, 58 + Math.cos(a) * 4], at: [innerWidth > innerHeight ? -9 : 0, innerWidth > innerHeight ? 10 : 2, 16], fov: 55, k: 3 }; }

function onKey(e) {
  if (document.querySelector('dialog[open]')) return false;
  if (e.key === 'Escape') { if (overlay) closeOverlay(); else if (!$('roster').hidden) show($('roster'), false); else if (screen === 'paused') resume(); else if (screen === 'result') toHub(); else pause(); return true; }
  if (overlay) return false;
  if (screen === 'result') { if (e.code === 'KeyR') { open(prog.id, undefined, { ...sim.launchOpts, again: true }); return true; } return false; }
  if (screen !== 'hub' && screen !== 'play') return false;
  if (e.key === 'Tab') { openLauncher(); return true; }
  if (e.code === 'KeyP') { pause(); return true; }
  if (e.code === 'KeyC') { setPref('classic', !prefs.classic); return true; }
  if (e.key === 'F1') { help(); return true; }
  if (screen === 'hub' && (e.key === 'F7' || e.key === 'F6')) { open('oracle', e.key === 'F7' ? (e.shiftKey ? 'passage' : 'word') : e.shiftKey ? 'doodle' : 'song'); return true; }
  return hud.hotkey(e.key);
}
addEventListener('keydown', e => {
  if (!input || TRAILER || document.querySelector('dialog[open]')) return;
  if (e.ctrlKey && e.code === 'KeyM' && screen !== 'title' && screen !== 'loading') { e.preventDefault(); overlay === 'launcher' ? closeOverlay() : openLauncher(); return; }
  if (overlay) { if (e.key === 'Escape' && typing(e)) { e.preventDefault(); closeOverlay(); } return; }
  if (screen === 'app' && app) {
    if (app.key?.(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); toHub(); }
  }
}, true);

// ---------------------------------------------------------------- loop
function handle(e) {
  switch (e.k) {
    case 'sfx': sound.sfx(e.n, e.v); if (e.n === 'hurt' && prefs.rumble && input.touch) navigator.vibrate?.(30); return;
    case 'stop': stopT = Math.max(stopT, e.v); return;
    case 'pts': if (e.v) hud.float(e.x, e.y, e.z, (e.v > 0 ? '+' : '') + e.v, e.v < 0 ? 'neg' : ''); return;
    case 'note': sound.note(e.ona, e.d || .25, 'bell'); return;
    case 'open': station(e.id); return;
    case 'wave': return;
    case 'talk': if (!voice.queue.length) voice.say(e.text, { mode: 'queue', sub: true, only: true, gap: T.elderGapSec, stale: 2.5 }); return;
    case 'bank': if (prog) seal(prog.id, 1, sim.score, sim.assisted); return;
    case 'deed': if (S.mark(save, 'egypt', DEEDS.indexOf(e.id))) commit(); return;
    case 'win': case 'lose': if (!QUICK && prefs.motion) slowT = T.slowMoSec; break;
  }
  view.event(e);
}
function stepSim(dt) {
  if (stopT > 0) { stopT -= dt; return; }
  let k = 1; if (slowT > 0) { slowT -= dt; k = T.slowMoScale; }
  acc += dt * k * (QUICK && prog ? 3 : prog && !sim.pvp ? clamp(+prefs.speed || 1, .5, 1) : 1); let n = 0; const max = T.maxCatchUpSteps * (QUICK ? 4 : 1);
  while (acc >= STEP && n < max) {
    acc -= STEP; n++;
    let I;
    if (screen === 'hub' || screen === 'play') {
      if (overlay) I = blankInput();
      else if (AUTO && prog) { I = sim.bot(); const u = input.read(STEP, null); if (u.cmd) I.cmd = u.cmd; }
      else { I = input.read(STEP, view); I.lx *= prefs.look; I.ly *= prefs.look * (prefs.invert ? -1 : 1); if (I.tap && screen === 'hub') I.pa = !!hub.near; }
    } else I = blankInput();
    const s = sim; if (s.rec && s.state === 'play') s.rec.add(I); s.tick(STEP, I);
    if (s.events.length) { const ev = s.events.splice(0); for (const e of ev) handle(e); }
    if (s !== sim || busy || s.wrev !== wrev) break;
  }
  if (n >= max) acc = 0;
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000, dt = Math.min(.1, Math.max(0, raw)); last = now; frameN++;
  if (busy) { $('veil-bar').style.width = (loading.asked ? loading.got / loading.asked * 100 : 10) + '%'; }
  if (app) { app.frame?.(dt); if (KEEP && app?.where && frameN % 15 === 0 && String(app.where()).slice(0, 200) !== place.apps[appId]) keepPlace(); }
  if (voice.line?.sub && frameN % 10 === 0 && !$('subs').hidden) setText($('subs').lastChild, caption(voice.line.text));
  if (appId === 'oracle' && voice.line?.who === 'god') hub.gloryK = Math.max(hub.gloryK || 0, voice.level() * .35);
  if (entered && (keptT += raw) > T.autosaveSec && screen !== 'paused') keepPlace();
  if (!sim || busy || view.sim !== sim) return;
  if (blaze > 0 && (blaze -= dt) <= 0) { fire = 0; hub.setOffering(0); }
  const running = screen !== 'paused' && !(overlay && screen === 'play');
  if (running) stepSim(dt);
  if (!sim || busy) return;
  if (sim.wrev !== wrev) { const s = sim; stage(s, prog?.title || '', '', s.scene === 'horeb').then(ok => { if (ok && s.song !== s.songNow) { s.songNow = s.song; sound.bg(songFor(prog.id, s.song, prog.cat)); } }); return; }
  if (screen === 'title') titleCam(dt);
  const g = prog ? prog.i + 1 : appId ? byId[appId].i + 1 : 0;
  if (online) live.update(dt, g, sim.pose(), sim === hub ? (hub.wave > 0 ? 1 : 0) | (hub.j.ground ? 0 : 2) : 0, S.seals(save), sim.progress || 0);
  const look = sim === hub ? hub.peer : prog?.id === 'egypt' ? (sim.scene === 'camp' || sim.scene === 'quail' || sim.scene === 'horeb' ? EGYPT_PEER : null) : sim.peer;
  const peers = screen === 'title' ? [] : live.figures(g, look, dt);
  if (screen === 'hub' || screen === 'play') {
    input.setCtl(sim.ui?.kind === 'menu' ? NO_CTL : sim.ctl);
    const kind = sim.ui?.kind, wide = innerWidth > 760; view.inset = kind === 'panel' || kind === 'quiz' || kind === 'menu' || kind === 'comic' ? (wide ? [innerHeight <= 480 ? .42 : .38, 0] : [0, .45]) : kind === 'dialog' ? [0, .2] : [0, 0];
    if (sim === hub) speakHub(); else if (prog) speakSim();
    if (!voice.busy) hold = null;
    if (sim.perform && prog) sim.perform(voice.line?.who || '', voice.now, voice.level(), dt);
    hud.update(sim, view, dt, peers, { hub: sim === hub, nudge: T.hintAfterSec, hold: hold && (hold.say || hold.text) === voice.now ? { ...hold, text: caption(hold.text), full: hold.text } : hold, sub: !$('subs').hidden });
    sound.tone(sim.state === 'play' ? sim.tone || 0 : 0, 'drone', sim.tone > 500 ? .015 : .05);
    if (prog && prefs.speed < 1 && !sim.pvp) sim.assisted = true;
    if (prog && sim.state !== 'play' && !ended && sim.endT > (QUICK ? .2 : T.endDelaySec)) finish();
  }
  // behind a full panel the world can idle at a lower rate
  if (screen === 'app' && appId !== 'oracle' && frameN % 4) return;
  if ((screen === 'paused' || overlay === 'launcher') && frameN % 3) return;
  if (QUICK && frameN % 8) return; // test runs draw sparingly
  R.adapt(raw); view.render(screen === 'paused' ? 0 : dt, peers);
}
const EGYPT_PEER = { p: 'pilgrim2' }, NO_CTL = {};

// ---------------------------------------------------------------- boot
function wire() {
  const on = (id, f) => $(id).addEventListener('click', e => { e.currentTarget.blur(); f(e); });
  on('continue', carryOn); on('play', () => enter(true)); on('solo', () => enter(false)); on('browse', () => openLauncher());
  on('settings', settings); on('settings2', settings); on('help', help); on('help2', help);
  on('b-menu', () => openLauncher()); on('p-menu', () => openLauncher()); on('app-menu', () => openLauncher()); on('r-menu', () => openLauncher());
  on('b-pause', pause); on('resume', resume); on('restart', () => open(prog.id, undefined, { ...sim.launchOpts, again: true })); on('leave', () => toHub()); on('quit', toTitle); on('app-close', () => toHub());
  on('b-classic', () => { setPref('classic', !prefs.classic); sound.sfx('click'); });
  on('b-net', () => { const r = $('roster'); show(r, r.hidden); if (!r.hidden) drawRoster(); });
  on('tour', () => { const t = S.nextTour(save); t ? open(t[0]) : openLauncher(); });
  on('r-next', e => open(e.currentTarget.dataset.id)); on('r-again', () => open(prog.id, undefined, { ...sim.launchOpts, again: true })); on('r-assist', () => open(prog.id, undefined, { ...sim.launchOpts, assist: true, again: true })); on('r-home', () => toHub());
  on('l-close', closeOverlay);
  $('l-find').addEventListener('input', drawLauncher);
  $('l-find').addEventListener('keydown', e => { if (e.key === 'Enter') $('l-grid').querySelector('.tile')?.click(); });
  for (const id of ['launcher', 'modal']) $(id).addEventListener('click', e => { if (e.target.id === id) closeOverlay(); });
  $('surface').addEventListener('pointerdown', () => show($('roster'), false));
  addEventListener('resize', () => R.resize());
}

async function boot() {
  const tick = setInterval(() => { $('veil-bar').style.width = (loading.asked ? loading.got / loading.asked * 100 : 5) + '%'; }, 100);
  try { R = new Renderer($('scene'), TIERS[params.get('q')] ? params.get('q') : prefs.q); }
  catch (e) { console.error(e); clearInterval(tick); body.dataset.screen = 'error'; setText($('veil-s'), 'This game needs WebGL 2. Try another browser or turn on hardware acceleration.'); return; }
  view = new View(R); sound = new Sound(prefs); voice = new Voice(sound, prefs, { show: showSub });
  input = new Input($('surface'), $('controls'), { key: onKey }); hud = new Hud(input);
  live = new Live({
    status: drawNet, change: drawNet,
    words(who, ws) { const w = ws.map(wordAt); heard.push([who, w]); if (heard.length > 8) heard.shift(); const now = performance.now() / 1000; if ((app?.hear || screen === 'hub') && now - sharedAt > T.sharedWordGapSec && voice.say(wordsKey([...new Set(w)]), { mode: 'drop', stale: 3 })) sharedAt = now; if (app?.hear) app.hear(who, w); else if (screen === 'hub') toast(`${who} asked the oracle: “${[...new Set(w)].join(' ')}”`); },
    blaze: onBlaze, fire: k => hub?.setOffering(k), table: syncTable,
    sealed: (p, g) => g && toast(`${p.name} earned the ${g.title} seal`), waved: p => { if (screen === 'hub' && p.g === 0) toast(`${p.name} waves at you`); },
  });
  hub = new Hub({ seed: 7 });
  if (TRAILER) { clearInterval(tick); voice.off = true; prefs.classic = false; Object.assign(view.opts, { shake: .6, flash: .6, motion: 1 }); const { trailer } = await import('./trailer.js'); return trailer({ R, view, hud, input, hub, ctx, voice, showSub, stage: async s => { await view.load(s); sim = s; wrev = s.wrev; hud.reset(s); }, setScreen, veil, openApp: (id, arg) => { closeApp(); appId = id; $('app').dataset.app = id; setText($('app-title'), byId[id].title); setText($('app-src'), '::/' + byId[id].src); setScreen('app'); app = APPS[id](ctx, $('app-body'), arg); return app; }, closeApp, get app() { return app; }, setSave: d => { save = d; refresh(); } }); }
  applyPrefs(); wire();
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); veil(true, 'TempleOS', 'The graphics context was lost. Reload the page to continue.'); });
  let life;
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('templeos', { initial: S.blank(), valid: S.validSave, legacy: () => null, describe: S.describe }); life = mod.lifecycle; } catch { /* memory only */ }
  save = S.clone(progress.data);
  try { await view.load(hub); } catch (e) { console.error(e); clearInterval(tick); body.dataset.screen = 'error'; setText($('veil-s'), 'The temple could not be loaded. Check your connection and reload.'); return; }
  clearInterval(tick); sim = hub; wrev = hub.wrev; hud.reset(hub); hub.me.hide = true;
  setScreen('title'); titleCam(0); view.render(0); veil(false); refresh(); hub.goal = ''; drawNet();
  sound.ambience('hall'); sound.bg(songFor('hub', 'theme', 'core'));
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host'), $('host2')], boards: { [MODE]: 'Temple points' }, describe: S.describe, apply: (d, reset) => { save = S.clone(d); if (reset) forgetPlace(); refresh(); if (screen === 'title') hub.goal = ''; }, ready: c => live.setClient(c) });
  const away = () => keepPlace(); addEventListener('pagehide', away); document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
  life?.(() => { if (screen === 'play') pause(); live.leave(); progress.checkpoint(save); }, () => { last = performance.now(); if (online) live.play(); });
  if (params.has('debug') || QUICK) window.TOS = { get sim() { return sim; }, get screen() { return screen; }, get save() { return save; }, get app() { return app; }, hub, view, R, input, live, prefs, open, toHub, seal, T, LOOK, sound, voice, get place() { return place; } };
  const go = params.get('go'); if (go && byId[go]) { enter(!params.has('solo'), true); open(go); }
}
boot();
