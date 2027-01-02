// Boot, menus and the frame loop.
import { T } from '../core/tuning.js';
import { Director, autopilot } from '../core/director.js';
import { clamp } from '../core/world.js';
import { layoutsFor, layout } from '../core/layouts.js';
import { chapter, scene, isSolemn, isMourning } from '../core/script.js';
import { nameOf } from '../core/roster.js';
import { asset } from '../core/rev.js';
import * as Save from '../core/save.js';
import { Governor, LEVELS as TIERS, lighter } from '../core/governor.js';
import { ACTS, CHAPTERS, chapterIndex } from '../campaign.js';
import { GAMES, HOME } from '../play/index.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Hud, $, el } from './hud.js';
import { Sound, CAPTIONS } from '../audio/sound.js';
import { Voices } from '../audio/voice.js';
import { Link, MODE, LIVE } from './live.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer'), QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const DEV = params.has('set') || params.has('game');
const NOSAVE = AUTO || DEV || TRAILER;
const fmt = n => Math.round(n).toLocaleString('en-GB');
const clone = o => JSON.parse(JSON.stringify(o));

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'trainspotting.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', voice: 1, music: 0.7, sfx: 0.8, muted: false, subs: true, captions: false, auto: true, assist: false, hints: true, text: 1, speed: 1,
  shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.3 : 1, rumble: true, invert: false, sens: 1, toggleRun: false, crew: true, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
const BEST = 'trainspotting.best-v1', bests = () => { const b = store.get(BEST); return b && typeof b === 'object' ? b : {}; };
const MEMO = 'trainspotting.run-v1'; // choices and marks gathered so far in the chapter under way
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };
let progress = { data: Save.blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {} };

// ---------------------------------------------------------------- state
let V, S, view, stage, hud, input, sound, voices, link;
let game = null, demo = null, ci = 0, screen = 'loading', back = 'title', autoQ = 'high', acc = 0, last = 0, runId = 0, chain = Promise.resolve(), result = null, rsel = 0, idleT = 0;
const perf = { down: null }, gov = new Governor(coarse), CAP = 'trainspotting.cap-v1';

function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function loading(on, kick, text) {
  const l = $('loading');
  if (on) { $('lkick').textContent = kick; $('ltext').textContent = text; l.hidden = false; l.classList.remove('done'); }
  else { l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 320); }
}
function build(fn) { const job = chain.then(fn); chain = job.catch(() => {}); return job; }

const SCREENS = { title: 'title', chapters: 'chapters', paused: 'pausemenu', opts: 'opts-screen', info: 'info', ending: 'ending' };
function show(name) {
  screen = name; document.body.dataset.screen = name;
  for (const k in SCREENS) $(SCREENS[k]).hidden = k !== name;
  $('hud').hidden = name !== 'play';
  if (name !== 'play') $('arrow').hidden = true;
  input.enabled = name === 'play'; input.clear(); input.mode = '';
  syncInput();
  if (name !== 'play') sound.update(null, 0);
}
const focus = id => { if (!coarse) $(id)?.focus({ preventScroll: true }); };

function controlsOf(g) {
  if (!g || g.mode !== 'play' || g.talk || g.choice || result) return null;
  if (g.game) return g.game.controls;
  if (g.roam) return { move: true, act: g.items.some(i => !i.mark) ? 'Use' : '', run: !g.roam.sneak };
  return null;
}
function syncInput() {
  const g = game, c = controlsOf(g);
  const m = !g || screen !== 'play' ? '' : result ? 'menu' : g.choice ? 'choose' : g.talk ? 'talk' : c ? 'play' : '';
  if (m !== input.mode) { input.mode = m; if (m === 'menu' || screen !== 'play') input.clear(); else input.settle(); }
  input.mouseActs = !!g?.game && (!c?.move || !!c?.click); input.freeAim = !!c?.aim; input.tapActs = !!g?.game && !c?.move && !c?.look;
  hud.pads(m === 'play' ? c : null, g?.widget, !!g?.game);
}

// ---------------------------------------------------------------- menus
function refresh() {
  const d = progress.data, r = Save.resumeAt(d);
  $('playlabel').textContent = d.started ? 'Continue' : 'Play';
  $('playsub').textContent = d.started ? `${r.ch + 1}. ${CHAPTERS[r.ch].title}` : '';
  $('crew').textContent = `Crew: ${prefs.crew ? 'on' : 'off'}`; $('crew').setAttribute('aria-pressed', prefs.crew);
  $('crew').title = 'See other players in the same places and help each other along';
  hud.data('done', Save.countDone(d));
}
function drop() { runId++; link.leave(); voices.stop(); voices.held = null; game?.teardown(); game = null; result = null; hud.clear(); }
function toTitle() { drop(); progress.menu(); refresh(); show('title'); sound.score('title'); focus('play'); startDemo(); }

async function startDemo() {
  if (demo || params.get('q') === 'min' || QUICK) return;
  const id = runId;
  try {
    const { titleScene } = await import('./title.js');
    const ch = chapter({ id: 'title', scenes: [scene(titleScene)] }), L = await layoutsFor(ch);
    const d = new Director(ch, {}, { layouts: L }); d.start(0);
    await build(async () => { if (id !== runId) return; await stage.load(d); if (id !== runId) return; stage.noBars = true; demo = d; });
  } catch (e) { console.warn(e); }
}

function openChapters() {
  if (game) { drop(); progress.menu(); }
  const d = progress.data, box = $('chaplist'), B = bests(); box.textContent = '';
  ACTS.forEach((a, ai) => {
    box.append(el('h3', '', `${ai + 1}. ${a.title}`)); const grid = el('div', 'grid'); box.append(grid);
    for (const c of CHAPTERS.filter(c => c.ai === ai)) {
      const b = el('button', `chap${Save.isDone(d, c.i) ? ' done' : ''}${d.started && d.ch === c.i ? ' here' : ''}`); b.type = 'button'; b.dataset.ch = c.id;
      b.append(el('span', 'n', String(c.i + 1).padStart(2, '0')), el('b', '', c.title), el('small', '', c.blurb), el('em', '', (Save.isDone(d, c.i) ? (B[c.id] > 0 ? `✓ ${fmt(B[c.id])} · ` : '✓ Played · ') : '') + c.kind));
      b.onclick = () => { sound.play('ui'); launch(c.i, 0); };
      const more = el('button', 'more', 'Scenes'); more.type = 'button'; more.setAttribute('aria-label', `Scenes in ${c.title}`); more.onclick = () => { sound.play('ui'); openScenes(c); };
      const cell = el('div', 'cell'); cell.append(b, more); grid.append(cell);
    }
  });
  show('chapters'); if (!coarse) (box.querySelector('.here') || box.querySelector('button'))?.focus();
}

async function openScenes(c) {
  openInfo(`${c.i + 1}. ${c.title}`, b => b.append(el('p', '', c.blurb)));
  try {
    const ch = (await c.load()).default; if (screen !== 'info') return;
    const nav = el('nav', 'scenes'); ch.scenes.forEach((s, i) => { const b = el('button', i ? '' : 'main', `${i + 1}. ${s.title || s.id}`); b.type = 'button'; if (s.place) b.append(el('small', '', s.place)); b.onclick = () => { sound.play('ui'); launch(c.i, i); }; nav.append(b); });
    $('infobody').append(nav); if (!coarse) nav.firstChild?.focus({ preventScroll: true });
  } catch (e) { console.warn(e); $('infobody').append(el('p', '', 'These scenes could not be loaded.')); }
}

// ---------------------------------------------------------------- running a chapter
function hooks(id) {
  return {
    dur: l => (QUICK ? 0.05 : voices.dur(l)),
    load: (sc, go) => {
      const g = game; hud.data('mode', ''); loading(true, g.ch.live ? 'Live' : `${ci + 1}. ${CHAPTERS[ci]?.title || ''}`, sc.title || '');
      build(async () => {
        if (id !== runId) return;
        if (perf.down && prefs.quality === 'auto') { autoQ = perf.down; perf.down = null; gov.scale = 1; makeView(autoQ); applyPrefs(); await view.init(); }
        demo = null; stage.noBars = false; stage.cine = null;
        await stage.load(g); if (id !== runId) return;
        hud.clear(); hud.text('where', g.ch.live ? 'Five-a-side' : `${CHAPTERS[ci]?.title || ''} · ${sc.title || ''}`);
        loading(false); show('play'); acc = 0; idleT = 0; gov.rest();
        if (!NOSAVE && !g.ch.live) { progress.checkpoint(Save.mark(progress.data, ci, g.si)); store.set(MEMO, g.memo()); }
        go();
        if (sc.card !== false && sc.title && !g.ch.live) hud.card({ title: sc.title, sub: sc.place || '' });
        const nx = g.ch.scenes[g.si + 1]; if (nx && !QUICK) setTimeout(() => { if (id === runId) S.preload(nx).catch(() => {}); }, 4000);
        attach();
      }).catch(e => { console.error(e); if (id === runId) fail('This scene could not be loaded. Check your connection and reload; your progress is saved.'); });
    },
    on: (e, x) => { if (id === runId) handle(e, x); },
  };
}
function attach() { if (!game || NOSAVE && !params.has('net')) return; if (game.ch.live) link.attach(game, LIVE); else if (prefs.crew) link.attach(game, MODE); }

let runs = 0;
async function run(ch, si, L, memo) {
  const id = ++runId;
  hud.data('runs', ++runs); hud.data('live', ch.live ? 1 : 0); hud.data('mode', ''); hud.data('kind', '');
  const g = game = new Director(ch, hooks(id), { games: GAMES, layouts: L, seed: NOSAVE ? 7 : (Date.now() & 0xffff) });
  g.assist = prefs.assist; g.auto = prefs.auto || AUTO;
  if (memo) g.recall(memo);
  g.start(si);
}
async function launch(i, si = 0, resume = false) {
  drop(); ci = i; const id = runId, C = CHAPTERS[i];
  loading(true, `Chapter ${i + 1}`, C.title); show('loading');
  try {
    const ch = (await C.load()).default; const [L] = await Promise.all([layoutsFor(ch), QUICK ? null : voices.load(C.id, T.voiceWaitSec)]);
    if (id !== runId) return;
    if (!NOSAVE) progress.start(MODE);
    const at = typeof si === 'string' && isNaN(+si) ? Math.max(0, ch.scenes.findIndex(s => s.id === si)) : +si || 0;
    const memo = resume && !NOSAVE ? store.get(MEMO) : null;
    run(ch, at, L, memo && memo.si === at && at > 0 ? memo : null);
  } catch (e) { console.error(e); fail(`This chapter could not be loaded. ${params.has('debug') ? e.message : 'Check your connection and reload.'}`); }
}
async function launchLive() {
  drop(); const id = runId; loading(true, 'Live', 'Five-a-side'); show('loading');
  try { const { liveChapter } = await import('./fives.js'); const ch = liveChapter(link), L = await layoutsFor(ch); if (id !== runId) return; if (!NOSAVE) progress.start(LIVE); run(ch, 0, L); }
  catch (e) { console.error(e); fail('The match could not be loaded.'); }
}
// ?set=name or ?game=name&set=name: look around a set or try one game.
async function launchDev() {
  const gm = params.get('game'), set = params.get('set') || HOME[gm] || 'volley', L = { [set]: await layout(set) };
  let o = {}; try { o = JSON.parse(params.get('o') || '{}'); } catch { /* ignore */ }
  const cast = {}; (params.get('cast') || '').split(',').filter(Boolean).forEach((m, i) => { cast['c' + i] = [m, L[set].a['s' + i] ? 's' + i : 'mid2', params.get('anim') || 'idle']; });
  const tags = (params.get('tags') || '').split(',').filter(Boolean);
  run(chapter({ id: 'dev', scenes: [scene({ id: 'dev', title: set, set, tags, cast, card: false, look: params.get('look') || 'day', inside: params.get('inside') || undefined, me: [params.get('me') || 'renton', params.get('at') || 'start'],
    *run(g) { if (gm) for (;;) { const r = yield g.play(gm, { goal: gm, ...o }); g.toast(`Score ${r.score.toFixed(2)}`); yield 1; } else yield g.free('', () => false); } })] }), 0, L);
}

function handle(e, x) {
  const g = game; stage.handle(e, x); sound.handle(e, x);
  switch (e) {
    case 'line': if (!QUICK) voices.say(x.line); if (g.talk) { const n = g.talk.L[g.talk.i + 1]; if (n) voices.clip(n.key); } break;
    case 'hush': voices.stop(); break;
    case 'choose': hud.choose(x, i => pickChoice(i)); break;
    case 'chose': hud.choose(null); break;
    case 'toast': hud.toast(x.text, x.kind); break;
    case 'hint': hud.hint(x); break;
    case 'card': hud.card(x); break;
    case 'sfx': hud.caption(CAPTIONS[x.name]); break;
    case 'shake': if (x > 0.25) input.rumble(Math.min(1, x), 120); break;
    case 'use': link.deed(); idleT = 0; break;
    case 'game': idleT = 0; if (!g.ch.live) hud.data('played', +(document.body.dataset.played || 0) + 1); if (x.o.hint || x.help) hud.hint(x.mash ? x.help : x.o.hint || x.help, 7); break;
    case 'won': link.deed(2); if (!x.skipped && x.score > 0.85) hud.toast('Brilliant', 'good'); break;
    case 'settled': if (!x.skipped && !isMourning(g)) link.deed(); break;
    case 'cleared': if (!isSolemn(g)) link.cleared(); break;
    case 'round': if (!NOSAVE) { progress.finish(x.points || null, Save.recordLive(progress.data, x.points || 0)); progress.start(LIVE); } break;
    case 'end': {
      const score = Math.min(T.scoreMax, x.rating); voices.stop();
      const B = bests(), id = CHAPTERS[ci]?.id, was = +B[id] || 0, full = g.cleared >= g.ch.scenes.length, grave = isMourning(g);
      if (!NOSAVE && !grave && score > was) store.set(BEST, { ...B, [id]: score });
      const versus = was && full && score ? (score > was ? ' · New best' : ` · Best ${fmt(was)}`) : '';
      if (!NOSAVE) store.set(MEMO, null);
      if (!NOSAVE) progress.finish(!prefs.assist && score > 0 ? score : null, Save.record(progress.data, ci, score));
      hud.data('done', Save.countDone(progress.data));
      const nx = CHAPTERS[ci + 1];
      const kick = n => `Chapter ${ci + 1} complete` + (score && !grave ? ` · ${fmt(n)} / ${fmt(T.chapterMax)}${versus}` : '');
      showResult({ kick: kick(score), count: score && !grave && !QUICK && prefs.motion > 0 ? { to: score, kick } : null, title: CHAPTERS[ci]?.title || '', text: nx ? `Next: ${nx.title}. ${nx.blurb}` : 'Right up to the very end.', kind: 'end', go: nx ? 'Continue' : 'Finish', fn: () => (nx ? launch(ci + 1, 0) : ending()), alt: 'Replay', altFn: () => launch(ci, 0) });
      if (nx && !QUICK) voices.fetch(nx.id);
      break;
    }
  }
}
function pickChoice(i) { if (game?.choice && game.choice.t * 1000 >= T.chooseGuardMs) game.choose_(i); }

function showResult(r) {
  result = r; rsel = 0; $('result').dataset.kind = r.kind || ''; $('rkick').textContent = r.kick; $('rtitle').textContent = r.title; $('rtext').textContent = r.text; $('rgo').textContent = r.go; $('ralt').textContent = r.alt || ''; $('ralt').hidden = !r.alt;
  if (r.count) countUp(r);
  $('rgo').onclick = () => { closeResult(); r.fn(); }; $('ralt').onclick = () => { closeResult(); r.altFn(); }; $('rmenu').onclick = () => { closeResult(); openChapters(); };
  hud.card(null); hud.vis('result', true); markResult(); syncInput();
}
function countUp(r) {
  const t0 = performance.now(); let tick = 0;
  const f = now => {
    if (result !== r) return; const u = clamp((now - t0) / 1000 / T.countUpSec, 0, 1);
    $('rkick').textContent = r.count.kick(u < 1 ? Math.round(r.count.to * (1 - (1 - u) ** 3) / 10) * 10 : r.count.to);
    if (u * 8 >= tick && u < 1) sound.play('count', 0.5, 1 + tick++ * 0.06);
    if (u < 1) requestAnimationFrame(f);
  };
  f(t0);
}
const rbtns = () => [...$('result').querySelectorAll('button')].filter(b => !b.hidden);
function markResult() { rbtns().forEach((b, i) => b.classList.toggle('sel', i === rsel && input.device !== 'touch' && i > 0)); }
function closeResult() { result = null; hud.vis('result', false); }
function ending() { drop(); progress.menu(); [...$('roll').children].forEach((e, i) => e.style.setProperty('--i', i >> 1)); $('endtext').textContent = `${Save.countDone(progress.data)} of ${CHAPTERS.length} chapters played. Total score ${fmt(progress.data.total)}.`; show('ending'); sound.score('escape'); focus('endgo'); startDemo(); }

function pause() {
  if (screen !== 'play' || !game) return;
  const g = game; voices.pause(); link.leave();
  $('pkick').textContent = g.ch.live ? 'Live match' : `Chapter ${ci + 1} · scene ${g.si + 1} of ${g.ch.scenes.length}`;
  $('ptitle').textContent = g.sc.title || 'Paused'; $('pgoal').textContent = g.goalText || '';
  $('skipscene').hidden = $('restart').hidden = $('prec').hidden = !!g.ch.live;
  const jl = $('joinlist'); jl.textContent = '';
  for (const p of lastPeers) { if (g.ch.live || p.ch === ci || !CHAPTERS[p.ch]) continue; const b = el('button', '', `Join ${p.name}: ${CHAPTERS[p.ch].title}`); b.type = 'button'; b.onclick = () => launch(p.ch, p.sc); jl.append(b); }
  show('paused'); focus('resume');
}
let lastPeers = [];
function resume() { if (!game) return toTitle(); show('play'); voices.resume(); attach(); last = performance.now(); }

// ---------------------------------------------------------------- loop
function adapt(raw) {
  if (prefs.quality !== 'auto' || params.has('q')) return;
  if (gov.feed(raw)) fit();
  if (gov.down && autoQ !== 'low') { gov.down = false; perf.down = lighter(autoQ); }
}
// Scales the picture from what the level would draw at this size.
function fit() {
  if (view.fixed) return view.resize();
  const short = Math.min(innerWidth, innerHeight), full = Math.min(devicePixelRatio || 1, 2) * view.q.scale;
  view.dynScale = gov.factor(devicePixelRatio, view.q.scale, short, view.q.maxH); view.resize();
  // should the renderer ever clamp before scaling, hand it the plain factor
  if (Math.min(view.W, view.H) < Math.min(short * full, view.q.maxH) * gov.scale - 3) { view.dynScale = gov.scale; view.resize(); }
}
function draw(dt) { view.render(dt); if (!view.post) $('veil').style.opacity = view.grade.fade.toFixed(2); }

function step(g, h, look) {
  let inp = result ? {} : AUTO ? autopilot(g, { talk: !QUICK }) : input.read();
  if (g.game?.controls.look && !AUTO) { inp.dx = look[0]; inp.dy = look[1]; look[0] = look[1] = 0; }
  try { g.update(h, inp); } catch (e) { crash(e); }
}
function crash(e) { console.error(e); const g = game; if (!g || result) return; g.mode = 'idle'; hud.data('crash', 1); showResult({ kind: 'crash', kick: 'Something broke', title: 'This scene stumbled', text: params.has('debug') ? String(e.message) : 'You can try it again or move on.', go: 'Try again', fn: () => g.start(g.si), alt: 'Skip scene', altFn: () => { g.mode = 'play'; g.skipScene(); } }); }

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, 0.25);
  input.pollPad(dt);
  if (demo && stage.d === demo && !game) { if (screen === 'title' || screen === 'ending') { demo.update(dt); stage.update(dt); draw(dt); adapt(raw); } return; }
  const g = game; if (screen !== 'play' || !g || g.mode === 'load' || stage.d !== g) return;
  const h = 1 / T.stepHz, look = input.takeLook(dt);
  if (!g.game?.controls.look && input.mode === 'play') stage.look(look[0], look[1]);
  if (input.zoom) { stage.zoom = clamp(stage.zoom + input.zoom, 0.6, 1.6); input.zoom = 0; }
  stage.autoFollow = AUTO || input.device !== 'keys';
  const fast = QUICK && !g.ch.live, speed = fast ? 12 : g.game && !g.ch.live ? prefs.speed : 1;
  acc += dt * speed; let n = 0; const maxN = fast ? 180 : 15;
  while (acc >= h - 1e-6 && n++ < maxN) { step(g, h, look); acc -= h; if (game !== g || g.mode === 'load') return; }
  if (n >= maxN) acc = 0;
  if (g.mode === 'fail' && !result && g.failT * 1000 > (QUICK ? 0 : T.retryDelayMs)) {
    if (AUTO) g.fails > 2 ? g.pass() : g.retry();
    else showResult({ kind: 'fail', kick: 'Unlucky', title: g.failWhy, text: g.fails > 1 ? 'It gets a little easier each time.' : 'Have another go, or skip ahead.', go: 'Try again', fn: () => g.retry(), alt: 'Skip', altFn: () => g.pass() });
  }
  if (QUICK && result && g.mode === 'end' && (result.t = (result.t || 0) + dt) > 1.5 && params.has('loop')) $('rgo').click();
  if (game !== g) return;
  if (g.walking) { idleT = g.me.b.speed > 0.5 ? 0 : idleT + dt; if (idleT > T.hintAfterSec) { idleT = 0; hud.hint('Follow the orange marker. You can skip any scene from the pause menu.'); } }
  else if (g.game && !g.talk && !g.choice && !g.ch.live && !result) {
    const i = g.inp || {}; idleT = i.x || i.y || i.act || i.held || i.alt || i.dx || i.lane !== undefined || i.key ? 0 : idleT + dt;
    if (idleT > T.gameIdleSec) { idleT = -T.gameIdleSec; hud.hint(`${g.game.mash ? g.game.help : g.game.o.hint || g.game.help || ''} You can skip any scene from the pause menu.`.trim(), 7); }
  }
  link.update(dt);
  if (link.live) lastPeers = [...link.peers.values()];
  const peers = link.live && !g.ch.live ? link.here(g) : [];
  const grave = !g.ch.live && isSolemn(g); if (grave !== hushed) { hushed = grave; $('hud').classList.toggle('hushed', grave); }
  stage.level = voices.level; if (stage.level && voices.cur) { stage.level.t = voices.time; stage.level.ch = voices.id; stage.level.key = voices.cur.l.key; } syncInput(); sound.update(g, dt);
  stage.update(dt * (g.game && !g.ch.live && !QUICK ? prefs.speed : 1), peers); draw(dt);
  const cur = g.talk || g.voice;
  hud.update(g, dt, { voiced: !!cur && prefs.voice > 0 && !prefs.muted && !!sound.c && voices.dur(cur.line) > 0, controls: controlsOf(g), stage });
  hud.data('ch', ci); hud.data('scene', g.si); hud.data('mode', result ? 'result' : g.talk ? 'talk' : g.choice ? 'choose' : g.game ? 'game' : g.roam ? 'roam' : g.mode); hud.data('score', g.score); hud.data('voiced', voices.played); hud.data('peers', link.peers.size); hud.data('kind', g.game?.name || '');
  if (g.ch.live && g.game?.m) hud.data('online', g.game.online ? 1 : 0);
  adapt(raw);
}

// ---------------------------------------------------------------- settings
function pickQuality() {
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
  const old = $('scene'); if (view) { old.replaceWith(old.cloneNode()); try { view.r.dispose(); view.r.forceContextLoss(); } catch { /* gone */ } }
  const c = $('scene'); view = new V.View(c, q); c.dataset.quality = q;
  fit();
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (c.isConnected && !TRAILER) store.set(CAP, { q: lighter(q), until: Date.now() + 864e5 }); if (c.isConnected) fail('The graphics context was lost. Reload to continue; your progress is saved.'); });
  stage = new S.Stage(view); input?.attach(c);
}
function applyPrefs() {
  Object.assign(stage.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion });
  document.documentElement.style.setProperty('--ts', prefs.text);
  sound.apply(); if (prefs.voice <= 0) voices.stop();
  if (game) { game.assist = prefs.assist; game.auto = prefs.auto || AUTO; }
}
async function setQuality() {
  params.delete('q'); const q = wantQuality(); if (q === view.qname) return;
  const g = game; hud.data('mode', ''); loading(true, 'Settings', 'Changing the picture');
  await build(async () => { demo = null; makeView(q); applyPrefs(); await view.init(); if (g && g === game) { await stage.load(g); if (g.talk) stage.cutFor = { by: g.talk.by, line: g.talk.line }; } }).catch(e => { console.warn(e); fail('The picture could not be changed. Reload to continue.'); });
  loading(false); if (!g) startDemo();
}
function openOpts() {
  back = screen; const box = $('optlist'); box.textContent = '';
  const row = (label, c) => { const r = el('label', 'opt'); r.append(el('span', '', label), c); box.append(r); return c; };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const range = (k, label, min = 0, max = 1, st = 0.05) => { const i = row(label, el('input')); Object.assign(i, { type: 'range', min, max, step: st, value: prefs[k] }); i.dataset.k = k; i.oninput = () => set(k, +i.value); };
  const toggle = (k, label) => { const b = row(label, el('button')); b.type = 'button'; b.dataset.k = k; const f = () => { b.textContent = prefs[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', prefs[k]); }; f(); b.onclick = e => { e.preventDefault(); set(k, !prefs[k]); f(); sound.play('ui'); }; };
  const cap = s => s[0].toUpperCase() + s.slice(1);
  box.append(el('h3', '', 'Sound'));
  range('voice', 'Voices'); range('music', 'Music'); range('sfx', 'Effects'); toggle('muted', 'Mute everything');
  box.append(el('h3', '', 'Picture'));
  const s = row('Graphics quality', el('select')); for (const l of LEVELS) if (l !== 'min' || prefs.quality === 'min') s.append(new Option(l === 'auto' ? `Automatic (${cap(autoQ)})` : cap(l), l)); s.value = prefs.quality; s.onchange = () => { set('quality', s.value); setQuality(); };
  range('text', 'Text size', 0.8, 1.5); range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion and distortion');
  box.append(el('h3', '', 'Play'));
  toggle('subs', 'Subtitles'); toggle('captions', 'Captions for sounds'); toggle('auto', 'Advance dialogue automatically'); toggle('hints', 'Hints');
  toggle('assist', 'Assist: gentler challenges'); range('speed', 'Challenge speed', 0.5, 1, 0.1); toggle('crew', 'Play alongside a live crew');
  box.append(el('h3', '', 'Controls'));
  range('sens', 'Look sensitivity', 0.3, 2.5); toggle('invert', 'Invert look'); toggle('toggleRun', 'Toggle run'); toggle('rumble', 'Vibration');
  if (!coarse) {
    for (const [a, label] of ACTIONS) { const b = row(label, el('button', '', prefs.keys[a].map(keyName).join(' / '))); b.type = 'button'; b.onclick = e => { e.preventDefault(); b.textContent = 'Press a key…'; input.capture = code => { if (code !== 'Escape' || a === 'pause') { prefs.keys[a] = [code, ...DEFAULT_KEYS[a].slice(1).filter(c => c !== code)]; savePrefs(); } b.textContent = prefs.keys[a].map(keyName).join(' / '); }; }; }
    const r = row('Reset keys', el('button', '', 'Reset')); r.type = 'button'; r.onclick = e => { e.preventDefault(); prefs.keys = clone(DEFAULT_KEYS); savePrefs(); const b0 = back; openOpts(); back = b0; };
  }
  show('opts'); $('opts-screen').querySelector('.back').focus({ preventScroll: true });
}
function openInfo(title, fill) { back = screen; $('infotitle').textContent = title; const b = $('infobody'); b.textContent = ''; fill(b); show('info'); b.scrollTop = 0; }
function about(b) {
  b.append(el('h3', '', 'Controls')); const dl = el('dl');
  for (const [k, v] of [['Move', 'WASD or arrow keys · left stick · drag on the left of the screen'], ['Look', 'Drag the mouse, Z / C · right stick · drag on the right'], ['Action', 'E, Space, Enter or click · A · orange button'], ['Second action', 'Q or F · X'], ['Run', 'Shift · RT · push the stick far'], ['Choose', '1–4 or click'], ['Skip conversation', 'X · Y'], ['Help your crew', 'G'], ['Pause', 'Esc or P']]) dl.append(el('dt', '', k), el('dd', '', v));
  b.append(dl, el('h3', '', 'Credits')); const pre = el('pre', '', 'Loading…'); b.append(pre);
  fetch(asset('CREDITS.txt')).then(r => r.text()).then(t => { pre.textContent = t; }).catch(() => { pre.textContent = 'Credits unavailable.'; });
}
function recap(b) { if (!game?.heard.length) b.append(el('p', '', 'Nothing yet.')); for (const l of game?.heard || []) { const p = el('p', l.vo ? 'vo' : ''); if (!(l.vo && l.who === 'renton')) p.append(el('b', '', l.as || nameOf(l.who))); p.append(l.text); b.append(p); } }
function goBack() {
  if (screen === 'opts' || screen === 'info') { input.capture = null; show(back); refresh(); }
  else if (screen === 'chapters') toTitle(); else if (screen === 'paused') resume();
}

function menu(a, i) {
  if (screen !== 'play') {
    if (a === 'back') return goBack();
    const root = $(SCREENS[screen]); if (!root) return; const bs = [...root.querySelectorAll('button')].filter(b => !b.hidden && b.offsetParent);
    const at = bs.indexOf(document.activeElement);
    if (a === 'nav' && i) bs[(at + i + bs.length) % bs.length]?.focus(); else if (a === 'ok') (bs[at] || bs[0])?.click();
    return;
  }
  if (a === 'pause') return pause();
  if (result) { const bs = rbtns(); if (a === 'nav' && i) { rsel = (rsel + i + bs.length) % bs.length; markResult(); } else if (a === 'ok') bs[rsel]?.click(); return; }
  if (a === 'pick') pickChoice(i); else if (a === 'nav' && i) hud.nav(i); else if (a === 'ok') pickChoice(hud.sel);
  else if (a === 'skip') game?.skipTalk(); else if (a === 'aid') aid();
}
let hushed = false;
function aid() { if (hushed) return; const r = link.aid(); if (r) { hud.toast(r, 'good'); sound.play('good'); } }

function bindUi() {
  const on = (id, fn) => { $(id).onclick = () => { sound.play('ui'); fn(); }; };
  on('play', () => { const r = Save.resumeAt(progress.data); launch(r.ch, r.sc, true); });
  on('select', openChapters); on('pselect', openChapters); on('live', launchLive);
  on('crew', () => { prefs.crew = !prefs.crew; savePrefs(); refresh(); });
  on('settings', openOpts); on('psettings', openOpts); on('about', () => openInfo('Controls & credits', about)); on('prec', () => openInfo('What was said', recap));
  on('resume', resume); on('restart', () => { const g = game; closeResult(); voices.held = null; show('play'); g.start(g.si); });
  on('skipscene', () => { const g = game; closeResult(); voices.held = null; show('play'); if (g.mode === 'idle') g.mode = 'play'; g.skipScene(); });
  on('quit', toTitle); on('endgo', toTitle); on('endabout', () => openInfo('Controls & credits', about)); on('pausebtn', pause); on('skipbtn', () => game?.skipTalk()); on('aidbtn', aid);
  for (const b of document.querySelectorAll('.back')) b.onclick = () => { sound.play('back'); goBack(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && !AUTO) pause(); else last = performance.now(); });
  addEventListener('pagehide', () => { if (!AUTO) pause(); link.leave(); });
}

async function boot() {
  try {
    if (TRAILER) window.__capture = 1;
    [V, S] = await Promise.all([import('../gfx/view.js'), import('./stage.js')]);
    autoQ = pickQuality(); const cap = store.get(CAP); if (cap && cap.until > Date.now() && TIERS.indexOf(cap.q) >= 0 && TIERS.indexOf(cap.q) < TIERS.indexOf(autoQ)) autoQ = cap.q;
    try { makeView(wantQuality()); } catch (e) { console.warn(e); return fail('This game needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
    await view.init();
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  input = new Input($('scene'), prefs); input.bindTouch($('touch')); input.onMenu = menu; hud = new Hud(prefs, input);
  sound = new Sound(prefs); voices = new Voices(sound);
  link = new Link({ status: (s, text) => { hud.text('net', text || ''); const sh = link.world?.shout, call = !!sh?.live && !sh.by.includes(link.seat); hud.text('aidbtn', call ? 'Chip in' : 'Lend a hand'); hud.vis('aidbtn', s === 'live' && game && !game.ch.live && (link.peers.size > 0 || call)); hud.data('net', s); }, toast: (t, k) => { if (!isSolemn(game)) hud.toast(t, k); }, boost: v => { if (!game) return; const d = v - game.boost; game.boost = v; if (game.game && !game.ch.live) game.game.ease = clamp(game.game.ease + d, 0, 0.6); } });
  sound.onReady = () => { const c = game && (game.talk || game.voice); if (c && screen === 'play') { c.t = 0; voices.say(c.line); } };
  applyPrefs();
  const resize = fit; addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 300));
  if (params.has('clean')) document.body.classList.add('clean');
  const api = { get game() { return game; }, get screen() { return screen; }, get view() { return view; }, get stage() { return stage; }, get save() { return progress.data; }, hud, input, link, prefs, sound, voices, launch, launchLive, run, step, draw, T, CHAPTERS, GAMES, Director, autopilot, layoutsFor, show, loading };
  if (TRAILER) { const { installTrailer } = await import('./trailer.js'); $('loading').hidden = true; document.body.dataset.screen = 'trailer'; await installTrailer(api); return; }
  bindUi();
  try { const mod = await import('../../../progress.js'); progress = mod.createProgress('trainspotting', { initial: Save.blank(), valid: Save.validSave, legacy: () => null, describe: Save.describe }); } catch { /* memory only */ }
  window.TS = api;
  const c = chapterIndex(params.get('ch'));
  last = performance.now(); requestAnimationFrame(frame);
  if (DEV) launchDev().catch(e => fail(e.message));
  else if (c >= 0) launch(c, params.get('s') || 0);
  else if (params.has('live')) launchLive();
  else { toTitle(); loading(false); if (!QUICK) voices.fetch(CHAPTERS[Save.resumeAt(progress.data).ch].id); }
  if (NOSAVE && !params.has('net')) return;
  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Best chapter', [LIVE]: 'Best match' }, describe: Save.describe, apply: () => refresh(), formatScore: fmt, ready: cl => link.setClient(cl) });
  const offline = () => { if (!link.client) link.unavailable = true; };
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
}
boot();
