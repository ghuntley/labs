// Boot, screens, flow between scenes and the main loop.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { CHAPTERS, PARTS, SCENES, CHOICES, STANDING, sceneById, blank, validSave, isDone, countDone, chapterDone, resumeAt, hasProgress, checkpoint, record, describe, chosen, flagsAt, echoes, perksOf, fatesOf, verdict, walk, test } from './campaign.js';
import { Game, NO_INPUT } from './sim.js';
import { Bot } from './bot.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link } from './live.js';
import { MODE, NET, BLOW, votesAt } from './net.js';
import { Sound } from './audio.js';
import { Hud } from './hud.js';
import { nameOf, COLORS } from './cast.js';
import { clamp } from './util.js';
import { Governor } from './governor.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: an autopilot hurries through each scene for automated tests. Nothing is recorded.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'antimemetics.prefs-v1', CAP = 'antimemetics.cap-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const TIMERS = { normal: 1, long: 2, off: 0 };
const prefs = { quality: 'auto', voice: 1, music: 0.7, sfx: 0.8, muted: false, subs: true, auto: true, timer: 'normal', autoAct: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.3 : 1, rumble: true, invert: false, invertFly: false, sens: 1,
  difficulty: 'normal', hints: true, text: 1, live: true, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
if (!DIFFICULTY[prefs.difficulty]) prefs.difficulty = 'normal';
if (!(prefs.timer in TIMERS)) prefs.timer = 'normal';
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };

// ---------------------------------------------------------------- state
let view, hud, input, sound, link;
let game = null, demo = null, bot = null, screen = 'loading';
let acc = 0, last = 0, runId = 0, endT = -1, result = null, chain = Promise.resolve(), remindCd = 0, netT = 0, pick = 0, picks = null, tab = 'file', revealAll = false;
let chapterRun = { ci: -1, score: 0, stats: {} };
const gov = new Governor();
const myPicks = () => (game ? game.picks : picks ?? progress.data.picks);

function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function loading(on, kicker, text, tip) {
  const l = $('loading');
  if (on) { $('loadkicker').textContent = kicker; $('loadtext').textContent = text; $('loadtip').textContent = tip || ''; $('loadbar').style.setProperty('--v', 0.15); l.hidden = false; l.classList.remove('done'); requestAnimationFrame(() => $('loadbar').style.setProperty('--v', 0.85)); }
  else { $('loadbar').style.setProperty('--v', 1); l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 460); }
}
// One world is built at a time.
function build(scene, id) {
  const job = chain.then(() => (id === runId ? view.enter(scene) : null));
  chain = job.catch(() => {});
  return job;
}

const SCREENS = ['title', 'select', 'pausemenu', 'ending'];
function show(name) {
  screen = name; document.body.dataset.screen = name;
  for (const s of SCREENS) $(s).hidden = s !== (name === 'paused' ? 'pausemenu' : name);
  $('hud').hidden = !(name === 'play' || name === 'paused');
  if ($('hud').hidden) { hud.clear(); document.body.classList.remove('cine'); }
  input.enabled = name === 'play'; input.clear(); game?.clearInput();
  syncInput();
  if (name !== 'play') sound.update(null, [], 0);
}
const focus = id => { if (!coarse) $(id)?.focus({ preventScroll: true }); };
const leaveGame = () => { runId++; link.leave(); sound.hush(); sound.stopSong(); game = null; result = null; endT = -1; };

// ---------------------------------------------------------------- input context
function inputMode(g) {
  if (!g) return '';
  if (result) return $('result').hidden ? 'wait' : 'over';
  return g.mode === 'wait' ? 'talk' : g.mode === 'failed' ? 'act' : g.mode;
}
function padsFor(g) {
  const B = g.beat; if (!B || g.failed) return {};
  switch (B.k) {
    case 'use': case 'find': return B.mode === 'walk' ? { act: B.near ? 'Look' : null } : {};
    case 'go': return B.glare ? { alt: 'Shut eyes' } : {};
    case 'swim': return { act: 'Stroke' };
    case 'fight': return { act: 'Strike', alt: 'Dodge' };
    case 'drive': case 'fly': return { act: 'Boost' };
  }
  return {};
}
function syncInput() {
  const t = input.device === 'touch', g = game, m = inputMode(g);
  if (m !== input.mode) { input.mode = m; input.clear(); document.body.dataset.mode = m; }
  document.body.classList.toggle('touch', t);
  const on = t && screen === 'play' && !!g && ['walk', 'run', 'fight', 'drive', 'fly'].includes(m);
  if ($('touch').hidden === on) $('touch').hidden = !on;
  if (!on) return;
  const L = padsFor(g);
  for (const b of $('pads').children) { const l = L[b.dataset.act]; if (b.hidden === !!l) b.hidden = !l; if (l && b.firstChild.textContent !== l) b.firstChild.textContent = l; }
}
function tapWorld(x, y, touch) {
  const g = game, B = g?.beat; if (!B || screen !== 'play' || g.failed) return;
  if (B.mode === 'walk' || B.mode === 'run' || B.mode === 'look') {
    const t = hud.pick(x, y, touch ? T.clickPickPx * 1.3 : T.clickPickPx);
    if (t) { g.touch(t); return; }
    if (B.mode === 'look') return;
    const q = view.pickGround(x, y);
    if (q && g.L.zoneAt(q.x, q.z, 1)) { g.goTo(q.x, q.z); g.routeFar = g.dist(q) > 14 * g.L.scale; }
  } else if (B.mode === 'fight') input.tap('act');
}
function aimFor(g) {
  const B = g.beat; if (!B) return null;
  if (B.mode === 'aim' && input.aiming && input.ptr) return view.toAim(B, input.ptr.x, input.ptr.y);
  if (B.mode === 'hold' && input.steer) { const r = $('baltrack').getBoundingClientRect(); return { x: clamp((input.steer.x - r.left - r.width / 2) / (r.width / 2), -1, 1), y: 0, drag: true }; }
  return null;
}

// ---------------------------------------------------------------- title and chapters
async function startDemo() {
  const id = runId, s = sceneById('walkers/station');
  let S; try { S = await build(s, id); } catch (e) { console.warn(e); return; }
  if (!S || id !== runId) return;
  demo = new Game(s, S.L); demo.started = true; view.bind(demo); view.noMarks = true; view.fade = 1; view.peers = []; view.hideMe = true; view.form = 'foot';
  const V = view.camPos.constructor;
  view.cine = v => { const a = Math.sin(v.time * 0.04) * 0.25, wide = v.w > v.h; return { p: new V(-10 + a * 20, 3.2, 12), l: new V((wide ? -260 : -120) + a * 200, wide ? 110 : 60, -520), fov: 50 }; };
}
function toTitle() {
  leaveGame(); picks = null;
  progress.menu(); refresh(); show('title'); sound.score('theme'); focus('play');
  if (!demo) startDemo();
}
function refresh() {
  const d = progress.data, n = countDone(d), s = SCENES[resumeAt(d)];
  $('playlabel').textContent = hasProgress(d) ? 'Continue' : 'Open the file';
  $('playsub').textContent = `${s.ch.title} · ${s.title}`;
  $('chapsub').textContent = `${CHAPTERS.length} chapters, ${SCENES.length} scenes`;
  $('record').textContent = n ? describe(d) : '';
  $('m-live').setAttribute('aria-checked', String(prefs.live)); $('m-solo').setAttribute('aria-checked', String(!prefs.live));
  document.body.dataset.cleared = n;
  if (!QUICK && !game) sound.pack(s.ch.id);
  if (screen === 'select') buildSelect();
}
function openSelect(ci = SCENES[resumeAt(progress.data)].ci) {
  if (game) { leaveGame(); picks = null; progress.menu(); refresh(); }
  pick = ci; show('select'); buildSelect(); sound.score('theme');
  $('chaplist').children[ci]?.scrollIntoView({ block: 'nearest', inline: 'center' });
  focus('back');
}
function buildSelect() {
  const d = progress.data, cl = $('chaplist'), top = cl.scrollTop, left = cl.scrollLeft; cl.textContent = '';
  $('selcount').textContent = `${countDone(d)} / ${SCENES.length} scenes`;
  CHAPTERS.forEach((c, i) => {
    const n = chapterDone(d, c), li = el('li', n === c.scenes.length ? 'done' : ''), b = el('button'); b.dataset.ch = c.id; b.setAttribute('aria-current', String(i === pick));
    b.append(el('b', '', c.title), el('small', '', PARTS[c.part]), el('em', '', `${n}/${c.scenes.length}`));
    b.onclick = () => { pick = i; sound.play('ui'); buildSelect(); $('scenelist').scrollTop = 0; };
    li.append(b); cl.append(li);
  });
  cl.scrollTop = top; cl.scrollLeft = left;
  const c = CHAPTERS[pick]; if (!QUICK) sound.pack(c.id);
  $('chapkicker').textContent = `${PARTS[c.part]} · File ${String(pick).padStart(2, '0')}`; $('chaptitle').textContent = c.title; $('chapblurb').textContent = c.blurb;
  const sl = $('scenelist'); sl.textContent = '';
  for (const s of c.scenes) {
    const here = s.i === d.at && hasProgress(d), li = el('li', (isDone(d, s.i) ? 'done ' : '') + (here ? 'here' : '')), b = el('button'); b.dataset.scene = s.id;
    b.append(el('b', '', s.title), el('small', '', `As ${nameOf(s.who, s)}`), el('em', '', here && d.beat ? 'Resume' : isDone(d, s.i) ? '✓' : String(s.si + 1)));
    b.onclick = () => { sound.play('ui'); launch(s.i, here ? d.beat : 0); };
    li.append(b); sl.append(li);
  }
}

// ---------------------------------------------------------------- flow
async function launch(i, beat = 0) {
  const s = SCENES[clamp(i, 0, SCENES.length - 1)], id = ++runId;
  if (game) picks = game.picks;
  sound.hush(); sound.stopSong();
  game = null; demo = null; result = null; endT = -1;
  if (chapterRun.ci !== s.ci || (s.si === 0 && !beat)) chapterRun = { ci: s.ci, score: 0, stats: {} };
  loading(true, `${PARTS[s.ch.part]} · ${s.ch.title}`, s.title, s.si === 0 ? s.ch.blurb : '');
  show('loading');
  let first = null; walk(s.beats.slice(Math.max(0, beat)), b => { if (!first && b.w) first = b.id; });
  const voices = QUICK ? null : Promise.race([sound.enter(s.ch.id, first), new Promise(r => setTimeout(r, T.voiceWaitMs))]);
  let S;
  try { [S] = await Promise.all([build(s, id), voices]); if (!S || id !== runId) return; }
  catch (e) { console.warn(e); if (id === runId) fail('This scene failed to load. Check your connection and try again.'); return; }
  const g = game = new Game(s, S.L, { difficulty: prefs.difficulty, timer: TIMERS[prefs.timer], autoAct: prefs.autoAct, autoAdvance: prefs.auto, picks: picks ?? progress.data.picks, beat: Math.min(beat, s.beats.length - 1), durOf: id => (QUICK ? 0 : sound.durOf(id)) });
  if (QUICK) g.noIntro = true;
  bot = AUTO ? new Bot(g, { talkS: QUICK ? 0.05 : 99, gap: QUICK ? 0.1 : 0.8 }) : null; acc = 0;
  view.bind(g); view.cine = null; view.noMarks = false; view.fade = 1; view.autoYaw = null;
  hud.dev = input.device; hud.reset(g);
  if (!AUTO) { progress.start(MODE); progress.checkpoint(checkpoint(progress.data, s.i, g.from, g.picks)); }
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  show('play'); loading(false);
  if (!g.from && !QUICK) { if (s.si === 0) hud.banner(PARTS[s.ch.part], s.ch.title, s.title, T.establishS + 0.4); else hud.banner(s.ch.title, s.title, `As ${nameOf(s.who, s)}`, T.establishS + 0.4); }
  sound.score(g.music);
  if (s.beats.some(b => b.k === 'rhythm') && sound.c) sound.load('concerto');
  if (prefs.live) link.attach(g, s.i); else link.leave();
  netLabel(true);
  last = performance.now();
  const nx = SCENES[s.i + 1];
  if (nx && !QUICK) setTimeout(() => { if (id !== runId) return; try { view.preload(nx).catch(() => {}); sound.pack(nx.ch.id); } catch { /* later */ } }, 8000);
}

function pause() {
  if (screen !== 'play' || !game) return;
  if (!AUTO && !result && !game.done && game.bookmark > 0) progress.checkpoint(checkpoint(progress.data, game.scene.i, game.bookmark, game.picks));
  const others = [...link.peers.values()].filter(p => p.scene !== game.scene.i && SCENES[p.scene]);
  link.leave(); sound.hush(); sound.stopSong();
  $('pausekicker').textContent = `${game.scene.ch.title} · ${game.scene.title}`;
  $('pausenote').textContent = game.beat?.goal || game.scene.ch.blurb;
  const f = $('follow'); f.textContent = '';
  for (const p of others.slice(0, 3)) { const b = el('button', '', `Join ${p.name}: ${SCENES[p.scene].title}`); b.onclick = () => launch(p.scene); f.append(b); }
  $('skipbeat').disabled = !game.beat || game.beat.k === 'choice'; $('skipscene').disabled = !!result;
  show('paused'); focus('resume');
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0;
  if (prefs.live) link.attach(game, game.scene.i);
  if (game.line) { if (!game.line.voiced && !QUICK) { const d = sound.durOf(game.line.b.id); if (d) { game.line.voiced = true; game.line.dur = d; } } sound.say(game.line); }
  if (game.beat?.k === 'rhythm') sound.startSong(game.beat);
  if (result) focus('rgo');
}
function skip() { const i = game.scene.i; if (i + 1 < SCENES.length) launch(i + 1); else ending(); }

function finish() {
  const g = game, s = g.scene, score = Math.min(g.score, 50000);
  result = { score }; endT = 0; picks = g.picks;
  chapterRun.score += score; for (const k in g.stats) chapterRun.stats[k] = (chapterRun.stats[k] || 0) + g.stats[k];
  if (!AUTO) progress.finish(g.diff.score && score > 0 ? score : null, record(progress.data, s.i, score, g.stats.kept, g.picks));
  document.body.dataset.cleared = countDone(progress.data);
  link.cleared();
  syncInput();
}
const stats = rows => rows.filter(x => x[1]).flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]);
function pickEntry(b, i) {
  const it = b.items[i], e = el('div', 'entry');
  e.append(el('i', '', b.g), el('p', '', it.mute ? 'You said nothing.' : it.label));
  const n = echoes(b, i); if (n) e.append(el('em', 'echo', n === 1 ? 'This comes back later.' : `This comes back ${n} times.`));
  const v = votesAt(link.world, b.n, link.seat);
  if (v.length) e.append(el('em', '', `${v.filter(q => q.i === i).length} of ${v.length} colleague${v.length > 1 ? 's' : ''} chose the same.`));
  return e;
}
const fateEntry = x => { const e = el('div', 'entry'); e.append(el('p', '', x.text)); return e; };
const cardEntry = c => { const e = el('div', 'entry'); e.append(el('b', '', c.card), el('p', '', c.d)); return e; };
function showResult() {
  const g = game, s = g.scene, c = s.ch, nx = SCENES[s.i + 1], st = chapterRun.stats;
  result.score = chapterRun.score; result.t = 0;
  $('result').dataset.score = result.score; $('result').dataset.chapter = c.id;
  $('rkicker').textContent = 'Chapter complete'; $('rtitle').textContent = c.title;
  $('rstats').replaceChildren(...stats([['Clues found', st.found], ['Facts kept', st.kept], ['Facts lost', st.lost], ['First-time deductions', st.right], ['Perfect moments', st.perfect]]));
  const made = c.scenes.flatMap(x => x.choices).filter(b => b.items[chosen(g.picks, b.n)]);
  const f = flagsAt(g.picks), fates = c.scenes.flatMap(x => fatesOf(f, x.key));
  $('rpicks').replaceChildren(...(made.length ? [el('h3', '', 'Your decisions'), ...made.map(b => pickEntry(b, chosen(g.picks, b.n)))] : []),
    ...(fates.length ? [el('h3', '', 'What came back'), ...fates.map(fateEntry)] : []));
  const cards = c.scenes.flatMap(x => x.cards).filter(k => test(k.if, f));
  $('rnotes').replaceChildren(...(cards.length ? [el('h3', '', 'Filed'), ...cards.map(cardEntry)] : []));
  $('rnext').textContent = nx ? `Next: ${nx.ch.title}` : 'The last file is closed.';
  $('rscore').textContent = '0'; $('rscroll').scrollTop = 0;
  hud.vis('result', true); hud.cls('hud', 'over', true); hud.clear();
  syncInput(); focus('rgo');
}
function onward() {
  if (!result || !game) return;
  const i = game.scene.i;
  if (i + 1 < SCENES.length) launch(i + 1); else ending();
}
function standing(f) {
  const out = [], max = { heart: 31, duty: 26, sun: 5, mahlo: 7, lee: 3, ives: 2, oli: 3, adam: 7, hix: 1 };
  for (const k in STANDING) { const r = el('div', 'stand'), b = el('div', 'bar'), i = el('i'); i.style.setProperty('--v', clamp((f[k] || 0) / max[k], 0, 1)); b.append(i); r.append(el('span', '', STANDING[k]), b); out.push(r); }
  for (const p of perksOf(f)) out.push(el('div', 'perk', `${p.name}: ${p.d}`));
  return out;
}
function ending() {
  const f = flagsAt(myPicks()); leaveGame(); progress.menu();
  const d = progress.data, [title, text] = verdict(f);
  $('etitle').textContent = title; $('etext').textContent = text;
  const fates = fatesOf(f);
  $('estanding').replaceChildren(...standing(f), ...(fates.length ? [el('h3', '', 'What your choices changed'), ...fates.slice(-6).map(fateEntry)] : []));
  $('estats').replaceChildren(...stats([['Scenes completed', `${countDone(d)} / ${SCENES.length}`], ['Total score', fmt(d.total)], ['Best scene', fmt(d.best)], ['Facts kept', fmt(d.kept)]]));
  show('ending'); sound.score('theme'); focus('ehome'); startDemo();
}

// ---------------------------------------------------------------- multiplayer
function remind() {
  if (!game || screen !== 'play') return;
  const L = link.world?.lapse;
  if (L?.live) { if (!L.by.includes(link.seat) && link.n.o !== L.n && link.answer()) { hud.feed('You hold on', 'net'); sound.play('aid'); } return; }
  if (!link.live || !link.peers.size) return;
  if (remindCd > 0) { sound.play('deny'); return; }
  if (link.remind()) { remindCd = T.remindCooldownS; hud.feed('You remind your colleagues', 'net'); sound.play('aid'); }
}
function netLabel(force) {
  if (!game) return;
  const s = link.status, n = link.peers.size;
  hud.text('net', !prefs.live ? 'Solo' : s === 'live' ? `Live · ${n + 1}` : s === 'off' ? 'Offline' : s === 'retrying' ? 'Reconnecting' : 'Connecting');
  hud.cls('net', 'live', s === 'live');
  hud.data('peers', n);
  const w = link.world, on = s === 'live' && n > 0 && !!w;
  hud.vis('party', on); view.peers = on ? link.here : [];
  hud.voteKey = on ? w.last[0] : '';
  if (!on) return;
  hud.bar('sharebar', w.memory / NET.goal);
  const key = [...link.peers.values()].map(p => p.id + ':' + p.scene + ':' + Math.round(p.g * 10)).join();
  if (force || key !== netLabel.key) {
    netLabel.key = key;
    $('roster').replaceChildren(...[...link.peers.values()].map(p => { const li = el('li', p.scene === game.scene.i ? 'here' : ''); li.append(el('span', '', p.name), el('span', '', p.scene === game.scene.i ? `here · ${Math.round(p.g * 100)}%` : SCENES[p.scene]?.title || '')); return li; }));
  }
  const L = w.lapse, held = L.live && (L.by.includes(link.seat) || link.n.o === L.n);
  hud.cls('remind', 'lapse', L.live && !held);
  hud.text('lapse', L.live ? `A lapse is spreading. ${L.need} must hold on.` : '');
  const k = input.device === 'keys' ? ` (${keyName(prefs.keys.remind[0])})` : '';
  hud.text('remind', L.live ? (held ? `Holding ${L.by.length}/${L.need}` : `Hold on${k}`) : remindCd > 0 ? `Remind in ${Math.ceil(remindCd)}` : `Remind${k}`);
  $('remind').disabled = L.live ? held : remindCd > 0;
}
const net = {
  status: () => netLabel(true),
  join: p => hud.feed(`${p.name} joins the office`, 'net'),
  part: p => hud.feed(`${p.name} has left`, 'net'),
  move: p => { if (game && p.scene === game.scene.i) hud.feed(`${p.name} is here with you`, 'net'); },
  remind: p => { if (!game) return; game.assist(); hud.feed(`${p?.name || 'A colleague'} reminds you who you are`, 'net'); },
  clarity: () => { if (!game) return; game.assist(); game.aid = T.aidS * 2; game.add(100); hud.toast('The office remembers together. Everyone sees clearly.', true); },
  decided: (p, v) => { const b = CHOICES[v.n]; if (!game || !b || !p) return; if (SCENES[b.scene].ci === game.scene.ci) hud.feed(`${p.name} made a decision`, 'net'); },
  lapse: () => { sound.play('breach'); view.glitch = 0.5; },
  lapseEnd: held => { if (!game) return; if (held) { game.assist(); game.add(150, 'Lapse contained'); } else { hud.feed('The lapse passes through the office', 'bad'); view.doWipe(0.4); } },
  event: (k, p) => {
    if (!game) return;
    if (k === BLOW) { const f = game.beat?.foe; if (f && f.hp > 1) { f.hp--; f.kick = 1; } return; }
    const t = game.share(k); if (t) hud.feed(`${p.name} found: ${t.label}`, 'net');
  },
};

function onEvents(g, evs) {
  for (const e of evs) {
    view.handle(e); hud.handle(g, e);
    switch (e.type) {
      case 'line': if (g.line === e.line) { sound.say(e.line); sound.warm(g.upcoming()); } break;
      case 'lineEnd': sound.hush(); break;
      case 'skipped': sound.hush(); sound.score(g.music); break;
      case 'cmd': if (e.c === 'music') sound.score(g.music); break;
      case 'beat': sound.warm(g.upcoming()); break;
      case 'checkpoint': if (!AUTO && !g.done) progress.checkpoint(checkpoint(progress.data, g.scene.i, e.i, g.picks)); break;
      case 'chose': link.decided(e.b.n, e.i); picks = g.picks; break;
      case 'song': if (!QUICK) sound.startSong(g.beat); break;
      case 'songEnd': sound.stopSong(); break;
      case 'use': if (e.clue >= 0 && e.clue < BLOW) { link.evT = 0; link.emit(e.clue); } link.deed(1); break;
      case 'note': case 'right': link.deed(2); break;
      case 'act': link.deed(1); input.rumble(0.6, 100); break;
      case 'mote': case 'sketched': case 'orb': link.deed(1); break;
      case 'hit': link.emit(BLOW); input.rumble(0.3, 40); break;
      case 'hurt': case 'fail': input.rumble(0.8, 140); break;
      case 'done': finish(); break;
    }
  }
}

// ---------------------------------------------------------------- loop
function adapt(raw) {
  if (prefs.quality !== 'auto' || params.has('q')) return;
  const r = gov.sample(raw), R = view.R;
  if (r === 'lower' && R.level !== 'min') { const q = LEVELS[LEVELS.indexOf(R.level) - 1]; R.auto = q; view.setQuality(q); $('scene').dataset.quality = q; }
  else if (gov.dyn !== R.dyn) { R.dyn = gov.dyn; R.resize(innerWidth, innerHeight, devicePixelRatio); }
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.2);
  input.pollPad();
  if (demo && (screen === 'title' || screen === 'ending' || screen === 'select')) {
    view.fade = Math.max(0, view.fade - dt * 0.8); view.render(dt); adapt(raw);
    return;
  }
  if (screen !== 'play' || !game) return;
  const g = game, h = 1 / T.stepHz;
  syncInput();
  const [lx, ly] = input.takeLook(dt); if (g.beat) view.look(lx, ly);
  if (input.zoom) { view.zoom = clamp(view.zoom + input.zoom, 0.6, 1.6); input.zoom = 0; }
  view.assist = input.device !== 'keys';
  const speed = QUICK ? 6 : 1;
  acc += (QUICK ? Math.min(raw, 0.25) : dt) * speed;
  let n = 0; const maxN = T.maxCatchUpSteps * speed * (QUICK ? 3 : 1);
  while (acc >= h - 1e-6 && n++ < maxN) {
    let inp;
    if (bot) { inp = bot.think(h); if (g.p.speed > 0.5) view.autoYaw = g.p.a; }
    else inp = result ? NO_INPUT : input.read(view.shot?.fixed ? Math.atan2(view.camLook.x - view.camPos.x, view.camLook.z - view.camPos.z) : view.yaw, aimFor(g));
    g.step(h, inp); acc -= h;
    if (g.events.length) { const evs = g.events.splice(0); onEvents(g, evs); if (!QUICK) sound.update(g, evs, 0); syncInput(); }
  }
  if (n >= maxN) acc = 0;
  sound.update(g, [], dt);
  remindCd = Math.max(0, remindCd - dt);
  link.update(dt); netT -= dt; if (netT <= 0) { netT = 0.25; netLabel(); }
  if (result) {
    endT += dt;
    const s = g.scene, lastOf = s.si === s.ch.scenes.length - 1, wait = QUICK ? 0.2 : T.sceneEndS;
    if (lastOf) {
      if (endT > wait && $('result').hidden) showResult();
      if (!$('result').hidden) { result.t += dt; const k = Math.min(1, result.t / 1); $('rscore').textContent = fmt(result.score * (1 - (1 - k) ** 3)); }
    } else {
      view.fade = Math.min(1, view.fade + dt / wait);
      if (endT > wait) { launch(s.i + 1); return; }
    }
  } else view.fade = Math.max(0, view.fade - dt * 1.6);
  view.render(dt);
  if (input.device === 'keys' && input.ptr && g.beat?.targets && g.beat.mode !== 'look') { hud.hover = hud.pick(input.ptr.x, input.ptr.y); $('scene').style.cursor = hud.hover ? 'pointer' : ''; }
  else if (g.beat?.mode !== 'look') hud.hover = null;
  hud.update(g, dt, input.device);
  adapt(raw);
}

// ---------------------------------------------------------------- case file
function openJournal(which) {
  const sel = $('jchap');
  if (!sel.children.length) CHAPTERS.forEach((c, i) => { const o = el('option', '', c.title); o.value = i; sel.append(o); });
  sel.value = game ? game.scene.ci : screen === 'select' ? pick : SCENES[resumeAt(progress.data)].ci;
  tab = typeof which === 'string' ? which : 'file';
  fillJournal(); $('dlg-journal').showModal(); $('jbody').scrollTop = 0;
}
function fillJournal() {
  const c = CHAPTERS[+$('jchap').value], body = $('jbody'), d = progress.data, P = myPicks(), f = flagsAt(P); body.textContent = '';
  for (const b of $('jtabs').children) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  $('jpick').hidden = tab !== 'file';
  if (tab === 'file') {
    let shut = 0;
    for (const s of c.scenes) {
      const open = isDone(d, s.i) || revealAll, cards = open ? s.cards.filter(k => revealAll || test(k.if, f)) : game?.scene === s ? game.cards : [];
      if (!open) shut++;
      if (!cards.length) continue;
      body.append(el('h3', '', s.title), ...cards.map(cardEntry));
    }
    if (!body.children.length) body.append(el('p', 'note', shut ? 'Nothing on file for this chapter yet.' : 'This chapter left no paperwork.'));
    if (shut) { const b = el('button', '', 'Reveal every entry'); b.style.marginTop = '16px'; b.onclick = () => { revealAll = true; fillJournal(); }; body.append(b); }
  } else if (tab === 'picks') {
    const made = CHOICES.filter(b => b.items[chosen(P, b.n)]);
    if (!made.length) { body.append(el('p', 'note', 'You have made no decisions yet.')); return; }
    body.append(el('h3', '', 'Where you stand'), ...standing(f));
    const fates = fatesOf(f).filter(x => isDone(d, sceneById(x.scene).i)); if (fates.length) body.append(el('h3', '', 'What came back'), ...fates.map(fateEntry));
    let ci = -1;
    for (const b of made) { const s = SCENES[b.scene]; if (s.ci !== ci) { ci = s.ci; body.append(el('h3', '', s.ch.title)); } body.append(pickEntry(b, chosen(P, b.n))); }
  } else {
    let lines = game?.log, s = game?.scene;
    if (!lines) { s = SCENES.slice().reverse().find(x => isDone(d, x.i)); lines = []; if (s) walk(s.beats, b => { if (b.w && test(b.if, f)) lines.push(b); }); }
    if (!lines.length) body.append(el('p', 'note', 'Nothing has been said yet.'));
    for (const b of lines) { const p = el('p', 'logline' + (b.w === 'narr' ? ' narr' : '')), w = nameOf(b.w, s); if (w) { const n = el('b', '', w); n.style.color = COLORS[b.w] || ''; p.append(n); } p.append(b.t); body.append(p); }
    requestAnimationFrame(() => { body.scrollTop = body.scrollHeight; });
  }
}

// ---------------------------------------------------------------- settings and help
const wantQuality = () => (LEVELS.includes(params.get('q')) && params.get('q') !== 'auto' ? params.get('q') : prefs.quality === 'auto' ? undefined : prefs.quality);
function applyPrefs() {
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion });
  FEEL.slowMo = prefs.motion > 0.2;
  document.documentElement.style.setProperty('--ts', prefs.text); hud.dirty = true;
  sound.apply();
  if (game) { game.autoAct = prefs.autoAct; game.autoAdvance = prefs.auto; game.timerK = TIMERS[prefs.timer]; if (!game.timerK && game.beat?.limit) game.beat.limit = 0; hud.line = null; }
  const q = wantQuality() || view.R.auto;
  if (q !== view.R.level) { gov.reset(); view.setQuality(q); $('scene').dataset.quality = q; }
}
function buildOpts() {
  const o = $('opts'); o.textContent = '';
  const row = (label, c) => { const r = el('label', 'opt'); r.append(el('span', '', label), c); o.append(r); return c; };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const range = (k, label, min = 0, max = 1, step = 0.05) => { const i = row(label, el('input')); Object.assign(i, { type: 'range', min, max, step, value: prefs[k], id: 'o-' + k }); i.oninput = () => set(k, +i.value); };
  const toggle = (k, label) => { const b = row(label, el('button', '', prefs[k] ? 'On' : 'Off')); b.id = 'o-' + k; b.setAttribute('aria-pressed', String(prefs[k])); b.onclick = () => { set(k, !prefs[k]); b.textContent = prefs[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', String(prefs[k])); }; };
  const choice = (k, label, list) => { const s = row(label, el('select')); s.id = 'o-' + k; for (const [v, t] of list) { const op = el('option', '', t); op.value = v; s.append(op); } s.value = prefs[k]; s.onchange = () => set(k, s.value); };
  o.append(el('h3', '', 'Sound'));
  range('voice', 'Voices'); range('music', 'Music'); range('sfx', 'Effects'); toggle('muted', 'Mute');
  o.append(el('h3', '', 'Story'));
  toggle('subs', 'Subtitles'); toggle('auto', 'Advance unvoiced lines automatically'); range('text', 'Text size', 0.85, 1.3);
  choice('timer', 'Time to choose', [['normal', 'Standard'], ['long', 'Twice as long'], ['off', 'No limit']]);
  o.append(el('h3', '', 'Play'));
  choice('difficulty', 'Difficulty (from the next scene)', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]));
  toggle('autoAct', 'Perform quick actions for me'); toggle('hints', 'Show hints');
  o.append(el('h3', '', 'Picture and comfort'));
  choice('quality', 'Graphics quality', LEVELS.map(l => [l, l === 'auto' ? `Automatic (${view.R.auto})` : l[0].toUpperCase() + l.slice(1)]));
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion'); toggle('rumble', 'Vibration');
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
  const rows = [['', 'Keyboard and mouse', 'Touch', 'Gamepad'], ['Move', ['up', 'left', 'down', 'right'].map(a => keyName(prefs.keys[a][0])).join(' '), 'Left thumb, or tap the ground', 'Left stick'], ['Look', `Drag, ${k('lookL')} ${k('lookR')}`, 'Drag', 'Right stick'],
    ['Act, continue', `${k('act')} / click`, 'Tap', 'A'], ['Mnestic, dodge, shut eyes', `${k('alt')} / right-click`, 'Second button', 'X / B'], ['Choose', '1–4 or click', 'Tap', 'D-pad, A'],
    ['Write it down', k('jot'), 'Write down', 'Y'], ['Hurry', k('run'), 'Push stick far', 'RB'], ['Remind colleagues', k('remind'), 'Remind', 'D-pad up'], ['Play violin', 'D F J K or Space', 'Tap strings', 'D-pad'],
    ['Skip conversation', k('skip'), 'Skip', 'Y'], ['Case file', k('journal'), 'Folder icon', 'Back'], ['Pause', k('pause'), 'Pause icon', 'Start']];
  $('helptable').replaceChildren(...rows.map((r, i) => { const tr = el('tr'); tr.append(...r.map(c => el(i ? 'td' : 'th', '', c))); return tr; }));
}

// ---------------------------------------------------------------- wiring
function next() { if (game && screen === 'play') game.advance(); }
function menuButtons(root) { return root ? [...root.querySelectorAll('button')].filter(b => !b.disabled && b.getClientRects().length) : []; }
function menu(a, i) {
  const dlg = document.querySelector('dialog[open]');
  if (dlg) {
    if (a !== 'pad') return;
    if (i === 1 || i === 8 || i === 9) { dlg.close(); return; }
    const sc = dlg.querySelector('.scroll'); if (sc && (i === 12 || i === 13)) sc.scrollBy(0, i === 12 ? -160 : 160);
    if (dlg.id === 'dlg-journal' && (i === 14 || i === 15)) { const t = [...$('jtabs').children], n = t.findIndex(b => b.dataset.tab === tab); t[(n + (i === 14 ? 2 : 1)) % 3].click(); }
    return;
  }
  if (a === 'back') { if (screen === 'paused') resume(); else if (screen === 'select') toTitle(); return; }
  if (a === 'pad') {
    const bs = menuButtons($(screen === 'paused' ? 'pausemenu' : screen)), at = bs.indexOf(document.activeElement);
    if (i === 12 || i === 14) bs[(at - 1 + bs.length) % bs.length]?.focus(); else if (i === 13 || i === 15) bs[(at + 1) % bs.length]?.focus();
    else if (i === 0) (bs[at] || bs[0])?.click(); else if (i === 1 || i === 9) menu('back');
    return;
  }
  if (screen !== 'play' || !game) return;
  const g = game, root = { menu: $('choices'), over: $('result'), code: $('keys'), look: $('spots') }[input.mode];
  switch (a) {
    case 'pause': pause(); break;
    case 'journal': pause(); openJournal(); break;
    case 'remind': remind(); break;
    case 'jot': if (g.beat && !g.failed) g.jot(); break;
    case 'next': next(); break;
    case 'skip': if (!g.beat) g.skipTalk(); break;
    case 'digit': g.choose(i); break;
    case 'pick':
      if (input.mode === 'menu' && hud.order[i] !== undefined) g.choose(hud.order[i]);
      else if (input.mode === 'look' && hud.spotList[i]) g.touch(hud.spotList[i]);
      break;
    case 'focus': { const bs = menuButtons(root), at = bs.indexOf(document.activeElement); bs[at < 0 ? 0 : (at + i + bs.length) % bs.length]?.focus(); break; }
    case 'confirm': {
      const bs = menuButtons(root), f = bs.includes(document.activeElement) ? document.activeElement : null;
      if (f) f.click(); else if (input.mode === 'over') onward(); else if (bs.length === 1) bs[0].click(); else bs[0]?.focus();
      break;
    }
  }
}

function bindUi() {
  const on = (id, f) => { $(id).onclick = e => { sound.play('ui'); f(e); }; };
  const tapOn = (id, f) => { $(id).onclick = e => { e.stopPropagation(); $(id).blur(); f(); }; };
  on('play', () => launch(resumeAt(progress.data), hasProgress(progress.data) ? progress.data.beat : 0));
  on('chapters', () => openSelect());
  on('back', toTitle);
  on('m-live', () => { prefs.live = true; savePrefs(); refresh(); });
  on('m-solo', () => { prefs.live = false; savePrefs(); refresh(); });
  for (const s of ['', '2']) { on('settings' + s, () => { buildOpts(); $('dlg-settings').showModal(); }); on('help' + s, () => { buildHelp(); $('dlg-help').showModal(); }); on('journal' + s, () => openJournal()); }
  on('journalbtn', () => menu('journal')); on('ejournal', () => openJournal('picks')); on('ehome', toTitle);
  on('card', () => { hud.cardT = 0; menu('journal'); });
  $('jchap').onchange = () => { fillJournal(); $('jbody').scrollTop = 0; };
  for (const b of $('jtabs').children) b.onclick = () => { tab = b.dataset.tab; fillJournal(); $('jbody').scrollTop = 0; };
  for (const d of document.querySelectorAll('dialog')) { d.querySelector('[data-close]').onclick = () => d.close(); d.addEventListener('close', () => { input.capture = null; }); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  on('pause', pause); on('resume', resume); on('restart', () => launch(game.scene.i)); on('skipscene', skip);
  on('skipbeat', () => { resume(); game.skipBeat(); });
  on('quit', toTitle); on('tochapters', () => openSelect(game.scene.ci));
  on('rgo', onward); on('rquit', () => openSelect(game.scene.ci));
  tapOn('remind', () => { remind(); netLabel(); });
  tapOn('next', next); tapOn('skiptalk', () => menu('skip')); $('talkbox').onclick = next;
  tapOn('jot', () => menu('jot')); tapOn('dose', () => input.tap('alt'));
  tapOn('prompt', () => { const t = hud.promptT; if (!t || !game?.beat) return; if (game.beat.mode === 'aim') input.tap('act'); else game.touch(t); });
  hud.onPick = i => { if (screen === 'play') game?.choose(i); };
  hud.onTouch = t => { if (screen === 'play') game?.touch(t); };
  hud.onToast = () => sound.play('remember');
  hud.votesFor = (n, i) => votesAt(link.world, n, link.seat).filter(v => v.i === i).length;
  for (const b of $('lanepads').children) {
    b.addEventListener('pointerdown', e => { e.preventDefault(); if (screen === 'play') { if (e.pointerType === 'touch') input.setDevice('touch'); input.lanes.push(+b.dataset.lane); } });
    b.addEventListener('click', e => { if (e.detail === 0 && screen === 'play') input.lanes.push(+b.dataset.lane); });
  }
  const stick = $('stick'), knob = stick.firstElementChild;
  input.stickAt = (x, y, dx, dy) => {
    if (x === null) { stick.classList.remove('on'); stick.style.transform = knob.style.transform = ''; return; }
    if (!stick.classList.contains('on')) { stick.style.transform = ''; const r = stick.getBoundingClientRect(); stick.style.transform = `translate(${x - r.left - r.width / 2}px,${y - r.top - r.height / 2}px)`; stick.classList.add('on'); }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
  };
  input.onMenu = menu; input.onDevice = () => syncInput(); input.onTap = tapWorld;
  const suspend = () => { input.clear(); if (!AUTO) pause(); else link.leave(); };
  addEventListener('pagehide', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else { last = performance.now(); if (AUTO && game && prefs.live && screen === 'play') link.attach(game, game.scene.i); } });
}
function resize() { view.resize(innerWidth, innerHeight, devicePixelRatio || 1); hud.resize(innerWidth, innerHeight); }

async function boot() {
  $('loadbar').style.setProperty('--v', 0.4);
  try {
    const V = await import('./view.js');
    try { view = new V.View($('scene'), wantQuality() || (TRAILER ? 'high' : undefined)); }
    catch (e) { console.warn(e); return fail('Antimemetics needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
    // after the graphics ran out of room, start a step lower
    let cap = null; try { cap = TRAILER ? null : sessionStorage.getItem(CAP); } catch { /* private mode */ }
    if (LEVELS.indexOf(cap) > 0 && LEVELS.indexOf(cap) < LEVELS.indexOf(view.R.auto)) { view.R.auto = cap; if (!wantQuality()) view.setQuality(cap); }
    await view.load();
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  $('scene').dataset.quality = view.R.level;
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); if (!TRAILER && !params.has('q')) try { sessionStorage.setItem(CAP, LEVELS[Math.max(1, LEVELS.indexOf(view.R.level) - 1)]); } catch { /* private mode */ } fail('The graphics context was lost. Reload to continue; your progress is saved.'); });
  hud = new Hud(view, prefs); input = new Input($('scene'), prefs); input.bindPads($('game'));
  sound = new Sound(prefs); link = new Link(net);
  view.voiceLevel = () => sound.level();
  applyPrefs(); resize(); addEventListener('resize', resize);
  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer';
    await installTrailer({ view, hud });
    return;
  }
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('antimemetics', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  const direct = sceneById(params.get('scene') || '');
  if (direct) launch(direct.i, +params.get('beat') || 0); else { toTitle(); loading(false); }
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Best scene score' }, describe, apply: refresh, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.AM = { get game() { return game; }, get demo() { return demo; }, get screen() { return screen; }, get progress() { return progress.data; }, view, hud, input, link, prefs, sound, launch, T, FEEL, SCENES, Bot,
    // Jump to the first beat of a kind in the current scene.
    seek(k, n = 0) { const i = game.scene.beats.map((b, j) => (b.k === k ? j : -1)).filter(j => j >= 0)[n]; return launch(game.scene.i, i); } };
}
boot();
