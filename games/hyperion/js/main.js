// Boot, screens, flow between scenes and the main loop.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { CHAPTERS, SCENES, MODE_NAMES, sceneById, blank, validSave, isDone, countDone, chapterDone, resumeAt, record, describe, entries } from './campaign.js';
import { Game, NO_INPUT } from './sim.js';
import { Bot } from './bot.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link } from './live.js';
import { MODE, NET, EV } from './net.js';
import { Sound } from './audio.js';
import { Voice, clipFor, clipOfTalk, spokenS, labelOf } from './voice.js';
import { Hud, hintFor, peerColor } from './hud.js';
import { nameOf } from './cast.js';
import { clamp } from './util.js';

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
const PREF = 'hyperion.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', music: 0.7, sfx: 0.9, voice: 1, subs: true, auto: true, muted: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.3 : 1, focus: 1, rumble: true, invert: false, invertFly: false, sens: 1,
  difficulty: 'normal', hints: true, lore: false, text: 1, live: true, keys: clone(DEFAULT_KEYS) };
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
let view, hud, input, sound, voice, echo, link;
let game = null, demo = null, bot = null, screen = 'loading', journalAll = false;
let saveT = 0, acc = 0, last = 0, runId = 0, fails = 0, endT = -1, result = null, chain = Promise.resolve(), rallyCd = 0, netT = 0, pick = 0, taught = new Set(), heard = new Set(), seenNow = new Set();
const perf = { t: 0, n: 0, good: 0 };

function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function loading(on, kicker, text, tip) {
  const l = $('loading');
  if (on) { $('loadkicker').textContent = kicker; $('loadtext').textContent = text; $('loadtip').textContent = tip || ''; $('loadbar').style.setProperty('--v', 0.15); l.hidden = false; l.classList.remove('done'); requestAnimationFrame(() => $('loadbar').style.setProperty('--v', 0.8)); }
  else { $('loadbar').style.setProperty('--v', 1); l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 460); }
}
// One world is built at a time.
function build(g, id, reuse) {
  const job = chain.then(() => (id === runId ? view.load(g, reuse) : false));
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
  hushEcho();
  if (name === 'play') voice.resume(); else if (name === 'paused') voice.pause(); else voice.end();
  syncInput();
  if (name !== 'play') sound.update(null, [], 0);
}
const focus = id => { if (!coarse) $(id)?.focus({ preventScroll: true }); };

function inputMode(g) {
  if (!g) return '';
  if (result && !$('result').hidden) return 'menu';
  if (g.talk) return 'talk';
  if (g.mode === 'explore' || g.mode === 'investigate') return 'walk';
  if (g.fighting) return 'fight';
  return g.mode === 'stealth' ? 'trek' : g.mode;
}
function syncInput() {
  const t = input.device === 'touch', g = game, m = inputMode(g);
  if (m !== input.mode) { input.mode = m; input.clear(); }
  document.body.classList.toggle('touch', t); hud?.dock();
  const on = t && screen === 'play' && g && !g.done && !g.failed && ['walk', 'fight', 'trek', 'flight'].includes(m);
  $('touch').hidden = !on; view.thumbs = t;
  if (!on) return;
  const gun = g.arms === 'rifle';
  const L = m === 'walk' ? { act: 'Look' } : m === 'fight' ? { act: gun ? 'Fire' : 'Strike', alt: gun ? 'Burst' : 'Heavy', dodge: 'Dodge', special: g.o.timeshift ? 'Time' : null }
    : m === 'flight' ? { act: 'Boost', dodge: 'Evade' } : { act: g.hz === 'wind' ? 'Brace' : g.hz === 'tail' ? 'Hide' : null, dodge: g.hz === 'none' ? null : 'Dodge' };
  for (const b of $('pads').children) { const l = L[b.dataset.act]; b.hidden = !l; if (l) b.firstChild.textContent = l; }
}

// ---------------------------------------------------------------- title and chapters
async function startDemo() {
  const id = runId, s0 = sceneById('valley'), s = { ...s0, o: { ...s0.o, mood: '' } };
  const g = new Game(s); g.L.env = { ...g.L.env, bodies: [[-1.35, 0.36, 0.09, 0xffa050, 3]], dens: 0.0012, fogSky: 300 };
  g.p.z = -60; g.p.x = g.L.path.x(-60); g.p.y = g.L.ground(g.p.x, g.p.z);
  g.allies.forEach((a, i) => { a.x = g.p.x + (i % 2 ? 1 : -1) * (1.6 + (i >> 1) * 1.4); a.z = g.p.z + 1 + i * 0.5; });
  try { if (!await build(g, id) || id !== runId) return; } catch (e) { console.warn(e); return; }
  demo = g; demo.bot = new Bot(g); view.noMarks = true; view.fade = 1; view.peers = [];
  view.cine = (v, g) => {
    const p = g.p, a = -0.5 + Math.sin(v.time * 0.05) * 0.2, V = v.camPos.constructor, wide = v.w > v.h;
    return { pos: new V(p.x + Math.sin(a) * 11, p.y + 3.2, p.z + Math.cos(a) * 11), look: new V(p.x - (wide ? 9 : 2), p.y + (wide ? 7 : 1), p.z - 40), fov: wide ? 55 : 70, k: 4 };
  };
}

function toTitle() {
  autosave(); runId++; link.leave(); game = null; result = null; endT = -1;
  progress.menu(); refresh(); show('title'); sound.setDuck(false); sound.score('theme'); focus('play');
  if (!demo) startDemo();
}
// ---------------------------------------------------------------- autosave
// The campaign record keeps the current scene; this keeps the place inside it.
const MARK = 'hyperion.mark-v1';
let mark = TRAILER || AUTO ? null : store.get(MARK);
if (!mark || typeof mark !== 'object' || !sceneById(mark.id)) mark = null;
function setMark(m) { if (AUTO || TRAILER) return; mark = m; try { if (m) localStorage.setItem(MARK, JSON.stringify(m)); else localStorage.removeItem(MARK); } catch { /* private mode */ } }
function autosave() {
  saveT = T.autosaveS;
  if (AUTO || !game || result || game.done) return;
  if (game.failed) return;
  setMark(game.snapshot());
}
const resumeScene = () => (mark ? sceneById(mark.id) : SCENES[resumeAt(progress.data)]);
const midway = s => !!mark && mark.id === s.id && (mark.at > 0 || mark.line > 0);

function refresh(d0, cleared) {
  if (cleared === true) setMark(null);
  const d = progress.data, n = countDone(d), s = resumeScene();
  $('playlabel').textContent = n || mark ? 'Continue' : 'Begin the pilgrimage';
  $('playsub').textContent = `${s.ch.title} · ${s.title}${midway(s) && mark.at >= 0.01 ? ` · ${Math.round(mark.at * 100)}%` : ''}`;
  $('chapsub').textContent = `${CHAPTERS.length} chapters, ${SCENES.length} scenes`;
  $('record').textContent = n ? describe(d) : '';
  $('m-live').setAttribute('aria-checked', String(prefs.live)); $('m-solo').setAttribute('aria-checked', String(!prefs.live));
  document.body.dataset.cleared = n;
  if (screen === 'select') buildSelect();
  if (!game && !QUICK && voice.on && screen === 'title') { voice.keep(s.ch.id); voice.load(s.ch.id); }
}
function openSelect(ci = resumeScene().ci) {
  if (game) { autosave(); runId++; link.leave(); game = null; result = null; endT = -1; progress.menu(); sound.setDuck(false); }
  pick = ci; show('select'); buildSelect(); sound.score('theme');
  $('chaplist').children[ci]?.scrollIntoView({ block: 'nearest', inline: 'center' });
  focus('back');
}
function buildSelect() {
  const d = progress.data, cl = $('chaplist'); cl.textContent = '';
  $('selcount').textContent = `${countDone(d)} / ${SCENES.length} scenes`;
  CHAPTERS.forEach((c, i) => {
    const li = el('li'), b = el('button'); b.dataset.ch = c.id; b.setAttribute('aria-current', String(i === pick));
    b.append(el('b', '', c.title), el('small', '', c.sub), el('em', '', `${chapterDone(d, c)}/${c.scenes.length}`));
    b.onclick = () => { pick = i; sound.play('click'); buildSelect(); $('scenelist').scrollTop = 0; };
    li.append(b); cl.append(li);
  });
  const c = CHAPTERS[pick];
  $('chapkicker').textContent = c.title; $('chaptitle').textContent = c.sub; $('chapwho').textContent = `Told by ${nameOf(c.who)} · ${c.scenes.length} scenes`;
  const sl = $('scenelist'); sl.textContent = '';
  for (const s of c.scenes) {
    const li = el('li', (isDone(d, s.i) ? 'done ' : '') + (s === resumeScene() && (countDone(d) || mark) ? 'here' : '')), b = el('button'); b.dataset.scene = s.id;
    b.append(el('b', '', s.title), el('small', '', s.o.goal || ''), el('em', '', (midway(s) ? 'Resume · ' : isDone(d, s.i) ? '✓ ' : '') + MODE_NAMES[s.mode]));
    b.onclick = () => { sound.play('click'); launch(s.i, false, true); };
    li.append(b); sl.append(li);
  }
}

// ---------------------------------------------------------------- flow
async function launch(i, retry = false, carryOn = false) {
  const s = SCENES[clamp(i, 0, SCENES.length - 1)], id = ++runId;
  const prev = game, from = carryOn && midway(s) ? mark : null;
  if (!retry) fails = 0;
  game = null; demo = null; result = null; endT = -1;
  const first = entries(s)[0];
  loading(true, retry ? 'Once more' : from ? 'Welcome back' : `${s.ch.title} · ${s.ch.sub}`, s.title, first && !retry ? `${first.h}. ${first.d.split('. ')[0].replace(/\.$/, '')}.` : '');
  show('loading');
  const reuse = retry && prev?.scene === s;
  const nx = SCENES[s.i + 1], voiced = !QUICK && voice.on;
  voice.keep(s.ch.id, nx?.ch.id);
  const voices = voiced ? voice.ready(s.ch.id) : null;
  const g = new Game(s, { layout: reuse ? prev.L : undefined, difficulty: prefs.difficulty, fails, quick: QUICK ? 4 : 1, seed: fails, spoken: voiced ? spokenS : null, intro: !retry, resume: from });
  if (QUICK) g.god = true;
  try { if (!await build(g, id, reuse) || id !== runId) return; }
  catch (e) { console.warn(e); if (id === runId) fail('This scene failed to load. Check your connection and try again.'); return; }
  if (voices) {
    const ok = await voices; if (id !== runId) return;
    if (ok) voice.warm(clipOfTalk(g) || clipFor(g.script?.[0] || g.stops[0]?.beats.find(b => b.t || b.q) || g.choices?.[0]));
  }
  voice.begin(g);
  game = g; bot = AUTO ? new Bot(g, { talkS: QUICK ? 0.02 : 1.5, boost: QUICK, listen: !QUICK }) : null; acc = 0; heard = new Set(); seenNow = new Set(s.i === 0 ? entries(s).slice(0, 7) : []);
  view.cine = null; view.noMarks = false; view.fade = 1; view.autoYaw = null;
  hud.reset(g); hud.lore = prefs.lore;
  if (!AUTO) { progress.start(MODE); if (progress.data.at !== s.i) progress.checkpoint({ ...progress.data, at: s.i }); autosave(); }
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  show('play'); loading(false);
  hud.banner(from ? 'Welcome back' : s.si === 0 && !retry ? `${s.ch.title} · ${s.ch.sub}` : `${MODE_NAMES[s.mode]} · ${nameOf(s.who)}`, s.title, s.o.goal, QUICK ? 0.5 : g.mode === 'talk' ? 2.6 : 3.2, true);
  const kind = g.mode + (g.hz || '') + (g.fighting ? g.arms + (g.o.timeshift || '') : '');
  hud.hint(AUTO ? '' : hintFor(g, input.device, prefs.keys), taught.has(kind) ? 5 : 10); taught.add(kind);
  sound.score(g.fighting ? 'battle' : g.L.music); sound.setDuck(g.mode === 'rhythm');
  if (prefs.live) link.attach(g, s.i); else link.leave();
  netLabel(true);
  last = performance.now();
  // warm the cache for what comes next
  if (nx && !QUICK) setTimeout(() => { if (id === runId) { if (voice.on) voice.load(nx.ch.id); try { view.preload(new Game(nx)).catch(() => {}); } catch { /* later */ } } }, 6000);
}

function pause() {
  if (screen !== 'play' || !game) return;
  const others = [...link.peers.values()].filter(p => p.scene !== game.scene.i && SCENES[p.scene]);
  link.leave(); autosave();
  $('pausekicker').textContent = `${game.scene.ch.title} · ${game.scene.title}`;
  $('pausenote').textContent = (game.o.goal || '').replace(/[.!?]$/, '') + (AUTO || result ? '' : '. Your progress is saved automatically.');
  const f = $('follow'); f.textContent = '';
  for (const p of others.slice(0, 3)) { const b = el('button', '', `Join ${p.name}: ${SCENES[p.scene].title}`); b.onclick = () => launch(p.scene); f.append(b); }
  $('skipscene').disabled = !!result?.won;
  show('paused'); focus('resume');
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0;
  if (prefs.live) link.attach(game, game.scene.i);
  if (result) focus('rgo');
}
function skip() { const i = game.scene.i; if (i + 1 < SCENES.length) launch(i + 1); else ending(); }

function finish(won) {
  const g = game, s = g.scene;
  result = { won, score: g.score }; endT = 0;
  if (won) {
    setMark(null);
    const d = progress.data; result.best = g.score > d.best && d.best > 0;
    if (!AUTO) progress.finish(prefs.difficulty !== 'story' && g.score > 0 ? g.score : null, record(d, s.i, g.score, g.stats));
    link.cleared();
    if (g.mode !== 'talk') hud.banner('Scene complete', s.title, '', 2);
  } else fails++;
  syncInput();
}
function showResult() {
  const g = game, s = g.scene, r = result, nx = SCENES[s.i + 1];
  $('result').classList.toggle('lost', !r.won);
  $('result').dataset.won = r.won ? '1' : '0'; $('result').dataset.score = r.score;
  $('rkicker').textContent = r.won ? (nx && nx.ci !== s.ci ? `${s.ch.title} complete` : r.best ? 'A new best' : 'Scene complete') : 'The road is hard';
  $('rtitle').textContent = r.won ? s.title : g.failed;
  const st = g.stats, rows = [['Foes overcome', st.kills], ['Rings', st.rings], ['Perfect moments', st.perfect], ['Memories gathered', st.lore], ['Deductions', st.quiz], ['Pages remembered', entries(s).length]].filter(x => x[1]);
  $('rstats').replaceChildren(...rows.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]));
  // lines the player outran are offered here
  const missed = !r.won ? [] : g.script ? entries(s).filter(b => !heard.has(b) || (!g.spoken && g.script.length <= 3)) : entries(s).filter(b => !b.t);
  $('rnotes').replaceChildren(...missed.map(entry));
  $('rnext').textContent = r.won ? (nx ? `Next: ${nx.ci !== s.ci ? nx.ch.title + ' · ' : ''}${nx.title}` : 'The valley lies before you.') : fails > 1 ? 'The way grows a little easier each time you try.' : 'Try again, or pass this scene by.';
  $('rgo').textContent = r.won ? 'Continue' : 'Try again';
  $('ralt').hidden = r.won;
  $('rscore').textContent = '0'; r.t = 0;
  hud.vis('result', true); hud.cls('hud', 'over', true); hud.clear();
  syncInput(); focus('rgo');
}
function onward() {
  if (!result || !game) return;
  const i = game.scene.i;
  if (!result.won) launch(i, true); else if (i + 1 < SCENES.length) launch(i + 1); else ending();
}
function ending() {
  runId++; link.leave(); game = null; result = null; progress.menu();
  const d = progress.data;
  $('estats').replaceChildren(...[['Scenes completed', `${countDone(d)} / ${SCENES.length}`], ['Total score', fmt(d.total)], ['Best scene', fmt(d.best)], ['Memories gathered', fmt(d.lore)]].flatMap(([k, v]) => [el('dt', '', k), el('dd', '', v)]));
  show('ending'); sound.setDuck(false); sound.score('theme'); focus('ehome'); startDemo();
}

// ---------------------------------------------------------------- multiplayer
function rally() {
  if (!game || screen !== 'play') return;
  if (link.world?.omen.live && !link.world.omen.by.includes(link.seat) && link.n.o !== link.world.omen.n) { if (link.answer()) { hud.feed('You stand firm'); sound.play('rally'); } return; }
  if (!link.live || !link.peers.size) return;
  if (rallyCd > 0) { sound.play('deny'); return; }
  if (link.rally()) { rallyCd = T.rallyCooldownS; hud.feed('You rally the pilgrims'); sound.play('rally'); }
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
  hud.bar('faithbar', w.faith / NET.goal);
  const key = [...link.peers.values()].map(p => p.id + ':' + p.scene + ':' + Math.round(p.g * 10)).join();
  if (force || key !== netLabel.key) {
    netLabel.key = key;
    $('roster').replaceChildren(...[...link.peers.values()].sort((a, b) => (b.scene === game.scene.i) - (a.scene === game.scene.i)).map(p => { const li = el('li', p.scene === game.scene.i ? 'here' : ''); li.style.setProperty('--who', peerColor(p.id)); li.append(el('span', '', p.name), el('span', '', p.scene === game.scene.i ? `here · ${Math.round(p.g * 100)}%` : SCENES[p.scene]?.title || '')); return li; }));
  }
  const omen = w.omen.live, answered = omen && (w.omen.by.includes(link.seat) || link.n.o === w.omen.n);
  hud.vis('rally', true); hud.cls('rally', 'omen', omen && !answered);
  const k = input.device === 'keys' ? ` (${keyName(prefs.keys.rally[0])})` : '';
  hud.text('rally', omen ? (answered ? `Holding ${w.omen.by.length}/${w.omen.need}` : `Stand firm${k}`) : rallyCd > 0 ? `Rally in ${Math.ceil(rallyCd)}` : `Rally${k}`);
  $('rally').disabled = omen ? answered : rallyCd > 0;
}
const net = {
  status: () => netLabel(true),
  join: p => hud.feed(`${p.name} joins the pilgrimage`),
  part: p => hud.feed(`${p.name} has left the road`),
  move: p => { if (game && p.scene === game.scene.i) hud.feed(`${p.name} walks beside you`); },
  rally: p => { if (!game) return; game.rally(); hud.feed(`${p?.name || 'A pilgrim'} rallies you`); },
  grace: () => { if (!game) return; game.grace(); hud.banner('Fellowship', 'The pilgrims are one', 'Every pilgrim is restored', 2.5); },
  omen: o => { hud.banner('An omen', 'The Shrike stirs', `${o.need} must stand firm`, 2.5); sound.play('shrike', 0.6); },
  omenEnd: held => { if (!game) return; if (held) { game.rally(); game.add(150, 'Omen withstood'); } else { hud.feed('The omen passes over you'); view.shake(0.4); view.flash(0.3, 0xff2010); } },
  event: (k, p) => {
    if (!game) return;
    if (p.scene === game.scene.i) game.aid(p, k === EV.kill ? 25 : 8);
  },
};

function onEvents(g, evs) {
  for (const e of evs) {
    view.handle(g, e); hud.handle(g, e);
    switch (e.type) {
      case 'bark': if (e.b) heard.add(e.b); break;
      case 'lore': seenNow.add(e.b); break;
      case 'visited': case 'wave': case 'pickup': saveT = 0; if (e.type !== 'wave') { link.deed(1); } break;
      case 'kill': link.deed(2); link.emit(EV.kill); input.rumble(0.5, 80); break;
      case 'hit': if (!e.ally && e.how !== 'shot') { input.rumble(0.3, 40); if (e.how === 'heavy') link.emit(EV.blow); } break;
      case 'ring': case 'perfect': case 'right': link.deed(1); break;
      case 'note': if (e.perfect) link.deed(1); break;
      case 'hurt': input.rumble(0.8, 140); break;
      case 'line': if (g.script) heard.add(e.b); syncInput(); saveT = 0; break;
      case 'talkEnd': syncInput(); break;
      case 'begin': hud.hint(AUTO ? '' : hintFor(g, input.device, prefs.keys), 8); break;
      case 'done': finish(true); break;
      case 'fail': finish(false); break;
    }
  }
}

// ---------------------------------------------------------------- loop
function adapt(raw) {
  if (prefs.quality !== 'auto' || params.has('q')) return;
  perf.t += raw; perf.n++; if (perf.t < 3) return;
  const fps = perf.n / perf.t, R = view.R; perf.t = perf.n = 0;
  let d = R.dyn;
  if (fps < 38 && d > 0.6) { d = Math.max(0.6, d - 0.1); perf.good = 0; }
  else if (fps > 56 && d < 1 && ++perf.good > 3) { d = Math.min(1, d + 0.05); perf.good = 0; }
  if (d !== R.dyn) { R.dyn = d; R.resize(innerWidth, innerHeight, devicePixelRatio); }
}
function steer(g, inp, v) { if (g.mode !== 'flight') v.autoYaw = g.fighting && g.arms === 'rifle' ? inp.yaw : g.p.speed > 1 ? g.p.yaw : v.autoYaw; return inp; }

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.2);
  input.pollPad(dt);
  if (demo && (screen === 'title' || screen === 'ending' || screen === 'select')) {
    const inp = demo.bot.think(dt); inp.sprint = false; inp.mz *= 0.45; inp.mx *= 0.45;
    demo.step(dt, inp); demo.events.length = 0;
    if (demo.along > 0.8) { const g = demo; g.p.z = -60; g.p.x = g.L.path.x(-60); for (const a of g.allies) { a.z = g.p.z + 2; a.x = g.p.x; } view.snap = true; view.fade = 1; }
    view.fade = Math.max(0, view.fade - dt * 0.8); view.render(demo, dt); adapt(raw);
    return;
  }
  if (screen !== 'play' || !game) return;
  const g = game, h = 1 / T.stepHz;
  const [lx, ly] = input.takeLook(dt); if (!g.talk) view.look(lx, ly);
  if (input.zoom) { view.zoom = clamp(view.zoom + input.zoom, 0.6, 1.6); input.zoom = 0; }
  view.assist = input.device !== 'keys' || !input.drag;
  const speed = QUICK ? 4 : 1;
  acc += (QUICK ? Math.min(raw, 0.25) : dt) * speed;
  let n = 0; const maxN = T.maxCatchUpSteps * speed * (QUICK ? 3 : 1);
  while (acc >= h - 1e-6 && n++ < maxN) {
    const inp = bot ? steer(g, bot.think(h), view) : g.talk || result ? NO_INPUT : input.read(view.yaw);
    g.step(h, inp); acc -= h;
    if (QUICK && g.fighting) for (const f of g.foes) if (f.hp > 15 && !f.boss) f.hp = 15;
  }
  if (n >= maxN) acc = 0;
  rallyCd = Math.max(0, rallyCd - dt);
  link.update(dt); netT -= dt; if (netT <= 0) { netT = 0.25; netLabel(); }
  const evs = g.events.splice(0);
  onEvents(g, evs);
  if (!QUICK && voice.follow(g, dt, { auto: prefs.auto || AUTO, hold: hud.reading && !!g.line?.d && !AUTO, extra: hud.lore && g.line?.d && !AUTO ? T.voiceLoreS : 0 })) g.advance();
  sound.update(g, evs, dt);
  if ((saveT -= dt) <= 0) autosave();
  if (result) {
    endT += dt;
    const wait = QUICK ? 0.3 : !result.won ? T.retryS + 0.6 : g.mode === 'talk' ? 0.4 : 2.2;
    const lingering = result.won && g.voice?.on && endT < wait + T.voiceLingerS; // let the last words land
    if (endT > wait && !lingering && $('result').hidden) { if (g.bark) { g.bark = null; hud.handle(g, { type: 'bark', b: null }); } showResult(); }
    if (!$('result').hidden) { result.t += dt; const k = Math.min(1, result.t / 1); $('rscore').textContent = fmt(result.score * (1 - (1 - k) ** 3)); }
  }
  view.fade = Math.max(0, view.fade - dt * 1.8);
  view.render(g, dt);
  hud.update(g, dt, input.device); hud.voice(g, prefs.auto || AUTO);
  adapt(raw);
}

// ---------------------------------------------------------------- journal
function entry(b) {
  const e = el('div', 'entry'); e.append(el('i', '', `p. ${b.p}`), el('b', '', b.h));
  const c = b.t && clipFor(b), who = c ? labelOf(c) : b.s;
  if (c && voice.on) {
    const h = el('button', 'hear', 'Listen'); h.setAttribute('aria-label', `Listen: ${b.h}`);
    h.onclick = () => {
      const again = echo.cur?.c === c && echo.busy; hushEcho(); if (again) return;
      if (echo.play(c)) { echo.btn = h; h.classList.add('on'); h.textContent = 'Stop'; echo.watch = setInterval(() => { if (!echo.busy) hushEcho(); }, 200); }
    };
    e.append(h);
  }
  if (b.t) e.append(el('q', '', (who ? nameOf(who) + ': ' : '') + b.t));
  e.append(el('p', '', b.d)); return e;
}
function hushEcho() { echo.stop(); clearInterval(echo.watch); if (echo.btn) { echo.btn.classList.remove('on'); echo.btn.textContent = 'Listen'; echo.btn = null; } }
function openJournal() {
  const sel = $('jchap');
  if (!sel.children.length) CHAPTERS.forEach((c, i) => { const o = el('option', '', `${c.title}: ${c.sub}`); o.value = i; sel.append(o); });
  sel.value = game ? game.scene.ci : screen === 'select' ? pick : SCENES[resumeAt(progress.data)].ci;
  fillJournal(); $('dlg-journal').showModal();
  const cur = game && $('j-' + game.scene.id); if (cur) $('jbody').scrollTop = cur.offsetTop - $('jbody').offsetTop - 8; else $('jbody').scrollTop = 0;
}
function fillJournal() {
  const c = CHAPTERS[+$('jchap').value], body = $('jbody'), d = progress.data; body.textContent = ''; hushEcho();
  if (voice.on) { voice.keep(c.id, game?.scene.ch.id); voice.load(c.id); }
  for (const s of c.scenes) {
    const h = el('h3', '', s.title); h.id = 'j-' + s.id; body.append(h);
    const open = isDone(d, s.i) || journalAll;
    if (game?.scene === s && !open) {
      const seen = entries(s).filter(b => seenNow.has(b) || game.done);
      body.append(...seen.map(entry)); if (!seen.length) body.append(el('p', 'note', 'Nothing recorded here yet.'));
    } else if (open) body.append(...entries(s).map(entry));
    else body.append(el('p', 'note', 'Not yet travelled.'));
  }
  if (!journalAll) { const b = el('button', '', 'Reveal every entry'); b.style.marginTop = '16px'; b.onclick = () => { journalAll = true; fillJournal(); }; body.append(b); }
}

// ---------------------------------------------------------------- settings and help
function applyPrefs() {
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, focus: clamp(prefs.focus, 0, 1) });
  FEEL.slowMo = prefs.motion > 0.2;
  document.documentElement.style.setProperty('--ts', prefs.text);
  sound.apply();
  if (game && !QUICK && voice.on) voice.load(game.scene.ch.id);
  const q = wantQuality() || view.R.auto;
  if (q !== view.R.level) { view.setQuality(q); $('scene').dataset.quality = q; }
}
const EASED = 'hyperion.eased-v1';
const wantQuality = () => (LEVELS.includes(params.get('q')) && params.get('q') !== 'auto' ? params.get('q') : prefs.quality === 'auto' ? undefined : prefs.quality);
function buildOpts() {
  const o = $('opts'); o.textContent = '';
  const row = (label, c) => { const r = el('label', 'opt'); r.append(el('span', '', label), c); o.append(r); return c; };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const range = (k, label, min = 0, max = 1, step = 0.05) => { const i = row(label, el('input')); Object.assign(i, { type: 'range', min, max, step, value: prefs[k], id: 'o-' + k }); i.oninput = () => set(k, +i.value); };
  const toggle = (k, label) => { const b = row(label, el('button', '', prefs[k] ? 'On' : 'Off')); b.id = 'o-' + k; b.setAttribute('aria-pressed', String(prefs[k])); b.onclick = () => { set(k, !prefs[k]); b.textContent = prefs[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', String(prefs[k])); }; };
  const choice = (k, label, list) => { const s = row(label, el('select')); s.id = 'o-' + k; for (const [v, t] of list) { const op = el('option', '', t); op.value = v; s.append(op); } s.value = prefs[k]; s.onchange = () => set(k, s.value); };
  o.append(el('h3', '', 'Voices'));
  range('voice', 'Voice volume'); toggle('subs', 'Subtitles'); toggle('auto', 'Continue dialogue automatically');
  o.append(el('h3', '', 'Play'));
  choice('difficulty', 'Difficulty (from the next scene)', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]));
  toggle('hints', 'Show hints'); toggle('lore', 'Always show lore in dialogue'); range('text', 'Text size', 0.85, 1.3);
  o.append(el('h3', '', 'Picture and sound'));
  choice('quality', 'Graphics quality', LEVELS.map(l => [l, l === 'auto' ? `Automatic (${view.R.auto})` : l[0].toUpperCase() + l.slice(1)]));
  toggle('muted', 'Mute'); range('music', 'Music'); range('sfx', 'Effects');
  o.append(el('h3', '', 'Comfort'));
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion'); range('focus', 'Depth of field'); toggle('rumble', 'Vibration');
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
  const rows = [['', 'Keyboard and mouse', 'Touch', 'Gamepad'], ['Move', `${['up', 'left', 'down', 'right'].map(a => keyName(prefs.keys[a][0])).join(' ')}`, 'Left thumb', 'Left stick'], ['Look', `Drag, ${k('lookL')} ${k('lookR')}`, 'Drag right side', 'Right stick'],
    ['Interact', k('use'), 'Tap prompt', 'A / B'], ['Attack, fire, brace', `${k('act')} / click`, 'Large button', 'X / RT'], ['Heavy, burst', `${k('alt')} / right-click`, 'Heavy', 'Y / RB'], ['Dodge, evade', k('dodge'), 'Dodge', 'A'],
    ['Sprint, boost', k('sprint'), 'Push stick far', 'LT'], ['Bend time', k('special'), 'Time', 'LB'], ['Rally', k('rally'), 'Rally', 'D-pad up'], ['Perform', 'D F J K or Space', 'Tap lanes', 'D-pad'], ['Skip dialogue', 'X', 'Skip', 'Y'], ['Automatic dialogue', 'T', 'Auto', 'Auto'], ['Journal', k('journal'), 'Book icon', 'Back'], ['Pause', k('pause'), 'Pause icon', 'Start']];
  $('helptable').replaceChildren(...rows.map((r, i) => { const tr = el('tr'); tr.append(...r.map(c => el(i ? 'td' : 'th', '', c))); return tr; }));
}

// ---------------------------------------------------------------- wiring
// A press meant for the fight must not throw away the first line after it.
function next() { const k = game?.talk; if (k && screen === 'play' && k.t > (game.closed && k.i === 0 ? T.voiceGuardS : 0.15)) game.advance(); }
function menu(a, i) {
  if (document.querySelector('dialog[open]')) return;
  if (a === 'back') { if (screen === 'paused') resume(); else if (screen === 'select') toTitle(); return; }
  if (a === 'pad') {
    const root = screen === 'play' ? (game?.talk ? $('talk') : $('result')) : $(screen === 'paused' ? 'pausemenu' : screen); if (!root) return;
    const bs = [...root.querySelectorAll('button')].filter(b => !b.disabled && b.getClientRects().length), at = bs.indexOf(document.activeElement);
    if (i === 12 || i === 14) bs[(at - 1 + bs.length) % bs.length]?.focus(); else if (i === 13 || i === 15) bs[(at + 1) % bs.length]?.focus();
    else if (i === 0) (bs[at] || bs[0])?.click(); else if (i === 1 || i === 9) menu('back');
    return;
  }
  if (screen !== 'play') return;
  if (a === 'pause') pause();
  else if (a === 'journal') { pause(); openJournal(); }
  else if (a === 'rally') rally();
  else if (a === 'next') {
    if (input.mode === 'menu') { (document.activeElement?.closest?.('#result') ? document.activeElement : $('rgo')).click(); return; }
    const b = game?.line;
    if (i === 0 && document.activeElement?.id === 'autotalk') { menu('auto'); return; }
    if (b?.q && !game.talk.reply) { if (i === 0) { const f = document.activeElement?.dataset?.pick !== undefined ? document.activeElement : $('choices').querySelector('button:not(:disabled)'); if (f === document.activeElement) f.click(); else f?.focus(); } return; }
    next();
  } else if (a === 'skip') game?.skipTalk();
  else if (a === 'auto') { prefs.auto = !prefs.auto; savePrefs(); }
  else if (a === 'pick' && hud.order?.[i] !== undefined) game?.choose(hud.order[i]);
}

function bindUi() {
  const on = (id, f) => { $(id).onclick = e => { sound.play('click'); f(e); }; };
  on('play', () => launch(resumeScene().i, false, true));
  on('chapters', () => openSelect());
  on('back', toTitle);
  on('m-live', () => { prefs.live = true; savePrefs(); refresh(); });
  on('m-solo', () => { prefs.live = false; savePrefs(); refresh(); });
  for (const s of ['', '2']) { on('settings' + s, () => { buildOpts(); $('dlg-settings').showModal(); }); on('help' + s, () => { buildHelp(); $('dlg-help').showModal(); }); on('journal' + s, openJournal); }
  on('journalbtn', () => menu('journal')); on('ejournal', openJournal); on('ehome', toTitle);
  $('jchap').onchange = () => { fillJournal(); $('jbody').scrollTop = 0; };
  for (const d of document.querySelectorAll('dialog')) { d.querySelector('[data-close]').onclick = () => d.close(); d.addEventListener('close', () => { input.capture = null; hushEcho(); }); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  on('pause', pause); on('resume', resume); on('restart', () => launch(game.scene.i, true)); on('skipscene', skip);
  on('quit', toTitle); on('tochapters', () => openSelect(game.scene.ci));
  on('rgo', onward); on('ralt', skip); on('rquit', () => openSelect(game.scene.ci));
  $('rally').onclick = () => { rally(); $('rally').blur(); netLabel(); };
  $('next').onclick = e => { e.stopPropagation(); next(); };
  $('skiptalk').onclick = e => { e.stopPropagation(); game?.skipTalk(); };
  $('more').onclick = e => { e.stopPropagation(); hud.toggleLore(); };
  $('autotalk').onclick = e => { e.stopPropagation(); menu('auto'); if (e.detail) $('autotalk').blur(); };
  $('talk').onclick = e => { if (!e.target.closest('button,#talkdetail')) next(); };
  $('prompt').onclick = () => { if (game?.near && screen === 'play') game.visit(game.near); };
  hud.onPick = i => { if (screen === 'play') game?.choose(i); };
  for (const b of $('lanepads').children) {
    b.addEventListener('pointerdown', e => { e.preventDefault(); if (screen === 'play') { if (e.pointerType === 'touch') input.setDevice('touch'); input.lanes.push(+b.dataset.lane); } });
    b.addEventListener('click', e => { if (e.detail === 0 && screen === 'play') input.lanes.push(+b.dataset.lane); });
  }
  input.onMenu = menu; input.onDevice = () => syncInput();
  const suspend = () => { autosave(); input.clear(); if (!AUTO) pause(); else link.leave(); };
  addEventListener('pagehide', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else { last = performance.now(); if (AUTO && game && prefs.live && screen === 'play') link.attach(game, game.scene.i); } });
}
function resize() {
  const w = innerWidth, h = innerHeight; if (!w || !h) return;
  view.resize(w, h, devicePixelRatio || 1); hud.resize(w, h);
  if (screen === 'paused' && game) { view.render(game, 0); hud.update(game, 0, input.device); } // resizing clears the canvas
}

async function boot() {
  $('loadbar').style.setProperty('--v', 0.4);
  try {
    const V = await import('./view.js');
    try { view = new V.View($('scene'), wantQuality() || (TRAILER ? 'high' : undefined)); }
    catch (e) { console.warn(e); return fail('Hyperion needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  // A phone that ran out of graphics memory starts one step lighter next time.
  const eased = !TRAILER && store.get(EASED);
  if (LEVELS.indexOf(eased) > 0 && LEVELS.indexOf(eased) < LEVELS.indexOf(view.R.auto)) view.R.auto = eased;
  $('scene').dataset.quality = view.R.level;
  $('scene').addEventListener('webglcontextlost', e => {
    e.preventDefault(); autosave();
    const at = LEVELS.indexOf(view.R.level);
    if (!TRAILER && !wantQuality() && !document.hidden && at > 1) store.set(EASED, LEVELS[at - 1]);
    fail('The graphics context was lost. Reload to continue; your progress is saved.'); });
  hud = new Hud(view, prefs); input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  sound = new Sound(prefs); voice = new Voice(sound, prefs); echo = new Voice(sound, prefs); echo.packs = voice.packs; echo.bufs = voice.bufs; link = new Link(net);
  view.onCue = c => { if (screen === 'play') sound.cue(c); };
  applyPrefs(); resize(); addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 300)); // iOS settles its size late
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') input.setDevice('touch'); }, { capture: true, passive: true });
  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer';
    await installTrailer({ view, hud });
    return;
  }
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('hyperion', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  const direct = sceneById(params.get('scene') || '');
  if (direct) launch(direct.i); else { toTitle(); loading(false); }
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Best scene score' }, describe, apply: refresh, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.HYP = { get game() { return game; }, get demo() { return demo; }, get screen() { return screen; }, get progress() { return progress.data; }, view, hud, input, link, prefs, sound, voice, echo, launch, autosave, get mark() { return mark; }, T, FEEL, SCENES, Bot };
}
boot();
