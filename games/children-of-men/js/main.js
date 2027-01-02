// Boot, screens, flow between scenes and the main loop.
import { T } from './core/tuning.js';
import { Director, autopilot } from './core/director.js';
import { Run, runPilot, RUNNERS } from './core/run.js';
import { clamp } from './core/world.js';
import { CHAPTERS, SCENES, sceneIndex, bookOf, blank, validSave, isDone, countDone, resumeAt, started, bookmarkFor, mark as markSave, record, recordRun, describe, kindsOf, diary, speaker } from './campaign.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link } from './live.js';
import { MODE, RUN, NET, ACT, EV, actOf, mask } from './net.js';
import { Sound } from './audio.js';
import { Voices } from './voice.js';
import { Hud, hintFor } from './hud.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: an autopilot hurries through the story for automated tests. Nothing is recorded or voiced.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'children-of-men.prefs-v1', MARK = 'children-of-men.bookmark-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', voice: 1, music: 0.7, sfx: 0.8, muted: false, subs: true, captions: false, auto: true, assist: false, hints: true, text: 1,
  shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.3 : 1, rumble: true, invert: false, sens: 1, toggleRun: false, live: true, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };
let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };

// ---------------------------------------------------------------- state
let V, S, view, stage, hud, input, sound, voices, link;
let game = null, demo = null, screen = 'loading', autoQ = 'high';
let acc = 0, last = 0, runId = 0, result = null, chain = Promise.resolve(), aidCd = 0, netT = 0, stopT = 0, slowT = 0, stats = {}, taught = new Set(), diaryAll = false;
const perf = { t: 0, n: 0, good: 0, slow: 0 };
const isRun = () => game instanceof Run;
const here = () => (game && !isRun() ? sceneIndex(game.ci, game.si) : -1);

function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function loading(on, kicker, text) {
  const l = $('loading');
  if (on) { $('loadkicker').textContent = kicker; $('loadtext').textContent = text; $('loadbar').style.setProperty('--v', 0.1); l.hidden = false; l.classList.remove('done'); requestAnimationFrame(() => $('loadbar').style.setProperty('--v', 0.85)); }
  else { $('loadbar').style.setProperty('--v', 1); l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 420); }
}
// One world is built at a time.
function build(fn) { const job = chain.then(fn); chain = job.catch(() => {}); return job; }

const SCREENS = ['title', 'select', 'pausemenu', 'ending'];
function show(name) {
  screen = name; document.body.dataset.screen = name;
  for (const s of SCREENS) $(s).hidden = s !== (name === 'paused' ? 'pausemenu' : name);
  $('hud').hidden = !(name === 'play' || name === 'paused');
  if ($('hud').hidden) hud.clear();
  input.enabled = name === 'play'; input.clear();
  syncInput();
  if (name !== 'play') sound.update(null, 0);
}
const focus = id => { if (!coarse) $(id)?.focus({ preventScroll: true }); };

function inputMode(g) {
  if (!g || g.mode === 'load') return '';
  if (result) return 'menu';
  if (g.dlg) return g.dlg.kind === 'choose' || g.dlg.kind === 'debate' ? 'choose' : 'talk';
  if (g.tail) return 'talk';
  const k = g.step?.k;
  if (k === 'act' && g.step.kind === 'balance') return 'balance';
  if (k === 'act' || k === 'aim' || k === 'drive') return k;
  return g.free ? 'walk' : '';
}
function syncInput() {
  const t = input.device === 'touch', g = game, m = inputMode(g);
  if (m !== input.mode) { input.mode = m; input.clear(); }
  document.body.classList.toggle('touch', t);
  const on = t && screen === 'play' && ['walk', 'act', 'balance', 'aim', 'drive'].includes(m);
  $('touch').hidden = !on; hud.cls('hud', 'ctl', on);
  if (!on) return;
  const st = g.step; $('touch').dataset.mode = m;
  const L = m === 'act' ? { act: st.verb || 'Act' } : m === 'aim' ? { act: 'Fire', alt: 'Steady' } : m === 'drive' || m === 'balance' ? {}
    : st.k === 'stealth' ? { act: 'Act', alt: 'Distract', sneak: g.sneak ? 'Stand' : 'Quiet' } : st.k === 'surf' ? { act: 'Brace' } : st.k === 'explore' ? { act: 'Act' } : {};
  for (const b of $('pads').children) { const l = L[b.dataset.act]; b.hidden = !l; if (l) b.firstChild.textContent = l; }
}

// ---------------------------------------------------------------- title and chapters
function startDemo() {
  const id = runId;
  if (params.get('q') === 'min') return;
  const d = new Director([{ n: 0, title: '', scenes: [{ set: 'beech', look: 'golden', season: 'autumn', weather: 'leaves', me: ['theo', 'start'], noBody: true, cast: {}, steps: [{ k: 'do', wait: 1e9 }] }] }]);
  d.start(0);
  build(async () => {
    if (id !== runId) return;
    await stage.load(d); if (id !== runId) return;
    demo = d; let t = 0; const p = d.me.b, T3 = view.cam.position.constructor;
    stage.cine = dt => { t += dt; const a = 0.6 + t * 0.02; const x = p.x + Math.sin(a) * 9, z = p.z + Math.cos(a) * 9; return { pos: new T3(x, d.w.height(x, z) + 1.7, z), at: new T3(p.x, p.y + 3.2, p.z), fov: 55 }; };
    stage.noBars = true;
  }).catch(e => console.warn(e));
}
function drop() { runId++; link.leave(); voices.stop(); game = null; result = null; stopT = slowT = 0; }
function toTitle() {
  autosave(); drop(); progress.menu(); refresh(); show('title'); sound.score('theme'); focus('play');
  if (!demo) startDemo();
}
// ------------------------------------------------------------ autosave
// The shared save holds the scene and step; this device also keeps the finer detail.
let bookmark = TRAILER ? null : store.get(MARK), saveT = 0;
const place = () => bookmarkFor(progress.data, bookmark);
const begun = () => started(progress.data) || !!place();
function autosave() {
  saveT = T.autosaveSec;
  const g = game; if (AUTO || !g || isRun() || result) return;
  const m = g.bookmark(); if (!m) return;
  const d = markSave(progress.data, here(), m.step);
  bookmark = { ...m, at: d.at, step: d.step, stats: { fails: stats.fails, good: stats.good, asked: stats.asked } };
  store.set(MARK, bookmark); progress.checkpoint(d);
}
function forget() { bookmark = null; store.set(MARK, null); }
const carryOn = () => launch(resumeAt(progress.data), null, place());

function refresh() {
  const d = progress.data, s = SCENES[resumeAt(d)], n = countDone(d);
  $('playlabel').textContent = begun() ? 'Continue' : 'Begin';
  $('playsub').textContent = `Chapter ${s.ch.n} · ${s.ch.title}${s.si > 0 && s.sc.place ? ` · ${s.sc.place}` : ''}`;
  $('chapsub').textContent = `${CHAPTERS.length} chapters, all open`;
  $('record').textContent = begun() ? describe(d) : '';
  $('m-live').setAttribute('aria-checked', String(prefs.live)); $('m-solo').setAttribute('aria-checked', String(!prefs.live));
  document.body.dataset.cleared = n;
  if (screen === 'select') buildSelect();
}
function openSelect() {
  const at = game && !isRun() ? game.ci : SCENES[resumeAt(progress.data)].ci;
  if (game) { autosave(); drop(); progress.menu(); }
  show('select'); buildSelect(); sound.score('theme');
  if (!demo) startDemo();
  document.querySelector(`[data-ch="${at}"]`)?.scrollIntoView({ block: 'center' });
  focus('back');
}
function buildSelect() {
  const d = progress.data, box = $('chaplist'), cur = SCENES[resumeAt(d)].ci; box.textContent = '';
  $('selcount').textContent = `${countDone(d)} / ${CHAPTERS.length}`;
  let ol, book;
  CHAPTERS.forEach((c, i) => {
    if (bookOf(i) !== book) { book = bookOf(i); ol = el('ol'); box.append(el('h3', '', book), ol); }
    const li = el('li', (isDone(d, i) ? 'done ' : '') + (i === cur && begun() ? 'here' : '')), b = el('button'); b.dataset.ch = i;
    b.append(el('em', '', String(c.n)), el('b', '', c.title), el('small', '', c.date || ''), el('i', '', kindsOf(c)));
    b.onclick = () => { sound.play('ui'); launch(sceneIndex(i)); };
    li.append(b); ol.append(li);
  });
}

// ---------------------------------------------------------------- flow
function hooks(id) {
  return {
    dur: QUICK ? undefined : (l, sc) => voices.dur(l, sc),
    busy: l => voices.cur?.l === l && sound.c.state === 'running',
    on: (e, x) => { if (id === runId && game && stage.d === game && game.mode !== 'load') handle(game, e, x); },
    load: (sc, go) => {
      const g = game; voices.stop();
      const first = screen !== 'play';
      loading(true, isRun() ? 'The Five Fishes' : `Chapter ${g.ch.n} · ${g.ch.date || ''}`, isRun() ? 'Leaflet Run' : first || g.si === 0 ? g.ch.title : sc.place || g.ch.title);
      if (!first) { input.enabled = false; input.clear(); }
      const wait = !isRun() && !QUICK && voices.n !== g.ch.n ? voices.load(g.ch.n, T.voiceWaitSec) : null;
      build(async () => {
        if (id !== runId) return;
        try {
          if (perf.down && prefs.quality === 'auto') { autoQ = perf.down; perf.down = null; makeView(autoQ); hud.stage = stage; input.attach($('scene')); applyPrefs(); await view.init(); } // too heavy for this device: ease off between scenes
          stage.cine = null; stage.noBars = false; await Promise.all([stage.load(g), wait]);
        }
        catch (e) { console.warn(e); if (id === runId) fail('This scene failed to load. Check your connection and try again.'); return; }
        if (id !== runId) return;
        entered(g); go(); if (game === g && g.mode !== 'load') { mark(g); hud.update(g, 0, input.device, false); }
      });
    },
  };
}
function entered(g) {
  acc = 0; last = performance.now(); result = null; g.heard = []; g.pendingResult = false;
  hud.reset(g, isRun() ? 'Leaflet Run' : `${g.ch.n}. ${g.ch.title}`);
  $('journalbtn').hidden = isRun();
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  if (screen !== 'paused') show('play');
  loading(false);
  if (isRun()) { hud.banner('The Five Fishes', 'Leaflet Run', g.sc.place, 3); if (prefs.live) link.attach(g, RUN); }
  else {
    const i = here();
    if (!AUTO) { if (g.resumed) autosave(); else { bookmark = { at: i, step: 0, k: '', score: g.chScore, lore: [...g.lore] }; store.set(MARK, bookmark); progress.checkpoint(markSave(progress.data, i)); } }
    g.opening = true;
    if (g.resumed) { g.opening = false; g.heard = diary(g.ci, { [g.si]: g.idx })[g.si].lines; hud.banner(`Chapter ${g.ch.n} · ${g.ch.title}`, g.sc.place || g.ch.title, 'Continuing where you left off', 3); }
    else if (g.sc.steps[0]?.k !== 'card') opening(g);
    if (prefs.live) link.attach(seat, MODE);
    const nx = SCENES[i + 1];
    if (nx && !QUICK) setTimeout(() => { if (game === g) { S.preload(nx.sc).catch(() => {}); if (nx.ci !== g.ci) voices.fetch(nx.ch.n); } }, 5000);
  }
  sound.score(g.music); netLabel(true);
}
function opening(g) {
  g.opening = false;
  hud.banner(g.si === 0 ? `Chapter ${g.ch.n} · ${g.ch.date || ''}` : g.ch.title, g.si === 0 ? g.ch.title : g.sc.place || '', g.si === 0 ? g.sc.place : '', QUICK ? 0.5 : 3.4);
}
const seat = { pose() { const g = game; if (!g || isRun() || !g.me) return null; return { scene: here(), step: Math.max(0, g.idx), mask: g.tail ? 0 : mask(g.items), b: g.me.b, act: actOf(g) }; } };

function launch(i, keep, from) {
  const s = SCENES[clamp(i, 0, SCENES.length - 1)];
  drop(); demo = null; const id = runId;
  show('loading'); loading(true, `Chapter ${s.ch.n}`, s.ch.title);
  game = new Director(CHAPTERS, hooks(id)); game.assist = prefs.assist; game.auto = prefs.auto && !AUTO;
  if (!keep) { stats = { fails: 0, good: 0, asked: 0, t0: 0 }; if (!AUTO) progress.start(MODE); }
  if (from?.stats) for (const k of ['fails', 'good', 'asked']) stats[k] = +from.stats[k] || 0;
  game.start(s.ci, s.si, from && (from.step > 0 || from.k) ? from : null);
  if (from && !game.resumed) { game.chScore = Math.min(20000, +from.score || 0); if (Array.isArray(from.lore)) game.lore = new Set(from.lore); }
  if (keep) { game.chScore = keep.score; game.lore = keep.lore; }
}
function launchRun() {
  drop(); demo = null; const id = runId;
  show('loading'); loading(true, 'The Five Fishes', 'Leaflet Run');
  game = new Run(hooks(id), { seed: 1 + Math.floor(Math.random() * 9999) }); game.assist = prefs.assist; if (QUICK) game.god = true;
  game.start();
}

function pause() {
  if (screen !== 'play' || !game || game.mode === 'load') return;
  const others = isRun() ? [] : [...link.peers.values()].filter(p => p.scene !== here() && SCENES[p.scene]);
  autosave(); link.leave(); voices.pause(); if (isRun()) game.detach();
  $('pausekicker').textContent = isRun() ? 'Leaflet Run' : `Chapter ${game.ch.n} · ${game.ch.title}`;
  $('pausenote').textContent = [game.goal || game.sc.place || '', isRun() || AUTO ? '' : 'Your place is saved.'].filter(Boolean).join(' · ');
  $('follow').replaceChildren(...others.slice(0, 3).map(p => { const b = el('button', '', `Join ${p.name}: ${SCENES[p.scene].ch.title}`); b.onclick = () => launch(p.scene); return b; }));
  $('skipstep').hidden = isRun() || !!result; $('restart').hidden = !!result?.won; $('restart').textContent = isRun() ? 'Start again' : 'Restart scene';
  show('paused'); focus('resume');
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0; voices.resume();
  if (prefs.live) link.attach(isRun() ? game : seat, isRun() ? RUN : MODE);
  if (result) focus('rgo');
}
function restart() { if (isRun()) launchRun(); else launch(here(), { score: game.chScore, lore: game.lore }); }

function showResult(r) {
  result = r; r.t = 0; voices.stop();
  $('result').classList.toggle('lost', !r.won); $('result').dataset.won = r.won ? '1' : '0'; $('result').dataset.score = r.score || 0;
  $('rkicker').textContent = r.kicker; $('rtitle').textContent = r.title; $('rnext').textContent = r.next;
  $('rstats').replaceChildren(...(r.rows || []).filter(x => x[1]).flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]));
  $('rgo').textContent = r.go; $('ralt').hidden = !!r.won || isRun(); $('rquit').textContent = isRun() ? 'Main menu' : 'Chapters';
  $('rscore').textContent = '0';
  hud.vis('result', true); hud.cls('hud', 'over', true); hud.clear(); syncInput(); focus('rgo');
}
function onward() {
  if (!result || !game) return;
  const r = result;
  if (isRun()) { closeResult(); if (!game.link && !game.world.live) { game.local.open(game.clock); game.sync(game.local.w); } return; }
  if (!r.won) { closeResult(); game.retry(); return; }
  if (game.ci + 1 < CHAPTERS.length) launch(sceneIndex(game.ci + 1)); else ending();
}
function closeResult() { result = null; hud.vis('result', false); hud.cls('hud', 'over', false); syncInput(); }
function ending() {
  drop(); progress.menu();
  const d = progress.data;
  $('estats').replaceChildren(...[['Chapters completed', `${countDone(d)} / ${CHAPTERS.length}`], ['Total score', fmt(d.total)], ['Best chapter', fmt(d.best)], ['Memories found', fmt(d.lore)]].flatMap(([k, v]) => [el('dt', '', k), el('dd', '', v)]));
  show('ending'); sound.score('birth'); focus('ehome'); startDemo();
}

// ---------------------------------------------------------------- events
const SAVES = new Set(['step', 'line', 'use', 'answer', 'pick', 'tail', 'done', 'close']);
const hear = (g, l) => { if (g.heard && g.heard.length < 400) g.heard.push({ who: speaker(g.sc, l), text: l.text }); };
function handle(g, e, x) {
  stage.handle(e, x); hud.handle(g, e, x); sound.handle(g, e, x);
  if (SAVES.has(e)) saveT = 0;
  switch (e) {
    case 'line': hear(g, x); voices.say(x, g.sc); voices.warm(g.dlg.lines.slice(g.dlg.i + 1, g.dlg.i + 3), g.sc); break;
    case 'page': if (x.doc) g.heard.push({ who: g.step.title, text: x.text }); voices.say(x, g.sc); break;
    case 'over': if (x) { hear(g, x); voices.say(x, g.sc); voices.warm(g.overQ.slice(0, 1), g.sc); } else if (!g.dlg) voices.stop(); break;
    case 'close': voices.stop(); if (g.opening) opening(g); break;
    case 'pass': case 'ask': case 'leave': case 'pick': voices.stop(); break;
    case 'music': sound.score(x); break;
    case 'slow': if (prefs.motion > 0.3) slowT = T.slowMoSec; break;
    case 'step': {
      const kind = x.k + (x.kind || '') + (x.escort ? 'e' : '');
      if (prefs.hints && !AUTO) { const h = hintFor(g, input.device, prefs.keys); if (h) { hud.hint(h, taught.has(kind) ? 4 : 9); taught.add(kind); } else hud.hint(''); }
      if (x.lines && x.k !== 'say') voices.warm(x.lines.slice(0, 2), g.sc);
      if (x.k === 'choose') voices.stop();
      if (x.k === 'aim') input.freeAim = true;
      break;
    }
    case 'use': if (!x.remote && !isRun()) { link.deed(1); link.flush(); } input.rumble(0.2, 30); break;
    case 'done': if (x.k !== 'explore') link.deed(1); break;
    case 'answer': stats.asked++; if (x.q === 2) { stats.good++; link.deed(1); } else if (x.q === 0) input.rumble(0.4, 80); break;
    case 'ch':
      if (x.e === 'perfect') link.deed(1);
      if (x.e === 'hit' || x.e === 'perfect') { input.rumble(0.3, 40); if (g.step.k === 'aim') stopT = T.hitStopMs / 1000; }
      if (x.e === 'bump' || x.e === 'struck' || x.e === 'spotted') input.rumble(0.8, 160);
      if (x.e === 'warn' && g.step.k === 'hide') input.rumble(0.5, 120);
      break;
    case 'shake': input.rumble(x, 150); break;
    case 'fail': stats.fails++; voices.stop(); g.pendingResult = true; break;
    case 'end': {
      const score = Math.min(20000, x.score), d = progress.data, best = score > d.best && d.best > 0;
      if (!AUTO) { forget(); progress.finish(!prefs.assist && score > 0 ? score : null, record(d, x.ci, score, g.lore.size)); }
      link.cleared();
      const nx = CHAPTERS[x.ci + 1];
      showResult({ won: true, score, kicker: best ? 'A new best' : `Chapter ${g.ch.n} complete`, title: g.ch.title, go: nx ? 'Continue' : 'Finish',
        rows: [['Well-judged answers', stats.asked ? `${stats.good} of ${stats.asked}` : ''], ['Memories found', g.lore.size], ['Second attempts', stats.fails]], next: nx ? `Next: ${nx.title}` : 'The story is told.' });
      break;
    }
    case 'round': if (result) closeResult(); if (!AUTO) progress.start(RUN); if (prefs.hints && !AUTO) hud.hint(hintFor(g, input.device, prefs.keys), 8); if (x.n > 1) hud.banner(`Round ${x.n}`, 'Another night', `${x.need} leaflets to post`, 2.5); break;
    case 'ally': hud.feed('A companion posted a leaflet'); break;
    case 'strike': hud.feed(x ? 'You were caught. Back to the corner.' : 'A companion was caught'); break;
    case 'roundEnd':
      if (!AUTO) progress.finish(x.score > 0 ? x.score : null, recordRun(progress.data, x.score));
      showResult({ won: x.won, score: x.score, kicker: x.won ? 'Round complete' : 'The round is lost', title: x.won ? 'Oxford will read this' : g.world.strikes >= NET.strikes ? 'The alarm was raised' : 'Dawn came too soon',
        rows: [['Posted by you', x.mine || '0'], ['Posted together', `${x.got} of ${x.need}`]], next: 'The next round begins shortly.', go: 'Carry on' });
      break;
  }
  syncInput();
}

// ---------------------------------------------------------------- company
function steady(g, k = 1) {
  if (!g || isRun()) return; const c = g.ch_;
  if (g.limit) g.limit += 10 * k;
  if (!c) return;
  if (c.composure !== undefined) { c.composure = Math.min(T.composure, c.composure + 15 * k); if (c.limit) c.left = Math.min(c.limit, c.left + 8 * k); }
  if (c.guards) { c.grace = 3 * k; for (const gd of c.guards) { gd.alert = 0; if (gd.mode === 'chase') gd.mode = 'patrol'; } }
  if (c.car) c.car.health = Math.min(100, c.car.health + 20 * k);
  if (c.misses) c.misses = Math.max(0, c.misses - k);
  if (c.stamina !== undefined) c.stamina = 1;
  if (c.ease && k > 1) c.ease += 0.15;
}
function aid() {
  if (!game || screen !== 'play' || isRun()) return;
  const w = link.world;
  if (w?.sweep.live && !w.sweep.by.includes(link.seat) && link.n.o !== w.sweep.n) { if (link.answer()) { hud.feed('You lie low'); sound.play('aid'); } return; }
  if (!link.live || !link.peers.size) return;
  if (aidCd > 0) { sound.play('deny'); return; }
  if (link.aid()) { aidCd = T.aidCooldownSec; hud.feed('You lend a hand'); sound.play('aid'); const m = game.free && game.markers()[0]; if (m) link.emit(EV.mark, m.x, m.z); else link.emit(EV.wave); }
}
function netLabel(force) {
  if (!game) return;
  const s = link.status, n = link.peers.size;
  hud.text('net', !prefs.live ? 'Solo' : s === 'live' ? `Live · ${n + 1}` : s === 'off' ? 'Offline' : s === 'retrying' ? 'Reconnecting' : 'Connecting');
  hud.cls('net', 'live', s === 'live'); hud.data('peers', n);
  const w = link.world, on = s === 'live' && n > 0 && !!w && !isRun();
  hud.vis('party', on); if (!on) return;
  hud.bar('resolvebar', w.resolve / NET.goal);
  const me = here(), key = [...link.peers.values()].map(p => p.id + ':' + p.scene).join();
  if (force || key !== netLabel.key) {
    netLabel.key = key;
    $('roster').replaceChildren(...[...link.peers.values()].map(p => { const li = el('li', p.scene === me ? 'here' : ''); li.append(el('span', '', p.name), el('span', '', p.scene === me ? 'here' : `Ch. ${SCENES[p.scene]?.ch.n || '?'}`)); return li; }));
  }
  const sw = w.sweep.live, answered = sw && (w.sweep.by.includes(link.seat) || link.n.o === w.sweep.n);
  hud.cls('aid', 'sweep', sw && !answered);
  const k = input.device === 'keys' ? ` (${keyName(prefs.keys.aid[0])})` : '';
  hud.text('aid', sw ? (answered ? `Lying low ${w.sweep.by.length}/${w.sweep.need}` : `Lie low${k}`) : aidCd > 0 ? `Ready in ${Math.ceil(aidCd)}` : `Lend a hand${k}`);
  $('aid').disabled = sw ? answered : aidCd > 0;
}
const net = {
  status: s => { if (s !== 'live' && isRun()) game.detach(); netLabel(true); },
  world: w => { if (!isRun() || game.mode !== 'play') return; if (game.link) game.sync(w); else game.attach(link, w); },
  join: p => hud.feed(`${p.name} joins the company`),
  part: p => hud.feed(`${p.name} has gone`),
  move: p => { if (game && p.scene === here()) hud.feed(`${p.name} is here with you`); },
  aid: p => { if (!game) return; steady(game); hud.feed(`${p?.name || 'A companion'} lends you a hand`); sound.play('aid'); },
  grace: () => { if (!game) return; steady(game, 2); hud.banner('The company', 'Resolve holds', 'Every companion is steadied', 2.5); sound.play('done', 0.6); },
  sweep: o => { hud.banner('A patrol sweep', 'Lie low', `${o.need} of the company must answer`, 3); sound.play('warn', 0.6); },
  sweepEnd: held => { if (!game || isRun()) return; if (held) { game.addScore(100); hud.feed('The sweep passed you by'); } else { hud.feed('The sweep unsettled the company'); stage.shake(0.3); } },
  event: (k, p, x, z) => { p.wave = 1.6; if (k === EV.mark && game && !isRun() && p.scene === here()) hud.ping = { x, z, y: game.w.height(x, z, p.y), t: 4 }; },
};
// What companions find in the same step counts here too.
function share() {
  const g = game; if (!g.items.length || g.tail || g.mode !== 'play') return;
  for (const p of link.here(here())) if (p.step === g.idx && p.mask) for (const it of g.items) if (!it.done && !it.opt && p.mask & (1 << it.i)) { g.use(it, true); hud.feed(`${p.name}: ${it.label}`); if (g.tail || !g.items.length) return; }
}

// ---------------------------------------------------------------- loop
function adapt(raw) {
  if (prefs.quality !== 'auto' || params.has('q')) return;
  perf.t += raw; perf.n++; if (perf.t < 3) return;
  const fps = perf.n / perf.t; perf.t = perf.n = 0;
  let d = view.dynScale || 1;
  // Phones in a power-saving mode hold every page to 30 frames a second.
  const low = coarse ? 26 : 38, high = coarse ? 50 : 57;
  if (fps < low && d > 0.6) { d = Math.max(0.6, d - 0.1); perf.good = 0; }
  else if (fps < 20 && d <= 0.6 && autoQ !== 'low') { if (++perf.slow > 3) { perf.slow = 0; perf.down = autoQ === 'high' ? 'medium' : 'low'; } }
  else if (fps > high && d < 1 && ++perf.good > 3) { d = Math.min(1, d + 0.05); perf.good = 0; perf.slow = 0; }
  if (d !== (view.dynScale || 1)) { view.dynScale = d; view.resize(); }
}
function mark(g) { hud.data('scene', isRun() ? -1 : here()); hud.data('step', isRun() ? g.round : g.idx); hud.data('score', isRun() ? g.total : g.chScore); hud.data('voiced', voices.played); hud.data('done', g.got || 0); }
function draw(dt) {
  view.render(dt);
  if (!view.post) $('veil').style.opacity = view.grade.fade.toFixed(2);
}
function pilot(g, h) {
  if (isRun()) return runPilot(g);
  if (g.dlg && !QUICK && g.dlg.t < (g.dlg.dur || 1.5)) return {};
  return autopilot(g, h, { pace: QUICK ? 0.25 : 1 });
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.25);
  input.pollPad(dt);
  if (demo && stage.d === demo && (screen === 'title' || screen === 'ending' || screen === 'select')) { stage.update(dt); draw(dt); adapt(raw); return; }
  if (screen !== 'play' || !game || game.mode === 'load' || stage.d !== game) return;
  const g = game, h = 1 / T.stepHz;
  const [lx, ly] = input.takeLook(dt); if (input.mode === 'walk') stage.look(lx, ly);
  if (input.zoom) { stage.zoom = clamp(stage.zoom + input.zoom, 0.6, 1.6); input.zoom = 0; }
  stage.autoFollow = AUTO || input.device !== 'keys';
  let speed = QUICK ? 6 : 1;
  if (slowT > 0) { slowT -= dt; speed *= T.slowMoScale; }
  if (stopT > 0) { stopT -= dt; speed = 0; }
  acc += dt * speed;
  let n = 0; const maxN = QUICK ? 120 : 15;
  while (acc >= h - 1e-6 && n++ < maxN) {
    const inp = result ? {} : AUTO ? pilot(g, h) : input.read(h);
    if (input.mode === 'act') inp.x = inp.y = 0;
    // a press just before something comes within reach still counts
    if (!AUTO && g.free && g.items.length) { if (g.focusItem) inp.press = input.buf.take(input.now); else inp.press = false; } else input.buf.clear();
    g.update(h, inp); acc -= h;
    if (game !== g || g.mode === 'load') return;
  }
  if (n >= maxN) acc = 0;
  if (g.pendingResult && g.mode === 'fail' && g.failT * 1000 > (QUICK ? 0 : T.retryDelayMs)) {
    g.pendingResult = false;
    if (AUTO) g.fails > 2 ? g.skip() : g.retry();
    else showResult({ won: false, kicker: 'It went wrong', title: g.failWhy, next: g.fails > 1 ? 'Each attempt is a little kinder.' : 'Try again from just before, or pass this by.', go: 'Try again' });
  }
  // a line spoken over the action picks up again after an interruption
  if (g.overCur && !g.dlg && !voices.cur && g.overCur.cut) { g.overCur.cut = false; voices.say(g.overCur, g.sc, { from: Math.max(0, g.overCur.dur + T.lineGapSec - g.overCur.t) }); }
  if (g.overCur && g.dlg) g.overCur.cut = true;
  aidCd = Math.max(0, aidCd - dt);
  link.update(dt); netT -= dt;
  if (netT <= 0) { netT = 0.25; netLabel(); if (!isRun()) { share(); } else if (!g.link && link.live && link.world && link.mode === RUN) g.attach(link, link.world); }
  if (game !== g || g.mode === 'load') return;
  if ((saveT -= dt) <= 0) autosave();
  mark(g);
  if (result) { result.t += dt; const k = Math.min(1, result.t / 0.8); hud.text('rscore', fmt((result.score || 0) * (1 - (1 - k) ** 3))); }
  const peers = !link.live ? [] : isRun() ? [...link.peers.values()].map(p => ((p.model = RUNNERS[(p.id - 1) % 5]), p)) : link.here(here()).filter(p => p.act !== ACT.hidden);
  stage.level = voices.level; stage.cover = hud.cover();
  syncInput();
  sound.update(g, dt);
  stage.update(dt * (slowT > 0 ? T.slowMoScale : 1), peers);
  draw(dt);
  const cur = g.dlg?.cur || g.overCur;
  hud.update(g, dt, input.device, !!cur && prefs.voice > 0 && !prefs.muted && !!sound.c && voices.dur(cur, g.sc) > 0, peers);
  adapt(raw);
}

// ---------------------------------------------------------------- diary
function openDiary() {
  const sel = $('jchap');
  if (!sel.children.length) CHAPTERS.forEach((c, i) => { const o = el('option', '', `${c.n}. ${c.title}`); o.value = i; sel.append(o); });
  sel.value = game && !isRun() ? game.ci : SCENES[resumeAt(progress.data)].ci;
  fillDiary(); $('dlg-journal').showModal(); $('jbody').scrollTop = 0;
}
function fillDiary() {
  const ci = +$('jchap').value, body = $('jbody'), d = progress.data; body.textContent = '';
  const live = game && !isRun() && game.ci === ci;
  const at = SCENES[resumeAt(d)], kept = !live && begun() && at.ci === ci;
  const upto = isDone(d, ci) || diaryAll ? 99 : live ? game.si : kept ? at.si : -1;
  body.append(el('p', 'note', CHAPTERS[ci].date || ''));
  diary(ci, kept && upto < 99 ? { [at.si]: d.step } : {}).forEach((s, i) => {
    if (i > upto) return;
    body.append(el('h3', '', s.place));
    if (i === upto && live) { for (const l of game.heard || []) body.append(entry(l)); return; }
    body.append(...s.lines.map(entry));
  });
  if (upto < 0) body.append(el('p', 'note', 'This chapter has not been read yet.'));
  if (upto < 99) { const b = el('button', '', 'Reveal every entry'); b.style.marginTop = '16px'; b.onclick = () => { diaryAll = true; fillDiary(); }; body.append(b); }
}
function entry(l) { const p = el('p', l.who ? '' : 'n'); if (l.who) p.append(el('b', '', l.who)); p.append(l.text); return p; }

// ---------------------------------------------------------------- settings and help
function pickQuality() {
  // Tablets and recent iPhones carry the fuller picture; adaptive resolution keeps it moving.
  if (coarse) return ios || (navigator.hardwareConcurrency || 4) >= 8 && (navigator.deviceMemory || 8) >= 6 ? 'medium' : 'low';
  try {
    const gl = document.createElement('canvas').getContext('webgl2'), ext = gl.getExtension('WEBGL_debug_renderer_info'), r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(r)) return 'low';
    if (/intel/i.test(r) && !/arc/i.test(r)) return 'medium';
  } catch { /* fall through */ }
  return 'high';
}
const wantQuality = () => (LEVELS.includes(params.get('q')) && params.get('q') !== 'auto' ? params.get('q') : prefs.quality === 'auto' ? (TRAILER ? 'high' : autoQ) : prefs.quality);
function makeView(q) {
  const old = $('scene'), cv = old.cloneNode(); if (view) { old.replaceWith(cv); try { view.r.dispose(); view.r.forceContextLoss(); } catch { /* gone */ } }
  const c = $('scene'); view = new V.View(c, q); c.dataset.quality = q;
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (c.isConnected) fail('The graphics context was lost. Reload to continue; your progress is saved.'); });
  stage = new S.Stage(view);
}
function applyPrefs() {
  Object.assign(stage.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion });
  document.documentElement.style.setProperty('--ts', prefs.text);
  sound.apply(); if (prefs.voice <= 0) voices.stop();
  if (game) { game.assist = prefs.assist; if (!isRun()) game.auto = prefs.auto && !AUTO; }
}
async function setQuality() {
  params.delete('q');
  const q = wantQuality(); if (q === view.qname) return;
  const g = game, id = ++runId; voices.stop();
  if (g) { loading(true, 'Settings', 'Changing the picture'); }
  await build(async () => {
    demo = null; makeView(q); hud.stage = stage; input.attach($('scene')); applyPrefs(); await view.init();
    if (g && id === runId) {
      g.h = hooks(id); await stage.load(g);
      if (!isRun() && g.step && g.mode === 'play') stage.enterStep(g.step);
      loading(false);
    }
  }).catch(e => { console.warn(e); fail('The picture could not be changed. Reload to continue.'); });
  if (!g) startDemo();
}
function buildOpts() {
  const o = $('opts'); o.textContent = '';
  const row = (label, c) => { const r = el('label', 'opt'); r.append(el('span', '', label), c); o.append(r); return c; };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const range = (k, label, min = 0, max = 1, step = 0.05) => { const i = row(label, el('input')); Object.assign(i, { type: 'range', min, max, step, value: prefs[k], id: 'o-' + k }); i.oninput = () => set(k, +i.value); };
  const toggle = (k, label) => { const b = row(label, el('button', '', prefs[k] ? 'On' : 'Off')); b.id = 'o-' + k; b.setAttribute('aria-pressed', String(prefs[k])); b.onclick = e => { e.preventDefault(); set(k, !prefs[k]); b.textContent = prefs[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', String(prefs[k])); }; };
  const choice = (k, label, list, then) => { const s = row(label, el('select')); s.id = 'o-' + k; for (const [v, t] of list) { const op = el('option', '', t); op.value = v; s.append(op); } s.value = prefs[k]; s.onchange = () => { set(k, s.value); then?.(); }; };
  const cap = l => l[0].toUpperCase() + l.slice(1);
  o.append(el('h3', '', 'Sound'));
  range('voice', 'Voices'); range('music', 'Music'); range('sfx', 'Effects'); toggle('muted', 'Mute everything');
  o.append(el('h3', '', 'Story'));
  toggle('subs', 'Subtitles'); toggle('auto', 'Dialogue moves on by itself'); toggle('captions', 'Captions for sounds'); range('text', 'Text size', 0.85, 1.5);
  toggle('assist', 'Story mode (gentler challenges)'); toggle('hints', 'Show hints');
  o.append(el('h3', '', 'Picture'));
  choice('quality', 'Graphics quality', LEVELS.filter(l => l !== 'min' || prefs.quality === 'min').map(l => [l, l === 'auto' ? `Automatic (${cap(autoQ)})` : cap(l)]), setQuality);
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion');
  o.append(el('h3', '', 'Controls'));
  range('sens', 'Look sensitivity', 0.3, 2.5, 0.1); toggle('invert', 'Invert look'); toggle('toggleRun', 'Toggle hurrying'); toggle('rumble', 'Vibration');
  if (!coarse) {
    o.append(el('h3', '', 'Keys'));
    for (const [a, label] of ACTIONS) {
      const b = row(label, el('button', '', prefs.keys[a].map(keyName).join(' / ')));
      b.onclick = e => { e.preventDefault(); b.textContent = 'Press a key'; input.capture = code => { if (code !== 'Escape' || a === 'pause') { for (const k in prefs.keys) if (k !== a && prefs.keys[k].length > 1) prefs.keys[k] = prefs.keys[k].filter(c => c !== code); prefs.keys[a] = [code]; savePrefs(); } buildOpts(); }; };
    }
    row('Restore default keys', el('button', '', 'Reset')).onclick = e => { e.preventDefault(); prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOpts(); };
  }
}
function buildHelp() {
  const k = a => prefs.keys[a].map(keyName).join(' / ');
  const rows = [['', 'Keyboard and mouse', 'Touch', 'Gamepad'], ['Move', ['up', 'left', 'down', 'right'].map(a => keyName(prefs.keys[a][0])).join(' '), 'Left thumb', 'Left stick'], ['Look', `Drag, ${k('lookL')} ${k('lookR')}`, 'Drag right side', 'Right stick'],
    ['Act, continue', `${k('act')} / click`, 'Tap', 'A'], ['Distract, steady aim', k('alt'), 'Second button', 'X / LT'], ['Hurry', k('run'), 'Push stick far', 'RT'], ['Move quietly', k('sneak'), 'Quiet', 'B'],
    ['Choose', '1 2 3', 'Tap', 'D-pad, A'], ['Skip conversation', k('skip'), 'Skip', 'Y'], ['Lend a hand', k('aid'), 'Lend a hand', 'D-pad up'], ['Diary', k('journal'), 'Book icon', 'Back'], ['Pause', k('pause'), 'Pause icon', 'Start']];
  $('helptable').replaceChildren(...rows.map((r, i) => { const tr = el('tr'); tr.append(...r.map(c => el(i ? 'td' : 'th', '', c))); return tr; }));
}

// ---------------------------------------------------------------- wiring
function next() {
  const g = game; if (!g || screen !== 'play') return;
  if (g.tail) { if (g.overCur) g.overCur.t = 0; return; }
  if (g.dlg?.kind === 'say' && g.dlg.t * 1000 >= T.dialogueMinMs && hud.turn()) { g.dlg.t = 0; return; }
  if (g.dlg && !g.dlg.o?.quick && g.advance()) { if (!g.dlg) voices.stop(); }
}
function menu(a, i) {
  if (document.querySelector('dialog[open]')) return;
  if (a === 'back') { if (screen === 'paused') resume(); else if (screen === 'select') toTitle(); return; }
  if (a === 'pad') {
    const root = screen === 'play' ? (result ? $('result') : $('talk')) : $(screen === 'paused' ? 'pausemenu' : screen); if (!root) return;
    const bs = [...root.querySelectorAll('button')].filter(b => !b.disabled && b.getClientRects().length), at = bs.indexOf(document.activeElement);
    if (i === 12 || i === 14) bs[at < 0 ? bs.length - 1 : (at - 1 + bs.length) % bs.length]?.focus(); else if (i === 13 || i === 15) bs[(at + 1) % bs.length]?.focus();
    else if (i === 0) { if (at >= 0) bs[at].click(); else if (input.mode === 'choose' && screen === 'play') bs[0]?.focus(); else bs[0]?.click(); }
    else if (i === 1 || i === 9) menu('back');
    return;
  }
  if (screen !== 'play' || !game) return;
  if (a === 'pause') pause();
  else if (a === 'journal') { if (!isRun()) { pause(); openDiary(); } }
  else if (a === 'aid') aid();
  else if (a === 'next') { if (result) (document.activeElement?.closest?.('#result') ? document.activeElement : $('rgo')).click(); else next(); }
  else if (a === 'skip') skipTalk();
  else if (a === 'pick' && hud.order[i] !== undefined) pick(hud.order[i]);
}
function skipTalk() {
  const g = game; if (!g || screen !== 'play' || isRun()) return;
  if (g.tail) { g.overQ = []; if (g.overCur) g.overCur.t = 0; return; }
  if (g.dlg?.kind === 'say') { voices.stop(); g.skipTalk(); } else next();
}
function pick(i) { if (screen === 'play' && game?.dlg && game.dlg.t > 0.25) game.pick(i); }

function bindUi() {
  const on = (id, f, s = 'ui') => { $(id).onclick = e => { sound.play(s); f(e); }; };
  on('play', carryOn);
  on('chapters', openSelect); on('run', launchRun); on('back', toTitle, 'back');
  on('m-live', () => { prefs.live = true; savePrefs(); refresh(); });
  on('m-solo', () => { prefs.live = false; savePrefs(); refresh(); });
  for (const s of ['', '2']) { on('settings' + s, () => { buildOpts(); $('dlg-settings').showModal(); }); on('help' + s, () => { buildHelp(); $('dlg-help').showModal(); }); on('journal' + s, openDiary); }
  on('journalbtn', () => menu('journal')); on('ejournal', openDiary); on('ehome', toTitle);
  $('jchap').onchange = () => { fillDiary(); $('jbody').scrollTop = 0; };
  for (const d of document.querySelectorAll('dialog')) { d.querySelector('[data-close]').onclick = () => d.close(); d.addEventListener('close', () => { input.capture = null; }); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  on('pause', pause); on('resume', resume, 'back'); on('restart', restart);
  on('skipstep', () => { resume(); voices.stop(); game.pass(); });
  on('quit', toTitle); on('tochapters', openSelect);
  on('rgo', onward); on('ralt', () => { closeResult(); game.skip(); }); on('rquit', () => (isRun() ? toTitle() : openSelect()));
  $('aid').onclick = () => { aid(); $('aid').blur(); netLabel(); };
  $('next').onclick = e => { e.stopPropagation(); $('next').blur(); next(); };
  $('skiptalk').onclick = e => { e.stopPropagation(); skipTalk(); };
  $('talk').onclick = e => { if (!e.target.closest('button')) next(); };
  $('card').onclick = next; $('docclose').onclick = next;
  $('prompt').onclick = () => { if (screen === 'play') input.tap('act'); };
  hud.onPick = pick; hud.flows = AUTO;
  input.onMenu = menu; input.onDevice = () => syncInput();
  const suspend = () => { input.clear(); autosave(); if (!AUTO) pause(); else link.leave(); };
  addEventListener('pagehide', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else { last = performance.now(); if (AUTO && game && prefs.live && screen === 'play') link.attach(isRun() ? game : seat, isRun() ? RUN : MODE); } });
}
function resize() { view.resize(); hud.resize(innerWidth, innerHeight); }

async function boot() {
  $('loadbar').style.setProperty('--v', 0.4);
  try {
    if (TRAILER) window.__capture = 1;
    [V, S] = await Promise.all([import('./gfx/view.js'), import('./stage.js')]);
    autoQ = pickQuality();
    try { makeView(wantQuality()); } catch (e) { console.warn(e); return fail('This game needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
    await view.init();
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  hud = new Hud(stage, prefs); input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  sound = new Sound(prefs); voices = new Voices(sound); link = new Link(net);
  // Audio opens on the first gesture; a line already showing is then spoken from its start.
  sound.onReady = () => { const g = game; if (!g || isRun() || screen !== 'play') return; if (g.dlg?.cur) { g.dlg.t = 0; voices.say(g.dlg.cur, g.sc); } else if (g.overCur) { g.overCur.t = g.overCur.dur + T.lineGapSec; voices.say(g.overCur, g.sc); } };
  applyPrefs(); resize(); addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 300)); window.visualViewport?.addEventListener('resize', resize);
  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer';
    await installTrailer({ view, stage, hud, voices, draw });
    return;
  }
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('children-of-men', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  const ch = parseInt(params.get('ch'), 10);
  if (ch >= 1 && ch <= CHAPTERS.length) launch(Math.max(0, sceneIndex(ch - 1, parseInt(params.get('s'), 10) || 0)));
  else if (params.has('run')) launchRun();
  else { toTitle(); loading(false); if (!QUICK) voices.fetch(SCENES[resumeAt(progress.data)].ch.n); }
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Best chapter', [RUN]: 'Best leaflet run' }, describe, apply: (_, reset) => { if (reset) forget(); refresh(); }, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.COM = { get game() { return game; }, get demo() { return demo; }, get screen() { return screen; }, get progress() { return progress.data; }, get view() { return view; }, get stage() { return stage; }, hud, input, link, prefs, sound, voices, launch, launchRun, autosave, carryOn, T, SCENES, CHAPTERS, sceneIndex, autopilot };
}
boot();
