// Flow: title, chapters, scenes, dialogue, play, results.
import { CHAPTERS, PARTS } from './story.js';
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { CAST, SETS, isHuman, povOf } from './world.js';
import { createSim, bot, botAct } from './bot.js';
import { share, lureOffset } from './sim.js';
import { View } from './view.js';
import { QUALITY, autoQuality, guard, lighter } from './gfx.js';
import { Input, KEYS, LABELS } from './input.js';
import { Sound, cueFor } from './audio.js';
import { Voice, spoken } from './voice.js';
import { Link, MODE, W, freshWeave, credit, tickWeave, answer, blankSave, validSave, bestOf, withBest, seenOf, withSeen, totals } from './net.js';
import { Bookmarks, unwind, begun } from './bookmark.js';
import { $, el, fmt, Board } from './ui.js';
import { clamp, rng } from './util.js';

const params = new URLSearchParams(location.search);
const QUICK = params.has('quick'), TRAILER = params.has('trailer'), DEBUG = params.has('debug') || QUICK;
const body = document.body;

// ---------- preferences
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEFAULTS = { quality: 'auto', diff: 'normal', voice: 0.9, subs: true, flow: true, music: 0.6, sfx: 0.8, muted: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0 : 1, ui: 1, sens: 1, invert: false, toggle: false, assist: true, text: 1, vibrate: true, keys: {} };
const prefs = { ...DEFAULTS };
try { if (!TRAILER) Object.assign(prefs, JSON.parse(localStorage.getItem('children-of-time.prefs-v1') ?? '{}')); } catch { /* defaults */ }
if (!DIFFICULTY[prefs.diff]) prefs.diff = 'normal';
const savePrefs = () => { try { localStorage.setItem('children-of-time.prefs-v1', JSON.stringify(prefs)); } catch { /* private mode */ } };

// ---------- state
const store = { getItem: k => { try { return localStorage.getItem(k); } catch { return null; } }, setItem: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const marks = new Bookmarks(CHAPTERS, TRAILER ? { getItem: () => null, setItem() {} } : store);
const OWN = 'children-of-time.save-v1';
let view, input, sound, voice, board, link, progress = { data: blankSave(), checkpoint(d) { this.data = d; store.setItem(OWN, JSON.stringify(d)); }, start() {}, finish(s, d) { if (d) this.checkpoint(d); }, hold() {}, menu() {} };
const G = { screen: 'loading', phase: '', ci: 0, bi: 0, sim: null, online: false, score: 0, stats: {}, deaths: 0, talk: null, mask: 0, gen: 0, acc: 0, shown: 0, barks: [], barkT: 0, barkV: null, cardV: null, weave: freshWeave(), clock: 0, deeds: 0, runs: 0, skipped: false, cardT: 0, lastEmit: 0, stage: 'open', lead: [], found: [], kept: null, saveT: 0, won: false };
const ch = () => CHAPTERS[G.ci], beat = () => ch().beats[G.bi];
const side = c => (c.pov === 'kern' ? 'k' : isHuman(c.pov) ? 'h' : 's');
const SIDE = { s: 'Kern\'s World · The spiders', h: 'The ark ship Gilgamesh', k: 'The Sentry Pod · Avrana Kern' };

function setScreen(s) {
  G.screen = s; body.dataset.screen = s; if (voice) $('hud').dataset.voice = voice.status;
  $('title').hidden = s !== 'title'; $('pausemenu').hidden = s !== 'paused'; $('result').hidden = s !== 'result';
  $('hud').hidden = s === 'title' || s === 'loading';
  syncLayers();
}
function setPhase(p) { G.phase = p; body.dataset.phase = p; syncLayers(); }
function syncLayers() {
  const live = G.screen === 'play', S = G.sim;
  $('talk').hidden = !(live && G.phase === 'talk'); $('card').hidden = !(live && G.phase === 'card');
  const acting = live && G.phase === 'play' && S && S.kind !== 'puzzle';
  $('puzzle').hidden = !(live && G.phase === 'play' && S?.kind === 'puzzle');
  $('touch').hidden = !(acting && input?.usingTouch);
  body.classList.toggle('touch', !!input?.usingTouch);
  if (input && input.enabled !== !!acting) input.enable(!!acting);
}
const loading = (on, text) => { body.dataset.loading = on ? '1' : '0'; if (text) $('loadtext').textContent = text; $('fade').classList.toggle('on', on); };

// ---------- persistence
function save(d) { if (validSave(d)) progress.checkpoint(d); }
const describe = d => { const t = totals(d); return `${t.n}/${CHAPTERS.length} chapters · ${fmt(t.sum)} points · at ${CHAPTERS[Math.min(d.at, CHAPTERS.length - 1)].id}`; };
// The exact place inside the current scene, kept on this device.
function bookmark() {
  if (TRAILER || !G.stage || G.phase === 'load' || G.phase === '' || G.phase === 'card') return;
  const S = G.sim, t = G.talk, c = ch();
  let stage = G.stage, line = 0, picks = [], found = [];
  if (stage === 'play') {
    if (S?.state === 'won') {
      stage = 'close'; G.kept = S.keep(); G.won = true;
      G.lead = [...(t ? [t.line, ...t.q] : []), ...G.barks].filter(l => Array.isArray(l) && !l[1].startsWith('◆')).map(l => [l[0], l[1]]);
    }
    else if (S?.state === 'play') { G.kept = S.keep(); if (t) { found = G.found; line = t.i - 1; } }
  }
  if (stage !== 'play' && t) { line = t.i - 1; picks = t.picks; }
  marks.put({ ch: c.id, beat: G.bi, stage, line, picks, found, lead: stage === 'close' ? G.lead : [], won: stage === 'close' && G.won, sim: stage === 'open' ? null : G.kept,
    score: Math.min(99999, Math.round(G.score)), stats: G.stats, mask: G.mask, deaths: Math.min(20, G.deaths), skipped: G.skipped });
  G.saveT = T.autosaveS;
}
const place = () => { const d = progress.data, ci = Math.min(d.at, CHAPTERS.length - 1); return { ci, bi: Math.min(d.beat, CHAPTERS[ci].beats.length - 1), m: marks.get(ci, d.beat) }; };
function refreshRecord(_, reset) {
  if (reset) marks.clear();
  const d = progress.data, t = totals(d), { ci, bi, m } = place(), going = t.n > 0 || d.at > 0 || d.beat > 0 || begun(m), c = CHAPTERS[ci];
  $('play').textContent = going ? `Continue · ${c.id}` : 'Begin';
  $('solo').textContent = going ? 'Continue offline' : 'Play offline';
  $('place').hidden = !going; $('place').textContent = going ? `${c.title} · ${c.beats[bi].title} · scene ${bi + 1} of ${c.beats.length}` : '';
  $('record').textContent = going ? describe(d) : `${CHAPTERS.length} chapters across eight parts`;
}

// ---------- title
async function toTitle() {
  if (G.screen === 'paused' || G.screen === 'play') { bookmark(); if (G.deeds) { save({ ...progress.data, deeds: Math.min(1e8, progress.data.deeds + G.deeds) }); G.deeds = 0; } }
  G.gen++; link.leave(); voice.close(); G.sim = null; G.talk = null; board.close(); clearTags(); setPhase('');
  progress.menu(); refreshRecord(); setScreen('title'); sound.music('theme'); sound.ambience('none');
  const c = CHAPTERS[0];
  loading(true, 'Raising Kern\'s World…');
  try { if (await view.show({ ...c, beats: [{ mode: 'cine', set: 'orbit', p: { shot: 'title' }, say: [] }] }, 0, null)) view.override = titleCam; } catch (e) { console.warn(e); }
  loading(false);
}
function titleCam(v) { const w = v.cam.aspect > 1, x = Math.sin(v.t * 0.05) * 30; v.camPos.set(x, 40, w ? 260 : 420); v.camAt.set(w ? -90 : 0, w ? 0 : -130, 0); }

function begin(online, ci, bi = 0) {
  G.online = online; G.runs++; body.dataset.runs = G.runs; G.weave = freshWeave(); G.clock = 0;
  if (online) link.attach(); else link.leave();
  netLabel();
  if (ci === undefined) { const p = place(); startChapter(p.ci, p.bi, p.m); } else startChapter(ci, bi);
}
function startChapter(ci, bi = 0, m = null) {
  if (!begun(m)) m = null;
  G.ci = ci; G.score = m?.score ?? 0; G.stats = { ...(m?.stats ?? { kills: 0, motes: 0, perfect: 0, choices: 0 }) }; G.skipped = m ? m.skipped : bi > 0; G.shown = G.score;
  if (m) G.deaths = m.deaths;
  progress.start(MODE);
  body.dataset.side = side(ch());
  enter(Math.min(bi, ch().beats.length - 1), !m, m);
}

function musicFor(c, b) {
  if (b.mode === 'fight' || (b.mode === 'run' && (b.p.hazard || b.p.foes)) || (b.mode === 'fly' && (b.p.foes || b.p.goal === 'land')) || b.p.fx === 'alarm') return 'battle';
  if (c.part === 8 || c.id === '7.10' || (b.mode === 'fly' && !isHuman(povOf(c, b)))) return 'voyage';
  if (c.pov === 'kern') return b.mode === 'cine' ? 'theme' : 'ship';
  return isHuman(c.pov) ? 'ship' : 'forest';
}
function ambFor(b) { const e = SETS[b.set].env; return b.p.fx === 'fire' ? 'fire' : e === 'room' || e === 'corridor' ? 'ship' : ['space', 'hull', 'web', 'mind'].includes(e) ? 'space' : b.mode === 'fly' || e === 'edge' ? 'wind' : 'forest'; }

async function enter(bi, card = false, m = null) {
  const gen = ++G.gen; G.bi = bi; G.stage = 'open'; G.lead = []; G.found = []; G.kept = null; G.won = false; G.saveT = T.autosaveS; G.sim = null; G.talk = null; G.mask = 0; G.barks = []; G.barkT = 0; G.barkV = G.cardV = null; G.acc = 0; G.ended = false;
  voice.stop(); if (voice.on) voice.open(ch().id);
  $('bark').classList.remove('on'); $('bark').replaceChildren(); $('banner').classList.remove('on'); board.close(); clearTags();
  setScreen('play'); setPhase('load');
  const c = ch(), b = beat();
  save({ ...withSeen(progress.data, G.ci, bi), at: G.ci, beat: bi, deeds: Math.min(1e8, progress.data.deeds + G.deeds) }); G.deeds = 0;
  if (!m) marks.put({ ch: c.id, beat: bi, stage: 'open', score: Math.min(99999, Math.round(G.score)), stats: G.stats, deaths: Math.min(20, G.deaths), skipped: G.skipped });
  $('where').textContent = `${c.id} · ${c.title}`; $('scene-title').textContent = b.title;
  Object.assign($('hud').dataset, { ch: G.ci, beat: bi, mode: b.mode });
  hud(true);
  sound.music(musicFor(c, b)); sound.ambience(ambFor(b));
  loading(true, SETS[b.set].name);
  const make = () => createSim(c, bi, { diff: prefs.diff, deaths: G.deaths, boon: boonOn() });
  let S = make();
  if (S && m?.sim && m.stage !== 'open') {
    try { S.take(m.sim); if (S.state !== 'play' && m.stage === 'play') S = make(); } catch { S = make(); }
    if (m.stage === 'close') { S.state = 'won'; S.progress = 1; S.events.length = 0; for (const k of S.marks ?? []) k.done = true; S.ents = S.ents?.filter(e => e.kind !== 'foe'); }
  }
  view.override = null;
  try { if (!(await view.show(c, bi, S)) || gen !== G.gen) return; }
  catch (e) { console.error(e); if (gen !== G.gen) return; loading(false); fail(`This scene could not be loaded (${e.message}).`); return; }
  loading(false); G.sim = S; view.assistCam = prefs.assist;
  setupControls();
  if (card) {
    $('cardpart').textContent = `Part ${c.part} · ${PARTS[c.part - 1]} · ${c.id}`; $('cardtitle').textContent = c.title; $('cardblurb').textContent = c.blurb; $('cardside').textContent = SIDE[side(c)];
    G.cardT = QUICK ? 0.3 : T.cardS + 1.5; setPhase('card');
    if (!QUICK) { const [w, t] = spoken(c)[0]; G.cardV = voice.say(w, t); }
  } else if (m) pickUp(m); else open();
}
function pickUp(m) {
  const b = beat(), S = G.sim; G.mask = m.mask; G.kept = m.sim;
  if (m.stage === 'close') { G.lead = m.lead; G.won = m.won && !!S; if (!G.won) G.sim = null; close(m); }
  else if (m.stage === 'play' && S) {
    play(true);
    if (m.found.length) discover(m.found, m);
  } else open(m);
  if (!QUICK) feed('Resumed where you left off');
  hud(true);
}
function open(m) { const b = beat(); voice.stop(); G.cardV = null; G.stage = 'open'; talk(b.say, () => (G.sim ? play() : finishBeat()), { from: m }); }
function close(m) {
  G.stage = 'close'; G.barks = []; G.barkV = null; G.barkT = 0; clearTags();
  if (G.sim) G.kept = m?.sim ?? G.sim.keep();
  if (!m) bookmark();
  talk([...G.lead, ...(beat().after ?? [])], () => finishBeat(!G.won), { from: m });
}
function play(resumed) {
  const S = G.sim; G.stage = 'play'; setPhase('play'); view.endSay();
  if (S.kind === 'puzzle') { body.dataset.phase = 'puzzle'; board.open(S); }
  else if (resumed) banner('Welcome back');
  if (!resumed) bookmark();
  hud(true);
}
function fail(msg) {
  G.failed = 'load'; showResult({ eyebrow: 'Something went wrong', title: 'Scene unavailable', text: msg, go: 'Try again', alt: 'Skip scene' });
}

// ---------- dialogue
function talk(lines, done, { title, from } = {}) {
  if (!lines?.length) { done(); return; }
  const u = unwind(lines, from?.line ?? 0, from?.picks ?? []);
  if (!u.q.length) { done(); return; }
  G.talk = { ...u, done, title };
  setPhase('talk'); advance(true);
}
function advance(first) {
  const t = G.talk; if (!t) return;
  if (!first) {
    if (t.choice) return;
    if (t.shown < t.text.length && !t.v) { t.shown = t.text.length; drawLine(); return; }
    sound.play('page');
  }
  const l = t.q.shift();
  if (!l) { G.talk = null; voice.stop(); view.endSay(); t.done(); return; }
  t.i++; t.wait = 0; t.line = l; $('choices').replaceChildren();
  speak(t);
  if (Array.isArray(l)) {
    const [who, text] = l; t.choice = null; t.text = text;
    $('who').textContent = who || t.title || ''; $('who').className = /Eliza|Hub|Whisper|Habitat|Radio/.test(who) ? 'voice' : '';
    $('line').className = (!who ? 'narr' : who === 'Whisper' ? 'whisper' : '') + (text.length > 130 ? ' long' : '');
    t.shown = prefs.text && !QUICK ? 0 : text.length; $('next').hidden = false; $('skip').hidden = false;
  } else {
    t.choice = l; t.text = l.q; t.shown = l.q.length; $('who').textContent = CAST[povOf(ch(), beat())]?.name ?? ''; $('who').className = ''; $('line').className = 'narr';
    $('next').hidden = true; $('skip').hidden = true;
    l.o.forEach(([label], i) => $('choices').append(el('button', { on: e => { e.stopPropagation(); choose(i); }, style: `animation-delay:${i * 60}ms` }, el('kbd', {}, String(i + 1)), label)));
  }
  $('count').textContent = `${Math.min(t.i, t.n)} / ${t.n}`; $('talkbox').classList.toggle('asking', !!t.choice); $('line').scrollTop = 0;
  view.say(l, Array.isArray(l) ? voice.mood(l[0], l[1]) : ''); voice.warm(t.q[0]); drawLine();
  bookmark();
}
function speak(t) {
  const [who, text] = Array.isArray(t.line) ? t.line : ['', t.line.q];
  if (voice.on && !TRAILER && voice.id !== ch().id) voice.open(ch().id);
  t.v = voice.say(who, text); t.wait = 0; t.hushed = t.lost = false;
  $('replay').hidden = !t.v; $('flow').setAttribute('aria-pressed', String(!!prefs.flow));
}
// Subtitles may be hidden only while a voice is carrying the line.
const unheard = t => !t.v || t.v.failed;
function drawLine() {
  $('line').classList.toggle('unseen', !prefs.subs && !G.talk.choice && !unheard(G.talk));
  const t = G.talk, n = Math.floor(t.shown);
  if (n >= t.text.length) $('line').textContent = t.text; else $('line').replaceChildren(t.text.slice(0, n), el('span', { className: 'rest' }, t.text.slice(n)));
}
function choose(i) {
  const t = G.talk; if (!t?.choice) return; const o = t.choice.o[i]; if (!o) return;
  sound.play('ui'); G.score += T.scoreChoice; G.stats.choices++; deed(1);
  t.picks.push(i); t.q.unshift(...o[1]); t.n += o[1].length; t.i = Math.min(t.i, t.n); advance(true);
}
function skipTalk() {
  const t = G.talk; if (!t || t.choice) return;
  while (t.q.length && Array.isArray(t.q[0])) { t.q.shift(); t.i++; }
  advance(true);
}

// ---------- scene flow
function finishBeat(skipped) {
  const S = G.sim, b = beat();
  if (skipped) G.skipped = true;
  else if (S) { G.score += S.score; for (const k of ['kills', 'motes', 'perfect']) G.stats[k] += S.stats[k]; deed(4); link.emit(1, G.ci, G.bi); }
  else { G.score += T.scoreTalk; deed(2); }
  if (b.lore?.length && !skipped) feed(`Codex: ${b.lore.map(l => l[0]).join(', ')}`);
  G.deaths = 0; G.sim = null; board.close(); clearTags();
  if (G.bi + 1 < ch().beats.length) enter(G.bi + 1); else chapterDone();
}
function chapterDone() {
  const c = ch(), score = Math.min(99999, Math.round(G.score)), prev = bestOf(progress.data, G.ci), last = G.ci === CHAPTERS.length - 1;
  let d = withSeen(withBest(progress.data, G.ci, score), G.ci, c.beats.length); d = { ...d, at: last ? G.ci : G.ci + 1, beat: 0, deeds: Math.min(1e8, d.deeds + G.deeds) }; G.deeds = 0;
  G.stage = ''; marks.drop(G.ci);
  progress.finish(!G.skipped && prefs.diff !== 'story' && !QUICK ? score : null, d);
  link.leave();
  const nx = CHAPTERS[G.ci + 1]; G.failed = null; voice.ahead(nx?.id);
  sound.play('win');
  showResult({ eyebrow: last ? 'The voyage goes on' : `Chapter ${c.id} complete`, title: last ? 'To the stars, together' : c.title, won: true, score,
    text: last ? 'You have travelled the whole of Children of Time, from a burning barrel of monkeys to a ship crewed by two peoples.' : `Next · ${nx.id} ${nx.title}. ${nx.blurb}`,
    stats: [['Foes overcome', G.stats.kills], ['Threads gathered', G.stats.motes], ['Perfect moments', G.stats.perfect], ['Choices made', G.stats.choices], ['Best', fmt(Math.max(prev, bestOf(progress.data, G.ci)))]],
    go: last ? 'Chapters' : 'Next chapter' });
}
function showResult({ eyebrow, title, text, score, stats = [], go, alt, won }) {
  voice.stop();
  setPhase('end'); $('reyebrow').textContent = eyebrow; $('rtitle').textContent = title; $('rtext').textContent = text;
  $('rscore').hidden = score === undefined; $('rscore').textContent = '0'; G.tally = score ?? 0; G.tallyT = 0;
  $('rstats').replaceChildren(...stats.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, String(v))]));
  $('rgo').textContent = go; $('ralt').hidden = !alt; if (alt) $('ralt').textContent = alt;
  Object.assign($('result').dataset, { won: won ? '1' : '0', score: score ?? 0 });
  setScreen('result'); $('rgo').focus({ preventScroll: true });
}
function lost() {
  G.deaths++; G.failed = 'lost'; G.kept = null; G.mask = 0; bookmark();
  showResult({ eyebrow: beat().title, title: 'This thread is cut', text: `${G.sim.cause}. ${G.deaths > 1 ? 'The way will be a little gentler this time.' : 'Try again, or move on with the story.'}`, go: 'Try again', alt: 'Skip scene' });
}

function onEvents() {
  const S = G.sim; if (!S) return;
  const evs = S.events.splice(0); const found = []; let milestone = false;
  for (const e of evs) {
    view.handle(e); sound.play(cueFor(e), e.n ?? S.stats.perfect + (S.lure?.hits ?? 0) + (S.used?.size ?? 0));
    switch (e.type) {
      case 'task': {
        const t = beat().tasks[e.i]; G.mask |= 1 << e.i;
        if (!e.shared) deed(2);
        if (e.fly || e.shared) { if (voice.audible && voice.pack) t.say.forEach((l, i) => bark(i ? l : [l[0], l[1], t.t])); else { bark(['', `◆ ${t.t}`]); t.say.forEach(bark); } }
        else found.push(e.i);
        milestone = true; break;
      }
      case 'bark': bark(e.line); break;
      case 'score': if (e.x !== undefined && e.n >= 20) pop(e); break;
      case 'hit': if (e.mine && G.clock - G.lastEmit > 400) { G.lastEmit = G.clock; link.emit(0, G.ci, G.bi); } break;
      case 'kill': deed(1); buzz(20); milestone = true; break;
      case 'hurt': buzz(40); break;
      case 'perfect': deed(1); banner('Perfect dodge'); break;
      case 'gate': if (e.perfect) pop({ ...e, n: 'Perfect' }); milestone = true; break;
      case 'solved': case 'turn': case 'lured': case 'convert': milestone = true; break;
      case 'caught': banner('Discovered', 'Back to the last hiding place'); break;
      case 'rebuff': bark(['', 'Too close. A frontal assault is death. Go to the edge of the web.']); break;
      case 'hint': bark(['', `Look for the golden light: ${S.target?.label ?? ''}.`]); break;
      case 'bump': if (!G.taught) { G.taught = true; bark(['', input.usingTouch ? 'Tap Jump to clear the obstacle.' : `Press ${keyName('jump')} to jump.`]); } break;
      case 'lured': banner('It takes the bait', 'Circle behind and strike'); break;
      case 'setback': feed('A front was left unguarded. Pressure rises.'); break;
      case 'win': milestone = true; if (S.kind !== 'puzzle') banner(S.mode === 'explore' ? 'All discovered' : 'Complete', `+${fmt(S.score)}`); break;
    }
  }
  if (found.length) discover(found); else if (milestone) bookmark();
}
// One discovery lends its name to the box; several each get a heading line.
function discover(found, from) {
  const S = G.sim, ts = found.map(i => beat().tasks[i]);
  const q = ts.length === 1 ? ts[0].say : ts.flatMap(t => [['', `◆ ${t.t}`], ...t.say]);
  if (G.barkV) { if (!G.barkV.done) G.barks.unshift(G.barkL); G.barkV = null; G.barkT = 0; }
  G.found = found;
  talk(q, () => { G.found = []; setPhase('play'); if (S.kind === 'puzzle') body.dataset.phase = 'puzzle'; bookmark(); }, { title: ts.length === 1 ? ts[0].t : '', from });
}

// ---------- the weave
const weave = () => (link.live && link.weave ? link.weave : G.weave);
const boonOn = () => !!weave()?.until;
function deed(n) { G.deeds += n; if (link.live) link.deed(n); else { const was = G.weave.until; credit(G.weave, n, G.clock); if (!was && G.weave.until) onBoon(); } }
function onBoon() { sound.play('boon'); banner('Kinship', 'Strength and insight flow through the weave'); if (G.sim?.p) G.sim.p.hp = G.sim.p.max; }
function reply() {
  if (G.screen !== 'play') return;
  if (link.live) { if (link.weave?.open) { link.reply(); sound.play('ui'); } }
  else if (answer(G.weave, 1, G.clock)) answered(true);
}
function answered(mine, name) {
  if (mine) { G.score += 100; G.deeds++; feed('You answered the Messenger. +100'); sound.play('solved'); if (G.sim?.p) G.sim.p.hp = Math.min(G.sim.p.max, G.sim.p.hp + 25); }
  else feed(`${name ?? 'Another traveller'} answered the Messenger`);
}
const here = p => p && p.c === G.ci && p.b === G.bi;
function makeLink() {
  return new Link({
    status: netLabel, change: () => { G.peersDirty = true; },
    peer(p, o) {
      if (!CHAPTERS[p.c]?.beats[p.b]) { link.peers.delete(p.id); return; }
      if (!o) feed(`${p.name} joined the weave`);
      if (here(p) && G.sim?.mode === 'explore' && p.m) for (let i = 0; i < 8; i++) if (p.m & (1 << i) && share(G.sim, i)) feed(`${p.name} found: ${beat().tasks[i].t}`);
    },
    gone: p => feed(`${p.name} left the weave`),
    event(e, p) {
      if (!p || !G.sim || e.c !== G.ci || e.b !== G.bi) return;
      if (e.t === 0 && G.phase === 'play') { G.sim.assist(p.x, p.z); G.assists = (G.assists ?? 0) + 1; }
      if (e.t === 1) { feed(`${p.name} completed this scene`); if (G.sim.p && G.sim.state === 'play') G.sim.p.hp = Math.min(G.sim.p.max, G.sim.p.hp + 30); }
    },
    weave(w, prev) {
      if (!prev) return;
      if (w.until && !prev.until) onBoon();
      if (w.open && !prev.open) sound.play('signal');
      if (!w.open && prev.open && w.by) answered(w.by === link.seat, link.peers.get(w.by)?.name);
    },
  });
}
function sample() { const S = G.sim, p = S?.p; return { c: G.ci, b: G.bi, x: p?.x, y: p?.y, z: p?.z, yaw: p?.yaw ?? 0, active: !!p && (G.phase === 'play' || G.phase === 'talk') && S.state === 'play', g: S?.progress ?? 0, m: G.mask }; }
function netLabel() {
  const s = link.status, n = link.peers.size + 1;
  $('net').textContent = !G.online ? 'Solo' : s === 'live' ? (n > 1 ? `Live · ${n} travellers` : 'Live · awaiting kin') : s === 'connecting' ? 'Connecting…' : s === 'retrying' ? 'Reconnecting…' : 'Offline';
}
function joinPeer(p) { if (!p) return; G.deaths = 0; startChapter(p.c, p.b); }

// ---------- HUD
function banner(t, sub) { const b = $('banner'); b.replaceChildren(t, sub ? el('small', {}, sub) : ''); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); }
function feed(t) { const f = $('feed'); f.append(el('div', {}, t)); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => f.firstChild?.remove(), 5000); }
function bark(l) { if (Array.isArray(l)) G.barks.push(l); }
function buzz(ms) { if (prefs.vibrate && input.usingTouch) navigator.vibrate?.(ms); }
function pop(e) {
  if (TRAILER && !G.capHud) return; const t = $('tally'); while (t.childElementCount > 3) t.children[2].remove();
  const d = el('div', { className: 'pop' }, typeof e.n === 'number' ? `+${e.n}` : e.n); t.append(d); setTimeout(() => d.remove(), 1000);
}
const keyName = a => (prefs.keys[a] ?? KEYS[a]).replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift').replace('ControlLeft', 'Ctrl').replace('Left', ' L').replace('Right', ' R');
function verbs(S) {
  if (!S || S.kind === 'puzzle') return {};
  if (S.kind === 'fly') return { act: S.boss ? 'Fire' : S.C.act, dash: 'Roll' };
  if (S.mode === 'fight') return { act: S.weapon.name, alt: S.weapon.alt, jump: 'Jump', dash: 'Dodge' };
  if (S.mode === 'run') return { jump: 'Jump', dash: 'Dash' };
  if (S.stealth) return { act: 'Bluff', sneak: 'Sneak', jump: 'Jump', dash: 'Dash' };
  if (S.lure) return { act: 'Pluck', jump: 'Jump', dash: 'Dash' };
  return { act: 'Inspect', jump: 'Jump', dash: 'Dash' };
}
function setupControls() {
  const v = G.verbs = verbs(G.sim); input.sneakOn = false;
  for (const b of document.querySelectorAll('#pads [data-act]')) { const a = b.dataset.act; b.hidden = !v[a]; b.firstChild.textContent = v[a] ?? ''; b.setAttribute('aria-label', v[a] ?? a); b.setAttribute('aria-pressed', 'false'); }
  $('keys').replaceChildren(...(G.sim && G.sim.kind !== 'puzzle' ? [el('span', {}, el('kbd', {}, 'WASD'), ' Move'), ...Object.entries(v).map(([a, l]) => el('span', { 'data-v': a }, el('kbd', {}, keyName(a)), ' ' + l))] : []));
}
const txt = (id, s) => { const e = typeof id === 'string' ? $(id) : id; if (e.textContent !== s) e.textContent = s; };
const bar = (sel, v) => { for (const i of document.querySelectorAll(sel)) i.style.transform = `scaleX(${clamp(v, 0, 1).toFixed(3)})`; };
const vis = (id, on) => { const e = $(id); if (e.hidden === !!on) e.hidden = !on; };

function hud(force, dt = 0) {
  const S = G.sim, total = G.score + (S?.score ?? 0), H = $('hud').dataset;
  G.shown = G.shown > total ? total : Math.min(total, G.shown + Math.max(dt ? 1 : 0, (total - G.shown) * Math.min(1, dt * 8)));
  H.score = total; H.voice = voice.status; H.voiced = voice.played; txt('score', fmt(Math.floor(G.shown)));
  txt('streak', S?.streak > 1 ? `Streak ×${(1 + Math.min(S.streak, 5) * 0.2).toFixed(1)}` : '');
  const p = S?.p, showHp = !!p && !(S.mode === 'explore' || S.stealth);
  txt('objective', S ? (S.goal === 'survive' && S.kind === 'ground' ? `${S.objective} · ${Math.ceil(Math.max(0, S.timeLeft))}s` : S.kind === 'puzzle' ? SETS[beat().set].name : S.objective) : '');
  vis('progbar', !!S); vis('vitals', showHp);
  if (S) { bar('#progbar i', S.progress); H.prog = Math.round(S.progress * 100); H.state = S.state; } else { H.prog = 0; H.state = ''; }
  const hp = p ? Math.ceil(p.hp) : 100; H.hp = hp; txt('hpv', String(hp)); bar('#vitals i, #vitals b', hp / 100); $('vitals').firstChild.classList.toggle('low', hp < 30);
  // secondary meter
  let m = null;
  if (S?.stealth) m = [S.bluff > 0 ? 'Bluffing' : 'Suspicion', S.bluff > 0 ? S.bluff / T.bluffS : S.notice, S.bluff <= 0];
  else if (S?.kind === 'fly' && !S.boss) m = [S.C.act, p.boost];
  vis('meter', !!m); if (m) { txt('meterl', m[0]); bar('#meter i', m[1]); $('meter').classList.toggle('warn', !!m[2]); }
  const boss = S?.boss ?? S?.ents?.find(e => e.F?.boss && e.st !== 'dead');
  vis('boss', !!boss); if (boss) { txt($('boss').firstChild, boss.F?.name ?? 'Sentry Pod'); bar('#boss i', boss.hp / boss.max); }
  // prompt
  let pr = '';
  if (S?.near && G.phase === 'play') pr = S.near.label;
  else if (S?.lure?.phase === 'lure') pr = '';
  const home = input.usingTouch ? $('tl') : $('foot'); if ($('prompt').parentNode !== home) { if (input.usingTouch) home.append($('prompt')); else $('bark').before($('prompt')); }
  vis('prompt', !!pr); if (pr) txt('prompt', input.usingTouch ? pr : `${keyName('act')} · ${pr}`);
  const actB = document.querySelector('#pads [data-act=act]'); actB.classList.toggle('glow', !!pr);
  if (S?.lure) { const l = S.lure.phase === 'strike' ? 'Strike' : 'Pluck'; txt(actB.firstChild, l); const k = document.querySelector('#keys [data-v=act]'); if (k && k.lastChild.textContent !== ' ' + l) k.lastChild.textContent = ' ' + l; }
  if (p && S.kind === 'ground') { const cd = { alt: p.altCd > 0, dash: p.dashCd > 0, act: !!S.stealth && p.altCd > 0 }; for (const a in cd) { document.querySelector(`#pads [data-act=${a}]`).classList.toggle('cd', cd[a]); document.querySelector(`#keys [data-v=${a}]`)?.classList.toggle('cd', cd[a]); } }
  const luring = S?.lure?.phase === 'lure'; vis('lure', luring);
  if (luring) { const ph = (S.lure.clock / T.lurePeriodS) % 1; $('lurering').style.transform = `scale(${1.9 - ph * 0.9})`; $('lurering').style.opacity = 0.3 + ph * 0.7; $('lurecore').classList.toggle('hit', Math.abs(lureOffset(S.lure)) < T.lureWindowS * 0.6); txt('lurepips', '●'.repeat(S.lure.hits) + '○'.repeat(T.lureCount - S.lure.hits)); }
  // weave
  const w = weave(); bar('.kin i', w.until ? 1 : w.kin / W.goal); $('weave').classList.toggle('boon', !!w.until);
  txt('kinl', w.until ? 'Kinship boon active' : `Kinship ${w.kin}/${W.goal}`);
  vis('signal', w.open && !TRAILER); if (w.open) txt($('signal').lastChild, input.usingTouch ? 'Tap to answer' : `Press ${keyName('signal')} to answer`);
  if (G.peersDirty || force) {
    G.peersDirty = false; netLabel(); const ps = [...link.peers.values()];
    $('peers').replaceChildren(...ps.map(q => el('li', { className: here(q) ? 'here' : '' }, `${q.name} · ${here(q) ? 'with you' : CHAPTERS[q.c].id}`)));
    H.peers = ps.length; H.here = ps.filter(here).length;
    const other = ps.some(here) ? null : ps[0]; G.offer = other; vis('joinpeer', !!other); if (other) txt('joinpeer', `Join ${other.name} in ${CHAPTERS[other.c].id}`);
  }
}
// Markers in the world carry no words. The name of the nearest goal sits in the corner with a bearing.
const tags = [];
function clearTags() { $('tags').replaceChildren(); tags.length = 0; vis('way', false); }
function drawTags() {
  const S = G.sim; let n = 0, way = '';
  const put = (x, y, z, main) => {
    const p = view.project(x, y, z); let t = tags[n];
    if (!p.vis && !main) return;
    if (!t) { t = tags[n] = el('div'); $('tags').append(t); } n++;
    let px = p.x, py = p.y, c = main ? 'tag3 main' : 'tag3', rot = 0;
    if (!p.vis) { // clamp to the screen edge
      const v = view.camAt.clone().set(x, y, z).applyMatrix4(view.cam.matrixWorldInverse), dx = v.x, dy = -v.y * 0.3 + (v.z > 0 ? Math.abs(v.z) * 0.5 : 0);
      const k = 1 / Math.max(Math.abs(dx) / (innerWidth / 2 - 28), Math.abs(dy) / (innerHeight / 2 - 90), 1e-6); px = innerWidth / 2 + dx * k; py = innerHeight / 2 + dy * k; c += ' edge'; rot = Math.atan2(dx, -dy);
    }
    if (t.className !== c) t.className = c; t.style.transform = `translate(${px.toFixed(0)}px,${py.toFixed(0)}px) rotate(${rot.toFixed(2)}rad)`; t.hidden = false;
  };
  if (S && G.phase === 'play') {
    if (S.kind === 'ground') for (const m of S.marks) {
      if (m.done || m.gate || (S.stealth && m !== S.target)) continue;
      const main = m === S.target; put(m.x, (m.npc ? 1.4 + m.npc.scale : 2.8), m.z, main);
      if (main && m !== S.near) {
        const dx = m.x - S.p.x, dz = m.z - S.p.z, d = Math.round(Math.hypot(dx, dz));
        way = S.objective.includes(m.label) ? `${d}m` : `${m.label} · ${d}m`;
        $('way').firstChild.style.transform = `rotate(${(Math.atan2(dx, -dz) + view.yaw).toFixed(2)}rad)`;
      }
    }
    if (S.kind === 'fly' && S.target?.label) { put(S.target.x, S.target.y + 12, S.target.z, true); way = `${S.target.label} · ${Math.max(0, Math.round(S.p.z - S.target.z))}m`; $('way').firstChild.style.transform = ''; }
  }
  vis('way', !!way); if (way) txt($('way').lastChild, way);
  for (; n < tags.length; n++) tags[n].hidden = true;
}

// ---------- loop
const p0 = S => S.p.burst > 0;
function stepSim(dt, I) {
  const S = G.sim; S.boon = boonOn() ? T.boonMul : 1;
  S.step(dt, I); if (S.events.length) onEvents();
}
function update(dt) {
  G.clock += dt * 1000;
  if (G.screen === 'result') { G.tallyT += dt; txt('rscore', fmt(G.tally * Math.min(1, G.tallyT / 1.2) ** 0.5)); return 0; }
  if (G.screen === 'title') return dt;
  if (G.screen !== 'play') return 0;
  if (!link.live) { const was = G.weave.open; tickWeave(G.weave, G.clock); if (G.weave.open && !was) sound.play('signal'); }
  link.update(dt, sample);
  voice.tick(dt);
  if (G.phase === 'card') {
    G.cardT -= dt; if (G.cardV && !G.cardV.done) G.cardT = Math.max(G.cardT, T.voiceCardTailS);
    if (G.cardT <= 0) open();
  } else if (G.phase === 'talk' && G.talk) {
    const t = G.talk, v = t.v;
    if (v?.failed && !t.lost) { t.lost = true; t.shown = t.text.length; $('replay').hidden = true; drawLine(); }
    if (v?.done && !t.hushed) { t.hushed = true; view.hush(); }
    view.mouth(voice.mouth(v));
    if (t.shown < t.text.length) {
      const a = Math.floor(t.shown);
      // Voiced text keeps pace with the speaker, a little ahead.
      if (!unheard(t)) { if (v.buf) t.shown = Math.max(t.shown, t.text.length * Math.min(1, 0.12 + voice.time(v) / (v.buf.duration * 0.8))); if (v.done) t.shown = t.text.length; }
      else t.shown += dt * T.textCharsPerS * prefs.text;
      if (Math.floor(t.shown) !== a) drawLine();
    } else if (unheard(t) || v.done) {
      t.wait += dt;
      const gap = unheard(t) ? T.autoAdvanceS + t.text.length * 0.03 : T.voiceGapS;
      if (QUICK ? t.wait > 0.05 : prefs.flow && !t.choice && t.wait > gap) t.choice ? choose(0) : advance();
    }
  }
  const S = G.sim; let sdt = dt;
  const [lx, ly] = input.frame(dt);
  if (S && G.phase === 'play') {
    if (S.slow > 0) { S.slow -= dt; sdt = dt * T.slowMoScale; }
    if (S.kind === 'puzzle') { stepSim(dt); if (QUICK && (G.acc += dt) > 0.15) { G.acc = 0; botAct(S); onEvents(); } board.draw(); }
    else {
      if ((lx || ly) && S.kind === 'ground') view.orbit(lx, ly);
      view.assistCam = prefs.assist && (input.usingTouch || S.mode === 'fight');
      const speed = QUICK ? 6 : 1; G.acc = Math.min(G.acc + sdt * speed, T.stepS * T.maxSteps * speed * (QUICK ? 4 : 1));
      while (G.acc >= T.stepS && G.phase === 'play') {
        G.acc -= T.stepS; const I = QUICK || G.auto ? bot(S) : input.read(S.kind === 'fly' ? null : view.yaw);
        if (input.mouseAct && S.weapon?.gun && !QUICK && !G.auto && (I.act || I.actP || I.altP || p0(S))) I.aim = view.aimFrom(input.mouse.x, input.mouse.y);
        stepSim(T.stepS, I);
      }
    }
    if ((G.saveT -= dt) <= 0) bookmark();
    const lingering = G.barkV && !G.barkV.done && S?.state === 'won' && S.endT < T.voiceHoldEndS;
    if (G.sim === S && G.phase === 'play' && S.state !== 'play' && !lingering && S.endT > (QUICK ? 0.1 : S.kind === 'puzzle' ? 0.5 : T.endDelayS)) {
      if (S.state === 'won') {
        // Story lines still unspoken carry over into the closing dialogue.
        G.lead = voice.audible && !QUICK ? G.barks.filter(l => voice.entry(l[0], l[1])).map(l => [l[0], l[1]]) : []; G.won = true;
        close();
      } else lost();
    }
  } else if (G.phase === 'talk' && S && S.kind !== 'puzzle') sdt = dt * 0.15;
  // barks
  if (G.phase === 'play') {
    if (G.barkV && !G.barkV.done) G.barkT = T.voiceBarkGapS; else if (G.barkV?.failed) { G.barkV = null; G.barkT = 2.2 + G.barkL[1].length * 0.045; $('bark').classList.add('on'); } else G.barkT -= dt;
    if (G.barkT <= 0) {
      if (G.sim?.state === 'won' && voice.audible && !QUICK && G.barks.some(l => voice.entry(l[0], l[1]))) { G.barkV = null; $('bark').classList.remove('on'); }
      else {
        const l = G.barks.shift(); G.barkV = null;
        if (l) {
          G.barkL = l; G.barkV = QUICK ? null : voice.say(l[0], l[1]); voice.warm(G.barks[0]);
          const who = [l[2], l[0]].filter(Boolean).join(' · ');
          $('bark').replaceChildren(el('span', {}, who ? el('b', {}, who + '  ') : '', l[1])); $('bark').classList.toggle('on', !!prefs.subs || !G.barkV); G.barkT = 2.2 + l[1].length * 0.045;
        } else $('bark').classList.remove('on');
      }
    }
  } else $('bark').classList.remove('on');
  if (G.sim) view.setPeers([...link.peers.values()].filter(p => here(p) && p.active));
  hud(false, dt);
  return sdt;
}

let last = 0, frameN = 0, slowT = 0, fastT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, 0.1);
  const sdt = update(dt);
  if (G.screen === 'paused') input.pad();
  if (body.dataset.loading === '1' && G.screen !== 'title') return;
  if (view.q.every && frameN++ % view.q.every) return;
  adapt(raw);
  view.render(view.q.every ? sdt * view.q.every : sdt, dt); drawTags();
}
// Trade resolution for frame rate.
function adapt(raw) {
  if (raw > 0.25 || view.q.every) return; const g = view.gfx;
  if (raw > 1 / 28) { slowT += raw; fastT = 0; } else if (raw < 1 / 50) { fastT += raw; slowT = Math.max(0, slowT - raw); }
  if (slowT > 2.5 && g.dyn > 0.6) { g.dyn = Math.max(0.6, g.dyn - 0.15); g.resize(); slowT = 0; }
  else if (slowT > 8 && g.dyn <= 0.6 && autoTouch() && G.phase === 'play') lighter(); // the next visit starts on the lighter tier
  if (fastT > 8 && g.dyn < 1) { g.dyn = Math.min(1, g.dyn + 0.1); g.resize(); fastT = 0; }
}

// ---------- menus
function pause() {
  if (G.screen !== 'play' || G.phase === 'load') return;
  const ps = [...link.peers.values()];
  $('pwhere').textContent = `${ch().id} · ${beat().title}`;
  $('pausenote').textContent = link.live ? 'You step out of the Shared Weave while paused. Your place is saved.' : 'Your progress saves automatically. Come back any time to carry on from here.';
  $('ppeers').replaceChildren(...ps.filter(p => !here(p)).map(p => el('button', { on: () => { if (G.online) link.attach(); joinPeer(p); } }, `Join ${p.name} · ${CHAPTERS[p.c].id} ${CHAPTERS[p.c].title}`)));
  bookmark();
  link.leave(); voice.pause(); setScreen('paused'); $('resume').focus({ preventScroll: true });
}
function resume() { if (G.screen !== 'paused') return; voice.resume();
  if (voice.on && voice.id !== ch().id) voice.open(ch().id).then(() => { if (G.talk && !G.talk.v && G.screen === 'play') { speak(G.talk); drawLine(); } });
  if (G.online) link.attach(); setScreen('play'); if (G.phase === 'play' && G.sim?.kind === 'puzzle') body.dataset.phase = 'puzzle'; document.activeElement?.blur(); }

function openDlg(id) { sound.play('ui'); $(id).showModal(); }
function chapters() {
  const d = progress.data, L = $('chapterlist'); L.replaceChildren();
  PARTS.forEach((name, pi) => {
    L.append(el('h3', {}, `Part ${pi + 1} · ${name}`));
    CHAPTERS.forEach((c, i) => { if (c.part !== pi + 1) return; const b = bestOf(d, i);
      const m = marks.get(i), part = begun(m) && !(G.screen !== 'title' && i === G.ci);
      const go = again => { $('dlg-chapters').close(); G.deaths = 0; const k = again ? null : part ? m : null;
        if (G.screen !== 'title') { if (G.online) link.attach(); } else { G.online = true; G.runs++; body.dataset.runs = G.runs; G.weave = freshWeave(); G.clock = 0; link.attach(); netLabel(); }
        startChapter(i, k?.beat ?? 0, k); };
      const row = el('button', { className: `chap ${side(c)}${i === d.at ? ' cur' : ''}`, 'data-ch': c.id, on: () => go(false) },
        el('span', { className: 'n' }, c.id), el('span', {}, el('b', {}, c.title), el('small', {}, c.blurb)), el('span', { className: 's' }, part ? `Resume · ${m.beat + 1}/${c.beats.length}` : b ? `✓ ${fmt(b)}` : `${c.beats.length} scene${c.beats.length > 1 ? 's' : ''}`));
      L.append(part ? el('div', { className: 'chaprow' }, row, el('button', { className: 'ghost again', 'aria-label': `Start ${c.title} again`, on: () => go(true) }, 'Restart')) : row); });
  });
  openDlg('dlg-chapters'); L.querySelector('.cur')?.scrollIntoView({ block: 'center' });
}
function codex() {
  const d = progress.data, L = $('codexlist'); let got = 0, all = 0; const out = [];
  PARTS.forEach((name, pi) => {
    out.push(el('h3', {}, `Part ${pi + 1} · ${name}`));
    CHAPTERS.forEach((c, i) => { if (c.part !== pi + 1) return; c.beats.forEach((b, j) => { for (const [t, x] of b.lore ?? []) { all++; const open_ = bestOf(d, i) > 0 || j < seenOf(d, i) || G.allLore; if (open_) { got++; out.push(el('div', { className: 'lore' }, el('b', {}, t), el('p', {}, x))); } else out.push(el('div', { className: 'lore locked' }, `· · · Chapter ${c.id}`)); } }); });
  });
  L.replaceChildren(el('div', { className: 'row', style: 'justify-content:space-between' }, el('span', {}, `${got} of ${all} entries gathered`), got < all ? el('button', { className: 'ghost', on: () => { G.allLore = true; $('dlg-codex').close(); codex(); } }, 'Reveal all') : ''), ...out);
  openDlg('dlg-codex');
}
function applyPrefs() {
  Object.assign(view.opt, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion });
  FEEL.assist = FEEL.magnet = prefs.assist; document.documentElement.style.setProperty('--ui', prefs.ui); sound.apply();
  $('flow').setAttribute('aria-pressed', String(!!prefs.flow)); if (G.talk) drawLine();
}
const quality = () => (QUALITY[params.get('q')] ? params.get('q') : QUALITY[prefs.quality] ? prefs.quality : lostGpu ? 'low' : autoQuality());
function makeView() {
  const old = $('scene'), c = old.cloneNode(); if (view) { const o = view; view = null; o.clear(); o.gfx.r.dispose(); o.gfx.r.forceContextLoss(); old.replaceWith(c); }
  const q = quality(); view = new View($('scene'), q); $('scene').dataset.quality = q; applyPrefs();
  const mine = view;
  $('scene').addEventListener('webglcontextlost', e => {
    e.preventDefault(); if (mine !== view || TRAILER) return;
    if (autoTouch()) lighter();
    setTimeout(() => { if (mine !== view) return; const inGame = G.screen !== 'title'; if (inGame) bookmark(); lostGpu = true; makeView(); if (inGame) { if (G.online) link.attach(); enter(G.bi, false, marks.get(G.ci, G.bi)); } else toTitle(); }, 500);
  });
}
let lostGpu = false;
const autoTouch = () => !QUALITY[params.get('q')] && !QUALITY[prefs.quality] && view.gfx.qName === 'medium' && matchMedia('(pointer: coarse)').matches;
function settings() {
  const O = $('opts'); O.replaceChildren();
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const row = (label, input_) => O.append(el('label', { className: 'opt' }, label, input_));
  const sel = (k, label, opts, after) => { const s = el('select', { id: 'o-' + k }, ...opts.map(([v, t]) => el('option', { value: v, selected: prefs[k] === v }, t))); s.onchange = () => { set(k, s.value); after?.(); }; row(label, s); };
  const rngI = (k, label, min = 0, max = 1, step = 0.05) => { const i = el('input', { type: 'range', id: 'o-' + k, min, max, step, value: prefs[k] }); i.oninput = () => set(k, +i.value); row(label, i); };
  const chk = (k, label) => { const i = el('input', { type: 'checkbox', id: 'o-' + k, checked: prefs[k] }); i.onchange = () => set(k, i.checked); row(label, i); };
  O.append(el('h3', {}, 'Voices and sound')); rngI('voice', 'Voice volume'); chk('subs', 'Subtitles'); chk('flow', 'Advance dialogue automatically'); rngI('music', 'Music'); rngI('sfx', 'Effects'); chk('muted', 'Mute');
  O.append(el('h3', {}, 'Play'));
  sel('diff', 'Difficulty', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.label]));
  chk('assist', 'Aim and camera assist'); rngI('text', 'Text speed (0 = instant)', 0, 3, 0.25); chk('invert', 'Invert flight'); chk('toggle', 'Toggle sneak'); rngI('sens', 'Camera sensitivity', 0.3, 2.5, 0.1);
  O.append(el('h3', {}, 'Picture'));
  sel('quality', 'Graphics quality', [['auto', 'Automatic'], ...['low', 'medium', 'high', 'ultra'].map(k => [k, QUALITY[k].label])], () => {
    if (quality() === view.gfx.qName) return; $('dlg-settings').close(); const inGame = G.screen !== 'title'; makeView();
    if (inGame) { if (G.online) link.attach(); bookmark(); enter(G.bi, false, marks.get(G.ci, G.bi)); } else toTitle();
  });
  rngI('shake', 'Screen shake'); rngI('flash', 'Flashes'); rngI('motion', 'Camera motion'); rngI('ui', 'Interface size', 0.8, 1.4); chk('vibrate', 'Vibration');
  O.append(el('h3', {}, 'Keys'));
  const K = el('div', { className: 'keys' });
  for (const a in KEYS) { const b = el('button', { id: 'k-' + a }, LABELS[a], el('kbd', {}, keyName(a))); b.onclick = () => { b.lastChild.textContent = '…'; G.rebind = code => { if (code !== 'Escape') { prefs.keys = { ...prefs.keys, [a]: code }; savePrefs(); setupControls(); } b.lastChild.textContent = keyName(a); }; }; K.append(b); }
  O.append(K, el('button', { className: 'ghost', on: () => { set('keys', {}); settings(); } }, 'Reset keys'));
  if (!$('dlg-settings').open) openDlg('dlg-settings');
}

function bindUi() {
  const on = (id, f) => $(id).addEventListener('click', e => { e.stopPropagation(); sound.play('ui'); f(e); });
  on('play', () => begin(true)); on('solo', () => begin(false));
  on('chapters', chapters); on('chapters2', chapters); on('codex', codex); on('codex2', codex); on('settings', settings); on('settings2', settings); on('help', () => openDlg('dlg-help'));
  on('pause', pause); on('resume', resume);
  on('restart', () => { if (G.online) link.attach(); enter(G.bi); });
  on('skipscene', () => { if (G.online) link.attach(); G.talk = null; setScreen('play'); finishBeat(true); });
  on('quit', toTitle); on('rquit', toTitle);
  on('rgo', () => {
    if (G.failed) { G.failed = null; enter(G.bi); return; }
    if (G.ci === CHAPTERS.length - 1) { toTitle().then(chapters); return; }
    if (G.online) link.attach(); startChapter(G.ci + 1);
  });
  on('ralt', () => { G.failed = null; setScreen('play'); G.sim = null; G.skipped = true; G.lead = []; G.kept = null; G.won = false; setPhase('play'); close(); });
  $('next').addEventListener('click', e => { e.stopPropagation(); advance(); });
  $('skip').addEventListener('click', e => { e.stopPropagation(); skipTalk(); });
  $('talk').addEventListener('click', () => advance());
  $('replay').addEventListener('click', e => { e.stopPropagation(); const t = G.talk; if (!t) return; speak(t); view.say(t.line, Array.isArray(t.line) ? voice.mood(t.line[0], t.line[1]) : ''); drawLine(); e.currentTarget.blur(); });
  $('flow').addEventListener('click', e => { e.stopPropagation(); prefs.flow = !prefs.flow; savePrefs(); applyPrefs(); e.currentTarget.blur(); });
  $('card').addEventListener('click', () => { if (G.phase === 'card') open(); });
  $('banner').addEventListener('animationend', e => e.currentTarget.classList.remove('on'));
  $('signal').addEventListener('click', reply); $('joinpeer').addEventListener('click', () => joinPeer(G.offer));
  for (const d of document.querySelectorAll('dialog')) { d.querySelector('[data-close]').onclick = () => d.close(); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !input.usingTouch) { input.usingTouch = true; syncLayers(); } }, true);
  addEventListener('keydown', e => {
    if (G.rebind) { e.preventDefault(); e.stopImmediatePropagation(); const f = G.rebind; G.rebind = null; f(e.code); return; }
    if (document.querySelector('dialog[open]')) return;
    if (e.code === 'Escape' || (e.code === 'KeyP' && !Object.values(prefs.keys).includes('KeyP'))) { if (G.screen === 'play') { e.preventDefault(); pause(); } else if (G.screen === 'paused') resume(); return; }
    if (G.screen !== 'play' || e.repeat) return;
    const go = e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter';
    if (G.phase === 'card' && go) { e.preventDefault(); open(); }
    else if (G.phase === 'talk') {
      const n = /^(Digit|Numpad)([1-9])$/.exec(e.code);
      if (n && G.talk?.choice) choose(+n[2] - 1);
      else if (go && !(e.target.closest?.('#choices button, #skip'))) { e.preventDefault(); advance(); }
      else if (input.action(e.code) === 'signal') reply();
    } else if (G.phase === 'play' && G.sim?.kind === 'puzzle') { if (input.action(e.code) === 'signal') reply(); else if (board.key(e.code)) e.preventDefault(); }
  }, true);
  addEventListener('resize', () => view.resize());
  addEventListener('orientationchange', () => setTimeout(() => view.resize(), 250));
}

// ---------- deterministic capture
function capture() {
  body.classList.add('capture'); let cues = [], script = null;
  const api = {
    async setup({ ch: id = '1.2', beat: bi = 0, skip = 0, hud: h = false, line = null, seed = 1, cam = null, god = true, warm = 20 } = {}) {
      Math.random = rng(seed); G.ci = Math.max(0, CHAPTERS.findIndex(c => c.id === id)); G.bi = bi; G.capHud = h; G.score = 0; G.shown = 0; cues = []; script = null; clearTags();
      const S = G.sim = createSim(ch(), bi); view.override = null; view.assistCam = true; body.dataset.side = side(ch());
      await view.show(ch(), bi, S); Math.random = rng(seed + 1);
      if (S?.p && god) S.dmgMul = 0.05;
      $('where').textContent = `${ch().id} · ${ch().title}`; $('scene-title').textContent = beat().title; setupControls();
      setScreen('play'); setPhase(S ? 'play' : 'talk'); $('hud').hidden = !h; $('weave').hidden = true; $('pause').hidden = true;
      if (S?.kind === 'puzzle') board.open(S); else board.close();
      if (line !== null) api.line(line); else $('talk').hidden = true;
      if (cam) api.camera(cam);
      api.skip(skip); view.snap = true; for (let i = 0; i < warm; i++) view.render(1 / 30);
      return api.state();
    },
    async voices() { await voice.open(ch().id); },
    line(i) { const b = beat(), all = [...b.say, ...(b.after ?? [])]; G.talk = { q: [all[i % all.length]], done() {}, i, n: all.length }; prefs.text = 0; $('talk').hidden = false; advance(true); $('talk').querySelector('.row').style.visibility = 'hidden'; },
    camera(c) { // {yaw, pitch, dist, orbit, fn}
      if (!c) { view.override = null; return; }
      if (c.yaw !== undefined) { view.yaw = c.yaw; view.manual = 1e9; } if (c.pitch !== undefined) view.pitch = c.pitch; view.zoom = c.zoom ?? 1; G.orbit = c.orbit ?? 0;
      view.override = c.fn ? (v, dt) => c.fn(v, dt, G.sim) : null;
    },
    script(f) { script = f; },
    tick(dt) { const S = G.sim; if (G.orbit) view.yaw += G.orbit * dt; if (!S) return; if (S.kind === 'puzzle') { S.step(dt); } else S.step(dt, script ? script(S, bot(S)) : bot(S)); for (const e of S.events.splice(0)) { view.handle(e); const c = cueFor(e); if (c) cues.push({ t: S.t, name: c }); } },
    skip(sec) { for (let i = 0; i < Math.round(sec * 60); i++) api.tick(1 / 60); cues = []; },
    step(dt = 1 / 60, speed = 1) { G.acc += dt * speed; while (G.acc >= 1 / 60 - 1e-9) { G.acc -= 1 / 60; api.tick(1 / 60); } if (G.capHud) { hud(false, dt); board.draw(); } view.render(dt * speed, dt); if (G.capHud) drawTags(); },
    solve() { if (G.sim?.kind === 'puzzle') { botAct(G.sim); board.draw(); } },
    state() { const S = G.sim; return S ? { t: +S.t.toFixed(4), state: S.state, score: S.score, x: S.p?.x ?? 0, z: S.p?.z ?? 0, progress: S.progress } : { t: 0 }; },
    cues() { return cues.splice(0); },
    get view() { return view; }, get sim() { return G.sim; },
  };
  loading(false); window.__TRAILER__ = api;
}

async function boot() {
  try {
    sound = TRAILER ? { music() {}, ambience() {}, play() {}, apply() {} } : new Sound(prefs);
    voice = new Voice(sound, prefs); voice.off = QUICK;
    makeView();
  } catch (e) { console.error(e); body.dataset.screen = 'error'; $('loadtext').textContent = 'Children of Time needs WebGL 2. Try another browser or enable hardware acceleration.'; return; }
  input = new Input($('touch'), prefs); input.onSignal = reply; input.onPause = () => (G.screen === 'paused' ? resume() : pause()); input.onZoom = d => view.zoom = clamp(view.zoom + d, 0.6, 1.6);
  board = new Board($('puzzle'), onEvents); link = makeLink();
  if (TRAILER) { capture(); return; }
  bindUi();
  let lifecycle;
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('children-of-time', { initial: blankSave(), valid: validSave, legacy: () => null, describe }); lifecycle = mod.lifecycle; } catch { try { const d = JSON.parse(store.getItem(OWN)); if (validSave(d)) progress.data = d; } catch { /* start afresh */ } }
  lifecycle?.(() => { input.reset(); bookmark(); pause(); guard(false); }, () => { last = performance.now(); guard(autoTouch()); });
  guard(autoTouch());
  addEventListener('pagehide', () => { if (G.screen === 'play' || G.screen === 'paused') bookmark(); });
  last = performance.now(); requestAnimationFrame(frame);
  const ready = toTitle();
  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Best chapter score' }, describe, apply: refreshRecord, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (DEBUG) window.COT = { G, get view() { return view; }, input, link, sound, voice, prefs, T, FEEL, CHAPTERS, begin, startChapter, enter, advance, skipTalk, finishBeat, pause, resume, bookmark, get save() { return progress.data; }, get place() { return marks.get(G.ci); } };
  await ready;
}
boot();
