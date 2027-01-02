// Boot, menus, saving and the main loop.
import { F } from '../core/feel.js';
import { Game, botInput, blankInput } from '../core/game.js';
import { shiftChapter } from '../core/shift.js';
import { ECHO, SHIFT, R as NET, ACT, enc } from '../core/rules.js';
import { Actor } from '../core/actor.js';
import { clamp } from '../core/util.js';
import { CAST, VOICES } from '../core/vocab.js';
import { CHAPTERS, ACTS, lines } from '../story/index.js';
import { Input, ACTIONS, KEYS, keyName } from './input.js';
import { Hud, $, el, GIFT, hintFor } from './hud.js';
import { Voices } from './voice.js';
import { Link } from './link.js';
import * as Save from './save.js';
import { audioSession } from '../../../audio-session.js';

const Q = new URLSearchParams(location.search);
const TRAILER = Q.has('trailer'), QUICK = Q.has('quick'), AUTO = QUICK || Q.has('autoplay');
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
const fmt = n => Math.round(n).toLocaleString('en-US');

// ---------------------------------------------------------------- preferences
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', voice: 1, music: 0.6, sfx: 0.8, muted: false, subs: true, sounds: false, assist: false, hints: true, text: 1, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.3 : 1, rumble: true, invert: false, sens: 1, toggle: false, live: !Q.has('solo'), keys: structuredClone(KEYS) };
const saved = TRAILER ? null : store.get('dark-city.prefs');
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(x => typeof x === 'string').slice(0, 3);
}
if (Q.has('solo')) prefs.live = false;
const keep = () => { if (!TRAILER) store.set('dark-city.prefs', prefs); };
let book = (!TRAILER && store.get('dark-city.book')) || { flags: {}, notes: {}, heard: {} };
const keepBook = () => { if (!AUTO && !TRAILER) store.set('dark-city.book', book); };

let progress = { data: Save.blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {} };
let R, stage, audio, input, hud, voices, link, SETS, STORY, session;
let game = null, demo = null, screen = 'loading', ci = 0, loadingNow = false, run = 0, acc = 0, last = 0, result = null, chain = Promise.resolve(), autoQ = 'high', scale = 1;
const isShift = () => !!game?.chapter.shift;

// ---------------------------------------------------------------- setup
function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function loading(on, k, t) {
  const l = $('loading');
  if (on) { $('lkick').textContent = k; $('ltext').textContent = t; l.hidden = false; l.classList.remove('done'); }
  else { l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 400); }
}
const queue = fn => { const j = chain.then(fn); chain = j.catch(() => {}); return j; };
function show(name) {
  screen = name; document.body.dataset.screen = name;
  for (const s of ['title', 'select', 'ending', 'result']) $(s).hidden = s !== name;
  $('pausemenu').hidden = name !== 'paused';
  $('hud').hidden = !(name === 'play' || name === 'paused');
  if ($('hud').hidden) hud.clear();
  input.on = name === 'play'; input.clear();
}
const focus = id => { if (!coarse) $(id)?.focus({ preventScroll: true }); };

function pickQuality() {
  if (coarse) return (navigator.deviceMemory || 4) >= 6 || /iPad|Macintosh/.test(navigator.userAgent) ? 'medium' : 'low';
  try {
    const gl = document.createElement('canvas').getContext('webgl2'), x = gl.getExtension('WEBGL_debug_renderer_info'), r = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(r)) return 'low';
    if (/intel/i.test(r) && !/arc/i.test(r)) return 'medium';
  } catch { /* default */ }
  return 'high';
}
const quality = () => (LEVELS.includes(Q.get('q')) && Q.get('q') !== 'auto' ? Q.get('q') : prefs.quality === 'auto' ? autoQ : prefs.quality);
function resize() { const d = Math.min(devicePixelRatio || 1, 2) * scale; R.resize(Math.round(innerWidth * d), Math.round(innerHeight * d)); hud.resize(); }

async function makeStage() {
  const [{ createRenderer }, { createCast }, { createFx }, { createProps }, { Stage }, { createPerform }, { createBaker }, { createCrowds }] = await Promise.all(['../gfx/index.js', '../cast/index.js', '../fx/index.js', '../props/index.js', '../view/stage.js', '../perform/index.js', '../bake/index.js', '../crowd/index.js'].map(m => import(m)));
  const cv = $('scene');
  R = await createRenderer(cv, { quality: quality(), capture: TRAILER, settings: { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion } });
  cv.dataset.quality = quality();
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); autosave(); fail('The graphics context was lost. Reload to carry on; your place is saved.'); });
  const [cast, fx, props] = await Promise.all([createCast(R), createFx(R), createProps(R)]);
  cast.useProps?.(props);
  const soft = (p, what) => Promise.resolve(p).catch(e => { console.warn(what, e?.message || e); return null; });
  const [perform, baker] = await Promise.all([soft(createPerform(R, { cast, props }), 'perform'), soft(createBaker(R), 'bake')]);
  if (baker) R.baker = baker;
  const crowds = await soft(Promise.resolve().then(() => createCrowds(R, { cast, props, perform })), 'crowd');
  if (crowds) {
    const plain = cast.crowd; cast.crowds = crowds;
    if (crowds.cap) cast.crowdCap = crowds.cap;
    if (crowds.ranks) cast.ranks = (list, o) => crowds.ranks(list, o);
    // only crowds the stage places; sets that steer figures one by one keep cast's own
    if (crowds.crowd) cast.crowd = async (n, o = {}) => (o.staged && !o.exact && await crowds.crowd(n, o, plain)) || plain(Math.min(n, R.q.crowd), o);
  }
  stage = new Stage(R, { cast, fx, props, audio, perform, baker });
}

function apply() {
  if (R) Object.assign(R.settings, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion });
  document.documentElement.style.setProperty('--ts', prefs.text);
  voices.volume(prefs.voice); audio.volumes({ music: prefs.music, sfx: prefs.sfx, ambience: prefs.sfx });
  session?.mute(prefs.muted);
  if (game) { game.o.assist = prefs.assist; game.o.toggle = prefs.toggle; }
}

// ---------------------------------------------------------------- title
const newGame = o => new Game({ sets: SETS, lines, voice: QUICK ? null : voices, assist: prefs.assist, toggle: prefs.toggle, keyName: a => keyName(prefs.keys[a][0]), ...o });
function startDemo(music = 'title') {
  if (demo || quality() === 'min' || !SETS.title) return;
  const id = run, g = newGame({ voice: null });
  g.start({ id: 'title', scenes: [{ id: 't', set: 'title', music, chaos: 0.5, init: [{ chaos: 0.5, churn: 1.5 }], beats: [{ k: 'custom', update: () => false, start: g => { g.cam.shot = { ...g.kit.shots.main, t: 0, n: 1 }; } }], ...(SETS.title.demo || {}) }] });
  g.script = {};
  queue(async () => { if (id !== run) return; await stage.load(g); if (id === run) { demo = g; stage.extra.push(dt => { const s = g.cam.shot; if (s.t > s.dur) { s.t = 0; [s.pos, s.to] = [s.to, s.pos]; } }); } }).catch(e => console.warn(e));
}
function drop() { run++; link.leave(); voices.stop(); if (game) audio.stopAll?.(); stage?.silence(); game = null; result = null; loadingNow = false; ghosts.clear(); audio.pause?.(false); }
function toTitle() { autosave(); const was = !!game; drop(); if (was) demo = null; if (demo) demo.music = 'title'; progress.menu(); refresh(); show('title'); focus('play'); audio.music('title', { fade: 1.5 }); startDemo(); }
function refresh() {
  const d = progress.data, c = CHAPTERS[clamp(d.ch, 0, CHAPTERS.length - 1)], on = Save.started(d) || book.on;
  $('playlabel').textContent = on ? 'Continue' : 'Begin'; $('playsub').textContent = `${c.n}. ${c.title}`;
  $('chapsub').textContent = `${CHAPTERS.length} chapters, all open`;
  $('record').textContent = on ? describe(d) : '';
  $('m-live').setAttribute('aria-checked', String(prefs.live)); $('m-solo').setAttribute('aria-checked', String(!prefs.live));
  document.body.dataset.cleared = Save.countDone(d);
}
const describe = d => `${Save.countDone(d)}/${CHAPTERS.length} chapters · ${CHAPTERS[clamp(d.ch, 0, CHAPTERS.length - 1)].title}`;
const KIND = { tune: 'Tuning', shape: 'Shaping', oppose: 'Resistance', fight: 'Combat', clash: 'Clash', duel: 'Duel', sneak: 'Stealth', chase: 'Chase', follow: 'Pursuit', find: 'Investigation', solve: 'Deduction', maze: 'Puzzle', travel: 'Journey', rhythm: 'Performance', watch: 'Witness', balance: 'Nerve' };
function openSelect() {
  const at = game && !isShift() ? ci : progress.data.ch;
  if (game) { autosave(); drop(); demo = null; progress.menu(); startDemo(); }
  show('select');
  const d = progress.data, box = $('chaplist'); box.textContent = ''; $('selcount').textContent = `${Save.countDone(d)} / ${CHAPTERS.length}`;
  let ol, act = 0;
  CHAPTERS.forEach((c, i) => {
    const ch = STORY[c.id]; if (!ch) return;
    if (c.act !== act) { act = c.act; ol = el('ol'); box.append(el('h3', '', `Act ${['', 'I', 'II', 'III', 'IV'][act]} · ${ACTS[act]}`), ol); }
    const kinds = [...new Set(ch.scenes.flatMap(s => s.beats.map(b => KIND[b.k])).filter(Boolean))];
    kinds.sort((a, b) => Object.values(KIND).indexOf(a) - Object.values(KIND).indexOf(b));
    const li = el('li', (Save.isDone(d, i) ? 'done ' : '') + (i === d.ch && Save.started(d) ? 'here' : '')), b = el('button'); b.dataset.ch = i;
    b.append(el('em', '', String(c.n)), el('b', '', c.title), el('small', '', c.blurb), el('i', '', kinds.slice(0, 3).join(' · ')));
    b.onclick = () => { audio.sfx('uiOk'); launch(i); }; li.append(b);
    if (ch.scenes.length > 1) {
      const row = el('div', 'scenes');
      ch.scenes.forEach((s, j) => { const sb = el('button', '', s.name || SETS[s.set]?.name || `Scene ${j + 1}`); sb.onclick = () => launch(i, j); sb.setAttribute('aria-label', `${c.title}, scene ${j + 1}: ${sb.textContent}`); row.append(sb); });
      li.append(row);
    }
    ol.append(li);
  });
  box.querySelector(`[data-ch="${at}"]`)?.scrollIntoView({ block: 'center' }); focus('back');
}

// ---------------------------------------------------------------- flow
function autosave() {
  const g = game; if (!g || AUTO || isShift() || g.ended || result) return;
  const bt = clamp(g.bi, 0, 255);
  progress.checkpoint(Save.mark(progress.data, ci, g.si, bt));
  book.on = true; book.flags = g.flags; book.at = { ch: ci, sc: g.si, bt, score: g.score, soul: g.soul, found: [...g.found], stats: g.stats };
  if (g.notes.length) { const n = book.notes[g.chapter.id] ||= []; for (const x of g.notes) if (!n.some(y => y.title === x.title)) n.push(x); }
  keepBook();
}
function carryOn() { const d = progress.data, a = book.at; launch(clamp(d.ch, 0, CHAPTERS.length - 1), d.sc, d.bt, a && a.ch === d.ch && a.sc === d.sc ? a : null); }

function launch(i, sc = 0, bt = 0, from = null) {
  while (i < CHAPTERS.length && !STORY[CHAPTERS[i].id]) i++;
  if (i >= CHAPTERS.length) return ending();
  drop(); demo = null; ci = i; const c = CHAPTERS[i];
  show('loading'); loading(true, `Chapter ${c.n}`, c.title);
  const flags = { ...(book.flags || {}) }; if (!from) for (const k in flags) if (k.startsWith(`soul.${c.id}`)) delete flags[k];
  const g = game = newGame(); g.botSkip = QUICK;
  try { g.start(STORY[c.id], { scene: sc, beat: bt, flags }); } catch (e) { console.error(e); return fail('This chapter could not start.'); }
  if (from) { g.score = +from.score || 0; g.soul = +from.soul || 0; g.found = new Set(from.found || []); Object.assign(g.stats, from.stats || {}); for (const s of g.secrets) s.taken = g.found.has(s.id); }
  g.resumed = sc > 0 || bt > 0; g.cont = !!from;
  if (!AUTO) progress.start(ECHO);
  enterScene(QUICK ? null : voices.load(c.id));
}
function launchShift() {
  drop(); demo = null; show('loading'); loading(true, 'Co-operative', 'Midnight Shift');
  game = newGame({ seed: 1 + Math.floor(Math.random() * 1e6) }); game.start(shiftChapter);
  enterScene(QUICK ? null : voices.load('shift'));
}
function enterScene(wait) {
  const g = game, id = run; loadingNow = true; input.on = false; input.clear(); ghosts.clear();
  const slow = setTimeout(() => { if (id === run && loadingNow) loading(true, isShift() ? 'Co-operative' : `Chapter ${CHAPTERS[ci].n}`, g.scene.name || g.kit.def.name || ''); }, 500);
  queue(async () => {
    if (id !== run) return;
    audio.preload?.({ music: g.music ? [g.music] : [], ambience: g.amb ? [g.amb] : [] })?.catch?.(() => {});
    try { await Promise.all([stage.load(g), wait]); } catch (e) { console.error(e); clearTimeout(slow); if (id === run) fail('This scene failed to load. Check your connection and try again.'); return; }
    clearTimeout(slow); if (id !== run) return;
    loadingNow = false; acc = 0; last = performance.now(); hud.reset();
    const first = screen === 'loading';
    if (screen !== 'paused') { show('play'); if (!first) { input.mode = mode(g); input.resume(); } } else input.on = false;
    loading(false);
    document.body.dataset.runs = +(document.body.dataset.runs || 0) + 1;
    const place = g.scene.name || g.kit.def.name || '';
    $('bookbtn').hidden = isShift();
    if (isShift()) { hud.text('where', 'Midnight Shift'); hud.banner('Co-operative', 'Midnight Shift', 'Hold the district', 3); }
    else {
      const c = CHAPTERS[ci]; hud.text('where', `${c.n}. ${c.title}`);
      if (first && (g.si === 0 || g.resumed)) hud.banner(`Chapter ${c.n}`, c.title, g.cont ? 'Continuing where you left off' : place, QUICK ? 0.3 : 3.5);
      else if (place) hud.banner(c.title, place, g.me ? `as ${g.me.label}` : '', QUICK ? 0.2 : 2.5);
      autosave();
      const nx = CHAPTERS[ci + 1]; if (nx && !QUICK && g.si === g.chapter.scenes.length - 1) setTimeout(() => game === g && voices.fetch(nx.id), 4000);
    }
    // a line begun before the scene was ready starts over
    if (g.line) { g.line.t = 0; const d = g.o.voice?.dur(g.line.l); if (d) { g.line.dur = d; g.line.voiced = true; } g.o.voice?.say(g.line.l); }
    if (prefs.live && !link.src) connect();
    taught(g);
  });
}

function pause() {
  if (screen !== 'play' || !game || loadingNow) return;
  const others = isShift() ? [] : [...link.peers.values()].filter(p => p.s.s !== here());
  autosave(); if (isShift()) game.task.detach(); link.leave(); voices.pause(); audio.pause?.(true);
  $('pkick').textContent = isShift() ? 'Midnight Shift' : `Chapter ${CHAPTERS[ci].n} · ${CHAPTERS[ci].title}`;
  $('pnote').textContent = [game.goal, isShift() || AUTO ? '' : 'Your place is saved.'].filter(Boolean).join(' · ');
  $('follow').replaceChildren(...others.slice(0, 3).map(p => { const [c, s] = [p.s.s >> 4, p.s.s & 15]; const b = el('button', '', `Join ${p.name}: ${CHAPTERS[c]?.title || ''}`); b.onclick = () => launch(c, s); return b; }));
  $('skipstep').hidden = isShift(); $('book2').hidden = isShift(); $('restart').textContent = isShift() ? 'Start again' : 'Restart scene';
  show('paused'); focus('resume');
}
function resume() { if (screen !== 'paused') return; show('play'); last = performance.now(); acc = 0; voices.resume(); audio.pause?.(false); if (prefs.live) connect(); }

function finish() {
  const g = game, c = CHAPTERS[ci], score = Math.min(g.score, NET.maxScore), d = progress.data;
  if (!AUTO) {
    if (g.notes.length) { const n = book.notes[c.id] ||= []; for (const x of g.notes) if (!n.some(y => y.title === x.title)) n.push(x); }
    book.flags = g.flags; book.at = null; keepBook();
    progress.finish(!prefs.assist ? score : null, Save.record(d, ci, score, g.stats.memories, g.soul || 0, CHAPTERS.length));
  }
  net.c++; link.flush();
  const total = g.chapter.scenes.reduce((n, s) => n + (s.secrets?.length || 0), 0), nx = CHAPTERS[ci + 1];
  showResult({ kick: `Chapter ${c.n} complete`, title: c.title, score, rows: [['Acts of will', g.stats.tuned || ''], ['Memories found', total ? `${g.stats.memories} of ${total}` : ''], ['Second attempts', g.stats.fails || ''], ['Your choices', g.soul > 0 ? 'Merciful' : g.soul < 0 ? 'Ruthless' : '']], next: nx ? `Next: ${nx.title}. ${nx.blurb}` : 'The night is over.', go: nx ? 'Continue' : 'Finish', quit: 'Chapters' });
}
function showResult(r) {
  result = { ...r, t: 0 }; $('rkick').textContent = r.kick; $('rtitle').textContent = r.title; $('rnext').textContent = r.next; $('rgo').textContent = r.go; $('rquit').textContent = r.quit;
  $('rstats').replaceChildren(...r.rows.filter(x => x[1] !== '').flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]));
  $('result').dataset.score = r.score; $('rscore').textContent = '0';
  if (isShift()) { $('result').hidden = false; input.on = false; input.clear(); $('touch').hidden = true; hud.clear(); document.body.dataset.screen = 'result'; }
  else { link.leave(); show('result'); }
  focus('rgo');
}
function onward() {
  if (!result) return;
  if (isShift()) { closeShift(); const t = game.task; if (!t.link && !t.w.live) t.w.end = t.clock; return; }
  if (ci + 1 < CHAPTERS.length) launch(ci + 1); else ending();
}
function closeShift() { result = null; $('result').hidden = true; show('play'); }
function ending() {
  drop(); demo = null; progress.menu(); const d = progress.data;
  $('etext').textContent = d.soul >= 540 ? 'They gave you a killer\'s past and you answered with mercy. Whatever a soul is, you kept yours.' : d.soul <= 460 ? 'You broke their hold by force, and the city remembers how. The morning is yours to spend more gently.' : 'The memories were false. What you chose was not.';
  $('estats').replaceChildren(...[['Chapters completed', `${Save.countDone(d)} / ${CHAPTERS.length}`], ['Total score', fmt(d.total)], ['Memories found', fmt(d.mem)]].flatMap(([k, v]) => [el('dt', '', k), el('dd', '', v)]));
  show('ending'); audio.music('dawn', { fade: 2 }); focus('eshift'); startDemo('dawn');
}

// ---------------------------------------------------------------- other strays
const here = () => (ci << 4) | Math.min(15, game?.si || 0);
const net = { d: 0, c: 0, k: 0, o: 0 };
let aidCd = 0, surge = 0;
const ghosts = new Map();
const echoSrc = {
  base(s) { Object.assign(net, { d: s?.d || 0, c: s?.c || 0, k: s?.k || 0, o: 0 }); },
  state() {
    const g = game; if (!g || isShift()) return null; const me = g.me, t = g.task; let m = 0;
    if (t?.items && !t.sub) for (const it of t.items) if (it.done && it.i < 16) m |= 1 << it.i;
    const a = !me || !me.show || me.ride || !t?.free ? ACT.hidden : g.tuner.active ? ACT.tune : me.speed > 3 ? ACT.run : me.speed > 0.3 ? ACT.walk : ACT.idle;
    return { s: here(), i: clamp(g.bi, 0, 255), m, ...enc(me ? me.p : [0, 0, 0], me ? me.yaw : 0, a), ...net };
  },
};
function connect() { if (!game || TRAILER) return; if (isShift()) link.attach(game.task, SHIFT); else link.attach(echoSrc, ECHO); }
function steady(k = 1) { const g = game; if (!g) return; g.tuner.will = F.willMax; g.health = Math.min(F.healthMax, g.health + 40 * k); surge = 15 * k; if (g.task?.left > 0 && g.task.b.limit) g.task.left += 8; if (g.task && 'alert' in g.task) g.task.alert = 0; }
function aid() {
  if (!game || isShift() || screen !== 'play' || !link.live) return;
  const t = link.world.tremor;
  if (t.live && !t.by.includes(link.seat)) { net.o = t.n; link.flush(); hud.feed('You stand against the tremor'); audio.sfx('tuneShield'); return; }
  if (aidCd > 0 || !link.peers.size) return;
  net.k++; aidCd = NET.aidMs / 1000; link.flush(); hud.feed('You lend your will'); audio.sfx('tuneLift');
}
const hooks = {
  status: s => { if (s !== 'live' && isShift()) game.task?.detach(); },
  world: (w, old) => {
    if (!game) return;
    if (isShift()) { if (link.mode !== SHIFT) return; if (game.task.link) game.task.w = w; else game.task.attach(link, w); return; }
    if (!old) return;
    if (w.aids > old.aids && w.aidBy !== link.seat) { steady(); hud.feed(`${link.peers.get(w.aidBy)?.name || 'A stray'} lends you will`); audio.sfx('tuneLift'); }
    if (w.surges > old.surges) { steady(2); hud.feed('Shared will surges through every stray'); }
    if (w.tremor.live && !old.tremor.live) { hud.feed(`The machines stir. ${w.tremor.need} must resist.`); audio.sfx('rumble'); game.shake(0.4); }
    if (!w.tremor.live && old.tremor.live) { hud.feed(w.tremor.held ? 'Together you held the tremor off' : 'The tremor passes through you'); if (w.tremor.held) game.score += 100; }
  },
  join: p => hud.feed(`${p.name} is awake in the city`),
  part: p => hud.feed(`${p.name} has slipped away`),
  move: p => { if (!isShift() && p.s.s === here()) hud.feed(`${p.name} is here with you`); },
};
function peersHere() { if (!link.live || !game) return []; return [...link.peers.values()].filter(p => (isShift() ? true : p.s.s === here() && p.act !== ACT.hidden)); }
function syncGhosts(list) {
  const g = game;
  for (const p of list) {
    let a = ghosts.get(p.id);
    if (!a) { a = new Actor('@' + p.id, p.id % 2 ? 'stray' : 'stray2'); a.driven = true; a.ghost = true; a.place([p.x, p.y, p.z], p.ry); ghosts.set(p.id, a); g.actors.set(a.id, a); }
    if (Math.hypot(a.p[0] - p.x, a.p[2] - p.z) > 10) a.warped++;
    a.p[0] = p.x; a.p[1] = p.y; a.p[2] = p.z; a.yaw = p.ry; a.speed = p.speed; a.walkGait = p.speed > 3 ? 'run' : 'walk';
    a.tuning = p.act === ACT.tune ? 1 : 0; a.overlay = p.act === ACT.tune ? 'tune' : null;
    if (p.act === ACT.strike && a.was !== ACT.strike) stage.handle({ type: 'act', a, name: 'tuneBurst' }); a.was = p.act;
  }
  for (const [id, a] of ghosts) if (!list.some(p => p.id === id)) { g.actors.delete(a.id); ghosts.delete(id); }
}
let netT = 0;
function social(dt) {
  const g = game; link.update(dt); aidCd -= dt; surge -= dt;
  const list = peersHere(); syncGhosts(list);
  g.tuner.extra = clamp((surge > 0 ? 0.6 : 0) + list.length * 0.25, 0, 1);
  if ((netT -= dt) > 0) return; netT = 0.25;
  const s = link.status, n = link.peers.size;
  hud.text('net', !prefs.live ? 'Solo' : s === 'live' ? `Live · ${n + 1}` : s === 'off' ? 'Offline' : s === 'retrying' ? 'Reconnecting' : 'Connecting');
  hud.cls('net', 'live', s === 'live'); hud.data('peers', n); hud.data('ghosts', list.length);
  const w = link.world, on = s === 'live' && n > 0 && w && !isShift(); hud.vis('party', on);
  if (isShift() && !g.task.link && link.live && w && link.mode === SHIFT) g.task.attach(link, w);
  if (!on) return;
  hud.bar('partybar', w.will / NET.willGoal);
  const key = [...link.peers.values()].map(p => p.id + ':' + p.s.s).join() + here();
  if (key !== social.key) { social.key = key; $('roster').replaceChildren(...[...link.peers.values()].map(p => { const li = el('li', p.s.s === here() ? 'here' : ''); li.append(el('span', '', p.name), el('span', '', p.s.s === here() ? 'here' : `Ch. ${(p.s.s >> 4) + 1}`)); return li; })); }
  const t = w.tremor, done = t.live && (t.by.includes(link.seat) || net.o === t.n), k = input.device === 'keys' ? ` (${keyName(prefs.keys.aid[0])})` : '';
  hud.cls('aid', 'urgent', t.live && !done);
  hud.text('aid', t.live ? (done ? `Resisting ${t.by.length}/${t.need}` : `Resist${k}`) : aidCd > 0 ? `Ready in ${Math.ceil(aidCd)}` : `Lend will${k}`);
  // what a companion uncovers in the same search is shared
  const task = g.task;
  if (task?.items && task.need > 1 && !task.sub && !g.locked) for (const p of list) if (p.s.i === g.bi && p.s.m) for (const it of task.items) if (!it.done && !it.opt && it.i < 16 && p.s.m & (1 << it.i) && task.open(it) && task.count < task.need - 1) { it.done = true; if (it.take && g.things[it.at]) g.exec({ hide: it.at }); g.runNow(it.cmds); hud.feed(`${p.name} found: ${it.label}`); }
}

// ---------------------------------------------------------------- loop
const seen = new Set();
function taught(g) {
  if (!prefs.hints || AUTO || !g.task) return hud.hint('');
  const h = hintFor(g, input.device), k = g.task.b.k + (g.task.b.kind || '') + (g.gift);
  hud.hint(h, g.task.b.hint || !seen.has(k) ? 8 : 3.5); if (h) seen.add(k);
}
function handle(g, e) {
  stage.handle(e);
  switch (e.type) {
    case 'beat': taught(g); autosave(); break;
    case 'deed': net.d++; hud.hint(''); break;
    case 'clue': hud.clue(e.title, e.text); break;
    case 'memory': hud.feed(`Memory recovered: ${e.title}`); break;
    case 'hurt': input.rumble(0.7, 140); break;
    case 'tuneStart': input.rumble(0.3, 60); break;
    case 'fail': voices.stop(); input.rumble(0.8, 200); break;
    case 'line': if (g.cam.talk) for (const l of g.cam.talk.lines.slice(g.cam.talk.i + 1, g.cam.talk.i + 3)) voices.clip(l.key); break;
    case 'leave': voices.stop(); break;
    case 'end': finish(); break;
    case 'round': if (result) closeShift(); if (!AUTO) progress.start(SHIFT); if (e.n > 1) hud.banner(`Night ${e.n}`, 'Midnight again', 'Hold the district', 2.5); break;
    case 'front': hud.feed(e.saved ? 'A building holds' : 'A building is lost to the machines'); break;
    case 'roundEnd':
      if (!AUTO) progress.finish(e.score > 0 ? e.score : null, Save.recordShift(progress.data, e.score));
      showResult({ kick: e.won ? 'The clocks start again' : 'The district has fallen', title: e.won ? 'You held' : 'Remade', score: e.score, rows: [['Held by you', e.held], ['Held in all', e.saved], ['Lost', e.lost]], next: 'Another midnight is coming.', go: 'Carry on', quit: 'Main menu' });
      break;
  }
}
function mode(g) {
  const t = g.task; if (!t) return '';
  if (g.choice) return 'choose';
  if (t.b.k === 'cut' || t.sub || t.b.k === 'choose') return 'talk';
  if (t.b.k === 'watch') return 'watch';
  if (t.b.k === 'travel') return 'drive';
  return t.moves ? 'fixed' : 'walk';
}
function controls(g) {
  const m = mode(g), t = g.task, touch = input.device === 'touch';
  if (m !== input.mode) { const keepMove = ['walk', 'fixed', 'drive'].includes(m) && ['walk', 'fixed', 'drive'].includes(input.mode); input.mode = m; if (!keepMove) input.clear(); }
  input.shaping = !!g.tuner.held && !g.tuner.held.spec.guided && t?.handles && (t.b.k === 'shape' || (t.b.k === 'shift' && !t.holding) || t.b.k === 'go' || t.b.k === 'custom');
  const p = hud.p; input.primary = p?.key === 'tune' || ['tune', 'shape', 'oppose', 'clash'].includes(t?.b.k) ? 'tune' : 'use';
  document.body.classList.toggle('touch', touch);
  const on = touch && screen === 'play' && !result && ['walk', 'fixed', 'drive', 'watch'].includes(m);
  hud.vis('touch', on); hud.cls('hud', 'ctl', on);
  if (!on) return;
  $('touch').dataset.mode = m; const k = t.b.k;
  const fighty = k === 'fight' || k === 'duel' || k === 'shift';
  const useL = k === 'shape' || k === 'oppose' ? (t.heaving ? (k === 'shape' ? 'Heave' : 'Counter') : m === 'fixed' ? '' : 'Use') : k === 'clash' && t.heaving ? 'Counter' : k === 'watch' ? 'Watch' : fighty ? (t.b.noStrike ? '' : k === 'duel' ? 'Hurl' : 'Strike') : k === 'clash' ? 'Push' : k === 'rhythm' ? 'Tap' : k === 'maze' ? 'Enter' : k === 'travel' ? (t.boat ? 'Row' : '') : m === 'fixed' ? (p?.key === 'use' ? 'Act' : '') : 'Use';
  const tuneL = ['watch', 'rhythm', 'maze', 'balance', 'sneak', 'chase'].includes(k) ? '' : GIFT[g.gift];
  const jumpL = g.me?.fly ? 'Rise' : t.dodge ? 'Dodge' : g.canJump && m === 'walk' ? 'Jump' : '';
  for (const [id, l, a] of [['t-use', useL, 'use'], ['t-tune', tuneL, 'tune'], ['t-jump', jumpL, 'jump']]) {
    hud.vis(id, l); const s = $(id).lastElementChild; if (l && s.textContent !== l) s.textContent = l; hud.cls(id, 'hot', p?.key === a || (a === 'use' && !!t.heaving));
  }
  hud.vis('stickzone', !(m === 'watch' && !t.b.any) && !(m === 'fixed' && ['tune', 'rhythm', 'clash'].includes(k)));
}
const perf = { t: 0, n: 0, good: 0 };
function adapt(raw) {
  if (prefs.quality !== 'auto' || Q.has('q')) return;
  perf.t += raw; perf.n++; if (perf.t < 3) return;
  const fps = perf.n / perf.t; perf.t = perf.n = 0; let s = scale;
  if (fps < (coarse ? 26 : 40) && s > 0.6) { s = Math.max(0.6, s - 0.1); perf.good = 0; } else if (fps > 55 && s < 1 && ++perf.good > 3) { s = Math.min(1, s + 0.05); perf.good = 0; }
  if (s !== scale) { scale = s; resize(); }
}
function pilot(g) {
  const i = botInput(g);
  if (!QUICK) { i.next = false; i.skip = false; if (g.choice && g.beatT < 1.5) i.pick = -1; }
  else if (g.failed && g.fails > 2) { g.skip(); return blankInput(); }
  return i;
}
function step(g, inp) {
  const n = g.sceneN; g.update(1 / F.stepHz, inp);
  if (g.sceneN !== n) { g.events = g.events.filter(e => e.type === 'loop'); return false; }
  return true;
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, 0.1);
  input.poll(dt);
  if (result) { result.t += dt; const u = Math.min(1, result.t / 0.8); hud.text('rscore', fmt(result.score * (1 - (1 - u) ** 3))); }
  if (demo && !game && stage.g === demo) { demo.update(dt); demo.events.length = 0; stage.frame(dt, null, innerWidth / innerHeight); noPost(); return; }
  const g = game;
  if (!g || loadingNow || screen !== 'play' || stage.g !== g) return;
  const h = 1 / F.stepHz; acc += (QUICK ? Math.min(raw, 0.5) * 8 : dt);
  let n = 0, inp = null; const look = { lx: 0, ly: 0 };
  while (acc >= h && n++ < (QUICK ? 400 : 8)) {
    inp = result && !isShift() ? blankInput() : AUTO ? pilot(g) : input.read(h); acc -= h; look.lx += inp.lx; look.ly += inp.ly;
    const same = step(g, inp);
    const ev = g.events; g.events = []; for (const e of ev) handle(g, e);
    if (game !== g) return;
    if (!same) { hud.clear(); enterScene(); return; }
    if (screen !== 'play') return;
  }
  if (acc > h * 8) acc = 0;
  if (g.task && g.beatT > F.hintAfterSec && !g.task.late && g.task.free) { g.task.late = true; hud.hint(hintFor(g, input.device) || 'Follow the golden marker. You can skip ahead from the pause menu.', 6); }
  social(dt);
  hud.data('ch', isShift() ? 'shift' : ci); hud.data('scene', g.si); hud.data('beat', g.bi); hud.data('task', g.task?.b.k || ''); hud.data('mode', input.mode); hud.data('score', g.score); hud.data('voiced', voices.played);
  controls(g);
  stage.frame(g.stopT > 0 ? 0 : g.slow > 0 ? dt * F.slowMoScale : dt, look, innerWidth / innerHeight); noPost();
  hud.update(g, dt, input.device, stage, peersHere());
  adapt(raw);
}
function noPost() { if ((!R.q.post && !R.tune) || R.noFade) { const f = stage.post.fade || 0; if (f !== noPost.f) { noPost.f = f; $('veil').style.opacity = f.toFixed(2); } } }

// ---------------------------------------------------------------- notebook, settings, guide
function openBook() {
  const s = $('bchap'); if (!s.children.length) CHAPTERS.forEach((c, i) => { const o = el('option', '', `${c.n}. ${c.title}`); o.value = i; s.append(o); });
  s.value = game && !isShift() ? ci : clamp(progress.data.ch, 0, CHAPTERS.length - 1); fillBook(); $('dlg-book').showModal();
}
function fillBook(all) {
  const i = +$('bchap').value, c = CHAPTERS[i], b = $('bbody'); b.textContent = ''; b.scrollTop = 0;
  b.append(el('p', 'note', c.blurb));
  const notes = [...(book.notes[c.id] || [])]; if (game?.chapter.id === c.id) for (const x of game.notes) if (!notes.some(y => y.title === x.title)) notes.push(x);
  if (notes.length) { b.append(el('h3', '', 'Clues and memories')); for (const x of notes) { const p = el('p', 'entry'); p.append(el('b', '', x.title), x.text); b.append(p); } }
  if (all === true || Save.isDone(progress.data, i)) {
    b.append(el('h3', '', 'What was said'));
    for (const L of Object.values(lines(c.id))) for (const l of L) { const p = el('p'); p.append(el('b', '', STORY[c.id]?.names?.[l.who] ?? (CAST[l.who]?.[0] || VOICES[l.who] || '')), l.text); b.append(p); }
  } else { const r = el('button', '', 'Show everything said in this chapter'); r.onclick = () => fillBook(true); b.append(el('p', 'note', notes.length ? '' : 'Nothing noted here yet.'), r); }
}
function buildOpts() {
  const o = $('opts'); o.textContent = '';
  const row = (l, c) => { const r = el('label', 'opt'); r.append(el('span', '', l), c); o.append(r); return c; };
  const set = (k, v) => { prefs[k] = v; keep(); apply(); };
  const range = (k, l, min = 0, max = 1, st = 0.05) => { const i = row(l, el('input')); Object.assign(i, { type: 'range', min, max, step: st, value: prefs[k], id: 'o-' + k }); i.oninput = () => set(k, +i.value); };
  const tog = (k, l) => { const b = row(l, el('button', '', prefs[k] ? 'On' : 'Off')); b.id = 'o-' + k; b.setAttribute('aria-pressed', prefs[k]); b.onclick = e => { e.preventDefault(); set(k, !prefs[k]); b.textContent = prefs[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', prefs[k]); }; };
  o.append(el('h3', '', 'Sound')); range('voice', 'Voices'); range('music', 'Music'); range('sfx', 'Effects'); tog('muted', 'Mute');
  o.append(el('h3', '', 'Story')); tog('subs', 'Subtitles'); tog('sounds', 'Captions for sounds'); range('text', 'Text size', 0.85, 1.4); tog('hints', 'Hints'); tog('assist', 'Story mode: gentler, guided tuning');
  o.append(el('h3', '', 'Picture'));
  const s = row('Graphics quality', el('select')); s.id = 'o-quality';
  for (const l of LEVELS) if (l !== 'min' || prefs.quality === 'min') { const op = el('option', '', l === 'auto' ? `Automatic (${autoQ})` : l[0].toUpperCase() + l.slice(1)); op.value = l; s.append(op); }
  s.value = prefs.quality; s.onchange = () => { set('quality', s.value); autosave(); const u = new URL(location.href); u.searchParams.delete('q'); if (game && !isShift()) { u.searchParams.set('resume', '1'); u.searchParams.delete('ch'); } location.href = u.href; };
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Distortion');
  o.append(el('h3', '', 'Controls')); range('sens', 'Look sensitivity', 0.3, 2.5, 0.1); tog('invert', 'Invert look'); tog('toggle', 'Press once to tune instead of holding'); tog('rumble', 'Vibration');
  if (!coarse) {
    o.append(el('h3', '', 'Keys'));
    for (const [a, l] of ACTIONS) { const b = row(l, el('button', '', prefs.keys[a].map(keyName).join(' / '))); b.onclick = e => { e.preventDefault(); b.textContent = 'Press a key'; input.capture = code => { if (code !== 'Escape') { for (const k in prefs.keys) if (k !== a) { const f = prefs.keys[k].filter(x => x !== code); prefs.keys[k] = f.length ? f : prefs.keys[a]; } prefs.keys[a] = [code]; keep(); } buildOpts(); }; }; }
    row('Default keys', el('button', '', 'Reset')).onclick = e => { e.preventDefault(); prefs.keys = structuredClone(KEYS); keep(); buildOpts(); };
  }
}
function buildHelp() {
  const k = a => keyName(prefs.keys[a][0]);
  const rows = [['', 'Keyboard', 'Touch', 'Gamepad'], ['Move', ['up', 'left', 'down', 'right'].map(k).join(' '), 'Left thumb', 'Left stick'], ['Look', `Drag mouse, ${k('lookL')} ${k('lookR')}`, 'Drag right side', 'Right stick'], ['Interact, strike', `${k('use')} or click`, 'Use', 'A'], ['Tune, focus', `Hold ${k('tune')} or right mouse`, 'Hold Tune', 'X / RT'], ['Jump, dodge', k('jump'), 'Jump', 'B'], ['Run', k('run'), 'Push far', 'RB'], ['Lend will', k('aid'), 'Lend will', 'D-pad up'], ['Skip scene', k('skip'), 'Skip', 'Y'], ['Notebook', k('journal'), 'Book', 'Back'], ['Pause', k('pause'), 'Pause', 'Start']];
  $('helptable').replaceChildren(...rows.map((r, i) => { const tr = el('tr'); tr.append(...r.map(c => el(i ? 'td' : 'th', '', c))); return tr; }));
}

function menu(a, i) {
  if (document.querySelector('dialog[open]')) return;
  const root = result ? $('result') : screen === 'play' ? $('choice') : $(screen === 'paused' ? 'pausemenu' : screen);
  if (a === 'nav' || a === 'ok') {
    const bs = [...(root?.querySelectorAll('button') || [])].filter(b => !b.disabled && b.getClientRects().length), at = bs.indexOf(document.activeElement);
    if (a === 'nav') bs[at < 0 ? 0 : (at + i + bs.length) % bs.length]?.focus(); else (bs[at] || bs[0])?.click();
    return;
  }
  if (a === 'back') { if (screen === 'paused') resume(); else if (screen === 'select') toTitle(); return; }
  if (a === 'pause') pause(); else if (a === 'aid') aid(); else if (a === 'journal' && !isShift()) { pause(); openBook(); }
}
function bind() {
  const on = (id, f) => { $(id).onclick = e => { audio.sfx('uiOk', { vol: 0.6 }); f(e); }; };
  on('play', carryOn); on('chapters', openSelect); on('shift', launchShift); on('eshift', launchShift); on('back', toTitle); on('ehome', toTitle);
  on('m-live', () => { prefs.live = true; keep(); refresh(); }); on('m-solo', () => { prefs.live = false; keep(); refresh(); });
  for (const s of ['', '2']) { on('settings' + s, () => { buildOpts(); $('dlg-settings').showModal(); }); on('help' + s, () => { buildHelp(); $('dlg-help').showModal(); }); on('book' + s, openBook); }
  $('bchap').onchange = () => fillBook();
  for (const d of document.querySelectorAll('dialog')) { d.querySelector('[data-close]').onclick = () => d.close(); d.addEventListener('close', () => { input.capture = null; }); }
  on('pause', pause); on('bookbtn', () => menu('journal')); on('resume', resume); on('quit', toTitle); on('tochapters', openSelect);
  on('restart', () => (isShift() ? launchShift() : launch(ci, game.si)));
  on('skipstep', () => { resume(); voices.stop(); game.skip(); });
  on('rgo', onward); on('rquit', () => (isShift() ? toTitle() : openSelect()));
  $('aid').onclick = () => { aid(); $('aid').blur(); netT = 0; };
  $('next').onclick = () => { input.tap('next'); $('next').blur(); }; $('skip').onclick = () => { input.tap('skip'); $('skip').blur(); };
  hud.onPick = i => { input.pickI = i; };
  input.menu = menu;
  const hide = () => { input.clear(); autosave(); if (!AUTO) pause(); };
  addEventListener('pagehide', hide); document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
}

async function boot() {
  try {
    const [{ createAudio }, content] = await Promise.all([import('../audio/index.js'), import('../story/content.js')]);
    autoQ = TRAILER ? 'high' : pickQuality();
    audio = createAudio({ capture: TRAILER, quality: quality(), onCaption: c => { if (prefs.sounds && screen === 'play') hud.heard(c); } }); SETS = content.sets; STORY = content.story;
    hud = new Hud(prefs); input = new Input($('scene'), prefs); input.bindTouch($('touch')); voices = new Voices(); link = new Link(hooks);
    try { await makeStage(); } catch (e) { console.error(e); return fail('Dark City needs WebGL 2. Try a current browser with hardware acceleration on.'); }
  } catch (e) { console.error(e); return fail('The game failed to load. Check your connection and try again.'); }
  resize(); addEventListener('resize', resize);
  if (TRAILER) { const { install } = await import('./trailer.js'); $('loading').hidden = true; document.body.dataset.screen = 'trailer'; return install({ R, stage, audio, voices, hud, SETS, STORY, Game, lines, botInput }); }
  session = audioSession({ muted: prefs.muted, connect: (ctx, out) => { audio.attach(ctx, out); voices.attach(ctx, out); apply(); stage.silence(); if (game?.line && !QUICK) { const d = voices.dur(game.line.l); if (d) { Object.assign(game.line, { t: 0, dur: d, voiced: true }); voices.say(game.line.l); } } else if (!game) audio.music('title', { fade: 2 }); } });
  apply(); bind();
  try { const m = await import('../../../progress.js'); progress = m.createProgress('dark-city', { initial: Save.blank(), valid: Save.validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  window.DC = { get game() { return game; }, get screen() { return screen; }, get save() { return progress.data; }, get demo() { return demo; }, stage, R, input, hud, link, voices, audio, prefs, launch, launchShift, autosave, STORY, SETS, CHAPTERS, F, botInput };
  const ch = Q.get('ch');
  if (ch) launch(Math.max(0, CHAPTERS.findIndex(c => c.id === ch || c.n === +ch)), +Q.get('s') || 0, +Q.get('b') || 0);
  else if (Q.has('shift')) launchShift();
  else if (Q.has('resume')) { history.replaceState(null, '', location.pathname); carryOn(); }
  else { toTitle(); loading(false); if (!QUICK) voices.fetch(CHAPTERS[clamp(progress.data.ch, 0, CHAPTERS.length - 1)].id); }
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [ECHO]: 'Best chapter', [SHIFT]: 'Best Midnight Shift' }, describe, apply: (_, reset) => { if (reset) { book = { flags: {}, notes: {}, heard: {} }; keepBook(); } refresh(); }, formatScore: fmt, ready: c => link.setClient(c) });
  const off = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  setTimeout(off, progress.mount ? 8000 : 0);
}
boot();
