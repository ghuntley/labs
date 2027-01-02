// Boot, screens and the main loop.
import { T, W, CLASSES, CID, DIFF } from '../core/tuning.js';
import { Chapter, autopilot, lineTime } from '../core/story.js';
import { War, announce } from '../core/war.js';
import { ARENAS, TEAMS } from '../core/arenas.js';
import { CALLS as ORDERS } from '../core/skirmish.js';
import { CHAPTERS, SPEAKERS, CALLS } from '../story/script.js';
import * as S from '../core/save.js';
import { targetOf, turn, level, aimFor, pull } from '../core/pilot.js';
import { len, fwd, dist, clamp, add } from '../core/math.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link } from './live.js';
import { Sound } from './audio.js';
import { envOf, castOf, WAR_CAST } from './scene.js';
import { Vista, VISTA_CAST } from './vista.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: an autopilot plays a shortened run for automated tests. Nothing is recorded.
const QUICK = params.has('quick');
const AUTO = QUICK || params.has('autoplay');
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));
const chName = n => (n ? `Chapter ${n}` : 'Prologue');

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'integral-trees.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', relief: 'auto', dof: 1, music: 0.6, sfx: 0.8, voice: 1, muted: false, subs: true, subSize: 1, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.2 : 1, fov: T.fov, rumble: true,
  invert: false, sens: 1, toggle: false, autoFire: true, assist: true, autoLevel: coarse, third: false, first: false, diff: 'normal', hints: true, arena: 0, cls: 'medium', side: 0, bots: 'normal', keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k])) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
if (!['auto', 'on', 'off'].includes(prefs.relief)) prefs.relief = 'auto';
if (!ARENAS[prefs.arena]) prefs.arena = 0;
if (!CLASSES[prefs.cls]) prefs.cls = 'medium';
if (!DIFF[prefs.diff]) prefs.diff = 'normal';
if (!DIFF[prefs.bots]) prefs.bots = 'normal';
if (prefs.side !== 1) prefs.side = 0;
prefs.fov = clamp(prefs.fov, 60, 100);
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

// ---------------------------------------------------------------- progress
const describe = d => `${S.countDone(d)}/${S.CHAPTER_COUNT} chapters · ${chName(Math.min(d.ch, 22))}: ${CHAPTERS[Math.min(d.ch, 22)].title}` + (d.wars ? ` · ${d.wins}/${d.wars} battles won` : '');
let progress = { data: S.blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };
const loreKeys = (d, n) => CHAPTERS[n].lore.filter((_, i) => d.lore[n] & (1 << i)).map(l => `${n}.${l.id}`);
const loreBits = c => CHAPTERS[c.n].lore.reduce((m, l, i) => m | (c.lore.has(`${c.n}.${l.id}`) ? 1 << i : 0), 0);

// ---------------------------------------------------------------- state
let view, hud, input, sound, link;
let ch = null, war = null, demo = null, screen = 'loading', live = false;
let acc = 0, last = 0, runId = 0, busy = false, shown = null, goal = '', stopT = 0, slowT = 0, endT = -1, taught = {}, lineOK = false, lineT = 0, target = null, sway = [0, 0], callI = 0, perf = { t: 0, n: 0, good: 0 }, changes = 0, lastCall = 0;

function loading(on, kicker, text, blurb = '', f = 0.3) {
  const l = $('loading');
  if (on) { $('loadkicker').textContent = kicker; $('loadtext').textContent = text; $('loadblurb').textContent = blurb; $('loadbar').style.setProperty('--v', f); l.hidden = false; l.classList.remove('done'); document.body.dataset.loading = '1'; }
  else { $('loadbar').style.setProperty('--v', 1); l.classList.add('done'); delete document.body.dataset.loading; setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 450); }
}
const loadAt = f => $('loadbar').style.setProperty('--v', f);
function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }

// Loads run one after another; a superseded one is skipped.
let chain = Promise.resolve();
function loadScene(w, env, cast = []) {
  const key = w.id + '/' + env;
  busy = true;
  const job = chain.then(async () => {
    await Promise.all([view.load(w, env), view.preload(cast)]);
    shown = { key, w };
  });
  chain = job.catch(() => {});
  return job;
}

const SCREENS = { title: 'title', chapters: 'chaptermenu', warmenu: 'warmenu', journal: 'journalmenu', paused: 'pausemenu', result: 'result' };
function show(name) {
  screen = name; document.body.dataset.screen = name; document.body.dataset.mode = ch ? 'story' : war ? 'war' : '';
  for (const [k, id] of Object.entries(SCREENS)) $(id).hidden = k !== name;
  const playing = name === 'play';
  $('hud').hidden = !(playing || name === 'paused');
  if ($('hud').hidden) hud?.clear();
  input.enabled = playing; input.clear();
  if (!playing) { input.unlock(); sound.update(null, [], 0); }
  netLabel();
  syncTouch();
}
function syncTouch() {
  const t = input.device === 'touch'; document.body.classList.toggle('touch', t);
  const on = t && screen === 'play';
  $('touch').hidden = !on; $('quick').hidden = !on;
  $('q-skip').hidden = !ch; $('q-call').hidden = !war;
  hud?.arrange();
}
const focus = id => { if (!coarse) $(id)?.focus({ preventScroll: true }); };

// ---------------------------------------------------------------- title
async function toTitle() {
  const id = ++runId; link.leave(); sound.hush(); ch = war = null; endT = -1; busy = false;
  progress.menu(); refresh(); show('title'); sound.score('theme'); focus('play');
  if (!demo || shown?.w !== demo.w) {
    const d = new Vista();
    demo = null;
    try { await loadScene(d.w, d.w.env, VISTA_CAST); } catch (e) { console.warn(e); }
    if (id !== runId) return;
    busy = false; demo = d; view.fade = 1;
  }
}
function drawDemo(dt) {
  if (!demo || busy) return;
  demo.step(dt);
  const k = demo.cam(innerWidth / innerHeight);
  view.look(k.p, k.at, k.fov);
  view.vel = [0, 0, 0]; view.fade = Math.max(0, view.fade - dt * 1.2);
  view.draw(demo.sim, 1, dt, { aperture: 0 });
}
function refresh() {
  const d = progress.data, n = Math.min(d.ch, 22), on = S.started(d);
  $('playlabel').textContent = on ? 'Continue' : 'Begin the story';
  $('playsub').textContent = on ? `${chName(n)}: ${CHAPTERS[n].title}` + (d.beat ? ` · part ${d.beat + 1} of ${CHAPTERS[n].beats.length}` : '') : '23 fully voiced chapters';
  $('chsub').textContent = S.countDone(d) ? `${S.countDone(d)} of 23 finished` : 'Choose where to start';
  $('record').textContent = on || d.wars ? describe(d) : '';
  if (screen === 'chapters') buildChapters();
}
function buildChapters() {
  const d = progress.data, box = $('chlist'); box.replaceChildren();
  for (const c of CHAPTERS) {
    const b = document.createElement('button'); b.className = 'ch' + (S.isDone(d, c.n) ? ' done' : '') + (S.started(d) && d.ch === c.n ? ' here' : ''); b.dataset.ch = c.n;
    b.innerHTML = '<span class="num"></span><b></b><small></small>';
    b.children[0].textContent = S.isDone(d, c.n) ? '✓' : c.n; b.children[1].textContent = c.title; b.children[2].textContent = c.blurb;
    b.onclick = () => { sound.play('ui'); startChapter(c.n); };
    box.append(b);
  }
}
function buildJournal() {
  const d = progress.data, box = $('jlist'); box.replaceChildren();
  let got = 0, all = 0;
  const head = document.createElement('p'); head.className = 'lead'; box.append(head);
  for (const c of CHAPTERS) {
    if (!c.lore.length) continue;
    const h = document.createElement('h3'); h.textContent = `${chName(c.n)}: ${c.title}`; box.append(h);
    c.lore.forEach((l, i) => {
      all++; const has = d.lore[c.n] & (1 << i); if (has) got++;
      const e = document.createElement('div'); e.className = 'entry' + (has ? '' : ' lost');
      const b = document.createElement('b'); b.textContent = has ? l.title : 'Undiscovered'; e.append(b);
      if (has) { const p = document.createElement('p'); p.textContent = (SPEAKERS[l.line[0]] ? SPEAKERS[l.line[0]] + ': ' : '') + l.line[1]; e.append(p); }
      box.append(e);
    });
  }
  head.textContent = `${got} of ${all} records found. Look for faint golden glints off the main path.`;
}
function cards(box, items, cur, pick) {
  box.replaceChildren();
  for (const [v, name, blurb] of items) {
    const b = document.createElement('button'); b.setAttribute('aria-pressed', String(v === cur)); b.dataset.v = v;
    const t = document.createElement('b'); t.textContent = name; b.append(t);
    if (blurb) { const s = document.createElement('small'); s.textContent = blurb; b.append(s); }
    b.onclick = () => { sound.play('ui'); for (const o of box.children) o.setAttribute('aria-pressed', String(o === b)); pick(v); };
    box.append(b);
  }
}
const setPref = k => v => { prefs[k] = v; savePrefs(); };
function buildWar() {
  cards($('arenas'), ARENAS.map((a, i) => [i, a.name, a.blurb]), prefs.arena, setPref('arena'));
  cards($('classes'), CID.map(k => [k, CLASSES[k].name, `${CLASSES[k].blurb} ${CLASSES[k].kit.map(w => W[w].name).join(', ')}.`]), prefs.cls, setPref('cls'));
  cards($('sides'), TEAMS.map((t, i) => [i, t.name, i ? 'Disciplined bowmen of the oldest power in the sky.' : 'Free riders of the cotton-candy jungle.']), prefs.side, setPref('side'));
  cards($('levels'), Object.entries(DIFF).map(([k, d]) => [k, d.name]), prefs.bots, setPref('bots'));
}

// ---------------------------------------------------------------- story
async function startChapter(n, beat = 0, score = 0) {
  const id = ++runId; link.leave(); sound.hush(); war = demo = null; ch = null; endT = -1;
  const C = CHAPTERS[n];
  show('loading'); loading(true, chName(n), C.title, C.blurb, 0.15);
  if (QUICK && !params.has('ch')) beat = C.beats.length - 1;
  const c = new Chapter(n, { diff: prefs.diff, beat, score, lore: loreKeys(progress.data, n), quick: QUICK, dur: l => sound.len(l[2]) });
  try {
    const voices = QUICK ? null : Promise.race([sound.voices.use(n), new Promise(r => setTimeout(r, 12000))]);
    await loadScene(c.w, envOf(c), castOf(n)); loadAt(0.7);
    await voices;
  } catch (e) { console.warn(e); if (id === runId) fail('This chapter failed to load. Check your connection and try again.'); return; }
  if (id !== runId) return;
  ch = c; busy = false; begin();
  progress.start(S.BOARDS.story);
  hud.banner(C.title, chName(n), '', 4);
  handleStory(c.events.splice(0));
  if (n + 1 < CHAPTERS.length && !QUICK) setTimeout(() => { if (id === runId) sound.voices.load(n + 1); }, 60000);
}
function begin() {
  hud.reset(); acc = 0; stopT = 0; slowT = 0; target = null; view.fade = 1; view.hurt = 0; view.cam.fov = prefs.fov;
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  loading(false); show('play'); last = performance.now();
  if (!AUTO) input.lock();
}
function saveStory() { if (ch && !AUTO && ch.state !== 'done') progress.checkpoint(S.bookmark(progress.data, ch.n, ch.i, ch.score, loreBits(ch))); }

async function recut() {
  const id = runId, c = ch, key = c.w.id + '/' + envOf(c);
  if (shown?.key === key) { view.clearEnts(); view.fx.emitters = view.fx.emitters.filter(e => e.scene); shown.w = c.w; view.w = c.w; view.fade = 1; return; }
  loading(true, chName(c.n), c.ch.title, '', 0.5);
  try { await loadScene(c.w, envOf(c)); } catch (e) { console.warn(e); if (id === runId) fail('This scene failed to load. Check your connection and try again.'); return; }
  if (id !== runId) return;
  busy = false; view.fade = 1; loading(false); last = performance.now(); acc = 0;
}

const HINTS = {
  look: ['Move the mouse to look around. Hold your gaze on each marker.', 'Drag on the right side of the screen to look. Hold your gaze on each marker.', 'Look with the right stick.'],
  fire: ['Click to fire.', 'Tap Fire.', 'RT to fire.'],
  move: ['<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to move, <kbd>Space</kbd> to rise, <kbd>C</kbd> to sink.', 'Use the left stick to move. The arrows rise and sink.', 'Left stick moves. A rises, B sinks.'],
  jet: ['Hold <kbd>Shift</kbd> to jet. Speed you build carries on after you let go.', 'Hold Jet to build speed.', 'Click the left stick to jet.'],
  hook: ['Aim at the marker and hold right click or <kbd>R</kbd> to throw your line.', 'Aim at the marker and hold Line.', 'Aim and hold LT to throw your line.'],
  dash: ['<kbd>V</kbd> dashes clear of an attack.', 'Tap Dash to dodge.', 'Click the right stick to dash.'],
  skim: ['Fly fast and close to the bark to skim: more speed, faster jets.', 'Fly fast and close to the bark to skim.', 'Fly fast and close to the bark to skim.'],
  drift: ['Hold <kbd>X</kbd> to drift without braking.', 'Let go of the stick and your speed carries you on.', 'D-pad down to drift.'],
  roll: ['<kbd>Q</kbd> and <kbd>E</kbd> roll. <kbd>L</kbd> levels you out.', 'Use the curved arrows to roll.', 'LB and RB roll.'],
  war: ['<kbd>Shift</kbd> jets, right click throws a line, <kbd>4</kbd>–<kbd>8</kbd> call orders, <kbd>T</kbd> changes view.', 'Steal the enemy standard. Hold Jet to build speed.', 'Steal the enemy standard.'],
  stuck: ['Stuck? You can skip this moment from the pause menu.', 'Stuck? You can skip this moment from the pause menu.', 'Stuck? Skip this moment from the pause menu.'],
};
function teach(k, force) {
  if (!HINTS[k] || !prefs.hints || AUTO || (taught[k] > 1 && !force)) return;
  taught[k] = (taught[k] || 0) + 1;
  hud.hint(HINTS[k][input.device === 'touch' ? 1 : input.device === 'pad' ? 2 : 0], 9);
}

function handleStory(evs) {
  const c = ch;
  for (const e of evs) {
    switch (e.k) {
      case 'scene': if (e.fresh && shown?.w !== c.w) { sound.hush(); recut(); } break;
      case 'beat': goal = e.goal; c.taught = ''; saveStory(); document.body.dataset.beat = e.id; break;
      case 'goal': goal = e.goal; break;
      case 'line': sound.say(e.line.v); if (sound.ctx) sound.voices.warm(sound.ctx, c.queue.slice(0, 2).map(l => ({ v: l[2] }))); break;
      case 'hush': sound.hush(); break;
      case 'lore': hud.feed(`Record found: ${e.title}`, 'gold'); saveStory(); break;
      case 'note': hud.feed(e.text, 'gold'); break;
      case 'fled': hud.feed('Driven off', 'good'); if (c.boss?.id === e.id) slowT = T.slowmoS; break;
      case 'fx': view.beat.event(e); break;
      case 'dead': input.rumble(1, 300); break;
      case 'done': finishStory(); break;
    }
  }
}
function finishStory() {
  const c = ch, score = Math.min(S.LIMITS.score, Math.max(0, Math.floor(c.score)));
  if (!AUTO) progress.finish(score > 0 && !c.skipped ? score : null, S.finishChapter(progress.data, c.n, score, loreBits(c)));
  const next = CHAPTERS[c.n + 1], found = c.ch.lore.filter((_, i) => loreBits(c) & (1 << i)).length;
  result({ kicker: `${chName(c.n)} complete`, title: c.ch.title, score, stats: [['Time', `${Math.floor(c.time / 60)}:${String(Math.floor(c.time % 60)).padStart(2, '0')}`], ['Foes overcome', c.kills], ['Falls', c.deaths], ...(c.ch.lore.length ? [['Records', `${found} / ${c.ch.lore.length}`]] : [])],
    next: next ? `Next: ${next.title}. ${next.blurb}` : 'The story is told. The Smoke Ring turns on, and Kendy waits.', go: next ? 'Next chapter' : 'To the skirmish',
    then: () => (next ? startChapter(c.n + 1) : toTitle().then(() => { buildWar(); show('warmenu'); })) });
  sound.play('victory', 0.7);
}
let after = null;
function result(r) {
  $('rkicker').textContent = r.kicker; $('rtitle').textContent = r.title; $('rscore').textContent = fmt(r.score); $('result').dataset.score = r.score;
  $('rstats').replaceChildren(...r.stats.flatMap(([k, v]) => { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; return [a, b]; }));
  $('rnext').textContent = r.next; $('rgolabel').textContent = r.go; after = r.then;
  show('result'); focus('rgo');
}

// ---------------------------------------------------------------- skirmish
async function startWar(isLive) {
  const id = ++runId; link.leave(); sound.hush(); ch = demo = null; war = null; endT = -1; live = isLive && !AUTO;
  const A = ARENAS[prefs.arena];
  show('loading'); loading(true, 'Skirmish', A.name, A.blurb, 0.2);
  const w = new War({ arena: prefs.arena, cls: prefs.cls, team: prefs.side, diff: prefs.bots, ...(QUICK ? { seed: 5, length: 6 } : {}) });
  try { await Promise.all([loadScene(w.m.w, w.m.w.env, WAR_CAST), QUICK ? null : Promise.race([sound.voices.use('war'), new Promise(r => setTimeout(r, 5000))])]); }
  catch (e) { console.warn(e); if (id === runId) fail('The battlefield failed to load. Check your connection and try again.'); return; }
  if (id !== runId) return;
  war = w; busy = false; changes = w.changes; begin(); enterWar();
  if (live) link.attach(w);
  teach('war');
}
function enterWar() {
  endT = -1; progress.start(S.BOARDS.war); sound.score('war');
  hud.banner(ARENAS[war.arenaI].name, war.mirror ? 'Live battle' : TEAMS[war.me.team].name, '', 3);
  call(TEAMS[war.me.team].call + 'start', true);
}
function call(k, force) {
  const l = CALLS[k]; if (!l) return;
  const now = performance.now(); if (!force && now - lastCall < 2500) return;
  lastCall = now; sound.say(l[2]); hud.sub(SPEAKERS[l[0]], l[1], sound.len(l[2]) || lineTime(l));
}
function netLabel() {
  const el = $('net'); el.hidden = !war; if (!war) return;
  const s = !live ? 'Offline' : war.mirror ? `Live · ${war.humans} players` : { live: 'Live · waiting for rivals', connecting: 'Connecting…', retrying: 'Reconnecting…', off: 'Offline' }[link.status];
  if (el.textContent !== s) { el.textContent = s; el.classList.toggle('live', war.mirror || link.status === 'live'); document.body.dataset.net = war.mirror ? 'shared' : link.status; }
}
async function syncWar() {
  if (war.changes === changes) return;
  changes = war.changes; const id = runId, w = war;
  hud.reset();
  if (shown?.w !== w.m.w) {
    loading(true, 'Skirmish', ARENAS[w.arenaI].name, '', 0.5);
    try { await loadScene(w.m.w, w.m.w.env); } catch (e) { console.warn(e); if (id === runId) fail('The battlefield failed to load.'); return; }
    if (id !== runId) return;
    busy = false; loading(false); last = performance.now();
  } else view.clearEnts();
  view.fade = 1; enterWar();
  if (screen === 'result') { show('play'); input.lock(); }
}
function handleWar(evs) {
  const w = war, me = w.me, sim = w.sim;
  for (const e of evs) {
    const a = announce(e, me.team);
    if (a) {
      if (a[1] && e.k !== 'over') { if (e.k === 'flag' && (e.a === 'cap' || e.a === 'take')) hud.banner(a[1], '', a[2], 2.5); else hud.feed(a[1], a[2]); }
      if (a[0]) call(a[0], e.k !== 'call' || e.id === me.id);
    }
    if (e.k === 'kill') {
      const v = sim.get(e.id), k = sim.get(e.by);
      if (v && !v.struct) { hud.kill(k, v, e.direct ? 'direct' : ''); if (k === me && v !== me) { hud.feed(e.direct ? 'Direct hit! +50' : 'Downed +25', 'good'); if (Math.random() < 0.3) call(TEAMS[me.team].call + 'kill'); } if (v === me && k && k !== me) hud.feed(`Downed by ${k.name}`, 'bad'); }
    }
    if (e.k === 'over' && endT < 0) {
      endT = 0; const won = e.winner === me.team;
      hud.banner(e.winner < 0 ? 'Draw' : won ? 'Victory' : 'Defeat', ARENAS[w.arenaI].name, won ? 'good' : 'bad', 3);
      const score = clamp(Math.floor(me.score), 0, S.LIMITS.score);
      if (!AUTO) progress.finish(score > 0 ? score : null, S.finishWar(progress.data, { won, kills: me.kills, caps: w.caps }));
      w.result = { kicker: `${ARENAS[w.arenaI].name} · ${w.m.score[0]} – ${w.m.score[1]}`, title: e.winner < 0 ? 'A draw' : won ? 'Victory' : 'Defeat', score,
        stats: [['Captures', w.caps], ['Foes downed', me.kills], ['Falls', me.deaths]], next: w.mirror ? 'The next live battle begins shortly.' : `Next: ${ARENAS[(w.arenaI + 1) % 3].name}`,
        go: w.mirror ? 'Stay for the next battle' : 'Next battle', then: () => { if (war !== w) return; if (!w.mirror) { prefs.arena = (w.arenaI + 1) % 3; savePrefs(); startWar(live); } else { show('play'); input.lock(); } } };
    }
  }
}

// ---------------------------------------------------------------- shared flow
function pause() {
  if (screen !== 'play') return;
  $('storyopts').hidden = !ch; $('waropts').hidden = !war;
  if (ch) { saveStory(); sound.hold(true); $('pausenote').textContent = `${chName(ch.n)}: ${ch.ch.title}. ${goal}`; $('quit').firstChild.textContent = 'Save and leave'; }
  if (war) {
    const shared = war.mirror; link.leave(); sound.hush();
    $('pausenote').textContent = shared ? 'The battle goes on without you. Resume to rejoin.' : ARENAS[war.arenaI].name; $('quit').firstChild.textContent = 'Leave battle';
    cards($('pclasses'), CID.map(k => [k, CLASSES[k].name]), war.cls, k => { war.setClass(k); prefs.cls = k; savePrefs(); });
    cards($('pcalls'), ['Attack', 'Defend', 'Help me', 'On my way', 'Nice shot'].map((t, i) => [i, t]), -1, i => { resume(); war.order(i); });
    buildBoard();
  }
  show('paused'); focus('resume');
}
function buildBoard() {
  const box = $('board'); box.replaceChildren();
  for (const t of [0, 1]) {
    const tb = document.createElement('table'); tb.innerHTML = `<tr><th class="t${t}">${TEAMS[t].short}</th><th>Downed</th><th>Falls</th><th>Score</th></tr>`;
    for (const p of war.m.players.filter(p => p.team === t).sort((a, b) => b.score - a.score)) { const r = tb.insertRow(); if (p === war.me) r.className = 'me'; for (const v of [p.name, p.kills, p.deaths, p.score]) r.insertCell().textContent = v; }
    box.append(tb);
  }
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0;
  if (ch) sound.hold(false);
  if (war && live) link.attach(war);
  if (!AUTO) input.lock();
}

// ---------------------------------------------------------------- control
const third = me => !me.def.fixed && (prefs.third || !!me.def.carm) && !(me.def.carm && prefs.first);
function control(sim, me, dt) {
  const touchy = input.device !== 'keys';
  const w = W[me.kit[me.wi]];
  const zoom = input.on('zoom') && !!w;
  target = me.alive && w ? targetOf(sim, me, touchy ? T.assistConeDeg * 1.4 : 4) : null;
  if (target && !sim.w.clear(me.p, target.p) && !target.shootable) target = null;
  const help = prefs.assist && T.on.assist;
  const slow = (zoom ? 0.5 : 1) * (help && touchy && target ? T.assistSlow : 1);
  const [yaw, pitch, roll] = input.look(dt, slow);
  if (me.alive && !AUTO) {
    turn(me, yaw, pitch, roll);
    sway[0] = clamp(sway[0] + yaw * 0.3, -0.03, 0.03); sway[1] = clamp(sway[1] - pitch * 0.3, -0.03, 0.03);
    if (input.on('level')) level(me, dt, sim.w.up, 4);
    else if (prefs.autoLevel && !roll && !ch?.active.some(t => t.t === 'spin')) level(me, dt, sim.w.up, 0.8);
    if (help && touchy && target && (me.in.fire || yaw || pitch)) pull(sim, me, target, dt, input.device === 'touch' ? 1 : 0.7);
  }
  if (input.take('cam')) { if (me.def.carm) prefs.first = !prefs.first; else prefs.third = !prefs.third; savePrefs(); }
  if ((lineT -= dt) <= 0) { lineT = 0.15; lineOK = me.alive && !me.noLine && (!me.fixed || me.lineFromRest) && !me.line && !!sim.aimLine(me, fwd(me.q)); }
  return zoom;
}
function drive(sim, me) {
  const I = me.in; input.write(I);
  const touchy = input.device !== 'keys', w = W[me.kit[me.wi]];
  if (input.device === 'touch' && prefs.autoFire && target && w && !I.fire && !target.shootable && dist(me.p, target.p) < Math.min(160, w.speed * w.life * 0.9)) I.fire = true;
  // on touch the line stays hooked until tapped again
  if (input.device === 'touch') {
    if (I.line && !me.tapLine) me.latch = !me.latch;
    me.tapLine = I.line; if (me.latch && !me.line && me.wasLine) me.latch = false; me.wasLine = !!me.line;
    if (me.latch && !me.line && me.lineCd > 0.2 && !me.lineHeld) me.latch = false;
    I.line = !!me.latch;
  }
  const eye = view.third ? view.cam.p : null;
  I.aim = I.fire || me.buf > 0 ? aimFor(sim, me, target, prefs.assist ? (touchy ? 6 : T.assistBendDeg * 0.5) : 0, eye) : null;
}

function onSim(evs, sim) {
  const me = sim.me;
  for (const e of evs) {
    view.onEvent(e, sim);
    if (e.k === 'hit' && e.by === me.id && e.id !== me.id) { hud.hit(e.direct ? 1 : 0); if (e.direct && T.on.hitStop) stopT = T.hitStopS; }
    else if (e.k === 'hurt') { if (e.id === me.id) { hud.hurt(e.from); input.rumble(0.5, 120); } else if (e.by === me.id) hud.hit(e.direct ? 1 : 0); }
    else if (e.k === 'kill' && e.by === me.id && e.id !== me.id) { hud.hit(2); if (T.on.hitStop && (e.r > 1 || sim.mode === 'war') && !sim.get(e.id)?.task) stopT = T.killStopS; if (ch?.boss?.id === e.id) slowT = T.slowmoS; input.rumble(0.6, 100); }
    else if (e.k === 'refuse' && e.id === me.id) { const t = { line: 'Nothing in reach for your line', jet: 'Jets recharging', ammo: 'Out of ammunition', dash: '' }[e.why]; if (t) hud.feed(t); }
  }
}
function bed(me, env) {
  const sp = len(me.v), inside = env?.mode === 'in', out = env?.mode === 'out' || view.w?.id === 'cabin';
  return { wind: out ? 0 : (inside ? 0.03 : 0.06 + (env?.wind > 2 ? 0.08 : 0)) + clamp((sp - 10) / 70, 0, 0.35), burn: me.jetting && me.alive ? 0.22 : me.def.carm && sp > 5 ? 0.08 : 0, hum: out || me.def.carm ? 0.1 : 0 };
}
const useKey = () => (input.device === 'touch' ? '' : input.device === 'pad' ? '<kbd>X</kbd>' : `<kbd>${keyName(prefs.keys.use[0])}</kbd>`);
function touchNeeds(me) {
  if (input.device !== 'touch') return;
  const move = !me.fixed, need = { move, fire: me.kit.length > 0, swap: me.kit.length > 1, line: !me.noLine && (move || !!me.lineFromRest) };
  const use = ch ? !!ch.prompt && !ch.prompt.info : war.canBoard();
  const spin = !!ch?.active.some(t => t.t === 'spin'), roll = spin || (move && (!prefs.autoLevel || ch?.hint === 'roll'));
  const key = Object.values(need).join() + use + !!me.def.fixed + roll + (spin ? 's' : '');
  if (key === touchNeeds.k) return; touchNeeds.k = key;
  for (const b of document.querySelectorAll('#touch [data-need]')) b.hidden = !need[b.dataset.need];
  $('t-use').hidden = !use; $('t-use').firstChild.textContent = war ? (me.ship ? 'Leave' : 'Board') : ch.prompt?.work ? 'Go' : 'Use';
  $('touch').classList.toggle('fixed', !move); $('q-cam').hidden = !!me.def.fixed;
  document.body.classList.toggle('spin', spin); document.body.classList.toggle('roll', roll); document.body.classList.toggle('fixed', !move);
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.1);
  input.pollPad();
  if (demo && !ch && !war) { if (screen === 'title' || screen === 'warmenu' || screen === 'chapters' || screen === 'journal') { drawDemo(dt); adapt(raw); } return; }
  if (war) { link.update(dt); netLabel(); if (war.changes !== changes && !busy) syncWar(); }
  if (busy) return;
  if (screen === 'result' && war?.mirror) { war.step(dt); war.sim.events.length = 0; }
  if (screen !== 'play') return;
  const sim = ch ? ch.sim : war.sim, me = sim.me; if (!me) return;
  const zoom = control(sim, me, dt);
  if (ch && input.take('skip')) ch.skipLine();
  if (war) for (let i = 0; i < ORDERS.length; i++) if (input.take('c' + i)) war.order(i);

  let sdt = dt;
  if (stopT > 0) { stopT -= dt; if (!war?.mirror) sdt = dt * 0.1; }
  else if (slowT > 0) { slowT -= dt; if (ch) sdt = dt * T.slowmoScale; }
  const h = 1 / T.stepHz, mul = QUICK ? 3 : 1;
  acc += sdt * mul; let n = 0; const evs = [], cev = [];
  while (acc >= h && n < T.maxSteps * mul) {
    acc -= h; n++;
    if (ch) {
      if (AUTO) { autopilot(ch, h); ch.sim.god = true; } else drive(ch.sim, ch.me);
      ch.sim.step(h);
      evs.push(...ch.sim.events.splice(0)); cev.push(...ch.events.splice(0));
      if (ch.state === 'dead' && ch.deadT > 2.5) { ch.retry(); cev.push(...ch.events.splice(0)); }
      if (ch.sim !== sim || ch.state === 'done') break;
    } else {
      if (AUTO) { me.ri = 0; me.role = 'cap'; war.m.bot(sim, me, h, me.brain); } else drive(sim, me);
      war.step(h);
      evs.push(...sim.events.splice(0));
      if (war.sim !== sim) break;
    }
  }
  if (n >= T.maxSteps * mul) acc = 0;
  onSim(evs, sim);
  sound.update(sim, ch ? evs.concat(cev) : evs, dt, view.cam, bed(me, view.env));
  if (ch) {
    handleStory(cev);
    if (busy || screen !== 'play') return;
    const c = ch, b = c.me;
    if (c.d.music) sound.score(c.d.music);
    if (c.hint && c.taught !== c.hint) { c.taught = c.hint; teach(c.hint, c.hint === 'hook'); }
    if (c.state === 'play' && c.bt > T.hintAfterS * 2 && !c.s.stuck && c.active.some(t => t.t !== 'talk' && t.t !== 'ride')) { c.s.stuck = 1; teach('stuck', true); }
    view.fade = c.state === 'dead' ? Math.min(0.85, c.deadT / 2) : Math.max(0, view.fade - dt * 2);
    const a = clamp(acc / h, 0, 1);
    view.follow(b, a, dt, { q: AUTO ? null : b.q, third: third(b), first: !third(b), zoom });
    sway[0] *= Math.exp(-8 * dt); sway[1] *= Math.exp(-8 * dt);
    view.draw(c.sim, a, sdt, { fx: c.fx, heat: c.fx.heat, chapter: c, speaker: c.line?.who, face: c.line?.face, mouth: sound.voices.mouth(), swayX: sway[0], swayY: sway[1], onThunder: () => setTimeout(() => sound.play('thunder', 0.6, 0.8 + Math.random() * 0.3), 500) });
    hud.story(c, dt, { goal, target, line: lineOK, useKey: useKey(), voice: sound.voices.speaking ? 'play' : sound.voices.cur ? 'ready' : 'none' });
    touchNeeds(b);
  } else if (war) {
    handleWar(evs);
    if (war.sim !== sim) return;
    if (endT >= 0 && (endT += dt) > (QUICK ? 0.5 : 3.5)) { endT = -1; result(war.result); return; }
    view.fade = Math.max(0, view.fade - dt * 2);
    const a = clamp(acc / h, 0, 1);
    if (me.alive) view.follow(me, a, dt, { q: AUTO ? null : me.q, third: third(me), first: !third(me), zoom });
    else { const k = sim.get(me.lastBy), t = view.time * 0.3; const at = k && k.alive && k !== me ? k.p : me.p; view.look(add(at, [Math.cos(t) * 14, 6, Math.sin(t) * 14]), at, 70); }
    sway[0] *= Math.exp(-8 * dt); sway[1] *= Math.exp(-8 * dt);
    view.drawMatch(war.m);
    view.draw(sim, a, sdt, { swayX: sway[0], swayY: sway[1] });
    hud.war(war, dt, { target, line: lineOK, useKey: useKey() });
    touchNeeds(me);
  }
  adapt(raw);
}

// Trade resolution for frame rate when quality is automatic.
function adapt(raw) {
  if (prefs.quality !== 'auto' || params.has('q') || raw > 0.5) return;
  perf.t += raw; perf.n++;
  if (perf.t < 2) return;
  const fps = perf.n / perf.t, R = view.R; perf.t = perf.n = 0;
  let d = R.dyn;
  if (fps < 40) { d = Math.max(0.6, d - 0.1); perf.good = 0; } else if (fps > 56 && ++perf.good > 3) { d = Math.min(1, d + 0.05); perf.good = 0; }
  if (d !== R.dyn) { R.dyn = d; R.resize(innerWidth, innerHeight, devicePixelRatio || 1); }
}

// ---------------------------------------------------------------- options
function applyPrefs() {
  if (view) Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, fov: prefs.fov, dof: prefs.dof });
  if (hud) { hud.subs = prefs.subs; $('hud').style.setProperty('--sub', prefs.subSize); }
  if (sound) { sound.setMuted(prefs.muted); for (const k of ['music', 'sfx', 'voice']) sound.setVolume(k, prefs[k]); }
  if (ch) { ch.o.diff = prefs.diff; ch.sim.diff = DIFF[prefs.diff]; }
  syncTouch();
}
const wantQuality = () => { const q = params.get('q'); return LEVELS.includes(q) && q !== 'auto' ? q : TRAILER ? 'high' : prefs.quality === 'auto' ? null : prefs.quality; };

function buildOptions() {
  const box = $('opts'); box.replaceChildren();
  const head = t => { const h = document.createElement('h3'); h.textContent = t; box.append(h); };
  const row = (label, ctl, note) => { const r = document.createElement('div'); r.className = 'opt'; const l = document.createElement('label'); l.textContent = label; if (note) { const s = document.createElement('small'); s.textContent = note; l.append(s); } const c = document.createElement('div'); c.className = 'ctl'; c.append(...ctl); r.append(l, c); box.append(r); ctl[0].setAttribute('aria-label', label); };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const slider = (k, label, lo = 0, hi = 1, note, f = v => Math.round(v * 100) + '%', step = 0.05) => { const i = document.createElement('input'), o = document.createElement('output'); i.type = 'range'; i.min = lo; i.max = hi; i.step = step; i.value = prefs[k]; i.id = 'o-' + k; const u = () => o.textContent = f(+i.value); u(); i.oninput = () => { u(); set(k, +i.value); }; row(label, [i, o], note); };
  const toggle = (k, label, note) => { const b = document.createElement('button'); b.id = 'o-' + k; const f = () => { b.setAttribute('aria-pressed', String(!!prefs[k])); b.textContent = prefs[k] ? 'On' : 'Off'; }; f(); b.onclick = () => { set(k, !prefs[k]); f(); sound.play('ui'); }; row(label, [b], note); };
  const select = (k, label, opts, note, then) => { const s = document.createElement('select'); s.id = 'o-' + k; for (const [v, t] of opts) s.add(new Option(t, v)); s.value = prefs[k]; s.onchange = () => { set(k, s.value); then?.(); }; row(label, [s], note); };
  head('Sound and voices');
  slider('voice', 'Voice volume'); slider('music', 'Music'); slider('sfx', 'Effects'); toggle('muted', 'Mute all');
  toggle('subs', 'Subtitles'); slider('subSize', 'Subtitle size', 0.8, 1.5);
  head('Play');
  select('diff', 'Story difficulty', Object.entries(DIFF).map(([k, d]) => [k, d.name]), 'Story halves the damage you take.');
  toggle('hints', 'Control hints'); toggle('assist', 'Aim assist'); toggle('third', 'Third-person view');
  head('Graphics');
  const names = { min: 'Minimal', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
  const regraph = async () => {
    const q = wantQuality() || view.R.auto; if (q === view.R.level && prefs.relief === view.R.relief) return;
    view.R.relief = prefs.relief; view.R.setQuality(q); view.fx.k = view.R.q.fx; $('scene').dataset.quality = q;
    if (shown) { const [id, env] = [shown.w, shown.key.split('/')[1]]; await loadScene(id, env); busy = false; if (screen === 'paused') redraw(); }
  };
  select('quality', 'Quality', LEVELS.map(l => [l, l === 'auto' ? `Auto (${names[view.R.auto]})` : names[l]]), 'Lower this if the game stutters.', regraph);
  select('relief', 'Surface relief', [['auto', 'Auto'], ['on', 'On'], ['off', 'Off']], 'Deep parallax on bark, rock and hulls. Costly on phones.', regraph);
  slider('dof', 'Depth of field', 0, 1, 'Softens the background during conversations');
  slider('fov', 'Field of view', 60, 100, '', v => v + '°', 1);
  slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('motion', 'Speed effects', 0, 1, 'Widening view and blur at speed');
  head('Controls');
  slider('sens', 'Look sensitivity', 0.3, 2.5); toggle('invert', 'Invert look'); toggle('autoLevel', 'Level out automatically', 'Slowly rolls you back upright');
  toggle('toggle', 'Toggle jet and drift', 'Press once instead of holding'); toggle('autoFire', 'Auto-fire on touch'); toggle('rumble', 'Vibration');
  if (!coarse) {
    head('Key bindings');
    for (const [a, label] of ACTIONS) {
      const b = document.createElement('button'); b.id = 'k-' + a; b.textContent = prefs.keys[a].map(keyName).join(' / ');
      b.onclick = () => { b.textContent = 'Press a key…'; input.capture = code => { if (code !== 'Escape') { for (const k in prefs.keys) prefs.keys[k] = prefs.keys[k].filter(c => c !== code); prefs.keys[a] = [code]; if (!prefs.keys.pause.includes('Escape')) prefs.keys.pause.push('Escape'); savePrefs(); } const y = box.scrollTop; buildOptions(); box.scrollTop = y; }; };
      row(label, [b]);
    }
    const r = document.createElement('button'); r.textContent = 'Reset keys'; r.onclick = () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOptions(); }; row('', [r]);
  }
}
function redraw() { const sim = ch?.sim || war?.sim; if (sim?.me) { view.follow(sim.me, 1, 0.016, { third: third(sim.me), first: !third(sim.me) }); view.draw(sim, 1, 0.016, ch ? { fx: ch.fx, chapter: ch } : {}); } }
function buildHelp() {
  const k = (...a) => a.map(x => `<kbd>${keyName(prefs.keys[x][0])}</kbd>`).join('');
  const rows = [['Look', `Mouse ${k('turnL', 'turnU', 'turnD', 'turnR')}`, 'Drag right side', 'Right stick'], ['Move', k('fwd', 'left', 'back', 'right'), 'Left stick', 'Left stick'], ['Rise / sink', k('up', 'down'), '▲ ▼', 'A / B'],
    ['Roll', k('rollL', 'rollR'), 'Curved arrows', 'LB / RB'], ['Level out', k('level'), '—', '—'], ['Fire', `Left click ${k('fire')}`, 'Fire', 'RT'], ['Grapnel', `Right click ${k('line')}`, 'Line', 'LT'],
    ['Jet', k('jet'), 'Jet', 'L3'], ['Dash', k('dash'), 'Dash', 'R3'], ['Drift', k('drift'), '—', 'D-pad ↓'], ['Strike', k('melee'), '—', '—'], ['Zoom', k('zoom'), '—', '—'],
    ['Use / board', k('use'), 'Use', 'X'], ['Change weapon', `Wheel ${k('w1', 'w2', 'w3')}`, 'Swap', 'Y'], ['Change view', k('cam'), 'View', 'D-pad ↑'], ['Skip line', k('skip'), 'Skip line', 'Back'],
    ['Call orders', `${k('c0')}–${k('c4')}`, 'Call', 'D-pad ← →'], ['Pause', k('pause'), 'II', 'Start']];
  $('helptable').innerHTML = '<tr><th></th><th>Keyboard & mouse</th><th>Touch</th><th>Gamepad</th></tr>' + rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
}

function bindUi() {
  const on = (id, fn, snd = 'ui') => $(id).addEventListener('click', () => { sound.play(snd); fn(); });
  on('play', () => { const d = progress.data; startChapter(Math.min(d.ch, 22), d.beat, d.score); });
  on('chapters', () => { buildChapters(); show('chapters'); });
  on('skirmish', () => { buildWar(); show('warmenu'); focus('golive'); });
  on('journal', () => { buildJournal(); show('journal'); });
  for (const b of document.querySelectorAll('[data-back]')) b.onclick = () => { sound.play('back'); show('title'); focus('play'); };
  on('golive', () => startWar(true)); on('gosolo', () => startWar(false));
  on('pause', pause); on('resume', resume);
  on('retry', () => { sound.hush(); ch.retry(); resume(); handleStory(ch.events.splice(0)); });
  on('skipbeat', () => { ch.skip(); resume(); });
  on('switch', () => { war.switchTeam(); prefs.side = war.team; savePrefs(); resume(); });
  on('quit', () => { saveStory(); toTitle(); }, 'back'); on('rquit', toTitle, 'back'); on('rgo', () => after?.());
  on('q-skip', () => ch?.skipLine()); on('q-call', () => war?.order([0, 1, 2, 4][callI++ % 4])); on('q-cam', () => input.edge.add('cam'));
  const open = id => { if (id === 'dlg-settings') buildOptions(); else buildHelp(); $(id).showModal(); };
  on('settings', () => open('dlg-settings')); on('settings2', () => open('dlg-settings')); on('help', () => open('dlg-help')); on('help2', () => open('dlg-help'));
  for (const d of document.querySelectorAll('#game dialog')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('back'); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => { input.capture = null; });
    d.addEventListener('cancel', e => { if (input.capture) e.preventDefault(); });
  }
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.repeat) return;
    if (screen === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); resume(); }
    else if (e.code === 'Escape' && ['chapters', 'warmenu', 'journal'].includes(screen)) { show('title'); focus('play'); }
  });
  input.onPause = () => setTimeout(pause, 0);
  input.onUnlock = () => { if (!AUTO) pause(); };
  input.onLock = l => document.body.classList.toggle('locked', l);
  input.onDevice = () => { touchNeeds.k = ''; syncTouch(); };
  input.onPadMenu = i => {
    const d = document.querySelector('dialog[open]'); if (d) { if (i === 1) d.close(); return; }
    if (i !== 0 && i !== 9) { if (i === 1 && ['chapters', 'warmenu', 'journal'].includes(screen)) show('title'); return; }
    ({ title: () => $('play').click(), warmenu: () => $('golive').click(), paused: resume, result: () => after?.() })[screen]?.();
  };
  const hide = () => { if (screen === 'play') pause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide);
}

function resize() { view.R.resize(innerWidth, innerHeight, devicePixelRatio || 1); hud.resize(innerWidth, innerHeight); if (screen === 'paused') redraw(); }

async function boot() {
  try {
    const [V, H] = await Promise.all([import('./view.js'), import('./hud.js')]);
    try { view = new V.View($('scene'), wantQuality(), prefs.relief); } catch (e) { console.warn(e); return fail('The Integral Trees needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
    $('scene').dataset.quality = view.R.level;
    $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); const i = LEVELS.indexOf(view.R.level); if (i > 1 && !TRAILER) { prefs.quality = LEVELS[i - 1]; savePrefs(); } fail('The graphics context was lost. Your progress is saved. Reload to carry on.'); });
    hud = new H.Hud(view);
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer';
    await installTrailer({ view, hud });
    return;
  }
  input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  if (params.has('nolock')) input.noLock = true; // drag to look; used by automated exploration
  sound = new Sound(prefs); link = new Link(() => netLabel());
  applyPrefs(); resize(); addEventListener('resize', resize);
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('integral-trees', { initial: S.blank(), valid: S.validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  last = performance.now(); requestAnimationFrame(frame);
  const ready = toTitle(); loading(false);
  progress.mount?.({ hosts: [$('host')], boards: { [S.BOARDS.war]: 'Best skirmish score', [S.BOARDS.story]: 'Best chapter score' }, describe, apply: refresh, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || AUTO) window.IT = { get ch() { return ch; }, get war() { return war; }, get screen() { return screen; }, get busy() { return busy; }, get demo() { return demo; }, view, hud, input, link, prefs, sound, startChapter, startWar, pause, resume, toTitle, T, autopilot, get save() { return progress.data; } };
  if (params.has('ch')) startChapter(clamp(+params.get('ch') || 0, 0, 22), +params.get('beat') || 0);
  else if (params.has('war')) startWar(params.get('war') === 'live');
  await ready;
}
boot();
