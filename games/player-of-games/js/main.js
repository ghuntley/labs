// Boot, the main loop, and the application shell that every mode runs inside.
import { T, FEEL } from '../core/tuning.js';
import * as A from '../core/azad.js';
import * as M from '../core/meta.js';
import * as P from '../core/profile.js';
import { choose, playTurn } from '../core/ai.js';
import { MODE } from '../core/net.js';
import { blank, validSave, clampSave } from '../core/save.js';
import { bookmark } from '../core/resume.js';
import { Stage, QUALITY } from './gfx/stage.js';
import { BoardView, loadBoard } from './gfx/board.js';
import { Diorama, loadScenery } from './gfx/scene.js';
import { loadActors } from './gfx/actors.js';
import { $, ui, h, fill, btn, icon, toast, updateFloats, clearFloats, clearBanner, dialog, closeDialog, dialogOpen, dropSheet, sheet } from './ui.js';
import { Input, DEFAULT_KEYS } from './input.js';
import { Sound } from './audio.js';
import { Link } from './live.js';
import { Director } from './director.js';
import { CHAPTERS, chapterIndex } from './story/index.js';
import * as modes from './modes.js';
import * as menus from './menus.js';
import { profileBar, boons, perkChips, head } from './panels.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer'), QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const clone = o => JSON.parse(JSON.stringify(o));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;

// Automated and capture runs keep everything in memory.
const mem = {};
const store = AUTO || TRAILER ? { get: k => mem[k] ?? null, set: (k, v) => { mem[k] = v === null ? null : clone(v); } } : {
  get(k) { try { return JSON.parse(localStorage.getItem('pog.' + k)); } catch { return null; } },
  set(k, v) { try { if (v === null) localStorage.removeItem('pog.' + k); else localStorage.setItem('pog.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};

const prefs = { quality: 'auto', music: 0.6, sfx: 0.85, voice: 1, auto: true, muted: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0 : 1, ui: 1, fast: false, confirm: 'auto', hints: true, marks: false, captions: false, rumble: true, text: 1, level: 1, doc: 0, keys: clone(DEFAULT_KEYS) };
const saved = store.get('prefs');
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k])) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!prefs.keys.cancel.length) prefs.keys.cancel = ['Escape'];
if (!(prefs.level >= 0 && prefs.level <= 2)) prefs.level = 1;
if (!(prefs.doc >= 0 && prefs.doc <= 4)) prefs.doc = 0;
prefs.ui = Math.max(0.85, Math.min(1.3, prefs.ui));

let progress = { data: blank(), start() {}, finish() {}, checkpoint() {}, menu() {}, hold() {} };
let seedN = 1, chain = Promise.resolve(), worldGen = 0, mode = null, last = 0;

const app = {
  prefs, store, taught: store.get('taught') || {}, quick: QUICK, auto: AUTO, paused: false,
  data: blank(), career: M.newCareer(), view: null, session: null, director: null, table: null, demo: null, scr: 'loading',
  get veteran() { return this.data.games >= 3; },
  seed: () => (AUTO || TRAILER ? (seedN++ * 7919) : (Math.random() * 2 ** 31) >>> 0),
  short: id => ({ deploy: { reserve: 2, tail: 2 }, possession: { limit: 8 }, stricken: { moves: 3 }, bluff: { lives: 1 }, elements: { goal: 1 } })[id] || {},
  dialog,

  setPref(k, v) { prefs[k] = v; if (k === 'auto' && app.director) { app.director.autoSet = null; app.director.showAuto(); } store.set('prefs', prefs); applyPrefs(); if (k === 'quality') setQuality(); if (k === 'ui') app.session?.resized(); if (k === 'fast' && app.session && app.session.fast !== v) { app.session.fast = v; app.session.fastBtn?.setAttribute('aria-pressed', String(v)); app.session.applySpeed(); } app.session?.refresh?.(); },

  save() { P.writeCareer(app.data, app.career); app.data = clampSave(app.data); if (!AUTO) progress.checkpoint(app.data); store.set('taught', app.taught); },
  preload(keys) { loadActors(keys).catch(() => {}); },
  profileView: p => [profileBar(p), boons(p), perkChips(p)],
  boonsView: p => [boons(p), perkChips(p)],
  codex: () => menus.codex(app),
  help: t => menus.help(app, t),

  screen(name) {
    app.scr = name; document.body.dataset.screen = name;
    $('title').hidden = name !== 'title'; $('story').hidden = name !== 'story'; $('hud').hidden = name !== 'play';
    if (name === 'title' || name === 'menu') app.input.target = null;
    frameShift();
  },

  // ---- the one thing standing in the world
  clear() {
    app.session?.dispose(); app.session = null; app.view?.dispose(); app.view = null; app.demo?.dispose(); app.demo = null;
    app.stage.fx.clear(); app.stage.setLamps([]); app.stage.trauma = 0; clearFloats(); clearBanner(); app.input.clear(); app.input.yawLimit = null;
  },
  /** Serialise world changes; a superseded request resolves to null. */
  swap(build) {
    const gen = ++worldGen, st = app.stage;
    const job = chain.then(async () => {
      if (gen !== worldGen) return null;
      document.body.dataset.loading = '1';
      if (!QUICK && !TRAILER && st.fade < 1 && (app.view || app.session || app.demo)) { st.fadeGoal = 1; await new Promise(r => setTimeout(r, 1000 / T.fadePerS)); }
      st.fade = st.fadeGoal = 1;
      app.clear();
      try { const v = await build(() => gen === worldGen); if (gen !== worldGen) { app.clear(); return null; } st.fadeGoal = 0; if (QUICK || TRAILER) st.fade = 0; return v; }
      finally { delete document.body.dataset.loading; }
    });
    chain = job.catch(() => {});
    return job;
  },
  async scene(id) {
    const d = await app.swap(async () => { const d = app.view = new Diorama(app.stage, id); await d.init(); d.wide(true); frameShift(true); return d; });
    if (!d) return new Promise(() => {}); // the flow that asked has been abandoned
    return d;
  },
  run(g, onReady) {
    g.ready = app.swap(async live => {
      app.session = g; app.input.target = g;
      await g.init();
      if (!live() || g.dead) return null;
      app.screen('play'); onReady?.(g); if (onReady) { g.settled = false; g.settle(); }
      if (!AUTO) progress.start(MODE);
      document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
      return g;
    }).catch(e => { console.error(e); app.fail('The board could not be set up. Check your connection and try again.'); });
    g.ready.then(ok => { if (!ok) g.dispose(); });
    return g.done;
  },
  attract() {
    if (app.demo || app.attracting) return app.attracting;
    app.attracting = app.swap(async () => { const d = app.demo = new Demo(app.stage); await d.init(); frameShift(true); return d; }).catch(e => console.warn(e)).finally(() => { app.attracting = null; });
    return app.attracting;
  },

  /** Book-keeping shared by every mode. Returns lines for the result card. */
  record(kind, r, o = {}) {
    const d = app.data, c = app.career, out = [];
    const L = id => { const l = M.award(c, id); if (l) { out.push(`Laurel: ${l.name} (+${l.r})`); toast(l.text, { title: l.name, icon: 'laurel', kind: 'gold' }); } };
    let score = null;
    if (kind === 'azad') {
      d.games++; if (r.won) d.wins++;
      if (r.regicide) L('regicide'); if (r.converts >= 5) L('convert');
      if (o.live && r.won) { d.live++; L('live'); }
      if (!o.story) {
        score = P.ladderScore(r, o.level ?? 1); out.push(`${score} ladder points`); d.best = Math.max(d.best, score);
        if (!o.rated) { const dl = M.rate(c, o.opp || 1100, r.won); out.push(`${dl >= 0 ? '+' : '−'}${Math.abs(dl)} rating`); if (r.won) { const g = o.live ? 2 : 1; c.renown = Math.min(999, c.renown + g); out.push(`+${g} renown`); } }
      }
    } else if (kind === 'game' && r.won) { if (r.full) L('web'); if (P.markLesser(d, o.id)) L('polymath'); }
    else if (kind === 'home') L('home');
    P.writeCareer(d, c); app.data = clampSave(d);
    if (!AUTO) { if (kind === 'azad') progress.finish(score, app.data); else progress.checkpoint(app.data); }
    return out;
  },

  // ---- flows
  stop() {
    worldGen++; dropSheet(); closeDialog();
    app.director?.dispose(); app.director = null; app.table?.dispose(); app.table = null;
    if (app.session) { app.session.dispose(); app.session = null; }
    app.paused = false; app.input.enabled = true; app.input.target = null; mode = null;
  },
  enter(m) { app.stop(); mode = m; document.body.dataset.mode = m; progress.hold(); },
  story(ch, beat = 0) { app.enter('story'); app.director = new Director(app); app.director.start(ch, beat); },
  open(m, ...a) { app.enter(m); app.screen('menu'); if (!app.demo && !app.view) app.attract(); modes[m === 'live' ? 'liveSetup' : m](app, ...a); },
  startLive() { app.enter('live'); app.table = new modes.LiveTable(app); app.table.start(); },
  leave(next) { if (next) { app.stop(); app.attract(); app.open(next); } else toTitle(); },

  pause() {
    if (app.paused || dialogOpen() || !(app.scr === 'play' || app.scr === 'story')) return;
    app.paused = true; app.input.enabled = false; app.input.clear(); app.session?.buf.clear(); app.director?.flush();
    const g = app.session, back = () => { if (app.paused) { app.paused = false; app.pause(); } };
    const shared = !!g?.net; app.table?.suspend();
    const sub = fn => () => { $('dlg').onclose = null; fn(); $('dlg').onclose = () => { $('dlg').onclose = null; back(); }; };
    menus.pauseMenu(app, [
      ['resume', 'Resume', () => {}, 'next'],
      g && !g.over && !app.table && g.kind === 'azad' && !g.ending ? ['concede', 'Concede this board', () => g.concede(), 'muster'] : null,
      g && !g.over && g.kind !== 'azad' ? ['concede', 'Give up', () => g.finish({ won: false, passed: false, why: 'You withdrew.', text: 'You resigned.', turns: g.s.turn || 0, scores: [] }), 'muster'] : null,
      app.director ? ['p-codex', 'Codex', sub(() => menus.codex(app)), 'book'] : null,
      ['p-help', 'How to play', sub(() => menus.help(app, g?.kind === 'lesser' ? 'games' : 'azad')), 'help'],
      ['p-settings', 'Settings', sub(() => menus.settings(app)), 'gear'],
      ['quit', app.director || mode === 'cycle' || g?.o.keep ? 'Save and quit' : 'Quit to title', () => toTitle(), 'left'],
    ], shared ? 'You have left the live table. Resume to take a seat again.' : g?.o.keep && !g.over ? 'This game is saved after every move.' : app.director ? 'Your place in the story is saved automatically.' : '');
  },
  resume() { if (!app.paused) return; app.paused = false; app.input.enabled = true; last = performance.now(); app.table?.resume(); },
  fail,
};

// ------------------------------------------------------------------ the board behind the title
class Demo {
  constructor(st) { this.st = st; this.t = 0; this.n = 0; this.make(); }
  make() { this.s = A.create({ seed: 21 + this.n * 13, board: [2, 0, 1][this.n % 3], rounds: 14, players: [0, 1, 4, 3].map((doc, i) => ({ doc, ai: 1, style: [6, 4, 1, 0][i] })) }); for (let i = 0; i < 8; i++) playTurn(this.s); this.s.ev = []; this.n++; }
  async init() { this.v = await new BoardView(this.st, this.s).init(); this.v.speed = 0.8; this.st.look({ x: 0, y: 0, z: 0, yaw: 0.6, pitch: 0.62, size: this.st.w > this.st.h ? 8.5 : 13 }, true); }
  update(dt) {
    this.v.update(dt);
    if (prefs.motion > 0.3) this.st.goal.yaw += dt * T.idleOrbitRadPerS;
    if (this.v.busy || (this.t -= dt) > 0 || QUICK) return;
    this.t = 0.5;
    if (this.s.over) { this.make(); this.v.sync(this.s); return; }
    if (!A.act(this.s, this.s.turn, choose(this.s))) A.act(this.s, this.s.turn, [A.OP.END, 0, 0, 0]);
    this.v.play(this.s.ev.splice(0), this.s);
  }
  dispose() { this.v?.dispose(); }
}

function frameShift(snap) {
  const st = app.stage; if (!st) return;
  const wide = st.w > st.h * 1.1;
  if (app.scr === 'title') st.shift = wide ? [0.2, 0] : [0, -0.18];
  else if (app.scr === 'story') st.shift = [0, wide ? -0.09 : -0.1];
  else if (app.scr === 'menu') st.shift = [0, 0];
  else return;
  if (snap) st.shiftNow = st.shift.slice();
}

// ------------------------------------------------------------------ title
function title() {
  const d = app.data, at = bookmark(d, store.get('mark'), CHAPTERS)?.beat ?? d.beat, going = d.ch > 0 || at > 0, C = CHAPTERS[d.ch] || CHAPTERS[0], cy = modes.loadCycle(app), R = M.rankOf(app.career.rating);
  const mid = store.get('game.story')?.at?.startsWith?.(`${d.ch}:${d.beat}:`), kf = modes.keptFree(app);
  const item = (id, ic, label, sub, fn, cls = '') => h('button', { id, cls, onclick: fn }, icon(ic), h('span', h('b', label), h('small', sub)));
  fill($('menu'),
    item('play', 'book', going ? 'Continue the story' : 'Begin the story', going ? `${C.i + 1}. ${C.title} · ${mid ? 'game in progress' : Math.round(at / C.beats.length * 100) + '%'}` : 'From Chiark to the Fire Planet', () => (going ? startStory(d.ch, at) : app.story(d.ch, d.beat)), 'primary'),
    item('cycle', 'crown', cy ? 'Resume the Grand Cycle' : 'The Grand Cycle', cy ? M.stageOf(cy).name + (modes.keptCycle(app, cy) ? ' · game in progress' : '') : 'A tournament for the crown of Azad', () => app.open('cycle')),
    item('live', 'live', 'Live Azad', 'Play others at the open table', () => app.open('live')),
    item('free', 'hex', 'Free play', kf ? `Unfinished: ${modes.keptName(kf)}` : 'Azad, eight other games, encounters', () => app.open('free')));
  fill($('menu2'), btn('Chapters', () => chapters(), { id: 'chapters', icon: 'map' }), btn('Career', () => app.open('career'), { id: 'career', icon: 'laurel' }), btn('Codex', () => menus.codex(app), { id: 'codex', icon: 'book' }),
    btn('Rules', () => menus.help(app), { id: 'help', icon: 'help' }), btn('Settings', () => menus.settings(app), { id: 'settings', icon: 'gear' }));
  $('record').textContent = `${R.name} · ${app.career.rating} · ${app.career.renown} renown · ${P.countDone(d)}/${CHAPTERS.length} chapters`;
}
function chapters() { menus.chapters(app); }
// Starting over from chapter one asks first when a story is under way.
const startStory = app.story;
app.story = async (ch, beat = 0) => {
  const d = app.data;
  const going = d.ch > 0 || d.beat > 0 || !!bookmark(d, store.get('mark'), CHAPTERS);
  const at = bookmark(d, store.get('mark'), CHAPTERS)?.beat ?? d.beat;
  if (beat === 0 && ch === d.ch && at > 0) {
    const v = await sheet(head('Chapters', CHAPTERS[ch].title, 'You are partway through this chapter.'), [{ label: 'Continue', v: 'go', icon: 'next' }, { label: 'Start the chapter over', v: 'again', icon: 'undo' }, { label: 'Cancel', v: 'n', cls: 'ghost' }], { kind: 'confirm' });
    if (v === 'go') return startStory(ch, at);
    if (v !== 'again') return;
  }
  if (beat === 0 && going && ch !== d.ch || ch === 0 && beat === 0 && (going || d.flags)) {
    if (ch !== 0) {
      const v = await sheet(head('Chapters', `Jump to ${CHAPTERS[ch].title}?`, `Your saved place in ${CHAPTERS[d.ch]?.title || 'the story'} will move here.`), [{ label: 'Jump', v: 'y' }, { label: 'Cancel', v: 'n', cls: 'ghost' }], { kind: 'confirm' });
      if (v !== 'y') return;
      startStory(ch, 0); return;
    }
    const v = await sheet(head('New story', 'Begin again?', 'Your current place, choices and studies in the story will be reset. Finished chapters and the codex are kept.'), [{ label: 'Begin again', v: 'y' }, { label: 'Cancel', v: 'n', cls: 'ghost' }], { kind: 'confirm' });
    if (v !== 'y') return;
    d.flags = 0; P.writeProfile(d, M.newProfile()); store.set('story', null); store.set('mark', null);
  }
  startStory(ch, beat);
};

function toTitle() {
  app.stop(); document.body.dataset.mode = '';
  progress.menu();
  title(); app.screen('title'); app.attract();
  app.sound.score('theme'); app.sound.ambience(null);
  // have the voices for the saved chapter ready before Continue is pressed
  if (!AUTO && app.sound.voice.on && !navigator.connection?.saveData) app.sound.voice.load((CHAPTERS[app.data.ch] || CHAPTERS[0]).id);
}

// ------------------------------------------------------------------ settings
function applyPrefs() {
  const st = app.stage;
  if (st) { Object.assign(st.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion }); st.fx.flashK = prefs.flash; }
  app.sound?.setMuted(prefs.muted); app.sound?.setVolume('music', prefs.music); app.sound?.setVolume('sfx', prefs.sfx); app.sound?.setVolume('voice', prefs.voice);
  document.documentElement.style.setProperty('--ui', prefs.ui);
  document.body.classList.toggle('calm', prefs.motion < 0.3);
}
const wantQuality = () => { const q = params.get('q'); return QUALITY[q] ? q : TRAILER ? 'high' : QUICK ? 'min' : QUALITY[prefs.quality] ? prefs.quality : null; };
function setQuality() {
  const st = app.stage, q = wantQuality() || st.auto; if (q === st.level) return;
  const keep = st.fx.emitters; st.setQuality(q); st.fx.emitters = keep; st.scale = 1; st.resize(innerWidth, innerHeight); $('scene').dataset.quality = q;
}

// ------------------------------------------------------------------ input routing
function nav(root, a) {
  const B = [...root.querySelectorAll('button:not(:disabled)')].filter(b => b.getClientRects().length);
  if (!B.length) return false;
  const i = B.indexOf(document.activeElement);
  if (a === 'confirm') { (B[i] || B.find(b => b.id === 'go') || B[0]).click(); return true; }
  if (['up', 'down', 'left', 'right'].includes(a)) { const s = a === 'up' || a === 'left' ? -1 : 1; B[i < 0 ? 0 : (i + s + B.length) % B.length].focus(); return true; }
  return false;
}
function onGlobal(a, e) {
  if (ui.sheet) {
    const root = $('sheet');
    if (a[0] === 'n' && a.length === 2) { root.querySelectorAll('[data-choice],[data-draft]')[+a[1] - 1]?.click(); return true; }
    if (a === 'cancel') { const b = [...root.querySelectorAll('.actions button')].find(b => /^(Back|Cancel|Keep playing|Save and leave)$/.test(b.textContent)); b?.click(); return true; }
    if (e && (a === 'next')) return true;
    if (e?.repeat && a === 'confirm') return true;
    return nav(root, a) || true;
  }
  if (app.scr === 'title') return app.input.device === 'pad' ? nav($('title'), a) : false;
  if (app.scr === 'play' || app.scr === 'story') {
    if (a === 'cancel') { if (app.input.target?.act?.('cancel')) return true; if (e?.code !== 'Backspace') setTimeout(() => app.pause(), 0); return true; }
  }
  return false;
}

// ------------------------------------------------------------------ loop
const perf = { t: 0, n: 0 };
function adapt(raw) {
  const st = app.stage; if (st.fixed || prefs.quality !== 'auto' || raw > 2) return;
  perf.t += raw; perf.n++;
  if (perf.t < 4) return;
  const fps = perf.n / perf.t; perf.t = perf.n = 0;
  if (fps < 28 && st.scale > 0.6) {
    st.scale = Math.max(0.6, st.scale - 0.15); st.resize(innerWidth, innerHeight);
    if (st.scale < 0.8 && !st.reliefCut) st.ease();
  } else if (fps < 24 && st.relief !== 'min') st.ease();
  else if (fps > 55 && st.scale < 1) { st.scale = Math.min(1, st.scale + 0.1); st.resize(innerWidth, innerHeight); }
}
let skipN = 0;
function step(dt) {
  const held = app.paused || (!!app.session && !app.session.net && dialogOpen());
  app.sound.voice.hold(held || (!!app.director && dialogOpen()));
  if (!held) {
    app.director?.update(dt);
    if (app.session?.el) app.session.update(dt);
    if (app.view?.ground) { app.view.update(dt); if (app.scr === 'menu' && prefs.motion > 0.3) app.stage.goal.yaw = app.view.yaw + Math.sin(app.stage.time * 0.1) * 0.3; }
    if (app.demo?.v?.field) app.demo.update(dt);
  }
  app.stage.update(app.paused ? 0 : dt); updateFloats(dt);
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  app.input.poll();
  step(Math.min(raw, QUICK ? 0.25 : 0.1));
  // under test the simulation matters more than the picture
  if (QUICK && skipN++ % 6) return;
  if (app.paused && skipN++ % 10) return;
  app.stage.render(); adapt(raw);
}
function resize() { if (app.stage.w === innerWidth && app.stage.h === innerHeight) return; app.stage.resize(innerWidth, innerHeight); frameShift(true); app.session?.resized(); if (app.view?.auto && app.view.ground) app.view.frame(null); }

function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; closeDialog(); document.body.dataset.screen = 'error'; app.scr = 'error'; $('reload').onclick = () => location.reload(); }
const load = (f, t) => { $('loadbar').style.width = f * 100 + '%'; if (t) $('loadtext').textContent = t; };

async function boot() {
  try { app.stage = new Stage($('scene'), wantQuality(), TRAILER ? { preserve: true, fixed: true } : { cap: Math.min(2, +store.get('lost') || 0) }); }
  catch (e) { console.warn(e); return fail('The Player of Games needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
  $('scene').dataset.quality = app.stage.level;
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); if (coarse && prefs.quality === 'auto' && !document.hidden) store.set('lost', Math.min(2, (+store.get('lost') || 0) + 1)); fail('The graphics context was lost. Your progress is saved; reload to continue.'); });
  app.stage.resize(innerWidth, innerHeight);
  app.sound = new Sound({ ...prefs, silent: TRAILER }); app.input = new Input($('scene'), app.stage, prefs);
  ui.sound = app.sound; ui.stage = app.stage; ui.fast = QUICK || TRAILER;
  document.body.dataset.device = app.input.device;
  let capT = 0; app.sound.onCaption = t => { if (!prefs.captions) return; const c = $('caption'), home = app.scr === 'play' ? $('h-note') : $('game'); if (c.parentNode !== home) home.append(c); c.textContent = `[${t}]`; c.classList.add('on'); clearTimeout(capT); capT = setTimeout(() => c.classList.remove('on'), 2200); };
  const shake = app.stage.shake.bind(app.stage); app.stage.shake = a => { shake(a); if (prefs.rumble && a >= 0.35 && app.scr === 'play' && !AUTO && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(Math.round(a * 40)); };
  applyPrefs();
  try {
    load(0.15, 'Waking the board'); await app.stage.load();
    let n = 0; const tick = () => load(0.2 + ++n * 0.3);
    await Promise.all([loadBoard().then(tick), loadScenery().then(tick)]);
    load(0.9, 'Setting the pieces');
  } catch (e) { console.warn(e); return fail('Game data failed to load. Check your connection and try again.'); }

  if (TRAILER) { const { installTrailer } = await import('./trailer.js'); $('loading').hidden = true; await installTrailer(app, step); return; }

  app.link = new Link(s => app.table?.status(s));
  app.input.onGlobal = onGlobal; app.input.nav = nav;
  const dlg = $('dlg');
  $('dlg-close').onclick = () => { app.sound.play('back'); dlg.close(); };
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { app.input.capture = null; });
  dlg.addEventListener('cancel', e => { if (app.input.capture) e.preventDefault(); });
  addEventListener('resize', resize);
  // iOS settles its viewport a moment after turning
  addEventListener('orientationchange', () => setTimeout(resize, 300));
  const hide = () => { app.director?.flush(); if (app.paused || AUTO) return; if (app.table) { dropSheet(); app.pause(); } else if (app.session && app.scr === 'play' && !app.session.over && !ui.sheet && !document.body.dataset.loading) app.pause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide);
  // a clicked HUD button must not keep the keyboard
  $('hud').addEventListener('click', e => { if (e.detail && !e.target.closest('[data-act]')) e.target.closest('button')?.blur(); });

  const adopt = d => { app.data = clampSave({ ...blank(), ...(d || {}) }); app.career = P.readCareer(app.data); };
  // automated runs keep progress in memory but still reach the live table
  if (AUTO) progress.mount = o => import('/sdk/labs.js').then(({ createLabs }) => o.ready(createLabs({ game: 'player-of-games' }))).catch(() => {});
  else try { const mod = await import('../../progress.js'); progress = mod.createProgress('player-of-games', { initial: blank(), valid: validSave, legacy: () => null, describe: P.describe }); adopt(progress.data); } catch { /* memory only */ }

  toTitle();
  await app.attracting;
  load(1); $('loading').classList.add('done'); setTimeout(() => { $('loading').hidden = true; }, 600);
  last = performance.now(); requestAnimationFrame(frame);

  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Best Azad score (casual)' }, describe: P.describe, apply: (d, reset) => { adopt(d); if (reset) for (const k of ['story', 'mark', 'cycle', 'game.story', 'game.cycle', 'game.free']) store.set(k, null); if (app.scr === 'title') title(); }, ready: c => app.link.setClient(c) });
  const offline = () => { if (!app.link.client) { app.link.unavailable = true; if (app.link.status === 'connecting') app.link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);

  const ch = params.get('ch'); if (ch !== null) { const i = isNaN(+ch) ? chapterIndex(ch) : +ch; if (CHAPTERS[i]) startStory(i, +params.get('beat') || 0); }
  if (params.has('debug') || QUICK) window.POG = { app, T, FEEL, A, M, CHAPTERS, modes, step };
  if (!coarse && app.scr === 'title') $('play').focus({ preventScroll: true });
}
boot();
