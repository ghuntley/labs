// Hard Graft. Ties the shift, the view, the sound, the paperwork and the crew together.
import { T, F, PACE, quickPace, clamp } from './tuning.js';
import { Shift } from './sim.js';
import { Crew } from './crew.js';
import { Bot } from './bot.js';
import * as M from './mine.js';
import { records, RANKS, rankOf, fresh, validSave } from './career.js';
import { connect, EV } from './live.js';
import { Input, defaultKeys, BINDS } from './input.js';
import { Sound } from './audio/sound.js';
import { Hud, callFor } from './ui/hud.js';
import { line } from './lines.js';
import { PackUI } from './ui/packui.js';
import { Menu, Sheet, OPTIONS, QUALITIES } from './ui/menu.js';
import { $, el, text, show, data } from './ui/dom.js';
import { createProgress, lifecycle, read, storage } from '../../progress.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.get('trailer') === '1';
const QUICK = params.get('pace') === 'quick';
const PILOT = QUICK && params.get('pilot') === '1'; // legs walk themselves; every job is still done by hand
const PRACTICE = TRAILER || QUICK;
if (QUICK) quickPace();

// ------------------------------------------------------------ settings
const PREFS = 'coal-mine.prefs-v1';
const coarse = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const settings = {
  sound: true, volume: 0.9, music: 0.6, captions: false, remarks: true,
  quality: 'auto', bright: 1, scale: 1,
  shake: reduced ? 0 : 0.8, flash: reduced ? 0.2 : 1, bob: reduced ? 0 : 0.8, haptics: !reduced,
  sens: 1, invert: false, mouseLock: !QUICK, autoCam: true,
  hints: true, autoSwing: false, autoHold: false, steady: false,
  crew: true, mates: true, keys: defaultKeys(),
};
if (!TRAILER) {
  const saved = read(PREFS);
  if (saved && typeof saved === 'object') {
    for (const [, opts] of OPTIONS) for (const [k, , , kind] of opts) {
      const v = saved[k];
      if (kind === 'quality') { if (QUALITIES.some((q) => q[0] === v)) settings[k] = v; }
      else if (Array.isArray(kind)) { if (Number.isFinite(v)) settings[k] = clamp(v, kind[0], kind[1]); }
      else if (typeof v === 'boolean') settings[k] = v;
    }
    for (const k in BINDS) if (typeof saved.keys?.[k] === 'string' && /^[A-Za-z0-9]{1,24}$/.test(saved.keys[k])) settings.keys[k] = saved.keys[k];
  }
}
if (params.get('solo') === '1') settings.crew = false;
const keepPrefs = () => { if (!PRACTICE) storage.set(PREFS, JSON.stringify(settings)); };

// ------------------------------------------------------------ state
const progress = PRACTICE ? null : createProgress('coal-mine', records);
let career = { ...(progress ? progress.data : fresh()) };
let view = null, game = null, crew = null, pilot = null, live = null;
let screen = 'loading'; // loading | title | play | summary
let paused = false, net = 'off', quality = 'medium', autoQuality = 'medium';
let last = 0, acc = 0, saveT = 0, pausedFor = 0, intro = 0;
let attract = null;
const body = document.body;

const sound = new Sound(settings, (s, at) => { if (screen === 'play') hud.heard(s, at); });
const click = () => sound.play('click', { vol: 0.4, wet: 0 });
const device = () => input.device;
const hud = new Hud(settings, { device, camYaw: () => view.yaw, locked: () => input.locked, netLabel });
const packui = new PackUI({ device, sound: (n, v = 0.6) => { sound.play(n, { vol: v, wet: 0.03 }); if (TRAILER) log.push({ t: 'ui', n }); }, close: () => { game.closePack(); relock(); } });
const sheet = new Sheet({ close: closeSheet, again: () => { sheet.close(); start(); }, title: toTitle });
const menu = new Menu({
  settings, device, click, netLabel, changed, close: resume, clockoff: () => { resume(true); clockoff(); },
  game: () => (screen === 'play' ? game : null), goal: () => hud.goal?.msg, quality: () => autoQuality[0].toUpperCase() + autoQuality.slice(1),
});
const resultsAnchor = el('span'), resultsHost = el('div.results-host', resultsAnchor);
const log = [];

function netLabel() {
  if (!game) return '';
  if (live && live.shared) return `Live crew · ${live.count}`;
  const n = game.mates.length;
  if (net === 'live') return 'Live · awaiting crew';
  if (net === 'joining') return 'Finding crew…';
  if (net === 'retry') return 'Reconnecting…';
  return n ? 'Solo · Company crew' : 'Solo';
}

// ------------------------------------------------------------ events
const BUZZ = { hit: 12, break: 60, fall: 80, lurch: 15, split: 30, stow: 8 };
function fx(type, d, g) {
  if (g !== game) return;
  if (TRAILER) log.push({ t: type, d: { ...d } });
  view.onFx(type, d, g);
  if (!TRAILER) sound.fx(type, d, g);
  hud.fx(type, d, g);
  if (settings.haptics && BUZZ[type] && device() === 'touch' && !TRAILER) navigator.vibrate?.(BUZZ[type]);
  switch (type) {
    case 'pack':
      input.clear(); input.unlock(); packui.show(g); syncMode();
      if (settings.remarks && g.save.loads === 0 && g.loose.length && !hud.taught.pack) { hud.taught.pack = true; packui.say(`“${line('firstPack')}”`); packui.msgT = 6; }
      break;
    case 'packed': packui.hide(); input.clear(); syncMode(); break;
    case 'shop': hud.taught.shop = true; openSheet(() => sheet.shop(g)); break;
    case 'board': openSheet(() => sheet.board(g)); break;
    case 'clockoff': clockoff(); break;
    case 'squareup':
      // With a free cursor the reticle starts on the cleat and stays there until the mouse really moves.
      aimSlack = 40;
      break;
    case 'hit': live?.emit(EV.swing, d.slot); break;
    case 'signal': {
      const i = hud.calls++ % 6;
      if (view.me) view.me.st.wave = 1.6;
      hud.toast(`“${callFor(i)}”`, '', 1.6);
      live?.emit(EV.wave, i);
      const m = g.mates.find((o) => o.ai && Math.hypot(o.x - g.p.x, o.z - g.p.z) < 12);
      if (m) setTimeout(() => { if (game === g) { hud.bubble(m.id, callFor(i + 2)); const a = view.mates.get(m.id); if (a) a.st.wave = 1.4; } }, 700);
      break;
    }
    case 'helpup': {
      const m = crew.helpUp(d.id);
      if (m) { g.earn(5); hud.toast(`+5 scrip · ${m.name} owes you one`, 'good'); hud.bubble(m.id, 'Much obliged.'); }
      else { live?.emit(EV.helpup, d.id); g.earn(5); hud.toast('+5 scrip for a good turn', 'good'); }
      break;
    }
    case 'fall': live?.emit(EV.sigh, 0); break;
    case 'paid': case 'bought': persist(); break;
  }
}
function persist() {
  if (!game || !progress) return;
  game.dirty = false; saveT = 0;
  if (validSave(game.save)) { career = { ...game.save }; progress.checkpoint({ ...game.save }); }
}

// ------------------------------------------------------------ flow
function setScreen(s) {
  screen = s;
  data(body, 'screen', paused ? 'paused' : s);
  show($('title'), s === 'title' || s === 'loading');
  show($('hud'), s === 'play');
  show($('pause'), s === 'play');
  syncMode(); showNet();
}
function syncMode() { const m = screen === 'play' && game ? game.mode : ''; data(body, 'mode', m); hud.root.classList.toggle('over', m === 'pack'); }
function showCareer() {
  const has = career.kg > 0 || career.loads > 0;
  text($('career'), has ? `${RANKS[rankOf(career.kg)].name} · ${career.kg} kg carried · ${career.scrip} scrip` : '');
  if (view) text($('play-label'), has ? 'Back down the pit' : 'Clock on');
}
function applyAssist() { if (game) Object.assign(game.assist, { autoSwing: settings.autoSwing, autoHold: settings.autoHold, steady: settings.steady }); }

function newShift(opts = {}) {
  const seed = opts.seed ?? (QUICK ? 3 : (Math.random() * 2 ** 31) | 0);
  game = new Shift({ save: opts.save || career, seed, fx });
  crew = new Crew(game, seed + 4);
  applyAssist();
  pilot = PILOT ? new Bot(game, { kg: 5, stow: 0 }) : null;
  if (PILOT) { game.assist.steady = true; game.pilot = pilot; }
  view.override = null; view.hideHero = false; view.menuBlur = false;
  view.reset(game);
  hud.reset(game);
  return game;
}
function start() {
  if (!view || screen === 'play') return;
  click();
  attract = null;
  newShift();
  setScreen('play');
  document.activeElement?.blur?.();
  input.clear();
  progress?.start('load-v1');
  intro = 1; acc = 0;
  sound.play('clank', { vol: 0.5, wet: 0.5 }); sound.play('chain', { vol: 0.35, wet: 0.5 });
  hud.banner('Blackhollow Colliery No. 4', 'Pit Bottom', `${RANKS[game.rank].name} · ${game.save.kg ? game.save.kg + ' kg to your name' : 'first shift'}`);
  hud.remark(game.save.loads ? 'again' : 'start', { gap: 0, now: true });
  tick(0, {});
  if (settings.crew) live?.play();
  relock();
}
function relock() { if (screen === 'play' && !paused && !TRAILER && device() === 'keys' && !coarse) input.lock(); }

function endShift() {
  if (!game) return;
  if (game.docket) game.settle();
  live?.leave();
  persist();
  progress?.finish(game.stats.best > 0 ? Math.min(4000, game.stats.best) : null);
  progress?.menu();
}
function clockoff() {
  if (screen !== 'play') return;
  input.clear(); input.unlock(); packui.hide();
  endShift();
  sound.play('bellS', { vol: 0.3, vary: 0, wet: 0.5 }); sound.play('chain', { vol: 0.4, delay: 0.4 });
  setScreen('summary');
  view.menuBlur = true;
  sheet.summary(game, resultsHost);
}
function toTitle() {
  sheet.close(); packui.hide();
  game = null; crew = null; pilot = null;
  if (progress) career = { ...progress.data };
  setScreen('title');
  showCareer();
  makeAttract();
}

function pause(tab) {
  if (paused || !view) return;
  paused = true; pausedFor = 0;
  input.clear(); input.unlock();
  if (game) { game.clearInput(); persist(); }
  if (live && !live.shared) live.leave();
  sound.pause(true); sound.play('paper', { vol: 0.4, wet: 0 });
  data(body, 'screen', 'paused');
  menu.openAt(tab);
}
function resume(silent) {
  if (!paused) return;
  paused = false;
  menu.close();
  sound.pause(false);
  if (silent !== true) click();
  setScreen(screen);
  input.clear(); last = 0; acc = 0;
  document.activeElement?.blur?.();
  if (screen === 'play') { if (settings.crew) live?.play(); if (silent !== true) relock(); }
}
function openSheet(fill) { input.clear(); input.unlock(); view.menuBlur = true; fill(); syncMode(); }
function closeSheet() {
  if (!sheet.open || screen !== 'play') return;
  sheet.close(); view.menuBlur = false; game.closeMenu(); syncMode(); click();
  document.activeElement?.blur?.();
  relock();
}

function changed(k) {
  keepPrefs();
  if (k === 'sound' || k === 'volume' || k === 'music') { sound.apply(); syncMute(); }
  if (k === 'scale') applyScale();
  if (k === 'autoSwing' || k === 'autoHold' || k === 'steady') applyAssist();
  if (k === 'crew') { if (!settings.crew) live?.leave(); showNet(); }
  if (k === 'mouseLock') { input.lockFailed = false; input.fails = 0; }
  if (k === 'quality') {
    const want = settings.quality === 'auto' ? autoQuality : settings.quality;
    if (want !== quality) {
      if (screen === 'title') location.reload();
      else hud.toast('New graphics quality applies next time you load the game.');
    }
  }
}
function applyScale() { document.documentElement.style.setProperty('--us', settings.scale); }
function syncMute() { const b = $('mute'); b.setAttribute('aria-pressed', String(settings.sound)); b.setAttribute('aria-label', settings.sound ? 'Mute sound' : 'Unmute sound'); }
function toggleMute() { settings.sound = !settings.sound; changed('sound'); }

// ------------------------------------------------------------ input
let aimSlack = 0;
const playing = () => screen === 'play' && !paused && !sheet.open && game && game.mode !== 'pack';
const input = new Input(settings, {
  playing, mode: () => game?.mode,
  press: (a) => { if (playing()) { game.press(a); syncMode(); } },
  look: (dx, dy) => view.look(dx, dy),
  aimBy: (du, dv) => { if (game?.hew) { game.aimBy(du, dv); game.hew.manual = true; } },
  aimAt: (x, y, hard) => {
    if (!game?.hew) return;
    const h = game.hew;
    if (!hard) {
      // ignore the drift of a resting hand, and never chase a moving camera
      const moved = lastAim ? Math.hypot(x - lastAim[0], y - lastAim[1]) : 0; lastAim = [x, y];
      if (aimSlack > 0) { aimSlack -= moved; return; }
      if (h.phase === 'hang' || h.phase === 'lodged' || h.phase === 'down') return;
    }
    const at = view.pickFace(game, x, y);
    if (!at) return;
    if (hard && device() === 'touch') {
      // a tap near a lump means that lump
      const s = game.slotUnder(at.u, at.v, 0.45);
      if (s < 0) return;
      if (h.phase === 'ready') { game.target(s); const c = game.cleat(s); if (Math.hypot(c.u - at.u, c.v - at.v) > 0.35 && game.slotUnder(at.u, at.v, 0) === s) game.aimAt(at.u, at.v); }
      return;
    }
    if (hard && game.slotUnder(at.u, at.v, 0.12) < 0 && aimSlack > 0) return;
    aimSlack = 0;
    game.aimAt(at.u, at.v); h.manual = true;
    if (hard) { h.u = h.aimU; h.v = h.aimV; }
  },
  lostLock: () => { if (playing()) pause(); },
  device: (d) => { body.classList.toggle('touch', d === 'touch'); hud.sig = {}; },
  key: (e, code) => {
    if (document.querySelector('dialog[open]') && !menu.open) return false;
    if (menu.open) { if ((code === 'KeyP') && !e.repeat) { resume(); return true; } return false; }
    if (screen === 'title') { if ((code === 'Enter' || code === 'NumpadEnter') && !e.composedPath().some((n) => n.matches?.('button, a'))) { start(); return true; } return false; }
    if (screen === 'summary') return false;
    if (screen !== 'play') return false;
    if (sheet.open) {
      if (e.repeat) return code !== 'Tab';
      if (code === 'Escape' || code === settings.keys.use || code === 'Backspace') { closeSheet(); return true; }
      return false;
    }
    if (game.mode === 'pack') {
      if (e.repeat && (code === 'Tab' || code === 'Escape' || code === 'KeyI')) return true;
      return packui.key(code, e);
    }
    if (code === 'Escape' || (code === 'KeyP' && !input.actionFor(code))) { if (!e.repeat) pause(); return true; }
    if (code === 'KeyM' && !input.actionFor(code)) { if (!e.repeat) toggleMute(); return true; }
    return false;
  },
  pad: (a, i) => {
    if (menu.open || sheet.open) {
      const root = menu.open ? menu.dlg : sheet.el;
      if (i === 0) document.activeElement?.click?.();
      else if (i === 1 || i === 9) menu.open ? resume() : closeSheet();
      else if (i >= 12) navFocus(root, i === 12 || i === 14 ? -1 : 1);
      return true;
    }
    if (screen === 'title') { if (i === 0 || i === 9) start(); return true; }
    if (screen !== 'play') return true;
    if (game.mode === 'pack') {
      packui.kb = true;
      const m = { 0: 'Enter', 1: 'Escape', 2: 'KeyR', 3: 'KeyF', 4: 'KeyQ', 5: 'KeyE', 6: 'KeyZ', 7: 'KeyG', 8: 'KeyX', 9: 'Tab', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' }[i];
      if (m) packui.key(m);
      return true;
    }
    if (a === 'pause') { pause(); return true; }
    return false;
  },
  padNav: ([x, y], gp, dt) => {
    const dir = Math.abs(x) > Math.abs(y) ? [Math.sign(x), 0] : [0, -Math.sign(y)];
    if (Math.hypot(x, y) < 0.5) { navT = 0; navHeld = false; return; }
    if ((navT -= dt) > 0) return;
    navT = (navHeld ? T.repeatEveryMs * 1.6 : T.repeatDelayMs * 1.4) / 1000; navHeld = true;
    if (game?.mode === 'pack' && !paused) { packui.kb = true; packui.nudge(dir[0], dir[1]); }
    else if (menu.open || sheet.open) navFocus(menu.open ? menu.dlg : sheet.el, dir[0] + dir[1] > 0 ? 1 : -1);
  },
});
let lastAim = null, navT = 0, navHeld = false;
function navFocus(root, d) {
  const all = [...root.querySelectorAll('button:not(:disabled), input, select')].filter((e) => e.getClientRects().length);
  if (!all.length) return;
  const i = all.indexOf(document.activeElement);
  all[(i + d + all.length) % all.length].focus();
}
if (coarse && !TRAILER) { input.device = 'touch'; body.classList.add('touch'); }

$('play').onclick = start;
$('open-settings').onclick = () => pause('settings');
$('open-help').onclick = () => pause('help');
$('pause').onclick = () => pause();
$('mute').onclick = (e) => { toggleMute(); if (e.detail) e.currentTarget.blur(); };

// ------------------------------------------------------------ the loop
const IDLE = { mx: 0, mz: 0 };
function pilotInput(inp) {
  // Walk for the tester; stop wherever there is a job to do by hand.
  if (pilot.phase === 'mine' && game.load.kg >= pilot.kg) pilot.phase = 'home';
  if (game.mode === 'hew') { if (game.hew.slot >= 0 && game.hew.phase === 'ready') { const c = game.cleat(game.hew.slot); game.aimAt(c.u, c.v); } return inp; }
  if (game.mode !== 'walk' || game.dropped) return inp;
  const f = game.focus;
  const out = { ...inp };
  if (pilot.phase === 'home' && !game.load.count && !game.docket) { pilot.phase = 'done'; }
  if (pilot.phase === 'done') return inp;
  const saved = pilot.tap; pilot.tap = () => {};
  const b = pilot.think(T.stepSec); pilot.tap = saved;
  if (f && (pilot.phase === 'mine' ? (f.kind === 'face' || f.kind === 'lump') && !f.blocked : f.kind === 'scale' && game.load.count)) return inp;
  Object.assign(out, { mx: b.mx, mz: b.mz, camYaw: 0, braceL: b.braceL, braceR: b.braceR });
  return out;
}
function mates(dt) {
  if (live && live.shared) { crew.list = []; game.mates = live.list(); return; }
  crew.fill(settings.mates && !PILOT ? (game.mateCount ?? 3) : 0);
  crew.update(dt);
  if (game.extraMates) { for (const m of game.extraMates) m.tick(dt); game.mates = [...crew.list, ...game.extraMates]; } else game.mates = crew.list;
}
function step(inp) {
  mates(T.stepSec);
  game.step(PILOT ? pilotInput(inp) : inp, T.stepSec);
}
function tick(dt, inp, drawn) {
  syncMode();
  if (intro > 0) intro = Math.max(0, intro - dt * 1.2);
  view.fade = 1 - intro * intro;
  if (!drawn) view.frame(game, dt, inp);
  hud.update(game, view, dt);
  packui.draw(dt);
}

// The title looks in on somebody else's shift.
const SCENES = [
  { face: 0, cam: [1.3, 1.45, 3.3], look: [-0.5, 1.15, 0.5] },
  { face: 2, cam: [1.3, 1.4, 3.3], look: [-0.5, 1.15, 0.5] },
];
function makeAttract() {
  const sc = SCENES[Math.floor(Math.random() * SCENES.length)], f = M.FACES[sc.face];
  const g = new Shift({ save: { ...fresh(), kg: 400, pick: 1, lamp: 1 }, seed: 11, fx: (t, d, gg) => view.onFx(t, d, gg) });
  g.p.x = f.x + f.nx * 1.3; g.p.z = f.z + f.nz * 1.3; g.p.y = f.y; g.p.yaw = Math.atan2(f.nx, f.nz);
  g.enterFace(sc.face); g.target(sc.face * 3 + 1);
  const bot = new Bot(g, { face: sc.face, skill: 0.8 });
  const V = view.camPos.constructor;
  const at = ([u, v, o]) => new V(f.x + f.rx * u + f.nx * o, f.y + v, f.z + f.rz * u + f.nz * o);
  attract = { g, bot, sc, at, t: 0, f };
  view.reset(g); view.menuBlur = false; view.fade = 1; view.hideHero = false;
  view.override = { pos: at(sc.cam), look: at(sc.look), fov: 50, shake: 0 };
}
function attractFrame(dt) {
  const A = attract, g = A.g;
  A.t += dt;
  A.acc = (A.acc || 0) + dt;
  while (A.acc >= T.stepSec) {
    A.acc -= T.stepSec;
    if (g.mode !== 'hew') { g.enterFace(A.sc.face); }
    // an endless seam: the demonstration never quite finishes
    for (let i = 0; i < 3; i++) { const sl = g.world.slots[A.sc.face * 3 + i]; if (sl[1] < 60) sl[1] = 150; }
    g.p.wind = 100;
    const inp = A.bot.think(T.stepSec);
    g.step(inp, T.stepSec);
  }
  const [u, v, o] = A.sc.cam, portrait = view.w < view.h;
  view.override.pos = A.at([u * (portrait ? 0.6 : 1) + Math.sin(A.t * 0.12) * 0.2, v + Math.sin(A.t * 0.17) * 0.06, o + (portrait ? 0.6 : 0)]);
  const [lu, lv, lo] = A.sc.look;
  view.override.look = A.at(portrait ? [lu - 0.15, lv - 0.9, lo] : [lu - 1.25, lv, lo]);
  view.override.fov = portrait ? 66 : 50;
  view.frame(g, dt, IDLE);
}

// Keep frames coming: trade resolution before anything else.
const perf = { t: 0, n: 0, slow: 0, fast: 0 };
function adapt(raw) {
  if (raw > 2 || quality === 'minimal') return;
  perf.t += Math.min(raw, 0.5); perf.n++;
  if (perf.t < 2) return;
  const avg = perf.t / perf.n; perf.t = perf.n = 0;
  const e = view.e;
  if (avg > 1 / 26 && e.scale > 0.6) { if (++perf.slow >= 1) { e.scale = Math.max(0.6, e.scale - 0.1); perf.slow = 0; perf.fast = 0; resize(); } }
  else if (avg < 1 / 55 && e.scale < 1) { if (++perf.fast >= 4) { e.scale = Math.min(1, e.scale + 0.05); perf.fast = 0; resize(); } }
  else { perf.slow = 0; perf.fast = 0; }
}
function resize() { if (view) view.resize(innerWidth, innerHeight, TRAILER); if (attract) attract.stale = true; }

let skipDraw = 0, owed = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden || !view) { last = 0; return; }
  const raw = last ? (now - last) / 1000 : 1 / 60; last = now;
  const dt = Math.min(raw, quality === 'minimal' ? 0.5 : T.maxCatchUpSec);
  const inp = input.read(dt);
  if (screen === 'title' && attract) {
    if (!paused && (!reduced || attract.stale)) { attract.stale = false; attractFrame(reduced ? 0 : dt); }
    sound.update(null, dt, ear(), false);
    return;
  }
  if (!game) return;
  if (screen === 'summary') { view.frame(game, dt, IDLE); sound.update(game, dt, ear(), false); return; }
  if (paused) {
    pausedFor += dt;
    // A shared pit doesn't stop for one collier's breather, but the seat isn't kept forever.
    if (live && live.shared) {
      if (pausedFor > 30) live.leave();
      else { run(dt, IDLE); live.update(dt); }
    }
    return;
  }
  inp.camYaw = view.yaw;
  inp.assistAim = device() !== 'keys' || settings.autoSwing;
  run(dt, inp);
  live?.update(dt);
  if (game.dirty && (saveT += dt) > 20) persist();
  if (!game || screen !== 'play') return;
  // Behind the packing board the pit can tick over at a gentler rate.
  if ((game.mode === 'pack' || sheet.open) && (skipDraw = (skipDraw + 1) % 4)) { owed += dt; hud.update(game, view, dt); packui.draw(dt); syncMode(); }
  else { view.frame(game, Math.min(0.25, dt + owed), inp); owed = 0; tick(dt, inp, true); }
  sound.update(game, dt, ear(), true);
  adapt(raw);
}
function run(dt, inp) {
  acc += dt;
  let n = 0;
  while (acc >= T.stepSec - 1e-6 && n++ < 40) {
    step(inp); acc -= T.stepSec; input.consumed();
    if (!game || screen !== 'play') { acc = 0; return; }
  }
}
const earAt = { x: 0, y: 0, z: 0, yaw: 0 };
function ear() { const c = view.cam.position; earAt.x = c.x; earAt.y = c.y; earAt.z = c.z; earAt.yaw = view.yaw; return earAt; }

function showNet() {
  data(body, 'net', screen === 'play' ? net : live && live.ready && settings.crew ? 'ready' : 'off');
  text($('title-net').lastElementChild, !settings.crew ? 'Solo shift. Live crews are off in Settings.' : live && live.ready ? 'Live pit open · up to eight colliers share a shift' : 'Solo, or up to eight colliers on one shift');
}

// ------------------------------------------------------------ boot
function fail(err) {
  console.error(err);
  show($('error'), true); show($('title'), false);
  data(body, 'screen', 'error');
}
async function boot() {
  syncMute(); applyScale(); showCareer();
  const [{ detect }, { createView }] = await Promise.all([import('./gfx/engine.js'), import('./gfx/view.js')]);
  const gpu = detect(document.createElement('canvas'));
  if (!gpu.ok) throw new Error('WebGL 2 unavailable');
  autoQuality = gpu.software ? 'minimal' : coarse ? 'low' : (navigator.hardwareConcurrency || 4) >= 8 ? 'high' : 'medium';
  const asked = params.get('q');
  quality = QUALITIES.some((q) => q[0] === asked && asked !== 'auto') ? asked : TRAILER ? 'high' : settings.quality === 'auto' ? autoQuality : settings.quality;
  await Promise.race([Promise.allSettled(['20px "Alfa Slab One"', '600 20px Oswald', '700 20px "Courier Prime"', '20px "Courier Prime"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 1500))]);
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  view = await createView($('scene'), quality, settings);
  resize();
  data($('scene'), 'engine', 'webgl2'); data($('scene'), 'quality', quality);
  view.onLand = (o) => { if (TRAILER) log.push({ t: 'land' }); else if (screen === 'play') sound.play('land', { vol: 0.9, at: [o.x, o.y, o.z], wet: 0.35, force: true }); };
  view.onDrip = (d) => { if (screen === 'play') sound.play('drip', { vol: 0.35, at: d, wet: 0.6, range: 14 }); };
  view.onGate = (g) => sound.play('creak', { vol: 0.5, at: [g.x, g.y, g.z], rate: 1.3 });
  sound.onRumble = () => {
    if (!game || screen !== 'play') return;
    const p = game.p, y = p.y + Math.min(2.4, M.roofAt(p.x, p.z) - 0.2);
    view.fx.trickle(p.x - Math.sin(p.yaw) * 2, y, p.z - Math.cos(p.yaw) * 2, p.y, 10);
    view.trauma = Math.min(1, view.trauma + 0.15);
  };
  addEventListener('resize', resize);

  if (TRAILER) {
    const { director } = await import('./trailer.js');
    body.classList.add('trailer');
    window.coalTrailer = director({ view, hud, packui, sheet, settings, log, T, F, PACE, newShift, setScreen, step, tick, get game() { return game; }, get crew() { return crew; } });
    return;
  }

  live = connect(() => (screen === 'play' ? game : null), {
    status: (s) => { net = s; showNet(); },
    sharing: (g) => { crew.list = []; g.mates = []; g.helping = 0; },
    unshared: (g) => { g.mates = []; if (screen === 'play') hud.toast('Carrying on alone', '', 2.5); },
    joined: (p) => { hud.toast(`${p.name} is on shift with you`, 'crew', 4); hud.remark('mate', { gap: 0, now: true }); sound.play('knock', { vol: 0.4, rate: 1.2 }); },
    left: (p) => hud.toast(`${p.name} has gone up`, 'crew'),
    event: (e, p) => {
      if (e.t === EV.swing) { const s = M.SLOTS[e.v]; if (s) { const f = M.FACES[s.face]; const d = { x: s.x, y: s.y, z: s.z, nx: f.nx, nz: f.nz, id: p.id }; view.onFx('matehit', d, game); sound.fx('matehit', d, game); } }
      else if (e.t === EV.wave) { hud.bubble(p.id, callFor(e.v)); const a = view.mates.get(p.id); if (a) a.st.wave = 1.6; sound.fx('signal', { at: [p.x, p.y, p.z] }, game); if (Math.hypot(p.x - game.p.x, p.z - game.p.z) > 25) hud.toast(`${p.name}: “${callFor(e.v)}”`, 'crew', 2.5); }
      else if (e.t === EV.sigh) { sound.fx('matefall', { x: p.x, z: p.z }, game); if (Math.hypot(p.x - game.p.x, p.z - game.p.z) < 30) hud.toast(`${p.name} has gone over`, 'crew'); }
      else if (e.t === EV.helpup && e.v === live.seat) hud.bubble(p.id, 'Up you get.');
    },
  });

  makeAttract();
  setScreen('title');
  attractFrame(1 / 30);
  $('play').disabled = false;
  showCareer(); showNet();
  requestAnimationFrame(frame);

  if (progress) progress.mount({
    hosts: [$('labs-host'), resultsAnchor],
    boards: { 'load-v1': 'Heaviest single load' },
    describe: records.describe,
    formatScore: (n) => `${(n / 10).toFixed(1)} kg`,
    apply: (d) => { if (screen !== 'play') { career = { ...d }; showCareer(); } },
    ready: (client) => { live.ready = true; live.attach(client); showNet(); },
  });
  // A handle for automated checks on a developer's own machine.
  if (QUICK || (params.get('debug') === '1' && location.hostname === 'localhost')) window.coalDebug = { get game() { return game; }, get crew() { return crew; }, get live() { return live; }, view, hud, packui, input, settings, sound, M, T, F };
}

lifecycle(() => {
  if (TRAILER) return;
  input.clear();
  if (screen === 'play' && game) { persist(); game.clearInput(); live?.leave(); if (!paused) pause(); }
}, () => { last = 0; acc = 0; });
$('scene').addEventListener('webglcontextlost', (e) => { e.preventDefault(); persist(); });
$('scene').addEventListener('webglcontextrestored', () => location.reload());

boot().catch(fail);
