// Boot, screens, flow between scenes and the main loop.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { CHAPTERS, SCENES, sceneById, chapterScenes, loadChapter, loadScene, linesOf, stepsOf, nameOf, blank, validSave, isDone, countDone, chapterDone, resumeAt, record, recordRelay, describe, bookmark, started } from './campaign.js';
import { Game, NO_INPUT } from './sim.js';
import { Relay, crewName } from './relay.js';
import { R } from './rules.js';
import { Bot } from './bot.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link, MODES, EV } from './live.js';
import { Sound } from './audio.js';
import { Hud, hintFor, chapterName, holds, pointFor, keyFor, hex, tintOf, whoOf } from './hud.js';
import { PEERS } from './cast.js';
import { setName } from './sets.js';
import { clamp } from './util.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: an autopilot hurries through each scene for automated tests. Nothing is recorded.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const KIND = { escape: 'Escape', recall: 'Recall', sneak: 'Stealth', fetch: 'Carry', carry: 'Carry', jump: 'Jump', gather: 'Search', hold: 'Focus', mark: 'Memorize', take: 'Passenger', ride: 'Travel',
  climb: 'Climb', evade: 'Chase', haunt: 'Outwit', fall: 'Freefall', drop: 'Takedowns', drill: 'Reflexes', scatter: 'Takedowns', bait: 'Reflexes', catch: 'Freefall' };

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'jumper.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', voice: 1, music: 0.7, sfx: 0.8, muted: false, auto: true, subs: true, captions: true, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.3 : 1, rumble: true,
  difficulty: 'normal', speed: 1, hints: true, toggleHold: false, reticle: true, text: 1, live: true, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
if (!DIFFICULTY[prefs.difficulty]) prefs.difficulty = 'normal';
prefs.speed = clamp(prefs.speed, 0.5, 1);
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };

// ---------------------------------------------------------------- state
let view, hud, input, sound, link;
let game = null, cur = null, demo = null, bot = null, screen = 'loading', journalAll = false, tally = null;
let acc = 0, last = 0, runId = 0, endT = -1, result = null, chain = Promise.resolve(), giveCd = 0, netT = 0, pick = 0, holdT = 0, keptT = 0, swapping = false, sitePick = 0;
const perf = { t: 0, n: 0, good: 0 };

function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function loading(on, kicker, text, tip) {
  const l = $('loading');
  if (on) { $('loadkicker').textContent = kicker; $('loadtext').textContent = text; $('loadtip').textContent = tip || ''; $('loadbar').style.setProperty('--v', 0.15); l.hidden = false; l.classList.remove('done'); requestAnimationFrame(() => $('loadbar').style.setProperty('--v', 0.8)); }
  else { $('loadbar').style.setProperty('--v', 1); l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 400); }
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
  const m = g.mode;
  return m === 'play' || m === 'talk' || m === 'choice' ? m : 'idle';
}
function syncInput() {
  const t = input.device === 'touch', g = game, m = inputMode(g);
  if (m !== input.mode) { input.mode = m; input.clear(); }
  document.body.classList.toggle('touch', t);
  const task = m === 'play' ? g.task : null;
  input.point = pointFor(task); input.holdable = holds(task); input.rooted = !!task?.rooted;
  const on = t && screen === 'play' && !!task;
  if ($('touch').hidden === on) $('touch').hidden = !on;
  if (!on) return;
  const v = task.verbs();
  // one button for each distinct thing to do
  const lab = { jump: v.jump, act: v.act === v.jump ? '' : v.act, recall: v.recall === v.jump || v.recall === v.act ? '' : v.recall };
  if (task.k === 'escape') { lab.jump = 'Escape'; lab.recall = ''; }
  for (const a in lab) {
    const b = $('t-' + a), l = lab[a] || '';
    if (b.hidden !== !l) { b.hidden = !l; if (!l) input.touch.held.delete(a); }
    if (l && b.firstChild.textContent !== l) b.firstChild.textContent = l;
  }
  $('stick').hidden = !!task.rooted && task.hint !== 'calm';
  $('t-recall').style.setProperty('--v', (g.p.charge || 0).toFixed(2)); $('t-act').style.setProperty('--v', task.hint === 'mark' ? (g.p.charge || 0).toFixed(2) : 0);
}

// ---------------------------------------------------------------- title and chapters
const BACKDROP = { set: 'city', look: 'golden', at: 'start', spots: [[11, 19], [5, 19], [8.5, 19], [3, 19], [12.5, 19]], dx: -5.5, dy: 1.2 };
async function startDemo(o = BACKDROP) {
  const id = runId;
  try {
    const g = new Game({ title: 'title', set: o.set, look: o.look, at: o.at, steps: [] }, { ch: 12, hop: true });
    g.started = true; g.done = false;
    if (!await build(g, id) || id !== runId) return;
    demo = g; view.noMarks = true; view.fade = 1; view.peers = []; view.aim = null;
    if (o.spots) g.put(g.p, ...o.spots[0]);
    g.p.face = -1;
    const home = { x: g.p.x, y: g.p.y };
    g.spots = (o.spots || []).map(([x, y]) => ({ x, y }));
    g.hopT = 2.5; g.hopI = 0;
    view.cine = v => {
      const V = v.focus.constructor, wide = v.w > v.h, d = wide ? 20 : 30, sway = Math.sin(v.time * 0.08) * 1.5 * v.opts.motion;
      const x = home.x + (wide ? o.dx || 0 : -3), y = home.y + (wide ? o.dy ?? 2 : -5);
      return { pos: new V(x + sway, y + 1.5, d), look: new V(x, y, 0), fov: 34 };
    };
    view.cam.x = home.x; view.cam.y = home.y; view.cam.d = 20;
  } catch (e) { console.warn(e); }
}
function stepDemo(g, dt) {
  if ((g.hopT -= dt) > 0 || g.spots.length < 2) return;
  g.hopT = 3.2; g.hopI = (g.hopI + 1) % g.spots.length;
  const q = g.spots[g.hopI]; g.blink(g.p, q.x, q.y);
  for (const e of g.events.splice(0)) view.handle(g, e);
}
function leaveGame() { if (game) keep(); runId++; link.leave(); sound.say(null); game = null; cur = null; result = null; endT = -1; swapping = false; view.peers = []; view.aim = null; }

function toTitle() {
  leaveGame(); progress.menu(); refresh(); show('title'); sound.score('theme'); focus('play');
  if (!demo) startDemo();
}
function refresh() {
  const d = progress.data, n = countDone(d), s = SCENES[resumeAt(d)];
  $('playlabel').textContent = started(d) ? 'Continue' : 'Begin';
  $('playsub').textContent = `${chapterName(s.ch)} · ${s.title}`;
  $('chapsub').textContent = `${CHAPTERS.length} chapters, ${SCENES.length} scenes`;
  $('relaysub').textContent = d.relay ? `Best ${fmt(d.relay)} · ${fmt(d.saved)} rescued` : 'Co-op rescue for up to six jumpers';
  $('record').textContent = started(d) ? describe(d) : '';
  $('m-live').setAttribute('aria-checked', String(prefs.live)); $('m-solo').setAttribute('aria-checked', String(!prefs.live));
  document.body.dataset.cleared = n;
  if (screen === 'select') buildSelect();
}
function openSelect(ci = SCENES[resumeAt(progress.data)].ci) {
  if (game) { leaveGame(); progress.menu(); refresh(); }
  pick = ci; show('select'); buildSelect(); sound.score('theme');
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
    b.onclick = () => { pick = i; sound.play('click'); buildSelect(); };
    li.append(b); cl.append(li);
  });
  const c = CHAPTERS[pick];
  $('chapkicker').textContent = `${chapterName(c)} · ${c.part}`; $('chaptitle').textContent = c.title; $('chapabout').textContent = c.about;
  const sl = $('scenelist'); sl.textContent = '';
  for (const s of chapterScenes(pick)) {
    const li = el('li', (isDone(d, s.i) ? 'done ' : '') + (s.i === d.at && started(d) ? 'here' : '')), b = el('button'); b.dataset.scene = s.key;
    b.append(el('b', '', s.title), el('small', '', ''), el('em', '', isDone(d, s.i) ? '✓' : '›'));
    b.onclick = () => { sound.play('click'); launch(s.i); };
    li.append(b); sl.append(li);
  }
  loadChapter(c.n).then(ch => {
    if (CHAPTERS[pick] !== c) return;
    ch.scenes.forEach((s, i) => {
      const k = [...new Set([...stepsOf(s.steps)].map(st => KIND[st.k]).filter(Boolean))].slice(0, 3);
      const e = sl.children[i]?.querySelector('small'); if (e) e.textContent = [setName(s.set), ...k].join(' · ');
    });
  }).catch(() => {});
}

// ---------------------------------------------------------------- flow
const voiced = () => !QUICK && !prefs.muted && prefs.voice > 0;
const voiceOpts = () => ({ dur: l => (voiced() ? sound.voices.len(l) : 0), hold: l => sound.voices.now?.v === l.v && sound.c?.state === 'running' });
const packOf = () => (game?.relay ? 0 : cur?.ch.n);
// Progress is kept at every turn of the story and whenever play stops.
function keep() {
  if (AUTO || !game || game.relay || game.done || !cur) return;
  keptT = 0;
  progress.checkpoint(bookmark(progress.data, cur.i, game.started ? game.bookmark : game.o.from || 0));
}
async function awaitVoices(job, id, g) {
  if (!job) return;
  const got = await Promise.race([job, new Promise(r => setTimeout(() => r('late'), 5000))]);
  if (got === 'late') job.then(() => {
    const k = g.talk || g.cue; if (id !== runId || !k || !voiced()) return;
    const len = sound.voices.len(k.l); if (!len) return;
    k.dur = Math.max(k.dur, len); if (k.t < 1.5 && screen === 'play') { k.t = 0; sound.say(k.l); }
  });
}
function enter(g, s) {
  game = g; cur = s; acc = 0; keptT = 0; swapping = false; later = [];
  bot = AUTO ? new Bot(g, { talkS: QUICK ? 0.02 : 1.2, pause: QUICK ? 0.05 : 0.6 }) : null;
  if (AUTO && !QUICK) bot.talkS = 60;
  view.cine = null; view.noMarks = false; view.fade = 1; view.aim = null; view.zoom = 1;
  hud.reset(g, s); syncAuto();
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  document.body.dataset.scene = s ? s.key : 'relay';
  show('play'); loading(false);
  sound.score(g.scene.music);
  if (prefs.live) link.attach(g, s ? s.i : 0); else link.leave();
  netLabel(true);
  last = performance.now();
}
async function launch(i, from = 0) {
  const s = SCENES[clamp(i, 0, SCENES.length - 1)], id = ++runId, chained = !!game && !game.relay;
  game = null; cur = null; demo = null; result = null; endT = -1; sound.say(null);
  if (!chained || !tally || tally.ci !== s.ci) tally = { ci: s.ci, score: 0, jumps: 0, perfect: 0, tasks: 0, saves: 0, chain: 0, fails: 0 };
  loading(true, s.si === 0 ? `${s.ch.part} · ${chapterName(s.ch)}` : `${chapterName(s.ch)} · ${s.ch.title}`, s.si === 0 ? s.ch.title : s.title, s.si === 0 ? s.ch.about : '');
  show('loading');
  let g;
  try {
    const voices = QUICK ? null : sound.voices.use(s.ch.n);
    const { scene, next } = await loadScene(s.i); if (id !== runId) return;
    g = new Game(scene, { ch: s.ch.n, next, difficulty: prefs.difficulty, auto: AUTO || prefs.auto, manual: true, autoRetry: AUTO, from: clamp(from | 0, 0, scene.steps.length - 1), ...voiceOpts() });
    g.heard = [];
    if (QUICK) g.god = true;
    if (!await build(g, id) || id !== runId) return;
    await awaitVoices(voices, id, g); if (id !== runId) return;
  } catch (e) { console.warn(e); if (id === runId) fail('This scene failed to load. Check your connection and try again.'); return; }
  enter(g, s);
  if (!AUTO) { progress.start(MODES.story); keep(); }
  holdT = QUICK ? 0.2 : from ? 0.6 : s.si === 0 ? 1.8 : 0.9;
  hud.banner(from ? 'Welcome back' : s.si === 0 ? chapterName(s.ch) : g.L.name, s.si === 0 && !from ? s.ch.title : s.title, s.si === 0 && !from ? s.title : '', QUICK ? 0.4 : 2.8);
  if (voiced()) sound.warm(linesOf({ steps: g.scene.steps.slice(from) }).slice(0, 3));
  const nx = SCENES[s.i + 1];
  if (nx && !QUICK) setTimeout(() => {
    if (id !== runId) return;
    loadScene(nx.i).then(({ scene }) => { if (id === runId) return view.preload(new Game(scene, { ch: nx.ch.n })); }).catch(() => {});
    if (nx.ci !== s.ci) sound.voices.load(nx.ch.n);
  }, 8000);
}
async function launchRelay() {
  if (game) leaveGame();
  const id = ++runId; demo = null; result = null; endT = -1; sound.say(null);
  loading(true, 'Co-op rescue', 'Rescue Relay', 'Bring twelve stranded people to the safe zone.');
  show('loading');
  let g;
  try {
    const voices = QUICK ? null : sound.voices.use(0);
    const calls = (await loadChapter(0)).scenes[0].steps;
    let t = Date.now();
    g = new Relay({ calls, manual: true, send: s => link.flush(s), now: () => link.now(), seed: params.has('seed') ? +params.get('seed') : undefined, ...(QUICK && { clock: () => t }), ...voiceOpts() });
    if (QUICK) g.tick = dt => { t += dt * 1000; };
    g.heard = [];
    // find the crew first, so the right place is built
    if (prefs.live && link.client) {
      link.attach(g, 0);
      for (let i = 0; i < 30 && !g.linked && link.status === 'connecting'; i++) await new Promise(r => setTimeout(r, 100));
      if (id !== runId) return;
      g.loaded(); g.events = g.events.filter(e => e.type === 'round').slice(-1);
    }
    if (!await build(g, id) || id !== runId) return;
    await awaitVoices(voices, id, g); if (id !== runId) return;
  } catch (e) { console.warn(e); link.leave(); if (id === runId) fail('Rescue Relay failed to load. Check your connection and try again.'); return; }
  holdT = 0; enter(g, null);
  if (view.L !== g.L && !g.events.some(e => e.type === 'layout')) g.swap();
  if (!AUTO) progress.start(MODES.relay);
}
// Davy has gone somewhere else in the middle of a scene.
async function swap(g) {
  const id = runId; swapping = true; input.clear(); view.aim = null;
  try {
    const ok = await build(g, id);
    if (id !== runId) return;
    swapping = false;
    if (ok) { view.fade = 0.5; g.loaded(); for (const e of later.splice(0)) view.handle(g, e); }
  } catch (e) { console.warn(e); if (id === runId) fail('This place failed to load. Check your connection and try again.'); }
}

function pause() {
  if (screen !== 'play' || !game) return;
  const others = game.relay ? [] : [...link.peers.values()].filter(p => p.scene !== cur.i && SCENES[p.scene]);
  keep(); link.leave(); sound.pause();
  $('pausekicker').textContent = game.relay ? `Rescue Relay · ${game.M.name}` : `${chapterName(cur.ch)} · ${cur.title}`;
  $('pausenote').textContent = game.task ? `${game.task.goal}. ${hintFor(game, input.device, prefs.keys, prefs)}`.replace('..', '.') : game.L.name;
  $('qvoice').value = prefs.voice;
  const f = $('follow'); f.textContent = '';
  for (const p of others.slice(0, 3)) { const b = el('button', '', `Join ${p.name}: ${SCENES[p.scene].title}`); b.onclick = () => { leaveGame(); launch(p.scene); }; f.append(b); }
  $('scenerow').hidden = !!game.relay; $('journal2').hidden = !!game.relay;
  $('skipscene').disabled = !!result?.won;
  $('skiptask').hidden = !!game.relay || !game.task;
  show('paused'); focus('resume');
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0; sound.resume();
  if (prefs.live) link.attach(game, cur ? cur.i : 0);
  if (result) focus('rgo');
}
function skip() { const i = cur.i; if (i + 1 < SCENES.length) launch(i + 1); else ending(); }
function closeResult() { result = null; endT = -1; hud.vis('result', false); hud.cls('hud', 'over', false); syncInput(); }
function skipTask() { if (!game?.task || game.relay) return; closeResult(); game.forgo(); syncInput(); }

function finish() {
  const g = game, s = cur, d = progress.data;
  result = { won: true };
  if (!AUTO) progress.finish(prefs.difficulty !== 'story' && prefs.speed === 1 && !g.o.from && g.score > 0 ? Math.min(50000, g.score) : null, record(d, s.i, g.score, g.stats));
  link.cleared();
  tally.score += g.score; for (const k in g.stats) tally[k] = k === 'chain' ? Math.max(tally[k], g.stats[k]) : tally[k] + g.stats[k];
  result.score = tally.score; endT = 0;
  syncInput();
}
function roundOver(e) {
  result = { won: e.won, relay: true, score: e.score, e }; endT = 0;
  if (!AUTO) { progress.finish(e.score > 0 ? Math.min(50000, e.score) : null, recordRelay(progress.data, e.score, e.mine)); progress.start(MODES.relay); }
}
function showResult() {
  const r = result, nx = cur && SCENES[cur.i + 1];
  $('result').classList.toggle('lost', !r.won);
  $('result').dataset.won = r.won ? '1' : '0'; $('result').dataset.score = r.score; $('result').dataset.kind = r.relay ? 'relay' : r.won ? 'chapter' : 'lost';
  let rows;
  if (r.relay) {
    $('rkicker').textContent = game.M.name; $('rtitle').textContent = r.won ? 'Everyone is safe' : 'Time is up';
    rows = [['Rescued by the crew', `${r.e.saved} / ${R.people}`], ['Rescued by you', r.e.mine]];
    $('rnext').textContent = 'The next rescue starts shortly.'; $('rgo').textContent = 'Next rescue';
  } else if (r.won) {
    $('rkicker').textContent = `${chapterName(cur.ch)} complete`; $('rtitle').textContent = cur.ch.title;
    rows = [['Jumps', tally.jumps], ['Tasks done', tally.tasks], ['Perfect moments', tally.perfect], ['Longest chain', tally.chain > 1 ? tally.chain : 0], ['People carried', tally.saves]].filter(x => x[1]);
    $('rnext').textContent = nx ? `Next: ${nx.ch.title}` : 'The end.'; $('rgo').textContent = 'Continue';
  } else {
    $('rkicker').textContent = game.task?.goal || ''; $('rtitle').textContent = r.why; rows = [];
    $('rnext').textContent = 'Each try is a little gentler. You can also skip this task.'; $('rgo').textContent = 'Try again';
  }
  $('rstats').replaceChildren(...rows.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]));
  $('rscore').hidden = !r.won && !r.relay;
  $('ralt').hidden = r.won || !!r.relay;
  $('rquit').textContent = r.relay ? 'Main menu' : 'Chapters';
  $('rscore').textContent = '0'; r.t = 0;
  hud.vis('result', true); hud.cls('hud', 'over', true); hud.clear();
  if (r.won && !r.relay) sound.play('won');
  syncInput(); focus('rgo');
}
function onward() {
  if (!result || !game) return;
  if (result.relay) { if (!game.linked && game.w.over) game.w.over = game.now() - R.breakMs; return; }
  const i = cur.i;
  if (!result.won) { closeResult(); game.retry(); syncInput(); }
  else if (i + 1 < SCENES.length) launch(i + 1); else ending();
}
function ending() {
  leaveGame(); progress.menu(); refresh();
  const d = progress.data;
  $('estats').replaceChildren(...[['Scenes completed', `${countDone(d)} / ${SCENES.length}`], ['Total score', fmt(d.total)], ['Best scene', fmt(d.best)], ['Jumps made', fmt(d.jumps)]].flatMap(([k, v]) => [el('dt', '', k), el('dd', '', v)]));
  show('ending'); sound.score('hope'); focus('ehome'); startDemo({ set: 'hawaii', look: 'dusk', at: 'start' });
}

// ---------------------------------------------------------------- multiplayer
function give() {
  if (!game || screen !== 'play' || !link.live || !link.peers.size) return;
  if (game.relay) { link.emit(EV.here); hud.tell('You signal the crew'); sound.play('aid', 0.5); return; }
  if (giveCd > 0) { sound.play('deny'); return; }
  if (link.give()) { giveCd = T.aidCooldownS; game.add(10); hud.feed('Focus lent'); sound.play('aid', 0.6); }
}
function netLabel(force) {
  if (!game) return;
  const s = link.status, n = link.peers.size;
  hud.text('net', !prefs.live ? 'Solo' : s === 'live' ? `Live · ${n + 1}` : s === 'off' ? 'Offline' : s === 'retrying' ? 'Reconnecting' : 'Connecting');
  hud.cls('net', 'live', s === 'live');
  hud.data('peers', n);
  const w = link.world, on = s === 'live' && n > 0 && !!w;
  view.peers = on ? link.here : [];
  const k = keyFor('give', input.device, prefs.keys), key = k ? ` (${k})` : '';
  if (game.relay) {
    const W = game.w; hud.vis('party', true); hud.vis('give', on);
    hud.text('partylabel', 'Crew'); hud.bar('partybar', game.progress);
    const rows = [...W.seats.filter(p => p.on).map(p => [p.id === game.me ? 'You' : link.peers.get(p.id)?.name || 'Jumper', p.n, p.id === game.me ? 0x7cc8ff : PEERS[p.id % PEERS.length]]), ...W.bots.map(b => [crewName(b.k), b.n, PEERS[(b.k + 3) % PEERS.length]])];
    const sig = JSON.stringify(rows);
    if (force || sig !== netLabel.key) { netLabel.key = sig; roster(rows); }
    hud.text('give', `Signal${key}`); $('give').disabled = false;
    return;
  }
  hud.vis('party', on);
  if (!on) return;
  hud.bar('partybar', w.until ? 1 : w.charge / R.goal); hud.cls('party', 'glow', w.until > 0);
  hud.text('partylabel', w.until ? 'Focus surge' : 'Shared focus');
  const sig = [...link.peers.values()].map(p => p.id + ':' + p.scene + ':' + Math.round(p.g * 10)).join();
  if (force || sig !== netLabel.key) { netLabel.key = sig; roster([...link.peers.values()].map(p => [p.name, p.scene === cur.i ? `here · ${Math.round(p.g * 100)}%` : `Ch. ${SCENES[p.scene]?.ch.n ?? '?'}`, PEERS[p.id % PEERS.length]])); }
  hud.vis('give', true);
  hud.text('give', giveCd > 0 ? `Focus in ${Math.ceil(giveCd)}` : `Lend focus${key}`);
  $('give').disabled = giveCd > 0;
}
function roster(rows) { $('roster').replaceChildren(...rows.map(([a, b, c]) => { const li = el('li'); li.style.setProperty('--c', hex(c)); li.append(el('span', '', a), el('span', '', String(b))); return li; })); }
const aid = s => { if (game && !game.relay) { game.aid = Math.max(game.aid, s); sound.play('aid'); } };
const net = {
  status: () => netLabel(true),
  join: p => hud.feed(`${p.name} jumped in`),
  part: p => hud.feed(`${p.name} left`),
  move: p => { if (cur && p.scene === cur.i) hud.feed(`${p.name} is in this scene`); },
  aid: p => { aid(T.aidS); hud.tell(`${p?.name || 'Another jumper'} lends you focus`); },
  surge: () => { if (!game) return; aid(R.surgeMs / 1000); game.add(100, 'Focus surge'); hud.banner('Shared focus', 'Focus surge', 'Longer jumps for everyone', 2.6); },
  event: (k, p) => { if (!game) return; if (k === EV.here) { p.call = performance.now() + 4000; hud.tell(`${p.name}: over here!`); sound.play('aid', 0.5); } else if (k === EV.cheer && game.relay) hud.feed(`${p.name} cheers`); },
  jumped: (p, a, b) => { if (view.peers.includes(p)) { view.peerJump(p, a, b); sound.play('jump', 0.25, 1.2); } },
};

function warmNext(g) {
  if (!voiced()) return;
  if (g.cues.length) sound.warm(g.cues.slice(0, 2));
  const f = g.stack.at(-1); if (!f) return;
  const out = [];
  for (const s of f.body.slice(f.i, f.i + 10)) { if (s.t) out.push(s); else if (s.cues?.length) out.push(s.cues[0]); if (out.length > 1) break; }
  sound.warm(out);
}
let later = [];
function onEvents(g, evs) {
  for (const e of evs) {
    if (e.type === 'layout') { later = []; swap(g); continue; }
    if (swapping) later.push(e); else view.handle(g, e);
    hud.handle(g, e);
    switch (e.type) {
      case 'jump': if (e.a.me) { link.deed(1); input.rumble(0.2, 40); } break;
      case 'pick': case 'deliver': case 'perfect': link.deed(1); break;
      case 'took': case 'caught': input.rumble(0.5, 90); break;
      case 'task': input.latch.clear(); keep(); warmNext(g); break;
      case 'taskDone': link.deed(2); input.latch.clear(); break;
      case 'arrive': case 'marked': case 'grab': input.latch.clear(); break;
      case 'line': case 'cue': g.heard.push(e.l); warmNext(g); if (keptT > T.autosaveS) keep(); break;
      case 'choice': keep(); break;
      case 'done': finish(); break;
      case 'lost': input.rumble(0.7, 140); if (!AUTO && e.n >= T.skipAfter) { result = { won: false, score: 0, why: e.why }; endT = 0; } break;
      case 'stunned': input.rumble(0.7, 140); break;
      case 'sfx': if (e.name === 'boom' || e.name === 'thunder' || e.name === 'hit') input.rumble(0.6, 160); break;
      case 'rescued': if (e.mine) { input.rumble(0.4, 80); link.emit(EV.cheer); } break;
      case 'roundOver': roundOver(e); break;
      case 'round': if (result) closeResult(); break;
    }
  }
}

// ---------------------------------------------------------------- loop
function adapt(raw) {
  if (prefs.quality !== 'auto' || params.has('q')) return;
  perf.t += raw; perf.n++; if (perf.t < 3) return;
  const fps = perf.n / perf.t, R_ = view.R; perf.t = perf.n = 0;
  let d = R_.dyn;
  if (fps < 38 && d > 0.6) { d = Math.max(0.6, d - 0.1); perf.good = 0; }
  else if (fps > 56 && d < 1 && ++perf.good > 3) { d = Math.min(1, d + 0.05); perf.good = 0; }
  if (d !== R_.dyn) { R_.dyn = d; R_.resize(view.w, view.h, devicePixelRatio || 1); }
}
const toWorld = (x, y) => view.world(x, y);

function aim(g) {
  const t = g.task;
  if (!t || g.mode !== 'play' || bot || input.point !== 'aim' || t.noJump) { view.aim = null; return; }
  if (input.padAim) view.aim = g.target(g.p.x + input.padAim.x, g.p.y + input.padAim.y);
  else if (input.hover && input.device === 'keys' && prefs.reticle) { const w = toWorld(input.hover.x, input.hover.y); const q = g.target(w.x, w.y); view.aim = q.why === 'Too close' || q.why === 'Nowhere to land' ? null : q; }
  else view.aim = null;
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.2);
  input.pollPad(dt);
  if (demo && (screen === 'title' || screen === 'ending' || screen === 'select')) {
    stepDemo(demo, dt);
    view.fade = Math.max(0, view.fade - dt * 0.8); view.render(demo, dt); adapt(raw);
    return;
  }
  if (screen !== 'play' || !game) return;
  const g = game, h = T.stepS;
  if (input.zoom) { view.zoom = clamp(view.zoom + input.zoom, 0.7, 1.4); input.zoom = 0; }
  keptT += dt;
  if (holdT > 0) holdT -= dt;
  else if (!swapping) {
    const speed = QUICK ? 4 : g.talk || g.relay ? 1 : prefs.speed * view.scale(dt);
    // keep step with the recorded voice on slow frames
    acc += (QUICK ? Math.min(raw, 0.25) : g.talk ? Math.min(raw, 1) : dt) * speed;
    let n = 0; const maxN = g.talk && !QUICK ? 60 : T.maxSteps * (QUICK ? 12 : 2);
    while (acc >= h - 1e-6 && n++ < maxN && !g.loading) {
      const inp = bot ? bot.think(h) : g.mode === 'play' ? input.read(toWorld, g.p) : NO_INPUT;
      g.tick?.(h);
      g.step(h, inp); acc -= h;
      if (prefs.toggleHold && g.task && input.latch.size && !holds(g.task)) input.latch.clear();
    }
    if (n >= maxN || g.loading) acc = 0;
  }
  giveCd = Math.max(0, giveCd - dt);
  link.update(dt); netT -= dt; if (netT <= 0) { netT = 0.25; netLabel(); }
  const evs = g.events.splice(0);
  onEvents(g, evs); sound.update(g, evs, dt, view.st.look);
  let leaving = false;
  if (result) {
    endT += dt;
    const nx = cur && SCENES[cur.i + 1];
    leaving = !!(result.won && nx && nx.ci === cur.ci);
    if (leaving) { view.fade = Math.min(1, view.fade + dt * (QUICK ? 6 : g.exit ? 3 : 2)); if (endT > (QUICK ? 0.2 : 0.6)) { launch(nx.i); return; } }
    else {
      if (endT > (QUICK ? 0.3 : 0.8) && $('result').hidden) showResult();
      if (!$('result').hidden) {
        result.t += dt; const k = Math.min(1, result.t); $('rscore').textContent = fmt(result.score * (1 - (1 - k) ** 3));
        if (result.relay) { hud.text('rnext', `Next rescue in ${Math.max(0, Math.ceil((R.breakMs - (g.now() - g.w.over)) / 1000))}s`); $('rgo').hidden = g.linked; }
        else if (AUTO && !QUICK && result.t > 4) { onward(); return; }
      }
    }
  }
  if ($('rgo').hidden && !g.relay) $('rgo').hidden = false;
  if (!leaving) view.fade = Math.max(0, view.fade - dt * (g.away || view.fade < 0.6 ? 3 : 1.8));
  syncInput();
  aim(g);
  view.render(g, dt);
  hud.update(g, dt, input.device);
  adapt(raw);
}

// ---------------------------------------------------------------- journal
let reading = null;
function entry(l, n) {
  const e = el('div', 'entry' + (l.w === 'N' ? ' narr' : '')), d = el('div');
  e.style.setProperty('--c', tintOf(l.w));
  if (l.w !== 'N' && nameOf(l.w)) d.append(el('b', '', whoOf(l)));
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
  body.replaceChildren(el('p', 'note', 'Turning the pages…'));
  let ch; try { ch = await loadChapter(c.n); } catch { body.replaceChildren(el('p', 'note', 'This chapter could not be loaded.')); return; }
  if (CHAPTERS[+$('jchap').value] !== c) return;
  body.textContent = '';
  for (const s of chapterScenes(ci)) {
    const sc = ch.scenes[s.si], h = el('h3', '', s.title); h.id = 'j-' + s.key; body.append(h);
    const all = isDone(d, s.i) || journalAll, here = cur?.i === s.i;
    const lines = all ? linesOf(sc) : here ? [...new Set([...linesOf({ steps: sc.steps.slice(0, game.o.from || 0) }), ...game.heard])] : [];
    const notes = all ? [...stepsOf(sc.steps)].filter(x => x.c === 'note') : here ? game.notes : [];
    for (const nt of notes) { const e = el('div', 'fieldnote'); e.append(el('b', '', nt.title), el('p', '', nt.text)); body.append(e); }
    if (lines.length) body.append(...lines.map(l => entry(l, c.n))); else if (!notes.length) body.append(el('p', 'note', 'Not played yet.'));
  }
  if (!journalAll) { const b = el('button', 'more', 'Reveal every page'); b.onclick = () => { journalAll = true; fillJournal(); }; body.append(b); }
  const at = jump && cur && $('j-' + cur.key); body.scrollTop = at ? at.offsetTop - body.offsetTop - 8 : 0;
}
function closeJournal() {
  if (reading) { reading = null; const held = sound.voices.held; sound.say(null); sound.voices.held = held; }
  if (game && !QUICK) sound.voices.use(packOf());
}

// ---------------------------------------------------------------- settings and help
function syncAuto() { $('autobtn').setAttribute('aria-pressed', String(prefs.auto)); if (game && !AUTO) game.auto = prefs.auto; }
function applyPrefs() {
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion }); view.st.flashK = prefs.flash;
  document.documentElement.style.setProperty('--ts', prefs.text);
  sound.apply(); syncAuto();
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
  const choice = (k, label, list, num) => { const s = row(label, el('select')); s.id = 'o-' + k; for (const [v, t] of list) { const op = el('option', '', t); op.value = v; s.append(op); } s.value = prefs[k]; s.onchange = () => setPref(k, num ? +s.value : s.value); };
  o.append(el('h3', '', 'Sound and story'));
  range('voice', 'Voice volume'); range('music', 'Music'); range('sfx', 'Effects'); toggle('muted', 'Mute everything');
  toggle('subs', 'Subtitles'); toggle('captions', 'Captions for sounds'); toggle('auto', 'Advance the story automatically'); range('text', 'Text size', 0.85, 1.4);
  o.append(el('h3', '', 'Play'));
  choice('difficulty', 'Difficulty (from the next scene)', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]));
  choice('speed', 'Game speed', [1, 0.9, 0.8, 0.7, 0.6, 0.5].map(v => [v, `${Math.round(v * 100)}%`]), true);
  toggle('hints', 'Show hints'); toggle('toggleHold', 'Press once instead of holding'); toggle('reticle', 'Show where a click will land');
  o.append(el('h3', '', 'Picture and comfort'));
  choice('quality', 'Graphics quality', LEVELS.map(l => [l, l === 'auto' ? `Automatic (${view.R.auto})` : l === 'min' ? 'Minimal' : l[0].toUpperCase() + l.slice(1)]));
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
  const rows = [['', 'Keyboard and mouse', 'Touch', 'Gamepad'], ['Move', `${k('left')} · ${k('right')}`, 'Left thumb', 'Left stick'], ['Jump', `Click, or ${k('jump')}`, 'Tap the spot, or Jump', 'A (aim with right stick)'],
    ['Jump up or down', `${keyName(prefs.keys.up[0])} / ${keyName(prefs.keys.down[0])} + ${k('jump')}`, 'Tap the ledge', 'Stick + A'], ['Act', k('act'), 'Action button', 'X'], ['Recall (hold)', k('recall'), 'Hold Recall', 'B / RT'],
    ['Walk slowly', k('walk'), 'Tilt gently', 'LT'], ['Jump sites (Relay)', '1 2 3 4', 'Site buttons', 'LB / RB'], ['Choose', '1 2 3 / click', 'Tap', 'D-pad, A'],
    ['Lend focus', k('give'), 'Lend focus', 'Y'], ['Skip dialogue', k('skip'), 'Skip', 'Y'], ['Journal', k('journal'), 'Book icon', 'Back'], ['Pause', k('pause'), 'Pause icon', 'Start']];
  $('helptable').replaceChildren(...rows.map((r, i) => { const tr = el('tr'); tr.append(...r.map(c => el(i ? 'td' : 'th', '', c))); return tr; }));
}

// ---------------------------------------------------------------- wiring
function next() {
  if (!game || screen !== 'play') return;
  if (holdT > 0) { holdT = 0; return; }
  if (game.talk && game.talk.t > T.skipGuardS) game.advance();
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
  else if (a === 'journal') { if (!game.relay) { pause(); openJournal(); } }
  else if (a === 'give') give();
  else if (a === 'focus') moveFocus(i);
  else if (a === 'site') { if (game.relay) { for (let n = 0; n < 4; n++) { sitePick = (sitePick + i + 4) % 4; if (game.w.sites & (1 << sitePick)) { input.site = sitePick; break; } } } }
  else if (a === 'next') {
    if (input.mode === 'menu') { (document.activeElement?.closest?.('#result') ? document.activeElement : $('rgo')).click(); return; }
    if (game.ask) { const bs = buttons(); if (bs.includes(document.activeElement)) document.activeElement.click(); else bs[0]?.focus(); return; }
    next();
  } else if (a === 'skip') { if (game.talk) { holdT = 0; game.skipTalk(); } }
  else if (a === 'pick' && game.ask) game.choose(i);
}

function bindUi() {
  const on = (id, f) => { $(id).onclick = e => { sound.play('click'); f(e); }; };
  on('play', () => launch(resumeAt(progress.data), progress.data.step));
  on('chapters', () => openSelect()); on('relay', launchRelay); on('erelay', launchRelay);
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
  // prompts can be pressed and held with the mouse too
  for (const a of ['act', 'recall', 'jump']) {
    const b = $('p-' + a);
    b.addEventListener('pointerdown', e => { if (screen !== 'play') return; e.preventDefault(); input.capture_(b, e); input.press(a, input.touch.held); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => input.touch.held.delete(a));
    b.addEventListener('click', e => { if (e.detail === 0 && screen === 'play') input.tap(a); });
  }
  hud.onPick = i => { if (screen === 'play') { sound.play('click'); game?.choose(i); } };
  hud.onSite = i => { if (screen === 'play') input.site = i; };
  hud.nameFor = by => (by <= -2 ? crewName(-2 - by) : link.peers.get(by)?.name);
  hud.voiced = l => voiced() && !!sound.c && sound.voices.has(l);
  input.onMenu = menu; input.onDevice = () => syncInput();
  const suspend = () => { input.clear(); if (!AUTO) pause(); else link.leave(); };
  addEventListener('pagehide', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else { last = performance.now(); if (AUTO && game && prefs.live && screen === 'play') link.attach(game, cur ? cur.i : 0); } });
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
    catch (e) { console.warn(e); return fail('Jumper needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  $('scene').dataset.quality = view.R.level;
  view.lean = !TRAILER && (coarse || navigator.maxTouchPoints > 1 || params.has('lean'));
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); keep(); fail('The graphics context was lost. Reload to continue; your progress is saved.'); });
  hud = new Hud(view, prefs); hud.taught = new Set(); input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  sound = new Sound(prefs); link = new Link(net);
  view.onThunder = () => { if (screen === 'play') sound.play('thunder', 0.5); };
  view.onSplash = () => sound.play('splash', 0.5, 1.3);
  view.voice = () => { const m = sound.voices.mouth(); const l = (game?.talk || game?.cue)?.l; return m !== null ? m : voiced() && sound.c && l && sound.voices.has(l) ? 0 : null; };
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
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('jumper', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  const direct = sceneById(params.get('scene') || '');
  if (direct) launch(direct.i, +params.get('step') || 0); else if (params.has('relay')) launchRelay(); else { toTitle(); loading(false); }
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [MODES.story]: 'Best scene score', [MODES.relay]: 'Best Rescue Relay' }, describe, apply: refresh, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.JUMPER = { get game() { return game; }, get scene() { return cur; }, get demo() { return demo; }, get screen() { return screen; }, get progress() { return progress.data; }, view, hud, input, link, prefs, sound, launch, launchRelay, T, FEEL, SCENES, Bot };
}
boot();
