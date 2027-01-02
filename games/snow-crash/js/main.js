// Boot, screens, story flow and the main loop.
import { T, FEEL, DIFF } from '../core/tuning.js';
import { isAction } from '../core/game.js';
import { emptyInput } from '../core/sim.js';
import { Bot } from '../core/bot.js';
import * as C from '../core/campaign.js';
import { CIC, RUN, BOARD_STORY, BOARD_RUN, NET, EMOTES, COURSES, blankSave, validSave } from '../core/net.js';
import { Race, LocalRef } from '../core/race.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link } from './live.js';
import { Sound } from './audio.js';
import { Voices } from './voice.js';
import { Narration, beatClips } from '../core/voice.js';
import { ahead, bookmark, readBookmark, resumeAt } from '../core/bookmark.js';
import { scoreFor } from './cues.js';
import { Hud, fmt, clockText } from './hud.js';
import { Governor } from './gfx/governor.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: a bot plays shortened scenes for automated tests. Nothing is recorded.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const clone = o => JSON.parse(JSON.stringify(o));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'snow-crash.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', music: 0.6, sfx: 0.9, voice: 1, muted: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.2 : 1, dof: 1, rumble: true, sens: 1, toggle: false,
  autoFire: true, diff: 'normal', speed: 1, hints: true, subs: true, hud: 1, auto: false, flow: true, after: true, online: true, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
if (!DIFF[prefs.diff]) prefs.diff = 'normal';
prefs.speed = Math.max(0.5, Math.min(1, prefs.speed || 1)); prefs.voice = Math.max(0, Math.min(1, prefs.voice || 0)); prefs.hud = Math.max(0.8, Math.min(1.5, prefs.hud || 1));
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

// ---------------------------------------------------------------- progress
const describe = d => `Chapter ${d.ch} · ${C.cleared(d)}/71 cleared · ${C.totalStars(d)} stars · best run ${fmt(d.run)}`;
const MARK = 'snow-crash.mark-v1', SPARE = 'snow-crash.save-v1';
// Used only if the shared save module cannot load.
let progress = { data: validSave(store.get(SPARE)) ? store.get(SPARE) : blankSave(), start() {}, finish(s, d) { if (d) this.checkpoint(d); }, checkpoint(d) { this.data = d; store.set(SPARE, d); }, menu() {}, hold() {} };
function remember() {
  if (AUTO || !run || result?.won) return;
  const g = game;
  if ((g?.state === 'won' || g?.roam) && g.ch === run.ch && g.bi === run.b) {
    const r = ahead(run, g);
    if (r.b < C.chapter(run.ch).beats.length) { store.set(MARK, bookmark(r, null)); progress.checkpoint(C.at(progress.data, run.ch, r.b)); }
    else { store.set(MARK, null); progress.checkpoint(C.complete(progress.data, run.ch, r.score, C.stars({ fails: r.fails, skips: r.skips, hp: r.n ? r.hp / r.n : 100 }))); }
    return;
  }
  store.set(MARK, bookmark(run, g));
}

// ---------------------------------------------------------------- state
let view, hud, input, sound, voices, link, G;
let game = null, demo = null, race = null, ref = null, bot = new Bot(), screen = 'loading';
let run = null; // the chapter in progress: { ch, b, score, fails, beatFails, skips, hp, n, time, stats, from }
let acc = 0, last = 0, slow = 1, gen = 0, loading = false, result = null, endT = 0, taught = {}, emoteI = 0, raceWait = 0, lastCount = 0;
const gov = new Governor();

function setLoad(f, text, kicker) { $('loadbar').style.setProperty('--v', f); if (text) $('loadtext').textContent = text; if (kicker) $('loadkicker').textContent = kicker; }
function curtain(on) { const l = $('loading'); if (on) { l.hidden = false; l.classList.remove('done'); } else { l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 400); } }
function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; screen = 'error'; $('reload').onclick = () => location.reload(); }

async function stage(g, text, kicker) {
  const id = ++gen; loading = true; document.body.dataset.loading = '1';
  const A = G.progress, a0 = A.got;
  setLoad(0.1, text, kicker); curtain(true);
  const iv = setInterval(() => setLoad(0.15 + 0.8 * ((A.got - a0) / Math.max(1, A.asked - a0))), 100);
  try {
    const q = wantQuality() ? view.R.level : gov.next(view.R.level);
    if (q !== view.R.level) { view.clear(); view.setQuality(q); $('scene').dataset.quality = q; gov.reset(); }
    const ok = await view.enter(g);
    if (id !== gen || !ok) return false;
    setLoad(1); loading = false; delete document.body.dataset.loading; view.fade = 1; view.cine = null;
    view.render(0.016); curtain(false); last = performance.now(); acc = 0;
    return true;
  } catch (e) { console.warn(e); if (id === gen) { loading = false; fail('This scene failed to load. Check your connection and try again.'); } return false; }
  finally { clearInterval(iv); }
}

function show(name) {
  screen = name; document.body.dataset.screen = name;
  $('title').hidden = name !== 'title'; $('pausemenu').hidden = name !== 'paused';
  $('hud').hidden = !(name === 'play' || name === 'paused');
  input.enabled = name === 'play' && $('debrief').hidden; input.clear();
  syncTouch();
  if (name !== 'play') sound.update(null, [], 0);
  if (name === 'paused') voices.pause(); else if (name === 'play') voices.resume();
}
// ---------------------------------------------------------------- voices
const voiceOn = () => !QUICK && !TRAILER && !prefs.muted && prefs.voice > 0;
// Voiced and silent dialogue remember their own auto-advance choice.
const autoKey = () => (game?.narr || (!game && voiceOn()) ? 'flow' : 'auto');
function narrate(g) {
  const clips = beatClips(g.ch, g.bi);
  if (!clips || g.narr || !voiceOn() || !sound.live || !voices.has(g.ch) || g.over) return;
  if (run.heardAt !== g.id) { run.heardAt = g.id; run.heard = new Set(); }
  const N = new Narration(g, clips, { after: prefs.after, auto: prefs.flow, heard: run.heard });
  if (g.manualLines) {
    g.auto = prefs.flow;
    if (g.cur && !g.events.some(e => e.type === 'line')) N.start(g.cur);
    if (g.cur) { hud.spoken = !!g.cur.clip; $('line').classList.toggle('voiced', hud.spoken); }
  } else { N.i = g.said; N.skipHeard(); hud.dropCaptions(); }
  $('auto').setAttribute('aria-pressed', String(prefs.flow));
  const nx = clips.find((c, i) => c && i >= N.i); if (nx && !g.manualLines) voices.decode(g.ch, nx);
}
function speakFrame(g, dt, I) {
  const N = g.narr; if (!N) return;
  N.update(dt, I, voices.busy);
  flushVoice(g);
}
function flushVoice(g) {
  const N = g.narr;
  for (const e of N.events.splice(0)) {
    hud.voiced(e);
    if (e.type === 'speak') {
      voices.play(g.ch, e.line.clip);
      const nx = g.lines[e.line.i + 1]; if (nx?.clip) voices.decode(g.ch, nx.clip);
      if (!N.talk) { const ev = { type: 'line', line: e.line, dur: e.dur, voiced: true }; view.handle(ev); for (const c of sound.cues.frame(g, [ev], 0)) sound.play(c.name, c.gain, c.rate); }
    } else if (e.type === 'hush') voices.stop();
    else if (e.type === 'coda') { input.setMap(null); syncTouch(); }
  }
  g.mouth = voices.level;
  const D = hud.root.dataset, now = N.cur && voices.busy ? String(N.cur.i) : '';
  if (D.voice !== now) D.voice = now;
  if (D.heard !== String(voices.played)) D.heard = String(voices.played);
  if (voices.busy) N.quiet = 0; else N.quiet = (N.quiet || 0) + 1 / 60;
  sound.speak(voices.busy || (sound.under && N.quiet < 0.6));
}

function syncTouch() {
  const t = input.device === 'touch', g = game; document.body.classList.toggle('touch', t);
  const earth = g?.kind === 'earth' && !g.open;
  const on = t && screen === 'play' && !!g && $('debrief').hidden && !g.narr?.coda && (isAction(g.mode) ? g.mode !== 'puzzle' : earth);
  $('touch').hidden = !on; $('touch').dataset.map = input.map;
  $('lookzone').hidden = !input.lookMode;
  if (hud) { hud.verbKey = ''; hud.chKey = ''; }
}

function unvoice(g) {
  const N = g.narr; if (N.coda) { N.end(); flushVoice(g); }
  voices.clear(); g.narr = null; g.mouth = 0; delete hud.root.dataset.voice; delete hud.root.dataset.heard;
  if (!g.manualLines) { g.said = Math.min(g.lines.length, N.i); g.sayT = 0.5; if (g.over) g.flush(); }
  hud.spoken = false; $('line').classList.remove('voiced');
}

// ---------------------------------------------------------------- title
const DEMOS = [[1, 0], [55, 0], [4, 1], [2, 0]];
async function startDemo() {
  const [ch, b] = DEMOS[QUICK ? 0 : Math.floor(Math.random() * DEMOS.length)];
  const g = C.startBeat(ch, b, { god: true, speech: 0 }); g.manualLines = true; g.demoBot = new Bot();
  for (let i = 0; i < 240; i++) { g.update(1 / 60, g.demoBot.read(g, 1 / 60)); g.events.length = 0; }
  if (!await stage(g, 'Snow Crash', 'Goggling in')) return false;
  demo = g; view.cine = G.shot('drift', {});
  return true;
}
async function toTitle() {
  gen++; link.leave(); link.bind(null); voices.clear(); game = race = ref = run = result = null; hud.reset(); hud.clockOverride = '';
  progress.menu(); refresh();
  if (!demo || view.g !== demo) { show('loading'); demo = null; if (!await startDemo()) return; }
  show('title'); sound.score('theme');
  if (!coarse) $('play').focus({ preventScroll: true });
}
function refresh() {
  const d = progress.data, [ch, b] = C.clampBeat(d.ch, d.b), going = d.ch > 1 || d.b > 0 || C.cleared(d) > 0 || (!AUTO && !!readBookmark(store.get(MARK), ch, b));
  $('playlbl').textContent = going ? 'Continue' : 'Start story';
  $('playsub').textContent = `Chapter ${ch}: ${C.chapter(ch).title}${b ? ` · scene ${b + 1}` : ''}`;
  $('play').dataset.at = `${ch}.${b}`;
  $('record').textContent = going || d.runs ? describe(d) : '71 chapters · 7 acts · every viewpoint · fully voiced';
  if (voices && voiceOn() && screen !== 'play') voices.load(ch);
  $('online').setAttribute('aria-pressed', String(prefs.online)); $('online').textContent = prefs.online ? 'Online: on' : 'Online: off';
}

// ---------------------------------------------------------------- story flow
function play(ch, b = 0, carry = false) {
  [ch, b] = C.clampBeat(ch, b);
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  race = ref = null; hud.clockOverride = '';
  beginChapter(ch, b);
  const m = carry && !AUTO ? readBookmark(store.get(MARK), ch, b) : null;
  if (m) Object.assign(run, m);
  run.back = carry && (ch > 1 || b > 0 || !!m);
  if (prefs.online) link.attach(CIC);
  enterBeat();
}
function beginChapter(ch, b) { run = { ch, b, from: b, score: 0, fails: 0, beatFails: 0, skips: 0, hp: 0, n: 0, time: 0, stats: {}, fresh: true }; progress.start(BOARD_STORY); }

async function enterBeat() {
  const { ch, b } = run, ch_ = C.chapter(ch);
  game = null; result = null; demo = null; link.bind(null); voices.clear(); hud.reset(); show('play'); $('hud').hidden = true;
  if (!run.beatFails) run.heardAt = -1;
  const g = C.startBeat(ch, b, { diff: prefs.diff, fails: run.beatFails, quick: QUICK, god: QUICK, auto: prefs.auto }); g.shared = prefs.online;
  if (run.spot) { resumeAt(g, run.spot); run.spot = null; }
  if (!AUTO) { progress.checkpoint(C.at(progress.data, ch, b)); store.set(MARK, bookmark(run, g)); }
  const pack = voiceOn() ? voices.wait(ch, T.voiceLoadWaitS) : null;
  if (AUTO) g.camAssist = true;
  if (coarse) g.auto = g.track ? true : g.auto;
  if (!await stage(g, ch_.title, `Chapter ${ch} · ${C.ACTS[ch_.act]}`)) return;
  if (pack && !voices.has(ch)) { const id = gen; loading = true; document.body.dataset.loading = '1'; await pack; if (id !== gen) return; loading = false; delete document.body.dataset.loading; last = performance.now(); }
  game = g; bot = new Bot(); slow = 1;
  $('hud').hidden = false;
  hud.reset(g, run.score); hud.header(`${ch}.${b + 1} · ${ch_.title}`, g.beat.goal);
  input.setMap(g); input.enabled = screen === 'play'; syncTouch();
  $('auto').setAttribute('aria-pressed', String(prefs.auto));
  narrate(g); if (g.narr) flushVoice(g);
  if (voiceOn() && ch < C.CHAPTERS.length) voices.load(ch + 1);
  link.bind(g);
  if (run.fresh) { run.fresh = false; hud.banner(`Chapter ${ch} · ${C.POV[g.pov] || ''}`, ch_.title, run.back ? g.beat.goal : '', QUICK ? 0.5 : 3); }
  sound.score(scoreFor(g));
  teach(g); netLabel();
}

function advance(skipped) {
  const g = game; voices.clear();
  if (skipped) { run.skips++; g.state = 'won'; g.buf = null; }
  else {
    run.score += Math.max(0, g.score); run.time += g.t;
    if (isAction(g.mode)) { run.hp += g.hp; run.n++; }
    for (const k in g.stats) run.stats[k] = (run.stats[k] || 0) + g.stats[k];
  }
  run.beatFails = 0;
  const nx = C.nextBeat(run.ch, run.b);
  if (nx && nx[0] === run.ch) { run.b = nx[1]; enterBeat(); return; }
  // chapter complete
  const stars = C.stars({ fails: run.fails, skips: run.skips, hp: run.n ? run.hp / run.n : 100 }), score = Math.min(NET.maxScore, Math.round(run.score));
  if (!AUTO) store.set(MARK, null);
  if (!AUTO) progress.finish(score > 0 && run.from === 0 && !run.skips && prefs.diff !== 'story' && prefs.speed === 1 ? score : null, C.complete(progress.data, run.ch, score, stars));
  const S = run.stats, stats = [['Time', clockText(run.time)], ['Intel cards', C.cardsIn(run.ch).length]];
  for (const [k, l] of [['near', 'Near misses'], ['poons', 'Rides pooned'], ['parries', 'Parries'], ['downs', 'Takedowns'], ['tricks', 'Tricks']]) if (S[k]) stats.push([l, S[k]]);
  stats.push(['Retries', run.fails]);
  sound.play('chapter');
  debrief({ won: true, kicker: nx ? `Chapter ${run.ch} complete` : 'The end', title: C.chapter(run.ch).title, stars, score, stats: stats.slice(0, 6),
    next: nx ? `Next: ${C.chapter(nx[0]).title}` : 'You have played all of Snow Crash. Thanks for riding along.', go: nx ? 'Next chapter' : 'Finish', act: () => { if (!nx) return toTitle(); beginChapter(nx[0], 0); enterBeat(); } });
}
function failed() {
  voices.clear(); run.fails++; run.beatFails++; remember();
  debrief({ won: false, kicker: 'Scene failed', title: game.why || 'Try again', score: 0, stats: [], next: run.beatFails > 1 ? 'The next attempt will be a little gentler.' : '', go: 'Retry', act: enterBeat, alt: run.beatFails >= T.skipAfterFails ? () => advance(true) : null });
}
function debrief(r) {
  result = r; endT = 0;
  const box = $('debrief'); box.hidden = false; box.classList.toggle('lost', !r.won); box.dataset.score = String(r.score); box.dataset.won = r.won ? '1' : '0';
  $('dkicker').textContent = r.kicker; $('dtitle').textContent = r.title; $('dstars').textContent = r.stars ? '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars) : '';
  $('dscore').textContent = '0'; $('dnext').textContent = r.next || '';
  $('dstats').replaceChildren(...r.stats.map(([k, v]) => { const d = el('div'); d.append(el('dt', '', k), el('dd', '', String(v))); return d; }));
  $('dgo').textContent = r.go || ''; $('dgo').hidden = !r.act; $('dalt').hidden = !r.alt;
  $('hud').classList.add('over'); $('hud').dataset.state = r.won ? 'won' : 'lost';
  input.enabled = false; input.clear(); syncTouch();
  if (!coarse) (r.act ? $('dgo') : $('dquit')).focus({ preventScroll: true });
}

// ---------------------------------------------------------------- Street Run
function startRace() {
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  run = null; game = null; demo = null; result = null; voices.clear(); hud.reset(); show('play'); $('hud').hidden = true;
  race = new Race({ quick: QUICK, diff: prefs.diff }); ref = null; raceWait = 0; race.hosted = false;
  link.bind(null, race);
  setLoad(0.3, 'Street Run', 'Finding a race'); curtain(true);
  if (prefs.online) link.attach(RUN); else goLocal();
}
function goLocal() { ref = new LocalRef((Math.random() * 1e9) >>> 0, QUICK ? 0 : Math.floor(Math.random() * COURSES.length)); race.hosted = false; ref.send(race.state(), link.clock); }
const raceNow = () => (ref ? link.clock : link.now());
async function pumpRace(dt) {
  if (!race) return;
  if (!ref) {
    if (link.live && link.w) {
      if (!link.w.r) { raceWait += dt; if (raceWait > 6) goLocal(); return; }
      race.hosted = true;
    } else {
      raceWait += dt;
      if (race.hosted || link.status === 'off' || link.status === 'retrying' || raceWait > 5) { if (race.hosted) { link.leave(); race.round = -1; } goLocal(); } else return;
    }
  }
  const now = raceNow();
  if (ref) { ref.tick(now); if ((race.sendT = (race.sendT || 0) - dt) <= 0) { race.sendT = 0.1; ref.send(race.state(), now); } }
  const w = ref ? ref.w : link.w, R = race;
  if (R.sync(w, ref ? 1 : link.seat, ref ? 1 : link.count)) {
    const g = R.g; game = null; result = null; hud.reset(); hud.clockOverride = ''; $('hud').hidden = true; lastCount = 0;
    link.bind(g, R);
    if (!await stage(g, R.course.name, `Street Run · race ${w.r}`) || race !== R) return;
    game = g; bot = new Bot(); slow = 1; $('hud').hidden = false;
    progress.start(BOARD_RUN);
    hud.reset(g, 0); hud.header('Street Run', R.course.name);
    input.setMap(g); input.enabled = screen === 'play'; syncTouch(); sound.score('drive'); teach(g); netLabel();
  }
}
const ord = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
function raceHud(dt) {
  const w = race.w, left = race.left(raceNow()), rows = race.standings(id => link.name(id)), me = rows.find(r => r.me);
  hud.roster(rows.slice(0, 8).map(r => [`${r.pos}. ${r.name}`, r.fin ? r.fin.toFixed(1) + 's' : r.me ? '' : `${r.s > game.me.s ? '+' : '−'}${Math.round(Math.abs(r.s - game.me.s))} m`, r.me, r.bot ? 3 : r.id]));
  hud.header(`Street Run · ${ord(me.pos)} of ${rows.length}`, race.course.name);
  $('hud').dataset.phase = w.ph;
  if (w.ph === 0) { const c = Math.ceil(left); hud.clockOverride = String(c); if (c !== lastCount && c <= 3) sound.play('count'); lastCount = c; }
  else hud.clockOverride = w.ph === 1 && w.done && !game.over ? `0:${String(Math.ceil(left)).padStart(2, '0')}` : '';
  if (game.over && w.ph === 1 && race.cheered !== race.round) { race.cheered = race.round; hud.banner('Finished', ord(me.pos), 'Waiting for the others', 4); }
  if (w.ph === 2 && !result) {
    const t = race.tally(), raced = race.placed;
    if (raced && !AUTO) progress.finish(t.score > 0 ? t.score : null, C.ranRace(progress.data, t.score, t.pos === 1));
    if (raced) sound.play(t.pos === 1 ? 'chapter' : 'win');
    debrief({ won: true, kicker: t.course, title: raced ? (t.pos === 1 ? 'You win' : `${ord(t.pos)} place`) : 'Race over', score: raced ? t.score : 0,
      stats: raced ? [['Time', t.time ? t.time.toFixed(1) + ' s' : 'DNF'], ['Place', `${t.pos}/${t.of}`], ['Hypercards', t.drops], ['Place bonus', fmt(t.bonus)]] : [], next: '', act: ref ? () => { ref.w.end = 0; } : null, go: 'Next race' });
  }
  if (result) $('dnext').textContent = `Next: ${COURSES[(w.c + 1) % COURSES.length].name} in ${Math.ceil(left)} s`;
}

// ---------------------------------------------------------------- pause and network
function pause() {
  if (screen !== 'play' || !game || loading) return;
  const others = [...link.peers.values()].map(p => ({ name: p.name, b: p.b }));
  $('pausenote').textContent = race ? `${race.course.name}.${link.live ? ' The race goes on without you.' : ''}` : `${game.beat.goal}. Progress saves automatically.`;
  $('restart').hidden = $('skipbeat').hidden = !!race || !!result?.won;
  if (game.state === 'won' || game.roam) $('restart').hidden = true; $('quit').firstChild.textContent = race ? 'Leave race' : 'Save and quit';
  $('joinlist').replaceChildren(...(race ? [] : others).filter(o => C.fromId(o.b) && o.b !== game.id).slice(0, 4).map(o => {
    const [ch, b] = C.fromId(o.b), btn = el('button', '', `Join ${o.name} · ${ch}. ${C.chapter(ch).title}`);
    btn.onclick = () => { show('play'); play(ch, b); }; return btn;
  }));
  link.leave(); remember();
  show('paused'); $('resume').focus({ preventScroll: true });
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0; game?.clearInput();
  if (prefs.online && !(race && ref)) { link.attach(race ? RUN : CIC); if (race) { race.hosted = false; raceWait = 0; } }
}
function netLabel() {
  const n = $('net'), s = link.status, k = link.count;
  const t = s === 'live' ? (k > 1 ? `Live · ${k} ${race ? 'racers' : 'online'}` : 'Live') : !prefs.online ? 'Solo' : { off: 'Offline', connecting: 'Connecting', retrying: 'Reconnecting' }[s];
  if (n.textContent !== t) { n.textContent = t; n.dataset.s = s; }
  $('emote').hidden = !(s === 'live' && k > 1);
}
function emote() { const k = emoteI++ % EMOTES.length; if (link.emote(k)) hud.feed(`You: ${EMOTES[k]}`); }

// ---------------------------------------------------------------- teaching
const HINTS = {
  drive: k => `${k('move')} steer and push for speed. Hold ${k('a')} to boost; near misses refill it. ${k('b')} clears the way.`,
  skate: k => `${k('a')} poons the marked car. Hold ${k('c')} to reel in, then ${k('a')} again to slingshot. ${k('b')} jumps.`,
  free: k => `${k('move')} steer, ${k('b')} jump obstacles, ${k('a')} push for speed.`,
  boat: k => `${k('move')} steer. Hold ${k('a')} for speed. Steer clear of red marks on the water.`,
  fly: k => `${k('move')} fly through the rings. ${k('a')} boosts.`,
  joust: k => `Pull alongside Raven and press ${k('b')} to strike.`,
  explore: k => `${k('move')} move${input.device === 'keys' ? ', drag or <kbd>Q</kbd><kbd>R</kbd> to look' : input.device === 'touch' ? ', drag on the right to look' : ''}. ${k('a')} interacts, ${k('b')} dodges.`,
  fight: k => `${k('a')} strikes, ${k('b')} dodges, ${k('c')} clears a crowd. Or just run.`,
  sneak: k => `${k('c')} makes you invisible for a few seconds. Stay out of sight.`,
  hound: k => `${k('a')} pounces on bad strangers. ${k('b')} dashes. Watch your heat.`,
  duel: k => `${k('a')} strikes, hold for a heavy blow. ${k('c')} parries gold attacks at the last moment. ${k('b')} dodges red ones.`,
  shoot: k => `${input.device === 'keys' ? 'Drag or use the arrow keys' : 'Drag'} to aim, hold ${k('a')} to fire, ${k('b')} to take cover.`,
  talk: k => `${k('a')} continues. Hold ${k('c')} to skip the scene.`,
  roam: k => `Wander while the story plays on. ${k('a')} skips a line. Hold ${k('c')} to move on.`,
  voiced: k => `The story plays on by itself. ${k('a')} skips a line. Hold ${k('c')} to skip the scene.`,
};
function teach(g) {
  if (!prefs.hints || AUTO) return;
  const key = g.roam ? 'roam' : g.mode === 'talk' && g.narr && g.auto ? 'voiced' : g.p.joust ? 'joust' : g.free ? 'free' : g.goal === 'infiltrate' ? 'sneak' : g.mode === 'explore' && g.foes.length ? 'fight' : g.mode;
  if (!HINTS[key] || taught[key]) return; taught[key] = 1;
  const touch = input.device === 'touch', verbs = g.verbs();
  hud.hint(HINTS[key](v => v === 'move' ? (touch ? 'Use the left stick to' : input.device === 'pad' ? 'Left stick to' : `<kbd>${keyName(prefs.keys.up[0])}</kbd><kbd>${keyName(prefs.keys.left[0])}</kbd><kbd>${keyName(prefs.keys.down[0])}</kbd><kbd>${keyName(prefs.keys.right[0])}</kbd>`)
    : touch ? `<b>${v === 'a' && (key === 'talk' || key === 'voiced') ? 'Tap' : v === 'c' && (key === 'talk' || key === 'voiced') ? 'Skip' : verbs['abc'.indexOf(v)] || (v === 'c' ? 'Reel' : 'Action')}</b>` : `<kbd>${input.label(v)}</kbd>`), 7);
}

// ---------------------------------------------------------------- loop
function readInput(dt) {
  if (AUTO) return bot.read(game, dt);
  const I = input.read();
  if (game.manualLines) {
    if (I.pa && hud.finishLine()) I.pa = false;
    if (game.kind === 'earth' && !game.open) { const [x, y] = input.orbit(dt); I.dx = x; I.dy = y; }
  }
  return I;
}
function onEvents(g, evs) {
  for (const e of evs) {
    view.handle(e); hud.handle(e); link.note(e);
    if (g.narr) { g.narr.handle(e); if (e.type === 'line') e.voiced = true; }
    if (e.type === 'hurt' && e.n > 0) input.rumble(0.6, 120);
    else if (e.type === 'parry' || e.type === 'boom' || e.type === 'down') input.rumble(0.5, 90);
    else if (e.type === 'hit') input.rumble(0.25, 40);
    else if (e.type === 'go') hud.banner('', 'Go!', '', 1);
    if ((e.type === 'choose' || e.type === 'open') && g.kind === 'earth') syncTouch();
    if (e.type === 'roam') { teach(g); syncTouch(); }
    if (e.type === 'unpoon' || e.type === 'fling') input.latch.c = false;
  }
}
function adapt(dt) {
  if (TRAILER || params.has('q')) return;
  const R = view.R, d = gov.frame(dt, R.dyn);
  if (d !== R.dyn) { R.dyn = d; R.resize(innerWidth, innerHeight, devicePixelRatio); }
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, QUICK ? 0.25 : 0.1), h = 1 / T.stepHz;
  input.pollPad();
  if (loading) { if (race) link.clock += dt * 1000; return; }
  if (screen === 'title' && demo) {
    acc += dt; let n = 0;
    while (acc >= h && n++ < 4) { demo.update(h, demo.demoBot.read(demo, h)); acc -= h; }
    if (n >= 4) acc = 0;
    for (const e of demo.events.splice(0)) view.handle(e);
    if (demo.over || demo.me.s > demo.len - 200) { const [ch, b] = [demo.ch, demo.bi], g = C.startBeat(ch, b, { god: true, speech: 0 }); g.manualLines = true; g.demoBot = new Bot(); demo = view.g = view.v.g = g; view.v.snap = true; view.v.objs.forEach(o => o.removeFromParent()); view.v.objs.clear(); view.fade = 1; }
    view.fade = Math.max(0, view.fade - dt * 1.5); view.render(dt); adapt(raw); return;
  }
  if (screen !== 'play') return;
  if (race) { if (!game) { link.clock += dt * 1000; link.sendT = 0; } pumpRace(dt); if (loading) return; if (!game) { if (link.live && (race.idleT = (race.idleT || 0) - dt) <= 0) { race.idleT = 0.5; link.flush(); } return; } }
  const g = game; if (!g) return;

  if (view.slow > 0) { view.slow -= dt; slow += (T.slowMoScale - slow) * Math.min(1, dt * 14); } else slow += (1 - slow) * Math.min(1, dt * 5);
  const sdt = dt * (slow < 0.99 ? slow : 1) * (isAction(g.mode) && !race ? prefs.speed : 1);
  if (view.v?.look && !AUTO) { const [x, y] = input.orbit(dt); if (x || y) view.v.look(x, y); }
  acc += sdt * (QUICK ? 3 : 1);
  let n = 0; const maxN = QUICK ? 60 : T.maxCatchUpSteps;
  if (run && !g.narr && !result && (g.narrT = (g.narrT || 0) - dt) <= 0) { g.narrT = 0.5; narrate(g); }
  const coda = g.narr?.coda ? (AUTO ? emptyInput() : input.read()) : null;
  if (coda && AUTO) g.narr.auto = true;
  while (acc >= h && n++ < maxN) {
    const I = result || coda ? emptyInput() : readInput(h);
    if (race) race.step(h, I, raceNow()); else g.update(h, I);
    acc -= h;
  }
  if (n >= maxN) acc = 0;
  const evs = g.events.splice(0);
  onEvents(g, evs);
  if (evs.some(e => e.type === 'win' || e.type === 'roam' || (g.manualLines && (e.type === 'line' || e.type === 'choose')))) remember();
  if (g.narr && !result) speakFrame(g, Math.min(raw, 0.5), coda || undefined);
  link.update(dt); netLabel();
  sound.update(result && !race ? null : g, evs, dt);
  if (result && !race) for (const c of sound.cues.frame(g, evs, dt)) sound.play(c.name, c.gain, c.rate);
  view.fade = Math.max(0, view.fade - dt * 2.5);
  view.render(sdt);
  hud.update(g, dt);
  if (race) raceHud(dt);
  else {
    hud.charge(g.surge > 0 ? g.surge / (NET.surgeMs / 1000) : link.charge, g.surge > 0);
    hud.roster([...link.peers.values()].map(p => { const at = C.fromId(p.b); return [p.name, p.b === g.id ? `here · ${p.g}%` : at ? `Ch ${at[0]}` : '', false, p.slot]; }));
    if (g.done && !result) {
      if (g.state !== 'won') failed();
      else if (g.narr?.linger()) flushVoice(g);
      else advance(false);
    }
  }
  if (result) { endT += dt; const k = Math.min(1, endT / 0.8); $('dscore').textContent = fmt(result.score * (1 - (1 - k) ** 3)); }
  adapt(raw);
}

// ---------------------------------------------------------------- menus
function buildChapters() {
  const d = progress.data, box = $('chlist'); box.replaceChildren();
  C.ACTS.forEach((act, a) => {
    const grid = el('div', 'chs');
    for (const c of C.CHAPTERS.filter(c => c.act === a)) {
      const s = C.starOf(d, c.n), b = el('button', (s ? 'done ' : '') + (c.n === d.ch ? 'cur' : '')); b.dataset.ch = c.n;
      const modes = [...new Set(c.beats.map(x => C.MODE_NAME[x.mode]))].join(' · ');
      const sm = el('small', '', `${C.POV[c.pov]} — ${modes} `); if (s) sm.append(el('span', 'st', '★'.repeat(s)));
      b.append(el('i', '', String(c.n)), el('span', '', c.title), sm);
      b.onclick = () => { sound.play('ui'); $('dlg-chapters').close(); play(c.n, 0); };
      grid.append(b);
    }
    box.append(el('h3', '', `Act ${a + 1} · ${act}`), grid);
  });
}
let hearing = null;
function hushLibrary() { if (!hearing) return; hearing.textContent = '▶'; hearing.setAttribute('aria-pressed', 'false'); hearing = null; voices.clear(); }
function buildLibrary() {
  const d = progress.data, box = $('liblist'); box.replaceChildren();
  for (const c of C.CHAPTERS) {
    if (!C.starOf(d, c.n)) continue; const cards = C.cardsIn(c.n); if (!cards.length) continue;
    box.append(el('h3', '', `${c.n}. ${c.title}`));
    for (const k of cards) {
      const e = el('div', 'lib'), clip = voiceOn() && beatClips(c.n, k.b)?.[k.i];
      if (clip) {
        const btn = el('button', 'hear', '▶'); btn.setAttribute('aria-label', `Listen: ${k.title}`); btn.setAttribute('aria-pressed', 'false');
        btn.onclick = async () => {
          const was = hearing === btn; hushLibrary(); if (was) return;
          hearing = btn; btn.textContent = '■'; btn.setAttribute('aria-pressed', 'true');
          if (!await voices.load(c.n) || hearing !== btn) { if (hearing === btn) hushLibrary(); return; }
          voices.play(c.n, clip); sound.speak(true);
          const n = voices.now, iv = setInterval(() => { if (voices.now !== n || n.done) { clearInterval(iv); if (hearing === btn) hushLibrary(); } }, 150);
        };
        e.append(btn);
      }
      e.append(el('b', '', k.title), el('p', '', k.text)); box.append(e);
    }
  }
  if (!box.children.length) box.append(el('p', 'note', 'Nothing filed yet. Finish a chapter to keep its intel cards here.'));
}
function applyPrefs() {
  if (view) Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, dof: prefs.dof });
  document.body.classList.toggle('calm', prefs.flash < 0.5 || prefs.motion < 0.5);
  document.documentElement.style.setProperty('--k', prefs.hud);
  if (hud) hud.subs = prefs.subs;
  if (sound) { sound.setMuted(prefs.muted); sound.setVolume('music', prefs.music); sound.setVolume('sfx', prefs.sfx); sound.setVolume('voice', prefs.voice); }
  if (game?.narr && !voiceOn()) unvoice(game);
  else if (run && voiceOn() && voices) voices.load(run.ch);
  if (game) { if (game.manualLines) game.auto = prefs[autoKey()]; if (game.narr) { game.narr.auto = prefs.flow; if (!prefs.after && game.narr.coda) { game.narr.end(); flushVoice(game); } else if (!prefs.after && game.roam && !game.over) { game.narr.drop(); flushVoice(game); } } if (DIFF[prefs.diff]) game.D = DIFF[prefs.diff]; }
  $('auto').setAttribute('aria-pressed', String(prefs[autoKey()]));
  if (input) syncTouch();
}
const wantQuality = () => { const q = params.get('q'); return LEVELS.includes(q) && q !== 'auto' ? q : TRAILER ? 'high' : prefs.quality === 'auto' ? null : prefs.quality; };

function buildOptions() {
  const box = $('opts'); box.replaceChildren();
  const head = t => box.append(el('h3', '', t));
  const row = (label, ctl, note) => { const r = el('div', 'opt'), l = el('label', '', label), c = el('div', 'ctl'); if (note) l.append(el('small', '', note)); c.append(...ctl); r.append(l, c); box.append(r); ctl[0].setAttribute('aria-label', label); if (ctl[0].id) l.htmlFor = ctl[0].id; };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const slider = (k, label, lo = 0, hi = 1, note, st = 0.05) => { const i = el('input'), o = el('output'); Object.assign(i, { type: 'range', min: lo, max: hi, step: st, value: prefs[k], id: 'o-' + k }); const f = () => o.textContent = Math.round(i.value * 100) + '%'; f(); i.oninput = () => { f(); set(k, +i.value); }; row(label, [i, o], note); };
  const toggle = (k, label, note) => { const b = el('button'); b.id = 'o-' + k; const f = () => { b.setAttribute('aria-pressed', String(prefs[k])); b.textContent = prefs[k] ? 'On' : 'Off'; }; f(); b.onclick = () => { set(k, !prefs[k]); f(); sound.play('ui'); }; row(label, [b], note); };
  const select = (k, label, opts, note, after) => { const s = el('select'); s.id = 'o-' + k; for (const [v, t] of opts) s.add(new Option(t, v)); s.value = prefs[k]; s.onchange = () => { set(k, s.value); after?.(); }; row(label, [s], note); };
  head('Graphics');
  const names = { min: 'Minimal', low: 'Low (phones)', medium: 'Medium', high: 'High', ultra: 'Ultra' };
  select('quality', 'Quality', LEVELS.map(l => [l, l === 'auto' ? `Auto (${names[wantQuality() ? view.R.auto : view.R.level]})` : names[l]]), 'Lower this if the frame rate drops.', async () => {
    const q = wantQuality() || view.R.auto; gov.reset();
    if (q !== view.R.level) { const g = view.g, cine = view.cine; view.setQuality(q); $('scene').dataset.quality = q; if (g && await view.enter(g)) { view.cine = cine; view.render(0.016); } }
  });
  slider('shake', 'Screen shake'); slider('flash', 'Flashes and glitches'); slider('motion', 'Camera motion', 0, 1, 'Roll, speed zoom and blur'); slider('dof', 'Depth of field', 0, 1, 'Softens the background behind the subject'); slider('hud', 'Interface size', 0.8, 1.5);
  head('Audio');
  toggle('muted', 'Mute all'); slider('voice', 'Voices', 0, 1, 'Every line of the story is spoken. Zero turns voices off.'); slider('music', 'Music'); slider('sfx', 'Effects'); toggle('subs', 'Subtitles during action');
  toggle('after', 'Finish the story after action', 'Lines not yet heard when an action scene ends play before moving on.');
  head('Play');
  select('diff', 'Difficulty', [['story', 'Story'], ['normal', 'Normal'], ['hard', 'Hard']], 'Story halves damage and widens timing. Story scores stay off the leaderboard.');
  slider('speed', 'Game speed', 0.5, 1, 'Slows action scenes. Scores below 100% stay off the leaderboard.', 0.1);
  toggle(autoKey(), 'Advance dialogue automatically'); toggle('hints', 'Control hints');
  head('Controls');
  slider('sens', 'Look sensitivity', 0.4, 2); toggle('toggle', 'Toggle boost and reel', 'Press once instead of holding'); toggle('autoFire', 'Auto-fire on touch'); toggle('rumble', 'Vibration');
  if (!coarse) {
    head('Key bindings');
    for (const [a, label] of ACTIONS) {
      const b = el('button', '', prefs.keys[a].map(keyName).join(' / ')); b.id = 'k-' + a;
      b.onclick = () => { b.textContent = 'Press a key…'; input.capture = code => {
        if (code !== 'Escape') {
          const K = prefs.keys, old = K[a][0];
          for (const k in K) if (k !== a && K[k].includes(code)) { K[k] = K[k].filter(c => c !== code); if (!K[k].length) K[k] = [old]; } // swap rather than orphan
          K[a] = [code, ...K[a].slice(1).filter(c => c !== code)]; savePrefs();
        }
        buildOptions(); }; };
      row(label, [b]);
    }
    const r = el('button', '', 'Reset keys'); r.onclick = () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOptions(); }; row('', [r]);
  }
}
function buildHelp() {
  const k = a => `<kbd>${keyName(prefs.keys[a][0])}</kbd>`;
  const rows = [['Move / steer', `${k('up')}${k('left')}${k('down')}${k('right')} or arrows`, 'Left stick', 'Left stick'], ['Strike, poon, use', `${k('act')} or click`, 'Big button', 'X / RT'],
    ['Jump, dodge, boost', k('jump'), 'Left button', 'A'], ['Parry, reel, special', `${k('alt')} or right click`, 'Top button', 'RB'], ['Flash / horn while driving', `${k('act')} or right click`, 'Left button', 'X'],
    ['Fire Reason', `${k('jump')} or hold click`, 'Auto or Fire', 'RT'], ['Look around', `Drag, ${k('camL')}${k('camR')}`, 'Drag right side', 'Right stick'],
    ['Next line', `${k('jump')} or click`, 'Tap', 'A'], ['Choose', '<kbd>1</kbd>–<kbd>4</kbd>', 'Tap', 'D-pad + A'], ['Signal others', k('emote'), '!', 'Back'], ['Pause', k('pause'), 'II', 'Start']];
  $('helptable').innerHTML = '<tr><th></th><th>Keyboard & mouse</th><th>Touch</th><th>Gamepad</th></tr>' + rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
}

function bindUi() {
  const on = (id, fn, snd = 'ui') => $(id).addEventListener('click', e => { sound.play(snd); e.currentTarget.blur(); fn(); });
  on('play', () => { const d = progress.data; if (QUICK) play(+(params.get('ch') || 1), 0); else play(d.ch, d.b, true); });
  on('race', startRace);
  on('online', () => { prefs.online = !prefs.online; savePrefs(); refresh(); });
  on('pause', pause); on('resume', resume); on('emote', emote);
  on('restart', () => { show('play'); if (prefs.online) link.attach(CIC); enterBeat(); });
  on('skipbeat', () => { show('play'); if (prefs.online) link.attach(CIC); result = null; if (game?.roam && !game.over) { game.narr?.drop(); game.finish(); } advance(!game?.roam && game?.state !== 'won'); });
  on('quit', toTitle, 'back'); on('dquit', toTitle, 'back');
  on('dgo', () => { const r = result; if (r?.act) { if (!race) result = null; r.act(); } });
  on('dalt', () => { const r = result; if (r?.alt) { result = null; r.alt(); } });
  on('auto', () => { const k = autoKey(); prefs[k] = !prefs[k]; savePrefs(); applyPrefs(); });
  on('skip', () => { if (game?.narr?.coda) { game.narr.end(); flushVoice(game); } else if (game?.skipAll && !game.over) game.skipAll(); });
  const open = (id, build) => { build(); $(id).showModal(); };
  on('chapters', () => { open('dlg-chapters', buildChapters); $('chlist').querySelector('.cur')?.scrollIntoView({ block: 'center' }); });
  on('library', () => open('dlg-library', buildLibrary));
  for (const s of ['', '2']) { on('settings' + s, () => open('dlg-settings', buildOptions)); on('help' + s, () => open('dlg-help', buildHelp)); }
  for (const d of document.querySelectorAll('dialog')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('back'); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => { input.capture = null; hushLibrary(); });
    d.addEventListener('cancel', e => { if (input.capture) e.preventDefault(); });
  }
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.repeat) return;
    if (screen === 'paused' && prefs.keys.pause.includes(e.code)) { e.preventDefault(); resume(); }
    else if (screen === 'play' && result?.act && endT > 0.6 && (e.code === 'Enter' || e.code === 'Space') && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); $('dgo').click(); }
    else if (screen === 'play' && result && e.code === 'Escape') pause();
  });
  input.onPause = () => setTimeout(pause, 0);
  input.onEmote = emote; input.onDevice = syncTouch;
  input.onPadMenu = i => {
    const dlg = document.querySelector('dialog[open]'); if (dlg) { if (i === 1) dlg.close(); return; }
    if (screen === 'title' && (i === 0 || i === 9)) $('play').click();
    else if (screen === 'paused' && (i === 0 || i === 9 || i === 1)) resume();
    else if (screen === 'play' && result && i === 0) $('dgo').click();
  };
  const hide = () => { if (screen === 'play' && !QUICK) pause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide);
}
function resize() { view.R.resize(innerWidth, innerHeight, devicePixelRatio || 1); if (screen === 'paused' && game) view.render(0); }

async function boot() {
  try {
    setLoad(0.1);
    const fonts = Promise.race([Promise.all(['italic 800 40px "SC Display"', '600 20px "SC Cond"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
    const [V, A, D] = await Promise.all([import('./view/all.js'), import('./gfx/assets.js'), import('./director.js'), fonts]);
    G = { ...V, progress: A.progress, shot: D.shot };
    try { view = new G.View($('scene'), wantQuality()); } catch (e) { console.warn(e); return fail('Snow Crash needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  $('scene').dataset.quality = view.R.level;
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics context was lost. Your progress is saved; reload to continue.'); });
  input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  hud = new Hud(view, input); hud.instant = QUICK;
  sound = new Sound(prefs); voices = new Voices(sound);
  link = new Link({ status: () => netLabel(), join: n => hud.feed(`${n} joined`), emote: (n, t) => { hud.feed(`${n}: ${t}`); sound.play('card', 1, 0.8); },
    surge: n => { hud.banner('CIC uplink', 'Surge', n === 'You' ? 'Ten seconds of extra power' : `${n} filled the uplink`, 2); sound.play('power'); view.kick(1); } });
  applyPrefs(); resize(); addEventListener('resize', resize);
  setLoad(0.4);
  try { await view.load(); } catch (e) { console.warn(e); return fail('Game data failed to load. Check your connection and try again.'); }
  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer';
    await installTrailer({ view, hud, input }); return;
  }
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('snow-crash', { initial: blankSave(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  if (params.has('debug') || QUICK) window.SC = { get game() { return game; }, get demo() { return demo; }, get screen() { return screen; }, get race() { return race; }, get run() { return run; }, get result() { return result; }, get loading() { return loading; }, get data() { return progress.data; }, view, hud, input, link, prefs, sound, voices, play, startRace, advance, T, FEEL, C };
  const jump = !QUICK && +params.get('ch');
  last = performance.now(); requestAnimationFrame(frame);
  if (jump) play(jump, (+params.get('b') || 1) - 1); else await toTitle();
  progress.mount?.({ hosts: [$('host')], boards: { [BOARD_STORY]: 'Best chapter score', [BOARD_RUN]: 'Best Street Run' }, describe, apply: (d, gone) => { if (gone) store.set(MARK, null); refresh(); }, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
}
boot();
