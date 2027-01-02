// Boot, the main loop, and the application shell every mode runs inside.
import { T, FEEL } from '../core/tuning.js';
import * as E from '../core/play/index.js';
import { MODE } from '../core/net.js';
import { blank, validSave, clampSave, has, mark, count } from '../core/save.js';
import { bookmark } from '../core/resume.js';
import { WORDS } from '../core/eridian.js';
import { PUZZLES, PUZZLE_IDS } from '../core/puzzles/index.js';
import { Stage, QUALITY } from './gfx/stage.js';
import { Diorama, loadScenery } from './gfx/scene.js';
import { $, ui, h, fill, btn, icon, toast, dialog, closeDialog, dialogOpen, dropSheet, sheet } from './ui.js';
import { Input, DEFAULT_KEYS } from './input.js';
import { Sound } from './audio.js';
import { Link } from './live.js';
import { Director } from './director.js';
import { Game } from './play/game.js';
import { CHAPTERS, chapterIndex, chapterOf } from './story/index.js';
import { CODEX, codexIndex } from './story/codex.js';
import * as modes from './modes.js';
import * as menus from './menus.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer'), QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const clone = o => JSON.parse(JSON.stringify(o));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;

// Automated and capture runs keep everything in memory.
const mem = {};
const store = AUTO || TRAILER ? { get: k => mem[k] ?? null, set: (k, v) => { mem[k] = v === null ? null : clone(v); } } : {
  get(k) { try { return JSON.parse(localStorage.getItem('phm.' + k)); } catch { return null; } },
  set(k, v) { try { if (v === null) localStorage.removeItem('phm.' + k); else localStorage.setItem('phm.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};

const prefs = { quality: 'auto', music: 0.6, sfx: 0.85, voice: 1, auto: true, muted: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0 : 1, ui: 1, hints: true, captions: false, rumble: true, text: 1, level: 1, role: 0, keys: clone(DEFAULT_KEYS) };
const saved = store.get('prefs');
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k])) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!prefs.keys.cancel.length) prefs.keys.cancel = ['Escape'];
if (![0, 1, 2].includes(prefs.level)) prefs.level = 1;
prefs.role = prefs.role ? 1 : 0;
prefs.ui = Math.max(0.85, Math.min(1.3, prefs.ui));

let progress = { data: blank(), start() {}, finish() {}, checkpoint() {}, menu() {}, hold() {} };
let seedN = 1, chain = Promise.resolve(), worldGen = 0, last = 0;

const app = {
  prefs, store, ui, quick: QUICK, auto: AUTO, paused: false, data: blank(), view: null, game: null, director: null, crew: null, scr: 'loading',
  seed: () => (AUTO || TRAILER ? seedN++ * 7919 : (Math.random() * 2 ** 31) >>> 0),
  dialog,
  setPref(k, v) { prefs[k] = v; store.set('prefs', prefs); applyPrefs(); if (k === 'auto' && app.director) app.director.showAuto(); if (k === 'quality') setQuality(); if (k === 'ui') app.game?.resized(); },
  save() { app.data = clampSave(app.data); if (!AUTO) progress.checkpoint(app.data); },
  codex: t => menus.codex(app, t),
  help: t => menus.help(app, app.crew && !t ? 'crew' : t),

  // ---- things learned
  lore(id, quiet) {
    const i = codexIndex(id); if (!mark(app.data, 'lore', i)) return false;
    if (!quiet) { toast(CODEX[i].title, { title: 'Notebook', icon: 'book', kind: 'lore' }); app.sound.play('lore', 0.5); }
    return true;
  },
  learn(ws, list) {
    const got = ws.filter(w => WORDS[w] && mark(app.data, 'words', WORDS[w].i));
    return list ? got : got.length > 0;
  },
  solved(id, r) {
    if (r.skipped) return;
    const i = PUZZLE_IDS.indexOf(id); mark(app.data, 'solved', i); if (r.stars === 3) mark(app.data, 'gold', i);
    document.body.dataset.cleared = String(+(document.body.dataset.cleared || 0) + 1);
    app.save();
  },
  shiftDone(score) {
    const d = app.data; d.runs++; d.best = Math.max(d.best, score); app.data = clampSave(d);
    if (!AUTO) { progress.finish(score, app.data); progress.start(MODE); }
  },
  tally() { const d = app.data; return h('div.chips', h('span.chip', icon('map'), `${count(d, 'done')}/${CHAPTERS.length} chapters`), h('span.chip', icon('check'), `${count(d, 'solved')}/${PUZZLE_IDS.length} solved`), h('span.chip', icon('note'), `${count(d, 'words')} words`), h('span.chip', icon('book'), `${count(d, 'lore')}/${CODEX.length} notes`)); },
  ask(o) { return sheet([menus.head(o.kicker, o.title, o.text), o.body], o.actions, { kind: o.kind, cls: o.cls, label: o.title }); },

  screen(name) {
    app.scr = name; document.body.dataset.screen = name;
    $('title').hidden = name !== 'title'; $('story').hidden = name !== 'story'; $('hud').hidden = name !== 'play';
    if (name === 'title' || name === 'menu') app.input.target = null;
    frameShift();
  },

  // ---- the world
  clear() {
    app.game?.dispose(); app.game = null; app.view?.dispose(); app.view = null;
    app.stage.fx.clear(); app.stage.setLamps([]); app.stage.trauma = 0; app.input.clear(); app.input.yawLimit = null;
  },
  /** Serialise world changes; a superseded request resolves to null. */
  swap(build, keep) {
    const gen = ++worldGen, st = app.stage, instant = QUICK || TRAILER;
    const job = chain.then(async () => {
      if (gen !== worldGen) return null;
      document.body.dataset.loading = '1';
      if (!instant && st.fade < 1 && (app.view || app.game)) { st.fadeGoal = 1; await new Promise(r => setTimeout(r, 1000 / T.fadePerS)); }
      st.fade = st.fadeGoal = 1;
      if (!keep) app.clear();
      try { const v = await build(() => gen === worldGen); if (gen !== worldGen) { if (!keep) app.clear(); return null; } st.fadeGoal = 0; if (instant) st.fade = 0; return v; }
      finally { delete document.body.dataset.loading; }
    });
    chain = job.catch(() => {});
    return job;
  },
  async scene(id, looks = []) {
    const d = await app.swap(async () => { const d = app.view = new Diorama(app.stage, id); await d.init(looks); d.wide(true); frameShift(true); return d; });
    return d || new Promise(() => {}); // whoever asked has been abandoned
  },
  run(g) {
    g.ready = app.swap(async live => {
      app.game?.dispose(); app.game = g; app.input.target = g; app.input.clear(); app.input.yawLimit = null;
      app.screen('play');
      await g.init();
      if (!live() || g.dead) return null;
      g.reframe(true);
      document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
      return g;
    }, !!g.o.diorama).catch(e => { console.error(e); app.fail('This scene could not be set up. Check your connection and try again.'); });
    g.ready.then(ok => { if (!ok) g.dispose(); });
    return g.done;
  },
  /** Hand the world back to the scene a puzzle borrowed. */
  back() {
    return app.swap(async () => {
      app.game?.dispose(); app.game = null; app.input.clear(); app.stage.trauma = 0;
      const d = app.view; if (!d) return true;
      d.hide(false); await d.light(); d.auto = true; app.screen('story'); frameShift(true); d.frame(null, true);
      return d;
    }, true);
  },
  attract() {
    if (app.view?.id === 'space' || app.attracting) return app.attracting;
    app.attracting = app.swap(async () => { const d = app.view = new Diorama(app.stage, 'space'); await d.init(); d.wide(true); d.home = app.stage.goal.yaw; frameShift(true); return d; }).catch(e => console.warn(e)).finally(() => { app.attracting = null; });
    return app.attracting;
  },

  // ---- flows
  stop() {
    worldGen++; dropSheet(); closeDialog();
    app.director?.dispose(); app.director = null; app.crew?.dispose(); app.crew = null;
    if (app.game) { app.game.dispose(); app.game = null; }
    app.paused = false; app.input.enabled = true; app.input.target = null; app.sound.voice.stop();
  },
  enter(m) { app.stop(); document.body.dataset.mode = m; progress.hold(); },
  open(m, ...a) { app.enter(m); app.screen('menu'); if (app.view?.id !== 'space') { app.view?.dispose(); app.view = null; app.attract(); } app.sound.score('theme'); app.sound.ambience(null); (m === 'live' ? modes.liveSetup : modes.free)(app, ...a); },
  startLive() { app.enter('live'); if (!AUTO) progress.start(MODE); app.crew = new modes.Crew(app); app.crew.start(); },
  leave() { toTitle(); },

  pause() {
    if (app.paused || dialogOpen() || !(app.scr === 'play' || app.scr === 'story')) return;
    app.paused = true; app.input.enabled = false; app.input.clear(); app.game?.paused(); app.director?.flush();
    const g = app.game, crew = app.crew, wasLive = !!crew?.live; crew?.suspend();
    const sub = fn => () => { $('dlg').onclose = null; fn(); $('dlg').onclose = () => { $('dlg').onclose = null; if (app.paused) { app.paused = false; app.pause(); } }; };
    const solo = g && !g.over && !crew;
    menus.pauseMenu(app, [
      ['resume', 'Resume', () => {}, 'play'],
      solo ? ['restart', 'Restart this stage', () => g.restart(), 'undo'] : null,
      solo ? ['skipit', 'Skip this puzzle', () => g.skip(), 'skip'] : null,
      crew && !wasLive ? ['skipit', 'Skip this problem', () => setTimeout(() => crew.skip(), 0), 'skip'] : null,
      ['p-codex', 'Notebook', sub(() => menus.codex(app)), 'book'],
      ['p-help', 'How to play', sub(() => menus.help(app, g?.d?.k)), 'help'],
      ['p-settings', 'Settings', sub(() => menus.settings(app)), 'gear'],
      ['quit', crew ? 'Leave' : 'Save and quit', () => toTitle(), 'left'],
    ], wasLive ? 'You stepped away from your live crew. Resume to find a partner again.' : crew ? '' : 'Your progress saves automatically.');
  },
  resume() { if (!app.paused) return; app.paused = false; app.input.enabled = true; last = performance.now(); app.crew?.resume(); },
  fail,
};

function startStory(ch, beat = 0) { app.enter('story'); app.director = new Director(app); app.director.start(ch, beat); }
const place = () => bookmark(app.data, store.get('mark'), CHAPTERS)?.beat ?? app.data.beat;
app.story = async (ch, beat = 0) => {
  const d = app.data, at = place(), going = d.ch > 0 || at > 0;
  if (beat === 0 && going) {
    const same = ch === d.ch;
    const v = await app.ask({ kind: 'confirm', kicker: 'Chapters', title: same ? CHAPTERS[ch].title : ch === 0 ? 'Begin again?' : `Jump to ${CHAPTERS[ch].title}?`,
      text: same ? 'You are partway through this chapter.' : ch === 0 ? 'Your place and choices in the story will reset. Finished chapters and your notebook are kept.' : `Your saved place in ${CHAPTERS[d.ch]?.title || 'the story'} will move here.`,
      actions: same ? [{ label: 'Continue', v: 'go', icon: 'play' }, { label: 'Start over', v: 'again', icon: 'undo' }, { label: 'Cancel', v: 'n', cls: 'ghost' }] : [{ label: ch === 0 ? 'Begin again' : 'Jump', v: 'again' }, { label: 'Cancel', v: 'n', cls: 'ghost' }] });
    if (v === 'go') return startStory(ch, at);
    if (v !== 'again') return;
  }
  if (beat === 0 && ch === 0) { d.flags = 0; store.set('mark', null); }
  startStory(ch, beat);
};

function frameShift(snap) {
  const st = app.stage; if (!st) return;
  const wide = st.w > st.h * 1.1;
  if (app.scr === 'title') st.shift = wide ? [0.18, 0] : [0, -0.34];
  else if (app.scr === 'story') st.shift = [0, wide ? -0.08 : -0.1];
  else if (app.scr === 'menu') st.shift = [0, 0];
  else return;
  if (snap) st.shiftNow = st.shift.slice();
}

// ------------------------------------------------------------------ title
function title() {
  const d = app.data, at = place(), going = d.ch > 0 || at > 0, C = CHAPTERS[d.ch] || CHAPTERS[0], mid = store.get('game')?.at === `${d.ch}:${d.beat}`, kf = modes.keptFree(app);
  const item = (id, ic, label, sub, fn, cls = '') => h('button', { id, cls, onclick: fn }, icon(ic), h('span', h('b', label), h('small', sub)));
  fill($('menu'),
    item('play', 'play', going ? 'Continue' : has(d, 'done', CHAPTERS.length - 1) ? 'Play again' : 'Begin', going ? `${C.i + 1}. ${C.title} · ${mid ? 'puzzle in progress' : Math.round(at / C.beats.length * 100) + '%'}` : 'The whole story, from waking to Erid', () => startStory(C.i, going ? at : 0), 'primary'),
    item('live', 'live', 'Joint missions', 'Co-op puzzles with a live or computer partner', () => app.open('live')),
    item('free', 'flask', 'Workbench', kf ? `Unfinished: ${PUZZLES[kf.id].title}` : `Replay any of ${PUZZLE_IDS.length} problems`, () => app.open('free')));
  fill($('menu2'), btn('Chapters', () => menus.chapters(app), { id: 'chapters', icon: 'map' }), btn('Notebook', () => menus.codex(app), { id: 'codex', icon: 'book' }),
    btn('How to play', () => menus.help(app), { id: 'help', icon: 'help' }), btn('Settings', () => menus.settings(app), { id: 'settings', icon: 'gear' }));
  $('record').textContent = `${count(d, 'done')}/${CHAPTERS.length} chapters · ${count(d, 'words')} Eridian words${d.best ? ` · best shift ${d.best}` : ''}`;
}
function toTitle() {
  app.stop(); document.body.dataset.mode = '';
  progress.menu();
  if (app.view && app.view.id !== 'space') { app.view.dispose(); app.view = null; }
  title(); app.screen('title'); app.attract();
  app.sound.score('theme'); app.sound.ambience(null);
  if (!AUTO && app.sound.voice.on && !navigator.connection?.saveData) app.sound.voice.load((CHAPTERS[app.data.ch] || CHAPTERS[0]).id);
}

// ------------------------------------------------------------------ settings
function applyPrefs() {
  const st = app.stage;
  if (st) { Object.assign(st.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion }); st.fx.flashK = prefs.flash; }
  const s = app.sound; if (s) { s.setMuted(prefs.muted); for (const k of ['music', 'sfx', 'voice']) s.setVolume(k, prefs[k]); }
  document.documentElement.style.setProperty('--ui', prefs.ui);
  document.body.classList.toggle('calm', prefs.motion < 0.3);
  document.body.classList.toggle('noflash', prefs.flash < 0.2);
}
const wantQuality = () => { const q = params.get('q'); return QUALITY[q] ? q : TRAILER ? 'high' : QUICK ? 'min' : QUALITY[prefs.quality] ? prefs.quality : null; };
function setQuality() {
  const st = app.stage, q = wantQuality() || st.auto; if (q === st.level) return;
  const keep = st.fx.emitters; st.setQuality(q); st.fx.emitters = keep; st.scale = 1; st.resize(innerWidth, innerHeight); $('scene').dataset.quality = q;
}

// ------------------------------------------------------------------ input routing
function nav(root, a) {
  const B = [...root.querySelectorAll('button:not(:disabled), summary')].filter(b => b.getClientRects().length);
  if (!B.length) return false;
  const i = B.indexOf(document.activeElement);
  if (a === 'confirm') { (B[i] || B.find(b => b.id === 'go') || B[0]).click(); return true; }
  if (['up', 'down', 'left', 'right'].includes(a)) { const s = a === 'up' || a === 'left' ? -1 : 1; B[i < 0 ? 0 : (i + s + B.length) % B.length].focus(); return true; }
  return false;
}
function onGlobal(a, e) {
  if (ui.sheet) {
    const root = $('sheet');
    if (a === 'cancel') { [...root.querySelectorAll('.actions button')].find(b => /^(Back|Cancel)$/.test(b.textContent))?.click(); return true; }
    if (e?.repeat && a === 'confirm') return true;
    if (e && a === 'next') return false;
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
  const st = app.stage; if (st.fixed || app.frozen || prefs.quality !== 'auto' || raw > 2) return;
  perf.t += raw; perf.n++;
  if (perf.t < 4) return;
  const fps = perf.n / perf.t; perf.t = perf.n = 0;
  if (fps < 28 && st.scale > 0.6) { st.scale = Math.max(0.6, st.scale - 0.15); st.resize(innerWidth, innerHeight); if (st.scale < 0.8 && !st.reliefCut) st.ease(); }
  else if (fps < 24 && st.relief !== 'min') st.ease();
  else if (fps > 55 && st.scale < 1) { st.scale = Math.min(1, st.scale + 0.1); st.resize(innerWidth, innerHeight); }
}
let skipN = 0;
function step(dt) {
  const held = app.paused || (!!app.game && !app.game.net && dialogOpen());
  app.sound.voice.hold(held || (!!app.director && dialogOpen()));
  if (!held) {
    app.director?.update(dt);
    if (app.game?.el) app.game.update(dt);
    else if (app.view?.ready) { app.view.update(dt); if (app.view.home !== undefined && prefs.motion > 0.3) app.stage.goal.yaw = app.view.home + Math.sin(app.stage.time * 0.05) * 0.25; }
  }
  app.stage.update(app.paused ? 0 : dt);
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  app.input.poll();
  step(Math.min(raw, QUICK ? 0.25 : 0.1));
  if (QUICK && skipN++ % 6) return; // under test the simulation matters more than the picture
  if (app.paused && skipN++ % 10) return;
  if (!app.frozen) app.stage.render();
  adapt(raw);
}
function resize() {
  if (app.stage.w === innerWidth && app.stage.h === innerHeight) return;
  app.stage.resize(innerWidth, innerHeight); frameShift(true); app.game?.resized();
  if (!app.game && app.view?.ready) { if (app.view.home !== undefined || !app.view.actors.size) app.view.wide(true); else if (app.view.auto) app.view.frame(null); }
}

function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; closeDialog(); document.body.dataset.screen = 'error'; app.scr = 'error'; $('reload').onclick = () => location.reload(); }
const load = (f, t) => { $('loadbar').style.width = f * 100 + '%'; if (t) $('loadtext').textContent = t; };
const describe = d => (d ? `Chapter ${(d.ch || 0) + 1}: ${CHAPTERS[d.ch]?.title || ''} · ${count(d, 'done')} finished · ${count(d, 'words')} words` : 'No progress');

async function boot() {
  try { app.stage = new Stage($('scene'), wantQuality(), TRAILER ? { preserve: true, fixed: true } : { cap: Math.min(2, +store.get('lost') || 0) }); }
  catch (e) { console.warn(e); return fail('Project Hail Mary needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
  $('scene').dataset.quality = app.stage.level;
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); if (coarse && prefs.quality === 'auto' && !document.hidden) store.set('lost', Math.min(2, (+store.get('lost') || 0) + 1)); fail('The graphics context was lost. Your progress is saved; reload to continue.'); });
  app.stage.resize(innerWidth, innerHeight);
  app.sound = new Sound({ ...prefs, silent: TRAILER }); app.input = new Input($('scene'), app.stage, prefs);
  ui.sound = app.sound; ui.stage = app.stage; ui.fast = QUICK || TRAILER;
  document.body.dataset.device = app.input.device;
  let capT = 0; app.sound.onCaption = t => { if (!prefs.captions) return; const c = $('caption'); c.textContent = `[${t}]`; c.classList.add('on'); clearTimeout(capT); capT = setTimeout(() => c.classList.remove('on'), 2200); };
  const shake = app.stage.shake.bind(app.stage); app.stage.shake = a => { shake(a); if (prefs.rumble && a >= 0.3 && app.scr === 'play' && !AUTO && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(Math.round(a * 40)); };
  applyPrefs();
  try {
    load(0.15, 'Waking the ship'); await app.stage.load();
    load(0.4, 'Loading the crew'); await loadScenery(app.stage.q);
    load(0.85, 'Plotting a course');
  } catch (e) { console.warn(e); return fail('Game data failed to load. Check your connection and try again.'); }

  if (TRAILER) { const { installTrailer } = await import('./trailer.js'); $('loading').hidden = true; await installTrailer(app, step); return; }

  app.link = new Link(s => app.crew?.status(s));
  app.input.onGlobal = onGlobal; app.input.nav = nav;
  const dlg = $('dlg');
  $('dlg-close').onclick = () => { app.sound.play('back'); dlg.close(); };
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { app.input.capture = null; });
  dlg.addEventListener('cancel', e => { if (app.input.capture) e.preventDefault(); });
  addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 300)); // iOS settles its viewport late
  const hide = () => { app.director?.flush(); if (app.paused || AUTO) return; if (app.crew) { dropSheet(); app.pause(); } else if (app.game && app.scr === 'play' && !app.game.over && !ui.sheet && !document.body.dataset.loading) app.pause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide);
  // a clicked HUD button must not keep the keyboard
  for (const id of ['hud', 'story']) $(id).addEventListener('click', e => { if (e.detail) e.target.closest?.('button')?.blur(); });

  const adopt = d => { app.data = clampSave({ ...blank(), ...(d || {}) }); };
  if (AUTO) progress.mount = o => import('/sdk/labs.js').then(({ createLabs }) => o.ready(createLabs({ game: 'project-hail-mary' }))).catch(() => {});
  else try { const mod = await import('../../progress.js'); progress = mod.createProgress('project-hail-mary', { initial: blank(), valid: validSave, legacy: () => null, describe }); adopt(progress.data); } catch { /* memory only */ }

  toTitle();
  await app.attracting;
  load(1); $('loading').classList.add('done'); setTimeout(() => { $('loading').hidden = true; }, 600);
  last = performance.now(); requestAnimationFrame(frame);

  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Best joint mission shift (casual)' }, describe, apply: (d, reset) => { adopt(d); if (reset) for (const k of ['mark', 'game', 'free']) store.set(k, null); if (app.scr === 'title') title(); }, ready: c => app.link.setClient(c) });
  const offline = () => { if (!app.link.client) { app.link.unavailable = true; if (app.link.status === 'connecting') app.link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);

  const ch = params.get('ch'); if (ch !== null) { const i = isNaN(+ch) ? chapterIndex(ch) : +ch; if (CHAPTERS[i]) startStory(i, +params.get('beat') || 0); }
  if (params.has('debug') || QUICK) {
    window.PHM = { app, T, FEEL, E, CHAPTERS, PUZZLES, modes, menus, step, startStory,
      play(id, o = {}) { app.enter('free'); const C = chapterOf(id), g = new Game(app, { puzzle: PUZZLES[id], cues: C?.plays.find(p => p.id === id).cues, seed: 5, ...o }); app.run(g); return g; } };
  }
  if (!coarse && app.scr === 'title') $('play').focus({ preventScroll: true });
}
boot();
