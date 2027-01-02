// Boot, screens, flow between scenes and the main loop.
import { T, FEEL } from '../core/tuning.js';
import { CHAPTERS, SCENES, sceneById, chapterScenes, sceneIndex, loadChapter, linesOf, stepsOf, blank, validSave, isDone, countDone, chapterDone, resumeAt, record, recordCoop, clearScene, describe, bookmark, started } from '../core/campaign.js';
import { Game, IDLE } from '../core/game.js';
import { Coop, crewName } from '../core/coop.js';
import { R } from '../core/rules.js';
import { Bot } from '../core/bot.js';
import { Link, MODES, EV, peerColor } from '../core/link.js';
import { clamp } from '../core/util.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName, schemeOf } from './input.js';
import { Sound } from './sound.js';
import { Hud, hintFor, chapterName, keyFor, hex, tintOf, whoOf, KIND, PLACE } from '../ui/hud.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: an autopilot hurries through each scene for automated tests. Nothing is recorded.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'gravitys-rainbow.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', voice: 1, music: 0.7, sfx: 0.8, muted: false, auto: true, subs: true, captions: true, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.3 : 1, rumble: true,
  assist: false, speed: 1, hints: true, toggleHold: false, sens: 1, invert: false, lock: true, cine: true, text: 1, live: true, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
prefs.speed = clamp(prefs.speed, 0.5, 1); prefs.sens = clamp(prefs.sens, 0.3, 2.5);
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };

// ---------------------------------------------------------------- state
let view, hud, input, sound, link, L = {}, barks = [];
let game = null, cur = null, demo = null, bot = null, screen = 'loading', journalAll = false, run = null;
let acc = 0, last = 0, runId = 0, endT = -1, result = null, chain = Promise.resolve(), giveCd = 0, netT = 0, pick = 0, holdT = 0, keptT = 0, leaveT = 0;
const perf = { t: 0, n: 0, good: 0 };

function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function loading(on, kicker, text, tip) {
  const l = $('loading');
  if (on) { $('loadkicker').textContent = kicker; $('loadtext').textContent = text; $('loadtip').textContent = tip || ''; $('loadbar').style.setProperty('--v', 0.1); l.hidden = false; l.classList.remove('done'); }
  else { $('loadbar').style.setProperty('--v', 1); l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 400); }
}
const loaded = k => $('loadbar').style.setProperty('--v', (0.1 + k * 0.8).toFixed(2));
function build(g, id) { const job = chain.then(() => (id === runId ? view.load(g, loaded) : false)); chain = job.catch(() => {}); return job; }

const SCREENS = ['title', 'select', 'pausemenu', 'ending'];
function show(name) {
  screen = name; document.body.dataset.screen = name;
  for (const s of SCREENS) $(s).hidden = s !== (name === 'paused' ? 'pausemenu' : name);
  $('hud').hidden = !(name === 'play' || name === 'paused');
  if ($('hud').hidden) hud.clear();
  input.enabled = name === 'play'; input.clear(); if (name !== 'play') input.release();
  syncInput();
}
const focus = id => { if (!coarse) $(id)?.focus({ preventScroll: true }); };

function inputMode(g) {
  if (!g) return '';
  if (result && !$('result').hidden) return 'menu';
  return g.mode === 'play' ? (g.coop && g.w.over ? 'idle' : schemeOf(g.task)) : g.mode === 'talk' || g.mode === 'choice' ? g.mode : 'idle';
}
function syncInput() {
  const t = input.device === 'touch', g = game, m = inputMode(g), task = g?.mode === 'play' && m !== 'menu' && m !== 'idle' ? g.task : null;
  if (task !== input.task) { input.task = task; input.clear(); }
  const ctl = task ? { ...task.ctl, sticky: task.kind === 'lure', tapAny: task.kind === 'grid' && !!task.hist } : {};
  if (m === 'steer') ctl.dash = '';
  input.setMode(m, ctl);
  document.body.classList.toggle('touch', t);
  const on = t && screen === 'play' && !!task;
  if ($('touch').hidden === on) $('touch').hidden = !on;
  if (!on) return;
  const lab = { act: ctl.act, alt: ctl.alt, dash: ctl.dash, left: m === 'steer' ? '◀' : '', right: m === 'steer' ? '▶' : '' };
  if (task.kind === 'find' && !task.d.sense) lab.alt = '';
  if (task.kind === 'go' || task.kind === 'dodge') lab.alt = '';
  if (m === 'board') { lab.act = ''; lab.alt = ''; } // tapping the chosen clue again lets go
  if (m === 'point') lab.act = task.kind === 'circuit' || task.hist ? (task.hist ? 'Continue' : 'Hop') : '';
  if (m === 'hold') lab.act = '';
  if (task.kind === 'coop' && task.near < 0) lab.act = '';
  if (task.kind === 'find' && !task.d.look && !task.focus) lab.act = '';
  let n = 0;
  for (const a in lab) {
    const b = $('t-' + a), l = lab[a] || '';
    if (a === 'act' && !l && input.touch.held.has('act')) { n++; continue; }
    // a button that comes and goes keeps its place, so nothing around it jumps
    const spare = a === 'act' && !l && (task.kind === 'coop' || task.kind === 'find');
    if (b.hidden !== (!l && !spare)) b.hidden = !l && !spare;
    if (b.classList.contains('spare') !== spare) b.classList.toggle('spare', spare);
    if (!l) input.touch.held.delete(a);
    if (!b.hidden) n++;
    if (l && b.firstChild.textContent !== l) b.firstChild.textContent = l;
    b.classList.toggle('on', input.latch.has(a));
  }
  $('stickzone').hidden = m !== 'walk';
  if ($('pads').dataset.n !== String(n)) $('pads').dataset.n = n;
}

// ---------------------------------------------------------------- title and chapters
async function startDemo(set = 'roof') {
  const id = runId;
  try {
    const at = Object.keys(L[set].marks)[0];
    const g = new Game({ n: 0, scenes: [{ title: '', set, at, steps: [{ k: 'go', at, goal: '', cues: [], items: [] }] }] }, { layout: i => L[i] });
    g.task = null; g.events = [];
    if (!await build(g, id) || id !== runId) return;
    demo = g; view.fade = 1; view.peers = [];
    const shots = Object.values(view.set.shots || {}), m = g.world.mark(at);
    const c = view.extra.cams?.title || shots[0] || { pos: [m.x, 1.7, m.z], at: [m.x + Math.sin(m.yaw) * 10, 2, m.z + Math.cos(m.yaw) * 10], fov: 55 };
    const V = view.camPos.constructor; let t = 0;
    view.cine = (v, _, dt) => { t += dt * prefs.motion; const pos = new V(...c.pos), to = new V(...c.at), d = to.clone().sub(pos).normalize(); pos.x += -d.z * Math.sin(t * 0.07) * 0.6; pos.z += d.x * Math.sin(t * 0.07) * 0.6; return { pos, at: to, fov: c.fov || 55 }; };
    view.snap = true;
  } catch (e) { console.warn(e); }
}
function leaveGame() { if (game) keep(); runId++; link.leave(); sound.stop(); input.release(); game = null; cur = null; result = null; endT = -1; run = null; view.peers = []; }

function toTitle() {
  leaveGame(); progress.menu(); refresh(); show('title'); sound.music('title'); focus('play');
  if (!demo) startDemo();
}
function refresh() {
  const d = progress.data, s = SCENES[resumeAt(d)];
  $('playlabel').textContent = started(d) ? 'Continue' : 'Begin';
  $('playsub').textContent = `${chapterName(s.ch)} · ${s.title}`;
  $('chapsub').textContent = `${CHAPTERS.length} chapters, ${SCENES.length} scenes`;
  $('coopsub').textContent = d.coop ? `Best ${fmt(d.coop)} · ${fmt(d.wired)} relays wired` : 'Co-op for up to six agents';
  $('record').textContent = started(d) ? describe(d) : '';
  $('m-live').setAttribute('aria-checked', String(prefs.live)); $('m-solo').setAttribute('aria-checked', String(!prefs.live));
  document.body.dataset.cleared = countDone(d);
  if (screen === 'select') buildSelect();
}
function openSelect(ci = SCENES[resumeAt(progress.data)].ci) {
  if (game) { leaveGame(); progress.menu(); refresh(); if (!demo) startDemo(); }
  pick = ci; show('select'); buildSelect(); sound.music('title');
  $('chaplist').querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  focus('back');
}
function buildSelect() {
  const d = progress.data, cl = $('chaplist'); cl.textContent = '';
  $('selcount').textContent = `${countDone(d)} / ${SCENES.length} scenes`;
  let part = '';
  CHAPTERS.forEach((c, i) => {
    if (c.part !== part) { part = c.part; cl.append(el('li', 'part lbl', part)); }
    const li = el('li'), b = el('button'); b.dataset.ch = c.n; b.setAttribute('aria-current', String(i === pick));
    b.append(el('i', '', String(c.n)), el('b', '', c.title), el('em', '', `${chapterDone(d, i)}/${c.scenes.length}`));
    b.onclick = () => { pick = i; sound.play('ui_move'); buildSelect(); };
    li.append(b); cl.append(li);
  });
  const c = CHAPTERS[pick];
  $('chapkicker').textContent = `${chapterName(c)} · ${c.part}`; $('chaptitle').textContent = c.title; $('chapabout').textContent = c.about;
  const sl = $('scenelist'); sl.textContent = '';
  for (const s of chapterScenes(pick)) {
    const li = el('li', (isDone(d, s.i) ? 'done ' : '') + (s.i === d.at && started(d) ? 'here' : '')), b = el('button'); b.dataset.scene = s.key;
    b.append(el('b', '', s.title), el('small', '', ''), el('em', '', isDone(d, s.i) ? '✓' : '›'));
    b.onclick = () => { sound.play('ui_ok'); launch(s.i); };
    li.append(b); sl.append(li);
  }
  loadChapter(c.n).then(ch => {
    if (CHAPTERS[pick] !== c) return;
    ch.scenes.forEach((s, i) => {
      const k = [...new Set([...stepsOf(s.steps)].map(st => KIND[st.k]).filter(Boolean))].slice(0, 3);
      const e = sl.children[i]?.querySelector('small'); if (e) e.textContent = [PLACE[s.set], ...(k.length ? k : ['Conversation'])].join(' · ');
    });
  }).catch(() => {});
}

// ---------------------------------------------------------------- flow
const voiced = () => !QUICK && !prefs.muted && prefs.voice > 0;
const voiceOpts = () => ({ lineLen: l => (voiced() ? sound.voices.len(l) : 0), hold: l => sound.voices.now?.v === l.v && sound.c?.state === 'running', auto: () => AUTO || prefs.auto });
function keep() {
  if (AUTO || !game || game.coop || !cur || game.mode === 'done' || game.mode === 'between') return;
  keptT = 0; progress.checkpoint(bookmark(progress.data, cur.i, game.bookmark.step));
}
async function awaitVoices(job, id, g) {
  if (!job) return;
  const got = await Promise.race([job, wait(5000).then(() => 'late')]);
  if (got === 'late') job.then(() => {
    if (id !== runId || !voiced()) return;
    if (g.line) { const len = sound.voices.len(g.line); if (len) { g.lineDur = Math.max(g.lineDur, len); if (g.lineT < 1.5 && screen === 'play' && holdT <= 0) { g.lineT = 0; sound.say(g.line); } } }
  });
}
function enter(g, s) {
  game = g; cur = s; acc = 0; keptT = 0; leaveT = 0; g.heard = [];
  bot = AUTO ? new Bot(g, { talkS: QUICK ? 0.02 : 1e9 }) : null;
  if (AUTO && !QUICK) { const ch = g.choose.bind(g); let w = 0; const inp = bot.input.bind(bot); bot.input = dt => { if (g.mode === 'choice' && (w += dt) > 2) { w = 0; ch(0); } return inp(dt); }; }
  view.cine = null; view.fade = 1; view.snap = true;
  hud.reset(g, s); syncAuto();
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  document.body.dataset.scene = s ? s.key : 'coop';
  show('play'); loading(false);
  sound.music(g.scene.music); sound.A.ambience(g.scene.set);
  for (const st of stepsOf(g.scene.steps)) if (st.song) sound.A.preload('song_' + st.song);
  if (prefs.live) link.attach(g, s ? s.i : 0); else link.leave();
  netLabel(true);
  last = performance.now();
}
// Events raised while the game was being built: the view already shows their outcome.
const opening = g => g.drain().filter(e => ['line', 'task', 'ask', 'sfx', 'dossier', 'round', 'bark'].includes(e.type) || (e.type === 'event' && !e.quiet));

async function launch(i, from = 0) {
  const s = SCENES[clamp(i, 0, SCENES.length - 1)], id = ++runId;
  if (game) sound.stop();
  game = null; cur = null; demo = null; result = null; endT = -1;
  run = { from, clean: !from && s.si === 0 };
  loading(true, s.si === 0 ? `${s.ch.part} · ${chapterName(s.ch)}` : `${chapterName(s.ch)} · ${s.ch.title}`, s.si === 0 ? s.ch.title : s.title, s.si === 0 ? s.ch.about : '');
  show('loading');
  let g;
  try {
    const voices = QUICK ? null : sound.voices.use(s.ch.n);
    const ch = await loadChapter(s.ch.n); if (id !== runId) return;
    if (voices) await Promise.race([voices, wait(2500)]);
    if (id !== runId) return;
    g = new Game(ch, { layout: k => L[k], scene: s.si, step: clamp(from | 0, 0, ch.scenes[s.si].steps.length - 1), barks, assist: prefs.assist || QUICK, quick: QUICK, manualScenes: true, ...voiceOpts() });
    if (!await build(g, id) || id !== runId) return;
    await awaitVoices(voices, id, g); if (id !== runId) return;
  } catch (e) { console.warn(e); if (id === runId) fail('This scene failed to load. Check your connection and try again.'); return; }
  begin(g, s, from);
  if (!AUTO) { progress.start(MODES.story); keep(); }
  const nx = CHAPTERS[s.ci + 1];
  if (nx && !QUICK) setTimeout(() => { if (id === runId) { loadChapter(nx.n).catch(() => {}); sound.voices.load(nx.n); } }, 15000);
}
function begin(g, s, from) {
  g.pendingEvents = opening(g);
  enter(g, s);
  holdT = QUICK ? 0.1 : from ? 0.5 : s.si === 0 ? 1.6 : 0.7;
  hud.banner(from ? 'Welcome back' : s.si === 0 ? chapterName(s.ch) : PLACE[g.scene.set], s.si === 0 && !from ? s.ch.title : s.title, s.si === 0 && !from ? s.title : '', QUICK ? 0.4 : 3);
  sound.warm(linesOf({ steps: g.scene.steps.slice(g.idx - 1) }).slice(0, 3));
}
async function nextScene() {
  const g = game, id = runId, s = SCENES[sceneIndex(g.ch.n, g.pending)], to = g.ch.scenes[g.pending].set;
  sound.stop(); input.release(); game = null; cur = null;
  if (to !== view.set?.id) { loading(true, `${chapterName(s.ch)} · ${s.ch.title}`, s.title, ''); show('loading'); }
  else { screen = 'between'; input.enabled = false; }
  g.proceed();
  try { if (!await build(g, id) || id !== runId) return; } catch (e) { console.warn(e); if (id === runId) fail('This scene failed to load. Check your connection and try again.'); return; }
  begin(g, s, 0); keep();
}
async function launchCoop() {
  if (game) leaveGame();
  const id = ++runId; demo = null; result = null; endT = -1; sound.stop();
  loading(true, 'Co-op', 'The We-System', 'Find the hidden relays and wire them together before the sweep.');
  show('loading');
  let g, t = Date.now();
  try {
    const voices = QUICK ? null : sound.voices.use(0);
    g = new Coop({ layout: k => L[k], barks, assist: prefs.assist, send: s => link.flush(s), now: () => link.now(), seed: params.has('seed') ? +params.get('seed') : undefined, ...(QUICK && { clock: () => t }), ...voiceOpts() });
    if (QUICK) g.tick = dt => { t += dt * 1000; };
    if (prefs.live && link.client) {
      link.attach(g, 0);
      for (let i = 0; i < 30 && !g.linked && link.status === 'connecting'; i++) await wait(100);
      if (id !== runId) return;
    }
    if (!await build(g, id) || id !== runId) return;
    await awaitVoices(voices, id, g); if (id !== runId) return;
  } catch (e) { console.warn(e); link.leave(); if (id === runId) fail('The We-System failed to load. Check your connection and try again.'); return; }
  g.pendingEvents = g.drain().filter(e => e.type === 'round').slice(-1);
  holdT = 0; enter(g, null);
  if (!AUTO) progress.start(MODES.coop);
}

function pause() {
  if (screen !== 'play' || !game) return;
  const others = game.coop ? [] : [...link.peers.values()].filter(p => p.scene !== cur.i && SCENES[p.scene]);
  keep(); link.leave(); sound.pause();
  $('pausekicker').textContent = game.coop ? 'The We-System' : `${chapterName(cur.ch)} · ${cur.title}`;
  $('pausenote').textContent = game.task ? `${game.task.d.goal}. ${hintFor(game, input.device, prefs.keys, prefs)}` : PLACE[game.scene.set];
  $('qvoice').value = prefs.voice;
  const f = $('follow'); f.textContent = '';
  for (const p of others.slice(0, 3)) { const b = el('button', '', `Join ${p.name}: ${SCENES[p.scene].title}`); b.onclick = () => { leaveGame(); launch(p.scene); }; f.append(b); }
  $('scenerow').hidden = !!game.coop; $('journal2').hidden = !!game.coop;
  $('skipscene').disabled = !!result?.won;
  $('skiptask').hidden = !!game.coop || !game.task;
  show('paused'); focus('resume');
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0; sound.resume(game);
  if (prefs.live) link.attach(game, cur ? cur.i : 0);
  if (result) focus('rgo');
}
function skip() { const i = cur.i; if (i + 1 < SCENES.length) launch(i + 1); else ending(); }
function closeResult() { result = null; endT = -1; hud.vis('result', false); hud.cls('hud', 'over', false); syncInput(); }
function skipTask() { if (!game?.task || game.coop) return; closeResult(); sound.say(null); game.skipTask(); syncInput(); }

function sceneDone() { if (!AUTO && cur) progress.checkpoint(clearScene(progress.data, cur.i)); link.cleared(); }
function finish() {
  const g = game;
  result = { won: true, score: g.points }; endT = 0;
  if (!AUTO) progress.finish(run.clean && !g.assist && !g.helped && prefs.speed === 1 && g.points > 0 ? Math.min(R.maxScore, g.points) : null, record(progress.data, g.points, g.stats.links));
  syncInput();
}
function roundOver(e) {
  result = { won: e.won, coop: true, score: e.score, e }; endT = 0;
  if (!AUTO) { progress.finish(e.score > 0 && e.mine > 0 ? Math.min(R.maxScore, e.score) : null, recordCoop(progress.data, e.score, e.mine)); progress.start(MODES.coop); }
}
const rows = list => list.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]);
function showResult() {
  const r = result, nx = cur && SCENES[cur.i + 1];
  $('result').classList.toggle('lost', !r.won);
  Object.assign($('result').dataset, { won: r.won ? '1' : '0', score: r.score, kind: r.coop ? 'coop' : r.won ? 'chapter' : 'lost' });
  let list;
  if (r.coop) {
    $('rkicker').textContent = 'The We-System'; $('rtitle').textContent = r.won ? 'The network is live' : 'The sweep got through';
    list = [['Relays wired', `${r.e.wired} / ${R.nodes}`], ['Wired by you', r.e.mine]];
    $('rnext').textContent = ''; $('rgo').textContent = 'Next round';
  } else if (r.won) {
    $('rkicker').textContent = `${chapterName(cur.ch)} complete`; $('rtitle').textContent = cur.ch.title;
    const st = game.stats; list = [['Tasks done', st.tasks], ['Connections made', st.links], ['Setbacks', st.fails], ['Skipped', st.skipped]].filter(x => x[1]);
    $('rnext').textContent = nx ? `Next: ${nx.ch.title}` : 'The end.'; $('rgo').textContent = 'Continue';
  } else {
    $('rkicker').textContent = game.task?.d.goal || ''; $('rtitle').textContent = 'Found out'; list = [];
    $('rnext').textContent = `${r.why} Each try is a little gentler.`; $('rgo').textContent = 'Try again';
  }
  $('rstats').replaceChildren(...rows(list));
  $('rscore').hidden = !r.won && !r.coop; $('ralt').hidden = r.won || !!r.coop; $('rgo').hidden = false;
  $('rquit').textContent = r.coop ? 'Main menu' : 'Chapters';
  $('rscore').textContent = '0'; r.t = 0;
  hud.vis('result', true); hud.cls('hud', 'over', true); hud.clear();
  if (r.won && !r.coop) sound.play('success');
  syncInput(); focus('rgo');
}
function onward() {
  if (!result || !game) return;
  if (result.coop) { game.skipRound(); return; }
  const i = cur.i;
  if (!result.won) { closeResult(); game.retry(); syncInput(); }
  else if (i + 1 < SCENES.length) launch(i + 1); else ending();
}
function ending() {
  leaveGame(); progress.menu(); refresh();
  const d = progress.data;
  $('estats').replaceChildren(...rows([['Scenes completed', `${countDone(d)} / ${SCENES.length}`], ['Total score', fmt(d.total)], ['Best chapter', fmt(d.best)], ['Connections made', fmt(d.links)]]));
  show('ending'); sound.music('heath'); focus('ehome'); startDemo('heath');
}

// ---------------------------------------------------------------- multiplayer
function give() {
  if (!game || screen !== 'play' || !link.live || !link.peers.size) return;
  if (game.coop) { link.emit(EV.here); hud.tell('You signal the others'); sound.play('wave', 0.5); return; }
  if (giveCd > 0) { sound.play('nope'); return; }
  if (link.give()) { giveCd = T.aidCooldownS; game.score(10); hud.feed('Help sent'); sound.play('aid', 0.6); }
}
function netLabel(force) {
  if (!game) return;
  const s = link.status, n = link.peers.size;
  hud.text('net', !prefs.live ? 'Solo' : s === 'live' ? `Live · ${n + 1}` : s === 'off' ? 'Offline' : s === 'retrying' ? 'Reconnecting' : 'Connecting');
  hud.cls('net', 'live', s === 'live'); hud.data('peers', n);
  const w = link.world, on = s === 'live' && n > 0 && !!w;
  view.peers = on ? link.here : [];
  const k = keyFor('give', input.device, prefs.keys), key = k ? ` (${k})` : '';
  let list;
  if (game.coop) {
    const W = game.w; hud.vis('party', true); hud.vis('give', on); hud.text('partylabel', 'Agents'); hud.bar('partybar', game.progress);
    list = [...W.seats.filter(p => p.on).map(p => [p.id === game.me ? 'You' : link.peers.get(p.id)?.name || 'Agent', p.n, p.id === game.me ? 0xf0c674 : peerColor(p.id)]), ...W.bots.map(b => [crewName(b.k), b.n, peerColor(-2 - b.k)])];
    hud.text('give', `Signal${key}`); $('give').disabled = false;
  } else {
    hud.vis('party', on); if (!on) return;
    hud.bar('partybar', w.until ? 1 : w.charge / R.goal); hud.cls('party', 'glow', w.until > 0); hud.text('partylabel', w.until ? 'Counterforce surge' : 'The We-System');
    list = [...link.peers.values()].map(p => [p.name, p.scene === cur.i ? `here · ${Math.round(p.g * 100)}%` : `Ch. ${SCENES[p.scene]?.ch.n ?? '?'}`, peerColor(p.id)]);
    hud.vis('give', true); hud.text('give', giveCd > 0 ? `Help in ${Math.ceil(giveCd)}` : `Send help${key}`); $('give').disabled = giveCd > 0;
  }
  const sig = JSON.stringify(list);
  if (force || sig !== netLabel.key) { netLabel.key = sig; $('roster').replaceChildren(...list.map(([a, b, c]) => { const li = el('li'); li.style.setProperty('--c', hex(c)); li.append(el('span', '', a), el('span', '', String(b))); return li; })); }
}
const call = i => { if (game && !game.coop && game.mode === 'play') game.bark(barks[i]); else game?.call?.({ 10: 'joined', 14: 'aid', 15: 'surge' }[i]); };
const net = {
  status: () => netLabel(true),
  join: p => { hud.feed(`${p.name} joined the network`); call(10); },
  part: p => hud.feed(`${p.name} left`),
  move: p => { if (cur && p.scene === cur.i) hud.feed(`${p.name} is in this scene`); },
  aid: p => { if (!game || game.coop) return; game.aid(); sound.play('aid'); hud.tell(`${p?.name || 'Another agent'} sends help`); call(14); },
  surge: () => { if (!game || game.coop) return; game.surge(R.surgeMs / 1000); sound.play('success'); hud.banner('The We-System', 'Counterforce surge', 'Double points for everyone', 2.6); call(15); },
  event: (k, p) => { if (!game) return; if (k === EV.here) { p.call = performance.now() + 4000; hud.tell(`${p.name}: over here!`); sound.play('wave', 0.5); } else if (k === EV.cheer) hud.feed(`${p.name} cheers`); },
};

function warmNext(g) {
  if (!voiced() || g.coop) return;
  const out = [...g.queue, ...g.barks, ...(g.task?.cues || []).slice(0, 1)];
  if (g.task) for (const it of (g.task.d.items || []).slice(0, 2)) out.push(...it.say.slice(0, 1));
  out.push(...linesOf({ steps: g.scene.steps.slice(g.idx, g.idx + 6) }).slice(0, 2));
  sound.warm(out.slice(0, 5));
}
function onEvents(g, evs) {
  for (const e of evs) {
    if (!e.opening) view.handle(g, e);
    hud.handle(g, e);
    switch (e.type) {
      case 'take': case 'link': case 'cut': case 'splat': case 'light': case 'leg': link.deed(1); input.rumble(0.2, 40); break;
      case 'task': keep(); warmNext(g); break;
      case 'taskDone': link.deed(2); input.latch.clear(); break;
      case 'line': case 'bark': g.heard.push(e.line); warmNext(g); if (keptT > T.autosaveS) keep(); break;
      case 'ask': keep(); break;
      case 'hurt': input.rumble(0.6, 120); break;
      case 'impact': if (!e.search) input.rumble(0.3, 80); break;
      case 'sceneDone': sceneDone(); break;
      case 'done': finish(); break;
      case 'fail': input.rumble(0.7, 140); if (!QUICK) { result = { won: false, score: 0, why: e.why }; endT = 0; } break;
      case 'wired': if (e.mine) { input.rumble(0.4, 80); link.emit(EV.cheer); } input.latch.clear(); break;
      case 'roundOver': roundOver(e); break;
      case 'round': if (result) closeResult(); break;
    }
  }
}

// ---------------------------------------------------------------- loop
function adapt(raw) {
  if (prefs.quality !== 'auto' || params.has('q') || view.E.governor) return;
  perf.t += raw; perf.n++; if (perf.t < 3) return;
  const fps = perf.n / perf.t, E = view.E; perf.t = perf.n = 0;
  let d = E.dyn || 1;
  if (fps < 38 && d > 0.6) { d = Math.max(0.6, d - 0.1); perf.good = 0; }
  else if (fps > 56 && d < 1 && ++perf.good > 3) { d = Math.min(1, d + 0.05); perf.good = 0; }
  if (d !== E.dyn) { E.dyn = d; E.resize(view.w, view.h, devicePixelRatio || 1); }
}
function where(g) {
  const p = g.p, x = view.extra || {};
  const f = x.floors?.find(r => p.x >= r[0] && p.x <= r[2] && p.z >= r[1] && p.z <= r[3]); g.floor = f ? f[4] : x.floor;
  return !!x.indoors?.some(b => p.x > b[0] && p.x < b[3] && p.z > b[2] && p.z < b[5]);
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.2);
  input.pollPad(dt);
  if (demo && (screen === 'title' || screen === 'ending' || screen === 'select')) { view.fade = Math.max(0, view.fade - dt * 0.8); view.render(dt); adapt(raw); return; }
  if (screen !== 'play' || !game) return;
  const g = game, h = 1 / T.stepHz;
  let evs = [];
  if (holdT > 0) holdT -= dt;
  else {
    if (g.pendingEvents) { evs = g.pendingEvents.map(e => ({ ...e, opening: true })); g.pendingEvents = null; }
    const talk = g.mode === 'talk', speed = QUICK ? 4 : talk || g.coop ? 1 : prefs.speed * (FEEL.hitStop ? view.scale(dt) : 1);
    acc += (QUICK ? Math.min(raw, 0.25) : talk ? Math.min(raw, 1) : dt) * speed;
    let n = 0; const maxN = talk && !QUICK ? 60 : T.maxCatchUpSteps * (QUICK ? 12 : 2.4);
    while (acc >= h - 1e-6 && n++ < maxN) {
      const inp = bot ? bot.input(h) : g.mode === 'play' ? input.read(h) : IDLE;
      g.tick?.(h); g.step(h, inp); acc -= h;
    }
    if (n >= maxN) acc = 0;
    evs.push(...g.drain());
  }
  keptT += dt; giveCd = Math.max(0, giveCd - dt);
  link.update(dt); netT -= dt; if (netT <= 0) { netT = 0.25; netLabel(); }
  onEvents(g, evs); sound.update(g, evs, dt, where(g));
  if (g.mode === 'between') {
    leaveT += dt; view.fade = Math.min(1, view.fade + dt * (QUICK ? 8 : 2.5));
    if (leaveT > (QUICK ? 0.1 : 0.5)) { nextScene(); return; }
  } else view.fade = Math.max(0, view.fade - dt * 2);
  if (result) {
    endT += dt;
    if (endT > (QUICK ? 0.3 : T.retryS) && $('result').hidden) showResult();
    if (!$('result').hidden) {
      result.t += dt; const k = Math.min(1, result.t); $('rscore').textContent = fmt(result.score * (1 - (1 - k) ** 3));
      if (result.coop) { hud.text('rnext', `Next round in ${Math.max(0, Math.ceil((R.breakMs - (g.now() - g.w.over)) / 1000))}s`); $('rgo').hidden = g.linked; }
      else if (AUTO && !QUICK && result.t > 4) { onward(); return; }
    }
  }
  syncInput();
  view.locked = !!input.locked; view.setHover(g, input.device === 'keys' ? input.hover : null);
  view.render(dt);
  hud.update(g, dt, input.device);
  adapt(raw);
}

// ---------------------------------------------------------------- dossier
let reading = null;
function entry(l, n) {
  const e = el('div', 'entry' + (l.w === 'N' ? ' narr' : '')), d = el('div');
  e.style.setProperty('--c', tintOf(l.w));
  if (l.w !== 'N') d.append(el('b', '', whoOf(l)));
  d.append(l.t); e.append(d);
  const b = el('button', '', '▶'); b.setAttribute('aria-label', 'Listen');
  b.onclick = async () => {
    reading?.classList.remove('on');
    if (reading === b) { reading = null; sound.say(null); return; }
    reading = b; b.classList.add('on');
    if (await sound.voices.use(n) && reading === b) { const held = sound.voices.held; sound.say(l); sound.voices.held = held; }
  };
  e.append(b); return e;
}
function openJournal() {
  const sel = $('jchap');
  if (!sel.children.length) CHAPTERS.forEach((c, i) => { const o = el('option', '', `${c.n}. ${c.title}`); o.value = i; sel.append(o); });
  sel.value = cur ? cur.ci : screen === 'select' ? pick : SCENES[resumeAt(progress.data)].ci;
  $('dlg-journal').showModal(); fillJournal(true);
}
async function fillJournal(jump) {
  const ci = +$('jchap').value, c = CHAPTERS[ci], body = $('jbody'), d = progress.data;
  body.replaceChildren(el('p', 'note', 'Opening the file…'));
  let ch; try { ch = await loadChapter(c.n); } catch { body.replaceChildren(el('p', 'note', 'This chapter could not be loaded.')); return; }
  if (CHAPTERS[+$('jchap').value] !== c) return;
  body.textContent = '';
  for (const s of chapterScenes(ci)) {
    const sc = ch.scenes[s.si], h = el('h3', '', s.title); h.id = 'j-' + s.key; body.append(h);
    const all = isDone(d, s.i) || journalAll, here = cur?.i === s.i && game;
    const lines = all ? linesOf(sc) : here ? [...new Map([...linesOf({ steps: sc.steps.slice(0, run?.from || 0) }), ...game.heard].map(l => [l.v, l])).values()] : [];
    const notes = [...stepsOf(sc.steps)].filter(x => x.c === 'note' && (all || (here && game.notes.some(n => n.title === x.title))));
    for (const nt of notes) { const e = el('div', 'fieldnote'); e.append(el('b', '', nt.title), el('p', '', nt.text)); body.append(e); }
    if (lines.length) body.append(...lines.map(l => entry(l, c.n))); else if (!notes.length) body.append(el('p', 'note', 'Not played yet.'));
  }
  if (!journalAll) { const b = el('button', 'more', 'Reveal every page'); b.onclick = () => { journalAll = true; fillJournal(); }; body.append(b); }
  const at = jump && cur && $('j-' + cur.key); body.scrollTop = at ? at.offsetTop - body.offsetTop - 8 : 0;
}
function closeJournal() {
  if (reading) { reading = null; const held = sound.voices.held; sound.say(null); sound.voices.held = held; }
  if (game && !QUICK) sound.voices.use(cur ? cur.ch.n : 0);
}

// ---------------------------------------------------------------- settings and help
function syncAuto() { $('autobtn').setAttribute('aria-pressed', String(prefs.auto)); }
function applyPrefs() {
  Object.assign(view.comfort, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion }); view.noCine = !prefs.cine;
  document.documentElement.style.setProperty('--ts', prefs.text);
  sound.apply(); syncAuto();
  const q = wantQuality() || view.auto;
  if (q !== view.E.q.name) { view.E.dyn = 1; view.setTier(q).then(() => { $('scene').dataset.quality = q; }).catch(e => console.warn(e)); }
}
const wantQuality = () => (LEVELS.includes(params.get('q')) && params.get('q') !== 'auto' ? params.get('q') : prefs.quality === 'auto' ? undefined : prefs.quality);
const setPref = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
function buildOpts() {
  const o = $('opts'); o.textContent = '';
  const row = (label, c) => { const r = el('label', 'opt'); r.append(el('span', '', label), c); o.append(r); return c; };
  const range = (k, label, min = 0, max = 1, step = 0.05) => { const i = row(label, el('input')); Object.assign(i, { type: 'range', min, max, step, value: prefs[k], id: 'o-' + k }); i.oninput = () => setPref(k, +i.value); };
  const toggle = (k, label) => { const b = row(label, el('button', '', prefs[k] ? 'On' : 'Off')); b.id = 'o-' + k; b.setAttribute('aria-pressed', String(prefs[k])); b.onclick = () => { setPref(k, !prefs[k]); b.textContent = prefs[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', String(prefs[k])); }; };
  const choice = (k, label, list, num) => { const s = row(label, el('select')); s.id = 'o-' + k; for (const [v, t] of list) { const op = el('option', '', t); op.value = v; s.append(op); } s.value = prefs[k]; s.onchange = () => setPref(k, num ? +s.value : s.value); };
  o.append(el('h3', '', 'Sound and story'));
  range('voice', 'Voice volume'); range('music', 'Music'); range('sfx', 'Effects'); toggle('muted', 'Mute everything');
  toggle('subs', 'Subtitles'); toggle('captions', 'Captions for sounds'); toggle('auto', 'Advance the story automatically'); range('text', 'Text size', 0.85, 1.4);
  o.append(el('h3', '', 'Play'));
  toggle('assist', 'Story mode: no failure (from the next scene)');
  choice('speed', 'Game speed', [1, 0.9, 0.8, 0.7, 0.6, 0.5].map(v => [v, `${Math.round(v * 100)}%`]), true);
  toggle('hints', 'Show hints'); toggle('toggleHold', 'Press once instead of holding');
  range('sens', 'Look sensitivity', 0.3, 2.5, 0.1); toggle('invert', 'Invert look'); if (!coarse) toggle('lock', 'Capture the mouse on click');
  o.append(el('h3', '', 'Picture and comfort'));
  choice('quality', 'Graphics quality', LEVELS.map(l => [l, l === 'auto' ? `Automatic (${view.auto})` : l === 'min' ? 'Minimal' : l[0].toUpperCase() + l.slice(1)]));
  toggle('cine', 'Establishing shots during narration');
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion'); toggle('rumble', 'Vibration');
  if (!coarse) {
    o.append(el('h3', '', 'Keys'));
    for (const [a, label] of ACTIONS) {
      const b = row(label, el('button', '', prefs.keys[a].map(keyName).join(' / '))); b.dataset.key = a;
      b.onclick = () => { b.textContent = 'Press a key'; input.capture = code => { if (code !== 'Escape' || a === 'pause') { for (const k in prefs.keys) if (k !== a && prefs.keys[k].length > 1) prefs.keys[k] = prefs.keys[k].filter(c => c !== code); prefs.keys[a] = [code]; savePrefs(); } buildOpts(); }; };
    }
    const r = row('Restore default keys', el('button', '', 'Reset')); r.onclick = () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOpts(); };
  }
}
function buildHelp() {
  const k = a => prefs.keys[a].map(keyName).join(' / ');
  const list = [['', 'Keyboard and mouse', 'Touch', 'Gamepad'], ['Move', `${k('up')} · ${k('left')} · ${k('down')} · ${k('right')}`, 'Left thumb', 'Left stick'], ['Look', `Mouse, or ${k('lookL')} ${k('lookR')}`, 'Drag', 'Right stick'],
    ['Act', `Click, ${k('act')}`, 'Tap, or the button', 'A / RT'], ['Suspect', `Right click, ${k('alt')}`, 'Hold Suspect', 'LT / X'], ['Dash / duck', k('dash'), 'Dash button', 'B / RB'], ['Run', k('run'), 'Push the stick far', 'LB'],
    ['Songs', 'A S D or arrows', 'Tap a third of the screen', 'X A B'], ['Choose', '1 2 / click', 'Tap', 'D-pad, A'],
    ['Send help', k('give'), 'Send help', 'Y'], ['Skip dialogue', k('skip'), 'Skip', 'Y'], ['Dossier', k('journal'), 'Folder icon', 'Back'], ['Pause', k('pause'), 'Pause icon', 'Start']];
  $('helptable').replaceChildren(...list.map((r, i) => { const tr = el('tr'); tr.append(...r.map(c => el(i ? 'td' : 'th', '', c))); return tr; }));
}

// ---------------------------------------------------------------- wiring
function next() {
  if (!game || screen !== 'play') return;
  if (holdT > 0) { holdT = 0; return; }
  if (game.mode === 'talk' && game.lineT > T.skipGuardS) game.next();
}
function buttons() {
  const root = screen === 'play' ? (input.mode === 'menu' ? $('result') : $('choices')) : $(screen === 'paused' ? 'pausemenu' : screen);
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
  if (a === 'pause') pause();
  else if (a === 'journal') { if (!game.coop) { pause(); openJournal(); } }
  else if (a === 'give') give();
  else if (a === 'focus') moveFocus(i);
  else if (a === 'next') {
    if (input.mode === 'menu') { (document.activeElement?.closest?.('#result') ? document.activeElement : $('rgo')).click(); return; }
    if (game.ask) { const bs = buttons(); if (bs.includes(document.activeElement)) document.activeElement.click(); else bs[0]?.focus(); return; }
    next();
  } else if (a === 'skip') { if (game.mode === 'talk') { holdT = 0; game.pendingEvents = null; game.skipTalk(); } }
  else if (a === 'pick' && game.ask) game.choose(i);
}

function bindUi() {
  const on = (id, f) => { $(id).onclick = e => { sound.play('ui_ok'); f(e); }; };
  on('play', () => launch(resumeAt(progress.data), progress.data.step));
  on('chapters', () => openSelect()); on('coop', launchCoop); on('ecoop', launchCoop);
  on('back', toTitle);
  on('m-live', () => { prefs.live = true; savePrefs(); refresh(); });
  on('m-solo', () => { prefs.live = false; savePrefs(); refresh(); });
  for (const s of ['', '2']) { on('settings' + s, () => { buildOpts(); $('dlg-settings').showModal(); }); on('help' + s, () => { buildHelp(); $('dlg-help').showModal(); }); on('journal' + s, openJournal); }
  on('journalbtn', () => menu('journal')); on('ejournal', openJournal); on('ehome', () => { demo = null; toTitle(); });
  $('jchap').onchange = () => fillJournal();
  $('dlg-journal').addEventListener('close', closeJournal);
  $('qvoice').oninput = e => setPref('voice', +e.target.value);
  for (const d of document.querySelectorAll('dialog')) { d.querySelector('[data-close]').onclick = () => d.close(); d.addEventListener('close', () => { input.capture = null; }); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  on('pause', pause); on('resume', resume); on('restart', () => launch(cur.i)); on('skipscene', skip); on('skiptask', () => { resume(); skipTask(); });
  on('quit', toTitle); on('tochapters', () => openSelect(cur?.ci));
  on('rgo', onward); on('ralt', skipTask); on('rquit', () => (cur ? openSelect(cur.ci) : toTitle()));
  $('give').onclick = () => { give(); $('give').blur(); netLabel(); };
  $('next').onclick = e => { e.stopPropagation(); next(); };
  $('skiptalk').onclick = e => { e.stopPropagation(); menu('skip'); };
  $('autobtn').onclick = e => { e.stopPropagation(); setPref('auto', !prefs.auto); e.currentTarget.blur(); };
  $('talk').onclick = e => { if (!e.target.closest('button')) next(); };
  for (const a of ['act', 'alt', 'dash']) input.bindButton($('p-' + a), a);
  for (const b of document.querySelectorAll('#lanes button')) input.bindButton(b, b.dataset.act);
  hud.onPick = i => { if (screen === 'play') { sound.play('ui_ok'); game?.choose(i); } };
  hud.onClue = i => { if (screen === 'play' && game?.task?.kind === 'link') { input.choose(i); const o = game.task.targets[i]; if (o) game.face(o); } };
  hud.nameFor = by => (by <= -2 ? crewName(-2 - by) : link.peers.get(by)?.name);
  hud.voiced = l => voiced() && !!sound.c && sound.voices.has(l);
  input.onMenu = menu; input.onDevice = () => syncInput();
  input.toPick = (x, y) => (game ? view.pick(game, x, y, input.device === 'touch' ? 56 : 44) : null);
  input.toAim = (x, y) => { const d = view.ray(x, y); return { x: d.x, y: d.y, z: d.z }; };
  input.toY = y => { const r = $('needle').getBoundingClientRect(); return r.height ? clamp(1 - (y - r.top) / r.height, 0, 1) : 0.5; };
  const suspend = () => { input.clear(); if (!AUTO) pause(); else link.leave(); };
  addEventListener('pagehide', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else { last = performance.now(); if (AUTO && game && prefs.live && screen === 'play') link.attach(game, cur ? cur.i : 0); } });
}
function resize() {
  const w = $('game').clientWidth || innerWidth, h = $('game').clientHeight || innerHeight;
  view.resize(w, h, devicePixelRatio || 1); hud.resize(w, h);
}

async function boot() {
  loaded(0.2);
  let V;
  try { [V, barks] = await Promise.all([import('../view/view.js'), loadChapter(0).then(c => c.scenes[0].steps)]); L = await V.loadLayouts(); }
  catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  try {
    view = await V.View.create($('scene'), { tier: wantQuality() || (TRAILER ? 'high' : undefined), gfx: params.get('gfx') || (TRAILER ? 'webgl' : 'auto'), fixed: TRAILER,
      onLost: () => { keep(); fail('The graphics device was lost. Reload to continue; your progress is saved.'); } });
  } catch (e) { console.warn(e); return fail('Gravity’s Rainbow needs WebGPU or WebGL 2. Try a current browser with hardware acceleration turned on.'); }
  $('scene').dataset.quality = view.E.q.name; $('scene').dataset.backend = view.E.backend;
  hud = new Hud(view, prefs); hud.taught = new Set();
  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer';
    await installTrailer({ view, hud, L, barks });
    return;
  }
  input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  sound = new Sound(prefs); link = new Link(net);
  view.envOf = v => sound.voices.env(v); view.voiceT = () => sound.voices.t; view.voiceId = () => sound.voices.now?.v; view.level = (v, t) => sound.voices.level(v, t);
  applyPrefs(); resize(); addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 300)); window.visualViewport?.addEventListener('resize', () => { if ($('game').clientWidth !== view.w || $('game').clientHeight !== view.h) resize(); });
  bindUi();
  try { const mod = await import('../../../progress.js'); progress = mod.createProgress('gravitys-rainbow', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  const direct = sceneById(params.get('scene') || '');
  if (direct) launch(direct.i, +params.get('step') || 0); else if (params.has('coop')) launchCoop(); else { toTitle(); loading(false); }
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [MODES.story]: 'Best chapter score', [MODES.coop]: 'Best We-System round' }, describe, apply: refresh, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.GR = { get game() { return game; }, get scene() { return cur; }, get demo() { return demo; }, get screen() { return screen; }, get progress() { return progress.data; }, view, hud, input, link, prefs, sound, launch, launchCoop, T, FEEL, SCENES, Bot };
}
boot();
