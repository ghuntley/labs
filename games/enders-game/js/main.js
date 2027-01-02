// Boot, screens, flow between scenes and the main loop.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { CHAPTERS, SCENES, sceneById, loadChapter, loadScene, linesOf, nameOf, blank, validSave, isDone, countDone, chapterDone, resumeAt, record, describe, bookmark, started } from './campaign.js';
import { Game, NO_INPUT } from './sim.js';
import { Bot } from './bot.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName, contextOf } from './input.js';
import { Link } from './live.js';
import { MODE, MODES, NET, EV, peerColor } from './net.js';
import { MATCHES, makeMatch } from './match.js';
import { Sound } from './audio.js';
import { Hud, hintFor, chapterName } from './hud.js';
import { TINT, subtitle } from './cast.js';
import { clamp } from './util.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: an autopilot hurries through each scene for automated tests. Nothing is recorded.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const KIND = { battle: 'Battle Room', fleet: 'Fleet command', hold: 'Hold steady', rhythm: 'Timing', quiz: 'Decisions', fly: 'Flight', arena: 'Escape', fold: 'Routing' };

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'enders-game.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', voice: 1, music: 0.7, sfx: 0.8, muted: false, auto: true, subs: true, captions: true, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.3 : 1, rumble: true, invert: false, invertFly: false, sens: 1,
  difficulty: 'normal', hints: true, toggleHold: false, text: 1, live: true, guide: true, dof: 1, aimHelp: true, autoFire: true, autoFireAll: false, dragAim: false, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
if (!DIFFICULTY[prefs.difficulty]) prefs.difficulty = 'normal';
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };

// ---------------------------------------------------------------- state
let view, hud, input, sound, link;
let game = null, match = null, demo = null, bot = null, screen = 'loading', journalAll = false, tally = null;
let acc = 0, last = 0, runId = 0, endT = -1, result = null, chain = Promise.resolve(), giveCd = 0, netT = 0, pick = 0, holdT = 0;
const taught = new Set(), perf = { t: 0, n: 0, good: 0 };
const guide = { cool: 20 };

function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function loading(on, kicker, text, tip) {
  const l = $('loading');
  if (on) { $('loadkicker').textContent = kicker; $('loadtext').textContent = text; $('loadtip').textContent = tip || ''; $('loadbar').style.setProperty('--v', 0.15); l.hidden = false; l.classList.remove('done'); requestAnimationFrame(() => $('loadbar').style.setProperty('--v', 0.8)); }
  else { $('loadbar').style.setProperty('--v', 1); l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 460); }
}
// One world is built at a time.
function build(g, id) {
  const job = chain.then(() => (id === runId ? view.load(g) : false));
  chain = job.catch(() => {});
  return job;
}

const SCREENS = ['title', 'select', 'pausemenu', 'ending'];
function show(name) {
  screen = name; document.body.dataset.screen = name;
  for (const s of SCREENS) $(s).hidden = s !== (name === 'paused' ? 'pausemenu' : name);
  $('hud').hidden = !(name === 'play' || name === 'paused');
  if ($('hud').hidden) hud.clear();
  input.enabled = name === 'play'; input.clear(); game?.clearInput();
  syncInput();
  if (name !== 'play') sound.update(null, [], 0);
}
const focus = id => { if (!coarse) $(id)?.focus({ preventScroll: true }); };

function inputMode(g) {
  if (!g) return '';
  if (result && !$('result').hidden) return 'menu';
  if (g.done || g.phase === 'lost') return 'idle';
  if (g.game && g.phase !== 'play') return 'wait';
  return g.mode;
}
function pad(id, label, act, on) {
  const b = $(id); b.hidden = !label; if (!label) return;
  if (b.firstChild.textContent !== label) b.firstChild.textContent = label;
  if (b.dataset.act !== act) b.dataset.act = act;
  b.classList.toggle('lit', !!on);
}
function syncInput() {
  const t = input.device === 'touch', g = game, m = inputMode(g), G = g?.game;
  if (m !== input.mode) { input.mode = m; input.clear(); }
  if (m !== 'battle' || screen !== 'play') input.freeMouse();
  input.pilot = G?.kind === 'fleet' && G.mode === 'pilot'; input.trap = !!G?.M?.trap;
  document.body.classList.toggle('touch', t);
  const on = t && screen === 'play' && (['walk', 'fly', 'arena', 'battle'].includes(m) || (m === 'fleet' && input.pilot));
  $('touch').hidden = !on; $('touch').dataset.kind = m;
  if (!on) return;
  if (m === 'battle') {
    const go = !G.M.anchor;
    if (G.armed) { pad('t-act', 'Fire', 'fire'); pad('t-b', go ? 'Launch' : null, 'launch'); } else { pad('t-act', 'Launch', 'launch'); pad('t-b', null); }
    pad('t-c', G.kit.has('shield') ? 'Shield' : null, 'shield', G.shield); pad('t-d', G.kit.has('spin') ? 'Spin' : null, 'spin');
    pad('t-up', go ? '▲' : null, 'rise'); pad('t-dn', go ? '▼' : null, 'sink');
    return;
  }
  for (const id of ['t-b', 't-c', 't-d', 't-up', 't-dn']) pad(id, null);
  if (m === 'fleet') pad('t-act', input.trap ? 'Trap' : 'Boost', 'ab1');
  else pad('t-act', m === 'walk' ? null : m === 'fly' ? 'Boost' : 'Dash', 'act');
}

// ---------------------------------------------------------------- title and chapters
async function startDemo() {
  const id = runId;
  try {
    const g = new Game({ id: 'title', title: '', set: 'title', look: 'default', opt: { vision: true }, play: { who: 'ender', model: 'ender', at: 'a' }, steps: [], cast: [] });
    if (!await build(g, id) || id !== runId) return;
    demo = g; view.noMarks = true; view.fade = 1; view.peers = []; view.wisps = [];
    view.cine = v => {
      const V = v.camPos.constructor, wide = v.w > v.h, a = -0.3 + Math.sin(v.time * 0.05) * 0.25, r = wide ? 135 : 190;
      const pos = new V(Math.sin(a) * r, 30, Math.cos(a) * r);
      // keep the station clear of the menu
      const look = wide ? new V(-Math.cos(a) * 42, -2, Math.sin(a) * 42) : new V(0, -70, 0);
      return { pos, look, fov: wide ? 45 : 60, k: 1000 };
    };
  } catch (e) { console.warn(e); }
}
function leaveGame() { if (game) keep(true); runId++; link.leave(); match = null; sound.say(null); game = null; result = null; endT = -1; view.peers = []; view.wisps = []; input.freeMouse(); }

function toTitle() {
  leaveGame(); progress.menu(); refresh(); show('title'); sound.score('theme'); focus('play');
  if (!demo) startDemo();
}
function refresh() {
  const d = progress.data, n = countDone(d), s = SCENES[resumeAt(d)];
  $('playlabel').textContent = started(d) ? 'Continue' : 'Enlist';
  $('playsub').textContent = `${chapterName(s.ch)} · ${s.title}`;
  $('chapsub').textContent = `${CHAPTERS.length} chapters, ${SCENES.length} scenes`;
  $('record').textContent = started(d) ? describe(d) : '';
  $('m-live').setAttribute('aria-checked', String(prefs.live)); $('m-solo').setAttribute('aria-checked', String(!prefs.live));
  document.body.dataset.cleared = n;
  if (screen === 'select') buildSelect();
}
function openSelect(ci = SCENES[resumeAt(progress.data)].ci) {
  if (game) { leaveGame(); progress.menu(); refresh(); }
  pick = ci; show('select'); buildSelect(); sound.score('theme');
  $('chaplist').children[ci]?.scrollIntoView({ block: 'nearest', inline: 'center' });
  focus('back');
}
function buildSelect() {
  const d = progress.data, cl = $('chaplist'); cl.textContent = '';
  $('selcount').textContent = `${countDone(d)} / ${SCENES.length} scenes`;
  CHAPTERS.forEach((c, i) => {
    const li = el('li'), b = el('button'); b.dataset.ch = c.n; b.setAttribute('aria-current', String(i === pick));
    b.append(el('b', '', c.title), el('small', '', chapterName(c)), el('em', '', `${chapterDone(d, c)}/${c.scenes.length}`));
    b.onclick = () => { pick = i; sound.play('click'); buildSelect(); };
    li.append(b); cl.append(li);
  });
  const c = CHAPTERS[pick];
  $('chapkicker').textContent = chapterName(c); $('chaptitle').textContent = c.title; $('chapwho').textContent = c.sub;
  const sl = $('scenelist'); sl.textContent = '';
  for (const s of c.scenes) {
    const li = el('li', (isDone(d, s.i) ? 'done ' : '') + (s.i === d.at && started(d) ? 'here' : '')), b = el('button'); b.dataset.scene = s.id;
    b.append(el('b', '', s.title), el('small', '', ''), el('em', '', isDone(d, s.i) ? '✓' : '›'));
    b.onclick = () => { sound.play('click'); launch(s.i); };
    li.append(b); sl.append(li);
  }
  loadChapter(c.n).then(ch => {
    if (CHAPTERS[pick] !== c) return;
    ch.scenes.forEach((s, i) => { const k = [...new Set(s.steps.map(st => (st.k === 'game' ? KIND[st.engine] : st.k === 'explore' ? 'Explore' : null)).filter(Boolean))]; const e = sl.children[i]?.querySelector('small'); if (e) e.textContent = k.join(' · ') || 'Story'; });
  }).catch(() => {});
}

// ---------------------------------------------------------------- flow
const voiced = () => !QUICK && !prefs.muted && prefs.voice > 0;
// Progress is kept at every turn of the story, and to the line whenever play stops.
function keep(fine) {
  if (AUTO || !game || game.done || match) return;
  const m = game.bookmark, d = progress.data;
  if (!fine) m.line = d.at === game.scene.i && d.step === m.step ? d.line : 0;
  progress.checkpoint(bookmark(d, game.scene.i, m));
}
async function launch(i, from) {
  const s = SCENES[clamp(i, 0, SCENES.length - 1)], id = ++runId, chained = !!game;
  game = null; demo = null; result = null; endT = -1; sound.say(null);
  if (!chained || !tally || tally.ci !== s.ci) tally = { ci: s.ci, score: 0, spots: 0, secrets: 0, perfect: 0, gates: 0, quiz: 0, games: 0, frozen: 0, ships: 0 };
  loading(true, s.si === 0 ? chapterName(s.ch) : `${chapterName(s.ch)} · ${s.ch.title}`, s.si === 0 ? s.ch.title : s.title, s.si === 0 ? s.ch.sub : '');
  show('loading');
  let g;
  try {
    const voices = QUICK ? null : sound.voices.use(s.ch.n);
    const sc = await loadScene(s.i); if (id !== runId) return;
    g = new Game(sc, { lite: view.R.q.density < 0.7, difficulty: prefs.difficulty, quick: QUICK ? 4 : 1, auto: prefs.auto, voiceLen: l => (voiced() ? sound.voices.len(l) : 0) });
    if (QUICK) g.god = true;
    if (from) g.resume(from);
    if (!await build(g, id) || id !== runId) return;
    // Voices may arrive a little late; the story does not wait forever for them.
    if (voices) {
      const late = () => { if (id === runId && g.talk?.line) { g.talk.dur = g.lineTime(g.talk.line); if (g.talk.t < 1.5 && screen === 'play') { g.talk.t = 0; sound.say(g.talk.line); } } };
      const got = await Promise.race([voices, new Promise(r => setTimeout(() => r('late'), 5000))]);
      if (got === 'late') voices.then(late);
      if (id !== runId) return;
      if (g.talk?.line) g.talk.dur = g.lineTime(g.talk.line);
      if (g.game) { g.events.length = 0; g.game.end?.(); g.startGame(g.def); }
    }
  } catch (e) { console.warn(e); if (id === runId) fail('This scene failed to load. Check your connection and try again.'); return; }
  game = g; bot = AUTO ? new Bot(g, { talkS: QUICK ? 0.02 : 99 }) : null; acc = 0;
  if (AUTO && !QUICK) { g.auto = true; bot.talkS = 30; }
  view.cine = null; view.noMarks = false; view.fade = 1; view.autoYaw = null; view.wisps = []; guide.cool = 20;
  hud.reset(g); syncAuto();
  if (!AUTO) { progress.start(MODE); keep(true); }
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  show('play'); loading(false);
  holdT = 0;
  if (!g.game) { hud.banner(s.si === 0 ? chapterName(s.ch) : s.ch.title, s.si === 0 ? s.ch.title : s.title, s.si === 0 ? s.title : '', QUICK ? 0.4 : 2.4); if (g.talk) holdT = QUICK ? 1.5 : s.si === 0 && !g.resumed ? 2 : 1.2; }
  if (voiced()) { if (g.resumed) { sound.warm([g.line].filter(Boolean)); warmNext(g); } else sound.warm(linesOf(g.scene).slice(0, 3)); }
  sound.score(g.st.music);
  if (prefs.live) link.attach(g, s.i); else link.leave();
  netLabel(true);
  last = performance.now();
  const nx = SCENES[s.i + 1];
  if (nx && !QUICK) setTimeout(() => {
    if (id !== runId) return;
    loadScene(nx.i).then(sc => view.preload(new Game(sc))).catch(() => {});
    if (nx.ci !== s.ci) sound.voices.load(nx.ch.n);
  }, 8000);
}

// ---------------------------------------------------------------- matches
async function startMatch(kind) {
  if (game) leaveGame();
  const id = ++runId, M = MATCHES[kind];
  game = null; demo = null; result = null; endT = -1; sound.say(null);
  loading(true, M.kicker, M.title, M.tip); show('loading');
  const m = makeMatch(kind, { round: g => { if (match === m) nextRound(g); } }, { quick: QUICK ? 4 : 1 });
  const g = m.g;
  try { if (!await build(g, id) || id !== runId) return; } catch (e) { console.warn(e); if (id === runId) fail('This match failed to load. Check your connection and try again.'); return; }
  match = m; view.cine = null; view.noMarks = false; view.fade = 1; view.autoYaw = null; view.wisps = []; view.peers = []; view.zoom = 1;
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  show('play'); loading(false); holdT = 0;
  nextRound(g);
  sound.score(g.st.music);
  if (prefs.live) link.attach(g, 0, m); else link.leave();
  netLabel(true); last = performance.now();
}
function nextRound(g) {
  if (view.g !== g) view.adopt(g);
  game = g; link.game = g; result = null; endT = -1; acc = 0;
  bot = AUTO ? new Bot(g, { talkS: 0.02 }) : null;
  hud.reset(g);
  if (!AUTO) progress.start(MODES[match.kind]);
  if (match.live && match.kind === 'skirmish') hud.feed(`You fight for ${g.game.me.side ? 'Griffin' : 'Dragon'} Army`);
  if (match.live && match.kind === 'jeesh') hud.feed(`You command ${g.game.squads[match.q].L.name}'s squadron`);
  syncInput();
}
function endMatch() {
  const G = match.G, r = G.result || { a: 0, b: 0, won: false };
  result = { match: true, won: r.won, r, score: game.score };
  if (!AUTO) progress.finish(game.score > 0 ? game.score : null);
  endT = 0; syncInput();
}
function showMatch() {
  const r = result, sk = match.kind === 'skirmish', R = r.r;
  $('result').classList.toggle('lost', !r.won && !R.draw); $('result').classList.add('match');
  $('result').dataset.won = r.won ? '1' : '0'; $('result').dataset.score = r.score;
  $('rkicker').textContent = MATCHES[match.kind].title;
  $('rtitle').textContent = sk ? (R.draw ? 'A draw' : r.won ? 'Victory' : 'Defeat') : r.won ? 'The line held' : 'The fleet is lost';
  const rows = sk ? [['Score', `${R.a} – ${R.b}`], ['Frozen by you', R.kills || 0]] : [['Waves held', `${R.a} of ${NET.waves}`], ['Ships destroyed', R.kills || 0]];
  $('rstats').replaceChildren(...rows.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]));
  $('rnext').textContent = match.live ? 'The next round begins shortly.' : '';
  $('rgo').textContent = 'Play again'; $('rgo').hidden = match.live; $('ralt').hidden = true; $('rquit').textContent = 'Main menu';
  $('rscore').textContent = '0'; r.t = 0;
  hud.vis('result', true); hud.cls('hud', 'over', true); hud.clear();
  syncInput(); focus(match.live ? 'rquit' : 'rgo');
}
const running = () => !!match?.live && link.peers.size > 0;

function pause() {
  if (screen !== 'play' || !game) return;
  const others = match ? [] : [...link.peers.values()].filter(p => p.scene !== game.scene.i && SCENES[p.scene]);
  keep(true); input.freeMouse();
  if (!match) { link.leave(); sound.pause(); }
  $('pausekicker').textContent = `${chapterName(game.scene.ch)} · ${game.scene.title}`;
  $('pausenote').textContent = match && running() ? 'The match goes on while this menu is open.' : game.game ? game.def.tip || game.goal : game.goal;
  $('qvoice').value = prefs.voice;
  const f = $('follow'); f.textContent = '';
  for (const p of others.slice(0, 3)) { const b = el('button', '', `Join ${p.name}: ${SCENES[p.scene].title}`); b.onclick = () => launch(p.scene); f.append(b); }
  $('skipscene').disabled = !!result?.won;
  $('skipgame').hidden = !!match || !game.game || game.phase === 'outro';
  for (const id of ['skipscene', 'tochapters', 'journal2']) $(id).hidden = !!match;
  $('restart').hidden = !!match?.live;
  show('paused'); focus('resume');
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0; sound.resume();
  if (prefs.live) { if (match) link.attach(game, 0, match); else link.attach(game, game.scene.i); }
  if (result) focus('rgo');
}
function skip() { const i = game.scene.i; if (i + 1 < SCENES.length) launch(i + 1); else ending(); }
function skipGame() { if (!game?.game) return; result = null; endT = -1; hud.vis('result', false); hud.cls('hud', 'over', false); game.skipGame(); syncInput(); }

function finish() {
  const g = game, s = g.scene, d = progress.data;
  result = { won: true, best: g.score > d.best && d.best > 0 };
  if (!AUTO) progress.finish(prefs.difficulty !== 'story' && !g.resumed && g.score > 0 ? g.score : null, record(d, s.i, g.score, g.stats));
  link.cleared();
  tally.score += g.score; for (const k in g.stats) tally[k] += g.stats[k];
  result.score = tally.score; endT = 0;
  syncInput();
}
function showResult() {
  if (result.match) { showMatch(); return; }
  const g = game, s = g.scene, r = result, nx = SCENES[s.i + 1];
  $('result').classList.toggle('lost', !r.won); $('result').classList.remove('match'); $('rgo').hidden = false; $('rquit').textContent = 'Chapters';
  $('result').dataset.won = r.won ? '1' : '0'; $('result').dataset.score = r.score;
  $('rkicker').textContent = r.won ? `${chapterName(s.ch)} complete` : g.def.title;
  $('rtitle').textContent = r.won ? s.ch.title : r.why;
  const rows = r.won ? [['Soldiers frozen', tally.frozen], ['Ships destroyed', tally.ships], ['Challenges met', tally.games], ['Places explored', tally.spots], ['Discoveries', tally.secrets], ['Rings flown', tally.gates], ['Decisions made', tally.quiz], ['Perfect moments', tally.perfect]].filter(x => x[1]) : [];
  $('rstats').replaceChildren(...rows.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]));
  $('rnext').textContent = r.won ? (nx ? `Next: ${nx.ch.title}` : 'The long search begins.') : 'Each try is a little gentler. You can also pass this by.';
  $('rgo').textContent = r.won ? 'Continue' : 'Try again';
  $('ralt').hidden = r.won;
  $('rscore').textContent = '0'; r.t = 0;
  hud.vis('result', true); hud.cls('hud', 'over', true); hud.clear();
  syncInput(); focus('rgo');
}
function onward() {
  if (!result || !game) return;
  if (match) { if (!match.live) startMatch(match.kind); return; }
  const i = game.scene.i;
  if (!result.won) { result = null; endT = -1; hud.vis('result', false); hud.cls('hud', 'over', false); game.retry(); syncInput(); }
  else if (i + 1 < SCENES.length) launch(i + 1); else ending();
}
function ending() {
  leaveGame(); progress.menu(); refresh();
  const d = progress.data;
  $('estats').replaceChildren(...[['Scenes completed', `${countDone(d)} / ${SCENES.length}`], ['Total score', fmt(d.total)], ['Best scene', fmt(d.best)], ['Discoveries', fmt(d.secrets)], ['Commendations', fmt(d.stars)]].flatMap(([k, v]) => [el('dt', '', k), el('dd', '', v)]));
  show('ending'); sound.score('queen'); focus('ehome'); startDemo();
}

// ---------------------------------------------------------------- multiplayer
function give() {
  if (!game || screen !== 'play' || match) return;
  const sh = link.world?.drill;
  if (sh?.live && !sh.by.includes(link.seat) && link.n.o !== sh.n) { if (link.answer()) { hud.feed('You answer the call'); sound.play('courage'); } return; }
  if (!link.live || !link.peers.size) return;
  if (giveCd > 0) { sound.play('deny'); return; }
  if (link.give()) { giveCd = T.courageCooldownS; game.add(T.scoreCourage); hud.feed('Rally sent'); sound.play('courage', 0.6); }
}
function netLabel(force) {
  if (!game) return;
  const s = link.status, n = link.peers.size;
  hud.text('net', !prefs.live ? 'Solo' : s === 'live' ? `Live · ${n + 1}` : s === 'off' ? 'Offline' : s === 'retrying' ? 'Reconnecting' : 'Connecting');
  hud.cls('net', 'live', s === 'live');
  hud.data('peers', n);
  const w = link.world, on = s === 'live' && n > 0 && !!w;
  hud.vis('party', on); hud.cls('party', 'match', !!match); view.peers = on && !match ? link.here : [];
  if (!on) return;
  if (match) {
    const sk = match.kind === 'skirmish', mine = w.seats.find(p => p.seatId === link.seat);
    hud.text('partylabel', sk ? 'Skirmish' : 'Commanders');
    const rows = w.seats.filter(p => p.on).map(p => [p.seatId === link.seat ? 'You' : link.peers.get(p.seatId)?.name || 'Cadet', sk ? `${p.side ? 'Griffin' : 'Dragon'} · ${p.kills}` : match.G.squads[p.q].L.name, sk ? (p.side === mine?.side ? '#60c8ff' : '#ff6a5a') : '#' + match.G.squads[p.q].L.color.toString(16)]);
    const key = JSON.stringify(rows);
    if (force || key !== netLabel.key) { netLabel.key = key; $('roster').replaceChildren(...rows.map(([a, b, c]) => { const li = el('li', 'here'); li.style.setProperty('--c', c); li.append(el('span', '', a), el('span', '', b)); return li; })); }
    hud.vis('give', false);
    return;
  }
  hud.bar('lightbar', w.light / NET.goal); hud.cls('party', 'glow', w.until > 0);
  hud.text('partylabel', w.wins ? `Readiness · ${w.wins}` : 'Readiness');
  const key = [...link.peers.values()].map(p => p.id + ':' + p.scene + ':' + Math.round(p.g * 10)).join();
  if (force || key !== netLabel.key) {
    netLabel.key = key;
    $('roster').replaceChildren(...[...link.peers.values()].slice(0, 6).map(p => { const li = el('li', p.scene === game.scene.i ? 'here' : ''); li.style.setProperty('--c', '#' + peerColor(p.id).toString(16).padStart(6, '0')); li.append(el('span', '', p.name), el('span', '', p.scene === game.scene.i ? `here · ${Math.round(p.g * 100)}%` : SCENES[p.scene]?.title || '')); return li; }));
  }
  const sh = w.drill, answered = sh.live && (sh.by.includes(link.seat) || link.n.o === sh.n);
  hud.vis('give', true); hud.cls('give', 'omen', sh.live && !answered);
  const k = input.device === 'keys' ? ` (${keyName(prefs.keys.give[0])})` : '';
  hud.text('give', sh.live ? (answered ? `Answered ${sh.by.length}/${sh.need}` : `Answer the call${k}`) : giveCd > 0 ? `Rally in ${Math.ceil(giveCd)}` : `Rally others${k}`);
  $('give').disabled = sh.live ? answered : giveCd > 0;
}
const net = {
  status: () => netLabel(true),
  join: p => hud.feed(`${p.name} has joined`),
  part: p => hud.feed(`${p.name} has left`),
  move: p => { if (game && !match && p.scene === game.scene.i) hud.feed(`${p.name} is in this scene`); },
  gift: p => { if (!game) return; game.encourage(); hud.feed(`${p?.name || 'A cadet'} rallies you`); },
  sky: () => { if (!game) return; game.encourage(1.5); game.add(150, 'Full readiness'); hud.banner('Battle School', 'Full readiness', 'Every cadet takes heart', 2.6); },
  shadow: o => { hud.banner('Battle School', 'Surprise drill', `${o.need} must answer the call`, 2.6); sound.play('alarm', 0.5); },
  shadowEnd: held => { if (!game) return; if (held) { game.encourage(); game.add(150, 'Drill passed'); } else hud.feed('The drill is over'); },
  event: (k, p) => { if (game && p.scene === game.scene.i) game.aid(); },
};

// Alone, a second wind comes when things go badly.
function stepGuide(g, dt) {
  const G = g.game; guide.cool -= dt;
  if (!prefs.guide || match || link.peers.size || !G || g.phase !== 'play' || guide.cool > 0) return;
  const low = (G.lives !== undefined && G.lives <= 1) || (G.grip !== undefined && G.grip < 0.35) || G.idle > 20 || (G.kind === 'fleet' && G.mode === 'command' && G.strength < G.fleet0 * 0.35);
  if (low) { guide.cool = 25; g.encourage(0.8); hud.feed('Second wind'); }
}

function teach(g) {
  if (AUTO) return;
  const G = g.game, k = g.mode + (G?.kind === 'battle' ? `${G.armed}${[...G.kit]}` : G?.kind === 'fleet' ? G.mode + (G.M.trap ? 't' : '') : '');
  hud.hint(hintFor(g, input.device, prefs.keys, prefs), taught.has(k) ? 5 : G?.kind === 'battle' || G?.kind === 'fleet' ? 12 : 9); taught.add(k);
}
function warmNext(g) {
  if (!voiced()) return;
  const f = g.talk?.stack[g.talk.stack.length - 1];
  if (f) sound.warm(f.body.slice(f.i, f.i + 8).filter(b => b.t).slice(0, 2));
  if (g.game) sound.warm([g.def.cues[g.cueI], g.cueQ[0], g.def.asks[g.game.k + 1], g.def.asks[0]].filter(Boolean));
  const nx = g.scene.steps[g.si + 1];
  if (nx && (!f || f.i > f.body.length - 4)) sound.warm((nx.body || nx.barks || nx.cues || []).filter(b => b.t).slice(0, 1));
}
function onEvents(g, evs) {
  for (const e of evs) {
    view.handle(g, e); hud.handle(g, e);
    switch (e.type) {
      case 'visited': link.deed(1); break;
      case 'gate': case 'ring': case 'pick': case 'right': case 'folded': case 'captured': link.deed(1); link.emit(EV.aid); break;
      case 'note': case 'steady': if (e.perfect && e.streak % 4 === 0) { link.deed(1); link.emit(EV.aid); } break;
      case 'froze': if (e.mine) { link.deed(1); link.emit(EV.aid); input.rumble(0.35, 70); } break;
      case 'field': link.deed(2); link.emit(EV.aid); input.rumble(0.6, 200); break;
      case 'planetburst': input.rumble(1, 600); break;
      case 'struck': input.rumble(0.25, 50); break;
      case 'launch': input.rumble(0.2, 60); break;
      case 'won': if (match) endMatch(); else link.deed(3); break;
      case 'hurt': input.rumble(0.7, 130); break;
      case 'shove': input.rumble(0.4, 80); break;
      case 'explore': if (!e.again) teach(g); keep(false); break;
      case 'go': teach(g); warmNext(g); break;
      case 'ask': case 'cue': case 'gameStart': warmNext(g); break;
      case 'step': keep(false); break;
      case 'line': warmNext(g); if (g.t - (g.keptT || 0) > 20) { g.keptT = g.t; keep(true); } break;
      case 'done': finish(); break;
      case 'lost': if (!AUTO) { result = { won: false, score: 0, why: e.why }; endT = 0; } break;
    }
  }
  if (evs.length) syncInput();
}

// ---------------------------------------------------------------- loop
function adapt(raw) {
  if (prefs.quality !== 'auto' || params.has('q')) return;
  perf.t += raw; perf.n++; if (perf.t < 3) return;
  const fps = perf.n / perf.t, R = view.R; perf.t = perf.n = 0;
  let d = R.dyn;
  if (fps < 38 && d > 0.6) { d = Math.max(0.6, d - 0.1); perf.good = 0; }
  else if (fps > 56 && d < 1 && ++perf.good > 3) { d = Math.min(1, d + 0.05); perf.good = 0; }
  if (d !== R.dyn) { R.dyn = d; R.resize(view.w, view.h, devicePixelRatio || 1); }
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.2);
  input.pollPad(dt);
  if (demo && (screen === 'title' || screen === 'ending' || screen === 'select')) {
    demo.events.length = 0;
    view.fade = Math.max(0, view.fade - dt * 0.8); view.render(demo, dt); adapt(raw);
    return;
  }
  if (!game || (screen !== 'play' && !(screen === 'paused' && running()))) return;
  const g = game, h = 1 / T.stepHz, G = g.game;
  input.steady = G?.kind === 'battle' && !!G.lock && prefs.aimHelp;
  const [lx, ly] = input.takeLook(dt); if (!g.talk) view.look(lx, ly);
  if (input.zoom) { view.zoom = clamp(view.zoom + input.zoom, 0.6, 1.6); input.zoom = 0; }
  if (holdT > 0) { holdT -= dt; if (holdT <= 0) hud.bannerT = Math.min(hud.bannerT, 0.3); }
  else {
    const speed = QUICK ? 4 : 1, live = !!match?.live;
    // keep step with the recorded voice and with other players on slow frames
    acc += (QUICK ? Math.min(raw, 0.25) : g.talk || live ? Math.min(raw, 1) : dt * view.timeScale) * speed;
    let n = 0; const maxN = (g.talk || live) && !QUICK ? 60 : T.maxCatchUpSteps * speed * (QUICK ? 3 : 1);
    while (acc >= h - 1e-6 && n++ < maxN) {
      let inp = NO_INPUT;
      if (bot) { if (g.talk?.ask && g.talk.t > 1) g.choose(0); inp = bot.think(h); if (g.explore && g.p.speed > 1) view.autoYaw = g.p.yaw; }
      else if (g.phase === 'outro') { if (input.read(0).actP) g.skipCue(); }
      else if (!g.talk && !result && screen === 'play') {
        inp = input.read(view.yaw);
        if (G?.kind === 'battle' && view.sub?.G === G) inp.eye = view.sub.eye;
        if (G?.kind === 'fleet' && view.sub?.G === G) [inp.mx, inp.mz] = view.sub.steer(inp.mx, inp.mz);
      }
      g.step(h, inp); acc -= h;
    }
    if (n >= maxN) acc = 0;
  }
  giveCd = Math.max(0, giveCd - dt);
  link.update(dt); netT -= dt; if (netT <= 0) { netT = 0.25; netLabel(); }
  stepGuide(g, dt);
  const evs = holdT > 0 ? [] : g.events.splice(0);
  onEvents(g, evs); sound.update(g, evs, dt);
  const m = sound.voices.mouth();
  view.mouth = m !== null ? m : voiced() && sound.c && g.line && sound.voices.has(g.line) ? 0 : null;
  if (result) {
    endT += dt;
    const nx = SCENES[g.scene.i + 1], flow = !match && result.won && nx && nx.ci === g.scene.ci;
    if (match && result.shown && !match.live && $('rgo').hidden) { $('rgo').hidden = false; $('rnext').textContent = ''; }
    if (flow) { view.fade = Math.min(1, view.fade + dt * (QUICK ? 6 : 1.8)); if (endT > (QUICK ? 0.2 : 0.7)) { launch(nx.i); return; } }
    else {
      if (endT > (QUICK ? 0.3 : match ? 1.5 : result.won ? 0.8 : T.retryS) && $('result').hidden) { showResult(); result.shown = true; }
      if (!$('result').hidden) { result.t += dt; const k = Math.min(1, result.t); $('rscore').textContent = fmt(result.score * (1 - (1 - k) ** 3)); }
    }
  }
  if (!(result?.won && !match && SCENES[g.scene.i + 1]?.ci === g.scene.ci)) view.fade = Math.max(0, view.fade - dt * 1.6);
  view.render(g, match?.live || QUICK ? dt : dt * view.timeScale);
  hud.update(g, dt, input.device);
  adapt(raw);
}

// ---------------------------------------------------------------- journal
let reading = null;
function entry(l, n) {
  const e = el('div', 'entry' + (l.w === 'n' ? ' narr' : '')), d = el('div');
  if (TINT[l.w]) e.style.setProperty('--c', TINT[l.w]);
  if (nameOf(l.w)) d.append(el('b', '', nameOf(l.w)));
  d.append(subtitle(l)); e.append(d);
  const b = el('button', '', '▶'); b.setAttribute('aria-label', 'Listen');
  b.onclick = async () => {
    reading?.classList.remove('on');
    if (reading === b) { reading = null; sound.say(null); return; }
    reading = b; b.classList.add('on');
    if (await sound.voices.use(n) && reading === b) { const keep = sound.voices.held; sound.say(l); sound.voices.held = keep; }
  };
  e.append(b); return e;
}
function openJournal() {
  const sel = $('jchap');
  if (!sel.children.length) CHAPTERS.forEach((c, i) => { const o = el('option', '', `${c.n}. ${c.title}`); o.value = i; sel.append(o); });
  sel.value = game && !match ? game.scene.ci : screen === 'select' ? pick : SCENES[resumeAt(progress.data)].ci;
  $('dlg-journal').showModal(); fillJournal(true);
}
async function fillJournal(jump) {
  const c = CHAPTERS[+$('jchap').value], body = $('jbody'), d = progress.data;
  body.replaceChildren(el('p', 'note', 'Turning the pages…'));
  let ch; try { ch = await loadChapter(c.n); } catch { body.replaceChildren(el('p', 'note', 'This chapter could not be loaded.')); return; }
  if (CHAPTERS[+$('jchap').value] !== c) return;
  body.textContent = '';
  c.scenes.forEach((s, i) => {
    const h = el('h3', '', s.title); h.id = 'j-' + s.id; body.append(h);
    const lines = isDone(d, s.i) || journalAll ? linesOf(ch.scenes[i]) : game?.scene.i === s.i ? [...new Set(game.heard)] : [];
    if (lines.length) body.append(...lines.map(l => entry(l, c.n))); else body.append(el('p', 'note', 'Not yet played.'));
  });
  if (!journalAll) { const b = el('button', '', 'Reveal every page'); b.style.marginTop = '16px'; b.onclick = () => { journalAll = true; fillJournal(); }; body.append(b); }
  const cur = jump && game && !match && $('j-' + game.scene.id); body.scrollTop = cur ? cur.offsetTop - body.offsetTop - 8 : 0;
}
function closeJournal() {
  if (reading) { reading = null; const keep = sound.voices.held; sound.say(null); sound.voices.held = keep; }
  if (game && !QUICK && !match) sound.voices.use(game.scene.ch.n);
}

// ---------------------------------------------------------------- settings and help
function syncAuto() { $('autobtn').setAttribute('aria-pressed', String(prefs.auto)); if (game && !AUTO) game.auto = prefs.auto; }
function applyPrefs() {
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, dof: prefs.dof });
  document.documentElement.style.setProperty('--ts', prefs.text);
  sound.apply(); syncAuto();
  if (game && !QUICK && !match && prefs.voice > 0 && !sound.voices.cur) sound.voices.use(game.scene.ch.n);
  const q = wantQuality() || view.R.auto;
  if (q !== view.R.level) { view.setQuality(q); $('scene').dataset.quality = q; }
}
const wantQuality = () => (LEVELS.includes(params.get('q')) && params.get('q') !== 'auto' ? params.get('q') : prefs.quality === 'auto' ? undefined : prefs.quality);
const setPref = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
function buildOpts() {
  const o = $('opts'); o.textContent = '';
  const row = (label, c) => { const r = el('label', 'opt'); r.append(el('span', '', label), c); o.append(r); return c; };
  const range = (k, label, min = 0, max = 1, step = 0.05) => { const i = row(label, el('input')); Object.assign(i, { type: 'range', min, max, step, value: prefs[k], id: 'o-' + k }); i.oninput = () => setPref(k, +i.value); };
  const toggle = (k, label) => { const b = row(label, el('button', '', prefs[k] ? 'On' : 'Off')); b.id = 'o-' + k; b.setAttribute('aria-pressed', String(prefs[k])); b.onclick = () => { setPref(k, !prefs[k]); b.textContent = prefs[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', String(prefs[k])); }; };
  const choice = (k, label, list) => { const s = row(label, el('select')); s.id = 'o-' + k; for (const [v, t] of list) { const op = el('option', '', t); op.value = v; s.append(op); } s.value = prefs[k]; s.onchange = () => setPref(k, s.value); };
  o.append(el('h3', '', 'Sound and story'));
  range('voice', 'Voice volume'); range('music', 'Music'); range('sfx', 'Effects'); toggle('muted', 'Mute everything');
  toggle('subs', 'Subtitles'); toggle('captions', 'Captions for sounds'); toggle('auto', 'Advance the story automatically'); range('text', 'Text size', 0.85, 1.3);
  o.append(el('h3', '', 'Play'));
  choice('difficulty', 'Difficulty (from the next scene)', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]));
  toggle('hints', 'Show hints'); toggle('guide', 'Second wind when alone'); toggle('toggleHold', 'Press once instead of holding');
  toggle('aimHelp', 'Aim help on touch, gamepad and arrow keys'); toggle('autoFire', 'Fire automatically on touch'); toggle('autoFireAll', 'Fire automatically on every device');
  if (!coarse) toggle('dragAim', 'Drag to aim instead of capturing the mouse');
  o.append(el('h3', '', 'Picture and comfort'));
  choice('quality', 'Graphics quality', LEVELS.map(l => [l, l === 'auto' ? `Automatic (${view.R.auto})` : l[0].toUpperCase() + l.slice(1)]));
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion'); range('dof', 'Depth of field'); toggle('rumble', 'Vibration');
  range('sens', 'Look sensitivity', 0.3, 2.5, 0.1); toggle('invert', 'Invert look'); toggle('invertFly', 'Invert flight');
  if (!coarse) {
    o.append(el('h3', '', 'Keys'));
    for (const [a, label, ctx] of ACTIONS) {
      if (a === 'fire') o.append(el('h3', '', 'Battle Room keys')); if (a === 'ab1') o.append(el('h3', '', 'Fleet keys'));
      const b = row(label, el('button', '', prefs.keys[a].map(keyName).join(' / ')));
      b.onclick = () => { b.textContent = 'Press a key'; input.capture = code => { if (code !== 'Escape' || a === 'pause') { for (const k in prefs.keys) if (k !== a && contextOf(k) === (ctx || '') && prefs.keys[k].length > 1) prefs.keys[k] = prefs.keys[k].filter(c => c !== code); prefs.keys[a] = [code]; savePrefs(); } buildOpts(); }; };
    }
    const r = row('Restore default keys', el('button', '', 'Reset')); r.onclick = () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOpts(); };
  }
}
function buildHelp() {
  const k = a => prefs.keys[a].map(keyName).join(' / '), one = a => keyName(prefs.keys[a][0]);
  const rows = [['', 'Keyboard and mouse', 'Touch', 'Gamepad'], ['Move, steer', ['up', 'left', 'down', 'right'].map(one).join(' '), 'Left thumb', 'Left stick'], ['Look, aim', `Mouse, ${k('lookL')} ${k('lookR')}, arrows in battle`, 'Drag right side', 'Right stick'],
    ['Act, hold, tap, dash', `${k('act')} / click`, 'Tap or hold', 'A / RT'], ['Choose', '1 2 3 / click', 'Tap', 'D-pad, A'],
    ['Fire beam', `Hold click / ${k('fire')}`, 'Aim or hold Fire', 'RT'], ['Launch', k('launch'), 'Launch', 'A'], ['Rise, sink', `${one('rise')} ${one('sink')}`, '▲ ▼', 'RB LB'],
    ['Shield stance', `${k('shield')} / right click`, 'Shield', 'X'], ['Spin', k('spin'), 'Spin', 'B'], ['Brake', k('brake'), '—', 'LT'], ['Toon orders', '1 2 3 4', 'Tap an order', 'D-pad'],
    ['Command the fleet', 'Click, or drag from a squadron', 'Tap or drag', 'Left stick, A'], ['Pick a squadron', `1–4, 0 for all, ${one('cycle')} next`, 'Tap a name', 'LB'],
    ['Fleet commands', ['ab1', 'ab2', 'ab3', 'ab4'].map(one).join(' '), 'Tap a command', 'X Y RB LT'],
    ['Undo a route', k('alt'), 'Undo', 'B'], ['Route hint', k('help'), 'Hint', 'Y'],
    ['Run', k('sprint'), 'Push stick far', 'X / LT'], ['Rally others', k('give'), 'Rally others', 'Y'], ['Skip dialogue', k('skip'), 'Skip', 'Y'], ['Journal', k('journal'), 'Book icon', 'Back'], ['Pause', k('pause'), 'Pause icon', 'Start']];
  $('helptable').replaceChildren(...rows.map((r, i) => { const tr = el('tr'); tr.append(...r.map(c => el(i ? 'td' : 'th', '', c))); return tr; }));
}

// ---------------------------------------------------------------- wiring
function next() {
  if (!game || screen !== 'play') return;
  if (holdT > 0) { holdT = 0; hud.bannerT = 0.01; return; }
  if (game.phase === 'outro') game.skipCue();
  if (game.talk && game.talk.t > T.skipGuardS) game.advance();
}
function buttons() {
  const root = screen === 'play' ? (input.mode === 'menu' ? $('result') : input.mode === 'quiz' ? $('answers') : $('choices')) : $(screen === 'paused' ? 'pausemenu' : screen);
  return root ? [...root.querySelectorAll('button')].filter(b => !b.disabled && b.getClientRects().length) : [];
}
function moveFocus(d) { const bs = buttons(); if (!bs.length) return; const at = bs.indexOf(document.activeElement); bs[at < 0 ? (d > 0 ? 0 : bs.length - 1) : (at + d + bs.length) % bs.length].focus(); }
function menu(a, i) {
  if (document.querySelector('dialog[open]')) return;
  if (a === 'back') { if (screen === 'paused') resume(); else if (screen === 'select') toTitle(); return; }
  if (a === 'pad') {
    if (i === 12 || i === 14) moveFocus(-1); else if (i === 13 || i === 15) moveFocus(1);
    else if (i === 0) { const bs = buttons(); (bs.includes(document.activeElement) ? document.activeElement : bs[0])?.click(); } else if (i === 1 || i === 9) menu('back');
    return;
  }
  if (screen !== 'play' || !game) return;
  const choosing = input.mode === 'quiz' || !!game.talk?.ask;
  if (a === 'pause') pause();
  else if (a === 'journal') { if (!match) { pause(); openJournal(); } }
  else if (a === 'give') give();
  else if (a === 'focus') moveFocus(i);
  else if (a === 'next') {
    if (input.mode === 'menu') { (document.activeElement?.closest?.('#result') ? document.activeElement : $('rgo')).click(); return; }
    if (choosing) { const bs = buttons(); if (bs.includes(document.activeElement)) document.activeElement.click(); else bs[0]?.focus(); return; }
    next();
  } else if (a === 'skip') { if (game.talk) { holdT = 0; game.skipTalk(); } else game.skipCue(); }
  else if (a === 'pick' && choosing && hud.order[i] !== undefined) { if (game.talk) game.choose(hud.order[i]); else input.pick = hud.order[i]; }
}

function bindUi() {
  const on = (id, f) => { $(id).onclick = e => { sound.play('click'); f(e); }; };
  on('play', () => launch(resumeAt(progress.data), progress.data));
  on('chapters', () => openSelect());
  on('skirmish', () => startMatch('skirmish')); on('jeesh', () => startMatch('jeesh'));
  on('back', toTitle);
  on('m-live', () => { prefs.live = true; savePrefs(); refresh(); });
  on('m-solo', () => { prefs.live = false; savePrefs(); refresh(); });
  for (const s of ['', '2']) { on('settings' + s, () => { buildOpts(); $('dlg-settings').showModal(); }); on('help' + s, () => { buildHelp(); $('dlg-help').showModal(); }); on('journal' + s, openJournal); }
  on('journalbtn', () => menu('journal')); on('ejournal', openJournal); on('ehome', toTitle);
  $('jchap').onchange = () => fillJournal();
  $('dlg-journal').addEventListener('close', closeJournal);
  $('qvoice').oninput = e => setPref('voice', +e.target.value);
  for (const d of document.querySelectorAll('dialog')) { d.querySelector('[data-close]').onclick = () => d.close(); d.addEventListener('close', () => { input.capture = null; }); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  on('pause', pause); on('resume', resume); on('restart', () => (match ? startMatch(match.kind) : launch(game.scene.i))); on('skipscene', skip); on('skipgame', () => { resume(); skipGame(); });
  on('quit', toTitle); on('tochapters', () => openSelect(game.scene.ci));
  on('rgo', onward); on('ralt', skipGame); on('rquit', () => (match ? toTitle() : openSelect(game.scene.ci)));
  $('give').onclick = () => { give(); $('give').blur(); netLabel(); };
  $('next').onclick = e => { e.stopPropagation(); next(); };
  $('skiptalk').onclick = e => { e.stopPropagation(); menu('skip'); };
  $('autobtn').onclick = e => { e.stopPropagation(); setPref('auto', !prefs.auto); };
  $('talk').onclick = e => { if (!e.target.closest('button')) next(); };
  $('prompt').onclick = () => { if (game?.near && screen === 'play') game.visit(game.near); };
  $('undo').onclick = e => { input.tap('alt'); e.currentTarget.blur(); };
  $('foldhelp').onclick = e => { input.tap('help'); e.currentTarget.blur(); };
  hud.onPick = i => { if (screen === 'play') game?.choose(i); };
  hud.onAnswer = i => { if (screen === 'play') { input.pick = i; document.activeElement?.blur?.(); } };
  hud.onTile = (k, back) => { if (screen === 'play') { input.tile = k; input.back = back; document.activeElement?.blur?.(); } };
  hud.onOrder = i => { if (screen === 'play') input.order = i; };
  hud.onCmd = c => { if (screen === 'play') input.cmd(c); };
  input.pickAt = (x, y) => view.pick(x, y);
  input.squadAt = p => { const G = game?.game; if (G?.mode !== 'command' || G.arming) return -1; let best = -1, bd = T.flPickM + 2; for (const q of G.alive) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd && G.mineQ(q) && !q.down) { bd = d; best = q.i; } } return best; };
  hud.voiced = l => voiced() && !!sound.c && sound.voices.has(l);
  input.onMenu = menu; input.onDevice = () => syncInput();
  const suspend = () => { input.clear(); if (!AUTO) pause(); link.leave(); };
  addEventListener('pagehide', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else { last = performance.now(); if (AUTO && game && prefs.live && screen === 'play') link.attach(game, game.scene.i, match); } });
}
function resize() {
  const w = $('game').clientWidth || innerWidth, h = $('game').clientHeight || innerHeight;
  view.resize(w, h, devicePixelRatio || 1); hud.resize(w, h);
}

async function boot() {
  $('loadbar').style.setProperty('--v', 0.4);
  try {
    const V = await import('./view.js');
    try { view = new V.View($('scene'), wantQuality() || (TRAILER ? 'high' : undefined)); }
    catch (e) { console.warn(e); return fail("Ender's Game needs WebGL 2. Try a current browser with hardware acceleration turned on."); }
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  $('scene').dataset.quality = view.R.level;
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics context was lost. Reload to continue; your progress is saved.'); });
  hud = new Hud(view, prefs); input = new Input($('scene'), prefs); input.bindTouch($('touch')); input.bindHold($('stage'));
  sound = new Sound(prefs); link = new Link(net);
  applyPrefs(); resize(); addEventListener('resize', resize);
  // iOS settles the viewport a moment after turning
  addEventListener('orientationchange', () => setTimeout(resize, 300)); window.visualViewport?.addEventListener('resize', () => { if ($('game').clientWidth !== view.w || $('game').clientHeight !== view.h) resize(); });
  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer';
    await installTrailer({ view, hud });
    return;
  }
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('enders-game', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  const direct = sceneById(params.get('scene') || '');
  const duel = params.get('match');
  if (direct) launch(direct.i, params.has('step') ? { step: +params.get('step') || 0 } : undefined); else if (Object.hasOwn(MATCHES, duel || '')) startMatch(duel); else { toTitle(); loading(false); }
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Best scene score', [MODES.skirmish]: 'Best skirmish', [MODES.jeesh]: 'Best fleet command' }, describe, apply: refresh, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.EG = { get game() { return game; }, get match() { return match; }, startMatch, get demo() { return demo; }, get screen() { return screen; }, get progress() { return progress.data; }, view, hud, input, link, prefs, sound, launch, T, FEEL, SCENES, Bot };
}
boot();
