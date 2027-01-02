// Boot, screens and the main loop.
import { T, FEEL } from '../core/tuning.js';
import { Game } from '../core/game.js';
import { CHAPTERS } from './story/index.js';
import { walk } from '../core/script.js';
import { LAYOUTS } from '../core/layouts.js';
import { COURSES, coursePilot } from '../core/course.js';
import { N, LIMITS, SIGNALS, blank, validSave } from '../core/net.js';
import { Raid, LocalHub, blankState } from '../core/raid.js';
import { nameOf } from '../core/cast.js';
import { clamp } from '../core/util.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Hud, fmt } from './hud.js';
import { Sound, CAPTIONS } from './audio.js';
import { Voices } from './voice.js';
import { Link, PEER_COLORS } from './live.js';
import { TIERS, TIER_NAMES, validQuality, autoQuality, lowerTier, Governor } from './gfx/quality.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1 runs a shortened campaign on autopilot for automated tests. Nothing is saved.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const clone = o => JSON.parse(JSON.stringify(o));
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'neuromancer.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const prefs = { quality: 'auto', voice: 0.9, subtitles: true, readNotes: true, music: 0.7, sfx: 0.8, muted: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0 : 1, rumble: true, sens: 1, invert: false, toggleRun: false, autoFire: true,
  assist: false, speed: 1, textSpeed: 1, textSize: 1, autoText: true, captions: true, hints: true, online: true, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!validQuality(prefs.quality)) prefs.quality = 'auto';
for (const [k, a, b] of [['voice', 0, 1], ['music', 0, 1], ['sfx', 0, 1], ['shake', 0, 1], ['flash', 0, 1], ['motion', 0, 1], ['sens', 0.4, 2], ['speed', 0.5, 1], ['textSpeed', 0.5, 3], ['textSize', 0.8, 1.5]]) prefs[k] = clamp(prefs[k] || a, a, b);
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };
// A tier a phone or tablet had to fall back to is remembered for a week.
const EASED = 'neuromancer.eased-v1';
const eased = () => { const e = store.get(EASED); return e && TIERS.includes(e.q) && Date.now() - e.at < 7 * 864e5 ? e.q : null; };
const ease = q => { if (coarse && !AUTO && !params.has('q') && prefs.quality === 'auto') store.set(EASED, { q, at: Date.now() }); };

// ---------------------------------------------------------------- progress
const FLAGS = [], NOTES = [], LOOKS = [];
for (const c of CHAPTERS) for (const s of c.scenes) {
  s.looks.forEach((l, i) => { NOTES.push({ title: l.title, text: l.text, ch: c.n, sc: c.scenes.indexOf(s), look: LOOKS.length }); LOOKS.push(`${s.id}:${i}`); });
  walk(s.steps, st => { if (st.t === 'note') NOTES.push({ title: st.title, text: st.text, ch: c.n, sc: c.scenes.indexOf(s) }); if (st.t === 'choose') for (const o of st.opts) if (o.flag && !FLAGS.includes(o.flag)) FLAGS.push(o.flag); });
}
const packFlags = f => FLAGS.slice(0, 16).reduce((m, k, i) => m | (f.has(k) ? 1 << i : 0), 0);
const unpackFlags = m => FLAGS.filter((k, i) => m & (1 << i));
const count = m => { let n = 0; for (; m; m &= m - 1) n++; return n; };
const cap = (k, v) => clamp(Math.floor(v) || 0, 0, LIMITS[k]);
const describe = d => `Chapter ${d.ch + 1} · ${count(d.done)}/24 finished · best raid ${fmt(d.raid)}`;
let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.checkpoint(d); }, checkpoint(d) { this.data = d; store.set('neuromancer.local-v1', d); }, menu() {}, hold() {} };
const record = (o) => { const d = { ...progress.data }; for (const k in o) d[k] = cap(k, o[k]); return d; };
const FRESH = { step: 0, sub: 0, pick: 0, pts: 0 };
// The shared save moves on at each objective, choice and pause. A bookmark on this device follows every line.
const MARK = 'neuromancer.mark-v1';
function bookmark() {
  const d = progress.data, m = store.get(MARK);
  if (m && validSave(m) && m.ch === d.ch && m.sc === d.sc && m.done === d.done && m.step * 256 + m.sub >= d.step * 256 + d.sub) return m;
  return d;
}
const forget = () => { try { localStorage.removeItem(MARK); } catch { /* private mode */ } };
const started = d => d.ch > 0 || d.sc > 0 || d.done > 0 || d.step > 0 || d.sub > 0;

// ---------------------------------------------------------------- state
let view, hud, input, sound, voice, link, G;
let game = null, raid = null, hub = null, screen = 'loading', busy = false, runId = 0, acc = 0, last = 0, skipT = 0, endT = 0, result = null, taught = {}, sig = 0, gov = new Governor(), autoTier = 'medium', found = 0, marked = '';

const ZONES = Object.keys(LAYOUTS), RUNS = Object.keys(COURSES);
const setLoad = (f, t) => { $('loadbar').style.setProperty('--v', f); if (t) $('loadtext').textContent = t; };
function loading(on, t) { const l = $('loading'); if (t) $('loadtext').textContent = t; clearTimeout(loading.h); if (on) { l.hidden = false; l.classList.remove('done'); document.body.dataset.loading = '1'; } else { delete document.body.dataset.loading; l.classList.add('done'); loading.h = setTimeout(() => { l.hidden = true; }, 400); } }
function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }

function show(name) {
  screen = name; document.body.dataset.screen = name;
  $('title').hidden = name !== 'title'; $('pausemenu').hidden = name !== 'paused'; $('hud').hidden = !(name === 'play' || name === 'paused');
  input.enabled = name === 'play'; input.clear(); syncTouch();
}
const keys = () => { const k = a => input.device === 'pad' ? { act: 'A', alt: 'X', dash: 'B', run: 'RB', left: '←', right: '→', skip: 'Y' }[a] || a : keyName(prefs.keys[a][0]); return { act: k('act'), alt: k('alt'), dash: k('dash'), run: k('run'), left: k('left'), right: k('right'), skip: k('skip'), touch: input.device === 'touch' }; };

function context() {
  if (raid) return 'run'; if (!game) return '';
  if (game.mode === 'play') return game.goal.t === 'fight' ? 'fight' : game.goal.t === 'sneak' ? 'sneak' : 'play';
  return game.mode;
}
let ctxNow = null;
function syncTouch() {
  const t = input.device === 'touch', c = context(); document.body.classList.toggle('touch', t);
  const on = t && screen === 'play' && ['play', 'fight', 'sneak', 'run'].includes(c); $('touch').hidden = !on;
  const course = raid?.c || game?.course, chase = c === 'play' && (game.goal.t === 'chase' || game.goal.t === 'flee'), key = c + (course?.id || '') + chase;
  if (key === ctxNow) return; ctxNow = key; input.ctx = c;
  if (!on && t) input.resetTouch?.();
  const set = (id, label) => { const b = $(id); b.hidden = !label; if (label) b.textContent = label; };
  $('t-alt').dataset.act = c === 'run' ? 'walk' : 'alt'; $('t-act').dataset.act = chase ? 'dash' : 'act';
  if (c === 'run') { set('t-act', course?.def.fire ? 'Fire' : ''); set('t-run', 'Boost'); set('t-dash', 'Roll'); set('t-alt', raid ? '' : 'Brake'); }
  else if (chase) { set('t-act', 'Dash'); set('t-run', ''); set('t-dash', ''); set('t-alt', ''); }
  else { set('t-act', c === 'fight' ? 'Strike' : 'Use'); set('t-run', 'Run'); set('t-dash', c === 'fight' ? 'Dodge' : ''); set('t-alt', c === 'fight' ? 'Shoot' : c === 'sneak' ? 'Cloak' : ''); }
}

// ---------------------------------------------------------------- flow
function refresh() {
  const d = bookmark(), s = started(d);
  $('playt').textContent = s ? 'Continue' : 'Jack in';
  const where = CHAPTERS[d.ch].scenes[d.sc]?.caption;
  $('plays').textContent = s ? `Chapter ${d.ch + 1}: ${CHAPTERS[d.ch].title}${(d.sc || d.step) && where && where !== '?' ? ` · ${where}` : ''}` : 'Begin in Chiba City';
  $('chaps').textContent = d.done ? `${count(d.done)} of 24 finished` : 'Choose any chapter';
  $('record').textContent = s || d.raid ? describe(d) : 'An unofficial fan adaptation. Contains stylised violence.';
}
function stop() { runId++; voice.stop(); voice.paused = false; voice.stopAside(); netLabel.k = null; for (const k in $('hud').dataset) delete $('hud').dataset[k]; link.leave(); link.state.z = 0; game = raid = hub = result = null; busy = false; view.g = null; }
async function toTitle() {
  stop(); const id = runId; progress.menu(); hud.reset(); refresh(); show('title');
  sound.setMood('title'); sound.setAmb('street');
  if (!coarse) $('play').focus({ preventScroll: true });
  try { await view.backdrop(); } catch (e) { console.warn(e); }
  if (id === runId) { view.fadeTo = 0; loading(false); }
}
function goOnline() { if (prefs.online && !QUICK) link.attach(); netLabel(); }

async function guard(job, text) {
  const id = runId; busy = true; const h = setTimeout(() => { if (id === runId && busy) { setLoad(0.6); loading(true, text); } }, 250);
  try { const ok = await job; return ok && id === runId; }
  catch (e) { console.warn(e); if (id === runId) fail('Part of the world failed to load. Check your connection and try again.'); return false; }
  finally { clearTimeout(h); if (id === runId) { busy = false; setLoad(1); loading(false); view.fadeTo = 0; acc = 0; last = performance.now(); gov.grace = 2; } }
}

// Keep the player's place. `share` also writes the save that follows them to other devices.
function keep(share = false) {
  const g = game; if (!g || AUTO || g.mode === 'chapterEnd' || g.mode === 'over') return;
  const b = g.bookmark(), d = record({ ch: g.ci, ...b, flags: packFlags(g.flags), looks: progress.data.looks | found });
  const k = JSON.stringify(d); if (k !== marked) { marked = k; store.set(MARK, d); }
  if (share) progress.checkpoint(d);
}
function carryOn() { const d = bookmark(); startGame(d.ch, d.sc, d); }
async function startGame(ci, si = 0, at = null) {
  stop(); hud.reset(); hud.log = []; taught = {}; found = 0; marked = '';
  game = new Game(CHAPTERS, { chapter: ci, scene: clamp(si, 0, CHAPTERS[ci].scenes.length - 1), quick: QUICK, auto: AUTO, assist: prefs.assist, flags: unpackFlags((at || progress.data).flags) });
  if (at && !AUTO && (at.step || at.sub || at.pts)) { hud.log = game.resume(at).slice(-40); game.resumed = !!(at.step || at.sub); }
  if (at && (at.step || at.sub)) for (const l of game.looks) { const i = LOOKS.indexOf(l.key); if (i >= 0 && at.looks & (1 << i)) l.done = true; }
  progress.start('chapter-v1');
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  show('play'); goOnline(); first = true;
  await pump();
}
let first = false;
async function enterScene() {
  const g = game; input.clear();
  voice.stop(); beat = 0; hud.leave();
  // give the chapter's voices a moment to arrive with the scenery
  const heard = Promise.race([voice.enter(g.ch.n), new Promise(r => setTimeout(r, T.voiceWaitSec * 750))]);
  if (!await guard(Promise.all([view.enter(g), heard]).then(r => r[0]), g.sc.caption === '?' ? '…' : g.sc.caption)) return;
  voiceLead = true; syncVoice(g);
  sound.setMood(view.K.music); sound.setAmb(view.K.amb);
  const who = g.p.look.startsWith('case') ? '' : `You are ${nameOf(g.p.look)}`;
  if (g.resumed) { g.resumed = false; hud.card('Resuming', g.ch.title, [g.sc.caption, who].filter(Boolean).join(' · '), 2.6); }
  else if (g.si === 0 || first) hud.card(`${g.ch.part} · Chapter ${g.ch.n}`, g.ch.title, [g.sc.caption, who].filter(Boolean).join(' · '), QUICK ? 0.5 : 4);
  else hud.card(who ? 'Viewpoint' : '', g.sc.caption, who, QUICK ? 0.3 : 2.6);
  first = false;
  keep(true);
}
let voiceLead = false;
function syncVoice(g) {
  const on = voice.on && voice.state !== 'failed' && voice.state !== 'none';
  g.readNotes = on && prefs.readNotes; g.voiced = on ? l => voice.sec(l) : null; g.unheard = on ? () => voice.pending() : null;
  g.speaking = on ? voice.speaking : undefined; g.mouth = on ? voice.mouth : null;
}
// Decode the next spoken line ahead of time.
function warmNext(g) {
  for (let k = g.stack.length - 1; k >= 0; k--) {
    const f = g.stack[k];
    for (let i = f.i; i < f.steps.length; i++) { const s = f.steps[i]; if (s.t === 'say' || s.t === 'choose' || (s.t === 'note' && g.readNotes)) return voice.warm(s); if (s.t !== 'do' && s.t !== 'note') return; }
  }
}
// A beat for loud cues that land just before a line.
const BEATS = { ring: 2.4, truname: 2.2, bell: 1.4, buzzer: 1.2, gunshot: 1, shotgun: 1, crash: 1, boom: 1, shatter: 1, burst: 1, emp: 1, jolt: 1, crabdrop: 1, strike: 1, alarm: 0.8, blades: 0.8, bolts: 0.8, slap: 0.7, crunch: 0.7, crack: 0.7, fletcher: 0.6, arrow: 0.6, splash: 0.6, hangup: 0.6 };
let beat = 0;
function again() { const g = game; if (g?.mode === 'say' && voice.has(g.line)) voice.play(g.line, 'line', 0.05); }
function voiceEvent(g, e) {
  switch (e.type) {
    case 'fx': if (e.v !== 0 && e.v !== 'off') beat = Math.max(beat, (BEATS[e.name === 'sfx' ? e.v : e.name] || 0) * T.voiceCueSec); break;
    case 'say': if (e.line !== g.line || g.mode !== 'say') break; e.voiced = !!voice.play(e.line, 'line', Math.max(beat, voiceLead ? T.voiceLeadSec : 0.08)); voiceLead = false; beat = 0; warmNext(g); break;
    case 'choose': if (e.s.text) voice.play(e.s, 'choice', 0.1); else voice.halt(); break;
    case 'chose': voice.halt(); break;
    case 'goal': case 'run': beat = 0; break;
    case 'runEv': if (e.e.type === 'line' && voice.has(e.e.line)) { e.e.queued = true; voice.enqueue(e.e.line); } break;
    case 'fail': case 'chapterEnd': case 'leave': voice.stop(); break;
  }
}
const runMood = c => c.def.safe ? (c.id === 'mercury' ? 'dub' : 'dream') : c.def.craft === 'kuang' ? 'finale' : c.def.kind === 'matrix' ? 'matrix' : 'action';
const runAmb = c => ({ matrix: 'matrix', air: 'flight', road: 'engine', space: 'ship' }[c.def.kind] || 'matrix');

function teach(k, desk, touch) { if (!prefs.hints || AUTO || taught[k]) return; taught[k] = 1; hud.hint(input.device === 'touch' ? touch : desk, 6); }
const K = a => `<kbd>${keys()[a]}</kbd>`;

async function pump() {
  const g = game; if (!g) return;
  while (g.events.length) {
    const e = g.events.shift();
    if (e.type === 'scene') { await enterScene(); if (game !== g) return; continue; }
    if (e.type === 'run') {
      keep(); voice.stop(); input.clear(); hud.unhint(); sound.event(e); hud.goal(''); hud.timers.card = 0.01;
      if (!await guard(view.startCourse(e.course), e.course.def.kind === 'matrix' ? 'Jacking in' : e.course.def.label)) return;
      sound.setMood(runMood(e.course)); sound.setAmb(runAmb(e.course)); view.flash([0.6, 0.9, 1], 0.5);
      teach('run' + e.course.def.fire, `Steer with the movement keys · ${e.course.def.fire ? `${K('act')} or click to fire · ` : ''}${K('run')} boost · ${K('dash')} roll`, `Steer with the stick${e.course.def.fire ? ' · fire is automatic on a lock' : ''} · hold <b>Boost</b>`);
      continue;
    }
    if (e.type === 'runEnd') { voice.stop(); hud.unhint(); hud.drop('sub'); await guard(view.stopCourse(), ''); if (game !== g) return; sound.setMood(view.K.music); sound.setAmb(view.K.amb); if (e.score) { hud.combo(`Run complete +${fmt(e.score)}`); link.charge(2); } input.clear(); }
    if (e.past) { view.event(e); view.stage.settle(); if (e.name === 'dub' || e.name === 'jazz') sound.setMood(e.name); continue; }
    voiceEvent(g, e); view.event(e); sound.event(e);
    if (e.type === 'goalDone' || e.type === 'runEnd' || e.type === 'chose' || e.type === 'leave') keep(true);
    else if (e.type === 'say' || e.type === 'goal' || e.type === 'choose' || e.type === 'task') keep();
    switch (e.type) {
      case 'note':
        if (e.look) { const i = LOOKS.indexOf(g.looks.find(l => l.title === e.n.title)?.key); if (i >= 0) { found |= 1 << i; keep(true); } }
        if (e.look) hud.toast(e.n, true, voice.play(e.n, 'look') ? voice.sec(e.n) || 8 : 0);
        else if (!e.read) hud.toast(e.n, false);
        break;
      case 'fx': if (e.name === 'optic') hud.optic(e.text); else if (e.name === 'sfx') hud.caption(CAPTIONS[e.v]); else if (e.name === 'alarm') hud.caption(CAPTIONS.alarm); break;
      case 'goal': {
        voiceLead = false;
        const t = e.goal.t; input.clear(); hud.unhint(); hud.timers.card = Math.min(hud.timers.card || 0, 1.2) || 0.01;
        if (t === 'fight') { sound.setMood('action'); teach('fight', `${K('act')} or click to strike · right-click or ${K('alt')} to shoot · ${K('dash')} to dodge red wind-ups`, '<b>Strike</b> and <b>Shoot</b> · <b>Dodge</b> when an enemy glows red'); }
        else if (t === 'sneak') teach('sneak', `Avoid the sight cones · ${K('alt')} toggles your cloak`, 'Avoid the sight cones · tap <b>Cloak</b> to slip past');
        else if (t === 'chase' || t === 'flee') { sound.setMood('action'); teach('chase', `Keep moving · ${K('dash')} for a burst of speed`, 'Push the stick and keep moving · <b>Dash</b> for a burst of speed'); }
        else teach('move', `<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move · drag to look · ${K('act')} interact · ${K('run')} run`, 'Left thumb moves · drag on the right to look · follow the gold marker');
        break;
      }
      case 'goalDone': hud.unhint(); if (e.pts) link.charge(1); if (['fight', 'chase', 'flee'].includes(e.goal?.t)) sound.setMood(view.K.music); break;
      case 'say': if (!taught.talk && g.time > 6) { if (e.voiced && prefs.autoText) teach('talk', `Dialogue plays on by itself · ${K('act')} or click to skip a line · hold ${K('skip')} to skip the scene`, 'Dialogue plays on by itself · tap to skip a line · hold <b>Skip</b> to pass the scene'); else teach('talk', `${K('act')} or click to continue · hold ${K('skip')} to skip`, 'Tap to continue · hold <b>Skip</b> to pass dialogue'); } break;
      case 'taskEv': hud.taskEv(e.e); break;
      case 'runEv': hud.runEv(e.e); if (e.e.type === 'hurt') input.rumble(0.6, 120); break;
      case 'hit': input.rumble(0.3, 40); break; case 'kill': input.rumble(0.7, 120); break; case 'hurt': input.rumble(0.8, 150); break;
      case 'perfect': hud.combo('Perfect dodge +100'); break;
      case 'counter': hud.combo('Counter'); break;
      case 'hint': if (prefs.hints) hud.hint('Stuck? Follow the gold marker, or skip this challenge from the pause menu.', 6); break;
      case 'fail': if (g.fails >= 3) $('skipg').classList.add('primary'); else $('skipg').classList.remove('primary'); break;
      case 'chapterEnd': chapterEnd(e); break;
    }
  }
}

function chapterEnd(e) {
  result = e; endT = 0; const d = progress.data, score = cap('best', e.score), nx = e.last ? 0 : game.ci + 1;
  if (!AUTO) progress.finish(score > 0 && !game.assist && !game.skipped ? score : null, record({ ...FRESH, ch: nx, sc: 0, done: d.done | (1 << game.ci), best: Math.max(d.best, score), total: d.total + score, flags: e.last ? 0 : packFlags(game.flags), looks: d.looks | found }));
  if (!AUTO) forget(); marked = ''; game.skipped = false;
  $('endk').textContent = e.last ? 'Coda complete' : `Chapter ${e.ch.n} complete`; $('endt').textContent = e.last ? 'Neuromancer' : e.ch.title;
  $('endn').textContent = e.last ? 'The matrix is awake. Thank you for playing.' : `Next: ${CHAPTERS[nx].title}`;
  $('go').textContent = e.last ? 'Finish' : 'Continue'; $('ends').textContent = '0'; $('endc').dataset.score = score;
  hud.vis('endc', true); input.clear(); if (!coarse) $('go').focus({ preventScroll: true });
}
function advance() {
  if (!game || game.mode !== 'chapterEnd') return;
  hud.vis('endc', false); delete $('hud').dataset.score; const lastCh = result?.last; result = null; $('go').blur();
  if (lastCh) return toTitle();
  progress.start('chapter-v1'); game.advance(); pump();
}

// ---------------------------------------------------------------- raid
async function startRaid() {
  stop(); hud.reset(); taught = {};
  hub = new LocalHub((Math.random() * 1e9) >>> 0); raid = new Raid(blankState()); raid.shared = false;
  progress.start('raid-v1'); show('play'); hud.text('chap', 'Co-op raid');
  link.state.z = N.raidZone; link.state.h = [0, 0]; link.state.c = 0; link.state.r = 0;
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  if (!await guard(view.startCourse(raid.c), 'Jacking in')) return;
  goOnline(); sound.setMood('matrix'); sound.setAmb('matrix'); sound.play('jack');
  teach('raid', `Destroy the sentries to drop the shield, then fire on the core · ${K('act')} or click`, 'Sentries shield the core. Destroy them, then burn the core.');
}
function raidFrame(dt) {
  const others = link.live ? link.here() : [];
  if (!!others.length !== raid.shared) { raid.shared = !!others.length; raid.rebind(raid.shared ? link.state : blankState()); if (raid.shared) hud.feed('Linked with other cowboys', '#7dffa8'); }
  if (raid.shared) raid.sync(link.world, link.seat);
  else { hub.step(dt, raid.state); raid.sync(hub.w, 1); }
  link.state.p = raid.state.p; link.state.f = raid.state.f;
}
function raidEvents() {
  for (const e of raid.c.events.splice(0)) { view.cv?.event(e); if (e.type === 'hurt') view.kick('hurt', 0.7); sound.runEvent(e); hud.runEv(e); }
  for (const e of raid.events.splice(0)) {
    if (e.type === 'round') { hud.card('Co-op raid', `Depth ${e.depth}`, 'Five layers of ice', 2.5); progress.start('raid-v1'); }
    if (e.type === 'layer' && e.layer < N.layers) { hud.card('Layer broken', `${e.layer} of ${N.layers}`, '', 1.8); sound.play('done'); view.flash([1, 0.5, 0.6], 0.3); }
    if (e.type === 'down') { hud.card('', 'Flatlined', 'Reconnecting…', 2.5); sound.play('fail'); }
    if (e.type === 'won' || e.type === 'lost') {
      const s = cap('raid', e.score), d = progress.data;
      hud.card(e.type === 'won' ? 'Core broken' : 'Ice held', fmt(s), 'Next run in a few seconds', 5); sound.play(e.type === 'won' ? 'chapter' : 'fail');
      if (!AUTO) progress.finish(s > 0 && e.type === 'won' ? s : null, record({ raid: Math.max(d.raid, s) }));
    }
  }
}

// ---------------------------------------------------------------- pause
function pause() {
  if (screen !== 'play' || busy) return;
  keep(true); link.leave(); voice.pause();
  const ch = game && ['play', 'task', 'run', 'failed'].includes(game.mode);
  $('skipg2').hidden = !ch; $('restart').hidden = $('log').hidden = !game;
  $('pausenote').textContent = raid ? 'Leaving the raid releases your seat.' : (game.goal?.label || game.course?.def.label || game.sc.caption) + (game.course ? '. Progress is saved. You will resume at the start of this run.' : '. Progress is saved automatically.');
  $('quit').firstChild.textContent = game ? 'Save and quit' : 'Leave raid';
  show('paused'); $('resume').focus({ preventScroll: true });
}
function resume() { if (screen !== 'paused') return; show('play'); voice.resume(); last = performance.now(); acc = 0; goOnline(); document.activeElement?.blur?.(); }
function skipGoal() { if (!game) return; if (screen === 'paused') resume(); game.skipped = true; game.skipGoal(); pump(); }

// ---------------------------------------------------------------- network glue
function netLabel() {
  const s = link.status, n = $('net');
  const t = s === 'live' ? (link.count > 1 ? `Live · ${link.count} linked` : 'Live · alone for now') : { off: prefs.online && !QUICK ? 'Offline' : 'Solo', connecting: 'Connecting', retrying: 'Reconnecting' }[s];
  if (n.textContent !== t) { n.textContent = t; n.dataset.s = s; }
  const w = link.live ? link.world : null; hud.vis('linkbox', w && (link.count > 1 || w.link > 0));
  if (w) { const surge = w.surge > 0; hud.text('linklabel', surge ? 'Surge!' : `Link ${w.link}/${N.linkGoal}`); hud.bar('linkbar', surge ? 1 : w.link / N.linkGoal); $('linkbox').classList.toggle('surge', surge); }
  let rows = [];
  if (raid) { const W = raid.shared ? w : hub.w; if (W) rows = W.seats.filter(q => q.raid && q.on).map(q => { const me = q.id === (raid.shared ? link.seat : 1), p = link.peers.get(q.id), b = hub.bots.find(b => b.id === q.id); return [me ? 'You' : raid.shared ? p?.name || 'Cowboy' : b?.name, q.score, me ? '#fff' : raid.shared ? p?.color : PEER_COLORS[q.id % 8]]; }).sort((a, b) => b[1] - a[1]); }
  else if (w) rows = [...link.peers.values()].slice(0, 5).map(p => [p.name, p.s.z === N.raidZone ? 'raiding' : p.s.z === link.state.z ? 'here' : p.s.z > 100 ? 'jacked in' : 'elsewhere', p.color]);
  const key = JSON.stringify(rows); if (key !== netLabel.k) { netLabel.k = key; $('crew').replaceChildren(...rows.map(([a, b, c]) => { const li = el('li', { textContent: `${a} · ${typeof b === 'number' ? fmt(b) : b}` }); li.style.color = c || ''; return li; })); }
}
function netFrame(dt) {
  const s = link.state;
  if (game) {
    const c = game.course;
    if (c) { s.z = 101 + RUNS.indexOf(c.id); s.p = [c.x * 100, c.y * 100, c.s * 10, 0]; s.f = c.target ? 1 : 0; }
    else { s.z = 1 + ZONES.indexOf(game.sc.set); s.p = [game.p.x * 100, 0, game.p.z * 100, Math.atan2(Math.sin(game.p.yaw), Math.cos(game.p.yaw)) * 100]; s.f = 0; }
  }
  link.update(dt);
  if (!view.loading) {
    let list = [];
    if (raid) list = (raid.shared ? link.here().map(p => ({ id: p.id, name: p.name, color: p.color, s: p.s })) : hub.bots.map((b, i) => ({ id: b.id, name: b.name, color: PEER_COLORS[b.id % 8], s: b.s }))).map((p, i) => ({ id: p.id, name: p.name, color: p.color, x: p.s.p[0] / 100, y: p.s.p[1] / 100, s: raid.c.s + 14 + i * 6, fire: p.s.f & 1, down: p.s.f & 2 }));
    else if (game && link.live) list = link.here().map(p => game.course ? { id: p.id, name: p.name, color: p.color, x: p.s.p[0] / 100, y: p.s.p[1] / 100, s: clamp(p.s.p[2] / 10, game.course.s + 8, game.course.s + 200) } : { id: p.id, name: p.name, color: p.color, x: p.s.p[0] / 100, z: p.s.p[2] / 100, yaw: p.s.p[3] / 100 });
    view.setPeers(list);
  }
  netT -= dt; if (netT <= 0) { netT = 0.25; netLabel(); }
}
let netT = 0;

// ---------------------------------------------------------------- loop
function readInput(dt) {
  const i = input.read();
  if (raid) { if (AUTO) return coursePilot(raid.c); if (prefs.autoFire && input.device === 'touch' && raid.c.target) i.fire = true; if (prefs.invert) i.my = -i.my; return i; }
  const g = game; i.camYaw = view.yaw; i.auto = prefs.autoText;
  if (g.mode === 'say') {
    if (i.alt) again();
    i.voiced = voice.held(g.line, g.lineT);
    skipT = i.skip ? skipT + dt : 0; $('skip').firstChild.style.setProperty('--v', Math.min(1, skipT / T.skipHoldSec));
    if (skipT > T.skipHoldSec) { skipT = 0; g.skipTalk(); input.clear(); }
    if (i.press && hud.line === g.line && hud.finishLine()) i.press = false;
  }
  if (g.mode === 'choose') {
    if (i.dir === 0) hud.moveSel(-1); if (i.dir === 2) hud.moveSel(1);
    // presses carried over from skipping dialogue must not choose for the player
    if (i.press && i.pick < 0 && !i.click && g.lineT > T.chooseGraceSec) i.pick = hud.sel;
  }
  if (g.mode === 'task' && g.task.base === 'seq' && i.pick < 0) i.pick = i.dir;
  if (g.mode === 'run') { i.owed = voice.owed(); if (prefs.autoFire && input.device === 'touch' && g.course.target) i.fire = true; if (prefs.invert) i.my = -i.my; }
  return i;
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, 0.1);
  input.pollPad();
  if (screen === 'title') { voice.update(dt); sound.update(dt, null, 0.5); if (!view.loading && view.K) { view.update(dt); view.render(dt); } return; }
  if (screen !== 'play' || busy) { if (screen === 'paused' || busy) { voice.update(dt); sound.update(dt, null, 0.2); } return; }
  const [lx, ly] = input.takeLook(dt); if (game && !game.course) view.look(lx, ly);
  const scale = raid ? 1 : QUICK ? 2 : ['play', 'run', 'task'].includes(game?.mode) ? prefs.speed : 1;
  if (game) syncVoice(game);
  acc += dt * scale; let n = 0; const max = QUICK ? 12 : T.maxSteps + 1;
  while (acc >= T.stepSec && n++ < max) {
    acc -= T.stepSec; const inp = readInput(T.stepSec);
    if (raid) { raid.step(T.stepSec, inp); raidFrame(T.stepSec); }
    else if (game) { if (QUICK && game.mode === 'chapterEnd') break; game.update(T.stepSec, inp); if (game.events.some(e => e.type === 'scene' || e.type === 'run' || e.type === 'runEnd')) break; }
  }
  if (n >= max) acc = 0;
  if (game) pump();
  if (raid) raidEvents();
  if (busy || screen !== 'play') return;
  syncTouch(); netFrame(dt);
  view.autoFollow = input.device !== 'keys';
  view.hideCraft = !!raid && raid.down > 0;
  view.update(dt);
  let level = 0.5;
  if (game) {
    const c = voice.cur;
    if (c && ((c.kind === 'line' && (game.mode !== 'say' || game.line !== c.step)) || (c.kind === 'choice' && game.mode !== 'choose'))) voice.halt();
    voice.update(dt);
    hud.update(game, view, dt, keys());
    const hd = $('hud').dataset, vs = voice.speaking ? 'play' : voice.busy ? 'wait' : 'idle', vp = String(voice.played);
    if (hd.voice !== vs) hd.voice = vs; if (hd.voiced !== vp) hd.voiced = vp; if (hd.vpack !== voice.state) hd.vpack = voice.state;
    expose(game.ci, game.si, game.score, game.course ? game.course.hp : game.p.hp, game.course ? game.course.boost : game.p.cloak, game.goal?.t || '');
    level = game.course || ['fight', 'chase', 'flee'].includes(game.goal?.t) ? 1 : game.mode === 'play' ? 0.6 : 0.35;
    if (result) { endT += dt; const k = Math.min(1, endT / (QUICK ? 0.2 : 1.2)); $('ends').textContent = fmt(result.score * (1 - (1 - k) ** 3)); if (QUICK && endT > 1.5) advance(); }
  } else if (raid) {
    const R = raid.view; hud.tick(dt, raid.score); $('hud').dataset.mode = 'raid'; expose(-1, R?.layer ?? 0, raid.score, raid.c.hp, raid.c.boost, 'raid');
    hud.course(raid.c, view, dt, !R ? 'Connecting to the core' : R.st ? 'Regrouping' : R.foes.length ? `Layer ${R.layer + 1}/${N.layers} · destroy ${R.foes.length} sentr${R.foes.length > 1 ? 'ies' : 'y'}` : `Layer ${R.layer + 1}/${N.layers} · burn the core`, R ? R.hp / R.max : 0);
    level = 1;
  }
  sound.update(dt, game, level);
  view.render(dt);
  if (!params.has('q')) { const r = gov.sample(raw); if (r === 'resize') { view.R.dyn = gov.dyn; resize(); } else if (r === 'lower' && prefs.quality === 'auto' && view.R.tier !== 'min' && view.R.tier !== 'low') { autoTier = lowerTier(view.R.tier); ease(autoTier); setTier(autoTier); } }
}
// A compact mirror of game state for automated checks.
function expose(ch, sc, score, hp, en, goal) {
  const d = $('hud').dataset, put = (k, v) => { v = String(v); if (d[k] !== v) d[k] = v; };
  const r = view.report(); put('world', r.world); put('tris', r.tris); put('tex', r.tex); put('cast', r.cast); put('sane', r.sane); put('track', r.track); put('shot', r.shot); put('follow', r.follow); put('cues', r.cues); put('crowd', r.crowd);
  put('want', game && !game.course ? game.sc.set + (game.sc.variant ? '-' + game.sc.variant : '') : 'run:' + (raid ? raid.c.id : game.course.id));
  put('ch', ch); put('sc', sc); put('score', Math.round(score)); put('hp', Math.ceil(hp)); put('en', Math.round(en * 100)); put('goal', goal);
}
function resize() { view.R.resize(innerWidth, innerHeight, devicePixelRatio || 1); if (screen === 'paused') view.render(0); }

// Rebuilding the renderer needs a fresh canvas.
async function setTier(t) {
  if (t === view.R.tier || busy) return;
  const old = $('scene'), c = old.cloneNode(); view.dispose(); old.replaceWith(c);
  makeView(c, t); gov = new Governor();
  input.bindSurface(c);
  if (game) { const g = game; voice.pause(); await guard(view.enter(g).then(ok => { if (ok) { for (const [n, v] of g.lasting || []) view.event({ type: 'fx', name: n, v }); view.stage.settle(); } return ok && g.course ? view.startCourse(g.course) : ok; }), 'Adjusting graphics'); if (screen === 'play') voice.resume(); }
  else if (raid) await guard(view.startCourse(raid.c), 'Adjusting graphics');
  else { await view.backdrop(); view.fadeTo = 0; }
}
function makeView(c, t) { view = new G.View(c, t); c.dataset.quality = t; c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (view.R.canvas === c) { if (t !== 'min' && t !== 'low') ease(lowerTier(t)); fail('The graphics context was lost. Reload to carry on from where you left off.'); } }); view.onCue = n => sound?.play(n); Object.assign(view.opt, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion }); view.R.resize(innerWidth, innerHeight, devicePixelRatio || 1); }

// ---------------------------------------------------------------- dialogs
function applyPrefs() {
  Object.assign(view.opt, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion }); sound.apply(); voice.apply();
  if (game && prefs.voice > 0) voice.enter(game.ch.n);
  $('autov').setAttribute('aria-pressed', String(prefs.autoText));
  document.documentElement.style.setProperty('--ts', prefs.textSize); if (game) game.assist = prefs.assist;
}
function buildOptions() {
  const box = $('opts'); box.replaceChildren();
  const head = t => box.append(el('h3', { textContent: t }));
  const row = (label, ctl, note) => { const l = el('label', { textContent: label }); if (note) l.append(el('small', { textContent: note })); ctl[0].setAttribute('aria-label', label); box.append(el('div', { className: 'opt' }, l, el('div', { className: 'ctl' }, ...ctl))); };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const slider = (k, label, lo = 0, hi = 1, note, step = 0.05) => { const i = el('input', { type: 'range', min: lo, max: hi, step, value: prefs[k], id: 'o-' + k }), o = el('output'); const f = () => o.textContent = k === 'textSpeed' && +i.value >= 3 ? 'Max' : Math.round(i.value * 100) + '%'; f(); i.oninput = () => { f(); set(k, +i.value); }; row(label, [i, o], note); };
  const toggle = (k, label, note) => { const b = el('button', { id: 'o-' + k }); const f = () => { b.setAttribute('aria-pressed', String(prefs[k])); b.textContent = prefs[k] ? 'On' : 'Off'; }; f(); b.onclick = () => { set(k, !prefs[k]); f(); sound.play('ui'); }; row(label, [b], note); };
  head('Graphics');
  const s = el('select', { id: 'o-quality' }); for (const q of ['auto', ...TIERS]) s.add(new Option(q === 'auto' ? `Automatic (${TIER_NAMES[autoTier]})` : TIER_NAMES[q], q)); s.value = prefs.quality;
  s.onchange = () => { if (s.value === 'auto') { try { localStorage.removeItem(EASED); } catch { /* private mode */ } } set('quality', s.value); if (!TIERS.includes(params.get('q'))) setTier(s.value === 'auto' ? autoTier : s.value); };
  row('Quality', [s], 'Lower this if the game runs slowly.');
  slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('motion', 'Camera motion', 0, 1, 'Speed zoom, roll and distortion');
  head('Sound'); toggle('muted', 'Mute all'); slider('voice', 'Voices', 0, 1, 'Narration and every character. Zero turns voices off.'); slider('music', 'Music'); slider('sfx', 'Effects'); toggle('captions', 'Sound captions');
  head('Story'); toggle('subtitles', 'Subtitles', 'Text for voiced lines. Lines without a voice always show.'); toggle('autoText', 'Advance dialogue automatically'); toggle('readNotes', 'Narrate archive notes', 'Off files them quietly in the Archive.'); slider('textSize', 'Text size', 0.8, 1.5); slider('textSpeed', 'Typing speed', 0.5, 3, 'For lines read without a voice.', 0.25); toggle('hints', 'Control hints');
  head('Assists'); toggle('assist', 'Gentler challenges', 'Half damage and wider timing windows. Scores stay off the leaderboard.'); slider('speed', 'Game speed', 0.5, 1, 'Slows fights, runs and tasks.', 0.1);
  head('Controls'); slider('sens', 'Look sensitivity', 0.4, 2); toggle('invert', 'Invert vertical look and steering'); toggle('toggleRun', 'Toggle run and boost', 'Press once instead of holding'); toggle('autoFire', 'Auto-fire on touch'); toggle('rumble', 'Vibration');
  toggle('online', 'Join the live Link', 'Share a room with other players while you play.');
  if (!coarse) {
    head('Key bindings');
    for (const [a, label] of ACTIONS) {
      const b = el('button', { id: 'k-' + a, textContent: prefs.keys[a].map(keyName).join(' / ') });
      b.onclick = () => { b.textContent = 'Press a key…'; input.capture = code => { if (code !== 'Escape') { for (const k in prefs.keys) { const rest = prefs.keys[k].filter(c => c !== code); prefs.keys[k] = rest.length ? rest : prefs.keys[a].filter(c => c !== code); } prefs.keys[a] = [code]; if (!prefs.keys.pause.includes('Escape')) prefs.keys.pause.push('Escape'); savePrefs(); } const y = box.scrollTop; buildOptions(); box.scrollTop = y; }; };
      row(label, [b]);
    }
    row('Defaults', [el('button', { textContent: 'Reset keys', onclick: () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOptions(); } })]);
  }
}
function buildHelp() {
  const k = a => prefs.keys[a].map(c => `<kbd>${keyName(c)}</kbd>`).join('');
  const rows = [['Move / steer', k('up') + k('left') + k('down') + k('right'), 'Left stick', 'Left stick'], ['Look', `Drag · ${k('lookL')}${k('lookR')}`, 'Drag right side', 'Right stick'], ['Use / strike / fire', `${k('act')} · click · ${k('dash')} to use`, 'Use', 'A / RT'], ['Shoot / cloak', `${k('alt')} · right-click`, 'Shoot', 'X'], ['Dodge / roll', k('dash'), 'Dodge', 'B'], ['Counter', `Strike just after a perfect dodge`, 'Strike after a perfect dodge', 'A after a perfect dodge'], ['Run / boost', k('run'), 'Run', 'RB'], ['Walk / brake', k('walk'), 'Ease the stick · Brake', 'LT'], ['Hear a line again', k('alt'), 'Again', 'X'], ['Skip dialogue', `Hold ${k('skip')}`, 'Hold Skip', 'Hold Y'], ['Choose', '<kbd>1</kbd>–<kbd>4</kbd>', 'Tap', 'D-pad + A'], ['Signal', k('signal'), 'Signal', 'Back'], ['Pause', k('pause'), 'II', 'Start']];
  $('helptable').innerHTML = '<tr><th></th><th>Keyboard</th><th>Touch</th><th>Gamepad</th></tr>' + rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
}
function buildChapters() {
  const box = $('chlist'), d = progress.data; box.replaceChildren(); let part = '', grid;
  CHAPTERS.forEach((c, i) => {
    if (c.part !== part) { part = c.part; grid = el('div', { className: 'chs' }); box.append(el('h3', { textContent: part }), grid); }
    const b = el('button', { className: (d.done & (1 << i) ? 'done ' : '') + (started(d) && d.ch === i ? 'cur' : '') }, el('span', { textContent: String(c.n).padStart(2, '0') }), c.title);
    b.dataset.ch = i; b.onclick = () => { sound.play('ui'); $('dlg-ch').close(); startGame(i, 0); }; grid.append(b);
  });
}
function buildArchive() {
  const box = $('arlist'), d = progress.data; $('h-ar').textContent = 'Archive'; box.replaceChildren();
  const live = new Set((game?.notes || []).map(n => n.title));
  const open = NOTES.filter(n => live.has(n.title) || (n.look !== undefined ? (d.looks | found) & (1 << n.look) : d.done & (1 << (n.ch - 1)) || (n.ch - 1 === d.ch && n.sc < d.sc)));
  if (!open.length) { box.append(el('p', { textContent: 'Nothing filed yet. Notes on the world and the people in it collect here as you play.' })); return; }
  let ch = 0; const seen = new Set();
  for (const n of open) { if (seen.has(n.title)) continue; seen.add(n.title); if (n.ch !== ch) { ch = n.ch; box.append(el('h3', { textContent: `${ch}. ${CHAPTERS[ch - 1].title}` })); } const h = el('h4', { textContent: n.title });
    if (voice.on) {
      const b = el('button', { className: 'mini listen', textContent: 'Listen' }); b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', `Listen: ${n.title}`);
      const set = on => { b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Stop' : 'Listen'; };
      b.onclick = () => { if (b.getAttribute('aria-pressed') === 'true') return voice.stopAside(); voice.stopAside(); set(true); voice.audition(n, n.ch, () => set(false)); };
      h.append(b);
    }
    box.append(h, el('p', { textContent: n.text })); }
}
function buildLog() {
  const box = $('arlist'); $('h-ar').textContent = 'Recap'; box.replaceChildren(...hud.log.map(l => { const p = el('p'); if (l.who || l.note) p.append(el('b', { textContent: (l.note ? l.title : nameOf(l.who)) + ': ' })); p.append(l.text); return p; }));
  if (!hud.log.length) box.append(el('p', { textContent: 'Nothing said yet.' }));
  requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
}

function bindUi() {
  const on = (id, fn, snd = 'ui') => $(id).addEventListener('click', () => { sound.play(snd); fn(); });
  const open = (id, build) => () => { build(); $(id).showModal(); };
  on('play', carryOn); on('raid', startRaid);
  on('chapters', open('dlg-ch', buildChapters)); on('archive', open('dlg-ar', buildArchive)); on('archive2', open('dlg-ar', buildArchive)); on('log', open('dlg-ar', buildLog));
  for (const s of ['', '2']) { on('settings' + s, open('dlg-settings', buildOptions)); on('help' + s, open('dlg-help', buildHelp)); }
  on('pause', pause); on('resume', resume); on('quit', toTitle, 'back'); on('endq', toTitle, 'back'); on('go', advance);
  on('restart', () => startGame(game.ci, game.si, { ...FRESH, pts: game.entry || 0 })); on('skipg', skipGoal); on('skipg2', skipGoal);
  on('retry', () => { game?.retry(); input.clear(); $('retry').blur(); });
  const tap = () => { if (input.enabled) input.edge.act = true; };
  // Touch advances on release so quick taps survive the double-tap guard.
  const onSkip = e => { const p = e.composedPath(); return p.includes($('skip')) || p.includes($('autov')) || p.includes($('again')); };
  on('again', () => { again(); $('again').blur(); });
  on('autov', () => { prefs.autoText = !prefs.autoText; savePrefs(); applyPrefs(); $('autov').blur(); }); let talkTouch = false;
  $('talk').addEventListener('pointerdown', e => { talkTouch = e.pointerType !== 'mouse'; });
  $('talk').addEventListener('pointerup', e => { if (e.pointerType !== 'mouse' && !onSkip(e)) tap(); });
  $('talk').addEventListener('click', e => { if (!onSkip(e) && !(talkTouch && e.detail)) tap(); talkTouch = false; });
  // Pressing anywhere on a task panel works like its button.
  $('task').addEventListener('pointerdown', e => {
    if (!input.enabled || game?.task?.base === 'seq' || e.composedPath().some(n => n instanceof HTMLButtonElement)) return;
    e.preventDefault(); input.press('act'); input.held.delete('act'); input.mouseHeld = true;
    const up = () => { input.mouseHeld = false; removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  $('prompt').addEventListener('click', () => { tap(); $('prompt').blur(); });
  let sigT = 0; const signal = () => { if (performance.now() - sigT < 600) return; sigT = performance.now(); const i = sig++ % SIGNALS.length; if (link.live) { link.signal(i); hud.feed(`You: ${SIGNALS[i]}`); sound.play('signal'); } };
  $('signal').addEventListener('click', () => { signal(); $('signal').blur(); });
  for (const d of document.querySelectorAll('#game dialog')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('back'); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.addEventListener('close', () => { input.capture = null; voice.stopAside(); });
    d.addEventListener('cancel', e => { if (input.capture) { e.preventDefault(); input.capture('Escape'); input.capture = null; } });
  }
  addEventListener('keydown', e => { if (screen === 'paused' && !document.querySelector('dialog[open]') && !e.repeat && prefs.keys.pause.includes(e.code)) { e.preventDefault(); resume(); } });
  input.onPause = () => setTimeout(pause, 0); input.onSignal = signal; input.onDevice = () => { ctxNow = null; syncTouch(); };
  input.onPadMenu = i => {
    const d = document.querySelector('dialog[open]'); if (d) { if (i === 1) d.close(); return; }
    if (screen === 'title' && (i === 0 || i === 9)) $('play').click(); else if (screen === 'paused' && (i === 0 || i === 9)) resume(); else if (screen === 'paused' && i === 1) resume();
  };
  hud.onPick = i => { if (input.enabled) input.edge.pick = i; };
  const hide = () => { keep(true); if (screen === 'play' && !QUICK) { if (busy) link.leave(); else pause(); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else { last = performance.now(); if (screen === 'play') goOnline(); } });
  addEventListener('pagehide', hide);
}

async function boot() {
  setLoad(0.1);
  try {
    const [V, R, A] = await Promise.all([import('./gfx/view.js'), import('./gfx/renderer.js'), import('./gfx/assets.js')]);
    G = V; const gpu = R.gpuName();
    if (gpu === null) return fail('Neuromancer needs WebGL 2. Try a current browser with hardware acceleration turned on.');
    autoTier = autoQuality({ gpu, mobile: coarse, cores: navigator.hardwareConcurrency || 4, memory: navigator.deviceMemory || 8, side: Math.min(window.screen?.width || 0, window.screen?.height || 0), cap: TRAILER || !coarse ? null : eased() });
    const q = params.get('q'); makeView($('scene'), TIERS.includes(q) ? q : TRAILER ? 'high' : prefs.quality === 'auto' ? autoTier : prefs.quality);
    const poll = setInterval(() => { const p = A.progress; if (p.asked) setLoad(0.15 + 0.8 * p.got / p.asked); }, 100);
    hud = new Hud(prefs); input = new Input($('scene'), prefs); input.bindTouch($('touch'));
    if (TRAILER) { clearInterval(poll); const { installTrailer } = await import('./trailer.js'); $('loading').hidden = true; document.body.dataset.screen = 'trailer'; await installTrailer({ view, hud, prefs }); return; }
    sound = new Sound(prefs); voice = new Voices(sound, prefs); voice.off = QUICK || params.get('voice') === '0';
    hud.voice = voice; voice.onRun = (l, sec) => hud.sub(l, sec);
    link = new Link({ status: netLabel, surge: () => { if (game) game.buff = N.surgeMs / 1000; hud.card('The Link is charged', 'Surge', 'Harder hits, more points', 2.5); sound.play('surge'); }, signal: (p, t) => { hud.feed(`${p.name}: ${t}`, p.color); sound.play('signal'); } });
    applyPrefs();
    await view.backdrop(); clearInterval(poll);
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  bindUi(); addEventListener('resize', resize);
  // iOS can report the old size while rotating
  addEventListener('orientationchange', () => { resize(); setTimeout(resize, 300); });
  window.visualViewport?.addEventListener('resize', () => { if (innerWidth !== view.R.cw || innerHeight !== view.R.ch) resize(); });
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('neuromancer', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { const d = store.get('neuromancer.local-v1'); if (d && validSave(d)) progress.data = d; }
  setLoad(1); view.fadeTo = 0; view.update(0.016); view.render(0.016);
  refresh(); show('title'); loading(false); sound.setMood('title'); sound.setAmb('street');
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { 'chapter-v1': 'Best chapter score', 'raid-v1': 'Best raid score' }, describe, apply: (d, gone) => { if (gone) { forget(); found = 0; } refresh(); }, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.NM = { get game() { return game; }, get raid() { return raid; }, get view() { return view; }, get input() { return input; }, get screen() { return screen; }, get busy() { return busy; }, get save() { return progress.data; }, hud, link, prefs, sound, voice, startGame, startRaid, skipGoal, advance, T, FEEL, CHAPTERS };
  const ch = +params.get('ch'); if (ch >= 1 && ch <= 24) startGame(ch - 1, Math.max(0, (+params.get('sc') || 1) - 1));
}
boot();
