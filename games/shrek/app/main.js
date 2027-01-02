// Boot, menus, story flow and the frame loop.
import { Game, settle } from '../engine/game.js';
import { CHAPTERS, PARTS, chapterIndex } from '../engine/chapters.js';
import { SETS, MODELS, LOADERS, loadChapter } from '../engine/registry.js';
import { makeEnv } from '../engine/autoplay.js';
import { TUNE } from '../engine/tune.js';
import { KEYS, NAMES, PAD } from '../engine/input.js';
import { speakerName } from '../engine/vocab.js';
import * as Save from '../engine/save.js';
import { Devices, keyName, TOUCH_NAMES } from './devices.js';
import { Hud } from './hud.js';
import { Online, BOARDS } from './online.js';
import { backdropChapter } from './backdrop.js';

const $ = id => document.getElementById(id);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const Q = new URLSearchParams(location.search), CAPTURE = Q.has('trailer'), QUICK = Q.has('quick'), AUTO = QUICK || Q.has('auto');
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

const prefs = { tier: 'auto', master: 0.9, music: 0.6, sfx: 0.85, voice: 1, muted: false, subs: true, subSize: 1, captions: false, shake: calm ? 0 : 1, flash: calm ? 0.2 : 1, motion: calm ? 0.2 : 1, dof: 1,
  level: 1, speed: 1, sens: 1, invert: false, assist: true, holdCombo: false, toggleRun: false, strollCam: true, rumble: true, dragLook: false, online: true, keys: structuredClone(KEYS) };
const old = CAPTURE ? null : store.get('shrek.prefs');
if (old && typeof old === 'object') for (const k in prefs) {
  if (k === 'keys') { for (const a in KEYS) if (Array.isArray(old.keys?.[a]) && old.keys[a].length) prefs.keys[a] = old.keys[a].filter(s => typeof s === 'string').slice(0, 3); }
  else if (typeof old[k] === typeof prefs[k]) prefs[k] = old[k];
}
if (!LEVELS.includes(prefs.tier)) prefs.tier = 'auto';
prefs.level = [0, 1, 2].includes(prefs.level) ? prefs.level : 1; prefs.speed = Math.min(1, Math.max(0.5, prefs.speed || 1));

const app = window.__SHREK__ = { prefs, g: null, V: null, screen: 'boot', runs: 0 };
let V, hud, dev, audio, assets, online, MODES = {}, run = null, gen = 0, endT = 0, last = 0, busy = false, memory = null, thumbs = {};
let save = { data: Save.blank(), checkpoint(d) { if (Save.valid(d)) this.data = d; }, start() {}, hold() {}, menu() {}, finish(s, d) { if (d) this.checkpoint(d); } };
const sfx = n => audio?.sound(n, {});

function applyPrefs() {
  document.documentElement.style.setProperty('--sub', prefs.subSize);
  audio?.volumes({ master: prefs.muted ? 0 : prefs.master, music: prefs.music, sfx: prefs.sfx, voice: prefs.voice }); app.session?.mute(prefs.muted);
  if (app.g) tune(app.g);
  if (!CAPTURE) store.set('shrek.prefs', prefs);
}
function tune(g) { g.userSpeed = prefs.speed; g.o.holdCombo = prefs.holdCombo; g.input.assist = prefs.assist; g.o.strollCam = prefs.strollCam; g.o.motion = prefs.motion; }

function show(s) {
  app.screen = s; document.body.dataset.screen = s;
  for (const [id, on] of [['menu', s === 'menu'], ['paused', s === 'paused'], ['result', s === 'result'], ['hud', (s === 'play' || s === 'paused') && !app.hideHud]]) $(id).hidden = !on;
  if (dev) { dev.on = s === 'play' && !CAPTURE; dev.clear(); if (s !== 'play') dev.unlock(); }
  syncTouch();
}
function syncTouch() { const t = dev?.device === 'touch'; document.body.classList.toggle('touch', !!t); $('touch').hidden = !(t && app.screen === 'play'); }
function curtain(on, kicker = '', title = '', tip = '') { $('loading').hidden = !on; if (on) { $('lk').textContent = kicker; $('lt').textContent = title; $('lp').textContent = tip; } }
function fatal(msg) { $('errmsg').textContent = msg; $('error').hidden = false; curtain(false); show('error'); }
const focus = id => { if (dev?.device !== 'touch') $(id)?.focus({ preventScroll: true }); };

let back = null, backLoad = null;
function dropBackdrop() { if (back) { back.stop(); back = null; } document.body.classList.remove('live'); }
// The still picture shows at once; on capable machines the living scene takes over if the player lingers.
function showBackdrop() {
  const ch = backdropChapter(); if (!ch || back || QUICK || AUTO || calm || (V.q.level < 3 && !Q.has('backdrop')) || (matchMedia('(pointer: coarse)').matches && !Q.has('backdrop'))) return;
  const g = back = new Game(makeEnv({ load: (g, def) => V.load(g, def) }), { aspect: innerWidth / innerHeight, quiet: true });
  backLoad = (async () => {
    try {
      await new Promise(r => setTimeout(r, Q.has('backdrop') ? 0 : 1200)); if (back !== g) return;
      await V.preload(ch); if (back !== g) return;
      await g.start(ch); for (let i = 0; i < 10 && (g.loading || i < 2); i++) { if (g.loading) await g.loading; await settle(); }
      if (back !== g) return; if (g.state !== 'play') return dropBackdrop();
      g.events = g.events.filter(e => !/^(sound|music|ambience|energy|hush)$/.test(e.type)); await g.advance(2); V.frame(g, 0.03, 0.03, true); await V.cast.ready();
      if (back === g) g.ready = true;
    } catch (e) { console.warn(e); if (back === g) dropBackdrop(); }
  })();
}
function teardown() { dropBackdrop(); online?.leave(); if (app.g) { app.g.tap = null; app.g.stop(); app.g = null; } if (dev) dev.g = null; endT = 0; }
async function enter(what, scene, o, meta) {
  const my = ++gen; show('loading'); curtain(true, meta.kicker, meta.title, meta.tip); teardown(); audio.stopAll(); audio.pause(false);
  try {
    const ch = typeof what === 'string' ? await loadChapter(what) : what; if (my !== gen) return null;
    if (backLoad) { await Promise.race([backLoad, new Promise(r => setTimeout(r, 15000))]); backLoad = null; if (my !== gen) return null; }
    if (!CAPTURE) V.sweep();
    const pack = ch.mode ? 'barks' : ch.id; if (app.pack && app.pack !== pack && app.pack !== 'barks') audio.unload(app.pack);
    const env = makeEnv({ voice: o.plain ? undefined : (c, id) => audio.length(c, id), mouth: l => audio.mouth(l), speech: audio.speech ? l => audio.speech(l) : undefined, load: async (g, def) => {
      const t = setTimeout(() => { if (app.g === g && app.screen === 'play' && !CAPTURE) curtain(true); }, 400);
      try { await V.load(g, def); } finally { clearTimeout(t); if (app.g === g && app.screen === 'play') { curtain(false); last = performance.now(); } } } });
    const g = app.g = new Game(env, { auto: AUTO, quick: QUICK, level: prefs.level, aspect: innerWidth / innerHeight, ...o });
    tune(g); dev.g = g; hud.reset(); g.tap = e => { o.tap?.(e); onEvent(g, e); };
    await Promise.all([V.preload(ch), Promise.resolve(audio.load(pack)).catch(e => console.warn(e)), pack !== 'barks' && Promise.resolve(audio.load('barks')).catch(e => console.warn(e))]); if (my !== gen) return null; app.pack = pack;
    await g.start(ch, scene);
    for (let i = 0; i < 30 && (g.loading || i < 3); i++) { if (g.loading) await g.loading; await settle(); }
    if (my !== gen) return null;
    V.frame(g, 0, 0); curtain(false); show('play'); last = performance.now(); app.runs++; document.body.dataset.runs = app.runs;
    return g;
  } catch (e) { console.error(e); if (my === gen) fatal('This chapter could not be opened. Check your connection and try again.'); return null; }
}
function autosave(g) { if (g && run?.story && !AUTO && g.state !== 'done') save.checkpoint(Save.checkpoint(save.data, run.i, g.index, { vars: g.saved, memory: g.memory, stats: g.savedStats, from: run.from })); }

async function play(id, scene = 0) {
  const i = chapterIndex(id); if (i < 0) return playMode(id);
  const c = CHAPTERS[i], back = AUTO ? null : Save.resumeAt(save.data, i, scene);
  memory ||= JSON.parse(JSON.stringify(save.data.memo.m || {}));
  run = { story: true, i, from: back ? back.from : scene, skips: 0, log: [] }; save.start('story-v1');
  const g = await enter(id, scene, { memory, vars: back?.vars, stats: back?.stats }, { kicker: `Chapter ${i + 1}`, title: c.title, tip: c.blurb });
  if (!g) return; autosave(g);
  if (!g.ui.title) g.title(c.title, back ? `Welcome back · ${g.scene.title || ''}` : `Chapter ${i + 1}`, 3.5);
  if (prefs.online && !AUTO) online.join(g, { kind: 'story', chapter: i });
}
async function playMode(id, o = {}) {
  const live = online.modes().find(m => m.id === id);
  run = { story: false, id, log: [], o }; save.hold(); if (live?.board) save.start(live.board);
  const M = live || MODES[id] || { title: id };
  const g = await enter(live ? live.chapter({ ...o, solo: AUTO }) : id, +(Q.get('scene') || 0), { quick: live ? false : QUICK, vars: o.vars }, { kicker: live ? 'Together' : 'Side tale', title: M.title, tip: M.blurb });
  if (g && live && !AUTO) online.join(g, { kind: id, ...o });
}
function onEvent(g, e) {
  if (g !== app.g) return;
  online?.event(e, g);
  if (e.type === 'scene' && app.screen === 'play') autosave(g);
  else if ((e.type === 'line' || e.type === 'skipped') && run && !e.line.bark) { run.log.push(e.line); if (run.log.length > 16) run.log.shift(); }
  else if (e.type === 'hurt') { if (e.target === g.player) dev.rumble(0.6, 100); else if (e.src === g.player) dev.rumble(e.heavy ? 0.5 : 0.2, 50); }
  else if (e.type === 'sound' && prefs.captions) caption(e.name);
}
const CAPTIONS = { roar: 'ogre roars', dragon_roar: 'dragon roars', dragon_growl: 'dragon growls', dragon_purr: 'dragon purrs', dragon_whimper: 'dragon whimpers', fire_breath: 'fire roars', bray: 'donkey brays', knock: 'knocking', door_slam: 'door slams', door_burst: 'door bursts open', door_creak: 'door creaks', creak: 'creaking', cheer: 'crowd cheers', gasp_crowd: 'crowd gasps', laugh_crowd: 'crowd laughs', aww: 'crowd sighs', applause: 'applause', trumpet: 'trumpets', bell: 'bell rings', gong: 'gong', thunder: 'thunder', splash_big: 'big splash', explosion_small: 'blast', glass_break: 'glass shatters', wood_break: 'wood splinters', crumble: 'stone crumbles', rumble: 'rumbling', whistle: 'whistle', transform: 'magic swirls', magic_chime: 'magic chimes', wings: 'wings beat', chain_rattle: 'chains rattle', snore: 'snoring', bird_song: 'birdsong' };
let cap = { text: '', t: 0 };
function caption(n) { if (CAPTIONS[n]) cap = { text: `[${CAPTIONS[n]}]`, t: 2.5 }; }

function toMenu() { autosave(app.g); gen++; teardown(); run = null; audio.stopAll(); audio.pause(false); V.clear(); save.menu(); refresh(); curtain(false); show('menu'); audio.music('title', { energy: 0.4 }); showBackdrop(); delete document.body.dataset.state; focus('play'); }
function refresh() {
  const d = save.data, on = Save.started(d), c = CHAPTERS[Math.min(d.ch, CHAPTERS.length - 1)];
  $('playl').textContent = on ? 'Continue' : 'Open the book'; $('plays').textContent = `${CHAPTERS.indexOf(c) + 1}. ${c.title}${d.sc ? ` · scene ${d.sc + 1}` : ''}`;
  $('record').textContent = on ? `${Save.cleared(d)} of ${CHAPTERS.length} chapters · ★ ${Save.starSum(d)}` : `${CHAPTERS.length} chapters · fully voiced`;
  $('online').textContent = prefs.online ? 'Companions: on' : 'Companions: off'; $('online').setAttribute('aria-pressed', prefs.online);
}
function pause() {
  const g = app.g; if (app.screen !== 'play' || !g) return;
  const others = online.extras(g).elsewhere || [];
  autosave(g); if (!shared(g)) online.leave(); audio.pause(true); show('paused');
  $('pk').textContent = run?.story ? `Chapter ${run.i + 1} · scene ${g.index + 1} of ${g.chapter.scenes.length}` : 'Paused';
  $('pt').textContent = run?.story ? CHAPTERS[run.i].title : modeTitle(run?.id) || 'Paused';
  $('restart').hidden = !!shared(g);
  $('pn').textContent = [hud.txt(g.ui.goal) || g.scene?.title, run?.story && !AUTO ? 'Your place is saved at the start of this scene.' : ''].filter(Boolean).join(' — ');
  $('skipscene').hidden = $('restartch').hidden = !run?.story;
  $('others').replaceChildren(...others.map(o => { const b = el('button', '', `Join ${o.name} in ${CHAPTERS[o.ch].title}`); b.onclick = () => play(CHAPTERS[o.ch].id, o.sc); return b; }));
  $('log').hidden = !run?.log.length; $('log').lastElementChild.replaceChildren(...(run?.log || []).map(l => { const li = el('li'); if (l.who !== 'narrator') li.append(el('b', '', l.name + ' ')); li.append(l.text); return li; }));
  focus('resume');
}
function resume() { if (app.screen !== 'paused') return; audio.pause(false); show('play'); last = performance.now(); if (run?.story && prefs.online && !AUTO) online.join(app.g, { kind: 'story', chapter: run.i }); else if (run && online.modes().some(m => m.id === run.id) && online.g !== app.g) online.join(app.g, { kind: run.id, ...run.o }); }
// A shared arena keeps its seat while the menu is open.
const shared = g => !!(g?.arena?.ref && !g.arena.ref.local);
const modeTitle = id => online.modes().find(m => m.id === id)?.title || MODES[id]?.title;

function finish(g) {
  const won = g.state === 'done', R = $('result'); R.dataset.kind = g.state; $('rstats').replaceChildren(); $('rstars').textContent = '';
  const stat = (k, v) => $('rstats').append(el('dt', '', k), el('dd', '', String(v)));
  const btn = (id, t, fn) => { const b = $(id); b.hidden = !t; if (t) { b.textContent = t; b.onclick = () => { if (performance.now() - shown < 300) return; sfx('ui_ok'); fn(); }; } };
  const shown = performance.now(), again = skip => { show('play'); endT = 0; last = performance.now(); if (skip) { run.skips = (run.skips || 0) + 1; g.skipScene(); } else g.retry(); };
  btn('rquit', 'Main menu', toMenu);
  if (won) {
    const s = Math.round(g.stats.time), own = g.vars.result;
    if (run.story) {
      const i = run.i, stars = Save.rate(g.stats, { skips: run.skips, scenes: g.chapter.scenes.length }), score = Math.min(Save.MAX_SCORE, g.stats.score + stars * 250), next = CHAPTERS[i + 1];
      $('rk').textContent = next ? `Chapter ${i + 1} complete` : 'The End'; $('rt').textContent = CHAPTERS[i].title; $('rstars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      $('rx').textContent = next ? '' : 'And they all lived… well, you know how it goes.';
      stat('Score', score.toLocaleString('en-US'));
      save.finish(!run.from && !run.skips && prefs.level > 0 && prefs.speed === 1 ? score : null, Save.complete(save.data, i, stars, score, g.memory, CHAPTERS.length));
      btn('rnext', next ? `Next: ${next.title}` : 'Main menu', () => (next ? play(next.id) : toMenu())); btn('ralt', 'Play again', () => play(CHAPTERS[i].id)); if (!next) btn('rquit');
    } else { $('rk').textContent = 'Finished'; $('rt').textContent = own?.title || modeTitle(run.id) || 'Done'; $('rx').textContent = own?.text || ''; stat('Score', g.stats.score.toLocaleString('en-US')); online.leave(); save.finish(own?.ranked === false || prefs.level === 0 || prefs.speed < 1 ? null : Math.min(Save.MAX_SCORE, g.stats.score) || null); const r = run; btn('rnext', 'Play again', () => playMode(r.id, r.o)); btn('ralt'); }
    stat('Time', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
    if (g.stats.bonks) stat('Foes flattened', g.stats.bonks); if (g.stats.perfect) stat('Perfect moments', g.stats.perfect); if (g.stats.found) stat('Keepsakes found', g.stats.found);
    sfx('win');
  } else {
    const err = g.state === 'error';
    $('rk').textContent = err ? 'A page got stuck' : 'Oh dear'; $('rt').textContent = err ? 'Something went wrong' : 'Try that again?'; $('rx').textContent = err ? 'You can retry this scene or skip ahead.' : g.why;
    btn('rnext', 'Try again', () => again(false)); btn('ralt', run?.story ? 'Skip this scene' : '', () => again(true));
  }
  show('result'); focus('rnext');
}

async function loop(now) {
  requestAnimationFrame(loop);
  const wall = Math.max(0, (now - last) / 1000), dt = Math.min(0.1, wall);
  if (busy) return; last = now; dev.poll(dt);
  if (back?.ready && app.screen === 'menu' && !document.querySelector('dialog[open]')) {
    busy = true; const b = back;
    try { await b.advance(1, Math.min(dt, 0.05)); if (back === b) { V.frame(b, dt, dt); document.body.classList.add('live'); } } catch (e) { console.warn(e); dropBackdrop(); }
    busy = false; return;
  }
  const g = app.g; if (!g || (app.screen !== 'play' && !(app.screen === 'paused' && shared(g)))) return;
  busy = true;
  try {
    const max = QUICK ? 40 : TUNE.maxStepsPerFrame; let sim = 0, real = 0;
    // Even slices of this frame's time, never longer than the fixed step, so motion stays smooth at any refresh rate.
    const span = QUICK ? Math.min(dt * 8, max * TUNE.stepSec) : Math.min(dt, max * TUNE.stepSec), n = span > 0 ? Math.ceil(span / TUNE.stepSec - 0.05) || 1 : 0, h = n ? span / n : 0;
    // Speech keeps to the clock even when frames are too slow for the simulation to follow.
    g.lag = !QUICK && n && wall < 1 ? Math.max(0, wall - span) / n : 0;
    for (let i = 0; i < n && !g.loading; i++) { dev.apply(); g.step(h); sim += g.dt || 0; real += h; await settle(); if (app.g !== g) break; }
    if (app.g === g && app.screen === 'paused') { online.update(g, real); V.frame(g, sim, real); }
    if (app.g === g && app.screen === 'play') {
      online.update(g, real); V.frameDt = QUICK ? undefined : dt; V.frame(g, sim, real); V.frameDt = undefined;
      if ((cap.t -= real) <= 0) cap.text = '';
      hud.update(g, real, { voiced: !!(g.line && audio.length(g.chapter.id, g.line.id)), caption: prefs.captions && g.barking ? `${g.barking.name}: ${g.barking.text}` : cap.text, where: run?.story ? `${run.i + 1}. ${CHAPTERS[run.i].title}` : '', ...online.extras(g) });
      const net = online.label; if ($('net').textContent !== net) { $('net').textContent = net; $('net').hidden = $('emote').hidden = !net; }
      Object.assign(document.body.dataset, { state: g.state, ch: g.chapter.id, scene: g.index });
      if (QUICK && g.state === 'play' && g.sceneT > (+Q.get('cap') || 1e9)) g.skipScene();
      if (g.state !== 'play' && (endT += dt) > (QUICK ? 0.05 : 0.9)) finish(g);
    }
  } catch (e) { if (!app.err) { app.err = String(e.stack || e); console.error(e); } }
  busy = false;
}

// ---------------------------------------------------------------- menus
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function buildBook() {
  const d = save.data, box = $('book'); box.replaceChildren();
  for (const p of PARTS) {
    box.append(el('h3', '', p.title)); const grid = el('div', 'grid'); box.append(grid);
    CHAPTERS.forEach((c, i) => {
      if (c.part !== p.id) return;
      const cell = el('div', 'cell' + (i === d.ch ? ' cur' : '')), b = el('button', 'chap'); b.dataset.ch = c.id;
      if (thumbs[c.id]) { const im = el('img'); im.src = assets.url(thumbs[c.id]); im.alt = ''; im.loading = 'lazy'; b.append(im); }
      const st = +d.stars[i], mid = i === d.ch && !QUICK ? d.sc : 0;
      b.append(el('span', 'num', String(i + 1)), el('b', '', c.title), el('small', '', mid ? `Continue from scene ${mid + 1}` : c.blurb), el('em', '', `${speakerName(c.hero)}${st ? '  ' + '★'.repeat(st) : ''}`));
      b.onclick = () => { sfx('ui_ok'); $('d-book').close(); play(c.id, mid); };
      const more = el('button', 'more', 'Scenes'); more.setAttribute('aria-label', `Scenes in ${c.title}`); more.onclick = () => { sfx('ui_ok'); buildScenes(i); };
      cell.append(b, more); grid.append(cell);
    });
  }
}
async function buildScenes(i) {
  const c = CHAPTERS[i], box = $('book'); let ch; try { ch = await loadChapter(c.id); } catch { return; }
  const back = el('button', 'more', '‹ All chapters'); back.onclick = () => { sfx('ui_back'); buildBook(); };
  const ol = el('ol', 'scenes');
  ch.scenes.forEach((s, k) => { const li = el('li'), b = el('button'); b.dataset.scene = k; b.append(el('span', 'num', String(k + 1)), el('span', '', s.title || `Scene ${k + 1}`), el('small', '', s.film ? clock(s.film[0]) : '')); b.onclick = () => { sfx('ui_ok'); $('d-book').close(); play(c.id, k); }; li.append(b); ol.append(li); });
  box.replaceChildren(back, el('h3', '', c.title), ol, el('p', 'note', 'Times show where each scene happens in the film.')); box.scrollTop = 0; ol.querySelector('button')?.focus();
}
function buildModes() {
  const list = [...online.modes(), ...Object.entries(MODES).filter(([id]) => LOADERS[id]).map(([id, m]) => ({ id, ...m }))];
  const go = (id, o) => { sfx('ui_ok'); $('d-modes').close(); playMode(id, o); };
  $('modes').replaceChildren(...list.map(m => {
    if (m.picks) { const box = el('div', 'mode'), row = el('div', 'picks'); for (const p of m.picks) { const b = el('button', '', p.label); b.dataset.mode = m.id; b.dataset.who = p.who; b.onclick = () => go(m.id, { who: p.who }); row.append(b); } box.append(el('b', '', m.title), el('small', '', m.blurb || ''), row); return box; }
    const b = el('button', 'mode'); b.dataset.mode = m.id; b.append(el('b', '', m.title), el('small', '', m.blurb || '')); b.onclick = () => go(m.id); return b; }));
}
function buildOptions() {
  const box = $('opts'), top = box.scrollTop; box.replaceChildren();
  const row = (label, ...kids) => { const r = el('label', 'opt'); r.append(el('span', '', label), ...kids); box.append(r); return r; };
  const set = (k, v) => { prefs[k] = v; applyPrefs(); };
  const slider = (k, label, lo = 0, hi = 1, step = 0.05) => { const i = el('input'), o = el('output', '', Math.round(prefs[k] * 100) + '%'); Object.assign(i, { type: 'range', min: lo, max: hi, step, value: prefs[k], id: 'o-' + k }); i.oninput = () => { set(k, +i.value); o.textContent = Math.round(i.value * 100) + '%'; }; row(label, i, o); };
  const check = (k, label) => { const i = el('input'); Object.assign(i, { type: 'checkbox', checked: prefs[k], id: 'o-' + k }); i.onchange = () => { set(k, i.checked); sfx('ui_move'); }; row(label, i); };
  const select = (k, label, opts, after) => { const s = el('select'); s.id = 'o-' + k; for (const [v, t] of opts) s.add(new Option(t, v)); s.value = prefs[k]; s.onchange = () => { set(k, typeof prefs[k] === 'number' ? +s.value : s.value); after?.(); }; row(label, s); };
  box.append(el('h3', '', 'Sound'));
  check('muted', 'Mute everything'); slider('master', 'Volume'); slider('voice', 'Voices'); slider('music', 'Music'); slider('sfx', 'Effects');
  check('subs', 'Subtitles'); slider('subSize', 'Subtitle size', 0.8, 1.6); check('captions', 'Describe sounds');
  box.append(el('h3', '', 'Picture'));
  select('tier', 'Quality', LEVELS.map(l => [l, { auto: 'Automatic', min: 'Minimal' }[l] || l[0].toUpperCase() + l.slice(1)]), () => { V.R.setTier(prefs.tier); resize(); });
  slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('motion', 'Camera motion'); slider('dof', 'Depth of field');
  box.append(el('h3', '', 'Play'));
  select('level', 'Challenge', [[0, 'Relaxed'], [1, 'Normal'], [2, 'Tough']]); slider('speed', 'Game speed', 0.5, 1, 0.1);
  check('assist', 'Assists (hold instead of tapping, aim help)'); check('holdCombo', 'Hold to keep attacking'); check('strollCam', 'Film-style camera for talk during play'); check('online', 'Play alongside other travellers');
  box.append(el('h3', '', 'Controls'));
  slider('sens', 'Look sensitivity', 0.3, 2.5); check('invert', 'Invert look'); check('rumble', 'Vibration');
  if (dev.device !== 'touch') {
    check('toggleRun', 'Toggle running'); check('dragLook', 'Drag to look (keep the pointer free)');
    for (const a in KEYS) { const b = el('button', 'key', prefs.keys[a].map(keyName).join(' / ')); b.type = 'button';
      b.onclick = () => { b.textContent = 'Press a key…'; dev.capture = code => { if (code !== 'Escape') { const prev = prefs.keys[a][0]; for (const k in prefs.keys) if (k !== a && prefs.keys[k].includes(code)) { prefs.keys[k] = prefs.keys[k].filter(x => x !== code); if (!prefs.keys[k].length) prefs.keys[k] = [prev]; } prefs.keys[a] = [code]; applyPrefs(); dev.rebind(); } buildOptions(); }; };
      row(NAMES[a], b); }
    const r = el('button', '', 'Reset keys'); r.onclick = () => { prefs.keys = structuredClone(KEYS); applyPrefs(); dev.rebind(); buildOptions(); }; box.append(r);
  }
  box.scrollTop = top;
}
function buildHelp() {
  const P = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', '', '', 'L3'], t = $('helpt'); t.replaceChildren();
  const tr = (cells, h) => { const r = el('tr'); for (const c of cells) r.append(el(h ? 'th' : 'td', '', c)); t.append(r); };
  tr(['', 'Keyboard', 'Touch', 'Gamepad'], 1); tr(['Move', 'W A S D', 'Left thumb', 'Left stick']); tr(['Look', 'Mouse', 'Drag right side', 'Right stick']);
  for (const a of ['use', 'jump', 'run', 'roar', 'hit', 'heavy', 'grab', 'dodge', 'sneak', 'skip']) tr([NAMES[a], prefs.keys[a].map(keyName).join(' / '), a === 'run' ? 'Push fully' : TOUCH_NAMES[a], a === 'skip' ? 'D-pad ↓' : P[PAD[a]]]);
  tr(['Choose', '1–4', 'Tap', 'D-pad, A']); tr(['Wave to companions', 'G', '☺', 'Back']); tr(['Pause', 'Esc', 'II', 'Start']);
}
async function loadCredits() {
  const box = $('credits'); if (box.textContent) return; box.textContent = '…';
  const parts = [await fetch(assets.url('assets/credits.txt')).then(r => (r.ok ? r.text() : '')).catch(() => '')];
  box.textContent = parts.filter(Boolean).join('\n\n').replace(/^#+ /gm, '').replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)') || 'Made for labs.';
}
function bind() {
  const on = (id, fn, s = 'ui_ok') => $(id).addEventListener('click', () => { sfx(s); fn(); });
  on('play', () => (QUICK ? play(Q.get('ch') || CHAPTERS[0].id, +(Q.get('scene') || 0)) : play(CHAPTERS[Math.min(save.data.ch, CHAPTERS.length - 1)].id, save.data.sc)));
  on('online', () => { prefs.online = !prefs.online; applyPrefs(); refresh(); });
  on('pausebtn', pause); on('resume', resume); on('emote', () => online.emote());
  on('restart', () => { resume(); app.g.retry(); }); on('restartch', () => play(CHAPTERS[run.i].id)); on('skipscene', () => { resume(); run.skips++; app.g.skipScene(); }); on('quit', toMenu, 'ui_back');
  for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => { sfx('ui_ok'); const id = b.dataset.open; ({ book: buildBook, modes: buildModes, opts: buildOptions, help: buildHelp })[id](); $('d-' + id).showModal(); if (id === 'book') $('book').querySelector('.cur')?.scrollIntoView({ block: 'center' }); });
  $('about').addEventListener('toggle', () => $('about').open && loadCredits());
  for (const d of document.querySelectorAll('dialog')) { d.querySelector('[data-close]').onclick = () => { sfx('ui_back'); d.close(); }; d.addEventListener('click', e => { if (e.target === d) d.close(); }); d.addEventListener('close', () => { dev.capture = null; }); }
  addEventListener('keydown', e => { if (app.screen === 'paused' && !document.querySelector('dialog[open]') && (e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) { e.preventDefault(); resume(); } });
  dev.onPause = () => setTimeout(pause); dev.onEmote = () => online.emote();
  dev.onMenu = i => { const d = document.querySelector('dialog[open]'), scope = d || document.querySelector('.screen:not([hidden])'); if (!scope) return; if (i === 1) return d ? d.close() : resume(); if (i === 9 && !d) return resume();
    const bs = [...scope.querySelectorAll('button,input,select')].filter(b => b.offsetParent), k = bs.indexOf(document.activeElement); if (!bs.length) return;
    if (i >= 12 && i <= 15) bs[(k + (i === 13 || i === 15 ? 1 : bs.length - 1) + bs.length) % bs.length].focus(); else if (i === 0) (bs[k] || bs[0]).click(); };
  const hide = () => { if (app.screen === 'play' && !QUICK) pause(); if (app.screen === 'paused') online.leave(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); }); addEventListener('pagehide', hide);
}
function resize() { V.resize(innerWidth, innerHeight); if (back) back.aspect = innerWidth / innerHeight; if (app.g) { app.g.aspect = innerWidth / innerHeight; if (app.screen === 'paused') V.frame(app.g, 0, 0); } }
function sandbox(id, o = {}) {
  const marks = Object.keys(SETS[id].marks || {}), cast = String(o.cast ?? Q.get('cast') ?? 'shrek,donkey').split(',').filter(Boolean);
  return { id: 'sandbox', mode: true, lines: {}, sets: [id], cast, scenes: [{ id: 'look', set: id, variant: o.variant ?? Q.get('variant') ?? '', light: Q.get('light') || undefined, async play(g) {
    if (cast[0]) g.hero(cast[0], marks[0] || [0, 0]); cast.slice(1).forEach((c, i) => g.add(c, marks[i + 1] || g.player.at(2 + i * 1.5, 0, 3))); await g.until(() => false); } }] };
}

async function boot() {
  $('reload').onclick = () => location.reload();
  let M; try { M = await Promise.all([import('./view.js'), import('../audio/index.js'), import('./assets.js'), import('../play/modes.js'), import('./thumbs.js')]); }
  catch (e) { console.error(e); return fatal('The game could not be downloaded. Check your connection and reload.'); }
  assets = M[2].assets; MODES = M[3].MODES || {}; thumbs = M[4].THUMBS;
  if (thumbs.menu) { const art = k => `url("${new URL(assets.url(thumbs[k] || thumbs.menu), location.href)}")`; $('menu').style.setProperty('--art', art('menu')); $('menu').style.setProperty('--art-tall', art('menu-tall')); $('menu').classList.add('art'); }
  audio = app.audio = M[1].createAudio({ capture: CAPTURE, assets });
  if (!CAPTURE) import('../../audio-session.js').then(m => { app.session = m.audioSession({ muted: prefs.muted, connect: (c, out) => { audio.attach(c, out); applyPrefs(); } }); }).catch(() => {});
  try { V = app.V = await M[0].createView($('scene'), { tier: LEVELS.includes(Q.get('q')) ? Q.get('q') : prefs.tier, capture: CAPTURE, settings: prefs, audio, sets: SETS, models: MODELS }); }
  catch (e) { console.error(e); return fatal('This game needs WebGL 2. Try a newer browser or turn on hardware acceleration.'); }
  let lostT = 0;
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); autosave(app.g); if (app.screen === 'play' && !CAPTURE) pause(); lostT = setTimeout(() => fatal('The graphics stopped. Your progress is saved; reload to carry on.'), 5000); });
  $('scene').addEventListener('webglcontextrestored', () => { clearTimeout(lostT); setTimeout(() => { if (app.g && app.screen === 'paused') V.frame(app.g, 0, 0); }, 100); });
  dev = app.dev = new Devices($('scene'), prefs); dev.onDevice = syncTouch; dev.bindTouch($('touch'));
  hud = app.hud = new Hud(dev, prefs);
  online = app.online = new Online({ feed: t => hud.feed(t), sfx, prefs, get g() { return app.g; } });
  applyPrefs(); resize(); addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 300));
  Object.assign(app, { play, playMode, toMenu, pause, resume, sandbox, tune: TUNE });
  import('../play/tune.js').then(m => { app.brawl = m.BRAWL; }).catch(() => {});
  Object.defineProperty(app, 'save', { get: () => save.data });
  if (CAPTURE) { document.body.classList.add('capture'); (await import('./capture.js')).install({ app, V, hud, audio, sandbox, showHud: on => { app.hideHud = !on; $('hud').hidden = !on; syncTouch(); }, load: (ch, s, o) => enter(ch, s, o, {}) }); return; }
  bind();
  try { const { createProgress } = await import('../../progress.js'); const real = createProgress('shrek', { initial: Save.blank(), valid: Save.valid, legacy: () => null }); if (AUTO) save.mount = real.mount; else save = real; } catch {}
  requestAnimationFrame(t => { last = t; loop(t); });
  if (Q.get('set') && SETS[Q.get('set')]) { run = { id: 'sandbox', log: [] }; enter(sandbox(Q.get('set')), 0, {}, { title: Q.get('set') }); }
  else if (!QUICK && Q.get('ch')) play(Q.get('ch'), +(Q.get('scene') || 0)); else toMenu();
  save.mount?.({ hosts: [$('host')], boards: BOARDS, describe: d => `Chapter ${d.ch + 1} · ${Save.cleared(d)}/${CHAPTERS.length} done`, apply: () => { memory = null; refresh(); }, ready: c => online.setClient(c) });
}
boot().catch(e => { console.error(e); fatal('The game could not start: ' + e.message); });
