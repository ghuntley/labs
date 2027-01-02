// Boot, screens, campaign flow and the main loop.
import { Game, flush } from '../core/game.js';
import { CHAPTERS, ACTS, chapterIndex } from '../core/chapters.js';
import { SETS, LOADERS, loadChapter } from '../core/registry.js';
import { makeEnv } from '../core/headless.js';
import { T } from '../core/tuning.js';
import { speakerName } from '../core/vocab.js';
import { PAD } from '../core/input.js';
import { NET, EMOTES, ROSTER, BOARD_STORY, BOARD_SIEGE, blankSave, validSave } from '../core/net.js';
import * as P from '../core/progress.js';
import { PAR } from '../core/par.js';
import { LinkSession, SparSession, SiegeSession } from '../core/arena.js';
import * as siegeKit from '../combat/siege.js';
import { Devices, DEFAULT_KEYS, NAMES, keyName, TOUCHN } from './input.js';
import { Live } from './live.js';
import { Rain } from './rain.js';
import { Captions } from '../core/captions.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const CAPTURE = Q.has('trailer');
// ?quick=1: the autopilot plays shortened scenes for automated tests. Nothing is saved.
const QUICK = Q.has('quick'), AUTO = QUICK || Q.has('auto');
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const clone = o => JSON.parse(JSON.stringify(o));

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'the-matrix.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { tier: 'auto', master: 0.9, music: 0.6, sfx: 0.85, voice: 1, muted: false, subs: true, subSize: 1, captions: false, shake: calm ? 0 : 1, flash: calm ? 0.25 : 1, motion: calm ? 0.2 : 1, dof: 1,
  hud: 1, diff: 1, speed: 1, hints: true, sens: 1, invert: false, toggle: false, assist: true, aimHelp: 1, holdCombo: false, cineCam: !calm, rumble: true, dragLook: false, online: true, who: 0, keys: clone(DEFAULT_KEYS) };
const saved = CAPTURE ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k] && (typeof saved[k] !== 'number' || Number.isFinite(saved[k]))) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k])) { const v = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3); if (v.length) prefs.keys[k] = v; }
}
const lim = (k, a, b) => { prefs[k] = Math.max(a, Math.min(b, prefs[k])); };
for (const k of ['master', 'music', 'sfx', 'voice', 'shake', 'flash', 'motion', 'dof']) lim(k, 0, 1);
lim('speed', 0.5, 1); lim('hud', 0.8, 1.4); lim('subSize', 0.8, 1.6); lim('sens', 0.3, 2.5); lim('aimHelp', 0, 2);
prefs.diff = Math.round(Math.max(0, Math.min(2, prefs.diff))); prefs.who = Math.abs(Math.round(prefs.who)) % ROSTER.length;
if (!LEVELS.includes(prefs.tier)) prefs.tier = 'auto';
const savePrefs = () => { if (!CAPTURE) store.set(PREF, prefs); };
const wantTier = () => (LEVELS.includes(Q.get('q')) ? Q.get('q') : prefs.tier);

// ---------------------------------------------------------------- state
const app = window.__MX__ = { settings: prefs, saves: !AUTO && !CAPTURE, g: null, V: null, screen: 'loading', chapter: null, runs: 0 };
let V, hud, dev, audio, live, rain, assets, session = null, run = null, gen = 0, endT = 0, result = null, emoteI = 0, thumbs = {}, MODES = {}, crewSeen = [], fightOpts = null;
const captions = new Captions();
let progress = { data: blankSave(), start() {}, hold() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {} };
const sfx = n => audio?.sfx(n, {});

function applyPrefs() {
  const r = document.documentElement.style; r.setProperty('--u', prefs.hud); r.setProperty('--subs', prefs.subSize);
  audio?.setVolumes({ master: prefs.muted ? 0 : prefs.master, music: prefs.music, sfx: prefs.sfx, voice: prefs.voice });
  app.audioSession?.mute(prefs.muted);
  if (fightOpts) Object.assign(fightOpts, { aimAssistMul: prefs.aimHelp, holdToCombo: prefs.holdCombo, cinematic: prefs.cineCam, hints: prefs.hints });
  if (app.g) tune(app.g);
}
function tune(g) { g.userScale = prefs.speed; g.opts.hints = prefs.hints; g.opts.autoMash = prefs.toggle || prefs.assist; g.opts.assist = prefs.assist; }

function show(s) {
  app.screen = s; document.body.dataset.screen = s;
  $('title').hidden = s !== 'title'; $('pausemenu').hidden = s !== 'paused'; $('result').hidden = s !== 'result';
  $('hud').hidden = !(s === 'play' || s === 'paused') || !!app.hideHud;
  if (dev) { dev.enabled = s === 'play' && !CAPTURE; dev.clear(); if (s !== 'play') dev.unlock(); }
  syncTouch();
  if (rain) { if (s === 'title') { if (!rain.on) rain.start(calm || QUICK); } else rain.stop(); }
}
function syncTouch() { const t = dev?.device === 'touch'; document.body.classList.toggle('touch', !!t); $('touch').hidden = !(t && app.screen === 'play'); }
function curtain(on, kicker, text, tip) {
  const l = $('loading'); document.body.dataset.loading = on ? '1' : '';
  if (on) { l.hidden = false; l.classList.remove('done'); if (kicker !== undefined) { $('loadkicker').textContent = kicker; $('loadtext').textContent = text; $('loadtip').textContent = tip || ''; } }
  else if (CAPTURE) l.hidden = true;
  else { l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 380); }
}
const loadBar = v => $('loadbar').style.setProperty('--v', v);
function fatal(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; app.screen = 'error'; $('reload').onclick = () => location.reload(); }

// ---------------------------------------------------------------- flow
function teardown() { if (app.g) { session?.unbind(); app.g.tap = null; app.g.stop(); app.g = null; } if (dev) dev.g = null; result = null; endT = 0; }
function newGame(o = {}) {
  teardown();
  const env = makeEnv({
    loadSet: async (g, def, p) => {
      const slow = setTimeout(() => { if (app.g === g && app.screen === 'play' && !CAPTURE) curtain(true); }, 300);
      try { await V.loadSet(g, def, p); } finally { clearTimeout(slow); if (app.g === g && app.screen === 'play') { curtain(false); last = performance.now(); } }
    },
    voice: (c, id) => audio.voiceDur(c, id), mouth: l => audio.mouth(l),
  });
  const g = app.g = new Game(env, { auto: AUTO, quick: QUICK, seed: +(Q.get('seed') || 1), difficulty: prefs.diff, ...o });
  tune(g); g.aspect = innerWidth / innerHeight; dev.g = g; hud.reset(); hud.g = g; captions.reset();
  return g;
}

async function enter(idOrCh, beat, o, meta, sess) {
  const my = ++gen; show('loading'); curtain(true, meta.kicker, meta.title, meta.tip); loadBar(0.05);
  const pending = app.g?.loading || app.entering; app.entering = my;
  teardown(); audio.stopAll(); audio.pause(false);
  const A = assets.progress, a0 = A.done, iv = setInterval(() => loadBar(0.1 + 0.8 * ((A.done - a0) / Math.max(1, A.total - a0))), 100);
  try {
    const ch = typeof idOrCh === 'string' ? await loadChapter(idOrCh) : idOrCh; if (my !== gen) return null;
    const pack = ch.mode ? 'barks' : ch.id;
    if (app.loaded && app.loaded !== pack) audio.unloadChapter(app.loaded);
    if (!CAPTURE && !pending) V.sweep();
    const g = newGame({ carry: (app.carry ||= {}), ...o }); app.chapter = ch.id; session = sess || null;
    if (o.stats) Object.assign(g.stats, o.stats);
    if (session) session.bind(g, meta.index ?? 0);
    const tap = g.tap; g.tap = e => { tap?.(e); onEvent(g, e); };
    await Promise.all([V.preload(ch), Promise.resolve(audio.loadChapter(pack)).catch(e => console.warn(e))]);
    if (my !== gen) return null; app.loaded = pack;
    await g.start(ch, beat);
    for (let i = 0; i < 20 && (g.loading || i < 2); i++) { if (g.loading) await g.loading; await flush(); }
    if (my !== gen) return null;
    loadBar(1); V.frame(g, 0, 0);
    return g;
  } catch (e) { console.error(e); if (my === gen) fatal('This chapter failed to load. Check your connection and try again.'); return null; }
  finally { clearInterval(iv); if (app.entering === my) app.entering = 0; }
}
const ranked = () => prefs.diff > 0 && prefs.speed === 1 && !AUTO;

async function play(id, beat = 0) {
  const i = chapterIndex(id); if (i < 0) return playMode(id);
  const c = CHAPTERS[i];
  if (!(session instanceof LinkSession)) live.leave();
  const sess = session instanceof LinkSession ? session : new LinkSession(hooks);
  const back = AUTO ? null : P.resume(progress.data, i, beat);
  if (!app.carry) app.carry = P.carried(progress.data);
  progress.start(BOARD_STORY);
  run = back ? { i, from: Math.min(back.from, beat), skips: back.skips, kind: 'story', ranked: ranked() && back.ranked } : { i, from: beat, skips: 0, kind: 'story', ranked: ranked() && !beat };
  const g = await enter(id, beat, back ? { vars: back.vars, stats: back.stats } : {}, { id, index: i, kicker: `Chapter ${i + 1} of ${CHAPTERS.length}`, title: c.title, tip: c.blurb }, sess);
  if (!g) return;
  begin();
  autosave(g);
  if (!g.ui.banner) g.banner(c.title, back ? `Resuming · ${g.chapter.beats[g.beat]?.title || `scene ${g.beat + 1}`}` : `Chapter ${i + 1}`, 3.2);
  prefetch(i + 1);
}
// Every scene boundary is a checkpoint. Leaving mid-scene keeps that same point.
function autosave(g) {
  if (!g || !run || AUTO || g.state === 'done') return;
  const vars = g.checkpointVars || g.vars;
  if (run.kind === 'story') progress.checkpoint(P.mark(progress.data, run.i, g.beat, { vars, carry: g.carry, stats: run.stats || g.stats, from: run.from, skips: run.skips, ranked: run.ranked }));
  else if (run.kind === 'mode' && MODES[run.id] && g.chapter.beats.length > 1) progress.checkpoint(P.markMode(progress.data, g.beat > 0 ? run.id : null, g.beat, { vars, stats: run.stats || g.stats }));
}
function begin() { app.runs++; document.body.dataset.runs = app.runs; curtain(false); show('play'); last = performance.now(); acc = 0; if (session && prefs.online) live.attach(session); netLabel(); }
// Warm the cache for the next chapter while this one plays.
function prefetch(i) {
  const c = CHAPTERS[i]; if (!c || QUICK || navigator.connection?.saveData) return; const my = gen;
  setTimeout(() => { if (my === gen) loadChapter(c.id).then(ch => { for (const s of (ch.sets || []).slice(0, 2)) for (const a of (SETS[s]?.assets || []).slice(0, 6)) assets.prefetch(a); }).catch(() => {}); }, 10000);
}

async function playMode(kind, fresh = false) {
  live.leave();
  if (kind === 'spar' || kind === 'siege') {
    const spar = kind === 'spar', sess = new (spar ? SparSession : SiegeSession)(hooks, { who: prefs.who, help: siegeKit });
    run = { kind, skips: 0, ranked: ranked() };
    progress.start(BOARD_SIEGE);
    const g = await enter(sess.chapter(spar ? 'dojo' : 'construct'), 0, { quick: false }, { id: sess.mode, kicker: 'Training program', title: spar ? 'Sparring' : 'Siege', tip: spar ? 'Best of three. A program stands in until a challenger arrives.' : 'Hold out together against rising waves.' }, sess);
    if (g) begin(); return;
  }
  const back = AUTO || fresh || Q.has('beat') ? null : P.resumeMode(progress.data, kind);
  if (fresh && P.resumeMode(progress.data, kind)) progress.checkpoint(P.markMode(progress.data, null));
  run = { kind: 'mode', id: kind, skips: 0 }; progress.hold();
  const g = await enter(kind, back ? back.b : +(Q.get('beat') || 0), back ? { vars: back.vars, stats: back.stats } : {}, { id: kind, kicker: 'Training program', title: MODES[kind]?.title || kind, tip: MODES[kind]?.blurb });
  if (g) begin();
}

const hooks = {
  join: p => hud.feed(`${p.name} jacked in`),
  leave: p => { if (live.status === 'live') hud.feed(`${p.name} left`); },
  feed: m => hud.feed(m),
  surge: who => { app.g?.banner('Free Mind', who === 'You' ? 'Signal charged' : `${who} charged the signal`, 2.4); sfx('success'); },
  match: won => { if (won) progress.checkpoint({ ...progress.data, wins: Math.min(1e6, progress.data.wins + 1) }); },
  wave: n => { if (n > progress.data.wave) progress.checkpoint({ ...progress.data, wave: Math.min(1000, n) }); },
  wipe: (n, score) => { if (run?.kind !== 'siege') return; const s = Math.min(NET.maxScore, Math.round(score)); progress.finish(run.ranked && s > 0 ? s : null); progress.start(BOARD_SIEGE); hud.feed(`Run over · ${s.toLocaleString('en-US')} points`); },
};

function onEvent(g, e) {
  if (g !== app.g) return;
  if (e.type === 'beat' && run) { run.stats = { ...g.stats }; if (app.screen !== 'loading') autosave(g); }
  else if ((e.type === 'line' || e.type === 'lineSkipped') && run && !e.line.bark) { const L = (run.log ||= []); if (L.at(-1)?.id !== e.line.id) { L.push({ id: e.line.id, who: e.line.who === 'narrator' ? '' : e.line.name, text: e.line.text }); if (L.length > 14) L.shift(); } }
  else if (e.type === 'sfx') { if (prefs.captions) captions.hear(g, e.name, e.o); }
  else if (e.type === 'hit') { if (e.target === g.player) dev.rumble(0.5, 90); else if (e.src === g.player && e.dmg > 15) dev.rumble(0.25, 40); }
  else if (e.type === 'shake' && e.v > 0.4) dev.rumble(Math.min(1, e.v), 200);
}

function toTitle() {
  autosave(app.g);
  gen++; live.leave(); teardown(); session = null; run = null; audio.stopAll(); audio.pause(false);
  V.clearAll(); hud.clearOverlay(); progress.menu(); refresh(); curtain(false); show('title'); audio.music('title', { level: 0.5 });
  delete document.body.dataset.state;
  if (dev.device === 'keys') $('play').focus({ preventScroll: true });
}
function refresh() {
  const d = progress.data, going = P.started(d);
  $('playlbl').textContent = going ? 'Continue' : 'Jack in';
  $('playsub').textContent = `${d.ch + 1}. ${CHAPTERS[d.ch].title}${d.b ? ` · scene ${d.b + 1}` : ''}`;
  $('record').textContent = going || d.wave ? P.describe(d) : `${CHAPTERS.length} chapters · ${ACTS.length} acts · fully voiced`;
  $('online').setAttribute('aria-pressed', String(prefs.online)); $('online').textContent = prefs.online ? 'Online: on' : 'Online: off';
}
function netLabel() {
  const st = live.status, n = session?.count || 1;
  const t = !session || !prefs.online ? 'Solo' : st === 'live' ? (n > 1 ? `Live · ${n}` : 'Live') : st === 'off' ? 'Offline' : 'Linking…';
  if ($('net').textContent !== t) { $('net').textContent = t; $('net').classList.toggle('live', st === 'live'); }
}
function pause() {
  if (app.screen !== 'play' || !app.g || result) return;
  const g = app.g;
  crewSeen = session instanceof LinkSession ? [...session.peers.values()].filter(p => p.s && CHAPTERS[p.s.k >> 5]).map(p => ({ name: p.name, ch: p.s.k >> 5, b: p.s.k & 31 })) : [];
  autosave(g); live.leave(); audio.pause(true); show('paused');
  const story = run?.kind === 'story', b = g.chapter.beats[g.beat];
  $('pkicker').textContent = story ? `Chapter ${run.i + 1} · scene ${g.beat + 1} of ${g.chapter.beats.length}` : 'Training program';
  $('ptitle').textContent = story ? CHAPTERS[run.i].title : run?.kind === 'spar' ? 'Sparring' : run?.kind === 'siege' ? 'Siege' : MODES[run?.id]?.title || 'Paused';
  $('pnote').textContent = (g.ui.objective || b?.title || '') + (story && !AUTO ? `${g.ui.objective || b?.title ? ' · ' : ''}Progress is saved from the start of this scene.` : '');
  $('restart').hidden = !story && run?.kind !== 'mode'; $('skipbeat').hidden = !story; $('restartch').hidden = !story || g.beat === 0;
  $('pcrew').replaceChildren(...(crewSeen.length ? [el('div', 'lbl', 'Crew online'), ...crewSeen.map(c => { const bt = el('button', '', `Join ${c.name} · ${CHAPTERS[c.ch].title}`); bt.onclick = () => play(CHAPTERS[c.ch].id, c.b); return bt; })] : []));
  const log = run?.log || [], pl = $('plog'); pl.hidden = !log.length; pl.open = false;
  pl.lastElementChild.replaceChildren(...log.map(l => { const li = el('li'); if (l.who) li.append(el('b', '', l.who)); li.append(l.text); return li; }));
  pl.ontoggle = () => { pl.lastElementChild.scrollTop = 1e6; };
  if (dev.device !== 'touch') $('resume').focus({ preventScroll: true });
}
function resume() { if (app.screen !== 'paused') return; audio.pause(false); show('play'); last = performance.now(); acc = 0; if (session && prefs.online) live.attach(session); }
function again(g, skip) { result = null; endT = 0; g.post.fade = 0; if (skip) { run.skips++; g.state = 'play'; g.skipBeat(); } else g.retry(); show('play'); last = performance.now(); acc = 0; }

function finish(g) {
  const story = run?.kind === 'story', won = g.state === 'done', R = $('result');
  R.classList.toggle('dead', !won); R.dataset.kind = g.state; R.dataset.score = 0; $('rgrade').hidden = !won; $('rstats').replaceChildren(); $('ralt').hidden = true; $('rquit').hidden = false;
  const stat = (k, v) => $('rstats').append(el('dt', '', k), el('dd', '', String(v)));
  const next = (t, s, fn) => { $('rnext').firstChild.textContent = t; $('rnext').lastChild.textContent = s || ''; result = { fn, t: performance.now() }; };
  const alt = (t, fn) => { $('ralt').hidden = false; $('ralt').textContent = t; $('ralt').onclick = () => { sfx('ui_ok'); fn(); }; };
  if (won) {
    const t = P.tally(g.stats, { beats: g.chapter.beats.length, from: run?.from || 0, skips: run?.skips || 0, difficulty: g.difficulty, par: story ? PAR[g.chapter.id] || 0 : 0 });
    const own = !story && g.vars.result && typeof g.vars.result === 'object' ? g.vars.result : !story && g.vars.cleared !== undefined ? { won: !!g.player?.alive, text: `${g.vars.cleared} wave${g.vars.cleared === 1 ? '' : 's'} cleared` } : null;
    const lost = own && own.won === false;
    if (lost) R.classList.add('dead');
    $('rkicker').textContent = story ? `Chapter ${run.i + 1} complete` : lost ? 'Signal lost' : 'Program complete';
    const finale = story && run.i === CHAPTERS.length - 1;
    if (finale) $('rkicker').textContent = 'The end';
    $('rtitle').textContent = story ? CHAPTERS[run.i].title : own?.title || MODES[run.id]?.title || 'Cleared';
    $('rtext').textContent = story && run.i === CHAPTERS.length - 1 ? 'The call has been made. Where it goes from here is up to you.' : own?.text || '';
    const shown = story ? t.score : g.stats.score;
    R.dataset.score = shown; $('rgrade').firstChild.textContent = story ? P.GRADE[t.grade] : own?.grade || ''; $('rgrade').lastChild.textContent = shown.toLocaleString('en-US');
    const s = Math.round(g.stats.time);
    if (Array.isArray(own?.stats)) for (const [k, v] of own.stats.slice(0, 6)) stat(k, v);
    else { stat('Time', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
      if (g.stats.kills) stat('Enemies down', g.stats.kills); if (g.stats.combo > 2) stat('Best combo', g.stats.combo); if (g.stats.perfect) stat('Perfect moments', g.stats.perfect); if (g.stats.secrets) stat('Discoveries', g.stats.secrets); if (story || g.stats.deaths) stat('Flatlines', g.stats.deaths); }
    if (story) {
      progress.finish(run.ranked && !run.skips ? t.score : null, P.complete(progress.data, run.i, t, g.carry));
      if (finale) { const d = progress.data, top = [...d.g].filter(x => x === '4').length; stat('Chapters cleared', `${P.cleared(d)} / ${CHAPTERS.length}`); if (top) stat('S grades', top); stat('Total score', d.total.toLocaleString('en-US')); }
      const n = CHAPTERS[run.i + 1], id = CHAPTERS[run.i].id;
      $('rquit').hidden = !n; next(n ? 'Continue' : 'Return to title', n ? `${run.i + 2}. ${n.title}` : '', () => (n ? play(n.id) : toTitle()));
      alt('Replay chapter', () => play(id));
    } else { const id = run.id; if (P.resumeMode(progress.data, id)) progress.checkpoint(P.markMode(progress.data, null)); next('Play again', '', () => (LOADERS[id] ? playMode(id, true) : toTitle())); }
    sfx(lost ? 'fail' : 'success');
  } else if (g.state === 'failed') {
    $('rkicker').textContent = 'Signal lost'; $('rtitle').textContent = 'Flatline'; $('rtext').textContent = g.failReason;
    next('Try again', g.chapter.beats[g.beat]?.title, () => again(g)); if (story) alt('Skip this scene', () => again(g, true));
  } else {
    $('rkicker').textContent = 'Glitch in the Matrix'; $('rtitle').textContent = 'Scene error'; $('rtext').textContent = 'Something in this scene broke. You can retry it or skip ahead.';
    next('Retry scene', '', () => again(g)); alt('Skip this scene', () => again(g, true));
  }
  show('result');
  if (dev.device !== 'touch') $('rnext').focus({ preventScroll: true });
}

// ---------------------------------------------------------------- loop
let last = 0, acc = 0, busy = false;
async function advance(g, sec) {
  const maxN = QUICK ? 40 : 6; acc = Math.min(acc + sec * (QUICK ? 6 : 1), T.stepSec * maxN);
  let n = 0, sim = 0;
  while (acc >= T.stepSec - 1e-4 && n < maxN && !g.loading) {
    dev.apply(T.stepSec); g.step(T.stepSec); sim += g.dt || 0; acc -= T.stepSec; n++;
    await flush(); if (app.g !== g) break;
  }
  return [sim, n * T.stepSec];
}
function extras(g) {
  const x = { voiced: g.line ? !!audio.voiceDur(g.chapter.id, g.line.id) : !!(g.ui.sub?.bark && g.combat?.barks?.cur && audio.voiceDur('barks', g.combat.barks.cur.id)), caption: captions.text };
  if (run?.kind === 'mode' && MODES[run.id]) x.where = MODES[run.id].title;
  if (run?.kind === 'story') x.where = `${run.i + 1} · ${CHAPTERS[run.i].title}`;
  if (!session) return x;
  const peers = [...session.peers.values()];
  x.peers = peers.filter(p => p.body?.remote).map(p => ({ target: p.body, label: p.name, peer: true }));
  if (session instanceof LinkSession) {
    if (peers.length || session.surgeT > 0) { x.charge = session.charge; x.surge = session.surgeT > 0; }
    x.crew = peers.filter(p => p.s).slice(0, 5).map(p => ({ here: p.s.k >> 5 === run.i, text: `${p.name} · ${p.s.k >> 5 === run.i ? 'here' : 'ch. ' + ((p.s.k >> 5) + 1)}` }));
  } else {
    x.score = Math.round(session.score);
    x.crew = peers.map(p => ({ here: true, text: p.name + (session.w.seats[p.id]?.w !== undefined ? ` · ${session.w.seats[p.id].w}` : '') }));
    const me = session.w.seats[session.seat];
    x.where = run.kind === 'spar' ? (session.dueling && me ? `Sparring · you ${me.w}` : 'Sparring') : `Siege · wave ${session.w.wave + 1}`;
  }
  return x;
}
async function loop(now) {
  requestAnimationFrame(loop);
  dev.poll();
  if (busy) return;
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
  const g = app.g; if (!g || (app.screen !== 'play' && app.screen !== 'result')) return;
  busy = true;
  try {
    let sim = 0, real = 0;
    if (app.screen === 'play') {
      [sim, real] = await advance(g, dt); if (app.g !== g || app.screen !== 'play') return;
      if (session) { live.update(real, session); netLabel(); }
      captions.update(real);
    }
    V.frame(g, sim, real);
    if (app.screen === 'play') {
      hud.update(g, real, extras(g));
      const b = document.body.dataset; if (b.state !== g.state) b.state = g.state; if (b.ch !== g.chapter.id) b.ch = g.chapter.id; if (b.beat !== String(g.beat)) b.beat = g.beat;
      if (QUICK && g.quick && g.state === 'play' && g.beatT > (+Q.get('cap') || 1e9)) { g.post.fade = 0; g.skipBeat(); }
      if (g.state === 'done' || g.state === 'failed' || g.state === 'error') { endT += dt; if (endT > (QUICK ? 0.1 : g.state === 'failed' ? 1.6 : g.state === 'done' ? 0.8 : 0)) finish(g); }
    }
  } catch (e) { if (!app.err) { app.err = String(e?.stack || e); console.error(e); } }
  finally { busy = false; }
}

// ---------------------------------------------------------------- menus
// Pick any scene inside one chapter.
async function buildScenes(i) {
  const c = CHAPTERS[i], box = $('chlist'), top = box.scrollTop, d = progress.data;
  if (box.dataset.pick) return;
  let ch; try { ch = await loadChapter(c.id); } catch { return; }
  if (!$('dlg-chapters').open || box.dataset.pick) return;
  const back = el('button', 'back', '‹ All chapters'); back.onclick = () => { sfx('ui_back'); buildChapters(); box.scrollTop = top; box.querySelector(`[data-scenes="${c.id}"]`)?.focus({ preventScroll: true }); };
  const h = el('div', 'act'); h.append(el('span', 'lbl', `Chapter ${i + 1}`), el('h3', '', c.title));
  const list = el('ol', 'scenes');
  ch.beats.forEach((b, k) => {
    const li = el('li'), bt = el('button', i === d.ch && k === d.b ? 'cur' : ''); bt.dataset.scene = k;
    bt.append(el('span', 'n', String(k + 1)), el('span', '', b.title || `Scene ${k + 1}`));
    if (b.film) bt.append(el('small', '', `${Math.floor(b.film[0] / 60)}:${String(Math.floor(b.film[0] % 60)).padStart(2, '0')}`));
    bt.onclick = () => { sfx('ui_ok'); $('dlg-chapters').close(); play(c.id, k); };
    li.append(bt); list.append(li);
  });
  const wrap = el('div', 'scenepick'); wrap.append(back, h, list, el('p', 'note', 'Times show where each scene falls in the film. Only runs from the first scene reach the leaderboard.'));
  box.dataset.pick = c.id; box.replaceChildren(wrap); box.scrollTop = 0;
  if (dev.device !== 'touch') (list.querySelector('.cur') || list.querySelector('button')).focus({ preventScroll: true });
}
function buildChapters() {
  const d = progress.data, box = $('chlist'); box.replaceChildren(); delete box.dataset.pick;
  ACTS.forEach((a, ai) => {
    const h = el('div', 'act'); h.append(el('span', 'lbl', `Act ${ai + 1}`), el('h3', '', a.title)); const grid = el('div', 'grid');
    CHAPTERS.forEach((c, i) => {
      if (c.act !== a.id) return; const b = el('button', 'ch' + (i === d.ch ? ' cur' : '')); b.dataset.ch = c.id;
      if (thumbs[c.id]) b.style.backgroundImage = `url("${assets.url(thumbs[c.id])}")`;
      const tx = el('div', 'tx'); tx.append(el('b', '', c.title), el('small', '', c.blurb));
      b.append(el('span', 'n', String(i + 1).padStart(2, '0')), el('span', 'gr', P.GRADE[+d.g[i]] || ''), tx);
      const mid = i === d.ch && d.b && !QUICK ? d.b : 0; if (mid) tx.lastChild.textContent = `In progress · continue from scene ${mid + 1}`;
      b.onclick = () => { sfx('ui_ok'); $('dlg-chapters').close(); play(c.id, mid); };
      const cell = el('div', 'cell'), more = el('button', 'more', 'Scenes'); more.dataset.scenes = c.id; more.setAttribute('aria-label', `Choose a scene in ${c.title}`);
      more.onclick = () => { sfx('ui_ok'); buildScenes(i); };
      cell.append(b, more); grid.append(cell);
    });
    box.append(h, grid);
  });
}
function buildPrograms() {
  $('roster').replaceChildren(...ROSTER.map((r, i) => { const b = el('button', '', speakerName(r.split(':')[0])); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(i === prefs.who)); b.onclick = () => { prefs.who = i; savePrefs(); sfx('ui_move'); buildPrograms(); $('roster').children[i].focus(); }; return b; }));
  const d = progress.data, on = prefs.online ? 'Live' : 'Offline';
  const list = [['spar', 'Sparring', `${on} · One-on-one kung fu in the dojo, best of three.${d.wins ? ` ${d.wins} won.` : ''}`], ['siege', 'Siege', `${on} · Up to four fighters against endless waves in the Construct.${d.wave ? ` Best: wave ${d.wave}.` : ''}`],
    ...Object.entries(MODES).filter(([id, m]) => LOADERS[id] && !m.hidden).flatMap(([id, m]) => {
      const r = store.get('the-matrix.combat-v1') || {}, back = P.resumeMode(d, id);
      const best = Number.isFinite(r[`${id}.wave`]) ? ` Best: wave ${r[`${id}.wave`]}.` : Number.isFinite(r[`${id}.score`]) ? ` Best: ${r[`${id}.score`].toLocaleString('en-US')}.` : '';
      return back ? [[id, `Continue ${m.title}`, `Solo · Resume at stage ${back.b + 1}.${best}`], [id, `Restart ${m.title}`, 'Solo · Begin again from the first stage.', true]] : [[id, m.title, `Solo · ${m.blurb || 'A combat program.'}${best}`]];
    })];
  $('modes').replaceChildren(...list.map(([id, t, s, fresh]) => { const b = el('button'); b.dataset.mode = id; b.append(el('b', '', t), el('small', '', s)); b.onclick = () => { sfx('ui_ok'); $('dlg-programs').close(); playMode(id, fresh); }; return b; }));
}
function buildOptions() {
  const box = $('opts'), top = box.scrollTop; box.replaceChildren();
  const head = t => box.append(el('h3', '', t));
  const row = (label, ctl, note, id) => { const r = el('div', 'opt'), l = el('label', '', label), w = el('div'); if (id) l.htmlFor = id; w.append(...ctl); r.append(l, w); if (note) r.append(el('small', '', note)); box.append(r); };
  const set = (k, val) => { prefs[k] = val; savePrefs(); applyPrefs(); if (k === 'speed' && val < 1 && run) run.ranked = false; };
  const slider = (k, label, a = 0, b = 1, note, step = 0.05) => { const i = el('input'), o = el('output'); i.type = 'range'; i.id = 'o-' + k; i.min = a; i.max = b; i.step = step; i.value = prefs[k]; const f = () => { o.textContent = Math.round(prefs[k] * 100) + '%'; }; f(); i.oninput = () => { set(k, +i.value); f(); }; row(label, [i, o], note, i.id); };
  const toggle = (k, label, note) => { const b = el('button'); b.id = 'o-' + k; const f = () => { b.setAttribute('aria-pressed', String(prefs[k])); b.textContent = prefs[k] ? 'On' : 'Off'; }; f(); b.onclick = () => { set(k, !prefs[k]); f(); sfx('ui_move'); }; row(label, [b], note, b.id); };
  const select = (k, label, opts, note, after) => { const s = el('select'); s.id = 'o-' + k; for (const [v, t] of opts) s.add(new Option(t, v)); s.value = prefs[k]; s.onchange = () => { set(k, typeof prefs[k] === 'number' ? +s.value : s.value); after?.(); }; row(label, [s], note, s.id); };
  head('Audio');
  toggle('muted', 'Mute all'); slider('master', 'Master volume'); slider('voice', 'Voices'); slider('music', 'Music'); slider('sfx', 'Effects');
  toggle('subs', 'Subtitles'); slider('subSize', 'Subtitle size', 0.8, 1.6); toggle('captions', 'Sound captions', 'Describe important sounds and where they come from');
  head('Display');
  select('tier', 'Graphics quality', [['auto', 'Automatic'], ['min', 'Minimal'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], 'Lower this if the game stutters. Some detail changes with the next scene.', () => { Q.delete('q'); V.R.setTier(prefs.tier); $('scene').dataset.quality = V.R.tier; resize(); });
  slider('hud', 'Interface size', 0.8, 1.4); slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('motion', 'Camera motion', 0, 1, 'Roll, sway, zoom and motion blur'); slider('dof', 'Depth of field', 0, 1, 'Softens what lies out of focus'); toggle('cineCam', 'Cinematic fight camera', 'Brief dramatic angles on finishing moves');
  head('Play');
  select('diff', 'Difficulty', P.DIFFS.map((n, i) => [i, n]), 'Story softens fights and forgives missed prompts. Applies from the next chapter. Story scores stay off the leaderboard.');
  slider('speed', 'Game speed', 0.5, 1, 'Below 100%, scores stay off the leaderboard.', 0.1); toggle('hints', 'Hints'); toggle('assist', 'Assists', 'Aim help on touch and gamepad, and holding instead of rapid tapping.'); slider('aimHelp', 'Aim assist strength', 0, 2, 'Needs Assists on.', 0.1);
  head('Controls');
  slider('sens', 'Look sensitivity', 0.3, 2.5); toggle('invert', 'Invert look'); toggle('toggle', 'Toggle sprint and aim', 'Press once instead of holding'); toggle('holdCombo', 'Hold to attack', 'Keep the button down to chain strikes and keep firing'); toggle('rumble', 'Vibration');
  if (dev.device !== 'touch') {
    toggle('dragLook', 'Drag to look', 'Keeps the mouse pointer free');
    head('Key bindings');
    for (const a in DEFAULT_KEYS) {
      const b = el('button', '', prefs.keys[a].map(keyName).join(' / ')); b.id = 'k-' + a;
      b.onclick = () => { b.textContent = 'Press a key'; dev.capture = code => {
        if (code !== 'Escape' && code !== 'KeyP') { const K = prefs.keys, old = K[a][0]; for (const k in K) if (k !== a && K[k].includes(code)) { K[k] = K[k].filter(c => c !== code); if (!K[k].length) K[k] = [old]; } K[a] = [code, ...K[a].slice(1).filter(c => c !== code)]; savePrefs(); dev.rebind(); }
        buildOptions(); $('k-' + a)?.focus(); }; };
      row(NAMES[a], [b], '', b.id);
    }
    const r = el('button', '', 'Reset keys'); r.onclick = () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); dev.rebind(); buildOptions(); }; row('', [r]);
  }
  box.scrollTop = top;
}
const PADN = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', 'D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →'];
function buildHelp() {
  const t = $('helptable'); t.replaceChildren();
  const tr = (cells, h) => { const r = el('tr'); for (const c of cells) { const d = el(h ? 'th' : 'td'); if (Array.isArray(c)) c.forEach(k => d.append(el('kbd', '', keyName(k)))); else d.textContent = c; r.append(d); } t.append(r); };
  tr(['', 'Keyboard & mouse', 'Touch', 'Gamepad'], true);
  tr(['Move', ['up', 'left', 'down', 'right'].map(k => prefs.keys[k][0]), 'Left stick', 'Left stick']); tr(['Look', 'Mouse', 'Drag on the right', 'Right stick']);
  for (const a of ['interact', 'jump', 'sprint', 'attack', 'heavy', 'counter', 'dodge', 'focus', 'special', 'aim', 'lock', 'reload', 'swap', 'crouch', 'skip']) tr([NAMES[a], prefs.keys[a].slice(0, 2), ({ sprint: 'Push stick far', skip: 'Hold Skip', aim: 'Automatic', lock: 'Tap an enemy', crouch: 'Dodge by cover' })[a] || TOUCHN[a], a === 'skip' ? 'Hold Y' : a === 'attack' ? 'X / RT' : PADN[PAD[a]] || '—']);
  tr(['Choose a reply', '1–4', 'Tap', 'D-pad + A']); tr(['Signal crew', prefs.keys.emote, '!', 'Back']); tr(['Pause', ['Escape'], 'II', 'Start']);
}
async function loadCredits() {
  const box = $('creditlist'); if (box.textContent) return; box.textContent = 'Loading…';
  const owners = ['app', 'gfx', 'bake', 'relief', 'dress', 'fx', 'cast', 'groom', 'crowd', 'machines', 'anim', 'combat', 'audio', ...ACTS.map(a => a.id)];
  const parts = await Promise.all(owners.map(o => fetch(assets.url(`assets/${o}/CREDITS.md`)).then(r => (r.ok ? r.text() : '')).catch(() => '')));
  box.textContent = parts.filter(t => t && !/Nothing here yet\./.test(t)).map(t => t.replace(/<!--[\s\S]*?-->/g, '').trim()).join('\n\n').replace(/^#+ /gm, '').replace(/\*\*|`/g, '')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)').replace(/^\|[-| :]+\|\n/gm, '').replace(/^\| *(.*?) *\|$/gm, (_, r) => r.split(/ *\| */).join(' · '));
}

function bindUi() {
  const on = (id, fn, s = 'ui_ok') => $(id).addEventListener('click', e => { sfx(s); e.currentTarget.blur(); fn(e); });
  on('play', () => { const d = progress.data; if (QUICK) play(Q.get('ch') || CHAPTERS[0].id, +(Q.get('beat') || 0)); else play(CHAPTERS[d.ch].id, d.b); });
  on('online', () => { prefs.online = !prefs.online; savePrefs(); refresh(); });
  on('pause', pause); on('resume', resume); on('emote', emote);
  on('restart', () => { resume(); again(app.g); });
  on('restartch', () => play(CHAPTERS[run.i].id, 0));
  on('skipbeat', () => { resume(); again(app.g, true); });
  on('quit', toTitle, 'ui_back'); on('rquit', toTitle, 'ui_back');
  on('rnext', () => { if (result && performance.now() - result.t > 250) { const f = result.fn; result = null; f(); } });
  const open = (id, build) => { build(); $(id).showModal(); };
  for (const s of ['', '2']) {
    on('settings' + s, () => open('dlg-settings', buildOptions)); on('help' + s, () => open('dlg-help', buildHelp));
    on('chapters' + s, () => { open('dlg-chapters', buildChapters); $('chlist').querySelector('.cur')?.scrollIntoView({ block: 'center' }); });
  }
  on('programs', () => open('dlg-programs', buildPrograms));
  $('credits').addEventListener('toggle', () => { if ($('credits').open) loadCredits(); });
  for (const d of document.querySelectorAll('#game > dialog')) {
    d.querySelector('[data-close]').onclick = () => { sfx('ui_back'); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => { dev.capture = null; });
    d.addEventListener('cancel', e => { if (dev.capture) { e.preventDefault(); const c = dev.capture; dev.capture = null; c('Escape'); } });
  }
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.repeat) return;
    if (app.screen === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); resume(); }
    else if (app.screen === 'result' && (e.code === 'Enter' || e.code === 'Space') && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); $('rnext').click(); }
  });
  dev.onPause = () => setTimeout(pause, 0); dev.onEmote = emote; dev.onDevice = syncTouch; dev.onChoiceKey = c => hud.choiceKey(c);
  dev.onPadMenu = i => {
    const dlg = document.querySelector('dialog[open]'), scope = dlg || $({ title: 'title', paused: 'pausemenu', result: 'result' }[app.screen] || 'none');
    if (!scope) return;
    if (dlg && i === 1) return dlg.close();
    if (!dlg && app.screen === 'paused' && (i === 9 || i === 1)) return resume();
    const bs = [...scope.querySelectorAll('button,select,input')].filter(b => b.offsetParent), k = bs.indexOf(document.activeElement);
    if (!bs.length) return;
    if (i === 12 || i === 13) bs[k < 0 ? 0 : (k + (i === 13 ? 1 : bs.length - 1)) % bs.length].focus();
    else if (i === 0 || i === 9) bs[Math.max(0, k)].click();
  };
  const hide = () => { if (app.screen === 'play' && !QUICK && !Q.has('debug')) pause(); else live.leave(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else { last = performance.now(); if ((app.screen === 'play' || app.screen === 'result') && session && prefs.online) live.attach(session); } });
  addEventListener('pagehide', hide);
}
function emote() { const k = emoteI++ % EMOTES.length; if (live.emote(k)) hud.feed(`You: ${EMOTES[k]}`); }
function resize() { V.resize(innerWidth, innerHeight); if (app.g) app.g.aspect = innerWidth / innerHeight; if (rain?.on) { rain.size(); rain.draw(0); } if (app.screen === 'paused' && app.g) V.frame(app.g, 0, 0); }

// ?set=<id>: walk around one set.
function sandboxDef(id, o = {}) {
  const def = SETS[id], names = Object.keys(def.anchors || {}), cast = (o.cast ?? Q.get('cast') ?? 'neo,morpheus').split(',').filter(Boolean);
  return { id: 'sandbox', lines: {}, sets: [id], cast, mode: true, beats: [{ id: 's', set: id, stage: { variant: o.variant ?? Q.get('variant') ?? '' }, async run(g) {
    if (cast.length) { g.hero(cast[0], names[0] || [0, 0, 0], { kit: 'hero' }); cast.slice(1).forEach((c, i) => g.spawn('npc' + i, c, names[i + 1] || [i * 1.5, 0, 2])); }
    await g.until(() => false);
  } }] };
}

async function boot() {
  loadBar(0.1);
  let mods;
  try { mods = await Promise.all([import('./view.js'), import('../audio/index.js'), import('./assets.js'), import('../combat/modes.js'), import('./thumbs.js'), import('./hud.js'), import('../combat/tuning.js')]); }
  catch (e) { console.error(e); return fatal('The game failed to load. Check your connection and try again.'); }
  const [{ createView }, { createAudio }, A, modes, th, { Hud }, combatTune] = mods; fightOpts = combatTune.TUNE?.opts || null; assets = A.assets; thumbs = th.THUMBS || {};
  MODES = modes.MODES || Object.fromEntries(Object.keys(modes.chapters || {}).map(id => [id, { title: id[0].toUpperCase() + id.slice(1).replace(/-/g, ' ') }]));
  if (modes.HELP) { const ul = el('ul'); for (const h of [].concat(modes.HELP)) ul.append(el('li', '', h)); $('helptext').append(el('h3', '', 'Fighting'), ul); }
  audio = app.audio = createAudio({ capture: CAPTURE, assets });
  if (!CAPTURE) import('../../audio-session.js').then(m => { app.audioSession = m.audioSession({ connect: (c, out) => { audio.attach(c, out); applyPrefs(); }, muted: prefs.muted }); }).catch(() => {});
  loadBar(0.3);
  try { V = app.V = await createView($('scene'), { tier: wantTier(), capture: CAPTURE, settings: prefs, audio, sets: SETS }); }
  catch (e) { console.error(e); return fatal('The Matrix needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
  $('scene').dataset.quality = V.R.tier;
  // Phones drop the context under memory pressure or in the background. Wait for it to return.
  let lostT = 0;
  const giveUp = () => { clearTimeout(lostT); lostT = setTimeout(() => { if (!V.R.contextLost) return; if (document.hidden) return giveUp(); fatal('The graphics context was lost. Your progress is saved, so reload to carry on.'); }, 6000); };
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); if (CAPTURE || !('contextLost' in V.R)) return fatal('The graphics context was lost. Your progress is saved, so reload to carry on.'); autosave(app.g); pause(); giveUp(); });
  $('scene').addEventListener('webglcontextrestored', () => { clearTimeout(lostT); if (app.screen === 'error') location.reload(); });
  dev = app.dev = new Devices($('scene'), prefs); dev.bindTouch($('touch'));
  hud = app.hud = new Hud(V, dev, prefs); hud.instant = QUICK || CAPTURE;
  live = app.live = new Live({ status: netLabel, emote: (n, t) => { hud.feed(`${n}: ${t}`); sfx('beep'); } });
  rain = new Rain($('rain'));
  applyPrefs(); resize(); addEventListener('resize', resize);
  // iOS reports the old size for a moment after rotating.
  addEventListener('orientationchange', () => { setTimeout(resize, 150); setTimeout(resize, 500); }); visualViewport?.addEventListener('resize', () => { if (visualViewport.scale === 1) resize(); });
  Object.defineProperties(app, { net: { get: () => session }, run: { get: () => run }, data: { get: () => progress.data } });
  Object.assign(app, { play, playMode, toTitle, pause, resume });
  // Test hook: swap the running chapter's scenes for the proving ground, keeping the session.
  if (Q.has('debug')) app.range = async (beat = 0) => { const r = (await import('../core/range.js')).default, g = app.g; g.post.fade = 0; await g.start({ ...r, id: g.chapter.id }, beat); };
  if (Q.has('debug')) app.stage = async (ch, beat = 0) => { run = { kind: 'mode', id: ch.id, skips: 0 }; const g = await enter(ch, beat, {}, { id: ch.id, kicker: '', title: ch.id }); if (g) begin(); };

  if (CAPTURE) {
    document.body.classList.add('capture');
    const { install } = await import('./capture.js');
    install({ app, V, hud, audio, show, sandboxDef, async load(ch, beat, o) { run = { kind: 'capture', skips: 0 }; const g = await enter(ch, beat, o, { id: '', kicker: '', title: '' }); if (!g) throw new Error('load failed'); curtain(false); show('play'); return g; } });
    return;
  }
  bindUi();
  try {
    const m = await import('../../progress.js'), real = m.createProgress('the-matrix', { initial: blankSave(), valid: validSave, legacy: () => null });
    if (QUICK) progress.mount = real.mount; else progress = real;
  } catch { /* memory only */ }
  last = performance.now(); requestAnimationFrame(loop);
  const jump = !QUICK && Q.get('ch');
  if (Q.get('set') && SETS[Q.get('set')]) { run = { kind: 'mode', id: 'sandbox', skips: 0 }; const g = await enter(sandboxDef(Q.get('set')), 0, {}, { id: 'sandbox', kicker: 'Set', title: Q.get('set') }); if (g) begin(); }
  else if (jump) play(jump, +(Q.get('beat') || 0)); else toTitle();
  progress.mount?.({ hosts: [$('host'), $('host2')], boards: { [BOARD_STORY]: 'Best chapter', [BOARD_SIEGE]: 'Best siege' }, describe: P.describe, apply: () => { app.carry = null; refresh(); }, ready: c => live.setClient(c) });
  const off = () => { if (!live.client) { live.unavailable = true; if (live.status === 'connecting') live.set('off'); } };
  if (!progress.mount) off(); else setTimeout(off, 8000);
}
boot().catch(e => { console.error(e); fatal('The game could not start: ' + e.message); });
