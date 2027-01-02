// Boot, screens, the flow from scene to scene and the main loop.
import { T, FEEL } from './tuning.js';
import { ACTS, ERAS, BATTLE_START, CHAPTERS, BEATS, MODE_NAMES, chapterModes, blank, validSave, isDone, countDone, resumeAt, mark, record, recordSurvey, describe, BOOKMARK, bookmark, openBookmark } from './campaign.js';
import { Game, NO_INPUT } from './sim.js';
import { SURVEY_BEAT, TITLE_BEAT } from './modes/index.js';
import { spoken } from './lines.js';
import { Bot } from './bot.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link } from './live.js';
import { MODE, SURVEY_BOARD, NET } from './net.js';
import { Sound, scoreFor, onRadio } from './audio.js';
import { Hud, hintFor, nameOf } from './hud.js';
import { Governor, LEVELS as TIERS, QUALITY } from './quality.js';
import { clamp } from './util.js';
import { duration } from './voice.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: an autopilot hurries through each scene for automated tests. Nothing is recorded.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const beatAt = i => (i === SURVEY_BEAT.i ? SURVEY_BEAT : BEATS[clamp(i | 0, 0, BEATS.length - 1)]);

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'the-dark-forest.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const LEVELS = ['auto', ...TIERS];
const prefs = { quality: 'auto', voice: 1, music: 0.6, sfx: 0.8, muted: false, subs: true, notes: true, story: 'full', manual: false, assist: false, speed: 1,
  shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.3 : 1, dof: 1, rumble: true, invert: false, invertFly: false, sens: 1, hints: true, text: 1, live: true, keys: clone(DEFAULT_KEYS) };
const kept = TRAILER ? null : store.get(PREF);
if (kept && typeof kept === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof kept[k] === typeof prefs[k]) prefs[k] = kept[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(kept.keys?.[k]) && kept.keys[k].length) prefs.keys[k] = kept.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
for (const k of ['voice', 'music', 'sfx', 'shake', 'flash', 'motion', 'dof']) prefs[k] = clamp(prefs[k], 0, 1);
prefs.speed = clamp(prefs.speed, 0.5, 1); prefs.text = clamp(prefs.text, 0.85, 1.5); prefs.sens = clamp(prefs.sens, 0.3, 2.5);
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };

// ---------------------------------------------------------------- state
let view, hud, input, sound, link;
let game = null, demo = null, bot = null, screen = 'loading', journalAll = false, run = null;
let acc = 0, last = 0, runId = 0, fails = 0, endT = -1, result = null, chain = Promise.resolve(), flareCd = 0, netT = 0, pick = 0, stopT = 0, slowT = 0, pausedLine = null;
const taught = new Set(), gov = new Governor(coarse ? 26 : 40);

function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function loading(on, kicker, text, tip) {
  const l = $('loading');
  if (on) { $('loadkicker').textContent = kicker; $('loadtext').textContent = text; $('loadtip').textContent = tip || ''; $('loadbar').style.setProperty('--v', 0.1); l.hidden = false; l.classList.remove('done'); requestAnimationFrame(() => $('loadbar').style.setProperty('--v', 0.7)); }
  else { $('loadbar').style.setProperty('--v', 1); l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 420); }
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
  input.enabled = name === 'play'; input.clear(); input.mode = ''; if (game) game.clearInput();
  syncInput();
  if (name !== 'play') sound.update(null, []);
}
const focus = id => { if (!coarse) $(id)?.focus({ preventScroll: true }); };

function inputMode(g) {
  if (!g) return '';
  if (result && !$('result').hidden) return 'menu';
  if (g.roam) return 'play';
  if (g.blocked || g.mode === 'talk' || g.phase !== 'play') return 'talk';
  return 'play';
}
function syncInput() {
  const t = input.device === 'touch', g = game, m = inputMode(g);
  if (m !== input.mode) { input.mode = m; input.clear(); }
  document.body.classList.toggle('touch', t);
  const P = g ? g.m.pad : {};
  input.choosing = !!g?.choice;
  input.rig = m === 'play' && !!P.rig;
  input.look = m !== 'play' || !!P.look;
  const play = m === 'play';
  input.fly = !!g && g.mode === 'fly';
  input.autoRun = !!g && (g.mode === 'walk' || g.mode === 'forest' || g.mode === 'crawl');
  input.spaceActs = play && !!P.act && !P.alt;
  input.holdFire = play && g.mode === 'guard';
  input.autoGo = play && g.mode === 'drive';
  input.point = play && !!P.point;
  const on = t && screen === 'play' && m === 'play' && !P.rig;
  if ($('touch').hidden === on) $('touch').hidden = !on;
  if (!on) return;
  const L = { act: input.autoGo && !g.m.V.sail ? null : P.act, alt: P.alt, sink: P.down, run: input.autoRun ? null : P.run };
  for (const b of $('pads').children) {
    const l = L[b.dataset.act];
    if (b.hidden === !!l) { b.hidden = !l; if (!l) input.touch.held.delete(b.dataset.act); }
    if (l && b.firstChild.textContent !== l) b.firstChild.textContent = l;
  }
}

// ---------------------------------------------------------------- title and chapters
async function startDemo() {
  const id = runId, g = new Game(TITLE_BEAT);
  try { if (!await build(g, id) || id !== runId) return; } catch (e) { console.warn(e); return; }
  demo = g; view.noMarks = true; view.shift = null; view.fade = 1; view.peers = []; view.cine = null;
}
// ---------------------------------------------------------------- autosave
// The scene reached goes to the shared save; the point inside it stays on this device.
let saveT = 0;
const saved = () => (AUTO ? null : openBookmark(store.get(BOOKMARK), resumeAt(progress.data)));
function autosave(i = game?.beat.i, snap) {
  if (AUTO || !run || run.ci < 0 || !BEATS[i] || result?.won) return;
  saveT = T.autosaveS;
  if (progress.data.at !== i) progress.checkpoint(mark(progress.data, i));
  store.set(BOOKMARK, bookmark(run, i, snap === undefined ? game?.snapshot() ?? null : snap));
}
function leaveGame() { if (game) autosave(); quiet(); runId++; link.leave(); sound.hush(); game = null; result = null; run = null; endT = -1; pausedLine = null; }
function toTitle() {
  leaveGame(); progress.menu(); refresh(); show('title'); sound.score('theme'); focus('play');
  if (!demo) startDemo();
}
function refresh() {
  const d = progress.data, n = countDone(d), b = BEATS[resumeAt(d)], bm = saved(), going = n > 0 || d.at > 0 || !!bm;
  $('playlabel').textContent = going ? 'Continue' : 'Begin the story';
  $('playsub').textContent = `Chapter ${b.ch.n} · ${b.ch.title}` + (going && b.ch.beats.length > 1 ? ` · scene ${b.bi + 1} of ${b.ch.beats.length}` : '');
  $('chapsub').textContent = `All ${CHAPTERS.length} chapters, fully voiced`;
  $('surveysub').textContent = d.survey ? `Best ${fmt(d.survey)} · rescue twelve lifeboats` : 'Co-op rescue through the burning fleet';
  $('record').textContent = going ? describe(d) : '';
  $('m-live').setAttribute('aria-checked', String(prefs.live)); $('m-solo').setAttribute('aria-checked', String(!prefs.live));
  document.body.dataset.cleared = n;
  if (screen === 'select') buildSelect();
}
function openSelect(ci = BEATS[resumeAt(progress.data)].ci) {
  if (game || run) { leaveGame(); progress.menu(); }
  pick = clamp(ci, 0, CHAPTERS.length - 1); show('select'); buildSelect(); sound.score('theme');
  $('chaplist').querySelector('[aria-current=true]')?.scrollIntoView({ block: 'center' });
  focus('chapgo');
  if (!demo) startDemo();
}
function buildSelect() {
  const d = progress.data, cl = $('chaplist');
  $('selcount').textContent = `${countDone(d)} / ${CHAPTERS.length} chapters`;
  if (!cl.children.length) CHAPTERS.forEach((c, i) => {
    if (!i || CHAPTERS[i - 1].act !== c.act) { const h = el('li', 'act', ACTS[c.act]); h.setAttribute('role', 'presentation'); cl.append(h); }
    const li = el('li'), b = el('button'); b.dataset.ch = c.n;
    b.append(el('i', '', String(c.n)), el('span', '', c.title), el('em'));
    b.onclick = () => { pick = i; sound.play('click'); buildSelect(); $('scenelist').scrollTop = 0; };
    if (!coarse) b.ondblclick = () => launch(c.first);
    li.append(b); cl.append(li);
  });
  for (const b of cl.querySelectorAll('button')) { const i = b.dataset.ch - 1; b.setAttribute('aria-current', String(i === pick)); b.lastChild.textContent = isDone(d, i) ? '✓' : ''; }
  const c = CHAPTERS[pick];
  $('chapkicker').textContent = `Chapter ${c.n} · ${ACTS[c.act]}`; $('chapera').textContent = ERAS[c.act]; $('chaptitle').textContent = c.title; $('chapblurb').textContent = c.blurb;
  $('chapwho').textContent = `${c.pov} · ${chapterModes(c).join(', ')}`;
  $('scenelist').replaceChildren(...c.beats.map(s => {
    const li = el('li', s.i === d.at && d.at ? 'here' : ''), b = el('button'); b.dataset.beat = s.i;
    b.append(el('span', '', s.goal), el('em', '', MODE_NAMES[s.mode]));
    b.onclick = () => { sound.play('click'); launch(s.i); };
    li.append(b); return li;
  }));
}

// ---------------------------------------------------------------- flow
const newRun = (b, whole) => ({ ci: b.ci, score: 0, stats: { tasks: 0, finds: 0, answers: 0, perfect: 0 }, heard: [], whole });

async function launch(i, { retry = false, carry = null, carryAt = 0, flow = false, resume = null } = {}) {
  const b = beatAt(i), id = ++runId;
  if (!retry) fails = 0;
  if (resume) { run = resume.run; progress.start(MODE); }
  else if (!run || run.ci !== b.ci || (!flow && !retry)) {
    run = newRun(b, b.bi === 0);
    if (!AUTO) progress.start(b.ci < 0 ? SURVEY_BOARD : MODE);
  }
  game = null; demo = null; result = null; endT = -1; stopT = slowT = 0; pausedLine = null;
  quiet(); if (!carry) sound.hush();
  const snap = resume?.snap || null;
  autosave(b.i, snap);
  const opening = (b.bi === 0 || (b.i === BATTLE_START && !flow)) && !retry && !snap;
  if (!flow || opening) loading(true, retry ? 'Once more' : snap ? `Resuming chapter ${b.ch.n}` : b.ci < 0 ? 'Shared rescue' : `Chapter ${b.ch.n}`, retry ? b.goal : b.ch.title, snap ? b.goal : opening && b.ch.blurb ? b.ch.blurb : '');
  else { view.fade = 1; view.render(view.g, 0); }
  show('loading');
  const n = b.ch.n; sound.voices.keep = n;
  if (n && !QUICK) await Promise.race([sound.voices.load(n), new Promise(r => setTimeout(r, T.voiceWaitMs))]);
  if (id !== runId) return;
  const nx = BEATS[b.i + 1], same = nx && nx.ci === b.ci;
  const g = new Game(b, { assist: prefs.assist, fails, seed: b.ci < 0 ? Date.now() % 1e6 : fails, dur: l => sound.dur(n, l.v), title: opening && !QUICK,
    keep: prefs.story !== 'brief', manual: prefs.manual, pace: true, carryOn: !!same && prefs.story === 'full' && !QUICK, carry, carryAt, resume: snap });
  if (QUICK) g.god = true;
  try { if (!await build(g, id) || id !== runId) return; }
  catch (e) { console.warn(e); if (id === runId) fail('This scene failed to load. Check your connection and try again.'); return; }
  if (carry && g.line === carry[0]) {
    if (sound.line?.i === g.line.v) g.lineT = sound.clock;
    else if (carryAt > 0 && g.voiced) { g.lineT = g.lineDur; g.events = g.events.filter(e => e.type !== 'line'); } // it ended while loading
  }
  game = g; bot = AUTO ? new Bot({ skip: QUICK, dwell: QUICK ? 0.05 : 2 }) : null; acc = 0;
  view.cine = null; view.noMarks = false; view.shift = null; view.fade = 1; view.peers = [];
  hud.reset(g, run.score);
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  show('play'); loading(false);
  if (opening) hud.banner(b.ci < 0 ? 'Shared rescue' : `Chapter ${b.ch.n} · ${b.ch.pov}`, b.ch.title, b.ci < 0 ? b.goal : ERAS[b.ch.act], QUICK ? 0.5 : 4);
  else if (snap) hud.banner('Welcome back', '', b.goal, 2.8);
  else if (g.mode !== 'talk') hud.banner(MODE_NAMES[g.mode], '', b.goal, QUICK ? 0.4 : 2.4);
  const kind = g.mode + (g.o.kind || '');
  hud.hint(AUTO ? '' : hintFor(g, input.device, prefs.keys), taught.has(kind) ? 6 : 12); taught.add(kind);
  sound.score(scoreFor(b));
  if (prefs.live) link.attach(g); else link.leave();
  netLabel(true);
  if (n && !QUICK) setTimeout(() => { if (id === runId) { sound.voices.load(n + 1); if (nx) view.preload(nx); } }, 5000);
  last = performance.now(); gov.reset();
}

function pause() {
  if (screen !== 'play' || !game) return;
  const others = [...link.peers.values()].filter(p => p.beat !== game.beat.i && (BEATS[p.beat] || p.beat === SURVEY_BEAT.i));
  link.leave();
  pausedLine = game.line && sound.clock >= 0 ? { l: game.line, at: sound.clock } : null; quiet(); sound.hush();
  const b = game.beat;
  $('pausekicker').textContent = b.ci < 0 ? b.ch.title : `Chapter ${b.ch.n} · ${b.ch.title}`;
  $('pausenote').textContent = b.ci < 0 || AUTO ? b.goal : `${b.goal}. Progress saves automatically.`;
  autosave();
  $('follow').replaceChildren(...others.slice(0, 3).map(p => { const x = el('button', '', `Join ${p.name}: ${beatAt(p.beat).ch.title}`); x.onclick = () => launch(p.beat); return x; }));
  $('skipscene').disabled = !!result?.won; $('skipscene').hidden = b.ci < 0;
  show('paused'); focus('resume');
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0;
  game.manual = prefs.manual;
  if (pausedLine && game.line === pausedLine.l) { game.lineT = pausedLine.at; speak(game, pausedLine.l, pausedLine.at); }
  pausedLine = null;
  if (prefs.live) link.attach(game);
  if (result) focus('rgo');
}
function skipScene() {
  const b = game.beat; if (b.ci < 0) return;
  run.whole = false;
  if (b.i + 1 < BEATS.length) launch(b.i + 1, { flow: true }); else ending();
}

function finish(won) {
  const g = game, b = g.beat;
  if (!won) { fails++; result = { won: false, score: 0 }; endT = 0; syncInput(); return; }
  run.score = Math.min(T.maxScore, run.score + g.score);
  for (const k in run.stats) run.stats[k] += g.stats[k];
  run.heard.push(...g.heard);
  link.cleared();
  const nx = BEATS[b.i + 1];
  if (b.ci >= 0 && nx && nx.ci === b.ci) {
    const at = sound.clock;
    launch(nx.i, { flow: true, carry: g.carry, carryAt: g.carry && at >= 0 ? at : g.carryAt || 0 });
    return;
  }
  const d = progress.data, score = Math.min(T.maxScore, run.score + (b.ci >= 0 && run.whole ? T.ptsChapter : 0));
  result = { won: true, score, best: b.ci < 0 ? score > d.survey : score > d.best && d.best > 0 }; endT = 0;
  if (!AUTO) {
    const pub = !prefs.assist && prefs.speed === 1 && score > 0 && run.whole ? score : null;
    progress.finish(pub, b.ci < 0 ? recordSurvey(d, score) : record(d, b.ci, score, run.stats.finds));
    if (b.ci >= 0) store.set(BOOKMARK, null);
  }
  sound.play('done');
  syncInput();
}
const rows = list => list.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]);
function showResult() {
  const g = game, b = g.beat, r = result, nx = BEATS[b.i + 1];
  $('result').classList.toggle('lost', !r.won);
  $('result').dataset.won = r.won ? '1' : '0'; $('result').dataset.score = r.score;
  $('rkicker').textContent = !r.won ? 'Setback' : b.ci < 0 ? 'Rescue complete' : `Chapter ${b.ch.n} complete${r.best ? ' · new best' : ''}`;
  $('rtitle').textContent = r.won ? b.ch.title : g.failed;
  const st = run.stats;
  $('rstats').replaceChildren(...rows([[b.ci < 0 ? 'Lifeboats reached' : 'Objectives', st.tasks], ['Discoveries', st.finds], ['Insights', st.answers], ['Clean work', st.perfect]].filter(x => x[1])));
  const notes = r.won ? b.ch.notes || [] : [];
  $('rnotes').replaceChildren(...notes.map((n, i) => entry(n, i, notes, true))); $('rnotes').scrollTop = 0;
  $('rnext').textContent = !r.won ? (fails > 1 ? 'Each attempt is a little more forgiving.' : 'Try again, or pass this scene by.') : b.ci < 0 ? 'A few more lives carried out of the fire.' : nx ? `Next: Chapter ${nx.ch.n} · ${nx.ch.title}` : 'The story is told.';
  $('rgo').textContent = !r.won ? 'Try again' : b.ci < 0 ? 'Fly again' : 'Continue';
  $('ralt').hidden = r.won || b.ci < 0;
  $('rscore').textContent = '0'; r.t = 0;
  hud.vis('result', true); hud.cls('hud', 'over', true); hud.clear();
  syncInput(); focus('rgo');
  if (notes.length && prefs.notes && !QUICK && sound.dur(b.ch.n, notes[0].v)) {
    const tok = ++reading;
    setTimeout(() => { if (tok === reading && screen === 'play') readAloud($('rnotes'), notes, 0); }, T.notesAfterMs);
  }
}
function onward() {
  if (!result || !game) return;
  const i = game.beat.i;
  if (!result.won) launch(i, { retry: true }); else if (i === SURVEY_BEAT.i) launch(i); else if (i + 1 < BEATS.length) launch(i + 1); else ending();
}
function ending() {
  leaveGame(); progress.menu();
  const d = progress.data;
  $('estats').replaceChildren(...rows([['Chapters completed', `${countDone(d)} / ${CHAPTERS.length}`], ['Total score', fmt(d.total)], ['Best chapter', fmt(d.best)], ['Discoveries', fmt(d.finds)]]));
  show('ending'); sound.score('farewell'); focus('ehome'); startDemo();
}

// ---------------------------------------------------------------- multiplayer
const calling = () => { const c = link.world?.call; return !!c?.live && !c.by.includes(link.seat) && link.n.o !== c.n; };
function signal() {
  if (!game || screen !== 'play') return;
  if (calling()) { if (link.answer()) { hud.feed('You answer the roll call'); sound.play('lock'); } return; }
  if (!link.live || !link.peers.size) return;
  if (flareCd > 0) { sound.play('deny'); return; }
  if (link.flare()) { flareCd = T.flareCooldownS; hud.feed('Signal relayed'); sound.play('flare', 0.7); view.flash(0.08, [0.6, 0.85, 1]); }
}
function netLabel(force) {
  if (!game) return;
  const s = link.status, n = link.peers.size;
  hud.text('net', !prefs.live ? 'Solo' : s === 'live' ? `Live · ${n + 1}` : s === 'off' ? 'Offline' : s === 'retrying' ? 'Reconnecting' : 'Connecting');
  hud.cls('net', 'live', s === 'live');
  hud.data('peers', n);
  const w = link.world, on = s === 'live' && n > 0 && !!w;
  hud.vis('party', on); view.peers = on ? link.here : [];
  if (!on) return;
  hud.bar('chartfill', w.until ? 1 : w.chart / NET.goal);
  const key = [...link.peers.values()].map(p => p.id + ':' + p.beat + ':' + Math.round(p.g * 10)).join();
  if (force || key !== netLabel.key) {
    netLabel.key = key;
    $('roster').replaceChildren(...[...link.peers.values()].map(p => { const li = el('li', p.beat === game.beat.i ? 'here' : ''); li.append(el('span', '', p.name), el('span', '', p.beat === game.beat.i ? `here · ${Math.round(p.g * 100)}%` : beatAt(p.beat).ch.title)); return li; }));
  }
  const call = w.call.live, open = calling();
  hud.vis('flare', true); hud.cls('flare', 'call', open);
  const k = input.device === 'keys' ? ` (${keyName(prefs.keys.flare[0])})` : '';
  hud.text('flare', call ? (open ? `Answer roll call${k}` : `Answered ${w.call.by.length}/${w.call.need}`) : flareCd > 0 ? `Relay in ${Math.ceil(flareCd)}` : `Relay signal${k}`);
  $('flare').disabled = call ? !open : flareCd > 0;
}
const net = {
  status: () => netLabel(true),
  join: p => hud.feed(`${p.name} joins the fleet`),
  part: p => hud.feed(`${p.name} has left the fleet`),
  move: p => { if (game && p.beat === game.beat.i) hud.feed(`${p.name} is here with you`); },
  flare: p => { if (!game) return; game.aid(); hud.feed(`${p?.name || 'A crewmate'} relayed a signal`); },
  chart: () => { if (!game) return; game.aid(); game.add(150, 'Readiness complete'); hud.banner('Shared fleet', 'Full readiness', 'The whole crew is refreshed', 2.6); },
  call: c => { hud.banner('Fleet Control', 'All hands, report in', `${c.need} must answer`, 2.6); sound.play('call'); },
  callEnd: held => { if (!game) return; if (held) { game.aid(); game.add(100, 'All hands accounted for'); } else hud.feed('The roll call went unanswered'); },
};

// ---------------------------------------------------------------- events
function speak(g, l, at = 0) { if (l.v !== undefined) sound.say(g.beat.ch.n, l.v, { at, radio: onRadio(g, l) }); }
function onEvents(g, evs) {
  for (const e of evs) {
    view.handle(g, e); hud.handle(g, e);
    switch (e.type) {
      case 'line': {
        const cur = g.choice ? g.choice.l : g.line;
        if (e.l === cur) { speak(g, e.l, e.at || 0); const q = g.queue.find(q => q.l.v !== undefined); if (q) sound.ahead(g.beat.ch.n, q.l.v); }
        break;
      }
      case 'hush': sound.hush(); break;
      case 'task': if (!e.by) link.deed(e.t.opt ? 2 : 1); input.rumble(0.3, 40); break;
      case 'gate': case 'right': link.deed(1); break;
      case 'stumble': input.rumble(0.7, 140); if (FEEL.hitStop) stopT = T.hitStopMs / 1000; break;
      case 'fx':
        if (!e.again && ['boom', 'crash', 'crack', 'shot', 'pierce', 'quake', 'vaporize', 'strike', 'collide'].includes(e.fx)) { input.rumble(0.8, 200); if (FEEL.slowMo && (e.fx === 'pierce' || e.fx === 'strike')) slowT = T.slowMoS; }
        break;
      case 'dragon': case 'smite': input.rumble(0.6, 150); break;
      case 'evaded': if (FEEL.slowMo) slowT = T.slowMoS * 0.5; break;
      case 'done': finish(true); return;
      case 'fail': input.rumble(0.8, 200); finish(false); break;
    }
  }
}

// ---------------------------------------------------------------- loop
function adapt(raw) {
  if (prefs.quality !== 'auto' || params.has('q')) return;
  const a = gov.sample(raw), R = view.R;
  if (a === 'scale') { R.dyn = gov.scale; R.resize(view.w, view.h, devicePixelRatio || 1); }
  else if (a === 'tier') { const i = TIERS.indexOf(R.level); if (i > 0) { view.setQuality(TIERS[i - 1]); $('scene').dataset.quality = R.level; } }
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, Math.min(5, (now - last) / 1000)); last = now;
  const dt = Math.min(raw, 0.2);
  input.pollPad(dt);
  if (demo && (screen === 'title' || screen === 'ending' || screen === 'select')) {
    demo.step(dt, NO_INPUT); demo.events.length = 0;
    view.fade = Math.max(0, view.fade - dt * 0.8); view.render(demo, dt); adapt(raw);
    return;
  }
  if (screen !== 'play' || !game) return;
  const g = game, h = 1 / T.stepHz;
  g.assistAim = input.device !== 'keys' || prefs.assist; g.peers = link.here.length; view.mouth = sound.level; view.clock = g.choice && sound.line?.i === g.choice.l.v ? sound.clock : -1;
  // keep the script in step with the voice
  if (g.line && g.voiced) {
    const L = sound.line;
    if (L && L.i === g.line.v && L.n === g.beat.ch.n) {
      L.age = (L.age || 0) + raw;
      if (sound.c.state === 'running' && (L.src || L.age < 1.5)) g.lineT = Math.min(sound.clock, g.lineDur - T.lineGapS - 0.01);
      else if (L.age > 1.5) sound.hush(); // the audio clock has stalled; carry on with subtitles
    }
  }
  let speed = QUICK ? 6 : prefs.speed;
  if (stopT > 0) { stopT -= dt; speed = 0.05; } else if (slowT > 0) { slowT -= dt; speed *= T.slowMoScale; }
  g.speechDt = QUICK ? h : h / speed;
  acc += (QUICK ? Math.min(raw, 0.25) : dt) * speed;
  let n = 0; const maxN = QUICK ? 100 : T.maxCatchUpSteps;
  while (acc >= h - 1e-6 && n++ < maxN) {
    let inp = bot ? bot.input(g, h) : input.read(h);
    if (g.mode === 'command' && !bot) {
      if (inp.drag) { const q = view.pick(inp.sx, inp.sy); if (q) { inp.wx = q.x; inp.wz = q.z; } else inp.drag = false; }
      else if (view.w < view.h) [inp.mx, inp.my] = [-inp.my, inp.mx]; // the field is turned on tall screens
    }
    if (!g.m.ownsLook && (inp.lx || inp.ly) && !input.rig) {
      view.lookIn = [(view.lookIn?.[0] || 0) + inp.lx, (view.lookIn?.[1] || 0) + inp.ly]; inp = { ...inp, lx: 0, ly: 0 };
    }
    g.step(h, inp); acc -= h;
    if (g.done || g.failed) break;
  }
  if (n >= maxN || g.done) acc = 0;
  flareCd = Math.max(0, flareCd - dt);
  link.update(dt); netT -= dt; if (netT <= 0) { netT = 0.25; netLabel(); }
  const evs = g.events.splice(0);
  sound.update(g, evs);
  onEvents(g, evs);
  if (game !== g) return;
  if (!result && ((saveT -= raw) <= 0 || evs.some(e => e.type === 'task' || e.type === 'right'))) autosave();
  syncInput();
  if (result) {
    endT += dt;
    if (endT > (QUICK ? 0.2 : result.won ? 0.8 : 1.2) && $('result').hidden) showResult();
    if (!$('result').hidden) { result.t += dt; const k = Math.min(1, result.t / 0.9); $('rscore').textContent = fmt(result.score * (1 - (1 - k) ** 3)); }
  }
  view.fade = Math.max(0, view.fade - dt * 2.2);
  view.render(g, dt * (slowT > 0 ? T.slowMoScale : 1));
  hud.update(g, dt, input.device);
  adapt(raw);
}

// ---------------------------------------------------------------- log
// Field notes are read aloud in turn, from the one chosen to the end of the chapter.
let reading = 0, reader = null;
function markReading() {
  for (const b of document.querySelectorAll('.listen')) {
    const on = b.parentNode === reader; b.setAttribute('aria-pressed', String(on)); b.parentNode.classList.toggle('reading', on);
  }
}
function quiet() { reading++; if (reader) { reader = null; sound.hush(); markReading(); } }
async function readAloud(box, notes, i) {
  quiet(); const tok = reading, n = notes[i]; if (!n) return;
  reader = box.children[i]; markReading();
  await sound.voices.load(n.ch);
  if (tok !== reading) return;
  if (!sound.dur(n.ch, n.v)) { quiet(); return; }
  if (box.id === 'rnotes') box.scrollTo({ top: reader.offsetTop, behavior: calm ? 'auto' : 'smooth' });
  sound.say(n.ch, n.v, { end: () => setTimeout(() => { if (tok === reading) readAloud(box, notes, i + 1); }, T.lineGapS * 1500) });
  if (notes[i + 1]) sound.ahead(n.ch, notes[i + 1].v);
}
function entry(n, i, notes, card = false) {
  const e = el('div', 'entry'); e.append(el('b', '', n.title), el('p', '', n.text));
  if (sound.canSpeak && duration(n.ch, n.v)) {
    const b = el('button', 'listen icon'); b.setAttribute('aria-label', `Listen: ${n.title}`); b.setAttribute('aria-pressed', 'false');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="go" d="M8 5v14l11-7z"/><path class="stop" d="M6 6h12v12H6z"/></svg>';
    b.onclick = () => {
      const stop = reader === e;
      if (card) { prefs.notes = !stop; savePrefs(); }
      if (stop) quiet(); else readAloud(e.parentNode, notes, i);
    };
    e.prepend(b); e.classList.add('voiced');
  }
  return e;
}
function said(l) { const e = el('p', 'said' + (l.w ? '' : ' narr')); if (l.w) e.append(el('b', '', nameOf(l.w))); e.append(l.t ?? l.q); return e; }
function openJournal() {
  const sel = $('jchap');
  if (!sel.children.length) CHAPTERS.forEach((c, i) => { const o = el('option', '', `${c.n}. ${c.title}`); o.value = i; sel.append(o); });
  sel.value = game?.beat.ci >= 0 ? game.beat.ci : screen === 'select' ? pick : BEATS[resumeAt(progress.data)].ci;
  fillJournal(); $('dlg-journal').showModal(); $('jbody').scrollTop = 0;
}
function fillJournal() {
  const c = CHAPTERS[+$('jchap').value], body = $('jbody'), d = progress.data; quiet(); body.textContent = '';
  const here = game && game.beat.ci === c.ci, open = isDone(d, c.ci) || journalAll;
  body.append(el('p', 'note', c.blurb));
  if (!open && !here) body.append(el('p', 'note', 'Not yet reached.'));
  else {
    const notes = c.notes.filter(n => open || n.b <= game.beat.bi);
    if (notes.length) { const box = el('div'); box.append(...notes.map(entry)); body.append(el('h3', '', 'Notes'), box); }
    let lines;
    if (here) lines = [...run.heard, ...game.heard];
    else { const wrong = new Set(); for (const l of spoken(c)) if (l.a) for (const a of l.a) if (!a.ok) a.r.forEach(r => wrong.add(r)); lines = c.lines.filter(l => !wrong.has(l)); }
    lines = lines.filter(l => !l.title);
    if (lines.length) body.append(el('h3', '', 'Transcript'), ...lines.map(said));
  }
  if (!journalAll) { const b = el('button', '', 'Reveal every chapter'); b.style.marginTop = '16px'; b.onclick = () => { journalAll = true; fillJournal(); }; body.append(b); }
}

// ---------------------------------------------------------------- settings and help
function applyPrefs() {
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, dof: prefs.dof });
  FEEL.slowMo = prefs.motion > 0.2;
  document.documentElement.style.setProperty('--ts', prefs.text); document.documentElement.style.setProperty('--tsz', prefs.text);
  sound.apply();
  const q = wantQuality() || view.R.auto;
  if (q !== view.R.level && (prefs.quality !== 'auto' || applyPrefs.q !== prefs.quality)) { view.setQuality(q); $('scene').dataset.quality = q; }
  applyPrefs.q = prefs.quality;
}
const wantQuality = () => (TIERS.includes(params.get('q')) ? params.get('q') : prefs.quality === 'auto' ? undefined : prefs.quality);
function buildOpts() {
  const o = $('opts'); o.textContent = '';
  const row = (label, c) => { const r = el('label', 'opt'); r.append(el('span', '', label), c); o.append(r); return c; };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const range = (k, label, min = 0, max = 1, step = 0.05) => { const i = row(label, el('input')); Object.assign(i, { type: 'range', min, max, step, value: prefs[k], id: 'o-' + k }); i.oninput = () => set(k, +i.value); };
  const toggle = (k, label) => { const b = row(label, el('button', '', prefs[k] ? 'On' : 'Off')); b.id = 'o-' + k; b.setAttribute('aria-pressed', String(prefs[k])); b.onclick = () => { set(k, !prefs[k]); b.textContent = prefs[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', String(prefs[k])); }; };
  const choice = (k, label, list) => { const s = row(label, el('select')); s.id = 'o-' + k; for (const [v, t] of list) { const op = el('option', '', t); op.value = v; s.append(op); } s.value = prefs[k]; s.onchange = () => set(k, s.value); };
  o.append(el('h3', '', 'Sound and story'));
  range('voice', 'Voices'); range('music', 'Music'); range('sfx', 'Effects'); toggle('muted', 'Mute all'); toggle('subs', 'Subtitles'); toggle('notes', 'Read field notes aloud after each chapter');
  choice('story', 'Story pacing', [['full', 'Every line, flowing on'], ['wait', 'Every line, within its scene'], ['brief', 'Trim lines I outrun']]);
  toggle('manual', 'Wait for me in conversations');
  o.append(el('h3', '', 'Play'));
  toggle('assist', 'Assist: gentler timing and wider margins'); range('speed', 'Game speed', 0.5, 1, 0.1);
  toggle('hints', 'Show hints'); range('text', 'Text size', 0.85, 1.5);
  choice('quality', 'Graphics quality', LEVELS.map(l => [l, l === 'auto' ? `Automatic (${QUALITY[view.R.auto].name})` : QUALITY[l].name]));
  o.append(el('h3', '', 'Comfort'));
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion'); range('dof', 'Depth of field'); toggle('rumble', 'Vibration');
  range('sens', 'Look sensitivity', 0.3, 2.5, 0.1); toggle('invert', 'Invert look'); toggle('invertFly', 'Invert flight');
  if (!coarse) {
    o.append(el('h3', '', 'Keys'));
    for (const [a, label] of ACTIONS) {
      const b = row(label, el('button', '', prefs.keys[a].map(keyName).join(' / ')));
      b.onclick = () => { b.textContent = 'Press a key'; input.capture = code => { if (code !== 'Escape' || a === 'pause') { for (const k in prefs.keys) if (k !== a && prefs.keys[k].length > 1) prefs.keys[k] = prefs.keys[k].filter(c => c !== code); prefs.keys[a] = [code]; savePrefs(); } buildOpts(); }; };
    }
    const r = row('Restore default keys', el('button', '', 'Reset')); r.onclick = () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOpts(); };
  }
}
function buildHelp() {
  const k = a => prefs.keys[a].map(keyName).join(' / ');
  const list = [['', 'Keyboard and mouse', 'Touch', 'Gamepad'], ['Move, steer', ['up', 'left', 'down', 'right'].map(a => keyName(prefs.keys[a][0])).join(' '), 'Left thumb', 'Left stick'],
    ['Look', `Drag, ${['lookL', 'lookU', 'lookD', 'lookR'].map(a => keyName(prefs.keys[a][0])).join(' ')}`, 'Drag right side', 'Right stick'],
    ['Use, act', `${k('act')} / click`, 'Large button', 'A / X'], ['Dodge, roll, brake, rise', k('alt'), 'Second button', 'B / RB'], ['Fire in gunnery', `${k('act')} / hold click`, 'Large button', 'RT / A'], ['Sink when weightless', k('sink'), 'Sink', 'LB'],
    ['Run, boost', k('run'), 'Push stick far', 'RT'], ['Next line', k('next'), 'Next', 'Y'], ['Skip dialogue', k('skip'), 'Skip', 'D-pad down'], ['Relay signal', k('flare'), 'Relay signal', 'D-pad up'],
    ['Archive', k('journal'), 'Book icon', 'Back'], ['Pause', k('pause'), 'Pause icon', 'Start']];
  $('helptable').replaceChildren(...list.map((r, i) => { const tr = el('tr'); tr.append(...r.map(c => el(i ? 'td' : 'th', '', c))); return tr; }));
}

// ---------------------------------------------------------------- wiring
function next() { if (game?.line && screen === 'play' && game.lineT > 0.15) game.advance(); }
function skipTalk() { if (!game || screen !== 'play' || game.choice) return; game.skip(); if (game.phase === 'end' && !game.busy) game.endT = Math.max(game.endT, T.wrapS); }
function moveFocus(d) {
  const bs = [...$('choices').querySelectorAll('button:not(:disabled)')]; if (!bs.length) return;
  const at = bs.indexOf(document.activeElement); bs[at < 0 ? (d > 0 ? 0 : bs.length - 1) : (at + d + bs.length) % bs.length].focus();
}
function menu(a, i) {
  if (document.querySelector('dialog[open]')) return;
  if (a === 'back') { if (screen === 'paused') resume(); else if (screen === 'select') toTitle(); return; }
  if (a === 'pad') {
    const root = screen === 'play' ? (game?.choice ? $('choices') : $('result')) : $(screen === 'paused' ? 'pausemenu' : screen); if (!root) return;
    const bs = [...root.querySelectorAll('button')].filter(b => !b.disabled && b.getClientRects().length), at = bs.indexOf(document.activeElement);
    if (i === 12 || i === 14) bs[(at - 1 + bs.length) % bs.length]?.focus(); else if (i === 13 || i === 15) bs[(at + 1) % bs.length]?.focus();
    else if (i === 0) (bs[at] || bs[0])?.click(); else if (i === 1 || i === 9) menu('back');
    return;
  }
  if (screen !== 'play' || !game) return;
  if (a === 'pause') pause();
  else if (a === 'journal') { pause(); openJournal(); }
  else if (a === 'flare') signal();
  else if (a === 'move') moveFocus(i);
  else if (a === 'next') {
    if (input.mode === 'menu') { (document.activeElement?.closest?.('#result') ? document.activeElement : $('rgo')).click(); return; }
    if (game.choice) { if (document.activeElement?.dataset?.pick !== undefined) document.activeElement.click(); else moveFocus(1); return; }
    next();
  } else if (a === 'skip') skipTalk();
  else if (a === 'pick') {
    if (game.choice) { if (game.choice.order[i] !== undefined) game.choose(game.choice.order[i]); }
    else if (hud.rig.left?.[i] !== undefined && game.mode === 'rig' && game.m.cards) input.pick = hud.rig.left[i];
  }
}

function bindUi() {
  const on = (id, f) => { $(id).onclick = e => { sound.play('click'); f(e); }; };
  on('play', () => launch(resumeAt(progress.data), { resume: saved() }));
  on('chapters', () => openSelect());
  on('survey', () => launch(SURVEY_BEAT.i));
  on('battle', () => launch(BATTLE_START));
  on('chapgo', () => launch(CHAPTERS[pick].first));
  on('back', toTitle);
  on('m-live', () => { prefs.live = true; savePrefs(); refresh(); });
  on('m-solo', () => { prefs.live = false; savePrefs(); refresh(); });
  for (const s of ['', '2']) { on('settings' + s, () => { buildOpts(); $('dlg-settings').showModal(); }); on('help' + s, () => { buildHelp(); $('dlg-help').showModal(); }); on('journal' + s, openJournal); }
  on('journalbtn', () => menu('journal')); on('ejournal', openJournal); on('ehome', toTitle);
  $('jchap').onchange = () => { fillJournal(); $('jbody').scrollTop = 0; };
  for (const d of document.querySelectorAll('dialog')) { d.querySelector('[data-close]').onclick = () => d.close(); d.addEventListener('close', () => { input.capture = null; if (d.id === 'dlg-journal') quiet(); }); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  on('pause', pause); on('resume', resume); on('restart', () => launch(game.beat.i, { retry: true })); on('skipscene', skipScene);
  on('quit', toTitle); on('tochapters', () => openSelect(game.beat.ci >= 0 ? game.beat.ci : undefined));
  on('rgo', onward); on('ralt', skipScene); on('rquit', () => openSelect(game.beat.ci >= 0 ? game.beat.ci : undefined));
  $('flare').onclick = () => { signal(); $('flare').blur(); netLabel(); };
  $('next').onclick = e => { e.stopPropagation(); $('next').blur(); next(); };
  $('skiptalk').onclick = e => { e.stopPropagation(); $('skiptalk').blur(); skipTalk(); };
  $('talk').onclick = e => { if (!e.target.closest('button')) next(); };
  // The prompt works as the action button, held or tapped.
  const pr = $('prompt');
  pr.addEventListener('pointerdown', e => { e.preventDefault(); if (screen !== 'play') return; try { pr.setPointerCapture(e.pointerId); } catch { /* synthetic */ } const a = /^Brake/.test(game?.m.prompt || '') ? 'alt' : 'act'; pr.act = a; input.touch.held.add(a); input.tap(a); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pr.addEventListener(t, () => { if (pr.act) input.touch.held.delete(pr.act); pr.act = null; });
  pr.addEventListener('click', e => { if (e.detail === 0 && screen === 'play') input.tap('act'); });
  input.bindDrag($('rigpad')); input.rigRect = () => hud.rig.rect();
  hud.onPick = i => { if (screen === 'play') game?.choose(i); };
  hud.onCard = i => { if (screen === 'play') input.pick = i; };
  input.onTap = () => { if (game && input.mode === 'play' && (game.m.near || game.m.prompt) && game.mode !== 'rig') input.tap('act'); };
  input.onMenu = menu; input.onDevice = () => syncInput();
  const suspend = () => { input.clear(); if (game) autosave(); if (!AUTO) pause(); else link.leave(); };
  addEventListener('pagehide', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else { last = performance.now(); if (AUTO && game && prefs.live && screen === 'play') link.attach(game); } });
}
function resize() {
  const el = $('game'), w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight;
  if (w < 2 || h < 2 || (w === hud.w && h === hud.h)) return; // WebKit can report nothing mid-rotation
  view.resize(w, h, devicePixelRatio || 1); hud.resize(w, h);
}

async function boot() {
  $('loadbar').style.setProperty('--v', 0.1);
  sound = new Sound(prefs); if (!TRAILER) sound.start();
  const LOST = 'the-dark-forest.lost-v1', drops = TRAILER ? 0 : Math.min(3, +store.get(LOST) || 0);
  try {
    const [V, A] = await Promise.all([import('./view.js'), import('./gfx/assets.js')]);
    try { view = new V.View($('scene'), wantQuality() || (TRAILER ? 'high' : undefined), drops); }
    catch (e) { console.warn(e); return fail('The Dark Forest needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
    A.loading.onStep = k => $('loadbar').style.setProperty('--v', 0.1 + k * 0.85);
    view.resize(innerWidth, innerHeight, devicePixelRatio || 1);
    await view.init(); A.loading.onStep = null;
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  $('scene').dataset.quality = view.R.level; sound.lean = view.R.mobile;
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); if (game) autosave(); if (!TRAILER && !document.hidden) { store.set(LOST, Math.min(3, drops + 1)); if (prefs.quality !== 'auto' && !params.has('q')) { prefs.quality = 'auto'; savePrefs(); } } fail('The graphics context was lost. Reload to continue; your progress is saved.'); });
  hud = new Hud(view, prefs); input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  link = new Link(net); view.onSound = n => sound.play(n, 0.5, 0.8 + Math.random() * 0.4);
  applyPrefs(); resize(); addEventListener('resize', resize);
  addEventListener('orientationchange', () => { resize(); setTimeout(resize, 300); });
  window.visualViewport?.addEventListener('resize', resize);
  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer';
    await installTrailer({ view, hud });
    return;
  }
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('the-dark-forest', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  const ch = CHAPTERS.find(c => c.n === +params.get('chapter')), bt = params.get('beat');
  if (bt === 'survey' || bt === 'run') launch(SURVEY_BEAT.i); else if (bt !== null && BEATS[+bt]) launch(+bt); else if (ch) launch(ch.first); else { toTitle(); loading(false); }
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Best chapter score', [SURVEY_BOARD]: 'Best Doomsday Run' }, describe, apply: (d, gone) => { if (gone) store.set(BOOKMARK, null); refresh(); }, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.FOREST = { get game() { return game; }, get demo() { return demo; }, get screen() { return screen; }, get progress() { return progress.data; }, get run() { return run; }, view, hud, input, link, prefs, sound, launch, T, FEEL, BEATS, Bot };
}
boot();
