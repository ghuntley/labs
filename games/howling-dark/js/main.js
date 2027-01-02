// Boot, screens, flow between chapters and the main loop.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { CHAPTERS, ACTS, actOf, actDone, VIRTUES, VIRTUE_INFO, VERB_NAMES, blank, validSave, isDone, countDone, resumeAt, resumeStep, started, checkpoint, record, leading, describe } from './campaign.js';
import { resumeMark, renownFor, packMark, unpackMark } from './campaign.js';
import { ARTS, autoBuild, rankOf, rankAt, points, titleOf, MAX_RANK } from './rpg.js';
import { drawSheet, rankFrac, rankLine } from './sheet.js';
import { arenaChapter, ARENA_I } from './arena.js';
import { nameOf } from './cast.js';
import { Game, NO_INPUT, FIGHTS, MEET, STATS } from './sim.js';
import { Bot } from './bot.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link } from './live.js';
import { MODE, NET, EV } from './net.js';
import { Sound } from './audio.js';
import { Hud, hintFor } from './hud.js';
import { clamp } from './util.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: an autopilot hurries through each chapter for automated tests. Nothing is recorded.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'howling-dark.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', voice: 1, music: 0.6, sfx: 0.8, muted: false, subs: true, auto: true, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.3 : 1, rumble: true, invert: false, sens: 1,
  difficulty: 'normal', hints: true, text: 1, live: true, keys: clone(DEFAULT_KEYS) };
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
let game = null, demo = null, bot = null, screen = 'loading';
let acc = 0, last = 0, runId = 0, endT = -1, result = null, chain = Promise.resolve(), rallyCd = 0, netT = 0, pick = 0, banked = {}, savedAt = -1e9, markKey = '', markHeld = false, markT = 0, sheetFrom = false;
const taught = new Set(), perf = { t: 0, n: 0, good: 0 };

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
  if (name !== 'play') { sound.update(null, [], 0); sound.hush(); }
}
const focus = id => { if (!coarse) $(id)?.focus({ preventScroll: true }); };

function inputMode(g) {
  if (!g) return '';
  if (result) return 'menu';
  if (g.talk) return 'talk';
  if (g.fighting) return 'fight';
  if (g.board) return 'board';
  if (g.kind === 'focus' || g.kind === 'struggle' || g.kind === 'steady') return 'focus';
  return ['escape', 'chase', 'sneak'].includes(g.kind) ? 'run' : 'walk';
}
function syncInput() {
  const t = input.device === 'touch', g = game, m = inputMode(g);
  if (m !== input.mode) { input.mode = m; input.clear(); }
  document.body.classList.toggle('touch', t);
  const live = screen === 'play' && g && !g.done && !g.failed && g.phase === 'act';
  $('focuspad').hidden = !(live && m === 'focus');
  const on = !!(t && live && ['walk', 'fight', 'run'].includes(m));
  $('touch').hidden = !on;
  if (!on) return;
  const L = m === 'fight' ? { act: 'Strike', alt: 'Parry', dodge: 'Dodge', special: 'Stun', art: 'Art' } : m === 'run' ? (g.kind === 'sneak' ? {} : { dodge: 'Dodge' }) : { act: 'Act' };
  for (const b of $('pads').children) { const l = L[b.dataset.act]; b.hidden = !l; if (l) b.firstChild.textContent = l; }
}

// ---------------------------------------------------------------- title and chapters
async function startDemo() {
  const id = runId;
  const g = new Game({ n: 0, i: 0, title: '', lore: [], steps: [{ k: 'go', a: [], o: '', env: 'title', at: '', party: [], pre: [], post: [] }] });
  g.enter(); g.marks = []; g.place(1.5, -3, Math.PI + 0.3); g.events.length = 0;
  try { if (!await build(g, id) || id !== runId) return; } catch (e) { console.warn(e); return; }
  demo = g; view.noMarks = true; view.fade = 1; view.peers = [];
  view.cine = v => {
    const a = 0.25 + Math.sin(v.time * 0.06) * 0.25, V = v.camPos.constructor, wide = v.w > v.h;
    return { pos: new V(1.5 + Math.sin(a) * 6.5, 1.3, -3 + Math.cos(a) * 6.5), look: new V(wide ? -9 : 1.5, wide ? 3.5 : -1, -30), fov: wide ? 50 : 68, k: 4 };
  };
}
function drop() { if (game) save(game, true); runId++; link.leave(); game = null; result = null; endT = -1; sound.hush(); }
function toTitle() {
  drop(); progress.menu(); refresh(); show('title'); sound.score('theme'); focus('play');
  if (!demo) startDemo();
}
function refresh() {
  const d = progress.data, c = CHAPTERS[resumeAt(d)], on = started(d);
  $('playlabel').textContent = on ? 'Continue' : 'Begin';
  const st = resumeStep(d);
  $('playsub').textContent = `Chapter ${c.n} · ${c.title}${st ? ` · ${Math.round(st / c.steps.length * 100)}%` : ''}`;
  $('sheetsub').textContent = rankLine(d); $('arenasub').textContent = d.pit ? `Best ${fmt(d.pit)}` : 'Endless battle';
  $('chapsub').textContent = `${CHAPTERS.length} chapters in ${ACTS.length} acts`;
  $('record').textContent = on ? describe(d) : '';
  $('m-live').setAttribute('aria-checked', String(prefs.live)); $('m-solo').setAttribute('aria-checked', String(!prefs.live));
  document.body.dataset.cleared = countDone(d);
  if (screen === 'select') buildSelect();
}
function openSelect(a = actOf(resumeAt(progress.data))) {
  if (game) { drop(); progress.menu(); if (!demo) startDemo(); }
  pick = a; show('select'); buildSelect(); sound.score('theme');
  $('chaplist').children[a]?.scrollIntoView({ block: 'nearest', inline: 'center' });
  $('scenelist').querySelector('.here')?.scrollIntoView({ block: 'nearest' });
  focus('back');
}
function buildSelect() {
  const d = progress.data, cl = $('chaplist'); cl.textContent = '';
  $('selcount').textContent = `${countDone(d)} / ${CHAPTERS.length} chapters`;
  ACTS.forEach((a, i) => {
    const li = el('li'), b = el('button'); b.dataset.part = i; b.setAttribute('aria-current', String(i === pick));
    b.append(el('b', '', a.title), el('small', '', `Chapters ${a.from + 1}–${a.to}`), el('em', '', `${actDone(d, a)}/${a.to - a.from}`));
    b.onclick = () => { pick = i; sound.play('click'); buildSelect(); $('scenelist').scrollTop = 0; };
    li.append(b); cl.append(li);
  });
  const a = ACTS[pick];
  $('chapkicker').textContent = `Act ${['I', 'II', 'III', 'IV', 'V', 'VI'][pick]}`; $('chaptitle').textContent = a.title; $('chapwho').textContent = a.sub;
  const sl = $('scenelist'); sl.textContent = '';
  for (const c of CHAPTERS.slice(a.from, a.to)) {
    const here = c.i === d.at && started(d), kinds = [...new Set(c.steps.map(s => VERB_NAMES[s.k]))].filter(k => k !== 'Converse' && k !== 'Witness');
    const li = el('li', (isDone(d, c.i) ? 'done ' : '') + (here ? 'here' : '')), b = el('button'), t = el('b'); b.dataset.ch = c.n;
    t.append(el('span', '', String(c.n)), c.title);
    b.append(t, el('small', '', c.sum), el('em', '', (isDone(d, c.i) ? '✓ ' : '') + (kinds.find(k => k === 'Battle' || k === 'Duel') || kinds[0] || 'Converse')));
    b.onclick = () => { sound.play('click'); if (here) resumeLife(); else launch(c.i); };
    li.append(b); sl.append(li);
  }
}

// ---------------------------------------------------------------- saving
// The synced save moves at each objective and now and then between. A finer bookmark
// stays on this device and counts only while it extends that same save.
const MARK = 'howling-dark.mark-v1';
const stampOf = d => `${d.at}.${d.step}.${d.total}.${d.mercy}.${d.guile}.${d.valor}.${d.lore}.${d.mark.join(',')}`;
function bookmark(d) {
  const m = store.get(MARK);
  if (m && m.of === stampOf(d) && validSave({ ...d, mark: m.mark }) && m.mark.length) return unpackMark(m.mark, resumeStep(d));
  return resumeMark(d);
}
function resumeLife() { const d = progress.data; launch(resumeAt(d), resumeStep(d), bookmark(d)); }
// What had been earned before the given tally, less what is already banked.
function earned(stats) {
  const o = {}; for (const k of ['lore', ...VIRTUES]) { o[k] = Math.max(0, stats[k] - (banked[k] || 0)); banked[k] = Math.max(banked[k] || 0, stats[k]); } return o;
}
function save(g, force) {
  if (AUTO || !g || g.ch.arena || g.done || g.phase === 'load') return;
  const m = g.snapshot(); if (!m) return;
  const key = `${g.ch.i}.${m.si}.${m.ops.length}.${m.n}`;
  const now = performance.now(), due = now - savedAt > 15000;
  if (!force && key === markKey && !(markHeld && due)) return;
  const moved = !markKey.startsWith(`${g.ch.i}.${m.si}.`); markKey = key;
  markHeld = !(force || moved || due);
  if (!markHeld) {
    savedAt = now;
    progress.checkpoint(checkpoint(progress.data, g.ch.i, m.si, earned(Object.fromEntries(STATS.map((k, i) => [k, m.stats[i]]))), m));
    store.set(MARK, null);
  } else store.set(MARK, { of: stampOf(progress.data), mark: packMark(m) });
}
const buildOf = d => ({ talents: d.tal, rank: rankOf(d.total), art: ARTS[d.art].id });

// ---------------------------------------------------------------- flow
async function launch(i, step = 0, mark = null) {
  const c = i === ARENA_I ? arenaChapter() : CHAPTERS[clamp(i, 0, CHAPTERS.length - 1)], id = ++runId;
  if (game) save(game, true);
  game = null; demo = null; result = null; endT = -1; banked = {}; markKey = ''; markHeld = false;
  loading(true, c.arena ? 'Endless battle' : `Chapter ${c.n}`, c.title, c.sum);
  show('loading');
  if (!AUTO) {
    progress.start(MODE);
    // jumping ahead brings the standing a traveller would have earned by then
    if (!c.arena && renownFor(progress.data, c.i) > progress.data.total) { const d = progress.data, total = renownFor(d, c.i); progress.checkpoint({ ...d, total, tal: autoBuild(total, d.tal, leading(d) || 'valor') }); }
  }
  const d = progress.data;
  let virtues = { mercy: d.mercy, guile: d.guile, valor: d.valor };
  if (mark) STATS.forEach((k, j) => { banked[k] = mark.stats[j]; if (k in virtues) virtues[k] = Math.max(0, virtues[k] - mark.stats[j]); });
  const g = new Game(c, { step, resume: mark, seed: c.arena ? Date.now() % 100000 : 0, difficulty: prefs.difficulty, quick: QUICK ? 4 : 1, auto: prefs.auto, virtues, ...buildOf(d) });
  if (QUICK) g.god = true;
  const voices = AUTO ? null : sound.pack(c).load();
  try { if (!await build(g, id) || id !== runId) return; }
  catch (e) { console.warn(e); if (id === runId) fail('This chapter failed to load. Check your connection and try again.'); return; }
  // give the voices a moment, but never hold the game hostage to them
  if (voices) await Promise.race([voices, new Promise(r => setTimeout(r, 4000))]);
  if (id !== runId) return;
  game = g; bot = AUTO ? new Bot(g, { talkS: QUICK ? 0.02 : 1.5 }) : null; acc = 0;
  view.cine = null; view.noMarks = false; view.fade = 1; view.autoYaw = null;
  hud.reset(g);
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  show('play'); loading(false);
  if (!c.arena) hud.banner(mark ? `Chapter ${c.n} · resumed` : `Chapter ${c.n}`, c.title, g.st.at, QUICK ? 0.5 : 3.2);
  g.events.length = 0; g.enter(); sheetDot();
  if (prefs.live) link.attach(g); else link.leave();
  netLabel(true);
  last = performance.now();
  const nx = CHAPTERS[c.i + 1];
  if (nx && !AUTO && !c.arena) setTimeout(() => { if (id === runId) sound.pack(nx); }, 20000);
}
async function travel(g) {
  const id = runId;
  loading(true, `Chapter ${g.ch.n} · ${g.ch.title}`, g.st.at, '');
  show('loading');
  try { if (!await build(g, id) || id !== runId) return; }
  catch (e) { console.warn(e); if (id === runId) fail('This place failed to load. Check your connection and try again.'); return; }
  view.fade = 1; acc = 0; show('play'); loading(false);
  hud.banner('', g.st.at, '', QUICK ? 0.3 : 2.4);
  g.events.length = 0; g.enter(); last = performance.now();
}
function music(g) { sound.score(g.fighting ? 'battle' : ['escape', 'sneak', 'chase'].includes(g.kind) && g.phase === 'act' ? 'tension' : g.L.music === 'battle' ? 'tension' : g.L.music); }

function pause() {
  if (screen !== 'play' || !game) return;
  const others = [...link.peers.values()].filter(p => p.scene !== game.ch.i && (CHAPTERS[p.scene] || p.scene === ARENA_I));
  link.leave(); save(game, true);
  $('pausekicker').textContent = game.ch.arena ? game.ch.title : `Chapter ${game.ch.n} · ${game.ch.title}`;
  $('pausenote').textContent = game.pit ? `Wave ${game.pit.n}` : game.st.o;
  $('sheetsub2').textContent = rankLine(progress.data);
  $('restart').textContent = game.ch.arena ? 'Start again' : 'Restart chapter';
  $('virtues').replaceChildren(...VIRTUES.map(v => el('span', 'v-' + v, `${VIRTUE_INFO[v].icon} ${VIRTUE_INFO[v].name} ${(game.bank[v] || 0) + game.stats[v]}`)));
  const f = $('follow'); f.textContent = '';
  for (const p of others.slice(0, 3)) { const b = el('button', '', `Join ${p.name}: ${CHAPTERS[p.scene]?.title || 'The Pit'}`); b.onclick = () => launch(p.scene); f.append(b); }
  $('skipscene').disabled = !!result; $('skipscene').hidden = !!game.ch.arena;
  show('paused'); focus('resume');
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0;
  if (prefs.live) link.attach(game);
  if (result) focus('rgo');
  else if (game.line) { game.talk.t = 0; voice(game, game.line); }
  else if (game.bark) { game.barkT = game.dur(game.bark) + 0.2; voice(game, game.bark); }
}
function voice(g, l) {
  if (!AUTO && l?.v) sound.speak(g.ch, l); else sound.hush();
  const nx = g.talk?.q[g.talk.i + 1];
  if (!AUTO && nx?.v && sound.voiced) sound.pack(g.ch).clip(sound.c, nx.v);
}

function finish(won) {
  const g = game, c = g.ch;
  result = { won, score: g.score }; endT = 0;
  if (c.arena) {
    const d = progress.data; result.best = g.score > d.pit; result.from = d.total;
    // a quarter of what is won in the Pit counts toward renown
    const next = { ...d, pit: Math.max(d.pit, g.score), total: Math.min(10_000_000, d.total + Math.round(g.score / 4)) };
    result.to = next.total;
    if (!AUTO) progress.finish(prefs.difficulty !== 'story' && g.score > 0 ? g.score : null, next);
  } else if (won) {
    const d = progress.data; result.best = g.score > d.best && d.best > 0; result.from = d.total;
    const next = record(d, c.i, g.score, earned(g.stats)); result.to = next.total;
    if (!AUTO) { progress.finish(prefs.difficulty !== 'story' && g.score > 0 ? g.score : null, next); store.set(MARK, null); }
    link.cleared();
    hud.banner('Chapter complete', c.title, '', 2);
  }
  syncInput();
}
function showResult() {
  const g = game, c = g.ch, r = result, nx = CHAPTERS[c.i + 1];
  const pit = !!c.arena;
  $('result').classList.toggle('lost', !r.won && !pit);
  $('result').dataset.won = r.won ? '1' : '0'; $('result').dataset.score = r.score;
  $('rkicker').textContent = pit ? (r.best && r.score ? 'A new best in the Pit' : g.failed) : r.won ? (r.best ? 'A new best' : `Chapter ${c.n} complete`) : 'Not this way';
  $('rtitle').textContent = pit ? `Fell on wave ${g.pit.n}` : r.won ? c.title : g.failed;
  const grown = r.to !== undefined, d = progress.data, free = grown ? points(d.total, d.tal) : 0;
  $('rrank').hidden = !grown; $('rsheet').hidden = !free;
  if (grown) {
    const a = rankOf(r.from), b = rankOf(r.to);
    $('rrank').classList.toggle('up', b > a);
    $('rranktext').textContent = b > a ? `Rank ${b} · ${titleOf(b)}` : b >= MAX_RANK ? `Rank ${b}` : `Rank ${b} · ${fmt(rankAt(b + 1) - r.to)} renown to rank ${b + 1}`;
    $('rrankbar').style.setProperty('--v', rankFrac(r.to));
    if (b > a) sound.play('right');
  }
  $('rsheet').textContent = `Learn ${free} talent${free > 1 ? 's' : ''}`;
  const st = g.stats, rows = [['Waves survived', g.pit?.cleared], ['Foes overcome', st.kills], ['Perfect moments', st.perfect], ['Arguments won', st.right], ['Memories found', st.lore], ...VIRTUES.map(v => [VIRTUE_INFO[v].name, st[v] ? '+' + st[v] : 0])].filter(x => x[1]);
  $('rstats').replaceChildren(...rows.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]));
  $('rnotes').replaceChildren(...(r.won ? c.lore.map(l => entry(c, l)) : []));
  $('rnext').textContent = pit ? `Best ${fmt(Math.max(d.pit, r.score))}` : r.won ? (nx ? `Next: ${nx.title}` : 'The memoir closes here.') : g.fails > 0 ? 'The way grows a little easier each time you try.' : 'Try again, or pass this by.';
  $('rgo').textContent = r.won ? 'Continue' : 'Try again';
  $('ralt').hidden = r.won || pit; $('rquit').textContent = pit ? 'Main menu' : 'Chapters';
  $('rscore').textContent = '0'; r.t = 0;
  hud.vis('result', true); hud.cls('hud', 'over', true); hud.clear();
  syncInput(); focus('rgo');
}
function onward(skip) {
  if (!result || !game) return;
  const i = game.ch.i;
  if (game.ch.arena) { launch(ARENA_I); return; }
  if (!result.won) { result = null; hud.vis('result', false); hud.cls('hud', 'over', false); view.fade = 1; view.snap = true; if (skip) game.skipStep(); else game.retry(); syncInput(); return; }
  sound.hush();
  if (i + 1 < CHAPTERS.length) launch(i + 1); else ending();
}
function ending() {
  drop(); progress.menu();
  const d = progress.data;
  const last = CHAPTERS.at(-1), l = last.end[leading(d) || 'none'];
  $('etext').textContent = l.t;
  $('estats').replaceChildren(...[['Chapters completed', `${countDone(d)} / ${CHAPTERS.length}`], ['Rank', `${rankOf(d.total)} · ${titleOf(rankOf(d.total))}`], ['Renown', fmt(d.total)], ['Best chapter', fmt(d.best)], ['Memories found', fmt(d.lore)], ...VIRTUES.map(v => [VIRTUE_INFO[v].name, d[v]])].flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]));
  show('ending'); sound.score('theme'); focus('ehome'); startDemo();
  if (!AUTO) sound.speak(last, l);
}

// ---------------------------------------------------------------- multiplayer
function rally() {
  if (!game || screen !== 'play') return;
  if (link.world?.omen.live && !link.world.omen.by.includes(link.seat) && link.n.o !== link.world.omen.n) { if (link.answer()) { hud.feed('You hold fast'); sound.play('rally'); } return; }
  if (!link.live || !link.peers.size) return;
  if (rallyCd > 0) { sound.play('deny'); return; }
  if (link.rally()) { rallyCd = T.rallyCooldownS; hud.feed('You rally the company'); sound.play('rally'); }
}
function netLabel(force) {
  if (!game) return;
  const s = link.status, n = link.peers.size;
  hud.text('net', !prefs.live ? 'Solo' : s === 'live' ? `Live · ${n + 1}` : s === 'off' ? 'Offline' : s === 'retrying' ? 'Reconnecting' : 'Connecting');
  hud.cls('net', 'live', s === 'live');
  hud.data('peers', n);
  const w = link.world, on = s === 'live' && n > 0 && !!w;
  hud.vis('party', on); const here = on ? link.here : []; view.peers = here;
  if (!on) return;
  hud.bar('faithbar', w.faith / NET.goal);
  const key = [...link.peers.values()].map(p => `${p.id}:${p.scene}:${p.place}:${Math.round(p.g * 10)}`).join() + game.L.id;
  if (force || key !== netLabel.key) {
    netLabel.key = key;
    $('roster').replaceChildren(...[...link.peers.values()].map(p => { const h = here.includes(p), li = el('li', h ? 'here' : ''); li.append(el('span', '', p.name), el('span', '', h ? (p.scene === ARENA_I ? `wave ${Math.round(p.g * 100)}` : `here · ${Math.round(p.g * 100)}%`) : p.scene === ARENA_I ? 'The Pit' : `Ch. ${p.scene + 1}`)); return li; }));
  }
  const omen = w.omen.live, answered = omen && (w.omen.by.includes(link.seat) || link.n.o === w.omen.n);
  hud.vis('rally', true); hud.cls('rally', 'omen', omen && !answered);
  const k = input.device === 'keys' ? ` (${keyName(prefs.keys.rally[0])})` : '';
  hud.text('rally', omen ? (answered ? `Holding ${w.omen.by.length}/${w.omen.need}` : `Hold fast${k}`) : rallyCd > 0 ? `Rally in ${Math.ceil(rallyCd)}` : `Rally${k}`);
  $('rally').disabled = omen ? answered : rallyCd > 0;
}
const net = {
  status: s => {
    netLabel(true);
    // arriving in the Pit, fall in beside whoever is already fighting
    if (s === 'live' && game?.pit && game.pit.n === 1 && !game.killed && game.actT < 8) {
      const w = Math.max(0, ...[...link.peers.values()].filter(p => p.scene === ARENA_I).map(p => Math.round(p.g * 100)));
      if (w > 1 && !game.spawned) { game.pit.n = w - 1; game.nextWave(); hud.feed(`You join the fight on wave ${w}`); }
    }
  },
  join: p => hud.feed(`${p.name} joins the company`),
  part: p => hud.feed(`${p.name} has left the company`),
  move: p => { if (game && link.here.includes(p)) hud.feed(`${p.name} is here with you`); },
  rally: p => { if (!game) return; game.rally(); hud.feed(`${p?.name || 'A comrade'} rallies you`); },
  grace: () => { if (!game) return; game.grace(); hud.banner('Resolve', 'The company stands', 'Everyone is restored', 2.5); },
  omen: o => { hud.banner('A vision', 'The Quiet stirs', `${o.need} must hold fast`, 2.5); sound.play('dread', 0.5); },
  omenEnd: held => { if (!game) return; if (held) { game.rally(); game.add(150, 'Vision endured'); } else { hud.feed('The vision passes over you'); view.shake(0.3); view.flash(0.25, 0x6080ff); } },
  event: (k, p) => {
    if (!game || !link.here.includes(p)) return;
    game.aid({ x: p.x, y: game.L.ground(p.x, p.z), z: p.z }, k === EV.kill ? 25 : 8);
    if (k === EV.kill && game.pit && p.scene === ARENA_I && !game.failed) { const q = game.p; q.hp = Math.min(q.maxHp, q.hp + 4); game.gain(6); }
  },
};

function onEvents(g, evs) {
  let line = null, hush = false;
  for (const e of evs) {
    view.handle(g, e); hud.handle(g, e);
    switch (e.type) {
      case 'line': if (!e.again) line = e.l; break;
      case 'talkEnd': hush = true; line = null; break;
      case 'bark': if (e.l) line = e.l; else if (!line && !e.kept) hush = true; break;
      case 'step': save(g, false); music(g); break;
      case 'go': {
        const kind = FIGHTS.has(e.k) && e.k !== 'duel' && e.k !== 'defend' && e.k !== 'boss' ? 'fight' : MEET.has(e.k) ? 'talk' : e.k;
        hud.hint(AUTO ? '' : hintFor(g, input.device, prefs.keys), taught.has(kind) ? 4 : 10); taught.add(kind); music(g); break;
      }
      case 'cleared': link.deed(1); music(g); break;
      case 'kill': link.deed(2); link.emit(EV.kill); input.rumble(0.5, 80); break;
      case 'hit': if (!e.ally) { input.rumble(0.3, 40); if (e.how === 'heavy' || e.how === 'crush') link.emit(EV.blow); } break;
      case 'art': input.rumble(0.8, 200); link.deed(2); link.emit(EV.kill); break;
      case 'pit': if (e.n > 1) link.deed(3); break;
      case 'parry': input.rumble(0.6, 100); link.deed(1); break;
      case 'perfect': case 'right': case 'pickup': link.deed(1); break;
      case 'hurt': input.rumble(0.8, 140); break;
      case 'done': finish(true); break;
      case 'fail': finish(false); break;
      case 'travel':
        if (!AUTO && !g.ch.arena) { const s = g.L.spawn; progress.checkpoint(checkpoint(progress.data, g.ch.i, g.si, earned(g.stats), { score: g.score, stats: STATS.map(k => g.stats[k]), found: g.found, from: [s.x, s.z, s.yaw], visits: 0, n: 0, at: [s.x, s.z, s.yaw], ops: [] })); store.set(MARK, null); }
        travel(g); return;
    }
  }
  if (line) voice(g, line); else if (hush) sound.hush();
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
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.2);
  input.pollPad(dt);
  if (demo && (screen === 'title' || screen === 'ending' || screen === 'select')) {
    demo.step(dt); demo.events.length = 0;
    view.fade = Math.max(0, view.fade - dt * 0.8); view.render(demo, dt); adapt(raw);
    return;
  }
  if (screen !== 'play' || !game) return;
  const g = game, h = 1 / T.stepHz;
  const [lx, ly] = input.takeLook(dt); if (!g.talk && !g.board) view.look(lx, ly);
  if (input.zoom) { view.zoom = clamp(view.zoom + input.zoom, 0.6, 1.6); input.zoom = 0; }
  // never cut a spoken line short
  g.hold = sound.speaking && sound.c?.state === 'running' && (g.talk ? g.talk.t < g.talk.len + 4 : !!g.bark);
  const speed = QUICK ? 4 : 1;
  acc += (QUICK ? Math.min(raw, 0.25) : dt) * speed;
  let n = 0; const maxN = T.maxCatchUpSteps * speed * (QUICK ? 3 : 1);
  while (acc >= h - 1e-6 && n++ < maxN && g.phase !== 'load') {
    const inp = bot ? bot.think(h) : g.talk || result ? NO_INPUT : input.read(view.yaw);
    if (bot && g.p.speed > 1) view.autoYaw = g.p.yaw;
    g.step(h, inp); acc -= h;
    if (QUICK && g.fighting) for (const f of g.foes) if (f.hp > 15) f.hp = 15;
    if (g.events.length && g.events.some(e => e.type === 'line')) break;
  }
  if (n >= maxN) acc = 0;
  rallyCd = Math.max(0, rallyCd - dt);
  link.update(dt); netT -= dt; if (netT <= 0) { netT = 0.25; netLabel(); }
  const evs = g.events.splice(0);
  onEvents(g, evs); sound.update(g, evs, dt);
  if (screen !== 'play') return;
  if ((markT -= dt) <= 0) { markT = 0.5; save(g, false); }
  syncInput();
  if (result) {
    endT += dt;
    if (endT > (QUICK ? 0.3 : result.won ? 2 : T.retryS + 0.4) && $('result').hidden) showResult();
    if (!$('result').hidden) { result.t += dt; const k = Math.min(1, result.t / 1); $('rscore').textContent = fmt(result.score * (1 - (1 - k) ** 3)); }
  }
  view.level = sound.meter();
  view.fade = Math.max(0, view.fade - dt * 1.8);
  view.render(g, dt);
  hud.update(g, dt, input.device);
  adapt(raw);
}

// ---------------------------------------------------------------- journal
function entry(c, l) {
  const e = el('div', 'entry'); e.append(el('b', '', l.h), el('p', '', l.t));
  if (c.vo?.[l.v]) { const b = el('button', '', '▶'); b.setAttribute('aria-label', `Listen: ${l.h}`); b.onclick = ev => { ev.stopPropagation(); sound.speak(c, l); }; e.append(b); }
  return e;
}
function openJournal() {
  const sel = $('jchap');
  if (!sel.children.length) CHAPTERS.forEach(c => { const o = el('option', '', `${c.n}. ${c.title}`); o.value = c.i; sel.append(o); });
  sel.value = game && !game.ch.arena ? game.ch.i : screen === 'select' ? ACTS[pick].from : resumeAt(progress.data);
  fillJournal(); $('dlg-journal').showModal();
}
function fillJournal() {
  const c = CHAPTERS[+$('jchap').value], body = $('jbody'); body.textContent = ''; body.scrollTop = 0;
  body.append(el('h3', '', c.title), el('p', '', c.sum));
  body.append(el('h3', '', 'The way through'));
  c.steps.forEach((s, i) => { const e = el('div', 'entry'); e.append(el('b', '', s.o), el('p', 'note', `${s.at} · ${VERB_NAMES[s.k]}${game?.ch === c && game.si === i ? ' · you are here' : ''}`)); body.append(e); });
  if (c.lore.length) body.append(el('h3', '', 'Memories'), ...c.lore.map(l => entry(c, l)));
  if (game?.ch === c && game.log.length) {
    body.append(el('h3', '', 'Lately spoken'));
    for (const l of game.log.slice(-25)) { const e = entry(c, { ...l, h: l.w === 'narr' ? 'Memoir' : nameOf(l.w) }); if (l.w === 'narr') e.querySelector('p').style.fontStyle = 'italic'; body.append(e); }
  }
}

// ---------------------------------------------------------------- character
function sheetDot() { const n = points(progress.data.total, progress.data.tal); $('sheetdot').hidden = !n; $('sheetdot').textContent = n; }
function fillSheet() {
  const d = progress.data, v = game ? Object.fromEntries(VIRTUES.map(k => [k, game.points(k)])) : d;
  drawSheet($('sheetbody'), d, v, (patch, sfx) => {
    progress.checkpoint({ ...progress.data, ...patch }); sound.play(sfx, 1, sfx === 'virtue' ? 5 : 1);
    if (game) { const b = buildOf(progress.data); game.setBuild(b.talents, b.rank, b.art); }
    sheetDot(); fillSheet(); refresh(); $('sheetsub2').textContent = rankLine(progress.data);
    if (result && !points(progress.data.total, progress.data.tal)) $('rsheet').hidden = true;
  });
}
function openSheet() {
  sheetFrom = screen === 'play';
  if (sheetFrom && !result) pause(); else if (sheetFrom) { input.enabled = false; input.clear(); }
  fillSheet(); $('sheetbody').scrollTop = 0; $('dlg-sheet').showModal();
}

// ---------------------------------------------------------------- settings and help
function applyPrefs() {
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion });
  FEEL.slowMo = prefs.motion > 0.2;
  document.documentElement.style.setProperty('--ts', prefs.text);
  sound.apply();
  $('auto').setAttribute('aria-pressed', String(prefs.auto));
  if (game) { game.auto = prefs.auto; if (game.talk) hud.line(game); }
  const q = wantQuality() || view.R.auto;
  if (q !== view.R.level) { view.setQuality(q); $('scene').dataset.quality = q; }
}
const wantQuality = () => (LEVELS.includes(params.get('q')) && params.get('q') !== 'auto' ? params.get('q') : prefs.quality === 'auto' ? undefined : prefs.quality);
function buildOpts() {
  const o = $('opts'); o.textContent = '';
  const row = (label, c) => { const r = el('label', 'opt'); r.append(el('span', '', label), c); o.append(r); return c; };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const range = (k, label, min = 0, max = 1, step = 0.05) => { const i = row(label, el('input')); Object.assign(i, { type: 'range', min, max, step, value: prefs[k], id: 'o-' + k }); i.oninput = () => set(k, +i.value); };
  const toggle = (k, label) => { const b = row(label, el('button', '', prefs[k] ? 'On' : 'Off')); b.id = 'o-' + k; b.setAttribute('aria-pressed', String(prefs[k])); b.onclick = () => { set(k, !prefs[k]); b.textContent = prefs[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', String(prefs[k])); }; };
  const choice = (k, label, list) => { const s = row(label, el('select')); s.id = 'o-' + k; for (const [v, t] of list) { const op = el('option', '', t); op.value = v; s.append(op); } s.value = prefs[k]; s.onchange = () => set(k, s.value); };
  o.append(el('h3', '', 'Voices and sound'));
  range('voice', 'Voices'); range('music', 'Music'); range('sfx', 'Effects'); toggle('muted', 'Mute');
  toggle('subs', 'Subtitles'); toggle('auto', 'Advance dialogue automatically');
  o.append(el('h3', '', 'Play'));
  choice('difficulty', 'Difficulty (from the next chapter)', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]));
  toggle('hints', 'Show hints'); range('text', 'Text size', 0.85, 1.3);
  choice('quality', 'Graphics quality', LEVELS.map(l => [l, l === 'auto' ? `Automatic (${view.R.auto})` : l[0].toUpperCase() + l.slice(1)]));
  o.append(el('h3', '', 'Comfort'));
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion'); toggle('rumble', 'Vibration');
  range('sens', 'Look sensitivity', 0.3, 2.5, 0.1); toggle('invert', 'Invert look');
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
  const rows = [['', 'Keyboard and mouse', 'Touch', 'Gamepad'], ['Move', ['up', 'left', 'down', 'right'].map(a => keyName(prefs.keys[a][0])).join(' '), 'Left thumb', 'Left stick'], ['Look', `Drag, ${k('lookL')} ${k('lookR')}`, 'Drag right side', 'Right stick'],
    ['Interact', k('use'), 'Tap prompt', 'A / B'], ['Strike', `${k('act')} / click`, 'Strike', 'X / RT'], ['Heavy blow', `Hold ${keyName(prefs.keys.act[0])} / click`, 'Hold Strike', 'Hold X'], ['Parry', `${k('alt')} / right-click`, 'Parry', 'RB'], ['Dodge', k('dodge'), 'Dodge', 'A'], ['Stunner', k('special'), 'Stun', 'Y'], ['Art', k('art'), 'Art', 'LB'],
    ['Sprint', k('sprint'), 'Push stick far', 'LT'], ['Rally', k('rally'), 'Rally', 'D-pad up'], ['Choose', '1–5', 'Tap', 'D-pad, A'], ['Skip dialogue', 'X', 'Skip', 'Y'], ['Journal', k('journal'), 'Book icon', 'Back'], ['Character', k('sheet'), 'Figure icon', 'D-pad down'], ['Pause', k('pause'), 'Pause icon', 'Start']];
  $('helptable').replaceChildren(...rows.map((r, i) => { const tr = el('tr'); tr.append(...r.map(c => el(i ? 'td' : 'th', '', c))); return tr; }));
}

// ---------------------------------------------------------------- wiring
function next() { if (game?.talk && screen === 'play' && game.talk.t > 0.15) game.advance(); }
function menu(a, i) {
  const dlg = document.querySelector('dialog[open]');
  if (dlg) {
    if (a !== 'pad') return;
    if (i === 1 || i === 8 || i === 9) { dlg.close(); return; }
    const bs = [...dlg.querySelectorAll('button')].filter(b => !b.disabled && b.getClientRects().length), at = bs.indexOf(document.activeElement);
    if (i === 12 || i === 14) bs[(at - 1 + bs.length) % bs.length]?.focus(); else if (i === 13 || i === 15) bs[(at + 1) % bs.length]?.focus(); else if (i === 0) bs[at]?.click();
    return;
  }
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
  else if (a === 'sheet') openSheet();
  else if (a === 'insight') game?.insight();
  else if (a === 'rally') rally();
  else if (a === 'next') {
    if (input.mode === 'menu') { if (!$('result').hidden) (document.activeElement?.closest?.('#result') ? document.activeElement : $('rgo')).click(); return; }
    if (game?.line?.menu) { if (i === 0) { const f = document.activeElement?.dataset?.pick !== undefined ? document.activeElement : $('choices').querySelector('button:not(:disabled)'); if (f === document.activeElement) f.click(); else f?.focus(); } return; }
    next();
  } else if (a === 'skip') game?.skipTalk();
  else if (a === 'pick') { if (game?.board) { if (game.board.kind === 'deduce' || game.board.kind === 'glyph') game.press(i); } else game?.choose(i); }
}

function bindUi() {
  const on = (id, f) => { $(id).onclick = e => { sound.play('click'); f(e); }; };
  on('play', resumeLife); on('arena', () => launch(ARENA_I));
  for (const id of ['sheet', 'sheet2', 'sheetbtn', 'rsheet']) on(id, openSheet);
  $('dlg-sheet').addEventListener('close', () => { if (!sheetFrom) return; sheetFrom = false; if (screen === 'paused') resume(); else if (screen === 'play') { input.enabled = true; focus('rgo'); } });
  on('chapters', () => openSelect());
  on('back', toTitle);
  on('m-live', () => { prefs.live = true; savePrefs(); refresh(); });
  on('m-solo', () => { prefs.live = false; savePrefs(); refresh(); });
  for (const s of ['', '2']) { on('settings' + s, () => { buildOpts(); $('dlg-settings').showModal(); }); on('help' + s, () => { buildHelp(); $('dlg-help').showModal(); }); on('journal' + s, openJournal); }
  on('journalbtn', () => menu('journal')); on('ejournal', openJournal); on('ehome', toTitle);
  $('jchap').onchange = () => { sound.hush(); fillJournal(); };
  for (const d of document.querySelectorAll('dialog')) { d.querySelector('[data-close]').onclick = () => d.close(); d.addEventListener('close', () => { input.capture = null; if (d.id === 'dlg-journal') sound.hush(); }); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  on('pause', pause); on('resume', resume); on('restart', () => launch(game.ch.i));
  on('skipscene', () => { resume(); sound.hush(); game.skipStep(); });
  on('quit', toTitle); on('tochapters', () => openSelect(game.ch.arena ? undefined : actOf(game.ch.i)));
  on('rgo', () => onward(false)); on('ralt', () => onward(true)); on('rquit', () => (game.ch.arena ? toTitle() : openSelect(actOf(game.ch.i))));
  $('rally').onclick = () => { rally(); $('rally').blur(); netLabel(); };
  $('next').onclick = e => { e.stopPropagation(); next(); };
  $('skiptalk').onclick = e => { e.stopPropagation(); game?.skipTalk(); };
  $('auto').onclick = e => { e.stopPropagation(); prefs.auto = !prefs.auto; savePrefs(); applyPrefs(); $('auto').blur(); };
  $('talk').onclick = e => { if (!e.target.closest('button')) next(); };
  $('prompt').onclick = () => { if (game?.near && screen === 'play') game.visit(game.near); };
  hud.onPick = i => { if (screen === 'play') game?.choose(i); };
  hud.board.onPress = (i, d) => { if (screen === 'play') game?.press(i, d); };
  $('insight').onclick = e => { e.stopPropagation(); $('insight').blur(); game?.insight(); };
  const fp = $('focuspad');
  fp.addEventListener('pointerdown', e => {
    e.preventDefault(); if (e.pointerType === 'touch') input.setDevice('touch');
    input.press('act');
    if (game?.kind === 'steady') { try { fp.setPointerCapture(e.pointerId); } catch { /* synthetic */ } } else input.held.delete('act');
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) fp.addEventListener(t, () => input.held.delete('act'));
  fp.addEventListener('click', e => { if (e.detail === 0) { input.press('act'); input.held.delete('act'); } });
  input.onMenu = menu; input.onDevice = () => syncInput();
  const suspend = () => { input.clear(); if (!AUTO) pause(); else link.leave(); };
  addEventListener('pagehide', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else { last = performance.now(); if (AUTO && game && prefs.live && screen === 'play') link.attach(game); } });
}
function resize() { view.resize(innerWidth, innerHeight, devicePixelRatio || 1); hud.resize(innerWidth, innerHeight); }

async function boot() {
  $('loadbar').style.setProperty('--v', 0.4);
  try {
    const V = await import('./view.js');
    try { view = new V.View($('scene'), wantQuality() || (TRAILER ? 'high' : undefined)); }
    catch (e) { console.warn(e); return fail('Howling Dark needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  $('scene').dataset.quality = view.R.level;
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics context was lost. Reload to continue; your progress is saved.'); });
  hud = new Hud(view, prefs); input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  sound = new Sound(prefs); link = new Link(net);
  view.onCue = c => { if (screen === 'play') sound.cue(c); };
  applyPrefs(); resize(); addEventListener('resize', resize);
  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer';
    await installTrailer({ view, hud });
    return;
  }
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('howling-dark', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  const direct = +params.get('ch');
  if (direct >= 1 && direct <= CHAPTERS.length) launch(direct - 1, +params.get('step') || 0); else if (params.has('arena')) launch(ARENA_I); else { toTitle(); loading(false); }
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Best chapter score' }, describe, apply: refresh, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true, subtree: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.HD = { get game() { return game; }, get demo() { return demo; }, get screen() { return screen; }, get progress() { return progress.data; }, view, hud, input, link, prefs, sound, launch, T, FEEL, CHAPTERS, Bot };
}
boot();
