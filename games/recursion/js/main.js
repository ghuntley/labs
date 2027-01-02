// Boot, screens and the main loop.
import { T, FEEL } from '../core/tuning.js';
import { Game, readSec } from '../core/game.js';
import { CHAPTERS, SPEAKERS } from '../story/index.js';
import { PLACES } from '../core/layouts.js';
import { N, LIMITS, SIGNALS, blank, blankState, validSave, merge } from '../core/net.js';
import { Case, LocalHub, NAMES, TRAITS, SITES, SIDE, describe as clue } from '../core/case.js';
import { clamp, wrap } from '../core/util.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Hud, el, fmt, nameOf } from './hud.js';
import { Sound, CAPTIONS } from './audio.js';
import { Link, PEER_COLORS } from './live.js';
import { TIERS, TIER_NAMES, validQuality, autoQuality, lowerTier, Governor } from './gfx/quality.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1 plays fast on autopilot for automated tests. Nothing is saved unless &keep=1.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay'), KEEP = !AUTO || params.has('keep');
const clone = o => JSON.parse(JSON.stringify(o));
const wait = ms => new Promise(r => setTimeout(r, ms));
const LAST = CHAPTERS.length;

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* private mode */ } } };
const PREF = 'recursion.prefs-v1', MARK = 'recursion.mark-v1', EASED = 'recursion.eased-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const prefs = { quality: 'auto', voice: 0.9, music: 0.7, sfx: 0.8, muted: false, subtitles: true, captions: false, autoText: true, textSize: 1, hints: true,
  shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0 : 1, assist: false, speed: 1, sens: 1, invert: false, toggleRun: false, online: true, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!validQuality(prefs.quality)) prefs.quality = 'auto';
for (const [k, a, b] of [['voice', 0, 1], ['music', 0, 1], ['sfx', 0, 1], ['shake', 0, 1], ['flash', 0, 1], ['motion', 0, 1], ['sens', 0.4, 2], ['speed', 0.5, 1], ['textSize', 0.8, 1.4]]) prefs[k] = clamp(Number.isFinite(prefs[k]) ? prefs[k] : a, a, b);
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };
// A tier a phone or tablet had to fall back to is remembered for a week.
const eased = () => { const e = store.get(EASED); return e && TIERS.includes(e.q) && Date.now() - e.at < 7 * 864e5 ? e.q : null; };
const ease = q => { if (coarse && !AUTO && !params.has('q') && prefs.quality === 'auto') store.set(EASED, { q, at: Date.now() }); };

// ---------------------------------------------------------------- progress
const count = m => { let n = 0; for (; m; m &= m - 1) n++; return n; };
const cap = (k, v) => clamp(Math.floor(v) || 0, 0, LIMITS[k]);
const describe = d => `${d.ch ? `Chapter ${d.ch}` : 'Not started'} · ${count(d.done)}/${LAST} finished · ${d.solved} case${d.solved === 1 ? '' : 's'} solved`;
let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.checkpoint(d); }, checkpoint(d) { this.data = d; store.set('recursion.local-v1', d); }, menu() {} };
const record = o => { const d = { ...progress.data }; for (const k in o) d[k] = cap(k, o[k]); return d; };
const stamp = () => Math.max(Math.floor(Date.now() / 1000), progress.data.at);
// The shared save moves on at each step. A bookmark on this device follows every line.
function bookmark() { const d = progress.data, m = store.get(MARK); return m && validSave(m) ? merge(m, d) : d; }

// ---------------------------------------------------------------- state
let view, hud, input, sound, link, G;
let game = null, kase = null, hub = null, screen = 'loading', sheet = '', busy = false, runId = 0, acc = 0, last = 0, gov = new Governor(), autoTier = 'medium';
let taught = {}, first = false, entry = 0, skipped = false, surge = 0, result = null, endT = 0, running = false, sig = 0, skipT = -1, netT = 0;

function loading(on, t) {
  const l = $('loading'); if (t) $('loadtext').textContent = t; clearTimeout(loading.h);
  if (on) { l.hidden = false; l.classList.remove('done'); document.body.dataset.loading = '1'; }
  else { delete document.body.dataset.loading; l.classList.add('done'); loading.h = setTimeout(() => { l.hidden = true; }, 350); }
}
function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; screen = 'error'; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function show(name) {
  screen = name; document.body.dataset.screen = name;
  $('title').hidden = name !== 'title'; $('pausemenu').hidden = name !== 'paused'; $('result').hidden = name !== 'result'; $('hud').hidden = name !== 'play';
  input.enabled = name === 'play'; input.clear(); skipT = -1; running = false;
}
const focus = id => { if (!input.touch) $(id).focus({ preventScroll: true }); };

async function guard(job, text) {
  const id = runId; busy = true; const h = setTimeout(() => { if (id === runId && busy) loading(true, text); }, 300);
  try { const ok = await job; return ok !== false && id === runId; }
  catch (e) { console.warn(e); if (id === runId) fail('Part of the world failed to load. Check your connection and try again.'); return false; }
  finally { clearTimeout(h); if (id === runId) { busy = false; loading(false); acc = 0; last = performance.now(); gov.grace = 2; input.clear(); } }
}

// ---------------------------------------------------------------- flow
function refresh() {
  const d = bookmark(), s = d.ch > 0, c = CHAPTERS[Math.max(0, d.ch - 1)];
  $('playt').textContent = s ? 'Continue' : 'Begin';
  $('plays').textContent = s ? `Chapter ${c.n}: ${c.title}${(d.sc || d.step) && c.scenes[d.sc] ? ` · ${c.scenes[d.sc].title}` : ''}` : `Chapter 1: ${c.title}`;
  $('chaps').textContent = d.done ? `${count(d.done)} of ${LAST} finished` : `${LAST} chapters, all open`;
}
function stop() {
  runId++; sound.stop(); sound.pause(false); link.leave(); link.state = blankState();
  game = kase = hub = result = null; busy = false; surge = 0; view.g = null; view.back = null; cues.length = 0; cue = null;
  loading(false);
}
async function toTitle() {
  stop(); const id = runId; progress.menu(); hud.reset(); refresh(); show('title'); focus('play');
  sound.setMood('title'); sound.setAmb('lab');
  try { await view.backdrop(); } catch (e) { console.warn(e); }
  if (id === runId) view.fade = 1;
}
function goOnline() { if (prefs.online && !QUICK) link.attach(); netLabel(); }

function keep(share = false) {
  const g = game; if (!g || !KEEP || g.mode === 'end') return;
  const s = g.save, d = record({ ch: s.ch, sc: s.scene, step: s.step, sub: s.at, pts: s.score, at: stamp() });
  store.set(MARK, d); if (share) progress.checkpoint(d);
}
const carryOn = () => { const d = bookmark(); startGame(d.ch || 1, d.ch ? d.sc : 0, d.ch ? { step: d.step, at: d.sub, score: d.pts } : {}); };
const loadChapter = n => import(`../story/ch${n}.js`).then(m => m.default);

async function startGame(n, scene = 0, at = {}) {
  stop(); hud.reset(); hud.log = []; taught = {}; skipped = false; first = true; closeSheet();
  progress.start('chapter-v1'); document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  show('play'); goOnline();
  let ch; const heard = sound.enter(n);
  if (!await guard(Promise.all([loadChapter(n), Promise.race([heard, wait(T.voiceWaitSec * 800)])]).then(r => { ch = r[0]; }), CHAPTERS[n - 1].title)) return;
  game = new Game(ch, { scene, step: at.step || 0, at: at.at || 0, score: at.score || 0, auto: AUTO, assist: prefs.assist, manual: !prefs.autoText && !AUTO, voice: l => sound.sec(l) });
  game.fast = QUICK; game.resumed = !!(at.step || at.at);
  pump();
}
const mood = () => game?.sc.music || 'mystery';

async function enterScene(g) {
  input.clear(); sound.stop(); hud.between(); view.back = null;
  if (!await guard(view.enter(g), g.sc.title)) return;
  sound.setMood(mood()); sound.setAmb(view.K.amb);
  const who = `You are ${SPEAKERS[g.p.who] || g.p.who}`, sec = QUICK ? 0.4 : 1; entry = g.score;
  if (g.resumed) { g.resumed = false; hud.card('Resuming', g.ch.title, `${g.sc.title} · ${who}`, 3 * sec); }
  else if (first) hud.card(`${g.ch.book} · Chapter ${g.ch.n}`, g.ch.title, `${g.sc.title} · ${g.sc.date} · ${who}`, 4.5 * sec);
  else hud.card(g.sc.date, g.sc.title, g.ch.scenes[g.si - 1]?.play.who !== g.p.who ? who : '', 3.2 * sec);
  first = false; hud.text('chap', `${g.ch.n}. ${g.ch.title}`); hud.text('date', g.sc.date);
  g.begin(); keep(true);
}

const K = a => `<kbd>${keyName(prefs.keys[a][0])}</kbd>`;
const MOVE = () => ['up', 'left', 'down', 'right'].map(K).join('');
function teach(k, desk, touch, sec = 7) { if (!prefs.hints || AUTO || taught[k]) return; taught[k] = 1; hud.hint(input.touch ? touch : desk, sec); }
const RUNMOOD = { heli: 'awe', coast: 'road', truck: 'road', kayak: 'mystery', line: 'awe' };
function teachGame(E) {
  if (E.kind === 'deduce') teach('deduce', `Choose with <kbd>1</kbd>–<kbd>${E.opts.length}</kbd> or click`, 'Tap an answer');
  if (E.kind === 'sort') teach('sort', `${K('left')} or ${K('right')} to sort each memory`, 'Tap a side, or swipe left or right');
  if (E.kind === 'map') teach('map', `${MOVE()} or drag to drift · follow the sparks to each fragment · avoid red shards`, 'Use the stick or drag · follow the sparks · avoid red shards', 9);
  if (E.kind === 'run') teach('run', `${K('left')} ${K('right')} steer · ${K('act')} boost`, 'Steer with the stick or by dragging · tap Boost', 6);
  if (E.kind === 'sneak') teach('sneak', `${MOVE()} move · keep out of the guards' sight`, "Keep out of the guards' sight");
  if (E.kind === 'hold') teach('hold' + E.mode, { steady: `Hold ${K('act')} or the mouse to push right, release to drift left`, force: `Press ${K('act')} or click when the marker is in the band`, embody: `Tap ${K('act')} or click quickly, or hold it` }[E.mode] || '',
    { steady: 'Hold anywhere to push right, let go to drift left', force: 'Tap anywhere when the marker is in the band', embody: 'Tap quickly, or hold anywhere' }[E.mode] || '', 8);
}

async function pump() {
  const g = game; if (!g) return;
  while (g.ev.length && game === g) {
    const e = g.ev.shift();
    if (e.type === 'scene') { await enterScene(g); if (game !== g) return; continue; }
    if (e.type === 'game') {
      const E = e.eng; input.clear(); hud.hint(''); hud.vis('card', false); hud.timers.card = 0;
      if (['run', 'map', 'sneak'].includes(E.kind)) {
        hud.between(); if (!await guard(view.startGame(E), E.st.title)) return;
        sound.setMood(E.kind === 'run' ? RUNMOOD[E.st.id] || 'chase' : E.kind === 'map' ? (E.cfg.dark ? 'dread' : 'wonder') : 'tense');
        sound.setAmb(E.kind === 'run' ? view.cv.th.amb : E.kind === 'map' ? 'mind' : view.K.amb);
        if (E.kind !== 'sneak') view.flash([0.8, 0.9, 1], 0.4);
      }
      sound.event(e); teachGame(E); continue;
    }
    if (e.type === 'gameEnd') {
      hud.hint(''); hud.ask(null); hud.say(null); input.clear();
      if (view.cv || view.back) { hud.between(); if (!await guard(view.endGame(), g.sc.title)) return; sound.setMood(mood()); sound.setAmb(view.K.amb); }
      if (e.score) { if (surge > 0) g.add(e.score * 0.5); hud.pop(`+${fmt(e.score * (surge > 0 ? 1.5 : 1))}`); link.charge(2); }
      sound.event(e); continue;
    }
    view.event(e); sound.event(e);
    switch (e.type) {
      case 'step':
        keep(true);
        if (e.st.k === 'explore') {
          input.clear(); hud.hint(''); if (hud.timers.card > 2) hud.timers.card = 2;
          teach('move', `${MOVE()} move · drag to look · ${K('act')} examine · or click a marker`, 'Left thumb moves · drag to look · or tap a glowing marker');
          if (g.canEcho) { if (taught.echo === undefined && hud.timers.hint > 0) taught.echoLater = 1; else teach('echo', `${K('echo')} shifts between the present and the gray echo of another timeline`, 'Tap <b>Echo</b> to see the gray memory of another timeline', 8); }
        }
        break;
      case 'say': keep(); if (g.t > 5) teach('talk', prefs.autoText ? `${K('act')} or click for the next line · hold <b>Next</b> to skip ahead` : `${K('act')} or click to continue`, 'Tap for the next line · hold <b>Next</b> to skip ahead', 5); break;
      case 'choose': input.clear(); hud.hint(''); keep(); break;
      case 'use':
        if (e.pts) { if (surge > 0) g.add(e.pts * 0.5); hud.pop(`+${fmt(e.pts * (surge > 0 ? 1.5 : 1))}`); link.charge(1); }
        if (e.s.clue) hud.toast('Clue', e.s.clue, e.s.layer === 'echo' ? 'echo' : '', 6);
        hud.hint(''); keep(true); break;
      case 'echo': if (g.mode === 'explore') hud.pop(g.echo ? 'Gray timeline' : 'Present'); break;
      case 'cmd': if (e.c === 'sfx') hud.caption(CAPTIONS[e.a[0]]); else if (e.c === 'shift') hud.caption('Reality shudders'); break;
      case 'ev': hud.event(e.e, g.eng); break;
      case 'end': chapterEnd(g); return;
    }
  }
}

function chapterEnd(g) {
  const n = g.ch.n, d = progress.data, score = cap('best', g.score), fin = n === LAST;
  sound.stop(); result = { n, score }; endT = 0; hud.data('score', Math.round(g.score));
  if (KEEP) { const s = record({ ch: fin ? 0 : n + 1, sc: 0, step: 0, sub: 0, pts: 0, done: d.done | (1 << (n - 1)), best: Math.max(d.best, score), at: stamp() }); store.set(MARK, s); progress.finish(score > 0 && !prefs.assist && !skipped && !AUTO ? score : null, s); }
  $('resk').textContent = fin ? 'The end' : `Chapter ${n} complete`; $('rest').textContent = fin ? 'Recursion' : g.ch.title;
  $('resn').textContent = fin ? 'Every life, remembered. Thank you for playing.' : '';
  $('resn').hidden = !fin; $('ress').textContent = '0'; $('result').dataset.score = score;
  const st = g.stats, rows = [['Clues', g.found.length], ['Deductions', st.right], ['Challenges', st.games], ['Finished', `${count(bookmark().done)}/${LAST}`]];
  $('resd').replaceChildren(...rows.filter(r => r[1]).map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b }))));
  $('next').firstChild.textContent = fin ? 'Investigate in Echoes' : 'Next chapter'; $('nexts').textContent = fin ? 'A co-op case across two timelines' : CHAPTERS[n].title;
  show('result'); focus('next');
}
function advance() { if (!result) return; if (result.n === LAST) startCase(); else startGame(result.n + 1); }

// ---------------------------------------------------------------- the shared case
let side = [], cues = [], cue = null, cueT = 0, shared = false, lastBark = 0, localT = 0;
function bark(i, force = false) { const l = side[i]; if (!l) return; if (!force && (cue || performance.now() - lastBark < 6000)) return; lastBark = performance.now(); if (force) { cues = [l]; cueT = 0; } else cues.push(l); }
function cueFrame(dt) {
  cueT -= dt; if (cue) { const l = sound.left(cue); if (l !== null) cueT = l + 0.3; }
  if (cueT > 0) return; cue = cues.shift() || null;
  if (cue) { sound.say(cue); cueT = sound.sec(cue) ? sound.sec(cue) + 0.3 : readSec(cue); }
}
async function startCase() {
  stop(); hud.reset(); hud.log = []; taught = {}; closeSheet(); shared = false;
  progress.start('case-v1'); document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  localT = Date.now(); hub = new LocalHub((Math.random() * 1e9) >>> 0, localT); hub.send(blankState(), localT);
  kase = new Case({ auto: AUTO }); link.state = { ...blankState(), z: N.caseZone };
  show('play'); goOnline(); hud.text('chap', 'Echoes');
  const c = kase; sound.enter(0);
  loadChapter(0).then(ch => { side = ch.scenes[0].steps[0].body; }).catch(() => {});
  // give the hub a moment so a shared case opens first
  if (link.active) { busy = true; const id = runId; for (let i = 0; i < 15 && !link.live && link.status !== 'off'; i++) await wait(100); if (id !== runId) return; busy = false; }
  c.t = 0; sound.setMood('mystery');
}
function caseFrame(dt) {
  const c = kase, w = link.live ? link.world : null;
  const others = w ? w.seats.filter(s => s.on && s.inv && s.id !== link.seat).length : 0;
  const mine = w && w.kase && w.seats.some(s => s.id === link.seat && s.inv);
  // play on the hub when it is there; a case well under way alone is only dropped for company
  if (!shared && mine && (!c.K || others || c.t < 4 || !c.active)) { shared = true; if (c.K && others) hud.toast('Echoes', 'Another investigator has joined. A shared case begins.', 'echo'); }
  if (shared && !w) { shared = false; hud.toast('Offline', 'The connection dropped. Gwen takes the other timeline.', 'bad'); }
  Object.assign(link.state, { z: N.caseZone, p: c.state.p, f: c.state.f, r: shared ? c.state.r : 0, o: shared ? c.state.o : 0, a: shared ? c.state.a : 0 });
  if (shared) { if (mine) c.sync(w, link.seat, link.serverMs + (performance.now() - link.at), 'live'); }
  else { localT += dt * 1000; c.sync(hub.send({ ...c.state }, Math.floor(localT)), 1, localT, 'local'); }
}
async function caseEvents() {
  const c = kase; if (!c) return;
  for (const e of c.drain()) {
    if (kase !== c) return;
    if (e.type === 'start') {
      hud.between(); input.clear();
      if (!await guard(view.enterCase(c), c.room.name)) return;
      sound.setAmb(view.K.amb); sound.setMood('mystery'); progress.start('case-v1');
      hud.card(`Case ${e.K.level} · ${SIDE[c.side]}`, c.room.name, 'Compare evidence in both timelines. Three differences reveal who used the chair.', QUICK ? 0.5 : 5);
      bark(0, true);
      teach('case', `${K('act')} examine · ${K('echo')} cross timelines · ${K('name')} name the traveler`, 'Examine evidence, cross between timelines, then accuse', 9);
      continue;
    }
    if (!view.K) continue;
    view.event(e); sound.event(e);
    const K_ = c.K;
    switch (e.type) {
      case 'found': if (e.mine && !c.seen(e.i, 1 - e.side)) { hud.toast(`${SITES[e.i][0]} · ${SIDE[e.side]}`, `You find ${clue(K_, e.i, e.side)}.`, e.side ? 'echo' : '', 3.5); if (Math.random() < 0.3) bark(2); } else if (!e.mine && c.solo && Math.random() < 0.25) bark(1); break;
      case 'compared':
        if (e.diff >= 0) { hud.toast(`${SITES[e.i][0]} changed`, `Now ${clue(K_, e.i, 0)}. Before, ${clue(K_, e.i, 1)}. ${TRAITS[e.diff].name}: ${TRAITS[e.diff].v[K_.sus[K_.who][e.diff]]}.`, 'echo', 6); bark(Math.random() < 0.5 ? 3 : 10, true); }
        else hud.toast(SITES[e.i][0], `The same in both timelines: ${clue(K_, e.i, 0)}.`, '', 2.5);
        break;
      case 'ready': cues.push(side[5]); cues = cues.filter(Boolean); break;
      case 'warn': bark(Math.random() < 0.5 ? 4 : 11, true); break;
      case 'wrong': hud.toast('Wrong person', 'Twenty seconds lost.', 'bad', 3); bark(6, true); break;
      case 'echo': hud.pop(SIDE[c.side]); if (!c.hinted) { c.hinted = true; bark(9); } break;
      case 'over': {
        const s = cap('kase', e.score), d = bookmark();
        hud.card(e.won ? 'Case closed' : 'Too late', NAMES[K_.names[K_.who]], e.won ? `${fmt(s)} points` : 'used the chair and rewrote the past.', 8);
        bark(e.won ? 7 : 8, true); if (e.won) cues.push(side[12]); cues = cues.filter(Boolean);
        document.body.dataset.cases = String(+(document.body.dataset.cases || 0) + 1);
        if (KEEP) { const r = record({ ...d, kase: Math.max(d.kase, s), solved: d.solved + (e.won ? 1 : 0), at: stamp() }); store.set(MARK, r); progress.finish(e.won && s > 0 && !AUTO ? s : null, r); }
        break;
      }
    }
  }
}
function toggleMenu() { if (kase?.active) { kase.menu = !kase.menu; kase.route = null; input.clear(); sound.play('ui'); } }

// ---------------------------------------------------------------- pause
function pause() {
  if (screen !== 'play' || busy || !(game || kase)) return;
  keep(true); sound.pause(true); if (game) link.leave();
  $('skipg').hidden = !(game?.mode === 'game'); $('restart').hidden = !game; $('recap').hidden = !hud.log.length;
  $('pauset').textContent = game ? game.ch.title : 'Echoes'; $('pausek').textContent = game ? `Paused · Chapter ${game.ch.n}` : 'Paused';
  $('pausenote').textContent = game ? `${game.sc.title}. Your place is saved automatically.` : shared ? 'The shared case keeps running while you are away.' : 'The case waits for you.';
  $('quit').firstChild.textContent = game ? 'Save and quit' : 'Leave the case';
  const f = game ? game.found : [];
  $('clues').replaceChildren(...(f.length ? [el('h3', { textContent: 'Clues' }), el('ul', {}, ...f.map(t => el('li', { textContent: t })))] : []));
  show('paused'); focus('resume');
}
function resume() { if (screen !== 'paused') return; closeSheet(); show('play'); sound.pause(false); last = performance.now(); acc = 0; goOnline(); document.activeElement?.blur?.(); }
function skipGame() { if (!game) return; resume(); skipped = true; game.skipGame(); pump(); }

// ---------------------------------------------------------------- network glue
function netLabel() {
  const s = link.status, n = $('net');
  const t = s === 'live' ? (link.count > 1 ? `${link.count} timelines live` : 'Live · alone') : { off: prefs.online && !QUICK ? 'Offline' : 'Solo', connecting: 'Connecting', retrying: 'Reconnecting' }[s];
  if (n.textContent !== t) { n.textContent = t; n.dataset.s = s; }
  const w = link.live ? link.world : null;
  hud.vis('linkbox', !!w && !!game && (link.count > 1 || w.link > 0));
  if (w) { hud.text('linkl', w.surge ? 'Resonance · +50%' : `Resonance ${w.link}/${N.linkGoal}`); hud.bar('linkbar', w.surge ? 1 : w.link / N.linkGoal); }
  let rows = [];
  if (kase?.K) {
    const W = shared ? w : hub.w;
    if (W) rows = W.seats.filter(q => q.inv && q.on).map(q => { const me = q.id === (shared ? link.seat : 1), p = link.peers.get(q.id); return [`${me ? 'You' : p?.name || 'Investigator'} · ${fmt(q.score)}`, me ? '#fff' : p?.color || PEER_COLORS[q.id % 8]]; });
    if (kase.solo) rows.push(['Gwen · other timeline', '#8ac8c0']);
  } else if (w) rows = [...link.peers.values()].slice(0, 4).map(p => [`${p.name} · ${p.s.z === N.caseZone ? 'on a case' : p.s.z && p.s.z === link.state.z ? 'here' : 'elsewhere'}`, p.color]);
  hud.crew(rows); hud.data('peers', view.peers.size);
}
function netFrame(dt) {
  const s = link.state;
  if (game) { const p = game.p; s.z = game.eng && ['run', 'map', 'sneak'].includes(game.eng.kind) ? 0 : 1 + PLACES.indexOf(game.sc.set); s.p = [p.x * 100, p.z * 100, wrap(p.yaw) * 100]; s.f = game.echo ? 1 : 0; }
  link.update(dt);
  if (!view.loading) view.setPeers(link.live && (game || shared) ? link.here().filter(p => !kase || p.s.r === kase.round).map(p => ({ id: p.id, x: p.s.p[0] / 100, z: p.s.p[1] / 100, yaw: p.s.p[2] / 100, color: p.color, look: game ? game.p.look : p.id % 2 ? 'helena' : 'barry' })) : []);
  netT -= dt; if (netT <= 0) { netT = 0.25; netLabel(); }
}
let sigT = 0;
function signal() { if (performance.now() - sigT < 800 || !link.live) return; sigT = performance.now(); const i = sig++ % SIGNALS.length; link.signal(i); hud.toast('You', SIGNALS[i], 'echo', 2); sound.play('signal'); }

// ---------------------------------------------------------------- loop
const asking = () => (game && (game.mode === 'choose' || (game.mode === 'game' && game.eng.opts))) || (kase?.menu);
function readInput(dt) {
  const i = input.read(dt, view.yaw);
  if (i.lx || i.ly) view.look(i.lx * prefs.sens, i.ly * prefs.sens * (prefs.invert ? -1 : 1));
  if (prefs.toggleRun) { const h = prefs.keys.run.some(c => input.keys.has(c)); if (h && !readInput.h) running = !running; readInput.h = h; if (!input.touch) i.run = running; }
  if (asking()) {
    if (i.dir) { hud.moveSel(i.dir); sound.play('ui'); }
    // a press carried over from dialogue must not answer for the player
    if (i.act && i.key && i.pick < 0 && hud.sel >= 0) { i.pick = hud.sel; i.act = false; }
    i.x = i.y = i.wx = i.wz = 0;
  } else if (kase) i.pick = -1;
  const g = game;
  if (g) {
    // follow the real voice clock
    if (g.mode === 'say' && !g.held) {
      const l = sound.left(g.line);
      if (l !== null) { if (l > 0) { i.wait = true; g.ld = Math.max(g.ld, g.lt + l + T.voiceGapSec); } else g.ld = g.lt + l + T.voiceGapSec; }
    }
    if (skipT >= 0 && (g.mode === 'say' || g.closing)) { skipT += dt; $('skip').style.setProperty('--v', Math.min(1, skipT / T.skipHoldSec)); if (skipT > T.skipHoldSec) { skipT = -1; $('skip').style.setProperty('--v', 0); i.skip = true; } }
    if (g.cue) { const l = sound.left(g.cue); if (l !== null) g.cueT = l + 0.15; }
    if (g.eng?.opts && !g.eng.solved) { const l = sound.left(g.eng.q); if (l !== null && l > 0) g.askT = Math.max(g.askT, l); }
  }
  return i;
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, 0.1);
  if (screen !== 'play') {
    const b = input.padMenu();
    if (b >= 0) { if (sheet) { if (b === 1) closeSheet(); } else if (screen === 'title' && (b === 0 || b === 9)) $('play').click(); else if (screen === 'paused' && [0, 1, 9].includes(b)) resume(); else if (screen === 'result' && b === 0) advance(); }
    sound.update(dt, 0, screen === 'title' ? 0.6 : 0.3);
    if (screen === 'result' && result) { endT += dt; const k = Math.min(1, endT / (QUICK ? 0.1 : 0.9)); $('ress').textContent = fmt(result.score * (1 - (1 - k) ** 3)); }
    if ((screen === 'title' || screen === 'result') && !view.loading && view.K) { view.update(dt); view.render(dt); }
    return;
  }
  if (busy || !(game || kase)) { sound.update(dt, 0, 0.3); return; }
  const g = game, scale = QUICK ? 8 : g?.mode === 'game' ? prefs.speed : 1;
  if (g) g.manual = !prefs.autoText && !AUTO;
  acc += dt * scale; let n = 0; const max = QUICK ? 60 : T.maxSteps + 1;
  while (acc >= T.stepSec && n++ < max) {
    acc -= T.stepSec; const inp = readInput(T.stepSec);
    if (g) {
      if (inp.skip) { g.skipTalk(); break; }
      g.update(T.stepSec, inp);
      if (g.ev.some(e => e.type === 'scene' || e.type === 'game' || e.type === 'gameEnd' || e.type === 'end')) break;
    } else { caseFrame(T.stepSec); kase.update(T.stepSec, inp); if (kase.ev.some(e => e.type === 'start')) break; }
  }
  if (n >= max) acc = 0;
  if (g) pump(); else caseEvents();
  if (busy || screen !== 'play') return;
  surge = Math.max(0, surge - dt);
  netFrame(dt);
  view.autoFollow = input.touch;
  const voiced = l => sound.left(l) !== null;
  view.mouth = sound.mouth; view.speaking = sound.voiced && sound.cur ? sound.speaking : undefined;
  view.update(dt);
  const o = { touch: input.touch, live: link.live && link.count > 1, voiced, cue };
  let level = 0.4, speed = 0;
  if (g) {
    if (taught.echoLater && !(hud.timers.hint > 0) && g.canEcho) { taught.echoLater = 0; teach('echo', `${K('echo')} shifts between the present and the gray echo of another timeline`, 'Tap <b>Echo</b> to see the gray memory of another timeline', 8); }
    if (g.mode === 'explore' && g.idleT > T.nudgeSec && !g.route) { g.idleT = 0; if (prefs.hints) hud.hint(input.touch ? 'Tap an objective in the list to walk there' : 'Click an objective in the list to walk there', 6); }
    if (g.eng && g.eng.misses >= 4 && !taught['stuck' + g.eng.st.id]) { taught['stuck' + g.eng.st.id] = 1; if (prefs.hints) hud.hint('Stuck? Any challenge can be skipped from the pause menu.', 6); }
    hud.story(g, view, dt, o);
    hud.data('ch', g.ch.n); hud.data('sc', g.si); hud.data('step', g.stepI); hud.data('score', Math.round(g.score + (g.eng && g.mode === 'game' ? g.eng.score : 0)));
    hud.data('prog', g.eng ? Math.round(g.eng.progress * 100) : 0); hud.data('echo', g.echo ? 1 : 0);
    level = g.eng ? (g.eng.opts ? 0.55 : 1) : g.mode === 'explore' ? 0.65 : 0.4;
    speed = g.eng?.kind === 'sneak' ? g.eng.p.speed : g.eng?.kind === 'run' ? (g.eng.cfg.mode === 'foot' ? g.eng.v : 0) : g.eng ? 0 : g.p.speed;
  } else {
    cueFrame(dt * (QUICK ? 4 : 1)); hud.kase(kase, view, dt, o);
    hud.data('ch', 0); hud.data('sc', kase.K?.room ?? 0); hud.data('step', kase.round); hud.data('score', kase.me?.score || 0); hud.data('prog', kase.known.filter(v => v >= 0).length); hud.data('echo', kase.echo ? 1 : 0); hud.data('shared', shared ? 1 : 0);
    level = 0.7; speed = kase.p.speed;
  }
  hud.data('voice', sound.speaking ? 'play' : sound.cur && (sound.cur.st === 'wait' || sound.cur.st === 'ready') ? 'wait' : 'idle'); hud.data('voiced', sound.played); hud.data('vpack', sound.state);
  sound.update(dt, speed, level);
  view.render(dt);
  if (!params.has('q')) {
    const r = gov.sample(raw);
    if (r === 'resize') { view.R.dyn = gov.dyn; view.R.reach = gov.dyn < 0.9 ? 0.6 : 1; resize(); }
    else if (r === 'lower' && prefs.quality === 'auto' && TIERS.indexOf(view.R.tier) > 1) { autoTier = lowerTier(view.R.tier); ease(autoTier); setTier(autoTier); }
  }
}
function resize() { view.R.resize(innerWidth, innerHeight, devicePixelRatio || 1); if (screen === 'paused') view.render(0); }

// Rebuilding the renderer needs a fresh canvas.
async function setTier(t) {
  if (t === view.R.tier || busy) return;
  const old = $('view'), c = old.cloneNode(); view.dispose(); old.replaceWith(c); makeView(c, t); gov = new Governor();
  if (game) { const g = game; sound.pause(true); await guard(view.enter(g).then(ok => (ok && g.eng ? view.startGame(g.eng) : ok)), 'Adjusting graphics'); if (screen === 'play') sound.pause(false); }
  else if (kase?.K) await guard(view.enterCase(kase), 'Adjusting graphics');
  else await view.backdrop().catch(() => {});
  if (screen === 'paused') { view.fade = 0; view.update(0.016); view.render(0.016); }
}
function makeView(c, t) {
  view = new G.View(c, t); c.dataset.quality = t;
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (view.R.canvas === c) { if (TIERS.indexOf(t) > 1) ease(lowerTier(t)); keep(true); fail('The graphics context was lost. Reload to carry on from where you left off.'); } });
  Object.assign(view.opt, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion }); view.R.resize(innerWidth, innerHeight, devicePixelRatio || 1);
}

// ---------------------------------------------------------------- sheets
function applyPrefs() {
  Object.assign(view.opt, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion }); sound.apply();
  document.documentElement.style.setProperty('--ts', prefs.textSize);
  if (game) { game.o.assist = prefs.assist; if (game.eng) game.eng.assist = prefs.assist ? 1 : 0; }
}
function openSheet(id, title, build) { sheet = id; $('sheet').dataset.sheet = id; $('sheett').textContent = title; const b = $('sheetb'); b.replaceChildren(); build(b); $('sheet').hidden = false; b.scrollTop = 0; focus('close'); }
function closeSheet() { if (!sheet) return; sheet = ''; $('sheet').hidden = true; $('sheetb').replaceChildren(); input.capture = null; if (screen === 'title') focus('play'); if (screen === 'paused') focus('resume'); }

function buildOptions(box) {
  box.replaceChildren();
  const head = t => box.append(el('h3', { textContent: t }));
  const row = (label, ctl, note) => { const l = el('label', { textContent: label }); if (note) l.append(el('small', { textContent: note })); ctl[0].setAttribute('aria-label', label); box.append(el('div', { className: 'opt' }, l, el('div', { className: 'ctl' }, ...ctl))); };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const slider = (k, label, lo = 0, hi = 1, note, step = 0.05) => { const i = el('input', { type: 'range', min: lo, max: hi, step, value: prefs[k], id: 'o-' + k }), o = el('output'); const f = () => { o.textContent = Math.round(i.value * 100) + '%'; }; f(); i.oninput = () => { f(); set(k, +i.value); }; row(label, [i, o], note); };
  const toggle = (k, label, note) => { const b = el('button', { id: 'o-' + k }); const f = () => { b.setAttribute('aria-pressed', String(prefs[k])); b.textContent = prefs[k] ? 'On' : 'Off'; }; f(); b.onclick = () => { set(k, !prefs[k]); f(); sound.play('ui'); }; row(label, [b], note); };
  head('Sound'); slider('voice', 'Voices', 0, 1, 'Narration and every character. Zero turns voices off.'); slider('music', 'Music'); slider('sfx', 'Effects'); toggle('muted', 'Mute all');
  head('Story'); toggle('subtitles', 'Subtitles', 'Lines without a voice always show.'); toggle('autoText', 'Advance dialogue automatically'); slider('textSize', 'Text size', 0.8, 1.4); toggle('captions', 'Sound captions'); toggle('hints', 'Control hints');
  head('Graphics');
  const s = el('select', { id: 'o-quality' }); for (const q of ['auto', ...TIERS]) s.add(new Option(q === 'auto' ? `Automatic (${TIER_NAMES[autoTier]})` : TIER_NAMES[q], q)); s.value = prefs.quality;
  s.onchange = () => { if (s.value === 'auto') store.del(EASED); set('quality', s.value); if (!TIERS.includes(params.get('q'))) setTier(s.value === 'auto' ? autoTier : s.value); };
  row('Quality', [s], 'Lower this if the game runs slowly.');
  slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('motion', 'Camera motion', 0, 1, 'Distortion, drift and speed zoom.');
  head('Assists'); toggle('assist', 'Gentler challenges', 'More time, wider windows, earlier hints. Scores stay off the leaderboard.'); slider('speed', 'Challenge speed', 0.5, 1, '', 0.1);
  head('Controls'); slider('sens', 'Look sensitivity', 0.4, 2); toggle('invert', 'Invert vertical look'); toggle('toggleRun', 'Toggle run', 'Press once instead of holding.');
  toggle('online', 'Play alongside others', 'See echoes of other players and share cases.');
  if (!coarse) {
    head('Key bindings');
    for (const [a, label] of ACTIONS) {
      const b = el('button', { id: 'k-' + a, textContent: prefs.keys[a].map(keyName).join(' / ') });
      b.onclick = () => { b.textContent = 'Press a key…'; input.capture = code => { if (code !== 'Escape') { for (const k in prefs.keys) { const rest = prefs.keys[k].filter(c => c !== code); prefs.keys[k] = rest.length ? rest : prefs.keys[a].filter(c => c !== code); } prefs.keys[a] = [code]; if (!prefs.keys.pause.includes('Escape')) prefs.keys.pause.push('Escape'); savePrefs(); } const y = box.scrollTop; buildOptions(box); box.scrollTop = y; }; };
      row(label, [b]);
    }
    row('Defaults', [el('button', { textContent: 'Reset keys', onclick: () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOptions(box); } })]);
  }
}
function buildChapters(box) {
  const d = bookmark(); let book = '', grid;
  for (const c of CHAPTERS) {
    if (c.book !== book) { book = c.book; grid = el('div', { className: 'chs' }); box.append(el('h3', { textContent: book }), grid); }
    const b = el('button', { className: (d.done & (1 << (c.n - 1)) ? 'done ' : '') + (d.ch === c.n ? 'cur' : '') }, el('span', { className: 'n', textContent: String(c.n).padStart(2, '0') }), el('b', { textContent: c.title }), el('em', { className: c.who === 'barry' ? 'b' : '', textContent: `${SPEAKERS[c.who]} · ${c.scenes[0].date}` }), el('small', { textContent: c.sub }));
    b.dataset.ch = c.n; b.onclick = () => { sound.play('ui'); startGame(c.n); }; grid.append(b);
  }
}
function buildAbout(box) {
  const k = a => prefs.keys[a].map(c => `<kbd>${keyName(c)}</kbd>`).join(' ');
  const rows = [['Move', MOVE(), 'Left stick, or tap a marker'], ['Look', `Drag · ${K('lookL')} ${K('lookR')}`, 'Drag'], ['Examine, next line', `${k('act')} · click`, 'Tap · Use'], ['Echo sight', k('echo'), 'Echo'], ['Run', K('run'), 'Push the stick fully'], ['Answer', '<kbd>1</kbd>–<kbd>4</kbd>', 'Tap'], ['Sort memories', `${K('left')} ${K('right')}`, 'Tap or swipe'], ['Skip a conversation', 'Hold <b>Next</b>', 'Hold Next'], ['Accuse (Echoes)', k('name'), 'Accuse'], ['Signal', k('signal'), 'Signal'], ['Pause', k('pause'), 'II']];
  box.innerHTML = `<p>An unofficial, non-commercial fan adaptation of <i>Recursion</i> by Blake Crouch. The story is condensed and retold in new words. In this version every journey between timelines is a function of the fictional memory chair.</p>
  <h3>How to play</h3><ul><li>Investigate each scene. Gold markers are needed, pale ones are optional details.</li><li>Blue rings belong to a gray timeline. Use <b>Echo</b> to cross over and see them.</li><li>Deduce, sort true memories from false ones, map minds inside the chair, and race between places. Any challenge can be skipped from the pause menu.</li><li>Your place is saved automatically.</li></ul>
  <h3>Echoes</h3><p>Other players in the same place appear as echoes from another timeline, and objectives finished by anyone build a shared <b>Resonance</b> that raises scores for thirty seconds. In the <b>Echoes</b> mode, investigators split across the live and gray timelines. Compare the same evidence in both: three differences reveal who used the chair. Alone, Gwen works the other side.</p>
  <h3>Controls</h3><table><tr><th></th><th>Keyboard</th><th>Touch</th></tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table><p>Gamepads work too.</p>
  <h3>Credits</h3><p>Voices are original synthetic performances, built with Fish Audio. Characters from the Microsoft Rocketbox library (MIT). Surfaces, props and lighting from Poly Haven (CC0). <a href="assets/CREDITS.txt" target="_blank" rel="noopener">Full credits and licenses</a>.</p>`;
}
function buildRecap(box) { for (const l of hud.log) { const p = el('p'); if (l.w !== 'n') p.append(el('b', { textContent: nameOf(l) + ': ' })); p.append(l.t); box.append(p); } requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; }); }

function tap(x, y) {
  const g = game || kase; if (!g) return;
  if (game && (g.mode === 'say' || (g.mode === 'game' && g.eng.done))) { input.press('act'); return; }
  if (game && g.mode === 'game' && g.eng.opts && g.eng.solved) { input.press('act'); return; }
  if ((game && g.mode !== 'explore') || (kase && kase.menu) || !view.K) return;
  let best = null, bd = input.touch ? 60 : 44;
  for (const s of g.targets()) for (const h of [0.2, 0.8, 1.35]) {
    const p = view.project(s.x, view.K.floorAt(s.x, s.z) + h, s.z); if (p.behind) continue;
    const d = Math.hypot(p.x * innerWidth - x, p.y * innerHeight - y); if (d < bd) { bd = d; best = s; }
  }
  if (best) g.walkTo(best);
}

function bindUi() {
  const on = (id, fn, snd = 'ui') => $(id).addEventListener('click', e => { sound.play(snd); e.currentTarget.blur(); fn(); });
  const settings = () => openSheet('settings', 'Settings', buildOptions);
  on('play', carryOn); on('coop', startCase); on('chapters', () => openSheet('chapters', 'Chapters', buildChapters)); on('settings', settings); on('psettings', settings);
  on('about', () => openSheet('about', 'About', buildAbout)); on('recap', () => openSheet('recap', 'Recap', buildRecap)); on('close', closeSheet, 'back');
  $('sheet').addEventListener('click', e => { if (e.target === $('sheet')) closeSheet(); });
  on('pauseb', pause); on('resume', resume); on('quit', toTitle, 'back'); on('home', toTitle, 'back'); on('next', advance); on('again', () => startGame(result.n));
  on('restart', () => startGame(game.ch.n, game.si, { score: entry })); on('skipg', skipGame);
  const act = (id, fn) => $(id).addEventListener('click', e => { e.currentTarget.blur(); if (input.enabled) fn(); });
  act('prompt', () => input.press('act')); act('echob', () => input.press('echo')); act('nameb', toggleMenu); act('sigb', signal);
  const sk = $('skip');
  sk.addEventListener('pointerdown', e => { e.preventDefault(); try { sk.setPointerCapture?.(e.pointerId); } catch { /* synthetic */ } skipT = 0; });
  sk.addEventListener('pointerup', () => { if (skipT >= 0 && input.enabled) input.press('act'); skipT = -1; sk.style.setProperty('--v', 0); });
  sk.addEventListener('pointercancel', () => { skipT = -1; sk.style.setProperty('--v', 0); });
  sk.addEventListener('click', e => { if (e.detail === 0 && input.enabled) input.press('act'); });
  input.bind($('t-act'), 'act');
  hud.onPick = i => { if (input.enabled) input.press('pick', i); };
  const hide = () => { keep(true); if (screen === 'play' && !QUICK) { if (busy) { if (game) link.leave(); } else pause(); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else { last = performance.now(); if (screen === 'play') goOnline(); } });
  addEventListener('pagehide', hide);
}
function onKey(e) {
  const is = a => prefs.keys[a].includes(e.code);
  if (sheet) { if (e.code === 'Escape') { closeSheet(); return true; } return false; }
  if (screen === 'paused' && is('pause') && !e.repeat) { resume(); return true; }
  if (screen !== 'play' || e.repeat) return false;
  if (is('pause')) { pause(); return true; }
  if (is('name') && kase) { toggleMenu(); return true; }
  if (is('signal')) { signal(); return true; }
  return false;
}

async function boot() {
  try {
    const [V, R] = await Promise.all([import('./gfx/view.js'), import('./gfx/renderer.js')]);
    G = V; const gpu = R.gpuName();
    if (gpu === null) return fail('Recursion needs WebGL 2. Try a current browser with hardware acceleration turned on.');
    autoTier = autoQuality({ gpu, mobile: coarse, cores: navigator.hardwareConcurrency || 4, memory: navigator.deviceMemory || 8, side: Math.min(window.screen?.width || 0, window.screen?.height || 0), cap: TRAILER || !coarse ? null : eased() });
    const q = params.get('q'); makeView($('view'), TIERS.includes(q) ? q : TRAILER ? 'high' : prefs.quality === 'auto' ? autoTier : prefs.quality);
    hud = new Hud(prefs);
    const eng = () => (game?.mode === 'game' && !game.eng.done ? game.eng : null);
    input = new Input($('surface'), $('stick'), { key: onKey, pause: () => setTimeout(pause, 0), name: toggleMenu, tap, mode: t => document.body.classList.toggle('touch', t),
      holding: () => eng()?.kind === 'hold', drag: () => ['run', 'map'].includes(eng()?.kind), sort: () => eng()?.kind === 'sort', asking: () => !!asking(), nav: d => { hud.moveSel(d); sound.play('ui'); } }, prefs);
    document.body.classList.toggle('touch', input.touch);
    if (TRAILER) { const { installTrailer } = await import('./trailer.js'); $('loading').hidden = true; document.body.dataset.screen = 'trailer'; await installTrailer({ view, hud, prefs }); return; }
    sound = new Sound(prefs); sound.noVoice = QUICK || params.get('voice') === '0';
    link = new Link({ status: netLabel, world: () => { link.at = performance.now(); },
      surge: () => { if (!game) return; surge = N.surgeMs / 1000; hud.toast('Resonance', 'Timelines align. Scores are raised by half for thirty seconds.', 'echo', 4); sound.play('done'); },
      signal: (p, t) => { hud.toast(p.name, t, 'echo', 3); sound.play('signal'); } });
    applyPrefs();
    await view.backdrop();
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  bindUi(); addEventListener('resize', resize);
  // iOS can report the old size while rotating
  addEventListener('orientationchange', () => { resize(); setTimeout(resize, 300); });
  window.visualViewport?.addEventListener('resize', () => { if (innerWidth !== view.R.cw || innerHeight !== view.R.ch) resize(); });
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('recursion', { initial: blank(), valid: validSave, legacy: () => null, describe }); }
  catch { const d = store.get('recursion.local-v1'); if (d && validSave(d)) progress.data = d; }
  view.update(0.016); view.render(0.016);
  refresh(); show('title'); loading(false); sound.setMood('title'); sound.setAmb('lab'); focus('play');
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { 'chapter-v1': 'Best chapter score', 'case-v1': 'Best case score' }, describe, apply: (d, gone) => { if (gone) store.del(MARK); refresh(); }, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.RC = { get game() { return game; }, get kase() { return kase; }, get view() { return view; }, get screen() { return screen; }, get busy() { return busy; }, get save() { return bookmark(); }, get shared() { return shared; }, input, hud, link, prefs, sound, startGame, startCase, skipGame, advance, toTitle, T, FEEL, CHAPTERS };
  const ch = +params.get('ch'); if (ch >= 1 && ch <= LAST) startGame(ch, Math.max(0, (+params.get('sc') || 1) - 1), { step: +params.get('step') || 0 });
  else if (params.has('case')) startCase();
}
boot();
